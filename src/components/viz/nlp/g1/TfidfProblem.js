import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 검색 예를 "횟수만 더할 때"와 "횟수에 idf를 곱할 때"로 점수 내어 순위가 뒤집히는 것을 보여 주는 정적 그림.
// 질문 '서비스 환불', 문서 1,000개 중 서비스는 1,000개에, 환불은 20개에 있다. 문서 A는 서비스 10번과 환불 1번, 문서 B는 서비스 3번과 환불 3번(장난감 수치).
// 색: 서비스 파랑(--va), 환불 주황(--vb). 막대는 단어별 몫을 이어 붙였고 길이는 두 단계에서 같은 눈금(1점 = 20px)이다.
// 좌표: viewBox 460 x 332. 단어 설명 y 30~88, 구분선 y 104, 위 단계 y 124~190, 구분선 y 204, 아래 단계 y 224~290, 마무리 글 y 316.

const W = 460;
const H = 332;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const N_DOCS = 1000;
const WORDS = [
  {w: '서비스', color: CA, df: 1000},
  {w: '환불', color: CB, df: 20},
];
const IDF = WORDS.map((o) => Math.log(N_DOCS / o.df)); // 0, 3.91
const DOCS = [
  {name: '문서 A', tf: [10, 1]},
  {name: '문서 B', tf: [3, 3]},
];

const LABEL_X = 12;
const BAR_X = 66;
const PX = 20; // 1점당 폭
const BAR_H = 24;
const PILL_W = 32;

// 세로 배치
const HEAD_Y = 18;
const WORD_Y = [30, 60];
const DIV1_Y = 100;
const HEAD1_Y = 122;
const ROW1_Y = [134, 166];
const DIV2_Y = 204;
const HEAD2_Y = 226;
const ROW2_Y = [238, 270];
const NOTE_Y = 316;

const f2 = (x) => x.toFixed(2);
const fmtNum = (x) => (Number.isInteger(x) ? `${x}` : f2(x));

// 단계별 막대 구간: [서비스 몫, 환불 몫]
const raw = DOCS.map((d) => d.tf);
const weighted = DOCS.map((d) => d.tf.map((c, i) => c * IDF[i]));
const total = (a) => a.reduce((x, y) => x + y, 0);
const winner = (rows) => (total(rows[0]) >= total(rows[1]) ? 0 : 1);

// hover 설명
const TIP_QUERY = "질문은 '서비스 환불'입니다. 문서를 이 두 단어로 검색한다고 합시다(장난감 수치).";
const tipWord = (o, idf) =>
  o.df === N_DOCS
    ? `'${o.w}'는 문서 ${N_DOCS.toLocaleString()}개 모두에 나옵니다. 어느 문서에나 있어서 문서를 가르지 못하고, idf는 ln(1000/1000) = 0입니다.`
    : `'${o.w}'는 문서 ${N_DOCS.toLocaleString()}개 중 ${o.df}개에만 나오는 드문 말입니다. idf는 ln(1000/${o.df}) ≈ ${f2(idf)}로 큽니다.`;
const TIP_IDF_NOTE = 'idf는 단어가 나오는 문서가 적을수록 커지는 가중치입니다. 모든 문서에 나오는 말은 0입니다.';
const tipDoc = (i) =>
  `${DOCS[i].name}입니다. 서비스 ${DOCS[i].tf[0]}번, 환불 ${DOCS[i].tf[1]}번 나옵니다.`;
const tipSegRaw = (i, j) => `${DOCS[i].name}에서 '${WORDS[j].w}'가 ${DOCS[i].tf[j]}번 나온 몫입니다. 횟수만 더하므로 ${DOCS[i].tf[j]}점입니다.`;
const tipSegW = (i, j) => {
  const v = weighted[i][j];
  return v === 0
    ? `${DOCS[i].name}의 '${WORDS[j].w}' ${DOCS[i].tf[j]}번에 idf 0을 곱하면 0점이라 막대에서 사라집니다.`
    : `${DOCS[i].name}의 '${WORDS[j].w}' ${DOCS[i].tf[j]}번에 idf ${f2(IDF[j])}를 곱한 몫입니다. ${DOCS[i].tf[j]} × ${f2(IDF[j])} = ${f2(v)}점입니다.`;
};
const tipSumRaw = (i) => `${DOCS[i].name}의 점수는 ${DOCS[i].tf.join(' + ')} = ${total(raw[i])}점입니다.`;
const tipSumW = (i) => `${DOCS[i].name}의 점수는 ${weighted[i].map(fmtNum).join(' + ')} = ${f2(total(weighted[i]))}점입니다.`;
const TIP_WIN_RAW = '횟수만 더하면 A가 1등입니다. 하지만 질문의 핵심은 드문 말 환불이고, 환불을 더 많이 말하는 쪽은 B입니다.';
const TIP_WIN_W = 'idf를 곱하면 B가 1등입니다. 흔한 서비스의 횟수는 사라지고 환불 횟수가 점수를 정합니다.';
const TIP_NOTE = '서비스는 idf가 0이라 점수에서 사라지고 환불의 몫만 남습니다. 그래서 환불이 많은 문서가 앞섭니다.';

export default function TfidfProblem() {
  const {tipProps, tipLayer} = useSvgTip();

  // 한 단계(막대 두 줄). rows: 문서마다 [서비스 몫, 환불 몫]
  const stage = (ys, rows, tipSeg, tipSum, label, winTip, winOk) => {
    const win = winner(rows);
    return rows.map((parts, i) => {
      const y = ys[i];
      let x = BAR_X;
      const sum = total(parts);
      const sumText = `${parts.map(fmtNum).join(' + ')} = ${fmtNum(sum)}`;
      const endX = BAR_X + sum * PX;
      return (
        <g key={`${label}-${i}`}>
          <g {...tipProps(tipDoc(i))}>
            <rect x={LABEL_X - 2} y={y} width={BAR_X - LABEL_X - 2} height={BAR_H} fill="none" pointerEvents="all" />
            <text x={LABEL_X} y={y + 16} className={s.t} style={{fontWeight: 600}}>
              {DOCS[i].name}
            </text>
            <TipMark x={LABEL_X} y={y + 16} text={DOCS[i].name} bold anchor="start" />
          </g>
          {parts.map((v, j) => {
            const w = v * PX;
            const x0 = x;
            x += w;
            return w > 0 ? (
              <g key={`seg-${j}`} {...tipProps(tipSeg(i, j))}>
                <rect x={x0} y={y} width={w} height={BAR_H} fill={tint(WORDS[j].color, 30)} stroke={WORDS[j].color} strokeWidth={1.5} pointerEvents="all" />
                {w >= 20 ? (
                  <text x={x0 + w / 2} y={y + 16} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600}}>
                    {fmtNum(v)}
                  </text>
                ) : null}
              </g>
            ) : (
              <g key={`seg-${j}`} {...tipProps(tipSeg(i, j))}>
                <line x1={x0} y1={y} x2={x0} y2={y + BAR_H} stroke={WORDS[j].color} strokeWidth={2} />
                <rect x={x0 - 6} y={y} width={12} height={BAR_H} fill="none" pointerEvents="all" />
              </g>
            );
          })}
          <g {...tipProps(tipSum(i))}>
            <rect x={endX + 6} y={y} width={W - endX - 14 - (win === i ? PILL_W + 6 : 0)} height={BAR_H} fill="none" pointerEvents="all" />
            <text x={endX + 8} y={y + 16} className={s.ts} style={{fill: BASE, fontWeight: win === i ? 700 : 400}}>
              {sumText}
            </text>
          </g>
          {win === i ? (
            <g {...tipProps(winTip)}>
              <rect x={W - PILL_W - 8} y={y + 2} width={PILL_W} height={BAR_H - 4} rx={9} fill={tint(winOk ? OK : BAD, 18)} stroke={winOk ? OK : BAD} strokeWidth={1.5} pointerEvents="all" />
              <text x={W - PILL_W / 2 - 8} y={y + 16} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 700}}>
                1등
              </text>
            </g>
          ) : null}
        </g>
      );
    });
  };

  return (
    <Viz
      title="횟수만 더할 때와 idf를 곱할 때의 순위"
      caption="같은 검색을 두 방식으로 점수 낸 것입니다. 막대는 단어별 몫(파랑 서비스, 주황 환불)을 이어 붙인 것이고, 두 단계의 눈금은 같습니다. 횟수만 더하면 흔한 서비스가 점수를 채워 A가 앞서고, idf를 곱하면 서비스가 사라져 B가 앞섭니다. 숫자는 설명을 위한 장난감 수치입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="질문은 서비스 환불이다. 서비스는 문서 1000개 모두에 나와 idf가 0이고, 환불은 20개에만 나와 idf가 약 3.91이다. 문서 A는 서비스 10번과 환불 1번, 문서 B는 서비스 3번과 환불 3번이다. 횟수만 더하면 A가 11점, B가 6점으로 A가 1등이다. idf를 곱하면 A가 3.91점, B가 11.74점으로 B가 1등이 되어 순위가 뒤집힌다."
        >
          <g {...tipProps(TIP_QUERY)}>
            <rect x={LABEL_X - 2} y={HEAD_Y - 14} width={200} height={20} fill="none" pointerEvents="all" />
            <text x={LABEL_X} y={HEAD_Y} className={s.t} style={{fontWeight: 700}}>
              질문 &apos;서비스 환불&apos;
            </text>
            <TipMark x={LABEL_X} y={HEAD_Y} text="질문 '서비스 환불'" bold anchor="start" />
          </g>

          {/* ---------- 단어마다 흔한 정도 ---------- */}
          {WORDS.map((o, j) => (
            <g key={`word-${o.w}`}>
              <g {...tipProps(tipWord(o, IDF[j]))}>
                <rect x={LABEL_X} y={WORD_Y[j]} width={56} height={24} rx={7} fill={tint(o.color, 24)} stroke={o.color} strokeWidth={1.5} pointerEvents="all" />
                <text x={LABEL_X + 28} y={WORD_Y[j] + 16} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
                  {o.w}
                </text>
                <TipMark x={LABEL_X + 28} y={WORD_Y[j] + 16} text={o.w} bold />
              </g>
              <g {...tipProps(tipWord(o, IDF[j]))}>
                <rect x={78} y={WORD_Y[j]} width={W - 86} height={24} fill="none" pointerEvents="all" />
                <text x={80} y={WORD_Y[j] + 16} className={s.ts}>
                  {o.df === N_DOCS ? '문서 1,000개 중 1,000개에 있음' : '문서 1,000개 중 20개에 있음'}
                </text>
              </g>
              <g {...tipProps(TIP_IDF_NOTE)}>
                <rect x={284} y={WORD_Y[j]} width={W - 292} height={24} fill="none" pointerEvents="all" />
                <text x={286} y={WORD_Y[j] + 16} className={s.ts} style={{fill: BASE, fontWeight: 700}}>
                  {j === 0 ? 'idf = 0' : `idf ≈ ${f2(IDF[j])}`}
                </text>
                <TipMark x={286} y={WORD_Y[j] + 16} text={j === 0 ? 'idf = 0' : `idf ≈ ${f2(IDF[j])}`} size={11.5} bold anchor="start" />
              </g>
            </g>
          ))}

          <line x1={16} y1={DIV1_Y} x2={W - 16} y2={DIV1_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 위 단계: 횟수만 더하기 ---------- */}
          <text x={LABEL_X} y={HEAD1_Y} className={s.t} style={{fontWeight: 700}}>
            ① 횟수를 그대로 더하면
          </text>
          {stage(ROW1_Y, raw, tipSegRaw, tipSumRaw, 'raw', TIP_WIN_RAW, false)}

          <line x1={16} y1={DIV2_Y} x2={W - 16} y2={DIV2_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 단계: idf 곱하기 ---------- */}
          <text x={LABEL_X} y={HEAD2_Y} className={s.t} style={{fontWeight: 700}}>
            ② 횟수에 idf를 곱하면
          </text>
          {stage(ROW2_Y, weighted, tipSegW, tipSumW, 'idf', TIP_WIN_W, true)}

          <g {...tipProps(TIP_NOTE)}>
            <rect x={LABEL_X - 2} y={NOTE_Y - 13} width={W - 2 * LABEL_X + 4} height={18} fill="none" pointerEvents="all" />
            <text x={LABEL_X} y={NOTE_Y} className={s.ts}>
              서비스는 idf가 0이라 사라지고, 환불의 몫만 남아 순위가 뒤집힙니다.
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
