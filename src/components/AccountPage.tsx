import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  MapPin,
  Package,
  User,
  UserPlus,
} from 'lucide-react';
import { hapticTap, spawnGlassRipple } from '../hooks/useAndroidUX';
import { api, type OrderRecord, type UserProfile } from '../services/api';
import { formatBRL, formatCep } from '../utils/format';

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
  onNavigate: (path: '/' | AccountRoute) => void;
  onAuthSuccess: (user: UserProfile, serverWishlist: string[]) => void;
  onProfileUpdate: (user: UserProfile) => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

export function AccountPage({
  route,
  user,
  onNavigate,
  onAuthSuccess,
  onProfileUpdate,
  onLogout,
  onNotify,
}: AccountPageProps) {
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
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado logado (Minha Conta)
  const [accountTab, setAccountTab] = useState<'orders' | 'profile'>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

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
  }, [route]);

  useEffect(() => {
    if (!user) return;
    setProfName(user.name);
    setProfAge(user.age ? String(user.age) : '');
    setProfPhone(user.phone);
    setProfNeighborhood(user.neighborhood);
    setProfCep(user.cep);
    setProfAddress(user.address);

    setLoadingOrders(true);
    api
      .getOrders()
      .then((res) => setOrders(res.orders))
      .catch(() => setOrders([]))
      .finally(() => setLoadingOrders(false));
  }, [user]);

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
      });
      hapticTap([12, 24, 16]);
      onAuthSuccess(res.user, res.wishlist);
      onNotify(`Conta criada! Bem-vindo(a), ${res.user.name.split(' ')[0]}!`);
      setPassword('');
      onNavigate('/minha-conta');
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
      onAuthSuccess(res.user, res.wishlist);
      onNotify(`Olá de volta, ${res.user.name.split(' ')[0]}!`);
      setPassword('');
      onNavigate('/minha-conta');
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

  const effectiveView: AccountRoute = user ? '/minha-conta' : route === '/minha-conta' ? '/entrar' : route;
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

              <button type="button" className="btn btn--outline btn--sm" onClick={handleLogoutClick}>
                <LogOut size={14} />
                Sair
              </button>
            </div>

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
                  {orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="liquid-glass-tile anim-fade-soft"
                      style={{ padding: 14, borderRadius: 'var(--radius-md)' }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                          #{ord.orderCode}
                        </strong>
                        <span
                          className={ord.paymentStatus === 'paid' ? 'status-pill-paid' : ''}
                          style={
                            ord.paymentStatus === 'paid'
                              ? undefined
                              : {
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  padding: '3px 9px',
                                  borderRadius: 99,
                                  background: 'var(--nex-cyan-soft)',
                                  color: 'var(--nex-cyan)',
                                }
                          }
                        >
                          {ord.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', marginTop: 8 }}>
                        {ord.items.map((it, idx) => (
                          <div key={idx}>
                            • {it.quantity}x {it.name} ({it.colorName})
                          </div>
                        ))}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: 10,
                          paddingTop: 8,
                          borderTop: '1px solid var(--border-subtle)',
                          fontSize: '0.82rem',
                        }}
                      >
                        <span style={{ color: 'var(--ink-muted)' }}>
                          {ord.paymentMethod.toUpperCase()}
                        </span>
                        <strong style={{ fontFamily: 'var(--font-display)', color: 'var(--success)' }}>
                          {formatBRL(ord.total)}
                        </strong>
                      </div>
                    </div>
                  ))}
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
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
