import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 두 노드의 남은 메모리를 합하면 충분해도 한 노드에 안 들어가면 파드가 Pending으로 남는 것을 보여 주는 정적 그림.
// 색: 이미 예약한 파드 파랑(--va), 들어가지 못하는 새 파드 빨강(--vbad), 남은 자리 점선 회색.
// 좌표: viewBox 460 x 248. 1Gi = 38px(막대 8Gi = 304px, x 68~372). 새 파드 y 12~56, node-1 막대 y 92~124,
//   node-2 막대 y 140~172, 정리 상자 y 188~240.

const W = 460;
const H = 248;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const RUN = 'var(--va)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BAR_X = 68;
const GI = 38;
const BAR_H = 32;

const NODES = [
  {name: 'node-1', y: 92, pods: [3, 4], free: 1, tip: '할당 가능한 8Gi 중 파드 두 개가 3Gi와 4Gi를 요청해 7Gi가 예약됐습니다. 남은 1Gi는 새 파드가 요청한 2Gi보다 작습니다.'},
  {name: 'node-2', y: 140, pods: [2.5, 4], free: 1.5, tip: '할당 가능한 8Gi 중 6.5Gi가 예약됐습니다. 남은 1.5Gi도 2Gi보다 작습니다.'},
];

export default function NodeFullPending() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="합치면 자리가 있어도 한 노드에 못 들어가면 기다린다"
      caption="막대 길이는 메모리 크기에 비례합니다. 파랑은 이미 있는 파드가 요청(request)해 예약한 몫이고, 점선 칸은 남은 자리입니다. 스케줄러는 실제 사용량이 아니라 요청 값으로 자리를 셉니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="메모리를 2Gi 요청한 새 파드가 Pending이다. node-1은 할당 가능 8Gi 중 7Gi가 예약돼 1Gi가 남고, node-2는 8Gi 중 6.5Gi가 예약돼 1.5Gi가 남는다. 남은 자리를 합하면 2.5Gi지만 파드 하나를 두 노드에 나눠 놓을 수 없다."
        >
          <g {...tipProps('Pending은 파드가 만들어졌지만 아직 놓일 노드가 정해지지 않았거나 시작을 기다리는 상태입니다. 여기서는 요청한 2Gi가 들어갈 노드가 없습니다. 자리가 생기면 스케줄러가 다시 배정합니다.')}>
            <rect x={BAR_X} y={12} width={2 * GI} height={44} rx={6} fill={tint(BAD, 10)} stroke={BAD} strokeWidth={1.6} strokeDasharray="5 3" pointerEvents="all" />
            <text x={BAR_X + GI} y={30} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              새 파드
            </text>
            <text x={BAR_X + GI} y={48} textAnchor="middle" className={s.ts}>
              2Gi
            </text>
            <text x={160} y={30} className={s.t} style={{fontWeight: 700, fill: BAD}}>
              Pending
            </text>
            <TipMark x={160} y={30} text="Pending" bold anchor="start" />
            <text x={160} y={48} className={s.ts}>
              메모리 요청 2Gi · 들어갈 노드가 없음
            </text>
          </g>

          <text x={BAR_X} y={80} className={s.ts}>
            노드마다 할당 가능 메모리 8Gi
          </text>

          {NODES.map((n) => {
            let at = BAR_X;
            const freeX = BAR_X + (8 - n.free) * GI;
            return (
              <g key={n.name} {...tipProps(n.tip)}>
                <text x={16} y={n.y + 21} className={s.t} style={{fontWeight: 700}}>
                  {n.name}
                </text>
                {n.pods.map((gi) => {
                  const x = at;
                  at += gi * GI;
                  return (
                    <g key={gi}>
                      <rect x={x} y={n.y} width={gi * GI} height={BAR_H} fill={tint(RUN, 18)} stroke={RUN} strokeWidth={1.4} />
                      <text x={x + (gi * GI) / 2} y={n.y + 20} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                        파드 {gi}Gi
                      </text>
                    </g>
                  );
                })}
                <rect x={freeX} y={n.y} width={n.free * GI} height={BAR_H} fill="none" stroke={MUTED} strokeWidth={1.2} strokeDasharray="4 3" pointerEvents="all" />
                <text x={380} y={n.y + 20} className={s.ts} style={{fontWeight: 700}}>
                  남음 {n.free}Gi
                </text>
              </g>
            );
          })}

          <g {...tipProps('파드는 통째로 노드 한 대에 놓입니다. 해결하려면 요청 값을 줄이거나, 다른 파드를 정리하거나, 노드를 늘려야 합니다.')}>
            <rect x={16} y={188} width={W - 32} height={52} rx={8} fill={tint(BAD, 7)} stroke="none" pointerEvents="all" />
            <text x={W / 2} y={208} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              남은 자리 합계 1Gi + 1.5Gi = 2.5Gi
            </text>
            <text x={W / 2} y={228} textAnchor="middle" className={s.t} style={{fontSize: 12.5}}>
              그래도 파드 하나를 두 노드에 나눠 놓을 수는 없음
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
