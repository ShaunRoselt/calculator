"""Pack a single Portal 2 chamber. Only the authoring machine runs Electron."""
import argparse
from io import BytesIO
from pathlib import Path
import shutil
import struct
import subprocess
from tempfile import TemporaryDirectory
import zipfile

from build import HERE, WORK, block, build, entity
from steam_cloud import check_size, MAX_FILE_BYTES, MAX_WRITE_BYTES
from source1.bake import measure_hud
from source1.bake.resources import compile_ui, literal, texture

SOURCE = HERE / 'chamber'
SOURCE1 = HERE.parent / 'source1'
STAGE = WORK / 'chamber'


def resources():
    assets = {}
    textures = {}
    frame_counts = {}
    entities = [entity('info_target', 'rc_surface', spawnflags=1)]
    count = 1250

    def sheet(key, images, *, opaque=False):
        """Sprite frame indices in Source wrap at the last frame."""
        frame_counts[key] = len(images)
        # Preserve fine borders and flag diagonals in the translucent theme
        # picker as well as in the opaque icons and backgrounds.
        preview = key == 'themeCard' or key.startswith('previews')
        frames = [texture(im, opaque=opaque, lossless=preview) for im in images]
        assert frames and len(frames) <= 255 and len({len(f) for f in frames}) == 1
        if len(frames)>1:
            frames.append(frames[-1])
        header = bytearray(frames[0][:80])
        struct.pack_into('<H',header,24,len(frames))
        name = 'sprites/roselt_map/'+key
        # Cards with different heights can share identical rounded ends.
        # Keep the material names stable and store the texture just once.
        data = bytes(header)+b''.join(f[80:] for f in frames)
        base = textures.setdefault(data, name)
        assets['materials/'+base+'.vtf'] = data
        assets['materials/'+name+'.vmt'] = block('Sprite', {
            '$basetexture':base, '$spriterendermode':2, '$spriteorientation':'vp_parallel',
            '$translucent':1, '$vertexcolor':1, '$vertexalpha':1, '$ignorez':1})
        # Precache on map load. All drawable slots use the largest frame count
        # at spawn so changing model keeps the whole range addressable.
        entities.append(entity('env_sprite','rc_asset_'+key,'-80 0 0',scale=0.1,
            spawnflags=1,parentname='rc_surface',rendermode=2,renderamt=255,model=name+'.vmt'))

    source = compile_ui(WORK, count, sheet)
    # The independent replay takes the exact source before adding game code.
    shared = source
    for part in ('sprites.nut', 'session.nut'):
        source += (SOURCE / part).read_text() + '\n'
    for i in range(count+2):
        entities.append(entity('env_sprite','rc_slot'+str(i),'-80 0 0',scale=0.1,
            spawnflags=1,parentname='rc_surface',rendermode=2,renderamt=255,
            framerate='0.00001',model='sprites/roselt_map/type.vmt'))
    # A layout test can be reading the previous runtime while a test map
    # is being packed. Never expose a partially written Squirrel program.
    scripts = {'shared.nut': shared, 'materials.nut': 'frames <- '+literal(frame_counts)+'\n',
               'runtime.nut': source}
    with TemporaryDirectory(dir=STAGE) as tmp:
        for name, text in scripts.items():
            path = Path(tmp) / name
            path.write_text(text)
            path.replace(STAGE / name)
    return dict(name='roselt_calculator', entities=''.join(entities),
                assets=assets, script=source.encode())


def plot_sample_script():
    fixture = subprocess.check_output(['node', SOURCE1/'tests/plot-samples.mjs', '--fixture'])
    return fixture + (SOURCE/'game_samples.nut').read_bytes()


DRIVERS = {
    'test': 'test', 'input': 'replay', 'replay': 'replay', 'analysis': 'analysis',
    'pickers': 'pickers', 'preferences': 'preferences', 'documents': 'documents',
    'trace-frames': 'trace', 'controls': 'controls', 'scroll': 'scroll',
    'scroll-stress': 'scroll', 'plot-samples': 'samples',
}
SUITE_TARGETS = ('release', *DRIVERS)


def test_chamber(base, driver):
    # The compiled UI and texture bytes are immutable. Give each test its
    # own asset table so adding the replay fixture cannot affect other maps.
    chamber = dict(base, name='roselt_native_test', assets=base['assets'].copy())
    chamber['entities'] += entity('logic_script','rc_test',vscripts='roselt/native_test.nut')
    if driver == 'plot-samples':
        script = plot_sample_script()
    else:
        name = 'test.nut' if driver == 'test' else 'game_' + DRIVERS[driver] + '.nut'
        script = (SOURCE/name).read_bytes()
    if driver == 'input':
        script = b'inputOnly <- true\n' + script
    if driver == 'scroll-stress':
        script = b'repeatScroll <- true\n' + script
    if driver in ('analysis', 'replay'):
        if driver == 'analysis':
            from source1.tests.reference import analysis_fixture
            fixture = analysis_fixture().encode()
        else:
            fixture = (STAGE/'reference.nut').read_bytes()
        chamber['script'] += b'\n' + fixture + b'\n' + (SOURCE1/'tests/compare.nut').read_bytes()
    chamber['assets']['scripts/vscripts/roselt/native_test.nut'] = script
    return chamber


def pack(test=False, bake=True, replay=False, pickers=False, preferences=False, documents=False,
         samples=False, trace_frames=False, analysis=False, controls=False, input_only=False, scroll=False,
         suite=None, scroll_stress=False):
    flags = {'test': test, 'input': input_only, 'replay': replay, 'analysis': analysis,
             'pickers': pickers, 'preferences': preferences, 'documents': documents,
             'trace-frames': trace_frames, 'controls': controls, 'scroll': scroll,
             'scroll-stress': scroll_stress, 'plot-samples': samples}
    selected = [name for name, enabled in flags.items() if enabled]
    if len(selected) > 1 or (suite is not None and (not suite or selected or set(suite).difference(SUITE_TARGETS))):
        raise ValueError('Choose one test or a suite of named tests')
    if bake:
        measure_hud(WORK)
    targets = dict.fromkeys(suite) if suite else selected or ['release']
    chamber = resources()
    for target in targets:
        folder = WORK/'suite'/target if suite else None
        if folder:
            folder.mkdir(parents=True, exist_ok=True)
        test = target != 'release'
        pack_map(test_chamber(chamber, target) if test else chamber, test=test, output_dir=folder)


def pack_map(chamber, *, test, output_dir=None):
    path = build(chamber=chamber, output_dir=output_dir)
    contents = path.read_bytes()
    offset, size = struct.unpack_from('<ii',contents,8+40*16)
    with zipfile.ZipFile(BytesIO(contents[offset:offset+size])) as z:
        assert z.testzip() is None
        assert set(z.namelist()) == set(chamber['assets']) | {'scripts/vscripts/roselt/main.nut'}
        assert b'roselt_calculator/frame' not in contents
        assert all(filename.endswith(('.nut','.vtf','.vmt')) for filename in z.namelist())
        if not test:
            check_size(len(contents))
            writes = (len(contents) + MAX_WRITE_BYTES - 1) // MAX_WRITE_BYTES
            mib = 1024 ** 2
            print(f'Steam Cloud staging uses {writes} {"write" if writes == 1 else "writes"} '
                  f'for {len(contents) / mib:.2f} MiB. '
                  f'Limits are {MAX_WRITE_BYTES // mib} MiB per write and {MAX_FILE_BYTES // mib} MiB per file.')
            assert not any(key in contents for key in (b'rc_test', b'quit', b'replayBatch', b'+attack', b'PROBE'))
            if output_dir is None:
                (WORK/'workshop').mkdir(exist_ok=True)
                shutil.copyfile(path, WORK/'workshop'/path.name)
        print('Packed',len(z.namelist()),'native resources.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cached', action='store_false', dest='bake', help='Use the existing HUD measurements')
    tests = parser.add_mutually_exclusive_group()
    tests.add_argument('--suite', nargs='+', choices=SUITE_TARGETS,
                       help='Compile once and save selected tests or a release candidate under suite/ without installing them')
    tests.add_argument('--test',action='store_true')
    tests.add_argument('--replay',action='store_true')
    tests.add_argument('--input', dest='input_only', action='store_true', help='Run just the pointer, clipboard and readout portion of the replay')
    tests.add_argument('--analysis', action='store_true', help='Replay only the graph analysis comparisons in Portal 2')
    tests.add_argument('--pickers',action='store_true')
    tests.add_argument('--controls', action='store_true', help='Click both ends of translated buttons in Portal 2')
    tests.add_argument('--scroll', action='store_true', help='Check for stale labels after dragging scrollbars')
    tests.add_argument('--scroll-stress', action='store_true', help='Repeat the five-list drag test three times in one session')
    tests.add_argument('--preferences',action='store_true')
    tests.add_argument('--documents',action='store_true')
    tests.add_argument('--plot-samples', dest='samples', action='store_true')
    tests.add_argument('--trace-frames', action='store_true')
    pack(**vars(parser.parse_args()))
