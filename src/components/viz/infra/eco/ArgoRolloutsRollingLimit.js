import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 새 버전이 요청의 약 4%를 500으로 실패시키는데 /health 는 정상으로 답하는 상황.
// 빨간 선: Deployment 롤링 업데이트(replicas 10). readiness 가 계속 통과하니 4분 만에 100%까지 가고 전체 오류율이 4%가 된다.
// 파란 선: Argo Rollouts canary(10%에서 5분 멈춤 → 분석). 전체 오류율 0.4%에서 머물다 분석 실패로 7분께 되돌린다.
// 오류율은 "사용자가 받은 전체 요청 중 5xx 비율" = 새 버전 비율 × 4%.
// 좌표: viewBox 460 x 300. 그래프 영역 x 52~440, y 36~214.

const W = 460;
const H = 300;
const X0 = 52;
const X1 = 440;
const Y0 = 214; // 0%
const Y1 = 36; // 5%
const T_MAX = 10;
const E_MAX = 5;
const SURF = 'var(--ifm-background-surface-color)';
const BASE = 'var(--ifm-font-color-base)';
const GRID = 'var(--vgrid)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const px = (t) => X0 + (t / T_MAX) * (X1 - X0);
const py = (e) => Y0 - (e / E_MAX) * (Y0 - Y1);

// [분, 새 버전 비율 %, 전체 오류율 %]
const DEPLOY = [
  [0, 0, 0],
  [1, 30, 1.2],
  [2, 60, 2.4],
  [3, 90, 3.6],
  [4, 100, 4.0],
  [10, 100, 4.0],
];
const ROLLOUT = [
  [0, 10, 0.4],
  [7, 10, 0.4],
  [7.4, 0, 0],
  [10, 0, 0],
];

const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${px(p[0]).toFixed(1)},${py(p[2]).toFixed(1)}`).join(' ');

export default function ArgoRolloutsRollingLimit() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="readiness만 보는 롤링 업데이트와 지표를 보는 canary"
      caption="새 ingest-api 이미지가 /health에는 정상으로 답하면서 실제 요청의 약 4%를 500으로 실패시키는 경우입니다. 빨간 선(Deployment)은 readiness가 계속 통과하니 4분 만에 모든 파드를 바꾸고 전체 오류율이 4%가 됩니다. 파란 선(Argo Rollouts canary)은 새 버전을 10%에만 두고 오류율을 재다가 기준(성공률 99%)에 못 미치자 7분께 되돌립니다. 그동안 사용자가 받은 오류율은 0.4%입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축은 배포 시작 후 분, 세로축은 전체 요청 중 5xx 비율이다. Deployment 롤링 업데이트는 4분 만에 4%까지 오르고 그대로 머문다. Argo Rollouts canary는 0.4%에 머물다 7분께 0%로 돌아간다. 허용 한계 1% 점선이 있다."
        >
          {[0, 1, 2, 3, 4, 5].map((e) => (
            <g key={`gy-${e}`}>
              <line x1={X0} y1={py(e)} x2={X1} y2={py(e)} stroke={GRID} strokeWidth={1} />
              <text x={X0 - 6} y={py(e) + 4} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
                {e}%
              </text>
            </g>
          ))}
          {[0, 2, 4, 6, 8, 10].map((t) => (
            <text key={`gx-${t}`} x={px(t)} y={Y0 + 16} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              {t}분
            </text>
          ))}
          <text x={(X0 + X1) / 2} y={Y0 + 32} textAnchor="middle" className={s.ts}>
            배포 시작 후 시간
          </text>
          <text x={14} y={(Y0 + Y1) / 2} textAnchor="middle" className={s.ts} transform={`rotate(-90 14 ${(Y0 + Y1) / 2})`}>
            전체 요청 중 5xx 비율
          </text>

          {/* 허용 한계 */}
          <g {...tipProps('허용 한계 1%: 팀이 정한 기준입니다. 전체 요청 중 5xx가 1%를 넘으면 배포를 멈춰야 한다고 합시다. Deployment에는 이 기준을 적을 곳이 없습니다.')}>
            <line x1={X0} y1={py(1)} x2={X1} y2={py(1)} stroke={BASE} strokeWidth={1.3} strokeDasharray="5 4" />
            <line x1={X0} y1={py(1)} x2={X1} y2={py(1)} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={X1 - 4} y={py(1) - 5} textAnchor="end" className={s.ts} style={{fontWeight: 700, fontSize: 10.5}}>
              허용 한계 1%
            </text>
          </g>

          {/* Deployment */}
          <g {...tipProps('Deployment 롤링 업데이트: readiness probe는 /health만 묻고, 새 버전도 /health에는 200을 돌려주므로 모든 새 파드가 Ready가 됩니다. 그래서 1분마다 새 파드 비율이 30%, 60%, 90%, 100%로 늘고 전체 오류율도 비율 × 4%로 따라 오릅니다.')}>
            <path d={path(DEPLOY)} fill="none" stroke="var(--vbad)" strokeWidth={2.4} />
            <path d={path(DEPLOY)} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          </g>
          {DEPLOY.slice(1, 5).map((p) => (
            <g key={`d-${p[0]}`} {...tipProps(`${p[0]}분: 새 버전 파드 ${p[1]}%, 전체 오류율 ${p[1]}% × 4% = ${p[2].toFixed(1)}%. readiness는 통과했으므로 Deployment는 다음 걸음으로 넘어갑니다.`)}>
              <circle cx={px(p[0])} cy={py(p[2])} r={4} fill="var(--vbad)" pointerEvents="all" />
              <text x={px(p[0]) - 4} y={py(p[2]) - 8} textAnchor="end" className={s.ts} style={{fontSize: 10, fill: 'var(--vbad)', fontWeight: 600}}>
                {p[1]}%
              </text>
            </g>
          ))}
          <g {...tipProps('Deployment: 새 파드 100%. 이제 모든 요청의 4%가 실패하고, 누군가 오류 알림을 보고 kubectl rollout undo를 할 때까지 이 상태가 이어집니다.')}>
            <rect x={px(5.2)} y={py(4) - 26} width={150} height={18} fill="none" pointerEvents="all" />
            <text x={px(5.2)} y={py(4) - 13} className={s.ts} style={{fontWeight: 700, fill: 'var(--vbad)'}}>
              Deployment: 끝까지 진행
            </text>
            <TipMark x={px(5.2)} y={py(4) - 13} text="Deployment: 끝까지 진행" size={11.5} bold anchor="start" dy={3} />
          </g>

          {/* Rollout */}
          <g {...tipProps('Argo Rollouts canary: 새 버전 파드를 10%(10개 중 1개)만 두고 5분 기다린 뒤 성공률을 1분 간격으로 잽니다. 0.97, 0.96으로 기준 0.99에 못 미쳐 실패가 두 번 쌓이자(failureLimit 1 초과) 자동으로 되돌립니다.')}>
            <path d={path(ROLLOUT)} fill="none" stroke="var(--va)" strokeWidth={2.4} />
            <path d={path(ROLLOUT)} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
          </g>
          <g {...tipProps('7분: 분석이 실패해 Rollout이 abort됩니다. canary 파드를 내리고 stable 파드 10개로 돌아가 오류율이 0이 됩니다.')}>
            <circle cx={px(7)} cy={py(0.4)} r={4.5} fill="var(--va)" pointerEvents="all" />
            <rect x={px(7) - 120} y={py(0.4) - 40} width={160} height={30} rx={6} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.1} pointerEvents="all" />
            <text x={px(7) - 40} y={py(0.4) - 27} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--va)'}}>
              canary 10%에서 분석 실패
            </text>
            <TipMark x={px(7) - 40} y={py(0.4) - 27} text="canary 10%에서 분석 실패" size={11.5} bold dy={3} />
            <text x={px(7) - 40} y={py(0.4) - 14} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
              → abort, stable로 되돌림
            </text>
          </g>

          {/* 범례 */}
          <g transform={`translate(${X0}, ${H - 26})`}>
            <line x1={0} y1={0} x2={22} y2={0} stroke="var(--vbad)" strokeWidth={2.4} />
            <text x={28} y={4} className={s.ts}>Deployment 롤링 업데이트</text>
            <line x1={190} y1={0} x2={212} y2={0} stroke="var(--va)" strokeWidth={2.4} />
            <text x={218} y={4} className={s.ts}>Rollout canary + 분석</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
