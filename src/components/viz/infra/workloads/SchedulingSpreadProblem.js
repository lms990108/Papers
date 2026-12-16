import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// ingest-api replicas 3이 한 노드에 모였을 때(위)와 노드마다 하나씩 흩어졌을 때(아래), node-1 장애 뒤 남는 파드 수를 비교하는 정적 그림.
// 색: ingest-api 파랑(--va), agent-api 보라(--vc), vector-db 주황(--vb), reindex 회색, 장애 노드 빨강 ✕(--vbad).
// 좌표: viewBox 460 x 336. 위 칸 y 0~160, 구분선 y 168, 아래 칸 y 176부터.

const W = 460;
const H = 336;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COL = [82, 230, 378];
const NODE_W = 132;
const NODE_H = 104;
const POD_W = 112;
const POD_H = 18;

const KIND = {
  ingest: {label: 'ingest-api', color: 'var(--va)'},
  agent: {label: 'agent-api', color: 'var(--vc)'},
  vdb: {label: 'vector-db', color: 'var(--vb)', big: true},
  reindex: {label: 'reindex', color: MUTED},
};

const TOP = [
  ['ingest', 'ingest', 'ingest'],
  ['vdb', 'agent'],
  ['reindex', 'reindex', 'agent'],
];
const BOTTOM = [
  ['ingest', 'reindex'],
  ['vdb', 'ingest'],
  ['reindex', 'agent', 'ingest'],
];

function Node({cx, y, name, pods, down, tipProps}) {
  const x = cx - NODE_W / 2;
  let py = y + 26;
  return (
    <g>
      <g
        {...tipProps(
          down
            ? `${name}: 이 노드가 꺼졌습니다. 그 위의 파드는 다른 노드로 옮겨지지 않고, 몇 분 뒤 Deployment가 다른 노드에 새 파드를 만들 때까지 요청을 받지 못합니다.`
            : `${name}: 파드를 실행하는 워커 노드입니다.`
        )}
      >
        <rect x={x} y={y} width={NODE_W} height={NODE_H} rx={8} fill={tint(MUTED, 6)} stroke={down ? 'var(--vbad)' : MUTED} strokeWidth={1.4} pointerEvents="all" />
        <text x={cx} y={y + 16} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
          {name}
        </text>
        <TipMark x={cx} y={y + 16} text={name} size={11.5} bold />
      </g>
      {pods.map((k, i) => {
        const kd = KIND[k];
        const h = kd.big ? POD_H * 2 + 2 : POD_H;
        const top = py;
        py += h + 4;
        return (
          <g
            key={i}
            opacity={down ? 0.5 : 1}
            {...tipProps(
              k === 'ingest'
                ? 'ingest-api 파드: EAI의 문서를 받는 API입니다. label app: ingest-api가 붙어 있습니다.'
                : `${kd.label} 파드: 이 노드의 자리를 차지하고 있는 다른 워크로드입니다.`
            )}
          >
            <rect x={cx - POD_W / 2} y={top} width={POD_W} height={h} rx={4} fill={tint(kd.color, 22)} stroke={kd.color} strokeWidth={1.1} pointerEvents="all" />
            <text x={cx} y={top + h / 2 + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
              {kd.label}
            </text>
          </g>
        );
      })}
      {down ? (
        <g pointerEvents="none" stroke="var(--vbad)" strokeWidth={3} strokeLinecap="round" opacity={0.85}>
          <line x1={cx - 30} y1={y + 30} x2={cx + 30} y2={y + NODE_H - 10} />
          <line x1={cx + 30} y1={y + 30} x2={cx - 30} y2={y + NODE_H - 10} />
        </g>
      ) : null}
    </g>
  );
}

export default function SchedulingSpreadProblem() {
  const {tipProps, tipLayer} = useSvgTip();
  const ROW1_Y = 30;
  const ROW2_Y = 204;

  return (
    <Viz
      title="ingest-api 파드 3개의 배치와 node-1 장애"
      caption="위: 배치 규칙이 없으면 여유가 큰 node-1에 세 파드가 모두 놓일 수 있고, node-1이 꺼지면 ingest-api가 0개가 됩니다. 아래: 같은 앱의 파드를 노드마다 하나씩 놓는 규칙을 적으면 같은 장애에도 2개가 남아 요청을 받습니다. 빨간 ✕는 꺼진 노드입니다. 노드 구성은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="두 줄 비교. 위 줄은 node-1에 ingest-api 파드 세 개가 모두 있고 node-1이 꺼져 남는 ingest-api가 0개다. 아래 줄은 세 노드에 ingest-api가 하나씩 있고 node-1이 꺼져도 2개가 남는다."
        >
          <text x={12} y={18} className={s.t} style={{fontWeight: 700}}>
            규칙 없이 놓였을 때
          </text>
          {COL.map((cx, i) => (
            <Node key={`t${i}`} cx={cx} y={ROW1_Y} name={`node-${i + 1}`} pods={TOP[i]} down={i === 0} tipProps={tipProps} />
          ))}
          <g {...tipProps('node-1에 있던 ingest-api 3개가 모두 사라졌습니다. 새 파드가 다른 노드에 뜰 때까지 EAI의 요청은 모두 실패합니다.')}>
            <rect x={W / 2 - 120} y={ROW1_Y + NODE_H + 8} width={240} height={20} fill="none" pointerEvents="all" />
            <text x={W / 2} y={ROW1_Y + NODE_H + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: 'var(--vbad)'}}>
              남은 ingest-api: 0개
            </text>
            <TipMark x={W / 2} y={ROW1_Y + NODE_H + 22} text="남은 ingest-api: 0개" bold />
          </g>

          <line x1={12} y1={172} x2={W - 12} y2={172} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <text x={12} y={192} className={s.t} style={{fontWeight: 700}}>
            노드마다 하나씩 놓는 규칙이 있을 때
          </text>
          {COL.map((cx, i) => (
            <Node key={`b${i}`} cx={cx} y={ROW2_Y} name={`node-${i + 1}`} pods={BOTTOM[i]} down={i === 0} tipProps={tipProps} />
          ))}
          <g {...tipProps('node-2와 node-3의 ingest-api가 남아 요청을 계속 받습니다. 처리량은 3분의 2로 줄지만 서비스는 끊기지 않습니다.')}>
            <rect x={W / 2 - 120} y={ROW2_Y + NODE_H + 8} width={240} height={20} fill="none" pointerEvents="all" />
            <text x={W / 2} y={ROW2_Y + NODE_H + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>
              남은 ingest-api: 2개
            </text>
            <TipMark x={W / 2} y={ROW2_Y + NODE_H + 22} text="남은 ingest-api: 2개" bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
