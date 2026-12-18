import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// bulk 500개를 보내 HTTP 200을 받았지만 항목 5개가 실패한 장면(정적).
// 숫자(설명용): 성공 495, 409 1, 429 3, 400 1. HTTP 200만 보고 offset을 커밋하면 429 3 + 400 1 = 4건 유실.
// 색: 성공 초록(--vok), 409 회색, 429 주황(--vb), 400 빨강(--vbad), 흐름 파랑(--va).
// 좌표: viewBox 560 x 310.

const W = 560;
const H = 310;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROWS = [
  {n: '495', label: '200·201 성공', act: '끝', color: 'var(--vok)', tip: '495개는 정상적으로 생성(201)되거나 갱신(200)됐습니다.'},
  {n: '1', label: '409 version 충돌', act: '버려도 됨', color: MUTED, tip: '409: 같거나 더 새 version이 이미 저장돼 있습니다. 옛 이벤트나 중복 이벤트이므로 성공으로 셉니다.'},
  {n: '3', label: '429 거절', act: '다시 보내야 함', color: 'var(--vb)', tip: '429: 그 shard가 있는 노드의 쓰기 대기열이 가득 차 거절했습니다. 잠시 쉬었다 이 3개만 다시 보내면 들어갑니다.'},
  {n: '1', label: '400 매핑 불일치', act: 'dead-letter로', color: 'var(--vbad)', tip: '400: 임베딩이 768차원이라 매핑(1024차원)과 맞지 않습니다. 몇 번을 다시 보내도 실패하므로 이벤트를 docs.ingest.dlq로 보내고 원인을 고칩니다.'},
];

function Arrow({x1, y1, x2, y2, color = 'var(--va)'}) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const a = 7;
  const p1 = `${x2},${y2}`;
  const p2 = `${x2 - a * Math.cos(ang - 0.45)},${y2 - a * Math.sin(ang - 0.45)}`;
  const p3 = `${x2 - a * Math.cos(ang + 0.45)},${y2 - a * Math.sin(ang + 0.45)}`;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.8} />
      <polygon points={`${p1} ${p2} ${p3}`} fill={color} />
    </g>
  );
}

export default function IndexingOpsBulkPartial() {
  const {tipProps, tipLayer} = useSvgTip();
  const PX = 296;
  const PY = 24;
  return (
    <Viz
      title="HTTP 200인데 4건이 사라지는 bulk"
      caption="indexer가 청크 500개를 bulk 한 번에 보냈습니다. ES는 항목마다 따로 처리하고, 일부가 실패해도 HTTP 200과 errors: true를 돌려줍니다. 200만 보고 Kafka offset을 커밋하면 다시 보냈어야 할 429 세 건과 dead-letter로 보냈어야 할 400 한 건이 사라집니다. 숫자는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="흐름 그림. indexer가 청크 500개를 bulk로 보내고 ES가 HTTP 200을 돌려준다. 응답 안에는 성공 495, 409 한 건, 429 세 건, 400 한 건이 있다. 200만 보고 offset을 커밋하면 429와 400 네 건이 유실된다."
        >
          {/* indexer */}
          <g {...tipProps('consumer group indexer의 파드입니다. Kafka에서 이벤트를 읽어 청크로 나누고 임베딩한 뒤 500개씩 묶어 보냅니다.')}>
            <rect x={14} y={96} width={110} height={58} rx={8} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.4} pointerEvents="all" />
            <text x={69} y={120} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              indexer
            </text>
            <TipMark x={69} y={120} text="indexer" bold />
            <text x={69} y={139} textAnchor="middle" className={s.ts}>
              청크 500개
            </text>
          </g>
          <Arrow x1={124} y1={114} x2={170} y2={114} />
          <text x={147} y={106} textAnchor="middle" className={s.ts}>
            _bulk
          </text>

          {/* ES */}
          <g {...tipProps('ES는 bulk 안의 동작을 shard별로 나눠 각각 처리합니다. 하나가 실패해도 나머지는 계속 처리하고, 요청 전체는 HTTP 200으로 끝납니다.')}>
            <rect x={172} y={96} width={90} height={58} rx={8} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.4} pointerEvents="all" />
            <text x={217} y={120} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              ES
            </text>
            <TipMark x={217} y={120} text="ES" bold />
            <text x={217} y={139} textAnchor="middle" className={s.ts}>
              항목별 처리
            </text>
          </g>
          <Arrow x1={262} y1={125} x2={PX - 4} y2={125} />

          {/* 응답 패널 */}
          <g {...tipProps('응답 본문입니다. 맨 위 errors가 true면 실패한 항목이 하나 이상 있다는 뜻이고, items 배열에 보낸 순서대로 항목별 status가 들어 있습니다.')}>
            <rect x={PX} y={PY} width={252} height={204} rx={8} fill="none" stroke={LINE} strokeWidth={1.3} pointerEvents="all" />
            <text x={PX + 12} y={PY + 22} className={s.t} style={{fontWeight: 700}}>
              HTTP 200
            </text>
            <text x={PX + 84} y={PY + 22} className={s.t} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              errors: true
            </text>
            <TipMark x={PX + 84} y={PY + 22} text="errors: true" bold anchor="start" />
          </g>
          {ROWS.map((r, i) => {
            const ry = PY + 38 + i * 40;
            return (
              <g key={r.label} {...tipProps(r.tip)}>
                <rect x={PX + 10} y={ry} width={232} height={32} rx={5} fill={tint(r.color, 14)} stroke={r.color} strokeWidth={1.1} pointerEvents="all" />
                <text x={PX + 36} y={ry + 21} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: r.color}}>
                  {r.n}
                </text>
                <text x={PX + 58} y={ry + 14} className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                  {r.label}
                </text>
                <TipMark x={PX + 58} y={ry + 14} text={r.label} size={11.5} anchor="start" />
                <text x={PX + 58} y={ry + 27} className={s.ts}>
                  → {r.act}
                </text>
              </g>
            );
          })}

          {/* 커밋과 유실 */}
          <Arrow x1={69} y1={154} x2={69} y2={244} color="var(--vbad)" />
          <text x={78} y={204} className={s.ts} style={{fill: 'var(--vbad)'}}>
            200만 보고
          </text>
          <g {...tipProps('Kafka는 커밋한 offset 이후부터만 다시 읽습니다. 이 batch의 이벤트는 처리된 것으로 기록되어, 실패한 4건은 다시 처리될 기회를 잃습니다.')}>
            <rect x={14} y={246} width={250} height={50} rx={8} fill={tint('var(--vbad)', 12)} stroke="var(--vbad)" strokeWidth={1.4} pointerEvents="all" />
            <text x={139} y={267} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              Kafka offset 커밋
            </text>
            <TipMark x={139} y={267} text="Kafka offset 커밋" bold />
            <text x={139} y={286} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              429 3건 + 400 1건 = 4건 유실
            </text>
          </g>

          <g {...tipProps('올바른 순서: 429는 그 항목만 백오프 후 재시도, 400은 dead-letter 토픽으로 보내고, 이 둘이 끝난 뒤에 offset을 커밋합니다.')}>
            <rect x={PX} y={246} width={252} height={50} rx={8} fill={tint('var(--vok)', 10)} stroke="var(--vok)" strokeWidth={1.2} strokeDasharray="5 4" pointerEvents="all" />
            <text x={PX + 126} y={267} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              올바른 순서
            </text>
            <TipMark x={PX + 126} y={267} text="올바른 순서" bold />
            <text x={PX + 126} y={286} textAnchor="middle" className={s.ts}>
              재시도·dead-letter 뒤에 커밋
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
