import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// perceptron.md: 두 층으로 쌓은 퍼셉트론이 XOR 네 입력을 푸는 계산을 칠판 판서로 따라간다.
// 첫째 층 h1 = [x1 + x2 - 0.5 > 0], h2 = [x1 + x2 - 1.5 > 0] / 둘째 층 z = h1 - h2 - 0.5, y = [z > 0].
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

// 입력 (a, b)에 대한 네 줄: h1, h2, z, y
const part = (a, b, notes) => {
  const s = a + b;
  const h1 = s - 0.5 > 0 ? 1 : 0;
  const h2 = s - 1.5 > 0 ? 1 : 0;
  const z = h1 - h2 - 0.5;
  const y = z > 0 ? 1 : 0;
  const n = (v) => String(v);
  return {
    head: `입력 (x₁, x₂) = (${a}, ${b})`,
    lines: [
      {
        lhs: 'h_1',
        rhs: `= [\\,${a} + ${b} - 0.5 > 0\\,] = [\\,${n(s - 0.5)} > 0\\,] = ${Y(h1)}`,
        note: notes[0],
      },
      {
        lhs: 'h_2',
        rhs: `= [\\,${a} + ${b} - 1.5 > 0\\,] = [\\,${n(s - 1.5)} > 0\\,] = ${B(h2)}`,
        note: notes[1],
      },
      {
        lhs: 'z',
        rhs: `= ${Y(h1)} - ${B(h2)} - 0.5 = ${n(z)}`,
        note: notes[2],
      },
      {
        lhs: 'y',
        rhs: `= [\\,${n(z)} > 0\\,] = ${P(y)}`,
        note: notes[3],
      },
    ],
  };
};

const parts = [
  part(0, 0, ['0보다 크면 1, 아니면 0', '1.5를 빼서 더 엄격하게 본다', '둘째 층의 점수', '정답 0과 같다']),
  part(1, 0, ['하나라도 1이라 h₁이 1', '둘 다 1은 아니라 h₂는 0', 'h₁은 1, h₂는 0이라 양수', '정답 1과 같다']),
  part(0, 1, ['하나라도 1이라 h₁이 1', '둘 다 1은 아니라 h₂는 0', '(1, 0)과 같은 (h₁, h₂)라 같은 점수', '정답 1과 같다']),
  part(1, 1, ['둘 다 1이라 h₁도 1', '둘 다 1이라 h₂도 1', 'h₁ − h₂가 0이라 음수', '정답 0과 같다']),
];

export default function XorBoard() {
  return (
    <Blackboard
      title="두 층으로 XOR 네 입력을 한 줄씩 따라가기"
      caption="입력마다 첫째 층의 h₁, h₂를 구하고, 둘째 층의 점수 z로 y를 읽습니다. 네 입력 모두 정답과 같습니다."
      parts={parts}
    />
  );
}
