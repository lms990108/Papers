import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 0ms 쓰기 → 10ms 성공 → 50ms 팔로워에서 읽기(옛 값) → 200ms 복제 도착 → 300ms 읽기(새 값)
// 시간 축은 순서를 보이기 위한 것이라 간격은 비례가 아니다. viewBox 600 x 250.

const LINE = 'var(--ifm-color-emphasis-300)';
const LANES = [['사용자', 50], ['리더', 130], ['팔로워', 210]];

function Arrow({x1, y1, x2, y2, color, dashed}) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.8} strokeDasharray={dashed ? '5 4' : undefined} markerEnd="url(#cs-consist-arrow)" />;
}

export default function ConsistencyStaleRead() {
  return (
    <Viz title="방금 쓴 글이 목록에 없다" caption="시간 값은 설명용이고 가로 간격은 시간에 비례하지 않습니다.">
      <div>
        <svg viewBox="0 0 600 250" className={s.svg} role="img" aria-label="0ms에 사용자가 리더에 글을 쓰고 10ms에 성공을 받는다. 50ms에 팔로워에서 목록을 읽으면 글이 없다. 리더의 변경은 200ms에야 팔로워에 도착하고, 300ms에 다시 읽으면 글이 보인다.">
          <defs>
            <marker id="cs-consist-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ifm-color-emphasis-700)" />
            </marker>
          </defs>
          {LANES.map(([name, y]) => (
            <g key={name}>
              <text x={60} y={y + 4} textAnchor="end" className={s.t} style={{fontWeight: 700}}>{name}</text>
              <line x1={72} y1={y} x2={590} y2={y} stroke={LINE} />
            </g>
          ))}
          <Arrow x1={90} y1={50} x2={120} y2={128} color="var(--va)" />
          <text x={90} y={30} textAnchor="middle" className={s.ts}>0ms 글 쓰기</text>
          <Arrow x1={135} y1={130} x2={165} y2={52} color="var(--vok)" />
          <text x={175} y={30} textAnchor="middle" className={s.ts}>10ms 성공</text>
          <Arrow x1={230} y1={50} x2={260} y2={208} color="var(--vb)" />
          <Arrow x1={275} y1={210} x2={305} y2={52} color="var(--vbad)" />
          <text x={280} y={30} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>50ms 읽기: 글 없음</text>
          <Arrow x1={125} y1={130} x2={390} y2={208} color="var(--vc)" dashed />
          <text x={390} y={232} textAnchor="middle" className={s.ts}>200ms 복제 도착</text>
          <Arrow x1={450} y1={50} x2={480} y2={208} color="var(--vb)" />
          <Arrow x1={495} y1={210} x2={525} y2={52} color="var(--vok)" />
          <text x={492} y={30} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>300ms 읽기: 글 있음</text>
        </svg>
      </div>
    </Viz>
  );
}
