import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 사용자와 말하는 쪽이 누구인지로 두 패턴을 비교하는 정적 그림.
//   위: 하위 에이전트를 도구로 부르는 방식(orchestrator-worker). 사용자는 끝까지 주 에이전트하고만 말하고, 하위 에이전트는 결과를 주 에이전트에 돌려준다.
//   아래: handoff. 접수 에이전트가 제어권을 넘기면 그 뒤로 전문 에이전트가 사용자와 직접 말한다.
// 번호는 일어나는 순서. 색: 사용자 쪽 말(질문) 파랑(--va), 결과·답 초록(--vok), 일 맡김 주황(--vb), 제어권 이전 보라(--vc).
// 좌표: viewBox 460 x 334. 위 패널 y 0~156, 구분선 y 164, 아래 패널 y 172부터.

const W = 460;
const H = 334;
const CX = W / 2;

const BASE = 'var(--ifm-font-color-base)';
const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const CA = 'var(--va)';
const CB = 'var(--vb)';
const CC = 'var(--vc)';
const COK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

// 열
const U_X = 16;
const U_W = 72;
const M_X = 136;
const M_W = 100;
const R_X = 316;
const R_W = 128;
const BOX_H = 44;

// 위 패널
const T_TITLE_Y = 18;
const T_CY = 76; // 사용자·주 에이전트의 가운데 y
const W1_CY = 52;
const W2_CY = 104;
const T_NOTE_Y = 148;
const DIV_Y = 164;

// 아래 패널
const B_TITLE_Y = 192;
const B_CY = 240;
const B_ROUTE_Y = 292; // 사용자와 전문 에이전트를 잇는 아래쪽 선
const B_NOTE_Y = 326;

const ARROW_ID = {a: 'mchArrowA', b: 'mchArrowB', c: 'mchArrowC', ok: 'mchArrowOk', m: 'mchArrowM'};
const COLOR = {a: CA, b: CB, c: CC, ok: COK, m: MUTED};

function Marker({id, color}) {
  return (
    <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 1 L10 5 L0 9 z" fill={color} />
    </marker>
  );
}

// 순서 번호 동그라미
function Badge({x, y, n, color}) {
  return (
    <g pointerEvents="none">
      <circle cx={x} cy={y} r={8} fill={SURF} stroke={color} strokeWidth={1.5} />
      <text x={x} y={y + 4} textAnchor="middle" style={{fontSize: 11, fontWeight: 700, fill: color}}>
        {n}
      </text>
    </g>
  );
}

function Agent({x, cy, w, label, sub, fill, stroke, sw = 1.5, dash, opacity = 1, tip}) {
  const y = cy - BOX_H / 2;
  return (
    <g opacity={opacity} {...tip}>
      <rect x={x} y={y} width={w} height={BOX_H} rx={8} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} pointerEvents="all" />
      <text x={x + w / 2} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
        {label}
      </text>
      <TipMark x={x + w / 2} y={y + 19} text={label} bold dy={3} />
      <text x={x + w / 2} y={y + 35} textAnchor="middle" className={s.ts}>
        {sub}
      </text>
    </g>
  );
}

// 화살표 하나: 눈에 보이는 선 + 얇아서 잡기 어려우니 굵은 투명 선
function Arrow({x1, y1, x2, y2, kind, tip, sw = 2, dash}) {
  return (
    <g {...tip}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={COLOR[kind]} strokeWidth={sw} strokeDasharray={dash} markerEnd={`url(#${ARROW_ID[kind]})`} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
    </g>
  );
}

export default function MultiAgentControlHandoff() {
  const {tipProps, tipLayer} = useSvgTip();
  const uR = U_X + U_W;
  const mR = M_X + M_W;
  const midGap = (uR + M_X) / 2;
  const rL = R_X;
  const midWork = (mR + rL) / 2;

  return (
    <Viz
      title="사용자와 말하는 쪽이 어디인가"
      caption="번호는 일어나는 순서입니다. 위: 하위 에이전트를 도구로 부르면 하위 에이전트는 결과만 주 에이전트에 돌려주고, 사용자는 처음부터 끝까지 주 에이전트와 말합니다. 아래: handoff에서는 접수 에이전트가 제어권을 넘기고, 그 뒤로는 전문 에이전트가 사용자와 직접 말합니다. 에이전트 이름은 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 사용자가 주 에이전트에 질문하고, 주 에이전트가 하위 에이전트 둘에 일을 맡기고, 하위 에이전트가 결과를 주 에이전트에 돌려주고, 주 에이전트가 사용자에게 최종 답을 하는 순서이다. 아래 그림은 사용자가 접수 에이전트에 문의하고, 접수 에이전트가 결제 전문 에이전트에 제어권을 넘기고, 그 뒤로 결제 전문 에이전트가 사용자와 직접 대화하는 순서이다."
        >
          <defs>
            <Marker id={ARROW_ID.a} color={CA} />
            <Marker id={ARROW_ID.b} color={CB} />
            <Marker id={ARROW_ID.c} color={CC} />
            <Marker id={ARROW_ID.ok} color={COK} />
            <Marker id={ARROW_ID.m} color={MUTED} />
          </defs>

          {/* ---------- 위 패널: 하위 에이전트를 도구로 부름 ---------- */}
          <text x={CX} y={T_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            하위 에이전트를 도구로 부를 때 (orchestrator-worker)
          </text>

          <Agent
            x={U_X}
            cy={T_CY}
            w={U_W}
            label="사용자"
            sub="질문하는 쪽"
            fill={tint(MUTED, 10)}
            stroke={MUTED}
            tip={tipProps('질문을 보내고 답을 받는 사람입니다. 이 방식에서는 처음부터 끝까지 주 에이전트하고만 말합니다.')}
          />
          <Agent
            x={M_X}
            cy={T_CY}
            w={M_W}
            label="주 에이전트"
            sub="최종 답을 책임짐"
            fill={tint(CA, 14)}
            stroke={CA}
            sw={2.5}
            tip={tipProps('일을 쪼개 하위 에이전트에 맡기고, 돌아온 결과를 합쳐 사용자에게 답하는 에이전트입니다. 모든 호출이 이 에이전트를 거칩니다.')}
          />
          <Agent
            x={R_X}
            cy={W1_CY}
            w={R_W}
            label="하위 에이전트 A"
            sub="도구처럼 불림"
            fill={tint(CB, 12)}
            stroke={CB}
            tip={tipProps('주 에이전트가 도구처럼 부르는 에이전트입니다. 자기 context에서 일하고 결과만 돌려주며, 사용자에게 직접 말하지 않습니다.')}
          />
          <Agent
            x={R_X}
            cy={W2_CY}
            w={R_W}
            label="하위 에이전트 B"
            sub="도구처럼 불림"
            fill={tint(CB, 12)}
            stroke={CB}
            tip={tipProps('A와 같은 역할로, 다른 일을 맡은 하위 에이전트입니다. 두 하위 에이전트는 동시에 일할 수 있습니다.')}
          />

          {/* 사용자 <-> 주 에이전트 */}
          <Arrow x1={uR + 2} y1={T_CY - 9} x2={M_X - 2} y2={T_CY - 9} kind="a" tip={tipProps('사용자가 질문을 보냅니다.')} />
          <Arrow x1={M_X - 2} y1={T_CY + 9} x2={uR + 2} y2={T_CY + 9} kind="ok" tip={tipProps('주 에이전트가 하위 에이전트의 결과를 합쳐 사용자에게 최종 답을 돌려줍니다.')} />
          <Badge x={midGap} y={T_CY - 9} n="1" color={CA} />
          <Badge x={midGap} y={T_CY + 9} n="4" color={COK} />

          {/* 주 에이전트 <-> 하위 에이전트 */}
          {[W1_CY, W2_CY].map((wy, i) => {
            const sx = mR + 2;
            const ex = rL - 2;
            const name = i === 0 ? 'A' : 'B';
            // 주 에이전트 쪽 끝점이 겹치지 않게 위에서부터 A 위임, A 요약, B 위임, B 요약 순으로 놓는다.
            const outY0 = T_CY + (i === 0 ? -14 : 4);
            const outY1 = wy - 8;
            const backY0 = wy + 8;
            const backY1 = T_CY + (i === 0 ? -4 : 14);
            const along = (x0, y0, x1, y1, f) => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f];
            const [b2x, b2y] = along(sx, outY0, ex, outY1, 0.2);
            const [b3x, b3y] = along(ex, backY0, sx, backY1, 0.2);
            return (
              <g key={`w-${name}`}>
                <Arrow x1={sx} y1={outY0} x2={ex} y2={outY1} kind="b" tip={tipProps(`주 에이전트가 하위 에이전트 ${name}에 맡길 일을 위임 메시지로 보냅니다.`)} />
                <Arrow x1={ex} y1={backY0} x2={sx} y2={backY1} kind="ok" tip={tipProps(`하위 에이전트 ${name}가 일을 마치고 짧은 요약을 주 에이전트에 돌려줍니다.`)} />
                {i === 0 ? (
                  <>
                    <Badge x={b2x} y={b2y} n="2" color={CB} />
                    <Badge x={b3x} y={b3y} n="3" color={COK} />
                  </>
                ) : null}
              </g>
            );
          })}

          <text x={CX} y={T_NOTE_Y} textAnchor="middle" className={s.ts}>
            하위 에이전트의 결과는 주 에이전트를 거쳐서만 사용자에게 갑니다
          </text>

          <line x1={16} y1={DIV_Y} x2={W - 16} y2={DIV_Y} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래 패널: handoff ---------- */}
          <text x={CX} y={B_TITLE_Y} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
            제어권을 넘길 때 (handoff)
          </text>

          <Agent
            x={U_X}
            cy={B_CY}
            w={U_W}
            label="사용자"
            sub="질문하는 쪽"
            fill={tint(MUTED, 10)}
            stroke={MUTED}
            tip={tipProps('처음에는 접수 에이전트와, 제어권이 넘어간 뒤에는 결제 전문 에이전트와 직접 말하는 사람입니다.')}
          />
          <Agent
            x={M_X}
            cy={B_CY}
            w={M_W}
            label="접수 에이전트"
            sub="넘기고 멈춤"
            fill="none"
            stroke={MUTED}
            sw={1.5}
            dash="4 3"
            opacity={0.8}
            tip={tipProps('문의를 받아 어느 전문 에이전트에 맡길지 정하는 에이전트입니다. 제어권을 넘긴 뒤에는 멈춥니다.')}
          />
          <Agent
            x={R_X}
            cy={B_CY}
            w={R_W}
            label="결제 전문 에이전트"
            sub="이어서 직접 답함"
            fill={tint(CC, 14)}
            stroke={CC}
            sw={2.5}
            tip={tipProps('제어권을 받아 사용자와 직접 대화하는 전문 에이전트입니다. 기본으로 앞 대화를 모두 보고 시작합니다.')}
          />

          <Arrow x1={uR + 2} y1={B_CY} x2={M_X - 2} y2={B_CY} kind="a" tip={tipProps('사용자가 접수 에이전트에 문의를 보냅니다.')} />
          <Badge x={midGap} y={B_CY} n="1" color={CA} />
          <Arrow x1={mR + 2} y1={B_CY} x2={rL - 2} y2={B_CY} kind="c" sw={2.5} tip={tipProps('접수 에이전트가 제어권을 넘깁니다. 모델에게는 transfer_to_<에이전트 이름> 같은 도구로 보이고, 모델이 이 도구를 부르면 받은 에이전트가 이어서 응답합니다.')} />
          <Badge x={midWork} y={B_CY} n="2" color={CC} />

          {/* 사용자 <-> 전문 에이전트: 접수 에이전트를 거치지 않고 직접 */}
          <g {...tipProps('제어권이 넘어간 뒤에는 사용자와 결제 전문 에이전트가 접수 에이전트를 거치지 않고 직접 주고받습니다.')}>
            <path
              d={`M${U_X + U_W / 2} ${B_CY + BOX_H / 2 + 2} V${B_ROUTE_Y} H${R_X + R_W / 2} V${B_CY + BOX_H / 2 + 3}`}
              fill="none"
              stroke={CC}
              strokeWidth={2.5}
              strokeLinejoin="round"
              markerEnd={`url(#${ARROW_ID.c})`}
            />
            <path
              d={`M${U_X + U_W / 2} ${B_CY + BOX_H / 2 + 2} V${B_ROUTE_Y} H${R_X + R_W / 2} V${B_CY + BOX_H / 2 + 3}`}
              fill="none"
              stroke="transparent"
              strokeWidth={12}
              pointerEvents="stroke"
            />
          </g>
          <path d={`M${U_X + U_W / 2} ${B_CY + BOX_H / 2 + 4} L${U_X + U_W / 2 - 4} ${B_CY + BOX_H / 2 + 12} L${U_X + U_W / 2 + 4} ${B_CY + BOX_H / 2 + 12} Z`} fill={CC} pointerEvents="none" />
          <rect x={CX - 94} y={B_ROUTE_Y - 10} width={188} height={20} fill={SURF} pointerEvents="none" />
          <Badge x={CX - 82} y={B_ROUTE_Y} n="3" color={CC} />
          <text x={CX - 68} y={B_ROUTE_Y + 4} className={s.ts} style={{fill: CC, fontWeight: 700}} pointerEvents="none">
            이후 대화는 직접
          </text>

          <text x={CX} y={B_NOTE_Y} textAnchor="middle" className={s.ts}>
            넘긴 뒤에는 전문 에이전트가 사용자와 직접 말합니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
