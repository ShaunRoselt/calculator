"""Exercise the layout of complete text runs, including the 255-frame boundary."""
import base64
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from PIL import Image, ImageChops, ImageDraw

from ..bake.assets import localisations, word_groups


class WordSheets(unittest.TestCase):
    def test_spare_frames_can_hold_shorter_labels(self):
        groups = {16: [0], 20: list(range(1, 254)), 800: [254]}
        self.assertEqual(sorted(word_groups(groups)), [(20, list(range(254))), (800, [254])])

    def test_every_frame_round_trips(self):
        # Different ink extents and fractional advances, including a mark
        # above the baseline and a descender on the last available row.
        images, originals = [], []
        for index in range(512):
            rgba = Image.new('RGBA', (96, 24))
            if index:
                draw = ImageDraw.Draw(rgba)
                draw.rectangle((2, 7, 65 + index % 4, 17), fill=(255, 255, 255, index % 255 + 1))
                draw.point((index % 63, 1 if index % 3 else 23), fill='white')
            png = BytesIO()
            rgba.save(png, format='PNG')
            images.append([72 + index / 1024, base64.b64encode(png.getvalue()).decode()])
            originals.append(rgba.getchannel('A'))
        sheets = {}

        def record(name, frames):
            self.assertNotIn(name, sheets)
            self.assertLessEqual(len(frames), 255)
            self.assertEqual(len({frame.size for frame in frames}), 1)
            sheets[name] = frames

        with TemporaryDirectory() as folder:
            data = dict(tables=[['en']], images=images, dateWidths={}, documents={})
            (Path(folder) / 'locales.json').write_text(json.dumps(data))
            result = localisations(Path(folder), record)
        self.assertEqual(len(result['phrases']), len(images))
        for index, (name, frame, advance, top) in enumerate(result['phrases']):
            self.assertEqual(advance, images[index][0])
            restored = Image.new('L', originals[index].size)
            if name:
                self.assertIn(name, result['wordMetrics'])
                restored.paste(sheets[name][frame].getchannel('A'), (0, top))
            self.assertIsNone(ImageChops.difference(restored, originals[index]).getbbox(), index)
