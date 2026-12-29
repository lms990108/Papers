import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {Cell, Row} from './parts';

// A는 댓글 수를 두 번 읽고, 그사이 B가 댓글을 하나 넣고 커밋한다.
const W = [50, 190, 190];
const STEPS = [
  ['1', 'BEGIN', ''],
  ['2', '댓글 수 읽기', ''],
  ['3', '', '댓글 INSERT'],
  ['4', '', 'COMMIT'],
  ['5', '댓글 수 다시 읽기', ''],
];
const NOTES = [
  '글 2번에는 댓글이 3개 있습니다. A는 읽기만 하고 B는 댓글을 씁니다. Next를 눌러 시간 순서대로 진행합니다.',
  'A가 트랜잭션을 시작합니다.',
  'A의 첫 번째 읽기는 두 격리 수준 모두 3입니다.',
  'B가 댓글을 넣었지만 아직 커밋하지 않았습니다. 다른 트랜잭션에는 보이지 않습니다.',
  'B가 커밋합니다. 댓글은 이제 확정됐습니다.',
  'A가 다시 읽습니다. READ COMMITTED는 4, REPEATABLE READ는 처음과 같은 3입니다.',
];
const MAX = 5;

export default function IsolationTimeline() {
  const [step, setStep] = useState(0);
  const first = step >= 2 ? '3' : '-';
  const rc = step >= 5 ? '4' : '-';
  const rr = step >= 5 ? '3' : '-';
  return (
    <Viz title="두 번 읽는 사이에 다른 트랜잭션이 커밋하면" caption="아래 표는 A가 읽은 댓글 수입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 262" className={s.svg} role="img" aria-label={`${NOTES[step]} A의 첫 읽기 ${first}, 두 번째 읽기 READ COMMITTED ${rc}, REPEATABLE READ ${rr}.`}>
          <Row x={85} y={8} widths={W} head cells={['시간', '트랜잭션 A', '트랜잭션 B']} />
          {STEPS.map((r, i) => (
            <Row key={r[0]} x={85} y={32 + i * 24} widths={W} cells={i < step ? r : [r[0], '', '']} color={i === step - 1 ? 'var(--va)' : null} />
          ))}
          <Row x={85} y={172} widths={[150, 140, 140]} head cells={['격리 수준', '첫 번째 읽기', '두 번째 읽기']} />
          <Row x={85} y={196} widths={[150, 140]} cells={['READ COMMITTED', first]} />
          <Cell x={375} y={196} w={140} text={rc} color={step >= 5 ? 'var(--vb)' : null} />
          <Row x={85} y={220} widths={[150, 140]} cells={['REPEATABLE READ', first]} />
          <Cell x={375} y={220} w={140} text={rr} color={step >= 5 ? 'var(--vok)' : null} />
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
