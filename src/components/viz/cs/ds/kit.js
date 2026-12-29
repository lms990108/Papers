// 자료구조 그림이 함께 쓰는 색과 작은 부품.
import React from 'react';
import {Controls, Btn, styles as s} from '../../Viz';

export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const MUTED = 'var(--ifm-color-emphasis-600)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

export function Box({x, y, w, h = 30, label, color, strong, dim, size = 12}) {
  return (
    <g opacity={dim ? 0.4 : 1}>
      <rect x={x} y={y} width={w} height={h} rx={5} fill={color ? tint(color, 20) : SURF} stroke={color || LINE} strokeWidth={color ? 1.6 : 1} />
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" className={s.t} style={{fontSize: size, fontWeight: strong ? 700 : 400}}>{label}</text>
    </g>
  );
}

export function Steps({step, max, setStep}) {
  return (
    <Controls>
      <Btn onClick={() => setStep(Math.min(max, step + 1))}>Next</Btn>
      <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
      <Btn onClick={() => setStep(0)}>처음으로</Btn>
      <span>{step} / {max}</span>
    </Controls>
  );
}
