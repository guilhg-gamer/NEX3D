// Gráficos do painel (SVG próprio, sem biblioteca). Regras: um eixo só, marcas finas, topo arredondado 4px,
// gap de 2px entre barras vizinhas, dica ao passar o mouse/foco, e tabela equivalente para leitura sem cor.
// Paleta validada (scripts/validate_palette.js, modo escuro, superfície #0e1320): entradas #2f7dff,
// saídas #e76624, saldo #00a888 — todas ≥ 3:1 e separáveis por daltônicos.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export const SERIES = { entradas: '#2f7dff', saidas: '#e76624', saldo: '#00a888' } as const;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceTicks(max: number, min = 0, count = 4) {
  const span = Math.max(1, max - min);
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || mag * 10;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step || step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
const tickLabel = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (a >= 10000) return `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil`;
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
};

/** Caminho de barra com topo arredondado (4px) e base reta. Valores negativos arredondam embaixo. */
function barPath(x: number, y0: number, w: number, h: number) {
  if (h === 0) return '';
  const up = h > 0;
  const r = Math.min(4, Math.abs(h), w / 2);
  const top = up ? y0 - h : y0;
  const bot = up ? y0 : y0 - h;
  return up
    ? `M${x},${bot}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${bot}Z`
    : `M${x},${top}V${bot - r}Q${x},${bot} ${x + r},${bot}H${x + w - r}Q${x + w},${bot} ${x + w},${bot - r}V${top}Z`;
}

export interface SeriesDef {
  key: string;
  label: string;
  color: string;
}
interface Tip {
  x: number;
  y: number;
  title: string;
  rows: { label: string; value: string; color: string }[];
}

function Tooltip({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null;
  const left = Math.min(Math.max(tip.x, 90), width - 90);
  return (
    <div className="sx-tip" style={{ left, top: tip.y }} role="status">
      <span className="sx-tip-title">{tip.title}</span>
      {tip.rows.map((r) => (
        <span key={r.label} className="sx-tip-row">
          <i style={{ background: r.color }} aria-hidden="true" />
          <strong>{r.value}</strong>
          <small>{r.label}</small>
        </span>
      ))}
    </div>
  );
}

function Legend({ series }: { series: SeriesDef[] }) {
  if (series.length < 2) return null;
  return (
    <div className="sx-legend">
      {series.map((s) => (
        <span key={s.key}>
          <i style={{ background: s.color }} aria-hidden="true" />
          {s.label}
        </span>
      ))}
    </div>
  );
}

export function ChartCard({ title, subtitle, children, table, action }: { title: string; subtitle?: string; children: ReactNode; table?: ReactNode; action?: ReactNode }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className="sx-card sx-chart-card">
      <header className="sx-card-head">
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="sx-card-actions">
          {action}
          {table && (
            <button type="button" className="sx-link" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
              {showTable ? 'Ver gráfico' : 'Ver tabela'}
            </button>
          )}
        </div>
      </header>
      {showTable && table ? <div className="sx-table-wrap">{table}</div> : children}
    </section>
  );
}

/** Colunas por dia: 1 série ou 2 agrupadas (entradas × saídas). */
export function ColumnChart({
  data,
  series,
  labelOf,
  format,
  height = 220,
}: {
  data: Record<string, number | string>[];
  series: SeriesDef[];
  labelOf: (row: Record<string, number | string>) => string;
  format: (v: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip | null>(null);
  const [hover, setHover] = useState(-1);
  const m = { l: 46, r: 8, t: 12, b: 26 };
  const plotW = Math.max(10, width - m.l - m.r);
  const plotH = height - m.t - m.b;
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key] || 0))));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const y = (v: number) => m.t + plotH - (v / top) * plotH;
  const band = plotW / Math.max(1, data.length);
  const gap = 2;
  const barW = Math.max(2, Math.min(24, (band * 0.72 - gap * (series.length - 1)) / series.length));
  const groupW = barW * series.length + gap * (series.length - 1);
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(plotW / 54))));

  const show = (i: number) => {
    const d = data[i];
    setHover(i);
    setTip({
      x: m.l + band * i + band / 2,
      y: m.t,
      title: labelOf(d),
      rows: series.map((s) => ({ label: s.label, value: format(Number(d[s.key] || 0)), color: s.color })),
    });
  };
  return (
    <div className="sx-chart" ref={ref} onMouseLeave={() => { setTip(null); setHover(-1); }}>
      <Legend series={series} />
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`Gráfico de colunas: ${series.map((s) => s.label).join(' e ')}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={width - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'sx-axis' : 'sx-grid'} />
              <text x={m.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="sx-tick">{tickLabel(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const x0 = m.l + band * i + (band - groupW) / 2;
            return (
              <g key={i} className={hover === i ? 'is-hover' : hover >= 0 ? 'is-dim' : ''}>
                {series.map((s, j) => {
                  const v = Number(d[s.key] || 0);
                  const h = (v / top) * plotH;
                  return <path key={s.key} d={barPath(x0 + j * (barW + gap), y(0), barW, h)} fill={s.color} />;
                })}
                {i % every === 0 && (
                  <text x={m.l + band * i + band / 2} y={height - 8} textAnchor="middle" className="sx-tick">{labelOf(d)}</text>
                )}
                <rect
                  x={m.l + band * i}
                  y={m.t}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${labelOf(d)}: ${series.map((s) => `${s.label} ${format(Number(d[s.key] || 0))}`).join(', ')}`}
                  onMouseMove={() => show(i)}
                  onFocus={() => show(i)}
                  onBlur={() => { setTip(null); setHover(-1); }}
                />
              </g>
            );
          })}
        </svg>
      )}
      <Tooltip tip={tip} width={width} />
    </div>
  );
}

/** Linha única com área suave (saldo acumulado). Cruz de leitura segue o mouse e encaixa no dia mais próximo. */
export function LineChart({
  data,
  valueKey,
  label,
  color,
  labelOf,
  format,
  height = 200,
}: {
  data: Record<string, number | string>[];
  valueKey: string;
  label: string;
  color: string;
  labelOf: (row: Record<string, number | string>) => string;
  format: (v: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [idx, setIdx] = useState(-1);
  const m = { l: 46, r: 64, t: 14, b: 26 };
  const plotW = Math.max(10, width - m.l - m.r);
  const plotH = height - m.t - m.b;
  const vals = data.map((d) => Number(d[valueKey] || 0));
  const ticks = niceTicks(Math.max(0, ...vals), Math.min(0, ...vals));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const x = (i: number) => m.l + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const y = (v: number) => m.t + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const pts = vals.map((v, i) => [x(i), y(v)] as const);
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join('');
  const area = pts.length ? `${line}L${pts[pts.length - 1][0]},${y(Math.max(lo, 0))}L${pts[0][0]},${y(Math.max(lo, 0))}Z` : '';
  const every = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(plotW / 54))));
  const last = vals.length - 1;

  const pick = (clientX: number, rect: DOMRect) => {
    const rel = clientX - rect.left - m.l;
    setIdx(Math.max(0, Math.min(last, Math.round((rel / plotW) * last))));
  };
  const tip: Tip | null = idx >= 0 ? { x: x(idx), y: m.t, title: labelOf(data[idx]), rows: [{ label, value: format(vals[idx]), color }] } : null;
  return (
    <div className="sx-chart" ref={ref}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Gráfico de linha: ${label}`}
          tabIndex={0}
          onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setIdx(-1)}
          onFocus={() => setIdx(last)}
          onBlur={() => setIdx(-1)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, (i < 0 ? last : i) - 1));
            if (e.key === 'ArrowRight') setIdx((i) => Math.min(last, (i < 0 ? last : i) + 1));
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={width - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'sx-axis' : 'sx-grid'} />
              <text x={m.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="sx-tick">{tickLabel(t)}</text>
            </g>
          ))}
          {data.map((d, i) =>
            i % every === 0 ? (
              <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="sx-tick">{labelOf(d)}</text>
            ) : null
          )}
          <path d={area} fill={color} opacity={0.1} />
          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {last >= 0 && (
            <>
              <circle cx={pts[last][0]} cy={pts[last][1]} r={4} fill={color} stroke="var(--sx-surface)" strokeWidth={2} />
              <text x={pts[last][0] + 8} y={pts[last][1]} dy="0.32em" className="sx-end-label">{tickLabel(vals[last])}</text>
            </>
          )}
          {idx >= 0 && (
            <>
              <line x1={x(idx)} x2={x(idx)} y1={m.t} y2={m.t + plotH} className="sx-cross" />
              <circle cx={pts[idx][0]} cy={pts[idx][1]} r={4} fill={color} stroke="var(--sx-surface)" strokeWidth={2} />
            </>
          )}
        </svg>
      )}
      <Tooltip tip={tip} width={width} />
    </div>
  );
}

/** Barras horizontais com o valor na ponta (uma série). */
export function BarList({ rows, color, format, label }: { rows: { name: string; value: number; hint?: string }[]; color: string; format: (v: number) => string; label: string }) {
  const max = useMemo(() => Math.max(1, ...rows.map((r) => r.value)), [rows]);
  return (
    <ul className="sx-barlist" aria-label={label}>
      {rows.map((r) => (
        <li key={r.name} title={r.hint ? `${r.name} · ${r.hint}` : r.name}>
          <span className="sx-barlist-name">{r.name}</span>
          <span className="sx-barlist-track">
            <span className="sx-barlist-bar" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: color }} />
            <strong>{format(r.value)}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}
