import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 순서대로 제안하는 drafter는 k를 늘릴수록 draft 시간이 그대로 늘어난다는 점을 시간 축으로 보여 주는 정적 그림 (drafter 문서의 한계 절).
// 시간 단위: 큰 모델 한 step = 1, draft 한 번 c = 0.1. 위 두 줄은 k = 5와 k = 10, 아래 줄은 drafter를 더 작게 만든 경우(설명용 c = 0.05).
// 색: draft는 보라(--vc), 큰 모델 검증은 파랑(--va).
// 좌표: viewBox 440 x 292. 시간 축 y 0~34, 줄 셋 y 72부터 간격 74.

const W = 440;
const H = 292;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 52; // 시간 0의 x
const U = 150; // 시간 1.0의 가로 길이
const AX_Y = 26;
const BAR_H = 24;
const ROW_Y0 = 72;
const ROW_STEP = 74;

const ROWS = [
  {id: 'k5', label: 'k = 5', k: 5, c: 0.1, note: '큰 모델이 도는 시간(1)의 절반이 draft에 듭니다'},
  {id: 'k10', label: 'k = 10', k: 10, c: 0.1, note: 'draft만 큰 모델 한 step만큼 걸립니다', hot: true},
  {id: 'small', label: '더 작은 drafter', k: 5, c: 0.05, note: 'draft는 짧아지지만 큰 모델과 예측이 어긋나 α가 떨어집니다', small: true},
];

const r2 = (x) => Math.round(x * 100) / 100;
const fmtT = (x) => (Number.isInteger(r2(x)) ? r2(x).toFixed(1) : String(r2(x)));

const TIP_AXIS = '시간 눈금입니다. 큰 모델이 한 번 도는 시간이 1이고, draft 모델 한 번은 0.1입니다.';
const tipLabel = (r) =>
  r.small
    ? 'drafter를 더 작게 만든 경우입니다. draft 한 번이 0.05로 줄었다고 둔 설명용 값이고, 제안 5개의 draft 시간은 0.25입니다.'
    : `제안을 ${r.k}개 받는 경우입니다. drafter가 token을 하나씩 순서대로 만들어서 draft를 ${r.k}번 돌립니다.`;
const tipDraft = (r) => `draft 모델이 token을 하나씩 이어서 제안하는 구간입니다. 한 번에 ${r.c}이고 ${r.k}번이면 ${r2(r.k * r.c)}입니다. 앞 token이 나와야 다음 token을 만들 수 있어서 동시에 돌리지 못합니다.`;
const tipVerify = '큰 모델이 제안 전체를 한 번에 검증하는 구간입니다. 제안이 몇 개든 가중치를 한 번만 읽으므로 1로 둡니다.';
const tipTotal = (r) => `이 줄에서 한 step이 걸리는 시간입니다. draft ${r2(r.k * r.c)} + 검증 1 = ${r2(r.k * r.c + 1)}입니다.`;

export default function SpeculativeDraftersSequentialLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  const maxT = 2;
  const ticks = [0, 0.5, 1, 1.5, 2];

  return (
    <Viz
      title="token을 하나씩 제안하는 drafter의 한계"
      caption="큰 모델 한 step을 1로 두고 draft 한 번을 0.1로 놓았습니다. 제안 개수 k가 5에서 10으로 늘면 보라 구간이 두 배가 되어 draft만 큰 모델 한 step만큼 걸립니다. drafter를 더 작게 하면 보라 구간은 줄지만 α가 떨어집니다(작게 한 줄의 0.05는 설명용 값)."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="큰 모델 한 step을 1로 둔 시간 축에서 draft 시간을 비교한 그림. k가 5면 draft 5번이 0.5이고 큰 모델 검증 1을 더해 한 step이 1.5다. k가 10이면 draft 10번이 1.0이라 큰 모델 검증과 같은 길이이고 한 step이 2.0이다. drafter를 더 작게 만들면 draft 시간은 0.25로 줄지만 큰 모델과 예측이 어긋나 acceptance가 떨어진다."
        >
          <g {...tipProps(TIP_AXIS)}>
            <text x={X0} y={12} className={s.ts}>
              시간 (큰 모델 한 step = 1)
            </text>
            <TipMark x={X0} y={12} text="시간 (큰 모델 한 step = 1)" size={11.5} anchor="start" />
            <line x1={X0} y1={AX_Y} x2={X0 + maxT * U} y2={AX_Y} stroke="var(--ifm-color-emphasis-500)" />
            <line x1={X0} y1={AX_Y - 4} x2={X0 + maxT * U} y2={AX_Y + 4} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            {ticks.map((v) => (
              <g key={`tk-${v}`}>
                <line x1={X0 + v * U} y1={AX_Y} x2={X0 + v * U} y2={AX_Y + 5} stroke="var(--ifm-color-emphasis-500)" />
                <text x={X0 + v * U} y={AX_Y + 17} textAnchor="middle" className={s.ts}>
                  {v}
                </text>
              </g>
            ))}
          </g>

          {ROWS.map((r, i) => {
            const y = ROW_Y0 + i * ROW_STEP;
            const dW = r.k * r.c * U;
            const cw = r.c * U;
            const total = r.k * r.c + 1;
            const stroke = r.small ? MUTED : CC;
            return (
              <g key={r.id}>
                <g {...tipProps(tipLabel(r))}>
                  <text x={8} y={y + 16} className={s.ts} style={{fontWeight: 700}}>
                    {r.small ? '더 작은' : r.label}
                  </text>
                  <TipMark x={8} y={y + 16} text={r.small ? '더 작은' : r.label} size={11.5} bold anchor="start" />
                  {r.small ? (
                    <>
                      <text x={8} y={y + 30} className={s.ts} style={{fontWeight: 700}}>
                        drafter
                      </text>
                      <TipMark x={8} y={y + 30} text="drafter" size={11.5} bold anchor="start" />
                    </>
                  ) : null}
                </g>

                {/* draft: 칸 하나가 draft 한 번 */}
                <g {...tipProps(tipDraft(r))}>
                  {Array.from({length: r.k}, (_, j) => (
                    <rect
                      key={`d-${j}`}
                      x={X0 + j * cw + 0.5}
                      y={y}
                      width={cw - 1}
                      height={BAR_H}
                      rx={2}
                      fill={tint(CC, r.hot ? 45 : 32)}
                      stroke={stroke}
                      strokeWidth={1.2}
                    />
                  ))}
                </g>
                <g {...tipProps(tipVerify)}>
                  <rect x={X0 + dW + 1} y={y} width={U - 2} height={BAR_H} rx={3} fill={tint(CA, 24)} stroke={CA} strokeWidth={1.5} />
                  <text x={X0 + dW + U / 2} y={y + 16} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                    큰 모델 검증 1
                  </text>
                  <TipMark x={X0 + dW + U / 2} y={y + 16} text="큰 모델 검증 1" size={11.5} bold />
                </g>

                {/* draft 구간 이름표 */}
                <text x={X0} y={y - 6} className={s.ts} style={{fill: stroke, fontWeight: 700}}>
                  {`draft ${r.k}번 = ${r2(r.k * r.c)}`}
                </text>
                {/* 한 step 전체 */}
                <g {...tipProps(tipTotal(r))}>
                  <line x1={X0} y1={y + BAR_H + 6} x2={X0 + total * U} y2={y + BAR_H + 6} stroke={MUTED} strokeWidth={1.5} />
                  <line x1={X0} y1={y + BAR_H + 2} x2={X0} y2={y + BAR_H + 10} stroke={MUTED} strokeWidth={1.5} />
                  <line x1={X0 + total * U} y1={y + BAR_H + 2} x2={X0 + total * U} y2={y + BAR_H + 10} stroke={MUTED} strokeWidth={1.5} />
                  <line x1={X0} y1={y + BAR_H + 6} x2={X0 + total * U} y2={y + BAR_H + 6} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
                  <text x={X0 + total * U + 6} y={y + BAR_H + 10} className={s.ts} style={{fontWeight: 700, fill: r.hot ? CBAD : undefined}}>
                    {`한 step ${fmtT(total)}`}
                  </text>
                </g>
                <text x={X0} y={y + BAR_H + 24} className={s.ts} style={{fill: r.hot ? CBAD : undefined}}>
                  {r.note}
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
