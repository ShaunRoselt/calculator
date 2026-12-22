"""Translate the shared Panorama layout and its flow rules to offscreen HTML."""
from pathlib import Path
import re
import shutil
import sys
from xml.etree import ElementTree as ET

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parents[1] / 'panorama'))
from build_ui import generate
from compiler import bundle


def css(source):
    # Panorama defaults to stacking siblings. Flow panels opt into a flex row or
    # column. An explicit fill-parent-flow takes the remaining space on that axis.
    source = source.replace(':hover', '.Hovered')
    source = re.sub(r'background-image:(.*?curve-[^;]+);', r'mask-image:\1;', source)
    source = source.replace('file://{images}/', 'panorama/images/')
    source = source.replace('flow-children: down', 'display:flex;flex-direction:column')
    source = source.replace('flow-children: right', 'display:flex;flex-direction:row')
    source = source.replace('ignore-parent-flow: true', 'position:absolute;left:0;top:0')
    source = source.replace('ignore-parent-flow: false', 'position:relative;left:auto;top:auto')
    source = re.sub(r'\b(width|height):\s*fill-parent-flow\((\d+)\)', r'\1:auto;flex:\2 1 0', source)
    source = source.replace('fit-children', 'fit-content')
    source = source.replace('overflow: squish scroll', 'overflow:hidden auto')
    source = source.replace('visibility: collapse', 'display:none')
    source = source.replace('visibility: visible', 'display:grid')
    source = source.replace('text-overflow: shrink', 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis')
    source = source.replace('font-weight: semibold', 'font-weight:600').replace('font-weight: medium', 'font-weight:500')
    source = source.replace('font-weight: light', 'font-weight:300')
    source = re.sub(r'\bhorizontal-align:', 'justify-self:', source)
    source = re.sub(r'\bvertical-align:', 'align-self:', source)
    source = source.replace('align-self: bottom', 'align-self:end').replace('align-self: top', 'align-self:start')
    source = re.sub(r'(?<![\w-])x:', 'left:', source)
    source = re.sub(r'(?<![\w-])y:', 'top:', source)
    source = re.sub(r'brightness: ([.\d]+);', r'filter:brightness(\1);', source)
    source = re.sub(r'background-color:\s*gradient\(linear,[^;]*?from\(([^)]+)\),\s*to\(([^)]+)\)\)',
                    r'background:linear-gradient(\1,\2)', source)
    source = re.sub(r'wash-color:\s*([^;]+);', r'--tint:\1;', source)
    return source


def build_hud(dest):
    generate(ROOT, dest)
    bundle('source1', dest / 'controller.mjs')
    path = dest / 'panorama'
    layout = ET.parse(path / 'layout/custom_game/calculator.xml').find('Panel')
    for node in layout.iter():
        node.tag = {'Panel': 'div', 'Button': 'button', 'Label': 'label', 'Image': 'img'}[node.tag]
        if node.tag == 'label':
            text = node.attrib.pop('text')
            node.text = '' if text == '{s:text}' else text
        if node.tag == 'img':
            node.set('src', node.get('src').replace('file://{images}/', 'panorama/images/'))
        node.attrib.pop('hittest', None)
        node.tail = None
        if node.tag != 'label':
            node.text = None
    html = """<!doctype html><meta charset=utf-8>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; object-src 'none'">
<link rel=stylesheet href=hud.css><script type=module src=surface.js></script>
"""
    (dest / 'index.html').write_text(html + ET.tostring(layout, method='html', encoding='unicode'), encoding='utf8')
    base = (path / 'styles/custom_game/calculator.css').read_text(encoding='utf8')
    (dest / 'hud.css').write_text(css(base) + (HERE / 'surface.css').read_text(), encoding='utf8')
    shutil.copyfile(HERE / 'surface.js', dest / 'surface.js')
    for font in (ROOT / 'assets/fonts/Selawik').glob('*.woff2'):
        shutil.copyfile(font, dest / font.name)
