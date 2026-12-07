import React from 'react';
import {styles as s} from '../Viz';
import {TipMark, textWidth} from '../SvgTip';

// llm-judge, agent-evaluation, benchmarks 그림이 함께 쓰는 작은 도구 모음.
export const BASE = 'var(--ifm-font-color-base)';
export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 글자 한 줄. tip(tipProps가 돌려준 props)이 있으면 hover 영역과 점선 밑줄이 붙는다.
export function Lab({x, y, text, tip, small = false, bold = false, anchor = 'middle', fill, opacity}) {
  const size = small ? 11.5 : 13;
  const w = textWidth(text, size, bold);
  const x1 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const node = (
    <>
      <text x={x} y={y} textAnchor={anchor} className={small ? s.ts : s.t} style={{fill, fontWeight: bold ? 700 : undefined, opacity}}>
        {text}
      </text>
      {tip ? <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} /> : null}
    </>
  );
  if (!tip) return node;
  return (
    <g {...tip}>
      <rect x={x1 - 2} y={y - size} width={w + 4} height={size + 7} fill="transparent" pointerEvents="all" />
      {node}
    </g>
  );
}

// 여러 줄 글자. 줄 간격 step.
export function Lines({x, y, lines, step = 15, ...rest}) {
  return lines.map((t, i) => <Lab key={`${i}-${t}`} x={x} y={y + i * step} text={t} {...rest} />);
}

// 둥근 상자. tip이 있으면 상자 전체가 hover 대상이 된다. children은 상자 위에 그릴 글자 등.
export function Panel({x, y, w, h, fill = 'none', stroke = LINE, sw = 1.5, dash, rx = 8, tip, children}) {
  return (
    <g {...(tip || {})}>
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      {children}
    </g>
  );
}

// 끝에 화살촉이 있는 선 마커 정의.
export function ArrowDef({id}) {
  return (
    <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
    </marker>
  );
}
