import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 경쟁사 세 곳의 가격을 조사할 때, 에이전트 하나가 검색 결과 30,000 token을 모두 안는 경우(위)와
// 하위 에이전트 셋이 각자 10,000 token을 읽고 요약 500 token씩만 주 에이전트에 올리는 경우(아래)를 비교하는 정적 그림.
// 막대 폭은 token에 비례한다(30,000 token = 400px). 색: 검색 결과 주황(--vb), 요약 초록(--vok).
// 좌표: viewBox 460 x 308. 위 패널 y 0~112, 구분선 y 120, 아래 패널 y 128부터.

const W = 460;
const H = 308;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COMPANIES = ['A사', 'B사', 'C사'];
const SEARCH = 10000; // 검색 결과 한 건
const SUMMARY = 500; // 하위 에이전트가 돌려주는 요약

const PX_PER_TOKEN = 400 / 30000;
const BAR_X = 30;
const BAR_H = 30;
const SEARCH_W = SEARCH * PX_PER_TOKEN; // 133.3
const SUM_W = SUMMARY * PX_PER_TOKEN; // 6.7

// 위 패널
const T_TITLE_Y = 18;
const T_BAR_Y = 52;
const T_LABEL_Y = 46;
const T_SUM_Y = 102;
const DIV_Y = 120;

// 아래 패널
const B_TITLE_Y = 142;
const B_LEAD_LABEL_Y = 166;
const B_LEAD_Y = 172;
const B_JOIN_Y = 218; // 요약이 모이는 가로선
const B_SUB_Y = 230;
const B_SUB_LABEL_Y = 276;
const B_NOTE_Y = 298;

const fmt = (n) => n.toLocaleString('en-US');
const subX = (i) => BAR_X + i * (SEARCH_W + 8); // 아래: 하위 에이전트 막대 사이는 띄움
const topX = (i) => BAR_X + i * SEARCH_W; // 위: 한 context라서 이어 붙임

export default function MultiAgentContextSplit() {
  const {tipProps, tipLayer} = useSvgTip();
  const leadX = BAR_X;
  const leadW = SUM_W * COMPANIES.length;

  return (
    <Viz
      title="세 경쟁사를 조사할 때 context에 쌓이는 양"
      caption="막대의 폭은 token 수에 비례합니다. 위: 에이전트 하나가 세 회사의 검색 결과를 모두 읽으면 context에 30,000 token이 쌓입니다. 아래: 하위 에이전트가 회사마다 자기 context에서 10,000 token을 읽고 요약 500 token만 돌려주면, 주 에이전트의 context에는 1,500 token만 올라옵니다. system prompt와 위임 메시지는 뺀 값이고, token 수는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 에이전트 하나의 context에 A사, B사, C사의 검색 결과 10,000 token씩이 모두 쌓여 30,000 token이 되는 모습이다. 아래 그림은 하위 에이전트 셋이 각자 자기 context에서 검색 결과 10,000 token을 읽고, 요약 500 token씩만 주 에이전트에 돌려주어 주 에이전트의 context가 1,500 token이 되는 모습이다."
        >
          <defs>
            <marker id="macsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={COK} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 에이전트 하나 ---------- */}
          <text x={CX} y={T_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            에이전트 하나가 모두 읽을 때
          </text>
          <g {...tipProps('에이전트 하나의 context입니다. context는 모델이 호출할 때마다 읽는 입력 전체이고, 읽은 검색 결과가 모두 여기에 쌓입니다.')}>
            <text x={BAR_X} y={T_LABEL_Y} className={s.ts} style={{fontWeight: 700}}>
              에이전트 하나의 context
            </text>
            <TipMark x={BAR_X} y={T_LABEL_Y} text="에이전트 하나의 context" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          {COMPANIES.map((c, i) => (
            <g key={`t-${c}`} {...tipProps(`${c}의 검색 결과입니다. 한 건이 10,000 token이고, 쌓인 결과는 뒤의 모델 호출에서도 계속 다시 들어갑니다.`)}>
              <rect x={topX(i)} y={T_BAR_Y} width={SEARCH_W} height={BAR_H} fill={tint(CB, 30)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
              <text x={topX(i) + SEARCH_W / 2} y={T_BAR_Y + 19} textAnchor="middle" className={s.t}>
                {`${c} ${fmt(SEARCH)}`}
              </text>
              <TipMark x={topX(i) + SEARCH_W / 2} y={T_BAR_Y + 19} text={`${c} ${fmt(SEARCH)}`} dy={3} />
            </g>
          ))}
          <g {...tipProps('세 건을 모두 읽으면 10,000 × 3 = 30,000 token이 한 context에 쌓입니다. 회사가 열 곳이면 100,000 token이라 context window가 모자라기도 합니다.')}>
            <rect x={BAR_X} y={T_SUM_Y - 15} width={400} height={20} fill="none" pointerEvents="all" />
            <text x={BAR_X} y={T_SUM_Y} className={s.t} style={{fontWeight: 700}}>
              context 30,000 token
            </text>
            <TipMark x={BAR_X} y={T_SUM_Y} text="context 30,000 token" bold anchor="start" dy={3} />
            <text x={BAR_X + 158} y={T_SUM_Y} className={s.ts}>
              읽은 원문이 전부 한 context에 쌓입니다
            </text>
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 하위 에이전트로 나눔 ---------- */}
          <text x={CX} y={B_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            하위 에이전트로 나눌 때
          </text>

          <g {...tipProps('일을 나눠 맡기고 결과를 종합하는 주 에이전트의 context입니다. 하위 에이전트가 읽은 원문은 오지 않고 요약만 올라옵니다.')}>
            <text x={BAR_X} y={B_LEAD_LABEL_Y} className={s.ts} style={{fontWeight: 700}}>
              주 에이전트의 context
            </text>
            <TipMark x={BAR_X} y={B_LEAD_LABEL_Y} text="주 에이전트의 context" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          {COMPANIES.map((c, i) => (
            <rect key={`lead-${c}`} x={leadX + i * SUM_W} y={B_LEAD_Y} width={SUM_W} height={BAR_H} fill={tint(COK, 40)} stroke={COK} strokeWidth={1} />
          ))}
          <g {...tipProps('하위 에이전트 셋이 돌려준 요약입니다. 500 × 3 = 1,500 token이라 위쪽 30,000 token의 5%입니다.')}>
            <rect x={leadX} y={B_LEAD_Y} width={leadW} height={BAR_H} fill="none" pointerEvents="all" />
            <rect x={leadX + leadW + 6} y={B_LEAD_Y + 4} width={150} height={22} fill="none" pointerEvents="all" />
            <text x={leadX + leadW + 10} y={B_LEAD_Y + 19} className={s.t} style={{fontWeight: 700, fill: COK}}>
              요약 500 × 3 = 1,500
            </text>
            <TipMark x={leadX + leadW + 10} y={B_LEAD_Y + 19} text="요약 500 × 3 = 1,500" bold anchor="start" dy={3} />
          </g>

          {/* 요약이 위로 모이는 선: 세 하위 에이전트에서 올라와 가로선에서 합쳐진 뒤 주 에이전트로 */}
          <g fill="none" stroke={COK} strokeWidth={2} strokeLinejoin="round">
            {COMPANIES.map((c, i) => (
              <path key={`join-${c}`} d={`M${subX(i) + SEARCH_W / 2} ${B_SUB_Y - 2} V${B_JOIN_Y}`} />
            ))}
            <path d={`M${subX(COMPANIES.length - 1) + SEARCH_W / 2} ${B_JOIN_Y} H${leadX + leadW / 2} V${B_LEAD_Y + BAR_H + 3}`} markerEnd="url(#macsArrow)" />
          </g>
          <g {...tipProps('하위 에이전트가 일을 마치고 요약 500 token씩만 주 에이전트에 돌려줍니다.')}>
            <rect x={BAR_X + 80} y={B_JOIN_Y - 18} width={260} height={16} fill="none" pointerEvents="all" />
            <text x={CX} y={B_JOIN_Y - 7} textAnchor="middle" className={s.ts} style={{fill: COK, fontWeight: 700}}>
              요약만 올라감
            </text>
            <TipMark x={CX} y={B_JOIN_Y - 7} text="요약만 올라감" size={11.5} bold dy={2.5} />
          </g>

          {COMPANIES.map((c, i) => (
            <g key={`b-${c}`} {...tipProps(`${c}만 맡은 하위 에이전트의 context입니다. 검색 결과 10,000 token이 이 안에만 쌓이고 주 에이전트로는 가지 않습니다.`)}>
              <rect x={subX(i)} y={B_SUB_Y} width={SEARCH_W} height={BAR_H} fill={tint(CB, 30)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
              <text x={subX(i) + SEARCH_W / 2} y={B_SUB_Y + 19} textAnchor="middle" className={s.t}>
                {`${c} ${fmt(SEARCH)}`}
              </text>
              <text x={subX(i) + SEARCH_W / 2} y={B_SUB_LABEL_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                {`하위 에이전트 ${c[0]}`}
              </text>
              <TipMark x={subX(i) + SEARCH_W / 2} y={B_SUB_LABEL_Y} text={`하위 에이전트 ${c[0]}`} size={11.5} bold dy={2.5} />
            </g>
          ))}

          <text x={CX} y={B_NOTE_Y} textAnchor="middle" className={s.ts}>
            원문 30,000 token은 하위 에이전트 안에만 남습니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
