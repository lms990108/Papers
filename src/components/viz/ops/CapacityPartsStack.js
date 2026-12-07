import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark, textWidth} from '../SvgTip';

// 벡터 크기만 곱한 값(409.6GB)에서 시작해 빠뜨린 몫을 하나씩 더해 가는 정적 그림.
// 기준: 청크 1억 개, 1024차원 FP32, HNSW M = 16, ID 8B + 메타데이터 200B + 원문 2KB, 복제본 1개, 여유 20%.
// 색: 벡터 주황(--vb), 그래프 보라(--vc), ID·메타데이터·원문 초록(--vok), 복제본은 같은 색을 옅게, 여유는 빨강 점선.
// 좌표: viewBox 460 x 372. 범례 y 8~20, 막대 줄 다섯 개(줄 간격 56, 첫 줄 y 44), 요약 y 342~.

const W = 460;
const H = 372;
const X0 = 14;
const PX = 0.27; // GB당 픽셀. 1,543.7GB가 약 417px
const BAR_H = 22;
const ROW0 = 44;
const ROW_STEP = 56;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const C_VEC = 'var(--vb)';
const C_GRAPH = 'var(--vc)';
const C_OTHER = 'var(--vok)';
const C_HEAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const VEC = 409.6;
const GRAPH = 12.8;
const OTHER = 0.8 + 20 + 200; // 220.8
const ONE = VEC + GRAPH + OTHER; // 643.2 (1벌)
const TWO = ONE * 2; // 1286.4
const HEAD = TWO * 0.2; // 257.28
const TOTAL = TWO + HEAD; // 1543.68

const gbText = (x) => `${(Math.round(x * 10) / 10).toLocaleString('en-US', {minimumFractionDigits: 1, maximumFractionDigits: 1})}GB`;

const TIP_VEC = '원본 벡터입니다. 1024차원 × 4B = 4,096B가 청크 1억 개 있어서 409.6GB입니다. 처음 곱해 본 값이 이것입니다.';
const TIP_GRAPH = 'HNSW 그래프입니다. 벡터마다 이웃 링크 목록을 들고 있고, M = 16이면 벡터당 128B라서 1억 개에서 12.8GB입니다.';
const TIP_OTHER = 'ID 0.8GB, 메타데이터 20GB, 원문 청크 200GB를 합한 220.8GB입니다. 청크 하나에 ID 8B, 메타데이터 200B, 원문 2KB를 가정했습니다.';
const TIP_COPY = '복제본입니다. 같은 구성을 한 벌 더 저장하므로 전체가 2배가 됩니다.';
const TIP_HEAD = '색인을 만들고 segment를 합치는 동안 일시적으로 더 필요한 양과 운영 여유입니다. 20%는 출발점이고 실측해서 조정합니다.';

const ROWS = [
  {
    key: 'r1',
    label: '① 벡터만 곱한 값',
    value: gbText(VEC),
    tip: '청크 수 × 차원 × 4B만 곱한 값입니다. 가장 먼저 떠올리는 숫자지만 실제로 필요한 양의 일부입니다.',
  },
  {
    key: 'r2',
    label: '② + HNSW 그래프',
    value: `+12.8 → ${gbText(VEC + GRAPH)}`,
    tip: '벡터 사이를 잇는 그래프를 더한 값입니다. 전부 RAM에 올리는 구성의 RAM 합이 이것입니다.',
  },
  {
    key: 'r3',
    label: '③ + ID·메타데이터·원문',
    value: `+220.8 → ${gbText(ONE)}`,
    tip: '벡터 말고 같이 저장되는 항목을 더한 값입니다. 이 값이 복제본이 없을 때 저장소 1벌의 크기입니다.',
  },
  {
    key: 'r4',
    label: '④ × 복제본 1개',
    value: `× 2 → ${gbText(TWO)}`,
    tip: 'replica는 같은 조각의 복사본입니다. 복제본을 1개 두면 1벌이 2벌이 되어 전체 필요량이 2배입니다.',
  },
  {
    key: 'r5',
    label: '⑤ + 빌드·merge 여유 20%',
    value: `+257.3 → ${gbText(TOTAL)}`,
    tip: '색인을 만드는 동안과 segment를 합치는 동안 일시적으로 커지는 몫입니다. 이것까지 더해야 디스크가 가득 차서 멈추는 일을 피합니다.',
  },
];

// 줄마다 쌓이는 조각: [종류, 크기(GB), 시작 GB]
function segments(i) {
  const seg = [];
  let at = 0;
  const push = (kind, gb) => {
    seg.push({kind, gb, at});
    at += gb;
  };
  push('vec', VEC);
  if (i >= 1) push('graph', GRAPH);
  if (i >= 2) push('other', OTHER);
  if (i >= 3) {
    push('vec2', VEC);
    push('graph2', GRAPH);
    push('other2', OTHER);
  }
  if (i >= 4) push('head', HEAD);
  return seg;
}

const STYLE = {
  vec: {c: C_VEC, pct: 55, dash: undefined, tip: TIP_VEC},
  graph: {c: C_GRAPH, pct: 60, dash: undefined, tip: TIP_GRAPH},
  other: {c: C_OTHER, pct: 45, dash: undefined, tip: TIP_OTHER},
  vec2: {c: C_VEC, pct: 22, dash: '3 2', tip: TIP_COPY},
  graph2: {c: C_GRAPH, pct: 26, dash: '3 2', tip: TIP_COPY},
  other2: {c: C_OTHER, pct: 18, dash: '3 2', tip: TIP_COPY},
  head: {c: C_HEAD, pct: 12, dash: '4 3', tip: TIP_HEAD},
};

const LEGEND = [
  {label: '벡터', c: C_VEC, tip: TIP_VEC},
  {label: '그래프', c: C_GRAPH, tip: TIP_GRAPH},
  {label: 'ID·메타데이터·원문', c: C_OTHER, tip: TIP_OTHER},
  {label: '복제본(옅게)', c: MUTED, tip: TIP_COPY},
  {label: '여유', c: C_HEAD, tip: TIP_HEAD},
];

export default function CapacityPartsStack() {
  const {tipProps, tipLayer} = useSvgTip();
  const refX = X0 + VEC * PX;

  // 범례 가로 배치
  let lx = X0;
  const legend = LEGEND.map((it) => {
    const x = lx;
    lx += 10 + 5 + textWidth(it.label, 11.5) + 14;
    return {...it, x};
  });

  return (
    <Viz
      title="벡터 크기만 곱했을 때와 실제 필요량"
      caption="청크 1억 개, 1024차원 FP32, M = 16 기준의 계산 예입니다. 막대 길이는 GB에 비례하고 모든 줄의 눈금이 같습니다. 세로 눈금 표시는 처음 곱해 본 409.6GB의 위치입니다. 원문은 청크당 2KB, 메타데이터는 200B로 가정한 값이고, 복제본이 있고 원문을 같은 곳에 두는 경우를 합산했습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청크 1억 개, 1024차원 FP32 벡터의 용량을 다섯 단계로 더해 가는 막대 그림이다. 벡터만 곱한 값은 409.6GB, HNSW 그래프 12.8GB를 더하면 422.4GB, ID와 메타데이터와 원문 220.8GB를 더하면 643.2GB, 복제본을 1개 두면 1,286.4GB, 빌드와 merge 여유 20퍼센트를 더하면 1,543.7GB가 되어 처음 값의 약 3.8배다."
        >
          {/* 범례 */}
          {legend.map((it) => (
            <g key={it.label} {...tipProps(it.tip)}>
              <rect x={it.x} y={8} width={10} height={10} rx={2} fill={tint(it.c, 55)} stroke={it.c} strokeWidth={1} pointerEvents="all" />
              <text x={it.x + 15} y={17} className={s.ts}>
                {it.label}
              </text>
              <TipMark x={it.x + 15} y={17} text={it.label} size={11.5} anchor="start" dy={2.5} />
            </g>
          ))}

          {ROWS.map((row, i) => {
            const top = ROW0 + i * ROW_STEP;
            const labelY = top + 12;
            const barY = top + 18;
            return (
              <g key={row.key}>
                <g {...tipProps(row.tip)}>
                  <text x={X0} y={labelY} className={s.t} style={{fontWeight: 600}}>
                    {row.label}
                  </text>
                  <TipMark x={X0} y={labelY} text={row.label} bold anchor="start" />
                </g>
                <text x={W - 14} y={labelY} textAnchor="end" className={s.t} style={{fontWeight: i === 4 ? 700 : 500, fontVariantNumeric: 'tabular-nums'}}>
                  {row.value}
                </text>
                {segments(i).map((sg) => {
                  const st = STYLE[sg.kind];
                  return (
                    <rect
                      key={sg.kind}
                      x={X0 + sg.at * PX}
                      y={barY}
                      width={sg.gb * PX}
                      height={BAR_H}
                      fill={tint(st.c, st.pct)}
                      stroke={st.c}
                      strokeWidth={1}
                      strokeDasharray={st.dash}
                      {...tipProps(st.tip)}
                    />
                  );
                })}
                {/* 처음 곱한 값의 위치: 막대 위아래로 짧게 */}
                <line x1={refX} y1={barY - 5} x2={refX} y2={barY + BAR_H + 5} stroke={BASE} strokeWidth={1.5} strokeDasharray="3 2" pointerEvents="none" />
              </g>
            );
          })}

          {/* 기준 눈금 이름 */}
          <g {...tipProps('① 줄에서 곱해 본 409.6GB의 위치입니다. 다른 줄의 막대가 이 눈금에서 얼마나 멀리 뻗는지 비교해 보세요.')}>
            <text x={refX + 6} y={ROW0 + ROW_STEP * 4 + 18 + BAR_H + 17} className={s.ts} style={{fontWeight: 600}}>
              {'↑ 처음 곱한 값 409.6GB'}
            </text>
            <TipMark x={refX + 6} y={ROW0 + ROW_STEP * 4 + 18 + BAR_H + 17} text={'↑ 처음 곱한 값 409.6GB'} size={11.5} bold anchor="start" dy={2.5} />
          </g>

          <line x1={16} y1={H - 34} x2={W - 16} y2={H - 34} stroke={LINE} strokeWidth={1} />
          <text x={W / 2} y={H - 12} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            필요한 양은 처음 값의 약 3.8배입니다 (1,543.7 ÷ 409.6)
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
