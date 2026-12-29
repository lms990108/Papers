import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Box, Steps} from './kit';

// 글자 바이트 값의 합을 8로 나눈 나머지로 칸을 정하는 설명용 해시.
const KEYS = [
  ['cat', 312],
  ['dog', 314],
  ['bird', 417],
  ['act', 312],
];
const NOTES = [
  '빈 칸 8개가 있습니다.',
  'cat: 312를 8로 나눈 나머지는 0이라 0번 칸에 넣습니다.',
  'dog: 314 % 8 = 2. 2번 칸에 넣습니다.',
  'bird: 417 % 8 = 1. 1번 칸에 넣습니다.',
  'act: 312 % 8 = 0. cat이 이미 있는 0번 칸입니다(충돌). 같은 칸에 이어 적어 두고, 찾을 때는 칸 안에서 key를 비교합니다.',
  'cat 찾기: 312 % 8 = 0이라 0번 칸만 봅니다. 나머지 7칸은 보지 않습니다.',
];

export default function HashBuckets() {
  const [step, setStep] = useState(0);
  const inserted = KEYS.slice(0, Math.min(step, 4));
  const find = step === 5;
  const cur = step >= 1 && step <= 4 ? KEYS[step - 1] : find ? KEYS[0] : null;
  const slot = cur ? cur[1] % 8 : -1;
  return (
    <Viz title="해시값으로 칸을 정해 담고 찾기" caption="이 그림의 해시 함수는 설명용으로 만든 것입니다. 파이썬 dict가 쓰는 함수와 칸 배치는 이보다 복잡합니다.">
      <Steps step={step} max={5} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 190" className={s.svg} role="img" aria-label={NOTES[step]}>
          <text x={20} y={30} className={s.t} style={{fontWeight: 700}}>
            {cur ? `${cur[0]}  →  글자 값의 합 ${cur[1]}  →  ${cur[1]} % 8 = ${slot}` : 'key → 해시값 → 칸 번호'}
          </text>
          {Array.from({length: 8}, (_, i) => {
            const items = inserted.filter(([, h]) => h % 8 === i);
            return (
              <g key={i}>
                <Box x={14 + i * 72} y={52} w={68} h={26} label={`${i}번`} color={i === slot ? 'var(--va)' : null} strong={i === slot} />
                {items.map(([k], j) => (
                  <Box key={k} x={14 + i * 72} y={88 + j * 40} w={68} h={32} label={k} dim={find && i !== slot} color={(find && k === 'cat') ? 'var(--vok)' : (!find && cur && k === cur[0]) ? 'var(--vb)' : null} />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
