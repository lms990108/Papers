import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 12번 호출 루프에서 호출마다 context 전체를 다시 보내는 상황을 막대로 보이는 정적 그림.
// 숫자는 본문과 같다. 호출 k(1부터)의 입력 = 6,000 + 3,500 x (k - 1).
// 첫 호출은 전부 새 글이고, 이후에는 직전 호출의 입력(회색)에 새로 붙은 3,500(주황)이 더해진다.
// 좌표: viewBox 460 x 362. 범례 y 14, 막대 y 30부터 19씩 12줄(끝 y 258), 구분선 y 266, 합계 막대 y 292.

const W = 460;
const H = 362;
const BASE = 6000;
const STEP = 3500;
const CALLS = 12;
const inputOf = (k) => BASE + STEP * (k - 1);
const MAXIN = inputOf(CALLS); // 44,500
const TOTAL = Array.from({length: CALLS}, (_, i) => inputOf(i + 1)).reduce((a, b) => a + b, 0); // 303,000
const NEWSUM = BASE + STEP * (CALLS - 1); // 44,500
const OLDSUM = TOTAL - NEWSUM; // 258,500

const LAB_X = 6;
const BAR_X = 54;
const BAR_W = 330;
const SC = BAR_W / MAXIN;
const Y0 = 30;
const ROW = 19;
const BAR_H = 14;

const SUM_X = 32;
const SUM_W = 396;
const SUM_Y = 292;
const SUM_H = 22;

const SURF = 'var(--ifm-background-surface-color)';
const OLD = 'var(--ifm-color-emphasis-500)';
const NEW = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const f = (n) => n.toLocaleString('en-US');
const pct = (x) => `${(x * 100).toFixed(1)}%`;

export default function PromptCachingResend() {
  const {tipProps, tipLayer} = useSvgTip();
  const oldW = (OLDSUM / TOTAL) * SUM_W;
  const newW = SUM_W - oldW;

  return (
    <Viz
      title="12번 호출 루프: 호출마다 context 전체를 다시 보냅니다"
      caption="호출 k의 입력은 시스템 prompt와 도구 정의 6,000 token에 단계마다 3,500 token씩 쌓인 것입니다. 회색은 직전 호출 때 이미 보낸 글이고 주황은 이번 호출에서 처음 생긴 글입니다. 오른쪽 숫자는 그 호출의 입력 전체 token 수입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="에이전트가 12번 호출할 때마다 입력으로 보내는 token 수를 막대로 그린 그림이다. 첫 호출은 6,000 token이고 이후 호출마다 3,500 token씩 늘어 12번째는 44,500 token이다. 막대의 대부분은 직전 호출에서 이미 보낸 글이고 새로 생긴 것은 호출마다 3,500 token뿐이다. 12번을 모두 더한 입력 303,000 token 중 258,500 token, 85.3퍼센트가 이미 보낸 글을 다시 보낸 것이다."
        >
          {/* 범례 */}
          <rect x={BAR_X} y={5} width={10} height={10} rx={2} fill={tint(OLD, 45)} stroke={OLD} />
          <text x={BAR_X + 15} y={14} className={s.ts}>
            직전 호출에서 이미 보낸 글
          </text>
          <rect x={BAR_X + 168} y={5} width={10} height={10} rx={2} fill={tint(NEW, 55)} stroke={NEW} />
          <text x={BAR_X + 183} y={14} className={s.ts}>
            이번 호출에서 새로 생긴 글
          </text>

          {/* 호출 12줄 */}
          {Array.from({length: CALLS}, (_, i) => {
            const k = i + 1;
            const y = Y0 + i * ROW;
            const total = inputOf(k);
            const prev = k === 1 ? 0 : inputOf(k - 1);
            const added = total - prev;
            const oldPx = prev * SC;
            const newPx = added * SC;
            const labelTip =
              k === 1
                ? '호출 1: 첫 호출은 시스템 prompt와 도구 정의 6,000 token만 보냅니다. 이전에 보낸 글이 없어서 전부 새 글입니다.'
                : `호출 ${k}: 모델에 보내는 입력은 ${f(total)} token입니다. 시스템 prompt와 도구 정의 6,000 token에 지금까지 쌓인 ${k - 1}단계가 모두 붙어서 갑니다.`;
            return (
              <g key={k}>
                <g {...tipProps(labelTip)}>
                  <rect x={LAB_X - 2} y={y - 1} width={BAR_X - LAB_X - 2} height={BAR_H + 2} fill="transparent" pointerEvents="all" />
                  <text x={LAB_X} y={y + 11} className={s.ts}>
                    {`호출 ${k}`}
                  </text>
                  <TipMark x={LAB_X} y={y + 11} text={`호출 ${k}`} size={11.5} anchor="start" dy={2.5} />
                </g>
                {oldPx > 0 ? (
                  <g {...tipProps(`직전 호출의 입력 ${f(prev)} token입니다. 한 글자도 바뀌지 않았는데 이 호출에서 처음부터 다시 보냅니다.`)}>
                    <rect x={BAR_X} y={y} width={oldPx} height={BAR_H} fill={tint(OLD, 45)} stroke={OLD} strokeWidth={1} />
                  </g>
                ) : null}
                <g
                  {...tipProps(
                    k === 1
                      ? '시스템 prompt와 도구 정의 6,000 token입니다. 아직 보낸 적이 없으니 전부 새 글입니다.'
                      : `이번 단계에서 새로 붙은 ${f(added)} token입니다. 이 호출에서 처음 생긴 글은 이것뿐입니다.`
                  )}
                >
                  <rect x={BAR_X + oldPx} y={y} width={newPx} height={BAR_H} fill={tint(NEW, 55)} stroke={NEW} strokeWidth={1} />
                </g>
                <g {...tipProps(`호출 ${k}의 입력 전체 ${f(total)} token입니다.`)}>
                  <rect x={BAR_X + total * SC + 3} y={y - 1} width={44} height={BAR_H + 2} fill="transparent" pointerEvents="all" />
                  <text x={BAR_X + total * SC + 6} y={y + 11} className={s.ts} style={{fontVariantNumeric: 'tabular-nums'}}>
                    {f(total)}
                  </text>
                </g>
              </g>
            );
          })}

          <line x1={8} y1={Y0 + CALLS * ROW + 8} x2={W - 8} y2={Y0 + CALLS * ROW + 8} stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 4" />

          {/* 합계 막대 */}
          <text x={SUM_X} y={SUM_Y - 12} className={s.t} style={{fontWeight: 700}}>
            12번 호출의 입력을 모두 더하면
          </text>
          <text x={SUM_X + SUM_W} y={SUM_Y - 12} textAnchor="end" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
            {`${f(TOTAL)} token`}
          </text>
          <g {...tipProps(`호출 2부터 12까지 직전 호출의 입력(6,000, 9,500, …, 41,000)을 더한 ${f(OLDSUM)} token입니다. 같은 글을 다시 보낸 양입니다.`)}>
            <rect x={SUM_X} y={SUM_Y} width={oldW} height={SUM_H} fill={tint(OLD, 45)} stroke={OLD} strokeWidth={1} />
          </g>
          <g {...tipProps(`첫 호출의 6,000과 이후 11번의 3,500씩을 더한 ${f(NEWSUM)} token입니다. 12번 동안 실제로 새로 생긴 글은 이만큼입니다.`)}>
            <rect x={SUM_X + oldW} y={SUM_Y} width={newW} height={SUM_H} fill={tint(NEW, 55)} stroke={NEW} strokeWidth={1} />
          </g>
          <g {...tipProps(`이미 보낸 글의 합 ${f(OLDSUM)} token이 전체 ${f(TOTAL)} token의 ${pct(OLDSUM / TOTAL)}입니다.`)}>
            <text x={SUM_X + oldW / 2} y={SUM_Y + SUM_H + 18} textAnchor="middle" className={s.t} style={{fontWeight: 600}}>
              {`이미 보낸 글 ${f(OLDSUM)} (${pct(OLDSUM / TOTAL)})`}
            </text>
            <TipMark x={SUM_X + oldW / 2} y={SUM_Y + SUM_H + 18} text={`이미 보낸 글 ${f(OLDSUM)} (${pct(OLDSUM / TOTAL)})`} bold />
          </g>
          <g {...tipProps(`새로 생긴 글의 합 ${f(NEWSUM)} token이 전체의 ${pct(NEWSUM / TOTAL)}입니다.`)}>
            <text x={SUM_X + SUM_W} y={SUM_Y + SUM_H + 38} textAnchor="end" className={s.t} style={{fontWeight: 600, fill: 'var(--vb)'}}>
              {`새로 생긴 글 ${f(NEWSUM)} (${pct(NEWSUM / TOTAL)})`}
            </text>
            <TipMark x={SUM_X + SUM_W} y={SUM_Y + SUM_H + 38} text={`새로 생긴 글 ${f(NEWSUM)} (${pct(NEWSUM / TOTAL)})`} bold anchor="end" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
