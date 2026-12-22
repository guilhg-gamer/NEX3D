// Cliente da API de suporte da loja (/api/support/*). Usa a sessão normal do cliente (cookie HttpOnly).

export type SupportStatus = 'aberto' | 'respondido' | 'resolvido';
export interface SupportCategory {
  id: string;
  label: string;
}
export interface SupportTicket {
  code: string;
  subject: string;
  category: string;
  categoryLabel: string;
  status: SupportStatus;
  statusLabel: string;
  orderCode: string;
  lastAuthor: 'cliente' | 'equipe' | 'sistema';
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  unread: boolean;
  lastMessage: string;
}
export interface SupportMessage {
  id: number;
  author: 'cliente' | 'equipe' | 'sistema';
  body: string;
  staffName: string;
  createdAt: string;
}

export class SupportApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function req<T>(method: string, url: string, payload?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-NEX3D-Support': '1' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new SupportApiError(res.status, data.error || 'Não foi possível completar a ação.');
  return data as T;
}

export const supportApi = {
  config: () => req<{ categories: SupportCategory[]; loggedIn: boolean }>('GET', '/api/support/config'),
  unread: () => req<{ unread: number }>('GET', '/api/support/unread'),
  list: () => req<{ tickets: SupportTicket[]; categories: SupportCategory[] }>('GET', '/api/support/tickets'),
  create: (p: { category: string; subject: string; orderCode?: string; message: string; legalAccepted: boolean; legalVersion: string }) =>
    req<{ ticket: SupportTicket }>('POST', '/api/support/tickets', p),
  get: (code: string) => req<{ ticket: SupportTicket; messages: SupportMessage[] }>('GET', `/api/support/tickets/${encodeURIComponent(code)}`),
  reply: (code: string, message: string) => req<{ ok: true }>('POST', `/api/support/tickets/${encodeURIComponent(code)}/messages`, { message }),
  resolve: (code: string) => req<{ ok: true }>('POST', `/api/support/tickets/${encodeURIComponent(code)}/resolve`, {}),
};
