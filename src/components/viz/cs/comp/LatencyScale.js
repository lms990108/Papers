import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 지연의 자릿수 감각. 가로축은 로그 눈금: 1ns에서 100ms까지, 한 칸이 10배.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const X0 = 150;
const STEP = 50;
const x = (ns) => X0 + Math.log10(ns) * STEP;

const ROWS = [
  ['CPU 캐시', 1, '약 1~수십 ns', 30],
  ['RAM', 100, '약 100 ns', 100],
  ['SSD (NVMe)', 1e5, '약 0.1 ms', 1e5],
  ['같은 데이터센터', 5e5, '약 0.5 ms', 5e5],
  ['먼 대륙 왕복', 1e8, '약 100 ms 이상', 1e8],
];
const TICKS = [['1ns', 1], ['10', 10], ['100', 100], ['1µs', 1e3], ['10', 1e4], ['100', 1e5], ['1ms', 1e6], ['10', 1e7], ['100', 1e8]];

export default function LatencyScale() {
  return (
    <Viz title="데이터가 있는 곳과 기다리는 시간" caption="정확한 측정값이 아닌 자릿수 감각입니다. 눈금 한 칸이 10배라서 막대가 한 칸 길면 10배 느립니다.">
      <svg viewBox="0 0 600 220" className={s.svg} role="img" aria-label="로그 눈금 막대. CPU 캐시는 1에서 수십 나노초, RAM은 약 100나노초, NVMe SSD는 약 0.1밀리초, 같은 데이터센터 네트워크 왕복은 약 0.5밀리초, 먼 대륙 왕복은 100밀리초 이상이다.">
        {TICKS.map(([label, ns]) => (
          <g key={ns}>
            <line x1={x(ns)} y1={8} x2={x(ns)} y2={192} stroke={LINE} strokeDasharray="3 3" />
            <text x={x(ns)} y={208} textAnchor="middle" className={s.ts}>{label}</text>
          </g>
        ))}
        {ROWS.map(([name, , label, end], i) => {
          const y = 14 + i * 36;
          const inside = x(end) > 420;
          return (
            <g key={name}>
              <text x={X0 - 10} y={y + 18} textAnchor="end" className={s.t}>{name}</text>
              <rect x={X0} y={y} width={x(end) - X0} height={26} rx={4} fill={tint('var(--va)', 30)} stroke="var(--va)" />
              <text x={inside ? x(end) - 8 : x(end) + 8} y={y + 18} textAnchor={inside ? 'end' : 'start'} className={s.t} style={{fontSize: 12}}>{label}</text>
            </g>
          );
        })}
      </svg>
    </Viz>
  );
}
