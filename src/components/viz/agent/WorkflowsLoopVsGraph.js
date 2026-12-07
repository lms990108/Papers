import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 승인을 기다리는 동안 서버를 재배포했을 때, while 루프는 메모리가 사라져 처음부터 다시 하고(위),
// 노드가 끝날 때마다 state를 저장한 그래프는 저장된 곳에서 이어 간다(아래)는 점을 보여 주는 정적 그림.
// 색: 끝난 단계 파랑(--va), 멈춘 단계와 사라진 것 빨강(--vbad), 다시 실행하는 단계 주황(--vb), 저장소 초록(--vok).
// 좌표: viewBox 460 x 394. 위 패널 y 0~172, 구분선 y 180, 아래 패널 y 190부터.

const W = 460;
const H = 394;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CBAD = 'var(--vbad)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;
const MONO = {fontFamily: 'var(--ifm-font-family-monospace)'};

// 가로 배치: 재배포 전 열, 가운데 화살표, 재배포 뒤 열
const C1_X = 14;
const C2_X = 250;
const COL_W = 196;
const IN_PAD = 10;
const STEP_H = 26;

// 위 패널
const T_TITLE_Y = 18;
const T_BOX_Y = 30;
const T_BOX_H = 116;
const T_HEAD_Y = 47;
const T_STEP_Y = 56;
const T_STATE_Y = 94;
const T_STATE_H = 44;
const T_NOTE_Y = 166;
const DIV_Y = 180;

// 아래 패널
const B_TITLE_Y = 202;
const B_BOX_Y = 214;
const B_BOX_H = 78;
const B_HEAD_Y = 231;
const B_STEP_Y = 240;
const B_TAG_Y = 282;
const ST_Y = 324;
const ST_H = 50;
const B_NOTE_Y = 388;

const MID_X1 = C1_X + COL_W + 4;
const MID_X2 = C2_X - 4;

// 상자 하나: 글자를 가운데 놓고 tip이 있으면 점선 밑줄을 붙인다.
function Step({x, y, w, h = STEP_H, label, fill, stroke, sw = 1.5, dash, textFill = BASE, bold = false, mono = false, tip}) {
  const ty = y + h / 2 + 4.5;
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={ty} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: bold ? 700 : 500, ...(mono ? MONO : null)}}>
        {label}
      </text>
      {tip ? <TipMark x={x + w / 2} y={ty} text={label} bold={bold} dy={3} /> : null}
    </g>
  );
}

export default function WorkflowsLoopVsGraph() {
  const {tipProps, tipLayer} = useSvgTip();
  const midY = T_BOX_Y + T_BOX_H / 2;
  const bMidY = B_BOX_Y + B_BOX_H / 2;
  const stepW1 = 64;
  const stepW2 = 84;
  const arrowGap = 14;
  const bW1 = 74;
  const bW2 = 82;

  return (
    <Viz
      title="승인을 기다리는 중에 서버를 재배포하면"
      caption="위: while 루프 하나로 짜면 지금 단계와 messages가 서버 프로세스의 메모리에만 있어서, 재배포하면 사라지고 처음부터 다시 합니다. 아래: 단계를 노드로 나누고 노드가 끝날 때마다 state를 프로세스 밖 저장소에 남기면, 새 프로세스가 마지막 checkpoint를 읽어 approve부터 이어 갑니다. 금액과 단계 이름은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 while 루프로 짠 환불 에이전트가 분류를 마치고 승인을 기다리는 중에 서버를 재배포하면, 메모리에만 있던 messages와 지금 단계가 사라져 새 프로세스가 분류부터 처음부터 다시 시작하는 모습이다. 아래 그림은 그래프로 짠 에이전트가 prepare 노드를 마치면 state를 저장소에 남기고, 재배포 뒤 새 프로세스가 저장소에서 마지막 checkpoint를 읽어 prepare는 건너뛰고 approve부터 이어서 실행하는 모습이다."
        >
          <defs>
            <marker id="wlArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="wlArrowBad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={CBAD} />
            </marker>
            <marker id="wlArrowOk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={COK} />
            </marker>
          </defs>

          {/* ---------- 위 패널: while 루프 ---------- */}
          <text x={CX} y={T_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            while 루프 하나로 짠 경우
          </text>

          {/* 재배포 전 */}
          <g {...tipProps('서버 프로세스: 에이전트 코드가 돌고 있는 프로그램입니다. 루프의 지금 단계와 messages는 이 프로세스의 메모리에만 있습니다.')}>
            <rect x={C1_X} y={T_BOX_Y} width={COL_W} height={T_BOX_H} rx={9} fill="none" stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={C1_X + IN_PAD} y={T_HEAD_Y} className={s.ts} style={{fontWeight: 700}}>
              서버 프로세스 (승인 대기 중)
            </text>
            <TipMark x={C1_X + IN_PAD} y={T_HEAD_Y} text="서버 프로세스 (승인 대기 중)" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          <Step x={C1_X + IN_PAD} y={T_STEP_Y} w={stepW1} label="분류" fill={tint(CA, 14)} stroke={CA} tip={tipProps('모델이 문의가 환불인지 나누는 단계입니다. 여기서는 이미 끝났습니다.')} />
          <line x1={C1_X + IN_PAD + stepW1 + 2} y1={T_STEP_Y + STEP_H / 2} x2={C1_X + IN_PAD + stepW1 + arrowGap + 2} y2={T_STEP_Y + STEP_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#wlArrow)" />
          <Step
            x={C1_X + IN_PAD + stepW1 + arrowGap + 4}
            y={T_STEP_Y}
            w={stepW2}
            label="승인 대기"
            fill={tint(CBAD, 14)}
            stroke={CBAD}
            sw={2.5}
            tip={tipProps('결제 금액이 3만 원을 넘어 사람의 승인을 기다리는 중입니다. 답이 몇 시간 뒤에 올 수도 있습니다.')}
          />
          <g {...tipProps('지금까지 쌓인 messages 리스트, 지금 어느 단계인지, 재시도를 몇 번 했는지가 지역 변수와 호출 스택에 흩어져 있습니다. 프로세스가 끝나면 함께 사라집니다.')}>
            <rect x={C1_X + IN_PAD} y={T_STATE_Y} width={COL_W - IN_PAD * 2} height={T_STATE_H} rx={7} fill={SURF} stroke={LINE} strokeWidth={1.5} pointerEvents="all" />
            <text x={C1_X + COL_W / 2} y={T_STATE_Y + 17} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              지역 변수와 호출 스택
            </text>
            <TipMark x={C1_X + COL_W / 2} y={T_STATE_Y + 17} text="지역 변수와 호출 스택" size={11.5} bold dy={2.5} />
            <text x={C1_X + COL_W / 2} y={T_STATE_Y + 34} textAnchor="middle" className={s.ts}>
              messages, 단계, 재시도 횟수
            </text>
          </g>

          {/* 재배포 화살표 */}
          <g {...tipProps('승인을 기다리는 동안 서버를 새 버전으로 바꾸는 일입니다. 돌고 있던 프로세스가 끝나 버립니다.')}>
            <line x1={MID_X1} y1={midY} x2={MID_X2} y2={midY} stroke={CBAD} strokeWidth={2} markerEnd="url(#wlArrowBad)" />
            <rect x={MID_X1 - 2} y={midY - 14} width={MID_X2 - MID_X1 + 4} height={28} fill="none" pointerEvents="all" />
            <text x={(MID_X1 + MID_X2) / 2} y={midY - 6} textAnchor="middle" className={s.ts} style={{fill: CBAD, fontWeight: 700}}>
              재배포
            </text>
            <TipMark x={(MID_X1 + MID_X2) / 2} y={midY - 6} text="재배포" size={11.5} bold dy={2.5} />
          </g>

          {/* 재배포 뒤 */}
          <g {...tipProps('재배포로 새로 뜬 프로세스입니다. 이전 프로세스의 메모리를 물려받지 못합니다.')}>
            <rect x={C2_X} y={T_BOX_Y} width={COL_W} height={T_BOX_H} rx={9} fill="none" stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={C2_X + IN_PAD} y={T_HEAD_Y} className={s.ts} style={{fontWeight: 700}}>
              새 서버 프로세스
            </text>
            <TipMark x={C2_X + IN_PAD} y={T_HEAD_Y} text="새 서버 프로세스" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          <Step
            x={C2_X + IN_PAD}
            y={T_STEP_Y}
            w={stepW1}
            label="분류"
            fill={tint(CB, 16)}
            stroke={CB}
            sw={2.5}
            bold
            tip={tipProps('저장해 둔 것이 없어서 첫 단계부터 다시 실행합니다. 이미 끝낸 분류와 모델 호출을 반복하게 됩니다.')}
          />
          <line x1={C2_X + IN_PAD + stepW1 + 2} y1={T_STEP_Y + STEP_H / 2} x2={C2_X + IN_PAD + stepW1 + arrowGap + 2} y2={T_STEP_Y + STEP_H / 2} stroke={MUTED} strokeWidth={1.5} strokeOpacity={0.5} markerEnd="url(#wlArrow)" />
          <Step
            x={C2_X + IN_PAD + stepW1 + arrowGap + 4}
            y={T_STEP_Y}
            w={stepW2}
            label="승인 대기"
            fill="none"
            stroke={MUTED}
            sw={1}
            dash="4 3"
            textFill={MUTED}
            tip={tipProps('아직 이 단계에 오지 못했습니다. 분류부터 다시 거쳐야 하고, 사람에게 승인을 한 번 더 물을 수도 있습니다.')}
          />
          <g {...tipProps('이전 프로세스의 messages와 지금 단계는 메모리에만 있었으므로 새 프로세스에는 남아 있지 않습니다.')}>
            <rect x={C2_X + IN_PAD} y={T_STATE_Y} width={COL_W - IN_PAD * 2} height={T_STATE_H} rx={7} fill="none" stroke={CBAD} strokeWidth={1.5} strokeDasharray="4 3" pointerEvents="all" />
            <text x={C2_X + COL_W / 2} y={T_STATE_Y + 17} textAnchor="middle" className={s.ts} style={{fontWeight: 700, fill: CBAD}}>
              지역 변수와 호출 스택
            </text>
            <TipMark x={C2_X + COL_W / 2} y={T_STATE_Y + 17} text="지역 변수와 호출 스택" size={11.5} bold dy={2.5} />
            <text x={C2_X + COL_W / 2} y={T_STATE_Y + 34} textAnchor="middle" className={s.ts} style={{fill: CBAD}}>
              비어 있음
            </text>
          </g>

          <text x={CX} y={T_NOTE_Y} textAnchor="middle" className={s.ts}>
            메모리에만 있던 단계와 messages가 사라져 처음부터 다시 합니다
          </text>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: 노드와 checkpoint ---------- */}
          <text x={CX} y={B_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            노드로 나누고 끝날 때마다 저장하는 경우
          </text>

          {/* 저장소: 프로세스 밖 */}
          <g {...tipProps('checkpoint 저장소입니다. 노드가 끝날 때마다 그 시점의 state를 프로세스 밖에 남깁니다. 재시작 뒤에도 읽으려면 메모리(InMemorySaver)가 아니라 파일이나 데이터베이스 기반이어야 합니다.')}>
            <rect x={C1_X} y={ST_Y} width={W - C1_X * 2} height={ST_H} rx={9} fill={tint(COK, 10)} stroke={COK} strokeWidth={1.5} pointerEvents="all" />
            <text x={C1_X + IN_PAD} y={ST_Y + 18} className={s.ts} style={{fontWeight: 700, fill: COK}}>
              checkpoint 저장소 (프로세스 밖)
            </text>
            <TipMark x={C1_X + IN_PAD} y={ST_Y + 18} text="checkpoint 저장소 (프로세스 밖)" size={11.5} bold anchor="start" dy={2.5} />
            <text x={C1_X + IN_PAD} y={ST_Y + 37} className={s.ts} style={MONO}>
              #1 prepare 끝: amount = 30000, log = [&apos;prepare&apos;]
            </text>
          </g>

          {/* 재배포 전 */}
          <g {...tipProps('서버 프로세스: 그래프를 실행하는 프로그램입니다. 단계마다 노드로 나뉘어 있고 state는 노드가 끝날 때 저장소로 옮겨집니다.')}>
            <rect x={C1_X} y={B_BOX_Y} width={COL_W} height={B_BOX_H} rx={9} fill="none" stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={C1_X + IN_PAD} y={B_HEAD_Y} className={s.ts} style={{fontWeight: 700}}>
              서버 프로세스 (승인 대기 중)
            </text>
            <TipMark x={C1_X + IN_PAD} y={B_HEAD_Y} text="서버 프로세스 (승인 대기 중)" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          <Step x={C1_X + IN_PAD} y={B_STEP_Y} w={bW1} label="prepare" mono fill={tint(CA, 14)} stroke={CA} tip={tipProps('환불에 필요한 값을 준비하는 노드입니다. 끝나면서 state가 저장소에 저장되었습니다.')} />
          <line x1={C1_X + IN_PAD + bW1 + 2} y1={B_STEP_Y + STEP_H / 2} x2={C1_X + IN_PAD + bW1 + arrowGap + 2} y2={B_STEP_Y + STEP_H / 2} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#wlArrow)" />
          <Step
            x={C1_X + IN_PAD + bW1 + arrowGap + 4}
            y={B_STEP_Y}
            w={bW2}
            label="approve"
            mono
            fill={tint(CBAD, 14)}
            stroke={CBAD}
            sw={2.5}
            tip={tipProps('안에서 interrupt()를 불러 사람의 승인을 기다리며 멈춘 노드입니다.')}
          />

          {/* 저장 화살표 */}
          <g {...tipProps('prepare가 끝나는 순간 state(amount, log)가 저장소에 저장됩니다.')}>
            <line x1={C1_X + IN_PAD + bW1 / 2} y1={B_STEP_Y + STEP_H + 2} x2={C1_X + IN_PAD + bW1 / 2} y2={ST_Y - 2} stroke={COK} strokeWidth={2} markerEnd="url(#wlArrowOk)" />
            <line x1={C1_X + IN_PAD + bW1 / 2} y1={B_STEP_Y + STEP_H + 2} x2={C1_X + IN_PAD + bW1 / 2} y2={ST_Y - 2} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={C1_X + IN_PAD + bW1 / 2 + 8} y={(B_BOX_Y + B_BOX_H + ST_Y) / 2 + 4} className={s.ts} style={{fill: COK, fontWeight: 700}}>
              끝날 때마다 저장
            </text>
            <TipMark x={C1_X + IN_PAD + bW1 / 2 + 8} y={(B_BOX_Y + B_BOX_H + ST_Y) / 2 + 4} text="끝날 때마다 저장" size={11.5} bold anchor="start" dy={2.5} />
          </g>

          {/* 재배포 화살표 */}
          <g {...tipProps('같은 재배포입니다. 프로세스는 끝나지만 저장소에 남긴 state는 그대로 있습니다.')}>
            <line x1={MID_X1} y1={bMidY} x2={MID_X2} y2={bMidY} stroke={CBAD} strokeWidth={2} markerEnd="url(#wlArrowBad)" />
            <rect x={MID_X1 - 2} y={bMidY - 14} width={MID_X2 - MID_X1 + 4} height={28} fill="none" pointerEvents="all" />
            <text x={(MID_X1 + MID_X2) / 2} y={bMidY - 6} textAnchor="middle" className={s.ts} style={{fill: CBAD, fontWeight: 700}}>
              재배포
            </text>
            <TipMark x={(MID_X1 + MID_X2) / 2} y={bMidY - 6} text="재배포" size={11.5} bold dy={2.5} />
          </g>

          {/* 재배포 뒤 */}
          <g {...tipProps('재배포로 새로 뜬 프로세스입니다. 메모리는 비어 있지만 저장소에서 state를 읽어 올 수 있습니다.')}>
            <rect x={C2_X} y={B_BOX_Y} width={COL_W} height={B_BOX_H} rx={9} fill="none" stroke={MUTED} strokeWidth={1.5} pointerEvents="all" />
            <text x={C2_X + IN_PAD} y={B_HEAD_Y} className={s.ts} style={{fontWeight: 700}}>
              새 서버 프로세스
            </text>
            <TipMark x={C2_X + IN_PAD} y={B_HEAD_Y} text="새 서버 프로세스" size={11.5} bold anchor="start" dy={2.5} />
          </g>
          <Step
            x={C2_X + IN_PAD}
            y={B_STEP_Y}
            w={bW1}
            label="prepare"
            mono
            fill="none"
            stroke={MUTED}
            sw={1}
            dash="4 3"
            textFill={MUTED}
            tip={tipProps('prepare는 이미 끝났고 결과가 저장되어 있어서 다시 돌지 않습니다.')}
          />
          <line x1={C2_X + IN_PAD + bW1 + 2} y1={B_STEP_Y + STEP_H / 2} x2={C2_X + IN_PAD + bW1 + arrowGap + 2} y2={B_STEP_Y + STEP_H / 2} stroke={MUTED} strokeWidth={1.5} strokeOpacity={0.5} markerEnd="url(#wlArrow)" />
          <Step
            x={C2_X + IN_PAD + bW1 + arrowGap + 4}
            y={B_STEP_Y}
            w={bW2}
            label="approve"
            mono
            fill={tint(CB, 16)}
            stroke={CB}
            sw={2.5}
            bold
            tip={tipProps('저장된 checkpoint가 가리키는 다음 노드입니다. 재개하면 approve는 노드의 처음부터 다시 실행됩니다.')}
          />
          <text x={C2_X + IN_PAD + bW1 / 2} y={B_TAG_Y} textAnchor="middle" className={s.ts}>
            건너뜀
          </text>
          <text x={C2_X + IN_PAD + bW1 + arrowGap + 4 + bW2 / 2} y={B_TAG_Y} textAnchor="middle" className={s.ts} style={{fill: CB, fontWeight: 700}}>
            여기서 이어 감
          </text>

          {/* 읽어 오기 화살표 */}
          <g {...tipProps('새 프로세스가 같은 thread_id로 저장소에서 마지막 checkpoint를 읽어 옵니다. thread_id는 한 작업의 checkpoint를 묶는 이름입니다.')}>
            <line x1={C2_X + IN_PAD + bW1 + arrowGap + 4 + bW2 / 2} y1={ST_Y - 2} x2={C2_X + IN_PAD + bW1 + arrowGap + 4 + bW2 / 2} y2={B_BOX_Y + B_BOX_H + 2} stroke={COK} strokeWidth={2} markerEnd="url(#wlArrowOk)" />
            <line x1={C2_X + IN_PAD + bW1 + arrowGap + 4 + bW2 / 2} y1={ST_Y - 2} x2={C2_X + IN_PAD + bW1 + arrowGap + 4 + bW2 / 2} y2={B_BOX_Y + B_BOX_H + 2} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
            <text x={C2_X + IN_PAD + bW1 + arrowGap + 4 + bW2 / 2 + 8} y={(B_BOX_Y + B_BOX_H + ST_Y) / 2 + 4} className={s.ts} style={{fill: COK, fontWeight: 700}}>
              읽어 옴
            </text>
            <TipMark x={C2_X + IN_PAD + bW1 + arrowGap + 4 + bW2 / 2 + 8} y={(B_BOX_Y + B_BOX_H + ST_Y) / 2 + 4} text="읽어 옴" size={11.5} bold anchor="start" dy={2.5} />
          </g>

          <text x={CX} y={B_NOTE_Y} textAnchor="middle" className={s.ts}>
            이미 끝낸 prepare는 다시 하지 않고 approve부터 이어 갑니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
