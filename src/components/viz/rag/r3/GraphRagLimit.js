import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 코퍼스 전체를 묻는 질문에 벡터 RAG가 왜 부족한지 보여 주는 정적 그림.
// 위: 청크 1,700개(칸 하나 = 청크 하나)에서 질문과 닮은 k=10개만 뽑힌 모습. 가운데: 뽑힌 청크 세 개의 내용(설명용 예).
// 아래: 본 분량(10 x 600 = 6,000 token)과 코퍼스 전체(100만 token)의 비교.
// 좌표: viewBox 460 x 438. 칸 격자는 85열 x 20행, 칸 피치 4.5(폭 382.5), x 38.75부터 y 74부터.

const W = 460;
const H = 438;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = 85;
const ROWS = 20; // 85 x 20 = 1,700
const PITCH = 4.5;
const GRID_W = COLS * PITCH;
const GRID_H = ROWS * PITCH;
const GRID_X = (W - GRID_W) / 2;
const GRID_Y = 74;
// 질문과 닮아 뽑힌 청크 10개의 자리(0부터 센 번호). 설명용으로 흩어 놓았다.
const PICKED = [52, 211, 389, 604, 777, 902, 1130, 1288, 1445, 1633];

const CARD_Y = 238;
const CARD_W = 140;
const CARD_H = 56;
const CARD_X = [12, 160, 308];
const CARDS = [
  {lines: [['…', '주요', ' 거래처 목록은'], ['부록 2에 있습니다…']], tip: '뽑힌 청크의 예입니다. "주요"라는 말이 들어 있어서 질문과 닮은 것으로 점수가 매겨졌지만, 문서 모음 전체의 주제를 말하는 글은 아닙니다.'},
  {lines: [['…이 ', '주제', '는 4장에서'], ['다시 다룹니다…']], tip: '뽑힌 청크의 예입니다. "주제"라는 말이 우연히 겹쳤을 뿐, 전체의 주제가 무엇인지는 말하지 않습니다.'},
  {lines: [['…고객 ', '주요', ' 문의 채널은'], ['전화와 채팅입니다…']], tip: '뽑힌 청크의 예입니다. 질문의 표현과 우연히 가까운 조각이라 뽑혔을 뿐입니다.'},
];

const BAR_X = 12;
const BAR_W = 436;
const BAR_Y = 352;
const BAR_H = 18;

const TIP_QUESTION = '문서 모음 전체를 훑어야 답할 수 있는 질문입니다. 어느 한 청크에도 "주요 주제"가 적혀 있지 않아서, 질문과 닮은 청크를 찾는 방식으로는 답을 찾지 못합니다.';
const TIP_GRID = '청크 1,700개입니다. 칸 하나가 청크 하나이고, 코퍼스가 100만 token이고 청크가 600 token일 때 1,000,000 ÷ 600 ≈ 1,700개입니다(오버랩은 무시).';
const TIP_PICKED = '질문과 닮은 순으로 뽑힌 상위 10개(k=10) 중 하나입니다. 이 10개만 prompt에 들어가고 나머지 1,690개는 읽지 못합니다.';
const TIP_CHUNK_HEAD = '벡터 검색은 질문과 닮은 청크 k개를 가져옵니다. 이 질문에는 닮은 청크가 따로 없어서, 상위 k개는 표현이 우연히 가까운 조각일 뿐입니다.';
const TIP_VERDICT = '주황 글자가 질문과 겹친 단어입니다. 겹친 단어가 있다고 해서 문서 모음의 주제를 말하는 청크는 아닙니다.';
const TIP_SEEN = 'k=10으로 본 분량입니다. 청크 10개 × 600 token = 6,000 token으로, 100만 token의 0.6%입니다.';
const TIP_ALL = '코퍼스 전체의 분량입니다. 청크 1,700개 × 600 token ≈ 100만 token이라서 한 번에 넣기도 어렵고, 호출마다 비용이 큽니다.';

export default function GraphRagLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  const cellXY = (idx) => [GRID_X + (idx % COLS) * PITCH, GRID_Y + Math.floor(idx / COLS) * PITCH];
  const seenW = Math.max(2, (6000 / 1000000) * BAR_W);

  return (
    <Viz
      title="코퍼스 전체를 묻는 질문에 벡터 RAG가 보는 것"
      caption="청크 1,700개는 코퍼스 100만 token을 600 token씩 자른 개수이고, 뽑힌 청크의 위치와 내용은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="질문 이 문서 모음의 주요 주제는 무엇인가요에 벡터 RAG가 청크 1,700개 중 질문과 닮은 10개만 뽑는 모습. 뽑힌 청크는 주요나 주제라는 단어가 우연히 겹친 조각일 뿐 전체 주제를 말하지 않는다. 본 분량은 6,000 token으로 코퍼스 100만 token의 0.6퍼센트이다."
        >
          <defs>
            <pattern id="grlDots" width={PITCH} height={PITCH} patternUnits="userSpaceOnUse" x={GRID_X} y={GRID_Y}>
              <rect x={0.5} y={0.5} width={PITCH - 1} height={PITCH - 1} rx={0.6} fill="var(--ifm-color-emphasis-400)" />
            </pattern>
          </defs>

          {/* 질문 */}
          <g {...tipProps(TIP_QUESTION)}>
            <rect x={12} y={6} width={W - 24} height={28} rx={14} fill={SURF} stroke={LINE} strokeWidth={1.5} />
            <text x={W / 2} y={24} textAnchor="middle" className={s.t}>
              질문: 이 문서 모음의 주요 주제는 무엇인가요?
            </text>
            <TipMark x={W / 2} y={24} text="질문: 이 문서 모음의 주요 주제는 무엇인가요?" />
          </g>

          {/* 칸 격자 */}
          <text x={12} y={58} className={s.t} style={{fontWeight: 700}}>
            청크 1,700개 중 질문과 닮은 10개
          </text>
          <text x={W - 12} y={58} textAnchor="end" className={s.ts}>
            칸 하나 = 청크 하나
          </text>
          <g {...tipProps(TIP_GRID)}>
            <rect x={GRID_X} y={GRID_Y} width={GRID_W} height={GRID_H} fill="url(#grlDots)" />
            <rect x={GRID_X - 2} y={GRID_Y - 2} width={GRID_W + 4} height={GRID_H + 4} rx={3} fill="none" stroke={LINE} strokeWidth={1} pointerEvents="all" />
          </g>
          {PICKED.map((idx) => {
            const [x, y] = cellXY(idx);
            return (
              <g key={`pk-${idx}`} {...tipProps(TIP_PICKED)}>
                <rect x={x - 2.5} y={y - 2.5} width={PITCH + 5} height={PITCH + 5} rx={1.5} fill="var(--vb)" stroke={SURF} strokeWidth={1.5} />
                <rect x={x - 6} y={y - 6} width={PITCH + 12} height={PITCH + 12} fill="transparent" />
              </g>
            );
          })}
          <g {...tipProps(TIP_PICKED)}>
            <rect x={GRID_X} y={GRID_Y + GRID_H + 10} width={9} height={9} rx={2} fill="var(--vb)" />
            <text x={GRID_X + 15} y={GRID_Y + GRID_H + 18.5} className={s.ts}>
              뽑힌 청크 (k=10)
            </text>
            <TipMark x={GRID_X + 15} y={GRID_Y + GRID_H + 18.5} text="뽑힌 청크 (k=10)" size={11.5} anchor="start" />
          </g>
          <g {...tipProps(TIP_GRID)}>
            <rect x={GRID_X + 128} y={GRID_Y + GRID_H + 10} width={9} height={9} rx={2} fill="var(--ifm-color-emphasis-400)" />
            <text x={GRID_X + 143} y={GRID_Y + GRID_H + 18.5} className={s.ts}>
              읽지 못한 청크 1,690개
            </text>
            <TipMark x={GRID_X + 143} y={GRID_Y + GRID_H + 18.5} text="읽지 못한 청크 1,690개" size={11.5} anchor="start" />
          </g>

          {/* 뽑힌 청크의 내용 */}
          <g {...tipProps(TIP_CHUNK_HEAD)}>
            <text x={12} y={CARD_Y - 12} className={s.t} style={{fontWeight: 700}}>
              뽑힌 청크가 말하는 것
            </text>
            <TipMark x={12} y={CARD_Y - 12} text="뽑힌 청크가 말하는 것" bold anchor="start" />
          </g>
          {CARDS.map((c, i) => (
            <g key={`card-${i}`} {...tipProps(c.tip)}>
              <rect x={CARD_X[i]} y={CARD_Y} width={CARD_W} height={CARD_H} rx={8} fill={SURF} stroke={LINE} strokeWidth={1.5} />
              {c.lines.map((parts, li) => (
                <text key={`l-${li}`} x={CARD_X[i] + 10} y={CARD_Y + 22 + li * 18} className={s.t} style={{fontSize: 12}}>
                  {parts.map((p, pi) =>
                    pi === 1 ? (
                      <tspan key={pi} style={{fill: 'var(--vb)', fontWeight: 700}}>
                        {p}
                      </tspan>
                    ) : (
                      <tspan key={pi}>{p}</tspan>
                    ),
                  )}
                </text>
              ))}
            </g>
          ))}
          <g {...tipProps(TIP_VERDICT)}>
            <text x={12} y={CARD_Y + CARD_H + 20} className={s.ts}>
              <tspan style={{fill: 'var(--vb)', fontWeight: 700}}>주황 글자</tspan>
              <tspan>가 질문과 우연히 겹친 단어일 뿐, 전체 주제를 말하는 청크는 없습니다</tspan>
            </text>
            <TipMark x={12} y={CARD_Y + CARD_H + 20} text="주황 글자가 질문과 우연히 겹친 단어일 뿐, 전체 주제를 말하는 청크는 없습니다" size={11.5} anchor="start" />
          </g>

          {/* 본 분량 */}
          <text x={12} y={BAR_Y - 12} className={s.t} style={{fontWeight: 700}}>
            읽은 분량 (코퍼스 100만 token 기준)
          </text>
          <g {...tipProps(TIP_SEEN)}>
            <text x={BAR_X} y={BAR_Y + 8} className={s.ts}>
              k=10으로 본 분량
            </text>
            <TipMark x={BAR_X} y={BAR_Y + 8} text="k=10으로 본 분량" size={11.5} anchor="start" />
            <rect x={BAR_X} y={BAR_Y + 14} width={BAR_W} height={BAR_H} rx={4} fill="var(--ifm-color-emphasis-100)" stroke={LINE} strokeWidth={1} />
            <rect x={BAR_X} y={BAR_Y + 14} width={seenW} height={BAR_H} fill="var(--vb)" />
            <text x={BAR_X + seenW + 8} y={BAR_Y + 27.5} className={s.t} style={{fontVariantNumeric: 'tabular-nums'}}>
              6,000 token (0.6%)
            </text>
          </g>
          <g {...tipProps(TIP_ALL)}>
            <text x={BAR_X} y={BAR_Y + 52} className={s.ts}>
              전체를 prompt에 넣으면
            </text>
            <TipMark x={BAR_X} y={BAR_Y + 52} text="전체를 prompt에 넣으면" size={11.5} anchor="start" />
            <rect x={BAR_X} y={BAR_Y + 60} width={BAR_W} height={BAR_H} rx={4} fill={tint('var(--vb)', 30)} stroke="var(--vb)" strokeWidth={1.5} />
            <text x={BAR_X + BAR_W / 2} y={BAR_Y + 73.5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              1,000,000 token
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
