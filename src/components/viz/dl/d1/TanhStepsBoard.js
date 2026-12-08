import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// neural-network.md: 두 층 사이에 tanh를 끼우면 합친 표와 다른 값이 나온다는 것을 판서로 보여 준다.
// h = tanh(a) = (0.2913, 0.4621), y = (0.7534, -0.3165). 합친 표의 (0.8, -0.35)와 다르다.
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: 'tanh로 누르기',
    lines: [
      {lhs: 'h_1', rhs: '= \\tanh(0.3) = \\dfrac{e^{0.3} - e^{-0.3}}{e^{0.3} + e^{-0.3}}', note: 'tanh 식에 0.3을 넣는다'},
      {lhs: '', rhs: '= \\dfrac{1.3499 - 0.7408}{1.3499 + 0.7408}', note: 'e의 0.3제곱 ≈ 1.3499, e의 −0.3제곱 ≈ 0.7408'},
      {lhs: '', rhs: '= \\dfrac{0.6091}{2.0907} = 0.2913', note: '0.3이 약 3% 줄었다'},
      {lhs: 'h_2', rhs: '= \\tanh(0.5) = \\dfrac{e^{0.5} - e^{-0.5}}{e^{0.5} + e^{-0.5}}', note: '같은 식에 0.5를 넣는다'},
      {lhs: '', rhs: '= \\dfrac{1.6487 - 0.6065}{1.6487 + 0.6065}', note: 'e의 0.5제곱 ≈ 1.6487, e의 −0.5제곱 ≈ 0.6065'},
      {lhs: '', rhs: '= \\dfrac{1.0422}{2.2552} = 0.4621', note: '0.5는 약 8% 줄었다. 큰 값을 더 세게 누른다'},
    ],
  },
  {
    head: '둘째 층: h = (0.2913, 0.4621)이 입력',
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
      caption="첫째 층의 점수를 tanh로 누른 뒤 둘째 층에 넣은 계산입니다. 합친 표의 결과 (0.8, −0.35)와 다릅니다."
      parts={parts}
    />
  );
}
