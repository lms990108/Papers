import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, styles as s} from '../../Viz';
import {lin, clamp, gdPath} from './lib';

const W = 560;
const H = 270;
const Y0 = -4;
const Y1 = 11;
const NSTEP = 10;
const STEP_MS = 700;
const GAP = 13;
const LRS = [
  {e: 0.01, c: 'var(--va)'},
  {e: 0.1, c: 'var(--vok)'},
  {e: 0.5, c: 'var(--vc)'},
  {e: 1, c: 'var(--vb)'},
  {e: 1.1, c: 'var(--vbad)'},
];

// 선 끝 글자가 서로 겹치지 않게 위아래로 밀어 준다
function dodge(ys, lo, hi) {
  const order = ys.map((y, i) => i).sort((a, b) => ys[a] - ys[b]);
  const out = ys.slice();
  order.forEach((k, i) => {
    out[k] = i === 0 ? Math.max(lo, ys[k]) : Math.max(ys[k], out[order[i - 1]] + GAP);
  });
  for (let i = order.length - 1; i >= 0; i--) {
    const k = order[i];
    const limit = i === order.length - 1 ? hi : out[order[i + 1]] - GAP;
    out[k] = Math.min(out[k], limit);
  }
  return out;
}

export default function LrRace() {
  const [n, setN] = useState(NSTEP);
  const [playing, setPlaying] = useState(false);
  const px = lin(0, NSTEP, 40, W - 70);
  const py = lin(Y0, Y1, H - 28, 12);
  const paths = LRS.map((r) => gdPath(0, r.e, NSTEP));

  useEffect(() => {
    if (!playing) return undefined;
    if (n >= NSTEP) {
      setPlaying(false);
      return undefined;
    }
    const id = setTimeout(() => setN(n + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [playing, n]);

  const onPlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (n >= NSTEP) setN(0);
    setPlaying(true);
  };

  const ends = paths.map((p) => py(clamp(p[n], Y0, Y1)));
  const labelY = dodge(ends, 14, H - 30);

  return (
    <Viz
      title="학습률 다섯 개로 달리기"
      caption="모두 w = 0에서 시작해 목표 3을 향합니다. 재생을 누르면 다섯 선이 같은 걸음 수로 함께 달리고, 어느 선이 3에 먼저 닿고 어느 선이 튀는지 보입니다. 선 끝의 글자가 학습률 ε입니다. 그림 범위(−4에서 11)를 벗어나는 값은 가장자리에 붙여 그립니다."
    >
      <Controls>
        <Btn on={playing} onClick={onPlay}>{playing ? '일시정지' : n >= NSTEP ? '다시 달리기' : n === 0 ? '재생' : '이어서'}</Btn>
      </Controls>
      <div style={{overflowX: 'auto'}}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{minWidth: 440}} role="img" aria-label="학습률별 w 값의 변화">
          <line x1={40} y1={py(3)} x2={W - 70} y2={py(3)} stroke="var(--vok)" strokeDasharray="5 4" />
          <text x={44} y={py(3) - 5} className={s.ts} style={{fill: 'var(--vok)'}}>목표 3</text>
          <line x1={40} y1={py(0)} x2={W - 70} y2={py(0)} stroke="var(--ifm-color-emphasis-300)" />
          <line x1={40} y1={12} x2={40} y2={H - 28} stroke="var(--ifm-color-emphasis-400)" />
          {[-3, 0, 3, 6, 9].map((v) => (
            <text key={v} x={34} y={py(v) + 4} textAnchor="end" className={s.ts}>
              {v}
            </text>
          ))}
          {[0, 2, 4, 6, 8, 10].map((v) => (
            <text key={v} x={px(v)} y={H - 12} textAnchor="middle" className={s.ts}>
              {v}
            </text>
          ))}
          <text x={W - 70} y={H - 1} textAnchor="end" className={s.ts}>걸음 수</text>
          <text x={4} y={10} className={s.ts}>w</text>
          {LRS.map((r, k) => {
            const p = paths[k].slice(0, n + 1);
            const pts = p.map((w, i) => `${px(i)},${py(clamp(w, Y0, Y1))}`).join(' ');
            return (
              <g key={r.e}>
                <polyline points={pts} fill="none" stroke={r.c} strokeWidth="2" strokeDasharray={k === 3 ? '6 3' : undefined} />
                {p.map((w, i) => (
                  <circle key={i} cx={px(i)} cy={py(clamp(w, Y0, Y1))} r={2.8} fill={r.c} />
                ))}
                <text x={px(n) + 8} y={labelY[k] + 4} className={s.ts} style={{fill: r.c}}>
                  ε={r.e}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <Stats>
        <Stat label="ε = 0.5" value="한 번에 3" tone="good" />
        <Stat label="ε = 1" value="0과 6 왕복" tone="bad" />
        <Stat label="ε = 1.1" value="왕복하며 발산" tone="bad" />
      </Stats>
    </Viz>
  );
}
