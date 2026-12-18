import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// partition 6개의 lag 모양 세 가지를 나란히 놓은 정적 그림.
// A 처리량 부족: 모두 고르게 높고 offset은 움직임.
// B poison pill: partition 1만 높고 그 offset이 멈춤. 나머지는 낮음.
// C 컨슈머 없음: 모두 높고 CONSUMER-ID가 "-".
// 막대 높이는 패널마다 가장 큰 값을 84px로 맞춘다(패널끼리 높이 비교는 하지 않는다).
// 좌표: viewBox 460 x 250.

const W = 460;
const H = 250;
const PW = 146;
const PX = [6, 157, 308];
const BASE = 168;
const MAXH = 84;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const PANELS = [
  {
    title: '처리량 부족',
    lags: [3010, 3240, 2890, 3120, 2970, 3060],
    color: 'var(--vb)',
    line1: '모두 고르게 늘어남',
    line2: 'offset은 계속 움직임',
    tip: '처리량 부족: 컨슈머는 모두 붙어 있고 offset도 움직이지만 유입보다 느립니다. 임베딩 서버나 ES가 느려졌거나 유입이 갑자기 늘었습니다. 하위 서비스를 먼저 봅니다.',
    stuck: -1,
    owner: true,
  },
  {
    title: 'poison pill',
    lags: [177, 13875, 142, 126, 137, 114],
    color: 'var(--vbad)',
    line1: 'partition 1만 늘어남',
    line2: '그 offset이 멈춤',
    tip: 'poison pill: partition 1의 맨 앞 메시지(offset 118002)를 처리하지 못해 그 자리에 멈췄습니다. 다른 partition은 정상입니다. 컨슈머 로그에서 같은 예외가 반복되는지 봅니다.',
    stuck: 1,
    owner: true,
  },
  {
    title: '컨슈머 없음',
    lags: [2950, 3100, 3020, 2980, 3070, 2940],
    color: MUTED,
    line1: '모두 늘어남',
    line2: 'CONSUMER-ID가 -',
    tip: '컨슈머 없음: 맡은 컨슈머가 없어 아무도 읽지 않습니다. 파드가 모두 죽었거나 리밸런스가 끝나지 않고 반복되는 중입니다. --state로 그룹 상태를 봅니다.',
    stuck: -1,
    owner: false,
  },
];

export default function KafkaTroubleshootingLagPatterns() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="partition별 lag 모양으로 원인 가르기"
      caption="kafka-consumer-groups.sh --describe를 1~2분 간격으로 두 번 실행해 partition 6개의 LAG과 CURRENT-OFFSET을 비교한 모습입니다. 왼쪽: 모두 고르게 밀리면 처리량 부족. 가운데: 한 partition만 밀리고 그 offset이 멈추면 poison pill. 오른쪽: 모두 밀리고 맡은 컨슈머가 없으면 컨슈머 부재. 막대 높이는 패널 안에서만 비교합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 패널. 처리량 부족 패널은 partition 6개의 lag이 모두 3천 건 안팎으로 고르다. poison pill 패널은 partition 1만 1만 3천 8백여 건이고 나머지는 2백 건 미만이다. 컨슈머 없음 패널은 모두 3천 건 안팎이고 맡은 컨슈머가 없다."
        >
          {PANELS.map((p, pi) => {
            const x0 = PX[pi];
            const max = Math.max.apply(null, p.lags);
            const bw = 16;
            const gap = (PW - 12 - bw * 6) / 5;
            return (
              <g key={p.title}>
                <g {...tipProps(p.tip)}>
                  <rect x={x0} y={8} width={PW} height={H - 16} rx={8} fill={tint(p.color, 5)} stroke={p.color} strokeWidth={1.2} pointerEvents="all" />
                  <text x={x0 + PW / 2} y={28} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                    {p.title}
                  </text>
                  <TipMark x={x0 + PW / 2} y={28} text={p.title} size={12.5} bold dy={3} />
                </g>
                <line x1={x0 + 6} y1={BASE} x2={x0 + PW - 6} y2={BASE} stroke="var(--ifm-color-emphasis-300)" />
                {p.lags.map((lag, i) => {
                  const h = Math.max(2, (lag / max) * MAXH);
                  const bx = x0 + 6 + i * (bw + gap);
                  const isStuck = i === p.stuck;
                  const c = isStuck ? 'var(--vbad)' : p.color;
                  return (
                    <g key={i} {...tipProps(`partition ${i}: LAG ${lag.toLocaleString('en-US')}건. ${isStuck ? 'CURRENT-OFFSET이 두 번 실행 사이에 그대로입니다.' : p.owner ? 'CURRENT-OFFSET이 움직이고 있습니다.' : '맡은 컨슈머가 없어 CURRENT-OFFSET이 그대로입니다.'}`)}>
                      <rect x={bx} y={BASE - h} width={bw} height={h} rx={2} fill={tint(c, isStuck ? 55 : 35)} stroke={c} strokeWidth={1.2} pointerEvents="all" />
                      <text x={bx + bw / 2} y={BASE + 13} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                        {i}
                      </text>
                      {isStuck ? (
                        <text x={bx + bw + 4} y={BASE - h + 12} className={s.ts} style={{fontSize: 10, fill: 'var(--vbad)', fontWeight: 700}}>
                          멈춤
                        </text>
                      ) : null}
                    </g>
                  );
                })}
                <text x={x0 + PW / 2} y={BASE + 30} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: MUTED}}>
                  partition
                </text>
                <text x={x0 + PW / 2} y={BASE + 50} textAnchor="middle" className={s.ts} style={{fontWeight: 600, fill: 'var(--ifm-font-color-base)'}}>
                  {p.line1}
                </text>
                <text x={x0 + PW / 2} y={BASE + 66} textAnchor="middle" className={s.ts} style={{fontWeight: 600, fill: p.owner ? 'var(--ifm-font-color-base)' : 'var(--vbad)'}}>
                  {p.line2}
                </text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
