import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 요청을 묶어 모두 끝날 때까지 같이 돌리는 방식(static batching)에서 자리가 비는 모습을 보이는 정적 그림.
// 숫자는 본문과 같다. 출력 길이 10, 10, 10, 100 token의 요청 넷을 자리 4개에 묶으면 사용률 130/400 = 0.325.
// 좌표: viewBox 460 x 310. 축 y 16, 자리 막대 y 44부터 34씩 4줄(막대 높이 26), 대기 요청 y 196, 사용률 막대 y 262.

const W = 460;
const H = 310;
const TURNS = 100;
const SHORT = 10;
const OUT = [10, 10, 10, 100];

const BAR_X = 54;
const BAR_W = 340;
const SC = BAR_W / TURNS;
const Y0 = 44;
const ROW = 34;
const BAR_H = 26;

const COLORS = ['var(--va)', 'var(--vb)', 'var(--vc)', 'var(--vok)'];
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const WORK = OUT.reduce((a, b) => a + b, 0); // 130
const ALL = OUT.length * TURNS; // 400

const U_X = BAR_X;
const U_Y = 262;
const U_H = 18;

export default function ServingStaticBatchIdle() {
  const {tipProps, tipLayer} = useSvgTip();
  const gridBottom = Y0 + OUT.length * ROW;
  const useW = (WORK / ALL) * BAR_W;
  const xShort = BAR_X + SHORT * SC;

  return (
    <Viz
      title="요청 넷을 묶어 모두 끝날 때까지 돌리면 자리가 비는 모습"
      caption="자리 4개에 출력이 10, 10, 10, 100 token인 요청 넷을 한 묶음으로 올린 경우입니다. 가로는 회전이고 색 막대는 요청이 자리를 쓰는 회전, 회색 줄무늬는 비어 있는 칸입니다. 한 회전에 요청마다 token이 하나씩 나온다고 보았습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="자리 4개에 출력이 10, 10, 10, 100 token인 요청 넷을 한 묶음으로 올린 그림이다. 요청 1부터 3까지는 10회전 만에 끝나고 자리 1부터 3까지는 나머지 90회전 동안 비어 있다. 요청 4가 100회전까지 달린다. 일한 칸은 130칸이고 전체는 400칸이라 자리 사용률은 0.325이다. 대기 중인 요청 5부터 7은 100회전이 끝나야 자리에 들어간다."
        >
          <defs>
            <pattern id="ssbIdle" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={tint('var(--ifm-color-emphasis-400)', 18)} />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--ifm-color-emphasis-400)" strokeWidth="1.5" />
            </pattern>
          </defs>

          {/* 가로 축 */}
          <g {...tipProps('회전은 모델을 한 번 통과하는 계산 한 번입니다. 한 회전마다 자리에 있는 요청이 token을 하나씩 만듭니다.')}>
            <rect x={4} y={4} width={34} height={16} fill="transparent" pointerEvents="all" />
            <text x={6} y={16} className={s.ts}>
              회전
            </text>
            <TipMark x={6} y={16} text="회전" size={11.5} anchor="start" dy={2.5} />
          </g>
          <text x={BAR_X} y={16} textAnchor="middle" className={s.ts}>
            0
          </text>
          <text x={xShort} y={16} textAnchor="middle" className={s.ts}>
            10
          </text>
          <text x={BAR_X + BAR_W} y={16} textAnchor="middle" className={s.ts}>
            100
          </text>
          <line x1={xShort} y1={22} x2={xShort} y2={gridBottom + 4} stroke={MUTED} strokeDasharray="3 3" />

          {/* 자리 4줄 */}
          {OUT.map((len, i) => {
            const y = Y0 + i * ROW;
            const w = len * SC;
            const idle = (TURNS - len) * SC;
            return (
              <g key={i}>
                <g {...tipProps(`자리 ${i + 1}: GPU가 한 회전에 같이 돌리는 칸 하나입니다. 요청 하나가 자리 하나를 씁니다.`)}>
                  <rect x={4} y={y} width={BAR_X - 6} height={BAR_H} fill="transparent" pointerEvents="all" />
                  <text x={6} y={y + 17} className={s.ts}>
                    {`자리 ${i + 1}`}
                  </text>
                  <TipMark x={6} y={y + 17} text={`자리 ${i + 1}`} size={11.5} anchor="start" dy={2.5} />
                </g>
                <g {...tipProps(`요청 ${i + 1}: 출력이 ${len} token이라 ${len}회전 동안 자리 ${i + 1}을 씁니다.`)}>
                  <rect x={BAR_X} y={y} width={w - 1} height={BAR_H} rx={3} fill={tint(COLORS[i], 40)} stroke={COLORS[i]} strokeWidth={1.2} />
                  <text x={BAR_X + (w - 1) / 2} y={y + 17} textAnchor="middle" className={s.ts} style={{fontSize: len < 20 ? 10 : 11.5, fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                    {len < 20 ? `요청 ${i + 1}` : `요청 ${i + 1} (출력 ${len} token, ${len}회전)`}
                  </text>
                </g>
                {idle > 0 ? (
                  <g {...tipProps(`자리 ${i + 1}는 ${len}회전 뒤 ${TURNS - len}회전 동안 비어 있습니다. 같은 묶음의 요청 4가 끝날 때까지 새 요청이 들어오지 못합니다.`)}>
                    <rect x={BAR_X + w} y={y} width={idle} height={BAR_H} rx={3} fill="url(#ssbIdle)" stroke="var(--ifm-color-emphasis-400)" strokeWidth={1} />
                    <rect x={BAR_X + w + idle / 2 - 52} y={y + 5} width={104} height={16} rx={4} fill={SURF} opacity={0.9} />
                    <text x={BAR_X + w + idle / 2} y={y + 17} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                      {`비어 있음 ${TURNS - len}회전`}
                    </text>
                  </g>
                ) : null}
              </g>
            );
          })}

          {/* 기다리는 새 요청 */}
          <text x={6} y={gridBottom + 22} className={s.t} style={{fontWeight: 700}}>
            기다리는 새 요청
          </text>
          {[5, 6, 7].map((n, j) => (
            <g key={n} {...tipProps(`요청 ${n}: 이미 도착해서 기다립니다. 자리가 비어 있어도 앞 묶음이 모두 끝나는 100회전까지 시작하지 못합니다.`)}>
              <rect x={BAR_X + j * 46} y={gridBottom + 30} width={40} height={22} rx={5} fill="none" stroke={MUTED} strokeDasharray="4 3" pointerEvents="all" />
              <text x={BAR_X + j * 46 + 20} y={gridBottom + 45} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {`요청 ${n}`}
              </text>
            </g>
          ))}
          <text x={BAR_X + 3 * 46 + 6} y={gridBottom + 42} className={s.ts}>
            자리가 비어도 100회전이
          </text>
          <text x={BAR_X + 3 * 46 + 6} y={gridBottom + 56} className={s.ts}>
            끝날 때까지 못 들어옵니다
          </text>

          {/* 자리 사용률 */}
          <g {...tipProps(`일한 칸은 10 + 10 + 10 + 100 = ${WORK}칸이고 전체 칸은 100회전 × 4자리 = ${ALL}칸입니다. ${WORK} / ${ALL} = 0.325입니다.`)}>
            <text x={6} y={U_Y - 8} className={s.t} style={{fontWeight: 700}}>
              자리 사용률
            </text>
            <TipMark x={6} y={U_Y - 8} text="자리 사용률" bold anchor="start" />
            <rect x={U_X} y={U_Y} width={BAR_W} height={U_H} rx={3} fill="url(#ssbIdle)" stroke="var(--ifm-color-emphasis-400)" />
            <rect x={U_X} y={U_Y} width={useW} height={U_H} rx={3} fill={tint('var(--vok)', 45)} stroke="var(--vok)" strokeWidth={1.2} />
            <text x={U_X + BAR_W + 6} y={U_Y + 13} className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
              0.325
            </text>
            <text x={U_X} y={U_Y + U_H + 16} className={s.ts}>
              {`일한 칸 ${WORK} / 전체 칸 ${ALL}`}
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
