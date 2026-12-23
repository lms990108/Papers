import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 노드 두 대짜리 클러스터의 주소 대역 세 개와, 파드 네트워크가 풀어야 할 질문을 보여 주는 정적 그림.
// 위: 사내 라우터는 노드 IP 대역(192.168.10.0/24)만 안다.
// 가운데: node1에는 파드 대역 10.244.1.0/24, node2에는 10.244.2.0/24가 잘려 있고 ingest-api, agent-api 파드가 그 안의 IP를 받았다.
//         ingest-api가 10.244.2.8로 보낸 패킷이 어디로 가야 하는지(?)가 CNI가 풀 문제다.
// 아래: Service agent-api의 ClusterIP 10.96.12.40은 서비스 대역(10.96.0.0/12)에서 나왔고 어떤 네트워크 카드에도 없다.
// 색: 노드 IP 파랑(--va), 파드 IP 초록(--vok), Service IP 보라(--vc), 풀리지 않은 경로 빨강(--vbad).

const W = 460;
const H = 318;

const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

function Box({x, y, w, h, title, sub, color, tip, dashed = false, size = 12}) {
  const cx = x + w / 2;
  return (
    <g {...tip}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={7}
        fill={tint(color, 13)}
        stroke={color}
        strokeWidth={1.5}
        strokeDasharray={dashed ? '5 4' : undefined}
        pointerEvents="all"
      />
      <text x={cx} y={y + (sub ? 17 : h / 2 + 4)} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: size}}>
        {title}
      </text>
      <TipMark x={cx} y={y + (sub ? 17 : h / 2 + 4)} text={title} size={size} bold dy={3} />
      {sub ? (
        <text x={cx} y={y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 11}}>
          {sub}
        </text>
      ) : null}
    </g>
  );
}

function NodeFrame({x, w, name, ip, podCidr, tip}) {
  return (
    <g {...tip}>
      <rect x={x} y={74} width={w} height={150} rx={9} fill="none" stroke="var(--va)" strokeWidth={1.6} pointerEvents="all" />
      <text x={x + 12} y={93} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
        {name} · {ip}
      </text>
      <TipMark x={x + 12} y={93} text={`${name} · ${ip}`} size={12.5} bold anchor="start" dy={3} />
      <text x={x + 12} y={109} className={s.ts} style={{fontSize: 11, fill: 'var(--vok)', fontWeight: 600}}>
        파드 대역 {podCidr}
      </text>
    </g>
  );
}

export default function ClusterNetworkingRanges() {
  const {tipProps, tipLayer} = useSvgTip();
  const n1x = 8;
  const n2x = 238;
  const nw = 214;

  return (
    <Viz
      title="주소 대역 세 개와 파드 네트워크가 풀어야 할 질문"
      caption="노드 두 대에 ingest-api와 agent-api가 따로 떴습니다. 사내 라우터와 스위치가 아는 것은 노드 IP(192.168.10.x)뿐이고, 파드 IP(10.244.x.x)는 노드 안에서만 의미가 있습니다. ingest-api가 10.244.2.8로 보낸 패킷을 node1이 사내망으로 그냥 내보내면 라우터는 어디로 보낼지 모릅니다. 이 길을 만드는 것이 CNI 플러그인입니다. 아래의 Service IP는 또 다른 대역에서 나온 가상 주소라 어느 노드에도 붙어 있지 않습니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="위에 사내 라우터가 있고 노드 IP 대역 192.168.10.0/24만 안다. 그 아래 node1(192.168.10.11, 파드 대역 10.244.1.0/24)에 ingest-api 파드 10.244.1.5와 reindex 파드, node2(192.168.10.12, 파드 대역 10.244.2.0/24)에 agent-api 파드 10.244.2.8과 vector-db 파드가 있다. ingest-api에서 agent-api로 가는 빨간 점선 화살표 가운데에 물음표가 있다. 맨 아래 점선 상자는 Service agent-api의 ClusterIP 10.96.12.40으로, 서비스 대역 10.96.0.0/12에서 나왔고 어느 노드에도 붙어 있지 않다."
        >
          <Box
            x={165}
            y={8}
            w={130}
            h={40}
            title="사내 라우터·스위치"
            sub="192.168.10.0/24만 앎"
            color="var(--va)"
            tip={tipProps('노드들이 연결된 사내 네트워크입니다. 라우터와 스위치는 노드 IP 대역(192.168.10.0/24)만 압니다. 10.244.x.x 같은 파드 IP로 가는 패킷을 받으면 보낼 곳을 모르므로 버리거나 기본 경로로 엉뚱하게 보냅니다.')}
          />
          <line x1={200} y1={48} x2={n1x + nw / 2} y2={74} stroke="var(--va)" strokeWidth={1.4} pointerEvents="none" />
          <line x1={260} y1={48} x2={n2x + nw / 2} y2={74} stroke="var(--va)" strokeWidth={1.4} pointerEvents="none" />

          <NodeFrame
            x={n1x}
            w={nw}
            name="node1"
            ip="192.168.10.11"
            podCidr="10.244.1.0/24"
            tip={tipProps('node1입니다. 노드 IP 192.168.10.11은 사내망이 주는 주소이고, 파드 대역 10.244.1.0/24는 클러스터의 파드 대역 10.244.0.0/16에서 이 노드 몫으로 잘라 준 칸입니다. 이 노드에 뜨는 파드는 이 칸에서 IP를 받습니다.')}
          />
          <NodeFrame
            x={n2x}
            w={nw}
            name="node2"
            ip="192.168.10.12"
            podCidr="10.244.2.0/24"
            tip={tipProps('node2입니다. 파드 대역 10.244.2.0/24를 받았으므로 이 노드의 파드 IP는 10.244.2.x입니다. 노드마다 칸이 겹치지 않아 파드 IP가 클러스터 전체에서 하나뿐입니다.')}
          />

          <Box
            x={n1x + 30}
            y={122}
            w={150}
            h={42}
            title="ingest-api 파드"
            sub="10.244.1.5"
            color="var(--vok)"
            tip={tipProps('ingest-api 파드입니다. node1의 칸에서 10.244.1.5를 받았습니다. agent-api를 부르려면 10.244.2.8(또는 Service IP)로 패킷을 보내야 합니다.')}
          />
          <Box
            x={n1x + 30}
            y={172}
            w={150}
            h={42}
            title="reindex 파드"
            sub="10.244.1.7"
            color="var(--vok)"
            tip={tipProps('같은 node1의 다른 파드입니다. 같은 노드 안의 파드끼리는 노드 안의 브리지로 바로 통신합니다. 문제는 노드를 건널 때입니다.')}
          />
          <Box
            x={n2x + 34}
            y={122}
            w={150}
            h={42}
            title="agent-api 파드"
            sub="10.244.2.8"
            color="var(--vok)"
            tip={tipProps('agent-api 파드입니다. node2의 칸에서 10.244.2.8을 받았습니다. 쿠버네티스 네트워크 모델은 이 파드가 ingest-api의 패킷을 주소 변환(NAT) 없이, 보낸 쪽 IP 10.244.1.5 그대로 받기를 요구합니다.')}
          />
          <Box
            x={n2x + 34}
            y={172}
            w={150}
            h={42}
            title="vector-db 파드"
            sub="10.244.2.4"
            color="var(--vok)"
            tip={tipProps('node2의 다른 파드입니다. agent-api는 같은 노드의 이 파드를 노드 안 브리지로 부릅니다.')}
          />

          <g
            {...tipProps('풀어야 할 질문입니다. 10.244.2.8로 가는 패킷을 node1이 어디로 내보내야 node2에 도착할까요? 사내망은 파드 IP를 모르므로, CNI 플러그인이 패킷을 노드 IP로 감싸 보내거나(오버레이) 라우터에 "10.244.2.0/24는 node2로"라는 경로를 알려 줍니다(라우팅).')}
          >
            <line x1={n1x + 180} y1={143} x2={n2x + 34} y2={143} stroke="transparent" strokeWidth={14} pointerEvents="stroke" />
            <line x1={n1x + 180} y1={143} x2={n2x + 30} y2={143} stroke="var(--vbad)" strokeWidth={1.8} strokeDasharray="5 4" pointerEvents="none" />
            <polygon points={`${n2x + 34},143 ${n2x + 26},139 ${n2x + 26},147`} fill="var(--vbad)" />
            <circle cx={230} cy={143} r={10} fill={SURF} stroke="var(--vbad)" strokeWidth={1.6} />
            <text x={230} y={147.5} textAnchor="middle" className={s.t} style={{fill: 'var(--vbad)', fontWeight: 700, fontSize: 13}}>
              ?
            </text>
          </g>

          <Box
            x={8}
            y={238}
            w={444}
            h={44}
            title="Service agent-api · ClusterIP 10.96.12.40"
            sub="서비스 대역 10.96.0.0/12 · 어떤 네트워크 카드에도 없는 가상 주소"
            color="var(--vc)"
            dashed
            tip={tipProps('Service의 ClusterIP는 kube-apiserver가 서비스 대역에서 골라 줍니다. 이 주소를 가진 네트워크 카드는 어느 노드에도 없습니다. 노드마다 도는 kube-proxy가 이 주소로 가는 패킷을 실제 파드 IP로 바꿔 줄 뿐입니다. 그래서 ping은 대개 응답이 없고, 연결은 됩니다.')}
          />

          {[
            ['노드 IP', 'var(--va)', 12, '사내망이 주는 주소. 노드마다 하나.'],
            ['파드 IP', 'var(--vok)', 160, 'CNI가 노드의 파드 대역에서 나눠 주는 주소. 파드가 다시 뜨면 바뀝니다.'],
            ['Service IP', 'var(--vc)', 308, 'kube-apiserver가 서비스 대역에서 주는 가상 주소. Service를 지우기 전까지 그대로입니다.'],
          ].map(([label, color, x, tip]) => (
            <g key={label} {...tipProps(`${label}: ${tip}`)}>
              <rect x={x} y={296} width={130} height={18} fill="none" pointerEvents="all" />
              <rect x={x} y={300} width={12} height={12} rx={2} fill={tint(color, 30)} stroke={color} />
              <text x={x + 18} y={310.5} className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                {label}
              </text>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
