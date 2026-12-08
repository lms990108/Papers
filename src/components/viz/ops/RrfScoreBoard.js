import React from 'react';
import Blackboard, {CHALK} from '../Blackboard';

// filtered-hybrid-search.md: RRF(k=60)로 문서 네 개의 점수를 한 줄씩 계산한다.
// BM25 목록 c7, c3, c9 / 벡터 목록 c3, c5, c7. 결과 c3 0.0325, c7 0.0323, c5 0.0161, c9 0.0159.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: 'c3: BM25 2위, 벡터 1위',
    lines: [
      {lhs: '\\mathrm{RRF}(c3)', rhs: `= \\dfrac{1}{${Y('60 + 2')}} + \\dfrac{1}{${B('60 + 1')}}`, note: '목록마다 1 ÷ (60 + 순위)를 구해 더한다'},
      {lhs: '', rhs: '= \\dfrac{1}{62} + \\dfrac{1}{61} = 0.01613 + 0.01639'},
      {lhs: '', rhs: `= ${P('0.0325')}`},
    ],
  },
  {
    head: 'c7: BM25 1위, 벡터 3위',
    lines: [
      {lhs: '\\mathrm{RRF}(c7)', rhs: `= \\dfrac{1}{${Y('60 + 1')}} + \\dfrac{1}{${B('60 + 3')}}`},
      {lhs: '', rhs: '= \\dfrac{1}{61} + \\dfrac{1}{63} = 0.01639 + 0.01587'},
      {lhs: '', rhs: `= ${P('0.0323')}`},
    ],
  },
  {
    head: 'c5: 벡터 2위만, c9: BM25 3위만',
    lines: [
      {lhs: '\\mathrm{RRF}(c5)', rhs: `= \\dfrac{1}{${B('60 + 2')}} = \\dfrac{1}{62} = ${P('0.0161')}`, note: 'BM25 목록에 없어서 그쪽 항은 없다'},
      {lhs: '\\mathrm{RRF}(c9)', rhs: `= \\dfrac{1}{${Y('60 + 3')}} = \\dfrac{1}{63} = ${P('0.0159')}`, note: '벡터 목록에 없어서 그쪽 항은 없다'},
    ],
  },
  {
    head: '합친 순서',
    lines: [
      {lhs: '\\text{c3}', rhs: '> \\text{c7} > \\text{c5} > \\text{c9}', note: '두 목록에 모두 오른 c3, c7이 앞선다'},
    ],
  },
];

export default function RrfScoreBoard() {
  return (
    <Blackboard
      title="RRF 점수를 문서별로 계산하기"
      caption="k = 60일 때 위 그림의 문서 네 개의 점수입니다. 노랑은 BM25 목록의 순위, 파랑은 벡터 목록의 순위로 받은 몫입니다."
      parts={parts}
    />
  );
}
