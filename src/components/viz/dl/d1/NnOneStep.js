import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// neural-network.md '계산': 입력 (1, 1)에 가중치 줄 둘을 곱해 더해 점수 (0.3, 0.5)가 나오는 한 단계를 선과 수로 보여 주는 정적 그림.
// 가중치는 본문과 같다: 첫 줄 (0.5, -0.2), 둘째 줄 (0.1, 0.4).
// 좌표: viewBox 460 x 214. 입력 상자 x 14~74, 출력 상자 x 196~256, 식은 x 280부터. 선 위 가중치 알약은 입력 쪽에서 35% 지점(PILL_T)에 모아 둔다.

const W = 460;
const H = 214;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X = [1, 1];
const WT = [
  [0.5, -0.2],
  [0.1, 0.4],
];
const S = WT.map((row) => row.reduce((a, w, i) => a + w * X[i], 0));
const MINUS = (v) => String(v).replace('-', '−');
const fmt = (v) => MINUS(Math.round(v * 100) / 100);

const BOX_W = 60;
const BOX_H = 40;
const IN_X = 14;
const OUT_X = 196;
const ROW_Y = [50, 130]; // 상자 위쪽
const MID = ROW_Y.map((y) => y + BOX_H / 2);
const PILL_T = 0.35;
const PILL_W = 40;
const PILL_H = 18;
const EQ_X = 282;

const NAMES = ['첫', '둘째'];

export default function NnOneStep() {
  const {tipProps, tipLayer} = useSvgTip();
  const x1 = IN_X + BOX_W;
  const x2 = OUT_X;
  const bestIdx = S[0] >= S[1] ? 0 : 1;

  return (
    <Viz
      title="곱하고 더하는 단계 하나: 입력 (1, 1)이 점수 (0.3, 0.5)가 되기까지"
      caption="선 위의 수가 가중치이고, 출력 칸 하나는 자기에게 들어오는 두 선의 가중치를 입력에 곱해 더합니다. 입력 칸 둘과 출력 칸 둘이라서 선이 네 줄입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="입력 x1과 x2는 모두 1이다. 첫 출력 칸에는 가중치 0.5와 마이너스 0.2가 곱해져 0.3이 나오고, 둘째 출력 칸에는 가중치 0.1과 0.4가 곱해져 0.5가 나온다. 점수가 큰 둘째 칸을 답으로 읽는다."
        >
          {/* 열 이름 */}
          <g {...tipProps('입력은 수 두 개입니다. 여기서는 둘 다 1입니다.')}>
            <text x={IN_X + BOX_W / 2} y={30} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              입력 x
            </text>
            <TipMark x={IN_X + BOX_W / 2} y={30} text="입력 x" bold dy={3} />
          </g>
          <g {...tipProps('입력에 선 위의 가중치를 곱해 더한 값입니다. 확률이 아니라서 음수가 나올 수 있고 합이 1도 아닙니다.')}>
            <text x={OUT_X + BOX_W / 2} y={30} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              점수 s
            </text>
            <TipMark x={OUT_X + BOX_W / 2} y={30} text="점수 s" bold dy={3} />
          </g>

          {/* 선 네 줄: 위에서 아래로 입력 -> 출력 */}
          {WT.map((row, k) =>
            row.map((w, i) => {
              const ya = MID[i];
              const yb = MID[k];
              return (
                <g key={`ln-${k}-${i}`} {...tipProps(`x${'₁₂'[i]}에서 ${NAMES[k]} 출력 칸 s${'₁₂'[k]}로 가는 선입니다. x${'₁₂'[i]}에 ${fmt(w)}를 곱해서 s${'₁₂'[k]}에 더합니다.`)}>
                  <line x1={x1 + 2} y1={ya} x2={x2 - 2} y2={yb} stroke={CA} strokeWidth={1.8} strokeOpacity={0.75} />
                  <line x1={x1 + 2} y1={ya} x2={x2 - 2} y2={yb} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
                </g>
              );
            })
          )}
          {WT.map((row, k) =>
            row.map((w, i) => {
              const ya = MID[i];
              const yb = MID[k];
              const px = x1 + (x2 - x1) * PILL_T;
              const py = ya + (yb - ya) * PILL_T;
              return (
                <g key={`pl-${k}-${i}`} {...tipProps(`가중치 ${fmt(w)}입니다. x${'₁₂'[i]}이 s${'₁₂'[k]}에 얼마나 반영되는지 정합니다. ${w < 0 ? '음수라서 점수를 깎습니다.' : '양수라서 점수를 올립니다.'}`)}>
                  <rect x={px - PILL_W / 2} y={py - PILL_H / 2} width={PILL_W} height={PILL_H} rx={PILL_H / 2} fill={SURF} stroke={CA} strokeWidth={1.4} />
                  <text x={px} y={py + 4.2} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fill: CA, fontVariantNumeric: 'tabular-nums'}}>
                    {fmt(w)}
                  </text>
                </g>
              );
            })
          )}

          {/* 입력 상자 */}
          {X.map((v, i) => (
            <g key={`in-${i}`} {...tipProps(`입력 칸 x${'₁₂'[i]}입니다. 값은 ${v}이고, 두 출력 칸 모두에게 이 값이 곱해져 갑니다.`)}>
              <rect x={IN_X} y={ROW_Y[i]} width={BOX_W} height={BOX_H} rx={7} fill={tint(CA, 14)} stroke={CA} strokeWidth={1.8} />
              <text x={IN_X + BOX_W / 2} y={ROW_Y[i] + 17} textAnchor="middle" className={s.ts}>
                {`x${'₁₂'[i]}`}
              </text>
              <text x={IN_X + BOX_W / 2} y={ROW_Y[i] + 34} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {v}
              </text>
            </g>
          ))}

          {/* 출력 상자 */}
          {S.map((v, k) => {
            const top = k === bestIdx;
            return (
              <g key={`out-${k}`} {...tipProps(`${NAMES[k]} 출력 칸입니다. 점수는 ${fmt(v)}입니다.${top ? ' 두 점수 중 큰 쪽이라 이 칸을 답으로 읽습니다.' : ''}`)}>
                <rect x={OUT_X} y={ROW_Y[k]} width={BOX_W} height={BOX_H} rx={7} fill={tint(CB, top ? 26 : 12)} stroke={CB} strokeWidth={top ? 3 : 1.6} />
                <text x={OUT_X + BOX_W / 2} y={ROW_Y[k] + 17} textAnchor="middle" className={s.ts}>
                  {`s${'₁₂'[k]}`}
                </text>
                <text x={OUT_X + BOX_W / 2} y={ROW_Y[k] + 34} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {fmt(v)}
                </text>
              </g>
            );
          })}

          {/* 식 */}
          {WT.map((row, k) => (
            <g key={`eq-${k}`} {...tipProps(`${NAMES[k]} 칸의 식입니다. 입력마다 가중치를 곱해서 더한 값이 s${'₁₂'[k]}입니다.`)}>
              <text x={EQ_X} y={MID[k] - 8} className={s.t} style={{fontWeight: 600}}>
                {`s${'₁₂'[k]} = ${fmt(row[0])} × ${X[0]} + ${row[1] < 0 ? `(${fmt(row[1])})` : fmt(row[1])} × ${X[1]}`}
              </text>
              <text x={EQ_X} y={MID[k] + 12} className={s.t} style={{fontWeight: 700, fill: CB}}>
                {`= ${fmt(S[k])}`}
              </text>
            </g>
          ))}

          <line x1={EQ_X - 12} y1={ROW_Y[0] - 8} x2={EQ_X - 12} y2={ROW_Y[1] + BOX_H + 8} stroke={LINE} strokeWidth={1} />
          <text x={W / 2} y={H - 8} textAnchor="middle" className={s.ts}>
            점수가 큰 s₂를 답으로 읽습니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
