import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 용량 3인 LRU 캐시에 A B C A D B 순서로 조회. viewBox 600 x 170.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const REQ = ['A', 'B', 'C', 'A', 'D', 'B'];
// 왼쪽이 가장 오래 안 쓴 것
const STATES = [[], ['A'], ['A', 'B'], ['A', 'B', 'C'], ['B', 'C', 'A'], ['C', 'A', 'D'], ['A', 'D', 'B']];
const NOTES = [
  '캐시는 비어 있고 3칸입니다. Next를 눌러 조회를 하나씩 처리합니다.',
  'A는 없으니 miss입니다. DB에서 읽어 넣습니다.',
  'B도 miss입니다. 가장 최근에 쓴 B가 오른쪽 끝에 갑니다.',
  'C도 miss입니다. 이제 3칸이 다 찼습니다.',
  'A는 있습니다(hit). A를 방금 썼으니 오른쪽 끝으로 옮기고, 가장 오래 안 쓴 것은 B가 됩니다.',
  'D는 miss이고 칸이 없습니다. 왼쪽 끝의 B를 내보내고 D를 넣습니다.',
  'B는 방금 내보냈으니 miss입니다. 이번에는 왼쪽 끝의 C를 내보냅니다. 6번 중 hit은 1번입니다.',
];

export default function CacheLru() {
  const [step, setStep] = useState(0);
  const items = STATES[step];
  const key = step ? REQ[step - 1] : null;
  const hit = step === 4;
  return (
    <Viz title="LRU 캐시 따라가기" caption="왼쪽일수록 오래 안 쓴 값입니다. 꽉 차면 왼쪽 끝부터 내보냅니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(6, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / 6</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 170" className={s.svg} role="img" aria-label={`${NOTES[step]} 캐시 내용: ${items.join(', ') || '없음'}`}>
          <text x={20} y={32} className={s.t} style={{fontWeight: 700}}>조회 순서</text>
          {REQ.map((r, i) => (
            <g key={i}>
              <rect x={120 + i * 48} y={14} width={40} height={28} rx={5} fill={i === step - 1 ? tint('var(--vb)', 25) : SURF} stroke={i === step - 1 ? 'var(--vb)' : LINE} />
              <text x={140 + i * 48} y={33} textAnchor="middle" className={s.t}>{r}</text>
            </g>
          ))}
          {key ? <text x={430} y={33} className={s.t} style={{fontWeight: 700, fill: hit ? 'var(--vok)' : 'var(--vbad)'}}>{key}: {hit ? 'hit' : 'miss'}</text> : null}
          <text x={20} y={100} className={s.t} style={{fontWeight: 700}}>캐시 3칸</text>
          {[0, 1, 2].map((i) => {
            const v = items[i];
            const c = v && v === key ? (hit ? 'var(--vok)' : 'var(--vb)') : null;
            return (
              <g key={i}>
                <rect x={120 + i * 130} y={70} width={120} height={50} rx={8} fill={c ? tint(c, 22) : SURF} stroke={c || LINE} strokeWidth={c ? 2 : 1} />
                <text x={180 + i * 130} y={100} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{v || '빈 칸'}</text>
              </g>
            );
          })}
          <text x={180} y={146} textAnchor="middle" className={s.ts}>← 먼저 내보냄</text>
          <text x={440} y={146} textAnchor="middle" className={s.ts}>방금 씀</text>
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
