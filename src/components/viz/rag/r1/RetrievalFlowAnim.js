import React, {useEffect, useRef, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';

// 검색의 한 바퀴를 자동으로 재생한다.
// 청크 임베딩(미리 만들어 둠) -> 질문 임베딩 -> 청크마다 코사인 -> 점수순 정렬 -> 위에서 k개 -> context에 붙임.
// 벡터와 점수는 본문 '계산' 절과 같다: 질문 (1,0), A (1,0)=1, B (0,1)=0, C (1,1)=0.707.
// k와 '정답 청크'는 버튼으로 바꾼다. 정답 청크의 순위가 곧 정답이 들어오는 최소 k다.
//
// 좌표 설계 (viewBox 480 x 344)
//   단계 막대: y 6~34, 알약 5개(폭 90, 간격 6, x = 3 + 96k)
//   왼쪽 패널 x 6~206, y 46~268: 원점 (34, 244), 1 단위 = 100px. A(134,244) B(34,144) C(134,144)
//     질문 라벨은 x축 아래(y 260), 각도 글자는 원점 오른쪽 위, 청크 라벨은 점의 오른쪽.
//   오른쪽 패널 x 214~474, y 46~268: 행 3개(높이 40, 피치 46, 윗변 70/116/162), 행 아래 y 210 구분선 뒤 계산 3줄(y 226/242/258)
//   context 상자 x 6~474, y 276~336: 제목 y 292, 알약 y 300~326 (폭 합계 최대 약 410)
// 좁은 화면(그림 폭 500px 미만)에서는 viewBox 300 x 606의 세로 배치로 바꿔 글자가 줄어들지 않게 한다.
//   단계 막대 알약 폭 57, 평면 패널 y 46~268(폭 288, 원점 x 70), 목록 패널 y 276~498(폭 288),
//   context 상자 y 506~598(알약이 넘치면 다음 줄로 내린다)

const STEP_MS = 3200;

const Q = [1, 0];
const CHUNKS = [
  {id: 'A', name: '연차', vec: [1, 0], w: 62},
  {id: 'B', name: '병가', vec: [0, 1], w: 62},
  {id: 'C', name: '연차와 병가', vec: [1, 1], w: 104},
];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const len = (a) => Math.sqrt(dot(a, a));
const cosine = (a, b) => dot(a, b) / (len(a) * len(b));
const num = (x) => String(+x.toFixed(3));
const vtxt = (v) => `(${v[0]}, ${v[1]})`;

// 점수와 순위는 코드로 계산한다. 같은 점수는 없다(1, 0, 0.707).
const SCORED = CHUNKS.map((c) => ({...c, cos: cosine(Q, c.vec), dotQ: dot(Q, c.vec), norm: len(c.vec)}));
const RANKED = [...SCORED].sort((a, b) => b.cos - a.cos);
const RANK_OF = {};
RANKED.forEach((c, r) => { RANK_OF[c.id] = r + 1; });
// 각 청크의 점수를 보여 주는 단계 번호
const SCORE_PHASE = {A: 2, B: 3, C: 4};
const RANK_PHASE = 5;
const PICK_PHASE = 6;
const CTX_PHASE = 7;
const LAST = 7;

const STAGES = ['1 임베딩', '2 점수', '3 순위', '4 top-k', '5 context'];
const STAGE_OF = [0, 0, 1, 1, 1, 2, 3, 4];

// 평면 좌표
const OY = 244;
const U = 100;

function calcLines(c) {
  const normTxt = c.norm === 1 ? '1' : `√2=${num(c.norm)}`;
  const denom = c.norm === 1 ? '(1×1)' : `(1×${num(c.norm)})`;
  return [
    `내적 q·${c.id} = 1×${c.vec[0]} + 0×${c.vec[1]} = ${c.dotQ}`,
    `길이 |q|=1, |${c.id}|=${normTxt}`,
    `코사인 = ${c.dotQ} ÷ ${denom} = ${num(c.cos)}`,
  ];
}

export default function RetrievalFlowAnim() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const [k, setK] = useState(1);
  const [ans, setAns] = useState('A');
  const [narrow, setNarrow] = useState(false);
  const wrap = useRef(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const fit = () => setNarrow(el.clientWidth < 500);
    fit();
    let ro = null;
    try {
      ro = new ResizeObserver(fit);
      ro.observe(el);
    } catch (e) {
      ro = null;
    }
    return () => {
      if (ro) ro.disconnect();
    };
  }, []);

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
    const id = setInterval(() => setI((n) => (n >= LAST ? 0 : n + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const ph = Math.min(i, LAST);
  const minK = RANK_OF[ans];
  const hit = minK <= k;
  const topIds = RANKED.slice(0, k).map((c) => c.id);
  const ansName = (CHUNKS.find((c) => c.id === ans) || CHUNKS[0]).name;
  const topTxt = topIds.join(', ');

  const chooseK = (n) => { setK(n); setI(PICK_PHASE); setPlaying(false); };
  const chooseAns = (id) => { setAns(id); setI(PICK_PHASE); setPlaying(false); };

  const scoreOf = (id) => SCORED.find((c) => c.id === id) || SCORED[0];
  const caps = [
    `청크 세 개의 임베딩이 이미 만들어져 있습니다: A ${vtxt(CHUNKS[0].vec)}, B ${vtxt(CHUNKS[1].vec)}, C ${vtxt(CHUNKS[2].vec)}. 문서가 바뀔 때만 다시 만드는 값이라 질문이 들어오기 전에 준비해 둡니다. 보라색 "정답" 표시는 질문의 답이 들어 있는 청크이고, 지금은 ${ans}(${ansName})입니다.`,
    `질문이 들어오면 같은 임베딩 모델로 벡터 하나를 새로 만듭니다. 질문 q = ${vtxt(Q)}. 질문마다 새로 만드는 것은 이 벡터 하나뿐입니다.`,
    `A와 비교합니다. 내적 ${scoreOf('A').dotQ}, 두 길이는 모두 1이라 코사인은 ${num(scoreOf('A').cos)}입니다. 두 화살표가 같은 방향이라 각도는 0도입니다.`,
    `B와 비교합니다. 내적 ${scoreOf('B').dotQ}, 코사인은 ${num(scoreOf('B').cos)}입니다. 두 화살표가 직각(90도)이라 방향이 겹치는 부분이 없습니다.`,
    `C와 비교합니다. 내적 ${scoreOf('C').dotQ}, C의 길이는 √2 = ${num(scoreOf('C').norm)}라서 코사인은 ${scoreOf('C').dotQ} ÷ ${num(scoreOf('C').norm)} = ${num(scoreOf('C').cos)}입니다. 질문과 C는 45도를 이룹니다.`,
    `점수가 큰 순서로 줄을 세웁니다: ${RANKED.map((c) => `${c.id} ${num(c.cos)}`).join(' > ')}. 정답 ${ans}(${ansName})는 ${minK}위이므로, 정답이 들어오는 최소 k는 ${minK}입니다.`,
    hit
      ? `k = ${k}이면 위에서 ${k}개(${topTxt})를 남깁니다. 정답 ${ans}의 순위 ${minK}위가 k = ${k} 안이라 정답이 들어왔습니다.`
      : `k = ${k}이면 위에서 ${k}개(${topTxt})만 남깁니다. 정답 ${ans}의 순위는 ${minK}위로 k = ${k} 밖이라 정답을 놓쳤습니다. k를 ${minK} 이상으로 올려야 합니다.`,
    `남긴 청크(${topTxt})를 질문 q와 함께 prompt의 context 자리에 붙입니다. 모델은 이 안에 있는 것만 보고 답하므로, ${hit ? `정답 ${ans}가 들어 있어 근거를 읽을 수 있습니다.` : `정답 ${ans}가 없어 근거 없이 답하게 됩니다.`}`,
  ];

  // 오른쪽 패널 아래 칸의 문장
  let zone = [];
  let zoneTone = null;
  if (ph === 0) zone = ['청크 임베딩은 미리 만들어 둔 값입니다', '질문이 오기 전에 이미 준비되어 있습니다'];
  else if (ph === 1) zone = ['질문 임베딩은 질문마다 새로 만듭니다', `q = ${vtxt(Q)}`];
  else if (ph <= 4) zone = calcLines(scoreOf(['A', 'B', 'C'][ph - 2]));
  else if (ph === RANK_PHASE) zone = ['코사인이 큰 순서로 줄을 세웠습니다', `정답 ${ans}는 ${minK}위 → 최소 k = ${minK}`];
  else {
    zone = [
      `k = ${k}: 위에서 ${k}개(${topTxt})를 남깁니다`,
      hit ? `정답 ${ans}가 들어왔습니다` : `정답 ${ans}를 놓쳤습니다 (${minK}위)`,
    ];
    zoneTone = hit ? 'var(--vok)' : 'var(--vbad)';
  }

  const tr = still ? 'none' : 'opacity 500ms ease';
  const trMove = still ? 'none' : 'transform 700ms ease, opacity 500ms ease';
  const trBox = still ? 'none' : 'fill 400ms ease, stroke 400ms ease, stroke-width 400ms ease';

  // 화면 폭에 따른 배치
  const W = narrow ? 300 : 480;
  const OX = narrow ? 70 : 34;
  const px = (v) => [OX + v[0] * U, OY - v[1] * U];
  const stageW = narrow ? 57 : 90;
  const stageStep = narrow ? 59.5 : 96;
  const PX = 6; // 평면 패널
  const PW = narrow ? 288 : 200;
  const LX = narrow ? 6 : 214; // 목록 패널
  const LY = narrow ? 276 : 46;
  const LW = narrow ? 288 : 260;
  const RW = LW - 8; // 행 폭
  const CY0 = narrow ? 506 : 276; // context 상자
  const CBW = narrow ? 288 : 468;
  const CBH = narrow ? 92 : 60;
  const H = CY0 + CBH + 8;

  const curChunk = ph >= 2 && ph <= 4 ? ['A', 'B', 'C'][ph - 2] : null;
  const picking = ph >= PICK_PHASE;

  // context 알약 위치: 고른 청크를 순위 순서로, 그 뒤에 질문
  const pillW = (c) => c.w + (c.id === ans ? 44 : 0);
  let cx = 18;
  let crow = 0;
  const place = (w) => {
    if (cx + w > PX + CBW - 10 && cx > 18) {
      cx = 18;
      crow += 1;
    }
    const pos = {x: cx, row: crow};
    cx += w + 8;
    return pos;
  };
  const pillPos = {};
  RANKED.forEach((c) => {
    const inTop = topIds.includes(c.id);
    pillPos[c.id] = inTop ? {...place(pillW(c)), show: true} : {x: cx, row: crow, show: false};
  });
  const qPos = place(64);

  const colorOf = (id) => {
    if (picking) return topIds.includes(id) ? 'var(--vok)' : 'var(--ifm-color-emphasis-400)';
    return 'var(--vb)';
  };

  const arcFor = (id) => {
    // 질문(0도)과 청크 사이 호. 반지름 34
    const r = 34;
    if (id === 'A') return {d: null, tx: OX + 36, ty: OY - 8, label: '0°'};
    if (id === 'B') return {d: `M ${OX + r} ${OY} A ${r} ${r} 0 0 0 ${OX} ${OY - r}`, tx: OX + 34, ty: OY - 32, label: '90°'};
    return {d: `M ${OX + r} ${OY} A ${r} ${r} 0 0 0 ${OX + r * Math.SQRT1_2} ${OY - r * Math.SQRT1_2}`, tx: OX + 48, ty: OY - 19, label: '45°'};
  };
  const arc = curChunk ? arcFor(curChunk) : null;

  const rowTop = (slot) => LY + 24 + slot * 46;

  return (
    <Viz
      title="검색 한 바퀴: 질문 임베딩에서 context까지"
      caption="같은 과정을 자동으로 되풀이해 보여 줍니다. 벡터와 점수는 본문 계산 절의 값과 같습니다(질문 (1, 0), A 1, B 0, C 0.707). 2차원은 설명용이고 실제 임베딩은 수백~수천 차원입니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setI(0); }}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, ph - 1)); }}>이전</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(LAST, ph + 1)); }}>다음</Btn>
        <span className={s.ts}>{ph + 1} / {LAST + 1}</span>
      </Controls>
      <Controls>
        <span className={s.ctl}>k</span>
        {[1, 2, 3].map((n) => (
          <Btn key={`k-${n}`} on={k === n} onClick={() => chooseK(n)}>{`k = ${n}`}</Btn>
        ))}
        <span className={s.ctl}>정답 청크</span>
        {CHUNKS.filter((c) => c.id !== 'B').map((c) => (
          <Btn key={`ans-${c.id}`} on={ans === c.id} onClick={() => chooseAns(c.id)}>{`${c.id} ${c.name}`}</Btn>
        ))}
      </Controls>
      <div ref={wrap}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        style={{maxWidth: narrow ? 420 : 560, margin: '0 auto', display: 'block'}}
        role="img"
        aria-label="질문이 벡터가 되고, 청크 벡터 세 개와 코사인 점수를 비교하고, 점수가 큰 순서로 위에서 k개를 골라 prompt의 context에 붙이는 검색 과정"
      >
        {/* 단계 막대 */}
        {STAGES.map((name, n) => {
          const on = STAGE_OF[ph] === n;
          return (
            <g key={`stage-${n}`} transform={`translate(${3 + stageStep * n}, 6)`}>
              <rect
                width={stageW}
                height={28}
                rx={14}
                style={{
                  fill: on ? 'color-mix(in srgb, var(--va) 20%, var(--ifm-background-surface-color))' : 'var(--ifm-background-surface-color)',
                  stroke: on ? 'var(--va)' : 'var(--ifm-color-emphasis-300)',
                  strokeWidth: on ? 2.5 : 1,
                  transition: trBox,
                }}
              />
              <text x={stageW / 2} y={19} textAnchor="middle" className={on && !narrow ? s.t : s.ts} style={{fontWeight: on ? 700 : 400}}>{name}</text>
            </g>
          );
        })}

        {/* 왼쪽: 벡터 공간 */}
        <rect x={PX} y={46} width={PW} height={222} rx={8} style={{fill: 'var(--ifm-background-surface-color)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
        <text x={14} y={62} className={s.ts}>2차원 벡터 공간</text>
        <line x1={OX} y1={OY} x2={OX + 156} y2={OY} style={{stroke: 'var(--ifm-color-emphasis-400)', strokeWidth: 1}} />
        <line x1={OX} y1={OY} x2={OX} y2={OY - 148} style={{stroke: 'var(--ifm-color-emphasis-400)', strokeWidth: 1}} />

        {SCORED.map((c) => {
          const [x, y] = px(c.vec);
          const cur = curChunk === c.id;
          return (
            <line
              key={`ray-${c.id}`}
              x1={OX}
              y1={OY}
              x2={x}
              y2={y}
              style={{stroke: colorOf(c.id), strokeWidth: cur ? 3 : 1.2, strokeDasharray: cur ? 'none' : '4 3', opacity: cur ? 1 : 0.55, transition: tr}}
            />
          );
        })}

        {arc ? (
          <g>
            {arc.d ? <path d={arc.d} style={{fill: 'none', stroke: 'var(--vc)', strokeWidth: 2}} /> : null}
            <text x={arc.tx} y={arc.ty} className={s.ts} style={{fontWeight: 700, fill: 'var(--vc)'}}>{arc.label}</text>
          </g>
        ) : null}

        {/* 질문 화살표 */}
        <g style={{opacity: ph >= 1 ? 1 : 0, transition: tr}}>
          <line x1={OX} y1={OY} x2={OX + U} y2={OY} style={{stroke: 'var(--va)', strokeWidth: 3}} />
          <polygon points={`${OX + U},${OY} ${OX + U - 12},${OY - 6} ${OX + U - 12},${OY + 6}`} style={{fill: 'var(--va)', stroke: 'none', strokeWidth: 0}} />
          <text x={OX + 4} y={OY + 16} className={s.ts} style={{fontWeight: 700, fill: 'var(--va)'}}>질문 q {vtxt(Q)}</text>
        </g>

        {SCORED.map((c) => {
          const [x, y] = px(c.vec);
          const cur = curChunk === c.id;
          const lx = x + 9;
          const ly = c.id === 'A' ? y - 9 : y + 4;
          return (
            <g key={`dot-${c.id}`}>
              <circle
                cx={x}
                cy={y}
                r={cur ? 7 : 5.5}
                style={{fill: 'var(--ifm-background-surface-color)', stroke: colorOf(c.id), strokeWidth: 3, transition: trBox}}
              />
              <text x={lx} y={ly} className={s.ts} style={{fontWeight: 700}}>{`${c.id} ${vtxt(c.vec)}`}</text>
            </g>
          );
        })}

        {/* 오른쪽: 청크 목록과 점수 */}
        <rect x={LX} y={LY} width={LW} height={222} rx={8} style={{fill: 'var(--ifm-background-surface-color)', stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
        <text x={LX + 8} y={LY + 16} className={s.ts}>청크 임베딩과 질문의 코사인 점수</text>

        {SCORED.map((c, idx) => {
          const slot = ph >= RANK_PHASE ? RANK_OF[c.id] - 1 : idx;
          const top = rowTop(slot);
          const scored = ph >= SCORE_PHASE[c.id];
          const cur = curChunk === c.id;
          const sel = picking && topIds.includes(c.id);
          const dim = picking && !sel;
          const stroke = cur ? 'var(--va)' : sel ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)';
          const fill = sel
            ? 'color-mix(in srgb, var(--vok) 14%, var(--ifm-background-surface-color))'
            : cur
              ? 'color-mix(in srgb, var(--va) 12%, var(--ifm-background-surface-color))'
              : 'var(--ifm-background-surface-color)';
          return (
            <g key={`row-${c.id}`} style={{transform: `translate(${LX + 4}px, ${top}px)`, opacity: dim ? 0.5 : 1, transition: trMove}}>
              <rect
                x={0}
                y={0}
                width={RW}
                height={40}
                rx={6}
                style={{fill, stroke, strokeWidth: cur || sel ? 2 : 1, transition: trBox}}
              />
              <text x={8} y={25} className={s.ts} style={{fontWeight: 700, opacity: ph >= RANK_PHASE ? 1 : 0, transition: tr}}>{`${RANK_OF[c.id]}위`}</text>
              <text x={36} y={17} className={s.t} style={{fontWeight: 700}}>{`${c.id} ${c.name}`}</text>
              <text x={36} y={34} className={s.ts}>{vtxt(c.vec)}</text>
              {c.id === ans ? (
                <g>
                  <rect x={84} y={22} width={34} height={15} rx={7.5} style={{fill: 'color-mix(in srgb, var(--vc) 18%, var(--ifm-background-surface-color))', stroke: 'var(--vc)', strokeWidth: 1.5}} />
                  <text x={101} y={33.5} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--vc)'}}>정답</text>
                </g>
              ) : null}
              <rect x={146} y={15} width={RW - 186} height={10} rx={3} style={{fill: 'var(--ifm-color-emphasis-100)', stroke: 'none', strokeWidth: 0}} />
              <rect x={146} y={15} width={Math.max(0, c.cos) * (RW - 186)} height={10} rx={3} style={{fill: sel ? 'var(--vok)' : 'var(--vb)', stroke: 'none', strokeWidth: 0, opacity: scored ? 1 : 0, transition: tr}} />
              <text x={RW - 6} y={25} textAnchor="end" className={s.t} style={{fontWeight: 700}}>{scored ? num(c.cos) : '–'}</text>
            </g>
          );
        })}

        <line x1={LX + 8} y1={LY + 164} x2={LX + LW - 8} y2={LY + 164} style={{stroke: 'var(--ifm-color-emphasis-300)', strokeWidth: 1}} />
        {zone.map((line, n) => (
          <text
            key={`zone-${n}`}
            x={LX + 8}
            y={LY + 180 + n * 16}
            className={s.ts}
            style={{fontWeight: zoneTone && n === 1 ? 700 : 400, fill: zoneTone && n === 1 ? zoneTone : 'var(--ifm-color-emphasis-700)'}}
          >
            {line}
          </text>
        ))}

        {/* 아래: context 상자 */}
        <rect
          x={6}
          y={CY0}
          width={CBW}
          height={CBH}
          rx={8}
          style={{fill: 'var(--ifm-background-surface-color)', stroke: ph >= CTX_PHASE ? 'var(--vok)' : 'var(--ifm-color-emphasis-300)', strokeWidth: ph >= CTX_PHASE ? 2 : 1, strokeDasharray: ph >= CTX_PHASE ? 'none' : '5 4', transition: trBox}}
        />
        <text x={14} y={CY0 + 16} className={s.ts}>context: prompt에 붙는 자리 (고른 청크 + 질문)</text>
        {RANKED.map((c) => {
          const pos = pillPos[c.id];
          const w = pillW(c);
          const on = ph >= CTX_PHASE && pos.show;
          return (
            <g key={`pill-${c.id}`} style={{transform: `translate(${pos.x}px, ${CY0 + 24 + pos.row * 32}px)`, opacity: on ? 1 : 0, transition: trMove}}>
              <rect x={0} y={0} width={w} height={26} rx={6} style={{fill: 'color-mix(in srgb, var(--vok) 14%, var(--ifm-background-surface-color))', stroke: 'var(--vok)', strokeWidth: 1.5}} />
              <text x={8} y={18} className={s.t} style={{fontWeight: 700}}>{`${c.id} ${c.name}`}</text>
              {c.id === ans ? <text x={w - 8} y={18} textAnchor="end" className={s.ts} style={{fontWeight: 700, fill: 'var(--vc)'}}>정답</text> : null}
            </g>
          );
        })}
        <g style={{transform: `translate(${qPos.x}px, ${CY0 + 24 + qPos.row * 32}px)`, opacity: ph >= CTX_PHASE ? 1 : 0, transition: trMove}}>
          <rect x={0} y={0} width={64} height={26} rx={6} style={{fill: 'color-mix(in srgb, var(--va) 14%, var(--ifm-background-surface-color))', stroke: 'var(--va)', strokeWidth: 1.5}} />
          <text x={8} y={18} className={s.t} style={{fontWeight: 700}}>질문 q</text>
        </g>
      </svg>
      </div>
      <Stats>
        <Stat label="정답이 들어오는 최소 k" value={ph >= RANK_PHASE ? `${minK}` : '-'} />
        <Stat label="지금 k" value={`${k}`} />
        <Stat label="정답이 들어왔나" value={ph >= PICK_PHASE ? (hit ? '들어옴' : '놓침') : '-'} tone={ph >= PICK_PHASE ? (hit ? 'good' : 'bad') : undefined} />
      </Stats>
      <Note>{caps[ph]}</Note>
    </Viz>
  );
}
