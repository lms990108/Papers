import React, {useMemo, useState} from 'react';
import {Viz, Controls, Slider, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {TRAIN_X, TRAIN_Y, TEST_X, TEST_Y, fit, poly, mse} from './capData';

const LAMS = [0, 0.1];

const W1 = 360;
const H1 = 250;
const PX = {l: 34, r: 10, t: 12, b: 26};
const YMIN = -1.7;
const YMAX = 1.7;
const sx = (x) => PX.l + ((x + 1) / 2) * (W1 - PX.l - PX.r);
const sy = (y) => PX.t + ((YMAX - Math.max(YMIN, Math.min(YMAX, y))) / (YMAX - YMIN)) * (H1 - PX.t - PX.b);

export default function FitDegree() {
  const [deg, setDeg] = useState(3);
  const [reg, setReg] = useState(false);
  const [showTest, setShowTest] = useState(false);
  const tipL = useSvgTip();
  const tipR = useSvgTip();

  const li = reg ? 1 : 0;
  const lam = LAMS[li];
  const table = useMemo(() => {
    return LAMS.map((l) =>
      [1, 2, 3, 4, 5, 6, 7].map((d) => {
        const w = fit(TRAIN_X, TRAIN_Y, d, l);
        return {tr: mse(w, TRAIN_X, TRAIN_Y), te: mse(w, TEST_X, TEST_Y)};
      }),
    );
  }, []);
  const w = useMemo(() => fit(TRAIN_X, TRAIN_Y, deg, lam), [deg, lam]);
  const rows = table[li];
  const cur = rows[deg - 1];
  const plain = table[0][deg - 1];
  const best = rows.reduce((b, r, i) => (r.te < rows[b].te ? i : b), 0);

  const curve = [];
  for (let i = 0; i <= 80; i += 1) {
    const x = -1 + (2 * i) / 80;
    curve.push(`${sx(x).toFixed(1)},${sy(poly(w, x)).toFixed(1)}`);
  }
  const truth = [];
  for (let i = 0; i <= 80; i += 1) {
    const x = -1 + (2 * i) / 80;
    truth.push(`${sx(x).toFixed(1)},${sy(Math.sin(Math.PI * x)).toFixed(1)}`);
  }

  const W2 = 360;
  const H2 = 250;
  const ymax = Math.max.apply(null, rows.map((r) => Math.max(r.tr, r.te))) * 1.1;
  const ex = (d) => 40 + ((d - 1) / 6) * (W2 - 40 - 14);
  const ey = (v) => 34 + (1 - v / ymax) * (H2 - 34 - 30);
  const line = (key) => rows.map((r, i) => `${ex(i + 1).toFixed(1)},${ey(r[key]).toFixed(1)}`).join(' ');
  const gap = cur.te - cur.tr;
  let verdict;
  if (deg <= 2) verdict = '과소적합: 학습도 시험도 높습니다';
  else if (reg) verdict = cur.te < plain.te ? `정칙화가 시험 오차를 ${fmt(plain.te, 3)}에서 ${fmt(cur.te, 3)}으로 내렸습니다` : `이 차수는 정칙화 없이도 충분해서, 누르자 시험 오차가 ${fmt(plain.te, 3)}에서 ${fmt(cur.te, 3)}으로 올랐습니다`;
  else if (cur.tr < 0.002) verdict = '점 8개를 거의 외웠습니다';
  else if (deg === best + 1) verdict = '시험 오차가 가장 낮은 차수입니다';
  else verdict = '용량이 더 커져 시험이 다시 나쁩니다';

  return (
    <Viz
      title="차수(용량)를 올리며 점 8개에 곡선 맞추기"
      caption="점은 sin(πx)에 잡음(표준편차 0.2)을 얹어 만든 설명용 합성 데이터입니다. 왼쪽에서 파랑 점이 학습 8개, 주황 점이 시험 200개이고 점선은 잡음 없는 참값입니다. 오차는 평균 제곱 오차(MSE)이며, 오른쪽의 '잡음 바닥 0.04'는 잡음 때문에 시험 오차가 내려갈 수 없는 값(0.2²)입니다."
    >
      <Controls>
        <Slider label="차수" min={1} max={7} value={deg} onChange={setDeg} />
        <Btn on={showTest} onClick={() => setShowTest(!showTest)}>시험 점 200개 보기</Btn>
        <Btn on={reg} onClick={() => setReg(!reg)}>정칙화 켜기 (λ=0.1)</Btn>
      </Controls>
      <div className={s.two}>
        <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W1} ${H1}`} className={s.svg} role="img" aria-label={`${deg}차 다항식이 학습 점 8개를 지나는 모양`}>
          <line x1={PX.l} y1={sy(0)} x2={W1 - PX.r} y2={sy(0)} stroke="var(--vgrid)" />
          <line x1={sx(0)} y1={PX.t} x2={sx(0)} y2={H1 - PX.b} stroke="var(--vgrid)" />
          <polyline points={truth.join(' ')} fill="none" stroke="var(--ifm-color-emphasis-600)" strokeDasharray="4 4" strokeWidth="1.5" />
          <polyline points={truth.join(' ')} fill="none" stroke="transparent" strokeWidth="10" pointerEvents="stroke" {...tipL.tipProps('잡음이 없을 때의 참값 sin(πx)입니다. 모델은 이 곡선을 모르고 학습 점 8개만 봅니다.')} />
          {showTest ? (
            <g {...tipL.tipProps('학습에 쓰지 않은 시험 점 200개입니다. 처음 보는 입력에서 얼마나 맞히는지 재는 데 씁니다.')}>
              {TEST_X.map((x, i) => <circle key={i} cx={sx(x)} cy={sy(TEST_Y[i])} r={2} fill="var(--vb)" fillOpacity="0.45" />)}
            </g>
          ) : null}
          <polyline points={curve.join(' ')} fill="none" stroke="var(--vc)" strokeWidth="2.5" />
          <polyline points={curve.join(' ')} fill="none" stroke="transparent" strokeWidth="10" pointerEvents="stroke" {...tipL.tipProps(`학습 점 8개에 ${deg}차 다항식을 맞춘 곡선입니다. 차수가 곡선이 얼마나 휠 수 있는지를 정하고, 이 수가 곧 용량입니다.${reg ? ' 정칙화(λ=0.1)가 켜져 있어서 가중치가 커지지 않게 눌려 있습니다.' : ''}`)} />
          <g {...tipL.tipProps('학습에 쓴 점 8개입니다. 참값(점선)에 잡음이 섞여 있어서 점이 곡선에서 조금씩 벗어나 있습니다.')}>
            {TRAIN_X.map((x, i) => (
              <circle key={i} cx={sx(x)} cy={sy(TRAIN_Y[i])} r={4.5} fill="var(--va)" stroke="var(--ifm-background-color)" />
            ))}
          </g>
          <g {...tipL.tipProps('보라 곡선이 지금 고른 차수로 맞춘 곡선입니다. 위 슬라이더로 차수를 바꿉니다.')}>
            <rect x={PX.l + 2} y={PX.t - 2} width={128} height={16} fill="none" pointerEvents="all" />
            <text x={PX.l + 4} y={PX.t + 10} className={s.ts}>보라 곡선 = {deg}차 맞춤</text>
            <TipMark x={PX.l + 4} y={PX.t + 10} text={`보라 곡선 = ${deg}차 맞춤`} size={11.5} anchor="start" dy={3} />
          </g>
          <text x={W1 - PX.r} y={H1 - 8} className={s.ts} textAnchor="end">x (−1 ~ 1)</text>
        </svg>
        {tipL.tipLayer}
        </div>
        <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W2} ${H2}`} className={s.svg} role="img" aria-label="차수에 따른 학습 오차와 시험 오차">
          <line x1={40} y1={ey(0)} x2={W2 - 14} y2={ey(0)} stroke="var(--vgrid)" />
          <line x1={40} y1={34} x2={40} y2={ey(0)} stroke="var(--vgrid)" />
          {0.04 < ymax ? (
            <g>
              <line x1={40} y1={ey(0.04)} x2={W2 - 14} y2={ey(0.04)} stroke="var(--ifm-color-emphasis-500)" strokeDasharray="3 4" />
              <line x1={40} y1={ey(0.04)} x2={W2 - 14} y2={ey(0.04)} stroke="transparent" strokeWidth="10" pointerEvents="stroke" {...tipR.tipProps('점에 섞인 잡음(표준편차 0.2)의 제곱 0.2² = 0.04입니다. 새 점의 잡음은 어떤 모델도 맞힐 수 없어서 시험 오차는 이 값 밑으로 내려갈 수 없습니다.')} />
              <text x={W2 - 16} y={ey(0.04) - 4} className={s.ts} textAnchor="end">잡음 바닥 0.04</text>
              <TipMark x={W2 - 16} y={ey(0.04) - 4} text="잡음 바닥 0.04" size={11.5} anchor="end" dy={3} />
            </g>
          ) : null}
          <polyline points={line('tr')} fill="none" stroke="var(--va)" strokeWidth="2" />
          <polyline points={line('te')} fill="none" stroke="var(--vb)" strokeWidth="2" />
          {rows.map((r, i) => (
            <g key={i} onClick={() => setDeg(i + 1)} {...tipR.tipProps(`${i + 1}차: 학습 오차 ${fmt(r.tr, 3)}, 시험 오차 ${fmt(r.te, 3)}입니다. 누르면 이 차수로 바뀝니다.`)} style={{cursor: 'pointer'}}>
              <circle cx={ex(i + 1)} cy={ey(r.tr)} r={i + 1 === deg ? 6 : 3.5} fill="var(--va)" />
              <circle cx={ex(i + 1)} cy={ey(r.te)} r={i + 1 === deg ? 6 : 3.5} fill="var(--vb)" />
              <rect x={ex(i + 1) - 18} y={H2 - 26} width={36} height={18} fill="none" pointerEvents="all" />
              <text x={ex(i + 1)} y={H2 - 12} className={s.ts} textAnchor="middle" fontWeight={i + 1 === deg ? 700 : 400}>{i + 1}차</text>
            </g>
          ))}
          <g {...tipR.tipProps(`시험 오차가 가장 낮은 차수(${best + 1}차)입니다. 이보다 용량이 커지면 학습 점을 더 외워서 시험 오차가 다시 오릅니다.`)}>
            <text x={ex(best + 1)} y={ey(rows[best].te) - 10} className={s.ts} textAnchor="middle">시험 최저</text>
            <TipMark x={ex(best + 1)} y={ey(rows[best].te) - 10} text="시험 최저" size={11.5} dy={3} />
          </g>
          <g {...tipR.tipProps('차수마다 학습 점 8개에서 잰 오차입니다. 차수가 오를수록 곡선이 점에 더 붙어서 계속 내려가고, 7차에서는 0이 됩니다.')}>
            <rect x={44} y={5} width={86} height={16} fill="none" pointerEvents="all" />
            <circle cx={52} cy={13} r={4.5} fill="var(--va)" />
            <text x={61} y={17} className={s.ts}>학습 오차</text>
            <TipMark x={61} y={17} text="학습 오차" size={11.5} anchor="start" dy={3} />
          </g>
          <g {...tipR.tipProps('차수마다 학습에 쓰지 않은 시험 점 200개에서 잰 오차입니다. 처음에는 내려가다가 용량이 너무 커지면 다시 오릅니다.')}>
            <rect x={134} y={5} width={86} height={16} fill="none" pointerEvents="all" />
            <circle cx={142} cy={13} r={4.5} fill="var(--vb)" />
            <text x={151} y={17} className={s.ts}>시험 오차</text>
            <TipMark x={151} y={17} text="시험 오차" size={11.5} anchor="start" dy={3} />
          </g>
          <g {...tipR.tipProps('MSE는 평균 제곱 오차입니다. 곡선과 점의 세로 차이를 제곱해 평균한 값이고 작을수록 잘 맞습니다.')}>
            <text x={4} y={30} className={s.ts}>MSE</text>
            <TipMark x={4} y={30} text="MSE" size={11.5} anchor="start" dy={3} />
          </g>
        </svg>
        {tipR.tipLayer}
        </div>
      </div>
      <Stats>
        <Stat label="학습 오차" value={fmt(cur.tr, 4)} />
        <Stat label="시험 오차" value={fmt(cur.te, 4)} />
        <Stat label="간격 (시험 − 학습)" value={fmt(gap, 4)} tone={gap > 0.05 ? 'bad' : undefined} />
        <Stat label="시험이 가장 낮은 차수" value={`${best + 1}차`} tone="good" />
      </Stats>
      <Note>{verdict}. 오른쪽 그래프의 점을 눌러도 차수가 바뀝니다. 7차에서 정칙화를 켜면 곡선이 얌전해지고 학습 오차가 오릅니다. λ는 가중치가 커지는 것에 물리는 벌점의 세기이고 0이면 누르지 않습니다.</Note>
    </Viz>
  );
}
