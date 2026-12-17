"""Confere a fonte gerada: OTS (o mesmo verificador do Chrome/Firefox), cobertura de caracteres,
kerning, métricas e um teste de desenho pelo FreeType.

uso: python -I tools/check.py
"""
import os
import sys

import ots
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OTF = os.path.join(ROOT, 'dist', 'NEX3DDisplay-Regular.otf')
WOFF2 = OTF[:-4] + '.woff2'

NEED = ('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
        'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ'
        ' .,:;!?-–—/()[]\'"‘’“”&@#%+−=*_$°×·•…ªº«»')

ok = True
for path in (OTF, WOFF2):
    r = ots.sanitize(path, os.devnull, capture_output=True)
    good = r.returncode == 0
    ok &= good
    print(f'OTS {os.path.basename(path)}: {"ok" if good else "FALHOU"} {r.stderr.decode(errors="replace").strip()}')

f = TTFont(OTF)
cm = f.getBestCmap()
missing = [c for c in NEED if ord(c) not in cm]
ok &= not missing
print('caracteres faltando:', ''.join(missing) or 'nenhum')
pairs = sum(len(ps.PairValueRecord) for lk in f['GPOS'].table.LookupList.Lookup
            for st in lk.SubTable if st.Format == 1 for ps in st.PairSet)
print('pares de kerning:', pairs)
print('tnum:', any(fr.FeatureTag == 'tnum' for fr in f['GSUB'].table.FeatureList.FeatureRecord))
print('linha: ascender', f['hhea'].ascent, 'descender', f['hhea'].descent,
      '| caixa total y', f['head'].yMin, '..', f['head'].yMax)

font = ImageFont.truetype(OTF, 120)
img = Image.new('L', (1400, 200), 0)
ImageDraw.Draw(img).text((20, 20), 'NEX3D ação R$ 49,90', font=font, fill=255)
out = os.path.join(ROOT, 'preview', 'teste_freetype.png')
img.save(out)
print('FreeType desenhou:', out)
sys.exit(0 if ok else 1)
