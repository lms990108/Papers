import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Cell} from './parts';

// 같은 4행(id, 작성자, 조회수)을 디스크에 놓는 두 순서. 색은 views를 합산할 때 읽는 칸.
const ROWS = [['1', '김하늘', '120'], ['2', '이준', '340'], ['3', '김하늘', '95'], ['4', '박서연', '210']];
const C = 'var(--va)';
const WIDTH = [30, 58, 42];

export default function RowColumnLayout() {
  let x = 14;
  const rowCells = [];
  ROWS.forEach((r, i) => {
    r.forEach((v, j) => {
      rowCells.push(<Cell key={`${i}-${j}`} x={x} y={32} w={WIDTH[j]} h={28} text={v} color={j === 2 ? C : null} size={11} />);
      x += WIDTH[j];
    });
    x += 17;
  });
  return (
    <Viz title="조회수 합계를 낼 때 읽게 되는 칸" caption="파랑이 필요한 값입니다. 행 지향은 필요한 값이 흩어져 있어 사이의 값까지 함께 읽고, 열 지향은 한 덩어리만 읽습니다.">
      <div>
        <svg viewBox="0 0 600 224" className={s.svg} role="img" aria-label="행 지향은 1, 김하늘, 120, 2, 이준, 340처럼 행 단위로 놓여 조회수가 흩어져 있다. 열 지향은 id끼리, 작성자끼리, 조회수끼리 모여 있어 조회수 구간만 읽는다.">
          <text x={14} y={20} className={s.t} style={{fontWeight: 700}}>행 지향: 한 행씩 이어 놓기</text>
          {rowCells}
          <text x={14} y={82} className={s.ts}>행 1 · 행 2 · 행 3 · 행 4 순서. 합계를 내려면 모든 구간을 지나감</text>
          <text x={14} y={124} className={s.t} style={{fontWeight: 700}}>열 지향: 한 열씩 이어 놓기</text>
          {ROWS.map((r, i) => <Cell key={`a${i}`} x={14 + i * 30} y={136} w={30} h={28} text={r[0]} size={11} />)}
          {ROWS.map((r, i) => <Cell key={`b${i}`} x={160 + i * 58} y={136} w={58} h={28} text={r[1]} size={11} />)}
          {ROWS.map((r, i) => <Cell key={`c${i}`} x={418 + i * 42} y={136} w={42} h={28} text={r[2]} color={C} size={11} />)}
          <text x={74} y={186} textAnchor="middle" className={s.ts}>id 열</text>
          <text x={276} y={186} textAnchor="middle" className={s.ts}>작성자 열</text>
          <text x={502} y={186} textAnchor="middle" className={s.ts} style={{fill: C, fontWeight: 700}}>views 열만 읽음</text>
          <text x={14} y={212} className={s.ts}>765 = 120 + 340 + 95 + 210</text>
        </svg>
      </div>
    </Viz>
  );
}
