import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';
import {Box, Label, MUTED, tint} from './parts';

// LoRA 구조를 보여 주는 정적 그림. 입력 x가 얼린 W와 좁은 두 행렬 A, B를 함께 지나고 두 출력을 더한다.
// 본문의 작은 예와 같은 값: W = [[1,2],[3,4]], x = (1,2), A = [1, 1], B = (0.1, -0.2). Wx = (5,11), Ax = 3, B(Ax) = (0.3,-0.6), 합 (5.3, 10.4).
// 좌표: viewBox 460 x 236. 위 가지(W) 중심 y 50, 아래 가지(A, B) 중심 y 192, 더하기 (344, 121).

const W = 460;
const H = 236;
const TOP = 50;
const BOT = 192;
const MID = 121;
const SUM_X = 344;

export default function LoraStructure() {
  const {tipProps, tipLayer} = useSvgTip();
  const line = (pts, arrow = true) => (
    <polyline points={pts} fill="none" stroke={MUTED} strokeWidth={1.5} markerEnd={arrow ? 'url(#lsArrow)' : undefined} />
  );

  return (
    <Viz
      title="LoRA: 얼린 W 옆에 좁은 두 행렬을 나란히 둔다"
      caption="입력 x가 두 길을 함께 지나고 두 출력을 더합니다. 회색 W는 학습하지 않고, 파란 A와 B만 학습합니다. 값은 아래 작은 예와 같습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="입력 x는 1, 2이다. x는 두 길로 나뉜다. 위 길은 얼린 가중치 W를 지나 5, 11이 된다. 아래 길은 학습하는 행렬 A를 지나 3이 되고, 행렬 B를 지나 0.3, 마이너스 0.6이 된다. 두 출력을 더하면 5.3, 10.4가 나온다."
        >
          <defs>
            <marker id="lsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 입력 */}
          <Box
            x={6}
            y={MID - 22}
            w={52}
            h={44}
            lines={[{text: 'x', bold: true}, {text: '(1, 2)', small: true}]}
            fill={tint('var(--vc)', 10)}
            stroke="var(--vc)"
            tip={tipProps('입력입니다. 숫자 두 개로 된 벡터이고, 아래 두 길에 똑같이 들어갑니다.')}
          />
          {line(`58,${MID} 74,${MID}`, false)}
          {line(`74,${TOP} 74,${BOT}`, false)}
          {line(`74,${TOP} 90,${TOP}`)}
          {line(`74,${BOT} 90,${BOT}`)}

          {/* 위 길: 얼린 W */}
          <Box
            x={92}
            y={TOP - 22}
            w={112}
            h={44}
            lines={[{text: 'W (2×2)', bold: true}, {text: '얼림, 학습 안 함', small: true}]}
            fill={tint('var(--ifm-color-emphasis-500)', 14)}
            stroke="var(--ifm-color-emphasis-500)"
            sw={2.5}
            tip={tipProps('원래 모델의 가중치 행렬입니다. 학습 중에도 값이 바뀌지 않고, 계산에서도 빠지지 않습니다.')}
          />
          {line(`206,${TOP} ${SUM_X},${TOP} ${SUM_X},${MID - 16}`)}
          <Label x={275} y={TOP - 8} text="Wx" bold />
          <Label x={275} y={TOP + 14} text="(5, 11)" />

          {/* 아래 길: A, B */}
          <Box
            x={92}
            y={BOT - 22}
            w={68}
            h={44}
            lines={[{text: 'A (1×2)', bold: true}, {text: '학습', small: true, fill: 'var(--va)'}]}
            fill={tint('var(--va)', 16)}
            stroke="var(--va)"
            sw={2.5}
            tip={tipProps('입력의 숫자 두 개를 폭 r = 1의 좁은 값으로 줄이는 행렬입니다. 학습하는 쪽입니다.')}
          />
          {line(`162,${BOT} 212,${BOT}`)}
          <Label x={187} y={BOT - 8} text="Ax" bold />
          <Label x={187} y={BOT + 14} text="3" />
          <Box
            x={214}
            y={BOT - 22}
            w={68}
            h={44}
            lines={[{text: 'B (2×1)', bold: true}, {text: '학습', small: true, fill: 'var(--va)'}]}
            fill={tint('var(--va)', 16)}
            stroke="var(--va)"
            sw={2.5}
            tip={tipProps('좁은 값을 다시 원래 출력 크기(숫자 두 개)로 늘리는 행렬입니다. 처음에는 0으로 두어서 학습 전에는 원래 출력에 아무것도 더하지 않습니다.')}
          />
          {line(`284,${BOT} ${SUM_X},${BOT} ${SUM_X},${MID + 16}`)}
          <Label x={324} y={BOT - 8} text="B(Ax)" bold />
          <Label x={324} y={BOT + 14} text="(0.3, −0.6)" />

          {/* 더하기와 출력 */}
          <g {...tipProps('두 길의 출력을 같은 자리끼리 더합니다. 원래 출력 Wx에 A와 B가 만든 변화량이 얹힙니다.')}>
            <circle cx={SUM_X} cy={MID} r={15} fill={tint('var(--vb)', 16)} stroke="var(--vb)" strokeWidth={2} pointerEvents="all" />
            <text x={SUM_X} y={MID + 6} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>+</text>
          </g>
          {line(`${SUM_X + 16},${MID} 376,${MID}`)}
          <Box
            x={378}
            y={MID - 22}
            w={76}
            h={44}
            lines={[{text: '출력 y', bold: true}, {text: '(5.3, 10.4)', small: true}]}
            fill={tint('var(--vok)', 14)}
            stroke="var(--vok)"
            tip={tipProps('최종 출력입니다. 학습 전에는 B가 0이라 Wx와 같고, 학습하면 B(Ax)만큼 달라집니다.')}
          />
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
