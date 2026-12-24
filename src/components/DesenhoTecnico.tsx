import { useEffect, useRef } from 'react';
import tracos from '../data/tracos.json';
import { loadGsap, watchInView } from '../utils/motion';

/**
 * Folha de desenho técnico que se desenha sozinha: começa de perto, no rosto, afasta,
 * mede, separa as peças nas juntas de verdade e fecha com o detalhe e a caixa de medidas.
 * As linhas foram traçadas das fotos dos produtos; as medidas vêm de data/products.ts.
 *
 * Estilo e movimento inspirados em dimensional-drawing (MIT, © 2026 Enes Ozturk).
 */
export type Bichinho = keyof typeof tracos;

/** onde fica cada coisa, em unidades do recorte (400 × 720) */
const FICHA: Record<Bichinho, { corpo: [number, number]; junta: [number, number]; zoom: number; rosto: [number, number]; nomes: Record<number, string> }> = {
  guaxinim: { corpo: [38, 578], junta: [198, 276], zoom: 1, rosto: [205, 125], nomes: { 0: 'cabeça', 1: 'corpo', 4: 'rabo', 9: 'argola' } },
  gatinho: { corpo: [35, 578], junta: [198, 276], zoom: 1, rosto: [205, 125], nomes: { 0: 'cabeça', 1: 'corpo', 4: 'rabo', 9: 'argola' } },
  cachorrinho: { corpo: [272, 650], junta: [200, 505], zoom: 0.56, rosto: [200, 350], nomes: { 0: 'argola', 1: 'cabeça', 2: 'corpo', 3: 'rabo' } },
  foca: { corpo: [86, 478], junta: [198, 262], zoom: 0.5, rosto: [198, 160], nomes: { 0: 'cabeça', 1: 'corpo', 2: 'nadadeira', 3: 'argola' } },
};

interface Folha {
  w: number;
  h: number;
  letra: number;
  frente: { x: number; y: number; s: number; cota: number };
  solta: { x: number; topo: number; base: number; s: number };
  lente: { x: number; y: number; r: number; s: number };
  caixa: { x: number; y: number; h: number };
}
const DEITADA: Folha = {
  w: 1600,
  h: 820,
  letra: 19,
  frente: { x: 96, y: 62, s: 1, cota: 110 },
  solta: { x: 730, topo: 74, base: 762, s: 0.8 },
  lente: { x: 1135, y: 232, r: 148, s: 2.5 },
  caixa: { x: 1135, y: 738, h: 250 },
};
const EM_PE: Folha = {
  w: 780,
  h: 1190,
  letra: 27,
  frente: { x: 24, y: 88, s: 0.92, cota: 74 },
  solta: { x: 490, topo: 76, base: 750, s: 0.71 },
  lente: { x: 200, y: 950, r: 142, s: 2.3 },
  caixa: { x: 555, y: 1112, h: 240 },
};

const SETA = 11;

/** cota: linha com setas nas pontas, linhas de chamada e o número */
function Cota({ a, b, em, de, texto, letra }: { a: number; b: number; em: number; de: number; texto: string; letra: number }) {
  const meio = (a + b) / 2;
  return (
    <g className="dt-cota">
      <path className="dt-fina dt-traco" pathLength={1} d={`M${de} ${a}H${em - 9}M${de} ${b}H${em - 9}`} />
      <path className="dt-fina dt-traco" pathLength={1} d={`M${em} ${meio}V${a}M${em} ${meio}V${b}`} />
      <path className="dt-seta dt-some" d={`M${em} ${a}l-4 ${SETA}h8zM${em} ${b}l-4 ${-SETA}h8z`} />
      <text className="dt-some" transform={`translate(${em - 12} ${meio}) rotate(-90)`} textAnchor="middle" fontSize={letra}>
        {texto}
      </text>
    </g>
  );
}

function CotaDeitada({ a, b, em, de, texto, letra }: { a: number; b: number; em: number; de: number; texto: string; letra: number }) {
  const meio = (a + b) / 2;
  return (
    <g className="dt-cota">
      <path className="dt-fina dt-traco" pathLength={1} d={`M${a} ${de}V${em - 9}M${b} ${de}V${em - 9}`} />
      <path className="dt-fina dt-traco" pathLength={1} d={`M${meio} ${em}H${a}M${meio} ${em}H${b}`} />
      <path className="dt-seta dt-some" d={`M${a} ${em}l${SETA} -4v8zM${b} ${em}l${-SETA} -4v8z`} />
      <text className="dt-some" x={meio} y={em - 11} textAnchor="middle" fontSize={letra}>
        {texto}
      </text>
    </g>
  );
}

/** caixa com a largura, a profundidade e a altura do produto, em perspectiva de desenho técnico */
function Caixa({ x, y, h, medidas: [L, P, A], letra }: { x: number; y: number; h: number; medidas: number[]; letra: number }) {
  // peças baixinhas crescem até um tamanho legível; a proporção entre os lados é a real
  const k = Math.min(h / A, 175 / (L + P * 0.62));
  const l = L * k;
  const a = A * k;
  const px = P * k * 0.62;
  const py = P * k * 0.4;
  const x0 = x - (l + px) / 2;
  const base = y - 34;
  const v = letra * 1.15;
  return (
    <g>
      <path className="dt-oculta dt-some" d={`M${x0} ${base}l${px} ${-py}h${l}M${x0 + px} ${base - py}v${-a}`} />
      <path className="dt-media dt-traco" pathLength={1} d={`M${x0} ${base}h${l}v${-a}h${-l}z`} />
      <path className="dt-media dt-traco" pathLength={1} d={`M${x0} ${base - a}l${px} ${-py}h${l}l${-px} ${py}M${x0 + l + px} ${base - a - py}v${a}l${-px} ${py}`} />
      <text className="dt-some" x={x0 + l / 2} y={base + v} textAnchor="middle" fontSize={letra}>{L}</text>
      <text className="dt-some" x={x0 + l + px / 2 + 12} y={base - py / 2 + v * 0.8} fontSize={letra}>{P}</text>
      <text className="dt-some" x={x0 - 12} y={base - a / 2} textAnchor="end" fontSize={letra}>{A}</text>
    </g>
  );
}

interface Props {
  bicho: Bichinho;
  /** largura × profundidade × altura, em mm */
  medidas: number[];
  emPe: boolean;
  /** chamado quando a folha termina de se desenhar */
  onPronta: () => void;
}

export default function DesenhoTecnico({ bicho, medidas, emPe, onPronta }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const F = emPe ? EM_PE : DEITADA;
  const { p: pecas, b: limite } = tracos[bicho];
  const { corpo, junta, zoom, rosto, nomes } = FICHA[bicho];
  const { frente, solta } = F;
  const lente = { ...F.lente, s: F.lente.s * zoom };

  // vista frontal
  const fx = (v: number) => frente.x + v * frente.s;
  const fy = (v: number) => frente.y + v * frente.s;
  const lados = pecas.filter((q) => q.b[3] > corpo[0] + 4 && q.b[1] < corpo[1] - 4);
  const esq = Math.min(...lados.map((q) => q.b[0]));
  const dir = Math.max(...lados.map((q) => q.b[2]));

  // peças separadas: a folga ocupa o que sobra de altura, sem exagerar
  const alto = (limite[3] - limite[1]) * solta.s;
  const folga = Math.min(74, (solta.base - solta.topo - alto) / (pecas.length - 1));
  const inicio = (solta.topo + solta.base - alto - folga * (pecas.length - 1)) / 2 - limite[1] * solta.s;
  const meio = (limite[0] + limite[2]) / 2;
  const posicao = (i: number) => ({ x: solta.x - meio * solta.s, y: inicio + folga * i });

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const cam = svg.querySelector<SVGGElement>('.dt-camera')!;
    let vivo = true;
    let visivel = false;
    let tl: { play: () => void; pause: () => void; kill: () => void } | null = null;
    let quieto = 0;

    loadGsap().then((gsap) => {
      if (!vivo) return;
      svg.dataset.pronta = '';
      if (!gsap) return onPronta();
      const q = (s: string) => svg.querySelectorAll(s);
      const olho = { x: fx(rosto[0]), y: fy(rosto[1]), z: Math.log(emPe ? 2 : 2.5) };
      const mira = () => {
        const z = Math.exp(olho.z);
        cam.setAttribute('transform', `translate(${F.w / 2 - olho.x * z} ${F.h * (emPe ? 0.32 : 0.5) - olho.y * z}) scale(${z})`);
      };
      const risca = (alvo: string, duration: number, em: number, stagger = 0) =>
        t.fromTo(q(alvo), { strokeDashoffset: 1.02 }, { strokeDashoffset: 0, duration, stagger, ease: 'power1.inOut' }, em);
      const surge = (alvo: string, em: number, stagger = 0) => t.fromTo(q(alvo), { opacity: 0 }, { opacity: 1, duration: 0.35, stagger, ease: 'none' }, em);

      const t = gsap.timeline({ paused: true, onComplete: onPronta });
      mira();
      risca('.dt-frente .dt-forte', 0.95, 0, 0.09);
      risca('.dt-frente .dt-leve', 0.9, 0.3, 0.09);
      t.to(olho, { x: F.w / 2, y: F.h * (emPe ? 0.32 : 0.5), z: 0, duration: 1.5, ease: 'power3.inOut', onUpdate: mira }, 1.15);
      risca('.dt-medida .dt-traco', 0.6, 2.2, 0.1);
      surge('.dt-medida .dt-some', 2.6, 0.06);
      // a peça sai da vista frontal, atravessa a folha e se abre nas juntas
      surge('.dt-solta', 2.35);
      const pecasSoltas = q('.dt-peca');
      const voo = { ida: 0, abre: 0 };
      const poe = () => {
        const { ida, abre } = voo;
        const s = frente.s + (solta.s - frente.s) * ida;
        pecasSoltas.forEach((el, i) => {
          const fechada = inicio + (folga * (pecas.length - 1)) / 2;
          const y = fechada + (posicao(i).y - fechada) * abre;
          el.setAttribute('transform', `translate(${frente.x + (posicao(i).x - frente.x) * ida} ${frente.y + (y - frente.y) * ida}) scale(${s})`);
        });
      };
      poe();
      t.to(voo, { ida: 1, duration: 0.95, ease: 'power3.inOut', onUpdate: poe }, 2.4);
      t.to(voo, { abre: 1, duration: 1, ease: 'back.out(1.25)', onUpdate: poe }, 3.2);
      surge('.dt-eixo', 3.5);
      risca('.dt-nome .dt-traco', 0.4, 3.8, 0.08);
      surge('.dt-nome text', 4, 0.08);
      risca('.dt-lente > .dt-traco', 0.7, 3.4);
      t.fromTo(q('.dt-lente-dentro'), { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'none' }, 3.8);
      surge('.dt-lente .dt-some', 4);
      risca('.dt-caixa .dt-traco', 0.8, 4, 0.15);
      surge('.dt-caixa .dt-some', 4.6, 0.08);
      tl = t;
      if (visivel) t.play();
    });

    const parar = watchInView(
      svg,
      (v) => {
        visivel = v;
        if (v) tl?.play();
        else tl?.pause();
      },
      0.3
    );
    // celular: o desenho espera o dedo parar de rolar
    const onScroll = () => {
      tl?.pause();
      window.clearTimeout(quieto);
      quieto = window.setTimeout(() => visivel && tl?.play(), 140);
    };
    const toque = window.matchMedia('(pointer: coarse)').matches;
    if (toque) window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      vivo = false;
      tl?.kill();
      parar();
      window.clearTimeout(quieto);
      window.removeEventListener('scroll', onScroll);
    };
    // a folha é montada de novo (key) a cada bichinho ou formato
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [jx, jy] = [fx(junta[0]), fy(junta[1])];
  const rLente = (lente.r / lente.s) * frente.s;

  return (
    <svg ref={ref} className="dt-folha" viewBox={`0 0 ${F.w} ${F.h}`} role="img" aria-label={`Desenho técnico do chaveiro: ${medidas.join(' por ')} milímetros`}>
      <defs>
        <clipPath id="dt-corte">
          <circle cx={lente.x} cy={lente.y} r={lente.r} />
        </clipPath>
      </defs>
      <g className="dt-camera">
        <g className="dt-frente" id="dt-figura" transform={`translate(${frente.x} ${frente.y}) scale(${frente.s})`}>
          {pecas.map((q, i) => (
            <g key={i}>
              <path className="dt-forte" pathLength={1} d={q.f} />
              {q.d && <path className="dt-leve" pathLength={1} d={q.d} />}
            </g>
          ))}
        </g>

        <g className="dt-medida">
          <Cota a={fy(corpo[0])} b={fy(corpo[1])} em={frente.cota} de={fx(esq) - 6} texto={`${medidas[2]} mm`} letra={F.letra} />
          <CotaDeitada a={fx(esq)} b={fx(dir)} em={frente.y - 10} de={fy(corpo[0]) - 6} texto={`${medidas[0]} mm`} letra={F.letra} />
        </g>

        <path className="dt-eixo" d={`M${solta.x} ${solta.topo - 24}V${solta.base + 24}`} />
        <g className="dt-solta">
          {pecas.map((q, i) => (
            <g key={i} className="dt-peca" transform={`translate(${posicao(i).x} ${posicao(i).y}) scale(${solta.s})`}>
              <path className="dt-forte dt-cheia" d={q.f} />
              {q.d && <path className="dt-leve" d={q.d} />}
            </g>
          ))}
        </g>
        {Object.entries(nomes).map(([i, nome]) => {
          const q = pecas[Number(i)];
          const o = posicao(Number(i));
          const y = o.y + ((q.b[1] + q.b[3]) / 2) * solta.s;
          const x = o.x + q.b[2] * solta.s + 8;
          const fim = solta.x + 150 * solta.s;
          return (
            <g key={nome} className="dt-nome">
              <path className="dt-fina dt-traco" pathLength={1} d={`M${x} ${y}H${Math.max(fim, x + 16)}`} />
              <text x={Math.max(fim, x + 16) + 8} y={y + F.letra * 0.33} fontSize={F.letra}>
                {nome}
              </text>
            </g>
          );
        })}

        <g className="dt-lente">
          <circle className="dt-oculta dt-some" cx={jx} cy={jy} r={rLente} />
          <g className="dt-lente-dentro" clipPath="url(#dt-corte)">
            <circle className="dt-fundo" cx={lente.x} cy={lente.y} r={lente.r} />
            <g transform={`translate(${lente.x - junta[0] * lente.s} ${lente.y - junta[1] * lente.s}) scale(${lente.s})`}>
              {pecas.map((q, i) => (
                <g key={i}>
                  <path className="dt-forte" d={q.f} />
                  {q.d && <path className="dt-leve" d={q.d} />}
                </g>
              ))}
            </g>
          </g>
          <circle className="dt-media dt-traco" pathLength={1} cx={lente.x} cy={lente.y} r={lente.r} />
          <text className="dt-some" x={lente.x} y={lente.y + lente.r + F.letra * 1.5} textAnchor="middle" fontSize={F.letra}>
            a junta, de perto
          </text>
        </g>

        <g className="dt-caixa">
          <Caixa {...F.caixa} medidas={medidas} letra={F.letra} />
        </g>
      </g>
    </svg>
  );
}
