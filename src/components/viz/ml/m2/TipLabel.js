import React from 'react';
import {TipMark, textWidth} from '../../SvgTip';
import {styles as s} from '../../Viz';

// SVG 글자 하나에 hover 풀이를 붙이는 작은 도우미.
// tip은 useSvgTip().tipProps('설명')의 결과. 없으면 그냥 글자만 그린다.
// x, y, anchor는 <text>와 같은 뜻이고, 글자 뒤에 투명한 상자를 깔아 글자 사이 빈틈에서도 반응하게 한다.
export default function TipLabel({x, y, text, tip, size = 13, bold = false, anchor = 'middle', style, className}) {
  const w = textWidth(text, size, bold);
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const cls = className || (size < 13 ? s.ts : s.t);
  const body = (
    <text x={x} y={y} textAnchor={anchor} className={cls} style={{fontSize: size, fontWeight: bold ? 700 : undefined, ...style}}>
      {text}
    </text>
  );
  if (!tip) return body;
  return (
    <g {...tip}>
      <rect x={x0 - 2} y={y - size} width={w + 4} height={size + 7} fill="transparent" pointerEvents="all" />
      {body}
      <TipMark x={x} y={y} w={w} anchor={anchor} />
    </g>
  );
}
