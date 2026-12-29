import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Box, Steps, LINE} from './kit';

// [10, 20, 30, 40]의 10 뒤에 15를 넣는다. 위: 배열(뒤 값부터 한 칸씩 민다), 아래: 연결 리스트(연결 두 개).
const ARR = [
  [10, 20, 30, 40, ''],
  [10, 20, 30, '', 40],
  [10, 20, '', 30, 40],
  [10, '', 20, 30, 40],
  [10, 15, 20, 30, 40],
];
const NOTES = [
  '10과 20 사이에 15를 넣으려고 합니다. 배열은 뒤에 빈칸이 하나 있다고 가정합니다.',
  '배열: 40을 한 칸 뒤로 옮깁니다(이동 1번). 연결 리스트: 15를 담은 노드를 빈 곳 아무 데나 만듭니다.',
  '배열: 30을 옮깁니다(이동 2번). 연결 리스트: 15의 "다음"을 20으로 적습니다(연결 1번).',
  '배열: 20을 옮깁니다(이동 3번). 연결 리스트: 10의 "다음"을 15로 바꿉니다(연결 2번). 끝입니다.',
  '배열: 빈 자리에 15를 씁니다. 뒤에 값이 100만 개였다면 100만 번 옮겨야 합니다.',
];
const NODE_X = [40, 180, 320, 460];

export default function ArrayInsert() {
  const [step, setStep] = useState(0);
  const row = ARR[step];
  const made = step >= 1;
  const toNext = step >= 2;
  const fromPrev = step >= 3;
  return (
    <Viz title="중간에 끼워 넣기: 배열과 연결 리스트" caption="주황은 이번 step에 옮기거나 바꾼 것입니다.">
      <Steps step={step} max={4} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 230" className={s.svg} role="img" aria-label={NOTES[step]}>
          <defs>
            <marker id="cs-ds-arrins" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0L10 5L0 10z" fill="var(--va)" />
            </marker>
          </defs>
          <text x={12} y={20} className={s.t} style={{fontWeight: 700}}>배열</text>
          {row.map((v, i) => {
            const moved = (step === 1 && i === 4) || (step === 2 && i === 3) || (step === 3 && i === 2) || (step === 4 && i === 1);
            return (
              <g key={i}>
                <Box x={120 + i * 72} y={30} w={68} h={34} label={v} color={moved ? 'var(--vb)' : null} />
                <text x={154 + i * 72} y={80} textAnchor="middle" className={s.ts}>{i}번</text>
              </g>
            );
          })}
          <line x1={8} y1={100} x2={592} y2={100} stroke={LINE} />
          <text x={12} y={122} className={s.t} style={{fontWeight: 700}}>연결 리스트</text>
          {[10, 20, 30, 40].map((v, i) => (
            <g key={v}>
              <Box x={NODE_X[i]} y={136} w={80} h={32} label={v} />
              {i > 0 && !(i === 1 && fromPrev) ? (
                <line x1={NODE_X[i - 1] + 80} y1={152} x2={NODE_X[i]} y2={152} stroke="var(--va)" strokeWidth={1.6} markerEnd="url(#cs-ds-arrins)" />
              ) : null}
            </g>
          ))}
          {made ? <Box x={110} y={190} w={80} h={32} label={15} color="var(--vb)" /> : null}
          {toNext ? <line x1={190} y1={200} x2={196} y2={170} stroke="var(--va)" strokeWidth={step === 2 ? 2.6 : 1.6} markerEnd="url(#cs-ds-arrins)" /> : null}
          {fromPrev ? <line x1={90} y1={168} x2={118} y2={188} stroke="var(--va)" strokeWidth={step === 3 ? 2.6 : 1.6} markerEnd="url(#cs-ds-arrins)" /> : null}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
