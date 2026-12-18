import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Minus, Plus, Settings2, Trash2 } from 'lucide-react';
import type { PageProps } from '../StaffApp';
import { staffApi, type FinanceReport } from '../staffApi';
import { BarList, ChartCard, ColumnChart, LineChart, SERIES } from '../charts';
import { Empty, ErrorNote, Kpi, Loading, Modal, addDaysISO, fmtBRL, fmtDate, fmtDateTime, fmtDay, localToday, paymentLabel } from '../ui';

const SAIDAS = ['Filamento', 'Resina', 'Energia', 'Embalagem', 'Entrega / frete', 'Manutenção', 'Peças e bicos', 'Marketing', 'Taxas', 'Impostos', 'Aluguel', 'Salários / pró-labore', 'Outros'];
const ENTRADAS = ['Venda no balcão', 'Venda pelo WhatsApp', 'Encomenda', 'Aporte', 'Outros'];

type Preset = 'hoje' | '7' | '30' | 'mes' | '90' | 'custom';
function rangeOf(p: Preset, custom: { from: string; to: string }) {
  const hoje = localToday();
  if (p === 'hoje') return { from: hoje, to: hoje };
  if (p === '7') return { from: addDaysISO(hoje, -6), to: hoje };
  if (p === '30') return { from: addDaysISO(hoje, -29), to: hoje };
  if (p === '90') return { from: addDaysISO(hoje, -89), to: hoje };
  if (p === 'mes') return { from: `${hoje.slice(0, 8)}01`, to: hoje };
  return custom;
}

export function FinanceiroPage({ me, onAuthLost }: PageProps) {
  const [preset, setPreset] = useState<Preset>('30');
  const [custom, setCustom] = useState(() => ({ from: addDaysISO(localToday(), -29), to: localToday() }));
  const [data, setData] = useState<FinanceReport | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [entryKind, setEntryKind] = useState<'entrada' | 'saida' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const load = useCallback(async () => {
    const r = rangeOf(preset, custom);
    setLoading(true);
    try {
      setError('');
      setData(await staffApi.finance(r.from, r.to));
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao carregar o financeiro.');
    } finally {
      setLoading(false);
    }
  }, [preset, custom, onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (id: number) => {
    if (!window.confirm('Excluir este lançamento? Ele sai do fluxo de caixa.')) return;
    try {
      await staffApi.deleteEntry(id);
      void load();
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível excluir.');
    }
  };

  const t = data?.totals;
  const fee = data?.settings.gatewayFeePercent || 0;
  return (
    <div className="sx-page">
      <div className="sx-filters">
        <div className="sx-seg" role="group" aria-label="Período">
          {([['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['mes', 'Este mês'], ['90', '90 dias'], ['custom', 'Personalizado']] as [Preset, string][]).map(([id, label]) => (
            <button key={id} type="button" className={preset === id ? 'is-active' : ''} onClick={() => setPreset(id)}>{label}</button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="sx-range">
            <input type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} aria-label="De" />
            <span>até</span>
            <input type="date" value={custom.to} min={custom.from} max={localToday()} onChange={(e) => setCustom({ ...custom, to: e.target.value })} aria-label="Até" />
          </div>
        )}
        <div className="sx-filters-actions">
          <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setEntryKind('entrada')}><Plus size={16} /> Entrada</button>
          <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setEntryKind('saida')}><Minus size={16} /> Saída</button>
          {me.role === 'dono' && <button type="button" className="sx-icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Configurações do financeiro" title="Taxa e meta"><Settings2 size={18} /></button>}
        </div>
      </div>

      {error && <ErrorNote message={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data && t && (
        <div className={loading ? 'sx-refetch' : ''}>
          <section className="sx-finance-strip" aria-label="Resumo do período">
            <div className="sx-hero-figure">
              <span>Saldo do período</span>
              <strong className={t.saldo < 0 ? 'is-neg' : ''}>{fmtBRL(t.saldo)}</strong>
              <small>{fmtDate(data.from)} a {fmtDate(data.to)} · entradas líquidas − saídas</small>
            </div>
            <div className="sx-kpis">
              <Kpi label="Vendas brutas" value={fmtBRL(t.bruto)} hint={`${t.pedidosPagos} pedidos pagos`} />
              <Kpi label={`Taxas estimadas (${fee.toLocaleString('pt-BR')}%)`} value={`− ${fmtBRL(t.taxasEstimadas)}`} hint={fee ? 'Mercado Pago / InfinitePay' : 'Defina a taxa média na engrenagem'} />
              <Kpi label="Entradas lançadas" value={fmtBRL(t.entradasManuais)} hint="Balcão, WhatsApp e outras" />
              <Kpi label="Saídas" value={`− ${fmtBRL(t.saidas)}`} hint="Filamento, energia, embalagem…" />
              <Kpi label="Ticket médio" value={fmtBRL(t.ticketMedio)} />
              <Kpi label="Cancelados após pagamento" value={fmtBRL(t.valorCancelado)} hint={`${t.cancelados} pedidos · conferir estorno`} />
            </div>
          </section>

          <ChartCard
            title="Entradas e saídas por dia"
            subtitle={`Entradas = pedidos pagos (líquido de ${fee.toLocaleString('pt-BR')}% de taxa) + entradas lançadas`}
            table={
              <table className="sx-table">
                <thead><tr><th>Dia</th><th className="num">Pedidos</th><th className="num">Entradas</th><th className="num">Saídas</th><th className="num">Saldo do dia</th><th className="num">Acumulado</th></tr></thead>
                <tbody>{data.daily.map((d) => <tr key={d.date}><td>{fmtDay(d.date)}</td><td className="num">{d.pedidos}</td><td className="num">{fmtBRL(d.entradas)}</td><td className="num">{fmtBRL(d.saidas)}</td><td className="num">{fmtBRL(d.saldo)}</td><td className="num">{fmtBRL(d.acumulado)}</td></tr>)}</tbody>
              </table>
            }
          >
            <ColumnChart
              data={data.daily as never}
              series={[{ key: 'entradas', label: 'Entradas', color: SERIES.entradas }, { key: 'saidas', label: 'Saídas', color: SERIES.saidas }]}
              labelOf={(d) => fmtDay(String(d.date))}
              format={fmtBRL}
              height={240}
            />
          </ChartCard>

          <div className="sx-grid-2">
            <ChartCard title="Saldo acumulado" subtitle="Quanto sobrou somando dia a dia no período">
              <LineChart data={data.daily as never} valueKey="acumulado" label="Saldo acumulado" color={SERIES.saldo} labelOf={(d) => fmtDay(String(d.date))} format={fmtBRL} />
            </ChartCard>
            <section className="sx-card">
              <header className="sx-card-head"><div><h3>Vendas por forma de pagamento</h3><p>Valor bruto dos pedidos pagos</p></div></header>
              {data.byPayment.length === 0 ? <Empty title="Sem vendas no período" /> : (
                <BarList label="Vendas por forma de pagamento" color={SERIES.entradas} format={fmtBRL} rows={data.byPayment.map((p) => ({ name: paymentLabel(p.method), value: p.total, hint: `${p.count} pedidos` }))} />
              )}
            </section>
          </div>

          <div className="sx-grid-2">
            <section className="sx-card">
              <header className="sx-card-head"><div><h3>Para onde foi o dinheiro</h3><p>Saídas por categoria</p></div></header>
              {data.bySaidaCategory.length === 0 ? <Empty title="Nenhuma saída lançada" text="Lance gastos com filamento, energia, embalagem etc. para ver o lucro real." /> : (
                <BarList label="Saídas por categoria" color={SERIES.saidas} format={fmtBRL} rows={data.bySaidaCategory.map((c) => ({ name: c.category, value: c.total }))} />
              )}
            </section>
            <section className="sx-card">
              <header className="sx-card-head"><div><h3>Produtos que mais faturaram</h3><p>Valor dos itens no período</p></div></header>
              {data.topProducts.length === 0 ? <Empty title="Sem vendas no período" /> : (
                <BarList label="Faturamento por produto" color={SERIES.entradas} format={fmtBRL} rows={[...data.topProducts].sort((a, b) => b.total - a.total).map((p) => ({ name: p.name, value: p.total, hint: `${p.qty} un.` }))} />
              )}
            </section>
          </div>

          <section className="sx-card">
            <header className="sx-card-head"><div><h3>Lançamentos do período</h3><p>Entradas e saídas registradas pela equipe</p></div></header>
            {data.entries.length === 0 ? <Empty title="Nenhum lançamento" text="Use os botões Entrada e Saída acima." /> : (
              <div className="sx-table-wrap">
                <table className="sx-table">
                  <thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Por</th><th className="num">Valor</th><th aria-label="Ações" /></tr></thead>
                  <tbody>
                    {data.entries.map((e) => (
                      <tr key={e.id}>
                        <td>{fmtDate(e.date)}</td>
                        <td><span className={`sx-kind sx-kind--${e.kind}`}><i style={{ background: e.kind === 'entrada' ? SERIES.entradas : SERIES.saidas }} aria-hidden="true" />{e.kind === 'entrada' ? 'Entrada' : 'Saída'}</span></td>
                        <td>{e.category}</td>
                        <td>{e.description || '—'}</td>
                        <td>{e.staffName}</td>
                        <td className="num">{e.kind === 'saida' ? '− ' : ''}{fmtBRL(e.amount)}</td>
                        <td><button type="button" className="sx-icon-btn" onClick={() => void remove(e.id)} aria-label="Excluir lançamento"><Trash2 size={15} /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="sx-card">
            <header className="sx-card-head"><div><h3>Pedidos pagos no período</h3><p>Entram automaticamente no caixa quando o pagamento é confirmado</p></div></header>
            {data.paidOrders.length === 0 ? <Empty title="Nenhum pedido pago no período" /> : (
              <div className="sx-table-wrap">
                <table className="sx-table">
                  <thead><tr><th>Pago em</th><th>Pedido</th><th>Cliente</th><th>Forma</th><th className="num">Valor</th></tr></thead>
                  <tbody>{data.paidOrders.map((p) => <tr key={p.code}><td>{fmtDateTime(p.paidAt)}</td><td className="sx-mono">{p.code}</td><td>{p.customerName}</td><td>{paymentLabel(p.method)}</td><td className="num">{fmtBRL(p.total)}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {entryKind && <EntryModal kind={entryKind} onClose={() => setEntryKind(null)} onSaved={() => { setEntryKind(null); void load(); }} onAuthLost={onAuthLost} />}
      {settingsOpen && data && <SettingsModal initial={data.settings} onClose={() => setSettingsOpen(false)} onSaved={() => { setSettingsOpen(false); void load(); }} onAuthLost={onAuthLost} />}
    </div>
  );
}

function EntryModal({ kind, onClose, onSaved, onAuthLost }: { kind: 'entrada' | 'saida'; onClose: () => void; onSaved: () => void; onAuthLost: PageProps['onAuthLost'] }) {
  const cats = kind === 'saida' ? SAIDAS : ENTRADAS;
  const [f, setF] = useState({ category: cats[0], description: '', amount: '', date: localToday() });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(f.amount.replace(/\./g, '').replace(',', '.'));
    if (!(amount > 0)) return setError('Informe um valor maior que zero.');
    setBusy(true);
    try {
      await staffApi.addEntry({ kind, category: f.category, description: f.description.trim(), amount, date: f.date });
      onSaved();
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={kind === 'saida' ? 'Lançar saída' : 'Lançar entrada'} onClose={onClose}>
      <form className="sx-form" onSubmit={submit}>
        <label className="sx-field"><span>Categoria</span>
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{cats.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="sx-field"><span>Valor (R$)</span>
          <input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="0,00" required autoFocus />
        </label>
        <label className="sx-field"><span>Data</span>
          <input type="date" value={f.date} max={localToday()} onChange={(e) => setF({ ...f, date: e.target.value })} required />
        </label>
        <label className="sx-field"><span>Descrição (opcional)</span>
          <input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={200} placeholder={kind === 'saida' ? 'Ex.: 3 rolos PLA+ preto' : 'Ex.: vaso vendido na feira'} />
        </label>
        {error && <p className="sx-form-error" role="alert">{error}</p>}
        <div className="sx-modal-foot">
          <button type="button" className="sx-btn sx-btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="sx-btn sx-btn--primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}

function SettingsModal({ initial, onClose, onSaved, onAuthLost }: { initial: FinanceReport['settings']; onClose: () => void; onSaved: () => void; onAuthLost: PageProps['onAuthLost'] }) {
  const [fee, setFee] = useState(String(initial.gatewayFeePercent).replace('.', ','));
  const [goal, setGoal] = useState(initial.monthlyGoal ? String(initial.monthlyGoal).replace('.', ',') : '');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await staffApi.saveSettings({ gatewayFeePercent: Number(fee.replace(',', '.') || 0), monthlyGoal: Number(goal.replace(/\./g, '').replace(',', '.') || 0) });
      onSaved();
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    }
  };
  return (
    <Modal title="Configurações do financeiro" onClose={onClose}>
      <form className="sx-form" onSubmit={submit}>
        <label className="sx-field"><span>Taxa média do pagamento (%)</span>
          <input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
          <small>Média do que Mercado Pago / InfinitePay descontam por venda. Usada para estimar o líquido.</small>
        </label>
        <label className="sx-field"><span>Meta de faturamento do mês (R$)</span>
          <input inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Ex.: 8000" />
          <small>Aparece como barra de progresso no Início. Deixe vazio para não usar.</small>
        </label>
        {error && <p className="sx-form-error" role="alert">{error}</p>}
        <div className="sx-modal-foot">
          <button type="button" className="sx-btn sx-btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="sx-btn sx-btn--primary">Salvar</button>
        </div>
      </form>
    </Modal>
  );
}
