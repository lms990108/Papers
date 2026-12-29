import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, textWidth} from '../../SvgTip';
import {BASE, MUTED, C, tint, Txt} from './inferenceCommon';

// decode 한 step에 메모리에서 읽는 양을 시간으로 바꿔 쌓은 정적 그림. 가중치는 batch가 한 번만 읽고, KV cache는 요청마다 읽는다.
// 값(본문과 같다): 메모리 대역폭 초당 2TB, 가중치 16GB -> 8ms, 8,000 token 요청의 KV cache 약 1.05GB -> 요청당 약 0.52ms
//   요청 1개: 8 + 0.52 = 8.5ms, token 1개
//   요청 32개(각 8,000 token): 8 + 32 x 0.52 = 24.8ms, token 32개
//   요청 8개(각 32,000 token): 요청당 약 2.1ms -> 8 + 8 x 2.1 = 24.8ms, token 8개 (읽는 캐시 총량이 같아서 시간도 같다)
//
// 좌표 (viewBox 460 x 276): 눈금 16.13px/ms (24.8ms -> 400px), 막대 시작 x=12
//   줄 y0 = 14 + 76 r (r=0..2): 이름 줄 baseline y0+14, 막대 y0+22..y0+48, 막대 아래 설명 y0+64
//   범례 y=250

const W = 460;
const H = 276;
const X0 = 12;
const PX = 400 / 24.8; // 1ms당 px
const W_MS = 8;
const BAR_H = 26;

const ROWS = [
  {name: '요청 1개', ctx: '8,000 token', n: 1, perMs: 1.0486 / 2, total: 8.5, tokens: 1},
  {name: '요청 32개', ctx: '각 8,000 token', n: 32, perMs: 1.0486 / 2, total: 24.8, tokens: 32},
  {name: '요청 8개', ctx: '각 32,000 token', n: 8, perMs: 4.1943 / 2, total: 24.8, tokens: 8},
];

export default function KvCacheDecodeRead() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="decode 한 step에 읽는 것: 가중치 한 번, 캐시는 요청마다"
      caption="decode는 메모리에서 읽는 양이 시간을 정하므로, 읽는 양을 대역폭(초당 2TB)으로 나눠 시간으로 그렸습니다. 회색은 가중치 16GB를 읽는 8ms로 요청이 몇 개든 한 번입니다. 보라 칸 하나는 요청 하나의 캐시를 읽는 시간입니다. 아래 두 줄은 요청 수와 길이가 달라도 읽는 캐시의 총량이 같으면 한 step 시간도 같다는 점을 보여 줍니다. 대역폭만으로 잰 하한이고 실제 엔진은 더 걸립니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="decode 한 step의 시간을 가중치 읽기와 캐시 읽기로 쌓아 그린 막대 세 줄이다. 요청 1개는 가중치 8ms에 캐시 0.52ms를 더해 8.5ms에 token 1개, 8,000 token 요청 32개는 가중치 8ms에 캐시 16.8ms를 더해 24.8ms에 token 32개, 32,000 token 요청 8개는 가중치 8ms에 캐시 16.8ms를 더해 24.8ms에 token 8개를 얻는다."
        >
          {ROWS.map((r, i) => {
            const y0 = 14 + 76 * i;
            const by = y0 + 22;
            const ww = W_MS * PX;
            const bw = r.perMs * PX;
            const cacheTotal = r.n * r.perMs;
            const endX = X0 + ww + r.n * bw;
            return (
              <g key={r.name}>
                <g {...tipProps(`${r.name}(${r.ctx})일 때 한 step은 약 ${r.total}ms이고 이 한 step에 token ${r.tokens}개를 얻습니다.`)}>
                  <rect x={X0 - 2} y={y0 + 1} width={W - 2 * (X0 - 2)} height={18} fill="transparent" pointerEvents="all" />
                  <Txt x={X0} y={y0 + 14} anchor="start" bold t={r.name} />
                  <text x={X0 + textWidth(r.name, 13, true) + 8} y={y0 + 14} className={s.ts}>{`(${r.ctx})`}</text>
                  <text x={W - X0} y={y0 + 14} textAnchor="end" className={s.ts}>{`한 step ${r.total}ms · token ${r.tokens}개`}</text>
                </g>

                <g {...tipProps('가중치 16GB를 메모리에서 한 번 읽는 시간입니다(16 ÷ 2000 = 8ms). batch로 묶인 요청이 한 번 읽어 함께 쓰므로 요청이 몇 개든 같습니다.')}>
                  <rect x={X0} y={by} width={ww} height={BAR_H} fill={tint(BASE, 20)} stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
                </g>
                <text x={X0 + ww / 2} y={by + 17} textAnchor="middle" className={s.ts} style={{fill: BASE, fontWeight: 600, pointerEvents: 'none'}}>
                  가중치 8ms
                </text>

                <g {...tipProps(`요청 하나의 KV cache를 읽는 시간입니다. ${r.ctx.replace('각 ', '')} 요청의 캐시 약 ${r.ctx.includes('32,000') ? '4.19' : '1.05'}GB를 읽으니 약 ${r.perMs.toFixed(2)}ms이고 요청마다 따로 읽습니다. 칸 ${r.n}개가 요청 ${r.n}개입니다.`)}>
                  {Array.from({length: r.n}).map((_, k) => (
                    <rect
                      key={k}
                      x={X0 + ww + k * bw}
                      y={by}
                      width={bw}
                      height={BAR_H}
                      fill={tint(C.kv, k % 2 === 0 ? 26 : 46)}
                      stroke={bw > 12 ? C.kv : 'none'}
                      strokeWidth={1}
                      pointerEvents="all"
                    />
                  ))}
                  <rect x={X0 + ww} y={by} width={r.n * bw} height={BAR_H} fill="none" stroke={C.kv} strokeWidth={1.5} />
                </g>

                {r.n === 1 ? (
                  <Txt x={endX} y={by + BAR_H + 16} anchor="end" small t={`캐시 ${r.perMs.toFixed(2)}ms`} tip={tipProps('요청 하나의 캐시를 읽는 시간입니다. 가중치에 비하면 작습니다.')} />
                ) : (
                  <Txt
                    x={X0 + ww + (r.n * bw) / 2}
                    y={by + BAR_H + 16}
                    small
                    t={`캐시 ${r.n} × ${r.perMs.toFixed(2)} = ${cacheTotal.toFixed(1)}ms`}
                    tip={tipProps(`요청 ${r.n}개가 각자 캐시를 읽는 시간의 합입니다. 읽는 캐시 총량은 ${r.n === 32 ? '32 × 8,000' : '8 × 32,000'} = 256,000 token 몫으로 두 줄이 같습니다.`)}
                  />
                )}
              </g>
            );
          })}

          <rect x={X0} y={250} width={12} height={12} rx={3} fill={tint(BASE, 20)} stroke={MUTED} strokeWidth={1.5} />
          <Txt x={X0 + 18} y={260} anchor="start" small t="가중치 읽기 (한 번)" tip={tipProps('모델 하나의 가중치를 한 step에 한 번 읽습니다.')} />
          <rect x={X0 + 150} y={250} width={12} height={12} rx={3} fill={tint(C.kv, 26)} stroke={C.kv} strokeWidth={1.5} />
          <Txt x={X0 + 168} y={260} anchor="start" small t="캐시 읽기 (요청마다)" tip={tipProps('요청마다 자기 KV cache를 읽습니다. 요청이 늘거나 context가 길어지면 늘어납니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
