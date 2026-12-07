import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// Milvus에서 데이터가 insert부터 compaction까지 거치는 단계와, 각 단계에서 RAM과 오브젝트 스토리지에 무엇이 있는지를 따라간다.
// 숫자는 설명용 단위이고 실제 크기가 아니다.
//   segment A 데이터 12 = 벡터 필드 8 + 스칼라 필드 4
//   A의 HNSW 인덱스 파일 9 = 벡터 8 + 그래프 1 (본문: HNSW = 원본 + 그래프)
//   전체 load로 올라오는 양 13 = 인덱스 9 + 스칼라 필드 4 (본문: 인덱스 상주분 + 스칼라 필드)
//   삭제 표시 3행(25%)을 반영한 새 segment A′: 데이터 9, 인덱스 7, load 10
// hover 풀이: SvgTip. viewBox가 470 이상이라 Viz가 svg의 바로 바깥 상자에 가로 스크롤(overflow)을 걸므로,
// svg는 안쪽 div에 넣고 tipWrap은 그 바깥에 둔다(툴팁이 잘리지 않게).
//
// 단계: 0 insert / 1 seal / 2 인덱스 빌드 / 3 load / 4 delete / 5 compaction / 6 handoff / 7 GC

const W = 540;
const H = 384;
const STEP_MS = 2500;
const U = 9; // 오브젝트 스토리지 막대: 단위당 픽셀
const UR = 10; // RAM 막대: 단위당 픽셀
const MMAP_RESIDENT = 0.4; // mmap을 켰을 때 RAM에 올라와 있는 비율(설명용)

const STEPS = [
  {
    title: 'insert',
    nodes: ['stream'],
    note: '새 데이터가 growing segment로 들어옵니다. growing segment는 아직 오브젝트 스토리지에 저장되지 않은 새 데이터이고, Streaming Node가 메모리에 들고 있습니다.',
  },
  {
    title: 'seal과 flush',
    nodes: ['stream'],
    note: 'segment가 가득 차면(기본 설정으로 약 123MB) seal되어 더는 수정할 수 없고, Streaming Node가 flush해 오브젝트 스토리지에 저장합니다. 이것이 sealed segment A입니다. 새로 들어오는 데이터는 다시 새 growing segment로 쌓입니다.',
  },
  {
    title: '인덱스 빌드',
    nodes: ['data'],
    note: '인덱스는 sealed segment마다 따로 빌드됩니다. Data Node가 A의 인덱스를 만들어 인덱스 파일을 오브젝트 스토리지에 저장합니다. 이 시점까지 RAM에는 growing segment밖에 없고, 검색용 sealed 데이터는 아직 메모리에 없습니다.',
  },
  {
    title: 'load',
    nodes: ['query'],
    note: 'Query Node가 오브젝트 스토리지에서 인덱스 파일과 스칼라 필드를 받아 RAM에 올립니다(load). 검색이 되려면 이 load가 끝나야 합니다.',
  },
  {
    title: 'delete',
    nodes: [],
    note: 'delete는 soft입니다. A의 문서 3개에 삭제 표시만 붙고 RAM과 오브젝트 스토리지의 크기는 그대로입니다. 삭제한 뒤에도 오브젝트 스토리지 용량은 바로 줄지 않습니다.',
  },
  {
    title: 'compaction',
    nodes: ['data'],
    note: 'compaction이 삭제 표시를 반영한 새 segment A′를 만듭니다. 옛 segment A는 Dropped 상태가 되지만 GC가 지우기 전까지 오브젝트 스토리지에 남습니다. 그래서 이 순간 저장 용량은 오히려 늘어 있습니다.',
  },
  {
    title: 'handoff',
    nodes: ['data', 'query'],
    note: 'A′에 인덱스가 빌드되고 Coordinator가 handoff로 옛 segment를 대체합니다. Query Node가 A′를 load하는 동안 옛 A도 아직 올라와 있을 수 있어, 이 전환 구간의 메모리를 모니터링해야 합니다.',
  },
  {
    title: 'GC',
    nodes: [],
    note: 'GC가 dropTolerance(기본 10,800초) 뒤에 옛 segment를 지웁니다. 이제서야 오브젝트 스토리지 용량이 줄고, Query Node의 RAM은 A′ 몫만 남습니다.',
  },
];
const MAXSTEP = STEPS.length - 1;

// 단계별 상태. 오브젝트 스토리지 행: {id, label, n, kind, dead?}
function stateOf(step) {
  const growing = step === 0 ? 8 : 2;
  const rows = [];
  if (step >= 1 && step <= 6) rows.push({id: 'A', label: 'A 데이터', n: 12, del: step >= 4 ? 3 : 0, dropped: step >= 5});
  if (step >= 2 && step <= 6) rows.push({id: 'Ai', label: 'A 인덱스', n: 9, dropped: step >= 5});
  if (step >= 5) rows.push({id: 'B', label: 'A′ 데이터', n: 9});
  if (step >= 6) rows.push({id: 'Bi', label: 'A′ 인덱스', n: 7});
  // 메모리에 load된 것: A는 step 3~6, A′는 step 6~7
  const loadedA = step >= 3 && step <= 6 ? 13 : 0;
  const loadedB = step >= 6 ? 10 : 0;
  return {growing, rows, loadedA, loadedB};
}

const TIP_NODE = {
  stream: 'Streaming Node는 쓰기를 받아 growing segment로 메모리에 들고 있다가, segment가 차면 seal하고 오브젝트 스토리지에 저장(flush)합니다.',
  data: 'Data Node는 인덱스 빌드와 compaction 같은 오프라인 작업을 맡습니다. 검색 노드와 자원을 나눠 쓰지 않습니다.',
  query: 'Query Node는 저장된 sealed segment의 인덱스와 스칼라 필드를 메모리에 올려(load) 검색에 응답합니다. load가 끝나야 검색이 됩니다.',
};
const TIP_COORD = 'Coordinator는 클러스터 구성과 작업 배정을 맡습니다. handoff 때 옛 segment를 새 segment로 바꾸라고 지시합니다.';
const TIP_OBJ = 'MinIO, S3 같은 값싼 저장소입니다. 데이터와 인덱스 파일의 원본이 여기에 있습니다. 막대 하나가 파일 묶음 하나이고 길이는 설명용 단위입니다.';
const TIP_ROW = {
  A: 'A 데이터: sealed segment A의 데이터 파일입니다. 벡터 필드 8 + 스칼라 필드 4 = 12단위(설명용)입니다.',
  Ai: 'A 인덱스: A의 인덱스 파일입니다. HNSW라면 벡터 8 + 그래프 1 = 9단위입니다. 인덱스는 sealed segment마다 따로 빌드합니다.',
  B: 'A′ 데이터: compaction이 삭제 표시된 문서 3개를 뺀 새 segment입니다. 12 - 3 = 9단위입니다.',
  Bi: 'A′ 인덱스: 새 segment A′의 인덱스 파일(7단위)입니다. 새 segment마다 인덱스를 다시 빌드합니다.',
};
const TIP_DEL = '삭제 표시만 붙은 문서 3개입니다. delete는 soft라서 크기는 그대로고 compaction이 정리합니다.';
const TIP_DROPPED = 'Dropped는 compaction으로 새 segment가 생겨 더는 쓰지 않는 옛 segment입니다. GC가 dropTolerance(기본 3시간)가 지난 뒤 지울 때까지 오브젝트 스토리지에 남습니다.';
const TIP_RAM = 'RAM은 노드가 쓰는 메모리입니다. growing segment와 load된 인덱스가 여기에 올라옵니다. 막대 숫자는 설명용 단위입니다.';
const TIP_GROWING = 'growing segment는 아직 오브젝트 스토리지에 저장되지 않은 새 데이터입니다. Streaming Node가 메모리에 들고 있습니다.';
const TIP_LOAD = 'load는 Query Node가 오브젝트 스토리지에서 인덱스와 스칼라 필드를 받아 RAM에 올리는 일입니다. 전체 load에서는 올릴 것이 모두 올라옵니다.';
const TIP_LOAD_BAR = {
  A: 'segment A를 load한 몫입니다. 인덱스 9 + 스칼라 필드 4 = 13단위입니다.',
  'A′': 'segment A′를 load한 몫입니다. 인덱스 7 + 스칼라 필드 3 = 10단위입니다.',
};
const TIP_MMAP = 'mmap은 파일을 메모리처럼 읽는 OS 기능입니다. 실선 부분만 RAM에 상주하고, 빗금 부분은 읽을 때 디스크에서 가져옵니다. 이때 필요한 조각이 RAM에 없어 디스크에서 읽는 일을 page fault라고 하고 지연이 늘어납니다.';
const TIP_PF = 'page fault는 필요한 조각이 RAM에 없어서 디스크에서 읽는 일입니다. 읽을 때마다 지연이 늘어납니다.';

function Node({x, y, w, h, title, sub, color, on, tip}) {
  return (
    <g {...tip}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={8}
        fill={`color-mix(in srgb, ${color} ${on ? 26 : 8}%, transparent)`}
        stroke={color}
        strokeWidth={on ? 2.4 : 1}
        opacity={on ? 1 : 0.8}
        pointerEvents="all"
      />
      <text x={x + 10} y={y + 22} className={s.t} style={{fontWeight: 700}}>{title}</text>
      <TipMark x={x + 10} y={y + 22} text={title} bold anchor="start" />
      <text x={x + 10} y={y + 40} className={s.ts}>{sub}</text>
    </g>
  );
}

export default function MilvusLife() {
  const {tipProps, tipLayer} = useSvgTip();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mmap, setMmap] = useState(false);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setStep((v) => (v >= MAXSTEP ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const st = stateOf(step);
  const info = STEPS[step];
  const on = (n) => info.nodes.includes(n);

  const loaded = st.loadedA + st.loadedB;
  const resident = mmap ? Math.round(loaded * MMAP_RESIDENT) : loaded;
  const ram = st.growing + resident;
  const objTotal = st.rows.reduce((a, r) => a + r.n, 0);

  // 좌표
  const LX = 8;
  const LW = 168;
  const RX = 216;
  const RW = 316;
  const OBJ_Y = 8;
  const OBJ_H = 156;
  const RAM_Y = 186;
  const RAM_H = 156;
  const barX = RX + 92;

  // 화살표: 활성 노드 쪽을 강조
  const arrow = (x1, y1, x2, y2, active, color, dash) => (
    <g>
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={active ? color : 'var(--ifm-color-emphasis-400)'}
        strokeWidth={active ? 2.4 : 1.2}
        strokeDasharray={dash}
      />
      <polygon
        points={`${x2},${y2} ${x2 - 7 * Math.sign(x2 - x1)},${y2 - 4} ${x2 - 7 * Math.sign(x2 - x1)},${y2 + 4}`}
        fill={active ? color : 'var(--ifm-color-emphasis-400)'}
      />
    </g>
  );

  const loadedRowY = RAM_Y + 70;

  return (
    <Viz
      title="Milvus에서 메모리에 올라오는 것은 어느 시점의 어떤 데이터인가"
      caption="왼쪽이 데이터를 다루는 노드이고, 오른쪽이 오브젝트 스토리지와 RAM입니다. 노드 상자가 굵게 칠해지면 그 단계의 일을 하는 노드입니다. 막대의 숫자는 설명용 단위이고, mmap을 켰을 때 RAM에 올라와 있는 비율도 설명용입니다. 단계 4(load)까지 RAM에 무엇이 쌓이는지 본 뒤 mmap 버튼을 눌러 막대가 어떻게 달라지는지 비교해 보세요."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(MAXSTEP, step + 1)); }}>다음 걸음</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>이전 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <Btn on={mmap} onClick={() => setMmap(!mmap)}>mmap {mmap ? '켬' : '끔'}</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="Milvus에서 insert, seal, 인덱스 빌드, load, delete, compaction을 거치며 RAM과 오브젝트 스토리지에 있는 데이터가 변하는 모습">
        <defs>
          <pattern id="milvuslife-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="color-mix(in srgb, var(--ifm-color-emphasis-500) 25%, transparent)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--vbad)" strokeWidth="2" />
          </pattern>
          <pattern id="milvuslife-map" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--va)" strokeWidth="1.2" opacity="0.6" />
          </pattern>
        </defs>

        {/* 왼쪽: 노드 */}
        <text x={LX} y={20} className={s.ts}>데이터 흐름</text>
        <Node x={LX} y={28} w={LW} h={52} title="Streaming Node" sub="growing 유지, flush" color="var(--vb)" on={on('stream')} tip={tipProps(TIP_NODE.stream)} />
        <Node x={LX} y={102} w={LW} h={52} title="Data Node" sub="인덱스 빌드, compaction" color="var(--vc)" on={on('data')} tip={tipProps(TIP_NODE.data)} />
        <Node x={LX} y={196} w={LW} h={52} title="Query Node" sub="sealed segment load" color="var(--va)" on={on('query')} tip={tipProps(TIP_NODE.query)} />
        <g {...tipProps(TIP_COORD)}>
          <rect x={LX} y={270} width={LW} height={38} fill="transparent" />
          <text x={LX} y={284} className={s.ts}>Coordinator</text>
          <TipMark x={LX} y={284} text="Coordinator" size={11.5} anchor="start" />
          <text x={LX} y={302} className={s.ts}>작업 배정, handoff</text>
        </g>
        {/* Streaming Node → 오브젝트 스토리지 (flush) */}
        {arrow(LX + LW, 46, RX, 46, on('stream') && step === 1, 'var(--vb)')}
        {/* Data Node ↔ 오브젝트 스토리지 */}
        {arrow(LX + LW, 128, RX, 128, on('data'), 'var(--vc)')}
        {/* 오브젝트 스토리지 → Query Node → RAM */}
        {arrow(RX, 150, LX + LW, 212, on('query'), 'var(--va)', '4 3')}
        {arrow(LX + LW, 232, RX, loadedRowY + 12, on('query'), 'var(--va)')}

        {/* 오른쪽 위: 오브젝트 스토리지 */}
        <rect x={RX} y={OBJ_Y} width={RW} height={OBJ_H} rx={8} fill="color-mix(in srgb, var(--vok) 7%, transparent)" stroke="var(--vok)" strokeWidth={1.2} />
        <g {...tipProps(TIP_OBJ)}>
          <text x={RX + 10} y={OBJ_Y + 20} className={s.t} style={{fontWeight: 700}}>오브젝트 스토리지 (MinIO, S3)</text>
          <TipMark x={RX + 10} y={OBJ_Y + 20} text="오브젝트 스토리지 (MinIO, S3)" bold anchor="start" />
        </g>
        {st.rows.length === 0 ? <text x={RX + 10} y={OBJ_Y + 52} className={s.ts}>아직 저장된 것이 없음</text> : null}
        {st.rows.map((r, i) => {
          const y = OBJ_Y + 32 + i * 28;
          const w = r.n * U;
          const dimmed = r.dropped;
          return (
            <g key={r.id} opacity={dimmed ? 0.75 : 1}>
              <g {...tipProps(TIP_ROW[r.id])}>
                <text x={RX + 10} y={y + 14} className={s.ts}>{r.label}</text>
                <TipMark x={RX + 10} y={y + 14} text={r.label} size={11.5} anchor="start" />
              </g>
              <rect
                x={barX}
                y={y}
                width={w}
                height={20}
                rx={3}
                fill={r.id.endsWith('i') ? 'color-mix(in srgb, var(--vc) 28%, transparent)' : 'color-mix(in srgb, var(--vok) 28%, transparent)'}
                stroke={dimmed ? 'var(--ifm-color-emphasis-600)' : r.id.endsWith('i') ? 'var(--vc)' : 'var(--vok)'}
                strokeWidth={1.2}
                strokeDasharray={dimmed ? '4 3' : undefined}
              />
              {r.del ? (
                <rect x={barX + (r.n - r.del) * U} y={y} width={r.del * U} height={20} rx={2} fill="url(#milvuslife-hatch)" stroke="var(--vbad)" strokeWidth={1} {...tipProps(TIP_DEL)} />
              ) : null}
              <text x={barX + w + 6} y={y + 14} className={s.ts} {...(dimmed ? tipProps(TIP_DROPPED) : {})}>{dimmed ? 'Dropped' : r.del ? `${r.n} (삭제 ${r.del})` : r.n}</text>
              {dimmed ? <TipMark x={barX + w + 6} y={y + 14} text="Dropped" size={11.5} anchor="start" /> : null}
            </g>
          );
        })}

        {/* 오른쪽 아래: RAM */}
        <rect x={RX} y={RAM_Y} width={RW} height={RAM_H} rx={8} fill="color-mix(in srgb, var(--vb) 6%, transparent)" stroke="var(--vb)" strokeWidth={1.2} />
        <g {...tipProps(TIP_RAM)}>
          <text x={RX + 10} y={RAM_Y + 20} className={s.t} style={{fontWeight: 700}}>메모리 (RAM)</text>
          <TipMark x={RX + 10} y={RAM_Y + 20} text="메모리 (RAM)" bold anchor="start" />
        </g>
        {/* growing 행 */}
        <g {...tipProps(TIP_GROWING)}>
          <text x={RX + 10} y={RAM_Y + 52} className={s.ts}>growing</text>
          <TipMark x={RX + 10} y={RAM_Y + 52} text="growing" size={11.5} anchor="start" />
          <text x={RX + 10} y={RAM_Y + 66} className={s.ts} style={{fontSize: 10.5}}>(저장 전 새 데이터)</text>
        </g>
        <rect x={barX} y={RAM_Y + 34} width={st.growing * UR} height={20} rx={3} fill="color-mix(in srgb, var(--vb) 34%, transparent)" stroke="var(--vb)" strokeWidth={1.2} />
        <text x={barX + st.growing * UR + 6} y={RAM_Y + 48} className={s.ts}>{st.growing}</text>
        {/* load 행 */}
        <g {...tipProps(TIP_LOAD)}>
          <text x={RX + 10} y={loadedRowY + 14} className={s.ts}>load</text>
          <TipMark x={RX + 10} y={loadedRowY + 14} text="load" size={11.5} anchor="start" />
          <text x={RX + 10} y={loadedRowY + 28} className={s.ts} style={{fontSize: 10.5}}>(인덱스, 스칼라)</text>
        </g>
        {loaded === 0 ? (
          <text x={barX} y={loadedRowY + 14} className={s.ts}>아직 load 전</text>
        ) : (
          <g>
            {[
              {n: st.loadedA, label: 'A', y: loadedRowY, old: step >= 6},
              {n: st.loadedB, label: 'A′', y: loadedRowY + (st.loadedA ? 26 : 0), old: false},
            ]
              .filter((b) => b.n > 0)
              .map((b) => {
                const w = b.n * UR;
                const rw = mmap ? w * MMAP_RESIDENT : w;
                return (
                  <g key={b.label} opacity={b.old ? 0.75 : 1} {...tipProps(mmap ? TIP_MMAP : TIP_LOAD_BAR[b.label])}>
                    {mmap ? (
                      <rect x={barX} y={b.y} width={w} height={20} rx={3} fill="url(#milvuslife-map)" stroke="var(--va)" strokeWidth={1.2} strokeDasharray="4 3" />
                    ) : null}
                    <rect x={barX} y={b.y} width={rw} height={20} rx={3} fill="color-mix(in srgb, var(--va) 38%, transparent)" stroke="var(--va)" strokeWidth={1.2} />
                    <text x={barX + 5} y={b.y + 14} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>{b.label}</text>
                    <text x={barX + w + 6} y={b.y + 14} className={s.ts}>{mmap ? `${Math.round(b.n * MMAP_RESIDENT)} / ${b.n}` : b.n}</text>
                  </g>
                );
              })}
          </g>
        )}
        {mmap && loaded > 0 ? (
          <g>
            <g {...tipProps(TIP_MMAP)}>
              <text x={RX + 10} y={RAM_Y + RAM_H - 22} className={s.ts}>실선 = RAM 상주, 빗금 = 디스크 파일 매핑</text>
              <TipMark x={RX + 10} y={RAM_Y + RAM_H - 22} text="실선 = RAM 상주, 빗금 = 디스크 파일 매핑" size={11.5} anchor="start" />
            </g>
            <g {...tipProps(TIP_PF)}>
              <text x={RX + 10} y={RAM_Y + RAM_H - 6} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>빗금 부분을 읽으면 page fault, 느려짐</text>
            </g>
          </g>
        ) : (
          <text x={RX + 10} y={RAM_Y + RAM_H - 6} className={s.ts}>{mmap ? 'mmap 켬: load 단계부터 달라집니다' : '전체 load: 올릴 것은 모두 RAM에 올라옵니다'}</text>
        )}

        {/* 단계 표시줄 */}
        {STEPS.map((p, i) => (
          <g key={p.title} {...tipProps(`${i + 1}단계 ${p.title}: ${p.note.split('. ')[0].replace(/\.$/, '')}.`)}>
            <circle cx={LX + 10 + i * 20} cy={346} r={step === i ? 7 : 5} fill={step === i ? 'var(--va)' : i < step ? 'color-mix(in srgb, var(--va) 45%, transparent)' : 'var(--ifm-color-emphasis-300)'} />
            <circle cx={LX + 10 + i * 20} cy={346} r={10} fill="transparent" />
          </g>
        ))}
        <text x={LX} y={372} className={s.t}>{step + 1}. {info.title}</text>
      </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="단계" value={`${step + 1} / ${MAXSTEP + 1}`} />
        <Stat label="RAM 상주(단위)" value={`${ram}`} tone={mmap && loaded > 0 ? 'good' : undefined} />
        <Stat label="오브젝트 스토리지(단위)" value={`${objTotal}`} />
        <Stat label="검색 가능한 segment" value={loaded > 0 ? (step === 6 ? 'A, A′ 전환 중' : step === 7 ? 'A′' : 'A') : '없음'} />
      </Stats>
      <Note>
        <b>{info.title}.</b> {info.note}
        {mmap && step === 3 ? ' mmap을 켜면 load가 전부 RAM에 올리는 일이 아니라 디스크 파일을 매핑하는 일이 됩니다. RAM보다 큰 데이터도 올릴 수 있지만, RAM에 없는 부분을 읽으면 page fault로 느려집니다.' : ''}
        {mmap && step === 4 ? ' mmap은 load된 컬렉션에서는 켤 수 없어, 바꾸려면 release한 뒤 설정해야 합니다.' : ''}
      </Note>
    </Viz>
  );
}
