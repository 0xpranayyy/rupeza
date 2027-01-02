"""Writes the logo files. The name is turned into outlines, so nobody needs the font. Run: python3 design/brand/logo.py"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'apps/website/fonts/host-grotesk-latin-wght-normal.woff2'
OUT = ROOT / 'brand/logo'
MARK = 'M20 24H94M26 24V86M26 31H47A14.5 14.5 0 0 1 47 60H26M48 60L67 86'
COLORS = {'ink': '#14110F', 'paper': '#FBF9F4'}


def name():
    """The word, 62 units tall at the capital to match the mark, and how wide it came out."""
    font = instantiateVariableFont(TTFont(FONT), {'wght': 500})
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    scale = 62 / font['OS/2'].sCapHeight
    pen, x = SVGPathPen(glyphs, lambda n: f'{n:.2f}'.rstrip('0').rstrip('.')), 0
    for letter in 'Rupeza':
        glyph = glyphs[cmap[ord(letter)]]
        glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, x * scale, 86)))
        x += glyph.width - 0.035 * font['head'].unitsPerEm
    return pen.getCommands(), x * scale


def svg(width, height, body, top=0):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {top} {width:.0f} {height}" role="img" aria-label="Rupeza">{body}</svg>\n'


word, wide = name()
for label, color in COLORS.items():
    mark = f'<path d="{MARK}" fill="none" stroke="{color}" stroke-width="12"/>'
    (OUT / f'rupeza-mark-{label}.svg').write_text(svg(100, 100, f'<g transform="translate(-7 -5)">{mark}</g>'))
    (OUT / f'rupeza-name-{label}.svg').write_text(svg(wide + 8, 100, f'<path d="{word}" fill="{color}"/>', 14))
    both = f'<g transform="translate(-20 0)">{mark}</g><path transform="translate(96 0)" d="{word}" fill="{color}"/>'
    (OUT / f'rupeza-logo-{label}.svg').write_text(svg(wide + 104, 100, both, 14))
