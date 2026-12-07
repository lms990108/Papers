import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {W_STATES, W_OBS, weatherA, weatherEmit, weatherStart} from './util';
import {BASE, SURF, MUTED, C_INIT, C_TRANS, C_EMIT, tint, stateColor, fp, eul, euro} from './hmmWeatherCommon';

// HMM 구조: 보이지 않는 상태가 사슬로 이어지고(전이), 각 상태가 관측 하나를 내는(방출) 모양을 날씨열 (맑음, 비, 비)로 그린 정적 그림.
// 그림의 화살표 여섯 개(시작 1, 방출 3, 전이 2)가 아래 칸 여섯 개의 곱이 된다. 화살표와 칸은 같은 번호 배지로 잇는다.
// 색: 시작 회색, 전이 보라, 방출 주황. 상태 상자는 맑음 금색, 비 파랑.
// 좌표: viewBox 460 x 336. 범례 y 14, 상태 줄 y 54~90, 관측 줄 y 152~188, 곱 칸 y 258~296, 결과 y 327.

const W = 460;
const H = 336;
const A = weatherA();
const Q = [0, 1, 1]; // 상태열: 맑음, 비, 비
const O = [0, 1, 2]; // 관측열: 산책, 쇼핑, 청소

const CX = [118, 248, 378];
const NODE_W = 84;
const NODE_H = 36;
const ST_Y = 54;
const OB_Y = 152;
const MID_Y = ST_Y + NODE_H / 2; // 가로 화살표의 높이
const GAP = 4;

const nameOf = (st) => W_STATES[st];
const obsOf = (t) => W_OBS[O[t]];

// 여섯 곱셈 인자를 시간 순서대로: 시작, 방출, 전이, 방출, 전이, 방출
const FACTORS = [
  {type: 'init', v: weatherStart(Q[0]), tip: `시작 확률입니다. 첫날 날씨가 ${nameOf(Q[0])}일 확률은 ${fp(weatherStart(Q[0]))}입니다.`},
  {type: 'emit', v: weatherEmit(Q[0], O[0]), tip: `방출 확률입니다. ${nameOf(Q[0])}인 날 ${obsOf(0)}${eul(obsOf(0))} 할 확률은 ${fp(weatherEmit(Q[0], O[0]))}입니다. 관측은 그날의 날씨만 보고 정해집니다.`},
  {type: 'trans', v: A[Q[0]][Q[1]], tip: `전이 확률입니다. 어제가 ${nameOf(Q[0])}일 때 오늘이 ${nameOf(Q[1])}${euro(nameOf(Q[1]))} 이어질 확률은 ${fp(A[Q[0]][Q[1]])}입니다. 오늘 날씨는 바로 어제 날씨만 보고 정해집니다(마르코프 가정).`},
  {type: 'emit', v: weatherEmit(Q[1], O[1]), tip: `방출 확률입니다. ${nameOf(Q[1])}인 날 ${obsOf(1)}${eul(obsOf(1))} 할 확률은 ${fp(weatherEmit(Q[1], O[1]))}입니다.`},
  {type: 'trans', v: A[Q[1]][Q[2]], tip: `전이 확률입니다. 어제가 ${nameOf(Q[1])}일 때 오늘도 ${nameOf(Q[2])}${euro(nameOf(Q[2]))} 이어질 확률은 ${fp(A[Q[1]][Q[2]])}입니다.`},
  {type: 'emit', v: weatherEmit(Q[2], O[2]), tip: `방출 확률입니다. ${nameOf(Q[2])}인 날 ${obsOf(2)}${eul(obsOf(2))} 할 확률은 ${fp(weatherEmit(Q[2], O[2]))}입니다.`},
];
const PRODUCT = FACTORS.reduce((p, f) => p * f.v, 1);

const TYPE = {
  init: {color: C_INIT, name: '시작', marker: 'hmmArrInit'},
  trans: {color: C_TRANS, name: '전이', marker: 'hmmArrTrans'},
  emit: {color: C_EMIT, name: '방출', marker: 'hmmArrEmit'},
};

const TIP_LEGEND = {
  init: '시작 확률 π입니다. 첫날 날씨가 맑음일 확률 0.6, 비일 확률 0.4처럼 시작 상태의 확률입니다.',
  trans: '전이 확률 A입니다. 어제 날씨에서 오늘 날씨로 이어질 확률이고, 한 행의 합은 1입니다.',
  emit: '방출 확률 B입니다. 그날의 날씨에서 그 일(산책, 쇼핑, 청소)을 할 확률이고, 한 행의 합은 1입니다.',
};

// 번호 배지: 화살표와 아래 칸을 같은 번호로 잇는다.
function Badge({x, y, n, color}) {
  return (
    <g pointerEvents="none">
      <circle cx={x} cy={y} r={8} fill={tint(color, 22)} stroke={color} strokeWidth={1.3} />
      <text x={x} y={y + 4} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 700, fontSize: 11}}>
        {n}
      </text>
    </g>
  );
}

function Node({cx, y, label, color, tip}) {
  return (
    <g {...tip}>
      <rect x={cx - NODE_W / 2} y={y} width={NODE_W} height={NODE_H} rx={9} fill={tint(color, 24)} stroke={color} strokeWidth={1.6} pointerEvents="all" />
      <text x={cx} y={y + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={cx} y={y + 23} text={label} bold />
    </g>
  );
}

// 화살표: 선, 끝 화살촉, 투명한 굵은 hit 선, 값 글자, 번호 배지
function Arrow({x1, y1, x2, y2, f, n, lx, ly, bx, by, tip}) {
  const T = TYPE[f.type];
  return (
    <g {...tip}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={T.color} strokeWidth={2} markerEnd={`url(#${T.marker})`} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={16} pointerEvents="stroke" />
      <text x={lx} y={ly} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums', paintOrder: 'stroke', stroke: SURF, strokeWidth: 3}}>
        {fp(f.v)}
      </text>
      <Badge x={bx} y={by} n={n} color={T.color} />
    </g>
  );
}

export default function HmmChainProduct() {
  const {tipProps, tipLayer} = useSvgTip();

  const CHIP_W = 58;
  const CHIP_STEP = 76;
  const CHIP_X0 = 11;
  const CHIP_Y = 258;
  const CHIP_H = 38;

  return (
    <Viz
      title="HMM의 구조: 보이지 않는 날씨가 이어지며 관측을 냅니다"
      caption="상태열 (맑음, 비, 비)와 관측열 (산책, 쇼핑, 청소)가 같이 나올 확률은 화살표 여섯 개의 값을 곱한 것입니다. 번호가 같은 화살표와 칸이 같은 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 줄은 보이지 않는 날씨로 맑음, 비, 비가 화살표로 이어진다. 아래쪽 줄은 보이는 관측으로 산책, 쇼핑, 청소이고 각 날씨에서 아래로 화살표가 내려온다. 화살표의 값은 시작 0.6, 맑음에서 산책 0.6, 맑음에서 비 0.3, 비에서 쇼핑 0.4, 비에서 비 0.6, 비에서 청소 0.5이며 모두 곱하면 0.01296이다."
        >
          <defs>
            {Object.values(TYPE).map((T) => (
              <marker key={T.marker} id={T.marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0 1 L10 5 L0 9 z" fill={T.color} />
              </marker>
            ))}
          </defs>

          {/* ---------- 범례 ---------- */}
          {[
            ['init', 14, '시작 확률 π'],
            ['trans', 150, '전이 A (상태→상태)'],
            ['emit', 296, '방출 B (상태→관측)'],
          ].map(([k, x, label]) => (
            <g key={`lg-${k}`} {...tipProps(TIP_LEGEND[k])}>
              <rect x={x} y={2} width={k === 'init' ? 100 : 140} height={18} fill="none" pointerEvents="all" />
              <line x1={x} y1={11} x2={x + 20} y2={11} stroke={TYPE[k].color} strokeWidth={2.5} />
              <text x={x + 26} y={15} className={s.ts}>
                {label}
              </text>
              <TipMark x={x + 26} y={15} text={label} size={11.5} anchor="start" dy={3} />
            </g>
          ))}

          {/* ---------- 상태 줄 ---------- */}
          <text x={14} y={ST_Y - 8} className={s.t} style={{fontWeight: 700}}>
            상태 (보이지 않는 날씨)
          </text>
          {Q.map((st, t) => (
            <Node key={`st-${t}`} cx={CX[t]} y={ST_Y} label={`${t + 1}일차 ${nameOf(st)}`} color={stateColor(st)} tip={tipProps(`${t + 1}일차의 날씨는 ${nameOf(st)}입니다. 실제로는 보이지 않는 값이고, 아래 관측을 보고 짐작해야 합니다.`)} />
          ))}
          {/* 시작 화살표 */}
          <Arrow tip={tipProps(FACTORS[0].tip)} x1={20} y1={MID_Y} x2={CX[0] - NODE_W / 2 - GAP} y2={MID_Y} f={FACTORS[0]} n={1} lx={(20 + CX[0] - NODE_W / 2) / 2 - 2} ly={MID_Y - 7} bx={(20 + CX[0] - NODE_W / 2) / 2 - 2} by={MID_Y + 17} />
          {/* 전이 화살표 */}
          <Arrow tip={tipProps(FACTORS[2].tip)} x1={CX[0] + NODE_W / 2 + GAP} y1={MID_Y} x2={CX[1] - NODE_W / 2 - GAP} y2={MID_Y} f={FACTORS[2]} n={3} lx={(CX[0] + CX[1]) / 2} ly={MID_Y - 7} bx={(CX[0] + CX[1]) / 2} by={MID_Y + 17} />
          <Arrow tip={tipProps(FACTORS[4].tip)} x1={CX[1] + NODE_W / 2 + GAP} y1={MID_Y} x2={CX[2] - NODE_W / 2 - GAP} y2={MID_Y} f={FACTORS[4]} n={5} lx={(CX[1] + CX[2]) / 2} ly={MID_Y - 7} bx={(CX[1] + CX[2]) / 2} by={MID_Y + 17} />

          {/* ---------- 방출 화살표 ---------- */}
          {[1, 3, 5].map((fi, t) => (
            <Arrow tip={tipProps(FACTORS[fi].tip)} key={`em-${t}`} x1={CX[t]} y1={ST_Y + NODE_H + GAP} x2={CX[t]} y2={OB_Y - GAP} f={FACTORS[fi]} n={fi + 1} lx={CX[t] + 22} ly={(ST_Y + NODE_H + OB_Y) / 2 + 4} bx={CX[t] - 18} by={(ST_Y + NODE_H + OB_Y) / 2} />
          ))}

          {/* ---------- 관측 줄 ---------- */}
          {O.map((o, t) => (
            <Node key={`ob-${t}`} cx={CX[t]} y={OB_Y} label={`${t + 1}일차 ${obsOf(t)}`} color={MUTED} tip={tipProps(`${t + 1}일차에 실제로 본 것은 ${obsOf(t)}입니다. 이 열이 입력으로 주어집니다.`)} />
          ))}
          <text x={14} y={OB_Y + NODE_H + 20} className={s.t} style={{fontWeight: 700}}>
            관측 (보이는 일)
          </text>

          {/* ---------- 곱 칸 여섯 개 ---------- */}
          <text x={14} y={CHIP_Y - 10} className={s.t} style={{fontWeight: 700}}>
            여섯 값을 시간 순서대로 곱합니다
          </text>
          {FACTORS.map((f, i) => {
            const T = TYPE[f.type];
            const x = CHIP_X0 + i * CHIP_STEP;
            return (
              <g key={`ch-${i}`}>
                <g {...tipProps(f.tip)}>
                  <rect x={x} y={CHIP_Y} width={CHIP_W} height={CHIP_H} rx={7} fill={tint(T.color, 14)} stroke={T.color} strokeWidth={1.4} pointerEvents="all" />
                  <text x={x + CHIP_W / 2} y={CHIP_Y + 15} textAnchor="middle" className={s.ts}>
                    {T.name}
                  </text>
                  <text x={x + CHIP_W / 2} y={CHIP_Y + 31} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                    {fp(f.v)}
                  </text>
                  <TipMark x={x + CHIP_W / 2} y={CHIP_Y + 31} text={fp(f.v)} bold dy={3} />
                </g>
                <Badge x={x + 8} y={CHIP_Y} n={i + 1} color={T.color} />
                {i < FACTORS.length - 1 ? (
                  <text x={x + CHIP_W + (CHIP_STEP - CHIP_W) / 2} y={CHIP_Y + 24} textAnchor="middle" className={s.t}>
                    ×
                  </text>
                ) : null}
              </g>
            );
          })}

          <g {...tipProps(`상태열 (${Q.map(nameOf).join(', ')})와 관측열 (${O.map((_, t) => obsOf(t)).join(', ')})가 같이 나올 확률입니다. ${FACTORS.map((f) => fp(f.v)).join(' × ')} = ${fp(PRODUCT)}.`)}>
            <rect x={150} y={CHIP_Y + CHIP_H + 10} width={160} height={30} fill="none" pointerEvents="all" />
            <text x={230} y={CHIP_Y + CHIP_H + 31} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 15, fontVariantNumeric: 'tabular-nums'}}>
              {`= ${fp(PRODUCT)}`}
            </text>
            <TipMark x={230} y={CHIP_Y + CHIP_H + 31} text={`= ${fp(PRODUCT)}`} size={15} bold dy={4} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
