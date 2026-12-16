import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 큐가 밀려 KEDA가 index-worker를 2개에서 10개로 늘렸지만, 노드 두 대에 자리가 6개뿐이라 4개가 Pending에 머무는 장면.
// 파드 층(위)과 노드 층(아래)을 나눠 그린다. 노드 하나에 파드 4개가 들어간다고 단순화했다.
// 색: index-worker 파랑(--va), 다른 앱 회색, Pending 주황 점선(--vb), 새 노드 자리 보라 점선(--vc).
// 좌표: viewBox 460 x 372.

const W = 460;
const H = 372;
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CHIP_W = 28;
const CHIP_H = 22;

function Chip({x, y, kind, label, tip}) {
  const color = kind === 'w' ? 'var(--va)' : kind === 'p' ? 'var(--vb)' : MUTED;
  return (
    <g {...tip}>
      <rect
        x={x}
        y={y}
        width={CHIP_W}
        height={CHIP_H}
        rx={4}
        fill={tint(color, kind === 'p' ? 10 : 22)}
        stroke={color}
        strokeWidth={1.4}
        strokeDasharray={kind === 'p' ? '3 3' : undefined}
        pointerEvents="all"
      />
      <text x={x + CHIP_W / 2} y={y + 15} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: 'var(--ifm-font-color-base)'}}>
        {label}
      </text>
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED, dash}) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const a = 7;
  const p1 = `${x2},${y2}`;
  const p2 = `${x2 - a * Math.cos(ang - 0.45)},${y2 - a * Math.sin(ang - 0.45)}`;
  const p3 = `${x2 - a * Math.cos(ang + 0.45)},${y2 - a * Math.sin(ang + 0.45)}`;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.6} strokeDasharray={dash} />
      <polygon points={`${p1} ${p2} ${p3}`} fill={color} />
    </g>
  );
}

export default function KedaKarpenterTwoLayers() {
  const {tipProps, tipLayer} = useSvgTip();
  const wTip = tipProps('index-worker 파드: 큐에서 색인 요청을 꺼내 처리하는 파드입니다. 노드에 자리를 얻어 실행 중입니다.');
  const pTip = tipProps('Pending 파드: KEDA가 개수를 늘려 만들어졌지만, 요청한 CPU·메모리를 받아 줄 노드가 없어 스케줄되지 못했습니다. 이벤트에 FailedScheduling(Insufficient cpu)이 찍힙니다.');
  const iTip = tipProps('ingest-api 파드: 외부 시스템의 요청을 받는 API입니다. index-worker와 같은 노드 자원을 나눠 씁니다.');
  const aTip = tipProps('agent-api 파드: 색인 API입니다. index-worker와 같은 노드 자원을 나눠 씁니다.');

  const nodeY = 236;
  const nodeH = 92;
  const nodes = [
    {x: 16, name: '노드 A', chips: ['i', 'w', 'w', 'w']},
    {x: 164, name: '노드 B', chips: ['a', 'w', 'w', 'w']},
  ];

  return (
    <Viz
      title="파드 수는 늘었는데 노드가 그대로일 때"
      caption="Kafka 토픽에 쌓인 메시지(lag)가 1,000개가 되자 KEDA가 index-worker를 10개로 늘렸습니다. 노드 두 대에 들어가는 것은 6개뿐이라 나머지 4개는 Pending에 머뭅니다. 파드 수를 정하는 층과 노드 수를 정하는 층이 따로 있고, 위층만 있으면 여기서 멈춥니다. 노드 하나에 파드 4개가 들어간다고 단순화했습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 파드 층에서는 Kafka lag 1,000을 본 KEDA가 index-worker를 10개로 늘리고, 그중 4개가 Pending 상자에 있다. 아래쪽 노드 층에는 파드 4개씩 찬 노드 A와 B가 있고, 오른쪽에 아직 없는 새 노드 자리가 점선으로 그려져 있다."
        >
          {/* ---------- 파드 층 ---------- */}
          <text x={16} y={18} className={s.ts} style={{fontWeight: 700}}>
            파드 층: 몇 개를 띄울까
          </text>

          <g {...tipProps('Kafka 토픽 rag-ingest: ingest-api가 받은 색인 요청을 넣어 두는 큐입니다. lag는 아직 소비되지 않은 메시지 수로, 지금 1,000개가 밀려 있습니다.')}>
            <rect x={16} y={30} width={140} height={48} rx={8} fill={tint(MUTED, 10)} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={86} y={50} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              토픽 rag-ingest
            </text>
            <TipMark x={86} y={50} text="토픽 rag-ingest" size={12.5} bold dy={3} />
            <text x={86} y={68} textAnchor="middle" className={s.ts}>
              lag 1,000
            </text>
          </g>

          <Arrow x1={156} y1={54} x2={196} y2={54} />

          <g {...tipProps('KEDA: 큐 길이 같은 외부 값을 읽어 HPA에 넘깁니다. 목표가 파드 하나당 lag 100이므로 1,000 ÷ 100 = 10개를 원하는 개수로 정합니다.')}>
            <rect x={198} y={30} width={246} height={48} rx={8} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.5} pointerEvents="all" />
            <text x={321} y={50} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              KEDA → HPA
            </text>
            <TipMark x={321} y={50} text="KEDA → HPA" size={12.5} bold dy={3} />
            <text x={321} y={68} textAnchor="middle" className={s.ts}>
              1,000 ÷ 목표 100 = 파드 10개
            </text>
          </g>

          <Arrow x1={321} y1={78} x2={321} y2={108} />

          <g {...pTip}>
            <rect x={198} y={110} width={246} height={64} rx={8} fill={tint('var(--vb)', 8)} stroke="var(--vb)" strokeWidth={1.5} strokeDasharray="5 4" pointerEvents="all" />
            <text x={210} y={128} className={s.ts} style={{fontWeight: 700, fill: 'var(--vb)'}}>
              Pending 4개
            </text>
            <TipMark x={210} y={128} text="Pending 4개" size={11.5} bold anchor="start" dy={3} />
          </g>
          {[0, 1, 2, 3].map((i) => (
            <Chip key={`p${i}`} x={214 + i * 36} y={140} kind="p" label="w" tip={pTip} />
          ))}
          <g {...tipProps('Running인 6개는 노드 A와 B에 자리를 얻은 파드입니다. 10개 중 나머지 4개만 갈 곳이 없습니다.')}>
            <rect x={16} y={110} width={168} height={64} rx={8} fill="none" stroke={LINE} strokeWidth={1} pointerEvents="all" />
            <text x={100} y={136} textAnchor="middle" className={s.t} style={{fontSize: 12}}>
              Running 6개
            </text>
            <TipMark x={100} y={136} text="Running 6개" size={12} dy={3} />
            <text x={100} y={156} textAnchor="middle" className={s.ts}>
              노드 A·B에 자리 있음
            </text>
          </g>

          <line x1={16} y1={196} x2={W - 16} y2={196} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 노드 층 ---------- */}
          <text x={16} y={220} className={s.ts} style={{fontWeight: 700}}>
            노드 층: 몇 대를 둘까
          </text>

          {nodes.map((n) => (
            <g key={n.name}>
              <g {...tipProps(`${n.name}: 이미 파드 4개로 찼습니다. 남은 CPU가 index-worker 하나가 요청한 양보다 적어서 Pending 파드를 더 받을 수 없습니다.`)}>
                <rect x={n.x} y={nodeY} width={136} height={nodeH} rx={8} fill={tint(MUTED, 6)} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
                <text x={n.x + 68} y={nodeY + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                  {n.name}
                </text>
                <TipMark x={n.x + 68} y={nodeY + 20} text={n.name} size={12.5} bold dy={3} />
                <text x={n.x + 68} y={nodeY + 80} textAnchor="middle" className={s.ts}>
                  자리 0
                </text>
              </g>
              {n.chips.map((c, i) => (
                <Chip
                  key={`${n.name}${i}`}
                  x={n.x + 8 + i * 31}
                  y={nodeY + 32}
                  kind={c === 'w' ? 'w' : 'o'}
                  label={c === 'w' ? 'w' : c === 'i' ? 'in' : 'ag'}
                  tip={c === 'w' ? wTip : c === 'i' ? iTip : aTip}
                />
              ))}
            </g>
          ))}

          <g {...tipProps('새 노드 자리: 아직 없습니다. Pending 파드를 보고 노드를 새로 만드는 일은 파드 층이 아니라 노드 층 오토스케일러(Cluster Autoscaler나 Karpenter)가 맡습니다. 이것이 없으면 4개는 계속 Pending입니다.')}>
            <rect x={312} y={nodeY} width={132} height={nodeH} rx={8} fill={tint('var(--vc)', 6)} stroke="var(--vc)" strokeWidth={1.5} strokeDasharray="5 4" pointerEvents="all" />
            <text x={378} y={nodeY + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              새 노드?
            </text>
            <TipMark x={378} y={nodeY + 20} text="새 노드?" size={12.5} bold dy={3} />
            <text x={378} y={nodeY + 50} textAnchor="middle" className={s.ts}>
              Cluster Autoscaler
            </text>
            <text x={378} y={nodeY + 66} textAnchor="middle" className={s.ts}>
              또는 Karpenter
            </text>
          </g>

          <Arrow x1={378} y1={174} x2={378} y2={nodeY - 2} color="var(--vc)" dash="4 3" />

          <text x={W / 2} y={358} textAnchor="middle" className={s.ts}>
            w: index-worker · in: ingest-api · ag: agent-api
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
