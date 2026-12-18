import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// disk watermark 세 경보선을 디스크 두 개에 그린 정적 그림.
// 100GB 볼륨: low 85GB, high 90GB, flood 95GB (퍼센트 그대로). 사용 88GB.
// 4TB 디스크: max_headroom(200·150·100GB) 때문에 low 3.80TB(95%), high 3.85TB(96.25%), flood 3.90TB(97.5%). 사용 3.82TB.
// 색: low 노랑 계열(--vb), high 보라(--vc), flood 빨강(--vbad), 사용량 파랑(--va).
// 좌표: viewBox 540 x 290. 막대 x 110~510.

const W = 540;
const H = 290;
const BX = 110;
const BW = 400;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const MARKS = [
  {k: 'low', color: 'var(--vb)', act: '새 replica 배정 금지'},
  {k: 'high', color: 'var(--vc)', act: '이 노드의 shard를 밖으로 옮김'},
  {k: 'flood', color: 'var(--vbad)', act: '인덱스 쓰기 금지 (429)'},
];

const DISKS = [
  {
    name: '100GB 볼륨',
    y: 62,
    used: 0.88,
    usedLabel: '사용 88GB',
    at: [0.85, 0.9, 0.95],
    labels: ['85GB', '90GB', '95GB'],
    tip: '100GB 볼륨: 퍼센트로 계산한 여유(15GB, 10GB, 5GB)가 상한(200·150·100GB)보다 작으므로 85%, 90%, 95%가 그대로 적용됩니다. 지금 88GB를 써서 low만 넘었습니다. 이 노드에는 새 replica가 오지 않습니다.',
  },
  {
    name: '4TB 디스크',
    y: 170,
    used: 0.955,
    usedLabel: '사용 3.82TB',
    at: [0.95, 0.9625, 0.975],
    labels: ['3.80', '3.85', '3.90TB'],
    tip: '4TB 디스크: 15%는 600GB나 되므로 상한 200GB가 적용되어 low가 3.8TB(95%)에서 걸립니다. high는 여유 150GB(3.85TB), flood_stage는 100GB(3.9TB)입니다. 지금 3.82TB(95.5%)라 low만 넘었습니다.',
  },
];

export default function ShardClusterOpsWatermark() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="disk watermark: 같은 기본값, 다른 경보 위치"
      caption="기본값은 low 85%, high 90%, flood_stage 95%이지만, 큰 디스크에서는 필요한 여유 공간에 상한(200GB, 150GB, 100GB)이 붙어 경보선이 뒤로 밀립니다. 파란 막대가 지금 사용량입니다. 두 디스크 모두 low만 넘은 상태입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="막대 두 개. 100GB 볼륨은 85, 90, 95GB에 경보선이 있고 88GB를 쓰고 있다. 4TB 디스크는 3.80, 3.85, 3.90TB에 경보선이 있고 3.82TB를 쓰고 있다."
        >
          {DISKS.map((d) => {
            const top = d.y;
            const usedW = BW * d.used;
            return (
              <g key={d.name}>
                <g {...tipProps(d.tip)}>
                  <text x={8} y={top + 22} className={s.t} style={{fontWeight: 700}}>
                    {d.name}
                  </text>
                  <TipMark x={8} y={top + 22} text={d.name} bold anchor="start" />
                  <rect x={BX} y={top} width={BW} height={34} rx={4} fill={SURF} stroke={LINE} strokeWidth={1.2} pointerEvents="all" />
                  <rect x={BX} y={top} width={usedW} height={34} rx={4} fill={tint('var(--va)', 40)} stroke="var(--va)" strokeWidth={1} />
                  <text x={BX + 10} y={top + 22} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                    {d.usedLabel}
                  </text>
                </g>
                {d.at.map((a, i) => {
                  const mx = BX + BW * a;
                  const m = MARKS[i];
                  const ly = top - 8 - (2 - i) * 13;
                  return (
                    <g key={m.k} {...tipProps(`${m.k} ${d.labels[i]}: ${m.act}`)}>
                      <line x1={mx} y1={top - 4} x2={mx} y2={top + 40} stroke={m.color} strokeWidth={2} />
                      <line x1={mx} y1={top - 4} x2={mx} y2={top + 40} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
                      <text x={mx} y={ly} textAnchor="end" className={s.ts} style={{fill: m.color, fontWeight: 700}}>
                        {m.k} {d.labels[i]}
                      </text>
                    </g>
                  );
                })}
                <text x={BX} y={top + 52} className={s.ts}>
                  0
                </text>
                <text x={BX + BW} y={top + 52} textAnchor="end" className={s.ts}>
                  100%
                </text>
              </g>
            );
          })}

          {/* 범례 */}
          {MARKS.map((m, i) => (
            <g key={m.k}>
              <rect x={BX} y={236 + i * 17} width={12} height={12} rx={2} fill={m.color} />
              <text x={BX + 18} y={246 + i * 17} className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                {m.k}: {m.act}
              </text>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
