import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 같은 질의 한 번이 SSD를 몇 번 읽는지, HNSW를 SSD에 내려놓은 경우와 DiskANN을 비교한다.
// 14개 노드의 고정 그래프에서 욕심쟁이(greedy) 탐색 하나를 만들어 두 방식이 같은 길을 가게 하고, 읽기 횟수만 규칙대로 센다.
//   HNSW on SSD: 거리를 계산할 노드의 벡터를 SSD에서 읽는다. 노드당 읽기 1회(질의 안에서 한 번 읽은 노드는 다시 안 읽음).
//   DiskANN: 이웃의 거리는 RAM의 PQ 코드로 어림하고, 다음에 따라갈 노드(방문 노드)만 SSD에서 읽는다. 한 번 읽으면 원본 벡터와 이웃 목록이 같이 온다.
// 읽기 1회 300us는 본문(ann-algorithms.md)의 가정이고, 14개짜리 축소판이라 횟수는 설명용이다.
//
// hover 풀이: SvgTip. viewBox가 470 이상이라 Viz가 svg의 바로 바깥 상자에 가로 스크롤(overflow)을 걸므로,
// svg는 안쪽 div에 넣고 tipWrap은 그 바깥에 둔다(툴팁이 잘리지 않게).
//
// 좌표 설계 (viewBox 520 x 340)
//   RAM 상자 x 6~156, y 6~334: 제목 y 24, 설명 y 42~, PQ 칸 7열 x 2행(칸 16, 피치 19, x 14~, y 100~), 읽기 기록 제목 y 196, 칸 14, 피치 18, 7열(x 14~, y 206~)
//   SSD 상자 x 166~514, y 6~334: 제목 y 24, 부제 y 40, 그래프 영역 x 180~506, y 52~322
//   질문 별 (488, 62), 노드 반지름 11

const W = 520;
const H = 340;
const STEP_MS = 2200;
const READ_US = 300;

const P = [
  [198, 284], [200, 200], [262, 262], [258, 176], [206, 112], [330, 236], [322, 150],
  [300, 86], [388, 290], [396, 196], [390, 112], [460, 250], [466, 160], [452, 90],
];
const E = [
  [0, 1], [0, 2], [1, 2], [1, 3], [1, 4], [2, 5], [3, 4], [3, 5], [3, 6], [4, 7], [5, 6], [5, 8], [6, 7],
  [6, 9], [6, 10], [7, 10], [5, 9], [8, 9], [8, 11], [9, 10], [9, 11], [9, 12], [10, 13], [10, 12], [11, 12], [12, 13],
];
const Q = [488, 62];
const ADJ = P.map(() => []);
E.forEach(([a, b]) => {
  ADJ[a].push(b);
  ADJ[b].push(a);
});
const dq = (i) => Math.hypot(P[i][0] - Q[0], P[i][1] - Q[1]);

// 시작 노드 0에서 출발해, 이웃 중 질문에 가장 가까운 노드로 옮겨 가는 탐색. 홉마다 새로 만난 이웃을 기록한다.
const HOPS = (() => {
  const seen = new Set();
  const touched = new Set([0]);
  const hops = [];
  let cur = 0;
  for (;;) {
    seen.add(cur);
    const fresh = ADJ[cur].filter((n) => !touched.has(n));
    fresh.forEach((n) => touched.add(n));
    hops.push({cur, fresh});
    let best = null;
    ADJ[cur].forEach((n) => {
      if (!seen.has(n) && (best === null || dq(n) < dq(best))) best = n;
    });
    if (best === null || dq(best) >= dq(cur)) break;
    cur = best;
  }
  return hops;
})();
const LAST = HOPS.length; // 단계 0은 시작, 1..LAST는 홉
const TARGET = HOPS[HOPS.length - 1].cur;

// 단계 s까지의 상태를 홉 기록에서 파생한다.
function stateAt(mode, step) {
  const done = HOPS.slice(0, step);
  const expanded = done.map((h) => h.cur);
  const freshNow = step > 0 ? HOPS[step - 1].fresh : [];
  const curNode = step > 0 ? HOPS[step - 1].cur : null;
  const evald = new Set();
  done.forEach((h) => h.fresh.forEach((n) => evald.add(n)));
  let readNodes;
  let nowRead;
  if (mode === 'hnsw') {
    readNodes = new Set(step > 0 ? [0].concat(Array.from(evald)) : []);
    nowRead = new Set(step === 1 ? [0].concat(freshNow) : freshNow);
  } else {
    readNodes = new Set(expanded);
    nowRead = new Set(curNode == null ? [] : [curNode]);
  }
  return {expanded, curNode, evald, readNodes, nowRead, reads: readNodes.size};
}

const totalReads = (mode) => stateAt(mode, LAST).reads;

const NOTE = {
  hnsw: (step, st) => {
    if (step === 0) return '질문이 도착했습니다. HNSW를 SSD에 내려놓았다고 가정하면 RAM에는 후보 목록만 있고, 노드를 하나 볼 때마다 SSD에서 읽어야 합니다. 시작 노드에서 출발합니다.';
    const h = HOPS[step - 1];
    const first = step === 1 ? '시작 노드를 읽고, ' : '';
    const n = h.fresh.length;
    const tail = step === LAST
      ? '더 가까운 이웃이 없어 탐색이 끝납니다.'
      : '이 중 질문에 가장 가까운 노드로 옮겨 갑니다.';
    if (!n) return `이번 노드의 이웃은 모두 이미 읽은 노드라 읽기는 늘지 않습니다(누적 ${st.reads}번). ${tail}`;
    return `${first}새로 만난 이웃 ${n}개의 벡터를 하나씩 SSD에서 읽어 거리를 계산했습니다. 이번 단계에서 읽기 ${st.nowRead.size}번, 누적 ${st.reads}번입니다. ${tail}`;
  },
  diskann: (step, st) => {
    if (step === 0) return '질문이 도착했습니다. DiskANN은 거리 계산에 RAM의 PQ 코드를 쓰므로 이웃을 훑는 동안은 SSD를 읽지 않습니다. 시작 노드에서 출발합니다.';
    const h = HOPS[step - 1];
    const n = h.fresh.length;
    const tail = step === LAST
      ? '더 가까운 이웃이 없어 탐색이 끝나고, 읽어 둔 원본 벡터로 순위를 다시 매깁니다. 추가 읽기는 없습니다.'
      : 'PQ 거리가 가장 가까운 이웃으로 옮겨 가서, 그 노드만 SSD에서 읽습니다.';
    const pq = n ? `새로 만난 이웃 ${n}개의 거리는 RAM의 PQ 코드로 어림해서 SSD를 읽지 않았습니다.` : '새로 만난 이웃은 없습니다.';
    return `이번 노드의 원본 벡터와 이웃 목록을 SSD에서 한 번에 읽었습니다(읽기 1번, 누적 ${st.reads}번). ${pq} ${tail}`;
  },
};

const TIP_RAM = 'RAM은 서버 메모리입니다. 질의 중에 빠르게 읽을 수 있어서 거리를 어림하는 데 쓰입니다.';
const TIP_RAM_HNSW = 'HNSW를 SSD에 내려놓으면 RAM에는 지금 질의의 후보 목록만 남습니다. 노드의 벡터와 이웃 목록은 모두 SSD에 있어서 노드를 볼 때마다 읽어야 합니다.';
const TIP_PQ_TITLE = 'PQ 코드는 벡터를 짧게 압축한 코드입니다. 1억 개 전체가 RAM에 있고 크기는 원본 409.6GB × 0.125 = 51.2GB, 벡터당 512B입니다. 압축본이라 거리는 근사값입니다.';
const TIP_LOG = 'SSD에서 읽을 때마다 빨간 칸이 하나 늘어납니다. 칸 하나가 랜덤 읽기 한 번이고 본문 가정으로 약 300μs입니다.';
const TIP_SSD = 'SSD에는 그래프와 원본 벡터가 있습니다. 랜덤 읽기 하나에 수백 μs가 걸려 RAM보다 천 배 이상 느립니다.';
const TIP_START = '탐색이 출발하는 시작 노드입니다.';
const TIP_QUERY = '질문 벡터입니다. 탐색은 이 별에 가까운 노드 쪽으로 옮겨 갑니다.';
const TIP_PATH = '탐색이 지나온 길입니다. 두 방식이 같은 길을 가고, 다른 것은 SSD를 읽는 횟수뿐입니다.';
const TIP_CUR = '지금 보고 있는 노드입니다. 이웃 중 질문에 가장 가까운 노드로 다음에 옮겨 갑니다.';
const TIP_TARGET = '탐색이 끝난 곳입니다. 더 가까운 이웃이 없는 노드이고, 이 근처가 질문의 가까운 이웃 후보입니다.';
const nodeTip = (i, isRead, isPq) => {
  if (isRead) return `노드 ${i + 1}: SSD에서 읽었습니다. 읽을 때 원본 벡터와 이웃 목록이 같이 옵니다. 읽기 한 번에 300μs로 셉니다.`;
  if (isPq) return `노드 ${i + 1}: RAM의 PQ 코드로 거리를 어림했습니다. SSD를 읽지 않았습니다.`;
  return `노드 ${i + 1}: 아직 보지 않은 노드입니다.`;
};

export default function DiskAnnPath() {
  const {tipProps, tipLayer} = useSvgTip();
  const [mode, setMode] = useState('hnsw');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setStill(reduce);
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    if (step >= LAST) {
      setPlaying(false);
      return undefined;
    }
    const id = setTimeout(() => setStep((v) => Math.min(LAST, v + 1)), STEP_MS);
    return () => clearTimeout(id);
  }, [playing, step]);

  const choose = (m) => {
    setMode(m);
    if (still) {
      setStep(LAST);
      setPlaying(false);
    } else {
      setStep(0);
      setPlaying(true);
    }
  };

  const hn = mode === 'hnsw';
  const st = stateAt(mode, step);
  const pqCount = hn ? 0 : st.evald.size;
  const ms = (st.reads * READ_US) / 1000;
  const other = totalReads(hn ? 'diskann' : 'hnsw');
  const pathEdges = st.expanded.slice(1).map((n, i) => [st.expanded[i], n]);

  const nodeStyle = (i) => {
    const isRead = st.readNodes.has(i);
    const isNow = st.nowRead.has(i);
    if (isRead) {
      return {
        fill: 'var(--vbad)',
        fillOpacity: isNow ? 0.95 : 0.4,
        stroke: 'var(--vbad)',
        strokeWidth: isNow ? 3 : 1.5,
      };
    }
    if (!hn && st.evald.has(i)) {
      return {fill: 'color-mix(in srgb, var(--va) 25%, transparent)', stroke: 'var(--va)', strokeWidth: 2.5};
    }
    return {fill: 'var(--ifm-color-emphasis-200)', stroke: 'var(--ifm-color-emphasis-500)', strokeWidth: 1.2};
  };

  return (
    <Viz
      title="한 번의 질의가 SSD를 몇 번 읽는가"
      caption="같은 질문, 같은 14개짜리 축소 그래프, 같은 탐색 경로(주황 선, 점선 원이 지금 보는 노드)에서 두 방식이 SSD를 몇 번 읽는지 셉니다. 빨간 노드는 SSD에서 읽은 노드이고, 파란 고리는 RAM의 PQ 코드로만 거리를 어림해 SSD를 읽지 않은 노드입니다. 읽기 한 번에 300μs로 계산한 지연은 본문의 가정이며, 노드 수와 읽기 횟수는 설명용 값입니다. 두 방식을 끝까지 재생해 읽기 횟수를 비교해 보세요."
    >
      <Controls>
        <span className={s.ts}>방식</span>
        <Btn on={hn} onClick={() => choose('hnsw')}>HNSW를 SSD에 내려놓음</Btn>
        <Btn on={!hn} onClick={() => choose('diskann')}>DiskANN</Btn>
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(LAST, step + 1)); }}>다음 걸음</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>이전 걸음</Btn>
        <Btn onClick={() => { setStep(0); setPlaying(!still); }}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="RAM 상자와 SSD 상자, 그 안의 그래프 위를 탐색하며 SSD를 읽는 횟수를 세는 그림">
        <rect x={6} y={6} width={150} height={328} rx={8} fill="color-mix(in srgb, var(--va) 7%, transparent)" stroke="var(--ifm-color-emphasis-300)" />
        <rect x={166} y={6} width={348} height={328} rx={8} fill="color-mix(in srgb, var(--ifm-color-emphasis-200) 35%, transparent)" stroke="var(--ifm-color-emphasis-300)" />

        <g {...tipProps(TIP_RAM)}>
          <text x={16} y={26} className={s.t} style={{fontWeight: 700}}>RAM</text>
          <TipMark x={16} y={26} text="RAM" bold anchor="start" />
        </g>
        {hn ? (
          <g {...tipProps(TIP_RAM_HNSW)}>
            <rect x={12} y={34} width={138} height={74} fill="transparent" />
            <text x={16} y={46} className={s.ts} style={{fontSize: 12}}>질의 상태만 있음</text>
            <text x={16} y={62} className={s.ts} style={{fontSize: 12}}>(후보 목록)</text>
            <text x={16} y={86} className={s.ts} style={{fontSize: 12}}>그래프와 원본은</text>
            <text x={16} y={102} className={s.ts} style={{fontSize: 12}}>모두 SSD에 있음</text>
          </g>
        ) : (
          <g>
            <g {...tipProps(TIP_PQ_TITLE)}>
              <rect x={12} y={34} width={138} height={34} fill="transparent" />
              <text x={16} y={46} className={s.t} style={{fontSize: 12.5, fontWeight: 700}}>PQ 코드 51.2GB</text>
              <TipMark x={16} y={46} text="PQ 코드 51.2GB" size={12.5} bold anchor="start" />
              <text x={16} y={62} className={s.ts} style={{fontSize: 12}}>벡터당 512B</text>
            </g>
            {P.map((_, i) => {
              const lit = st.evald.has(i) || st.expanded.includes(i);
              return (
                <rect
                  key={i}
                  {...tipProps(lit ? `노드 ${i + 1}의 PQ 코드입니다. 파란 칸은 이번 질의에서 거리를 어림해 본 노드입니다.` : `노드 ${i + 1}의 PQ 코드입니다. 아직 거리를 어림하지 않았습니다. 칸 하나가 노드 하나의 코드입니다.`)}
                  x={14 + (i % 7) * 19}
                  y={76 + Math.floor(i / 7) * 19}
                  width={16}
                  height={16}
                  rx={3}
                  fill={lit ? 'var(--va)' : 'none'}
                  fillOpacity={lit ? 0.6 : 1}
                  stroke={lit ? 'var(--va)' : 'var(--ifm-color-emphasis-400)'}
                  pointerEvents="all"
                />
              );
            })}
            <text x={16} y={128} className={s.ts} style={{fontSize: 11.5}}>칸 1개 = 노드 1개의 코드</text>
            <text x={16} y={144} className={s.ts} style={{fontSize: 11.5}}>파란 칸으로 거리 어림</text>
          </g>
        )}
        <g {...tipProps(TIP_LOG)}>
          <rect x={12} y={182} width={138} height={148} fill="transparent" />
          <text x={16} y={196} className={s.t} style={{fontSize: 12.5, fontWeight: 700, fill: 'var(--vbad)'}}>SSD 읽기 기록</text>
          <TipMark x={16} y={196} text="SSD 읽기 기록" size={12.5} bold anchor="start" />
          {Array.from({length: st.reads}, (_, i) => (
            <rect key={i} x={14 + (i % 7) * 19} y={207 + Math.floor(i / 7) * 19} width={16} height={16} rx={3} fill="var(--vbad)" fillOpacity={0.85} />
          ))}
          {st.reads === 0 ? <text x={16} y={222} className={s.ts} style={{fontSize: 12}}>아직 없음</text> : null}
        </g>

        <g {...tipProps(TIP_SSD)}>
          <rect x={172} y={10} width={200} height={36} fill="transparent" />
          <text x={176} y={26} className={s.t} style={{fontWeight: 700}}>SSD</text>
          <TipMark x={176} y={26} text="SSD" bold anchor="start" />
          <text x={176} y={42} className={s.ts} style={{fontSize: 12}}>
            {hn ? '그래프 + 원본 약 422GB · 노드당 4,224B' : '그래프 + 원본 약 432GB · 노드당 4,324B'}
          </text>
        </g>

        {E.map(([a, b], i) => (
          <line key={i} x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} stroke="var(--ifm-color-emphasis-400)" strokeWidth={1.2} />
        ))}
        {pathEdges.map(([a, b], i) => (
          <g key={`p${i}`} {...tipProps(TIP_PATH)}>
            <line x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} stroke="var(--vb)" strokeWidth={3.5} strokeLinecap="round" />
            <line x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
        ))}
        {P.map((p, i) => {
          const ns = nodeStyle(i);
          return <circle key={i} cx={p[0]} cy={p[1]} r={11} {...ns} {...tipProps(nodeTip(i, st.readNodes.has(i), !hn && st.evald.has(i)))} />;
        })}
        {st.curNode != null ? (
          <circle cx={P[st.curNode][0]} cy={P[st.curNode][1]} r={15} fill="none" stroke="var(--vb)" strokeWidth={2.5} strokeDasharray="4 3" {...tipProps(TIP_CUR)} pointerEvents="stroke" />
        ) : null}
        {step === LAST ? (
          <circle cx={P[TARGET][0]} cy={P[TARGET][1]} r={19} fill="none" stroke="var(--vok)" strokeWidth={2.5} {...tipProps(TIP_TARGET)} pointerEvents="stroke" />
        ) : null}
        <g {...tipProps(TIP_START)}>
          <text x={P[0][0]} y={P[0][1] + 28} textAnchor="middle" className={s.ts} style={{fontSize: 12}}>시작</text>
          <TipMark x={P[0][0]} y={P[0][1] + 28} text="시작" size={12} />
        </g>
        <g {...tipProps(TIP_QUERY)}>
          <polygon points={starPoints(Q[0], Q[1], 11, 4.6)} fill="var(--vb)" stroke="#fff" strokeWidth={1.2} />
          <text x={Q[0]} y={Q[1] - 17} textAnchor="middle" className={s.ts} style={{fontSize: 12}}>질문</text>
          <TipMark x={Q[0]} y={Q[1] - 17} text="질문" size={12} />
        </g>
      </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="SSD 읽기 횟수" value={`${st.reads}번`} tone={st.reads ? 'bad' : undefined} />
        <Stat label={`읽기 지연 합계 (${READ_US}μs × 횟수)`} value={`${ms.toFixed(1)}ms`} />
        <Stat label="RAM 거리 어림 (PQ)" value={hn ? '없음' : `${pqCount}번`} />
        <Stat label={hn ? '같은 질의, DiskANN 읽기' : '같은 질의, HNSW on SSD 읽기'} value={step === LAST ? `${other}번` : '—'} />
      </Stats>
      <Note>{NOTE[mode](step, st)}</Note>
    </Viz>
  );
}

function starPoints(cx, cy, ro, ri) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? ro : ri;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
