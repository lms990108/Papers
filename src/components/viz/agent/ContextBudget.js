import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';
import {buildFrames, LIMIT, TRIG, SYS, RES, SUMM} from './contextBudgetSim';

// 코딩 에이전트의 12단계 작업을 한 단계씩 따라가며 context가 자라는 모습을 전략 세 가지로 비교한다.
// 계산은 contextBudgetSim.js에 있고 문서 "계산" 절의 표와 같은 값이다(모두 설명용 가정).
//   시스템·도구 정의 6,000 / 단계마다 대화 500 + 도구 결과 3,000 / 한계 40,000
// 막대 하나가 한 step 뒤의 context 전체다. 이미 지난 step은 옅게 남겨 자라는 흐름을 보인다.

// 폭 420 안에 14칸을 넣어 휴대폰(약 330px)에서도 스크롤 없이 글자가 9px 안팎으로 보이게 한다.
const W = 420;
const H = 252;
const X0 = 36; // 첫 막대 영역 왼쪽
const X1 = 408; // 마지막 막대 영역 오른쪽
const BASE = 188; // 막대 바닥선
const MAXH = 170; // 44,000 token 높이(가장 높은 막대 41,000 위에 숫자 자리가 남는다)
const MAXTOK = 44000;
const SLOTS = 14; // 가장 긴 전략(compaction)의 step 수
const SLOT = (X1 - X0) / SLOTS;
const BW = 19;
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
const LEGEND = {
  sys: '시스템·도구 정의',
  chat: '모델 출력',
  res: '도구 결과',
  sum: '요약',
};

const num = (n) => n.toLocaleString('en-US');

// hover 풀이: 막대 조각 종류별 설명
const segTip = (seg) => {
  const n = num(seg.tokens);
  switch (seg.kind) {
    case 'sys':
      return `시스템 prompt와 도구 정의입니다. ${n} token이고 모든 호출의 맨 앞에 같은 내용으로 실립니다.`;
    case 'chat':
      return `모델이 낸 출력 ${n} token입니다. 이 단계의 응답이 기록에 남아 다음 호출에도 다시 실립니다.`;
    case 'res':
      return `도구가 돌려준 결과 ${n} token입니다. 파일 내용이나 로그처럼 단계마다 붙고 보통 가장 빨리 커집니다.`;
    case 'clr':
      return `지워진 도구 결과입니다. 원문 ${num(RES)} token이 자리표시자 ${n} token으로 바뀌어 내용은 context에 없습니다.`;
    case 'old':
      return `요약 대상입니다. 시스템 부분을 뺀 기록 전체가 곧 요약 하나(${num(SUMM)} token)로 바뀝니다.`;
    default:
      return `요약 ${n} token입니다. 요약 대상이던 기록이 이 크기로 줄었고 요약이 빠뜨린 내용은 복구할 수 없습니다.`;
  }
};
const TIP_LIMIT = `context 한계입니다. 이 설명용 예에서는 ${num(LIMIT)} token이고 입력이 이보다 크면 요청을 보낼 수 없습니다. 실제 모델의 한도는 더 큽니다.`;
const TIP_TRIG = `compaction이 작동하는 기준선입니다. context가 ${num(TRIG)} token 이상이 되면 기록을 요약합니다.`;
const TIP_AXIS = '모델을 한 번 부르고 도구 결과를 받아 붙인 것이 한 step입니다. 막대 하나는 그 step이 끝난 뒤의 context 전체입니다.';
const tipStep = (label) =>
  label === '요약'
    ? '요약이 끝난 직후의 막대입니다. 바로 앞 막대의 기록이 초록 요약 한 칸으로 줄었습니다.'
    : label === '0'
      ? `작업을 시작하는 시점입니다. context에는 시스템 prompt와 도구 정의 ${num(SYS)} token뿐입니다.`
      : `${label}단계가 끝난 뒤의 context입니다.`;
const TIP_LEGEND = {
  sys: '시스템 prompt와 도구 정의입니다. 모든 호출의 맨 앞에 같은 내용으로 실립니다.',
  chat: '모델이 단계마다 낸 출력입니다.',
  res: '도구가 단계마다 돌려준 결과입니다. 파일 내용, 로그, 검색 결과가 여기에 들어갑니다.',
  sum: 'compaction이 기록을 줄여 만든 요약입니다.',
};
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
  const {tipProps, tipLayer} = useSvgTip();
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
      caption="막대 하나가 한 step 뒤의 context 전체이고 가장 최근 막대만 진하게 그립니다. 회색은 시스템 prompt와 도구 정의, 파랑은 모델 출력, 주황은 도구 결과, 초록은 요약입니다. 점선 테두리의 옅은 조각은 지워진 도구 결과이거나 요약 대상이고, 가로축의 '요약'은 compaction이 끝난 직후의 막대입니다. token 값과 한계는 모두 설명용입니다."
    >
      <Controls>
        <span className={s.ts}>전략</span>
        {MODE_ORDER.map((m) => (
          <Btn key={m} on={mode === m} onClick={() => choose(m)}>{MODES[m]}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => (playing ? setPlaying(false) : idx >= last ? restart() : setPlaying(true))}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => manual(idx + 1)}>Next</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={`${MODES[mode]} 전략으로 12단계 작업을 할 때 step마다의 context 크기`}>
        <line x1={X0 - 6} y1={BASE} x2={X1} y2={BASE} stroke="var(--ifm-color-emphasis-500)" />
        {[0, 20000].map((t) => (
          <text key={t} x={X0 - 10} y={BASE - hpx(t) + 4} textAnchor="end" className={s.ts}>{t === 0 ? '0' : '20k'}</text>
        ))}
        <line x1={X0 - 6} y1={limitY} x2={X1} y2={limitY} stroke="var(--vbad)" strokeWidth={1.5} strokeDasharray="6 4" />
        <text x={X0 - 10} y={limitY + 4} textAnchor="end" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>40k</text>
        <text x={X1} y={limitY - 5} textAnchor="end" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>한계 {num(LIMIT)}</text>
        <TipMark x={X1} y={limitY - 5} text={`한계 ${num(LIMIT)}`} size={11.5} bold anchor="end" />
        <line x1={X0 - 6} y1={limitY} x2={X1} y2={limitY} stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...tipProps(TIP_LIMIT)} />
        <rect x={X1 - 80} y={limitY - 18} width={80} height={14} fill="none" pointerEvents="all" {...tipProps(TIP_LIMIT)} />
        {mode === 'compact' ? (
          <g>
            <line x1={X0 - 6} y1={trigY} x2={X1} y2={trigY} stroke="var(--vc)" strokeWidth={1} strokeDasharray="2 4" />
            <text x={X1} y={trigY - 4} textAnchor="end" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700}}>trigger {num(TRIG)}</text>
            <TipMark x={X1} y={trigY - 4} text={`trigger ${num(TRIG)}`} size={11.5} bold anchor="end" />
            <line x1={X0 - 6} y1={trigY} x2={X1} y2={trigY} stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...tipProps(TIP_TRIG)} />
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
                    {...tipProps(segTip(seg))}
                  />
                );
              })}
              {cur ? (
                <rect x={x - 1} y={y - 1} width={BW + 2} height={BASE - y + 2} fill="none" stroke={fr.over ? 'var(--vbad)' : 'var(--ifm-font-color-base)'} strokeWidth={2} />
              ) : null}
              {cur ? (
                <text x={x + BW / 2} y={y - 6} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: fr.over ? 'var(--vbad)' : undefined}}>{num(fr.ctx)}</text>
              ) : null}
              <g {...tipProps(tipStep(fr.label))}>
                <rect x={x - 3} y={BASE + 3} width={BW + 6} height={16} fill="none" pointerEvents="all" />
                <text x={x + BW / 2} y={BASE + 15} textAnchor="middle" className={s.ts} style={cur ? {fontWeight: 700} : undefined}>{fr.label}</text>
              </g>
            </g>
          );
        })}
        <g {...tipProps(TIP_AXIS)}>
          <rect x={(X0 + X1) / 2 - 36} y={BASE + 21} width={72} height={16} fill="none" pointerEvents="all" />
          <text x={(X0 + X1) / 2} y={BASE + 33} textAnchor="middle" className={s.ts}>step(단계)</text>
          <TipMark x={(X0 + X1) / 2} y={BASE + 33} text="step(단계)" size={11.5} />
        </g>
        {[['sys', 8], ['chat', 142], ['res', 222], ['sum', 302]].map(([k, lx]) => (
          <g key={k} transform={`translate(${lx}, ${H - 18})`} {...tipProps(TIP_LEGEND[k])}>
            <rect width={12} height={12} fill={FILL[k]} />
            <text x={18} y={11} className={s.ts}>{LEGEND[k]}</text>
            <TipMark x={18} y={11} text={LEGEND[k]} size={11.5} anchor="start" />
          </g>
        ))}
      </svg>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="현재 context (token)" value={num(f.ctx)} tone={f.over ? 'bad' : undefined} />
        <Stat label="누적 입력 token" value={num(f.cum)} />
        <Stat label={`한계 ${num(LIMIT)}`} value={f.over ? '초과, 작업 중단' : `여유 ${num(LIMIT - f.ctx)}`} tone={f.over ? 'bad' : atEnd ? 'good' : undefined} />
        <Stat label="step" value={`${idx} / ${last}`} />
      </Stats>
      <Note>{f.note}</Note>
      {f.lost ? <Note>{`잃은 것: ${f.lost}`}</Note> : null}
    </Viz>
  );
}
