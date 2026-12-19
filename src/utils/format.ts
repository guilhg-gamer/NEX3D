import { STORE_CONFIG } from '../data/storeConfig';

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function getPixPrice(value: number): number {
  return value * (1 - STORE_CONFIG.pixDiscountRate);
}

export function getInstallmentText(value: number): string {
  const count = Math.max(1, Math.min(STORE_CONFIG.maxInstallments, Math.floor(value / 5) || 1));
  if (count <= 1) return 'à vista no cartão ou débito';
  const installment = value / count;
  return `ou ${count}x de ${formatBRL(installment)} sem juros`;
}

export function formatCep(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function isSaoLuisCep(cepRaw: string): boolean {
  const digits = cepRaw.replace(/\D/g, '');
  if (digits.length !== 8) return false;
  const prefix3 = Number(digits.slice(0, 3));
  return prefix3 >= 650 && prefix3 <= 651;
}

export function estimateShippingByCep(cepRaw: string, subtotal: number, freeCoupon: boolean) {
  const digits = cepRaw.replace(/\D/g, '');
  if (digits.length !== 8) return [];
  if (!isSaoLuisCep(digits)) return [];

  const isFreeEligible = freeCoupon || subtotal >= STORE_CONFIG.freeShippingThreshold;

  return [
    {
      id: 'retirada-slz',
      label: 'Retirar em São Luís — MA',
      carrier: 'Combine o horário pelo WhatsApp após a impressão',
      eta: 'Pronto em 1 a 2 dias úteis',
      price: 0,
    },
    {
      id: 'motoboy-slz',
      label: isFreeEligible ? 'Entrega Local São Luís (Grátis)' : 'Entrega Local São Luís (Motoboy)',
      carrier: 'Entrega direta na Ilha com embalagem protegida',
      eta: 'No mesmo dia após finalizar a peça',
      price: isFreeEligible ? 0 : 12.9,
    },
  ];
}

export function buildWhatsAppUrl(message: string): string {
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encoded}`;
}

export const ORDER_EXPIRY_MS = 5 * 60 * 1000;

export function parseOrderUtcMs(raw?: string | null): number {
  if (!raw) return 0;
  const s = String(raw).trim();
  const iso = s.includes('T')
    ? s.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(s)
      ? s
      : `${s}Z`
    : `${s.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function getOrderExpiresAtMs(order: {
  expiresAt?: string | null;
  createdAt?: string | null;
}): number {
  if (order.expiresAt) {
    const parsed = parseOrderUtcMs(order.expiresAt);
    if (parsed > 0) return parsed;
  }
  const created = parseOrderUtcMs(order.createdAt);
  return created > 0 ? created + ORDER_EXPIRY_MS : 0;
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatOrderDate(raw?: string | null): string {
  const ms = parseOrderUtcMs(raw);
  if (!ms) return '';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPaymentMethodLabel(raw?: string | null): string {
  const key = String(raw || '').toLowerCase();
  if (key === 'pix' || key === 'bank_transfer') return 'Pix';
  if (key === 'credit_card') return 'Cartão de Crédito';
  if (key === 'debit_card') return 'Cartão de Débito';
  if (key === 'prepaid_card') return 'Cartão Pré-pago';
  if (key === 'ticket' || key === 'bolbradesco') return 'Boleto Bancário';
  if (key === 'account_money') return 'Saldo Mercado Pago';
  if (key.includes('mercadopago')) return 'Mercado Pago';
  if (key === 'infinitepay') return 'InfinitePay';
  return key ? key.toUpperCase() : 'Não informado';
}
