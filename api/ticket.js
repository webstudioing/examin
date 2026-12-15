import { neon } from '@neondatabase/serverless';
import { createHash } from 'node:crypto';
import { tickets } from '../tickets.js';

let sql, initialized;
const allocation = `WITH existing AS MATERIALIZED (
  SELECT ticket_no FROM examin_bank512_issued WHERE request_id = $1
), rate AS (
  INSERT INTO ex5_limits(key,count,until_at)
  SELECT $2,1,now()+interval '1 minute'
  WHERE $3::boolean AND NOT EXISTS (SELECT 1 FROM existing)
  ON CONFLICT(key) DO UPDATE SET
    count=CASE WHEN ex5_limits.until_at<=now() THEN 1 ELSE ex5_limits.count+1 END,
    until_at=CASE WHEN ex5_limits.until_at<=now() THEN now()+interval '1 minute' ELSE ex5_limits.until_at END
  RETURNING count
), allocated AS (
  INSERT INTO examin_bank512_issued(ticket_no,request_id)
  SELECT n,$1 FROM generate_series(0,511) n
  WHERE NOT EXISTS (SELECT 1 FROM existing)
    AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM rate WHERE count<=30))
    AND NOT EXISTS (SELECT 1 FROM examin_bank512_issued t WHERE t.ticket_no=n)
  ORDER BY random() LIMIT 1
  ON CONFLICT DO NOTHING RETURNING ticket_no
)
SELECT COALESCE((SELECT ticket_no FROM existing),(SELECT ticket_no FROM allocated)) AS ticket,
  COALESCE((SELECT count FROM rate),0)::int AS requests,
  (SELECT count(*)::int FROM examin_bank512_issued) AS issued`;

function init() {
  if (!initialized) initialized = Promise.all([
    sql.query('CREATE TABLE IF NOT EXISTS examin_bank512_issued(ticket_no int PRIMARY KEY CHECK(ticket_no BETWEEN 0 AND 511),request_id text NOT NULL UNIQUE,issued_at timestamptz NOT NULL DEFAULT now())'),
    sql.query('CREATE TABLE IF NOT EXISTS ex5_limits(key text PRIMARY KEY,count int NOT NULL,until_at timestamptz NOT NULL)')
  ]).catch(e => { initialized = null; throw e; });
  return initialized;
}

async function query(statement, params = []) {
  try {
    return await sql.query(statement, params);
  } catch (e) {
    if (e.code !== '42P01') throw e;
    await init();
    return sql.query(statement, params);
  }
}

export default async function handler(req, res) {
  const started = Date.now();
  res.setHeader('Cache-Control', 'no-store');
  const send = (n, o) => {
    res.setHeader('Server-Timing', 'ticket;dur=' + (Date.now() - started));
    return res.status(n).json(o);
  };
  if (req.method !== 'GET' && req.method !== 'POST')
    return send(405, { error: 'Метод не поддерживается' });
  if (req.method === 'POST' && req.headers.origin) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host) throw Error();
    } catch {
      return send(403, { error: 'Недопустимый источник' });
    }
  }
  try {
    sql ??= neon(process.env.DATABASE_URL);
    if (req.method === 'GET') {
      const [row] = await query('SELECT count(*)::int AS issued FROM examin_bank512_issued');
      return send(200, { total: 512, issued: row.issued, remaining: 512 - row.issued });
    }
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (typeof b.requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(b.requestId))
      return send(400, { error: 'Некорректный запрос' });
    const id = createHash('sha256').update(b.requestId).digest('hex');
    if (b.action === 'answers') {
      const [row] = await query(
        "SELECT ticket_no, GREATEST(0,ceil(extract(epoch from issued_at+interval '10 minutes'-now())))::int AS remaining FROM examin_bank512_issued WHERE request_id=$1",
        [id]
      );
      if (!row) return send(404, { error: 'Билет не найден' });
      if (row.remaining > 0) return send(403, { error: 'Ответы откроются после окончания 10 минут.', remaining: row.remaining });
      const ticket = tickets[row.ticket_no];
      return send(200, { ticket: row.ticket_no, answers: ticket.answers, solution: ticket.solution });
    }
    if (b.action && b.action !== 'issue') return send(400, { error: 'Некорректное действие' });
    const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0];
    const key = createHash('sha256').update('examin-bank512|' + ip).digest('hex');
    for (let i = 0; i < 16; i++) {
      const [row] = await query(allocation, [id, key, i === 0]);
      if (row.ticket !== null) return send(200, { ticket: row.ticket });
      if (row.requests > 30)
        return send(429, { error: 'Слишком много запросов. Повторите через минуту.' });
      if (row.issued >= 512)
        return send(409, { error: 'Все 512 билетов уже выданы. Повторная выдача запрещена.' });
    }
    return send(503, { error: 'Не удалось выделить билет. Повторите запрос.' });
  } catch (e) {
    console.error('ticket allocation', e.message);
    return send(503, { error: 'Банк билетов временно недоступен' });
  }
}
