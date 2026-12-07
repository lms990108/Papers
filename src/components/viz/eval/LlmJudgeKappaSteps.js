import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip} from '../SvgTip';
import {BASE, SURF, LINE, MUTED, tint, Lab, Panel} from './llmJudgeKit';

// 사람 20개 채점과 심판 채점을 2x2 표로 모으고, 일치율 0.85에서 우연 일치 0.71을 빼 kappa 0.48이 나오는 과정을 따라가는 정적 그림.
// 색: 같은 판정(대각선)과 1단계 초록(--vok), 각자 pass를 준 비율과 2단계 파랑(--va), 3단계 주황(--vb).
// 좌표: viewBox 460 x 430. 표 y 10~150, 범례 y 172, 단계 상자 y 190~370, 항상 pass 심판 y 382~416.

const W = 460;
const H = 430;
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CK = 'var(--vok)';
const CBAD = 'var(--vbad)';

// 표
const LAB_X = 40;
const LAB_W = 96;
const COL_X = [140, 230, 324];
const COL_W = [86, 86, 76];
const HEAD_Y = 10;
const HEAD_H = 26;
const ROW_Y = [40, 78, 116];
const ROW_H = 34;

const HEADS = [
  {text: '심판 pass', tip: '심판이 pass로 판정한 열입니다.'},
  {text: '심판 fail', tip: '심판이 fail로 판정한 열입니다.'},
  {text: '합계', tip: '사람이 pass 또는 fail을 준 개수의 합입니다. 괄호 안은 20개 중 비율입니다.'},
];
const ROW_LABS = [
  {text: '사람 pass', tip: '사람이 pass로 판정한 16개의 줄입니다.'},
  {text: '사람 fail', tip: '사람이 fail로 판정한 4개의 줄입니다.'},
  {text: '합계', tip: '심판이 pass 또는 fail을 준 개수의 합입니다. 괄호 안은 20개 중 비율입니다.'},
];
// kind: agree 같은 판정, miss 어긋남, sum 합계
const CELLS = [
  [
    {v: '15', kind: 'agree', tip: '사람도 심판도 pass를 준 15개입니다. 같은 판정이라 일치율에 들어갑니다.'},
    {v: '1', kind: 'miss', tip: '사람은 pass, 심판은 fail로 어긋난 1개입니다. 심판이 좋은 답을 놓친 경우입니다.'},
    {v: '16 (0.80)', kind: 'sum', tip: '사람이 20개 중 16개에 pass를 줬습니다. 비율은 16 ÷ 20 = 0.80이고 우연 일치를 구할 때 씁니다.'},
  ],
  [
    {v: '2', kind: 'miss', tip: '사람은 fail, 심판은 pass로 어긋난 2개입니다. 심판이 나쁜 답을 통과시킨 경우입니다.'},
    {v: '2', kind: 'agree', tip: '사람도 심판도 fail을 준 2개입니다. 같은 판정이라 일치율에 들어갑니다.'},
    {v: '4 (0.20)', kind: 'sum', tip: '사람이 fail을 준 4개이고 비율은 0.20입니다.'},
  ],
  [
    {v: '17 (0.85)', kind: 'sum', tip: '심판이 20개 중 17개에 pass를 줬습니다. 비율은 17 ÷ 20 = 0.85입니다.'},
    {v: '3 (0.15)', kind: 'sum', tip: '심판이 fail을 준 3개이고 비율은 0.15입니다.'},
    {v: '20', kind: 'sum', tip: '채점한 전체 개수입니다.'},
  ],
];

// 단계 상자
const ST_X = 20;
const ST_W = 420;
const STEPS = [
  {
    y: 190,
    h: 50,
    color: CK,
    title: '① 실제 일치율',
    titleTip: '같은 판정을 한 개수를 전체로 나눈 값입니다. 식에서는 p_o라고 씁니다.',
    lines: [{t: '같은 판정 (15 + 2) ÷ 20 = 0.85', tip: '표의 초록 칸 두 개를 더해 17개, 전체 20개로 나눕니다.'}],
  },
  {
    y: 248,
    h: 70,
    color: CA,
    title: '② 우연히 겹칠 비율',
    titleTip: '두 판정자가 서로 상관없이 자기 비율대로 pass와 fail을 냈을 때 우연히 같아질 비율입니다. 식에서는 p_e라고 씁니다.',
    lines: [
      {t: '둘 다 pass: 0.80 × 0.85 = 0.68', tip: '사람이 pass를 줄 비율 0.80과 심판이 pass를 줄 비율 0.85를 곱합니다. 표의 파란 칸에서 가져온 값입니다.'},
      {t: '둘 다 fail: 0.20 × 0.15 = 0.03, 합 0.71', tip: '사람의 fail 비율 0.20과 심판의 fail 비율 0.15를 곱하고, 위의 0.68과 더해 우연 일치율 0.71을 얻습니다.'},
    ],
  },
  {
    y: 326,
    h: 50,
    color: CB,
    title: '③ 우연 몫을 뺀 kappa',
    titleTip: 'Cohen\'s kappa입니다. 우연히 맞는 몫을 빼고 남은 일치를 가능한 최대 일치로 나눕니다. 0은 우연 수준, 1은 완전한 일치입니다.',
    lines: [{t: '(0.85 − 0.71) ÷ (1 − 0.71) ≈ 0.48', tip: '분자 0.14는 우연보다 더 맞힌 몫, 분모 0.29는 우연을 빼고 맞힐 수 있는 최대 몫입니다. 0.14 ÷ 0.29 ≈ 0.48입니다.'}],
  },
];

const NOTE_Y = 388;
const NOTE_H = 36;
const TIP_NOTE = '내용과 상관없이 항상 pass만 말하는 심판입니다. 사람이 16개를 pass로 줬으므로 일치율은 0.80이고, 우연 일치율도 같은 0.80이라 kappa가 0이 됩니다.';

const cellStyle = (kind) => {
  if (kind === 'agree') return {fill: tint(CK, 22), stroke: CK, sw: 1.5, bold: true};
  if (kind === 'miss') return {fill: tint(CBAD, 12), stroke: LINE, sw: 1, bold: false};
  return {fill: tint(CA, 10), stroke: LINE, sw: 1, bold: false};
};

export default function LlmJudgeKappaSteps() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="사람 20개와 심판 20개를 비교해 kappa 구하기"
      caption="위 표는 같은 20개를 사람과 심판이 pass 또는 fail로 채점한 결과입니다. 초록 칸은 같은 판정, 붉은 칸은 어긋난 판정이고 파란 칸의 합계에서 각자 pass를 준 비율을 얻습니다. 아래는 ①에서 ③까지 숫자를 넣어 kappa를 얻는 과정입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="사람과 심판의 채점 결과 표. 둘 다 pass 15개, 사람 pass 심판 fail 1개, 사람 fail 심판 pass 2개, 둘 다 fail 2개이고 전체 20개다. 사람은 16개에 pass를 줘 0.80, 심판은 17개에 pass를 줘 0.85다. 실제 일치율은 17을 20으로 나눈 0.85, 우연 일치율은 0.80 곱하기 0.85에 0.20 곱하기 0.15를 더한 0.71이다. kappa는 0.85에서 0.71을 뺀 값을 1에서 0.71을 뺀 값으로 나눈 약 0.48이다. 항상 pass만 말하는 심판은 실제 일치율과 우연 일치율이 모두 0.80이라 kappa가 0이다."
        >
          {/* 표 머리 */}
          {HEADS.map((h, j) => (
            <Panel key={`h-${j}`} x={COL_X[j]} y={HEAD_Y} w={COL_W[j] - 2} h={HEAD_H} rx={5} fill="var(--ifm-color-emphasis-100)" stroke={LINE} sw={1} tip={tipProps(h.tip)}>
              <Lab x={COL_X[j] + (COL_W[j] - 2) / 2} y={HEAD_Y + 17} text={h.text} bold tip={tipProps(h.tip)} />
            </Panel>
          ))}
          {ROW_LABS.map((r, i) => (
            <Panel key={`r-${i}`} x={LAB_X} y={ROW_Y[i]} w={LAB_W - 2} h={ROW_H - 2} rx={5} fill="var(--ifm-color-emphasis-100)" stroke={LINE} sw={1} tip={tipProps(r.tip)}>
              <Lab x={LAB_X + (LAB_W - 2) / 2} y={ROW_Y[i] + 21} text={r.text} bold tip={tipProps(r.tip)} />
            </Panel>
          ))}

          {/* 표 칸 */}
          {CELLS.map((row, i) =>
            row.map((c, j) => {
              const st = cellStyle(c.kind);
              const x = COL_X[j];
              const y = ROW_Y[i];
              return (
                <Panel key={`c-${i}-${j}`} x={x} y={y} w={COL_W[j] - 2} h={ROW_H - 2} rx={5} fill={st.fill} stroke={st.stroke} sw={st.sw} tip={tipProps(c.tip)}>
                  <Lab x={x + (COL_W[j] - 2) / 2} y={y + 21} text={c.v} bold={st.bold} />
                </Panel>
              );
            })
          )}

          {/* 범례 */}
          <rect x={44} y={166} width={10} height={10} rx={2} fill={tint(CK, 22)} stroke={CK} />
          <Lab x={60} y={175} text="같은 판정" small anchor="start" />
          <rect x={136} y={166} width={10} height={10} rx={2} fill={tint(CBAD, 12)} stroke={LINE} />
          <Lab x={152} y={175} text="어긋난 판정" small anchor="start" />
          <rect x={240} y={166} width={10} height={10} rx={2} fill={tint(CA, 10)} stroke={LINE} />
          <Lab x={256} y={175} text="각자 pass를 준 비율" small anchor="start" />

          {/* 단계 */}
          {STEPS.map((st, k) => (
            <g key={`step-${k}`}>
              <rect x={ST_X} y={st.y} width={ST_W} height={st.h} rx={8} fill={SURF} stroke={LINE} strokeWidth={1} />
              <rect x={ST_X} y={st.y} width={6} height={st.h} rx={3} fill={st.color} />
              <Lab x={ST_X + 18} y={st.y + 20} text={st.title} bold anchor="start" tip={tipProps(st.titleTip)} />
              {st.lines.map((ln, m) => (
                <Lab key={`ln-${m}`} x={ST_X + 18} y={st.y + 40 + m * 18} text={ln.t} small anchor="start" tip={tipProps(ln.tip)} />
              ))}
            </g>
          ))}

          {/* 항상 pass 심판 */}
          <Panel x={ST_X} y={NOTE_Y} w={ST_W} h={NOTE_H} fill="none" stroke={MUTED} sw={1} dash="4 3" tip={tipProps(TIP_NOTE)}>
            <Lab x={W / 2} y={NOTE_Y + 22} text="항상 pass만 말하는 심판: 실제 0.80, 우연 0.80이라 kappa 0" small />
          </Panel>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
