import React from 'react';
import Blackboard, {CHALK} from '../Blackboard';

// benchmarks.md: 50문제에서 80%의 95% 오차 범위를 구하고, 82%와 78%가 구별되는지 판서로 보여 준다.
// 80%: 표준오차 0.0566, 오차 0.111. 82%: 0.0543, 0.106. 78%: 0.0586, 0.115. 차이의 표준오차 0.0799, 1.96배 0.157.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '50문제에서 80%의 오차',
    lines: [
      {lhs: '\\text{표준오차}', rhs: '= \\sqrt{\\dfrac{0.8 \\times 0.2}{50}}', note: '식에 p = 0.8, n = 50을 넣는다'},
      {lhs: '', rhs: '= \\sqrt{0.0032}', note: '0.8 × 0.2 = 0.16이고 0.16 ÷ 50 = 0.0032'},
      {lhs: '', rhs: '\\approx 0.0566', note: '제곱근을 구한다. 약 5.7%p'},
      {lhs: '\\text{오차}', rhs: '= 1.96 \\times 0.0566 \\approx 0.111', note: '95% 구간은 표준오차의 1.96배'},
      {lhs: '\\text{구간}', rhs: `= 80\\% \\pm 11\\text{\\%p} = ${Y('69\\% \\sim 91\\%')}`, note: '80%를 가운데에 두고 ±0.111'},
    ],
  },
  {
    head: '82%와 78%는 구별되나',
    lines: [
      {lhs: '82\\%', rhs: '= 0.82 \\pm 1.96\\sqrt{\\dfrac{0.82 \\times 0.18}{50}}', note: '같은 식에 p = 0.82를 넣는다'},
      {lhs: '', rhs: `= 0.82 \\pm 1.96 \\times 0.0543 = ${Y('71\\% \\sim 93\\%')}`, note: '0.82 × 0.18 ÷ 50 = 0.002952, 제곱근은 0.0543'},
      {lhs: '78\\%', rhs: `= 0.78 \\pm 1.96 \\times 0.0586 = ${Y('67\\% \\sim 89\\%')}`, note: '0.78 × 0.22 ÷ 50 = 0.003432, 제곱근은 0.0586. 두 구간이 크게 겹친다'},
      {lhs: '\\text{차이의 표준오차}', rhs: '= \\sqrt{0.0543^2 + 0.0586^2}', note: '두 표준오차를 각각 제곱해 더한 뒤 제곱근을 구한다'},
      {lhs: '', rhs: '= \\sqrt{0.002952 + 0.003432} = \\sqrt{0.006384}', note: '제곱한 값은 위에서 구한 0.002952와 0.003432'},
      {lhs: '', rhs: '\\approx 0.080', note: '약 8%p'},
      {lhs: '\\text{우연의 폭}', rhs: `= 1.96 \\times 0.080 \\approx ${P('0.157')}`, note: '차이가 이 값(약 16%p)을 넘어야 우연이 아니라고 본다. 실제 차이는 82% − 78% = 4%p'},
    ],
  },
];

export default function BenchmarksMarginBoard() {
  return (
    <Blackboard
      title="50문제 점수의 오차 범위"
      caption="95% 신뢰구간(점수가 우연으로 흔들리는 범위)을 표준오차의 1.96배로 잡은 계산입니다."
      parts={parts}
    />
  );
}
