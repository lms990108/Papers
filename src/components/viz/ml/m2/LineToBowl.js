import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from './TipLabel';
import {clamp, num} from './mlCore';

// 직선 하나(w, b)가 손실 지도 위의 점 하나라는 연결을 보여 준다.
// 본문의 리뷰 두 개: (좋다 1번, 별점 4), (좋다 2번, 별점 4).
// 직선을 본문의 세 직선 y = 3x, y = 2x + 1, y = x + 3 순으로 대 보고, 마지막에 두 점을 모두 지나는 y = 4로 간다.
//
// 좌표 설계 (두 그림 모두 viewBox 320 x 300, 그리는 칸은 가로 44~302, 세로 10~268)
//  왼쪽: x는 0~3, y는 -1~10. 눈금은 아래(y = 282)와 왼쪽(x = 38)에 둔다.
//  오른쪽: w는 -1~4, b는 -1~6. 위에서 볼 때 한 변이 258px인 정사각형(w 한 칸 51.6px, b 한 칸 36.9px).
//          입체로 볼 때는 같은 투영식으로 눕힌다. 높이는 손실의 제곱근(0.5와 2.5 같은 바닥 근처 차이가 보이도록).
//
// 손실 MSE(w, b) = ((w + b - 4)^2 + (2w + b - 4)^2) / 2 = 2.5 w^2 + 3 w (b - 4) + (b - 4)^2

const VW = 320;
const VH = 300;
const L = 44;
const R = 302;
const T = 10;
const B = 268;
const PS = R - L; // 258

const PTS = [{x: 1, t: 4}, {x: 2, t: 4}];
const STEPS = [
  {w: 3, b: 0, name: 'y = 3x'},
  {w: 2, b: 1, name: 'y = 2x + 1'},
  {w: 1, b: 3, name: 'y = x + 3'},
  {w: 0, b: 4, name: 'y = 4'},
];
const MAXSTEP = STEPS.length - 1;
const STEP_MS = 2400;

const mseOf = (w, b) => PTS.reduce((a, p) => a + (w * p.x + b - p.t) ** 2, 0) / PTS.length;
// 숫자 뒤의 '과/와' (마지막 자리의 받침 유무)
const wa = (n) => ('013678'.includes(String(n).slice(-1)) ? '과' : '와');
const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 3);

// 왼쪽 그림 좌표
const XMAX = 3;
const YMIN = -1;
const YMAX = 10;
const lx = (x) => L + (x / XMAX) * PS;
const ly = (y) => B - ((y - YMIN) / (YMAX - YMIN)) * (B - T);

// 오른쪽 손실 지도
const D1 = [-1, 4];
const D2 = [-1, 6];
const EMAX = mseOf(4, 6); // 68, 모서리의 손실
const NG = 20;
const ZH = 0.9;
const FLOOR = -0.08;
const LEVELS = [0.5, 1, 2.5, 5, 10, 20, 40];
const TILT = {yaw: 32, pitch: 38};
const TOP = {yaw: 0, pitch: 90};
const CX = L + PS / 2;
const hgt = (e) => Math.sqrt(e / EMAX) * ZH;
const inDomain = (w, b) => w >= D1[0] && w <= D1[1] && b >= D2[0] && b <= D2[1];
const world = (w, b, z) => ({x: (w - 1.5) / 5, y: (b - 2.5) / 7, z});

function project(p, yaw, pitch) {
  const th = (yaw * Math.PI) / 180;
  const ph = (pitch * Math.PI) / 180;
  const xr = p.x * Math.cos(th) - p.y * Math.sin(th);
  const yr = p.x * Math.sin(th) + p.y * Math.cos(th);
  const v = p.z * Math.cos(ph) + yr * Math.sin(ph);
  const d = yr * Math.cos(ph) - p.z * Math.sin(ph);
  const k = clamp((90 - pitch) / 52, 0, 1); // 0: 위에서, 1: 비스듬히
  const sc = PS - 100 * k;
  const cy = T + PS / 2 + 60 * k;
  return {X: CX + sc * xr, Y: cy - sc * v, d};
}

const halo = {paintOrder: 'stroke', stroke: 'var(--ifm-background-surface-color)', strokeWidth: 3, strokeLinejoin: 'round'};

const STORY = [
  '가장 틀린 직선에서 시작합니다. 이 점은 2.5 등고선 위에 있습니다.',
  'w가 3에서 2로 줄고 b가 0에서 1로 늘었습니다. 점이 한 고리 안쪽, 1 등고선으로 들어왔습니다.',
  'w가 1, b가 3입니다. 점이 0.5 등고선 위로 한 고리 더 안쪽입니다.',
  '이 직선은 두 리뷰를 모두 지나 오차가 0입니다. 지도의 가장 낮은 곳, 바닥입니다. 여기서는 w나 b를 어느 쪽으로 옮겨도 MSE가 커집니다.',
];

export default function LineToBowl() {
  const {tipProps, tipLayer} = useSvgTip();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [yaw, setYaw] = useState(TOP.yaw);
  const [pitch, setPitch] = useState(TOP.pitch);
  const [grabbing, setGrabbing] = useState(false);
  const drag = useRef(null);
  const anim = useRef(null);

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

  useEffect(() => () => {
    if (anim.current) cancelAnimationFrame(anim.current);
  }, []);

  const quads = useMemo(() => {
    const w1 = (i) => D1[0] + ((D1[1] - D1[0]) * i) / NG;
    const b1 = (j) => D2[0] + ((D2[1] - D2[0]) * j) / NG;
    const vert = [];
    for (let i = 0; i <= NG; i++) {
      vert.push([]);
      for (let j = 0; j <= NG; j++) vert[i].push(project(world(w1(i), b1(j), hgt(mseOf(w1(i), b1(j)))), yaw, pitch));
    }
    const out = [];
    for (let i = 0; i < NG; i++) {
      for (let j = 0; j < NG; j++) {
        const q = [vert[i][j], vert[i + 1][j], vert[i + 1][j + 1], vert[i][j + 1]];
        const e = mseOf((w1(i) + w1(i + 1)) / 2, (b1(j) + b1(j + 1)) / 2);
        out.push({q, d: (q[0].d + q[1].d + q[2].d + q[3].d) / 4, t: Math.min(1, e / EMAX)});
      }
    }
    return out.sort((a, b) => b.d - a.d);
  }, [yaw, pitch]);

  // 등고선: MSE = c 인 점들은 타원이다. w = 2 sqrt(c) cos t, b - 4 = sqrt(c) (sin t - 3 cos t)
  const contours = useMemo(() => {
    const segs = [];
    LEVELS.forEach((c) => {
      let run = [];
      for (let k = 0; k <= 160; k++) {
        const t = (k / 160) * 2 * Math.PI;
        const w = 2 * Math.sqrt(c) * Math.cos(t);
        const b = 4 + Math.sqrt(c) * (Math.sin(t) - 3 * Math.cos(t));
        if (inDomain(w, b)) {
          run.push(project(world(w, b, hgt(c) + 0.008), yaw, pitch));
        } else {
          if (run.length > 1) segs.push(run);
          run = [];
        }
      }
      if (run.length > 1) segs.push(run);
    });
    return segs;
  }, [yaw, pitch]);

  const P = (w, b, z) => project(world(w, b, z), yaw, pitch);
  const surf = (st) => P(st.w, st.b, hgt(mseOf(st.w, st.b)));
  const floorPt = (st) => P(st.w, st.b, FLOOR);
  const corners = [[D1[0], D2[0]], [D1[1], D2[0]], [D1[1], D2[1]], [D1[0], D2[1]]].map((c) => P(c[0], c[1], FLOOR));
  const axisW = P(D1[1] + 0.3, D2[0], FLOOR);
  const axisB = P(D1[0], D2[1] + 0.35, FLOOR);
  const top = pitch >= 89.5 && Math.abs(yaw) < 0.5;

  const onDown = (e) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    anim.current = null;
    drag.current = {x: e.clientX, y: e.clientY, yaw, pitch};
    setGrabbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* 지원하지 않는 환경 */
    }
  };
  const onMove = (e) => {
    if (!drag.current) return;
    setYaw(drag.current.yaw + (e.clientX - drag.current.x) * 0.5);
    setPitch(clamp(drag.current.pitch + (e.clientY - drag.current.y) * 0.4, 15, 90));
  };
  const onUp = () => {
    drag.current = null;
    setGrabbing(false);
  };
  const tiltTo = (target) => {
    if (anim.current) cancelAnimationFrame(anim.current);
    const y0 = yaw;
    const p0 = pitch;
    const t0 = performance.now();
    const run = (now) => {
      const r = Math.min(1, (now - t0) / 700);
      const e = r * r * (3 - 2 * r);
      setYaw(y0 + (target.yaw - y0) * e);
      setPitch(p0 + (target.pitch - p0) * e);
      anim.current = r < 1 ? requestAnimationFrame(run) : null;
    };
    anim.current = requestAnimationFrame(run);
  };

  const cur = STEPS[step];
  const rows = PTS.map((p) => {
    const y = cur.w * p.x + cur.b;
    return {...p, y, d: y - p.t, q: (y - p.t) ** 2};
  });
  const mse = mseOf(cur.w, cur.b);
  const shown = STEPS.slice(0, step + 1);
  const lineEnd = cur.w * XMAX + cur.b;

  const story =
    `${cur.name}: 두 리뷰의 예측이 ${num(rows[0].y)}${wa(num(rows[0].y))} ${num(rows[1].y)}, 정답은 둘 다 4라서 오차(예측 − 정답)가 ${sg(rows[0].d)}${wa(sg(rows[0].d))} ${sg(rows[1].d)}입니다. ` +
    `제곱하면 ${num(rows[0].q)}${wa(num(rows[0].q))} ${num(rows[1].q)}이고 평균 MSE는 ${num(mse)}입니다. ` +
    `지도에서는 이 직선이 (w, b) = (${cur.w}, ${cur.b}) 점 하나이고, 그 점의 높이가 MSE ${num(mse)}입니다. ${STORY[step]}`;

  return (
    <Viz
      title="직선 하나가 손실 지도의 점 하나"
      caption="왼쪽은 리뷰 두 개(검은 점)와 지금 대 본 직선(보라)이고, 빨간 선이 오차입니다. 오른쪽은 w와 b를 두 축으로 하고 직선마다 MSE를 잰 손실 지도입니다. 같은 MSE인 점을 이은 선이 등고선이고, 파랑이 낮은 곳, 주황이 높은 곳입니다. 보라 공이 지금 직선의 자리이고 점 옆의 숫자는 그 직선의 MSE입니다. 직선은 경사하강법이 아니라 본문의 직선을 차례로 대 본 것입니다. 입체로 보기를 누르면 같은 지도가 곡면이 되고, 끌어서 돌릴 수 있습니다(높이는 MSE의 제곱근입니다)."
    >
      <Controls>
        <span className={s.ts}>직선 고르기</span>
        {STEPS.map((st, i) => (
          <Btn key={st.name} on={step === i} onClick={() => { setPlaying(false); setStep(i); }}>{i + 1}. {st.name}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(MAXSTEP, step + 1)); }}>Next</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <Btn on={top} onClick={() => tiltTo(TOP)}>지도로 보기</Btn>
        <Btn on={pitch < 89.5} onClick={() => tiltTo(TILT)}>입체로 보기</Btn>
      </Controls>
      <div className={s.tipWrap} style={{display: 'flex', flexWrap: 'wrap', gap: '8px 12px'}}>
        <div style={{flex: '1 1 280px', minWidth: 0}}>
          <div className={s.stage} style={{textAlign: 'center', margin: '4px 0'}}>데이터와 직선: {cur.name}</div>
          <svg viewBox={`0 0 ${VW} ${VH}`} className={s.svg} style={{touchAction: 'pan-y'}} role="img" aria-label={`리뷰 두 개와 직선 ${cur.name}. 예측 ${num(rows[0].y)}과 ${num(rows[1].y)}, MSE ${num(mse)}`}>
            <clipPath id="lbLeftClip">
              <rect x={L} y={T} width={PS} height={B - T} />
            </clipPath>
            <rect x={L} y={T} width={PS} height={B - T} fill="none" stroke="var(--ifm-color-emphasis-400)" />
            {[0, 1, 2, 3].map((x) => (
              <g key={x}>
                <line x1={lx(x)} y1={T} x2={lx(x)} y2={B} stroke="var(--vgrid)" />
                <text x={lx(x)} y={B + 14} className={s.ts} textAnchor="middle">{x}</text>
              </g>
            ))}
            {[0, 2, 4, 6, 8, 10].map((y) => (
              <g key={y}>
                <line x1={L} y1={ly(y)} x2={R} y2={ly(y)} stroke="var(--vgrid)" />
                <text x={L - 6} y={ly(y) + 4} className={s.ts} textAnchor="end">{y}</text>
              </g>
            ))}
            <TipLabel x={R} y={B + 29} anchor="end" size={11.5} text="좋다 횟수 x" tip={tipProps('가로축입니다. 리뷰에 "좋다"가 나온 횟수입니다. 리뷰 두 개는 1번과 2번입니다.')} />
            <TipLabel x={L + 4} y={T + 13} anchor="start" size={11.5} text="별점" style={halo} tip={tipProps('세로축입니다. 정답 별점과 직선이 낸 예측 별점이 놓입니다.')} />
            <g clipPath="url(#lbLeftClip)">
              <line x1={lx(0)} y1={ly(cur.b)} x2={lx(XMAX)} y2={ly(lineEnd)} stroke="var(--vc)" strokeWidth={3.5} strokeLinecap="round" />
              <g {...tipProps(`지금 대 본 직선 ${cur.name}입니다. 오른쪽 지도에서는 (w, b) = (${cur.w}, ${cur.b}) 점 하나에 해당합니다.`)}>
                <line x1={lx(0)} y1={ly(cur.b)} x2={lx(XMAX)} y2={ly(lineEnd)} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
              </g>
            </g>
            {rows.map((r) => (
              <g key={r.x}>
                {r.d !== 0 ? (
                  <g {...tipProps(`오차 선입니다. x = ${r.x}: 예측 ${num(r.y)} - 정답 ${r.t} = ${sg(r.d)}이고, 제곱하면 ${num(r.q)}입니다.`)}>
                    <line x1={lx(r.x)} y1={ly(r.t)} x2={lx(r.x)} y2={ly(r.y)} stroke="var(--vbad)" strokeWidth={3} />
                    <line x1={lx(r.x)} y1={ly(r.t)} x2={lx(r.x)} y2={ly(r.y)} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                  </g>
                ) : null}
                <g {...tipProps(`직선이 낸 예측입니다. x = ${r.x}에서 ${num(r.y)}입니다.`)}>
                  <circle cx={lx(r.x)} cy={ly(r.y)} r={4} fill="var(--vc)" stroke="var(--ifm-background-surface-color)" strokeWidth={1.5} />
                  <circle cx={lx(r.x)} cy={ly(r.y)} r={9} fill="transparent" pointerEvents="all" />
                </g>
                <g {...tipProps(`정답 별점 ${r.t}인 리뷰입니다(좋다 ${r.x}번).`)}>
                  <circle cx={lx(r.x)} cy={ly(r.t)} r={5.5} fill="var(--ifm-font-color-base)" />
                  <circle cx={lx(r.x)} cy={ly(r.t)} r={10} fill="transparent" pointerEvents="all" />
                </g>
                <TipLabel x={lx(r.x) - 9} y={ly(r.t) - 9} anchor="end" size={11.5} text={`정답 ${r.t}`} style={halo} tip={tipProps(`좋다 ${r.x}번인 리뷰의 정답 별점은 ${r.t}입니다. 검은 점의 높이입니다.`)} />
                <TipLabel
                  x={lx(r.x) + 9}
                  y={r.d !== 0 ? ly((r.y + r.t) / 2) + 4 : ly(r.t) - 9}
                  anchor="start"
                  size={11.5}
                  text={`오차 ${r.d === 0 ? '0' : sg(r.d)}`}
                  style={{...halo, fill: 'var(--vbad)', fontWeight: 700}}
                  tip={tipProps('오차는 예측에서 정답을 뺀 값입니다. 양수이면 별점을 높게, 음수이면 낮게 맞혔다는 뜻입니다.')}
                />
              </g>
            ))}
          </svg>
        </div>
        <div style={{flex: '1 1 280px', minWidth: 0}}>
          <div className={s.stage} style={{textAlign: 'center', margin: '4px 0'}}>{pitch < 89.5 ? '손실 곡면 (높이 = MSE의 제곱근)' : '손실 지도: 한 점이 (w, b) 한 쌍'}</div>
          <svg
            viewBox={`0 0 ${VW} ${VH}`}
            className={s.svg}
            role="img"
            aria-label={`w와 b에 대한 MSE 손실 지도. 지금 직선 ${cur.name}은 (${cur.w}, ${cur.b}) 점이고 MSE는 ${num(mse)}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            style={{touchAction: 'pan-y', cursor: grabbing ? 'grabbing' : 'grab', userSelect: 'none'}}
          >
            <polygon points={corners.map((c) => `${c.X.toFixed(1)},${c.Y.toFixed(1)}`).join(' ')} fill="var(--ifm-color-emphasis-200)" fillOpacity={0.5} stroke="var(--ifm-color-emphasis-500)" strokeWidth={1} />
            {quads.map((q, i) => {
              const fill = `color-mix(in srgb, var(--vb) ${Math.round(Math.sqrt(q.t) * 100)}%, var(--va))`;
              return (
                <polygon
                  key={i}
                  points={q.q.map((v) => `${v.X.toFixed(1)},${v.Y.toFixed(1)}`).join(' ')}
                  fill={fill}
                  fillOpacity={0.82}
                  stroke={pitch >= 80 ? fill : 'var(--ifm-color-emphasis-500)'}
                  strokeOpacity={pitch >= 80 ? 0.82 : 0.35}
                  strokeWidth={0.5}
                />
              );
            })}
            {pitch >= 60 ? contours.map((seg, i) => (
              <polyline key={i} points={seg.map((v) => `${v.X.toFixed(1)},${v.Y.toFixed(1)}`).join(' ')} fill="none" stroke="var(--ifm-font-color-base)" strokeOpacity={0.55} strokeWidth={1.1} />
            )) : null}
            {top ? (
              <g>
                {[-1, 0, 1, 2, 3, 4].map((w) => {
                  const p = P(w, D2[0], FLOOR);
                  return <text key={w} x={p.X} y={p.Y + 15} className={s.ts} textAnchor="middle">{w}</text>;
                })}
                {[-1, 0, 1, 2, 3, 4, 5, 6].map((b) => {
                  const p = P(D1[0], b, FLOOR);
                  return <text key={b} x={p.X - 6} y={p.Y + 4} className={s.ts} textAnchor="end">{b}</text>;
                })}
                <TipLabel x={R} y={B + 29} anchor="end" size={11.5} text="w (기울기)" tip={tipProps('가로축입니다. 직선의 기울기 w, 곧 좋다가 한 번 늘 때 별점이 오르는 양입니다. 왼쪽 직선의 w가 이 값입니다.')} />
                <TipLabel x={L + 4} y={T + 13} anchor="start" size={11.5} text="b (절편)" style={halo} tip={tipProps('세로축입니다. 직선이 x = 0에서 지나는 높이 b입니다. 바이어스라고도 부릅니다.')} />
              </g>
            ) : (
              <g>
                <TipLabel x={axisW.X} y={axisW.Y + 4} anchor="start" size={11.5} text="w" bold tip={tipProps('바닥의 한 축입니다. 직선의 기울기 w입니다.')} />
                <TipLabel x={axisB.X} y={axisB.Y + 4} anchor="start" size={11.5} text="b" bold tip={tipProps('바닥의 다른 축입니다. 직선이 x = 0에서 지나는 높이 b입니다. 곡면의 높이는 그 직선의 MSE의 제곱근입니다.')} />
              </g>
            )}

            {shown.length > 1 ? (
              <g>
                <polyline points={shown.map((st) => { const f = floorPt(st); return `${f.X.toFixed(1)},${f.Y.toFixed(1)}`; }).join(' ')} fill="none" stroke="var(--ifm-font-color-base)" strokeOpacity={0.55} strokeDasharray="4 3" strokeWidth={1.5} />
                <polyline points={shown.map((st) => { const f = surf(st); return `${f.X.toFixed(1)},${f.Y.toFixed(1)}`; }).join(' ')} fill="none" stroke="var(--vc)" strokeWidth={2.5} />
              </g>
            ) : null}
            {shown.map((st, i) => {
              const f = surf(st);
              const last = i === shown.length - 1;
              return (
                <g key={st.name}>
                  {last ? <line x1={f.X} y1={f.Y} x2={floorPt(st).X} y2={floorPt(st).Y} stroke="var(--vbad)" strokeDasharray="2 2" /> : null}
                  <g {...tipProps(`직선 ${st.name}의 자리입니다. (w, b) = (${st.w}, ${st.b}) 점 하나이고, 그 점의 MSE가 ${num(mseOf(st.w, st.b))}입니다.`)}>
                    <circle cx={f.X} cy={f.Y} r={last ? 7 : 3.5} fill="var(--vc)" stroke={last ? '#fff' : 'none'} strokeWidth={last ? 2 : 0} />
                    <circle cx={f.X} cy={f.Y} r={11} fill="transparent" pointerEvents="all" />
                  </g>
                  <TipLabel x={f.X + 11} y={f.Y + 4} anchor="start" size={11.5} text={num(mseOf(st.w, st.b))} bold style={halo} tip={tipProps(`직선 ${st.name}의 MSE입니다. 두 리뷰의 제곱 오차를 평균 낸 값이고, 작을수록 데이터에 잘 맞습니다.`)} />
                </g>
              );
            })}
          </svg>
        </div>
        {tipLayer}
      </div>
      <Stats>
        <Stat label="직선 번호" value={`${step + 1} / ${STEPS.length}`} />
        <Stat label="(w, b)" value={`(${cur.w}, ${cur.b})`} />
        <Stat label="오차 (x = 1, x = 2)" value={`${sg(rows[0].d)}, ${sg(rows[1].d)}`} />
        <Stat label="MSE" value={num(mse)} tone={mse === 0 ? 'good' : undefined} />
      </Stats>
      <Note>{story}</Note>
    </Viz>
  );
}
