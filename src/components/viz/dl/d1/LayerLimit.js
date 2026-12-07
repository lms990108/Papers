import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// layer.md '한계': 곱하고 더하기만 겹치면 한 단계와 같고(A), 사이에 활성화 함수(ReLU)를 끼우면 같지 않다(B)는 점을 표로 보여 주는 정적 그림.
// 단계 1은 0.5를 곱하고 단계 2는 -2를 곱한다(본문 한계 절의 예). 입력은 2와 -4.
// 색: 단계는 파랑(--va), 활성화는 주황(--vb), 같음은 초록(--vok), 다름은 빨강(--vbad).
// 좌표: viewBox 460 x 232. 열 머리 y 6~46, A 구역 y 58~, B 구역 y 150~.

const W = 460;
const H = 232;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const A1 = 0.5;
const A2 = -2;
const XS = [2, -4];
const MINUS = (v) => String(Object.is(v, -0) ? 0 : v).replace('-', '−');

const COL_W = [58, 70, 74, 74, 88, 72];
const GAP = 4;
const COL_X = COL_W.reduce((acc, w, i) => {
  acc.push(i === 0 ? 2 : acc[i - 1] + COL_W[i - 1] + GAP);
  return acc;
}, []);
const HEAD_Y = 6;
const HEAD_H = 40;
const ROW_H = 28;
const PANELS = [
  {key: 'A', title: 'A. 활성화 함수 없이 쌓기 (값을 그대로 넘김)', relu: false, titleY: 66, rowY: 74},
  {key: 'B', title: 'B. 사이에 ReLU 끼우기 (음수는 0으로 자름)', relu: true, titleY: 158, rowY: 166},
];

function trace(x, relu) {
  const a = x * A1;
  const h = relu ? Math.max(0, a) : a;
  const out = h * A2;
  const merged = x * (A1 * A2);
  return {x, a, h, out, merged, same: out === merged, clipped: relu && a < 0};
}

const HEADS = [
  {top: '입력', bot: 'x', tip: '단계에 넣는 값입니다. 2와 −4 두 가지로 따라가 봅니다.'},
  {top: '단계 1', bot: '× 0.5', tip: '0.5를 곱하는 첫 단계입니다. 입력 2는 1이 되고 −4는 −2가 됩니다.'},
  {top: '활성화', bot: '통과 후', tip: '단계 사이에 끼운 활성화 함수를 지난 값입니다. A는 아무것도 하지 않고, B는 ReLU가 음수를 0으로 자릅니다.'},
  {top: '단계 2', bot: '× (−2)', tip: '−2를 곱하는 둘째 단계입니다. 이 열이 두 단계를 모두 지난 실제 출력입니다.'},
  {top: '합친 한 단계', bot: '× (−1)', tip: '단계 1과 단계 2를 하나로 합친 단계입니다. 0.5 × (−2) = −1이라서 입력에 −1을 곱하면 됩니다.'},
  {top: '비교', bot: '같은가', tip: '두 단계를 지난 출력(넷째 열)과 합친 한 단계의 값(다섯째 열)이 같은지 비교합니다.'},
];

export default function LayerLimit() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="곱하고 더하기만 겹치면 한 단계로 합쳐집니다"
      caption="단계 1은 0.5를 곱하고 단계 2는 −2를 곱하는 설명용 두 단계입니다. 입력 2와 −4를 넣어 두 단계를 지난 출력과 −1을 한 번 곱한 값을 비교합니다. A는 모든 입력에서 같고, B는 입력 −4에서 달라집니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="입력 2와 마이너스 4를 단계 1(0.5 곱하기)과 단계 2(마이너스 2 곱하기)에 차례로 넣는 표. 활성화 함수가 없으면 입력 2는 1을 거쳐 마이너스 2, 마이너스 4는 마이너스 2를 거쳐 4가 되어 마이너스 1을 곱한 한 단계와 같다. ReLU를 끼우면 입력 2는 같지만 마이너스 4는 마이너스 2가 0으로 잘려 출력이 0이 되어, 마이너스 1을 곱한 값 4와 다르다."
        >
          {HEADS.map((hd, i) => (
            <g key={`hd-${i}`} {...tipProps(hd.tip)}>
              <rect x={COL_X[i]} y={HEAD_Y} width={COL_W[i]} height={HEAD_H} rx={6} fill={i === 2 ? tint(CB, 14) : i === 1 || i === 3 ? tint(CA, 14) : 'var(--ifm-color-emphasis-100)'} stroke={i === 2 ? CB : i === 1 || i === 3 ? CA : LINE} strokeWidth={1.4} />
              <text x={COL_X[i] + COL_W[i] / 2} y={HEAD_Y + 16} textAnchor="middle" className={s.ts}>
                {hd.top}
              </text>
              <text x={COL_X[i] + COL_W[i] / 2} y={HEAD_Y + 33} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {hd.bot}
              </text>
              <TipMark x={COL_X[i] + COL_W[i] / 2} y={HEAD_Y + 33} text={hd.bot} bold dy={3} />
            </g>
          ))}

          {PANELS.map((pn) => (
            <g key={`pn-${pn.key}`}>
              <text x={2} y={pn.titleY} className={s.t} style={{fontWeight: 700}}>
                {pn.title}
              </text>
              {XS.map((x, r) => {
                const tr = trace(x, pn.relu);
                const y = pn.rowY + r * (ROW_H + 4);
                const cells = [
                  {v: tr.x, tip: `입력 ${MINUS(tr.x)}입니다.`},
                  {v: tr.a, tip: `${MINUS(tr.x)}에 0.5를 곱한 ${MINUS(tr.a)}입니다.`},
                  {
                    v: tr.h,
                    bad: tr.clipped,
                    tip: pn.relu
                      ? tr.clipped
                        ? `${MINUS(tr.a)}는 음수라서 ReLU가 0으로 자릅니다. 이 순간 입력의 정보 일부가 사라집니다.`
                        : `${MINUS(tr.a)}는 0 이상이라서 ReLU를 그대로 지나갑니다.`
                      : `활성화 함수가 없어서 ${MINUS(tr.a)}를 그대로 넘깁니다.`,
                  },
                  {v: tr.out, tip: `${MINUS(tr.h)}에 −2를 곱한 ${MINUS(tr.out)}입니다. 두 단계를 지난 실제 출력입니다.`},
                  {v: tr.merged, tip: `합친 한 단계는 입력 ${MINUS(tr.x)}에 −1을 한 번 곱해 ${MINUS(tr.merged)}을 냅니다.`},
                ];
                return (
                  <g key={`row-${pn.key}-${r}`}>
                    {cells.map((c, i) => (
                      <g key={`c-${i}`} {...tipProps(c.tip)}>
                        <rect
                          x={COL_X[i]}
                          y={y}
                          width={COL_W[i]}
                          height={ROW_H}
                          rx={5}
                          fill={c.bad ? tint(BAD, 16) : 'none'}
                          stroke={c.bad ? BAD : LINE}
                          strokeWidth={c.bad ? 2 : 1}
                          pointerEvents="all"
                        />
                        <text x={COL_X[i] + COL_W[i] / 2} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: i === 3 || i === 4 ? 700 : 500, fontVariantNumeric: 'tabular-nums'}}>
                          {MINUS(c.v)}
                        </text>
                        <TipMark x={COL_X[i] + COL_W[i] / 2} y={y + 19} text={MINUS(c.v)} bold={i === 3 || i === 4} dy={3} />
                      </g>
                    ))}
                    <g
                      {...tipProps(
                        tr.same
                          ? `두 단계를 지난 출력 ${MINUS(tr.out)}과 합친 한 단계의 값 ${MINUS(tr.merged)}이 같습니다.`
                          : `두 단계를 지난 출력은 ${MINUS(tr.out)}인데 합친 한 단계는 ${MINUS(tr.merged)}을 냅니다. 값이 달라서 한 단계로 합칠 수 없습니다.`
                      )}
                    >
                      <rect x={COL_X[5]} y={y} width={COL_W[5]} height={ROW_H} rx={5} fill={tint(tr.same ? OK : BAD, 14)} stroke={tr.same ? OK : BAD} strokeWidth={1.6} />
                      <text x={COL_X[5] + COL_W[5] / 2} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: tr.same ? OK : BAD}}>
                        {tr.same ? '✓ 같음' : '✗ 다름'}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
