import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 질문-청크 쌍을 두 모델로 점수 매겼을 때 관련 쌍(파랑)과 무관 쌍(회색)의 점수 분포를 겹쳐 그린 정적 그림.
// 위 패널은 점수가 넓게 퍼지는 모델 A, 아래 패널은 0.7~1.0에 몰리는 모델 B. 둘 다 0.8 임계값 선(주황)을 긋는다.
// 분포는 설명용 정규분포: A 무관 평균 0.45 표준편차 0.1, A 관련 0.82/0.055, B 무관 0.79/0.035, B 관련 0.88/0.03.
// 0.8 이상 비율(정규분포 꼬리): A 무관 약 0%, A 관련 64%, B 무관 39%, B 관련 99.6%.
// 좌표: viewBox 460 x 400. 패널마다 높이 170, x축은 점수 0~1을 x 40~440에 놓는다.

const W = 460;
const H = 400;
const X0 = 40;
const X1 = 440;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-400)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const sx = (v) => X0 + v * (X1 - X0);
const pdf = (x, m, sd) => Math.exp(-0.5 * ((x - m) / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI));

const PANELS = [
  {
    key: 'A',
    title: '모델 A: 점수가 넓게 퍼짐',
    top: 10,
    neg: {m: 0.45, sd: 0.1},
    pos: {m: 0.82, sd: 0.055},
    negPass: '약 0%',
    posPass: '64%',
    negTip: '모델 A의 관련 없는 쌍입니다. 0.2~0.7에 퍼져 있어 0.8 선을 넘는 쌍이 거의 없습니다(설명용 분포).',
    posTip: '모델 A의 관련 있는 쌍입니다. 0.65~0.98에 퍼져 있고 0.8 이상은 64%입니다. 나머지 36%는 0.8 규칙에 잘립니다.',
  },
  {
    key: 'B',
    title: '모델 B: 점수가 0.7~1.0에 몰림',
    top: 205,
    neg: {m: 0.79, sd: 0.035},
    pos: {m: 0.88, sd: 0.03},
    negPass: '39%',
    posPass: '거의 100%',
    negTip: '모델 B의 관련 없는 쌍입니다. 0.69~0.9에 몰려 있어 39%가 0.8 선을 넘습니다. 이 청크들이 LLM에 근거로 넘어갑니다.',
    posTip: '모델 B의 관련 있는 쌍입니다. 0.8~0.97에 몰려 있어 거의 모두 0.8을 넘습니다. 순위는 여전히 관련 쌍이 위입니다.',
  },
];

const PLOT_TOP = 30; // 패널 안에서 곡선 영역 시작
const BASE_OFF = 140; // 패널 안에서 x축 y
const PEAK = 100; // 가장 높은 봉우리의 픽셀 높이

function curvePath(dist, baseY, scale) {
  const pts = [];
  for (let i = 0; i <= 200; i += 1) {
    const v = i / 200;
    pts.push(`${sx(v).toFixed(1)},${(baseY - pdf(v, dist.m, dist.sd) * scale).toFixed(1)}`);
  }
  return `M${sx(0)},${baseY} L${pts.join(' L')} L${sx(1)},${baseY} Z`;
}

function passPath(dist, baseY, scale, from) {
  const pts = [];
  for (let i = 0; i <= 100; i += 1) {
    const v = from + ((1 - from) * i) / 100;
    pts.push(`${sx(v).toFixed(1)},${(baseY - pdf(v, dist.m, dist.sd) * scale).toFixed(1)}`);
  }
  return `M${sx(from)},${baseY} L${pts.join(' L')} L${sx(1)},${baseY} Z`;
}

export default function SimilarityScoresDistribution() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="같은 질문-청크 쌍을 두 모델로 점수 매긴 분포와 0.8 임계값"
      caption="파랑은 관련 있는 쌍, 회색은 관련 없는 쌍의 코사인 점수 분포이고 주황 세로선이 0.8 임계값입니다. 진한 회색 부분이 0.8을 넘어 LLM에 넘어가는 무관 쌍입니다. 분포는 설명용으로 만든 값입니다. 모델 B의 모양은 multilingual-e5-large 모델 카드가 밝힌 0.7~1.0 분포를 본떴습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 패널 모델 A는 무관 쌍이 0.2에서 0.7, 관련 쌍이 0.65에서 0.98에 퍼져 0.8 선을 넘는 무관 쌍이 거의 없다. 아래 패널 모델 B는 두 분포가 모두 0.7에서 1.0 사이에 몰려 무관 쌍의 39퍼센트가 0.8 선을 넘는다."
        >
          {PANELS.map((p) => {
            const baseY = p.top + BASE_OFF;
            const maxPdf = Math.max(pdf(p.neg.m, p.neg.m, p.neg.sd), pdf(p.pos.m, p.pos.m, p.pos.sd));
            const scale = PEAK / maxPdf;
            const negLabelY = baseY - pdf(p.neg.m, p.neg.m, p.neg.sd) * scale - 6;
            const posLabelY = baseY - pdf(p.pos.m, p.pos.m, p.pos.sd) * scale - 6;
            return (
              <g key={p.key}>
                <text x={X0} y={p.top + 14} className={s.t} style={{fontWeight: 700}}>
                  {p.title}
                </text>
                {/* 곡선 */}
                <g {...tipProps(p.negTip)}>
                  <path d={curvePath(p.neg, baseY, scale)} fill={tint(MUTED, 22)} stroke={MUTED} strokeWidth={1.5} />
                </g>
                <g {...tipProps(p.posTip)}>
                  <path d={curvePath(p.pos, baseY, scale)} fill={tint('var(--va)', 28)} fillOpacity={0.85} stroke="var(--va)" strokeWidth={1.5} />
                </g>
                {/* 0.8을 넘은 무관 쌍 */}
                <g {...tipProps(`0.8 이상인 관련 없는 쌍입니다. 모델 ${p.key}에서는 무관 쌍의 ${p.negPass}가 여기에 들어 임계값을 통과합니다.`)}>
                  <path d={passPath(p.neg, baseY, scale, 0.8)} fill={tint(MUTED, 70)} stroke="none" />
                </g>
                {/* 축 */}
                <line x1={X0} y1={baseY} x2={X1} y2={baseY} stroke={LINE} strokeWidth={1} />
                {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
                  <g key={v}>
                    <line x1={sx(v)} y1={baseY} x2={sx(v)} y2={baseY + 4} stroke={LINE} />
                    <text x={sx(v)} y={baseY + 16} textAnchor="middle" className={s.ts}>
                      {v.toFixed(1)}
                    </text>
                  </g>
                ))}
                {/* 라벨 */}
                <text x={sx(p.neg.m) - (p.key === 'B' ? 26 : 0)} y={Math.max(negLabelY, p.top + PLOT_TOP)} textAnchor="middle" className={s.ts} style={{fill: MUTED, fontWeight: 600}}>
                  무관 쌍
                </text>
                <text x={sx(p.pos.m) + (p.key === 'B' ? 14 : 0)} y={Math.max(posLabelY, p.top + PLOT_TOP)} textAnchor="middle" className={s.ts} style={{fill: 'var(--va)', fontWeight: 600}}>
                  관련 쌍
                </text>
                {/* 임계값 선 */}
                <g {...tipProps(`임계값 0.8: 이 선 오른쪽 청크만 LLM에 넘깁니다. 모델 ${p.key}에서 관련 쌍은 ${p.posPass}, 무관 쌍은 ${p.negPass}가 통과합니다.`)}>
                  <line x1={sx(0.8)} y1={p.top + 22} x2={sx(0.8)} y2={baseY} stroke="var(--vb)" strokeWidth={2} strokeDasharray="5 3" />
                  <line x1={sx(0.8)} y1={p.top + 22} x2={sx(0.8)} y2={baseY} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
                </g>
                {/* 통과 비율 */}
                <g {...tipProps(`0.8 이상 비율은 설명용 분포의 꼬리 넓이로 계산했습니다. 모델 ${p.key}: 관련 쌍 ${p.posPass}, 무관 쌍 ${p.negPass}.`)}>
                  <rect x={X0} y={p.top + 20} width={190} height={34} fill="none" pointerEvents="all" />
                  <text x={X0} y={p.top + 34} className={s.ts}>
                    0.8 이상 통과: 관련 {p.posPass}
                  </text>
                  <text x={X0} y={p.top + 50} className={s.ts}>
                    무관 {p.negPass}
                  </text>
                  <TipMark x={X0} y={p.top + 34} anchor="start" text={`0.8 이상 통과: 관련 ${p.posPass}`} size={11.5} />
                </g>
              </g>
            );
          })}
          <text x={(X0 + X1) / 2} y={H - 4} textAnchor="middle" className={s.ts}>
            코사인 점수
          </text>
          <line x1={16} y1={PANELS[1].top - 12} x2={W - 16} y2={PANELS[1].top - 12} stroke={LINE} strokeDasharray="4 4" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
