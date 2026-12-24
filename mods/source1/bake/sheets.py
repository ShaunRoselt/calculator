"""Compile the same artwork for every native Source 1 map."""
import struct

from .resources import compile_ui, texture
from ..room import block


def compile_sheets(work, count, *, multiplayer=False):
    assets = {}
    textures = {}
    frame_counts = {}
    models = {}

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
        models[key] = name+'.vmt'

    # Multiplayer sprite scales cannot exceed 64. Use larger textures for
    # the full screen and panels so that they stay behind the controls.
    options = dict(tile_factors=(8, 2, 6)) if multiplayer else {}
    source = compile_ui(work, count, sheet, **options)
    return source, assets, models, frame_counts
