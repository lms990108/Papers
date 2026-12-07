import React, {useMemo, useState} from 'react';
import {Viz, Controls, Slider, Btn, Stats, Stat, Note, fmt, styles as s} from '../../Viz';
import {mulberry32} from '../../annSim';
import {useSvgTip, TipMark} from '../../SvgTip';

// 본문의 설정과 같게 문장 수 20으로 고정하고, 후보 수 K만 바꿉니다.
const N = 20;
const MAXK = 50;
// 첫 화면에 쓰는 한 번의 결과(고정 시드): K = 20에서 검증 0.75, 새 시험 0.50입니다.
const FIRST_SEED = 9;
const W = 460;
const L = 24;
const R = 24;
const X = (v) => L + v * (W - L - R);

// 진짜 정확도 0.5인 후보 K개 각각을 n개 문장으로 재었을 때, 최댓값 정확도의 기댓값
function expectedMax(n, K) {
  const cdf = [];
  let c = Math.pow(0.5, n);
  let acc = c;
  cdf.push(acc);
  for (let k = 1; k <= n; k += 1) {
    c = (c * (n - k + 1)) / k;
    acc += c;
    cdf.push(acc);
  }
  let e = 0;
  let prev = 0;
  for (let k = 0; k <= n; k += 1) {
    const cur = Math.pow(Math.min(1, cdf[k]), K);
    e += k * (cur - prev);
    prev = cur;
  }
  return e / n;
}

function Strip({title, titleTip, vals, pick, y, tipProps}) {
  const seen = {};
  return (
    <g>
      <g {...tipProps(titleTip)}>
        <rect x={L - 2} y={y - 58} width={220} height={18} fill="none" pointerEvents="all" />
        <text x={L} y={y - 44} className={s.ts}>{title}</text>
        <TipMark x={L} y={y - 44} text={title} size={11.5} anchor="start" />
      </g>
      <line x1={X(0)} y1={y} x2={X(1)} y2={y} stroke="var(--ifm-color-emphasis-400)" />
      <g {...tipProps('정확도 0.5의 자리입니다. 진짜 정확도가 0.5인 후보는 이 선 둘레에서 흔들립니다. 문장 20개 중 10개를 맞힌 점수입니다.')}>
        <line x1={X(0.5)} y1={y - 40} x2={X(0.5)} y2={y} stroke="var(--vgrid)" strokeDasharray="3 3" />
        <line x1={X(0.5)} y1={y - 40} x2={X(0.5)} y2={y} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
      </g>
      {vals.map((v, i) => {
        const key = Math.round(v * 1000);
        seen[key] = (seen[key] || 0) + 1;
        const row = seen[key] - 1;
        const on = i === pick;
        const tip = '후보 ' + (i + 1) + '번: 문장 20개 중 ' + Math.round(v * N) + '개를 맞혀 정확도 ' + fmt(v, 2) + '입니다.' + (on ? ' 검증 점수가 가장 높아 고른 후보이고, 두 줄에서 같은 주황 점이 같은 후보입니다.' : '');
        return <circle key={i} cx={X(v) + Math.floor(row / 4) * 7} cy={y - 7 - (row % 4) * 8} r={on ? 6 : 3.5} fill={on ? 'var(--vb)' : 'var(--va)'} fillOpacity={on ? 1 : 0.6} {...tipProps(tip)} />;
      })}
      {[0, 0.5, 1].map((v) => (
        <g key={v} {...tipProps('정확도 ' + v + '입니다. 문장 20개 중 맞힌 비율이고, 0.5는 찍는 것과 같은 수준입니다.')}>
          <rect x={X(v) - 12} y={y + 3} width={24} height={15} fill="none" pointerEvents="all" />
          <text x={X(v)} y={y + 14} textAnchor="middle" className={s.ts}>{v}</text>
          <TipMark x={X(v)} y={y + 14} text={String(v)} size={11.5} dy={2.5} />
        </g>
      ))}
    </g>
  );
}

export default function SelectionBias() {
  const {tipProps, tipLayer} = useSvgTip();
  const [K, setK] = useState(20);
  const [seed, setSeed] = useState(FIRST_SEED);

  // 후보 50개를 한 번에 만들어 두고 앞의 K개만 씁니다. K를 바꿔도 같은 후보가 늘고 줄 뿐입니다.
  const all = useMemo(() => {
    const r = mulberry32(seed * 7919 + N);
    const acc = () => {
      let h = 0;
      for (let i = 0; i < N; i += 1) if (r() < 0.5) h += 1;
      return h / N;
    };
    const val = [];
    const test = [];
    for (let i = 0; i < MAXK; i += 1) val.push(acc());
    for (let i = 0; i < MAXK; i += 1) test.push(acc());
    return {val, test};
  }, [seed]);

  const trial = useMemo(() => {
    const val = all.val.slice(0, K);
    const test = all.test.slice(0, K);
    let best = 0;
    val.forEach((v, i) => {
      if (v > val[best]) best = i;
    });
    return {val, test, best};
  }, [all, K]);

  const em = expectedMax(N, K);

  return (
    <Viz
      title="찍는 것과 같은 후보도 많이 고르면 점수가 부풀려집니다"
      caption="진짜 정확도가 모두 0.5인 후보 K개를 문장 20개로 재어 가장 높은 것을 고릅니다. 위 줄은 후보들의 검증 점수, 아래 줄은 같은 후보를 새 시험으로 잰 점수입니다. 주황 점이 고른 후보입니다. 첫 화면은 고정 시드로 한 번 뽑은 결과이고, 기댓값은 정확한 계산입니다."
    >
      <Controls>
        <Slider label="후보 수 K" min={1} max={MAXK} step={1} value={K} onChange={setK} />
        <Btn onClick={() => setSeed(seed + 1)}>한 번 더 해 보기</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg viewBox={'0 0 ' + W + ' 190'} className={s.svg} role="img" aria-label="후보들의 검증 점수와 같은 후보의 새 시험 점수">
          <Strip title="후보 K개의 검증 점수" titleTip={'후보 ' + K + '개를 문장 20개로 재어 얻은 점수입니다. 점 하나가 후보 하나이고, 이 점수를 보고 가장 높은 후보를 고릅니다.'} vals={trial.val} pick={trial.best} y={70} tipProps={tipProps} />
          <Strip title="같은 후보들의 새 시험 점수" titleTip="같은 후보들을 고를 때 쓰지 않은 새 문장 20개로 다시 잰 점수입니다. 위 줄에서 높았던 후보도 여기서는 다시 0.5 둘레로 돌아옵니다." vals={trial.test} pick={trial.best} y={160} tipProps={tipProps} />
        </svg>
        {tipLayer}
      </div>
      <Stats>
        <Stat label="고른 후보의 검증 점수" value={fmt(trial.val[trial.best], 3)} tone={trial.val[trial.best] > 0.55 ? 'bad' : undefined} />
        <Stat label="같은 후보의 새 시험 점수" value={fmt(trial.test[trial.best], 3)} />
      </Stats>
      <Note>
        지금 K = {K}에서 고른 점수의 기댓값은 {fmt(em, 3)}이고, 그 후보를 새 시험으로 재면 기댓값이 0.500입니다. K = 20이면 0.706이고, 아래 본문의 1000번 평균 0.709와 0.706, 새 시험 0.498은 이 값 둘레에서 나온 것입니다. K = 1이면 고르는 일이 없어 부풀림도 없습니다.
      </Note>
    </Viz>
  );
}
