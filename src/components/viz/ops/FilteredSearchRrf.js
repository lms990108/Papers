import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// RRF: BM25 목록과 벡터 목록의 점수 대신 순위만 가져와 문서마다 1/(k+순위)를 더해 한 목록으로 합친다.
// 본문 계산과 같은 예(k=60). 왼쪽 BM25 목록 c7, c3, c9 / 오른쪽 벡터 목록 c3, c5, c7 / 가운데 합친 결과.
// 선과 칸의 색은 문서마다 고정(c3 파랑, c7 주황, c5 보라, c9 초록). 선은 목록의 칸에서 합친 칸으로 이어진다.
// 좌표: viewBox 460 x 240. 머리글 y 18, 칸 y 40부터 42 간격(높이 34), 각주 y 226.

const W = 460;
const H = 240;
const K = 60;

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLOR = {c3: 'var(--va)', c7: 'var(--vb)', c5: 'var(--vc)', c9: 'var(--vok)'};
const BM25 = ['c7', 'c3', 'c9'];
const VEC = ['c3', 'c5', 'c7'];
const FUSED = ['c3', 'c7', 'c5', 'c9'];

const LIST_W = 104;
const FUSE_W = 124;
const BOX_H = 34;
const PITCH = 42;
const Y0 = 40;
const HEAD_Y = 18;
const NOTE_Y = 226;
const L_X = 10; // BM25 칸 왼쪽
const F_X = 168; // 합친 칸 왼쪽
const R_X = 346; // 벡터 칸 왼쪽

const rankOf = (list, d) => {
  const i = list.indexOf(d);
  return i < 0 ? null : i + 1;
};
const part = (list, d) => {
  const r = rankOf(list, d);
  return r == null ? 0 : 1 / (K + r);
};
const f4 = (x) => x.toFixed(4);
const total = (d) => part(BM25, d) + part(VEC, d);

const TIP_HEAD_BM25 = 'BM25는 질문의 단어가 문서에 들어 있는지로 점수를 매깁니다. 이 목록은 그 점수 순서로 c7, c3, c9입니다. RRF는 점수 값은 버리고 순위만 씁니다.';
const TIP_HEAD_VEC = '벡터 검색은 뜻이 가까운 문서를 찾습니다. 이 목록은 c3, c5, c7 순입니다. 코사인 유사도 값은 버리고 순위만 씁니다.';
const TIP_HEAD_FUSED = '두 목록에서 받은 점수를 문서마다 더한 결과입니다. 점수가 높은 순서로 한 목록이 됩니다.';
const TIP_NOTE = `k=${K}은 상위권 순위 사이의 점수 차를 완만하게 만드는 상수입니다. 1위는 1/61=0.0164, 2위는 1/62=0.0161, 3위는 1/63=0.0159입니다.`;
const tipList = (name, d, r) =>
  `${name} 목록 ${r}위가 ${d}입니다. 받는 점수는 1 ÷ (${K} + ${r}) = ${f4(1 / (K + r))}입니다.`;
const tipFused = (d) => {
  const rb = rankOf(BM25, d);
  const rv = rankOf(VEC, d);
  if (rb && rv) {
    return `${d}는 BM25 ${rb}위에서 ${f4(part(BM25, d))}, 벡터 ${rv}위에서 ${f4(part(VEC, d))}를 받아 합이 ${f4(total(d))}입니다. 두 목록에 모두 올라 앞서 갑니다.`;
  }
  const only = rb ? `BM25 ${rb}위` : `벡터 ${rv}위`;
  return `${d}는 ${only}에서만 ${f4(total(d))}를 받습니다. 한 목록에만 있어 점수가 절반쯤입니다.`;
};
const tipLine = (name, d, r) => `${d}가 ${name} 목록 ${r}위에서 받은 ${f4(1 / (K + r))}가 합친 점수에 더해집니다.`;

function ListBox({x, y, d, rank, name, tip}) {
  const c = COLOR[d];
  return (
    <g {...tip}>
      <rect x={x} y={y} width={LIST_W} height={BOX_H} rx={7} fill={tint(c, 18)} stroke={c} strokeWidth={1.5} />
      <text x={x + 10} y={y + 21} className={s.ts}>
        {`${rank}위`}
      </text>
      <text x={x + 44} y={y + 21} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {d}
      </text>
      <text x={x + LIST_W - 10} y={y + 21} textAnchor="end" className={s.ts}>
        {`1/${K + rank}`}
      </text>
      <TipMark x={x + LIST_W - 10} y={y + 21} text={`1/${K + rank}`} size={11.5} anchor="end" />
    </g>
  );
}

export default function FilteredSearchRrf() {
  const {tipProps, tipLayer} = useSvgTip();
  const fusedY = (i) => Y0 + i * PITCH;
  const listY = (i) => Y0 + i * PITCH;

  return (
    <Viz
      title="RRF: 점수 대신 순위로 두 목록을 합치기"
      caption={`왼쪽은 키워드(BM25) 검색, 오른쪽은 벡터 검색이 돌려준 순위입니다. 칸 오른쪽의 1/61 같은 값이 그 순위에서 받는 몫이고, 같은 색 선을 따라 가운데 칸으로 모여 더해집니다. 굵은 테두리는 두 목록에 모두 오른 문서입니다. k=${K}로 계산했습니다.`}
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="RRF로 두 검색 결과를 합치는 그림이다. BM25 목록은 c7, c3, c9 순이고 벡터 목록은 c3, c5, c7 순이다. 문서마다 목록의 순위에서 1을 60 더하기 순위로 나눈 값을 받아 더한다. 합친 결과는 c3이 0.0325, c7이 0.0323, c5가 0.0161, c9가 0.0159로, 두 목록에 모두 오른 c3과 c7이 앞선다."
        >
          {/* 머리글 */}
          <g {...tipProps(TIP_HEAD_BM25)}>
            <text x={L_X + LIST_W / 2} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              BM25 목록
            </text>
            <TipMark x={L_X + LIST_W / 2} y={HEAD_Y} text="BM25 목록" bold />
          </g>
          <g {...tipProps(TIP_HEAD_FUSED)}>
            <text x={F_X + FUSE_W / 2} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              합친 순위
            </text>
            <TipMark x={F_X + FUSE_W / 2} y={HEAD_Y} text="합친 순위" bold />
          </g>
          <g {...tipProps(TIP_HEAD_VEC)}>
            <text x={R_X + LIST_W / 2} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              벡터 목록
            </text>
            <TipMark x={R_X + LIST_W / 2} y={HEAD_Y} text="벡터 목록" bold />
          </g>

          {/* 선: 목록의 칸 -> 합친 칸 */}
          {BM25.map((d, i) => {
            const j = FUSED.indexOf(d);
            const x1 = L_X + LIST_W + 1;
            const y1 = listY(i) + BOX_H / 2;
            const x2 = F_X - 1;
            const y2 = fusedY(j) + BOX_H / 2;
            return (
              <g key={`lb-${d}`} {...tipProps(tipLine('BM25', d, i + 1))}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLOR[d]} strokeWidth={2} strokeOpacity={0.85} />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
              </g>
            );
          })}
          {VEC.map((d, i) => {
            const j = FUSED.indexOf(d);
            const x1 = R_X - 1;
            const y1 = listY(i) + BOX_H / 2;
            const x2 = F_X + FUSE_W + 1;
            const y2 = fusedY(j) + BOX_H / 2;
            return (
              <g key={`lv-${d}`} {...tipProps(tipLine('벡터', d, i + 1))}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLOR[d]} strokeWidth={2} strokeOpacity={0.85} />
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
              </g>
            );
          })}

          {BM25.map((d, i) => (
            <ListBox key={`b-${d}`} x={L_X} y={listY(i)} d={d} rank={i + 1} name="BM25" tip={tipProps(tipList('BM25', d, i + 1))} />
          ))}
          {VEC.map((d, i) => (
            <ListBox key={`v-${d}`} x={R_X} y={listY(i)} d={d} rank={i + 1} name="벡터" tip={tipProps(tipList('벡터', d, i + 1))} />
          ))}

          {/* 합친 칸 */}
          {FUSED.map((d, i) => {
            const c = COLOR[d];
            const y = fusedY(i);
            return (
              <g key={`f-${d}`} {...tipProps(tipFused(d))}>
                <rect x={F_X} y={y} width={FUSE_W} height={BOX_H} rx={7} fill={tint(c, 22)} stroke={c} strokeWidth={i < 2 ? 3 : 1.5} />
                <text x={F_X + 10} y={y + 21} className={s.ts}>
                  {`${i + 1}위`}
                </text>
                <text x={F_X + 46} y={y + 21} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {d}
                </text>
                <text x={F_X + FUSE_W - 10} y={y + 21} textAnchor="end" className={s.t} style={{fontWeight: 600, fontVariantNumeric: 'tabular-nums'}}>
                  {f4(total(d))}
                </text>
                <TipMark x={F_X + FUSE_W - 10} y={y + 21} text={f4(total(d))} bold anchor="end" />
              </g>
            );
          })}

          <g {...tipProps(TIP_NOTE)}>
            <text x={W / 2} y={NOTE_Y} textAnchor="middle" className={s.ts}>
              {`점수 = 목록마다 1 ÷ (${K} + 순위)를 구해 더한 값`}
            </text>
            <TipMark x={W / 2} y={NOTE_Y} text={`점수 = 목록마다 1 ÷ (${K} + 순위)를 구해 더한 값`} size={11.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
