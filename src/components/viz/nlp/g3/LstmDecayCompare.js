import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 첫 자리에 들어간 정보의 영향이 자리마다 얼마나 남는지를 세 경우로 비교하는 정적 그림.
// 줄 1: 순환 신경망(자리마다 x0.5), 줄 2: 장단기 메모리 통로(f = 1), 줄 3: 장단기 메모리 통로(f = 0.9).
// 영향은 처음을 1로 두고 자리마다 같은 값을 곱한 결과(설명용). 좌표: viewBox 460 x 316.

const W = 460;
const H = 316;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';

const STEPS = 5; // 처음 + 5자리
const COL0 = 148;
const COL_STEP = 56;
const COL_CX = Array.from({length: STEPS + 1}, (_, k) => COL0 + k * COL_STEP); // 148 ... 428
const BAR_W = 32;
const BAR_MAX = 40;

const ROWS = [
  {
    id: 'rnn',
    name: '순환 신경망',
    sub: '자리마다 ×0.5',
    mult: 0.5,
    color: 'var(--vb)',
    tip: '순환 신경망은 매 자리에서 상태 전체에 가중치를 곱해 새로 씁니다. 가중치 곱이 0.5라면 한 자리마다 영향이 절반이 되어, 5자리 뒤에는 0.5⁵ = 0.03125배입니다.',
  },
  {
    id: 'f1',
    name: '장단기 메모리',
    sub: '통로, f = 1',
    mult: 1,
    color: 'var(--vok)',
    tip: '장단기 메모리의 통로에서는 이전 값에 문 값 f만 곱합니다. f가 1이면 과거가 그대로 지나가서 몇 자리가 지나도 영향이 그대로입니다.',
  },
  {
    id: 'f09',
    name: '장단기 메모리',
    sub: '통로, f = 0.9',
    mult: 0.9,
    color: 'var(--vok)',
    tip: 'f = 0.9이면 한 자리마다 0.9배라서 5자리 뒤에도 약 0.59가 남습니다. 문 값은 학습으로 정해지므로, 오래 둘 정보의 f는 1에 가깝게 배웁니다.',
  },
];

const ROW_TOP0 = 62;
const ROW_H = 78;
const BASE_DY = 62; // 줄 위에서 막대 바닥까지

const T_HEAD_Y = 20;
const COLHEAD_Y = 48;
const NOTE_Y = 304;

const val = (mult, k) => mult ** k;
const show = (v) => String(+v.toFixed(5));
const TIP_HEAD = '정보가 처음 들어간 자리의 영향이 한 자리씩 지나며 얼마나 남는지를 세 경우로 비교합니다. 문서 앞에 나온 고객 이름을 열 단어 뒤에서 다시 써야 하는 경우가 이렇습니다.';
const tipCol = (k) => (k === 0 ? '정보(예: 고객 이름)가 들어간 자리입니다. 이때의 영향을 1로 둡니다.' : `정보가 들어간 뒤 ${k}자리가 지난 시점입니다.`);
const tipBar = (row, k) => {
  const v = show(val(row.mult, k));
  if (k === 0) return `처음 영향 ${v}입니다.`;
  if (row.mult === 1) return `${k}자리 뒤: 1에 f = 1을 ${k}번 곱해도 ${v}입니다. 과거가 줄지 않고 지나갑니다.`;
  return `${k}자리 뒤: 처음 영향 1에 ${row.mult}를 ${k}번 곱해 ${v}입니다.`;
};
const TIP_NOTE = '영향은 처음을 1로 두고 자리마다 같은 값을 곱한 결과입니다. 학습 때 거슬러 오는 오차 신호도 같은 비율로 줄어듭니다.';

export default function LstmDecayCompare() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="먼 자리의 정보가 얼마나 남는가"
      caption="처음 자리에 들어간 정보의 영향을 1로 두고, 자리를 지날 때마다 같은 값을 곱한 결과입니다. 순환 신경망은 자리마다 가중치가 곱해져 빠르게 줄고, 장단기 메모리의 통로는 문 값 f만 곱해서 f가 1에 가까우면 거의 줄지 않습니다. 숫자는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="처음 자리에 들어간 정보의 영향이 자리마다 어떻게 변하는지 보여 주는 막대 그림이다. 순환 신경망은 자리마다 0.5를 곱해 1, 0.5, 0.25, 0.125, 0.0625, 0.03125로 줄어든다. 장단기 메모리 통로에서 문 값 f가 1이면 다섯 자리가 지나도 1로 그대로이고, f가 0.9이면 1, 0.9, 0.81, 0.729, 0.656, 0.59로 천천히 줄어든다."
        >
          <g {...tipProps(TIP_HEAD)}>
            <text x={CX} y={T_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              정보가 들어간 뒤 몇 자리가 지났는가
            </text>
            <TipMark x={CX} y={T_HEAD_Y} text="정보가 들어간 뒤 몇 자리가 지났는가" bold />
          </g>

          {COL_CX.map((x, k) => {
            const label = k === 0 ? '처음' : `${k}자리 뒤`;
            return (
              <g key={`ch-${k}`} {...tipProps(tipCol(k))}>
                <text x={x} y={COLHEAD_Y} textAnchor="middle" className={s.ts}>
                  {label}
                </text>
                <TipMark x={x} y={COLHEAD_Y} text={label} size={11.5} />
              </g>
            );
          })}

          {ROWS.map((row, r) => {
            const top = ROW_TOP0 + r * ROW_H;
            const base = top + BASE_DY;
            return (
              <g key={row.id}>
                {r > 0 ? <line x1={10} y1={top - 6} x2={W - 10} y2={top - 6} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" /> : null}
                <g {...tipProps(row.tip)}>
                  <rect x={8} y={top + 16} width={118} height={40} fill="none" pointerEvents="all" />
                  <text x={12} y={top + 32} className={s.t} style={{fontWeight: 700}}>
                    {row.name}
                  </text>
                  <TipMark x={12} y={top + 32} text={row.name} bold anchor="start" />
                  <text x={12} y={top + 48} className={s.ts}>
                    {row.sub}
                  </text>
                </g>
                <line x1={COL_CX[0] - 22} y1={base} x2={COL_CX[STEPS] + 22} y2={base} stroke="var(--vgrid)" />
                {COL_CX.map((x, k) => {
                  const v = val(row.mult, k);
                  const h = Math.max(1.5, v * BAR_MAX);
                  return (
                    <g key={`${row.id}-${k}`} {...tipProps(tipBar(row, k))}>
                      <rect x={x - COL_STEP / 2 + 2} y={top} width={COL_STEP - 4} height={BASE_DY} fill="none" pointerEvents="all" />
                      <rect x={x - BAR_W / 2} y={base - h} width={BAR_W} height={h} fill={row.color} opacity={0.85} />
                      <text x={x} y={base - h - 5} textAnchor="middle" className={s.ts} style={{fontVariantNumeric: 'tabular-nums'}}>
                        {show(v)}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          <g {...tipProps(TIP_NOTE)}>
            <text x={CX} y={NOTE_Y} textAnchor="middle" className={s.ts}>
              영향 = 처음 1에 자리마다 같은 값을 곱한 결과
            </text>
            <TipMark x={CX} y={NOTE_Y} text="영향 = 처음 1에 자리마다 같은 값을 곱한 결과" size={11.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
