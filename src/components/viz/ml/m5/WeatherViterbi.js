import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {W_STATES, W_OBS, weatherA, weatherEmit, trellis, backtrace} from './util';

const W = 440;
const H = 272;
const CX = [68, 220, 372];
const CY = [78, 178];
const HW = 48;
const START = 2; // 시각 1(시작 확률 × 방출 확률)은 고를 후보가 없어 처음부터 채워 둔다.

const fp = (x) => String(+x.toPrecision(4));
const A = weatherA(0.7, 0.6);
const tr = trellis(A, 3);
const halo = {stroke: 'var(--ifm-background-surface-color)', strokeWidth: 3, paintOrder: 'stroke'};

export default function WeatherViterbi() {
  const [filled, setFilled] = useState(START);
  const [trace, setTrace] = useState(false);

  const cols = Math.floor(filled / 2);
  const path = trace && cols >= 1 ? backtrace(tr.back.slice(0, cols), tr.v.slice(0, cols), cols) : [];
  const isOn = (t, st) => trace && path[t] === st;
  const cellIdx = (t, st) => t * 2 + st;
  const isFilled = (t, st) => cellIdx(t, st) < filled;
  const latest = filled - 1;

  const edges = [];
  for (let t = 1; t < 3; t += 1) {
    for (let r = 0; r < 2; r += 1) {
      for (let st = 0; st < 2; st += 1) {
        const x1 = CX[t - 1] + HW;
        const x2 = CX[t] - HW;
        const y1 = CY[r];
        const y2 = CY[st];
        const ok = isFilled(t, st);
        const same = r === st;
        const f = same ? 0.5 : 0.27;
        edges.push({
          key: `${t}${r}${st}`,
          x1, y1, x2, y2, ok,
          chosen: ok && tr.back[t][st] === r,
          onPath: trace && path[t] === st && path[t - 1] === r,
          lx: x1 + (x2 - x1) * f,
          ly: y1 + (y2 - y1) * f + (same ? (r === 0 ? -8 : 17) : 4),
          text: fmt(A[r][st], 2),
        });
      }
    }
  }

  // 방금 채운 칸의 계산을 한 줄로 풀어 준다.
  let step;
  if (latest < 2) {
    step = '시각 1은 시작 확률에 방출 확률을 곱한 값입니다. 맑음 0.6 × 0.6 = 0.36, 비 0.4 × 0.1 = 0.04.';
  } else {
    const t = Math.floor(latest / 2);
    const st = latest % 2;
    const c = tr.cand[t][st];
    const pick = tr.back[t][st];
    step = `시각 ${t + 1}, ${W_STATES[st]}: 맑음에서 오면 ${fp(tr.v[t - 1][0])} × ${fp(A[0][st])} = ${fp(c[0])}, 비에서 오면 ${fp(tr.v[t - 1][1])} × ${fp(A[1][st])} = ${fp(c[1])}. 큰 쪽인 ${pick === 0 ? '맑음을' : '비를'} 남기고 방출 확률(${weatherEmit(st, t)})을 곱해 ${fp(tr.v[t][st])}입니다.`;
  }
  const key = filled === 6 ? ' 시각 2에서 맑음(0.0756)보다 작던 비(0.0432)가 시각 3에서는 이깁니다. 시각마다 큰 칸만 잇는 방법은 이 경로를 놓칩니다.' : '';

  return (
    <Viz
      title="날씨 격자에서 비터비 표 채우기"
      caption="칸마다 들어오는 두 후보 중 큰 것 하나만 남기고 출처를 적습니다. 칸 안의 숫자가 그 칸까지의 최대 확률이고, 값은 앞 문서 HMM의 날씨 예(관측 산책, 쇼핑, 청소)와 같습니다."
    >
      <Controls>
        <Btn onClick={() => setFilled(Math.min(6, filled + 1))}>한 칸 더</Btn>
        <Btn onClick={() => { setFilled(START); setTrace(false); }}>처음으로</Btn>
        <Btn on={trace} onClick={() => setTrace(!trace)}>거꾸로 따라가기</Btn>
      </Controls>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="맑음과 비 두 상태, 시각 세 개의 격자. 채운 칸에는 그 칸까지의 최대 확률이 적힙니다.">
        {CX.map((x, t) => (
          <text key={t} x={x} y={18} textAnchor="middle" className={s.ts}>시각 {t + 1} · {W_OBS[t]}</text>
        ))}
        {edges.map((e) => (
          <g key={e.key}>
            <line
              x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2}
              stroke={e.onPath ? 'var(--vok)' : e.chosen ? 'var(--vb)' : 'var(--ifm-color-emphasis-400)'}
              strokeWidth={e.onPath ? 5 : e.chosen ? 3 : 1}
              strokeDasharray={e.ok ? undefined : '3 4'}
              opacity={e.ok ? 1 : 0.5}
            />
            <text x={e.lx} y={e.ly} textAnchor="middle" className={s.ts} opacity={e.ok ? 1 : 0.6} style={halo}>{e.text}</text>
          </g>
        ))}
        {[0, 1, 2].map((t) =>
          [0, 1].map((st) => {
            const ok = isFilled(t, st);
            const cur = cellIdx(t, st) === latest;
            return (
              <g key={`${t}${st}`}>
                <rect
                  x={CX[t] - HW} y={CY[st] - 28} width={HW * 2} height={56} rx={8}
                  fill={cur ? 'color-mix(in srgb, var(--vb) 22%, var(--ifm-background-color))' : 'var(--ifm-background-color)'}
                  stroke={isOn(t, st) ? 'var(--vok)' : 'var(--ifm-font-color-base)'}
                  strokeWidth={isOn(t, st) ? 4 : 1.2}
                  strokeDasharray={ok ? undefined : '4 3'}
                  opacity={ok ? 1 : 0.55}
                />
                <text x={CX[t]} y={CY[st] - 8} textAnchor="middle" className={s.ts}>{W_STATES[st]}</text>
                <text x={CX[t]} y={CY[st] + 14} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {ok ? fp(tr.v[t][st]) : '?'}
                </text>
              </g>
            );
          }),
        )}
        <line x1={8} y1={246} x2={32} y2={246} stroke="var(--vb)" strokeWidth="3" />
        <text x={38} y={250} className={s.ts}>남긴 출처</text>
        <line x1={112} y1={246} x2={136} y2={246} stroke="var(--vok)" strokeWidth="5" />
        <text x={142} y={250} className={s.ts}>거꾸로 따라간 경로</text>
        <text x={270} y={250} className={s.ts}>호 위 숫자 = 전이 확률</text>
        <text x={8} y={268} className={s.ts}>점선·흐린 칸은 아직 채우지 않은 곳입니다.</text>
      </svg>
      {trace ? (
        <Stats>
          <Stat label={`시각 ${cols}까지의 경로`} value={path.map((q) => W_STATES[q]).join('-')} tone="good" />
          <Stat label="그 경로의 확률" value={fp(Math.max(tr.v[cols - 1][0], tr.v[cols - 1][1]))} />
        </Stats>
      ) : null}
      <Note>{step + key}</Note>
    </Viz>
  );
}
