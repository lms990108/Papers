import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {E2, path2, tr} from './lib';

// 같은 오차 곡면 E(w1, w2) = (w1 - 3)^2 + 10 (w2 - 1)^2 의 등고선 지도 위에서
// full batch 경사하강법(매끈한 길)과 mini-batch SGD(흔들리는 길)를 같은 시작점 (0, 0)에서 비교한다.
// 표본 1,000개는 표본마다 그릇의 바닥 (a, b)가 조금씩 다르고, 평균이 (3, 1)이다.
// 표본 p의 오차는 (w1 - a_p)^2 + 10 (w2 - b_p)^2 이고, 이 평균 기울기가 E의 기울기와 정확히 같다.
// 의사 난수의 씨앗을 고정해서 렌더마다, 서버와 브라우저에서 모두 같은 길이 나온다.

// SIM-START
const N = 1000; // 학습 표본 수
const K = 60; // 보여 줄 갱신 횟수
const EPS = 0.03; // learning rate
const SD = [2.5, 0.5]; // 표본마다 바닥이 흩어진 정도(표준편차)
const BSS = [1, 8, 32]; // 고를 수 있는 batch size

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const standardize = (v) => {
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length);
  return v.map((e) => (e - m) / sd);
};
const makeData = () => {
  const rand = rng(2024);
  const za = standardize(Array.from({length: N}, () => gauss(rand)));
  const zb = standardize(Array.from({length: N}, () => gauss(rand)));
  return {A: za.map((z) => 3 + SD[0] * z), B: zb.map((z) => 1 + SD[1] * z)};
};
const runSgd = (bs, A, B) => {
  const rand = rng(777);
  const pts = [[0, 0]];
  let [w1, w2] = [0, 0];
  while (pts.length <= K) {
    const order = Array.from({length: N}, (_, i) => i);
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (let st = 0; st < N && pts.length <= K; st += bs) {
      const batch = order.slice(st, st + bs);
      let g1 = 0;
      let g2 = 0;
      batch.forEach((i) => {
        g1 += 2 * (w1 - A[i]);
        g2 += 20 * (w2 - B[i]);
      });
      w1 -= (EPS * g1) / batch.length;
      w2 -= (EPS * g2) / batch.length;
      pts.push([w1, w2]);
    }
  }
  const loss = pts.map((p) => E2(p[0], p[1]));
  const upAt = loss.map((e, k) => k > 0 && e > loss[k - 1]);
  return {pts, loss, upAt};
};
const build = () => {
  const {A, B} = makeData();
  const gd = path2(EPS, EPS, K);
  const runs = {};
  BSS.forEach((bs) => {
    runs[bs] = runSgd(bs, A, B);
  });
  return {gd, gdLoss: gd.map((p) => E2(p[0], p[1])), runs};
};
// SIM-END

const DATA = build();
// ----- 지도(위)와 loss 곡선(아래)의 좌표 -----
// 두 그림을 각각 폭 400짜리 svg로 나눠, 휴대폰에서도 가로로 밀지 않고 정답과 곡선 끝까지 한눈에 보이게 한다.
const W = 400;
const H = 204; // 지도 svg의 높이
const L = 40;
const R = 392;
const D1 = [-0.5, 5];
const D2 = [-0.4, 2];
const SC = (R - L) / (D1[1] - D1[0]);
const MT = 14;
const MB = MT + SC * (D2[1] - D2[0]);
const mx = (w1) => L + (w1 - D1[0]) * SC;
const my = (w2) => MB - (w2 - D2[0]) * SC;
const inDomain = (p) => p[0] >= D1[0] && p[0] <= D1[1] && p[1] >= D2[0] && p[1] <= D2[1];
const clampPt = (p) => [Math.min(D1[1], Math.max(D1[0], p[0])), Math.min(D2[1], Math.max(D2[0], p[1]))];

const CT = 24; // 곡선 svg 안의 위치
const CB = 154;
const CH = 194; // 곡선 svg의 높이
const EMIN = 0.002;
const EMAX = 30;
const LMIN = Math.log10(EMIN);
const LMAX = Math.log10(EMAX);
const cx = (k) => L + (k / K) * (R - L);
const cy = (e) => CB - ((Math.log10(Math.min(EMAX, Math.max(EMIN, e))) - LMIN) / (LMAX - LMIN)) * (CB - CT);

const LEVELS = [1, 2, 4, 8, 16];
const CONTOURS = (() => {
  const segs = [];
  LEVELS.forEach((c) => {
    let run = [];
    for (let k = 0; k <= 160; k++) {
      const t = (k / 160) * 2 * Math.PI;
      const p = [3 + Math.sqrt(c) * Math.cos(t), 1 + Math.sqrt(c / 10) * Math.sin(t)];
      if (inDomain(p)) {
        run.push(p);
      } else {
        if (run.length > 1) segs.push({c, run});
        run = [];
      }
    }
    if (run.length > 1) segs.push({c, run});
  });
  return segs;
})();
// 등고선 이름표: 타원 위의 한 점(w1 = 3 + 0.55 sqrt(c))에 붙인다. 겹치지 않게 E = 2와 8만 붙인다.
const LABELS = [2, 8].map((c) => ({c, w1: 3 + 0.55 * Math.sqrt(c), w2: 1 + Math.sqrt((c * (1 - 0.3025)) / 10)}));

const pts2 = (arr) => arr.map((p) => `${mx(p[0]).toFixed(1)},${my(p[1]).toFixed(1)}`).join(' ');
const pts3 = (arr) => arr.map((e, k) => `${cx(k).toFixed(1)},${cy(e).toFixed(1)}`).join(' ');

// 시작점 a에서 (dx, dy) 쪽으로 길이 len(px)짜리 화살표
function Arrow({a, dx, dy, color, len = 34, tip}) {
  const n = Math.hypot(dx, dy);
  if (!(n > 1e-12)) return null;
  const ux = dx / n;
  const uy = dy / n;
  const bx = a.X + ux * len;
  const by = a.Y + uy * len;
  const px = -uy;
  const py = ux;
  return (
    <g {...tip}>
      <line x1={a.X} y1={a.Y} x2={bx} y2={by} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
      <line x1={a.X} y1={a.Y} x2={bx} y2={by} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
      <polygon points={`${bx + ux * 7},${by + uy * 7} ${bx + px * 5},${by + py * 5} ${bx - px * 5},${by - py * 5}`} fill={color} />
    </g>
  );
}

// 숫자 뒤 조사: 끝 숫자가 영·삼·육이면 '으로', 아니면 '로'
const ro = (str) => (/[036]$/.test(str) ? '으로' : '로');

const TICK_MS = 260;
const HOLD = 8; // 끝에서 잠시 멈추는 칸 수

export default function SgdPaths() {
  const mapTip = useSvgTip();
  const chartTip = useSvgTip();
  const tm = mapTip.tipProps;
  const tc = chartTip.tipProps;
  const [bs, setBs] = useState(8);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);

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
    const id = setInterval(() => setT((v) => (v >= K + HOLD ? 0 : v + 1)), TICK_MS);
    return () => clearInterval(id);
  }, [playing]);

  const k = Math.min(t, K);
  const run = DATA.runs[bs];
  const gd = DATA.gd;
  const gdLoss = DATA.gdLoss;

  const sgdTrail = run.pts.slice(0, k + 1).map(clampPt);
  const gdTrail = gd.slice(0, k + 1).map(clampPt);
  const sgdNow = clampPt(run.pts[k]);
  const gdNow = clampPt(gd[k]);
  const ups = run.upAt.slice(1, k + 1).filter(Boolean).length;
  const up = k > 0 && run.upAt[k];

  // 이번 갱신(k번째)의 방향 비교: 갱신 전 SGD 위치에서 본 두 방향
  let arrows = null;
  if (k > 0) {
    const p0 = run.pts[k - 1];
    const p1 = run.pts[k];
    const a = {X: mx(p0[0]), Y: my(p0[1])};
    arrows = {
      a,
      full: {dx: -2 * (p0[0] - 3), dy: 20 * (p0[1] - 1)}, // 화면 y는 아래가 +라서 부호를 바꿔 준다
      batch: {dx: p1[0] - p0[0], dy: -(p1[1] - p0[1])},
    };
  }

  const choose = (v) => {
    setBs(v);
    setT(0);
  };

  let note;
  if (k === 0) {
    note = `둘 다 (0, 0)에서 출발합니다. 이 자리의 오차는 E = ${tr(gdLoss[0], 3)}입니다. 첫 갱신에서 full batch는 표본 1,000개의 평균 기울기를, SGD는 표본 ${bs}개의 기울기를 씁니다.`;
  } else {
    const pg = gd[k];
    const ps = run.pts[k];
    note = `${k}번째 갱신. full batch는 표본 1,000개를 모두 읽고 (${tr(pg[0], 2)}, ${tr(pg[1], 2)})로 옮겨 E = ${tr(gdLoss[k], 3)}입니다. SGD는 표본 ${bs}개만 읽고 (${tr(ps[0], 2)}, ${tr(ps[1], 2)})로 옮겨 E = ${tr(run.loss[k], 3)}입니다. SGD의 E가 ${tr(run.loss[k - 1], 3)}에서 ${tr(run.loss[k], 3)}${ro(tr(run.loss[k], 3))} ${up ? '올랐습니다. 이번 batch가 가리킨 방향이 전체 평균 방향과 달랐기 때문입니다.' : '내려갔습니다.'}`;
    if (k === K) {
      note += ` 60번 갱신하는 동안 SGD의 E가 오른 갱신은 ${run.upAt.slice(1).filter(Boolean).length}번이고, full batch는 0번입니다. 그래도 SGD의 E는 처음 19에서 크게 내려왔습니다.`;
    }
  }

  return (
    <Viz
      title="같은 시작점에서 출발한 full batch와 SGD"
      caption={`위는 파라미터 (w₁, w₂)의 지도이고 가는 선은 오차가 같은 점을 이은 등고선(E = 1, 2, 4, 8, 16)입니다. 가장 안쪽의 (3, 1)이 정답입니다. 아래는 갱신마다 전체 데이터로 잰 오차 E이고 세로 눈금은 한 칸마다 10배(로그 눈금)입니다. 빨강 점은 E가 오른 갱신입니다. 표본 1,000개는 설명용으로 만든 데이터이고 두 길 모두 learning rate는 ${EPS}입니다.`}
    >
      <Controls>
        <span className={s.ts}>batch size</span>
        {BSS.map((v) => (
          <Btn key={v} on={bs === v} onClick={() => choose(v)}>{v}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setT(Math.max(0, k - 1)); }}>이전 갱신</Btn>
        <Btn onClick={() => { setPlaying(false); setT(Math.min(K, k + 1)); }}>다음 갱신</Btn>
      </Controls>
      <div style={{fontSize: '0.85rem', margin: '4px 0'}}>
        <span style={{color: 'var(--va)', fontWeight: 700}}>파랑 길</span>은 full batch(표본 1,000개의 평균 기울기), <span style={{color: 'var(--vb)', fontWeight: 700}}>주황 길</span>은 batch size {bs}인 SGD입니다. 화살표는 이번 갱신 직전의 SGD 위치에서 <span style={{color: 'var(--vok)', fontWeight: 700}}>초록</span>이 전체 평균의 내리막 방향, <span style={{color: 'var(--vb)', fontWeight: 700}}>주황</span>이 이번 batch가 실제로 간 방향입니다.
      </div>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 560}} role="img" aria-label="등고선 지도 위에서 full batch 경사하강법의 매끈한 경로와 mini-batch SGD의 흔들리는 경로를 비교하는 그림">
        <rect x={L} y={MT} width={R - L} height={MB - MT} fill="none" stroke="var(--ifm-color-emphasis-400)" />
        {CONTOURS.map((sg, i) => (
          <polyline key={i} points={pts2(sg.run)} fill="none" stroke="var(--ifm-color-emphasis-500)" strokeWidth={1.2} />
        ))}
        {LABELS.map((lb) => (
          <g key={lb.c} {...tm(`등고선입니다. 이 선 위의 점은 모두 오차가 E = ${lb.c}로 같고, 안쪽 선일수록 오차가 작습니다.`)}>
            <rect x={mx(lb.w1) - 22} y={my(lb.w2) - 15} width={44} height={16} fill="transparent" pointerEvents="all" />
            <text x={mx(lb.w1)} y={my(lb.w2) - 3} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-color-emphasis-700)', stroke: 'var(--ifm-background-surface-color)', strokeWidth: 3, paintOrder: 'stroke'}}>E = {lb.c}</text>
            <TipMark x={mx(lb.w1)} y={my(lb.w2) - 3} text={`E = ${lb.c}`} size={11.5} />
          </g>
        ))}
        {[0, 1, 2, 3, 4, 5].map((v) => (
          <g key={v}>
            <line x1={mx(v)} y1={MB} x2={mx(v)} y2={MB + 4} stroke="var(--ifm-color-emphasis-500)" />
            <text x={mx(v)} y={MB + 16} textAnchor="middle" className={s.ts}>{v}</text>
          </g>
        ))}
        {[0, 1, 2].map((v) => (
          <g key={v}>
            <line x1={L - 4} y1={my(v)} x2={L} y2={my(v)} stroke="var(--ifm-color-emphasis-500)" />
            <text x={L - 8} y={my(v) + 4} textAnchor="end" className={s.ts}>{v}</text>
          </g>
        ))}
        <g {...tm('첫 번째 파라미터 w₁의 값입니다. 지도의 한 점 (w₁, w₂)가 파라미터 한 쌍입니다.')}>
          <rect x={R - 20} y={MB + 18} width={24} height={16} fill="transparent" pointerEvents="all" />
          <text x={R} y={MB + 30} textAnchor="end" className={s.ts}>w₁</text>
          <TipMark x={R} y={MB + 30} text="w₁" size={11.5} anchor="end" />
        </g>
        <g {...tm('두 번째 파라미터 w₂의 값입니다. 오차가 w₂ 쪽으로 더 가파르게 변해서, 등고선이 가로로 길쭉한 타원입니다.')}>
          <rect x={L + 2} y={MT} width={24} height={16} fill="transparent" pointerEvents="all" />
          <text x={L + 4} y={MT + 12} className={s.ts}>w₂</text>
          <TipMark x={L + 4} y={MT + 12} text="w₂" size={11.5} anchor="start" />
        </g>

        <g {...tm('오차가 가장 작은 자리입니다. 두 길 모두 여기를 향해 갑니다.')}>
          <circle cx={mx(3)} cy={my(1)} r={11} fill="transparent" pointerEvents="all" />
          <circle cx={mx(3)} cy={my(1)} r={5} fill="var(--vok)" />
          <text x={mx(3) + 9} y={my(1) + 4} className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700, stroke: 'var(--ifm-background-surface-color)', strokeWidth: 3, paintOrder: 'stroke'}}>정답 (3, 1)</text>
        </g>

        <polyline points={pts2(gdTrail)} fill="none" stroke="var(--va)" strokeWidth={2.5} />
        <polyline points={pts2(gdTrail)} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...tm('full batch가 지나온 길입니다. 표본 1,000개의 평균 기울기를 쓰므로 매끈하게 정답으로 갑니다.')} />
        {gdTrail.map((p, i) => (
          <circle key={i} cx={mx(p[0])} cy={my(p[1])} r={2.5} fill="var(--va)" />
        ))}
        <polyline points={pts2(sgdTrail)} fill="none" stroke="var(--vb)" strokeWidth={2} strokeOpacity={0.9} />
        <polyline points={pts2(sgdTrail)} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...tm(`SGD가 지나온 길입니다. 갱신마다 표본 ${bs}개의 기울기만 쓰므로 같은 쪽으로 가되 흔들립니다.`)} />
        {sgdTrail.map((p, i) => (
          <circle key={i} cx={mx(p[0])} cy={my(p[1])} r={2.5} fill="var(--vb)" />
        ))}

        {arrows ? (
          <g>
            <Arrow a={arrows.a} dx={arrows.full.dx} dy={arrows.full.dy} color="var(--vok)" len={34} tip={tm('이번 갱신 직전의 자리에서, 표본 1,000개 전체의 평균 기울기가 가리키는 내리막 방향입니다. 길이는 방향만 보이도록 일정하게 그렸습니다.')} />
            <Arrow a={arrows.a} dx={arrows.batch.dx} dy={arrows.batch.dy} color="var(--vb)" len={26} tip={tm(`이번 갱신에서 SGD가 실제로 간 방향입니다. 표본 ${bs}개의 기울기로 정해서 초록 화살표와 조금 어긋납니다.`)} />
          </g>
        ) : null}

        <g {...tm('두 길이 함께 출발하는 자리 (w₁, w₂) = (0, 0)입니다. 이 자리의 오차는 E = 19입니다.')}>
          <circle cx={mx(0)} cy={my(0)} r={10} fill="transparent" pointerEvents="all" />
          <circle cx={mx(0)} cy={my(0)} r={4.5} fill="none" stroke="var(--ifm-font-color-base)" strokeWidth={1.5} />
          <text x={mx(0) + 8} y={my(0) + 4} className={s.ts}>시작 (0, 0)</text>
          <TipMark x={mx(0) + 8} y={my(0) + 4} text="시작 (0, 0)" size={11.5} anchor="start" />
        </g>
        <g {...tm(`full batch의 지금 자리입니다. (${tr(gd[k][0], 2)}, ${tr(gd[k][1], 2)})에서 오차는 E = ${tr(gdLoss[k], 3)}입니다.`)}>
          <circle cx={mx(gdNow[0])} cy={my(gdNow[1])} r={11} fill="transparent" pointerEvents="all" />
          <circle cx={mx(gdNow[0])} cy={my(gdNow[1])} r={6.5} fill="var(--va)" stroke="var(--ifm-background-surface-color)" strokeWidth={2} />
        </g>
        <g {...tm(`SGD의 지금 자리입니다. (${tr(run.pts[k][0], 2)}, ${tr(run.pts[k][1], 2)})에서 오차는 E = ${tr(run.loss[k], 3)}입니다.`)}>
          <circle cx={mx(sgdNow[0])} cy={my(sgdNow[1])} r={11} fill="transparent" pointerEvents="all" />
          <circle cx={mx(sgdNow[0])} cy={my(sgdNow[1])} r={6.5} fill="var(--vb)" stroke="var(--ifm-background-surface-color)" strokeWidth={2} />
        </g>

      </svg>
      {mapTip.tipLayer}
      </div>
      <div className={s.tipWrap}>
      <svg viewBox={`0 0 ${W} ${CH}`} className={s.svg} style={{maxWidth: 560}} role="img" aria-label="갱신 횟수에 따른 오차 E의 곡선. full batch는 매끈하게 내려가고 SGD는 흔들리며 내려간다">
        <g {...tc('갱신할 때마다 학습 표본 1,000개 전체로 다시 잰 오차입니다. SGD가 한 갱신에 읽는 표본 수와는 상관없이, 같은 잣대로 비교하려고 전체로 잽니다.')}>
          <rect x={L} y={CT - 24} width={150} height={18} fill="transparent" pointerEvents="all" />
          <text x={L} y={CT - 10} className={s.ts} style={{fontWeight: 700}}>갱신 횟수에 따른 오차 E</text>
          <TipMark x={L} y={CT - 10} text="갱신 횟수에 따른 오차 E" size={11.5} bold anchor="start" />
        </g>
        <rect x={L} y={CT} width={R - L} height={CB - CT} fill="none" stroke="var(--ifm-color-emphasis-400)" />
        {[0.01, 0.1, 1, 10].map((v) => (
          <g key={v}>
            <line x1={L} y1={cy(v)} x2={R} y2={cy(v)} stroke="var(--vgrid)" />
            <g {...tc('세로 눈금은 한 칸마다 10배(로그 눈금)입니다. 오차가 19에서 0.03까지 크게 변해서, 작은 값의 오르내림도 보이게 이렇게 그렸습니다.')}>
              <rect x={4} y={cy(v) - 8} width={L - 6} height={16} fill="transparent" pointerEvents="all" />
              <text x={L - 6} y={cy(v) + 4} textAnchor="end" className={s.ts}>{v}</text>
            </g>
          </g>
        ))}
        {[0, 10, 20, 30, 40, 50, 60].map((v) => (
          <g key={v}>
            <line x1={cx(v)} y1={CB} x2={cx(v)} y2={CB + 4} stroke="var(--ifm-color-emphasis-500)" />
            <text x={cx(v)} y={CB + 16} textAnchor="middle" className={s.ts}>{v}</text>
          </g>
        ))}
        <g {...tc('파라미터를 고친 횟수입니다. 0은 출발점이고, 한 칸이 한 번의 갱신입니다.')}>
          <rect x={R - 56} y={CB + 22} width={58} height={16} fill="transparent" pointerEvents="all" />
          <text x={R} y={CB + 34} textAnchor="end" className={s.ts}>갱신 횟수</text>
          <TipMark x={R} y={CB + 34} text="갱신 횟수" size={11.5} anchor="end" />
        </g>
        <polyline points={pts3(gdLoss.slice(0, k + 1))} fill="none" stroke="var(--va)" strokeWidth={2.5} />
        <polyline points={pts3(gdLoss.slice(0, k + 1))} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...tc('full batch의 오차입니다. 갱신마다 평균 기울기로 가서 거의 매번 내려갑니다.')} />
        <polyline points={pts3(run.loss.slice(0, k + 1))} fill="none" stroke="var(--vb)" strokeWidth={2} />
        <polyline points={pts3(run.loss.slice(0, k + 1))} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" {...tc(`SGD(batch size ${bs})의 오차입니다. 한 갱신이 다른 표본의 오차를 올릴 수 있어서 위아래로 흔들리며 내려갑니다.`)} />
        {run.loss.slice(0, k + 1).map((e, i) => (run.upAt[i] ? (
          <g key={i} {...tc(`${i}번째 갱신에서 E가 ${tr(run.loss[i - 1], 3)}에서 ${tr(e, 3)}로 올랐습니다. 이번 batch가 전체 평균과 다른 쪽으로 갔기 때문입니다.`)}>
            <circle cx={cx(i)} cy={cy(e)} r={8} fill="transparent" pointerEvents="all" />
            <circle cx={cx(i)} cy={cy(e)} r={3.5} fill="var(--vbad)" />
          </g>
        ) : null))}
        <circle cx={cx(k)} cy={cy(gdLoss[k])} r={5} fill="var(--va)" stroke="var(--ifm-background-surface-color)" strokeWidth={1.5} />
        <circle cx={cx(k)} cy={cy(run.loss[k])} r={5} fill="var(--vb)" stroke="var(--ifm-background-surface-color)" strokeWidth={1.5} />
      </svg>
      {chartTip.tipLayer}
      </div>
      <Stats>
        <Stat label="갱신 횟수" value={`${k} / ${K}`} />
        <Stat label="SGD가 E를 올린 갱신" value={`${ups}번`} tone={up ? 'bad' : undefined} />
        <Stat label="한 갱신에 읽는 표본" value={`1,000개 / ${bs}개`} />
      </Stats>
      <Note>{note}</Note>
    </Viz>
  );
}
