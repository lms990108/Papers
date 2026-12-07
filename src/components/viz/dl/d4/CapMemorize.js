import React, {useMemo} from 'react';
import {Viz, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {TRAIN_X, TRAIN_Y, TEST_X, TEST_Y, fit, poly, mse} from './capData';

// capacity.md '한계': 점 8개에 직선(1차)과 7차 곡선을 맞추면 직선은 학습 점조차 못 맞추고,
// 7차 곡선은 학습 점을 모두 지나지만(학습 오차 0) 점 사이에서 출렁여 시험 점에서 크게 틀린다는 점을 나란히 보여 주는 정적 그림.
// 데이터는 FitDegree와 같은 capData를 쓴다. 색: 학습 점 파랑(--va), 시험 점 주황(--vb), 맞춘 곡선 보라(--vc), 참값은 회색 점선, 크게 벗어나는 자리는 빨강.
// 좌표: viewBox 460 x 304. 왼쪽 그래프 x 18~214, 오른쪽 그래프 x 246~442, y 54~214. 설명 글은 그래프 아래.

const W = 460;
const H = 304;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const BAD = 'var(--vbad)';

const YMIN = -1.7;
const YMAX = 1.7;
const PW = 196;
const PY = 54;
const PHT = 160;
const PANELS = [
  {deg: 1, x0: 18, title: '직선 (1차)', verdict: '너무 단순해서 학습 점도 못 맞춤'},
  {deg: 7, x0: 246, title: '7차 곡선', verdict: '학습 점은 모두 맞췄지만 외운 것'},
];

const sx = (x0, x) => x0 + ((x + 1) / 2) * PW;
const sy = (y) => PY + ((YMAX - Math.max(YMIN, Math.min(YMAX, y))) / (YMAX - YMIN)) * PHT;
const truth = (x) => Math.sin(Math.PI * x);

const curvePts = (x0, f) => {
  const pts = [];
  for (let i = 0; i <= 80; i += 1) {
    const x = -1 + (2 * i) / 80;
    pts.push(`${sx(x0, x).toFixed(1)},${sy(f(x)).toFixed(1)}`);
  }
  return pts.join(' ');
};

const TIP_TRAIN = '모델이 학습에 쓴 점 8개입니다. 참값(점선)에 잡음이 섞여 있어서 점이 곡선에서 조금씩 벗어나 있습니다.';
const TIP_TEST = '학습에 쓰지 않은 점 200개입니다. 처음 보는 입력에서 얼마나 맞히는지 재는 데 씁니다.';
const TIP_TRUTH = '잡음이 없을 때의 참값 sin(πx)입니다. 모델은 이 곡선을 모르고 점 8개만 봅니다.';
const TIP_FIT = (deg) => `점 8개에 ${deg}차 다항식을 맞춘 곡선입니다. 차수가 곡선이 얼마나 휠 수 있는지를 정하고, 이 수가 곧 용량입니다.`;

export default function CapMemorize() {
  const {tipProps, tipLayer} = useSvgTip();

  const data = useMemo(
    () =>
      PANELS.map((pn) => {
        const w = fit(TRAIN_X, TRAIN_Y, pn.deg, 0);
        let gx = 0;
        let gv = 0;
        for (let i = 0; i <= 400; i += 1) {
          const x = -1 + i / 200;
          const d = Math.abs(poly(w, x) - truth(x));
          if (d > gv) {
            gv = d;
            gx = x;
          }
        }
        return {w, tr: mse(w, TRAIN_X, TRAIN_Y), te: mse(w, TEST_X, TEST_Y), gx, gv};
      }),
    []
  );

  // 범례: 한 줄 네 항목
  const LEG_Y = 16;
  const legend = [
    {x: 6, kind: 'dot', color: CA, text: '학습 점 8개', tip: TIP_TRAIN},
    {x: 112, kind: 'dot', color: CB, text: '시험 점 200개', tip: TIP_TEST},
    {x: 232, kind: 'dash', color: MUTED, text: '참값', tip: TIP_TRUTH},
    {x: 296, kind: 'line', color: CC, text: '맞춘 곡선', tip: '모델이 학습 점 8개에 맞춘 곡선입니다. 왼쪽은 1차, 오른쪽은 7차입니다.'},
  ];

  return (
    <Viz
      title="점 8개를 직선과 7차 곡선으로 맞춰 보기"
      caption="점은 sin(πx)에 잡음을 얹어 만든 설명용 합성 데이터이고, 아래 두 줄의 오차는 평균 제곱 오차입니다. 7차 곡선의 빨간 선은 곡선이 참값에서 가장 멀어지는 자리입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="같은 학습 점 8개에 직선과 7차 곡선을 맞춘 두 그래프. 직선은 학습 오차 0.324, 시험 오차 0.339로 둘 다 높다. 7차 곡선은 학습 점을 모두 지나 학습 오차가 0이지만 점과 점 사이에서 출렁여 시험 오차가 0.095로 학습 오차보다 크다."
        >
          {/* 범례 */}
          {legend.map((lg) => (
            <g key={lg.text} {...tipProps(lg.tip)}>
              <rect x={lg.x - 2} y={LEG_Y - 10} width={lg.kind === 'dot' ? 104 : 62} height={18} fill="none" pointerEvents="all" />
              {lg.kind === 'dot' ? (
                <circle cx={lg.x + 6} cy={LEG_Y - 1} r={lg.color === CA ? 4.5 : 3.2} fill={lg.color} fillOpacity={lg.color === CA ? 1 : 0.7} />
              ) : (
                <line x1={lg.x} y1={LEG_Y - 1} x2={lg.x + 18} y2={LEG_Y - 1} stroke={lg.color} strokeWidth={lg.kind === 'line' ? 2.5 : 1.5} strokeDasharray={lg.kind === 'dash' ? '4 3' : undefined} />
              )}
              <text x={lg.x + (lg.kind === 'dot' ? 16 : 24)} y={LEG_Y + 3} className={s.ts}>
                {lg.text}
              </text>
              <TipMark x={lg.x + (lg.kind === 'dot' ? 16 : 24)} y={LEG_Y + 3} text={lg.text} size={11.5} anchor="start" dy={3} />
            </g>
          ))}

          {PANELS.map((pn, pi) => {
            const d = data[pi];
            const x0 = pn.x0;
            const cx = x0 + PW / 2;
            return (
              <g key={pn.deg}>
                {/* 제목 */}
                <g {...tipProps(pn.deg === 1 ? '차수 1은 곡선이 직선뿐이라는 뜻입니다. 계수가 2개라서 점 8개를 지나게 할 수 없습니다.' : '차수 7은 휘는 정도를 정하는 계수가 8개라서, 점 8개를 모두 정확히 지나는 곡선을 만들 수 있습니다.')}>
                  <text x={cx} y={42} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    {pn.title}
                  </text>
                  <TipMark x={cx} y={42} text={pn.title} bold dy={3} />
                </g>

                {/* 그래프 틀 */}
                <rect x={x0} y={PY} width={PW} height={PHT} fill="none" stroke={LINE} strokeWidth={1.2} />
                <line x1={x0} y1={sy(0)} x2={x0 + PW} y2={sy(0)} stroke="var(--vgrid)" />
                <line x1={sx(x0, 0)} y1={PY} x2={sx(x0, 0)} y2={PY + PHT} stroke="var(--vgrid)" />
                <text x={x0 + PW} y={PY + PHT + 14} textAnchor="end" className={s.ts}>
                  x (−1 ~ 1)
                </text>

                {/* 시험 점 */}
                <g {...tipProps(TIP_TEST)}>
                  {TEST_X.map((x, i) => (
                    <circle key={i} cx={sx(x0, x)} cy={sy(TEST_Y[i])} r={2} fill={CB} fillOpacity={0.4} />
                  ))}
                </g>

                {/* 참값 */}
                <polyline points={curvePts(x0, truth)} fill="none" stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 4" />
                <polyline points={curvePts(x0, truth)} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" {...tipProps(TIP_TRUTH)} />

                {/* 맞춘 곡선 */}
                <polyline points={curvePts(x0, (x) => poly(d.w, x))} fill="none" stroke={CC} strokeWidth={2.5} />
                <polyline points={curvePts(x0, (x) => poly(d.w, x))} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" {...tipProps(TIP_FIT(pn.deg))} />

                {/* 7차에서 참값과 가장 멀어지는 자리 */}
                {pn.deg === 7 ? (
                  <g {...tipProps(`곡선이 참값에서 가장 멀어지는 자리입니다(x = ${fmt(d.gx, 2)}, 차이 ${fmt(d.gv, 2)}). 학습 점 사이라서 학습 오차에는 잡히지 않고, 새 점이 여기에 오면 크게 틀립니다.`)}>
                    <line x1={sx(x0, d.gx)} y1={sy(truth(d.gx))} x2={sx(x0, d.gx)} y2={sy(poly(d.w, d.gx))} stroke={BAD} strokeWidth={2.5} />
                    <line x1={sx(x0, d.gx)} y1={sy(truth(d.gx))} x2={sx(x0, d.gx)} y2={sy(poly(d.w, d.gx))} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
                  </g>
                ) : null}

                {/* 학습 점 */}
                <g {...tipProps(TIP_TRAIN)}>
                  {TRAIN_X.map((x, i) => (
                    <circle key={i} cx={sx(x0, x)} cy={sy(TRAIN_Y[i])} r={4.5} fill={CA} stroke={SURF} strokeWidth={1.2} />
                  ))}
                </g>

                {/* 오차와 판정 */}
                <g {...tipProps('학습에 쓴 점 8개에서 잰 평균 제곱 오차입니다. 곡선이 학습 점에서 벗어난 정도를 제곱해 평균했습니다.')}>
                  <text x={x0} y={PY + PHT + 36} className={s.t}>
                    학습 오차
                  </text>
                  <TipMark x={x0} y={PY + PHT + 36} text="학습 오차" anchor="start" dy={3} />
                  <text x={x0 + PW} y={PY + PHT + 36} textAnchor="end" className={s.t} style={{fontWeight: 700, fill: CA, fontVariantNumeric: 'tabular-nums'}}>
                    {fmt(d.tr, 3)}
                  </text>
                </g>
                <g {...tipProps('학습에 쓰지 않은 점 200개에서 잰 평균 제곱 오차입니다. 새 입력에서 얼마나 틀리는지를 보여 줍니다.')}>
                  <text x={x0} y={PY + PHT + 56} className={s.t}>
                    시험 오차
                  </text>
                  <TipMark x={x0} y={PY + PHT + 56} text="시험 오차" anchor="start" dy={3} />
                  <text x={x0 + PW} y={PY + PHT + 56} textAnchor="end" className={s.t} style={{fontWeight: 700, fill: CB, fontVariantNumeric: 'tabular-nums'}}>
                    {fmt(d.te, 3)}
                  </text>
                </g>
                <text x={cx} y={PY + PHT + 82} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600}}>
                  {pn.verdict}
                </text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
