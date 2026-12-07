import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 위: token 수 N이 4, 8, 16으로 늘 때 점수 표(뒤를 가린 아래 삼각형)와 새 token 한 줄의 칸 수.
// 아래: N = 16의 마지막 줄(주황)에서 token마다 읽는 비율. 대부분 거의 0이고 세 칸에 몰린다(설명용 값, 본문 SparseMask의 t16 행과 같은 key 1, 4, 16).
// 좌표: viewBox 460 x 458. 삼각형 바닥 y = 232, 막대 바닥 y = 410.

const W = 460;
const H = 458;
const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const BLUE = 'var(--va)';
const ORANGE = 'var(--vb)';

// 위 패널
const C = 12; // 칸 한 변
const SIZES = [
  {n: 4, x: 24},
  {n: 8, x: 108},
  {n: 16, x: 240},
];
const TRI_TOP = 40;
const TRI_BASE = TRI_TOP + 16 * C; // 232

// 아래 패널
const BAR_X = 38;
const BAR_STEP = 24;
const BAR_W = 18;
const BAR_BASE = 410;
const BAR_SCALE = 170;
const N16 = 16;
const BIG = {0: 0.27, 3: 0.36, 15: 0.27}; // key 1, 4, 16
const SMALL = (1 - 0.9) / 13; // 나머지 13칸은 합쳐서 10%
const ratio = (k) => (BIG[k] != null ? BIG[k] : SMALL);
const pct = (x) => `${Math.round(x * 100)}%`;
const cellsOf = (n) => (n * (n + 1)) / 2;

export default function SparseAttentionLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  const tipTable = (n) =>
    `token이 ${n}개일 때의 점수 표입니다. 한 칸이 (지금 token, 읽을 과거 token) 한 쌍의 점수이고, 뒤 token은 가려서 아래 삼각형 ${cellsOf(n)}칸만 계산합니다.`;

  return (
    <Viz
      title="길이가 늘 때 점수 표의 크기와, 한 token이 읽는 비율"
      caption="위: token 수가 4, 8, 16으로 늘 때 점수 표의 칸 수입니다. 주황 줄은 맨 마지막 token 하나가 새로 계산하는 점수 한 줄입니다. 아래: N = 16의 주황 줄 16칸에서 읽는 비율을 펼친 것입니다. 비율은 설명을 위한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 520}} role="img" aria-label="token 수가 늘면 점수 표 칸이 제곱으로 늘고, 마지막 token의 점수 한 줄에서는 세 칸에만 비율이 몰려 있는 그림">
          {/* 위: 삼각형 */}
          <g {...tipProps('점수 표는 token끼리 서로 얼마나 필요한지 매기는 표입니다. 행이 지금 token, 열이 읽을 후보인 과거 token이고, 생성 모델은 뒤를 가려서 아래 삼각형만 계산합니다.')}>
            <text x={24} y={22} className={s.t} style={{fontWeight: 700}}>점수 표 (뒤를 가린 아래 삼각형)</text>
            <TipMark x={24} y={22} text="점수 표 (뒤를 가린 아래 삼각형)" bold anchor="start" />
          </g>
          {SIZES.map(({n, x}) => {
            const top = TRI_BASE - n * C;
            return (
              <g key={n}>
                <g {...tipProps(tipTable(n))}>
                  {Array.from({length: n}, (_, q) =>
                    Array.from({length: q + 1}, (_, k) => (
                      <rect key={`${q}-${k}`} x={x + k * C + 0.5} y={top + q * C + 0.5} width={C - 1} height={C - 1} rx={2} fill={q === n - 1 ? ORANGE : tint(BLUE, 38)} fillOpacity={q === n - 1 ? 0.85 : 1} />
                    )),
                  )}
                </g>
                <g {...tipProps(`token이 ${n}개인 경우입니다. 생성하는 token 수가 아니라 지금까지 쌓인 context의 길이 N입니다.`)}>
                  <text x={x} y={TRI_BASE + 18} className={s.t} style={{fontWeight: 700}}>N = {n}</text>
                  <TipMark x={x} y={TRI_BASE + 18} text={`N = ${n}`} bold anchor="start" />
                </g>
                <g {...tipProps(`표 전체는 ${n} x ${n + 1} / 2 = ${cellsOf(n)}칸입니다. 길이가 2배가 되면 칸 수는 약 4배로 늡니다.`)}>
                  <text x={x} y={TRI_BASE + 34} className={s.ts}>표 {cellsOf(n)}칸</text>
                  <TipMark x={x} y={TRI_BASE + 34} text={`표 ${cellsOf(n)}칸`} size={11.5} anchor="start" />
                </g>
                <g {...tipProps(`decode에서 새 token 하나가 계산하는 점수 한 줄입니다. 앞의 ${n}개 token과 점수를 내야 해서 ${n}칸이고, 길이가 2배가 되면 이 줄도 2배가 됩니다.`)}>
                  <text x={x} y={TRI_BASE + 50} className={s.ts} style={{fill: ORANGE, fontWeight: 700}}>줄 {n}칸</text>
                  <TipMark x={x} y={TRI_BASE + 50} text={`줄 ${n}칸`} size={11.5} bold anchor="start" />
                </g>
              </g>
            );
          })}

          {/* 연결 */}
          <path d={`M${SIZES[2].x + 16 * C / 2} ${TRI_BASE + 58} L${SIZES[2].x + 16 * C / 2} ${TRI_BASE + 74}`} stroke={ORANGE} strokeWidth={2} fill="none" markerEnd="url(#sal-arrow)" />
          <defs>
            <marker id="sal-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0 L8 4 L0 8 z" fill={ORANGE} />
            </marker>
          </defs>
          <g {...tipProps('위 N = 16 삼각형의 맨 아래 주황 줄 16칸을 한 줄로 펼친 것이 아래 막대입니다.')}>
            <text x={24} y={TRI_BASE + 84} className={s.t} style={{fontWeight: 700}}>N = 16의 마지막 token: 앞 16개를 읽는 비율</text>
            <TipMark x={24} y={TRI_BASE + 84} text="N = 16의 마지막 token: 앞 16개를 읽는 비율" bold anchor="start" />
          </g>

          {/* 아래: 비율 막대 */}
          {Array.from({length: N16}, (_, k) => {
            const w = ratio(k);
            const h = Math.max(w * BAR_SCALE, 1.5);
            const x = BAR_X + k * BAR_STEP;
            const big = BIG[k] != null;
            return (
              <g key={k} {...tipProps(
                big
                  ? `t${k + 1}에 ${pct(w)}를 둡니다. 이 token의 value를 가장 많이 섞는 token 중 하나입니다. 비율은 합이 1이 되도록 정한 설명용 값입니다.`
                  : `t${k + 1}에 두는 비율은 약 ${(w * 100).toFixed(1)}%로 거의 0입니다. 그래도 점수는 계산해야 하고, 이런 칸이 16칸 중 13칸입니다.`,
              )}>
                <rect x={x - 3} y={BAR_BASE - 80} width={BAR_STEP - 2} height={104} fill="transparent" pointerEvents="all" />
                <rect x={x} y={BAR_BASE - h} width={BAR_W} height={h} rx={2} fill={big ? BLUE : 'var(--ifm-color-emphasis-500)'} />
                {big ? <text x={x + BAR_W / 2} y={BAR_BASE - h - 4} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>{pct(w)}</text> : null}
                <text x={x + BAR_W / 2} y={BAR_BASE + 16} textAnchor="middle" className={s.ts}>{k + 1}</text>
              </g>
            );
          })}
          <line x1={BAR_X - 4} y1={BAR_BASE} x2={BAR_X + N16 * BAR_STEP - 2} y2={BAR_BASE} stroke="var(--ifm-color-emphasis-400)" />
          <g {...tipProps('읽을 후보인 과거 token의 번호입니다. 1번이 맨 앞 token이고 16번이 지금 token 자신입니다.')}>
            <text x={BAR_X} y={BAR_BASE + 34} className={s.ts}>key 번호 (읽을 후보 token)</text>
            <TipMark x={BAR_X} y={BAR_BASE + 34} text="key 번호 (읽을 후보 token)" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('거의 0인 13칸을 모두 더해도 약 10%입니다. 이 칸들의 점수 계산은 결과에 거의 영향을 주지 못하는데도 매번 해야 합니다.')}>
            <text x={BAR_X + 4 * BAR_STEP} y={BAR_BASE - 40} className={s.ts} style={{fontWeight: 700}}>거의 0인 13칸을 합쳐도 10%</text>
            <TipMark x={BAR_X + 4 * BAR_STEP} y={BAR_BASE - 40} text="거의 0인 13칸을 합쳐도 10%" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps('세 칸의 비율을 더하면 90%입니다. 출력은 이 세 token의 value가 대부분을 이룹니다.')}>
            <text x={BAR_X + 4 * BAR_STEP} y={BAR_BASE - 72} className={s.ts} style={{fontWeight: 700, fill: BLUE}}>1, 4, 16번 세 칸이 90%</text>
            <TipMark x={BAR_X + 4 * BAR_STEP} y={BAR_BASE - 72} text="1, 4, 16번 세 칸이 90%" size={11.5} bold anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
