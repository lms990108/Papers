import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 2x2 밝기 네 칸 이미지를 길이 2 벡터(latent)로 줄여 걸으면 step마다 덧셈이 16번에서 8번으로 줄고, 마지막에 디코더로 한 번 되돌린다는 점을 보여 주는 정적 그림.
// 위: 이미지 공간에서 4 step(값 4개 x 4 step = 16번). 아래: latent 공간에서 4 step(값 2개 x 4 step = 8번) 뒤 디코더 한 번.
// 색: 값 칸은 주황(--vb) 농도, step 화살표는 파랑(--va), 디코더는 보라(--vc), 되돌릴 때 생기는 오차 글자는 빨강(--vbad), 줄어든 횟수는 초록(--vok).
// 좌표: viewBox 460 x 276. 위 제목 y 16, 칸 y 28~80, 구분선 y 112, 아래 제목 y 132, 칸 y 146~198, 설명 y 218과 236과 254.

const W = 460;
const H = 276;
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CELL = 26;
const GX_L = 14; // 왼쪽 그림 x
const GX_R = 330; // 오른쪽 그림 x
const COUNT_X = 412; // 횟수 글자 가운데 x

// 칸마다 값(설명용)
const NOISE_IMG = [0.7, 0.2, 0.9, 0.4];
const DONE_IMG = [1, 0, 0, 0];
const NOISE_VEC = [0.6, 0.3];
const LATENT_VEC = [0.8, 0.1];

function Cells({x, y, cols, vals, tip, stroke = MUTED}) {
  return (
    <g {...tip}>
      {vals.map((v, i) => {
        const cx = x + (i % cols) * CELL;
        const cy = y + Math.floor(i / cols) * CELL;
        return (
          <g key={i}>
            <rect x={cx} y={cy} width={CELL} height={CELL} fill={tint(CB, 8 + v * 62)} stroke={stroke} strokeWidth={1.2} />
            <text x={cx + CELL / 2} y={cy + CELL / 2 + 4} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
              {v}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Txt({x, y, text, tip, size = 13, bold = false, fill, anchor = 'start', cls = 't'}) {
  return (
    <g {...tip}>
      <text x={x} y={y} textAnchor={anchor} className={s[cls]} style={{fontSize: size, fontWeight: bold ? 700 : 500, fill}}>
        {text}
      </text>
      <TipMark x={x} y={y} text={text} size={size} bold={bold} anchor={anchor} />
    </g>
  );
}

export default function GenerationLatentPath() {
  const {tipProps, tipLayer} = useSvgTip();
  const arrow = (x1, y, x2, color = CA, w = 2) => <line x1={x1} y1={y} x2={x2} y2={y} stroke={color} strokeWidth={w} markerEnd={`url(#${color === CA ? 'glpArrowA' : 'glpArrowC'})`} />;

  const y1 = 28; // 위 칸
  const mid1 = y1 + CELL; // 위 화살표 y
  const y2 = 146; // 아래 칸
  const midImg2 = y2 + CELL;
  const vecY = y2 + CELL / 2; // 길이 2 벡터는 한 줄(높이 CELL)이라 이미지 가운데에 맞춘다
  const midVec = vecY + CELL / 2;

  return (
    <Viz
      title="이미지 공간에서 걸을 때와 줄인 공간(latent)에서 걸을 때"
      caption="2×2 밝기 네 칸 이미지를 길이 2의 벡터(latent)로 줄인 예입니다. 위쪽은 이미지 그대로 4 step을 가고, 아래쪽은 줄인 벡터로 4 step을 간 뒤 마지막에 한 번만 이미지로 되돌립니다. 칸의 숫자는 설명을 위한 값입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 2×2 이미지 네 칸에서 4 step을 가며 step마다 값 4개를 갱신해 덧셈 4 곱하기 4, 곧 16번이 든다. 아래쪽은 길이 2의 latent 벡터에서 4 step을 가며 step마다 값 2개를 갱신해 2 곱하기 4, 곧 8번이 들고, 마지막에 디코더로 한 번 이미지로 되돌린다."
        >
          <defs>
            <marker id="glpArrowA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={CA} />
            </marker>
            <marker id="glpArrowC" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={CC} />
            </marker>
          </defs>

          {/* ---------- 위: 이미지 공간 ---------- */}
          <Txt x={8} y={16} text="이미지 그대로 걷기" bold tip={tipProps('step마다 이미지의 모든 값을 갱신하는 방식입니다. 이 예에서는 값이 4개입니다. 실제 이미지는 수백만 개입니다.')} />
          <Cells x={GX_L} y={y1} cols={2} vals={NOISE_IMG} tip={tipProps('시작인 잡음입니다. 2×2 이미지의 네 칸에 무작위 값이 들어 있습니다.')} />
          {arrow(GX_L + 2 * CELL + 10, mid1, GX_R - 10)}
          <Txt x={(GX_L + 2 * CELL + GX_R) / 2} y={mid1 - 8} text="step 4번" size={12} bold anchor="middle" fill={CA} tip={tipProps('잡음에서 이미지까지 4 step을 갑니다. step마다 지금 값에서 속도를 구해 값마다 한 번씩 더합니다.')} />
          <text x={(GX_L + 2 * CELL + GX_R) / 2} y={mid1 + 18} textAnchor="middle" className={s.ts}>
            step마다 값 4개를 갱신
          </text>
          <Cells x={GX_R} y={y1} cols={2} vals={DONE_IMG} tip={tipProps('도착한 이미지입니다. 값이 4개라서 step마다 4개를 모두 갱신해야 했습니다.')} stroke={OK} />
          <Txt x={COUNT_X} y={y1 + 18} text="4 × 4" size={13} anchor="middle" tip={tipProps('step 4번 × step마다 값 4개입니다. step마다 값 하나에 덧셈을 한 번씩 한다고 센 횟수입니다.')} />
          <Txt x={COUNT_X} y={y1 + 38} text="= 16번" size={13} bold anchor="middle" tip={tipProps('덧셈이 모두 16번입니다.')} />

          <text x={GX_L + CELL} y={y1 + 2 * CELL + 16} textAnchor="middle" className={s.ts}>
            잡음 (4칸)
          </text>
          <text x={GX_R + CELL} y={y1 + 2 * CELL + 16} textAnchor="middle" className={s.ts}>
            이미지 (4칸)
          </text>

          <line x1={16} y1={112} x2={W - 16} y2={112} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: latent 공간 ---------- */}
          <Txt x={8} y={132} text="줄인 공간(latent)에서 걷기" bold tip={tipProps('이미지를 훨씬 짧은 벡터(latent)로 줄이는 모델과 되돌리는 모델을 먼저 만들어 두고, 줄인 공간에서 걷는 방식입니다. latent diffusion이라 부릅니다.')} />
          <Cells x={GX_L} y={vecY} cols={2} vals={NOISE_VEC} tip={tipProps('줄인 공간에서의 시작 잡음입니다. 길이 2의 벡터라서 값이 2개뿐입니다.')} />
          {arrow(GX_L + 2 * CELL + 10, midVec, 160)}
          <Txt x={(GX_L + 2 * CELL + 160) / 2} y={midVec - 8} text="step 4번" size={12} bold anchor="middle" fill={CA} tip={tipProps('줄인 공간에서도 step은 4번입니다. step마다 값 2개만 갱신하면 됩니다.')} />
          <Cells x={170} y={vecY} cols={2} vals={LATENT_VEC} tip={tipProps('step이 끝난 latent입니다. 아직 이미지가 아니라 줄여 놓은 값 2개입니다.')} />
          {arrow(170 + 2 * CELL + 10, midVec, GX_R - 10, CC)}
          <Txt x={(170 + 2 * CELL + GX_R) / 2} y={midVec - 8} text="되돌리기 1번" size={12} bold anchor="middle" fill={CC} tip={tipProps('줄인 벡터를 이미지로 되돌리는 모델(디코더)을 마지막에 한 번만 돌립니다. 줄였다 되돌리는 한 쌍이 VAE입니다.')} />
          <Cells x={GX_R} y={y2} cols={2} vals={DONE_IMG} tip={tipProps('되돌려 얻은 이미지입니다. 되돌리는 계산이 엉성하면 latent에서 정확히 도착해도 이 픽셀은 원본과 다릅니다.')} stroke={OK} />
          <Txt x={COUNT_X} y={y2 + 18} text="2 × 4" size={13} anchor="middle" tip={tipProps('step 4번 × step마다 값 2개입니다.')} />
          <Txt x={COUNT_X} y={y2 + 38} text="= 8번" size={13} bold fill={OK} anchor="middle" tip={tipProps('덧셈이 8번으로 줄었습니다. 위쪽 이미지 공간의 16번의 절반입니다.')} />

          <text x={GX_L + CELL} y={y2 + 2 * CELL + 16} textAnchor="middle" className={s.ts}>
            잡음 (2칸)
          </text>
          <text x={170 + CELL} y={y2 + 2 * CELL + 16} textAnchor="middle" className={s.ts}>
            latent (2칸)
          </text>
          <text x={GX_R + CELL} y={y2 + 2 * CELL + 16} textAnchor="middle" className={s.ts}>
            이미지 (4칸)
          </text>

          <Txt
            x={W / 2}
            y={H - 8}
            text="step의 오차와 되돌릴 때의 오차는 다른 자리에서 생깁니다"
            size={12}
            bold
            fill={BAD}
            anchor="middle"
            tip={tipProps('latent에서 0에 정확히 도착해도 되돌리는 계산이 엉성하면 픽셀은 원본과 다릅니다. step에서 생기는 오차와 되돌릴 때 생기는 오차는 서로 다른 자리에서 생깁니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
