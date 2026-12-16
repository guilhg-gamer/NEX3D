import { Heart, Search, ShoppingBag, User } from 'lucide-react';
import { usePulseOnChange } from '../hooks/useAnimatedPresence';
import { hapticTap, spawnGlassRipple, useScrollProgress } from '../hooks/useAndroidUX';
import type { UserProfile } from '../services/api';

interface HeaderProps {
  user: UserProfile | null;
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenSearch: () => void;
  onOpenWishlist: () => void;
  onOpenAuth: () => void;
}

export function Header({
  user,
  cartCount,
  wishlistCount,
  onOpenCart,
  onOpenSearch,
  onOpenWishlist,
  onOpenAuth,
}: HeaderProps) {
  const cartPulsing = usePulseOnChange(cartCount);
  const wishPulsing = usePulseOnChange(wishlistCount);
  const scrollProgress = useScrollProgress();
  const firstName = user ? user.name.split(' ')[0] : null;

  return (
    <header className="floating-header-wrap">
      <div className="floating-header liquid-glass">
        {/* Barra luminosa de progresso de leitura integrada ao vidro */}
        <span
          className="header-scroll-progress"
          style={{ width: `${scrollProgress}%` }}
          aria-hidden="true"
        />

        <a href="#topo" className="floating-brand" aria-label="NEX3D — Página inicial">
          <img
            src="/assets/site-icon-rounded.png"
            alt=""
            aria-hidden="true"
            className="floating-brand__rounded-icon"
          />
          <img
            src="/assets/logo-wordmark-white.png"
            alt="NEX3D"
            className="floating-brand__wordmark-img"
          />
        </a>

        <nav className="floating-nav" aria-label="Navegação principal">
          <a href="#mais-vendidos" className="floating-nav__link">
            Mais vendidos
          </a>
          <a href="#catalogo" className="floating-nav__link">
            Catálogo
          </a>
          <a href="#sob-medida" className="floating-nav__link">
            Orçar 3D
          </a>
          <a href="#materiais" className="floating-nav__link">
            Materiais
          </a>
        </nav>

        <div className="floating-actions">
          <button
            type="button"
            className="floating-icon-btn ripple-host"
            onClick={(e) => {
              spawnGlassRipple(e);
              hapticTap(8);
              onOpenSearch();
            }}
            aria-label="Buscar peças 3D"
            title="Buscar (Ctrl+K)"
          >
            <Search size={17} />
          </button>

          <button
            type="button"
            className={`floating-icon-btn floating-icon-btn--desktop ripple-host ${wishPulsing ? 'anim-pop' : ''}`}
            onClick={(e) => {
              spawnGlassRipple(e);
              hapticTap(8);
              onOpenWishlist();
            }}
            aria-label={`Favoritos (${wishlistCount})`}
            title="Favoritos"
          >
            <Heart size={17} />
            {wishlistCount > 0 && <span className="badge-dot">{wishlistCount}</span>}
          </button>

          <button
            type="button"
            className={`floating-account-btn ripple-host ${user ? 'floating-account-btn--logged' : ''}`}
            onClick={(e) => {
              spawnGlassRipple(e);
              hapticTap(8);
              onOpenAuth();
            }}
            aria-label={user ? `Conta de ${user.name}` : 'Entrar ou criar conta'}
          >
            <User size={16} />
            <span className="floating-account-btn__label">
              {firstName ?? 'Entrar'}
            </span>
            {user && <span className="account-online-dot" aria-hidden="true" />}
          </button>

          <button
            type="button"
            className={`floating-bag-btn ripple-host ${cartPulsing ? 'anim-bag-pop' : ''}`}
            onClick={(e) => {
              spawnGlassRipple(e);
              hapticTap(10);
              onOpenCart();
            }}
            aria-label={`Abrir sacola (${cartCount} itens)`}
          >
            <ShoppingBag size={16} />
            <span className="floating-bag-btn__count">{cartCount}</span>
          </button>

          <a href="#catalogo" className="floating-menu-btn floating-menu-btn--desktop">
            Catálogo
          </a>
        </div>
      </div>
    </header>
  );
}
