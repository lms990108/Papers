import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 본문과 질의를 standard 분석기와 nori 분석기로 자른 token 비교.
// 본문 "연차휴가의 사용 기한", 질의 "연차휴가 기한".
// standard: 본문 [연차휴가의, 사용, 기한], 질의 [연차휴가, 기한] → 맞는 token 기한 하나.
// nori: 본문 [연차, 휴가, 사용, 기한], 질의 [연차, 휴가, 기한] → 셋 모두 맞음.
// 색: 맞은 token 초록(--vok), 안 맞은 질의 token 빨강(--vbad), 그 밖 회색.
// 좌표: viewBox 460 x 300.

const W = 460;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CHAR = 13;
const PAD = 14;
const GAP = 6;
const chipW = (t) => Array.from(t).length * CHAR + PAD;

function Chips({x, y, items}) {
  let cx = x;
  return items.map((it) => {
    const w = chipW(it.t);
    const left = cx;
    cx += w + GAP;
    const color = it.state === 'hit' ? 'var(--vok)' : it.state === 'miss' ? 'var(--vbad)' : MUTED;
    const fillP = it.state === 'plain' ? 6 : 18;
    return (
      <g key={`${it.t}-${left}`}>
        <rect x={left} y={y - 15} width={w} height={22} rx={5} fill={tint(color, fillP)} stroke={color} strokeWidth={1.2} strokeDasharray={it.state === 'miss' ? '4 3' : undefined} />
        <text x={left + w / 2} y={y} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontSize: 12}}>
          {it.t}
        </text>
      </g>
    );
  });
}

const ROWS = [
  {
    y: 60,
    name: 'standard 분석기',
    sub: '매핑 없이 넣었을 때의 기본',
    doc: [{t: '연차휴가의', state: 'plain'}, {t: '사용', state: 'plain'}, {t: '기한', state: 'hit'}],
    query: [{t: '연차휴가', state: 'miss'}, {t: '기한', state: 'hit'}],
    score: '1 / 2',
    good: false,
    tip: 'standard 분석기: 공백과 문장부호에서 끊고 소문자로 바꿉니다. 한국어 조사를 떼지 않아 "연차휴가의"가 token 하나로 남습니다.',
    resultTip: '질의 token 두 개 중 "기한" 하나만 맞습니다. "연차휴가"와 "연차휴가의"는 글자 하나 차이로 다른 token입니다. 기한이라는 말만 들어간 청크들과 점수 차이가 거의 나지 않습니다.',
  },
  {
    y: 170,
    name: 'nori 분석기',
    sub: '한국어 형태소 분석',
    doc: [{t: '연차', state: 'hit'}, {t: '휴가', state: 'hit'}, {t: '사용', state: 'plain'}, {t: '기한', state: 'hit'}],
    query: [{t: '연차', state: 'hit'}, {t: '휴가', state: 'hit'}, {t: '기한', state: 'hit'}],
    score: '3 / 3',
    good: true,
    tip: 'nori 분석기: 형태소 사전으로 "연차휴가의"를 연차, 휴가, 의로 나누고 품사 필터가 조사 "의"를 버립니다. 질의도 같은 규칙으로 잘립니다.',
    resultTip: '질의 token 세 개가 모두 본문 token과 맞습니다. 색인할 때와 검색할 때 같은 분석기를 거쳤기 때문입니다.',
  },
];

export default function MappingAnalyzerTokenMismatch() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="같은 본문과 질의, 분석기에 따라 달라지는 token"
      caption="본문 '연차휴가의 사용 기한'과 질의 '연차휴가 기한'을 두 분석기로 잘랐습니다. 초록은 본문과 질의에 모두 있는 token, 빨간 점선은 질의에만 있어 맞지 않는 token입니다. standard 분석기는 조사를 떼지 않아 '연차휴가'가 맞지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 standard 분석기: 본문 token은 연차휴가의, 사용, 기한이고 질의 token은 연차휴가, 기한이라 기한 하나만 맞는다. 아래쪽 nori 분석기: 본문 token은 연차, 휴가, 사용, 기한이고 질의 token은 연차, 휴가, 기한이라 셋 모두 맞는다."
        >
          <text x={16} y={22} className={s.ts}>
            본문: <tspan style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>연차휴가의 사용 기한</tspan>
            <tspan dx={18}>질의: </tspan>
            <tspan style={{fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>연차휴가 기한</tspan>
          </text>

          {ROWS.map((r) => (
            <g key={r.name}>
              <rect x={8} y={r.y - 22} width={W - 16} height={100} rx={8} fill={r.good ? tint('var(--vok)', 4) : tint('var(--vbad)', 4)} stroke={LINE} strokeWidth={1} />
              <g {...tipProps(r.tip)}>
                <text x={20} y={r.y} className={s.t} style={{fontWeight: 700}}>
                  {r.name}
                </text>
                <TipMark x={20} y={r.y} text={r.name} bold anchor="start" />
                <text x={20 + Array.from(r.name).length * 10 + 24} y={r.y} className={s.ts}>
                  {r.sub}
                </text>
              </g>
              <text x={20} y={r.y + 32} className={s.ts}>본문</text>
              <Chips x={60} y={r.y + 32} items={r.doc} />
              <text x={20} y={r.y + 64} className={s.ts}>질의</text>
              <Chips x={60} y={r.y + 64} items={r.query} />
              <g {...tipProps(r.resultTip)}>
                <rect x={356} y={r.y + 18} width={84} height={52} rx={6} fill={tint(r.good ? 'var(--vok)' : 'var(--vbad)', 14)} stroke={r.good ? 'var(--vok)' : 'var(--vbad)'} strokeWidth={1.2} />
                <text x={398} y={r.y + 38} textAnchor="middle" className={s.ts}>
                  맞은 질의 token
                </text>
                <text x={398} y={r.y + 60} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {r.score}
                </text>
                <TipMark x={398} y={r.y + 60} text={r.score} bold />
              </g>
            </g>
          ))}

          {/* 범례 */}
          <rect x={16} y={276} width={14} height={11} rx={2} fill={tint('var(--vok)', 18)} stroke="var(--vok)" />
          <text x={36} y={286} className={s.ts}>본문과 질의에 모두 있음</text>
          <rect x={186} y={276} width={14} height={11} rx={2} fill={tint('var(--vbad)', 18)} stroke="var(--vbad)" strokeDasharray="3 2" />
          <text x={206} y={286} className={s.ts}>질의에만 있음</text>
          <rect x={300} y={276} width={14} height={11} rx={2} fill={tint(MUTED, 6)} stroke={MUTED} />
          <text x={320} y={286} className={s.ts}>본문에만 있음</text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
