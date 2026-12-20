import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Flame,
  Layers,
  MapPin,
  QrCode,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  Wand2,
} from 'lucide-react';
import { STORE_CONFIG } from '../data/storeConfig';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import type { FilamentColor, Product } from '../types';
import { formatBRL, getPixPrice } from '../utils/format';
import { HeroPrint } from './HeroPrint';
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
  featuredProduct: Product;
  ratingAverage: number;
  reviewTotal: number;
  onSelectFeatured: (product: Product) => void;
  onQuickAddFeatured: (product: Product, color: FilamentColor) => void;
}

const MARQUEE_ITEMS = [
  'IDEIAS QUE GANHAM FORMA',
  'IMPRESSO CAMADA POR CAMADA',
  'SÃO LUÍS — MARANHÃO',
  '@NEX3D.OFICIAL',
  '5% OFF NO PIX',
  'FRETE GRÁTIS ACIMA DE R$ 249',
  'CUPOM NEX10',
  'SOB MEDIDA? CHAME NA DM',
];

const revealDelay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as React.CSSProperties;

export function Hero({
  featuredProduct,
  ratingAverage,
  reviewTotal,
  onSelectFeatured,
  onQuickAddFeatured,
}: HeroProps) {
  const [justAdded, setJustAdded] = useState(false);
  const pixPrice = getPixPrice(featuredProduct.price);
  const marqueeRef = useRef<HTMLDivElement>(null);

  // Faixa cinética só anda quando está na tela (CSS pausa sem data-inview)
  useEffect(() => {
    const el = marqueeRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      el.dataset.inview = 'true';
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        el.dataset.inview = entries[entries.length - 1].isIntersecting ? 'true' : 'false';
      },
      { rootMargin: '80px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  function handleLaunchAdd(e: React.MouseEvent<HTMLButtonElement>) {
    spawnGlassRipple(e);
    hapticTap([12, 24, 14]);
    onQuickAddFeatured(featuredProduct, featuredProduct.colors[0]);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1100);
  }

  return (
    <>
      {/* 1. ABERTURA — O SÍMBOLO DA NEX3D SENDO IMPRESSO CAMADA POR CAMADA */}
      <section id="topo" className="hero">
        <div className="hero__media">
          <HeroPrint />
        </div>

        <div className="container hero__inner">
          <div className="hero__copy">
            <div className="hero__eyebrow liquid-glass-pill anim-hero-in" style={{ animationDelay: '60ms' }}>
              <span className="hero__live-dot" aria-hidden="true" />
              <MapPin size={13} />
              <span>
                {isStoreOpen()
                  ? 'São Luís, MA · Impressão 3D'
                  : `Inauguração · ${STORE_CONFIG.launchLabel}`}
              </span>
            </div>

            <h1 className="hero__title anim-hero-in" style={{ animationDelay: '140ms' }}>
              Ideias que ganham <em className="hero__title-accent">forma.</em>
            </h1>

            <p className="hero__lead anim-hero-in" style={{ animationDelay: '220ms' }}>
              Decoração, setup e presentes impressos em 3D na cor que você escolher — produzidos
              camada por camada e entregues aqui em São Luís.
            </p>

            <div className="hero__ctas anim-hero-in" style={{ animationDelay: '300ms' }}>
              <a
                href="#mais-vendidos"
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
                <span className="hero-cta__label">Ver os mais vendidos</span>
                <span className="hero-cta__go">
                  <ArrowRight size={16} strokeWidth={2.6} className="hero-cta__arrow" />
                </span>
              </a>
              <a
                href={STORE_CONFIG.instagramDmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hero-cta hero-cta--glass ripple-host"
                onClick={(e) => {
                  spawnGlassRipple(e);
                  hapticTap(8);
                }}
              >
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
                <Star size={14} fill="#FFC24A" color="#FFC24A" />
                <span>
                  <strong>{ratingAverage.toFixed(1)}</strong> · {reviewTotal} avaliações
                </span>
              </li>
              <li>
                <QrCode size={14} />
                <span>
                  <strong>{Math.round(STORE_CONFIG.pixDiscountRate * 100)}% OFF</strong> no Pix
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

        <a href="#lancamento" className="hero__scroll-cue" aria-label="Rolar para a novidade da loja">
          <span className="hero__scroll-line" aria-hidden="true" />
        </a>
      </section>

      {/* 2. NOVIDADE NA LOJA — PEÇA EM DESTAQUE */}
      <section id="lancamento" className="launch-section">
        <div className="container launch-grid">
          <div className="launch-copy" data-reveal="">
            <div className="launch-eyebrow">
              <Sparkles size={15} />
              <span>NOVIDADE NA LOJA</span>
            </div>

            <h2 className="launch-title">{featuredProduct.name}</h2>

            <p className="launch-desc">
              {featuredProduct.subtitle}.
            </p>

            <div className="launch-price-row">
              <span className="launch-price-prefix">POR</span>
              <strong className="launch-price-val">{formatBRL(featuredProduct.price)}</strong>
              <span className="launch-price-pix">{formatBRL(pixPrice)} no Pix (5% OFF)</span>
            </div>

            <div className="launch-actions">
              <button
                type="button"
                className={`launch-cta-primary ripple-host ${justAdded ? 'is-added' : ''}`}
                onClick={handleLaunchAdd}
              >
                {justAdded ? (
                  <>
                    <Check size={18} strokeWidth={2.6} />
                    <span>Adicionado à sacola!</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag size={18} />
                    <span>Quero na sacola</span>
                    <ArrowRight size={17} />
                  </>
                )}
              </button>

              <button
                type="button"
                className="btn btn--ghost-dark ripple-host"
                onClick={(e) => {
                  spawnGlassRipple(e);
                  hapticTap(8);
                  onSelectFeatured(featuredProduct);
                }}
              >
                Ver detalhes &amp; 3D
              </button>
            </div>
          </div>

          <div
            className="launch-media-card liquid-glass-card"
            data-reveal=""
            style={revealDelay(90)}
            role="button"
            tabIndex={0}
            onClick={() => {
              hapticTap(10);
              onSelectFeatured(featuredProduct);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectFeatured(featuredProduct);
              }
            }}
            aria-label={`Abrir detalhes de ${featuredProduct.name}`}
          >
            <img
              src={featuredProduct.image}
              alt={`${featuredProduct.name} em estúdio escuro NEX3D`}
              loading="lazy"
              decoding="async"
            />
            <div className="launch-media-card__shine" />
            <div className="launch-media-card__hud">
              <span className="hud-chip">
                <span className="hud-chip__dot" />
                EM PRODUÇÃO · SÃO LUÍS, MA
              </span>
              <span className="hud-chip hud-chip--desktop">
                <Layers size={13} />
                {featuredProduct.model3d ? 'VISUALIZAÇÃO 3D INTERATIVA' : featuredProduct.material.toUpperCase()}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. FAIXA CINÉTICA */}
      <div className="marquee-strip" aria-hidden="true" ref={marqueeRef}>
        <div className="marquee-strip__track">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={idx} className="marquee-strip__item">
              <span className="marquee-strip__dot" />
              {item}
            </span>
          ))}
        </div>
      </div>

    </>
  );
}
