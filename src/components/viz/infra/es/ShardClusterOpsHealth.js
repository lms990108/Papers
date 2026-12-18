import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 노드 3대 클러스터의 shard 배치와 health 색(정적).
// docs-v1: primary 3(P0~P2), replica 1(R0~R2). 배치:
//   es-data-0: P0 R1 / es-data-1: P1 R2 / es-data-2: P2 R0
// 가운데: es-data-1이 빠짐 → R1이 primary로 승격, 미배정 replica 2개(R1 R2) → yellow.
// 오른쪽: replica 0인 query-log(Q0~Q2, 노드마다 하나)에서 es-data-1이 빠짐 → Q1 미배정 → red.
// 색: primary 파랑(--va), replica 보라(--vc), 승격 주황(--vb), 미배정 빨강 점선(--vbad).
// 좌표: viewBox 560 x 330.

const W = 560;
const H = 330;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NODE_W = 52;
const CHIP_H = 20;

const kindColor = (k) => (k === 'P' ? 'var(--va)' : k === 'up' ? 'var(--vb)' : k === 'Q' ? 'var(--vok)' : 'var(--vc)');

const PANELS = [
  {
    x: 6,
    title: 'green',
    color: 'var(--vok)',
    tip: 'green: primary와 replica가 모두 노드에 배정됐습니다. 같은 번호의 primary와 replica는 서로 다른 노드에 있어 노드 하나를 잃어도 데이터가 남습니다.',
    nodes: [
      {name: 'data-0', chips: [['P0', 'P'], ['R1', 'R']]},
      {name: 'data-1', chips: [['P1', 'P'], ['R2', 'R']]},
      {name: 'data-2', chips: [['P2', 'P'], ['R0', 'R']]},
    ],
    unassigned: [],
    note: ['docs-v1 shard 6개', '모두 배정'],
  },
  {
    x: 190,
    title: 'yellow',
    color: 'var(--vb)',
    tip: 'yellow: es-data-1이 빠졌습니다. 그 노드의 P1은 es-data-0에 있던 R1이 primary로 올라가 이어받았으므로(주황) 모든 데이터를 읽을 수 있습니다. 대신 replica 2개(새로 필요해진 R1, 그 노드에 있던 R2)가 배정되지 않았습니다. 기본 1분 뒤 클러스터가 이 replica를 남은 노드에 새로 만들기 시작합니다.',
    nodes: [
      {name: 'data-0', chips: [['P0', 'P'], ['P1', 'up']]},
      {name: 'data-1', down: true, chips: []},
      {name: 'data-2', chips: [['P2', 'P'], ['R0', 'R']]},
    ],
    unassigned: ['R1', 'R2'],
    note: ['primary 모두 있음', 'replica 2개 미배정'],
  },
  {
    x: 374,
    title: 'red',
    color: 'var(--vbad)',
    tip: 'red: replica를 0으로 둔 다른 인덱스 query-log에서 es-data-1이 빠졌습니다. Q1은 복사본이 없어 이어받을 곳이 없고, 노드가 돌아올 때까지 Q1에 든 데이터는 검색도 색인도 안 됩니다.',
    nodes: [
      {name: 'data-0', chips: [['Q0', 'Q']]},
      {name: 'data-1', down: true, chips: []},
      {name: 'data-2', chips: [['Q2', 'Q']]},
    ],
    unassigned: ['Q1'],
    redUnassigned: true,
    note: ['query-log (replica 0)', 'Q1 primary 미배정'],
  },
];

export default function ShardClusterOpsHealth() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="노드 하나가 빠졌을 때 health 색이 바뀌는 이유"
      caption="데이터 노드 3대에 docs-v1(primary 3, replica 1)이 놓인 모습입니다. P는 primary, R은 replica입니다. 가운데는 es-data-1이 빠진 직후로, R1이 primary로 올라가(주황) 데이터는 모두 읽히지만 replica 2개가 갈 곳이 없어 yellow입니다. 오른쪽은 replica를 0으로 둔 다른 인덱스 query-log가 같은 일을 겪은 경우로, 복사본이 없는 Q1을 읽을 수 없어 red입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 칸 그림. green 칸은 노드 세 대에 shard 6개가 모두 배정됨. yellow 칸은 data-1이 빠져 R1이 primary로 승격되고 replica 두 개가 미배정. red 칸은 replica가 없는 query-log 인덱스의 Q1이 미배정."
        >
          {PANELS.map((p) => (
            <g key={p.title}>
              <g {...tipProps(p.tip)}>
                <rect x={p.x} y={6} width={180} height={318} rx={8} fill={tint(p.color, 5)} stroke={p.color} strokeWidth={1.4} pointerEvents="all" />
                <text x={p.x + 90} y={28} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: p.color}}>
                  {p.title}
                </text>
                <TipMark x={p.x + 90} y={28} text={p.title} bold />
              </g>
              {p.nodes.map((n, i) => {
                const nx = p.x + 8 + i * 57;
                return (
                  <g key={n.name}>
                    <rect
                      x={nx}
                      y={40}
                      width={NODE_W}
                      height={124}
                      rx={5}
                      fill={n.down ? 'none' : SURF}
                      stroke={n.down ? MUTED : LINE}
                      strokeDasharray={n.down ? '4 3' : undefined}
                      strokeWidth={1.2}
                    />
                    <text x={nx + NODE_W / 2} y={56} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
                      {n.name}
                    </text>
                    {n.down ? (
                      <>
                        <line x1={nx + 10} y1={80} x2={nx + NODE_W - 10} y2={140} stroke={MUTED} strokeWidth={1.5} />
                        <line x1={nx + NODE_W - 10} y1={80} x2={nx + 10} y2={140} stroke={MUTED} strokeWidth={1.5} />
                        <text x={nx + NODE_W / 2} y={158} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
                          빠짐
                        </text>
                      </>
                    ) : null}
                    {n.chips.map(([label, k], j) => {
                      const c = kindColor(k);
                      return (
                        <g key={label}>
                          <rect x={nx + 5} y={64 + j * (CHIP_H + 4)} width={NODE_W - 10} height={CHIP_H} rx={3} fill={tint(c, 22)} stroke={c} strokeWidth={1} />
                          <text x={nx + NODE_W / 2} y={64 + j * (CHIP_H + 4) + 14} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                            {label}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}

              {/* 미배정 */}
              <text x={p.x + 90} y={186} textAnchor="middle" className={s.ts}>
                미배정 shard
              </text>
              {p.unassigned.length === 0 ? (
                <text x={p.x + 90} y={212} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
                  없음
                </text>
              ) : (
                p.unassigned.map((u, j) => {
                  const ux = p.x + 90 - (p.unassigned.length * 40) / 2 + j * 40 + 3;
                  return (
                    <g key={u}>
                      <rect x={ux} y={196} width={34} height={CHIP_H} rx={3} fill="none" stroke="var(--vbad)" strokeDasharray="3 2" strokeWidth={1.2} />
                      <text x={ux + 17} y={210} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
                        {u}
                      </text>
                    </g>
                  );
                })
              )}

              <text x={p.x + 90} y={252} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                {p.note[0]}
              </text>
              <text x={p.x + 90} y={270} textAnchor="middle" className={s.ts}>
                {p.note[1]}
              </text>
              <text x={p.x + 90} y={302} textAnchor="middle" className={s.ts} style={{fill: p.color, fontWeight: 700}}>
                {p.title === 'green' ? '검색·색인 정상' : p.title === 'yellow' ? '검색·색인 정상, 여유 없음' : 'Q1 데이터 못 읽음'}
              </text>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
