import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 같은 224x224 이미지를 픽셀 하나씩 token으로 만들 때(왼쪽)와 16x16 패치 하나씩 token으로 만들 때(오른쪽)를 나란히 비교하는 정적 그림.
// 위에서 아래로: 이미지 격자 -> token 수 -> 어텐션 표(칸 수에 비례하는 면적).
// 색: 강조한 칸(픽셀 하나, 패치 하나)은 주황(--vb), 왼쪽 표는 빨강(--vbad), 오른쪽 표는 초록(--vok).
// 좌표: viewBox 460 x 520. 제목 y 18, 이미지 y 34~184, 이미지 설명 y 202와 218, token 상자 y 246~274, 표 제목 y 300, 표 y 310~460, 표 설명 y 478과 494, 맺음말 y 514.

const W = 460;
const H = 524;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COL_L = 115; // 왼쪽 열 가운데 x
const COL_R = 345; // 오른쪽 열 가운데 x
const IMG = 150; // 이미지와 가장 큰 표의 한 변
const IMG_Y = 34;
const N_PIX = 224 * 224; // 50,176
const N_PATCH = 14 * 14; // 196
const CELLS_L = N_PIX * N_PIX; // 약 25억
const CELLS_R = N_PATCH * N_PATCH; // 38,416
const TOK_Y = 246;
const TOK_H = 28;
const TOK_W = 150;
const TB_TITLE_Y = 300;
const TB_Y = 310;
const TINY = Math.max(2.5, IMG * (N_PATCH / N_PIX)); // 오른쪽 표(실제 비율은 한 변 0.6)를 점으로라도 보이게 한다

const GRID_L = 25; // 왼쪽 격자: 실제 224줄 대신 25줄만 그린다
const GRID_R = 14;
const HI_COL = 3; // 강조할 패치 위치(하늘 쪽)
const HI_ROW = 3;

function Scene({x}) {
  const k = IMG / 300;
  return (
    <g transform={`translate(${x} ${IMG_Y}) scale(${k})`}>
      <rect x="0" y="0" width="300" height="300" fill="var(--va)" fillOpacity="0.22" />
      <circle cx="225" cy="70" r="34" fill="var(--vb)" fillOpacity="0.9" />
      <path d="M0 300 L0 225 Q90 165 180 220 T300 205 L300 300 Z" fill="var(--vok)" fillOpacity="0.6" />
      <rect x="70" y="180" width="76" height="64" fill="var(--vc)" fillOpacity="0.7" />
      <polygon points="58,180 108,138 158,180" fill="var(--vbad)" fillOpacity="0.65" />
    </g>
  );
}

function Grid({x, n, op}) {
  const step = IMG / n;
  const lines = [];
  for (let i = 0; i <= n; i += 1) {
    lines.push(<line key={`h${i}`} x1={x} y1={IMG_Y + i * step} x2={x + IMG} y2={IMG_Y + i * step} />);
    lines.push(<line key={`v${i}`} x1={x + i * step} y1={IMG_Y} x2={x + i * step} y2={IMG_Y + IMG} />);
  }
  return (
    <g stroke="var(--ifm-font-color-base)" strokeOpacity={op} strokeWidth={0.6}>
      {lines}
    </g>
  );
}

// 설명이 있는 글자: 점선 밑줄을 함께 그린다.
function Label({cx, y, text, tip, cls = 't', bold = false, size = 13, fill}) {
  return (
    <g {...tip}>
      <rect x={cx - 100} y={y - 14} width={200} height={19} fill="none" pointerEvents="all" />
      <text x={cx} y={y} textAnchor="middle" className={s[cls]} style={{fontWeight: bold ? 700 : 500, fill}}>
        {text}
      </text>
      <TipMark x={cx} y={y} text={text} size={size} bold={bold} />
    </g>
  );
}

const comma = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export default function VitPixelVsPatch() {
  const {tipProps, tipLayer} = useSvgTip();
  const px = IMG / GRID_L;
  const pt = IMG / GRID_R;
  const xL = COL_L - IMG / 2;
  const xR = COL_R - IMG / 2;

  return (
    <Viz
      title="224×224 이미지를 픽셀 하나씩 token으로 만들 때와 16×16 패치 하나씩 만들 때"
      caption="왼쪽은 픽셀 하나를 token 하나로 보는 경우, 오른쪽은 16×16 픽셀 패치 하나를 token 하나로 보는 경우입니다. 장면은 설명용 그림입니다. 아래 표는 칸 수에 비례하는 면적으로 그렸습니다. 같은 비율을 그대로 지키면 오른쪽 표는 한 변이 1픽셀도 안 되어, 점이 보이도록 조금 크게 그렸습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="같은 224×224 이미지를 왼쪽은 픽셀 하나씩 token으로 만들어 token 50,176개와 어텐션 표 약 25억 칸이 되고, 오른쪽은 16×16 픽셀 패치 하나씩 만들어 token 196개와 어텐션 표 38,416칸이 된다는 것을 비교하는 그림. 표 칸 수는 65,536배 차이이다."
        >
          <defs>
            <marker id="vpArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 제목 */}
          <Label
            cx={COL_L}
            y={18}
            text="픽셀 하나 = token 하나"
            bold
            tip={tipProps('이미지의 칸(픽셀) 하나를 token 하나로 보는 경우입니다. token 수가 픽셀 수와 같아집니다.')}
          />
          <Label
            cx={COL_R}
            y={18}
            text="패치 하나 = token 하나"
            bold
            tip={tipProps('이웃한 16×16 픽셀을 묶어 token 하나로 만드는 ViT 방식입니다. 224 ÷ 16 = 14라서 가로 14개, 세로 14개가 나옵니다.')}
          />

          {/* 이미지 */}
          <g {...tipProps('224×224 이미지입니다. 실제 픽셀은 224줄이지만 그림에는 일부만 줄로 그렸습니다.')}>
            <Scene x={xL} />
            <Grid x={xL} n={GRID_L} op={0.3} />
            <rect x={xL} y={IMG_Y} width={IMG} height={IMG} fill="none" stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
          </g>
          <g {...tipProps('픽셀 하나입니다. 빨강, 초록, 파랑 밝기 값 세 개뿐이라 이 한 칸만으로는 무엇이 찍혔는지 알기 어렵습니다.')}>
            <rect x={xL + HI_COL * pt} y={IMG_Y + HI_ROW * pt} width={px} height={px} fill="var(--vb)" stroke="var(--vb)" strokeWidth={1.5} />
            <rect x={xL + HI_COL * pt - 4} y={IMG_Y + HI_ROW * pt - 4} width={px + 8} height={px + 8} fill="none" stroke="transparent" pointerEvents="all" />
          </g>

          <g {...tipProps('같은 이미지를 16×16 픽셀씩 잘라 14×14 격자로 나눈 모습입니다.')}>
            <Scene x={xR} />
            <Grid x={xR} n={GRID_R} op={0.55} />
            <rect x={xR} y={IMG_Y} width={IMG} height={IMG} fill="none" stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
          </g>
          <g {...tipProps('패치 하나입니다. 가로 16, 세로 16픽셀이라 256픽셀이 들어 있고, 이 256칸이 token 하나가 됩니다.')}>
            <rect x={xR + HI_COL * pt} y={IMG_Y + HI_ROW * pt} width={pt} height={pt} fill="var(--vb)" fillOpacity={0.55} stroke="var(--vb)" strokeWidth={2.5} />
          </g>

          {/* 이미지 설명 */}
          <Label
            cx={COL_L}
            y={IMG_Y + IMG + 18}
            text={`${comma(224 * 224)}픽셀`}
            tip={tipProps('가로 224칸 × 세로 224칸 = 50,176칸입니다.')}
          />
          <text x={COL_L} y={IMG_Y + IMG + 36} textAnchor="middle" className={s.ts}>
            224×224
          </text>
          <Label
            cx={COL_R}
            y={IMG_Y + IMG + 18}
            text={`${comma(N_PATCH)}패치`}
            tip={tipProps('가로 14개 × 세로 14개 = 196개입니다. 패치 하나가 16×16 = 256픽셀을 덮습니다.')}
          />
          <text x={COL_R} y={IMG_Y + IMG + 36} textAnchor="middle" className={s.ts}>
            14×14, 패치 한 변 16픽셀
          </text>

          {/* 이미지 -> token */}
          <line x1={COL_L} y1={IMG_Y + IMG + 44} x2={COL_L} y2={TOK_Y - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vpArrow)" />
          <line x1={COL_R} y1={IMG_Y + IMG + 44} x2={COL_R} y2={TOK_Y - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vpArrow)" />

          {/* token 수 */}
          <g {...tipProps('픽셀 50,176개가 곧 token 50,176개입니다. 224 × 224 = 50,176.')}>
            <rect x={COL_L - TOK_W / 2} y={TOK_Y} width={TOK_W} height={TOK_H} rx={7} fill={tint('var(--vbad)', 14)} stroke="var(--vbad)" strokeWidth={1.5} />
            <text x={COL_L} y={TOK_Y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              token 50,176개
            </text>
            <TipMark x={COL_L} y={TOK_Y + 19} text="token 50,176개" bold />
          </g>
          <g {...tipProps('패치 196개가 곧 token 196개입니다. 14 × 14 = 196. 왼쪽의 256분의 1입니다.')}>
            <rect x={COL_R - TOK_W / 2} y={TOK_Y} width={TOK_W} height={TOK_H} rx={7} fill={tint('var(--vok)', 14)} stroke="var(--vok)" strokeWidth={1.5} />
            <text x={COL_R} y={TOK_Y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              token 196개
            </text>
            <TipMark x={COL_R} y={TOK_Y + 19} text="token 196개" bold />
          </g>

          {/* token -> 표 */}
          <line x1={COL_L} y1={TOK_Y + TOK_H + 2} x2={COL_L} y2={TB_Y - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vpArrow)" />
          <line x1={COL_R} y1={TOK_Y + TOK_H + 2} x2={COL_R} y2={TB_Y - 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vpArrow)" />

          <Label
            cx={W / 2}
            y={TB_TITLE_Y}
            text="어텐션 표"
            tip={tipProps('token 쌍마다 점수를 한 칸씩 매기는 표입니다. token이 n개면 n × n칸이고, 아래 사각형은 칸 수에 비례하는 면적입니다.')}
          />

          {/* 표 */}
          <g {...tipProps('50,176 × 50,176 ≈ 25억 칸입니다. 한 층의 head 하나 몫이고, 층과 head가 여럿이면 그만큼 곱해집니다.')}>
            <rect x={xL} y={TB_Y} width={IMG} height={IMG} fill={tint('var(--vbad)', 22)} stroke="var(--vbad)" strokeWidth={2} />
          </g>
          <g {...tipProps('196 × 196 = 38,416칸입니다. 왼쪽 표의 65,536분의 1이라, 같은 비율로 그리면 한 변이 1픽셀도 안 됩니다.')}>
            <rect x={COL_R - TINY / 2} y={TB_Y} width={TINY} height={TINY} fill="var(--vok)" stroke="var(--vok)" strokeWidth={1} />
            <circle cx={COL_R} cy={TB_Y + TINY / 2} r={11} fill="none" stroke="var(--vok)" strokeWidth={1.2} strokeDasharray="3 3" pointerEvents="all" />
          </g>
          <text x={COL_R + 18} y={TB_Y + TINY / 2 + 4} className={s.ts}>
            이 점
          </text>

          {/* 표 설명 */}
          <Label
            cx={COL_L}
            y={TB_Y + IMG + 20}
            text="약 25억 칸"
            bold
            fill="var(--vbad)"
            tip={tipProps(`50,176² = ${comma(CELLS_L)}칸입니다. 어림해서 약 25억 칸이라 부릅니다.`)}
          />
          <text x={COL_L} y={TB_Y + IMG + 38} textAnchor="middle" className={s.ts}>
            50,176²
          </text>
          <Label
            cx={COL_R}
            y={TB_Y + IMG + 20}
            text="38,416칸"
            bold
            fill="var(--vok)"
            tip={tipProps(`196² = ${comma(CELLS_R)}칸입니다.`)}
          />
          <text x={COL_R} y={TB_Y + IMG + 38} textAnchor="middle" className={s.ts}>
            196²
          </text>

          <Label
            cx={W / 2}
            y={H - 8}
            text="표 크기는 65,536배 차이"
            bold
            tip={tipProps('token 수가 256배(50,176 ÷ 196) 차이라서, 제곱인 표 칸 수는 256 × 256 = 65,536배 차이입니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
