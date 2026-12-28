import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 게시글 한 건(id 3)이 DB 행 → JSON 문서 → 인덱스 posts → 검색 → 결과로 가는 흐름.
// 점수는 게시글 4건으로 "연차 신청"을 검색했을 때의 BM25 값: 3번 1.14, 2번 0.75, 4번 0.42, 1번 0.39.
// 좌표: viewBox 600 x 500, 위에서 아래로.

const W = 600;
const H = 500;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COLS = [
  {name: 'id', value: '3', x: 20, w: 60},
  {name: '제목', value: '연차 신청 절차', x: 80, w: 200},
  {name: '분류', value: 'HR', x: 280, w: 80},
  {name: '조회', value: '120', x: 360, w: 80},
];

const CARDS = [
  {id: 1, lines: ['휴가 신청 방법']},
  {id: 2, lines: ['연차 휴가 일수']},
  {id: 3, lines: ['연차 신청 절차']},
  {id: 4, lines: ['출장 신청 방법', '출장 신청 서식']},
];

const RESULTS = [
  {rank: 1, id: 3, title: '연차 신청 절차', score: '1.14'},
  {rank: 2, id: 2, title: '연차 휴가 일수', score: '0.75'},
  {rank: 3, id: 4, title: '출장 신청 방법 출장 신청 서식', score: '0.42'},
  {rank: 4, id: 1, title: '휴가 신청 방법', score: '0.39'},
];

function Down({y1, y2, label}) {
  return (
    <g>
      <line x1={230} y1={y1} x2={230} y2={y2} stroke={MUTED} strokeWidth={1.4} markerEnd="url(#es-journey-arrow)" />
      <text x={244} y={(y1 + y2) / 2 + 4} className={s.ts}>{label}</text>
    </g>
  );
}

export default function DocumentJourney() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="게시글 한 건이 검색 결과로 나오기까지"
      caption="원본은 게시판 DB에 그대로 있고, Elasticsearch에는 검색에 쓰려고 만든 사본을 넣습니다. 주황은 3번 글을 따라간 표시입니다. 점수는 게시글 4건만 넣고 '연차 신청'을 검색했을 때의 값입니다."
    >
      <div className={s.tipWrap}>
        <div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className={s.svg}
            role="img"
            aria-label="게시판 DB의 id 3 행(연차 신청 절차, HR, 조회 120)을 앱이 JSON 문서로 만들어 PUT posts/_doc/3으로 보낸다. Elasticsearch 인덱스 posts에는 문서 1부터 4가 있다. 사용자가 연차 신청을 검색하면 3번, 2번, 4번, 1번 순서로 점수 1.14, 0.75, 0.42, 0.39의 결과가 나온다."
          >
            <defs>
              <marker id="es-journey-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={MUTED} />
              </marker>
            </defs>

            {/* ① DB 행 */}
            <text x={20} y={18} className={s.t} style={{fontWeight: 700}}>① 게시판 DB의 행 (원본)</text>
            {COLS.map((c) => (
              <g key={c.name}>
                <rect x={c.x} y={28} width={c.w} height={22} fill="var(--ifm-color-emphasis-100)" stroke={LINE} />
                <text x={c.x + c.w / 2} y={43} textAnchor="middle" className={s.ts}>{c.name}</text>
                <rect x={c.x} y={50} width={c.w} height={24} fill={tint('var(--vb)', 12)} stroke={LINE} />
                <text x={c.x + c.w / 2} y={66} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{c.value}</text>
              </g>
            ))}
            <Down y1={76} y2={102} label="앱이 행을 읽어 JSON 문서로 만듭니다" />

            {/* ② JSON 문서 */}
            <g {...tipProps('PUT posts/_doc/3: posts 인덱스에 id가 3인 문서를 넣으라는 요청입니다. 같은 id로 다시 보내면 그 문서가 새 내용으로 바뀝니다.')}>
              <rect x={20} y={106} width={560} height={56} rx={6} fill={tint('var(--vb)', 8)} stroke="var(--vb)" strokeWidth={1.2} />
              <text x={34} y={128} className={s.t} style={{fontWeight: 700, fontFamily: MONO, fontSize: 12}}>② PUT posts/_doc/3</text>
              <TipMark x={34} y={128} w={140} anchor="start" />
              <text x={34} y={150} className={s.t} style={{fontFamily: MONO, fontSize: 12}}>
                {'{"title": "연차 신청 절차", "category": "HR", "view_count": 120}'}
              </text>
            </g>
            <Down y1={164} y2={188} label="Elasticsearch에 보냅니다" />

            {/* ③ 인덱스 */}
            <rect x={10} y={192} width={580} height={92} rx={8} fill={tint('var(--va)', 5)} stroke="var(--va)" strokeWidth={1.2} />
            <text x={20} y={210} className={s.t} style={{fontWeight: 700}}>③ Elasticsearch 인덱스 posts (검색용 사본)</text>
            {CARDS.map((c, i) => {
              const x = 20 + i * 142;
              const on = c.id === 3;
              const color = on ? 'var(--vb)' : 'var(--va)';
              return (
                <g key={c.id}>
                  <rect x={x} y={218} width={134} height={58} rx={6} fill={tint(color, on ? 16 : 6)} stroke={color} strokeWidth={on ? 1.8 : 1} />
                  <text x={x + 67} y={234} textAnchor="middle" className={s.ts}>문서 {c.id}</text>
                  {c.lines.map((l, j) => (
                    <text key={l} x={x + 67} y={252 + j * 16} textAnchor="middle" className={s.t} style={{fontSize: 12}}>{l}</text>
                  ))}
                </g>
              );
            })}
            <Down y1={286} y2={310} label="인덱스에서 찾습니다" />

            {/* ④ 검색 */}
            <rect x={120} y={314} width={220} height={30} rx={15} fill={SURF} stroke="var(--vc)" strokeWidth={1.4} />
            <text x={230} y={333} textAnchor="middle" className={s.t}>
              ④ 사용자 검색: <tspan style={{fontWeight: 700}}>연차 신청</tspan>
            </text>
            <Down y1={346} y2={368} label="점수가 높은 순서로 돌려줍니다" />

            {/* ⑤ 결과 */}
            <text x={20} y={384} className={s.t} style={{fontWeight: 700}}>⑤ 검색 결과</text>
            <text x={566} y={384} textAnchor="end" className={s.ts}>점수</text>
            {RESULTS.map((r, i) => {
              const y = 392 + i * 27;
              const on = r.id === 3;
              return (
                <g key={r.id}>
                  <rect x={20} y={y} width={560} height={23} rx={5} fill={on ? tint('var(--vb)', 16) : SURF} stroke={on ? 'var(--vb)' : LINE} />
                  <text x={34} y={y + 16} className={s.t} style={{fontWeight: 700, fontSize: 12}}>{r.rank}위</text>
                  <text x={80} y={y + 16} className={s.ts}>문서 {r.id}</text>
                  <text x={140} y={y + 16} className={s.t} style={{fontSize: 12}}>{r.title}</text>
                  <text x={566} y={y + 16} textAnchor="end" className={s.t} style={{fontSize: 12}}>{r.score}</text>
                </g>
              );
            })}
          </svg>
        </div>
        {tipLayer}
      </div>
    </Viz>
  );
}
