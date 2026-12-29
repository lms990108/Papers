import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 1바이트 10110101의 자리값을 더해 181을 얻고, 4비트씩 묶어 16진수 b5로 읽는다.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BITS = [1, 0, 1, 1, 0, 1, 0, 1];
const PLACES = [128, 64, 32, 16, 8, 4, 2, 1];
const X = (i) => 76 + i * 58 + (i >= 4 ? 16 : 0);

export default function BitsByteValue() {
  return (
    <Viz title="1바이트 읽기: 10110101" caption="위의 자리값 가운데 비트가 1인 칸만 더하면 10진수가 되고, 4비트씩 묶으면 16진수 두 글자가 됩니다.">
      <svg viewBox="0 0 600 224" className={s.svg} role="img" aria-label="비트 10110101의 자리값은 128, 64, 32, 16, 8, 4, 2, 1이다. 1인 자리 128, 32, 16, 4, 1을 더하면 181이다. 앞 4비트 1011은 16진수 b, 뒤 4비트 0101은 5라서 b5이다.">
        <text x={14} y={30} className={s.ts}>자리값</text>
        <text x={14} y={66} className={s.ts}>비트</text>
        {BITS.map((b, i) => (
          <g key={i}>
            <text x={X(i) + 24} y={30} textAnchor="middle" className={s.t} style={{fontWeight: b ? 700 : 400}}>{PLACES[i]}</text>
            <rect x={X(i)} y={42} width={48} height={38} rx={6} fill={b ? tint('var(--va)', 22) : SURF} stroke={b ? 'var(--va)' : LINE} />
            <text x={X(i) + 24} y={66} textAnchor="middle" className={s.t} style={{fontSize: 17, fontWeight: 700}}>{b}</text>
          </g>
        ))}
        <text x={308} y={108} textAnchor="middle" className={s.t}>128 + 32 + 16 + 4 + 1 = 181</text>
        {[0, 4].map((start, k) => (
          <g key={start}>
            <path d={`M ${X(start)} 124 v 8 H ${X(start + 3) + 48} v -8`} fill="none" stroke="var(--vb)" strokeWidth={1.5} />
            <text x={(X(start) + X(start + 3) + 48) / 2} y={152} textAnchor="middle" className={s.ts}>{k === 0 ? '8 + 2 + 1 = 11' : '4 + 1 = 5'}</text>
            <rect x={(X(start) + X(start + 3) + 48) / 2 - 24} y={164} width={48} height={36} rx={6} fill={tint('var(--vb)', 22)} stroke="var(--vb)" />
            <text x={(X(start) + X(start + 3) + 48) / 2} y={188} textAnchor="middle" className={s.t} style={{fontSize: 17, fontWeight: 700}}>{k === 0 ? 'b' : '5'}</text>
          </g>
        ))}
        <text x={308} y={219} textAnchor="middle" className={s.ts}>16진수 0xb5</text>
      </svg>
    </Viz>
  );
}
