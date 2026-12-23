import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {makePoints, mulberry32} from '../annSim';
import {useSvgTip} from '../SvgTip';

// 점 100개 중 필터를 통과하는 점이 통과율에 따라 50 / 10 / 5개로 줄어든다.
// 세 방식(post-filter, pre-filter, in-graph)이 같은 질문 점에서 점을 어떻게 검사하고 몇 개를 돌려주는지 나란히 비교한다.
// 설명용 2차원 시뮬레이션이다. 실제는 1024차원 벡터이고 in-graph는 이웃 링크를 따라 탐색한다.
// - post-filter: 전체에서 가까운 후보 NUM개를 먼저 뽑고, 그중 통과한 것만 남긴다.
// - pre-filter: 통과한 점만 대상으로 전부 거리를 계산하고 가까운 K개를 고른다.
// - in-graph: 가까운 점부터 하나씩 확인하며 통과한 점을 결과에 넣고, K개가 차면 멈춘다(가까운 순 훑기로 단순화).

const W = 250;
const H = 170;
const N = 100;
const K = 3;
const NUM = 10;
const STEPS_PER_PLAY = 14;
const TICK_MS = 520;
const Q = [125, 85];

const PTS = makePoints(N, 21).map((p) => [10 + p[0] * (W - 20), 10 + p[1] * (H - 20)]);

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
  {id: 'post', t: 'post-filter', what: `가까운 후보 ${NUM}개를 먼저 뽑고, 통과한 것만 남깁니다.`},
  {id: 'pre', t: 'pre-filter', what: '통과한 점만 전부 거리를 계산해 가까운 3개를 고릅니다.'},
  {id: 'graph', t: 'in-graph', what: `가까운 점부터 훑으며 통과한 점이 ${K}개 차면 멈춥니다.`},
];

const dist = (i) => Math.hypot(PTS[i][0] - Q[0], PTS[i][1] - Q[1]);
const BY_DIST = PTS.map((_, i) => i).sort((a, b) => dist(a) - dist(b));

// 방식과 통과 개수로 "검사하는 점의 순서"를 만든다.
function buildSequence(mode, passCount) {
  const pass = (i) => RANK[i] < passCount;
  if (mode === 'post') return BY_DIST.slice(0, NUM);
  if (mode === 'pre') return PTS.map((_, i) => i).filter(pass);
  const seq = [];
  let found = 0;
  for (let a = 0; a < BY_DIST.length; a += 1) {
    const i = BY_DIST[a];
    seq.push(i);
    if (pass(i)) {
      found += 1;
      if (found === K) break;
    }
  }
  return seq;
}

function resultAt(mode, passCount, seq, cur) {
  const pass = (i) => RANK[i] < passCount;
  const checked = seq.slice(0, cur);
  if (mode === 'pre') {
    return checked.slice().sort((a, b) => dist(a) - dist(b)).slice(0, K);
  }
  return checked.filter(pass).slice(0, K);
}

// hover 풀이
const TIP_Q = '질문 점입니다. 사용자 질문을 벡터로 바꾼 위치이고, 이 점과 가까운 벡터를 찾습니다.';
const TIP_REACH = '지금까지 훑은 범위입니다. 가까운 점부터 하나씩 확인하므로 질문에서 이 반경 안의 점을 모두 확인했습니다.';
function tipPoint(mode, i, ok, checked, inResult) {
  const kind = ok ? '필터를 통과한 점' : '필터를 통과하지 못한 점';
  let state;
  if (inResult) state = '결과로 반환되었습니다.';
  else if (checked) state = ok ? '검사했지만 결과에는 들지 못했습니다.' : '검사했고 조건에 맞지 않아 버려졌습니다.';
  else state = '아직 검사하지 않았습니다.';
  const why = mode === 'post' ? ` post-filter는 가까운 후보 ${NUM}개만 검사합니다.` : mode === 'pre' ? ' pre-filter는 통과한 점만 전부 비교합니다.' : '';
  return `${kind}입니다. ${state}${!checked && !inResult ? why : ''}`;
}

function Panel({mode, passCount, seq, cur}) {
  const {tipProps, tipLayer} = useSvgTip();
  const pass = (i) => RANK[i] < passCount;
  const result = resultAt(mode.id, passCount, seq, cur);
  const resultSet = new Set(result);
  const checkedSet = new Set(seq.slice(0, cur));
  // 후보 반경: post-filter와 in-graph는 가까운 순서로 훑으므로 지금까지 확인한 가장 먼 거리를 원으로 그린다.
  const reach = mode.id !== 'pre' && cur > 0 ? dist(seq[cur - 1]) : 0;
  return (
    <div>
      <div style={{fontWeight: 700, fontSize: '0.9rem'}}>{mode.t}</div>
      <div className={s.ts} style={{minHeight: '2.8em', marginBottom: 2}}>{mode.what}</div>
      <div className={s.tipWrap}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={s.svg}
        role="img"
        aria-label={`${mode.t}. 질문 점 Q 주변의 점들. 필터를 통과한 점은 파랑, 통과하지 못한 점은 회색, 검사한 점은 주황 테두리, 결과로 반환된 점은 초록입니다.`}
      >
        <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="6" fill="none" stroke="var(--ifm-color-emphasis-300)" />
        {reach > 0 ? (
          <circle cx={Q[0]} cy={Q[1]} r={reach} fill="var(--vb)" fillOpacity="0.06" stroke="var(--vb)" strokeDasharray="4 3" {...tipProps(TIP_REACH)} />
        ) : null}
        {PTS.map((p, i) => (pass(i) ? null : <circle key={i} cx={p[0]} cy={p[1]} r={2.5} fill="var(--ifm-color-emphasis-400)" fillOpacity="0.7" />))}
        {PTS.map((p, i) =>
          pass(i) ? (
            <circle key={i} cx={p[0]} cy={p[1]} r={resultSet.has(i) ? 4.5 : 3.2} fill={resultSet.has(i) ? 'var(--vok)' : 'var(--va)'} stroke={resultSet.has(i) ? '#fff' : 'none'} strokeWidth="1" />
          ) : null,
        )}
        {PTS.map((p, i) => (checkedSet.has(i) ? <circle key={i} cx={p[0]} cy={p[1]} r={6.5} fill="none" stroke="var(--vb)" strokeWidth="1.2" /> : null))}
        <circle cx={Q[0]} cy={Q[1]} r={8} fill="var(--vc)" fillOpacity="0.25" stroke="var(--vc)" strokeWidth="1.5" />
        <text x={Q[0]} y={Q[1] + 4} textAnchor="middle" style={{fill: 'var(--vc)', fontWeight: 700, fontSize: 11}}>Q</text>
        {/* hover 대상: 점마다 투명한 원을 맨 위에 겹친다 */}
        {PTS.map((p, i) => (
          <circle key={`tip-${i}`} cx={p[0]} cy={p[1]} r={5.5} fill="transparent" pointerEvents="all" {...tipProps(tipPoint(mode.id, i, pass(i), checkedSet.has(i), resultSet.has(i)))} />
        ))}
        <circle cx={Q[0]} cy={Q[1]} r={8} fill="transparent" pointerEvents="all" {...tipProps(TIP_Q)} />
      </svg>
      {tipLayer}
      </div>
      <div className={s.ts} style={{marginTop: 2}}>검사한 점 <b>{cur}개</b></div>
    </div>
  );
}

export default function FilterModes() {
  const [rateIdx, setRateIdx] = useState(1);
  const [t, setT] = useState(null); // null이면 끝까지 본 상태
  const [playing, setPlaying] = useState(false);

  const rate = RATES[rateIdx];
  const passCount = Math.round(rate.p * N);
  const seqs = MODES.map((m) => buildSequence(m.id, passCount));
  const maxTotal = Math.max(...seqs.map((q) => q.length));
  const inc = Math.max(1, Math.ceil(maxTotal / STEPS_PER_PLAY));
  const curs = seqs.map((q) => (t == null ? q.length : Math.min(t, q.length)));
  const done = t == null || t >= maxTotal;

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setT((v) => Math.min(maxTotal, (v == null ? 0 : v) + inc));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [playing, maxTotal, inc]);

  useEffect(() => {
    if (playing && t != null && t >= maxTotal) setPlaying(false);
  }, [playing, t, maxTotal]);

  const chooseRate = (i) => {
    setRateIdx(i);
    setT(null);
    setPlaying(false);
  };
  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (done) setT(0);
    setPlaying(true);
  };
  const showResult = () => {
    setT(null);
    setPlaying(false);
  };

  const results = MODES.map((m, i) => resultAt(m.id, passCount, seqs[i], curs[i]));
  const n = results.map((r) => r.length);

  let note;
  if (!done) {
    note = '세 방식이 같은 질문 Q에서 동시에 점을 검사합니다. 방식마다 검사할 점의 개수와 순서가 달라서 끝나는 때가 다릅니다.';
  } else {
    const post = n[0] < K
      ? `post-filter는 후보 ${NUM}개 안에 통과 점이 ${n[0]}개뿐이어서 k=${K}를 채우지 못합니다.`
      : `post-filter는 후보 ${NUM}개 안에서 ${K}개가 나옵니다.`;
    note = `통과율 ${rate.t}에서 ${post} pre-filter는 통과한 ${passCount}개를 모두 비교해 ${K}개를 채웁니다. in-graph는 ${seqs[2].length}개를 훑고서 ${K}개를 채웁니다.`;
  }

  return (
    <Viz
      title="필터 통과율에 따라 달라지는 검색 결과"
      caption="점 100개를 설명용으로 만든 2차원 그림입니다. 실제 검색은 1024차원 벡터이고 in-graph는 이웃 링크를 따라 탐색하지만, 여기서는 가까운 점부터 훑는 것으로 단순화했습니다. 숫자는 실제 제품의 측정값이 아니고 k=3, post-filter 후보 수 10으로 고정했습니다. 보라색 Q가 질문 점입니다."
    >
      <Controls>
        <span className={s.ts}>필터 통과율</span>
        {RATES.map((r, i) => (
          <Btn key={r.t} on={rateIdx === i} onClick={() => chooseRate(i)}>{r.t}</Btn>
        ))}
        <Btn on={playing} onClick={togglePlay}>{playing ? '일시정지' : done ? '처음부터 재생' : '재생'}</Btn>
        <Btn onClick={showResult}>결과 보기</Btn>
      </Controls>
      <Stats>
        {MODES.map((m, i) => (
          <Stat key={m.id} label={`${m.t} 반환 (k = ${K})`} value={`${n[i]} / ${K}`} tone={done ? (n[i] < K ? 'bad' : 'good') : undefined} />
        ))}
      </Stats>
      <Note>{note}</Note>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 8}}>
        {MODES.map((m, i) => (
          <Panel key={m.id} mode={m} passCount={passCount} seq={seqs[i]} cur={curs[i]} />
        ))}
      </div>
      <div className={s.legend}>
        <span><i style={{background: 'var(--va)'}} />필터 통과</span>
        <span><i style={{background: 'var(--ifm-color-emphasis-400)'}} />필터 불통과</span>
        <span><i style={{background: 'transparent', border: '1.5px solid var(--vb)', boxSizing: 'border-box'}} />검사한 점</span>
        <span><i style={{background: 'var(--vok)'}} />반환된 점</span>
      </div>
    </Viz>
  );
}
