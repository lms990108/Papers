import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 요청 20개의 응답 시간을 작은 순서로 세운 막대. 평균 261.7ms, p50 102ms, p95 900ms.
// 세로축은 2400ms를 180px로. viewBox 600 x 240.

const V = [80, 85, 88, 90, 92, 95, 96, 98, 100, 102, 105, 108, 110, 115, 120, 130, 140, 180, 900, 2400];
const BASE = 200;
const h = (v) => (v / 2400) * 170;
const x = (i) => 40 + i * 27;

export default function LatencyBars() {
  return (
    <Viz title="요청 20개의 응답 시간" caption="작은 순서로 세웠습니다. 점선이 평균이고, 20개 중 18개가 평균보다 아래입니다.">
      <div>
        <svg viewBox="0 0 600 240" className={s.svg} role="img" aria-label="요청 20개 중 18개는 80에서 180ms이고 두 개가 900ms와 2400ms이다. 평균은 261.7ms로 대부분의 요청보다 훨씬 크다. p50은 102ms, p95는 900ms이다.">
          <line x1={34} y1={BASE} x2={586} y2={BASE} stroke="var(--ifm-color-emphasis-300)" />
          {V.map((v, i) => {
            const c = i === 9 ? 'var(--vok)' : i === 18 ? 'var(--vb)' : v > 800 ? 'var(--vbad)' : 'var(--va)';
            return <rect key={i} x={x(i)} y={BASE - h(v)} width={20} height={h(v)} fill={c} />;
          })}
          <line x1={34} y1={BASE - h(261.7)} x2={586} y2={BASE - h(261.7)} stroke="var(--vc)" strokeWidth={2} strokeDasharray="6 4" />
          <text x={40} y={BASE - h(261.7) - 7} className={s.t} style={{fill: 'var(--vc)', fontWeight: 700}}>평균 261.7ms</text>
          <text x={x(9) + 10} y={218} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>p50 102ms</text>
          <text x={x(18) - 6} y={BASE - h(900) - 6} textAnchor="end" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 700}}>p95 900ms</text>
          <text x={x(19) - 6} y={BASE - h(2400) + 10} textAnchor="end" className={s.ts}>가장 느린 요청 2400ms</text>
          <text x={x(0) + 10} y={218} textAnchor="middle" className={s.ts}>1번째</text>
          <text x={x(19) + 4} y={218} textAnchor="middle" className={s.ts}>20번째</text>
        </svg>
      </div>
    </Viz>
  );
}
