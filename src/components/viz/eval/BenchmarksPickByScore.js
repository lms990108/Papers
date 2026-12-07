import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';
import {BASE, SURF, LINE, MUTED, tint, Lab, Lines, Panel} from './llmJudgeKit';

// 리더보드에서 MMLU 점수가 조금 더 높은 모델 A를 고르면 놓치는 두 가지,
// 곧 시험 범위가 내 작업과 다를 수 있다는 점(위 패널)과 점수 차이가 오차보다 작아 순위가 뒤집힐 수 있다는 점(아래 패널)을 보여 주는 정적 상황 그림.
// 점수는 설명용 위치이고 실제 값이 아니다. 좌표: viewBox 460 x 458. 모델 카드 y 32~84, 패널 1 y 118~248, 패널 2 y 258~398, 결론 y 410~444.

const W = 460;
const H = 458;
const CA = 'var(--va)';
const CB = 'var(--vb)';

// 모델 카드
const MC_Y = 32;
const MC_H = 52;
const MC_W = 170;
const MC_X = [40, 250];

// 패널 1: 시험 범위
const P1_Y = 118;
const P1_H = 130;
const BOX_Y = P1_Y + 34;
const BOX_H = 60;
const BOX_W = 170;
const BOX_X = [30, 260];

// 패널 2: 오차 범위
const P2_Y = 258;
const P2_H = 140;
const ROW_Y = [P2_Y + 46, P2_Y + 68]; // A, B
const BAND_Y = P2_Y + 30;
const BAND_H = 52;
const AXIS_Y = P2_Y + 90;
// 점수 위치는 설명용(좌우만 의미가 있음)
const A_DOT = 246;
const B_DOT = 222;
const HALF = 78; // 오차 범위 반폭
const CAP = 5;

const NOTE_Y = 410;
const NOTE_H = 34;

const TIP_A = '리더보드에서 MMLU 점수가 조금 더 높은 모델입니다. 이 점수만 보고 고르면 아래 두 가지를 놓칩니다.';
const TIP_B = '점수는 조금 낮지만 값이 조금 더 싼 모델입니다.';
const TIP_HEAD = '리더보드의 숫자 하나로 A를 고를 때 놓치는 것입니다.';
const TIP_P1 = '리더보드 점수는 그 시험의 문제에서 나온 값입니다. 내 작업과 다른 문제로 쟀다면 점수는 간접 증거일 뿐입니다.';
const TIP_MMLU = 'MMLU는 57개 과목의 대학 수준 4지선다 시험입니다(test 14,042문제).';
const TIP_MINE = '내가 만드는 에이전트가 실제로 하는 일입니다. 여기서는 고객 문의를 분류하는 일입니다.';
const TIP_LINK = 'MMLU 점수가 내 작업의 성능을 직접 재지는 않습니다. 비슷한 능력을 간접적으로 보여 주는 증거일 뿐입니다.';
const TIP_P2 = '점수는 문제 수가 유한한 시험의 결과라 우연으로 흔들립니다. 차이가 그 흔들림보다 작으면 순위를 믿기 어렵습니다.';
const TIP_DOT_A = '모델 A의 점수입니다(위치는 설명용).';
const TIP_DOT_B = '모델 B의 점수입니다. A보다 조금 낮습니다(위치는 설명용).';
const TIP_BAR = '점수가 우연으로 흔들리는 범위(오차)입니다. 두 모델의 범위가 크게 겹쳐서 A가 정말 더 나은지 알 수 없습니다.';
const TIP_BAND = 'A와 B의 오차 범위가 겹치는 구간입니다. 이 안에서는 순위가 바뀌어도 이상하지 않습니다.';
const TIP_AXIS = '오른쪽으로 갈수록 점수가 높습니다.';
const TIP_END = '공개 점수는 후보를 거르는 데 쓰고, 최종 선택은 내 문제로 재서 합니다. 필요한 문제 수와 오차는 아래 계산 절에서 구합니다.';

export default function BenchmarksPickByScore() {
  const {tipProps, tipLayer} = useSvgTip();
  const bar = (cx, y, tip) => (
    <g {...tipProps(tip)}>
      <line x1={cx - HALF} y1={y} x2={cx + HALF} y2={y} stroke={MUTED} strokeWidth={2} />
      <line x1={cx - HALF} y1={y - CAP} x2={cx - HALF} y2={y + CAP} stroke={MUTED} strokeWidth={2} />
      <line x1={cx + HALF} y1={y - CAP} x2={cx + HALF} y2={y + CAP} stroke={MUTED} strokeWidth={2} />
      <line x1={cx - HALF} y1={y} x2={cx + HALF} y2={y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
    </g>
  );

  return (
    <Viz
      title="리더보드 점수만 보고 모델 A를 고르면"
      caption="위: 점수가 조금 더 높은 A와 값이 조금 더 싼 B 중에서 리더보드만 보고 A를 고른 상황입니다. 가운데: 점수를 낸 시험이 내 작업과 다를 수 있습니다. 아래: 두 점수의 오차 범위(가로 선)가 겹치면 순위가 우연으로 뒤집힐 수 있습니다. 점수의 위치는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="리더보드에서 MMLU 점수가 조금 더 높은 모델 A와 값이 조금 더 싼 모델 B가 있고 A를 고르는 상황이다. A를 고르면 두 가지를 놓친다. 첫째, MMLU는 57개 과목의 대학 수준 객관식 시험이라 고객 문의를 분류하는 내 작업과 다르고 점수는 간접 증거일 뿐이다. 둘째, 두 모델 점수의 오차 범위가 크게 겹쳐 순위가 우연으로 뒤집힐 수 있다. 마지막으로 공개 점수는 후보를 거르는 데 쓰고 고르는 일은 내 문제로 한다."
        >
          <Lab x={W / 2} y={20} text="후보는 두 모델" bold tip={tipProps(TIP_HEAD)} />
          <Panel x={MC_X[0]} y={MC_Y} w={MC_W} h={MC_H} fill={tint(CA, 12)} stroke={CA} sw={3} tip={tipProps(TIP_A)}>
            <Lab x={MC_X[0] + MC_W / 2} y={MC_Y + 22} text="모델 A (고름)" bold />
            <Lab x={MC_X[0] + MC_W / 2} y={MC_Y + 40} text="MMLU 점수가 조금 더 높다" small />
          </Panel>
          <Panel x={MC_X[1]} y={MC_Y} w={MC_W} h={MC_H} fill="none" stroke={MUTED} sw={1} dash="4 3" tip={tipProps(TIP_B)}>
            <Lab x={MC_X[1] + MC_W / 2} y={MC_Y + 22} text="모델 B" bold />
            <Lab x={MC_X[1] + MC_W / 2} y={MC_Y + 40} text="값이 조금 더 싸다" small />
          </Panel>
          <Lab x={W / 2} y={MC_Y + MC_H + 20} text="놓치는 것 두 가지" small />
          <line x1={16} y1={MC_Y + MC_H + 30} x2={W - 16} y2={MC_Y + MC_H + 30} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 패널 1: 시험 범위 ---------- */}
          <rect x={14} y={P1_Y} width={W - 28} height={P1_H} rx={10} fill="none" stroke={LINE} strokeWidth={1} />
          <Lab x={W / 2} y={P1_Y + 22} text="① 점수를 낸 시험이 내 작업과 다를 수 있다" bold tip={tipProps(TIP_P1)} />
          <Panel x={BOX_X[0]} y={BOX_Y} w={BOX_W} h={BOX_H} rx={7} fill={tint(CA, 12)} stroke={CA} tip={tipProps(TIP_MMLU)}>
            <Lab x={BOX_X[0] + BOX_W / 2} y={BOX_Y + 20} text="MMLU" bold />
            <Lines x={BOX_X[0] + BOX_W / 2} y={BOX_Y + 38} lines={['57개 과목의 대학 수준', '객관식 시험']} step={15} small />
          </Panel>
          <Panel x={BOX_X[1]} y={BOX_Y} w={BOX_W} h={BOX_H} rx={7} fill={tint(CB, 14)} stroke={CB} tip={tipProps(TIP_MINE)}>
            <Lab x={BOX_X[1] + BOX_W / 2} y={BOX_Y + 20} text="내 작업" bold />
            <Lines x={BOX_X[1] + BOX_W / 2} y={BOX_Y + 38} lines={['고객 문의를 분류하는', '에이전트']} step={15} small />
          </Panel>
          <g {...tipProps(TIP_LINK)}>
            <line x1={BOX_X[0] + BOX_W + 4} y1={BOX_Y + BOX_H / 2} x2={BOX_X[1] - 4} y2={BOX_Y + BOX_H / 2} stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 3" />
            <line x1={BOX_X[0] + BOX_W + 4} y1={BOX_Y + BOX_H / 2} x2={BOX_X[1] - 4} y2={BOX_Y + BOX_H / 2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <Lab x={W / 2} y={BOX_Y + BOX_H / 2 - 6} text="간접 증거" small />
          </g>
          <Lab x={W / 2} y={P1_Y + P1_H - 14} text="점수가 내 작업과 무관한 문제에서 나왔을 수 있습니다" small />

          {/* ---------- 패널 2: 오차 범위 ---------- */}
          <rect x={14} y={P2_Y} width={W - 28} height={P2_H} rx={10} fill="none" stroke={LINE} strokeWidth={1} />
          <Lab x={W / 2} y={P2_Y + 22} text="② 점수 차이가 오차보다 작을 수 있다" bold tip={tipProps(TIP_P2)} />
          <g {...tipProps(TIP_BAND)}>
            <rect x={A_DOT - HALF} y={BAND_Y} width={B_DOT + HALF - (A_DOT - HALF)} height={BAND_H} fill={tint(CB, 14)} stroke="none" pointerEvents="all" />
          </g>
          <Lab x={30} y={ROW_Y[0] + 4} text="모델 A" small anchor="start" />
          <Lab x={30} y={ROW_Y[1] + 4} text="모델 B" small anchor="start" />
          {bar(A_DOT, ROW_Y[0], TIP_BAR)}
          {bar(B_DOT, ROW_Y[1], TIP_BAR)}
          <g {...tipProps(TIP_DOT_A)}>
            <circle cx={A_DOT} cy={ROW_Y[0]} r={6} fill={CA} stroke={SURF} strokeWidth={1.5} />
          </g>
          <g {...tipProps(TIP_DOT_B)}>
            <circle cx={B_DOT} cy={ROW_Y[1]} r={6} fill={MUTED} stroke={SURF} strokeWidth={1.5} />
          </g>
          <g {...tipProps(TIP_AXIS)}>
            <line x1={30} y1={AXIS_Y} x2={W - 30} y2={AXIS_Y} stroke={MUTED} strokeWidth={1} />
            <line x1={30} y1={AXIS_Y} x2={W - 30} y2={AXIS_Y} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <Lab x={W - 30} y={AXIS_Y + 16} text="점수 높음 →" small anchor="end" />
          </g>
          <Lab x={W / 2} y={P2_Y + P2_H - 12} text="순위가 우연으로 뒤집힐 수 있습니다" small fill={CB} />

          {/* ---------- 결론 ---------- */}
          <Panel x={14} y={NOTE_Y} w={W - 28} h={NOTE_H} rx={8} fill="none" stroke={MUTED} sw={1} dash="4 3" tip={tipProps(TIP_END)}>
            <Lab x={W / 2} y={NOTE_Y + 22} text="공개 점수는 후보를 거르는 데, 고르는 일은 내 문제로" small />
          </Panel>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
