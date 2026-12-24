"""Start the standalone chamber, or a developer preview of the shared JS controller."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from build import GAME, GAMES, PROTON, PREFIX, STEAM, HERE, ROOT, WORK, build, build_hud

NATIVE = os.name == 'nt'
ELECTRON = ROOT / 'node_modules/electron/dist' / ('electron.exe' if NATIVE else 'electron')
CONTENT = GAME / 'portal2'
LOG = CONTENT / 'roselt_calculator.log'


@contextmanager
def runtime():
    materials = CONTENT / 'materials/roselt_calculator'
    scripts = CONTENT / 'scripts/vscripts/roselt_calculator'
    if any(os.path.lexists(p) for p in [LOG, materials, scripts]):
        raise RuntimeError('Calculator runtime files already exist. Check for another calculator session.')
    # These are transient 8 MiB images. Prefer RAM to writing frames to the Steam library.
    ram = Path('/dev/shm')
    use_ram = ram.is_dir() and shutil.disk_usage(ram).free >= 64 * 1024**2
    with tempfile.TemporaryDirectory(dir=ram if use_ram else WORK, prefix='roselt-') as tmp:
        scripts.mkdir(parents=True)
        try:
            materials.parent.mkdir(exist_ok=True)
            if use_ram:
                materials.symlink_to(tmp, target_is_directory=True)
            else:
                materials.mkdir()
            try:
                yield
            finally:
                if use_ram:
                    materials.unlink()
                else:
                    shutil.rmtree(materials)
        finally:
            shutil.rmtree(scripts)
            LOG.unlink(missing_ok=True)


def play_chamber(rebuild=False, game='portal2'):
    """Run the installed standalone map. No log bridge, renderer or generated files at runtime."""
    target = GAMES[game]
    root = target.root(GAME)
    if rebuild or not (target.maps(GAME) / 'roselt_calculator.bsp').is_file():
        from workshop import pack
        pack(game=game)
    args = [root/'portal2.exe', '-game', target.content, '-novid', '+map', 'roselt_calculator']
    env = dict(os.environ, SteamAppId=target.app_id, SteamGameId=target.app_id)
    if not NATIVE:
        prefix = WORK.parent / game / 'prefix'
        prefix.mkdir(parents=True, exist_ok=True)
        env.update(STEAM_COMPAT_CLIENT_INSTALL_PATH=str(STEAM),
                   STEAM_COMPAT_DATA_PATH=str(prefix), WINEDEBUG='-all')
        args = [PROTON, 'run', *args]
    subprocess.run(args, cwd=root, env=env, check=True)


def play_preview(smoke):
    name = 'roselt_test' if smoke else 'roselt_preview'
    env = dict(os.environ, ROSELT_GAME=str(CONTENT), ROSELT_SMOKE='1' if smoke else '0')
    args = [GAME/'portal2.exe', '-insecure', '-novid', '-noassert', '+con_logfile', LOG.name, '+map', name]
    if smoke:
        args[1:1] = ['-windowed', '-noborder', '-w', '1920', '-h', '1080', '-nojoy']
    (WORK/'electron').mkdir(parents=True, exist_ok=True)
    with runtime(), subprocess.Popen([ELECTRON, HERE/'bridge.cjs'], cwd=ROOT, env=env,
                                    stdout=subprocess.PIPE, stdin=subprocess.PIPE, text=True) as helper:
        try:
            if not any(line.strip() == 'READY' for line in helper.stdout):
                raise RuntimeError('Calculator helper failed to start')
            if not NATIVE:
                env.update(STEAM_COMPAT_CLIENT_INSTALL_PATH=str(STEAM),
                           STEAM_COMPAT_DATA_PATH=str(PREFIX), WINEDEBUG='-all',
                           SteamAppId='620', SteamGameId='620')
                args = [PROTON, 'run', *args]
                if smoke and shutil.which('gamescope'):
                    args = ['gamescope', '--backend', 'headless', '-w', '1920', '-h', '1080', '-r', '60', '--', *args]
            with (WORK/'game.log').open('wb') as out:
                subprocess.run(args, cwd=GAME, env=env, stdout=out, stderr=subprocess.STDOUT, check=True)
            if helper.poll() is not None:
                raise RuntimeError('Calculator helper stopped unexpectedly')
            if smoke:
                shutil.copyfile(LOG, WORK/'test.log')
        finally:
            helper.stdin.close()
            try:
                helper.wait(5)
            except subprocess.TimeoutExpired:
                helper.terminate()


def prepare_test():
    env = dict(os.environ, ROSELT_TEST_ACTIONS=str(WORK/'actions.json'))
    subprocess.run([sys.executable, HERE.parent/'panorama/check_parity.py'], env=env, cwd=ROOT, check=True)
    subprocess.run([ELECTRON, HERE/'check.cjs'], cwd=ROOT, check=True)


def verify_test():
    actual = (WORK/'events.log').read_text().splitlines()
    expected = [g[0] for g in json.loads((WORK/'gestures.json').read_text())]
    if expected != actual:
        for i, (want, got) in enumerate(zip(expected, actual)):
            if want != got:
                raise RuntimeError(f'Gesture {i + 1} expected {want}, got {got}')
        raise RuntimeError(f'Expected {len(expected)} gestures, got {len(actual)}')
    log = (WORK/'test.log').read_text(errors='replace')
    if 'ROSELT done' not in log or 'AN ERROR HAS OCCURRED' in log:
        raise RuntimeError('Portal 2 did not complete the smoke test. See test.log.')
    print(f'Portal 2 confirmed all {len(expected)} gestures and commands.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--game', choices=GAMES, default='portal2')
    parser.add_argument('--smoke', action='store_true', help='Test the preview controller')
    parser.add_argument('--preview', action='store_true', help='Use the local Electron renderer')
    parser.add_argument('--rebuild', action='store_true')
    args = parser.parse_args()
    if not args.preview and not args.smoke:
        play_chamber(args.rebuild, args.game)
        sys.exit(0)
    if args.game != 'portal2':
        parser.error('The Electron preview and smoke test require Portal 2')
    if not ELECTRON.exists():
        raise FileNotFoundError('Install the calculator dependencies with npm ci first.')
    if args.rebuild or args.smoke or not (WORK/'hud/index.html').exists():
        build_hud(WORK/'hud')
    if args.smoke:
        prepare_test()
        screenshots = CONTENT / 'screenshots'
        before = set(screenshots.glob('roselt_test*.tga'))
    build(args.smoke)
    play_preview(args.smoke)
    if args.smoke:
        # Keep generated captures and the test-only chamber out of the play library.
        captures = WORK / 'captures'
        captures.mkdir(exist_ok=True)
        new = sorted(set(screenshots.glob('roselt_test*.tga')) - before)
        for i, image in enumerate(new):
            shutil.move(image, captures / f'{i:02}.tga')
        test_map = CONTENT / 'maps/roselt_test.bsp'
        if test_map.read_bytes() == (WORK/'roselt_test.bsp').read_bytes():
            test_map.unlink()
        verify_test()
