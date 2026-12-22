"""Build and exercise the shared screens without a game or map compiler."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import subprocess
import tempfile

from ..bake import measure_hud
from ..bake.resources import compile_ui, literal, math_tables
from .reference import append_math_reference, write_controller_reference


def run_replay(root, *args):
    result = subprocess.run(
        [os.environ.get('SQUIRREL', 'sq'), *args],
        cwd=root, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, check=True)
    print(result.stdout, end='')
    # Some Squirrel builds return success after a script exception.
    if not result.stdout.rstrip().endswith('comparisons, 0 differences.'):
        raise SystemExit('Shared UI tests did not finish successfully')


def check_analysis(root):
    # Read current source and regenerate the JS results on every invocation.
    # No dependency on a previously compiled map or a particular display.
    fixture = json.loads(subprocess.check_output(
        ['node', 'mods/source1/tests/analysis_reference.mjs', '--standalone'], cwd=root))
    tables = math_tables(fixture['data'])
    tables['analysisReference'] = fixture['rows']
    with tempfile.TemporaryDirectory() as folder:
        script = Path(folder) / 'analysis.nut'
        source = ''.join(f'{key} <- {literal(value)}\n' for key, value in tables.items())
        script.write_text(source.replace('\u202f', ' '), encoding='utf-8')
        run_replay(root, 'mods/source1/tests/check_analysis.nut', script)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--analysis', action='store_true', help='Compare graph analysis only, without building the HUD')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[3]
    if args.analysis:
        return check_analysis(root)
    work = root / '.build-tools/source1'
    stage = work / 'chamber'
    frames = {}

    def record_sheet(key, images, *, opaque=False):
        # No game-specific textures are written. Keep the dimensions and
        # frame counts checked by the renderer and by each game's packer.
        if not images or len(images) > 255 or len({image.size for image in images}) != 1:
            raise ValueError(f'Invalid frames for {key}')
        frames[key] = len(images)

    # Both jobs read the same sources but write separate files. Join before
    # generating conversions, which need the newly measured unit controls.
    with ThreadPoolExecutor(max_workers=1) as worker:
        reference = worker.submit(write_controller_reference, stage)
        measure_hud(work)
        shared = compile_ui(work, 1250, record_sheet)
        (stage / 'shared.nut').write_text(shared)
        (stage / 'materials.nut').write_text('frames <- ' + literal(frames) + '\n')
        reference.result()
    append_math_reference(stage, [])
    run_replay(root, 'mods/source1/tests/check_ui.nut', stage)
    subprocess.run(['node', 'mods/source1/tests/plot-samples.mjs', stage], cwd=root, check=True)


if __name__ == '__main__':
    main()
