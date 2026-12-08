import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// boosting.md: 열 점 세 라운드의 ε, α, 가중치 갱신, 합친 판정을 칠판 판서로 따라간다.
// 점 x = 1..10, 정답 +1 +1 +1 -1 -1 +1 +1 -1 -1 -1, 처음 가중치는 모두 0.1.
// 라운드 1: x < 3.5 이면 +1 (틀림 6, 7) / 라운드 2: x < 7.5 이면 +1 (틀림 4, 5) / 라운드 3: x < 5.5 이면 -1 (틀림 1, 2, 3, 8, 9, 10)
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '라운드 1: 그루터기 x < 3.5이면 +1, 아니면 -1. 틀린 점은 6, 7번',
    lines: [
      {lhs: '\\varepsilon', rhs: '= 0.1 + 0.1 = 0.2', note: '틀린 6, 7번의 가중치를 더한다'},
      {lhs: '\\alpha', rhs: `= \\tfrac12 \\ln\\frac{1 - 0.2}{0.2} = \\tfrac12 \\ln 4 \\approx ${Y('0.693')}`, note: '이 분류기의 표 크기. ln 4 ≈ 1.386'},
      {lhs: 'e^{\\alpha}', rhs: '= e^{\\frac12 \\ln 4} = \\sqrt{4} = 2', note: '틀린 점에 곱할 값. 맞힌 점에는 1/2를 곱한다'},
      {lhs: 'w_6', rhs: '= 0.1 \\times 2 = 0.2', note: '틀린 점은 e^α를 곱한다. 7번도 같다'},
      {lhs: 'w_1', rhs: '= 0.1 \\times \\tfrac12 = 0.05', note: '맞힌 여덟 점(1~5, 8~10번)은 1/e^α를 곱한다'},
      {lhs: 'Z', rhs: '= 2 \\times 0.2 + 8 \\times 0.05 = 0.8', note: '곱한 값을 모두 더한다'},
      {lhs: "w_6'", rhs: `= 0.2 / 0.8 = ${B('0.25')}`, note: '합 Z로 나눠 합이 1이 되게 한다(정규화)'},
      {lhs: "w_1'", rhs: `= 0.05 / 0.8 = ${B('0.0625')}`, note: '맞힌 여덟 점의 새 가중치'},
    ],
  },
  {
    head: '라운드 2: 그루터기 x < 7.5이면 +1, 아니면 -1. 틀린 점은 4, 5번',
    lines: [
      {lhs: '\\varepsilon', rhs: '= 0.0625 + 0.0625 = 0.125', note: '틀린 4, 5번의 가중치(라운드 1의 결과)를 더한다'},
      {lhs: '\\alpha', rhs: `= \\tfrac12 \\ln\\frac{1 - 0.125}{0.125} = \\tfrac12 \\ln 7 \\approx ${Y('0.973')}`, note: 'ln 7 ≈ 1.946'},
      {lhs: 'e^{\\alpha}', rhs: '= \\sqrt{7} \\approx 2.646', note: '맞힌 점에는 1/√7 ≈ 0.378을 곱한다'},
      {lhs: 'w_4', rhs: '= 0.0625 \\times 2.646 \\approx 0.1654', note: '틀린 점(4, 5번)'},
      {lhs: 'w_6', rhs: '= 0.25 \\times 0.378 \\approx 0.0945', note: '맞힌 6, 7번. 라운드 1에서 올라간 0.25를 줄인다'},
      {lhs: 'w_1', rhs: '= 0.0625 \\times 0.378 \\approx 0.0236', note: '맞힌 나머지 여섯 점(1~3, 8~10번)'},
      {lhs: 'Z', rhs: '= 2 \\times 0.1654 + 2 \\times 0.0945 + 6 \\times 0.0236 \\approx 0.6614', note: '곱한 값을 모두 더한다'},
      {lhs: "w_4'", rhs: `= 0.1654 / 0.6614 = ${B('0.25')}`, note: '합 Z로 나눈다'},
      {lhs: "w_6'", rhs: `= 0.0945 / 0.6614 \\approx ${B('0.143')}`, note: '6, 7번은 맞혀서 0.25에서 내려갔다'},
      {lhs: "w_1'", rhs: `= 0.0236 / 0.6614 \\approx ${B('0.036')}`, note: '나머지 여섯 점'},
    ],
  },
  {
    head: '라운드 3: 그루터기 x < 5.5이면 -1, 아니면 +1. 틀린 점은 1, 2, 3, 8, 9, 10번',
    lines: [
      {lhs: '\\varepsilon', rhs: '= 6 \\times \\tfrac{1}{28} = \\tfrac{3}{14} \\approx 0.214', note: '틀린 여섯 점의 가중치는 모두 1/28 ≈ 0.036'},
      {lhs: '\\alpha', rhs: `= \\tfrac12 \\ln\\frac{11/14}{3/14} = \\tfrac12 \\ln\\frac{11}{3} \\approx ${Y('0.650')}`, note: '마지막 라운드라 가중치 갱신은 필요 없다'},
    ],
  },
  {
    head: '합친 판정: 분류기마다 (답 × α)를 더한다',
    lines: [
      {lhs: 'H(4)', rhs: `= (-1)(0.693) + (+1)(0.973) + (-1)(0.650)`, note: '4번 점: 세 분류기의 답이 -1, +1, -1'},
      {lhs: '', rhs: `\\approx ${P('-0.37')}`, note: '음수라서 최종 답 -1. 정답과 같다'},
      {lhs: 'H(6)', rhs: `= (-1)(0.693) + (+1)(0.973) + (+1)(0.650)`, note: '6번 점: 라운드 1이 틀렸다. 답이 -1, +1, +1'},
      {lhs: '', rhs: `\\approx ${P('0.93')}`, note: '양수라서 최종 답 +1. 라운드 2, 3이 바로잡았다'},
    ],
  },
];

export default function BoostingRoundsBoard() {
  return (
    <Blackboard
      title="열 점 세 라운드의 계산"
      caption="ε은 틀린 점의 가중치 합, α는 분류기의 표 크기, Z는 가중치를 곱한 값의 합입니다. 노랑은 표 크기, 파랑은 새 가중치, 분홍은 합친 판정입니다."
      parts={parts}
    />
  );
}
