import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 길이가 다른 두 문장("날씨 좋다", "오늘 날씨 정말 좋다")을 한 표에 넣으려 할 때의 세 모습을 보이는 정적 그림.
// 위: 그대로 두면 네모난 표가 안 된다. 가운데: 짧은 쪽(2)에 맞춰 자르면 token을 잃는다. 아래: 긴 쪽(4)에 맞춰 채우면(패딩) 빈 칸이 생기고 마스크가 따라간다.
// 좌표: viewBox 460 x 392.

const W = 460;
const H = 392;
const CX = W / 2;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const SENTS = [
  ['날씨', '좋다'],
  ['오늘', '날씨', '정말', '좋다'],
];
const COLS = 4;
const CELL_W = 60;
const CELL_H = 28;
const PITCH = 64;
const CELL_X0 = 88;
const ROW_DY = [24, 58]; // 블록 머리글 baseline에서 각 줄 위쪽까지
const LABEL_X = 12;
const MASK_CX = 396;
const BLOCK_Y = [20, 148, 276];
const NOTE_DY = 106;
const DIV_DY = 118;

const cellX = (i) => CELL_X0 + i * PITCH;

const TIP_HEAD = [
  '길이가 다른 두 문장을 한 표(문장 수 × 길이)에 넣으려는 상황입니다. 문장 1은 token 2개, 문장 2는 4개입니다.',
  '길이를 짧은 쪽 2에 맞추는 방법입니다. 긴 문장의 뒤가 잘려 정보를 잃습니다.',
  '길이를 긴 쪽 4에 맞추고 짧은 문장의 모자란 칸을 빈 칸으로 채우는 방법입니다. 이것이 패딩입니다.',
];
const TIP_NOTE = [
  '표는 모든 줄의 칸 수가 같아야 GPU가 한꺼번에 계산할 수 있습니다. 문장 1은 2칸, 문장 2는 4칸이라 맞지 않습니다.',
  '"정말 좋다"가 사라져 문장 2가 "오늘 날씨"가 됩니다. 뜻이 달라지므로 보통은 이 방법을 쓰지 않습니다.',
  '빈 칸은 진짜 token이 아니라서, 계산에서 빼 달라는 표시(마스크)가 함께 가야 합니다.',
];
const TIP_ROW = [
  '문장 1 "날씨 좋다"입니다. token이 2개입니다.',
  '문장 2 "오늘 날씨 정말 좋다"입니다. token이 4개입니다.',
];
const tipTok = (w) => `"${w}": 실제 token입니다.`;
const TIP_EMPTY = '이 자리에는 token이 없습니다. 문장 1은 2칸뿐이라 3, 4번째 칸이 비어 표가 네모가 되지 않습니다.';
const TIP_CUT = '길이 2에 맞추면 이 token은 버려집니다. 문장 2에서 "정말 좋다"를 잃습니다.';
const TIP_PAD = '빈 칸(pad)입니다. 실제 단어가 아니라 길이를 맞추려고 채운 칸이고, 마스크는 0입니다.';
const TIP_MASK_HEAD = '마스크는 칸마다 실제 token이면 1, 빈 칸이면 0으로 적은 목록입니다. 0인 칸은 계산에서 뺍니다.';
const TIP_MASK = [
  '문장 1의 마스크 1 1 0 0입니다. 앞 두 칸이 진짜 token이고 뒤 두 칸은 빈 칸입니다.',
  '문장 2의 마스크 1 1 1 1입니다. 네 칸이 모두 진짜 token입니다.',
];

// kind: 'tok' | 'empty' | 'cut' | 'pad'
function Cell({i, y, kind, label, tip}) {
  const x = cellX(i);
  const cx = x + CELL_W / 2;
  const style =
    kind === 'tok'
      ? {fill: tint(CA, 14), stroke: CA, dash: undefined}
      : kind === 'pad'
      ? {fill: tint(CB, 22), stroke: CB, dash: undefined}
      : kind === 'cut'
      ? {fill: 'none', stroke: BAD, dash: '4 3'}
      : {fill: 'none', stroke: MUTED, dash: '4 3'};
  return (
    <g {...tip}>
      <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={6} fill={style.fill} stroke={style.stroke} strokeWidth={1.5} strokeDasharray={style.dash} pointerEvents="all" />
      <text x={cx} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 500, opacity: kind === 'empty' ? 0.7 : 1, fill: kind === 'cut' ? BAD : undefined}}>
        {label}
      </text>
      {kind === 'cut' ? <line x1={cx - 14} y1={y + CELL_H / 2} x2={cx + 14} y2={y + CELL_H / 2} stroke={BAD} strokeWidth={1.5} pointerEvents="none" /> : null}
      <TipMark x={cx} y={y + 19} text={label} dy={kind === 'cut' ? 5 : 3.5} />
    </g>
  );
}

export default function PadProblem() {
  const {tipProps, tipLayer} = useSvgTip();

  const heads = ['그대로 두면', '방법 1: 짧은 쪽에 맞춰 자르기 (길이 2)', '방법 2: 긴 쪽에 맞춰 채우기, 패딩 (길이 4)'];
  const notes = ['줄마다 칸 수가 달라 네모난 표가 되지 않습니다', '"정말 좋다"가 사라져 "오늘 날씨"만 남습니다', '빈 칸은 마스크 0으로 표시해 계산에서 뺍니다'];

  // 블록별 각 줄의 칸 종류와 글자
  const grids = [
    [
      [...SENTS[0].map((w) => ({kind: 'tok', label: w})), {kind: 'empty', label: '?'}, {kind: 'empty', label: '?'}],
      SENTS[1].map((w) => ({kind: 'tok', label: w})),
    ],
    [
      SENTS[0].map((w) => ({kind: 'tok', label: w})),
      [...SENTS[1].slice(0, 2).map((w) => ({kind: 'tok', label: w})), ...SENTS[1].slice(2).map((w) => ({kind: 'cut', label: w}))],
    ],
    [
      [...SENTS[0].map((w) => ({kind: 'tok', label: w})), {kind: 'pad', label: '0'}, {kind: 'pad', label: '0'}],
      SENTS[1].map((w) => ({kind: 'tok', label: w})),
    ],
  ];

  return (
    <Viz
      title="길이가 다른 두 문장을 한 표에 넣으려면"
      caption="문장 1은 2칸, 문장 2는 4칸이라 그대로는 네모난 표가 되지 않습니다. 짧은 쪽에 맞춰 자르면 token을 잃고, 긴 쪽에 맞춰 채우면(패딩) 빈 칸이 생겨 어느 칸이 진짜인지 알려 주는 마스크가 함께 필요합니다. 0은 번호가 아니라 빈 칸이라는 표시입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="문장 1 날씨 좋다는 2칸이고 문장 2 오늘 날씨 정말 좋다는 4칸이라 그대로는 네모난 표가 되지 않는다. 방법 1은 길이 2로 잘라 문장 2에서 정말 좋다를 잃는다. 방법 2는 길이 4로 맞춰 문장 1 뒤에 빈 칸 0을 두 개 채우고, 마스크는 문장 1이 1 1 0 0, 문장 2가 1 1 1 1이다."
        >
          {BLOCK_Y.map((y0, b) => (
            <g key={`blk-${b}`}>
              <g {...tipProps(TIP_HEAD[b])}>
                <text x={CX} y={y0} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                  {heads[b]}
                </text>
                <TipMark x={CX} y={y0} text={heads[b]} bold />
              </g>

              {b === 2 ? (
                <g {...tipProps(TIP_MASK_HEAD)}>
                  <text x={MASK_CX} y={y0 + 18} textAnchor="middle" className={s.ts}>
                    마스크
                  </text>
                  <TipMark x={MASK_CX} y={y0 + 18} text="마스크" size={11.5} />
                </g>
              ) : null}

              {grids[b].map((row, r) => {
                const y = y0 + ROW_DY[r];
                return (
                  <g key={`row-${b}-${r}`}>
                    <g {...tipProps(TIP_ROW[r])}>
                      <text x={LABEL_X} y={y + 19} className={s.ts}>
                        {`문장 ${r + 1}`}
                      </text>
                      <TipMark x={LABEL_X} y={y + 19} text={`문장 ${r + 1}`} size={11.5} anchor="start" />
                    </g>
                    {row.map((c, i) => (
                      <Cell
                        key={`c-${b}-${r}-${i}`}
                        i={i}
                        y={y}
                        kind={c.kind}
                        label={c.label}
                        tip={tipProps(c.kind === 'tok' ? tipTok(c.label) : c.kind === 'empty' ? TIP_EMPTY : c.kind === 'cut' ? TIP_CUT : TIP_PAD)}
                      />
                    ))}
                    {b === 2 ? (
                      <g {...tipProps(TIP_MASK[r])}>
                        <text x={MASK_CX} y={y + 19} textAnchor="middle" className={s.t} style={{fontVariantNumeric: 'tabular-nums'}}>
                          {row.map((c) => (c.kind === 'pad' ? 0 : 1)).join(' ')}
                        </text>
                        <TipMark x={MASK_CX} y={y + 19} text="1 1 1 1" />
                      </g>
                    ) : null}
                  </g>
                );
              })}

              <g {...tipProps(TIP_NOTE[b])}>
                <text x={CX} y={y0 + NOTE_DY} textAnchor="middle" className={s.ts}>
                  {notes[b]}
                </text>
                <TipMark x={CX} y={y0 + NOTE_DY} text={notes[b]} size={11.5} />
              </g>

              {b < 2 ? <line x1={16} y1={y0 + DIV_DY} x2={W - 16} y2={y0 + DIV_DY} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" /> : null}
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
