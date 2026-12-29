import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 경사하강법이 필요한 이유를 두 장면으로 보여 주는 정적 그림.
// 위: 가중치마다 후보를 10개씩 잡고 전부 시도하면 조합 수가 어떻게 불어나는가(표).
// 아래: 오차 E(w) = (w - 3)^2 의 곡선에서 w = 0 자리에 서서, w를 0.1만 올려 보고 오차가 내리막인 쪽(오른쪽)을 알아내는 장면.
// 색: 파랑(--va) 곡선, 빨강(--vbad) 지금 자리, 보라(--vc) 조금 올려 본 자리, 초록(--vok) 기울기(접선)와 정답, 주황(--vb) 한 step.
// 좌표: viewBox 460 x 396. 위 패널 y 0~178(표 행 y 36~170), 구분선 y 188, 아래 패널 y 200~396(축 바닥 y 352).

const W = 460;
const H = 396;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const COK = 'var(--vok)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// ---------- 위 패널: 전부 시도해 보기 ----------
const TB_X = 24;
const TB_W = W - 48;
const COL_A = TB_X + 14; // 가중치 개수 글자
const COL_B = TB_X + 150; // 조합 수 글자(왼쪽 기준)
const HEAD_Y = 34;
const ROW_Y0 = 44;
const ROW_H = 26;
const ROWS = [
  {n: '1개', count: '10가지', tip: '가중치가 1개이면 후보 10개를 모두 넣어 보면 됩니다. 오차를 10번 재면 끝납니다.'},
  {n: '2개', count: '100가지', tip: '가중치가 2개이면 후보 10개와 10개를 짝지으니 10 × 10 = 100가지입니다.'},
  {n: '3개', count: '1,000가지', tip: '가중치가 3개이면 10 × 10 × 10 = 1,000가지입니다. 가중치가 하나 늘 때마다 10배가 됩니다.'},
  {n: '10개', count: '100억 가지', tip: '가중치가 10개만 돼도 10을 열 번 곱한 100억 가지입니다. 한 가지에 1초씩 걸리면 300년이 넘게 걸립니다.'},
  {n: '79,510개', count: '10', exp: '79510', bad: true, tip: '784 → 100 → 10 망의 가중치 수입니다. 10을 79,510번 곱한 수라서 1 뒤에 0이 79,510개 붙습니다. 관측 가능한 우주의 원자가 약 10⁸⁰개이니 비교가 되지 않습니다.'},
];
const TIP_COL_N = '신경망에서 값을 정해야 하는 가중치의 개수입니다.';
const TIP_COL_C = '가중치마다 후보를 10개씩 잡았을 때, 오차를 재 봐야 하는 가중치 조합의 수입니다.';

// ---------- 아래 패널: 발밑만 보기 ----------
const HEAD2_Y = 208;
const L = 64;
const R = 430;
const T = 226;
const B = 352;
const E_MAX = 10;
const px = (w) => L + (w / 6) * (R - L);
const py = (e) => B - (e / E_MAX) * (B - T);
const E = (w) => (w - 3) * (w - 3);
const CURVE = Array.from({length: 61}, (_, i) => {
  const w = i / 10;
  return `${px(w).toFixed(1)},${py(E(w)).toFixed(1)}`;
}).join(' ');
const W_NOW = 0;
const W_PROBE = 0.1;
const W_NEXT = 0.6;
const TAN_TO = 1.4; // 접선을 그리는 오른쪽 끝(E = 9 - 6w = 0.6)

const CALL_X = 150;
const CALL_Y = 222;
const CALL_W = 224;
const CALL_H = 70;

export default function GdProblemSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  const ballX = px(W_NOW);
  const ballY = py(E(W_NOW));
  const probeX = px(W_PROBE);
  const probeY = py(E(W_PROBE));

  return (
    <Viz
      title="모든 값을 시도해 볼 수 없을 때, 발밑의 기울기로 내려가기"
      caption="위: 가중치마다 후보를 10개씩 잡고 전부 시도할 때 조합 수가 불어나는 모습입니다. 아래: 오차 곡선 위에서 w = 0에 서서 w를 0.1만 올려 보고, 오차가 줄어드는 쪽으로 한 step 가는 장면입니다. 정답 3은 이 예에서만 미리 아는 값이고, 실제 학습에서는 모릅니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="위 표는 가중치마다 후보를 10개씩 잡을 때 조합 수를 보여 준다. 가중치 1개는 10가지, 2개는 100가지, 3개는 1000가지, 10개는 100억 가지이고, 79510개이면 10의 79510제곱 가지라서 모두 시도할 수 없다. 아래 그림은 오차 곡선 E가 w 빼기 3의 제곱일 때 w가 0인 자리에서 w를 0.1 올려 보면 오차가 9에서 8.41로 줄어드니 오른쪽이 내리막임을 알아내고 w를 0.6으로 한 step 옮기는 모습이다."
        >
          <defs>
            <marker id="gdpArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={CB} />
            </marker>
          </defs>

          {/* ---------- 위 패널: 전부 시도해 보기 ---------- */}
          <text x={W / 2} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            전부 시도해 보기 (가중치마다 후보 10개)
          </text>

          <g {...tipProps(TIP_COL_N)}>
            <rect x={COL_A - 6} y={HEAD_Y - 14} width={100} height={20} fill="transparent" pointerEvents="all" />
            <text x={COL_A} y={HEAD_Y} className={s.ts} style={{fontWeight: 700}}>
              가중치 개수
            </text>
            <TipMark x={COL_A} y={HEAD_Y} text="가중치 개수" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps(TIP_COL_C)}>
            <rect x={COL_B - 6} y={HEAD_Y - 14} width={150} height={20} fill="transparent" pointerEvents="all" />
            <text x={COL_B} y={HEAD_Y} className={s.ts} style={{fontWeight: 700}}>
              시도해 볼 조합 수
            </text>
            <TipMark x={COL_B} y={HEAD_Y} text="시도해 볼 조합 수" size={11.5} bold anchor="start" />
          </g>

          {ROWS.map((r, i) => {
            const y = ROW_Y0 + i * ROW_H;
            const col = r.bad ? CBAD : BASE;
            return (
              <g key={r.n} {...tipProps(r.tip)}>
                <rect
                  x={TB_X}
                  y={y}
                  width={TB_W}
                  height={ROW_H - 3}
                  rx={6}
                  fill={r.bad ? tint(CBAD, 14) : 'none'}
                  stroke={r.bad ? CBAD : LINE}
                  strokeWidth={r.bad ? 1.8 : 1}
                  pointerEvents="all"
                />
                <text x={COL_A} y={y + 17} className={s.t} style={{fontWeight: r.bad ? 700 : 500, fill: col}}>
                  {r.n}
                </text>
                <text x={COL_B} y={y + 17} className={s.t} style={{fontWeight: r.bad ? 700 : 500, fill: col, fontVariantNumeric: 'tabular-nums'}}>
                  {r.count}
                  {r.exp ? (
                    <>
                      <tspan dy={-6} fontSize={10}>{r.exp}</tspan>
                      <tspan dy={6}>가지</tspan>
                    </>
                  ) : null}
                </text>
                {r.bad ? (
                  <text x={TB_X + TB_W - 10} y={y + 17} textAnchor="end" className={s.ts} style={{fill: CBAD, fontWeight: 700}}>
                    다 확인할 수 없음
                  </text>
                ) : null}
              </g>
            );
          })}

          <line x1={16} y1={190} x2={W - 16} y2={190} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 발밑만 보기 ---------- */}
          <text x={W / 2} y={HEAD2_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            발밑만 보기: 조금 올려 보고 내리막인 쪽으로
          </text>

          {/* 축 */}
          <line x1={L} y1={B} x2={R} y2={B} stroke="var(--ifm-color-emphasis-500)" />
          <line x1={L} y1={T} x2={L} y2={B} stroke="var(--ifm-color-emphasis-400)" />
          {[0, 1, 2, 3, 4, 5, 6].map((v) => (
            <g key={v}>
              <line x1={px(v)} y1={B} x2={px(v)} y2={B + 4} stroke="var(--ifm-color-emphasis-500)" />
              <text x={px(v)} y={B + 17} textAnchor="middle" className={s.ts}>
                {v}
              </text>
            </g>
          ))}
          <g {...tipProps('파라미터 w의 값입니다. 가중치 하나만 움직이는 가장 작은 예라서 가로축이 w 하나입니다.')}>
            <rect x={R - 14} y={B + 20} width={22} height={18} fill="transparent" pointerEvents="all" />
            <text x={R} y={B + 32} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>
              w
            </text>
            <TipMark x={R} y={B + 32} text="w" size={11.5} bold anchor="end" />
          </g>
          <g {...tipProps('오차(loss)입니다. 예측이 정답과 얼마나 다른지를 수 하나로 적은 값이고, 이 곡선에서는 E = (w − 3)²입니다.')}>
            <rect x={4} y={T - 18} width={52} height={18} fill="transparent" pointerEvents="all" />
            <text x={6} y={T - 5} className={s.ts} style={{fontWeight: 700}}>
              오차 E
            </text>
            <TipMark x={6} y={T - 5} text="오차 E" size={11.5} bold anchor="start" />
          </g>

          {/* 정답 */}
          <g {...tipProps('오차가 가장 작은 w입니다. 이 예에서는 E = (w − 3)²이 0이 되는 3인데, 실제 학습에서는 이 값을 모르는 채 기울기만 보고 찾아갑니다.')}>
            <rect x={px(3) - 28} y={B - 26} width={56} height={26 + 44} fill="transparent" pointerEvents="all" />
            <line x1={px(3)} y1={B} x2={px(3)} y2={B - 26} stroke={COK} strokeWidth={1.5} strokeDasharray="4 3" />
            <circle cx={px(3)} cy={B} r={4} fill={COK} />
            <text x={px(3)} y={B + 33} textAnchor="middle" className={s.ts} style={{fill: COK, fontWeight: 700}}>
              정답 3
            </text>
            <TipMark x={px(3)} y={B + 33} text="정답 3" size={11.5} bold />
          </g>

          {/* 곡선 */}
          <polyline points={CURVE} fill="none" stroke={CA} strokeWidth={3} />
          <polyline points={CURVE} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps('오차 곡선 E(w) = (w − 3)²입니다. w가 3에서 멀어질수록 오차가 커지고, w = 0이나 6에서는 9입니다.')} />

          {/* 접선(기울기) */}
          <g {...tipProps('지금 자리의 기울기입니다. w를 1 올리면 E가 6 줄어드는 비율이라서 −6이고, 직선이 오른쪽 아래로 향합니다.')}>
            <line x1={px(0)} y1={py(E(0))} x2={px(TAN_TO)} y2={py(E(0) - 6 * TAN_TO)} stroke={COK} strokeWidth={3} strokeLinecap="round" />
            <line x1={px(0)} y1={py(E(0))} x2={px(TAN_TO)} y2={py(E(0) - 6 * TAN_TO)} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
          {/* w를 0.1 올려 본 자리: 직각 삼각형으로 변화량을 보여 준다 */}
          <line x1={ballX} y1={ballY} x2={probeX} y2={ballY} stroke={MUTED} strokeWidth={1} strokeDasharray="2 2" />
          <line x1={probeX} y1={ballY} x2={probeX} y2={probeY} stroke={MUTED} strokeWidth={1} strokeDasharray="2 2" />
          <line x1={probeX + 4} y1={probeY - 3} x2={CALL_X} y2={CALL_Y + 28} stroke={CC} strokeWidth={1.2} />
          <g {...tipProps('w를 0에서 0.1로 조금 올려 본 자리입니다. 오차가 9에서 8.41로 0.59 줄었으니, 오른쪽이 내리막이라는 것을 알 수 있습니다.')}>
            <circle cx={probeX} cy={probeY} r={10} fill="transparent" pointerEvents="all" />
            <circle cx={probeX} cy={probeY} r={4} fill={SURF} stroke={CC} strokeWidth={2} />
          </g>

          {/* 지금 자리 */}
          <g {...tipProps('지금 서 있는 자리입니다. 시작은 w = 0이고 여기서의 오차는 (0 − 3)² = 9입니다.')}>
            <circle cx={ballX} cy={ballY} r={12} fill="transparent" pointerEvents="all" />
            <circle cx={ballX} cy={ballY} r={7} fill={CBAD} stroke={SURF} strokeWidth={2} />
          </g>

          {/* 설명 상자 */}
          <g {...tipProps('기울기는 w를 조금 올릴 때 오차가 변하는 비율입니다. 0.59 ÷ 0.1 = 5.9로 대략 −6이고, 곡선의 식에서 계산한 정확한 값 2(w − 3) = −6과 같은 쪽을 가리킵니다.')}>
            <rect x={CALL_X} y={CALL_Y} width={CALL_W} height={CALL_H} rx={8} fill={SURF} stroke={CC} strokeWidth={1.5} pointerEvents="all" />
            <text x={CALL_X + 12} y={CALL_Y + 17} className={s.ts} style={{fill: CBAD, fontWeight: 700}}>
              지금 자리 w = 0, 오차 E = 9
            </text>
            <text x={CALL_X + 12} y={CALL_Y + 33} className={s.ts} style={{fill: CC, fontWeight: 700}}>
              w를 0.1 올려 보면 E = 8.41 (0.59 줄어듦)
            </text>
            <text x={CALL_X + 12} y={CALL_Y + 49} className={s.ts}>
              올리면 줄어드니 오른쪽이 내리막입니다
            </text>
            <text x={CALL_X + 12} y={CALL_Y + 65} className={s.ts} style={{fill: COK, fontWeight: 700}}>
              초록 직선이 그 자리의 기울기: −6
            </text>
            <TipMark x={CALL_X + 12} y={CALL_Y + 65} text="초록 직선이 그 자리의 기울기: −6" size={11.5} bold anchor="start" />
          </g>

          {/* 한 step */}
          <g {...tipProps('내리막인 오른쪽으로 한 step 가는 길이입니다. learning rate 0.1에서 w = 0 − 0.1 × (−6) = 0.6으로 옮깁니다.')}>
            <line x1={px(W_NOW)} y1={B - 9} x2={px(W_NEXT) - 1} y2={B - 9} stroke={CB} strokeWidth={3} markerEnd="url(#gdpArrow)" />
            <line x1={px(W_NOW)} y1={B - 9} x2={px(W_NEXT)} y2={B - 9} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={L} y={B + 33} className={s.ts} style={{fill: CB, fontWeight: 700}}>
              한 step: w를 0.6으로
            </text>
            <TipMark x={L} y={B + 33} text="한 step: w를 0.6으로" size={11.5} bold anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
