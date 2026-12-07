import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {LINE, MUTED, tint, Label} from './figkit';

// 필기 숫자를 읽는 세 방식을 위아래로 견주는 정적 그림.
// 1) 사람이 특징 추출 프로그램을 짜고 분류기에 넣기, 2) 이미지를 한 줄로 펴서 일반 신경망에 넣기, 3) LeNet-5처럼 합성곱과 서브샘플링을 쌓아 픽셀부터 클래스까지 한 망으로 학습하기.
// 색: 사람이 짠 부분은 주황 점선(--vb), 합성곱 C는 파랑(--va), 서브샘플링 S는 보라(--vc), 완전 연결 F는 초록(--vok).
// 좌표: viewBox 460 x 336. 줄 위치 top 30, 134, 238(줄 간격 104), 상자 높이 40.

const W = 460;
const H = 336;
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const OK = 'var(--vok)';
const BOX_H = 40;
const TOPS = [30, 134, 238];
const ARROW = 'bgArrow';

const LAYERS = [
  {id: 'C1', color: CA, tip: '합성곱층 1입니다. 5×5 도장 6장으로 28×28 맵 6장을 만듭니다.'},
  {id: 'S2', color: CC, tip: '서브샘플링층 2입니다. 2×2를 한 칸으로 요약해 14×14로 줄입니다.'},
  {id: 'C3', color: CA, tip: '합성곱층 3입니다. 10×10 맵 16장을 만듭니다.'},
  {id: 'S4', color: CC, tip: '서브샘플링층 4입니다. 10×10을 5×5로 줄입니다.'},
  {id: 'C5', color: CA, tip: '합성곱층 5입니다. 입력 맵과 도장이 같은 5×5라 놓일 자리가 한 곳뿐이어서, 1×1 맵 120장 곧 숫자 120개가 나옵니다.'},
  {id: 'F6', color: OK, tip: '완전 연결층 6입니다. 120개 값을 84개로 바꾸는 일반 신경망 층입니다.'},
];

export default function LenetBackground() {
  const {tipProps, tipLayer} = useSvgTip();

  const arrow = (x1, x2, y) => <line x1={x1} y1={y} x2={x2} y2={y} stroke={MUTED} strokeWidth={1.6} markerEnd={`url(#${ARROW})`} />;
  const box = ({x, y, w, lines, fill, stroke, dash, sw = 1.5, tip, key}) => (
    <g key={key} {...tipProps(tip)}>
      <rect x={x} y={y} width={w} height={BOX_H} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      {lines.map((ln, i) => (
        <text key={i} x={x + w / 2} y={y + (lines.length === 1 ? 25 : 17 + i * 16)} textAnchor="middle" className={i === 0 ? s.t : s.ts} style={i === 0 ? {fontWeight: 600, fontSize: lines.length === 1 ? 13 : 12.5} : undefined}>
          {ln}
        </text>
      ))}
    </g>
  );

  const IMG_TIP = '32×32 흑백 필기 숫자 이미지입니다. 칸 1,024개가 각각 밝기 값입니다.';
  const OUT_TIP = '숫자 0부터 9까지, 어느 것인지를 나타내는 값입니다.';
  const y1 = TOPS[0] + 18;
  const y2 = TOPS[1] + 18;
  const y3 = TOPS[2] + 18;
  const mid = BOX_H / 2;

  return (
    <Viz
      title="필기 숫자를 읽는 세 방식"
      caption="① 사람이 특징을 뽑는 프로그램을 짜는 방식, ② 이미지를 한 줄로 펴서 일반 신경망에 넣는 방식, ③ LeNet-5처럼 합성곱과 서브샘플링을 쌓아 픽셀부터 숫자까지 한 망으로 학습하는 방식입니다. ③의 C는 합성곱, S는 서브샘플링, F는 완전 연결층입니다."
    >
      <div className={s.tipWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img" aria-label="필기 숫자를 읽는 세 방식. 첫째는 이미지에서 사람이 짠 특징 뽑기 프로그램으로 획의 끝과 곡선을 찾고 분류기에 넣는 방식으로, 글씨체가 달라지면 프로그램을 다시 손봐야 한다. 둘째는 32×32 이미지를 1,024칸 한 줄로 펴서 일반 신경망에 넣는 방식으로, 파라미터가 많고 위아래 이웃 칸이 32칸 떨어진다. 셋째는 LeNet-5로, 이미지가 C1, S2, C3, S4, C5, F6을 차례로 지나 출력이 되며 특징 뽑기까지 학습한다.">
          <defs>
            <marker id={ARROW} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* ① 사람이 특징을 짜는 방식 */}
          <Label x={12} y={TOPS[0] + 8} anchor="start" text="① 사람이 특징을 짜서 분류기에 넣기" bold tip={tipProps('LeNet-5 이전의 방식입니다. 획의 끝, 곡선 같은 특징을 뽑는 규칙을 사람이 먼저 짠 뒤, 그 결과만 분류기에 넣습니다.')} />
          {box({x: 12, y: y1, w: 60, lines: ['이미지'], fill: 'none', stroke: MUTED, tip: IMG_TIP, key: 'a1'})}
          {arrow(74, 90, y1 + mid)}
          {box({x: 92, y: y1, w: 140, lines: ['특징 뽑기 프로그램', '사람이 직접 짬'], fill: tint(CB, 12), stroke: CB, dash: '5 3', sw: 2, tip: '획의 끝, 곡선 같은 특징을 사람이 규칙으로 짜 넣은 프로그램입니다. 글씨체가 달라지면 이 규칙을 다시 손봐야 합니다.', key: 'a2'})}
          {arrow(234, 250, y1 + mid)}
          {box({x: 252, y: y1, w: 90, lines: ['분류기'], fill: 'none', stroke: MUTED, tip: '뽑아 낸 특징만 받아 숫자 0부터 9 중 하나로 가르는 분류기입니다.', key: 'a3'})}
          {arrow(344, 360, y1 + mid)}
          {box({x: 362, y: y1, w: 56, lines: ['0~9'], fill: 'none', stroke: MUTED, tip: OUT_TIP, key: 'a4'})}
          <Label x={12} y={TOPS[0] + 78} anchor="start" text="글씨체가 달라지면 프로그램을 다시 손봐야 합니다" size={12} fill={MUTED} tip={tipProps('특징을 뽑는 규칙이 특정 글씨체에 맞춰져 있어서, 새 글씨체가 나올 때마다 사람이 고쳐야 합니다.')} />

          <line x1={12} y1={TOPS[1] - 14} x2={W - 12} y2={TOPS[1] - 14} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ② 한 줄로 펴기 */}
          <Label x={12} y={TOPS[1] + 8} anchor="start" text="② 한 줄로 펴서 일반 신경망에 넣기" bold tip={tipProps('이미지를 한 줄로 펴서 일반 신경망에 넣는 방식입니다. 특징을 뽑는 일은 신경망이 배우지만, 이웃한 칸끼리의 관계가 사라집니다.')} />
          {box({x: 12, y: y2, w: 60, lines: ['32×32'], fill: 'none', stroke: MUTED, tip: IMG_TIP, key: 'b1'})}
          {arrow(74, 90, y2 + mid)}
          {box({x: 92, y: y2, w: 140, lines: ['한 줄로 펴기', '1,024칸'], fill: 'none', stroke: MUTED, tip: '32 × 32 = 1,024칸을 위에서부터 이어 붙여 한 줄로 만듭니다. 위 칸과 아래 칸이 한 줄에서는 32칸 떨어집니다.', key: 'b2'})}
          {arrow(234, 250, y2 + mid)}
          {box({x: 252, y: y2, w: 90, lines: ['일반 신경망'], fill: 'none', stroke: MUTED, tip: '출력 칸마다 입력 1,024칸 전부와 선을 잇는 층입니다. 이으면 파라미터가 너무 많아집니다.', key: 'b3'})}
          {arrow(344, 360, y2 + mid)}
          {box({x: 362, y: y2, w: 56, lines: ['0~9'], fill: 'none', stroke: MUTED, tip: OUT_TIP, key: 'b4'})}
          <Label x={12} y={TOPS[1] + 78} anchor="start" text="파라미터가 많고, 위아래 이웃 칸이 줄에서 32칸 떨어집니다" size={12} fill={MUTED} tip={tipProps('이웃한 칸이라는 정보가 사라지고, 출력 칸마다 칸 전부와 이어야 해서 파라미터가 늘어납니다.')} />

          <line x1={12} y1={TOPS[2] - 14} x2={W - 12} y2={TOPS[2] - 14} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ③ LeNet-5 */}
          <Label x={12} y={TOPS[2] + 8} anchor="start" text="③ LeNet-5: 픽셀부터 숫자까지 한 망" bold tip={tipProps('합성곱과 서브샘플링을 번갈아 쌓아, 특징 뽑기까지 포함한 전체를 한 망으로 만들고 역전파로 학습합니다.')} />
          {box({x: 12, y: y3, w: 46, lines: ['32×32'], fill: 'none', stroke: MUTED, tip: IMG_TIP, key: 'c0'})}
          {LAYERS.map((ly, i) => {
            const x = 68 + i * 54;
            return (
              <g key={ly.id}>
                {arrow(x - 9, x - 1, y3 + mid)}
                {box({x, y: y3, w: 44, lines: [ly.id], fill: tint(ly.color, 16), stroke: ly.color, sw: 2, tip: ly.tip, key: ly.id})}
              </g>
            );
          })}
          {arrow(68 + 6 * 54 - 9, 68 + 6 * 54 - 1, y3 + mid)}
          {box({x: 68 + 6 * 54, y: y3, w: 56, lines: ['출력'], fill: 'none', stroke: MUTED, tip: '숫자 0부터 9까지 10개 값을 냅니다.', key: 'c7'})}
          <Label x={12} y={TOPS[2] + 78} anchor="start" text="특징을 뽑는 일까지 학습으로 정합니다" size={12} fill={MUTED} tip={tipProps('도장(kernel) 값을 사람이 정하지 않고 역전파가 학습합니다. 글씨체가 달라져도 데이터만 바꿔 다시 학습하면 됩니다.')} />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
