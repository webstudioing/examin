import { neon } from '@neondatabase/serverless';
import { createHash } from 'node:crypto';
import { execute } from '../lib/compiler.js';
const checkCode =
  '#include <iostream>\nint main(){ int a,b; std::cin >> a >> b; std::cout << a+b << "\\n"; }\n';
async function limit(req, max = 30) {
  const ip = String(
    req.headers['x-vercel-forwarded-for'] ||
      req.headers['x-forwarded-for'] ||
      req.socket?.remoteAddress ||
      'unknown'
  )
    .split(',')[0]
    .trim();
  const key = createHash('sha256')
    .update('examin-demo-compile|' + ip)
    .digest('hex');
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql.query(
    "INSERT INTO ex5_limits(key,count,until_at) VALUES($1,1,now()+interval '1 minute') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN ex5_limits.until_at<=now() THEN 1 ELSE ex5_limits.count+1 END,until_at=CASE WHEN ex5_limits.until_at<=now() THEN now()+interval '1 minute' ELSE ex5_limits.until_at END RETURNING count",
    [key]
  );
  return rows[0].count <= max;
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const send = (n, o) => res.status(n).json(o);
  if (req.method !== 'GET' && req.method !== 'POST')
    return send(405, { error: 'Метод не поддерживается' });
  if (req.headers.origin) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host) throw Error();
    } catch {
      return send(403, { error: 'Недопустимый источник' });
    }
  }
  try {
    if (req.method === 'GET') {
      if (!(await limit(req))) return send(429, { error: 'Слишком много запусков' });
      const x = await execute(checkCode, '19 23\n');
      const ok = x.ok && x.stdout.trim() === '42';
      if (ok) res.setHeader('Cache-Control', 'public, s-maxage=3600');
      return send(ok ? 200 : 502, {
        ok,
        compiler: 'GCC 13.2.0',
        input: '19 23',
        expected: '42',
        stdout: x.stdout,
        exitCode: x.exitCode
      });
    }
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (
      typeof b.code !== 'string' ||
      !b.code.trim() ||
      b.code.length > 30000 ||
      typeof b.input !== 'string' ||
      b.input.length > 8000
    )
      return send(400, { error: 'Проверьте код и входные данные' });
    if (!(await limit(req)))
      return send(429, { error: 'Слишком много запусков. Повторите через минуту.' });
    const x = await execute(b.code, b.input);
    return send(200, x);
  } catch (e) {
    console.error('examin demo compiler', e.message);
    return send(503, { error: 'Компилятор временно недоступен. Повторите запуск.' });
  }
}
