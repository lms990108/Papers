import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 노드 한 대(es-0)로 띄운 ES. docs-v1의 primary shard는 놓였지만 replica는 놓일 노드가 없어 UNASSIGNED.
// indexer(bulk)와 agent-api(검색)가 모두 이 노드 하나에 기대고 있어 재시작하면 둘 다 멈춘다.
// 색: primary 파랑(--va), 배치 못 한 replica 빨강 점선(--vbad), health yellow 주황(--vb), 요청 화살표 회색.
// 좌표: viewBox 460 x 290.

const W = 460;
const H = 290;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NODE = {x: 168, y: 46, w: 160, h: 196};
const PRI = {x: 184, y: 104, w: 128, h: 56};
const REP = {x: 346, y: 104, w: 104, h: 56};

function Client({x, y, label, sub, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={112} height={44} rx={6} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.2} />
      <text x={x + 56} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={x + 56} y={y + 19} text={label} bold />
      <text x={x + 56} y={y + 35} textAnchor="middle" className={s.ts}>
        {sub}
      </text>
    </g>
  );
}

export default function ArchitectureSingleNode() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="노드 한 대로 띄운 클러스터"
      caption="docs-v1의 primary shard는 es-0에 놓였지만 replica는 같은 노드에 둘 수 없어 UNASSIGNED로 남고 상태가 yellow가 됩니다. 색인과 검색이 모두 es-0 하나에 기대고 있어 이 노드가 재시작하는 동안 둘 다 실패합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="왼쪽에 indexer와 agent-api가 있고 둘 다 가운데 노드 es-0으로 요청을 보낸다. es-0 안에는 docs-v1 shard 0 primary가 STARTED 상태로 있다. 노드 바깥 오른쪽에 shard 0 replica가 빨간 점선 상자로 UNASSIGNED 상태다. 위쪽에 클러스터 상태 yellow 표시가 있다."
        >
          <defs>
            <marker id="es-single-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 클라이언트 */}
          <Client
            x={14}
            y={70}
            label="indexer"
            sub="청크 bulk 색인"
            tipProps={tipProps}
            tip="indexer: Kafka 토픽 docs.ingest를 읽어 청크를 만들고 docs-v1에 bulk로 씁니다. 노드가 하나뿐이라 모든 bulk 요청이 es-0으로 갑니다."
          />
          <Client
            x={14}
            y={178}
            label="agent-api"
            sub="alias docs로 검색"
            tipProps={tipProps}
            tip="agent-api: 질문마다 BM25와 kNN 검색을 보냅니다. 받을 수 있는 노드가 es-0 하나뿐입니다."
          />
          <line x1={128} y1={92} x2={NODE.x - 4} y2={120} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#es-single-arrow)" />
          <line x1={128} y1={200} x2={NODE.x - 4} y2={170} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#es-single-arrow)" />

          {/* 노드 */}
          <g {...tipProps('es-0: 쿠버네티스 파드 하나로 띄운 ES 노드입니다. 역할을 따로 정하지 않아 master, data, ingest를 모두 맡습니다. 이 노드가 재시작하는 동안 클러스터 전체가 멈춥니다.')}>
            <rect x={NODE.x} y={NODE.y} width={NODE.w} height={NODE.h} rx={8} fill={tint(MUTED, 4)} stroke={MUTED} strokeWidth={1.4} pointerEvents="all" />
            <text x={NODE.x + NODE.w / 2} y={NODE.y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              노드 es-0
            </text>
            <TipMark x={NODE.x + NODE.w / 2} y={NODE.y + 22} text="노드 es-0" bold />
            <text x={NODE.x + NODE.w / 2} y={NODE.y + 40} textAnchor="middle" className={s.ts}>
              master · data · ingest
            </text>
          </g>

          {/* primary */}
          <g {...tipProps('docs-v1 shard 0 primary: 청크 100만 개가 모두 이 shard 하나에 들어 있습니다(number_of_shards 기본값 1). 상태는 STARTED라 색인과 검색은 됩니다.')}>
            <rect x={PRI.x} y={PRI.y} width={PRI.w} height={PRI.h} rx={6} fill={tint('var(--va)', 22)} stroke="var(--va)" strokeWidth={1.4} />
            <text x={PRI.x + PRI.w / 2} y={PRI.y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              shard 0 · primary
            </text>
            <TipMark x={PRI.x + PRI.w / 2} y={PRI.y + 22} text="shard 0 · primary" bold />
            <text x={PRI.x + PRI.w / 2} y={PRI.y + 41} textAnchor="middle" className={s.ts}>
              STARTED · 청크 100만
            </text>
          </g>

          <text x={NODE.x + NODE.w / 2} y={196} textAnchor="middle" className={s.ts}>
            색인도 검색도 이 노드 하나
          </text>
          <text x={NODE.x + NODE.w / 2} y={214} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
            재시작 = 전체 중단
          </text>

          {/* replica */}
          <g {...tipProps('shard 0 replica: number_of_replicas 기본값 1이라 사본 하나가 필요하지만, 같은 shard의 사본은 primary와 같은 노드에 두지 않습니다. 다른 노드가 없으니 UNASSIGNED로 남습니다. _cluster/allocation/explain에서 same_shard 결정이 NO로 나옵니다.')}>
            <rect x={REP.x} y={REP.y} width={REP.w} height={REP.h} rx={6} fill={tint('var(--vbad)', 6)} stroke="var(--vbad)" strokeWidth={1.4} strokeDasharray="5 4" pointerEvents="all" />
            <text x={REP.x + REP.w / 2} y={REP.y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              replica
            </text>
            <TipMark x={REP.x + REP.w / 2} y={REP.y + 22} text="replica" bold />
            <text x={REP.x + REP.w / 2} y={REP.y + 41} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              UNASSIGNED
            </text>
          </g>
          <text x={REP.x + REP.w / 2} y={REP.y + 76} textAnchor="middle" className={s.ts}>
            놓일 다른
          </text>
          <text x={REP.x + REP.w / 2} y={REP.y + 92} textAnchor="middle" className={s.ts}>
            노드가 없음
          </text>

          {/* health */}
          <g {...tipProps('클러스터 상태 yellow: primary는 모두 배치됐지만 replica 일부가 배치되지 않았다는 뜻입니다. 데이터를 잃은 것은 아니지만, 이 상태에서 노드나 디스크를 잃으면 복구할 사본이 없습니다.')}>
            <rect x={REP.x - 2} y={50} width={108} height={30} rx={15} fill={tint('var(--vb)', 25)} stroke="var(--vb)" strokeWidth={1.4} />
            <text x={REP.x + 52} y={70} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              health: yellow
            </text>
            <TipMark x={REP.x + 52} y={70} text="health: yellow" bold />
          </g>

          {/* 아래 범례 */}
          <rect x={20} y={262} width={14} height={10} fill={tint('var(--va)', 22)} stroke="var(--va)" />
          <text x={40} y={271} className={s.ts}>배치된 shard 사본</text>
          <rect x={160} y={262} width={14} height={10} fill="none" stroke="var(--vbad)" strokeDasharray="3 2" />
          <text x={180} y={271} className={s.ts}>배치 못 한 사본</text>
          <line x1={290} y1={267} x2={316} y2={267} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#es-single-arrow)" />
          <text x={322} y={271} className={s.ts}>요청</text>
          <line x1={0} y1={252} x2={W} y2={252} stroke={LINE} strokeWidth={0.6} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
