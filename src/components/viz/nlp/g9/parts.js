import React from 'react';
import {styles as s} from '../../Viz';
import {TipMark} from '../../SvgTip';

// g9 묶음의 공용 조각 (g7 그림과 같은 색, 글자 크기, 모서리)
export const SURF = 'var(--ifm-background-surface-color)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// lines: [{text, bold, small, fill}]. tip 은 useSvgTip().tipProps(...) 의 결과
export function Box({x, y, w, h, lines, fill, stroke, sw = 1.5, tip}) {
  const gap = 16;
  const first = y + h / 2 + 4.5 - ((lines.length - 1) * gap) / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      {lines.map((l, i) => {
        const by = first + i * gap;
        return (
          <g key={`${l.text}-${i}`}>
            <text x={x + w / 2} y={by} textAnchor="middle" className={l.small ? s.ts : s.t} style={{fontWeight: l.bold ? 700 : 400, fill: l.fill}}>
              {l.text}
            </text>
            {tip ? <TipMark x={x + w / 2} y={by} text={l.text} size={l.small ? 11.5 : 13} bold={l.bold} /> : null}
          </g>
        );
      })}
    </g>
  );
}

export function Label({x, y, text, small = true, bold = false, fill, anchor = 'middle'}) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={small ? s.ts : s.t} style={{fontWeight: bold ? 700 : 400, fill}}>
      {text}
    </text>
  );
}
