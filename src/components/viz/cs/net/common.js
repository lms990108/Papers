import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

export const SURF = 'var(--ifm-background-surface-color)';
export const LINE = 'var(--ifm-color-emphasis-300)';
export const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

export function Box({x, y, w, h = 30, label, sub, color, size = 12, strong}) {
  const mid = x + w / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={color ? tint(color, 16) : SURF} stroke={color || LINE} />
      <text x={mid} y={sub ? y + h / 2 - 3 : y + h / 2 + 4} textAnchor="middle" className={s.t} style={{fontSize: size, fontWeight: strong ? 700 : 400}}>{label}</text>
      {sub ? <text x={mid} y={y + h / 2 + 13} textAnchor="middle" className={s.ts} style={{fontSize: 11}}>{sub}</text> : null}
    </g>
  );
}

export function Arrow({x1, y1, x2, y2, color = 'var(--va)', id, dashed}) {
  return (
    <g>
      <defs>
        <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
        </marker>
      </defs>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} strokeDasharray={dashed ? '5 4' : undefined} markerEnd={`url(#${id})`} />
    </g>
  );
}

// 세로줄(lane) 사이에 메시지를 한 단계씩 그리는 순서 그림.
// msgs: {from, to, label, note, color}. from === to 이면 그 줄에서 혼자 하는 일이다.
export function Sequence({id, title, caption, lanes, msgs, intro, aria}) {
  const [step, setStep] = useState(0);
  const W = 600;
  const H = 56 + msgs.length * 40;
  const x = (i) => (W * (i + 0.5)) / lanes.length;
  const laneW = Math.min(150, W / lanes.length - 14);
  return (
    <Viz title={title} caption={caption}>
      <Controls>
        <Btn onClick={() => setStep(Math.min(msgs.length, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {msgs.length}</span>
      </Controls>
      <div>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={aria}>
          {lanes.map((l, i) => (
            <g key={l}>
              <Box x={x(i) - laneW / 2} y={4} w={laneW} h={28} label={l} strong />
              <line x1={x(i)} y1={32} x2={x(i)} y2={H - 6} stroke={LINE} strokeDasharray="3 4" />
            </g>
          ))}
          {msgs.slice(0, step).map((m, i) => {
            const y = 68 + i * 40;
            const on = i === step - 1;
            const color = m.color || (on ? 'var(--vb)' : 'var(--va)');
            if (m.from === m.to) {
              const w = 160;
              const bx = Math.max(4, Math.min(W - w - 4, x(m.from) - w / 2));
              return <Box key={i} x={bx} y={y - 20} w={w} h={26} label={m.label} color={color} />;
            }
            const dir = m.to > m.from ? 1 : -1;
            return (
              <g key={i} opacity={on ? 1 : 0.7}>
                <text x={(x(m.from) + x(m.to)) / 2} y={y - 7} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: on ? 700 : 400}}>{m.label}</text>
                <Arrow id={`${id}-${i}`} x1={x(m.from) + dir * 3} y1={y} x2={x(m.to) - dir * 3} y2={y} color={color} />
              </g>
            );
          })}
        </svg>
      </div>
      <Note>{step === 0 ? intro : msgs[step - 1].note}</Note>
    </Viz>
  );
}
