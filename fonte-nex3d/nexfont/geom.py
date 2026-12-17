"""Geometria base da fonte NEX3D Display.

Todas as medidas saem das letras N, E, X, 3 e D da logo (altura 161 px -> 700 unidades).
Unidades: 1000 por em. y = 0 é a linha de base; y = CAP é o topo das maiúsculas.
"""
import math

import pathops
from pathops import Path, PathOp

K = 0.5523  # kappa: aproximação de arco de círculo/elipse por curva cúbica

# ---------------------------------------------------------------- medidas da marca
CAP = 700        # altura das maiúsculas
SV = 216         # haste vertical (31% da altura — N, E, D da logo)
SH = 166         # barra horizontal (24% — E, D, 3 da logo)
SVR = 228        # lado direito das letras redondas (D, 3 da logo)
RS = 26          # arredondado pequeno dos cantos externos retos
DIAG = 288       # largura horizontal das diagonais "deitadas" (~42,8°: N, X, K, Z)
DIAG_ST = 236    # largura horizontal das diagonais "em pé" (~62°: A, V, W, Y)
BIG = (420, 350)       # curva grande das letras redondas de altura inteira (D da logo)
BIG_IN = (160, 184)    # curva interna correspondente
BOWL = 170             # curva das "barrigas" de meia altura (3 da logo)
MID = CAP / 2          # eixo das barras do meio

# espaçamento lateral por tipo de lado: haste reta, redondo, diagonal, aberto, estreito
# (na logo: N–E 113, E–X 83, X–3 87, 3–D 100 unidades entre as letras)
SB = {'S': 54, 'R': 44, 'D': 43, 'O': 40, 'N': 30}

# pontas inclinadas do 3 da logo: x anda K por unidade de y
K_TOP = 0.2      # barra de cima: a base da ponta fica mais à esquerda
K_BOT = -0.18    # barra de baixo: o topo da ponta fica mais à esquerda


# ---------------------------------------------------------------- primitivas
def _r(v):
    if not v:
        return (0.0, 0.0)
    if isinstance(v, (int, float)):
        return (float(v), float(v))
    return (float(v[0]), float(v[1]))


def box(x0, y0, x1, y1, tl=0, tr=0, br=0, bl=0):
    """Retângulo com raio próprio por canto (número ou (rx, ry))."""
    w, h = x1 - x0, y1 - y0

    def cl(r):
        rx, ry = _r(r)
        return (min(rx, w / 2), min(ry, h / 2))

    tl, tr, br, bl = cl(tl), cl(tr), cl(br), cl(bl)
    p = Path()
    p.moveTo(x0 + bl[0], y0)
    p.lineTo(x1 - br[0], y0)
    if br[0] and br[1]:
        p.cubicTo(x1 - br[0] + K * br[0], y0, x1, y0 + br[1] - K * br[1], x1, y0 + br[1])
    p.lineTo(x1, y1 - tr[1])
    if tr[0] and tr[1]:
        p.cubicTo(x1, y1 - tr[1] + K * tr[1], x1 - tr[0] + K * tr[0], y1, x1 - tr[0], y1)
    p.lineTo(x0 + tl[0], y1)
    if tl[0] and tl[1]:
        p.cubicTo(x0 + tl[0] - K * tl[0], y1, x0, y1 - tl[1] + K * tl[1], x0, y1 - tl[1])
    p.lineTo(x0, y0 + bl[1])
    if bl[0] and bl[1]:
        p.cubicTo(x0, y0 + bl[1] - K * bl[1], x0 + bl[0] - K * bl[0], y0, x0 + bl[0], y0)
    p.close()
    return p


def poly(*pts):
    p = Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.close()
    return p


def slant(x_bot, x_top, w, y0=0, y1=CAP):
    """Traço diagonal com pontas horizontais: base [x_bot, x_bot+w], topo [x_top, x_top+w]."""
    return poly((x_bot, y0), (x_bot + w, y0), (x_top + w, y1), (x_top, y1))


def bar(x0, x1, y_center, h=SH, **corners):
    return box(x0, y_center - h / 2, x1, y_center + h / 2, **corners)


def ellipse(cx, cy, rx, ry):
    p = Path()
    p.moveTo(cx + rx, cy)
    p.cubicTo(cx + rx, cy + K * ry, cx + K * rx, cy + ry, cx, cy + ry)
    p.cubicTo(cx - K * rx, cy + ry, cx - rx, cy + K * ry, cx - rx, cy)
    p.cubicTo(cx - rx, cy - K * ry, cx - K * rx, cy - ry, cx, cy - ry)
    p.cubicTo(cx + K * rx, cy - ry, cx + rx, cy - K * ry, cx + rx, cy)
    p.close()
    return p


# ---------------------------------------------------------------- operações
def union(*paths):
    paths = [q for q in paths if q is not None]
    out = paths[0]
    for q in paths[1:]:
        out = pathops.op(out, q, PathOp.UNION)
    return out


def diff(a, *bs):
    out = a
    for b in bs:
        if b is not None:
            out = pathops.op(out, b, PathOp.DIFFERENCE)
    return out


def inter(a, b):
    return pathops.op(a, b, PathOp.INTERSECTION)


def clip(p, x0, y0, x1, y1):
    return inter(p, box(x0, y0, x1, y1))


def move(p, dx=0.0, dy=0.0):
    return p.transform(1, 0, 0, 1, dx, dy)


def scale(p, sx, sy=None, cx=0.0, cy=0.0):
    sy = sx if sy is None else sy
    return p.transform(sx, 0, 0, sy, cx - sx * cx, cy - sy * cy)


def mirror_x(p, axis):
    """Espelha na horizontal em torno da reta x = axis."""
    return p.transform(-1, 0, 0, 1, 2 * axis, 0)


def mirror_y(p, axis):
    """Espelha na vertical em torno da reta y = axis."""
    return p.transform(1, 0, 0, -1, 0, 2 * axis)


def skew(p, k, yc=0.0):
    """Inclina na horizontal: x' = x + k·(y − yc)."""
    return p.transform(1, 0, k, 1, -k * yc, 0)


def tbar(x0, x1, y0, y1, k, r_out=22, r_in=8, tr=0, br=0):
    """Barra horizontal com a ponta esquerda inclinada como no 3 da logo (k>0: barra de cima)."""
    tl, bl = (r_out, r_in) if k > 0 else (r_in, r_out)
    tip = skew(box(x0, y0, x0 + 240, y1, tl=tl, bl=bl), k, (y0 + y1) / 2)
    return union(tip, box(x0 + 120, y0, x1, y1, tr=tr, br=br))


def rotate(p, deg, cx, cy):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return p.transform(c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy)


def clean(p):
    """Une sobreposições e acerta o sentido dos contornos (externo anti-horário, padrão CFF)."""
    return pathops.simplify(p, fix_winding=True, clockwise=False)


def bounds(p):
    return p.bounds  # (xMin, yMin, xMax, yMax)


# ---------------------------------------------------------------- registro de glifos
class Glyph:
    __slots__ = ('name', 'path', 'width', 'lsb', 'rsb', 'unicodes')

    def __init__(self, name, path, width, lsb, rsb, unicodes=()):
        self.name = name
        self.path = path
        self.width = width
        self.lsb = lsb
        self.rsb = rsb
        self.unicodes = list(unicodes)

    @property
    def advance(self):
        return round(self.lsb + self.width + self.rsb)

    def placed(self):
        """Contorno já deslocado pelo espaço lateral esquerdo."""
        return clean(move(self.path, self.lsb, 0))


GLYPHS = {}


def glyph(name, unicodes, width, sides=('S', 'S')):
    """Decorador: a função desenha o glifo em [0, width] e devolve um Path."""
    def deco(fn):
        lsb = SB[sides[0]] if isinstance(sides[0], str) else sides[0]
        rsb = SB[sides[1]] if isinstance(sides[1], str) else sides[1]
        GLYPHS[name] = Glyph(name, fn(width), width, lsb, rsb, unicodes)
        return fn
    return deco
