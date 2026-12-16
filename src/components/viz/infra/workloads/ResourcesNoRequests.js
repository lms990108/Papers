import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// requests 없이 띄운 파드 넷이 있는 노드 하나를 두 눈으로 비교하는 정적 그림.
// 왼쪽: 스케줄러가 보는 requests 합(0Gi). 오른쪽: 같은 시각의 실제 메모리 사용량(합 7.8Gi).
// 숫자: allocatable 7.5Gi, 사용량 vector-db 3.2 + agent-api 2.6 + ingest-api 1.1 + reindex 0.9 = 7.8Gi.
// 색: ingest-api 파랑(--va), agent-api 보라(--vc), vector-db 주황(--vb), reindex 회색, 넘친 부분 빨강(--vbad).
// 좌표: viewBox 460 x 300. 세로축 0Gi = y 252, 1Gi = 23px.

const W = 460;
const H = 300;
const BASE_Y = 252;
const PX = 23;
const y = (gi) => BASE_Y - gi * PX;
const ALLOC = 7.5;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const AXIS_X = 46;
const L_X = 80;
const R_X = 262;
const BAR_W = 120;

const USE = [
  {name: 'vector-db', gi: 3.2, color: 'var(--vb)', tip: 'vector-db 3.2Gi: 재색인 중이라 인덱스를 메모리에 많이 올려 둔 벡터 DB입니다. requests가 없어 스케줄러는 이 파드의 몫을 0으로 셌습니다.'},
  {name: 'agent-api', gi: 2.6, color: 'var(--vc)', tip: 'agent-api 2.6Gi: reindex가 보낸 문서를 색인하느라 평소보다 많이 씁니다. requests가 없습니다.'},
  {name: 'ingest-api', gi: 1.1, color: 'var(--va)', tip: 'ingest-api 1.1Gi: 1200초짜리 요청 몇 건을 처리하고 있습니다. requests가 없어 BestEffort 등급이고, 노드가 모자라면 가장 먼저 내보내질 수 있습니다.'},
  {name: 'reindex', gi: 0.9, color: MUTED, tip: 'reindex 0.9Gi: 밤마다 도는 재색인 CronJob의 파드입니다. 이 파드가 뜨면서 합계가 노드 한도를 넘었습니다.'},
];
const TOTAL = USE.reduce((a, u) => a + u.gi, 0); // 7.8

export default function ResourcesNoRequests() {
  const {tipProps, tipLayer} = useSvgTip();
  let acc = 0;
  const segs = USE.map((u) => {
    const y1 = y(acc);
    acc += u.gi;
    const y0 = y(acc);
    return {...u, top: y0, h: y1 - y0};
  });
  const totalTop = y(TOTAL);
  const allocY = y(ALLOC);

  return (
    <Viz
      title="requests가 없을 때 스케줄러가 보는 노드와 실제 노드"
      caption="왼쪽: 스케줄러는 노드에 놓인 파드들의 requests 합으로 남은 자리를 셉니다. 네 파드 모두 requests가 없어 합이 0이고 7.5Gi가 통째로 비어 보입니다. 오른쪽: 같은 시각 실제 사용량의 합은 7.8Gi로 노드가 파드에 줄 수 있는 7.5Gi를 넘습니다. 숫자는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="두 막대 비교. 왼쪽 막대는 스케줄러가 보는 requests 합으로 0기가이고 7.5기가가 모두 비어 있다. 오른쪽 막대는 실제 메모리 사용량으로 vector-db 3.2, agent-api 2.6, ingest-api 1.1, reindex 0.9기가를 쌓아 7.8기가이며 allocatable 7.5기가 선을 넘는다."
        >
          {/* 제목 */}
          <text x={L_X + BAR_W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            스케줄러가 보는 node-1
          </text>
          <text x={R_X + BAR_W / 2} y={22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            실제 메모리 사용량 (밤 2시)
          </text>

          {/* 세로축 */}
          <line x1={AXIS_X} y1={y(0)} x2={AXIS_X} y2={y(8.4)} stroke={LINE} strokeWidth={1} />
          {[0, 2, 4, 6, 8].map((g) => (
            <g key={g}>
              <line x1={AXIS_X - 4} y1={y(g)} x2={AXIS_X} y2={y(g)} stroke={LINE} strokeWidth={1} />
              <text x={AXIS_X - 7} y={y(g) + 4} textAnchor="end" className={s.ts}>
                {g}Gi
              </text>
            </g>
          ))}
          <line x1={AXIS_X} y1={y(0)} x2={W - 12} y2={y(0)} stroke={LINE} strokeWidth={1} />

          {/* 왼쪽: requests 합 */}
          <g
            {...tipProps(
              '스케줄러가 계산한 남은 자리: allocatable 7.5Gi − requests 합 0Gi = 7.5Gi. 실제로 얼마를 쓰는지는 보지 않으므로 이 노드에 파드를 더 놓아도 된다고 판단합니다.'
            )}
          >
            <rect
              x={L_X}
              y={allocY}
              width={BAR_W}
              height={y(0) - allocY}
              rx={4}
              fill={tint(MUTED, 6)}
              stroke={MUTED}
              strokeWidth={1.2}
              strokeDasharray="4 4"
              pointerEvents="all"
            />
            <text x={L_X + BAR_W / 2} y={150} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              requests 합 0Gi
            </text>
            <TipMark x={L_X + BAR_W / 2} y={150} text="requests 합 0Gi" bold />
            <text x={L_X + BAR_W / 2} y={170} textAnchor="middle" className={s.ts}>
              빈 자리 7.5Gi로 보임
            </text>
          </g>
          <line x1={L_X} y1={y(0)} x2={L_X + BAR_W} y2={y(0)} stroke="var(--va)" strokeWidth={3} />

          {/* 오른쪽: 실제 사용량 */}
          {segs.map((g) => (
            <g key={g.name} {...tipProps(g.tip)}>
              <rect x={R_X} y={g.top} width={BAR_W} height={g.h} fill={tint(g.color, 30)} stroke={g.color} strokeWidth={1.2} pointerEvents="all" />
              <text x={R_X + BAR_W / 2} y={g.h < 25 ? g.top + g.h - 5 : g.top + g.h / 2 + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                {g.name} {g.gi}Gi
              </text>
            </g>
          ))}
          {/* 넘친 부분 */}
          <rect x={R_X} y={totalTop} width={BAR_W} height={allocY - totalTop} fill="var(--vbad)" opacity={0.45} pointerEvents="none" />

          {/* allocatable 선 */}
          <g {...tipProps('allocatable 7.5Gi: 노드 메모리 8Gi에서 운영체제와 kubelet 몫, 축출 여유분을 뺀 값입니다. 파드들이 쓸 수 있는 메모리의 한도입니다.')}>
            <line x1={AXIS_X} y1={allocY} x2={R_X + BAR_W + 6} y2={allocY} stroke="var(--vbad)" strokeWidth={1.5} strokeDasharray="5 4" />
            <line x1={AXIS_X} y1={allocY} x2={R_X + BAR_W + 6} y2={allocY} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={L_X + BAR_W / 2} y={allocY - 6} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              allocatable 7.5Gi
            </text>
          </g>

          {/* 합계 표시 */}
          <g {...tipProps('합계 7.8Gi로 allocatable보다 0.3Gi 많습니다. kubelet이 메모리 압박을 감지하면 파드를 골라 축출하고, 그보다 빠르게 바닥나면 커널이 프로세스를 강제로 끝냅니다.')}>
            <rect x={R_X + BAR_W + 4} y={totalTop - 6} width={64} height={40} fill="none" pointerEvents="all" />
            <text x={R_X + BAR_W + 10} y={totalTop + 6} className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              합 7.8Gi
            </text>
            <TipMark x={R_X + BAR_W + 10} y={totalTop + 6} text="합 7.8Gi" size={11.5} bold anchor="start" />
            <text x={R_X + BAR_W + 10} y={totalTop + 24} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              0.3Gi 넘침
            </text>
          </g>

          {/* 아래 설명 */}
          <text x={L_X + BAR_W / 2} y={276} textAnchor="middle" className={s.ts}>
            파드 4개 모두 requests 없음
          </text>
          <text x={R_X + BAR_W / 2} y={276} textAnchor="middle" className={s.ts}>
            축출이나 OOM 대상이 생김
          </text>
          <text x={L_X + BAR_W / 2} y={292} textAnchor="middle" className={s.ts}>
            → 더 놓아도 된다고 판단
          </text>
          <text x={R_X + BAR_W / 2} y={292} textAnchor="middle" className={s.ts}>
            → 누가 먼저인지 기준 없음
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
