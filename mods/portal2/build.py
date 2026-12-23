"""Build and pack the Portal 2 single player calculator chamber."""
import argparse
import json
from io import BytesIO
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE.parent))
from source1.preview.hud import build_hud

WORK = ROOT / '.build-tools/portal2'
STEAM = Path.home() / '.local/share/Steam'
GAME = Path(os.environ.get('PORTAL2_DIR', STEAM / 'steamapps/common/Portal 2')).resolve()
PROTON = Path(os.environ.get('CALCULATOR_PROTON', GAME.parent / 'Proton - Experimental/proton'))
PREFIX = WORK / 'prefix'


def run(args, log):
    native = os.name == 'nt'
    env = dict(os.environ, STEAM_COMPAT_CLIENT_INSTALL_PATH=str(STEAM),
               STEAM_COMPAT_DATA_PATH=str(PREFIX), WINEDEBUG='-all,err+all')
    PREFIX.mkdir(parents=True, exist_ok=True)
    if not native:
        args = [PROTON, "runinprefix" if (PREFIX / "pfx").exists() else "run", *args]
    with (WORK / log).open('wb') as output:
        subprocess.run(args, cwd=GAME, env=env, stdout=output, stderr=subprocess.STDOUT, check=True)


def win(path):
    return str(path) if os.name == 'nt' else 'Z:' + str(path).replace('/', '\\')


def block(name, fields, other=''):
    lines = [name, '{']
    lines.extend(f'"{key}" "{value}"' for key, value in fields.items())
    return '\n'.join([*lines, other, '}', ''])


def box(start, end):
    sides = ''
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for positive in (False, True):
            p = list(start)
            p[a] = end[a] if positive else start[a]
            q, r = p.copy(), p.copy()
            q[b], r[c] = end[b], end[c]
            if positive:
                q, r = r, q
            plane = ' '.join('(%d %d %d)' % tuple(v) for v in [p, q, r])
            u = '0 1 0' if a == 0 else '1 0 0'
            v = '0 -1 0' if a == 2 else '0 0 -1'
            sides += block('side', dict(plane=plane, material='tools/toolsblack',
                uaxis=f'[{u} 0] 0.25', vaxis=f'[{v} 0] 0.25', lightmapscale=32))
    return block('solid', {}, sides)


def room():
    walls = ''
    for i in range(3):
        for sign in [-1, 1]:
            lo, hi = [-1152] * 3, [1152] * 3
            lo[i] = -1216 if sign < 0 else 1152
            hi[i] = lo[i] + 64
            walls += box(lo, hi)
    return block('world', dict(id=1, classname='worldspawn', skyname='sky_black_nofog'), walls)


def compile_room():
    name = WORK / 'room'
    vmf = room() + block('entity', dict(classname='info_player_start', origin='0 0 -1136'))
    source = name.with_suffix('.vmf')
    if source.is_file() and source.read_text() == vmf and name.with_suffix('.bsp').is_file():
        return
    scratch = GAME / 'sdk_content/roselt_calculator'
    scratch.mkdir(exist_ok=True, parents=True)
    (scratch / 'room.vmf').write_text(vmf)
    run([GAME / 'bin/vbsp.exe', '-game', win(GAME / 'portal2'), win(scratch / 'room.vmf')], 'compile.log')
    shutil.copyfile(scratch / 'room.bsp', WORK / 'room.bsp')
    source.write_text(vmf)


def write_bsp(entities, assets, name, output_dir=None):
    # Replace only the entity and pakfile lumps. Keep Valve's brush geometry and visibility.
    contents = bytearray((WORK / 'room.bsp').read_bytes())
    if contents[:4] != b'VBSP':
        raise ValueError('VBSP did not produce a Source map')
    archive = BytesIO()
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_STORED) as z:
        for path, data in assets.items():
            # ZipInfo defaults to a fixed timestamp. Identical map inputs
            # must yield the same Workshop file across separate builds.
            z.writestr(zipfile.ZipInfo(path), data)
    for index, lump in [(0, entities.encode() + b'\0'), (40, archive.getvalue())]:
        contents.extend(b'\0' * (-len(contents) % 4))
        struct.pack_into('<ii', contents, 8 + 16 * index, len(contents), len(lump))
        contents.extend(lump)
    target = (output_dir or WORK) / (name + '.bsp')
    target.write_bytes(contents)
    print(target, len(contents))
    return target


def entity(kind, name, pos='0 0 0', extra='', **kwargs):
    return block('', dict(classname=kind, targetname=name, origin=pos, **kwargs), extra)


def build(smoke=False, chamber=None, *, output_dir=None):
    compile_room()
    name = 'roselt_test' if smoke else 'roselt_preview'
    if chamber:
        name = chamber['name']
    entities = block('', dict(classname='worldspawn', skyname='sky_black_nofog'))
    entities += entity('info_player_start', 'spawn', '512 512 -1140' if chamber else '-160 0 -1140')
    entities += entity('info_target', 'rc_eyes')
    entities += entity('info_target', 'rc_ref')
    entities += entity('logic_measure_movement', 'rc_measure', MeasureTarget='!player',
                       MeasureReference='rc_ref', Target='rc_eyes', TargetReference='rc_ref', MeasureType=1)
    events = dict(Attack='hit()', Attack2='shortcut(0)', Forward='scroll(-1)', Back='scroll(1)',
                  MoveLeft='shortcut(1)', MoveRight='shortcut(2)')
    outputs = {'Pressed' + k: f'rc,RunScriptCode,{v},0,-1' for k, v in events.items()}
    if chamber:
        outputs['PressedAttack'] = 'rc,RunScriptCode,primary(true),0,-1'
        outputs['UnpressedAttack'] = 'rc,RunScriptCode,primary(false),0,-1'
        outputs['PressedAttack2'] = 'rc,RunScriptCode,secondary(true),0,-1'
        outputs['UnpressedAttack2'] = 'rc,RunScriptCode,secondary(false),0,-1'
    for key in ['Forward', 'Back']:
        outputs['Unpressed' + key] = 'rc,RunScriptCode,scroll(0),0,-1'
    signals = ''
    if smoke:
        # A held input can span multiple game frames. Wait for game_ui to
        # acknowledge both edges before advancing the automated interaction.
        for key in events:
            signals += f'"Pressed{key}" "rc_smoke,RunScriptCode,release(),0,-1"\n'
            signals += f'"Unpressed{key}" "rc_smoke,RunScriptCode,advance(),0,-1"\n'
    entities += entity('game_ui', 'rc_input', spawnflags=96, FieldOfView=-1, extra=signals, **outputs)
    for target, color in [('rc_mouse', '255 255 255'), ('rc_dark_mouse', '0 0 0')]:
        entities += entity('game_text', target, message='+', color=color, x=0.5, y=0.5,
                           fadein=0, fadeout=0, holdtime=0.11, effect=0, channel=3 if target == 'rc_dark_mouse' else 1, spawnflags=1)
    entities += entity('logic_script', 'rc', vscripts='roselt/main.nut')
    script = (HERE / 'input.nut').read_bytes() + b'\n'
    if chamber:
        entities += chamber['entities']
        # Each suite member gets its own main script. Leave the shared
        # material table untouched regardless of the order of builds.
        assets = chamber['assets'].copy()
        script += chamber['script']
    else:
        assets = {}
        script += (HERE / 'main.nut').read_bytes()
        entities += entity('env_screenoverlay', 'rc_overlay', OverlayName1='roselt_calculator/screen', OverlayTime1=-1)
        entities += entity('game_text', 'rc_hint', message='Start Roselt Calculator with the Portal 2 launcher.',
                           color='255 255 255', x=-1, y=-1, fadein=0, fadeout=0, holdtime=30,
                           effect=0, channel=2, spawnflags=1)
    assets['scripts/vscripts/roselt/main.nut'] = script
    if smoke:
        entities += entity('logic_script', 'rc_smoke', vscripts='roselt/smoke.nut')
        gestures = json.loads((WORK / 'gestures.json').read_text())
        for gesture in gestures:
            if len(gesture) == 1:
                if not re.fullmatch(r'![a-zA-Z0-9 .^()]+', gesture[0]):
                    raise ValueError('Invalid test command')
            elif not (len(gesture) == 3 and re.fullmatch(r'\w+', gesture[0]) and
                      all(type(n) is int and 0 <= n < 1920 for n in gesture[1:])):
                raise ValueError('Invalid gesture')
        script = (HERE / 'smoke.nut').read_text() + '\ngestures <- ' + json.dumps(gestures, indent=1)
        assets['scripts/vscripts/roselt/smoke.nut'] = script.encode()
    path = write_bsp(entities, assets, name, output_dir)
    if output_dir is None:
        shutil.copy2(path, GAME / 'portal2/maps')
    return path


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--smoke', action='store_true')
    parser.add_argument('--map-only', action='store_true')
    args = parser.parse_args()
    WORK.mkdir(exist_ok=True, parents=True)
    if not args.map_only:
        build_hud(WORK / 'hud')
    build(args.smoke)
