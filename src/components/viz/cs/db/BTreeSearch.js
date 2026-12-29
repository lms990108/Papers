import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {SURF, LINE, tint} from './parts';

// id 58인 행을 B-tree로 찾는다. 설명을 위해 페이지 하나에 값을 몇 개만 담았다.
const NOTES = [
  'id가 1부터 90까지인 글의 인덱스입니다. 맨 아래 칸(leaf)에 값이 정렬돼 있고, 위 칸은 어느 아래 칸으로 갈지 알려 줍니다. id 58을 찾습니다.',
  '맨 위(root)를 읽습니다. 58은 31 이상 61 미만이라 가운데 가지로 갑니다.',
  '가운데 페이지를 읽습니다. 58은 51 이상이라 오른쪽 가지로 갑니다.',
  'leaf 페이지를 읽습니다. 58이 있고, 그 행이 테이블의 어디에 있는지 적혀 있습니다.',
  '적힌 위치로 가서 테이블의 행을 읽습니다. 인덱스 3번, 테이블 1번, 모두 페이지 4개를 읽었습니다.',
];
const MAX = 4;

function Page({x, y, w, label, on}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={32} rx={5} fill={on ? tint('var(--va)', 20) : SURF} stroke={on ? 'var(--va)' : LINE} strokeWidth={on ? 1.8 : 1} />
      <text x={x + w / 2} y={y + 20.5} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: on ? 700 : 400}}>{label}</text>
    </g>
  );
}

export default function BTreeSearch() {
  const [step, setStep] = useState(0);
  const edge = (x1, y1, x2, y2, on) => <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? 'var(--va)' : LINE} strokeWidth={on ? 2 : 1} />;

  return (
    <Viz title="B-tree에서 id 58 찾기" caption="파랑은 읽은 페이지입니다. 실제 페이지 하나에는 값이 수백 개 들어가 층이 훨씬 적게 쌓입니다.">
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAX, step + 1))}>Next</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAX}</span>
      </Controls>
      <div>
        <svg viewBox="0 0 600 262" className={s.svg} role="img" aria-label={NOTES[step]}>
          {edge(300, 40, 100, 80, false)}
          {edge(300, 40, 300, 80, step >= 2)}
          {edge(300, 40, 500, 80, false)}
          {edge(300, 112, 190, 152, false)}
          {edge(300, 112, 310, 152, false)}
          {edge(300, 112, 450, 152, step >= 3)}
          <Page x={240} y={8} w={120} label="31 · 61" on={step >= 1} />
          <Page x={50} y={80} w={100} label="11 · 21" />
          <Page x={250} y={80} w={100} label="41 · 51" on={step >= 2} />
          <Page x={450} y={80} w={100} label="71 · 81" />
          <Page x={140} y={152} w={100} label="31 … 40" />
          <Page x={260} y={152} w={100} label="41 … 50" />
          <Page x={380} y={152} w={140} label="51 … 58 … 60" on={step >= 3} />
          <text x={12} y={172} className={s.ts}>leaf 페이지</text>
          <text x={12} y={28} className={s.ts}>root</text>
          {edge(450, 184, 450, 214, step >= 4)}
          <Page x={340} y={214} w={220} label="테이블의 58번 행" on={step >= 4} />
          <text x={12} y={234} className={s.ts}>테이블</text>
        </svg>
      </div>
      <Note>{NOTES[step]}</Note>
    </Viz>
  );
}
