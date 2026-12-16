import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 매시 정각(0 * * * *)에 도는 증분 색인 CronJob. 평소 40분, 13시 회차만 100분(13:00~14:40)이 걸린 날.
// 네 줄: Allow / Forbid(시작 기한 없음) / Forbid + startingDeadlineSeconds 600 / Replace.
// 가로축은 12:00부터 16:00까지 240분. 값은 CronJob 컨트롤러 동작(공식 문서와 cronjob_controllerv2.go)으로 계산한 이상적인 시각이다.

const W = 460;
const H = 296;
const X0 = 132;
const X1 = 446;
const TMAX = 240;
const x = (t) => X0 + ((X1 - X0) * t) / TMAX;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const hhmm = (m) => {
  const h = 12 + Math.floor(m / 60);
  const mm = m % 60;
  return `${h}:${mm < 10 ? '0' : ''}${mm}`;
};

const OK = 'var(--va)';
const LONG = 'var(--vb)';
const BAD = 'var(--vbad)';
const LATE = 'var(--vc)';

const ROWS = [
  {
    name: 'Allow',
    sub: '기본값',
    tip: 'Allow(기본): 앞 Job이 돌고 있어도 시각이 되면 새 Job을 만듭니다. 같은 CronJob의 Job이 동시에 여러 개 돌 수 있습니다.',
    lanes: 2,
    runs: [
      {t0: 0, t1: 40, label: '12시', color: OK, tip: '12시 회차: 12:00~12:40, 평소처럼 40분.'},
      {t0: 60, t1: 160, label: '13시 (100분)', color: LONG, tip: '13시 회차: 문서가 몰려 13:00~14:40, 100분이 걸렸습니다.'},
      {t0: 120, t1: 160, label: '14시', color: BAD, lane: 1, tip: '14시 회차: Allow라 13시 Job이 도는 중에도 14:00에 새 Job을 만듭니다. 14:00~14:40 동안 두 재색인이 같은 색인에 동시에 씁니다.'},
      {t0: 180, t1: 220, label: '15시', color: OK, tip: '15시 회차: 15:00~15:40, 제시각에 돕니다.'},
    ],
    marks: [],
  },
  {
    name: 'Forbid',
    sub: '기한 없음',
    tip: 'Forbid: 앞 Job이 돌고 있으면 그 시각에는 새 Job을 만들지 않습니다(이벤트 JobAlreadyActive). startingDeadlineSeconds가 없으면 앞 Job이 끝난 뒤 밀린 회차를 늦게라도 만듭니다.',
    lanes: 2,
    runs: [
      {t0: 0, t1: 40, label: '12시', color: OK, tip: '12시 회차: 12:00~12:40.'},
      {t0: 60, t1: 160, label: '13시 (100분)', color: LONG, tip: '13시 회차: 13:00~14:40, 100분.'},
      {t0: 160, t1: 200, label: '14시분', color: LATE, tip: '14시 회차: 14:00에는 13시 Job이 돌고 있어 만들지 않았습니다. 시작 기한이 없으므로 13시 Job이 끝난 14:40에 밀린 14시 회차를 만들어 14:40~15:20에 돕니다.'},
      {t0: 200, t1: 240, label: '15시분', color: LATE, tip: '15시 회차: 15:00에는 늦게 시작한 14시분 Job이 돌고 있어 또 밀립니다. 15:20에 시작해 16:00에 끝납니다. 한 번 늦으면 뒤 회차가 줄줄이 늦습니다.'},
    ],
    marks: [
      {t: 120, tip: '14:00: 13시 Job이 아직 돌고 있어 새 Job을 만들지 않습니다.'},
      {t: 180, tip: '15:00: 14시분 Job이 아직 돌고 있어 새 Job을 만들지 않습니다.'},
    ],
  },
  {
    name: 'Forbid',
    sub: '+ 시작 기한 600초',
    tip: 'Forbid에 startingDeadlineSeconds: 600을 더한 경우입니다. 예정 시각에서 10분 넘게 늦은 회차는 시작하지 않고 건너뜁니다.',
    lanes: 2,
    runs: [
      {t0: 0, t1: 40, label: '12시', color: OK, tip: '12시 회차: 12:00~12:40.'},
      {t0: 60, t1: 160, label: '13시 (100분)', color: LONG, tip: '13시 회차: 13:00~14:40, 100분.'},
      {t0: 180, t1: 220, label: '15시', color: OK, tip: '15시 회차: 15:00~15:40, 제시각에 돕니다. 늦은 회차가 뒤로 번지지 않았습니다.'},
    ],
    marks: [
      {t: 120, skip: true, tip: '14시 회차: 14:00에는 13시 Job이 돌고 있어 만들지 않았고, 14:40에 13시 Job이 끝났을 때는 이미 40분(2400초) 늦어 기한 600초를 넘었습니다. 건너뛰고 MissSchedule 이벤트를 남깁니다.'},
    ],
  },
  {
    name: 'Replace',
    sub: '',
    tip: 'Replace: 앞 Job이 돌고 있으면 그 Job을 지우고 새 Job을 만듭니다. 지워진 Job의 작업은 끝나지 못합니다.',
    lanes: 1,
    runs: [
      {t0: 0, t1: 40, label: '12시', color: OK, tip: '12시 회차: 12:00~12:40.'},
      {t0: 60, t1: 120, label: '13시 ✕', color: BAD, cut: true, tip: '13시 회차: 14:00에 14시 Job이 만들어지면서 지워졌습니다. 60분 동안 하던 재색인은 끝나지 못한 채 사라집니다.'},
      {t0: 120, t1: 160, label: '14시', color: OK, tip: '14시 회차: 13시 Job을 지우고 14:00에 시작해 14:40에 끝납니다.'},
      {t0: 180, t1: 220, label: '15시', color: OK, tip: '15시 회차: 15:00~15:40.'},
    ],
    marks: [],
  },
];

const Y_TOP = 46;
const LANE = 24;
const GAP = 14;
const rowsLayout = (() => {
  let y = Y_TOP;
  return ROWS.map((r) => {
    const top = y;
    const h = r.lanes * LANE;
    y += h + GAP;
    return {...r, top, h};
  });
})();
const Y_AXIS = rowsLayout[rowsLayout.length - 1].top + rowsLayout[rowsLayout.length - 1].h + 8;

export default function JobsConcurrencyPolicy() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="13시 회차가 100분 걸린 날: concurrencyPolicy 세 가지"
      caption="매시 정각에 도는 CronJob입니다. 점선 세로줄이 예정 시각입니다. Allow는 14시 Job이 13시 Job과 겹쳐 돌고, Forbid는 14시·15시 회차가 늦게 돌며, 시작 기한 600초를 더하면 14시 회차를 건너뛰고 15시부터 제시각에 돕니다. Replace는 13시 Job을 중간에 지웁니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축은 12시부터 16시까지다. Allow 줄: 12시 회차 12:00~12:40, 13시 회차 13:00~14:40, 14시 회차가 14:00~14:40에 겹쳐 돈다, 15시 회차 15:00~15:40. Forbid 줄: 12시, 13시 회차는 같고 14시 회차는 14:40~15:20, 15시 회차는 15:20~16:00으로 늦게 돈다. Forbid와 시작 기한 600초 줄: 14시 회차를 건너뛰고 15시 회차는 15:00~15:40. Replace 줄: 13시 회차는 14:00에 지워지고 14시 회차 14:00~14:40, 15시 회차 15:00~15:40."
        >
          {/* 예정 시각 */}
          {[0, 60, 120, 180, 240].map((t) => (
            <g key={t}>
              <line x1={x(t)} y1={34} x2={x(t)} y2={Y_AXIS} stroke={MUTED} strokeWidth={0.8} strokeDasharray="2 3" />
              <text x={x(t)} y={28} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                예정
              </text>
            </g>
          ))}

          {rowsLayout.map((r, ri) => (
            <g key={ri}>
              <g {...tipProps(r.tip)}>
                <rect x={4} y={r.top} width={X0 - 10} height={r.h} fill="none" pointerEvents="all" />
                <text x={8} y={r.top + (r.sub ? 14 : 16)} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
                  {r.name}
                </text>
                <TipMark x={8} y={r.top + (r.sub ? 14 : 16)} text={r.name} size={12} bold anchor="start" dy={3} />
                {r.sub ? (
                  <text x={8} y={r.top + 28} className={s.ts} style={{fontSize: 10}}>
                    {r.sub}
                  </text>
                ) : null}
              </g>
              <rect x={X0} y={r.top} width={X1 - X0} height={r.h} fill={tint(MUTED, 5)} stroke={LINE} strokeWidth={0.6} />
              {r.runs.map((run) => {
                const lane = run.lane || 0;
                const y0 = r.top + lane * LANE + 4;
                const bw = x(run.t1) - x(run.t0);
                return (
                  <g key={run.t0 + run.label} {...tipProps(run.tip)}>
                    <rect
                      x={x(run.t0) + 1}
                      y={y0}
                      width={bw - 2}
                      height={LANE - 8}
                      rx={2}
                      fill={tint(run.color, 28)}
                      stroke={run.color}
                      strokeWidth={1}
                      strokeDasharray={run.cut ? '4 2' : undefined}
                      pointerEvents="all"
                    />
                    <text x={x(run.t0) + bw / 2} y={y0 + 12} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                      {run.label}
                    </text>
                  </g>
                );
              })}
              {r.marks.map((m) => {
                const cy = r.top + LANE + LANE / 2 - 2;
                return (
                  <g key={m.t} {...tipProps(m.tip)}>
                    <rect x={x(m.t) - 8} y={cy - 9} width={m.skip ? 78 : 40} height={18} fill="none" pointerEvents="all" />
                    {m.skip ? (
                      <g stroke={MUTED} strokeWidth={1.8} strokeLinecap="round">
                        <line x1={x(m.t) - 4} y1={cy - 4} x2={x(m.t) + 4} y2={cy + 4} />
                        <line x1={x(m.t) - 4} y1={cy + 4} x2={x(m.t) + 4} y2={cy - 4} />
                      </g>
                    ) : (
                      <circle cx={x(m.t)} cy={cy} r={3.5} fill="none" stroke={MUTED} strokeWidth={1.5} />
                    )}
                    <text x={x(m.t) + 8} y={cy + 4} className={s.ts} style={{fontSize: 10}}>
                      {m.skip ? '14시 건너뜀' : '보류'}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}

          {/* 시간축 */}
          <line x1={X0} y1={Y_AXIS} x2={X1} y2={Y_AXIS} stroke={MUTED} />
          {[0, 60, 120, 180, 240].map((t) => (
            <text key={t} x={x(t)} y={Y_AXIS + 15} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              {hhmm(t)}
            </text>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
