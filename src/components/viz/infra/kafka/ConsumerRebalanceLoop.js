import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 처리 시간이 max.poll.interval.ms(300초)를 넘겨 리밸런스가 반복되는 시간표(partition 0 하나만 따라감).
// batch 200건(offset 1000~1199), 긴 문서라 청크 12,000개, 초당 40개 임베딩 → 약 300초(설명용 값).
// indexer-0: 0~300초 처리, 300초에 쫓겨남 → 약 10초 리밸런스 → indexer-1: 310~610초 → indexer-2: 620~920초.
// 커밋된 offset은 내내 1000에 머문다.
// 좌표: viewBox 460 x 262. 시간축 x 112~446이 0~960초.

const W = 460;
const H = 262;
const X0 = 112;
const X1 = 446;
const TMAX = 960;
const x = (t) => X0 + ((X1 - X0) * t) / TMAX;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const BAD = 'var(--vbad)';
const WORK = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const LIMIT = 300;
const STARTS = [0, 310, 620];
const ROW_Y = [56, 106, 156];
const BAR_H = 20;
const COMMIT_Y = 200;
const AXIS_Y = 230;

export default function ConsumerRebalanceLoop() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="처리가 max.poll.interval.ms를 넘길 때 생기는 리밸런스 반복"
      caption="partition 0 하나만 따라갑니다. 긴 문서 200건(청크 12,000개)을 처리하는 데 약 300초가 걸려 매번 상한에 도달합니다. 쫓겨난 컨슈머는 커밋하지 못하고, partition을 넘겨받은 컨슈머는 같은 offset 1000부터 다시 처리합니다. 처리 속도와 시간은 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="가로축은 0초부터 960초까지의 시간이다. indexer-0이 0초부터 offset 1000에서 1199까지 처리하다 300초에 쫓겨나고, 리밸런스 뒤 indexer-1이 310초부터 같은 offset을 처리하다 610초에 쫓겨나고, indexer-2가 620초부터 다시 같은 offset을 처리한다. 맨 아래 커밋된 offset은 내내 1000에 머문다."
        >
          <defs>
            <marker id="crl-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={MUTED} />
            </marker>
          </defs>

          <text x={X0} y={22} className={s.ts} style={{fontWeight: 700}}>
            partition 0, batch = offset 1000~1199 (긴 문서 200건)
          </text>

          {STARTS.map((st, k) => {
            const y = ROW_Y[k];
            const end = st + LIMIT;
            const last = k === STARTS.length - 1;
            const barEnd = last ? Math.min(TMAX, st + LIMIT + 6) : end;
            return (
              <g key={k}>
                <g {...tipProps(`indexer-${k}: indexer 그룹의 컨슈머(파드)입니다. ${k === 0 ? '처음에 partition 0을 맡았습니다.' : `앞 컨슈머가 쫓겨난 뒤 리밸런스로 partition 0을 넘겨받았습니다. 커밋된 offset이 1000이라 그 자리부터 다시 읽습니다.`}`)}>
                  <rect x={8} y={y - 4} width={96} height={BAR_H + 8} fill="none" pointerEvents="all" />
                  <text x={14} y={y + 14} className={s.t} style={{fontWeight: 600, fontSize: 12.5}}>
                    indexer-{k}
                  </text>
                  <TipMark x={14} y={y + 14} text={`indexer-${k}`} size={12.5} bold anchor="start" dy={3} />
                </g>
                <line x1={X0} y1={y + BAR_H / 2} x2={X1} y2={y + BAR_H / 2} stroke={LINE} strokeWidth={1} />
                <g {...tipProps(`offset 1000~1199를 받아 청킹·임베딩·색인하는 중입니다. 청크 12,000개를 초당 40개씩 임베딩하면 약 300초가 걸립니다. 그동안 다음 poll을 부르지 못합니다.`)}>
                  <rect x={x(st)} y={y} width={x(barEnd) - x(st)} height={BAR_H} rx={4} fill={tint(WORK, 25)} stroke={WORK} strokeWidth={1.3} pointerEvents="all" />
                  <text x={(x(st) + x(barEnd)) / 2} y={y + 14} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                    1000~1199 처리
                  </text>
                </g>
                {!last ? (
                  <g {...tipProps(`${end}초: poll 사이 간격이 max.poll.interval.ms(300초)를 넘었습니다. 컨슈머가 그룹에서 빠지고, 처리를 끝내도 이 partition의 주인이 아니라서 커밋이 거절됩니다.`)}>
                    <line x1={x(end)} y1={y - 6} x2={x(end)} y2={y + BAR_H + 6} stroke={BAD} strokeWidth={1.4} strokeDasharray="3 2" />
                    <path d={`M${x(end) - 5} ${y + 5} l10 10 m0 -10 l-10 10`} stroke={BAD} strokeWidth={2.2} />
                    <rect x={x(end) - 8} y={y - 6} width={16} height={BAR_H + 12} fill="none" pointerEvents="all" />
                    <text x={x(end) + 8} y={y + 2} className={s.ts} style={{fill: BAD, fontSize: 10, fontWeight: 600}}>
                      쫓겨남, 커밋 실패
                    </text>
                  </g>
                ) : (
                  <g {...tipProps('세 번째 컨슈머도 같은 batch를 처리하므로 다시 300초를 넘깁니다. 고치지 않으면 이 반복이 끝나지 않습니다.')}>
                    <rect x={x(barEnd) - 4} y={y - 2} width={18} height={BAR_H + 4} fill="none" pointerEvents="all" />
                    <text x={x(barEnd) - 2} y={y + 15} textAnchor="end" className={s.ts} style={{fill: BAD, fontSize: 13, fontWeight: 700}}>
                      …
                    </text>
                  </g>
                )}
                {!last ? (
                  <g {...tipProps('리밸런스: 그룹이 partition 0을 남은 컨슈머에게 다시 맡깁니다. 넘겨받은 컨슈머는 마지막으로 커밋된 offset 1000부터 읽습니다.')}>
                    <path
                      d={`M${x(end)} ${y + BAR_H + 6} Q${x(end) + 4} ${ROW_Y[k + 1] - 4} ${x(STARTS[k + 1]) + 1} ${ROW_Y[k + 1] - 1}`}
                      fill="none"
                      stroke={MUTED}
                      strokeWidth={1.3}
                      strokeDasharray="3 3"
                      markerEnd="url(#crl-arrow)"
                    />
                  </g>
                ) : null}
              </g>
            );
          })}

          {/* 커밋된 offset */}
          <g {...tipProps('그룹이 partition 0에 대해 기록한 커밋 offset입니다. 세 컨슈머 모두 커밋하기 전에 쫓겨났으므로 900초가 지나도 1000에 머뭅니다. lag도 줄지 않습니다.')}>
            <rect x={8} y={COMMIT_Y - 14} width={W - 16} height={24} fill="none" pointerEvents="all" />
            <text x={14} y={COMMIT_Y + 4} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
              커밋된 offset
            </text>
            <TipMark x={14} y={COMMIT_Y + 4} text="커밋된 offset" size={12} bold anchor="start" dy={3} />
            <line x1={X0} y1={COMMIT_Y} x2={X1} y2={COMMIT_Y} stroke={BAD} strokeWidth={2} />
            {[0, 300, 600, 900].map((t) => (
              <text key={t} x={x(t) + 4} y={COMMIT_Y - 5} className={s.ts} style={{fill: BAD, fontSize: 10}}>
                1000
              </text>
            ))}
          </g>

          {/* 시간축 */}
          <line x1={X0} y1={AXIS_Y} x2={X1} y2={AXIS_Y} stroke={MUTED} strokeWidth={1} />
          {[0, 300, 600, 900].map((t) => (
            <g key={t}>
              <line x1={x(t)} y1={AXIS_Y} x2={x(t)} y2={AXIS_Y + 4} stroke={MUTED} />
              <text x={x(t)} y={AXIS_Y + 17} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {t}초
              </text>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
