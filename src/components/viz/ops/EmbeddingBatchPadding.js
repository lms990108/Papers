import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 길이가 다른 청크 4개(50, 50, 50, 500 token)를 한 batch로 묶으면 짧은 입력이 가장 긴 입력(500)에 맞춰 빈칸(padding)이 붙는다는 점을 보여 주는 정적 그림.
// 실제 token 650, batch가 계산하는 token 4 x 500 = 2,000, 낭비 (2,000 - 650) / 2,000 = 67.5%.
// 색: 실제 token 파랑(--va), padding 빈칸은 회색 점선 상자.
// 좌표: viewBox 460 x 240. 줄 높이 24, 막대 x 66~416(500 token = 350px, token당 0.7px).

const W = 460;
const H = 240;
const X0 = 66;
const PX = 0.7;
const MAX = 500;
const ROW_H = 24;
const ROW_STEP = 32;
const TOP = 50;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const C_TOK = 'var(--va)';
const C_PAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const LENS = [50, 50, 50, 500];
const REAL = LENS.reduce((a, b) => a + b, 0); // 650
const CALC = LENS.length * MAX; // 2000
const WASTE = ((CALC - REAL) / CALC) * 100; // 67.5

const TIP_TOK = (n) => `실제 token ${n}개입니다. 모델이 의미 있게 읽는 부분입니다.`;
const TIP_PAD = (n) => `padding ${n}개입니다. 가장 긴 입력(500)과 길이를 맞추려고 붙인 빈칸이라 읽는 내용이 없어도 GPU는 계산합니다.`;
const TIP_EDGE = '가장 긴 청크 500 token입니다. batch 안에서 모든 입력이 이 길이에 맞춰집니다.';

export default function EmbeddingBatchPadding() {
  const {tipProps, tipLayer} = useSvgTip();
  const edgeX = X0 + MAX * PX;
  const rowsBottom = TOP + (LENS.length - 1) * ROW_STEP + ROW_H;

  return (
    <Viz
      title="길이가 다른 청크를 한 batch로 묶으면"
      caption="청크 4개를 batch 하나로 묶은 예입니다. 파랑은 실제 token이고 점선 상자는 가장 긴 청크(500 token)에 맞추려고 붙인 padding입니다. 막대 길이는 token 수에 비례합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청크 4개의 길이가 50, 50, 50, 500 token이다. batch는 모두 500 token에 맞춰 계산하므로 앞의 세 청크에 450 token씩 padding이 붙는다. 실제 token은 650개이지만 계산하는 token은 2,000개이고 낭비는 67.5퍼센트다."
        >
          <text x={X0} y={22} className={s.t} style={{fontWeight: 700}}>
            batch 하나
          </text>
          <g {...tipProps(TIP_EDGE)}>
            <text x={edgeX} y={22} textAnchor="end" className={s.ts}>
              가장 긴 청크 500
            </text>
            <TipMark x={edgeX} y={22} text="가장 긴 청크 500" size={11.5} anchor="end" dy={2.5} />
          </g>
          <line x1={edgeX} y1={30} x2={edgeX} y2={rowsBottom + 6} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" pointerEvents="none" />

          {LENS.map((n, i) => {
            const y = TOP + i * ROW_STEP;
            const pad = MAX - n;
            return (
              <g key={`row-${i}`}>
                <text x={X0 - 8} y={y + 16} textAnchor="end" className={s.t}>
                  {`청크 ${i + 1}`}
                </text>
                <g {...tipProps(TIP_TOK(n))}>
                  <rect x={X0} y={y} width={n * PX} height={ROW_H} rx={4} fill={tint(C_TOK, 40)} stroke={C_TOK} strokeWidth={1.25} />
                  <text x={X0 + (n * PX) / 2} y={y + 16} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontVariantNumeric: 'tabular-nums'}}>
                    {n}
                  </text>
                </g>
                {pad > 0 ? (
                  <g {...tipProps(TIP_PAD(pad))}>
                    <rect x={X0 + n * PX} y={y} width={pad * PX} height={ROW_H} rx={4} fill={tint(C_PAD, 8)} stroke={C_PAD} strokeWidth={1.25} strokeDasharray="4 3" />
                    <text x={X0 + n * PX + (pad * PX) / 2} y={y + 16} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                      {`padding ${pad}`}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}

          <line x1={16} y1={rowsBottom + 18} x2={W - 16} y2={rowsBottom + 18} stroke={LINE} strokeWidth={1} />
          <text x={W / 2} y={rowsBottom + 40} textAnchor="middle" className={s.t}>
            {`실제 ${REAL} token, batch가 계산하는 양 4 × 500 = ${CALC.toLocaleString('en-US')} token`}
          </text>
          <text x={W / 2} y={rowsBottom + 62} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: C_PAD}}>
            {`낭비 ${WASTE}%`}
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
