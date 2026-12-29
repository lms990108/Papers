import {statsPage} from './stats.js';

// 방문자 카운터. GET은 읽기만, POST는 하루에 브라우저마다 한 번 센다. /stats는 비밀번호로 여는 통계 화면.
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|axios|node/i;
const HOST = /^[a-z0-9.-]{1,100}$/;
const PER_SOURCE = 50; // 회사처럼 주소를 같이 쓰는 곳을 감안한 하루 상한

// 한국 시간 기준 날짜
const seoul = (ms) => new Date(ms + 9 * 60 * 60 * 1000).toISOString();
const dayOf = (ms) => seoul(ms).slice(0, 10);

// 종류만 남기고 버전은 버린다. 다른 브라우저도 Chrome·Safari를 자칭하므로 순서가 중요하다.
const pick = (ua, table) => (table.find(([, pattern]) => pattern.test(ua)) || ['기타'])[0];
const browserOf = (ua) => [
  pick(ua, [
    ['카카오톡', /KAKAOTALK/i], ['LinkedIn 앱', /LinkedInApp/], ['네이버 앱', /NAVER\(/], ['Whale', /Whale/],
    ['Samsung Internet', /SamsungBrowser/], ['Edge', /Edg/], ['Firefox', /Firefox|FxiOS/],
    ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/],
  ]),
  pick(ua, [['iPhone', /iPhone/], ['iPad', /iPad/], ['Android', /Android/], ['Windows', /Windows/], ['Mac', /Macintosh/], ['Linux', /Linux/]]),
].join(', ');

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
  const ua = request.headers.get('User-Agent') || 'bot';
  if (BOT.test(ua)) return;
  const [id, host = ''] = (await request.text()).slice(0, 200).split(' '); // "번호 거쳐온도메인"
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
    env.DB.prepare('INSERT OR IGNORE INTO visits (day, id, at, ref, country, browser) VALUES (?, ?, ?, ?, ?, ?)').bind(
      day, id, seoul(Date.now()).slice(11, 16), HOST.test(host) ? host : null, request.cf?.country || null, browserOf(ua),
    ),
  ]);
}

const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

// 브라우저 기본 로그인 창으로 묻는다. 아이디는 보지 않고 비밀번호만 비교한다.
async function allowed(request, env) {
  if (!env.STATS_PASSWORD || env.STATS_PASSWORD.length < 12) return false; // 설정 전에는 아무도 못 연다
  const [scheme, value] = (request.headers.get('Authorization') || '').split(' ');
  if (scheme !== 'Basic' || !value) return false;
  let given;
  try {
    given = new TextDecoder().decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0)));
  } catch {
    return false;
  }
  const password = given.slice(given.indexOf(':') + 1);
  return crypto.subtle.timingSafeEqual(await digest(password), await digest(env.STATS_PASSWORD));
}

async function stats(request, env) {
  const headers = {'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex'};
  if (!(await allowed(request, env))) {
    return new Response('비밀번호가 필요합니다.', {
      status: 401,
      headers: {...headers, 'Content-Type': 'text/plain; charset=utf-8', 'WWW-Authenticate': 'Basic realm="visitors", charset="UTF-8"'},
    });
  }
  const today = dayOf(Date.now());
  const since = dayOf(Date.now() - 29 * 24 * 60 * 60 * 1000);
  const rank = (column) => env.DB.prepare(
    `SELECT ${column} AS name, COUNT(*) AS n FROM visits WHERE day >= ? AND at IS NOT NULL GROUP BY ${column} ORDER BY n DESC LIMIT 10`,
  ).bind(since);
  const [total, days, refs, countries, browsers, visits] = (await env.DB.batch([
    env.DB.prepare('SELECT COALESCE(MAX(seq), 0) AS n FROM visitors'),
    env.DB.prepare(
      `SELECT v.day, COUNT(*) AS n, SUM(p.first_day = v.day) AS fresh
       FROM visits v JOIN visitors p ON p.id = v.id WHERE v.day >= ? GROUP BY v.day ORDER BY v.day`,
    ).bind(since),
    rank('ref'), rank('country'), rank('browser'),
    env.DB.prepare(
      `SELECT v.day, v.at, v.ref, v.country, v.browser, p.first_day
       FROM visits v JOIN visitors p ON p.id = v.id ORDER BY v.day DESC, v.at DESC LIMIT 200`,
    ),
  ])).map((r) => r.results);
  return new Response(statsPage({total: total[0].n, today, days, refs, countries, browsers, visits}), {
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'GET' && new URL(request.url).pathname === '/stats') return stats(request, env);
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
