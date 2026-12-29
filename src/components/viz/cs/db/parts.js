import React from 'react';
import {styles as s} from '../../Viz';

export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 표의 칸 하나. color를 주면 옅게 칠하고 테두리를 진하게 한다.
export function Cell({x, y, w, h = 24, text, color, head, size = 12}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={color ? tint(color, 20) : head ? tint('var(--ifm-color-emphasis-500)', 14) : SURF} stroke={color || LINE} />
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" className={s.t} style={{fontSize: size, fontWeight: head || color ? 700 : 400}}>{text}</text>
    </g>
  );
}

export function Row({x, y, widths, cells, color, head, colors}) {
  let cx = x;
  return (
    <g>
      {cells.map((c, i) => {
        const el = <Cell key={i} x={cx} y={y} w={widths[i]} text={c} head={head} color={colors ? colors[i] : color} />;
        cx += widths[i];
        return el;
      })}
    </g>
  );
}
