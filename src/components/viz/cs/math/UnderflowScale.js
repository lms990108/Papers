import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 확률 0.01을 n번 곱한 값 10^(-2n)은 n=200(10^-400)에서 64비트 실수 범위 밖이다.

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const x = (exp) => 40 + (-exp / 500) * 520; // exp: 10의 지수 (0 ~ -500)

export default function UnderflowScale() {
  return (
    <Viz title="0.01을 거듭 곱하면 수가 사라진다" caption="가로는 10의 지수입니다. 약 10의 -324승보다 작은 값은 64비트 실수가 담지 못해 0이 됩니다.">
      <svg viewBox="0 0 600 128" className={s.svg} role="img" aria-label="0.01을 10번 곱하면 10의 -20승, 100번 곱하면 10의 -200승이고 200번 곱하면 10의 -400승이어야 하지만 -324승 아래라 0으로 저장된다.">
        <rect x={x(0)} y={46} width={x(-324) - x(0)} height={30} fill={tint('var(--vok)', 24)} stroke="var(--vok)" />
        <rect x={x(-324)} y={46} width={x(-500) - x(-324)} height={30} fill={tint('var(--vbad)', 24)} stroke="var(--vbad)" />
        <text x={(x(0) + x(-324)) / 2} y={66} textAnchor="middle" className={s.t} style={{fontSize: 12}}>값이 남는 구간</text>
        <text x={(x(-324) + x(-500)) / 2} y={66} textAnchor="middle" className={s.t} style={{fontSize: 12}}>0이 되는 구간</text>
        {[[-20, '10번'], [-200, '100번'], [-400, '200번']].map(([e, n]) => (
          <g key={e}>
            <circle cx={x(e)} cy={40} r={4} fill={e < -324 ? 'var(--vbad)' : 'var(--va)'} />
            <text x={x(e)} y={28} textAnchor="middle" className={s.ts}>{n} 곱함</text>
          </g>
        ))}
        {[0, -100, -200, -324, -400, -500].map((e) => (
          <text key={e} x={x(e)} y={96} textAnchor="middle" className={s.ts}>{e}</text>
        ))}
        <text x={300} y={118} textAnchor="middle" className={s.ts}>10의 지수</text>
      </svg>
    </Viz>
  );
}
