import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 컨테이너가 뜨고 지는 순서를 시간 막대로 보여 주는 정적 그림(가로축은 상대 시간, 눈금 없음).
// 위: Deployment 파드. wait-agent-api(일반 init) → log-shipper(native sidecar) 시작 → ingest-api 시작.
//     파드 삭제 때 ingest-api가 먼저 SIGTERM을 받고, 끝난 뒤 log-shipper가 SIGTERM을 받는다.
// 아래: 재색인 Job 파드. 예전 방식(containers에 나란히)은 reindex가 끝나도 log-shipper가 돌아 파드·Job이 끝나지 않는다.
//       native sidecar는 reindex가 0으로 끝나면 kubelet이 log-shipper를 끝내 Job이 Complete가 된다.

const W = 460;
const H = 384;
const X0 = 120;
const X1 = 446;
const x = (t) => X0 + ((X1 - X0) * t) / 100;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const INIT = 'var(--vc)';
const SIDE = 'var(--vb)';
const APP = 'var(--va)';
const BAD = 'var(--vbad)';
const OK = 'var(--vok)';

function Row({y, name, kind, tip, tipProps}) {
  return (
    <g {...tipProps(tip)}>
      <rect x={4} y={y - 11} width={X0 - 10} height={22} fill="none" pointerEvents="all" />
      <text x={8} y={y + 1} className={s.ts} style={{fontSize: 10.5, fontWeight: 600}}>
        {name}
      </text>
      <TipMark x={8} y={y + 1} text={name} size={10.5} bold anchor="start" dy={3} />
      <text x={8} y={y + 12} className={s.ts} style={{fontSize: 9}}>
        {kind}
      </text>
    </g>
  );
}

function Bar({t0, t1, y, color, label, tip, tipProps, open, dashed}) {
  const w = x(t1) - x(t0);
  return (
    <g {...tipProps(tip)}>
      <rect
        x={x(t0)}
        y={y - 7}
        width={w}
        height={14}
        rx={3}
        fill={tint(color, 24)}
        stroke={color}
        strokeWidth={1.1}
        strokeDasharray={dashed ? '4 2' : undefined}
        pointerEvents="all"
      />
      {open ? <path d={`M${x(t1) - 1} ${y - 7} l8 7 l-8 7`} fill="none" stroke={color} strokeWidth={1.4} /> : null}
      {label ? (
        <text x={x(t0) + w / 2} y={y + 3.5} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
          {label}
        </text>
      ) : null}
    </g>
  );
}

export default function MultiContainerLifecycle() {
  const {tipProps, tipLayer} = useSvgTip();
  const A = {top: 30, r1: 52, r2: 82, r3: 112};
  const B = {top: 172, h1: 198, a1: 224, a2: 254, h2: 296, b1: 322, b2: 352};
  return (
    <Viz
      title="컨테이너가 뜨고 지는 순서: native sidecar와 Job"
      caption="위: ingest-api 파드. 일반 init 컨테이너가 끝나면 사이드카가 시작되고, 사이드카가 시작되었다고 보이면 앱이 뜹니다. 파드를 지울 때는 앱이 먼저 끝나고 그다음 사이드카가 끝납니다. 아래: 재색인 Job 파드. 예전 방식은 log-shipper가 계속 돌아 Job이 끝나지 않고, native sidecar는 reindex가 끝나면 log-shipper도 끝나 Job이 Complete가 됩니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위쪽 ingest-api 파드: wait-agent-api가 먼저 돌고 끝나면 log-shipper가 시작되고 곧이어 ingest-api가 시작된다. 파드 삭제 때 ingest-api가 먼저 끝나고 그 뒤 log-shipper가 끝난다. 아래쪽 재색인 Job: 예전 방식에서는 reindex가 끝난 뒤에도 log-shipper가 계속 돌아 Job이 Running에 머문다. native sidecar에서는 reindex가 끝나면 log-shipper가 종료되어 Job이 Complete가 된다."
        >
          <defs>
            <marker id="mclArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 위: Deployment 파드 */}
          <text x={8} y={A.top - 10} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
            ingest-api 파드 (Deployment)
          </text>
          <rect x={X0} y={A.top} width={X1 - X0} height={A.r3 - A.top + 16} fill={tint(MUTED, 4)} stroke={LINE} strokeWidth={0.6} />
          <Row y={A.r1} name="wait-agent-api" kind="initContainers · 일반" tipProps={tipProps} tip="일반 init 컨테이너. 종료 코드 0으로 끝나야 다음 컨테이너가 시작됩니다." />
          <Row y={A.r2} name="log-shipper" kind="initContainers · Always" tipProps={tipProps} tip="native sidecar. initContainers에 있지만 restartPolicy: Always라 끝나지 않고 파드가 사는 내내 돕니다." />
          <Row y={A.r3} name="ingest-api" kind="containers" tipProps={tipProps} tip="앱 컨테이너. 앞의 init 컨테이너가 끝나고 사이드카가 시작된 뒤에 뜹니다." />
          <Bar t0={0} t1={30} y={A.r1} color={INIT} label="agent-api 기다림" tipProps={tipProps} tip="wait-agent-api: agent-api가 응답할 때까지 돌다가 0으로 끝납니다. 이 동안 STATUS는 Init:0/2입니다." />
          <Bar t0={30} t1={90} y={A.r2} color={SIDE} label="로그 파일 읽어 보내기" tipProps={tipProps} tip="log-shipper: wait-agent-api가 끝나면 시작합니다. 시작되었다(started)고 보이는 순간 kubelet이 다음 컨테이너로 넘어갑니다. startupProbe를 달면 그 probe가 성공할 때까지 넘어가지 않습니다." />
          <Bar t0={33} t1={84} y={A.r3} color={APP} label="요청 처리" tipProps={tipProps} tip="ingest-api: 사이드카가 시작된 뒤 뜹니다. READY는 사이드카까지 세어 2/2로 보입니다." />
          <g {...tipProps('파드 삭제: kubelet이 먼저 앱 컨테이너 ingest-api에 SIGTERM을 보냅니다. 사이드카는 아직 계속 돕니다.')}>
            <line x1={x(78)} y1={A.top + 2} x2={x(78)} y2={A.r3 + 14} stroke={BAD} strokeWidth={1.2} strokeDasharray="3 3" />
            <rect x={x(78) - 6} y={A.top} width={12} height={A.r3 - A.top + 16} fill="none" pointerEvents="all" />
            <text x={x(78) - 4} y={A.top + 12} textAnchor="end" className={s.ts} style={{fontSize: 9.5, fill: BAD, fontWeight: 600}}>
              삭제 SIGTERM
            </text>
          </g>
          <g {...tipProps('ingest-api가 완전히 끝난 뒤에 log-shipper가 SIGTERM을 받습니다. 사이드카가 여럿이면 적힌 순서의 반대로 끝냅니다. 그 사이 앱이 마지막에 쓴 로그를 보낼 수 있습니다.')}>
            <path d={`M${x(84)} ${A.r3 - 7} L${x(88)} ${A.r2 + 8}`} fill="none" stroke={MUTED} strokeWidth={1.2} markerEnd="url(#mclArrow)" />
            <rect x={x(84) - 4} y={A.r2} width={x(90) - x(84) + 8} height={A.r3 - A.r2} fill="none" pointerEvents="all" />
          </g>

          {/* 아래: Job 파드 */}
          <text x={8} y={B.top} className={s.t} style={{fontWeight: 600, fontSize: 12}}>
            재색인 Job 파드
          </text>
          <text x={8} y={B.h1} className={s.ts} style={{fontSize: 10.5, fontWeight: 600, fill: BAD}}>
            예전 방식: containers에 나란히
          </text>
          <rect x={X0} y={B.h1 + 8} width={X1 - X0} height={B.a2 - B.h1 + 10} fill={tint(MUTED, 4)} stroke={LINE} strokeWidth={0.6} />
          <Row y={B.a1} name="reindex" kind="containers" tipProps={tipProps} tip="재색인 컨테이너. 일을 마치면 종료 코드 0으로 끝납니다." />
          <Row y={B.a2} name="log-shipper" kind="containers" tipProps={tipProps} tip="containers에 둔 예전 방식의 사이드카. 쿠버네티스에게는 평범한 앱 컨테이너입니다." />
          <Bar t0={0} t1={40} y={B.a1} color={APP} label="재색인" tipProps={tipProps} tip="reindex: 40분 만에 0으로 끝났습니다. 할 일은 다 했습니다." />
          <Bar t0={0} t1={92} y={B.a2} color={BAD} label="계속 돎" open tipProps={tipProps} tip="log-shipper: reindex가 끝나도 아무도 끝내라고 하지 않아 계속 돕니다. 파드의 컨테이너가 하나라도 돌면 파드는 Running이고, Job의 COMPLETIONS는 0/1에 머뭅니다. activeDeadlineSeconds가 있으면 그 시간에 Failed가 됩니다." />
          <g {...tipProps('Job: 파드가 끝나지 않아 Running, COMPLETIONS 0/1. 일은 끝났지만 끝났다고 기록되지 않습니다.')}>
            <rect x={x(44)} y={B.a1 - 9} width={x(92) - x(44)} height={18} fill="none" pointerEvents="all" />
            <text x={x(68)} y={B.a1 + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: BAD, fontWeight: 600}}>
              Job 0/1, 끝나지 않음
            </text>
          </g>

          <text x={8} y={B.h2} className={s.ts} style={{fontSize: 10.5, fontWeight: 600, fill: OK}}>
            native sidecar: initContainers + restartPolicy: Always
          </text>
          <rect x={X0} y={B.h2 + 8} width={X1 - X0} height={B.b2 - B.h2 + 10} fill={tint(MUTED, 4)} stroke={LINE} strokeWidth={0.6} />
          <Row y={B.b1} name="log-shipper" kind="initContainers · Always" tipProps={tipProps} tip="native sidecar로 옮긴 log-shipper. 먼저 시작하고, 주 컨테이너가 끝나면 kubelet이 끝냅니다." />
          <Row y={B.b2} name="reindex" kind="containers" tipProps={tipProps} tip="재색인 컨테이너. Job은 containers의 주 컨테이너만 보고 파드가 끝났는지 판단합니다." />
          <Bar t0={0} t1={44} y={B.b1} color={SIDE} label="로그 보내기" tipProps={tipProps} tip="log-shipper: reindex보다 먼저 시작해 재색인 로그를 처음부터 보냅니다. reindex가 끝나면 SIGTERM을 받아 남은 로그를 보내고 끝납니다." />
          <Bar t0={3} t1={40} y={B.b2} color={APP} label="재색인" tipProps={tipProps} tip="reindex: 0으로 끝납니다. 이 순간 kubelet이 사이드카 종료를 시작합니다." />
          <g {...tipProps('reindex가 0으로 끝나고 log-shipper까지 내려가면 파드는 Completed, Job은 Complete(COMPLETIONS 1/1)가 됩니다.')}>
            <rect x={x(48)} y={B.b1 - 9} width={x(92) - x(48)} height={18} fill="none" pointerEvents="all" />
            <text x={x(70)} y={B.b1 + 4} textAnchor="middle" className={s.ts} style={{fontSize: 10, fill: OK, fontWeight: 600}}>
              Job Complete 1/1
            </text>
          </g>

          <line x1={X0} y1={H - 8} x2={X1} y2={H - 8} stroke={MUTED} markerEnd="url(#mclArrow)" />
          <text x={X0 - 8} y={H - 4} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
            시간
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
