/* ==========================================================================
   NEX3D — "Forma em Camadas"
   Escultura de luz procedural que se imprime camada por camada na abertura
   e depois segue se transformando: Vórtice → Onda → Cristal → Semente.
   Não é um produto: é a ideia ganhando forma.

   Regras de desempenho (celular primeiro):
   - Canvas 2D puro; geometria em tabelas pré-calculadas (Float32Array) e
     nenhum objeto criado por quadro.
   - Densidade de pixels limitada (1,35–2) e teto de pixels por perfil.
   - 30 fps no celular depois da impressão; 60 fps no PC, durante a
     impressão e enquanto a pessoa gira a escultura com o dedo.
   - Para sozinha fora da tela e com a aba oculta.
   - prefers-reduced-motion: um quadro estático, sem laço.
   - Se o aparelho não der conta (quadro médio lento), cai de perfil sozinha.
   ========================================================================== */

type TierName = 'desktop' | 'mobile' | 'low';

interface Tier {
  layers: number;
  points: number;
  dprCap: number;
  maxPixels: number;
  idleFps: number;
  motes: number;
  sparks: number;
}

const TIERS: Record<TierName, Tier> = {
  desktop: { layers: 54, points: 96, dprCap: 2, maxPixels: 2_400_000, idleFps: 60, motes: 30, sparks: 64 },
  mobile: { layers: 44, points: 64, dprCap: 1.75, maxPixels: 900_000, idleFps: 30, motes: 18, sparks: 40 },
  low: { layers: 34, points: 48, dprCap: 1.35, maxPixels: 560_000, idleFps: 30, motes: 10, sparks: 24 },
};

interface FormDef {
  name: string;
  /** quantidade de gomos da seção */
  lobes: number;
  /** profundidade dos gomos */
  amp: number;
  /** torção total da base ao topo (rad) */
  twist: number;
  /** quanto o eixo da peça dança para os lados (chama/onda) */
  sway: number;
  /** raio nas alturas u = 0, .25, .5, .75 e 1 */
  profile: readonly [number, number, number, number, number];
}

/* Formas abstratas de propósito: nada de vaso ou luminária — chama torcida,
   fita em espiral, cristal, coluna de ondas e semente. A primeira (base
   larga) é a que o bico imprime na abertura. */
const FORMS: readonly FormDef[] = [
  { name: 'VÓRTICE', lobes: 3, amp: 0.2, twist: 3.4, sway: 0.16, profile: [0.72, 0.62, 0.48, 0.3, 0.12] },
  { name: 'ESPIRAL', lobes: 2, amp: 0.42, twist: 3.1, sway: 0.05, profile: [0.5, 0.58, 0.62, 0.58, 0.5] },
  { name: 'CRISTAL', lobes: 4, amp: 0.2, twist: 0.9, sway: 0, profile: [0.1, 0.5, 0.82, 0.5, 0.1] },
  { name: 'ONDA', lobes: 6, amp: 0.08, twist: 1.3, sway: 0.18, profile: [0.62, 0.38, 0.62, 0.38, 0.6] },
  { name: 'SEMENTE', lobes: 5, amp: 0.07, twist: 4.2, sway: 0, profile: [0.12, 0.66, 0.8, 0.66, 0.12] },
];

/** Paleta da marca subindo pela peça: violeta → azul NEX → ciano → gelo → branco */
const COLOR_STOPS: readonly (readonly [number, number, number, number])[] = [
  [0, 86, 76, 255],
  [0.3, 0, 102, 255],
  [0.62, 0, 174, 255],
  [0.86, 143, 216, 255],
  [1, 236, 248, 255],
];

const HALF_H = 0.85; // meia altura da peça (unidades do mundo)
const PLATE_Y = -1.0; // altura da mesa de impressão
const CAM = 4.4; // distância da câmera
const PITCH = 0.42; // câmera olhando de cima (~24°)
const COS_E = Math.cos(PITCH);
const SIN_E = Math.sin(PITCH);
const INTRO_DELAY = 0.3; // respiro antes do bico começar
const HOLD = 4.6; // tempo parado em cada forma
const MORPH = 2.6; // tempo de transformação entre formas
const WAVE_PERIOD = 6.4; // onda de luz subindo pelas camadas
const BASE_SPIN = 0.17; // giro automático (rad/s)
const TAU = Math.PI * 2;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeInOut = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
const easeSine = (v: number) => 0.5 - 0.5 * Math.cos(Math.PI * v);

/** Catmull-Rom nos 5 pontos de controle do perfil */
function profileAt(p: readonly number[], u: number): number {
  const x = clamp01(u) * 4;
  const s = Math.min(3, Math.floor(x));
  const f = x - s;
  const p0 = p[Math.max(0, s - 1)];
  const p1 = p[s];
  const p2 = p[s + 1];
  const p3 = p[Math.min(4, s + 2)];
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * f +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f +
      (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f)
  );
}

function colorAt(u: number): string {
  let k = 0;
  while (k < COLOR_STOPS.length - 2 && u > COLOR_STOPS[k + 1][0]) k++;
  const a = COLOR_STOPS[k];
  const b = COLOR_STOPS[k + 1];
  const f = clamp01((u - a[0]) / (b[0] - a[0]));
  const r = Math.round(a[1] + (b[1] - a[1]) * f);
  const g = Math.round(a[2] + (b[2] - a[2]) * f);
  const bl = Math.round(a[3] + (b[3] - a[3]) * f);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Ponto de luz macio reaproveitado pelo bico, faíscas e poeira de luz */
function makeGlowSprite(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const h = size / 2;
    const grad = g.createRadialGradient(h, h, 0, h, h, h);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.16, 'rgba(205, 240, 255, 0.9)');
    grad.addColorStop(0.42, 'rgba(0, 174, 255, 0.3)');
    grad.addColorStop(1, 'rgba(0, 102, 255, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

export interface HeroArtController {
  destroy(): void;
}

export function mountHeroArt(canvas: HTMLCanvasElement): HeroArtController {
  const ctxOrNull = canvas.getContext('2d');
  const bg = document.createElement('canvas');
  const bgOrNull = bg.getContext('2d');
  if (!ctxOrNull || !bgOrNull) return { destroy() {} };
  const g: CanvasRenderingContext2D = ctxOrNull;
  const bgc: CanvasRenderingContext2D = bgOrNull;

  const staticMode = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const desktopLayout = window.matchMedia('(min-width: 1024px)');
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const weak =
    (nav.hardwareConcurrency || 8) <= 2 || (nav.deviceMemory || 8) <= 2 || nav.connection?.saveData === true;
  let tierName: TierName = finePointer && window.innerWidth >= 1024 ? 'desktop' : weak ? 'low' : 'mobile';
  let tier = TIERS[tierName];
  const introDur = tierName === 'desktop' ? 3.4 : 3.0;
  const sprite = makeGlowSprite(64);
  const formCaption = FORMS.map((f, i) => `FORMA 0${i + 1}/0${FORMS.length}  ·  ${f.name}`);

  /* ---------------- geometria (refeita só quando muda o perfil) ---------------- */
  let L = 0;
  let M = 0;
  let cosT = new Float32Array(0);
  let sinT = new Float32Array(0);
  let layerU = new Float32Array(0);
  let layerY = new Float32Array(0);
  let layerEnv = new Float32Array(0);
  let layerColor: string[] = [];
  let formR: Float32Array[] = [];
  let formC: Float32Array[] = [];
  let sx = new Float32Array(0);
  let sy = new Float32Array(0);
  let front = new Uint8Array(0);
  let printedAt = new Float32Array(0);
  let printCaption: string[] = [];
  let moteA = new Float32Array(0);
  let moteR = new Float32Array(0);
  let moteY = new Float32Array(0);
  let moteV = new Float32Array(0);
  let moteP = new Float32Array(0);
  let spX = new Float32Array(0);
  let spY = new Float32Array(0);
  let spVX = new Float32Array(0);
  let spVY = new Float32Array(0);
  let spLife = new Float32Array(0);
  let spMax = new Float32Array(0);
  let spCursor = 0;

  function buildGeometry() {
    L = tier.layers;
    M = tier.points;
    cosT = new Float32Array(M);
    sinT = new Float32Array(M);
    for (let j = 0; j < M; j++) {
      const a = (j / M) * TAU;
      cosT[j] = Math.cos(a);
      sinT[j] = Math.sin(a);
    }
    layerU = new Float32Array(L);
    layerY = new Float32Array(L);
    layerEnv = new Float32Array(L);
    layerColor = [];
    for (let i = 0; i < L; i++) {
      const u = i / (L - 1);
      layerU[i] = u;
      layerY[i] = -HALF_H + u * 2 * HALF_H;
      // base presa na mesa; o meio e a ponta é que dançam
      layerEnv[i] = Math.sin(Math.PI * 0.85 * u);
      layerColor.push(colorAt(u));
    }
    formR = FORMS.map((f) => {
      const r = new Float32Array(L);
      for (let i = 0; i < L; i++) r[i] = profileAt(f.profile, layerU[i]);
      return r;
    });
    formC = FORMS.map((f) => {
      const c = new Float32Array(M);
      for (let j = 0; j < M; j++) c[j] = Math.cos(f.lobes * (j / M) * TAU);
      return c;
    });
    sx = new Float32Array(L * M);
    sy = new Float32Array(L * M);
    front = new Uint8Array(L * M);
    printedAt = new Float32Array(L).fill(-10);
    printCaption = [];
    for (let i = 0; i < L; i++) {
      printCaption.push(`IMPRIMINDO  ·  CAMADA ${String(i + 1).padStart(2, '0')}/${L}`);
    }

    const n = tier.motes;
    moteA = new Float32Array(n);
    moteR = new Float32Array(n);
    moteY = new Float32Array(n);
    moteV = new Float32Array(n);
    moteP = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      moteA[k] = Math.random() * TAU;
      moteR[k] = 0.95 + Math.random() * 0.75;
      moteY[k] = -1.05 + Math.random() * 2.2;
      moteV[k] = 0.025 + Math.random() * 0.06;
      moteP[k] = Math.random() * TAU;
    }

    const s = tier.sparks;
    spX = new Float32Array(s);
    spY = new Float32Array(s);
    spVX = new Float32Array(s);
    spVY = new Float32Array(s);
    spLife = new Float32Array(s);
    spMax = new Float32Array(s).fill(1);
    spCursor = 0;
  }

  /* ---------------- tamanho e composição ---------------- */
  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let W = 0;
  let H = 0;
  let cx = 0;
  let cy = 0;
  let S = 1;
  let wide = false;
  let capX = 0;
  let capY = 0;

  function layoutScene() {
    wide = desktopLayout.matches;
    // PC: o header flutua por cima do topo do painel; celular: o canvas já
    // começa abaixo do header e o texto sobe por cima do fim da área.
    const top = wide ? Math.max(100, cssH * 0.12) : 8;
    const bottom = wide ? cssH * 0.06 : cssH * 0.12;
    const fitH = (cssH - top - bottom) / 1.95;
    const fitW = (cssW * (wide ? 0.5 : 0.6)) / 1.6;
    const s = Math.min(fitH, fitW);
    S = s * dpr;
    cx = W * (wide ? 0.62 : 0.5);
    // conjunto peça + mesa vai de cy − 0,95s a cy + 1,37s: centraliza na faixa
    // livre quando sobra altura, sem nunca subir para baixo do header
    const bandMid = (top + (cssH - bottom)) / 2;
    cy = Math.max(top + 0.97 * s, bandMid - 0.21 * s) * dpr;
    capX = W - 28 * dpr;
    capY = (top + 4) * dpr;
  }

  function plateGeometry() {
    // centro da mesa (0, PLATE_Y, 0) projetado
    const k = (S * CAM) / (CAM - PLATE_Y * SIN_E);
    return { py: cy - PLATE_Y * COS_E * k, k };
  }

  function paintBackground() {
    bgc.setTransform(1, 0, 0, 1, 0, 0);
    bgc.globalCompositeOperation = 'source-over';
    bgc.globalAlpha = 1;
    bgc.clearRect(0, 0, W, H);
    if (!W || !H) return;

    // halo azul atrás da peça
    const halo = bgc.createRadialGradient(cx, cy, 0, cx, cy, S * 1.45);
    halo.addColorStop(0, 'rgba(0, 102, 255, 0.2)');
    halo.addColorStop(0.5, 'rgba(0, 90, 255, 0.07)');
    halo.addColorStop(1, 'rgba(0, 60, 255, 0)');
    bgc.fillStyle = halo;
    bgc.fillRect(0, 0, W, H);

    const { py, k } = plateGeometry();

    // poça de luz na mesa
    bgc.save();
    bgc.translate(cx, py);
    bgc.scale(1, SIN_E);
    const pool = bgc.createRadialGradient(0, 0, 0, 0, 0, 1.25 * k);
    pool.addColorStop(0, 'rgba(0, 174, 255, 0.26)');
    pool.addColorStop(0.45, 'rgba(0, 120, 255, 0.08)');
    pool.addColorStop(1, 'rgba(0, 90, 255, 0)');
    bgc.fillStyle = pool;
    bgc.beginPath();
    bgc.arc(0, 0, 1.25 * k, 0, TAU);
    bgc.fill();
    bgc.restore();

    // mesa de impressão: anéis concêntricos + marcações
    bgc.lineWidth = Math.max(1, dpr);
    const rings: readonly (readonly [number, number])[] = [
      [0.95, 0.3],
      [1.2, 0.17],
      [1.45, 0.1],
    ];
    for (const [r, a] of rings) {
      bgc.strokeStyle = `rgba(120, 200, 255, ${a})`;
      bgc.beginPath();
      bgc.ellipse(cx, py, r * k, r * SIN_E * k, 0, 0, TAU);
      bgc.stroke();
    }
    bgc.strokeStyle = 'rgba(120, 200, 255, 0.14)';
    bgc.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      const r0 = i % 4 === 0 ? 1.36 : 1.4;
      const ca = Math.cos(a);
      const sa = Math.sin(a) * SIN_E;
      bgc.moveTo(cx + ca * r0 * k, py + sa * r0 * k);
      bgc.lineTo(cx + ca * 1.45 * k, py + sa * 1.45 * k);
    }
    bgc.stroke();

    // PC: o lado esquerdo some suavemente por baixo do texto
    if (wide) {
      bgc.globalCompositeOperation = 'destination-in';
      const fade = bgc.createLinearGradient(0, 0, W * 0.34, 0);
      fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
      fade.addColorStop(1, 'rgba(0, 0, 0, 1)');
      bgc.fillStyle = fade;
      bgc.fillRect(0, 0, W, H);
      bgc.globalCompositeOperation = 'source-over';
    }
  }

  function setupContext() {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.font = `600 ${11 * dpr}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
  }

  function resize(w: number, h: number) {
    cssW = w;
    cssH = h;
    if (w < 4 || h < 4) {
      W = 0;
      H = 0;
      return;
    }
    let d = Math.min(window.devicePixelRatio || 1, tier.dprCap);
    if (w * h * d * d > tier.maxPixels) d = Math.max(1, Math.sqrt(tier.maxPixels / (w * h)));
    dpr = d;
    W = Math.round(w * d);
    H = Math.round(h * d);
    canvas.width = W;
    canvas.height = H;
    bg.width = W;
    bg.height = H;
    layoutScene();
    paintBackground();
    setupContext();
  }

  /* ---------------- estado da animação ---------------- */
  let t = staticMode ? INTRO_DELAY + introDur + 0.5 : 0;
  let rot = staticMode ? 0.55 : 0.35;
  let spinBoost = 0;
  let yaw = 0;
  let yawT = 0;
  let dragging = false;
  let dragId = -1;
  let lastPX = 0;
  let lastPT = 0;
  let lastFull = 0;
  let fa = 0;
  let fb = 0;
  let fs = 0;
  let nozzleOn = false;
  let nozzleX = 0;
  let nozzleY = 0;
  let spawnAcc = 0;

  function computeForm() {
    const post = t - INTRO_DELAY - introDur;
    if (staticMode || post <= 0) {
      fa = 0;
      fb = 0;
      fs = 0;
      return;
    }
    const cyc = HOLD + MORPH;
    const n = Math.floor(post / cyc);
    const local = post - n * cyc;
    fa = n % FORMS.length;
    fb = (fa + 1) % FORMS.length;
    fs = local < HOLD ? 0 : easeInOut((local - HOLD) / MORPH);
  }

  function spawnSpark(x: number, y: number) {
    const k = spCursor;
    spCursor = (spCursor + 1) % spX.length;
    spX[k] = x;
    spY[k] = y;
    spVX[k] = (Math.random() - 0.5) * 90 * dpr;
    spVY[k] = -(30 + Math.random() * 90) * dpr;
    const life = 0.35 + Math.random() * 0.45;
    spLife[k] = life;
    spMax[k] = life;
  }

  function step(dt: number) {
    t += dt;
    if (!dragging) {
      spinBoost *= Math.exp(-dt * 2.4);
      rot += (BASE_SPIN + spinBoost) * dt;
    }
    yaw += (yawT - yaw) * Math.min(1, dt * 2.5);

    for (let k = 0; k < moteY.length; k++) {
      moteY[k] += moteV[k] * dt;
      if (moteY[k] > 1.15) {
        moteY[k] = -1.05;
        moteA[k] = Math.random() * TAU;
      }
    }

    if (nozzleOn && spX.length) {
      spawnAcc += dt * 70;
      while (spawnAcc >= 1) {
        spawnAcc -= 1;
        spawnSpark(nozzleX, nozzleY);
      }
    }
    const grav = 260 * dpr * dt;
    for (let k = 0; k < spX.length; k++) {
      if (spLife[k] <= 0) continue;
      spLife[k] -= dt;
      spVY[k] += grav;
      spX[k] += spVX[k] * dt;
      spY[k] += spVY[k] * dt;
    }
  }

  function project(count: number) {
    const A = FORMS[fa];
    const B = FORMS[fb];
    const twist = A.twist + (B.twist - A.twist) * fs + 0.3 * Math.sin(t * 0.42);
    const ampA = A.amp * (1 - fs);
    const ampB = B.amp * fs;
    const RA = formR[fa];
    const RB = formR[fb];
    const CA = formC[fa];
    const CB = formC[fb];
    const turn = rot + yaw;
    const ct = Math.cos(turn);
    const st = Math.sin(turn);
    const sway = A.sway + (B.sway - A.sway) * fs;
    const dir = t * 0.32;
    const SD = S * CAM;
    for (let i = 0; i < count; i++) {
      const Ri = RA[i] + (RB[i] - RA[i]) * fs;
      const u = layerU[i];
      const phi = twist * (u - 0.5) + turn;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      // eixo da peça deslocado (dança), girando junto com ela
      let OX = 0;
      let OZ = 0;
      if (sway > 0.001) {
        const amt = sway * layerEnv[i];
        const ox = amt * Math.cos(dir + u * 2.2);
        const oz = amt * Math.sin(dir + u * 2.2);
        OX = ox * ct - oz * st;
        OZ = ox * st + oz * ct;
      }
      const y = layerY[i];
      const yc = y * COS_E;
      const ys = y * SIN_E;
      const base = i * M;
      for (let j = 0; j < M; j++) {
        const r = Ri * (1 + ampA * CA[j] + ampB * CB[j]);
        const s = sinT[j] * cp + cosT[j] * sp;
        const x = r * (cosT[j] * cp - sinT[j] * sp) + OX;
        const z = r * s + OZ;
        const k = SD / (CAM + z * COS_E - ys);
        sx[base + j] = cx + x * k;
        sy[base + j] = cy - (yc + z * SIN_E) * k;
        front[base + j] = s < 0 ? 1 : 0;
      }
    }
  }

  /** metade de um anel: want = 1 frente, 0 fundo (a frente é sempre um trecho contínuo) */
  function traceHalf(base: number, want: number) {
    let pen = false;
    for (let j = 0; j < M; j++) {
      const a = base + j;
      const b = j + 1 === M ? base : a + 1;
      if (front[a] === want || front[b] === want) {
        if (!pen) {
          g.moveTo(sx[a], sy[a]);
          pen = true;
        }
        g.lineTo(sx[b], sy[b]);
      } else {
        pen = false;
      }
    }
  }

  function traceRing(base: number) {
    g.moveTo(sx[base], sy[base]);
    for (let j = 1; j < M; j++) g.lineTo(sx[base + j], sy[base + j]);
    g.closePath();
  }

  function drawPrinting(i: number, f: number) {
    const base = i * M;
    const endF = f * M;
    const jEnd = Math.min(M - 1, Math.floor(endF));
    const frac = endF - jEnd;
    const a = base + jEnd;
    const b = jEnd + 1 >= M ? base : a + 1;
    const nx = sx[a] + (sx[b] - sx[a]) * frac;
    const ny = sy[a] + (sy[b] - sy[a]) * frac;

    g.strokeStyle = '#eaf7ff';
    g.beginPath();
    g.moveTo(sx[base], sy[base]);
    for (let j = 1; j <= jEnd; j++) g.lineTo(sx[base + j], sy[base + j]);
    g.lineTo(nx, ny);
    g.lineWidth = 4.8 * dpr;
    g.globalAlpha = 0.16;
    g.stroke();
    g.lineWidth = 1.5 * dpr;
    g.globalAlpha = 0.95;
    g.stroke();

    // bico da impressora: halo + núcleo
    const halo = 38 * dpr;
    g.globalAlpha = 0.9;
    g.drawImage(sprite, nx - halo / 2, ny - halo / 2, halo, halo);
    const core = 11 * dpr;
    g.globalAlpha = 1;
    g.drawImage(sprite, nx - core / 2, ny - core / 2, core, core);

    nozzleOn = true;
    nozzleX = nx;
    nozzleY = ny;
  }

  function drawMotes(pp: number) {
    const n = moteA.length;
    if (!n) return;
    const fade = staticMode ? 0.7 : clamp01((pp - 0.15) / 0.85);
    if (fade <= 0) return;
    const SD = S * CAM;
    const spin = rot * 0.35;
    for (let k = 0; k < n; k++) {
      const ang = moteA[k] + spin;
      const r = moteR[k];
      const x = r * Math.cos(ang);
      const z = r * Math.sin(ang);
      const y = moteY[k];
      const kk = SD / (CAM + z * COS_E - y * SIN_E);
      const tw = 0.45 + 0.55 * Math.sin(t * 1.4 + moteP[k]);
      const edge = 1 - Math.abs(y) / 1.15;
      const a = fade * tw * edge * (z < 0 ? 0.75 : 0.35);
      if (a <= 0.02) continue;
      const size = (z < 0 ? 9 : 6.5) * dpr * (kk / S);
      g.globalAlpha = a;
      g.drawImage(sprite, cx + x * kk - size / 2, cy - (y * COS_E + z * SIN_E) * kk - size / 2, size, size);
    }
  }

  function drawSparks() {
    for (let k = 0; k < spX.length; k++) {
      const life = spLife[k];
      if (life <= 0) continue;
      const a = life / spMax[k];
      const s = (3 + 3.5 * a) * dpr;
      g.globalAlpha = 0.9 * a;
      g.drawImage(sprite, spX[k] - s / 2, spY[k] - s / 2, s, s);
    }
  }

  function drawCaption(full: number, pp: number) {
    if (!wide) return;
    let text: string;
    let alpha: number;
    if (pp < 1) {
      text = printCaption[Math.min(L - 1, full)];
      alpha = 0.85 * clamp01(pp * 6);
    } else if (fs < 0.5) {
      text = formCaption[fa];
      alpha = 0.72 * (1 - fs * 2);
    } else {
      text = formCaption[fb];
      alpha = 0.72 * (fs - 0.5) * 2;
    }
    g.globalCompositeOperation = 'source-over';
    if (alpha > 0.01) {
      g.globalAlpha = alpha;
      g.fillStyle = '#a9d8ff';
      g.fillText(text, capX, capY);
    }
    // régua de progresso da impressão
    const barW = 132 * dpr;
    const barY = capY + 14 * dpr;
    g.globalAlpha = 0.18;
    g.fillStyle = '#8fd8ff';
    g.fillRect(capX - barW, barY, barW, Math.max(1, dpr));
    g.globalAlpha = 0.85;
    g.fillStyle = '#00aeff';
    g.fillRect(capX - barW, barY, barW * pp, Math.max(1, dpr));
  }

  function drawFrame() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);
    if (!W || !H) return;

    const since = t - INTRO_DELAY;
    const pp = staticMode ? 1 : clamp01(since / introDur);
    const printedF = easeSine(pp) * L;
    const full = pp >= 1 ? L : Math.min(L, Math.floor(printedF));
    const partial = pp >= 1 ? 0 : printedF - full;
    if (full > lastFull) {
      for (let i = lastFull; i < full; i++) printedAt[i] = t;
      lastFull = full;
    }

    g.globalAlpha = staticMode ? 1 : 0.35 + 0.65 * clamp01(since / 1.2);
    g.drawImage(bg, 0, 0);

    nozzleOn = false;
    const count = Math.min(L, full + (partial > 0 ? 1 : 0));
    computeForm();
    if (count > 0) project(count);

    g.globalCompositeOperation = 'lighter';
    const backW = 0.8 * dpr;
    const coreW = 1.12 * dpr;
    const glowW = 4.4 * dpr;
    const post = since - introDur;
    const waveH = !staticMode && post > 0 ? ((post % WAVE_PERIOD) / WAVE_PERIOD) * 1.45 - 0.2 : -9;

    for (let i = 0; i < full; i++) {
      const d = (layerU[i] - waveH) / 0.065;
      const boost = 1 + 1.5 * Math.exp(-d * d);
      const heat = staticMode ? 0 : Math.max(0, 1 - (t - printedAt[i]) / 0.6);
      const base = i * M;
      g.strokeStyle = layerColor[i];
      // metade de trás: fina e apagada
      g.lineWidth = backW;
      g.globalAlpha = Math.min(1, 0.15 * boost + 0.25 * heat);
      g.beginPath();
      traceHalf(base, 0);
      g.stroke();
      // metade da frente: brilho largo + linha fina
      g.beginPath();
      traceHalf(base, 1);
      g.lineWidth = glowW;
      g.globalAlpha = Math.min(1, 0.07 * boost + 0.1 * heat);
      g.stroke();
      g.lineWidth = coreW;
      g.globalAlpha = Math.min(1, 0.78 * boost);
      g.stroke();
      // camada recém-impressa ainda "quente"
      if (heat > 0.02) {
        g.strokeStyle = '#ffffff';
        g.globalAlpha = 0.5 * heat;
        g.beginPath();
        traceRing(base);
        g.stroke();
      }
    }

    if (partial > 0 && full < L) drawPrinting(full, partial);
    drawMotes(pp);
    drawSparks();
    drawCaption(full, pp);
  }

  /* ---------------- laço, pausa e qualidade adaptativa ---------------- */
  let raf = 0;
  let running = false;
  let inView = true;
  let lastFrame = 0;
  let perfN = 0;
  let perfSum = 0;
  let adapted = false;

  function adapt(ms: number) {
    if (adapted) return;
    if (t - INTRO_DELAY - introDur < 0.6) return; // mede só depois da impressão
    perfSum += ms;
    perfN++;
    if (perfN < 45) return;
    adapted = true;
    const avg = perfSum / perfN;
    const limit = tierName === 'desktop' ? 9 : 7;
    if (avg > limit && tierName !== 'low') {
      tierName = tierName === 'desktop' ? 'mobile' : 'low';
      tier = TIERS[tierName];
      buildGeometry();
      lastFull = L;
      resize(cssW, cssH);
    }
  }

  function loop(now: number) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    // 60 fps só no PC durante a impressão ou enquanto a pessoa gira a peça
    const printing = t < INTRO_DELAY + introDur + 0.8;
    const lively = dragging || Math.abs(spinBoost) > 0.25 || (printing && tierName === 'desktop');
    const fps = lively ? 60 : tier.idleFps;
    const gap = now - lastFrame;
    // telas de 90/120 Hz também ficam no teto de 60 fps
    if (gap < 1000 / fps - 3) return;
    lastFrame = now;
    const dt = Math.min(gap / 1000, 1 / 20);
    const t0 = performance.now();
    step(dt);
    drawFrame();
    adapt(performance.now() - t0);
  }

  function start() {
    if (running) return;
    running = true;
    lastFrame = performance.now() - 16;
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function sync() {
    if (staticMode) {
      drawFrame();
      return;
    }
    if (ready && inView && !document.hidden && W > 0) start();
    else stop();
  }

  // A impressão só começa depois que a página terminou de carregar e o
  // processador respirou: no celular fraco, a arte não disputa com a montagem
  // da loja nos primeiros segundos.
  let ready = false;
  let destroyed = false;
  function markReady() {
    if (ready || destroyed) return;
    ready = true;
    sync();
  }
  function onLoaded() {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(markReady, { timeout: 700 });
    } else {
      window.setTimeout(markReady, 250);
    }
  }

  /* ---------------- interação: girar com o dedo / mouse ---------------- */
  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    dragging = true;
    dragId = e.pointerId;
    lastPX = e.clientX;
    lastPT = e.timeStamp;
    spinBoost = 0;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* sem captura: segue funcionando dentro do canvas */
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging || e.pointerId !== dragId) return;
    const dx = e.clientX - lastPX;
    const dtp = Math.max(8, e.timeStamp - lastPT);
    lastPX = e.clientX;
    lastPT = e.timeStamp;
    const turn = dx * 0.009;
    rot += turn;
    spinBoost = Math.max(-7, Math.min(7, turn / (dtp / 1000)));
  }

  function onPointerEnd(e: PointerEvent) {
    if (e.pointerId !== dragId) return;
    dragging = false;
    dragId = -1;
  }

  function onHover(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    yawT = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.5;
  }

  /* ---------------- montagem ---------------- */
  buildGeometry();

  const ro = new ResizeObserver((entries) => {
    const box = entries[entries.length - 1].contentRect;
    if (Math.abs(box.width - cssW) < 0.5 && Math.abs(box.height - cssH) < 0.5) return;
    resize(box.width, box.height);
    if (!running) drawFrame();
    sync();
  });
  ro.observe(canvas);

  const io = new IntersectionObserver(
    (entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      sync();
    },
    { threshold: 0.01 }
  );
  io.observe(canvas);

  const onVisibility = () => sync();
  document.addEventListener('visibilitychange', onVisibility);

  if (document.readyState === 'complete') onLoaded();
  else window.addEventListener('load', onLoaded, { once: true });

  if (!staticMode) {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
    if (finePointer) window.addEventListener('pointermove', onHover, { passive: true });
  }

  return {
    destroy() {
      destroyed = true;
      stop();
      window.removeEventListener('load', onLoaded);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerEnd);
      canvas.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('pointermove', onHover);
    },
  };
}
