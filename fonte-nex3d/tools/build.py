"""Gera a NEX3D Display: dist/NEX3DDisplay-Regular.otf (instalar no PC) e .woff2 (site).

uso: python -I tools/build.py
"""
import os
import sys

from fontTools.fontBuilder import FontBuilder
from fontTools.misc.timeTools import timestampNow
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import nexfont.marks  # noqa: E402,F401  (registra letras, números, pontuação e acentos)
from nexfont.geom import CAP, GLYPHS, Glyph, box, diff  # noqa: E402
from nexfont.kerning import feature_code  # noqa: E402

FAMILY, STYLE = 'NEX3D Display', 'Regular'
PS = 'NEX3DDisplay-Regular'
VERSION = '1.000'
ASC, DESC = 980, -260        # cobre acentos (até ~950) e descendentes (até -190)
TAB = 990                    # avanço dos números tabulares (tnum)
FIGS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']


def all_glyphs():
    glyphs = {'.notdef': Glyph('.notdef', diff(box(0, 0, 520, CAP), box(90, 90, 430, CAP - 90)), 520, 50, 50)}
    glyphs.update(GLYPHS)
    for n in FIGS:
        g = GLYPHS[n]
        side = (TAB - g.width) / 2
        glyphs[n + '.tf'] = Glyph(n + '.tf', g.path, g.width, side, side)
    return glyphs


def build(out_dir):
    glyphs = all_glyphs()
    rest = sorted(n for n in glyphs if n not in ('.notdef', 'space'))
    order = ['.notdef', 'space'] + rest

    cmap = {u: n for n, g in glyphs.items() for u in g.unicodes}
    for u in range(0x41, 0x5B):          # minúsculas mostram as maiúsculas
        cmap[u + 0x20] = cmap[u]

    charstrings = {}
    for n in order:
        g = glyphs[n]
        pen = T2CharStringPen(g.advance, None)
        g.placed().draw(pen)
        charstrings[n] = pen.getCharString()

    fb = FontBuilder(1000, isTTF=False)
    now = timestampNow()
    fb.setupHead(unitsPerEm=1000, fontRevision=float(VERSION), created=now, modified=now)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupCFF(PS, {'FullName': f'{FAMILY} {STYLE}', 'FamilyName': FAMILY, 'Weight': STYLE,
                     'Notice': '(c) 2026 NEX3D', 'version': VERSION},
                charstrings, {'BlueValues': [-12, 0, 700, 712], 'StdHW': 166, 'StdVW': 216})
    metrics = {}
    for n in order:
        b = charstrings[n].calcBounds(None)
        metrics[n] = (glyphs[n].advance, round(b[0]) if b else 0)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ASC, descent=DESC, lineGap=0)
    fb.setupNameTable({
        'copyright': '© 2026 NEX3D. Todos os direitos reservados.',
        'familyName': FAMILY, 'styleName': STYLE,
        'uniqueFontIdentifier': f'{VERSION};NEX3;{PS}',
        'fullName': f'{FAMILY} {STYLE}', 'psName': PS, 'version': f'Version {VERSION}',
        'manufacturer': 'NEX3D', 'designer': 'NEX3D',
        'description': 'Fonte própria da NEX3D, desenhada a partir das letras da logo.',
    }, mac=False)
    fb.setupOS2(version=4, achVendID='NEX3', usWeightClass=400, usWidthClass=5, fsType=0,
                fsSelection=0x40 | 0x80,  # REGULAR + USE_TYPO_METRICS
                sTypoAscender=ASC, sTypoDescender=DESC, sTypoLineGap=0,
                usWinAscent=ASC, usWinDescent=-DESC, sxHeight=CAP, sCapHeight=CAP,
                usDefaultChar=0, usBreakChar=32, usMaxContext=2)
    fb.setupPost(underlinePosition=-120, underlineThickness=80)
    fb.setupMaxp()
    fb.addOpenTypeFeatures(feature_code({n: n + '.tf' for n in FIGS}))

    os2 = fb.font['OS/2']
    os2.recalcUnicodeRanges(fb.font)
    if hasattr(os2, 'recalcCodePageRanges'):
        os2.recalcCodePageRanges(fb.font)

    os.makedirs(out_dir, exist_ok=True)
    otf = os.path.join(out_dir, PS + '.otf')
    fb.save(otf)
    web = TTFont(otf)
    web.flavor = 'woff2'
    web.save(otf[:-4] + '.woff2')
    return otf, len(order), len(cmap)


if __name__ == '__main__':
    otf, n_glyphs, n_codes = build(os.path.join(ROOT, 'dist'))
    for f in (otf, otf[:-4] + '.woff2'):
        print(f'{os.path.basename(f)}: {os.path.getsize(f) / 1024:.1f} KB')
    print(f'{n_glyphs} glifos, {n_codes} caracteres mapeados')
