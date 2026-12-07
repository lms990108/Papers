import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark, textWidth} from '../../SvgTip';

// 같은 문장 '오늘 날씨가 좋다'와 처음 보는 말 '날씨도'를 글자 단위, 어절 단위, 서브워드 단위로 자른 결과를 견주는 정적 그림.
// 색: 글자 chip은 회색, 어절 chip은 파랑(--va), 서브워드 chip은 주황(--vb), 번호를 줄 수 없는 chip은 빨강 점선.
// 좌표: viewBox 460 x 318. 방식 하나가 높이 92(제목 y+14, 문장 줄 y+24, 새 말 줄 y+58), 방식 사이 간격 16.

const W = 460;
const H = 318;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CHIP_H = 26;
const CHIP_PAD = 16;
const IN_GAP = 3; // 같은 어절 안의 chip 사이
const OUT_GAP = 14; // 어절 사이
const TAG_X = 12;
const CHIP_X0 = 56;
const RIGHT_X = 448;
const BLOCK_H = 92;
const BLOCK_STEP = 108;
const BLOCK_Y0 = 8;

// kind: char | word | sub
// 줄마다 어절 묶음. 묶음 안은 가까이, 묶음 사이는 띄운다.
const METHODS = [
  {
    kind: 'char',
    name: '글자 단위',
    trait: '사전은 작지만 token이 많아짐',
    line1: [['오', '늘'], ['날', '씨', '가'], ['좋', '다']],
    line2: [['날', '씨', '도']],
    count: 'token 7개',
    result: {ok: true, text: '번호 있음'},
  },
  {
    kind: 'word',
    name: '어절 단위',
    trait: 'token은 적지만 사전이 끝없이 커짐',
    line1: [['오늘'], ['날씨가'], ['좋다']],
    line2: [['날씨도']],
    unknown: '날씨도',
    count: 'token 3개',
    result: {ok: false, text: '번호 없음'},
  },
  {
    kind: 'sub',
    name: '서브워드 (BPE)',
    trait: '흔한 말은 한 조각, 드문 말은 쪼갬',
    line1: [['오늘'], ['날씨', '가'], ['좋다']],
    line2: [['날씨', '도']],
    count: 'token 4개',
    result: {ok: true, text: '번호 있음'},
  },
];

const STYLE = {
  char: {fill: SURF, stroke: MUTED},
  word: {fill: tint(CA, 22), stroke: CA},
  sub: {fill: tint(CB, 22), stroke: CB},
};

// hover 설명
const TIP_TITLE = {
  char: '문장을 글자 하나씩 자르고 글자마다 번호를 줍니다. 한글 음절은 11,172자라 사전은 작지만, 같은 문장이 가장 길어집니다.',
  word: '띄어쓰기로 자르고 어절마다 번호를 줍니다. 한국어는 날씨, 날씨가, 날씨는, 날씨를이 모두 다른 어절이라 사전이 끝없이 커집니다.',
  sub: '자주 붙는 글자 묶음은 한 조각(token)으로 합치고, 드문 말은 더 작은 조각으로 쪼갭니다. 합치는 규칙은 아래 계산 절에서 다룹니다.',
};
const TIP_TAG1 = "같은 문장 '오늘 날씨가 좋다'를 자른 결과입니다.";
const TIP_TAG2 = "학습 때 한 번도 못 본 어절 '날씨도'를 자른 결과입니다. 자른 조각이 사전에 없으면 번호를 줄 수 없습니다.";
const tipChip = (kind, w, line, isUnknown) => {
  if (isUnknown) return `'${w}'는 사전에 없는 어절입니다. 번호가 없어서 모델에 넣을 수 없습니다.`;
  if (kind === 'char') return `글자 '${w}' 하나가 token 하나입니다.`;
  if (kind === 'word') return `어절 '${w}' 전체가 token 하나입니다. 어절이 조금만 달라져도 다른 token이고 다른 번호입니다.`;
  if (w === '날씨') return "'날씨'는 자주 붙어 나와서 하나로 합쳐진 조각입니다. 날씨가, 날씨는, 날씨도가 이 조각을 함께 씁니다.";
  if (w === '가' || w === '도') return `'${w}'는 합쳐지지 못하고 글자로 남은 조각입니다. 어떤 말 뒤에든 붙어서 쓸 수 있습니다.`;
  return `'${w}'는 자주 쓰여서 한 조각으로 합쳐졌다고 둔 예입니다.`;
};
const TIP_COUNT = {
  char: '글자 7개가 token 7개입니다(공백 제외). 세 방식 중 같은 문장이 가장 길어집니다.',
  word: '어절 3개가 token 3개입니다. 가장 짧지만 사전에 없는 어절은 처리할 수 없습니다.',
  sub: '조각 4개입니다. 글자 단위보다 짧고, 어절 단위보다 조금 깁니다.',
};
const TIP_RESULT = {
  char: '날, 씨, 도 모두 사전에 있는 글자라 번호가 붙습니다.',
  word: '사전에 없는 어절이라 번호를 줄 수 없습니다.',
  sub: '날씨와 도로 쪼개 보면 둘 다 사전에 있어서 번호가 붙습니다.',
};

// 한 줄(어절 묶음의 목록)을 그려 마지막 x를 돌려주는 대신, 위치만 계산한다.
function layoutLine(groups) {
  const out = [];
  let x = CHIP_X0;
  groups.forEach((g, gi) => {
    g.forEach((w, i) => {
      const cw = textWidth(w, 13) + CHIP_PAD;
      out.push({w, x, cw});
      x += cw + (i < g.length - 1 ? IN_GAP : OUT_GAP);
    });
    if (gi === groups.length - 1) x -= OUT_GAP;
  });
  return out;
}

function Chip({x, y, w, label, style, tip, bad}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect
        x={x}
        y={y}
        width={w}
        height={CHIP_H}
        rx={7}
        fill={bad ? tint(BAD, 10) : style.fill}
        stroke={bad ? BAD : style.stroke}
        strokeWidth={1.5}
        strokeDasharray={bad ? '4 3' : undefined}
        pointerEvents="all"
      />
      <text x={cx} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 500}}>
        {label}
      </text>
      <TipMark x={cx} y={y + 18} text={label} />
    </g>
  );
}

export default function TokenizeLimits() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="같은 글을 세 가지 단위로 자르면"
      caption="위 줄은 문장 '오늘 날씨가 좋다'를, 아래 줄은 학습 때 못 본 말 '날씨도'를 자른 결과입니다. 글자 단위는 token이 많고, 어절 단위는 처음 보는 말에 번호를 줄 수 없고, 서브워드는 그 중간에서 둘을 모두 피합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="문장 오늘 날씨가 좋다를 글자 단위로 자르면 token 7개, 어절 단위로 자르면 3개, 서브워드로 자르면 오늘, 날씨, 가, 좋다의 4개가 된다. 학습 때 못 본 말 날씨도는 글자 단위에서는 날, 씨, 도로, 서브워드에서는 날씨와 도로 쪼개져 모두 번호가 붙지만, 어절 단위에서는 사전에 없어서 번호를 줄 수 없다."
        >
          {METHODS.map((m, mi) => {
            const y0 = BLOCK_Y0 + mi * BLOCK_STEP;
            const y1 = y0 + 24;
            const y2 = y0 + 58;
            const style = STYLE[m.kind];
            const traitX = TAG_X + textWidth(m.name, 13, true) + 10;
            return (
              <g key={m.kind}>
                <g {...tipProps(TIP_TITLE[m.kind])}>
                  <rect x={TAG_X - 2} y={y0} width={W - 2 * TAG_X + 4} height={18} fill="none" pointerEvents="all" />
                  <text x={TAG_X} y={y0 + 14} className={s.t} style={{fontWeight: 700}}>
                    {m.name}
                  </text>
                  <TipMark x={TAG_X} y={y0 + 14} text={m.name} bold anchor="start" />
                  <text x={traitX} y={y0 + 14} className={s.ts}>
                    {m.trait}
                  </text>
                </g>

                {/* 문장 줄 */}
                <g {...tipProps(TIP_TAG1)}>
                  <rect x={TAG_X - 2} y={y1} width={40} height={CHIP_H} fill="none" pointerEvents="all" />
                  <text x={TAG_X} y={y1 + 18} className={s.ts}>
                    문장
                  </text>
                  <TipMark x={TAG_X} y={y1 + 18} text="문장" size={11.5} anchor="start" />
                </g>
                {layoutLine(m.line1).map((c, i) => (
                  <Chip key={`l1-${i}`} x={c.x} y={y1} w={c.cw} label={c.w} style={style} tip={tipProps(tipChip(m.kind, c.w))} />
                ))}
                <g {...tipProps(TIP_COUNT[m.kind])}>
                  <rect x={RIGHT_X - 80} y={y1} width={84} height={CHIP_H} fill="none" pointerEvents="all" />
                  <text x={RIGHT_X} y={y1 + 18} textAnchor="end" className={s.t} style={{fontWeight: 700}}>
                    {m.count}
                  </text>
                  <TipMark x={RIGHT_X} y={y1 + 18} text={m.count} bold anchor="end" />
                </g>

                {/* 새 말 줄 */}
                <g {...tipProps(TIP_TAG2)}>
                  <rect x={TAG_X - 2} y={y2} width={40} height={CHIP_H} fill="none" pointerEvents="all" />
                  <text x={TAG_X} y={y2 + 18} className={s.ts}>
                    새 말
                  </text>
                  <TipMark x={TAG_X} y={y2 + 18} text="새 말" size={11.5} anchor="start" />
                </g>
                {layoutLine(m.line2).map((c, i) => (
                  <Chip key={`l2-${i}`} x={c.x} y={y2} w={c.cw} label={c.w} style={style} bad={c.w === m.unknown} tip={tipProps(tipChip(m.kind, c.w, 2, c.w === m.unknown))} />
                ))}
                <g {...tipProps(TIP_RESULT[m.kind])}>
                  <rect x={RIGHT_X - 80} y={y2} width={84} height={CHIP_H} fill="none" pointerEvents="all" />
                  <text x={RIGHT_X} y={y2 + 18} textAnchor="end" className={s.t} style={{fill: m.result.ok ? OK : BAD, fontWeight: 700}}>
                    {m.result.text}
                  </text>
                  <TipMark x={RIGHT_X} y={y2 + 18} text={m.result.text} bold anchor="end" />
                </g>

                {mi < METHODS.length - 1 ? (
                  <line x1={16} y1={y0 + BLOCK_H + 8} x2={W - 16} y2={y0 + BLOCK_H + 8} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
                ) : null}
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
