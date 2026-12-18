import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 후보 모델 네 개의 순위가 공개 벤치마크와 사내 golden set에서 어떻게 바뀌는지 보여 주는 정적 기울기 그림.
// 왼쪽: 공개 검색 벤치마크 평균 nDCG@10 (C 0.62, D 0.61, A 0.60, B 0.58).
// 오른쪽: 사내 질문 200개 recall@5 (A 0.78, C 0.76, B 0.74, D 0.69).
// 모델 이름은 가렸고 숫자는 모두 설명용 값이다. 본문 비교 표(A~D)와 같은 값을 쓴다.
// 좌표: viewBox 520 x 300. 왼쪽 열 x 150, 오른쪽 열 x 370. 순위 1~4 → y 80, 130, 180, 230.

const W = 520;
const H = 300;
const LX = 150;
const RX = 370;
const ry = (rank) => 80 + (rank - 1) * 50;

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const MODELS = [
  {name: 'A', color: 'var(--va)', left: {rank: 3, v: 0.6}, right: {rank: 1, v: 0.78}, tip: '모델 A: 공개 벤치마크에서는 3위였지만 사내 질문에서는 1위입니다. 사내 규정 문체와 비슷한 데이터를 많이 학습한 모델일 수 있습니다.'},
  {name: 'B', color: 'var(--vc)', left: {rank: 4, v: 0.58}, right: {rank: 3, v: 0.74}, tip: '모델 B: 공개 벤치마크 4위, 사내 질문 3위입니다.'},
  {name: 'C', color: 'var(--vok)', left: {rank: 1, v: 0.62}, right: {rank: 2, v: 0.76}, tip: '모델 C: 공개 벤치마크 1위, 사내 질문 2위입니다. A와의 차이 0.02는 질문 200개 중 4개입니다. 이 차이가 우연인지는 뒤의 부트스트랩 절에서 봅니다.'},
  {name: 'D', color: 'var(--vb)', left: {rank: 2, v: 0.61}, right: {rank: 4, v: 0.69}, tip: '모델 D: 공개 벤치마크 2위였지만 사내 질문에서는 꼴찌입니다. 공개 데이터는 위키·뉴스 문체이고 사내 질문에는 약어와 코드가 많습니다.'},
];

export default function MeasuringQualityLeaderboardGap() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="공개 벤치마크 순위와 내 질문에서의 순위"
      caption="왼쪽은 공개 검색 벤치마크의 평균 nDCG@10, 오른쪽은 사내 문서로 만든 질문 200개의 recall@5입니다. 선이 엇갈리는 만큼 순위가 바뀝니다. 왼쪽의 점수 차는 0.01~0.02로 작아서 순서가 쉽게 뒤집힙니다. 모델 이름은 가렸고 숫자는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="두 열 순위 비교. 공개 벤치마크에서는 C, D, A, B 순서이고 사내 질문 200개에서는 A, C, B, D 순서다. A는 3위에서 1위로, D는 2위에서 4위로 바뀐다."
        >
          <g {...tipProps('공개 검색 벤치마크 여러 개의 nDCG@10 평균입니다. 위키백과, 번역된 질문, 뉴스 같은 공개 데이터라 내 문서와 문체와 용어가 다릅니다.')}>
            <rect x={LX - 90} y={14} width={180} height={44} fill="transparent" pointerEvents="all" />
            <text x={LX} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              공개 벤치마크
            </text>
            <TipMark x={LX} y={32} text="공개 벤치마크" bold />
            <text x={LX} y={50} textAnchor="middle" className={s.ts}>
              검색 평균 nDCG@10
            </text>
          </g>
          <g {...tipProps('사내 질의 로그에서 뽑은 질문 200개에 사람이 정답 위치를 표시한 golden set입니다. 상위 5개 안에 정답이 든 질문의 비율을 쟀습니다.')}>
            <rect x={RX - 90} y={14} width={180} height={44} fill="transparent" pointerEvents="all" />
            <text x={RX} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              사내 golden set
            </text>
            <TipMark x={RX} y={32} text="사내 golden set" bold />
            <text x={RX} y={50} textAnchor="middle" className={s.ts}>
              질문 200개 recall@5
            </text>
          </g>

          {[1, 2, 3, 4].map((r) => (
            <text key={r} x={24} y={ry(r) + 4} className={s.ts}>
              {r}위
            </text>
          ))}

          {MODELS.map((m) => (
            <g key={m.name} {...tipProps(m.tip)}>
              <line x1={LX + 46} y1={ry(m.left.rank)} x2={RX - 46} y2={ry(m.right.rank)} stroke={m.color} strokeWidth={2.2} />
              <line x1={LX + 46} y1={ry(m.left.rank)} x2={RX - 46} y2={ry(m.right.rank)} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
              <rect x={LX - 44} y={ry(m.left.rank) - 14} width={88} height={28} rx={14} fill={tint(m.color, 18)} stroke={m.color} strokeWidth={1.3} />
              <text x={LX} y={ry(m.left.rank) + 4} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {m.name} {m.left.v.toFixed(2)}
              </text>
              <rect x={RX - 44} y={ry(m.right.rank) - 14} width={88} height={28} rx={14} fill={tint(m.color, 18)} stroke={m.color} strokeWidth={1.3} />
              <text x={RX} y={ry(m.right.rank) + 4} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {m.name} {m.right.v.toFixed(2)}
              </text>
            </g>
          ))}

          <text x={LX} y={272} textAnchor="middle" className={s.ts}>
            1위와 4위 차이 0.04
          </text>
          <text x={RX} y={272} textAnchor="middle" className={s.ts}>
            1위와 4위 차이 0.09 (질문 18개)
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
