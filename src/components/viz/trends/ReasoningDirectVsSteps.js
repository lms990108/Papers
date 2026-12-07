import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// "17 x 24는?"을 곧바로 답할 때와 풀이를 쓰고 답할 때를 비교하는 정적 그림 (추론 모델 문서의 배경 절).
// 위: 질문 -> 한 번의 계산 -> 숫자 하나. 아래: 풀이 세 줄(생각)과 답이 차례로 이어지고, 뒤 단계가 앞 단계의 결과를 읽는다.
// 색: 생각은 보라(--vc), 답은 파랑(--va), 질문은 회색. 숫자(398)는 설명용 예다.
// 좌표: viewBox 440 x 316. 위 패널 y 0~96, 구분선 y 108, 아래 패널 y 120~300.

const W = 440;
const H = 316;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CT = 'var(--vc)';
const CA = 'var(--va)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 위 패널
const TOP_HEAD_Y = 18;
const TOP_Y = 30;
const BOX_H = 28;
const Q_X = 14;
const Q_W = 112;
const M_X = 164;
const M_W = 118;
const R_X = 322;
const R_W = 104;
const TOP_NOTE_Y = 84;
const DIV_Y = 108;

// 아래 패널
const BOT_HEAD_Y = 128;
const ROW_Y0 = 142;
const ROW_STEP = 38;
const ROW_X = 96;
const ROW_W = 190;
const TAG_X = 14;
const TAG_W = 70;
const NOTE_Y = 304;

const STEPS = [
  {text: '17 × 20 = 340', tag: '생각', color: CT},
  {text: '17 × 4 = 68', tag: '생각', color: CT},
  {text: '340 + 68 = 408', tag: '생각', color: CT},
  {text: '답: 408', tag: '답', color: CA},
];
const rowY = (i) => ROW_Y0 + i * ROW_STEP;

const TIP_Q = '모델에 보내는 질문입니다. 곱셈 두 번과 덧셈 한 번을 거쳐야 풀립니다(17 × 20, 17 × 4, 340 + 68).';
const TIP_M = '일반 모델은 token 하나를 만들 때마다 같은 크기의 계산을 합니다. 답 숫자를 쓰기 전까지 쓸 수 있는 계산이 이 한 번뿐이고, 중간 결과를 글로 남길 곳이 없습니다.';
const TIP_R = '곧바로 쓴 숫자입니다. 398은 설명을 위한 예이고 정답 408과 다릅니다. 한 번에 처리하다 보면 이렇게 틀리기 쉽습니다.';
const TIP_TAG_THINK = '생각 token입니다. 모델이 답을 내기 전에 풀이를 글로 적어 둔 것이고, 출력 token이라 과금됩니다.';
const TIP_TAG_ANS = '답 token입니다. 사용자에게 보여 줄 최종 답입니다.';
const TIP_STEP = [
  '풀이 첫 줄입니다. 17 × 20을 계산해 340을 글로 남깁니다. 이 줄을 쓰는 동안 계산이 한 번 더 들어갑니다.',
  '풀이 둘째 줄입니다. 17 × 4를 계산해 68을 글로 남깁니다.',
  '풀이 셋째 줄입니다. 앞의 두 줄에 적힌 340과 68을 읽어 더합니다. 중간 결과가 글로 남아 있어서 가능합니다.',
  '앞 풀이를 읽고 최종 답 408을 씁니다.',
];
const TIP_LOOK = '뒤 단계는 앞 단계의 결과를 글로 읽습니다. 340과 68을 머릿속에 들고 있을 필요 없이 이미 적혀 있습니다.';

function Box({x, y, w, label, fill, stroke, sw = 1.5, textFill = BASE, bold = false, size, tip}) {
  const fs = size || 13;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={BOX_H} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      <text x={x + w / 2} y={y + 19} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: bold ? 700 : 500, fontSize: fs}}>
        {label}
      </text>
      {tip ? <TipMark x={x + w / 2} y={y + 19} text={label} size={fs} bold={bold} /> : null}
    </g>
  );
}

export default function ReasoningDirectVsSteps() {
  const {tipProps, tipLayer} = useSvgTip();
  const midY = TOP_Y + BOX_H / 2;
  const boxX = ROW_X + ROW_W;
  const c0 = rowY(0) + BOX_H / 2;
  const c1 = rowY(1) + BOX_H / 2;
  const c2 = rowY(2) + BOX_H / 2;

  return (
    <Viz
      title="17 × 24를 곧바로 답할 때와 풀이를 쓰고 답할 때"
      caption="위: 일반 모델이 숫자를 곧바로 쓰면 곱셈과 덧셈을 한 번에 처리해야 합니다(398은 설명용 예). 아래: 풀이를 글로 쓰면 줄마다 계산이 늘고, 뒤 줄이 앞 줄의 결과를 읽습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 질문 17 곱하기 24를 일반 모델이 한 번의 계산으로 곧바로 답하는 모습이다. 중간 결과를 적어 둘 곳이 없어서 398처럼 틀린 숫자가 나오기 쉽다. 아래 그림은 모델이 17 곱하기 20은 340, 17 곱하기 4는 68, 340 더하기 68은 408이라는 풀이를 생각 token으로 차례로 쓰고 마지막에 답 408을 쓰는 모습이다. 세 번째 줄은 앞의 두 줄에 적힌 결과를 읽어서 계산한다."
        >
          <defs>
            <marker id="rdArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="rdArrowT" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={CT} />
            </marker>
          </defs>

          {/* ---------- 위: 곧바로 답하기 ---------- */}
          <text x={14} y={TOP_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
            바로 답하기
          </text>
          <Box x={Q_X} y={TOP_Y} w={Q_W} label="17 × 24는?" fill={tint(MUTED, 12)} stroke={MUTED} tip={tipProps(TIP_Q)} />
          <line x1={Q_X + Q_W + 2} y1={midY} x2={M_X - 2} y2={midY} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#rdArrow)" />
          <Box x={M_X} y={TOP_Y} w={M_W} label="한 번에 계산" fill={SURF} stroke={LINE} tip={tipProps(TIP_M)} />
          <line x1={M_X + M_W + 2} y1={midY} x2={R_X - 2} y2={midY} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#rdArrow)" />
          <Box x={R_X} y={TOP_Y} w={R_W} label="398" fill={tint(CBAD, 14)} stroke={CBAD} bold tip={tipProps(TIP_R)} />
          <text x={R_X + R_W / 2} y={TOP_Y + BOX_H + 16} textAnchor="middle" className={s.ts} style={{fill: CBAD}}>
            틀릴 수 있음
          </text>
          <text x={Q_X} y={TOP_NOTE_Y - 12} className={s.ts}>
            중간 결과를 적어 둘 곳이 없습니다.
          </text>
          <text x={Q_X} y={TOP_NOTE_Y + 3} className={s.ts}>
            곱셈 두 번과 덧셈을 한 번에 처리해야 합니다.
          </text>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 풀이를 쓰고 답하기 ---------- */}
          <text x={14} y={BOT_HEAD_Y} className={s.t} style={{fontWeight: 700}}>
            풀이를 쓰고 답하기
          </text>

          {/* 줄 사이 화살표: 위에서 아래로 이어 쓴다 */}
          {STEPS.slice(0, -1).map((st, i) => (
            <line
              key={`dn-${i}`}
              x1={ROW_X + ROW_W / 2}
              y1={rowY(i) + BOX_H + 1}
              x2={ROW_X + ROW_W / 2}
              y2={rowY(i + 1) - 1}
              stroke={MUTED}
              strokeWidth={1.5}
              markerEnd="url(#rdArrow)"
            />
          ))}

          {/* 앞 결과를 읽는 곡선: 첫째 줄과 둘째 줄에서 셋째 줄로 */}
          <g {...tipProps(TIP_LOOK)}>
            <path d={`M${boxX + 2} ${c0} C ${boxX + 42} ${c0}, ${boxX + 42} ${c2 - 4}, ${boxX + 4} ${c2 - 4}`} fill="none" stroke={CT} strokeWidth={1.5} markerEnd="url(#rdArrowT)" />
            <path d={`M${boxX + 2} ${c1} C ${boxX + 22} ${c1}, ${boxX + 22} ${c2 + 4}, ${boxX + 4} ${c2 + 4}`} fill="none" stroke={CT} strokeWidth={1.5} markerEnd="url(#rdArrowT)" />
            <path d={`M${boxX + 2} ${c0} C ${boxX + 42} ${c0}, ${boxX + 42} ${c2 - 4}, ${boxX + 4} ${c2 - 4}`} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <path d={`M${boxX + 2} ${c1} C ${boxX + 22} ${c1}, ${boxX + 22} ${c2 + 4}, ${boxX + 4} ${c2 + 4}`} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={boxX + 50} y={c1 - 2} className={s.ts} style={{fill: CT, fontWeight: 700}}>
              앞 줄의 결과를
            </text>
            <text x={boxX + 50} y={c1 + 13} className={s.ts} style={{fill: CT, fontWeight: 700}}>
              글로 읽습니다
            </text>
            <TipMark x={boxX + 50} y={c1 + 13} text="글로 읽습니다" size={11.5} bold anchor="start" />
          </g>

          {STEPS.map((st, i) => {
            const y = rowY(i);
            const isAns = st.tag === '답';
            return (
              <g key={`row-${i}`}>
                <g {...tipProps(isAns ? TIP_TAG_ANS : TIP_TAG_THINK)}>
                  <rect x={TAG_X} y={y + 3} width={TAG_W} height={BOX_H - 6} rx={6} fill={tint(st.color, 20)} stroke={st.color} strokeWidth={1} pointerEvents="all" />
                  <text x={TAG_X + TAG_W / 2} y={y + 19} textAnchor="middle" className={s.ts} style={{fill: st.color, fontWeight: 700}}>
                    {st.tag}
                  </text>
                  <TipMark x={TAG_X + TAG_W / 2} y={y + 19} text={st.tag} size={11.5} bold />
                </g>
                <Box x={ROW_X} y={y} w={ROW_W} label={st.text} fill={tint(st.color, isAns ? 22 : 16)} stroke={st.color} bold={isAns} tip={tipProps(TIP_STEP[i])} />
              </g>
            );
          })}

          <text x={14} y={NOTE_Y} className={s.ts}>
            풀이 token을 쓰는 동안 계산이 그만큼 늘어납니다.
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
