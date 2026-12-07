import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 학습 step 하나의 logits 표(token 8,192개 x vocabulary 128,000개)를 한 번에 만들 때와 vocabulary 축을 8조각으로 나눠 처리할 때를 비교한다.
// 표는 약 10억 개(bf16 2.1GB), 조각 하나는 16,000열로 약 0.26GB. 숫자는 본문 계산을 따라가려고 고른 값이다.
// 좌표: viewBox 460 x 330. 위 표 y 56~146, 아래 조각 y 228~318.

const W = 460;
const H = 330;
const SURF = 'var(--ifm-background-surface-color)';
const BLUE = 'var(--va)';
const ORANGE = 'var(--vb)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const TX = 66;
const TW = 280;
const TH = 84;
const TOP_Y = 56;
const BOT_Y = 204;
const PARTS = 8;
const PW = TW / PARTS; // 35
const ACTIVE = 2;
const RIGHT_X = 356;

export default function PytorchLogitsChunks() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="logits 표를 한 번에 만들 때와 조각으로 나눠 처리할 때"
      caption="한 step에 token 8,192개, vocabulary 128,000개인 예입니다. 표의 가로가 vocabulary, 세로가 token입니다. 위는 표 전체를 한 번에 잡는 경우이고, 아래는 vocabulary를 16,000개씩 8조각으로 나눠 조각 하나씩 처리하는 경우입니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} style={{maxWidth: 520}} role="img" aria-label="logits 표 전체를 한 번에 잡으면 2.1GB이고, 8조각으로 나눠 하나씩 처리하면 한 번에 약 0.26GB인 것을 비교한 그림">
          {/* 위 */}
          <g {...tipProps('손실을 구하려면 hidden 벡터에 큰 행렬을 곱해 vocabulary 전체의 점수(logits)를 만들고 정답 token과 비교합니다. 이 표 전체를 한 번에 만드는 방식입니다.')}>
            <text x={24} y={20} className={s.t} style={{fontWeight: 700}}>한 번에 만들 때</text>
            <TipMark x={24} y={20} text="한 번에 만들 때" bold anchor="start" />
          </g>
          <g {...tipProps('vocabulary는 모델이 아는 token의 전체 목록입니다. 가로 한 칸이 token 하나의 점수이고, 여기서는 128,000개입니다.')}>
            <text x={TX} y={TOP_Y - 8} className={s.ts}>vocabulary 128,000개 →</text>
            <TipMark x={TX} y={TOP_Y - 8} text="vocabulary 128,000개 →" size={11.5} anchor="start" />
          </g>
          <g {...tipProps('한 step에 처리하는 token 수입니다. 표의 세로로, token마다 vocabulary 전체의 점수 한 줄이 필요합니다.')} transform={`rotate(-90 ${TX - 14} ${TOP_Y + TH / 2})`}>
            <text x={TX - 14} y={TOP_Y + TH / 2 + 4} textAnchor="middle" className={s.ts}>token 8,192개</text>
            <TipMark x={TX - 14} y={TOP_Y + TH / 2 + 4} text="token 8,192개" size={11.5} />
          </g>
          <g {...tipProps('표 전체가 메모리에 한꺼번에 놓입니다. 8,192 x 128,000 = 약 10억 개이고 bf16(2바이트)으로 약 2.1GB입니다.')}>
            <rect x={TX} y={TOP_Y} width={TW} height={TH} rx={8} fill={tint(ORANGE, 24)} stroke={ORANGE} strokeWidth={2} />
            <text x={TX + TW / 2} y={TOP_Y + 38} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>logits 표 전체</text>
            <text x={TX + TW / 2} y={TOP_Y + 58} textAnchor="middle" className={s.ts}>약 10억 개</text>
          </g>
          <g {...tipProps('한 번에 메모리에 잡아 두는 logits의 크기입니다. float32로 올리면 4.2GB가 됩니다.')}>
            <text x={RIGHT_X} y={TOP_Y + 30} className={s.ts}>한 번에 잡는 양</text>
            <TipMark x={RIGHT_X} y={TOP_Y + 30} text="한 번에 잡는 양" size={11.5} anchor="start" />
            <text x={RIGHT_X} y={TOP_Y + 54} className={s.t} style={{fontWeight: 700, fill: ORANGE, fontSize: 16}}>2.1GB</text>
          </g>

          <line x1={24} y1={176} x2={436} y2={176} stroke="var(--ifm-color-emphasis-300)" strokeDasharray="4 3" />

          {/* 아래 */}
          <g {...tipProps('nn.LinearCrossEntropyLoss가 하는 방식입니다. vocabulary 축을 조각으로 나눠 한 조각씩 처리해서, 표 전체를 한 번에 만들지 않습니다.')}>
            <text x={24} y={BOT_Y - 24} className={s.t} style={{fontWeight: 700}}>vocabulary를 8조각으로 나눠 처리할 때</text>
            <TipMark x={24} y={BOT_Y - 24} text="vocabulary를 8조각으로 나눠 처리할 때" bold anchor="start" />
          </g>
          <g {...tipProps('조각 하나가 vocabulary의 16,000열을 맡습니다. 128,000을 8로 나눈 값입니다.')}>
            <text x={TX} y={BOT_Y - 8} className={s.ts}>조각 하나 = 16,000개씩</text>
            <TipMark x={TX} y={BOT_Y - 8} text="조각 하나 = 16,000개씩" size={11.5} anchor="start" />
          </g>
          {Array.from({length: PARTS}, (_, i) => {
            const on = i === ACTIVE;
            const x = TX + i * PW;
            return (
              <g key={i} {...tipProps(on ? `조각 ${i + 1}: 지금 처리하는 조각입니다. 이 16,000열만 메모리에 잡습니다(약 0.26GB).` : `조각 ${i + 1}: 지금은 처리하지 않는 조각입니다. 차례가 오면 이 조각만 만들어 처리합니다.`)}>
                <rect x={x + 1} y={BOT_Y} width={PW - 2} height={TH} rx={4} fill={on ? tint(BLUE, 40) : 'none'} stroke={on ? BLUE : 'var(--ifm-color-emphasis-400)'} strokeWidth={on ? 2.5 : 1.2} strokeDasharray={on ? undefined : '4 3'} pointerEvents="all" />
                <text x={x + PW / 2} y={BOT_Y + TH / 2 + 4} textAnchor="middle" className={s.ts} style={{fontWeight: on ? 700 : 400}}>{i + 1}</text>
              </g>
            );
          })}
          <g {...tipProps('이 방식에서 한 번에 메모리에 잡아 두는 logits의 크기입니다. 표 전체(2.1GB)의 8분의 1이고, 릴리스 블로그는 이 효과로 GPU 메모리 최대치가 최대 약 4배 줄어든다고 적었습니다.')}>
            <text x={RIGHT_X} y={BOT_Y + 30} className={s.ts}>한 번에 잡는 양</text>
            <TipMark x={RIGHT_X} y={BOT_Y + 30} text="한 번에 잡는 양" size={11.5} anchor="start" />
            <text x={RIGHT_X} y={BOT_Y + 54} className={s.t} style={{fontWeight: 700, fill: BLUE, fontSize: 16}}>약 0.26GB</text>
          </g>
          <g {...tipProps('파랑 조각이 지금 처리하는 조각이고, 점선 조각은 차례를 기다리거나 이미 끝난 조각입니다. 표 전체는 한 번도 한꺼번에 만들어지지 않습니다.')}>
            <text x={TX} y={BOT_Y + TH + 22} className={s.ts}>파랑이 지금 처리하는 조각, 점선은 처리 전후의 조각</text>
            <TipMark x={TX} y={BOT_Y + TH + 22} text="파랑이 지금 처리하는 조각, 점선은 처리 전후의 조각" size={11.5} anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
