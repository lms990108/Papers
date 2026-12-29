import React, {useEffect, useMemo, useState} from 'react';
import {Viz, Controls, Slider, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

const DATA = [
  {x: -1.2, y: 0},
  {x: -0.8, y: 0},
  {x: 0.8, y: 1},
  {x: 1.2, y: 1},
];
const EPS = 0.05;
const STEPS = 3000;

function dists(P, x) {
  const z = P[0] * x;
  return [(z - P[1]) ** 2, (z - P[2]) ** 2];
}

export function loss(P, disc) {
  let t = 0;
  DATA.forEach(({x, y}) => {
    const d = dists(P, x);
    t += d[y];
    if (disc) t += Math.log(Math.exp(-d[0]) + Math.exp(-d[1]));
  });
  return t / DATA.length;
}

export function gap(P) {
  let t = 0;
  DATA.forEach(({x}) => {
    const d = dists(P, x);
    t += Math.abs(d[0] - d[1]);
  });
  return t / DATA.length;
}

// 해석적 기울기. 원문은 수치 미분을 쓰지만 같은 값이 나옵니다.
function grad(P, disc) {
  const g = [0, 0, 0];
  DATA.forEach(({x, y}) => {
    const d = dists(P, x);
    const e0 = Math.exp(-d[0]);
    const e1 = Math.exp(-d[1]);
    const w = [e0 / (e0 + e1), e1 / (e0 + e1)];
    const z = P[0] * x;
    for (let c = 0; c < 2; c += 1) {
      const dl = (c === y ? 1 : 0) - (disc ? w[c] : 0);
      const dz = 2 * (z - P[1 + c]);
      g[0] += dl * dz * x;
      g[1 + c] += dl * -dz;
    }
  });
  return g.map((v) => v / DATA.length);
}

export function simulate(disc) {
  let P = [1, -0.5, 0.5];
  const out = [P];
  for (let i = 0; i < STEPS; i += 1) {
    const g = grad(P, disc);
    P = P.map((p, k) => p - EPS * g[k]);
    out.push(P);
  }
  return out;
}

// 폭 440으로 설계해 휴대폰에서도 가로로 밀지 않고 3과 8 양쪽이 한 화면에 들어옵니다.
const VW = 440;
const px = (v) => VW / 2 + v * 80;

const TIP_TITLE = {
  bad: '정답 벌점만 줄이는 쪽입니다. 정답 클래스의 벌점 하나만 오차로 쓰기 때문에 오답에서 멀어질 이유가 없고, 입력을 지워 모든 점이 한곳으로 모여도 오차가 0이 됩니다.',
  good: '정답 벌점에 모든 클래스를 합친 항 log(e^(-d₃) + e^(-d₈))을 같이 쓰는 쪽입니다. 오답에 가까워지면 이 항이 커지므로 오차를 줄이려면 오답에서도 멀어져야 합니다.',
};

function Axis({P, title, tone}) {
  const col = tone === 'bad' ? 'var(--vbad)' : 'var(--vok)';
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <div className={s.tipWrap}>
    <svg viewBox={`0 0 ${VW} 112`} className={s.svg} role="img" aria-label={`${title}: 입력을 a배 한 위치와 두 기준점 p0, p1`}>
      <g {...tipProps(TIP_TITLE[tone])}>
        <text x="8" y="16" className={s.t} fontWeight="600" style={{fill: col}}>{title}</text>
        <TipMark x={8} y={16} text={title} bold anchor="start" />
      </g>
      <line x1="20" x2={VW - 20} y1="62" y2="62" stroke="var(--ifm-color-emphasis-400)" />
      <line x1={px(0)} x2={px(0)} y1="52" y2="72" stroke="var(--ifm-color-emphasis-400)" />
      {DATA.map((d, i) => (
        <g key={i} {...tipProps(`${d.y ? 8 : 3} 그림의 입력 ${d.x}에 a = ${fmt(P[0], 2)}를 곱한 위치(${fmt(P[0] * d.x, 2)})입니다. 앞층이 입력을 얼마나 키우거나 줄이는지 a가 정합니다. a가 0에 가까우면 모든 점이 가운데로 모입니다.`)}>
          <circle cx={px(P[0] * d.x)} cy={62 - (i % 2) * 14} r="8" fill="var(--ifm-background-surface-color)" stroke={d.y ? 'var(--vb)' : 'var(--va)'} strokeWidth="2" />
          <text x={px(P[0] * d.x)} y={66 - (i % 2) * 14} textAnchor="middle" className={s.t} fontSize="11" style={{pointerEvents: 'none'}}>{d.y ? 8 : 3}</text>
        </g>
      ))}
      {[1, 2].map((k) => (
        <g key={k} {...tipProps(k === 1 ? `3의 기준점입니다(지금 ${fmt(P[1], 2)}). 입력을 a배 한 위치가 이 점에 가까울수록 3의 벌점 d₃(거리의 제곱)가 작습니다.` : `8의 기준점입니다(지금 ${fmt(P[2], 2)}). 입력을 a배 한 위치가 이 점에 가까울수록 8의 벌점 d₈이 작습니다.`)}>
          <polygon points={`${px(P[k])},78 ${px(P[k]) - 7},92 ${px(P[k]) + 7},92`} fill={k === 1 ? 'var(--va)' : 'var(--vb)'} />
          <text x={px(P[k]) + (k === 1 ? -9 : 9)} y="106" textAnchor={k === 1 ? 'end' : 'start'} className={s.ts}>{k === 1 ? 'p0(3)' : 'p1(8)'}</text>
          <TipMark x={px(P[k]) + (k === 1 ? -9 : 9)} y={106} text={k === 1 ? 'p0(3)' : 'p1(8)'} size={11.5} anchor={k === 1 ? 'end' : 'start'} />
        </g>
      ))}
    </svg>
    {tipLayer}
    </div>
  );
}

function Curve({runs, step}) {
  const W = VW;
  const H = 130;
  const {tipProps, tipLayer} = useSvgTip();
  const top = Math.max(1, ...runs.map((r) => Math.max(...r.gaps)));
  const X = (i) => 40 + (i / STEPS) * (W - 60);
  const Y = (v) => H - 22 - (v / top) * (H - 40);
  const mk = (r) => r.gaps.filter((_, i) => i % 15 === 0 || i === STEPS).map((v, i) => `${i ? 'L' : 'M'}${X(i * 15).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const tipBad = `정답 벌점만 줄인 쪽의 곡선입니다. 두 거리의 차가 ${fmt(runs[0].gaps[step], 2)}이고 step이 늘수록 0에 가까워집니다. 3과 8을 거의 가르지 못한다는 뜻입니다.`;
  const tipGood = `정답 벌점에 전체 벌점을 같이 쓴 쪽의 곡선입니다. 두 거리의 차가 ${fmt(runs[1].gaps[step], 2)}이고 step이 늘수록 커집니다. 3과 8이 벌어진다는 뜻입니다.`;
  return (
    <div className={s.tipWrap}>
    <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="step 수에 따른 정답 거리와 오답 거리의 차">
      <line x1="40" x2={W - 20} y1={H - 22} y2={H - 22} stroke="var(--ifm-color-emphasis-400)" />
      <g {...tipProps('두 거리의 차입니다. 입력에서 정답 클래스의 기준점까지의 거리와 오답 클래스의 기준점까지의 거리의 차를 4개 점에서 평균 낸 값입니다. 클수록 3과 8을 잘 가른 것입니다.')}>
        <text x="6" y="14" className={s.ts}>두 거리의 차</text>
        <TipMark x={6} y={14} text="두 거리의 차" size={11.5} anchor="start" />
      </g>
      <g {...tipProps('가로축은 경사하강법의 step 수입니다. 오차를 줄이는 방향으로 한 단계씩 값을 고치며 0부터 3000까지 갑니다.')}>
        <text x={W - 20} y={H - 5} textAnchor="end" className={s.ts}>step 수 (0 ~ 3000)</text>
        <TipMark x={W - 20} y={H - 5} text="step 수 (0 ~ 3000)" size={11.5} anchor="end" />
      </g>
      <g {...tipProps(tipBad)}>
        <path d={mk(runs[0])} fill="none" stroke="var(--vbad)" strokeWidth="2.4" />
        <path d={mk(runs[0])} fill="none" stroke="transparent" strokeWidth="12" pointerEvents="stroke" />
      </g>
      <g {...tipProps(tipGood)}>
        <path d={mk(runs[1])} fill="none" stroke="var(--vok)" strokeWidth="2.4" />
        <path d={mk(runs[1])} fill="none" stroke="transparent" strokeWidth="12" pointerEvents="stroke" />
      </g>
      <g {...tipProps(`지금 보고 있는 step(${step} step)입니다. 슬라이더나 재생에 따라 움직이고, 위 두 그림도 이 step의 값을 보여 줍니다.`)}>
        <line x1={X(step)} x2={X(step)} y1="10" y2={H - 22} stroke="var(--ifm-color-emphasis-500)" strokeDasharray="3 3" />
        <line x1={X(step)} x2={X(step)} y1="10" y2={H - 22} stroke="transparent" strokeWidth="12" pointerEvents="stroke" />
      </g>
      <circle cx={X(step)} cy={Y(runs[0].gaps[step])} r="4" fill="var(--vbad)" />
      <circle cx={X(step)} cy={Y(runs[1].gaps[step])} r="4" fill="var(--vok)" />
      <g {...tipProps(tipBad)}>
        <text x="200" y={H - 30} className={s.ts} style={{fill: 'var(--vbad)'}}>정답 벌점만</text>
        <TipMark x={200} y={H - 30} text="정답 벌점만" size={11.5} anchor="start" />
      </g>
      <g {...tipProps(tipGood)}>
        <text x="170" y="44" className={s.ts} style={{fill: 'var(--vok)'}}>정답 - 전체</text>
        <TipMark x={170} y={44} text="정답 - 전체" size={11.5} anchor="start" />
      </g>
    </svg>
    {tipLayer}
    </div>
  );
}

export default function CollapseDemo() {
  const [step, setStep] = useState(0);
  const [play, setPlay] = useState(false);
  const runs = useMemo(
    () => [false, true].map((disc) => {
      const traj = simulate(disc);
      return {traj, gaps: traj.map(gap)};
    }),
    [],
  );

  // 0 step에서 시작해 자동 재생합니다. 움직임 줄이기 설정이면 멈춘 채로 둡니다.
  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setPlay(!reduce);
  }, []);

  useEffect(() => {
    if (!play) return undefined;
    if (step >= STEPS) {
      setPlay(false);
      return undefined;
    }
    const id = setTimeout(() => setStep((v) => Math.min(STEPS, v + 30)), 40);
    return () => clearTimeout(id);
  }, [play, step]);

  const names = ['정답 벌점만 줄이기', '정답 벌점 - 전체 벌점 줄이기'];
  const [P0, P1] = runs.map((r) => r.traj[step]);
  let note;
  if (step === 0) {
    note = '두 쪽이 같은 출발점입니다. 재생하면 위쪽 동그라미 4개는 한곳으로 모이고, 아래쪽은 3 쪽과 8 쪽으로 갈라지는지 보세요.';
  } else if (step >= STEPS) {
    note = `3000 step에서 정답 벌점만 쓴 쪽은 오차가 ${fmt(loss(P0, false), 4)}이지만 a가 0에 가깝고 두 기준점이 겹쳐 두 거리의 차가 ${fmt(gap(P0), 4)}입니다. 전체 벌점을 같이 쓴 쪽은 오차가 ${fmt(loss(P1, true), 4)}이면서 두 기준점이 벌어져 차가 ${fmt(gap(P1), 4)}입니다. 두 거리의 차가 3과 8을 가르는 정도입니다.`;
  } else {
    note = `${step} step입니다. 두 쪽 모두 오차는 줄어드는데, 두 거리의 차는 위쪽(${fmt(gap(P0), 2)})이 줄고 아래쪽(${fmt(gap(P1), 2)})이 늘어납니다.`;
  }
  return (
    <Viz
      title="두 오차를 같은 출발점에서 경사하강법으로 줄이기"
      caption="입력 x는 3이 -1.2, -0.8, 8이 0.8, 1.2입니다. 동그라미는 입력에 a를 곱한 위치(3은 파랑, 8은 주황)이고 삼각형은 두 기준점 p0, p1입니다. 출발은 a = 1, p0 = -0.5, p1 = 0.5이고 step 크기는 0.05이며 오차는 4개 점의 평균입니다. 자동으로 재생되고, 슬라이더로 원하는 step에 멈출 수 있습니다."
    >
      <Controls>
        <Slider label="step 수" min={0} max={STEPS} step={10} value={step} onChange={(v) => { setPlay(false); setStep(v); }} />
        <Btn on={play} onClick={() => { if (step >= STEPS) setStep(0); setPlay(!play); }}>{play ? '멈춤' : '재생'}</Btn>
        <Btn on={false} onClick={() => { setPlay(false); setStep(0); }}>처음으로</Btn>
      </Controls>
      {runs.map((r, k) => {
        const P = r.traj[step];
        const gp = gap(P);
        return (
          <div key={k} style={{marginBottom: 6}}>
            <Axis P={P} title={names[k]} tone={k === 0 ? 'bad' : 'good'} />
            <Stats>
              <Stat label="오차" value={fmt(loss(P, k === 1), 4)} />
              <Stat label="두 거리의 차" value={fmt(gp, 4)} tone={gp < 0.1 ? 'bad' : 'good'} />
            </Stats>
          </div>
        );
      })}
      <Curve runs={runs} step={step} />
      <Note>{note}</Note>
    </Viz>
  );
}
