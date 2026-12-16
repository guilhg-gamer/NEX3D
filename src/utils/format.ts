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
  const count = STORE_CONFIG.maxInstallments;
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
