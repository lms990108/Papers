import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';
import {BASE, SURF, LINE, MUTED, tint, Lab, Panel} from './llmJudgeKit';

// 같은 50문제에서 A 41개, B 33개를 맞힌 결과를 2x2 표로 놓고, 점수를 따로 비교할 때(z 1.85)와
// 다르게 답한 12문제만 짝지어 볼 때(p-value 0.039)의 결론이 달라지는 과정을 보여 주는 정적 그림.
// 좌표: viewBox 460 x 384. 표 y 10~162, 두 패널 y 194~324, 아래 설명 y 338~370.

const W = 460;
const H = 384;
const CA = 'var(--va)';
const CB = 'var(--vb)';

// 표
const LAB_X = 30;
const LAB_W = 100;
const COL_X = [134, 234, 334];
const COL_W = [96, 96, 96];
const HEAD_Y = 10;
const HEAD_H = 26;
const ROW_Y = [40, 86, 132];
const ROW_H = [42, 42, 30];

const HEADS = [
  {text: 'B 맞음', tip: 'B가 맞힌 문제의 열입니다. B는 50문제 중 33개(66%)를 맞혔습니다.'},
  {text: 'B 틀림', tip: 'B가 틀린 문제의 열입니다. 17문제입니다.'},
  {text: 'A 합계', tip: '각 줄에서 A가 맞힌(또는 틀린) 문제 수의 합입니다.'},
];
const ROW_LABS = [
  {text: 'A 맞음', tip: 'A가 맞힌 문제의 줄입니다. A는 50문제 중 41개(82%)를 맞혔습니다.'},
  {text: 'A 틀림', tip: 'A가 틀린 문제의 줄입니다. 9문제입니다.'},
  {text: 'B 합계', tip: '각 열에서 B가 맞힌(또는 틀린) 문제 수의 합입니다.'},
];
// kind: same 같은 결과(비교에서 빠짐), a A만 맞힘, b B만 맞힘, sum 합계
const CELLS = [
  [
    {v: '31', sub: '둘 다 맞힘', kind: 'same', tip: 'A도 B도 맞힌 31문제입니다. 두 시스템의 차이를 가려내지 못해서 짝지은 비교에서는 빠집니다.'},
    {v: '10', sub: 'A만 맞힘 (b)', kind: 'a', tip: 'A만 맞히고 B는 틀린 10문제입니다. McNemar 검정에서 b라고 부릅니다.'},
    {v: '41 (82%)', kind: 'sum', tip: 'A가 맞힌 31 + 10 = 41문제이고 정답률은 82%입니다.'},
  ],
  [
    {v: '2', sub: 'B만 맞힘 (c)', kind: 'b', tip: 'B만 맞히고 A는 틀린 2문제입니다. McNemar 검정에서 c라고 부릅니다.'},
    {v: '7', sub: '둘 다 틀림', kind: 'same', tip: 'A도 B도 틀린 7문제입니다. 짝지은 비교에서는 빠집니다.'},
    {v: '9', kind: 'sum', tip: 'A가 틀린 2 + 7 = 9문제입니다.'},
  ],
  [
    {v: '33 (66%)', kind: 'sum', tip: 'B가 맞힌 31 + 2 = 33문제이고 정답률은 66%입니다.'},
    {v: '17', kind: 'sum', tip: 'B가 틀린 10 + 7 = 17문제입니다.'},
    {v: '50', kind: 'sum', tip: '같은 문제로 잰 전체 문제 수입니다.'},
  ],
];

// 두 패널
const HEAD2_Y = 182;
const PN_Y = 194;
const PN_H = 130;
const PN_W = 212;
const PN_X = [14, 234];
const CHIP_W = 13;
const CHIP_GAP = 3;
const N_A = 10;
const N_B = 2;

const TIP_HEAD2 = '위 표의 같은 결과를 점수 따로 비교와 짝지은 비교 두 가지로 읽습니다.';
const TIP_SEP = '두 점수를 각각 따로 보는 방법입니다. 문제의 난이도 차이가 오차에 섞여 들어갑니다.';
const TIP_SEP_LINE = '차이 16%p(82% − 66%)를 차이의 표준오차 약 8.6%p로 나눈 값이 z = 1.85입니다. 우연이 아니라고 보려면 보통 1.96을 넘어야 합니다.';
const TIP_SEP_END = 'z가 1.96보다 작아서 두 시스템의 차이가 우연이 아니라고 말하기 어렵습니다.';
const TIP_PAIR = '같은 문제에서 두 시스템이 다르게 답한 문제만 보는 방법(McNemar 검정)입니다.';
const TIP_PAIR_LINE = '표에서 A만 맞힌 10문제와 B만 맞힌 2문제를 합친 12문제입니다. 12문제가 어느 쪽으로 갈릴지가 동전 던지기라고 가정하고 계산합니다.';
const TIP_CHIP_A = 'A만 맞힌 문제 하나입니다.';
const TIP_CHIP_B = 'B만 맞힌 문제 하나입니다.';
const TIP_P_LINE = '12문제의 경우의 수는 2의 12제곱 = 4096가지이고, 한쪽이 2개 이하인 경우가 1 + 12 + 66가지입니다. 양쪽을 모두 세므로 2를 곱합니다.';
const TIP_P_END = '두 시스템의 실력이 같다면 이만큼 한쪽으로 치우친 결과가 우연히 나올 확률이 약 3.9%입니다. 0.05보다 작아서 차이가 있다고 봅니다.';
const TIP_NOTE = '둘 다 맞히거나 둘 다 틀린 문제는 어느 시스템이 나은지 알려 주지 않아서 짝지은 비교에서 제외합니다.';

const cellStyle = (kind) => {
  if (kind === 'a') return {fill: tint(CA, 22), stroke: CA, sw: 2, bold: true};
  if (kind === 'b') return {fill: tint(CB, 24), stroke: CB, sw: 2, bold: true};
  if (kind === 'same') return {fill: 'var(--ifm-color-emphasis-100)', stroke: LINE, sw: 1, bold: false};
  return {fill: SURF, stroke: LINE, sw: 1, bold: false};
};

export default function BenchmarksPairedMcnemar() {
  const {tipProps, tipLayer} = useSvgTip();
  const chipsW = (N_A + N_B) * CHIP_W + (N_A + N_B - 1) * CHIP_GAP;
  const chipX0 = PN_X[1] + (PN_W - chipsW) / 2;

  return (
    <Viz
      title="같은 50문제에서 두 시스템을 비교하는 두 가지 방법"
      caption="위 표는 같은 50문제를 A와 B가 맞히고 틀린 결과입니다. 파랑과 주황 칸이 두 시스템이 다르게 답한 문제이고 회색 칸은 비교에서 빠집니다. 아래 왼쪽은 두 점수를 따로 비교한 결론, 오른쪽은 다르게 답한 12문제만 짝지어 본 결론입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="같은 50문제에서 A와 B가 모두 맞힌 문제 31개, A만 맞힌 문제 10개, B만 맞힌 문제 2개, 모두 틀린 문제 7개다. A는 41개로 82퍼센트, B는 33개로 66퍼센트를 맞혔다. 점수를 따로 비교하면 차이 16퍼센트포인트를 표준오차 약 8.6퍼센트포인트로 나눈 z가 1.85라서 유의하다고 보기 어렵다. 다르게 답한 12문제만 짝지어 보면 10문제가 A 쪽이고 양측 p-value가 약 0.039로 차이가 있다고 본다. 둘 다 맞히거나 둘 다 틀린 문제는 비교에서 빠진다."
        >
          {HEADS.map((h, j) => (
            <Panel key={`h-${j}`} x={COL_X[j]} y={HEAD_Y} w={COL_W[j] - 2} h={HEAD_H} rx={5} fill="var(--ifm-color-emphasis-100)" stroke={LINE} sw={1} tip={tipProps(h.tip)}>
              <Lab x={COL_X[j] + (COL_W[j] - 2) / 2} y={HEAD_Y + 17} text={h.text} bold tip={tipProps(h.tip)} />
            </Panel>
          ))}
          {ROW_LABS.map((r, i) => (
            <Panel key={`r-${i}`} x={LAB_X} y={ROW_Y[i]} w={LAB_W - 2} h={ROW_H[i] - 2} rx={5} fill="var(--ifm-color-emphasis-100)" stroke={LINE} sw={1} tip={tipProps(r.tip)}>
              <Lab x={LAB_X + (LAB_W - 2) / 2} y={ROW_Y[i] + ROW_H[i] / 2 + 3} text={r.text} bold tip={tipProps(r.tip)} />
            </Panel>
          ))}
          {CELLS.map((row, i) =>
            row.map((c, j) => {
              const st = cellStyle(c.kind);
              const x = COL_X[j];
              const y = ROW_Y[i];
              const cx = x + (COL_W[j] - 2) / 2;
              return (
                <Panel key={`c-${i}-${j}`} x={x} y={y} w={COL_W[j] - 2} h={ROW_H[i] - 2} rx={5} fill={st.fill} stroke={st.stroke} sw={st.sw} tip={tipProps(c.tip)}>
                  {c.sub ? (
                    <>
                      <Lab x={cx} y={y + 17} text={c.v} bold={st.bold} />
                      <Lab x={cx} y={y + 33} text={c.sub} small />
                    </>
                  ) : (
                    <Lab x={cx} y={y + ROW_H[i] / 2 + 3} text={c.v} />
                  )}
                </Panel>
              );
            })
          )}

          <Lab x={W / 2} y={HEAD2_Y} text="같은 표를 두 가지로 읽으면" bold tip={tipProps(TIP_HEAD2)} />

          {/* 왼쪽: 점수를 따로 비교 */}
          <Panel x={PN_X[0]} y={PN_Y} w={PN_W} h={PN_H} rx={8} fill={SURF} stroke={LINE} sw={1.5} tip={tipProps(TIP_SEP)}>
            <Lab x={PN_X[0] + PN_W / 2} y={PN_Y + 22} text="점수를 따로 비교" bold />
            <Lab x={PN_X[0] + PN_W / 2} y={PN_Y + 44} text="82% 대 66%, 차이 16%p" small tip={tipProps(TIP_SEP_LINE)} />
            <Lab x={PN_X[0] + PN_W / 2} y={PN_Y + 64} text="표준오차 약 8.6%p" small tip={tipProps(TIP_SEP_LINE)} />
            <Lab x={PN_X[0] + PN_W / 2} y={PN_Y + 84} text="z = 1.85" bold tip={tipProps(TIP_SEP_LINE)} />
            <Lab x={PN_X[0] + PN_W / 2} y={PN_Y + 112} text="유의하다고 보기 어렵다" bold fill={CB} tip={tipProps(TIP_SEP_END)} />
          </Panel>

          {/* 오른쪽: 다르게 답한 12문제 */}
          <Panel x={PN_X[1]} y={PN_Y} w={PN_W} h={PN_H} rx={8} fill={SURF} stroke={CA} sw={2} tip={tipProps(TIP_PAIR)}>
            <Lab x={PN_X[1] + PN_W / 2} y={PN_Y + 22} text="짝지어 비교 (McNemar)" bold />
            <Lab x={PN_X[1] + PN_W / 2} y={PN_Y + 42} text="다르게 답한 12문제만 봄" small tip={tipProps(TIP_PAIR_LINE)} />
            {Array.from({length: N_A + N_B}).map((_, i) => {
              const isA = i < N_A;
              return (
                <g key={`chip-${i}`} {...tipProps(isA ? TIP_CHIP_A : TIP_CHIP_B)}>
                  <rect x={chipX0 + i * (CHIP_W + CHIP_GAP)} y={PN_Y + 52} width={CHIP_W} height={20} rx={3} fill={isA ? CA : CB} pointerEvents="all" />
                </g>
              );
            })}
            <Lab x={chipX0} y={PN_Y + 86} text="A 10" small anchor="start" fill={CA} />
            <Lab x={chipX0 + chipsW} y={PN_Y + 86} text="B 2" small anchor="end" fill={CB} />
            <Lab x={PN_X[1] + PN_W / 2} y={PN_Y + 102} text="2 × (1 + 12 + 66) ÷ 4096" small tip={tipProps(TIP_P_LINE)} />
            <Lab x={PN_X[1] + PN_W / 2} y={PN_Y + 122} text="p-value ≈ 0.039" bold fill={CA} tip={tipProps(TIP_P_END)} />
          </Panel>

          <Panel x={14} y={PN_Y + PN_H + 14} w={W - 28} h={32} rx={8} fill="none" stroke={MUTED} sw={1} dash="4 3" tip={tipProps(TIP_NOTE)}>
            <Lab x={W / 2} y={PN_Y + PN_H + 34} text="회색 칸(둘 다 맞힘 31, 둘 다 틀림 7)은 비교에서 빠집니다" small />
          </Panel>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
