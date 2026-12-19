/**
 * NEX3D · Área do Colaborador (CRM) — API /api/staff/*
 * Um único arquivo usado pelo Cloudflare Worker (D1) e pelo servidor local Node (adaptador D1 em server/index.mjs).
 * Só usa Web APIs (crypto.subtle, Request/Response), por isso roda igual nos dois.
 *
 * Segurança
 * - Logins de colaborador separados das contas de cliente (tabela staff).
 * - Senha: PBKDF2-SHA256 100k + sal. Sessão: token aleatório de 32 bytes; no banco só o SHA-256 do token.
 * - Cookie nex3d_staff: HttpOnly, SameSite=Strict, Path=/api/staff, 12 h, Secure em HTTPS.
 * - Toda requisição que altera dados exige o cabeçalho X-NEX3D-Staff: 1 (bloqueia CSRF de outros sites).
 * - 5 senhas erradas em 15 min bloqueiam o login (por usuário e por IP) por 15 min.
 * - Primeiro acesso: só com a tabela staff vazia E o segredo STAFF_SETUP_TOKEN configurado pelo dono.
 * - Permissões conferidas no servidor em cada rota (o front só esconde o que o papel não pode ver).
 */

import { handleStaffSupport, staffSupportPulse } from './support.js';

const STAFF_COOKIE = 'nex3d_staff';
const STAFF_TTL_MS = 12 * 60 * 60 * 1000;
const LOCK_FAILS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const PBKDF2_ITERATIONS = 100000;
const TZ_OFFSET_MS = -3 * 60 * 60 * 1000; // São Luís (UTC−3, sem horário de verão)
const enc = new TextEncoder();

export const ROLES = {
  dono: { label: 'Dono(a)', perms: ['pedidos', 'clientes', 'suporte', 'financeiro', 'equipe'] },
  gerente: { label: 'Gerente', perms: ['pedidos', 'clientes', 'suporte', 'financeiro'] },
  atendimento: { label: 'Atendimento', perms: ['pedidos', 'clientes', 'suporte'] },
  producao: { label: 'Produção', perms: ['pedidos'] },
};

// Etapas estilo "gestor de pedidos". `cliente` = texto que o cliente vê em Minha conta.
export const STAGES = [
  { id: 'aguardando', label: 'Aguardando pagamento', cliente: '' },
  { id: 'novo', label: 'Novo', cliente: 'Pagamento confirmado · Aguardando produção' },
  { id: 'producao', label: 'Em produção', cliente: 'Em produção · Impressão 3D' },
  { id: 'acabamento', label: 'Acabamento', cliente: 'Acabamento e controle de qualidade' },
  { id: 'pronto', label: 'Pronto', cliente: 'Pronto · Embalado para entrega' },
  { id: 'entrega', label: 'Em entrega', cliente: 'Saiu para entrega' },
  { id: 'concluido', label: 'Concluído', cliente: 'Entregue' },
  { id: 'cancelado', label: 'Cancelado', cliente: 'Cancelado pela loja' },
];
const STAGE_IDS = STAGES.map((s) => s.id);
const MOVABLE = ['novo', 'producao', 'acabamento', 'pronto', 'entrega', 'concluido', 'cancelado'];

const STAGE_SQL = `CASE
  WHEN payment_status = 'canceled' THEN 'cancelado'
  WHEN payment_status = 'pending' THEN 'aguardando'
  WHEN COALESCE(production_stage, '') = '' THEN 'novo'
  ELSE production_stage END`;

// ---------------------------------------------------------------- utilidades
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
function randomHex(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return hex(b);
}
async function sha256Hex(text) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))));
}
async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2$${hex(new Uint8Array(bits))}`;
}
function sameText(a, b) {
  const x = enc.encode(String(a));
  const y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
async function checkPassword(password, row) {
  if (!row || !String(row.password_hash || '').startsWith('pbkdf2$')) return false;
  return sameText(await pbkdf2(password, row.password_salt), row.password_hash);
}

function json(payload, status = 200, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new HttpError(status, message);
};

async function body(request) {
  const text = await request.text();
  if (text.length > 64 * 1024) fail(413, 'Dados grandes demais.');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return fail(400, 'JSON inválido.');
  }
}
function cookies(request) {
  const out = {};
  for (const part of String(request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > -1) {
      try {
        out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
      }
    }
  }
  return out;
}
function isHttps(request, url) {
  const proto = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim();
  return proto === 'https' || url.protocol === 'https:';
}
function cookie(token, maxAgeSec, secure) {
  return `${STAFF_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/api/staff; Max-Age=${maxAgeSec}; SameSite=Strict${secure ? '; Secure' : ''}`;
}
function clientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    String(request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    'local'
  ).slice(0, 64);
}
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const money = (v) => Math.round(Number(v || 0) * 100) / 100;
const digits = (v) => String(v || '').replace(/\D/g, '');

function sqlMs(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  const iso = s.includes('T') ? (/(Z|[+-]\d{2}:?\d{2})$/.test(s) ? s : `${s}Z`) : `${s.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}
const localDay = (ms) => new Date(ms + TZ_OFFSET_MS).toISOString().slice(0, 10);
const todayLocal = () => localDay(Date.now());
function dayStartUtcMs(day) {
  return Date.parse(`${day}T00:00:00Z`) - TZ_OFFSET_MS;
}
function addDays(day, n) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}
const validDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && Number.isFinite(Date.parse(`${d}T00:00:00Z`));

function parseItems(raw) {
  try {
    const items = JSON.parse(raw || '[]');
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}
function customerKey(r) {
  if (r.user_id !== null && r.user_id !== undefined && r.user_id !== '') return `u${r.user_id}`;
  const d = digits(r.customer_phone);
  if (d.length >= 8) return `p${d}`;
  return `e${String(r.customer_email || r.customer_name || 'anonimo').toLowerCase()}`;
}
const stageLabel = (id) => (STAGES.find((s) => s.id === id) || STAGES[1]).label;

// ---------------------------------------------------------------- esquema
let schemaPromise = null;
export function ensureStaffSchema(db) {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await db.batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS staff (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          login TEXT NOT NULL UNIQUE COLLATE NOCASE,
          role TEXT NOT NULL DEFAULT 'atendimento',
          password_hash TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          active INTEGER NOT NULL DEFAULT 1,
          must_change_password INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_login_at TEXT
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS staff_sessions (
          token_hash TEXT PRIMARY KEY,
          staff_id INTEGER NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          expires_at INTEGER NOT NULL,
          ip TEXT DEFAULT '',
          user_agent TEXT DEFAULT '',
          FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS staff_login_attempts (
          key TEXT PRIMARY KEY,
          fails INTEGER NOT NULL DEFAULT 0,
          first_fail_at INTEGER NOT NULL,
          locked_until INTEGER NOT NULL DEFAULT 0
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS order_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id INTEGER NOT NULL,
          staff_id INTEGER,
          staff_name TEXT DEFAULT '',
          kind TEXT NOT NULL,
          from_stage TEXT DEFAULT '',
          to_stage TEXT DEFAULT '',
          note TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id)'),
        db.prepare(`CREATE TABLE IF NOT EXISTS cash_entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          kind TEXT NOT NULL,
          category TEXT NOT NULL,
          description TEXT DEFAULT '',
          amount REAL NOT NULL,
          entry_date TEXT NOT NULL,
          staff_id INTEGER,
          staff_name TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_cash_entries_date ON cash_entries(entry_date)'),
        db.prepare(`CREATE TABLE IF NOT EXISTS customer_notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          customer_key TEXT NOT NULL,
          note TEXT NOT NULL,
          staff_id INTEGER,
          staff_name TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`),
        db.prepare(`CREATE TABLE IF NOT EXISTS staff_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`),
        db.prepare(`CREATE TABLE IF NOT EXISTS staff_audit (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          staff_id INTEGER,
          staff_name TEXT DEFAULT '',
          action TEXT NOT NULL,
          detail TEXT DEFAULT '',
          ip TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`),
      ]);
      const { results } = await db.prepare('PRAGMA table_info(orders)').all();
      const have = new Set((results || []).map((c) => c.name));
      const extra = {
        neighborhood: "TEXT DEFAULT ''",
        production_stage: "TEXT DEFAULT ''",
        staff_notes: "TEXT DEFAULT ''",
        stage_updated_at: 'TEXT',
      };
      for (const [col, def] of Object.entries(extra)) {
        if (!have.has(col)) await db.prepare(`ALTER TABLE orders ADD COLUMN ${col} ${def}`).run();
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

// ---------------------------------------------------------------- sessão e permissões
async function audit(db, staff, action, detail = '', ip = '') {
  await db
    .prepare('INSERT INTO staff_audit (staff_id, staff_name, action, detail, ip) VALUES (?, ?, ?, ?, ?)')
    .bind(staff?.id ?? null, staff?.name || '', action, str(detail, 500), ip)
    .run();
}
function publicStaff(row) {
  const role = ROLES[row.role] ? row.role : 'atendimento';
  return {
    id: row.id,
    name: row.name,
    login: row.login,
    role,
    roleLabel: ROLES[role].label,
    perms: ROLES[role].perms,
    active: Boolean(row.active),
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
}
async function currentStaff(db, request) {
  const token = cookies(request)[STAFF_COOKIE];
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT st.*, ss.expires_at FROM staff_sessions ss JOIN staff st ON st.id = ss.staff_id
       WHERE ss.token_hash = ? AND st.active = 1`
    )
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await db.prepare('DELETE FROM staff_sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return { ...publicStaff(row), tokenHash };
}
function need(staff, perm) {
  if (!staff) fail(401, 'Sua sessão expirou. Entre de novo.');
  if (staff.mustChangePassword && perm !== 'self') fail(403, 'Troque sua senha temporária para continuar.');
  if (perm !== 'self' && !staff.perms.includes(perm)) fail(403, 'Seu perfil não tem acesso a esta área.');
}

async function lockState(db, key) {
  const row = await db.prepare('SELECT * FROM staff_login_attempts WHERE key = ?').bind(key).first();
  return row && Number(row.locked_until) > Date.now() ? Number(row.locked_until) : 0;
}
async function registerFail(db, key) {
  const now = Date.now();
  const row = await db.prepare('SELECT * FROM staff_login_attempts WHERE key = ?').bind(key).first();
  if (!row || now - Number(row.first_fail_at) > LOCK_WINDOW_MS) {
    await db
      .prepare(
        `INSERT INTO staff_login_attempts (key, fails, first_fail_at, locked_until) VALUES (?, 1, ?, 0)
         ON CONFLICT(key) DO UPDATE SET fails = 1, first_fail_at = excluded.first_fail_at, locked_until = 0`
      )
      .bind(key, now)
      .run();
    return;
  }
  const fails = Number(row.fails) + 1;
  await db
    .prepare('UPDATE staff_login_attempts SET fails = ?, locked_until = ? WHERE key = ?')
    .bind(fails, fails >= LOCK_FAILS ? now + LOCK_WINDOW_MS : 0, key)
    .run();
}
async function startSession(db, staffId, request) {
  const token = randomHex(32);
  await db.prepare('DELETE FROM staff_sessions WHERE expires_at < ?').bind(Date.now()).run();
  await db
    .prepare('INSERT INTO staff_sessions (token_hash, staff_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256Hex(token), staffId, Date.now() + STAFF_TTL_MS, clientIp(request), str(request.headers.get('user-agent'), 200))
    .run();
  await db.prepare("UPDATE staff SET last_login_at = datetime('now') WHERE id = ?").bind(staffId).run();
  return token;
}
function validatePassword(p) {
  const s = String(p || '');
  if (s.length < 8) fail(400, 'A senha precisa ter pelo menos 8 caracteres.');
  if (s.length > 128) fail(400, 'Senha longa demais.');
  if (!/[a-zA-Z]/.test(s) || !/\d/.test(s)) fail(400, 'Use letras e números na senha.');
  return s;
}
function validateLogin(l) {
  const s = str(l, 60).toLowerCase();
  if (!/^[a-z0-9._@-]{3,60}$/.test(s)) fail(400, 'Login: 3 a 60 caracteres, só letras, números, ponto, @, - e _.');
  return s;
}

// ---------------------------------------------------------------- pedidos
const ORDER_COLS = `id, order_code, user_id, customer_name, customer_phone, customer_email, neighborhood, cep, city, address,
  payment_method, capture_method, payment_status, transaction_nsu, receipt_url, mp_payment_id, paid_amount, paid_at,
  subtotal, discount, shipping, total, status, items_json, created_at, staff_notes, stage_updated_at, ${STAGE_SQL} AS stage`;

function staffOrder(r, full = false) {
  const items = parseItems(r.items_json);
  const qty = items.reduce((s, it) => s + Number(it.quantity || 1), 0);
  const base = {
    id: r.id,
    code: r.order_code,
    stage: r.stage,
    stageLabel: stageLabel(r.stage),
    paymentStatus: r.payment_status || 'pending',
    paymentMethod: r.capture_method || r.payment_method || '',
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    customerKey: customerKey(r),
    neighborhood: r.neighborhood || '',
    city: r.city || 'São Luís — MA',
    total: money(r.total),
    itemsCount: qty,
    itemsPreview: items.slice(0, 3).map((it) => ({ name: it.name, quantity: Number(it.quantity || 1), image: it.image || '', colorHex: it.colorHex || '' })),
    hasCustomQuote: items.some((it) => it.isCustomQuote),
    createdAt: r.created_at,
    paidAt: r.paid_at || null,
    stageUpdatedAt: r.stage_updated_at || null,
  };
  if (!full) return base;
  return {
    ...base,
    customerEmail: r.customer_email || '',
    cep: r.cep || '',
    address: r.address || '',
    transactionNsu: r.transaction_nsu || '',
    receiptUrl: /^https:\/\//i.test(r.receipt_url || '') ? r.receipt_url : '',
    mpPaymentId: r.mp_payment_id || '',
    subtotal: money(r.subtotal),
    discount: money(r.discount),
    shipping: money(r.shipping),
    customerStatus: r.status || '',
    staffNotes: r.staff_notes || '',
    items: items.map((it) => ({
      name: str(it.name, 160),
      sku: str(it.sku, 60),
      image: str(it.image, 300),
      quantity: Number(it.quantity || 1),
      unitPrice: money(it.unitPrice),
      colorName: str(it.colorName, 60),
      colorHex: str(it.colorHex, 16),
      sizeLabel: str(it.sizeLabel, 80),
      finishLabel: str(it.finishLabel, 80),
      material: str(it.material, 60),
      isCustomQuote: Boolean(it.isCustomQuote),
      customSpecs: str(it.customSpecs, 2000),
    })),
  };
}
async function orderByCode(db, code) {
  const row = await db.prepare(`SELECT ${ORDER_COLS} FROM orders WHERE order_code = ?`).bind(str(code, 40)).first();
  if (!row) fail(404, 'Pedido não encontrado.');
  return row;
}
async function stageCounts(db) {
  const { results } = await db.prepare(`SELECT ${STAGE_SQL} AS stage, COUNT(*) AS c FROM orders GROUP BY 1`).all();
  const counts = Object.fromEntries(STAGE_IDS.map((s) => [s, 0]));
  for (const r of results || []) counts[r.stage] = Number(r.c || 0);
  return counts;
}

// ---------------------------------------------------------------- financeiro
async function settings(db) {
  const { results } = await db.prepare('SELECT key, value FROM staff_settings').all();
  const map = Object.fromEntries((results || []).map((r) => [r.key, r.value]));
  return {
    gatewayFeePercent: Math.min(20, Math.max(0, Number(map.gateway_fee_percent || 0))),
    monthlyGoal: Math.max(0, Number(map.monthly_goal || 0)),
  };
}
async function finance(db, from, to) {
  const fromMs = dayStartUtcMs(from);
  const toMs = dayStartUtcMs(addDays(to, 1));
  const cfg = await settings(db);
  // margem de 2 dias na consulta por texto; o recorte exato é feito em JS com o fuso de São Luís
  const fromSql = new Date(fromMs - 2 * 86400000).toISOString().slice(0, 19).replace('T', ' ');
  const { results: rows } = await db
    .prepare(`SELECT ${ORDER_COLS} FROM orders WHERE payment_status = 'paid' AND COALESCE(paid_at, created_at) >= ? ORDER BY id DESC LIMIT 5000`)
    .bind(fromSql)
    .all();
  const { results: entries } = await db
    .prepare('SELECT * FROM cash_entries WHERE entry_date >= ? AND entry_date <= ? ORDER BY entry_date DESC, id DESC LIMIT 2000')
    .bind(from, to)
    .all();
  const { results: pend } = await db
    .prepare("SELECT COUNT(*) AS c, COALESCE(SUM(total), 0) AS v FROM orders WHERE payment_status = 'pending'")
    .all();

  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const daily = Object.fromEntries(days.map((d) => [d, { date: d, pedidos: 0, entradas: 0, saidas: 0 }]));
  const byPayment = {};
  const products = {};
  let bruto = 0;
  let pagos = 0;
  let canceladosValor = 0;
  let cancelados = 0;
  const paidList = [];
  for (const r of rows || []) {
    const ms = sqlMs(r.paid_at || r.created_at);
    if (ms < fromMs || ms >= toMs) continue;
    if (r.stage === 'cancelado') {
      cancelados += 1;
      canceladosValor += Number(r.total || 0);
      continue;
    }
    const v = Number(r.total || 0);
    const day = localDay(ms);
    bruto += v;
    pagos += 1;
    if (daily[day]) {
      daily[day].pedidos += 1;
      daily[day].entradas += v * (1 - cfg.gatewayFeePercent / 100);
    }
    const m = r.capture_method || r.payment_method || 'outro';
    byPayment[m] = byPayment[m] || { method: m, total: 0, count: 0 };
    byPayment[m].total += v;
    byPayment[m].count += 1;
    for (const it of parseItems(r.items_json)) {
      const k = str(it.name, 160) || 'Item';
      products[k] = products[k] || { name: k, qty: 0, total: 0, image: str(it.image, 300) };
      products[k].qty += Number(it.quantity || 1);
      products[k].total += Number(it.unitPrice || 0) * Number(it.quantity || 1);
    }
    if (paidList.length < 150) {
      paidList.push({ code: r.order_code, customerName: r.customer_name, total: money(v), method: m, paidAt: r.paid_at || r.created_at, stage: r.stage });
    }
  }
  let entradasManuais = 0;
  let saidas = 0;
  const bySaida = {};
  for (const e of entries || []) {
    const v = Number(e.amount || 0);
    if (e.kind === 'entrada') {
      entradasManuais += v;
      if (daily[e.entry_date]) daily[e.entry_date].entradas += v;
    } else {
      saidas += v;
      if (daily[e.entry_date]) daily[e.entry_date].saidas += v;
      bySaida[e.category] = (bySaida[e.category] || 0) + v;
    }
  }
  const taxas = (bruto * cfg.gatewayFeePercent) / 100;
  let acumulado = 0;
  const serie = days.map((d) => {
    const x = daily[d];
    acumulado += x.entradas - x.saidas;
    return { date: d, pedidos: x.pedidos, entradas: money(x.entradas), saidas: money(x.saidas), saldo: money(x.entradas - x.saidas), acumulado: money(acumulado) };
  });
  return {
    from,
    to,
    settings: cfg,
    totals: {
      pedidosPagos: pagos,
      bruto: money(bruto),
      taxasEstimadas: money(taxas),
      liquidoPedidos: money(bruto - taxas),
      entradasManuais: money(entradasManuais),
      saidas: money(saidas),
      saldo: money(bruto - taxas + entradasManuais - saidas),
      ticketMedio: money(pagos ? bruto / pagos : 0),
      cancelados,
      valorCancelado: money(canceladosValor),
      aReceberQtd: Number(pend?.[0]?.c || 0),
      aReceberValor: money(pend?.[0]?.v || 0),
    },
    daily: serie,
    byPayment: Object.values(byPayment).map((p) => ({ ...p, total: money(p.total) })).sort((a, b) => b.total - a.total),
    bySaidaCategory: Object.entries(bySaida).map(([category, total]) => ({ category, total: money(total) })).sort((a, b) => b.total - a.total),
    topProducts: Object.values(products).map((p) => ({ ...p, total: money(p.total) })).sort((a, b) => b.qty - a.qty).slice(0, 8),
    entries: (entries || []).map((e) => ({ id: e.id, kind: e.kind, category: e.category, description: e.description || '', amount: money(e.amount), date: e.entry_date, staffName: e.staff_name || '', createdAt: e.created_at })),
    paidOrders: paidList,
  };
}

// ---------------------------------------------------------------- clientes
async function customers(db) {
  const { results: rows } = await db
    .prepare(
      `SELECT id, order_code, user_id, customer_name, customer_phone, customer_email, neighborhood, cep, city, address,
        payment_status, total, created_at, paid_at, ${STAGE_SQL} AS stage FROM orders ORDER BY id DESC LIMIT 5000`
    )
    .all();
  const { results: users } = await db
    .prepare('SELECT id, name, email, phone, neighborhood, cep, city, address, created_at FROM users ORDER BY id DESC LIMIT 5000')
    .all();
  const map = new Map();
  const get = (key) => {
    if (!map.has(key)) {
      map.set(key, { key, name: '', phone: '', email: '', neighborhood: '', city: '', address: '', cep: '', registeredAt: null, hasAccount: false, orders: [], pedidos: 0, gasto: 0, pendentes: 0, primeiro: null, ultimo: null });
    }
    return map.get(key);
  };
  for (const u of users || []) {
    const c = get(`u${u.id}`);
    Object.assign(c, { name: u.name, phone: u.phone || '', email: u.email || '', neighborhood: u.neighborhood || '', city: u.city || '', address: u.address || '', cep: u.cep || '', registeredAt: u.created_at, hasAccount: true });
  }
  for (const r of rows || []) {
    const c = get(customerKey(r));
    if (!c.name) Object.assign(c, { name: r.customer_name, phone: r.customer_phone || '', email: r.customer_email || '' });
    if (!c.phone && r.customer_phone) c.phone = r.customer_phone;
    if (!c.neighborhood && r.neighborhood) c.neighborhood = r.neighborhood;
    if (!c.address && r.address) Object.assign(c, { address: r.address, cep: r.cep || '', city: r.city || '' });
    c.orders.push({ code: r.order_code, total: money(r.total), stage: r.stage, stageLabel: stageLabel(r.stage), createdAt: r.created_at, paymentStatus: r.payment_status });
    if (r.payment_status === 'paid' && r.stage !== 'cancelado') {
      c.pedidos += 1;
      c.gasto += Number(r.total || 0);
      const ms = sqlMs(r.paid_at || r.created_at);
      if (!c.primeiro || ms < c.primeiro) c.primeiro = ms;
      if (!c.ultimo || ms > c.ultimo) c.ultimo = ms;
    } else if (r.payment_status === 'pending') c.pendentes += 1;
  }
  const now = Date.now();
  return [...map.values()].map((c) => {
    let segment = 'Sem compra';
    if (c.pedidos > 0) {
      if (now - c.ultimo > 90 * 86400000) segment = 'Inativo';
      else if (c.gasto >= 500 || c.pedidos >= 4) segment = 'VIP';
      else if (c.pedidos >= 2) segment = 'Recorrente';
      else segment = 'Novo';
    }
    return {
      ...c,
      gasto: money(c.gasto),
      ticketMedio: money(c.pedidos ? c.gasto / c.pedidos : 0),
      primeiro: c.primeiro ? new Date(c.primeiro).toISOString() : null,
      ultimo: c.ultimo ? new Date(c.ultimo).toISOString() : null,
      segment,
    };
  });
}

// ---------------------------------------------------------------- roteador
/**
 * Responde /api/staff/*. Retorna null para outras rotas.
 * @param {Request} request
 * @param {*} db  binding D1 (ou adaptador compatível)
 * @param {Record<string,string>} env  STAFF_SETUP_TOKEN
 */
export async function handleStaffApi(request, db, env = {}) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  if (!path.startsWith('/api/staff')) return null;
  const method = request.method || 'GET';
  const secure = isHttps(request, url);
  const ip = clientIp(request);

  try {
    await ensureStaffSchema(db);
    if (method !== 'GET' && request.headers.get('x-nex3d-staff') !== '1') fail(403, 'Requisição recusada.');

    // ---- público: estado do primeiro acesso
    if (method === 'GET' && path === '/api/staff/state') {
      const row = await db.prepare('SELECT COUNT(*) AS c FROM staff').first();
      const setupToken = String(env.STAFF_SETUP_TOKEN || '');
      return json({ setupRequired: Number(row?.c || 0) === 0, setupEnabled: setupToken.length >= 12 });
    }

    if (method === 'POST' && path === '/api/staff/setup') {
      const b = await body(request);
      const lockKey = `setup:${ip}`;
      if (await lockState(db, lockKey)) fail(429, 'Muitas tentativas. Aguarde 15 minutos.');
      const row = await db.prepare('SELECT COUNT(*) AS c FROM staff').first();
      if (Number(row?.c || 0) > 0) fail(403, 'O primeiro acesso já foi feito. Entre com seu login.');
      const setupToken = String(env.STAFF_SETUP_TOKEN || '');
      if (setupToken.length < 12) fail(503, 'Primeiro acesso desativado: configure o segredo STAFF_SETUP_TOKEN no servidor.');
      if (!sameText(String(b.setupToken || ''), setupToken)) {
        await registerFail(db, lockKey);
        fail(401, 'Código de primeiro acesso incorreto.');
      }
      const name = str(b.name, 80);
      if (name.length < 2) fail(400, 'Informe seu nome.');
      const login = validateLogin(b.login);
      const password = validatePassword(b.password);
      const salt = randomHex(16);
      const res = await db
        .prepare("INSERT INTO staff (name, login, role, password_hash, password_salt) VALUES (?, ?, 'dono', ?, ?)")
        .bind(name, login, await pbkdf2(password, salt), salt)
        .run();
      const id = Number(res?.meta?.last_row_id);
      const token = await startSession(db, id, request);
      await audit(db, { id, name }, 'primeiro_acesso', `login ${login}`, ip);
      const me = await db.prepare('SELECT * FROM staff WHERE id = ?').bind(id).first();
      return json({ staff: publicStaff(me) }, 201, { 'Set-Cookie': cookie(token, STAFF_TTL_MS / 1000, secure) });
    }

    if (method === 'POST' && path === '/api/staff/login') {
      const b = await body(request);
      const login = str(b.login, 60).toLowerCase();
      const password = String(b.password || '');
      const keys = [`login:${login}`, `ip:${ip}`];
      for (const k of keys) if (await lockState(db, k)) fail(429, 'Muitas tentativas erradas. Aguarde 15 minutos e tente de novo.');
      const row = login ? await db.prepare('SELECT * FROM staff WHERE login = ?').bind(login).first() : null;
      const ok = row && Number(row.active) === 1 && (await checkPassword(password, row));
      if (!ok) {
        for (const k of keys) await registerFail(db, k);
        await audit(db, row ? { id: row.id, name: row.name } : null, 'login_falhou', `login ${login}`, ip);
        fail(401, 'Login ou senha incorretos.');
      }
      for (const k of keys) await db.prepare('DELETE FROM staff_login_attempts WHERE key = ?').bind(k).run();
      const token = await startSession(db, row.id, request);
      await audit(db, row, 'login', '', ip);
      return json({ staff: publicStaff(row) }, 200, { 'Set-Cookie': cookie(token, STAFF_TTL_MS / 1000, secure) });
    }

    const me = await currentStaff(db, request);

    if (method === 'POST' && path === '/api/staff/logout') {
      if (me) await db.prepare('DELETE FROM staff_sessions WHERE token_hash = ?').bind(me.tokenHash).run();
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0, secure) });
    }

    if (method === 'GET' && path === '/api/staff/me') {
      if (!me) return json({ staff: null, stages: STAGES, roles: ROLES });
      const { tokenHash, ...staff } = me;
      return json({ staff, stages: STAGES, roles: ROLES });
    }

    if (method === 'POST' && path === '/api/staff/me/password') {
      need(me, 'self');
      const b = await body(request);
      const row = await db.prepare('SELECT * FROM staff WHERE id = ?').bind(me.id).first();
      if (!(await checkPassword(String(b.current || ''), row))) fail(401, 'Senha atual incorreta.');
      const next = validatePassword(b.next);
      if (next === String(b.current || '')) fail(400, 'A nova senha precisa ser diferente da atual.');
      const salt = randomHex(16);
      await db
        .prepare('UPDATE staff SET password_hash = ?, password_salt = ?, must_change_password = 0 WHERE id = ?')
        .bind(await pbkdf2(next, salt), salt, me.id)
        .run();
      await db.prepare('DELETE FROM staff_sessions WHERE staff_id = ? AND token_hash != ?').bind(me.id, me.tokenHash).run();
      await audit(db, me, 'trocou_senha', '', ip);
      return json({ ok: true });
    }

    // ---- alerta de pedido novo (consulta leve a cada 15 s)
    if (method === 'GET' && path === '/api/staff/pulse') {
      need(me, 'pedidos');
      const counts = await stageCounts(db);
      const last = await db
        .prepare(`SELECT ${ORDER_COLS} FROM orders WHERE payment_status = 'paid' AND COALESCE(production_stage, '') = '' ORDER BY id DESC LIMIT 1`)
        .first();
      const out = { counts, latestNovo: last ? staffOrder(last) : null, serverTime: new Date().toISOString() };
      if (me.perms.includes('suporte')) out.support = await staffSupportPulse(db);
      return json(out);
    }

    // ---- suporte ao cliente (chamados) — worker/support.js
    if (path === '/api/staff/support' || path.startsWith('/api/staff/support/')) {
      need(me, 'suporte');
      const res = await handleStaffSupport(request, db, path, method, me, (action, detail) => audit(db, me, action, detail, ip));
      if (res) return res;
    }

    // ---- início
    if (method === 'GET' && path === '/api/staff/overview') {
      need(me, 'pedidos');
      const counts = await stageCounts(db);
      const { results: recent } = await db.prepare(`SELECT ${ORDER_COLS} FROM orders ORDER BY id DESC LIMIT 8`).all();
      const limite = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 19).replace('T', ' ');
      const { results: late } = await db
        .prepare(
          `SELECT ${ORDER_COLS} FROM orders WHERE payment_status = 'paid'
           AND COALESCE(production_stage, '') IN ('', 'producao', 'acabamento') AND COALESCE(paid_at, created_at) < ?
           ORDER BY id ASC LIMIT 20`
        )
        .bind(limite)
        .all();
      const out = { counts, recent: (recent || []).map((r) => staffOrder(r)), late: (late || []).map((r) => staffOrder(r)) };
      if (me.perms.includes('financeiro')) {
        const hoje = todayLocal();
        const mesIni = `${hoje.slice(0, 8)}01`;
        const f = await finance(db, addDays(hoje, -29) < mesIni ? addDays(hoje, -29) : mesIni, hoje);
        const sum = (from) => f.daily.filter((d) => d.date >= from).reduce((s, d) => ({ entradas: s.entradas + d.entradas, saidas: s.saidas + d.saidas, pedidos: s.pedidos + d.pedidos }), { entradas: 0, saidas: 0, pedidos: 0 });
        out.finance = {
          hoje: sum(hoje),
          semana: sum(addDays(hoje, -6)),
          mes: sum(mesIni),
          ultimos30: f.daily.filter((d) => d.date >= addDays(hoje, -29)),
          ticketMedio: f.totals.ticketMedio,
          aReceberQtd: f.totals.aReceberQtd,
          aReceberValor: f.totals.aReceberValor,
          topProducts: f.topProducts.slice(0, 5),
          monthlyGoal: f.settings.monthlyGoal,
        };
      }
      return json(out);
    }

    // ---- pedidos
    if (method === 'GET' && path === '/api/staff/orders') {
      need(me, 'pedidos');
      const stage = str(url.searchParams.get('stage'), 20);
      const q = str(url.searchParams.get('q'), 80);
      const where = [];
      const args = [];
      if (stage && stage !== 'todos') {
        if (!STAGE_IDS.includes(stage)) fail(400, 'Etapa inválida.');
        where.push(`${STAGE_SQL} = ?`);
        args.push(stage);
      }
      if (q) {
        where.push('(order_code LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR customer_email LIKE ?)');
        const like = `%${q.replace(/[%_]/g, '')}%`;
        args.push(like, like, like, like);
      }
      const order = stage === 'concluido' || stage === 'cancelado' || stage === 'todos' || !stage ? 'id DESC' : 'id ASC';
      const { results } = await db
        .prepare(`SELECT ${ORDER_COLS} FROM orders ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT 200`)
        .bind(...args)
        .all();
      return json({ orders: (results || []).map((r) => staffOrder(r)), counts: await stageCounts(db) });
    }

    const mOrder = path.match(/^\/api\/staff\/orders\/([^/]+)(?:\/(stage|note))?$/);
    if (mOrder) {
      need(me, 'pedidos');
      const row = await orderByCode(db, decodeURIComponent(mOrder[1]));
      if (method === 'GET' && !mOrder[2]) {
        const { results: events } = await db
          .prepare('SELECT * FROM order_events WHERE order_id = ? ORDER BY id ASC')
          .bind(row.id)
          .all();
        const key = customerKey(row);
        let history = null;
        if (me.perms.includes('clientes')) {
          const c = (await customers(db)).find((x) => x.key === key);
          if (c) history = { key, pedidos: c.pedidos, gasto: c.gasto, segment: c.segment, primeiro: c.primeiro };
        }
        return json({
          order: staffOrder(row, true),
          events: (events || []).map((e) => ({ id: e.id, kind: e.kind, from: e.from_stage, to: e.to_stage, note: e.note || '', staffName: e.staff_name || '', createdAt: e.created_at })),
          customer: history,
        });
      }
      if (method === 'POST' && mOrder[2] === 'stage') {
        const b = await body(request);
        const to = str(b.to, 20);
        const note = str(b.note, 500);
        if (!MOVABLE.includes(to)) fail(400, 'Etapa inválida.');
        if (row.stage === 'aguardando') fail(409, 'Este pedido ainda não foi pago. Ele entra na fila quando o pagamento for confirmado.');
        if (row.payment_status === 'canceled') fail(409, 'Pedido cancelado pelo pagamento não pode ser movido.');
        if (row.stage === 'cancelado' && !['dono', 'gerente'].includes(me.role)) fail(403, 'Só dono ou gerente reabre pedido cancelado.');
        if (to === 'cancelado' && note.length < 3) fail(400, 'Escreva o motivo do cancelamento.');
        if (to === row.stage) return json({ ok: true });
        const label = STAGES.find((s) => s.id === to).cliente;
        await db
          .prepare("UPDATE orders SET production_stage = ?, status = ?, stage_updated_at = datetime('now') WHERE id = ?")
          .bind(to, label, row.id)
          .run();
        await db
          .prepare('INSERT INTO order_events (order_id, staff_id, staff_name, kind, from_stage, to_stage, note) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(row.id, me.id, me.name, 'etapa', row.stage, to, note)
          .run();
        await audit(db, me, 'pedido_etapa', `${row.order_code}: ${row.stage} → ${to}${note ? ` (${note})` : ''}`, ip);
        return json({ ok: true, order: staffOrder(await orderByCode(db, row.order_code), true) });
      }
      if (method === 'POST' && mOrder[2] === 'note') {
        const b = await body(request);
        const note = str(b.note, 1000);
        if (!note) fail(400, 'Escreva a observação.');
        await db.prepare('UPDATE orders SET staff_notes = ? WHERE id = ?').bind(note, row.id).run();
        await db
          .prepare("INSERT INTO order_events (order_id, staff_id, staff_name, kind, note) VALUES (?, ?, ?, 'nota', ?)")
          .bind(row.id, me.id, me.name, note)
          .run();
        return json({ ok: true });
      }
      fail(405, 'Método não permitido.');
    }

    // ---- financeiro
    if (method === 'GET' && path === '/api/staff/finance') {
      need(me, 'financeiro');
      const hoje = todayLocal();
      const from = validDay(url.searchParams.get('from')) ? url.searchParams.get('from') : addDays(hoje, -29);
      let to = validDay(url.searchParams.get('to')) ? url.searchParams.get('to') : hoje;
      if (to < from) fail(400, 'Período inválido.');
      if (addDays(from, 400) < to) to = addDays(from, 400);
      return json(await finance(db, from, to));
    }
    if (method === 'POST' && path === '/api/staff/finance/entries') {
      need(me, 'financeiro');
      const b = await body(request);
      const kind = b.kind === 'entrada' ? 'entrada' : b.kind === 'saida' ? 'saida' : fail(400, 'Tipo inválido.');
      const category = str(b.category, 40);
      const amount = money(b.amount);
      const date = validDay(b.date) ? b.date : todayLocal();
      if (!category) fail(400, 'Escolha a categoria.');
      if (!(amount > 0) || amount > 1e7) fail(400, 'Valor inválido.');
      const res = await db
        .prepare('INSERT INTO cash_entries (kind, category, description, amount, entry_date, staff_id, staff_name) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(kind, category, str(b.description, 200), amount, date, me.id, me.name)
        .run();
      await audit(db, me, 'caixa_lancamento', `${kind} ${category} R$ ${amount.toFixed(2)} em ${date}`, ip);
      return json({ ok: true, id: Number(res?.meta?.last_row_id) }, 201);
    }
    const mEntry = path.match(/^\/api\/staff\/finance\/entries\/(\d+)$/);
    if (mEntry && method === 'DELETE') {
      need(me, 'financeiro');
      const e = await db.prepare('SELECT * FROM cash_entries WHERE id = ?').bind(Number(mEntry[1])).first();
      if (!e) fail(404, 'Lançamento não encontrado.');
      await db.prepare('DELETE FROM cash_entries WHERE id = ?').bind(e.id).run();
      await audit(db, me, 'caixa_excluiu', `${e.kind} ${e.category} R$ ${Number(e.amount).toFixed(2)} em ${e.entry_date}`, ip);
      return json({ ok: true });
    }
    if (method === 'PATCH' && path === '/api/staff/settings') {
      need(me, 'financeiro');
      if (me.role !== 'dono') fail(403, 'Só o dono altera as configurações.');
      const b = await body(request);
      const upd = [];
      if (b.gatewayFeePercent !== undefined) {
        const v = Number(b.gatewayFeePercent);
        if (!(v >= 0 && v <= 20)) fail(400, 'Taxa entre 0 e 20%.');
        upd.push(['gateway_fee_percent', String(v)]);
      }
      if (b.monthlyGoal !== undefined) {
        const v = Number(b.monthlyGoal);
        if (!(v >= 0 && v <= 1e8)) fail(400, 'Meta inválida.');
        upd.push(['monthly_goal', String(v)]);
      }
      for (const [k, v] of upd) {
        await db.prepare('INSERT INTO staff_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v).run();
      }
      await audit(db, me, 'configuracoes', upd.map(([k, v]) => `${k}=${v}`).join(', '), ip);
      return json({ settings: await settings(db) });
    }

    // ---- clientes
    if (method === 'GET' && path === '/api/staff/customers') {
      need(me, 'clientes');
      const q = str(url.searchParams.get('q'), 80).toLowerCase();
      let list = await customers(db);
      if (q) {
        const qd = digits(q);
        list = list.filter((c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd)) || c.neighborhood.toLowerCase().includes(q));
      }
      list.sort((a, b) => b.gasto - a.gasto || String(b.ultimo || b.registeredAt || '').localeCompare(String(a.ultimo || a.registeredAt || '')));
      const segs = {};
      for (const c of list) segs[c.segment] = (segs[c.segment] || 0) + 1;
      return json({ customers: list.slice(0, 500).map(({ orders, ...c }) => ({ ...c, ordersCount: orders.length })), segments: segs, total: list.length });
    }
    const mCust = path.match(/^\/api\/staff\/customers\/([^/]+)(\/notes)?$/);
    if (mCust) {
      need(me, 'clientes');
      const key = decodeURIComponent(mCust[1]);
      if (method === 'POST' && mCust[2]) {
        const b = await body(request);
        const note = str(b.note, 1000);
        if (!note) fail(400, 'Escreva a anotação.');
        await db.prepare('INSERT INTO customer_notes (customer_key, note, staff_id, staff_name) VALUES (?, ?, ?, ?)').bind(key, note, me.id, me.name).run();
        return json({ ok: true }, 201);
      }
      if (method === 'GET' && !mCust[2]) {
        const c = (await customers(db)).find((x) => x.key === key);
        if (!c) fail(404, 'Cliente não encontrado.');
        const { results: notes } = await db.prepare('SELECT * FROM customer_notes WHERE customer_key = ? ORDER BY id DESC LIMIT 100').bind(key).all();
        return json({ customer: c, notes: (notes || []).map((n) => ({ id: n.id, note: n.note, staffName: n.staff_name || '', createdAt: n.created_at })) });
      }
      fail(405, 'Método não permitido.');
    }

    // ---- equipe (só dono)
    if (path === '/api/staff/team' || path.startsWith('/api/staff/team/') || path === '/api/staff/audit') {
      need(me, 'equipe');
      if (method === 'GET' && path === '/api/staff/team') {
        const { results } = await db.prepare('SELECT * FROM staff ORDER BY active DESC, id ASC').all();
        return json({ team: (results || []).map(publicStaff), roles: ROLES });
      }
      if (method === 'GET' && path === '/api/staff/audit') {
        const { results } = await db.prepare('SELECT * FROM staff_audit ORDER BY id DESC LIMIT 200').all();
        return json({ audit: (results || []).map((a) => ({ id: a.id, staffName: a.staff_name || '—', action: a.action, detail: a.detail || '', ip: a.ip || '', createdAt: a.created_at })) });
      }
      if (method === 'POST' && path === '/api/staff/team') {
        const b = await body(request);
        const name = str(b.name, 80);
        if (name.length < 2) fail(400, 'Informe o nome.');
        const login = validateLogin(b.login);
        const role = ROLES[b.role] ? b.role : fail(400, 'Papel inválido.');
        const password = validatePassword(b.password);
        const exists = await db.prepare('SELECT id FROM staff WHERE login = ?').bind(login).first();
        if (exists) fail(409, 'Esse login já existe.');
        const salt = randomHex(16);
        await db
          .prepare('INSERT INTO staff (name, login, role, password_hash, password_salt, must_change_password) VALUES (?, ?, ?, ?, ?, 1)')
          .bind(name, login, role, await pbkdf2(password, salt), salt)
          .run();
        await audit(db, me, 'equipe_criou', `${login} (${role})`, ip);
        return json({ ok: true }, 201);
      }
      const mTeam = path.match(/^\/api\/staff\/team\/(\d+)$/);
      if (mTeam && method === 'PATCH') {
        const id = Number(mTeam[1]);
        const target = await db.prepare('SELECT * FROM staff WHERE id = ?').bind(id).first();
        if (!target) fail(404, 'Colaborador não encontrado.');
        const b = await body(request);
        const changes = [];
        if (b.role !== undefined) {
          if (!ROLES[b.role]) fail(400, 'Papel inválido.');
          if (id === me.id && b.role !== 'dono') fail(400, 'Você não pode tirar o seu próprio acesso de dono.');
          await db.prepare('UPDATE staff SET role = ? WHERE id = ?').bind(b.role, id).run();
          changes.push(`papel=${b.role}`);
        }
        if (b.active !== undefined) {
          if (id === me.id && !b.active) fail(400, 'Você não pode desativar o seu próprio login.');
          await db.prepare('UPDATE staff SET active = ? WHERE id = ?').bind(b.active ? 1 : 0, id).run();
          if (!b.active) await db.prepare('DELETE FROM staff_sessions WHERE staff_id = ?').bind(id).run();
          changes.push(b.active ? 'ativou' : 'desativou');
        }
        if (b.password !== undefined) {
          const password = validatePassword(b.password);
          const salt = randomHex(16);
          await db
            .prepare('UPDATE staff SET password_hash = ?, password_salt = ?, must_change_password = 1 WHERE id = ?')
            .bind(await pbkdf2(password, salt), salt, id)
            .run();
          await db.prepare('DELETE FROM staff_sessions WHERE staff_id = ?').bind(id).run();
          changes.push('senha_redefinida');
        }
        await audit(db, me, 'equipe_alterou', `${target.login}: ${changes.join(', ')}`, ip);
        return json({ ok: true });
      }
      fail(405, 'Método não permitido.');
    }

    fail(404, 'Rota não encontrada.');
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error('[NEX3D Staff API]', err);
    return json({ error: 'Erro interno na área do colaborador.' }, 500);
  }
  return null;
}
