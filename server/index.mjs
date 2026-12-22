import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { handleStaffApi } from '../worker/staff.js';
import { handleSupportApi, readLegalVersion } from '../worker/support.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Carrega variáveis do arquivo .env na raiz (sem dependências externas)
function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}
loadEnvFile();

const PORT = Number(process.env.PORT || 3001);
const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, 'nex3d.db');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};
const SESSION_COOKIE = 'nex3d_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 dias
const ORDER_EXPIRY_MS = 5 * 60 * 1000; // 5 minutos para pagar antes de cancelar automaticamente
const MP_PUBLIC_KEY = (process.env.MP_PUBLIC_KEY || '').trim();
const MP_ACCESS_TOKEN = (process.env.MP_ACCESS_TOKEN || '').trim();
const MP_API_BASE = 'https://api.mercadopago.com';
const INFINITEPAY_HANDLE = process.env.INFINITEPAY_HANDLE || 'nex3d_store';
const INFINITEPAY_LINKS_URL = 'https://api.infinitepay.io/invoices/public/checkout/links';
const INFINITEPAY_CHECK_URL = 'https://api.infinitepay.io/invoices/public/checkout/payment_check';
const PUBLIC_SITE_URL = (process.env.PUBLIC_SITE_URL || '').replace(/\/+$/, '');
const CUSTOM_WEBHOOK_URL = (process.env.INFINITEPAY_WEBHOOK_URL || '').trim();

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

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
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL UNIQUE,
    user_id INTEGER,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT DEFAULT '',
    cep TEXT DEFAULT '',
    city TEXT DEFAULT '',
    address TEXT DEFAULT '',
    payment_method TEXT NOT NULL,
    subtotal REAL NOT NULL,
    discount REAL NOT NULL DEFAULT 0,
    shipping REAL NOT NULL DEFAULT 0,
    total REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'Em fila de impressão',
    items_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS wishlist (
    user_id INTEGER NOT NULL,
    product_id TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, product_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS legal_acceptances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    context TEXT NOT NULL,
    version TEXT NOT NULL,
    accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Migração segura caso o banco nex3d.db já exista sem as colunas novas
const existingCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
if (!existingCols.has('age')) {
  db.exec('ALTER TABLE users ADD COLUMN age INTEGER');
}
if (!existingCols.has('neighborhood')) {
  db.exec("ALTER TABLE users ADD COLUMN neighborhood TEXT DEFAULT ''");
}

const existingOrderCols = new Set(db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name));
const orderMigrations = [
  ['neighborhood', "TEXT DEFAULT ''"],
  ['payment_status', "TEXT NOT NULL DEFAULT 'pending'"],
  ['checkout_url', "TEXT DEFAULT ''"],
  ['invoice_slug', "TEXT DEFAULT ''"],
  ['transaction_nsu', "TEXT DEFAULT ''"],
  ['capture_method', "TEXT DEFAULT ''"],
  ['receipt_url', "TEXT DEFAULT ''"],
  ['paid_amount', 'INTEGER DEFAULT 0'],
  ['paid_at', 'TEXT'],
  ['mp_payment_id', "TEXT DEFAULT ''"],
  ['pix_qr_code', "TEXT DEFAULT ''"],
  ['pix_qr_base64', "TEXT DEFAULT ''"],
];
for (const [col, def] of orderMigrations) {
  if (!existingOrderCols.has(col)) {
    db.exec(`ALTER TABLE orders ADD COLUMN ${col} ${def}`);
  }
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
  return { expiresMs, expiresAt: new Date(expiresMs).toISOString(), remainingSeconds };
}

function formatOrderRow(r) {
  if (!r) return null;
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
    items: JSON.parse(r.items_json || '[]'),
    createdAt: r.created_at,
  };
}

async function cancelMpPaymentBestEffort(mpPaymentId) {
  const id = String(mpPaymentId || '').trim();
  if (!MP_ACCESS_TOKEN || !id || id.startsWith('DEMO-')) return;
  try {
    await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
      body: JSON.stringify({ status: 'cancelled' }),
    });
  } catch {
    // best-effort
  }
}

async function expireStaleOrders() {
  const rows = db
    .prepare(
      `SELECT order_code, mp_payment_id, capture_method, total
       FROM orders
       WHERE payment_status = 'pending'
         AND datetime(created_at) <= datetime('now', '-5 minutes')
       LIMIT 25`
    )
    .all();

  for (const row of rows) {
    const mpId = String(row.mp_payment_id || '').trim();
    if (MP_ACCESS_TOKEN && mpId && !mpId.startsWith('DEMO-')) {
      try {
        const checkResp = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(mpId)}`, {
          headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
        });
        const mpData = await checkResp.json().catch(() => ({}));
        if (checkResp.ok && mpData.status === 'approved') {
          markOrderPaid(row.order_code, {
            transactionNsu: String(mpData.id),
            captureMethod: mpData.payment_type_id || row.capture_method || 'pix',
            paidAmount: Math.round(Number(mpData.transaction_amount || row.total) * 100),
          });
          continue;
        }
        await cancelMpPaymentBestEffort(mpId);
      } catch {
        // segue para cancelar no banco
      }
    }
    db.prepare(
      "UPDATE orders SET payment_status = 'canceled', status = 'Cancelado' WHERE order_code = ? AND payment_status = 'pending'"
    ).run(row.order_code);
  }
}

function resolveResumableOrder(res, auth, resumeOrderCode) {
  const code = String(resumeOrderCode || '').trim();
  if (!code) return { existingRow: null, orderCode: `NX-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`, failed: false };
  const existing = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(code);
  if (!existing) { sendJson(res, 404, { error: 'Pedido não encontrado.' }); return { failed: true }; }
  if (existing.user_id !== null && existing.user_id !== auth.user.id) { sendJson(res, 403, { error: 'Sem permissão para acessar este pedido.' }); return { failed: true }; }
  if (existing.payment_status === 'paid') { sendJson(res, 409, { error: 'Este pedido já foi pago.' }); return { failed: true }; }
  const timing = getOrderTiming(existing.created_at);
  if (existing.payment_status === 'canceled' || timing.remainingSeconds <= 0) {
    if (existing.payment_status === 'pending') {
      db.prepare("UPDATE orders SET payment_status = 'canceled', status = 'Cancelado' WHERE order_code = ?").run(code);
    }
    sendJson(res, 410, { error: 'Este pedido foi cancelado após 5 minutos sem pagamento. Faça um novo pedido.', canceled: true });
    return { failed: true };
  }
  return { existingRow: existing, orderCode: code, failed: false };
}

function upsertOrder(existingRow, f) {
  if (existingRow) {
    db.prepare(
      `UPDATE orders
       SET payment_method = ?, payment_status = ?, capture_method = ?, mp_payment_id = ?, transaction_nsu = ?,
           pix_qr_code = ?, pix_qr_base64 = ?, receipt_url = ?, checkout_url = ?, paid_amount = ?, paid_at = ?,
           subtotal = ?, discount = ?, shipping = ?, total = ?, status = ?, items_json = ?
       WHERE order_code = ?`
    ).run(
      f.paymentMethod, f.paymentStatus, f.captureMethod, f.mpPaymentId ?? '', f.transactionNsu ?? '',
      f.pixQrCode ?? '', f.pixQrBase64 ?? '', f.receiptUrl ?? '', f.checkoutUrl ?? '', f.paidAmount ?? 0, f.paidAt ?? null,
      f.subtotal, f.discount, f.shipping, f.total, f.status, f.itemsJson, f.orderCode
    );
  } else {
    db.prepare(
      `INSERT INTO orders
        (order_code, user_id, customer_name, customer_phone, customer_email, neighborhood, cep, city, address,
         payment_method, payment_status, capture_method, mp_payment_id, transaction_nsu, pix_qr_code, pix_qr_base64,
         receipt_url, checkout_url, paid_amount, paid_at, subtotal, discount, shipping, total, status, items_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'São Luís — MA', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      f.orderCode, f.userId, f.customerName, f.customerPhone, f.customerEmail, f.neighborhood, f.cep, f.address,
      f.paymentMethod, f.paymentStatus, f.captureMethod, f.mpPaymentId ?? '', f.transactionNsu ?? '',
      f.pixQrCode ?? '', f.pixQrBase64 ?? '', f.receiptUrl ?? '', f.checkoutUrl ?? '', f.paidAmount ?? 0, f.paidAt ?? null,
      f.subtotal, f.discount, f.shipping, f.total, f.status, f.itemsJson
    );
  }
  return formatOrderRow(db.prepare('SELECT * FROM orders WHERE order_code = ?').get(f.orderCode));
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

function resolveSiteOrigin(req) {
  if (PUBLIC_SITE_URL) return PUBLIC_SITE_URL;
  const originHeader = String(req.headers.origin || '').replace(/\/+$/, '');
  if (originHeader && /^https?:\/\//i.test(originHeader)) return originHeader;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173');
  return `${proto}://${host}`;
}

async function checkInfinitePayStatus({ orderNsu, transactionNsu, slug }) {
  const payload = {
    handle: INFINITEPAY_HANDLE,
    order_nsu: orderNsu,
    transaction_nsu: transactionNsu,
    slug,
  };
  const resp = await fetch(INFINITEPAY_CHECK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, status: resp.status, data };
}

function markOrderPaid(orderCode, details = {}) {
  const existing = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  if (!existing) return null;

  db.prepare(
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
  ).run(
    String(details.transactionNsu || ''),
    String(details.transactionNsu || ''),
    String(details.invoiceSlug || ''),
    String(details.invoiceSlug || ''),
    String(details.captureMethod || ''),
    String(details.captureMethod || ''),
    String(details.receiptUrl || ''),
    String(details.receiptUrl || ''),
    Number(details.paidAmount || 0),
    Number(details.paidAmount || 0),
    orderCode
  );

  return formatOrderRow(db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode));
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password, expectedHash, salt) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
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

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const map = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      map[k] = v;
    }
  }
  return map;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);

  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { user: sanitizeUser(row), token };
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );
  return { token, expiresAt };
}

function isHttpsRequest(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || Boolean(req?.socket?.encrypted);
}

function setSessionCookie(res, token, req) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`
  );
}

function clearSessionCookie(res, req) {
  const secure = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure}`
  );
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1024 * 1024) {
        reject(new Error('Payload muito grande.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data.trim()) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function getWishlistForUser(userId) {
  const rows = db
    .prepare('SELECT product_id FROM wishlist WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId);
  return rows.map((r) => r.product_id);
}

// Adaptador: expõe o node:sqlite com a mesma interface do Cloudflare D1, para a área do
// colaborador (worker/staff.js) rodar com o mesmo código aqui e em produção.
function d1Compat(sqlite) {
  const stmt = (sql, args = []) => ({
    bind: (...next) => stmt(sql, next),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => {
      const r = sqlite.prepare(sql).run(...args);
      return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } };
    },
  });
  return {
    prepare: (sql) => stmt(sql),
    batch: async (list) => {
      const out = [];
      for (const s of list) out.push(await s.run());
      return out;
    },
  };
}
const staffDb = d1Compat(db);
const HOP_HEADERS = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'keep-alive', 'upgrade']);

async function serveStaffApi(req, res, url, method) {
  return serveWebHandler(req, res, url, method, (request) => handleStaffApi(request, staffDb, process.env));
}

// Converte a requisição Node em Request (Web API) e entrega a um handler do worker.
async function serveWebHandler(req, res, url, method, handler) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v !== undefined && !HOP_HEADERS.has(k)) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
  }
  if (!headers.has('x-forwarded-for')) headers.set('x-forwarded-for', req.socket.remoteAddress || 'local');
  const request = new Request(url.href, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks),
  });
  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method || 'GET';

  try {
    // Área do colaborador (CRM)
    if (pathname === '/api/staff' || pathname.startsWith('/api/staff/')) {
      return await serveStaffApi(req, res, url, method);
    }

    // Suporte ao cliente (chamados) — mesmo código do worker, com o cliente logado
    if (pathname === '/api/support' || pathname.startsWith('/api/support/')) {
      const auth = getAuthenticatedUser(req);
      return await serveWebHandler(req, res, url, method, (request) => handleSupportApi(request, staffDb, auth ? auth.user : null));
    }

    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      await expireStaleOrders();
      const usersCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
      const ordersCount = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
      return sendJson(res, 200, {
        ok: true,
        database: 'sqlite',
        dbFile: 'server/nex3d.db',
        mpConfigured: Boolean(MP_PUBLIC_KEY && MP_ACCESS_TOKEN),
        usersCount,
        ordersCount,
      });
    }

    // Configuração pública do Checkout Transparente (Mercado Pago)
    if (method === 'GET' && pathname === '/api/payments/config') {
      return sendJson(res, 200, {
        provider: 'mercadopago',
        configured: Boolean(MP_PUBLIC_KEY && MP_ACCESS_TOKEN),
        publicKey: MP_PUBLIC_KEY || null,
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

    // Checkout Transparente — PIX Direto (Mercado Pago v1/payments ou Modo Demo local)
    if (method === 'POST' && pathname === '/api/payments/mp/pix') {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' });
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return sendJson(res, 400, { error: 'Sua sacola está vazia.' });
      }
      const resolved = resolveResumableOrder(res, auth, body.resumeOrderCode);
      if (resolved.failed) return;
      const { existingRow, orderCode } = resolved;
      if (
        existingRow &&
        existingRow.capture_method === 'pix' &&
        existingRow.pix_qr_code &&
        ((MP_ACCESS_TOKEN && !String(existingRow.mp_payment_id || '').startsWith('DEMO-')) ||
          (!MP_ACCESS_TOKEN && String(existingRow.mp_payment_id || '').startsWith('DEMO-')))
      ) {
        const formatted = formatOrderRow(existingRow);
        return sendJson(res, 200, {
          ok: true, demo: !MP_ACCESS_TOKEN, orderCode: formatted.orderCode, paymentId: formatted.mpPaymentId,
          qrCode: formatted.pixQrCode, qrCodeBase64: formatted.pixQrBase64, ticketUrl: formatted.receiptUrl,
          total: formatted.total, expiresAt: formatted.expiresAt, remainingSeconds: formatted.remainingSeconds,
        });
      }

      const subtotal = Number(body.subtotal || 0);
      const discount = Number(body.discount || 0);
      const shipping = Number(body.shipping || 0);
      const total = Number(Number(body.total || 0).toFixed(2));
      const customerName = String(body.customerName || auth.user.name || 'Cliente NEX3D').trim();
      const customerPhone = String(body.customerPhone || auth.user.phone || '').trim();
      const customerEmail = String(body.customerEmail || auth.user.email || 'pedido@nex3d.com.br').trim();
      const neighborhood = String(body.neighborhood || auth.user.neighborhood || '').trim();
      const cep = String(body.cep || auth.user.cep || '').trim();
      const address = String(body.address || auth.user.address || '').trim();

      // Se as credenciais reais do Mercado Pago estiverem configuradas no .env:
      if (MP_ACCESS_TOKEN) {
        const siteOrigin = resolveSiteOrigin(req);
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
            Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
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
            ? 'As credenciais do Mercado Pago no .env são de uma Conta de Teste/não ativada para Pix. No painel do Mercado Pago Developers, abra "Credenciais de produção" (ative-as) da sua conta principal e cole no .env.'
            : isNoPixKey
            ? 'Cadastre e ative uma chave Pix na sua conta do Mercado Pago para gerar QR Codes Pix.'
            : rawMsg || 'Erro ao gerar Pix no Mercado Pago. Verifique seu Access Token.';
          return sendJson(res, isUnauthLive ? 401 : 502, {
            error: friendlyMsg,
          });
        }

        const txData = mpData.point_of_interaction?.transaction_data || {};
        const qrCode = String(txData.qr_code || '');
        const qrBase64 = String(txData.qr_code_base64 || '');
        const ticketUrl = String(txData.ticket_url || '');

        if (existingRow?.mp_payment_id) await cancelMpPaymentBestEffort(existingRow.mp_payment_id);
        const saved = upsertOrder(existingRow, {
          orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
          paymentMethod: 'mercadopago', paymentStatus: 'pending', captureMethod: 'pix', mpPaymentId: String(mpData.id),
          pixQrCode: qrCode, pixQrBase64: qrBase64, receiptUrl: ticketUrl,
          subtotal, discount, shipping, total, status: 'Pagamento em andamento', itemsJson: JSON.stringify(items),
        });

        return sendJson(res, 201, {
          ok: true, demo: false, orderCode, paymentId: String(mpData.id), qrCode, qrCodeBase64: qrBase64,
          ticketUrl, total, expiresAt: saved.expiresAt, remainingSeconds: saved.remainingSeconds,
        });
      }

      // Modo Demonstração (enquanto MP_ACCESS_TOKEN ainda não foi colado no .env)
      const demoQrCode = `00020126580014br.gov.bcb.pix0136nex3d-demo-${orderCode}5204000053039865406${total.toFixed(
        2
      )}5802BR5915NEX3D SAO LUIS6008SAO LUIS62120508${orderCode}6304NEX3`;

      const savedDemo = upsertOrder(existingRow, {
        orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
        paymentMethod: 'mercadopago_demo', paymentStatus: 'pending', captureMethod: 'pix', mpPaymentId: `DEMO-${orderCode}`,
        pixQrCode: demoQrCode, subtotal, discount, shipping, total, status: 'Pagamento em andamento', itemsJson: JSON.stringify(items),
      });

      return sendJson(res, 201, {
        ok: true, demo: true, orderCode, paymentId: `DEMO-${orderCode}`, qrCode: demoQrCode, qrCodeBase64: '',
        ticketUrl: '', total, expiresAt: savedDemo.expiresAt, remainingSeconds: savedDemo.remainingSeconds,
      });
    }

    // Checkout Transparente — Cartão de Crédito ou Débito (Mercado Pago SDK v2 Token ou Demo)
    if (method === 'POST' && pathname === '/api/payments/mp/card') {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' });
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) {
        return sendJson(res, 400, { error: 'Sua sacola está vazia.' });
      }
      const resolved = resolveResumableOrder(res, auth, body.resumeOrderCode);
      if (resolved.failed) return;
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

      if (MP_ACCESS_TOKEN) {
        const token = String(body.token || '').trim();
        const paymentMethodId = String(body.payment_method_id || '').trim();
        const installments =
          cardType === 'debit_card' || cardType === 'prepaid_card'
            ? 1
            : Math.max(1, Number(body.installments || 1));

        if (!token || !paymentMethodId) {
          return sendJson(res, 400, { error: 'Dados do cartão não foram tokenizados corretamente.' });
        }

        const siteOrigin = resolveSiteOrigin(req);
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
            Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
            'X-Idempotency-Key': `${orderCode}-${Date.now()}`,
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
          return sendJson(res, isUnauthLive ? 401 : 400, {
            error: isUnauthLive
              ? 'Credenciais do Mercado Pago ainda não ativadas para cobrança. Ative e cole as "Credenciais de produção" no arquivo .env.'
              : rawMsg ||
                'Pagamento recusado pelo emissor. Verifique os dados do cartão ou tente via Pix.',
          });
        }

        const isApproved = mpData.status === 'approved';
        const isPending = mpData.status === 'in_process' || mpData.status === 'pending';

        if (!isApproved && !isPending) {
          return sendJson(res, 402, {
            error: `Cartão não aprovado (${mpData.status_detail || mpData.status}). Tente outro cartão ou pague no Pix.`,
            status: mpData.status,
            statusDetail: mpData.status_detail,
          });
        }

        if (existingRow?.mp_payment_id && String(existingRow.mp_payment_id) !== String(mpData.id)) {
          await cancelMpPaymentBestEffort(existingRow.mp_payment_id);
        }
        upsertOrder(existingRow, {
          orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
          paymentMethod: 'mercadopago', paymentStatus: isApproved ? 'paid' : 'pending', captureMethod: cardType,
          mpPaymentId: String(mpData.id), transactionNsu: String(mpData.id),
          paidAmount: isApproved ? Math.round(total * 100) : 0, paidAt: isApproved ? new Date().toISOString() : null,
          subtotal, discount, shipping, total,
          status: isApproved ? 'Pagamento confirmado · Em produção' : 'Pagamento em andamento',
          itemsJson: JSON.stringify(items),
        });

        return sendJson(res, 201, {
          ok: true, demo: false, paid: isApproved, orderCode, paymentId: String(mpData.id), status: mpData.status,
        });
      }

      // Modo Demonstração (enquanto .env está sem MP_ACCESS_TOKEN)
      upsertOrder(existingRow, {
        orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
        paymentMethod: 'mercadopago_demo', paymentStatus: 'paid', captureMethod: cardType,
        mpPaymentId: `DEMO-CARD-${orderCode}`, transactionNsu: `DEMO-CARD-${orderCode}`,
        paidAmount: Math.round(total * 100), paidAt: new Date().toISOString(),
        subtotal, discount, shipping, total,
        status: 'Pagamento confirmado · Em produção', itemsJson: JSON.stringify(items),
      });

      return sendJson(res, 201, {
        ok: true,
        demo: true,
        paid: true,
        orderCode,
        paymentId: `DEMO-CARD-${orderCode}`,
        status: 'approved',
      });
    }

    // Checkout Transparente — Boleto Bancário (Mercado Pago ticket / bolbradesco)
    if (method === 'POST' && pathname === '/api/payments/mp/ticket') {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' });
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) return sendJson(res, 400, { error: 'Sua sacola está vazia.' });
      const resolved = resolveResumableOrder(res, auth, body.resumeOrderCode);
      if (resolved.failed) return;
      const { existingRow, orderCode } = resolved;
      if (existingRow && existingRow.capture_method === 'ticket' && existingRow.pix_qr_code) {
        const formatted = formatOrderRow(existingRow);
        return sendJson(res, 200, {
          ok: true, demo: String(existingRow.mp_payment_id || '').startsWith('DEMO-'),
          orderCode: formatted.orderCode, paymentId: formatted.mpPaymentId,
          barcode: formatted.pixQrCode, ticketUrl: formatted.receiptUrl,
          expiresAt: formatted.expiresAt, total: formatted.total,
        });
      }

      const subtotal = Number(body.subtotal || 0);
      const discount = Number(body.discount || 0);
      const shipping = Number(body.shipping || 0);
      const total = Number(Number(body.total || 0).toFixed(2));
      const payerIn = body.payer || {};
      const fallbackName = String(body.customerName || auth?.user.name || 'Cliente NEX3D').trim();
      const nameParts = fallbackName.split(/\s+/);
      const firstName = String(payerIn.first_name || nameParts[0] || 'Cliente').trim();
      const lastName = String(payerIn.last_name || nameParts.slice(1).join(' ') || 'NEX3D').trim();
      const customerName = `${firstName} ${lastName}`.trim();
      const customerPhone = String(body.customerPhone || auth?.user.phone || '').trim();
      const customerEmail = String(
        payerIn.email || body.customerEmail || auth?.user.email || 'pedido@nex3d.com.br'
      ).trim();
      const neighborhood = String(
        payerIn.address?.neighborhood || body.neighborhood || auth?.user.neighborhood || 'Renascença'
      ).trim();
      const cep = String(payerIn.address?.zip_code || body.cep || auth?.user.cep || '').trim();
      const address = String(body.address || auth?.user.address || '').trim();
      const parsedAddr = splitStreetAndNumber(address);

      if (MP_ACCESS_TOKEN) {
        const siteOrigin = resolveSiteOrigin(req);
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
            Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
            'X-Idempotency-Key': `${orderCode}-${Date.now()}`,
          },
          body: JSON.stringify(mpPayload),
        });
        const mpData = await mpResp.json().catch(() => ({}));
        if (!mpResp.ok || !mpData.id) {
          return sendJson(res, 400, {
            error: mpData.message || 'Não foi possível gerar o boleto. Confira CPF, nome completo e endereço.',
          });
        }
        const barcode = String(mpData.barcode?.content || mpData.transaction_details?.digitable_line || '');
        const ticketUrl = String(mpData.transaction_details?.external_resource_url || '');
        const expiresAt = mpData.date_of_expiration ? String(mpData.date_of_expiration) : null;
        if (existingRow?.mp_payment_id) await cancelMpPaymentBestEffort(existingRow.mp_payment_id);
        const saved = upsertOrder(existingRow, {
          orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
          paymentMethod: 'mercadopago', paymentStatus: 'pending', captureMethod: 'ticket', mpPaymentId: String(mpData.id),
          pixQrCode: barcode, receiptUrl: ticketUrl, subtotal, discount, shipping, total,
          status: 'Pagamento em andamento', itemsJson: JSON.stringify(items),
        });
        return sendJson(res, 201, { ok: true, demo: false, orderCode, paymentId: String(mpData.id), barcode, ticketUrl, expiresAt: saved.expiresAt || expiresAt, total });
      }

      const demoBarcode = `23793.38128 60083.013528 56000.063307 1 0000${String(Math.round(total * 100)).padStart(10, '0')}`;
      const savedDemo = upsertOrder(existingRow, {
        orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
        paymentMethod: 'mercadopago_demo', paymentStatus: 'pending', captureMethod: 'ticket', mpPaymentId: `DEMO-TKT-${orderCode}`,
        pixQrCode: demoBarcode, subtotal, discount, shipping, total, status: 'Pagamento em andamento', itemsJson: JSON.stringify(items),
      });
      return sendJson(res, 201, { ok: true, demo: true, orderCode, paymentId: `DEMO-TKT-${orderCode}`, barcode: demoBarcode, ticketUrl: '', expiresAt: savedDemo.expiresAt, total });
    }

    // Preferência Mercado Pago (Carteira/Saldo, Débito Visa/Master/Elo, Cartões salvos e Linha de Crédito)
    if (method === 'POST' && pathname === '/api/payments/mp/preference') {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' });
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) return sendJson(res, 400, { error: 'Sua sacola está vazia.' });
      const resolved = resolveResumableOrder(res, auth, body.resumeOrderCode);
      if (resolved.failed) return;
      const { existingRow, orderCode } = resolved;

      const subtotal = Number(body.subtotal || 0);
      const discount = Number(body.discount || 0);
      const shipping = Number(body.shipping || 0);
      const total = Number(Number(body.total || 0).toFixed(2));
      const customerName = String(body.customerName || auth.user.name || 'Cliente NEX3D').trim();
      const customerPhone = String(body.customerPhone || auth.user.phone || '').trim();
      const customerEmail = String(body.customerEmail || auth.user.email || 'pedido@nex3d.com.br').trim();
      const neighborhood = String(body.neighborhood || auth.user.neighborhood || '').trim();
      const cep = String(body.cep || auth.user.cep || '').trim();
      const address = String(body.address || auth.user.address || '').trim();

      if (!MP_ACCESS_TOKEN) {
        const savedDemo = upsertOrder(existingRow, {
          orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
          paymentMethod: 'mercadopago_demo', paymentStatus: 'pending', captureMethod: 'mercadopago',
          mpPaymentId: `DEMO-PREF-${orderCode}`, subtotal, discount, shipping, total,
          status: 'Pagamento em andamento', itemsJson: JSON.stringify(items),
        });
        return sendJson(res, 201, { ok: true, demo: true, orderCode, preferenceId: `DEMO-PREF-${orderCode}`, initPoint: '', expiresAt: savedDemo.expiresAt, remainingSeconds: savedDemo.remainingSeconds });
      }

      const siteOrigin = resolveSiteOrigin(req);
      const isHttps = siteOrigin.startsWith('https://');
      const discountRatio = subtotal > 0 ? Math.max(0, Math.min(1, (subtotal - discount) / subtotal)) : 1;
      const mpItems = items.map((item, idx) => ({
        id: String(item.productId || item.sku || `item-${idx + 1}`),
        title: `${item.name}${item.colorName ? ` (${item.colorName})` : ''}`.slice(0, 120),
        quantity: Math.max(1, Math.round(Number(item.quantity || 1))),
        unit_price: Number(Math.max(1, Number(item.unitPrice || 0) * discountRatio).toFixed(2)),
        currency_id: 'BRL',
      }));
      if (shipping > 0) {
        mpItems.push({ id: 'shipping-slz', title: 'Entrega Local São Luís — MA', quantity: 1, unit_price: Number(shipping.toFixed(2)), currency_id: 'BRL' });
      }
      const returnUrl = `${siteOrigin}/pagamento-concluido?order_nsu=${encodeURIComponent(orderCode)}`;
      const mpResp = await fetch(`${MP_API_BASE}/checkout/preferences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
        body: JSON.stringify({
          items: mpItems,
          external_reference: orderCode,
          payer: { email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ? customerEmail : 'pedido@nex3d.com.br', name: customerName },
          payment_methods: { installments: 6, excluded_payment_types: [] },
          back_urls: { success: returnUrl, pending: returnUrl, failure: `${siteOrigin}/pagamento` },
          ...(isHttps ? { auto_return: 'approved', notification_url: `${siteOrigin}/api/webhooks/mercadopago` } : {}),
        }),
      });
      const mpData = await mpResp.json().catch(() => ({}));
      if (!mpResp.ok || !mpData.id) {
        return sendJson(res, 502, { error: mpData.message || 'Não foi possível preparar o pagamento via Mercado Pago.' });
      }
      const initPoint = String(mpData.init_point || '');
      if (existingRow?.mp_payment_id) await cancelMpPaymentBestEffort(existingRow.mp_payment_id);
      const saved = upsertOrder(existingRow, {
        orderCode, userId: auth.user.id, customerName, customerPhone, customerEmail, neighborhood, cep, address,
        paymentMethod: 'mercadopago', paymentStatus: 'pending', captureMethod: 'mercadopago',
        checkoutUrl: initPoint, subtotal, discount, shipping, total,
        status: 'Pagamento em andamento', itemsJson: JSON.stringify(items),
      });
      return sendJson(res, 201, { ok: true, demo: false, orderCode, preferenceId: String(mpData.id), initPoint, expiresAt: saved.expiresAt, remainingSeconds: saved.remainingSeconds });
    }

    // Confirmar pagamento em Modo Demonstração (só funciona quando MP_ACCESS_TOKEN não está configurado)
    if (method === 'POST' && pathname === '/api/payments/demo/confirm') {
      if (MP_ACCESS_TOKEN) {
        return sendJson(res, 403, { error: 'Modo demonstração desativado em produção.' });
      }
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login para confirmar o pedido.' });
      const body = await readJsonBody(req);
      const orderCode = String(body.orderCode || '').trim();
      const existing = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
      if (!existing) return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      if (existing.user_id !== null && existing.user_id !== auth.user.id) return sendJson(res, 403, { error: 'Sem permissão.' });
      if (existing.payment_status === 'canceled') {
        return sendJson(res, 410, { error: 'Este pedido foi cancelado após 5 minutos sem pagamento.', canceled: true });
      }
      const captureMethod = String(body.captureMethod || 'pix').trim();
      const updated = markOrderPaid(orderCode, {
        transactionNsu: `DEMO-${orderCode}`,
        captureMethod,
      });
      return sendJson(res, 200, { ok: true, paid: true, order: updated });
    }

    // Polling de status do Pix / Cartão Mercado Pago (usado pela tela de Pix e /pagamento-concluido)
    if (method === 'GET' && pathname.startsWith('/api/payments/mp/status/')) {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login para consultar este pedido.' });
      const orderCode = decodeURIComponent(pathname.slice('/api/payments/mp/status/'.length)).trim();
      const row = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
      if (!row) return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      if (row.user_id !== null && row.user_id !== auth.user.id) return sendJson(res, 403, { error: 'Sem permissão.' });

      if (row.payment_status === 'paid') {
        return sendJson(res, 200, { paid: true, canceled: false, order: formatOrderRow(row) });
      }
      if (row.payment_status === 'canceled') {
        return sendJson(res, 200, { paid: false, canceled: true, expiresAt: null, remainingSeconds: 0, order: formatOrderRow(row) });
      }

      if (MP_ACCESS_TOKEN && row.mp_payment_id && !String(row.mp_payment_id).startsWith('DEMO-')) {
        try {
          const mpResp = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(row.mp_payment_id)}`, {
            headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
          });
          const mpData = await mpResp.json().catch(() => ({}));
          if (mpResp.ok && mpData.status === 'approved') {
            const paidOrder = markOrderPaid(orderCode, {
              transactionNsu: String(mpData.id),
              captureMethod: mpData.payment_type_id || row.capture_method || 'pix',
              paidAmount: Math.round(Number(mpData.transaction_amount || row.total) * 100),
            });
            return sendJson(res, 200, { paid: true, order: paidOrder });
          }
        } catch (err) {
          console.warn('[MP Status Poll Error]', err?.message);
        }
      }

      const formatted = formatOrderRow(row);
      return sendJson(res, 200, { paid: false, canceled: false, expiresAt: formatted.expiresAt, remainingSeconds: formatted.remainingSeconds, order: formatted });
    }

    // Webhook oficial do Mercado Pago (POST /api/webhooks/mercadopago)
    if (method === 'POST' && pathname === '/api/webhooks/mercadopago') {
      const body = await readJsonBody(req);
      const paymentId = String(body?.data?.id || url.searchParams.get('data.id') || '').trim();
      if (paymentId && MP_ACCESS_TOKEN) {
        try {
          const mpResp = await fetch(`${MP_API_BASE}/v1/payments/${encodeURIComponent(paymentId)}`, {
            headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` },
          });
          const mpData = await mpResp.json().catch(() => ({}));
          if (mpResp.ok && mpData.status === 'approved' && mpData.external_reference) {
            markOrderPaid(String(mpData.external_reference), {
              transactionNsu: String(mpData.id),
              captureMethod: mpData.payment_type_id || 'pix',
              paidAmount: Math.round(Number(mpData.transaction_amount || 0) * 100),
            });
          }
        } catch (err) {
          console.error('[MP Webhook Error]', err);
        }
      }
      return sendJson(res, 200, { received: true });
    }

    // Sessão atual
    if (method === 'GET' && pathname === '/api/auth/me') {
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 200, { user: null, wishlist: [] });
      return sendJson(res, 200, {
        user: auth.user,
        wishlist: getWishlistForUser(auth.user.id),
      });
    }

    // Cadastro de nova conta (com nome, idade e onde mora em São Luís - MA)
    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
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
        return sendJson(res, 400, { error: 'Digite seu nome completo.' });
      }
      if (!Number.isFinite(age) || age < 12 || age > 120) {
        return sendJson(res, 400, { error: 'Informe uma idade válida (entre 12 e 120 anos).' });
      }
      if (neighborhood.length < 2) {
        return sendJson(res, 400, { error: 'Informe o bairro onde você mora em São Luís — MA.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return sendJson(res, 400, { error: 'Informe um e-mail válido.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'A senha precisa ter pelo menos 6 caracteres.' });
      }
      const legalVersion = readLegalVersion(body);
      if (!legalVersion) {
        return sendJson(res, 400, { error: 'Para criar a conta, aceite os Termos de Uso e a Política de Privacidade. Se a caixa não aparecer, recarregue a página.' });
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        return sendJson(res, 409, { error: 'Este e-mail já possui conta na NEX3D. Faça login!' });
      }

      const { hash, salt } = hashPassword(password);
      const result = db
        .prepare(
          'INSERT INTO users (name, age, email, phone, neighborhood, cep, city, address, password_hash, password_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(name, age, email, phone, neighborhood, cep, city, address, hash, salt);

      const userId = Number(result.lastInsertRowid);
      db.prepare("INSERT INTO legal_acceptances (user_id, context, version) VALUES (?, 'cadastro', ?)").run(userId, legalVersion);
      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      const { token } = createSession(userId);
      setSessionCookie(res, token, req);

      return sendJson(res, 201, {
        user: sanitizeUser(userRow),
        wishlist: [],
      });
    }

    // Login
    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!email || !password) {
        return sendJson(res, 400, { error: 'Preencha e-mail e senha.' });
      }

      const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!userRow || !verifyPassword(password, userRow.password_hash, userRow.password_salt)) {
        return sendJson(res, 401, { error: 'E-mail ou senha incorretos.' });
      }

      const { token } = createSession(userRow.id);
      setSessionCookie(res, token, req);

      return sendJson(res, 200, {
        user: sanitizeUser(userRow),
        wishlist: getWishlistForUser(userRow.id),
      });
    }

    // Logout
    if (method === 'POST' && pathname === '/api/auth/logout') {
      const auth = getAuthenticatedUser(req);
      if (auth) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(auth.token);
      }
      clearSessionCookie(res, req);
      return sendJson(res, 200, { ok: true });
    }

    // Atualizar perfil / endereço salvo
    if (method === 'PATCH' && pathname === '/api/auth/profile') {
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login para salvar seus dados.' });

      const body = await readJsonBody(req);
      const name = String(body.name || auth.user.name).trim();
      const rawAge = body.age !== undefined && body.age !== '' && body.age !== null ? Number(body.age) : auth.user.age;
      const age = rawAge !== null && Number.isFinite(rawAge) ? Math.round(rawAge) : null;
      const phone = String(body.phone ?? auth.user.phone).trim();
      const neighborhood = String(body.neighborhood ?? auth.user.neighborhood).trim();
      const cep = String(body.cep ?? auth.user.cep).trim();
      const city = 'São Luís — MA';
      const address = String(body.address ?? auth.user.address).trim();

      if (name.length < 2) {
        return sendJson(res, 400, { error: 'O nome precisa ter pelo menos 2 caracteres.' });
      }
      if (age !== null && (age < 12 || age > 120)) {
        return sendJson(res, 400, { error: 'Informe uma idade válida (entre 12 e 120 anos).' });
      }

      db.prepare(
        'UPDATE users SET name = ?, age = ?, phone = ?, neighborhood = ?, cep = ?, city = ?, address = ? WHERE id = ?'
      ).run(name, age, phone, neighborhood, cep, city, address, auth.user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(auth.user.id);
      return sendJson(res, 200, { user: sanitizeUser(updated) });
    }

    // Sincronizar favoritos no banco
    if (method === 'PUT' && pathname === '/api/wishlist') {
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Não autenticado.' });

      const body = await readJsonBody(req);
      const productIds = Array.isArray(body.productIds)
        ? body.productIds.map((id) => String(id)).slice(0, 60)
        : [];

      db.prepare('DELETE FROM wishlist WHERE user_id = ?').run(auth.user.id);
      const insertStmt = db.prepare(
        'INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)'
      );
      for (const pid of productIds) {
        insertStmt.run(auth.user.id, pid);
      }
      return sendJson(res, 200, { wishlist: getWishlistForUser(auth.user.id) });
    }

    // Listar pedidos do usuário logado
    if (method === 'GET' && pathname === '/api/orders') {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login para ver seus pedidos.' });

      const rows = db
        .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50')
        .all(auth.user.id);

      return sendJson(res, 200, { orders: rows.map(formatOrderRow) });
    }

    // Consultar pedido por código (usado pela página /pagamento e /pagamento-concluido)
    if (method === 'GET' && pathname.startsWith('/api/orders/')) {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login para visualizar este pedido.' });
      const orderCode = decodeURIComponent(pathname.slice('/api/orders/'.length)).trim();
      const row = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
      if (!row) return sendJson(res, 404, { error: 'Pedido não encontrado.' });
      if (row.user_id !== null && row.user_id !== auth.user.id) return sendJson(res, 403, { error: 'Sem permissão.' });
      return sendJson(res, 200, { order: formatOrderRow(row) });
    }

    // Criar link de pagamento oficial InfinitePay direto (1 clique, sem formulário intermediário)
    if (method === 'POST' && pathname === '/api/checkout/infinitepay') {
      await expireStaleOrders();
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' });
      const body = await readJsonBody(req);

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
        return sendJson(res, 400, { error: 'Sua sacola está vazia.' });
      }

      const orderCode = `NX-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;

      // Converte itens do carrinho para centavos (InfinitePay exige preço inteiro em centavos)
      const discountRatio = subtotal > 0 ? Math.max(0, Math.min(1, (subtotal - discount) / subtotal)) : 1;
      const infiniteItems = items.map((item) => {
        const qty = Math.max(1, Math.round(Number(item.quantity || 1)));
        const adjustedUnit = Math.max(1, Number(item.unitPrice || 0) * discountRatio);
        return {
          quantity: qty,
          price: Math.max(100, Math.round(adjustedUnit * 100)),
          description: `${item.name} (${item.colorName}${item.sizeLabel ? ` · ${item.sizeLabel}` : ''})`.slice(0, 120),
        };
      });

      if (shipping > 0) {
        infiniteItems.push({
          quantity: 1,
          price: Math.max(100, Math.round(shipping * 100)),
          description: 'Entrega Local São Luís — MA (Motoboy)',
        });
      }

      const siteOrigin = resolveSiteOrigin(req);
      const redirectUrl = `${siteOrigin}/pagamento-concluido?order_nsu=${encodeURIComponent(orderCode)}`;
      const webhookUrl =
        CUSTOM_WEBHOOK_URL ||
        (siteOrigin.startsWith('https://') ? `${siteOrigin}/webhook-infinitepay` : '');

      // Envia customer + address completos para a InfinitePay pular Contato e Entrega e ir direto ao Pagamento!
      const parsedAddr = splitStreetAndNumber(address);
      const cleanCep = formatCleanCep(cep);
      const ipCustomer = {
        name: customerName || 'Cliente NEX3D',
        email:
          customerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
            ? customerEmail
            : 'pedido@nex3d.com.br',
        phone_number: formatBrazilPhoneE164(customerPhone),
      };
      const ipAddress = {
        cep: cleanCep,
        street: parsedAddr.street,
        number: parsedAddr.number,
        neighborhood: neighborhood || 'Renascença',
        city: 'São Luís',
        state: 'MA',
        complement: parsedAddr.complement,
      };

      const ipPayload = {
        handle: INFINITEPAY_HANDLE,
        order_nsu: orderCode,
        redirect_url: redirectUrl,
        items: infiniteItems,
        customer: ipCustomer,
        address: ipAddress,
      };
      if (webhookUrl) {
        ipPayload.webhook_url = webhookUrl;
      }

      // Chama API oficial de Checkout Integrado da InfinitePay
      const ipResp = await fetch(INFINITEPAY_LINKS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ipPayload),
      });
      const ipData = await ipResp.json().catch(() => ({}));

      if (!ipResp.ok || !ipData.url) {
        console.error('[InfinitePay Link Error]', ipResp.status, ipData);
        return sendJson(res, 502, {
          error:
            ipData.message ||
            ipData.error ||
            'A InfinitePay não retornou o link de pagamento. Tente novamente.',
        });
      }

      const checkoutUrl = String(ipData.url);

      // Salva pedido no banco SQLite como Aguardando pagamento
      db.prepare(
        `INSERT INTO orders
          (order_code, user_id, customer_name, customer_phone, customer_email, neighborhood, cep, city, address, payment_method, payment_status, checkout_url, subtotal, discount, shipping, total, status, items_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'infinitepay', 'pending', ?, ?, ?, ?, ?, 'Pagamento em andamento', ?)`
      ).run(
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
      );

      if (auth) {
        db.prepare(
          `UPDATE users
           SET phone = CASE WHEN ? != '' THEN ? ELSE phone END,
               neighborhood = CASE WHEN ? != '' THEN ? ELSE neighborhood END,
               cep = CASE WHEN ? != '' THEN ? ELSE cep END,
               address = CASE WHEN ? != '' THEN ? ELSE address END
           WHERE id = ?`
        ).run(
          customerPhone,
          customerPhone,
          neighborhood,
          neighborhood,
          cep,
          cep,
          address,
          address,
          auth.user.id
        );
      }

      return sendJson(res, 201, {
        ok: true,
        orderCode,
        checkoutUrl,
        redirectUrl,
        webhookUrl: webhookUrl || null,
      });
    }

    // Webhook oficial da InfinitePay (POST /webhook-infinitepay ou /api/webhooks/infinitepay)
    if (
      method === 'POST' &&
      (pathname === '/webhook-infinitepay' || pathname === '/api/webhooks/infinitepay')
    ) {
      const body = await readJsonBody(req);
      const orderNsu = String(body.order_nsu || '').trim();
      const transactionNsu = String(body.transaction_nsu || '').trim();
      const invoiceSlug = String(body.invoice_slug || body.slug || '').trim();
      const captureMethod = String(body.capture_method || '').trim();
      const receiptUrl = String(body.receipt_url || '').trim();
      const paidAmount = Number(body.paid_amount || body.amount || 0);

      console.log('[NEX3D Webhook InfinitePay]', {
        orderNsu,
        transactionNsu,
        invoiceSlug,
        captureMethod,
        paidAmount,
      });

      if (!orderNsu) {
        return sendJson(res, 400, { success: false, message: 'order_nsu ausente.' });
      }

      const existing = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderNsu);
      if (!existing) {
        return sendJson(res, 400, { success: false, message: 'Pedido não encontrado.' });
      }

      // Valida com payment_check quando transaction_nsu e slug vierem no webhook (segurança extra)
      let confirmed = paidAmount > 0 && Boolean(transactionNsu);
      if (transactionNsu && invoiceSlug) {
        try {
          const check = await checkInfinitePayStatus({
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
        markOrderPaid(orderNsu, {
          transactionNsu,
          invoiceSlug,
          captureMethod,
          receiptUrl,
          paidAmount,
        });
      }

      return sendJson(res, 200, { success: true, message: null });
    }

    // Verificação automática chamada pela página /pagamento-concluido
    if (method === 'POST' && pathname === '/api/payments/verify') {
      await expireStaleOrders();
      const body = await readJsonBody(req);
      const orderNsu = String(body.order_nsu || body.orderCode || '').trim();
      const paymentIdParam = String(body.payment_id || '').trim();
      const transactionNsu = String(body.transaction_nsu || '').trim();
      const slug = String(body.slug || body.invoice_slug || '').trim();
      const captureMethod = String(body.capture_method || '').trim();
      const receiptUrl = String(body.receipt_url || '').trim();

      if (!orderNsu) {
        return sendJson(res, 400, { error: 'Código do pedido não informado.' });
      }

      const existingRow = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderNsu);
      if (!existingRow) {
        return sendJson(res, 404, { error: 'Pedido não encontrado no sistema NEX3D.' });
      }

      // Se o webhook já confirmou o pagamento automaticamente no banco, devolve confirmado na hora!
      if (existingRow.payment_status === 'paid') {
        const order = receiptUrl && !existingRow.receipt_url
          ? markOrderPaid(orderNsu, { receiptUrl, captureMethod, transactionNsu, invoiceSlug: slug })
          : formatOrderRow(existingRow);
        return sendJson(res, 200, { paid: true, canceled: false, source: 'webhook', order });
      }
      if (existingRow.payment_status === 'canceled') {
        return sendJson(res, 200, { paid: false, canceled: true, source: 'canceled', order: formatOrderRow(existingRow) });
      }

      // Se for um pedido Mercado Pago pendente, consulta diretamente a API do Mercado Pago!
      const lookupMpId =
        existingRow.mp_payment_id && !String(existingRow.mp_payment_id).startsWith('DEMO-')
          ? String(existingRow.mp_payment_id)
          : paymentIdParam;
      if (MP_ACCESS_TOKEN && lookupMpId) {
        try {
          const mpResp = await fetch(
            `${MP_API_BASE}/v1/payments/${encodeURIComponent(lookupMpId)}`,
            { headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` } }
          );
          const mpData = await mpResp.json().catch(() => ({}));
          if (mpResp.ok && mpData.status === 'approved') {
            const paidOrder = markOrderPaid(orderNsu, {
              transactionNsu: String(mpData.id),
              captureMethod: mpData.payment_type_id || existingRow.capture_method || 'pix',
              paidAmount: Math.round(Number(mpData.transaction_amount || existingRow.total) * 100),
            });
            return sendJson(res, 200, { paid: true, source: 'payment_check', order: paidOrder });
          }
        } catch (err) {
          console.error('[MP verify fallback error]', err);
        }
      } else if (MP_ACCESS_TOKEN && existingRow.payment_method === 'mercadopago' && !existingRow.mp_payment_id) {
        try {
          const searchResp = await fetch(
            `${MP_API_BASE}/v1/payments/search?external_reference=${encodeURIComponent(orderNsu)}&sort=date_created&criteria=desc&limit=1`,
            { headers: { Authorization: `Bearer ${MP_ACCESS_TOKEN}` } }
          );
          const searchData = await searchResp.json().catch(() => ({}));
          const latest = Array.isArray(searchData.results) ? searchData.results[0] : null;
          if (searchResp.ok && latest?.status === 'approved') {
            const paidOrder = markOrderPaid(orderNsu, {
              transactionNsu: String(latest.id),
              captureMethod: latest.payment_type_id || existingRow.capture_method || 'mercadopago',
              paidAmount: Math.round(Number(latest.transaction_amount || existingRow.total) * 100),
            });
            return sendJson(res, 200, { paid: true, source: 'payment_check', order: paidOrder });
          }
        } catch (err) {
          console.error('[MP search verify error]', err);
        }
      }

      // Se temos transaction_nsu e slug do retorno da InfinitePay, consulta o payment_check oficial!
      if (transactionNsu && slug) {
        try {
          const check = await checkInfinitePayStatus({
            orderNsu,
            transactionNsu,
            slug,
          });
          if (check.ok && check.data?.paid === true) {
            const paidOrder = markOrderPaid(orderNsu, {
              transactionNsu,
              invoiceSlug: slug,
              captureMethod: check.data.capture_method || captureMethod,
              receiptUrl,
              paidAmount: check.data.paid_amount || check.data.amount || 0,
            });
            return sendJson(res, 200, { paid: true, source: 'payment_check', order: paidOrder });
          }
        } catch (err) {
          console.error('[InfinitePay payment_check error]', err);
        }
      }

      return sendJson(res, 200, {
        paid: false,
        source: 'pending',
        order: formatOrderRow(existingRow),
      });
    }

    // Registrar novo pedido no banco de dados
    if (method === 'POST' && pathname === '/api/orders') {
      const auth = getAuthenticatedUser(req);
      if (!auth) return sendJson(res, 401, { error: 'Faça login ou crie sua conta NEX3D para finalizar a compra.' });
      const body = await readJsonBody(req);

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
        return sendJson(res, 400, { error: 'Dados incompletos para registrar o pedido.' });
      }

      const orderCode =
        String(body.orderCode || '').trim() ||
        `NX-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      db.prepare(
        `INSERT INTO orders
          (order_code, user_id, customer_name, customer_phone, customer_email, cep, city, address, payment_method, subtotal, discount, shipping, total, items_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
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
      );

      // Se logado e preencheu endereço/telefone, já guarda no perfil para as próximas compras
      if (auth) {
        db.prepare(
          `UPDATE users
           SET phone = CASE WHEN ? != '' THEN ? ELSE phone END,
               cep = CASE WHEN ? != '' THEN ? ELSE cep END,
               city = CASE WHEN ? != '' THEN ? ELSE city END,
               address = CASE WHEN ? != '' THEN ? ELSE address END
           WHERE id = ?`
        ).run(phoneOrEmpty(customerPhone), phoneOrEmpty(customerPhone), cep, cep, city, city, address, address, auth.user.id);
      }

      return sendJson(res, 201, {
        ok: true,
        orderCode,
        status: 'Em fila de impressão',
      });
    }

    // Em produção, serve os arquivos compilados de dist/ (com fallback SPA)
    if (
      (method === 'GET' || method === 'HEAD') &&
      !pathname.startsWith('/api/') &&
      pathname !== '/api' &&
      !pathname.startsWith('/webhook-infinitepay') &&
      fs.existsSync(DIST_DIR)
    ) {
      let decoded = '/';
      try {
        decoded = decodeURIComponent(pathname);
      } catch {
        return sendJson(res, 400, { error: 'URL inválida.' });
      }
      const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
      let filePath = path.resolve(DIST_DIR, relative);
      const insideDist = filePath === DIST_DIR || filePath.startsWith(DIST_DIR + path.sep);

      if (!insideDist || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        // Se pediu um arquivo com extensão inexistente (ex: .png/.js), retorna 404 real
        if (path.extname(relative)) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Arquivo não encontrado.');
          return;
        }
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const isHashedAsset = decoded.startsWith('/assets/') && /-[A-Za-z0-9_-]{8,}\./.test(filePath);
      const cacheControl =
        ext === '.html'
          ? 'no-cache'
          : isHashedAsset
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    return sendJson(res, 404, { error: 'Rota não encontrada.' });
  } catch (err) {
    console.error('[NEX3D API Error]', err);
    return sendJson(res, 500, { error: err?.message || 'Erro interno no servidor NEX3D.' });
  }
});

function phoneOrEmpty(val) {
  return typeof val === 'string' ? val.trim() : '';
}

server.listen(PORT, '0.0.0.0', () => {
  expireStaleOrders().catch(() => {});
  setInterval(() => {
    expireStaleOrders().catch(() => {});
  }, 60_000).unref();
  console.log(`[NEX3D API] SQLite DB ativo em ${DB_PATH}`);
  console.log(
    `[NEX3D API] Mercado Pago Checkout Transparente: ${
      MP_PUBLIC_KEY && MP_ACCESS_TOKEN ? 'ATIVO (chaves carregadas do .env)' : 'MODO DEMO (preencha .env)'
    }`
  );
  console.log(`[NEX3D API] Servidor rodando em http://127.0.0.1:${PORT}`);
});
