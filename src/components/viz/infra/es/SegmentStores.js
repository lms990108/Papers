import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 문서 3의 필드가 segment 안의 네 저장소(역색인, doc values, BKD tree, _source)로 나뉘어 들어간다.
// 선이 서로 엇갈리지 않도록 왼쪽 필드 순서와 오른쪽 저장소 순서를 맞췄다.
// 좌표: viewBox 600 x 390. 왼쪽 상자 x 8~200, 선 구간 x 188~284, segment x 270~592.

const W = 600;
const H = 390;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const FIELDS = [
  {y: 58, name: 'title (text)', value: '"연차 신청 절차"', color: 'var(--va)'},
  {y: 136, name: 'category (keyword)', value: '"HR"', color: 'var(--vc)'},
  {y: 214, name: 'view_count (integer)', value: '120', color: 'var(--vb)'},
  {y: 308, name: '문서 전체', value: 'JSON 원문', color: 'var(--vok)'},
];

const STORES = [
  {
    y: 36,
    name: '역색인',
    use: '단어로 찾기',
    lines: ['연차 → 2, 3', '신청 → 1, 3, 4'],
    tip: '역색인: 단어마다 그 단어가 든 문서 목록을 적어 둔 표입니다. text 필드는 token으로 잘라 넣고, keyword 필드는 값 전체를 단어 하나로 넣습니다.',
  },
  {
    y: 120,
    name: 'doc values (열 단위)',
    use: '정렬·집계',
    lines: ['category: HR, HR, HR, 총무', 'view_count: 80, 210, 120, 45'],
    tip: 'doc values: 필드별로 값을 문서 1, 2, 3, 4 순서로 모아 둔 열 단위 저장소입니다. 한 필드를 여러 문서에 걸쳐 읽는 정렬과 집계에 씁니다.',
  },
  {
    y: 204,
    name: 'BKD tree',
    use: '숫자·날짜 범위',
    lines: ['view_count: 45, 80 | 120, 210', '(값 순서로 묶어 둠)'],
    tip: 'BKD tree: 숫자를 값 순서로 묶음에 나눠 담습니다. "100 이상"을 찾을 때 범위에 들지 않는 묶음은 건너뜁니다.',
  },
  {
    y: 288,
    name: '_source',
    use: '결과에 원문 돌려주기',
    lines: ['3 → {"title": "연차 신청 절차",', '     "category": "HR", …}'],
    tip: '_source: 넣을 때 보낸 JSON 원문을 그대로 보관합니다. 검색으로 문서 번호를 찾은 뒤 결과에 내용을 채울 때 읽습니다.',
  },
];

// [출발 y, 도착 y, 색]
const EDGES = [
  [78, 66, 'var(--va)', 'a'],
  [150, 90, 'var(--vc)', 'c'],
  [164, 150, 'var(--vc)', 'c'],
  [228, 174, 'var(--vb)', 'b'],
  [242, 240, 'var(--vb)', 'b'],
  [328, 324, 'var(--vok)', 'ok'],
];

export default function SegmentStores() {
  const {tipProps, tipLayer} = useSvgTip();
  return (
    <Viz
      title="문서 한 건이 segment 안에서 여러 모양으로 저장된다"
      caption="왼쪽 문서 3의 필드가 오른쪽의 어느 저장소로 가는지를 선으로 이었습니다. 저장소 안의 예는 문서 1~4를 모두 넣은 상태입니다."
    >
      <div className={s.tipWrap}>
        <div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className={s.svg}
            role="img"
            aria-label="문서 3의 title은 역색인으로, category는 역색인과 doc values로, view_count는 doc values와 BKD tree로, 문서 전체는 _source로 저장된다. 네 저장소는 모두 한 segment 안에 있다."
          >
            <defs>
              {['a', 'b', 'c', 'ok'].map((k) => (
                <marker key={k} id={`es-stores-arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={`var(--v${k})`} />
                </marker>
              ))}
            </defs>

            <rect x={8} y={30} width={192} height={326} rx={8} fill="none" stroke={LINE} strokeDasharray="4 3" />
            <text x={18} y={20} className={s.t} style={{fontWeight: 700}}>JSON 문서 3</text>
            {FIELDS.map((f) => (
              <g key={f.name}>
                <rect x={18} y={f.y} width={170} height={40} rx={6} fill={tint(f.color, 12)} stroke={f.color} strokeWidth={1.2} />
                <text x={28} y={f.y + 16} className={s.ts}>{f.name}</text>
                <text x={28} y={f.y + 33} className={s.t} style={{fontSize: 12}}>{f.value}</text>
              </g>
            ))}

            <rect x={270} y={28} width={322} height={350} rx={10} fill="none" stroke="var(--ifm-color-emphasis-600)" strokeWidth={1.4} />
            <text x={282} y={20} className={s.t} style={{fontWeight: 700}}>segment</text>
            {STORES.map((st) => (
              <g key={st.name} {...tipProps(st.tip)}>
                <rect x={284} y={st.y} width={296} height={76} rx={6} fill={SURF} stroke={LINE} strokeWidth={1.2} />
                <text x={296} y={st.y + 20} className={s.t} style={{fontWeight: 700}}>{st.name}</text>
                <TipMark x={296} y={st.y + 20} text={st.name} bold anchor="start" />
                <text x={570} y={st.y + 20} textAnchor="end" className={s.ts}>쓰는 일: {st.use}</text>
                {st.lines.map((l, i) => (
                  <text key={l} x={296} y={st.y + 44 + i * 19} className={s.t} style={{fontFamily: MONO, fontSize: 11.5, whiteSpace: 'pre'}}>{l}</text>
                ))}
              </g>
            ))}

            {EDGES.map(([y1, y2, color, k]) => (
              <line key={`${y1}-${y2}`} x1={188} y1={y1} x2={282} y2={y2} stroke={color} strokeWidth={1.5} markerEnd={`url(#es-stores-arrow-${k})`} />
            ))}
          </svg>
        </div>
        {tipLayer}
      </div>
    </Viz>
  );
}
