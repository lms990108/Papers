import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 영수증 사진 한 장을 (위) 글로 바꿔 언어 모델에 넘길 때와 (아래) 벡터로 넘길 때를 비교하는 정적 그림.
// 같은 질문("도장이 찍혀 있나요?")이 변환이 끝난 뒤에 온다. 글에는 도장이 없어 답하지 못하고, 벡터에는 남아 있어 읽을 수 있다.
// 색: 막힌 쪽은 빨강(--vbad), 되는 쪽은 초록(--vok), 이미지 벡터 칸은 주황(--vb) 농도, 상자는 파랑(--va).
// 좌표: viewBox 460 x 312. 영수증 x 6~106 y 112~234, 위 레인 y 18~150, 구분선 y 160, 아래 레인 y 170~300.

const W = 460;
const H = 312;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 영수증
const R_X = 6;
const R_Y = 112;
const R_W = 100;
const R_H = 122;
const R_CY = R_Y + R_H / 2; // 173

// 레인
const LX = 124; // 레인 왼쪽
const BOX_W = 84;
const BOX_H = 56;
const OUT_X = 232;
const OUT_W = 220;

const UP_Y = 18; // 위 레인 제목 y
const UP_BOX_Y = 30;
const DIV_Y = 162;
const DN_Y = 182; // 아래 레인 제목 y
const DN_BOX_Y = 194;

const QUESTION = "나중에 온 질문: '도장이 찍혀 있나요?'";
const CELLS = [0.7, 0.2, 0.9, 0.45, 0.8, 0.3, 0.6]; // 이미지 벡터 칸의 농도(설명용)

function Txt({x, y, text, tip, size = 13, bold = false, fill, anchor = 'start'}) {
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor={anchor} className={s.t} style={{fontSize: size, fontWeight: bold ? 700 : 500, fill}}>
        {text}
      </text>
      <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} />
    </g>
  );
}

export default function MultimodalTextVsVector() {
  const {tipProps, tipLayer} = useSvgTip();
  const upCy = UP_BOX_Y + BOX_H / 2;
  const dnCy = DN_BOX_Y + BOX_H / 2;
  const cellW = 22;
  const cellH = 30;
  const strip = [];
  CELLS.forEach((v, i) => strip.push({v, x: OUT_X + i * cellW + (i >= 6 ? 22 : 0)}));

  return (
    <Viz
      title="영수증 사진을 글로 바꿔 넘길 때와 벡터로 넘길 때"
      caption="같은 영수증 사진을 위쪽은 OCR이나 캡션 모델로 글로 바꿔서, 아래쪽은 이미지 token 벡터로 바꿔서 언어 모델에 넘깁니다. 변환이 끝난 뒤에 사용자가 영수증에 찍힌 도장을 묻습니다. 품목과 금액, 이미지 token 수는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="영수증 사진 한 장을 두 방식으로 언어 모델에 넘기는 그림. 위쪽은 OCR이나 캡션 모델이 품목과 금액만 글로 옮겨서, 변환 뒤에 온 도장이 찍혔냐는 질문에 글에 없어 답할 수 없다. 아래쪽은 사진을 이미지 token 벡터 여러 개로 바꿔 두어서, 같은 질문에 어텐션이 이미지 token을 직접 읽고 도장을 찾는다."
        >
          <defs>
            <marker id="mtvArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 영수증 사진 */}
          <g {...tipProps('입력인 영수증 사진입니다. 품목, 금액, 합계와 함께 도장(PAID)이 찍혀 있습니다.')}>
            <rect x={R_X} y={R_Y} width={R_W} height={R_H} rx={5} fill={SURF} stroke={MUTED} strokeWidth={1.5} />
            <text x={R_X + R_W / 2} y={R_Y + 18} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              영수증 사진
            </text>
            <line x1={R_X + 8} y1={R_Y + 26} x2={R_X + R_W - 8} y2={R_Y + 26} stroke={LINE} strokeWidth={1} />
            <text x={R_X + 10} y={R_Y + 44} className={s.ts}>
              라떼 4,500
            </text>
            <text x={R_X + 10} y={R_Y + 60} className={s.ts}>
              케이크 6,500
            </text>
            <text x={R_X + 10} y={R_Y + 76} className={s.ts} style={{fontWeight: 700}}>
              합계 11,000
            </text>
            <g transform={`rotate(-12 ${R_X + 58} ${R_Y + 102})`}>
              <circle cx={R_X + 58} cy={R_Y + 102} r={15} fill="none" stroke={BAD} strokeWidth={1.8} strokeDasharray="3 2" />
              <text x={R_X + 58} y={R_Y + 106} textAnchor="middle" style={{fill: BAD, fontSize: 10, fontWeight: 700}}>
                PAID
              </text>
            </g>
          </g>

          {/* 영수증 -> 두 레인 */}
          <path d={`M${R_X + R_W + 1} ${R_CY} H114 V${upCy} H${LX - 2}`} fill="none" stroke={MUTED} strokeWidth={1.5} strokeLinejoin="round" markerEnd="url(#mtvArrow)" />
          <path d={`M114 ${R_CY} V${dnCy} H${LX - 2}`} fill="none" stroke={MUTED} strokeWidth={1.5} strokeLinejoin="round" markerEnd="url(#mtvArrow)" />

          {/* ---------- 위 레인: 글로 바꿔 넘기기 ---------- */}
          <Txt
            x={LX}
            y={UP_Y}
            text="글로 바꿔 넘기기 (OCR·캡션)"
            bold
            tip={tipProps('이미지를 다른 모델로 먼저 글로 바꾸고, 그 글만 언어 모델에 넘기는 방식입니다. 변환은 질문이 오기 전에 끝납니다.')}
          />
          <g {...tipProps('OCR은 보이는 글자를 뽑고, 캡션 모델은 사진을 한 문장으로 설명합니다. 변환할 때는 사용자가 무엇을 물을지 모릅니다.')}>
            <rect x={LX} y={UP_BOX_Y} width={BOX_W} height={BOX_H} rx={8} fill={tint(CA, 12)} stroke={CA} strokeWidth={1.5} />
            <text x={LX + BOX_W / 2} y={upCy - 3} textAnchor="middle" className={s.t}>
              OCR 또는
            </text>
            <text x={LX + BOX_W / 2} y={upCy + 14} textAnchor="middle" className={s.t}>
              캡션 모델
            </text>
            <TipMark x={LX + BOX_W / 2} y={upCy + 14} text="캡션 모델" />
          </g>
          <line x1={LX + BOX_W + 2} y1={upCy} x2={OUT_X - 2} y2={upCy} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#mtvArrow)" />
          <g {...tipProps('변환이 끝난 글입니다. 품목과 금액만 담겨 있고 도장은 글자로 옮겨지지 않았습니다. 언어 모델은 이 글만 받습니다.')}>
            <rect x={OUT_X} y={UP_BOX_Y} width={OUT_W} height={BOX_H} rx={8} fill={SURF} stroke={LINE} strokeWidth={1.5} />
            <text x={OUT_X + 12} y={UP_BOX_Y + 17} className={s.ts}>
              라떼 4,500
            </text>
            <text x={OUT_X + 12} y={UP_BOX_Y + 32} className={s.ts}>
              케이크 6,500
            </text>
            <text x={OUT_X + 12} y={UP_BOX_Y + 47} className={s.ts}>
              합계 11,000
            </text>
            <text x={OUT_X + OUT_W - 10} y={UP_BOX_Y + 47} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>
              (글)
            </text>
          </g>
          <Txt
            x={LX}
            y={116}
            text={QUESTION}
            tip={tipProps('사진을 글로 바꾼 뒤에 들어온 질문입니다. 변환하는 시점에는 이런 질문이 올지 알 수 없었습니다.')}
          />
          <Txt
            x={LX}
            y={138}
            text="→ 글에 도장이 없어 답할 수 없습니다"
            bold
            fill={BAD}
            tip={tipProps('언어 모델이 읽을 수 있는 것은 위 글 세 줄뿐입니다. 글로 옮기지 않은 세부는 다시 볼 방법이 없습니다.')}
          />

          <line x1={LX - 4} y1={DIV_Y} x2={W - 8} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 레인: 벡터로 넘기기 ---------- */}
          <Txt
            x={LX}
            y={DN_Y}
            text="벡터로 넘기기 (멀티모달)"
            bold
            tip={tipProps('이미지를 글이 아니라 벡터 여러 개로 바꿔 글 token과 같은 줄에 세우는 방식입니다. 질문이 온 뒤에도 이미지 벡터가 남아 있습니다.')}
          />
          <g {...tipProps('vision encoder가 이미지를 조각 단위 벡터로 바꾸고, projector가 그 길이를 언어 모델이 받는 길이에 맞춥니다.')}>
            <rect x={LX} y={DN_BOX_Y} width={BOX_W} height={BOX_H} rx={8} fill={tint(CA, 12)} stroke={CA} strokeWidth={1.5} />
            <text x={LX + BOX_W / 2} y={dnCy - 3} textAnchor="middle" className={s.t}>
              encoder +
            </text>
            <text x={LX + BOX_W / 2} y={dnCy + 14} textAnchor="middle" className={s.t}>
              projector
            </text>
            <TipMark x={LX + BOX_W / 2} y={dnCy + 14} text="projector" />
          </g>
          <line x1={LX + BOX_W + 2} y1={dnCy} x2={OUT_X - 2} y2={dnCy} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#mtvArrow)" />
          <g {...tipProps('이미지 token 벡터입니다. 칸 하나가 벡터 하나이고, 색이 진할수록 값이 큰 칸이 많다는 뜻으로 그린 설명용 표시입니다. 영수증의 글자와 도장 모양이 이 벡터들에 담겨 있습니다.')}>
            {strip.map((c, i) => (
              <rect key={i} x={c.x} y={dnCy - cellH / 2} width={cellW - 2} height={cellH} rx={3} fill={tint(CB, 12 + c.v * 55)} stroke={CB} strokeWidth={1} />
            ))}
            <text x={OUT_X + 6 * cellW + 4} y={dnCy + 5} className={s.t}>
              …
            </text>
          </g>
          <Txt
            x={OUT_X}
            y={dnCy + cellH / 2 + 17}
            text="이미지 token 576개 (예)"
            size={11.5}
            tip={tipProps('이미지 한 장이 벡터 576개로 바뀐 예입니다. 개수는 모델과 해상도마다 다릅니다.')}
          />
          <Txt
            x={LX}
            y={284}
            text={QUESTION}
            tip={tipProps('이미지를 넘긴 뒤에 들어온 같은 질문입니다. 글 token으로 이미지 token 옆에 서서 한 줄로 읽힙니다.')}
          />
          <Txt
            x={LX}
            y={304}
            text="→ 어텐션이 이미지 token을 읽어 도장을 찾습니다"
            bold
            size={12.5}
            fill={OK}
            tip={tipProps('언어 모델이 질문을 읽으면서 어텐션으로 이미지 token 벡터를 직접 훑습니다. 변환 때 버려진 세부가 없어서 PAID 도장을 찾아볼 수 있습니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
