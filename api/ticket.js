import { neon } from '@neondatabase/serverless';
import { createHash } from 'node:crypto';
let initialized;
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const send = (n, o) => res.status(n).json(o);
  if (req.method === 'GET') {
    try {
      const sql = neon(process.env.DATABASE_URL);
      await init(sql);
      const rows = await sql.query(
        'SELECT count(*)::int AS issued FROM examin_bank512_issued'
      );
      return send(200, {
        total: 512,
        issued: rows[0].issued,
        remaining: 512 - rows[0].issued
      });
    } catch (e) {
      return send(503, { error: 'Банк билетов недоступен' });
    }
  }
  if (req.method !== 'POST') return send(405, { error: 'Метод не поддерживается' });
  if (req.headers.origin) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host) throw Error();
    } catch {
      return send(403, { error: 'Недопустимый источник' });
    }
  }
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (typeof b.requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(b.requestId))
      return send(400, { error: 'Некорректный запрос' });
    const sql = neon(process.env.DATABASE_URL);
    await init(sql);
    const id = createHash('sha256').update(b.requestId).digest('hex');
    const existing = await sql.query(
      'SELECT ticket_no FROM examin_bank512_issued WHERE request_id=$1',
      [id]
    );
    if (existing.length) return send(200, { ticket: existing[0].ticket_no });
    const ip = String(
      req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || 'unknown'
    ).split(',')[0];
    const key = createHash('sha256')
      .update('examin-bank512|' + ip)
      .digest('hex');
    const limit = await sql.query(
      "INSERT INTO ex5_limits(key,count,until_at) VALUES($1,1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN ex5_limits.until_at<=now() THEN 1 ELSE ex5_limits.count+1 END,until_at=CASE WHEN ex5_limits.until_at<=now() THEN now()+interval '1 minute' ELSE ex5_limits.until_at END RETURNING count",
      [key]
    );
    if (limit[0].count > 30)
      return send(429, { error: 'Слишком много запросов. Повторите через минуту.' });
    for (let i = 0; i < 16; i++) {
      const rows = await sql.query(
        'INSERT INTO examin_bank512_issued(ticket_no,request_id) SELECT n,$1 FROM generate_series(0,511) n WHERE NOT EXISTS(SELECT 1 FROM examin_bank512_issued t WHERE t.ticket_no=n) ORDER BY random() LIMIT 1 ON CONFLICT DO NOTHING RETURNING ticket_no',
        [id]
      );
      if (rows.length) return send(200, { ticket: rows[0].ticket_no });
      const same = await sql.query(
        'SELECT ticket_no FROM examin_bank512_issued WHERE request_id=$1',
        [id]
      );
      if (same.length) return send(200, { ticket: same[0].ticket_no });
      const count = await sql.query('SELECT count(*)::int AS n FROM examin_bank512_issued');
      if (count[0].n >= 512)
        return send(409, { error: 'Все 512 билетов уже выданы. Повторная выдача запрещена.' });
    }
    return send(503, { error: 'Не удалось выделить билет. Повторите запрос.' });
  } catch (e) {
    console.error('ticket allocation', e.message);
    return send(503, { error: 'Банк билетов временно недоступен' });
  }
}
async function init(sql) {
  if (!initialized)
    initialized = sql
      .query(
        'CREATE TABLE IF NOT EXISTS examin_bank512_issued(ticket_no int PRIMARY KEY CHECK(ticket_no BETWEEN 0 AND 511),request_id text NOT NULL UNIQUE,issued_at timestamptz NOT NULL DEFAULT now())'
      )
      .catch((e) => {
        initialized = null;
        throw e;
      });
  await initialized;
}
