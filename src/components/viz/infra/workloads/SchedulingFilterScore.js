import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// vector-db 파드 하나(requests memory 8Gi, nodeSelector disktype: ssd)의 자리를 노드 네 대에서 찾는 과정을 표 모양으로 그린 정적 그림.
// 1단계 filter: node-1은 control-plane taint, node-2는 메모리 부족으로 빠짐. 2단계 score: node-3 62점, node-4 81점. node-4로 binding.
// 점수는 설명을 위한 예이고, 실제로는 플러그인마다 0~100점을 매겨 가중치를 곱해 더한다.
// 색: 통과 초록(--vok), 탈락 빨강(--vbad), 점수 막대 파랑(--va), 선택 테두리 초록.
// 좌표: viewBox 460 x 326.

const W = 460;
const H = 326;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NODE_X = 10;
const NODE_W = 138;
const FIL_X = 160;
const FIL_W = 142;
const SC_X = 314;
const SC_W = 136;
const ROW_Y0 = 46;
const ROW_H = 56;
const ROW_GAP = 8;
const BAR_MAX = 96;

const NODES = [
  {
    name: 'node-1',
    sub: '컨트롤 플레인',
    ok: false,
    reason: ['taint 못 견딤', 'control-plane'],
    nodeTip: 'node-1: kubeadm이 만든 컨트롤 플레인 노드입니다. node-role.kubernetes.io/control-plane:NoSchedule taint가 붙어 있습니다.',
    filTip: 'TaintToleration 필터: 노드의 NoSchedule taint를 파드가 견디지 못하면 탈락입니다. vector-db에는 이 taint에 맞는 toleration이 없습니다.',
  },
  {
    name: 'node-2',
    sub: 'SSD · 메모리 여유 5Gi',
    ok: false,
    reason: ['메모리 부족', '8Gi 필요, 5Gi 남음'],
    nodeTip: 'node-2: SSD 노드지만 이미 놓인 파드들의 메모리 requests 합이 커서 allocatable에서 5Gi만 남았습니다.',
    filTip: 'NodeResourcesFit 필터: 남은 자리(allocatable − requests 합)가 파드의 requests보다 작으면 탈락입니다. 실제 사용량은 보지 않습니다.',
  },
  {
    name: 'node-3',
    sub: 'SSD · 메모리 여유 10Gi',
    ok: true,
    score: 62,
    nodeTip: 'node-3: SSD 노드이고 메모리 requests 여유가 10Gi입니다. vector-db를 놓으면 2Gi가 남습니다.',
    filTip: 'node-3은 taint, 자원, nodeSelector(disktype: ssd) 필터를 모두 통과했습니다.',
    scTip: 'node-3 점수 62(예시): 들어가기는 하지만 놓은 뒤 남는 자원 비율이 node-4보다 작아 자원 점수가 낮습니다.',
  },
  {
    name: 'node-4',
    sub: 'SSD · 메모리 여유 18Gi',
    ok: true,
    score: 81,
    win: true,
    nodeTip: 'node-4: SSD 노드이고 메모리 requests 여유가 18Gi로 가장 큽니다.',
    filTip: 'node-4도 모든 필터를 통과했습니다.',
    scTip: 'node-4 점수 81(예시): 놓은 뒤에도 자원이 넉넉히 남아 기본 전략(LeastAllocated)에서 높은 점수를 받습니다. 점수가 가장 높아 이 노드가 선택됩니다.',
  },
];

function Check({cx, cy}) {
  return (
    <g pointerEvents="none">
      <circle cx={cx} cy={cy} r={8} fill={tint('var(--vok)', 25)} stroke="var(--vok)" strokeWidth={1.4} />
      <polyline points={`${cx - 4},${cy} ${cx - 1},${cy + 3} ${cx + 4},${cy - 3}`} fill="none" stroke="var(--vok)" strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}

function Cross({cx, cy}) {
  return (
    <g pointerEvents="none" stroke="var(--vbad)" strokeWidth={2.2} strokeLinecap="round">
      <line x1={cx - 5} y1={cy - 5} x2={cx + 5} y2={cy + 5} />
      <line x1={cx + 5} y1={cy - 5} x2={cx - 5} y2={cy + 5} />
    </g>
  );
}

export default function SchedulingFilterScore() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowY = (i) => ROW_Y0 + i * (ROW_H + ROW_GAP);

  return (
    <Viz
      title="vector-db 파드 하나의 자리를 찾는 두 단계"
      caption="vector-db 파드는 메모리 requests 8Gi에 nodeSelector disktype: ssd를 적었습니다. ① filter에서 놓을 수 없는 노드를 빼고, ② score에서 남은 노드에 점수를 매겨 가장 높은 node-4를 고릅니다. 마지막으로 파드의 spec.nodeName에 node-4를 적습니다(binding). 점수는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="노드 네 대를 줄로 놓은 표. filter 칸에서 node-1은 control-plane taint로, node-2는 메모리 부족으로 탈락하고 node-3과 node-4가 통과한다. score 칸에서 node-3은 62점, node-4는 81점을 받고 node-4가 선택된다."
        >
          {/* 머리글 */}
          <text x={NODE_X + NODE_W / 2} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            노드
          </text>
          <g {...tipProps('① filter: 이 파드를 놓을 수 없는 노드를 뺍니다. 자원(requests), taint, nodeSelector·required affinity, 볼륨 조건 등을 플러그인마다 검사합니다.')}>
            <rect x={FIL_X} y={8} width={FIL_W} height={22} fill="none" pointerEvents="all" />
            <text x={FIL_X + FIL_W / 2} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              ① filter
            </text>
            <TipMark x={FIL_X + FIL_W / 2} y={24} text="① filter" bold />
          </g>
          <g {...tipProps('② score: 남은 노드마다 점수를 매깁니다. 자원 여유, preferred affinity의 weight, 이미지가 이미 있는지, 흩어 놓기 규칙 등을 더합니다.')}>
            <rect x={SC_X} y={8} width={SC_W} height={22} fill="none" pointerEvents="all" />
            <text x={SC_X + SC_W / 2} y={24} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              ② score
            </text>
            <TipMark x={SC_X + SC_W / 2} y={24} text="② score" bold />
          </g>
          <line x1={10} y1={36} x2={W - 10} y2={36} stroke={LINE} strokeWidth={1} />

          {NODES.map((n, i) => {
            const y0 = rowY(i);
            const cy = y0 + ROW_H / 2;
            return (
              <g key={n.name}>
                {/* 노드 칸 */}
                <g {...tipProps(n.nodeTip)}>
                  <rect
                    x={NODE_X}
                    y={y0}
                    width={NODE_W}
                    height={ROW_H}
                    rx={7}
                    fill={n.win ? tint('var(--vok)', 14) : tint(MUTED, 6)}
                    stroke={n.win ? 'var(--vok)' : MUTED}
                    strokeWidth={n.win ? 2 : 1.2}
                    pointerEvents="all"
                  />
                  <text x={NODE_X + NODE_W / 2} y={y0 + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    {n.name}
                  </text>
                  <TipMark x={NODE_X + NODE_W / 2} y={y0 + 23} text={n.name} bold />
                  <text x={NODE_X + NODE_W / 2} y={y0 + 42} textAnchor="middle" className={s.ts}>
                    {n.sub}
                  </text>
                </g>

                {/* filter 칸 */}
                <g {...tipProps(n.filTip)}>
                  <rect
                    x={FIL_X}
                    y={y0}
                    width={FIL_W}
                    height={ROW_H}
                    rx={7}
                    fill={n.ok ? tint('var(--vok)', 8) : tint('var(--vbad)', 8)}
                    stroke={n.ok ? 'var(--vok)' : 'var(--vbad)'}
                    strokeWidth={1}
                    pointerEvents="all"
                  />
                  {n.ok ? (
                    <>
                      <Check cx={FIL_X + 20} cy={cy} />
                      <text x={FIL_X + 36} y={cy + 4} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                        통과
                      </text>
                    </>
                  ) : (
                    <>
                      <Cross cx={FIL_X + 20} cy={cy} />
                      <text x={FIL_X + 34} y={cy - 4} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
                        {n.reason[0]}
                      </text>
                      <text x={FIL_X + 34} y={cy + 12} className={s.ts}>
                        {n.reason[1]}
                      </text>
                    </>
                  )}
                </g>

                {/* score 칸 */}
                {n.ok ? (
                  <g {...tipProps(n.scTip)}>
                    <rect x={SC_X} y={y0} width={SC_W} height={ROW_H} rx={7} fill="none" stroke={LINE} strokeWidth={1} pointerEvents="all" />
                    <rect x={SC_X + 10} y={cy - 9} width={(BAR_MAX * n.score) / 100} height={18} rx={3} fill={tint('var(--va)', 45)} stroke="var(--va)" strokeWidth={1} />
                    <text x={SC_X + 14 + (BAR_MAX * n.score) / 100} y={cy + 4} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>
                      {n.score}
                    </text>
                  </g>
                ) : (
                  <g>
                    <rect x={SC_X} y={y0} width={SC_W} height={ROW_H} rx={7} fill={tint(MUTED, 4)} stroke={LINE} strokeWidth={1} strokeDasharray="3 3" />
                    <text x={SC_X + SC_W / 2} y={cy + 4} textAnchor="middle" className={s.ts}>
                      점수 매기지 않음
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* 결과 */}
          <g {...tipProps('binding: 스케줄러가 파드의 spec.nodeName에 node-4를 적습니다. 이후 node-4의 kubelet이 이를 보고 컨테이너를 띄웁니다.')}>
            <rect x={60} y={H - 30} width={W - 120} height={22} fill="none" pointerEvents="all" />
            <text x={W / 2} y={H - 14} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: 'var(--vok)'}}>
              → node-4에 binding (spec.nodeName: node-4)
            </text>
            <TipMark x={W / 2} y={H - 14} text="→ node-4에 binding (spec.nodeName: node-4)" bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
