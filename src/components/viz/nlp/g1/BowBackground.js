import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 글을 수로 바꾸는 두 방법을 같은 두 문장으로 견주는 정적 그림.
// 위: 단어마다 번호를 매겨 번호 열을 그대로 쓰면 길이가 다르고 번호가 크기로 읽힌다. 아래: 단어마다 칸을 주고 횟수를 적으면 길이가 사전 크기로 고정된다.
// 색: 단어마다 고정색(오늘 회색, 날씨 파랑, 좋다 초록, 나쁘다 주황)으로 번호 상자와 횟수 칸을 같은 단어끼리 잇는다.
// 좌표: viewBox 460 x 376. 사전 y 24~60, 위 단계 y 78~196, 구분선 y 210, 아래 단계 y 230~360.

const W = 460;
const H = 376;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const DICT = ['오늘', '날씨', '좋다', '나쁘다'];
const COLOR = ['var(--ifm-color-emphasis-600)', 'var(--va)', 'var(--vok)', 'var(--vb)'];
const SENTS = [
  {text: '날씨 좋다', ids: [1, 2]},
  {text: '날씨 나쁘다 날씨', ids: [1, 3, 1]},
];
// 단어 주머니 벡터: 사전 순서대로 나온 횟수
const BAG = SENTS.map((st) => DICT.map((_, d) => st.ids.filter((id) => id === d).length));

// 가로 배치: 문장 라벨 | 화살표 | 상자들 | 길이
const LABEL_X = 12;
const ARROW_X1 = 112;
const ARROW_X2 = 128;
const BOX_X0 = 134;
const BOX_W = 56;
const BOX_STEP = 60;
const LEN_X = 382;
const BOX_H = 36;
const CELL_H = 26;

// 세로 배치
const DICT_Y = 24;
const HEAD_A_Y = 84;
const A_Y = [96, 138];
const NOTE_A_Y = 198;
const DIV_Y = 212;
const HEAD_B_Y = 234;
const COLHEAD_Y = 246;
const COLHEAD_H = 24;
const B_Y = [274, 304];
const NOTE_B_Y = [350, 366];

const colX = (i) => BOX_X0 + i * BOX_STEP;

// hover 설명
const TIP_DICT_LABEL = '글에 나오는 단어를 한 번씩 적어 두고 번호를 붙인 목록입니다. 번호는 0부터 시작합니다.';
const tipDict = (w, i) => `사전에서 '${w}'의 번호는 ${i}입니다. 번호는 이름표일 뿐이라 크기에 뜻이 없습니다.`;
const TIP_SENT = (t) => `벡터로 바꿀 문장 '${t}'입니다. 단어는 사전에 있는 것만 씁니다.`;
const tipId = (w, id) => `'${w}'의 번호 ${id}입니다. 계산은 이 번호를 크기로 읽어서, 3이면 2의 1.5배인 값으로 다룹니다.`;
const tipLenA = (n) => `이 문장은 번호가 ${n}개라서 길이가 ${n}입니다. 문장마다 길이가 달라 길이가 정해진 분류기에 그대로 넣을 수 없습니다.`;
const TIP_NOTE_A = '번호는 단어를 구별하는 이름표인데, 숫자라서 계산은 크기와 순서를 읽어 버립니다.';
const TIP_COLHEAD = (w) => `'${w}' 칸입니다. 단어마다 칸이 하나씩 있어서 그 단어가 나온 횟수를 이 칸에 적습니다.`;
const tipCell = (t, w, n) => (n === 0 ? `'${t}'에는 '${w}' 단어가 나오지 않아 0입니다.` : `'${t}'에서 '${w}' 단어가 ${n}번 나와 ${n}입니다.`);
const tipLenB = (n) => `칸이 사전 크기인 ${n}개라서 어떤 문장이든 길이가 똑같습니다. 같은 분류기에 넣을 수 있습니다.`;
const TIP_NOTE_B = '벡터 길이가 문장 길이와 상관없이 사전 크기로 고정되고, 칸마다 단어가 정해져 있어서 숫자의 크기가 번호 때문에 뜻을 갖는 일이 없습니다.';

function Arrow({y}) {
  return (
    <g pointerEvents="none">
      <line x1={ARROW_X1} y1={y} x2={ARROW_X2 - 2} y2={y} stroke={MUTED} strokeWidth={1.5} />
      <path d={`M${ARROW_X2 - 6} ${y - 4} L${ARROW_X2} ${y} L${ARROW_X2 - 6} ${y + 4}`} fill="none" stroke={MUTED} strokeWidth={1.5} strokeLinejoin="round" />
    </g>
  );
}

export default function BowBackground() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="글을 수로 바꾸는 두 방법"
      caption="같은 두 문장을 번호 열로 바꾼 것(위)과 단어 주머니로 바꾼 것(아래)입니다. 번호 열은 문장마다 길이가 다르고 번호가 크기로 읽히지만, 단어 주머니는 길이가 사전 크기 4로 같습니다. 사전과 문장은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="사전은 오늘 0, 날씨 1, 좋다 2, 나쁘다 3이다. 위 그림은 번호를 그대로 늘어놓은 것으로, 날씨 좋다는 1, 2로 길이 2이고 날씨 나쁘다 날씨는 1, 3, 1로 길이 3이라 길이가 다르다. 아래 그림은 단어 주머니로, 날씨 좋다는 0, 1, 1, 0이고 날씨 나쁘다 날씨는 0, 2, 0, 1이며 둘 다 길이가 4로 같다."
        >
          {/* ---------- 사전 ---------- */}
          <g {...tipProps(TIP_DICT_LABEL)}>
            <rect x={LABEL_X - 2} y={DICT_Y} width={90} height={BOX_H} fill="none" pointerEvents="all" />
            <text x={LABEL_X} y={DICT_Y + 22} className={s.t} style={{fontWeight: 700}}>
              사전
            </text>
            <TipMark x={LABEL_X} y={DICT_Y + 22} text="사전" bold anchor="start" />
          </g>
          {DICT.map((w, i) => (
            <g key={`dict-${w}`} {...tipProps(tipDict(w, i))}>
              <rect x={colX(i)} y={DICT_Y} width={BOX_W} height={BOX_H} rx={7} fill={tint(COLOR[i], 22)} stroke={COLOR[i]} strokeWidth={1.5} pointerEvents="all" />
              <text x={colX(i) + BOX_W / 2} y={DICT_Y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 500}}>
                {w}
              </text>
              <text x={colX(i) + BOX_W / 2} y={DICT_Y + 30} textAnchor="middle" className={s.ts}>
                {`번호 ${i}`}
              </text>
            </g>
          ))}

          {/* ---------- 위: 번호를 그대로 늘어놓기 ---------- */}
          <text x={LABEL_X} y={HEAD_A_Y} className={s.t} style={{fontWeight: 700}}>
            ① 번호를 그대로 늘어놓으면
          </text>
          {SENTS.map((st, r) => {
            const y = A_Y[r];
            return (
              <g key={`a-${r}`}>
                <g {...tipProps(TIP_SENT(st.text))}>
                  <rect x={LABEL_X - 2} y={y} width={ARROW_X1 - LABEL_X} height={BOX_H} fill="none" pointerEvents="all" />
                  <text x={LABEL_X} y={y + 22} className={s.t}>
                    {st.text}
                  </text>
                  <TipMark x={LABEL_X} y={y + 22} text={st.text} anchor="start" />
                </g>
                <Arrow y={y + BOX_H / 2} />
                {st.ids.map((id, j) => (
                  <g key={`ab-${r}-${j}`} {...tipProps(tipId(DICT[id], id))}>
                    <rect x={colX(j)} y={y} width={BOX_W} height={BOX_H} rx={7} fill={tint(COLOR[id], 22)} stroke={COLOR[id]} strokeWidth={1.5} pointerEvents="all" />
                    <text x={colX(j) + BOX_W / 2} y={y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                      {id}
                    </text>
                    <text x={colX(j) + BOX_W / 2} y={y + 30} textAnchor="middle" className={s.ts}>
                      {DICT[id]}
                    </text>
                  </g>
                ))}
                <g {...tipProps(tipLenA(st.ids.length))}>
                  <rect x={LEN_X} y={y} width={W - LEN_X - 8} height={BOX_H} fill="none" pointerEvents="all" />
                  <text x={LEN_X + 6} y={y + 22} className={s.t} style={{fill: BAD, fontWeight: 700}}>
                    {`길이 ${st.ids.length}`}
                  </text>
                  <TipMark x={LEN_X + 6} y={y + 22} text={`길이 ${st.ids.length}`} bold anchor="start" />
                </g>
              </g>
            );
          })}
          <g {...tipProps(TIP_NOTE_A)}>
            <rect x={LABEL_X - 2} y={NOTE_A_Y - 12} width={W - 2 * LABEL_X + 4} height={16} fill="none" pointerEvents="all" />
            <text x={LABEL_X} y={NOTE_A_Y} className={s.ts}>
              길이가 달라 같은 분류기에 못 넣고, 3은 2보다 1.5배 큰 값으로 읽힙니다.
            </text>
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 단어마다 칸을 주고 횟수 적기 ---------- */}
          <text x={LABEL_X} y={HEAD_B_Y} className={s.t} style={{fontWeight: 700}}>
            ② 단어마다 칸을 주고 횟수를 적으면
          </text>
          {DICT.map((w, i) => (
            <g key={`ch-${w}`} {...tipProps(TIP_COLHEAD(w))}>
              <rect x={colX(i)} y={COLHEAD_Y} width={BOX_W} height={COLHEAD_H} rx={6} fill={tint(COLOR[i], 22)} stroke={COLOR[i]} strokeWidth={1.5} pointerEvents="all" />
              <text x={colX(i) + BOX_W / 2} y={COLHEAD_Y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                {w}
              </text>
              <TipMark x={colX(i) + BOX_W / 2} y={COLHEAD_Y + 16} text={w} bold />
            </g>
          ))}
          {SENTS.map((st, r) => {
            const y = B_Y[r];
            return (
              <g key={`b-${r}`}>
                <g {...tipProps(TIP_SENT(st.text))}>
                  <rect x={LABEL_X - 2} y={y} width={ARROW_X1 - LABEL_X} height={CELL_H} fill="none" pointerEvents="all" />
                  <text x={LABEL_X} y={y + 18} className={s.t}>
                    {st.text}
                  </text>
                  <TipMark x={LABEL_X} y={y + 18} text={st.text} anchor="start" />
                </g>
                <Arrow y={y + CELL_H / 2} />
                {BAG[r].map((n, j) => (
                  <g key={`bc-${r}-${j}`} {...tipProps(tipCell(st.text, DICT[j], n))}>
                    <rect
                      x={colX(j)}
                      y={y}
                      width={BOX_W}
                      height={CELL_H}
                      rx={6}
                      fill={n ? tint(COLOR[j], 22 + n * 10) : 'none'}
                      stroke={n ? COLOR[j] : LINE}
                      strokeWidth={n ? 1.5 : 1}
                      pointerEvents="all"
                    />
                    <text x={colX(j) + BOX_W / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: n ? 700 : 400, fill: n ? BASE : MUTED, fontVariantNumeric: 'tabular-nums'}}>
                      {n}
                    </text>
                  </g>
                ))}
                <g {...tipProps(tipLenB(DICT.length))}>
                  <rect x={LEN_X} y={y} width={W - LEN_X - 8} height={CELL_H} fill="none" pointerEvents="all" />
                  <text x={LEN_X + 6} y={y + 18} className={s.t} style={{fill: OK, fontWeight: 700}}>
                    {`길이 ${DICT.length}`}
                  </text>
                  <TipMark x={LEN_X + 6} y={y + 18} text={`길이 ${DICT.length}`} bold anchor="start" />
                </g>
              </g>
            );
          })}
          <g {...tipProps(TIP_NOTE_B)}>
            <rect x={LABEL_X - 2} y={NOTE_B_Y[0] - 12} width={W - 2 * LABEL_X + 4} height={32} fill="none" pointerEvents="all" />
            <text x={LABEL_X} y={NOTE_B_Y[0]} className={s.ts}>
              문장 길이와 상관없이 벡터 길이가 사전 크기로 같고,
            </text>
            <text x={LABEL_X} y={NOTE_B_Y[1]} className={s.ts}>
              번호의 크기가 뜻을 갖는 일도 없습니다.
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
