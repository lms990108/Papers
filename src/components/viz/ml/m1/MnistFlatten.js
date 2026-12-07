import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// MNIST 한 장(28x28 칸)이 길이 784 벡터와 레이블 쌍이 되는 과정을 보여 주는 정적 그림.
// 숫자 7은 20x20 상자 안에 그린 설명용 모양이고, 질량 중심(잉크 칸 좌표의 평균)이 28x28의 가운데 가까이 오도록 상자를 옮겨 놓는다.
// 오른쪽 띠는 28줄을 이어 붙인 모양이다(줄마다 칸 28개, 잉크 비율에 따라 진하게).
// 좌표: viewBox 460 x 282. 왼쪽 격자 140x140(칸 5px), 오른쪽에 펼친 띠.

const W = 460;
const H = 282;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const N = 28;
const CELL = 5;
const GX = 24;
const GY = 38;
const GRID = N * CELL; // 140

// 20x20 안에 그린 7: 윗줄 가로획 + 오른쪽 위에서 왼쪽 아래로 내려오는 사선
function makeGlyph() {
  const cells = [];
  for (let r = 0; r < 20; r += 1) {
    for (let c = 0; c < 20; c += 1) {
      const bar = r <= 2 && c >= 2 && c <= 17;
      const center = 17 - ((r - 3) * 11) / 16;
      const diag = r >= 3 && Math.abs(c - center) <= 1.5;
      if (bar || diag) cells.push([r, c]);
    }
  }
  return cells;
}
const GLYPH = makeGlyph();
const CY = GLYPH.reduce((t, p) => t + p[0], 0) / GLYPH.length;
const CX = GLYPH.reduce((t, p) => t + p[1], 0) / GLYPH.length;
// 질량 중심이 28x28의 가운데(13.5, 13.5)에 오도록 20x20 상자의 왼쪽 위 칸을 정한다.
const OR = Math.round(13.5 - CY);
const OC = Math.round(13.5 - CX);
const INK = new Set(GLYPH.map(([r, c]) => (r + OR) * N + (c + OC)));
const ROW_INK = Array.from({length: N}, (_, r) => {
  let n = 0;
  for (let c = 0; c < N; c += 1) if (INK.has(r * N + c)) n += 1;
  return n / N;
});

// 오른쪽: 28줄을 이어 붙인 띠
const STRIP_X = 232;
const STRIP_W = 212;
const STRIP_Y = 78;
const STRIP_H = 44;
const SEG_W = STRIP_W / N;

export default function MnistFlatten() {
  const {tipProps, tipLayer} = useSvgTip();
  const gx = (c) => GX + c * CELL;
  const gy = (r) => GY + r * CELL;
  const midY = STRIP_Y + STRIP_H / 2;
  const PAIR_Y = 214;
  const PAIR_H = 50;

  return (
    <Viz
      title="MNIST 한 장이 길이 784 벡터가 되는 과정"
      caption="왼쪽 격자는 28×28 칸이고, 칸 하나가 밝기 0~255의 숫자 하나입니다. 숫자 7의 모양은 설명을 위해 그린 것입니다. 오른쪽 띠는 28칸짜리 줄 28개를 위에서부터 이어 붙인 것이고, 줄마다 글씨가 많을수록 진하게 칠했습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="글자를 20×20 상자에 맞추고 질량 중심이 가운데 오도록 28×28 칸에 놓는다. 칸마다 밝기가 0에서 255이고, 이 784칸을 위에서부터 한 줄로 펼쳐 길이 784의 벡터를 만든다. 벡터와 레이블 7이 한 쌍으로 모델에 들어간다."
        >
          <defs>
            <marker id="mfArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ---------- 왼쪽: 28x28 격자 ---------- */}
          <g {...tipProps('MNIST의 한 장입니다. 가로 28칸, 세로 28칸이라 모두 784칸이고, 칸마다 밝기가 0(배경)에서 255(글씨가 가장 밝은 값) 사이의 숫자입니다. 그림에서는 글씨 칸만 어둡게 칠했습니다.')}>
            <rect x={GX - 4} y={GY - 24} width={GRID + 8} height={20} fill="none" pointerEvents="all" />
            <text x={GX} y={GY - 10} className={s.t} style={{fontWeight: 700}}>28×28 칸</text>
            <TipMark x={GX} y={GY - 10} text="28×28 칸" bold anchor="start" />
          </g>
          <g {...tipProps('글씨가 쓰인 칸입니다. 이 칸들의 밝기가 255에 가깝고, 나머지 칸은 0입니다.')}>
            <rect x={GX} y={GY} width={GRID} height={GRID} fill="none" stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
            {Array.from(INK).map((k) => (
              <rect key={k} x={gx(k % N)} y={gy(Math.floor(k / N))} width={CELL} height={CELL} fill={BASE} />
            ))}
          </g>
          <g {...tipProps('글자를 이 20×20 상자에 맞추고, 글씨 칸들의 질량 중심이 28×28의 한가운데에 오도록 놓습니다. 상자가 가운데가 아니라 글씨의 무게 중심이 가운데입니다.')}>
            <rect x={gx(OC)} y={gy(OR)} width={20 * CELL} height={20 * CELL} fill="none" stroke={CA} strokeWidth={1.5} strokeDasharray="4 3" />
            <text x={gx(OC) + 20 * CELL} y={gy(OR) + 20 * CELL + 14} textAnchor="end" className={s.ts} style={{fill: CA, fontWeight: 700}}>20×20 상자</text>
            <rect x={gx(OC) + 20 * CELL - 62} y={gy(OR) + 20 * CELL + 3} width={64} height={16} fill="none" pointerEvents="all" />
            <TipMark x={gx(OC) + 20 * CELL} y={gy(OR) + 20 * CELL + 14} text="20×20 상자" size={11.5} bold anchor="end" />
          </g>
          <g {...tipProps('질량 중심입니다. 글씨 칸들의 위치를 평균 낸 점으로, 28×28의 가운데에 놓입니다.')}>
            <circle cx={GX + GRID / 2} cy={GY + GRID / 2} r={7} fill="transparent" pointerEvents="all" />
            <circle cx={GX + GRID / 2} cy={GY + GRID / 2} r={3} fill={CB} stroke={SURF} strokeWidth={1} />
          </g>
          <text x={GX + GRID / 2} y={GY + GRID + 36} textAnchor="middle" className={s.ts} style={{fill: CB, fontWeight: 700}}>
            주황 점: 질량 중심
          </text>

          {/* ---------- 화살표: 한 줄로 펼침 ---------- */}
          <g {...tipProps('격자의 칸을 위쪽 줄부터 한 줄씩 이어 붙여 한 줄로 늘어놓습니다. 위아래로 이웃했던 칸은 28칸 떨어진 자리에 놓입니다.')}>
            <line x1={GX + GRID + 12} y1={midY} x2={STRIP_X - 6} y2={midY} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#mfArrow)" />
            <text x={(GX + GRID + 12 + STRIP_X - 6) / 2} y={midY - 8} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>펼침</text>
            <TipMark x={(GX + GRID + 12 + STRIP_X - 6) / 2} y={midY - 8} text="펼침" size={11.5} bold />
            <line x1={GX + GRID + 12} y1={midY} x2={STRIP_X - 6} y2={midY} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
          </g>

          {/* ---------- 오른쪽: 784칸 띠 ---------- */}
          <g {...tipProps('격자를 펼친 길이 784의 벡터입니다. 벡터는 숫자를 한 줄로 늘어놓은 묶음이라 칸 하나가 숫자 하나입니다.')}>
            <rect x={STRIP_X - 4} y={STRIP_Y - 36} width={STRIP_W + 8} height={20} fill="none" pointerEvents="all" />
            <text x={STRIP_X} y={STRIP_Y - 22} className={s.t} style={{fontWeight: 700}}>길이 784 벡터</text>
            <TipMark x={STRIP_X} y={STRIP_Y - 22} text="길이 784 벡터" bold anchor="start" />
          </g>
          {ROW_INK.map((v, r) => (
            <g key={`seg-${r}`} {...tipProps(`원래 격자의 ${r + 1}번째 줄입니다. 28칸이고 글씨가 있는 칸이 ${Math.round(v * N)}개입니다. 벡터에서는 ${r * N + 1}번째부터 ${(r + 1) * N}번째 칸에 해당합니다.`)}>
              <rect x={STRIP_X + r * SEG_W} y={STRIP_Y} width={SEG_W} height={STRIP_H} fill={v > 0 ? `color-mix(in srgb, ${BASE} ${Math.round(18 + v * 120)}%, ${SURF})` : tint(MUTED, 6)} stroke={SURF} strokeWidth={0.5} pointerEvents="all" />
            </g>
          ))}
          <rect x={STRIP_X} y={STRIP_Y} width={STRIP_W} height={STRIP_H} fill="none" stroke={LINE} strokeWidth={1.5} pointerEvents="none" />
          <text x={STRIP_X} y={STRIP_Y + STRIP_H + 16} className={s.ts}>28칸 × 28줄 = 784칸</text>

          {/* ---------- 아래: 모델에 넣는 쌍 ---------- */}
          <line x1={STRIP_X + STRIP_W / 2} y1={STRIP_Y + STRIP_H + 24} x2={STRIP_X + STRIP_W / 2} y2={PAIR_Y - 4} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#mfArrow)" />
          <g {...tipProps('모델에는 길이 784 벡터와 0~9 레이블이 한 쌍으로 들어갑니다. 이 쌍이 지도 학습의 (입력, 정답)입니다.')}>
            <rect x={STRIP_X - 12} y={PAIR_Y} width={STRIP_W + 24} height={PAIR_H} rx={9} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
            <text x={STRIP_X + 6} y={PAIR_Y + 30} className={s.t} style={{fontWeight: 700}}>(784칸 벡터,</text>
            <rect x={STRIP_X + 100} y={PAIR_Y + 12} width={60} height={26} rx={8} fill={tint(CC, 16)} stroke={CC} strokeWidth={1.5} />
            <text x={STRIP_X + 130} y={PAIR_Y + 30} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>레이블 7</text>
            <text x={STRIP_X + 168} y={PAIR_Y + 30} className={s.t} style={{fontWeight: 700}}>)</text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
