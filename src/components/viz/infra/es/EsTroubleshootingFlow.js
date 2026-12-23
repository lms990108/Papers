import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 판단 흐름 그림(정적). 앱 쪽 증상에서 출발해 _cluster/health → _cat/nodes → 스레드 풀 → 개별 질의 순으로 좁혀 간다.
// 네 갈래: A red·yellow(빨강), B heap·GC(보라), C 디스크 95%(주황), D 자원 정상 → 스레드 풀(파랑).
// 칸은 실선 = 실행할 명령, 점선 = 갈림 조건, 옅은 색 채움 = 흔한 원인과 처치.

const W = 460;
const H = 446;

const SURF = 'var(--ifm-background-surface-color)';
const BASE = 'var(--ifm-font-color-base)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CW = 105;
const COL_X = [8, 122, 236, 350];
const cx = (i) => COL_X[i] + CW / 2;

const KIND = {
  cmd: {fill: 12, dash: undefined, mono: true},
  cond: {fill: 0, dash: '4 3', mono: false},
  cause: {fill: 26, dash: undefined, mono: false},
};

function Node({x, y, w, h, label, sub, color, kind, tip, tipProps}) {
  const k = KIND[kind];
  const fs = kind === 'cmd' ? 10 : 10.5;
  const ly = sub ? y + h / 2 - 3 : y + h / 2 + 4;
  return (
    <g {...tipProps(tip)}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={6}
        fill={k.fill ? tint(color, k.fill) : SURF}
        stroke={color}
        strokeWidth={1.3}
        strokeDasharray={k.dash}
        pointerEvents="all"
      />
      <text
        x={x + w / 2}
        y={ly}
        textAnchor="middle"
        className={s.ts}
        style={{fontSize: fs, fontWeight: 700, fontFamily: k.mono ? 'var(--ifm-font-family-monospace)' : undefined}}
      >
        {label}
      </text>
      <TipMark x={x + w / 2} y={ly} text={label} size={fs} bold dy={3} />
      {sub ? (
        <text x={x + w / 2} y={y + h / 2 + 11} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Edge({x1, y1, x2, y2, label, lx, ly}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 6 * Math.cos(a);
  const hy = y2 - 6 * Math.sin(a);
  const p1 = `${hx - 3.5 * Math.sin(a)},${hy + 3.5 * Math.cos(a)}`;
  const p2 = `${hx + 3.5 * Math.sin(a)},${hy - 3.5 * Math.cos(a)}`;
  return (
    <g>
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={MUTED} strokeWidth={1.2} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={MUTED} />
      {label ? (
        <text x={lx} y={ly} textAnchor="middle" className={s.ts} style={{fontSize: 10, fontWeight: 600}}>
          {label}
        </text>
      ) : null}
    </g>
  );
}

export default function EsTroubleshootingFlow() {
  const {tipProps, tipLayer} = useSvgTip();
  const red = 'var(--vbad)';
  const purple = 'var(--vc)';
  const orange = 'var(--vb)';
  const blue = 'var(--va)';

  const R0 = 8;
  const R1 = 64;
  const R2 = 126;
  const R3 = 192;
  const R4 = 248;
  const R5 = 314;
  const R6 = 384;

  return (
    <Viz
      title="증상에서 원인까지: 넓게 보고 좁히는 순서"
      caption="실선 칸은 실행할 명령, 점선 칸은 갈림 조건, 색을 채운 칸은 흔한 원인과 처치입니다. 클러스터 상태가 red·yellow면 왼쪽 갈래로 shard 배치를 보고, green이면 노드 자원을 본 뒤 heap, 디스크, 스레드 풀 갈래 중 하나로 내려갑니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="맨 위 증상은 검색 타임아웃, bulk 429, consumer lag이다. 다음은 _cluster/health. red나 yellow면 _cat/shards, _cluster/allocation/explain으로 노드별 거절 이유를 읽어 노드 이탈, 디스크 watermark, 할당 규칙을 찾는다. green이면 _cat/nodes와 _health_report를 보고, heap과 GC가 높으면 _nodes/stats의 old 영역과 breaker를 보며 큰 집계, fielddata, shard 과다를 찾는다. 디스크가 95%면 _cat/allocation으로 가득 찬 노드를 찾아 공간을 확보한다. 자원이 정상이면 _cat/thread_pool을 보고 write 거절이면 bulk를 줄이고 쓰기를 나누며, search 대기열이면 slow log, profile, hot threads로 느린 질의를 찾는다."
        >
          <Node
            x={80}
            y={R0}
            w={300}
            h={34}
            label="증상: 검색 타임아웃 · bulk 429 · lag"
            color={BASE}
            kind="cause"
            tipProps={tipProps}
            tip="앱 쪽에서 보이는 증상입니다. agent-api의 검색 타임아웃, indexer의 bulk 429, Kafka consumer group indexer의 lag 증가 모두 같은 순서로 좁혀 갑니다."
          />
          <Edge x1={230} y1={R0 + 34} x2={230} y2={R1} />
          <Node
            x={140}
            y={R1}
            w={180}
            h={32}
            label="GET _cluster/health"
            color={BASE}
            kind="cmd"
            tipProps={tipProps}
            tip="첫 갈림길입니다. status가 red면 primary가 없는 shard가, yellow면 replica가 없는 shard가 있습니다. green이면 shard 배치는 정상이니 노드 자원으로 넘어갑니다."
          />

          <Edge x1={190} y1={R1 + 32} x2={cx(0)} y2={R2} label="red · yellow" lx={92} ly={R2 - 14} />
          <Edge x1={270} y1={R1 + 32} x2={cx(2) + 10} y2={R2} label="green" lx={300} ly={R2 - 14} />

          {/* A: red·yellow */}
          <Node x={COL_X[0]} y={R2} w={CW} h={34} label="_cat/shards" sub="UNASSIGNED와 이유" color={red} kind="cmd" tipProps={tipProps} tip="할당되지 않은 shard와 unassigned.reason(NODE_LEFT, ALLOCATION_FAILED 등)을 봅니다. p(primary)가 빠졌으면 red의 원인입니다." />
          <Edge x1={cx(0)} y1={R2 + 34} x2={cx(0)} y2={R3} />
          <Node x={COL_X[0]} y={R3} w={CW} h={40} label="allocation" sub="/explain" color={red} kind="cmd" tipProps={tipProps} tip="GET _cluster/allocation/explain: 고른 shard 하나를 노드마다 왜 놓을 수 없는지 decider별로 설명합니다. 장애 대응에서 가장 많이 쓰는 명령입니다." />
          <Edge x1={cx(0)} y1={R3 + 40} x2={cx(0)} y2={R4 + 18} />
          <Node x={COL_X[0]} y={R4 + 18} w={CW} h={46} label="노드별 decider" sub="same_shard · disk…" color={red} kind="cond" tipProps={tipProps} tip="node_allocation_decisions의 deciders를 읽습니다. same_shard는 정상적인 거절이고, disk_threshold·filter·max_retry가 손볼 대상입니다." />
          <Edge x1={cx(0)} y1={R4 + 64} x2={cx(0)} y2={R5 + 20} />
          <Node x={COL_X[0]} y={R5 + 20} w={CW} h={58} label="노드 복구" sub="디스크 확보 · retry" color={red} kind="cause" tipProps={tipProps} tip="빠진 노드를 되살리거나 디스크를 확보하고, 재시도 한도에 도달했으면 원인을 고친 뒤 POST _cluster/reroute?retry_failed. primary를 잃었으면 스냅샷 복원이 먼저입니다." />

          {/* B·C·D 공통 */}
          <Node x={COL_X[1]} y={R2} w={COL_X[3] + CW - COL_X[1]} h={34} label="_cat/nodes · _health_report" sub="heap · cpu · disk 를 노드별로" color={BASE} kind="cmd" tipProps={tipProps} tip="노드마다 heap.percent, cpu, load, disk.used_percent를 한눈에 봅니다. 한 노드만 튀는지, 모두 높은지가 다음 갈림길입니다. ram.percent가 99%인 것은 page cache라 정상입니다." />
          {[1, 2, 3].map((i) => (
            <Edge key={i} x1={cx(i)} y1={R2 + 34} x2={cx(i)} y2={R3} />
          ))}
          <Node x={COL_X[1]} y={R3} w={CW} h={40} label="heap·GC 높음" sub="old 영역 85%↑" color={purple} kind="cond" tipProps={tipProps} tip="heap.percent가 계속 높거나 로그에 GC overhead 경고가 찍힙니다. 순간값보다 old 영역 사용률로 판단합니다." />
          <Node x={COL_X[2]} y={R3} w={CW} h={40} label="디스크 95%" sub="쓰기 차단" color={orange} kind="cond" tipProps={tipProps} tip="flood stage(95%)를 넘은 노드가 있으면 그 노드에 shard가 있는 인덱스가 읽기 전용이 되어 bulk가 모두 429로 실패합니다." />
          <Node x={COL_X[3]} y={R3} w={CW} h={40} label="자원 정상" sub="그런데 느림·거절" color={blue} kind="cond" tipProps={tipProps} tip="heap, CPU, 디스크가 모두 정상인데 느리거나 거절된다면 요청이 몰려 줄을 섰거나 특정 질의가 무겁습니다." />

          {[1, 2, 3].map((i) => (
            <Edge key={`e4-${i}`} x1={cx(i)} y1={R3 + 40} x2={cx(i)} y2={R4 + 18} />
          ))}
          <Node x={COL_X[1]} y={R4 + 18} w={CW} h={46} label="_nodes/stats" sub="jvm.old · breaker" color={purple} kind="cmd" tipProps={tipProps} tip="GET _nodes/stats로 old 영역의 used/max와 circuit breaker의 tripped 수를 봅니다. 어떤 요청이 heap을 썼는지 단서가 됩니다." />
          <Node x={COL_X[2]} y={R4 + 18} w={CW} h={46} label="_cat/allocation" sub="노드별 disk.percent" color={orange} kind="cmd" tipProps={tipProps} tip="노드별 디스크 사용률과 shard 수를 봅니다. 한 노드에만 큰 인덱스가 몰렸는지 확인합니다." />
          <Node x={COL_X[3]} y={R4 + 18} w={CW} h={46} label="_cat/thread_pool" sub="write · search" color={blue} kind="cmd" tipProps={tipProps} tip="GET _cat/thread_pool/write,search?v&h=node_name,name,size,active,queue,rejected. 어느 노드의 어느 풀이 넘쳤는지 봅니다." />

          {[1, 2].map((i) => (
            <Edge key={`e5-${i}`} x1={cx(i)} y1={R4 + 64} x2={cx(i)} y2={R5 + 20} />
          ))}
          <Node x={COL_X[1]} y={R5 + 20} w={CW} h={58} label="큰 집계 · fielddata" sub="shard 과다" color={purple} kind="cause" tipProps={tipProps} tip="수백만 버킷 집계, text 필드 fielddata, 작은 shard 수천 개가 흔한 원인입니다. 요청 크기를 제한하고 매핑과 shard 수를 고칩니다." />
          <Node x={COL_X[2]} y={R5 + 20} w={CW} h={58} label="공간 확보" sub="90% 아래면 자동 해제" color={orange} kind="cause" tipProps={tipProps} tip="오래된 인덱스를 지우거나 PVC를 늘립니다. 사용률이 high watermark(90%) 아래로 내려오면 쓰기 차단이 자동으로 풀립니다." />

          <Edge x1={cx(3)} y1={R4 + 64} x2={cx(3)} y2={R5 + 20} />
          <Node x={COL_X[3]} y={R5 + 20} w={CW} h={46} label="write 거절" sub="bulk 줄이기 · 분산" color={blue} kind="cause" tipProps={tipProps} tip="write rejected가 늘면 동시 bulk 수와 크기를 줄이고 429 항목만 backoff로 다시 보냅니다. 한 노드에만 몰렸다면 shard 배치를 고칩니다." />
          <polyline
            points={`${COL_X[3]},${R4 + 41} ${COL_X[3] - 4.5},${R4 + 41} ${COL_X[3] - 4.5},${R6 + 31}`}
            fill="none"
            stroke={MUTED}
            strokeWidth={1.2}
          />
          <Edge x1={COL_X[3] - 4.5} y1={R6 + 31} x2={COL_X[3]} y2={R6 + 31} />
          <Node x={COL_X[3]} y={R6 + 8} w={CW} h={46} label="search 대기열" sub="slow log · profile" color={blue} kind="cause" tipProps={tipProps} tip="search queue가 쌓이면 shard 작업 하나가 느려진 것입니다. slow log로 범인 질의를 찾고 profile과 hot threads로 어디에 시간을 쓰는지 봅니다." />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
