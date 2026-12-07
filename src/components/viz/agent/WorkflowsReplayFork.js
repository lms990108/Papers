import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 이미 끝난 실행의 checkpoint 목록에서 approve 직전 지점으로 돌아가 replay 할 때와 fork 할 때를 나란히 보여 주는 정적 그림.
//   원래 thread: prepare 끝 -> approve 끝 -> pay 끝
//   replay: 그 지점 뒤의 노드(approve)를 다시 실행하고 interrupt도 다시 걸린다.
//   fork: 그 지점에서 값(amount 30000 -> 5000)을 바꿔 새 갈래를 만든다. 원래 기록은 그대로 남는다.
// 색: 되돌아갈 지점 초록(--vok), 다시 실행하는 노드 주황(--vb), 멈춤 빨강(--vbad), 바꾼 값 보라(--vc), 원래 기록 파랑(--va).
// 좌표: viewBox 460 x 272. 원래 thread y 0~70, replay y 96~150, fork y 176~232.

const W = 460;
const H = 272;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const COK = 'var(--vok)';
const CBAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const BOX_H = 40;

// 원래 thread: 상자 셋
const A_Y = 26;
const A_W = 124;
const A_X = [16, 160, 304];
// 갈래: 상자 둘
const BR_X = [44, 254];
const BR_W = 190;
const BR_TITLE_DY = 18; // 제목 baseline에서 상자 위쪽까지
const B_Y = 110;
const C_Y = 190;
const TRUNK_X = 30; // c1에서 내려오는 세로선
const NOTE_Y = 258;

function Card({x, y, w, label, sub, fill, stroke, sw = 1.5, dash, textFill = BASE, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={y} width={w} height={BOX_H} rx={7} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={y + 17} textAnchor="middle" className={s.t} style={{fill: textFill, fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + 17} text={label} bold dy={3} />
      <text x={x + w / 2} y={y + 32} textAnchor="middle" className={s.ts}>
        {sub}
      </text>
    </g>
  );
}

export default function WorkflowsReplayFork() {
  const {tipProps, tipLayer} = useSvgTip();
  const midA = A_Y + BOX_H / 2;
  const midB = B_Y + BOX_H / 2;
  const midC = C_Y + BOX_H / 2;
  const gap = BR_X[1] - (BR_X[0] + BR_W);

  return (
    <Viz
      title="과거 checkpoint로 돌아가 replay할 때와 fork할 때"
      caption="위는 이미 끝난 실행이 남긴 checkpoint입니다. 초록 테두리가 approve 직전 지점이고, 여기서 두 갈래로 다시 시작합니다. replay는 그 지점 뒤의 노드를 그대로 다시 실행하고 interrupt도 다시 걸립니다. fork는 그 지점에서 값을 바꿔 새 갈래를 만들고, 원래 기록은 그대로 남습니다. 금액은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽은 이미 끝난 실행의 checkpoint인 prepare 끝, approve 끝, pay 끝이다. prepare 끝이 approve 직전 지점이다. 이 지점에서 replay는 approve를 다시 실행하고 interrupt가 다시 걸려 새 승인을 기다린다. fork는 amount를 30000에서 5000으로 바꿔 새 갈래를 만들고 approve가 5000원 환불 승인 질문을 한다. 원래 기록은 그대로 남는다."
        >
          <defs>
            <marker id="wrfArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
            <marker id="wrfArrowOk" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={COK} />
            </marker>
          </defs>

          {/* ---------- 원래 thread ---------- */}
          <text x={16} y={16} className={s.t} style={{fontWeight: 700}}>
            원래 thread (이미 끝난 실행)
          </text>
          <line x1={A_X[0] + A_W + 2} y1={midA} x2={A_X[1] - 2} y2={midA} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#wrfArrow)" />
          <line x1={A_X[1] + A_W + 2} y1={midA} x2={A_X[2] - 2} y2={midA} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#wrfArrow)" />
          <Card
            x={A_X[0]}
            y={A_Y}
            w={A_W}
            label="prepare 끝"
            sub="다음 노드: approve"
            fill={tint(COK, 14)}
            stroke={COK}
            sw={3}
            tip={tipProps('approve 직전 checkpoint입니다. prepare가 끝난 뒤에 저장된 기록이고, 다음에 실행할 노드가 approve입니다. replay와 fork가 모두 여기서 출발합니다.')}
          />
          <Card
            x={A_X[1]}
            y={A_Y}
            w={A_W}
            label="approve 끝"
            sub="승인 받음"
            fill={tint(CA, 12)}
            stroke={CA}
            tip={tipProps('approve가 끝난 뒤의 checkpoint입니다. 원래 실행에서는 사람이 승인해서 이 기록이 쌓였습니다.')}
          />
          <Card
            x={A_X[2]}
            y={A_Y}
            w={A_W}
            label="pay 끝"
            sub="마지막 checkpoint"
            fill={tint(CA, 12)}
            stroke={CA}
            tip={tipProps('pay까지 끝난 마지막 checkpoint입니다. 여기서 replay하면 다시 돌 노드가 없어서 아무 일도 일어나지 않습니다.')}
          />
          <g {...tipProps('되돌아갈 지점입니다. 이 checkpoint에서 시작하는 새 실행은 prepare를 다시 돌지 않습니다.')}>
            <rect x={TRUNK_X + 8} y={A_Y + BOX_H + 6} width={72} height={16} fill="none" pointerEvents="all" />
            <text x={TRUNK_X + 10} y={A_Y + BOX_H + 18} className={s.ts} style={{fill: COK, fontWeight: 700}}>
              되돌아갈 지점
            </text>
            <TipMark x={TRUNK_X + 10} y={A_Y + BOX_H + 18} text="되돌아갈 지점" size={11.5} bold anchor="start" dy={2.5} />
          </g>

          {/* c1에서 내려오는 세로선과 두 갈래로 꺾이는 화살표 */}
          <line x1={TRUNK_X} y1={A_Y + BOX_H} x2={TRUNK_X} y2={midC} stroke={COK} strokeWidth={2} />
          <line x1={TRUNK_X} y1={midB} x2={BR_X[0] - 2} y2={midB} stroke={COK} strokeWidth={2} markerEnd="url(#wrfArrowOk)" />
          <line x1={TRUNK_X} y1={midC} x2={BR_X[0] - 2} y2={midC} stroke={COK} strokeWidth={2} markerEnd="url(#wrfArrowOk)" />

          {/* ---------- replay ---------- */}
          <g {...tipProps('replay: 과거 checkpoint 뒤의 노드를 다시 실행합니다. 그 앞의 노드(prepare)는 저장된 결과를 쓰고 다시 돌지 않습니다.')}>
            <rect x={BR_X[0]} y={B_Y - BR_TITLE_DY} width={W - BR_X[0] - 16} height={16} fill="none" pointerEvents="all" />
            <text x={BR_X[0]} y={B_Y - 6} className={s.t} style={{fontWeight: 700}}>
              replay
            </text>
            <TipMark x={BR_X[0]} y={B_Y - 6} text="replay" bold anchor="start" />
            <text x={BR_X[0] + 46} y={B_Y - 6} className={s.ts}>
              그 지점 뒤의 노드만 그대로 다시 실행
            </text>
          </g>
          <line x1={BR_X[0] + BR_W + 2} y1={midB} x2={BR_X[1] - 2} y2={midB} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#wrfArrow)" />
          <Card
            x={BR_X[0]}
            y={B_Y}
            w={BR_W}
            label="approve 다시 실행"
            sub="노드의 처음부터 돎"
            fill={tint(CB, 16)}
            stroke={CB}
            sw={2.5}
            tip={tipProps('approve가 노드의 처음부터 다시 실행됩니다. LLM을 부르는 노드라면 다시 부르므로 결과가 달라질 수 있습니다.')}
          />
          <Card
            x={BR_X[1]}
            y={B_Y}
            w={BR_W}
            label="interrupt 다시 걸림"
            sub="새 승인을 기다림"
            fill={tint(CBAD, 14)}
            stroke={CBAD}
            sw={2.5}
            tip={tipProps('approve 안의 interrupt()도 다시 걸려서 사람에게 승인을 다시 묻고 멈춥니다.')}
          />

          {/* ---------- fork ---------- */}
          <g {...tipProps('fork: 과거 checkpoint에서 값을 바꿔 새 갈래를 만듭니다. 원래 thread를 되감는 것이 아니라 기록을 새로 갈라 냅니다.')}>
            <rect x={BR_X[0]} y={C_Y - BR_TITLE_DY} width={W - BR_X[0] - 16} height={16} fill="none" pointerEvents="all" />
            <text x={BR_X[0]} y={C_Y - 6} className={s.t} style={{fontWeight: 700}}>
              fork
            </text>
            <TipMark x={BR_X[0]} y={C_Y - 6} text="fork" bold anchor="start" />
            <text x={BR_X[0] + 34} y={C_Y - 6} className={s.ts}>
              그 지점에서 값을 바꿔 새 갈래 만들기
            </text>
          </g>
          <line x1={BR_X[0] + BR_W + 2} y1={midC} x2={BR_X[1] - 2} y2={midC} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#wrfArrow)" />
          <Card
            x={BR_X[0]}
            y={C_Y}
            w={BR_W}
            label="값을 바꿈"
            sub="amount 30000 → 5000"
            fill={tint(CC, 16)}
            stroke={CC}
            sw={2.5}
            tip={tipProps('과거 시점의 state 값을 바꿉니다. 여기서는 amount를 30000에서 5000으로 바꿨습니다. 이 값을 바꿔도 원래 thread의 기록은 바뀌지 않습니다.')}
          />
          <Card
            x={BR_X[1]}
            y={C_Y}
            w={BR_W}
            label="approve 실행"
            sub={'"5000원 환불 승인?"'}
            fill={tint(CB, 16)}
            stroke={CB}
            sw={2.5}
            tip={tipProps('바뀐 amount로 approve가 실행되어 질문이 "5000원 환불 승인?"으로 나옵니다.')}
          />

          <g {...tipProps('fork는 기록을 새로 갈라 낼 뿐이라서 위쪽 원래 thread의 checkpoint는 그대로 남아 있습니다.')}>
            <rect x={CX - 150} y={NOTE_Y - 14} width={300} height={20} fill="none" pointerEvents="all" />
            <text x={CX} y={NOTE_Y} textAnchor="middle" className={s.ts}>
              fork 뒤에도 위쪽 원래 기록은 그대로 남습니다
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
