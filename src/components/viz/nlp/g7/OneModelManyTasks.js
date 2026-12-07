import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 예전 방식(과제마다 레이블 데이터와 모델을 따로)과 LLM(모든 과제를 prompt 뒤에 이어 쓰기)을 한 장에 비교하는 정적 그림.
// 같은 입력 문장 "오늘 날씨 좋다"를 세 과제(번역, 감정 분류, JSON 추출)에 넣는다.
// 좌표: viewBox 460 x 460. 위 패널 y 0~176(행 y 48, 90, 132), 구분선 y 186, 아래 패널 y 204부터(행 y 234, 288, 342), 학습 상자 y 416~448.

const W = 460;
const H = 460;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 위 패널 열
const A_ROW_Y = [48, 90, 132];
const A_H = 34;
const D_X = 10;
const D_W = 120;
const M_X = 150;
const M_W = 88;
const O_X = 266;
const O_W = 184;

// 아래 패널 열
const B_ROW_Y = [234, 288, 342];
const B_H = 46;
const P_X = 10;
const P_W = 228;
const L_X = 262;
const L_W = 68;
const L_Y = 234;
const L_H = B_ROW_Y[2] + B_H - L_Y;
const R_X = 346;
const R_W = 104;

const OLD = [
  {
    data: '한-영 문장 쌍',
    model: '번역 모델',
    out: 'The weather is nice today.',
    dataTip: '번역 모델을 학습하려고 모은 데이터입니다. 한국어 문장과 사람이 번역한 영어 문장이 짝으로 들어 있습니다.',
    modelTip: '번역만 하도록 학습한 모델입니다. 이 모델에 감정 분류를 시킬 수는 없습니다.',
    outTip: '번역 모델에 "오늘 날씨 좋다"를 넣으면 영어 문장이 나옵니다.',
  },
  {
    data: '문장 + 감정 표시',
    model: '분류 모델',
    out: '긍정',
    dataTip: '분류 모델을 학습하려고 모은 데이터입니다. 문장마다 사람이 긍정 또는 부정 표시를 붙였습니다.',
    modelTip: '감정 분류만 하도록 학습한 모델입니다. 번역은 하지 못합니다.',
    outTip: '분류 모델에 같은 문장을 넣으면 긍정이라는 레이블 하나가 나옵니다.',
  },
  {
    data: '문장 + JSON 정답',
    model: '추출 모델',
    out: '{"날씨": "좋다"}',
    dataTip: '추출 모델을 학습하려고 모은 데이터입니다. 문장마다 사람이 JSON 정답을 써 두었습니다.',
    modelTip: 'JSON 추출만 하도록 학습한 모델입니다. 과제가 하나 늘면 이런 모델과 데이터도 하나 늘어납니다.',
    outTip: '추출 모델에 같은 문장을 넣으면 날씨를 뽑은 JSON이 나옵니다.',
  },
];

const NEW = [
  {
    ask: '다음 문장을 영어로 번역해 줘.',
    outLines: ['The weather is', 'nice today.'],
    outSmall: true,
    askTip: '번역을 시키는 지시 문장입니다. 과제를 바꾸려면 이 문장만 바꾸면 됩니다.',
    outTip: 'LLM이 prompt 뒤에 이어 쓴 글이 번역입니다.',
  },
  {
    ask: '긍정인지 부정인지 답해 줘.',
    outLines: ['긍정'],
    askTip: '분류를 시키는 지시 문장입니다. 모델도 데이터도 그대로이고 문장만 다릅니다.',
    outTip: 'LLM이 prompt 뒤에 이어 쓴 글이 분류 결과입니다.',
  },
  {
    ask: '날씨를 JSON으로 뽑아 줘.',
    outLines: ['{"날씨":"좋다"}'],
    outSmall: true,
    askTip: '추출을 시키는 지시 문장입니다. 출력 형식도 지시 문장에 적습니다.',
    outTip: 'LLM이 prompt 뒤에 이어 쓴 글이 JSON입니다.',
  },
];

const SENTENCE = '오늘 날씨 좋다.';

// lines: [{text, small, bold, fill, mark}]. tip이 있으면 상자 전체가 hover 대상이 되고 mark인 줄 밑에 점선이 붙는다.
function Box({x, y, w, h, lines, fill, stroke, sw = 1.5, tip}) {
  const gap = 15;
  const first = y + h / 2 + 4 - ((lines.length - 1) * gap) / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      {lines.map((l, i) => {
        const by = first + i * gap;
        return (
          <g key={`${l.text}-${i}`}>
            <text x={x + w / 2} y={by} textAnchor="middle" className={l.small ? s.ts : s.t} style={{fontWeight: l.bold ? 700 : 400, fill: l.fill}}>
              {l.text}
            </text>
            {tip && l.mark ? <TipMark x={x + w / 2} y={by} text={l.text} size={l.small ? 11.5 : 13} bold={l.bold} /> : null}
          </g>
        );
      })}
    </g>
  );
}

function Head({x, y, text, tip, anchor = 'middle'}) {
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor={anchor} className={s.ts} style={{fontWeight: 700}}>
        {text}
      </text>
      <TipMark x={x} y={y} text={text} size={11.5} bold anchor={anchor} />
    </g>
  );
}

function Arrow({x1, x2, y}) {
  return <line x1={x1} y1={y} x2={x2} y2={y} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#omtArrow)" />;
}

export default function OneModelManyTasks() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="과제마다 따로 만든 모델과, 이어 쓰기 하나로 푸는 LLM"
      caption="위: 예전에는 과제마다 레이블 데이터를 모아 모델을 따로 학습했습니다. 아래: LLM은 모델 하나에 과제를 말하는 지시 문장을 prompt 앞에 쓰고, 이어 쓴 글을 결과로 씁니다. 두 쪽 모두 같은 문장 '오늘 날씨 좋다'를 처리합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 번역, 감정 분류, JSON 추출마다 레이블 데이터와 전용 모델이 따로 있고 같은 문장 오늘 날씨 좋다를 넣으면 각각 영어 문장, 긍정, JSON이 나오는 모습이다. 아래 그림은 모델 하나(LLM)에 번역, 분류, 추출을 시키는 지시 문장과 오늘 날씨 좋다를 prompt로 넣으면 모델이 이어 쓴 글이 같은 결과가 되는 모습이다. 이 LLM은 레이블 없는 방대한 글에서 다음 token을 맞히도록 한 번 학습한 것이다."
        >
          <defs>
            <marker id="omtArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 과제마다 따로 ---------- */}
          <text x={CX} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            예전: 과제마다 데이터와 모델을 따로
          </text>
          <Head x={D_X + D_W / 2} y={40} text="레이블 데이터" tip={tipProps('레이블은 입력마다 사람이 붙여 둔 정답입니다. 번역이면 영어 문장, 분류이면 긍정이나 부정, 추출이면 JSON입니다.')} />
          <Head x={M_X + M_W / 2} y={40} text="전용 모델" tip={tipProps('한 과제만 하도록 학습한 모델입니다. 번역 모델에 감정 분류를 시킬 수는 없습니다.')} />
          <Head x={O_X + O_W / 2} y={40} text={'\'오늘 날씨 좋다\'의 출력'} tip={tipProps('같은 문장 "오늘 날씨 좋다"를 과제마다 다른 모델에 넣었을 때 나오는 결과입니다.')} />
          {OLD.map((r, i) => {
            const y = A_ROW_Y[i];
            const cy = y + A_H / 2;
            return (
              <g key={`old-${r.model}`}>
                <Box x={D_X} y={y} w={D_W} h={A_H} lines={[{text: r.data, small: true, mark: true}]} fill={tint('var(--ifm-color-emphasis-500)', 12)} stroke="var(--ifm-color-emphasis-500)" tip={tipProps(r.dataTip)} />
                <Arrow x1={D_X + D_W + 1} x2={M_X - 1} y={cy} />
                <Box x={M_X} y={y} w={M_W} h={A_H} lines={[{text: r.model, mark: true}]} fill={tint('var(--vb)', 16)} stroke="var(--vb)" tip={tipProps(r.modelTip)} />
                <Arrow x1={M_X + M_W + 1} x2={O_X - 1} y={cy} />
                <Box x={O_X} y={y} w={O_W} h={A_H} lines={[{text: r.out, small: true, bold: true, mark: true}]} fill={tint('var(--vok)', 12)} stroke="var(--vok)" tip={tipProps(r.outTip)} />
              </g>
            );
          })}
          <text x={CX} y={181} textAnchor="middle" className={s.ts}>
            과제가 하나 늘면 데이터 모으기와 모델 학습을 처음부터 다시 합니다
          </text>

          <line x1={16} y1={191} x2={W - 16} y2={191} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 모델 하나, 이어 쓰기 ---------- */}
          <text x={CX} y={206} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            LLM: 모델 하나에 prompt를 바꿔 넣고 이어 쓰기
          </text>
          <Head x={P_X + P_W / 2} y={226} text="prompt (지시 문장 + 처리할 문장)" tip={tipProps('prompt는 모델에 넣는 글입니다. 앞줄은 무엇을 할지 말하는 지시 문장이고, 뒷줄은 처리할 문장입니다.')} />
          <Head x={R_X + R_W / 2} y={226} text="이어 쓴 글" tip={tipProps('모델이 prompt 뒤에 이어서 쓴 글입니다. 이 글이 곧 과제의 결과입니다.')} />

          {NEW.map((r, i) => {
            const y = B_ROW_Y[i];
            const cy = y + B_H / 2;
            return (
              <g key={`new-${i}`}>
                <Box
                  x={P_X}
                  y={y}
                  w={P_W}
                  h={B_H}
                  lines={[
                    {text: r.ask, small: true, fill: 'var(--vc)', bold: true, mark: true},
                    {text: SENTENCE},
                  ]}
                  fill={tint('var(--vc)', 10)}
                  stroke="var(--vc)"
                  tip={tipProps(r.askTip)}
                />
                <Arrow x1={P_X + P_W + 1} x2={L_X - 1} y={cy} />
                <Arrow x1={L_X + L_W + 1} x2={R_X - 1} y={cy} />
                <Box
                  x={R_X}
                  y={y}
                  w={R_W}
                  h={B_H}
                  lines={r.outLines.map((t, k) => ({text: t, small: r.outSmall, bold: true, mark: k === 0}))}
                  fill={tint('var(--vok)', 12)}
                  stroke="var(--vok)"
                  tip={tipProps(r.outTip)}
                />
              </g>
            );
          })}

          <Box
            x={L_X}
            y={L_Y}
            w={L_W}
            h={L_H}
            lines={[{text: 'LLM', bold: true, mark: true}, {text: '하나', small: true}]}
            fill={tint('var(--va)', 18)}
            stroke="var(--va)"
            sw={2.5}
            tip={tipProps('세 과제를 모두 맡는 같은 모델입니다. 과제가 바뀌어도 모델과 가중치는 그대로이고 prompt만 달라집니다.')}
          />

          {/* 학습: 한 번 */}
          <line x1={L_X + L_W / 2} y1={416} x2={L_X + L_W / 2} y2={L_Y + L_H + 3} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#omtArrow)" />
          <Box
            x={10}
            y={416}
            w={W - 20}
            h={32}
            lines={[{text: '학습은 한 번: 레이블 없는 방대한 글에서 다음 token 맞히기', small: true, mark: true}]}
            fill={tint('var(--ifm-color-emphasis-500)', 10)}
            stroke="var(--ifm-color-emphasis-500)"
            sw={1.2}
            tip={tipProps('글 자체가 정답을 갖고 있어서 사람이 레이블을 달 필요가 없습니다. "오늘 날씨" 다음에 올 token을 맞히는 식입니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
