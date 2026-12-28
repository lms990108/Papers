import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 posts 인덱스를 매핑, 표, JSON 세 모습으로 보는 정적 그림.
// 세 칸 모두 필드별 색을 맞춘다: title 파랑, category 보라, view_count 주황.
// 좌표: viewBox 600 x 364, 위에서 아래로.

const W = 600;
const H = 364;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const MONO = 'var(--ifm-font-family-monospace)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
// JSON 값 글자색: 필드 색에 본문 글자색을 섞어 라이트·다크 모두 읽히게 한다.
const ink = (c) => `color-mix(in srgb, ${c} 80%, ${BASE})`;

// ①과 ②가 위아래로 이어져 보이도록 x, w를 함께 쓴다. _id는 매핑에 없는 열이다.
const ID_COL = {name: '_id', x: 20, w: 50};
const FIELDS = [
  {
    name: 'title',
    type: 'text',
    x: 70,
    w: 270,
    color: 'var(--va)',
    tip: 'text: 값을 단어로 잘라 넣습니다. 문장 속 단어로 검색할 수 있습니다.',
  },
  {
    name: 'category',
    type: 'keyword',
    x: 340,
    w: 120,
    color: 'var(--vc)',
    tip: 'keyword: 값을 자르지 않고 통째로 넣습니다. 값이 똑같은 문서를 고르거나 묶어 셀 때 씁니다.',
  },
  {
    name: 'view_count',
    type: 'integer',
    x: 460,
    w: 120,
    color: 'var(--vb)',
    tip: 'integer: 정수입니다. 크기를 비교하거나 정렬할 수 있습니다.',
  },
];

const ROWS = [
  {id: '1', values: ['휴가 신청 방법', 'HR', '80']},
  {id: '2', values: ['연차 휴가 일수', 'HR', '210']},
  {id: '3', values: ['연차 신청 절차', 'HR', '120']},
  {id: '4', values: ['출장 신청 방법 출장 신청 서식', '총무', '45']},
];

const ROW_Y = 130;
const ROW_H = 26;
const PICK = 2; // 3번 문서

export default function DocumentTableView() {
  const {tipProps, tipLayer} = useSvgTip();
  const [title, category, views] = FIELDS;
  const value = (field, text) => (
    <tspan style={{fill: ink(field.color), fontWeight: 700}}>{text}</tspan>
  );
  const jsonStyle = {fontFamily: MONO, fontSize: 12, whiteSpace: 'pre'};

  return (
    <Viz
      title="같은 인덱스를 매핑, 표, JSON으로 보기"
      caption="세 칸 모두 같은 posts 인덱스입니다. ES가 주고받는 것은 JSON이고, 표는 도구가 필드를 열로 펼쳐 보여 준 모습입니다. 강조한 행이 아래 JSON 문서입니다."
    >
      <div className={s.tipWrap}>
        <div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className={s.svg}
            role="img"
            aria-label="posts 인덱스를 세 가지로 보여 준다. 매핑에는 필드 title은 text, category는 keyword, view_count는 integer라고 적혀 있다. 표에는 _id, title, category, view_count 열과 문서 4건이 있다. 1번 휴가 신청 방법 HR 80, 2번 연차 휴가 일수 HR 210, 3번 연차 신청 절차 HR 120, 4번 출장 신청 방법 출장 신청 서식 총무 45. 강조한 3번 행은 _id가 3이고 _source에 title 연차 신청 절차, category HR, view_count 120을 담은 JSON 문서다."
          >
            <defs>
              <marker id="es-table-view-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={BASE} />
              </marker>
            </defs>

            {/* ① 매핑 */}
            <g {...tipProps('매핑: 인덱스에 어떤 필드가 있고 각 필드가 어떤 타입인지 적어 둔 스키마입니다.')}>
              <text x={20} y={18} className={s.t} style={{fontWeight: 700}}>① 매핑 (스키마)</text>
              <TipMark x={20} y={18} w={104} anchor="start" />
            </g>
            <text x={580} y={18} textAnchor="end" className={s.ts}>필드 이름과 타입</text>
            {FIELDS.map((f) => (
              <g key={f.name} {...tipProps(f.tip)}>
                <rect x={f.x} y={28} width={f.w} height={24} fill={tint(f.color, 18)} stroke={f.color} />
                <text x={f.x + f.w / 2} y={44} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fontFamily: MONO}}>{f.name}</text>
                <rect x={f.x} y={52} width={f.w} height={24} fill={tint(f.color, 6)} stroke={f.color} />
                <text x={f.x + f.w / 2} y={68} textAnchor="middle" className={s.t} style={{fontSize: 12, fontFamily: MONO}}>{f.type}</text>
                <TipMark x={f.x + f.w / 2} y={68} w={f.type.length * 7.2} />
              </g>
            ))}

            {/* ② 표 */}
            <text x={20} y={98} className={s.t} style={{fontWeight: 700}}>② 표로 펼친 모습</text>
            <text x={580} y={98} textAnchor="end" className={s.ts}>Kibana Discover, ES|QL</text>
            <rect x={ID_COL.x} y={106} width={ID_COL.w} height={24} fill="var(--ifm-color-emphasis-100)" stroke={LINE} />
            <text x={ID_COL.x + ID_COL.w / 2} y={122} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fontFamily: MONO}}>{ID_COL.name}</text>
            {FIELDS.map((f) => (
              <g key={f.name}>
                <rect x={f.x} y={106} width={f.w} height={24} fill={tint(f.color, 18)} stroke={LINE} />
                <text x={f.x + f.w / 2} y={122} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700, fontFamily: MONO}}>{f.name}</text>
              </g>
            ))}
            {ROWS.map((r, i) => {
              const y = ROW_Y + i * ROW_H;
              const on = i === PICK;
              return (
                <g key={r.id}>
                  <rect x={ID_COL.x} y={y} width={ID_COL.w} height={ROW_H} fill={SURF} stroke={LINE} />
                  <text x={ID_COL.x + ID_COL.w / 2} y={y + 17} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: on ? 700 : 400}}>{r.id}</text>
                  {FIELDS.map((f, j) => (
                    <g key={f.name}>
                      <rect x={f.x} y={y} width={f.w} height={ROW_H} fill={tint(f.color, on ? 14 : 5)} stroke={LINE} />
                      <text x={f.x + f.w / 2} y={y + 17} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: on ? 700 : 400}}>{r.values[j]}</text>
                    </g>
                  ))}
                </g>
              );
            })}
            <rect x={20} y={ROW_Y + PICK * ROW_H} width={560} height={ROW_H} fill="none" stroke={BASE} strokeWidth={2} />

            {/* 3번 행 → JSON: 4번 행을 가리지 않도록 왼쪽 여백으로 돌린다 */}
            <path d={`M 20 ${ROW_Y + PICK * ROW_H + ROW_H / 2} H 7 V 314 H 19`} fill="none" stroke={BASE} strokeWidth={1.6} markerEnd="url(#es-table-view-arrow)" />

            {/* ③ JSON */}
            <text x={20} y={262} className={s.t} style={{fontWeight: 700}}>③ 실제로 주고받는 모습 (JSON)</text>
            <text x={580} y={262} textAnchor="end" className={s.ts}>3번 문서 한 건</text>
            <rect x={20} y={272} width={560} height={84} rx={6} fill={SURF} stroke={BASE} strokeWidth={1.4} />
            <text x={34} y={296} className={s.t} style={jsonStyle}>{'{"_id": "3",'}</text>
            <text x={34} y={318} className={s.t} style={jsonStyle}>
              {' "_source": {"title": '}
              {value(title, '"연차 신청 절차"')}
              {', "category": '}
              {value(category, '"HR"')}
              {','}
            </text>
            <text x={34} y={340} className={s.t} style={jsonStyle}>
              {'             "view_count": '}
              {value(views, '120')}
              {'}}'}
            </text>
          </svg>
        </div>
        {tipLayer}
      </div>
    </Viz>
  );
}
