import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 규칙으로 리뷰를 분류하면 예외를 막을 때마다 새 규칙이 필요하다는 점을 세 단계로 보여 주는 정적 그림.
// 카드 1: 규칙 1개, 카드 2: 규칙 2개(하나 추가), 카드 3: 규칙을 늘려도 처음 보는 표현에서 규칙이 아예 걸리지 않음.
// 색: 긍정 파랑(--va), 부정 주황(--vb), 맞음 초록(--vok), 틀림 빨강(--vbad), 새로 추가한 규칙 보라(--vc).
// 좌표: viewBox 460 x H. 머리글 y 20, 카드는 y 30부터 위에서 아래로 쌓는다.

const W = 460;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CPOS = 'var(--va)';
const CNEG = 'var(--vb)';
const COK = 'var(--vok)';
const CBAD = 'var(--vbad)';
const CNEW = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 열 위치
const CARD_X = 10;
const CARD_W = 440;
const COL_S = 24; // 문장(왼쪽 정렬)
const COL_A = 304; // 규칙의 답(가운데)
const COL_G = 366; // 정답(가운데)
const COL_R = 418; // 결과(가운데)
const CHIP_W = 56;
const CHIP_H = 22;
const RES_W = 40;

const HEAD_Y = 20;
const CARD_Y0 = 30;
const RULE_H = 18;
const RULE_TOP = 22; // 카드 위에서 첫 규칙 baseline까지
const ROW_H = 30;
const ARROW_GAP = 28;

const RULES = {
  1: {t: "'나쁘'가 있으면 부정", tip: "규칙 1: 문장에 '나쁘'라는 글자가 들어 있으면 부정이라고 답합니다. '나쁘다'도 '나쁘지'도 걸립니다."},
  2: {t: "'나쁘지 않'이 있으면 긍정", tip: "규칙 2: 규칙 1이 '나쁘지 않다'를 부정으로 읽는 것을 막으려고 붙인 규칙입니다. '나쁘지 않'이 있으면 긍정이라고 답합니다."},
  3: {t: '아직 없음 (또 만들어야 함)', tip: '규칙 3: 이번에도 틀린 문장이 나왔으니 또 만들어야 하지만, 새 문장은 계속 나옵니다.'},
};

const CARDS = [
  {
    rules: [{n: 1}],
    rows: [
      {s: '결말이 나쁘다', a: '부정', g: '부정', why: "'나쁘'가 있어서 규칙 1이 부정이라고 답했고, 정답도 부정입니다."},
      {s: '나쁘지 않다', a: '부정', g: '긍정', why: "뜻은 긍정인데 '나쁘'가 들어 있어서 규칙 1이 부정이라고 답합니다. 이 문장 하나가 규칙의 첫 예외입니다."},
    ],
  },
  {
    rules: [{n: 1}, {n: 2, add: true}],
    rows: [
      {s: '나쁘지 않다', a: '긍정', g: '긍정', why: '규칙 2가 먼저 걸려 긍정이라고 답합니다. 앞 카드에서 틀렸던 문장이 고쳐졌습니다.'},
      {s: '나쁘지 않다더니 나쁘다', a: '긍정', g: '부정', why: "'나쁘지 않'이 있어서 규칙 2가 긍정이라고 답하지만, 문장 전체의 뜻은 부정입니다. 규칙을 고치니 다음 예외가 나왔습니다."},
    ],
  },
  {
    rules: [{n: 1}, {n: 2}, {n: 3, muted: true}],
    rows: [
      {s: '나쁜 영화는 아니다', a: null, g: '긍정', why: "'나쁜'은 '나쁘'와 글자가 달라서 어느 규칙에도 걸리지 않습니다. 사람에게는 뜻이 바로 보이는 문장입니다."},
      {s: '별로 좋지는 않다', a: null, g: '부정', why: "'나쁘'가 없어서 어느 규칙에도 걸리지 않습니다. 표현이 새로 나올 때마다 규칙이 더 필요합니다."},
    ],
  },
];

const GAP_TIPS = [
  '틀린 문장 하나를 막으려고 규칙을 하나 더 붙였습니다.',
  '규칙을 더 붙여도 처음 보는 표현은 계속 나옵니다.',
];

// 카드별 위치를 미리 계산한다.
let cursor = CARD_Y0;
const LAYOUT = CARDS.map((c, i) => {
  const rowY0 = RULE_TOP + (c.rules.length - 1) * RULE_H + 16;
  const h = rowY0 + c.rows.length * ROW_H + 8;
  const out = {y: cursor, h, rowY0};
  cursor += h + (i < CARDS.length - 1 ? ARROW_GAP : 0);
  return out;
});
const NOTE_Y = cursor + 26;
const H = NOTE_Y + 10;

export default function SupervisedRuleLimit() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="규칙으로 리뷰를 분류하면 예외가 계속 나옵니다"
      caption="규칙을 만드는 과정을 세 단계로 따라간 예입니다. 카드마다 위에는 그때까지 만든 규칙, 아래에는 문장 두 개에 대한 규칙의 답과 사람이 붙인 정답이 있습니다. 규칙과 문장은 설명을 위해 만든 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="규칙 1은 나쁘가 있으면 부정이라고 답한다. 결말이 나쁘다는 맞지만 나쁘지 않다는 부정이라고 답해 틀린다. 그래서 규칙 2로 나쁘지 않이 있으면 긍정이라고 추가하면 나쁘지 않다는 맞지만 나쁘지 않다더니 나쁘다는 긍정이라고 답해 틀린다. 규칙을 늘려도 나쁜 영화는 아니다와 별로 좋지는 않다는 어느 규칙에도 걸리지 않아 답을 내지 못하고 틀린다."
        >
          <defs>
            <marker id="srlArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 머리글 */}
          <g {...tipProps('사람이 쓴 리뷰 문장입니다. 규칙이 이 문장에 어떤 답을 내는지 봅니다.')}>
            <rect x={COL_S - 6} y={HEAD_Y - 14} width={90} height={20} fill="none" pointerEvents="all" />
            <text x={COL_S} y={HEAD_Y} className={s.ts} style={{fontWeight: 700}}>문장</text>
            <TipMark x={COL_S} y={HEAD_Y} text="문장" size={11.5} bold anchor="start" />
          </g>
          {[
            {x: COL_A, t: '규칙의 답', tip: '지금까지 만든 규칙으로 이 문장에 낸 답입니다. 규칙이 하나도 걸리지 않으면 답이 없습니다.'},
            {x: COL_G, t: '정답', tip: '사람이 붙인 실제 레이블입니다. 규칙의 답은 이 값과 같아야 합니다.'},
            {x: COL_R, t: '결과', tip: '규칙의 답이 정답과 같으면 맞음, 다르거나 답이 없으면 틀림입니다.'},
          ].map((h) => (
            <g key={h.t} {...tipProps(h.tip)}>
              <rect x={h.x - 32} y={HEAD_Y - 14} width={64} height={20} fill="none" pointerEvents="all" />
              <text x={h.x} y={HEAD_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>{h.t}</text>
              <TipMark x={h.x} y={HEAD_Y} text={h.t} size={11.5} bold />
            </g>
          ))}

          {CARDS.map((c, ci) => {
            const L = LAYOUT[ci];
            return (
              <g key={`card-${ci}`}>
                <rect x={CARD_X} y={L.y} width={CARD_W} height={L.h} rx={9} fill="none" stroke={LINE} strokeWidth={1.5} />

                {/* 이 카드까지 만든 규칙 */}
                {c.rules.map((r, ri) => {
                  const base = L.y + RULE_TOP + ri * RULE_H;
                  const rule = RULES[r.n];
                  const tip = r.add ? `${rule.tip} (이 카드에서 새로 붙였습니다.)` : rule.tip;
                  const col = r.muted ? MUTED : BASE;
                  return (
                    <g key={`rule-${ci}-${r.n}`} {...tipProps(tip)}>
                      <rect x={CARD_X + 6} y={base - 14} width={CARD_W - 12} height={RULE_H} fill="none" pointerEvents="all" />
                      <text x={COL_S} y={base} className={s.t} style={{fontWeight: 700, fill: col}}>{`규칙 ${r.n}`}</text>
                      <text x={COL_S + 50} y={base} className={s.t} style={{fill: col}}>{rule.t}</text>
                      <TipMark x={COL_S + 50} y={base} text={rule.t} anchor="start" />
                      {r.add ? (
                        <text x={CARD_X + CARD_W - 12} y={base} textAnchor="end" className={s.ts} style={{fill: CNEW, fontWeight: 700}}>추가</text>
                      ) : null}
                    </g>
                  );
                })}

                <line x1={CARD_X + 10} y1={L.y + L.rowY0 - 8} x2={CARD_X + CARD_W - 10} y2={L.y + L.rowY0 - 8} stroke={LINE} strokeWidth={1} strokeDasharray="3 3" />

                {/* 문장 행 */}
                {c.rows.map((row, ri) => {
                  const ry = L.y + L.rowY0 + ri * ROW_H;
                  const cy = ry + ROW_H / 2;
                  const ok = row.a === row.g;
                  const ansCol = row.a === '긍정' ? CPOS : CNEG;
                  const gCol = row.g === '긍정' ? CPOS : CNEG;
                  return (
                    <g key={`row-${ci}-${ri}`}>
                      <g {...tipProps(row.why)}>
                        <rect x={CARD_X + 6} y={ry} width={COL_A - CHIP_W / 2 - CARD_X - 12} height={ROW_H - 2} fill="none" pointerEvents="all" />
                        <text x={COL_S} y={cy + 4} className={s.t}>{row.s}</text>
                        <TipMark x={COL_S} y={cy + 4} text={row.s} anchor="start" />
                      </g>
                      <g {...tipProps(row.a ? `규칙이 낸 답은 ${row.a}입니다.` : '어느 규칙에도 걸리지 않아 답을 내지 못했습니다.')}>
                        <rect
                          x={COL_A - CHIP_W / 2}
                          y={cy - CHIP_H / 2}
                          width={CHIP_W}
                          height={CHIP_H}
                          rx={11}
                          fill={row.a ? tint(ansCol, 18) : 'none'}
                          stroke={row.a ? ansCol : MUTED}
                          strokeWidth={1.5}
                          strokeDasharray={row.a ? undefined : '3 3'}
                          pointerEvents="all"
                        />
                        <text x={COL_A} y={cy + 4} textAnchor="middle" className={s.ts} style={{fill: row.a ? BASE : MUTED, fontWeight: 600}}>
                          {row.a || '답 없음'}
                        </text>
                      </g>
                      <g {...tipProps(`사람이 붙인 정답은 ${row.g}입니다.`)}>
                        <rect x={COL_G - CHIP_W / 2} y={cy - CHIP_H / 2} width={CHIP_W} height={CHIP_H} rx={11} fill={tint(gCol, 18)} stroke={gCol} strokeWidth={1.5} pointerEvents="all" />
                        <text x={COL_G} y={cy + 4} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600}}>{row.g}</text>
                      </g>
                      <g {...tipProps(ok ? '규칙의 답이 정답과 같습니다.' : row.a ? '규칙의 답이 정답과 다릅니다.' : '규칙이 답을 내지 못했으니 틀린 것으로 셉니다.')}>
                        <rect x={COL_R - RES_W / 2} y={cy - CHIP_H / 2} width={RES_W} height={CHIP_H} rx={6} fill={tint(ok ? COK : CBAD, 16)} stroke={ok ? COK : CBAD} strokeWidth={1.5} pointerEvents="all" />
                        <text x={COL_R} y={cy + 4} textAnchor="middle" className={s.ts} style={{fill: ok ? COK : CBAD, fontWeight: 700}}>
                          {ok ? '맞음' : '틀림'}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* 카드 사이 화살표 */}
          {GAP_TIPS.map((tip, i) => {
            const y1 = LAYOUT[i].y + LAYOUT[i].h;
            const y2 = LAYOUT[i + 1].y;
            const label = i === 0 ? '틀린 문장을 막으려고 규칙 추가' : '또 추가해도 새 표현이 나옴';
            return (
              <g key={`gap-${i}`} {...tipProps(tip)}>
                <line x1={44} y1={y1 + 2} x2={44} y2={y2 - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#srlArrow)" />
                <text x={58} y={(y1 + y2) / 2 + 4} className={s.ts} style={{fontWeight: 600}}>{label}</text>
                <TipMark x={58} y={(y1 + y2) / 2 + 4} text={label} size={11.5} bold anchor="start" />
                <rect x={36} y={y1} width={W - 72} height={y2 - y1} fill="none" pointerEvents="all" />
              </g>
            );
          })}

          <text x={W / 2} y={NOTE_Y} textAnchor="middle" className={s.ts}>
            규칙은 길어지는데 처음 보는 문장에서는 여전히 빗나갑니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
