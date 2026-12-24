/** Endereços das páginas legais. Os textos ficam em legal.ts, baixado só quando alguém abre uma delas. */
export type LegalRoute = '/privacidade' | '/termos' | '/cookies' | '/trocas';

export const LEGAL_UPDATED_AT = '22/12/2026';

export const LEGAL_LABELS: Record<LegalRoute, string> = {
  '/privacidade': 'Política de Privacidade',
  '/termos': 'Termos de Uso',
  '/cookies': 'Política de Cookies',
  '/trocas': 'Trocas e Reembolso',
};

export const LEGAL_ROUTES = Object.keys(LEGAL_LABELS) as LegalRoute[];

export function isLegalRoute(path: string): path is LegalRoute {
  return path in LEGAL_LABELS;
}
