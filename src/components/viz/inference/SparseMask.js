import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../Viz';

// 16 token의 causal 점수 표(아래 삼각)에서 방식별로 어느 칸을 계산하는지 보여 준다.
// 중요도와 indexer 점수는 설명용 고정값이다. 본문 숫자: k = 3, indexer 한 칸 = 본 어텐션 한 칸의 1/10.

const N = 16;
const K = 3; // sliding window 폭 W와 top-k의 k를 같게 둔다
const NEED_MIN = 0.15; // 중요도가 이 값 이상이면 "정말 필요한 key"
const IDX_COST = 0.1;
const FULL = (N * (N + 1)) / 2; // 136

// NEED[q][k]: query q가 key k에 두는 정답 비율(합 1). 0번 key는 맨 앞 token, 나머지는 멀리 있는 참조와 자기 자신.
const NEED = [
  {0: 1},
  {0: 0.6, 1: 0.4},
  {0: 0.3, 1: 0.2, 2: 0.5},
  {0: 0.3, 2: 0.2, 3: 0.5},
  {0: 0.4, 1: 0.35, 4: 0.25},
  {0: 0.25, 2: 0.5, 5: 0.25},
  {0: 0.2, 3: 0.5, 6: 0.3},
  {5: 0.3, 6: 0.2, 7: 0.5},
  {0: 0.2, 2: 0.6, 8: 0.2},
  {0: 0.25, 4: 0.45, 9: 0.3},
  {8: 0.3, 9: 0.2, 10: 0.5},
  {0: 0.3, 6: 0.4, 11: 0.3},
  {10: 0.2, 11: 0.3, 12: 0.5},
  {2: 0.2, 9: 0.45, 13: 0.35},
  {0: 0.2, 5: 0.5, 14: 0.3},
  {0: 0.3, 3: 0.4, 15: 0.3},
];
// indexer가 잘못 높게 친 key. query 9와 13에서 필요한 key 하나가 밀려난다.
const TRAP = {9: 6, 13: 11};
const idxScore = (q, k) => (NEED[q][k] || 0) + 0.02 * (((7 * q + 3 * k) % 5) / 5) + (TRAP[q] === k ? 0.3 : 0);

const METHODS = [
  {id: 'full', label: 'full attention'},
  {id: 'win', label: `sliding window (W = ${K})`},
  {id: 'dsa', label: `indexer top-k (k = ${K})`},
];

const pick = (m, q) => {
  const ks = Array.from({length: q + 1}, (_, i) => i);
  if (m === 'full') return ks;
  if (m === 'win') return ks.slice(-K);
  return ks
    .sort((a, b) => idxScore(q, b) - idxScore(q, a) || a - b)
    .slice(0, K)
    .sort((a, b) => a - b);
};

const SEL = {};
METHODS.forEach((m) => {
  SEL[m.id] = Array.from({length: N}, (_, q) => pick(m.id, q));
});

const needed = (q) => Object.keys(NEED[q]).map(Number).filter((k) => NEED[q][k] >= NEED_MIN);
const missed = (m, q) => needed(q).filter((k) => !SEL[m][q].includes(k));
const missMass = (m, q) => missed(m, q).reduce((a, k) => a + NEED[q][k], 0);
const cellsOf = (m) => SEL[m].reduce((a, r) => a + r.length, 0);
const costOf = (m) => cellsOf(m) + (m === 'dsa' ? FULL * IDX_COST : 0);

const nm = (k) => `t${k + 1}`;
const list = (ks) => ks.map(nm).join(', ');
const pct = (x) => `${Math.round(x * 100)}%`;
const mix = (c, p) => `color-mix(in srgb, var(${c}) ${p}%, transparent)`;

// 좌표
const W = 520;
const C = 21;
const GX = 38;
const GY = 30;
const GB = GY + N * C; // 366
const SB = 446; // 중요도 막대의 바닥
const SC = 60; // 중요도 1.0의 막대 높이(px)
const BAR_X = GX;
const BAR_W = 380;
const BY1 = 506;
const BY2 = 528;
const H = 570;

const OK = mix('--vok', 78);
const BAD = mix('--vbad', 82);
const USED = mix('--va', 40);

function cellKind(m, q, k) {
  if (k > q) return 'future';
  const read = SEL[m][q].includes(k);
  const need = (NEED[q][k] || 0) >= NEED_MIN;
  if (read && need) return 'ok';
  if (need) return 'miss';
  return read ? 'used' : 'none';
}

const FILL = {
  future: {fill: 'var(--ifm-color-emphasis-200)', opacity: 0.45, stroke: 'none'},
  none: {fill: 'var(--ifm-color-emphasis-100)', opacity: 1, stroke: 'var(--ifm-color-emphasis-200)'},
  used: {fill: USED, opacity: 1, stroke: 'none'},
  ok: {fill: OK, opacity: 1, stroke: 'none'},
  miss: {fill: BAD, opacity: 1, stroke: 'none'},
};

export default function SparseMask() {
  const [m, setM] = useState('dsa');
  const [q, setQ] = useState(9);

  const cells = cellsOf(m);
  const cost = costOf(m);
  const rowsMissed = Array.from({length: N}, (_, i) => missed(m, i).length > 0).filter(Boolean).length;
  const read = SEL[m][q];
  const miss = missed(m, q);
  const mass = missMass(m, q);
  const wrong = read.filter((k) => (NEED[q][k] || 0) < NEED_MIN);
  const costBarW = (x) => (x / FULL) * BAR_W;
  const mainW = costBarW(cells);
  const idxW = m === 'dsa' ? costBarW(FULL * IDX_COST) : 0;

  let note;
  if (m === 'full') {
    note = `t${q + 1} 행은 앞의 ${q + 1}개를 모두 읽어서 놓치는 key가 없습니다. 대신 전체로 ${FULL}칸을 전부 계산합니다.`;
  } else if (m === 'win') {
    note = miss.length
      ? `window는 위치만 봅니다. 최근 ${K}개 밖에 있는 필요한 key ${list(miss)}를 읽지 못했고, 이 행에서 빠진 몫이 ${pct(mass)}입니다. 필요한 key가 어디 있든 같은 자리만 읽기 때문입니다.`
      : `이 행은 필요한 key가 모두 최근 ${K}개 안에 있어서 window로 충분합니다. 다른 행을 눌러 window 밖의 key가 필요한 행을 찾아보세요.`;
  } else if (miss.length) {
    note = `indexer가 필요하지 않은 ${list(wrong)}를 높게 점수 매겨서 필요한 ${list(miss)}(중요도 ${pct(mass)})를 고르지 못했습니다. 이 token의 출력에는 그 key의 정보가 빠집니다. 위치가 아니라 점수가 틀린 경우입니다.`;
  } else {
    note = `indexer가 필요한 key ${list(needed(q))}를 모두 골랐습니다. window와 달리 멀리 있는 key에도 닿습니다. 다만 비용에는 모든 query가 과거 key를 가볍게 훑는 몫(${fmt(FULL * IDX_COST, 1)}칸)이 붙습니다.`;
  }

  return (
    <Viz
      title="어떤 칸을 계산하는지: full, window, indexer top-k"
      caption={`행이 지금 token(query), 열이 읽을 후보(key)이고 위쪽 삼각형은 뒤를 가린 칸입니다. 중요도는 설명용 고정값이며 15% 이상이면 정말 필요한 key로 칩니다. 방식을 바꾸며 빨강 칸이 어느 행에 생기는지 찾아보세요. N = 16이라 줄어드는 폭이 작아 보이고, 본문의 N = 128,000, k = 2,048에서는 같은 가정(indexer 한 칸 = 1/10)으로 약 8.6배 적습니다.`}
    >
      <Controls>
        {METHODS.map((x) => (
          <Btn key={x.id} on={m === x.id} onClick={() => setM(x.id)}>
            {x.label}
          </Btn>
        ))}
      </Controls>
      <Controls>
        <Btn onClick={() => setQ(Math.max(0, q - 1))}>이전 query</Btn>
        <Btn onClick={() => setQ(Math.min(N - 1, q + 1))}>다음 query</Btn>
        <span className={s.ts}>지금 query: t{q + 1} (행을 눌러도 됩니다)</span>
      </Controls>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="16 token의 causal 어텐션 점수 표에서 방식별로 계산하는 칸과 놓치는 key를 보여 주는 그림">
        <text x={GX} y={14} className={s.ts}>key (읽는 후보) →</text>
        <text x={12} y={GY + (N * C) / 2} className={s.ts} textAnchor="middle" transform={`rotate(-90 12 ${GY + (N * C) / 2})`}>query ↓</text>
        {Array.from({length: N}, (_, k) => (
          <text key={`c${k}`} x={GX + k * C + C / 2} y={GY - 5} textAnchor="middle" className={s.ts}>{k + 1}</text>
        ))}
        {Array.from({length: N}, (_, i) => (
          <text key={`r${i}`} x={GX - 6} y={GY + i * C + C / 2 + 4} textAnchor="end" className={s.ts} style={i === q ? {fill: 'var(--vb)', fontWeight: 700} : undefined}>{i + 1}</text>
        ))}
        {Array.from({length: N}, (_, i) =>
          Array.from({length: N}, (_, k) => {
            const kind = cellKind(m, i, k);
            const f = FILL[kind];
            const x = GX + k * C;
            const y = GY + i * C;
            return (
              <g key={`${i}-${k}`}>
                <rect x={x + 1} y={y + 1} width={C - 2} height={C - 2} rx={3} fill={f.fill} fillOpacity={f.opacity} stroke={f.stroke} />
                {kind === 'miss' ? (
                  <path d={`M${x + 6} ${y + 6} L${x + C - 6} ${y + C - 6} M${x + C - 6} ${y + 6} L${x + 6} ${y + C - 6}`} stroke="#fff" strokeWidth={2} strokeLinecap="round" />
                ) : null}
              </g>
            );
          }),
        )}
        {Array.from({length: N}, (_, i) => (
          <rect key={`hit${i}`} x={GX} y={GY + i * C} width={N * C} height={C} fill="transparent" style={{cursor: 'pointer'}} onClick={() => setQ(i)} />
        ))}
        <rect x={GX - 1} y={GY + q * C - 1} width={N * C + 2} height={C + 2} rx={4} fill="none" stroke="var(--vb)" strokeWidth={2.5} pointerEvents="none" />

        {/* 범례와 선택한 행 요약 */}
        {[
          ['ok', '필요해서 읽음'],
          ['miss', '필요한데 놓침'],
          ['used', '읽었지만 불필요'],
          ['none', '안 읽음'],
          ['future', '가림 (뒤쪽)'],
        ].map(([kind, label], i) => {
          const f = FILL[kind];
          const y = GY + 4 + i * 24;
          return (
            <g key={kind}>
              <rect x={392} y={y} width={16} height={16} rx={3} fill={f.fill} fillOpacity={f.opacity} stroke={f.stroke} />
              {kind === 'miss' ? <path d={`M397 ${y + 5} L403 ${y + 11} M403 ${y + 5} L397 ${y + 11}`} stroke="#fff" strokeWidth={2} strokeLinecap="round" /> : null}
              <text x={414} y={y + 13} className={s.ts}>{label}</text>
            </g>
          );
        })}
        <text x={392} y={GY + 150} className={s.t} style={{fontWeight: 700}}>query t{q + 1}</text>
        <text x={392} y={GY + 170} className={s.ts}>{read.length > 4 ? `읽음: ${read.length}개 전부` : `읽음: ${read.map((k) => k + 1).join(', ')}`}</text>
        <text x={392} y={GY + 188} className={s.ts} style={miss.length ? {fill: 'var(--vbad)', fontWeight: 700} : undefined}>
          {miss.length ? `놓침: ${miss.map((k) => k + 1).join(', ')} (${pct(mass)})` : '놓침: 없음'}
        </text>

        {/* 선택한 행: 정답 중요도와 읽은 key */}
        <text x={GX} y={GB + 22} className={s.ts}>query t{q + 1}: key별 정답 중요도(%, 막대)와 읽은 key(막대 아래 칸)</text>
        {Array.from({length: N}, (_, k) => {
          const x = GX + k * C;
          if (k > q) return <line key={k} x1={x + 5} y1={SB} x2={x + C - 5} y2={SB} stroke="var(--ifm-color-emphasis-300)" />;
          const w = NEED[q][k] || 0;
          const kind = cellKind(m, q, k);
          const h = w * SC;
          const isRead = read.includes(k);
          return (
            <g key={k}>
              <line x1={x + 2} y1={SB} x2={x + C - 2} y2={SB} stroke="var(--ifm-color-emphasis-400)" />
              {w > 0 ? (
                <g>
                  <rect x={x + 3} y={SB - h} width={C - 6} height={h} rx={2} fill={kind === 'miss' ? 'var(--vbad)' : w >= NEED_MIN ? 'var(--vok)' : 'var(--ifm-color-emphasis-400)'} />
                  <text x={x + C / 2} y={SB - h - 4} textAnchor="middle" className={s.ts}>{Math.round(w * 100)}</text>
                </g>
              ) : null}
              <rect x={x + 3} y={SB + 5} width={C - 6} height={8} rx={2} fill={isRead ? (kind === 'ok' ? OK : USED) : 'none'} stroke={isRead ? 'none' : 'var(--ifm-color-emphasis-300)'} strokeDasharray={isRead ? undefined : '2 2'} />
              <text x={x + C / 2} y={SB + 28} textAnchor="middle" className={s.ts}>{k + 1}</text>
            </g>
          );
        })}

        {/* 비용: indexer는 공짜가 아니다 */}
        <text x={GX} y={BY1 - 10} className={s.ts}>비용 (본 어텐션 칸으로 환산, indexer 한 칸 = 1/10)</text>
        <rect x={BAR_X} y={BY1} width={BAR_W} height={16} rx={3} fill={mix('--va', 70)} />
        <text x={BAR_X + BAR_W + 6} y={BY1 + 12} className={s.ts}>full {FULL}</text>
        <rect x={BAR_X} y={BY2} width={Math.max(mainW, 1)} height={16} rx={3} fill={mix('--va', 70)} />
        {idxW > 0 ? <rect x={BAR_X + mainW} y={BY2} width={idxW} height={16} rx={3} fill="var(--vb)" /> : null}
        <text x={BAR_X + mainW + idxW + 6} y={BY2 + 12} className={s.ts}>
          {m === 'dsa' ? `본 ${cells} + indexer ${fmt(FULL * IDX_COST, 1)} = ${fmt(cost, 1)}` : `본 ${cells}`}
        </text>
        <rect x={GX + 270} y={BY2 + 26} width={11} height={11} rx={2} fill={mix('--va', 70)} />
        <text x={GX + 286} y={BY2 + 36} className={s.ts}>본 어텐션</text>
        <rect x={GX + 366} y={BY2 + 26} width={11} height={11} rx={2} fill="var(--vb)" />
        <text x={GX + 382} y={BY2 + 36} className={s.ts}>indexer 훑기</text>
      </svg>
      <Stats>
        <Stat label="본 어텐션 칸 (full 대비)" value={`${cells} / ${FULL} (${Math.round((cells / FULL) * 100)}%)`} />
        <Stat label="indexer까지 합친 비용" value={`${fmt(cost, 1)}칸 (${Math.round((cost / FULL) * 100)}%)`} />
        <Stat label="필요한 key를 놓친 행" value={`${rowsMissed} / ${N}`} tone={rowsMissed > 0 ? 'bad' : 'good'} />
        <Stat label={`t${q + 1} 행에서 빠진 중요도`} value={pct(mass)} tone={mass > 0 ? 'bad' : 'good'} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
