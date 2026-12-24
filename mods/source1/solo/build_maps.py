"""Build standalone, host-only calculator maps for TF2 and Left 4 Dead 2."""
import argparse
from io import BytesIO
import os
from pathlib import Path
import shutil
from struct import unpack_from
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from PIL import Image

HERE = Path(__file__).resolve().parent
COMMON = HERE.parent
MODS = COMMON.parent
sys.path.insert(0, str(MODS))

from portal2.build import ROOT, STEAM, WORK, compile_room, entity, run, win, write_bsp
from source1.bake import measure_hud
from source1.bake.resources import literal, texture
from source1.bake.sheets import compile_sheets
from source1.room import block, room
from source1.solo.room import display_room

LIBRARY = STEAM / 'steamapps/common'
LEFT = Path(os.environ.get('L4D2_DIR', LIBRARY/'Left 4 Dead 2'))
TEAM = Path(os.environ.get('TF2_DIR', LIBRARY/'Team Fortress 2'))
NAME = 'roselt_calculator'
COUNT = 1250


def template(folder, left):
    if not left:
        compile_room()
        return display_room((WORK/'room.bsp').read_bytes(), False)
    vmf = folder/'room.vmf'
    vmf.write_text(room() + block('entity', dict(classname='info_player_start', origin='0 0 -1136')))
    run([LEFT/'bin/vbsp.exe', '-game', win(LEFT/'left4dead2'), win(vmf)], 'l4d2-vbsp.log', cwd=LEFT)
    return display_room(vmf.with_suffix('.bsp').read_bytes(), True)


def map_entities(left):
    text = block('', dict(classname='worldspawn', skyname='sky_black_nofog'))
    text += entity('info_player_start', 'start', '0 0 -1136')
    if left:
        text += entity('info_director', 'director')
        text += entity("postprocess_controller", "rc_post", spawnflags=1, grainstrength=0,
                       topvignettestrength=0, vignettestart=1, vignetteend=2, fadetime=0)
        text += entity("env_tonemap_controller", "rc_light", spawnflags=1)
    else:
        text += entity("tf_logic_training_mode", "rc_training")
        for team in (2, 3):
            text += entity('info_player_teamspawn', f'team{team}', f'{team*100} 0 -1136', TeamNum=team)
    text += entity('point_viewcontrol', 'rc_cam', '0 0 9000', spawnflags=8, wait=-1)
    text += entity('logic_script', 'rc', vscripts='roselt/main.nut')
    for i in range(COUNT+2):
        text += entity('env_sprite', f'rc_slot{i}', '-80 0 9000', scale=0.1, spawnflags=1,
                       rendermode=2, renderamt=255, framerate='0.00001', model='sprites/roselt_map/type.vmt')
    return text


def addon(bsp):
    with TemporaryDirectory(dir=bsp.parent) as tmp:
        stage = Path(tmp)/NAME
        for path in ('maps', 'missions', 'materials/vgui/maps'):
            (stage/path).mkdir(parents=True)
        shutil.copyfile(bsp, stage/'maps'/bsp.name)
        shutil.copyfile(MODS/'l4d2/addoninfo.txt', stage/'addoninfo.txt')
        shutil.copyfile(MODS/'l4d2/mission.txt', stage/'missions'/f'{NAME}.txt')
        icon = Image.open(ROOT/'assets/icons/app-icon-dark.png').convert('RGBA')
        art = Image.new('RGB', (512,512), (32,33,38))
        art.paste(icon.resize(art.size, Image.Resampling.LANCZOS), mask=icon.getchannel('A').resize(art.size))
        art.save(stage/'addonimage.jpg', quality=95)
        base = stage/'materials/vgui/maps'/NAME
        base.with_suffix('.vtf').write_bytes(texture(art, opaque=True))
        base.with_suffix('.vmt').write_text(block('UnlitGeneric', {
            '$basetexture':f'vgui/maps/{NAME}', '$vertexcolor':1, '$vertexalpha':1, '$ignorez':1}))
        run([LEFT/'bin/vpk.exe', win(stage)], 'l4d2-vpk.log', cwd=LEFT)
        return Path(shutil.move(stage.with_suffix('.vpk'), bsp.with_suffix('.vpk')))


def read_dictionary(path):
    # L4D2 writes this file to a loose map on first launch. It cannot
    # update a BSP mounted from inside a read-only Workshop VPK.
    with path.open('rb') as f:
        if f.read(8) != b'VBSP\x15\0\0\0':
            raise ValueError('Expected an L4D2 map')
        f.seek(12 + 40*16)
        start, size = unpack_from('<II', f.read(8))
        f.seek(start)
        with ZipFile(BytesIO(f.read(size))) as pak:
            if 'scripts/vscripts/roselt/main.nut' not in pak.namelist():
                raise ValueError('Expected a Roselt Calculator map')
            return pak.read('stringtable_dictionary.dct')


def build(games, cached, install, dictionary=None):
    WORK.mkdir(parents=True, exist_ok=True)
    if not cached:
        measure_hud(WORK)
    shared, assets, models, _ = compile_sheets(WORK, COUNT, multiplayer=True)
    # Precache textures in script. One extra edict per texture would
    # consume the slots needed by players, weapons and the Director.
    precache = 'function Precache(){foreach(m in '+literal(list(models.values()))+')PrecacheModel(m)}'
    for game in games:
        left = game == 'l4d2'
        folder = ROOT/'.build-tools'/game
        folder.mkdir(parents=True, exist_ok=True)
        script = '\n'.join([precache, (COMMON/'pointer.nut').read_text(), shared,
                            (HERE/'sprites.nut').read_text(), (MODS/game/'game.nut').read_text(),
                            (HERE/'session.nut').read_text()])
        assets['scripts/vscripts/roselt/main.nut'] = script.encode()
        if left:
            assets['scripts/vscripts/roselt/quiet.nut'] = (MODS/'l4d2/quiet.nut').read_bytes()
            if dictionary:
                assets['stringtable_dictionary.dct'] = read_dictionary(dictionary)
            else:
                print('For release, generate the L4D2 string table and rebuild with --dictionary-from.')
        bsp = write_bsp(map_entities(left), assets, NAME, folder,
                        template=template(folder, left), l4d2=left)
        with bsp.open('rb') as f:
            f.seek((12 if left else 8)+40*16)
            start, size = unpack_from('<II', f.read(8))
            f.seek(start)
            with ZipFile(BytesIO(f.read(size))) as pak:
                if pak.testzip() or set(pak.namelist()) != set(assets):
                    raise ValueError(f'Invalid map archive in {bsp}')
        package = addon(bsp) if left else bsp
        print('Workshop package', package)
        if install:
            destination = LEFT/'left4dead2/addons' if left else TEAM/'tf/maps'
            shutil.copyfile(package, destination/package.name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cached', action='store_true', help='reuse previously measured HUD layouts')
    parser.add_argument('--game', choices=('l4d2', 'tf2'))
    parser.add_argument('--install', action='store_true', help='copy to local game folders')
    parser.add_argument('--dictionary-from', type=Path, metavar='BSP',
                        help='reuse the dictionary generated by L4D2 in a loose calculator map')
    args = parser.parse_args()
    build([args.game] if args.game else ['tf2', 'l4d2'], args.cached, args.install, args.dictionary_from)
