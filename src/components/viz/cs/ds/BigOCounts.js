import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {LINE, tint} from './kit';

// n = 10,000일 때 다섯 모양의 횟수. 막대 길이는 로그 눈금(10배마다 같은 길이).
const ROWS = [
  ['O(1)', 'ID로 dict에서 꺼내기', 1, '1'],
  ['O(log n)', '정렬된 목록에서 이진 탐색', 14, '14'],
  ['O(n)', '목록 처음부터 훑기', 10000, '10,000'],
  ['O(n log n)', '정렬하기', 132877, '약 133,000'],
  ['O(n²)', '모든 쌍 비교(자기 포함)', 100000000, '100,000,000'],
];
const X = 200;
const UNIT = 36; // 10배당 길이

export default function BigOCounts() {
  return (
    <Viz title="문서가 1만 건일 때 필요한 횟수" caption="눈금 한 칸이 100배인 로그 눈금입니다. 보통 눈금으로 그리면 맨 아랫줄 말고는 거의 보이지 않습니다.">
      <div>
        <svg viewBox="0 0 600 250" className={s.svg} role="img" aria-label="n이 1만일 때 연산 횟수. O(1)은 1번, O(log n)은 14번, O(n)은 1만 번, O(n log n)은 약 13만 3천 번, O(n²)은 1억 번이다.">
          {[0, 2, 4, 6, 8].map((k) => (
            <g key={k}>
              <line x1={X + k * UNIT} y1={10} x2={X + k * UNIT} y2={218} stroke={LINE} strokeDasharray="3 4" />
              <text x={X + k * UNIT} y={236} textAnchor="middle" className={s.ts}>{['1', '100', '1만', '100만', '1억'][k / 2]}</text>
            </g>
          ))}
          {ROWS.map(([name, ex, v, label], i) => {
            const y = 16 + i * 40;
            const w = Math.max(3, Math.log10(v) * UNIT);
            const c = i < 2 ? 'var(--vok)' : i < 4 ? 'var(--va)' : 'var(--vb)';
            return (
              <g key={name}>
                <text x={12} y={y + 12} className={s.t} style={{fontWeight: 700}}>{name}</text>
                <text x={12} y={y + 27} className={s.ts}>{ex}</text>
                <rect x={X} y={y + 4} width={w} height={22} rx={3} fill={tint(c, 35)} stroke={c} />
                <text x={X + w + 8} y={y + 20} className={s.t} style={{fontSize: 12}}>{label}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </Viz>
  );
}
