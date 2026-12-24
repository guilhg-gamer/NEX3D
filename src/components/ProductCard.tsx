import { useState } from 'react';
import { Box, Check, Clock, Eye, Heart, Plus, ShoppingBag } from 'lucide-react';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import type { FilamentColor, Product } from '../types';
import { formatBRL, getInstallmentText, getPixPrice } from '../utils/format';
import { isStoreOpen } from '../utils/launch';
import { getDiscountPercent } from './ConversionSections';
import { LiquidGlass } from './LiquidGlass';

interface ProductCardProps {
  product: Product;
  index?: number;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onOpenDetails: (product: Product, initialColor: FilamentColor) => void;
  onQuickAdd: (product: Product, color: FilamentColor) => void;
}

export function ProductCard({
  product,
  index = 0,
  isWishlisted,
  onToggleWishlist,
  onOpenDetails,
  onQuickAdd,
}: ProductCardProps) {
  const [selectedColor, setSelectedColor] = useState<FilamentColor>(product.colors[0]);
  const [justAdded, setJustAdded] = useState(false);
  const pixPrice = getPixPrice(product.price);
  const discount = getDiscountPercent(product);

  function triggerQuickAdd(e?: React.MouseEvent<HTMLElement>) {
    if (e) spawnGlassRipple(e);
    hapticTap([10, 22, 12]);
    onQuickAdd(product, selectedColor);
    if (!isStoreOpen()) return;
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 950);
  }

  return (
    <article data-glass-host=""
      className="product-card liquid-glass-card"
      data-reveal=""
      style={{ '--reveal-delay': `${Math.min((index % 4) * 65, 220)}ms` } as React.CSSProperties}
    ><LiquidGlass kind="cartao" />
      <div
        className={`product-card__media ${product.stage ? 'palco-mini' : ''}`}
        style={product.stage && { backgroundColor: product.stage.background }}
        onClick={() => onOpenDetails(product, selectedColor)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenDetails(product, selectedColor);
          }
        }}
        aria-label={`Ver detalhes de ${product.name}`}
      >
        <img
          src={product.stage?.cutout ?? product.image}
          alt={product.name}
          className="product-card__img"
          loading="lazy"
          decoding="async"
        />

        <div className="product-card__top-bar">
          {product.badge ? (
            <span data-glass-host=""
              className={`product-badge ${
                product.badge === 'Exclusivo' || product.badge === 'Novo'
                  ? 'product-badge--blue'
                  : ''
              }`}
            ><LiquidGlass kind="painel" />
              {product.badge}
            </span>
          ) : (
            <span />
          )}

          <button
            type="button"
            className={`wish-btn ${isWishlisted ? 'wish-btn--active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              hapticTap(8);
              onToggleWishlist(product.id);
            }}
            aria-label={isWishlisted ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
            data-glass-host=""
          >
            <LiquidGlass kind="lente" />
            <Heart size={16} fill={isWishlisted ? 'currentColor' : 'none'} />
          </button>
        </div>

        {discount && <span className="discount-chip discount-chip--card">-{discount}%</span>}

        {product.model3d && (
          <span className="product-badge-3d" aria-hidden="true">
            <Box size={11} />
            3D
          </span>
        )}

        <div className="product-card__quick-desktop">
          <button data-glass-host=""
            type="button"
            className={`btn btn--primary btn--sm ripple-host ${justAdded ? 'is-added' : ''}`}
            style={{ flex: 1 }}
            onClick={(e) => {
              e.stopPropagation();
              triggerQuickAdd(e);
            }}
          ><LiquidGlass kind="cor" />
            {justAdded ? (
              <>
                <Check size={15} strokeWidth={2.6} />
                Adicionado
              </>
            ) : (
              <>
                <Plus size={15} />
                Adicionar
              </>
            )}
          </button>
          <button data-glass-host=""
            type="button"
            className="btn btn--outline btn--sm liquid-glass-pill"
            style={{ padding: '0 12px', color: '#FFFFFF' }}
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails(product, selectedColor);
            }}
            aria-label="Inspecionar peça"
          ><LiquidGlass kind="lente" />
            <Eye size={16} />
          </button>
        </div>
      </div>

      <div className="product-card__body">
        <div className="product-card__meta-row">
          <span className="product-card__meta-spec">
            {product.material} · {product.layerHeight}
          </span>
        </div>

        <h3
          className="product-card__title"
          onClick={() => onOpenDetails(product, selectedColor)}
        >
          {product.name}
        </h3>

        <p className="product-card__subtitle">{product.subtitle}</p>

        <span className="product-card__lead">
          <Clock size={12} />
          Pronto em {product.leadTimeDays}
        </span>

        <div className="swatch-row" role="group" aria-label={`Cores de ${product.name}`}>
          {product.colors.map((color) => {
            const active = color.id === selectedColor.id;
            return (
              <button
                key={color.id}
                type="button"
                className={`swatch-dot ${active ? 'swatch-dot--active' : ''}`}
                style={{
                  backgroundColor: color.hex,
                  borderColor: color.borderHex ?? 'rgba(255,255,255,0.22)',
                }}
                onClick={() => {
                  hapticTap(7);
                  setSelectedColor(color);
                }}
                title={`${color.name} (${color.finish})`}
                aria-label={`Selecionar cor ${color.name}`}
                aria-pressed={active}
              />
            );
          })}
          <span key={selectedColor.id} className="swatch-selected-name anim-fade-soft">
            {selectedColor.name}
          </span>
        </div>

        <div className="product-card__footer">
          <div className="price-block">
            {product.compareAtPrice && (
              <span className="price-block__compare">
                {formatBRL(product.compareAtPrice)}
              </span>
            )}
            <div className="price-block__row">
              <span className="price-block__current">{formatBRL(product.price)}</span>
            </div>
            <span className="price-block__pix">
              <strong>{formatBRL(pixPrice)}</strong> no Pix
            </span>
            <span className="price-block__installment">
              {getInstallmentText(product.price)}
            </span>
          </div>

          <button data-glass-host=""
            type="button"
            className={`btn btn--primary btn--sm product-card__mobile-add ripple-host ${justAdded ? 'is-added' : ''}`}
            onClick={(e) => triggerQuickAdd(e)}
          ><LiquidGlass kind="cor" />
            {justAdded ? (
              <>
                <Check size={15} strokeWidth={2.6} />
                Adicionado
              </>
            ) : (
              <>
                <ShoppingBag size={15} />
                Adicionar
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
