import React from 'react';
import {styles as s} from '../../Viz';
import {POS, ALL_NODES, FULL} from './graphToy';

const W = 560;
const H = 290;
const tint = (c, p = 18) => `color-mix(in srgb, ${c} ${p}%, var(--ifm-background-surface-color))`;
const widthOf = (n) => 14 + 11.5 * n.length;
const labelW = (r) => 11.5 * r.length + 6;

// 간선 라벨이 노드와 다른 라벨을 가리지 않도록, 선 위에서 겹치지 않는 자리를 찾아 준다.
// 선의 가운데(0.5)에서 시작해 양쪽으로 비켜 보고, 끝내 못 찾으면 가장 덜 겹치는 자리를 쓴다.
const TS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.28, 0.72, 0.5];
const DY = [0, -9, 9, -18, 18, -27, 27];
const hit = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
export function placeLabels(drawn, nodes) {
  const boxes = nodes
    .filter((n) => POS[n])
    .map((n) => ({x: POS[n][0], y: POS[n][1], w: widthOf(n) + 4, h: 30}));
  const placed = [];
  const out = {};
  drawn.forEach((e) => {
    const [x1, y1] = POS[e.a];
    const [x2, y2] = POS[e.b];
    const w = labelW(e.rel);
    let best = null;
    TS.forEach((t, ti) => {
      DY.forEach((dy) => {
        const box = {x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t + dy, w, h: 15};
        const bad = boxes.filter((b) => hit(box, b)).length * 10 + placed.filter((b) => hit(box, b)).length * 10 + ti * 0.3 + Math.abs(dy) * 0.05;
        if (!best || bad < best.bad) best = {...box, bad};
      });
    });
    placed.push(best);
    out[e.id] = best;
  });
  return out;
}

// 작은 지식 그래프를 그리는 공용 그림. 노드는 글자 라벨이 붙은 알약 모양입니다.
// color(노드) → 색, tag(노드) → 작은 표지, nodeOn/edgeOn → 강조 여부, ring(노드) → 시작점 표시
export default function GraphCanvas({
  nodes = ALL_NODES,
  edges = FULL.edges,
  color = () => null,
  tag = () => '',
  nodeOn = () => true,
  edgeOn = () => true,
  ring = () => false,
  showRel = false,
  onNode = null,
  label = '개체 10개와 관계가 이어진 작은 지식 그래프',
}) {
  const drawn = edges.filter((e) => nodes.indexOf(e.a) >= 0 && nodes.indexOf(e.b) >= 0);
  const spot = showRel ? placeLabels(drawn, nodes) : {};
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={label}>
      {drawn.map((e) => {
        const [x1, y1] = POS[e.a];
        const [x2, y2] = POS[e.b];
        const on = edgeOn(e);
        return (
          <g key={e.id}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={on ? 'var(--ifm-color-emphasis-700)' : 'var(--ifm-color-emphasis-300)'}
              strokeWidth={on ? 1.2 + e.w : 1}
              strokeDasharray={on ? undefined : '4 4'}
            />
          </g>
        );
      })}
      {showRel
        ? drawn.map((e) => (
            <text key={`l${e.id}`} x={spot[e.id].x} y={spot[e.id].y} textAnchor="middle" dominantBaseline="central" className={s.ts} style={{opacity: edgeOn(e) ? 1 : 0.5, paintOrder: 'stroke', stroke: 'var(--ifm-background-surface-color)', strokeWidth: 4}}>
              {e.rel}
            </text>
          ))
        : null}
      {nodes.map((n) => {
        const p = POS[n];
        if (!p) return null;
        const c = color(n) || 'var(--ifm-color-emphasis-600)';
        const on = nodeOn(n);
        const w = widthOf(n);
        const t = tag(n);
        return (
          <g
            key={n}
            opacity={on ? 1 : 0.35}
            onClick={onNode ? () => onNode(n) : undefined}
            style={onNode ? {cursor: 'pointer'} : undefined}
            role={onNode ? 'button' : undefined}
            tabIndex={onNode ? 0 : undefined}
            onKeyDown={onNode ? (ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), onNode(n)) : undefined}
            aria-label={onNode ? `${n} 그룹 바꾸기` : undefined}
          >
            {ring(n) ? <rect x={p[0] - w / 2 - 4} y={p[1] - 17} width={w + 8} height={34} rx={17} fill="none" stroke="var(--vok)" strokeWidth="2.5" /> : null}
            <rect x={p[0] - w / 2} y={p[1] - 13} width={w} height={26} rx={13} fill={tint(c, 22)} stroke={c} strokeWidth="1.4" />
            <text x={p[0]} y={p[1] + 4.5} textAnchor="middle" className={s.t}>
              {n}
            </text>
            {t ? (
              <text x={p[0] + w / 2 - 2} y={p[1] - 13} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
                {t}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
