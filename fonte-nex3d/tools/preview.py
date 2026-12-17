"""Pré-visualização dos glifos (sem gerar a fonte) e comparação por sobreposição com a logo.

uso: python -I tools/preview.py <pasta_saida> [logo_com_nome.jpg]
  alfabeto.png      todas as letras com as guias (base, meio, altura das maiúsculas)
  logo_cmp.png      N E X 3 D da logo sobrepostos aos nossos: branco = igual,
                    ciano = só na logo, vermelho = só na fonte
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from fontTools.pens.basePen import BasePen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import nexfont.letters  # noqa: E402,F401  (registra os glifos)
from nexfont.geom import CAP, GLYPHS, MID  # noqa: E402

for extra in ('figures', 'marks'):
    try:
        __import__(f'nexfont.{extra}')
    except ModuleNotFoundError:
        pass

CMAP = {u: n for n, g in GLYPHS.items() for u in g.unicodes}


def names_of(text):
    return [CMAP[ord(c)] for c in text if ord(c) in CMAP]


class PolyPen(BasePen):
    def __init__(self, steps=24):
        super().__init__(None)
        self.polys, self.cur, self.steps = [], [], steps

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0 = self.cur[-1]
        for i in range(1, self.steps + 1):
            t = i / self.steps
            m = 1 - t
            a, b, c, d = m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t
            self.cur.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
                             a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))

    def _closePath(self):
        if len(self.cur) > 2:
            self.polys.append(self.cur)
        self.cur = []

    _endPath = _closePath


def raster(path, scale, w, h, ox, base, ss=4):
    """Máscara [0,1] de h×w px; (ox, base) é a origem do glifo em px, y da fonte para cima."""
    pen = PolyPen()
    path.draw(pen)
    acc = np.zeros((h * ss, w * ss), dtype=bool)
    for poly in pen.polys:
        im = Image.new('1', (w * ss, h * ss), 0)
        ImageDraw.Draw(im).polygon([((ox + x * scale) * ss, (base - y * scale) * ss) for x, y in poly], fill=1)
        acc ^= np.asarray(im, dtype=bool)
    return acc.reshape(h, ss, w, ss).mean(axis=(1, 3))


def text_mask(names, scale, pad=0):
    """Máscara de uma linha de glifos (com o espaçamento real) e a linha de base em px."""
    above, below = CAP + 140, 140
    w = int(math.ceil(sum(GLYPHS[n].advance for n in names) * scale)) + 2 * pad
    h = int(math.ceil((above + below) * scale)) + 2 * pad
    base = pad + above * scale
    m = np.zeros((h, w))
    x = pad
    for n in names:
        g = GLYPHS[n]
        tw = int(math.ceil(g.advance * scale)) + 4
        tile = raster(g.placed(), scale, tw, h, x - int(x), base)
        x0 = int(x)
        m[:, x0:x0 + tw] = np.maximum(m[:, x0:x0 + tw], tile[:, :max(0, min(tw, w - x0))])
        x += g.advance * scale
    return m, base


ROWS = ('ABCDEFG', 'HIJKLMN', 'OPQRSTU', 'VWXYZ', '01234', '56789',
        'ÁÀÂÃÄÇÉÈ', 'ÊËÍÌÎÏÑ', 'ÓÒÔÕÖÚÛÜ', '.,:;!?-–—', '/()[]\'"‘’“”', '&@#%+−=×*',
        '$°·•…ªº«»', 'R$ 49,90')


def alphabet(out, rows=ROWS):
    scale, pad = 0.15, 30
    lines = []
    for row in rows:
        names = names_of(row)
        if not names:
            continue
        m, base = text_mask(names, scale, pad)
        bg = Image.new('RGB', (m.shape[1], m.shape[0]), (7, 9, 16))
        dr = ImageDraw.Draw(bg)
        for y, col in ((0, (52, 62, 104)), (CAP, (52, 62, 104)), (MID, (110, 36, 36))):
            dr.line([(0, base - y * scale), (bg.width, base - y * scale)], fill=col)
        x = pad
        for n in names:  # caixa de avanço de cada letra
            adv = GLYPHS[n].advance * scale
            dr.rectangle([x, base - CAP * scale - 12, x + adv, base + 12], outline=(26, 30, 46))
            x += adv
        rgb = np.asarray(bg, dtype=np.float32) * (1 - m[..., None]) + 245 * m[..., None]
        lines.append(rgb.astype(np.uint8))
    W = max(l.shape[1] for l in lines)
    sheet = np.concatenate([np.pad(l, ((0, 0), (0, W - l.shape[1]), (0, 0))) for l in lines])
    Image.fromarray(sheet).save(os.path.join(out, 'alfabeto.png'))


def logo_compare(logo, out, names='NEX3D', zoom=2):
    a = np.asarray(Image.open(logo).convert('RGB')).astype(np.float32)
    bg = np.median(np.concatenate([a[:80].reshape(-1, 3), a[-80:].reshape(-1, 3)]), axis=0)
    alpha = np.clip((np.sqrt(((a - bg) ** 2).sum(axis=2)) - 12) / 58, 0, 1)
    filled = np.where((alpha > 0.5).sum(axis=1) > 0)[0]
    top = filled[np.where(np.diff(filled) > 20)[0][-1] + 1]
    bot = filled[-1]
    word = alpha[top:bot + 1]
    H = word.shape[0]
    xs = np.where((word > 0.5).sum(axis=0) > 0)[0]
    runs, s = [], xs[0]
    for i in range(1, len(xs)):
        if xs[i] - xs[i - 1] > 3:
            runs.append((s, xs[i - 1]))
            s = xs[i]
    runs.append((s, xs[-1]))
    scale = H / CAP
    pad = 12
    x_lo, x_hi = runs[0][0] - pad, runs[-1][1] + pad
    logo_m = np.pad(word, ((pad, pad), (0, 0)))[:, x_lo:x_hi + 1]
    ours = np.zeros_like(logo_m)
    for k, (x0, x1) in enumerate(runs[:len(names)]):
        g = GLYPHS.get(CMAP.get(ord(names[k])))
        if g is None:
            continue
        tile = raster(g.path, scale, logo_m.shape[1], logo_m.shape[0], x0 - x_lo, pad + H)
        ours = np.maximum(ours, tile)
        print(f'{names[k]}: logo {x1 - x0 + 1}px  fonte {g.width * scale:.1f}px')
    rgb = np.stack([ours, logo_m, logo_m], axis=-1) * 235 + 10
    img = Image.fromarray(rgb.astype(np.uint8))
    img = img.resize((img.width * zoom, img.height * zoom), Image.LANCZOS)
    img.save(os.path.join(out, 'logo_cmp.png'))


if __name__ == '__main__':
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    alphabet(out)
    if len(sys.argv) > 2:
        logo_compare(sys.argv[2], out)
    print('ok:', ', '.join(sorted(GLYPHS)))
