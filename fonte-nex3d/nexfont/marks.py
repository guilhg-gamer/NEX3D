"""Pontuação, símbolos e letras acentuadas da NEX3D Display."""
from pathops import LineCap, LineJoin, Path

from . import figures  # noqa: F401  (letras e números precisam existir antes dos compostos)
from .geom import (BOWL, CAP, GLYPHS, K_TOP, MID, RS, SV, SVR, Glyph, box, clean, clip, diff, glyph,
                   mirror_x, move, poly, rotate, scale, skew, slant, tbar, union)
from .letters import MB0, MB1, RC, TOP, s_shape

DOT_W, DOT_H = SV, 200


def rbox(x0, y0, x1, y1, r=RS):
    return box(x0, y0, x1, y1, tl=r, tr=r, br=r, bl=r)


def dot(x=0, y=0):
    return rbox(x, y, x + DOT_W, y + DOT_H)


def comma_shape(depth=150):
    """Vírgula: o ponto alongado para baixo e inclinado como as pontas do 3 (topo em x 70..286)."""
    return skew(rbox(0, -depth, DOT_W, DOT_H), K_TOP, -depth)


def stroked(path, width):
    out = path.stroke(width, LineCap.BUTT_CAP, LineJoin.MITER_JOIN, 4.0)
    return clean(out if out is not None else path)


# ------------------------------------------------------------------ espaço e pontuação
@glyph('space', [0x20, 0xA0], 0, (150, 150))
def _space(W):
    return Path()


@glyph('period', [0x2E], DOT_W, (50, 50))
def _period(W):
    return dot()


@glyph('comma', [0x2C], DOT_W + 70, (30, 50))
def _comma(W):
    return comma_shape()


@glyph('colon', [0x3A], DOT_W, (50, 50))
def _colon(W):
    return union(dot(), dot(0, 410))


@glyph('semicolon', [0x3B], DOT_W + 70, (30, 50))
def _semicolon(W):
    return union(comma_shape(), dot(70, 410))


@glyph('exclam', [0x21], SV, (54, 54))
def _exclam(W):
    return union(rbox(0, MB0, W, CAP), dot())


@glyph('question', [0x3F], 720, ('O', 'R'))
def _question(W):
    xs = 236
    shape = union(box(300, MB0, W, CAP, tr=BOWL, br=BOWL),
                  tbar(35.5, 400, TOP, CAP, K_TOP),
                  box(xs, MB0, 400, MB1, tl=RS, bl=RS))
    return union(diff(shape, box(-50, MB1, W - SVR, TOP, tr=RC, br=RC)), dot(xs, 0))


@glyph('hyphen', [0x2D, 0xAD], 420, (40, 40))
def _hyphen(W):
    return rbox(0, MB0, W, MB1)


@glyph('endash', [0x2013], 640, (40, 40))
def _endash(W):
    return rbox(0, MB0, W, MB1)


@glyph('emdash', [0x2014], 1000, (40, 40))
def _emdash(W):
    return rbox(0, MB0, W, MB1)


@glyph('slash', [0x2F], 590, (20, 20))
def _slash(W):
    return slant(0, W - 230, 230, -60, 760)


@glyph('backslash', [0x5C], 590, (20, 20))
def _backslash(W):
    return mirror_x(_slash(W), W / 2)


@glyph('bar', [0x7C], 180, (80, 80))
def _bar(W):
    return rbox(0, -100, W, 800)


def _paren(W):
    outer = clip(box(0, -100, 2 * W, 800, tl=(W, 330), bl=(W, 330)), 0, -200, W, 900)
    return diff(outer, box(190, 60, 600, 640, tl=(150, 170), bl=(150, 170)))


@glyph('parenleft', [0x28], 330, (50, 24))
def _parenleft(W):
    return _paren(W)


@glyph('parenright', [0x29], 330, (24, 50))
def _parenright(W):
    return mirror_x(_paren(W), W / 2)


def _bracket(W):
    return union(box(0, -100, 190, 800, tl=RS, bl=RS),
                 box(0, 640, W, 800, tl=RS, tr=RS),
                 box(0, -100, W, 60, bl=RS, br=RS))


@glyph('bracketleft', [0x5B], 330, (54, 24))
def _bracketleft(W):
    return _bracket(W)


@glyph('bracketright', [0x5D], 330, (24, 54))
def _bracketright(W):
    return mirror_x(_bracket(W), W / 2)


# ------------------------------------------------------------------ aspas
def quote_shape():
    """’ : a vírgula menor, encostada no alto das maiúsculas."""
    return move(scale(comma_shape(), 0.8), 0, CAP - DOT_H * 0.8)


QW = (DOT_W + 70) * 0.8


@glyph('quoteright', [0x2019], QW, (40, 40))
def _quoteright(W):
    return quote_shape()


@glyph('quoteleft', [0x2018], QW, (40, 40))
def _quoteleft(W):  # espelhada: um bloco inclinado girado 180° ficaria igual ao de fechar
    return mirror_x(quote_shape(), W / 2)


@glyph('quotedblright', [0x201D], 2 * QW + 70, (40, 40))
def _quotedblright(W):
    return union(quote_shape(), move(quote_shape(), QW + 70, 0))


@glyph('quotedblleft', [0x201C], 2 * QW + 70, (40, 40))
def _quotedblleft(W):
    return mirror_x(_quotedblright(W), W / 2)


@glyph('quotesinglbase', [0x201A], DOT_W + 70, (30, 50))
def _quotesinglbase(W):
    return comma_shape()


@glyph('quotedblbase', [0x201E], 2 * (DOT_W + 70) + 60, (30, 50))
def _quotedblbase(W):
    return union(comma_shape(), move(comma_shape(), DOT_W + 130, 0))


@glyph('quotesingle', [0x27], 150, (50, 50))
def _quotesingle(W):
    return rbox(0, 440, W, CAP)


@glyph('quotedbl', [0x22], 380, (50, 50))
def _quotedbl(W):
    return union(rbox(0, 440, 150, CAP), rbox(230, 440, W, CAP))


def chevron(w=300, h=480, t=180):
    """‹ com pontas horizontais e vértice na meia altura."""
    return poly((0, MID), (w - t, MID + h / 2), (w, MID + h / 2), (t, MID), (w, MID - h / 2), (w - t, MID - h / 2))


@glyph('guilsinglleft', [0x2039], 300, (40, 40))
def _guilsinglleft(W):
    return chevron()


@glyph('guilsinglright', [0x203A], 300, (40, 40))
def _guilsinglright(W):
    return mirror_x(chevron(), W / 2)


@glyph('guillemotleft', [0xAB], 540, (40, 40))
def _guillemotleft(W):
    return union(chevron(), move(chevron(), 240, 0))


@glyph('guillemotright', [0xBB], 540, (40, 40))
def _guillemotright(W):
    return mirror_x(_guillemotleft(W), W / 2)


# ------------------------------------------------------------------ símbolos
@glyph('plus', [0x2B], 600, (60, 60))
def _plus(W):
    return union(rbox(0, MB0, W, MB1), rbox(W / 2 - 98, MID - 300, W / 2 + 98, MID + 300))


@glyph('minus', [0x2212], 600, (60, 60))
def _minus(W):
    return rbox(0, MB0, W, MB1)


@glyph('equal', [0x3D], 600, (60, 60))
def _equal(W):
    return union(rbox(0, 134, W, 300), rbox(0, 400, W, 566))


@glyph('multiply', [0xD7], 520, (70, 70))
def _multiply(W):
    cross = union(rbox(-278, -90, 278, 90), rbox(-90, -278, 90, 278))
    return move(rotate(cross, 45, 0, 0), W / 2, MID)


@glyph('asterisk', [0x2A], 420, (40, 40))
def _asterisk(W):
    arm = rbox(-200, -58, 200, 58)
    star = union(rotate(arm, 90, 0, 0), rotate(arm, 30, 0, 0), rotate(arm, 150, 0, 0))
    return move(star, W / 2, CAP - 200)


@glyph('underscore', [0x5F], 700, (0, 0))
def _underscore(W):
    return box(0, -170, W, -40)


@glyph('numbersign', [0x23], 760, ('S', 'S'))
def _numbersign(W):
    def v(x):
        return slant(x, x + 140, 170, 0, CAP)
    return union(v(150), v(450), rbox(0, 170, W, 310), rbox(0, 390, W, 530))


@glyph('percent', [0x25], 1000, ('R', 'R'))
def _percent(W):
    def ring(x, y):
        return diff(rbox(x, y, x + 360, y + 320, 110), rbox(x + 120, y + 110, x + 240, y + 210, 35))
    return union(ring(0, 380), ring(W - 360, 0), slant(230, 530, 240, 0, CAP))


@glyph('dollar', [0x24], 820, ('R', 'R'))
def _dollar(W):
    cx = W / 2
    return union(s_shape(W),
                 box(cx - 75, CAP - 20, cx + 75, CAP + 110, tl=RS, tr=RS),
                 box(cx - 75, -110, cx + 75, 20, bl=RS, br=RS))


@glyph('ampersand', [0x26], 870, ('R', 'D'))
def _ampersand(W):
    lower = diff(box(0, 0, 760, 440, tl=170, bl=170), box(190, 150, 780, 290, tl=50, bl=50))
    leg = slant(620, 180, 250, 0, 450)
    loop = diff(rbox(110, 380, 600, CAP, 150), rbox(285, 505, 425, CAP - 125, 40))
    return union(lower, leg, loop)


@glyph('at', [0x40], 1000, ('R', 'R'))
def _at(W):
    big, inner = (330, 390), (190, 250)
    ring = diff(box(0, -40, W, 740, tl=big, tr=big, br=big, bl=big),
                box(140, 100, W - 140, 600, tl=inner, tr=inner, br=inner, bl=inner),
                box(620, -60, W + 10, 190))
    bowl = diff(box(290, 190, 660, 530, tl=120, bl=120, tr=RS),
                rbox(410, 310, 520, 410, 40))
    return union(ring, bowl, box(520, 190, 880, 330))


@glyph('degree', [0xB0], 300, (50, 50))
def _degree(W):
    return diff(rbox(0, 400, W, CAP, 110), rbox(100, 500, W - 100, CAP - 100, 30))


@glyph('periodcentered', [0xB7], DOT_W, (50, 50))
def _periodcentered(W):
    return dot(0, MID - DOT_H / 2)


@glyph('bullet', [0x2022], 280, (60, 60))
def _bullet(W):
    return rbox(0, MID - 140, W, MID + 140, 60)


@glyph('ellipsis', [0x2026], 3 * DOT_W + 180, (50, 50))
def _ellipsis(W):
    return union(dot(), dot(DOT_W + 90), dot(2 * DOT_W + 180))


def _ordinal(base, k=0.46):
    g = GLYPHS[base]
    return union(move(scale(g.path, k), 0, 350), rbox(0, 230, g.width * k, 310))


@glyph('ordfeminine', [0xAA], GLYPHS['A'].width * 0.46, (40, 40))
def _ordfeminine(W):
    return _ordinal('A')


@glyph('ordmasculine', [0xBA], GLYPHS['O'].width * 0.46, (40, 40))
def _ordmasculine(W):
    return _ordinal('O')


# ------------------------------------------------------------------ acentos
ACC_Y = 760   # base dos acentos: 60 acima das maiúsculas


def acute():
    return slant(-170, -20, 190, ACC_Y, ACC_Y + 170)


def grave():
    return mirror_x(acute(), 0)


def circumflex():
    left = slant(-230, -80, 160, ACC_Y, ACC_Y + 170)
    return union(left, mirror_x(left, 0))


def tilde():
    p = Path()
    p.moveTo(-230, 800)
    p.cubicTo(-150, 925, -70, 905, 0, 848)
    p.cubicTo(70, 790, 150, 770, 230, 895)
    return stroked(p, 100)


def dieresis():
    return union(rbox(-205, ACC_Y + 10, -60, ACC_Y + 150, 30), rbox(60, ACC_Y + 10, 205, ACC_Y + 150, 30))


def cedilla():
    return skew(box(-70, -190, 70, 10, bl=RS, br=RS), 0.25, -190)


ACCENTS = {'acute': acute, 'grave': grave, 'circumflex': circumflex, 'tilde': tilde,
           'dieresis': dieresis, 'cedilla': cedilla}

COMPOSED = [  # (nome, base, acento, código da maiúscula)
    ('Agrave', 'A', 'grave', 0xC0), ('Aacute', 'A', 'acute', 0xC1), ('Acircumflex', 'A', 'circumflex', 0xC2),
    ('Atilde', 'A', 'tilde', 0xC3), ('Adieresis', 'A', 'dieresis', 0xC4), ('Ccedilla', 'C', 'cedilla', 0xC7),
    ('Egrave', 'E', 'grave', 0xC8), ('Eacute', 'E', 'acute', 0xC9), ('Ecircumflex', 'E', 'circumflex', 0xCA),
    ('Edieresis', 'E', 'dieresis', 0xCB), ('Igrave', 'I', 'grave', 0xCC), ('Iacute', 'I', 'acute', 0xCD),
    ('Icircumflex', 'I', 'circumflex', 0xCE), ('Idieresis', 'I', 'dieresis', 0xCF), ('Ntilde', 'N', 'tilde', 0xD1),
    ('Ograve', 'O', 'grave', 0xD2), ('Oacute', 'O', 'acute', 0xD3), ('Ocircumflex', 'O', 'circumflex', 0xD4),
    ('Otilde', 'O', 'tilde', 0xD5), ('Odieresis', 'O', 'dieresis', 0xD6), ('Ugrave', 'U', 'grave', 0xD9),
    ('Uacute', 'U', 'acute', 0xDA), ('Ucircumflex', 'U', 'circumflex', 0xDB), ('Udieresis', 'U', 'dieresis', 0xDC),
]

# ajuste fino do centro do acento (o E e o C têm o peso visual à esquerda)
ACC_DX = {'E': -40, 'C': 30}

for name, base, acc, code in COMPOSED:
    b = GLYPHS[base]
    mark = move(ACCENTS[acc](), b.width / 2 + ACC_DX.get(base, 0), 0)
    GLYPHS[name] = Glyph(name, union(b.path, mark), b.width, b.lsb, b.rsb, [code, code + 0x20])


# acentos soltos (ASCII e Latin-1)
@glyph('acute', [0xB4], 340, (30, 30))
def _acute(W):
    return move(acute(), W / 2, 0)


@glyph('grave', [0x60], 340, (30, 30))
def _grave(W):
    return move(grave(), W / 2, -200)


@glyph('asciicircum', [0x5E], 460, (40, 40))
def _asciicircum(W):
    return move(circumflex(), W / 2, -310)


@glyph('asciitilde', [0x7E], 560, (40, 40))
def _asciitilde(W):
    return move(tilde(), W / 2, MID - 848)


@glyph('dieresis', [0xA8], 410, (30, 30))
def _dieresis(W):
    return move(dieresis(), W / 2, 0)


@glyph('cedilla', [0xB8], 200, (30, 30))
def _cedilla(W):
    return move(cedilla(), 80, 0)
