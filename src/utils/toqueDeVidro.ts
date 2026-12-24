import { stepSpring, type Spring } from './mola';
import { prefersCalm } from './motion';

/**
 * Toque de gel nas barras fixas (menu e barra de baixo): o mesmo jeito dos botões de vidro
 * do motor em WebGL (molas, inchaço, luz do toque e puxão), sem o motor.
 * Só roda enquanto alguém encosta numa peça; parado ou rolando a página, não custa nada.
 *
 * Cada peça tem um `.toque-vidro` dentro (a pílula que incha) e a barra tem `.barra-vidro__tom`.
 */

const MOLA = {
  aperto: { omega: 16, zeta: 0.6 },
  largura: { omega: 17, zeta: 0.42 },
  altura: { omega: 12, zeta: 0.34 },
  segue: { omega: 26, zeta: 1 },
  solta: { omega: 12.5, zeta: 0.55 },
  acende: { omega: 40, zeta: 1 },
  apaga: { omega: 5.5, zeta: 1 },
};
/** um toque rápido ainda mostra o inchaço e a luz por este tempo (ms) */
const MINIMO = 190;

const spring = (): Spring => ({ x: 0, v: 0 });

class Peca {
  readonly aperto = spring();
  readonly largura = spring();
  readonly altura = spring();
  readonly px = spring();
  readonly py = spring();
  readonly luz = spring();
  w = 1;
  h = 1;
  sobre = false;
  segurando = false;
  ate = 0;
  desde = 0;
  alvoX = 0;
  alvoY = 0;
  private brilho: HTMLElement | null = null;

  constructor(
    readonly el: HTMLElement,
    readonly vidro: HTMLElement,
    readonly barra: boolean
  ) {}

  acender(clientX: number, clientY: number) {
    this.w = this.el.offsetWidth || 1;
    this.h = this.el.offsetHeight || 1;
    this.desde = performance.now();
    this.ate = this.desde + MINIMO;
    this.segurando = true;
    if (!this.brilho) {
      this.brilho = document.createElement('span');
      this.brilho.className = 'toque-luz';
      this.vidro.append(this.brilho);
    }
    const box = this.vidro.getBoundingClientRect();
    this.brilho.style.left = `${clientX - box.left}px`;
    this.brilho.style.top = `${clientY - box.top}px`;
  }

  private marca(nome: 'toque' | 'sobre', ligado: boolean) {
    if (ligado) this.el.dataset[nome] = '';
    else if (nome in this.el.dataset) delete this.el.dataset[nome];
  }

  /** avança um quadro; devolve true enquanto ainda se mexe */
  passo(dt: number, now: number, calmo: boolean): boolean {
    const baixo = this.segurando || now < this.ate;
    this.marca('toque', baixo);
    this.marca('sobre', this.sobre);
    const sobre = this.sobre || baixo ? 1 : 0;
    let vivo = baixo;
    const anda = (s: Spring, alvo: number, mola: { omega: number; zeta: number }) => {
      if (stepSpring(s, alvo, mola, dt)) vivo = true;
    };
    anda(this.luz, baixo ? 1 : 0, baixo ? MOLA.acende : MOLA.apaga);
    if (!calmo) {
      anda(this.aperto, baixo ? 1 : 0, MOLA.aperto);
      if (!this.barra) {
        anda(this.largura, sobre, MOLA.largura);
        anda(this.altura, sobre, MOLA.altura);
        anda(this.px, this.segurando ? this.alvoX : 0, this.segurando ? MOLA.segue : MOLA.solta);
        anda(this.py, this.segurando ? this.alvoY : 0, this.segurando ? MOLA.segue : MOLA.solta);
      }
    }
    this.desenha(now, vivo);
    return vivo;
  }

  private desenha(now: number, vivo: boolean) {
    const { el, vidro, w, h } = this;
    if (this.brilho) {
      if (!vivo) {
        this.brilho.remove();
        this.brilho = null;
      } else {
        // a luz nasce no ponto do toque e se espalha enquanto apaga
        const largo = Math.min(1, Math.max(0, w / h - 1));
        const idade = 1 - Math.exp((-5 * (now - this.desde)) / 1000);
        const raio = this.barra ? 190 : h * (0.8 + 0.85 * largo + idade * (0.7 + 1.6 * largo));
        this.brilho.style.width = this.brilho.style.height = `${(raio * 2).toFixed(1)}px`;
        this.brilho.style.opacity = Math.max(0, Math.min(1, this.luz.x)).toFixed(3);
      }
    }
    if (!vivo && !this.sobre) {
      el.style.removeProperty('scale');
      el.style.removeProperty('translate');
      vidro.style.removeProperty('scale');
      return;
    }
    if (this.barra) {
      // a barra inteira cede um pouco, sem passar de 5px de cada lado
      el.style.scale = (1 + (this.aperto.x * 10) / Math.max(w, h, 1)).toFixed(4);
      return;
    }
    const teto = 12 / w;
    const cresce = 1 + this.largura.x * Math.min(0.04, teto) + this.aperto.x * Math.min(0.05, teto);
    // puxada, a peça estica no sentido do puxão e afina no outro
    const ex = 1 + Math.min(0.2, (0.75 * Math.abs(this.px.x)) / w);
    const ey = 1 + Math.min(0.2, (0.9 * Math.abs(this.py.x)) / h);
    el.style.scale = `${((cresce * ex) / Math.sqrt(ey)).toFixed(4)} ${((cresce * ey) / Math.sqrt(ex)).toFixed(4)}`;
    el.style.translate = `${this.px.x.toFixed(2)}px ${this.py.x.toFixed(2)}px`;
    // a pílula incha mais que o ícone; largura e altura balançam fora de compasso, como gota
    const folga = Math.min(3, h * 0.07) * 2;
    vidro.style.scale = `${(1 + (folga * this.largura.x) / w).toFixed(4)} ${(1 + (folga * this.altura.x) / h).toFixed(4)}`;
  }
}

/**
 * Liga o toque de gel numa barra. Devolve a função que desliga.
 * `criar`: seletor dos botões que ainda não têm a pílula; ela é posta no primeiro toque.
 */
export function ligarToqueDeVidro(barra: HTMLElement, criar?: string): () => void {
  const pecas = new WeakMap<HTMLElement, Peca>();
  const fundo = barra.querySelector<HTMLElement>('.barra-vidro__tom');
  const corpo = fundo ? new Peca(barra, fundo, true) : null;
  const ativas = new Set<Peca>();
  let sobre: Peca | null = null;
  let presa: Peca | null = null;
  let inicio = { x: 0, y: 0, id: -1 };
  let raf = 0;
  let antes = 0;

  const quadro = (now: number) => {
    const dt = Math.min(1 / 30, antes ? (now - antes) / 1000 : 1 / 60);
    antes = now;
    const calmo = prefersCalm();
    ativas.forEach((p) => {
      if (!p.passo(dt, performance.now(), calmo)) ativas.delete(p);
    });
    raf = ativas.size ? requestAnimationFrame(quadro) : 0;
  };
  const acorda = (p: Peca | null) => {
    if (!p) return;
    ativas.add(p);
    if (raf) return;
    antes = 0;
    raf = requestAnimationFrame(quadro);
  };
  const pecaDe = (alvo: EventTarget | null): Peca | null => {
    const el = alvo instanceof Element ? alvo.closest<HTMLElement>('a, button') : null;
    if (!el || (criar && !el.matches(criar))) return null;
    let vidro = el.querySelector<HTMLElement>(':scope > .toque-vidro');
    if (!vidro && criar) {
      vidro = document.createElement('span');
      vidro.className = 'toque-vidro';
      vidro.setAttribute('aria-hidden', 'true');
      el.append(vidro);
    }
    if (!vidro) return null;
    let p = pecas.get(el);
    // o React pode ter trocado o conteúdo do botão e levado a pílula junto
    if (!p || p.vidro !== vidro) pecas.set(el, (p = new Peca(el, vidro, false)));
    return p;
  };

  const paira = (p: Peca | null) => {
    if (p === sobre) return;
    if (sobre) sobre.sobre = false;
    acorda(sobre);
    sobre = p;
    if (!p) return;
    p.w = p.el.offsetWidth || 1;
    p.h = p.el.offsetHeight || 1;
    p.sobre = true;
    acorda(p);
  };
  const onOver = (e: PointerEvent) => {
    // enquanto uma peça é puxada, as vizinhas não respondem
    if (e.pointerType === 'mouse' && !presa) paira(pecaDe(e.target));
  };
  const onLeave = () => {
    if (!presa) paira(null);
  };

  const aperta = (p: Peca | null, x: number, y: number) => {
    corpo?.acender(x, y);
    acorda(corpo);
    if (!p) return;
    p.alvoX = p.alvoY = 0;
    p.acender(x, y);
    acorda(p);
  };
  const solta = () => {
    if (corpo) corpo.segurando = false;
    if (presa) presa.segurando = false;
    presa = null;
    inicio.id = -1;
  };
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    solta();
    presa = pecaDe(e.target);
    inicio = { x: e.clientX, y: e.clientY, id: e.pointerId };
    aperta(presa, e.clientX, e.clientY);
  };
  const onMove = (e: PointerEvent) => {
    if (!presa || e.pointerId !== inicio.id) return;
    const lado = Math.max(presa.w, presa.h);
    const alcance = lado <= 72 ? 4 + 0.15 * lado : Math.min(10, 3 + 0.04 * lado);
    // elástico: quanto mais longe, mais duro
    const banda = (d: number) => Math.sign(d) * alcance * (1 - 1 / ((Math.abs(d) * 0.55) / alcance + 1));
    presa.alvoX = banda(e.clientX - inicio.x);
    presa.alvoY = banda(e.clientY - inicio.y);
    acorda(presa);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== inicio.id) return;
    solta();
    const alvo = e.pointerType === 'mouse' && e.target instanceof Node && barra.contains(e.target) ? e.target : null;
    paira(pecaDe(alvo));
  };
  // teclado: Enter e espaço acendem a peça pelo centro
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    const p = pecaDe(e.target);
    if (!p) return;
    const box = p.el.getBoundingClientRect();
    aperta(p, box.left + box.width / 2, box.top + box.height / 2);
    p.segurando = false;
    if (corpo) corpo.segurando = false;
  };

  // arrastar um link não pode virar "arrastar e soltar" do navegador
  const semArrasto = (e: DragEvent) => e.preventDefault();

  barra.addEventListener('dragstart', semArrasto);
  barra.addEventListener('pointerover', onOver);
  barra.addEventListener('pointerleave', onLeave);
  barra.addEventListener('pointerdown', onDown);
  barra.addEventListener('keydown', onKey);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('blur', solta);
  return () => {
    cancelAnimationFrame(raf);
    barra.removeEventListener('dragstart', semArrasto);
    barra.removeEventListener('pointerover', onOver);
    barra.removeEventListener('pointerleave', onLeave);
    barra.removeEventListener('pointerdown', onDown);
    barra.removeEventListener('keydown', onKey);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('blur', solta);
  };
}
