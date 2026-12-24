import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowRight, Clock3, PackageCheck } from 'lucide-react';
import type { PageProps } from '../StaffApp';
import { BotaoDeFogo, Foguinho } from '../../components/BotaoDeFogo';
import { LiquidGlass } from '../../components/LiquidGlass';
import { FichaDaPeca } from '../FichaDaPeca';
import { staffApi, type Overview, type StageId } from '../staffApi';
import { BarList, ChartCard, ColumnChart, SERIES } from '../charts';
import { Empty, ErrorNote, Kpi, Loading, StageBadge, fmtBRL, fmtDay, timeAgo } from '../ui';

const FILA: { id: StageId; label: string }[] = [
  { id: 'novo', label: 'Novos' },
  { id: 'producao', label: 'Em produção' },
  { id: 'acabamento', label: 'Acabamento' },
  { id: 'pronto', label: 'Prontos' },
  { id: 'entrega', label: 'Em entrega' },
  { id: 'aguardando', label: 'Aguardando pagamento' },
];

function saudacao() {
  const h = Number(new Date().toLocaleString('pt-BR', { timeZone: 'America/Fortaleza', hour: '2-digit', hour12: false }));
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

export function InicioPage({ me, counts, go, onAuthLost }: PageProps) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setError('');
      setData(await staffApi.overview());
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao carregar.');
    }
  }, [onAuthLost]);
  useEffect(() => {
    void load();
  }, [load, counts?.novo]);

  if (error) return <ErrorNote message={error} onRetry={load} />;
  if (!data) return <Loading />;
  const c = counts || data.counts;
  const novos = c?.novo || 0;
  const f = data.finance;
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza', weekday: 'long', day: 'numeric', month: 'long' });
  const metaPct = f && f.monthlyGoal > 0 ? Math.min(100, (f.mes.entradas / f.monthlyGoal) * 100) : 0;

  return (
    <div className="sx-page">
      <div className="sx-hello">
        <div>
          <h2>{saudacao()}, {me.name.split(' ')[0]}</h2>
          <p>{hoje}</p>
        </div>
        <BotaoDeFogo
          href="/colaborador/pedidos"
          className="hero-cta hero-cta--solid"
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey) return; // abrir em outra aba continua valendo
            e.preventDefault();
            go('pedidos', novos ? 'novo' : '');
          }}
        >
          <span className="hero-cta__icon hero-cta__icon--fogo" aria-hidden="true">
            <Foguinho />
          </span>
          <span className="hero-cta__label">{novos ? `${novos} ${novos === 1 ? 'pedido novo' : 'pedidos novos'}` : 'Ver os pedidos'}</span>
          <span className="hero-cta__go">
            <ArrowRight size={16} strokeWidth={2.6} className="hero-cta__arrow" />
          </span>
        </BotaoDeFogo>
      </div>

      <section className="sx-fila" aria-label="Fila de pedidos">
        {FILA.map((s) => (
          <button key={s.id} type="button" className={`sx-fila-item sx-fila-${s.id}${(c?.[s.id] || 0) > 0 && s.id === 'novo' ? ' is-hot' : ''}`} data-glass-host="" onClick={() => go('pedidos', s.id)}>
            <LiquidGlass kind="cartao" />
            <strong>{c?.[s.id] || 0}</strong>
            <span>{s.label}</span>
          </button>
        ))}
      </section>

      {f && (
        <section className="sx-finance-strip" aria-label="Resumo financeiro">
          <div className="sx-hero-figure">
            <span>Faturamento líquido do mês</span>
            <strong>{fmtBRL(f.mes.entradas)}</strong>
            <small>{f.mes.pedidos} pedidos pagos · saídas {fmtBRL(f.mes.saidas)}</small>
            {f.monthlyGoal > 0 && (
              <div className="sx-meter" role="meter" aria-valuenow={Math.round(metaPct)} aria-valuemin={0} aria-valuemax={100} aria-label="Meta do mês">
                <span style={{ width: `${metaPct}%` }} />
                <small>{Math.round(metaPct)}% da meta de {fmtBRL(f.monthlyGoal)}</small>
              </div>
            )}
          </div>
          <div className="sx-kpis sx-kpis--4">
            <Kpi label="Hoje" value={fmtBRL(f.hoje.entradas)} hint={`${f.hoje.pedidos} ${f.hoje.pedidos === 1 ? 'pedido' : 'pedidos'}`} />
            <Kpi label="Últimos 7 dias" value={fmtBRL(f.semana.entradas)} hint={`${f.semana.pedidos} pedidos`} />
            <Kpi label="Ticket médio (30 dias)" value={fmtBRL(f.ticketMedio)} />
            <Kpi label="Aguardando pagamento" value={fmtBRL(f.aReceberValor)} hint={`${f.aReceberQtd} ${f.aReceberQtd === 1 ? 'pedido' : 'pedidos'} · expiram em 5 min`} />
          </div>
        </section>
      )}

      <div className="sx-grid-2">
        {f && (
          <ChartCard
            title="Entradas por dia"
            subtitle="Últimos 30 dias · pedidos pagos (líquido de taxa) + entradas lançadas"
            action={<button type="button" className="sx-link" onClick={() => go('financeiro')}>Financeiro <ArrowRight size={14} /></button>}
            table={
              <table className="sx-table">
                <thead><tr><th>Dia</th><th className="num">Pedidos</th><th className="num">Entradas</th></tr></thead>
                <tbody>{f.ultimos30.map((d) => <tr key={d.date}><td>{fmtDay(d.date)}</td><td className="num">{d.pedidos}</td><td className="num">{fmtBRL(d.entradas)}</td></tr>)}</tbody>
              </table>
            }
          >
            <ColumnChart data={f.ultimos30 as never} series={[{ key: 'entradas', label: 'Entradas', color: SERIES.entradas }]} labelOf={(d) => fmtDay(String(d.date))} format={fmtBRL} />
          </ChartCard>
        )}

        <section className="sx-card">
          <header className="sx-card-head">
            <div>
              <h3><AlertTriangle size={16} className="sx-ico-alert" /> Atenção no prazo</h3>
              <p>Pagos há mais de 3 dias e ainda não prontos</p>
            </div>
          </header>
          {data.late.length === 0 ? (
            <Empty icon={<PackageCheck size={28} />} title="Tudo dentro do prazo" text="Nenhum pedido atrasado agora." />
          ) : (
            <ul className="sx-mini-list">
              {data.late.length > 6 && (
                <li className="sx-mini-more">
                  <button type="button" onClick={() => go('pedidos', 'novo')}>{data.late.length} pedidos fora do prazo · mostrando os 6 mais antigos <ArrowRight size={14} /></button>
                </li>
              )}
              {[...data.late].sort((a, b) => String(a.paidAt || a.createdAt).localeCompare(String(b.paidAt || b.createdAt))).slice(0, 6).map((o) => (
                <li key={o.code}>
                  <button type="button" onClick={() => go('pedidos', o.code)}>
                    <span><strong>{o.code}</strong> · {o.customerName}</span>
                    <span className="sx-mini-meta"><StageBadge stage={o.stage} label={o.stageLabel} /> <Clock3 size={13} /> pago {timeAgo(o.paidAt || o.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="sx-grid-2">
        <section className="sx-card">
          <header className="sx-card-head">
            <div><h3>Últimos pedidos</h3><p>Os 8 mais recentes, de qualquer etapa</p></div>
            <button type="button" className="sx-link" onClick={() => go('pedidos', 'todos')}>Ver todos <ArrowRight size={14} /></button>
          </header>
          {data.recent.length === 0 ? (
            <Empty title="Nenhum pedido ainda" text="Quando alguém comprar na loja, o pedido aparece aqui na hora." />
          ) : (
            <ul className="sx-mini-list">
              {data.recent.map((o) => (
                <li key={o.code}>
                  <button type="button" onClick={() => go('pedidos', o.code)}>
                    <span><strong>{o.code}</strong> · {o.customerName}</span>
                    <span className="sx-mini-meta"><StageBadge stage={o.stage} label={o.stageLabel} /> {fmtBRL(o.total)} · {timeAgo(o.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {f && (
          <section className="sx-card">
            <header className="sx-card-head"><div><h3>Mais vendidos</h3><p>Unidades nos últimos 30 dias</p></div></header>
            {f.topProducts.length === 0 ? (
              <Empty title="Sem vendas no período" />
            ) : (
              <BarList label="Produtos mais vendidos" color={SERIES.entradas} format={(v) => `${v} un.`} rows={f.topProducts.map((p) => ({ name: p.name, value: p.qty, hint: fmtBRL(p.total) }))} />
            )}
          </section>
        )}
      </div>

      <section className="sx-card">
        <header className="sx-card-head">
          <div><h3>Fichas das peças</h3><p>Medidas, camada, peso e tempo de impressão</p></div>
        </header>
        <FichaDaPeca />
      </section>
    </div>
  );
}
