import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// attention.md: 두 token(오늘 [1, 0], 날씨 [0, 1])에서 오늘 줄의 어텐션 계산을 칠판 판서로 따라간다.
// query = key = value = 입력, d = 2. 비율은 (0.670, 0.330), 출력은 [0.670, 0.330].
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '1. 점수: query와 key의 곱(내적)을 √d로 나눈다',
    lines: [
      {lhs: 'q \\cdot k_1', rhs: '= 1 \\times 1 + 0 \\times 0', note: '오늘의 query [1, 0]과 오늘 key [1, 0], 같은 위치끼리 곱해 더한다'},
      {lhs: '', rhs: `= ${Y('1')}`},
      {lhs: 'q \\cdot k_2', rhs: '= 1 \\times 0 + 0 \\times 1', note: '오늘의 query [1, 0]과 날씨 key [0, 1]'},
      {lhs: '', rhs: `= ${B('0')}`},
      {lhs: 's_1', rhs: `= ${Y('1')} / \\sqrt{2} = ${Y('0.707')}`, note: 'd = 2이므로 √2 = 1.414로 나눈다'},
      {lhs: 's_2', rhs: `= ${B('0')} / \\sqrt{2} = ${B('0')}`},
    ],
  },
  {
    head: '2. 비율: 소프트맥스로 합이 1이 되게 한다',
    lines: [
      {lhs: 'e^{s_1}', rhs: `= e^{${Y('0.707')}} = 2.028`, note: 'e를 점수만큼 거듭제곱한다'},
      {lhs: 'e^{s_2}', rhs: `= e^{${B('0')}} = 1`},
      {lhs: 'Z', rhs: '= 2.028 + 1 = 3.028', note: 'Z는 두 값의 합'},
      {lhs: 'p_1', rhs: `= 2.028 / 3.028 = ${Y('0.670')}`, note: '각 값을 합으로 나눈다'},
      {lhs: 'p_2', rhs: `= 1 / 3.028 = ${B('0.330')}`, note: '0.670 + 0.330 = 1'},
    ],
  },
  {
    head: '3. 출력: value를 비율대로 섞는다',
    lines: [
      {lhs: 'y', rhs: `= ${Y('0.670')} \\times [1,\\ 0] + ${B('0.330')} \\times [0,\\ 1]`, note: 'value는 오늘 [1, 0], 날씨 [0, 1]'},
      {lhs: '', rhs: '= [0.670,\\ 0] + [0,\\ 0.330]', note: '비율을 각 칸에 곱한다'},
      {lhs: '', rhs: `= ${P('[0.670,\\ 0.330]')}`, note: '오늘 자리의 출력'},
    ],
  },
];

export default function AttentionTwoBoard() {
  return (
    <Blackboard
      title="오늘 줄의 어텐션 계산"
      caption="query, key, value가 모두 입력과 같고 d = 2일 때, 오늘 token의 출력을 점수부터 한 줄씩 따라갑니다."
      parts={parts}
    />
  );
}
