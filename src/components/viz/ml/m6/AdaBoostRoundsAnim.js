import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 본문 '열 점으로 세 라운드 따라가기'를 자동으로 재생한다.
// 점 10개: x = 1..10, 정답 +1 +1 +1 -1 -1 +1 +1 -1 -1 -1. 가중치는 모두 0.1로 시작.
// 분류기(결정 그루터기)는 문턱 하나로 가른다: x < t 이면 s, 아니면 -s.
//   라운드 1: t = 3.5, s = +1 / 라운드 2: t = 7.5, s = +1 / 라운드 3: t = 5.5, s = -1
// 값(ε, α, 가중치, 합친 판정 H)은 아래 CORE에서 AdaBoost 식으로 직접 계산한다.
//
// 좌표 설계 (viewBox 480 x 348)
//  가로: 점 i(1..10)의 중심 x = 32 + (i - 1) * 46  (32 ~ 446). 점 사이 간격 46.
//  윗단(가중치): 머리말 y=14, 구역 라벨 y=36, 점 번호 y=54, 점 중심 y=76(반지름 최대 11, 테두리 15),
//    정답 +/- y=106, 가중치 숫자 y=124, 구역 배경 y=22~132, 문턱 라벨 y=146.
//  아랫단(합친 판정): 머리말 y=172, 0선 y=238, 막대 최대 높이 43(1.67 × 26),
//    값 숫자는 막대 끝에서 5px 밖(양수 위, 음수 아래 +14), 맞음/틀림 y=314, 요약 y=336.

// CORE-START
const YS = [1, 1, 1, -1, -1, 1, 1, -1, -1, -1];
const STUMPS = [
  {t: 3.5, s: 1},
  {t: 7.5, s: 1},
  {t: 5.5, s: -1},
];
const pred = (st, x) => (x < st.t ? st.s : -st.s);

function runBoost() {
  let w = YS.map(() => 1 / YS.length);
  let H = YS.map(() => 0);
  return STUMPS.map((st) => {
    const ps = YS.map((_, i) => pred(st, i + 1));
    const wrong = YS.map((y, i) => (ps[i] !== y ? i + 1 : 0)).filter((v) => v > 0);
    const eps = wrong.reduce((a, x) => a + w[x - 1], 0);
    const alpha = 0.5 * Math.log((1 - eps) / eps);
    const raw = w.map((v, i) => v * Math.exp(-alpha * YS[i] * ps[i]));
    const z = raw.reduce((a, b) => a + b, 0);
    const wNext = raw.map((v) => v / z);
    const HNext = H.map((v, i) => v + alpha * ps[i]);
    const r = {st, wrong, eps, alpha, w, wNext, H, HNext};
    w = wNext;
    H = HNext;
    return r;
  });
}
// CORE-END

const ROUNDS = runBoost();
const N = YS.length;
// 0.0625처럼 정확히 반으로 떨어지는 값이 부동소수점 때문에 0.062로 보이지 않게 아주 작은 값을 더해 반올림한다.
const f3 = (v) => (Math.round(v * 1000 + 1e-7) / 1000).toFixed(3);
const f2 = (v) => {
  const t = v.toFixed(2);
  return t === '-0.00' ? '0.00' : t;
};
const sgn = (v) => (v > 0 ? '+1' : '-1');
const list = (a) => a.join(', ');
const nOk = (H) => H.filter((v, i) => v !== 0 && (v > 0 ? 1 : -1) === YS[i]).length;
const sumW = (w, idx) => idx.reduce((a, x) => a + w[x - 1], 0);

// 단계(phase)마다 어떤 라운드의 무엇을 보여 줄지 정한다.
// k: 0 = 시작, 홀수 = 분류기 학습, 짝수 = 가중치 갱신과 표 더하기. 마지막(6)은 라운드 3 뒤 합친 판정.
function phaseOf(k) {
  if (k === 0) {
    return {r: -1, w: ROUNDS[0].w, H: ROUNDS[0].H, showStump: false};
  }
  const r = Math.floor((k - 1) / 2);
  const learn = k % 2 === 1;
  const R = ROUNDS[r];
  if (learn) return {r, w: R.w, H: R.H, showStump: true, learn: true};
  // 짝수 단계: 라운드 r의 갱신 뒤. 마지막 라운드는 가중치를 더 보여 줄 필요가 없어 합친 판정만 바꾼다.
  const lastRound = r === ROUNDS.length - 1;
  return {r, w: lastRound ? R.w : R.wNext, H: R.HNext, showStump: true, learn: false, lastRound};
}
const LAST = ROUNDS.length * 2;

function caption(k) {
  const p = phaseOf(k);
  if (k === 0) {
    return `시작: 점 열 개의 가중치가 모두 ${f3(1 / N)}(= 1/10)입니다. 점 크기가 모두 같고, 아직 분류기가 없어서 아래의 합친 판정도 비어 있습니다.`;
  }
  const R = ROUNDS[p.r];
  const n = p.r + 1;
  const st = R.st;
  const left = `x < ${st.t}`;
  if (p.learn) {
    let t = `라운드 ${n}: 약한 분류기 ${n}번을 학습합니다. ${left}이면 ${sgn(st.s)}, 아니면 ${sgn(-st.s)}로 답합니다. 틀린 점은 ${list(R.wrong)}번(빨간 테두리)이고, 이 점들의 가중치를 더한 ε = ${f3(R.eps)}, 표의 크기 α = ${f3(R.alpha)}입니다.`;
    if (R.wrong.length > 3) {
      t += ` 이 분류기만 보면 ${R.wrong.length}개나 틀리지만, 그 점들은 가중치가 작아서 ε은 작게 나옵니다.`;
    }
    return t;
  }
  if (p.lastRound) {
    return `라운드 3의 분류기에 표(답 × ${f3(R.alpha)})를 주어 더합니다. 합친 판정 H는 열 점의 부호가 모두 정답과 같아서 ${nOk(R.HNext)}개를 맞힙니다. 분류기 하나로는 8개가 한계였는데, 셋을 합치니 모두 맞습니다.`;
  }
  const sw = sumW(R.wNext, R.wrong);
  const before = nOk(R.H);
  const after = nOk(R.HNext);
  const prevWrong = R.H.map((v, i) => (v !== 0 && (v > 0 ? 1 : -1) !== YS[i] ? i + 1 : 0)).filter((v) => v > 0);
  const wrongNow = R.HNext.map((v, i) => ((v > 0 ? 1 : -1) !== YS[i] ? i + 1 : 0)).filter((v) => v > 0);
  let t = `라운드 ${n} 갱신: 틀린 점(${list(R.wrong)}번)의 가중치는 ${f3(R.w[R.wrong[0] - 1])}에서 ${f3(R.wNext[R.wrong[0] - 1])}이 되고, 맞힌 점은 작아집니다. 갱신 뒤 틀린 점의 가중치 합은 ${f3(sw)}입니다. 합친 판정 H에는 분류기 ${n}번의 표(답 × ${f3(R.alpha)})가 더해져 ${after}개를 맞힙니다.`;
  if (n === 2) {
    t += ` 맞힌 개수는 ${before}개에서 ${after}개로 그대로지만, 틀린 점이 ${list(prevWrong)}번에서 ${list(wrongNow)}번으로 바뀌었습니다.`;
  }
  return t;
}

const CX = (i) => 32 + (i - 1) * 46;
const ZERO = 238;
const SCALE = 26;

export default function AdaBoostRoundsAnim() {
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(false);
  const {tipProps, tipLayer} = useSvgTip();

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
    const id = setInterval(() => setK((v) => (v >= LAST ? 0 : v + 1)), 4200);
    return () => clearInterval(id);
  }, [playing]);

  const ph = phaseOf(Math.min(k, LAST));
  const R = ph.r >= 0 ? ROUNDS[ph.r] : null;
  const st = R && ph.showStump ? R.st : null;
  const trans = (css) => (still ? 'none' : css);
  const started = ph.H.some((v) => v !== 0);
  const ok = nOk(ph.H);

  // 문턱의 x 좌표: 점 floor(t)와 그 다음 점의 한가운데
  const xT = st ? CX(1) + (st.t - 1) * 46 : 0;
  const colorOf = (sign) => (sign > 0 ? 'var(--va)' : 'var(--vb)');

  return (
    <Viz
      title="AdaBoost 세 라운드: 가중치와 합친 판정이 바뀌는 과정"
      caption="같은 과정을 자동으로 되풀이해 보여 줍니다. 모든 값은 본문 칠판 계산과 같고, 소수 셋째 자리(판정 막대는 둘째 자리)에서 반올림했습니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => setK(0)}>처음으로</Btn>
        <Btn onClick={() => { setPlaying(false); setK(Math.max(0, k - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setK(Math.min(LAST, k + 1)); }}>Next</Btn>
        <span className={s.ts}>{k + 1} / {LAST + 1}</span>
      </Controls>
      <div style={{fontSize: '0.85rem', margin: '4px 0'}}>
        점의 <span style={{color: 'var(--va)', fontWeight: 700}}>파랑</span>은 정답 +1, <span style={{color: 'var(--vb)', fontWeight: 700}}>주황</span>은 정답 -1이고 점이 클수록 가중치가 큽니다. <span style={{color: 'var(--vbad)', fontWeight: 700}}>빨간 테두리</span>는 이번 분류기가 틀린 점입니다. 아래 막대는 합친 판정이고, <span style={{color: 'var(--vok)', fontWeight: 700}}>초록</span>은 정답과 같은 방향, <span style={{color: 'var(--vbad)', fontWeight: 700}}>빨강</span>은 반대 방향입니다.
      </div>
      <div className={s.tipWrap}>
      <div>
      <svg
        viewBox="0 0 480 348"
        className={s.svg}
        style={{maxWidth: 560, margin: '0 auto', display: 'block'}}
        role="img"
        aria-label="점 열 개의 가중치가 라운드마다 바뀌고, 약한 분류기가 하나씩 더해져 합친 판정이 정답에 가까워지는 과정"
      >
        <g {...tipProps('점 열 개는 x = 1부터 10까지 직선 위에 놓인 예시이고, 점마다 정답이 +1 또는 -1입니다. 점의 크기는 지금 그 점에 둔 가중치입니다.')}>
          <text x={6} y={14} className={s.ts}>점 번호 1~10 · 점 크기 = 가중치 · +/- = 정답</text>
          <TipMark x={6} y={14} text="점 번호 1~10 · 점 크기 = 가중치 · +/- = 정답" size={11.5} anchor="start" />
        </g>

        {st ? (
          <g>
            <rect x={9} y={22} width={xT - 9} height={110} fill={`color-mix(in srgb, ${colorOf(st.s)} 14%, var(--ifm-background-surface-color))`} />
            <rect x={xT} y={22} width={471 - xT} height={110} fill={`color-mix(in srgb, ${colorOf(-st.s)} 14%, var(--ifm-background-surface-color))`} />
            <g {...tipProps(`문턱 왼쪽에 있는 점은 이번 분류기가 ${sgn(st.s)}라고 답합니다. 점이 이 배경색과 다른 색이면 틀린 점입니다.`)}>
              <text x={(9 + xT) / 2} y={36} textAnchor="middle" className={s.ts} style={{fill: colorOf(st.s), fontWeight: 700}}>분류기 답 {sgn(st.s)}</text>
              <TipMark x={(9 + xT) / 2} y={36} text={`분류기 답 ${sgn(st.s)}`} size={11.5} bold />
            </g>
            <g {...tipProps(`문턱 오른쪽에 있는 점은 이번 분류기가 ${sgn(-st.s)}라고 답합니다. 점이 이 배경색과 다른 색이면 틀린 점입니다.`)}>
              <text x={(xT + 471) / 2} y={36} textAnchor="middle" className={s.ts} style={{fill: colorOf(-st.s), fontWeight: 700}}>분류기 답 {sgn(-st.s)}</text>
              <TipMark x={(xT + 471) / 2} y={36} text={`분류기 답 ${sgn(-st.s)}`} size={11.5} bold />
            </g>
            <line x1={xT} y1={22} x2={xT} y2={132} stroke="var(--vc)" strokeWidth={2.5} strokeDasharray="5 3" />
            <g {...tipProps(`문턱입니다. 그루터기는 x가 ${st.t}보다 작으면 ${sgn(st.s)}, 아니면 ${sgn(-st.s)}라고 답합니다.`)}>
              <text x={xT} y={146} textAnchor="middle" className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700}}>문턱 x = {st.t}</text>
              <TipMark x={xT} y={146} text={`문턱 x = ${st.t}`} size={11.5} bold />
            </g>
          </g>
        ) : (
          <rect x={9} y={22} width={462} height={110} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 3" />
        )}

        {YS.map((y, i) => {
          const x = i + 1;
          const w = ph.w[i];
          const wrong = !!(st && R.wrong.includes(x));
          const r = 4 + 28 * w;
          return (
            <g key={x} {...tipProps(`점 ${x}: 정답은 ${y > 0 ? '+1' : '-1'}이고 지금 가중치는 ${f3(w)}입니다. 가중치가 클수록 점이 큽니다.${wrong ? ' 이번 분류기가 틀린 점이라 빨간 테두리가 쳐졌습니다.' : ''}`)}>
              <rect x={CX(x) - 21} y={42} width={42} height={90} fill="transparent" pointerEvents="all" />
              <text x={CX(x)} y={54} textAnchor="middle" className={s.ts}>{x}</text>
              <circle
                cx={CX(x)}
                cy={76}
                r={r + 4}
                fill="none"
                stroke="var(--vbad)"
                strokeWidth={3}
                style={{opacity: wrong ? 1 : 0, transition: trans('opacity 500ms ease, r 700ms ease')}}
              />
              <circle
                cx={CX(x)}
                cy={76}
                r={r}
                fill={colorOf(y)}
                style={{transition: trans('r 700ms ease')}}
              />
              <text x={CX(x)} y={106} textAnchor="middle" className={s.t} style={{fill: colorOf(y), fontWeight: 700}}>{y > 0 ? '+' : '-'}</text>
              <text x={CX(x)} y={124} textAnchor="middle" className={s.ts} style={{fontWeight: wrong ? 700 : 400}}>{f3(w)}</text>
            </g>
          );
        })}

        <g {...tipProps('합친 판정 H입니다. 분류기마다 자기 답(+1 또는 -1)에 표의 크기 α를 곱하고, 그 값을 모두 더합니다. 부호가 최종 답입니다.')}>
          <text x={6} y={172} className={s.ts}>합친 판정 H = (분류기 답 × 표 크기 α)의 합 · 양수면 +1, 음수면 -1</text>
          <TipMark x={6} y={172} text="합친 판정 H = (분류기 답 × 표 크기 α)의 합 · 양수면 +1, 음수면 -1" size={11.5} anchor="start" />
        </g>
        <line x1={9} y1={ZERO} x2={471} y2={ZERO} stroke="var(--ifm-color-emphasis-500)" strokeWidth={1} />
        {!started ? (
          <text x={240} y={ZERO - 8} textAnchor="middle" className={s.ts}>아직 합칠 분류기가 없습니다</text>
        ) : null}
        {YS.map((y, i) => {
          const x = i + 1;
          const v = ph.H[i];
          const good = v !== 0 && (v > 0 ? 1 : -1) === y;
          const h = Math.abs(v) * SCALE;
          const top = v >= 0 ? ZERO - h : ZERO;
          const color = good ? 'var(--vok)' : 'var(--vbad)';
          return (
            <g key={x}>
              {started ? (
                <g {...tipProps(`점 ${x}: 합친 판정 H = ${f2(v)}입니다. ${v > 0 ? '양수라서 +1' : '음수라서 -1'}이라고 답하고, 정답이 ${y > 0 ? '+1' : '-1'}이니 ${good ? '맞습니다' : '틀립니다'}.`)}>
                  <rect x={CX(x) - 21} y={ZERO - 62} width={42} height={148} fill="transparent" pointerEvents="all" />
                  <rect
                    x={CX(x) - 10}
                    y={top}
                    width={20}
                    height={h}
                    fill={color}
                    style={{transition: trans('y 700ms ease, height 700ms ease')}}
                  />
                  <text x={CX(x)} y={v >= 0 ? top - 5 : top + h + 14} textAnchor="middle" className={s.ts}>{f2(v)}</text>
                  <text x={CX(x)} y={314} textAnchor="middle" className={s.ts} style={{fill: color, fontWeight: 700}}>{good ? '맞음' : '틀림'}</text>
                </g>
              ) : null}
            </g>
          );
        })}
        <g {...tipProps('합친 판정이 정답과 같은 부호를 낸 점의 수입니다. 열 점을 모두 맞히면 10 / 10입니다.')}>
          <text x={240} y={336} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            {started ? `합친 판정이 맞힌 점: ${ok} / ${N}` : '합친 판정이 맞힌 점: 아직 없음'}
          </text>
          <TipMark x={240} y={336} text={started ? `합친 판정이 맞힌 점: ${ok} / ${N}` : '합친 판정이 맞힌 점: 아직 없음'} bold />
        </g>
      </svg>
      </div>
      {tipLayer}
      </div>
      <Stats>
        <Stat label="라운드" value={R ? `${ph.r + 1} / ${ROUNDS.length}` : '시작'} />
        <Stat label="ε (틀린 점의 가중치 합)" value={st ? f3(R.eps) : '-'} />
        <Stat label="α (표의 크기)" value={st ? f3(R.alpha) : '-'} />
        <Stat label="합친 판정이 맞힌 점" value={started ? `${ok} / ${N}` : '-'} tone={ok === N ? 'good' : undefined} />
      </Stats>
      <Note>{caption(Math.min(k, LAST))}</Note>
    </Viz>
  );
}
