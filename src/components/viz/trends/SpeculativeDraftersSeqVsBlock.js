import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 순서대로 제안하는 drafter와 한 번에 k칸을 채우는 block drafter를 같은 시간 축에 놓는 정적 그림 (drafter 문서의 '순서대로 제안하기와 한 번에 채우기' 절).
// 시간 단위: 큰 모델 한 step = 1, draft forward 한 번 c = 0.1, k = 5. 순차 drafter는 forward 5번(0.5), block drafter는 1번(0.1).
// 칸마다 받아들여질 확률: 순차는 모두 0.8, block은 0.85, 0.75, 0.65, 0.55, 0.45(본문의 설명용 값).
// 결과 표의 값(tau, 한 step, token당 시간, 배율)은 본문 계산과 같다.
// 좌표: viewBox 440 x 412. 시간 축 y 0~34, 순차 줄 y 72, block 줄 y 142, 확률 칸 y 220~286, 결과 표 y 298~412.

const W = 440;
const H = 412;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CC = 'var(--vc)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const K = 5;
const C = 0.1;
const X0 = 62;
const U = 190;
const AX_Y = 26;
const BAR_H = 24;
const SEQ_Y = 72;
const BLK_Y = 142;

const SEQ_P = [0.8, 0.8, 0.8, 0.8, 0.8];
const BLK_P = [0.85, 0.75, 0.65, 0.55, 0.45];
const CHIP_X0 = 70;
const CHIP_W = 62;
const CHIP_STEP = 66;
const CHIP_H = 22;
const P_HEAD_Y = 228;
const P_SEQ_Y = 236;
const P_BLK_Y = 264;

const T_HEAD_Y = 312;
const T_COL_Y = 328;
const T_ROW_Y0 = 346;
const T_ROW_STEP = 18;
const COL_A_X = 262; // 순차 열의 가운데
const COL_B_X = 366; // block 열의 가운데

const TABLE = [
  {label: 'τ', a: '3.689', b: '3.232', tip: '수용 길이입니다. 검증 step 한 번에서 얻는 token 수의 평균이고, 받아들인 제안에 큰 모델이 뽑은 token 하나가 더해집니다.'},
  {label: '한 step', a: '1.5', b: '1.1', tip: 'draft 시간과 큰 모델 검증 1을 더한 시간입니다. 순차는 0.5 + 1, block은 0.1 + 1입니다.'},
  {label: 'token당 시간', a: '0.407', b: '0.340', tip: '한 step의 시간을 τ로 나눈 값입니다. 일반 디코드는 token당 1입니다. 순차는 1.5 ÷ 3.689, block은 1.1 ÷ 3.232입니다.'},
  {label: '일반 대비', a: '2.46배', b: '2.94배', tip: '일반 디코드의 token당 시간 1을 위 값으로 나눈 속도 향상입니다. τ는 순차가 높지만 draft 시간이 짧은 block이 더 빠릅니다.'},
];

const TIP_AXIS = '시간 눈금입니다. 큰 모델이 한 번 도는 시간이 1이고, draft forward 한 번은 0.1이라고 가정했습니다.';
const TIP_SEQ_LAB = '순차 drafter(autoregressive)입니다. 앞에서 만든 token을 다음 입력으로 써서 한 칸씩 이어서 제안합니다.';
const TIP_BLK_LAB = 'block drafter입니다. 가려 둔 칸(mask) k개를 forward 한 번으로 동시에 채웁니다.';
const tipSeqBox = (j) => (j === 1 ? '첫 제안(d1)을 만드는 draft forward입니다. 입력은 큰 모델이 방금 확정한 token입니다.' : `${j}번째 제안(d${j})을 만드는 draft forward입니다. 앞 칸 d${j - 1}의 결과가 입력이라 앞 칸이 끝나야 시작합니다.`);
const TIP_BLK_BOX = 'forward 한 번으로 5칸을 한꺼번에 채웁니다. 0.1이라는 값은 칸이 늘어도 forward 한 번이 c와 같다는 가정입니다. 실제로는 칸이 늘면 계산도 늘어서 더 클 수 있습니다.';
const TIP_VERIFY = '큰 모델이 제안 5개를 한 번에 검증하는 구간입니다. 두 방식 모두 1입니다.';
const TIP_DRAFT_SUM = (t, n) => `draft 시간 합계입니다. ${n}번 × 0.1 = ${t}입니다.`;
const TIP_P_SEQ = '순차 drafter에서 칸마다 받아들여질 확률(α)입니다. 앞 칸이 맞았다면 다음 칸도 0.8로 받아들여진다고 가정했습니다(설명용 값).';
const TIP_P_BLK = 'block drafter에서 칸마다 받아들여질 확률입니다. 뒤 칸은 앞 칸의 결과를 보지 못한 채 맞혀야 해서 점점 낮아진다고 가정했습니다(설명용 값). 앞 칸이 모두 맞았을 때의 값입니다.';
const tipChip = (kind, j, v) => `${kind}의 ${j}번째 칸이 받아들여질 확률 ${v}입니다. 앞 칸이 모두 받아들여졌을 때의 값입니다.`;

export default function SpeculativeDraftersSeqVsBlock() {
  const {tipProps, tipLayer} = useSvgTip();
  const cw = C * U;
  const seqTotal = (K * C + 1) * U;
  const blkTotal = (C + 1) * U;
  const ticks = [0, 0.5, 1, 1.5];

  const bracket = (x2, y) => (
    <>
      <line x1={X0} y1={y} x2={x2} y2={y} stroke={MUTED} strokeWidth={1.5} />
      <line x1={X0} y1={y - 4} x2={X0} y2={y + 4} stroke={MUTED} strokeWidth={1.5} />
      <line x1={x2} y1={y - 4} x2={x2} y2={y + 4} stroke={MUTED} strokeWidth={1.5} />
    </>
  );

  return (
    <Viz
      title="순서대로 제안하는 drafter와 한 번에 채우는 drafter"
      caption="같은 시간 축에서 큰 모델 한 step이 1이고 draft forward 한 번이 0.1입니다. 순차 drafter는 forward를 5번 돌려 draft가 0.5이고, block drafter는 1번이라 0.1입니다. 대신 block의 뒤 칸은 앞 칸의 결과를 보지 못해 받아들여질 확률이 낮습니다(확률은 설명용 값)."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="큰 모델 한 step을 1로 둔 시간 축에서 두 drafter를 비교한 그림. 순차 drafter는 forward 5번이 0.5이고 큰 모델 검증 1을 더해 한 step이 1.5다. block drafter는 forward 한 번이 0.1이라 한 step이 1.1이다. 칸마다 받아들여질 확률은 순차가 0.8로 모두 같고 block은 0.85, 0.75, 0.65, 0.55, 0.45로 뒤로 갈수록 낮다. 결과로 수용 길이 τ는 순차 3.689, block 3.232이고 token당 시간은 0.407과 0.340, 일반 디코드 대비 2.46배와 2.94배다."
        >
          <g {...tipProps(TIP_AXIS)}>
            <text x={X0} y={12} className={s.ts}>
              시간 (큰 모델 한 step = 1)
            </text>
            <TipMark x={X0} y={12} text="시간 (큰 모델 한 step = 1)" size={11.5} anchor="start" />
            <line x1={X0} y1={AX_Y} x2={X0 + 1.5 * U} y2={AX_Y} stroke="var(--ifm-color-emphasis-500)" />
            <line x1={X0} y1={AX_Y} x2={X0 + 1.5 * U} y2={AX_Y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            {ticks.map((v) => (
              <g key={`tk-${v}`}>
                <line x1={X0 + v * U} y1={AX_Y} x2={X0 + v * U} y2={AX_Y + 5} stroke="var(--ifm-color-emphasis-500)" />
                <text x={X0 + v * U} y={AX_Y + 17} textAnchor="middle" className={s.ts}>
                  {v}
                </text>
              </g>
            ))}
          </g>

          {/* ---------- 순차 drafter ---------- */}
          <g {...tipProps(TIP_SEQ_LAB)}>
            <text x={8} y={SEQ_Y + 16} className={s.ts} style={{fontWeight: 700}}>
              순차
            </text>
            <TipMark x={8} y={SEQ_Y + 16} text="순차" size={11.5} bold anchor="start" />
          </g>
          <text x={X0} y={SEQ_Y - 6} className={s.ts} style={{fill: CC, fontWeight: 700}}>
            forward 5번 = 0.5
          </text>
          {Array.from({length: K}, (_, j) => (
            <g key={`sq-${j}`} {...tipProps(tipSeqBox(j + 1))}>
              <rect x={X0 + j * cw + 0.5} y={SEQ_Y} width={cw - 1} height={BAR_H} rx={2} fill={tint(CC, 32)} stroke={CC} strokeWidth={1.2} />
              <text x={X0 + j * cw + cw / 2} y={SEQ_Y + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10, fontWeight: 700}}>
                {`d${j + 1}`}
              </text>
            </g>
          ))}
          <g {...tipProps(TIP_VERIFY)}>
            <rect x={X0 + K * cw + 1} y={SEQ_Y} width={U - 2} height={BAR_H} rx={3} fill={tint(CA, 24)} stroke={CA} strokeWidth={1.5} />
            <text x={X0 + K * cw + U / 2} y={SEQ_Y + 16} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              큰 모델 검증 1
            </text>
            <TipMark x={X0 + K * cw + U / 2} y={SEQ_Y + 16} text="큰 모델 검증 1" size={11.5} bold />
          </g>
          {bracket(X0 + seqTotal, SEQ_Y + BAR_H + 8)}
          <text x={X0 + seqTotal / 2} y={SEQ_Y + BAR_H + 24} textAnchor="middle" className={s.ts}>
            한 step 1.5
          </text>

          {/* ---------- block drafter ---------- */}
          <g {...tipProps(TIP_BLK_LAB)}>
            <text x={8} y={BLK_Y + 16} className={s.ts} style={{fontWeight: 700}}>
              block
            </text>
            <TipMark x={8} y={BLK_Y + 16} text="block" size={11.5} bold anchor="start" />
          </g>
          <text x={X0} y={BLK_Y - 6} className={s.ts} style={{fill: CC, fontWeight: 700}}>
            forward 1번 = 0.1
          </text>
          <g {...tipProps(TIP_BLK_BOX)}>
            <rect x={X0 + 0.5} y={BLK_Y} width={cw - 1} height={BAR_H} rx={2} fill={tint(CC, 45)} stroke={CC} strokeWidth={1.2} />
          </g>
          <g {...tipProps(TIP_VERIFY)}>
            <rect x={X0 + cw + 1} y={BLK_Y} width={U - 2} height={BAR_H} rx={3} fill={tint(CA, 24)} stroke={CA} strokeWidth={1.5} />
            <text x={X0 + cw + U / 2} y={BLK_Y + 16} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              큰 모델 검증 1
            </text>
            <TipMark x={X0 + cw + U / 2} y={BLK_Y + 16} text="큰 모델 검증 1" size={11.5} bold />
          </g>
          {bracket(X0 + blkTotal, BLK_Y + BAR_H + 8)}
          <text x={X0 + blkTotal / 2} y={BLK_Y + BAR_H + 24} textAnchor="middle" className={s.ts}>
            한 step 1.1
          </text>

          <line x1={16} y1={206} x2={W - 16} y2={206} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 칸마다 받아들여질 확률 ---------- */}
          <text x={14} y={P_HEAD_Y - 4} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            칸마다 받아들여질 확률 (앞 칸이 맞았을 때)
          </text>
          {[
            {name: '순차', y: P_SEQ_Y, p: SEQ_P, tip: TIP_P_SEQ},
            {name: 'block', y: P_BLK_Y, p: BLK_P, tip: TIP_P_BLK},
          ].map((r) => (
            <g key={`pr-${r.name}`}>
              <g {...tipProps(r.tip)}>
                <text x={8} y={r.y + 15} className={s.ts} style={{fontWeight: 700}}>
                  {r.name}
                </text>
                <TipMark x={8} y={r.y + 15} text={r.name} size={11.5} bold anchor="start" />
              </g>
              {r.p.map((v, j) => (
                <g key={`pc-${r.name}-${j}`} {...tipProps(tipChip(r.name, j + 1, v.toFixed(2)))}>
                  <rect x={CHIP_X0 + j * CHIP_STEP} y={r.y} width={CHIP_W} height={CHIP_H} rx={6} fill={tint(COK, Math.round(v * 40))} stroke={COK} strokeWidth={1.2} />
                  <text x={CHIP_X0 + j * CHIP_STEP + CHIP_W / 2} y={r.y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                    {v.toFixed(2)}
                  </text>
                </g>
              ))}
            </g>
          ))}

          <line x1={16} y1={T_HEAD_Y - 14} x2={W - 16} y2={T_HEAD_Y - 14} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 결과 표 ---------- */}
          <text x={14} y={T_HEAD_Y} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            결과 (k = 5, 본문의 계산값)
          </text>
          <text x={COL_A_X} y={T_COL_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CC}}>
            순차
          </text>
          <text x={COL_B_X} y={T_COL_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CC}}>
            block
          </text>
          {TABLE.map((r, i) => {
            const y = T_ROW_Y0 + i * T_ROW_STEP;
            return (
              <g key={`tb-${r.label}`} {...tipProps(r.tip)}>
                <rect x={10} y={y - 12} width={W - 20} height={T_ROW_STEP - 1} rx={4} fill="none" pointerEvents="all" />
                <text x={14} y={y} className={s.ts} style={{fontWeight: 700}}>
                  {r.label}
                </text>
                <TipMark x={14} y={y} text={r.label} size={11.5} bold anchor="start" />
                <text x={COL_A_X} y={y} textAnchor="middle" className={s.t} style={{fontSize: 12.5, fontVariantNumeric: 'tabular-nums'}}>
                  {r.a}
                </text>
                <text x={COL_B_X} y={y} textAnchor="middle" className={s.t} style={{fontSize: 12.5, fontVariantNumeric: 'tabular-nums', fontWeight: i === 3 ? 700 : 400}}>
                  {r.b}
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
