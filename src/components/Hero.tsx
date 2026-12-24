import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Flame,
  QrCode,
  Truck,
  Wand2,
} from 'lucide-react';
import { STORE_CONFIG } from '../data/storeConfig';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import { LiquidGlass } from './LiquidGlass';
import type { FilamentColor, Product } from '../types';
import { HeroPrint } from './HeroPrint';
import { Vitrine } from './Vitrine';
import { isStoreOpen } from '../utils/launch';

// Silhueta desenhada em duas cores. Cada ponta tem sua própria cadência.
function ButtonFire() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    // Coordenadas em pixels lógicos, com o dobro de resolução para telas de celular.
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const peaks = [
      [23, 14], [56, 26], [77, 12], [108, 20], [144, 13], [164, 24],
      [201, 16], [226, 11], [260, 27], [282, 14], [318, 21], [338, 10],
    ];

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false, raf = 0, last = 0;
    const draw = (ms: number) => {
      if (!motion.matches) raf = requestAnimationFrame(draw);
      if (ms - last < 32 && last) return;
      last = ms;
      const t = motion.matches ? 0 : ms / 1000;
      ctx.clearRect(0, 0, 360, 36);
      for (const inner of [false, true]) {
        ctx.fillStyle = inner ? '#ffdb55' : '#ff601b';
        ctx.beginPath();
        ctx.moveTo(8, 36);
        let x = 8, y = 36;
        peaks.forEach(([center, height], i) => {
          const phase = t * (5.2 + i % 3) + i * 2.4 + (inner ? 0.45 : 0);
          const sway = Math.sin(phase) * 4 + Math.sin(phase * 1.6) * 1.6;
          const tipX = center + sway + (inner ? 1 : 4);
          const tipY = 36 - (height + 3 * Math.cos(phase)) * (inner ? 0.55 : 1);
          const endX = (center + (peaks[i + 1]?.[0] ?? 366)) / 2;
          const endY = i === peaks.length - 1 ? 36 : 36 - (inner ? 2 : 6) - Math.sin(phase);
          // Curva côncava de um lado e arredondada do outro, como fogo de desenho.
          ctx.bezierCurveTo(x + 7, y + 2, tipX - 10, tipY + 5, tipX, tipY);
          ctx.bezierCurveTo(tipX - 4, tipY + 8, endX - 6, endY - 1, endX, endY);
          x = endX;
          y = endY;
        });
        ctx.closePath();
        ctx.fill();
      }

      // Pequenas faíscas em forma de losango.
      for (const [i, x] of [36, 122, 212, 303].entries()) {
        const age = (t * 0.86 + i * 0.37) % 1;
        const radius = 2.6 * Math.sin(Math.PI * age);
        const y = 21 - age * 18;
        ctx.beginPath();
        ctx.moveTo(x, y - radius * 1.6);
        ctx.lineTo(x + radius, y);
        ctx.lineTo(x, y + radius * 1.6);
        ctx.lineTo(x - radius, y);
        ctx.fill();
      }
    };
    function sync() {
      cancelAnimationFrame(raf);
      last = 0;
      if (visible && !document.hidden) draw(performance.now());
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(canvas);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return <canvas className="hero-fogo" ref={ref} width={720} height={72} aria-hidden="true" />;
}

interface HeroProps {
  products: Product[];
  onOpenProduct: (product: Product) => void;
  onQuickAdd: (product: Product, color: FilamentColor) => void;
}

const STORE_FACTS = [
  { title: `Frete grátis acima de R$ ${STORE_CONFIG.freeShippingThreshold}`, note: 'Entrega em São Luís' },
  { title: `${Math.round(STORE_CONFIG.pixDiscountRate * 100)}% off no Pix`, note: 'Desconto automático no pagamento' },
  { title: `Até ${STORE_CONFIG.maxInstallments}x sem juros`, note: 'No cartão de crédito' },
  { title: 'Retirada combinada', note: 'Se preferir buscar a peça' },
];

export function Hero({ products, onOpenProduct, onQuickAdd }: HeroProps) {
  return (
    <>
      {/* 1. ABERTURA — O SÍMBOLO DA NEX3D SENDO IMPRESSO CAMADA POR CAMADA */}
      <section id="topo" className="hero">
        <div className="hero__media">
          <HeroPrint />
        </div>

        <div className="container hero__inner">
          <div className="hero__copy">
            <p className="hero__eyebrow anim-hero-in" style={{ animationDelay: '60ms' }}>
              {isStoreOpen() ? 'Impressão 3D em São Luís' : `Inauguração em ${STORE_CONFIG.launchLabel}`}
            </p>

            <h1 className="hero__title anim-hero-in" style={{ animationDelay: '140ms' }}>
              Ideias que ganham <em className="hero__title-accent">forma</em>
            </h1>

            <p className="hero__lead anim-hero-in" style={{ animationDelay: '220ms' }}>
              Chaveiros articulados e peças sob medida, impressos em 3D camada por camada e
              entregues em São Luís.
            </p>

            <div className="hero__ctas anim-hero-in" style={{ animationDelay: '300ms' }}>
              <a
                href="#destaques"
                className="hero-cta hero-cta--solid ripple-host"
                onClick={(e) => {
                  spawnGlassRipple(e);
                  hapticTap(10);
                }}
              >
                <ButtonFire />
                <span className="hero-cta__icon hero-cta__icon--fogo" aria-hidden="true">
                  <Flame size={18} strokeWidth={2.4} className="hero-fogo__icone" />
                </span>
                <span className="hero-cta__label">Ver os destaques</span>
                <span className="hero-cta__go">
                  <ArrowRight size={16} strokeWidth={2.6} className="hero-cta__arrow" />
                </span>
              </a>
              <a
                href={STORE_CONFIG.instagramDmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hero-cta hero-cta--glass ripple-host"
                data-glass-host=""
                onClick={(e) => {
                  spawnGlassRipple(e);
                  hapticTap(8);
                }}
              >
                <LiquidGlass />
                <span className="hero-cta__icon">
                  <Wand2 size={17} strokeWidth={2.3} />
                </span>
                <span className="hero-cta__label">Orçar peça sob medida</span>
                <span className="hero-cta__go">
                  <ArrowRight size={16} strokeWidth={2.6} className="hero-cta__arrow" />
                </span>
              </a>
            </div>

            <ul className="hero-proof anim-hero-in" style={{ animationDelay: '380ms' }}>
              <li>
                <QrCode size={14} />
                <span>
                  <strong>{Math.round(STORE_CONFIG.pixDiscountRate * 100)}% off</strong> no Pix
                </span>
              </li>
              <li>
                <Truck size={14} />
                <span>
                  Entrega na <strong>Ilha</strong>
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 2. VITRINE — UM BICHINHO POR VEZ, NO PALCO DA COR DELE */}
      <Vitrine products={products} onOpen={onOpenProduct} onQuickAdd={onQuickAdd} />

      {/* 3. CONDIÇÕES DA LOJA */}
      <section className="facts" aria-label="Condições da loja">
        <div className="container">
          <ul data-glass-host="" className="facts__list"><LiquidGlass kind="cartao" />
            {STORE_FACTS.map((fact) => (
              <li key={fact.title}>
                <strong>{fact.title}</strong>
                {fact.note}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
