// Cliente da API da Área do Colaborador (/api/staff/*). O cookie de sessão é HttpOnly; o front nunca vê o token.

export type Perm = 'pedidos' | 'clientes' | 'suporte' | 'financeiro' | 'equipe';
export type RoleId = 'dono' | 'gerente' | 'atendimento' | 'producao';
export type StageId = 'aguardando' | 'novo' | 'producao' | 'acabamento' | 'pronto' | 'entrega' | 'concluido' | 'cancelado';

export interface StaffUser {
  id: number;
  name: string;
  login: string;
  role: RoleId;
  roleLabel: string;
  perms: Perm[];
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}
export interface StageDef {
  id: StageId;
  label: string;
  cliente: string;
}
export type StageCounts = Record<StageId, number>;

export interface OrderSummary {
  id: number;
  code: string;
  stage: StageId;
  stageLabel: string;
  paymentStatus: 'pending' | 'paid' | 'canceled';
  paymentMethod: string;
  customerName: string;
  customerPhone: string;
  customerKey: string;
  neighborhood: string;
  city: string;
  total: number;
  itemsCount: number;
  itemsPreview: { name: string; quantity: number; image: string; colorHex: string }[];
  hasCustomQuote: boolean;
  createdAt: string;
  paidAt: string | null;
  stageUpdatedAt: string | null;
}
export interface OrderItem {
  name: string;
  sku: string;
  image: string;
  quantity: number;
  unitPrice: number;
  colorName: string;
  colorHex: string;
  sizeLabel: string;
  finishLabel: string;
  material: string;
  isCustomQuote: boolean;
  customSpecs: string;
}
export interface OrderDetail extends OrderSummary {
  customerEmail: string;
  cep: string;
  address: string;
  transactionNsu: string;
  receiptUrl: string;
  mpPaymentId: string;
  subtotal: number;
  discount: number;
  shipping: number;
  customerStatus: string;
  staffNotes: string;
  items: OrderItem[];
}
export interface OrderEvent {
  id: number;
  kind: 'etapa' | 'nota';
  from: StageId | '';
  to: StageId | '';
  note: string;
  staffName: string;
  createdAt: string;
}
export interface DaySeries {
  date: string;
  pedidos: number;
  entradas: number;
  saidas: number;
  saldo: number;
  acumulado: number;
}
export interface ProductRank {
  name: string;
  qty: number;
  total: number;
  image: string;
}
export interface Overview {
  counts: StageCounts;
  recent: OrderSummary[];
  late: OrderSummary[];
  finance?: {
    hoje: { entradas: number; saidas: number; pedidos: number };
    semana: { entradas: number; saidas: number; pedidos: number };
    mes: { entradas: number; saidas: number; pedidos: number };
    ultimos30: DaySeries[];
    ticketMedio: number;
    aReceberQtd: number;
    aReceberValor: number;
    topProducts: ProductRank[];
    monthlyGoal: number;
  };
}
export interface CashEntry {
  id: number;
  kind: 'entrada' | 'saida';
  category: string;
  description: string;
  amount: number;
  date: string;
  staffName: string;
  createdAt: string;
}
export interface FinanceReport {
  from: string;
  to: string;
  settings: { gatewayFeePercent: number; monthlyGoal: number };
  totals: {
    pedidosPagos: number;
    bruto: number;
    taxasEstimadas: number;
    liquidoPedidos: number;
    entradasManuais: number;
    saidas: number;
    saldo: number;
    ticketMedio: number;
    cancelados: number;
    valorCancelado: number;
    aReceberQtd: number;
    aReceberValor: number;
  };
  daily: DaySeries[];
  byPayment: { method: string; total: number; count: number }[];
  bySaidaCategory: { category: string; total: number }[];
  topProducts: ProductRank[];
  entries: CashEntry[];
  paidOrders: { code: string; customerName: string; total: number; method: string; paidAt: string; stage: StageId }[];
}
export interface Customer {
  key: string;
  name: string;
  phone: string;
  email: string;
  neighborhood: string;
  city: string;
  address: string;
  cep: string;
  registeredAt: string | null;
  hasAccount: boolean;
  pedidos: number;
  gasto: number;
  ticketMedio: number;
  pendentes: number;
  primeiro: string | null;
  ultimo: string | null;
  segment: 'Novo' | 'Recorrente' | 'VIP' | 'Inativo' | 'Sem compra';
  ordersCount?: number;
  orders?: { code: string; total: number; stage: StageId; stageLabel: string; createdAt: string; paymentStatus: string }[];
}
export interface AuditRow {
  id: number;
  staffName: string;
  action: string;
  detail: string;
  ip: string;
  createdAt: string;
}

export type TicketStatus = 'aberto' | 'respondido' | 'resolvido';
export interface SupportCounts {
  aberto: number;
  respondido: number;
  resolvido: number;
  naoLidos: number;
  meus?: number;
}
export interface SupportPulse {
  counts: SupportCounts;
  latestCustomerMessage: { id: number; code: string; subject: string; customerName: string } | null;
}
export interface StaffTicket {
  id: number;
  code: string;
  subject: string;
  category: string;
  categoryLabel: string;
  status: TicketStatus;
  statusLabel: string;
  orderCode: string;
  lastAuthor: 'cliente' | 'equipe' | 'sistema';
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  unread: boolean;
  lastMessage: string;
  userId: number;
  customerKey: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  priority: 'normal' | 'urgente';
  assignedStaffId: number | null;
  assignedStaffName: string;
  lastCustomerAt: string | null;
}
export interface StaffTicketMessage {
  id: number;
  author: 'cliente' | 'equipe' | 'sistema';
  body: string;
  staffName: string;
  internal: boolean;
  createdAt: string;
}
export interface StaffTicketDetail {
  ticket: StaffTicket;
  messages: StaffTicketMessage[];
  customer: {
    key: string;
    ticketsCount: number;
    orders: { code: string; total: number; paymentStatus: string; stage: string; customerStatus: string; createdAt: string }[];
  };
}

export class StaffApiError extends Error {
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
    headers: { 'Content-Type': 'application/json', 'X-NEX3D-Staff': '1' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new StaffApiError(res.status, data.error || 'Não foi possível completar a ação.');
  return data as T;
}
const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const staffApi = {
  state: () => req<{ setupRequired: boolean; setupEnabled: boolean }>('GET', '/api/staff/state'),
  setup: (p: { setupToken: string; name: string; login: string; password: string }) => req<{ staff: StaffUser }>('POST', '/api/staff/setup', p),
  login: (login: string, password: string) => req<{ staff: StaffUser }>('POST', '/api/staff/login', { login, password }),
  logout: () => req<{ ok: true }>('POST', '/api/staff/logout', {}),
  me: () => req<{ staff: StaffUser | null; stages: StageDef[] }>('GET', '/api/staff/me'),
  changePassword: (current: string, next: string) => req<{ ok: true }>('POST', '/api/staff/me/password', { current, next }),
  pulse: () => req<{ counts: StageCounts; latestNovo: OrderSummary | null; serverTime: string; support?: SupportPulse }>('GET', '/api/staff/pulse'),
  supportList: (status: string, q?: string) => req<{ tickets: StaffTicket[]; counts: SupportCounts }>('GET', `/api/staff/support${qs({ status, q })}`),
  supportGet: (code: string) => req<StaffTicketDetail>('GET', `/api/staff/support/${encodeURIComponent(code)}`),
  supportReply: (code: string, p: { message: string; internal?: boolean; status?: TicketStatus }) =>
    req<{ ok: true }>('POST', `/api/staff/support/${encodeURIComponent(code)}/reply`, p),
  supportUpdate: (code: string, p: { status?: TicketStatus; priority?: 'normal' | 'urgente'; assign?: 'me' | 'none'; markUnread?: boolean }) =>
    req<{ ok: true }>('PATCH', `/api/staff/support/${encodeURIComponent(code)}`, p),
  overview: () => req<Overview>('GET', '/api/staff/overview'),
  orders: (stage?: string, q?: string) => req<{ orders: OrderSummary[]; counts: StageCounts }>('GET', `/api/staff/orders${qs({ stage, q })}`),
  order: (code: string) =>
    req<{ order: OrderDetail; events: OrderEvent[]; customer: { key: string; pedidos: number; gasto: number; segment: string; primeiro: string | null } | null }>(
      'GET',
      `/api/staff/orders/${encodeURIComponent(code)}`
    ),
  moveOrder: (code: string, to: StageId, note = '') => req<{ ok: true; order: OrderDetail }>('POST', `/api/staff/orders/${encodeURIComponent(code)}/stage`, { to, note }),
  noteOrder: (code: string, note: string) => req<{ ok: true }>('POST', `/api/staff/orders/${encodeURIComponent(code)}/note`, { note }),
  finance: (from?: string, to?: string) => req<FinanceReport>('GET', `/api/staff/finance${qs({ from, to })}`),
  addEntry: (p: { kind: 'entrada' | 'saida'; category: string; description: string; amount: number; date: string }) => req<{ ok: true; id: number }>('POST', '/api/staff/finance/entries', p),
  deleteEntry: (id: number) => req<{ ok: true }>('DELETE', `/api/staff/finance/entries/${id}`),
  saveSettings: (p: { gatewayFeePercent?: number; monthlyGoal?: number }) => req<{ settings: FinanceReport['settings'] }>('PATCH', '/api/staff/settings', p),
  customers: (q?: string) => req<{ customers: Customer[]; segments: Record<string, number>; total: number }>('GET', `/api/staff/customers${qs({ q })}`),
  customer: (key: string) => req<{ customer: Customer; notes: { id: number; note: string; staffName: string; createdAt: string }[] }>('GET', `/api/staff/customers/${encodeURIComponent(key)}`),
  noteCustomer: (key: string, note: string) => req<{ ok: true }>('POST', `/api/staff/customers/${encodeURIComponent(key)}/notes`, { note }),
  team: () => req<{ team: StaffUser[] }>('GET', '/api/staff/team'),
  addMember: (p: { name: string; login: string; role: RoleId; password: string }) => req<{ ok: true }>('POST', '/api/staff/team', p),
  updateMember: (id: number, p: { role?: RoleId; active?: boolean; password?: string }) => req<{ ok: true }>('PATCH', `/api/staff/team/${id}`, p),
  audit: () => req<{ audit: AuditRow[] }>('GET', '/api/staff/audit'),
};
