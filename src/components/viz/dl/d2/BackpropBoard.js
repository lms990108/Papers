import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// backpropagation.md: 층이 둘인 망(x = 1, w₁ = 0.5, w₂ = 1, t = 0)의 순방향, 칸마다의 변화율, 역방향, 경사하강법 한 step을 칠판 판서로 따라간다.
// 값은 소수 넷째 자리까지 반올림해 적었고, 계산은 반올림 전 값으로 했다(h = 0.46212, h² = 0.21355).
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const dE = (v) => `\\partial E/\\partial ${v}`;

const parts = [
  {
    head: '순방향: 값을 앞에서 뒤로 만든다',
    lines: [
      {lhs: 'a', rhs: '= w_1 x = 0.5 \\times 1 = 0.5', note: '입력 x = 1에 첫 가중치를 곱한다. x는 저장'},
      {lhs: 'h', rhs: `= \\tanh(a) = \\tanh(0.5) = ${Y('0.4621')}`, note: 'tanh(0.5)는 앞에서 구한 값. h는 저장'},
      {lhs: 'y', rhs: '= w_2 h = 1 \\times 0.4621 = 0.4621', note: 'y는 저장'},
      {lhs: 'E', rhs: '= (y - t)^2 = 0.4621^2 = 0.2136', note: '정답 t = 0이라 (y − 0)²'},
    ],
  },
  {
    head: '칸마다의 변화율: 저장한 값을 넣는다',
    lines: [
      {lhs: dE('y'), rhs: '= 2(y - t) = 2 \\times 0.4621 = 0.9242', note: 'E = (y − t)²를 y로 미분한 값'},
      {lhs: '\\partial y/\\partial w_2', rhs: '= h = 0.4621', note: 'y = w₂h를 w₂로 미분하면 h'},
      {lhs: '\\partial y/\\partial h', rhs: '= w_2 = 1', note: 'y = w₂h를 h로 미분하면 w₂'},
      {lhs: '\\partial h/\\partial a', rhs: '= 1 - h^2 = 1 - 0.2136 = 0.7864', note: 'tanh의 변화율'},
      {lhs: '\\partial a/\\partial w_1', rhs: '= x = 1', note: 'a = w₁x를 w₁로 미분하면 x'},
    ],
  },
  {
    head: '역방향: 새 신호 = 뒤에서 온 신호 × 이 칸의 변화율',
    lines: [
      {lhs: dE('y'), rhs: '= 0.9242', note: '출력 오차가 보내는 첫 신호'},
      {lhs: dE('w_2'), rhs: `= 0.9242 \\times h = 0.9242 \\times 0.4621 = ${P('0.4271')}`, note: 'y에서 w₂로: 변화율 h를 곱한다. w₂의 기울기'},
      {lhs: dE('h'), rhs: '= 0.9242 \\times w_2 = 0.9242 \\times 1 = 0.9242', note: 'y에서 h로: 변화율 w₂를 곱한다. h에는 정답이 없어도 신호가 온다'},
      {lhs: dE('a'), rhs: '= 0.9242 \\times (1 - h^2)', note: 'h에서 a로: 변화율 1 − h²를 곱한다'},
      {lhs: '', rhs: '= 0.9242 \\times 0.7864 = 0.7269'},
      {lhs: dE('w_1'), rhs: `= 0.7269 \\times x = 0.7269 \\times 1 = ${P('0.7269')}`, note: 'a에서 w₁으로: 변화율 x를 곱한다. w₁의 기울기'},
    ],
  },
  {
    head: '경사하강법 한 step: learning rate 0.1',
    lines: [
      {lhs: 'w_1', rhs: '\\leftarrow 0.5 - 0.1 \\times 0.7269 = 0.4273', note: '기울기를 빼서 고친다'},
      {lhs: 'w_2', rhs: '\\leftarrow 1 - 0.1 \\times 0.4271 = 0.9573'},
      {lhs: 'h', rhs: '= \\tanh(0.4273 \\times 1) = 0.4031', note: '고친 가중치로 순방향을 다시 한다'},
      {lhs: 'y', rhs: '= 0.9573 \\times 0.4031 = 0.3859'},
      {lhs: 'E', rhs: `= 0.3859^2 = ${P('0.1489')}`, note: '오차가 0.2136에서 줄었다'},
    ],
  },
];

export default function BackpropBoard() {
  return (
    <Blackboard
      title="순방향에서 역방향, 한 step까지 한 줄씩"
      caption="값은 소수 넷째 자리까지 반올림해 적었고 계산은 반올림 전 값으로 했습니다. 그래서 곱셈이 끝자리에서 1쯤 어긋날 수 있습니다."
      parts={parts}
    />
  );
}
