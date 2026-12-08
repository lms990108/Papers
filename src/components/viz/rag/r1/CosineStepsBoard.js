import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// retrieval.md: 질문 q=(1,0)과 청크 A(1,0), B(0,1), C(1,1)의 코사인을 칠판 판서로 따라간다.
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '질문 q = (1, 0)의 길이',
    lines: [
      {lhs: '\\|q\\|', rhs: '= \\sqrt{1^2 + 0^2} = \\sqrt{1} = 1', note: '각 값을 제곱해 더하고 제곱근을 씌운다. 아래 세 계산에 모두 쓴다'},
    ],
  },
  {
    head: '청크 A = (1, 0)',
    lines: [
      {lhs: 'q \\cdot A', rhs: '= 1 \\times 1 + 0 \\times 0 = 1', note: '같은 자리끼리 곱해 더한다'},
      {lhs: '\\|A\\|', rhs: '= \\sqrt{1^2 + 0^2} = 1', note: 'A의 길이'},
      {lhs: '\\cos(q, A)', rhs: `= \\dfrac{1}{1 \\times 1} = ${P('1')}`, note: '내적을 두 길이의 곱으로 나눈다. 같은 방향이라 1'},
    ],
  },
  {
    head: '청크 B = (0, 1)',
    lines: [
      {lhs: 'q \\cdot B', rhs: '= 1 \\times 0 + 0 \\times 1 = 0', note: '같은 자리끼리 곱해 더한다'},
      {lhs: '\\|B\\|', rhs: '= \\sqrt{0^2 + 1^2} = 1', note: 'B의 길이'},
      {lhs: '\\cos(q, B)', rhs: `= \\dfrac{0}{1 \\times 1} = ${P('0')}`, note: '직각이라 0'},
    ],
  },
  {
    head: '청크 C = (1, 1)',
    lines: [
      {lhs: 'q \\cdot C', rhs: '= 1 \\times 1 + 0 \\times 1 = 1', note: '같은 자리끼리 곱해 더한다'},
      {lhs: '\\|C\\|', rhs: '= \\sqrt{1^2 + 1^2} = \\sqrt{2} \\approx 1.414', note: 'C의 길이'},
      {lhs: '\\cos(q, C)', rhs: `= \\dfrac{1}{1 \\times 1.414} \\approx ${P('0.707')}`, note: '질문과 45도를 이루는 방향'},
    ],
  },
];

export default function CosineStepsBoard() {
  return (
    <Blackboard
      title="코사인을 한 줄씩 따라가기"
      caption="질문 (1, 0)과 청크 A, B, C의 코사인을 차례로 구합니다."
      parts={parts}
    />
  );
}
