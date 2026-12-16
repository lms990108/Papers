import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 하루 동안 agent-api에 동시에 들어오는 색인 요청 수와, replicas 2로 고정했을 때의 처리량(2 × 4 = 8건)을 겹친 정적 그림.
// 처리량 위로 넘친 부분은 빨강(대기·타임아웃), 처리량 아래 비어 있는 부분은 회색(노는 자리).
// 좌표: viewBox 460 x 268. 가로 0~24시 = x 52~444, 세로 0~22건 = y 228~48.

const W = 460;
const H = 268;
const X0 = 52;
const X1 = 444;
const Y0 = 228;
const YT = 48;
const YMAX = 22;
const x = (h) => X0 + ((X1 - X0) * h) / 24;
const y = (n) => Y0 - ((Y0 - YT) * n) / YMAX;
const CAP = 8;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 시각별 동시 요청 수(예시)
const LOAD = [
  [0, 1], [3, 1], [6, 2], [7, 5], [8, 12], [9, 19], [10, 18], [11, 14], [12, 9],
  [13, 11], [14, 12], [15, 10], [16, 9], [17, 7], [18, 4], [20, 2], [22, 1], [24, 1],
];

export default function AutoscalingFixedReplicas() {
  const {tipProps, tipLayer} = useSvgTip();
  const curve = LOAD.map(([h, n]) => `${x(h)},${y(n)}`).join(' ');
  const areaUnder = `${x(0)},${Y0} ${curve} ${x(24)},${Y0}`;
  const overCurve = `${x(0)},${YT - 10} ${curve} ${x(24)},${YT - 10}`;
  const yCap = y(CAP);

  return (
    <Viz
      title="하루 동안의 색인 요청과 replicas 2로 고정한 처리량"
      caption="파란 선은 agent-api에 동시에 들어와 있는 색인 요청 수, 점선은 파드 2개가 동시에 처리할 수 있는 8건입니다. 빨간 부분은 처리량을 넘어 줄을 서거나 타임아웃 나는 요청, 회색 부분은 파드가 자리를 잡고도 놀고 있는 몫입니다. 요청 수는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="0시부터 24시까지 동시 색인 요청 수 그래프. 새벽에는 1에서 2건, 오전 9시에 19건으로 가장 많고 저녁부터 다시 줄어든다. 처리량 8건 점선 위로 오전 8시부터 오후 3시 무렵까지 넘치는 부분이 빨갛게, 새벽과 밤에 8건 아래로 비는 부분이 회색으로 칠해져 있다."
        >
          <defs>
            <clipPath id="afr-above-cap">
              <rect x={X0} y={YT - 10} width={X1 - X0} height={yCap - (YT - 10)} />
            </clipPath>
            <clipPath id="afr-over-curve">
              <polygon points={overCurve} />
            </clipPath>
          </defs>

          {/* 눈금 */}
          {[0, 4, 8, 12, 16, 20].map((n) => (
            <g key={n}>
              <line x1={X0} y1={y(n)} x2={X1} y2={y(n)} stroke={LINE} strokeWidth={n === 0 ? 1 : 0.6} />
              <text x={X0 - 6} y={y(n) + 4} textAnchor="end" className={s.ts}>
                {n}
              </text>
            </g>
          ))}
          {[0, 6, 9, 12, 18, 24].map((h) => (
            <text key={h} x={x(h)} y={Y0 + 16} textAnchor="middle" className={s.ts}>
              {h}시
            </text>
          ))}
          <text x={X0 - 6} y={YT - 18} textAnchor="start" className={s.ts} style={{fontWeight: 600}}>
            동시 요청 수(건)
          </text>

          {/* 노는 자리: 처리량 아래, 곡선 위 */}
          <g {...tipProps('노는 자리: 파드 2개가 8건을 받을 자리를 잡고 있지만 들어온 요청이 그보다 적은 몫입니다. 새벽에는 8자리 중 6~7자리가 놀면서 노드의 CPU·메모리를 차지합니다.')}>
            <rect x={X0} y={yCap} width={X1 - X0} height={Y0 - yCap} fill={tint(MUTED, 22)} clipPath="url(#afr-over-curve)" pointerEvents="none" />
            <text x={x(3.2)} y={y(4.6)} textAnchor="middle" className={s.ts} style={{fontWeight: 600}}>
              노는 자리
            </text>
            <TipMark x={x(3.2)} y={y(4.6)} text="노는 자리" size={11.5} bold />
            <rect x={x(1)} y={y(6)} width={x(5.5) - x(1)} height={y(2) - y(6)} fill="transparent" pointerEvents="all" />
          </g>

          {/* 넘친 요청: 처리량 위, 곡선 아래 */}
          <g {...tipProps('넘친 요청: 동시에 8건을 넘는 요청은 빈 자리가 날 때까지 줄을 섭니다. 9시에는 19건 중 11건이 기다리고, 오래 기다린 요청은 보낸 쪽에서 타임아웃 납니다.')}>
            <polygon points={areaUnder} fill="var(--vbad)" opacity={0.35} clipPath="url(#afr-above-cap)" pointerEvents="none" />
            <rect x={x(8.6)} y={y(17)} width={x(11) - x(8.6)} height={y(9) - y(17)} fill="transparent" pointerEvents="all" />
            <text x={x(13.4)} y={y(16.5)} textAnchor="start" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              넘친 요청: 대기·타임아웃
            </text>
            <TipMark x={x(13.4)} y={y(16.5)} text="넘친 요청: 대기·타임아웃" size={11.5} bold anchor="start" />
          </g>

          {/* 처리량 선 */}
          <g {...tipProps('처리량 8건: agent-api 파드 하나가 동시에 4건을 색인하고 replicas가 2로 고정되어 있어, 하루 종일 8건까지만 동시에 처리합니다.')}>
            <line x1={X0} y1={yCap} x2={X1} y2={yCap} stroke={MUTED} strokeWidth={1.8} strokeDasharray="6 4" />
            <line x1={X0} y1={yCap} x2={X1} y2={yCap} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={X1} y={yCap - 6} textAnchor="end" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              처리량 8건 (파드 2 × 4건)
            </text>
          </g>

          {/* 요청 곡선 */}
          <g {...tipProps('동시에 들어와 있는 색인 요청 수입니다. 업무 시간에 EAI가 문서를 몰아서 보내 오전 9시에 19건까지 오르고, 밤에는 1~2건입니다.')}>
            <polyline points={curve} fill="none" stroke="var(--va)" strokeWidth={2.4} />
            <polyline points={curve} fill="none" stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <circle cx={x(9)} cy={y(19)} r={3.5} fill="var(--va)" />
          <text x={x(9)} y={y(19) - 8} textAnchor="middle" className={s.ts} style={{fontWeight: 600, fill: 'var(--ifm-font-color-base)'}}>
            9시 19건
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
