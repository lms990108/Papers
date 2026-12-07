import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 5번 풀어 2번 맞은 문제에서 3개를 골라 하나라도 맞을 확률(pass@3)을, 5개 중 3개를 고르는 10가지 경우를 모두 늘어놓고 세는 과정으로 보여 주는 정적 그림.
// 색: 맞음 초록(--vok), 틀림 빨강(--vbad), 고른 시도의 테두리는 주황(--vb).
// 좌표: viewBox 460 x 300. 시도 칸 y 28~58, 조합 목록 y 96~236(두 열, 열마다 5줄), 결과 y 258~290.

const W = 460;
const H = 300;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const RESULT = [false, true, false, false, true]; // 시도 1~5의 결과(5번 중 2번 맞음)
const N = RESULT.length;
const K = 3;

// 5개 중 3개를 고르는 모든 경우
const COMBOS = [];
for (let a = 0; a < N; a += 1) for (let b = a + 1; b < N; b += 1) for (let c = b + 1; c < N; c += 1) COMBOS.push([a, b, c]);
const PASS = COMBOS.map((cm) => cm.some((i) => RESULT[i]));
const FAIL_COUNT = PASS.filter((p) => !p).length;

const CHIP_W = 62;
const CHIP_H = 32;
const CHIP_GAP = 10;
const X0 = (W - (N * CHIP_W + (N - 1) * CHIP_GAP)) / 2;
const chipX = (i) => X0 + i * (CHIP_W + CHIP_GAP);

const HEAD_Y = 16;
const CHIP_Y = 28;
const HEAD2_Y = 84;
const ROW_Y0 = 98;
const ROW_PITCH = 28;
const ROWS_PER_COL = 5;
const COL_X = [14, 236];
const DOT_STEP = 22;
const DOT_R = 8;
const PILL_DX = 124;
const PILL_W = 84;
const PILL_H = 22;
const SUM_Y = 262;
const SUM_H = 28;

const TIP = {
  head: '5번 풀어 2번 맞은 문제입니다. pass@3은 이 5번 중 3개를 골랐을 때 하나라도 맞은 것이 들어 있을 확률입니다.',
  head2: '5개 중 3개를 고르는 경우는 모두 10가지입니다. 고른 시도는 주황 테두리로 보이고, 고르지 않은 시도는 흐린 점선입니다.',
  sum: '10가지 중 하나라도 맞은 것을 고른 경우가 9가지이므로 9 ÷ 10 = 0.9입니다. 틀린 것만 고르는 경우의 비율을 1에서 뺀 값과 같습니다.',
};

export default function GenerationEvaluationPassAtKCombos() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="5번 풀어 2번 맞았을 때 pass@3 세기"
      caption="5번 중 3개를 고르는 10가지를 모두 늘어놓았습니다. 고른 시도 중 하나라도 맞았으면 통과이고, 틀린 시도 1, 3, 4만 고른 경우 하나만 통과하지 못합니다. 시도 결과는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="문제를 5번 풀어 시도 2와 5가 맞고 시도 1, 3, 4가 틀렸다. 5개 중 3개를 고르는 10가지 경우를 늘어놓으면 시도 1, 3, 4만 고른 경우 하나만 모두 틀리고 나머지 9가지는 하나 이상 맞은 시도가 들어 있다. 그래서 pass@3은 10분의 9인 0.9이다."
        >
          <g {...tipProps(TIP.head)}>
            <rect x={14} y={HEAD_Y - 14} width={W - 28} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              5번 풀어 2번 맞은 문제
            </text>
            <TipMark x={CX} y={HEAD_Y} text="5번 풀어 2번 맞은 문제" bold />
          </g>
          {RESULT.map((ok, i) => {
            const col = ok ? OK : BAD;
            return (
              <g key={`chip-${i}`} {...tipProps(`시도 ${i + 1}: ${ok ? '맞았습니다.' : '틀렸습니다.'}`)}>
                <rect x={chipX(i)} y={CHIP_Y} width={CHIP_W} height={CHIP_H} rx={7} fill={tint(col, 18)} stroke={col} strokeWidth={1.5} pointerEvents="all" />
                <text x={chipX(i) + CHIP_W / 2} y={CHIP_Y + 14} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                  시도 {i + 1}
                </text>
                <text x={chipX(i) + CHIP_W / 2} y={CHIP_Y + 27} textAnchor="middle" className={s.ts} style={{fill: col, fontWeight: 700}}>
                  {ok ? '맞음' : '틀림'}
                </text>
              </g>
            );
          })}

          <g {...tipProps(TIP.head2)}>
            <rect x={14} y={HEAD2_Y - 14} width={W - 28} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={HEAD2_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              5개 중 3개를 고르는 10가지 (주황 테두리가 고른 시도)
            </text>
            <TipMark x={CX} y={HEAD2_Y} text="5개 중 3개를 고르는 10가지 (주황 테두리가 고른 시도)" bold />
          </g>

          {COMBOS.map((cm, idx) => {
            const col = Math.floor(idx / ROWS_PER_COL);
            const row = idx % ROWS_PER_COL;
            const x0 = COL_X[col];
            const y = ROW_Y0 + row * ROW_PITCH;
            const pass = PASS[idx];
            const pc = pass ? OK : BAD;
            const names = cm.map((i) => i + 1).join(', ');
            return (
              <g key={`cb-${idx}`}>
                {!pass ? <rect x={x0 - 4} y={y - 4} width={PILL_DX + PILL_W + 8} height={PILL_H + 8} rx={8} fill="none" stroke={BAD} strokeWidth={1} strokeDasharray="3 3" /> : null}
                {RESULT.map((ok, i) => {
                  const chosen = cm.includes(i);
                  const cx = x0 + DOT_R + 2 + i * DOT_STEP;
                  const cy = y + PILL_H / 2;
                  const c = ok ? OK : BAD;
                  return chosen ? (
                    <g key={`d-${idx}-${i}`} {...tipProps(`시도 ${i + 1}(${ok ? '맞음' : '틀림'})을 골랐습니다.`)}>
                      <circle cx={cx} cy={cy} r={DOT_R} fill={tint(c, 35)} stroke={CB} strokeWidth={2.2} />
                      <text x={cx} y={cy + 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: c, fontSize: 11}}>
                        {ok ? '✓' : '✗'}
                      </text>
                    </g>
                  ) : (
                    <circle key={`d-${idx}-${i}`} cx={cx} cy={cy} r={DOT_R - 2} fill="none" stroke={MUTED} strokeWidth={1} strokeDasharray="2 2" opacity={0.55} />
                  );
                })}
                <g {...tipProps(pass ? `시도 ${names}를 고른 경우입니다. 맞은 시도가 하나 이상 들어 있어 통과입니다.` : `시도 ${names}를 고른 경우입니다. 틀린 시도만 골라서 통과하지 못합니다. 10가지 중 이 경우 하나뿐입니다.`)}>
                  <rect x={x0 + PILL_DX} y={y} width={PILL_W} height={PILL_H} rx={PILL_H / 2} fill={tint(pc, 20)} stroke={pc} strokeWidth={1.2} pointerEvents="all" />
                  <text x={x0 + PILL_DX + PILL_W / 2} y={y + 15} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: pc}}>
                    {pass ? '하나 이상 맞음' : '모두 틀림'}
                  </text>
                </g>
              </g>
            );
          })}

          <g {...tipProps(TIP.sum)}>
            <rect x={60} y={SUM_Y} width={W - 120} height={SUM_H} rx={8} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
            <text x={CX} y={SUM_Y + 18.5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
              pass@{K} = 통과 {COMBOS.length - FAIL_COUNT} ÷ 전체 {COMBOS.length} = {((COMBOS.length - FAIL_COUNT) / COMBOS.length).toFixed(1)}
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
