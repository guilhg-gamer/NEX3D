"""Folha de amostra da NEX3D Display (PNG), desenhada com o .otf gerado + o kerning da fonte.

uso: python -I tools/specimen.py
"""
import os
import sys

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import nexfont.marks  # noqa: E402,F401
from nexfont.kerning import kern_pairs  # noqa: E402

OTF = os.path.join(ROOT, 'dist', 'NEX3DDisplay-Regular.otf')
LOGO = os.path.join(ROOT, 'referencia', 'logo-com-nome.jpg')
OUT = os.path.join(ROOT, 'amostra', 'NEX3D-Display-amostra.png')
FONTS = r'C:\Windows\Fonts'

BG, WHITE, MUTED, FAINT = (5, 7, 13), (244, 246, 250), (140, 150, 172), (30, 37, 56)
BLUE, BLUE_DEEP = (0, 174, 255), (0, 102, 255)
W, M = 1600, 96
CW = W - 2 * M

CMAP = TTFont(OTF).getBestCmap()
KERN = kern_pairs()
_cache = {}


def nex(px):
    if px not in _cache:
        _cache[px] = ImageFont.truetype(OTF, px)
    return _cache[px]


def ui(px, bold=False):
    name = 'seguisb.ttf' if bold else 'segoeui.ttf'
    path = os.path.join(FONTS, name)
    return ImageFont.truetype(path if os.path.exists(path) else os.path.join(FONTS, 'arial.ttf'), px)


def measure(text, px):
    f, w, prev = nex(px), 0.0, None
    for ch in text:
        g = CMAP.get(ord(ch))
        if prev and g:
            w += KERN.get((prev, g), 0) * px / 1000
        w += f.getlength(ch)
        prev = g
    return w


def fit(text, px_max, width=CW):
    return min(px_max, int(width / (measure(text, 100) / 100)))


def draw_runs(d, x, base, runs, px):
    """runs: [(texto, cor), ...] na mesma linha; aplica o kerning da fonte entre os caracteres."""
    f, prev = nex(px), None
    for text, color in runs:
        for ch in text:
            g = CMAP.get(ord(ch))
            if prev and g:
                x += KERN.get((prev, g), 0) * px / 1000
            d.text((x, base), ch, font=f, fill=color, anchor='ls')
            x += f.getlength(ch)
            prev = g
    return x


def label(d, y, text, num):
    d.text((M, y), f'{num:02d}', font=ui(19, True), fill=BLUE)
    d.text((M + 38, y), text.upper(), font=ui(19, True), fill=MUTED)
    d.line([(M, y + 38), (W - M, y + 38)], fill=FAINT, width=1)
    return y + 74


def logo_word(cap_px):
    """Recorta o nome NEX3D da logo original (com transparência) na altura de maiúscula pedida."""
    a = np.asarray(Image.open(LOGO).convert('RGB')).astype(np.float32)
    bg = np.median(np.concatenate([a[:80].reshape(-1, 3), a[-80:].reshape(-1, 3)]), axis=0)
    alpha = np.clip((np.sqrt(((a - bg) ** 2).sum(axis=2)) - 12) / 58, 0, 1)
    filled = np.where((alpha > 0.5).sum(axis=1) > 0)[0]
    top = filled[np.where(np.diff(filled) > 20)[0][-1] + 1]
    bot = filled[-1]
    cols = np.where((alpha[top:bot + 1] > 0.5).sum(axis=0) > 0)[0]
    pad = 6
    y0, y1, x0, x1 = top - pad, bot + pad + 1, cols[0] - pad, cols[-1] + pad + 1
    al = alpha[y0:y1, x0:x1]
    col = np.clip(bg + (a[y0:y1, x0:x1] - bg) / np.maximum(al, 0.02)[..., None], 0, 255)
    rgba = np.dstack([col, al * 255]).astype(np.uint8)
    img = Image.fromarray(rgba, 'RGBA')
    k = cap_px / (bot - top + 1)
    return img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS), round(pad * k)


def main():
    img = Image.new('RGB', (W, 4200), BG)
    d = ImageDraw.Draw(img)
    for i in range(W):  # filete azul no topo
        t = i / W
        d.line([(i, 0), (i, 5)], fill=tuple(int(BLUE_DEEP[c] * (1 - t) + BLUE[c] * t) for c in range(3)))

    y = 70
    d.text((M, y), 'NEX3D DISPLAY', font=nex(24), fill=WHITE, anchor='ls')
    d.text((W - M, y), 'v1.0  ·  dez 2026', font=ui(20), fill=MUTED, anchor='rs')

    y += 300
    px = fit('NEX3D', 268)
    draw_runs(d, M - 54 * px / 1000, y, [('NEX', WHITE), ('3D', BLUE_DEEP)], px)
    y += 70
    d.text((M, y), 'Fonte própria da NEX3D, desenhada a partir das letras da logo.', font=ui(30), fill=MUTED)

    y += 110
    y = label(d, y, 'A logo e a fonte', 1)
    cap = 112
    word, pad = logo_word(cap)
    img.paste(word, (M - pad, y - pad), word)
    d.text((M + word.width + 40, y + cap / 2), 'logo original', font=ui(22), fill=MUTED, anchor='lm')
    y += cap + 70
    px = round(cap / 0.7)
    end = draw_runs(d, M - 54 * px / 1000, y + cap, [('NEX', WHITE), ('3D', BLUE_DEEP)], px)
    d.text((end + 40, y + cap / 2), 'digitado na fonte', font=ui(22), fill=MUTED, anchor='lm')
    y += cap + 120

    y = label(d, y, 'Alfabeto, números e acentos', 2)
    rows = [('ABCDEFGHIJKLM', WHITE, 108), ('NOPQRSTUVWXYZ', WHITE, 108), ('0123456789', BLUE, 108),
            ('ÁÀÂÃÄ ÉÈÊË ÍÌÎÏ ÓÒÔÕÖ ÚÙÛÜ ÇÑ', WHITE, 72),
            ('.,:;!?-–—/()[]\'"‘’“”«»', WHITE, 72), ('&@#%+−=×*$°·•…ªº', WHITE, 72)]
    for text, color, px in rows:
        px = fit(text, px)
        y += round(px * 0.98) + (40 if px > 80 else 34)
        draw_runs(d, M, y, [(text, color)], px)
    y += 110

    y = label(d, y, 'Na prática — frases do site', 3)
    lines = [
        ([('IDEIAS QUE GANHAM ', WHITE), ('FORMA.', BLUE)], 96),
        ([('OS MAIS PEDIDOS ', WHITE), ('DA NEX3D.', BLUE)], 66),
        ([('TEM UMA IDEIA? ', WHITE), ('A GENTE IMPRIME.', BLUE)], 66),
        ([('DA IDEIA À SUA MÃO EM 3 PASSOS.', WHITE)], 46),
        ([('O QUE VAMOS CRIAR HOJE?', WHITE)], 46),
    ]
    for runs, px in lines:
        px = fit(''.join(t for t, _ in runs), px)
        y += round(px * 0.98) + 44
        draw_runs(d, M, y, runs, px)

    y += 70
    card_h = 250
    d.rounded_rectangle([M, y, W - M, y + card_h], radius=28, fill=(10, 15, 28), outline=FAINT)
    d.text((M + 48, y + 46), 'PREÇO EM DESTAQUE', font=ui(19, True), fill=MUTED)
    draw_runs(d, M + 48, y + 196, [('R$ 49,90', WHITE)], 118)
    x2 = M + 48 + measure('R$ 49,90', 118) + 70
    draw_runs(d, x2, y + 196, [('R$ 1.249,00', BLUE)], fit('R$ 1.249,00', 64, W - M - 48 - x2))
    y += card_h + 120

    y = label(d, y, 'Tamanhos', 4)
    sample = 'IMPRESSÃO 3D EM SÃO LUÍS — MA'
    for px in (fit(sample, 64, CW - 110), 44, 32, 24, 18, 14, 12):
        y += round(px * 0.98) + 30
        d.text((M, y), f'{px} px', font=ui(18), fill=MUTED, anchor='ls')
        draw_runs(d, M + 110, y, [(sample, WHITE)], px)
    y += 110

    notes = ['Minúsculas viram maiúsculas sozinhas: é uma fonte de títulos, preços e chamadas.',
             'O texto corrido do site continua em Inter.',
             'Arquivos: NEX3DDisplay-Regular.otf (instalar no PC) e .woff2 (site, 5 KB).']
    d.line([(M, y), (W - M, y)], fill=FAINT, width=1)
    y += 34
    for n in notes:
        d.text((M, y), n, font=ui(22), fill=MUTED)
        y += 38
    y += 50

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    img.crop((0, 0, W, y)).save(OUT)
    print(OUT, (W, y))


if __name__ == '__main__':
    main()
