import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 용량과 token당 계산이 묶여 있는 dense(위 두 줄)와 둘을 떼어 놓은 MoE(맨 아래 줄)를 같은 칸으로 비교하는 정적 그림.
// 칸 하나 = FFN 한 벌의 파라미터 P. 파랑은 이 token이 계산하는 칸, 회색은 메모리에는 있지만 이 token은 쓰지 않는 칸, 점선은 만들지 않은 자리다.
// 좌표: viewBox 460 x 382. 줄 머리말 y = 28 + 108k, 칸 y = 머리말 + 10, 요약 글 y = 머리말 + 68과 + 86, 범례 y = 352.

const W = 460;
const H = 382;
const X0 = 22;
const UNIT = 52;
const CUBE_W = 46;
const CUBE_H = 40;
const N = 8;
const ROW_PITCH = 108;
const FIRST_Y = 28;

const SURF = 'var(--ifm-background-surface-color)';
const BLUE = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const LIT_FILL = tint(BLUE, 28);
const DIM_STROKE = 'var(--ifm-color-emphasis-500)';

const ROWS = [
  {
    id: 'd1',
    title: 'dense: FFN 한 벌',
    titleTip: 'FFN은 Transformer block에서 token마다 같은 가중치로 변환하는 층입니다. 이 한 벌의 파라미터 수를 P라고 하고, 모든 token이 이 P를 전부 씁니다.',
    kind: 'dense',
    count: 1,
    lit: [0],
    capText: 'FFN 파라미터 전체 P',
    capTip: '이 층이 가진 FFN 파라미터의 합입니다. 모델이 담을 수 있는 용량과, GPU 메모리에 올려야 하는 양이 이 값을 따릅니다. 여기서는 P입니다.',
    cmpText: '이 token이 계산하는 양 P',
    cmpTip: 'token 하나가 이 층에서 실제로 곱셈을 하는 파라미터입니다. 지연과 GPU 시간이 이 값을 따릅니다. dense는 가진 것을 전부 쓰므로 P입니다.',
  },
  {
    id: 'd8',
    title: 'dense: FFN을 8배로 키움',
    titleTip: '용량을 8배로 키우려고 FFN 자체를 8배 크게 만든 dense 모델입니다. 파라미터 8P가 모든 token에 전부 쓰이기 때문에, 용량이 8배가 되면 token당 계산도 8배가 됩니다.',
    kind: 'dense',
    count: 8,
    lit: [0, 1, 2, 3, 4, 5, 6, 7],
    capText: 'FFN 파라미터 전체 8P',
    capTip: '첫째 줄의 8배입니다. 용량이 커졌으니 GPU 메모리에 올릴 양도 8배입니다.',
    cmpText: '이 token이 계산하는 양 8P (8배)',
    cmpTip: 'dense는 용량과 계산이 묶여 있어서, 용량을 8배로 키우면 token당 계산도 P에서 8P로 8배가 됩니다. 서비스에서는 이 계산이 곧 지연과 GPU 시간입니다.',
  },
  {
    id: 'moe',
    title: 'MoE: expert 8벌 중 router가 token마다 2벌만 고름',
    titleTip: 'FFN을 expert 8벌로 나눠 두고, router가 token마다 점수가 높은 2벌(top-2)만 골라 계산합니다. 고르는 일은 token마다, 층마다 따로 일어납니다.',
    kind: 'moe',
    count: 8,
    lit: [1, 5],
    capText: 'FFN 파라미터 전체 8P',
    capTip: '둘째 줄과 같은 8P입니다. 쓰지 않는 expert도 언제 고를지 모르니 메모리에는 전부 올라가 있어야 합니다.',
    cmpText: '이 token이 계산하는 양 2P (8P의 25%)',
    cmpTip: '고른 expert 2벌만 계산하므로 2P입니다. 용량은 둘째 줄과 같은 8P인데 계산은 4분의 1입니다. 이것이 MoE가 용량과 계산을 떼어 놓는 방식입니다.',
  },
];

const LEGEND = [
  {key: 'lit', label: '이 token이 계산함', tip: '이 token이 이 층에서 실제로 곱셈을 하는 FFN 파라미터입니다.'},
  {key: 'dim', label: '메모리에는 있지만 안 씀', tip: 'GPU 메모리에 올라가 있지만 이 token의 계산에서는 빠지는 expert입니다. 다음 token이 고를 수 있어서 내릴 수 없습니다.'},
  {key: 'none', label: '만들지 않은 자리', tip: '첫째 줄에는 FFN이 한 벌뿐이라 이 자리에 파라미터가 없습니다. 아래 줄과 칸 수를 맞추려고 그린 빈자리입니다.'},
];

export default function MoeDenseVsMoe() {
  const {tipProps, tipLayer} = useSvgTip();

  const swatch = (key, x, y) => {
    if (key === 'lit') return <rect x={x} y={y} width={16} height={14} rx={3} fill={LIT_FILL} stroke={BLUE} strokeWidth={2} />;
    if (key === 'dim') return <rect x={x} y={y} width={16} height={14} rx={3} fill="none" stroke={DIM_STROKE} strokeWidth={1.5} strokeDasharray="4 3" />;
    return <rect x={x} y={y} width={16} height={14} rx={3} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeWidth={1} strokeDasharray="2 3" />;
  };
  const legX = [22, 150, 322];

  return (
    <Viz
      title="용량을 키울 때 token이 계산하는 양: dense와 MoE"
      caption="칸 하나가 FFN 한 벌의 파라미터 P입니다. 파랑 칸이 이 token이 계산하는 몫이고, 점선 칸은 메모리에는 있지만 이 token은 쓰지 않는 expert입니다. dense는 용량이 커지는 만큼 계산도 늘고, MoE는 용량 8P에 계산 2P입니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 520}} role="img" aria-label="dense는 FFN을 키우면 token당 계산이 같은 비율로 늘고, MoE는 expert 8벌 중 2벌만 계산해 용량과 계산을 떼어 놓는 것을 같은 칸으로 비교한 그림">
          {ROWS.map((row, k) => {
            const hy = FIRST_Y + k * ROW_PITCH;
            const cy = hy + 10;
            const sy = hy + 68;
            const dense = row.kind === 'dense';
            return (
              <g key={row.id}>
                <g {...tipProps(row.titleTip)}>
                  <text x={X0} y={hy} className={s.t} style={{fontWeight: 700}}>{row.title}</text>
                  <TipMark x={X0} y={hy} text={row.title} bold anchor="start" />
                </g>

                {/* 만들지 않은 자리(첫째 줄만) */}
                {Array.from({length: N - row.count}, (_, j) => {
                  const i = row.count + j;
                  return <rect key={`e${i}`} x={X0 + i * UNIT} y={cy} width={CUBE_W} height={CUBE_H} rx={7} fill="none" stroke="var(--ifm-color-emphasis-300)" strokeWidth={1} strokeDasharray="2 3" />;
                })}

                {dense ? (
                  <g {...tipProps(row.count === 1 ? 'FFN 한 벌입니다. 파라미터가 P이고 token이 이 전부를 계산합니다.' : 'FFN이 8P로 커진 한 덩어리입니다. 칸이 8개로 나뉘어 보여도 expert가 아니라 하나의 FFN이라서, token은 8칸을 모두 계산합니다.')}>
                    <rect x={X0} y={cy} width={row.count * UNIT - (UNIT - CUBE_W)} height={CUBE_H} rx={7} fill={LIT_FILL} stroke={BLUE} strokeWidth={2} />
                    {Array.from({length: row.count - 1}, (_, i) => (
                      <line key={`d${i}`} x1={X0 + (i + 1) * UNIT - (UNIT - CUBE_W) / 2} y1={cy + 4} x2={X0 + (i + 1) * UNIT - (UNIT - CUBE_W) / 2} y2={cy + CUBE_H - 4} stroke={BLUE} strokeWidth={1} opacity={0.5} />
                    ))}
                    {Array.from({length: row.count}, (_, i) => (
                      <text key={`p${i}`} x={X0 + i * UNIT + CUBE_W / 2} y={cy + 25} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>P</text>
                    ))}
                  </g>
                ) : (
                  Array.from({length: N}, (_, i) => {
                    const on = row.lit.includes(i);
                    const x = X0 + i * UNIT;
                    const tip = on
                      ? `expert ${i + 1}: router가 이 token에 고른 expert입니다. FFN 한 벌(P)을 이 token이 계산합니다.`
                      : `expert ${i + 1}: 이 token에서는 고르지 않아 계산하지 않습니다. 메모리에는 올라가 있고, 다음 token이 고를 수 있습니다.`;
                    return (
                      <g key={`x${i}`} {...tipProps(tip)}>
                        <rect x={x} y={cy} width={CUBE_W} height={CUBE_H} rx={7} fill={on ? LIT_FILL : 'none'} stroke={on ? BLUE : DIM_STROKE} strokeWidth={on ? 2 : 1.5} strokeDasharray={on ? undefined : '4 3'} pointerEvents="all" />
                        <text x={x + CUBE_W / 2} y={cy + 17} textAnchor="middle" className={s.ts} style={{fill: on ? 'var(--ifm-font-color-base)' : 'var(--ifm-color-emphasis-600)'}}>e{i + 1}</text>
                        <text x={x + CUBE_W / 2} y={cy + 32} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: on ? 'var(--ifm-font-color-base)' : 'var(--ifm-color-emphasis-600)'}}>P</text>
                      </g>
                    );
                  })
                )}

                <g {...tipProps(row.capTip)}>
                  <text x={X0} y={sy} className={s.t}>{row.capText}</text>
                  <TipMark x={X0} y={sy} text={row.capText} anchor="start" />
                </g>
                <g {...tipProps(row.cmpTip)}>
                  <text x={X0} y={sy + 18} className={s.t} style={{fill: BLUE, fontWeight: 700}}>{row.cmpText}</text>
                  <TipMark x={X0} y={sy + 18} text={row.cmpText} bold anchor="start" />
                </g>
              </g>
            );
          })}

          {/* 범례 */}
          {LEGEND.map((lg, i) => (
            <g key={lg.key} {...tipProps(lg.tip)}>
              {swatch(lg.key, legX[i], 352)}
              <text x={legX[i] + 22} y={364} className={s.ts}>{lg.label}</text>
              <TipMark x={legX[i] + 22} y={364} text={lg.label} size={11.5} anchor="start" />
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
