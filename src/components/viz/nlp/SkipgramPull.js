import React, {useEffect, useRef, useState} from 'react';
import {Viz, Controls, Btn, Note, fmt, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 날씨(가운데 단어), 좋다(창 안의 옆 단어), 자동차(창 밖에서 무작위로 뽑은 단어)를 2차원 화살표로 놓고,
// 본문 "곱을 키우고 줄이기"의 학습 규칙을 두 step 적용한다. 수치는 설명용이다.
// 오차 L = -log σ(좋다·날씨) - log σ(-자동차·날씨)를 줄이는 방향으로 세 벡터를 함께 옮긴다(learning rate 0.5).

const LR = 0.5;
const sig = (x) => 1 / (1 + Math.exp(-x));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];

function update(st) {
  const {w, g, c} = st; // w 날씨, g 좋다, c 자동차
  const so = sig(dot(g, w));
  const sk = sig(dot(c, w));
  const gw = [-(1 - so) * g[0] + sk * c[0], -(1 - so) * g[1] + sk * c[1]];
  const gg = [-(1 - so) * w[0], -(1 - so) * w[1]];
  const gc = [sk * w[0], sk * w[1]];
  const mv = (a, d) => [a[0] - LR * d[0], a[1] - LR * d[1]];
  return {w: mv(w, gw), g: mv(g, gg), c: mv(c, gc)};
}

const S0 = {w: [1, 0], g: [0.4, 0.8], c: [0.5, -0.8]};
const S1 = update(S0);
const S2 = update(S1);
const STATES = [S0, S1, S2];
const LAST = STATES.length - 1;

const lerp2 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

// 화면 좌표: 원점과 1단위 길이
const OX = 48;
const OY = 150;
const SC = 118;
const px = (p) => [OX + p[0] * SC, OY - p[1] * SC];

const COL = {w: 'var(--vb)', g: 'var(--va)', c: 'var(--vbad)'};
const NAME = {w: '날씨', g: '좋다', c: '자동차'};

// hover 풀이
const TIP_ARROW = {
  w: '날씨: 가운데 단어의 벡터입니다. 화살표는 원점에서 이 벡터의 두 칸 값이 가리키는 점까지 그은 것입니다. 이 단어의 이웃을 맞히는 것이 학습의 문제입니다.',
  g: '좋다: 날씨 옆에 실제로 나온 단어의 벡터입니다. 날씨와의 곱을 키우는 쪽으로 학습되어 날씨 쪽으로 당겨집니다.',
  c: '자동차: 창 밖에서 무작위로 뽑은 단어의 벡터입니다. 날씨와의 곱을 줄이는 쪽으로 학습되어 날씨의 반대쪽으로 밀려납니다.',
};
const TIP_LEG = {
  w: '날씨: 이번 쌍에서 가운데에 놓인 단어입니다.',
  g: '좋다: 날씨에서 양옆으로 window 안에 있어 실제로 이웃이었던 단어입니다. 맞는 쌍의 한쪽입니다.',
  c: '자동차: window 밖에서 무작위로 뽑은 단어입니다. 이웃이 아니었다는 점에서 틀린 쌍의 한쪽입니다.',
};
const TIP_TRAIL = '점선: step마다 화살표 끝이 옮겨 간 자리를 이은 선입니다. 속이 빈 점이 지나온 자리입니다.';
const TIP_AXIS = '축: 2차원 평면의 가로축과 세로축입니다. 화살표 끝의 좌표가 그 단어 벡터의 두 칸 값입니다. 실제 벡터는 100~300칸이라 그릴 수 없어서 2칸으로 줄였습니다.';
const TIP_ORIGIN = '원점: 모든 화살표가 출발하는 점입니다.';
const TIP_PTITLE = '날씨와의 곱: 날씨 벡터와 다른 단어 벡터의 내적(칸끼리 곱해 더한 값)입니다. 두 화살표가 같은 방향이고 길수록 큽니다.';
const TIP_STEPCOL = [
  '시작: 학습하기 전의 값입니다. 좋다의 곱이 0.40, 자동차의 곱이 0.50이라 오히려 자동차가 더 큽니다.',
  '1 step: 쌍 하나로 벡터를 한 번 고친 뒤의 값입니다.',
  '2 step: 같은 쌍으로 한 번 더 고친 뒤의 값입니다.',
];
const TIP_ROW = {
  g: '좋다 줄: 날씨와 좋다의 곱입니다. 맞는 쌍이라 step마다 커지는 것이 목표입니다.',
  c: '자동차 줄: 날씨와 자동차의 곱입니다. 무작위로 뽑은 단어라 step마다 작아지는 것이 목표입니다.',
};
const STEP_NAME = ['시작', '1 step', '2 step'];
const tipVal = (name, step, v) => `${STEP_NAME[step]}에서 날씨와 ${name}의 곱은 ${v}입니다.`;

const STEP_MS = 2400;
const TWEEN_MS = 700;

function Arrow({p, color, tip}) {
  const [x, y] = px(p);
  const len = Math.hypot(x - OX, y - OY) || 1;
  const dx = (x - OX) / len;
  const dy = (y - OY) / len;
  const hx = x - dx * 10;
  const hy = y - dy * 10;
  return (
    <g {...tip}>
      <line x1={OX} y1={OY} x2={hx} y2={hy} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
      <line x1={OX} y1={OY} x2={x} y2={y} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
      <polygon points={`${x},${y} ${hx - dy * 5},${hy + dx * 5} ${hx + dy * 5},${hy - dx * 5}`} fill={color} />
    </g>
  );
}

export default function SkipgramPull() {
  const {tipProps, tipLayer} = useSvgTip();
  const [step, setStep] = useState(0);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const posRef = useRef(0);
  const reduceRef = useRef(false);

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    reduceRef.current = reduce;
    setPlaying(!reduce);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setStep((v) => (v >= LAST ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  // step이 바뀌면 화살표가 새 자리로 미끄러지듯 옮겨 간다(움직임 줄이기 설정이면 바로 이동).
  useEffect(() => {
    if (reduceRef.current || typeof window === 'undefined' || !window.requestAnimationFrame) {
      posRef.current = step;
      setPos(step);
      return undefined;
    }
    const from = posRef.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now) => {
      const f = Math.min(1, (now - t0) / TWEEN_MS);
      const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      const v = from + (step - from) * e;
      posRef.current = v;
      setPos(v);
      if (f < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [step]);

  const i0 = Math.min(Math.floor(pos), LAST - 1);
  const f = pos - i0;
  const cur = {};
  ['w', 'g', 'c'].forEach((k) => {
    cur[k] = lerp2(STATES[i0][k], STATES[i0 + 1][k], f);
  });
  const reached = Math.floor(pos + 1e-6);

  const trail = (k) => {
    const pts = STATES.slice(0, reached + 1).map((st) => st[k]);
    if (pos - reached > 1e-6) pts.push(cur[k]);
    return pts.map((p) => px(p).join(',')).join(' ');
  };

  const pg = (st) => dot(st.g, st.w);
  const pc = (st) => dot(st.c, st.w);

  const lab = {
    w: {dx: 9, dy: 5, anchor: 'start'},
    g: {dx: -9, dy: -6, anchor: 'end'},
    c: {dx: 9, dy: 14, anchor: 'start'},
  };

  const colX = [396, 440, 484];
  let note;
  if (step === 0) {
    note = `시작 상태입니다. 날씨 옆에 좋다가 나온 쌍 하나와 무작위로 뽑은 자동차 하나를 봅니다. 아직 학습 전이라 날씨와 좋다의 곱은 ${fmt(pg(S0))}이고, 자동차와의 곱은 ${fmt(pc(S0))}로 오히려 더 큽니다. Next를 눌러 보세요.`;
  } else if (step === 1) {
    note = `한 step 학습하자 좋다가 날씨 쪽으로 당겨져 날씨와의 곱이 ${fmt(pg(S0))}에서 ${fmt(pg(S1))}로 올랐습니다. 자동차는 날씨의 반대쪽으로 밀려나 곱이 ${fmt(pc(S0))}에서 ${fmt(pc(S1))}로 내려갔습니다. 날씨도 좋다 쪽으로 조금 움직였습니다.`;
  } else {
    note = `한 step 더 학습하면 좋다와 날씨는 한 방향으로 거의 겹치고(곱 ${fmt(pg(S2))}) 자동차는 반대쪽으로 더 멀어집니다(곱 ${fmt(pc(S2))}). 큰 글에서는 이런 step이 쌍마다 쌓입니다.`;
  }

  const go = (v) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(LAST, v)));
  };

  return (
    <Viz
      title="날씨 옆에 나온 좋다는 가까워지고, 자동차는 멀어진다"
      caption="2차원 화살표는 설명용입니다. 실제 벡터는 100~300칸이고, 시작 위치와 learning rate(0.5)도 설명용으로 정했습니다. 곱은 두 화살표가 같은 방향을 가리킬수록, 또 길수록 커집니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => go(step - 1)}>Prev</Btn>
        <Btn onClick={() => go(step + 1)}>Next</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
        <svg viewBox="0 0 500 300" style={{minWidth: 440}} className={s.svg} role="img" aria-label="날씨, 좋다, 자동차 세 단어의 벡터를 2차원 화살표로 놓고, 학습 두 step 동안 좋다는 날씨 쪽으로 다가가고 자동차는 날씨의 반대쪽으로 멀어지는 모습을 보여 주는 그림">
          {/* 축 */}
          <g {...tipProps(TIP_AXIS)}>
            <line x1={10} y1={OY} x2={238} y2={OY} stroke="var(--ifm-color-emphasis-300)" />
            <line x1={OX} y1={14} x2={OX} y2={286} stroke="var(--ifm-color-emphasis-300)" />
            <line x1={10} y1={OY} x2={238} y2={OY} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <line x1={OX} y1={14} x2={OX} y2={286} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          </g>

          {/* 지나온 자리 */}
          {['w', 'g', 'c'].map((k) => (
            <g key={`t${k}`} {...tipProps(TIP_TRAIL)}>
              <polyline points={trail(k)} fill="none" stroke={COL[k]} strokeWidth={1.5} strokeDasharray="2 4" opacity={0.7} />
              <polyline points={trail(k)} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            </g>
          ))}
          {STATES.slice(0, reached + 1).map((st, i) =>
            ['w', 'g', 'c'].map((k) => {
              const [x, y] = px(st[k]);
              return i < reached || pos - reached > 1e-6 ? (
                <circle key={`d${i}${k}`} cx={x} cy={y} r={3.5} fill="var(--ifm-background-color)" stroke={COL[k]} strokeWidth={1.5} />
              ) : null;
            })
          )}

          {/* 화살표 */}
          {['c', 'g', 'w'].map((k) => (
            <Arrow key={`a${k}`} p={cur[k]} color={COL[k]} tip={tipProps(TIP_ARROW[k])} />
          ))}
          <g {...tipProps(TIP_ORIGIN)}>
            <circle cx={OX} cy={OY} r={3} fill="var(--ifm-color-emphasis-600)" />
            <circle cx={OX} cy={OY} r={9} fill="transparent" />
          </g>
          {['w', 'g', 'c'].map((k) => {
            const [x, y] = px(cur[k]);
            return (
              <g key={`n${k}`} {...tipProps(TIP_ARROW[k])}>
                <text x={x + lab[k].dx} y={y + lab[k].dy} textAnchor={lab[k].anchor} className={s.t} style={{fontWeight: 700, fill: COL[k]}}>
                  {NAME[k]}
                </text>
                <TipMark x={x + lab[k].dx} y={y + lab[k].dy} text={NAME[k]} bold anchor={lab[k].anchor} dy={3} />
              </g>
            );
          })}

          {/* 범례 */}
          {[
            ['w', '날씨: 가운데 단어'],
            ['g', '좋다: 창 안의 옆 단어'],
            ['c', '자동차: 창 밖의 무작위 단어'],
          ].map(([k, t], i) => (
            <g key={`lg${k}`} {...tipProps(TIP_LEG[k])}>
              <rect x={258} y={12 + i * 22} width={220} height={20} fill="none" pointerEvents="all" />
              <line x1={262} y1={24 + i * 22} x2={282} y2={24 + i * 22} stroke={COL[k]} strokeWidth={3} strokeLinecap="round" />
              <text x={290} y={28 + i * 22} className={s.ts}>{t}</text>
              <TipMark x={290} y={28 + i * 22} text={t} size={11.5} anchor="start" dy={2.5} />
            </g>
          ))}
          <g {...tipProps(TIP_TRAIL)}>
            <rect x={258} y={78} width={220} height={20} fill="none" pointerEvents="all" />
            <line x1={262} y1={90} x2={282} y2={90} stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.5} strokeDasharray="2 4" />
            <text x={290} y={94} className={s.ts}>점선: 화살표 끝이 지나온 자리</text>
            <TipMark x={290} y={94} text="점선: 화살표 끝이 지나온 자리" size={11.5} anchor="start" dy={2.5} />
          </g>

          {/* 곱 표 */}
          <g {...tipProps(TIP_PTITLE)}>
            <rect x={258} y={116} width={90} height={16} fill="none" pointerEvents="all" />
            <text x={262} y={128} className={s.ts} style={{fontWeight: 700}}>날씨와의 곱</text>
            <TipMark x={262} y={128} text="날씨와의 곱" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          <rect x={colX[step] - 21} y={136} width={42} height={64} rx={6} fill="color-mix(in srgb, var(--va) 14%, transparent)" stroke="var(--va)" />
          {STEP_NAME.map((h, i) => (
            <g key={h} {...tipProps(TIP_STEPCOL[i])}>
              <rect x={colX[i] - 21} y={141} width={42} height={16} fill="none" pointerEvents="all" />
              <text x={colX[i]} y={154} textAnchor="middle" className={s.ts}>{h}</text>
              <TipMark x={colX[i]} y={154} text={h} size={11.5} dy={2.5} />
            </g>
          ))}
          <g {...tipProps(TIP_ROW.g)}>
            <rect x={258} y={164} width={44} height={16} fill="none" pointerEvents="all" />
            <text x={262} y={176} className={s.ts} style={{fill: 'var(--va)'}}>좋다</text>
            <TipMark x={262} y={176} text="좋다" size={11.5} anchor="start" dy={2.5} />
          </g>
          <g {...tipProps(TIP_ROW.c)}>
            <rect x={258} y={184} width={50} height={16} fill="none" pointerEvents="all" />
            <text x={262} y={196} className={s.ts} style={{fill: 'var(--vbad)'}}>자동차</text>
            <TipMark x={262} y={196} text="자동차" size={11.5} anchor="start" dy={2.5} />
          </g>
          {STATES.map((st, i) => (
            <g key={`row${i}`}>
              <g {...tipProps(tipVal('좋다', i, fmt(pg(st))))}>
                <rect x={colX[i] - 20} y={162} width={40} height={18} fill="none" pointerEvents="all" />
                <text x={colX[i]} y={176} textAnchor="middle" className={s.t} style={{fontWeight: i === step ? 700 : 400}}>{fmt(pg(st))}</text>
              </g>
              <g {...tipProps(tipVal('자동차', i, fmt(pc(st))))}>
                <rect x={colX[i] - 20} y={182} width={40} height={18} fill="none" pointerEvents="all" />
                <text x={colX[i]} y={196} textAnchor="middle" className={s.t} style={{fontWeight: i === step ? 700 : 400}}>{fmt(pc(st))}</text>
              </g>
            </g>
          ))}
          <text x={262} y={228} className={s.ts}>좋다의 곱은 오르고,</text>
          <text x={262} y={246} className={s.ts}>자동차의 곱은 내려갑니다.</text>
        </svg>
      </div>
      {tipLayer}
      </div>
      <Note>{note}</Note>
    </Viz>
  );
}
