import React from 'react';
import {styles as s} from '../../Viz';
import {TipMark, textWidth} from '../../SvgTip';

// 그래프 그림(노드, 간선, 간선 이름표)을 그릴 때 쓰는 작은 도구 모음.
// 개념 단위(개체, 관계)만 그리는 정적 그림에서 같이 쓴다. 모든 요소는 tip(= useSvgTip().tipProps(...)의 결과)을 받으면 hover 풀이가 붙는다.

export const BASE = 'var(--ifm-font-color-base)';
export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 개체 종류별 색: 팀 파랑, 사람 보라, 규정 주황. 맞음 초록, 틀림 빨강.
export const C = {team: 'var(--va)', person: 'var(--vc)', rule: 'var(--vb)', ok: 'var(--vok)', bad: 'var(--vbad)'};

// 개체 노드. cx는 가운데, y는 위쪽.
export function Node({cx, y, w, h = 26, label, color, dashed, textColor = BASE, bold = true, tip}) {
  return (
    <g {...tip}>
      <rect
        x={cx - w / 2}
        y={y}
        width={w}
        height={h}
        rx={8}
        fill={dashed ? 'none' : tint(color, 18)}
        stroke={color}
        strokeWidth={dashed ? 1.5 : 1.8}
        strokeDasharray={dashed ? '4 3' : undefined}
        pointerEvents="all"
      />
      <text x={cx} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fill: textColor, fontWeight: bold ? 700 : 500}}>
        {label}
      </text>
      {tip ? <TipMark x={cx} y={y + h / 2 + 4.5} text={label} bold={bold} /> : null}
    </g>
  );
}

// 방향이 있는 간선. 화살촉은 (x2, y2)에 닿는다.
export function Edge({x1, y1, x2, y2, color = MUTED, sw = 1.8, dash, head = 8, tip}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const bx = x2 - ux * head;
  const by = y2 - uy * head;
  const px = -uy * head * 0.45;
  const py = ux * head * 0.45;
  return (
    <g {...tip}>
      <line x1={x1} y1={y1} x2={bx + ux * 1.5} y2={by + uy * 1.5} stroke={color} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${bx + px},${by + py} ${bx - px},${by - py}`} fill={color} />
      {tip ? <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" /> : null}
    </g>
  );
}

// 간선 위에 얹는 관계 이름표. x, y는 가운데.
export function Pill({x, y, label, color = MUTED, size = 10.5, dashed, tip}) {
  const w = textWidth(label, size) + 10;
  return (
    <g {...tip}>
      <rect x={x - w / 2} y={y - 8} width={w} height={16} rx={8} fill={SURF} stroke={color} strokeWidth={1} strokeDasharray={dashed ? '3 2' : undefined} pointerEvents="all" />
      <text x={x} y={y + 3.8} textAnchor="middle" className={s.t} style={{fontSize: size, fill: BASE, fontWeight: 600}}>
        {label}
      </text>
      {tip ? <TipMark x={x} y={y + 3.8} text={label} size={size} bold dy={2.5} /> : null}
    </g>
  );
}

// 작은 글자(설명 문구). anchor는 'start' | 'middle' | 'end'.
export function Small({x, y, children, anchor = 'start', color, bold, size, tip}) {
  const label = typeof children === 'string' ? children : null;
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor={anchor} className={s.ts} style={{fill: color, fontWeight: bold ? 700 : 400, fontSize: size}}>
        {children}
      </text>
      {tip && label ? <TipMark x={x} y={y} text={label} size={size || 11.5} bold={bold} anchor={anchor} /> : null}
    </g>
  );
}
