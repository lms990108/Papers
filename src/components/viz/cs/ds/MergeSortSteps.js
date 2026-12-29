import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Box, Steps} from './kit';

// 8개 값의 병합 단계. 줄마다 정렬된 묶음의 크기가 1, 2, 4, 8.
const LV = [
  [[5], [2], [8], [1], [9], [3], [7], [4]],
  [[2, 5], [1, 8], [3, 9], [4, 7]],
  [[1, 2, 5, 8], [3, 4, 7, 9]],
  [[1, 2, 3, 4, 5, 7, 8, 9]],
];
const NOTES = [
  '하나씩 쪼갠 상태입니다. 값이 하나뿐인 묶음은 이미 정렬돼 있습니다.',
  '이웃한 묶음끼리 합칩니다. 5와 2에서는 2가 먼저 나옵니다.',
  '[2, 5]와 [1, 8]의 맨 앞끼리 비교해 1, 2, 5, 8 순서로 꺼냅니다. 오른쪽 두 묶음도 같습니다.',
  '남은 두 묶음을 합치면 끝입니다. 줄마다 값 8개를 한 번씩 옮겼고 합치는 줄은 3개입니다.',
];

export default function MergeSortSteps() {
  const [step, setStep] = useState(0);
  return (
    <Viz title="정렬된 묶음을 둘씩 합쳐 올라가기" caption="주황은 이번 step에 새로 만든 묶음입니다.">
      <Steps step={step} max={3} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 200" className={s.svg} role="img" aria-label={`${NOTES[step]} 현재 묶음: ${LV[step].map((g) => `[${g.join(', ')}]`).join(' ')}`}>
          {LV.slice(0, step + 1).map((groups, row) => {
            const size = 8 / groups.length;
            return groups.map((g, gi) =>
              g.map((v, i) => {
                const idx = gi * size + i;
                const x = 44 + idx * 64;
                const inset = i === 0 ? 4 : 0;
                const tail = i === size - 1 ? 4 : 0;
                return <Box key={`${row}-${v}`} x={x + inset} y={10 + row * 48} w={64 - inset - tail} h={32} label={v} color={row === step ? 'var(--vb)' : null} />;
              }),
            );
          })}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
