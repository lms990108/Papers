import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// primary shard 3개인 docs-v1에서 501번째 페이지(10개씩)를 읽는 두 방법.
// 왼쪽 from 5000, size 10: shard마다 상위 5,010개 → coordinating node가 15,030쌍 정렬 → 10개 사용.
// 오른쪽 search_after, size 10: shard마다 "마지막 sort 값 다음" 10개 → 30쌍 정렬 → 10개 사용.
// 아래 막대는 정렬하는 쌍의 수(15,030 대 30)를 같은 축에 그린다.
// 색: from/size 주황(--vb), search_after 파랑(--va).
// 좌표: viewBox 460 x 320.

const W = 460;
const H = 320;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SIDES = [
  {
    x: 12,
    color: 'var(--vb)',
    title: 'from: 5000, size: 10',
    per: '5,010',
    pairs: 15030,
    pairsLabel: '15,030쌍',
    coordTip: 'coordinating node: shard 3개에서 5,010쌍씩 15,030쌍을 받아 점수순으로 정렬한 뒤 5,001~5,010번째 10개만 씁니다. 나머지 15,020쌍은 버립니다.',
    shardTip: 'from + size = 5,010: shard는 자기가 전체에서 몇 등인지 모르므로 앞 페이지 5,000개까지 포함한 상위 5,010개를 모두 보내야 합니다.',
  },
  {
    x: 240,
    color: 'var(--va)',
    title: 'search_after, size: 10',
    per: '10',
    pairs: 30,
    pairsLabel: '30쌍',
    coordTip: 'coordinating node: 30쌍만 정렬해서 10개를 씁니다. 몇 번째 페이지든 일의 양이 같습니다.',
    shardTip: 'search_after: 앞 페이지 마지막 결과의 sort 값을 넘기면 각 shard는 그 값 다음부터 10개만 찾아 보냅니다.',
  },
];

const BOX_W = 208;
const SH_W = 60;
const SH_Y = 168;
const COORD_Y = 52;
const BAR_Y = 262;
const BAR_MAX = 200;

export default function QueryDslDeepPaging() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="501번째 페이지를 읽는 두 방법"
      caption="docs-v1(primary shard 3개)에서 10개씩 넘기는 목록의 501번째 페이지를 읽습니다. 왼쪽 from/size는 각 shard가 앞 페이지까지 5,010개를 보내야 하고, 오른쪽 search_after는 각 shard가 10개만 보냅니다. 아래 막대는 coordinating node가 정렬하는 쌍의 수를 같은 축에 그린 것입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="두 열 비교. 왼쪽 from 5000 size 10: shard 세 개가 각각 5,010쌍을 보내 coordinating node가 15,030쌍을 정렬한다. 오른쪽 search_after size 10: shard 세 개가 각각 10쌍을 보내 30쌍을 정렬한다. 아래 막대는 15,030이 가득 찬 막대이고 30은 거의 보이지 않는 가는 막대다."
        >
          <defs>
            {SIDES.map((sd, i) => (
              <marker key={i} id={`es-page-arrow-${i}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={sd.color} />
              </marker>
            ))}
          </defs>
          {SIDES.map((sd, i) => {
            const shardXs = [0, 1, 2].map((k) => sd.x + 4 + k * (SH_W + 14));
            const barW = Math.max(2, (sd.pairs / 15030) * BAR_MAX);
            return (
              <g key={sd.title}>
                <text x={sd.x + BOX_W / 2} y={20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 12.5}}>
                  {sd.title}
                </text>
                <g {...tipProps(sd.coordTip)}>
                  <rect x={sd.x} y={COORD_Y - 18} width={BOX_W} height={40} rx={6} fill={tint(sd.color, 12)} stroke={sd.color} strokeWidth={1.3} />
                  <text x={sd.x + BOX_W / 2} y={COORD_Y - 1} textAnchor="middle" className={s.ts}>
                    coordinating node
                  </text>
                  <text x={sd.x + BOX_W / 2} y={COORD_Y + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                    {sd.pairsLabel} 정렬 → 10개 사용
                  </text>
                  <TipMark x={sd.x + BOX_W / 2} y={COORD_Y + 15} text={`${sd.pairsLabel} 정렬 → 10개 사용`} size={12.5} bold />
                </g>
                {shardXs.map((sx, k) => (
                  <g key={k} {...tipProps(sd.shardTip)}>
                    <line x1={sx + SH_W / 2} y1={SH_Y - 2} x2={sx + SH_W / 2} y2={COORD_Y + 26} stroke={sd.color} strokeWidth={i === 0 ? 4 : 1.4} markerEnd={`url(#es-page-arrow-${i})`} />
                    <rect x={sx + SH_W / 2 - 26} y={(SH_Y + COORD_Y) / 2 - 2} width={52} height={18} rx={4} fill={SURF} stroke="none" />
                    <text x={sx + SH_W / 2} y={(SH_Y + COORD_Y) / 2 + 11} textAnchor="middle" className={s.ts} style={{fill: sd.color, fontWeight: 700}}>
                      {sd.per}
                    </text>
                    <rect x={sx} y={SH_Y} width={SH_W} height={40} rx={5} fill={tint(MUTED, 6)} stroke={MUTED} strokeWidth={1.1} />
                    <text x={sx + SH_W / 2} y={SH_Y + 24} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                      shard {k}
                    </text>
                  </g>
                ))}
                <text x={sd.x + BOX_W / 2} y={SH_Y + 60} textAnchor="middle" className={s.ts}>
                  shard마다 보내는 ID·점수 쌍: {sd.per}
                </text>
                {/* 정렬 쌍 막대 */}
                <rect x={sd.x} y={BAR_Y} width={BAR_MAX} height={16} rx={3} fill={tint(MUTED, 5)} stroke={LINE} />
                <rect x={sd.x} y={BAR_Y} width={barW} height={16} rx={3} fill={tint(sd.color, 45)} stroke={sd.color} />
                <text x={sd.x} y={BAR_Y + 34} className={s.ts}>
                  정렬하는 쌍 {sd.pairsLabel}
                </text>
              </g>
            );
          })}
          <line x1={228} y1={8} x2={228} y2={H - 30} stroke={LINE} strokeWidth={1} />
          <text x={12} y={H - 6} className={s.ts}>
            from + size가 10,000을 넘으면 요청 자체가 거절됩니다(index.max_result_window)
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
