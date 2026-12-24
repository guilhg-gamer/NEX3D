import {
  ArrowRight,
  QrCode,
  Truck,
  Wand2,
} from 'lucide-react';
import { STORE_CONFIG } from '../data/storeConfig';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import { BotaoDeFogo, Foguinho } from './BotaoDeFogo';
import { LiquidGlass } from './LiquidGlass';
import type { FilamentColor, Product } from '../types';
import { HeroPrint } from './HeroPrint';
import { Vitrine } from './Vitrine';
import { isStoreOpen } from '../utils/launch';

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
              <BotaoDeFogo href="#destaques" className="hero-cta hero-cta--solid" onClick={() => hapticTap(10)}>
                <span className="hero-cta__icon hero-cta__icon--fogo" aria-hidden="true">
                  <Foguinho />
                </span>
                <span className="hero-cta__label">Ver os destaques</span>
                <span className="hero-cta__go">
                  <ArrowRight size={16} strokeWidth={2.6} className="hero-cta__arrow" />
                </span>
              </BotaoDeFogo>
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
