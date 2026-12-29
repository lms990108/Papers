import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import TipLabel from './TipLabel';
import {sigmoid, nll} from './mlCore';

// 점수 s를 가로축으로 놓고, 같은 s에서 (위) 시그모이드가 만드는 비율 p와 (아래) 오차 −log(정답 칸의 비율)를 읽는다.
// 본문 표의 점수 −4, −1, 0, 1, 2, 4를 한 단계씩 올린다. 정답이 긍정이면 정답 칸의 비율은 p, 부정이면 1 − p.
//
// 좌표 설계 (viewBox 480 x 384, 그리는 칸 가로 52~468 = 416px, s −4~4 한 칸 52px)
//  위: 비율 p 0~1, 세로 36~156 (120px).   아래: 오차 0~4.5, 세로 218~338 (한 칸 26.67px).
//  패널 제목은 칸 위 12px, 점 라벨은 점 위 12px. 가로 눈금 라벨은 칸 아래 16px, 축 이름은 34px.

const VW = 480;
const VH = 384;
const L = 52;
const R = 468;
const SMIN = -4;
const SMAX = 4;
const PX = (R - L) / (SMAX - SMIN); // 52
const sx = (v) => L + (v - SMIN) * PX;
const P_TOP = 36;
const P_BOT = 156;
const E_TOP = 218;
const E_BOT = 338;
const EMAX = 4.5;
const py = (p) => P_BOT - p * (P_BOT - P_TOP);
const ey = (e) => E_BOT - (e / EMAX) * (E_BOT - E_TOP);

const SCORES = [-4, -1, 0, 1, 2, 4];
const MAXSTEP = SCORES.length - 1;
const STEP_MS = 2200;

const f3 = (v) => v.toFixed(3);
const mn = (v) => String(v).replace('-', '−');

// 정답 칸의 비율의 −log. 정답이 긍정(neg = false)이면 −log p, 부정이면 −log(1 − p).
const lossAt = (sc, neg) => (neg ? nll(1 - sigmoid(sc)) : nll(sigmoid(sc)));

const SAMPLES = Array.from({length: 161}, (_, i) => SMIN + (i * (SMAX - SMIN)) / 160);
const lineOf = (fy) => SAMPLES.map((v) => `${sx(v).toFixed(1)},${fy(v).toFixed(1)}`).join(' ');
const P_LINE = lineOf((v) => py(sigmoid(v)));
const E_LINE = {
  pos: lineOf((v) => ey(Math.min(lossAt(v, false), EMAX))),
  neg: lineOf((v) => ey(Math.min(lossAt(v, true), EMAX))),
};

const halo = {paintOrder: 'stroke', stroke: 'var(--ifm-background-surface-color)', strokeWidth: 3, strokeLinejoin: 'round'};

function labelAnchor(x) {
  return x < 110 ? 'start' : x > 420 ? 'end' : 'middle';
}
const labelOff = (a) => (a === 'start' ? 8 : a === 'end' ? -8 : 0);

function remark(sc, neg, loss) {
  if (neg && sc === -1) return '이 점수는 "결말이 나쁘다"의 점수이고, 정답이 부정이라 이 오차가 본문의 0.313입니다.';
  if (!neg && sc === 1) return '이 점수는 "연기가 좋다"의 점수이고, 본문에서 계산한 비율 0.731과 오차 0.313입니다.';
  if (sc === 0) return '점수 0에서는 비율이 정확히 0.5라 어느 쪽 정답이든 오차가 0.693입니다.';
  if (loss > 3) return `정답과 반대쪽을 확신해서 오차가 ${f3(loss)}로 곡선에서 가장 높은 쪽입니다.`;
  if (loss > 1) return '정답과 반대쪽이라 오차가 1을 넘습니다.';
  if (loss > 0.2) return '정답 쪽으로 넘어와 오차가 줄었습니다.';
  return '정답 쪽을 확신해서 오차가 0에 거의 붙었습니다. 점수를 더 키워도 줄어드는 폭이 작습니다.';
}

export default function SigmoidLoss() {
  const {tipProps, tipLayer} = useSvgTip();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [neg, setNeg] = useState(false);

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
    const id = setInterval(() => setStep((v) => (v >= MAXSTEP ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const sc = SCORES[step];
  const p = sigmoid(sc);
  const q = neg ? 1 - p : p; // 정답 칸의 비율
  const loss = lossAt(sc, neg);
  const x = sx(sc);
  const pa = labelAnchor(x);
  const dotP = py(p);
  const dotE = ey(Math.min(loss, EMAX));
  const ansName = neg ? '부정' : '긍정';

  return (
    <Viz
      title="점수가 비율이 되고 비율이 오차가 되는 길"
      caption="점수 s를 가로축으로 놓고 위에는 시그모이드가 만든 비율 p, 아래에는 정답 칸의 비율에 −log를 취한 오차를 그렸습니다. 세로선의 높이가 읽는 값입니다. 가로 눈금의 여섯 점수는 본문 표와 같고, 곡선은 설명을 위해 연속으로 그렸습니다."
    >
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>Prev</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(MAXSTEP, step + 1)); }}>Next</Btn>
        <Btn on={neg} onClick={() => setNeg(!neg)}>정답이 부정이면</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <div style={{overflowX: 'auto'}}>
        <svg
          viewBox={`0 0 ${VW} ${VH}`}
          className={s.svg}
          style={{minWidth: 440}}
          role="img"
          aria-label={`점수 ${sc}에서 비율 p는 ${f3(p)}이고, 정답이 ${ansName}일 때 정답 칸의 비율은 ${f3(q)}, 오차는 ${f3(loss)}입니다.`}
        >
          <TipLabel x={L} y={P_TOP - 12} anchor="start" bold text="① 점수 → 비율 p = 1 / (1 + e^−s)" tip={tipProps('위쪽 그림입니다. 시그모이드가 점수 s를 0과 1 사이의 비율 p로 바꿉니다. 긍정 칸의 비율이 p이고 부정 칸의 비율은 1 − p입니다.')} />
          <TipLabel x={L} y={E_TOP - 12} anchor="start" bold text="② 비율 → 오차 −log(정답 칸의 비율)" tip={tipProps('아래쪽 그림입니다. 정답 칸의 비율에 −log를 취한 값이 오차(cross entropy)입니다. 비율이 1이면 0이고, 0에 가까울수록 커집니다.')} />

          {/* 칸과 격자 */}
          <rect x={L} y={P_TOP} width={R - L} height={P_BOT - P_TOP} fill="none" stroke="var(--ifm-color-emphasis-400)" />
          <rect x={L} y={E_TOP} width={R - L} height={E_BOT - E_TOP} fill="none" stroke="var(--ifm-color-emphasis-400)" />
          {[0, 0.5, 1].map((v) => (
            <g key={`p${v}`}>
              <line x1={L} y1={py(v)} x2={R} y2={py(v)} stroke="var(--vgrid)" />
              <text x={L - 6} y={py(v) + 4} className={s.ts} textAnchor="end">{v}</text>
            </g>
          ))}
          {[0, 1, 2, 3, 4].map((v) => (
            <g key={`e${v}`}>
              <line x1={L} y1={ey(v)} x2={R} y2={ey(v)} stroke="var(--vgrid)" />
              <text x={L - 6} y={ey(v) + 4} className={s.ts} textAnchor="end">{v}</text>
            </g>
          ))}
          {SCORES.map((v, i) => (
            <g key={`x${v}`}>
              <line x1={sx(v)} y1={P_TOP} x2={sx(v)} y2={P_BOT} stroke="var(--vgrid)" />
              <line x1={sx(v)} y1={E_TOP} x2={sx(v)} y2={E_BOT} stroke="var(--vgrid)" />
              <TipLabel
                x={sx(v)}
                y={E_BOT + 16}
                size={11.5}
                text={mn(v)}
                bold={i === step}
                style={i === step ? {fill: 'var(--ifm-font-color-base)'} : undefined}
                tip={tipProps(`점수 s = ${mn(v)}입니다. 본문 표의 한 열이고 비율 p는 ${f3(sigmoid(v))}입니다.`)}
              />
            </g>
          ))}
          <TipLabel x={R} y={E_BOT + 34} anchor="end" size={11.5} text="점수 s" tip={tipProps('가로축입니다. 입력에 가중치를 곱해 더한 점수 s입니다. 음수이면 부정 쪽, 양수이면 긍정 쪽이고 0이 경계입니다.')} />

          {/* 곡선 */}
          <polyline points={E_LINE[neg ? 'pos' : 'neg']} fill="none" stroke="var(--vb)" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="4 4" />
          <polyline points={P_LINE} fill="none" stroke="var(--va)" strokeWidth={3} />
          <polyline points={E_LINE[neg ? 'neg' : 'pos']} fill="none" stroke="var(--vb)" strokeWidth={3} />
          <g {...tipProps('시그모이드 곡선입니다. 점수가 아무리 커도 비율은 1을 넘지 않고, 점수 0에서 정확히 0.5입니다. 점수 −4에서 0.018, 4에서 0.982입니다.')}>
            <polyline points={P_LINE} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>
          <g {...tipProps(`정답이 ${ansName}일 때의 오차 곡선입니다. 정답 쪽을 확신할수록 0에 붙고, 반대쪽을 확신하면 가파르게 올라 크게 틀린 확신에 큰 벌을 줍니다.`)}>
            <polyline points={E_LINE[neg ? 'neg' : 'pos']} fill="none" stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>

          {/* 본문 표의 여섯 점수 위치 */}
          {SCORES.map((v, i) =>
            i === step ? null : (
              <g key={`d${v}`}>
                <circle cx={sx(v)} cy={py(sigmoid(v))} r={3.5} fill="var(--ifm-background-surface-color)" stroke="var(--va)" strokeWidth={1.5} />
                <circle cx={sx(v)} cy={ey(Math.min(lossAt(v, neg), EMAX))} r={3.5} fill="var(--ifm-background-surface-color)" stroke="var(--vb)" strokeWidth={1.5} />
              </g>
            )
          )}

          {/* 지금 점수: 세로 안내선, 높이를 보여 주는 굵은 선, 점, 값 */}
          <line x1={x} y1={P_TOP} x2={x} y2={E_BOT} stroke="var(--ifm-color-emphasis-600)" strokeDasharray="3 3" />
          <line x1={x} y1={P_BOT} x2={x} y2={dotP} stroke="var(--va)" strokeWidth={5} strokeLinecap="round" strokeOpacity={0.55} />
          <line x1={x} y1={E_BOT} x2={x} y2={dotE} stroke="var(--vb)" strokeWidth={5} strokeLinecap="round" strokeOpacity={0.55} />
          <circle cx={x} cy={E_BOT} r={5} fill="var(--ifm-font-color-base)" />
          <circle cx={x} cy={dotP} r={6.5} fill="var(--va)" stroke="var(--ifm-background-surface-color)" strokeWidth={2} />
          <circle cx={x} cy={dotE} r={6.5} fill="var(--vb)" stroke="var(--ifm-background-surface-color)" strokeWidth={2} />
          <TipLabel x={x + labelOff(pa)} y={dotP - 12} anchor={pa} bold text={`p = ${f3(p)}`} style={halo} tip={tipProps(`점수 ${mn(sc)}의 비율입니다. 긍정 칸의 비율이 ${f3(p)}, 부정 칸의 비율이 ${f3(1 - p)}입니다.`)} />
          <TipLabel x={x + labelOff(pa)} y={dotE - 12} anchor={pa} bold text={`오차 ${f3(loss)}`} style={halo} tip={tipProps(`정답이 ${ansName}이라 정답 칸의 비율은 ${f3(q)}이고, 오차는 −log ${f3(q)} = ${f3(loss)}입니다.`)} />
        </svg>
      </div>
      {tipLayer}
      </div>
      <div className={s.legend}>
        <span><i style={{background: 'var(--va)'}} />비율 p (점수를 0~1로 바꾼 값)</span>
        <span><i style={{background: 'var(--vb)'}} />오차 (정답이 {ansName}일 때)</span>
        <span><i style={{background: 'var(--vb)', opacity: 0.45}} />점선: 정답이 {neg ? '긍정' : '부정'}이었다면</span>
      </div>
      <Note>{`점수 ${mn(sc)} → 비율 ${f3(p)} → 정답이 ${ansName}이라 정답 칸의 비율 ${f3(q)} → 오차 ${f3(loss)}. ${remark(sc, neg, loss)}`}</Note>
    </Viz>
  );
}
