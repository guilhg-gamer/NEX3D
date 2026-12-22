import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Headphones,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  RotateCcw,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';
import { LEGAL_UPDATED_AT } from '../data/legal';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import { LegalConsent, LegalNote, PrivacyLink, TermsLink } from './LegalConsent';
import { api, type OrderRecord, type UserProfile } from '../services/api';
import type { CartItem } from '../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatCep,
  formatCountdown,
  formatOrderDate,
  formatPaymentMethodLabel,
  getOrderExpiresAtMs,
} from '../utils/format';

export type AccountRoute = '/criar-conta' | '/entrar' | '/minha-conta';

const SAO_LUIS_BAIRROS = [
  'Renascença',
  'Calhau',
  "Ponta d'Areia",
  'Cohama',
  'Turu',
  "Olho d'Água",
  'São Francisco',
  'Vinhais',
  'Angelim',
  'Cohab',
  'Cohatrac',
  'Cidade Operária',
  'Araçagi',
  'Bequimão',
  'Maranhão Novo',
  'Jaracati',
  'Centro',
  'Anil',
  'Monte Castelo',
  'Maiobão',
  'Cohaserma',
  'Jardim Eldorado',
  'Altos do Calhau',
  'Forquilha',
  'São Cristóvão',
];

interface AccountPageProps {
  route: AccountRoute;
  user: UserProfile | null;
  postAuthCheckout?: boolean;
  onNavigate: (path: '/' | AccountRoute) => void;
  onAuthSuccess: (user: UserProfile, serverWishlist: string[]) => void;
  onProfileUpdate: (user: UserProfile) => void;
  onResumeOrder: (orderCode: string) => void;
  onReorderItems: (items: CartItem[]) => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
  /** Abre a central de suporte; com código, já abre um chamado novo ligado ao pedido. */
  onOpenSupport?: (orderCode?: string) => void;
}

export function AccountPage({
  route,
  user,
  postAuthCheckout = false,
  onNavigate,
  onAuthSuccess,
  onProfileUpdate,
  onResumeOrder,
  onReorderItems,
  onLogout,
  onNotify,
  onOpenSupport,
}: AccountPageProps) {
  // Selo "resposta nova do suporte" em Minha conta
  const [supportUnread, setSupportUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    fetch('/api/support/unread', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { unread: 0 }))
      .then((d) => setSupportUnread(Number(d.unread) || 0))
      .catch(() => {});
  }, [user]);
  // Campos de Criar Conta
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [cep, setCep] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado logado (Minha Conta)
  const [accountTab, setAccountTab] = useState<'orders' | 'profile'>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const effectiveView: AccountRoute = user
    ? '/minha-conta'
    : route === '/minha-conta'
      ? '/entrar'
      : route;

  const [selectedOrderCode, setSelectedOrderCode] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expireSyncRef = useRef<Set<string>>(new Set());
  const lastSelectedOrderRef = useRef<OrderRecord | null>(null);
  const isDetailOpen = Boolean(user && effectiveView === '/minha-conta' && selectedOrderCode);
  const detailPresence = useAnimatedPresence(isDetailOpen, 280);

  const [profName, setProfName] = useState('');
  const [profAge, setProfAge] = useState('');
  const [profPhone, setProfPhone] = useState('');
  const [profNeighborhood, setProfNeighborhood] = useState('');
  const [profCep, setProfCep] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setErrorMsg(null);
    if (route !== '/minha-conta') {
      setSelectedOrderCode(null);
    }
  }, [route]);

  const loadOrders = useCallback((silent = false) => {
    if (!silent) setLoadingOrders(true);
    api
      .getOrders()
      .then((res) => setOrders(res.orders))
      .catch(() => {
        if (!silent) setOrders([]);
      })
      .finally(() => {
        if (!silent) setLoadingOrders(false);
      });
  }, []);

  useEffect(() => {
    if (!user) {
      setSelectedOrderCode(null);
      setOrders([]);
      setLoadingOrders(false);
      expireSyncRef.current.clear();
      lastSelectedOrderRef.current = null;
      return;
    }
    setProfName(user.name);
    setProfAge(user.age ? String(user.age) : '');
    setProfPhone(user.phone);
    setProfNeighborhood(user.neighborhood);
    setProfCep(user.cep);
    setProfAddress(user.address);
    loadOrders(false);
  }, [user, route, loadOrders]);

  // Trava o scroll do fundo e fecha com ESC enquanto o modal de detalhes está aberto
  useEffect(() => {
    if (!isDetailOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedOrderCode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isDetailOpen]);

  // Cronômetro ao vivo (1s) para pedidos em "Pagamento em andamento" (5 min)
  const hasPendingOrders = orders.some((o) => o.paymentStatus === 'pending');
  useEffect(() => {
    if (!hasPendingOrders) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasPendingOrders]);

  // Quando algum pedido pendente zera no relógio, ressincroniza com o servidor para marcar Cancelado
  useEffect(() => {
    const expiredCodes = orders
      .filter((o) => {
        if (o.paymentStatus !== 'pending') return false;
        const expMs = getOrderExpiresAtMs(o);
        return expMs > 0 && expMs <= nowMs && !expireSyncRef.current.has(o.orderCode);
      })
      .map((o) => o.orderCode);
    if (expiredCodes.length === 0) return;
    expiredCodes.forEach((c) => expireSyncRef.current.add(c));
    loadOrders(true);
  }, [orders, nowMs, loadOrders]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const parsedAge = Number(age);
    if (!Number.isFinite(parsedAge) || parsedAge < 12 || parsedAge > 120) {
      setErrorMsg('Informe uma idade válida (entre 12 e 120 anos).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.register({
        name,
        age: parsedAge,
        neighborhood,
        address,
        cep,
        phone,
        email,
        password,
        legalAccepted,
        legalVersion: LEGAL_UPDATED_AT,
      });
      hapticTap([12, 24, 16]);
      setPassword('');
      onNotify(
        postAuthCheckout
          ? `Conta criada, ${res.user.name.split(' ')[0]}! Indo para o pagamento...`
          : `Conta criada! Bem-vindo(a), ${res.user.name.split(' ')[0]}!`
      );
      onAuthSuccess(res.user, res.wishlist);
    } catch (err) {
      hapticTap([20, 40, 20]);
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível criar sua conta.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await api.login({ email, password });
      hapticTap([12, 24, 16]);
      setPassword('');
      onNotify(
        postAuthCheckout
          ? `Olá, ${res.user.name.split(' ')[0]}! Indo para o pagamento...`
          : `Olá de volta, ${res.user.name.split(' ')[0]}!`
      );
      onAuthSuccess(res.user, res.wishlist);
    } catch (err) {
      hapticTap([20, 40, 20]);
      setErrorMsg(err instanceof Error ? err.message : 'E-mail ou senha incorretos.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setErrorMsg(null);
    try {
      const res = await api.updateProfile({
        name: profName,
        age: profAge ? Number(profAge) : undefined,
        phone: profPhone,
        neighborhood: profNeighborhood,
        cep: profCep,
        address: profAddress,
      });
      hapticTap(14);
      onProfileUpdate(res.user);
      onNotify('Seus dados foram atualizados!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar seus dados.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleLogoutClick() {
    setSelectedOrderCode(null);
    setOrders([]);
    expireSyncRef.current.clear();
    lastSelectedOrderRef.current = null;
    try {
      await api.logout();
    } catch {
      // ignora
    }
    hapticTap(10);
    onLogout();
    onNotify('Você saiu da sua conta.');
    onNavigate('/entrar');
  }

  const initials = user
    ? user.name
        .split(' ')
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'NX';

  return (
    <div className="account-page">
      {/* Barra superior limpa da página dedicada */}
      <header className="account-page__topbar">
        <div className="container account-page__topbar-inner">
          <button
            type="button"
            className="btn btn--outline btn--sm ripple-host"
            onClick={(e) => {
              spawnGlassRipple(e);
              hapticTap(8);
              onNavigate('/');
            }}
          >
            <ArrowLeft size={16} />
            Voltar para a loja
          </button>

          <button
            type="button"
            className="floating-brand"
            onClick={() => onNavigate('/')}
            aria-label="NEX3D — Voltar ao início"
          >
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
          </button>
        </div>
      </header>

      <main className="container account-page__main">
        {effectiveView === '/criar-conta' && (
          <div className="account-card liquid-glass-sheet anim-hero-in">
            <div className="account-card__head">
              <div className="account-region-pill liquid-glass-pill">
                <MapPin size={13} />
                <span>Exclusivo São Luís — Maranhão</span>
              </div>
              <h1 className="account-card__title">Criar sua conta NEX3D</h1>
              <p className="account-card__subtitle">
                Conte um pouco sobre você e onde mora em São Luís para agilizar suas entregas e
                acompanhar cada peça impressa em 3D.
              </p>
            </div>

            {postAuthCheckout && (
              <div className="checkout-lock-banner checkout-lock-banner--accent anim-fade-soft">
                <Lock size={15} color="#00AEFF" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Quase lá!</strong> Crie sua conta abaixo (ou entre se já tiver) para ir
                  direto ao pagamento da sua sacola.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="auth-alert anim-fade-soft" role="alert">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleRegister} className="account-form">
              {/* Bloco 1: Perguntas pessoais (Nome + Idade) */}
              <div className="account-section-block liquid-glass-tile">
                <div className="account-section-label">
                  <User size={14} color="#00AEFF" />
                  <span>1. Sobre você</span>
                </div>

                <div className="account-field-grid">
                  <div>
                    <label className="auth-label" htmlFor="reg-name">
                      Qual é o seu nome? *
                    </label>
                    <input
                      id="reg-name"
                      required
                      type="text"
                      autoComplete="name"
                      className="text-input"
                      placeholder="Seu nome completo"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="auth-label" htmlFor="reg-age">
                      <Calendar size={12} style={{ display: 'inline', marginRight: 5 }} />
                      Qual a sua idade? *
                    </label>
                    <input
                      id="reg-age"
                      required
                      type="number"
                      inputMode="numeric"
                      min={12}
                      max={120}
                      className="text-input"
                      placeholder="Ex: 24"
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="auth-label" htmlFor="reg-phone">
                    WhatsApp (DDD 98) *
                  </label>
                  <input
                    id="reg-phone"
                    required
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    className="text-input"
                    placeholder="(98) 99999-9999"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              {/* Bloco 2: Onde mora em São Luís - MA */}
              <div className="account-section-block liquid-glass-tile">
                <div className="account-section-label">
                  <MapPin size={14} color="#00AEFF" />
                  <span>2. Onde você mora em São Luís — MA?</span>
                </div>

                <div className="account-field-grid">
                  <div>
                    <label className="auth-label" htmlFor="reg-neighborhood">
                      Qual bairro de São Luís? *
                    </label>
                    <input
                      id="reg-neighborhood"
                      required
                      list="slz-bairros-list"
                      type="text"
                      className="text-input"
                      placeholder="Ex: Renascença, Cohama, Calhau..."
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                    />
                    <datalist id="slz-bairros-list">
                      {SAO_LUIS_BAIRROS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="auth-label" htmlFor="reg-cep">
                      CEP (São Luís — MA)
                    </label>
                    <input
                      id="reg-cep"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      className="text-input"
                      placeholder="65000-000"
                      value={cep}
                      onChange={(e) => setCep(formatCep(e.target.value))}
                    />
                  </div>
                </div>

                <div>
                  <label className="auth-label" htmlFor="reg-address">
                    Rua, número e ponto de referência *
                  </label>
                  <input
                    id="reg-address"
                    required
                    type="text"
                    autoComplete="street-address"
                    className="text-input"
                    placeholder="Ex: Rua das Flores, nº 120, próximo ao supermercado..."
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>

                <div className="account-slz-note">
                  Atualmente vendemos e entregamos exclusivamente em <strong>São Luís — MA</strong>.
                </div>
              </div>

              {/* Bloco 3: Dados de acesso */}
              <div className="account-section-block liquid-glass-tile">
                <div className="account-section-label">
                  <UserPlus size={14} color="#00AEFF" />
                  <span>3. Seu acesso</span>
                </div>

                <div>
                  <label className="auth-label" htmlFor="reg-email">
                    E-mail *
                  </label>
                  <input
                    id="reg-email"
                    required
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    className="text-input"
                    placeholder="voce@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div>
                  <label className="auth-label" htmlFor="reg-password">
                    Crie uma senha (mín. 6 caracteres) *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="reg-password"
                      required
                      minLength={6}
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="text-input"
                      style={{ paddingRight: 44 }}
                      placeholder="••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                      style={{
                        position: 'absolute',
                        right: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--ink-muted)',
                        padding: 6,
                      }}
                    >
                      {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
              </div>

              <LegalConsent id="reg-legal" checked={legalAccepted} onChange={setLegalAccepted}>
                Li a <PrivacyLink /> e aceito os <TermsLink />.
              </LegalConsent>

              <button
                type="submit"
                disabled={submitting}
                className="btn btn--primary btn--full ripple-host"
                style={{ minHeight: 52 }}
              >
                {submitting ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Criando sua conta...
                  </>
                ) : (
                  <>
                    <UserPlus size={17} />
                    Concluir cadastro na NEX3D
                  </>
                )}
              </button>
            </form>

            <div className="account-card__switch">
              <span>Já tem uma conta?</span>
              <button
                type="button"
                className="account-link-btn"
                onClick={() => {
                  hapticTap(8);
                  onNavigate('/entrar');
                }}
              >
                Entrar agora
              </button>
            </div>
          </div>
        )}

        {effectiveView === '/entrar' && (
          <div className="account-card account-card--compact liquid-glass-sheet anim-hero-in">
            <div className="account-card__head">
              <div className="account-region-pill liquid-glass-pill">
                <MapPin size={13} />
                <span>NEX3D · São Luís, MA</span>
              </div>
              <h1 className="account-card__title">Entrar na sua conta</h1>
              <p className="account-card__subtitle">
                Acesse seus pedidos em produção, favoritos e endereço salvo em São Luís — MA.
              </p>
            </div>

            {postAuthCheckout && (
              <div className="checkout-lock-banner checkout-lock-banner--accent anim-fade-soft">
                <Lock size={15} color="#00AEFF" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Quase lá!</strong> Entre na sua conta abaixo (ou crie uma) para ir direto
                  ao pagamento da sua sacola.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="auth-alert anim-fade-soft" role="alert">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleLogin} className="account-form">
              <div>
                <label className="auth-label" htmlFor="login-email">
                  E-mail
                </label>
                <input
                  id="login-email"
                  required
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="text-input"
                  placeholder="voce@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="auth-label" htmlFor="login-password">
                  Senha
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="login-password"
                    required
                    minLength={6}
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="text-input"
                    style={{ paddingRight: 44 }}
                    placeholder="••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--ink-muted)',
                      padding: 6,
                    }}
                  >
                    {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn btn--primary btn--full ripple-host"
                style={{ minHeight: 50, marginTop: 4 }}
              >
                {submitting ? (
                  <>
                    <Loader2 size={17} className="spin" />
                    Entrando...
                  </>
                ) : (
                  'Entrar na minha conta'
                )}
              </button>
              <LegalNote>
                Veja como cuidamos dos seus dados na <PrivacyLink />.
              </LegalNote>
            </form>

            <div className="account-card__switch">
              <span>Ainda não tem conta?</span>
              <button
                type="button"
                className="btn btn--outline btn--sm ripple-host"
                onClick={(e) => {
                  spawnGlassRipple(e);
                  hapticTap(8);
                  onNavigate('/criar-conta');
                }}
              >
                <UserPlus size={15} />
                Criar conta agora
              </button>
            </div>
          </div>
        )}

        {effectiveView === '/minha-conta' && user && (
          <div className="account-card liquid-glass-sheet anim-hero-in">
            <div
              className="liquid-glass-tile"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: 16,
                borderRadius: 'var(--radius-md)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div className="user-avatar">{initials}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.05rem' }}>
                    {user.name} {user.age ? `· ${user.age} anos` : ''}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                    {user.email}
                    {user.neighborhood ? ` · ${user.neighborhood}, São Luís — MA` : ' · São Luís — MA'}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {onOpenSupport && (
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => onOpenSupport()}
                    style={{ position: 'relative' }}
                  >
                    <Headphones size={14} />
                    Suporte
                    {supportUnread > 0 && (
                      <span
                        aria-label={`${supportUnread} resposta(s) nova(s)`}
                        style={{
                          minWidth: 18,
                          height: 18,
                          padding: '0 5px',
                          borderRadius: 99,
                          background: '#00AEFF',
                          color: '#001424',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          display: 'inline-grid',
                          placeItems: 'center',
                        }}
                      >
                        {supportUnread}
                      </span>
                    )}
                  </button>
                )}
                <button type="button" className="btn btn--outline btn--sm" onClick={handleLogoutClick}>
                  <LogOut size={14} />
                  Sair
                </button>
              </div>
            </div>
            {supportUnread > 0 && onOpenSupport && (
              <button
                type="button"
                className="liquid-glass-tile"
                onClick={() => onOpenSupport()}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(0, 174, 255, 0.45)',
                  color: 'inherit',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <Headphones size={18} color="#00AEFF" />
                <span style={{ flex: 1, fontSize: '0.9rem' }}>
                  A equipe NEX3D respondeu {supportUnread === 1 ? 'o seu chamado' : `${supportUnread} chamados`}.
                </span>
                <ChevronRight size={16} />
              </button>
            )}

            <div className="auth-tabs liquid-glass-tile" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={accountTab === 'orders'}
                className={`auth-tab ${accountTab === 'orders' ? 'auth-tab--active' : ''}`}
                onClick={() => {
                  hapticTap(8);
                  setAccountTab('orders');
                }}
              >
                <Package size={15} />
                Meus Pedidos ({orders.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={accountTab === 'profile'}
                className={`auth-tab ${accountTab === 'profile' ? 'auth-tab--active' : ''}`}
                onClick={() => {
                  hapticTap(8);
                  setAccountTab('profile');
                }}
              >
                <User size={15} />
                Meus Dados
              </button>
            </div>

            {accountTab === 'orders' ? (
              loadingOrders ? (
                <div style={{ textAlign: 'center', padding: 36, color: 'var(--ink-muted)' }}>
                  <Loader2 size={22} className="spin" style={{ margin: '0 auto 8px' }} />
                  Carregando seus pedidos...
                </div>
              ) : orders.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 14px' }}>
                  <Package size={30} color="#00AEFF" style={{ margin: '0 auto 10px' }} />
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
                    Nenhum pedido ainda
                  </div>
                  <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginTop: 6 }}>
                    Volte para a loja, escolha sua peça 3D e acompanhe tudo salvo aqui!
                  </p>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    style={{ marginTop: 16 }}
                    onClick={() => onNavigate('/')}
                  >
                    Explorar coleção
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {orders.map((ord) => {
                    const expMs = ord.paymentStatus === 'pending' ? getOrderExpiresAtMs(ord) : 0;
                    const remainingSec =
                      ord.paymentStatus === 'pending' && expMs > 0
                        ? Math.max(0, Math.ceil((expMs - nowMs) / 1000))
                        : 0;
                    const isCanceled =
                      ord.paymentStatus === 'canceled' ||
                      (ord.paymentStatus === 'pending' && expMs > 0 && remainingSec <= 0);
                    const isPending = ord.paymentStatus === 'pending' && !isCanceled;
                    const isPaid = ord.paymentStatus === 'paid';
                    const totalQty = ord.items.reduce((acc, it) => acc + (it.quantity || 1), 0);

                    if (isCanceled) {
                      return (
                        <div
                          key={ord.id}
                          className="order-card order-card--canceled liquid-glass-tile anim-fade-soft"
                          aria-disabled="true"
                        >
                          <div className="order-card__top">
                            <div>
                              <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                                #{ord.orderCode}
                              </strong>
                              {ord.createdAt && (
                                <span className="order-card__date">
                                  {' · '}
                                  {formatOrderDate(ord.createdAt)}
                                </span>
                              )}
                            </div>
                            <span className="status-pill-canceled">
                              <Ban size={11} />
                              Cancelado
                            </span>
                          </div>

                          <div className="order-card__canceled-note">
                            <Lock size={13} style={{ flexShrink: 0 }} />
                            <span>
                              {totalQty} {totalQty === 1 ? 'item' : 'itens'} · Cancelado
                              automaticamente após 5 min sem pagamento. Não é possível reabrir este
                              pedido.
                            </span>
                          </div>

                          <div className="order-card__bottom">
                            <strong style={{ fontFamily: 'var(--font-display)', color: 'var(--ink-muted)', textDecoration: 'line-through' }}>
                              {formatBRL(ord.total)}
                            </strong>
                            {ord.items.length > 0 && (
                              <button
                                type="button"
                                className="btn btn--primary btn--sm ripple-host"
                                onClick={(e) => {
                                  spawnGlassRipple(e);
                                  hapticTap(10);
                                  onReorderItems(ord.items);
                                }}
                              >
                                <RotateCcw size={14} />
                                Pedir novamente
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={ord.id}
                        type="button"
                        className={`order-card order-card--interactive liquid-glass-tile anim-fade-soft ${
                          isPending ? 'order-card--pending' : ''
                        }`}
                        onClick={() => {
                          hapticTap(8);
                          if (isPending) {
                            setSelectedOrderCode(null);
                            onResumeOrder(ord.orderCode);
                            return;
                          }
                          setSelectedOrderCode(ord.orderCode);
                        }}
                      >
                        <div className="order-card__top">
                          <div>
                            <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                              #{ord.orderCode}
                            </strong>
                            {ord.createdAt && (
                              <span className="order-card__date">
                                {' · '}
                                {formatOrderDate(ord.createdAt)}
                              </span>
                            )}
                          </div>
                          <span className={isPaid ? 'status-pill-paid' : 'status-pill-pending'}>
                            {isPending && <Clock size={11} />}
                            {isPaid ? ord.status : 'Pagamento em andamento'}
                          </span>
                        </div>

                        <div className="order-card__items-preview">
                          {ord.items.slice(0, 3).map((it, idx) => (
                            <div key={idx}>
                              • {it.quantity}x {it.name} ({it.colorName})
                            </div>
                          ))}
                          {ord.items.length > 3 && (
                            <div style={{ color: 'var(--nex-cyan)', fontSize: '0.76rem' }}>
                              + {ord.items.length - 3} outro(s) item(ns)
                            </div>
                          )}
                        </div>

                        {isPending && (
                          <div className="order-countdown-pill">
                            <Clock size={12} />
                            <span>
                              Expira em <strong>{formatCountdown(remainingSec)}</strong> · Toque
                              para continuar o pagamento
                            </span>
                          </div>
                        )}

                        <div className="order-card__bottom">
                          <span style={{ color: 'var(--ink-muted)', fontSize: '0.78rem' }}>
                            {formatPaymentMethodLabel(ord.paymentMethod)}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <strong
                              style={{
                                fontFamily: 'var(--font-display)',
                                color: isPaid ? 'var(--success)' : '#FFFFFF',
                              }}
                            >
                              {formatBRL(ord.total)}
                            </strong>
                            <ChevronRight size={16} color="#00AEFF" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            ) : (
              <form onSubmit={handleSaveProfile} className="account-form anim-fade-soft">
                {errorMsg && <div className="auth-alert">{errorMsg}</div>}
                <div className="account-field-grid">
                  <div>
                    <label className="auth-label" htmlFor="prof-name">
                      Nome completo
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      className="text-input"
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="auth-label" htmlFor="prof-age">
                      Idade
                    </label>
                    <input
                      id="prof-age"
                      type="number"
                      inputMode="numeric"
                      min={12}
                      max={120}
                      className="text-input"
                      value={profAge}
                      onChange={(e) => setProfAge(e.target.value)}
                    />
                  </div>
                </div>

                <div className="account-field-grid">
                  <div>
                    <label className="auth-label" htmlFor="prof-neighborhood">
                      Bairro em São Luís — MA
                    </label>
                    <input
                      id="prof-neighborhood"
                      list="slz-bairros-list-prof"
                      type="text"
                      className="text-input"
                      value={profNeighborhood}
                      onChange={(e) => setProfNeighborhood(e.target.value)}
                    />
                    <datalist id="slz-bairros-list-prof">
                      {SAO_LUIS_BAIRROS.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="auth-label" htmlFor="prof-cep">
                      CEP
                    </label>
                    <input
                      id="prof-cep"
                      type="text"
                      inputMode="numeric"
                      className="text-input"
                      placeholder="65000-000"
                      value={profCep}
                      onChange={(e) => setProfCep(formatCep(e.target.value))}
                    />
                  </div>
                </div>

                <div className="account-field-grid">
                  <div>
                    <label className="auth-label" htmlFor="prof-phone">
                      WhatsApp (DDD 98)
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      inputMode="tel"
                      className="text-input"
                      value={profPhone}
                      onChange={(e) => setProfPhone(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="auth-label" htmlFor="prof-addr">
                      Rua, número e referência
                    </label>
                    <input
                      id="prof-addr"
                      type="text"
                      className="text-input"
                      value={profAddress}
                      onChange={(e) => setProfAddress(e.target.value)}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="btn btn--primary btn--full"
                >
                  {savingProfile ? (
                    <>
                      <Loader2 size={16} className="spin" /> Salvando...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} /> Salvar dados na conta
                    </>
                  )}
                </button>
                <LegalNote>
                  Usamos estes dados para a sua conta e as suas entregas. Saiba mais na <PrivacyLink />.
                </LegalNote>
              </form>
            )}
          </div>
        )}
      </main>

      {/* Modal de detalhes do pedido (somente logado em Minha Conta, renderizado via Portal no body) */}
      {user &&
        effectiveView === '/minha-conta' &&
        detailPresence.rendered &&
        (() => {
          const found = selectedOrderCode
            ? orders.find((o) => o.orderCode === selectedOrderCode) ?? null
            : null;
          if (found) lastSelectedOrderRef.current = found;
          const ord = found ?? lastSelectedOrderRef.current;
          if (!ord) return null;
          const expMs = ord.paymentStatus === 'pending' ? getOrderExpiresAtMs(ord) : 0;
          const remainingSec =
            ord.paymentStatus === 'pending' && expMs > 0
              ? Math.max(0, Math.ceil((expMs - nowMs) / 1000))
              : 0;
          const isCanceled =
            ord.paymentStatus === 'canceled' ||
            (ord.paymentStatus === 'pending' && expMs > 0 && remainingSec <= 0);
          const isPending = ord.paymentStatus === 'pending' && !isCanceled;
          const isPaid = ord.paymentStatus === 'paid';

          return createPortal(
            <div
              className="backdrop"
              data-state={detailPresence.phase}
              onClick={() => setSelectedOrderCode(null)}
              role="dialog"
              aria-modal="true"
              aria-label={`Detalhes do pedido ${ord.orderCode}`}
            >
              <div
                className="sheet-modal sheet-modal--narrow liquid-glass-sheet"
                data-state={detailPresence.phase}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="sheet-handle" aria-hidden="true" />
                <div style={{ padding: '18px 20px 24px', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                <div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--nex-cyan)' }}>
                    PEDIDO #{ord.orderCode}
                  </span>
                  <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.22rem', fontWeight: 800, marginTop: 2 }}>
                    Detalhes da compra
                  </h2>
                  {ord.createdAt && (
                    <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                      Realizado em {formatOrderDate(ord.createdAt)}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="wish-btn"
                  aria-label="Fechar detalhes"
                  onClick={() => setSelectedOrderCode(null)}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                <span className={isPaid ? 'status-pill-paid' : isCanceled ? 'status-pill-canceled' : 'status-pill-pending'}>
                  {isPending && <Clock size={11} />}
                  {isCanceled && <Ban size={11} />}
                  {isPaid ? ord.status : isCanceled ? 'Cancelado' : 'Pagamento em andamento'}
                </span>
                <span className="hud-chip liquid-glass-pill">
                  {formatPaymentMethodLabel(ord.paymentMethod)}
                </span>
              </div>

              {isPending && (
                <div className="checkout-timer-bar" style={{ marginBottom: 14 }}>
                  <Clock size={16} />
                  <span>
                    Você tem <strong>{formatCountdown(remainingSec)}</strong> para concluir o
                    pagamento antes do cancelamento automático.
                  </span>
                </div>
              )}

              {isCanceled && (
                <div className="checkout-timer-bar checkout-timer-bar--expired" style={{ marginBottom: 14 }}>
                  <Ban size={16} />
                  <span>
                    Este pedido passou de 5 minutos sem pagamento e foi cancelado automaticamente.
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                {ord.items.map((item, idx) => (
                  <div key={idx} className="order-detail-item liquid-glass-tile">
                    {item.image && (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="order-detail-item__img"
                      />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, lineHeight: 1.25 }}>
                        {item.quantity}x {item.name}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                        {[item.colorName, item.sizeLabel, item.finishLabel].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <strong style={{ fontSize: '0.86rem', whiteSpace: 'nowrap' }}>
                      {formatBRL((item.unitPrice || 0) * (item.quantity || 1))}
                    </strong>
                  </div>
                ))}
              </div>

              {(ord.address || ord.neighborhood) && (
                <div className="account-slz-note" style={{ marginBottom: 14, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <MapPin size={15} color="#00AEFF" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    Entrega em <strong>São Luís — MA</strong>:{' '}
                    {[ord.address, ord.neighborhood, ord.cep].filter(Boolean).join(' · ')}
                  </span>
                </div>
              )}

              <div className="liquid-glass-tile" style={{ padding: 14, borderRadius: 14, display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.84rem', marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                  <span>Subtotal</span>
                  <span>{formatBRL(ord.subtotal)}</span>
                </div>
                {ord.discount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success)' }}>
                    <span>Descontos</span>
                    <span>−{formatBRL(ord.discount)}</span>
                  </div>
                )}
                {ord.shipping > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                    <span>Entrega local</span>
                    <span>{formatBRL(ord.shipping)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, marginTop: 4, borderTop: '1px solid var(--border-subtle)', fontSize: '1rem' }}>
                  <strong>Total</strong>
                  <strong style={{ fontFamily: 'var(--font-display)', color: isPaid ? 'var(--success)' : '#FFFFFF' }}>
                    {formatBRL(ord.total)}
                  </strong>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {isPending && (
                  <button
                    type="button"
                    className="btn btn--primary btn--full ripple-host"
                    style={{ minHeight: 50 }}
                    onClick={(e) => {
                      spawnGlassRipple(e);
                      hapticTap(10);
                      setSelectedOrderCode(null);
                      onResumeOrder(ord.orderCode);
                    }}
                  >
                    Voltar ao pagamento
                    <ArrowRight size={17} />
                  </button>
                )}

                {isPaid && (
                  <>
                    <a
                      href={buildWhatsAppUrl(
                        `Olá NEX3D! Quero acompanhar o meu pedido pago *#${ord.orderCode}* (${formatBRL(ord.total)}).`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--whatsapp btn--full"
                    >
                      <MessageCircle size={17} />
                      Acompanhar no WhatsApp
                    </a>
                    {onOpenSupport && (
                      <button
                        type="button"
                        className="btn btn--outline btn--full btn--sm"
                        onClick={() => {
                          setSelectedOrderCode(null);
                          onOpenSupport(ord.orderCode);
                        }}
                      >
                        <Headphones size={15} />
                        Preciso de ajuda com este pedido
                      </button>
                    )}
                    {ord.receiptUrl && (
                      <a
                        href={ord.receiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn--outline btn--full btn--sm"
                      >
                        <ExternalLink size={15} />
                        Ver comprovante
                      </a>
                    )}
                  </>
                )}

                {isCanceled && ord.items.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--primary btn--full"
                    onClick={() => {
                      setSelectedOrderCode(null);
                      onReorderItems(ord.items);
                    }}
                  >
                    <RotateCcw size={16} />
                    Pedir novamente
                  </button>
                )}
              </div>
                </div>
              </div>
            </div>,
            document.body
          );
        })()}
    </div>
  );
}
