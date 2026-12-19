import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  Headphones,
  Lock,
  Mail,
  MessageCircle,
  Package,
  Phone,
  RotateCcw,
  Search,
  Send,
  UserCheck,
  UserMinus,
  UserRound,
} from 'lucide-react';
import { staffApi, type StageId, type StaffTicket, type StaffTicketDetail, type SupportCounts } from '../staffApi';
import { Empty, ErrorNote, firstName, fmtBRL, fmtDateTime, Loading, STAGE_TONE, timeAgo, whatsappLink } from '../ui';
import type { PageProps } from '../StaffApp';

type Tab = 'aberto' | 'meus' | 'respondido' | 'resolvido' | 'todos';
const TABS: { id: Tab; label: string }[] = [
  { id: 'aberto', label: 'Aguardando resposta' },
  { id: 'meus', label: 'Comigo' },
  { id: 'respondido', label: 'Respondidos' },
  { id: 'resolvido', label: 'Resolvidos' },
  { id: 'todos', label: 'Todos' },
];
const STATUS_TONE: Record<string, string> = { aberto: 'alert', respondido: 'blue', resolvido: 'ok' };

// respostas prontas — {nome} e {codigo} são trocados na hora
const QUICK: { label: string; text: string }[] = [
  { label: 'Recebemos', text: 'Oi, {nome}! Recebemos o seu chamado e já estamos verificando. Retornamos por aqui em breve.' },
  { label: 'Pedir foto', text: 'Oi, {nome}! Para entender melhor, pode mandar uma foto do problema no nosso WhatsApp, citando o chamado {codigo}? Assim resolvemos mais rápido.' },
  { label: 'Em produção', text: 'Oi, {nome}! O seu pedido está em produção e segue dentro do prazo. Avisamos assim que ele sair para entrega.' },
  { label: 'Reimprimir', text: 'Sentimos muito pelo problema, {nome}! Vamos reimprimir a peça sem custo e enviar de novo. Avisamos quando sair para entrega.' },
  { label: 'Fechar', text: 'Conseguimos resolver, {nome}? Se precisar de mais alguma coisa, é só responder aqui. Obrigado por comprar com a NEX3D!' },
];

export function SuportePage({ me, param, go, support, refreshCounts, onAuthLost }: PageProps) {
  const [tab, setTab] = useState<Tab>('aberto');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [tickets, setTickets] = useState<StaffTicket[] | null>(null);
  const [counts, setCounts] = useState<SupportCounts | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(param || '');
  useEffect(() => setSelected(param || ''), [param]);

  const load = useCallback(async () => {
    try {
      const r = await staffApi.supportList(tab, query || undefined);
      setTickets(r.tickets);
      setCounts(r.counts);
      setError('');
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao carregar chamados.');
    }
  }, [tab, query, onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);
  // mensagem nova de cliente (pulso) → atualiza a lista
  const pulseKey = `${support?.latestCustomerMessage?.id || 0}:${support?.counts.aberto || 0}`;
  const lastPulse = useRef(pulseKey);
  useEffect(() => {
    if (pulseKey !== lastPulse.current) {
      lastPulse.current = pulseKey;
      void load();
    }
  }, [pulseKey, load]);

  const open = (code: string) => {
    setSelected(code);
    // abrir o chamado já marca como lido no servidor; reflete na lista sem esperar recarregar
    setTickets((cur) => cur?.map((t) => (t.code === code ? { ...t, unread: false } : t)) || cur);
    go('suporte', code);
  };
  const onChanged = () => {
    void load();
    refreshCounts();
  };
  const c = counts || support?.counts || null;

  return (
    <div className={`sx-page sx-orders${selected ? ' has-selection' : ''}`}>
      <div className="sx-tabs" role="tablist" aria-label="Situação dos chamados">
        {TABS.map((t) => {
          const n = c ? (t.id === 'meus' ? c.meus : t.id === 'todos' ? undefined : c[t.id]) : undefined;
          return (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`sx-tab${tab === t.id ? ' is-active' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
              {n !== undefined && <em className={t.id === 'aberto' && n > 0 ? 'is-hot' : ''}>{n}</em>}
            </button>
          );
        })}
      </div>

      <div className="sx-orders-grid">
        <section className="sx-orders-list" aria-label="Lista de chamados">
          <label className="sx-search">
            <Search size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por chamado, cliente, e-mail ou pedido" />
          </label>
          {error && <ErrorNote message={error} onRetry={() => void load()} />}
          {!tickets && !error && <Loading text="Carregando chamados…" />}
          {tickets && tickets.length === 0 && (
            <Empty icon={<Headphones size={26} />} title={tab === 'aberto' ? 'Nenhum cliente esperando' : 'Nenhum chamado aqui'} text={tab === 'aberto' ? 'Quando um cliente abrir um chamado ou responder, ele aparece aqui.' : undefined} />
          )}
          {tickets?.map((t) => (
            <button key={t.code} type="button" className={`sx-order-card${selected === t.code ? ' is-selected' : ''}${t.unread ? ' is-new' : ''}`} onClick={() => open(t.code)}>
              <div className="sx-order-card-top">
                <strong>{t.code}</strong>
                <span className="sx-order-time">{timeAgo(t.status === 'aberto' ? t.lastCustomerAt || t.updatedAt : t.updatedAt)}</span>
              </div>
              <div className="sx-order-card-name">{t.customerName || 'Cliente'}</div>
              <div className="sx-sup-subject">{t.subject}</div>
              {t.lastMessage && (
                <div className="sx-sup-last">
                  {t.lastAuthor === 'equipe' ? 'Equipe: ' : ''}
                  {t.lastMessage}
                </div>
              )}
              <div className="sx-order-card-foot">
                <span className={`sx-badge sx-tone-${STATUS_TONE[t.status] || 'muted'}`}>{t.statusLabel}</span>
                {t.priority === 'urgente' && <span className="sx-badge sx-tone-danger">Urgente</span>}
                <span className="sx-badge sx-tone-muted">{t.categoryLabel}</span>
                {t.unread && <span className="sx-badge sx-tone-cyan">Não lido</span>}
                {t.assignedStaffName && <span className="sx-sup-owner">{firstName(t.assignedStaffName)}</span>}
              </div>
            </button>
          ))}
        </section>

        <section className="sx-orders-detail" aria-label="Conversa do chamado">
          {selected ? (
            <TicketPanel key={selected} code={selected} meId={me.id} canSeeClients={me.perms.includes('clientes')} pulseKey={pulseKey} go={go} onBack={() => { setSelected(''); go('suporte'); }} onChanged={onChanged} onAuthLost={onAuthLost} />
          ) : (
            <Empty icon={<MessageCircle size={28} />} title="Escolha um chamado" text="A conversa com o cliente aparece aqui. Responda, deixe uma nota interna ou marque como resolvido." />
          )}
        </section>
      </div>
    </div>
  );
}

function TicketPanel({
  code,
  meId,
  canSeeClients,
  pulseKey,
  go,
  onBack,
  onChanged,
  onAuthLost,
}: {
  code: string;
  meId: number;
  canSeeClients: boolean;
  pulseKey: string;
  go: PageProps['go'];
  onBack: () => void;
  onChanged: () => void;
  onAuthLost: PageProps['onAuthLost'];
}) {
  const [d, setD] = useState<StaffTicketDetail | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      setD(await staffApi.supportGet(code));
      setError('');
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao abrir o chamado.');
    }
  }, [code, onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);
  const firstPulse = useRef(pulseKey);
  useEffect(() => {
    if (pulseKey !== firstPulse.current) {
      firstPulse.current = pulseKey;
      void load();
    }
  }, [pulseKey, load]);
  useEffect(() => {
    const n = d?.messages.length || 0;
    if (n > lastCount.current && threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
    lastCount.current = n;
  }, [d]);

  if (error && !d) return <ErrorNote message={error} onRetry={() => void load()} />;
  if (!d) return <Loading text="Abrindo chamado…" />;
  const t = d.ticket;
  const nome = firstName(t.customerName) || 'tudo bem';

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setNote('');
    try {
      await fn();
      await load();
      onChanged();
      if (done) setNote(done);
    } catch (err) {
      if (!onAuthLost(err)) setNote(err instanceof Error ? err.message : 'Não foi possível concluir.');
    } finally {
      setBusy(false);
    }
  };
  const send = (resolve = false) => {
    const msg = text.trim();
    if (msg.length < 2) return;
    void act(async () => {
      await staffApi.supportReply(code, { message: msg, internal, status: resolve ? 'resolvido' : undefined });
      setText('');
      setInternal(false);
    }, internal ? 'Nota interna salva.' : resolve ? 'Resposta enviada e chamado resolvido.' : 'Resposta enviada. O cliente vê no site, em Minha conta › Suporte.');
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(false);
  };
  const wa = whatsappLink(t.customerPhone, `Olá, ${nome}! Aqui é da NEX3D, sobre o seu chamado ${t.code} (${t.subject}). Respondemos no site: entre em Minha conta › Suporte.`);
  const mine = t.assignedStaffId === meId;

  return (
    <div className="sx-order sx-sup">
      <div className="sx-order-head">
        <button type="button" className="sx-icon-btn sx-only-sm" onClick={onBack} aria-label="Voltar para a lista"><ArrowLeft size={18} /></button>
        <div>
          <h2 className="sx-sup-title">{t.subject}</h2>
          <p>
            <span className="sx-mono">{t.code}</span> · {t.categoryLabel} · aberto {fmtDateTime(t.createdAt)}
          </p>
        </div>
        <span className={`sx-badge sx-tone-${STATUS_TONE[t.status] || 'muted'}`}>{t.statusLabel}</span>
      </div>

      <div className="sx-order-actions">
        {t.status !== 'resolvido' ? (
          <button type="button" className="sx-btn sx-btn--ghost" disabled={busy} onClick={() => void act(() => staffApi.supportUpdate(code, { status: 'resolvido' }), 'Chamado marcado como resolvido.')}>
            <CheckCircle2 size={16} /> Resolvido
          </button>
        ) : (
          <button type="button" className="sx-btn sx-btn--ghost" disabled={busy} onClick={() => void act(() => staffApi.supportUpdate(code, { status: 'aberto' }), 'Chamado reaberto.')}>
            <RotateCcw size={16} /> Reabrir
          </button>
        )}
        <button type="button" className={`sx-btn sx-btn--ghost${t.priority === 'urgente' ? ' is-on' : ''}`} disabled={busy} aria-pressed={t.priority === 'urgente'} onClick={() => void act(() => staffApi.supportUpdate(code, { priority: t.priority === 'urgente' ? 'normal' : 'urgente' }))}>
          <Flag size={16} /> {t.priority === 'urgente' ? 'Urgente' : 'Marcar urgente'}
        </button>
        {mine ? (
          <button type="button" className="sx-btn sx-btn--ghost" disabled={busy} onClick={() => void act(() => staffApi.supportUpdate(code, { assign: 'none' }))}>
            <UserMinus size={16} /> Soltar
          </button>
        ) : (
          <button type="button" className="sx-btn sx-btn--ghost" disabled={busy} onClick={() => void act(() => staffApi.supportUpdate(code, { assign: 'me' }), 'O chamado agora está com você.')}>
            <UserCheck size={16} /> {t.assignedStaffName ? `Assumir (está com ${firstName(t.assignedStaffName)})` : 'Assumir'}
          </button>
        )}
        {wa && (
          <a className="sx-btn sx-btn--whats" href={wa} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={16} /> Avisar no WhatsApp
          </a>
        )}
      </div>

      <div className="sx-block sx-sup-customer">
        <div className="sx-sup-customer-top">
          <strong><UserRound size={16} /> {t.customerName || 'Cliente'}</strong>
          <span className="sx-muted">{d.customer.ticketsCount} chamado(s){t.assignedStaffName ? ` · responsável: ${firstName(t.assignedStaffName)}` : ''}</span>
          {canSeeClients && (
            <button type="button" className="sx-btn sx-btn--ghost sx-btn--sm" onClick={() => go('clientes', d.customer.key)}>
              Ver ficha
            </button>
          )}
        </div>
        <ul className="sx-contact sx-contact--row">
          {t.customerEmail && <li><Mail size={15} /> {t.customerEmail}</li>}
          {t.customerPhone && <li><Phone size={15} /> {t.customerPhone}</li>}
        </ul>
        {d.customer.orders.length > 0 && (
          <div className="sx-sup-orders">
            {d.customer.orders.map((o) => (
              <button key={o.code} type="button" className={`sx-sup-order${o.code === t.orderCode ? ' is-linked' : ''}`} onClick={() => go('pedidos', o.code)} title="Abrir pedido">
                <Package size={14} />
                <span className="sx-mono">{o.code}</span>
                <span>{fmtBRL(o.total)}</span>
                <span className={`sx-badge sx-tone-${STAGE_TONE[o.stage as StageId] || 'muted'}`}>{o.customerStatus || o.stage || '—'}</span>
                {o.code === t.orderCode && <em>deste chamado</em>}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sx-sup-thread" ref={threadRef} aria-live="polite">
        {d.messages.map((m) =>
          m.author === 'sistema' ? (
            <p key={m.id} className="sx-sup-system">{m.body} · {fmtDateTime(m.createdAt)}</p>
          ) : (
            <div key={m.id} className={`sx-sup-msg sx-sup-msg--${m.internal ? 'nota' : m.author}`}>
              <span className="sx-sup-who">
                {m.internal && <Lock size={12} />}
                {m.author === 'cliente' ? t.customerName || 'Cliente' : `${m.staffName || 'Equipe'}${m.internal ? ' · nota interna (o cliente não vê)' : ' · Equipe NEX3D'}`}
              </span>
              <p>{m.body}</p>
              <span className="sx-sup-time">{fmtDateTime(m.createdAt)}</span>
            </div>
          )
        )}
      </div>

      <form className={`sx-sup-composer${internal ? ' is-internal' : ''}`} onSubmit={onSubmit}>
        <div className="sx-sup-quick" aria-label="Respostas prontas">
          {QUICK.map((qr) => (
            <button
              key={qr.label}
              type="button"
              className="sx-sup-chip"
              onClick={() => {
                setText((cur) => `${cur ? `${cur.trimEnd()}\n\n` : ''}${qr.text.replace('{nome}', nome).replace('{codigo}', t.code)}`);
                inputRef.current?.focus(); // segue digitando / Ctrl+Enter envia
              }}
            >
              {qr.label}
            </button>
          ))}
        </div>
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send(false);
            }
          }}
          rows={4}
          maxLength={4000}
          placeholder={internal ? 'Nota só para a equipe (o cliente não vê)…' : `Responder para ${nome}…  (Ctrl+Enter envia)`}
          aria-label="Mensagem"
        />
        <div className="sx-sup-composer-foot">
          <label className="sx-sup-toggle">
            <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
            <Lock size={14} /> Nota interna
          </label>
          {note && <span className="sx-muted sx-sup-note" role="status">{note}</span>}
          {!internal && (
            <button type="button" className="sx-btn sx-btn--ghost" disabled={busy || text.trim().length < 2} onClick={() => send(true)}>
              <CheckCircle2 size={16} /> Responder e resolver
            </button>
          )}
          <button type="submit" className="sx-btn sx-btn--primary" disabled={busy || text.trim().length < 2}>
            <Send size={16} /> {internal ? 'Salvar nota' : 'Responder'}
          </button>
        </div>
      </form>
    </div>
  );
}
