import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';
import {Txt, SURF, LINE, MUTED, tint} from './VlmKit';

// 스크린샷을 반으로 줄여 모델에 넣었을 때, 모델이 답한 좌표(640, 360)를 원본 좌표(1280, 720)로 되돌리는 과정을 보여 주는 정적 그림.
// 왼쪽: 원본 2560x1440, 오른쪽: 모델에 넣은 1280x720(같은 비율로 반 크기로 그림). 점은 버튼 위치.
// 색: 맞는 클릭 위치와 곱하기 화살표는 초록(--vok), 그대로 눌렀을 때 틀린 위치는 빨강(--vbad), 모델이 본 점은 주황(--vb).
// 좌표: viewBox 460 x 262. 화면 제목 y 18, 화면 y 30~, 되돌림 화살표 y 196, 설명 y 226과 246.

const W = 460;
const H = 262;
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const CB = 'var(--vb)';

const OW = 2560;
const OH = 1440;
const MW = 1280;
const MH = 720;
const BTN = [1280, 720]; // 원본에서 누를 버튼 중심
const ANS = [640, 360]; // 모델이 답한 좌표

const SCREEN_Y = 32;
const L_W = 220; // 원본 화면을 그린 폭
const L_H = (L_W * OH) / OW; // 123.75
const L_X = 10;
const R_W = L_W / 2; // 모델에 넣은 화면은 가로세로 반
const R_H = L_H / 2;
const R_X = 320;

const lx = (v) => L_X + (v / OW) * L_W;
const ly = (v) => SCREEN_Y + (v / OH) * L_H;
const rx = (v) => R_X + (v / MW) * R_W;
const ry = (v) => SCREEN_Y + (v / MH) * R_H;

function Screen({x, y, w, h, tip, bar}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={4} fill={SURF} stroke={MUTED} strokeWidth={1.5} />
      <rect x={x} y={y} width={w} height={bar} rx={4} fill={tint('var(--ifm-color-emphasis-500)', 16)} stroke="none" />
      <rect x={x + w * 0.38} y={y + h * 0.42} width={w * 0.24} height={h * 0.16} rx={3} fill={tint('var(--va)', 18)} stroke="var(--va)" strokeWidth={1} />
      <rect x={x} y={y} width={w} height={h} fill="none" pointerEvents="all" />
    </g>
  );
}

export default function VlmCoordScale() {
  const {tipProps, tipLayer} = useSvgTip();
  const botY = SCREEN_Y + L_H; // 원본 화면 아래
  const backY = botY + 38;

  return (
    <Viz
      title="줄여서 넣은 스크린샷의 좌표를 원본 좌표로 되돌리기"
      caption="왼쪽은 원본 스크린샷(2560×1440)이고 오른쪽은 가로세로를 반으로 줄여 모델에 넣은 스크린샷(1280×720)입니다. 두 화면은 실제 비율대로 그렸습니다. 파란 상자는 누르려는 버튼입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="2560×1440 원본 스크린샷을 1280×720으로 줄여 모델에 넣으면 모델은 버튼 위치를 (640, 360)이라고 답한다. 이 좌표에 가로세로 모두 2를 곱한 (1280, 720)이 원본에서 눌러야 할 위치이고, 곱하지 않고 (640, 360)을 누르면 원본의 왼쪽 위 사분면 한가운데를 잘못 누른다."
        >
          <defs>
            <marker id="vcsArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="vcsArrowOk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={OK} />
            </marker>
          </defs>

          <Txt x={L_X} y={18} text="원본 화면 2560×1440" bold size={12.5} tip={tipProps('실제 화면의 크기입니다. 클릭은 이 원본 기준 좌표로 해야 합니다.')} />
          <Txt x={R_X} y={18} text="모델에 넣은 1280×720" bold size={12.5} tip={tipProps('원본을 가로세로 반으로 줄인 이미지입니다. 모델은 이 이미지만 봅니다. 줄이는 이유는 이미지 token 수와 비용을 줄이기 위해서입니다.')} />

          <Screen x={L_X} y={SCREEN_Y} w={L_W} h={L_H} bar={8} tip={tipProps('원본 스크린샷입니다. 가로 2560, 세로 1440 픽셀입니다.')} />
          <Screen x={R_X} y={SCREEN_Y} w={R_W} h={R_H} bar={4} tip={tipProps('모델이 본 스크린샷입니다. 원본의 반 크기라서 같은 버튼이 원본 좌표의 절반 자리에 있습니다.')} />

          {/* 줄여서 넣기 */}
          <line x1={L_X + L_W + 6} y1={SCREEN_Y + 40} x2={R_X - 8} y2={SCREEN_Y + 40} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#vcsArrow)" />
          <Txt x={(L_X + L_W + R_X) / 2} y={SCREEN_Y + 30} text="반으로" size={11.5} cls="ts" anchor="middle" tip={tipProps('가로와 세로를 모두 2로 나눠 줄입니다. 2560÷2 = 1280, 1440÷2 = 720입니다.')} />

          {/* 모델이 본 점 */}
          <g {...tipProps('모델이 줄인 이미지에서 버튼을 가리킨 위치입니다. 좌표는 줄인 이미지 기준으로 (640, 360)이라고 답합니다.')}>
            <circle cx={rx(ANS[0])} cy={ry(ANS[1])} r={5} fill={CB} stroke={SURF} strokeWidth={1.5} />
            <circle cx={rx(ANS[0])} cy={ry(ANS[1])} r={11} fill="none" stroke="transparent" pointerEvents="all" />
          </g>
          <Txt x={R_X + R_W / 2} y={SCREEN_Y + R_H + 20} text="모델의 답 (640, 360)" size={12} bold anchor="middle" fill={CB} tip={tipProps('모델은 숫자를 글자 token으로 써서 좌표를 답합니다. 이 좌표가 어느 크기의 이미지 기준인지는 모델이 본 이미지를 따라갑니다.')} />

          {/* 원본에서 맞는 위치와 틀린 위치 */}
          <g {...tipProps('(640, 360)을 원본에 그대로 누르면 눌리는 곳입니다. 원본의 왼쪽 위 사분면 한가운데라서 버튼이 아닙니다.')}>
            <circle cx={lx(ANS[0])} cy={ly(ANS[1])} r={5} fill="none" stroke={BAD} strokeWidth={2} />
            <line x1={lx(ANS[0]) - 3.5} y1={ly(ANS[1]) - 3.5} x2={lx(ANS[0]) + 3.5} y2={ly(ANS[1]) + 3.5} stroke={BAD} strokeWidth={1.5} />
            <line x1={lx(ANS[0]) - 3.5} y1={ly(ANS[1]) + 3.5} x2={lx(ANS[0]) + 3.5} y2={ly(ANS[1]) - 3.5} stroke={BAD} strokeWidth={1.5} />
            <circle cx={lx(ANS[0])} cy={ly(ANS[1])} r={11} fill="none" stroke="transparent" pointerEvents="all" />
          </g>
          <Txt x={lx(ANS[0]) + 9} y={ly(ANS[1]) - 8} text="그대로 누른 곳" size={11} cls="ts" fill={BAD} bold tip={tipProps('좌표에 2를 곱하지 않고 (640, 360)을 누른 경우입니다. 가로세로가 모두 절반 자리를 눌러 버튼에서 멀리 벗어납니다.')} />
          <g {...tipProps('원본에서 눌러야 할 버튼 중심 (1280, 720)입니다. 모델이 답한 (640, 360)에 가로세로 모두 2를 곱한 값입니다.')}>
            <circle cx={lx(BTN[0])} cy={ly(BTN[1])} r={5} fill={OK} stroke={SURF} strokeWidth={1.5} />
            <circle cx={lx(BTN[0])} cy={ly(BTN[1])} r={11} fill="none" stroke="transparent" pointerEvents="all" />
          </g>
          <Txt x={lx(BTN[0]) + 14} y={ly(BTN[1]) + 22} text="눌러야 할 곳" size={11} cls="ts" fill={OK} bold tip={tipProps('원본 기준 (1280, 720)입니다. 버튼이 화면 한가운데에 있다고 한 예입니다.')} />

          {/* 되돌리기 */}
          <path
            d={`M${rx(ANS[0])} ${SCREEN_Y + R_H + 30} V${backY} H${lx(BTN[0])} V${ly(BTN[1]) + 8}`}
            fill="none"
            stroke={OK}
            strokeWidth={1.8}
            strokeLinejoin="round"
            markerEnd="url(#vcsArrowOk)"
          />
          <Txt x={(rx(ANS[0]) + lx(BTN[0])) / 2} y={backY - 8} text="좌표에 2를 곱해 되돌림" size={12} bold anchor="middle" fill={OK} tip={tipProps('줄인 비율의 역수를 곱합니다. 원본 폭 2560을 모델에 넣은 폭 1280으로 나눈 2가 그 값이고, 세로도 같습니다.')} />

          <Txt x={W / 2} y={H - 28} text="(640, 360) × 2 = (1280, 720)" size={13} bold anchor="middle" tip={tipProps('가로 640 × 2 = 1280, 세로 360 × 2 = 720입니다. 가로세로를 같은 비율로 줄였을 때만 이렇게 하나의 수를 곱하면 됩니다.')} />
          <text x={W / 2} y={H - 8} textAnchor="middle" className={s.ts}>
            곱하지 않으면 왼쪽 위 사분면 한가운데를 누릅니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
