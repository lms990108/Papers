import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 기울기를 구하는 일의 어려움 둘을 보여 주는 정적 그림.
// 위: 두 단계 망에서 정답 t와 비교할 수 있는 곳은 마지막 출력 y뿐이고, 중간 값 a와 h에는 정답이 없다.
// 아래: 가중치를 하나씩 올려 보며 오차를 다시 재면 순방향이 가중치 수만큼 필요하고, 역전파는 순방향 1번과 역방향 1번이면 된다.
// 색: 파랑(--va) 순방향 값, 주황(--vb) 역방향, 초록(--vok) 정답과 역전파의 결과, 빨강(--vbad) 정답 없음과 70억 번.
// 좌표: viewBox 460 x 376. 위 패널 y 0~148, 구분선 y 160, 아래 패널 y 180~376.

const W = 460;
const H = 376;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// ---------- 위 패널: 중간 층에는 정답이 없다 ----------
const BOX_H = 32;
const BOX_W = 84;
const NODE_Y = 34;
const NODES = [
  {cx: 52, label: '입력 x', color: CA, tag: '입력 데이터', tagColor: MUTED, tip: '네트워크에 넣는 값입니다. 이 예에서는 x = 1이고, 학습 데이터에 이미 들어 있습니다.', tagTip: '입력은 데이터가 주는 값이라 따로 맞출 정답이 없고, 맞출 필요도 없습니다.'},
  {cx: 152, label: 'a = w₁x', color: CA, tag: '정답 없음', tagColor: CBAD, bad: true, tip: '입력에 가중치 w₁을 곱한 중간 값입니다. 첫 층의 계산 결과입니다.', tagTip: '데이터에는 a가 얼마여야 하는지 적혀 있지 않습니다. a가 정답에서 얼마나 벗어났는지 직접 잴 수 없습니다.'},
  {cx: 252, label: 'h = tanh(a)', color: CA, tag: '정답 없음', tagColor: CBAD, bad: true, tip: 'a를 tanh(값을 −1과 1 사이로 누르는 함수)에 통과시킨 중간 값입니다.', tagTip: 'h도 데이터에 정답이 없습니다. 그런데도 h 앞의 w₁은 고쳐야 합니다.'},
  {cx: 352, label: '출력 y = w₂h', color: CA, tip: '마지막 출력, 곧 모델의 예측입니다. 정답과 비교할 수 있는 곳은 여기뿐입니다.'},
];
const ANS_Y = 112;
const ANS_W = 112;

// ---------- 아래 패널: 기울기를 구하는 두 길 ----------
const B_HEAD_Y = 182;
const R1_Y = 206;
const R2_Y = 294;
const ROW_BOX_H = 34;
const R1_ITEMS = [
  {l1: '가중치 1', tip: '첫 번째 가중치를 조금 올려 보고, 순방향 계산을 한 번 다시 해서 오차가 얼마나 변했는지 잽니다. 그 변화가 이 가중치의 기울기입니다.'},
  {l1: '가중치 2', tip: '두 번째 가중치로 같은 일을 처음부터 다시 합니다. 앞에서 한 계산을 재사용하지 못합니다.'},
  {l1: '가중치 3', tip: '세 번째 가중치도 순방향 1번이 듭니다.'},
  {l1: '…', dots: true, tip: '가중치마다 이 일이 한 번씩 이어집니다.'},
  {l1: '가중치 70억', tip: '70억 개 모델이면 마지막 가중치까지 순방향이 한 번씩 더 필요합니다.'},
];
const R1_X0 = 24;
const R1_W = 70;
const R1_GAP = 12;

export default function BackpropProblemSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  const nodeBottom = NODE_Y + BOX_H;

  return (
    <Viz
      title="기울기를 구하는 일의 두 가지 어려움"
      caption="위: 정답은 마지막 출력에만 붙어 있어서 앞쪽 층의 중간 값이 얼마여야 하는지는 데이터가 알려 주지 않습니다. 아래: 가중치를 하나씩 올려 보며 기울기를 재면 순방향 계산이 가중치 수만큼 필요하지만, 역전파는 순방향 한 번과 역방향 한 번이면 됩니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="위 그림은 입력 x, 중간 값 a, 중간 값 h, 출력 y가 이어진 망에서 정답 t와 비교할 수 있는 곳이 마지막 출력 y뿐이고 a와 h에는 정답이 없음을 보여 준다. 아래 그림은 가중치를 하나씩 올려 보며 오차를 재면 가중치 70억 개 모델에서 순방향이 70억 번 넘게 필요하고, 역전파는 순방향 한 번과 역방향 한 번이면 모든 가중치의 기울기가 나옴을 보여 준다."
        >
          <defs>
            <marker id="bpsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="bpsArrowOk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={COK} />
            </marker>
          </defs>

          {/* ---------- 위 패널 ---------- */}
          <text x={W / 2} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            중간 층에는 정답이 없다
          </text>

          {NODES.slice(0, -1).map((n, i) => (
            <line
              key={`arr-${i}`}
              x1={n.cx + BOX_W / 2 + 2}
              y1={NODE_Y + BOX_H / 2}
              x2={NODES[i + 1].cx - BOX_W / 2 - 3}
              y2={NODE_Y + BOX_H / 2}
              stroke={MUTED}
              strokeWidth={1.5}
              markerEnd="url(#bpsArrow)"
            />
          ))}

          {NODES.map((n) => (
            <g key={n.label}>
              <g {...tipProps(n.tip)}>
                <rect x={n.cx - BOX_W / 2} y={NODE_Y} width={BOX_W} height={BOX_H} rx={7} fill={tint(n.color, 14)} stroke={n.color} strokeWidth={1.5} pointerEvents="all" />
                <text x={n.cx} y={NODE_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                  {n.label}
                </text>
                <TipMark x={n.cx} y={NODE_Y + 20} text={n.label} bold />
              </g>
              {n.tag ? (
                <g {...tipProps(n.tagTip)}>
                  <line x1={n.cx} y1={nodeBottom + 2} x2={n.cx} y2={nodeBottom + 12} stroke={n.tagColor} strokeWidth={1.2} strokeDasharray="2 2" />
                  <rect
                    x={n.cx - 38}
                    y={nodeBottom + 13}
                    width={76}
                    height={22}
                    rx={6}
                    fill={n.bad ? tint(CBAD, 10) : 'none'}
                    stroke={n.tagColor}
                    strokeWidth={1.2}
                    strokeDasharray={n.bad ? '4 3' : undefined}
                    pointerEvents="all"
                  />
                  <text x={n.cx} y={nodeBottom + 28} textAnchor="middle" className={s.ts} style={{fill: n.tagColor, fontWeight: 700}}>
                    {n.tag}
                  </text>
                  <TipMark x={n.cx} y={nodeBottom + 28} text={n.tag} size={11.5} bold />
                </g>
              ) : null}
            </g>
          ))}

          {/* 출력 y와 정답 t: 정답과 맞대어 볼 수 있는 곳은 여기뿐 */}
          <g {...tipProps('예측 y와 정답 t의 차이를 제곱한 값이 오차 E = (y − t)²입니다. 정답과 맞대어 오차를 재는 곳은 마지막 출력뿐입니다.')}>
            <line x1={NODES[3].cx} y1={nodeBottom + 2} x2={NODES[3].cx} y2={ANS_Y - 3} stroke={COK} strokeWidth={2} markerStart="url(#bpsArrowOk)" markerEnd="url(#bpsArrowOk)" />
            <line x1={NODES[3].cx} y1={nodeBottom + 2} x2={NODES[3].cx} y2={ANS_Y - 3} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <text x={NODES[3].cx + 10} y={(nodeBottom + ANS_Y) / 2 + 4} className={s.ts} style={{fill: COK, fontWeight: 700}}>
              맞대어 오차 E
            </text>
            <TipMark x={NODES[3].cx + 10} y={(nodeBottom + ANS_Y) / 2 + 4} text="맞대어 오차 E" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps('데이터에 붙어 있는 정답입니다. 이 예에서는 t = 0입니다. 정답은 마지막 출력에 대해서만 주어집니다.')}>
            <rect x={NODES[3].cx - ANS_W / 2} y={ANS_Y} width={ANS_W} height={BOX_H} rx={7} fill={tint(COK, 14)} stroke={COK} strokeWidth={1.8} pointerEvents="all" />
            <text x={NODES[3].cx} y={ANS_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              정답 t = 0
            </text>
            <TipMark x={NODES[3].cx} y={ANS_Y + 20} text="정답 t = 0" bold />
          </g>

          <line x1={16} y1={160} x2={W - 16} y2={160} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널 ---------- */}
          <text x={W / 2} y={B_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            기울기를 구하는 두 길 (가중치 70억 개 모델)
          </text>

          {/* ① 하나씩 올려 보기 */}
          <g {...tipProps('가중치를 하나씩 조금 올려 보고, 그때마다 순방향 계산을 다시 해서 오차가 변한 정도를 재는 방법입니다.')}>
            <rect x={24} y={R1_Y - 12} width={W - 48} height={16} fill="transparent" pointerEvents="all" />
            <text x={24} y={R1_Y} className={s.ts} style={{fill: CBAD, fontWeight: 700}}>
              하나씩 올려 보고 오차를 다시 재기
            </text>
            <TipMark x={24} y={R1_Y} text="하나씩 올려 보고 오차를 다시 재기" size={11.5} bold anchor="start" />
          </g>
          {R1_ITEMS.map((it, i) => {
            const x = R1_X0 + i * (R1_W + R1_GAP);
            const by = R1_Y + 8;
            return (
              <g key={it.l1} {...tipProps(it.tip)}>
                <rect x={x} y={by} width={R1_W} height={ROW_BOX_H} rx={7} fill={it.dots ? 'none' : tint(CA, 12)} stroke={it.dots ? 'transparent' : CA} strokeWidth={1.3} pointerEvents="all" />
                <text x={x + R1_W / 2} y={by + (it.dots ? 22 : 15)} textAnchor="middle" className={s.ts} style={{fontWeight: 600, fontSize: it.dots ? 16 : undefined}}>
                  {it.l1}
                </text>
                {it.dots ? null : (
                  <text x={x + R1_W / 2} y={by + 29} textAnchor="middle" className={s.ts}>
                    순방향 1번
                  </text>
                )}
              </g>
            );
          })}
          <g {...tipProps('가중치가 70억 개이면 순방향이 70억 번 넘게 필요합니다. 한 걸음 고치려고 이만큼 계산하는 것은 쓸 수 없습니다.')}>
            <rect x={24} y={R1_Y + 8 + ROW_BOX_H + 6} width={W - 48} height={20} fill="transparent" pointerEvents="all" />
            <text x={24} y={R1_Y + 8 + ROW_BOX_H + 21} className={s.t} style={{fill: CBAD, fontWeight: 700}}>
              한 걸음에 순방향 70억 번 넘게
            </text>
            <TipMark x={24} y={R1_Y + 8 + ROW_BOX_H + 21} text="한 걸음에 순방향 70억 번 넘게" bold anchor="start" />
          </g>

          {/* ② 역전파 */}
          <g {...tipProps('출력의 오차에서 시작해 신호를 뒤로 넘기며 모든 가중치의 기울기를 한꺼번에 구하는 방법입니다.')}>
            <rect x={24} y={R2_Y - 12} width={W - 48} height={16} fill="transparent" pointerEvents="all" />
            <text x={24} y={R2_Y} className={s.ts} style={{fill: COK, fontWeight: 700}}>
              역전파
            </text>
            <TipMark x={24} y={R2_Y} text="역전파" size={11.5} bold anchor="start" />
          </g>
          {(() => {
            const by = R2_Y + 8;
            const mid = by + ROW_BOX_H / 2;
            const x1 = 24;
            const w1 = 100;
            const x2 = 148;
            const w2 = 100;
            const x3 = 272;
            const w3 = 156;
            return (
              <g>
                <line x1={x1 + w1 + 1} y1={mid} x2={x2 - 3} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#bpsArrow)" />
                <line x1={x2 + w2 + 1} y1={mid} x2={x3 - 3} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#bpsArrow)" />
                <g {...tipProps('입력에서 출력까지 값을 한 번 계산하고, 역방향에서 쓸 중간 값을 저장해 둡니다.')}>
                  <rect x={x1} y={by} width={w1} height={ROW_BOX_H} rx={7} fill={tint(CA, 12)} stroke={CA} strokeWidth={1.3} pointerEvents="all" />
                  <text x={x1 + w1 / 2} y={by + 22} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                    순방향 1번
                  </text>
                  <TipMark x={x1 + w1 / 2} y={by + 22} text="순방향 1번" bold dy={3} />
                </g>
                <g {...tipProps('오차에서 출발한 신호를 출력에서 입력 쪽으로 한 번 넘기며 칸마다 변화율을 곱합니다. 비용은 보통 순방향의 두 배쯤입니다.')}>
                  <rect x={x2} y={by} width={w2} height={ROW_BOX_H} rx={7} fill={tint(CB, 12)} stroke={CB} strokeWidth={1.3} pointerEvents="all" />
                  <text x={x2 + w2 / 2} y={by + 22} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                    역방향 1번
                  </text>
                  <TipMark x={x2 + w2 / 2} y={by + 22} text="역방향 1번" bold dy={3} />
                </g>
                <g {...tipProps('역방향 한 번을 지나는 동안 신호가 거치는 파라미터마다 기울기가 하나씩 나옵니다. 70억 개 모두 이 한 번에 나옵니다.')}>
                  <rect x={x3} y={by} width={w3} height={ROW_BOX_H} rx={7} fill={tint(COK, 14)} stroke={COK} strokeWidth={1.8} pointerEvents="all" />
                  <text x={x3 + w3 / 2} y={by + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    모든 가중치의 기울기
                  </text>
                  <TipMark x={x3 + w3 / 2} y={by + 22} text="모든 가중치의 기울기" bold dy={3} />
                </g>
                <g {...tipProps('순방향과 역방향이 한 번씩이면 끝입니다. 역방향 비용을 순방향의 두 배쯤으로 보면 순방향 세 번 정도의 계산이라서, 가중치 수와 상관없이 비슷합니다.')}>
                  <rect x={24} y={by + ROW_BOX_H + 6} width={W - 48} height={20} fill="transparent" pointerEvents="all" />
                  <text x={24} y={by + ROW_BOX_H + 21} className={s.t} style={{fill: COK, fontWeight: 700}}>
                    순방향 1번 + 역방향 1번이면 끝
                  </text>
                  <TipMark x={24} y={by + ROW_BOX_H + 21} text="순방향 1번 + 역방향 1번이면 끝" bold anchor="start" />
                </g>
              </g>
            );
          })()}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
