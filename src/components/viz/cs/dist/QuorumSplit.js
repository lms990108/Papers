import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 5대는 3|2로, 4대는 2|2로 갈라진 상황. viewBox 600 x 230.

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Group({x, y, ids, ok, text}) {
  const c = ok ? 'var(--vok)' : 'var(--vbad)';
  return (
    <g>
      <rect x={x} y={y} width={ids.length * 52 + 12} height={50} rx={8} fill={tint(c, 10)} stroke={c} />
      {ids.map((id, i) => (
        <g key={id}>
          <circle cx={x + 32 + i * 52} cy={y + 25} r={17} fill={SURF} stroke={c} strokeWidth={1.8} />
          <text x={x + 32 + i * 52} y={y + 29} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{id}</text>
        </g>
      ))}
      <text x={x + ids.length * 26 + 6} y={y + 68} textAnchor="middle" className={s.ts} style={{fill: c, fontWeight: 700}}>{text}</text>
    </g>
  );
}

function Cut({x, y}) {
  return (
    <g>
      <line x1={x} y1={y - 6} x2={x} y2={y + 56} stroke="var(--vbad)" strokeWidth={2.5} strokeDasharray="6 5" />
      <text x={x} y={y - 12} textAnchor="middle" className={s.ts}>네트워크 끊김</text>
    </g>
  );
}

export default function QuorumSplit() {
  return (
    <Viz title="네트워크가 갈라졌을 때 누가 쓰기를 받나" caption="과반을 모은 쪽만 리더를 두고 쓰기를 받습니다.">
      <div>
        <svg viewBox="0 0 600 230" className={s.svg} role="img" aria-label="5대가 3대와 2대로 갈리면 3대 쪽만 과반이라 쓰기를 받고 2대 쪽은 멈춘다. 4대가 2대와 2대로 갈리면 어느 쪽도 과반 3대를 채우지 못해 양쪽 다 멈춘다.">
          <text x={20} y={20} className={s.t} style={{fontWeight: 700}}>5대 (과반 3)</text>
          <Group x={60} y={34} ids={[1, 2, 3]} ok text="3대: 쓰기 받음" />
          <Cut x={300} y={34} />
          <Group x={380} y={34} ids={[4, 5]} text="2대: 쓰기 거절" />
          <text x={20} y={134} className={s.t} style={{fontWeight: 700}}>4대 (과반 3)</text>
          <Group x={112} y={148} ids={[1, 2]} text="2대: 쓰기 거절" />
          <Cut x={300} y={148} />
          <Group x={372} y={148} ids={[3, 4]} text="2대: 쓰기 거절" />
        </svg>
      </div>
    </Viz>
  );
}
