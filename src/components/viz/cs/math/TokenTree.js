import React from 'react';
import {Viz, styles as s} from '../../Viz';

// 설명용 확률: 요청(0.5) → 실패(0.4) → 했습니다(0.9). 곱하면 0.18.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Node({x, y, label, on}) {
  return (
    <g>
      <rect x={x} y={y} width={92} height={28} rx={6} fill={on ? tint('var(--va)', 22) : SURF} stroke={on ? 'var(--va)' : LINE} />
      <text x={x + 46} y={y + 19} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: on ? 700 : 400}}>{label}</text>
    </g>
  );
}

function Edge({x1, y1, x2, y2, p, on, dx = 0, dy = 0}) {
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? 'var(--va)' : LINE} strokeWidth={on ? 2 : 1} />
      <text x={(x1 + x2) / 2 + dx} y={(y1 + y2) / 2 - 5 + dy} textAnchor="middle" className={s.ts}>{p}</text>
    </g>
  );
}

export default function TokenTree() {
  return (
    <Viz title="문장은 갈림길을 차례로 고른 결과" caption="설명용 확률입니다. 갈림길마다 확률은 그 앞까지 온 경우 안에서의 비율이고, 더하면 1입니다.">
      <svg viewBox="0 0 600 210" className={s.svg} role="img" aria-label="시작에서 요청 0.5, 서버 0.3, 그 밖 0.2. 요청 뒤에 실패 0.4, 성공 0.6. 요청 실패 뒤에 했습니다 0.9, 그 밖 0.1. 요청 실패 했습니다의 확률은 0.5 곱하기 0.4 곱하기 0.9로 0.18.">
        <Node x={6} y={86} label="시작" on />
        <Edge x1={98} y1={100} x2={164} y2={40} p="0.5" on dx={-12} />
        <Edge x1={98} y1={100} x2={164} y2={104} p="0.3" />
        <Edge x1={98} y1={100} x2={164} y2={168} p="0.2" dx={-12} dy={14} />
        <Node x={164} y={26} label="요청" on />
        <Node x={164} y={90} label="서버" />
        <Node x={164} y={154} label="그 밖" />
        <Edge x1={256} y1={40} x2={326} y2={40} p="0.4" on />
        <Edge x1={256} y1={40} x2={326} y2={104} p="0.6" dx={-12} dy={12} />
        <Node x={326} y={26} label="실패" on />
        <Node x={326} y={90} label="성공" />
        <Edge x1={418} y1={40} x2={490} y2={40} p="0.9" on />
        <Edge x1={418} y1={40} x2={490} y2={104} p="0.1" dx={-12} dy={12} />
        <Node x={490} y={26} label="했습니다" on />
        <Node x={490} y={90} label="그 밖" />
        <text x={594} y={190} textAnchor="end" className={s.t} style={{fontWeight: 700}}>0.5 × 0.4 × 0.9 = 0.18</text>
      </svg>
    </Viz>
  );
}
