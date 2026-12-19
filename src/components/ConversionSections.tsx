import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Instagram,
  Layers,
  MessageCircle,
  Palette,
  Plus,
  Star,
  Truck,
  Wand2,
  X,
} from 'lucide-react';
import { STORE_CONFIG } from '../data/storeConfig';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import type { CategoryId, FilamentColor, Product } from '../types';
import { formatBRL, getPixPrice } from '../utils/format';

export function getDiscountPercent(product: Product): number | null {
  if (!product.compareAtPrice || product.compareAtPrice <= product.price) return null;
  return Math.round((1 - product.price / product.compareAtPrice) * 100);
}

/* ==========================================================================
   Mais vendidos — trilho com swipe nativo no Android e setas no PC
   ========================================================================== */
interface BestSellersRailProps {
  /** abre a página do catálogo completo */
  onSeeAll?: () => void;
  products: Product[];
  onOpenProduct: (product: Product) => void;
  onQuickAdd: (product: Product, color: FilamentColor) => void;
}

export function BestSellersRail({ products, onOpenProduct, onQuickAdd, onSeeAll }: BestSellersRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [edge, setEdge] = useState<{ start: boolean; end: boolean }>({ start: true, end: false });

  function updateEdges() {
    const el = railRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth - 4;
    setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft >= max });
  }

  useEffect(() => {
    updateEdges();
    window.addEventListener('resize', updateEdges);
    return () => window.removeEventListener('resize', updateEdges);
  }, []);

  function scrollByCard(direction: 1 | -1) {
    const el = railRef.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>('.rail-card');
    const step = card ? card.offsetWidth + 14 : el.clientWidth * 0.8;
    el.scrollBy({ left: step * direction, behavior: 'smooth' });
  }

  return (
    <section id="mais-vendidos" className="section rail-section">
      <div className="container">
        <div className="section-header section-header--split">
          <div data-reveal="">
            <span className="mono-eyebrow">
              <span className="brand-stripe" aria-hidden="true" />
              OS QUERIDINHOS DA LOJA
            </span>
            <h2 className="section-heading" style={{ marginTop: 8 }}>
              Os mais pedidos <em>da NEX3D.</em>
            </h2>
          </div>
          <div className="rail-head-actions">
            <p className="section-subtitle rail-hint">
              Arraste para o lado e toque no <strong>+</strong> para colocar na sacola.
            </p>
            <div className="rail-arrows">
              <button
                type="button"
                className="rail-arrow"
                aria-label="Ver anteriores"
                disabled={edge.start}
                onClick={() => scrollByCard(-1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="rail-arrow"
                aria-label="Ver próximos"
                disabled={edge.end}
                onClick={() => scrollByCard(1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rail-viewport">
        <div className="rail-track" ref={railRef} onScroll={updateEdges}>
          {products.map((product, idx) => {
            const discount = getDiscountPercent(product);
            const isAdded = addedId === product.id;
            return (
              <article key={product.id} className="rail-card" data-reveal="" style={{ '--reveal-delay': `${Math.min(idx, 4) * 60}ms` } as React.CSSProperties}>
                <button
                  type="button"
                  className="rail-card__media"
                  onClick={() => {
                    hapticTap(8);
                    onOpenProduct(product);
                  }}
                  aria-label={`Ver detalhes de ${product.name}`}
                >
                  <img src={product.image} alt={product.name} loading="lazy" decoding="async" />
                  <span className="rail-card__rank">#{idx + 1}</span>
                  {discount && <span className="discount-chip">-{discount}%</span>}
                </button>

                <div className="rail-card__body">
                  <span className="rail-card__rating">
                    <Star size={12} fill="#F59E0B" color="#F59E0B" />
                    {product.rating.toFixed(1)}
                    <span className="rail-card__reviews">({product.reviewCount})</span>
                  </span>
                  <h3 className="rail-card__title">{product.name}</h3>
                  <div className="rail-card__prices">
                    {product.compareAtPrice && (
                      <span className="price-block__compare">{formatBRL(product.compareAtPrice)}</span>
                    )}
                    <strong className="rail-card__pix">{formatBRL(getPixPrice(product.price))}</strong>
                    <span className="rail-card__pix-label">no Pix · ou {formatBRL(product.price)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  className={`rail-card__add ripple-host ${isAdded ? 'is-added' : ''}`}
                  aria-label={`Adicionar ${product.name} à sacola`}
                  onClick={(e) => {
                    spawnGlassRipple(e);
                    hapticTap([10, 22, 12]);
                    onQuickAdd(product, product.colors[0]);
                    setAddedId(product.id);
                    window.setTimeout(() => setAddedId((cur) => (cur === product.id ? null : cur)), 1000);
                  }}
                >
                  <Plus size={20} strokeWidth={2.6} />
                </button>
              </article>
            );
          })}
          <span className="rail-track__spacer" aria-hidden="true" />
        </div>
      </div>
      {onSeeAll && (
        <div className="container rail-see-all">
          <button
            type="button"
            className="btn btn--ghost-dark ripple-host"
            onClick={(e) => {
              spawnGlassRipple(e);
              hapticTap(8);
              onSeeAll();
            }}
          >
            Ver catálogo completo
            <ArrowRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}

/* ==========================================================================
   Compre por categoria — atalhos visuais grandes para o toque
   ========================================================================== */
const CATEGORY_TILES: {
  id: CategoryId | 'sob-medida';
  label: string;
  hint: string;
  image: string;
  customBadge?: string;
}[] = [
  {
    id: 'chaveiros',
    label: 'Chaveiros Articulados',
    hint: 'Guaxinim, gatinho dourado, cachorrinho e foca',
    image: '/images/prod-chaveiro-gatinho.webp',
  },
  {
    id: 'sob-medida',
    label: 'Peça Sob Medida (.STL)',
    hint: 'Mande sua ideia no Instagram e receba o orçamento',
    image: '/images/lab-process.webp',
    customBadge: 'Sob demanda',
  },
];

interface CategoryTilesProps {
  products: Product[];
  onSelectCategory: (id: CategoryId) => void;
}

export function CategoryTiles({ products, onSelectCategory }: CategoryTilesProps) {
  return (
    <section id="categorias" className="section section--tight">
      <div className="container">
        <div className="section-header" data-reveal="">
          <span className="mono-eyebrow">
            <span className="brand-stripe" aria-hidden="true" />
            COMPRE POR AMBIENTE
          </span>
          <h2 className="section-heading" style={{ marginTop: 8 }}>
            O que você quer <em>transformar?</em>
          </h2>
        </div>

        <div className="category-tiles category-tiles--two">
          {CATEGORY_TILES.map((tile, idx) => {
            const count = tile.id === 'sob-medida' ? 0 : products.filter((p) => p.category === tile.id).length;
            return (
              <button
                key={tile.id}
                type="button"
                className="category-tile ripple-host"
                data-reveal=""
                style={{ '--reveal-delay': `${idx * 70}ms` } as React.CSSProperties}
                onClick={(e) => {
                  spawnGlassRipple(e);
                  hapticTap(10);
                  if (tile.id === 'sob-medida') {
                    window.open(STORE_CONFIG.instagramDmUrl, '_blank', 'noopener,noreferrer');
                  } else {
                    onSelectCategory(tile.id);
                  }
                }}
              >
                <img src={tile.image} alt="" loading="lazy" decoding="async" />
                <span className="category-tile__shade" aria-hidden="true" />
                <span className="category-tile__count">
                  {tile.customBadge ?? `${String(count).padStart(2, '0')} ${count === 1 ? 'peça' : 'peças'}`}
                </span>
                <span className="category-tile__text">
                  <strong>{tile.label}</strong>
                  <span>{tile.hint}</span>
                </span>
                <span className="category-tile__arrow" aria-hidden="true">
                  <ArrowRight size={16} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ==========================================================================
   Como funciona — 3 passos que tiram a dúvida de quem nunca comprou 3D
   ========================================================================== */
const STEPS = [
  {
    icon: Palette,
    title: 'Escolha peça, cor e tamanho',
    desc: 'Toque nas cores direto no card ou abra a ficha para escolher escala e acabamento.',
  },
  {
    icon: Layers,
    title: 'A gente imprime camada por camada',
    desc: 'Sua peça é produzida sob demanda aqui na Ilha, com conferência de acabamento antes de sair.',
  },
  {
    icon: Truck,
    title: 'Receba em São Luís',
    desc: 'Entrega local por motoboy ou retirada combinada — você acompanha tudo pelo WhatsApp.',
  },
];

export function HowItWorks() {
  return (
    <section id="como-funciona" className="section section--tight">
      <div className="container">
        <div className="section-header" style={{ textAlign: 'center', alignItems: 'center' }} data-reveal="">
          <span className="mono-eyebrow">
            <span className="brand-stripe" aria-hidden="true" />
            COMO FUNCIONA
          </span>
          <h2 className="section-heading" style={{ marginTop: 8 }}>
            Da ideia à sua mão <em>em 3 passos.</em>
          </h2>
        </div>

        <ol className="steps-grid">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <li
                key={step.title}
                className="step-card liquid-glass-tile"
                data-reveal=""
                style={{ '--reveal-delay': `${idx * 90}ms` } as React.CSSProperties}
              >
                <span className="step-card__num">{String(idx + 1).padStart(2, '0')}</span>
                <span className="step-card__icon">
                  <Icon size={22} />
                </span>
                <h3 className="step-card__title">{step.title}</h3>
                <p className="step-card__desc">{step.desc}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ==========================================================================
   Chamada final — Sob medida + Instagram @nex3d.oficial
   ========================================================================== */
interface FinalCtaProps {
  mosaicImages: string[];
}

export function FinalCta({ mosaicImages }: FinalCtaProps) {
  return (
    <section id="fale-com-a-gente" className="section section--tight">
      <div className="container final-cta-grid">
        <div className="final-cta-card" data-reveal="">
          <span className="final-cta-card__stripe final-cta-card__stripe--a" aria-hidden="true" />
          <span className="final-cta-card__stripe final-cta-card__stripe--b" aria-hidden="true" />
          <img
            src="/assets/brand/nex3d-mark-white.webp"
            alt=""
            aria-hidden="true"
            className="final-cta-card__watermark"
          />
          <span className="final-cta-card__eyebrow">
            <Wand2 size={14} /> SOB MEDIDA
          </span>
          <h2 className="final-cta-card__title">Tem uma ideia? <em>A gente imprime.</em></h2>
          <p className="final-cta-card__desc">
            Presente personalizado, peça de reposição, chaveiro da sua marca ou aquele objeto que só
            existe na sua cabeça. Mande a ideia, foto ou arquivo na nossa DM do Instagram e receba o
            orçamento.
          </p>
          <div className="final-cta-card__actions">
            <a
              href={STORE_CONFIG.instagramDmUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="final-cta-btn final-cta-btn--light ripple-host"
              onClick={(e) => {
                spawnGlassRipple(e);
                hapticTap(10);
              }}
            >
              <MessageCircle size={17} />
              Pedir orçamento na DM
              <ArrowRight size={17} />
            </a>
          </div>
        </div>

        <a
          href={STORE_CONFIG.instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="insta-card liquid-glass-card"
          data-reveal=""
          style={{ '--reveal-delay': '90ms' } as React.CSSProperties}
        >
          <div className="insta-card__head">
            <img src="/assets/brand/nex3d-tile.png" alt="" className="insta-card__avatar" />
            <div>
              <strong>{STORE_CONFIG.instagramHandle}</strong>
              <span>Bastidores da impressão e lançamentos</span>
            </div>
          </div>
          <div className="insta-card__mosaic">
            {mosaicImages.slice(0, 4).map((src) => (
              <img key={src} src={src} alt="" loading="lazy" decoding="async" />
            ))}
          </div>
          <span className="insta-card__cta">
            <Instagram size={17} />
            Seguir no Instagram
          </span>
        </a>
      </div>
    </section>
  );
}

/* ==========================================================================
   Cupom de boas-vindas — aparece 1x por aparelho, discreto e fácil de fechar
   ========================================================================== */
const WELCOME_KEY = 'nex3d_welcome_coupon_v1';
const WELCOME_CODE = 'BEMVINDO';

interface WelcomeCouponProps {
  enabled: boolean;
  onNotify: (msg: string) => void;
}

export function WelcomeCoupon({ enabled, onNotify }: WelcomeCouponProps) {
  const [open, setOpen] = useState(false);
  const presence = useAnimatedPresence(open, 340);
  const rule = STORE_CONFIG.coupons[WELCOME_CODE];

  useEffect(() => {
    if (!enabled || !rule) return;
    try {
      if (localStorage.getItem(WELCOME_KEY)) return;
    } catch {
      return;
    }

    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      setOpen(true);
      cleanup();
    };
    // Altura da página medida no máximo 1x por segundo: ler scrollHeight a cada
    // evento de rolagem forçava o navegador a recalcular o layout no meio do gesto.
    let scrollable = 1;
    let measuredAt = -Infinity;
    const onScroll = () => {
      const now = performance.now();
      if (now - measuredAt > 1000) {
        scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        measuredAt = now;
      }
      if (window.scrollY / scrollable > 0.22) show();
    };
    const timer = window.setTimeout(show, 14000);
    window.addEventListener('scroll', onScroll, { passive: true });
    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    }
    return cleanup;
  }, [enabled, rule]);

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(WELCOME_KEY, String(Date.now()));
    } catch {
      // ignora
    }
  }

  async function copyCode() {
    hapticTap([10, 20, 10]);
    try {
      await navigator.clipboard.writeText(WELCOME_CODE);
      onNotify(`Cupom ${WELCOME_CODE} copiado! Cole na sacola para ganhar o desconto.`);
    } catch {
      onNotify(`Use o cupom ${WELCOME_CODE} na sacola para ganhar o desconto.`);
    }
    dismiss();
  }

  if (!presence.rendered || !rule) return null;

  return (
    <aside
      className="welcome-coupon liquid-glass-sheet"
      data-state={presence.phase}
      role="dialog"
      aria-label="Cupom de primeira compra"
    >
      <button type="button" className="welcome-coupon__close" onClick={dismiss} aria-label="Fechar">
        <X size={16} />
      </button>
      <span className="welcome-coupon__icon">
        <Gift size={20} />
      </span>
      <div className="welcome-coupon__text">
        <strong>Primeira compra na NEX3D?</strong>
        <span>
          Ganhe <b>{Math.round(rule.discountRate * 100)}% OFF</b> com o cupom
        </span>
      </div>
      <button type="button" className="welcome-coupon__code ripple-host" onClick={(e) => { spawnGlassRipple(e); copyCode(); }}>
        <span>{WELCOME_CODE}</span>
        <Copy size={14} />
      </button>
    </aside>
  );
}
