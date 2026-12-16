import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// HPA(목표 CPU 60%, minReplicas 2, 기본 behavior)가 아침 부하에 반응하는 과정을 시간축에 그린 정적 그림.
// 위: 평균 CPU 사용률. 0~1분 60%, 1분 90%, 1분 15초에 5개가 되어 54%, 4분 부하 감소로 24%, 9분 15초에 2개가 되어 60%.
// 아래: 실제 replicas(실선)와 그 계산의 추천값(점선). 4분 15초부터 추천은 2지만 줄일 때 안정화 창 300초 때문에 9분 15초까지 5 유지.
// 색: 사용률 파랑(--va), 목표선 회색, replicas 보라(--vc), 추천값 주황(--vb), 안정화 창 회색 띠.
// 좌표: viewBox 460 x 312. 가로 0~12분 = x 64~446.

const W = 460;
const H = 312;
const X0 = 64;
const X1 = 446;
const x = (m) => X0 + ((X1 - X0) * m) / 12;

// 위 칸: 0~100%
const U0 = 132;
const UT = 44;
const uy = (p) => U0 - ((U0 - UT) * p) / 100;
// 아래 칸: 0~6개
const R0 = 262;
const RT = 172;
const ry = (n) => R0 - ((R0 - RT) * n) / 6;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const UTIL = [
  [0, 60], [1, 60], [1, 90], [1.25, 90], [1.25, 54], [4, 54], [4, 24], [9.25, 24], [9.25, 60], [12, 60],
];
const REPL = [
  [0, 3], [1.25, 3], [1.25, 5], [9.25, 5], [9.25, 2], [12, 2],
];
const REC = [
  [0, 3], [1.25, 3], [1.25, 5], [4.25, 5], [4.25, 2], [12, 2],
];
const pts = (arr, fy) => arr.map(([m, v]) => `${x(m)},${fy(v)}`).join(' ');

const STEPS = [
  {n: 1, m: 1.25, yy: ry(5) - 14, tip: '① 1분 15초: 평균 사용률 90%를 본 계산에서 추천값 ceil(3 × 90 / 60) = 5가 나옵니다. 늘리는 쪽은 안정화 창이 0초라 바로 5개가 됩니다.'},
  {n: 2, m: 4.25, yy: ry(2) + 16, tip: '② 4분 15초: 부하가 빠져 사용률이 24%가 되고, 추천값 ceil(5 × 24 / 60) = 2가 나옵니다.'},
  {n: 3, m: 6.75, yy: ry(5) - 14, tip: '③ 4~9분: 추천값은 2지만 지난 300초 안에 5라는 추천이 남아 있어, 창 안의 최댓값 5를 그대로 씁니다.'},
  {n: 4, m: 9.25, yy: ry(2) + 16, tip: '④ 9분 15초: 마지막 5 추천이 창 밖으로 밀려나 2개로 줄어듭니다. 같은 부하를 파드 2개가 나눠 받아 사용률은 60%가 됩니다.'},
];

export default function AutoscalingHpaTimeline() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="HPA가 아침 부하에 반응하는 과정 (목표 CPU 60%, 기본 behavior)"
      caption="위는 agent-api 파드들의 평균 CPU 사용률, 아래는 실제 replicas(보라 실선)와 HPA가 계산한 추천값(주황 점선)입니다. 늘릴 때는 추천이 나오자마자 따라가고, 줄일 때는 지난 300초의 추천값 중 최댓값을 쓰므로 회색 띠 구간 동안 5개를 유지합니다. 번호에 마우스를 올리면 그 시점의 계산이 나옵니다. 시각과 사용률은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="0분부터 12분까지의 두 그래프. 위는 평균 CPU 사용률로 60퍼센트에서 1분에 90퍼센트로 오르고, 파드가 5개가 된 뒤 54퍼센트, 4분에 24퍼센트로 떨어졌다가 9분 15초에 60퍼센트가 된다. 아래는 replicas로 3개에서 1분 15초에 5개가 되고, 추천값은 4분 15초에 2로 내려가지만 실제 replicas는 안정화 창 때문에 9분 15초에야 2개로 줄어든다."
        >
          {/* 안정화 창 띠 */}
          <g {...tipProps('안정화 창(기본 300초): 줄이는 방향의 결정은 지난 5분 동안의 추천값 중 가장 큰 값을 씁니다. 이 구간에는 4분 무렵의 추천값 5가 남아 있어 실제 replicas가 5로 유지됩니다.')}>
            <rect x={x(4.25)} y={RT - 8} width={x(9.25) - x(4.25)} height={R0 - RT + 8} fill={tint(MUTED, 14)} pointerEvents="all" />
            <text x={x(6.75)} y={ry(3.6)} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              안정화 창 300초
            </text>
            <TipMark x={x(6.75)} y={ry(3.6)} text="안정화 창 300초" size={11.5} bold />
          </g>

          {/* ---------- 위: 사용률 ---------- */}
          <text x={12} y={22} className={s.t} style={{fontWeight: 700}}>
            평균 CPU 사용률
          </text>
          {[0, 50, 100].map((p) => (
            <g key={p}>
              <line x1={X0} y1={uy(p)} x2={X1} y2={uy(p)} stroke={LINE} strokeWidth={p === 0 ? 1 : 0.6} />
              <text x={X0 - 6} y={uy(p) + 4} textAnchor="end" className={s.ts}>
                {p}%
              </text>
            </g>
          ))}
          <g {...tipProps('목표 60%: HPA는 평균 사용률을 이 값에 맞추려고 파드 수를 계산합니다. 사용률은 실제 CPU 사용량을 컨테이너 requests로 나눈 값입니다.')}>
            <line x1={X0} y1={uy(60)} x2={X1} y2={uy(60)} stroke={MUTED} strokeWidth={1.4} strokeDasharray="6 4" />
            <line x1={X0} y1={uy(60)} x2={X1} y2={uy(60)} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={X1} y={uy(60) - 5} textAnchor="end" className={s.ts} style={{fontWeight: 600}}>
              목표 60%
            </text>
          </g>
          <g {...tipProps('평균 CPU 사용률: 부하가 같아도 파드 수가 바뀌면 달라집니다. 1분 15초에 3개에서 5개가 되자 90%가 54%로, 9분 15초에 5개에서 2개가 되자 24%가 60%로 바뀝니다.')}>
            <polyline points={pts(UTIL, uy)} fill="none" stroke="var(--va)" strokeWidth={2.2} />
            <polyline points={pts(UTIL, uy)} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <text x={x(1.25) + 4} y={uy(90) - 5} className={s.ts} style={{fill: 'var(--va)', fontWeight: 600}}>
            90%
          </text>
          <text x={x(4) + 4} y={uy(24) - 5} className={s.ts} style={{fill: 'var(--va)', fontWeight: 600}}>
            24%
          </text>

          {/* ---------- 아래: replicas ---------- */}
          <text x={12} y={158} className={s.t} style={{fontWeight: 700}}>
            replicas
          </text>
          {[0, 2, 4, 6].map((n) => (
            <g key={n}>
              <line x1={X0} y1={ry(n)} x2={X1} y2={ry(n)} stroke={LINE} strokeWidth={n === 0 ? 1 : 0.6} />
              <text x={X0 - 6} y={ry(n) + 4} textAnchor="end" className={s.ts}>
                {n}
              </text>
            </g>
          ))}
          <g {...tipProps('추천값: 15초마다 계산한 desiredReplicas입니다. 4분 15초부터 2를 추천하지만 바로 적용되지는 않습니다.')}>
            <polyline points={pts(REC, ry)} fill="none" stroke="var(--vb)" strokeWidth={2} strokeDasharray="5 4" />
            <polyline points={pts(REC, ry)} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <g {...tipProps('실제 replicas: HPA가 Deployment에 적은 파드 수입니다. 늘릴 때는 추천을 바로 따르고, 줄일 때는 안정화 창이 끝난 9분 15초에야 2개가 됩니다.')}>
            <polyline points={pts(REPL, ry)} fill="none" stroke="var(--vc)" strokeWidth={2.6} />
            <polyline points={pts(REPL, ry)} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <text x={x(10.2)} y={ry(2) - 6} className={s.ts} style={{fill: 'var(--vc)', fontWeight: 700}}>
            실제
          </text>
          <text x={x(5)} y={ry(2) - 6} className={s.ts} style={{fill: 'var(--vb)', fontWeight: 700}}>
            추천값
          </text>

          {/* 번호 표시 */}
          {STEPS.map((st) => (
            <g key={st.n} {...tipProps(st.tip)}>
              <circle cx={x(st.m)} cy={st.yy} r={9} fill={SURF} stroke="var(--ifm-font-color-base)" strokeWidth={1.2} pointerEvents="all" />
              <text x={x(st.m)} y={st.yy + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 700}}>
                {st.n}
              </text>
            </g>
          ))}

          {/* 시간축 */}
          {[0, 1, 2, 4, 6, 8, 9.25, 12].map((m) => (
            <g key={m}>
              <line x1={x(m)} y1={R0} x2={x(m)} y2={R0 + 4} stroke={MUTED} strokeWidth={1} />
              <text x={x(m)} y={R0 + 17} textAnchor="middle" className={s.ts}>
                {m === 9.25 ? '9:15' : `${m}분`}
              </text>
            </g>
          ))}
          <line x1={x(1.25)} y1={UT} x2={x(1.25)} y2={R0} stroke={LINE} strokeWidth={1} strokeDasharray="2 3" />
          <line x1={x(9.25)} y1={UT} x2={x(9.25)} y2={R0} stroke={LINE} strokeWidth={1} strokeDasharray="2 3" />
          <text x={W / 2} y={H - 8} textAnchor="middle" className={s.ts}>
            HPA는 15초마다 계산 · minReplicas 2 · maxReplicas 8
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
