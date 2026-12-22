import type { CartItem } from '../types';

export interface UserProfile {
  id: number;
  name: string;
  age: number | null;
  email: string;
  phone: string;
  neighborhood: string;
  cep: string;
  city: string;
  address: string;
  createdAt: string;
}

export interface OrderRecord {
  id: number;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  neighborhood?: string;
  cep: string;
  city: string;
  address: string;
  paymentMethod: string;
  paymentStatus?: 'pending' | 'paid' | 'canceled';
  checkoutUrl?: string;
  invoiceSlug?: string;
  transactionNsu?: string;
  receiptUrl?: string;
  paidAmount?: number;
  paidAt?: string | null;
  pixQrCode?: string;
  pixQrBase64?: string;
  mpPaymentId?: string;
  expiresAt?: string | null;
  remainingSeconds?: number;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  status: string;
  items: CartItem[];
  createdAt: string;
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Não foi possível completar a solicitação.');
  }
  return data as T;
}

export const api = {
  getMe() {
    return apiRequest<{ user: UserProfile | null; wishlist: string[] }>('/api/auth/me');
  },
  register(payload: {
    name: string;
    age: number;
    neighborhood: string;
    address: string;
    cep: string;
    phone: string;
    email: string;
    password: string;
    legalAccepted: boolean;
    /** data dos textos legais mostrados (LEGAL_UPDATED_AT) */
    legalVersion: string;
  }) {
    return apiRequest<{ user: UserProfile; wishlist: string[] }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string }) {
    return apiRequest<{ user: UserProfile; wishlist: string[] }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },
  updateProfile(
    payload: Partial<Pick<UserProfile, 'name' | 'age' | 'phone' | 'neighborhood' | 'cep' | 'address'>>
  ) {
    return apiRequest<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  syncWishlist(productIds: string[]) {
    return apiRequest<{ wishlist: string[] }>('/api/wishlist', {
      method: 'PUT',
      body: JSON.stringify({ productIds }),
    });
  },
  getOrders() {
    return apiRequest<{ orders: OrderRecord[] }>('/api/orders');
  },
  getOrderByCode(orderCode: string) {
    return apiRequest<{ order: OrderRecord }>(`/api/orders/${encodeURIComponent(orderCode)}`);
  },
  getPaymentConfig() {
    return apiRequest<{
      provider: 'mercadopago';
      configured: boolean;
      publicKey: string | null;
      supports: {
        pix: boolean;
        creditCard: boolean;
        debitCard: boolean;
        prepaidCard: boolean;
        ticket: boolean;
        wallet: boolean;
      };
    }>('/api/payments/config');
  },
  createMpPixPayment(payload: {
    resumeOrderCode?: string;
    cep?: string;
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    items: CartItem[];
  }) {
    return apiRequest<{
      ok: boolean;
      demo: boolean;
      orderCode: string;
      paymentId: string;
      qrCode: string;
      qrCodeBase64: string;
      ticketUrl: string;
      total: number;
      expiresAt?: string | null;
      remainingSeconds?: number;
    }>('/api/payments/mp/pix', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  createMpCardPayment(payload: {
    resumeOrderCode?: string;
    cardType: 'credit' | 'debit' | 'prepaid';
    token?: string;
    payment_method_id?: string;
    issuer_id?: string | number;
    installments?: number;
    payer?: { email?: string; identification?: { type: string; number: string } };
    cep?: string;
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    items: CartItem[];
  }) {
    return apiRequest<{
      ok: boolean;
      demo: boolean;
      paid: boolean;
      orderCode: string;
      paymentId: string;
      status: string;
    }>('/api/payments/mp/card', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  createMpTicketPayment(payload: {
    resumeOrderCode?: string;
    payment_method_id?: string;
    payer?: {
      email?: string;
      first_name?: string;
      last_name?: string;
      identification?: { type: string; number: string };
      address?: {
        zip_code?: string;
        street_name?: string;
        street_number?: string;
        neighborhood?: string;
        city?: string;
        federal_unit?: string;
      };
    };
    cep?: string;
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    items: CartItem[];
  }) {
    return apiRequest<{
      ok: boolean;
      demo: boolean;
      orderCode: string;
      paymentId: string;
      barcode: string;
      ticketUrl: string;
      expiresAt: string | null;
      total: number;
    }>('/api/payments/mp/ticket', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  createMpPreference(payload: {
    resumeOrderCode?: string;
    cep?: string;
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    items: CartItem[];
  }) {
    return apiRequest<{
      ok: boolean;
      demo: boolean;
      orderCode: string;
      preferenceId: string;
      initPoint: string;
      expiresAt?: string | null;
      remainingSeconds?: number;
    }>('/api/payments/mp/preference', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  checkMpPaymentStatus(orderCode: string) {
    return apiRequest<{
      paid: boolean;
      canceled?: boolean;
      expiresAt?: string | null;
      remainingSeconds?: number;
      order: OrderRecord;
    }>(`/api/payments/mp/status/${encodeURIComponent(orderCode)}`);
  },
  confirmDemoPixPayment(orderCode: string, captureMethod = 'pix') {
    return apiRequest<{ ok: boolean; paid: boolean; order: OrderRecord }>(
      '/api/payments/demo/confirm',
      {
        method: 'POST',
        body: JSON.stringify({ orderCode, captureMethod }),
      }
    );
  },
  createInfinitePayCheckout(payload: {
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    neighborhood?: string;
    cep?: string;
    address?: string;
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    items: CartItem[];
  }) {
    return apiRequest<{
      ok: boolean;
      orderCode: string;
      checkoutUrl: string;
      redirectUrl: string;
      webhookUrl: string | null;
    }>('/api/checkout/infinitepay', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  verifyInfinitePayPayment(payload: {
    order_nsu: string;
    payment_id?: string;
    transaction_nsu?: string;
    slug?: string;
    capture_method?: string;
    receipt_url?: string;
  }) {
    return apiRequest<{
      paid: boolean;
      canceled?: boolean;
      source: 'webhook' | 'payment_check' | 'pending' | 'canceled';
      order: OrderRecord;
    }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  createOrder(payload: {
    orderCode: string;
    customerName: string;
    customerPhone: string;
    customerEmail: string;
    cep: string;
    city: string;
    address: string;
    paymentMethod: string;
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
    items: CartItem[];
  }) {
    return apiRequest<{ ok: boolean; orderCode: string; status: string }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
