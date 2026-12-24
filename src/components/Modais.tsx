import { useEffect, useState } from 'react';
import { Heart, Search, X } from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { useSwipeDownToClose } from '../hooks/useAndroidUX';
import type { FilamentColor, Product } from '../types';
import { formatBRL, getPixPrice } from '../utils/format';
import { LiquidGlass } from './LiquidGlass';

/* -------------------- Modal de Busca (Ctrl+K) com Animação Suave -------------------- */
export function SearchModal({
  open,
  products,
  onClose,
  onSelectProduct,
}: {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onSelectProduct: (p: Product, c: FilamentColor) => void;
}) {
  const { rendered, phase } = useAnimatedPresence(open, 340);
  const { handlers: swipeHandlers, dragStyle } = useSwipeDownToClose(onClose);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!rendered) return null;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.material.toLowerCase().includes(q) ||
          p.categoryLabel.toLowerCase().includes(q)
      )
    : products.slice(0, 5);

  return (
    <div
      className="backdrop"
      data-state={phase}
      role="dialog"
      aria-modal="true"
      aria-label="Buscar na loja"
      onClick={onClose}
    >
      <div
        className="sheet-modal sheet-modal--narrow liquid-glass-sheet"
        data-state={phase}
        style={dragStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-drag-zone" {...swipeHandlers}>
          <div className="sheet-handle" />
        </div>
        <div className="sheet-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
            <Search size={18} color="#00AEFF" />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar peça"
              aria-label="Buscar peça"
              style={{
                width: '100%',
                border: 'none',
                outline: 'none',
                fontSize: '0.98rem',
                background: 'transparent',
                color: 'var(--ink-primary)',
              }}
            />
          </div>
          <button type="button" className="wish-btn" onClick={onClose} aria-label="Fechar busca">
            <X size={18} />
          </button>
        </div>

        <div className="sheet-body" style={{ padding: 14 }}>
          {filtered.length === 0 ? (
            <p style={{ textAlign: 'center', padding: 28, color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
              Nenhuma peça encontrada para “{query}”. Você pode orçar uma peça exclusiva na nossa DM do Instagram.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filtered.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="liquid-glass-tile search-row-btn"
                  onClick={() => {
                    onSelectProduct(p, p.colors[0]);
                    onClose();
                  }}
                >
                  <img
                    src={p.image}
                    alt={p.name}
                    style={{
                      width: 54,
                      height: 54,
                      borderRadius: 10,
                      objectFit: 'cover',
                      background: 'var(--bg-studio)',
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.92rem' }}>
                      {p.name}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                      {p.material} · {p.categoryLabel}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{formatBRL(p.price)}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--success)', fontWeight: 600 }}>
                      {formatBRL(getPixPrice(p.price))} Pix
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------- Modal de Favoritos com Animação Suave -------------------- */
export function WishlistModal({
  open,
  products,
  onClose,
  onRemove,
  onSelectProduct,
}: {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onRemove: (id: string) => void;
  onSelectProduct: (p: Product, c: FilamentColor) => void;
}) {
  const { rendered, phase } = useAnimatedPresence(open, 340);
  const { handlers: swipeHandlers, dragStyle } = useSwipeDownToClose(onClose);
  if (!rendered) return null;

  return (
    <div
      className="backdrop"
      data-state={phase}
      role="dialog"
      aria-modal="true"
      aria-label="Peças favoritas"
      onClick={onClose}
    >
      <div
        className="sheet-modal sheet-modal--narrow liquid-glass-sheet"
        data-state={phase}
        style={dragStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-drag-zone" {...swipeHandlers}>
          <div className="sheet-handle" />
          <div className="sheet-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Heart size={18} color="#F87171" fill="#F87171" />
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.08rem' }}>
                Favoritos ({products.length})
              </h2>
            </div>
            <button type="button" className="wish-btn" onClick={onClose} aria-label="Fechar favoritos">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="sheet-body">
          {products.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--ink-muted)' }}>
              Toque no coração das peças que você curtiu para salvá-las aqui.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {products.map((p) => (
                <div
                  key={p.id}
                  className="liquid-glass-tile"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 10,
                    borderRadius: 'var(--radius-md)',
                  }}
                >
                  <img
                    src={p.image}
                    alt={p.name}
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 10,
                      objectFit: 'cover',
                      background: 'var(--bg-studio)',
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.92rem' }}>
                      {p.name}
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--nex-cyan)', marginTop: 2 }}>
                      {formatBRL(p.price)}
                    </div>
                  </div>
                  <button data-glass-host=""
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      onSelectProduct(p, p.colors[0]);
                      onClose();
                    }}
                  ><LiquidGlass kind="cor" />
                    Ver
                  </button>
                  <button
                    type="button"
                    className="wish-btn"
                    onClick={() => onRemove(p.id)}
                    aria-label="Remover favorito"
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
