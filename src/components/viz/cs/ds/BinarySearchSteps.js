import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Box, Steps} from './kit';

// 9개 값에서 17 찾기. 각 step: [lo, hi, mid]
const A = [3, 8, 12, 17, 23, 31, 45, 56, 70];
const S = [null, [0, 8, 4], [0, 3, 1], [2, 3, 2], [3, 3, 3]];
const NOTES = [
  '정렬된 값 9개에서 17을 찾습니다. 처음에는 9칸 모두가 후보입니다.',
  '가운데 4번의 23을 봅니다. 17보다 크므로 4번부터 오른쪽은 모두 후보에서 뺍니다.',
  '남은 0~3번의 가운데 1번은 8입니다. 17보다 작으므로 1번까지 버립니다.',
  '남은 2~3번의 가운데 2번은 12입니다. 작으므로 버립니다.',
  '남은 3번이 17입니다. 비교 4번에 찾았습니다.',
];

export default function BinarySearchSteps() {
  const [step, setStep] = useState(0);
  const cur = S[step];
  const [lo, hi, mid] = cur || [0, 8, -1];
  return (
    <Viz title="가운데를 보고 절반을 버리기: 17 찾기" caption="흐린 칸은 더 볼 필요가 없는 칸입니다. lo와 hi는 남은 후보의 양 끝입니다.">
      <Steps step={step} max={4} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 110" className={s.svg} role="img" aria-label={NOTES[step]}>
          {A.map((v, i) => {
            const out = i < lo || i > hi;
            const found = step === 4 && i === mid;
            const x = 12 + i * 64;
            return (
              <g key={v}>
                <text x={x + 28} y={18} textAnchor="middle" className={s.ts}>{i}</text>
                <Box x={x} y={26} w={56} h={34} label={v} dim={out} color={found ? 'var(--vok)' : i === mid ? 'var(--vb)' : null} strong={i === mid} />
                {step > 0 && (i === lo || i === hi) ? (
                  <text x={x + 28} y={78} textAnchor="middle" className={s.ts}>{lo === hi ? 'lo·hi' : i === lo ? 'lo' : 'hi'}</text>
                ) : null}
                {i === mid ? <text x={x + 28} y={96} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>mid</text> : null}
              </g>
            );
          })}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
