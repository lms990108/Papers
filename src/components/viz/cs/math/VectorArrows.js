import React from 'react';
import {Viz, styles as s} from '../../Viz';

// q=(3,4), a=(4,3), b=(0,10). 1단위 = 26px, 원점 (60, 290).

const LINE = 'var(--ifm-color-emphasis-300)';
const O = [60, 290];
const U = 26;
const P = ([x, y]) => [O[0] + x * U, O[1] - y * U];
const VECS = [
  ['q = (3, 4) 질문', [3, 4], 'var(--va)'],
  ['a = (4, 3) 문서', [4, 3], 'var(--vok)'],
  ['b = (0, 10) 문서', [0, 10], 'var(--vb)'],
];

export default function VectorArrows() {
  return (
    <Viz title="벡터는 방향과 길이가 있는 화살표" caption="a는 q와 방향이 가깝고 길이가 같습니다. b는 방향이 더 벌어졌지만 길이가 두 배입니다.">
      <svg viewBox="0 0 600 310" className={s.svg} role="img" aria-label="평면에 q (3,4), a (4,3), b (0,10) 화살표. a는 q 바로 옆 방향이고 b는 세로 방향으로 길게 뻗는다.">
        <defs>
          {VECS.map(([, , c], i) => (
            <marker key={i} id={`cs-vec-arrow-${i}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
            </marker>
          ))}
        </defs>
        {[0, 2, 4, 6, 8, 10].map((k) => (
          <g key={k}>
            <line x1={O[0]} y1={O[1] - k * U} x2={O[0] + 8 * U} y2={O[1] - k * U} stroke={LINE} strokeDasharray="3 3" />
            <text x={O[0] - 8} y={O[1] - k * U + 4} textAnchor="end" className={s.ts}>{k}</text>
          </g>
        ))}
        {[2, 4, 6, 8].map((k) => (
          <text key={k} x={O[0] + k * U} y={O[1] + 16} textAnchor="middle" className={s.ts}>{k}</text>
        ))}
        {VECS.map(([label, v, c], i) => {
          const [x, y] = P(v);
          return (
            <g key={label}>
              <line x1={O[0]} y1={O[1]} x2={x} y2={y} stroke={c} strokeWidth={2.5} markerEnd={`url(#cs-vec-arrow-${i})`} />
              <rect x={330} y={40 + i * 34} width={16} height={16} rx={3} fill={c} />
              <text x={354} y={53 + i * 34} className={s.t}>{label}</text>
            </g>
          );
        })}
        <text x={330} y={170} className={s.ts}>길이: q 5, a 5, b 10</text>
      </svg>
    </Viz>
  );
}
