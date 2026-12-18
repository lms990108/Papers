import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// Elasticsearch cosine 필드의 _score = (1 + cos) / 2 변환을 두 눈금으로 나란히 보여 주는 정적 그림.
// 위 눈금은 코사인 -1~1, 아래 눈금은 _score 0~1. 변환이 선형이라 같은 x 위치끼리 세로선으로 이어진다.
// 주황은 min_score 0.8이 실제로 뜻하는 코사인 0.6, 파랑은 코사인 0.8 = _score 0.9.
// 보라 띠는 점수가 0.7~1.0에 몰리는 모델에서 코사인 0.7~1.0이 _score 0.85~1.0으로 더 좁아지는 구간.
// 좌표: viewBox 460 x 230. 눈금은 x 40~420.

const W = 460;
const H = 230;
const X0 = 40;
const X1 = 420;
const TOP_Y = 70;
const BOT_Y = 170;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-400)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const xCos = (c) => X0 + ((c + 1) / 2) * (X1 - X0);

const MARKS = [
  {cos: -1, color: MUTED, tip: '코사인 -1(정반대 방향)은 _score 0입니다. 학습된 임베딩에서 이렇게 낮은 점수는 거의 나오지 않습니다.'},
  {cos: 0, color: MUTED, tip: '코사인 0(직각)은 _score 0.5입니다. _score 0.5는 "관련 없음"이지 "반쯤 관련 있음"이 아닙니다.'},
  {cos: 0.6, color: 'var(--vb)', tip: '코사인 0.6은 _score 0.8입니다. 파이썬에서 코사인 0.8로 정한 기준을 min_score 0.8로 옮기면 실제로는 이 지점까지 통과합니다.'},
  {cos: 0.8, color: 'var(--va)', tip: '코사인 0.8은 _score 0.9입니다. 코사인 0.8 기준을 ES에서 그대로 쓰려면 min_score 0.9, 또는 knn.similarity 0.8로 겁니다.'},
  {cos: 1, color: MUTED, tip: '코사인 1(같은 방향)은 _score 1입니다.'},
];

export default function SimilarityScoresEsScale() {
  const {tipProps, tipLayer} = useSvgTip();
  const bandL = xCos(0.7);
  const bandR = xCos(1);
  return (
    <Viz
      title="cosine 필드에서 코사인과 ES _score의 대응"
      caption="위가 코사인, 아래가 Elasticsearch가 돌려주는 _score = (1 + cos) / 2입니다. 같은 세로선 위의 두 값이 같은 쌍의 점수입니다. 주황선처럼 _score 0.8은 코사인 0.6입니다. 보라 띠는 점수가 0.7~1.0에 몰리는 모델에서 그 구간이 _score로는 0.85~1.0으로 더 좁아지는 모습입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 눈금은 코사인 -1에서 1, 아래 눈금은 ES _score 0에서 1이다. 코사인 -1은 0, 0은 0.5, 0.6은 0.8, 0.8은 0.9, 1은 1에 세로선으로 이어진다."
        >
          <g {...tipProps('점수가 0.7~1.0에 몰리는 모델이라면 코사인 0.7~1.0이 _score로는 0.85~1.0이 됩니다. 원래 좁던 구간이 절반 폭으로 더 좁아져 소수 셋째 자리 차이로 임계값을 정하게 됩니다.')}>
            <rect x={bandL} y={TOP_Y - 26} width={bandR - bandL} height={BOT_Y - TOP_Y + 52} rx={6} fill={tint('var(--vc)', 14)} stroke="var(--vc)" strokeOpacity={0.5} />
            <text x={(bandL + bandR) / 2} y={TOP_Y - 32} textAnchor="middle" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 600}}>
              점수가 몰리는 구간
            </text>
          </g>

          <text x={X0 - 6} y={TOP_Y - 30} className={s.t} style={{fontWeight: 700}}>
            코사인
          </text>
          <line x1={X0} y1={TOP_Y} x2={X1} y2={TOP_Y} stroke={LINE} strokeWidth={1.5} />
          <text x={X0 - 6} y={BOT_Y + 44} className={s.t} style={{fontWeight: 700}}>
            _score = (1 + cos) / 2
          </text>
          <line x1={X0} y1={BOT_Y} x2={X1} y2={BOT_Y} stroke={LINE} strokeWidth={1.5} />

          <g {...tipProps('min_score 0.8은 _score 기준이라 코사인 0.6 이상을 모두 통과시킵니다. 이 범위에는 관련 없는 쌍도 많이 들어옵니다.')}>
            <rect x={xCos(0.6)} y={(TOP_Y + BOT_Y) / 2 - 11} width={xCos(1) - xCos(0.6)} height={22} fill={tint('var(--vb)', 18)} stroke="var(--vb)" strokeOpacity={0.6} rx={4} />
            <text x={xCos(0.6) - 6} y={(TOP_Y + BOT_Y) / 2 + 4} textAnchor="end" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 600}}>
              min_score 0.8이 통과시키는 범위
            </text>
          </g>

          {MARKS.map((m) => {
            const x = xCos(m.cos);
            const sc = (1 + m.cos) / 2;
            const strong = m.color !== MUTED;
            return (
              <g key={m.cos} {...tipProps(m.tip)}>
                <line x1={x} y1={TOP_Y} x2={x} y2={BOT_Y} stroke={m.color} strokeWidth={strong ? 2 : 1} strokeDasharray={strong ? 'none' : '3 3'} />
                <line x1={x} y1={TOP_Y} x2={x} y2={BOT_Y} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
                <circle cx={x} cy={TOP_Y} r={4} fill={m.color} />
                <circle cx={x} cy={BOT_Y} r={4} fill={m.color} />
                <text x={x} y={TOP_Y - 10} textAnchor="middle" className={s.ts} style={{fill: m.color, fontWeight: strong ? 700 : 400}}>
                  {m.cos.toFixed(1)}
                </text>
                <text x={x} y={BOT_Y + 20} textAnchor="middle" className={s.ts} style={{fill: m.color, fontWeight: strong ? 700 : 400}}>
                  {sc.toFixed(2)}
                </text>
                {strong ? <TipMark x={x} y={BOT_Y + 20} text={sc.toFixed(2)} size={11.5} bold /> : null}
              </g>
            );
          })}

        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
