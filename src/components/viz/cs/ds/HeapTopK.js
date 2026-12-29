import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Box, Steps, LINE} from './kit';

// 점수 8개에서 상위 3개를 크기 3의 최소 힙으로 고른다. heap 배열은 파이썬 heapq 실행 결과.
const IN = [0.42, 0.91, 0.15, 0.77, 0.63, 0.88, 0.3, 0.95];
const HEAP = [[], [0.42], [0.42, 0.91], [0.15, 0.91, 0.42], [0.42, 0.91, 0.77], [0.63, 0.91, 0.77], [0.77, 0.91, 0.88], [0.77, 0.91, 0.88], [0.88, 0.91, 0.95]];
const NOTES = [
  '점수 8개가 차례로 들어옵니다. 힙에는 3개까지만 둡니다.',
  '자리가 있으니 0.42를 넣습니다.',
  '0.91을 넣습니다. 맨 위에는 더 작은 0.42가 남습니다.',
  '0.15를 넣습니다. 가장 작은 값이라 맨 위로 올라갑니다.',
  '0.77은 맨 위 0.15보다 큽니다. 0.15를 버리고 0.77을 넣습니다.',
  '0.63은 맨 위 0.42보다 큽니다. 0.42를 버립니다.',
  '0.88은 맨 위 0.63보다 큽니다. 0.63을 버립니다.',
  '0.30은 맨 위 0.77보다 작습니다. 비교 1번으로 끝납니다.',
  '0.95가 들어오고 0.77이 나갑니다. 남은 0.88, 0.91, 0.95가 상위 3개입니다.',
];
const f = (v) => v.toFixed(2);
const POS = [[300, 112], [220, 170], [380, 170]];

export default function HeapTopK() {
  const [step, setStep] = useState(0);
  const heap = HEAP[step];
  return (
    <Viz title="크기 3인 최소 힙으로 상위 3개 고르기" caption="맨 위는 지금 뽑아 둔 것 중 가장 낮은 점수, 곧 새 점수가 넘어야 할 문턱입니다.">
      <Steps step={step} max={8} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 205" className={s.svg} role="img" aria-label={`${NOTES[step]} 힙: ${heap.map(f).join(', ') || '비어 있음'}`}>
          <text x={12} y={20} className={s.t} style={{fontWeight: 700}}>들어오는 점수</text>
          {IN.map((v, i) => (
            <Box key={v} x={12 + i * 72} y={30} w={66} h={30} label={f(v)} dim={i < step - 1} color={i === step - 1 ? 'var(--vb)' : null} />
          ))}
          <text x={12} y={100} className={s.t} style={{fontWeight: 700}}>힙 (최대 3개)</text>
          {heap.length > 1 ? <line x1={300} y1={127} x2={220} y2={160} stroke={LINE} /> : null}
          {heap.length > 2 ? <line x1={300} y1={127} x2={380} y2={160} stroke={LINE} /> : null}
          {heap.map((v, i) => (
            <Box key={v} x={POS[i][0] - 34} y={POS[i][1] - 16} w={68} h={32} label={f(v)} color="var(--va)" strong={i === 0} />
          ))}
          {heap.length ? <text x={344} y={116} className={s.ts}>← 가장 작은 값</text> : null}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
