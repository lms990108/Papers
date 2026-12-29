import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {LINE, tint} from './kit';

// 같은 값 7개: 왼쪽은 4,2,6,1,3,5,7 순서, 오른쪽은 1~7 순서로 넣은 이진 탐색 트리.
const BAL = {4: [150, 58], 2: [82, 118], 6: [218, 118], 1: [48, 178], 3: [116, 178], 5: [184, 178], 7: [252, 178]};
const BE = [[4, 2], [4, 6], [2, 1], [2, 3], [6, 5], [6, 7]];
const SKEW = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((v, i) => [v, [342 + i * 36, 58 + i * 30]]));
const SE = [1, 2, 3, 4, 5, 6].map((v) => [v, v + 1]);

function Tree({pos, edges, path}) {
  return (
    <g>
      {edges.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={pos[a][0]} y1={pos[a][1]} x2={pos[b][0]} y2={pos[b][1]} stroke={path.includes(a) && path.includes(b) ? 'var(--vb)' : LINE} strokeWidth={path.includes(a) && path.includes(b) ? 2.4 : 1.4} />
      ))}
      {Object.entries(pos).map(([v, [x, y]]) => {
        const on = path.includes(Number(v));
        return (
          <g key={v}>
            <circle cx={x} cy={y} r={13} fill={on ? tint('var(--vb)', 25) : 'var(--ifm-background-surface-color)'} stroke={on ? 'var(--vb)' : LINE} strokeWidth={1.5} />
            <text x={x} y={y + 4} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{v}</text>
          </g>
        );
      })}
    </g>
  );
}

export default function TreeShape() {
  return (
    <Viz title="같은 값 7개로 만든 두 트리에서 7 찾기" caption="주황 길이 7을 찾으며 비교한 노드입니다. 넣은 순서만 달랐습니다.">
      <div>
        <svg viewBox="0 0 600 260" className={s.svg} role="img" aria-label="왼쪽의 고른 트리는 4, 6, 7 세 노드를 비교해 7을 찾는다. 오른쪽의 한 줄로 늘어진 트리는 1부터 7까지 일곱 노드를 모두 비교한다.">
          <text x={150} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>4, 2, 6, 1, 3, 5, 7 순서</text>
          <text x={450} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>1, 2, 3, 4, 5, 6, 7 순서</text>
          <line x1={300} y1={8} x2={300} y2={252} stroke={LINE} />
          <Tree pos={BAL} edges={BE} path={[4, 6, 7]} />
          <Tree pos={SKEW} edges={SE} path={[1, 2, 3, 4, 5, 6, 7]} />
          <text x={150} y={232} textAnchor="middle" className={s.t}>비교 3번</text>
          <text x={380} y={232} textAnchor="middle" className={s.t}>비교 7번</text>
        </svg>
      </div>
    </Viz>
  );
}
