// /stats 화면의 HTML. 스크립트 없이 서버에서 다 그린다.
const DAY = 24 * 60 * 60 * 1000;
const UNKNOWN = '알 수 없음';
const NO_REF = '직접 또는 알 수 없음';

// DB의 문자열은 방문자가 만들 수 있으므로 화면에 넣기 전에 모두 거친다
const ENTITIES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
const num = (value) => Number(value || 0).toLocaleString('ko-KR');

const regions = new Intl.DisplayNames(['ko'], {type: 'region'});
function countryName(code) {
  if (code == null) return UNKNOWN;
  try {
    return regions.of(code) || code;
  } catch {
    return code;
  }
}

// 방문이 없는 날은 0으로 채워 today까지 30일을 만든다
function last30(days, today) {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({length: 30}, (_, i) => {
    const day = new Date(end - (29 - i) * DAY).toISOString().slice(0, 10);
    const n = Number(byDay.get(day)?.n || 0);
    const fresh = Math.min(n, Number(byDay.get(day)?.fresh || 0));
    return {day, n, fresh};
  });
}

const shortDay = (day) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;

function chart(rows) {
  const max = Math.max(1, ...rows.map((d) => d.n));
  const top = 16;
  const base = 196;
  const height = (n) => (n / max) * (base - top);
  const bars = rows.map(({day, n, fresh}, i) => {
    const x = 40 + i * 32;
    const old = height(n - fresh);
    const label = (29 - i) % 5 === 0 ? `<text x="${x + 11}" y="214" text-anchor="middle">${shortDay(day)}</text>` : '';
    return `<g><title>${esc(day)}: 방문자 ${num(n)}명 (처음 ${num(fresh)}, 재방문 ${num(n - fresh)})</title>
<rect x="${x}" y="${top}" width="22" height="${base - top}" fill="transparent"/>
<rect class="old" x="${x}" y="${base - old}" width="22" height="${old}"/>
<rect class="new" x="${x}" y="${base - height(n)}" width="22" height="${height(fresh)}"/></g>${label}`;
  });
  return `<svg viewBox="0 0 1000 220" role="img" aria-label="최근 30일 날짜별 방문자">
<line x1="36" x2="1000" y1="${top}" y2="${top}" stroke-dasharray="3 4"/>
<line x1="36" x2="1000" y1="${base}" y2="${base}"/>
<text x="30" y="${top + 4}" text-anchor="end">${num(max)}</text>
<text x="30" y="${base + 4}" text-anchor="end">0</text>
${bars.join('\n')}
</svg>`;
}

function ranking(title, items, nameOf) {
  const top = items.slice(0, 10);
  const max = Math.max(1, ...top.map((r) => r.n));
  const body = top.map((r) => `<tr><td class="name">${esc(nameOf(r.name))}<div class="bar" style="width:${(Number(r.n) / max) * 100 || 0}%"></div></td><td class="num">${num(r.n)}</td></tr>`);
  return `<section><h2>${title}</h2>${top.length ? `<table>${body.join('')}</table>` : '<p class="muted">아직 기록이 없습니다.</p>'}</section>`;
}

function visitRow(v) {
  const ref = v.ref ?? (v.at == null ? '기록 전' : NO_REF);
  const cells = [v.day, v.at ?? '-', ref, countryName(v.country), v.browser ?? UNKNOWN, v.first_day === v.day ? '처음' : '재방문'];
  return `<tr>${cells.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`;
}

const STYLE = `
:root { color-scheme: light dark; --bg: #fff; --fg: #1f2328; --muted: #656d76; --line: #d8dee4; --old: #9aa9bd; --new: #2f5f9e; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #16181c; --fg: #e3e5e8; --muted: #9198a1; --line: #343941; --old: #56647a; --new: #7fabe8; }
}
body { margin: 0; background: var(--bg); color: var(--fg); font: 14px/1.6 system-ui, sans-serif; font-variant-numeric: tabular-nums; }
main { max-width: 1000px; margin: 0 auto; padding: 32px 24px 64px; }
h1 { font-size: 22px; margin: 0 0 20px; }
h2 { font-size: 15px; margin: 36px 0 10px; }
.muted { color: var(--muted); }
.totals { display: flex; gap: 64px; margin: 0; padding: 16px 0; border-block: 1px solid var(--line); }
.totals dt { color: var(--muted); }
.totals dd { margin: 0; font-size: 28px; font-weight: 600; }
.legend { margin: 0 0 8px; color: var(--muted); }
.legend i { display: inline-block; width: 10px; height: 10px; margin: 0 6px 0 0; }
.legend i + i { margin-left: 16px; }
svg { display: block; width: 100%; height: auto; }
svg text { fill: var(--muted); font-size: 11px; }
svg line { stroke: var(--line); }
.old { fill: var(--old); background: var(--old); }
.new { fill: var(--new); background: var(--new); }
.ranks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 6px 8px 6px 0; border-bottom: 1px solid var(--line); text-align: left; overflow-wrap: anywhere; }
th { color: var(--muted); font-weight: 500; }
td.num { width: 1%; text-align: right; white-space: nowrap; padding-right: 0; vertical-align: top; }
.bar { height: 4px; background: var(--new); }
`;

export function statsPage({total, today, days, refs, countries, browsers, visits}) {
  const rows = last30(days, today);
  const stat = (label, value) => `<div><dt>${label}</dt><dd>${num(value)}</dd></div>`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>방문 기록</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>방문 기록</h1>
<dl class="totals">${stat('누적', total)}${stat('오늘', rows[29].n)}${stat('최근 30일 하루 방문자 합계', rows.reduce((sum, d) => sum + d.n, 0))}</dl>
<h2>최근 30일</h2>
<p class="legend"><i class="old"></i>재방문<i class="new"></i>처음 방문</p>
${chart(rows)}
<div class="ranks">
${ranking('어디서 왔나 (30일)', refs, (name) => name ?? NO_REF)}
${ranking('나라 (30일)', countries, countryName)}
${ranking('브라우저 (30일)', browsers, (name) => name ?? UNKNOWN)}
</div>
<h2>방문 목록 <span class="muted">최신순, 최대 200건</span></h2>
${visits.length ? `<table>
<thead><tr><th>날짜</th><th>시각</th><th>어디서</th><th>나라</th><th>브라우저</th><th>처음/재방문</th></tr></thead>
<tbody>
${visits.map(visitRow).join('\n')}
</tbody>
</table>` : '<p class="muted">아직 기록이 없습니다.</p>'}
</main>
</body>
</html>`;
}
