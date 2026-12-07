import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, MUTED, tint, Label} from './figkit';

// 숫자 7이 이미지의 왼쪽 위와 오른쪽 아래에 있을 때, 자리마다 따로 가중치를 두면 한 자리에서 배운 것이 다른 자리에 쓰이지 않고, 공유하면 함께 좋아진다는 점을 보이는 정적 그림.
// 색: 자리 1은 파랑(--va), 자리 2는 주황(--vb), 배운 상태는 초록(--vok). 7의 획은 회색.
// 좌표: viewBox 460 x 342. 이미지 y 36~168, 아래 두 패널 y 206부터(가운데 선 x 230).

const W = 460;
const H = 342;
const CA = 'var(--va)';
const CB = 'var(--vb)';
const OK = 'var(--vok)';
const N = 6;
const C = 22;
const IX = (W - N * C) / 2; // 164
const IY = 36;
const SEVEN = [
  [1, 1, 1],
  [0, 0, 1],
  [0, 1, 0],
];
const isInk = (r, c) => {
  if (r < 3 && c < 3) return SEVEN[r][c] === 1;
  if (r >= 3 && c >= 3) return SEVEN[r - 3][c - 3] === 1;
  return false;
};

const BOX_Y = 226;
const BOX_H = 84;

export default function WeightShareProblem() {
  const {tipProps, tipLayer} = useSvgTip();

  const box = (x, w, color, lines, tip, key) => (
    <g key={key} {...tipProps(tip)}>
      <rect x={x} y={BOX_Y} width={w} height={BOX_H} rx={8} fill={tint(color, 10)} stroke={color} strokeWidth={1.8} pointerEvents="all" />
      {lines.map((ln, i) => (
        <text key={i} x={x + w / 2} y={BOX_Y + 20 + i * 18} textAnchor="middle" className={i === 0 ? s.t : s.ts} style={i === 0 ? {fontWeight: 700} : ln.style}>
          {ln.text || ln}
        </text>
      ))}
    </g>
  );

  return (
    <Viz
      title="같은 숫자 7이 두 자리에 있을 때: 가중치를 따로 두면, 공유하면"
      caption="이미지 한 장에 같은 모양의 7이 왼쪽 위(자리 1)와 오른쪽 아래(자리 2)에 있습니다. 자리마다 검출기를 따로 두면 왼쪽 위에서 7을 천 번 본 뒤에도 오른쪽 아래의 검출기는 처음 보는 모양을 대하는 셈이고, 검출기 하나를 공유하면 어느 자리에서 배우든 두 자리가 함께 좋아집니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="6×6 이미지의 왼쪽 위와 오른쪽 아래에 같은 숫자 7이 하나씩 있다. 자리마다 따로 가중치를 두면 자리 1 전용 값 9개는 7을 천 번 보고 잘 배우지만 자리 2 전용 값 9개는 7을 한 번도 못 봐서 모른다. 검출기 하나를 공유하면 값 9개를 두 자리가 함께 써서 어느 자리에서 배워도 두 자리 모두 잘 찾는다.">
          <Label x={W / 2} y={16} text="이미지 한 장에 7이 두 곳에 있습니다" bold />

          <g {...tipProps('6×6 이미지입니다. 같은 모양의 숫자 7이 왼쪽 위와 오른쪽 아래에 하나씩 있습니다. 회색 칸이 7의 획입니다.')}>
            {Array.from({length: N * N}, (_, i) => {
              const r = Math.floor(i / N);
              const c = i % N;
              return <rect key={i} x={IX + c * C} y={IY + r * C} width={C} height={C} fill={isInk(r, c) ? 'var(--ifm-color-emphasis-600)' : 'none'} stroke={LINE} strokeWidth={1} pointerEvents="all" />;
            })}
          </g>
          <g {...tipProps('자리 1입니다. 이 3×3 창으로 왼쪽 위의 7을 봅니다.')}>
            <rect x={IX} y={IY} width={3 * C} height={3 * C} fill="none" stroke={CA} strokeWidth={3.5} pointerEvents="all" />
          </g>
          <g {...tipProps('자리 2입니다. 같은 크기의 3×3 창으로 오른쪽 아래의 7을 봅니다.')}>
            <rect x={IX + 3 * C} y={IY + 3 * C} width={3 * C} height={3 * C} fill="none" stroke={CB} strokeWidth={3.5} pointerEvents="all" />
          </g>
          <Label x={IX - 8} y={IY + 36} anchor="end" text="자리 1" bold fill={CA} tip={tipProps('왼쪽 위의 창입니다. 파랑 테두리로 표시했습니다.')} />
          <Label x={IX + 3 * C + 3 * C + 8} y={IY + 3 * C + 36} anchor="start" text="자리 2" bold fill={CB} tip={tipProps('오른쪽 아래의 창입니다. 주황 테두리로 표시했습니다.')} />
          <text x={W / 2} y={IY + N * C + 22} textAnchor="middle" className={s.ts}>
            같은 모양인데 자리가 다릅니다
          </text>

          <line x1={W / 2} y1={202} x2={W / 2} y2={H - 16} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          <Label x={115} y={218} text="자리마다 따로 두면" bold tip={tipProps('자리마다 7을 찾는 값 9개를 따로 둡니다. 자리가 늘면 값도 그만큼 늘고, 한 자리에서 배운 것은 다른 자리에 쓰이지 않습니다.')} />
          <Label x={345} y={218} text="가중치를 공유하면" bold tip={tipProps('두 자리가 같은 값 9개를 씁니다. 자리가 늘어도 값은 9개 그대로이고, 어느 자리에서 본 7이든 같은 값을 고칩니다.')} />

          {box(10, 100, CA, ['자리 1 전용', '값 9개', '7을 천 번 봄', {text: '→ 잘 배움 ✓', style: {fill: OK, fontWeight: 700}}], '자리 1에서만 쓰는 값 9개입니다. 왼쪽 위에서 7을 천 번 봤으니 7을 잘 찾습니다.', 'p1')}
          {box(120, 100, CB, ['자리 2 전용', '값 9개', '7을 본 적 없음', {text: '→ 모름 ?', style: {fontWeight: 700}}], '자리 2에서만 쓰는 값 9개입니다. 오른쪽 아래에서는 7을 본 적이 없어서, 같은 모양의 7인데도 처음 보는 모양으로 대합니다.', 'p2')}

          <g {...tipProps('두 자리가 함께 쓰는 검출기 하나입니다. 값 9개를 파랑 자리와 주황 자리가 똑같이 씁니다. 한 자리에서 7을 보고 값을 고치면 두 자리 모두에 반영됩니다.')}>
            <rect x={265} y={BOX_Y} width={160} height={BOX_H} rx={8} fill={tint(OK, 10)} stroke={OK} strokeWidth={1.8} pointerEvents="all" />
            <rect x={266} y={BOX_Y + 1} width={79} height={6} fill={CA} />
            <rect x={345} y={BOX_Y + 1} width={79} height={6} fill={CB} />
            <text x={345} y={BOX_Y + 26} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>검출기 1개</text>
            <text x={345} y={BOX_Y + 44} textAnchor="middle" className={s.ts}>값 9개, 두 자리가 공유</text>
            <text x={345} y={BOX_Y + 62} textAnchor="middle" className={s.ts}>어느 자리에서 배워도</text>
            <text x={345} y={BOX_Y + 78} textAnchor="middle" className={s.ts} style={{fill: OK, fontWeight: 700}}>두 자리 모두 ✓</text>
          </g>

          <Label x={115} y={BOX_Y + BOX_H + 20} text="자리가 100곳이면 값 900개" size={12} fill={MUTED} tip={tipProps('자리마다 값 9개를 따로 두니 100곳이면 9 × 100 = 900개입니다.')} />
          <Label x={345} y={BOX_Y + BOX_H + 20} text="자리가 100곳이어도 값 9개" size={12} fill={MUTED} tip={tipProps('같은 값 9개를 모든 자리가 쓰므로 자리 수와 상관없이 9개입니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
