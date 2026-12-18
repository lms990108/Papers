import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 임베딩 서버가 느려진 오전, 앞단(ingest-api)은 정상인데 뒤에서 lag이 쌓이는 모습(정적).
// 숫자(설명용): 유입 시간당 5,000건. indexer 처리량 평소 21,600건/h, 09:00~11:00 1,000건/h.
// lag: 09:00 0 → 11:00 8,000(시간당 4,000씩) → 11:29 0(시간당 16,600씩 감소).
// 경보: lag > 2,000이 15분 지속 → 09:30에 넘고 09:45에 울림.
// 좌표: viewBox 460 x 300. 시간축 x = 56 + (시 − 9) × 128. lag 축 y = 246 − lag × 0.0145.

const W = 460;
const H = 300;
const tx = (h) => 56 + (h - 9) * 128;
const ly = (lag) => 246 - lag * 0.0145;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const PTS = [
  [9, 0],
  [11, 8000],
  [11 + 29 / 60, 0],
  [12, 0],
];

export default function KafkaTroubleshootingHiddenLag() {
  const {tipProps, tipLayer} = useSvgTip();
  const path = PTS.map(([h, l], i) => `${i ? 'L' : 'M'}${tx(h)},${ly(l)}`).join(' ');
  const area = `${path} L${tx(12)},${ly(0)} L${tx(9)},${ly(0)} Z`;

  return (
    <Viz
      title="앞단은 정상인데 뒤에서 쌓이는 lag"
      caption="위: 같은 오전 ingest-api는 계속 200을 돌려주고 오류율도 0입니다. 아래: indexer의 consumer lag은 09:00부터 시간당 4,000건씩 쌓여 11:00에 8,000건이 되고, 임베딩 서버가 살아난 뒤 29분 만에 0으로 돌아옵니다. 경보 규칙(2,000건 초과가 15분 지속)은 09:45에 울립니다. 숫자는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="시간축 9시에서 12시. 위쪽 띠는 ingest-api가 내내 200 OK로 정상이다. 아래 그래프에서 lag은 9시 0건에서 11시 8천 건까지 오르고 11시 29분에 0으로 돌아온다. 2천 건 경보선은 9시 30분에 넘고 경보는 9시 45분에 울린다."
        >
          {/* 위 띠: ingest-api */}
          <g {...tipProps('ingest-api: EAI가 보낸 이벤트를 docs.ingest에 쓰고 200을 돌려줍니다. Kafka가 정상이니 이 오전 내내 오류가 없습니다. 앞단 지표만 보면 장애가 없는 것처럼 보입니다.')}>
            <rect x={tx(9)} y={22} width={tx(12) - tx(9)} height={26} rx={6} fill={tint('var(--vok)', 18)} stroke="var(--vok)" strokeWidth={1.3} pointerEvents="all" />
            <text x={(tx(9) + tx(12)) / 2} y={39} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              ingest-api: 200 OK, 오류율 0%
            </text>
            <TipMark x={(tx(9) + tx(12)) / 2} y={39} text="ingest-api: 200 OK, 오류율 0%" size={11.5} bold dy={3} />
          </g>
          <text x={8} y={39} className={s.ts} style={{fontSize: 10.5}}>
            앞단
          </text>

          {/* 임베딩 장애 구간 */}
          <g {...tipProps('09:00~11:00 임베딩 서버 replica 하나가 죽어 요청 대부분이 429로 돌아옵니다. indexer 처리량이 시간당 21,600건에서 1,000건으로 떨어집니다.')}>
            <rect x={tx(9)} y={60} width={tx(11) - tx(9)} height={ly(0) - 60} fill={tint('var(--vbad)', 7)} pointerEvents="all" />
            <text x={tx(9) + 6} y={74} className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              임베딩 429 · 처리 1,000건/h
            </text>
            <TipMark x={tx(9) + 6} y={74} text="임베딩 429 · 처리 1,000건/h" size={11.5} anchor="start" dy={3} />
          </g>

          {/* 축 */}
          <line x1={tx(9)} y1={ly(0)} x2={tx(12)} y2={ly(0)} stroke={LINE} strokeWidth={1} />
          <line x1={tx(9)} y1={ly(0)} x2={tx(9)} y2={ly(9000)} stroke={LINE} strokeWidth={1} />
          {[0, 4000, 8000].map((v) => (
            <text key={v} x={tx(9) - 5} y={ly(v) + 4} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
              {v.toLocaleString('en-US')}
            </text>
          ))}
          {[9, 10, 11, 12].map((h) => (
            <text key={h} x={tx(h)} y={ly(0) + 16} textAnchor="middle" className={s.ts}>
              {h}:00
            </text>
          ))}
          <text x={8} y={ly(4000)} className={s.ts} style={{fontSize: 10.5}}>
            lag
          </text>

          {/* 경보선 */}
          <g {...tipProps('경보 규칙: sum(kafka_consumergroup_lag{consumergroup="indexer"}) > 2000 이 15분 동안 이어지면 울립니다.')}>
            <line x1={tx(9)} y1={ly(2000)} x2={tx(12)} y2={ly(2000)} stroke="var(--vb)" strokeWidth={1.3} strokeDasharray="5 4" />
            <line x1={tx(9)} y1={ly(2000)} x2={tx(12)} y2={ly(2000)} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
            <text x={tx(12)} y={ly(2000) - 5} textAnchor="end" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 600}}>
              경보선 2,000
            </text>
          </g>

          {/* lag 곡선 */}
          <path d={area} fill={tint('var(--va)', 18)} stroke="none" />
          <path d={path} fill="none" stroke="var(--va)" strokeWidth={2.2} />

          {/* 표시점 */}
          <g {...tipProps('09:45 경보: 09:30에 lag이 2,000건을 넘었고 15분 동안 이어져 울립니다. 이때 lag은 3,000건입니다.')}>
            <circle cx={tx(9.75)} cy={ly(3000)} r={5} fill="var(--vb)" pointerEvents="all" />
            <text x={tx(9.75) - 8} y={ly(3000) - 8} textAnchor="end" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 700}}>
              09:45 경보
            </text>
          </g>
          <g {...tipProps('11:00 임베딩 서버 복구. lag 8,000건. 이 시각 검색에 반영된 변경은 09:24에 들어온 것까지라 1시간 36분 늦습니다.')}>
            <circle cx={tx(11)} cy={ly(8000)} r={5} fill="var(--va)" pointerEvents="all" />
            <text x={tx(11) - 8} y={ly(8000) - 6} textAnchor="end" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
              11:00 lag 8,000 · 반영 96분 늦음
            </text>
            <TipMark x={tx(11) - 8} y={ly(8000) - 6} text="11:00 lag 8,000 · 반영 96분 늦음" size={11.5} bold anchor="end" dy={3} />
          </g>
          <g {...tipProps('11:29 lag 0. 복구 뒤 lag은 처리량 21,600에서 유입 5,000을 뺀 시간당 16,600건씩 줄어 8,000건을 약 29분에 치웁니다.')}>
            <circle cx={tx(11 + 29 / 60)} cy={ly(0)} r={5} fill="var(--vok)" pointerEvents="all" />
            <text x={tx(11 + 29 / 60) + 8} y={ly(0) - 8} className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>
              11:29 따라잡음
            </text>
          </g>

          <text x={W - 8} y={H - 8} textAnchor="end" className={s.ts} style={{fontSize: 10.5, fill: MUTED}}>
            유입 시간당 5,000건 고정
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
