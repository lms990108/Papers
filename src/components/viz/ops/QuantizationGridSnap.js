import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 값 0.1234(범위 -0.5~0.5)를 int8(눈금 256개)과 int4(눈금 16개)로 저장하면 가장 가까운 눈금으로 옮겨지고, 그 거리가 오차라는 점을 보여 주는 정적 그림.
// 본문 계산과 같은 값: int8 코드 159, 복원 0.12353, 오차 약 0.00013 / int4 코드 9, 복원 0.1000, 오차 0.0234.
// 수직선은 0.08~0.20만 확대해 그린다(눈금을 눈으로 셀 수 있게). 눈금 위치는 -0.5 + 코드 × 간격으로 계산한다.
// 색: 원래 값 주황(--vb), 복원 값 파랑(--va), 오차 빨강(--vbad).
// 좌표: viewBox 460 x 320. 줄 셋(FP32 y 44, int8 y 112, int4 y 198, 수직선은 y+26), 값 마커 x는 LO~HI 선형 변환.

const W = 460;
const H = 320;
const LO = 0.08;
const HI = 0.2;
const AX0 = 40;
const AX1 = 420;
const V = 0.1234;

const BASE = 'var(--ifm-font-color-base)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const LINE = 'var(--ifm-color-emphasis-400)';
const C_V = 'var(--vb)';
const C_Q = 'var(--va)';
const C_ERR = 'var(--vbad)';

const xOf = (v) => AX0 + ((v - LO) / (HI - LO)) * (AX1 - AX0);
const fmt4 = (x) => x.toFixed(4);
const fmt5 = (x) => x.toFixed(5);

// 범위 [-0.5, 0.5]를 levels개 눈금으로 나눈 격자
function grid(levels) {
  const step = 1 / (levels - 1);
  const code = Math.round((V + 0.5) / step);
  const ticks = [];
  for (let k = 0; k < levels; k++) {
    const v = -0.5 + k * step;
    if (v >= LO - 1e-9 && v <= HI + 1e-9) ticks.push({k, v});
  }
  return {step, code, snapped: -0.5 + code * step, ticks};
}

const G8 = grid(256);
const G4 = grid(16);
const ERR8 = Math.abs(G8.snapped - V);
const ERR4 = Math.abs(G4.snapped - V);

const ROWS = [
  {
    key: 'fp32',
    y: 44,
    label: 'FP32 · 원래 값',
    sub: '값 그대로 저장 (4B)',
    tip: '값을 줄이지 않고 저장한 상태입니다. 눈금이 너무 촘촘해서 0.1234를 사실상 그대로 담습니다.',
  },
  {
    key: 'int8',
    y: 112,
    label: 'int8 · 눈금 256개',
    sub: `간격 ${(1 / 255).toFixed(5)}`,
    tip: '범위 -0.5~0.5를 255칸으로 나눈 눈금입니다. 눈금 간격이 약 0.0039라서 가장 가까운 눈금까지 거리가 최대 0.00196입니다.',
    g: G8,
    err: ERR8,
    shortLabel: `코드 ${G8.code} → 복원 ${fmt5(G8.snapped)}`,
  },
  {
    key: 'int4',
    y: 198,
    label: 'int4 · 눈금 16개',
    sub: `간격 ${(1 / 15).toFixed(3)}`,
    tip: '같은 범위를 15칸으로만 나눈 눈금입니다. 간격이 약 0.067로 int8의 17배라서 가장 가까운 눈금까지 거리가 최대 0.033입니다.',
    g: G4,
    err: ERR4,
    shortLabel: `코드 ${G4.code} → 복원 ${fmt4(G4.snapped)}`,
  },
];

export default function QuantizationGridSnap() {
  const {tipProps, tipLayer} = useSvgTip();
  const vx = xOf(V);
  const ratio = Math.round(ERR4 / 0.00013);

  return (
    <Viz
      title="같은 값 0.1234를 눈금에 옮기면"
      caption="어떤 차원의 값 0.1234(범위 -0.5~0.5)를 저장하는 예입니다. 수직선은 0.08~0.20 구간만 확대해 그렸습니다. 주황 점이 원래 값, 파랑 점이 가장 가까운 눈금으로 옮겨진 복원 값, 빨강 선이 그 차이(오차)입니다. int8의 오차 0.00013은 이 크기로는 점 하나보다 작아서 선으로 보이지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="값 0.1234를 세 방식으로 저장한 모습이다. FP32는 값 그대로다. int8은 눈금이 촘촘해 코드 159, 복원 0.12353이고 오차는 약 0.00013이다. int4는 눈금이 16개뿐이라 코드 9, 복원 0.1000이고 오차는 0.0234로 int8의 약 180배다."
        >
          {ROWS.map((row) => {
            const y = row.y;
            const lineY = y + 26;
            return (
              <g key={row.key}>
                <g {...tipProps(row.tip)}>
                  <text x={14} y={y} className={s.t} style={{fontWeight: 700}}>
                    {row.label}
                  </text>
                  <TipMark x={14} y={y} text={row.label} bold anchor="start" />
                </g>
                <text x={W - 14} y={y} textAnchor="end" className={s.ts}>
                  {row.sub}
                </text>

                {/* 수직선 */}
                <line x1={AX0} y1={lineY} x2={AX1} y2={lineY} stroke={LINE} strokeWidth={1.5} />

                {/* 눈금 */}
                {row.g
                  ? row.g.ticks.map((t) => (
                      <line
                        key={t.k}
                        x1={xOf(t.v)}
                        y1={lineY - (row.key === 'int4' ? 7 : 4)}
                        x2={xOf(t.v)}
                        y2={lineY + (row.key === 'int4' ? 7 : 4)}
                        stroke={MUTED}
                        strokeWidth={row.key === 'int4' ? 1.5 : 1}
                      />
                    ))
                  : null}

                {/* int4 눈금 값 */}
                {row.key === 'int4'
                  ? G4.ticks.map((t) => (
                      <text key={`tv-${t.k}`} x={xOf(t.v)} y={lineY + 22} textAnchor="middle" className={s.ts} style={{fontVariantNumeric: 'tabular-nums'}}>
                        {t.v.toFixed(4)}
                      </text>
                    ))
                  : null}

                {/* 오차선과 복원 점 */}
                {row.g ? (
                  <g {...tipProps(
                    row.key === 'int8'
                      ? `가장 가까운 눈금은 코드 ${G8.code}(0.12353)입니다. 원래 값과의 차이가 약 0.00013이라 이 확대 배율에서도 보이지 않습니다.`
                      : `가장 가까운 눈금은 코드 ${G4.code}(0.1000)입니다. 0.1234에서 0.0234만큼 떨어져 있고, 이 차이가 거리 계산에 섞이는 오차입니다.`
                  )}>
                    <line x1={xOf(V)} y1={lineY} x2={xOf(row.g.snapped)} y2={lineY} stroke={C_ERR} strokeWidth={4} strokeLinecap="round" />
                    <circle cx={xOf(row.g.snapped)} cy={lineY} r={5.5} fill={C_Q} stroke="var(--ifm-background-surface-color)" strokeWidth={1.5} />
                    <rect x={Math.min(xOf(V), xOf(row.g.snapped)) - 6} y={lineY - 10} width={Math.abs(xOf(V) - xOf(row.g.snapped)) + 12} height={20} fill="transparent" pointerEvents="all" />
                  </g>
                ) : null}
              </g>
            );
          })}

          {/* 원래 값: 세 줄에 같은 위치로 */}
          {ROWS.map((row) => (
            <circle key={`v-${row.key}`} cx={vx} cy={row.y + 26} r={4} fill={C_V} stroke="var(--ifm-background-surface-color)" strokeWidth={1.5} pointerEvents="none" />
          ))}
          <g {...tipProps('원래 값 0.1234입니다. 세 줄 모두 같은 위치에 있고, 저장 방식에 따라 이 값이 옮겨 가는 곳이 달라집니다.')}>
            <text x={vx} y={ROWS[0].y + 8} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: C_V}}>
              0.1234
            </text>
            <TipMark x={vx} y={ROWS[0].y + 8} text="0.1234" bold />
          </g>

          {/* 줄 아래 결과 */}
          {ROWS.slice(1).map((row) => (
            <g key={`res-${row.key}`}>
              <g {...tipProps(
                row.key === 'int8'
                  ? '코드는 가장 가까운 눈금의 번호입니다. 복원값은 번호로 눈금 위치를 되살린 값이고, 원래 값과의 차이가 오차입니다.'
                  : '코드는 가장 가까운 눈금의 번호이고 int4는 0~15번뿐입니다. 복원값 0.1000은 원래 값에서 0.0234 떨어져 있습니다.'
              )}>
                <text x={W / 2} y={row.y + (row.key === 'int8' ? 54 : 72)} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                  {`${row.shortLabel}, 오차 ${row.key === 'int8' ? '약 0.00013' : fmt4(row.err)}`}
                </text>
                <TipMark x={W / 2} y={row.y + (row.key === 'int8' ? 54 : 72)} text={`${row.shortLabel}, 오차 ${row.key === 'int8' ? '약 0.00013' : fmt4(row.err)}`} bold />
              </g>
            </g>
          ))}

          <line x1={16} y1={H - 30} x2={W - 16} y2={H - 30} stroke="var(--ifm-color-emphasis-300)" strokeWidth={1} />
          <text x={W / 2} y={H - 10} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            {`눈금이 듬성해지면 오차가 커집니다 (int4가 int8의 약 ${ratio}배)`}
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
