import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 지도 학습의 한 바퀴(답 내기 -> 오차 재기 -> 파라미터 고치기)를 (입력, 정답) 한 쌍의 숫자로 따라가는 정적 그림.
// 숫자: 입력 "연기가 좋다" -> 특성 (1, 0), 레이블 긍정. w = (0, 0)이면 s = 0, p = 0.50, 오차 = -log 0.5 = 0.693.
//       w1을 0.5로 고치면 s = 0.5, p = 0.62(0.6225), 오차 = -log 0.6225 = 0.474.
// 좌표: viewBox 460 x 470. 쌍 y 0~76, 단계 상자 y 92~, 오른쪽에 되풀이 화살표, 아래에 표.

const W = 460;
const H = 478;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 쌍
const PAIR_TITLE_Y = 16;
const PAIR_Y = 26;
const PAIR_H = 46;
const BOX_IN = {x: 16, w: 136};
const BOX_FE = {x: 196, w: 132};
const BOX_LB = {x: 360, w: 84};

// 단계 상자
const ST_X = 16;
const ST_W = 360;
const ST_H = 66;
const ST_Y0 = 100;
const ST_GAP = 22;
const stY = (i) => ST_Y0 + i * (ST_H + ST_GAP);
const LOOP_X = 398;

// 표
const TB_TITLE_Y = stY(3) - ST_GAP + 20;
const TB_X = 16;
const TB_LAB_W = 62;
const TB_COL_W = 90;
const TB_HEAD_Y = TB_TITLE_Y + 10;
const TB_HEAD_H = 24;
const TB_ROW_Y = TB_HEAD_Y + TB_HEAD_H + 4;
const TB_ROW_H = 28;

const STEPS = [
  {
    n: 1,
    title: '지금 파라미터로 답을 내 본다',
    l1: 'w = (0, 0)이면 점수 s = 0×1 + 0×0 = 0',
    l2: '긍정일 비율 p = 0.50 (반반)',
    tip: '파라미터는 모델 안의 조정할 수입니다. 처음에는 0이라 점수가 0이고, 이 점수를 0과 1 사이의 비율로 바꾸면 0.50이 됩니다. 긍정인지 부정인지 반반이라는 뜻입니다.',
  },
  {
    n: 2,
    title: '정답과 비교해 오차를 잰다',
    l1: '정답이 긍정이므로 오차 = −log p',
    l2: '= −log 0.50 = 0.693',
    tip: '정답 칸(긍정)에 준 비율 p에 −log를 취한 값입니다. p가 1에 가까울수록 작아지고, 0.50이면 0.693입니다. 정답이 붙어 있어야 이 값을 잴 수 있습니다.',
  },
  {
    n: 3,
    title: '오차가 줄어드는 쪽으로 고친다',
    l1: 'x1이 1이라 w1을 올리면 p가 올라감',
    l2: 'w1: 0 → 0.5 (x2가 0이라 w2는 그대로)',
    tip: '고치는 방법이 경사하강법입니다. 이 문장은 x1이 1이어서 w1을 올리면 점수와 긍정 비율이 함께 오릅니다. 0.5는 설명을 위한 값이고, x2가 0이라 w2는 이 문장으로는 바꿀 이유가 없습니다.',
  },
];

const COLS = [
  {h: 'w1', tip: "'좋다'가 나온 횟수 x1에 곱하는 파라미터입니다."},
  {h: '점수 s', tip: 's = w1×x1 + w2×x2입니다. 이 문장은 x1 = 1, x2 = 0이라 s = w1입니다.'},
  {h: '긍정 비율 p', tip: 's를 0과 1 사이의 비율로 바꾼 값입니다. s = 0이면 0.50, s = 0.5이면 0.62입니다.'},
  {h: '오차', tip: '정답이 긍정이므로 −log p입니다. 작을수록 정답에 가깝습니다.'},
];
const ROWS = [
  {label: '처음', vals: ['0', '0', '0.50', '0.693'], tip: '1번에서 쓴 파라미터로 잰 값입니다.'},
  {label: '고친 뒤', vals: ['0.5', '0.5', '0.62', '0.474'], tip: '3번에서 w1을 0.5로 고친 뒤 같은 문장을 다시 잰 값입니다.', hi: true},
];
const CELL_TIPS = [
  ['w1이 0입니다.', '점수 0×1 + 0×0 = 0입니다.', '점수 0을 비율로 바꾸면 0.50입니다.', '−log 0.50 = 0.693입니다.'],
  ['w1을 0에서 0.5로 올렸습니다.', '점수 0.5×1 + 0×0 = 0.5입니다.', '점수 0.5를 비율로 바꾸면 약 0.62입니다.', '−log 0.62 = 0.474입니다. 0.693에서 줄었습니다.'],
];

function Box({x, y, w, h, title, body, fill, stroke, tip, tipProps, bodyBold = true}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={fill} stroke={stroke} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + w / 2} y={y + 17} textAnchor="middle" className={s.ts}>{title}</text>
      <TipMark x={x + w / 2} y={y + 17} text={title} size={11.5} />
      <text x={x + w / 2} y={y + 36} textAnchor="middle" className={s.t} style={{fontWeight: bodyBold ? 700 : 500}}>{body}</text>
    </g>
  );
}

export default function SupervisedLoop() {
  const {tipProps, tipLayer} = useSvgTip();
  const loopTop = stY(0) + ST_H / 2;
  const loopBot = stY(2) + ST_H / 2;

  return (
    <Viz
      title="지도 학습의 한 바퀴: 답 내기, 오차 재기, 고치기"
      caption="(입력, 정답) 쌍 하나로 한 바퀴를 숫자로 따라간 예입니다. 실제로는 쌍을 모두 돌며 이 바퀴를 수없이 되풀이합니다. 파라미터를 고친 값 0.5는 설명을 위해 고른 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="입력 연기가 좋다는 단어를 세어 특성 (1, 0)이 되고 레이블은 긍정이다. 1번 파라미터 w가 (0, 0)이면 점수 0, 긍정 비율 0.50이다. 2번 정답이 긍정이므로 오차는 마이너스 로그 0.50, 곧 0.693이다. 3번 w1을 0에서 0.5로 고친다. 이 바퀴를 쌍마다 되풀이한다. 고친 뒤에는 점수 0.5, 긍정 비율 0.62, 오차 0.474로 줄어든다."
        >
          <defs>
            <marker id="slArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 데이터 한 쌍 ---------- */}
          <g {...tipProps('지도 학습의 데이터 한 건입니다. 입력과, 사람이 붙인 정답(레이블)이 함께 있습니다.')}>
            <rect x={BOX_IN.x} y={PAIR_TITLE_Y - 14} width={130} height={20} fill="none" pointerEvents="all" />
            <text x={BOX_IN.x} y={PAIR_TITLE_Y} className={s.t} style={{fontWeight: 700}}>(입력, 정답) 한 쌍</text>
            <TipMark x={BOX_IN.x} y={PAIR_TITLE_Y} text="(입력, 정답) 한 쌍" bold anchor="start" />
          </g>

          <Box x={BOX_IN.x} y={PAIR_Y} w={BOX_IN.w} h={PAIR_H} title="입력" body="연기가 좋다" fill={SURF} stroke={LINE} tip="리뷰 문장 그대로의 입력입니다. 문장은 그대로 곱할 수 없어서 옆의 특성으로 바꿉니다." tipProps={tipProps} bodyBold={false} />
          <g {...tipProps("'좋다'와 '나쁘다'가 몇 번 나왔는지 셉니다.")}>
            <line x1={BOX_IN.x + BOX_IN.w + 3} y1={PAIR_Y + PAIR_H / 2} x2={BOX_FE.x - 3} y2={PAIR_Y + PAIR_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#slArrow)" />
            <text x={(BOX_IN.x + BOX_IN.w + BOX_FE.x) / 2} y={PAIR_Y + PAIR_H / 2 - 6} textAnchor="middle" className={s.ts}>세기</text>
            <TipMark x={(BOX_IN.x + BOX_IN.w + BOX_FE.x) / 2} y={PAIR_Y + PAIR_H / 2 - 6} text="세기" size={11.5} />
            <line x1={BOX_IN.x + BOX_IN.w} y1={PAIR_Y + PAIR_H / 2} x2={BOX_FE.x} y2={PAIR_Y + PAIR_H / 2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
          <Box x={BOX_FE.x} y={PAIR_Y} w={BOX_FE.w} h={PAIR_H} title="특성 (x1, x2)" body="(1, 0)" fill={tint(CC, 12)} stroke={CC} tip="x1은 '좋다'가 나온 횟수, x2는 '나쁘다'가 나온 횟수입니다. 이 문장은 좋다가 한 번, 나쁘다가 없어서 (1, 0)입니다." tipProps={tipProps} />
          <Box x={BOX_LB.x} y={PAIR_Y} w={BOX_LB.w} h={PAIR_H} title="레이블" body="긍정" fill={tint(CA, 16)} stroke={CA} tip="사람이 붙인 정답입니다. 이 문장은 긍정입니다." tipProps={tipProps} />

          {/* 쌍 -> 1번 */}
          <line x1={BOX_FE.x + BOX_FE.w / 2} y1={PAIR_Y + PAIR_H + 2} x2={BOX_FE.x + BOX_FE.w / 2} y2={stY(0) - 3} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#slArrow)" />

          {/* ---------- 단계 상자 ---------- */}
          {STEPS.map((st, i) => {
            const y = stY(i);
            return (
              <g key={`st-${st.n}`}>
                <g {...tipProps(st.tip)}>
                  <rect x={ST_X} y={y} width={ST_W} height={ST_H} rx={9} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
                  <circle cx={ST_X + 22} cy={y + ST_H / 2} r={12} fill={CB} />
                  <text x={ST_X + 22} y={y + ST_H / 2 + 4.5} textAnchor="middle" className={s.t} style={{fill: '#fff', fontWeight: 700}}>{st.n}</text>
                  <text x={ST_X + 46} y={y + 20} className={s.t} style={{fontWeight: 700}}>{st.title}</text>
                  <TipMark x={ST_X + 46} y={y + 20} text={st.title} bold anchor="start" />
                  <text x={ST_X + 46} y={y + 39} className={s.ts}>{st.l1}</text>
                  <text x={ST_X + 46} y={y + 56} className={s.ts} style={{fontWeight: 600}}>{st.l2}</text>
                </g>
                {i < 2 ? <line x1={ST_X + ST_W / 2} y1={y + ST_H + 2} x2={ST_X + ST_W / 2} y2={stY(i + 1) - 3} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#slArrow)" /> : null}
              </g>
            );
          })}

          {/* 되풀이 화살표: 3번에서 1번으로 */}
          <g {...tipProps('고친 파라미터로 다음 쌍에서 1번부터 다시 합니다. 모든 쌍을 여러 번 돕니다.')}>
            <path
              d={`M${ST_X + ST_W + 2} ${loopBot} L${LOOP_X} ${loopBot} L${LOOP_X} ${loopTop} L${ST_X + ST_W + 4} ${loopTop}`}
              fill="none"
              stroke={CB}
              strokeWidth={1.8}
              strokeLinejoin="round"
              markerEnd="url(#slArrow)"
            />
            <path d={`M${ST_X + ST_W + 2} ${loopBot} L${LOOP_X} ${loopBot} L${LOOP_X} ${loopTop} L${ST_X + ST_W + 4} ${loopTop}`} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={(LOOP_X + W) / 2 + 2} y={(loopTop + loopBot) / 2 - 3} textAnchor="middle" className={s.ts} style={{fill: CB, fontWeight: 700}}>쌍마다</text>
            <text x={(LOOP_X + W) / 2 + 2} y={(loopTop + loopBot) / 2 + 12} textAnchor="middle" className={s.ts} style={{fill: CB, fontWeight: 700}}>되풀이</text>
            <TipMark x={(LOOP_X + W) / 2 + 2} y={(loopTop + loopBot) / 2 + 12} text="되풀이" size={11.5} bold />
          </g>

          {/* ---------- 표: 한 바퀴 뒤 ---------- */}
          <text x={W / 2} y={TB_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            한 바퀴 뒤 같은 문장을 다시 재면
          </text>
          {COLS.map((c, j) => {
            const x = TB_X + TB_LAB_W + j * TB_COL_W;
            return (
              <g key={`th-${c.h}`} {...tipProps(c.tip)}>
                <rect x={x} y={TB_HEAD_Y} width={TB_COL_W - 3} height={TB_HEAD_H} rx={5} fill={tint(MUTED, 10)} stroke={LINE} strokeWidth={1} pointerEvents="all" />
                <text x={x + (TB_COL_W - 3) / 2} y={TB_HEAD_Y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{c.h}</text>
                <TipMark x={x + (TB_COL_W - 3) / 2} y={TB_HEAD_Y + 16} text={c.h} bold />
              </g>
            );
          })}
          {ROWS.map((r, i) => {
            const y = TB_ROW_Y + i * TB_ROW_H;
            return (
              <g key={`tr-${r.label}`}>
                <g {...tipProps(r.tip)}>
                  <rect x={TB_X} y={y} width={TB_LAB_W - 3} height={TB_ROW_H - 3} rx={5} fill={r.hi ? tint(CB, 16) : 'none'} stroke={r.hi ? CB : LINE} strokeWidth={1} pointerEvents="all" />
                  <text x={TB_X + (TB_LAB_W - 3) / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: r.hi ? 700 : 500}}>{r.label}</text>
                  <TipMark x={TB_X + (TB_LAB_W - 3) / 2} y={y + 18} text={r.label} bold={r.hi} />
                </g>
                {r.vals.map((v, j) => {
                  const x = TB_X + TB_LAB_W + j * TB_COL_W;
                  const last = j === 3;
                  return (
                    <g key={`tc-${i}-${j}`} {...tipProps(CELL_TIPS[i][j])}>
                      <rect x={x} y={y} width={TB_COL_W - 3} height={TB_ROW_H - 3} rx={5} fill={r.hi && last ? tint(COK, 18) : 'none'} stroke={r.hi && last ? COK : LINE} strokeWidth={r.hi && last ? 1.5 : 1} pointerEvents="all" />
                      <text x={x + (TB_COL_W - 3) / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: r.hi && last ? 700 : 400, fontVariantNumeric: 'tabular-nums'}}>{v}</text>
                      <TipMark x={x + (TB_COL_W - 3) / 2} y={y + 18} text={v} bold={r.hi && last} />
                    </g>
                  );
                })}
              </g>
            );
          })}
          <text x={W / 2} y={TB_ROW_Y + 2 * TB_ROW_H + 14} textAnchor="middle" className={s.ts}>
            오차가 0.693에서 0.474로 줄었습니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
