import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 예측 = w·x + b, 손실 = (예측 - y)^2. x=2, y=7, w=1, b=1, learning rate 0.05.
// 순방향 → 손실 쪽 변화율 → w, b의 기울기 → 한 step 갱신.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NOTES = [
  '순방향 계산: 예측은 1×2 + 1 = 3, 손실은 (3 − 7)² = 16입니다.',
  '뒤에서부터 봅니다. 예측을 조금 올리면 손실이 변하는 비율은 2 × (3 − 7) = −8입니다.',
  '연쇄법칙: w가 조금 오르면 예측은 그 x배(2배) 오릅니다. 그래서 w의 기울기는 −8 × 2 = −16, b의 기울기는 −8 × 1 = −8입니다.',
  '기울기에 0.05를 곱해 뺍니다. w는 1.8, b는 1.4가 되고 예측은 5, 손실은 4로 줄었습니다.',
];

function Box({x, y, w, title, value, color}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={54} rx={8} fill={color ? tint(color, 20) : SURF} stroke={color || LINE} />
      <text x={x + w / 2} y={y + 21} textAnchor="middle" className={s.ts}>{title}</text>
      <text x={x + w / 2} y={y + 43} textAnchor="middle" className={s.t} style={{fontSize: 16, fontWeight: 700}}>{value}</text>
    </g>
  );
}

export default function ChainOneStep() {
  const [step, setStep] = useState(0);
  const done = step === 3;
  return (
    <Viz title="경사하강법 한 step" caption="위 줄은 값을 왼쪽에서 오른쪽으로 계산하고, 주황 글자는 손실에서 거꾸로 전해지는 변화율입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(3, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step + 1} / 4</span>
      </Controls>
      <svg viewBox="0 0 600 170" className={s.svg} role="img" aria-label={NOTES[step]}>
        <Box x={10} y={14} w={90} title="w" value={done ? '1.8' : '1'} color={done ? 'var(--vok)' : null} />
        <Box x={10} y={88} w={90} title="b" value={done ? '1.4' : '1'} color={done ? 'var(--vok)' : null} />
        <Box x={190} y={50} w={160} title="예측 = w × 2 + b" value={done ? '5' : '3'} color={step === 1 ? 'var(--vb)' : null} />
        <Box x={430} y={50} w={160} title="손실 = (예측 − 7)²" value={done ? '4' : '16'} color={done ? 'var(--vok)' : null} />
        <line x1={100} y1={41} x2={190} y2={66} stroke={LINE} strokeWidth={1.5} />
        <line x1={100} y1={115} x2={190} y2={90} stroke={LINE} strokeWidth={1.5} />
        <line x1={350} y1={77} x2={430} y2={77} stroke={LINE} strokeWidth={1.5} />
        {step >= 1 && !done ? <text x={390} y={68} textAnchor="middle" className={s.t} style={{fill: 'var(--vb)', fontWeight: 700}}>← −8</text> : null}
        {step === 2 ? (
          <g>
            <text x={146} y={34} textAnchor="middle" className={s.t} style={{fill: 'var(--vb)', fontWeight: 700}}>← −16</text>
            <text x={146} y={132} textAnchor="middle" className={s.t} style={{fill: 'var(--vb)', fontWeight: 700}}>← −8</text>
          </g>
        ) : null}
        {done ? <text x={300} y={160} textAnchor="middle" className={s.ts}>w ← 1 − 0.05 × (−16), b ← 1 − 0.05 × (−8)</text> : null}
      </svg>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
