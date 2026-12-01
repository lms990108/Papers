import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {buildFrames, LIMIT, TRIG} from './contextBudgetSim';

// 코딩 에이전트의 12단계 작업을 한 걸음씩 따라가며 context가 자라는 모습을 전략 세 가지로 비교한다.
// 계산은 contextBudgetSim.js에 있고 문서 "계산" 절의 표와 같은 값이다(모두 설명용 가정).
//   시스템·도구 정의 6,000 / 단계마다 대화 500 + 도구 결과 3,000 / 한계 40,000
// 막대 하나가 한 걸음 뒤의 context 전체다. 이미 지난 걸음은 옅게 남겨 자라는 흐름을 보인다.

const W = 540;
const H = 306;
const X0 = 46; // 첫 막대 영역 왼쪽
const X1 = 528; // 마지막 막대 영역 오른쪽
const BASE = 238; // 막대 바닥선
const MAXH = 192; // 48,000 token 높이
const MAXTOK = 48000;
const SLOTS = 14; // 가장 긴 전략(compaction)의 걸음 수
const SLOT = (X1 - X0) / SLOTS;
const BW = 22;
const STEP_MS = 1900;

const MODES = {
  none: '그대로',
  clear: '도구 결과 정리',
  compact: 'compaction',
};
const MODE_ORDER = ['none', 'clear', 'compact'];

const FILL = {
  sys: 'color-mix(in srgb, var(--ifm-color-emphasis-500) 55%, transparent)',
  chat: 'color-mix(in srgb, var(--va) 70%, transparent)',
  res: 'color-mix(in srgb, var(--vb) 75%, transparent)',
  clr: 'color-mix(in srgb, var(--ifm-color-emphasis-400) 60%, transparent)',
  old: 'color-mix(in srgb, var(--ifm-color-emphasis-300) 70%, transparent)',
  sum: 'color-mix(in srgb, var(--vok) 75%, transparent)',
};
const KIND_LABEL = {
  sys: '시스템 prompt와 도구 정의',
  chat: '모델 출력',
  res: '도구 결과',
  clr: '지워진 도구 결과(자리표시자)',
  old: '요약 대상',
  sum: '요약',
};

const LEGEND = {
  sys: '시스템·도구 정의',
  chat: '대화(모델 출력)',
  res: '도구 결과',
  clr: '지워진 도구 결과 · 요약 대상',
  sum: '요약',
};

const num = (n) => n.toLocaleString('en-US');
const hpx = (t) => (t / MAXTOK) * MAXH;

function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

export default function ContextBudget() {
  const [mode, setMode] = useState('none');
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frames = buildFrames(mode);
  const last = frames.length - 1;
  const f = frames[Math.min(idx, last)];

  useEffect(() => {
    setPlaying(!reducedMotion());
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setIdx((v) => Math.min(v + 1, last)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, last]);

  useEffect(() => {
    if (playing && idx >= last) setPlaying(false);
  }, [playing, idx, last]);

  const restart = () => {
    setIdx(0);
    setPlaying(!reducedMotion());
  };
  const choose = (m) => {
    setMode(m);
    restart();
  };
  const manual = (v) => {
    setPlaying(false);
    setIdx(Math.max(0, Math.min(last, v)));
  };

  const limitY = BASE - hpx(LIMIT);
  const trigY = BASE - hpx(TRIG);
  const shown = frames.slice(0, idx + 1);
  const atEnd = idx === last;

  return (
    <Viz
      title="같은 12단계 작업에서 context는 어떻게 자라고, 줄이면 무엇이 달라지는가"
      caption="막대 하나가 한 걸음 뒤의 context 전체이고 가장 최근 막대만 진하게 그립니다. 회색은 시스템 prompt와 도구 정의, 파랑은 모델 출력, 주황은 도구 결과, 초록은 요약입니다. 점선 회색 조각은 지워진 도구 결과이거나 요약 대상입니다. token 값과 한계는 모두 설명용입니다."
    >
      <Controls>
        <span className={s.ts}>전략</span>
        {MODE_ORDER.map((m) => (
          <Btn key={m} on={mode === m} onClick={() => choose(m)}>{MODES[m]}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => (playing ? setPlaying(false) : idx >= last ? restart() : setPlaying(true))}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => manual(idx + 1)}>다음 걸음</Btn>
        <Btn onClick={() => manual(idx - 1)}>이전 걸음</Btn>
        <Btn onClick={restart}>처음으로</Btn>
      </Controls>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={`${MODES[mode]} 전략으로 12단계 작업을 할 때 걸음마다의 context 크기`}>
        <line x1={X0 - 6} y1={BASE} x2={X1} y2={BASE} stroke="var(--ifm-color-emphasis-500)" />
        {[0, 20000].map((t) => (
          <text key={t} x={X0 - 10} y={BASE - hpx(t) + 4} textAnchor="end" className={s.ts}>{t === 0 ? '0' : '20k'}</text>
        ))}
        <line x1={X0 - 6} y1={limitY} x2={X1} y2={limitY} stroke="var(--vbad)" strokeWidth={1.5} strokeDasharray="6 4" />
        <text x={X0 - 10} y={limitY + 4} textAnchor="end" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>40k</text>
        <text x={X1} y={limitY - 5} textAnchor="end" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>한계 {num(LIMIT)}</text>
        {mode === 'compact' ? (
          <g>
            <line x1={X0 - 6} y1={trigY} x2={X1} y2={trigY} stroke="var(--vc)" strokeWidth={1} strokeDasharray="2 4" />
            <text x={X1} y={trigY - 4} textAnchor="end" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700}}>trigger {num(TRIG)}</text>
          </g>
        ) : null}
        {shown.map((fr, i) => {
          const cur = i === idx;
          const x = X0 + i * SLOT + (SLOT - BW) / 2;
          let y = BASE;
          return (
            <g key={`${mode}-${i}`} opacity={cur ? 1 : 0.5}>
              {fr.segs.map((seg, j) => {
                const h = Math.max(hpx(seg.tokens), seg.kind === 'clr' ? 1.5 : 0);
                y -= h;
                const dashed = seg.kind === 'clr' || seg.kind === 'old';
                return (
                  <rect
                    key={j}
                    x={x}
                    y={y}
                    width={BW}
                    height={h}
                    fill={FILL[seg.kind]}
                    stroke={dashed ? 'var(--ifm-color-emphasis-600)' : 'var(--ifm-background-color)'}
                    strokeWidth={dashed ? 0.75 : 0.5}
                    strokeDasharray={dashed ? '3 2' : undefined}
                  >
                    <title>{`${KIND_LABEL[seg.kind]} ${num(seg.tokens)} token`}</title>
                  </rect>
                );
              })}
              {cur ? (
                <rect x={x - 1} y={y - 1} width={BW + 2} height={BASE - y + 2} fill="none" stroke={fr.over ? 'var(--vbad)' : 'var(--ifm-font-color-base)'} strokeWidth={2} />
              ) : null}
              {cur ? (
                <text x={x + BW / 2} y={y - 6} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: fr.over ? 'var(--vbad)' : undefined}}>{num(fr.ctx)}</text>
              ) : null}
              <text x={x + BW / 2} y={BASE + 15} textAnchor="middle" className={s.ts} style={cur ? {fontWeight: 700} : undefined}>{fr.label}</text>
            </g>
          );
        })}
        <text x={(X0 + X1) / 2} y={BASE + 31} textAnchor="middle" className={s.ts}>걸음(단계). 7→는 compaction 직후</text>
        {[['sys', 28, H - 30], ['chat', 200, H - 30], ['res', 300, H - 30], ['clr', 28, H - 12], ['sum', 290, H - 12]].map(([k, lx, ly]) => (
          <g key={k} transform={`translate(${lx}, ${ly})`}>
            <rect width={12} height={12} fill={FILL[k]} stroke={k === 'clr' ? 'var(--ifm-color-emphasis-600)' : 'none'} strokeDasharray={k === 'clr' ? '3 2' : undefined} />
            <text x={18} y={11} className={s.ts}>{LEGEND[k]}</text>
          </g>
        ))}
      </svg>
      <Stats>
        <Stat label="현재 context (token)" value={num(f.ctx)} tone={f.over ? 'bad' : undefined} />
        <Stat label="누적 입력 token" value={num(f.cum)} />
        <Stat label={`한계 ${num(LIMIT)}`} value={f.over ? '초과, 작업 중단' : `여유 ${num(LIMIT - f.ctx)}`} tone={f.over ? 'bad' : atEnd ? 'good' : undefined} />
        <Stat label="걸음" value={`${idx} / ${last}`} />
      </Stats>
      <Note>{f.note}</Note>
      {f.lost ? <Note>{`잃은 것: ${f.lost}`}</Note> : null}
    </Viz>
  );
}
