import React, {useEffect, useRef, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, useDrag, styles as s} from '../Viz';
import {makePoints, mulberry32} from '../annSim';

// 점 100개 중 필터를 통과하는 점이 통과율에 따라 50 / 10 / 5개로 줄어든다.
// 세 방식이 같은 질문 점에서 어떻게 점을 검사하고 몇 개를 돌려주는지 비교한다. 설명용 시뮬레이션이다.
// - post-filter: 전체에서 가까운 후보 NUM개를 먼저 뽑고, 그중 통과한 것만 남긴다.
// - pre-filter: 통과한 점만 대상으로 전부 거리를 계산하고 가까운 K개를 고른다.
// - in-graph: 가까운 점부터 하나씩 확인하며 통과한 점을 결과에 넣고, K개가 차면 멈춘다.

const W = 500;
const H = 340;
const N = 100;
const K = 3;
const NUM = 10;
const SCALE = 1e8; // 본문의 공통 시나리오: 청크 1억 개
const STEPS_PER_PLAY = 14;
const TICK_MS = 520;

const PTS = makePoints(N, 21).map((p) => [20 + p[0] * (W - 40), 20 + p[1] * (H - 40)]);

// 점마다 고정된 "통과 순번". 순번이 통과 개수보다 작은 점이 필터를 통과한다.
// 그래서 50% 통과 점 집합 안에 10% 통과 점이 들어 있고, 그 안에 5% 통과 점이 들어 있다.
const RANK = (() => {
  const r = mulberry32(10);
  const order = Array.from({length: N}, (_, i) => i);
  for (let i = N - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const rank = new Array(N);
  order.forEach((p, i) => {
    rank[p] = i;
  });
  return rank;
})();

const RATES = [
  {p: 0.5, t: '50%'},
  {p: 0.1, t: '10%'},
  {p: 0.05, t: '5%'},
];
const MODES = [
  {id: 'post', t: 'post-filter'},
  {id: 'pre', t: 'pre-filter'},
  {id: 'graph', t: 'in-graph'},
];
const LABEL = {
  post: '후보로 받은 점',
  pre: '거리를 계산한 점',
  graph: '방문한 점',
};

const dist = (i, q) => Math.hypot(PTS[i][0] - q[0], PTS[i][1] - q[1]);

// 억·만 단위로 읽기 좋게 쓴다. 예: 50,000,000 -> 5,000만
function ko(n) {
  if (n >= 1e8) return `${(n / 1e8).toLocaleString('ko-KR')}억`;
  if (n >= 1e4) return `${(n / 1e4).toLocaleString('ko-KR')}만`;
  return n.toLocaleString('ko-KR');
}

// 방식·통과율·질문 점으로 "검사하는 점의 순서"를 만든다.
function buildSequence(mode, passCount, q) {
  const pass = (i) => RANK[i] < passCount;
  const byDist = PTS.map((_, i) => i).sort((a, b) => dist(a, q) - dist(b, q));
  if (mode === 'post') return byDist.slice(0, NUM);
  if (mode === 'pre') return PTS.map((_, i) => i).filter(pass);
  const seq = [];
  let found = 0;
  for (const i of byDist) {
    seq.push(i);
    if (pass(i)) {
      found += 1;
      if (found === K) break;
    }
  }
  return seq;
}

function resultAt(mode, passCount, q, seq, cur) {
  const pass = (i) => RANK[i] < passCount;
  const checked = seq.slice(0, cur);
  if (mode === 'pre') {
    return checked.slice().sort((a, b) => dist(a, q) - dist(b, q)).slice(0, K);
  }
  return checked.filter(pass).slice(0, K);
}

export default function FilterModes() {
  const ref = useRef(null);
  const [mode, setMode] = useState('post');
  const [rateIdx, setRateIdx] = useState(1);
  const [q, setQ] = useState([250, 170]);
  const [t, setT] = useState(null); // null이면 끝까지 본 상태
  const [playing, setPlaying] = useState(false);

  const {start, svgProps} = useDrag(ref, W, H, (id, p) => {
    setQ([Math.max(8, Math.min(W - 8, p[0])), Math.max(8, Math.min(H - 8, p[1]))]);
    setT(null);
  });

  const rate = RATES[rateIdx];
  const passCount = Math.round(rate.p * N);
  const pass = (i) => RANK[i] < passCount;
  const seq = buildSequence(mode, passCount, q);
  const total = seq.length;
  const cur = t == null ? total : Math.min(t, total);
  const inc = Math.max(1, Math.ceil(total / STEPS_PER_PLAY));
  const done = cur >= total;

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setT((v) => Math.min(total, (v == null ? 0 : v) + inc));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, total, inc]);

  useEffect(() => {
    if (playing && cur >= total) setPlaying(false);
  }, [playing, cur, total]);

  const reset = () => {
    setT(null);
    setPlaying(false);
  };
  const chooseMode = (m) => {
    setMode(m);
    reset();
  };
  const chooseRate = (i) => {
    setRateIdx(i);
    reset();
  };
  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (done) setT(0);
    setPlaying(true);
  };
  const stepTo = (v) => {
    setPlaying(false);
    setT(Math.max(0, Math.min(total, v)));
  };

  const result = resultAt(mode, passCount, q, seq, cur);
  const resultSet = new Set(result);
  const checkedSet = new Set(seq.slice(0, cur));
  const n = result.length;
  const short = done && n < K;

  // 후보 반경: post-filter와 in-graph는 가까운 순서로 훑으므로 지금까지 닿은 가장 먼 거리를 원으로 그린다.
  const reach = mode !== 'pre' && cur > 0 ? dist(seq[cur - 1], q) : 0;

  const scaleCost =
    mode === 'post'
      ? `${NUM}개`
      : mode === 'pre'
        ? `약 ${ko(Math.round(rate.p * SCALE))}개`
        : `약 ${Math.round(K / rate.p)}개`;

  let note;
  if (mode === 'post') {
    note = done
      ? `전체에서 가까운 후보 ${NUM}개를 먼저 뽑고 통과한 것만 남기면 ${n}개입니다. ${
          short
            ? `통과율이 ${rate.t}라 후보 ${NUM}개 안에 통과 점이 ${n}개뿐이어서 k=${K}를 채우지 못했습니다.`
            : `통과율이 ${rate.t}로 높아 후보 ${NUM}개 안에서 k=${K}개가 나왔습니다.`
        }`
      : `가까운 점 순서로 후보를 하나씩 봅니다. 필터를 통과하는 점(파랑)만 결과에 남고, 회색 점은 떨어집니다.`;
  } else if (mode === 'pre') {
    note = done
      ? `통과한 ${passCount}개 전부와 거리를 계산해 가장 가까운 ${n}개를 골랐습니다. 항상 k=${K}개가 나오지만, 통과 점이 많을수록 비교할 점도 많아집니다. 점이 1억 개이고 통과율이 ${rate.t}라면 ${ko(Math.round(rate.p * SCALE))}번 비교합니다.`
      : `통과한 점만 하나씩 거리를 계산합니다. 회색 점은 아예 대상이 아닙니다. 지금까지 본 점 중 가장 가까운 ${K}개를 초록으로 표시합니다.`;
  } else {
    note = done
      ? `가까운 점부터 확인하다가 통과한 점을 ${n}개 만나 멈췄습니다. 점 ${total}개를 방문했고, 통과율이 낮을수록 더 멀리까지 가야 합니다. 이 그림은 가까운 순서로 훑는 것으로 단순화했고, 실제 그래프는 이웃 링크를 따라갑니다.`
      : `가까운 점부터 하나씩 확인합니다. 통과한 점은 결과에 넣고(초록), 통과하지 못한 점은 방문만 하고 넘어갑니다. ${K}개가 차면 멈춥니다.`;
  }

  return (
    <Viz
      title="필터 통과율에 따라 달라지는 검색 결과"
      caption="점 100개를 설명용으로 만든 시뮬레이션입니다. 숫자는 실제 제품의 측정값이 아니고 k=3, post-filter 후보 수 10으로 고정했습니다. 질문 점(보라)은 끌어서 옮길 수 있습니다."
    >
      <Controls>
        <span className={s.ts}>필터 통과율</span>
        {RATES.map((r, i) => (
          <Btn key={r.t} on={rateIdx === i} onClick={() => chooseRate(i)}>{r.t}</Btn>
        ))}
      </Controls>
      <Controls>
        <span className={s.ts}>방식</span>
        {MODES.map((m) => (
          <Btn key={m.id} on={mode === m.id} onClick={() => chooseMode(m.id)}>{m.t}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={togglePlay}>{playing ? '일시정지' : done ? '처음부터 재생' : '재생'}</Btn>
        <Btn onClick={() => stepTo(cur + inc)}>다음 걸음</Btn>
        <Btn onClick={() => stepTo(cur - inc)}>이전 걸음</Btn>
        <Btn onClick={() => stepTo(0)}>처음으로</Btn>
        <Btn onClick={reset}>결과 보기</Btn>
      </Controls>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label="질문 점 주변의 점들. 필터를 통과한 점은 파랑, 통과하지 못한 점은 회색, 결과로 반환된 점은 초록으로 표시됩니다."
        {...svgProps}
      >
        {reach > 0 ? (
          <circle cx={q[0]} cy={q[1]} r={reach} fill="var(--vb)" fillOpacity="0.06" stroke="var(--vb)" strokeDasharray="5 4" />
        ) : null}
        {PTS.map((p, i) => (
          pass(i) ? null : (
            <circle key={i} cx={p[0]} cy={p[1]} r={3.5} fill="var(--ifm-color-emphasis-400)" fillOpacity="0.7" />
          )
        ))}
        {PTS.map((p, i) => (
          pass(i) ? (
            <circle key={i} cx={p[0]} cy={p[1]} r={resultSet.has(i) ? 6.5 : 4.5} fill={resultSet.has(i) ? 'var(--vok)' : 'var(--va)'} stroke={resultSet.has(i) ? '#fff' : 'none'} strokeWidth="1.5" />
          ) : null
        ))}
        {PTS.map((p, i) => (
          checkedSet.has(i) ? (
            <circle key={i} cx={p[0]} cy={p[1]} r={9} fill="none" stroke="var(--vb)" strokeWidth="1.5" />
          ) : null
        ))}
        <circle cx={q[0]} cy={q[1]} r={11} fill="var(--vc)" fillOpacity="0.25" stroke="var(--vc)" strokeWidth="2" cursor="grab" onPointerDown={start('q')} />
        <text x={q[0]} y={q[1] + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700, pointerEvents: 'none'}}>Q</text>
      </svg>
      <div className={s.legend}>
        <span><i style={{background: 'var(--va)'}} />필터 통과</span>
        <span><i style={{background: 'var(--ifm-color-emphasis-400)'}} />필터 불통과</span>
        <span><i style={{background: 'transparent', border: '1.5px solid var(--vb)', boxSizing: 'border-box'}} />검사한 점</span>
        <span><i style={{background: 'var(--vok)'}} />반환된 점</span>
        <span><i style={{background: 'var(--vc)'}} />질문 Q</span>
      </div>
      <Stats>
        <Stat label="필터 통과 점" value={`${passCount} / ${N}`} />
        <Stat label={LABEL[mode]} value={`${cur} / ${total}`} />
        <Stat label={`반환 개수 (k = ${K})`} value={`${n} / ${K}`} tone={short ? 'bad' : done ? 'good' : undefined} />
        <Stat label="점이 1억 개라면 (어림)" value={scaleCost} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
