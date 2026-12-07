import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 글 세 줄에서 단어마다 "옆에 나온 단어"(이웃)를 모으고, 이웃이 겹치는 단어끼리 비슷한 벡터가 되는 까닭을 보여 주는 정적 그림.
// 오늘, 날씨는 좋다와 나쁘다 양쪽 이웃이라 초록으로 이어 보이게 한다. 자동차의 이웃(새, 샀다)은 겹치지 않는다.
// 좌표: viewBox 460 x 330. 위 패널(글과 이웃) y 6~150, 아래 패널(이웃 겹침) y 164~290, 요약 글 y 306~322.

const W = 460;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CSHARE = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// target: 대상 단어 번호. 나머지는 이웃.
const SENTS = [
  {words: ['오늘', '날씨', '좋다'], target: 2, c: 'var(--va)'},
  {words: ['오늘', '날씨', '나쁘다'], target: 2, c: 'var(--vc)'},
  {words: ['새', '자동차', '샀다'], target: 1, c: 'var(--vbad)'},
];
const SHARED = ['오늘', '날씨'];
const tgt = (i) => SENTS[i].words[SENTS[i].target];
const nbrs = (i) => SENTS[i].words.filter((_, k) => k !== SENTS[i].target);
// 쌍: [i, j, 겹치는 이웃들, 결과]
const PAIRS = [
  [0, 1, ['오늘', '날씨'], '벡터가 비슷해짐'],
  [0, 2, [], '벡터가 멀어짐'],
  [1, 2, [], '벡터가 멀어짐'],
];

// 위 패널 가로 배치
const LAB_X = 14;
const SENT_X = 52;
const CHIP_W = 62;
const CHIP_STEP = 68;
const CHIP_H = 28;
const ARROW_X1 = 260;
const ARROW_X2 = 286;
const NB_X = 296;
const NB_STEP = 68;
const SENT_CX = SENT_X + (CHIP_STEP * 3 - 6) / 2;
const NB_CX = NB_X + (NB_STEP * 2 - 6) / 2;

// 위 패널 세로 배치
const HEAD_Y = 20;
const ROW_Y = 34;
const ROW_STEP = 40;
const TOP_END = ROW_Y + ROW_STEP * SENTS.length;

// 아래 패널
const PT_Y = TOP_END + 28;
const PH_Y = PT_Y + 12;
const PH_H = 24;
const PR_Y = PH_Y + PH_H + 6;
const PR_STEP = 36;
const PR_H = 28;
const P_LAB_X = 14;
const P_LAB_W = 130;
const P_SH_X = 152;
const P_SH_W = 136;
const P_RES_X = 296;
const P_RES_W = 150;
const PAIR_END = PR_Y + PR_STEP * PAIRS.length;
const SUM_Y = PAIR_END + 18;
const H = SUM_Y + 26;

const TIP_H_SENT = '글에서 뽑은 문장입니다. 학습에는 이런 문장이 수십억 개 쓰이고, 여기서는 세 줄만 봅니다. 색이 칠해진 단어가 이번에 벡터를 만들 대상 단어입니다.';
const TIP_H_NB = '이웃: 같은 문장에서 대상 단어 옆에 나온 단어입니다. 이 목록이 대상 단어의 뜻을 알려 주는 단서입니다.';
const tipLab = (n) => `글 ${n}: 학습에 쓰는 글의 한 줄입니다.`;
const tipTarget = (w) => `${w}: 이 글에서 벡터를 만들 대상 단어입니다.`;
const tipWord = (w, t) => `${w}: ${t} 옆에 나온 단어, 곧 이웃입니다.${SHARED.includes(w) ? ' 초록색은 좋다와 나쁘다 양쪽에 나오는 이웃이라는 뜻입니다.' : ''}`;
const TIP_ARROW = '대상 단어를 뺀 나머지가 이웃입니다. 워드투벡터는 이 이웃을 단서로 대상 단어의 벡터를 만듭니다.';
const tipNb = (w, t) => `${w}: ${t}의 이웃입니다.${SHARED.includes(w) ? ' 좋다와 나쁘다 양쪽 문장에 나옵니다.' : ' 다른 두 단어의 이웃에는 없습니다.'}`;
const TIP_P_TITLE = '두 단어씩 짝지어 이웃이 얼마나 겹치는지 봅니다. 이웃이 많이 겹칠수록 학습이 끝났을 때 두 벡터가 비슷해집니다.';
const TIP_P_PAIR = '비교하는 두 단어입니다.';
const TIP_P_SH = '겹치는 이웃: 두 단어에 공통으로 나온 이웃입니다.';
const TIP_P_RES = '학습 결과: 겹치는 이웃이 있으면 둘 다 같은 단어 쪽으로 당겨져 벡터가 비슷해지고, 없으면 따로 움직입니다.';
const tipPairLab = (a, b) => `${a}와 ${b}의 이웃을 비교한 줄입니다.`;
const tipNone = (a, b) => `${a}의 이웃과 ${b}의 이웃에 같은 단어가 하나도 없습니다.`;
const tipRes = (a, b, n) =>
  n > 0
    ? `${a}와 ${b}는 이웃 ${n}개가 같아서 학습하는 동안 같은 단어 쪽으로 함께 당겨지고, 벡터가 비슷해집니다.`
    : `${a}와 ${b}는 겹치는 이웃이 없어서 서로 끌어당기는 힘이 없고, 벡터가 가까워질 이유가 없습니다.`;

function Chip({x, y, w, h = CHIP_H, label, fill = 'none', stroke = LINE, sw = 1.2, bold = false, textFill = BASE, tip, size = 13, dash}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: bold ? 700 : 500, fontSize: size}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + h / 2 + 4.5} text={label} size={size} bold={bold} dy={3} />
    </g>
  );
}

function Head({cx, y, label, tip, w, anchor = 'middle'}) {
  const x0 = anchor === 'middle' ? cx - w / 2 : cx;
  return (
    <g {...tip}>
      <rect x={x0} y={y - 14} width={w} height={20} fill="none" pointerEvents="all" />
      <text x={cx} y={y} textAnchor={anchor} className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={cx} y={y} text={label} bold anchor={anchor} />
    </g>
  );
}

export default function Word2vecSituation() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="이웃이 같은 단어는 뜻이 가깝다"
      caption="글 세 줄을 예로 들었습니다. 좋다와 나쁘다는 오늘, 날씨라는 같은 이웃과 함께 나오고, 자동차는 전혀 다른 이웃(새, 샀다)과 나옵니다. 워드투벡터는 이 겹침을 단서로 벡터를 학습합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="글 세 줄과 각 줄의 대상 단어의 이웃을 보여 주는 그림이다. 글 1은 오늘 날씨 좋다로 좋다의 이웃은 오늘과 날씨, 글 2는 오늘 날씨 나쁘다로 나쁘다의 이웃은 오늘과 날씨, 글 3은 새 자동차 샀다로 자동차의 이웃은 새와 샀다이다. 아래 표는 좋다와 나쁘다는 이웃 오늘과 날씨가 겹쳐 벡터가 비슷해지고, 자동차는 어느 단어와도 이웃이 겹치지 않아 벡터가 멀어진다고 보여 준다."
        >
          <defs>
            <marker id="w2vArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위: 글과 대상 단어의 이웃 ---------- */}
          <Head cx={SENT_CX} y={HEAD_Y} label="글에서 뽑은 문장" w={120} tip={tipProps(TIP_H_SENT)} />
          <Head cx={NB_CX} y={HEAD_Y} label="대상 단어의 이웃" w={120} tip={tipProps(TIP_H_NB)} />

          {SENTS.map((st, r) => {
            const y = ROW_Y + r * ROW_STEP;
            const t = tgt(r);
            return (
              <g key={`sent-${r}`}>
                <g {...tipProps(tipLab(r + 1))}>
                  <text x={LAB_X} y={y + CHIP_H / 2 + 4.5} className={s.ts} style={{fontWeight: 700}}>
                    {`글 ${r + 1}`}
                  </text>
                  <TipMark x={LAB_X} y={y + CHIP_H / 2 + 4.5} text={`글 ${r + 1}`} size={11.5} bold anchor="start" />
                </g>
                {st.words.map((w, k) => {
                  const isT = k === st.target;
                  const sh = !isT && SHARED.includes(w);
                  return (
                    <Chip
                      key={`w-${r}-${k}`}
                      x={SENT_X + k * CHIP_STEP}
                      y={y}
                      w={CHIP_W}
                      label={w}
                      fill={isT ? tint(st.c, 26) : sh ? tint(CSHARE, 16) : 'none'}
                      stroke={isT ? st.c : sh ? CSHARE : LINE}
                      sw={isT ? 2 : 1.2}
                      bold={isT}
                      tip={tipProps(isT ? tipTarget(w) : tipWord(w, t))}
                    />
                  );
                })}
                <g {...tipProps(TIP_ARROW)}>
                  <line x1={ARROW_X1} y1={y + CHIP_H / 2} x2={ARROW_X2} y2={y + CHIP_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#w2vArrow)" />
                  <line x1={ARROW_X1} y1={y + CHIP_H / 2} x2={ARROW_X2} y2={y + CHIP_H / 2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                </g>
                {nbrs(r).map((w, k) => {
                  const sh = SHARED.includes(w);
                  return (
                    <Chip
                      key={`nb-${r}-${k}`}
                      x={NB_X + k * NB_STEP}
                      y={y}
                      w={CHIP_W}
                      label={w}
                      fill={sh ? tint(CSHARE, 16) : 'none'}
                      stroke={sh ? CSHARE : LINE}
                      tip={tipProps(tipNb(w, t))}
                    />
                  );
                })}
              </g>
            );
          })}

          <line x1={14} y1={TOP_END - 2} x2={W - 14} y2={TOP_END - 2} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 이웃 겹침 ---------- */}
          <Head cx={14} y={PT_Y} label="이웃이 겹치는지 비교하기" w={170} anchor="start" tip={tipProps(TIP_P_TITLE)} />

          <Chip x={P_LAB_X} y={PH_Y} w={P_LAB_W} h={PH_H} label="쌍" fill="var(--ifm-color-emphasis-100)" stroke={LINE} bold size={12.5} tip={tipProps(TIP_P_PAIR)} />
          <Chip x={P_SH_X} y={PH_Y} w={P_SH_W} h={PH_H} label="겹치는 이웃" fill="var(--ifm-color-emphasis-100)" stroke={LINE} bold size={12.5} tip={tipProps(TIP_P_SH)} />
          <Chip x={P_RES_X} y={PH_Y} w={P_RES_W} h={PH_H} label="학습 결과" fill="var(--ifm-color-emphasis-100)" stroke={LINE} bold size={12.5} tip={tipProps(TIP_P_RES)} />

          {PAIRS.map(([i, j, shared, res], r) => {
            const y = PR_Y + r * PR_STEP;
            const a = tgt(i);
            const b = tgt(j);
            const good = shared.length > 0;
            const labW = (a.length + b.length) * 12.7 + 22;
            return (
              <g key={`pair-${a}-${b}`}>
                <g {...tipProps(tipPairLab(a, b))}>
                  <rect x={P_LAB_X} y={y} width={P_LAB_W} height={PR_H} rx={7} fill="none" stroke={LINE} pointerEvents="all" />
                  <text x={P_LAB_X + P_LAB_W / 2} y={y + PR_H / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                    <tspan style={{fill: SENTS[i].c}}>{a}</tspan>
                    <tspan style={{fill: MUTED}}>{' – '}</tspan>
                    <tspan style={{fill: SENTS[j].c}}>{b}</tspan>
                  </text>
                  <TipMark x={P_LAB_X + (P_LAB_W - labW) / 2} y={y + PR_H / 2 + 4.5} w={labW} anchor="start" dy={3} />
                </g>
                {good ? (
                  shared.map((w, k) => (
                    <Chip key={`sh-${w}`} x={P_SH_X + k * 70} y={y} w={66} h={PR_H} label={w} fill={tint(CSHARE, 16)} stroke={CSHARE} tip={tipProps(tipNb(w, a))} />
                  ))
                ) : (
                  <Chip x={P_SH_X} y={y} w={P_SH_W} h={PR_H} label="없음" stroke={LINE} dash="4 3" textFill={MUTED} tip={tipProps(tipNone(a, b))} />
                )}
                <Chip
                  x={P_RES_X}
                  y={y}
                  w={P_RES_W}
                  h={PR_H}
                  label={res}
                  fill={good ? tint(CSHARE, 16) : 'none'}
                  stroke={good ? CSHARE : 'var(--vbad)'}
                  sw={good ? 1.8 : 1.2}
                  bold={good}
                  tip={tipProps(tipRes(a, b, shared.length))}
                />
              </g>
            );
          })}

          <text x={P_LAB_X} y={SUM_Y} className={s.ts}>
            원-핫이었다면 세 쌍이 모두 같은 거리여서 이 차이를 알 수 없습니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
