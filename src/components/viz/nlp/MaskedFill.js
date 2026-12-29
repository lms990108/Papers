import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Note, fmt, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// "오늘 [MASK] 좋다"의 가운데 칸을 맞히는 과정을 네 step으로 보여 준다.
// 1 [MASK] 넣기 → 2 칸이 읽는 token → 3 후보 단어별 비율 → 4 정답의 -log p.
// 비율은 설명용 고정값이다. 양방향 정답 비율 0.5(오차 0.693)는 본문 계산과 같다.

const W = 500;
const H = 332;
const STEPS = 4;
const STEP_MS = 2200;

const ANSWER = '날씨';
const CAND = ['날씨', '기분', '컨디션', '하늘'];
const P = {
  both: [0.5, 0.3, 0.12, 0.08],
  left: [0.3, 0.28, 0.22, 0.2],
};
const MODE = {
  both: {label: '앞뒤를 모두 보는 모델 (BERT)', short: '앞뒤를 모두 보는 모델'},
  left: {label: '앞만 보는 모델', short: '앞만 보는 모델'},
};

const mix = (c, p) => `color-mix(in srgb, var(${c}) ${p}%, transparent)`;
const nll = (p) => -Math.log(p);

// 좌표
const TY = 30; // token 상자 윗변
const TH = 40;
const TW = 110;
const CX = {l: 85, m: 250, r: 415};
const BX = 78; // 막대 시작
const BMAX = 290; // 비율 1.0의 막대 길이
const RY = 156; // 막대 첫 줄
const RP = 26;

export default function MaskedFill() {
  const [step, setStep] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState('both');
  const {tipProps, tipLayer} = useSvgTip();

  useEffect(() => {
    let reduce = false;
    try {
      reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      reduce = false;
    }
    if (reduce) setStep(STEPS);
    else setPlaying(true);
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      setStep((v) => {
        if (v >= STEPS) {
          setPlaying(false);
          return v;
        }
        return v + 1;
      });
    }, STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const left = mode === 'left';
  const probs = P[mode];
  const pa = probs[CAND.indexOf(ANSWER)];
  const loss = nll(pa);
  const other = P[left ? 'both' : 'left'][0];

  const play = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (step >= STEPS) setStep(1);
    setPlaying(true);
  };
  const next = () => {
    setPlaying(false);
    setStep(Math.min(STEPS, step + 1));
  };
  const prev = () => {
    setPlaying(false);
    setStep(Math.max(1, step - 1));
  };

  let note;
  if (step === 1) {
    note = `"오늘 날씨 좋다"의 가운데를 [MASK]로 가렸습니다. 정답은 날씨이고 모델은 이를 모른 채 맞혀야 합니다.${
      left ? ' 앞만 보는 모델은 [MASK]의 오른쪽에 있는 좋다를 읽을 수 없어서 회색 점선으로 표시했습니다.' : ' Next를 눌러 보세요.'
    }`;
  } else if (step === 2) {
    note = left
      ? '[MASK] 칸으로 들어오는 정보는 왼쪽의 오늘뿐입니다. 오른쪽의 좋다는 막혀 있어서 "오늘 ___"만 보고 칸을 채워야 합니다.'
      : '[MASK] 칸으로 왼쪽의 오늘과 오른쪽의 좋다에서 정보가 모두 들어옵니다. 좋다까지 읽었으니 칸에 올 말이 "좋다고 말할 수 있는 것"으로 좁혀집니다.';
  } else if (step === 3) {
    note = left
      ? `칸의 벡터에서 단어별 비율을 냅니다(소프트맥스, 합 1). 좋다 없이는 후보가 비슷비슷해서 정답 ${ANSWER}의 비율은 ${fmt(pa, 2)}에 그칩니다.`
      : `칸의 벡터에서 단어별 비율을 냅니다(소프트맥스, 합 1). 좋다까지 읽은 덕에 정답 ${ANSWER}의 비율이 ${fmt(pa, 2)}까지 올라갑니다.`;
  } else {
    note = `정답 ${ANSWER}에 준 비율 ${fmt(pa, 2)}에서 오차 E = −log ${fmt(pa, 2)} = ${fmt(loss, 3)}입니다. ${
      left
        ? `앞뒤를 모두 보는 모델은 같은 정답의 비율이 ${fmt(other, 2)}이고 오차는 더 작은 ${fmt(nll(other), 3)}입니다.`
        : `앞만 보는 모델은 같은 정답의 비율이 ${fmt(other, 2)}이고 오차는 더 큰 ${fmt(nll(other), 3)}입니다.`
    }`;
  }

  // 화살표: 오늘 → [MASK], 좋다 → [MASK]
  const arcL = `M ${CX.l} ${TY + TH} C ${CX.l} ${TY + TH + 42} 200 ${TY + TH + 42} 228 ${TY + TH + 4}`;
  const arcR = `M ${CX.r} ${TY + TH} C ${CX.r} ${TY + TH + 42} 300 ${TY + TH + 42} 272 ${TY + TH + 4}`;

  const tokBox = (cx, text, kind, sub, tip) => {
    let fill = 'var(--ifm-color-emphasis-100)';
    let stroke = 'var(--ifm-color-emphasis-400)';
    let dash;
    let tcolor;
    if (kind === 'mask') {
      fill = mix('--vc', 22);
      stroke = 'var(--vc)';
    } else if (kind === 'hidden') {
      fill = 'none';
      stroke = 'var(--ifm-color-emphasis-500)';
      dash = '4 3';
      tcolor = 'var(--ifm-color-emphasis-600)';
    }
    return (
      <g {...tipProps(tip)}>
        <rect x={cx - TW / 2} y={TY} width={TW} height={TH} rx={7} fill={fill} stroke={stroke} strokeWidth={kind === 'mask' ? 2 : 1.4} strokeDasharray={dash} pointerEvents="all" />
        <text x={cx} y={sub ? TY + 19 : TY + 25} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: tcolor}}>{text}</text>
        <TipMark x={cx} y={sub ? TY + 19 : TY + 25} text={text} bold />
        {sub ? (
          <text x={cx} y={TY + 33} textAnchor="middle" className={s.ts}>{sub}</text>
        ) : null}
      </g>
    );
  };

  return (
    <Viz
      title="[MASK] 칸을 맞히는 학습"
      caption="비율은 설명용으로 정한 값이고, 후보는 네 단어만 둔 장난감 예입니다. 앞뒤를 모두 보는 쪽의 정답 비율 0.50과 오차 0.693은 본문 계산과 같습니다. 다음 step 버튼으로 한 단계씩 보거나 재생을 누르세요. 마지막 step에서 '앞만 보는 모델로 보기'를 눌러 같은 정답의 오차가 어떻게 달라지는지 비교해 보세요."
    >
      <Controls>
        <Btn on={playing} onClick={play}>{playing ? '일시정지' : step >= STEPS ? '다시 재생' : '재생'}</Btn>
        <Btn onClick={prev}>Prev</Btn>
        <Btn onClick={next}>Next</Btn>
        <Btn on={left} onClick={() => setMode(left ? 'both' : 'left')}>앞만 보는 모델로 보기</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{minWidth: 440}}
          className={s.svg}
          role="img"
          aria-label={`"오늘 [MASK] 좋다"의 [MASK] 칸을 ${MODE[mode].short}이 맞히는 과정. 칸이 읽는 token, 후보 단어별 비율, 정답의 오차 −log p를 단계별로 보여 주는 그림`}
        >
          <defs>
            <marker id="mf-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" style={{fill: 'var(--va)'}} />
            </marker>
          </defs>

          {/* 정답 표시 */}
          <g {...tipProps('가려 놓은 칸의 정답입니다. 글에 원래 있던 단어라서 사람이 레이블을 달 필요가 없습니다. 모델은 이 답을 모르는 채로 맞힙니다.')}>
            <text x={CX.m} y={16} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>정답: {ANSWER} (모델에게는 가려져 있음)</text>
            <TipMark x={CX.m} y={16} text={`정답: ${ANSWER} (모델에게는 가려져 있음)`} size={11.5} bold />
          </g>

          {/* 입력 문장 */}
          {tokBox(CX.l, '오늘', 'plain', undefined, '[MASK] 왼쪽에 있는 token입니다. 앞만 보는 모델도 읽을 수 있습니다.')}
          {tokBox(CX.m, '[MASK]', 'mask', undefined, '가려 놓은 자리를 표시하는 특수 token입니다. 이 칸의 벡터에서 정답 단어의 비율을 냅니다.')}
          {left
            ? tokBox(CX.r, '좋다', 'hidden', '안 보임', '[MASK] 오른쪽에 있는 token입니다. 앞만 보는 모델은 읽을 수 없어서 점선으로 표시했습니다.')
            : tokBox(CX.r, '좋다', 'plain', undefined, '[MASK] 오른쪽에 있는 token입니다. 앞뒤를 모두 보는 모델은 이것까지 읽어서 칸에 올 말을 좁힙니다.')}

          {/* 2 step: 칸이 읽는 token */}
          {step >= 2 ? (
            <g>
              <g {...tipProps('[MASK] 칸이 왼쪽의 오늘을 읽습니다. 화살표는 정보가 들어오는 방향입니다.')}>
                <path d={arcL} fill="none" stroke="var(--va)" strokeWidth={2.4} markerEnd="url(#mf-arrow)" />
                <path d={arcL} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                <text x={CX.l + 38} y={TY + TH + 44} className={s.ts} style={{fill: 'var(--va)', fontWeight: 700}}>읽음</text>
              </g>
              {left ? (
                <g {...tipProps('앞만 보는 모델은 뒤에 있는 좋다를 읽지 못합니다. 이 줄이 막혀 있어서 [MASK] 칸은 오늘만 보고 맞혀야 합니다.')}>
                  <path d={arcR} fill="none" stroke="var(--ifm-color-emphasis-500)" strokeWidth={2} strokeDasharray="5 4" />
                  <path d={arcR} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                  <text x={CX.r - 36} y={TY + TH + 44} textAnchor="end" className={s.ts} style={{fontWeight: 700}}>막힘</text>
                  <text x={(300 + CX.r) / 2 - 4} y={TY + TH + 34} textAnchor="middle" className={s.t} style={{fill: 'var(--vbad)', fontWeight: 700}}>✕</text>
                </g>
              ) : (
                <g {...tipProps('[MASK] 칸이 오른쪽의 좋다도 읽습니다. 앞뒤를 모두 읽는 것이 버트의 특징입니다.')}>
                  <path d={arcR} fill="none" stroke="var(--va)" strokeWidth={2.4} markerEnd="url(#mf-arrow)" />
                  <path d={arcR} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
                  <text x={CX.r - 36} y={TY + TH + 44} textAnchor="end" className={s.ts} style={{fill: 'var(--va)', fontWeight: 700}}>읽음</text>
                </g>
              )}
            </g>
          ) : null}

          {/* 3 step: 단어별 비율 */}
          <g {...tipProps(step >= 3 ? '칸의 벡터에서 단어마다 점수를 내고 소프트맥스로 바꾼 비율입니다. 네 칸의 합은 1입니다.' : '[MASK] 자리에 들어갈 수 있는 단어들입니다. 이 예는 네 단어만 둔 장난감 사전이고 실제 모델은 수만 개입니다.')}>
            <text x={12} y={RY - 12} className={s.ts}>
              {step >= 3 ? `[MASK] 자리의 단어별 비율 (${MODE[mode].short})` : '[MASK] 자리의 후보 단어'}
            </text>
            <TipMark x={12} y={RY - 12} text={step >= 3 ? `[MASK] 자리의 단어별 비율 (${MODE[mode].short})` : '[MASK] 자리의 후보 단어'} size={11.5} anchor="start" />
          </g>
          {CAND.map((w, i) => {
            const y = RY + i * RP;
            const right = w === ANSWER;
            const shown = step >= 3;
            const bw = probs[i] * BMAX;
            return (
              <g key={w} {...tipProps(
                shown
                  ? `${w}의 비율 ${fmt(probs[i], 2)}입니다.${right ? ' 정답이라서 초록색이고, 이 값이 클수록 오차가 작습니다.' : ' 정답이 아닌 후보입니다.'}`
                  : `${w}는 [MASK] 자리에 들어갈 후보입니다.${right ? ' 정답은 이 단어입니다.' : ''}`
              )}>
                <rect x={8} y={y} width={W - 120} height={22} fill="none" pointerEvents="all" />
                <text x={12} y={y + 15} className={s.t} style={{fontWeight: right && step >= 4 ? 700 : 400}}>{w}</text>
                <rect x={BX} y={y + 2} width={BMAX} height={18} rx={4} fill="none" stroke="var(--ifm-color-emphasis-200)" strokeDasharray={shown ? undefined : '3 3'} />
                {shown ? (
                  <g>
                    <rect
                      x={BX}
                      y={y + 2}
                      width={bw}
                      height={18}
                      rx={4}
                      fill={right ? mix('--vok', 55) : mix('--va', 40)}
                      stroke={right ? 'var(--vok)' : 'var(--va)'}
                      strokeWidth={right && step >= 4 ? 2 : 1}
                    />
                    <text x={BX + BMAX + 10} y={y + 16} className={s.t} style={{fontWeight: right ? 700 : 400}}>{fmt(probs[i], 2)}</text>
                  </g>
                ) : null}
              </g>
            );
          })}

          {/* 4 step: 정답의 -log p */}
          {step >= 4 ? (
            <g {...tipProps('정답에 준 비율의 −log입니다. 비율이 1이면 0이고 작을수록 커집니다. 모델은 이 오차가 줄도록 가중치를 고칩니다.')}>
              <rect x={6} y={RY + 4 * RP + 6} width={W - 12} height={34} rx={7} fill={mix('--vok', 14)} stroke="var(--vok)" pointerEvents="all" />
              <text x={W / 2} y={RY + 4 * RP + 28} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                E = −log p({ANSWER}) = −log {fmt(pa, 2)} = {fmt(loss, 3)}
              </text>
            </g>
          ) : null}

          {/* 범례 */}
          <g>
            <g {...tipProps('[MASK] 칸으로 정보가 들어오는 token입니다.')}>
              <line x1={12} y1={H - 14} x2={36} y2={H - 14} stroke="var(--va)" strokeWidth={2.4} markerEnd="url(#mf-arrow)" />
              <text x={44} y={H - 10} className={s.ts}>칸이 읽는 token</text>
              <rect x={8} y={H - 24} width={130} height={20} fill="none" pointerEvents="all" />
            </g>
            <g {...tipProps('초록 막대는 정답 단어에 준 비율입니다.')}>
              <rect x={188} y={H - 21} width={14} height={14} rx={3} fill={mix('--vok', 55)} stroke="var(--vok)" />
              <text x={208} y={H - 10} className={s.ts}>정답의 비율</text>
              <rect x={184} y={H - 24} width={92} height={20} fill="none" pointerEvents="all" />
            </g>
            <g {...tipProps('앞만 보는 모델이라 막혀 있는 token입니다. 이 줄이 막힌 만큼 칸에 쓸 수 있는 정보가 줄어듭니다.')}>
              <line x1={296} y1={H - 14} x2={320} y2={H - 14} stroke="var(--ifm-color-emphasis-500)" strokeWidth={2} strokeDasharray="5 4" />
              <text x={328} y={H - 10} className={s.ts}>읽지 못하는 token</text>
              <rect x={292} y={H - 24} width={122} height={20} fill="none" pointerEvents="all" />
            </g>
          </g>
        </svg>
      </div>
      {tipLayer}
      </div>
      <Note>{note}</Note>
    </Viz>
  );
}
