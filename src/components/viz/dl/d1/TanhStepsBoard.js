import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// neural-network.md: 두 단계 사이에 tanh를 끼우면 합친 표와 다른 값이 나온다는 것을 판서로 보여 준다.
// h = tanh(a) = (0.2913, 0.4621), y = (0.7534, -0.3165). 합친 표의 (0.8, -0.35)와 다르다.
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: 'tanh로 누르기',
    lines: [
      {lhs: 'h_1', rhs: '= \\tanh(0.3) = 0.2913', note: '0.3은 약 3% 줄어든다'},
      {lhs: 'h_2', rhs: '= \\tanh(0.5) = 0.4621', note: '0.5는 약 8% 줄어든다'},
    ],
  },
  {
    head: '둘째 단계: h = (0.2913, 0.4621)이 입력',
    lines: [
      {
        lhs: 'y_1',
        rhs: `= 1 \\times 0.2913 + 1 \\times 0.4621 = ${P('0.7534')}`,
        note: '합친 표의 0.8과 다르다',
      },
      {
        lhs: 'y_2',
        rhs: '= 0.5 \\times 0.2913 + (-1) \\times 0.4621',
        note: '가중치 줄은 그대로 (0.5, −1)',
      },
      {
        lhs: '',
        rhs: `= 0.14565 - 0.4621 \\approx ${P('-0.3165')}`,
        note: '합친 표의 −0.35와 다르다',
      },
    ],
  },
];

export default function TanhStepsBoard() {
  return (
    <Blackboard
      title="사이에 tanh를 끼우면"
      caption="첫 단계의 점수를 tanh로 누른 뒤 둘째 단계에 넣은 계산입니다. 합친 표의 결과 (0.8, −0.35)와 다릅니다."
      parts={parts}
    />
  );
}
