import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// query와 key를 위치에 비례해 돌리면 내적(점수)에 두 위치의 차이만 남는 것을 화살표로 보여 준다.
// 두 벡터는 본문 예처럼 위치 0에서 모두 (1, 0)이고, 짝 0(theta = 1 rad)과 짝 1(theta = 0.1 rad)을 나란히 둔다.

const MAXP = 150;
const START = {m: 2, n: 5};
const PAIRS = [
  {id: 0, theta: 1, name: '짝 0', hint: '빠른 쪽'},
  {id: 1, theta: 0.1, name: '짝 1', hint: '10배 느린 쪽'},
];
const DEG = 180 / Math.PI;

const W = 520;
const H = 326;
const R = 88;
const CY = 135;
const PW = 250;
const CX = [125, 395];

const norm180 = (x) => ((((x + 180) % 360) + 360) % 360) - 180;
const rad = (d) => (d * Math.PI) / 180;
const f1 = (x) => fmt(x, 1);

function pairState(theta, m, n) {
  const td = theta * DEG;
  const aq = m * td;
  const ak = n * td;
  const q = [Math.cos(rad(aq)), Math.sin(rad(aq))];
  const k = [Math.cos(rad(ak)), Math.sin(rad(ak))];
  return {td, aq, ak, between: (n - m) * td, score: q[0] * k[0] + q[1] * k[1]};
}

function Arrow({deg, color, width, label, anim, dashed, opacity = 1, tip}) {
  const tr = anim ? 'transform 480ms ease' : 'none';
  return (
    <g style={{opacity}}>
      <g style={{transform: `rotate(${-deg}deg)`, transition: tr}}>
        <line x1={0} y1={0} x2={R - 8} y2={0} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? '4 3' : undefined} />
        <polygon points={`${R},0 ${R - 11},-5.5 ${R - 11},5.5`} fill={color} />
        {tip ? <line x1={0} y1={0} x2={R} y2={0} stroke="transparent" strokeWidth={16} pointerEvents="stroke" {...tip} /> : null}
        {label ? (
          <g transform={`translate(${R + 11} 0)`}>
            <g style={{transform: `rotate(${deg}deg)`, transition: tr}}>
              <text x={0} y={4.5} textAnchor="middle" className={s.t} style={{fill: color, fontWeight: 700}}>{label}</text>
            </g>
          </g>
        ) : null}
      </g>
    </g>
  );
}

function Panel({pair, i, m, n, ghost, anim, tipProps}) {
  const p = pairState(pair.theta, m, n);
  const g = ghost ? pairState(pair.theta, ghost.m, ghost.n) : null;
  const d = norm180(p.ak - p.aq);
  const pt = (a, r) => [r * Math.cos(rad(a)), -r * Math.sin(rad(a))];
  const [x0, y0] = pt(p.aq, 38);
  const [x1, y1] = pt(p.ak, 38);
  const wedge = `M0 0 L${x0} ${y0} A38 38 0 0 ${d > 0 ? 0 : 1} ${x1} ${y1} Z`;
  const x = i === 0 ? 0 : W - PW;
  const gap = n - m;
  return (
    <g>
      <g {...tipProps(`${pair.name}: 벡터의 칸을 둘씩 묶은 짝 중 하나입니다. 짝마다 도는 속도가 달라서, 이 짝은 위치가 1 늘 때 ${f1(p.td)}°씩 돕니다.`)}>
        <rect x={x + 30} y={2} width={PW - 60} height={18} fill="transparent" pointerEvents="all" />
        <text x={x + PW / 2} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{pair.name} ({pair.hint})</text>
        <TipMark x={x + PW / 2} y={16} text={`${pair.name} (${pair.hint})`} bold />
      </g>
      <g {...tipProps(`θ(세타)는 위치가 1 늘 때 도는 각도입니다. rad은 각도 단위로 1 rad은 약 57.3°라서, θ = ${pair.theta} rad이면 위치당 ${f1(p.td)}°입니다.`)}>
        <rect x={x + 20} y={22} width={PW - 40} height={16} fill="transparent" pointerEvents="all" />
        <text x={x + PW / 2} y={34} textAnchor="middle" className={s.ts}>θ = {pair.theta} rad, 위치당 {f1(p.td)}° 회전</text>
        <TipMark x={x + PW / 2} y={34} text={`θ = ${pair.theta} rad, 위치당 ${f1(p.td)}° 회전`} size={11.5} dy={2.5} />
      </g>
      <g transform={`translate(${CX[i]} ${CY})`}>
        <circle cx={0} cy={0} r={R} fill="none" stroke="var(--vgrid)" pointerEvents="all" {...tipProps('한 짝(칸 두 개)의 벡터를 2차원 평면에 그린 것입니다. 길이가 1이라 원 위에 놓이고, 위치가 커질수록 반시계 방향으로 돕니다.')} />
        <line x1={0} y1={0} x2={R} y2={0} stroke="var(--ifm-color-emphasis-400)" strokeDasharray="3 3" />
        <line x1={0} y1={0} x2={R} y2={0} stroke="transparent" strokeWidth={14} pointerEvents="stroke" {...tipProps('위치 0일 때의 방향입니다. q와 k는 모두 여기에서 출발해 위치에 비례하는 각도만큼 돕니다.')} />
        <g {...tipProps('위치 0일 때의 방향입니다. q와 k는 모두 여기에서 출발해 위치에 비례하는 각도만큼 돕니다.')}>
          <rect x={R - 38} y={4} width={40} height={16} fill="transparent" pointerEvents="all" />
          <text x={R - 2} y={16} textAnchor="end" className={s.ts}>위치 0</text>
          <TipMark x={R - 2} y={16} text="위치 0" size={11.5} anchor="end" dy={2.5} />
        </g>
        {Math.abs(d) > 0.5 ? <path d={wedge} fill="color-mix(in srgb, var(--vok) 30%, transparent)" stroke="var(--vok)" strokeWidth={1.5} pointerEvents="all" {...tipProps(`q와 k 사이 각도 (n−m)θ = ${f1(p.between)}°입니다. 점수는 이 각도의 cos이고, 위치 자체는 들어가지 않습니다.`)} /> : null}
        {g ? <Arrow deg={g.aq} color="var(--va)" width={3} anim={false} dashed opacity={0.4} /> : null}
        {g ? <Arrow deg={g.ak} color="var(--vb)" width={2} anim={false} dashed opacity={0.45} /> : null}
        <Arrow deg={p.aq} color="var(--va)" width={5} label="q" anim={anim} tip={tipProps(`q: 위치 ${m}에 있는 token의 query입니다. 위치 0 방향에서 mθ = ${m} × ${f1(p.td)}° = ${f1(p.aq)}°만큼 돌았습니다.`)} />
        <Arrow deg={p.ak} color="var(--vb)" width={2.5} label="k" anim={anim} tip={tipProps(`k: 위치 ${n}에 있는 token의 key입니다. 위치 0 방향에서 nθ = ${n} × ${f1(p.td)}° = ${f1(p.ak)}°만큼 돌았습니다.`)} />
        <circle cx={0} cy={0} r={3} fill="var(--ifm-color-emphasis-700)" />
      </g>
      <g {...tipProps('query가 위치 0 방향에서 돈 각도입니다. query의 위치 m에 위치당 각도 θ를 곱한 값입니다.')}>
        <rect x={x + 2} y={CY + R + 14} width={PW - 8} height={18} fill="transparent" pointerEvents="all" />
        <text x={x + 6} y={CY + R + 28} className={s.ts}>
          <tspan style={{fill: 'var(--va)', fontWeight: 700}}>q</tspan> mθ = {m} × {f1(p.td)}° = {f1(p.aq)}°
        </text>
      </g>
      <g {...tipProps('key가 위치 0 방향에서 돈 각도입니다. key의 위치 n에 위치당 각도 θ를 곱한 값입니다.')}>
        <rect x={x + 2} y={CY + R + 32} width={PW - 8} height={18} fill="transparent" pointerEvents="all" />
        <text x={x + 6} y={CY + R + 46} className={s.ts}>
          <tspan style={{fill: 'var(--vb)', fontWeight: 700}}>k</tspan> nθ = {n} × {f1(p.td)}° = {f1(p.ak)}°
        </text>
      </g>
      <g {...tipProps('두 화살표 사이 각도입니다. 위치의 차이 n−m에 θ를 곱한 값이고, 절대 위치 m과 n은 남지 않습니다.')}>
        <rect x={x + 2} y={CY + R + 50} width={PW - 8} height={18} fill="transparent" pointerEvents="all" />
        <text x={x + 6} y={CY + R + 64} className={s.ts}>
          <tspan style={{fill: 'var(--vok)', fontWeight: 700}}>사이</tspan> (n−m)θ = {gap} × {f1(p.td)}° = {f1(p.between)}°
        </text>
      </g>
      <g {...tipProps('query와 key 두 벡터의 내적(같은 위치끼리 곱해 더한 값)입니다. 두 벡터의 길이가 1이라 사이 각도의 cos와 같습니다. 실제 모델은 이런 짝 여러 개의 값을 더해 점수를 냅니다.')}>
        <rect x={x + 2} y={CY + R + 70} width={PW - 8} height={20} fill="transparent" pointerEvents="all" />
        <text x={x + 6} y={CY + R + 84} className={s.t} style={{fontWeight: 700}}>
          점수 q·k = {fmt(p.score, 3)}
        </text>
        <TipMark x={x + 6} y={CY + R + 84} text="점수 q·k" bold anchor="start" />
      </g>
    </g>
  );
}

export default function RopeRotation() {
  const [st, setSt] = useState({...START, ghost: null, kind: 'init', d: 0, g: 0, before: null});
  const [anim, setAnim] = useState(true);
  const {tipProps, tipLayer} = useSvgTip();

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setAnim(!reduce);
  }, []);

  const scoresOf = (m, n) => PAIRS.map((p) => pairState(p.theta, m, n).score);
  const now = scoresOf(st.m, st.n);
  const gap = st.n - st.m;

  const move = (kind, m, n, extra) => {
    if (m < 0 || n < 0 || m > MAXP || n > MAXP) return;
    setSt({m, n, ghost: kind === 'shift' ? {m: st.m, n: st.n} : null, kind, d: 0, g: 0, before: scoresOf(st.m, st.n), ...extra});
  };
  const setGap = (g) => {
    let m = st.m;
    let n = m + g;
    if (n > MAXP) {
      n = MAXP;
      m = MAXP - g;
    }
    move('gap', m, n, {g});
  };

  let note;
  if (st.kind === 'init') {
    note = `처음에는 query 위치 m = ${st.m}, key 위치 n = ${st.n}입니다. 두 화살표는 위치 0에서 (1, 0) 방향으로 같이 출발해서 각자 mθ, nθ만큼 돌아 있습니다. 초록 부채꼴이 둘 사이의 각도 (n−m)θ이고 점수는 이 각도의 cos입니다. 둘 다 +3을 눌러 보세요.`;
  } else if (st.kind === 'shift') {
    const same = PAIRS.every((_, i) => fmt(now[i], 3) === fmt(st.before[i], 3));
    note = `(m, n)이 (${st.ghost.m}, ${st.ghost.n})에서 (${st.m}, ${st.n})로 둘 다 ${st.d > 0 ? '+' : '−'}${Math.abs(st.d)} 움직였습니다. 점선 화살표가 이동 전 자리이고, 두 화살표는 각자 크게 돌았지만 사이 각도 (n−m)θ는 그대로입니다. 점수는 짝 0이 ${fmt(st.before[0], 3)}에서 ${fmt(now[0], 3)}, 짝 1이 ${fmt(st.before[1], 3)}에서 ${fmt(now[1], 3)}로 ${same ? '변하지 않았습니다' : '거의 같습니다'}.`;
  } else if (st.kind === 'gap') {
    note = `간격 n − m = ${st.g}입니다. 짝 0은 사이 각도가 ${f1(pairState(PAIRS[0].theta, st.m, st.n).between)}°라 점수 ${fmt(now[0], 3)}이고, 10배 느린 짝 1은 ${f1(pairState(PAIRS[1].theta, st.m, st.n).between)}°라 점수 ${fmt(now[1], 3)}입니다. 간격 1, 10, 100을 차례로 눌러 두 점수가 거리를 얼마나 다르게 구분하는지 비교해 보세요.`;
  } else {
    note = `${st.kind === 'm' ? 'query' : 'key'}만 움직이면 사이 각도 (n−m)θ가 바뀝니다. 간격이 ${gap}이 되어 점수가 짝 0 ${fmt(now[0], 3)}, 짝 1 ${fmt(now[1], 3)}으로 달라졌습니다. 둘 다 움직이는 버튼과 비교해 보세요.`;
  }

  return (
    <Viz
      title="위치만큼 돌린 query와 key의 점수"
      caption="query q(파랑)와 key k(주황)의 한 짝(2차원)이 위치 0의 (1, 0)에서 출발해 각자 위치에 비례하는 각도만큼 돕니다. 두 화살표 사이의 초록 부채꼴이 점수를 정합니다. query와 key를 따로 움직이면 점수가 바뀌고, 둘 다 같은 양 움직이면 바뀌지 않는지 눌러서 확인해 보세요."
    >
      <Controls>
        <span className={s.ts}>query 위치 m</span>
        <Btn onClick={() => move('m', st.m - 1, st.n)}>m −1</Btn>
        <Btn onClick={() => move('m', st.m + 1, st.n)}>m +1</Btn>
        <span className={s.ts}>key 위치 n</span>
        <Btn onClick={() => move('n', st.m, st.n - 1)}>n −1</Btn>
        <Btn onClick={() => move('n', st.m, st.n + 1)}>n +1</Btn>
      </Controls>
      <Controls>
        <Btn onClick={() => move('shift', st.m - 3, st.n - 3, {d: -3})}>둘 다 −3</Btn>
        <Btn onClick={() => move('shift', st.m + 3, st.n + 3, {d: 3})}>둘 다 +3</Btn>
        <span className={s.ts}>간격 n − m을</span>
        {[1, 10, 100].map((g) => (
          <Btn key={g} on={st.kind === 'gap' && st.g === g} onClick={() => setGap(g)}>{g}로</Btn>
        ))}
        <Btn onClick={() => setSt({...START, ghost: null, kind: 'init', d: 0, g: 0, before: null})}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
        {/* Viz가 폭이 넓은 svg의 바로 바깥 상자에 가로 스크롤을 걸므로, 설명 상자가 잘리지 않게 svg를 한 겹 더 감싼다 */}
        <div>
          <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="query와 key를 각자 위치에 비례해 돌린 두 화살표와 그 사이 각도를 짝 0과 짝 1에서 나란히 보여 주는 그림">
            {PAIRS.map((p, i) => (
              <Panel key={p.id} pair={p} i={i} m={st.m} n={st.n} ghost={st.ghost} anim={anim} tipProps={tipProps} />
            ))}
          </svg>
        </div>
        {tipLayer}
      </div>
      <Stats>
        <Stat label="위치 (m, n)" value={`(${st.m}, ${st.n})`} />
        <Stat label="간격 n − m" value={String(gap)} />
        <Stat label="짝 0 점수" value={fmt(now[0], 3)} />
        <Stat label="짝 1 점수" value={fmt(now[1], 3)} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
