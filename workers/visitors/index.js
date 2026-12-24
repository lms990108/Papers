// 방문자 카운터. GET은 읽기만, POST는 하루에 브라우저마다 한 번 센다.
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|axios|node/i;
const PER_SOURCE = 50; // 회사처럼 주소를 같이 쓰는 곳을 감안한 하루 상한

// 한국 시간 기준 날짜
const dayOf = (ms) => new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

// IPv6는 한 회선이 주소를 무수히 가지므로 앞 64비트만 쓴다
function network(ip) {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : 8 - left.length - right.length;
  return [...left, ...Array(gap).fill('0'), ...right].slice(0, 4).join(':');
}

async function sourceOf(request, env, day) {
  const text = `${env.SALT}|${day}|${network(request.headers.get('CF-Connecting-IP') || '')}`;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function count(request, env, day) {
  if (BOT.test(request.headers.get('User-Agent') || 'bot')) return;
  const id = (await request.text()).slice(0, 64);
  if (!ID.test(id)) return;

  const seen = await env.DB.prepare('SELECT 1 FROM visits WHERE day = ? AND id = ?').bind(day, id).first();
  if (seen) return;

  const {n} = await env.DB.prepare(
    `INSERT INTO sources (day, source, n) VALUES (?, ?, 1)
     ON CONFLICT (day, source) DO UPDATE SET n = n + 1 RETURNING n`,
  ).bind(day, await sourceOf(request, env, day)).first();
  if (n > PER_SOURCE) return;

  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO visitors (id, first_day) VALUES (?, ?)').bind(id, day),
    env.DB.prepare('INSERT OR IGNORE INTO visits (day, id) VALUES (?, ?)').bind(day, id),
  ]);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const local = /^http:\/\/localhost:\d+$/.test(origin || '');
    const headers = {
      'Access-Control-Allow-Origin': local ? origin : env.SITE,
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    if (!['GET', 'POST'].includes(request.method)) return new Response(null, {status: 405, headers});

    const day = dayOf(Date.now());
    if (request.method === 'POST') {
      if (origin !== env.SITE) return new Response(null, {status: 403, headers});
      await count(request, env, day);
    }
    const row = await env.DB.prepare(
      `SELECT (SELECT COALESCE(MAX(seq), 0) FROM visitors) AS total,
              (SELECT COUNT(*) FROM visits WHERE day = ?) AS today`,
    ).bind(day).first();
    return Response.json(row, {headers});
  },

  async scheduled(event, env) {
    await env.DB.prepare('DELETE FROM sources WHERE day < ?').bind(dayOf(Date.now() - 24 * 60 * 60 * 1000)).run();
  },
};
