import React from 'react';
import {Viz, styles as s} from '../../Viz';

// FP32, FP16, BF16, INT8의 비트 배치를 같은 축척(1비트 = 14px)으로 비교.

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const U = 14;
const X0 = 70;

const ROWS = [
  {name: 'FP32', size: '4바이트', parts: [['부호', 1, 'var(--vc)'], ['지수 8', 8, 'var(--vb)'], ['가수 23', 23, 'var(--va)']]},
  {name: 'FP16', size: '2바이트', parts: [['', 1, 'var(--vc)'], ['지수 5', 5, 'var(--vb)'], ['가수 10', 10, 'var(--va)']]},
  {name: 'BF16', size: '2바이트', parts: [['', 1, 'var(--vc)'], ['지수 8', 8, 'var(--vb)'], ['가수 7', 7, 'var(--va)']]},
  {name: 'INT8', size: '1바이트', parts: [['정수 8', 8, 'var(--vok)']]},
];

export default function FloatLayouts() {
  return (
    <Viz title="숫자 하나가 쓰는 비트" caption="보라는 부호 1비트, 주황은 지수, 파랑은 가수입니다. 지수가 넓으면 담는 범위가 넓고 가수가 넓으면 정밀합니다. INT8은 정수라서 지수와 가수가 없습니다.">
      <svg viewBox="0 0 600 196" className={s.svg} role="img" aria-label="FP32는 부호 1, 지수 8, 가수 23비트로 4바이트. FP16은 부호 1, 지수 5, 가수 10비트로 2바이트. BF16은 부호 1, 지수 8, 가수 7비트로 2바이트. INT8은 정수 8비트로 1바이트.">
        {ROWS.map((r, i) => {
          const y = 16 + i * 46;
          let x = X0;
          const end = X0 + r.parts.reduce((a, p) => a + p[1], 0) * U;
          return (
            <g key={r.name}>
              <text x={14} y={y + 20} className={s.t} style={{fontWeight: 700}}>{r.name}</text>
              {r.parts.map(([label, bits, color]) => {
                const px = x;
                x += bits * U;
                return (
                  <g key={color}>
                    <rect x={px} y={y} width={bits * U} height={30} fill={tint(color, 24)} stroke={color} />
                    {bits > 1 ? <text x={px + (bits * U) / 2} y={y + 20} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{label}</text> : null}
                  </g>
                );
              })}
              <text x={end + 10} y={y + 20} className={s.ts}>{r.size}</text>
            </g>
          );
        })}
      </svg>
    </Viz>
  );
}
