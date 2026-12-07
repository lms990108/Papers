import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 3과 8을 7행 5열 격자로 단순화해, 생성 방식은 35칸 전부를 설명해야 하고 판별 방식은 두 글자가 다른 5칸만 쓰면 된다는 점을 보여 주는 정적 그림.
// 위: 3과 8의 격자(검은 칸 = 획). 두 글자가 다른 칸은 보라 테두리. 아래: 두 방식이 다루는 칸을 작은 격자로 비교.
// 좌표: viewBox 440 x 396. 제목 y 18, 격자 라벨 y 40, 격자 y 50~204(칸 22), 범례 y 226, 카드 y 244~390.

const W = 440;
const H = 396;
const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CGEN = 'var(--va)'; // 생성 방식
const CDIS = 'var(--vc)'; // 판별 방식, 두 글자가 다른 칸
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROWS = 7;
const COLS = 5;
const THREE = ['01110', '00001', '00001', '00110', '00001', '00001', '01110'];
const EIGHT = ['01110', '10001', '10001', '01110', '10001', '10001', '01110'];
// 3과 8이 다른 칸을 데이터에서 직접 센다.
const DIFF = [];
THREE.forEach((row, r) => {
  for (let c = 0; c < COLS; c += 1) if (row[c] !== EIGHT[r][c]) DIFF.push([r, c]);
});
const isDiff = (r, c) => DIFF.some((d) => d[0] === r && d[1] === c);
const TOTAL = ROWS * COLS;
const NDIFF = DIFF.length;

const CELL = 22;
const GRID_Y = 50;
const GRID_3_X = 70;
const GRID_8_X = 260;

const CARD_Y = 244;
const CARD_W = 204;
const CARD_H = 146;
const CARD_X = [12, 224];
const MINI = 9;

function Glyph({x0, y0, rows, name, tipProps}) {
  return (
    <g>
      <g {...tipProps(`${name}을 7행 5열 격자로 줄인 모양입니다. 검은 칸이 획이 지나가는 칸이고, 전체 ${TOTAL}칸입니다. 실제 글자 인식은 더 큰 격자를 쓰지만 같은 구조입니다.`)}>
        {rows.map((row, r) =>
          row.split("").map((v, c) => (
            <rect
              key={`${r}-${c}`}
              x={x0 + c * CELL}
              y={y0 + r * CELL}
              width={CELL - 1}
              height={CELL - 1}
              rx={3}
              fill={v === '1' ? tint(BASE, 80) : tint(BASE, 5)}
              stroke={LINE}
              strokeWidth={0.6}
            />
          ))
        )}
      </g>
      {DIFF.map(([r, c]) => (
        <g key={`d-${r}-${c}`} {...tipProps(`3과 8이 다른 칸입니다. 8은 이 칸에 획이 있고 3은 없습니다. 3과 8을 가르는 정보는 이런 ${NDIFF}칸, 곧 왼쪽이 열려 있는지 닫혀 있는지에 있습니다.`)}>
          <rect x={x0 + c * CELL + 1} y={y0 + r * CELL + 1} width={CELL - 3} height={CELL - 3} rx={3} fill="none" stroke={CDIS} strokeWidth={2.6} pointerEvents="all" />
        </g>
      ))}
    </g>
  );
}

// 작은 격자: lit(r, c)이 true인 칸만 진하게 칠한다.
function Mini({cx, y0, lit, color}) {
  const x0 = cx - (COLS * MINI) / 2;
  return (
    <g>
      {Array.from({length: ROWS}, (_, r) =>
        Array.from({length: COLS}, (_, c) => {
          const on = lit(r, c);
          return (
            <rect
              key={`${r}-${c}`}
              x={x0 + c * MINI}
              y={y0 + r * MINI}
              width={MINI - 1}
              height={MINI - 1}
              rx={1.5}
              fill={on ? color : tint(BASE, 5)}
              stroke={on ? color : LINE}
              strokeWidth={0.5}
              fillOpacity={on ? 0.85 : 1}
            />
          );
        })
      )}
    </g>
  );
}

export default function DiscriminativeGlyphs() {
  const {tipProps, tipLayer} = useSvgTip();
  const legendCx = W / 2;

  const cards = [
    {
      color: CGEN,
      title: '생성 방식',
      sub: '클래스마다 칸 전체의 분포를 만든다',
      lit: () => true,
      big: `설명할 칸 ${TOTAL}개`,
      small: '획 두께·기울기·번짐까지 모두',
      tipTitle: `생성 방식입니다. 클래스마다 ${TOTAL}칸이 어떤 확률로 검어지는지를 모델로 만들어 두고, 새 그림이 어느 쪽에 더 그럴듯한지 봅니다.`,
      tipGrid: `생성 방식이 맞춰야 하는 칸입니다. 3과 8을 가르는 데 필요 없는 칸까지 ${TOTAL}칸 전부를 확률로 설명해야 합니다.`,
      tipBig: `${TOTAL}칸 전부를 설명해야 해서, 분포를 잘못 가정하면(예를 들어 칸이 서로 독립이라고 두면) 그 오류가 확률 값에 그대로 들어갑니다.`,
      tipSmall: '3의 획 두께, 기울기, 번짐처럼 3인지 8인지와 상관없는 모양도 모델이 설명해야 합니다.',
    },
    {
      color: CDIS,
      title: '판별 방식',
      sub: '3과 8을 가르는 경계만 맞춘다',
      lit: isDiff,
      big: `가르는 데 쓰는 칸 ${NDIFF}개`,
      small: '왼쪽이 열렸는지 닫혔는지',
      tipTitle: '판별 방식입니다. 3과 8을 가르는 경계만 맞춥니다. 로지스틱 회귀가 이 형태입니다.',
      tipGrid: `판별 방식이 힘을 쓰는 칸입니다. 3과 8이 다른 ${NDIFF}칸에 모델의 힘이 모입니다. 나머지 ${TOTAL - NDIFF}칸은 두 글자가 같아서 가르는 데 쓸모가 없습니다.`,
      tipBig: `3과 8이 다른 ${NDIFF}칸입니다. 위 격자에서 보라 테두리로 표시한 칸과 같습니다.`,
      tipSmall: '8은 왼쪽 위아래가 닫혀 있고 3은 열려 있습니다. 이 차이가 3과 8을 가르는 정보입니다.',
    },
  ];

  return (
    <Viz
      title="3과 8을 맞히려면 무엇을 알아야 하나"
      caption="3과 8을 7행 5열 격자로 줄인 예입니다. 위: 검은 칸이 획이고, 보라 테두리는 두 글자가 다른 칸입니다. 아래: 생성 방식은 35칸 전부를 확률로 설명해야 하고, 판별 방식은 두 글자를 가르는 칸에 힘을 씁니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽에 숫자 3과 8을 7행 5열 격자로 그렸다. 두 글자가 다른 칸은 5개로, 8은 왼쪽 가장자리의 위아래 네 칸과 가운데 줄 왼쪽 한 칸에 획이 있고 3은 없다. 아래쪽 왼쪽 카드는 생성 방식으로 35칸 전부를 확률로 설명해야 하고, 오른쪽 카드는 판별 방식으로 두 글자가 다른 5칸을 쓰면 된다."
        >
          <text x={W / 2} y={18} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            3과 8, 7행 5열 격자
          </text>

          <g {...tipProps('클래스 3의 예시 그림입니다. 이 그림이 3인지 8인지 맞히는 것이 분류 문제입니다.')}>
            <text x={GRID_3_X + (COLS * CELL) / 2} y={40} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              3
            </text>
            <TipMark x={GRID_3_X + (COLS * CELL) / 2} y={40} text="3" bold />
          </g>
          <g {...tipProps('클래스 8의 예시 그림입니다.')}>
            <text x={GRID_8_X + (COLS * CELL) / 2} y={40} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              8
            </text>
            <TipMark x={GRID_8_X + (COLS * CELL) / 2} y={40} text="8" bold />
          </g>

          <Glyph x0={GRID_3_X} y0={GRID_Y} rows={THREE} name="3" tipProps={tipProps} />
          <Glyph x0={GRID_8_X} y0={GRID_Y} rows={EIGHT} name="8" tipProps={tipProps} />
          <text x={W / 2} y={GRID_Y + (ROWS * CELL) / 2 + 5} textAnchor="middle" className={s.ts}>
            vs
          </text>

          <g {...tipProps(`3과 8을 칸마다 비교하면 같은 칸이 ${TOTAL - NDIFF}개, 다른 칸이 ${NDIFF}개입니다. 다른 칸은 모두 8에만 획이 있습니다.`)}>
            <rect x={legendCx - 100} y={GRID_Y + ROWS * CELL + 12} width={13} height={13} rx={3} fill="none" stroke={CDIS} strokeWidth={2.4} />
            <text x={legendCx - 82} y={GRID_Y + ROWS * CELL + 23} className={s.ts} style={{fill: CDIS, fontWeight: 700}}>
              3과 8이 다른 칸 {NDIFF}개
            </text>
            <TipMark x={legendCx - 82} y={GRID_Y + ROWS * CELL + 23} text={`3과 8이 다른 칸 ${NDIFF}개`} size={11.5} bold anchor="start" />
          </g>

          {cards.map((cd, i) => {
            const x = CARD_X[i];
            const cx = x + CARD_W / 2;
            return (
              <g key={cd.title}>
                <rect x={x} y={CARD_Y} width={CARD_W} height={CARD_H} rx={10} fill={tint(cd.color, 8)} stroke={cd.color} strokeWidth={1.5} />
                <g {...tipProps(cd.tipTitle)}>
                  <text x={cx} y={CARD_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: cd.color}}>
                    {cd.title}
                  </text>
                  <TipMark x={cx} y={CARD_Y + 20} text={cd.title} bold />
                </g>
                <text x={cx} y={CARD_Y + 36} textAnchor="middle" className={s.ts}>
                  {cd.sub}
                </text>
                <g {...tipProps(cd.tipGrid)}>
                  <rect x={cx - (COLS * MINI) / 2 - 4} y={CARD_Y + 44} width={COLS * MINI + 8} height={ROWS * MINI + 8} fill="transparent" pointerEvents="all" />
                  <Mini cx={cx} y0={CARD_Y + 48} lit={cd.lit} color={cd.color} />
                </g>
                <g {...tipProps(cd.tipBig)}>
                  <text x={cx} y={CARD_Y + 124} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: cd.color}}>
                    {cd.big}
                  </text>
                  <TipMark x={cx} y={CARD_Y + 124} text={cd.big} bold />
                </g>
                <g {...tipProps(cd.tipSmall)}>
                  <text x={cx} y={CARD_Y + 139} textAnchor="middle" className={s.ts} style={{fill: MUTED}}>
                    {cd.small}
                  </text>
                  <TipMark x={cx} y={CARD_Y + 139} text={cd.small} size={11.5} />
                </g>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
