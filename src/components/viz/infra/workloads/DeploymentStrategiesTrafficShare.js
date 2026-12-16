import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 네 가지 배포 방식에서 시간에 따라 요청 몇 %가 새 버전으로 가는지를 네 줄로 나란히 놓은 정적 그림.
// 시간 눈금은 설명을 위한 예시다(0~12, 단위 없음). 배포 시작은 모두 t=2.
// 색: 새 버전 몫 초록(--vok), 끊김 빨강(--vbad), 지켜보는 구간 주황(--vb), 대기 중인 파드 회색 점선.
// 좌표: viewBox 460 x 298. 줄마다 높이 66, 차트 x 112~448.

const W = 460;
const H = 298;
const X0 = 112;
const X1 = 448;
const TMAX = 12;
const x = (t) => X0 + ((X1 - X0) * t) / TMAX;
const ROW_Y0 = 22;
const ROW_H = 66;
const CH = 40; // 차트 높이(0%~100%)

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const OK = 'var(--vok)';

// steps: [[t시작, 몫%], ...] 마지막 원소의 몫이 TMAX까지 이어진다.
const ROWS = [
  {
    name: 'Recreate',
    sub: '모두 내리고 띄움',
    tip: 'Recreate: 옛 파드를 모두 내린 뒤 새 파드를 띄웁니다. 버전이 섞이지 않지만 그 사이에는 요청을 받을 파드가 없습니다.',
    steps: [[0, 0], [4, 100]],
    gap: [2, 4],
    marks: [{t: 3, text: '끊김', color: 'var(--vbad)', tip: '옛 파드가 모두 내려가고 새 파드가 Ready가 되기 전까지 Ready 파드가 0개입니다. 이 사이에 들어온 요청은 실패합니다.'}],
  },
  {
    name: 'RollingUpdate',
    sub: '한도 안에서 조금씩',
    tip: 'RollingUpdate: Deployment의 기본값입니다. 새 파드가 Ready가 되는 대로 다음 걸음으로 넘어가 끝까지 갑니다. 중간에 비율을 정해 멈춰 지켜보는 단계가 없습니다.',
    steps: [[0, 0], [2, 25], [2.5, 50], [3, 75], [3.5, 100]],
    marks: [{t: 5.6, text: '문제를 알았을 땐 이미 100%', color: 'var(--vbad)', tip: '새 로직의 오류가 한 시간쯤 쌓여야 드러난다면, 그때는 모든 요청이 새 버전으로 가고 있습니다. undo도 롤링 업데이트를 한 번 더 하는 것이라 같은 시간이 걸립니다.'}],
  },
  {
    name: '블루그린',
    sub: 'selector 전환',
    tip: '블루그린: green을 blue와 같은 크기로 옆에 띄워 확인한 뒤 Service selector만 바꿉니다. 0%에서 100%로 한 번에 넘어가고, blue를 남겨 두면 몇 초 만에 되돌릴 수 있습니다.',
    steps: [[0, 0], [6, 100]],
    idle: [2, 6],
    marks: [
      {t: 4, text: 'green 확인 중 (0%)', color: MUTED, tip: 'green 파드는 떠 있지만 Service selector가 version: blue라 운영 요청을 받지 않습니다. 확인용 Service와 port-forward로 시험 요청을 보냅니다.'},
      {t: 9, text: 'blue는 남겨 둠', color: MUTED, tip: '전환 뒤에도 blue Deployment를 지우지 않습니다. 문제가 생기면 selector를 blue로 되돌리면 되고, 파드가 이미 떠 있어 몇 초면 끝납니다. 이 동안 파드가 두 배 떠 있습니다.'},
    ],
  },
  {
    name: '카나리',
    sub: 'replicas 비율',
    tip: '카나리: 새 버전을 적은 수로 띄워 일부 요청만 받게 하고, 지표가 괜찮으면 비율을 늘립니다. stable 4 : canary 1이면 약 20%입니다.',
    steps: [[0, 0], [2, 20], [8, 50], [10, 100]],
    watch: [2, 8],
    marks: [{t: 5, text: '20%에서 지켜봄', color: 'var(--vb)', tip: '이 구간에서 canary와 stable의 오류율, 지연, 재시작 수를 비교합니다. 문제가 보이면 canary replicas를 0으로 줄여 몇 초 만에 되돌립니다.'}],
  },
];

function stepPath(steps, y0) {
  const yv = (p) => y0 + CH - (CH * p) / 100;
  let d = `M ${x(0)} ${yv(0)}`;
  steps.forEach(([t, p], i) => {
    const prev = i === 0 ? 0 : steps[i - 1][1];
    d += ` L ${x(t)} ${yv(prev)} L ${x(t)} ${yv(p)}`;
  });
  d += ` L ${x(TMAX)} ${yv(steps[steps.length - 1][1])}`;
  return d;
}

export default function DeploymentStrategiesTrafficShare() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="네 가지 방식에서 새 버전으로 가는 요청의 몫"
      caption="줄마다 세로축은 새 버전으로 가는 요청의 몫(아래 0%, 위 100%), 가로축은 시간입니다. 위 두 줄이 Deployment의 기본 전략이고, 아래 두 줄이 Deployment 둘과 Service를 조합한 방식입니다. 시간 눈금은 설명을 위한 예시입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="네 줄짜리 계단 그래프. Recreate는 0%에서 끊긴 구간을 지나 100%가 된다. RollingUpdate는 25%씩 빠르게 올라 100%가 된다. 블루그린은 green을 확인하는 동안 0%였다가 한 번에 100%가 된다. 카나리는 20%에서 오래 머물며 지켜본 뒤 50%, 100%로 올라간다."
        >
          {ROWS.map((r, i) => {
            const y0 = ROW_Y0 + i * ROW_H;
            const base = y0 + CH;
            return (
              <g key={r.name}>
                <g {...tipProps(r.tip)}>
                  <rect x={4} y={y0} width={100} height={CH} fill="none" pointerEvents="all" />
                  <text x={8} y={y0 + 16} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                    {r.name}
                  </text>
                  <TipMark x={8} y={y0 + 16} text={r.name} size={12.5} bold anchor="start" dy={3} />
                  <text x={8} y={y0 + 32} className={s.ts}>
                    {r.sub}
                  </text>
                </g>

                {/* 축 */}
                <line x1={X0} y1={base} x2={X1} y2={base} stroke={LINE} strokeWidth={1} />
                <line x1={X0} y1={y0} x2={X1} y2={y0} stroke={LINE} strokeWidth={1} strokeDasharray="2 3" />
                <text x={X0 - 4} y={y0 + 4} textAnchor="end" className={s.ts} style={{fontSize: 9.5}}>
                  100%
                </text>
                <text x={X0 - 4} y={base + 3} textAnchor="end" className={s.ts} style={{fontSize: 9.5}}>
                  0%
                </text>

                {r.gap ? (
                  <rect x={x(r.gap[0])} y={y0} width={x(r.gap[1]) - x(r.gap[0])} height={CH} fill={tint('var(--vbad)', 22)} stroke="var(--vbad)" strokeWidth={1} strokeDasharray="3 2" />
                ) : null}
                {r.idle ? (
                  <rect x={x(r.idle[0])} y={y0 + 4} width={x(r.idle[1]) - x(r.idle[0])} height={CH - 8} rx={4} fill="none" stroke={MUTED} strokeWidth={1} strokeDasharray="4 3" />
                ) : null}
                {r.watch ? (
                  <rect x={x(r.watch[0])} y={y0} width={x(r.watch[1]) - x(r.watch[0])} height={CH} fill={tint('var(--vb)', 18)} />
                ) : null}

                <path d={`${stepPath(r.steps, y0)} L ${x(TMAX)} ${base} L ${x(0)} ${base} Z`} fill={tint(OK, 22)} stroke="none" />
                <path d={stepPath(r.steps, y0)} fill="none" stroke={OK} strokeWidth={2} />

                {r.marks.map((m) => (
                  <g key={m.text} {...tipProps(m.tip)}>
                    <rect x={x(m.t) - 62} y={y0 + CH + 2} width={124} height={16} fill="none" pointerEvents="all" />
                    <text x={x(m.t)} y={y0 + CH + 14} textAnchor="middle" className={s.ts} style={{fill: m.color, fontWeight: 600}}>
                      {m.text}
                    </text>
                    <TipMark x={x(m.t)} y={y0 + CH + 14} text={m.text} size={11} dy={3} />
                  </g>
                ))}
              </g>
            );
          })}

          {/* 시작 표시와 시간축 */}
          <g {...tipProps('t=2: 네 방식 모두 이 시점에 새 이미지 배포를 시작합니다. 시간 눈금은 비교를 위한 예시라 단위가 없습니다.')}>
            <line x1={x(2)} y1={ROW_Y0 - 6} x2={x(2)} y2={ROW_Y0 + ROW_H * 4 - 8} stroke={MUTED} strokeWidth={1} strokeDasharray="2 3" pointerEvents="none" />
            <rect x={x(2) - 30} y={4} width={60} height={14} fill="none" pointerEvents="all" />
            <text x={x(2)} y={14} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
              배포 시작
            </text>
            <TipMark x={x(2)} y={14} text="배포 시작" size={11} dy={3} />
          </g>
          <text x={(X0 + X1) / 2} y={H - 4} textAnchor="middle" className={s.ts}>
            시간 →
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
