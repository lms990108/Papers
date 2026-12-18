import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// size 10 검색 하나가 coordinating node(es-1)에서 shard 3개로 퍼졌다 모이는 query then fetch.
// 파랑(--va): query 단계(내려가는 질의, 올라오는 ID·점수 10쌍씩). 주황(--vb): fetch 단계(뽑힌 4·3·3개의 본문).
// 숫자: shard마다 청크 약 33만 개, query 단계 합계 30쌍, 병합 후 상위 10개 = shard 0에서 4, shard 1에서 3, shard 2에서 3.
// 좌표: viewBox 460 x 420.

const W = 460;
const H = 420;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COORD = {x: 12, y: 76, w: 436, h: 96};
const SHARD_Y = 296;
const SHARD_W = 132;
const SHARD_H = 64;
const SHARDS = [
  {x: 12, name: 'shard 0', where: 'es-1 · replica', fetch: 4, tip: 'shard 0: primary는 es-0, replica는 es-1에 있습니다. adaptive replica selection이 최근 응답이 빠른 es-1의 replica를 골랐습니다. 사본 중 하나만 검색에 쓰입니다.'},
  {x: 164, name: 'shard 1', where: 'es-1 · primary', fetch: 3, tip: 'shard 1: primary가 es-1에 있어 coordinating node 자신이 이 shard를 검색합니다. 네트워크를 건너지 않습니다.'},
  {x: 316, name: 'shard 2', where: 'es-2 · primary', fetch: 3, tip: 'shard 2: es-2의 primary가 골라졌습니다. replica는 es-0에 있지만 이번 검색에는 쓰이지 않습니다.'},
];

const TOP = COORD.y + COORD.h;

export default function ArchitectureQueryThenFetch() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="size 10 검색 하나의 query then fetch"
      caption="파랑은 query 단계입니다. 각 shard가 자기 청크 중 상위 10개의 ID와 점수만 돌려줘 coordinating node에 30쌍이 모입니다. 병합해서 고른 10개에 대해서만 주황 fetch 단계가 본문을 가져옵니다. 숫자는 설명용 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="맨 위 agent-api가 그 아래 coordinating node es-1에 검색을 보낸다. 아래에 shard 0, 1, 2가 있다. 파란 화살표로 질의가 각 shard로 내려가고 ID와 점수 10쌍씩이 올라온다. 병합 후 주황 화살표로 shard 0에서 4개, shard 1과 2에서 3개씩 본문을 가져온다. 마지막에 10개를 agent-api에 돌려준다."
        >
          <defs>
            <marker id="es-qtf-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--va)" />
            </marker>
            <marker id="es-qtf-b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--vb)" />
            </marker>
            <marker id="es-qtf-m" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={MUTED} />
            </marker>
          </defs>

          {/* agent-api */}
          <g {...tipProps('agent-api: alias docs로 size 10 검색을 보냅니다. 쿠버네티스 Service가 세 노드 중 하나로 보내고, 이번에는 es-1이 받았습니다.')}>
            <rect x={12} y={8} width={104} height={40} rx={6} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.2} />
            <text x={64} y={33} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              agent-api
            </text>
            <TipMark x={64} y={33} text="agent-api" bold />
          </g>
          <line x1={150} y1={30} x2={150} y2={COORD.y - 4} stroke={MUTED} strokeWidth={1.4} markerEnd="url(#es-qtf-m)" />
          <line x1={118} y1={28} x2={150} y2={28} stroke={MUTED} strokeWidth={1.4} />
          <text x={158} y={56} className={s.ts}>검색 요청</text>
          <line x1={236} y1={COORD.y - 4} x2={236} y2={40} stroke={MUTED} strokeWidth={1.4} strokeDasharray="4 3" />
          <line x1={236} y1={40} x2={120} y2={40} stroke={MUTED} strokeWidth={1.4} strokeDasharray="4 3" markerEnd="url(#es-qtf-m)" />
          <text x={244} y={56} className={s.ts}>⑤ 결과 10개</text>

          {/* coordinating node */}
          <g {...tipProps('coordinating node: 요청을 받은 노드가 이 일을 맡습니다. 역할과 상관없이 어느 노드든 coordinating node가 될 수 있습니다. 클러스터 상태를 보고 alias docs가 docs-v1을, docs-v1이 shard 0, 1, 2를 가진다는 것을 압니다.')}>
            <rect x={COORD.x} y={COORD.y} width={COORD.w} height={COORD.h} rx={8} fill={tint('var(--vc)', 8)} stroke="var(--vc)" strokeWidth={1.4} pointerEvents="all" />
            <text x={COORD.x + 12} y={COORD.y + 22} className={s.t} style={{fontWeight: 700}}>
              es-1 (coordinating node)
            </text>
            <TipMark x={COORD.x + 12} y={COORD.y + 22} text="es-1 (coordinating node)" bold anchor="start" />
          </g>
          <text x={COORD.x + 12} y={COORD.y + 44} className={s.ts}>
            ① docs → docs-v1, shard마다 사본 하나 고르기
          </text>
          <g {...tipProps('병합: 30쌍을 점수순으로 정렬해 상위 10개를 고릅니다. 이 예에서는 shard 0에서 4개, shard 1과 shard 2에서 3개씩 뽑혔습니다. 나머지 20개는 본문을 읽지 않고 버립니다.')}>
            <rect x={COORD.x + 8} y={COORD.y + 54} width={COORD.w - 16} height={22} fill="transparent" pointerEvents="all" />
            <text x={COORD.x + 12} y={COORD.y + 68} className={s.ts} style={{fill: 'var(--va)', fontWeight: 600}}>
              ③ 30쌍 정렬 → 상위 10개 (4 + 3 + 3)
            </text>
            <TipMark x={COORD.x + 12} y={COORD.y + 68} text="③ 30쌍 정렬 → 상위 10개 (4 + 3 + 3)" size={11} anchor="start" />
          </g>
          <text x={COORD.x + 12} y={COORD.y + 90} className={s.ts} style={{fill: 'var(--vb)', fontWeight: 600}}>
            ⑤ 본문 붙은 10개를 순서대로 응답
          </text>

          {/* 화살표: shard마다 query 왕복과 fetch 왕복 */}
          {SHARDS.map((sh) => {
            const cx = sh.x + SHARD_W / 2;
            const y0 = TOP + 4;
            const y1 = SHARD_Y - 4;
            return (
              <g key={sh.name}>
                <g {...tipProps(`② query 단계: ${sh.name}이(가) 자기 청크 약 33만 개에 질의를 실행하고 점수 상위 10개의 문서 ID와 점수만 돌려줍니다. 본문은 보내지 않습니다.`)}>
                  <line x1={cx - 40} y1={y0} x2={cx - 40} y2={y1} stroke="var(--va)" strokeWidth={1.6} markerEnd="url(#es-qtf-a)" />
                  <line x1={cx - 26} y1={y1} x2={cx - 26} y2={y0} stroke="var(--va)" strokeWidth={1.6} strokeDasharray="4 3" markerEnd="url(#es-qtf-a)" />
                  <rect x={cx - 48} y={y0} width={30} height={y1 - y0} fill="transparent" pointerEvents="all" />
                  <text x={cx} y={(y0 + y1) / 2 - 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--va)', fontWeight: 600}}>
                    10쌍
                  </text>
                </g>
                <g {...tipProps(`④ fetch 단계: 병합에서 뽑힌 ${sh.fetch}개가 이 shard에 있으므로 그 ${sh.fetch}개의 본문(_source)과 하이라이트만 가져옵니다.`)}>
                  <line x1={cx + 26} y1={y0} x2={cx + 26} y2={y1} stroke="var(--vb)" strokeWidth={1.6} markerEnd="url(#es-qtf-b)" />
                  <line x1={cx + 40} y1={y1} x2={cx + 40} y2={y0} stroke="var(--vb)" strokeWidth={1.6} strokeDasharray="4 3" markerEnd="url(#es-qtf-b)" />
                  <rect x={cx + 18} y={y0} width={30} height={y1 - y0} fill="transparent" pointerEvents="all" />
                  <text x={cx} y={(y0 + y1) / 2 + 16} textAnchor="middle" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 600}}>
                    본문 {sh.fetch}
                  </text>
                </g>
              </g>
            );
          })}
          <text x={SHARDS[0].x + SHARD_W / 2 - 50} y={TOP + 22} textAnchor="middle" className={s.ts} style={{fill: 'var(--va)', fontWeight: 700}}>
            ②
          </text>
          <text x={SHARDS[0].x + SHARD_W / 2 + 50} y={TOP + 22} textAnchor="middle" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 700}}>
            ④
          </text>

          {/* shard */}
          {SHARDS.map((sh) => (
            <g key={`b-${sh.name}`} {...tipProps(sh.tip)}>
              <rect x={sh.x} y={SHARD_Y} width={SHARD_W} height={SHARD_H} rx={6} fill={tint('var(--va)', 14)} stroke="var(--va)" strokeWidth={1.3} />
              <text x={sh.x + SHARD_W / 2} y={SHARD_Y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                {sh.name}
              </text>
              <TipMark x={sh.x + SHARD_W / 2} y={SHARD_Y + 22} text={sh.name} bold />
              <text x={sh.x + SHARD_W / 2} y={SHARD_Y + 39} textAnchor="middle" className={s.ts}>
                {sh.where}
              </text>
              <text x={sh.x + SHARD_W / 2} y={SHARD_Y + 54} textAnchor="middle" className={s.ts}>
                청크 약 33만
              </text>
            </g>
          ))}

          {/* 범례 */}
          <line x1={0} y1={374} x2={W} y2={374} stroke={LINE} strokeWidth={0.6} />
          <line x1={14} y1={392} x2={40} y2={392} stroke="var(--va)" strokeWidth={1.6} />
          <text x={46} y={396} className={s.ts}>query 단계: ID·점수만 (합계 30쌍)</text>
          <line x1={250} y1={392} x2={276} y2={392} stroke="var(--vb)" strokeWidth={1.6} />
          <text x={282} y={396} className={s.ts}>fetch 단계: 본문 10개</text>
          <text x={14} y={414} className={s.ts}>실선: 보내는 요청, 점선: 돌아오는 응답</text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
