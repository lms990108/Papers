import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 벡터를 수억 개 다룰 때 한 대에 모두 맡기면 생기는 문제(위)와, Milvus가 역할을 나누는 방식(아래)을 비교하는 정적 그림.
// 위: 쓰기, 인덱스 빌드, 검색이 한 서버의 CPU와 메모리를 나눠 쓰고, HNSW 인덱스 422.4GB가 노드 메모리 256GB(예)를 넘친다.
// 아래: Streaming Node(쓰기), Data Node(인덱스 빌드), Query Node(검색)로 나누고 원본은 오브젝트 스토리지에 둔다.
//       Query Node 두 대가 segment를 나눠 load하면 한 대에 약 211GB(422.4의 절반, 설명용)가 올라간다.
// 좌표: viewBox 460 x 416. 위 패널 y 0~166, 아래 패널 y 186~352, 대가 설명 y 374~406.

const W = 460;
const H = 416;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const RAM_GB = 256; // 노드 메모리(설명용 예)
const INDEX_GB = 422.4; // HNSW 1억 x 1024

// 위 패널
const CHIP_X = 10;
const CHIP_W = 130;
const CHIP_H = 26;
const CHIPS = [
  {y: 30, label: '쓰기 (색인)', tip: '새 벡터를 받아 저장하는 일입니다. 쓰는 동안 같은 서버의 CPU와 디스크를 씁니다.'},
  {y: 62, label: '인덱스 빌드', tip: '벡터로 검색용 인덱스(HNSW 같은 그래프)를 만드는 일입니다. CPU를 오래 씁니다.'},
  {y: 94, label: '검색', tip: '질문과 가까운 벡터를 찾는 일입니다. 인덱스가 메모리에 올라 있어야 빠릅니다.'},
];
const MX = 170;
const MW = 280;
const MY = 26;
const MH = 134;
const PX = 0.55; // px per GB
const BAR_X = MX + 10;
const BAR_Y = 92;
const BAR_H = 22;

// 아래 패널
const NODE_Y = 206;
const NODE_H = 86;
const NODES = [
  {x: 10, w: 100, title: 'Streaming Node', sub: '쓰기를 받음', color: CB, tip: 'Streaming Node는 쓰기를 받아 growing segment로 들고 있다가 저장(flush)합니다. 쓰기만 맡아서 검색과 자원을 다투지 않습니다.', arrow: 'down'},
  {x: 118, w: 100, title: 'Data Node', sub: '인덱스 빌드', color: CC, tip: 'Data Node는 인덱스 빌드와 compaction 같은 오프라인 작업을 맡습니다. 인덱스를 오래 만들어도 검색 노드의 CPU를 쓰지 않습니다.', arrow: 'both'},
  {x: 226, w: 108, title: 'Query Node', sub: '검색', color: CA, ram: INDEX_GB / 2, tip: 'Query Node는 저장된 segment를 메모리에 올려(load) 검색에 응답합니다. 인덱스가 커지면 Query Node를 늘려 segment를 나눠 올립니다.', arrow: 'up'},
  {x: 342, w: 108, title: 'Query Node', sub: '검색', color: CA, ram: INDEX_GB / 2, tip: 'Query Node는 저장된 segment를 메모리에 올려(load) 검색에 응답합니다. 인덱스가 커지면 Query Node를 늘려 segment를 나눠 올립니다.', arrow: 'up'},
];
const OBJ_Y = 322;
const OBJ_H = 34;

function Arrowhead({x, y, dir, color}) {
  // dir 'down' 이면 아래를, 'up' 이면 위를 가리킨다.
  const d = dir === 'down' ? 1 : -1;
  return <polygon points={`${x},${y} ${x - 4.5},${y - 8 * d} ${x + 4.5},${y - 8 * d}`} fill={color} />;
}

export default function MilvusRoles() {
  const {tipProps, tipLayer} = useSvgTip();
  const capW = RAM_GB * PX;
  const idxW = INDEX_GB * PX;
  const objTop = OBJ_Y;
  const nodeBottom = NODE_Y + NODE_H;

  return (
    <Viz
      title="한 대에 모두 맡길 때와 역할을 나눌 때"
      caption="위: 쓰기, 인덱스 빌드, 검색이 서버 한 대의 CPU와 메모리를 나눠 쓰고, 1억 × 1024 HNSW 인덱스(422.4GB)가 노드 메모리(예: 256GB)를 넘칩니다. 아래: Milvus는 쓰기, 인덱스 빌드, 검색을 다른 노드에 맡기고 원본은 오브젝트 스토리지에 둡니다. 노드 메모리 256GB와 Query Node에 인덱스가 반씩 올라간다는 값은 설명용 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 서버 한 대가 쓰기, 인덱스 빌드, 검색을 모두 맡는 모습이다. 세 일이 같은 CPU와 메모리를 나눠 쓰고, 메모리 256GB 예에 HNSW 인덱스 422.4GB가 올라가 166GB가 넘친다. 아래 그림은 Milvus가 Streaming Node는 쓰기, Data Node는 인덱스 빌드, Query Node 두 대는 검색을 맡고, 원본 데이터와 인덱스 파일은 오브젝트 스토리지에 두는 모습이다. Query Node 한 대에는 인덱스의 절반인 약 211GB가 올라간다."
        >
          {/* ---------- 위: 한 대에 모두 ---------- */}
          <g {...tipProps('벡터가 수억 개가 되면 서버 한 대에서 생기는 세 가지 문제를 한 장면으로 그렸습니다. 한 대 메모리에 다 안 올라가고, 쓰기와 검색이 자원을 뺏고, 인덱스 빌드가 CPU를 오래 씁니다.')}>
            <text x={10} y={16} className={s.t} style={{fontWeight: 700, fill: BAD}}>한 대에 모두 맡기면</text>
            <TipMark x={10} y={16} text="한 대에 모두 맡기면" bold anchor="start" />
          </g>

          {CHIPS.map((c) => (
            <g key={c.label}>
              <g {...tipProps(c.tip)}>
                <rect x={CHIP_X} y={c.y} width={CHIP_W} height={CHIP_H} rx={7} fill={tint(MUTED, 10)} stroke={MUTED} strokeWidth={1.3} pointerEvents="all" />
                <text x={CHIP_X + CHIP_W / 2} y={c.y + 17.5} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>{c.label}</text>
                <TipMark x={CHIP_X + CHIP_W / 2} y={c.y + 17.5} text={c.label} bold />
              </g>
              <line x1={CHIP_X + CHIP_W} y1={c.y + CHIP_H / 2} x2={MX - 5} y2={MY + 50} stroke={MUTED} strokeWidth={1.3} />
            </g>
          ))}
          <polygon points={`${MX - 1},${MY + 50} ${MX - 9},${MY + 45} ${MX - 9},${MY + 55}`} fill={MUTED} />

          <rect x={MX} y={MY} width={MW} height={MH} rx={9} fill={tint(BAD, 6)} stroke={BAD} strokeWidth={1.6} />
          <g {...tipProps('서버 한 대입니다. CPU와 메모리가 하나라서 세 가지 일이 서로 자원을 뺏습니다.')}>
            <text x={MX + 10} y={MY + 18} className={s.t} style={{fontWeight: 700}}>서버 한 대</text>
            <TipMark x={MX + 10} y={MY + 18} text="서버 한 대" bold anchor="start" />
          </g>
          <text x={MX + 92} y={MY + 18} className={s.ts}>CPU와 메모리를 셋이 함께 씀</text>

          <g {...tipProps('노드 메모리 용량입니다. 256GB는 설명을 위한 예이고 실제 서버 사양이 아닙니다. 이 안에 인덱스가 다 올라가야 빠르게 검색됩니다.')}>
            <text x={BAR_X} y={BAR_Y - 6} className={s.ts} style={{fontWeight: 600, fill: BASE}}>노드 메모리 (예: 256GB)</text>
            <TipMark x={BAR_X} y={BAR_Y - 6} text="노드 메모리 (예: 256GB)" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps('1억 × 1024 HNSW 인덱스입니다. 원본 벡터 409.6GB에 그래프 12.8GB를 더한 422.4GB입니다. 메모리 안쪽 256GB는 올라가지만 나머지 166.4GB는 올릴 곳이 없습니다.')}>
            <rect x={BAR_X} y={BAR_Y} width={capW} height={BAR_H} fill={tint(CA, 34)} stroke={CA} strokeWidth={1.3} pointerEvents="all" />
            <rect x={BAR_X + capW} y={BAR_Y} width={idxW - capW} height={BAR_H} fill={tint(BAD, 30)} stroke={BAD} strokeWidth={1.3} strokeDasharray="4 3" pointerEvents="all" />
            <text x={BAR_X + capW + (idxW - capW) / 2} y={BAR_Y + 15} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700}}>166GB 넘침</text>
          </g>
          <g {...tipProps('메모리 용량 256GB 선입니다. 이 선을 넘는 인덱스는 올리지 못해 느려지거나 OOM(메모리 부족으로 프로세스가 죽는 일)이 납니다.')}>
            <line x1={BAR_X + capW} y1={BAR_Y - 4} x2={BAR_X + capW} y2={BAR_Y + BAR_H + 4} stroke={BAD} strokeWidth={2} />
            <line x1={BAR_X + capW} y1={BAR_Y - 6} x2={BAR_X + capW} y2={BAR_Y + BAR_H + 6} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          </g>
          <text x={BAR_X} y={BAR_Y + BAR_H + 18} className={s.ts} style={{fill: BASE}}>HNSW 인덱스 422.4GB (1억 × 1024)</text>
          <text x={BAR_X} y={BAR_Y + BAR_H + 36} className={s.ts} style={{fill: BAD, fontWeight: 600}}>노드를 키우거나 샤딩을 직접 짜야 함</text>

          {/* ---------- 아래: 역할 나눔 ---------- */}
          <line x1={10} y1={180} x2={W - 10} y2={180} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
          <g {...tipProps('Milvus는 쓰기를 받는 노드, 인덱스를 만드는 노드, 검색하는 노드를 나누고 원본은 값싼 오브젝트 스토리지에 둡니다.')}>
            <text x={10} y={198} className={s.t} style={{fontWeight: 700, fill: OK}}>Milvus는 역할을 나눔</text>
            <TipMark x={10} y={198} text="Milvus는 역할을 나눔" bold anchor="start" />
          </g>

          {NODES.map((n, i) => {
            const cx = n.x + n.w / 2;
            const ramCapW = n.w - 20;
            const ramFill = ramCapW * (n.ram / RAM_GB);
            return (
              <g key={i}>
                <g {...tipProps(n.tip)}>
                  <rect x={n.x} y={NODE_Y} width={n.w} height={NODE_H} rx={8} fill={tint(n.color, 14)} stroke={n.color} strokeWidth={1.6} pointerEvents="all" />
                  <text x={cx} y={NODE_Y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>{n.title}</text>
                  <TipMark x={cx} y={NODE_Y + 18} text={n.title} size={12} bold />
                  <text x={cx} y={NODE_Y + 34} textAnchor="middle" className={s.ts} style={{fill: BASE}}>{n.sub}</text>
                </g>
                {n.ram ? (
                  <g {...tipProps(`이 Query Node에 올라간 몫입니다. 인덱스 422.4GB를 두 대가 반씩 나눠 올린다고 가정해 약 ${Math.round(n.ram)}GB입니다(설명용). 노드 메모리 256GB 안에 들어옵니다.`)}>
                    <rect x={n.x + 10} y={NODE_Y + 44} width={ramCapW} height={14} fill="none" stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
                    <rect x={n.x + 10} y={NODE_Y + 44} width={ramFill} height={14} fill={tint(CA, 34)} stroke={CA} strokeWidth={1.2} />
                    <text x={cx} y={NODE_Y + 74} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600}}>{`${Math.round(n.ram)}GB / ${RAM_GB}GB`}</text>
                    <TipMark x={cx} y={NODE_Y + 74} text={`${Math.round(n.ram)}GB / ${RAM_GB}GB`} size={11.5} bold />
                  </g>
                ) : null}

                {/* 오브젝트 스토리지와 주고받는 화살표 */}
                {n.arrow === 'down' ? (
                  <g>
                    <line x1={cx} y1={nodeBottom} x2={cx} y2={objTop - 7} stroke={n.color} strokeWidth={1.6} />
                    <Arrowhead x={cx} y={objTop - 1} dir="down" color={n.color} />
                  </g>
                ) : null}
                {n.arrow === 'up' ? (
                  <g>
                    <line x1={cx} y1={nodeBottom + 7} x2={cx} y2={objTop} stroke={n.color} strokeWidth={1.6} strokeDasharray="4 3" />
                    <Arrowhead x={cx} y={nodeBottom + 1} dir="up" color={n.color} />
                  </g>
                ) : null}
                {n.arrow === 'both' ? (
                  <g>
                    <line x1={cx - 8} y1={nodeBottom} x2={cx - 8} y2={objTop - 7} stroke={n.color} strokeWidth={1.6} />
                    <Arrowhead x={cx - 8} y={objTop - 1} dir="down" color={n.color} />
                    <line x1={cx + 8} y1={nodeBottom + 7} x2={cx + 8} y2={objTop} stroke={n.color} strokeWidth={1.6} strokeDasharray="4 3" />
                    <Arrowhead x={cx + 8} y={nodeBottom + 1} dir="up" color={n.color} />
                  </g>
                ) : null}
              </g>
            );
          })}

          <g {...tipProps('S3, MinIO 같은 값싼 저장소입니다. 데이터와 인덱스 파일의 원본이 여기에 있습니다. Query Node가 검색 전에 여기서 받아 메모리에 올립니다(load). 실선 화살표는 저장, 점선 화살표는 읽기입니다.')}>
            <rect x={10} y={OBJ_Y} width={W - 20} height={OBJ_H} rx={8} fill={tint(OK, 10)} stroke={OK} strokeWidth={1.6} pointerEvents="all" />
            <text x={W / 2} y={OBJ_Y + 21} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>오브젝트 스토리지 (S3, MinIO): 원본 데이터와 인덱스 파일</text>
            <TipMark x={W / 2} y={OBJ_Y + 21} text="오브젝트 스토리지 (S3, MinIO): 원본 데이터와 인덱스 파일" size={12.5} bold />
          </g>

          <g {...tipProps('역할을 나누면 노드를 따로 늘릴 수 있지만 대가가 있습니다. 구성요소(etcd, WAL, 오브젝트 스토리지 등)가 늘어 운영이 복잡해집니다.')}>
            <text x={10} y={380} className={s.ts} style={{fontWeight: 700, fill: BASE}}>대가</text>
            <TipMark x={10} y={380} text="대가" size={11.5} bold anchor="start" />
          </g>
          <text x={40} y={380} className={s.ts}>구성요소가 많아 운영이 복잡하고, Query Node는 데이터를</text>
          <text x={40} y={396} className={s.ts}>메모리에 올려 두는 것이 기본이라 메모리 계산이 중요해집니다.</text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
