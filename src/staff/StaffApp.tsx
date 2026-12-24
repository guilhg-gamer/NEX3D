import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Bell,
  BellOff,
  ClipboardList,
  ExternalLink,
  Headphones,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import './staff.css';
import './vidro-staff.css';
import { BarraDeVidro } from '../components/BarraDeVidro';
import type { Recepcao } from '../components/BoasVindas';
import { LiquidGlass } from '../components/LiquidGlass';
import { enfeite, preguica, quandoSobrarTempo } from '../utils/preguica';
import { staffApi, StaffApiError, type Perm, type StageCounts, type StaffUser, type SupportPulse } from './staffApi';
import { Loading, fmtBRL, playChime, unlockAudio, useToqueDeGel } from './ui';
import { InicioPage } from './pages/Inicio';

// Cada página é um arquivo: o Início abre primeiro e as outras chegam quando sobra tempo.
const PedidosPage = preguica<PageProps>(() => import('./pages/Pedidos').then((m) => m.PedidosPage));
const FinanceiroPage = preguica<PageProps>(() => import('./pages/Financeiro').then((m) => m.FinanceiroPage));
const ClientesPage = preguica<PageProps>(() => import('./pages/Clientes').then((m) => m.ClientesPage));
const EquipePage = preguica<PageProps>(() => import('./pages/Equipe').then((m) => m.EquipePage));
const SuportePage = preguica<PageProps>(() => import('./pages/Suporte').then((m) => m.SuportePage));
const BoasVindas = enfeite(() => import('../components/BoasVindas').then((m) => m.BoasVindas));

export type PageId = 'inicio' | 'pedidos' | 'suporte' | 'financeiro' | 'clientes' | 'equipe';
export interface PageProps {
  me: StaffUser;
  counts: StageCounts | null;
  /** Contadores do suporte (vem no pulso; null sem permissão 'suporte'). */
  support: SupportPulse | null;
  param: string;
  go: (page: PageId, param?: string) => void;
  refreshCounts: () => void;
  onAuthLost: (err: unknown) => boolean;
}

const PAGES: { id: PageId; label: string; icon: ReactNode; perm: Perm }[] = [
  { id: 'inicio', label: 'Início', icon: <LayoutDashboard size={19} />, perm: 'pedidos' },
  { id: 'pedidos', label: 'Pedidos', icon: <ClipboardList size={19} />, perm: 'pedidos' },
  { id: 'suporte', label: 'Suporte', icon: <Headphones size={19} />, perm: 'suporte' },
  { id: 'financeiro', label: 'Financeiro', icon: <Wallet size={19} />, perm: 'financeiro' },
  { id: 'clientes', label: 'Clientes', icon: <Users size={19} />, perm: 'clientes' },
  { id: 'equipe', label: 'Equipe', icon: <ShieldCheck size={19} />, perm: 'equipe' },
];
const BASE = '/colaborador';
const SOUND_KEY = 'nex3d_staff_som';

function readLocation(): { page: PageId; param: string } {
  const seg = window.location.pathname.slice(BASE.length).replace(/^\/+|\/+$/g, '');
  const page = (PAGES.find((p) => p.id === seg)?.id || 'inicio') as PageId;
  return { page, param: new URLSearchParams(window.location.search).get('ref') || '' };
}

type AuthState = 'loading' | 'setup' | 'login' | 'trocar' | 'pronto' | 'offline';

export function StaffApp() {
  const [auth, setAuth] = useState<AuthState>('loading');
  const [me, setMe] = useState<StaffUser | null>(null);
  const [setupEnabled, setSetupEnabled] = useState(false);
  const [{ page, param }, setLoc] = useState(readLocation);
  const [counts, setCounts] = useState<StageCounts | null>(null);
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) === '1');
  const [support, setSupport] = useState<SupportPulse | null>(null);
  const [toast, setToast] = useState<{ text: string; code?: string; page?: PageId; kind?: 'pedido' | 'suporte' } | null>(null);
  const [recepcao, setRecepcao] = useState<Recepcao | null>(null);
  const gel = useToqueDeGel();
  const lastNovoId = useRef<number | null>(null);
  const lastSupportMsgId = useRef<number | null>(null);

  useEffect(() => {
    document.title = 'NEX3D · Área do colaborador';
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content = 'noindex, nofollow';
    document.body.classList.add('sx-body');
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const res = await staffApi.me();
      if (res.staff) {
        setMe(res.staff);
        setAuth(res.staff.mustChangePassword ? 'trocar' : 'pronto');
        return;
      }
      const st = await staffApi.state();
      setSetupEnabled(st.setupEnabled);
      setAuth(st.setupRequired ? 'setup' : 'login');
    } catch {
      setAuth('offline');
    }
  }, []);
  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  // adianta o que vem depois: a animação de boas-vindas no login, as outras páginas no painel
  useEffect(() => {
    if (auth === 'login' || auth === 'setup' || auth === 'trocar')
      return quandoSobrarTempo(() => void import('../components/BoasVindas').then((m) => m.prepararBoasVindas()).catch(() => {}));
    if (auth !== 'pronto') return;
    return quandoSobrarTempo(() => {
      for (const p of [PedidosPage, SuportePage, ClientesPage, FinanceiroPage, EquipePage]) p.baixar().catch(() => {});
    });
  }, [auth]);
  const receber = (s: StaffUser) => {
    setRecepcao({ nome: s.name, rapida: false });
    // o painel é pesado para montar: espera as cores cobrirem a tela, para a animação não engasgar
    window.setTimeout(() => {
      setMe(s);
      setAuth('pronto');
    }, 1000);
  };
  const fecharRecepcao = useCallback(() => setRecepcao(null), []);

  const onAuthLost = useCallback((err: unknown) => {
    if (err instanceof StaffApiError && err.status === 401) {
      setMe(null);
      setAuth('login');
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    const onPop = () => setLoc(readLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const go = useCallback((next: PageId, ref = '') => {
    const url = `${BASE}${next === 'inicio' ? '' : `/${next}`}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`;
    if (`${window.location.pathname}${window.location.search}` !== url) window.history.pushState({}, '', url);
    setLoc({ page: next, param: ref });
    window.scrollTo({ top: 0 });
  }, []);

  // ---- pulso: novos pedidos a cada 15 s (alerta com som, notificação e título da aba)
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const pulse = useCallback(async () => {
    try {
      const res = await staffApi.pulse();
      setCounts(res.counts);
      const latest = res.latestNovo;
      if (latest) {
        if (lastNovoId.current !== null && latest.id > lastNovoId.current) {
          setToast({ text: `Novo pedido ${latest.code} · ${latest.customerName} · ${fmtBRL(latest.total)}`, code: latest.code, page: 'pedidos', kind: 'pedido' });
          if (soundRef.current) playChime();
          if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
            new Notification('Novo pedido na NEX3D', { body: `${latest.code} · ${latest.customerName} · ${fmtBRL(latest.total)}`, icon: '/assets/brand/icon-192.png', tag: latest.code });
          }
        }
        lastNovoId.current = Math.max(lastNovoId.current ?? 0, latest.id);
      } else if (lastNovoId.current === null) lastNovoId.current = 0;

      // suporte: cliente abriu chamado ou respondeu
      setSupport(res.support || null);
      const msg = res.support?.latestCustomerMessage || null;
      if (msg) {
        if (lastSupportMsgId.current !== null && msg.id > lastSupportMsgId.current) {
          setToast((cur) =>
            cur && cur.kind === 'pedido'
              ? cur // aviso de pedido novo tem prioridade
              : { text: `Mensagem no suporte ${msg.code} · ${msg.customerName} · ${msg.subject}`, code: msg.code, page: 'suporte', kind: 'suporte' }
          );
          if (soundRef.current) playChime();
          if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
            new Notification('Cliente no suporte · NEX3D', { body: `${msg.code} · ${msg.customerName} · ${msg.subject}`, icon: '/assets/brand/icon-192.png', tag: `sup-${msg.id}` });
          }
        }
        lastSupportMsgId.current = Math.max(lastSupportMsgId.current ?? 0, msg.id);
      } else if (lastSupportMsgId.current === null) lastSupportMsgId.current = 0;
    } catch (err) {
      onAuthLost(err);
    }
  }, [onAuthLost]);
  useEffect(() => {
    if (auth !== 'pronto' || !me?.perms.includes('pedidos')) return;
    void pulse();
    const id = window.setInterval(() => void pulse(), 15000);
    return () => window.clearInterval(id);
  }, [auth, me, pulse]);
  useEffect(() => {
    const n = counts?.novo || 0;
    const s = support?.counts.aberto || 0;
    document.title =
      n > 0 ? `(${n}) Novos pedidos · NEX3D` : s > 0 ? `(${s}) Suporte aguardando · NEX3D` : 'NEX3D · Área do colaborador';
  }, [counts, support]);

  const toggleSound = () => {
    const next = !sound;
    if (next) {
      unlockAudio();
      playChime();
      if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
    }
    setSound(next);
    localStorage.setItem(SOUND_KEY, next ? '1' : '0');
  };

  const logout = async () => {
    try {
      await staffApi.logout();
    } finally {
      setMe(null);
      setCounts(null);
      lastNovoId.current = null;
      setAuth('login');
    }
  };

  const tela = (): ReactNode => {
    if (auth === 'loading') return <AuthFrame><div className="sx-loading"><span className="sx-spinner" />Abrindo área do colaborador…</div></AuthFrame>;
    if (auth === 'offline')
      return (
        <AuthFrame>
          <h1 className="sx-auth-title">Sem conexão com o servidor</h1>
          <p className="sx-auth-text">Não foi possível falar com a loja agora. Confira a internet e tente de novo.</p>
          <button type="button" className="sx-btn sx-btn--primary sx-btn--block" onClick={() => void loadSession()}>Tentar de novo</button>
        </AuthFrame>
      );
    if (auth === 'setup') return <SetupScreen enabled={setupEnabled} onDone={receber} />;
    if (auth === 'login') return <LoginScreen onDone={(s) => { if (s.mustChangePassword) { setMe(s); setAuth('trocar'); } else receber(s); }} />;
    if (auth === 'trocar' && me) return <ChangePasswordScreen me={me} onDone={() => receber({ ...me, mustChangePassword: false })} onLogout={logout} />;
    if (!me) return null;

    const allowed = PAGES.filter((p) => me.perms.includes(p.perm));
    const current = allowed.find((p) => p.id === page) ? page : allowed[0]?.id || 'inicio';
    const props: PageProps = { me, counts, support, param, go, refreshCounts: () => void pulse(), onAuthLost };
    // selo no menu: pedidos novos (Pedidos) e clientes esperando resposta (Suporte)
    const badgeOf = (id: PageId) => (id === 'pedidos' ? counts?.novo || 0 : id === 'suporte' ? support?.counts.aberto || 0 : 0);

    return (
      <div className="sx-shell">
        <div className="sx-fundo" aria-hidden="true" />
        <aside className="sx-side" aria-label="Menu da área do colaborador">
          <BarraDeVidro leve />
          <div className="sx-brand">
            <img src="/assets/brand/nex3d-wordmark.webp" alt="NEX3D" width={149} height={22} />
            <span>Colaborador</span>
          </div>
          <nav className="sx-nav">
            {allowed.map((p) => (
              <button key={p.id} type="button" className={`sx-nav-item${current === p.id ? ' is-active' : ''}`} onClick={() => go(p.id)} aria-current={current === p.id ? 'page' : undefined}>
                <span className="toque-vidro" aria-hidden="true" />
                {p.icon}
                <span>{p.label}</span>
                {badgeOf(p.id) > 0 && <em className="sx-nav-badge">{badgeOf(p.id)}</em>}
              </button>
            ))}
          </nav>
          <div className="sx-side-foot">
            <div className="sx-user">
              <span className="sx-avatar" aria-hidden="true">{me.name.slice(0, 1).toUpperCase()}</span>
              <div>
                <strong>{me.name}</strong>
                <small>{me.roleLabel}</small>
              </div>
            </div>
            <button type="button" className="sx-nav-item" onClick={() => void logout()}>
              <span className="toque-vidro" aria-hidden="true" />
              <LogOut size={18} />
              <span>Sair</span>
            </button>
          </div>
        </aside>

        <div className="sx-main">
          <header className="sx-top">
            <BarraDeVidro leve />
            <div className="sx-top-title">
              <h1>{allowed.find((p) => p.id === current)?.label}</h1>
              <span className="sx-live"><i aria-hidden="true" />Recebendo pedidos</span>
            </div>
            <div className="sx-top-actions">
              <button type="button" className={`sx-btn sx-btn--ghost${sound ? ' is-on' : ''}`} onClick={toggleSound} title="Som e notificação quando chegar pedido novo">
                <span className="toque-vidro" aria-hidden="true" />
                {sound ? <Bell size={17} /> : <BellOff size={17} />}
                <span className="sx-hide-sm">{sound ? 'Som ligado' : 'Ligar som'}</span>
              </button>
              <a className="sx-btn sx-btn--ghost" href="/" target="_blank" rel="noopener">
                <span className="toque-vidro" aria-hidden="true" />
                <ExternalLink size={16} />
                <span className="sx-hide-sm">Ver loja</span>
              </a>
            </div>
          </header>
          <main className="sx-content" ref={gel}>
            <Suspense fallback={<Loading />}>
              {current === 'inicio' && <InicioPage {...props} />}
              {current === 'pedidos' && <PedidosPage {...props} />}
              {current === 'suporte' && <SuportePage {...props} />}
              {current === 'financeiro' && <FinanceiroPage {...props} />}
              {current === 'clientes' && <ClientesPage {...props} />}
              {current === 'equipe' && <EquipePage {...props} />}
            </Suspense>
          </main>
        </div>

        <nav className="sx-tabbar" aria-label="Menu">
          <BarraDeVidro leve />
          {allowed.map((p) => (
            <button key={p.id} type="button" className={current === p.id ? 'is-active' : ''} onClick={() => go(p.id)} aria-current={current === p.id ? 'page' : undefined}>
              <span className="toque-vidro" aria-hidden="true" />
              {p.icon}
              <span>{p.label}</span>
              {badgeOf(p.id) > 0 && <em className="sx-nav-badge">{badgeOf(p.id)}</em>}
            </button>
          ))}
        </nav>

        {toast && (
          <div className="sx-toast" role="status">
            {toast.kind === 'suporte' ? <Headphones size={18} /> : <Bell size={18} />}
            <span>{toast.text}</span>
            {toast.code && (
              <button type="button" className="sx-btn sx-btn--primary" onClick={() => { go(toast.page || 'pedidos', toast.code); setToast(null); }}>
                Abrir
              </button>
            )}
            <button type="button" className="sx-icon-btn" onClick={() => setToast(null)} aria-label="Fechar aviso">
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {tela()}
      {recepcao && (
        <Suspense fallback={null}>
          <BoasVindas {...recepcao} onClose={fecharRecepcao} />
        </Suspense>
      )}
    </>
  );
}

// ---------------------------------------------------------------- telas de acesso
function AuthFrame({ children }: { children: ReactNode }) {
  const gel = useToqueDeGel();
  return (
    <div className="sx-auth" ref={gel}>
      <div className="sx-fundo" aria-hidden="true">
        {['guaxinim', 'gatinho', 'cachorrinho'].map((b) => (
          <img key={b} className={`sx-bicho sx-bicho--${b}`} src={`/images/bichos/${b}.webp`} alt="" draggable={false} />
        ))}
      </div>
      <div className="sx-auth-card" data-glass-host="">
        <LiquidGlass kind="cartao" />
        <div className="sx-auth-brand">
          <img src="/assets/brand/nex3d-lockup.webp" alt="NEX3D" width={96} height={72} />
          <span><LockKeyhole size={14} /> Área do colaborador</span>
        </div>
        {children}
      </div>
      <p className="sx-auth-foot">Acesso restrito à equipe NEX3D. Cada acesso fica registrado.</p>
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="sx-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function LoginScreen({ onDone }: { onDone: (s: StaffUser) => void }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onDone((await staffApi.login(login.trim(), password)).staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthFrame>
      <h1 className="sx-auth-title">Entrar</h1>
      <p className="sx-auth-text">Use o login que o dono da loja criou para você.</p>
      <form onSubmit={submit} className="sx-form">
        <Field label="Login">
          <input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
        </Field>
        <Field label="Senha">
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </Field>
        {error && <p className="sx-form-error" role="alert">{error}</p>}
        <button type="submit" className="sx-btn sx-btn--primary sx-btn--block" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        <p className="sx-auth-hint">Esqueceu a senha? Peça para o dono redefinir na aba Equipe.</p>
      </form>
    </AuthFrame>
  );
}

function SetupScreen({ enabled, onDone }: { enabled: boolean; onDone: (s: StaffUser) => void }) {
  const [f, setF] = useState({ setupToken: '', name: '', login: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.password !== f.confirm) return setError('As senhas não conferem.');
    setBusy(true);
    setError('');
    try {
      onDone((await staffApi.setup({ setupToken: f.setupToken.trim(), name: f.name.trim(), login: f.login.trim(), password: f.password })).staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir.');
    } finally {
      setBusy(false);
    }
  };
  if (!enabled) {
    return (
      <AuthFrame>
        <h1 className="sx-auth-title">Primeiro acesso</h1>
        <p className="sx-auth-text">
          Ainda não existe nenhum login de colaborador. Para criar o login do dono, configure o segredo
          <code> STAFF_SETUP_TOKEN</code> (12 caracteres ou mais) no servidor e recarregue esta página.
        </p>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame>
      <h1 className="sx-auth-title">Primeiro acesso</h1>
      <p className="sx-auth-text">Crie o login do dono. Depois, na aba Equipe, você escolhe quem mais pode entrar.</p>
      <form onSubmit={submit} className="sx-form">
        <Field label="Código de primeiro acesso" hint="O valor do STAFF_SETUP_TOKEN configurado no servidor.">
          <input type="password" value={f.setupToken} onChange={set('setupToken')} autoComplete="off" required />
        </Field>
        <Field label="Seu nome">
          <input value={f.name} onChange={set('name')} autoComplete="name" required />
        </Field>
        <Field label="Login" hint="Ex.: seu.nome ou e-mail">
          <input value={f.login} onChange={set('login')} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </Field>
        <Field label="Senha" hint="Mínimo 8 caracteres, com letras e números.">
          <input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirmar senha">
          <input type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" required minLength={8} />
        </Field>
        {error && <p className="sx-form-error" role="alert">{error}</p>}
        <button type="submit" className="sx-btn sx-btn--primary sx-btn--block" disabled={busy}>{busy ? 'Criando…' : 'Criar login do dono'}</button>
      </form>
    </AuthFrame>
  );
}

function ChangePasswordScreen({ me, onDone, onLogout }: { me: StaffUser; onDone: () => void; onLogout: () => void }) {
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.next !== f.confirm) return setError('As senhas novas não conferem.');
    setBusy(true);
    setError('');
    try {
      await staffApi.changePassword(f.current, f.next);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível trocar a senha.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthFrame>
      <h1 className="sx-auth-title">Olá, {me.name.split(' ')[0]}</h1>
      <p className="sx-auth-text">Sua senha é temporária. Crie uma senha só sua para continuar.</p>
      <form onSubmit={submit} className="sx-form">
        <Field label="Senha temporária">
          <input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} autoComplete="current-password" required />
        </Field>
        <Field label="Nova senha" hint="Mínimo 8 caracteres, com letras e números.">
          <input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirmar nova senha">
          <input type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} autoComplete="new-password" required minLength={8} />
        </Field>
        {error && <p className="sx-form-error" role="alert">{error}</p>}
        <button type="submit" className="sx-btn sx-btn--primary sx-btn--block" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</button>
        <button type="button" className="sx-btn sx-btn--ghost sx-btn--block" onClick={onLogout}>Sair</button>
      </form>
    </AuthFrame>
  );
}
