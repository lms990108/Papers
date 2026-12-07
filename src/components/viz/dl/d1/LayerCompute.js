import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// layer.md '계산': 입력 z = (1, -1)이 곱하고 더해 점수 a = (0.7, -0.3)이 되고, ReLU를 거쳐 출력 h = (0.7, 0)이 되는 층 하나를 보여 주는 정적 그림.
// 가중치는 본문과 같다: 첫 줄 (0.5, -0.2), 둘째 줄 (0.1, 0.4). 바이어스 b = 0.
// 색: 곱하고 더하기는 파랑(--va), 활성화는 주황(--vb), 잘려 나간 값은 빨강(--vbad).
// 좌표: viewBox 460 x 214. 입력 상자 x 10~70, 점수 상자 x 200~260, 출력 상자 x 390~450. 가중치 알약은 입력 쪽 35% 지점에 모은다.

const W = 460;
const H = 214;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const Z = [1, -1];
const WT = [
  [0.5, -0.2],
  [0.1, 0.4],
];
const A = WT.map((row) => row.reduce((acc, w, i) => acc + w * Z[i], 0));
const H_OUT = A.map((v) => Math.max(0, v));
const SUB = ['₁', '₂'];
const NAMES = ['첫', '둘째'];
const MINUS = (v) => String(Math.round(v * 100) / 100 + 0).replace('-', '−');

const BOX_W = 60;
const BOX_H = 40;
const ZX = 10;
const AX = 200;
const HX = 390;
const ROW_Y = [52, 132];
const MID = ROW_Y.map((y) => y + BOX_H / 2);
const PILL_T = 0.35;
const PILL_W = 40;
const PILL_H = 18;

function ValueBox({x, y, name, value, color, bad, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={BOX_W} height={BOX_H} rx={7} fill={tint(bad ? BAD : color, bad ? 16 : 14)} stroke={bad ? BAD : color} strokeWidth={bad ? 2.4 : 1.8} />
      <text x={x + BOX_W / 2} y={y + 17} textAnchor="middle" className={s.ts}>
        {name}
      </text>
      <text x={x + BOX_W / 2} y={y + 34} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: bad ? BAD : undefined}}>
        {MINUS(value)}
      </text>
    </g>
  );
}

export default function LayerCompute() {
  const {tipProps, tipLayer} = useSvgTip();
  const x1 = ZX + BOX_W;
  const x2 = AX;

  return (
    <Viz
      title="층 하나: 곱하고 더한 뒤 활성화 함수를 씌우기"
      caption="입력 (1, −1)에 가중치를 곱해 더해 점수 (0.7, −0.3)을 얻고, 칸마다 ReLU를 씌워 출력 (0.7, 0)을 얻습니다. 둘째 칸은 음수라서 0으로 잘립니다. 이 예는 바이어스가 0입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="입력 z는 1과 마이너스 1이다. 가중치 0.5, 마이너스 0.2, 0.1, 0.4를 곱해 더하면 점수 a는 0.7과 마이너스 0.3이다. 활성화 함수 ReLU가 음수를 0으로 잘라 출력 h는 0.7과 0이 된다."
        >
          <defs>
            <marker id="lcArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={CB} />
            </marker>
          </defs>

          {/* 열 이름 */}
          <g {...tipProps('앞 단계에서 온 벡터입니다. 여기서는 수 두 개 (1, −1)입니다.')}>
            <text x={ZX + BOX_W / 2} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              입력 z
            </text>
            <TipMark x={ZX + BOX_W / 2} y={32} text="입력 z" bold dy={3} />
          </g>
          <g {...tipProps('입력에 가중치를 곱해 더한 값(바이어스 b는 0)입니다. 활성화 함수를 씌우기 전이라서 음수도 그대로 나옵니다.')}>
            <text x={AX + BOX_W / 2} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              점수 a
            </text>
            <TipMark x={AX + BOX_W / 2} y={32} text="점수 a" bold dy={3} />
          </g>
          <g {...tipProps('점수에 활성화 함수를 씌운 값이고, 이 층의 출력입니다. 다음 층이 있으면 그 층의 입력이 됩니다.')}>
            <text x={HX + BOX_W / 2} y={32} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              출력 h
            </text>
            <TipMark x={HX + BOX_W / 2} y={32} text="출력 h" bold dy={3} />
          </g>

          {/* 곱하고 더하기: 입력 -> 점수 */}
          {WT.map((row, k) =>
            row.map((w, i) => (
              <g key={`ln-${k}-${i}`} {...tipProps(`z${SUB[i]}에서 ${NAMES[k]} 점수 a${SUB[k]}로 가는 선입니다. z${SUB[i]}에 ${MINUS(w)}를 곱해 a${SUB[k]}에 더합니다.`)}>
                <line x1={x1 + 2} y1={MID[i]} x2={x2 - 2} y2={MID[k]} stroke={CA} strokeWidth={1.8} strokeOpacity={0.75} />
                <line x1={x1 + 2} y1={MID[i]} x2={x2 - 2} y2={MID[k]} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
              </g>
            ))
          )}
          {WT.map((row, k) =>
            row.map((w, i) => {
              const px = x1 + (x2 - x1) * PILL_T;
              const py = MID[i] + (MID[k] - MID[i]) * PILL_T;
              return (
                <g key={`pl-${k}-${i}`} {...tipProps(`가중치 ${MINUS(w)}입니다. z${SUB[i]}이 a${SUB[k]}에 얼마나 반영되는지 정합니다.`)}>
                  <rect x={px - PILL_W / 2} y={py - PILL_H / 2} width={PILL_W} height={PILL_H} rx={PILL_H / 2} fill={SURF} stroke={CA} strokeWidth={1.4} />
                  <text x={px} y={py + 4.2} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fill: CA, fontVariantNumeric: 'tabular-nums'}}>
                    {MINUS(w)}
                  </text>
                </g>
              );
            })
          )}

          {/* 활성화: 점수 -> 출력, 같은 칸끼리 */}
          {A.map((v, k) => {
            const clipped = v < 0;
            const lx = AX + BOX_W + 2;
            const rx = HX - 2;
            const mx = (lx + rx) / 2;
            return (
              <g
                key={`act-${k}`}
                {...tipProps(
                  clipped
                    ? `a${SUB[k]} = ${MINUS(v)}는 음수라서 ReLU가 0으로 자릅니다. 칸마다 같은 함수를 따로 씌웁니다.`
                    : `a${SUB[k]} = ${MINUS(v)}는 0 이상이라서 ReLU를 그대로 지나갑니다. 칸마다 같은 함수를 따로 씌웁니다.`
                )}
              >
                <line x1={lx} y1={MID[k]} x2={rx} y2={MID[k]} stroke={CB} strokeWidth={2} markerEnd="url(#lcArrow)" />
                <line x1={lx} y1={MID[k]} x2={rx} y2={MID[k]} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                <rect x={mx - 26} y={MID[k] - 10} width={52} height={20} rx={10} fill={SURF} stroke={CB} strokeWidth={1.5} />
                <text x={mx} y={MID[k] + 4.5} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CB}}>
                  ReLU
                </text>
              </g>
            );
          })}

          {/* 상자 */}
          {Z.map((v, i) => (
            <ValueBox key={`z-${i}`} x={ZX} y={ROW_Y[i]} name={`z${SUB[i]}`} value={v} color={CA} tipProps={tipProps} tip={`입력 칸 z${SUB[i]}입니다. 값은 ${MINUS(v)}이고 두 점수 칸 모두에 곱해져 들어갑니다.`} />
          ))}
          {A.map((v, k) => (
            <ValueBox key={`a-${k}`} x={AX} y={ROW_Y[k]} name={`a${SUB[k]}`} value={v} color={CA} tipProps={tipProps} tip={`${NAMES[k]} 점수 칸입니다. 입력에 가중치 줄 ${k + 1}을 곱해 더한 ${MINUS(v)}입니다.`} />
          ))}
          {H_OUT.map((v, k) => (
            <ValueBox
              key={`h-${k}`}
              x={HX}
              y={ROW_Y[k]}
              name={`h${SUB[k]}`}
              value={v}
              color={CB}
              bad={A[k] < 0}
              tipProps={tipProps}
              tip={A[k] < 0 ? `${NAMES[k]} 출력 칸입니다. 점수 ${MINUS(A[k])}가 0으로 잘려 0이 되었습니다.` : `${NAMES[k]} 출력 칸입니다. 점수 ${MINUS(A[k])}가 그대로 지나와 ${MINUS(v)}입니다.`}
            />
          ))}

          <text x={AX + BOX_W + 2 + (HX - AX - BOX_W - 4) / 2} y={H - 10} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
            음수만 0으로 자르고 양수는 그대로 둡니다
          </text>
          <line x1={ZX} y1={H - 26} x2={W - 10} y2={H - 26} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
