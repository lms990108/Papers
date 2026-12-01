import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../Viz';

// schema {"age": 정수}에서 {"age": 32}를 token 한 걸음씩 쓴다.
// 매 걸음 후보 10칸의 비율(소프트맥스)과, 문법이 허용하지 않는 칸을 가린 뒤 다시 계산한 비율을 보여 준다.
// 네 번째 걸음(값 자리)의 logit은 structured-output 문서의 계산 예와 같다: " 3.0, 3 2.0, 2 1.0, N 0.0.
// 문서 예의 후보 4개 밖의 칸은 logit -6으로 두어 비율이 0에 가깝다(소수 셋째 자리까지 문서 숫자와 같다).

const VOCAB = ['{', '"age"', ':', '"', '2', '3', 'N', ',', '}', '<끝>'];
const HINT = ['객체 시작', 'key', '구분', '문자열 시작', '', '', '글자', '쉼표', '객체 끝', '출력 끝'];
const OUT = ['{', '"age"', ': ', '"', '2', '3', 'N', ', ', '}', ''];

//          {     "age"  :     "     2     3     N     ,     }     <끝>
const STEPS = [
  {state: '객체 시작 자리 → { 만 가능', allow: [0], logit: [2.8, 0.6, -1, 1.2, -2, 0.4, -1.5, -2, -1.2, -0.5]},
  {state: '필드 이름 자리 → "age"만 가능', allow: [1], logit: [-1, 2.6, -2, 1.4, -2, -2, -1, -1.5, 0.5, -3]},
  {state: '필드 이름 뒤 → : 만 가능', allow: [2], logit: [-3, -1, 3.0, -1, -2, -2, -1.5, 1.0, 0.8, -3]},
  {state: '값 자리(정수) → 숫자만 가능', allow: [4, 5], logit: [-6, -6, -6, 3.0, 1.0, 2.0, 0.0, -6, -6, -6]},
  {state: '숫자 뒤 → 숫자 또는 } 가능', allow: [4, 5, 8], logit: [-3, -3, -2, 0.2, 2.0, 0.5, -0.5, 2.6, 1.5, -1]},
  {state: '숫자 뒤 → 숫자 또는 } 가능', allow: [4, 5, 8], logit: [-3, -3, -2, 0.2, 1.2, 0.8, -0.5, 2.0, 2.5, -1]},
  {state: '객체를 닫은 뒤 → 끝만 가능', allow: [9], logit: [0.5, -1, -2, -1, -2, -2, -2, 0.3, 2.0, 1.5]},
];

const argmax = (a) => a.reduce((b, v, i) => (v > a[b] ? i : b), 0);

export function computeFrame(i, mask) {
  const st = STEPS[i];
  const e = st.logit.map((v) => Math.exp(v));
  const z = e.reduce((a, b) => a + b, 0);
  const p = e.map((v) => v / z);
  const ok = (j) => st.allow.indexOf(j) >= 0;
  const zk = st.allow.reduce((a, j) => a + e[j], 0);
  const q = mask ? e.map((v, j) => (ok(j) ? v / zk : 0)) : p;
  const pick = argmax(q);
  const outside = p.reduce((a, v, j) => (ok(j) ? a : a + v), 0);
  return {p, q, pick, valid: ok(pick), outside, allowN: st.allow.length};
}

const PICKS_ON = STEPS.map((_, i) => computeFrame(i, true).pick);
const BREAK_OFF = STEPS.findIndex((_, i) => !computeFrame(i, false).valid);

const NOTES_ON = [
  '문법 상태가 객체 시작 자리라서 { 하나만 남습니다. 나머지 아홉 칸은 가려져 비율이 0이 되고, 남은 한 칸이 1.000이 됩니다.',
  'schema의 필드 이름은 age뿐이라 "age" 하나만 남습니다(key를 token 하나로 단순화했습니다).',
  '필드 이름 뒤에는 : 만 올 수 있습니다. 모델이 쉼표나 }에 비율을 주었어도 가려집니다.',
  '값 자리에는 숫자만 허용됩니다. 가장 높던 "(0.644)와 N(0.032), 그 밖의 칸이 가려지고 3과 2만 남습니다. 3은 7.389 ÷ 10.107 ≈ 0.731, 2는 0.269로 다시 계산됩니다. 본문 계산과 같은 숫자입니다.',
  '숫자 뒤에는 숫자나 }만 올 수 있습니다. 모델이 가장 높게 본 쉼표는 필드가 age 하나뿐이라 가려지고, 남은 셋에서 비율을 다시 맞춰 2가 뽑힙니다.',
  '숫자를 이어 쓸지 객체를 닫을지는 아직 열려 있고, 쉼표는 여전히 가려집니다. 남은 셋 중 } 의 비율이 가장 높아 객체를 닫습니다.',
  '객체를 닫은 뒤에는 끝만 허용됩니다. 직전에 가장 높던 }(한 번 더 닫기)도 가려집니다. 끝까지 쓰인 {"age": 32}는 schema의 문법 안에 있습니다.',
];

function noteOff(i, f) {
  if (!f.valid) {
    return '가장 높은 칸이 값 자리의 따옴표(0.644)입니다. 정수 자리에 문자열이 시작되어 {"age": "서른"} 같은 출력이 됩니다. 파싱은 되어도 schema에는 어긋납니다. 여기서 출력이 깨져 더 진행하지 않습니다.';
  }
  return `마스크가 없어도 이번 걸음은 가장 높은 칸이 문법 안에 있어 지나갑니다. 다만 문법 밖 token에도 비율 합 ${fmt(f.outside, 3)}이 남아 있어서, 이 비율이 큰 걸음에서는 언제든 문법 밖 칸이 뽑힐 수 있습니다.`;
}

const W = 540;
const H = 356;
const Y0 = 66;
const ROW = 26;
const BX = 140;
const BW = 186;

export default function TokenMask() {
  const [step, setStep] = useState(0);
  const [mask, setMask] = useState(true);
  const [playing, setPlaying] = useState(false);
  const last = mask ? STEPS.length - 1 : BREAK_OFF;
  const cur = Math.min(step, last);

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
    const id = setInterval(() => setStep((v) => (v >= last ? 0 : v + 1)), 2300);
    return () => clearInterval(id);
  }, [playing, last]);

  const f = computeFrame(cur, mask);
  const st = STEPS[cur];
  const before = PICKS_ON.slice(0, cur).map((j) => OUT[j]).join('');
  const broken = !f.valid;
  const outCol = broken ? 'var(--vbad)' : 'var(--vok)';
  const mono = {fontFamily: 'var(--ifm-font-family-monospace)'};

  return (
    <Viz
      title="문법이 다음 token 후보를 지우는 과정"
      caption={'schema {"age": 정수}에서 {"age": 32}를 쓰는 일곱 걸음입니다. 위쪽 막대는 모델이 준 비율, 초록 막대는 허용되지 않는 칸을 가린 뒤 다시 계산한 비율입니다. 회색 취소선 칸이 가려진 token이고, 굵은 테두리가 이번에 뽑힌 칸입니다. 숫자는 설명용이고 뽑기는 남은 칸 중 가장 높은 것으로 고정했습니다.'}
    >
      <Controls>
        <span className={s.ts}>문법 마스크</span>
        <Btn on={mask} onClick={() => { setMask(true); }}>켬</Btn>
        <Btn on={!mask} onClick={() => { setMask(false); setStep((v) => Math.min(v, BREAK_OFF)); }}>끔</Btn>
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(last, cur + 1)); }}>다음 걸음</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, cur - 1)); }}>이전 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="token 후보 열 칸의 확률 막대와 문법 마스크로 가려지는 칸">
        <text x={12} y={20} className={s.ts}>지금까지 출력</text>
        <text x={104} y={20} className={s.t} style={mono}>
          <tspan>{before}</tspan>
          <tspan fill={outCol} fontWeight={700}>{OUT[f.pick]}</tspan>
          <tspan fill="var(--ifm-color-emphasis-500)">{cur === STEPS.length - 1 && f.valid ? '' : '▌'}</tspan>
        </text>
        <text x={12} y={42} className={s.ts}>문법 상태</text>
        <text x={104} y={42} className={s.t} style={{fill: broken ? 'var(--vbad)' : undefined}}>
          {broken ? `${st.state} (형식 깨짐)` : st.state}
        </text>
        <line x1={10} y1={52} x2={W - 10} y2={52} stroke="var(--vgrid)" />

        {VOCAB.map((tk, i) => {
          const y = Y0 + i * ROW;
          const allowed = STEPS[cur].allow.indexOf(i) >= 0;
          const hidden = mask && !allowed;
          const bad = !mask && !allowed;
          const isPick = f.pick === i;
          const p = f.p[i];
          const q = f.q[i];
          const topFill = hidden ? 'var(--ifm-color-emphasis-300)' : bad ? 'var(--vbad)' : 'var(--va)';
          const num = mask ? (allowed ? `${fmt(p, 3)} → ${fmt(q, 3)}` : `${fmt(p, 3)} → 0`) : fmt(p, 3);
          let tag = '허용';
          let tagCol = 'var(--vok)';
          if (hidden) { tag = '가림'; tagCol = 'var(--ifm-color-emphasis-600)'; }
          if (bad) { tag = '문법 밖'; tagCol = 'var(--vbad)'; }
          return (
            <g key={tk}>
              {isPick ? (
                <rect x={6} y={y - 3} width={W - 12} height={ROW - 2} rx={6} fill={`color-mix(in srgb, ${outCol} 10%, transparent)`} stroke={outCol} strokeWidth={2.2} />
              ) : null}
              <text x={14} y={y + 14} className={s.t} style={{...mono, fill: hidden ? 'var(--ifm-color-emphasis-500)' : undefined, textDecoration: hidden ? 'line-through' : 'none'}}>
                {tk}
              </text>
              <text x={BX - 8} y={y + 14} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>{HINT[i]}</text>
              <rect x={BX} y={y + 1} width={BW} height={7} rx={2} fill="var(--ifm-color-emphasis-100)" />
              <rect x={BX} y={y + 1} width={Math.max(0, p * BW)} height={7} rx={2} fill={topFill} opacity={hidden ? 0.9 : 1} />
              {mask && allowed ? <rect x={BX} y={y + 10} width={Math.max(0, q * BW)} height={7} rx={2} fill="var(--vok)" /> : null}
              <text x={BX + BW + 10} y={y + 14} className={s.ts} style={{fontVariantNumeric: 'tabular-nums', fill: hidden ? 'var(--ifm-color-emphasis-500)' : undefined}}>{num}</text>
              <text x={W - 14} y={y + 14} textAnchor="end" className={s.ts} style={{fill: tagCol, fontWeight: isPick ? 700 : 400}}>{isPick ? `${tag} · 뽑힘` : tag}</text>
            </g>
          );
        })}
        <g>
          <rect x={14} y={H - 20} width={10} height={7} rx={2} fill="var(--va)" />
          <text x={30} y={H - 13} className={s.ts}>모델 비율</text>
          <rect x={110} y={H - 20} width={10} height={7} rx={2} fill="var(--vok)" />
          <text x={126} y={H - 13} className={s.ts}>가린 뒤 다시 계산한 비율</text>
          <rect x={290} y={H - 20} width={10} height={7} rx={2} fill="var(--vbad)" />
          <text x={306} y={H - 13} className={s.ts}>마스크 없이 문법 밖인 칸</text>
        </g>
      </svg>
      <Stats>
        <Stat label="걸음" value={mask ? `${cur + 1} / ${STEPS.length}` : `${cur + 1} / ${BREAK_OFF + 1} (중단)`} />
        <Stat label="문법이 허용한 칸" value={`${f.allowN} / ${VOCAB.length}`} />
        <Stat label="문법 밖 비율 합" value={fmt(f.outside, 3)} tone={mask ? undefined : 'bad'} />
        <Stat label="결과" value={broken ? 'schema 위반' : '문법 안'} tone={broken ? 'bad' : 'good'} />
      </Stats>
      <Note>{mask ? NOTES_ON[cur] : noteOff(cur, f)}</Note>
    </Viz>
  );
}
