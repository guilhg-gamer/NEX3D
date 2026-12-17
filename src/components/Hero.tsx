import { useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Check,
  CreditCard,
  Flame,
  Layers,
  MapPin,
  Palette,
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

interface HeroProps {
  featuredProduct: Product;
  peekProducts: Product[];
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
  'ENVIE SEU .STL SOB MEDIDA',
];

const revealDelay = (ms: number) => ({ '--reveal-delay': `${ms}ms` }) as React.CSSProperties;

export function Hero({
  featuredProduct,
  peekProducts,
  ratingAverage,
  reviewTotal,
  onSelectFeatured,
  onQuickAddFeatured,
}: HeroProps) {
  const [justAdded, setJustAdded] = useState(false);
  const pixPrice = getPixPrice(featuredProduct.price);

  function handleLaunchAdd(e: React.MouseEvent<HTMLButtonElement>) {
    spawnGlassRipple(e);
    hapticTap([12, 24, 14]);
    onQuickAddFeatured(featuredProduct, featuredProduct.colors[0]);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1100);
  }

  return (
    <>
      {/* 1. ABERTURA — FOTO DE ESTÚDIO + VIDRO LÍQUIDO */}
      <section id="topo" className="hero">
        <div className="hero__media" aria-hidden="true">
          <img
            className="hero__img"
            src="/images/hero-studio.webp"
            alt=""
            fetchPriority="high"
            decoding="async"
          />
          <span className="hero__layers" />
          <span className="hero__shade" />
          <span className="hero__scan" />
        </div>

        <div className="container hero__inner">
          <div className="hero__copy">
            <div className="hero__eyebrow liquid-glass-pill anim-hero-in" style={{ animationDelay: '60ms' }}>
              <span className="hero__live-dot" aria-hidden="true" />
              <MapPin size={13} />
              <span>São Luís, MA · Impressão 3D</span>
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
                <Flame size={18} strokeWidth={2.2} />
                <span>Ver os mais vendidos</span>
                <ArrowRight size={17} className="hero-cta__arrow" />
              </a>
              <a
                href="#sob-medida"
                className="hero-cta hero-cta--glass liquid-glass ripple-host"
                onClick={(e) => {
                  spawnGlassRipple(e);
                  hapticTap(8);
                }}
              >
                <Wand2 size={18} strokeWidth={2.2} />
                <span>Criar peça sob medida</span>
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

        {/* Etiquetas de vidro flutuando sobre a cena */}
        <div className="hero__peeks">
          {peekProducts.slice(0, 2).map((product, idx) => (
            <button
              key={product.id}
              type="button"
              className={`hero-peek hero-peek--${idx === 0 ? 'a' : 'b'} liquid-glass`}
              onClick={(e) => {
                spawnGlassRipple(e);
                hapticTap(10);
                onSelectFeatured(product);
              }}
              aria-label={`Ver ${product.name}`}
            >
              <span className="hero-peek__img">
                <img src={product.image} alt="" decoding="async" />
              </span>
              <span className="hero-peek__info">
                <span className="hero-peek__name">{product.name.split(' ').slice(-2).join(' ')}</span>
                <span className="hero-peek__price">{formatBRL(getPixPrice(product.price))}</span>
                <span className="hero-peek__pix">no Pix</span>
              </span>
              <ArrowRight size={15} className="hero-peek__go" aria-hidden="true" />
            </button>
          ))}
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

            <div className="launch-pill">
              <span className="launch-pill__dot" aria-hidden="true" />
              RECÉM-SAÍDA DA IMPRESSORA · {featuredProduct.layerHeight}
            </div>

            <p className="launch-desc">
              {featuredProduct.subtitle}. Produzida camada por camada em{' '}
              {featuredProduct.material} de acabamento fosco mineral, com base pesada antiderrapante
              e cabo têxtil bivolt.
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
                Ver detalhes & cores
              </button>
            </div>

            <a href="#catalogo" className="launch-scroll-cue">
              <ArrowDown size={14} />
              <span>Logo abaixo: os mais vendidos, categorias e o catálogo completo.</span>
            </a>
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
              src="/images/launch-spotlight.webp"
              alt="Luminária Escultural AURA 01 acesa em estúdio escuro NEX3D"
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
                LED 2700K INCLUSO
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. FAIXA CINÉTICA + GARANTIAS */}
      <div className="marquee-strip" aria-hidden="true">
        <div className="marquee-strip__track">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={idx} className="marquee-strip__item">
              <span className="marquee-strip__dot" />
              {item}
            </span>
          ))}
        </div>
      </div>

      <div className="trust-strip">
        <div className="container trust-strip__grid">
          <div className="trust-item liquid-glass-tile" data-reveal="" style={revealDelay(0)}>
            <span className="trust-item__icon trust-item__icon--green">
              <QrCode size={19} />
            </span>
            <div>
              <div className="trust-item__title">
                {Math.round(STORE_CONFIG.pixDiscountRate * 100)}% OFF no Pix
              </div>
              <div className="trust-item__desc">Desconto automático</div>
            </div>
          </div>
          <div className="trust-item liquid-glass-tile" data-reveal="" style={revealDelay(70)}>
            <span className="trust-item__icon">
              <CreditCard size={19} />
            </span>
            <div>
              <div className="trust-item__title">Até {STORE_CONFIG.maxInstallments}x sem juros</div>
              <div className="trust-item__desc">Crédito ou débito</div>
            </div>
          </div>
          <div className="trust-item liquid-glass-tile" data-reveal="" style={revealDelay(140)}>
            <span className="trust-item__icon">
              <Truck size={19} />
            </span>
            <div>
              <div className="trust-item__title">Entrega na Ilha</div>
              <div className="trust-item__desc">Motoboy ou retirada</div>
            </div>
          </div>
          <div className="trust-item liquid-glass-tile" data-reveal="" style={revealDelay(210)}>
            <span className="trust-item__icon">
              <Palette size={19} />
            </span>
            <div>
              <div className="trust-item__title">Do seu jeito</div>
              <div className="trust-item__desc">Cor, tamanho e acabamento</div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
