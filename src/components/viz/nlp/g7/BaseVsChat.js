import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 질문 "프랑스의 수도는?"을 사전 학습만 마친 base 모델과 post-training을 마친 모델에 넣었을 때의 차이를 보여 주는 정적 그림.
// 가운데 띠는 post-training의 세 방법(SFT, 선호 학습, 보상 학습). base 모델의 출력은 본문의 예(질문을 이어 씀)와 같다.
// 좌표: viewBox 460 x 276. 위 행 y 30~74, 주석 y 92, 띠 제목 y 118 / 상자 y 126~158, 아래 행 y 196~240, 주석 y 260.

const W = 460;
const H = 276;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const P_X = 10;
const P_W = 120;
const M_X = 156;
const M_W = 96;
const O_X = 278;
const O_W = 172;
const ROW_H = 44;
const A_Y = 30;
const B_Y = 196;

const STEPS = [
  {name: 'SFT', sub: '답하는 형식', tip: 'SFT는 질문과 답의 짝으로 한 번 더 학습해 답하는 형식을 익히게 합니다.'},
  {name: '선호 학습', sub: '더 나은 쪽으로 기움', tip: '선호 학습은 같은 질문의 두 답 중 사람이 고른 쪽으로 모델을 기울입니다. DPO와 RLHF가 여기에 들어갑니다.'},
  {name: '보상 학습', sub: '검산 가능한 과제', tip: '보상 학습은 수학 문제나 코드 테스트처럼 정답을 기계가 검산할 수 있을 때 그 결과를 보상으로 씁니다.'},
];
const ST_W = 136;
const ST_X = [10, 162, 314];
const ST_Y = 126;
const ST_H = 34;

function Box({x, y, w, h, lines, fill, stroke, sw = 1.5, tip, textFill}) {
  const gap = 16;
  const first = y + h / 2 + 4.5 - ((lines.length - 1) * gap) / 2;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      {lines.map((l, i) => {
        const by = first + i * gap;
        return (
          <g key={`${l.text}-${i}`}>
            <text x={x + w / 2} y={by} textAnchor="middle" className={l.small ? s.ts : s.t} style={{fontWeight: l.bold ? 700 : 400, fill: l.fill || textFill}}>
              {l.text}
            </text>
            {tip ? <TipMark x={x + w / 2} y={by} text={l.text} size={l.small ? 11.5 : 13} bold={l.bold} /> : null}
          </g>
        );
      })}
    </g>
  );
}

function Note({x, y, text, color, tip}) {
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: color}}>
        {text}
      </text>
      <TipMark x={x} y={y} text={text} size={11.5} bold />
    </g>
  );
}

export default function BaseVsChat() {
  const {tipProps, tipLayer} = useSvgTip();
  const arrow = (x1, x2, y) => <line x1={x1} y1={y} x2={x2} y2={y} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#bvcArrow)" />;
  const promptTip = '모델에 넣는 질문(prompt)입니다. 위아래 모델에 똑같은 글을 넣습니다.';

  return (
    <Viz
      title="사전 학습만 한 모델과 post-training을 마친 모델에 같은 질문을 넣으면"
      caption="위: 사전 학습만 마친 base 모델은 질문 뒤에 올 만한 글을 이어 씁니다. 가운데: post-training의 세 방법이 같은 모델을 한 번 더 학습합니다. 아래: 같은 질문에 답으로 이어 씁니다. 출력은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 프랑스의 수도는 이라는 질문을 사전 학습만 마친 base 모델에 넣으면 답이 아니라 독일의 수도는, 이탈리아의 수도는 이라는 질문이 이어 써지는 모습이다. 가운데는 같은 모델을 SFT, 선호 학습, 보상 학습으로 한 번 더 학습하는 post-training의 세 방법이다. 아래 그림은 post-training을 마친 모델에 같은 질문을 넣으면 파리입니다라고 답하는 모습이다."
        >
          <defs>
            <marker id="bvcArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위: base 모델 ---------- */}
          <Box x={P_X} y={A_Y} w={P_W} h={ROW_H} lines={[{text: '프랑스의 수도는?', bold: true}]} fill={tint('var(--vc)', 10)} stroke="var(--vc)" tip={tipProps(promptTip)} />
          {arrow(P_X + P_W + 1, M_X - 1, A_Y + ROW_H / 2)}
          <Box
            x={M_X}
            y={A_Y}
            w={M_W}
            h={ROW_H}
            lines={[{text: 'base 모델', bold: true}, {text: '사전 학습만', small: true}]}
            fill={tint('var(--ifm-color-emphasis-500)', 14)}
            stroke="var(--ifm-color-emphasis-500)"
            tip={tipProps('다음 token 맞히기로 사전 학습만 마친 모델입니다. 글을 이어 쓸 뿐 질문에 답하는 형식은 모릅니다.')}
          />
          {arrow(M_X + M_W + 1, O_X - 1, A_Y + ROW_H / 2)}
          <Box
            x={O_X}
            y={A_Y}
            w={O_W}
            h={ROW_H}
            lines={[{text: '독일의 수도는?'}, {text: '이탈리아의 수도는?'}]}
            fill={tint('var(--vbad)', 10)}
            stroke="var(--vbad)"
            tip={tipProps('base 모델이 질문 뒤에 이어 쓴 글입니다. 학습한 글에는 질문 뒤에 또 다른 질문이 오는 경우가 흔해서 그 모양을 따릅니다.')}
          />
          <Note x={O_X + O_W / 2} y={A_Y + ROW_H + 18} text="답이 아니라 질문을 이어 씀" color="var(--vbad)" tip={tipProps('사전 학습의 목표는 다음 token 맞히기라서 지시를 따르는 법은 들어 있지 않습니다.')} />

          {/* ---------- 가운데: post-training ---------- */}
          <line x1={M_X + M_W / 2} y1={A_Y + ROW_H + 2} x2={M_X + M_W / 2} y2={ST_Y - 24} stroke={MUTED} strokeWidth={1.5} />
          <g {...tipProps('사전 학습이 끝난 같은 모델을 한 번 더 학습하는 단계입니다. 처음부터 배우는 것이 아니라서 데이터 양이 사전 학습보다 훨씬 적습니다.')}>
            <text x={CX} y={ST_Y - 8} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              post-training: 같은 모델을 한 번 더 학습
            </text>
            <TipMark x={CX} y={ST_Y - 8} text="post-training: 같은 모델을 한 번 더 학습" size={11.5} bold />
          </g>
          {STEPS.map((st, i) => (
            <g key={st.name}>
              <Box
                x={ST_X[i]}
                y={ST_Y}
                w={ST_W}
                h={ST_H + 4}
                lines={[{text: st.name, bold: true}, {text: st.sub, small: true}]}
                fill={tint('var(--vb)', 12)}
                stroke="var(--vb)"
                tip={tipProps(st.tip)}
              />
              {i < STEPS.length - 1 ? arrow(ST_X[i] + ST_W + 1, ST_X[i + 1] - 1, ST_Y + (ST_H + 4) / 2) : null}
            </g>
          ))}
          <line x1={M_X + M_W / 2} y1={ST_Y + ST_H + 4 + 2} x2={M_X + M_W / 2} y2={B_Y - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#bvcArrow)" />

          {/* ---------- 아래: post-training을 마친 모델 ---------- */}
          <Box x={P_X} y={B_Y} w={P_W} h={ROW_H} lines={[{text: '프랑스의 수도는?', bold: true}]} fill={tint('var(--vc)', 10)} stroke="var(--vc)" tip={tipProps(promptTip)} />
          {arrow(P_X + P_W + 1, M_X - 1, B_Y + ROW_H / 2)}
          <Box
            x={M_X}
            y={B_Y}
            w={M_W}
            h={ROW_H}
            lines={[{text: 'post-training', small: true, bold: true}, {text: '마친 모델', bold: true}]}
            fill={tint('var(--va)', 18)}
            stroke="var(--va)"
            sw={2.5}
            tip={tipProps('base 모델에 post-training을 거친 모델입니다. chat, instruct, reasoning 모델이 이렇게 만들어집니다.')}
          />
          {arrow(M_X + M_W + 1, O_X - 1, B_Y + ROW_H / 2)}
          <Box
            x={O_X}
            y={B_Y}
            w={O_W}
            h={ROW_H}
            lines={[{text: '파리입니다.', bold: true}]}
            fill={tint('var(--vok)', 14)}
            stroke="var(--vok)"
            tip={tipProps('post-training을 마친 모델이 이어 쓴 글입니다. 질문 뒤에 답을 씁니다.')}
          />
          <Note x={O_X + O_W / 2} y={B_Y + ROW_H + 18} text="질문에 답하는 형식으로 씀" color="var(--vok)" tip={tipProps('답하는 형식은 SFT에서, 더 나은 답의 방향은 선호 학습에서 배웁니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
