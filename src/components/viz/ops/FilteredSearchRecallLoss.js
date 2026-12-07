import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// post-filter(먼저 가까운 후보를 받고 나중에 조건으로 거르기)가 통과율이 낮을 때 k개를 못 채우는 상황을 보여 주는 정적 그림.
// 위: 통과율 10%, 후보 40개 -> 4개 남음 / 아래: 통과율 1%, 후보 100개 -> 1개 남음.
// 후보 칸은 질문과 가까운 순서(왼쪽에서 오른쪽, 위에서 아래)로 놓았고, 파랑이 조건 통과, 회색이 불통과다.
// 아래쪽 점선 칸 10개는 돌려받고 싶은 k=10개의 자리이고, 통과한 후보가 파랑으로 채워진다.
// 좌표: viewBox 460 x 398. 범례 y 0~24, 위 패널 y 34~158, 구분선 y 168, 아래 패널 y 178~362, 요약 y 384.

const W = 460;
const H = 398;
const K = 10;
const CELL = 17;
const GAP = 4;
const PITCH = CELL + GAP;
const COLS = 20;
const GRID_W = COLS * PITCH - GAP; // 416
const X0 = (W - GRID_W) / 2; // 22

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const PASS = 'var(--va)';
const FAIL = 'var(--ifm-color-emphasis-400)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const LEG_Y = 14;

const PANELS = [
  {
    key: 'a',
    head: '통과율 10%: 후보 40개를 받았을 때',
    rate: '10%',
    total: 40,
    pass: [3, 11, 19, 31],
    headY: 44,
    subY: 60,
    gridY: 70,
    labelY: 126,
    slotY: 132,
  },
  {
    key: 'b',
    head: '통과율 1%: 후보를 100개로 늘려도',
    rate: '1%',
    total: 100,
    pass: [37],
    headY: 190,
    subY: 206,
    gridY: 216,
    labelY: 334,
    slotY: 340,
  },
];
const DIV_Y = 168;
const SUM_Y = 384;
const SLOT_TEXT_X = X0 + K * PITCH - GAP + 12; // 240

const TIP_LEGEND_PASS = '필터 조건(예: tenant가 A)에 맞는 후보입니다. 이 칸만 결과로 쓸 수 있습니다.';
const TIP_LEGEND_FAIL = '질문과는 가깝지만 조건에 맞지 않는 후보입니다(예: 다른 tenant의 문서). 걸러지면서 버려집니다.';
const TIP_LEGEND_SLOT = `돌려받고 싶은 결과 ${K}개(k=${K})의 자리입니다. 통과한 후보가 모자라면 점선 칸이 빈 채로 남습니다.`;
const TIP_RATE = '통과율은 문서 전체 중 조건에 맞는 비율입니다. 10%면 문서 10개 중 1개, 1%면 100개 중 1개가 통과합니다.';
const TIP_SUB = '후보는 인덱스가 질문과 가까운 순서로 먼저 돌려준 벡터 목록입니다. 조건은 이 후보 안에서만 검사합니다.';
const tipCandidate = (n, ok) =>
  ok
    ? `질문과 ${n}번째로 가까운 후보이고 조건을 통과했습니다.`
    : `질문과 ${n}번째로 가깝지만 조건에 맞지 않아 버려집니다.`;
const tipSlot = (n, filled, passN) =>
  filled
    ? `${n}번째 결과 자리가 통과한 후보로 채워졌습니다.`
    : `${K}개를 채워야 하는데 통과한 후보가 ${passN}개뿐이라 이 자리는 비어 있습니다.`;
const tipSlotLabel = (total, passN) =>
  `후보 ${total}개 중 조건을 통과한 것은 ${passN}개뿐이라, 돌려받고 싶은 ${K}개 중 ${K - passN}개를 못 채웁니다.`;

export default function FilteredSearchRecallLoss() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="먼저 찾고 나중에 거르면 통과율이 낮을 때 k개가 안 찹니다"
      caption="인덱스가 질문과 가까운 순서로 후보를 먼저 돌려주고, 그 안에서 조건에 맞는 것만 남기는 post-filter입니다. 후보 칸은 가까운 순서로 놓았고, 통과 위치는 설명을 위해 임의로 정했습니다. 점선 칸 10개가 돌려받고 싶은 결과의 자리입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="먼저 가까운 후보를 받고 나중에 조건으로 거르는 post-filter의 한계를 보여 주는 그림이다. 통과율 10%에서 후보 40개를 받으면 4개만 남아 결과 10개 중 6개가 비고, 통과율 1%에서 후보를 100개로 늘려도 1개만 남아 9개가 빈다. 결과 10개를 채우려면 후보가 평균 1,000개 필요하다."
        >
          {/* 범례 */}
          <g {...tipProps(TIP_LEGEND_PASS)}>
            <rect x={X0} y={LEG_Y - 9} width={CELL - 5} height={CELL - 5} rx={2} fill={PASS} />
            <text x={X0 + CELL - 5 + 6} y={LEG_Y + 2} className={s.ts}>
              조건 통과
            </text>
            <TipMark x={X0 + CELL - 5 + 6} y={LEG_Y + 2} text="조건 통과" size={11.5} anchor="start" />
          </g>
          <g {...tipProps(TIP_LEGEND_FAIL)}>
            <rect x={X0 + 100} y={LEG_Y - 9} width={CELL - 5} height={CELL - 5} rx={2} fill={FAIL} />
            <text x={X0 + 100 + CELL - 5 + 6} y={LEG_Y + 2} className={s.ts}>
              조건 불통과
            </text>
            <TipMark x={X0 + 100 + CELL - 5 + 6} y={LEG_Y + 2} text="조건 불통과" size={11.5} anchor="start" />
          </g>
          <g {...tipProps(TIP_LEGEND_SLOT)}>
            <rect x={X0 + 214} y={LEG_Y - 9} width={CELL - 5} height={CELL - 5} rx={2} fill="none" stroke={MUTED} strokeDasharray="3 2" />
            <text x={X0 + 214 + CELL - 5 + 6} y={LEG_Y + 2} className={s.ts}>
              결과 자리 (k=10)
            </text>
            <TipMark x={X0 + 214 + CELL - 5 + 6} y={LEG_Y + 2} text="결과 자리 (k=10)" size={11.5} anchor="start" />
          </g>

          {PANELS.map((p) => {
            const passN = p.pass.length;
            const passSet = new Set(p.pass);
            const rows = Math.ceil(p.total / COLS);
            return (
              <g key={p.key}>
                <g {...tipProps(TIP_RATE)}>
                  <text x={X0} y={p.headY} className={s.t} style={{fontWeight: 700}}>
                    {p.head}
                  </text>
                  <TipMark x={X0} y={p.headY} text={p.head.split(':')[0]} bold anchor="start" />
                </g>
                <g {...tipProps(TIP_SUB)}>
                  <text x={X0} y={p.subY} className={s.ts}>
                    인덱스가 돌려준 후보, 가까운 순서대로 왼쪽부터
                  </text>
                  <TipMark x={X0} y={p.subY} text="인덱스가 돌려준 후보" size={11.5} anchor="start" />
                </g>

                {Array.from({length: p.total}, (_, i) => {
                  const r = Math.floor(i / COLS);
                  const c = i % COLS;
                  const ok = passSet.has(i);
                  return (
                    <rect
                      key={i}
                      x={X0 + c * PITCH}
                      y={p.gridY + r * PITCH}
                      width={CELL}
                      height={CELL}
                      rx={3}
                      fill={ok ? PASS : tint(FAIL, 70)}
                      stroke={ok ? PASS : 'none'}
                      {...tipProps(tipCandidate(i + 1, ok))}
                    />
                  );
                })}

                <g {...tipProps(tipSlotLabel(p.total, passN))}>
                  <text x={X0} y={p.labelY} className={s.ts}>
                    조건을 통과한 후보만 남기면 (돌려받고 싶은 개수 k=10)
                  </text>
                  <TipMark x={X0} y={p.labelY} text="조건을 통과한 후보만 남기면" size={11.5} anchor="start" />
                </g>
                {Array.from({length: K}, (_, i) => {
                  const filled = i < passN;
                  return (
                    <rect
                      key={`s-${i}`}
                      x={X0 + i * PITCH}
                      y={p.slotY}
                      width={CELL}
                      height={CELL}
                      rx={3}
                      fill={filled ? PASS : 'none'}
                      stroke={filled ? PASS : MUTED}
                      strokeDasharray={filled ? undefined : '3 2'}
                      pointerEvents="all"
                      {...tipProps(tipSlot(i + 1, filled, passN))}
                    />
                  );
                })}
                <g {...tipProps(tipSlotLabel(p.total, passN))}>
                  <text x={SLOT_TEXT_X} y={p.slotY + 13} className={s.t} style={{fill: BAD, fontWeight: 700}}>
                    {`${passN}개 남음, ${K - passN}개 모자람`}
                  </text>
                </g>
              </g>
            );
          })}

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <g {...tipProps('통과율이 p면 후보 중 평균 p만큼이 통과합니다. 10개를 얻으려면 후보가 10 ÷ p개 필요하고, p가 0.01이면 1,000개입니다. 필터와 질문이 서로 무관하다고 가정한 평균입니다.')}>
            <text x={W / 2} y={SUM_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              k=10을 채우려면 후보가 평균 10 ÷ 0.01 = 1,000개 필요
            </text>
            <TipMark x={W / 2} y={SUM_Y} text="k=10을 채우려면 후보가 평균 10 ÷ 0.01 = 1,000개 필요" bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
