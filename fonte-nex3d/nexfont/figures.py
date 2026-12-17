"""Números 0–9 da NEX3D Display. O 3 segue a logo; os outros herdam dele as curvas e as pontas inclinadas."""
from .geom import (BOWL, CAP, K_BOT, K_TOP, RS, SH, SV, SVR, box, diff, glyph, mirror_x, rotate,
                   slant, tbar, union)
from .letters import MB0, MB1, RC, TOP, s_shape

EYE = 60   # cantos de dentro do 0


@glyph('zero', [0x30], 880, ('R', 'R'))
def _0(W):
    return diff(box(0, 0, W, CAP, tl=BOWL, tr=BOWL, br=BOWL, bl=BOWL),
                box(SVR, SH, W - SVR, TOP, tl=EYE, tr=EYE, br=EYE, bl=EYE))


@glyph('one', [0x31], 470, ('O', 'S'))
def _1(W):
    return union(box(W - SV, 0, W, CAP, tr=RS, br=RS, bl=RS),
                 tbar(40, W - SV + 10, TOP, CAP, K_TOP))


@glyph('two', [0x32], 860, ('O', 'O'))
def _2(W):
    s = mirror_x(s_shape(W, c_br=RS), W / 2)
    s = diff(s, box(-10, TOP - 1, 300, CAP + 10))
    return union(s, tbar(35.5, 320, TOP, CAP, K_TOP))


@glyph('three', [0x33], 865, ('R', 'R'))
def _3(W):
    wu = W - 14   # a barriga de cima é um pouco mais estreita (logo)
    up = box(300, 332, wu, CAP, tr=BOWL, br=BOWL)
    lo = box(300, 0, W, 372, tr=BOWL, br=BOWL)
    top = tbar(35.5, 400, TOP, CAP, K_TOP)
    bot = tbar(15, 400, 0, SH, K_BOT)
    mid = box(132, MB0, 400, MB1, tl=12, bl=12)
    return diff(union(up, lo, top, bot, mid),
                box(-50, MB1, wu - SVR, TOP, tr=RC, br=RC),
                box(-50, SH, W - SVR, MB0, tr=RC, br=RC))


@glyph('four', [0x34], 900, ('S', 'S'))
def _4(W):
    xs = W - SV - 70
    y0 = 160
    return union(box(0, y0, SV, CAP, tl=RS, tr=RS),
                 box(0, y0, W, y0 + SH, bl=RS, br=RS, tr=RS),
                 box(xs, 0, xs + SV, CAP, tl=RS, tr=RS, bl=RS, br=RS))


@glyph('five', [0x35], 860, ('S', 'R'))
def _5(W):
    lower = diff(box(0, 0, W, MB1, tr=BOWL, br=BOWL),
                 box(-50, SH, W - SVR, MB0, tr=RC, br=RC),
                 box(-10, -10, 260, SH + 1))
    return union(box(0, MB0, SV, CAP, tl=RS),
                 box(0, TOP, W - 14, CAP, tl=RS, tr=RS),
                 lower,
                 tbar(15, 300, 0, SH, K_BOT))


def _nine_shape(W):
    lo = diff(box(0, 0, W, MB1, br=BOWL), box(-1, MB0 - 1, BOWL, MB1 + 1))
    up = box(0, MB0, W, CAP, tl=BOWL, tr=BOWL, bl=BOWL)
    s = diff(union(up, lo),
             box(SVR, MB1, W - SVR, TOP, tl=RC, tr=RC, br=RC, bl=RC),
             box(-10, SH, W - SVR, MB0, tr=RC, br=RC),
             box(-10, -10, 260, SH + 1))
    return union(s, tbar(15, 300, 0, SH, K_BOT))


@glyph('six', [0x36], 880, ('R', 'R'))
def _6(W):
    return rotate(_nine_shape(W), 180, W / 2, CAP / 2)


@glyph('seven', [0x37], 820, ('O', 'D'))
def _7(W):
    w = 250
    return union(tbar(35.5, W, TOP, CAP, K_TOP, tr=RS),
                 slant(170, W - w, w, 0, TOP + 2))


@glyph('eight', [0x38], 880, ('R', 'R'))
def _8(W):
    xo = 14
    up = box(xo, 332, W - xo, CAP, tl=BOWL, tr=BOWL, br=BOWL, bl=BOWL)
    lo = box(0, 0, W, 372, tl=BOWL, tr=BOWL, br=BOWL, bl=BOWL)
    return diff(union(up, lo),
                box(xo + SVR, MB1, W - xo - SVR, TOP, tl=RC, tr=RC, br=RC, bl=RC),
                box(SVR, SH, W - SVR, MB0, tl=RC, tr=RC, br=RC, bl=RC))


@glyph('nine', [0x39], 880, ('R', 'R'))
def _9(W):
    return _nine_shape(W)
