import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문장을 통째로 고르면 후보가 약 10^94가지이고, token을 하나씩 고르면 한 번에 5만 가지라는 점을 비교하는 정적 그림.
// 어휘 5만 개, 문장 20 token은 본문과 같은 설명용 값이다. 후보 단어는 예시이고 모델이 실제로 이렇게 내는 것은 아니다.
// 좌표: viewBox 460 x 456. 위 패널 y 0~154, 구분선 y 166, 아래 패널 y 184~, 요약 상자 y 418~446.

const W = 460;
const H = 456;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 위 패널
const CAND_X = 10;
const CAND_W = 236;
const CAND_Y = [52, 80, 108];
const CAND_H = 24;
const CAND_TEXT = ['오늘 날씨 좋다 …', '오늘 날씨 나쁘다 …', '오늘 하늘 맑다 …'];
const FORM_X = 268;
const FORM_W = 182;
const FORM_Y = 52;
const FORM_H = 80;

// 아래 패널
const COL_X = [10, 158, 306];
const COL_W = 144;
const HEAD_Y = 230;
const IN_Y = 238;
const IN_H = 28;
const ARR_Y = 292;
const C_Y = [304, 330, 356];
const C_H = 22;
const DOTS_Y = 404;

const COLS = [
  {head: '1번째 선택', input: [], cands: ['날씨', '기분', '하늘']},
  {head: '2번째 선택', input: ['날씨'], cands: ['좋다', '나쁘다', '덥다']},
  {head: '3번째 선택', input: ['날씨', '좋다'], cands: ['그래서', '하지만', '<끝>']},
];

// 선택마다 입력은 "오늘"에서 시작해 앞에서 고른 token이 붙는다. 마지막으로 고른 token만 초록 굵은 글씨.
function InputText({words, cx, y}) {
  return (
    <text x={cx} y={y} textAnchor="middle" className={s.t}>
      <tspan>오늘</tspan>
      {words.map((w, i) => (
        <tspan key={w} style={i === words.length - 1 ? {fill: 'var(--vok)', fontWeight: 700} : undefined}>{` ${w}`}</tspan>
      ))}
    </text>
  );
}

function Pow({cx, y, size = 15}) {
  return (
    <text x={cx} y={y} textAnchor="middle" style={{fontSize: size, fontWeight: 700, fill: 'var(--vbad)'}}>
      {'약 10'}
      <tspan dy={-6} style={{fontSize: size * 0.65}}>94</tspan>
      <tspan dy={6}>가지</tspan>
    </text>
  );
}

function Pill({x, y, w, h, text, fill, stroke, sw = 1.5, bold = false, mark = true, tip, textFill}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 400, fill: textFill}}>
        {text}
      </text>
      {tip && mark ? <TipMark x={x + w / 2} y={y + h / 2 + 4.5} text={text} bold={bold} /> : null}
    </g>
  );
}

export default function SentenceVsToken() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="문장을 통째로 고를 때와 token을 하나씩 고를 때"
      caption="어휘 5만 개와 20 token짜리 문장은 설명용 값입니다. 후보 단어(날씨, 기분 등)도 예시이고, 실제로는 아래 세 칸 각각에서 어휘 5만 개 전체에 점수를 냅니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 20 token짜리 문장 하나를 통째로 고르려면 어휘 5만 개를 20번 곱한 약 10의 94제곱 가지 후보 중에서 골라야 한다는 것을 보여 준다. 아래 그림은 오늘에서 시작해 날씨, 좋다, 그래서 순서로 token을 하나씩 고르며, 매번 어휘 5만 개 중 하나를 고르면 된다는 것을 보여 준다. 요약하면 통째로는 후보가 약 10의 94제곱 가지이고 하나씩은 5만 가지를 20번 고른다."
        >
          <defs>
            <marker id="svtArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 통째로 ---------- */}
          <text x={CX} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            문장을 통째로 고르기
          </text>
          <text x={CX} y={38} textAnchor="middle" className={s.ts}>
            20 token짜리 문장 하나가 후보 하나입니다 (어휘 5만 개)
          </text>

          {CAND_TEXT.map((t, i) => (
            <Pill
              key={t}
              x={CAND_X}
              y={CAND_Y[i]}
              w={CAND_W}
              h={CAND_H}
              text={t}
              fill={tint('var(--vbad)', 8)}
              stroke="var(--vbad)"
              sw={1.2}
              mark={false}
              tip={tipProps('후보 문장 하나입니다. 20 token을 모두 정한 문장이 후보 하나라서, 앞의 몇 token만 같아도 다른 후보로 셉니다.')}
            />
          ))}
          <g {...tipProps('이런 후보가 약 10의 94제곱 개 있습니다. 모두 그릴 수 없어 점으로 줄였습니다.')}>
            <rect x={CAND_X} y={136} width={CAND_W} height={18} fill="none" pointerEvents="all" />
            <text x={CAND_X + CAND_W / 2} y={150} textAnchor="middle" className={s.t} style={{fill: MUTED}}>⋮</text>
          </g>

          <g {...tipProps('첫 token 후보가 5만 개이고, 그 하나마다 둘째 token 후보가 다시 5만 개입니다. 20번 곱하면 5만의 20제곱, 곧 1 뒤에 0이 94개쯤 붙는 수입니다.')}>
            <rect x={FORM_X} y={FORM_Y} width={FORM_W} height={FORM_H} rx={8} fill={tint('var(--vbad)', 10)} stroke="var(--vbad)" strokeWidth={2} pointerEvents="all" />
            <text x={FORM_X + FORM_W / 2} y={FORM_Y + 20} textAnchor="middle" className={s.ts}>
              후보 문장의 수
            </text>
            <text x={FORM_X + FORM_W / 2} y={FORM_Y + 40} textAnchor="middle" className={s.ts}>
              50,000을 20번 곱한 값
            </text>
            <Pow cx={FORM_X + FORM_W / 2} y={FORM_Y + 66} />
            <TipMark x={FORM_X + FORM_W / 2} y={FORM_Y + 40} text="50,000을 20번 곱한 값" size={11.5} />
          </g>
          <line x1={CAND_X + CAND_W + 2} y1={CAND_Y[1] + CAND_H / 2} x2={FORM_X - 2} y2={CAND_Y[1] + CAND_H / 2} stroke={MUTED} strokeWidth={1.5} strokeDasharray="3 3" />

          <g {...tipProps('후보가 이렇게 많으면 하나하나에 점수를 매길 수 없습니다. 우주의 원자 수(약 10의 80제곱)보다도 큰 수입니다.')}>
            <text x={CX} y={168} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              모든 후보에 점수를 매기는 모델은 만들 수 없습니다
            </text>
            <TipMark x={CX} y={168} text="모든 후보에 점수를 매기는 모델은 만들 수 없습니다" size={11.5} bold />
          </g>

          <line x1={16} y1={178} x2={W - 16} y2={178} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 하나씩 ---------- */}
          <text x={CX} y={198} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            token을 하나씩 고르기
          </text>
          <text x={CX} y={214} textAnchor="middle" className={s.ts}>
            지금까지의 입력을 넣고 다음 token 하나만 고릅니다 (어휘 5만 개 중)
          </text>

          {COLS.map((c, i) => {
            const x0 = COL_X[i];
            const cx = x0 + COL_W / 2;
            return (
              <g key={c.head}>
                <g {...tipProps('모델이 token 하나를 고르는 한 번의 일입니다. 이 일을 되풀이해 문장을 이어 붙입니다.')}>
                  <text x={cx} y={HEAD_Y + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--va)'}}>
                    {c.head}
                  </text>
                  <TipMark x={cx} y={HEAD_Y + 4} text={c.head} size={11.5} bold />
                </g>
                <g {...tipProps(i === 0 ? '모델에 처음 넣는 입력(prompt)입니다.' : '모델에 넣는 입력입니다. 앞 선택에서 고른 token(초록)이 맨 뒤에 붙어 있습니다.')}>
                  <rect x={x0} y={IN_Y + 6} width={COL_W} height={IN_H} rx={6} fill={tint('var(--vc)', 10)} stroke="var(--vc)" strokeWidth={1.5} pointerEvents="all" />
                  <InputText words={c.input} cx={cx} y={IN_Y + 6 + IN_H / 2 + 4.5} />
                </g>
                <line x1={cx} y1={IN_Y + 6 + IN_H + 1} x2={cx} y2={C_Y[0] - 3} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#svtArrow)" />
                {c.cands.map((w, k) => {
                  const picked = k === 0;
                  return (
                    <Pill
                      key={w}
                      x={x0 + 12}
                      y={C_Y[k]}
                      w={COL_W - 24}
                      h={C_H}
                      text={w}
                      bold={picked}
                      fill={picked ? tint('var(--vok)', 22) : SURF}
                      stroke={picked ? 'var(--vok)' : LINE}
                      sw={picked ? 2 : 1.2}
                      tip={tipProps(
                        picked
                          ? `비율이 높아 고른 token입니다. 다음 입력 맨 뒤에 '${w}'가 붙습니다.`
                          : `다음 token 후보 중 하나입니다. 실제로는 어휘 5만 개 전부가 후보이고 여기에는 ${c.cands.length}개만 그렸습니다.`
                      )}
                    />
                  );
                })}
                <g {...tipProps('나머지 후보입니다. 5만 개 전부에 점수를 내지만 모두 그리지 않았습니다.')}>
                  <rect x={x0 + 12} y={C_Y[2] + C_H + 1} width={COL_W - 24} height={16} fill="none" pointerEvents="all" />
                  <text x={cx} y={C_Y[2] + C_H + 13} textAnchor="middle" className={s.t} style={{fill: MUTED}}>⋮</text>
                </g>
                <g {...tipProps('이 칸에서 모델이 점수를 매기는 후보의 수입니다. 어휘 크기와 같습니다.')}>
                  <text x={cx} y={DOTS_Y + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                    5만 개 중 1개
                  </text>
                  <TipMark x={cx} y={DOTS_Y + 4} text="5만 개 중 1개" size={11.5} bold />
                </g>
              </g>
            );
          })}

          {/* ---------- 요약 ---------- */}
          <g {...tipProps('통째로 고르면 한 번에 약 10의 94제곱 개 후보를 다뤄야 합니다.')}>
            <rect x={10} y={418} width={216} height={28} rx={7} fill={tint('var(--vbad)', 10)} stroke="var(--vbad)" strokeWidth={1.5} pointerEvents="all" />
            <text x={118} y={437} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              통째로: 한 번에
              <tspan dx={4} style={{fill: 'var(--vbad)'}}>10</tspan>
              <tspan dy={-5} style={{fontSize: 8, fill: 'var(--vbad)'}}>94</tspan>
              <tspan dy={5} style={{fill: 'var(--vbad)'}}>개</tspan>
            </text>
          </g>
          <g {...tipProps('하나씩 고르면 한 번에 다루는 후보는 어휘 크기인 5만 개이고, 이것을 20번 되풀이하면 20 token 문장이 됩니다.')}>
            <rect x={234} y={418} width={216} height={28} rx={7} fill={tint('var(--vok)', 12)} stroke="var(--vok)" strokeWidth={1.5} pointerEvents="all" />
            <text x={342} y={437} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              하나씩: 5만 개를 20번
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
