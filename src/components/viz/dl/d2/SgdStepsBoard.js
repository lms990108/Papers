import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// sgd.md: 정답이 3, 3, 1, 3인 표본 네 개를 w = 0, learning rate 0.1에서 SGD와 batch 방식으로 갱신하는 계산을 칠판 판서로 따라간다.
// SGD: 0.6, 1.08, 1.064, 1.4512 / batch: 평균 기울기 -5로 한 번 갱신해 0.5 / 네 표본 전체의 오차를 가장 작게 하는 w는 정답의 평균 2.5.
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;

const parts = [
  {
    head: 'SGD: 표본 하나를 읽을 때마다 갱신 (w = 0에서 시작)',
    lines: [
      {lhs: 'g_1', rhs: '= 2(0 - 3) = -6', note: '표본 1(정답 3)의 기울기 2(w − 정답)'},
      {lhs: 'w', rhs: '= 0 - 0.1 \\times (-6) = 0.6', note: '기울기를 빼서 갱신'},
      {lhs: 'g_2', rhs: '= 2(0.6 - 3) = -4.8', note: '표본 2(정답 3)'},
      {lhs: 'w', rhs: '= 0.6 - 0.1 \\times (-4.8) = 1.08'},
      {lhs: 'g_3', rhs: '= 2(1.08 - 1) = 0.16', note: '표본 3(정답 1). 기울기가 양수'},
      {lhs: 'w', rhs: '= 1.08 - 0.1 \\times 0.16 = 1.064', note: 'w가 왼쪽으로 줄어든다'},
      {lhs: 'g_4', rhs: '= 2(1.064 - 3) = -3.872', note: '표본 4(정답 3)'},
      {lhs: 'w', rhs: `= 1.064 - 0.1 \\times (-3.872) = ${P('1.4512')}`, note: '한 epoch 뒤, 갱신 네 번'},
    ],
  },
  {
    head: 'batch: 네 표본의 기울기를 모아 한 번만 갱신',
    lines: [
      {lhs: 'g_{1,2,4}', rhs: '= 2(0 - 3) = -6', note: 'w가 0에서 움직이지 않으니 정답 3인 표본은 모두 같다'},
      {lhs: 'g_3', rhs: '= 2(0 - 1) = -2', note: '정답 1인 표본'},
      {lhs: '\\bar g', rhs: '= (-6 - 6 - 2 - 6)/4 = -5', note: '네 기울기의 평균'},
      {lhs: 'w', rhs: `= 0 - 0.1 \\times (-5) = ${B('0.5')}`, note: '갱신 한 번'},
    ],
  },
  {
    head: '목표: 네 표본 전체의 오차를 가장 작게 하는 w',
    lines: [
      {lhs: 'w^*', rhs: '= (3 + 3 + 1 + 3)/4 = 2.5', note: '제곱 오차의 합이 가장 작은 w는 정답의 평균'},
    ],
  },
];

export default function SgdStepsBoard() {
  return (
    <Blackboard
      title="같은 기울기 계산 네 번, 갱신은 네 번과 한 번"
      caption="learning rate 0.1에서 SGD(주황)와 batch 방식(파랑)을 한 줄씩 계산했습니다. 두 방식 모두 기울기 계산은 네 번입니다."
      parts={parts}
    />
  );
}
