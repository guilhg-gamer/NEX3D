import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Mail, MapPin, MessageCircle, Phone, Search, StickyNote, Users } from 'lucide-react';
import type { PageProps } from '../StaffApp';
import { staffApi, type Customer } from '../staffApi';
import { Empty, ErrorNote, Loading, StageBadge, firstName, fmtBRL, fmtDate, fmtDateTime, mapsLink, whatsappLink } from '../ui';

const SEGMENTOS: { id: Customer['segment'] | 'todos'; label: string; hint: string }[] = [
  { id: 'todos', label: 'Todos', hint: '' },
  { id: 'VIP', label: 'VIP', hint: 'R$ 500+ ou 4+ pedidos' },
  { id: 'Recorrente', label: 'Recorrentes', hint: '2 ou 3 pedidos' },
  { id: 'Novo', label: 'Novos', hint: '1 pedido' },
  { id: 'Inativo', label: 'Inativos', hint: 'sem comprar há 90+ dias' },
  { id: 'Sem compra', label: 'Sem compra', hint: 'cadastrados que ainda não pagaram' },
];
const SEG_TONE: Record<string, string> = { VIP: 'cyan', Recorrente: 'blue', Novo: 'ok', Inativo: 'warm', 'Sem compra': 'muted' };

export function ClientesPage({ param, go, onAuthLost }: PageProps) {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [seg, setSeg] = useState<(typeof SEGMENTOS)[number]['id']>('todos');
  const [data, setData] = useState<{ customers: Customer[]; segments: Record<string, number>; total: number } | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(param || '');

  useEffect(() => setSelected(param || ''), [param]);
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);
  const load = useCallback(async () => {
    try {
      setError('');
      setData(await staffApi.customers(query || undefined));
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao carregar clientes.');
    }
  }, [query, onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);

  if (selected) return <CustomerDetail key={selected} id={selected} go={go} onBack={() => { setSelected(''); go('clientes'); }} onAuthLost={onAuthLost} />;
  const rows = (data?.customers || []).filter((c) => seg === 'todos' || c.segment === seg);
  return (
    <div className="sx-page">
      <div className="sx-filters">
        <label className="sx-search sx-search--wide">
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, telefone, e-mail ou bairro" />
        </label>
      </div>
      <div className="sx-tabs" role="tablist" aria-label="Segmentos">
        {SEGMENTOS.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={seg === s.id} title={s.hint} className={`sx-tab${seg === s.id ? ' is-active' : ''}`} onClick={() => setSeg(s.id)}>
            {s.label}
            <em>{s.id === 'todos' ? data?.total ?? 0 : data?.segments[s.id] || 0}</em>
          </button>
        ))}
      </div>
      {error && <ErrorNote message={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data && rows.length === 0 && <Empty icon={<Users size={28} />} title="Nenhum cliente aqui" text={query ? 'Tente outra busca.' : undefined} />}
      {rows.length > 0 && (
        <section className="sx-card">
          <div className="sx-table-wrap">
            <table className="sx-table sx-table--click">
              <thead>
                <tr><th>Cliente</th><th>Contato</th><th>Bairro</th><th>Segmento</th><th className="num">Pedidos</th><th className="num">Total gasto</th><th>Última compra</th></tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.key} tabIndex={0} onClick={() => go('clientes', c.key)} onKeyDown={(e) => e.key === 'Enter' && go('clientes', c.key)}>
                    <td><strong>{c.name || '—'}</strong>{c.hasAccount && <small className="sx-muted"> · tem conta</small>}</td>
                    <td>{c.phone || c.email || '—'}</td>
                    <td>{c.neighborhood || '—'}</td>
                    <td><span className={`sx-badge sx-tone-${SEG_TONE[c.segment]}`}>{c.segment}</span></td>
                    <td className="num">{c.pedidos}{c.pendentes ? <small className="sx-muted"> +{c.pendentes} pend.</small> : null}</td>
                    <td className="num">{fmtBRL(c.gasto)}</td>
                    <td>{c.ultimo ? fmtDate(c.ultimo) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function CustomerDetail({ id, go, onBack, onAuthLost }: { id: string; go: PageProps['go']; onBack: () => void; onAuthLost: PageProps['onAuthLost'] }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof staffApi.customer>> | null>(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setError('');
      setData(await staffApi.customer(id));
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao abrir o cliente.');
    }
  }, [id, onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);
  const addNote = async () => {
    if (!note.trim()) return;
    setBusy(true);
    try {
      await staffApi.noteCustomer(id, note.trim());
      setNote('');
      await load();
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };
  if (error && !data) return <ErrorNote message={error} onRetry={load} />;
  if (!data) return <Loading />;
  const c = data.customer;
  const wa = whatsappLink(c.phone, `Olá, ${firstName(c.name)}! Aqui é da NEX3D.`);
  const map = mapsLink(c.address, c.neighborhood, c.city, c.cep);
  return (
    <div className="sx-page">
      <button type="button" className="sx-link" onClick={onBack}><ArrowLeft size={15} /> Todos os clientes</button>
      <section className="sx-card sx-customer-head">
        <span className="sx-avatar sx-avatar--lg" aria-hidden="true">{(c.name || '?').slice(0, 1).toUpperCase()}</span>
        <div>
          <h2>{c.name || 'Cliente'}</h2>
          <p className="sx-muted">
            <span className={`sx-badge sx-tone-${SEG_TONE[c.segment]}`}>{c.segment}</span>
            {c.hasAccount ? ` · conta criada em ${fmtDate(c.registeredAt)}` : ' · comprou sem conta'}
            {c.primeiro ? ` · cliente desde ${fmtDate(c.primeiro)}` : ''}
          </p>
          <ul className="sx-contact sx-contact--row">
            {c.phone && <li><Phone size={15} /> <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a></li>}
            {c.email && <li><Mail size={15} /> <a href={`mailto:${c.email}`}>{c.email}</a></li>}
            {(c.address || c.neighborhood) && <li><MapPin size={15} /> {[c.address, c.neighborhood, c.city].filter(Boolean).join(' · ')}{c.cep ? ` · CEP ${c.cep}` : ''}</li>}
          </ul>
          <div className="sx-row-btns">
            {wa && <a className="sx-btn sx-btn--whats" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> WhatsApp</a>}
            {map && <a className="sx-btn sx-btn--ghost" href={map} target="_blank" rel="noopener noreferrer"><MapPin size={16} /> Mapa</a>}
          </div>
        </div>
        <div className="sx-kpis sx-kpis--3">
          <div className="sx-kpi"><span className="sx-kpi-label">Pedidos pagos</span><strong className="sx-kpi-value">{c.pedidos}</strong></div>
          <div className="sx-kpi"><span className="sx-kpi-label">Total gasto</span><strong className="sx-kpi-value">{fmtBRL(c.gasto)}</strong></div>
          <div className="sx-kpi"><span className="sx-kpi-label">Ticket médio</span><strong className="sx-kpi-value">{fmtBRL(c.ticketMedio)}</strong></div>
        </div>
      </section>

      <div className="sx-grid-2">
        <section className="sx-card">
          <header className="sx-card-head"><div><h3>Histórico de pedidos</h3><p>{c.orders?.length || 0} no total, incluindo pendentes e cancelados</p></div></header>
          {!c.orders?.length ? <Empty title="Nenhum pedido" text="Cliente cadastrado que ainda não comprou." /> : (
            <ul className="sx-mini-list">
              {c.orders.map((o) => (
                <li key={o.code}>
                  <button type="button" onClick={() => go('pedidos', o.code)}>
                    <span><strong>{o.code}</strong> · {fmtDateTime(o.createdAt)}</span>
                    <span className="sx-mini-meta"><StageBadge stage={o.stage} label={o.stageLabel} /> {fmtBRL(o.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="sx-card">
          <header className="sx-card-head"><div><h3><StickyNote size={16} /> Anotações da equipe</h3><p>Preferências, tamanho, cor favorita, combinados…</p></div></header>
          <div className="sx-note-form">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="Ex.: prefere retirar no balcão; gosta de terracota" />
            <button type="button" className="sx-btn sx-btn--primary" disabled={busy || !note.trim()} onClick={() => void addNote()}>Adicionar anotação</button>
          </div>
          {error && <ErrorNote message={error} />}
          {data.notes.length === 0 ? <p className="sx-muted">Nenhuma anotação ainda.</p> : (
            <ul className="sx-notes">
              {data.notes.map((n) => <li key={n.id}><p>{n.note}</p><span>{n.staffName} · {fmtDateTime(n.createdAt)}</span></li>)}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
