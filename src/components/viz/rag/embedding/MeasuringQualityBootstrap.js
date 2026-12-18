import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 대응 부트스트랩 과정을 질문 6개로 보여 주는 정적 그림.
// 위: 질문 6개의 RR(모델 A, 모델 B)과 차이 d = A − B. d = [+0.5, 0, −0.5, +1, 0, 0], 평균 +0.167.
// 가운데: 6개를 복원 추출한 표본 세 개와 각 평균(+0.33, −0.08, +0.25).
// 아래: 가능한 6^6 = 46,656가지 뽑기의 평균 분포(정확한 확률, %). 2.5% 지점 −0.167, 97.5% 지점 +0.583.
// 좌표: viewBox 600 x 450.

const W = 600;
const H = 450;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const QS = [
  {id: 'q1', a: '1', b: '0.5', d: 0.5},
  {id: 'q2', a: '1', b: '1', d: 0},
  {id: 'q3', a: '0.5', b: '1', d: -0.5},
  {id: 'q4', a: '1', b: '0', d: 1},
  {id: 'q5', a: '0.33', b: '0.33', d: 0},
  {id: 'q6', a: '0', b: '0', d: 0},
];
const dOf = Object.fromEntries(QS.map((q) => [q.id, q.d]));
const SAMPLES = [
  ['q4', 'q4', 'q2', 'q1', 'q6', 'q3'],
  ['q3', 'q5', 'q2', 'q3', 'q6', 'q1'],
  ['q1', 'q2', 'q5', 'q6', 'q4', 'q2'],
];

// 평균 −0.5 ~ +1.0, 1/12 간격 19칸의 확률(%)
const DIST = [0.002, 0.039, 0.302, 1.363, 3.987, 8.205, 12.826, 16.178, 16.885, 14.832, 11.201, 7.176, 4.021, 1.878, 0.772, 0.249, 0.071, 0.013, 0.002];
const HX0 = 60;
const HX1 = 540;
const hx = (m) => HX0 + ((m + 0.5) / 1.5) * (HX1 - HX0);
const HBASE = 410;
const HSCALE = 6.5; // 1% = 6.5px
const LO = -2 / 12;
const HI = 7 / 12;

const signColor = (d) => (d > 0 ? 'var(--va)' : d < 0 ? 'var(--vbad)' : MUTED);
const fmtD = (d) => (d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '0');
const fmtM = (m) => {
  const v = Math.round(m * 100) / 100;
  return v > 0 ? `+${v.toFixed(2)}` : v < 0 ? `−${(-v).toFixed(2)}` : '0.00';
};

export default function MeasuringQualityBootstrap() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="대응 부트스트랩: 질문을 다시 뽑아 차이의 흔들림 재기"
      caption="위: 질문 6개에서 두 모델의 RR 차이 d와 그 평균(MRR 차이) +0.17. 가운데: 6개 중에서 같은 질문이 또 나와도 되게 6개를 뽑은 표본 세 개. 표본마다 평균이 달라집니다. 아래: 이렇게 뽑을 수 있는 모든 경우의 평균 분포입니다. 가운데 95%가 −0.17에서 +0.58 사이라 0을 포함하므로, 질문 6개로는 A가 낫다고 말할 수 없습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 부분으로 된 그림. 위에는 질문 6개의 차이 +0.5, 0, −0.5, +1, 0, 0과 평균 +0.17. 가운데에는 복원 추출한 표본 세 개와 평균 +0.33, −0.08, +0.25. 아래에는 평균의 분포 막대그래프와 95% 구간 −0.17에서 +0.58이 표시되어 있고 0이 구간 안에 있다."
        >
          {/* 1. 원래 질문 */}
          <text x={20} y={20} className={s.t} style={{fontWeight: 700}}>
            ① 원래 질문 6개: d = A의 RR − B의 RR
          </text>
          {QS.map((q, i) => {
            const x = 20 + i * 82;
            return (
              <g key={q.id} {...tipProps(`${q.id}: 모델 A는 정답을 RR ${q.a}, 모델 B는 RR ${q.b}로 찾았습니다. RR은 첫 정답 순위의 역수라 1위면 1, 2위면 0.5, 못 찾으면 0입니다. 차이 d = ${fmtD(q.d)}.`)}>
                <rect x={x} y={30} width={74} height={60} rx={6} fill={tint(signColor(q.d), 12)} stroke={signColor(q.d)} strokeWidth={1.2} pointerEvents="all" />
                <text x={x + 37} y={46} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
                  {q.id}
                </text>
                <text x={x + 37} y={62} textAnchor="middle" className={s.ts}>
                  A {q.a} · B {q.b}
                </text>
                <text x={x + 37} y={82} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: signColor(q.d)}}>
                  d {fmtD(q.d)}
                </text>
              </g>
            );
          })}
          <g {...tipProps('원래 평균: (0.5 + 0 − 0.5 + 1 + 0 + 0) ÷ 6 = 0.167. 모델 A의 MRR 0.639에서 모델 B의 MRR 0.472를 뺀 값과 같습니다.')}>
            <rect x={514} y={30} width={80} height={60} fill="transparent" pointerEvents="all" />
            <text x={554} y={56} textAnchor="middle" className={s.ts}>
              평균
            </text>
            <text x={554} y={78} textAnchor="middle" className={s.t} style={{fontWeight: 800, fill: 'var(--va)'}}>
              +0.17
            </text>
            <TipMark x={554} y={78} text="+0.17" bold />
          </g>

          {/* 2. 복원 추출 */}
          <text x={20} y={120} className={s.t} style={{fontWeight: 700}}>
            ② 6개를 복원 추출 (같은 질문이 또 나와도 됨)
          </text>
          {SAMPLES.map((row, r) => {
            const y = 132 + r * 34;
            const m = row.reduce((a, id) => a + dOf[id], 0) / row.length;
            return (
              <g key={r} {...tipProps(`표본 ${r + 1}: ${row.join(', ')}. d를 더하면 ${row.map((id) => fmtD(dOf[id])).join(' ')} → 평균 ${fmtM(m)}. 어떤 질문이 몇 번 뽑히느냐에 따라 평균이 달라집니다.`)}>
                <rect x={14} y={y - 2} width={W - 28} height={30} fill="transparent" pointerEvents="all" />
                {row.map((id, i) => (
                  <g key={i}>
                    <rect x={20 + i * 82} y={y} width={74} height={26} rx={5} fill={tint(signColor(dOf[id]), 12)} stroke={signColor(dOf[id])} strokeWidth={1} />
                    <text x={20 + i * 82 + 37} y={y + 17} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                      {id} ({fmtD(dOf[id])})
                    </text>
                  </g>
                ))}
                <text x={554} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: signColor(m)}}>
                  {fmtM(m)}
                </text>
              </g>
            );
          })}
          <text x={554} y={244} textAnchor="middle" className={s.ts}>
            … 1만 번
          </text>

          {/* 3. 분포 */}
          <text x={20} y={268} className={s.t} style={{fontWeight: 700}}>
            ③ 표본 평균의 분포와 가운데 95%
          </text>
          <g {...tipProps('가운데 95% 구간입니다. 표본 평균을 작은 순서로 늘어놓았을 때 아래 2.5%와 위 2.5%를 잘라 낸 범위로, −0.17에서 +0.58입니다. 0이 이 안에 있으므로 질문 6개로 본 MRR 차이 +0.17은 우연으로도 나올 수 있습니다.')}>
            <rect x={hx(LO) - 12} y={290} width={hx(HI) - hx(LO) + 24} height={HBASE - 290} fill={tint('var(--vok)', 14)} stroke="var(--vok)" strokeDasharray="4 3" pointerEvents="all" />
            <text x={(hx(LO) + hx(HI)) / 2} y={286} textAnchor="middle" className={s.ts} style={{fill: 'var(--vok)', fontWeight: 700}}>
              95% 구간 −0.17 ~ +0.58
            </text>
          </g>
          {DIST.map((p, i) => {
            const m = -0.5 + i / 12;
            const h = p * HSCALE;
            const inside = m > LO - 1e-9 && m < HI + 1e-9;
            return <rect key={i} x={hx(m) - 9} y={HBASE - h} width={18} height={h} fill={inside ? 'var(--va)' : MUTED} opacity={inside ? 0.75 : 0.45} pointerEvents="none" />;
          })}
          <line x1={HX0 - 14} y1={HBASE} x2={HX1 + 14} y2={HBASE} stroke={LINE} strokeWidth={1.2} />
          {[-0.5, 0, 0.5, 1].map((t) => (
            <text key={t} x={hx(t)} y={HBASE + 16} textAnchor="middle" className={s.ts}>
              {t > 0 ? `+${t}` : t < 0 ? `−${-t}` : '0'}
            </text>
          ))}
          <g {...tipProps('0선: 두 모델의 MRR이 같은 자리입니다. 표본 평균이 0 이하인 경우가 전체의 약 27%입니다.')}>
            <line x1={hx(0)} y1={296} x2={hx(0)} y2={HBASE} stroke="var(--vbad)" strokeWidth={1.6} strokeDasharray="5 3" />
            <line x1={hx(0)} y1={296} x2={hx(0)} y2={HBASE} stroke="transparent" strokeWidth={10} pointerEvents="stroke" />
          </g>
          <text x={hx(1)} y={HBASE + 34} textAnchor="end" className={s.ts}>
            표본 평균 (MRR 차이)
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
