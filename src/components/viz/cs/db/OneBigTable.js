import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {Row} from './parts';

// 게시글, 작성자, 부서를 한 표에 넣었을 때: 개발팀 층수를 한 행만 고친 상태.
const W = [46, 150, 80, 80, 70];
const ROWS = [
  ['1', '배포 절차 안내', '김하늘', '개발팀', '6층'],
  ['2', '연차 신청 방법', '이준', '인사팀', '3층'],
  ['3', '장애 회고', '김하늘', '개발팀', '5층'],
  ['4', '코드 리뷰 규칙', '박서연', '개발팀', '5층'],
];
const MARK = ['var(--vok)', null, 'var(--vbad)', 'var(--vbad)'];

export default function OneBigTable() {
  return (
    <Viz title="한 표에 다 넣고, 개발팀이 6층으로 옮겼을 때" caption="층수가 게시글 수만큼 반복해서 적혀 있습니다. 한 행(초록)만 고치고 두 행(빨강)을 빠뜨리면 개발팀의 층수가 두 가지가 됩니다.">
      <div>
        <svg viewBox="0 0 600 176" className={s.svg} role="img" aria-label="게시글 표에 작성자, 부서, 층이 함께 들어 있다. 개발팀 글 3건 중 1번 행은 6층, 3번과 4번 행은 5층으로 남아 서로 어긋난다.">
          <Row x={12} y={8} widths={W} head cells={['id', '제목', '작성자', '부서', '층']} />
          {ROWS.map((r, i) => (
            <Row key={r[0]} x={12} y={32 + i * 24} widths={W} cells={r} colors={[null, null, null, null, MARK[i]]} />
          ))}
          <text x={450} y={48} className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>고친 행</text>
          <text x={450} y={96} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>빠뜨린 행</text>
          <text x={450} y={120} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>빠뜨린 행</text>
          <text x={12} y={160} className={s.ts}>개발팀은 몇 층인가? 이 표만 봐서는 알 수 없음</text>
        </svg>
      </div>
    </Viz>
  );
}
