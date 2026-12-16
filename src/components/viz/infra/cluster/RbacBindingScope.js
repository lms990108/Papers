import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// Role/ClusterRole과 RoleBinding/ClusterRoleBinding을 어떻게 짝지으면 권한이 어디까지 미치는지 보여 주는 정적 표 그림.
// 행: 조합 다섯 가지. 열: namespace rag, rag-dev, kube-system, 클러스터 범위 자원(nodes 등).
// 색: 권한이 미치는 칸 초록(--vok), 미치지 않는 칸 회색, 만들 수 없는 조합 빨강(--vbad).
// 좌표: viewBox 460 x 308.

const W = 460;
const H = 308;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = [
  {name: 'rag', tip: 'rag: 예제 앱(ingest-api, agent-api)이 사는 namespace입니다.'},
  {name: 'rag-dev', tip: 'rag-dev: 같은 앱을 개발용으로 띄우는 namespace라고 합시다.'},
  {name: 'kube-system', tip: 'kube-system: 클러스터 구성 요소가 도는 namespace입니다. 여기 권한이 새면 위험합니다.'},
  {name: 'nodes 등', tip: 'nodes, namespaces, persistentvolumes처럼 namespace에 속하지 않는 클러스터 범위 자원입니다. ClusterRole에만 적을 수 있고 ClusterRoleBinding으로 묶어야 효력이 있습니다.'},
];

// cells: 1 = 권한 있음, 0 = 없음. bad: 만들 수 없는 조합.
const ROWS = [
  {
    a: 'Role (rag)',
    b: '+ RoleBinding (rag)',
    cells: [1, 0, 0, 0],
    tip: 'rag에 만든 Role을 rag의 RoleBinding으로 묶었습니다. 규칙은 rag 안에서만 통합니다. 가장 흔하고 가장 좁은 조합입니다.',
  },
  {
    a: 'ClusterRole',
    b: '+ RoleBinding (rag)',
    cells: [1, 0, 0, 0],
    tip: 'ClusterRole을 rag의 RoleBinding으로 묶으면 ClusterRole의 규칙이 rag 안에서만 통합니다. ClusterRole에 nodes 규칙이 있어도 RoleBinding으로는 효력이 없습니다.',
  },
  {
    a: 'ClusterRole',
    b: '+ RoleBinding × 2',
    cells: [1, 1, 0, 0],
    tip: '같은 ClusterRole을 rag와 rag-dev에 RoleBinding으로 하나씩 묶었습니다. 규칙은 한 곳에 두고 namespace마다 바인딩만 늘리는 방식이라, 규칙을 고칠 때 한 번만 고치면 됩니다.',
  },
  {
    a: 'ClusterRole',
    b: '+ ClusterRoleBinding',
    cells: [1, 1, 1, 1],
    tip: 'ClusterRoleBinding은 모든 namespace와 클러스터 범위 자원에 권한을 줍니다. kube-system까지 열리므로 사람이나 앱에 줄 때는 신중해야 합니다.',
  },
  {
    a: 'Role (rag)',
    b: '+ ClusterRoleBinding',
    cells: null,
    tip: 'ClusterRoleBinding의 roleRef는 ClusterRole만 가리킬 수 있습니다. namespace에 속한 Role을 클러스터 전체로 넓히는 길은 없습니다.',
  },
];

const LABEL_X = 16;
const LABEL_W = 140;
const CELL_X0 = 164;
const CELL_W = 66;
const CELL_GAP = 4;
const HEAD_Y = 28;
const ROW_Y0 = 46;
const ROW_H = 52;
const CELL_H = 42;

const cellX = (j) => CELL_X0 + j * (CELL_W + CELL_GAP);

export default function RbacBindingScope() {
  const {tipProps, tipLayer} = useSvgTip();
  const spanW = COLS.length * CELL_W + (COLS.length - 1) * CELL_GAP;

  return (
    <Viz
      title="역할과 바인딩의 조합에 따라 권한이 미치는 곳"
      caption="초록 칸이 권한이 통하는 곳입니다. 규칙의 범위는 Role이냐 ClusterRole이냐가 아니라 어떤 바인딩으로 묶었느냐가 정합니다. 마지막 조합은 API 서버가 받아 주지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="다섯 줄의 표다. Role과 RoleBinding을 rag에 두면 rag 칸만 초록이다. ClusterRole을 rag의 RoleBinding으로 묶어도 rag 칸만 초록이다. 같은 ClusterRole을 rag와 rag-dev에 RoleBinding으로 묶으면 두 칸이 초록이다. ClusterRole을 ClusterRoleBinding으로 묶으면 rag, rag-dev, kube-system, 클러스터 범위 자원 네 칸이 모두 초록이다. Role을 ClusterRoleBinding으로 묶는 조합은 만들 수 없다고 빨갛게 표시되어 있다."
        >
          {COLS.map((c, j) => (
            <g key={c.name} {...tipProps(c.tip)}>
              <rect x={cellX(j)} y={HEAD_Y - 16} width={CELL_W} height={22} fill="none" pointerEvents="all" />
              <text x={cellX(j) + CELL_W / 2} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5}}>
                {c.name}
              </text>
              <TipMark x={cellX(j) + CELL_W / 2} y={HEAD_Y} text={c.name} size={11.5} bold dy={3} />
            </g>
          ))}

          {ROWS.map((r, i) => {
            const y = ROW_Y0 + i * ROW_H;
            return (
              <g key={`${r.a}${r.b}`} {...tipProps(r.tip)}>
                <rect x={LABEL_X} y={y} width={LABEL_W} height={CELL_H} rx={6} fill={tint('var(--vc)', r.cells ? 10 : 6)} stroke="var(--vc)" strokeWidth={1.2} pointerEvents="all" />
                <text x={LABEL_X + 10} y={y + 17} className={s.t} style={{fontWeight: 700, fontSize: 12}}>
                  {r.a}
                </text>
                <TipMark x={LABEL_X + 10} y={y + 17} text={r.a} size={12} bold anchor="start" dy={3} />
                <text x={LABEL_X + 10} y={y + 33} className={s.ts} style={{fontSize: 11}}>
                  {r.b}
                </text>
                {r.cells ? (
                  r.cells.map((v, j) => (
                    <g key={j}>
                      <rect
                        x={cellX(j)}
                        y={y}
                        width={CELL_W}
                        height={CELL_H}
                        rx={6}
                        fill={v ? tint('var(--vok)', 26) : tint(MUTED, 6)}
                        stroke={v ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)'}
                        strokeWidth={v ? 1.5 : 1}
                        pointerEvents="all"
                      />
                      <text x={cellX(j) + CELL_W / 2} y={y + 26} textAnchor="middle" className={v ? s.t : s.ts} style={{fontWeight: v ? 700 : 400, fontSize: 12}}>
                        {v ? '허용' : '–'}
                      </text>
                    </g>
                  ))
                ) : (
                  <g>
                    <rect x={CELL_X0} y={y} width={spanW} height={CELL_H} rx={6} fill={tint('var(--vbad)', 12)} stroke="var(--vbad)" strokeWidth={1.5} strokeDasharray="5 3" pointerEvents="all" />
                    <text x={CELL_X0 + spanW / 2} y={y + 26} textAnchor="middle" className={s.t} style={{fontSize: 12}}>
                      만들 수 없음: roleRef가 Role이면 거부
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
