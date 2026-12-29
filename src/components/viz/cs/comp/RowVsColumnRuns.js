import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 같은 4행을 행 순서와 열 순서로 늘어놓으면, 열 순서에서 같은 값이 붙는다.

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const COLORS = ['var(--va)', 'var(--vok)', 'var(--vb)'];
const ROWS = [
  ['09:01', 'ok', '/chat'],
  ['09:02', 'ok', '/chat'],
  ['09:03', 'ok', '/chat'],
  ['09:04', 'ok', '/chat'],
];

function Line({y, cells}) {
  return cells.map(([text, c], i) => (
    <g key={i}>
      <rect x={6 + i * 49} y={y} width={47} height={28} rx={3} fill={tint(COLORS[c], 22)} stroke={COLORS[c]} />
      <text x={6 + i * 49 + 23.5} y={y + 19} textAnchor="middle" className={s.t} style={{fontSize: 11}}>{text}</text>
    </g>
  ));
}

export default function RowVsColumnRuns() {
  const rowOrder = ROWS.flatMap((r) => r.map((v, c) => [v, c]));
  const colOrder = [0, 1, 2].flatMap((c) => ROWS.map((r) => [r[c], c]));
  return (
    <Viz title="같은 로그 4줄을 적는 두 순서" caption="색은 열(시각, 상태, 경로)입니다. 열 순서로 적으면 ok 4개와 /chat 4개가 붙어서 '4번'이라고 줄여 적을 수 있습니다.">
      <svg viewBox="0 0 600 140" className={s.svg} role="img" aria-label="행 순서로 적으면 시각, ok, /chat이 번갈아 나와 같은 값이 이어지지 않는다. 열 순서로 적으면 시각 4개, ok 4개, /chat 4개가 이어진다.">
        <text x={6} y={20} className={s.t} style={{fontWeight: 700}}>행 순서: 이어지는 같은 값이 없음</text>
        <Line y={30} cells={rowOrder} />
        <text x={6} y={94} className={s.t} style={{fontWeight: 700}}>열 순서: ok 4번, /chat 4번</text>
        <Line y={104} cells={colOrder} />
      </svg>
    </Viz>
  );
}
