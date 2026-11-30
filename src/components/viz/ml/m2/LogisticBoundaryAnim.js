import React, {useEffect, useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {sigmoid, nll, num} from './mlCore';

// 본문의 리뷰 두 개로 "경계가 움직이면 점마다 비율과 오차가 어떻게 바뀌는가"를 본다.
//   리뷰 1 "연기가 좋다": 특성 (1, 0), 정답 긍정(1).   리뷰 2 "결말이 나쁘다": 특성 (0, 1), 정답 부정(0).
// 라운드마다 가중치 w = (w1, -1), 바이어스 0으로 두고 w1만 바꾼다. 점수 s = w1 x1 - x2.
//   리뷰 1의 점수는 w1과 같아서 본문 표의 s = -4, -1, 0, 1, 2, 4가 그대로 나오고, 리뷰 2의 점수는 늘 -1이다.
//   경계(s = 0)는 직선 x2 = w1 x1이라 원점을 중심으로 돌아간다. 라운드 4가 본문의 가중치 (1, -1)이다.
//
// 좌표 설계 (두 그림 모두 viewBox 320 x 300, 그리는 칸은 가로 44~302, 세로 10~268)
//  왼쪽: x1, x2 모두 -1~2 (한 칸 86px). 리뷰 1 (216, 182), 리뷰 2 (130, 96). 라벨은 점 오른쪽 11px.
//  오른쪽: 가로 = 정답 칸의 비율 0~1 (258px), 세로 = 오차 0~4.5 (한 칸 57.3px).
//          리뷰 1은 채운 점(위쪽 라벨), 리뷰 2는 빈 고리(라벨 없음, 표에 적음).

const VW = 320;
const VH = 300;
const L = 44;
const R = 302;
const T = 10;
const B = 268;
const PS = R - L; // 258
const LO = -1;
const HI = 2;
const UNIT = PS / (HI - LO); // 86
const ax = (x) => L + (x - LO) * UNIT;
const ay = (y) => T + (HI - y) * UNIT;
const YMAX = 4.5;
const qx = (q) => L + q * PS;
const ly = (v) => B - (v / YMAX) * (B - T);

const W1S = [-4, -1, 0, 1, 2, 4];
const MAXSTEP = W1S.length - 1;
const STEP_MS = 2400;
const REVIEWS = [
  {name: '리뷰 1', desc: '연기가 좋다', x: [1, 0], t: 1},
  {name: '리뷰 2', desc: '결말이 나쁘다', x: [0, 1], t: 0},
];
const W2 = -1;

const f3 = (v) => v.toFixed(3);
const mn = (str) => String(str).replace('-', '−');

// 사각형을 반평면 sign * f >= 0 으로 자른 다각형 (Sutherland-Hodgman)
function clipHalf(poly, f, sign) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = sign * f(a);
    const fb = sign * f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

const RECT = [[LO, LO], [HI, LO], [HI, HI], [LO, HI]];
const CURVE = Array.from({length: 91}, (_, i) => {
  const e = (i * YMAX) / 90; // 오차 값에서 거꾸로 비율을 구해 곡선을 고르게 찍는다
  return [Math.exp(-e), e];
});

const halo = {paintOrder: 'stroke', stroke: 'var(--ifm-background-surface-color)', strokeWidth: 3, strokeLinejoin: 'round'};

function evalRound(w1) {
  return REVIEWS.map((r) => {
    const sc = w1 * r.x[0] + W2 * r.x[1];
    const p = sigmoid(sc);
    const q = r.t === 1 ? p : 1 - p; // 정답 칸의 비율
    return {...r, s: sc, p, q, loss: nll(q)};
  });
}

export default function LogisticBoundaryAnim() {
  const [step, setStep] = useState(0);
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
    const id = setInterval(() => setStep((v) => (v >= MAXSTEP ? 0 : v + 1)), STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

  const w1 = W1S[step];
  const rows = evalRound(w1);
  const r1 = rows[0];
  const r2 = rows[1];
  const f = (p) => w1 * p[0] + W2 * p[1];
  const posPoly = clipHalf(RECT, f, 1);
  const negPoly = clipHalf(RECT, f, -1);
  const toPx = (poly) => poly.map((p) => `${ax(p[0]).toFixed(1)},${ay(p[1]).toFixed(1)}`).join(' ');
  const side = r1.s > 0 ? '긍정 쪽(맞은 쪽)' : r1.s < 0 ? '부정 쪽(틀린 쪽)' : '경계 위';

  // 리뷰 1 오차 라벨 위치: 곡선 끝에서 잘리지 않게 앵커를 고른다
  const dotX = qx(r1.q);
  const dotY = ly(r1.loss);
  const anchor = r1.q < 0.12 ? 'start' : r1.q > 0.85 ? 'end' : 'middle';
  const lblX = anchor === 'start' ? dotX + 10 : anchor === 'end' ? dotX + 8 : dotX;

  const grad = r1.p - 1;
  const sqGrad = 2 * (r1.p - 1) * r1.p * (1 - r1.p);
  const NOTES = [
    `리뷰 1은 정답이 긍정인데 점수가 ${mn(r1.s)}라 부정 쪽 깊숙이 들어가 있고, 비율은 ${f3(r1.p)}입니다. 정답 칸의 비율이 ${f3(r1.q)}이라 오차가 ${f3(r1.loss)}로, 이 그림에서 가장 큽니다. 이 건의 cross entropy 점수 기울기는 p − t = ${mn(f3(grad))}로 큰데, 시그모이드 뒤에 제곱 오차를 쓰면 약 ${mn(sqGrad.toFixed(3))}로 작아집니다. 아래 "크게 틀린 확신에 큰 벌을 줍니다"가 이 경우입니다.`,
    `점수가 ${mn(r1.s)}로 올라 비율이 ${f3(r1.p)}, 오차가 ${f3(r1.loss)}이 됐습니다. 아직 정답과 반대쪽이지만 확신이 약해져 오차가 4.018에서 크게 줄었습니다. 1.313은 위 계산에서 정답이 부정이었다면 나온 값과 같습니다. 정답 칸의 비율이 0.269로 같기 때문입니다.`,
    `경계가 리뷰 1을 정확히 지납니다. 점수 ${r1.s}, 비율 ${num(r1.p, 3)}로 반반이고, 오차는 ${f3(r1.loss)}입니다.`,
    `위 계산의 가중치 (1, −1)입니다. 점수 ${r1.s}, 비율 ${f3(r1.p)}, 오차 ${f3(r1.loss)}. 이제 리뷰 1도 맞은 쪽입니다. 오른쪽에서 두 점이 겹치는 것은 리뷰 2의 오차도 ${f3(r2.loss)}이기 때문입니다.`,
    `점수 ${r1.s}, 비율 ${f3(r1.p)}, 오차 ${f3(r1.loss)}. 맞은 쪽을 확신할수록 오차는 0에 가까워집니다.`,
    `점수 ${r1.s}, 비율 ${f3(r1.p)}, 오차 ${f3(r1.loss)}. 점수를 2에서 4로 키워도 오차는 0.127에서 ${f3(r1.loss)}로 조금 줄 뿐이라, 곡선이 바닥에 붙어 있습니다.`,
  ];

  return (
    <Viz
      title="경계가 움직이면 점마다 비율과 오차가 달라집니다"
      caption="왼쪽은 두 리뷰를 점으로 찍은 평면이고, 굵은 선이 경계(점수가 0인 곳)입니다. 파랑 영역은 점수가 양수라 긍정으로 읽는 쪽, 주황 영역은 부정으로 읽는 쪽입니다. 오른쪽 곡선은 정답 칸의 비율을 가로, 오차 −log를 세로로 그린 것이고, 파랑 점이 리뷰 1의 오차 자리입니다. 라운드마다 가중치 w₁만 바꿔 경계를 돌립니다(w₂ = −1, 바이어스 0). 리뷰 2는 점수가 늘 −1이라 비율 0.269, 정답 칸의 비율 0.731, 오차 0.313으로 그대로입니다."
    >
      <Controls>
        <span className={s.ts}>라운드</span>
        {W1S.map((v, i) => (
          <Btn key={v} on={step === i} onClick={() => { setPlaying(false); setStep(i); }}>{i + 1} (w₁ = {mn(v)})</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn on={playing} onClick={() => setPlaying(!playing)}>{playing ? '일시정지' : '재생'}</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)); }}>이전</Btn>
        <Btn onClick={() => { setPlaying(false); setStep(Math.min(MAXSTEP, step + 1)); }}>다음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <div style={{display: 'flex', flexWrap: 'wrap', gap: '8px 12px'}}>
        <div style={{flex: '1 1 280px', minWidth: 0}}>
          <div className={s.stage} style={{textAlign: 'center', margin: '4px 0'}}>경계: {mn(w1)}·x₁ − x₂ = 0</div>
          <svg viewBox={`0 0 ${VW} ${VH}`} className={s.svg} style={{touchAction: 'pan-y'}} role="img" aria-label={`두 리뷰와 결정 경계. 가중치 w1 ${w1}일 때 리뷰 1의 점수 ${r1.s}, 비율 ${f3(r1.p)}, 리뷰 2의 점수 ${r2.s}, 비율 ${f3(r2.p)}`}>
            <clipPath id="lbaClip">
              <rect x={L} y={T} width={PS} height={B - T} />
            </clipPath>
            {posPoly.length > 2 ? <polygon points={toPx(posPoly)} fill="var(--va)" fillOpacity={0.16} /> : null}
            {negPoly.length > 2 ? <polygon points={toPx(negPoly)} fill="var(--vb)" fillOpacity={0.16} /> : null}
            <rect x={L} y={T} width={PS} height={B - T} fill="none" stroke="var(--ifm-color-emphasis-400)" />
            {[-1, 0, 1, 2].map((v) => (
              <g key={v}>
                <line x1={ax(v)} y1={T} x2={ax(v)} y2={B} stroke="var(--vgrid)" />
                <line x1={L} y1={ay(v)} x2={R} y2={ay(v)} stroke="var(--vgrid)" />
                <text x={ax(v)} y={B + 14} className={s.ts} textAnchor="middle">{mn(v)}</text>
                <text x={L - 6} y={ay(v) + 4} className={s.ts} textAnchor="end">{mn(v)}</text>
              </g>
            ))}
            <text x={R} y={B + 29} className={s.ts} textAnchor="end">특성 x₁</text>
            <text x={L + 4} y={T + 13} className={s.ts} style={halo}>특성 x₂</text>
            <g clipPath="url(#lbaClip)">
              <line x1={ax(LO)} y1={ay(w1 * LO)} x2={ax(HI)} y2={ay(w1 * HI)} stroke="var(--ifm-font-color-base)" strokeWidth={3.5} strokeLinecap="round" />
            </g>
            {rows.map((r) => (
              <g key={r.name}>
                <circle cx={ax(r.x[0])} cy={ay(r.x[1])} r={7} fill={r.t === 1 ? 'var(--va)' : 'var(--vb)'} stroke="var(--ifm-background-surface-color)" strokeWidth={2} />
                <text x={ax(r.x[0]) + 12} y={ay(r.x[1]) - 2} className={s.ts} style={{...halo, fontWeight: 700}}>{r.name}</text>
                <text x={ax(r.x[0]) + 12} y={ay(r.x[1]) + 12} className={s.ts} style={halo}>p = {f3(r.p)}</text>
              </g>
            ))}
          </svg>
        </div>
        <div style={{flex: '1 1 280px', minWidth: 0}}>
          <div className={s.stage} style={{textAlign: 'center', margin: '4px 0'}}>정답 칸의 비율과 오차 −log</div>
          <svg viewBox={`0 0 ${VW} ${VH}`} className={s.svg} style={{touchAction: 'pan-y'}} role="img" aria-label={`정답 칸의 비율에 대한 오차 곡선. 리뷰 1은 비율 ${f3(r1.q)}에서 오차 ${f3(r1.loss)}, 리뷰 2는 비율 ${f3(r2.q)}에서 오차 ${f3(r2.loss)}`}>
            <rect x={L} y={T} width={PS} height={B - T} fill="none" stroke="var(--ifm-color-emphasis-400)" />
            {[0, 1, 2, 3, 4].map((v) => (
              <g key={v}>
                <line x1={L} y1={ly(v)} x2={R} y2={ly(v)} stroke="var(--vgrid)" />
                <text x={L - 6} y={ly(v) + 4} className={s.ts} textAnchor="end">{v}</text>
              </g>
            ))}
            {[0, 0.5, 1].map((v) => (
              <g key={v}>
                <line x1={qx(v)} y1={T} x2={qx(v)} y2={B} stroke="var(--vgrid)" />
                <text x={qx(v)} y={B + 14} className={s.ts} textAnchor="middle">{v}</text>
              </g>
            ))}
            <text x={R} y={B + 29} className={s.ts} textAnchor="end">정답 칸의 비율</text>
            <text x={R - 4} y={T + 13} className={s.ts} textAnchor="end" style={halo}>오차 −log</text>
            <polyline points={CURVE.map(([q, e]) => `${qx(q).toFixed(1)},${ly(e).toFixed(1)}`).join(' ')} fill="none" stroke="var(--va)" strokeWidth={3} />
            <text x={112} y={48} className={s.ts} style={halo}>틀린 쪽을 확신할수록 급증</text>
            <text x={R - 4} y={170} className={s.ts} textAnchor="end" style={halo}>맞은 확신은 0에 가깝다</text>

            <line x1={dotX} y1={dotY} x2={dotX} y2={B} stroke="var(--vbad)" strokeDasharray="2 3" />
            <circle cx={qx(r2.q)} cy={ly(r2.loss)} r={9.5} fill="none" stroke="var(--vb)" strokeWidth={2.5} />
            <circle cx={dotX} cy={dotY} r={6} fill="var(--va)" stroke="var(--ifm-background-surface-color)" strokeWidth={2} />
            <text x={lblX} y={dotY - 14} className={s.ts} textAnchor={anchor} style={{...halo, fontWeight: 700}}>{f3(r1.loss)}</text>
          </svg>
        </div>
      </div>
      <div className={s.legend}>
        <span><i style={{background: 'var(--va)'}} />파랑 영역·파랑 점: 점수가 양수인 쪽, 리뷰 1(정답 긍정)과 오른쪽의 리뷰 1 오차</span>
        <span><i style={{background: 'var(--vb)'}} />주황 영역·주황 고리: 점수가 음수인 쪽, 리뷰 2(정답 부정)와 오른쪽의 리뷰 2 오차</span>
      </div>
      <table className={s.grid}>
        <thead>
          <tr>
            <th>리뷰 (특성)</th>
            <th>정답</th>
            <th>점수 s</th>
            <th>비율 p</th>
            <th>정답 칸의 비율</th>
            <th>오차 −log</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td>{r.name} ({r.x[0]}, {r.x[1]})</td>
              <td>{r.t === 1 ? '긍정(1)' : '부정(0)'}</td>
              <td>{mn(r.s)}</td>
              <td>{f3(r.p)}</td>
              <td>{f3(r.q)}</td>
              <td>{f3(r.loss)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Stats>
        <Stat label="라운드" value={`${step + 1} / ${W1S.length}`} />
        <Stat label="가중치, 바이어스" value={`(${mn(w1)}, −1), 0`} />
        <Stat label="리뷰 1이 놓인 곳" value={side} tone={r1.s > 0 ? 'good' : r1.s < 0 ? 'bad' : undefined} />
        <Stat label="리뷰 1의 오차" value={f3(r1.loss)} tone={r1.loss < 0.5 ? 'good' : r1.loss > 1 ? 'bad' : undefined} />
      </Stats>
      <Note>{`라운드 ${step + 1}, w₁ = ${mn(w1)}: ${NOTES[step]}`}</Note>
    </Viz>
  );
}
