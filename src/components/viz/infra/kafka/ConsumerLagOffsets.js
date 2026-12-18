import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 초기 전체 적재(문서 20만 건을 30분에 걸쳐 보냄)를 시작하고 30분이 지난 시점의 group indexer.
// partition별 LOG-END-OFFSET 합 200,000, CURRENT-OFFSET 합 108,000(초당 60건 × 1,800초), lag 합 92,000.
// 컨슈머 7개 중 indexer-6은 partition 6개를 이미 다른 컨슈머가 맡아 놀고 있다.
// 좌표: viewBox 460 x 352. 막대 x 112~352가 offset 0~34,000.

const W = 460;
const H = 352;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const DONE = 'var(--va)';
const LAGC = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const END = [33210, 33480, 33050, 33610, 33390, 33260];
const LAG = [15200, 15480, 15050, 15610, 15390, 15270];
const CUR = END.map((e, i) => e - LAG[i]);

const BX0 = 112;
const BX1 = 352;
const OMAX = 34000;
const bx = (o) => BX0 + ((BX1 - BX0) * o) / OMAX;

const ROW0 = 58;
const ROW_H = 32;
const BAR_H = 16;

const n = (v) => v.toLocaleString('en-US');

export default function ConsumerLagOffsets() {
  const {tipProps, tipLayer} = useSvgTip();
  const idleY = ROW0 + 6 * ROW_H;
  const totalY = idleY + ROW_H + 28;

  return (
    <Viz
      title="초기 적재 30분 시점의 group indexer: partition별 lag"
      caption="파란 부분은 처리하고 커밋한 메시지(0 ~ CURRENT-OFFSET), 주황 부분은 아직 처리하지 않은 메시지(lag = LOG-END-OFFSET − CURRENT-OFFSET)입니다. 일곱 번째 컨슈머 indexer-6은 맡을 partition이 없어 놉니다. 처리 속도 초당 60건은 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="partition 0부터 5까지 여섯 줄의 막대가 있다. 각 막대는 처리한 부분 약 18,000과 처리하지 않은 lag 약 15,000으로 나뉜다. 컨슈머 indexer-0부터 indexer-5가 하나씩 맡고, indexer-6은 맡은 partition이 없다. 아래에 lag 합계 92,000을 초당 60건으로 나누면 약 26분이라고 적혀 있다."
        >
          <text x={BX0} y={20} className={s.ts} style={{fontWeight: 700}}>
            문서 20만 건 적재 시작 30분 뒤
          </text>
          <text x={BX0} y={44} className={s.ts} style={{fontSize: 10}}>
            offset 0
          </text>
          <text x={BX1} y={44} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
            약 33,000
          </text>
          <text x={W - 8} y={44} textAnchor="end" className={s.ts} style={{fontSize: 10, fontWeight: 700}}>
            LAG
          </text>

          {END.map((end, p) => {
            const y = ROW0 + p * ROW_H;
            const cur = CUR[p];
            return (
              <g key={p}>
                <g {...tipProps(`indexer-${p}: partition ${p}를 맡은 컨슈머입니다. 그룹 안에서 이 partition은 이 컨슈머만 읽습니다.`)}>
                  <rect x={6} y={y - 2} width={96} height={BAR_H + 4} fill="none" pointerEvents="all" />
                  <text x={10} y={y + 12} className={s.t} style={{fontSize: 12, fontWeight: 600}}>
                    indexer-{p}
                  </text>
                  <TipMark x={10} y={y + 12} text={`indexer-${p}`} size={12} bold anchor="start" dy={3} />
                  <text x={BX0 - 6} y={y + 12} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
                    p{p}
                  </text>
                </g>
                <g {...tipProps(`partition ${p}의 CURRENT-OFFSET ${n(cur)}: 그룹이 처리하고 커밋한 위치입니다. offset 0부터 ${n(cur - 1)}까지는 처리가 끝났습니다.`)}>
                  <rect x={bx(0)} y={y} width={bx(cur) - bx(0)} height={BAR_H} rx={3} fill={tint(DONE, 45)} stroke={DONE} strokeWidth={1} pointerEvents="all" />
                </g>
                <g {...tipProps(`partition ${p}의 lag ${n(LAG[p])} = LOG-END-OFFSET ${n(end)} − CURRENT-OFFSET ${n(cur)}. 아직 처리하지 않은 메시지 수입니다.`)}>
                  <rect x={bx(cur)} y={y} width={bx(end) - bx(cur)} height={BAR_H} rx={3} fill={tint(LAGC, 50)} stroke={LAGC} strokeWidth={1} pointerEvents="all" />
                  <text x={W - 8} y={y + 12} textAnchor="end" className={s.ts} style={{fontSize: 11, fontWeight: 600}}>
                    {n(LAG[p])}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 노는 컨슈머 */}
          <g {...tipProps('indexer-6: 그룹에 들어와 있지만 partition 6개를 이미 다른 컨슈머가 하나씩 맡아 받을 partition이 없습니다. kafka-consumer-groups.sh --describe --members에서 #PARTITIONS가 0으로 보입니다. 다른 컨슈머가 죽으면 그 partition을 넘겨받습니다.')}>
            <rect x={6} y={idleY - 2} width={W - 12} height={BAR_H + 4} fill="none" pointerEvents="all" />
            <text x={10} y={idleY + 12} className={s.t} style={{fontSize: 12, fontWeight: 600, fill: MUTED}}>
              indexer-6
            </text>
            <TipMark x={10} y={idleY + 12} text="indexer-6" size={12} bold anchor="start" dy={3} />
            <rect x={bx(0)} y={idleY} width={BX1 - BX0} height={BAR_H} rx={3} fill="none" stroke={MUTED} strokeDasharray="4 3" />
            <text x={(BX0 + BX1) / 2} y={idleY + 12} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              맡은 partition 없음 (대기)
            </text>
          </g>

          <line x1={8} y1={totalY - 20} x2={W - 8} y2={totalY - 20} stroke={LINE} />
          <g {...tipProps('그룹 lag은 partition별 lag의 합입니다. 92,000건을 초당 60건(파드 6개 × 10건)으로 처리하면 약 1,533초, 26분 뒤에 0이 됩니다. 지금 들어온 이벤트가 검색에 반영되기까지 걸리는 시간이기도 합니다.')}>
            <rect x={8} y={totalY - 14} width={W - 16} height={20} fill="none" pointerEvents="all" />
            <text x={10} y={totalY} className={s.t} style={{fontSize: 12.5, fontWeight: 700}}>
              lag 합계 92,000 ÷ 초당 60건 ≈ 1,533초 (약 26분)
            </text>
          </g>
          <g transform={`translate(10, ${totalY + 22})`}>
            <rect x={0} y={-9} width={12} height={10} rx={2} fill={tint(DONE, 45)} stroke={DONE} />
            <text x={18} y={0} className={s.ts}>처리하고 커밋함</text>
            <rect x={120} y={-9} width={12} height={10} rx={2} fill={tint(LAGC, 50)} stroke={LAGC} />
            <text x={138} y={0} className={s.ts}>lag (아직 처리 안 함)</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
