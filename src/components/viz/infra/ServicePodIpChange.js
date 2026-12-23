import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// ingest-api가 agent-api를 파드 IP로 부를 때(위)와 Service 이름으로 부를 때(아래)를 비교하는 정적 그림.
// 위: 설정에 적어 둔 IP의 파드는 재배포로 지워졌고, 새 파드는 다른 IP를 받아 요청이 전달되지 않는다.
// 아래: 고정 이름과 ClusterIP를 가진 Service가 EndpointSlice의 현재 파드 IP 목록 중 하나로 요청을 넘긴다.
// 색: 호출하는 쪽 파랑(--va), 지워진 파드 빨강(--vbad), 지금 있는 파드 초록(--vok), Service 보라(--vc).

const W = 460;
const H = 346;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CALL_X = 10;
const CALL_W = 104;
const POD_X = 330;
const POD_W = 120;
const BOX_H = 46;

function Box({x, y, w, h = BOX_H, title, sub, color, faded = false, dashed = false, tip}) {
  const cx = x + w / 2;
  return (
    <g {...tip} opacity={faded ? 0.5 : 1}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={7}
        fill={tint(color, 14)}
        stroke={color}
        strokeWidth={1.5}
        strokeDasharray={dashed ? '4 3' : undefined}
        pointerEvents="all"
      />
      <text x={cx} y={y + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
        {title}
      </text>
      <TipMark x={cx} y={y + 19} text={title} size={12} bold dy={3} />
      {sub ? (
        <text x={cx} y={y + 36} textAnchor="middle" className={s.ts}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function Arrow({x1, y1, x2, y2, color = MUTED, dashed = false}) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 8 * Math.cos(a);
  const hy = y2 - 8 * Math.sin(a);
  const p1 = `${hx - 4 * Math.sin(a)},${hy + 4 * Math.cos(a)}`;
  const p2 = `${hx + 4 * Math.sin(a)},${hy - 4 * Math.cos(a)}`;
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={hx} y2={hy} stroke={color} strokeWidth={1.6} strokeDasharray={dashed ? '5 4' : undefined} />
      <polygon points={`${x2},${y2} ${p1} ${p2}`} fill={color} />
    </g>
  );
}

export default function ServicePodIpChange() {
  const {tipProps, tipLayer} = useSvgTip();

  // 위 패널
  const T1 = 20;
  const callY1 = 58;
  const oldY = 36;
  const newY = 100;
  // 아래 패널
  const DIV = 166;
  const T2 = 190;
  const callY2 = 240;
  const svcX = 150;
  const svcW = 146;
  const svcY = 222;
  const svcH = 62;
  const pA = 208;
  const pB = 268;

  return (
    <Viz
      title="agent-api를 파드 IP로 부를 때와 Service 이름으로 부를 때"
      caption="위: 설정에 파드 IP를 적어 두면 agent-api가 재배포될 때 그 파드는 지워지고 새 파드는 다른 IP를 받아서 요청이 전달되지 않습니다. 아래: Service agent-api는 이름과 ClusterIP가 바뀌지 않고, 지금 떠 있는 파드의 IP 목록(EndpointSlice)을 따라가며 그중 하나로 요청을 넘깁니다. IP는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위 그림은 ingest-api가 IP 10.244.1.17로 agent-api를 부르는데 그 파드는 지워졌고 새 파드는 10.244.2.31이라 연결이 실패하는 모습이다. 아래 그림은 ingest-api가 agent-api라는 이름으로 Service를 부르고, Service가 현재 파드 두 개 중 하나로 요청을 넘기는 모습이다."
        >
          {/* ---------- 위: IP로 부를 때 ---------- */}
          <text x={10} y={T1} className={s.t} style={{fontWeight: 700}}>
            파드 IP를 설정에 적어 둘 때
          </text>
          <Box
            x={CALL_X}
            y={callY1 - BOX_H / 2 + 8}
            w={CALL_W}
            title="ingest-api"
            sub="호출하는 파드"
            color="var(--va)"
            tip={tipProps('ingest-api 파드: 설정값 AGENT_API에 적힌 주소로 agent-api를 부릅니다. 여기에 파드 IP를 적었다고 해 봅니다.')}
          />
          <Box
            x={POD_X}
            y={oldY}
            w={POD_W}
            title="agent-api 옛 파드"
            sub="10.244.1.17 · 지워짐"
            color="var(--vbad)"
            faded
            tip={tipProps('설정에 적어 둔 IP의 파드입니다. agent-api를 새 이미지로 배포하면서 지워졌습니다. 이 IP로는 더 이상 아무도 응답하지 않거나, 나중에 전혀 다른 파드가 이 IP를 받을 수도 있습니다.')}
          />
          <Box
            x={POD_X}
            y={newY}
            w={POD_W}
            title="agent-api 새 파드"
            sub="10.244.2.31"
            color="var(--vok)"
            tip={tipProps('재배포로 새로 생긴 파드입니다. 파드 IP는 파드가 생길 때 새로 받으므로 옛 IP와 다릅니다. ingest-api의 설정은 이 IP를 모릅니다.')}
          />
          <Arrow x1={CALL_X + CALL_W} y1={callY1 + 8} x2={POD_X - 2} y2={oldY + BOX_H / 2} color="var(--vbad)" />
          <g {...tipProps('설정에 적힌 http://10.244.1.17:18081 로 보낸 요청입니다. 그 파드가 없으니 연결 시간 초과나 연결 거부로 끝납니다.')}>
            <rect x={140} y={20} width={150} height={34} fill="none" pointerEvents="all" />
            <text x={215} y={36} textAnchor="middle" className={s.ts} style={{fontSize: 11}}>
              http://10.244.1.17:18081
            </text>
            <text x={215} y={50} textAnchor="middle" className={s.ts} style={{fill: 'var(--vbad)', fontWeight: 700}}>
              연결 실패
            </text>
            <TipMark x={215} y={50} text="연결 실패" size={11.5} bold dy={3} />
          </g>
          <text x={215} y={146} textAnchor="middle" className={s.ts}>
            새 IP는 아무도 알려 주지 않습니다
          </text>

          <line x1={10} y1={DIV} x2={W - 10} y2={DIV} stroke={LINE} strokeWidth={1} strokeDasharray="4 4" />

          {/* ---------- 아래: Service 이름으로 부를 때 ---------- */}
          <text x={10} y={T2} className={s.t} style={{fontWeight: 700}}>
            Service 이름으로 부를 때
          </text>
          <Box
            x={CALL_X}
            y={callY2}
            w={CALL_W}
            title="ingest-api"
            sub="agent-api로 호출"
            color="var(--va)"
            tip={tipProps('설정값 AGENT_API가 http://agent-api:18081/... 입니다. agent-api는 파드 이름이 아니라 Service 이름이고, 클러스터 DNS가 Service의 ClusterIP로 바꿔 줍니다.')}
          />
          <Arrow x1={CALL_X + CALL_W} y1={callY2 + BOX_H / 2} x2={svcX - 2} y2={callY2 + BOX_H / 2} />

          <g
            {...tipProps(
              'Service agent-api: 이름과 ClusterIP(가상 IP)가 Service를 지우기 전까지 바뀌지 않습니다. selector app: agent-api에 맞는 파드를 골라, 그중 Ready인 파드의 IP를 EndpointSlice에 모아 둡니다.'
            )}
          >
            <rect x={svcX} y={svcY} width={svcW} height={svcH} rx={8} fill={tint('var(--vc)', 14)} stroke="var(--vc)" strokeWidth={1.6} pointerEvents="all" />
            <text x={svcX + svcW / 2} y={svcY + 19} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              Service agent-api
            </text>
            <TipMark x={svcX + svcW / 2} y={svcY + 19} text="Service agent-api" size={12} bold dy={3} />
            <text x={svcX + svcW / 2} y={svcY + 35} textAnchor="middle" className={s.ts}>
              ClusterIP 10.96.12.40
            </text>
            <text x={svcX + svcW / 2} y={svcY + 51} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              selector: app=agent-api
            </text>
          </g>
          <g
            {...tipProps(
              'EndpointSlice: Service가 지금 요청을 넘길 수 있는 파드 IP 목록입니다. 파드가 새로 Ready가 되거나 지워질 때마다 컨트롤러가 이 목록을 고칩니다.'
            )}
          >
            <rect x={svcX} y={svcY + svcH + 6} width={svcW} height={30} fill="none" pointerEvents="all" />
            <text x={svcX + svcW / 2} y={svcY + svcH + 20} textAnchor="middle" className={s.ts} style={{fontWeight: 700}}>
              EndpointSlice
            </text>
            <TipMark x={svcX + svcW / 2} y={svcY + svcH + 20} text="EndpointSlice" size={11.5} bold dy={3} />
            <text x={svcX + svcW / 2} y={svcY + svcH + 34} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              10.244.2.31, 10.244.3.8
            </text>
          </g>

          <Box
            x={POD_X}
            y={pA - BOX_H / 2}
            w={POD_W}
            title="agent-api 파드"
            sub="10.244.2.31"
            color="var(--vok)"
            tip={tipProps('지금 떠 있는 agent-api 파드입니다. label app: agent-api가 붙어 있어 Service의 selector에 맞고, Ready라서 EndpointSlice에 들어 있습니다.')}
          />
          <Box
            x={POD_X}
            y={pB - BOX_H / 2}
            w={POD_W}
            title="agent-api 파드"
            sub="10.244.3.8"
            color="var(--vok)"
            tip={tipProps('replicas가 2라면 파드가 하나 더 있습니다. 요청은 연결마다 두 파드 중 하나로 갑니다.')}
          />
          <Arrow x1={svcX + svcW} y1={svcY + 22} x2={POD_X - 2} y2={pA} color="var(--vc)" />
          <Arrow x1={svcX + svcW} y1={svcY + 40} x2={POD_X - 2} y2={pB} color="var(--vc)" dashed />
          <text x={W / 2} y={H - 4} textAnchor="middle" className={s.ts}>
            파드가 바뀌어도 부르는 쪽 설정은 그대로입니다
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
