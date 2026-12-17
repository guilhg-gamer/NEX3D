"""Kerning da NEX3D Display: pares por classe, expandidos glifo a glifo (unidades de 1000/em)."""
from .geom import GLYPHS


def _acc(base):
    return [n for n in GLYPHS if n.startswith(base) and n != base and len(n) > 1 and n[1].islower()]


def classes():
    a = ['A'] + _acc('A')
    o = ['O'] + _acc('O')
    return {
        'A': a,
        'ROUND_L': o + ['Q', 'C', 'Ccedilla', 'G', 'zero'],   # lado esquerdo redondo
        'ROUND_R': o + ['Q', 'D', 'zero'],                     # lado direito redondo
        'T': ['T'], 'V': ['V'], 'W': ['W'], 'Y': ['Y'], 'L': ['L'], 'P': ['P'], 'F': ['F'], 'R': ['R'],
        'KX': ['K', 'X'],
        'QR': ['quoteright', 'quotedblright', 'quotesingle', 'quotedbl'],
        'QL': ['quoteleft', 'quotedblleft'],
        'DOTS': ['period', 'comma', 'ellipsis', 'quotesinglbase', 'quotedblbase'],
        'SEVEN': ['seven'],
    }


PAIRS = [
    ('A', 'T', -90), ('A', 'V', -100), ('A', 'W', -80), ('A', 'Y', -100),
    ('A', 'QR', -100), ('A', 'QL', -60), ('A', 'ROUND_L', -30),
    ('T', 'A', -90), ('V', 'A', -100), ('W', 'A', -80), ('Y', 'A', -100),
    ('QL', 'A', -100), ('QR', 'A', -100),
    ('T', 'ROUND_L', -40), ('V', 'ROUND_L', -40), ('W', 'ROUND_L', -30), ('Y', 'ROUND_L', -50),
    ('KX', 'ROUND_L', -45),
    ('ROUND_R', 'T', -40), ('ROUND_R', 'V', -40), ('ROUND_R', 'W', -30), ('ROUND_R', 'Y', -50),
    ('ROUND_R', 'A', -40), ('ROUND_R', 'KX', -40),
    ('L', 'T', -130), ('L', 'V', -120), ('L', 'W', -100), ('L', 'Y', -130), ('L', 'QR', -150),
    ('P', 'A', -80), ('P', 'DOTS', -150), ('F', 'A', -60), ('F', 'DOTS', -110),
    ('T', 'DOTS', -130), ('V', 'DOTS', -110), ('W', 'DOTS', -90), ('Y', 'DOTS', -130),
    ('DOTS', 'T', -100), ('DOTS', 'V', -100), ('DOTS', 'W', -80), ('DOTS', 'Y', -110),
    ('DOTS', 'QR', -120),
    ('R', 'T', -30), ('R', 'V', -30), ('R', 'W', -20), ('R', 'Y', -40),
    ('SEVEN', 'DOTS', -100),
]


def kern_pairs():
    """{(esquerda, direita): valor}; o primeiro par definido vale."""
    cls = classes()
    out = {}
    for left, right, value in PAIRS:
        for l in cls[left]:
            for r in cls[right]:
                if l in GLYPHS and r in GLYPHS:
                    out.setdefault((l, r), value)
    return out


def feature_code(tabular):
    """Código .fea: kern + tnum (tabular = {'zero': 'zero.tf', ...})."""
    lines = ['languagesystem DFLT dflt;', 'languagesystem latn dflt;', '', 'feature kern {']
    lines += [f'  pos {l} {r} {v};' for (l, r), v in kern_pairs().items()]
    lines += ['} kern;', '', 'feature tnum {']
    lines += [f'  sub {a} by {b};' for a, b in tabular.items()]
    lines += ['} tnum;', '']
    return '\n'.join(lines)
