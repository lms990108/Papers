import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 방법마다 데이터와 전처리가 다르면 오류를 비교할 수 없고(위), 시험지와 전처리를 하나로 정하면 숫자를 비교할 수 있다(아래)는 점을 보여 주는 정적 그림.
// 위의 2%와 3%는 설명용 가정이고, 아래의 12%와 8.4%는 같은 선형 분류기의 기울기 보정 전후 실제 시험 오류다.
// 색: 방법 A 파랑(--va), 방법 B 주황(--vb), 정해 둔 시험지 초록(--vok).
// 좌표: viewBox 460 x 370.

const W = 460;
const H = 372;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CARD_W = 190;
const CARD_H = 98;
const CARD_Y = 32;
const CARD_AX = 16;
const CARD_BX = W - 16 - CARD_W;

const Q_Y = 146;
const Q_H = 46;

const DIV_Y = 208;

const BOTTOM_TITLE_Y = 232;
const SET_Y = 244;
const SET_H = 44;
const CHIP_Y = 312;
const CHIP_H = 40;
const CHIP_W = 190;

function MethodCard({x, name, color, rate, tipProps}) {
  return (
    <g {...tipProps(`${name}입니다. 자기가 고른 데이터와 전처리로 학습하고 자기 시험지로 쟀습니다. 이 오류 ${rate}는 그 시험지에서만 의미가 있습니다.`)}>
      <rect x={x} y={CARD_Y} width={CARD_W} height={CARD_H} rx={9} fill={tint(color, 8)} stroke={color} strokeWidth={1.5} pointerEvents="all" />
      <text x={x + CARD_W / 2} y={CARD_Y + 22} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{name}</text>
      <text x={x + CARD_W / 2} y={CARD_Y + 43} textAnchor="middle" className={s.ts}>자기 데이터, 자기 전처리</text>
      <text x={x + CARD_W / 2} y={CARD_Y + 58} textAnchor="middle" className={s.ts}>자기 시험지</text>
      <rect x={x + CARD_W / 2 - 42} y={CARD_Y + 66} width={84} height={24} rx={12} fill={SURF} stroke={color} strokeWidth={1.5} />
      <text x={x + CARD_W / 2} y={CARD_Y + 83} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>{`오류 ${rate}`}</text>
    </g>
  );
}

export default function MnistSameTest() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="시험지가 다르면 오류를 비교할 수 없습니다"
      caption="위의 2%와 3%는 설명을 위한 가정입니다. 아래의 12%와 8.4%는 MNIST에서 같은 선형 분류기를 기울기 보정 전과 후로 쟀을 때의 시험 오류입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 방법 A와 방법 B가 각자의 데이터와 전처리와 시험지로 오류 2퍼센트와 3퍼센트를 얻은 경우로, 방법 차이와 시험 난이도 차이가 섞여 어느 쪽이 나은지 알 수 없다. 아래쪽은 MNIST처럼 학습 60,000장, 시험 10,000장, 전처리를 하나로 정해 공개한 경우로, 같은 선형 분류기가 기울기 보정 전에는 12퍼센트, 보정 후에는 8.4퍼센트가 나와 숫자를 바로 비교할 수 있다."
        >
          <defs>
            <marker id="mstArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 위: 시험지가 제각각 ---------- */}
          <g {...tipProps('방법마다 데이터와 전처리를 따로 정해서 따로 잰 경우입니다.')}>
            <rect x={CARD_AX - 4} y={4} width={230} height={22} fill="none" pointerEvents="all" />
            <text x={CARD_AX} y={20} className={s.t} style={{fontWeight: 700}}>방법마다 데이터와 시험지가 다르면</text>
            <TipMark x={CARD_AX} y={20} text="방법마다 데이터와 시험지가 다르면" bold anchor="start" />
          </g>
          <MethodCard x={CARD_AX} name="방법 A" color={CA} rate="2%" tipProps={tipProps} />
          <MethodCard x={CARD_BX} name="방법 B" color={CB} rate="3%" tipProps={tipProps} />
          <text x={W / 2} y={CARD_Y + CARD_H / 2 + 4} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: MUTED}}>vs</text>

          <g {...tipProps('두 오류가 다른 시험지에서 나왔으니, 차이가 방법 때문인지 시험이 쉬워서인지 가를 수 없습니다. 전처리만 달라도 차이가 큽니다.')}>
            <rect x={CARD_AX} y={Q_Y} width={W - 32} height={Q_H} rx={9} fill="none" stroke={MUTED} strokeWidth={1.5} strokeDasharray="4 3" pointerEvents="all" />
            <text x={W / 2} y={Q_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>A가 더 나은 방법인가?</text>
            <TipMark x={W / 2} y={Q_Y + 20} text="A가 더 나은 방법인가?" bold />
            <text x={W / 2} y={Q_Y + 37} textAnchor="middle" className={s.ts}>방법 차이와 시험 난이도 차이가 섞여 있어 알 수 없습니다</text>
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 시험지를 하나로 ---------- */}
          <g {...tipProps('학습 집합, 시험 집합, 전처리를 하나로 정해 공개하고 모두가 그 위에서 겨루게 한 것이 MNIST입니다.')}>
            <rect x={CARD_AX - 4} y={BOTTOM_TITLE_Y - 18} width={260} height={22} fill="none" pointerEvents="all" />
            <text x={CARD_AX} y={BOTTOM_TITLE_Y - 2} className={s.t} style={{fontWeight: 700}}>시험지와 전처리를 하나로 정하면 (MNIST)</text>
            <TipMark x={CARD_AX} y={BOTTOM_TITLE_Y - 2} text="시험지와 전처리를 하나로 정하면 (MNIST)" bold anchor="start" />
          </g>
          <g {...tipProps('모두가 같은 학습 60,000장으로 학습하고 같은 시험 10,000장으로 잽니다. 전처리도 하나로 정해져 있습니다.')}>
            <rect x={CARD_AX} y={SET_Y} width={W - 32} height={SET_H} rx={9} fill={tint(COK, 10)} stroke={COK} strokeWidth={2} pointerEvents="all" />
            <text x={W / 2} y={SET_Y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>학습 60,000장 · 시험 10,000장 · 전처리 하나</text>
            <text x={W / 2} y={SET_Y + 35} textAnchor="middle" className={s.ts}>모든 방법이 같은 시험지로 잰다</text>
          </g>

          <line x1={CARD_AX + CHIP_W / 2} y1={SET_Y + SET_H + 2} x2={CARD_AX + CHIP_W / 2} y2={CHIP_Y - 3} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#mstArrow)" />
          <line x1={CARD_BX + CHIP_W / 2} y1={SET_Y + SET_H + 2} x2={CARD_BX + CHIP_W / 2} y2={CHIP_Y - 3} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#mstArrow)" />

          <g {...tipProps('같은 시험지에서 잰 선형 분류기의 시험 오류입니다. 전처리를 하지 않으면 12%입니다.')}>
            <rect x={CARD_AX} y={CHIP_Y} width={CHIP_W} height={CHIP_H} rx={9} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
            <text x={CARD_AX + CHIP_W / 2} y={CHIP_Y + 17} textAnchor="middle" className={s.ts}>선형 분류기, 보정 전</text>
            <text x={CARD_AX + CHIP_W / 2} y={CHIP_Y + 34} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>오류 12%</text>
          </g>
          <g {...tipProps('같은 선형 분류기에 글씨의 기울기를 바로잡는 전처리만 더했더니 8.4%가 되었습니다. 전처리만으로 이만큼 달라집니다.')}>
            <rect x={CARD_BX} y={CHIP_Y} width={CHIP_W} height={CHIP_H} rx={9} fill={tint(COK, 12)} stroke={COK} strokeWidth={1.5} pointerEvents="all" />
            <text x={CARD_BX + CHIP_W / 2} y={CHIP_Y + 17} textAnchor="middle" className={s.ts}>선형 분류기, 기울기 보정 후</text>
            <text x={CARD_BX + CHIP_W / 2} y={CHIP_Y + 34} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>오류 8.4%</text>
          </g>
          <text x={W / 2} y={CHIP_Y + CHIP_H / 2 + 5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: MUTED}}>vs</text>

          <text x={W / 2} y={H - 6} textAnchor="middle" className={s.ts}>시험지가 같아서 숫자를 바로 견줄 수 있습니다</text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
