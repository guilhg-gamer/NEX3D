import { Heart, Search, ShoppingBag, User } from 'lucide-react';
import { usePulseOnChange } from '../hooks/useAnimatedPresence';
import { hapticTap, useScrollProgressBar } from '../hooks/useAndroidUX';
import type { UserProfile } from '../services/api';
import { STORE_CONFIG } from '../data/storeConfig';
import { BarraDeVidro } from './BarraDeVidro';

interface HeaderProps {
  user: UserProfile | null;
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenSearch: () => void;
  onOpenWishlist: () => void;
  onOpenAuth: () => void;
  /** abre a página só com o catálogo (/catalogo) */
  onOpenCatalog: () => void;
  /** volta para a página inicial e rola até a âncora (ex.: '#materiais') */
  onGoHome: (anchor: string) => void;
  /** está na página do catálogo (destaca o link no menu) */
  onCatalogPage?: boolean;
  /** está fora da home: as âncoras precisam voltar para ela */
  awayFromHome?: boolean;
}

export function Header({
  user,
  cartCount,
  wishlistCount,
  onOpenCart,
  onOpenSearch,
  onOpenWishlist,
  onOpenAuth,
  onOpenCatalog,
  onGoHome,
  onCatalogPage = false,
  awayFromHome = false,
}: HeaderProps) {
  const cartPulsing = usePulseOnChange(cartCount);
  const wishPulsing = usePulseOnChange(wishlistCount);
  const progressBarRef = useScrollProgressBar();
  const firstName = user ? user.name.split(' ')[0] : null;

  // cliques normais trocam de página sem recarregar; Ctrl/⌘+clique segue o link de verdade
  const plainClick = (e: React.MouseEvent) =>
    e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

  const openCatalog = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    hapticTap(8);
    onOpenCatalog();
  };

  const homeAnchor = (anchor: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!awayFromHome || !plainClick(e)) return;
    e.preventDefault();
    onGoHome(anchor);
  };

  return (
    <header className="floating-header-wrap">
      <div className="floating-header liquid-glass" data-glass-skip="">
        <BarraDeVidro />
        {/* Barra luminosa de progresso de leitura integrada ao vidro */}
        <span
          ref={progressBarRef}
          className="header-scroll-progress"
          aria-hidden="true"
        />

        <a href="/#topo" onClick={homeAnchor('#topo')} className="floating-brand" aria-label="NEX3D — Página inicial">
          <img
            src="/assets/brand/nex3d-tile.png"
            alt=""
            aria-hidden="true"
            className="floating-brand__rounded-icon"
          />
          <img
            src="/assets/brand/nex3d-wordmark.webp"
            alt="NEX3D"
            className="floating-brand__wordmark-img"
          />
        </a>

        <nav className="floating-nav" aria-label="Navegação principal">
          <a href="/#destaques" onClick={homeAnchor('#destaques')} className="floating-nav__link">
            <span className="toque-vidro" aria-hidden="true" />
            Destaques
          </a>
          <a
            href="/catalogo"
            onClick={openCatalog}
            className={`floating-nav__link ${onCatalogPage ? 'floating-nav__link--active' : ''}`}
            aria-current={onCatalogPage ? 'page' : undefined}
          >
            <span className="toque-vidro" aria-hidden="true" />
            Catálogo
          </a>
          <a
            href={STORE_CONFIG.instagramDmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="floating-nav__link"
            title="Pedir orçamento na DM do Instagram"
          >
            <span className="toque-vidro" aria-hidden="true" />
            Orçar 3D
          </a>
        </nav>

        <div className="floating-actions">
          <button
            type="button"
            className="floating-icon-btn"
            onClick={() => {
              hapticTap(8);
              onOpenSearch();
            }}
            aria-label="Buscar peças 3D"
            title="Buscar (Ctrl+K)"
          >
            <span className="toque-vidro" aria-hidden="true" />
            <Search size={17} />
          </button>

          <button
            type="button"
            className={`floating-icon-btn floating-icon-btn--desktop ${wishPulsing ? 'anim-pop' : ''}`}
            onClick={() => {
              hapticTap(8);
              onOpenWishlist();
            }}
            aria-label={`Favoritos (${wishlistCount})`}
            title="Favoritos"
          >
            <span className="toque-vidro" aria-hidden="true" />
            <Heart size={17} />
            {wishlistCount > 0 && <span className="badge-dot">{wishlistCount}</span>}
          </button>

          <button
            type="button"
            className={`floating-account-btn ${user ? 'floating-account-btn--logged' : ''}`}
            onClick={() => {
              hapticTap(8);
              onOpenAuth();
            }}
            aria-label={user ? `Conta de ${user.name}` : 'Entrar ou criar conta'}
          >
            <span className="toque-vidro" aria-hidden="true" />
            <User size={16} />
            <span className="floating-account-btn__label">
              {firstName ?? 'Entrar'}
            </span>
            {user && <span className="account-online-dot" aria-hidden="true" />}
          </button>

          <button
            type="button"
            className={`floating-bag-btn ${cartPulsing ? 'anim-bag-pop' : ''}`}
            onClick={() => {
              hapticTap(10);
              onOpenCart();
            }}
            aria-label={`Abrir sacola (${cartCount} itens)`}
          >
            <span className="toque-vidro" aria-hidden="true" />
            <ShoppingBag size={16} />
            <span className="floating-bag-btn__count">{cartCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
