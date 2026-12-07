import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from './TipLabel';

// 계산 절의 과정 그림: 점수 (2, 1, 0) → e^점수 → 합으로 나눈 비율. 가로 막대 세 단계.
// 좌표: viewBox 460 x 372. 단계 제목 baseline 20 + 112 * k, 막대 세 개(높이 18, 간격 8), 사이에 화살표와 설명.

const W = 460;
const H = 372;
const NAME_X = 62; // 칸 이름의 오른쪽 끝
const BAR_X = 72;
const BAR_H = 18;
const BAR_STEP = 26;
const STAGE_Y = [20, 148, 276]; // 단계 제목 baseline
const SC = [2, 1, 0];
const EX = SC.map((v) => Math.exp(v));
const SUM = EX.reduce((a, c) => a + c, 0);
const P = EX.map((v) => v / SUM);
const NAMES = ['칸 1', '칸 2', '칸 3'];
const COLORS = ['var(--va)', 'var(--vc)', 'var(--vok)']; // 칸마다 같은 색을 단계 끝까지 이어 간다
const SCALE = [38, 19, 190]; // 단계별 1단위당 px
const f3 = (v) => v.toFixed(3);
const MUTED = 'var(--ifm-color-emphasis-600)';

export default function SoftmaxSteps() {
  const {tipProps, tipLayer} = useSvgTip();

  const stage = (k, title, titleTip, values, fmtV, tipOf) => {
    const y0 = STAGE_Y[k] + 12;
    return (
      <g key={`st${k}`}>
        <TipLabel x={12} y={STAGE_Y[k]} anchor="start" bold text={title} tip={tipProps(titleTip)} />
        {values.map((v, i) => {
          const y = y0 + i * BAR_STEP;
          const w = Math.max(v * SCALE[k], 1.5);
          return (
            <g key={`s${k}-${i}`}>
              <TipLabel x={NAME_X} y={y + 13} anchor="end" size={11.5} text={NAMES[i]} tip={tipProps(`${NAMES[i]}입니다. 후보 하나에 해당하고, 점수가 2, 1, 0 순입니다. 막대 색은 칸마다 단계가 바뀌어도 그대로 이어집니다.`)} />
              <g {...tipProps(tipOf(i))}>
                <rect x={BAR_X} y={y} width={w} height={BAR_H} rx={3} fill={COLORS[i]} fillOpacity={0.85} />
                <rect x={BAR_X} y={y} width={Math.max(w, 40)} height={BAR_H} fill="transparent" pointerEvents="all" />
              </g>
              <TipLabel x={BAR_X + w + 6} y={y + 13} anchor="start" size={11.5} bold text={fmtV(v)} tip={tipProps(tipOf(i))} />
            </g>
          );
        })}
      </g>
    );
  };

  const arrow = (k, label, tip) => {
    const yTop = STAGE_Y[k] + 12 + 3 * BAR_STEP - 4;
    const yBot = STAGE_Y[k + 1] - 16;
    const mid = (yTop + yBot) / 2;
    return (
      <g key={`ar${k}`}>
        <line x1={34} y1={yTop} x2={34} y2={yBot} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#smArrow)" />
        <TipLabel x={46} y={mid + 4} anchor="start" size={11.5} text={label} tip={tipProps(tip)} />
      </g>
    );
  };

  return (
    <Viz
      title="점수 (2, 1, 0)이 비율이 되는 과정"
      caption="막대의 길이가 값입니다. 점수를 e의 제곱으로 바꿔 모두 양수로 만들고, 그 합으로 나누면 합이 1인 비율이 됩니다. 막대 색은 칸마다 같아서 단계가 바뀌어도 어느 칸인지 따라갈 수 있습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="점수 2, 1, 0이 e의 제곱으로 7.389, 2.718, 1.000이 되고, 합 11.107로 나누면 비율 0.665, 0.245, 0.090이 되는 과정"
        >
          <defs>
            <marker id="smArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {stage(0, '① 점수 s', '모델이 칸마다 낸 점수입니다. 음수일 수도 있고 합이 1이 아니라서 그대로는 비율이 아닙니다.', SC, (v) => String(v), (i) => `${NAMES[i]}의 점수는 ${SC[i]}입니다.`)}
          {arrow(0, 'e의 점수 제곱 (음수여도 0보다 큼)', '칸마다 e(약 2.718)를 점수만큼 제곱합니다. 점수가 음수여도 결과는 0보다 크고, 점수가 클수록 값도 커서 순서가 그대로 남습니다.')}

          {stage(1, '② e^s', '점수를 e의 제곱으로 바꾼 값입니다. 모두 양수이고 합은 11.107입니다.', EX, f3, (i) => `e^${SC[i]} = ${f3(EX[i])}입니다.`)}
          <TipLabel x={W - 12} y={STAGE_Y[1] + 12 + 3 * BAR_STEP - 8} anchor="end" size={11.5} bold text={`합 ${f3(SUM)}`} tip={tipProps(`세 값의 합 7.389 + 2.718 + 1.000 = ${f3(SUM)}입니다. 다음 단계에서 이 합으로 나눕니다.`)} />
          {arrow(1, `각 값을 합 ${f3(SUM)}으로 나눔`, `칸마다 자기 값을 합 ${f3(SUM)}으로 나눕니다. 예를 들어 칸 1은 7.389 ÷ ${f3(SUM)} = ${f3(P[0])}입니다. 나눈 결과의 합은 항상 1입니다.`)}

          {stage(2, '③ 비율 p', '소프트맥스의 결과입니다. 합이 1이고, 점수의 순서가 그대로 남습니다.', P, f3, (i) => `칸 ${i + 1}의 비율은 ${f3(EX[i])} ÷ ${f3(SUM)} = ${f3(P[i])}입니다.`)}
          <TipLabel x={W - 12} y={STAGE_Y[2] + 12 + 3 * BAR_STEP - 8} anchor="end" size={11.5} bold text="합 1" tip={tipProps('0.665 + 0.245 + 0.090 = 1입니다. 비율이라서 합이 늘 1입니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
