import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 기울기를 구하는 두 길을 견주는 정적 그림.
// 위: 가중치를 하나씩 올려 보며 오차를 다시 재면 순방향이 가중치 수만큼 필요하다.
// 아래: 역전파는 순방향 1번과 역방향 1번이면 모든 가중치의 기울기가 나온다.
// 색: 파랑(--va) 순방향 값, 주황(--vb) 역방향, 초록(--vok) 역전파의 결과, 빨강(--vbad) 70억 번.
// 좌표: viewBox 460 x 212. 두 길이 y 18~212.

const W = 460;
const H = 212;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// ---------- 기울기를 구하는 두 길 ----------
const B_HEAD_Y = 18;
const R1_Y = 42;
const R2_Y = 130;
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

  return (
    <Viz
      title="기울기를 구하는 두 길"
      caption="위: 가중치를 하나씩 올려 보며 기울기를 재면 순방향 계산이 가중치 수만큼 필요합니다. 아래: 역전파는 순방향 한 번과 역방향 한 번이면 모든 가중치의 기울기가 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="위 그림은 가중치를 하나씩 올려 보며 오차를 재면 가중치 70억 개 모델에서 순방향이 70억 번 넘게 필요함을 보여 준다. 아래 그림은 역전파가 순방향 한 번과 역방향 한 번이면 모든 가중치의 기울기를 구함을 보여 준다."
        >
          <defs>
            <marker id="bpsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={W / 2} y={B_HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            가중치가 70억 개인 모델이라면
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
          <g {...tipProps('가중치가 70억 개이면 순방향이 70억 번 넘게 필요합니다. 한 step 고치려고 이만큼 계산하는 것은 쓸 수 없습니다.')}>
            <rect x={24} y={R1_Y + 8 + ROW_BOX_H + 6} width={W - 48} height={20} fill="transparent" pointerEvents="all" />
            <text x={24} y={R1_Y + 8 + ROW_BOX_H + 21} className={s.t} style={{fill: CBAD, fontWeight: 700}}>
              한 step에 순방향 70억 번 넘게
            </text>
            <TipMark x={24} y={R1_Y + 8 + ROW_BOX_H + 21} text="한 step에 순방향 70억 번 넘게" bold anchor="start" />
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
