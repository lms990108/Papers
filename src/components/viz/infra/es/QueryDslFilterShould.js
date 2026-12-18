import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// bool에 should만 있을 때와 filter를 더했을 때의 상위 10개 비교. 점수는 설명용 값.
// 전: should 2개(title, body match), minimum_should_match 기본 1 → 37건, 상위 10개 모두 단어가 맞음(여러 카테고리).
// 후: filter(category=인사) 추가 → 기본값 0 → 인사 카테고리 청크 전체가 결과(hits.total 10,000 gte).
//     인사에서 단어가 맞는 청크는 6개(10.4, 8.9, 7.6, 6.2, 4.3, 2.7)뿐이고 나머지 4자리는 점수 0.
// 색: 단어가 맞은 청크 파랑(--va), 점수 0 청크 빨강(--vbad).
// 좌표: viewBox 460 x 350.

const W = 460;
const H = 350;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BEFORE = [
  [11.8, '총무'], [10.4, '인사'], [9.7, '복리후생'], [8.9, '인사'], [8.1, '총무'],
  [7.6, '인사'], [6.9, '복리후생'], [6.2, '인사'], [5.8, '총무'], [5.1, '복리후생'],
];
const AFTER = [
  [10.4, '인사'], [8.9, '인사'], [7.6, '인사'], [6.2, '인사'], [4.3, '인사'],
  [2.7, '인사'], [0, '인사'], [0, '인사'], [0, '인사'], [0, '인사'],
];

const ROW_Y0 = 104;
const ROW_H = 21;
const MAX = 12;
const BAR_MAX = 92;

function Column({x, title, req, total, totalNote, rows, tipProps, colTip, totalTip}) {
  return (
    <g>
      <g {...tipProps(colTip)}>
        <text x={x} y={22} className={s.t} style={{fontWeight: 700}}>
          {title}
        </text>
        <TipMark x={x} y={22} text={title} bold anchor="start" />
      </g>
      <text x={x} y={42} className={s.ts} style={{fontFamily: 'var(--ifm-font-family-monospace)', fontSize: 10.5}}>
        {req}
      </text>
      <g {...tipProps(totalTip)}>
        <rect x={x} y={54} width={200} height={28} rx={6} fill={tint(MUTED, 6)} stroke={LINE} />
        <text x={x + 10} y={73} className={s.ts}>
          hits.total
        </text>
        <text x={x + 70} y={73} className={s.t} style={{fontWeight: 700}}>
          {total}
        </text>
        <text x={x + 70 + Array.from(total).length * 8 + 8} y={73} className={s.ts}>
          {totalNote}
        </text>
      </g>
      <text x={x} y={96} className={s.ts}>
        상위 10개 (점수 · 카테고리)
      </text>
      {rows.map(([score, cat], i) => {
        const y = ROW_Y0 + i * ROW_H;
        const zero = score === 0;
        const color = zero ? 'var(--vbad)' : 'var(--va)';
        const w = zero ? 3 : (score / MAX) * BAR_MAX;
        return (
          <g key={`${x}-${i}`}>
            <text x={x + 10} y={y + 14} textAnchor="end" className={s.ts}>
              {i + 1}
            </text>
            <rect x={x + 16} y={y + 3} width={w} height={14} rx={2} fill={tint(color, zero ? 60 : 30)} stroke={color} strokeWidth={1} />
            <text x={x + 16 + BAR_MAX + 6} y={y + 14} className={s.ts} style={{fill: zero ? 'var(--vbad)' : 'var(--ifm-font-color-base)', fontWeight: zero ? 600 : 400}}>
              {score.toFixed(1)}
            </text>
            <text x={x + 16 + BAR_MAX + 38} y={y + 14} className={s.ts}>
              {zero ? '단어 없음' : cat}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export default function QueryDslFilterShould() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="filter를 더하자 점수 0인 청크가 따라온 결과"
      caption="왼쪽은 should 두 개만 있던 쿼리, 오른쪽은 같은 쿼리에 filter(category = 인사)를 더한 결과입니다. filter가 생기면서 minimum_should_match 기본값이 1에서 0으로 바뀌어, 단어가 하나도 맞지 않는 인사 청크까지 결과가 됩니다. 점수는 설명용 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="두 열 비교. 왼쪽 should만: hits.total 37, 상위 10개 점수 11.8부터 5.1까지 모두 단어가 맞는 청크이고 카테고리가 섞여 있다. 오른쪽 filter 추가: hits.total 10,000 이상, 상위 10개 중 6개만 점수가 있고(10.4부터 2.7) 7위부터 10위는 점수 0인 인사 청크다."
        >
          <Column
            x={12}
            title="should만"
            req="should: [title, body]"
            total="37건"
            totalNote=""
            rows={BEFORE}
            tipProps={tipProps}
            colTip="should만 있는 bool: minimum_should_match 기본값이 1이라 제목이나 본문 중 하나에는 단어가 맞아야 결과가 됩니다. 여러 카테고리의 청크가 섞여 있습니다."
            totalTip="hits.total 37: 제목이나 본문에 연차, 이월, 기준 중 하나라도 맞은 청크 수입니다."
          />
          <line x1={232} y1={8} x2={232} y2={H - 30} stroke={LINE} strokeWidth={1} />
          <Column
            x={244}
            title="filter 추가 후"
            req="+ filter: [category = 인사]"
            total="10,000"
            totalNote="이상(gte)"
            rows={AFTER}
            tipProps={tipProps}
            colTip="filter가 들어간 bool: minimum_should_match 기본값이 0으로 바뀝니다. should는 맞으면 점수를 더하는 가산점일 뿐이고, filter만 통과하면 결과가 됩니다."
            totalTip="hits.total 10,000 이상: 인사 카테고리 청크 전체가 결과가 되었습니다. 기본으로 10,000건까지만 세고 relation이 gte로 나옵니다."
          />
          <g {...tipProps('7위부터 10위: 인사 카테고리이지만 제목과 본문에 질문의 단어가 하나도 없는 청크입니다. 점수 0으로 결과에 들어와 상위 10개를 채우고, agent-api가 그대로 LLM에 넘깁니다.')}>
            <rect x={258} y={ROW_Y0 + 6 * ROW_H - 2} width={190} height={4 * ROW_H + 2} rx={4} fill="none" stroke="var(--vbad)" strokeWidth={1.3} strokeDasharray="5 3" pointerEvents="all" />
            <text x={353} y={ROW_Y0 + 10 * ROW_H + 18} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 600}}>
              LLM에 그대로 넘어감
            </text>
            <TipMark x={353} y={ROW_Y0 + 10 * ROW_H + 18} text="LLM에 그대로 넘어감" size={11} />
          </g>
          <text x={12} y={H - 8} className={s.ts}>
            막대: 점수(0~12). 파랑은 단어가 맞은 청크, 빨강은 점수 0
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
