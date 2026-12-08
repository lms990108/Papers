import React, {useLayoutEffect, useEffect, useRef, useState} from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark, textWidth} from '../../SvgTip';

// 위: 한 문장에서 사람, 날짜, 장소 값(종류와 글자 구간)을 뽑아 쓰임으로 잇는 그림.
// 아래: 사전이 "서울대학교병원에"의 서울만 장소로 잡아 틀리는 경우와 정답(기관 이름 전체)을 나란히 보여 준다.
// 글자 위치는 "김민수는 3월 5일 서울 지점을 방문했다"의 0부터 센 번호이고 끝은 포함하지 않는다(김민수 0~3, 3월 5일 5~10, 서울 11~13).
// 좌표: viewBox 460 x 356. 위 패널 y 6~208, 구분선 y 218, 아래 패널 y 226~340.

const W = 460;
const H = 356;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const C_PER = 'var(--vc)';
const C_DATE = 'var(--vok)';
const C_LOC = 'var(--va)';
const C_ORG = 'var(--vb)';
const C_BAD = 'var(--vbad)';

const FS = 15; // 문장 글자 크기

// 문장 조각: kind가 있으면 값, blank는 공백(폭만 센다)
const SENT1 = [
  {t: '김민수', kind: 'per'},
  {t: '는 '},
  {t: '3월 5일', kind: 'date'},
  {t: ' '},
  {t: '서울', kind: 'loc'},
  {t: ' 지점을 방문했다'},
];
const KIND = {
  per: {name: '사람', c: C_PER},
  date: {name: '날짜', c: C_DATE},
  loc: {name: '장소', c: C_LOC},
};
const TABLE = [
  {kind: 'per', value: '김민수', span: '0~3', use: '이름 가리기'},
  {kind: 'date', value: '3월 5일', span: '5~10', use: '예약 날짜 채우기'},
  {kind: 'loc', value: '서울', span: '11~13', use: '메타데이터로 붙이기'},
];

const SENT2 = [
  {t: '서울', id: 'seoul'},
  {t: '대학교병원', id: 'rest'},
  {t: '에 갔다', id: 'tail'},
];

// 위 패널 배치
const HEAD1_Y = 20;
const S1_X = 14;
const S1_Y = 52;
const BR_Y = S1_Y + 9;
const KL_Y = BR_Y + 17;
const TB_Y = KL_Y + 18;
const TB_HEAD_H = 22;
const TB_ROW_Y = TB_Y + TB_HEAD_H + 4;
const TB_STEP = 28;
const TB_ROW_H = 24;
const TB_COL = [
  {x: 14, w: 60},
  {x: 78, w: 90},
  {x: 172, w: 80},
  {x: 256, w: 190},
];
const TOP_END = TB_ROW_Y + TB_STEP * TABLE.length;

// 아래 패널 배치
const DIV_Y = TOP_END + 8;
const HEAD2_Y = DIV_Y + 24;
const S2_X = 90;
const S2_Y = HEAD2_Y + 34;
const A_BR_Y = S2_Y + 9;
const A_LAB_Y = A_BR_Y + 17;
const B_BR_Y = A_LAB_Y + 14;
const B_LAB_Y = B_BR_Y + 17;

const TIP_H1 = '글에서 개체를 뽑는 일입니다. 개체마다 어느 구간인지(시작과 끝)와 어떤 종류인지를 정해야 프로그램이 쓸 수 있습니다.';
const TIP_SENT1 = '예약 에이전트가 받은 사용자 말입니다. 프로그램에는 이어진 문자열일 뿐이라, 이 안에서 누가, 언제, 어디를 가리키는 구간인지 찾아야 합니다.';
const tipEnt = (k, v) => `${v}: 종류가 ${KIND[k].name}인 구간입니다. 개체명 인식은 이런 구간의 시작과 끝, 종류를 정하는 일입니다.`;
const tipKind = (k) => `${KIND[k].name}: 개체의 종류(레이블)입니다. 사람, 날짜, 장소 외에 기관, 금액 같은 종류도 정해 둘 수 있습니다.`;
const TIP_COL = [
  '종류: 뽑은 개체가 사람, 날짜, 장소 중 무엇인지 나타냅니다.',
  '뽑은 개체: 문장에서 잘라 낸 글입니다.',
  '구간: 문장의 글자 위치입니다. 0부터 세고 끝 번호는 포함하지 않아서, 0~3이면 처음 세 글자(김민수)입니다.',
  '쓰임: 뽑은 개체를 에이전트가 어디에 쓰는지입니다.',
];
const tipRowCell = (r, c) =>
  [
    `${KIND[r.kind].name}: 이 줄에서 뽑은 개체의 종류입니다.`,
    `${r.value}: 문장에서 뽑아낸 개체입니다.`,
    `${r.value}는 문장의 ${r.span.replace('~', '번째 글자부터 ')}번째 글자 앞까지입니다. 글자 번호는 0부터 세고 끝은 포함하지 않습니다.`,
    `${r.use}: 뽑은 ${KIND[r.kind].name} 개체를 쓰는 곳입니다. 개체를 문자열이 아니라 구간으로 알아야 가능한 일입니다.`,
  ][c];
const TIP_H2 = '사전 방식이 틀리는 경우입니다. 사전은 단어 하나만 보고 앞뒤 글은 보지 않습니다.';
const TIP_SENT2 = '병원에 갔다는 문장입니다. 서울대학교병원은 띄어쓰기 없이 이어진 하나의 기관 이름입니다.';
const TIP_SEOUL = '서울: 사전에 장소로 등록된 단어입니다. 사전은 이 두 글자만 보고 장소로 처리합니다.';
const TIP_REST = '대학교병원: 사전은 이 부분을 개체의 일부로 보지 못해 그냥 남깁니다.';
const TIP_TAIL = '에 갔다: 개체가 아닌 부분입니다.';
const TIP_DICT_ROW = '사전 결과: 단어 하나만 보고 서울을 장소로 잡았습니다. 서울을 가리면 대학교병원이 남아 이름이 깨집니다.';
const TIP_DICT_LAB = '장소 (틀림): 서울은 기관 이름의 일부일 뿐인데 장소 개체로 잡았다는 뜻입니다.';
const TIP_ANS_ROW = '정답: 개체는 서울대학교병원 전체이고 종류는 기관입니다. 앞뒤 글을 읽어야 경계를 알 수 있습니다.';
const TIP_ANS_LAB = '기관 (정답): 서울대학교병원 전체가 기관 이름 하나입니다.';
const TIP_SIDE_A = '사전은 서울만 보고 장소로 처리해서, 개체의 경계와 종류가 모두 틀립니다.';
const TIP_SIDE_B = '문맥을 읽는 모델은 각 token의 앞뒤를 보고 개체의 시작, 속, 바깥을 정해서 경계와 종류를 함께 찾습니다.';

function Head({x, y, label, tip, w}) {
  return (
    <g {...tip}>
      <rect x={x - 2} y={y - 14} width={w} height={20} fill="none" pointerEvents="all" />
      <text x={x} y={y} className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={x} y={y} text={label} bold anchor="start" />
    </g>
  );
}

function Cell({x, y, w, h, label, fill = 'none', stroke = LINE, bold = false, textFill = BASE, tip, size = 13}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={1} pointerEvents="all" />
      <text x={x + w / 2} y={y + h / 2 + 4.5} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: bold ? 700 : 500, fontSize: size}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + h / 2 + 4.5} text={label} size={size} bold={bold} dy={3} />
    </g>
  );
}

// 괄호 모양 표시: 구간 아래에 긋는 선(양끝에 짧은 눈금)
function Bracket({x0, x1, y, color, sw = 2}) {
  return <path d={`M${x0} ${y - 4} L${x0} ${y} L${x1} ${y} L${x1} ${y - 4}`} fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" />;
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// 문장을 <text> 하나로 그리고(조각은 tspan), 조각마다 실제 x 위치와 폭을 브라우저에서 재서 돌려준다.
// 재기 전(서버 렌더 포함)에는 글자 폭 어림값으로 둔다. 글꼴이 달라도 괄호가 글자에 맞는다.
function useSentence(parts, x0) {
  const ref = useRef(null);
  const est = (() => {
    let x = x0;
    return parts.map((p) => {
      const w = textWidth(p.t, FS, !!p.kind);
      const out = {x, w};
      x += w;
      return out;
    });
  })();
  const [boxes, setBoxes] = useState(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || !el.getSubStringLength || !el.getStartPositionOfChar) return;
    try {
      let idx = 0;
      setBoxes(
        parts.map((p) => {
          const n = p.t.length;
          const out = {x: el.getStartPositionOfChar(idx).x, w: el.getSubStringLength(idx, n)};
          idx += n;
          return out;
        })
      );
    } catch (e) {
      setBoxes(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const b = boxes || est;
  return {ref, boxes: parts.map((p, i) => ({...p, ...b[i]}))};
}

function SentenceText({sref, parts, x, y}) {
  return (
    <text ref={sref} x={x} y={y} className={s.t} pointerEvents="none" style={{fontSize: FS, fill: BASE, whiteSpace: 'pre'}}>
      {parts.map((p, i) => (
        <tspan key={`tp-${i}`} style={p.kind || p.id === 'seoul' ? {fontWeight: 700} : undefined}>
          {p.t}
        </tspan>
      ))}
    </text>
  );
}

export default function NerSituation() {
  const {tipProps, tipLayer} = useSvgTip();
  const sen1 = useSentence(SENT1, S1_X);
  const sen2 = useSentence(SENT2, S2_X);
  const p1 = sen1.boxes;
  const p2 = sen2.boxes;
  const seoul = p2[0];
  const whole = {x: p2[0].x, w: p2[1].x + p2[1].w - p2[0].x};
  const end1 = p1[p1.length - 1].x + p1[p1.length - 1].w;
  const end2 = p2[2].x + p2[2].w;

  return (
    <Viz
      title="글에서 개체를 뽑는 일과, 사전이 틀리는 경우"
      caption="위쪽은 한 문장에서 사람, 날짜, 장소 개체를 구간과 종류로 뽑는 모습입니다. 아래쪽은 사전이 서울대학교병원의 서울만 장소로 잡아 틀리는 경우입니다. 글자 위치는 0부터 세고 끝은 포함하지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 김민수는 3월 5일 서울 지점을 방문했다라는 문장에서 사람 김민수, 날짜 3월 5일, 장소 서울을 구간으로 뽑는 그림이다. 표에는 김민수가 글자 0에서 3, 3월 5일이 5에서 10, 서울이 11에서 13이고, 각각 이름 가리기, 예약 날짜 채우기, 메타데이터로 붙이기에 쓰인다고 적혀 있다. 아래쪽은 서울대학교병원에 갔다라는 문장에서 사전은 서울만 장소로 잡아 틀리고, 정답은 서울대학교병원 전체가 기관 하나라는 것을 보여 준다."
        >
          {/* ---------- 위: 개체 뽑기 ---------- */}
          <Head x={14} y={HEAD1_Y} label="글에서 개체 뽑기" w={110} tip={tipProps(TIP_H1)} />

          {/* 문장: 값 아닌 부분은 문장 전체 hover, 값은 따로 hover. 글자는 맨 위에 그리되 마우스는 통과시킨다 */}
          <g {...tipProps(TIP_SENT1)}>
            <rect x={S1_X - 3} y={S1_Y - 18} width={end1 - S1_X + 6} height={24} fill="none" pointerEvents="all" />
          </g>
          {p1.map((p, i) => {
            if (!p.kind) return null;
            const k = KIND[p.kind];
            return (
              <g key={`e1-${i}`}>
                <g {...tipProps(tipEnt(p.kind, p.t))}>
                  <rect x={p.x - 2} y={S1_Y - 17} width={p.w + 4} height={BR_Y - S1_Y + 22} fill={tint(k.c, 16)} stroke="none" pointerEvents="all" rx={4} />
                  <Bracket x0={p.x} x1={p.x + p.w} y={BR_Y} color={k.c} />
                </g>
                <g {...tipProps(tipKind(p.kind))}>
                  <rect x={p.x + p.w / 2 - 20} y={KL_Y - 13} width={40} height={17} fill="none" pointerEvents="all" />
                  <text x={p.x + p.w / 2} y={KL_Y} textAnchor="middle" className={s.ts} style={{fill: k.c, fontWeight: 700}}>
                    {k.name}
                  </text>
                  <TipMark x={p.x + p.w / 2} y={KL_Y} text={k.name} size={11.5} bold dy={3} />
                </g>
              </g>
            );
          })}

          <SentenceText sref={sen1.ref} parts={SENT1} x={S1_X} y={S1_Y} />

          {/* 값 표 */}
          {['종류', '뽑은 개체', '구간', '쓰임'].map((h, c) => (
            <Cell key={`th-${h}`} x={TB_COL[c].x} y={TB_Y} w={TB_COL[c].w} h={TB_HEAD_H} label={h} fill="var(--ifm-color-emphasis-100)" bold size={12.5} tip={tipProps(TIP_COL[c])} />
          ))}
          {TABLE.map((r, i) => {
            const y = TB_ROW_Y + i * TB_STEP;
            const k = KIND[r.kind];
            return (
              <g key={`tr-${r.kind}`}>
                <Cell x={TB_COL[0].x} y={y} w={TB_COL[0].w} h={TB_ROW_H} label={k.name} fill={tint(k.c, 16)} stroke={k.c} bold textFill={BASE} tip={tipProps(tipRowCell(r, 0))} />
                <Cell x={TB_COL[1].x} y={y} w={TB_COL[1].w} h={TB_ROW_H} label={r.value} bold tip={tipProps(tipRowCell(r, 1))} />
                <Cell x={TB_COL[2].x} y={y} w={TB_COL[2].w} h={TB_ROW_H} label={r.span} tip={tipProps(tipRowCell(r, 2))} />
                <Cell x={TB_COL[3].x} y={y} w={TB_COL[3].w} h={TB_ROW_H} label={r.use} size={12.5} tip={tipProps(tipRowCell(r, 3))} />
              </g>
            );
          })}

          <line x1={14} y1={DIV_Y} x2={W - 14} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 사전이 틀리는 경우 ---------- */}
          <Head x={14} y={HEAD2_Y} label="사전이 틀리는 경우" w={130} tip={tipProps(TIP_H2)} />

          <g {...tipProps(TIP_SENT2)}>
            <rect x={S2_X - 3} y={S2_Y - 18} width={end2 - S2_X + 6} height={24} fill="none" pointerEvents="all" />
          </g>
          <g {...tipProps(TIP_SEOUL)}>
            <rect x={seoul.x - 2} y={S2_Y - 17} width={seoul.w + 4} height={24} fill={tint(C_BAD, 14)} pointerEvents="all" rx={4} />
          </g>
          <g {...tipProps(TIP_REST)}>
            <rect x={p2[1].x} y={S2_Y - 17} width={p2[1].w} height={24} fill="none" pointerEvents="all" />
          </g>
          <g {...tipProps(TIP_TAIL)}>
            <rect x={p2[2].x} y={S2_Y - 17} width={p2[2].w} height={24} fill="none" pointerEvents="all" />
          </g>
          <SentenceText sref={sen2.ref} parts={SENT2} x={S2_X} y={S2_Y} />

          {/* 사전 결과: 서울만 장소 */}
          <Head x={14} y={A_LAB_Y} label="사전" w={44} tip={tipProps(TIP_DICT_ROW)} />
          <g {...tipProps(TIP_DICT_LAB)}>
            <rect x={seoul.x - 8} y={A_BR_Y - 6} width={seoul.w + 16} height={A_LAB_Y - A_BR_Y + 10} fill="none" pointerEvents="all" />
            <Bracket x0={seoul.x} x1={seoul.x + seoul.w} y={A_BR_Y} color={C_BAD} />
            <text x={seoul.x + seoul.w / 2} y={A_LAB_Y} textAnchor="middle" className={s.ts} style={{fill: C_BAD, fontWeight: 700}}>
              장소 (틀림)
            </text>
            <TipMark x={seoul.x + seoul.w / 2} y={A_LAB_Y} text="장소 (틀림)" size={11.5} bold dy={3} />
          </g>
          <g {...tipProps(TIP_SIDE_A)}>
            <rect x={262} y={A_BR_Y - 6} width={184} height={20} fill="none" pointerEvents="all" />
            <text x={262} y={A_BR_Y + 9} className={s.ts}>
              서울만 보고 장소로 처리합니다
            </text>
          </g>

          {/* 정답: 서울대학교병원 전체가 기관 */}
          <Head x={14} y={B_LAB_Y} label="정답" w={44} tip={tipProps(TIP_ANS_ROW)} />
          <g {...tipProps(TIP_ANS_LAB)}>
            <rect x={whole.x - 8} y={B_BR_Y - 6} width={whole.w + 16} height={B_LAB_Y - B_BR_Y + 10} fill="none" pointerEvents="all" />
            <Bracket x0={whole.x} x1={whole.x + whole.w} y={B_BR_Y} color={C_ORG} />
            <text x={whole.x + whole.w / 2} y={B_LAB_Y} textAnchor="middle" className={s.ts} style={{fill: C_ORG, fontWeight: 700}}>
              기관 (정답)
            </text>
            <TipMark x={whole.x + whole.w / 2} y={B_LAB_Y} text="기관 (정답)" size={11.5} bold dy={3} />
          </g>
          <g {...tipProps(TIP_SIDE_B)}>
            <rect x={262} y={B_BR_Y - 6} width={184} height={20} fill="none" pointerEvents="all" />
            <text x={262} y={B_BR_Y + 9} className={s.ts}>
              개체는 서울대학교병원 전체
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
