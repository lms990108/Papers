import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {Cell, Row} from './parts';

// users를 한 행씩 보며 posts에서 짝(user_id)을 찾아 결과를 만든다.
const USERS = [['1', '김하늘'], ['2', '이준'], ['3', '박서연'], ['4', '최민']];
const POSTS = [['1', '1', '배포 절차 안내'], ['2', '2', '연차 신청 방법'], ['3', '1', '장애 회고'], ['4', '3', '코드 리뷰 규칙']];
const NOTES = [
  'users.id와 posts.user_id가 같은 행끼리 짝을 짓습니다. Next를 눌러 users를 한 행씩 확인합니다.',
  '김하늘(id 1)의 짝은 글 1번과 3번, 두 건입니다. users의 한 행이 결과에서는 두 행이 됩니다.',
  '이준(id 2)의 짝은 글 2번 한 건입니다.',
  '박서연(id 3)의 짝은 글 4번 한 건입니다.',
  '최민(id 4)은 짝이 없습니다. INNER JOIN은 이 사람을 버리고, LEFT JOIN은 제목을 NULL로 채워 남깁니다. 결과는 INNER 4행, LEFT 5행입니다.',
];
const MAX = 4;

export default function JoinSteps() {
  const [step, setStep] = useState(0);
  const uid = String(step);
  const inner = [];
  const left = [];
  USERS.slice(0, step).forEach(([id, name]) => {
    const found = POSTS.filter((p) => p[1] === id);
    found.forEach((p) => {
      inner.push([name, p[2], id]);
      left.push([name, p[2], id]);
    });
    if (found.length === 0) left.push([name, 'NULL', id]);
  });

  const result = (x, title, rows) => (
    <g>
      <text x={x} y={182} className={s.t} style={{fontWeight: 700}}>{title}: {rows.length}행</text>
      <Row x={x} y={190} widths={[80, 170]} head cells={['name', 'title']} />
      {rows.map(([name, title2, id], i) => (
        <Row key={`${name}${title2}`} x={x} y={214 + i * 24} widths={[80, 170]} cells={[name, title2]} color={id === uid ? (title2 === 'NULL' ? 'var(--vb)' : 'var(--vok)') : null} />
      ))}
    </g>
  );

  return (
    <Viz title="users와 posts를 조인하기" caption="파랑은 지금 보는 사람과 그 사람의 글, 초록은 이번에 생긴 결과 행, 주황은 짝이 없어 NULL로 채운 행입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 340" className={s.svg} role="img" aria-label={`users ${step}행까지 확인. INNER JOIN 결과 ${inner.length}행, LEFT JOIN 결과 ${left.length}행. ${NOTES[step]}`}>
          <text x={20} y={20} className={s.t} style={{fontWeight: 700}}>users</text>
          <Row x={20} y={28} widths={[40, 90]} head cells={['id', 'name']} />
          {USERS.map((u, i) => (
            <Row key={u[0]} x={20} y={52 + i * 24} widths={[40, 90]} cells={u} color={u[0] === uid ? 'var(--va)' : null} />
          ))}
          <text x={260} y={20} className={s.t} style={{fontWeight: 700}}>posts</text>
          <Row x={260} y={28} widths={[40, 70, 170]} head cells={['id', 'user_id', 'title']} />
          {POSTS.map((p, i) => (
            <g key={p[0]}>
              <Cell x={260} y={52 + i * 24} w={40} text={p[0]} />
              <Cell x={300} y={52 + i * 24} w={70} text={p[1]} color={p[1] === uid ? 'var(--va)' : null} />
              <Cell x={370} y={52 + i * 24} w={170} text={p[2]} color={p[1] === uid ? 'var(--va)' : null} />
            </g>
          ))}
          {result(20, 'INNER JOIN', inner)}
          {result(320, 'LEFT JOIN', left)}
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
