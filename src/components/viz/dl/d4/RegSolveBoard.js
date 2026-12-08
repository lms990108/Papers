import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// capacity.md '계산': 학습 오차 (w-3)^2에 벌점 λw^2를 더하면 최솟값이 w = 3/(1+λ)로 끌려간다는 것을 판서로 보여 준다.
// λ = 0.5이면 w = 2, 전체 값은 w = 3에서 4.5, w = 2에서 3.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '벌점을 더한 전체 값의 최솟값 찾기',
    lines: [
      {lhs: 'E(w)', rhs: `= ${Y('(w-3)^2')} + ${B('\\lambda w^2')}`, note: '학습 오차에 벌점을 더한 전체 값'},
      {
        lhs: "E'(w)",
        rhs: `= ${Y('2(w-3)')} + ${B('2\\lambda w')}`,
        note: '각 항의 기울기. (w−3)²은 2(w−3), λw²은 2λw',
      },
      {lhs: '0', rhs: '= 2(w-3) + 2\\lambda w', note: '전체 값이 가장 작은 곳은 기울기가 0이다'},
      {lhs: '', rhs: '= 2w - 6 + 2\\lambda w', note: '괄호를 푼다'},
      {lhs: '6', rhs: '= 2w + 2\\lambda w', note: '−6을 왼쪽으로 옮긴다'},
      {lhs: '', rhs: '= 2w\\,(1 + \\lambda)', note: 'w로 묶는다'},
      {
        lhs: 'w',
        rhs: `= \\dfrac{6}{2(1+\\lambda)} = ${P('\\dfrac{3}{1+\\lambda}')}`,
        note: '양변을 2(1+λ)로 나눈다. λ = 0이면 3',
      },
    ],
  },
  {
    head: 'λ = 0.5로 확인: w = 3과 w = 2의 전체 값',
    lines: [
      {lhs: 'w', rhs: '= \\dfrac{3}{1 + 0.5} = 2', note: '벌점이 있을 때 전체 값이 가장 작은 곳'},
      {lhs: 'E(3)', rhs: '= (3-3)^2 + 0.5 \\times 3^2 = 0 + 4.5 = 4.5', note: '학습 오차가 0인 자리'},
      {
        lhs: 'E(2)',
        rhs: `= (2-3)^2 + 0.5 \\times 2^2 = 1 + 2 = ${P('3')}`,
        note: '학습 오차는 1 늘었지만 벌점이 더 크게 줄어 3 < 4.5',
      },
    ],
  },
];

export default function RegSolveBoard() {
  return (
    <Blackboard
      title="벌점을 더한 오차의 최솟값 구하기"
      caption="학습 오차가 (w−3)²인 장난감 예에 벌점 λw²를 더하고, 전체 값이 가장 작은 w를 한 줄씩 구합니다."
      parts={parts}
    />
  );
}
