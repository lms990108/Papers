import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 같은 1억 개(1024차원 FP32)를 알고리즘별로 담을 때 RAM과 SSD에 무엇이 얼마나 필요한지를 막대로 비교하는 정적 그림.
// 숫자는 본문 계산을 그대로 쓴다: FLAT 409.6GB, IVF-Flat 414.7GB, HNSW(M=16) 422.4GB, IVF-PQ 7.2~13.6GB(조각 64~128개), DiskANN류 RAM 51.2GB + SSD 약 432GB.
// 좌표: viewBox 460 x 372. 범례 y 14, 기준선 라벨 y 38, 행 5개(높이 62) y 50부터, 막대 x 96부터 0.58px/GB.

const W = 460;
const H = 372;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CS = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BX = 96;
const PX = 0.58; // px per GB
const ROW_Y0 = 50;
const ROW_H = 62;
const RAM_H = 16;
const SSD_H = 12;
const REF = 409.6;

const ROWS = [
  {
    name: 'FLAT',
    ram: 409.6,
    ramText: '409.6GB',
    note: '전부 비교. 정확하지만 질의 하나에 곱셈 약 1,024억 번',
    nameTip: 'FLAT은 인덱스 없이 벡터를 그대로 두고 질문마다 1억 개를 전부 비교하는 방식입니다. 정확하지만 질의 하나에 곱셈이 1억 × 1024 = 약 1,024억 번 듭니다.',
    ramTip: 'RAM에 원본 벡터가 통째로 있어야 합니다. 1억 × 1024 × 4B = 409.6GB입니다.',
  },
  {
    name: 'IVF-Flat',
    ram: 414.7,
    ramText: '414.7GB',
    note: '가까운 군집만 훑음. 원본을 그대로 담아 FLAT과 비슷',
    nameTip: 'IVF는 벡터를 군집으로 나눠 두고 질문과 가까운 군집만 훑습니다. Flat은 군집 안 벡터를 압축하지 않고 원본 그대로 담는다는 뜻입니다.',
    ramTip: '원본 409.6GB에 ID 0.8GB, 군집 중심 2^20개 약 4.3GB를 더한 약 414.7GB입니다. 원본을 그대로 담아서 FLAT과 거의 같습니다.',
  },
  {
    name: 'HNSW',
    ram: 422.4,
    ramText: '422.4GB (M=16)',
    note: '지연이 가장 낮은 편. 원본 전체가 RAM에 올라가야 함',
    nameTip: 'HNSW는 가까운 벡터끼리 이은 그래프를 따라 걷는 방식입니다. 질의가 빠르고 recall을 높게 맞추기 쉽습니다.',
    ramTip: '벡터당 1024 × 4 + 16 × 2 × 4 = 4,224B이고 1억 개면 422.4GB입니다. 원본 위에 그래프 링크가 13GB쯤 더해집니다.',
  },
  {
    name: 'IVF-PQ',
    ram: 7.2,
    ramMax: 13.6,
    ramText: '7.2~13.6GB',
    ssd: 409.6,
    ssdDashed: true,
    ssdText: '원본 (rescoring용, 선택)',
    note: 'RAM이 가장 작음. 거리가 근사값이라 recall이 떨어짐',
    nameTip: 'IVF-PQ는 군집으로 나누고 벡터를 PQ 코드로 압축해 담습니다. 1024차원 4,096B가 코드 64B로 줄어듭니다.',
    ramTip: '코드 64B + ID 8B = 72B를 1억 개 곱한 7.2GB입니다. 조각을 128개로 하면 13.6GB입니다. 한 대에 올라가는 크기지만 거리가 근사값이라 recall이 떨어집니다.',
    ssdTip: 'rescoring은 후보를 원본 벡터로 다시 계산하는 일입니다. 원본을 SSD에 두고 쓸 수 있어서 점선으로 그렸습니다.',
  },
  {
    name: 'DiskANN류',
    ram: 51.2,
    ramText: '51.2GB',
    ssd: 432,
    ssdText: '원본 + 그래프 약 432GB',
    note: 'RAM에는 압축 코드만, 원본과 그래프는 SSD (NVMe 필요)',
    nameTip: 'DiskANN은 SSD에 두는 것을 전제로 설계한 그래프 인덱스입니다. 압축 벡터는 RAM, 원본과 그래프는 SSD에 둡니다.',
    ramTip: 'RAM에 두는 PQ 코드입니다. Milvus 기본 비율 0.125로 원본 409.6GB × 0.125 = 51.2GB입니다.',
    ssdTip: '원본 409.6GB와 그래프 링크를 합친 약 432GB입니다(노드당 약 4,324B로 계산한 추정). SSD에 두므로 RAM을 쓰지 않습니다.',
  },
];

const LEG_RAM_TIP = 'RAM은 서버 메모리입니다. 질의 중에 빠르게 읽을 수 있어야 하는 데이터가 여기에 올라갑니다.';
const LEG_SSD_TIP = 'SSD는 RAM보다 훨씬 느리지만 값이 싸고 큽니다. 랜덤 읽기 하나에 수백 μs가 걸립니다.';
const REF_TIP = '원본 벡터 전체의 크기입니다. 1억 × 1024 × 4B = 409.6GB입니다. 이 선까지 올라오는 막대는 원본을 통째로 RAM에 올리는 방식입니다.';

export default function AnnAlgoRamBars() {
  const {tipProps, tipLayer} = useSvgTip();
  const refX = BX + REF * PX;

  return (
    <Viz
      title="같은 1억 개를 담는 데 필요한 RAM이 알고리즘마다 이렇게 다르다"
      caption="청크 1억 개, 1024차원 FP32(원본 409.6GB) 기준이고 숫자는 이 문서의 계산입니다. 파란 막대는 RAM에 두는 양, 회색 막대는 SSD에 두는 양입니다. 점선은 원본 크기이고, RAM이 작은 쪽은 recall이나 읽기 속도로 대가를 냅니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="청크 1억 개 1024차원 기준 RAM 필요량 막대 그림이다. FLAT은 RAM 409.6GB, IVF-Flat은 414.7GB, HNSW는 422.4GB로 원본 크기 근처이고, IVF-PQ는 7.2에서 13.6GB로 가장 작고 원본을 SSD에 둘 수 있다. DiskANN류는 RAM 51.2GB이고 SSD에 약 432GB를 둔다."
        >
          {/* 범례 */}
          <g {...tipProps(LEG_RAM_TIP)}>
            <rect x={BX} y={6} width={12} height={12} rx={2} fill={tint(CA, 40)} stroke={CA} strokeWidth={1.4} />
            <text x={BX + 17} y={16} className={s.ts} style={{fill: BASE, fontWeight: 600}}>RAM에 둠</text>
            <TipMark x={BX + 17} y={16} text="RAM에 둠" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps(LEG_SSD_TIP)}>
            <rect x={BX + 90} y={6} width={12} height={12} rx={2} fill={tint(CS, 30)} stroke={CS} strokeWidth={1.4} />
            <text x={BX + 107} y={16} className={s.ts} style={{fill: BASE, fontWeight: 600}}>SSD에 둠</text>
            <TipMark x={BX + 107} y={16} text="SSD에 둠" size={11.5} bold anchor="start" />
          </g>

          {/* 원본 크기 기준선 */}
          <g {...tipProps(REF_TIP)}>
            <text x={refX} y={38} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>원본 409.6GB</text>
            <TipMark x={refX} y={38} text="원본 409.6GB" size={11.5} bold />
            {ROWS.map((r, i) => (
              <line key={r.name} x1={refX} y1={ROW_Y0 + i * ROW_H} x2={refX} y2={ROW_Y0 + i * ROW_H + 40} stroke="var(--vbad)" strokeWidth={1.2} strokeDasharray="4 3" />
            ))}
          </g>

          {ROWS.map((r, i) => {
            const y0 = ROW_Y0 + i * ROW_H;
            const ramW = r.ram * PX;
            const ramMaxW = (r.ramMax || r.ram) * PX;
            const ramBarY = y0 + 4;
            const ssdBarY = ramBarY + RAM_H + 4;
            const valueX = BX + ramMaxW + 6;
            return (
              <g key={r.name}>
                {i > 0 ? <line x1={8} y1={y0 - 4} x2={W - 8} y2={y0 - 4} stroke={LINE} strokeWidth={1} /> : null}

                <g {...tipProps(r.nameTip)}>
                  <text x={8} y={ramBarY + 12} className={s.t} style={{fontWeight: 700}}>{r.name}</text>
                  <TipMark x={8} y={ramBarY + 12} text={r.name} bold anchor="start" />
                </g>

                {/* RAM 막대 */}
                <g {...tipProps(r.ramTip)}>
                  <rect x={BX} y={ramBarY} width={ramW} height={RAM_H} rx={3} fill={tint(CA, 40)} stroke={CA} strokeWidth={1.4} />
                  {r.ramMax ? (
                    <rect x={BX + ramW} y={ramBarY} width={ramMaxW - ramW} height={RAM_H} rx={3} fill={tint(CA, 14)} stroke={CA} strokeWidth={1.2} strokeDasharray="3 2" />
                  ) : null}
                  <rect x={BX} y={ramBarY - 2} width={Math.max(ramMaxW, 24) + 4} height={RAM_H + 4} fill="transparent" />
                  <text x={valueX} y={ramBarY + 12} className={s.ts} style={{fill: BASE, fontWeight: 600}}>{r.ramText}</text>
                  <TipMark x={valueX} y={ramBarY + 12} text={r.ramText} size={11.5} bold anchor="start" />
                </g>

                {/* SSD 막대 */}
                {r.ssd ? (
                  <g {...tipProps(r.ssdTip)}>
                    <rect
                      x={BX}
                      y={ssdBarY}
                      width={r.ssd * PX}
                      height={SSD_H}
                      rx={3}
                      fill={r.ssdDashed ? 'none' : tint(CS, 30)}
                      stroke={CS}
                      strokeWidth={1.2}
                      strokeDasharray={r.ssdDashed ? '4 3' : undefined}
                      pointerEvents="all"
                    />
                    <text x={BX + r.ssd * PX - 5} y={ssdBarY + 9.5} textAnchor="end" className={s.ts} style={{fill: BASE, fontSize: 10.5}}>{r.ssdText}</text>
                  </g>
                ) : null}

                <text x={BX} y={y0 + 54} className={s.ts}>{r.note}</text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
