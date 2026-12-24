import { useEffect, useState } from 'react';
import {
  Box,
  ChevronDown,
  Grid,
  Heart,
  Home,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { FAQ_ITEMS } from '../data/products';
import { LEGAL_DOCS, type LegalRoute } from '../data/legal';
import { STORE_CONFIG } from '../data/storeConfig';
import { useAnimatedPresence, usePulseOnChange } from '../hooks/useAnimatedPresence';
import { hapticTap, useSwipeDownToClose } from '../hooks/useAndroidUX';
import type { UserProfile } from '../services/api';
import type { FilamentColor, Product } from '../types';
import { formatBRL, getPixPrice } from '../utils/format';
import { BarraDeVidro } from './BarraDeVidro';
import { LiquidGlass } from './LiquidGlass';

/* -------------------- Dúvidas (com Accordion Suave) -------------------- */
export function FaqSection() {
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  return (
    <>
      <section id="duvidas" className="section">
        <div className="container">
          <div className="faq-layout">
          <div className="section-header">
            <h2 className="section-heading">Perguntas frequentes</h2>
            <img className="faq-bicho" src="/images/bichos/cachorrinho.webp" alt="" loading="lazy" decoding="async" />
          </div>

          <div className="faq-list">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div data-glass-host=""
                  key={faq.id}
                  data-reveal=""
                  style={{ '--reveal-delay': `${Math.min(idx * 55, 220)}ms` } as React.CSSProperties}
                  className={`faq-item ${isOpen ? 'faq-item--open' : ''}`}
                ><LiquidGlass kind="cartao" />
                  <button
                    type="button"
                    className="faq-item__trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      size={18}
                      style={{
                        flexShrink: 0,
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
                        color: 'var(--ink-muted)',
                      }}
                    />
                  </button>
                  <div className="faq-item__collapse" data-open={isOpen}>
                    <div className="faq-item__collapse-inner">
                      <div className="faq-item__body">{faq.answer}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        </div>
      </section>
    </>
  );
}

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

/* -------------------- Dock Flutuante Liquid Glass para Android -------------------- */
type MobileTab = 'inicio' | 'loja';

export function MobileBottomNav({
  spyEnabled,
  spyKey,
  cartCount,
  user,
  onNavigate,
  onOpenCart,
  onOpenAuth,
  initialTab = 'inicio',
}: {
  /** aba acesa ao montar (na página do catálogo, "Loja") */
  initialTab?: MobileTab;
  /** liga o destaque automático da aba conforme a rolagem (só na home) */
  spyEnabled: boolean;
  /** muda quando o conteúdo da home muda de altura (filtros), para medir de novo */
  spyKey: string;
  cartCount: number;
  user: UserProfile | null;
  onNavigate: (anchor: string) => void;
  onOpenCart: () => void;
  onOpenAuth: () => void;
}) {
  const cartPulsing = usePulseOnChange(cartCount);
  // O estado da aba mora aqui dentro: ao rolar, só o dock redesenha
  // (antes era estado do App e a página inteira re-renderizava no meio da rolagem).
  const [activeTab, setActiveTab] = useState<MobileTab>(initialTab);

  // Destaque automático da aba ativa (rAF + posições em cache)
  useEffect(() => {
    if (!spyEnabled) return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 960px)').matches) {
      return;
    }
    // Na vitrine atual o catálogo fica em rota própria. Sem âncora, não há
    // mudança de aba por rolagem nem motivo para agendar callbacks por quadro.
    if (!document.getElementById('catalogo')) return;
    let catalogTop = Infinity;
    let ticking = false;

    const measure = () => {
      const catalogEl = document.getElementById('catalogo');
      catalogTop = catalogEl ? catalogEl.offsetTop : Infinity;
    };

    const update = () => {
      const y = window.scrollY + 260;
      const next: MobileTab = y >= catalogTop ? 'loja' : 'inicio';
      setActiveTab((prev) => (prev === next ? prev : next));
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    const onResize = () => {
      measure();
      onScroll();
    };

    measure();
    const initTimer = window.setTimeout(onResize, 350);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [spyEnabled, spyKey]);

  function go(tab: MobileTab, anchor: string) {
    setActiveTab(tab);
    onNavigate(anchor);
  }

  return (
    <nav className="mobile-bottom-nav liquid-glass" aria-label="Navegação rápida mobile" data-glass-skip="">
      <BarraDeVidro />
      <button
        type="button"
        className={`mobile-nav-btn ${activeTab === 'inicio' ? 'mobile-nav-btn--active' : ''}`}
        onClick={() => {
          hapticTap(8);
          go('inicio', '#topo');
        }}
      >
        <span className="toque-vidro" aria-hidden="true" />
        <Home size={20} />
        <span>Início</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn ${activeTab === 'loja' ? 'mobile-nav-btn--active' : ''}`}
        onClick={() => {
          hapticTap(8);
          go('loja', '#catalogo');
        }}
      >
        <span className="toque-vidro" aria-hidden="true" />
        <Grid size={20} />
        <span>Loja</span>
      </button>

      <button
        type="button"
        className="mobile-nav-btn"
        aria-label="Orçar 3D: pedir orçamento na DM do Instagram"
        onClick={() => {
          hapticTap(8);
          // o orçamento é feito na DM do Instagram
          window.open(STORE_CONFIG.instagramDmUrl, '_blank', 'noopener,noreferrer');
        }}
      >
        <span className="toque-vidro" aria-hidden="true" />
        <Box size={20} />
        <span>Orçar 3D</span>
      </button>

      <button
        type="button"
        className={`mobile-nav-btn ${cartPulsing ? 'anim-pop' : ''}`}
        onClick={() => {
          hapticTap(10);
          onOpenCart();
        }}
      >
        <span className="toque-vidro" aria-hidden="true" />
        <ShoppingBag size={20} />
        <span>Sacola</span>
        {cartCount > 0 && <span className="mobile-nav-btn__badge">{cartCount}</span>}
      </button>

      <button
        type="button"
        className="mobile-nav-btn"
        onClick={() => {
          hapticTap(8);
          onOpenAuth();
        }}
      >
        <span className="toque-vidro" aria-hidden="true" />
        <User size={20} color={user ? '#00AEFF' : undefined} />
        <span>{user ? user.name.split(' ')[0] : 'Conta'}</span>
        {user && <span className="mobile-nav-online-dot" aria-hidden="true" />}
      </button>
    </nav>
  );
}

/* -------------------- Footer Arquitetônico -------------------- */
interface FooterProps {
  /** fora da home, as âncoras (#duvidas...) precisam voltar para ela */
  awayFromHome: boolean;
  onGoHome: (anchor: string) => void;
  onOpenPage: (route: LegalRoute | '/catalogo') => void;
}

export function Footer({ awayFromHome, onGoHome, onOpenPage }: FooterProps) {
  const { company } = STORE_CONFIG;
  const plainClick = (e: React.MouseEvent) =>
    e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  const homeAnchor = (anchor: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!awayFromHome || !plainClick(e)) return;
    e.preventDefault();
    onGoHome(anchor);
  };
  const openPage = (page: LegalRoute | '/catalogo') => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    onOpenPage(page);
  };
  const identity = [company.legalName, company.taxId, company.address].filter(Boolean).join(' · ');

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <img
              src="/assets/brand/nex3d-lockup.webp"
              alt="NEX3D Logo Oficial"
              style={{ height: 76, width: 'auto', objectFit: 'contain', alignSelf: 'flex-start' }}
            />
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', maxWidth: '34ch' }}>
              {STORE_CONFIG.description}
            </p>
            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <a data-glass-host=""
                href={STORE_CONFIG.instagramDmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--primary btn--sm"
              ><LiquidGlass kind="cor" />
                <MessageCircle size={15} />
                Falar na DM
              </a>
              <a data-glass-host=""
                href={STORE_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--ghost-dark btn--sm"
              ><LiquidGlass kind="botao" />
                <Instagram size={15} />
                {STORE_CONFIG.instagramHandle}
              </a>
            </div>
          </div>

          <div>
            <div className="footer-col__title">Loja</div>
            <div className="footer-links">
              <a href="/catalogo" onClick={openPage('/catalogo')}>Toda a coleção</a>
              <a href={STORE_CONFIG.instagramDmUrl} target="_blank" rel="noopener noreferrer">Orçamento sob medida (DM)</a>
            </div>
          </div>

          <div>
            <div className="footer-col__title">Atendimento</div>
            <div className="footer-links">
              <a href="/suporte">Central de suporte</a>
              <a href="/#duvidas" onClick={homeAnchor('#duvidas')}>Perguntas frequentes</a>
              {STORE_CONFIG.email && (
                <a href={`mailto:${STORE_CONFIG.email}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Mail size={14} /> {STORE_CONFIG.email}
                </a>
              )}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={14} /> {STORE_CONFIG.location}
              </span>
            </div>
          </div>

          <div>
            <div className="footer-col__title">Pagamento e garantia</div>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
              Pix com <strong>5% off</strong>, crédito em até{' '}
              <strong>{STORE_CONFIG.maxInstallments}x sem juros</strong>, débito, pré-pago, boleto,
              Mercado Pago e garantia de reposição contra avarias no transporte.
            </p>
          </div>
        </div>

        <nav className="footer-legal" aria-label="Páginas legais">
          {LEGAL_DOCS.map((d) => (
            <a key={d.route} href={d.route} onClick={openPage(d.route)}>
              {d.label}
            </a>
          ))}
        </nav>

        {identity && <p className="footer-identity">{identity}</p>}

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} NEX3D. Ideias que ganham forma.</span>
          <span>Exclusivo em São Luís — Maranhão</span>
        </div>
      </div>
    </footer>
  );
}
