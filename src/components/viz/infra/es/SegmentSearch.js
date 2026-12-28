import React, {useState} from 'react';
import {Viz, Controls, Btn, Note, styles as s} from '../../Viz';

// 검색어 하나를 segment마다 따로 찾은 뒤 결과를 합치는 과정.
// 단계: 0 검색 전 / 1 각 segment의 역색인에서 찾기 / 2 후보를 점수순으로 합치기 / 3 _source에서 _id와 title 읽기.
// 색: 검색어와 맞은 줄 파랑(--va, 굵은 테두리), _source에서 읽은 값 초록(--vok, 굵은 글씨).
// 좌표: viewBox 600 x 450. 검색어 y 8~40, segment 상자 y 70~262(x 8~296, 304~592), 결과 상자 y 290~442.

const W = 600;
const H = 450;
const MAXSTEP = 3;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SEGMENTS = [
  {
    name: 'segment _0',
    x: 8,
    index: [
      ['방법', '0'],
      ['신청', '0, 2'],
      ['연차', '1, 2'],
      ['일수', '1'],
      ['절차', '2'],
      ['휴가', '0, 1'],
    ],
  },
  {
    name: 'segment _1',
    x: 304,
    index: [
      ['방법', '0'],
      ['서식', '0'],
      ['신청', '0'],
      ['출장', '0'],
    ],
  },
];

const TITLES = {
  1: '휴가 신청 방법',
  2: '연차 휴가 일수',
  3: '연차 신청 절차',
  4: '출장 신청 방법 출장 신청 서식',
};

const QUERIES = ['출장', '신청', '연차 신청'];

// 점수순으로 미리 정렬해 둔 결과
const RESULTS = {
  출장: [{seg: 1, num: 0, id: 4, score: '1.417'}],
  신청: [
    {seg: 1, num: 0, id: 4, score: '0.420'},
    {seg: 0, num: 0, id: 1, score: '0.388'},
    {seg: 0, num: 2, id: 3, score: '0.388'},
  ],
  '연차 신청': [
    {seg: 0, num: 2, id: 3, score: '1.143'},
    {seg: 0, num: 1, id: 2, score: '0.755'},
    {seg: 1, num: 0, id: 4, score: '0.420'},
    {seg: 0, num: 0, id: 1, score: '0.388'},
  ],
};

const START = '검색 전입니다. segment마다 자기 문서만 담은 역색인이 따로 있습니다.';

const NOTES = {
  출장: [
    START,
    'ES는 처음부터 _0과 _1 모두에서 "출장"을 찾습니다. _0의 역색인은 자기 문서만 알기 때문에 "출장" 줄이 없고, _1을 가리키지도 않습니다. _1에서는 내부 번호 0을 찾습니다.',
    '_0은 0건이라 보낼 후보가 없습니다. _1의 후보 1건이 그대로 결과가 됩니다.',
    '찾아 둔 "_1의 0번"으로 _1의 _source를 읽어 _id 4와 title을 채웁니다.',
  ],
  신청: [
    START,
    '두 segment 모두에 "신청" 줄이 있습니다. _0에서는 내부 번호 0과 2를, _1에서는 내부 번호 0을 찾습니다.',
    '양쪽 후보 3건을 점수가 큰 순서로 합칩니다. _1의 0번이 1위입니다. _0의 두 건은 점수가 같습니다.',
    '각 후보가 나온 segment의 _source에서 _id와 title을 읽습니다. _0의 0번과 _1의 0번은 서로 다른 문서입니다.',
  ],
  '연차 신청': [
    START,
    '검색어를 "연차"와 "신청"으로 나눠 segment마다 찾습니다. _0에서는 두 줄에서 내부 번호 0, 1, 2가 나오고, _1에서는 "신청" 줄의 0만 나옵니다.',
    '후보 4건을 점수가 큰 순서로 합칩니다. 두 단어가 모두 맞은 _0의 2번이 1위이고, segment는 순서에 영향을 주지 않아 _1의 0번이 _0의 후보 사이에 들어갑니다.',
    '각 후보가 나온 segment의 _source에서 _id와 title을 읽어 결과를 완성합니다.',
  ],
};

export default function SegmentSearch() {
  const [query, setQuery] = useState(QUERIES[0]);
  const [step, setStep] = useState(0);
  const tokens = query.split(' ');
  const rows = RESULTS[query];
  const hits = [0, 1].map((si) => rows.filter((r) => r.seg === si).length);
  const pick = (q) => {
    setQuery(q);
    setStep(0);
  };

  return (
    <Viz
      title="검색어 하나를 segment마다 따로 찾는다"
      caption="두 역색인은 서로를 가리키지 않습니다. 찾은 곳의 번호는 그 segment 안에서만 쓰는 내부 번호입니다."
    >
      <Controls>
        {QUERIES.map((q) => (
          <Btn key={q} on={query === q} onClick={() => pick(q)}>{q}</Btn>
        ))}
      </Controls>
      <Controls>
        <Btn onClick={() => setStep(Math.min(MAXSTEP, step + 1))}>다음 걸음</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>이전 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
        <span>{step} / {MAXSTEP}</span>
      </Controls>
      <div>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label={`검색어 ${query}, ${step}단계. ${NOTES[query][step]}`}>
          <defs>
            <marker id="es-segsearch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--va)" />
            </marker>
          </defs>

          <rect x={210} y={8} width={180} height={32} rx={8} fill={tint('var(--va)', 12)} stroke="var(--va)" strokeWidth={1.5} />
          <text x={300} y={29} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{`검색어: ${query}`}</text>

          {step >= 1
            ? [[240, 152], [360, 448]].map(([x1, x2]) => (
                <line key={x1} x1={x1} y1={40} x2={x2} y2={68} stroke="var(--va)" strokeWidth={1.5} markerEnd="url(#es-segsearch-arrow)" />
              ))
            : null}

          {SEGMENTS.map((seg, si) => (
            <g key={seg.name}>
              <rect x={seg.x} y={70} width={288} height={192} rx={10} fill="none" stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.2} />
              <text x={seg.x + 12} y={89} className={s.t} style={{fontWeight: 700}}>{seg.name}</text>
              <text x={seg.x + 276} y={89} textAnchor="end" className={s.ts}>역색인</text>
              <text x={seg.x + 66} y={108} textAnchor="middle" className={s.ts}>단어</text>
              <text x={seg.x + 144} y={108} className={s.ts}>내부 번호</text>
              <line x1={seg.x + 12} y1={113} x2={seg.x + 276} y2={113} stroke={LINE} />
              {seg.index.map(([word, nums], i) => {
                const y = 116 + i * 20;
                const on = step >= 1 && tokens.indexOf(word) >= 0;
                const style = {fontSize: 12, fontWeight: on ? 700 : 400};
                return (
                  <g key={word}>
                    {on ? <rect x={seg.x + 12} y={y + 1} width={264} height={18} rx={5} fill={tint('var(--va)', 18)} stroke="var(--va)" strokeWidth={1.8} /> : null}
                    <text x={seg.x + 66} y={y + 14.5} textAnchor="middle" className={s.t} style={style}>{word}</text>
                    <text x={seg.x + 108} y={y + 14.5} textAnchor="middle" className={s.ts}>→</text>
                    <text x={seg.x + 144} y={y + 14.5} className={s.t} style={style}>{nums}</text>
                  </g>
                );
              })}
              {step >= 1 ? (
                <text x={seg.x + 144} y={253} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700}}>
                  {hits[si] === 0 ? '일치하는 단어 없음 → 0건' : `후보 ${hits[si]}건`}
                </text>
              ) : null}
            </g>
          ))}

          {step >= 2
            ? SEGMENTS.map((seg, si) =>
                hits[si] > 0 ? (
                  <line key={seg.name} x1={seg.x + 144} y1={262} x2={seg.x + 144} y2={288} stroke="var(--va)" strokeWidth={1.5} markerEnd="url(#es-segsearch-arrow)" />
                ) : null,
              )
            : null}

          <rect x={8} y={290} width={584} height={152} rx={10} fill="none" stroke={LINE} strokeWidth={1.2} />
          <text x={20} y={310} className={s.t} style={{fontWeight: 700}}>합친 결과</text>
          {step < 2 ? (
            <text x={300} y={378} textAnchor="middle" className={s.ts}>아직 결과가 없습니다</text>
          ) : (
            <g>
              <text x={40} y={330} textAnchor="middle" className={s.ts}>순위</text>
              <text x={116} y={330} textAnchor="middle" className={s.ts}>찾은 곳</text>
              <text x={196} y={330} textAnchor="middle" className={s.ts}>점수</text>
              {step >= 3 ? (
                <g>
                  <text x={262} y={330} textAnchor="middle" className={s.ts}>_id</text>
                  <text x={306} y={330} className={s.ts}>title (_source에서 읽음)</text>
                </g>
              ) : null}
              <line x1={20} y1={336} x2={580} y2={336} stroke={LINE} />
              {rows.map((r, i) => {
                const y = 340 + i * 24;
                return (
                  <g key={r.id}>
                    <text x={40} y={y + 16} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{i + 1}</text>
                    <text x={116} y={y + 16} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{`_${r.seg}의 ${r.num}번`}</text>
                    <text x={196} y={y + 16} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{r.score}</text>
                    {step >= 3 ? (
                      <g>
                        <rect x={240} y={y + 1} width={340} height={21} rx={5} fill={tint('var(--vok)', 14)} stroke="var(--vok)" strokeWidth={1.5} />
                        <text x={262} y={y + 16} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700}}>{r.id}</text>
                        <text x={306} y={y + 16} className={s.t} style={{fontSize: 12, fontWeight: 700}}>{TITLES[r.id]}</text>
                      </g>
                    ) : null}
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>
      <Note>{NOTES[query][step]}</Note>
    </Viz>
  );
}
