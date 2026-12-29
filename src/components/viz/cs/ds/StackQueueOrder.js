import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Box, Steps, LINE} from './kit';

// 같은 A, B, C를 넣고 두 번 꺼낸다. 0 빈 상태, 1~3 넣기, 4~5 꺼내기.
const STATES = [
  {stack: [], queue: [], outS: [], outQ: []},
  {stack: ['A'], queue: ['A'], outS: [], outQ: []},
  {stack: ['A', 'B'], queue: ['A', 'B'], outS: [], outQ: []},
  {stack: ['A', 'B', 'C'], queue: ['A', 'B', 'C'], outS: [], outQ: []},
  {stack: ['A', 'B'], queue: ['B', 'C'], outS: ['C'], outQ: ['A']},
  {stack: ['A'], queue: ['C'], outS: ['C', 'B'], outQ: ['A', 'B']},
];
const NOTES = [
  '둘 다 비어 있습니다.',
  'A를 넣습니다.',
  'B를 넣습니다.',
  'C를 넣습니다. 여기까지는 담긴 내용이 같습니다.',
  '하나 꺼냅니다. 스택은 마지막에 넣은 C, 큐는 처음 넣은 A가 나옵니다.',
  '하나 더 꺼냅니다. 스택은 B, 큐도 B가 나옵니다. 남은 것은 스택 A, 큐 C입니다.',
];

export default function StackQueueOrder() {
  const [step, setStep] = useState(0);
  const st = STATES[step];
  return (
    <Viz title="넣은 순서는 같고 나오는 순서가 다릅니다" caption="스택은 위에서 넣고 위에서 꺼냅니다. 큐는 뒤에서 넣고 앞에서 꺼냅니다.">
      <Steps step={step} max={5} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 220" className={s.svg} role="img" aria-label={`스택에는 ${st.stack.join(', ') || '없음'}, 꺼낸 것은 ${st.outS.join(', ') || '없음'}. 큐에는 ${st.queue.join(', ') || '없음'}, 꺼낸 것은 ${st.outQ.join(', ') || '없음'}.`}>
          <text x={20} y={22} className={s.t} style={{fontWeight: 700}}>스택 (LIFO)</text>
          <path d="M 50 50 V 172 H 150 V 50" fill="none" stroke={LINE} strokeWidth={2} />
          <text x={100} y={44} textAnchor="middle" className={s.ts}>↓ 넣기 · 꺼내기 ↑</text>
          {st.stack.map((v, i) => (
            <Box key={v} x={60} y={136 - i * 36} w={80} h={32} label={v} color="var(--va)" />
          ))}
          <text x={20} y={206} className={s.t}>꺼낸 순서: {st.outS.join(' → ') || '없음'}</text>
          <line x1={240} y1={10} x2={240} y2={212} stroke={LINE} />
          <text x={262} y={22} className={s.t} style={{fontWeight: 700}}>큐 (FIFO)</text>
          <path d="M 310 76 H 530 M 310 124 H 530" fill="none" stroke={LINE} strokeWidth={2} />
          <text x={310} y={66} className={s.ts}>← 꺼내기 (앞)</text>
          <text x={530} y={146} textAnchor="end" className={s.ts}>(뒤) 넣기 ←</text>
          {st.queue.map((v, i) => (
            <Box key={v} x={318 + i * 70} y={84} w={62} h={32} label={v} color="var(--vb)" />
          ))}
          <text x={262} y={206} className={s.t}>꺼낸 순서: {st.outQ.join(' → ') || '없음'}</text>
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
