"""Check a completed --test run against the engine log and unedited screenshots."""
import argparse
from base64 import b64decode
from io import BytesIO
import json
import math
from pathlib import Path
import re

from PIL import Image, ImageChops, ImageFilter, ImageStat


def check_invalid_bound(image):
    """Compare the failed X-Min edit with the same state in the shared HUD."""
    scale = image.width / 1920
    # The error moves the title and value up and both button rows down.
    # Check the ink itself so a correct hit target alone cannot pass.
    for name, area, expected in (
        ('title', (638, 374, 762, 427), (645, 393, 724, 416)),
        ('value', (638, 427, 762, 469), (647, 442, 665, 455)),
        ('validation', (714, 470, 1206, 499), (772, 479, 1149, 493)),
        ('7 key', (721, 499, 781, 538), (746, 514, 754, 525)),
        ('clear key', (704, 654, 766, 696), (717, 669, 754, 681)),
    ):
        box = tuple(round(x * scale) for x in area)
        bounds = image.crop(box).convert('L').point(lambda v: 255 if v > 98 else 0).getbbox()
        if not bounds or any(abs(edge + box[i % 2] - expected[i] * scale) > 2.5
                             for i, edge in enumerate(bounds)):
            raise ValueError(f'Unexpected number editor {name} at {bounds} in {box}')


def check_graph_lines(image):
    """Check the two axes and both expression row states away from the curve."""
    scale = image.width / 1920
    # Use the actual red channel of each line and background in the
    # shared HUD. Require two thirds of that contrast in the centre
    # pixel, scaled by the projected line width at lower resolutions.
    for name, x, y, vertical, foreground, background in (
        ('vertical axis', 764, 300, True, 198, 27),
        ('horizontal axis', 120, 563, False, 198, 27),
        ('active row', 1755, 58, False, 106, 32),
        ('inactive row', 1755, 101, False, 51, 32),
    ):
        px, py = round(x * scale), round(y * scale)
        samples = [image.getpixel((px + i, py) if vertical else (px, py + i))[0]
                   for i in (-1, 0, 1)]
        threshold = background + (foreground - background) * min(scale, 1) * 2 / 3
        if samples[1] < threshold or max(samples[::2]) > background + 10:
            raise ValueError(f'Faint or split graph {name} at {px}, {py} with samples {samples}')


def check_preview_edges(image, scale):
    """The four-pixel rim on Light and Silver must show the thumbnail underneath."""
    for name, x in [('Dark', 371), ('Light', 607), ('Silver', 843)]:
        edges = [(x + 50, 388, x + 130, 390), (x + 50, 751, x + 130, 753),
                 (x + 1, 450, x + 3, 642), (x + 185, 450, x + 187, 642)]
        for edge in edges:
            box = tuple(round(v * scale) for v in edge)
            brightness = ImageStat.Stat(image.crop(box).convert('L')).mean[0]
            low, high = (35, 65) if name == 'Dark' else (200, 255)
            if not low <= brightness <= high:
                raise ValueError(f'{name} preview edge {box} at brightness {brightness:.1f}')


def check_field_outline(image, top):
    """Measure all four sides of the active Settings field clear of the cursor."""
    scale = image.width / 1920
    for x, y in [(260, top), (260, top + 39), (103, top + 22), (1863, top + 22)]:
        red, _, blue = image.getpixel((round(x * scale), round(y * scale)))[:3]
        if blue - red < (120 if scale == 1 else 55):
            raise ValueError(f'Faint or displaced Settings outline at {x}, {y}')


def check_award_row(image, scrollable):
    """The scrollbar reduces the space for an achievement row by ten pixels."""
    scale = image.width / 1920
    def bounds(top, bottom, threshold):
        box = tuple(round(v * scale) for v in (1700, top, 1870, bottom))
        ink = image.crop(box).convert('L').point(lambda v: 255 if v > threshold else 0)
        return ink.getbbox()

    status = bounds(249, 278, 88)
    center = (99 if scrollable else 109) * scale
    if not status or abs((status[0] + status[2]) / 2 - center) > 2:
        raise ValueError(f'First Steps status is misplaced at {status}')
    meter = bounds(348, 356, 56)
    if scrollable:
        if not meter or abs(meter[0] - 31 * scale) > 2 or abs(meter[2] - 167 * scale) > 2:
            raise ValueError(f'Getting Started progress bar is misplaced at {meter}')
    elif meter:
        raise ValueError('Progress bar from a locked row remained in the Unlocked tab')


def check_pickers(run, screenshot_dir):
    cases = re.findall(r'PROBE picker (\d+) .*? items=(\d+) offset=(\d+) max=(\d+) used=(\d+)', run)
    if [int(c[0]) for c in cases] != list(range(30)) or 'PROBE pickers completed 30' not in run:
        raise ValueError('Missing picker captures')
    for i, (_, count, offset, limit, _) in enumerate(cases):
        if (count == '0') != (i in (8, 13, 19)) or int(offset) > int(limit):
            raise ValueError(f'Invalid picker state at frame {i}')
        if i in (3, 7, 11, 16) and (offset != limit or limit == '0'):
            raise ValueError(f'Did not reach the last option at frame {i}')
    files = sorted(screenshot_dir.glob('roselt_native_test*.tga'), key=lambda p: (p.stat().st_mtime_ns, p.name))[-30:]
    if len(files) != 30:
        raise ValueError('A complete picker run produces 30 screenshots')
    # Measure the first row of the keyboard after filtering, including empty
    # results. The keyboard stays below the list, even on very short menus.
    keys = {4: 806, 5: 806, 6: 806, 7: 806, 8: 400, 12: 535, 13: 527, 17: 532, 18: 436, 19: 358}
    with Image.open(files[0]) as first:
        width, height = first.size
    scale = width / 1920
    for i, file in enumerate(files):
        with Image.open(file) as image:
            if image.size != (width, height) or width * 9 != height * 16:
                raise ValueError(f'Unexpected capture size in {file}')
            if i in (0, 4):
                check_preview_edges(image, scale)
                check_field_outline(image, 210)
            if i == 9:
                check_field_outline(image, 336)
            if i in keys:
                left, right = (130, 1070) if i < 9 else (163, 1830) if i < 14 else (24, 365)
                region = left, keys[i] - 9, right, keys[i] + 9
            elif i >= 20:
                top = 504 if i % 2 == 0 else 741
                region = 25, top, 352, top + 33
            else:
                continue
            box = tuple(round(v * scale) for v in region)
            ink = sum(image.crop(box).convert('L').histogram()[114:])
            low, high = (245, 640) if i in keys else (85, 820)
            if not low * scale**2 <= ink <= high * scale**2:
                raise ValueError(f'Unexpected picker text at frame {i}, region {box}, ink {ink}')
    peak = max(int(c[4]) for c in cases)
    print(f'{width}x{height} passed, 30 picker captures, peak {peak} sprites')


def check_menu_selection(image, theme):
    scale = image.width / 1920
    menu = theme['palette']['menu']

    def median(box):
        crop = image.crop(tuple(round(v * scale) for v in box))
        return ImageStat.Stat(crop.convert('RGB')).median

    # Sample the adjacent row to include the artwork behind translucent menus.
    normal = median((172, 196, 231, 218))
    selected = median((172, 234, 231, 256))
    fill = map(int, menu['fill'].split())
    expected = [bg + (fg - bg) * menu['fillOpacity'] / 255 for fg, bg in zip(fill, normal)]
    if any(abs(a - b) > 3 for a, b in zip(expected, selected)):
        raise ValueError(f"Incorrect selected row in {theme['id']}, expected {expected}, got {selected}")

    # Unicorn has a nearly white fill on white. Its visible selection cue
    # is the outline. Check both edges, allowing for subpixel antialiasing.
    if max(abs(a - b) for a, b in zip(expected, normal)) < 7:
        edge = list(map(int, menu['edge'].split()))
        channel = max(range(3), key=lambda c: abs(edge[c] - normal[c]))
        direction = 1 if edge[channel] > normal[channel] else -1
        for y in (227, 263):
            band = image.crop(tuple(round(v * scale) for v in (30, y - 2, 232, y + 3)))
            rows = (ImageStat.Stat(band.crop((0, i, band.width, i + 1))).median[channel]
                    for i in range(band.height))
            if max(direction * (v - normal[channel]) for v in rows) < 18:
                raise ValueError(f"Missing selected row outline in {theme['id']} near y={y}")


def check_preferences(run, screenshot_dir):
    cases = re.findall(r'PROBE preference (\d+) theme=(\d+) repeat=([01])', run)
    count = len(cases) // 2
    expected = [(str(i), str(i % count), str(int(i < count))) for i in range(count * 2)]
    if not count or cases != expected or f'PROBE preferences completed {len(cases)}' not in run:
        raise ValueError('Missing preference states')
    if f'PROBE menus completed {count}' not in run:
        raise ValueError('Missing navigation themes')
    root = Path(__file__).resolve().parents[3]
    themes = json.loads((root / '.build-tools/portal2/chamber/controls.json').read_text())['themes']
    if len(themes) != count:
        raise ValueError('Navigation screenshots do not cover every theme')
    if re.findall(r'PROBE translation (\w+) passed', run) != ['ar', 'en']:
        raise ValueError('Missing translated converter history')
    total = len(cases) + count + 2
    files = sorted(screenshot_dir.glob('roselt_native_test*.tga'),
                   key=lambda p: (p.stat().st_mtime_ns, p.name))[-total:]
    if len(files) != total:
        raise ValueError('Expected a screenshot of each preference, menu and language state')
    with Image.open(files[0]) as first:
        width, height = first.size
    scale = width / 1920
    for i, file in enumerate(files):
        with Image.open(file) as image:
            if image.size != (width, height) or width * 9 != height * 16:
                raise ValueError(f'Unexpected size in {file}')
            def sample(box):
                return image.crop(tuple(round(v * scale) for v in box)).convert('L')
            if i >= total - 2:
                # The Arabic unit ends at 1803.5 and the number starts at
                # 1808.5. Confirm both are visible and the gap is clear.
                for row in range(14):
                    y = 139 + 63 * row
                    for left, right in ((1648, 1803), (1809, 1895)):
                        line = sample((left, y-9, right, y+9))
                        ink = line.point(lambda p: 255 if p > 90 else 0).getbbox()
                        if not ink or ink[2] - ink[0] < line.width * 0.85:
                            raise ValueError(f'Missing translated value or unit on row {row}')
                    if sample((1805, y-9, 1808, y+9)).getextrema()[1] > 90:
                        raise ValueError(f'Overlapping translated value and unit on row {row}')
                history = sample((1647, 100, 1896, 980))
                if i == total - 2:
                    arabic = history
                elif ImageChops.difference(arabic, history).getextrema()[1] > 12:
                    raise ValueError('Changing languages or recalling a value altered earlier History text')
                continue
            if i >= len(cases):
                # The menu is open on Date calculation. Compare to the local
                # background because illustrated themes can change underneath.
                for title, box, left in (
                    ('Calculator', (1, 54, 115, 72), 18),
                    ('Converter', (1, 273, 115, 290), 18),
                    ('Standard', (36, 81, 205, 107), 41),
                    ('Date calculation', (36, 232, 205, 259), 41),
                    ('Achievements', (36, 1000, 205, 1025), 41),
                    ('Settings', (36, 1038, 205, 1063), 41),
                ):
                    region = sample(box)
                    bg = ImageStat.Stat(region).median[0]
                    bounds = region.point(lambda p: 255 if abs(p - bg) >= 45 else 0).getbbox()
                    if not bounds or abs(bounds[0] + round(box[0] * scale) - left * scale) > 4:
                        raise ValueError(f'Missing or misplaced {title} in theme {i - len(cases)}')
                check_menu_selection(image, themes[i - len(cases)])
                continue
            # Exclude the outer edges. Otherwise the card behind the label
            # can make an entirely blank symbol look like visible text.
            boxes = [(62, y + 7, 86, y + 29) for y in (161, 287, 413, 528)]
            boxes.extend([(169, 469, 222, 485), (169, 584, 222, 600)])
            for box in boxes:
                low, high = sample(box).getextrema()
                if high - low < 60:
                    raise ValueError(f'Low contrast in {box} at frame {i}')
            for y, enabled in [(473, i < count), (588, i >= count)]:
                left = ImageStat.Stat(sample((110, y, 120, y+8))).mean[0]
                right = ImageStat.Stat(sample((133, y, 143, y+8))).mean[0]
                if (right - left if enabled else left - right) < 60:
                    raise ValueError(f'Incorrect switch position at y={y}, frame {i}')
    print(f'{width}x{height} passed, both switch states and menu in {count} themes, translated History')


def check_documents(run, screenshot_dir):
    cases = re.findall(r'PROBE document (\d+) (\w+) top=(\d+) height=(\d+)', run)
    names = ['license', 'readme', 'readme', 'readme', 'readme',
             'release', 'release', 'release', 'source', 'feedback', 'release']
    if [c[1] for c in cases] != names or f'PROBE documents completed {len(names)}' not in run:
        raise ValueError('Incomplete Settings document test')
    files = sorted(screenshot_dir.glob('roselt_native_test*.tga'),
                   key=lambda p: (p.stat().st_mtime_ns, p.name))[-len(names):]
    if len(files) != len(names):
        raise ValueError('Missing Settings document screenshots')
    root = Path(__file__).resolve().parents[3]
    data = json.loads((root / '.build-tools/portal2/chamber/locales.json').read_text())
    with Image.open(files[0]) as first:
        width, height = first.size
    for i, ((index, name, offset, extent), file) in enumerate(zip(cases, files)):
        rows = data['documents'][name]
        top, content = int(offset), len(rows) * 19
        last = max(0, content - 618)
        if int(index) != i or int(extent) != content or not 0 <= top <= last:
            raise ValueError(f'Unexpected {name} geometry at frame {i}')
        if i in (3, 6):
            if not 0 < top < last:
                raise ValueError(f'Failed to drag the {name} scrollbar')
        elif top != (19 if i == 2 else last if i in (4, 7) else 0):
            raise ValueError(f'Unexpected {name} scroll offset {top} at frame {i}')

        with Image.open(file) as image:
            if image.size != (width, height) or width * 9 != height * 16:
                raise ValueError(f'Unexpected size in {file}')
            gray = image.convert('L').resize((1920, 1080))
        thumb = gray.crop((1329, 249, 1331, 843)).point(lambda v: 255 if v > 68 else 0).getbbox()
        if last:
            size = max(18, min(582, round(594 * 618 / content)))
            start = round((594 - size) * top / last)
            if not thumb or abs(thumb[1] - start) > 2 or abs(thumb[3] - start - size) > 2:
                raise ValueError(f'Misplaced {name} scroll thumb at frame {i}')
        elif thumb:
            raise ValueError(f'Unexpected scrollbar in {name}')

        # Reconstruct the visible text from the shaped labels before they
        # were packed into sprite sheets. Allow one pixel for sampling.
        ink = gray.point(lambda v: 255 if v > 102 else 0)
        if ink.crop((581, 224, 1326, 236)).getbbox() or ink.crop((581, 856, 1326, 866)).getbbox():
            raise ValueError(f'Text outside the {name} viewport at frame {i}')
        actual = ink.crop((581, 237, 1326, 855))
        expected = Image.new('L', actual.size)
        for j, phrase in enumerate(rows):
            y = 19 * j - top - 2
            if phrase is None or y + 24 <= 0 or y >= expected.height:
                continue
            with Image.open(BytesIO(b64decode(data['images'][phrase][1]))) as label:
                alpha = label.getchannel('A')
                expected.paste(alpha, (2, y), alpha)
        expected = expected.point(lambda v: 255 if v > 24 else 0)
        for a, b in ((actual, expected), (expected, actual)):
            missing = ImageChops.subtract(a, b.filter(ImageFilter.MaxFilter(3))).histogram()[255]
            if missing > a.histogram()[255] * 0.005:
                raise ValueError(f'Incorrect {name} text at frame {i}, {missing} unmatched pixels')
    print(f'{width}x{height} passed, {len(cases)} Settings document views')


def check_readouts(run, screenshot_dir):
    """Measure the visible number, independently of the value in the script."""
    for marker in ('30 rapid clicks passed.', '42 scaled mouse movements passed.'):
        if run.count('GAME REPLAY ' + marker) != 2:
            raise ValueError('Missing a pointer test at one input rate, expected ' + marker)
    for rate in (30, 60):
        for marker in ('both edges reachable after speed changes.', 'right clicks and hold passed.'):
            if f'GAME REPLAY {marker} Input {rate} Hz.' not in run:
                raise ValueError(f'Incomplete {rate} Hz test, missing {marker}')
    for marker in ('both input rates passed and initial timing restored.', '6 clipboard round trips passed.',
                   '2 long entries passed.', '2 tiny number calculations passed.'):
        if 'GAME REPLAY ' + marker not in run:
            raise ValueError('Incomplete input test, missing ' + marker)
    files = sorted(screenshot_dir.glob('roselt_native_test*.tga'),
                   key=lambda p: (p.stat().st_mtime_ns, p.name))[-8:]
    if len(files) != 8:
        raise ValueError(f'Expected eight readouts, got {len(files)}')
    # Ink bounds in the shared 1080p HUD with alternating fives and sixes.
    cases = [(24, (1035, 208, 1612, 241)), (32, (841, 208, 1612, 241)),
             (64, (64, 208, 1612, 241)), (128, (22, 202, 1613, 218))]
    for path, (length, expected) in zip(files, cases * 2):
        with Image.open(path) as image:
            width, height = image.size
            scale = width / 1920
            box = tuple(round(x * scale) for x in (8, 193, 1623, 262))
            ink = image.crop(box).convert('L').point(lambda v: 255 if v > 108 else 0)
            count = len(re.findall(b'\x01+', bytes(ink.getprojection()[0])))
            if count != length:
                raise ValueError(f'{path.name} shows {count} of {length} digits')
            edges = ink.getbbox()
            if any(abs(edge + box[i % 2] - expected[i] * scale) > 2 for i, edge in enumerate(edges)):
                raise ValueError(f'{path.name} readout out of alignment at {edges} in {box}')
    print(f'{width}x{height} passed, 8 long readouts in Standard and Scientific')


def check_trace_frame(file, size):
    """Check the actual line, including segments that can go stale on a client redraw."""
    with Image.open(file) as shot:
        if shot.size != size:
            raise ValueError(f'Expected a {size} capture in {file}')
        image = shot.convert('RGB')
    scale = image.width / 1920
    # The plot spans [-10, 10] in both directions. Check every column
    # except the 2-pixel border, even when the trace guide is visible.
    for col in range(round(7 * scale), round(1521 * scale)):
        x = (col + 0.5 - 5 * scale) * 20 / (1518 * scale) - 10
        y = (51 + 1024 * (10 - math.sin(1e8 + x)) / 20) * scale
        for row in range(math.ceil(y - 2), math.floor(y + 1) + 1):
            red, green, blue = image.getpixel((col, row))
            if green - max(red, blue) > 26:
                break
        else:
            raise ValueError(f'Missing sine curve within 1.5 pixels at column {col} of {file}')
    return image.crop((0, round(1024 * scale), round(288 * scale), image.height)).convert('L')


def check_trace_frames(run, screenshot_dir, workshop):
    steps = re.findall(r'\bSTEP (\d+) points=(\d+) first=(-?\d+) used=(\d+) mode=(\w+)', run)
    if [int(row[0]) for row in steps] != list(range(12)):
        raise ValueError('Expected 12 consecutive trace steps')
    files = sorted(screenshot_dir.glob('roselt_native_test*.tga'),
                   key=lambda p: (p.stat().st_mtime_ns, p.name))[-12:]
    if len(files) != 12:
        raise ValueError('A complete trace run produces 12 screenshots')
    with Image.open(files[0]) as first:
        size = first.size
    if size not in ((1920, 1080), (1280, 720)):
        raise ValueError(f'Unsupported trace capture size {size}')
    labels = {}
    for i, (_, points, start, used, page) in enumerate(steps):
        expected = {0: 'commands', 6: 'menu', 8: 'commands'}.get(i, 'graphing')
        if page != expected:
            raise ValueError(f'Expected {expected} at step {i}, got {page}')
        if page != 'graphing':
            continue
        if (points, start) != steps[1][1:3] or int(points) < 1 or int(start) < 0:
            raise ValueError(f'Curve moved or disappeared at step {i}')
        label = labels[i] = check_trace_frame(files[i], size)
        bounds = label.point(lambda v: 255 if v > 100 else 0).getbbox()
        right = {3: 153, 4: 167, 10: 153}.get(i)
        if right is None:
            if bounds:
                raise ValueError(f'Unexpected trace label at step {i}')
        elif not bounds or abs(bounds[2] - right * size[0] / 1920) > 2:
            raise ValueError(f'Incorrect trace label bounds at step {i}, got {bounds}')

    def compare(label, reference, name):
        # Allow small differences in the background. A stale digit, minus
        # sign or decimal point changes the ink in the label itself.
        changed = sum(ImageChops.difference(label, reference).histogram()[30:])
        if changed >= 20:
            raise ValueError(f'Trace readout changed in {name} ({changed} pixels)')

    compare(labels[10], labels[3], 'repeated x = 3')
    if workshop:
        for file, i in zip(workshop, (1, 3, 4, 10, 11), strict=True):
            compare(check_trace_frame(file, size), labels[i], file)
    print(f'{size[0]}x{size[1]} passed, 12 trace captures, {len(workshop or [])} Workshop captures')


def check_scroll(run, screenshot_dir):
    """Compare slow and fast drags with direct renders of both ends of each list."""
    names = ('language', 'currency', 'themes', 'length', 'bits')
    cycles = 3 if 'PROBE scroll cycles 3' in run else 1
    records = re.findall(r'PROBE scroll (\d+) (\d+) (\d+)', run)
    count = len(names) * 6 * cycles
    files = sorted(screenshot_dir.glob('roselt_native_test*.tga'),
                   key=lambda path: (path.stat().st_mtime_ns, path.name))[-count:]
    if len(records) != count or len(files) != count or f'PROBE scroll completed {len(names)*cycles}' not in run:
        raise ValueError('Incomplete scroll test')
    peak = 0
    references = {}
    for index, name in enumerate(names * cycles):
        for step in range(6):
            i = index * 6 + step
            group, number, offset = map(int, records[i])
            if (group, number) != (index, step) or (offset > 0) != bool(step % 2):
                raise ValueError(f'Wrong scroll position for {name} at step {step}')
            with Image.open(files[i]) as capture:
                image = capture.convert('RGB')
            # Revisiting a list must reproduce its first two reference views,
            # even if the later direct jump also contains a stale label.
            if index < len(names) and step < 2:
                references[name,step] = (offset, image)
                continue
            expected, reference = references[name,step % 2]
            if offset != expected or image.size != reference.size:
                raise ValueError(f'Inconsistent scroll target for {name} at step {step}')
            # Ignore small sampling changes at rounded edges. Stale sprite
            # frames leave whole letters or pieces of the scrollbar behind.
            difference = ImageChops.difference(reference, image).convert('L')
            changed = sum(difference.histogram()[14:])
            if changed > 24:
                raise ValueError(f'{name} step {step} left {changed} changed pixels in {files[i].name}')
            peak = max(peak, changed)
    print(f'{image.width}x{image.height} passed, {len(names)*cycles*4} drags, peak {peak} changed pixels')


def check_twtm_motion(panels):
    """Bound motion in pixels on the older client, which adds viewmodel sway."""
    # Check both directions to catch disappearing ink as well as new ink.
    # Allow one pixel for rasterization, including the edges of each letter.
    for panel in panels[1:]:
        for before, after in ((panels[0], panel), (panel, panels[0])):
            ink = before.convert('L').point(lambda value: 255 if value > 115 else 0)
            nearby = after.convert('L').point(lambda value: 255 if value > 95 else 0)
            if ImageChops.subtract(ink, nearby.filter(ImageFilter.MaxFilter(3))).getbbox():
                raise ValueError('History text changed or moved more than one pixel')


def check(log_path, screenshot_dir, pickers=False, preferences=False, documents=False, readouts=False,
          trace_frames=False, workshop_frames=None, scroll=False, game='portal2'):
    log = log_path.read_text(errors='replace')
    marker = 'Host_NewGame on map roselt_native_test'
    if marker not in log:
        raise ValueError('No chamber test found in this log')
    run = log.rsplit(marker, 1)[1]
    for line in run.splitlines():
        if any(flag in line for flag in ('PROBE missing', 'FAILED', 'ROSELT error',
                                         'AN ERROR HAS OCCUR', 'SQQuerySuspend', 'not precached: sprites/roselt_map/')):
            raise ValueError(line)
    if scroll:
        return check_scroll(run, screenshot_dir)
    if pickers:
        return check_pickers(run, screenshot_dir)
    if preferences:
        return check_preferences(run, screenshot_dir)
    if documents:
        return check_documents(run, screenshot_dir)
    if readouts:
        return check_readouts(run, screenshot_dir)
    if trace_frames:
        return check_trace_frames(run, screenshot_dir, workshop_frames)
    start = re.search(r'PROBE starting frame ([\d.]+)', run)
    rates = re.findall(r'PROBE fast input (on|off) frame ([\d.]+)', run)
    if (not start or len(rates) != 2 or rates[0][0] == rates[1][0] or
            abs(float(start[1]) - float(rates[1][1])) > 0.0001 or
            any(abs(float(frame) - 1 / (60 if state == 'on' else 30)) > 0.0001 for state, frame in rates)):
        raise ValueError(f'Input rate did not switch and return to its starting value, got {rates}')
    checks = re.findall(r'PROBE sweep passed at [0-9,]+ deviation ([.0-9e+-]+)', run)
    if len(checks) != 12 or max(map(float, checks)) >= 0.5:
        raise ValueError(f'Camera sweep deviations {checks}')
    sine = '0.499999999999999944488848768742172978818416595458984375'
    for expected in ('edge reversal passed', 'standard = 5 error= graph=', 'standard = 8 error= graph=',
                     'display sin(30) history 1', f'scientific = {sine} error= graph=', 'programmer = 175 error= graph=',
                     'programmer_bits = -9223372036854775633 error= graph=',
                     'graphing = 0 error= graph=x^2', 'graphing = 0 error= graph=sin(x)',
                     'length = 11 error= graph=', 'currency = 1 error= graph=',
                     'calendar = ', 'editor = ', 'date answer ', 'settings = ', 'document = ', 'menu = ',
                     f'science_inv_hyp = {sine} error=', 'programmer_ops = 175 error=',
                     'length 1 history 1', 'camera blur enabled', 'camera blur disabled',
                     'mouse speed 90', 'mouse speed 100',
                     'bits 64 scroll 180 value 174', 'bits 32 scroll 0 value 175',
                     'bits 16 scroll 0 value 175', 'bits 8 scroll 0 value -81',
                     'mixed history length', 'mixed history date',
                     'history offset 0 count 4 number 0.999999999999',
                     'memory offset 0 count 16 number 2', 'memory offset 222 count 16 number 5',
                     'memory offset 151 count 15 number 5', 'history offset 0 count 16 number 17',
                     'history offset 94 count 16 number 2', 'analysis drag released at 40',
                     'calendar boundaries 12', 'calendar heading preserved', 'calendar dismissed outside'):
        if 'PROBE ' + expected not in run:
            raise ValueError(f'Missing result {expected}')
    if run.count('PROBE length 11 history 1') < 3:
        raise ValueError('Length history was not restored after switching modes')
    if run.count('PROBE analysis held at 26') != 2:
        raise ValueError('Graph analysis drag did not hold its position during the pause')

    # Source increments screenshot numbers across runs. Use the last complete set.
    count = 80
    if 'PROBE achievements passed' not in run:
        raise ValueError('Achievement controls did not finish')
    if 'PROBE editor preserved' not in run or 'PROBE editor corrected' not in run:
        raise ValueError('Number editor did not retain the invalid value through a gap click and correction')
    positions = re.findall(r'PROBE award scroll (\d+) offset=(\d+) limit=(\d+)', run)
    expected = [(49, 438), (438, 438), (7536, 7536), (387, 7536), (7536, 7536)]
    if positions != [(str(i), str(offset), str(limit)) for i, (offset, limit) in enumerate(expected)]:
        raise ValueError(f'Unexpected achievement scrollbar positions {positions}')
    for i in range(7):
        if f'PROBE stress {i} ' not in run:
            raise ValueError(f'Missing long collection or graph probe {i}')
    files = sorted(screenshot_dir.glob('roselt_native_test*.tga'), key=lambda p: (p.stat().st_mtime_ns, p.name))[-count:]
    if len(files) != count:
        raise ValueError(f'A complete run produces {count} screenshots')
    with Image.open(files[0]) as first:
        width, height = first.size
    if width * 9 != height * 16:
        raise ValueError('The reference regions require a 16 by 9 screenshot')
    panels = []
    for i, file in enumerate(files):
        with Image.open(file) as image:
            if image.size != (width, height):
                raise ValueError(f'Inconsistent capture size in {file}')
            if i < 3:
                bounds = tuple(round(v * width / 1920) for v in (1640, 55, 1909, 139))
                panels.append(image.crop(bounds).convert('RGB'))
            if i in (44, 45):
                # On the South Africa theme, an active control is gold.
                # Sample inside the button, clear of its label and cursor.
                scale = width / 1920
                red, green, blue = image.getpixel((round(1059 * scale), round(794 * scale)))[:3]
                active = red > 180 and green > 120 and blue < 110
                if active != (rates[i - 44][0] == 'on'):
                    raise ValueError(f'Input rate button disagrees with the game at frame {i}')
                # The note must fit below the buttons and inside the sheet.
                box = tuple(round(v * scale) for v in (544, 828, 1376, 852))
                note = image.crop(box).convert('L')
                bounds = note.point(lambda v: 255 if v >= 100 else 0).getbbox()
                if (not bounds or bounds[0] > 3 or abs(bounds[2] - 602 * scale) > 3 or
                        sum(note.histogram()[100:]) < 650 * scale**2):
                    raise ValueError(f'Missing input rate explanation at frame {i}')
            if i == 2:
                # The arrow is off the bottom right. Its hotspot must still
                # be visible against the empty History background.
                corner = image.crop((width - 3, height - 3, width, height)).convert('L')
                if corner.getextrema()[1] < 190:
                    raise ValueError('Pointer disappeared at the bottom right corner')
            if i in (44, 45):
                # A missing sheet background exposes the underlying keypad.
                scale = width / 1920
                gap = image.crop(tuple(round(v * scale) for v in (520, 367, 1400, 384))).convert('L')
                low, high = gap.getextrema()
                if high - low > 5:
                    raise ValueError('Inconsistent command sheet background')
                for box in ((996, 268, 1020, 284), (1052, 261, 1204, 291),
                            (1236, 268, 1260, 284), (546, 762, 996, 782)):
                    region = image.crop(tuple(round(v * scale) for v in box)).convert('L')
                    low, high = region.getextrema()
                    if high - low < 50:
                        raise ValueError(f'Missing mouse control or help text in {box}')
            if i == 0:
                # Test initial placement separately from motion. A stationary
                # History message can still be clipped or misplaced.
                scale = width / 1920
                for name, box, expected in (
                    ('Standard zero', (1520, 150, 1625, 302), (49, 69, 91, 136)),
                    ('Empty History', (1645, 95, 1864, 125), (5, 9, 117, 25)),
                    ('History tabs', (1640, 50, 1910, 92), (10, 18, 140, 33)),
                    ('Digit 1', (36, 850, 370, 913), (172, 30, 176, 41)),
                ):
                    area = tuple(round(v * scale) for v in box)
                    ink = image.crop(area).convert('L').point(lambda v: 255 if v > 115 else 0).getbbox()
                    if not ink or any(abs(a - round(b * scale)) > 1 for a, b in zip(ink, expected)):
                        raise ValueError(f'Unexpected {name} bounds at {width} × {height}: {ink}')
            if i in (3, 6, 65):
                # Shared HUD ink bounds for 2 + 3 =, sin(30) and a full
                # binary OR expression. Compare the line separately from
                # the large result and its independent fitting rules.
                area, expected = {
                    3: ((1540, 171, 1622, 200), (1585, 181, 1613, 190)),
                    6: ((1540, 171, 1622, 200), (1577, 181, 1613, 191)),
                    65: ((500, 51, 1627, 72), (599, 54, 1623, 63)),
                }[i]
                scale = width / 1920
                box = tuple(round(v * scale) for v in area)
                mask = image.crop(box).convert('L').point(lambda v: 255 if v > 95 else 0)
                bounds = mask.getbbox()
                if not bounds or any(abs(b + box[j % 2] - round(expected[j] * scale)) > 1
                                     for j, b in enumerate(bounds)):
                    raise ValueError(f'Expression misaligned in frame {i} at {width} × {height}: {bounds}')
            if i == 6:
                # sin(30°) keeps more digits internally. Only the rounded
                # 0.5 belongs on the display and in the History list.
                scale = width / 1920
                area = tuple(round(v * scale) for v in (1370, 198, 1629, 303))
                ink = image.crop(area).convert('L').point(lambda v: 255 if v > 115 else 0).getbbox()
                if not ink or any(abs(a - b * scale) > 3 for a, b in zip(ink, (130, 21, 238, 88))):
                    raise ValueError('Unexpected Scientific readout for sin(30)')
            if i == 9:
                check_graph_lines(image)
            if 13 <= i <= 17:
                # The shared HUD's style controls peak at 244 before the
                # editor or theme list opens and at 71 under the shade.
                for left, right in ((1529, 1587), (1593, 1719), (1725, 1778), (1784, 1837)):
                    area = tuple(round(v * width / 1920) for v in (left, 105, right, 134))
                    peak = image.crop(area).convert('L').getextrema()[1]
                    low, high = (200, 255) if i == 13 else (45, 88)
                    if not low <= peak <= high:
                        raise ValueError(f'Graph style control at {left} has peak {peak} in frame {i}')
            if i == 14:
                check_invalid_bound(image)
            if i in (15,16,17):
                # The options panel behind this modal has white arrow keys
                # just under its top right corner. They must stay covered.
                bounds = tuple(round(v * width / 1920) for v in (1120, 269, 1290, 313))
                if image.crop(bounds).convert('L').getextrema()[1] > 105:
                    raise ValueError('Graph options visible through the theme list')
            if i in (19, 62):
                # The blue parabola occupies the middle 32 columns of
                # the 100-column vector grid. Check ink AND empty space.
                scale = width / 1920
                period = 3 if i == 19 else 2
                for j in range(34, 66):
                    x = 5 + 1518 * (j + 0.5) / 100
                    area = tuple(round(v * scale) for v in (x - 2, 53, x + 2, 575))
                    rgb = image.crop(area).convert('RGB')
                    blue = ImageChops.subtract(rgb.getchannel('B'), rgb.getchannel('R'))
                    if (blue.getextrema()[1] > 32) != (j % period != period - 1):
                        raise ValueError(f'Incorrect line pattern in column {j} of screenshot {i}')
                if i == 19:
                    pixel = image.getpixel((round(1447 * scale), round(75 * scale)))
                    if max(abs(a - b) for a, b in zip(pixel, (52, 81, 100))) > 8:
                        raise ValueError('Selected trace button covered by toolbar')
            if i in (30, 55):
                # Subtract is selected in English, then Add in Basque. Both
                # radio centers depend on the measured width of the first label.
                for center in (31, 102 if i == 30 else 121):
                    point = tuple(round(v * width / 1920) for v in (center, 191))
                    r, g, b = image.convert('RGB').getpixel(point)
                    if (b - r > 85 and g > 130) != ((center == 31) == (i == 55)):
                        raise ValueError(f'Incorrect radio state at {center} in screenshot {i}')
            if i == 50:
                # The South Africa BYTE grid has a gold HEX outline on
                # green, while the active bits retain the shared HUD blue.
                scale = width / 1920
                area = tuple(round(v * scale) for v in (199, 398, 216, 415))
                glyph = image.crop(area).convert('RGB')
                blue = ImageChops.subtract(glyph.getchannel('B'), glyph.getchannel('R'))
                if blue.getextrema()[1] < 60:
                    raise ValueError('The active bit should be blue')
                fill = image.getpixel((int(256 * scale), int(195 * scale)))
                if max(abs(a - b) for a, b in zip(fill, (31, 70, 56))) > 5:
                    raise ValueError(f'Unexpected HEX selection colour {fill}')
                if width == 1920:
                    # At 720p the border is less than a pixel wide and
                    # the rasterizer blends it with adjacent texels.
                    for y in range(180, 209):
                        for x in range(8, 298) if y in (180, 208) else (8, 297):
                            pixel = image.getpixel((x, y))
                            if max(abs(a - b) for a, b in zip(pixel, (255, 184, 28))) > 3:
                                raise ValueError(f'HEX border misplaced at {x}, {y}')
            if i in (57, 58, 59):
                # A full Memory list has thirteen visible rows. The pointer
                # starts on the tab and then moves to the last row and its MC.
                for row in range(13):
                    top = 134 + row * 71 - (0 if i == 57 else 9)
                    area = tuple(round(v * width / 1920) for v in (1790, top + 4, 1884, top + 27))
                    has_actions = image.crop(area).convert('L').getextrema()[1] > 125
                    if has_actions != (i != 57 and row == 12):
                        raise ValueError(f'Incorrect Memory actions in row {row} of screenshot {i}')
            if i in (60, 61):
                # The viewport fits fourteen full History rows and part
                # of the next. The last page starts with a partial result.
                for row in range(15):
                    y = (139 if i == 60 else 108) + 63 * row
                    area = tuple(round(v * width / 1920) for v in (1868, y - 7, 1896, y + 7))
                    if image.crop(area).convert('L').getextrema()[1] < 130:
                        raise ValueError(f'Missing History result in row {row} of screenshot {i}')
            if i in (63, 64):
                # Scrolling from the first page to the last should move
                # the thumb and leave the opposite end of the track clear.
                for y in (168, 1050):
                    point = (round(1899 * width / 1920), round(y * width / 1920))
                    if (image.getpixel(point)[0] > 65) != ((i == 63) == (y == 168)):
                        raise ValueError(f'Analysis scrollbar misplaced in screenshot {i}')
            if i == 65:
                # This positive QWORD has 63 significant bits. Each binary
                # digit occupies one continuous span of columns at either
                # resolution. A clipped or ellipsized display loses spans.
                box = tuple(round(v * width / 1920) for v in (303, 201, 1624, 282))
                mask = image.crop(box).convert('L').point(lambda v: 255 if v > 110 else 0)
                columns = bytes(mask.getprojection()[0])
                if len(re.findall(b'\x01+', columns)) != 63:
                    raise ValueError('Long binary readout did not show all 63 digits')
                # The shared preview has ink from y=222 through 246.
                # A fixed center for the original 45px font was 6px too low.
                bounds = mask.getbbox()
                for edge, expected in ((1, 222), (3, 247)):
                    if abs(bounds[edge] + box[1] - expected * width / 1920) > 2:
                        raise ValueError(f'Binary readout out of alignment at {bounds} in {box}')
            if i in (65, 67, 68):
                # The bottom of a full BIN or date list used to disappear
                # after the engine ran out of sprites.
                for row in range(14):
                    top = 100 + row * 63
                    area = tuple(round(v * width / 1920) for v in (1646, top + 30, 1897, top + 49))
                    if image.crop(area).convert('L').getextrema()[1] < 75:
                        raise ValueError(f'History result {row} missing in screenshot {i}')
                    if i == 65:
                        for center in (top+17, top+39):
                            area = tuple(round(v * width / 1920) for v in (1646, center-9, 1897, center+9))
                            bounds = image.crop(area).convert('L').point(lambda v: 255 if v > 98 else 0).getbbox()
                            if not bounds or bounds[3]-bounds[1] < round(8 * width / 1920):
                                raise ValueError(f'Binary text too small in row {row} of screenshot {i}')
            if i == 21:
                # The Length screen has 11 in the active field and 1.1
                # in the other. Compare the two digit boxes to the shared
                # HUD. A weight change should not move the baseline.
                scale = width / 1920
                for box, expected in [((12, 338, 342, 458), (10, 28, 105, 103)),
                                      ((14, 580, 424, 709), (11, 34, 115, 122))]:
                    bounds = tuple(round(v * scale) for v in box)
                    pixels = image.crop(bounds).convert('L')
                    actual = pixels.point(lambda value: 255 if value > 112 else 0).getbbox()
                    if not actual or any(abs(a - b * scale) > 3 for a, b in zip(actual, expected)):
                        raise ValueError(f'Unexpected converter digit positions in {bounds} at {actual}')
            if i == 32:
                check_field_outline(image, 210)
            if i in (72, 73):
                check_award_row(image, i == 72)
                # First Steps stays in colour across the All and Unlocked tabs.
                box = tuple(round(v * width / 1920) for v in (43, 239, 91, 287))
                icon = image.crop(box).convert('RGB')
                red, _, blue = icon.split()
                if ImageChops.subtract(red, blue).getextrema()[1] < 100:
                    raise ValueError(f'Missing first achievement image at frame {i}')
                if width == 1920:
                    # The 48px sprite maps to physical pixels at 1080p.
                    # At 720p both edges fall between pixel centres.
                    source = Path(__file__).resolve().parents[3] / 'assets/achievements/RC_001_ACHIEVED.png'
                    with Image.open(source) as art:
                        expected = art.convert('RGBA').convert('RGB').resize(icon.size, Image.Resampling.LANCZOS)
                    error = ImageStat.Stat(ImageChops.difference(icon, expected))
                    if max(error.mean) > 5:
                        raise ValueError(f'Blurred or shifted First Steps icon at frame {i}: {error.mean}')
            if 75 <= i < 80:
                # Dragging a row past the fixed tabs and the bottom margin
                # must leave both regions unchanged, even on a flag theme.
                def region(y0, y1):
                    return image.crop((0, round(y0 * width / 1920), width, round(y1 * width / 1920))).convert('RGB')
                fixed = [region(65, 150), region(1058, 1080)]
                if i in (75, 78):
                    reference = fixed
                else:
                    for before, after in zip(reference, fixed):
                        drift = max(high for _, high in ImageChops.difference(before, after).getextrema())
                        if drift > 12:
                            raise ValueError(f'Achievement list leaked outside its viewport at frame {i} ({drift})')
            image.verify()
    # A missing panel is also stationary. Require both dark background and bright text.
    low, high = panels[0].convert('L').getextrema()
    if high - low < 100:
        raise ValueError('History panel lacks visible text')
    drift = max(high for other in panels[1:]
                for _, high in ImageChops.difference(panels[0], other).getextrema())
    if game == 'twtm':
        check_twtm_motion(panels)
    elif drift > 12:
        raise ValueError(f'History panel shifted or changed during movement (maximum channel difference {drift})')
    # Compare the same row before and after a language/theme switch. New
    # entries displace the older text by one row. Allow a pixel of raster
    # variation in either direction at either supported resolution.
    def entry(frame, row):
        top = 100 + row * 63
        bounds = tuple(round(v * width / 1920) for v in (1645, top + 3, 1908, top + 55))
        with Image.open(files[frame]) as shot:
            return shot.crop(bounds).convert('L').point(lambda v: 255 if v > 117 else 0)

    for original, later, pos in [(21, 42, 0), (21, 54, 1), (30, 55, 1)]:
        first, second = entry(original, 0), entry(later, pos)
        for a, b in ((first, second), (second, first)):
            bright = a.histogram()[255]
            mismatch = ImageChops.subtract(a, b.filter(ImageFilter.MaxFilter(3))).histogram()[255]
            if bright < 100 or mismatch > bright * 0.04:
                raise ValueError(f'History text changed between screenshots {original} and {later}')
    motion = ('History text stayed within one pixel' if game == 'twtm' else
              f'maximum History panel channel difference {drift}/255')
    print(f'{width}x{height} passed, {len(files)} shots, maximum deviation {max(map(float, checks)):.3f}px, '
          f'{motion}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('log', type=Path)
    parser.add_argument('screenshots', type=Path)
    parser.add_argument('--game', choices=('portal2', 'twtm'), default='portal2')
    tests = parser.add_mutually_exclusive_group()
    tests.add_argument('--pickers', action='store_true')
    tests.add_argument('--scroll', action='store_true')
    tests.add_argument('--preferences', action='store_true')
    tests.add_argument('--documents', action='store_true')
    tests.add_argument('--readouts', action='store_true')
    tests.add_argument('--trace-frames', action='store_true')
    parser.add_argument('--workshop-frames', type=Path, nargs=5,
                        metavar=('PLOT', 'FIRST', 'SECOND', 'REPEAT', 'OFF'))
    args = parser.parse_args()
    if args.workshop_frames and not args.trace_frames:
        parser.error('--workshop-frames requires --trace-frames')
    check(args.log, args.screenshots, args.pickers, args.preferences, args.documents, args.readouts,
          args.trace_frames, args.workshop_frames, args.scroll, args.game)
