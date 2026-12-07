import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {W_STATES, W_OBS, weatherA, weatherEmit, weatherStart} from './util';
import {SURF, LINE, MUTED, C_INIT, C_TRANS, C_EMIT, tint, stateColor, fp, iga, eul, euro} from './hmmWeatherCommon';

// HMM 배경: 이틀의 관측 (쇼핑, 산책)에서 날씨를 짐작할 때, 각 날을 따로 판단한 답과 이틀을 이어서 곱한 답이 다르다는 정적 그림.
// 위: 날마다 "그 날씨에서 그 일을 할 확률(방출)"만 비교한다. 아래: 날씨열 4개의 확률을 시작 x 방출 x 전이 x 방출로 곱한다.
// 색: 맑음 금색, 비 파랑, 따로 판단한 답 빨강(--vbad), 곱이 가장 큰 열 초록(--vok).
// 좌표: viewBox 460 x 384. 위 구역 y 0~168, 구분선 y 170, 아래 구역 y 176~346, 범례 y 364.

const W = 460;
const H = 384;
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';

const OBS_IDX = [1, 0]; // 1일차 쇼핑, 2일차 산책 (W_OBS의 색인)
const A = weatherA();
const pickEmit = (t) => (weatherEmit(1, OBS_IDX[t]) > weatherEmit(0, OBS_IDX[t]) ? 1 : 0);
const SEP = [pickEmit(0), pickEmit(1)]; // 따로 판단한 상태열

const ROWS = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
].map(([a, b]) => {
  const f = [weatherStart(a), weatherEmit(a, OBS_IDX[0]), A[a][b], weatherEmit(b, OBS_IDX[1])];
  return {a, b, f, p: f[0] * f[1] * f[2] * f[3]};
});
const SEPROW = ROWS.find((r) => r.a === SEP[0] && r.b === SEP[1]);
const BEST = ROWS.reduce((m, r) => (r.p > m.p ? r : m), ROWS[0]);

// 위 구역
const COL_X = [14, 244];
const COL_W = 202;
const S1_TITLE_Y = 16;
const DAY_Y = 26;
const DAY_H = 26;
const BAR_Y = [62, 88];
const BAR_H = 20;
const CHIP_W = 44;
const BAR_X = 52; // 열 왼쪽에서 막대까지
const BAR_PX = 150; // 확률 1당 막대 길이
const VERDICT_Y = 130;
const SEP_Y = 136;
const SEP_H = 20;
const DIV_Y = 170;

// 아래 구역
const S2_TITLE_Y = 192;
const HEAD_Y = 208;
const ROW_Y0 = 230;
const ROW_H = 26;
const ROW_STEP = 30;
const CH_W = 38;
const CELL_X = [104, 158, 212, 266];
const CELL_W = 50;
const EQ_X = 330;
const PROD_X = 342;
const PROD_W = 108;
const PROD_BAR_X = 394;
const PROD_PX = 700;
const LEG_Y = 366;

const HEAD = [
  ['시작', 'π'],
  ['방출', '1일차'],
  ['전이', '1→2'],
  ['방출', '2일차'],
];

const nameOf = (st) => W_STATES[st];
const obsName = (t) => W_OBS[OBS_IDX[t]];
const seqName = (a, b) => `${nameOf(a)}-${nameOf(b)}`;

const TIP_HEAD = [
  '시작 확률 π입니다. 첫날 날씨가 그 날씨일 확률로, 맑음 0.6, 비 0.4입니다.',
  '1일차의 방출 확률입니다. 1일차 날씨가 그 날씨일 때 1일차 관측(쇼핑)이 나올 확률입니다.',
  '전이 확률 A입니다. 1일차 날씨에서 2일차 날씨로 이어질 확률로, 맑음에서 맑음 0.7, 맑음에서 비 0.3, 비에서 맑음 0.4, 비에서 비 0.6입니다.',
  '2일차의 방출 확률입니다. 2일차 날씨가 그 날씨일 때 2일차 관측(산책)이 나올 확률입니다.',
];

const tipCell = (r, k) => {
  const a = nameOf(r.a);
  const b = nameOf(r.b);
  if (k === 0) return `첫날이 ${a}일 확률(시작 확률)은 ${fp(r.f[0])}입니다.`;
  if (k === 1) return `${a}인 날 ${obsName(0)}${eul(obsName(0))} 할 확률(방출 확률)은 ${fp(r.f[1])}입니다. 1일차 관측이 ${obsName(0)}이므로 이 값을 곱합니다.`;
  if (k === 2) return `${a}에서 ${b}${euro(b)} 날씨가 이어질 확률(전이 확률)은 ${fp(r.f[2])}입니다.`;
  return `${b}인 날 ${obsName(1)}${eul(obsName(1))} 할 확률(방출 확률)은 ${fp(r.f[3])}입니다. 2일차 관측이 ${obsName(1)}이므로 이 값을 곱합니다.`;
};
const tipProd = (r) => {
  const q = seqName(r.a, r.b);
  const tail = r === BEST ? ' 네 열 중 가장 큽니다.' : r.a === SEP[0] && r.b === SEP[1] ? ' 각 날을 따로 판단해 고른 열인데, 이어서 곱하면 더 큰 열이 있습니다.' : '';
  return `${q}${iga(q)} 이틀의 관측(${obsName(0)}, ${obsName(1)})을 낼 확률입니다. ${r.f.map(fp).join(' × ')} = ${fp(r.p)}.${tail}`;
};

function Chip({x, y, w, h = 20, st, tip, label, fs = 12}) {
  const c = stateColor(st);
  const text = label || nameOf(st);
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill={tint(c, 24)} stroke={c} strokeWidth={1.2} pointerEvents="all" />
      <text x={x + w / 2} y={y + h / 2 + 4.2} textAnchor="middle" className={s.t} style={{fontSize: fs, fontWeight: 600}}>
        {text}
      </text>
    </g>
  );
}

export default function HmmTwoDayCompare() {
  const {tipProps, tipLayer} = useSvgTip();
  const dayTip = (t) => `${t + 1}일차에 본 것은 ${obsName(t)}입니다. 날씨는 보이지 않아서, 이 관측이 어느 날씨에서 더 잘 나오는지로 짐작합니다.`;
  const stateTip = (st) => `${nameOf(st)}: 그날 날씨가 ${nameOf(st)}이었다고 놓아 본 경우입니다.`;
  const barTip = (t, st) => {
    const v = weatherEmit(st, OBS_IDX[t]);
    const other = weatherEmit(1 - st, OBS_IDX[t]);
    const win = v > other;
    return `${nameOf(st)}인 날 ${obsName(t)}${eul(obsName(t))} 할 확률(방출 확률)은 ${fp(v)}입니다. ${nameOf(1 - st)}인 날의 ${fp(other)}보다 ${win ? '커서 따로 보면 이쪽이 이깁니다' : '작아서 따로 보면 지는 쪽입니다'}.`;
  };
  const verdictText = (t) => `${nameOf(SEP[t])}${iga(nameOf(SEP[t]))} 더 큼`;
  const verdictTip = (t) => `${t + 1}일차만 보고 고른 날씨입니다. 앞뒤 날은 보지 않았습니다.`;

  return (
    <Viz
      title="이틀의 관측 (쇼핑, 산책)에서 날씨를 짐작하기"
      caption="위: 각 날을 따로 보면 날씨는 비-맑음입니다. 아래: 날씨열 네 개의 확률을 시작 × 방출 × 전이 × 방출로 곱하면, 이어서 본 최대는 맑음-맑음(0.0756)이고 따로 고른 비-맑음(0.0384)은 그보다 작습니다. 막대 길이는 확률에 비례합니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="1일차 관측 쇼핑, 2일차 관측 산책. 위쪽은 날마다 따로 비교한 결과로, 쇼핑은 맑음 0.3보다 비 0.4가 크고 산책은 비 0.1보다 맑음 0.6이 커서 비-맑음을 고른다. 아래쪽 표는 날씨열 네 개의 확률을 곱한 결과로 맑음-맑음 0.0756, 맑음-비 0.0054, 비-맑음 0.0384, 비-비 0.0096이며 맑음-맑음이 가장 크다."
        >
          {/* ---------- 위: 각 날을 따로 판단 ---------- */}
          <text x={COL_X[0]} y={S1_TITLE_Y} className={s.t} style={{fontWeight: 700}}>
            1. 각 날을 따로 판단하면
          </text>

          {[0, 1].map((t) => {
            const x0 = COL_X[t];
            return (
              <g key={`day-${t}`}>
                <g {...tipProps(dayTip(t))}>
                  <rect x={x0} y={DAY_Y} width={COL_W} height={DAY_H} rx={7} fill={tint(MUTED, 12)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
                  <text x={x0 + COL_W / 2} y={DAY_Y + 17.5} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
                    {`${t + 1}일차 · ${obsName(t)}`}
                  </text>
                  <TipMark x={x0 + COL_W / 2} y={DAY_Y + 17.5} text={`${t + 1}일차 · ${obsName(t)}`} bold />
                </g>
                {[0, 1].map((st) => {
                  const y = BAR_Y[st];
                  const v = weatherEmit(st, OBS_IDX[t]);
                  const win = st === SEP[t];
                  return (
                    <g key={`bar-${t}-${st}`}>
                      <Chip x={x0} y={y} w={CHIP_W} h={BAR_H} st={st} tip={tipProps(stateTip(st))} />
                      <g {...tipProps(barTip(t, st))}>
                        <rect x={x0 + BAR_X} y={y} width={v * BAR_PX} height={BAR_H} rx={4} fill={win ? tint(BAD, 55) : tint(MUTED, 35)} stroke={win ? BAD : 'none'} strokeWidth={win ? 1.5 : 0} pointerEvents="all" />
                        <text x={x0 + BAR_X + v * BAR_PX + 6} y={y + 14.5} className={s.t} style={{fontWeight: win ? 700 : 400, fontVariantNumeric: 'tabular-nums'}}>
                          {fp(v)}
                        </text>
                        <TipMark x={x0 + BAR_X + v * BAR_PX + 6} y={y + 14.5} text={fp(v)} bold={win} anchor="start" />
                      </g>
                    </g>
                  );
                })}
                <g {...tipProps(verdictTip(t))}>
                  <text x={x0 + COL_W / 2} y={VERDICT_Y} textAnchor="middle" className={s.t} style={{fill: BAD, fontWeight: 700}}>
                    {verdictText(t)}
                  </text>
                  <TipMark x={x0 + COL_W / 2} y={VERDICT_Y} text={verdictText(t)} bold />
                </g>
              </g>
            );
          })}

          {/* 따로 고른 열 */}
          <text x={COL_X[0]} y={SEP_Y + 14.5} className={s.t} style={{fontWeight: 600}}>
            따로 고른 열
          </text>
          <Chip x={96} y={SEP_Y} w={CH_W} st={SEP[0]} tip={tipProps(stateTip(SEP[0]))} />
          <text x={96 + CH_W + 3} y={SEP_Y + 14.5} textAnchor="middle" className={s.t}>
            -
          </text>
          <Chip x={96 + CH_W + 6} y={SEP_Y} w={CH_W} st={SEP[1]} tip={tipProps(stateTip(SEP[1]))} />
          <text x={96 + CH_W * 2 + 14} y={SEP_Y + 14.5} className={s.ts}>
            날마다 이긴 쪽을 이은 답
          </text>

          <line x1={14} y1={DIV_Y} x2={W - 14} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: 날씨열 전체의 확률 ---------- */}
          <text x={COL_X[0]} y={S2_TITLE_Y} className={s.t} style={{fontWeight: 700}}>
            2. 이틀을 이어서 보면 (날씨열 네 개)
          </text>

          {HEAD.map((h, k) => {
            const cx = CELL_X[k] + CELL_W / 2;
            return (
              <g key={`hd-${k}`} {...tipProps(TIP_HEAD[k])}>
                <rect x={CELL_X[k]} y={HEAD_Y - 11} width={CELL_W} height={30} fill="none" pointerEvents="all" />
                <text x={cx} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
                  {h[0]}
                </text>
                <TipMark x={cx} y={HEAD_Y} text={h[0]} size={12} bold dy={3} />
                <text x={cx} y={HEAD_Y + 13} textAnchor="middle" className={s.ts}>
                  {h[1]}
                </text>
              </g>
            );
          })}
          <g {...tipProps('이틀 전체의 확률입니다. 왼쪽 네 값을 모두 곱한 것입니다.')}>
            <rect x={PROD_X} y={HEAD_Y - 11} width={PROD_W} height={30} fill="none" pointerEvents="all" />
            <text x={PROD_X + PROD_W / 2} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              곱
            </text>
            <TipMark x={PROD_X + PROD_W / 2} y={HEAD_Y} text="곱" size={12} bold dy={3} />
            <text x={PROD_X + PROD_W / 2} y={HEAD_Y + 13} textAnchor="middle" className={s.ts}>
              이틀 확률
            </text>
          </g>

          {ROWS.map((r, i) => {
            const y = ROW_Y0 + i * ROW_STEP;
            const isSep = r.a === SEP[0] && r.b === SEP[1];
            const isBest = r === BEST;
            const frame = isBest ? OK : isSep ? BAD : null;
            return (
              <g key={`row-${i}`}>
                {frame ? (
                  <rect x={8} y={y - 3} width={W - 16} height={ROW_H + 6} rx={8} fill="none" stroke={frame} strokeWidth={isBest ? 2.5 : 1.8} strokeDasharray={isBest ? undefined : '5 3'} pointerEvents="none" />
                ) : null}
                <Chip x={14} y={y + 3} w={CH_W} h={ROW_H - 6} st={r.a} tip={tipProps(stateTip(r.a))} />
                <text x={14 + CH_W + 3} y={y + 17} textAnchor="middle" className={s.t}>
                  -
                </text>
                <Chip x={14 + CH_W + 6} y={y + 3} w={CH_W} h={ROW_H - 6} st={r.b} tip={tipProps(stateTip(r.b))} />
                {r.f.map((v, k) => (
                  <g key={`c-${i}-${k}`} {...tipProps(tipCell(r, k))}>
                    <rect x={CELL_X[k]} y={y} width={CELL_W} height={ROW_H} rx={5} fill={tint(k === 2 ? C_TRANS : k === 0 ? C_INIT : C_EMIT, 14)} stroke={LINE} strokeWidth={1} />
                    <text x={CELL_X[k] + CELL_W / 2} y={y + 17.5} textAnchor="middle" className={s.t} style={{fontVariantNumeric: 'tabular-nums'}}>
                      {fp(v)}
                    </text>
                    <TipMark x={CELL_X[k] + CELL_W / 2} y={y + 17.5} text={fp(v)} />
                  </g>
                ))}
                <text x={EQ_X} y={y + 17.5} textAnchor="middle" className={s.t}>
                  =
                </text>
                <g {...tipProps(tipProd(r))}>
                  <rect x={PROD_X} y={y} width={PROD_W} height={ROW_H} rx={5} fill={SURF} stroke={LINE} strokeWidth={1} />
                  <text x={PROD_X + 6} y={y + 17.5} className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
                    {fp(r.p)}
                  </text>
                  <TipMark x={PROD_X + 6} y={y + 17.5} text={fp(r.p)} bold anchor="start" />
                  <rect x={PROD_BAR_X} y={y + 7} width={r.p * PROD_PX} height={ROW_H - 14} rx={3} fill={isBest ? tint(OK, 70) : isSep ? tint(BAD, 55) : tint(MUTED, 40)} />
                </g>
              </g>
            );
          })}

          {/* ---------- 범례 ---------- */}
          <rect x={14} y={LEG_Y - 10} width={22} height={12} rx={4} fill="none" stroke={BAD} strokeWidth={1.8} strokeDasharray="5 3" />
          <text x={42} y={LEG_Y} className={s.ts}>
            {`따로 판단해 고른 열 (${fp(SEPROW.p)})`}
          </text>
          <rect x={246} y={LEG_Y - 10} width={22} height={12} rx={4} fill="none" stroke={OK} strokeWidth={2.5} />
          <text x={274} y={LEG_Y} className={s.ts}>
            이어서 곱한 값이 가장 큰 열
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
