import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {Cell, Row} from './parts';

// 두 요청이 조회수 120을 각자 읽고 121을 써서 1이 사라진다.
const W = [50, 190, 190];
const STEPS = [
  ['1', 'views 읽기 → 120', ''],
  ['2', '', 'views 읽기 → 120'],
  ['3', '121 저장, COMMIT', ''],
  ['4', '', '121 저장, COMMIT'],
];
const DB = [120, 120, 120, 121, 121];
const NOTES = [
  '글 1번의 조회수는 120입니다. 두 사람이 거의 동시에 글을 엽니다. 두 번 열었으니 122가 돼야 합니다.',
  '요청 A가 120을 읽어 애플리케이션 메모리에 둡니다.',
  '요청 B도 120을 읽습니다. A가 곧 값을 바꾼다는 것을 모릅니다.',
  'A가 120 + 1 = 121을 저장합니다.',
  'B도 자기가 읽은 120에 1을 더해 121을 저장합니다. A가 올린 1이 사라졌습니다.',
];
const MAX = 4;

export default function LostUpdate() {
  const [step, setStep] = useState(0);
  return (
    <Viz title="읽고, 더하고, 저장하기가 겹칠 때" caption="맨 아래는 그 시점에 DB에 저장된 조회수입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 190" className={s.svg} role="img" aria-label={`${NOTES[step]} DB의 조회수 ${DB[step]}.`}>
          <Row x={85} y={8} widths={W} head cells={['시간', '요청 A', '요청 B']} />
          {STEPS.map((r, i) => (
            <Row key={r[0]} x={85} y={32 + i * 24} widths={W} cells={i < step ? r : [r[0], '', '']} color={i === step - 1 ? 'var(--va)' : null} />
          ))}
          <Cell x={85} y={146} w={240} h={30} head text="DB에 저장된 views" />
          <Cell x={325} y={146} w={190} h={30} text={DB[step]} color={step === 4 ? 'var(--vbad)' : 'var(--vok)'} />
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
