import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 층을 그냥 쌓아 층마다 학습 신호가 0.8배로 줄면, 출력 쪽을 1로 둔 신호가 앞쪽 층으로 갈수록 얼마나 남는지 막대로 보여 주는 정적 그림.
// 막대 높이는 남은 비율에 정비례(선형)이고, 값은 막대 위에 숫자로 적는다. 32층 앞은 막대가 거의 보이지 않는다.
// 색: 파랑(--va) 막대, 가장 앞쪽 막대는 빨강(--vbad).
// 좌표: viewBox 460 x 268. 제목 y16, 막대 영역 y 36~196(최대 높이 130, 바닥 y196), 눈금 y214, 축 이름 y232, 식 y258.

const W = 460;
const H = 268;
const BASE_Y = 196;
const MAX_H = 130;
const BAR_W = 36;
const PITCH = 62;
const X0 = 40;
const LAYERS = [0, 1, 2, 4, 8, 16, 32];

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const BASE = 'var(--ifm-font-color-base)';
const CA = 'var(--va)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const RATE = 0.8;
const valText = (k) => {
  const v = RATE ** k;
  if (k === 0) return '1';
  if (v >= 0.1) return String(+v.toFixed(2));
  if (v >= 0.01) return String(+v.toFixed(3));
  return String(+v.toFixed(4));
};

const barTip = (k) => {
  if (k === 0) return '출력 쪽에서 막 시작한 학습 신호입니다. 세기를 1로 두고 비교합니다.';
  if (k === 32) return `32층을 거슬러 오면 0.8을 32번 곱해 ${valText(k)}만 남습니다. 맨 앞쪽 층은 거의 배우지 못합니다.`;
  return `${k}층을 거슬러 오면 0.8을 ${k}번 곱해 ${valText(k)}만 남습니다.`;
};

export default function SignalDecayBars() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="층을 그냥 쌓았을 때 학습 신호가 남는 정도"
      caption="학습 신호는 출력에서 앞쪽 층으로 거슬러 가며 층마다 변화율이 곱해집니다. 층마다 0.8배로 줄어든다고 하고 출력 쪽 신호를 1로 두었을 때, 거슬러 온 층 수에 따라 남는 양을 막대 높이로 그렸습니다. 0.8은 설명을 위해 정한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="학습 신호의 세기를 출력 쪽 1로 두고 층마다 0.8배로 줄 때 남는 양. 거슬러 온 층 수가 0, 1, 2, 4, 8, 16, 32일 때 각각 1, 0.8, 0.64, 0.41, 0.17, 0.028, 0.0008이다. 32층 앞에서는 거의 0이 되어 앞쪽 층은 거의 배우지 못한다."
        >
          <g {...tipProps('학습 신호는 출력에서 계산한 오차가 층을 거슬러 앞쪽 층까지 전해지는 값입니다. 이 신호가 있어야 앞쪽 층의 가중치를 고칠 수 있습니다.')}>
            <rect x={60} y={2} width={340} height={20} fill="transparent" pointerEvents="all" />
            <text x={W / 2} y={16} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>학습 신호의 세기 (출력 쪽 = 1)</text>
            <TipMark x={W / 2} y={16} text="학습 신호의 세기 (출력 쪽 = 1)" bold />
          </g>

          <line x1={X0 - 24} y1={BASE_Y} x2={W - 4} y2={BASE_Y} stroke={MUTED} />

          {LAYERS.map((k, i) => {
            const v = RATE ** k;
            const h = Math.max(1.5, v * MAX_H);
            const cx = X0 + i * PITCH;
            const last = k === 32;
            return (
              <g key={k} {...tipProps(barTip(k))}>
                <rect x={cx - PITCH / 2 + 2} y={BASE_Y - MAX_H - 20} width={PITCH - 4} height={MAX_H + 20 + 36} fill="transparent" pointerEvents="all" />
                <rect x={cx - BAR_W / 2} y={BASE_Y - h} width={BAR_W} height={h} rx={3} fill={last ? tint(CBAD, 70) : tint(CA, 60)} stroke={last ? CBAD : CA} strokeWidth={1.5} />
                <text x={cx} y={BASE_Y - h - 9} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: last ? CBAD : BASE}}>{valText(k)}</text>
                <TipMark x={cx} y={BASE_Y - h - 9} text={valText(k)} bold />
                <text x={cx} y={BASE_Y + 18} textAnchor="middle" className={s.t}>{k}</text>
                <TipMark x={cx} y={BASE_Y + 18} text={String(k)} />
              </g>
            );
          })}

          <g {...tipProps('출력 쪽에서 앞쪽으로 거슬러 가며 지난 층의 수입니다. 0은 출력 쪽 그대로, 32는 32층 앞입니다. 눈금 간격은 일정하지 않습니다.')}>
            <rect x={90} y={BASE_Y + 24} width={280} height={18} fill="transparent" pointerEvents="all" />
            <text x={W / 2} y={BASE_Y + 36} textAnchor="middle" className={s.ts}>거슬러 온 층 수</text>
            <TipMark x={W / 2} y={BASE_Y + 36} text="거슬러 온 층 수" size={11.5} />
          </g>

          <g {...tipProps('층마다 0.8배가 되는 것을 32번 이어서 곱한 값입니다. 0.8의 32제곱은 약 0.0008입니다.')}>
            <rect x={90} y={BASE_Y + 50} width={280} height={18} fill="transparent" pointerEvents="all" />
            <text x={W / 2} y={BASE_Y + 62} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>0.8 × 0.8 × … × 0.8 (32번) ≈ 0.0008</text>
            <TipMark x={W / 2} y={BASE_Y + 62} text="0.8 × 0.8 × … × 0.8 (32번) ≈ 0.0008" bold />
          </g>

          <g {...tipProps('이 정도로 줄면 앞쪽 층의 가중치는 거의 고쳐지지 않습니다.')}>
            <text x={W - 6} y={BASE_Y - 64} textAnchor="end" className={s.ts} style={{fill: CBAD, fontWeight: 700}}>앞쪽 층은 거의 배우지 못함</text>
            <TipMark x={W - 6} y={BASE_Y - 64} text="앞쪽 층은 거의 배우지 못함" size={11.5} bold anchor="end" dy={2.5} />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
