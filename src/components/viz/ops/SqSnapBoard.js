import React from 'react';
import Blackboard, {CHALK} from '../Blackboard';

// quantization.md: 값 0.1234(범위 -0.5~0.5)를 int8과 int4 눈금으로 옮기는 계산을 판서로 따라간다.
// int8: 간격 1/255, 코드 159, 복원 0.12353, 오차 약 0.00013 / int4: 간격 1/15, 코드 9, 복원 0.1, 오차 0.0234.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: 'int8: 눈금 256개',
    lines: [
      {
        lhs: 'd',
        rhs: '= \\dfrac{0.5 - (-0.5)}{255} = \\dfrac{1}{255} \\approx 0.00392',
        note: '눈금 간격. 범위 길이 1을 255칸으로 나눈다',
      },
      {
        lhs: 'c',
        rhs: '= \\operatorname{round}\\!\\left(\\dfrac{0.1234 - (-0.5)}{d}\\right)',
        note: '코드. 범위 시작에서 값까지가 눈금 간격 몇 개인지 센다',
      },
      {
        lhs: '',
        rhs: '= \\operatorname{round}(0.6234 \\times 255)',
        note: '간격 1/255로 나누는 것은 255를 곱하는 것과 같다',
      },
      {lhs: '', rhs: `= \\operatorname{round}(158.97) = ${Y('159')}`, note: '가장 가까운 정수로 반올림'},
      {
        lhs: '\\hat{x}',
        rhs: '= -0.5 + 159 \\times \\dfrac{1}{255}',
        note: '복원값. 코드로 눈금 위치를 되살린다',
      },
      {lhs: '', rhs: `= -0.5 + 0.62353 = ${Y('0.12353')}`},
      {
        lhs: '\\text{err}',
        rhs: `= |0.12353 - 0.1234| \\approx ${P('0.00013')}`,
        note: '오차. 복원값과 원래 값의 차이',
      },
    ],
  },
  {
    head: 'int4: 눈금 16개',
    lines: [
      {lhs: 'd', rhs: '= \\dfrac{1}{15} \\approx 0.0667', note: '눈금이 듬성해져 간격이 17배 넓다'},
      {lhs: 'c', rhs: '= \\operatorname{round}(0.6234 \\times 15)', note: '이번에는 15를 곱한다'},
      {lhs: '', rhs: `= \\operatorname{round}(9.351) = ${Y('9')}`},
      {lhs: '\\hat{x}', rhs: `= -0.5 + 9 \\times \\dfrac{1}{15} = -0.5 + 0.6 = ${Y('0.1')}`},
      {
        lhs: '\\text{err}',
        rhs: `= |0.1 - 0.1234| = ${P('0.0234')}`,
        note: 'int8 오차의 약 180배 (0.0234 ÷ 0.00013)',
      },
    ],
  },
];

export default function SqSnapBoard() {
  return (
    <Blackboard
      title="값 0.1234를 눈금에 옮기는 계산"
      caption="값 0.1234를 int8과 int4로 저장했다가 되살릴 때의 계산입니다. d는 눈금 간격, c는 코드(눈금 번호), x̂는 복원값, err는 오차입니다."
      parts={parts}
    />
  );
}
