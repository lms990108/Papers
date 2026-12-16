import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 끝나는 재색인 스크립트(평소 40분, 종료 코드 0)를 Deployment로 띄웠을 때와 Job으로 띄웠을 때를 비교하는 정적 그림.
// 가로축은 02:00부터 05:00까지 180분. Deployment는 restartPolicy Always라 끝날 때마다 다시 띄운다.
// 40분을 돌고 끝났으므로(10분 넘게 정상 실행) kubelet의 back-off가 초기화되어 재시작은 약 10초 뒤다. 그림에서는 1분 틈으로 보이게 그린다.

const W = 460;
const H = 212;
const X0 = 108;
const X1 = 446;
const TMAX = 180;
const x = (t) => X0 + ((X1 - X0) * Math.min(t, TMAX)) / TMAX;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const Y_DEP = 70;
const Y_JOB = 148;
const Y_AXIS = 186;

const DEP_RUNS = [
  {t0: 0, t1: 40},
  {t0: 41, t1: 81},
  {t0: 82, t1: 122},
  {t0: 123, t1: 163},
  {t0: 164, t1: 204},
];

const clock = (m) => {
  const h = 2 + Math.floor(m / 60);
  const mm = m % 60;
  return `0${h}:${mm < 10 ? '0' : ''}${mm}`;
};

function RowLabel({y, text, sub, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={4} y={y - 18} width={X0 - 10} height={36} fill="none" pointerEvents="all" />
      <text x={8} y={y - 2} className={s.t} style={{fontWeight: 600, fontSize: 12.5}}>
        {text}
      </text>
      <TipMark x={8} y={y - 2} text={text} size={12.5} bold anchor="start" dy={3} />
      <text x={8} y={y + 13} className={s.ts} style={{fontSize: 10.5}}>
        {sub}
      </text>
    </g>
  );
}

export default function JobsDeploymentLoop() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="끝나는 재색인 스크립트를 띄운 두 가지 방법"
      caption="위는 Deployment로 띄운 경우입니다. 02:40에 재색인이 종료 코드 0으로 끝나도 restartPolicy Always라 kubelet이 곧바로 다시 띄우고, 40분마다 같은 재색인이 반복됩니다. 아래 Job은 첫 성공에서 Complete가 되고 파드는 Completed로 남아 로그를 볼 수 있습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축은 02:00부터 05:00까지다. Deployment 줄에서는 재색인이 02:00부터 02:40까지 돌고 끝난 뒤 02:41, 03:22, 04:03, 04:44에 다시 시작되어 재시작 횟수가 1, 2, 3, 4로 오른다. Job 줄에서는 02:00부터 02:40까지 한 번 돌고 Complete가 된 뒤 파드가 Completed 상태로 남는다."
        >
          <text x={X0} y={20} className={s.ts} style={{fontSize: 11}}>
            재색인 python -m reindex: 평소 40분, 끝나면 종료 코드 0
          </text>

          {/* Deployment 줄 */}
          <RowLabel
            y={Y_DEP}
            text="Deployment"
            sub="restartPolicy Always"
            tipProps={tipProps}
            tip="Deployment의 파드 template은 restartPolicy가 Always만 됩니다. 컨테이너가 어떤 종료 코드로 끝나든 kubelet이 다시 띄웁니다. Deployment에는 '작업이 끝났다'는 상태가 없습니다."
          />
          <line x1={X0} y1={Y_DEP} x2={X1} y2={Y_DEP} stroke={LINE} />
          {DEP_RUNS.map((r, i) => {
            const first = i === 0;
            const color = first ? 'var(--va)' : 'var(--vb)';
            const tip = first
              ? '02:00~02:40: 첫 재색인입니다. 여기까지는 의도한 대로입니다. 02:40에 종료 코드 0으로 끝납니다.'
              : `${clock(r.t0)}부터: ${i}번째 재시작입니다. 이미 끝난 재색인을 처음부터 다시 돌려 벡터 DB에 같은 문서를 또 넣습니다. RESTARTS 칸이 ${i}이 됩니다.`;
            return (
              <g key={r.t0} {...tipProps(tip)}>
                <rect
                  x={x(r.t0)}
                  y={Y_DEP - 11}
                  width={x(r.t1) - x(r.t0)}
                  height={22}
                  fill={tint(color, first ? 30 : 26)}
                  stroke={color}
                  strokeWidth={1}
                  pointerEvents="all"
                />
                <text x={(x(r.t0) + x(r.t1)) / 2} y={Y_DEP + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                  {first ? '재색인' : r.t1 > TMAX ? '…' : '또 재색인'}
                </text>
                {!first ? (
                  <text x={x(r.t0)} y={Y_DEP - 16} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: 'var(--vbad)', fontWeight: 600}}>
                    {`↻${i}`}
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* Job 줄 */}
          <RowLabel
            y={Y_JOB}
            text="Job"
            sub="restartPolicy Never"
            tipProps={tipProps}
            tip="Job은 파드가 종료 코드 0으로 끝나면 성공 1회로 셉니다. completions(기본 1)를 채우면 Job을 Complete로 바꾸고 파드를 더 만들지 않습니다."
          />
          <line x1={X0} y1={Y_JOB} x2={X1} y2={Y_JOB} stroke={LINE} />
          <g {...tipProps('02:00~02:40: 재색인이 한 번 돌고 종료 코드 0으로 끝납니다. Job의 COMPLETIONS가 1/1이 됩니다.')}>
            <rect x={x(0)} y={Y_JOB - 11} width={x(40) - x(0)} height={22} fill={tint('var(--va)', 30)} stroke="var(--va)" pointerEvents="all" />
            <text x={(x(0) + x(40)) / 2} y={Y_JOB + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              재색인
            </text>
          </g>
          <g {...tipProps('02:40 이후: Job은 Complete, 파드는 Completed 상태로 남습니다. 컨테이너는 돌지 않고 kubectl logs로 로그만 볼 수 있습니다. ttlSecondsAfterFinished를 적었다면 그 시간 뒤에 함께 지워집니다.')}>
            <rect
              x={x(40) + 2}
              y={Y_JOB - 8}
              width={x(TMAX) - x(40) - 2}
              height={16}
              fill={tint('var(--vok)', 10)}
              stroke="var(--vok)"
              strokeDasharray="3 3"
              pointerEvents="all"
            />
            <text x={(x(40) + x(TMAX)) / 2} y={Y_JOB + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fill: 'var(--vok)', fontWeight: 600}}>
              Complete · 파드는 Completed로 남음
            </text>
          </g>

          {/* 시간축 */}
          <line x1={X0} y1={Y_AXIS} x2={X1} y2={Y_AXIS} stroke={MUTED} />
          {[0, 30, 60, 90, 120, 150, 180].map((t) => (
            <g key={t}>
              <line x1={x(t)} y1={Y_AXIS} x2={x(t)} y2={Y_AXIS + 4} stroke={MUTED} />
              <text x={x(t)} y={Y_AXIS + 17} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {clock(t)}
              </text>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
