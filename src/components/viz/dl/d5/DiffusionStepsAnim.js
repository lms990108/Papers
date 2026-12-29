import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 한 칸의 밝기 x 하나가 잡음에서 데이터로 걸어가는 과정을 위에서 아래로 그린다. (가로: 값 x, 세로: step)
// 정답은 0(오른쪽 고양이)과 1(왼쪽 고양이) 두 가지다. prompt가 있으면 0만 정답이다.
// mode="steps"    : 정답이 둘일 때(prompt 없음) step 수 1/2/4/8/16에 따라 도착하는 곳이 달라진다. 시작 잡음 0.2.
// mode="guidance" : 시작 x = 1에서 guidance 세기 0/1/2의 세 경로를 같은 step에 맞춰 항상 함께 그린다(고르는 버튼 없음).
//
// 속도 규칙(설명용 장난감): 속도 = (지금 값에서 예상한 정답 − 지금 값) / 남은 시간 t.
//   t는 시작 1에서 step마다 1/N씩 줄어 마지막 step 때 1/N이다. step은 x ← x + (1/N) × 속도.
//   조건 속도: 정답이 0 하나이므로 예상한 정답이 0이다. 무조건 속도: 정답이 0과 1 둘이라 예상이 베이즈 평균이다.
//   실제 모델의 속도가 아니라 설명용 한 칸 계산이다.
// ---math-start
const sigmoid = (a) => 1 / (1 + Math.exp(-a));
// 지금 값 x가 시간 t에서 정답 1에서 왔을 확률 (정답 0, 1 중 하나, 잡음 폭 t). t = 1이면 반반이다.
const post1 = (x, t) => (t >= 1 ? 0.5 : sigmoid(((1 - t) * (2 * x - (1 - t))) / (2 * t * t)));
const velU = (x, t) => (post1(x, t) - x) / t; // 무조건 속도
const velC = (x, t) => (0 - x) / t; // 조건 속도 (정답 0 하나)
function simulate(N, z, w) {
  const h = 1 / N;
  const xs = [z];
  const rows = [];
  let x = z;
  for (let k = 0; k < N; k += 1) {
    const t = 1 - k * h;
    const u = velU(x, t);
    const c = velC(x, t);
    const v = u + w * (c - u);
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

// 좌표 설계 (viewBox 400 x 292). 휴대폰에서도 가로로 밀지 않고 두 정답이 다 보이도록 폭을 400으로 잡았다.
//  가로 x: 왼쪽 -0.3, 오른쪽 1.15를 L = 56 ~ R = 392에 편다. x = 0은 약 125, 0.5는 약 241, 1은 약 357.
//  세로 step: 첫 줄(시작) T = 30, 마지막 줄(도착) B = 250, 줄 수는 N + 1.
//  왼쪽 56px은 '시작/도착' 두 줄 라벨 자리, 아래 B+18은 눈금 숫자, B+34는 정답 이름 라벨이다.
const W = 400;
const H = 292;
const L = 56;
const R = 392;
const T = 30;
const B = 250;
const XMIN = -0.3;
const XMAX = 1.15;
const px = (x) => L + ((x - XMIN) / (XMAX - XMIN)) * (R - L);
const py = (k, N) => T + ((B - T) * k) / N;

const GUIDE_COLOR = {0: 'var(--ifm-color-emphasis-600)', 1: 'var(--va)', 2: 'var(--vb)'};
const GUIDE_NAME = {0: '세기 0 (prompt 무시)', 1: '세기 1 (조건만)', 2: '세기 2'};

const MODES = {
  steps: {
    title: 'step 수에 따라 도착하는 곳이 달라지는 모습',
    caption: '가로는 한 칸의 값 x, 세로는 step입니다. prompt가 없어서 정답은 0과 1 둘이고, 시작 잡음은 0.2입니다. 같은 시작에서 step 수만 바꿔 도착하는 곳을 비교합니다. 속도는 한 칸짜리 설명용 계산이며 실제 모델의 값이 아닙니다.',
    aria: '값 0.2에서 시작해 step 수에 따라 0.5 근처에 멈추거나 정답 1에 도착하는 경로',
    opts: [1, 2, 4, 8, 16].map((n) => ({id: n, label: `${n}step`})),
    first: 4,
  },
  guidance: {
    title: 'guidance 세기에 따라 step의 방향이 달라지는 모습',
    caption: '가로는 한 칸의 값 x, 세로는 step입니다. 시작은 x = 1이고 prompt가 가리키는 정답은 0입니다. 세 경로가 같은 step마다 함께 내려옵니다. 표의 칸은 "합친 속도 → 도착한 x"입니다. 한 칸짜리 설명용 계산이며 실제 모델의 속도가 아닙니다.',
    aria: '값 1에서 시작해 guidance 세기 0, 1, 2에 따라 서로 다른 방향으로 내려가는 세 경로',
    opts: [],
    first: 4,
  },
};

function describe(mode, sim, cur) {
  if (mode === 'steps') {
    const r = sim.rows[cur - 1];
    if (cur === 0) return '시작: 잡음에서 뽑은 값 0.2입니다. 정답이 0과 1 둘이라, 지금은 어느 쪽으로 갈지 정해지지 않았습니다.';
    let t = `step ${cur}: ${f3(r.from)} + ${f3(sim.h)} × (${f3(r.v)}) = ${f3(r.to)}.`;
    if (cur === sim.N) {
      const d = nearest(r.to);
      t += d < 0.005 ? ' 정답 1에 도착했습니다.' : ` 마지막 step이 끝났습니다. 가장 가까운 정답까지 ${f3(d)}가 남아, 아직 어느 쪽 정답도 아닌 흐릿한 값입니다.`;
    }
    return t;
  }
  if (cur === 0) return '시작: 세 경로가 x = 1에서 같이 출발합니다. 세기 0은 무조건 속도만, 세기 1은 조건 속도만, 세기 2는 두 속도의 차이를 두 배로 키워 씁니다.';
  const r = sim[2].rows[cur - 1];
  let t = `step ${cur}, 세기 2: 무조건 속도 ${f3(r.u)}, 조건 속도 ${f3(r.c)}. ${f3(r.u)} + 2 × (${f3(r.c)} − (${f3(r.u)})) = ${f3(r.v)}. 그래서 ${f3(r.from)} + ${f3(sim[2].h)} × (${f3(r.v)}) = ${f3(r.to)}.`;
  if (cur === 1) t += ' 본문의 −1.5이고, 한 step 뒤 0.625입니다.';
  if (cur === 3) t += ' 0을 넘어 −0.13까지 지나쳤습니다.';
  if (cur === 4) t += ` 4 step 뒤 세기 0은 ${f3(sim[0].xs[4])}로 prompt를 무시해 다른 정답 쪽에, 세기 1은 ${f3(sim[1].xs[4])}으로 prompt가 가리키는 0에, 세기 2는 ${f3(r.to)}로 속도가 반대로 꺾이며 0으로 되돌아와 끝났습니다.`;
  return t;
}

const STEP_MS = 1300;

export default function DiffusionStepsAnim({mode = 'steps'}) {
  const m = MODES[mode] ? mode : 'steps';
  const cfg = MODES[m];
  const [opt, setOpt] = useState(cfg.first);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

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

  // step 수 8 이상이면 step 사이 간격을 줄여 한 바퀴가 너무 길지 않게 한다.
  const N = m === 'steps' ? opt : 4;
  const stepMs = N >= 8 ? 700 : STEP_MS;
  const last = N;

  useEffect(() => {
    if (!playing) return undefined;
    // 끝에서 두 칸 쉬었다가 처음으로 돌아간다.
    const id = setInterval(() => setI((k) => (k >= last + 2 ? 0 : k + 1)), stepMs);
    return () => clearInterval(id);
  }, [playing, last, stepMs]);

  // 경로 계산. guidance는 세 경로를 항상 같은 굵기로 함께 그린다. 세기 1이 세기 2의 끝과 거의 겹치므로 점 크기를 달리한다.
  let sim;
  let paths;
  if (m === 'steps') {
    sim = simulate(N, 0.2, 0);
    paths = [{key: 'p', sim, color: 'var(--va)', r: 7}];
  } else {
    sim = {0: simulate(4, 1, 0), 1: simulate(4, 1, 1), 2: simulate(4, 1, 2)};
    const R_DOT = {0: 7, 1: 8.5, 2: 5.5};
    paths = [0, 1, 2].map((w) => ({key: `w${w}`, sim: sim[w], color: GUIDE_COLOR[w], r: R_DOT[w]}));
  }
  const cur = Math.min(i, last);
  const x = paths[0].sim.xs[cur];
  const ms = Math.round(stepMs * 0.6);
  const choose = (id) => {
    setOpt(id);
    setI(0);
  };
  const dotR = N >= 8 ? 2.6 : 3.6;

  return (
    <Viz title={cfg.title} caption={cfg.caption}>
      {cfg.opts.length ? (
        <Controls>
          {cfg.opts.map((o) => (
            <Btn key={o.id} on={opt === o.id} onClick={() => choose(o.id)}>{o.label}</Btn>
          ))}
        </Controls>
      ) : null}
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => setI(0)}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, cur - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, cur + 1)); }}>Next</Btn>
        <span className={s.ts}>{cur} / {last}step</span>
      </Controls>
      {m === 'guidance' ? (
        <div className={s.legend}>
          {[0, 1, 2].map((w) => (
            <span key={w}><i style={{background: GUIDE_COLOR[w]}} />{GUIDE_NAME[w]}</span>
          ))}
        </div>
      ) : null}
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 520}} role="img" aria-label={cfg.aria}>
        <style>{'@keyframes dsDraw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}'}</style>
        {/* step마다 한 줄 */}
        {Array.from({length: N + 1}, (_, k) => (
          <line key={`row${k}`} x1={L} y1={py(k, N)} x2={R} y2={py(k, N)} stroke="var(--ifm-color-emphasis-200)" strokeWidth={k === cur ? 2 : 1} />
        ))}
        {/* 정답 선 */}
        <line x1={px(0)} y1={T} x2={px(0)} y2={B} stroke="var(--vok)" strokeWidth={2} strokeDasharray="5 4" />
        <line x1={px(1)} y1={T} x2={px(1)} y2={B} stroke="var(--vok)" strokeWidth={2} strokeDasharray="5 4" />
        {m === 'steps' ? <line x1={px(0.5)} y1={T} x2={px(0.5)} y2={B} stroke="var(--vbad)" strokeWidth={1.5} strokeDasharray="2 4" /> : null}
        {/* 시작/도착 라벨 */}
        <g {...tipProps('맨 위 줄은 step을 시작하기 전입니다. 무작위로 뽑은 값(잡음)에서 출발합니다.')}>
          <rect x={0} y={T - 14} width={L - 4} height={30} fill="none" pointerEvents="all" />
          <text x={L - 8} y={T - 2} textAnchor="end" className={s.ts}>시작</text>
          <text x={L - 8} y={T + 12} textAnchor="end" className={s.ts}>(잡음)</text>
          <TipMark x={L - 8} y={T - 2} text="시작" size={11.5} anchor="end" />
          <TipMark x={L - 8} y={T + 12} text="(잡음)" size={11.5} anchor="end" />
        </g>
        <g {...tipProps(`맨 아래 줄은 마지막 step이 끝난 뒤입니다. step이 ${N}번이라 위에서 ${N}줄 내려온 자리이고, 데이터(이미지의 한 칸 값)에 도착하는 곳입니다.`)}>
          <rect x={0} y={B - 14} width={L - 4} height={30} fill="none" pointerEvents="all" />
          <text x={L - 8} y={B - 2} textAnchor="end" className={s.ts}>도착</text>
          <text x={L - 8} y={B + 12} textAnchor="end" className={s.ts}>(데이터)</text>
          <TipMark x={L - 8} y={B - 2} text="도착" size={11.5} anchor="end" />
          <TipMark x={L - 8} y={B + 12} text="(데이터)" size={11.5} anchor="end" />
        </g>
        {/* 가로 눈금 */}
        {[0, 0.5, 1].map((v) => (
          <text key={`tick${v}`} x={px(v)} y={B + 18} textAnchor="middle" className={s.ts}>{v}</text>
        ))}
        <g {...tipProps(m === 'guidance' ? 'prompt가 "오른쪽 고양이"일 때 맞는 정답입니다. 한 칸의 값으로 줄이면 0입니다.' : '정답 두 개 가운데 하나입니다. 값 0은 오른쪽 고양이이고 1은 왼쪽 고양이입니다. prompt가 없어서 둘 다 맞습니다.')}>
          <rect x={px(0) - 38} y={B + 20} width={76} height={18} fill="none" pointerEvents="all" />
          <text x={px(0)} y={B + 34} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>{m === 'guidance' ? 'prompt의 정답' : '정답'}</text>
          <TipMark x={px(0)} y={B + 34} text={m === 'guidance' ? 'prompt의 정답' : '정답'} size={11.5} bold />
        </g>
        <g {...tipProps(m === 'guidance' ? 'prompt가 가리키지 않는 다른 정답(왼쪽 고양이)입니다. 값은 1입니다. 세기 0 경로는 prompt를 무시해서 이쪽으로 갑니다.' : '정답 두 개 가운데 하나입니다. 값 1은 왼쪽 고양이이고 0은 오른쪽 고양이입니다. prompt가 없어서 둘 다 맞습니다.')}>
          <rect x={px(1) - 38} y={B + 20} width={76} height={18} fill="none" pointerEvents="all" />
          <text x={px(1)} y={B + 34} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>{m === 'guidance' ? '다른 정답' : '정답'}</text>
          <TipMark x={px(1)} y={B + 34} text={m === 'guidance' ? '다른 정답' : '정답'} size={11.5} bold />
        </g>
        {m === 'steps' ? (
          <g {...tipProps('두 정답 0과 1의 평균 0.5입니다. 한 step으로 건너뛰면 이 값에 떨어져 두 고양이가 겹친 흐릿한 그림이 됩니다.')}>
            <rect x={px(0.5) - 38} y={B + 20} width={76} height={18} fill="none" pointerEvents="all" />
            <text x={px(0.5)} y={B + 34} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>평균(흐릿)</text>
            <TipMark x={px(0.5)} y={B + 34} text="평균(흐릿)" size={11.5} bold />
          </g>
        ) : null}

        {/* 경로: 지난 구간은 선과 점, 이번 step은 그려지는 선 */}
        {paths.map((p) => {
          const xs = p.sim.xs;
          const done = xs.slice(0, cur).map((v, k) => [px(v), py(k, N)]);
          const here = [px(xs[cur]), py(cur, N)];
          const prev = done.length ? done[done.length - 1] : null;
          const len = prev ? Math.hypot(here[0] - prev[0], here[1] - prev[1]) : 0;
          const sw = m === 'steps' ? 3 : 2.4;
          return (
            <g key={p.key}>
              {done.length > 1 ? <polyline points={done.map((q) => q.join(',')).join(' ')} fill="none" stroke={p.color} strokeWidth={sw} /> : null}
              {done.map((q, k) => (
                <circle key={`d${k}`} cx={q[0]} cy={q[1]} r={m === 'steps' ? dotR : 2.8} fill={p.color} />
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
                  style={still ? {} : {strokeDasharray: len + 0.5, strokeDashoffset: 0, '--len': len + 0.5, animation: `dsDraw ${ms}ms ease-out`}}
                />
              ) : null}
              <g {...tipProps(m === 'steps' ? `지금 값 x = ${dec(xs[cur])}인 점입니다. step마다 한 줄씩 내려가며 값이 바뀝니다.` : `${GUIDE_NAME[p.key.slice(1)]} 경로의 지금 값 ${dec(xs[cur])}입니다. 세 경로가 같은 step마다 함께 내려옵니다.`)}>
                <g style={{transform: `translate(${here[0]}px, ${here[1]}px)`, transition: still ? 'none' : `transform ${ms}ms ease-out`}}>
                  <circle r={p.r} fill={p.color} stroke="var(--ifm-background-surface-color)" strokeWidth={2} />
                </g>
              </g>
            </g>
          );
        })}
      </svg>
      {tipLayer}
      </div>
      {m === 'steps' ? (
        <Stats>
          <Stat label="step" value={`${cur} / ${last}`} />
          <Stat label="지금 값 x" value={dec(x)} />
          <Stat label="정답까지 거리" value={dec(nearest(x))} tone={cur === last ? (nearest(x) < 0.005 ? 'good' : 'bad') : undefined} />
        </Stats>
      ) : (
        <Stats>
          {[0, 1, 2].map((w) => (
            <Stat key={w} label={`세기 ${w}의 x`} value={dec(sim[w].xs[cur])} />
          ))}
        </Stats>
      )}

      {m === 'steps' ? (
        <table className={s.grid}>
          <thead>
            <tr><th>step 수</th><th>보폭</th><th>도착한 값</th><th>정답까지 거리</th></tr>
          </thead>
          <tbody>
            {[1, 2, 4, 8, 16].map((n) => {
              const sm = simulate(n, 0.2, 0);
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
      ) : (
        <table className={s.grid}>
          <thead>
            <tr><th>step</th><th>세기 0</th><th>세기 1</th><th>세기 2</th></tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4].map((k) => (
              <tr key={k}>
                <td className={cur === k ? s.cellOn : undefined}>{k}</td>
                {[0, 1, 2].map((w) => {
                  const r = sim[w].rows[k - 1];
                  return <td key={w} className={cur === k ? s.cellOn : undefined}>{`${dec(r.v)} → ${dec(r.to)}`}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Note>{describe(m, sim, cur)}</Note>
    </Viz>
  );
}
