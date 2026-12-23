import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// restartPolicy Never, backoffLimit 6(기본)인 Job에서 파드가 매번 30초 만에 실패할 때의 시간표.
// Job 컨트롤러의 대기: 마지막 실패 시각부터 10초 × 2^(실패 횟수 − 1), 최대 10분.
// 파드 시작·끝(초): 0-30, 40-70, 90-120, 160-190, 270-300, 460-490, 810-840. 840초에 실패 7번 > 6이라 Failed.
// activeDeadlineSeconds 600을 더하면 600초에 DeadlineExceeded로 끝난다(일곱 번째 파드는 만들어지지 않음).
// 파드 생성·이미지 확인에 드는 몇 초는 뺀 이상적인 값이다.

const W = 460;
const H = 268;
const X0 = 118;
const X1 = 446;
const TMAX = 900;
const x = (t) => X0 + ((X1 - X0) * t) / TMAX;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const RUN = 30;
const PODS = (() => {
  const out = [];
  let t = 0;
  for (let i = 0; i < 7; i += 1) {
    const wait = i === 0 ? 0 : Math.min(10 * 2 ** (i - 1), 600);
    t += wait;
    out.push({n: i + 1, wait, t0: t, t1: t + RUN});
    t += RUN;
  }
  return out;
})();

const Y_TOP = 52;
const ROW = 26;
const Y_AXIS = Y_TOP + ROW * 7 + 6;

export default function JobsBackoffTimeline() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="실패할 때마다 두 배로 늘어나는 대기: backoffLimit 6"
      caption="한 줄이 파드 하나입니다. 빨간 막대가 30초 동안 돌다 실패한 구간, 그 앞의 점선이 Job 컨트롤러가 다음 파드를 만들기 전에 기다린 시간입니다. 대기는 10초에서 두 배씩 늘어 여섯 번째 실패 뒤에는 320초가 됩니다. 실패 7번째(840초)에 backoffLimit 6을 넘어 Job이 Failed가 됩니다. activeDeadlineSeconds를 600으로 두었다면 600초에 끝납니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축은 0초부터 900초다. 파드 1은 0에서 30초, 파드 2는 10초 대기 뒤 40에서 70초, 파드 3은 20초 대기 뒤 90에서 120초, 파드 4는 40초 대기 뒤 160에서 190초, 파드 5는 80초 대기 뒤 270에서 300초, 파드 6은 160초 대기 뒤 460에서 490초, 파드 7은 320초 대기 뒤 810에서 840초에 돌고 모두 실패한다. 600초에 activeDeadlineSeconds 600의 선이, 840초에 Job Failed 선이 있다."
        >
          {/* 기준선 */}
          <g {...tipProps('activeDeadlineSeconds: 600을 적었다면 Job이 시작한 지 600초에 끝납니다. 이때 Job은 여섯 번째 실패 뒤 320초를 기다리는 중이었고 실패는 6번이라 backoffLimit에는 도달하지 않았지만, 시간 한도가 먼저 적용되어 reason DeadlineExceeded로 Failed가 됩니다. 일곱 번째 파드는 만들어지지 않습니다.')}>
            <line x1={x(600)} y1={30} x2={x(600)} y2={Y_AXIS} stroke="var(--vb)" strokeWidth={1.3} strokeDasharray="4 3" />
            <rect x={x(600) - 66} y={10} width={100} height={22} fill="none" pointerEvents="all" />
            <text x={x(600) - 4} y={24} textAnchor="end" className={s.ts} style={{fontWeight: 600, fill: 'var(--vb)', fontSize: 10.5}}>
              deadline 600초면 여기서
            </text>
          </g>
          <g {...tipProps('840초: 일곱 번째 파드가 실패해 실패한 파드 수가 7이 되었습니다. 7 > backoffLimit 6이므로 Job 컨트롤러가 Job을 Failed(reason BackoffLimitExceeded)로 바꿉니다. 더 이상 파드를 만들지 않습니다.')}>
            <line x1={x(840)} y1={30} x2={x(840)} y2={Y_AXIS} stroke="var(--vbad)" strokeWidth={1.3} strokeDasharray="4 3" />
            <rect x={x(840) - 40} y={10} width={60} height={22} fill="none" pointerEvents="all" />
            <text x={x(840) + 4} y={24} textAnchor="middle" className={s.ts} style={{fontWeight: 600, fill: 'var(--vbad)', fontSize: 10.5}}>
              Failed
            </text>
          </g>

          {PODS.map((p, i) => {
            const y = Y_TOP + ROW * i + ROW / 2;
            const label = p.n === 1 ? '첫 실행' : `대기 ${p.wait}초`;
            const runTip = `파드 ${p.n}: ${p.t0}~${p.t1}초에 돌다가 벡터 DB 연결 오류로 실패. 실패한 파드 수 ${p.n}.${
              p.n === 7 ? ' backoffLimit 6을 넘었으므로 Job이 Failed가 됩니다.' : ` 아직 backoffLimit 6 이하라 ${Math.min(10 * 2 ** (p.n - 1), 600)}초 뒤 새 파드를 만듭니다.`
            }`;
            const waitTip = `파드 ${p.n - 1}이 ${p.t0 - p.wait}초에 실패한 뒤 ${p.wait}초를 기다렸습니다. 대기는 10초 × 2^(실패 횟수 − 1)이라 실패 ${p.n - 1}번 뒤에는 ${p.wait}초입니다.`;
            return (
              <g key={p.n}>
                <g {...tipProps(p.n === 1 ? '파드 1: Job을 만들자마자 뜬 첫 파드입니다. 대기 없이 시작합니다.' : waitTip)}>
                  <rect x={4} y={y - ROW / 2 + 1} width={X0 - 10} height={ROW - 2} fill="none" pointerEvents="all" />
                  <text x={8} y={y + 4} className={s.t} style={{fontSize: 11.5, fontWeight: 600}}>
                    {`파드 ${p.n}`}
                  </text>
                  <text x={52} y={y + 4} className={s.ts} style={{fontSize: 10.5}}>
                    {label}
                  </text>
                  {p.n > 1 ? <TipMark x={52} y={y + 4} text={label} size={10.5} anchor="start" dy={3} /> : null}
                </g>
                <line x1={X0} y1={y} x2={X1} y2={y} stroke={LINE} strokeWidth={0.6} />
                {p.wait > 0 ? (
                  <g {...tipProps(waitTip)}>
                    <line x1={x(p.t0 - p.wait)} y1={y} x2={x(p.t0)} y2={y} stroke={MUTED} strokeWidth={2} strokeDasharray="2 2" />
                    <line x1={x(p.t0 - p.wait)} y1={y} x2={x(p.t0)} y2={y} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
                  </g>
                ) : null}
                <g {...tipProps(runTip)}>
                  <rect x={x(p.t0)} y={y - 7} width={Math.max(x(p.t1) - x(p.t0), 3)} height={14} fill={tint('var(--vbad)', 30)} stroke="var(--vbad)" strokeWidth={1} pointerEvents="all" />
                  <text
                    x={x(p.t1) + 44 < W ? x(p.t1) + 4 : x(p.t0) - 4}
                    y={x(p.t1) + 44 < W ? y + 4 : y - 6}
                    textAnchor={x(p.t1) + 44 < W ? 'start' : 'end'}
                    className={s.ts}
                    style={{fontSize: 10}}
                  >
                    {`${p.t0}~${p.t1}`}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 시간축 */}
          <line x1={X0} y1={Y_AXIS} x2={X1} y2={Y_AXIS} stroke={MUTED} />
          {[0, 150, 300, 450, 600, 750, 900].map((t) => (
            <g key={t}>
              <line x1={x(t)} y1={Y_AXIS} x2={x(t)} y2={Y_AXIS + 4} stroke={MUTED} />
              <text x={x(t)} y={Y_AXIS + 17} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {t}
              </text>
            </g>
          ))}
          <text x={X0 - 8} y={Y_AXIS + 17} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
            초
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
