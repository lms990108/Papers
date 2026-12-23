import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// "인원수를 JSON으로 알려 줘"라는 부탁에 모델이 쓸 수 있는 글 여섯 가지와, 그 글을 book(passengers: int)에 그대로 넘겼을 때 일어나는 일을 보여 주는 정적 상황 그림.
// 색: 성공은 초록(--vok), 예외는 빨강(--vbad).
// 좌표: viewBox 460 x 410. 머리말 y 0~56, 행 6개(y 62부터 줄 간격 48), 아래 설명 y 360부터.

const W = 460;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const MONO = {fontFamily: 'var(--ifm-font-family-monospace)'};

const ROW0 = 64;
const ROW_H = 40;
const ROW_STEP = 48;
const L_X = 14;
const L_W = 270;
const R_X = 306;
const R_W = 140;

const ROWS = [
  {
    lines: [{t: '{"passengers": 2}', mono: true}],
    ok: true,
    head: '호출 성공',
    why: 'passengers = 2',
    tipText: '부탁한 그대로 나온 글입니다. 대부분의 호출은 이렇게 나옵니다.',
    tipRes: '글이 JSON으로 읽히고 passengers가 정수 2라서 book(2)가 그대로 실행됩니다.',
  },
  {
    lines: [{t: '{"passengers": "two"}', mono: true}],
    ok: false,
    head: '타입 예외',
    why: '정수가 아니라 문자열',
    tipText: 'JSON 모양은 맞지만 값이 숫자가 아니라 글자 "two"입니다.',
    tipRes: 'JSON 파싱은 통과하지만, book이 정수를 기대해서 문자열을 받으면 예외를 냅니다.',
  },
  {
    lines: [{t: '다음은 요청하신 JSON입니다:', mono: false}, {t: '{"passengers": 2}', mono: true}],
    ok: false,
    head: 'JSON 파싱 예외',
    why: '앞 문장이 붙어 있음',
    tipText: 'JSON 앞에 안내 문장이 붙은 글입니다. 내용은 맞지만 글 전체는 JSON이 아닙니다.',
    tipRes: '글 전체를 JSON으로 읽으려 하면 첫 글자("다")에서 파싱이 실패합니다.',
  },
  {
    lines: [{t: '```json {"passengers": 2} ```', mono: true}],
    ok: false,
    head: 'JSON 파싱 예외',
    why: '코드 블록 표시가 붙음',
    tipText: '마크다운 코드 블록 표시(```)로 JSON을 감싸서 쓴 글입니다.',
    tipRes: '백틱 세 개가 앞에 붙어 있어서 글 전체를 JSON으로 읽으면 파싱이 실패합니다.',
  },
  {
    lines: [{t: '{}', mono: true}],
    ok: false,
    head: '필드 누락 예외',
    why: 'passengers가 없음',
    tipText: '필수 필드 passengers를 빠뜨린 글입니다.',
    tipRes: 'JSON은 정상이지만 book에 넘길 인원수가 없어서 예외가 납니다.',
  },
  {
    lines: [{t: '{"passengers": 2', mono: true}],
    ok: false,
    head: 'JSON 파싱 예외',
    why: 'max_tokens에서 잘림',
    tipText: '모델이 쓸 수 있는 최대 token 수(max_tokens)에 도달해 끝 괄호를 쓰기 전에 멈춘 글입니다.',
    tipRes: '괄호가 닫히지 않아서 JSON으로 읽을 수 없습니다.',
  },
];

const TIP_HEAD = '모델에게 "인원수를 JSON으로 알려 줘"라고 부탁하는 prompt입니다. 형식을 지키라는 부탁일 뿐 강제는 아닙니다.';
const TIP_SUB = 'book(passengers: int)는 정수 passengers 하나를 받는 함수입니다. 모델이 쓴 글을 코드가 JSON으로 읽어 이 함수에 그대로 넘깁니다.';
const TIP_COL_L = '같은 부탁에 모델이 쓸 수 있는 글입니다. 호출할 때마다 조금씩 달라질 수 있습니다.';
const TIP_COL_R = '그 글을 코드가 읽어 book에 넘겼을 때 일어나는 일입니다.';
const TIP_NOTE = 'token은 모델이 글을 쓰는 단위입니다. 한 번 고른 token은 되돌리지 못하고, 형식에서 벗어나는 token의 확률도 0이 되지는 않아서 호출이 많아지면 언젠가 뽑힙니다.';

function Card({x, y, w, h, fill, stroke, tip, children}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={1.5} pointerEvents="all" />
      {children}
    </g>
  );
}

export default function StructuredOutputBrokenOutputs() {
  const {tipProps, tipLayer} = useSvgTip();
  const noteY = ROW0 + ROWS.length * ROW_STEP + 12;
  const H = noteY + 36;

  return (
    <Viz
      title="인원수를 JSON으로 알려 달라고 부탁했을 때 나오는 글"
      caption="같은 부탁에도 모델이 쓰는 글이 매번 똑같지는 않습니다. 맨 위 줄만 그대로 쓸 수 있고, 나머지는 함수를 부르기 전에 예외가 납니다. 글은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="인원수를 JSON으로 알려 달라는 부탁에 모델이 쓸 수 있는 글 여섯 가지와 그 결과. passengers가 2인 JSON만 호출에 성공한다. passengers가 문자열 two이면 타입 예외, 앞에 안내 문장이 붙거나 코드 블록 표시가 붙거나 max_tokens에서 잘려 괄호가 닫히지 않으면 JSON 파싱 예외, 빈 객체이면 필드 누락 예외가 난다."
        >
          <defs>
            <marker id="sobArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <g {...tipProps(TIP_HEAD)}>
            <text x={14} y={16} className={s.t} style={{fontWeight: 700}}>
              prompt: &quot;인원수를 JSON으로 알려 줘&quot;
            </text>
            <TipMark x={14} y={16} text={'prompt: "인원수를 JSON으로 알려 줘"'} bold anchor="start" />
          </g>
          <g {...tipProps(TIP_SUB)}>
            <text x={14} y={33} className={s.ts}>
              모델이 쓴 글을 book(passengers: int)에 그대로 넘깁니다
            </text>
            <TipMark x={14} y={33} text="모델이 쓴 글을 book(passengers: int)에 그대로 넘깁니다" size={11.5} anchor="start" dy={2.5} />
          </g>

          <g {...tipProps(TIP_COL_L)}>
            <text x={L_X + 4} y={55} className={s.ts} style={{fontWeight: 700}}>
              모델이 쓴 글
            </text>
            <TipMark x={L_X + 4} y={55} text="모델이 쓴 글" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          <g {...tipProps(TIP_COL_R)}>
            <text x={R_X + 4} y={55} className={s.ts} style={{fontWeight: 700}}>
              코드에서 일어나는 일
            </text>
            <TipMark x={R_X + 4} y={55} text="코드에서 일어나는 일" size={11.5} bold anchor="start" dy={2.5} />
          </g>

          {ROWS.map((r, i) => {
            const y = ROW0 + i * ROW_STEP;
            const mid = y + ROW_H / 2;
            const c = r.ok ? OK : BAD;
            const two = r.lines.length === 2;
            return (
              <g key={`row-${i}`}>
                <Card x={L_X} y={y} w={L_W} h={ROW_H} fill={SURF} stroke={LINE} tip={tipProps(r.tipText)}>
                  {r.lines.map((ln, j) => (
                    <text
                      key={j}
                      x={L_X + 10}
                      y={two ? y + 16 + j * 15 : mid + 4.2}
                      className={s.t}
                      style={ln.mono ? {...MONO, fontSize: 12} : {fontSize: 12}}
                    >
                      {ln.t}
                    </text>
                  ))}
                </Card>
                <line x1={L_X + L_W + 2} y1={mid} x2={R_X - 2} y2={mid} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#sobArrow)" />
                <Card x={R_X} y={y} w={R_W} h={ROW_H} fill={tint(c, 12)} stroke={c} tip={tipProps(r.tipRes)}>
                  <text x={R_X + 10} y={y + 16} className={s.ts} style={{fontWeight: 700, fill: c}}>
                    {r.head}
                  </text>
                  <text x={R_X + 10} y={y + 31} className={s.ts}>
                    {r.why}
                  </text>
                </Card>
              </g>
            );
          })}

          <g {...tipProps(TIP_NOTE)}>
            <rect x={14} y={noteY - 4} width={432} height={32} fill="none" pointerEvents="all" />
            <text x={W / 2} y={noteY + 8} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              어긋난 token도 뽑힐 확률이 0은 아니라서
            </text>
            <text x={W / 2} y={noteY + 23} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              호출이 많아지면 언젠가는 이 중 하나가 나옵니다
            </text>
            <TipMark x={W / 2} y={noteY + 8} text="어긋난 token도 뽑힐 확률이 0은 아니라서" size={11.5} bold dy={2.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
