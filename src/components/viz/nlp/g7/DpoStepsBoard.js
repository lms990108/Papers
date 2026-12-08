import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// post-training.md: DPO 오차를 숫자 하나로 한 줄씩 따라간다.
// logprob: 학습 중 모델 (고른 -0.3, 버린 -1.2), 기준 모델 (고른 -0.5, 버린 -1.0). 차이 (+0.2, -0.2), 간격 0.4.
// sigma(0.4) = 1 / (1 + e^-0.4) = 0.599, 오차 = -ln 0.599 = 0.513. beta = 1.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '첫째: 기준 모델보다 얼마나 끌어올렸나',
    lines: [
      {
        lhs: 'd_w',
        rhs: `= (-0.3) - (-0.5) = ${Y('0.2')}`,
        note: '고른 답: 학습 중 모델의 logprob(−0.3)에서 기준 모델의 logprob(−0.5)을 뺀다',
      },
      {
        lhs: 'd_l',
        rhs: `= (-1.2) - (-1.0) = ${B('-0.2')}`,
        note: '버린 답: 같은 식. 기준 모델보다 오히려 내려갔다',
      },
    ],
  },
  {
    head: '둘째: 두 답의 간격',
    lines: [
      {
        lhs: 'g',
        rhs: `= d_w - d_l = ${Y('0.2')} - (${B('-0.2')})`,
        note: '고른 답의 차이에서 버린 답의 차이를 뺀다',
      },
      {lhs: '', rhs: `= ${P('0.4')}`},
    ],
  },
  {
    head: '셋째: 시그모이드를 거쳐 오차로',
    lines: [
      {
        lhs: '\\sigma(g)',
        rhs: '= \\dfrac{1}{1 + e^{-g}} = \\dfrac{1}{1 + e^{-0.4}}',
        note: '시그모이드 식에 간격 0.4를 넣는다',
      },
      {lhs: '', rhs: '= \\dfrac{1}{1 + 0.6703}', note: 'e의 −0.4제곱 ≈ 0.6703'},
      {lhs: '', rhs: '= \\dfrac{1}{1.6703} \\approx 0.599', note: '간격 0이었다면 0.5'},
      {lhs: 'E', rhs: '= -\\ln \\sigma(g) = -\\ln 0.599', note: '시그모이드 값에 −ln을 취한다'},
      {lhs: '', rhs: `\\approx ${P('0.513')}`, note: '간격 0이었다면 0.693. 간격이 벌어져 오차가 줄었다'},
    ],
  },
];

export default function DpoStepsBoard() {
  return (
    <Blackboard
      title="DPO 오차를 한 줄씩 따라가기"
      caption="고른 답과 버린 답의 logprob은 설명을 위한 값이고, 세기 β는 1로 두었습니다."
      parts={parts}
    />
  );
}
