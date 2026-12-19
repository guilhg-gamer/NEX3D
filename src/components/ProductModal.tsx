import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Box,
  Check,
  Clock,
  Heart,
  Image as ImageIcon,
  Layers,
  Loader2,
  ShoppingBag,
  Star,
  Weight,
  X,
} from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { hapticTap, useSwipeDownToClose } from '../hooks/useAndroidUX';
import type { FilamentColor, PrintFinishOption, Product, ProductSize } from '../types';
import { formatBRL, getInstallmentText, getPixPrice } from '../utils/format';

const ProductViewer3D = lazy(() => import('./ProductViewer3D'));

interface ProductModalProps {
  product: Product | null;
  initialColor?: FilamentColor;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onClose: () => void;
  onAddToCart: (
    product: Product,
    color: FilamentColor,
    size: ProductSize,
    finish: PrintFinishOption,
    quantity: number
  ) => void;
}

export function ProductModal({
  product,
  initialColor,
  isWishlisted,
  onToggleWishlist,
  onClose,
  onAddToCart,
}: ProductModalProps) {
  const { rendered, phase } = useAnimatedPresence(Boolean(product), 360);
  const { handlers: swipeHandlers, dragStyle } = useSwipeDownToClose(onClose);
  const [cachedProduct, setCachedProduct] = useState<Product | null>(product);
  const [selectedColor, setSelectedColor] = useState<FilamentColor | null>(null);
  const [selectedSize, setSelectedSize] = useState<ProductSize | null>(null);
  const [selectedFinish, setSelectedFinish] = useState<PrintFinishOption | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [viewMode, setViewMode] = useState<'photo' | '3d'>('photo');

  useEffect(() => {
    if (!product) return;
    setCachedProduct(product);
    setSelectedColor(initialColor ?? product.colors[0]);
    setSelectedSize(product.sizes[1] ?? product.sizes[0]);
    setSelectedFinish(product.finishes[0]);
    setQuantity(1);
    setViewMode('photo');
  }, [product, initialColor]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [product, onClose]);

  const active = product ?? cachedProduct;
  if (!rendered || !active || !selectedColor || !selectedSize || !selectedFinish) return null;

  const unitPrice = Math.max(
    1,
    active.price + selectedSize.priceDelta + selectedFinish.priceDelta
  );
  const totalPrice = unitPrice * quantity;
  const pixTotal = getPixPrice(totalPrice);

  return (
    <div
      className="backdrop"
      data-state={phase}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-modal-title"
      onClick={onClose}
    >
      <div
        className="sheet-modal liquid-glass-sheet"
        data-state={phase}
        style={dragStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-drag-zone" {...swipeHandlers}>
          <div className="sheet-handle" />
          <div className="sheet-header">
            <div>
              <span className="mono-eyebrow">
                {active.sku} · {active.categoryLabel}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className={`wish-btn ${isWishlisted ? 'wish-btn--active' : ''}`}
                onClick={() => {
                  hapticTap(8);
                  onToggleWishlist(active.id);
                }}
                aria-label="Salvar nos favoritos"
              >
                <Heart size={16} fill={isWishlisted ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                className="wish-btn"
                onClick={onClose}
                aria-label="Fechar detalhes do produto"
              >
                <X size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="sheet-body">
          <div className="pdp-grid">
            <div>
              <div className="pdp-image-box">
                {viewMode === '3d' && active.model3d ? (
                  <Suspense
                    fallback={
                      <div className="viewer3d__overlay">
                        <Loader2 size={26} className="spin" color="#00AEFF" />
                        <span>Carregando visualizador 3D...</span>
                      </div>
                    }
                  >
                    <ProductViewer3D
                      modelUrl={active.model3d}
                      productName={active.name}
                      onFallbackToPhoto={() => setViewMode('photo')}
                    />
                  </Suspense>
                ) : (
                  <img src={active.image} alt={active.name} decoding="async" />
                )}

                {active.model3d && (
                  <div className="pdp-view-toggle" role="tablist" aria-label="Modo de visualização">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === 'photo'}
                      className={`pdp-view-toggle__btn ${viewMode === 'photo' ? 'pdp-view-toggle__btn--active' : ''}`}
                      onClick={() => {
                        hapticTap(7);
                        setViewMode('photo');
                      }}
                    >
                      <ImageIcon size={13} />
                      Foto real
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewMode === '3d'}
                      className={`pdp-view-toggle__btn ${viewMode === '3d' ? 'pdp-view-toggle__btn--active' : ''}`}
                      onClick={() => {
                        hapticTap(10);
                        setViewMode('3d');
                      }}
                    >
                      <Box size={13} />
                      Ver em 3D
                    </button>
                  </div>
                )}
              </div>

              <div className="pdp-specs-grid">
                <div className="pdp-spec-pill liquid-glass-tile">
                  <div className="pdp-spec-pill__label">Material</div>
                  <div className="pdp-spec-pill__val">{active.material}</div>
                </div>
                <div className="pdp-spec-pill liquid-glass-tile">
                  <div className="pdp-spec-pill__label">Dimensões ({selectedSize.id})</div>
                  <div key={selectedSize.id} className="pdp-spec-pill__val anim-fade-soft">
                    {selectedSize.dimensions}
                  </div>
                </div>
                <div className="pdp-spec-pill liquid-glass-tile">
                  <div className="pdp-spec-pill__label">Camada / Peso</div>
                  <div
                    className="pdp-spec-pill__val"
                    style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                  >
                    <Layers size={13} color="#00AEFF" />
                    {selectedFinish.layerHeight} ·{' '}
                    <Weight size={13} color="#7F91B3" /> {selectedSize.weightGrams}g
                  </div>
                </div>
                <div className="pdp-spec-pill liquid-glass-tile">
                  <div className="pdp-spec-pill__label">Produção Sob Demanda</div>
                  <div
                    className="pdp-spec-pill__val"
                    style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                  >
                    <Clock size={13} color="#00AEFF" />
                    {active.leadTimeDays}
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span className="product-card__rating" style={{ fontSize: '0.82rem' }}>
                    <Star size={14} fill="#F59E0B" color="#F59E0B" />
                    {active.rating.toFixed(1)}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    ({active.reviewCount} avaliações verificadas)
                  </span>
                </div>

                <h2
                  id="pdp-modal-title"
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: 'clamp(1.3rem, 2.4vw, 1.75rem)',
                    lineHeight: 1.15,
                    letterSpacing: '-0.02em',
                  }}
                >
                  {active.name}
                </h2>
                <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginTop: 8 }}>
                  {active.description}
                </p>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    marginBottom: 8,
                  }}
                >
                  <span>Cor / Filamento</span>
                  <span key={selectedColor.id} className="anim-fade-soft" style={{ color: 'var(--nex-cyan)' }}>
                    {selectedColor.name} · {selectedColor.finish}
                  </span>
                </div>
                <div className="choice-row">
                  {active.colors.map((color) => {
                    const isSelected = color.id === selectedColor.id;
                    return (
                      <button
                        key={color.id}
                        type="button"
                        className={`choice-chip ${isSelected ? 'choice-chip--active' : ''}`}
                        onClick={() => setSelectedColor(color)}
                      >
                        <span
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            backgroundColor: color.hex,
                            border: `1px solid ${color.borderHex ?? 'rgba(255,255,255,0.28)'}`,
                            flexShrink: 0,
                          }}
                        />
                        {color.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: 8 }}>
                  Tamanho / Escala
                </div>
                <div className="choice-row">
                  {active.sizes.map((size) => {
                    const isSelected = size.id === selectedSize.id;
                    return (
                      <button
                        key={size.id}
                        type="button"
                        className={`choice-chip ${isSelected ? 'choice-chip--active' : ''}`}
                        onClick={() => setSelectedSize(size)}
                      >
                        <strong>{size.id}</strong> · {size.label}
                        {size.priceDelta !== 0 && (
                          <span style={{ fontSize: '0.74rem', opacity: 0.78 }}>
                            ({size.priceDelta > 0 ? `+${formatBRL(size.priceDelta)}` : formatBRL(size.priceDelta)})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: 8 }}>
                  Resolução de Impressão
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: active.finishes.length === 1 ? '1fr' : '1fr 1fr',
                    gap: 8,
                  }}
                >
                  {active.finishes.map((fin) => {
                    const isSelected = fin.id === selectedFinish.id;
                    return (
                      <button
                        key={fin.id}
                        type="button"
                        className={`choice-chip ${isSelected ? 'choice-chip--active' : ''}`}
                        style={{
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: 3,
                          padding: '10px 12px',
                        }}
                        onClick={() => setSelectedFinish(fin)}
                      >
                        <span style={{ fontWeight: 600 }}>{fin.label}</span>
                        <span style={{ fontSize: '0.72rem', opacity: 0.78, textAlign: 'left' }}>
                          {fin.priceDelta > 0 ? `+${formatBRL(fin.priceDelta)}` : 'Incluso'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <ul
                className="liquid-glass-tile"
                style={{
                  listStyle: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.82rem',
                  color: 'var(--ink-secondary)',
                }}
              >
                {active.highlights.map((item) => (
                  <li key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <Check size={15} color="#00AEFF" style={{ marginTop: 2, flexShrink: 0 }} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="sheet-footer">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                <span
                  key={totalPrice}
                  className="anim-fade-soft"
                  style={{
                    fontFamily: 'var(--font-brand)',
                    fontSize: '1.16rem',
                    fontWeight: 800,
                  }}
                >
                  {formatBRL(totalPrice)}
                </span>
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--success)' }}>
                  {formatBRL(pixTotal)} no Pix
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                {getInstallmentText(totalPrice)}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flex: '1 1 240px',
                justifyContent: 'flex-end',
              }}
            >
              <div className="qty-stepper" aria-label="Quantidade">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Diminuir quantidade"
                >
                  −
                </button>
                <span key={quantity} className="anim-fade-soft">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Aumentar quantidade"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                className="btn btn--primary"
                style={{ flex: 1, maxWidth: 280 }}
                onClick={() => {
                  onAddToCart(active, selectedColor, selectedSize, selectedFinish, quantity);
                  onClose();
                }}
              >
                <ShoppingBag size={17} />
                Adicionar à Sacola
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
