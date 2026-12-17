"""Mede as letras do nome NEX3D na logo grande (2000 px) e salva recortes ampliados.

uso: python -I measure.py <logo_com_nome.jpg> <pasta_saida>
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

a = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float32)
bg = np.median(np.concatenate([a[:80].reshape(-1, 3), a[-80:].reshape(-1, 3)]), axis=0)
d = np.sqrt(((a - bg) ** 2).sum(axis=2))
alpha = np.clip((d - 12) / 58, 0, 1)

rows = (alpha > 0.5).sum(axis=1)
filled = np.where(rows > 0)[0]
gaps = np.where(np.diff(filled) > 20)[0]
top = filled[gaps[-1] + 1]
bot = filled[-1]
word = alpha[top:bot + 1]
H = word.shape[0]
print(f'altura das letras (cap) = {H}px  (linhas {top}..{bot})')

cols = (word > 0.5).sum(axis=0)
xs = np.where(cols > 0)[0]
runs, start = [], xs[0]
for i in range(1, len(xs)):
    if xs[i] - xs[i - 1] > 3:
        runs.append((start, xs[i - 1]))
        start = xs[i]
runs.append((start, xs[-1]))
names = 'NEX3D'
print('letras (x0..x1, largura, largura/altura, espaço até a próxima):')
for k, (x0, x1) in enumerate(runs):
    gap = runs[k + 1][0] - x1 - 1 if k + 1 < len(runs) else 0
    nm = names[k] if k < len(names) else '?'
    print(f'  {nm}: {x0}..{x1}  w={x1 - x0 + 1}  w/H={(x1 - x0 + 1) / H:.3f}  gap={gap} ({gap / H:.3f}H)')


def hruns(row, x0, x1):
    seg = row[x0:x1 + 1] > 0.5
    out, s = [], None
    for i, v in enumerate(seg):
        if v and s is None:
            s = i
        if not v and s is not None:
            out.append((s + x0, i - 1 + x0))
            s = None
    if s is not None:
        out.append((s + x0, x1))
    return out


def vruns(col, y0=0, y1=None):
    y1 = len(col) - 1 if y1 is None else y1
    seg = col[y0:y1 + 1] > 0.5
    out, s = [], None
    for i, v in enumerate(seg):
        if v and s is None:
            s = i
        if not v and s is not None:
            out.append((s + y0, i - 1 + y0))
            s = None
    if s is not None:
        out.append((s + y0, y1))
    return out


print('\nperfis horizontais (largura dos traços por linha):')
for k, (x0, x1) in enumerate(runs[:5]):
    for frac in (0.12, 0.3, 0.5, 0.7, 0.88):
        y = int(H * frac)
        r = hruns(word[y], x0, x1)
        print(f'  {names[k]} y={frac:.2f}H: ' + ', '.join(f'[{s - x0}..{e - x0}] w={e - s + 1}' for s, e in r))
print('\nperfis verticais (espessura das barras por coluna):')
for k, (x0, x1) in enumerate(runs[:5]):
    w = x1 - x0 + 1
    for frac in (0.1, 0.3, 0.5, 0.7, 0.9):
        x = x0 + int(w * frac)
        r = vruns(word[:, x])
        print(f'  {names[k]} x={frac:.2f}W: ' + ', '.join(f'[{s}..{e}] h={e - s + 1}' for s, e in r))

print('\ncontorno direito do D e do 3 (x mais à direita por linha, relativo ao fim da letra):')
for k in (3, 4):
    x0, x1 = runs[k]
    prof = []
    for y in range(0, H, max(1, H // 20)):
        r = hruns(word[y], x0, x1)
        prof.append(f'{y}:{(r[-1][1] - x1) if r else "-"}')
    print(f'  {names[k]}: ' + ' '.join(prof))
print('\ncontorno esquerdo do 3 (x mais à esquerda por linha):')
x0, x1 = runs[3]
print('  3: ' + ' '.join(f'{y}:{(hruns(word[y], x0, x1)[0][0] - x0) if hruns(word[y], x0, x1) else "-"}' for y in range(0, H, max(1, H // 20))))

# recortes ampliados com grade de 10% da altura
pad = 8
scale = 3
for k, (x0, x1) in enumerate(runs[:5]):
    crop = word[:, max(0, x0 - pad):x1 + pad + 1]
    img = Image.fromarray((crop * 255).astype(np.uint8), 'L').convert('RGB')
    img = img.resize((img.width * scale, img.height * scale), Image.NEAREST)
    dr = ImageDraw.Draw(img)
    for i in range(1, 10):
        yy = int(H * i / 10) * scale
        dr.line([(0, yy), (img.width, yy)], fill=(255, 60, 60) if i == 5 else (90, 90, 160), width=1)
    img.save(os.path.join(OUT, f'letra_{k}_{names[k]}.png'))
print('\nrecortes salvos em', OUT)
