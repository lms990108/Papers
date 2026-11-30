import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';

// 한 칸의 밝기 x 하나가 잡음에서 데이터로 걸어가는 과정을 위에서 아래로 그린다. (가로: 값 x, 세로: 걸음)
// 정답은 0(오른쪽 고양이)과 1(왼쪽 고양이) 두 가지다. prompt가 있으면 0만 정답이다.
// mode="line"     : 정답이 0 하나일 때 한 수의 걸음. 본문 '계산' 표(1 → 0.75 → 0.50 → 0.25 → 0)와 같다.
// mode="steps"    : 정답이 둘일 때(prompt 없음) 걸음 수 1/2/4/8/16에 따라 도착하는 곳이 달라진다. 시작 잡음 0.2.
// mode="guidance" : 시작 x = 1에서 guidance 세기 0/1/2의 세 경로를 같은 걸음에 맞춰 함께 그린다.
//
// 속도 규칙(설명용 장난감): 속도 = (지금 값에서 예상한 정답 − 지금 값) / 남은 시간 t.
//   t는 시작 1에서 걸음마다 1/N씩 줄어 마지막 걸음 때 1/N이다. 걸음은 x ← x + (1/N) × 속도.
//   조건 속도: 정답이 0 하나이므로 예상한 정답이 0이다. 무조건 속도: 정답이 0과 1 둘이라 예상이 베이즈 평균이다.
// ---math-start
const sigmoid = (a) => 1 / (1 + Math.exp(-a));
// 지금 값 x가 시간 t에서 정답 1에서 왔을 확률 (정답 0, 1 중 하나, 잡음 폭 t). t = 1이면 반반이다.
const post1 = (x, t) => (t >= 1 ? 0.5 : sigmoid(((1 - t) * (2 * x - (1 - t))) / (2 * t * t)));
const velU = (x, t) => (post1(x, t) - x) / t; // 무조건 속도
const velC = (x, t) => (0 - x) / t; // 조건 속도 (정답 0 하나)
function simulate(N, z, w, single) {
  const h = 1 / N;
  const xs = [z];
  const rows = [];
  let x = z;
  for (let k = 0; k < N; k += 1) {
    const t = 1 - k * h;
    const u = velU(x, t);
    const c = velC(x, t);
    const v = single ? c : u + w * (c - u);
    const nx = x + h * v;
    rows.push({k: k + 1, t, from: x, u, c, v, to: nx});
    xs.push(nx);
    x = nx;
  }
  return {N, h, xs, rows};
}
// ---math-end

const nearest = (x) => Math.min(Math.abs(x), Math.abs(x - 1));
const f3 = (n) => {
  const r = +n.toFixed(3);
  return (Object.is(r, -0) ? 0 : r).toString().replace('-', '−');
};
const dec = (n) => {
  const r = +n.toFixed(3);
  const t = (Object.is(r, -0) ? 0 : r).toFixed(3);
  return t.replace('-', '−');
};

// 좌표 설계 (viewBox 480 x 292)
//  가로 x: 왼쪽 -0.3, 오른쪽 1.15를 L = 76 ~ R = 468에 편다. x = 0은 약 157, 0.5는 약 292, 1은 약 427.
//  세로 걸음: 첫 줄(시작) T = 30, 마지막 줄(도착) B = 250, 줄 수는 N + 1.
//  왼쪽 76px은 '시작/도착' 두 줄 라벨 자리, 아래 B+16은 눈금 숫자, B+32는 정답 이름 라벨이다.
const W = 480;
const H = 292;
const L = 76;
const R = 468;
const T = 30;
const B = 250;
const XMIN = -0.3;
const XMAX = 1.15;
const px = (x) => L + ((x - XMIN) / (XMAX - XMIN)) * (R - L);
const py = (k, N) => T + ((B - T) * k) / N;

const GUIDE_COLOR = {0: 'var(--ifm-color-emphasis-600)', 1: 'var(--va)', 2: 'var(--vb)'};
const GUIDE_NAME = {0: '세기 0 (prompt 무시)', 1: '세기 1 (조건만)', 2: '세기 2'};

const MODES = {
  line: {
    title: '한 가지 정답으로 곧장 가는 걸음',
    caption: '가로는 한 칸의 값 x, 세로는 걸음(위가 시작, 아래가 도착)입니다. 시작은 잡음 쪽 x = 1이고 정답은 0 하나입니다. 점이 한 걸음마다 한 줄씩 내려오고, 본문 표와 같은 값입니다.',
    aria: '값 1에서 시작해 걸음마다 같은 크기로 줄어 0에 도착하는 경로',
    opts: [
      {id: 4, label: '4걸음 (보폭 0.25)'},
      {id: 2, label: '2걸음 (보폭 0.5)'},
    ],
    first: 4,
  },
  steps: {
    title: '걸음 수에 따라 도착하는 곳이 달라지는 모습',
    caption: '가로는 한 칸의 값 x, 세로는 걸음입니다. prompt가 없어서 정답은 0과 1 둘이고, 시작 잡음은 0.2입니다. 같은 시작에서 걸음 수만 바꿔 도착하는 곳을 비교합니다.',
    aria: '값 0.2에서 시작해 걸음 수에 따라 0.5 근처에 멈추거나 정답 1에 도착하는 경로',
    opts: [1, 2, 4, 8, 16].map((n) => ({id: n, label: `${n}걸음`})),
    first: 4,
  },
  guidance: {
    title: 'guidance 세기에 따라 걸음의 방향이 달라지는 모습',
    caption: '가로는 한 칸의 값 x, 세로는 걸음입니다. 시작은 x = 1이고 prompt가 가리키는 정답은 0입니다. 세 경로가 같은 걸음마다 함께 내려오고, 굵은 선이 지금 고른 세기입니다.',
    aria: '값 1에서 시작해 guidance 세기 0, 1, 2에 따라 서로 다른 방향으로 내려가는 세 경로',
    opts: [0, 1, 2].map((n) => ({id: n, label: GUIDE_NAME[n]})),
    first: 2,
  },
};

function describe(mode, opt, sim, cur) {
  const sims = mode === 'guidance' ? sim : null;
  if (mode === 'line') {
    const r = sim.rows[cur - 1];
    if (cur === 0) return '시작: 잡음 쪽 x = 1입니다. 가고 싶은 값은 0이고, 곧장 잇는 속도는 0 − 1 = −1입니다. 정답이 0 하나라서 어느 걸음에서도 속도가 같습니다.';
    let t = `걸음 ${cur}: ${f3(r.from)} + ${f3(sim.h)} × (${f3(r.v)}) = ${f3(r.to)}.`;
    if (opt === 4 && cur === 2) t += ' 여기서 멈추면 0.5로 중간입니다.';
    if (cur === sim.N) t += ' 0에 도착했습니다.';
    return t;
  }
  if (mode === 'steps') {
    const r = sim.rows[cur - 1];
    if (cur === 0) return '시작: 잡음에서 뽑은 값 0.2입니다. 정답이 0과 1 둘이라, 지금은 어느 쪽으로 갈지 정해지지 않았습니다.';
    let t = `걸음 ${cur}: ${f3(r.from)} + ${f3(sim.h)} × (${f3(r.v)}) = ${f3(r.to)}.`;
    if (cur === sim.N) {
      const d = nearest(r.to);
      t += d < 0.005 ? ' 정답 1에 도착했습니다.' : ` 마지막 걸음이 끝났습니다. 가장 가까운 정답까지 ${f3(d)}가 남아, 아직 어느 쪽 정답도 아닌 흐릿한 값입니다.`;
    }
    return t;
  }
  const g = sims[opt];
  if (cur === 0) return '시작: 세 경로가 x = 1에서 같이 출발합니다. 세기 0은 무조건 속도만, 세기 1은 조건 속도만, 세기 2는 두 속도의 차이를 두 배로 키워 씁니다.';
  const r = g.rows[cur - 1];
  let t = `걸음 ${cur}: 무조건 속도 ${f3(r.u)}, 조건 속도 ${f3(r.c)}. ${f3(r.u)} + ${opt} × (${f3(r.c)} − (${f3(r.u)})) = ${f3(r.v)}. 그래서 ${f3(r.from)} + ${f3(g.h)} × (${f3(r.v)}) = ${f3(r.to)}.`;
  if (cur === 1 && opt === 2) t += ' 본문의 −1.5이고, 한 걸음 뒤 0.625입니다.';
  if (cur === 3 && opt === 2) t += ' 0을 넘어 −0.13까지 지나쳤습니다.';
  if (cur === 4) {
    t += opt === 0 ? ' prompt를 무시해 다른 정답 1 쪽으로 도착했습니다.' : opt === 1 ? ' prompt가 가리키는 0에 도착했습니다.' : ' 속도가 반대로 꺾이며 0으로 되돌아왔습니다.';
  }
  return t;
}

const STEP_MS = 1300;

export default function DiffusionStepsAnim({mode = 'steps'}) {
  const cfg = MODES[mode] || MODES.steps;
  const m = MODES[mode] ? mode : 'steps';
  const [opt, setOpt] = useState(cfg.first);
  const [i, setI] = useState(0);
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

  // 걸음 수 8 이상이면 걸음 사이 간격을 줄여 한 바퀴가 너무 길지 않게 한다.
  const N = m === 'line' || m === 'steps' ? opt : 4;
  const stepMs = N >= 8 ? 700 : STEP_MS;
  const last = N;

  useEffect(() => {
    if (!playing) return undefined;
    // 끝에서 두 칸 쉬었다가 처음으로 돌아간다.
    const id = setInterval(() => setI((k) => (k >= last + 2 ? 0 : k + 1)), stepMs);
    return () => clearInterval(id);
  }, [playing, last, stepMs]);

  // 경로 계산
  let sim;
  let paths;
  if (m === 'line') {
    sim = simulate(N, 1, 1, true);
    paths = [{key: 'p', w: 1, sim, main: true, color: 'var(--va)'}];
  } else if (m === 'steps') {
    sim = simulate(N, 0.2, 0, false);
    paths = [{key: 'p', w: 0, sim, main: true, color: 'var(--va)'}];
  } else {
    sim = {0: simulate(4, 1, 0, false), 1: simulate(4, 1, 1, false), 2: simulate(4, 1, 2, false)};
    paths = [0, 1, 2].map((w) => ({key: `w${w}`, w, sim: sim[w], main: w === opt, color: GUIDE_COLOR[w]}));
    paths.sort((a, b) => Number(a.main) - Number(b.main)); // 굵은 선이 맨 위로 온다
  }
  const main = paths.find((p) => p.main);
  const cur = Math.min(i, last);
  const x = main.sim.xs[cur];
  const rowNow = cur > 0 ? main.sim.rows[cur - 1] : null;
  const ms = Math.round(stepMs * 0.6);
  const choose = (id) => {
    setOpt(id);
    setI(0);
  };
  const dotR = N >= 8 ? 2.6 : 3.6;

  return (
    <Viz title={cfg.title} caption={cfg.caption}>
      <Controls>
        {cfg.opts.map((o) => (
          <Btn key={o.id} on={opt === o.id} onClick={() => choose(o.id)}>{o.label}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, cur - 1)); }}>이전</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, cur + 1)); }}>다음</Btn>
        <span className={s.ts}>{cur} / {last}걸음</span>
      </Controls>
      {m === 'guidance' ? (
        <div className={s.legend}>
          {[0, 1, 2].map((w) => (
            <span key={w}><i style={{background: GUIDE_COLOR[w]}} />{GUIDE_NAME[w]}</span>
          ))}
        </div>
      ) : null}
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 520}} role="img" aria-label={cfg.aria}>
        <style>{'@keyframes dsDraw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}'}</style>
        {/* 걸음마다 한 줄 */}
        {Array.from({length: N + 1}, (_, k) => (
          <line key={`row${k}`} x1={L} y1={py(k, N)} x2={R} y2={py(k, N)} stroke="var(--ifm-color-emphasis-200)" strokeWidth={k === cur ? 2 : 1} />
        ))}
        {/* 정답 선 */}
        <line x1={px(0)} y1={T} x2={px(0)} y2={B} stroke="var(--vok)" strokeWidth={2} strokeDasharray="5 4" />
        {m !== 'line' ? <line x1={px(1)} y1={T} x2={px(1)} y2={B} stroke="var(--vok)" strokeWidth={2} strokeDasharray="5 4" /> : null}
        {m === 'steps' ? <line x1={px(0.5)} y1={T} x2={px(0.5)} y2={B} stroke="var(--vbad)" strokeWidth={1.5} strokeDasharray="2 4" /> : null}
        {/* 시작/도착 라벨 */}
        <text x={L - 8} y={T - 2} textAnchor="end" className={s.ts}>시작</text>
        <text x={L - 8} y={T + 12} textAnchor="end" className={s.ts}>(잡음)</text>
        <text x={L - 8} y={B - 2} textAnchor="end" className={s.ts}>도착</text>
        <text x={L - 8} y={B + 12} textAnchor="end" className={s.ts}>(데이터)</text>
        {/* 가로 눈금 */}
        {[0, 0.5, 1].map((v) => (
          <text key={`tick${v}`} x={px(v)} y={B + 18} textAnchor="middle" className={s.ts}>{v}</text>
        ))}
        <text x={px(0)} y={B + 34} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>{m === 'guidance' ? 'prompt의 정답' : '정답'}</text>
        {m !== 'line' ? <text x={px(1)} y={B + 34} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>{m === 'guidance' ? '다른 정답' : '정답'}</text> : null}
        {m === 'steps' ? <text x={px(0.5)} y={B + 34} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>평균(흐릿)</text> : null}

        {/* 경로: 지난 구간은 선과 점, 이번 걸음은 그려지는 선 */}
        {paths.map((p) => {
          const xs = p.sim.xs;
          const done = xs.slice(0, cur).map((v, k) => [px(v), py(k, N)]);
          const here = [px(xs[cur]), py(cur, N)];
          const prev = done.length ? done[done.length - 1] : null;
          const len = prev ? Math.hypot(here[0] - prev[0], here[1] - prev[1]) : 0;
          const sw = p.main ? 3 : 1.6;
          const op = p.main ? 1 : 0.5;
          return (
            <g key={p.key}>
              {done.length > 1 ? <polyline points={done.map((q) => q.join(',')).join(' ')} fill="none" stroke={p.color} strokeWidth={sw} opacity={op} /> : null}
              {done.map((q, k) => (
                <circle key={`d${k}`} cx={q[0]} cy={q[1]} r={p.main ? dotR : 2.4} fill={p.color} opacity={op} />
              ))}
              {prev ? (
                <line
                  key={`seg${cur}`}
                  x1={prev[0]}
                  y1={prev[1]}
                  x2={here[0]}
                  y2={here[1]}
                  stroke={p.color}
                  strokeWidth={sw}
                  opacity={op}
                  style={still ? {} : {strokeDasharray: len + 0.5, strokeDashoffset: 0, '--len': len + 0.5, animation: `dsDraw ${ms}ms ease-out`}}
                />
              ) : null}
              <g style={{transform: `translate(${here[0]}px, ${here[1]}px)`, transition: still ? 'none' : `transform ${ms}ms ease-out`}}>
                <circle r={p.main ? 7 : 4.5} fill={p.color} stroke="var(--ifm-background-surface-color)" strokeWidth={2} opacity={p.main ? 1 : 0.7} />
              </g>
            </g>
          );
        })}
      </svg>
      <Stats>
        <Stat label="걸음" value={`${cur} / ${last}`} />
        <Stat label="지금 값 x" value={dec(x)} />
        {m === 'steps' ? (
          <Stat label="가장 가까운 정답까지" value={dec(nearest(x))} tone={cur === last ? (nearest(x) < 0.005 ? 'good' : 'bad') : undefined} />
        ) : (
          <Stat label={m === 'guidance' ? '합친 속도' : '속도'} value={rowNow ? dec(rowNow.v) : '—'} />
        )}
      </Stats>

      {m === 'line' ? (
        <table className={s.grid}>
          <thead>
            <tr><th>걸음</th><th>시작</th><th>속도</th><th>도착</th></tr>
          </thead>
          <tbody>
            {sim.rows.map((r) => (
              <tr key={r.k}>
                {[r.k, dec(r.from), dec(r.c), dec(r.to)].map((v, c) => (
                  <td key={c} className={cur === r.k ? s.cellOn : undefined}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {m === 'steps' ? (
        <table className={s.grid}>
          <thead>
            <tr><th>걸음 수</th><th>보폭</th><th>도착한 값</th><th>가장 가까운 정답까지</th></tr>
          </thead>
          <tbody>
            {[1, 2, 4, 8, 16].map((n) => {
              const sm = simulate(n, 0.2, 0, false);
              const end = sm.xs[n];
              return (
                <tr key={n}>
                  {[n, f3(1 / n), dec(end), dec(nearest(end))].map((v, c) => (
                    <td key={c} className={n === opt ? s.cellOn : undefined}>{v}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {m === 'guidance' ? (
        <table className={s.grid}>
          <thead>
            <tr><th>걸음</th><th>무조건 속도</th><th>조건 속도</th><th>합친 속도</th><th>도착한 x</th></tr>
          </thead>
          <tbody>
            {sim[opt].rows.map((r) => (
              <tr key={r.k}>
                {[r.k, dec(r.u), dec(r.c), dec(r.v), dec(r.to)].map((v, c) => (
                  <td key={c} className={cur === r.k ? s.cellOn : undefined}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <Note>{describe(m, opt, sim, cur)}</Note>
    </Viz>
  );
}
