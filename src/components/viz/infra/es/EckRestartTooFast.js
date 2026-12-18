import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문제 상황 그림. 데이터 노드 3대(replica 1)를 하나씩 재시작할 때, 다음 노드로 넘어가는 기준이 다르면 클러스터 상태가 어떻게 되는지.
// 위: StatefulSet 기본 RollingUpdate. 파드가 Ready면 곧바로 다음 파드를 내린다 → replica 복구가 끝나기 전에 두 번째 노드가 내려가 red.
// 아래: ECK. 파드가 다시 뜬 뒤 클러스터가 green이 될 때까지 기다렸다가 다음 파드를 내린다.
// 가로축은 시간(설명용 단위). 막대 색: 정상 파랑, 재시작 중 주황, replica 복구 중 보라.

const W = 460;
const H = 352;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const LX = 70; // 막대 시작
const RX = 440;
const T = 10; // 시간 단위 수
const tx = (t) => LX + ((RX - LX) * t) / T;

const RUN = 'var(--va)';
const RESTART = 'var(--vb)';
const RECOVER = 'var(--vc)';
const HEALTH = {g: 'var(--vok)', y: '#d4a017', r: 'var(--vbad)'};
const HEALTH_NAME = {g: 'green', y: 'yellow', r: 'red'};

// 각 노드 막대: [시작, 끝, 상태]
const TOP = {
  pods: [
    [[0, 1, 'run'], [1, 2, 'restart'], [2, 5, 'recover'], [5, 10, 'run']],
    [[0, 2, 'run'], [2, 3, 'restart'], [3, 6, 'recover'], [6, 10, 'run']],
    [[0, 3, 'run'], [3, 4, 'restart'], [4, 7, 'recover'], [7, 10, 'run']],
  ],
  health: [[0, 1, 'g'], [1, 2, 'y'], [2, 3, 'r'], [3, 4, 'r'], [4, 7, 'y'], [7, 10, 'g']],
};
const BOTTOM = {
  pods: [
    [[0, 1, 'run'], [1, 2, 'restart'], [2, 4, 'recover'], [4, 10, 'run']],
    [[0, 4, 'run'], [4, 5, 'restart'], [5, 7, 'recover'], [7, 10, 'run']],
    [[0, 7, 'run'], [7, 8, 'restart'], [8, 10, 'recover']],
  ],
  health: [[0, 1, 'g'], [1, 4, 'y'], [4, 4.15, 'g'], [4.15, 7, 'y'], [7, 7.15, 'g'], [7.15, 10, 'y']],
};

const STATE_COLOR = {run: RUN, restart: RESTART, recover: RECOVER};
const STATE_TIP = {
  run: '정상: 이 노드의 shard가 모두 맞춰져 있습니다.',
  restart: '재시작 중: 파드가 내려갔다 다시 뜨는 중이라 이 노드의 shard를 쓸 수 없습니다.',
  recover: '복구 중: 파드는 Ready지만 내려가 있던 동안 바뀐 내용을 replica에 다시 맞추는 중입니다. 쿠버네티스는 이 상태를 정상으로 봅니다.',
};

function Panel({y0, title, data, note, tipProps, bad}) {
  const rowH = 18;
  const gap = 8;
  return (
    <g>
      <text x={8} y={y0} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {title}
      </text>
      {data.pods.map((segs, i) => {
        const y = y0 + 12 + i * (rowH + gap);
        return (
          <g key={i}>
            <text x={8} y={y + 13} className={s.ts} style={{fontSize: 10.5}}>
              {`data-${i}`}
            </text>
            {segs.map(([a, b, st], j) => (
              <g key={j} {...tipProps(`data-${i} ${STATE_TIP[st]}`)}>
                <rect
                  x={tx(a)}
                  y={y}
                  width={tx(b) - tx(a)}
                  height={rowH}
                  fill={tint(STATE_COLOR[st], st === 'run' ? 18 : 40)}
                  stroke={STATE_COLOR[st]}
                  strokeWidth={1}
                  pointerEvents="all"
                />
              </g>
            ))}
          </g>
        );
      })}
      {(() => {
        const y = y0 + 12 + 3 * (rowH + gap) + 2;
        return (
          <g>
            <text x={8} y={y + 12} className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
              클러스터
            </text>
            {data.health.map(([a, b, h], j) => (
              <g
                key={j}
                {...tipProps(
                  h === 'r'
                    ? 'red: 어떤 shard는 primary와 replica가 모두 쓸 수 없는 상태입니다. 그 shard에 든 청크는 검색되지 않고 색인도 실패합니다.'
                    : h === 'y'
                    ? 'yellow: primary는 모두 있지만 replica 일부가 아직 맞춰지지 않았습니다. 이때 노드를 하나 더 내리면 red가 될 수 있습니다.'
                    : 'green: 모든 shard의 primary와 replica가 제자리에 있습니다. 다음 노드를 내려도 안전합니다.'
                )}
              >
                <rect x={tx(a)} y={y} width={Math.max(tx(b) - tx(a), 2)} height={16} fill={HEALTH[h]} fillOpacity={h === 'g' ? 0.75 : 0.55} pointerEvents="all" />
              </g>
            ))}
            {bad ? (
              <g>
                <text x={(tx(2) + tx(4)) / 2} y={y + 12} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: 700, fill: SURF}}>
                  red
                </text>
              </g>
            ) : null}
            <text x={RX} y={y + 32} textAnchor="end" className={s.ts} style={{fontSize: 10.5, fill: bad ? HEALTH.r : HEALTH.g, fontWeight: 600}}>
              {note}
            </text>
          </g>
        );
      })()}
    </g>
  );
}

export default function EckRestartTooFast() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="데이터 노드 3대를 하나씩 재시작할 때 다음으로 넘어가는 기준"
      caption="위: StatefulSet 기본 롤링 업데이트는 파드가 Ready면 바로 다음 파드를 내립니다. data-0의 replica가 아직 복구 중일 때 data-1이 내려가 클러스터가 red가 됩니다. 아래: ECK는 클러스터가 다시 green이 될 때까지 기다린 뒤 다음 파드를 내립니다. 파랑은 정상, 주황은 재시작 중, 보라는 replica 복구 중입니다. 시간 단위는 설명용입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 StatefulSet 기본 방식: data-0이 재시작 후 복구 중일 때 data-1, data-2가 연달아 재시작되어 클러스터 상태가 yellow에서 red로 바뀐다. 아래쪽 ECK 방식: data-0 재시작 후 클러스터가 green이 되고 나서 data-1을, 다시 green이 되고 나서 data-2를 재시작해 red가 되지 않는다."
        >
          <Panel y0={18} title="StatefulSet 기본: Ready면 다음 파드" data={TOP} note="Ready만 보고 넘어가 red" tipProps={tipProps} bad />
          <line x1={8} y1={168} x2={W - 8} y2={168} stroke={MUTED} strokeOpacity={0.4} strokeDasharray="4 4" />
          <Panel y0={190} title="ECK: green이 된 뒤 다음 파드" data={BOTTOM} note="yellow를 거치지만 red는 없음" tipProps={tipProps} />
          {[
            ['정상', RUN, 18],
            ['재시작 중', RESTART, 40],
            ['replica 복구 중', RECOVER, 40],
          ].map(([name, c, p], i) => (
            <g key={name}>
              <rect x={8 + i * 92} y={H - 24} width={12} height={10} fill={tint(c, p)} stroke={c} strokeWidth={1} />
              <text x={24 + i * 92} y={H - 15} className={s.ts} style={{fontSize: 10}}>
                {name}
              </text>
            </g>
          ))}
          <g {...tipProps('가로축은 시간입니다. 칸 하나는 설명용 단위로, 실제 복구 시간은 shard 크기와 그동안 바뀐 양에 따라 다릅니다.')}>
            <rect x={RX - 60} y={H - 26} width={60} height={16} fill="none" pointerEvents="all" />
            <text x={RX} y={H - 15} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
              시간 →
            </text>
            <TipMark x={RX} y={H - 15} text="시간 →" size={10} anchor="end" dy={3} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
