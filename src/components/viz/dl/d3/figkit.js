import React from 'react';
import {styles as s} from '../../Viz';
import {TipMark} from '../../SvgTip';

// d3 묶음의 새 그림이 함께 쓰는 색과 이름표 도우미.
export const BASE = 'var(--ifm-font-color-base)';
export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 글자 하나. tip(= tipProps가 돌려준 props)이 있으면 hover 대상이 되고 밑에 점선이 붙는다.
export function Label({x, y, text, size = 13, bold = false, fill, anchor = 'middle', tip, cls = s.t}) {
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor={anchor} className={cls} style={{fontSize: size, fontWeight: bold ? 700 : 400, fill: fill || undefined}}>
        {text}
      </text>
      {tip ? <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} /> : null}
    </g>
  );
}
