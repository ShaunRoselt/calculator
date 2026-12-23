"""Compile localised text, palette colours, and theme artwork into sprite frames."""
import base64
from collections import defaultdict
from io import BytesIO
import json
from PIL import Image, ImageChops, ImageColor, ImageDraw


def sprite_metrics(width, height):
    # The interval between the two outermost texel centers is a texel
    # shorter than the sprite. Correct the long axis, center the short one.
    scale = (width - 1) / width
    return scale, height * (1 - scale * height / (height - 1)) / 2


def hud_fonts(raster, sheet, fonts, packed):
    """Pack adjacent quarter-pixel variants so they use one sprite per glyph."""
    frames = defaultdict(list)
    lookup = {}
    for face, size, text, left, baseline, advance, images in raster:
        source = fonts[face].get(text) or packed.get(face, {}).get(text)
        if not source:
            continue
        # Also measure characters outside Selawik with the HUD's fallback
        # fonts. The wrong width of a symbol changes following word positions.
        if (face, size) in {('type', 18), ('bold', 17), ('big', 104), ('heavy', 104)}:
            source[1] = round(advance, 7)
        slot = source[2] if len(source) > 2 else face
        # Use a common crop for every phase. Allow a transparent texel
        # around the ink for bilinear filtering on smaller viewports.
        masks = [Image.open(BytesIO(base64.b64decode(im))).getchannel('A') for im in images]
        bounds = [im.getbbox() for im in masks]
        x = min(b[0] for b in bounds) - 1
        y = min(b[1] for b in bounds) - 1
        span = max(max(b[2] for b in bounds) - x, max(b[3] for b in bounds) - y) + 1
        side = max(12, (span + 3) // 4 * 4)
        assert len(images) == 4 and x >= 0 and y >= 0
        width, height = side, side
        if size < 20 and side > 44:
            width, height = (side + 15) // 16 * 16, 24
            assert max(b[3] for b in bounds) < y + height
        # A Workshop client can retain the previous frame when a hidden
        # trace label reappears on the same material. Give each character
        # its own four phases so even a stale phase shows the right digit.
        trace = face == 'type' and size == 15 and len(text) == 1 and text in '0123456789.+-exy='
        batch = [] if trace else frames[width, height]
        index = len(batch)
        for mask in masks:
            tile = Image.new('RGBA', (width, height), 'white')
            tile.putalpha(mask.crop((x, y, x + width, y + height)))
            batch.append(tile)
        scale, offset = sprite_metrics(width, height)
        if trace:
            name = f'ink{width}x{height}_trace{ord(text)}'
            sheet(name, batch)
        else:
            name = f'ink{width}x{height}_{index // 252}'
        table = lookup.setdefault(round(size * 100), {}).setdefault(slot, {})
        table[source[0]] = [name, index % 252, x - left, y - baseline + offset, scale]
    for (width, height), images in frames.items():
        for i in range(0, len(images), 252):
            sheet(f'ink{width}x{height}_{i // 252}', images[i:i + 252])
    return lookup


def word_groups(by_width):
    """Group similar-width labels of the same height into 255-frame sheets.

    A frame needs a multiple of four texels for BC3. Opening a new material
    costs one sprite entity, so prefer sharing over saving up to one 4px
    column per frame. Only the right, transparent margin can change.
    """
    widths = sorted(by_width)
    # Minimum padded width for each prefix, and where its final group starts.
    costs = [0]
    starts = []
    for end, width in enumerate(widths):
        count = 0
        best = None
        for start in range(end, -1, -1):
            count += len(by_width[widths[start]])
            sheets = (count + 254) // 255
            # The game needs a duplicate of the last frame on animated sheets.
            frames = count + sheets - (count % 255 == 1)
            candidate = (costs[start] + width * frames + 4 * 255 * sheets, start)
            if best is None or candidate < best:
                best = candidate
        costs.append(best[0])
        starts.append(best[1])

    end = len(widths)
    while end:
        start = starts[end-1]
        yield widths[end-1], [i for w in widths[start:end] for i in by_width[w]]
        end = start


def localisations(stage, sheet):
    text=json.loads((stage/'locales.json').read_text())
    runs=[None]*len(text['images'])
    metrics={}
    groups=defaultdict(lambda: defaultdict(list))
    for i,(w,encoded) in enumerate(text['images']):
        source=Image.open(BytesIO(base64.b64decode(encoded))).convert('RGBA')
        im=Image.new('RGBA',source.size,'white')
        im.putalpha(source.getchannel('A'))
        # Trim empty alpha rows in four-pixel BC blocks. Keep the offset
        # so the text baseline and marks above and below it stay intact.
        bounds=im.getchannel('A').getbbox()
        if not bounds:
            # Whitespace has an advance but needs no sprite.
            runs[i]=['',0,w,0]
            continue
        height=max(12,((bounds[3]-bounds[1]+3)//4)*4)
        width=max(16, (bounds[2]+3)//4*4)
        top=min(im.height-height,bounds[1])
        assert 0<=top<=bounds[1] and top+height>=bounds[3]
        groups[height][width].append((im.crop((0,top,width,top+height)),i,w,top))
    for height,by_width in groups.items():
        for width,images in word_groups(by_width):
            for start in range(0,len(images),255):
                name=f'words{width}x{height}_{start//255}'
                metrics[name]=list(sprite_metrics(width,height))
                block=images[start:start+255]
                frames=[]
                for frame,(image,index,advance,top) in enumerate(block):
                    tile=Image.new('RGBA',(width,height),(255,255,255,0))
                    tile.paste(image)
                    frames.append(tile)
                    runs[index]=[name,frame,advance,top]
                sheet(name,frames)
    return dict(phrases=runs,wordMetrics=metrics,locales=text['tables'],documents=text['documents'],
                dateWidths={int(key): width for key, width in text['dateWidths'].items()},
                language=next(i for i,t in enumerate(text['tables']) if t[0]=='en'))


def rgb(value):
    return ' '.join(map(str,ImageColor.getrgb(value)[:3]))


def theme_preview(source):
    """Render the shared 188 × 367 thumbnail, including its translucent border."""
    # The background is sized to the padding box but paints under the
    # rounded border too. Wrap the outer four pixels from the opposite
    # edge before blending #ffffff12 so pale previews keep a pale rim.
    tile = source.resize((180, 359), Image.Resampling.LANCZOS)
    image = Image.new('RGBA', (188, 367))
    for x in (-176, 4, 184):
        for y in (-355, 4, 363):
            image.paste(tile, (x, y))

    def rounded(inset, value):
        mask = Image.new('L', (188 * 4, 367 * 4))
        margin = inset * 4
        ImageDraw.Draw(mask).rounded_rectangle(
            (margin, margin, mask.width - margin - 1, mask.height - margin - 1),
            radius=(24 - inset) * 4, fill=value)
        return mask.resize(image.size, Image.Resampling.LANCZOS)

    image.paste('white', (0, 0, 188, 367), ImageChops.subtract(
        Image.new('L', image.size, 18), rounded(4, 18)))
    image.putalpha(rounded(0, 255))
    return image


def themes(icons, catalog, sheet):
    from native_theme_css import grid_ink
    rows=[]
    previews=[]
    logos=[]
    for i,theme in enumerate(catalog):
        ident='dark' if i==0 else theme['id']
        style=theme['palette']
        palette=list(style['colors'])
        graph=catalog[i or 1]['graphPalette']
        palette.extend(rgb(graph[k]) for k in ['background','axis','label'])
        palette.extend(style[k] for k in ['navigation','panel','picker'])
        palette.extend(rgb(grid_ink(graph[k],graph['background'])) for k in ['gridMinor','gridMajor'])
        surfaces=[]
        for part,size in [('shell',(1280,720)),('display',(1083,157))]:
            file=icons/f'theme-{ident}-{part}.png'
            if file.is_file():
                name=part+str(i)
                image=Image.open(file).convert('RGBA').resize(size,Image.Resampling.LANCZOS)
                if part=='shell':
                    sheet(name,[image],opaque=image.getchannel('A').getextrema()==(255,255))
                    # The achievement list clips at y=152 and 1056. Repaint
                    # only the parts of the shell a partial row can overlap.
                    # The lower edge falls exactly on a BC1 block boundary.
                    sheet(name+'Top',[image.crop((0,49,1280,101))],opaque=True)
                    sheet(name+'Bottom',[image.crop((0,704,1280,720))],opaque=True)
                else:
                    # The material is drawn at 1.5x. Leave block padding
                    # transparent so it ends at the shared readout baseline.
                    display=Image.new('RGBA',(1084,160))
                    mask=Image.new('L',size)
                    ImageDraw.Draw(mask).rounded_rectangle((0,0,1082,156),radius=round(style['displayRadius']/1.5),fill=255)
                    display.paste(image,(0,0),mask)
                    sheet(name,[display])
                surfaces.append(name)
            else:
                surfaces.append('')
        surfaceStyle={key:style[key] for key in ('windowOpacity','panelOpacity','link','programmer','preferences','menu')}
        rows.append([theme['label'],palette,*surfaces,style['paint'],style['keyFrame'],style['option'],
                     ident=='unicorn',surfaceStyle])
        for part,collection,size in [('preview',previews,(188,368)),('logo',logos,(40,40))]:
            source=Image.open(icons/f'theme-{ident}-{part}.png').convert('RGBA')
            if part=='preview':
                collection.append(theme_preview(source))
            else:
                collection.append(source.resize(size,Image.Resampling.LANCZOS))
    # The engine has no rectangular clipping for sprites. Small horizontal
    # strips let the theme gallery scroll a few pixels at a time while only
    # drawing the visible parts. Five previews fit under the 255 frame cap.
    def strips(image):
        return [image.crop((0,y,image.width,y+8)) for y in range(0,image.height,8)]
    for start in range(0,len(previews),5):
        frames=[]
        for image in previews[start:start+5]:
            # Extra texels at the right let the renderer compensate for
            # the texture's half-texel inset without losing the last column.
            padded=Image.new('RGBA',(192,368))
            padded.paste(image,(0,1))
            frames.extend(strips(padded))
        sheet('previews'+str(start//5),frames)
    mascot=Image.open(icons/'unicorn-mascot.png').convert('RGBA')
    sheet('mascot',[mascot.resize((108,108),Image.Resampling.LANCZOS)])
    sheet('galleryMask',[Image.new('RGBA',(936,4),'white')])
    # A separate selected frame keeps the same preview available in every
    # theme, including the independent graph palette.
    cards=[]
    for selected in (False,True):
        card=Image.new('RGBA',(228,452))
        draw=ImageDraw.Draw(card)
        if not selected:
            # Fade from the runtime tint to the second stop of the shared
            # gallery gradient. Leave the selected card's tint unchanged.
            mask=Image.new('L',card.size)
            ImageDraw.Draw(mask).rounded_rectangle((0,0,225,451),radius=14,fill=255)
            card.paste('#22252c',(0,0,228,452),mask)
            card.putalpha(Image.composite(Image.linear_gradient('L').resize(card.size),Image.new('L',card.size),mask))
        draw.rounded_rectangle((0,0,225,451),radius=14,
                               outline='#53b5eb' if selected else '#404550',width=2 if selected else 1)
        if selected:
            draw.ellipse((184,14,211,41),fill='#f4f4f5')
            draw.line([(192,28),(196,32),(204,23)],fill='#0a1e2d',width=2)
        backdrop=Image.new('RGBA',card.size)
        ImageDraw.Draw(backdrop).rounded_rectangle((0,0,225,451),radius=14,
                                                  fill='#293a46' if selected else '#303644')
        cards.extend(strips(Image.alpha_composite(backdrop,card)))
    sheet('themeCard',cards)
    headers=[]
    for height in (36,52):
        for width in range(56,177,8):
            header=Image.new('RGBA',(180,56),'white')
            alpha=Image.new('L',(720,224))
            ImageDraw.Draw(alpha).rounded_rectangle((0,4,width*4-1,(height+1)*4-1),radius=40,fill=255)
            header.putalpha(alpha.resize(header.size,Image.Resampling.LANCZOS))
            headers.extend(strips(header))
    sheet('themeHeader',headers)
    sheet('logos',logos)
    return rows


def curve_textures(sheet, columns, rows):
    """Continuous short segments with quantised endpoint offsets for native plots."""
    from PIL import ImageDraw
    # The shared HUD uses one dot per Braille column and two per row.
    # One sprite per guide keeps the cost independent of the graph's density.
    for name, span, count in [('traceH',1518,columns),('traceV',1024,rows*2)]:
        im=Image.new('RGBA',((span+3)//4*4,4),(255,255,255,0))
        draw=ImageDraw.Draw(im)
        for n in range(count):
            x=round((n+0.5)*span/count)-2
            draw.ellipse((x,0,x+3,3),fill='white')
        sheet(name,[im.transpose(Image.Transpose.TRANSPOSE) if name=='traceV' else im])
    for vertical in [False,True]:
        for thickness in range(1,9):
            frames=[]
            for rise in range(-48,49):
                for dashed in (False,True):
                    im=Image.new('RGBA',(16*4,104*4),(255,255,255,0))
                    step=0.57 if dashed else 1
                    ImageDraw.Draw(im).line((0,208,round(64*step),round(208+4*step*rise)),
                                           fill='white',width=4*thickness)
                    im=im.resize((16,104),Image.Resampling.LANCZOS)
                    frames.append(im.transpose(Image.Transpose.TRANSPOSE) if vertical else im)
            sheet(('vertical' if vertical else 'curve')+str(thickness),frames)
        frames=[]
        for height in range(255):
            im=Image.new('RGBA',(4,384),(255,255,255,0))
            if height:
                ImageDraw.Draw(im).rectangle((0,0,3,round(height*1.5)-1),fill='white')
            frames.append(im.transpose(Image.Transpose.TRANSPOSE) if vertical else im)
        sheet('fillH' if vertical else 'fillV',frames)
