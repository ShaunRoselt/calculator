"""Write a Squirrel fixture from the actual CS2, Dota 2 and preview parity run."""
import json
import os
from pathlib import Path
import subprocess
import sys

root=Path(__file__).resolve().parents[3]


def analysis_fixture(*flags):
    rows = json.loads(subprocess.check_output(
        ['node', Path(__file__).with_name('analysis_reference.mjs'), *flags], cwd=root))
    return 'analysisReference <- ' + json.dumps(rows, ensure_ascii=False).replace('\u202f', ' ') + '\n'


def write_controller_reference(stage, precision=False):
    """Replay the three controllers independently of the measured HUD."""
    stage.mkdir(parents=True, exist_ok=True)
    path=stage/('precision_cases.json' if precision else 'reference.json')
    subprocess.run([sys.executable,'mods/panorama/check_parity.py'],cwd=root,check=True,
                   env=dict(os.environ,ROSELT_CHAMBER_REFERENCE=str(path),ROSELT_CHAMBER_PRECISION='1' if precision else ''))
    data=json.loads(path.read_text())
    # The analysis renderer restores narrow spacing between groups of digits.
    path.with_suffix('.nut').write_text('reference <- '+json.dumps(data,ensure_ascii=False).replace('\u202f',' ')+'\n')


def write_fixture(stage, flags):
    stage.mkdir(parents=True,exist_ok=True)
    if '--traces' in flags:
        rows=subprocess.check_output(['node',Path(__file__).with_name('trace_reference.mjs')],cwd=root,text=True)
        (stage/'traces.nut').write_text('traceReference <- '+rows+'\n')
        print('Generated',sum(len(row[4]) for row in json.loads(rows)),'trace comparisons')
        return
    if '--dates' in flags:
        dates=subprocess.check_output(['node',Path(__file__).with_name('date_reference.mjs')],cwd=root,text=True)
        (stage/'dates.nut').write_text('dateReference <- '+dates+'\n')
        print('Generated',len(json.loads(dates)),'date comparisons')
        return
    precision='--precision' in flags
    write_controller_reference(stage, precision)
    if not precision:
        append_math_reference(stage, flags)


def append_math_reference(stage, flags):
    """Conversions need the finished HUD's controls.json."""
    def conversion_rows(*flags):
        return json.loads(subprocess.check_output(['node',Path(__file__).with_name('converter_reference.mjs'),stage/'controls.json',*flags],cwd=root))

    def write_conversions(stream, rows):
        stream.write('conversionReference <- '+json.dumps(rows,ensure_ascii=False).replace('\u202f',' ')+'\n')

    with (stage/'reference.nut').open('a') as stream:
        stream.write(analysis_fixture())
        write_conversions(stream, conversion_rows())
    if '--all-units' in flags:
        # Limit the number of distinct string literals compiled into one function.
        rows=conversion_rows('--all-units')
        files=[]
        for start in range(0,len(rows),12000):
            batch=f'units{len(files)}.nut'
            files.append(batch)
            with (stage/batch).open('w') as stream:
                write_conversions(stream, rows[start:start+12000])
        (stage/'unit_batches.nut').write_text('unitBatches <- '+json.dumps(files)+'\n')
    if '--explore' in flags:
        with (stage/'explore.nut').open('w') as stream:
            stream.write(analysis_fixture('--explore'))
