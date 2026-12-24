"""Compile a shared Source 1 UI and calculator for the target game's sprite pool."""
from datetime import date
from decimal import Decimal
from io import BytesIO
import json
import math
from pathlib import Path
import struct
import subprocess

from PIL import Image, ImageDraw, ImageFont

from . import assets as artwork

SOURCE = Path(__file__).resolve().parents[1]
ROOT = SOURCE.parents[1]


def texture(image, *, opaque=False, lossless=False):
    """One-level VTF. Keep the alpha channel intact on translucent artwork."""
    w, h = image.size
    header = bytearray(80)
    struct.pack_into('<4sIIIHHIHH', header, 0, b'VTF\0', 7, 2, 80, w, h,
                     0x30c if opaque else 0x230c, 1, 0)
    # Source VTF formats RGB888, RGBA8888 and DXT5 respectively.
    fmt = 2 if opaque else 0 if lossless else 15
    struct.pack_into('<fIBIBBH', header, 48, 1.0, fmt, 1, 13, 0, 0, 1)
    pixels = image.convert('RGB' if opaque else 'RGBA')
    if opaque or lossless:
        return bytes(header) + pixels.tobytes()
    out = BytesIO()
    pixels.save(out, format='DDS', pixel_format='DXT5')
    return bytes(header) + out.getvalue()[128:]


def literal(value):
    if isinstance(value, dict):
        return '{' + ',\n'.join(f'[{literal(k)}]={literal(v)}' for k,v in value.items()) + '}'
    if isinstance(value, list):
        return '[' + ','.join(map(literal, value)) + ']'
    if isinstance(value, float) or (isinstance(value, int) and abs(value) > 2000000000):
        s = format(Decimal(str(value)), 'f')
        return s if '.' in s else s+'.0'
    return json.dumps(value, ensure_ascii=False)


def math_tables(data):
    """Use identical decimal constants in the map and the standalone graph check."""
    names = {}
    names["elementary"]=data["elementary"]
    names['sineProfiles']=[{key: str(value) if key=='limit' else [[str(x),str(y)] for x,y in value]
                            for key,value in profile.items()} for profile in data['sineProfiles']]
    names['factorials']=[format(Decimal(v),'f') for v in data['factorials']]
    names['quadrants']={key:{k:format(Decimal(v),'f') for k,v in row.items()}
                        for key,row in data['quadrants'].items()}
    return names


def compile_ui(work, count, sheet, *, tile_factors=(30, 38, 18)):
    """Emit sprite sheets through the game adapter and return the Squirrel source."""
    stage = work / 'chamber'
    data = json.loads((stage / 'controls.json').read_text())
    tiles=dict(zip([(1920,1080),(1520,1026),(288,1026)],tile_factors))
    layouts=data['layouts']
    shapes, icons = {}, {'delete','date-picker','graph-analyze-function','graph-remove-equation','graph-style-picker'}
    gradients={}
    selectors={}
    frames={'SettingsCard':14,'PreferenceRow':12,'settings_theme':6,'settings_language':6,
            'DateCalendarCard':8,'OverlayCard':8}
    outlines={(36,36):3,(954,38):8,(1748,38):8,(136,36):8}
    picker_widths={360:12,980:8,1766:8}
    selected={'science_1','scientific_key_0','science_shift','science_hyp',
              'programmer_keys_open','programmer_bits_open','date_mode_difference','date_mode_shift',
              'picker_search_toggle'}
    for name,layout in layouts.items():
        for row in layout['layers']:
            if row[6]=='icon':
                icons.add(row[7])
            if name=='achievements' and not row[0].startswith('award_filter_'):
                # Expanded and filtered rows are positioned by the shared UI.
                continue
            if row[6] in ('key','box'):
                dims=(row[3]-row[1],row[4]-row[2])
                if row[0]=='OverlayCard' and dims[0] in picker_widths:
                    continue  # The list controls its own height at runtime.
                shapes[dims] = None
                if row[6]=='key' and len(row)>8:
                    gradients.setdefault(dims,set()).add(row[8])
                    outlines[dims]=3
                if row[0] in frames and (row[0]!='OverlayCard' or name in ('editor','editor_invalid','document','graph_themes')):
                    outlines[dims]=frames[row[0]]
                if row[0].startswith('base_'):
                    selectors[dims]=0
                if name=='menu' and row[0].startswith('mode_'):
                    outlines[dims]=4
                if row[0] in ('programmer_keys_open','programmer_bits_open'):
                    selectors[dims]=8
                if row[0] in selected:
                    outlines.setdefault(dims,3)
    for dims in [(39,37),(26,37),(271,37),(60,34),(128,34),(173,36),(390,1),(1,39),(349,37),(1518,1),(1,1024),(1520,1026),(226,452),(954,38),(34,34),(336,34),(324,30),(334,30),
                 (420,40),(64,30),(48,28),(76,28),(151,28),(50,3),(59,3),(8,8),(1920,1080),(256,1080),(257,57),(257,37),(55,34),(36,36),(34,19),(15,15),
                 (420,34),(100,54),(145,80),(66,32),(64,42),(320,38)]:
        shapes[dims]=None
    for dims in [(3,30),(3,40),(226,92),(160,42),(832,64),
                 (1870,70),(1688,6),(144,4),(136,4),(48,48),
                 (1872,16),(1872,8),(1872,4),(1872,2),(1872,1),
                 (8,28),(8,32),(8,48),(8,72),(8,84),(8,104),(8,296),(8,336),(8,440),(8,556)]:
        shapes[dims]=None
    shapes[1734,40]=None
    shapes[1744,40]=None
    shapes[764,20]=None
    shapes[380,1]=None
    shapes[261,37]=None
    shapes[339,37]=None
    # Compose a scrollbar with two rounded ends and variable-length strips.
    # Keep one material for all thumb lengths, including very short lists.
    scroll=[]
    for height in range(1,129):
        part=Image.new('RGBA',(8,128),(255,255,255,0))
        ImageDraw.Draw(part).rectangle((0,0,5,height-1),fill='white')
        scroll.append(part)
    for widths in [(2,4,6),(6,4,2),(2,4,6,8),(8,6,4,2)]:
        part=Image.new('RGBA',(8,128),(255,255,255,0))
        for y,width in enumerate(widths):
            start=(max(widths)-width)//2
            ImageDraw.Draw(part).line((start,y,start+width-1,y),fill='white')
        scroll.append(part)
    sheet('scroll',scroll)
    # The search keyboard follows the results. Reuse the same 16px rounded
    # ends for all list heights and tile only the opaque middle. Draw the
    # translucent border once at each pixel, including the last short strip.
    for width,radius in picker_widths.items():
        canvas=Image.new('RGBA',((width+3)//4*4,48),(255,255,255,0))
        edge=canvas.copy()
        ImageDraw.Draw(canvas).rounded_rectangle((0,0,width-1,47),radius=radius,fill='white')
        ImageDraw.Draw(edge).rounded_rectangle((0,0,width-1,47),radius=radius,outline='white')
        sheet('picker'+str(width),[image.crop((0,y,image.width,y+16))
              for image,rows in [(canvas,(0,16,32)),(edge,(0,32))] for y in rows])
    sides=[]
    for height in range(1,65):
        part=Image.new('RGBA',(4,64),(255,255,255,0))
        part.paste('white',(0,0,1,height))
        sides.append(part)
    sheet('pickerSide',sides)
    for width in (3,324,1734):
        rows=[]
        for height in range(1,5):
            part=Image.new('RGBA',((width+3)//4*4,4),(255,255,255,0))
            part.paste('white',(0,0,width,height))
            rows.append(part)
        sheet('choice'+str(width),rows)
    # Compose the exact hover width without a separate material per
    # translation. Keep all nine heights within the 255 frame limit.
    bands=[]
    band_frames={}
    band_width=28
    for height in (3, 28, 31, 34, 22, 29, 4, 32, 36):
        band_frames[height]=len(bands)
        for width in range(1,band_width+1):
            mask=Image.new('RGBA',(band_width,36),(255,255,255,0))
            mask.paste('white',(0,0,width,height))
            bands.append(mask)
    sheet('inline',bands)
    # Complete the overall progress bar with at most 11 sprites even for
    # full progress, leaving room for the scrolling artwork and text.
    progress=[]
    for width in range(1,33):
        mask=Image.new('RGBA',(32,8),(255,255,255,0))
        mask.paste('white',(0,0,width,6))
        progress.append(mask)
    sheet('awardFill',progress)
    for width in (64,128,256,512,1024):
        mask=Image.new('RGBA',(width,8),(255,255,255,0))
        mask.paste('white',(0,0,width,6))
        sheet('awardFill'+str(width),[mask])
    # The symbol has a larger corner radius than a 36px toolbar button.
    # The status background has two fixed ends around a variable text run.
    symbol=Image.new('RGBA',(36,36),(255,255,255,0))
    ImageDraw.Draw(symbol).rounded_rectangle((0,0,35,35),radius=10,fill='white')
    pill=Image.new('RGBA',(36,36),(255,255,255,0))
    ImageDraw.Draw(pill).rounded_rectangle((0,0,35,21),radius=10,fill='white')
    ends=[]
    for x in (0,26):
        end=Image.new('RGBA',pill.size,(255,255,255,0))
        end.paste(pill.crop((x,0,x+10,22)))
        ends.append(end)
    sheet('preference',[symbol,*ends])
    # The unchecked ring in the HUD has no fill, so it would be lost
    # when exporting the solid backgrounds from the browser layout.
    radio=[]
    for checked in (False, True):
        mark=Image.new('RGBA',(64,64))
        ImageDraw.Draw(mark).ellipse((0,0,63,63),fill='#53b5eb' if checked else None,
            outline='#d2edfc' if checked else '#b0b3bb',width=12 if checked else 4)
        radio.append(mark.resize((16,16),Image.Resampling.LANCZOS))
    sheet('radio',radio)
    shapes[247,57]=None
    shapes[247,37]=None
    shapes[288,1026]=None
    shapes[980,628]=None  # Calculator commands
    radii=sorted({style['palette']['keyRadius'] for style in data['themes']})
    # Match the two independent alpha stops in the shared keypad gradients.
    # Store a corrected base mask only for translucent lower stops.
    fades={}
    for style in data['themes']:
        palette=style['palette']
        radius=palette['keyRadius']
        palette['keyFrame']=3*radii.index(radius)
        for paint in palette['paint']:
            frame=palette['keyFrame']
            if paint[0]!=paint[1] and paint[4]<255:
                frame=fades.setdefault((radius,paint[4]),3*len(radii)+len(fades))
            paint.append(frame)
    key_shapes={}
    size_map={}
    edge_sides={}
    field_edges={}
    fields={(row[3]-row[1],row[4]-row[2]) for row in layouts['settings']['layers']
            if row[0] in ('settings_theme','settings_language')}
    strips={}
    for i,(w,h) in enumerate(shapes):
        if w<1 or h<1:
            continue
        name='rect'+str(i)
        size_map[str(w)+'x'+str(h)]=name
        # Use integer scales for large, square-cornered backgrounds.
        factor=tiles.get((w,h))
        if factor:
            sw,sh=w//factor,h//factor
            tile=Image.new('RGBA',((sw+3)//4*4,(sh+3)//4*4),(255,255,255,0))
            tile.paste('white',(0,0,sw,sh))
            sheet(name,[tile])
            continue
        if (w,h) in selectors:
            # Square tiles let Source sample both axes at 1:1. The border
            # then occupies exactly one pixel, including on the long base row.
            radius=selectors[w,h]
            side=(max(w,h)+5)//4*4
            fill=Image.new('RGBA',(side,side),(255,255,255,0))
            edge=fill.copy()
            ImageDraw.Draw(fill).rounded_rectangle((1,1,w,h),radius=radius,fill='white')
            ImageDraw.Draw(edge).rounded_rectangle((1,1,w,h),radius=radius,outline='white')
            sheet(name,[fill,edge])
            key_shapes[name]=[*artwork.sprite_metrics(side,side),[0,None,1]*len(radii)]
            continue
        if (w,h) in gradients:
            # Each radius has three frames. Tint the base, gradient and
            # 1px border independently, sharing them across all palettes.
            # Keep a clear texel on each side to avoid sampling the edge
            # of the neighboring key when aligning the sprite to the HUD.
            mask=Image.new('RGBA',((w+5)//4*4,(h+5)//4*4),(255,255,255,0))
            paints=[]
            ramp=Image.new('L',mask.size)
            ramp.paste(Image.linear_gradient('L').resize((w,h)),(1,1))
            for corner in radii:
                fill=mask.copy()
                edge=mask.copy()
                radius=min(corner,w//2,h//2)
                ImageDraw.Draw(fill).rounded_rectangle((1,1,w,h),radius=radius,fill='white')
                ImageDraw.Draw(edge).rounded_rectangle((1,1,w,h),radius=radius,outline='white')
                fade=fill.copy()
                fade.putalpha(Image.composite(ramp,Image.new('L',mask.size),fill.getchannel('A')))
                paints.extend([fill,fade,edge])
            for corner,end in fades:
                # Compositing B over A multiplies A by (1 - B). We want
                # B = end*t and A's final contribution to be start*(1-t).
                base=paints[3*radii.index(corner)].copy()
                lower=ramp.point(lambda t:round((255-t)/(1-t*end/65025)))
                base.putalpha(Image.composite(lower,Image.new('L',mask.size),base.getchannel('A')))
                paints.append(base)
            # Key dimensions differ by mode and column. Keep the generic
            # fill and outline for hover, but only store gradients and
            # translucent stops used by keys of this size in the HUD.
            needed={i for i in range(3*len(radii)) if i%3!=1}
            for theme in data['themes']:
                palette=theme['palette']
                for kind in gradients[w,h]:
                    paint=palette['paint'][kind]
                    if paint[0]!=paint[1]:
                        needed.update((palette['keyFrame']+1,paint[5]))
            compact=sorted(needed)
            indices=[compact.index(n) if n in needed else None for n in range(len(paints))]
            sheet(name,[paints[n] for n in compact])
            key_shapes[name]=[*artwork.sprite_metrics(*mask.size),indices]
            continue
        mask=Image.new('RGBA',((w+3)//4*4,(h+3)//4*4),(255,255,255,0))
        radius=0 if h<=4 or w<=4 or h==1080 or w==1520 or (w==1872 and h<=16) else min(5,h//2,w//2)
        if w in (15,22,34,47) and h in (15,19,22,27):
            radius=h//2
        radius=outlines.get((w,h),radius)
        if w==226 and h in (452,92):
            radius=14
        if (w,h) in ((1734,40),(1744,40)):
            radius=6
        ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1),radius=radius,fill='white')
        if w*h>=110000 and (h>=240 or (w>=1800 and h>=96)):
            # Use a repeated middle strip for large cards. Both rounded ends
            # remain at 1:1 scale and translucent rows never overlap.
            stride=next(s for s in range(max(16,(h//16)//4*4),h//2,4)
                        if h%s==0 or h%s>=radius)
            last=((h-1)//stride)*stride
            strips[name]=stride
            sheet(name,[mask.crop((0,y,mask.width,y+stride)) for y in (0,stride,last)])
        else:
            sheet(name,[mask])
        if (w,h) in outlines:
            if (w,h) in fields:
                # Keep the short axis of the one-pixel focus outline at
                # native resolution. Pad the edges for bilinear sampling
                # and compensate for the wider texture before drawing it.
                height=(h+7)//4*4
                scale=(height-1)/height
                width=round(w/scale)-1
                pad=(height-h)//2
                edge=Image.new('RGBA',((width+5)//4*4,height),(255,255,255,0))
                ImageDraw.Draw(edge).rounded_rectangle((1,pad,width,pad+h-1),radius=radius,outline='white')
                sheet('edge'+name,[edge])
                field_edges[name]=[scale,pad]
                continue
            edge=Image.new('RGBA',mask.size,(255,255,255,0))
            ImageDraw.Draw(edge).rounded_rectangle((0,0,w-1,h-1),radius=radius,outline='white')
            # Keep the rounded ends at native resolution. Tall cards can
            # reuse a single 1px line instead of packing their empty centres.
            if w*h>90000 and h>32:
                assert radius<=16
                sheet('edge'+name,[edge.crop((0,y,mask.width,y+16)) for y in (0,h-16)])
                side='side'+str(h)
                if side not in edge_sides.values():
                    line=Image.new('RGBA',(4,mask.height-32),(255,255,255,0))
                    ImageDraw.Draw(line).line((0,0,0,h-33),fill='white')
                    sheet(side,[line])
                edge_sides[name]=side
            else:
                sheet('edge'+name,[edge])

    # Reuse these two ends for an expanded set of any height.
    card=Image.new('RGBA',(1872,32),(255,255,255,0))
    ImageDraw.Draw(card).rounded_rectangle((0,0,1871,31),radius=14,fill='white')
    sheet('awardEnds',[card.crop((0,y,1872,y+16)) for y in (0,16)])
    # Keep the side borders one pixel wide on partly visible cards.
    sides=[]
    for height in range(1,65):
        side=Image.new('RGBA',(4,64),(255,255,255,0))
        side.paste('white',(0,0,1,height))
        sides.append(side)
    sheet('awardSide',sides)
    # The selected date can add a pixel to its column during layout.
    for width in sorted({r[3]-r[1] for r in layouts['calendar']['layers']
                         if r[6]=='key' and r[0].startswith('calendar_cell_')}):
        ring=Image.new("RGBA",((width+3)//4*4,28),(255,255,255,0))
        ImageDraw.Draw(ring).rounded_rectangle((0,0,width-1,27),radius=5,outline="white")
        sheet("today"+str(width),[ring])

    icon_dir=work/'hud/panorama/images/custom_game/calculator'
    # Pack the same artwork as CS2 and Dota in a single sheet. Each
    # achievement has a colour frame and a desaturated locked frame.
    badges=[]
    for item in data['achievements']:
        with Image.open(icon_dir/f"award-{item['id']}.png") as icon:
            badges.append(icon.convert('RGB').resize((48,48),Image.Resampling.LANCZOS))
    sheet('awards',badges+[im.convert('L').convert('RGB') for im in badges],opaque=True)
    icons=sorted(icons)
    sheet('icons',[Image.open(icon_dir/(name+'.png')).convert('RGBA').resize((40,40),Image.Resampling.LANCZOS) for name in icons])
    # The arrow keeps a fixed hotspot at (9,9). Fade in a small marker
    # over that same pixel as the tail leaves the right or bottom edge.
    pointer=Image.new('RGBA',(64,64))
    ImageDraw.Draw(pointer).polygon([(9,9),(9,37),(17,30),(22,39),(28,36),(23,27),(35,27)],
                                    fill='white',outline='black',width=2)
    tip=Image.new('RGBA',(64,64))
    ImageDraw.Draw(tip).ellipse((3,3,15,15),fill='white',outline='black',width=2)
    marked=Image.alpha_composite(pointer,tip)
    sheet('pointer',[Image.blend(pointer,marked,i/7) for i in range(8)])

    def glyphs(key, alphabet, fontfile, size, side):
        font = ImageFont.truetype(str(ROOT/'assets/fonts/Selawik'/fontfile),size)
        fallback = ImageFont.truetype(subprocess.check_output(
            ['fc-match','DejaVu Sans','-f','%{file}'],text=True),size)
        missing = bytes(font.getmask('\uffff'))
        widths={}
        images=[]
        for c in alphabet:
            # Spaces have an empty mask, just like an absent Selawik glyph.
            # Keep their Selawik advances so long rows wrap at the HUD boundary.
            face=fallback if not c.isspace() and bytes(font.getmask(c))==missing else font
            glyph=Image.new('RGBA',side if isinstance(side,tuple) else (side,side),(255,255,255,0))
            ImageDraw.Draw(glyph).text((size//8,round(size*1.1)),c,anchor='ls',font=face,fill='white')
            widths[c]=[len(images),round(face.getlength(c)/size,5)]
            images.append(glyph)
        sheet(key,images)
        return widths

    chars = ''.join(map(chr,range(32,127)))
    chars += ''.join(sorted(set('✓│∅∈ℝℤ∪∖∛–…−×÷√✕←→↑↓◀▶‹›•°π±≠≤≥²³¼½¾∞≈⌫' +
        json.dumps([layouts,data["units"],data["achievements"]],ensure_ascii=False))-set(chars)))
    assert len(chars)<=255,len(chars)
    regular = glyphs('type',chars.ljust(255),'selawk.ttf',32,48)
    bold = glyphs('bold',chars,'selawksb.ttf',32,48)
    # A QWORD calculation in BIN can contain three 64-digit values per
    # row. Pack pairs and four-bit groups at the same resolution as single
    # glyphs, so long collections still fit into the viewmodel sprite pool.
    raster=json.loads((stage/'fonts.json').read_text())
    words=set(raster['dates'])
    expressions=set(raster['expressions'])
    # Long lists of coordinates must leave enough sprites for the plot.
    expressions.update(f'{n}.' for n in range(100))
    expressions.update(['(-', '-0.'])
    packed={}
    for kind,file in [('type','selawk.ttf'),('bold','selawksb.ttf')]:
        packed[kind]={}
        font=ImageFont.truetype(str(ROOT/'assets/fonts/Selawik'/file),32)
        groups={48:[f'{n:02}' for n in range(100)],80:[f'{n:04b}' for n in range(16)]}
        for word in sorted(words|expressions if kind=='type' else words):
            width=32*math.ceil((font.getlength(word)+6)/32)
            groups.setdefault(width,[]).append(word)
        for width,parts in groups.items():
            name=kind+'group'+str(width)
            for text,(frame,advance) in glyphs(name,parts,file,32,(width,48)).items():
                assert 4+advance*32<width,(text,width)
                packed[kind][text]=[frame,advance,name]
    large = glyphs('big','0123456789,.-− +EABCDFex','selawk.ttf',96,(84,124))
    heavy = glyphs('heavy','0123456789,.-− +EABCDFex','selawkb.ttf',96,(88,124))
    # Preserve the exact significand used by JavaScript. VScript's float
    # would lose the low bits before the first conversion even ran.
    def binary64(value):
        return format(Decimal.from_float(float(value)), 'f')
    for options in data['units'].values():
        for option in options:
            option[2]=binary64(option[2])
    names = {'referenceDate':date.today().strftime('%Y%m%d'),'converters':{k:layouts[k]['title'] for k in data['units'] if k!='currency'},
        'slotCount':count,'glyphMap':{'type':regular,'bold':bold,'big':large,'heavy':heavy},
        'textGroups':packed,
        'tileFactors':{f'{w}x{h}':v for (w,h),v in tiles.items()},
        'shapes':size_map,'edgeSides':edge_sides,'fieldEdges':field_edges,
        'keyShapes':key_shapes,'strips':strips,'bandFrames':band_frames,'bandWidth':band_width,
        'icons':{name:i for i,name in enumerate(icons)},
        'pages':{k:v['boxes'] for k,v in layouts.items()},
        'layers':{k:v['layers'] for k,v in layouts.items()},
        'keys':data['keyMap'],'units':data['units'],'science':data['science']}
    names['hudFonts']=artwork.hud_fonts(raster['masks'],sheet,names['glyphMap'],packed)
    names['readoutBaselines']={int(size):baseline for size,baseline in raster['baselines'].items()}
    names['inactiveAlpha']=raster['inactiveAlpha']
    artwork.curve_textures(sheet,data['graphColumns'],data['graphRows'])
    names['graphTraceZones']=data['graphTraceZones']
    names['graphVectorLayers']=data['graphVectorLayers']
    names['graphVectorSegments']=data['graphVectorSegments']
    names['analysisEnglish']=json.loads((ROOT/'assets/i18n/en.json').read_text())['graph']['analysis']
    names['graphListSize']=data['graphListSize']
    names['unitConstants']={'pi':binary64(math.pi),'kelvinOffset':binary64(273.15)}
    names['graphColors']=[artwork.rgb(c) for c in data['graphColors']]
    names.update(math_tables(data))
    names.update(artwork.localisations(stage,sheet))
    names['themes']=artwork.themes(icon_dir,data['themes'],sheet)
    names['lightTheme']=next(i for i,t in enumerate(data['themes']) if t['id']=='light')
    names['themeSearch']=[t['id'] for t in data['themes']]
    names['awardItems']=[None]+[{key:item[key] for key in ('name','description','goal','key','secret')}
                                for item in data['achievements']]
    names['awardSets']=data['achievementSets']
    names['awardTabs']=data['achievementFilters']
    names['awardIcons']=['nav-'+name for name in data['achievementIcons']]
    names['pickerRows']=data['pickerRows']
    source = ''.join(f'{name} <- {literal(value)}\n' for name,value in names.items())
    for folder, parts in (
        ('calculator', ('math', 'precision', 'dates', 'science', 'achievements', 'modes')),
        ('ui', ('graph',)),
        ('calculator', ('trigonometry', 'polynomial', 'analysis')),
        ('ui', ('render', 'options', 'commands', 'achievements', 'display')),
    ):
        for part in parts:
            source += (SOURCE / folder / (part + '.nut')).read_text() + '\n'
    return source
