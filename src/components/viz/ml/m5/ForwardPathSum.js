import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {W_STATES, W_OBS, weatherA, weatherEmit, weatherStart, allWeatherPaths} from './util';
import {SURF, MUTED, tint, stateColor, fp, iga} from './hmmWeatherCommon';

// 전방 알고리즘 한계: 관측열 (산책, 쇼핑, 청소)를 내는 날씨열 8개의 확률을 막대로 그리고, 8개를 이어 붙인 합(관측열의 확률)과 최댓값(비터비)을 비교하는 정적 그림.
// 색: 최댓값 경로 주황(--vb, 전방 그림에서 비터비의 색), 나머지 회색, 상태 칩은 맑음 금색 비 파랑.
// 좌표: viewBox 460 x 318. 머리글 y 30, 막대 줄 y 40~216(줄 간격 24), 합 막대 y 254~280, 최댓값 표시 y 288~306.

const W = 460;
const H = 318;
const A = weatherA();
const PATHS = allWeatherPaths(A); // [{path: [a, b, c], p}] 맑음-맑음-맑음부터 비-비-비까지
const TOTAL = PATHS.reduce((x, r) => x + r.p, 0);
const MAXP = Math.max(...PATHS.map((r) => r.p));
const MAX_I = PATHS.findIndex((r) => r.p === MAXP);

const ROW_Y0 = 40;
const ROW_STEP = 24;
const ROW_H = 16;
const CHIP_W = 22;
const CHIP_X0 = 12;
const BAR_X = 96;
const STACK_X = 24;
const STACK_W = 400;
const PX = STACK_W / TOTAL; // 확률 1당 길이(줄 막대와 합 막대가 같은 축척)
const STACK_Y = 254;
const STACK_H = 26;
const ORANGE = 'var(--vb)';

const nameOf = (st) => W_STATES[st];
const seq = (path) => path.map(nameOf).join('-');
const factors = (path) => {
  const [a, b, c] = path;
  return [weatherStart(a), weatherEmit(a, 0), A[a][b], weatherEmit(b, 1), A[b][c], weatherEmit(c, 2)];
};
const tipPath = (r, i) => {
  const q = seq(r.path);
  const share = Math.round((r.p / TOTAL) * 100);
  return `${q}${iga(q)} 관측 (${W_OBS.join(', ')})를 낼 확률은 ${factors(r.path).map(fp).join(' × ')} = ${fp(r.p)}입니다. 합 ${fp(TOTAL)}의 약 ${share}%입니다.${i === MAX_I ? ' 여덟 개 중 가장 큽니다(비터비가 고르는 경로).' : ''}`;
};

export default function ForwardPathSum() {
  const {tipProps, tipLayer} = useSvgTip();
  let acc = 0;
  const segs = PATHS.map((r) => {
    const x = STACK_X + acc * PX;
    acc += r.p;
    return {x, w: r.p * PX};
  });
  const maxSeg = segs[MAX_I];
  const pct = Math.round((MAXP / TOTAL) * 100);
  const braceY = STACK_Y + STACK_H + 8;

  return (
    <Viz
      title={`관측 (${W_OBS.join(', ')})를 내는 여덟 날씨열의 확률`}
      caption={`위: 날씨열마다 관측열을 낼 확률입니다. 아래: 여덟 개를 이어 붙인 길이가 관측열 자체의 확률 ${fp(TOTAL)}이고, 가장 긴 막대 하나(주황, ${fp(MAXP)})는 그 약 ${pct}%입니다. 위와 아래의 막대는 같은 축척입니다.`}
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`날씨열 8개의 확률 막대. ${PATHS.map((r) => `${seq(r.path)} ${fp(r.p)}`).join(', ')}. 여덟 개를 모두 더하면 ${fp(TOTAL)}이고, 가장 큰 ${seq(PATHS[MAX_I].path)}의 ${fp(MAXP)}는 합의 약 ${pct}퍼센트이다.`}
        >
          <g {...tipProps('날씨열은 1일차, 2일차, 3일차의 날씨를 차례로 적은 것입니다. 상태가 2개이고 길이가 3이라 2×2×2 = 8개입니다.')}>
            <rect x={CHIP_X0} y={18} width={80} height={16} fill="none" pointerEvents="all" />
            <text x={CHIP_X0} y={30} className={s.ts} style={{fontWeight: 700}}>
              날씨열
            </text>
            <TipMark x={CHIP_X0} y={30} text="날씨열" size={11.5} bold anchor="start" />
          </g>
          <g {...tipProps('막대 길이는 그 날씨열이 관측열을 낼 확률에 비례합니다. 시작 × 방출 × 전이 × 방출 × 전이 × 방출을 곱한 값입니다.')}>
            <rect x={BAR_X} y={18} width={170} height={16} fill="none" pointerEvents="all" />
            <text x={BAR_X} y={30} className={s.ts} style={{fontWeight: 700}}>
              관측열을 낼 확률
            </text>
            <TipMark x={BAR_X} y={30} text="관측열을 낼 확률" size={11.5} bold anchor="start" />
          </g>

          {/* ---------- 날씨열마다 막대 ---------- */}
          {PATHS.map((r, i) => {
            const y = ROW_Y0 + i * ROW_STEP;
            const isMax = i === MAX_I;
            const w = r.p * PX;
            return (
              <g key={`row-${i}`}>
                {r.path.map((st, k) => (
                  <g key={`chip-${i}-${k}`} {...tipProps(`${k + 1}일차 날씨가 ${nameOf(st)}인 경우입니다.`)}>
                    <rect x={CHIP_X0 + k * (CHIP_W + 3)} y={y} width={CHIP_W} height={ROW_H} rx={5} fill={tint(stateColor(st), 24)} stroke={stateColor(st)} strokeWidth={1.1} pointerEvents="all" />
                    <text x={CHIP_X0 + k * (CHIP_W + 3) + CHIP_W / 2} y={y + 12} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fontSize: 11.5}}>
                      {nameOf(st).slice(0, 1)}
                    </text>
                  </g>
                ))}
                <g {...tipProps(tipPath(r, i))}>
                  <rect x={BAR_X} y={y} width={w} height={ROW_H} rx={3} fill={isMax ? tint(ORANGE, 75) : tint(MUTED, 40)} stroke={isMax ? ORANGE : 'none'} strokeWidth={isMax ? 1.5 : 0} pointerEvents="all" />
                  <text x={BAR_X + w + 6} y={y + 12.5} className={s.t} style={{fontWeight: isMax ? 700 : 400, fontVariantNumeric: 'tabular-nums', fontSize: 12.5}}>
                    {fp(r.p)}
                  </text>
                  <TipMark x={BAR_X + w + 6} y={y + 12.5} text={fp(r.p)} size={12.5} bold={isMax} anchor="start" dy={3} />
                </g>
              </g>
            );
          })}

          {/* ---------- 여덟 개를 이어 붙인 합 ---------- */}
          <text x={STACK_X} y={STACK_Y - 8} className={s.t} style={{fontWeight: 700}}>
            {`여덟 개를 모두 더하면 ${fp(TOTAL)} = 관측열의 확률`}
          </text>
          {PATHS.map((r, i) => (
            <g key={`seg-${i}`} {...tipProps(tipPath(r, i))}>
              <rect x={segs[i].x} y={STACK_Y} width={segs[i].w} height={STACK_H} fill={i === MAX_I ? tint(ORANGE, 75) : tint(MUTED, i % 2 ? 30 : 48)} stroke={SURF} strokeWidth={1.5} pointerEvents="all" />
            </g>
          ))}
          <rect x={STACK_X} y={STACK_Y} width={STACK_W} height={STACK_H} rx={2} fill="none" stroke={MUTED} strokeWidth={1} pointerEvents="none" />

          {/* 최댓값 구간 표시 */}
          <g {...tipProps(`비터비가 남기는 값입니다. 가장 큰 날씨열 하나(${seq(PATHS[MAX_I].path)}, ${fp(MAXP)})만 보면 합 ${fp(TOTAL)}의 약 ${pct}%만 보게 됩니다.`)}>
            <path d={`M${maxSeg.x} ${braceY} L${maxSeg.x} ${braceY + 5} L${maxSeg.x + maxSeg.w} ${braceY + 5} L${maxSeg.x + maxSeg.w} ${braceY}`} fill="none" stroke={ORANGE} strokeWidth={2} />
            <rect x={maxSeg.x + maxSeg.w / 2 - 110} y={braceY + 8} width={220} height={20} fill="none" pointerEvents="all" />
            <text x={maxSeg.x + maxSeg.w / 2} y={braceY + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: ORANGE}}>
              {`최댓값 ${fp(MAXP)} (합의 약 ${pct}%)`}
            </text>
            <TipMark x={maxSeg.x + maxSeg.w / 2} y={braceY + 23} text={`최댓값 ${fp(MAXP)} (합의 약 ${pct}%)`} bold />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
