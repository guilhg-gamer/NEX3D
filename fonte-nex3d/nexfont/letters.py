"""Letras A–Z da NEX3D Display (N, E, X e D seguem a logo; o resto deriva das mesmas regras)."""
from .geom import (BIG_IN, BOWL, CAP, DIAG, DIAG_ST, MID, RS, SH, SV, SVR, box, clip, diff,
                   glyph, inter, mirror_x, poly, rotate, slant, union)

XT = 250   # ponta do X: a logo afina as hastes nas pontas (a junção fica com DIAG)

TOP = CAP - SH                      # base da barra de cima (534)
MB0, MB1 = MID - SH / 2, MID + SH / 2   # barra do meio (267..433)
RC = (TOP - MB1) / 2                # ponta arredondada das fendas (meio círculo)


def big(w):
    """Curva grande das letras redondas (proporção do D da logo)."""
    return (min(0.433 * w, 420.0), CAP / 2)


def s_shape(W, c_tl=BOWL, c_ml=BOWL, c_mr=BOWL, c_br=BOWL):
    """Esqueleto do S: barriga de cima aberta à direita, de baixo aberta à esquerda."""
    u1 = diff(box(0, MB0, W, CAP, tl=c_tl, bl=c_ml, tr=RS),
              box(SVR, MB1, W + 10, TOP, tl=RC, bl=RC),
              box(W - BOWL, MB0 - 1, W + 1, MB1 + 1))
    u2 = diff(box(0, 0, W, MB1, tr=c_mr, br=c_br, bl=RS),
              box(-10, SH, W - SVR, MB0, tr=RC, br=RC),
              box(-1, MB0 - 1, BOWL, MB1 + 1))
    return union(u1, u2)


@glyph('A', [0x41], 1060, ('D', 'D'))
def _A(W):
    top_w = 300
    xt = W / 2 - top_w / 2
    left = slant(0, xt, DIAG_ST)
    legs = union(left, mirror_x(left, W / 2))
    hull = poly((0, 0), (W, 0), (W / 2 + top_w / 2, CAP), (W / 2 - top_w / 2, CAP))
    cross = inter(box(0, 140, W, 140 + SH * 0.9), hull)
    return union(legs, cross)


@glyph('B', [0x42], 935, ('S', 'R'))
def _B(W):
    wu = W - 18
    stem = box(0, 0, SV, CAP, tl=RS, bl=RS)
    up = box(SV / 2, 332, wu, CAP, tr=BOWL, br=BOWL)
    lo = box(SV / 2, 0, W, 372, tr=BOWL, br=BOWL)
    c1 = box(SV, MB1, wu - SVR, TOP, tr=RC, br=RC)
    c2 = box(SV, SH, W - SVR, MB0, tr=RC, br=RC)
    return diff(union(stem, up, lo), c1, c2)


@glyph('C', [0x43], 940, ('R', 'O'))
def _C(W):
    b = big(W)
    outer = box(0, 0, W, CAP, tl=b, bl=b, tr=RS, br=RS)
    return diff(outer, box(SVR, SH, W + 10, TOP, tl=BIG_IN, bl=BIG_IN))


@glyph('D', [0x44], 970, ('S', 'R'))
def _D(W):
    b = big(W)
    outer = box(0, 0, W, CAP, tl=RS, bl=RS, tr=b, br=b)
    return diff(outer, box(SV, SH, W - SVR, TOP, tr=BIG_IN, br=BIG_IN))


@glyph('E', [0x45], 875, ('S', 'O'))
def _E(W):
    return union(box(0, 0, SV, CAP, tl=RS, bl=RS),
                 box(SV / 2, TOP, W, CAP, tr=RS),
                 box(SV / 2, MB0, W * 0.935, MB1),
                 box(SV / 2, 0, W, SH, br=RS))


@glyph('F', [0x46], 850, ('S', 'O'))
def _F(W):
    return union(box(0, 0, SV, CAP, tl=RS, bl=RS),
                 box(SV / 2, TOP, W, CAP, tr=RS),
                 box(SV / 2, MB0 - 12, W * 0.92, MB1 - 12))


@glyph('G', [0x47], 985, ('R', 'S'))
def _G(W):
    b = big(W)
    outer = box(0, 0, W, CAP, tl=b, bl=b, br=b, tr=RS)
    inner = box(SVR, SH, W - SV, TOP, tl=BIG_IN, bl=BIG_IN, br=BIG_IN)
    mouth = box(W - SV - 2, MB1, W + 10, TOP)
    spur = inter(box(W * 0.5, MB0, W, MB1, tr=RS), outer)
    return union(diff(outer, inner, mouth), spur)


@glyph('H', [0x48], 990, ('S', 'S'))
def _H(W):
    return union(box(0, 0, SV, CAP, tl=RS, bl=RS),
                 box(W - SV, 0, W, CAP, tr=RS, br=RS),
                 box(SV / 2, MB0, W - SV / 2, MB1))


@glyph('I', [0x49], SV, ('S', 'S'))
def _I(W):
    return box(0, 0, W, CAP, tl=RS, tr=RS, br=RS, bl=RS)


@glyph('J', [0x4A], 900, ('R', 'S'))
def _J(W):
    b = big(W)
    outer = box(0, 0, W, CAP, tl=RS, tr=RS, bl=b, br=b)
    inner = box(SV, SH, W - SV, CAP + 10, bl=BIG_IN, br=BIG_IN)
    return diff(outer, inner, box(-10, CAP * 0.42, SV + 2, CAP + 10))


@glyph('K', [0x4B], 900, ('S', 'D'))
def _K(W):
    w = 330
    xt = W - w
    xv = 74  # vértice do "<", dentro da haste
    up = slant(xv, xt, w, MID - 1, CAP)
    lo = slant(xt, xv, w, 0, MID + 1)
    arms = clip(union(up, lo), SV / 2, 0, W + 50, CAP)
    return union(box(0, 0, SV, CAP, tl=RS, bl=RS), arms)


@glyph('L', [0x4C], 830, ('S', 'O'))
def _L(W):
    return union(box(0, 0, SV, CAP, tl=RS, bl=RS), box(SV / 2, 0, W, SH, br=RS))


@glyph('M', [0x4D], 1240, ('S', 'S'))
def _M(W):
    w = 226
    xt = 22
    xb = W / 2 - 149       # base do V termina no centro
    left = slant(xb, xt, w)
    v = clip(union(left, mirror_x(left, W / 2)), SV / 2, 0, W - SV / 2, CAP)
    return union(box(0, 0, SV, CAP, tl=RS, bl=RS), box(W - SV, 0, W, CAP, tr=RS, br=RS), v)


@glyph('N', [0x4E], 990, ('S', 'S'))
def _N(W):
    w = 291
    top_right = SV + 32
    s = ((W - SV) - top_right) / (CAP * 0.67)   # a diagonal toca a haste direita a 1/3 da altura
    xt = top_right - w
    d = clip(slant(xt + CAP * s, xt, w), SV / 2, 0, W - SV / 2, CAP)
    return union(box(0, 0, SV, CAP, tl=RS, bl=RS), box(W - SV, 0, W, CAP, tr=RS, br=RS), d)


@glyph('O', [0x4F], 1000, ('R', 'R'))
def _O(W):
    b = big(W)
    return diff(box(0, 0, W, CAP, tl=b, tr=b, br=b, bl=b),
                box(SVR, SH, W - SVR, TOP, tl=BIG_IN, tr=BIG_IN, br=BIG_IN, bl=BIG_IN))


@glyph('P', [0x50], 915, ('S', 'R'))
def _P(W):
    y0 = 230
    rc = (TOP - (y0 + SH)) / 2
    shape = union(box(0, 0, SV, CAP, tl=RS, bl=RS), box(SV / 2, y0, W, CAP, tr=BOWL, br=BOWL))
    return diff(shape, box(SV, y0 + SH, W - SVR, TOP, tr=rc, br=rc))


@glyph('Q', [0x51], 1000, ('R', 'R'))
def _Q(W):
    cx, cy, L, T = 800, 60, 390, 170   # perna a 45° cruzando o canto de baixo
    tail = rotate(box(cx - L / 2, cy - T / 2, cx + L / 2, cy + T / 2, tl=RS, tr=RS, br=RS, bl=RS), -45, cx, cy)
    return union(_O(W), tail)


@glyph('R', [0x52], 945, ('S', 'D'))
def _R(W):
    wl = 262
    leg = slant(W - wl, W - wl - 280, wl, 0, 330)
    return union(_P(W - 30), clip(leg, SV, 0, W, CAP))


@glyph('S', [0x53], 920, ('R', 'R'))
def _S(W):
    return s_shape(W)


@glyph('T', [0x54], 920, (24, 24))
def _T(W):
    return union(box(0, TOP, W, CAP, tl=RS, tr=RS),
                 box(W / 2 - SV / 2, 0, W / 2 + SV / 2, TOP + 10, bl=RS, br=RS))


@glyph('U', [0x55], 990, ('S', 'S'))
def _U(W):
    b = big(W)
    return diff(box(0, 0, W, CAP, tl=RS, tr=RS, bl=b, br=b),
                box(SV, SH, W - SV, CAP + 10, bl=BIG_IN, br=BIG_IN))


@glyph('V', [0x56], 1040, ('D', 'D'))
def _V(W):
    left = slant(W / 2 - 145, 0, DIAG_ST)
    return union(left, mirror_x(left, W / 2))


@glyph('W', [0x57], 1420, ('D', 'D'))
def _W(W):
    w = 224
    s = 0.536
    xb = s * CAP
    h = 401  # altura do vértice do meio
    half = union(slant(xb, 0, w), slant(xb, xb + s * h, w, 0, h))
    return union(half, mirror_x(half, W / 2))


@glyph('X', [0x58], 1040, ('D', 'D'))
def _X(W):
    run = W - DIAG                    # deslocamento de cada diagonal (bordas de fora)
    s = run / CAP
    yc = CAP - (W / 2 - DIAG) / s     # vértice de dentro, em cima (o de baixo é espelhado)
    xl = run / 2                      # vértice lateral, na meia altura
    return poly((0, CAP), (XT, CAP), (W / 2, yc), (W - XT, CAP), (W, CAP), (W - xl, MID),
                (W, 0), (W - XT, 0), (W / 2, CAP - yc), (XT, 0), (0, 0), (xl, MID))


@glyph('Y', [0x59], 1020, ('D', 'D'))
def _Y(W):
    w, s = 260, 0.781                 # largura da ponta e inclinação dos braços
    x0, x1 = W / 2 - SV / 2, W / 2 + SV / 2
    yj = CAP - x0 / s                 # onde a borda de fora do braço encontra a haste
    yc = CAP - (W / 2 - w) / s        # vértice de dentro
    arms = poly((0, CAP), (w, CAP), (W / 2, yc), (W - w, CAP), (W, CAP), (x1, yj), (x0, yj))
    return union(arms, box(x0, 0, x1, yj + 1, bl=RS, br=RS))


@glyph('Z', [0x5A], 900, (36, 36))
def _Z(W):
    w = 330
    d = slant(0, W - w, w, SH - 2, TOP + 2)
    return union(box(0, TOP, W, CAP, tl=RS, tr=RS), box(0, 0, W, SH, bl=RS, br=RS), d)
