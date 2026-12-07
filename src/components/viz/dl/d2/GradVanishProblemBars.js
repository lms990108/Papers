import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {sci} from './lib';

// 깊은 망에서 갱신 한 번에 층마다 가중치가 움직이는 양을 선형 막대로 보여 주는 정적 그림.
// 출력 쪽 기울기를 1로 두고, 거슬러 한 층 갈 때마다 곱이 r배(위 r = 0.25, 아래 r = 2)가 된다. 움직이는 양 = learning rate 0.1 × 기울기.
// 위: 소실 -- 출력 쪽만 막대가 보이고 앞 층은 거의 보이지 않는다. 아래: 폭주 -- 앞 층일수록 막대가 오른쪽 끝을 넘는다.
// 좌표: viewBox 460 x 428. 위 패널 y 0~196(막대 y 38~192), 구분선 y 212, 아래 패널 y 226~406. 막대 x 92~292(0.1이 200px).

const W = 460;
const H = 428;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const N = 10; // 출력 쪽에서 거슬러 가는 층 수
const LR = 0.1;
const BAR_X = 92;
const BAR_W = 200; // 0.1만큼 움직이면 이만큼
const ROW = 14;
const VAL_X = BAR_X + BAR_W + 10;

const PANELS = [
  {
    key: 'vanish',
    r: 0.25,
    head: '층마다 ×0.25 (기울기 소실)',
    headTip: '층 하나를 거슬러 갈 때마다 기울기에 0.25가 곱해지는 경우입니다. 시그모이드의 기울기가 최대 0.25라서 생기는 일입니다.',
    color: CA,
    top: 30,
  },
  {
    key: 'explode',
    r: 2,
    head: '층마다 ×2 (기울기 폭주)',
    headTip: '층 하나를 거슬러 갈 때마다 기울기에 2가 곱해지는 경우입니다. 1보다 큰 수가 곱해지면 앞쪽으로 갈수록 기울기가 커집니다.',
    color: CBAD,
    top: 240,
  },
];

const label = (k) => (k === 0 ? '출력 쪽' : `${k}층 뒤`);
const showNum = (v) => sci(v, 3);

export default function GradVanishProblemBars() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="깊은 망에서 갱신 한 번에 가중치가 움직이는 양"
      caption="출력 쪽의 기울기를 1로 두고, 층을 하나 거슬러 갈 때마다 곱이 붙는다고 했을 때 learning rate 0.1에서 각 층의 가중치가 움직이는 양입니다. 막대 길이는 눈금 그대로(로그 눈금이 아님)이고, 0.1이 막대 영역의 끝입니다. 곱 0.25와 2는 설명을 위해 정한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          style={{maxWidth: W}}
          role="img"
          aria-label="위 그래프는 층마다 기울기에 0.25가 곱해질 때 갱신 한 번에 가중치가 움직이는 양이다. 출력 쪽은 0.1이고 한 층 뒤는 0.025, 두 층 뒤는 0.00625, 세 층 뒤는 0.0015625로 줄어 막대가 거의 보이지 않으며, 열 층 뒤는 약 10의 마이너스 7제곱이다. 아래 그래프는 층마다 2가 곱힐 때로, 출력 쪽은 0.1이지만 열 층 뒤는 102.4로 막대 영역을 크게 넘는다."
        >
          {PANELS.map((p) => (
            <g key={p.key}>
              <g {...tipProps(p.headTip)}>
                <rect x={80} y={p.top - 28} width={300} height={20} fill="transparent" pointerEvents="all" />
                <text x={W / 2} y={p.top - 14} textAnchor="middle" className={s.t} style={{fontWeight: 700, fill: p.key === 'explode' ? CBAD : undefined}}>
                  {p.head}
                </text>
                <TipMark x={W / 2} y={p.top - 14} text={p.head} bold />
              </g>

              {/* 눈금 0, 0.1 */}
              <g {...tipProps('가중치가 움직이는 양의 눈금입니다. 왼쪽 끝이 0이고, 오른쪽 끝이 출력 쪽 층의 이동량 0.1(learning rate 0.1 × 기울기 1)입니다.')}>
                <rect x={BAR_X - 14} y={p.top - 4} width={BAR_W + 28} height={14} fill="transparent" pointerEvents="all" />
                <text x={BAR_X} y={p.top + 6} textAnchor="middle" className={s.ts}>0</text>
                <text x={BAR_X + BAR_W} y={p.top + 6} textAnchor="middle" className={s.ts}>0.1</text>
              </g>
              <line x1={BAR_X} y1={p.top + 12} x2={BAR_X} y2={p.top + 12 + (N + 1) * ROW} stroke="var(--ifm-color-emphasis-400)" />
              <line x1={BAR_X + BAR_W} y1={p.top + 12} x2={BAR_X + BAR_W} y2={p.top + 12 + (N + 1) * ROW} stroke="var(--ifm-color-emphasis-300)" strokeDasharray="3 3" />

              {Array.from({length: N + 1}, (_, k) => {
                const grad = p.r ** k;
                const move = LR * grad;
                const w = Math.min(BAR_W, (move / LR) * BAR_W);
                const clipped = move > LR + 1e-12;
                const y = p.top + 12 + k * ROW;
                const tip =
                  k === 0
                    ? `출력 쪽 층입니다. 기울기가 1이라 가중치가 0.1 × 1 = 0.1만큼 움직입니다.`
                    : `출력 쪽에서 ${k}층 거슬러 온 층입니다. 기울기가 ${p.r}를 ${k}번 곱한 ${showNum(grad)}이고, 가중치가 0.1 × ${showNum(grad)} = ${showNum(move)}만큼 움직입니다.${p.key === 'vanish' ? (move < 0.001 ? ' 막대로 그릴 수 없을 만큼 작아서 사실상 움직이지 않습니다.' : '') : clipped ? ' 막대 영역을 넘어서 한 번에 크게 튑니다.' : ''}`;
                return (
                  <g key={k} {...tipProps(tip)}>
                    <rect x={4} y={y} width={W - 8} height={ROW} fill="transparent" pointerEvents="all" />
                    <text x={BAR_X - 8} y={y + 10.5} textAnchor="end" className={s.ts} style={{fontWeight: k === 0 || k === N ? 700 : 400}}>
                      {label(k)}
                    </text>
                    <rect x={BAR_X} y={y + 2} width={Math.max(1, w)} height={ROW - 4} rx={2} fill={tint(p.color, 40)} stroke={p.color} strokeWidth={0.8} />
                    {clipped ? (
                      <polygon points={`${BAR_X + BAR_W + 1},${y + 1} ${BAR_X + BAR_W + 8},${y + ROW / 2} ${BAR_X + BAR_W + 1},${y + ROW - 1}`} fill={p.color} />
                    ) : null}
                    <text x={VAL_X + (clipped ? 10 : 0)} y={y + 10.5} className={s.ts} style={{fontVariantNumeric: 'tabular-nums', fill: clipped ? CBAD : undefined, fontWeight: clipped ? 700 : 400}}>
                      {showNum(move)}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}

          <line x1={16} y1={212} x2={W - 16} y2={212} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />
          <g {...tipProps('막대가 영역 끝을 넘으면 삼각형 표시를 붙였습니다. 이 표시가 있는 층은 한 번에 0.1보다 크게 움직입니다.')}>
            <rect x={BAR_X + BAR_W + 4} y={H - 16} width={150} height={14} fill="transparent" pointerEvents="all" />
            <polygon points={`${BAR_X + BAR_W + 8},${H - 14} ${BAR_X + BAR_W + 15},${H - 8} ${BAR_X + BAR_W + 8},${H - 2}`} fill={CBAD} />
            <text x={BAR_X + BAR_W + 20} y={H - 4} className={s.ts} style={{fill: CBAD}}>
              영역을 넘음
            </text>
            <TipMark x={BAR_X + BAR_W + 20} y={H - 4} text="영역을 넘음" size={11.5} anchor="start" />
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
