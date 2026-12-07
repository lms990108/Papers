import React, {useRef, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, useDrag, fmt, styles as s} from '../../Viz';
import {makeFrame, clipHalfPlane, clipLine} from './geom';
import {maxMargin} from './svmCore';
import {useSvgTip} from '../../SvgTip';

const W = 420;
const H = 380;
const XR = [-1, 6];
const YR = [-0.8, 5.5];
const M = {l: 10, r: 10, t: 10, b: 10};
const {X, Y, ix, iy} = makeFrame(W, H, XR, YR, M);
const RECT = [[XR[0], YR[0]], [XR[1], YR[0]], [XR[1], YR[1]], [XR[0], YR[1]]];
const START = [[0, 0], [1, 0], [0, 1], [1, 1], [3, 3], [4, 3], [3, 4], [4, 4]];
const T0 = [1.3, 1.1];
const snap = (v) => Math.round(v * 4) / 4;
const cl = (p) => [snap(Math.max(XR[0] + 0.25, Math.min(XR[1] - 0.25, p[0]))), snap(Math.max(YR[0] + 0.25, Math.min(YR[1] - 0.25, p[1])))];
const lab = (i) => (i < 4 ? -1 : 1);

function solve(pts, keep) {
  const idx = pts.map((_, i) => i).filter((i) => keep(i));
  const sol = maxMargin(idx.filter((i) => i < 4).map((i) => pts[i]), idx.filter((i) => i >= 4).map((i) => pts[i]));
  return sol;
}

export default function SvmMargin() {
  const ref = useRef(null);
  const {tipProps, tipLayer} = useSvgTip();
  const [pts, setPts] = useState(START);
  const [tp, setTp] = useState(T0);
  const [only, setOnly] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const {start, svgProps} = useDrag(ref, W, H, (id, q) => {
    const v = cl([ix(q[0]), iy(q[1])]);
    if (id === 't') setTp(v);
    else setPts(pts.map((p, i) => (i === id ? v : p)));
  });

  const full = solve(pts, () => true);
  const f0 = (sol, p) => sol.w[0] * p[0] + sol.w[1] * p[1] + sol.b;
  const isSv = (sol, i) => !!sol && Math.abs(lab(i) * f0(sol, pts[i]) - 1) < 1e-3;
  const svSet = full ? pts.map((_, i) => isSv(full, i)) : pts.map(() => false);
  const sol = only && full ? solve(pts, (i) => svSet[i]) : full;
  const wn = sol ? Math.hypot(sol.w[0], sol.w[1]) : 0;
  const ft = sol ? f0(sol, tp) : 0;
  const same = only && full && sol && Math.abs(sol.w[0] - full.w[0]) < 1e-3 && Math.abs(sol.w[1] - full.w[1]) < 1e-3 && Math.abs(sol.b - full.b) < 1e-3;
  const strip = sol ? clipHalfPlane(clipHalfPlane(RECT, sol.w[0], sol.w[1], sol.b + 1), -sol.w[0], -sol.w[1], 1 - sol.b) : [];
  const ln = (c) => clipLine(sol.w[0], sol.w[1], sol.b - c, XR[0], XR[1], YR[0], YR[1]);
  const narrowLine = clipLine(1, 1, -2.2, XR[0], XR[1], YR[0], YR[1]);
  const narrowPred = tp[0] + tp[1] - 2.2 > 0 ? '+' : '−';

  return (
    <Viz
      title="여백이 가장 큰 직선: 점을 끌어 보세요"
      caption="점 여덟 개는 본문의 8점 예입니다. 초록 띠가 여백이고, 직선 가운데 검은 선이 경계, 양쪽 점선이 여백의 가장자리입니다. 고리 친 점이 서포트 벡터입니다. 초록 네모는 본문의 새 점 (1.3, 1.1)이고 끌어서 옮길 수 있습니다."
    >
      <Controls>
        <Btn on={only} onClick={() => setOnly(!only)}>서포트 벡터만 남기기</Btn>
        <Btn on={narrow} onClick={() => setNarrow(!narrow)}>좁은 직선 x₁+x₂=2.2 겹쳐 보기</Btn>
        <Btn onClick={() => { setPts(START); setTp(T0); setOnly(false); }}>본문의 점으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className={s.canvas} style={{maxWidth: 480}} role="img" aria-label="두 클래스의 점, 최대 여백 직선, 서포트 벡터" {...svgProps}>
        {strip.length > 2 ? <polygon points={strip.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')} fill="var(--vok)" fillOpacity="0.14" {...tipProps(`여백입니다. 경계 양쪽 점선 사이의 띠이고 폭은 2 ÷ w의 길이 = ${fmt(2 / wn, 2)}입니다. 학습 점은 이 띠 안에 들어오지 못합니다.`)} /> : null}
        <line x1={X(XR[0])} y1={Y(0)} x2={X(XR[1])} y2={Y(0)} stroke="var(--vgrid)" />
        <line x1={X(0)} y1={Y(YR[0])} x2={X(0)} y2={Y(YR[1])} stroke="var(--vgrid)" />
        {sol ? [[0, 'var(--ifm-font-color-base)', 2.5, undefined, '경계입니다. 점수 f(x)가 0인 선이고, 한쪽은 + 판정, 반대쪽은 − 판정입니다.'], [1, 'var(--vb)', 1.3, '4 3', '+쪽 가장자리입니다. 점수가 +1인 선이고, + 클래스의 서포트 벡터가 여기에 닿습니다.'], [-1, 'var(--va)', 1.3, '4 3', '−쪽 가장자리입니다. 점수가 −1인 선이고, − 클래스의 서포트 벡터가 여기에 닿습니다.']].map((l) => {
          const q = ln(l[0]);
          return q ? (
            <g key={l[0]} {...tipProps(l[4])}>
              <line x1={X(q[0][0])} y1={Y(q[0][1])} x2={X(q[1][0])} y2={Y(q[1][1])} stroke={l[1]} strokeWidth={l[2]} strokeDasharray={l[3]} />
              <line x1={X(q[0][0])} y1={Y(q[0][1])} x2={X(q[1][0])} y2={Y(q[1][1])} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            </g>
          ) : null;
        }) : null}
        {pts.map((p, i) => {
          const hidden = only && full && !svSet[i];
          const c = lab(i) < 0 ? 'var(--va)' : 'var(--vb)';
          return (
            <g key={i} opacity={hidden ? 0.22 : 1}>
              {!hidden && svSet[i] ? <circle cx={X(p[0])} cy={Y(p[1])} r={17} fill="none" stroke="var(--vbad)" strokeWidth="2.2" /> : null}
              <circle cx={X(p[0])} cy={Y(p[1])} r={hidden ? 6 : 11} fill={c} />
              {!hidden ? <text x={X(p[0])} y={Y(p[1]) + 5} textAnchor="middle" style={{fill: '#fff', fontSize: 14, fontWeight: 700, pointerEvents: 'none'}}>{lab(i) < 0 ? '−' : '+'}</text> : null}
              {!hidden ? <circle cx={X(p[0])} cy={Y(p[1])} r={16} fill="transparent" {...tipProps(`${lab(i) < 0 ? '−1' : '+1'} 클래스 점 (${fmt(p[0], 2)}, ${fmt(p[1], 2)})입니다. 끌어서 옮길 수 있습니다.${svSet[i] ? ' 빨간 고리가 있는 서포트 벡터라서 이 점이 움직이면 직선도 움직입니다.' : ' 서포트 벡터가 아니라서 여백 안으로 들어오지 않는 한 직선이 그대로입니다.'}`)} style={{cursor: 'grab'}} onPointerDown={start(i)} /> : null}
            </g>
          );
        })}
        {narrow && narrowLine ? (
          <g style={{pointerEvents: 'none'}}>
            <line x1={X(narrowLine[0][0])} y1={Y(narrowLine[0][1])} x2={X(narrowLine[1][0])} y2={Y(narrowLine[1][1])} stroke="var(--vc)" strokeWidth="2.5" strokeDasharray="7 4" />
            <text x={X(-0.95)} y={Y(3.35)} className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700}}>x₁+x₂=2.2</text>
          </g>
        ) : null}
        <rect x={X(tp[0]) - 8} y={Y(tp[1]) - 8} width={16} height={16} fill="var(--vok)" fillOpacity="0.85" />
        <rect x={X(tp[0]) - 16} y={Y(tp[1]) - 16} width={32} height={32} fill="transparent" {...tipProps(`새 점 (${fmt(tp[0], 2)}, ${fmt(tp[1], 2)})입니다. 학습에 쓰이지 않는 시험용 점이고, 여백 직선에서의 점수는 ${fmt(ft, 2)}라서 ${ft > 0 ? '+' : '−'}로 판정합니다. 끌어서 옮길 수 있습니다.`)} style={{cursor: 'grab'}} onPointerDown={start('t')} />
        <text x={X(tp[0]) + 12} y={Y(tp[1]) - 12} className={s.t} style={{fill: 'var(--vok)'}}>새 점</text>
      </svg>
      {tipLayer}
      </div>
      {sol ? (
        <Stats>
          <Stat label="여백 폭 (2 ÷ w의 길이)" value={fmt(2 / wn, 2)} />
          <Stat label="서포트 벡터 수" value={svSet.filter(Boolean).length} />
          <Stat label="새 점 예측 (여백 직선)" value={`${ft > 0 ? '+' : '−'} (점수 ${fmt(ft, 2)})`} />
          {narrow ? <Stat label="새 점 예측 (좁은 직선)" value={narrowPred} tone={tp === T0 && narrowPred === '+' ? 'bad' : undefined} /> : null}
        </Stats>
      ) : null}
      {sol ? (
        <Note>
          {only
            ? (same ? '서포트 벡터만 남겨도 직선이 같습니다. 나머지 점은 직선을 정하는 데 쓰이지 않았습니다.' : '서포트 벡터만 남기자 직선이 달라졌습니다. 점을 옮기는 동안 서포트 벡터가 바뀐 것입니다.')
            : '새 점의 점수가 −1과 1 사이이면 여백 안이라 판정이 약합니다. 본문의 새 점 (1.3, 1.1)은 −1 클래스이고, 여백 직선은 이를 −로 맞힙니다. 좁은 직선을 겹치면 같은 점을 +로 틀립니다.'}
        </Note>
      ) : (
        <Note>직선 하나로 두 묶음을 가를 수 없습니다. 여백 조건을 모두 만족하는 면이 없는 경우입니다. 점을 원래 자리로 돌려 보세요. 본문의 마지막 문단에서 말하는 C 벌점은 이런 겹침에서 여백 안의 점을 허용하는 방법입니다.</Note>
      )}
    </Viz>
  );
}
