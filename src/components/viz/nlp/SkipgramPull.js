import React, {useEffect, useRef, useState} from 'react';
import {Viz, Controls, Btn, Note, fmt, styles as s} from '../Viz';

// 날씨(가운데 단어), 좋다(창 안의 옆 단어), 자동차(창 밖에서 무작위로 뽑은 단어)를 2차원 화살표로 놓고,
// 본문 "곱을 키우고 줄이기"의 학습 규칙을 두 걸음 적용한다. 수치는 설명용이다.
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
const STEP_MS = 2400;
const TWEEN_MS = 700;

function Arrow({p, color}) {
  const [x, y] = px(p);
  const len = Math.hypot(x - OX, y - OY) || 1;
  const dx = (x - OX) / len;
  const dy = (y - OY) / len;
  const hx = x - dx * 10;
  const hy = y - dy * 10;
  return (
    <g>
      <line x1={OX} y1={OY} x2={hx} y2={hy} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
      <polygon points={`${x},${y} ${hx - dy * 5},${hy + dx * 5} ${hx + dy * 5},${hy - dx * 5}`} fill={color} />
    </g>
  );
}

export default function SkipgramPull() {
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
    note = `시작 상태입니다. 날씨 옆에 좋다가 나온 쌍 하나와 무작위로 뽑은 자동차 하나를 봅니다. 아직 학습 전이라 날씨와 좋다의 곱은 ${fmt(pg(S0))}이고, 자동차와의 곱은 ${fmt(pc(S0))}로 오히려 더 큽니다. 다음 걸음을 눌러 보세요.`;
  } else if (step === 1) {
    note = `한 걸음 학습하자 좋다가 날씨 쪽으로 당겨져 날씨와의 곱이 ${fmt(pg(S0))}에서 ${fmt(pg(S1))}로 올랐습니다. 자동차는 날씨의 반대쪽으로 밀려나 곱이 ${fmt(pc(S0))}에서 ${fmt(pc(S1))}로 내려갔습니다. 날씨도 좋다 쪽으로 조금 움직였습니다.`;
  } else {
    note = `한 걸음 더 학습하면 좋다와 날씨는 한 방향으로 거의 겹치고(곱 ${fmt(pg(S2))}) 자동차는 반대쪽으로 더 멀어집니다(곱 ${fmt(pc(S2))}). 큰 글에서는 이런 걸음이 쌍마다 쌓입니다.`;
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
        <Btn onClick={() => go(step - 1)}>이전 걸음</Btn>
        <Btn onClick={() => go(step + 1)}>다음 걸음</Btn>
      </Controls>
      <div style={{overflowX: 'auto'}}>
        <svg viewBox="0 0 500 300" style={{minWidth: 440}} className={s.svg} role="img" aria-label="날씨, 좋다, 자동차 세 단어의 벡터를 2차원 화살표로 놓고, 학습 두 걸음 동안 좋다는 날씨 쪽으로 다가가고 자동차는 날씨의 반대쪽으로 멀어지는 모습을 보여 주는 그림">
          {/* 축 */}
          <line x1={10} y1={OY} x2={238} y2={OY} stroke="var(--ifm-color-emphasis-300)" />
          <line x1={OX} y1={14} x2={OX} y2={286} stroke="var(--ifm-color-emphasis-300)" />

          {/* 지나온 자리 */}
          {['w', 'g', 'c'].map((k) => (
            <polyline key={`t${k}`} points={trail(k)} fill="none" stroke={COL[k]} strokeWidth={1.5} strokeDasharray="2 4" opacity={0.7} />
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
            <Arrow key={`a${k}`} p={cur[k]} color={COL[k]} />
          ))}
          <circle cx={OX} cy={OY} r={3} fill="var(--ifm-color-emphasis-600)" />
          {['w', 'g', 'c'].map((k) => {
            const [x, y] = px(cur[k]);
            return (
              <text key={`n${k}`} x={x + lab[k].dx} y={y + lab[k].dy} textAnchor={lab[k].anchor} className={s.t} style={{fontWeight: 700, fill: COL[k]}}>
                {NAME[k]}
              </text>
            );
          })}

          {/* 범례 */}
          {[
            ['w', '날씨: 가운데 단어'],
            ['g', '좋다: 창 안의 옆 단어'],
            ['c', '자동차: 창 밖의 무작위 단어'],
          ].map(([k, t], i) => (
            <g key={`lg${k}`}>
              <line x1={262} y1={24 + i * 22} x2={282} y2={24 + i * 22} stroke={COL[k]} strokeWidth={3} strokeLinecap="round" />
              <text x={290} y={28 + i * 22} className={s.ts}>{t}</text>
            </g>
          ))}
          <line x1={262} y1={90} x2={282} y2={90} stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.5} strokeDasharray="2 4" />
          <text x={290} y={94} className={s.ts}>점선: 화살표 끝이 지나온 자리</text>

          {/* 곱 표 */}
          <text x={262} y={128} className={s.ts} style={{fontWeight: 700}}>날씨와의 곱</text>
          <rect x={colX[step] - 21} y={136} width={42} height={64} rx={6} fill="color-mix(in srgb, var(--va) 14%, transparent)" stroke="var(--va)" />
          {['시작', '1걸음', '2걸음'].map((h, i) => (
            <text key={h} x={colX[i]} y={154} textAnchor="middle" className={s.ts}>{h}</text>
          ))}
          <text x={262} y={176} className={s.ts} style={{fill: 'var(--va)'}}>좋다</text>
          <text x={262} y={196} className={s.ts} style={{fill: 'var(--vbad)'}}>자동차</text>
          {STATES.map((st, i) => (
            <g key={`row${i}`}>
              <text x={colX[i]} y={176} textAnchor="middle" className={s.t} style={{fontWeight: i === step ? 700 : 400}}>{fmt(pg(st))}</text>
              <text x={colX[i]} y={196} textAnchor="middle" className={s.t} style={{fontWeight: i === step ? 700 : 400}}>{fmt(pc(st))}</text>
            </g>
          ))}
          <text x={262} y={228} className={s.ts}>좋다의 곱은 오르고,</text>
          <text x={262} y={246} className={s.ts}>자동차의 곱은 내려갑니다.</text>
        </svg>
      </div>
      <Note>{note}</Note>
    </Viz>
  );
}
