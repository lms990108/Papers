import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 규정 청크 두 개로 faithfulness(주장이 context에서 뒷받침되는 비율), context recall(reference 주장이 context에서 나오는 비율), context precision(쓸모 있는 청크가 위쪽에 있는 정도)을 계산하는 과정을 보여 주는 정적 그림.
// 색: 청크는 파랑(--va), 뒷받침 O는 초록(--vok), X는 빨강(--vbad), 결과 숫자는 주황(--vb).
// 좌표: viewBox 460 x 540. 세 패널을 위에서 아래로 쌓는다(패널 시작 y 0, 196, 368).

const W = 460;
const H = 540;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 패널 공통
const P1 = 0;
const P2 = 196;
const P3 = 368;
const CL_X = 14; // 주장 상자
const CL_W = 206;
const CL_H = 26;
const CL_PITCH = 32;
const CK_X = 300; // 청크 상자
const CK_W = 146;
const LINE_X1 = CL_X + CL_W + 2;
const LINE_X2 = CK_X - 2;

const CHUNK1 = ['연차는 15일입니다.', '입사 첫해는 11일입니다.'];
const CHUNK2 = '병가는 연차와 별도입니다.';

const TIP = {
  t1: '답을 주장(claim) 하나씩 쪼개서, 각 주장이 검색된 context에서 뒷받침되는지 LLM이 판정합니다. 뒷받침된 주장 수를 전체 주장 수로 나눈 값입니다.',
  t2: 'reference(정답 문서의 내용)를 주장으로 쪼개서, 각 주장이 검색된 context에서 나올 수 있는지 봅니다. 필요한 정보를 빠뜨리지 않고 가져왔는지를 재는 지표입니다.',
  t3: '검색된 청크를 순위대로 보며 각 청크가 쓸모 있는지 판정합니다. 쓸모 있는 청크가 위쪽에 몰려 있을수록 점수가 높습니다.',
  ans: '모델이 낸 답에서 나눈 주장입니다. 이 주장이 아래 청크에 있는지 봅니다.',
  ref: 'reference에서 나눈 주장입니다. 이 정보가 검색된 청크에 있어야 정답에 필요한 정보를 가져온 것입니다.',
  chunk1: '검색된 청크 [1]입니다. 연차 15일과 입사 첫해 11일이 들어 있습니다.',
  chunk2: '검색된 청크 [2]입니다. 병가와 연차의 관계가 들어 있습니다.',
  ghost: '이 청크 [2]는 검색이 가져오지 못했다고 가정한 경우입니다. 그래서 "병가는 연차와 별도" 주장은 근거를 찾을 수 없습니다.',
};

function Verdict({x, y, ok, tip, tipProps}) {
  const c = ok ? OK : BAD;
  return (
    <g {...tipProps(tip)}>
      <circle cx={x} cy={y} r={9} fill={tint(c, 22)} stroke={c} strokeWidth={1.2} />
      <text x={x} y={y + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: c, fontSize: 13}}>
        {ok ? '✓' : '✗'}
      </text>
      <circle cx={x} cy={y} r={11} fill="transparent" pointerEvents="all" />
    </g>
  );
}

function Claim({y, text, ok, tip, verdictTip, tipProps}) {
  return (
    <g>
      <g {...tipProps(tip)}>
        <rect x={CL_X} y={y} width={CL_W} height={CL_H} rx={6} fill={SURF} stroke={LINE} strokeWidth={1.2} pointerEvents="all" />
        <text x={CL_X + 10} y={y + 17.5} className={s.t} style={{fontSize: 12.5}}>
          {text}
        </text>
      </g>
      <Verdict x={CL_X + CL_W - 17} y={y + CL_H / 2} ok={ok} tip={verdictTip} tipProps={tipProps} />
    </g>
  );
}

function ChunkBox({y, h, label, lines, tip, ghost, tipProps}) {
  return (
    <g {...tipProps(tip)} opacity={ghost ? 0.7 : 1}>
      <rect x={CK_X} y={y} width={CK_W} height={h} rx={7} fill={ghost ? 'none' : tint(CA, 14)} stroke={ghost ? MUTED : CA} strokeWidth={1.5} strokeDasharray={ghost ? '4 3' : undefined} pointerEvents="all" />
      <text x={CK_X + 8} y={y + 15} className={s.ts} style={{fontWeight: 700, fill: ghost ? MUTED : CA}}>
        {label}
      </text>
      {lines.map((t, i) => (
        <text key={t} x={CK_X + 8} y={y + 31 + i * 15} className={s.ts} style={{fill: BASE}}>
          {t}
        </text>
      ))}
    </g>
  );
}

function Link({y1, y2, ok}) {
  return <line x1={LINE_X1} y1={y1} x2={ok ? LINE_X2 : LINE_X1 + 44} y2={ok ? y2 : y1} stroke={ok ? OK : BAD} strokeWidth={ok ? 1.8 : 1.5} strokeDasharray={ok ? undefined : '4 3'} />;
}

function Result({x, y, w, lines, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={22} rx={6} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + w / 2} y={y + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5, fontVariantNumeric: 'tabular-nums'}}>
        {lines}
      </text>
    </g>
  );
}

function PanelTitle({y, num, text, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={14} y={y - 14} width={W - 28} height={20} fill="none" pointerEvents="all" />
      <text x={14} y={y} className={s.t} style={{fontWeight: 700}}>
        {num} {text}
      </text>
    </g>
  );
}

const PREC = [
  {
    label: '쓸모 있는 청크가 위',
    rel: [1, 1, 0],
    at: ['1/1', '2/2', ''],
    expr: '(1 + 1) ÷ 2',
    val: '= 1.0',
    tip: '쓸모 있는 위치(1위, 2위)에서만 Precision@k를 더해 쓸모 있는 청크 수 2로 나눕니다. (1 + 1) ÷ 2 = 1.0입니다.',
  },
  {
    label: '쓸모 없는 청크가 위',
    rel: [0, 1, 1],
    at: ['', '1/2', '2/3'],
    expr: '(0.5 + 0.667) ÷ 2',
    val: '≈ 0.58',
    tip: '같은 청크인데 쓸모 없는 청크가 1위입니다. 쓸모 있는 위치(2위, 3위)의 Precision@k 1/2와 2/3을 더해 2로 나누면 약 0.58로 내려갑니다.',
  },
];

export default function RagEvaluationMetricCalc() {
  const {tipProps, tipLayer} = useSvgTip();
  const c = (oy, i) => oy + 28 + i * CL_PITCH + CL_H / 2; // 주장 상자 가운데 y

  // 패널 1: faithfulness
  const ans = [
    ['연차는 15일', true, '[1]에 "연차는 15일입니다"가 있어 뒷받침됩니다.'],
    ['입사 첫해는 11일', true, '[1]에 "입사 첫해는 11일입니다"가 있어 뒷받침됩니다.'],
    ['병가는 연차와 별도', true, '[2]에 "병가는 연차와 별도입니다"가 있어 뒷받침됩니다.'],
    ['미사용 연차는 수당으로 지급', false, '어느 청크에도 없는 내용이라 뒷받침되지 않습니다. 현실에서 맞는 말이어도 context에 없으면 이렇게 셉니다.'],
  ];
  const c1Y = P1 + 34;
  const c2Y = P1 + 88;
  // 패널 2: context recall
  const ref = [
    ['연차는 15일', true, '[1]에 있어 나올 수 있는 주장입니다.'],
    ['입사 첫해는 11일', true, '[1]에 있어 나올 수 있는 주장입니다.'],
    ['병가는 연차와 별도', false, '[2]를 가져오지 못해 context에서 나올 수 없는 주장입니다. 놓친 정보가 이 칸에 나타납니다.'],
  ];

  return (
    <Viz
      title="규정 청크 두 개로 세 가지 점수 계산하기"
      caption="① 답의 주장 4개 중 3개가 청크에서 뒷받침되면 faithfulness 0.75. ② reference의 주장 3개 중 검색된 청크로 나오는 것이 2개이면 context recall 0.67. ③ 같은 청크라도 쓸모 있는 청크가 위에 있으면 context precision이 높습니다. ✓와 ✗는 LLM의 판정을 가정한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세 패널로 지표 계산을 보여 준다. 첫째, 답을 4개의 주장으로 쪼갠다. 연차는 15일, 입사 첫해는 11일, 병가는 연차와 별도는 청크 1과 2에서 뒷받침되고, 미사용 연차는 수당으로 지급은 어느 청크에도 없어 faithfulness는 4분의 3인 0.75이다. 둘째, reference의 주장 3개 중 검색이 청크 1만 가져와 두 개만 나오고 병가 주장은 놓쳐서 context recall은 3분의 2인 약 0.67이다. 셋째, 청크 3개의 쓸모 판정이 1, 1, 0이면 context precision은 1.0이고 0, 1, 1이면 약 0.58이다."
        >
          {/* ---------- ① faithfulness ---------- */}
          <PanelTitle y={P1 + 16} num="①" text="faithfulness: 답의 주장이 context에 있는가" tip={TIP.t1} tipProps={tipProps} />
          {ans.map(([t, ok, vt], i) => (
            <Claim key={`a-${t}`} y={P1 + 28 + i * CL_PITCH} text={t} ok={ok} tip={TIP.ans} verdictTip={vt} tipProps={tipProps} />
          ))}
          <Link y1={c(P1, 0)} y2={c1Y + 16} ok />
          <Link y1={c(P1, 1)} y2={c1Y + 32} ok />
          <Link y1={c(P1, 2)} y2={c2Y + 22} ok />
          <Link y1={c(P1, 3)} ok={false} />
          <ChunkBox y={c1Y} h={50} label="청크 [1]" lines={CHUNK1} tip={TIP.chunk1} tipProps={tipProps} />
          <ChunkBox y={c2Y} h={36} label="청크 [2]" lines={[CHUNK2]} tip={TIP.chunk2} tipProps={tipProps} />
          <text x={LINE_X1 + 52} y={c(P1, 3) + 4} className={s.ts} style={{fill: BAD, fontWeight: 700}}>
            근거 없는 주장
          </text>
          <Result x={CL_X} y={P1 + 28 + 4 * CL_PITCH + 2} w={W - 28} lines="faithfulness = 뒷받침된 3 ÷ 전체 4 = 0.75" tip="뒷받침된 주장 수를 답의 전체 주장 수로 나눕니다. 3 ÷ 4 = 0.75입니다." tipProps={tipProps} />

          <line x1={16} y1={P2 - 8} x2={W - 16} y2={P2 - 8} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- ② context recall ---------- */}
          <PanelTitle y={P2 + 16} num="②" text="context recall: reference의 주장이 context에 있는가" tip={TIP.t2} tipProps={tipProps} />
          {ref.map(([t, ok, vt], i) => (
            <Claim key={`r-${t}`} y={P2 + 28 + i * CL_PITCH} text={t} ok={ok} tip={TIP.ref} verdictTip={vt} tipProps={tipProps} />
          ))}
          <Link y1={c(P2, 0)} y2={P2 + 28 + 16} ok />
          <Link y1={c(P2, 1)} y2={P2 + 28 + 32} ok />
          <Link y1={c(P2, 2)} ok={false} />
          <ChunkBox y={P2 + 28} h={50} label="청크 [1] (검색됨)" lines={CHUNK1} tip={TIP.chunk1} tipProps={tipProps} />
          <ChunkBox y={P2 + 90} h={34} label="청크 [2] (못 가져옴)" lines={[]} tip={TIP.ghost} ghost tipProps={tipProps} />
          <Result x={CL_X} y={P2 + 28 + 3 * CL_PITCH + 6} w={W - 28} lines="context recall = context에서 나온 2 ÷ reference의 3 ≈ 0.67" tip="reference의 전체 주장 수 중 검색된 context로 뒷받침되는 수의 비율입니다. 2 ÷ 3 ≈ 0.67입니다. [2]를 놓친 것이 그대로 점수에 나옵니다." tipProps={tipProps} />

          <line x1={16} y1={P3 - 8} x2={W - 16} y2={P3 - 8} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- ③ context precision ---------- */}
          <PanelTitle y={P3 + 16} num="③" text="context precision: 쓸모 있는 청크가 위에 있는가" tip={TIP.t3} tipProps={tipProps} />
          {[0, 1, 2].map((i) => (
            <text key={`rk-${i}`} x={150 + i * 50 + 22} y={P3 + 38} textAnchor="middle" className={s.ts}>
              {i + 1}위
            </text>
          ))}
          {PREC.map((row, r) => {
            const y = P3 + 44 + r * 60;
            return (
              <g key={`pr-${r}`}>
                <text x={14} y={y + 16.5} className={s.t} style={{fontSize: 12}}>
                  {row.label}
                </text>
                {row.rel.map((v, i) => {
                  const col = v ? OK : BAD;
                  return (
                    <g key={`pc-${r}-${i}`}>
                      <g {...tipProps(v ? `${i + 1}위 청크는 쓸모 있다고 판정됐습니다.` : `${i + 1}위 청크는 쓸모 없다고 판정됐습니다.`)}>
                        <rect x={150 + i * 50} y={y} width={44} height={24} rx={6} fill={tint(col, v ? 22 : 16)} stroke={col} strokeWidth={1.2} pointerEvents="all" />
                        <text x={150 + i * 50 + 22} y={y + 16.5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: col, fontSize: 12}}>
                          {v ? '있음' : '없음'}
                        </text>
                      </g>
                      {row.at[i] ? (
                        <g {...tipProps(`${i + 1}위까지의 Precision@${i + 1}입니다. 상위 ${i + 1}개 중 쓸모 있는 청크의 비율이고, 쓸모 있는 위치에서만 구해 더합니다.`)}>
                          <rect x={150 + i * 50} y={y + 28} width={44} height={16} fill="none" pointerEvents="all" />
                          <text x={150 + i * 50 + 22} y={y + 40} textAnchor="middle" className={s.ts} style={{fill: BASE, fontVariantNumeric: 'tabular-nums'}}>
                            {row.at[i]}
                          </text>
                        </g>
                      ) : null}
                    </g>
                  );
                })}
                <g {...tipProps(row.tip)}>
                  <rect x={316} y={y - 2} width={130} height={48} rx={6} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
                  <text x={381} y={y + 16} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                    {row.expr}
                  </text>
                  <text x={381} y={y + 36} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                    {row.val}
                  </text>
                </g>
              </g>
            );
          })}
          <text x={14} y={P3 + 44 + 60 + 62} className={s.ts}>
            칸 밑의 작은 숫자는 쓸모 있는 위치의 Precision@k입니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
