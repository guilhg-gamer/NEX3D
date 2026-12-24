import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Headphones,
  Loader2,
  LogIn,
  MessageCircle,
  Package,
  Plus,
  Send,
  UserPlus,
} from 'lucide-react';
import './support.css';
import { LegalConsent, PrivacyLink } from '../components/LegalConsent';
import { LEGAL_UPDATED_AT } from '../data/legalRoutes';
import { api, type OrderRecord, type UserProfile } from '../services/api';
import { buildWhatsAppUrl, formatBRL, formatOrderDate, parseOrderUtcMs } from '../utils/format';
import { supportApi, SupportApiError, type SupportCategory, type SupportMessage, type SupportTicket } from './supportApi';

type View = { kind: 'list' } | { kind: 'new'; orderCode: string } | { kind: 'ticket'; code: string };

function readView(): View {
  const p = new URLSearchParams(window.location.search);
  const code = (p.get('chamado') || '').toUpperCase();
  if (/^SUP-[A-Z0-9]{6}$/.test(code)) return { kind: 'ticket', code };
  if (p.get('novo') === '1') return { kind: 'new', orderCode: (p.get('pedido') || '').toUpperCase() };
  return { kind: 'list' };
}
function viewUrl(v: View) {
  if (v.kind === 'ticket') return `/suporte?chamado=${encodeURIComponent(v.code)}`;
  if (v.kind === 'new') return `/suporte?novo=1${v.orderCode ? `&pedido=${encodeURIComponent(v.orderCode)}` : ''}`;
  return '/suporte';
}
function ago(raw: string) {
  const ms = parseOrderUtcMs(raw);
  if (!ms) return '';
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return formatOrderDate(raw).slice(0, 10);
}

interface SupportPageProps {
  user: UserProfile | null;
  authChecked: boolean;
  onNavigate: (path: '/' | '/entrar' | '/criar-conta' | '/minha-conta') => void;
  onNotify: (msg: string) => void;
}

export function SupportPage({ user, authChecked, onNavigate, onNotify }: SupportPageProps) {
  const [view, setView] = useState<View>(readView);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Suporte · NEX3D';
    const onPop = () => setView(readView());
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      document.title = prevTitle;
    };
  }, []);
  const go = useCallback((v: View, replace = false) => {
    const url = viewUrl(v);
    if (`${window.location.pathname}${window.location.search}` !== url) {
      if (replace) window.history.replaceState({}, '', url);
      else window.history.pushState({}, '', url);
    }
    setView(v);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  return (
    <div className="account-page sp-page">
      <header className="account-page__topbar">
        <div className="container account-page__topbar-inner">
          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => (view.kind === 'list' ? onNavigate('/') : go({ kind: 'list' }))}
          >
            <ArrowLeft size={16} />
            {view.kind === 'list' ? 'Voltar para a loja' : 'Meus chamados'}
          </button>
          <button type="button" className="floating-brand" onClick={() => onNavigate('/')} aria-label="NEX3D — Voltar ao início">
            <img src="/assets/brand/nex3d-tile.png" alt="" aria-hidden="true" className="floating-brand__rounded-icon" />
            <img src="/assets/brand/nex3d-wordmark.webp" alt="NEX3D" className="floating-brand__wordmark-img" />
          </button>
        </div>
      </header>

      <main className="container account-page__main">
        <div className="account-card liquid-glass-sheet sp-card">
          {!authChecked ? (
            <div className="sp-center">
              <Loader2 size={24} className="spin" />
              Carregando…
            </div>
          ) : !user ? (
            <LoggedOut onNavigate={onNavigate} />
          ) : view.kind === 'new' ? (
            <NewTicket
              initialOrder={view.orderCode}
              onCancel={() => go({ kind: 'list' })}
              onCreated={(t) => {
                onNotify(`Chamado ${t.code} aberto! Vamos responder por aqui.`);
                go({ kind: 'ticket', code: t.code }, true);
              }}
            />
          ) : view.kind === 'ticket' ? (
            <TicketView key={view.code} code={view.code} onNotify={onNotify} onBack={() => go({ kind: 'list' })} />
          ) : (
            <TicketList onNew={() => go({ kind: 'new', orderCode: '' })} onOpen={(code) => go({ kind: 'ticket', code })} />
          )}
        </div>
      </main>
    </div>
  );
}

function Head({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="account-card__head">
      <span className="sp-head-icon" aria-hidden="true">
        <Headphones size={22} />
      </span>
      <div>
        <h1 className="account-card__title">{title}</h1>
        {subtitle && <p className="account-card__subtitle">{subtitle}</p>}
      </div>
    </div>
  );
}

function LoggedOut({ onNavigate }: { onNavigate: SupportPageProps['onNavigate'] }) {
  return (
    <>
      <Head title="Central de suporte" subtitle="Problema com um pedido, uma peça ou o pagamento? Abra um chamado e a equipe NEX3D responde por aqui." />
      <p className="sp-muted">Para abrir e acompanhar chamados, entre na sua conta. É a mesma conta que você usa para comprar.</p>
      <div className="sp-actions">
        <button type="button" className="btn btn--primary" onClick={() => onNavigate('/entrar')}>
          <LogIn size={16} /> Entrar
        </button>
        <button type="button" className="btn btn--outline" onClick={() => onNavigate('/criar-conta')}>
          <UserPlus size={16} /> Criar conta
        </button>
      </div>
      <a className="sp-alt" href={buildWhatsAppUrl('Olá NEX3D! Preciso de ajuda.')} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={15} /> Prefere o WhatsApp? Fale com a gente por lá.
      </a>
    </>
  );
}

function TicketList({ onNew, onOpen }: { onNew: () => void; onOpen: (code: string) => void }) {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    supportApi
      .list()
      .then((r) => setTickets(r.tickets))
      .catch((err) => setError(err instanceof Error ? err.message : 'Não foi possível carregar seus chamados.'));
  }, []);
  return (
    <>
      <Head title="Central de suporte" subtitle="Abra um chamado e acompanhe as respostas da equipe NEX3D." />
      <button type="button" className="btn btn--primary btn--full" onClick={onNew}>
        <Plus size={17} /> Abrir novo chamado
      </button>
      {error && <p className="sp-error" role="alert">{error}</p>}
      {!tickets && !error && (
        <div className="sp-center">
          <Loader2 size={22} className="spin" /> Carregando seus chamados…
        </div>
      )}
      {tickets && tickets.length === 0 && (
        <div className="sp-empty">
          <Headphones size={28} />
          <strong>Nenhum chamado ainda</strong>
          <span>Quando você abrir um chamado, ele aparece aqui com as respostas da equipe.</span>
        </div>
      )}
      {tickets && tickets.length > 0 && (
        <ul className="sp-list">
          {tickets.map((t) => (
            <li key={t.code}>
              <button type="button" className={`sp-item liquid-glass-tile${t.unread ? ' is-unread' : ''}`} onClick={() => onOpen(t.code)}>
                <div className="sp-item-top">
                  <span className={`sp-status sp-status--${t.status}`}>{t.statusLabel}</span>
                  {t.unread && <span className="sp-new">Resposta nova</span>}
                  <span className="sp-item-time">{ago(t.updatedAt)}</span>
                </div>
                <strong className="sp-item-title">{t.subject}</strong>
                {t.lastMessage && <span className="sp-item-last">{t.lastMessage}</span>}
                <span className="sp-item-meta">
                  {t.code} · {t.categoryLabel}
                  {t.orderCode ? ` · Pedido ${t.orderCode}` : ''}
                </span>
                <ChevronRight size={18} className="sp-item-chev" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function NewTicket({ initialOrder, onCancel, onCreated }: { initialOrder: string; onCancel: () => void; onCreated: (t: SupportTicket) => void }) {
  const [categories, setCategories] = useState<SupportCategory[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [f, setF] = useState({ category: initialOrder ? 'pedido' : '', orderCode: initialOrder, subject: '', message: '' });
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    supportApi.config().then((r) => setCategories(r.categories)).catch(() => {});
    api
      .getOrders()
      .then((r) => setOrders(r.orders || []))
      .catch(() => {});
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.category) return setError('Escolha o assunto.');
    setBusy(true);
    setError('');
    try {
      const r = await supportApi.create({ category: f.category, subject: f.subject.trim(), orderCode: f.orderCode || undefined, message: f.message.trim(), legalAccepted, legalVersion: LEGAL_UPDATED_AT });
      onCreated(r.ticket);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível abrir o chamado.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Head title="Abrir chamado" subtitle="Conte o que aconteceu. Quanto mais detalhes, mais rápido a gente resolve." />
      <form className="sp-form" onSubmit={submit}>
        <label className="field-group">
          <span className="field-label">Assunto</span>
          <select className="text-input" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} required>
            <option value="" disabled>
              Escolha o assunto…
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field-group">
          <span className="field-label">Pedido relacionado (opcional)</span>
          <select className="text-input" value={f.orderCode} onChange={(e) => setF({ ...f, orderCode: e.target.value })}>
            <option value="">Nenhum pedido específico</option>
            {orders.map((o) => (
              <option key={o.orderCode} value={o.orderCode}>
                #{o.orderCode} · {formatOrderDate(o.createdAt).slice(0, 10)} · {formatBRL(o.total)}
              </option>
            ))}
            {f.orderCode && !orders.some((o) => o.orderCode === f.orderCode) && <option value={f.orderCode}>#{f.orderCode}</option>}
          </select>
        </label>
        <label className="field-group">
          <span className="field-label">Título</span>
          <input className="text-input" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} maxLength={120} placeholder="Ex.: O vaso chegou com a base trincada" required minLength={4} />
        </label>
        <label className="field-group">
          <span className="field-label">
            Mensagem <small>{f.message.length}/4000</small>
          </span>
          <textarea className="text-input sp-textarea" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} maxLength={4000} rows={6} placeholder="Descreva o problema. Se for defeito, diga onde está e como chegou a embalagem." required minLength={2} />
        </label>
        <p className="sp-muted sp-small">Precisa mandar foto? Abra o chamado e, se a equipe pedir, envie pelo WhatsApp citando o número do chamado.</p>
        <LegalConsent id="ticket-legal" checked={legalAccepted} onChange={setLegalAccepted}>
          Li a <PrivacyLink /> e concordo com o uso destes dados para responder ao meu chamado.
        </LegalConsent>
        {error && <p className="sp-error" role="alert">{error}</p>}
        <div className="sp-actions">
          <button type="button" className="btn btn--outline" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? <Loader2 size={16} className="spin" /> : <Send size={16} />} Enviar chamado
          </button>
        </div>
      </form>
    </>
  );
}

function TicketView({ code, onNotify, onBack }: { code: string; onNotify: (m: string) => void; onBack: () => void }) {
  const [data, setData] = useState<{ ticket: SupportTicket; messages: SupportMessage[] } | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const r = await supportApi.get(code);
      setData(r);
      setError('');
    } catch (err) {
      setError(err instanceof SupportApiError && err.status === 404 ? 'Chamado não encontrado na sua conta.' : err instanceof Error ? err.message : 'Erro ao abrir o chamado.');
    }
  }, [code]);
  useEffect(() => {
    void load();
    // atualiza sozinho enquanto a página está aberta (resposta da equipe aparece sem recarregar)
    const id = window.setInterval(() => document.visibilityState === 'visible' && void load(), 20000);
    return () => window.clearInterval(id);
  }, [load]);
  useEffect(() => {
    const n = data?.messages.length || 0;
    if (n > lastCount.current) endRef.current?.scrollIntoView({ behavior: lastCount.current ? 'smooth' : 'auto', block: 'end' });
    lastCount.current = n;
  }, [data]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 2) return;
    setBusy(true);
    try {
      await supportApi.reply(code, text.trim());
      setText('');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível enviar.');
    } finally {
      setBusy(false);
    }
  };
  const resolve = async () => {
    setBusy(true);
    try {
      await supportApi.resolve(code);
      onNotify('Que bom que deu certo! Chamado encerrado.');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível encerrar.');
    } finally {
      setBusy(false);
    }
  };

  if (error && !data)
    return (
      <>
        <p className="sp-error" role="alert">{error}</p>
        <button type="button" className="btn btn--outline" onClick={onBack}>
          <ArrowLeft size={16} /> Meus chamados
        </button>
      </>
    );
  if (!data)
    return (
      <div className="sp-center">
        <Loader2 size={22} className="spin" /> Abrindo chamado…
      </div>
    );
  const t = data.ticket;
  return (
    <>
      <div className="sp-ticket-head">
        <span className={`sp-status sp-status--${t.status}`}>{t.statusLabel}</span>
        <h1 className="account-card__title">{t.subject}</h1>
        <p className="sp-item-meta">
          {t.code} · {t.categoryLabel} · aberto em {formatOrderDate(t.createdAt)}
        </p>
        {t.orderCode && (
          <p className="sp-order-chip">
            <Package size={14} /> Pedido #{t.orderCode}
          </p>
        )}
      </div>

      <div className="sp-thread" aria-live="polite">
        {data.messages.map((m) =>
          m.author === 'sistema' ? (
            <p key={m.id} className="sp-system">
              {m.body} · {ago(m.createdAt)}
            </p>
          ) : (
            <div key={m.id} className={`sp-msg sp-msg--${m.author}`}>
              <span className="sp-msg-who">{m.author === 'cliente' ? 'Você' : `${m.staffName ? `${m.staffName} · ` : ''}Equipe NEX3D`}</span>
              <p className="sp-msg-body">{m.body}</p>
              <span className="sp-msg-time">{formatOrderDate(m.createdAt)}</span>
            </div>
          )
        )}
        <div ref={endRef} />
      </div>

      {t.status === 'respondido' && (
        <div className="sp-resolve liquid-glass-tile">
          <span>A resposta resolveu o seu problema?</span>
          <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => void resolve()}>
            <CheckCircle2 size={15} /> Sim, pode encerrar
          </button>
        </div>
      )}

      <form className="sp-reply" onSubmit={send}>
        <textarea
          className="text-input sp-textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={4000}
          placeholder={t.status === 'resolvido' ? 'Chamado encerrado. Escrever aqui reabre o chamado.' : 'Escreva sua mensagem…'}
          aria-label="Sua mensagem"
        />
        <button type="submit" className="btn btn--primary" disabled={busy || text.trim().length < 2}>
          {busy ? <Loader2 size={16} className="spin" /> : <Send size={16} />} Enviar
        </button>
      </form>
      <p className="sp-muted sp-small">A equipe responde em horário comercial. Esta página atualiza sozinha quando chega resposta.</p>
    </>
  );
}

export default SupportPage;
