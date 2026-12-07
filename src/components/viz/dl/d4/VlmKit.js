import React from 'react';
import {styles as s} from '../../Viz';
import {TipMark} from '../../SvgTip';

// VLM 문서의 새 그림들이 함께 쓰는 작은 도구.
export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 설명이 달린 글자(점선 밑줄 포함)
export function Txt({x, y, text, tip, size = 13, bold = false, fill, anchor = 'start', cls = 't'}) {
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor={anchor} className={s[cls]} style={{fontSize: size, fontWeight: bold ? 700 : 500, fill}}>
        {text}
      </text>
      <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} />
    </g>
  );
}

// 글자 한두 줄이 든 상자. lines는 문자열 배열이고 마지막 줄 밑에 점선이 붙는다.
export function Card({x, y, w, h, lines, tip, fill = SURF, stroke = LINE, sw = 1.5, dash, size = 13, bold = false, textFill, rx = 8, gap = 17}) {
  const n = lines.length;
  const y0 = y + h / 2 - ((n - 1) * gap) / 2 + size * 0.34;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      {lines.map((ln, i) => (
        <text key={i} x={x + w / 2} y={y0 + i * gap} textAnchor="middle" className={s.t} style={{fontSize: size, fontWeight: bold ? 700 : 500, fill: textFill}}>
          {ln}
        </text>
      ))}
      <TipMark x={x + w / 2} y={y0 + (n - 1) * gap} text={lines[n - 1]} size={size} bold={bold} />
    </g>
  );
}
