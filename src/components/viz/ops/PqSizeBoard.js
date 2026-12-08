import React from 'react';
import Blackboard, {CHALK} from '../Blackboard';

// quantization.md: 1024차원 FP32 벡터를 프로덕트 양자화(PQ)로 줄였을 때 크기와 배율을 판서로 따라간다.
// 원본 4,096B. m=128이면 128B(32배, 1억 개 12.8GB), m=64이면 64B(64배, 6.4GB). 코드북 약 1.05MB.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '원본: 1024차원 FP32',
    lines: [
      {lhs: '\\text{원본}', rhs: `= 1024 \\times 4\\,\\text{B} = ${Y('4{,}096\\,\\text{B}')}`, note: '값 하나가 4바이트'},
    ],
  },
  {
    head: '조각 128개 (m = 128)',
    lines: [
      {lhs: '\\text{조각 크기}', rhs: '= 1024 \\div 128 = 8\\text{차원}', note: '조각 하나가 8차원'},
      {
        lhs: '\\text{저장}',
        rhs: `= 128 \\times 1\\,\\text{B} = ${Y('128\\,\\text{B}')}`,
        note: '조각마다 번호 1바이트(0~255)',
      },
      {lhs: '\\text{배율}', rhs: `= 4{,}096 \\div 128 = ${P('\\text{32배}')}`},
      {
        lhs: '1\\text{억 개}',
        rhs: `= 10^8 \\times 128\\,\\text{B} = ${B('12.8\\,\\text{GB}')}`,
      },
    ],
  },
  {
    head: '조각 64개 (m = 64)',
    lines: [
      {lhs: '\\text{저장}', rhs: `= 64 \\times 1\\,\\text{B} = ${Y('64\\,\\text{B}')}`, note: '조각이 16차원으로 커진다'},
      {lhs: '\\text{배율}', rhs: `= 4{,}096 \\div 64 = ${P('\\text{64배}')}`},
      {lhs: '1\\text{억 개}', rhs: `= 10^8 \\times 64\\,\\text{B} = ${B('6.4\\,\\text{GB}')}`},
    ],
  },
  {
    head: '코드북 (m = 128)',
    lines: [
      {
        lhs: '\\text{코드북}',
        rhs: '= 128 \\times 256 \\times 8 \\times 4\\,\\text{B}',
        note: '조각 128개 × 대표점 256개 × 대표점 하나 8차원 × 값 4바이트',
      },
      {
        lhs: '',
        rhs: '= 1{,}048{,}576\\,\\text{B} \\approx 1.05\\,\\text{MB}',
        note: '12.8GB에 비하면 무시할 크기',
      },
    ],
  },
];

export default function PqSizeBoard() {
  return (
    <Blackboard
      title="PQ가 벡터 하나를 얼마나 줄이는지"
      caption="1024차원 FP32 벡터를 조각 수 m으로 나눠 조각마다 번호 1바이트로 저장하는 계산입니다. 벡터 크기만 센 값이고 HNSW 그래프는 빠져 있습니다."
      parts={parts}
    />
  );
}
