/**
 * NEX3D · Suporte ao cliente (chamados) — usado pelo Cloudflare Worker (D1) e pelo servidor local Node (adaptador D1).
 *
 * Cliente (/api/support/*): precisa estar logado na loja (cookie nex3d_session, resolvido por quem chama e passado
 * em `user`). Só vê e responde os próprios chamados. Toda requisição que altera dados exige X-NEX3D-Support: 1.
 * Equipe: funções staffSupport* chamadas pelo worker/staff.js depois de conferir login e a permissão 'suporte'.
 *
 * Status: aberto (aguardando a equipe) · respondido (aguardando o cliente) · resolvido.
 * O cliente responder um chamado resolvido reabre o chamado.
 */

export const SUPPORT_CATEGORIES = [
  { id: 'pedido', label: 'Meu pedido (prazo, entrega, andamento)' },
  { id: 'defeito', label: 'Peça com defeito ou danificada' },
  { id: 'troca', label: 'Troca ou devolução' },
  { id: 'pagamento', label: 'Pagamento ou reembolso' },
  { id: 'orcamento', label: 'Orçamento 3D sob medida' },
  { id: 'conta', label: 'Minha conta ou o site' },
  { id: 'outro', label: 'Outro assunto' },
];
export const SUPPORT_STATUS = [
  { id: 'aberto', label: 'Aguardando resposta', cliente: 'Aguardando a equipe' },
  { id: 'respondido', label: 'Respondido', cliente: 'Respondido · sua vez' },
  { id: 'resolvido', label: 'Resolvido', cliente: 'Resolvido' },
];
const CAT_IDS = SUPPORT_CATEGORIES.map((c) => c.id);
const STATUS_IDS = SUPPORT_STATUS.map((s) => s.id);
const MAX_MSG = 4000;
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// ---------------------------------------------------------------- utilidades
class SupportError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new SupportError(status, message);
};
function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
async function readBody(request) {
  const text = await request.text();
  if (text.length > 32 * 1024) fail(413, 'Mensagem grande demais.');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return fail(400, 'JSON inválido.');
  }
}
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
/** Texto de mensagem: tira caracteres de controle, mantém quebras de linha, limita tamanho. */
function messageText(v) {
  const s = String(v ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
  if (s.length < 2) fail(400, 'Escreva a sua mensagem.');
  if (s.length > MAX_MSG) fail(400, `A mensagem pode ter até ${MAX_MSG} caracteres.`);
  return s;
}
function newCode() {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return `SUP-${Array.from(b, (x) => CODE_ABC[x % CODE_ABC.length]).join('')}`;
}
const statusOf = (id) => SUPPORT_STATUS.find((s) => s.id === id) || SUPPORT_STATUS[0];
const categoryOf = (id) => SUPPORT_CATEGORIES.find((c) => c.id === id) || SUPPORT_CATEGORIES[SUPPORT_CATEGORIES.length - 1];
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';

/** Limite simples por janela: até `max` ações por `windowMs` para a chave. */
/** Versão (data) dos textos legais que a pessoa aceitou na tela, ou '' se não aceitou. */
export function readLegalVersion(body) {
  const version = String(body?.legalVersion || '');
  return body?.legalAccepted === true && /^\d{2}\/\d{2}\/\d{4}$/.test(version) ? version : '';
}

async function rateLimit(db, key, max, windowMs, message) {
  const now = Date.now();
  const row = await db.prepare('SELECT * FROM support_rate WHERE key = ?').bind(key).first();
  if (!row || now - Number(row.window_start) > windowMs) {
    await db
      .prepare(
        `INSERT INTO support_rate (key, count, window_start) VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`
      )
      .bind(key, now)
      .run();
    return;
  }
  if (Number(row.count) >= max) fail(429, message);
  await db.prepare('UPDATE support_rate SET count = count + 1 WHERE key = ?').bind(key).run();
}

// ---------------------------------------------------------------- esquema
let schemaPromise = null;
export function ensureSupportSchema(db) {
  if (!schemaPromise) {
    schemaPromise = db
      .batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS support_tickets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          code TEXT NOT NULL UNIQUE,
          user_id INTEGER NOT NULL,
          customer_name TEXT DEFAULT '',
          customer_email TEXT DEFAULT '',
          customer_phone TEXT DEFAULT '',
          order_code TEXT DEFAULT '',
          category TEXT NOT NULL DEFAULT 'outro',
          subject TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'aberto',
          priority TEXT NOT NULL DEFAULT 'normal',
          assigned_staff_id INTEGER,
          assigned_staff_name TEXT DEFAULT '',
          last_author TEXT NOT NULL DEFAULT 'cliente',
          customer_unread INTEGER NOT NULL DEFAULT 0,
          staff_unread INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_customer_at TEXT,
          resolved_at TEXT
        )`),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets(user_id)'),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets(status)'),
        db.prepare(`CREATE TABLE IF NOT EXISTS support_messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticket_id INTEGER NOT NULL,
          author TEXT NOT NULL,
          staff_id INTEGER,
          staff_name TEXT DEFAULT '',
          body TEXT NOT NULL,
          internal INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
        )`),
        db.prepare('CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON support_messages(ticket_id)'),
        db.prepare(`CREATE TABLE IF NOT EXISTS support_rate (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL DEFAULT 0,
          window_start INTEGER NOT NULL
        )`),
      ])
      .catch((err) => {
        schemaPromise = null;
        throw err;
      });
  }
  return schemaPromise;
}

// ---------------------------------------------------------------- formatação
function ticketOut(r, forStaff = false) {
  const st = statusOf(r.status);
  const out = {
    code: r.code,
    subject: r.subject,
    category: r.category,
    categoryLabel: categoryOf(r.category).label,
    status: st.id,
    statusLabel: forStaff ? st.label : st.cliente,
    orderCode: r.order_code || '',
    lastAuthor: r.last_author,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    resolvedAt: r.resolved_at || null,
    unread: forStaff ? Boolean(r.staff_unread) : Boolean(r.customer_unread),
    lastMessage: r.last_body ? String(r.last_body).slice(0, 140) : '',
  };
  if (forStaff) {
    Object.assign(out, {
      id: r.id,
      userId: r.user_id,
      customerKey: `u${r.user_id}`,
      customerName: r.customer_name || '',
      customerEmail: r.customer_email || '',
      customerPhone: r.customer_phone || '',
      priority: r.priority === 'urgente' ? 'urgente' : 'normal',
      assignedStaffId: r.assigned_staff_id ?? null,
      assignedStaffName: r.assigned_staff_name || '',
      lastCustomerAt: r.last_customer_at || null,
    });
  }
  return out;
}
function messageOut(m, forStaff = false) {
  const out = {
    id: m.id,
    author: m.author,
    body: m.body,
    createdAt: m.created_at,
    // o cliente vê só o primeiro nome de quem respondeu
    staffName: m.author === 'equipe' ? (forStaff ? m.staff_name || '' : firstName(m.staff_name)) : '',
  };
  if (forStaff) out.internal = Boolean(m.internal);
  return out;
}
const LAST_BODY_SQL = `(SELECT body FROM support_messages sm WHERE sm.ticket_id = t.id AND sm.internal = 0 ORDER BY sm.id DESC LIMIT 1) AS last_body`;

async function ticketByCode(db, code) {
  const clean = str(code, 20).toUpperCase();
  if (!/^SUP-[A-Z0-9]{6}$/.test(clean)) fail(404, 'Chamado não encontrado.');
  return db.prepare('SELECT * FROM support_tickets WHERE code = ?').bind(clean).first();
}
async function addMessage(db, ticketId, author, text, staff = null, internal = false) {
  await db
    .prepare('INSERT INTO support_messages (ticket_id, author, staff_id, staff_name, body, internal) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(ticketId, author, staff?.id ?? null, staff?.name || '', text, internal ? 1 : 0)
    .run();
}

// ---------------------------------------------------------------- API do cliente
/**
 * @param {Request} request
 * @param {*} db  D1 (ou adaptador)
 * @param {{id:number,name:string,email:string,phone:string}|null} user  cliente logado (ou null)
 */
export async function handleSupportApi(request, db, user) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  if (!path.startsWith('/api/support')) return null;
  const method = request.method || 'GET';

  try {
    await ensureSupportSchema(db);
    if (method !== 'GET' && request.headers.get('x-nex3d-support') !== '1') fail(403, 'Requisição recusada.');

    if (method === 'GET' && path === '/api/support/config') {
      return json({ categories: SUPPORT_CATEGORIES, loggedIn: Boolean(user) });
    }
    if (!user) fail(401, 'Entre na sua conta para falar com o suporte.');

    // contador leve para o selo "resposta nova" em Minha conta
    if (method === 'GET' && path === '/api/support/unread') {
      const row = await db
        .prepare('SELECT COUNT(*) AS c FROM support_tickets WHERE user_id = ? AND customer_unread = 1')
        .bind(user.id)
        .first();
      return json({ unread: Number(row?.c || 0) });
    }

    if (path === '/api/support/tickets') {
      if (method === 'GET') {
        const { results } = await db
          .prepare(`SELECT t.*, ${LAST_BODY_SQL} FROM support_tickets t WHERE t.user_id = ? ORDER BY t.updated_at DESC, t.id DESC LIMIT 100`)
          .bind(user.id)
          .all();
        return json({ tickets: (results || []).map((r) => ticketOut(r)), categories: SUPPORT_CATEGORIES });
      }
      if (method === 'POST') {
        const b = await readBody(request);
        const category = CAT_IDS.includes(b.category) ? b.category : fail(400, 'Escolha o assunto do chamado.');
        const subject = str(b.subject, 120);
        if (subject.length < 4) fail(400, 'Escreva um título curto para o chamado (mínimo 4 letras).');
        const text = messageText(b.message);
        const legalVersion = readLegalVersion(b) || fail(400, 'Para abrir o chamado, confirme a leitura da Política de Privacidade. Se a caixa não aparecer, recarregue a página.');
        let orderCode = '';
        if (b.orderCode) {
          const oc = str(b.orderCode, 40).toUpperCase();
          const order = await db.prepare('SELECT order_code FROM orders WHERE order_code = ? AND user_id = ?').bind(oc, user.id).first();
          if (!order) fail(400, 'Esse pedido não foi encontrado na sua conta.');
          orderCode = order.order_code;
        }
        await rateLimit(db, `ticket:u${user.id}`, 5, 60 * 60 * 1000, 'Você abriu muitos chamados na última hora. Responda em um chamado já aberto ou aguarde um pouco.');
        let code = newCode();
        for (let i = 0; i < 5 && (await db.prepare('SELECT 1 FROM support_tickets WHERE code = ?').bind(code).first()); i += 1) code = newCode();
        const res = await db
          .prepare(
            `INSERT INTO support_tickets (code, user_id, customer_name, customer_email, customer_phone, order_code, category, subject, last_customer_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
          )
          .bind(code, user.id, str(user.name, 120), str(user.email, 160), str(user.phone, 40), orderCode, category, subject)
          .run();
        const ticketId = Number(res?.meta?.last_row_id);
        await addMessage(db, ticketId, 'cliente', text);
        await db.prepare("INSERT INTO legal_acceptances (user_id, context, version) VALUES (?, 'suporte', ?)").bind(user.id, legalVersion).run();
        const row = await db.prepare(`SELECT t.*, ${LAST_BODY_SQL} FROM support_tickets t WHERE t.id = ?`).bind(ticketId).first();
        return json({ ticket: ticketOut(row) }, 201);
      }
      fail(405, 'Método não permitido.');
    }

    const m = path.match(/^\/api\/support\/tickets\/([^/]+)(\/messages|\/resolve)?$/);
    if (m) {
      const t = await ticketByCode(db, decodeURIComponent(m[1]));
      if (!t || Number(t.user_id) !== Number(user.id)) fail(404, 'Chamado não encontrado.');

      if (!m[2] && method === 'GET') {
        const { results } = await db
          .prepare('SELECT * FROM support_messages WHERE ticket_id = ? AND internal = 0 ORDER BY id ASC')
          .bind(t.id)
          .all();
        if (Number(t.customer_unread)) await db.prepare('UPDATE support_tickets SET customer_unread = 0 WHERE id = ?').bind(t.id).run();
        return json({ ticket: ticketOut({ ...t, customer_unread: 0 }), messages: (results || []).map((x) => messageOut(x)) });
      }
      if (m[2] === '/messages' && method === 'POST') {
        const b = await readBody(request);
        const text = messageText(b.message);
        await rateLimit(db, `msg:u${user.id}`, 30, 60 * 60 * 1000, 'Muitas mensagens em pouco tempo. Aguarde alguns minutos.');
        await addMessage(db, t.id, 'cliente', text);
        if (t.status === 'resolvido') await addMessage(db, t.id, 'sistema', 'Chamado reaberto pelo cliente.');
        await db
          .prepare(
            `UPDATE support_tickets SET status = 'aberto', last_author = 'cliente', staff_unread = 1, customer_unread = 0, resolved_at = NULL,
             updated_at = datetime('now'), last_customer_at = datetime('now') WHERE id = ?`
          )
          .bind(t.id)
          .run();
        return json({ ok: true }, 201);
      }
      if (m[2] === '/resolve' && method === 'POST') {
        if (t.status !== 'resolvido') {
          await addMessage(db, t.id, 'sistema', 'O cliente marcou o chamado como resolvido.');
          await db
            .prepare("UPDATE support_tickets SET status = 'resolvido', customer_unread = 0, resolved_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
            .bind(t.id)
            .run();
        }
        return json({ ok: true });
      }
      fail(405, 'Método não permitido.');
    }

    fail(404, 'Rota não encontrada.');
  } catch (err) {
    if (err instanceof SupportError) return json({ error: err.message }, err.status);
    console.error('[NEX3D Support API]', err);
    return json({ error: 'Erro interno no suporte. Tente de novo em instantes.' }, 500);
  }
  return null;
}

// ---------------------------------------------------------------- funções da equipe (chamadas pelo staff.js)
/** Contagens e última mensagem de cliente — usadas no pulso do painel e no menu. */
export async function staffSupportPulse(db) {
  await ensureSupportSchema(db);
  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'aberto' THEN 1 ELSE 0 END) AS aberto,
         SUM(CASE WHEN status = 'respondido' THEN 1 ELSE 0 END) AS respondido,
         SUM(CASE WHEN status = 'resolvido' THEN 1 ELSE 0 END) AS resolvido,
         SUM(CASE WHEN staff_unread = 1 THEN 1 ELSE 0 END) AS naoLidos
       FROM support_tickets`
    )
    .first();
  const last = await db
    .prepare(
      `SELECT sm.id, t.code, t.subject, t.customer_name FROM support_messages sm JOIN support_tickets t ON t.id = sm.ticket_id
       WHERE sm.author = 'cliente' ORDER BY sm.id DESC LIMIT 1`
    )
    .first();
  return {
    counts: {
      aberto: Number(row?.aberto || 0),
      respondido: Number(row?.respondido || 0),
      resolvido: Number(row?.resolvido || 0),
      naoLidos: Number(row?.naoLidos || 0),
    },
    latestCustomerMessage: last ? { id: Number(last.id), code: last.code, subject: last.subject, customerName: last.customer_name } : null,
  };
}

/**
 * Rotas /api/staff/support* — o staff.js já conferiu a sessão e a permissão 'suporte'.
 * @returns {Promise<Response|null>} null se a rota não é de suporte.
 */
export async function handleStaffSupport(request, db, path, method, me, audit) {
  if (!path.startsWith('/api/staff/support')) return null;
  await ensureSupportSchema(db);

  try {
    if (path === '/api/staff/support' && method === 'GET') {
      const url = new URL(request.url);
      const status = url.searchParams.get('status') || 'aberto';
      const q = str(url.searchParams.get('q'), 80).toLowerCase();
      const where = [];
      const args = [];
      if (status === 'meus') {
        where.push("t.assigned_staff_id = ? AND t.status != 'resolvido'");
        args.push(me.id);
      } else if (STATUS_IDS.includes(status)) {
        where.push('t.status = ?');
        args.push(status);
      }
      if (q) {
        where.push('(LOWER(t.code) LIKE ? OR LOWER(t.subject) LIKE ? OR LOWER(t.customer_name) LIKE ? OR LOWER(t.customer_email) LIKE ? OR LOWER(t.order_code) LIKE ?)');
        const like = `%${q}%`;
        args.push(like, like, like, like, like);
      }
      // abertos: quem espera há mais tempo primeiro; demais: mais recentes primeiro
      const order = status === 'aberto' ? "CASE WHEN t.priority = 'urgente' THEN 0 ELSE 1 END, t.last_customer_at ASC, t.id ASC" : 't.updated_at DESC, t.id DESC';
      const { results } = await db
        .prepare(`SELECT t.*, ${LAST_BODY_SQL} FROM support_tickets t ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT 200`)
        .bind(...args)
        .all();
      const pulse = await staffSupportPulse(db);
      const mine = await db
        .prepare("SELECT COUNT(*) AS c FROM support_tickets WHERE assigned_staff_id = ? AND status != 'resolvido'")
        .bind(me.id)
        .first();
      return json({ tickets: (results || []).map((r) => ticketOut(r, true)), counts: { ...pulse.counts, meus: Number(mine?.c || 0) } });
    }

    const m = path.match(/^\/api\/staff\/support\/([^/]+)(\/reply)?$/);
    if (!m) fail(404, 'Rota não encontrada.');
    const t = await ticketByCode(db, decodeURIComponent(m[1]));
    if (!t) fail(404, 'Chamado não encontrado.');

    if (!m[2] && method === 'GET') {
      const { results } = await db.prepare('SELECT * FROM support_messages WHERE ticket_id = ? ORDER BY id ASC').bind(t.id).all();
      if (Number(t.staff_unread)) await db.prepare('UPDATE support_tickets SET staff_unread = 0 WHERE id = ?').bind(t.id).run();
      const { results: orders } = await db
        .prepare(
          `SELECT order_code, total, payment_status, production_stage, status, created_at FROM orders
           WHERE user_id = ? ORDER BY id DESC LIMIT 6`
        )
        .bind(t.user_id)
        .all();
      const tickets = await db.prepare('SELECT COUNT(*) AS c FROM support_tickets WHERE user_id = ?').bind(t.user_id).first();
      return json({
        ticket: ticketOut({ ...t, staff_unread: 0 }, true),
        messages: (results || []).map((x) => messageOut(x, true)),
        customer: {
          key: `u${t.user_id}`,
          ticketsCount: Number(tickets?.c || 0),
          orders: (orders || []).map((o) => ({
            code: o.order_code,
            total: Number(o.total || 0),
            paymentStatus: o.payment_status,
            stage: o.production_stage || '',
            customerStatus: o.status || '',
            createdAt: o.created_at,
          })),
        },
      });
    }

    if (m[2] === '/reply' && method === 'POST') {
      const b = await readBody(request);
      const text = messageText(b.message);
      const internal = Boolean(b.internal);
      const next = b.status && STATUS_IDS.includes(b.status) ? b.status : internal ? t.status : 'respondido';
      await addMessage(db, t.id, 'equipe', text, me, internal);
      const sets = ["updated_at = datetime('now')", 'status = ?'];
      const args = [next];
      if (!internal) sets.push("last_author = 'equipe'", 'customer_unread = 1');
      if (next === 'resolvido' && t.status !== 'resolvido') sets.push("resolved_at = datetime('now')");
      if (next !== 'resolvido') sets.push('resolved_at = NULL');
      if (!t.assigned_staff_id) {
        sets.push('assigned_staff_id = ?', 'assigned_staff_name = ?');
        args.push(me.id, me.name);
      }
      await db.prepare(`UPDATE support_tickets SET ${sets.join(', ')} WHERE id = ?`).bind(...args, t.id).run();
      if (next === 'resolvido' && t.status !== 'resolvido' && !internal) {
        await addMessage(db, t.id, 'sistema', 'Chamado marcado como resolvido pela equipe. Se precisar, é só responder aqui que ele reabre.');
      }
      await audit('suporte_resposta', `${t.code}${internal ? ' (nota interna)' : ''}${next !== t.status ? ` · ${t.status} → ${next}` : ''}`);
      return json({ ok: true }, 201);
    }

    if (!m[2] && method === 'PATCH') {
      const b = await readBody(request);
      const sets = ["updated_at = datetime('now')"];
      const args = [];
      const changes = [];
      if (b.status !== undefined) {
        if (!STATUS_IDS.includes(b.status)) fail(400, 'Status inválido.');
        if (b.status !== t.status) {
          sets.push('status = ?');
          args.push(b.status);
          sets.push(b.status === 'resolvido' ? "resolved_at = datetime('now')" : 'resolved_at = NULL');
          changes.push(`${t.status} → ${b.status}`);
          if (b.status === 'resolvido') {
            await addMessage(db, t.id, 'sistema', 'Chamado marcado como resolvido pela equipe. Se precisar, é só responder aqui que ele reabre.');
            sets.push('customer_unread = 1');
          } else if (t.status === 'resolvido') {
            await addMessage(db, t.id, 'sistema', 'Chamado reaberto pela equipe.');
          }
        }
      }
      if (b.priority !== undefined) {
        const p = b.priority === 'urgente' ? 'urgente' : 'normal';
        sets.push('priority = ?');
        args.push(p);
        changes.push(`prioridade ${p}`);
      }
      if (b.assign !== undefined) {
        if (b.assign === 'me') {
          sets.push('assigned_staff_id = ?', 'assigned_staff_name = ?');
          args.push(me.id, me.name);
          changes.push(`responsável ${me.name}`);
        } else if (b.assign === null || b.assign === 'none') {
          sets.push('assigned_staff_id = NULL', "assigned_staff_name = ''");
          changes.push('sem responsável');
        } else fail(400, 'Responsável inválido.');
      }
      if (b.markUnread) sets.push('staff_unread = 1');
      await db.prepare(`UPDATE support_tickets SET ${sets.join(', ')} WHERE id = ?`).bind(...args, t.id).run();
      if (changes.length) await audit('suporte_alterou', `${t.code}: ${changes.join(', ')}`);
      return json({ ok: true });
    }

    fail(405, 'Método não permitido.');
  } catch (err) {
    if (err instanceof SupportError) return json({ error: err.message }, err.status);
    throw err;
  }
  return null;
}
