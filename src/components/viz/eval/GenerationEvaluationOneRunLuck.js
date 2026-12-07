import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// temperature가 0보다 크면 같은 문제도 돌릴 때마다 답이 달라서, 한 번만 돌린 점수는 시도에 따라 100% 또는 0%가 되고 5번 평균(0.4)과 크게 다르다는 점을 보여 주는 정적 그림.
// 색: 맞음 초록(--vok), 틀림 빨강(--vbad), 합산 결과 주황(--vb).
// 좌표: viewBox 460 x 256. 시도 칸 y 28~68, 한 번만 돌린 점수 y 98~122, 5번 모두 돌린 결과 y 204~244.

const W = 460;
const H = 256;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const RESULT = [false, true, false, false, true]; // 시도 1~5의 결과(설명용 예, 5번 중 2번 맞음)
const N = RESULT.length;
const C = RESULT.filter(Boolean).length;

const CHIP_W = 68;
const CHIP_H = 40;
const CHIP_GAP = 10;
const X0 = (W - (N * CHIP_W + (N - 1) * CHIP_GAP)) / 2;
const chipX = (i) => X0 + i * (CHIP_W + CHIP_GAP);
const chipCx = (i) => chipX(i) + CHIP_W / 2;

const HEAD_Y = 16;
const CHIP_Y = 28;
const LAB_Y = 140;
const PILL_Y = 98;
const PILL_H = 24;
const NOTE_Y = 158;
const DIV_Y = 172;
const HEAD2_Y = 192;
const SUM_Y = 204;
const SUM_H = 40;

const TIP = {
  head: '같은 문제를 같은 모델로 5번 돌렸다는 상황입니다. temperature가 0보다 크면 decode가 token을 확률에 따라 고르기 때문에 돌릴 때마다 답이 달라집니다.',
  note: '모델은 같은데 한 번만 돌리면 100%도 0%도 나옵니다. 그 한 번은 운이 섞인 값입니다.',
  label: '시도 하나만 돌려서 점수를 냈다면 어떻게 되는지입니다. 한 번은 맞거나 틀리거나 둘 중 하나라서 점수가 100%나 0%뿐입니다.',
  head2: '5번을 모두 돌려 맞은 횟수를 센 비율입니다. 이 값이 pass@1이고 운이 평균으로 줄어듭니다.',
  sum: '5번 중 2번 맞았으므로 2 ÷ 5 = 0.4입니다. 이 모델이 한 번 돌렸을 때 맞을 확률로 읽습니다.',
};

export default function GenerationEvaluationOneRunLuck() {
  const {tipProps, tipLayer} = useSvgTip();
  const sumMid = SUM_Y + SUM_H / 2;

  return (
    <Viz
      title="한 번만 돌린 점수는 운이 섞입니다"
      caption="같은 모델이 같은 문제를 5번 푼 예입니다(temperature > 0). 어느 시도 하나만 골라 점수를 내면 100% 또는 0%가 되고, 5번 모두의 평균인 0.4와 크게 다릅니다. 시도 결과는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="같은 문제를 5번 풀었을 때 시도 1은 틀림, 시도 2는 맞음, 시도 3과 4는 틀림, 시도 5는 맞음이다. 시도 하나만 돌려 점수를 내면 시도 2나 5는 100퍼센트, 시도 1, 3, 4는 0퍼센트로 크게 갈린다. 5번을 모두 돌려 맞은 비율을 세면 5분의 2인 0.4이다."
        >
          <defs>
            <marker id="gorArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          <g {...tipProps(TIP.head)}>
            <rect x={14} y={HEAD_Y - 14} width={W - 28} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={HEAD_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              같은 문제를 같은 모델로 5번 풀기
            </text>
            <TipMark x={CX} y={HEAD_Y} text="같은 문제를 같은 모델로 5번 풀기" bold />
          </g>

          {RESULT.map((ok, i) => {
            const col = ok ? OK : BAD;
            return (
              <g key={`chip-${i}`} {...tipProps(`시도 ${i + 1}: ${ok ? '맞았습니다.' : '틀렸습니다.'} 같은 문제인데 돌릴 때마다 결과가 다릅니다.`)}>
                <rect x={chipX(i)} y={CHIP_Y} width={CHIP_W} height={CHIP_H} rx={8} fill={tint(col, 18)} stroke={col} strokeWidth={1.5} pointerEvents="all" />
                <text x={chipCx(i)} y={CHIP_Y + 16} textAnchor="middle" className={s.ts} style={{fill: BASE}}>
                  시도 {i + 1}
                </text>
                <text x={chipCx(i)} y={CHIP_Y + 33} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: col}}>
                  {ok ? '맞음' : '틀림'}
                </text>
              </g>
            );
          })}

          {RESULT.map((ok, i) => {
            const col = ok ? OK : BAD;
            return (
              <g key={`one-${i}`}>
                <line x1={chipCx(i)} y1={CHIP_Y + CHIP_H + 2} x2={chipCx(i)} y2={PILL_Y - 2} stroke={MUTED} strokeWidth={1.2} markerEnd="url(#gorArrow)" />
                <g {...tipProps(ok ? `시도 ${i + 1}만 돌렸다면 1번 중 1번 맞아 100%입니다. 이 모델은 푼다고 적게 됩니다.` : `시도 ${i + 1}만 돌렸다면 1번 중 0번 맞아 0%입니다. 이 모델은 못 푼다고 적게 됩니다.`)}>
                  <rect x={chipX(i) + 6} y={PILL_Y} width={CHIP_W - 12} height={PILL_H} rx={PILL_H / 2} fill={tint(col, 22)} stroke={col} strokeWidth={1.2} pointerEvents="all" />
                  <text x={chipCx(i)} y={PILL_Y + 16.5} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: col, fontVariantNumeric: 'tabular-nums'}}>
                    {ok ? '100%' : '0%'}
                  </text>
                </g>
              </g>
            );
          })}

          <g {...tipProps(TIP.label)}>
            <rect x={80} y={LAB_Y - 12} width={W - 160} height={16} fill="none" pointerEvents="all" />
            <text x={CX} y={LAB_Y} textAnchor="middle" className={s.ts}>
              위 시도 하나만 돌려 점수를 냈다면
            </text>
            <TipMark x={CX} y={LAB_Y} text="위 시도 하나만 돌려 점수를 냈다면" size={11.5} dy={2.5} />
          </g>
          <g {...tipProps(TIP.note)}>
            <rect x={40} y={NOTE_Y - 12} width={W - 80} height={16} fill="none" pointerEvents="all" />
            <text x={CX} y={NOTE_Y} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: BASE}}>
              같은 모델인데 100%도 0%도 나옵니다
            </text>
          </g>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <g {...tipProps(TIP.head2)}>
            <rect x={60} y={HEAD2_Y - 14} width={W - 120} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={HEAD2_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              5번을 모두 돌려 맞은 비율
            </text>
            <TipMark x={CX} y={HEAD2_Y} text="5번을 모두 돌려 맞은 비율" bold />
          </g>

          <g {...tipProps(TIP.sum)}>
            <rect x={60} y={SUM_Y} width={W - 120} height={SUM_H} rx={8} fill={tint(CB, 14)} stroke={CB} strokeWidth={1.5} pointerEvents="all" />
            {RESULT.map((ok, i) => (
              <circle key={`dot-${i}`} cx={84 + i * 22} cy={sumMid} r={8} fill={tint(ok ? OK : BAD, 35)} stroke={ok ? OK : BAD} strokeWidth={1.2} />
            ))}
            <text x={W - 76} y={sumMid + 4.5} textAnchor="end" className={s.t} style={{fontWeight: 700, fontVariantNumeric: 'tabular-nums'}}>
              맞은 {C} ÷ 전체 {N} = {(C / N).toFixed(1)}
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
