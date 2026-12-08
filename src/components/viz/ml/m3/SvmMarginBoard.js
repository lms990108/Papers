import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// svm.md: 8점 예에서 여백이 가장 큰 직선을 손으로 구하는 계산을 칠판 판서로 따라간다.
// 레이블 −1 점 (0,0), (1,0), (0,1), (1,1) / 레이블 +1 점 (3,3), (4,3), (3,4), (4,4).
// 가장 가까운 두 점 (1,1), (3,3)이 가장자리에 놓이는 w = (a, a), 결과 f(x) = 0.5 x1 + 0.5 x2 - 2.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '가장 가까운 두 점을 가장자리에 놓는다',
    lines: [
      {lhs: 'f(x)', rhs: '= a\\,x_1 + a\\,x_2 + b', note: '두 점을 잇는 방향이 (1, 1)이라 w = (a, a)로 둔다'},
      {lhs: 'f(1,\\,1)', rhs: `= a + a + b = ${Y('2a + b = -1')}`, note: '레이블 −1 쪽 가장자리'},
      {lhs: 'f(3,\\,3)', rhs: `= 3a + 3a + b = ${B('6a + b = 1')}`, note: '레이블 +1 쪽 가장자리'},
    ],
  },
  {
    head: 'a와 b를 구한다',
    lines: [
      {lhs: `${B('(6a + b)')} - ${Y('(2a + b)')}`, rhs: '= 1 - (-1)', note: '두 식을 뺀다. b가 사라진다'},
      {lhs: '4a', rhs: '= 2', note: '(6a + b) − (2a + b) = 4a'},
      {lhs: 'a', rhs: '= 0.5', note: '양쪽을 4로 나눈다'},
      {lhs: 'b', rhs: '= -1 - 2a = -1 - 1 = -2', note: '첫 식에 a를 넣는다'},
      {lhs: 'f(x)', rhs: `= ${P('0.5\\,x_1 + 0.5\\,x_2 - 2')}`, note: 'w = (0.5, 0.5), b = −2'},
    ],
  },
  {
    head: '여백 폭',
    lines: [
      {lhs: '\\lVert w \\rVert', rhs: '= \\sqrt{0.5^2 + 0.5^2} = \\sqrt{0.5} \\approx 0.707', note: 'w의 길이'},
      {lhs: '2 / \\lVert w \\rVert', rhs: '= 2 / 0.707 \\approx 2.83', note: '두 점 (1,1), (3,3) 사이 거리 2√2 ≈ 2.83과 같다'},
    ],
  },
  {
    head: '조건 y f(x) ≥ 1 확인',
    lines: [
      {lhs: '(1,\\,1)', rhs: '\\text{: } f = -1,\\ y = -1,\\ y f = 1', note: '가장자리에 닿는다'},
      {lhs: '(3,\\,3)', rhs: '\\text{: } f = 1,\\ y = 1,\\ y f = 1', note: '가장자리에 닿는다'},
      {lhs: '(0,\\,0)', rhs: '\\text{: } f = -2,\\ y = -1,\\ y f = 2', note: '가장자리 바깥이라 조건을 만족한다'},
    ],
  },
];

export default function SvmMarginBoard() {
  return (
    <Blackboard
      title="8점 예에서 여백이 가장 큰 직선 구하기"
      caption="가장 가까운 두 점 (1,1)과 (3,3)이 가장자리에 놓이게 하면 f(x) = 0.5x₁ + 0.5x₂ − 2가 나옵니다."
      parts={parts}
    />
  );
}
