import React from 'react';
import {TipMark, textWidth} from '../../SvgTip';
import {styles as s} from '../../Viz';

// r1 상황 그림들이 함께 쓰는 색과 라벨 도우미.
export const BASE = 'var(--ifm-font-color-base)';
export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 설명용 규정집: 청크 20개(500 token씩) = 10,000 token. 0~5 연차, 6~12 병가, 13~19 출장.
export const TOPIC_COLOR = ['var(--va)', 'var(--vb)', 'var(--vc)'];
export const TOPIC_NAME = ['연차', '병가', '출장'];
export const topicOf = (i) => (i < 6 ? 0 : i < 13 ? 1 : 2);

// 글자 + 투명한 hit 상자 + 점선 밑줄. tip은 tipProps(...)가 돌려준 값이고, 없으면 일반 글자다.
export function Lbl({x, y, text, tip, size = 13, bold = false, anchor = 'middle', fill, dy}) {
  const w = textWidth(text, size, bold);
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  return (
    <g {...(tip || {})}>
      {tip ? <rect x={x0 - 3} y={y - size - 1} width={w + 6} height={size + 8} fill="transparent" pointerEvents="all" /> : null}
      <text x={x} y={y} textAnchor={anchor} className={size >= 13 ? s.t : s.ts} style={{fontWeight: bold ? 700 : 400, fill}}>
        {text}
      </text>
      {tip ? <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} dy={dy} /> : null}
    </g>
  );
}
