import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {W_STATES, W_OBS, weatherA, weatherEmit, weatherStart} from './util';
import {eul, euro} from './hmmWeatherCommon';

// 전방 알고리즘: 날씨 격자(시각 3개 x 상태 2개)를 한 칸씩 자동으로 채운다.
// 칸마다 "모으기"(이전 시각의 모든 칸에서 온 후보를 합침)와 "방출 곱하기" 두 단계를 보여 준다.
// 같은 격자를 비터비(최댓값)로도 볼 수 있게 모드 버튼을 둔다. 숫자는 모두 코드로 계산한다.
//
// [좌표 설계] viewBox 480 x 232
//   열 중심 x = 62, 240, 418 / 노드 폭 92(반폭 46) -> 열 사이 빈 폭 88 (106~194, 284~372)
//   행 중심 y = 78(맑음), 170(비) / 노드 높이 56 -> 윗줄 50~106, 아랫줄 142~198
//   머리글(시각, 관측) y = 22
//   호 위 후보 값 글자: 같은 행끼리 잇는 호는 호의 중간(x=열 사이 한가운데) 위쪽(윗줄) 또는 아래쪽(아랫줄)에,
//   행이 바뀌는 호는 출발 노드 쪽 28% 지점에 둔다. 한 번에 보이는 호 글자는 도착 칸 하나의 두 개뿐이라 겹치지 않는다.
//   마지막 단계의 묶음 테두리: x 366~470, y 44~204, 그 아래 y=220에 합 글자.
//   viewBox는 x 10부터 460 폭(내용은 x 16~470). hover 풀이가 잘리지 않도록 폭을 470 미만으로 둔다.

const CX = [62, 240, 418];
const CY = [78, 170];
const HW = 46;
const HH = 28;
const GAP = 88;

const A = weatherA();
const ST = W_STATES;
const OBS = W_OBS;
const fp = (x) => String(+x.toPrecision(4));

// 한 모드(합 또는 최댓값)의 격자 값을 계산한다.
function compute(useSum) {
  const V = [[0, 1].map((st) => weatherStart(st) * weatherEmit(st, 0))];
  const G = [[null, null]];
  const cand = [[null, null]];
  const pick = [[null, null]];
  for (let t = 1; t < 3; t += 1) {
    V.push([0, 0]);
    G.push([0, 0]);
    cand.push([null, null]);
    pick.push([0, 0]);
    for (let st = 0; st < 2; st += 1) {
      const c = [0, 1].map((r) => V[t - 1][r] * A[r][st]);
      const g = useSum ? c[0] + c[1] : Math.max(c[0], c[1]);
      cand[t][st] = c;
      G[t][st] = g;
      pick[t][st] = c[0] >= c[1] ? 0 : 1;
      V[t][st] = g * weatherEmit(st, t);
    }
  }
  return {V, G, cand, pick};
}

const MODES = {sum: compute(true), max: compute(false)};

// 단계 목록: 시작 1 + (칸 4개 x 2단계) + 마지막 합 1 = 10
const STEPS = [{kind: 'start'}];
[1, 2].forEach((t) => {
  [0, 1].forEach((st) => {
    STEPS.push({kind: 'gather', t, st});
    STEPS.push({kind: 'emit', t, st});
  });
});
STEPS.push({kind: 'final'});

// 칸의 상태: empty(아직 안 채움), gather(후보를 모으는 중), emit(방출을 곱해 완성), done(채워짐)
function status(t, st, i) {
  if (t === 0) return i === 0 ? 'emit' : 'done';
  const g = 1 + 2 * ((t - 1) * 2 + st);
  if (i < g) return 'empty';
  if (i === g) return 'gather';
  if (i === g + 1) return 'emit';
  return 'done';
}

function describe(i, mode) {
  const useSum = mode === 'sum';
  const {V, G, cand, pick} = MODES[mode];
  const step = STEPS[i];
  if (step.kind === 'start') {
    return {
      lines: [0, 1].map((st) => `${ST[st]}: 시작 ${weatherStart(st)} × 방출(${OBS[0]}) ${weatherEmit(st, 0)} = ${fp(V[0][st])}`),
      cap: '시각 1에는 들어오는 길이 없습니다. 시작 확률에 그날의 방출 확률(산책)을 곱해 두 칸을 채웁니다.',
    };
  }
  if (step.kind === 'gather') {
    const {t, st} = step;
    const c = cand[t][st];
    const lines = [0, 1].map((r) => `${ST[r]}에서 온 길: ${fp(V[t - 1][r])} × ${fp(A[r][st])} = ${fp(c[r])}`);
    lines.push(
      useSum
        ? `합: ${fp(c[0])} + ${fp(c[1])} = ${fp(G[t][st])}`
        : `최댓값: max(${fp(c[0])}, ${fp(c[1])}) = ${fp(G[t][st])}, ${ST[1 - pick[t][st]]}에서 온 후보는 버립니다`,
    );
    return {
      lines,
      cap: useSum
        ? `시각 ${t + 1}의 ${ST[st]} 칸으로 들어오는 두 길의 후보를 모두 더합니다. 어느 쪽에서 왔든 이 칸에 도착하는 확률이므로 버리는 후보가 없습니다.`
        : `시각 ${t + 1}의 ${ST[st]} 칸으로 들어오는 두 길 중 큰 후보 하나만 남기고 나머지는 버립니다. 이것이 비터비입니다.`,
    };
  }
  if (step.kind === 'emit') {
    const {t, st} = step;
    return {
      lines: [`${fp(G[t][st])} × 방출(${OBS[t]}) ${weatherEmit(st, t)} = ${fp(V[t][st])}`],
      cap: `${useSum ? '모은' : '남긴'} 값에 ${ST[st]}인 날 그 관측(${OBS[t]})이 나올 방출 확률을 곱하면 이 칸이 완성됩니다.`,
    };
  }
  const last = V[2];
  if (useSum) {
    return {
      lines: [`합: ${fp(last[0])} + ${fp(last[1])} = ${fp(last[0] + last[1])}`],
      cap: '시각 3의 두 칸을 더한 값이 관측 (산책, 쇼핑, 청소)이 나올 확률입니다. 여덟 경로를 나열해 더한 값과 같습니다.',
    };
  }
  const mx = Math.max(last[0], last[1]);
  const total = MODES.sum.V[2][0] + MODES.sum.V[2][1];
  return {
    lines: [`최댓값: max(${fp(last[0])}, ${fp(last[1])}) = ${fp(mx)}`],
    cap: `비터비는 가장 좋은 경로 하나의 확률 ${fp(mx)}만 남깁니다. 합 ${fp(total)}의 약 ${Math.round((mx / total) * 100)}%입니다.`,
  };
}

const STEP_MS = 3000;
const halo = {paintOrder: 'stroke', stroke: 'var(--ifm-background-surface-color)', strokeWidth: 4, strokeLinejoin: 'round'};

export default function ForwardTrellisAnim() {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const [mode, setMode] = useState('sum');
  const {tipProps, tipLayer} = useSvgTip();
  const last = STEPS.length - 1;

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

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setI((k) => (k >= last ? 0 : k + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  const idx = Math.min(i, last);
  const useSum = mode === 'sum';
  const {V, G, cand, pick} = MODES[mode];
  const info = describe(idx, mode);
  const accent = useSum ? 'var(--va)' : 'var(--vb)';
  const grey = 'var(--ifm-color-emphasis-500)';
  const trans = still ? 'none' : 'opacity 400ms ease';
  const isFinal = STEPS[idx].kind === 'final';

  const edges = [];
  for (let t = 1; t < 3; t += 1) {
    for (let st = 0; st < 2; st += 1) {
      const stt = status(t, st, idx);
      for (let r = 0; r < 2; r += 1) {
        const x1 = CX[t - 1] + HW;
        const x2 = CX[t] - HW;
        const y1 = CY[r];
        const y2 = CY[st];
        const chosen = pick[t][st] === r;
        let stroke = grey;
        let width = 1;
        let dash = '3 4';
        let opacity = 0.3;
        let showLabel = false;
        if (stt === 'gather' || stt === 'emit') {
          showLabel = true;
          dash = undefined;
          if (useSum || chosen) {
            stroke = accent;
            width = 3;
            opacity = 1;
          } else {
            opacity = 0.6;
            dash = '3 4';
          }
        } else if (stt === 'done') {
          dash = undefined;
          if (useSum) {
            stroke = accent;
            width = 1.5;
            opacity = 0.3;
          } else if (chosen) {
            stroke = accent;
            width = 2;
            opacity = 0.5;
          } else {
            opacity = 0.25;
          }
        }
        const straight = r === st;
        const lx = straight ? x1 + GAP / 2 : x1 + GAP * 0.28;
        const ly = straight ? y1 + (r === 0 ? -7 : 17) : y1 + (y2 - y1) * 0.28 + 4;
        edges.push({key: `e${t}${r}${st}`, t, r, st, x1, y1, x2, y2, stroke, width, dash, opacity, showLabel, lx, ly, text: fp(cand[t][st][r]), kept: useSum || chosen});
      }
    }
  }

  const nodes = [];
  for (let t = 0; t < 3; t += 1) {
    for (let st = 0; st < 2; st += 1) {
      const stt = status(t, st, idx);
      const val = stt === 'empty' ? '?' : stt === 'gather' ? fp(G[t][st]) : fp(V[t][st]);
      const name = stt === 'gather' ? `${ST[st]} · ${useSum ? '합' : '최댓값'}` : ST[st];
      const lead = isFinal && !useSum && t === 2 && V[2][st] === Math.max(V[2][0], V[2][1]);
      let fill = 'var(--ifm-background-surface-color)';
      let stroke = 'var(--ifm-font-color-base)';
      let sw = 1.2;
      let dash;
      let opacity = 1;
      if (stt === 'empty') {
        dash = '4 3';
        opacity = 0.55;
      } else if (stt === 'gather') {
        fill = `color-mix(in srgb, ${accent} 12%, var(--ifm-background-surface-color))`;
        stroke = accent;
        sw = 2;
        dash = '5 3';
      } else if (stt === 'emit') {
        fill = `color-mix(in srgb, ${accent} 22%, var(--ifm-background-surface-color))`;
        stroke = accent;
        sw = 3;
      }
      if (lead) {
        stroke = accent;
        sw = 3;
      }
      nodes.push({key: `n${t}${st}`, t, st, val, name, fill, stroke, sw, dash, opacity});
    }
  }

  const edgeTip = (e) => {
    const m = A[e.r][e.st];
    const base = `시각 ${e.t}의 ${ST[e.r]}에서 시각 ${e.t + 1}의 ${ST[e.st]}${euro(ST[e.st])} 가는 길입니다. 앞 칸의 ${fp(V[e.t - 1][e.r])}에 전이 확률 ${fp(m)}을 곱해, 후보는 ${fp(cand[e.t][e.st][e.r])}입니다.`;
    return base + (useSum ? ' 전방은 두 후보를 모두 더합니다.' : e.kept ? ' 비터비는 두 후보 중 큰 쪽이라 남깁니다.' : ' 비터비는 두 후보 중 작은 쪽이라 버립니다.');
  };
  const nodeTip = (n) => {
    const stt = status(n.t, n.st, idx);
    const nm = ST[n.st];
    if (stt === 'empty') return `시각 ${n.t + 1}의 ${nm} 칸입니다. 아직 채우지 않았고, 앞 시각의 칸이 채워져야 계산할 수 있습니다.`;
    if (stt === 'gather') return `시각 ${n.t + 1}의 ${nm} 칸에서 들어오는 두 후보를 ${useSum ? '더한' : '비교해 큰 것만 남긴'} 값 ${n.val}입니다. 아직 방출 확률을 곱하기 전입니다.`;
    if (n.t === 0) return `시각 1의 ${nm} 칸입니다. 시작 확률 ${fp(weatherStart(n.st))}에 ${OBS[0]}${eul(OBS[0])} 할 방출 확률 ${fp(weatherEmit(n.st, 0))}을 곱해 ${n.val}입니다.`;
    return `시각 ${n.t + 1}의 ${nm} 칸입니다. ${useSum ? '이 칸에 도착하는 모든 경로의 확률을 더한' : '이 칸에 도착하는 경로 중 가장 큰'} 값 ${n.val}에 ${OBS[n.t]}의 방출 확률을 곱해 둔 값입니다.`;
  };

  const total = MODES.sum.V[2][0] + MODES.sum.V[2][1];
  const maxLast = Math.max(MODES.max.V[2][0], MODES.max.V[2][1]);

  return (
    <Viz
      title={useSum ? '날씨 격자에서 전방 알고리즘 채우기' : '같은 격자를 비터비(최댓값)로 채우기'}
      caption="자동으로 되풀이해 재생합니다. 숫자는 본문 표와 같습니다. 같은 격자에서 칸마다 후보를 더하면 전방, 큰 것 하나만 남기면 비터비입니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setI(0); }}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.max(0, idx - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setI(Math.min(last, idx + 1)); }}>Next</Btn>
        <span className={s.ts}>{idx + 1} / {STEPS.length}</span>
      </Controls>
      <Controls>
        <span className={s.ts}>칸을 채우는 방법</span>
        <Btn on={useSum} onClick={() => setMode('sum')}>후보를 더함 (전방)</Btn>
        <Btn on={!useSum} onClick={() => setMode('max')}>큰 것만 남김 (비터비)</Btn>
      </Controls>
      <div style={{fontSize: '0.85rem', margin: '4px 0'}}>
        {useSum ? (
          <>
            <span style={{color: 'var(--va)', fontWeight: 700}}>파랑 선</span>은 칸으로 들어오는 길이고, 선 위의 숫자는 그 길로 온 후보입니다. 후보를 모두 더합니다.
          </>
        ) : (
          <>
            <span style={{color: 'var(--vb)', fontWeight: 700}}>주황 선</span>은 비터비가 남긴 큰 후보이고, <span style={{fontWeight: 700}}>회색 점선</span>은 버린 후보입니다.
          </>
        )}
      </div>
      <div className={s.tipWrap}>
      <svg viewBox="10 0 460 232" className={s.svg} style={{maxWidth: 460, margin: '0 auto', display: 'block'}} role="img" aria-label="맑음과 비 두 상태, 시각 세 개의 격자. 칸마다 앞 시각의 두 칸에서 온 후보를 더하거나 최댓값만 남긴 뒤 방출 확률을 곱해 채웁니다.">
        {CX.map((x, t) => (
          <g key={`h${t}`} {...tipProps(`시각 ${t + 1}에 본 것은 ${OBS[t]}입니다. 이 시각의 칸은 날씨가 맑음인 경우와 비인 경우, 둘입니다.`)}>
            <rect x={x - 56} y={8} width={112} height={18} fill="none" pointerEvents="all" />
            <text x={x} y={22} textAnchor="middle" className={s.ts}>시각 {t + 1} · {OBS[t]}</text>
            <TipMark x={x} y={22} text={`시각 ${t + 1} · ${OBS[t]}`} size={11.5} />
          </g>
        ))}
        {isFinal ? (
          useSum ? (
            <g>
              <rect x={CX[2] - HW - 6} y={44} width={HW * 2 + 12} height={160} rx={10} fill="none" stroke="var(--va)" strokeWidth={2} strokeDasharray="5 3" />
              <g {...tipProps(`시각 3의 두 칸 ${fp(V[2][0])}와 ${fp(V[2][1])}을 더한 값입니다. 관측 (${OBS.join(', ')})이 나올 확률이고, 여덟 날씨열의 확률을 모두 더한 값과 같습니다.`)}>
                <rect x={CX[2] - 60} y={208} width={120} height={20} fill="none" pointerEvents="all" />
                <text x={CX[2]} y={222} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>합 {fp(total)}</text>
                <TipMark x={CX[2]} y={222} text={`합 ${fp(total)}`} bold />
              </g>
            </g>
          ) : (
            <g {...tipProps(`시각 3의 두 칸 ${fp(V[2][0])}와 ${fp(V[2][1])} 중 큰 값입니다. 가장 그럴듯한 날씨열 하나의 확률이고, 합 ${fp(total)}의 약 ${Math.round((maxLast / total) * 100)}%입니다.`)}>
              <rect x={CX[2] - 60} y={208} width={120} height={20} fill="none" pointerEvents="all" />
              <text x={CX[2]} y={222} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>최댓값 {fp(maxLast)}</text>
              <TipMark x={CX[2]} y={222} text={`최댓값 ${fp(maxLast)}`} bold />
            </g>
          )
        ) : null}
        {edges.map((e) => (
          <g key={e.key} {...tipProps(edgeTip(e))}>
            <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={e.stroke} strokeWidth={e.width} strokeDasharray={e.dash} opacity={e.opacity} style={{transition: trans}} />
            <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          </g>
        ))}
        {edges.filter((e) => e.showLabel).map((e) => (
          <g key={`l${e.key}`} {...tipProps(edgeTip(e))}>
            <text x={e.lx} y={e.ly} textAnchor="middle" className={s.ts} style={{...halo, fontWeight: 700, fill: e.kept ? 'var(--ifm-font-color-base)' : 'var(--ifm-color-emphasis-700)'}}>{e.text}</text>
          </g>
        ))}
        {nodes.map((n) => (
          <g key={n.key} {...tipProps(nodeTip(n))} style={{cursor: 'help', opacity: n.opacity, transition: trans}}>
            <rect x={CX[n.t] - HW} y={CY[n.st] - HH} width={HW * 2} height={HH * 2} rx={8} fill={n.fill} stroke={n.stroke} strokeWidth={n.sw} strokeDasharray={n.dash} pointerEvents="all" />
            <text x={CX[n.t]} y={CY[n.st] - 6} textAnchor="middle" className={s.ts}>{n.name}</text>
            <text x={CX[n.t]} y={CY[n.st] + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{n.val}</text>
            <TipMark x={CX[n.t]} y={CY[n.st] + 15} text={n.val} bold />
          </g>
        ))}
      </svg>
      {tipLayer}
      </div>
      <div style={{fontSize: '0.85rem', lineHeight: 1.6, margin: '8px 0 0', padding: '6px 10px', borderRadius: 8, background: 'var(--ifm-color-emphasis-100)', fontVariantNumeric: 'tabular-nums'}}>
        {info.lines.map((ln, k) => (
          <div key={k}>{ln}</div>
        ))}
      </div>
      <Note>{info.cap}</Note>
    </Viz>
  );
}
