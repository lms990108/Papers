import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// token 6개의 sliding_causal(WINDOW = 2) 가림을 2칸씩 묶은 3 x 3 block으로 보여 준다.
// 계산할 칸은 15 / 36, 칸이 하나라도 True인 block 5개만 계산하고 나머지 4개는 통째로 건너뛴다.
// 좌표: viewBox 460 x 296. 격자 x 44~224, y 70~250. 한 칸 30, block 60.

const W = 460;
const H = 296;
const N = 6;
const BS = 2; // block 한 변(칸)
const WINDOW = 2;
const C = 30;
const GX = 44;
const GY = 70;
const SURF = 'var(--ifm-background-surface-color)';
const BLUE = 'var(--va)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const keep = (q, k) => q >= k && q - k <= WINDOW; // mask_mod가 True를 돌려주는 칸
const NB = N / BS;
const blockHas = (r, c) => {
  for (let q = r * BS; q < (r + 1) * BS; q += 1) for (let k = c * BS; k < (c + 1) * BS; k += 1) if (keep(q, k)) return true;
  return false;
};
const TOTAL = Array.from({length: N}, (_, q) => Array.from({length: N}, (_, k) => keep(q, k))).flat().filter(Boolean).length; // 15
const BLOCKS = Array.from({length: NB}, (_, r) => Array.from({length: NB}, (_, c) => blockHas(r, c)));
const USED = BLOCKS.flat().filter(Boolean).length; // 5

export default function PytorchBlockSkip() {
  const {tipProps, tipLayer} = useSvgTip();
  const gr = GX + N * C;

  const cellTip = (q, k) => {
    const d = q - k;
    const a = q >= k;
    const b = d <= WINDOW;
    return `q${q}, kv${k}: q_idx >= kv_idx는 ${a ? '참' : '거짓'}, q_idx - kv_idx = ${d}이므로 <= ${WINDOW}는 ${b ? '참' : '거짓'}입니다. 둘 다 참이어야 계산하므로 ${a && b ? '계산하는 칸(True)' : '계산하지 않는 칸(False)'}입니다.`;
  };

  return (
    <Viz
      title="mask_mod가 가림을 정하고 BlockMask가 통째로 빈 block을 건너뜀"
      caption="token 6개, 2칸씩 묶은 3 x 3 block의 예입니다. 파랑 칸이 sliding_causal이 True라고 답한 칸(15칸)이고, 회색 block은 칸이 모두 False라서 통째로 건너뜁니다. 실제 기본 block은 128 x 128이라 건너뛰는 몫이 훨씬 큽니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 520}} role="img" aria-label="token 6개의 sliding window 가림에서 계산할 15칸과, 칸이 모두 비어 통째로 건너뛰는 block 4개를 보여 주는 그림">
          <g {...tipProps('행 q는 지금 token의 위치, 열 kv는 읽을 후보 token의 위치입니다. 칸 하나가 (q, kv) 쌍의 점수 하나입니다.')}>
            <text x={GX} y={16} className={s.ts}>행 q = 지금 token, 열 kv = 읽을 후보</text>
            <TipMark x={GX} y={16} text="행 q = 지금 token, 열 kv = 읽을 후보" size={11.5} anchor="start" />
          </g>

          {/* block 열 번호와 kv 번호 */}
          {Array.from({length: NB}, (_, c) => (
            <g key={`bc${c}`} {...tipProps(`block 열 ${c}입니다. kv${c * BS}와 kv${c * BS + 1} 두 열을 묶었습니다.`)}>
              <text x={GX + c * BS * C + (BS * C) / 2} y={GY - 22} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>열 {c}</text>
              <TipMark x={GX + c * BS * C + (BS * C) / 2} y={GY - 22} text={`열 ${c}`} size={11.5} bold />
            </g>
          ))}
          {Array.from({length: N}, (_, k) => (
            <text key={`kv${k}`} x={GX + k * C + C / 2} y={GY - 6} textAnchor="middle" className={s.ts}>kv{k}</text>
          ))}
          {Array.from({length: N}, (_, q) => (
            <text key={`q${q}`} x={GX - 6} y={GY + q * C + C / 2 + 4} textAnchor="end" className={s.ts}>q{q}</text>
          ))}
          {Array.from({length: NB}, (_, r) => (
            <g key={`br${r}`} {...tipProps(`block 행 ${r}입니다. q${r * BS}와 q${r * BS + 1} 두 행을 묶었습니다.`)}>
              <text x={gr + 8} y={GY + r * BS * C + (BS * C) / 2 + 4} className={s.ts} style={{fontWeight: 700}}>행 {r}</text>
              <TipMark x={gr + 8} y={GY + r * BS * C + (BS * C) / 2 + 4} text={`행 ${r}`} size={11.5} bold anchor="start" />
            </g>
          ))}

          {/* block */}
          {BLOCKS.map((row, r) =>
            row.map((used, c) => {
              const x = GX + c * BS * C;
              const y = GY + r * BS * C;
              const tip = used
                ? `block (${r},${c}): q${r * BS}~q${r * BS + 1}와 kv${c * BS}~kv${c * BS + 1}를 묶은 조각입니다. True인 칸이 있어서 계산합니다.`
                : `block (${r},${c}): q${r * BS}~q${r * BS + 1}와 kv${c * BS}~kv${c * BS + 1}를 묶은 조각입니다. 네 칸이 모두 False라서 통째로 건너뜁니다. create_block_mask가 미리 적어 둔 BlockMask를 보고 압니다.`;
              return (
                <g key={`b${r}${c}`} {...tipProps(tip)}>
                  <rect x={x + 1} y={y + 1} width={BS * C - 2} height={BS * C - 2} rx={6} fill={used ? tint(BLUE, 8) : tint('var(--ifm-color-emphasis-400)', 30)} stroke={used ? BLUE : 'var(--ifm-color-emphasis-400)'} strokeWidth={used ? 2 : 1.2} strokeDasharray={used ? undefined : '4 3'} pointerEvents="all" />
                  {used ? null : <text x={x + (BS * C) / 2} y={y + (BS * C) / 2 + 4} textAnchor="middle" className={s.ts}>건너뜀</text>}
                </g>
              );
            }),
          )}

          {/* 칸 */}
          {Array.from({length: N}, (_, q) =>
            Array.from({length: N}, (_, k) => {
              if (!BLOCKS[Math.floor(q / BS)][Math.floor(k / BS)]) return null;
              const on = keep(q, k);
              const x = GX + k * C;
              const y = GY + q * C;
              return (
                <g key={`c${q}-${k}`} {...tipProps(cellTip(q, k))}>
                  <rect x={x + 4} y={y + 4} width={C - 8} height={C - 8} rx={4} fill={on ? tint(BLUE, 75) : 'none'} stroke={on ? 'none' : 'var(--ifm-color-emphasis-300)'} strokeWidth={1} pointerEvents="all" />
                </g>
              );
            }),
          )}

          {/* 요약 */}
          <g {...tipProps('mask_mod가 True라고 답한 칸의 수입니다. 36칸 중 15칸만 실제로 계산합니다.')}>
            <text x={264} y={GY + 12} className={s.t} style={{fontWeight: 700}}>계산할 칸 {TOTAL} / {N * N}</text>
            <TipMark x={264} y={GY + 12} text={`계산할 칸 ${TOTAL} / ${N * N}`} bold anchor="start" />
          </g>
          <g {...tipProps(`block 9개 중 칸이 하나라도 True인 ${USED}개만 계산합니다. 나머지 ${NB * NB - USED}개는 칸을 하나씩 확인하지 않고 통째로 건너뜁니다.`)}>
            <text x={264} y={GY + 34} className={s.t}>block {NB * NB}개 중 {USED}개 계산</text>
            <TipMark x={264} y={GY + 34} text={`block ${NB * NB}개 중 ${USED}개 계산`} anchor="start" />
          </g>
          <g {...tipProps('건너뛴 block은 점수도 value 곱도 계산하지 않습니다. block이 클수록 건너뛰는 몫이 커집니다.')}>
            <text x={264} y={GY + 54} className={s.t}>{NB * NB - USED}개는 통째로 건너뜀</text>
            <TipMark x={264} y={GY + 54} text={`${NB * NB - USED}개는 통째로 건너뜀`} anchor="start" />
          </g>
          <g {...tipProps('mask_mod 함수 sliding_causal이 칸마다 하는 판정입니다. 앞 조건은 뒤 token을 가리고, 뒤 조건은 가까운 2칸 밖을 가립니다.')}>
            <text x={264} y={GY + 92} className={s.ts}>sliding_causal 판정</text>
            <TipMark x={264} y={GY + 92} text="sliding_causal 판정" size={11.5} anchor="start" />
            <text x={264} y={GY + 110} className={s.ts}>q_idx &gt;= kv_idx</text>
            <text x={264} y={GY + 126} className={s.ts}>q_idx - kv_idx &lt;= {WINDOW}</text>
            <text x={264} y={GY + 142} className={s.ts}>둘 다 참이면 계산</text>
          </g>

          {/* 범례 */}
          <g {...tipProps('mask_mod가 True라고 답한 칸으로, 점수를 계산합니다.')}>
            <rect x={24} y={H - 24} width={14} height={14} rx={3} fill={tint(BLUE, 75)} />
            <text x={44} y={H - 13} className={s.ts}>계산하는 칸</text>
            <TipMark x={44} y={H - 13} text="계산하는 칸" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('계산하는 block 안에 있지만 False라서 계산하지 않는 칸입니다. 이 칸들은 block 안에서 가려집니다.')}>
            <rect x={140} y={H - 24} width={14} height={14} rx={3} fill="none" stroke="var(--ifm-color-emphasis-400)" />
            <text x={160} y={H - 13} className={s.ts}>가려진 칸</text>
            <TipMark x={160} y={H - 13} text="가려진 칸" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('칸이 모두 False라서 block 전체를 건너뛰는 조각입니다.')}>
            <rect x={240} y={H - 24} width={14} height={14} rx={3} fill={tint('var(--ifm-color-emphasis-400)', 30)} stroke="var(--ifm-color-emphasis-400)" strokeDasharray="3 2" />
            <text x={260} y={H - 13} className={s.ts}>통째로 건너뛰는 block</text>
            <TipMark x={260} y={H - 13} text="통째로 건너뛰는 block" size={11.5} anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
