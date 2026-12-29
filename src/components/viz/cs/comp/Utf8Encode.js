import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// "가"(U+AC00)를 UTF-8 3바이트 EA B0 80으로 바꾸는 과정.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const GROUPS = [
  {bits: '1010', color: 'var(--va)'},
  {bits: '110000', color: 'var(--vb)'},
  {bits: '000000', color: 'var(--vc)'},
];
const BYTES = [
  {head: '1110', hex: 'EA'},
  {head: '10', hex: 'B0'},
  {head: '10', hex: '80'},
];
const NOTES = [
  '"가"의 코드 포인트는 U+AC00입니다. 2진수로 적으면 16비트입니다.',
  'U+0800부터 U+FFFF까지는 3바이트를 씁니다. 16비트를 앞에서부터 4, 6, 6비트로 자릅니다.',
  '바이트마다 정해진 머리 비트가 있습니다. 첫 바이트는 1110, 이어지는 바이트는 10입니다. 그 뒤에 자른 비트를 채웁니다.',
  '채운 8비트를 16진수 두 글자로 읽으면 EA B0 80입니다. 파일에는 이 3바이트가 적힙니다.',
];
const CW = 17;

function Cells({x, y, text, color}) {
  return (
    <g>
      {Array.from(text).map((c, i) => (
        <g key={i}>
          <rect x={x + i * CW} y={y} width={CW} height={26} fill={color ? tint(color, 24) : SURF} stroke={color || LINE} />
          <text x={x + i * CW + CW / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontSize: 13}}>{c}</text>
        </g>
      ))}
    </g>
  );
}

export default function Utf8Encode() {
  const [step, setStep] = useState(0);
  return (
    <Viz title="'가'가 3바이트가 되는 과정" caption="같은 색 비트가 위에서 아래로 그대로 옮겨 갑니다. 회색 칸은 UTF-8이 정한 머리 비트입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(3, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step + 1} / 4</span>
      </Controls>
      <svg viewBox="0 0 600 190" className={s.svg} role="img" aria-label={NOTES[step]}>
        <text x={14} y={34} className={s.t} style={{fontWeight: 700}}>U+AC00</text>
        {GROUPS.map((g, i) => {
          const before = GROUPS.slice(0, i).reduce((a, p) => a + p.bits.length, 0);
          return <Cells key={i} x={110 + before * CW + (step >= 1 ? i * 14 : 0)} y={16} text={g.bits} color={step >= 1 ? g.color : null} />;
        })}
        {step >= 2 ? (
          <g>
            <text x={14} y={114} className={s.t} style={{fontWeight: 700}}>UTF-8</text>
            {BYTES.map((b, i) => {
              const x = 110 + i * (8 * CW + 24);
              return (
                <g key={i}>
                  <text x={x + 4 * CW} y={84} textAnchor="middle" className={s.ts}>바이트 {i + 1}</text>
                  <Cells x={x} y={96} text={b.head} color="var(--ifm-color-emphasis-600)" />
                  <Cells x={x + b.head.length * CW} y={96} text={GROUPS[i].bits} color={GROUPS[i].color} />
                  {step >= 3 ? (
                    <g>
                      <text x={x + 4 * CW} y={144} textAnchor="middle" className={s.ts}>↓</text>
                      <text x={x + 4 * CW} y={172} textAnchor="middle" className={s.t} style={{fontSize: 18, fontWeight: 700}}>{b.hex}</text>
                    </g>
                  ) : null}
                </g>
              );
            })}
          </g>
        ) : null}
      </svg>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
