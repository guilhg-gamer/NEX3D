/**
 * Cloudflare Worker da loja NEX3D (São Luís — MA).
 * - Serve o frontend React/Vite via env.ASSETS (SPA fallback em wrangler.jsonc)
 * - Executa todas as rotas /api/* e /webhook-infinitepay usando Cloudflare D1 (env.DB)
 * - Sem dependências Node externas (100% Web APIs + Web Crypto PBKDF2)
 */

import { handleStaffApi } from './staff.js';
import { handleSupportApi, readLegalVersion } from './support.js';

const SESSION_COOKIE = 'nex3d_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 dias
const ORDER_EXPIRY_MS = 5 * 60 * 1000; // 5 minutos para pagar antes de cancelar automaticamente
const MP_API_BASE = 'https://api.mercadopago.com';
const INFINITEPAY_LINKS_URL = 'https://api.infinitepay.io/invoices/public/checkout/links';
const INFINITEPAY_CHECK_URL = 'https://api.infinitepay.io/invoices/public/checkout/payment_check';
// Inauguração (05/01/2027, 00h de São Luís, UTC−3): antes disso nenhuma compra é criada,
// mesmo que alguém chame a API direto. Mesma data de src/data/storeConfig.ts → launchAt.
const LAUNCH_AT = Date.parse('2027-01-05T00:00:00-03:00');
const PURCHASE_ROUTES = new Set([
  '/api/orders',
  '/api/payments/mp/pix',
  '/api/payments/mp/card',
  '/api/payments/mp/ticket',
  '/api/payments/mp/preference',
  '/api/payments/demo/confirm',
  '/api/checkout/infinitepay',
]);
const PBKDF2_ITERATIONS = 100000;
const textEncoder = new TextEncoder();

let schemaPromise = null;

function ensureSchema(db) {
  if (!schemaPromise) {
    schemaPromise = db
      .batch([
        db.prepare(`
          CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            age INTEGER,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            phone TEXT DEFAULT '',
            neighborhood TEXT DEFAULT '',
            cep TEXT DEFAULT '',
            city TEXT DEFAULT 'São Luís — MA',
            address TEXT DEFAULT '',
            password_hash TEXT NOT NULL,
            password_salt TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            expires_at INTEGER NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_code TEXT NOT NULL UNIQUE,
            user_id INTEGER,
            customer_name TEXT NOT NULL,
            customer_phone TEXT NOT NULL,
            customer_email TEXT DEFAULT '',
            neighborhood TEXT DEFAULT '',
            cep TEXT DEFAULT '',
            city TEXT DEFAULT '',
            address TEXT DEFAULT '',
            payment_method TEXT NOT NULL,
            payment_status TEXT NOT NULL DEFAULT 'pending',
            checkout_url TEXT DEFAULT '',
            invoice_slug TEXT DEFAULT '',
            transaction_nsu TEXT DEFAULT '',
            capture_method TEXT DEFAULT '',
            receipt_url TEXT DEFAULT '',
            paid_amount INTEGER DEFAULT 0,
            paid_at TEXT,
            mp_payment_id TEXT DEFAULT '',
            pix_qr_code TEXT DEFAULT '',
            pix_qr_base64 TEXT DEFAULT '',
            subtotal REAL NOT NULL,
            discount REAL NOT NULL DEFAULT 0,
            shipping REAL NOT NULL DEFAULT 0,
            total REAL NOT NULL,
            status TEXT NOT NULL DEFAULT 'Em fila de impressão',
            items_json TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS wishlist (
            user_id INTEGER NOT NULL,
            product_id TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (user_id, product_id),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          )
        `),
        // prova do aceite dos termos e da política (quando, onde e qual versão)
        db.prepare(`
          CREATE TABLE IF NOT EXISTS legal_acceptances (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            context TEXT NOT NULL,
            version TEXT NOT NULL,
            accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
          )
        `),
      ])
      .catch((err) => {
        schemaPromise = null;
        throw err;
      });
  }
  return schemaPromise;
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  const clean = String(hex || '');
  if (clean.length % 2 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex(byteLength) {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

function randomOrderCode(digits = 6) {
  const min = digits === 4 ? 1000 : 100000;
  const span = digits === 4 ? 9000 : 900000;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return `NX-${new Date().getUTCFullYear()}-${min + (buf[0] % span)}`;
}

async function hashPassword(password, salt = randomHex(16)) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: textEncoder.encode(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return { hash: `pbkdf2$${bytesToHex(new Uint8Array(derived))}`, salt };
}

async function verifyPassword(password, expectedHash, salt) {
  const expected = String(expectedHash || '');
  if (!expected.startsWith('pbkdf2$')) return false;
  const { hash } = await hashPassword(password, salt);
  const a = hexToBytes(hash.slice('pbkdf2$'.length));
  const b = hexToBytes(expected.slice('pbkdf2$'.length));
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    age: row.age ?? null,
    email: row.email,
    phone: row.phone || '',
    neighborhood: row.neighborhood || '',
    cep: row.cep || '',
    city: row.city || 'São Luís — MA',
    address: row.address || '',
    createdAt: row.created_at,
  };
}

function parseSqlUtcMs(raw) {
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

function getOrderTiming(createdAt) {
  const createdMs = parseSqlUtcMs(createdAt) || Date.now();
  const expiresMs = createdMs + ORDER_EXPIRY_MS;
  const remainingSeconds = Math.max(0, Math.ceil((expiresMs - Date.now()) / 1000));
  return {
    expiresMs,
    expiresAt: new Date(expiresMs).toISOString(),
    remainingSeconds,
  };
}

function formatOrderRow(r) {
  if (!r) return null;
  let items = [];
  try {
    items = JSON.parse(r.items_json || '[]');
  } catch {
    items = [];
  }
  const paymentStatus = r.payment_status || 'pending';
  const timing = paymentStatus === 'pending' ? getOrderTiming(r.created_at) : null;
  const normalizedStatus =
    paymentStatus === 'canceled'
      ? 'Cancelado'
      : paymentStatus === 'pending'
      ? 'Pagamento em andamento'
      : r.status || 'Pagamento confirmado · Em produção';

  return {
    id: r.id,
    orderCode: r.order_code,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    customerEmail: r.customer_email || '',
    neighborhood: r.neighborhood || '',
    cep: r.cep || '',
    city: r.city || 'São Luís — MA',
    address: r.address || '',
    paymentMethod: r.capture_method || r.payment_method,
    paymentStatus,
    checkoutUrl: r.checkout_url || '',
    invoiceSlug: r.invoice_slug || '',
    transactionNsu: r.transaction_nsu || '',
    receiptUrl: r.receipt_url || '',
    pixQrCode: r.pix_qr_code || '',
    pixQrBase64: r.pix_qr_base64 || '',
    mpPaymentId: r.mp_payment_id || '',
    paidAmount: r.paid_amount || 0,
    paidAt: r.paid_at || null,
    expiresAt: timing ? timing.expiresAt : null,
    remainingSeconds: timing ? timing.remainingSeconds : 0,
    subtotal: r.subtotal,
    discount: r.discount,
    shipping: r.shipping,
    total: r.total,
    status: normalizedStatus,
    items,
    createdAt: r.created_at,
  };
}

function formatBrazilPhoneE164(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) return `+${digits}`;
  if (digits.length === 12 && digits.startsWith('55')) return `+${digits}`;
  if (digits.length === 11 || digits.length === 10) return `+55${digits}`;
  return '+5598999999999';
}

function splitStreetAndNumber(rawAddress) {
  const text = String(rawAddress || '').trim();
  if (!text) return { street: 'Av. Colares Moreira', number: '100', complement: 'Combinar no WhatsApp' };
  const match = text.match(/^(.*?)[,\s-]+(?:n[º°o.]*\s*)?(\d+[A-Za-z]?)\b(.*)$/i);
  if (match && match[1].trim()) {
    return {
      street: match[1].trim(),
      number: match[2].trim(),
      complement: (match[3] || '').replace(/^[\s,-]+/, '').trim() || 'São Luís - MA',
    };
  }
  return { street: text, number: '1', complement: 'São Luís - MA' };
}

function formatCleanCep(rawCep) {
  const digits = String(rawCep || '').replace(/\D/g, '');
  return digits.length === 8 ? digits : '65075441';
}

function phoneOrEmpty(val) {
  return typeof val === 'string' ? val.trim() : '';
}

function resolveSiteOrigin(request, env, url) {
  const configured = String(env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const originHeader = String(request.headers.get('origin') || '').replace(/\/+$/, '');
  if (originHeader && /^https?:\/\//i.test(originHeader)) return originHeader;
  return url.origin;
}

function isHttpsRequest(request, url) {
  const proto = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || url.protocol === 'https:';
}

function buildSessionCookie(token, maxAgeSeconds, secure) {
  const sec = secure ? '; Secure' : '';
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${sec}`;
}

function parseCookies(request) {
  const raw = request.headers.get('cookie') || '';
  const map = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const rawVal = part.slice(idx + 1).trim();
      try {
        map[k] = decodeURIComponent(rawVal);
      } catch {
        map[k] = rawVal;
      }
    }
  }
  return map;
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > 1024 * 1024) {
    throw new Error('Payload muito grande.');
  }
  const text = await request.text();
  if (text.length > 1024 * 1024) {
    throw new Error('Payload muito grande.');
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('JSON inválido.');
  }
}

async function getAuthenticatedUser(db, request) {
  const cookies = parseCookies(request);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;

  const row = await db
    .prepare(
      `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .bind(token)
    .first();

  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return null;
  }
  return { user: sanitizeUser(row), token };
}

async function createSession(db, userId) {
  const token = randomHex(32);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await db
    .prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(token, userId, expiresAt)
    .run();
  return { token, expiresAt };
}

async function getWishlistForUser(db, userId) {
  const { results } = await db
    .prepare('SELECT product_id FROM wishlist WHERE user_id = ? ORDER BY created_at DESC')
    .bind(userId)
    .all();
  return (results || []).map((r) => r.product_id);
}

async function markOrderPaid(db, orderCode, details = {}) {
  const existing = await db
    .prepare('SELECT * FROM orders WHERE order_code = ?')
    .bind(orderCode)
    .first();
  if (!existing) return null;

  const txNsu = String(details.transactionNsu || '');
  const invSlug = String(details.invoiceSlug || '');
  const capMethod = String(details.captureMethod || '');
  const recUrl = String(details.receiptUrl || '');
  const paidAmt = Number(details.paidAmount || 0);

  await db
    .prepare(
      `UPDATE orders
       SET payment_status = 'paid',
           status = 'Pagamento confirmado · Em produção',
           transaction_nsu = CASE WHEN ? != '' THEN ? ELSE transaction_nsu END,
           invoice_slug = CASE WHEN ? != '' THEN ? ELSE invoice_slug END,
           capture_method = CASE WHEN ? != '' THEN ? ELSE capture_method END,
           receipt_url = CASE WHEN ? != '' THEN ? ELSE receipt_url END,
           paid_amount = CASE WHEN ? > 0 THEN ? ELSE paid_amount END,
           paid_at = COALESCE(paid_at, datetime('now'))
       WHERE order_code = ?`
    )
    .bind(
      txNsu,
      txNsu,
      invSlug,
      invSlug,
      capMethod,
      capMethod,
      recUrl,
      recUrl,
      paidAmt,
      paidAmt,
      orderCode
    )
    .run();

  const updated = await db
    .prepare('SELECT * FROM orders WHERE order_code = ?')
    .bind(orderCode)
    .first();
  return formatOrderRow(updated);
}

async function cancelMpPaymentBestEffort(mpAccessToken, mpPaymentId) {
  const id = String(mpPaymentId || '').trim();
  if (!mpAccessToken || !id || id.startsWith('DEMO-')) return;
  try {
    await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mpAccessToken}`,
      },
      body: JSON.stringify({ status: 'cancelled' }),
    });
  } catch {
    // best-effort
  }
}

async function expireStaleOrders(db, mpAccessToken) {
  const { results } = await db
    .prepare(
      `SELECT order_code, mp_payment_id, capture_method, total, created_at
       FROM orders
       WHERE payment_status = 'pending'
         AND datetime(created_at) <= datetime('now', '-5 minutes')
       LIMIT 25`
    )
    .all();

  for (const row of results || []) {
    const mpId = String(row.mp_payment_id || '').trim();
    if (mpAccessToken && mpId && !mpId.startsWith('DEMO-')) {
      try {
        const checkResp = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(mpId)}`, {
          headers: { Authorization: `Bearer ${mpAccessToken}` },
        });
        const mpData = await checkResp.json().catch(() => ({}));
        if (checkResp.ok && mpData.status === 'approved') {
          await markOrderPaid(db, row.order_code, {
            transactionNsu: String(mpData.id),
            captureMethod: mpData.payment_type_id || row.capture_method || 'pix',
            paidAmount: Math.round(Number(mpData.transaction_amount || row.total) * 100),
          });
          continue;
        }
        await cancelMpPaymentBestEffort(mpAccessToken, mpId);
      } catch {
        // segue para cancelar no banco
      }
    }

    await db
      .prepare(
        `UPDATE orders
         SET payment_status = 'canceled',
             status = 'Cancelado'
         WHERE order_code = ? AND payment_status = 'pending'`
      )
      .bind(row.order_code)
      .run();
  }
}

async function resolveResumableOrder(db, auth, resumeOrderCode) {
  const code = String(resumeOrderCode || '').trim();
  if (!code) return { existingRow: null, orderCode: randomOrderCode(6), errorResponse: null };

  const existing = await db
    .prepare('SELECT * FROM orders WHERE order_code = ?')
    .bind(code)
    .first();
  if (!existing) {
    return { errorResponse: jsonResponse({ error: 'Pedido não encontrado.' }, 404) };
  }
  if (existing.user_id !== null && existing.user_id !== auth.user.id) {
    return { errorResponse: jsonResponse({ error: 'Você não tem permissão para acessar este pedido.' }, 403) };
  }
  if (existing.payment_status === 'paid') {
    return { errorResponse: jsonResponse({ error: 'Este pedido já foi pago.' }, 409) };
  }
  const timing = getOrderTiming(existing.created_at);
  if (existing.payment_status === 'canceled' || timing.remainingSeconds <= 0) {
    if (existing.payment_status === 'pending') {
      await db
        .prepare("UPDATE orders SET payment_status = 'canceled', status = 'Cancelado' WHERE order_code = ?")
        .bind(code)
        .run();
    }
    return {
      errorResponse: jsonResponse(
        { error: 'Este pedido foi cancelado após 5 minutos sem pagamento. Faça um novo pedido.', canceled: true },
        410
      ),
    };
  }
  return { existingRow: existing, orderCode: code, timing, errorResponse: null };
}

async function upsertOrder(db, existingRow, f) {
  if (existingRow) {
    await db
      .prepare(
        `UPDATE orders
         SET payment_method = ?,
             payment_status = ?,
             capture_method = ?,
             mp_payment_id = ?,
             transaction_nsu = ?,
             pix_qr_code = ?,
             pix_qr_base64 = ?,
             receipt_url = ?,
             checkout_url = ?,
             paid_amount = ?,
             paid_at = ?,
             subtotal = ?,
             discount = ?,
             shipping = ?,
             total = ?,
             status = ?,
             items_json = ?
         WHERE order_code = ?`
      )
      .bind(
        f.paymentMethod,
        f.paymentStatus,
        f.captureMethod,
        f.mpPaymentId ?? '',
        f.transactionNsu ?? '',
        f.pixQrCode ?? '',
        f.pixQrBase64 ?? '',
        f.receiptUrl ?? '',
        f.checkoutUrl ?? '',
        f.paidAmount ?? 0,
        f.paidAt ?? null,
        f.subtotal,
        f.discount,
        f.shipping,
        f.total,
        f.status,
        f.itemsJson,
        f.orderCode
      )
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO orders
          (order_code, user_id, customer_name, customer_phone, customer_email, neighborhood, cep, city, address, payment_method, payment_status, capture_method, mp_payment_id, transaction_nsu, pix_qr_code, pix_qr_base64, receipt_url, checkout_url, paid_amount, paid_at, subtotal, discount, shipping, total, status, items_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'São Luís — MA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        f.orderCode,
        f.userId,
        f.customerName,
        f.customerPhone,
        f.customerEmail,
        f.neighborhood,
        f.cep,
        f.address,
        f.paymentMethod,
        f.paymentStatus,
        f.captureMethod,
        f.mpPaymentId ?? '',
        f.transactionNsu ?? '',
        f.pixQrCode ?? '',
        f.pixQrBase64 ?? '',
        f.receiptUrl ?? '',
        f.checkoutUrl ?? '',
        f.paidAmount ?? 0,
        f.paidAt ?? null,
        f.subtotal,
        f.discount,
        f.shipping,
        f.total,
        f.status,
        f.itemsJson
      )
      .run();
  }
  const saved = await db.prepare('SELECT * FROM orders WHERE order_code = ?').bind(f.orderCode).first();
  return formatOrderRow(saved);
}

async function checkInfinitePayStatus(handle, { orderNsu, transactionNsu, slug }) {
  const resp = await fetch(INFINITEPAY_CHECK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      handle,
      order_nsu: orderNsu,
      transaction_nsu: transactionNsu,
      slug,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, status: resp.status, data };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method || 'GET';

    const isApiRoute =
      pathname.startsWith('/api/') ||
      pathname === '/api' ||
      pathname === '/webhook-infinitepay';

    if (!isApiRoute) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return jsonResponse({ error: 'Rota não encontrada.' }, 404);
    }

    const db = env.DB;
    if (!db) {
      return jsonResponse(
        { error: 'Banco de dados D1 (binding DB) não está conectado ao Worker.' },
        503
      );
    }

    const mpPublicKey = String(env.MP_PUBLIC_KEY || '').trim();
    const mpAccessToken = String(env.MP_ACCESS_TOKEN || '').trim();
    const infinitePayHandle = String(env.INFINITEPAY_HANDLE || 'nex3d_store').trim();
    const customWebhookUrl = String(env.INFINITEPAY_WEBHOOK_URL || '').trim();
    const secureCookie = isHttpsRequest(request, url);
    const cookieMaxAge = Math.floor(SESSION_TTL_MS / 1000);

    try {
      await ensureSchema(db);

      // Área do colaborador (CRM) — login próprio, permissões por papel (worker/staff.js)
      if (pathname === '/api/staff' || pathname.startsWith('/api/staff/')) {
        const staffResponse = await handleStaffApi(request, db, env);
        if (staffResponse) return staffResponse;
      }

      // Suporte ao cliente (chamados) — só para cliente logado (worker/support.js)
      if (pathname === '/api/support' || pathname.startsWith('/api/support/')) {
        const auth = await getAuthenticatedUser(db, request);
        const supportResponse = await handleSupportApi(request, db, auth ? auth.user : null);
        if (supportResponse) return supportResponse;
      }

      // Antes da inauguração: nada de pedido nem pagamento novo
      if (method === 'POST' && PURCHASE_ROUTES.has(pathname) && Date.now() < LAUNCH_AT) {
        return jsonResponse(
          {
            error: 'As compras abrem no dia 05/01/2027, na inauguração da NEX3D.',
            code: 'store_not_open',
            opensAt: new Date(LAUNCH_AT).toISOString(),
          },
          403
        );
      }

      // Health check
      if (method === 'GET' && pathname === '/api/health') {
        await expireStaleOrders(db, mpAccessToken);
        const usersRow = await db.prepare('SELECT COUNT(*) AS c FROM users').first();
        const ordersRow = await db.prepare('SELECT COUNT(*) AS c FROM orders').first();
        return jsonResponse({
          ok: true,
          database: 'cloudflare-d1',
          mpConfigured: Boolean(mpPublicKey && mpAccessToken),
          usersCount: Number(usersRow?.c || 0),
          ordersCount: Number(ordersRow?.c || 0),
        });
      }

      // Configuração pública do Checkout Transparente (Mercado Pago)
      if (method === 'GET' && pathname === '/api/payments/config') {
        return jsonResponse({
          provider: 'mercadopago',
          configured: Boolean(mpPublicKey && mpAccessToken),
          publicKey: mpPublicKey || null,
          supports: {
            pix: true,
            creditCard: true,
            debitCard: true,
            prepaidCard: true,
            ticket: true,
            wallet: true,
          },
        });
      }

      // Checkout Transparente — PIX Direto (Mercado Pago v1/payments ou Modo Demo)
      if (method === 'POST' && pathname === '/api/payments/mp/pix') {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) {
          return jsonResponse({ error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' }, 401);
        }
        const body = await readJsonBody(request);
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
          return jsonResponse({ error: 'Sua sacola está vazia.' }, 400);
        }

        const resolved = await resolveResumableOrder(db, auth, body.resumeOrderCode);
        if (resolved.errorResponse) return resolved.errorResponse;
        const { existingRow, orderCode } = resolved;

        // Reutiliza o mesmo QR Code Pix se já existir e estiver dentro dos 5 minutos
        if (
          existingRow &&
          existingRow.capture_method === 'pix' &&
          existingRow.pix_qr_code &&
          ((mpAccessToken && !String(existingRow.mp_payment_id || '').startsWith('DEMO-')) ||
            (!mpAccessToken && String(existingRow.mp_payment_id || '').startsWith('DEMO-')))
        ) {
          const formatted = formatOrderRow(existingRow);
          return jsonResponse({
            ok: true,
            demo: !mpAccessToken,
            orderCode: formatted.orderCode,
            paymentId: formatted.mpPaymentId,
            qrCode: formatted.pixQrCode,
            qrCodeBase64: formatted.pixQrBase64,
            ticketUrl: formatted.receiptUrl,
            total: formatted.total,
            expiresAt: formatted.expiresAt,
            remainingSeconds: formatted.remainingSeconds,
          });
        }

        const subtotal = Number(body.subtotal || 0);
        const discount = Number(body.discount || 0);
        const shipping = Number(body.shipping || 0);
        const total = Number(Number(body.total || 0).toFixed(2));
        const customerName = String(body.customerName || auth.user.name || 'Cliente NEX3D').trim();
        const customerPhone = String(body.customerPhone || auth.user.phone || '').trim();
        const customerEmail = String(
          body.customerEmail || auth.user.email || 'pedido@nex3d.com.br'
        ).trim();
        const neighborhood = String(body.neighborhood || auth.user.neighborhood || '').trim();
        const cep = String(body.cep || auth.user.cep || '').trim();
        const address = String(body.address || auth.user.address || '').trim();

        if (mpAccessToken) {
          const siteOrigin = resolveSiteOrigin(request, env, url);
          const webhookUrl = siteOrigin.startsWith('https://')
            ? `${siteOrigin}/api/webhooks/mercadopago`
            : undefined;

          const nameParts = customerName.split(/\s+/);
          const firstName = nameParts[0] || 'Cliente';
          const lastName = nameParts.slice(1).join(' ') || 'NEX3D';

          const mpBody = {
            transaction_amount: total,
            description: `NEX3D Pedido #${orderCode} (${items.length} ${items.length === 1 ? 'item' : 'itens'})`,
            payment_method_id: 'pix',
            external_reference: orderCode,
            payer: {
              email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
                ? customerEmail
                : 'pedido@nex3d.com.br',
              first_name: firstName,
              last_name: lastName,
            },
            ...(webhookUrl ? { notification_url: webhookUrl } : {}),
          };

          const mpResp = await fetch(`${MP_API_BASE}/v1/payments`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${mpAccessToken}`,
              'X-Idempotency-Key': existingRow ? `${orderCode}-pix-${Date.now()}` : orderCode,
            },
            body: JSON.stringify(mpBody),
          });
          const mpData = await mpResp.json().catch(() => ({}));
          if (!mpResp.ok || !mpData.id) {
            console.error('[Mercado Pago Pix Error]', mpResp.status, mpData);
            const rawMsg = String(mpData.message || '');
            const isUnauthLive =
              mpResp.status === 401 ||
              rawMsg.toLowerCase().includes('unauthorized use of live credentials');
            const isNoPixKey =
              rawMsg.toLowerCase().includes('without key enabled for qr') ||
              rawMsg.toLowerCase().includes('pix');
            const friendlyMsg = isUnauthLive
              ? 'As credenciais do Mercado Pago configuradas são de uma Conta de Teste/não ativada para Pix. Ative as "Credenciais de produção" no painel do Mercado Pago e atualize as variáveis no Cloudflare.'
              : isNoPixKey
              ? 'Cadastre e ative uma chave Pix na sua conta do Mercado Pago para gerar QR Codes Pix.'
              : rawMsg || 'Erro ao gerar Pix no Mercado Pago. Verifique seu Access Token.';
            return jsonResponse({ error: friendlyMsg }, isUnauthLive ? 401 : 502);
          }

          const txData = mpData.point_of_interaction?.transaction_data || {};
          const qrCode = String(txData.qr_code || '');
          const qrBase64 = String(txData.qr_code_base64 || '');
          const ticketUrl = String(txData.ticket_url || '');

          if (existingRow?.mp_payment_id) {
            await cancelMpPaymentBestEffort(mpAccessToken, existingRow.mp_payment_id);
          }

          const saved = await upsertOrder(db, existingRow, {
            orderCode,
            userId: auth.user.id,
            customerName,
            customerPhone,
            customerEmail,
            neighborhood,
            cep,
            address,
            paymentMethod: 'mercadopago',
            paymentStatus: 'pending',
            captureMethod: 'pix',
            mpPaymentId: String(mpData.id),
            pixQrCode: qrCode,
            pixQrBase64: qrBase64,
            receiptUrl: ticketUrl,
            subtotal,
            discount,
            shipping,
            total,
            status: 'Pagamento em andamento',
            itemsJson: JSON.stringify(items),
          });

          return jsonResponse(
            {
              ok: true,
              demo: false,
              orderCode,
              paymentId: String(mpData.id),
              qrCode,
              qrCodeBase64: qrBase64,
              ticketUrl,
              total,
              expiresAt: saved.expiresAt,
              remainingSeconds: saved.remainingSeconds,
            },
            201
          );
        }

        // Modo Demonstração (enquanto MP_ACCESS_TOKEN ainda não foi configurado)
        const demoQrCode = `00020126580014br.gov.bcb.pix0136nex3d-demo-${orderCode}5204000053039865406${total.toFixed(
          2
        )}5802BR5915NEX3D SAO LUIS6008SAO LUIS62120508${orderCode}6304NEX3`;

        const savedDemo = await upsertOrder(db, existingRow, {
          orderCode,
          userId: auth.user.id,
          customerName,
          customerPhone,
          customerEmail,
          neighborhood,
          cep,
          address,
          paymentMethod: 'mercadopago_demo',
          paymentStatus: 'pending',
          captureMethod: 'pix',
          mpPaymentId: `DEMO-${orderCode}`,
          pixQrCode: demoQrCode,
          subtotal,
          discount,
          shipping,
          total,
          status: 'Pagamento em andamento',
          itemsJson: JSON.stringify(items),
        });

        return jsonResponse(
          {
            ok: true,
            demo: true,
            orderCode,
            paymentId: `DEMO-${orderCode}`,
            qrCode: demoQrCode,
            qrCodeBase64: '',
            ticketUrl: '',
            total,
            expiresAt: savedDemo.expiresAt,
            remainingSeconds: savedDemo.remainingSeconds,
          },
          201
        );
      }

      // Checkout Transparente — Cartão de Crédito ou Débito (Mercado Pago SDK v2 Token ou Demo)
      if (method === 'POST' && pathname === '/api/payments/mp/card') {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) {
          return jsonResponse({ error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' }, 401);
        }
        const body = await readJsonBody(request);
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
          return jsonResponse({ error: 'Sua sacola está vazia.' }, 400);
        }

        const resolved = await resolveResumableOrder(db, auth, body.resumeOrderCode);
        if (resolved.errorResponse) return resolved.errorResponse;
        const { existingRow, orderCode } = resolved;

        const cardType =
          body.cardType === 'debit'
            ? 'debit_card'
            : body.cardType === 'prepaid'
            ? 'prepaid_card'
            : 'credit_card';
        const subtotal = Number(body.subtotal || 0);
        const discount = Number(body.discount || 0);
        const shipping = Number(body.shipping || 0);
        const total = Number(Number(body.total || 0).toFixed(2));
        const customerName = String(body.customerName || auth.user.name || 'Cliente NEX3D').trim();
        const customerPhone = String(body.customerPhone || auth.user.phone || '').trim();
        const customerEmail = String(
          body.payer?.email || body.customerEmail || auth.user.email || 'pedido@nex3d.com.br'
        ).trim();
        const neighborhood = String(body.neighborhood || auth.user.neighborhood || '').trim();
        const cep = String(body.cep || auth.user.cep || '').trim();
        const address = String(body.address || auth.user.address || '').trim();

        if (mpAccessToken) {
          const token = String(body.token || '').trim();
          const paymentMethodId = String(body.payment_method_id || '').trim();
          const installments =
            cardType === 'debit_card' || cardType === 'prepaid_card'
              ? 1
              : Math.max(1, Number(body.installments || 1));

          if (!token || !paymentMethodId) {
            return jsonResponse(
              { error: 'Dados do cartão não foram tokenizados corretamente.' },
              400
            );
          }

          const siteOrigin = resolveSiteOrigin(request, env, url);
          const webhookUrl = siteOrigin.startsWith('https://')
            ? `${siteOrigin}/api/webhooks/mercadopago`
            : undefined;

          const mpPayload = {
            transaction_amount: total,
            token,
            description: `NEX3D Pedido #${orderCode}`,
            installments,
            payment_method_id: paymentMethodId,
            issuer_id: body.issuer_id ? Number(body.issuer_id) : undefined,
            external_reference: orderCode,
            payer: {
              email: customerEmail,
              identification: body.payer?.identification,
            },
            ...(webhookUrl ? { notification_url: webhookUrl } : {}),
          };

          const mpResp = await fetch(`${MP_API_BASE}/v1/payments`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${mpAccessToken}`,
              'X-Idempotency-Key': `${orderCode}-card-${Date.now()}`,
            },
            body: JSON.stringify(mpPayload),
          });
          const mpData = await mpResp.json().catch(() => ({}));

          if (!mpResp.ok || !mpData.id) {
            console.error('[Mercado Pago Card Error]', mpResp.status, mpData);
            const rawMsg = String(mpData.message || '');
            const isUnauthLive =
              mpResp.status === 401 ||
              rawMsg.toLowerCase().includes('unauthorized use of live credentials');
            return jsonResponse(
              {
                error: isUnauthLive
                  ? 'Credenciais do Mercado Pago ainda não ativadas para cobrança. Ative e configure as "Credenciais de produção" no painel do Cloudflare.'
                  : rawMsg ||
                    'Pagamento recusado pelo emissor. Verifique os dados do cartão ou tente via Pix.',
              },
              isUnauthLive ? 401 : 400
            );
          }

          const isApproved = mpData.status === 'approved';
          const isPending = mpData.status === 'in_process' || mpData.status === 'pending';

          if (!isApproved && !isPending) {
            return jsonResponse(
              {
                error: `Cartão não aprovado (${mpData.status_detail || mpData.status}). Tente outro cartão ou pague no Pix.`,
                status: mpData.status,
                statusDetail: mpData.status_detail,
              },
              402
            );
          }

          if (existingRow?.mp_payment_id && String(existingRow.mp_payment_id) !== String(mpData.id)) {
            await cancelMpPaymentBestEffort(mpAccessToken, existingRow.mp_payment_id);
          }

          await upsertOrder(db, existingRow, {
            orderCode,
            userId: auth.user.id,
            customerName,
            customerPhone,
            customerEmail,
            neighborhood,
            cep,
            address,
            paymentMethod: 'mercadopago',
            paymentStatus: isApproved ? 'paid' : 'pending',
            captureMethod: cardType,
            mpPaymentId: String(mpData.id),
            transactionNsu: String(mpData.id),
            paidAmount: isApproved ? Math.round(total * 100) : 0,
            paidAt: isApproved ? new Date().toISOString() : null,
            subtotal,
            discount,
            shipping,
            total,
            status: isApproved ? 'Pagamento confirmado · Em produção' : 'Pagamento em andamento',
            itemsJson: JSON.stringify(items),
          });

          return jsonResponse(
            {
              ok: true,
              demo: false,
              paid: isApproved,
              orderCode,
              paymentId: String(mpData.id),
              status: mpData.status,
            },
            201
          );
        }

        // Modo Demonstração (enquanto MP_ACCESS_TOKEN não está configurado)
        await upsertOrder(db, existingRow, {
          orderCode,
          userId: auth.user.id,
          customerName,
          customerPhone,
          customerEmail,
          neighborhood,
          cep,
          address,
          paymentMethod: 'mercadopago_demo',
          paymentStatus: 'paid',
          captureMethod: cardType,
          mpPaymentId: `DEMO-CARD-${orderCode}`,
          transactionNsu: `DEMO-CARD-${orderCode}`,
          paidAmount: Math.round(total * 100),
          paidAt: new Date().toISOString(),
          subtotal,
          discount,
          shipping,
          total,
          status: 'Pagamento confirmado · Em produção',
          itemsJson: JSON.stringify(items),
        });

        return jsonResponse(
          {
            ok: true,
            demo: true,
            paid: true,
            orderCode,
            paymentId: `DEMO-CARD-${orderCode}`,
            status: 'approved',
          },
          201
        );
      }

      // Checkout Transparente — Boleto Bancário (Mercado Pago ticket / bolbradesco)
      if (method === 'POST' && pathname === '/api/payments/mp/ticket') {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) {
          return jsonResponse({ error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' }, 401);
        }
        const body = await readJsonBody(request);
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
          return jsonResponse({ error: 'Sua sacola está vazia.' }, 400);
        }

        const resolved = await resolveResumableOrder(db, auth, body.resumeOrderCode);
        if (resolved.errorResponse) return resolved.errorResponse;
        const { existingRow, orderCode } = resolved;

        if (existingRow && existingRow.capture_method === 'ticket' && existingRow.pix_qr_code) {
          const formatted = formatOrderRow(existingRow);
          return jsonResponse({
            ok: true,
            demo: String(existingRow.mp_payment_id || '').startsWith('DEMO-'),
            orderCode: formatted.orderCode,
            paymentId: formatted.mpPaymentId,
            barcode: formatted.pixQrCode,
            ticketUrl: formatted.receiptUrl,
            expiresAt: formatted.expiresAt,
            total: formatted.total,
          });
        }

        const subtotal = Number(body.subtotal || 0);
        const discount = Number(body.discount || 0);
        const shipping = Number(body.shipping || 0);
        const total = Number(Number(body.total || 0).toFixed(2));
        const payerIn = body.payer || {};
        const fallbackName = String(body.customerName || auth.user.name || 'Cliente NEX3D').trim();
        const nameParts = fallbackName.split(/\s+/);
        const firstName = String(payerIn.first_name || nameParts[0] || 'Cliente').trim();
        const lastName = String(payerIn.last_name || nameParts.slice(1).join(' ') || 'NEX3D').trim();
        const customerName = `${firstName} ${lastName}`.trim();
        const customerPhone = String(body.customerPhone || auth.user.phone || '').trim();
        const customerEmail = String(
          payerIn.email || body.customerEmail || auth.user.email || 'pedido@nex3d.com.br'
        ).trim();
        const neighborhood = String(
          payerIn.address?.neighborhood || body.neighborhood || auth.user.neighborhood || 'Renascença'
        ).trim();
        const cep = String(payerIn.address?.zip_code || body.cep || auth.user.cep || '').trim();
        const address = String(body.address || auth.user.address || '').trim();
        const parsedAddr = splitStreetAndNumber(address);

        if (mpAccessToken) {
          const siteOrigin = resolveSiteOrigin(request, env, url);
          const webhookUrl = siteOrigin.startsWith('https://')
            ? `${siteOrigin}/api/webhooks/mercadopago`
            : undefined;

          const mpPayload = {
            transaction_amount: total,
            description: `NEX3D Pedido #${orderCode} (${items.length} ${items.length === 1 ? 'item' : 'itens'})`,
            payment_method_id: String(body.payment_method_id || 'bolbradesco'),
            external_reference: orderCode,
            payer: {
              email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
                ? customerEmail
                : 'pedido@nex3d.com.br',
              first_name: firstName,
              last_name: lastName,
              identification: payerIn.identification,
              address: {
                zip_code: formatCleanCep(cep),
                street_name: String(payerIn.address?.street_name || parsedAddr.street || 'Av. Colares Moreira').trim(),
                street_number: String(payerIn.address?.street_number || parsedAddr.number || '100').trim(),
                neighborhood: neighborhood || 'Renascença',
                city: String(payerIn.address?.city || 'São Luís').trim(),
                federal_unit: String(payerIn.address?.federal_unit || 'MA').trim(),
              },
            },
            ...(webhookUrl ? { notification_url: webhookUrl } : {}),
          };

          const mpResp = await fetch(`${MP_API_BASE}/v1/payments`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${mpAccessToken}`,
              'X-Idempotency-Key': `${orderCode}-ticket-${Date.now()}`,
            },
            body: JSON.stringify(mpPayload),
          });
          const mpData = await mpResp.json().catch(() => ({}));
          if (!mpResp.ok || !mpData.id) {
            console.error('[Mercado Pago Ticket Error]', mpResp.status, mpData);
            return jsonResponse(
              {
                error:
                  mpData.message ||
                  'Não foi possível gerar o boleto. Confira CPF, nome completo e endereço.',
              },
              400
            );
          }

          const barcode = String(
            mpData.barcode?.content || mpData.transaction_details?.digitable_line || ''
          );
          const ticketUrl = String(mpData.transaction_details?.external_resource_url || '');
          const expiresAt = mpData.date_of_expiration ? String(mpData.date_of_expiration) : null;

          if (existingRow?.mp_payment_id) {
            await cancelMpPaymentBestEffort(mpAccessToken, existingRow.mp_payment_id);
          }

          const saved = await upsertOrder(db, existingRow, {
            orderCode,
            userId: auth.user.id,
            customerName,
            customerPhone,
            customerEmail,
            neighborhood,
            cep,
            address,
            paymentMethod: 'mercadopago',
            paymentStatus: 'pending',
            captureMethod: 'ticket',
            mpPaymentId: String(mpData.id),
            pixQrCode: barcode,
            receiptUrl: ticketUrl,
            subtotal,
            discount,
            shipping,
            total,
            status: 'Pagamento em andamento',
            itemsJson: JSON.stringify(items),
          });

          return jsonResponse(
            {
              ok: true,
              demo: false,
              orderCode,
              paymentId: String(mpData.id),
              barcode,
              ticketUrl,
              expiresAt: saved.expiresAt || expiresAt,
              total,
            },
            201
          );
        }

        // Modo Demonstração
        const demoBarcode = `23793.38128 60083.013528 56000.063307 1 0000${String(
          Math.round(total * 100)
        ).padStart(10, '0')}`;
        const savedDemo = await upsertOrder(db, existingRow, {
          orderCode,
          userId: auth.user.id,
          customerName,
          customerPhone,
          customerEmail,
          neighborhood,
          cep,
          address,
          paymentMethod: 'mercadopago_demo',
          paymentStatus: 'pending',
          captureMethod: 'ticket',
          mpPaymentId: `DEMO-TKT-${orderCode}`,
          pixQrCode: demoBarcode,
          subtotal,
          discount,
          shipping,
          total,
          status: 'Pagamento em andamento',
          itemsJson: JSON.stringify(items),
        });

        return jsonResponse(
          {
            ok: true,
            demo: true,
            orderCode,
            paymentId: `DEMO-TKT-${orderCode}`,
            barcode: demoBarcode,
            ticketUrl: '',
            expiresAt: savedDemo.expiresAt,
            total,
          },
          201
        );
      }

      // Preferência Mercado Pago (Carteira/Saldo, Débito Visa/Master/Elo, Cartões salvos e Linha de Crédito)
      if (method === 'POST' && pathname === '/api/payments/mp/preference') {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) {
          return jsonResponse({ error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' }, 401);
        }
        const body = await readJsonBody(request);
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
          return jsonResponse({ error: 'Sua sacola está vazia.' }, 400);
        }

        const resolved = await resolveResumableOrder(db, auth, body.resumeOrderCode);
        if (resolved.errorResponse) return resolved.errorResponse;
        const { existingRow, orderCode } = resolved;

        const subtotal = Number(body.subtotal || 0);
        const discount = Number(body.discount || 0);
        const shipping = Number(body.shipping || 0);
        const total = Number(Number(body.total || 0).toFixed(2));
        const customerName = String(body.customerName || auth.user.name || 'Cliente NEX3D').trim();
        const customerPhone = String(body.customerPhone || auth.user.phone || '').trim();
        const customerEmail = String(
          body.customerEmail || auth.user.email || 'pedido@nex3d.com.br'
        ).trim();
        const neighborhood = String(body.neighborhood || auth.user.neighborhood || '').trim();
        const cep = String(body.cep || auth.user.cep || '').trim();
        const address = String(body.address || auth.user.address || '').trim();

        if (!mpAccessToken) {
          const savedDemo = await upsertOrder(db, existingRow, {
            orderCode,
            userId: auth.user.id,
            customerName,
            customerPhone,
            customerEmail,
            neighborhood,
            cep,
            address,
            paymentMethod: 'mercadopago_demo',
            paymentStatus: 'pending',
            captureMethod: 'mercadopago',
            mpPaymentId: `DEMO-PREF-${orderCode}`,
            subtotal,
            discount,
            shipping,
            total,
            status: 'Pagamento em andamento',
            itemsJson: JSON.stringify(items),
          });
          return jsonResponse(
            {
              ok: true,
              demo: true,
              orderCode,
              preferenceId: `DEMO-PREF-${orderCode}`,
              initPoint: '',
              expiresAt: savedDemo.expiresAt,
              remainingSeconds: savedDemo.remainingSeconds,
            },
            201
          );
        }

        const siteOrigin = resolveSiteOrigin(request, env, url);
        const isHttps = siteOrigin.startsWith('https://');
        const discountRatio =
          subtotal > 0 ? Math.max(0, Math.min(1, (subtotal - discount) / subtotal)) : 1;

        const mpItems = items.map((item, idx) => ({
          id: String(item.productId || item.sku || `item-${idx + 1}`),
          title: `${item.name}${item.colorName ? ` (${item.colorName})` : ''}`.slice(0, 120),
          quantity: Math.max(1, Math.round(Number(item.quantity || 1))),
          unit_price: Number(Math.max(1, Number(item.unitPrice || 0) * discountRatio).toFixed(2)),
          currency_id: 'BRL',
        }));

        if (shipping > 0) {
          mpItems.push({
            id: 'shipping-slz',
            title: 'Entrega Local São Luís — MA',
            quantity: 1,
            unit_price: Number(shipping.toFixed(2)),
            currency_id: 'BRL',
          });
        }

        const returnUrl = `${siteOrigin}/pagamento-concluido?order_nsu=${encodeURIComponent(orderCode)}`;
        const prefBody = {
          items: mpItems,
          external_reference: orderCode,
          payer: {
            email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
              ? customerEmail
              : 'pedido@nex3d.com.br',
            name: customerName,
          },
          payment_methods: {
            installments: 6,
            excluded_payment_types: [],
          },
          back_urls: {
            success: returnUrl,
            pending: returnUrl,
            failure: `${siteOrigin}/pagamento`,
          },
          ...(isHttps
            ? {
                auto_return: 'approved',
                notification_url: `${siteOrigin}/api/webhooks/mercadopago`,
              }
            : {}),
        };

        const mpResp = await fetch(`${MP_API_BASE}/checkout/preferences`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${mpAccessToken}`,
          },
          body: JSON.stringify(prefBody),
        });
        const mpData = await mpResp.json().catch(() => ({}));
        if (!mpResp.ok || !mpData.id) {
          console.error('[Mercado Pago Preference Error]', mpResp.status, mpData);
          return jsonResponse(
            { error: mpData.message || 'Não foi possível preparar o pagamento via Mercado Pago.' },
            502
          );
        }

        const initPoint = String(mpData.init_point || '');
        if (existingRow?.mp_payment_id) {
          await cancelMpPaymentBestEffort(mpAccessToken, existingRow.mp_payment_id);
        }
        const saved = await upsertOrder(db, existingRow, {
          orderCode,
          userId: auth.user.id,
          customerName,
          customerPhone,
          customerEmail,
          neighborhood,
          cep,
          address,
          paymentMethod: 'mercadopago',
          paymentStatus: 'pending',
          captureMethod: 'mercadopago',
          checkoutUrl: initPoint,
          subtotal,
          discount,
          shipping,
          total,
          status: 'Pagamento em andamento',
          itemsJson: JSON.stringify(items),
        });

        return jsonResponse(
          {
            ok: true,
            demo: false,
            orderCode,
            preferenceId: String(mpData.id),
            initPoint,
            expiresAt: saved.expiresAt,
            remainingSeconds: saved.remainingSeconds,
          },
          201
        );
      }

      // Confirmar pagamento em Modo Demonstração
      if (method === 'POST' && pathname === '/api/payments/demo/confirm') {
        if (mpAccessToken) {
          return jsonResponse({ error: 'Modo demonstração desativado em produção.' }, 403);
        }
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) {
          return jsonResponse({ error: 'Faça login para confirmar o pedido.' }, 401);
        }
        const body = await readJsonBody(request);
        const orderCode = String(body.orderCode || '').trim();
        const existing = await db.prepare('SELECT * FROM orders WHERE order_code = ?').bind(orderCode).first();
        if (!existing) return jsonResponse({ error: 'Pedido não encontrado.' }, 404);
        if (existing.user_id !== null && existing.user_id !== auth.user.id) {
          return jsonResponse({ error: 'Sem permissão para alterar este pedido.' }, 403);
        }
        if (existing.payment_status === 'canceled') {
          return jsonResponse(
            { error: 'Este pedido foi cancelado após 5 minutos sem pagamento.', canceled: true },
            410
          );
        }
        const captureMethod = String(body.captureMethod || 'pix').trim();
        const updated = await markOrderPaid(db, orderCode, {
          transactionNsu: `DEMO-${orderCode}`,
          captureMethod,
        });
        return jsonResponse({ ok: true, paid: true, order: updated });
      }

      // Polling de status do Pix / Cartão Mercado Pago
      if (method === 'GET' && pathname.startsWith('/api/payments/mp/status/')) {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) return jsonResponse({ error: 'Faça login para consultar este pedido.' }, 401);

        const orderCode = decodeURIComponent(
          pathname.slice('/api/payments/mp/status/'.length)
        ).trim();
        const row = await db
          .prepare('SELECT * FROM orders WHERE order_code = ?')
          .bind(orderCode)
          .first();
        if (!row) return jsonResponse({ error: 'Pedido não encontrado.' }, 404);
        if (row.user_id !== null && row.user_id !== auth.user.id) {
          return jsonResponse({ error: 'Sem permissão para consultar este pedido.' }, 403);
        }

        if (row.payment_status === 'paid') {
          return jsonResponse({ paid: true, canceled: false, order: formatOrderRow(row) });
        }
        if (row.payment_status === 'canceled') {
          return jsonResponse({
            paid: false,
            canceled: true,
            expiresAt: null,
            remainingSeconds: 0,
            order: formatOrderRow(row),
          });
        }

        if (
          mpAccessToken &&
          row.mp_payment_id &&
          !String(row.mp_payment_id).startsWith('DEMO-')
        ) {
          try {
            const mpResp = await fetch(
              `${MP_API_BASE}/v1/payments/${encodeURIComponent(row.mp_payment_id)}`,
              { headers: { Authorization: `Bearer ${mpAccessToken}` } }
            );
            const mpData = await mpResp.json().catch(() => ({}));
            if (mpResp.ok && mpData.status === 'approved') {
              const paidOrder = await markOrderPaid(db, orderCode, {
                transactionNsu: String(mpData.id),
                captureMethod: mpData.payment_type_id || row.capture_method || 'pix',
                paidAmount: Math.round(Number(mpData.transaction_amount || row.total) * 100),
              });
              return jsonResponse({ paid: true, canceled: false, order: paidOrder });
            }
          } catch (err) {
            console.warn('[MP Status Poll Error]', err?.message);
          }
        }

        const formatted = formatOrderRow(row);
        return jsonResponse({
          paid: false,
          canceled: false,
          expiresAt: formatted.expiresAt,
          remainingSeconds: formatted.remainingSeconds,
          order: formatted,
        });
      }

      // Webhook oficial do Mercado Pago
      if (method === 'POST' && pathname === '/api/webhooks/mercadopago') {
        const body = await readJsonBody(request);
        const paymentId = String(body?.data?.id || url.searchParams.get('data.id') || '').trim();
        if (paymentId && mpAccessToken) {
          try {
            const mpResp = await fetch(
              `${MP_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`,
              { headers: { Authorization: `Bearer ${mpAccessToken}` } }
            );
            const mpData = await mpResp.json().catch(() => ({}));
            if (mpResp.ok && mpData.status === 'approved' && mpData.external_reference) {
              await markOrderPaid(db, String(mpData.external_reference), {
                transactionNsu: String(mpData.id),
                captureMethod: mpData.payment_type_id || 'pix',
                paidAmount: Math.round(Number(mpData.transaction_amount || 0) * 100),
              });
            }
          } catch (err) {
            console.error('[MP Webhook Error]', err);
          }
        }
        return jsonResponse({ received: true });
      }

      // Sessão atual
      if (method === 'GET' && pathname === '/api/auth/me') {
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) return jsonResponse({ user: null, wishlist: [] });
        return jsonResponse({
          user: auth.user,
          wishlist: await getWishlistForUser(db, auth.user.id),
        });
      }

      // Cadastro de nova conta (São Luís — MA)
      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(request);
        const name = String(body.name || '').trim();
        const rawAge = Number(body.age);
        const age = Number.isFinite(rawAge) ? Math.round(rawAge) : NaN;
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim();
        const neighborhood = String(body.neighborhood || '').trim();
        const address = String(body.address || '').trim();
        const cep = String(body.cep || '').trim();
        const city = 'São Luís — MA';
        const password = String(body.password || '');

        if (name.length < 2) {
          return jsonResponse({ error: 'Digite seu nome completo.' }, 400);
        }
        if (!Number.isFinite(age) || age < 12 || age > 120) {
          return jsonResponse({ error: 'Informe uma idade válida (entre 12 e 120 anos).' }, 400);
        }
        if (neighborhood.length < 2) {
          return jsonResponse(
            { error: 'Informe o bairro onde você mora em São Luís — MA.' },
            400
          );
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return jsonResponse({ error: 'Informe um e-mail válido.' }, 400);
        }
        if (password.length < 6) {
          return jsonResponse({ error: 'A senha precisa ter pelo menos 6 caracteres.' }, 400);
        }
        const legalVersion = readLegalVersion(body);
        if (!legalVersion) {
          return jsonResponse({ error: 'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade. Se a caixa não aparecer, recarregue a página.' }, 400);
        }

        const existing = await db
          .prepare('SELECT id FROM users WHERE email = ?')
          .bind(email)
          .first();
        if (existing) {
          return jsonResponse(
            { error: 'Este e-mail já possui conta na NEX3D. Faça login!' },
            409
          );
        }

        const { hash, salt } = await hashPassword(password);
        // conta e registro do aceite entram juntos: ou os dois, ou nenhum
        const [result] = await db.batch([
          db
            .prepare(
              'INSERT INTO users (name, age, email, phone, neighborhood, cep, city, address, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )
            .bind(name, age, email, phone, neighborhood, cep, city, address, hash, salt),
          db
            .prepare(
              "INSERT INTO legal_acceptances (user_id, context, version) SELECT id, 'cadastro', ? FROM users WHERE email = ?"
            )
            .bind(legalVersion, email),
        ]);

        const userId = Number(result.meta?.last_row_id);
        const userRow = await db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
        const { token } = await createSession(db, userId);

        return jsonResponse(
          { user: sanitizeUser(userRow), wishlist: [] },
          201,
          { 'Set-Cookie': buildSessionCookie(token, cookieMaxAge, secureCookie) }
        );
      }

      // Login
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(request);
        const email = String(body.email || '').trim().toLowerCase();
        const password = String(body.password || '');

        if (!email || !password) {
          return jsonResponse({ error: 'Preencha e-mail e senha.' }, 400);
        }

        const userRow = await db
          .prepare('SELECT * FROM users WHERE email = ?')
          .bind(email)
          .first();
        if (
          !userRow ||
          !(await verifyPassword(password, userRow.password_hash, userRow.password_salt))
        ) {
          return jsonResponse({ error: 'E-mail ou senha incorretos.' }, 401);
        }

        const { token } = await createSession(db, userRow.id);
        return jsonResponse(
          {
            user: sanitizeUser(userRow),
            wishlist: await getWishlistForUser(db, userRow.id),
          },
          200,
          { 'Set-Cookie': buildSessionCookie(token, cookieMaxAge, secureCookie) }
        );
      }

      // Logout
      if (method === 'POST' && pathname === '/api/auth/logout') {
        const auth = await getAuthenticatedUser(db, request);
        if (auth) {
          await db.prepare('DELETE FROM sessions WHERE token = ?').bind(auth.token).run();
        }
        return jsonResponse(
          { ok: true },
          200,
          { 'Set-Cookie': buildSessionCookie('', 0, secureCookie) }
        );
      }

      // Atualizar perfil / endereço salvo
      if (method === 'PATCH' && pathname === '/api/auth/profile') {
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) return jsonResponse({ error: 'Faça login para salvar seus dados.' }, 401);

        const body = await readJsonBody(request);
        const name = String(body.name || auth.user.name).trim();
        const rawAge =
          body.age !== undefined && body.age !== '' && body.age !== null
            ? Number(body.age)
            : auth.user.age;
        const age = rawAge !== null && Number.isFinite(rawAge) ? Math.round(rawAge) : null;
        const phone = String(body.phone ?? auth.user.phone).trim();
        const neighborhood = String(body.neighborhood ?? auth.user.neighborhood).trim();
        const cep = String(body.cep ?? auth.user.cep).trim();
        const city = 'São Luís — MA';
        const address = String(body.address ?? auth.user.address).trim();

        if (name.length < 2) {
          return jsonResponse({ error: 'O nome precisa ter pelo menos 2 caracteres.' }, 400);
        }
        if (age !== null && (age < 12 || age > 120)) {
          return jsonResponse({ error: 'Informe uma idade válida (entre 12 e 120 anos).' }, 400);
        }

        await db
          .prepare(
            'UPDATE users SET name = ?, age = ?, phone = ?, neighborhood = ?, cep = ?, city = ?, address = ? WHERE id = ?'
          )
          .bind(name, age, phone, neighborhood, cep, city, address, auth.user.id)
          .run();

        const updated = await db
          .prepare('SELECT * FROM users WHERE id = ?')
          .bind(auth.user.id)
          .first();
        return jsonResponse({ user: sanitizeUser(updated) });
      }

      // Sincronizar favoritos no banco
      if (method === 'PUT' && pathname === '/api/wishlist') {
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) return jsonResponse({ error: 'Não autenticado.' }, 401);

        const body = await readJsonBody(request);
        const productIds = Array.isArray(body.productIds)
          ? Array.from(new Set(body.productIds.map((id) => String(id)))).slice(0, 60)
          : [];

        const stmts = [db.prepare('DELETE FROM wishlist WHERE user_id = ?').bind(auth.user.id)];
        for (const pid of productIds) {
          stmts.push(
            db
              .prepare('INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)')
              .bind(auth.user.id, pid)
          );
        }
        await db.batch(stmts);

        return jsonResponse({ wishlist: await getWishlistForUser(db, auth.user.id) });
      }

      // Listar pedidos do usuário logado
      if (method === 'GET' && pathname === '/api/orders') {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) return jsonResponse({ error: 'Faça login para ver seus pedidos.' }, 401);

        const { results } = await db
          .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50')
          .bind(auth.user.id)
          .all();

        return jsonResponse({ orders: (results || []).map(formatOrderRow) });
      }

      // Consultar pedido por código (somente dono logado)
      if (method === 'GET' && pathname.startsWith('/api/orders/')) {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) return jsonResponse({ error: 'Faça login para visualizar este pedido.' }, 401);

        const orderCode = decodeURIComponent(pathname.slice('/api/orders/'.length)).trim();
        const row = await db
          .prepare('SELECT * FROM orders WHERE order_code = ?')
          .bind(orderCode)
          .first();
        if (!row) return jsonResponse({ error: 'Pedido não encontrado.' }, 404);
        if (row.user_id !== null && row.user_id !== auth.user.id) {
          return jsonResponse({ error: 'Sem permissão para visualizar este pedido.' }, 403);
        }
        return jsonResponse({ order: formatOrderRow(row) });
      }

      // Backup: Checkout Integrado InfinitePay
      if (method === 'POST' && pathname === '/api/checkout/infinitepay') {
        await expireStaleOrders(db, mpAccessToken);
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) {
          return jsonResponse({ error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' }, 401);
        }
        const body = await readJsonBody(request);

        const customerName = String(body.customerName || auth?.user.name || 'Cliente NEX3D').trim();
        const customerPhone = String(body.customerPhone || auth?.user.phone || '').trim();
        const customerEmail = String(body.customerEmail || auth?.user.email || '').trim();
        const neighborhood = String(body.neighborhood || auth?.user.neighborhood || '').trim();
        const cep = String(body.cep || auth?.user.cep || '').trim();
        const city = 'São Luís — MA';
        const address = String(body.address || auth?.user.address || '').trim();
        const subtotal = Number(body.subtotal || 0);
        const discount = Number(body.discount || 0);
        const shipping = Number(body.shipping || 0);
        const total = Number(body.total || 0);
        const items = Array.isArray(body.items) ? body.items : [];

        if (items.length === 0) {
          return jsonResponse({ error: 'Sua sacola está vazia.' }, 400);
        }

        const orderCode = randomOrderCode(6);
        const discountRatio =
          subtotal > 0 ? Math.max(0, Math.min(1, (subtotal - discount) / subtotal)) : 1;
        const infiniteItems = items.map((item) => {
          const qty = Math.max(1, Math.round(Number(item.quantity || 1)));
          const adjustedUnit = Math.max(1, Number(item.unitPrice || 0) * discountRatio);
          return {
            quantity: qty,
            price: Math.max(100, Math.round(adjustedUnit * 100)),
            description: `${item.name} (${item.colorName}${item.sizeLabel ? ` · ${item.sizeLabel}` : ''})`.slice(
              0,
              120
            ),
          };
        });

        if (shipping > 0) {
          infiniteItems.push({
            quantity: 1,
            price: Math.max(100, Math.round(shipping * 100)),
            description: 'Entrega Local São Luís — MA (Motoboy)',
          });
        }

        const siteOrigin = resolveSiteOrigin(request, env, url);
        const redirectUrl = `${siteOrigin}/pagamento-concluido?order_nsu=${encodeURIComponent(orderCode)}`;
        const webhookUrl =
          customWebhookUrl ||
          (siteOrigin.startsWith('https://') ? `${siteOrigin}/webhook-infinitepay` : '');

        const parsedAddr = splitStreetAndNumber(address);
        const ipPayload = {
          handle: infinitePayHandle,
          order_nsu: orderCode,
          redirect_url: redirectUrl,
          items: infiniteItems,
          customer: {
            name: customerName || 'Cliente NEX3D',
            email:
              customerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
                ? customerEmail
                : 'pedido@nex3d.com.br',
            phone_number: formatBrazilPhoneE164(customerPhone),
          },
          address: {
            cep: formatCleanCep(cep),
            street: parsedAddr.street,
            number: parsedAddr.number,
            neighborhood: neighborhood || 'Renascença',
            city: 'São Luís',
            state: 'MA',
            complement: parsedAddr.complement,
          },
          ...(webhookUrl ? { webhook_url: webhookUrl } : {}),
        };

        const ipResp = await fetch(INFINITEPAY_LINKS_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ipPayload),
        });
        const ipData = await ipResp.json().catch(() => ({}));

        if (!ipResp.ok || !ipData.url) {
          console.error('[InfinitePay Link Error]', ipResp.status, ipData);
          return jsonResponse(
            {
              error:
                ipData.message ||
                ipData.error ||
                'A InfinitePay não retornou o link de pagamento. Tente novamente.',
            },
            502
          );
        }

        const checkoutUrl = String(ipData.url);
        await db
          .prepare(
            `INSERT INTO orders
              (order_code, user_id, customer_name, customer_phone, customer_email, neighborhood, cep, city, address, payment_method, payment_status, checkout_url, subtotal, discount, shipping, total, status, items_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'infinitepay', 'pending', ?, ?, ?, ?, ?, 'Pagamento em andamento', ?)`
          )
          .bind(
            orderCode,
            auth ? auth.user.id : null,
            customerName,
            customerPhone,
            customerEmail,
            neighborhood,
            cep,
            city,
            address,
            checkoutUrl,
            subtotal,
            discount,
            shipping,
            total,
            JSON.stringify(items)
          )
          .run();

        if (auth) {
          await db
            .prepare(
              `UPDATE users
               SET phone = CASE WHEN ? != '' THEN ? ELSE phone END,
                   neighborhood = CASE WHEN ? != '' THEN ? ELSE neighborhood END,
                   cep = CASE WHEN ? != '' THEN ? ELSE cep END,
                   address = CASE WHEN ? != '' THEN ? ELSE address END
               WHERE id = ?`
            )
            .bind(
              customerPhone,
              customerPhone,
              neighborhood,
              neighborhood,
              cep,
              cep,
              address,
              address,
              auth.user.id
            )
            .run();
        }

        return jsonResponse(
          {
            ok: true,
            orderCode,
            checkoutUrl,
            redirectUrl,
            webhookUrl: webhookUrl || null,
          },
          201
        );
      }

      // Backup: Webhook InfinitePay
      if (
        method === 'POST' &&
        (pathname === '/webhook-infinitepay' || pathname === '/api/webhooks/infinitepay')
      ) {
        const body = await readJsonBody(request);
        const orderNsu = String(body.order_nsu || '').trim();
        const transactionNsu = String(body.transaction_nsu || '').trim();
        const invoiceSlug = String(body.invoice_slug || body.slug || '').trim();
        const captureMethod = String(body.capture_method || '').trim();
        const receiptUrl = String(body.receipt_url || '').trim();
        const paidAmount = Number(body.paid_amount || body.amount || 0);

        if (!orderNsu) {
          return jsonResponse({ success: false, message: 'order_nsu ausente.' }, 400);
        }

        const existing = await db
          .prepare('SELECT * FROM orders WHERE order_code = ?')
          .bind(orderNsu)
          .first();
        if (!existing) {
          return jsonResponse({ success: false, message: 'Pedido não encontrado.' }, 400);
        }

        let confirmed = paidAmount > 0 && Boolean(transactionNsu);
        if (transactionNsu && invoiceSlug) {
          try {
            const check = await checkInfinitePayStatus(infinitePayHandle, {
              orderNsu,
              transactionNsu,
              slug: invoiceSlug,
            });
            if (check.ok && typeof check.data?.paid === 'boolean') {
              confirmed = check.data.paid;
            }
          } catch (err) {
            console.warn('[InfinitePay payment_check fallback no webhook]', err?.message);
          }
        }

        if (confirmed) {
          await markOrderPaid(db, orderNsu, {
            transactionNsu,
            invoiceSlug,
            captureMethod,
            receiptUrl,
            paidAmount,
          });
        }

        return jsonResponse({ success: true });
      }

      // Verificação automática chamada pela página /pagamento-concluido
      if (method === 'POST' && pathname === '/api/payments/verify') {
        await expireStaleOrders(db, mpAccessToken);
        const body = await readJsonBody(request);
        const orderNsu = String(body.order_nsu || body.orderCode || '').trim();
        const paymentIdParam = String(body.payment_id || '').trim();
        const transactionNsu = String(body.transaction_nsu || '').trim();
        const slug = String(body.slug || body.invoice_slug || '').trim();
        const captureMethod = String(body.capture_method || '').trim();
        const receiptUrl = String(body.receipt_url || '').trim();

        if (!orderNsu) {
          return jsonResponse({ error: 'Código do pedido não informado.' }, 400);
        }

        const existingRow = await db
          .prepare('SELECT * FROM orders WHERE order_code = ?')
          .bind(orderNsu)
          .first();
        if (!existingRow) {
          return jsonResponse({ error: 'Pedido não encontrado no sistema NEX3D.' }, 404);
        }

        if (existingRow.payment_status === 'paid') {
          const order =
            receiptUrl && !existingRow.receipt_url
              ? await markOrderPaid(db, orderNsu, {
                  receiptUrl,
                  captureMethod,
                  transactionNsu,
                  invoiceSlug: slug,
                })
              : formatOrderRow(existingRow);
          return jsonResponse({ paid: true, canceled: false, source: 'webhook', order });
        }

        if (existingRow.payment_status === 'canceled') {
          return jsonResponse({
            paid: false,
            canceled: true,
            source: 'canceled',
            order: formatOrderRow(existingRow),
          });
        }

        const lookupMpId =
          existingRow.mp_payment_id && !String(existingRow.mp_payment_id).startsWith('DEMO-')
            ? String(existingRow.mp_payment_id)
            : paymentIdParam;

        if (mpAccessToken && lookupMpId) {
          try {
            const mpResp = await fetch(
              `${MP_API_BASE}/v1/payments/${encodeURIComponent(lookupMpId)}`,
              { headers: { Authorization: `Bearer ${mpAccessToken}` } }
            );
            const mpData = await mpResp.json().catch(() => ({}));
            if (mpResp.ok && mpData.status === 'approved') {
              const paidOrder = await markOrderPaid(db, orderNsu, {
                transactionNsu: String(mpData.id),
                captureMethod: mpData.payment_type_id || existingRow.capture_method || 'pix',
                paidAmount: Math.round(
                  Number(mpData.transaction_amount || existingRow.total) * 100
                ),
              });
              return jsonResponse({ paid: true, source: 'payment_check', order: paidOrder });
            }
          } catch (err) {
            console.error('[MP verify fallback error]', err);
          }
        } else if (
          mpAccessToken &&
          existingRow.payment_method === 'mercadopago' &&
          !existingRow.mp_payment_id
        ) {
          try {
            const searchResp = await fetch(
              `${MP_API_BASE}/v1/payments/search?external_reference=${encodeURIComponent(
                orderNsu
              )}&sort=date_created&criteria=desc&limit=1`,
              { headers: { Authorization: `Bearer ${mpAccessToken}` } }
            );
            const searchData = await searchResp.json().catch(() => ({}));
            const latest = Array.isArray(searchData.results) ? searchData.results[0] : null;
            if (searchResp.ok && latest?.status === 'approved') {
              const paidOrder = await markOrderPaid(db, orderNsu, {
                transactionNsu: String(latest.id),
                captureMethod: latest.payment_type_id || existingRow.capture_method || 'mercadopago',
                paidAmount: Math.round(
                  Number(latest.transaction_amount || existingRow.total) * 100
                ),
              });
              return jsonResponse({ paid: true, source: 'payment_check', order: paidOrder });
            }
          } catch (err) {
            console.error('[MP search verify error]', err);
          }
        }

        if (transactionNsu && slug) {
          try {
            const check = await checkInfinitePayStatus(infinitePayHandle, {
              orderNsu,
              transactionNsu,
              slug,
            });
            if (check.ok && check.data?.paid === true) {
              const paidOrder = await markOrderPaid(db, orderNsu, {
                transactionNsu,
                invoiceSlug: slug,
                captureMethod: check.data.capture_method || captureMethod,
                receiptUrl,
                paidAmount: check.data.paid_amount || check.data.amount || 0,
              });
              return jsonResponse({ paid: true, source: 'payment_check', order: paidOrder });
            }
          } catch (err) {
            console.error('[InfinitePay payment_check error]', err);
          }
        }

        return jsonResponse({
          paid: false,
          source: 'pending',
          order: formatOrderRow(existingRow),
        });
      }

      // Registrar novo pedido manual
      if (method === 'POST' && pathname === '/api/orders') {
        const auth = await getAuthenticatedUser(db, request);
        if (!auth) {
          return jsonResponse({ error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' }, 401);
        }
        const body = await readJsonBody(request);

        const customerName = String(body.customerName || '').trim();
        const customerPhone = String(body.customerPhone || '').trim();
        const customerEmail = String(body.customerEmail || auth?.user.email || '').trim();
        const cep = String(body.cep || '').trim();
        const city = String(body.city || '').trim();
        const address = String(body.address || '').trim();
        const paymentMethod = String(body.paymentMethod || 'pix');
        const subtotal = Number(body.subtotal || 0);
        const discount = Number(body.discount || 0);
        const shipping = Number(body.shipping || 0);
        const total = Number(body.total || 0);
        const items = Array.isArray(body.items) ? body.items : [];

        if (!customerName || !customerPhone || items.length === 0) {
          return jsonResponse({ error: 'Dados incompletos para registrar o pedido.' }, 400);
        }

        const orderCode = String(body.orderCode || '').trim() || randomOrderCode(4);

        await db
          .prepare(
            `INSERT INTO orders
              (order_code, user_id, customer_name, customer_phone, customer_email, cep, city, address, payment_method, subtotal, discount, shipping, total, items_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            orderCode,
            auth ? auth.user.id : null,
            customerName,
            customerPhone,
            customerEmail,
            cep,
            city,
            address,
            paymentMethod,
            subtotal,
            discount,
            shipping,
            total,
            JSON.stringify(items)
          )
          .run();

        if (auth) {
          const cleanPhone = phoneOrEmpty(customerPhone);
          await db
            .prepare(
              `UPDATE users
               SET phone = CASE WHEN ? != '' THEN ? ELSE phone END,
                   cep = CASE WHEN ? != '' THEN ? ELSE cep END,
                   city = CASE WHEN ? != '' THEN ? ELSE city END,
                   address = CASE WHEN ? != '' THEN ? ELSE address END
               WHERE id = ?`
            )
            .bind(cleanPhone, cleanPhone, cep, cep, city, city, address, address, auth.user.id)
            .run();
        }

        return jsonResponse(
          {
            ok: true,
            orderCode,
            status: 'Em fila de impressão',
          },
          201
        );
      }

      return jsonResponse({ error: 'Rota não encontrada.' }, 404);
    } catch (err) {
      console.error('[NEX3D Worker Error]', err);
      const status =
        err?.message === 'Payload muito grande.'
          ? 413
          : err?.message === 'JSON inválido.'
          ? 400
          : 500;
      return jsonResponse({ error: err?.message || 'Erro interno no servidor NEX3D.' }, status);
    }
  },

  async scheduled(_event, env) {
    if (!env.DB) return;
    try {
      await ensureSchema(env.DB);
      const mpAccessToken = String(env.MP_ACCESS_TOKEN || '').trim();
      await expireStaleOrders(env.DB, mpAccessToken);
    } catch (err) {
      console.error('[NEX3D Scheduled Expire Error]', err);
    }
  },
};
