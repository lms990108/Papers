import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 두 스레드가 count += 1을 겹쳐 실행해 하나가 사라지는 과정. viewBox 600 x 236.

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// [스레드 1의 손에 든 값, 스레드 2의 손에 든 값, 공유 count, 이번에 움직인 쪽]
const STEPS = [
  {v1: null, v2: null, count: 0, who: 0, note: 'count는 0입니다. 두 스레드가 각각 1을 더하려고 합니다. 기대하는 결과는 2입니다.'},
  {v1: 0, v2: null, count: 0, who: 1, note: '스레드 1이 count를 읽어 0을 가져갑니다.'},
  {v1: 0, v2: 0, count: 0, who: 2, note: '스레드 1이 저장하기 전에 스레드 2로 바뀝니다. 스레드 2도 0을 읽습니다.'},
  {v1: 1, v2: 0, count: 1, who: 1, note: '스레드 1이 0 + 1 = 1을 저장합니다.'},
  {v1: 1, v2: 1, count: 1, who: 2, note: '스레드 2도 아까 읽은 0에 1을 더해 1을 저장합니다. 두 번 더했는데 count는 1입니다.'},
];
const MAX = STEPS.length - 1;

function Box({x, label, value, color, on}) {
  return (
    <g>
      <rect x={x} y={40} width={150} height={100} rx={10} fill={on ? tint(color, 20) : SURF} stroke={on ? color : LINE} strokeWidth={on ? 2 : 1} />
      <text x={x + 75} y={66} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{label}</text>
      <text x={x + 75} y={115} textAnchor="middle" className={s.t} style={{fontSize: 30, fontWeight: 700}}>{value === null ? '-' : value}</text>
    </g>
  );
}

export default function RaceLostUpdate() {
  const [step, setStep] = useState(0);
  const st = STEPS[step];
  const lost = step === MAX;
  return (
    <Viz title="두 스레드의 +1 중 하나가 사라지는 순서" caption="count += 1은 읽기, 더하기, 저장으로 나뉩니다. 그 사이에 다른 스레드가 끼어들 수 있습니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 190" className={s.svg} role="img" aria-label={`스레드 1이 든 값 ${st.v1 === null ? '없음' : st.v1}, 공유 count ${st.count}, 스레드 2가 든 값 ${st.v2 === null ? '없음' : st.v2}. ${st.note}`}>
          <Box x={24} label="스레드 1이 든 값" value={st.v1} color="var(--va)" on={st.who === 1} />
          <Box x={225} label="공유 count" value={st.count} color={lost ? 'var(--vbad)' : 'var(--vok)'} on={step > 2} />
          <Box x={426} label="스레드 2가 든 값" value={st.v2} color="var(--vb)" on={st.who === 2} />
          <text x={300} y={172} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: lost ? 'var(--vbad)' : 'var(--ifm-color-emphasis-600)'}}>
            {lost ? '기대값 2, 실제 1' : '기대값 2'}
          </text>
        </svg>
      </div>
      <Note>{st.note}</Note>
    </Viz>
  );
}
