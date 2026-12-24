import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Loader2, SlidersHorizontal } from 'lucide-react';
import type { AccountRoute } from './components/AccountPage';
import type { Recepcao } from './components/BoasVindas';
import {
  BestSellersRail,
  CategoryTiles,
  FinalCta,
  HowItWorks,
  WelcomeCoupon,
} from './components/ConversionSections';
import { DesenhoSecao } from './components/DesenhoSecao';
import { Header } from './components/Header';
import { LaunchNotice } from './components/LaunchNotice';
import { LiquidGlass } from './components/LiquidGlass';
import { isLegalRoute, type LegalRoute } from './data/legalRoutes';
import { isStoreOpen, LAUNCH_BLOCKED_MESSAGE } from './utils/launch';
import { Hero } from './components/Hero';
import { ProductCard } from './components/ProductCard';
import {
  Footer,
  MobileBottomNav,
  FaqSection,
} from './components/SecondaryUI';
import type { TransparentCheckoutSummary } from './components/TransparentCheckoutPage';
import { CATEGORIES, PRODUCTS } from './data/products';
import { useAnimatedPresence } from './hooks/useAnimatedPresence';
import { useGlobalScrollReveal } from './hooks/useAndroidUX';
import { api, type UserProfile } from './services/api';
import { enfeite, preguica, quandoSobrarTempo, semFalta } from './utils/preguica';
import type {
  CartItem,
  CategoryId,
  FilamentColor,
  MaterialCode,
  PrintFinishOption,
  Product,
  ProductSize,
} from './types';

// Abrem com um toque: ficam fora do primeiro carregamento e chegam assim que a página aparece.
const CatalogPage = preguica(() => import('./components/CatalogPage').then((m) => m.CatalogPage));
const LegalPage = preguica(() => import('./components/LegalPage').then((m) => m.LegalPage));
const ProductModal = preguica(() => import('./components/ProductModal').then((m) => m.ProductModal));
const CartDrawer = preguica(() => import('./components/CartDrawer').then((m) => m.CartDrawer));
const SearchModal = preguica(() => import('./components/Modais').then((m) => m.SearchModal));
const WishlistModal = preguica(() => import('./components/Modais').then((m) => m.WishlistModal));
const EXTRAS = [ProductModal, CartDrawer, SearchModal, WishlistModal, CatalogPage, LegalPage];

// A vitrine não precisa baixar nem executar os fluxos de conta e pagamento.
const AccountPage = lazy(() => semFalta(() => import('./components/AccountPage')).then(m => ({ default: m.AccountPage })));
const BoasVindas = enfeite(() => import('./components/BoasVindas').then((m) => m.BoasVindas));
const PaymentSuccessPage = lazy(() => semFalta(() => import('./components/PaymentSuccessPage')).then(m => ({ default: m.PaymentSuccessPage })));
const TransparentCheckoutPage = lazy(() => semFalta(() => import('./components/TransparentCheckoutPage')).then(m => ({ default: m.TransparentCheckoutPage })));
const DeliveryStep = lazy(() => semFalta(() => import('./components/DeliveryStep')).then(m => ({ default: m.DeliveryStep })));
const SupportPage = lazy(() => semFalta(() => import('./support/SupportPage')));

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

const CART_STORAGE_KEY = 'nex3d_cart_v1';
const WISHLIST_STORAGE_KEY = 'nex3d_wishlist_v1';
const POST_AUTH_CHECKOUT_KEY = 'nex3d_post_auth_checkout';

function loadSessionFlag(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function readResumeOrderCode(): string | null {
  try {
    const code = new URLSearchParams(window.location.search).get('pedido');
    return code && code.trim() ? code.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

type AppRoute = '/' | '/catalogo' | LegalRoute | AccountRoute | '/pagamento' | '/pagamento-concluido' | '/suporte';

function readInitialRoute(): AppRoute {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (
    path === '/catalogo' ||
    path === '/criar-conta' ||
    path === '/entrar' ||
    path === '/minha-conta' ||
    path === '/pagamento' ||
    path === '/pagamento-concluido' ||
    path === '/suporte' ||
    isLegalRoute(path)
  ) {
    return path;
  }
  return '/';
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => readInitialRoute());
  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = loadStorage<CartItem[]>(CART_STORAGE_KEY, []);
    const validIds = new Set(PRODUCTS.map((p) => p.id));
    return saved.filter((item) => item.isCustomQuote || validIds.has(item.productId));
  });
  const [wishlist, setWishlist] = useState<string[]>(() =>
    loadStorage<string[]>(WISHLIST_STORAGE_KEY, [])
  );
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [postAuthCheckout, setPostAuthCheckout] = useState<boolean>(() =>
    loadSessionFlag(POST_AUTH_CHECKOUT_KEY)
  );
  const [resumeOrderCode, setResumeOrderCode] = useState<string | null>(() =>
    readResumeOrderCode()
  );

  const setPostAuthCheckoutFlag = useCallback((value: boolean) => {
    setPostAuthCheckout(value);
    try {
      if (value) sessionStorage.setItem(POST_AUTH_CHECKOUT_KEY, '1');
      else sessionStorage.removeItem(POST_AUTH_CHECKOUT_KEY);
    } catch {
      // ignora em navegação privada restrita
    }
  }, []);

  const [category, setCategory] = useState<CategoryId>('todos');
  const [materialFilter, setMaterialFilter] = useState<MaterialCode | 'todos'>('todos');
  const [sortBy, setSortBy] = useState<SortOption>('featured');

  const [activeProduct, setActiveProduct] = useState<{
    product: Product;
    color?: FilamentColor;
  } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutSummary, setCheckoutSummary] = useState<TransparentCheckoutSummary | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string>('');
  const toastPresence = useAnimatedPresence(Boolean(toast), 320);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignora em navegação privada restrita
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // ignora
    }
  }, [wishlist]);

  // Janelas (produto, sacola, busca, favoritos): montadas depois que a página abriu,
  // ou na hora, se a pessoa tocar antes disso
  const [extras, setExtras] = useState(false);
  useEffect(
    () =>
      quandoSobrarTempo(() => {
        Promise.all(EXTRAS.map((e) => e.baixar()))
          .then(() => setExtras(true))
          .catch(() => {});
      }),
    []
  );

  // Tela de boas-vindas: só ao criar a conta ou entrar, não a cada visita
  const [welcome, setWelcome] = useState<Recepcao | null>(null);
  const closeWelcome = useCallback(() => setWelcome(null), []);
  useEffect(() => {
    if (user || (route !== '/entrar' && route !== '/criar-conta')) return;
    import('./components/BoasVindas').then((m) => m.prepararBoasVindas()).catch(() => {});
  }, [route, user]);

  // Carrega sessão autenticada do banco SQLite ao abrir o site
  useEffect(() => {
    api
      .getMe()
      .then((res) => {
        if (res.user) {
          setUser(res.user);
          if (res.wishlist.length > 0) {
            setWishlist((prev) => Array.from(new Set([...res.wishlist, ...prev])));
          }
        }
      })
      .catch(() => {
        // Silencioso se o backend estiver offline
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  // Sincroniza botão Voltar do navegador / Android com a navegação entre loja e página de conta
  useEffect(() => {
    const onPopState = () => {
      setRoute(readInitialRoute());
      setResumeOrderCode(readResumeOrderCode());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback(
    (next: AppRoute, options?: { search?: string; preserveResume?: boolean }) => {
      const targetUrl = `${next}${options?.search || ''}`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
      if (next === '/' || next === '/minha-conta') {
        setPostAuthCheckoutFlag(false);
        if (!options?.preserveResume) {
          setResumeOrderCode(null);
        }
      } else if (next !== '/pagamento' && !options?.preserveResume) {
        // Mantém resumeOrderCode se estiver trocando entre /criar-conta e /entrar vindo do checkout
      }
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [setPostAuthCheckoutFlag]
  );

  // Animações fluidas de scroll reveal (especialmente ricas no Android)
  useGlobalScrollReveal(`${route}-${category}-${materialFilter}-${sortBy}`);

  // Atalho Ctrl+K / Cmd+K para busca rápida no PC
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // (o destaque automático da aba do dock agora mora dentro do MobileBottomNav)

  const notify = useCallback((msg: string) => {
    setToastText(msg);
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  const filteredProducts = useMemo(() => {
    const list = PRODUCTS.filter((p) => {
      if (category !== 'todos' && p.category !== category) return false;
      if (materialFilter !== 'todos' && p.material !== materialFilter) return false;
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'newest') sorted.sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)));
    else sorted.sort((a, b) => a.featuredRank - b.featuredRank);
    return sorted;
  }, [category, materialFilter, sortBy]);

  const cartCount = useMemo(() => cart.reduce((acc, item) => acc + item.quantity, 0), [cart]);
  const wishlistedProducts = useMemo(
    () => PRODUCTS.filter((p) => wishlist.includes(p.id)),
    [wishlist]
  );

  // Dados de vitrine para o trilho de mais pedidos
  const bestSellers = useMemo(
    () => [...PRODUCTS].sort((a, b) => a.featuredRank - b.featuredRank).slice(0, 6),
    []
  );

  function handleSelectCategory(id: CategoryId) {
    setCategory(id);
    setMaterialFilter('todos');
    openCatalogPage();
  }

  function toggleWishlist(productId: string) {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      notify(exists ? 'Removido dos favoritos.' : 'Peça salva nos seus favoritos.');
      if (user) {
        api.syncWishlist(next).catch(() => {});
      }
      return next;
    });
  }

  function addConfiguredToCart(
    product: Product,
    color: FilamentColor,
    size: ProductSize,
    finish: PrintFinishOption,
    quantity: number
  ) {
    // antes da inauguração o site é só vitrine: nada entra na sacola
    if (!isStoreOpen()) {
      notify(LAUNCH_BLOCKED_MESSAGE);
      return;
    }
    const unitPrice = Math.max(1, product.price + size.priceDelta + finish.priceDelta);
    const cartKey = `${product.id}__${color.id}__${size.id}__${finish.id}`;

    setCart((prev) => {
      const existing = prev.find((item) => item.cartKey === cartKey);
      if (existing) {
        return prev.map((item) =>
          item.cartKey === cartKey
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      }
      return [
        ...prev,
        {
          cartKey,
          productId: product.id,
          name: product.name,
          image: product.image,
          sku: product.sku,
          unitPrice,
          quantity,
          colorName: color.name,
          colorHex: color.hex,
          sizeLabel: `${size.id} (${size.label.split(' ')[0]})`,
          finishLabel: finish.layerHeight,
          material: product.material,
        },
      ];
    });
    notify(`${product.name} (${color.name}) adicionado à sacola.`);
  }

  function quickAddProduct(product: Product, color: FilamentColor) {
    const defaultSize = product.sizes[1] ?? product.sizes[0];
    const defaultFinish = product.finishes[0];
    addConfiguredToCart(product, color, defaultSize, defaultFinish, 1);
  }

  function updateCartQty(cartKey: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeCartItem(cartKey: string) {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }

  function handleRequireAuth(
    target: '/criar-conta' | '/entrar',
    summary?: TransparentCheckoutSummary
  ) {
    if (summary) setCheckoutSummary(summary);
    setResumeOrderCode(null);
    setPostAuthCheckoutFlag(true);
    setCartOpen(false);
    navigateTo(target, { preserveResume: true });
    notify('Crie sua conta ou entre para finalizar a compra.');
  }

  function handleOpenTransparentCheckout(summary: TransparentCheckoutSummary) {
    if (cart.length === 0) return;
    if (!isStoreOpen()) {
      notify(LAUNCH_BLOCKED_MESSAGE);
      return;
    }
    if (!user) {
      handleRequireAuth('/criar-conta', summary);
      return;
    }
    setResumeOrderCode(null);
    setCheckoutSummary(summary);
    setCartOpen(false);
    navigateTo('/pagamento');
  }

  function handleResumeOrder(orderCode: string) {
    const clean = orderCode.trim().toUpperCase();
    if (!clean) return;
    if (!isStoreOpen()) {
      notify(LAUNCH_BLOCKED_MESSAGE);
      return;
    }
    setResumeOrderCode(clean);
    navigateTo('/pagamento', {
      search: `?pedido=${encodeURIComponent(clean)}`,
      preserveResume: true,
    });
  }

  function handleReorderItems(itemsToAdd: CartItem[]) {
    if (!isStoreOpen()) {
      notify(LAUNCH_BLOCKED_MESSAGE);
      return;
    }
    if (!itemsToAdd || itemsToAdd.length === 0) {
      navigateTo('/');
      setCartOpen(true);
      notify('Escolha as peças desejadas na loja para fazer um novo pedido.');
      return;
    }
    setCart((prev) => {
      const next = [...prev];
      itemsToAdd.forEach((raw, idx) => {
        const key =
          raw.cartKey ||
          `${raw.productId || raw.name || 'item'}__${raw.colorName || 'padrao'}__${raw.sizeLabel || 'M'}__${raw.finishLabel || '0.20mm'}__${idx}`;
        const normalized: CartItem = {
          ...raw,
          cartKey: key,
          quantity: Math.max(1, Number(raw.quantity) || 1),
          unitPrice: Math.max(0, Number(raw.unitPrice) || 0),
        };
        const existingIdx = next.findIndex((i) => i.cartKey === key);
        if (existingIdx >= 0) {
          // Mantém a quantidade do pedido para não duplicar caso a sacola ainda contenha os itens
          next[existingIdx] = { ...next[existingIdx], quantity: normalized.quantity };
        } else {
          next.push(normalized);
        }
      });
      return next;
    });
    setResumeOrderCode(null);
    navigateTo('/');
    setCartOpen(true);
    notify('Itens colocados na sacola! Agora você pode fazer um novo pedido.');
  }

  // Antes da inauguração a página de pagamento não abre (nem pelo link direto)
  useEffect(() => {
    if (route === '/pagamento' && !isStoreOpen()) {
      window.history.replaceState({}, '', '/');
      setRoute('/');
      setToastText(LAUNCH_BLOCKED_MESSAGE);
      setToast(LAUNCH_BLOCKED_MESSAGE);
    }
  }, [route]);

  // Bloqueia acesso direto à rota /pagamento sem conta autenticada
  useEffect(() => {
    if (route === '/pagamento' && authChecked && !user) {
      const pendingFromUrl = readResumeOrderCode();
      if (pendingFromUrl) setResumeOrderCode(pendingFromUrl);
      setPostAuthCheckoutFlag(true);
      window.history.replaceState({}, '', '/criar-conta');
      setRoute('/criar-conta');
      setToastText('Crie sua conta ou entre para finalizar a compra.');
      setToast('Crie sua conta ou entre para finalizar a compra.');
    }
  }, [route, authChecked, user, setPostAuthCheckoutFlag]);

  // Volta para a página inicial e rola até a seção pedida (espera a home montar)
  const goHomeTo = useCallback(
    (anchor: string) => {
      navigateTo('/');
      if (anchor === '#topo') return;
      // a seção pode demorar alguns quadros para existir (partes carregadas sob demanda)
      let tries = 0;
      const seek = () => {
        const el = document.querySelector(anchor);
        if (el) {
          // espera a home assentar dois quadros; se a rolagem suave for cancelada, pula direto
          window.setTimeout(() => {
            el.scrollIntoView({ behavior: 'smooth' });
            window.setTimeout(() => {
              if (window.scrollY < 40 && el.getBoundingClientRect().top > 200) {
                el.scrollIntoView();
              }
            }, 700);
          }, 120);
        } else if (tries++ < 40) {
          window.setTimeout(seek, 50);
        }
      };
      window.setTimeout(seek, 60);
    },
    [navigateTo]
  );

  const openCatalogPage = useCallback(() => navigateTo('/catalogo'), [navigateTo]);

  function handleMobileNav(anchor: string) {
    if (anchor === '#catalogo') {
      if (route === '/catalogo') window.scrollTo({ top: 0, behavior: 'smooth' });
      else openCatalogPage();
      return;
    }
    if (route !== '/') {
      goHomeTo(anchor);
      return;
    }
    const el = document.querySelector(anchor);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }

  const effectiveCheckoutSummary = useMemo<TransparentCheckoutSummary>(() => {
    if (checkoutSummary) return checkoutSummary;
    const subtotal = cart.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);
    return {
      subtotal,
      couponCode: null,
      couponDiscount: 0,
      shipping: null,
      cep: user?.cep || '',
      total: subtotal,
    };
  }, [checkoutSummary, cart, user?.cep]);

  // Compra nova sem WhatsApp ou endereço na conta: pede antes de abrir o pagamento.
  // Na retirada basta o WhatsApp; pedido retomado já tem os dados gravados nele.
  const isPickup = effectiveCheckoutSummary.shipping?.id === 'retirada-slz';
  const needsDelivery = Boolean(
    user &&
      !resumeOrderCode &&
      cart.length > 0 &&
      (!user.phone || (!isPickup && (!user.address || !user.neighborhood)))
  );

  // Filtros + grade do catálogo: usados na home (#catalogo) e na página /catalogo
  const catalogBrowser = (
    <>
    <div className="catalog-controls">
      <div className="category-rail" role="tablist" aria-label="Categorias de produtos">
        {CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button data-glass-host=""
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`cat-pill ${active ? 'cat-pill--active' : ''}`}
              onClick={() => setCategory(cat.id)}
            >{!active && <LiquidGlass kind="botao" />}
              <span>{cat.label}</span>
              <span className="cat-pill__count">{cat.countLabel}</span>
            </button>
          );
        })}
      </div>

      <div className="catalog-filters-right">
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.78rem',
            color: 'var(--ink-muted)',
          }}
        >
          <SlidersHorizontal size={14} />
        </span>
        <span data-glass-host="" className="select-wrap"><LiquidGlass kind="botao" />
          <select
            className="filter-select"
            value={materialFilter}
            onChange={(e) => setMaterialFilter(e.target.value as MaterialCode | 'todos')}
            aria-label="Filtrar por material"
          >
            <option value="todos">Todos os materiais</option>
            <option value="PLA+ Matte">PLA+ Matte</option>
            <option value="PLA Silk">PLA Silk (Dourado)</option>
          </select>
          <ChevronDown size={14} className="select-wrap__icon" aria-hidden="true" />
        </span>

        <span data-glass-host="" className="select-wrap"><LiquidGlass kind="botao" />
          <select
            className="filter-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Ordenar coleção"
          >
            <option value="featured">Destaques</option>
            <option value="price-asc">Menor preço</option>
            <option value="price-desc">Maior preço</option>
            <option value="newest">Lançamentos</option>
          </select>
          <ChevronDown size={14} className="select-wrap__icon" aria-hidden="true" />
        </span>
      </div>
    </div>

    {filteredProducts.length === 0 ? (
      <div
        style={{
          textAlign: 'center',
          padding: '56px 20px',
          background: 'var(--bg-surface)',
          borderRadius: 'var(--radius-xl)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem' }}>
          Nenhuma peça nesta combinação de filtros
        </h3>
        <p style={{ fontSize: '0.88rem', color: 'var(--ink-muted)', marginTop: 6 }}>
          Limpe o filtro de material ou explore toda a coleção NEX3D.
        </p>
        <button data-glass-host=""
          type="button"
          className="btn btn--primary btn--sm"
          style={{ marginTop: 16 }}
          onClick={() => {
            setCategory('todos');
            setMaterialFilter('todos');
          }}
        ><LiquidGlass kind="cor" />
          Mostrar todas as peças
        </button>
      </div>
    ) : (
      <div className="product-grid">
        {filteredProducts.map((product, idx) => (
          <ProductCard
            key={product.id}
            product={product}
            index={idx}
            isWishlisted={wishlist.includes(product.id)}
            onToggleWishlist={toggleWishlist}
            onOpenDetails={(p, color) => setActiveProduct({ product: p, color })}
            onQuickAdd={quickAddProduct}
          />
        ))}
      </div>
    )}
    </>
  );

  return (
    <>
      <Suspense fallback={
        <div className="account-page" role="status" aria-label="Carregando página">
          <main className="container account-page__main" style={{ justifyContent: 'center' }}>
            <Loader2 size={26} className="spin" color="#00AEFF" />
          </main>
        </div>
      }>
      {route === '/pagamento' ? (
        !authChecked || !user ? (
          <div className="account-page">
            <main className="container account-page__main">
              <div data-glass-host=""
                className="account-card liquid-glass-sheet"
                style={{ textAlign: 'center', padding: '48px 28px', marginInline: 'auto' }}
              ><LiquidGlass kind="cartao" />
                <Loader2 size={28} className="spin" color="#00AEFF" style={{ margin: '0 auto 14px' }} />
                <h2 className="account-card__title" style={{ fontSize: '1.15rem' }}>
                  Verificando sua conta...
                </h2>
                <p className="account-card__subtitle" style={{ marginTop: 6 }}>
                  É necessário estar conectado para acessar o pagamento.
                </p>
              </div>
            </main>
          </div>
        ) : needsDelivery ? (
          <DeliveryStep
            user={user}
            pickup={isPickup}
            cartCep={effectiveCheckoutSummary.cep}
            onSaved={(updated) => {
              setUser(updated);
              // o pedido usa o CEP do endereço informado, não o do cálculo de frete
              if (!isPickup) setCheckoutSummary((prev) => (prev ? { ...prev, cep: updated.cep } : prev));
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
            onBack={() => navigateTo('/')}
          />
        ) : (
          <TransparentCheckoutPage
            key={resumeOrderCode || 'new-checkout'}
            user={user}
            items={cart}
            resumeOrderCode={resumeOrderCode}
            summary={effectiveCheckoutSummary}
            onBackToStore={() => navigateTo('/')}
            onGoToOrders={() => navigateTo('/minha-conta')}
            onReorderItems={handleReorderItems}
            onPaymentApproved={(orderCode) => {
              setCart([]);
              setResumeOrderCode(null);
              setPostAuthCheckoutFlag(false);
              window.history.pushState(
                {},
                '',
                `/pagamento-concluido?order_nsu=${encodeURIComponent(orderCode)}`
              );
              setRoute('/pagamento-concluido');
            }}
            onNotify={notify}
          />
        )
      ) : route === '/suporte' ? (
          <SupportPage
            user={user}
            authChecked={authChecked}
            onNavigate={(path) => {
              if (path === '/entrar' || path === '/criar-conta') {
                // depois de entrar, volta para o suporte
                try {
                  sessionStorage.setItem('nex3d_after_auth', '/suporte');
                } catch {
                  // ignora
                }
              }
              navigateTo(path);
            }}
            onNotify={notify}
          />
      ) : route === '/pagamento-concluido' ? (
        <PaymentSuccessPage
          user={user}
          onNavigate={navigateTo}
          onPaymentConfirmed={() => {
            setCart([]);
          }}
        />
      ) : route !== '/' && route !== '/catalogo' && !isLegalRoute(route) ? (
        <AccountPage
          route={route}
          user={user}
          postAuthCheckout={postAuthCheckout}
          onNavigate={(path) =>
            navigateTo(path, { preserveResume: path === '/criar-conta' || path === '/entrar' })
          }
          onAuthSuccess={(loggedUser, serverWishlist) => {
            setUser(loggedUser);
            setWelcome({ nome: loggedUser.name, rapida: postAuthCheckout });
            const merged = Array.from(new Set([...serverWishlist, ...wishlist]));
            setWishlist(merged);
            api.syncWishlist(merged).catch(() => {});
            if (postAuthCheckout) {
              setPostAuthCheckoutFlag(false);
              if (resumeOrderCode) {
                navigateTo('/pagamento', {
                  search: `?pedido=${encodeURIComponent(resumeOrderCode)}`,
                  preserveResume: true,
                });
              } else {
                navigateTo('/pagamento');
              }
            } else {
              let after = '';
              try {
                after = sessionStorage.getItem('nex3d_after_auth') || '';
                sessionStorage.removeItem('nex3d_after_auth');
              } catch {
                // ignora
              }
              navigateTo(after === '/suporte' ? '/suporte' : '/minha-conta');
            }
          }}
          onOpenSupport={(orderCode) =>
            navigateTo('/suporte', { search: orderCode ? `?novo=1&pedido=${encodeURIComponent(orderCode)}` : '' })
          }
          onProfileUpdate={(updated) => setUser(updated)}
          onResumeOrder={handleResumeOrder}
          onReorderItems={handleReorderItems}
          onLogout={() => {
            setUser(null);
            setPostAuthCheckoutFlag(false);
            setResumeOrderCode(null);
          }}
          onNotify={notify}
        />
      ) : (
        <>
      <Header
        user={user}
        cartCount={cartCount}
        wishlistCount={wishlist.length}
        onOpenCart={() => setCartOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenWishlist={() => setWishlistOpen(true)}
        onOpenAuth={() => {
          setPostAuthCheckoutFlag(false);
          setResumeOrderCode(null);
          navigateTo(user ? '/minha-conta' : '/entrar');
        }}
        onOpenCatalog={openCatalogPage}
        onGoHome={goHomeTo}
        onCatalogPage={route === '/catalogo'}
        awayFromHome={route !== '/'}
      />

      {route === '/catalogo' ? (
        <Suspense fallback={<main style={{ minHeight: '100vh' }} />}>
        <CatalogPage
          total={PRODUCTS.length}
          shown={filteredProducts.length}
          onBack={() => goHomeTo('#topo')}
        >
          {catalogBrowser}
        </CatalogPage>
        </Suspense>
      ) : isLegalRoute(route) ? (
        <Suspense fallback={<main style={{ minHeight: '100vh' }} />}>
          <LegalPage route={route} onNavigate={navigateTo} />
        </Suspense>
      ) : (
      <main>
        <Hero
          products={bestSellers}
          onOpenProduct={(p) => setActiveProduct({ product: p, color: p.colors[0] })}
          onQuickAdd={quickAddProduct}
        />

        <BestSellersRail
          onSeeAll={openCatalogPage}
          products={bestSellers}
          onOpenProduct={(p) => setActiveProduct({ product: p, color: p.colors[0] })}
          onQuickAdd={quickAddProduct}
        />

        <CategoryTiles products={PRODUCTS} onSelectCategory={handleSelectCategory} />

        {/* Desenho técnico que se desenha sozinho */}
        <DesenhoSecao products={PRODUCTS} onOpenProduct={(p) => setActiveProduct({ product: p, color: p.colors[0] })} />

        {/* Como funciona */}
        <HowItWorks />

        {/* Dúvidas */}
        <FaqSection />

        {/* Chamada final: sob medida + Instagram */}
        <FinalCta mosaicImages={PRODUCTS.slice(0, 4).map((p) => p.image)} />
      </main>
      )}

      <Footer awayFromHome={route !== '/'} onGoHome={goHomeTo} onOpenPage={navigateTo} />

      {/* Navegação Inferior Nativa Android */}
      <MobileBottomNav
        key={route === '/catalogo' ? 'dock-catalogo' : 'dock-home'}
        initialTab={route === '/catalogo' ? 'loja' : 'inicio'}
        spyEnabled={route === '/'}
        spyKey={`${route}-${category}-${materialFilter}`}
        cartCount={cartCount}
        user={user}
        onNavigate={handleMobileNav}
        onOpenCart={() => setCartOpen(true)}
        onOpenAuth={() => {
          setPostAuthCheckoutFlag(false);
          setResumeOrderCode(null);
          navigateTo(user ? '/minha-conta' : '/entrar');
        }}
      />

      {/* Modais e Drawers */}
      {(extras || activeProduct) && (
        <Suspense fallback={null}>
          <ProductModal
            product={activeProduct?.product ?? null}
            initialColor={activeProduct?.color}
            isWishlisted={activeProduct ? wishlist.includes(activeProduct.product.id) : false}
            onToggleWishlist={toggleWishlist}
            onClose={() => setActiveProduct(null)}
            onAddToCart={addConfiguredToCart}
          />
        </Suspense>
      )}

      {(extras || cartOpen) && (
        <Suspense fallback={null}>
          <CartDrawer
            open={cartOpen}
            user={user}
            items={cart}
            onClose={() => setCartOpen(false)}
            onUpdateQty={updateCartQty}
            onRemoveItem={removeCartItem}
            onRequireAuth={handleRequireAuth}
            onProceedCheckout={handleOpenTransparentCheckout}
            onNotify={notify}
          />
        </Suspense>
      )}

      {(extras || searchOpen) && (
        <Suspense fallback={null}>
          <SearchModal
            open={searchOpen}
            products={PRODUCTS}
            onClose={() => setSearchOpen(false)}
            onSelectProduct={(product, color) => setActiveProduct({ product, color })}
          />
        </Suspense>
      )}

      {(extras || wishlistOpen) && (
        <Suspense fallback={null}>
          <WishlistModal
            open={wishlistOpen}
            products={wishlistedProducts}
            onClose={() => setWishlistOpen(false)}
            onRemove={toggleWishlist}
            onSelectProduct={(product, color) => setActiveProduct({ product, color })}
          />
        </Suspense>
      )}

      {isStoreOpen() ? (
        <WelcomeCoupon enabled={route === '/'} onNotify={notify} />
      ) : (
        <LaunchNotice enabled={route === '/' || route === '/catalogo'} />
      )}
        </>
      )}

      </Suspense>

      {welcome && (
        <Suspense fallback={null}>
          <BoasVindas {...welcome} onClose={closeWelcome} />
        </Suspense>
      )}

      {toastPresence.rendered && (
        <div
          className="toast liquid-glass"
          data-state={toastPresence.phase}
          role="status"
          aria-live="polite"
          data-glass-host=""
        >
          <LiquidGlass kind="barra" />
          <CheckCircle2 size={16} color="#22C55E" />
          <span>{toastText}</span>
        </div>
      )}
    </>
  );
}

export default App;
