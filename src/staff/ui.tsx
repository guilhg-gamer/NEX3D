import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { StageId } from './staffApi';
import { ligarToqueDeVidro } from '../utils/toqueDeVidro';

/** botões que ganham o toque de gel sem precisar mudar cada página */
const COM_GEL = '.sx-btn:not(:disabled), .sx-icon-btn, .sx-tab, .sx-seg button, .sx-fila-item, .sx-order-card, .sx-sup-chip, .sx-sup-order';
export function useToqueDeGel() {
  const soltar = useRef<(() => void) | undefined>(undefined);
  return useCallback((el: HTMLElement | null) => {
    soltar.current?.();
    soltar.current = el ? ligarToqueDeVidro(el, COM_GEL) : undefined;
  }, []);
}

// ---------- formatação (pt-BR, fuso de São Luís)
const TZ = 'America/Fortaleza'; // mesmo fuso de São Luís (UTC−3, sem horário de verão)
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brlCompact = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });
export const fmtBRL = (v: number) => brl.format(Number(v || 0));
export const fmtBRLCompact = (v: number) => (Math.abs(v) >= 10000 ? brlCompact.format(v) : brl.format(Math.round(v)));

export function toDate(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const s = String(raw).trim();
  // data pura (AAAA-MM-DD) é dia local da loja: meio-dia UTC evita virar o dia anterior no fuso −3
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T12:00:00Z`);
  const iso = s.includes('T') ? (/(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}Z`) : `${s.replace(' ', 'T')}Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}
export function fmtDateTime(raw: string | null | undefined) {
  const d = toDate(raw);
  return d ? d.toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
}
export function fmtDate(raw: string | null | undefined) {
  const d = toDate(raw);
  return d ? d.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
}
export function fmtDay(day: string) {
  const [y, m, d] = day.split('-');
  return `${d}/${m}${y ? '' : ''}`;
}
export function timeAgo(raw: string | null | undefined) {
  const d = toDate(raw);
  if (!d) return '—';
  const min = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return dias === 1 ? 'há 1 dia' : `há ${dias} dias`;
}
export function localToday() {
  return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
}
export function addDaysISO(day: string, n: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}

const METODOS: Record<string, string> = {
  pix: 'Pix',
  credit_card: 'Crédito',
  debit_card: 'Débito',
  prepaid_card: 'Pré-pago',
  ticket: 'Boleto',
  boleto: 'Boleto',
  bolbradesco: 'Boleto',
  account_money: 'Saldo Mercado Pago',
  wallet: 'Mercado Pago',
  mercadopago: 'Mercado Pago',
  mercadopago_demo: 'Demonstração',
  infinitepay: 'InfinitePay',
  credit: 'Crédito',
  debit: 'Débito',
};
export const paymentLabel = (m: string) => METODOS[String(m || '').toLowerCase()] || (m ? m.replace(/_/g, ' ') : '—');

export function whatsappLink(phone: string, text = '') {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (!d.startsWith('55')) d = `55${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
export const firstName = (n: string) => String(n || '').trim().split(/\s+/)[0] || '';
export function mapsLink(address: string, neighborhood: string, city: string, cep: string) {
  const q = [address, neighborhood, city, cep].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}

// ---------- componentes
export const STAGE_TONE: Record<StageId, string> = {
  aguardando: 'muted',
  novo: 'alert',
  producao: 'blue',
  acabamento: 'violet',
  pronto: 'cyan',
  entrega: 'warm',
  concluido: 'ok',
  cancelado: 'danger',
};
export function StageBadge({ stage, label }: { stage: StageId; label: string }) {
  return <span className={`sx-badge sx-tone-${STAGE_TONE[stage] || 'muted'}`}>{label}</span>;
}

export function Modal({ title, onClose, children, wide = false, tamanho }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; tamanho?: 'ficha' }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const gel = useToqueDeGel();
  // direto no corpo da página: assim nenhuma barra fica por cima da janela
  return createPortal(
    <div className="sx-modal-back" ref={gel} role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sx-modal${wide ? ' sx-modal--wide' : ''}${tamanho ? ` sx-modal--${tamanho}` : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="sx-modal-head">
          <h2>{title}</h2>
          <button type="button" className="sx-icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </header>
        <div className="sx-modal-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function Empty({ icon, title, text }: { icon?: ReactNode; title: string; text?: string }) {
  return (
    <div className="sx-empty">
      {icon}
      <strong>{title}</strong>
      {text && <p>{text}</p>}
    </div>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'ok' | 'danger' | 'alert' }) {
  return (
    <div className={`sx-kpi${tone ? ` sx-kpi--${tone}` : ''}`}>
      <span className="sx-kpi-label">{label}</span>
      <strong className="sx-kpi-value">{value}</strong>
      {hint && <span className="sx-kpi-hint">{hint}</span>}
    </div>
  );
}

export function Loading({ text = 'Carregando…' }: { text?: string }) {
  return (
    <div className="sx-loading" role="status">
      <span className="sx-spinner" aria-hidden="true" />
      {text}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="sx-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="sx-btn sx-btn--ghost" onClick={onRetry}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

// Som de novo pedido: duas notas curtas sintetizadas (sem arquivo de áudio).
let audioCtx: AudioContext | null = null;
export function unlockAudio() {
  try {
    audioCtx = audioCtx || new AudioContext();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {
    audioCtx = null;
  }
}
export function playChime() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  [880, 1318.5, 1760].forEach((f, i) => {
    const o = audioCtx!.createOscillator();
    const g = audioCtx!.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    const t0 = now + i * 0.13;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
    o.connect(g).connect(audioCtx!.destination);
    o.start(t0);
    o.stop(t0 + 0.65);
  });
}
