import React from 'react';
import {styles as s} from '../../Viz';
import {TipMark, textWidth} from '../../SvgTip';

// 추론 문서(prefill-decode, kv-cache, kv-cache-offload) 그림이 함께 쓰는 색과 작은 부품.
// 색 약속: prefill 계산은 파랑, decode 계산은 주황, 저장된 KV cache(또는 KV를 옮기는 일)는 보라,
//        잘 된 것(hit)은 초록, 밀려나거나 다시 계산하는 것은 빨강, 가중치와 부수적인 것은 회색.

export const BASE = 'var(--ifm-font-color-base)';
export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const C = {
  prefill: 'var(--va)',
  decode: 'var(--vb)',
  kv: 'var(--vc)',
  ok: 'var(--vok)',
  bad: 'var(--vbad)',
};
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 이름표 글자. tip(= tipProps(...) 결과)을 주면 hover 풀이와 점선 밑줄이 붙는다.
// anchor: 'start' | 'middle' | 'end'. small이면 보조 글자 크기(11.5px).
export function Txt({x, y, t, tip, anchor = 'middle', small = false, bold = false, fill, opacity}) {
  const size = small ? 11.5 : 13;
  const str = String(t);
  const w = textWidth(str, size, bold);
  const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const text = (
    <text x={x} y={y} textAnchor={anchor} className={small ? s.ts : s.t} style={{fontWeight: bold ? 700 : undefined, fill, opacity}}>
      {str}
    </text>
  );
  if (!tip) return text;
  return (
    <g {...tip}>
      <rect x={x0 - 2} y={y - size} width={w + 4} height={size + 6} fill="transparent" pointerEvents="all" />
      {text}
      <TipMark x={x} y={y} w={w} anchor={anchor} />
    </g>
  );
}

// 글자가 든 상자. label 한 줄 또는 label과 sub 두 줄. tip이 있으면 상자 전체가 hover 대상.
export function Box({x, y, w, h, r = 6, fill = 'none', stroke = LINE, sw = 1.5, dash, tip, label, sub, labelFill, subFill, bold = false, small = false, opacity}) {
  const cx = x + w / 2;
  const ly = sub ? y + h / 2 - 2 : y + h / 2 + 4;
  const sy = y + h / 2 + 12;
  const lsize = small ? 11.5 : 13;
  return (
    <g opacity={opacity} {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      {label != null ? (
        <text x={cx} y={ly} textAnchor="middle" className={small ? s.ts : s.t} style={{fontWeight: bold ? 700 : undefined, fill: labelFill}}>
          {label}
        </text>
      ) : null}
      {sub != null ? (
        <text x={cx} y={sy} textAnchor="middle" className={s.ts} style={{fill: subFill}}>
          {sub}
        </text>
      ) : null}
      {tip && label != null ? <TipMark x={cx} y={ly} w={textWidth(String(label), lsize, bold)} anchor="middle" /> : null}
    </g>
  );
}

// 작은 화살표 머리 marker 정의. id는 그림마다 다르게 준다.
export function ArrowDef({id, color = MUTED}) {
  return (
    <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 1 L10 5 L0 9 z" fill={color} />
    </marker>
  );
}
