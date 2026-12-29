import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {W_STATES, W_OBS, weatherA, weatherEmit, trellis, backtrace} from './util';
import {SURF, LINE, MUTED, tint, stateColor, fp, iga, eul, euro} from './hmmWeatherCommon';

// 비터비 한계: 시각마다 가장 큰 칸만 이어 가면 최적 경로를 놓친다는 점을 날씨 격자로 보여 주는 정적 그림.
// 칸의 숫자는 그 칸까지 오는 가장 좋은 경로의 확률(본문 비터비 표의 v와 같은 값). 호 위의 숫자는 전이 확률 x 도착 칸의 방출 확률.
// 색: 시각마다 큰 칸을 이은 경로 빨강(--vbad), 끝까지 보고 고른 최적 경로 초록(--vok), 나머지 호는 회색.
// 좌표: viewBox 460 x 322. 머리글 y 18, 격자 칸 y 48~100 / 138~190, 결과 상자 y 214~258 / 266~310.

const W = 460;
const H = 322;
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';

const A = weatherA(0.7, 0.6);
const tr = trellis(A, 3);
const V = tr.v;
const argmax = (xs) => (xs[1] > xs[0] ? 1 : 0);
const mult = (r, st, t) => A[r][st] * weatherEmit(st, t); // 한 step의 곱: 전이 x 방출

// 시각마다 가장 큰 칸을 잇는 경로: 시각 1, 2는 칸 값이 가장 큰 상태, 시각 3은 그 칸에서 가장 큰 후보
const g1 = argmax(V[0]);
const g2 = argmax(V[1]);
const g3 = argmax([0, 1].map((st) => V[1][g2] * mult(g2, st, 2)));
const GREEDY = [g1, g2, g3];
const greedyP = V[0][g1] * mult(g1, g2, 1) * mult(g2, g3, 2);
// 끝까지 보고 고른 최적 경로
const BEST = backtrace(tr.back, V, 3);
const bestP = Math.max(V[2][0], V[2][1]);

const CX = [70, 230, 390];
const CY = [74, 164];
const HW = 46;
const HH = 26;

const nameOf = (st) => W_STATES[st];
const seq = (p) => p.map(nameOf).join('-');
const onPath = (p, t, r, st) => p[t - 1] === r && p[t] === st;

const RES_X = 10;
const RES_W = 440;
const RES_H = 44;
const RES_Y = [214, 266];

export default function ViterbiGreedyMiss() {
  const {tipProps, tipLayer} = useSvgTip();

  const edges = [];
  for (let t = 1; t < 3; t += 1) {
    for (let r = 0; r < 2; r += 1) {
      for (let st = 0; st < 2; st += 1) {
        const x1 = CX[t - 1] + HW;
        const x2 = CX[t] - HW;
        const y1 = CY[r];
        const y2 = CY[st];
        const g = onPath(GREEDY, t, r, st);
        const b = onPath(BEST, t, r, st);
        const same = r === st;
        const f = same ? 0.5 : 0.28;
        const m = mult(r, st, t);
        const cand = V[t - 1][r] * m;
        let tip = `${t}번째 step, ${nameOf(r)}에서 ${nameOf(st)}${euro(nameOf(st))} 가는 호입니다. 전이 ${fp(A[r][st])} × 방출(${W_OBS[t]}${eul(W_OBS[t])} 할 확률) ${fp(weatherEmit(st, t))} = ${fp(m)}이고, 앞 칸의 ${fp(V[t - 1][r])}에 곱하면 후보는 ${fp(cand)}입니다.`;
        if (g) tip += ' 시각마다 큰 칸을 잇는 방법이 지나는 호입니다.';
        if (b) tip += ' 끝까지 보고 고른 최적 경로가 지나는 호입니다.';
        edges.push({
          key: `${t}${r}${st}`,
          x1, y1, x2, y2, g, b,
          lx: x1 + (x2 - x1) * f,
          ly: y1 + (y2 - y1) * f + (same ? (r === 0 ? -8 : 18) : 4),
          text: `×${fp(m)}`,
          tip,
        });
      }
    }
  }
  // 색이 없는 호를 먼저, 경로 호를 나중에 그려 겹칠 때 경로가 위에 오게 한다.
  edges.sort((a, b) => Number(a.g || a.b) - Number(b.g || b.b));

  const nodeTip = (t, st) => {
    const v = V[t][st];
    let tip = `시각 ${t + 1}의 ${nameOf(st)} 칸입니다. 이 칸까지 오는 경로 중 가장 좋은 것의 확률이 ${fp(v)}입니다.`;
    if (t === 0) tip = `시각 1의 ${nameOf(st)} 칸입니다. 시작 확률에 ${W_OBS[0]}의 방출 확률을 곱해 ${fp(v)}입니다. 들어오는 길이 없어서 후보가 하나뿐입니다.`;
    if (t === 1) tip += ` 두 칸 중 ${st === g2 ? '더 큰 쪽이라 시각마다 큰 칸을 잇는 방법이 고릅니다' : '작은 쪽이라 시각마다 큰 칸을 잇는 방법은 버립니다'}.`;
    return tip;
  };

  const rows = [
    {
      color: BAD,
      label: `시각마다 큰 칸을 이으면 ${seq(GREEDY)}`,
      calc: `${fp(V[0][g1])} × ${fp(mult(g1, g2, 1))} × ${fp(mult(g2, g3, 2))} = ${fp(greedyP)}`,
      tip: `시각 1의 큰 칸 ${nameOf(g1)}에서 시각 2의 큰 칸 ${nameOf(g2)}${eul(nameOf(g2))} 잇고, 시각 3에서는 거기서 가장 큰 후보 ${nameOf(g3)}${euro(nameOf(g3))} 갑니다. 확률은 ${fp(V[0][g1])}에 두 step의 곱 ${fp(mult(g1, g2, 1))}, ${fp(mult(g2, g3, 2))}를 곱한 ${fp(greedyP)}입니다.`,
    },
    {
      color: OK,
      label: `끝까지 보고 고르면 ${seq(BEST)}`,
      calc: `${fp(V[0][BEST[0]])} × ${fp(mult(BEST[0], BEST[1], 1))} × ${fp(mult(BEST[1], BEST[2], 2))} = ${fp(bestP)}`,
      tip: `시각 2에서는 값이 작은 ${nameOf(BEST[1])}(${fp(V[1][BEST[1]])})${eul(nameOf(BEST[1]))} 지나지만, 다음 step의 곱이 ${fp(mult(BEST[1], BEST[2], 2))}로 더 커서 최종 확률은 ${fp(bestP)}입니다. 이것이 비터비가 구하는 경로입니다.`,
    },
  ];

  return (
    <Viz
      title="시각마다 큰 칸만 이으면 최적 경로를 놓칩니다"
      caption={`칸의 숫자는 그 칸까지 오는 가장 좋은 경로의 확률이고, 호 위의 숫자는 전이 확률 × 도착 칸의 방출 확률입니다. 시각 2에서는 ${nameOf(g2)}(${fp(V[1][g2])})이 ${nameOf(1 - g2)}(${fp(V[1][1 - g2])})보다 크지만, 시각 3으로 가는 step의 곱이 ${fp(mult(g2, g3, 2))}과 ${fp(mult(BEST[1], BEST[2], 2))}로 달라서 결과가 뒤집힙니다.`}
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`맑음과 비 두 상태, 시각 세 개의 격자. 시각 2의 칸 값은 맑음 ${fp(V[1][0])}, 비 ${fp(V[1][1])}이다. 시각마다 큰 칸을 이으면 ${seq(GREEDY)}로 확률 ${fp(greedyP)}이고, 끝까지 보고 고르면 ${seq(BEST)}로 확률 ${fp(bestP)}라서 후자가 크다.`}
        >
          {CX.map((x, t) => {
            const label = `시각 ${t + 1} · ${W_OBS[t]}`;
            return (
              <g key={`h-${t}`} {...tipProps(`시각 ${t + 1}에 본 것은 ${W_OBS[t]}입니다. 이 시각의 칸은 날씨가 맑음인 경우와 비인 경우, 둘입니다.`)}>
                <rect x={x - 60} y={4} width={120} height={20} fill="none" pointerEvents="all" />
                <text x={x} y={18} textAnchor="middle" className={s.ts}>
                  {label}
                </text>
                <TipMark x={x} y={18} text={label} size={11.5} />
              </g>
            );
          })}

          {edges.map((e) => {
            const color = e.g ? BAD : e.b ? OK : null;
            return (
              <g key={e.key} {...tipProps(e.tip)}>
                <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={color || 'var(--ifm-color-emphasis-400)'} strokeWidth={color ? 4 : 1.2} strokeDasharray={e.g ? '6 4' : undefined} />
                <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                {color ? (
                  <text x={e.lx} y={e.ly} textAnchor="middle" className={s.ts} style={{fill: color, fontWeight: 700, fontSize: 12, paintOrder: 'stroke', stroke: SURF, strokeWidth: 3.5, strokeLinejoin: 'round'}}>
                    {e.text}
                  </text>
                ) : null}
              </g>
            );
          })}

          {[0, 1, 2].map((t) =>
            [0, 1].map((st) => {
              const isG = t === 1 && st === g2;
              const isB = t === 1 && st === BEST[1];
              const c = isG ? BAD : isB ? OK : null;
              return (
                <g key={`n-${t}-${st}`} {...tipProps(nodeTip(t, st))}>
                  <rect x={CX[t] - HW} y={CY[st] - HH} width={HW * 2} height={HH * 2} rx={9} fill={tint(stateColor(st), 20)} stroke={c || stateColor(st)} strokeWidth={c ? 3.2 : 1.4} pointerEvents="all" />
                  <text x={CX[t]} y={CY[st] - 6} textAnchor="middle" className={s.t} style={{fontWeight: 600, fontSize: 12.5}}>
                    {nameOf(st)}
                  </text>
                  <text x={CX[t]} y={CY[st] + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                    {fp(V[t][st])}
                  </text>
                  <TipMark x={CX[t]} y={CY[st] + 15} text={fp(V[t][st])} bold />
                </g>
              );
            }),
          )}

          {rows.map((r, i) => {
            const y = RES_Y[i];
            return (
              <g key={`res-${i}`} {...tipProps(r.tip)}>
                <rect x={RES_X} y={y} width={RES_W} height={RES_H} rx={9} fill={tint(r.color, 10)} stroke={r.color} strokeWidth={2} strokeDasharray={i === 0 ? '6 4' : undefined} pointerEvents="all" />
                <text x={RES_X + 14} y={y + 18} className={s.t} style={{fontWeight: 700}}>
                  {r.label}
                </text>
                <TipMark x={RES_X + 14} y={y + 18} text={r.label} bold anchor="start" />
                <text x={RES_X + 14} y={y + 36} className={s.t} style={{fontVariantNumeric: 'tabular-nums'}}>
                  {r.calc}
                </text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
