import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 벡터 필드가 있는 Elasticsearch 인덱스에서 청크 하나가 디스크에 남기는 조각이, 1억 개와 replica를 거치며 얼마가 되는지 보여 주는 정적 그림.
// 본문 규모 계산의 `int8_hnsw` 줄을 그대로 쓴다: 텍스트·메타 1,500B(가정) + 벡터 원본 4,096B + 양자화 사본 1,040B + 그래프 64B = 6,700B,
// 1억 개면 150 + 409.6 + 104 + 6.4 = 670GB, replica 1개 포함 1,340GB, 검색 때 RAM에 올릴 몫은 양자화 사본 + 그래프 = 110.4GB.
// 좌표: viewBox 460 x 296. 행 A(청크 1개) y 0~70, 행 B(1억 개) y 80~190, 행 C(replica 포함) y 200~270.
// 행 A는 바이트 기준(420px = 6,700B), 행 B와 C는 같은 GB 기준(210px = 670GB)을 쓴다.

const W = 460;
const H = 296;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const X0 = 20;
const BAR_W = 420;
const HALF_W = 210; // 670GB

const PARTS = [
  {key: 'text', name: '텍스트·메타', color: 'var(--vc)', b: 1500, gb: 150},
  {key: 'vec', name: '벡터 원본', color: 'var(--va)', b: 4096, gb: 409.6},
  {key: 'quant', name: '양자화 사본', color: 'var(--vb)', b: 1040, gb: 104},
  {key: 'graph', name: '그래프', color: 'var(--vok)', b: 64, gb: 6.4},
];
const TOTAL_B = PARTS.reduce((a, p) => a + p.b, 0); // 6700
const TOTAL_GB = PARTS.reduce((a, p) => a + p.gb, 0); // 670

const fmtN = (n) => n.toLocaleString('en-US');

const TIPS = {
  text: '문서의 텍스트와 메타 필드(역색인, doc values, _source 본문)입니다. 청크당 1,500B는 이 문서가 세운 가정이라 실제 데이터로 재야 합니다.',
  vec: 'dense_vector 원본입니다. 1024차원 × 4B(float) = 4,096B입니다. 양자화를 해도 원본은 디스크에 남습니다.',
  quant: '검색용 양자화 사본입니다. int8이면 1,040B(약 +25%)로 원본 옆에 추가로 저장됩니다. 원본을 대체하지 않습니다.',
  graph: 'HNSW 그래프의 이웃 링크입니다. 벡터당 4 × m B이고 m이 기본 16이라 64B입니다. 원본에 비하면 아주 작습니다.',
};

// 막대 하나를 조각으로 그린다. unit은 데이터 한 단위(B 또는 GB)당 픽셀.
function Stack({x, y, h, unit, field, dashed, tipProps}) {
  let acc = x;
  return (
    <g>
      {PARTS.map((p) => {
        const w = p[field] * unit;
        const x0 = acc;
        acc += w;
        return (
          <g key={p.key} {...tipProps(TIPS[p.key])}>
            <rect
              x={x0}
              y={y}
              width={Math.max(w, 1.5)}
              height={h}
              fill={tint(p.color, dashed ? 16 : 34)}
              stroke={p.color}
              strokeWidth={1.3}
              strokeDasharray={dashed ? '4 3' : undefined}
              pointerEvents="all"
            />
          </g>
        );
      })}
    </g>
  );
}

export default function ElasticsearchDiskStack() {
  const {tipProps, tipLayer} = useSvgTip();

  // 행 A
  const A_Y = 24;
  const A_H = 44;
  const uA = BAR_W / TOTAL_B;
  const aEnd = X0 + BAR_W;
  // 행 B
  const B_Y = 112;
  const B_H = 36;
  const uB = HALF_W / TOTAL_GB;
  const quantX0 = X0 + (150 + 409.6) * uB;
  const bEnd = X0 + HALF_W;
  // 행 C
  const C_Y = 208;
  const C_H = 36;

  return (
    <Viz
      title="청크 하나가 디스크에서 차지하는 조각, 1억 개와 replica를 곱하면"
      caption="Elasticsearch에서 1024차원 벡터를 int8_hnsw로 색인한 경우입니다. 같은 색은 같은 조각이고, 위 줄은 바이트, 아래 두 줄은 1억 개를 곱한 GB입니다. 텍스트·메타 1,500B는 이 문서의 가정입니다. 그래프(녹색)는 폭이 1%도 안 되어 아래 두 줄에서는 거의 보이지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청크 하나는 텍스트와 메타 1,500B, 벡터 원본 4,096B, 양자화 사본 1,040B, 그래프 64B로 모두 6,700B이다. 1억 개를 곱하면 150GB, 409.6GB, 104GB, 6.4GB로 합계 670GB이고, 이 중 검색 때 RAM에 올릴 몫은 양자화 사본과 그래프의 110.4GB이다. replica 1개를 포함하면 디스크가 1,340GB가 된다."
        >
          {/* ---------- 행 A: 청크 1개 ---------- */}
          <g {...tipProps('청크는 RAG에서 문서를 잘라 인덱스에 넣는 한 단위입니다. 이 막대가 청크 하나를 색인했을 때 디스크에 남는 조각의 합 6,700B입니다.')}>
            <text x={X0} y={14} className={s.t} style={{fontWeight: 700}}>청크 1개 (6,700B)</text>
            <TipMark x={X0} y={14} text="청크 1개 (6,700B)" bold anchor="start" />
          </g>
          <Stack
            x={X0}
            y={A_Y}
            h={A_H}
            unit={uA}
            field="b"
            tipProps={tipProps}
          />
          {/* 조각 이름과 바이트: 막대 안 */}
          {(() => {
            let acc = X0;
            return PARTS.map((p) => {
              const w = p.b * uA;
              const cx = acc + w / 2;
              acc += w;
              if (p.key === 'graph') return null;
              const fs = p.key === 'quant' ? 11 : 12;
              return (
                <g key={`la-${p.key}`} pointerEvents="none">
                  <text x={cx} y={A_Y + 19} textAnchor="middle" className={s.t} style={{fontSize: fs, fontWeight: 700}}>
                    {p.name}
                  </text>
                  <text x={cx} y={A_Y + 35} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                    {`${fmtN(p.b)}B`}
                  </text>
                </g>
              );
            });
          })()}
          <g {...tipProps(TIPS.graph)}>
            <text x={aEnd} y={14} textAnchor="end" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>그래프 64B</text>
            <TipMark x={aEnd} y={14} text="그래프 64B" size={11.5} bold anchor="end" />
            <line x1={aEnd - 2} y1={18} x2={aEnd - 2} y2={A_Y} stroke="var(--vok)" strokeWidth={1.2} />
          </g>

          {/* 곱하기 1억 */}
          <g {...tipProps('청크가 1억 개라고 가정합니다. 위 줄의 바이트에 1억을 곱하면 아래 줄의 GB가 됩니다(GB는 10^9B).')}>
            <line x1={X0 + 24} y1={A_Y + A_H + 6} x2={X0 + 24} y2={B_Y - 22} stroke={MUTED} strokeWidth={1.6} />
            <polygon points={`${X0 + 24},${B_Y - 18} ${X0 + 20},${B_Y - 26} ${X0 + 28},${B_Y - 26}`} fill={MUTED} />
            <text x={X0 + 36} y={B_Y - 25} className={s.t} style={{fontWeight: 700}}>× 1억 개</text>
            <TipMark x={X0 + 36} y={B_Y - 25} text="× 1억 개" bold anchor="start" />
          </g>

          {/* ---------- 행 B: 1억 개, 1벌 ---------- */}
          <Stack
            x={X0}
            y={B_Y}
            h={B_H}
            unit={uB}
            field="gb"
            tipProps={tipProps}
          />
          {(() => {
            let acc = X0;
            return PARTS.map((p) => {
              const w = p.gb * uB;
              const cx = acc + w / 2;
              acc += w;
              if (p.key === 'graph' || p.key === 'quant') return null;
              return (
                <text key={`lb-${p.key}`} x={cx} y={B_Y + 22} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600, pointerEvents: 'none'}}>
                  {`${p.gb}GB`}
                </text>
              );
            });
          })()}

          {/* 양자화 사본 라벨(막대 아래) */}
          <g {...tipProps(TIPS.quant)}>
            <line x1={quantX0 + (104 * uB) / 2} y1={B_Y + B_H} x2={quantX0 + (104 * uB) / 2} y2={B_Y + B_H + 6} stroke="var(--vb)" strokeWidth={1.2} />
            <text x={bEnd} y={B_Y + B_H + 18} textAnchor="end" className={s.ts} style={{fill: 'var(--vb)', fontWeight: 700}}>양자화 사본 104GB</text>
            <TipMark x={bEnd} y={B_Y + B_H + 18} text="양자화 사본 104GB" size={11.5} bold anchor="end" />
          </g>

          {/* RAM에 올릴 몫: 양자화 사본 + 그래프 */}
          <g {...tipProps('Elasticsearch는 벡터를 JVM heap이 아니라 OS page cache에 올립니다. 양자화하면 검색 때 양자화 사본과 그래프가 RAM에 있어야 하고(104 + 6.4 = 110.4GB), 원본 409.6GB는 rescore 때만 읽습니다. 모자라면 오류 없이 느려집니다.')}>
            <path d={`M${quantX0} ${B_Y - 4} L${quantX0} ${B_Y - 9} L${bEnd} ${B_Y - 9} L${bEnd} ${B_Y - 4}`} fill="none" stroke="var(--vb)" strokeWidth={1.4} />
            <text x={bEnd + 8} y={B_Y - 5} className={s.ts} style={{fill: 'var(--vb)', fontWeight: 700}}>검색 때 RAM에 올릴 몫 110.4GB</text>
            <TipMark x={bEnd + 8} y={B_Y - 5} text="검색 때 RAM에 올릴 몫 110.4GB" size={11.5} bold anchor="start" />
          </g>

          {/* 합계 */}
          <g {...tipProps('텍스트 150GB + 벡터 원본 409.6GB + 양자화 사본 104GB + 그래프 6.4GB = 670GB입니다. replica와 merge 여유는 아직 포함하지 않았습니다.')}>
            <text x={bEnd + 8} y={B_Y + 22} className={s.t} style={{fontWeight: 700}}>1벌 합계 670GB</text>
            <TipMark x={bEnd + 8} y={B_Y + 22} text="1벌 합계 670GB" bold anchor="start" />
          </g>

          <text x={X0} y={B_Y + B_H + 36} className={s.ts}>벡터 원본이 가장 큽니다. 양자화 사본은 원본 옆에 더해집니다.</text>

          {/* ---------- 행 C: replica 포함 ---------- */}
          <g {...tipProps('replica는 shard 전체의 복사본입니다. index.number_of_replicas 기본값이 1이라 디스크가 기본으로 2배입니다.')}>
            <text x={X0} y={C_Y - 8} className={s.t} style={{fontWeight: 700}}>replica 1개 포함 (기본 설정)</text>
            <TipMark x={X0} y={C_Y - 8} text="replica 1개 포함 (기본 설정)" bold anchor="start" />
          </g>
          <g {...tipProps('디스크 합계입니다. 670GB를 primary와 replica 두 벌로 두면 1,340GB입니다. 여기에 merge 임시 공간과 디스크 경보 여유가 더 필요합니다.')}>
            <text x={aEnd} y={C_Y - 8} textAnchor="end" className={s.t} style={{fontWeight: 700}}>합계 1,340GB</text>
            <TipMark x={aEnd} y={C_Y - 8} text="합계 1,340GB" bold anchor="end" />
          </g>
          <Stack x={X0} y={C_Y} h={C_H} unit={uB} field="gb" tipProps={tipProps} />
          <Stack x={X0 + HALF_W} y={C_Y} h={C_H} unit={uB} field="gb" dashed tipProps={tipProps} />
          <g pointerEvents="none">
            <text x={X0 + HALF_W / 2} y={C_Y + 22} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600}}>primary 670GB</text>
            <text x={X0 + HALF_W + HALF_W / 2} y={C_Y + 22} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600}}>replica 670GB</text>
          </g>

          <g {...tipProps('merge 중에는 옛 segment와 새 segment가 함께 있어 디스크가 일시적으로 늘어납니다. 디스크 사용률이 85%를 넘으면 새 replica 할당이 멈추고 95%에서 인덱스가 읽기 전용이 됩니다.')}>
            <text x={X0} y={C_Y + C_H + 22} className={s.ts}>실제 디스크는 여기에 merge 임시 공간과 디스크 경보(85% 아래) 여유를 더 잡아야 합니다.</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
