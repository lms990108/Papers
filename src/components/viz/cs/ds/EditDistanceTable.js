import React, {useState} from 'react';
import {Viz, Note, styles as s} from '../../Viz';
import {Box, Steps} from './kit';

// sort → spot 편집 거리 표. 값은 본문 코드 실행 결과.
const A = ['', 's', 'o', 'r', 't'];
const B = ['', 's', 'p', 'o', 't'];
const T = [
  [0, 1, 2, 3, 4],
  [1, 0, 1, 2, 3],
  [2, 1, 1, 1, 2],
  [3, 2, 2, 2, 2],
  [4, 3, 3, 3, 2],
];
const NOTES = [
  '첫 줄과 첫 칸을 채웁니다. 빈 글자에서 j글자를 만들려면 j번 넣고, i글자를 빈 글자로 만들려면 i번 뺍니다.',
  's 줄: s와 s는 같으므로 대각선 0을 그대로 받습니다. 오른쪽으로 갈수록 글자를 하나씩 더 넣어 1, 2, 3입니다.',
  'so 줄: so와 spo를 보면 p 하나를 넣으면 되어 1입니다.',
  'sor 줄: 네 칸 모두 2 이상입니다. r은 spot에 없는 글자입니다.',
  'sort 줄: 마지막 t가 같아 대각선의 2를 그대로 받습니다. 답은 2입니다.',
];

export default function EditDistanceTable() {
  const [step, setStep] = useState(0);
  return (
    <Viz title="sort를 spot으로 바꾸는 최소 횟수" caption="칸의 값은 왼쪽 글자를 그 줄까지, 위 글자를 그 칸까지 잘랐을 때의 편집 거리입니다.">
      <Steps step={step} max={4} setStep={setStep} />
      <div>
        <svg viewBox="0 0 600 230" className={s.svg} role="img" aria-label={`${NOTES[step]} 채운 줄: ${T.slice(0, step + 1).map((r, i) => `${A.slice(0, i + 1).join('') || '빈 글자'} 줄 ${r.join(', ')}`).join('. ')}`}>
          {B.map((c, j) => (
            <text key={j} x={182 + j * 60} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{c || '∅'}</text>
          ))}
          {A.map((c, i) => (
            <g key={i}>
              <text x={134} y={52 + i * 38} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{c || '∅'}</text>
              {T[i].map((v, j) => {
                const shown = i <= step;
                const now = step > 0 ? i === step : i === 0 || j === 0;
                const answer = step === 4 && i === 4 && j === 4;
                const visible = shown || j === 0;
                return <Box key={j} x={154 + j * 60} y={30 + i * 38} w={56} h={34} label={visible ? v : ''} color={answer ? 'var(--vok)' : now && visible ? 'var(--vb)' : null} strong={answer} />;
              })}
            </g>
          ))}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
