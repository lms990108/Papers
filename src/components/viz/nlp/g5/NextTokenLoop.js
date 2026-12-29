import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {VOCAB, ROUNDS, PROMPT, TEMPS, simulate} from './nextTokenLoopSim';
import {useSvgTip, TipMark} from '../../SvgTip';

// 점수 -> 비율 -> 하나 고르기 -> 이어 붙이기를 세 바퀴 돌린다. 한 step = 한 단계, 12 step.
// 점수와 뽑는 위치 u는 round마다 고정한 설명용 값이다. 계산은 nextTokenLoopSim.js에 있다.

const W = 520;
const X0 = 8;
const PHASES = ['점수', '비율', '하나 고르기', '이어 붙이기'];
// hover 풀이
const PHASE_TIPS = [
  '모델이 후보 단어마다 매기는 값입니다. 클수록 이어질 가능성이 높다고 본 것이고, 아직 합이 1이 아니라 비율은 아닙니다.',
  '점수마다 e^점수를 구해 전체 합으로 나눈 값입니다. 후보 전체의 합이 1이 됩니다.',
  '0과 1 사이 숫자 하나를 뽑아, 비율대로 나눈 칸 가운데 그 숫자가 걸친 칸의 token을 고릅니다.',
  '고른 token을 입력 맨 뒤에 붙입니다. 이 입력으로 다시 1단계부터 돕니다.',
];
const TIP_LOOP = '한 바퀴는 점수, 비율, 하나 고르기, 이어 붙이기 네 단계를 한 번 도는 것입니다. 이 예는 세 바퀴를 돕니다.';
const TIP_SEQ = 'token은 모델이 글을 쪼개 읽는 단위입니다. 이 줄이 이번 바퀴에서 모델에 넣는 입력 전체입니다.';
const TIP_CAND = '모델이 고를 수 있는 사전의 단어입니다. 이 예는 다섯 칸이고, 실제 모델은 수만 개입니다.';
const TIP_SCORE = '모델이 단어마다 낸 점수입니다. T가 1이 아니면 점수를 T로 나눈 값이 보입니다.';
const TIP_RATIO = '점수를 소프트맥스로 바꾼 값입니다. 다섯 칸의 합이 1입니다.';
const TIP_RULER = '0과 1 사이를 후보의 비율만큼의 폭으로 나눈 띠입니다. 폭이 넓은 칸일수록 뽑힐 가능성이 큽니다.';
const tipWord = (w) =>
  w === '<끝>' ? '<끝>은 반복을 멈추라는 특수 token입니다. 이 token이 뽑히면 출력이 끝납니다.' : `사전의 단어 ${w}입니다. 아래 칸과 막대에서 같은 색이 같은 단어입니다.`;
const STEP_MS = 2400;
const COLORS = ['var(--vb)', 'var(--va)', 'var(--vc)', 'var(--vok)', 'var(--ifm-color-emphasis-500)'];
const mix = (c, p) => `color-mix(in srgb, ${c} ${p}%, transparent)`;
const num = (x) => String(Number(x.toFixed(2)));

// 세로 배치
const Y_STRIP = 4;
const Y_SEQ = 98; // 입력 칸
const Y_ROW = 150; // 단어 줄 시작
const ROW_H = 26;
const Y_RULER = 312;
const H = 366;
// 가로 배치
const BAR_X = 190;
const BAR_W = 250;
const SEG_W = W - 2 * X0;

export default function NextTokenLoop() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [T, setT] = useState(1);
  const {tipProps, tipLayer} = useSvgTip();

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    setPlaying(!reduce);
  }, []);

  const total = ROUNDS.length * PHASES.length;
  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setStep((v) => (v >= total - 1 ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing, total]);

  const r = Math.floor(step / PHASES.length);
  const ph = step % PHASES.length;
  const sims = simulate(T);
  const cur = sims[r];
  const round = ROUNDS[r];
  const picks = sims.map((x) => VOCAB[x.pick]);
  // 이 round의 입력: 앞 round에서 이어 붙인 token까지
  const seq = [PROMPT].concat(picks.slice(0, r));
  // 이어 붙이기 단계에서는 방금 고른 token까지 보여 준다
  const shownSeq = ph === 3 ? seq.concat([picks[r]]) : seq;
  const winner = cur.pick;
  const p = cur.p;
  const showRatio = ph >= 1;
  const showPick = ph >= 2;

  const goto = (v) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(total - 1, v)));
  };

  const cum = [0];
  p.forEach((v, i) => cum.push(cum[i] + v));
  const ux = X0 + round.u * SEG_W;

  const top = p.reduce((b, v, i) => (v > p[b] ? i : b), 0);
  let note;
  if (ph === 0) {
    const sc = round.scores.map((v, i) => `${VOCAB[i]} ${num(v / T)}`).join(', ');
    note =
      r === 1
        ? `입력이 "${seq.join(' ')}"일 때 모델은 단어마다 점수를 냅니다. 본문의 날씨 자리와 같은 점수(오늘 0, 날씨 0, 좋다 2, 나쁘다 0)입니다.`
        : `입력이 "${seq.join(' ')}"일 때 모델은 단어마다 점수를 냅니다. 이 바퀴의 점수는 ${sc}입니다.`;
    if (T !== 1 && r !== 1) note += ` 점수는 T=${T}로 나눈 값입니다.`;
    if (T !== 1 && r === 1) note += ` 아래 숫자는 T=${T}로 나눈 값입니다.`;
  } else if (ph === 1) {
    note = `점수마다 e^점수를 구해 합으로 나누면 비율이 됩니다. 가장 큰 칸은 ${VOCAB[top]} ${fmt(p[top], 3)}입니다. T 버튼을 바꿔 같은 점수에서 비율이 어떻게 달라지는지 보세요. T가 작으면 1등 칸으로 쏠리고 크면 평평해집니다.`;
  } else if (ph === 2) {
    note = `0과 1 사이 숫자 하나를 뽑습니다(설명용으로 ${round.u}로 고정). 칸의 폭이 비율이라서 이 숫자가 걸친 칸(${VOCAB[winner]})의 token이 뽑힙니다. 비율이 큰 token일수록 자주 뽑힙니다.`;
  } else if (VOCAB[winner] === '<끝>') {
    note = `<끝>이 뽑혔습니다. 끝 token이 나오면 반복을 멈춥니다. 최종 출력은 "${seq.slice(1).join(' ')}"입니다(max_tokens에 도달해도 같은 방식으로 멈춥니다).`;
  } else {
    note = `${VOCAB[winner]}를 입력 맨 뒤에 붙입니다. 입력이 한 token 길어졌고 모델은 이 입력으로 점수부터 다시 냅니다. ${r === 0 ? '여기까지가 한 바퀴입니다.' : ''}`;
  }

  const rowY = (i) => Y_ROW + i * ROW_H;

  return (
    <Viz
      title="다음 token 반복 세 바퀴"
      caption="점수와 뽑는 위치(0.4, 0.55, 0.62)는 설명용으로 정한 값이고 사전은 본문의 네 단어에 <끝>을 더한 다섯 칸입니다. 모델이 실제로 이런 점수를 내는 것은 아닙니다. 둘째 바퀴의 점수만 본문과 같습니다. 재생하거나 다음 step으로 한 바퀴를 따라간 뒤, T 버튼으로 같은 점수에서 비율이 어떻게 달라지는지 보세요."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => goto(step - 1)}>Prev</Btn>
        <Btn onClick={() => goto(step + 1)}>Next</Btn>
        {TEMPS.map((v) => (
          <Btn key={v} on={T === v} onClick={() => setT(v)}>T = {v}</Btn>
        ))}
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{minWidth: 440}} className={s.svg} role="img" aria-label="다음 token을 만드는 점수, 비율, 하나 고르기, 이어 붙이기 네 단계를 세 바퀴 반복하며 입력이 한 token씩 길어지는 그림">
          <defs>
            <marker id="ntl-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--ifm-color-emphasis-600)" />
            </marker>
          </defs>

          {/* 반복 사슬 */}
          {PHASES.map((name, i) => {
            const x = X0 + i * 128;
            const on = i === ph;
            return (
              <g key={name} {...tipProps(PHASE_TIPS[i])}>
                <rect x={x} y={Y_STRIP} width={112} height={32} rx={8} pointerEvents="all"

                  fill={on ? mix('var(--va)', 22) : 'var(--ifm-color-emphasis-100)'}
                  stroke={on ? 'var(--va)' : 'var(--ifm-color-emphasis-300)'} strokeWidth={on ? 2 : 1} />
                <text x={x + 56} y={Y_STRIP + 21} textAnchor="middle" className={s.t} style={{fontWeight: on ? 700 : 400}}>{`${i + 1} ${name}`}</text>
                <TipMark x={x + 56} y={Y_STRIP + 21} text={`${i + 1} ${name}`} bold={on} />
                {i < 3 ? <line x1={x + 114} y1={Y_STRIP + 16} x2={x + 126} y2={Y_STRIP + 16} stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.6} markerEnd="url(#ntl-arrow)" /> : null}
              </g>
            );
          })}
          <path d={`M${X0 + 3 * 128 + 56},${Y_STRIP + 34} V${Y_STRIP + 48} H${X0 + 56} V${Y_STRIP + 36}`} fill="none" stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.6} markerEnd="url(#ntl-arrow)" />
          <g {...tipProps(TIP_LOOP)}>
            <text x={W / 2} y={Y_STRIP + 62} textAnchor="middle" className={s.ts}>{`되풀이 ${r + 1} / ${ROUNDS.length}바퀴째: 이어 붙인 입력으로 다시 점수부터`}</text>
            <TipMark x={W / 2} y={Y_STRIP + 62} text={`되풀이 ${r + 1} / ${ROUNDS.length}바퀴째: 이어 붙인 입력으로 다시 점수부터`} size={11.5} />
          </g>

          {/* 입력 token */}
          <g {...tipProps(TIP_SEQ)}>
            <text x={X0} y={Y_SEQ - 6} className={s.ts}>모델에 넣는 입력 (token)</text>
            <TipMark x={X0} y={Y_SEQ - 6} text="모델에 넣는 입력 (token)" size={11.5} anchor="start" />
          </g>
          {shownSeq.map((w, i) => {
            const isNew = ph === 3 && i === shownSeq.length - 1;
            const x = X0 + i * 70;
            const col = i === 0 ? 'var(--ifm-color-emphasis-500)' : COLORS[VOCAB.indexOf(w)];
            return (
              <g key={`${i}-${w}`} {...tipProps(i === 0 ? '처음에 모델에 주는 입력(prompt)입니다.' : isNew ? `방금 고른 ${w}를 이어 붙였습니다. 다음 바퀴에서는 이것까지 입력이 됩니다.` : `앞 바퀴에서 모델이 고른 ${w}입니다. 고른 token은 다음 입력이 됩니다.`)}>
                <rect x={x} y={Y_SEQ} width={62} height={30} rx={6} pointerEvents="all"
                  fill={isNew ? mix(col, 34) : mix(col, 16)} stroke={col} strokeWidth={isNew ? 2.2 : 1.2} strokeDasharray={isNew ? '4 3' : undefined} />
                <text x={x + 31} y={Y_SEQ + 20} textAnchor="middle" className={s.t} style={{fontWeight: isNew ? 700 : 400}}>{w}</text>
              </g>
            );
          })}
          {ph === 3 ? <text x={X0 + shownSeq.length * 70 + 4} y={Y_SEQ + 20} className={s.ts}>← 방금 붙임</text> : null}

          {/* 단어 줄: 점수와 비율 */}
          <g {...tipProps(TIP_CAND)}>
            <text x={X0} y={Y_ROW - 8} className={s.ts}>다음에 올 후보</text>
            <TipMark x={X0} y={Y_ROW - 8} text="다음에 올 후보" size={11.5} anchor="start" />
          </g>
          <g {...tipProps(TIP_SCORE)}>
            <text x={96} y={Y_ROW - 8} className={s.ts}>{T === 1 ? '점수' : `점수 ÷ ${T}`}</text>
            <TipMark x={96} y={Y_ROW - 8} text={T === 1 ? '점수' : `점수 ÷ ${T}`} size={11.5} anchor="start" />
          </g>
          <g {...tipProps(TIP_RATIO)}>
            <text x={BAR_X} y={Y_ROW - 8} className={s.ts}>비율</text>
            <TipMark x={BAR_X} y={Y_ROW - 8} text="비율" size={11.5} anchor="start" />
          </g>
          {VOCAB.map((w, i) => {
            const y = rowY(i);
            const win = showPick && i === winner;
            return (
              <g key={w}>
                {win ? <rect x={X0 - 4} y={y - 2} width={W - 2 * X0 + 8} height={ROW_H - 2} rx={5} fill={mix(COLORS[i], 14)} stroke={COLORS[i]} strokeWidth={1.4} /> : null}
                <g {...tipProps(tipWord(w))}>
                  <rect x={X0 - 2} y={y} width={78} height={ROW_H - 4} fill="none" pointerEvents="all" />
                  <rect x={X0} y={y + 4} width={10} height={10} rx={2} fill={COLORS[i]} />
                  <text x={X0 + 16} y={y + 14} className={s.t} style={{fontWeight: win ? 700 : 400}}>{w}</text>
                  <TipMark x={X0 + 16} y={y + 14} text={w} anchor="start" bold={win} />
                </g>
                <g {...tipProps(`${w}에 모델이 준 점수입니다${T === 1 ? '' : `(원래 점수 ${num(round.scores[i])}를 T=${T}로 나눈 값)`}. 이 바퀴의 점수는 설명용으로 정한 값입니다.`)}>
                  <rect x={90} y={y + 2} width={44} height={ROW_H - 6} fill="none" pointerEvents="all" />
                  <text x={96} y={y + 14} className={s.t}>{num(round.scores[i] / T)}</text>
                </g>
                <g {...tipProps(showRatio ? `${w}의 비율 ${fmt(p[i], 3)}입니다. 막대가 길수록 뽑힐 가능성이 큽니다. 다섯 칸의 합은 1입니다.` : `${w}의 점수입니다. 소프트맥스를 거치면 비율이 됩니다.`)}>
                  <rect x={BAR_X} y={y + 3} width={BAR_W} height={12} rx={3} fill="var(--ifm-color-emphasis-100)" pointerEvents="all" />
                  {showRatio ? <rect x={BAR_X} y={y + 3} width={Math.max(p[i] * BAR_W, 0)} height={12} rx={3} fill={COLORS[i]} /> : null}
                  <text x={BAR_X + BAR_W + 8} y={y + 14} className={s.t}>{showRatio ? fmt(p[i], 3) : ''}</text>
                </g>
              </g>
            );
          })}
          {!showRatio ? (
            <text x={BAR_X + BAR_W / 2} y={rowY(2) + 14} textAnchor="middle" className={s.ts}>아직 점수일 뿐입니다 (합이 1이 아님)</text>
          ) : null}

          {/* 고르는 줄: 0~1을 비율대로 나눈 칸 */}
          <g {...tipProps(TIP_RULER)}>
            <text x={X0} y={Y_RULER - 22} className={s.ts}>
              {showPick ? `0~1을 비율대로 나눈 칸에서 숫자 하나(${round.u})를 뽑음` : showRatio ? '다음 단계: 비율만큼의 폭으로 0~1을 나눕니다' : '비율이 나오면 이 줄에서 하나를 고릅니다'}
            </text>
            <TipMark x={X0} y={Y_RULER - 22} text={showPick ? `0~1을 비율대로 나눈 칸에서 숫자 하나(${round.u})를 뽑음` : showRatio ? '다음 단계: 비율만큼의 폭으로 0~1을 나눕니다' : '비율이 나오면 이 줄에서 하나를 고릅니다'} size={11.5} anchor="start" />
          </g>
          {showRatio ? (
            <g opacity={showPick ? 1 : 0.45}>
              {VOCAB.map((w, i) => {
                const x = X0 + cum[i] * SEG_W;
                const w2 = p[i] * SEG_W;
                return (
                  <g key={w} {...tipProps(`${w}의 칸입니다. 폭이 비율 ${fmt(p[i], 3)}만큼이라서, 뽑은 숫자가 이 폭 안에 걸치면 ${w}가 뽑힙니다.`)}>
                    <rect x={x} y={Y_RULER} width={Math.max(w2, 0)} height={30} fill={mix(COLORS[i], 34)} stroke={COLORS[i]} strokeWidth={showPick && i === winner ? 2.4 : 1} />
                    {w2 >= 40 ? <text x={x + w2 / 2} y={Y_RULER + 20} textAnchor="middle" className={s.t}>{w}</text> : null}
                  </g>
                );
              })}
              <text x={X0} y={Y_RULER + 46} className={s.ts}>0</text>
              <text x={X0 + SEG_W} y={Y_RULER + 46} textAnchor="end" className={s.ts}>1</text>
            </g>
          ) : (
            <rect x={X0} y={Y_RULER} width={SEG_W} height={30} rx={4} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 3" />
          )}
          {showPick ? (
            <g {...tipProps(`뽑은 숫자 ${round.u}입니다. 이 위치가 걸친 칸이 ${VOCAB[winner]}라서 ${VOCAB[winner]}가 뽑힙니다. 설명용으로 값을 고정해 두었고 실제로는 매번 무작위로 뽑습니다.`)}>
              <line x1={ux} y1={Y_RULER - 12} x2={ux} y2={Y_RULER + 32} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
              <polygon points={`${ux},${Y_RULER - 2} ${ux - 6},${Y_RULER - 12} ${ux + 6},${Y_RULER - 12}`} fill="var(--vbad)" />
              <line x1={ux} y1={Y_RULER - 2} x2={ux} y2={Y_RULER + 32} stroke="var(--vbad)" strokeWidth={2} />
              <text x={ux} y={Y_RULER + 46} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>{`${round.u} → ${VOCAB[winner]}`}</text>
            </g>
          ) : null}
        </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="바퀴" value={`${r + 1} / ${ROUNDS.length}`} />
        <Stat label="단계" value={`${ph + 1}. ${PHASES[ph]}`} />
        <Stat label="입력 token 수" value={String(shownSeq.length)} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
