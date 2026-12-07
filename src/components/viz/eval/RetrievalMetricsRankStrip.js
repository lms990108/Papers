import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 질문 A 하나의 검색 결과(상위 10개, 정답은 2위 등급 2, 5위 등급 1, 9위 등급 1)에서 recall@5, precision@5, hit rate@5, RR, nDCG@5를 세는 과정을 보여 주는 정적 그림.
// 색: 등급은 초록 농도(2 진함, 1 연함, 0 회색), 첫 정답은 주황(--vb) 테두리, 지표 이름표는 파랑(--va).
// 좌표: viewBox 460 x 478. 순위 띠 y 0~130, 세는 지표 y 150~250, nDCG 표 y 272부터.

const W = 460;
const H = 478;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const GOT = [0, 2, 0, 0, 1, 0, 0, 0, 1, 0]; // 순위별 등급
const IDEAL = [2, 2, 1, 1, 0]; // 이상적인 순서(k=5)
const K = 5;
const LOG = [1, 2, 3, 4, 5].map((i) => Math.log2(i + 1));
const DISC = LOG.map((l) => 1 / l); // 1, 0.631, 0.5, 0.431, 0.387
const GAIN = GOT.slice(0, K).map((g, i) => g * DISC[i]);
const IGAIN = IDEAL.map((g, i) => g * DISC[i]);
const DCG = GAIN.reduce((a, b) => a + b, 0);
const IDCG = IGAIN.reduce((a, b) => a + b, 0);
const f3 = (x) => x.toFixed(3);
const gradeFill = (g) => (g === 2 ? tint(OK, 55) : g === 1 ? tint(OK, 24) : 'var(--ifm-color-emphasis-100)');
const gradeWord = (g) => (g === 2 ? '필수 정답(등급 2)' : g === 1 ? '도움이 되는 정답(등급 1)' : '정답 아님(등급 0)');

// 가로: 이름표 열 + 10칸
const LAB_X = 14;
const X0 = 88;
const STEP = 36;
const CW = 34;
const CH = 32;
const cellX = (i) => X0 + i * STEP;

// 순위 띠
const HEAD_Y = 16;
const RANK_Y = 36;
const CELL_Y = 42;
const BR_Y = 84;
const BR_TXT_Y = 100;
const LEG_Y = 116;
const LOST_Y = 146;

// 세는 지표
const DIV1_Y = 160;
const CNT_Y = [176, 200, 224, 248];
const CNT_H = 20;

// nDCG 표
const DIV2_Y = 276;
const NHEAD_Y = 296;
const NRANK_Y = 314;
const ROW_Y = {disc: 320, got: 346, gain: 372, ideal: 404, igain: 430};
const ROW_H = 22;
const RES_Y = 466;

const TIP = {
  strip: '질문 A에 대해 검색이 돌려준 상위 10개 청크입니다. 칸의 숫자는 그 청크의 정답 등급입니다.',
  grade: '정답 등급은 사람이 라벨할 때 매긴 값입니다. 2는 반드시 필요함, 1은 도움이 됨, 0은 무관함입니다.',
  k: 'k=5이면 상위 5개만 지표에 넣습니다. RAG에서는 이 5개가 prompt에 붙는 청크입니다.',
  out: '6위부터는 k=5 지표에 들어가지 않습니다. 9위에 정답(등급 1)이 있어도 recall@5와 nDCG@5에는 반영되지 않습니다.',
  lost: '라벨된 정답은 4개(등급 2, 2, 1, 1)입니다. 그중 등급 2 하나는 10위 안에도 없어서 검색이 놓친 것입니다.',
  first: '주황 테두리는 가장 먼저 나온 정답입니다. reciprocal rank가 이 순위로 정해집니다.',
};
const METRICS = [
  {name: 'recall@5', how: '5위 안 정답 2 ÷ 라벨된 정답 4', val: '0.5', tip: 'recall@5는 라벨된 정답 4개 중 상위 5개에 든 것의 비율입니다. 2위와 5위의 2개가 들어 있어 2 ÷ 4 = 0.5입니다.'},
  {name: 'precision@5', how: '5위 안 정답 2 ÷ 5', val: '0.4', tip: 'precision@5는 상위 5개 중 정답의 비율입니다. 5개 중 2개가 정답이라 2 ÷ 5 = 0.4입니다.'},
  {name: 'hit rate@5', how: '5위 안에 정답이 있으면 1', val: '1', tip: 'hit rate@5는 상위 5개에 정답이 하나라도 있으면 1, 없으면 0입니다. 2위에 정답이 있어 1입니다.'},
  {name: 'RR', how: '첫 정답이 2위 → 1 ÷ 2', val: '0.5', tip: 'reciprocal rank는 첫 정답 순위의 역수입니다. 첫 정답이 2위라서 1/2 = 0.5이고, 여러 질문에서 평균한 것이 MRR입니다.'},
];
const NROWS = [
  {key: 'disc', label: '할인 비율', tip: '순위 i의 청크가 쳐 주는 비율 1 ÷ log2(i+1)입니다. 1위 1.000, 2위 0.631, 5위 0.387처럼 뒤로 갈수록 줄어듭니다.'},
  {key: 'got', label: '받은 등급', tip: '검색 결과 1~5위의 정답 등급입니다. 위 순위 띠와 같은 값입니다.'},
  {key: 'gain', label: '받은 몫', tip: '등급 × 할인 비율입니다. 2위는 2 × 0.631 = 1.262, 5위는 1 × 0.387 = 0.387이고 정답이 아닌 순위는 0입니다.'},
  {key: 'ideal', label: '이상적 등급', tip: '라벨된 정답을 등급이 높은 순서로 1위부터 놓았을 때의 등급입니다. 정답이 4개라 5위는 비어 있습니다.'},
  {key: 'igain', label: '이상적 몫', tip: '이상적인 순서에서 얻는 몫입니다. 이 합이 nDCG를 1로 만드는 기준값입니다.'},
];

function CellBox({x, y, w = CW, h = CH, fill, stroke = LINE, sw = 1, label, bold, tip, tipProps, size, dim}) {
  return (
    <g opacity={dim ? 0.4 : 1} {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={h} rx={5} fill={fill} stroke={stroke} strokeWidth={sw} pointerEvents="all" />
      <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fontWeight: bold ? 700 : 500, fontSize: size, fontVariantNumeric: 'tabular-nums'}}>
        {label}
      </text>
    </g>
  );
}

export default function RetrievalMetricsRankStrip() {
  const {tipProps, tipLayer} = useSvgTip();
  const firstHit = GOT.findIndex((g) => g > 0);
  const stripRight = cellX(9) + CW;

  return (
    <Viz
      title="질문 A의 검색 결과로 지표 세기"
      caption="위: 상위 10개 청크의 정답 등급. 가운데: k=5 안의 칸만 세어 recall, precision, hit rate, reciprocal rank를 냅니다. 아래: nDCG는 등급에 순위 할인 비율을 곱해 더한 값(DCG)을 이상적인 순서의 값으로 나눕니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="질문 A의 검색 결과 상위 10개 청크의 정답 등급은 순위 1부터 10까지 0, 2, 0, 0, 1, 0, 0, 0, 1, 0이다. 상위 5개 안에는 정답이 2위와 5위 두 개 있다. recall@5는 라벨된 정답 4개 중 2개라 0.5, precision@5는 5개 중 2개라 0.4, hit rate@5는 1, reciprocal rank는 첫 정답이 2위라 0.5이다. nDCG 표에서 순위 할인 비율은 1.000, 0.631, 0.500, 0.431, 0.387이고 받은 몫의 합 DCG는 1.649, 이상적인 순서의 합은 4.193이므로 nDCG@5는 0.393이다."
        >
          {/* ---------- 순위 띠 ---------- */}
          <g {...tipProps(TIP.strip)}>
            <text x={CX} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              검색 결과 상위 10개 (칸 안의 숫자는 정답 등급)
            </text>
          </g>

          <text x={LAB_X} y={RANK_Y} className={s.ts}>
            순위
          </text>
          <g {...tipProps(TIP.grade)}>
            <rect x={LAB_X - 2} y={CELL_Y + 8} width={62} height={18} fill="none" pointerEvents="all" />
            <text x={LAB_X} y={CELL_Y + CH / 2 + 4.5} className={s.t} style={{fontWeight: 700}}>
              정답 등급
            </text>
            <TipMark x={LAB_X} y={CELL_Y + CH / 2 + 4.5} text="정답 등급" bold anchor="start" />
          </g>

          {GOT.map((g, i) => (
            <g key={`rk-${i}`}>
              <text x={cellX(i) + CW / 2} y={RANK_Y} textAnchor="middle" className={s.ts} style={{opacity: i < K ? 1 : 0.5}}>
                {i + 1}
              </text>
              <CellBox
                x={cellX(i)}
                y={CELL_Y}
                fill={gradeFill(g)}
                stroke={i === firstHit ? CB : g > 0 ? OK : LINE}
                sw={i === firstHit ? 3 : g > 0 ? 1.5 : 1}
                label={g}
                bold={g > 0}
                dim={i >= K}
                tipProps={tipProps}
                tip={`${i + 1}위 청크: ${gradeWord(g)}.${i === firstHit ? ' 가장 먼저 나온 정답입니다.' : ''}${i >= K ? ' k=5 밖이라 k=5 지표에는 들어가지 않습니다.' : ''}`}
              />
            </g>
          ))}

          {/* k=5 괄호와 경계 */}
          <g {...tipProps(TIP.k)}>
            <path d={`M${cellX(0)} ${BR_Y - 4} L${cellX(0)} ${BR_Y} L${cellX(K - 1) + CW} ${BR_Y} L${cellX(K - 1) + CW} ${BR_Y - 4}`} fill="none" stroke={CA} strokeWidth={1.5} />
            <rect x={cellX(0)} y={BR_Y - 6} width={cellX(K - 1) + CW - cellX(0)} height={26} fill="none" pointerEvents="all" />
            <text x={(cellX(0) + cellX(K - 1) + CW) / 2} y={BR_TXT_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CA}}>
              상위 5개 (k=5)
            </text>
            <TipMark x={(cellX(0) + cellX(K - 1) + CW) / 2} y={BR_TXT_Y} text="상위 5개 (k=5)" size={11.5} bold />
          </g>
          <g {...tipProps(TIP.out)}>
            <path d={`M${cellX(K)} ${BR_Y - 4} L${cellX(K)} ${BR_Y} L${stripRight} ${BR_Y} L${stripRight} ${BR_Y - 4}`} fill="none" stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
            <rect x={cellX(K)} y={BR_Y - 6} width={stripRight - cellX(K)} height={26} fill="none" pointerEvents="all" />
            <text x={(cellX(K) + stripRight) / 2} y={BR_TXT_Y} textAnchor="middle" className={s.ts}>
              k 밖 (세지 않음)
            </text>
            <TipMark x={(cellX(K) + stripRight) / 2} y={BR_TXT_Y} text="k 밖 (세지 않음)" size={11.5} />
          </g>

          {/* 범례 */}
          {[
            [2, '등급 2', 14],
            [1, '등급 1', 82],
            [0, '등급 0', 150],
          ].map(([g, t, x]) => (
            <g key={`lg-${g}`}>
              <rect x={x} y={LEG_Y} width={12} height={12} rx={3} fill={gradeFill(g)} stroke={g > 0 ? OK : LINE} />
              <text x={x + 18} y={LEG_Y + 10} className={s.ts}>
                {t}
              </text>
            </g>
          ))}
          <g {...tipProps(TIP.first)}>
            <rect x={218} y={LEG_Y} width={12} height={12} rx={3} fill={gradeFill(2)} stroke={CB} strokeWidth={2.5} pointerEvents="all" />
            <text x={236} y={LEG_Y + 10} className={s.ts}>
              첫 정답
            </text>
            <TipMark x={236} y={LEG_Y + 10} text="첫 정답" size={11.5} anchor="start" dy={2.5} />
          </g>

          <g {...tipProps(TIP.lost)}>
            <rect x={14} y={LOST_Y - 12} width={W - 28} height={18} fill="none" pointerEvents="all" />
            <text x={CX} y={LOST_Y} textAnchor="middle" className={s.ts}>
              라벨된 정답은 모두 4개(등급 2, 2, 1, 1)이고 등급 2 하나는 10위 안에 없습니다
            </text>
          </g>

          <line x1={16} y1={DIV1_Y} x2={W - 16} y2={DIV1_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 세는 지표 ---------- */}
          {METRICS.map((m, i) => {
            const y = CNT_Y[i];
            return (
              <g key={`m-${m.name}`} {...tipProps(m.tip)}>
                <rect x={14} y={y} width={W - 28} height={CNT_H} rx={5} fill="none" stroke={LINE} pointerEvents="all" />
                <rect x={14} y={y} width={92} height={CNT_H} rx={5} fill={tint(CA, 14)} stroke={CA} strokeWidth={1.2} />
                <text x={60} y={y + 14} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>
                  {m.name}
                </text>
                <TipMark x={60} y={y + 14} text={m.name} size={11.5} bold dy={2.5} />
                <text x={116} y={y + 14.5} className={s.t} style={{fontSize: 12}}>
                  {m.how}
                </text>
                <text x={W - 24} y={y + 14.5} textAnchor="end" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                  = {m.val}
                </text>
              </g>
            );
          })}

          <line x1={16} y1={DIV2_Y} x2={W - 16} y2={DIV2_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- nDCG 표 ---------- */}
          <text x={CX} y={NHEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            nDCG@5: 받은 몫의 합 ÷ 이상적인 순서의 합
          </text>
          {DISC.map((_, i) => (
            <text key={`nr-${i}`} x={cellX(i) + CW / 2} y={NRANK_Y} textAnchor="middle" className={s.ts}>
              {i + 1}위
            </text>
          ))}

          {NROWS.map((r) => {
            const y = ROW_Y[r.key];
            const vals = r.key === 'disc' ? DISC : r.key === 'got' ? GOT.slice(0, K) : r.key === 'gain' ? GAIN : r.key === 'ideal' ? IDEAL : IGAIN;
            const isGrade = r.key === 'got' || r.key === 'ideal';
            return (
              <g key={`nrow-${r.key}`}>
                <g {...tipProps(r.tip)}>
                  <rect x={LAB_X - 2} y={y} width={72} height={ROW_H} fill="none" pointerEvents="all" />
                  <text x={LAB_X} y={y + 15} className={s.ts} style={{fontWeight: 700, fill: BASE}}>
                    {r.label}
                  </text>
                  <TipMark x={LAB_X} y={y + 15} text={r.label} size={11.5} bold anchor="start" dy={2.5} />
                </g>
                {vals.map((v, i) => (
                  <CellBox
                    key={`nc-${r.key}-${i}`}
                    x={cellX(i)}
                    y={y}
                    h={ROW_H}
                    fill={isGrade ? gradeFill(v) : v > 0 && r.key !== 'disc' ? tint(CA, 14) : 'none'}
                    stroke={isGrade && v > 0 ? OK : LINE}
                    sw={isGrade && v > 0 ? 1.5 : 1}
                    label={isGrade ? v : v === 0 ? '0' : f3(v)}
                    bold={v > 0 && r.key !== 'disc'}
                    size={isGrade ? 13 : 11.5}
                    tipProps={tipProps}
                    tip={
                      r.key === 'disc'
                        ? `${i + 1}위의 할인 비율은 1 ÷ log2(${i + 2}) = ${f3(v)}입니다.`
                        : isGrade
                          ? `${i + 1}위의 ${r.key === 'got' ? '검색 결과' : '이상적인 순서'} 등급은 ${v}입니다.`
                          : `${i + 1}위에서 얻는 몫은 등급 ${isGrade ? v : (r.key === 'gain' ? GOT[i] : IDEAL[i])} × ${f3(DISC[i])} = ${f3(v)}입니다.`
                    }
                  />
                ))}
              </g>
            );
          })}

          {/* 합 */}
          <g {...tipProps(`받은 몫을 더한 값이 DCG@5입니다. ${f3(GAIN[1])} + ${f3(GAIN[4])} = ${f3(DCG)}입니다.`)}>
            <rect x={cellX(K) + 4} y={ROW_Y.gain} width={stripRight - cellX(K) - 4} height={ROW_H} rx={5} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
            <text x={(cellX(K) + 4 + stripRight) / 2} y={ROW_Y.gain + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              합 DCG = {f3(DCG)}
            </text>
          </g>
          <g {...tipProps(`이상적인 순서의 몫을 더한 값입니다. 2.000 + 1.262 + 0.500 + 0.431 = ${f3(IDCG)}이고, nDCG를 1로 만드는 기준입니다.`)}>
            <rect x={cellX(K) + 4} y={ROW_Y.igain} width={stripRight - cellX(K) - 4} height={ROW_H} rx={5} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
            <text x={(cellX(K) + 4 + stripRight) / 2} y={ROW_Y.igain + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              합 이상적 DCG = {f3(IDCG)}
            </text>
          </g>

          <g {...tipProps(`nDCG@5는 DCG ÷ 이상적인 DCG입니다. 1.0이면 이상적인 순서와 같고, 정답이 위쪽에 하나도 없으면 0입니다. 여기서는 ${f3(DCG)} ÷ ${f3(IDCG)} = ${(DCG / IDCG).toFixed(3)}입니다.`)}>
            <rect x={80} y={RES_Y - 14} width={W - 160} height={22} rx={6} fill="none" pointerEvents="all" />
            <text x={CX} y={RES_Y + 2} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              nDCG@5 = {f3(DCG)} ÷ {f3(IDCG)} = {(DCG / IDCG).toFixed(3)}
            </text>
            <TipMark x={CX} y={RES_Y + 2} text={`nDCG@5 = ${f3(DCG)} ÷ ${f3(IDCG)} = ${(DCG / IDCG).toFixed(3)}`} bold dy={3} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
