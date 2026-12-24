import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Box,
  CheckCircle2,
  Clock3,
  CreditCard,
  ExternalLink,
  FileText,
  Ruler,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import type { PageProps } from '../StaffApp';
import { FichaDaPeca, temFicha } from '../FichaDaPeca';
import { staffApi, type OrderDetail, type OrderEvent, type OrderSummary, type StageId } from '../staffApi';
import {
  Empty,
  ErrorNote,
  Loading,
  Modal,
  StageBadge,
  firstName,
  fmtBRL,
  fmtDateTime,
  mapsLink,
  paymentLabel,
  timeAgo,
  whatsappLink,
} from '../ui';

const TABS: { id: StageId | 'todos'; label: string }[] = [
  { id: 'novo', label: 'Novos' },
  { id: 'producao', label: 'Em produção' },
  { id: 'acabamento', label: 'Acabamento' },
  { id: 'pronto', label: 'Prontos' },
  { id: 'entrega', label: 'Em entrega' },
  { id: 'concluido', label: 'Concluídos' },
  { id: 'cancelado', label: 'Cancelados' },
  { id: 'aguardando', label: 'Aguardando pagamento' },
  { id: 'todos', label: 'Todos' },
];
const STAGE_LABEL: Record<StageId, string> = {
  aguardando: 'Aguardando pagamento',
  novo: 'Novo',
  producao: 'Em produção',
  acabamento: 'Acabamento',
  pronto: 'Pronto',
  entrega: 'Em entrega',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};
const NEXT: Partial<Record<StageId, { to: StageId; label: string }>> = {
  novo: { to: 'producao', label: 'Aceitar e iniciar produção' },
  producao: { to: 'acabamento', label: 'Enviar para acabamento' },
  acabamento: { to: 'pronto', label: 'Marcar como pronto' },
  pronto: { to: 'entrega', label: 'Saiu para entrega' },
  entrega: { to: 'concluido', label: 'Confirmar entrega' },
};
const MOVE_TO: StageId[] = ['novo', 'producao', 'acabamento', 'pronto', 'entrega', 'concluido'];

function mensagemWhats(o: OrderDetail) {
  const nome = firstName(o.customerName);
  const base = `Olá, ${nome}! Aqui é da NEX3D, sobre o seu pedido ${o.code}.`;
  if (o.stage === 'producao') return `Olá, ${nome}! Seu pedido ${o.code} já está na impressora 3D, camada por camada. Avisamos assim que ficar pronto. — NEX3D`;
  if (o.stage === 'pronto') return `Olá, ${nome}! Seu pedido ${o.code} está pronto e embalado. Vamos combinar a entrega? — NEX3D`;
  if (o.stage === 'entrega') return `Olá, ${nome}! Seu pedido ${o.code} saiu para entrega. — NEX3D`;
  if (o.stage === 'concluido') return `Olá, ${nome}! Seu pedido ${o.code} foi entregue. Gostou da peça? Sua avaliação ajuda muito a NEX3D.`;
  return base;
}

function isStage(v: string): v is StageId | 'todos' {
  return TABS.some((t) => t.id === v);
}

export function PedidosPage({ me, counts, param, go, refreshCounts, onAuthLost }: PageProps) {
  const [tab, setTab] = useState<StageId | 'todos'>(() => (isStage(param) ? param : 'novo'));
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [list, setList] = useState<OrderSummary[] | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string>(() => (param && !isStage(param) ? param : ''));

  useEffect(() => {
    if (isStage(param)) setTab(param);
    else if (param) {
      setSelected(param);
      setTab('todos');
    }
  }, [param]);

  const load = useCallback(async () => {
    try {
      setError('');
      const res = await staffApi.orders(tab, query || undefined);
      setList(res.orders);
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao carregar pedidos.');
    }
  }, [tab, query, onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);
  // pedido novo chegou (pulso) → atualiza a lista sem perder a seleção
  const lastNovo = useRef(counts?.novo);
  useEffect(() => {
    if (counts?.novo !== lastNovo.current) {
      lastNovo.current = counts?.novo;
      void load();
    }
  }, [counts?.novo, load]);
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(id);
  }, [q]);

  const onChanged = () => {
    void load();
    refreshCounts();
  };

  return (
    <div className={`sx-page sx-orders${selected ? ' has-selection' : ''}`}>
      <div className="sx-tabs" role="tablist" aria-label="Etapas">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`sx-tab${tab === t.id ? ' is-active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
            {t.id !== 'todos' && counts && <em className={t.id === 'novo' && counts.novo > 0 ? 'is-hot' : ''}>{counts[t.id] || 0}</em>}
          </button>
        ))}
      </div>

      <div className="sx-orders-grid">
        <section className="sx-orders-list" aria-label="Lista de pedidos">
          <label className="sx-search">
            <Search size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por código, nome, telefone ou e-mail" />
          </label>
          {error && <ErrorNote message={error} onRetry={load} />}
          {!list && !error && <Loading />}
          {list && list.length === 0 && (
            <Empty icon={<Box size={28} />} title={query ? 'Nada encontrado' : `Nenhum pedido em “${TABS.find((t) => t.id === tab)?.label}”`} text={tab === 'novo' && !query ? 'Quando um pagamento for confirmado, o pedido aparece aqui com aviso sonoro.' : undefined} />
          )}
          {list?.map((o) => (
            <button key={o.code} type="button" className={`sx-order-card${selected === o.code ? ' is-selected' : ''}${o.stage === 'novo' ? ' is-new' : ''}`} onClick={() => setSelected(o.code)}>
              <div className="sx-order-card-top">
                <strong>{o.code}</strong>
                <span className="sx-order-time"><Clock3 size={13} /> {timeAgo(o.paidAt || o.createdAt)}</span>
              </div>
              <div className="sx-order-card-name">{o.customerName}</div>
              <div className="sx-order-card-items">
                {o.itemsPreview.map((it, i) => (
                  <span key={i}>
                    <i style={{ background: it.colorHex || '#334' }} aria-hidden="true" />
                    {it.quantity}× {it.name}
                  </span>
                ))}
                {o.itemsCount > o.itemsPreview.reduce((s, it) => s + it.quantity, 0) && <span>+ mais itens</span>}
              </div>
              <div className="sx-order-card-foot">
                <StageBadge stage={o.stage} label={o.stageLabel} />
                {o.hasCustomQuote && <span className="sx-badge sx-tone-violet"><Sparkles size={12} /> Orçamento 3D</span>}
                <span className="sx-order-total">{fmtBRL(o.total)}</span>
              </div>
            </button>
          ))}
        </section>

        <section className="sx-orders-detail" aria-label="Detalhes do pedido">
          {selected ? (
            <OrderPanel key={selected} code={selected} me={me} go={go} onBack={() => setSelected('')} onChanged={onChanged} onAuthLost={onAuthLost} />
          ) : (
            <Empty icon={<FileText size={30} />} title="Selecione um pedido" text="Os detalhes do cliente, itens, pagamento e linha do tempo aparecem aqui." />
          )}
        </section>
      </div>
    </div>
  );
}

function OrderPanel({
  code,
  me,
  go,
  onBack,
  onChanged,
  onAuthLost,
}: {
  code: string;
  me: PageProps['me'];
  go: PageProps['go'];
  onBack: () => void;
  onChanged: () => void;
  onAuthLost: PageProps['onAuthLost'];
}) {
  const [data, setData] = useState<{ order: OrderDetail; events: OrderEvent[]; customer: { key: string; pedidos: number; gasto: number; segment: string } | null } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [ficha, setFicha] = useState<{ sku: string; name: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setError('');
      const res = await staffApi.order(code);
      setData(res);
      setNote(res.order.staffNotes || '');
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao abrir o pedido.');
    }
  }, [code, onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);

  const move = async (to: StageId, motivo = '') => {
    setBusy(true);
    try {
      await staffApi.moveOrder(code, to, motivo);
      setCancelOpen(false);
      setReason('');
      await load();
      onChanged();
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível mudar a etapa.');
    } finally {
      setBusy(false);
    }
  };
  const saveNote = async () => {
    if (!note.trim()) return;
    setBusy(true);
    try {
      await staffApi.noteOrder(code, note.trim());
      setNoteSaved(true);
      window.setTimeout(() => setNoteSaved(false), 2500);
      await load();
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  const o = data?.order;
  const timeline = useMemo(() => {
    if (!o || !data) return [];
    const rows: { when: string | null; title: string; who?: string; note?: string; tone: string }[] = [{ when: o.createdAt, title: 'Pedido criado na loja', tone: 'muted' }];
    if (o.paidAt) rows.push({ when: o.paidAt, title: `Pagamento confirmado · ${paymentLabel(o.paymentMethod)}`, tone: 'ok' });
    for (const e of data.events) {
      rows.push(
        e.kind === 'nota'
          ? { when: e.createdAt, title: 'Observação interna', who: e.staffName, note: e.note, tone: 'muted' }
          : { when: e.createdAt, title: `${STAGE_LABEL[e.from as StageId] || '—'} → ${STAGE_LABEL[e.to as StageId] || '—'}`, who: e.staffName, note: e.note, tone: e.to === 'cancelado' ? 'danger' : 'blue' }
      );
    }
    return rows;
  }, [o, data]);

  if (error && !o) return <ErrorNote message={error} onRetry={load} />;
  if (!o || !data) return <Loading />;
  const next = NEXT[o.stage];
  const canMove = o.stage !== 'aguardando' && o.paymentStatus !== 'canceled' && (o.stage !== 'cancelado' || ['dono', 'gerente'].includes(me.role));
  const wa = whatsappLink(o.customerPhone, mensagemWhats(o));
  const map = mapsLink(o.address, o.neighborhood, o.city, o.cep);

  return (
    <article className="sx-order">
      <header className="sx-order-head">
        <button type="button" className="sx-icon-btn sx-only-sm" onClick={onBack} aria-label="Voltar para a lista"><ArrowLeft size={18} /></button>
        <div>
          <h2>{o.code}</h2>
          <p>Feito {fmtDateTime(o.createdAt)} · {timeAgo(o.createdAt)}</p>
        </div>
        <StageBadge stage={o.stage} label={o.stageLabel} />
      </header>

      {error && <ErrorNote message={error} />}

      <div className="sx-order-actions">
        {next && canMove && (
          <button type="button" className="sx-btn sx-btn--primary" disabled={busy} onClick={() => void move(next.to)}>
            <CheckCircle2 size={17} /> {next.label}
          </button>
        )}
        {canMove && (
          <label className="sx-select-inline">
            <span>Mover para</span>
            <select value="" disabled={busy} onChange={(e) => e.target.value && void move(e.target.value as StageId)}>
              <option value="">Escolher etapa…</option>
              {MOVE_TO.filter((s) => s !== o.stage).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="sx-btn sx-btn--ghost" onClick={() => window.print()}><Printer size={16} /> Imprimir comanda</button>
        {canMove && o.stage !== 'cancelado' && (
          <button type="button" className="sx-btn sx-btn--danger" disabled={busy} onClick={() => setCancelOpen(true)}><Ban size={16} /> Cancelar</button>
        )}
      </div>
      {o.stage === 'aguardando' && <p className="sx-note-line">Aguardando o pagamento. O pedido entra em “Novos” assim que o pagamento for confirmado, ou expira em 5 minutos.</p>}

      <div className="sx-order-cols">
        <section className="sx-block">
          <h3><User size={16} /> Cliente</h3>
          <p className="sx-big">{o.customerName}</p>
          {data.customer && (
            <p className="sx-muted">
              {data.customer.pedidos} {data.customer.pedidos === 1 ? 'pedido pago' : 'pedidos pagos'} · {fmtBRL(data.customer.gasto)} no total · <span className="sx-badge sx-tone-blue">{data.customer.segment}</span>
            </p>
          )}
          <ul className="sx-contact">
            <li><Phone size={15} /> <a href={`tel:${o.customerPhone.replace(/[^\d+]/g, '')}`}>{o.customerPhone || '—'}</a></li>
            {o.customerEmail && <li><span aria-hidden="true">@</span> <a href={`mailto:${o.customerEmail}`}>{o.customerEmail}</a></li>}
            <li>
              <MapPin size={15} />
              <span>{[o.address, o.neighborhood, o.city].filter(Boolean).join(' · ') || '—'}{o.cep ? ` · CEP ${o.cep}` : ''}</span>
            </li>
          </ul>
          <div className="sx-row-btns">
            {wa && <a className="sx-btn sx-btn--whats" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> WhatsApp</a>}
            {map && <a className="sx-btn sx-btn--ghost" href={map} target="_blank" rel="noopener noreferrer"><MapPin size={16} /> Mapa</a>}
            {data.customer && me.perms.includes('clientes') && (
              <button type="button" className="sx-btn sx-btn--ghost" onClick={() => go('clientes', data.customer!.key)}><User size={16} /> Ficha do cliente</button>
            )}
          </div>
        </section>

        <section className="sx-block">
          <h3><CreditCard size={16} /> Pagamento</h3>
          <dl className="sx-dl">
            <dt>Forma</dt><dd>{paymentLabel(o.paymentMethod)}</dd>
            <dt>Situação</dt><dd>{o.paymentStatus === 'paid' ? `Pago ${fmtDateTime(o.paidAt)}` : o.paymentStatus === 'pending' ? 'Aguardando' : 'Cancelado'}</dd>
            {o.transactionNsu && (<><dt>Transação</dt><dd className="sx-mono">{o.transactionNsu}</dd></>)}
            {o.mpPaymentId && !o.mpPaymentId.startsWith('DEMO') && (<><dt>ID Mercado Pago</dt><dd className="sx-mono">{o.mpPaymentId}</dd></>)}
            {o.receiptUrl && (<><dt>Comprovante</dt><dd><a href={o.receiptUrl} target="_blank" rel="noopener noreferrer">Abrir <ExternalLink size={12} /></a></dd></>)}
          </dl>
          <dl className="sx-dl sx-dl--totals">
            <dt>Subtotal</dt><dd>{fmtBRL(o.subtotal)}</dd>
            {o.discount > 0 && (<><dt>Desconto</dt><dd>− {fmtBRL(o.discount)}</dd></>)}
            <dt>Frete</dt><dd>{o.shipping > 0 ? fmtBRL(o.shipping) : 'Grátis'}</dd>
            <dt className="sx-total">Total</dt><dd className="sx-total">{fmtBRL(o.total)}</dd>
          </dl>
        </section>
      </div>

      <section className="sx-block">
        <h3><Box size={16} /> Itens ({o.items.reduce((s, it) => s + it.quantity, 0)})</h3>
        <ul className="sx-items">
          {o.items.map((it, i) => (
            <li key={i}>
              {it.image ? <img src={it.image} alt="" width={56} height={56} loading="lazy" /> : <span className="sx-item-ph"><Sparkles size={18} /></span>}
              <div>
                <strong>{it.quantity}× {it.name}</strong>
                <span className="sx-item-specs">
                  {it.colorName && <span><i style={{ background: it.colorHex || '#334' }} aria-hidden="true" />{it.colorName}</span>}
                  {it.material && <span>{it.material}</span>}
                  {it.sizeLabel && <span>Tamanho {it.sizeLabel}</span>}
                  {it.finishLabel && <span>{it.finishLabel}</span>}
                  {it.sku && <span className="sx-mono">{it.sku}</span>}
                </span>
                {it.isCustomQuote && it.customSpecs && <p className="sx-specs-box">{it.customSpecs}</p>}
                {temFicha(it.sku) && <button type="button" className="sx-link" onClick={() => setFicha(it)}><Ruler size={14} /> Ver desenho da peça</button>}
              </div>
              <span className="sx-item-price">{fmtBRL(it.unitPrice * it.quantity)}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="sx-order-cols">
        <section className="sx-block">
          <h3><FileText size={16} /> Observação interna</h3>
          <p className="sx-muted">Só a equipe vê. Ex.: “embalar para presente”, “cliente busca no balcão”.</p>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder="Escreva uma observação…" />
          <button type="button" className="sx-btn sx-btn--ghost" disabled={busy || !note.trim() || note.trim() === (o.staffNotes || '')} onClick={() => void saveNote()}>
            {noteSaved ? 'Salvo' : 'Salvar observação'}
          </button>
        </section>
        <section className="sx-block">
          <h3><Clock3 size={16} /> Linha do tempo</h3>
          <ol className="sx-timeline">
            {timeline.map((t, i) => (
              <li key={i} className={`sx-tl-${t.tone}`}>
                <strong>{t.title}</strong>
                <span>{fmtDateTime(t.when)}{t.who ? ` · ${t.who}` : ''}</span>
                {t.note && <p>{t.note}</p>}
              </li>
            ))}
          </ol>
          <p className="sx-muted">O cliente vê em Minha conta: “{o.stage === 'aguardando' ? 'Pagamento em andamento' : o.customerStatus}”.</p>
        </section>
      </div>

      {/* comanda para impressão (só aparece no papel) */}
      <div className="sx-print" aria-hidden="true">
        <h1>NEX3D · {o.code}</h1>
        <p>{fmtDateTime(o.createdAt)} · {o.stageLabel} · {paymentLabel(o.paymentMethod)} {o.paymentStatus === 'paid' ? '(pago)' : ''}</p>
        <h2>Cliente</h2>
        <p>{o.customerName} · {o.customerPhone}<br />{[o.address, o.neighborhood, o.city].filter(Boolean).join(' · ')} {o.cep && `· CEP ${o.cep}`}</p>
        <h2>Itens</h2>
        <ul>
          {o.items.map((it, i) => (
            <li key={i}>☐ {it.quantity}× {it.name} — {[it.colorName, it.material, it.sizeLabel && `Tam. ${it.sizeLabel}`, it.finishLabel].filter(Boolean).join(' · ')}{it.customSpecs ? ` — ${it.customSpecs}` : ''}</li>
          ))}
        </ul>
        {o.staffNotes && (<><h2>Observação</h2><p>{o.staffNotes}</p></>)}
        <p className="sx-print-total">Total {fmtBRL(o.total)}</p>
      </div>

      {ficha && (
        <Modal title={ficha.name} onClose={() => setFicha(null)} tamanho="ficha">
          <FichaDaPeca sku={ficha.sku} />
        </Modal>
      )}

      {cancelOpen && (
        <Modal title={`Cancelar ${o.code}`} onClose={() => setCancelOpen(false)}>
          <p>O cliente verá “Cancelado pela loja” em Minha conta. Se o pedido já foi pago, faça o estorno no Mercado Pago ou na InfinitePay; este painel não devolve dinheiro sozinho.</p>
          <label className="sx-field">
            <span>Motivo (fica registrado)</span>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} autoFocus />
          </label>
          <div className="sx-modal-foot">
            <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setCancelOpen(false)}>Voltar</button>
            <button type="button" className="sx-btn sx-btn--danger" disabled={busy || reason.trim().length < 3} onClick={() => void move('cancelado', reason.trim())}>Confirmar cancelamento</button>
          </div>
        </Modal>
      )}
    </article>
  );
}
