import React from 'react';
import Blackboard, {CHALK} from '../../Blackboard';

// 게시글 4건에서 "연차 신청"에 대한 문서 3의 BM25 점수.
// N=4, 길이 3,3,3,6 → avgdl=3.75, k1=1.2, b=0.75. 연차 0.755 + 신청 0.388 = 1.143.
const Y = (t) => `\\textcolor{${CHALK.yellow}}{${t}}`;
const B = (t) => `\\textcolor{${CHALK.blue}}{${t}}`;
const P = (t) => `\\textcolor{${CHALK.pink}}{${t}}`;

const parts = [
  {
    head: '드문 정도 idf: 적은 문서에 나오는 단어일수록 큽니다',
    lines: [
      {lhs: '\\mathrm{idf}', rhs: '= \\ln\\left(1 + \\dfrac{N - n + 0.5}{n + 0.5}\\right)', note: 'N은 전체 문서 수, n은 그 단어가 든 문서 수'},
      {lhs: '\\mathrm{idf}(\\text{연차})', rhs: '= \\ln\\left(1 + \\dfrac{4 - 2 + 0.5}{2 + 0.5}\\right)', note: '4건 중 2건에 있다'},
      {lhs: '', rhs: '= \\ln\\left(1 + \\dfrac{2.5}{2.5}\\right)'},
      {lhs: '', rhs: `= \\ln 2 = ${Y('0.693')}`},
      {lhs: '\\mathrm{idf}(\\text{신청})', rhs: '= \\ln\\left(1 + \\dfrac{4 - 3 + 0.5}{3 + 0.5}\\right)', note: '4건 중 3건에 있다'},
      {lhs: '', rhs: '= \\ln\\left(1 + \\dfrac{1.5}{3.5}\\right)'},
      {lhs: '', rhs: `= \\ln 1.4286 = ${Y('0.357')}`, note: '흔한 단어라 연차보다 작다'},
    ],
  },
  {
    head: '횟수와 길이 tf: 문서 3은 길이 3이고 두 단어가 한 번씩 나옵니다',
    lines: [
      {lhs: '\\mathrm{tf}', rhs: '= \\dfrac{f}{f + k_1 \\times L}', note: 'f는 문서 안에서 나온 횟수, L은 길이 보정, k1 = 1.2'},
      {lhs: 'L', rhs: '= 1 - b + b \\times \\dfrac{dl}{avgdl}', note: 'dl은 이 문서의 token 수, b = 0.75'},
      {lhs: 'avgdl', rhs: '= \\dfrac{3 + 3 + 3 + 6}{4} = 3.75', note: '네 문서의 평균 길이'},
      {lhs: 'L', rhs: '= 1 - 0.75 + 0.75 \\times \\dfrac{3}{3.75}'},
      {lhs: '', rhs: '= 0.25 + 0.6 = 0.85', note: '평균보다 짧아서 1보다 작다'},
      {lhs: '\\mathrm{tf}', rhs: '= \\dfrac{1}{1 + 1.2 \\times 0.85}'},
      {lhs: '', rhs: `= \\dfrac{1}{2.02} = ${B('0.495')}`, note: '연차와 신청 모두 같은 값'},
    ],
  },
  {
    head: '곱하고 더하기',
    lines: [
      {lhs: '\\mathrm{score}', rhs: '= (k_1 + 1) \\times \\mathrm{idf} \\times \\mathrm{tf}', note: 'k1 + 1 = 2.2는 모든 단어에 똑같이 곱하는 상수'},
      {lhs: '\\mathrm{score}(\\text{연차})', rhs: `= 2.2 \\times ${Y('0.693')} \\times ${B('0.495')} = 0.755`},
      {lhs: '\\mathrm{score}(\\text{신청})', rhs: `= 2.2 \\times ${Y('0.357')} \\times ${B('0.495')} = 0.388`},
      {lhs: '\\text{문서 3}', rhs: `= 0.755 + 0.388 = ${P('1.143')}`, note: '검색어 단어별 점수를 더한 값'},
    ],
  },
];

export default function Bm25ScoreBoard() {
  return (
    <Blackboard
      title="'연차 신청'에 대한 문서 3의 BM25 점수"
      caption="문서는 4건, 문서 길이(token 수)는 3, 3, 3, 6입니다. 노랑은 idf, 파랑은 tf, 분홍은 최종 점수입니다. 중간값은 반올림해 적었고 계산은 반올림 전 값으로 했습니다."
      parts={parts}
    />
  );
}
