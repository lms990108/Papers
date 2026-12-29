import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// ingest-api(node1)가 http://agent-api:18081 로 연결할 때 첫 패킷(SYN)이 node2의 agent-api 파드에 도착하고 응답이 돌아오기까지를
// 한 단계씩 따라가는 그림. CNI는 Flannel의 VXLAN 백엔드, kube-proxy는 iptables 모드라고 가정한다.
// step마다 지금 패킷이 있는 곳(정류장)을 칠하고, 그림 아래 표에 안쪽 패킷(파드가 보낸 것)과 바깥 헤더(VXLAN)를 보여 준다.
// 주소: ingest-api 10.244.1.5, agent-api 10.244.2.8, Service ClusterIP 10.96.12.40, CoreDNS 10.96.0.10,
//       node1 192.168.10.11, node2 192.168.10.12. VXLAN은 UDP 8472(리눅스 커널 기본, Flannel 기본).

const W = 460;
const H = 300;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-500)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const N1X = 20;
const N2X = 254;
const SW = 186;
const SH = 40;
const ROW = [38, 90, 142, 194];

const ST = {
  n1pod: {x: N1X, y: ROW[0], t: 'ingest-api 파드 · eth0', sub: '10.244.1.5', tip: 'ingest-api 파드의 네트워크 카드 eth0입니다. 파드 안에서 보면 평범한 랜카드지만, 실제로는 veth 쌍의 한쪽 끝입니다.'},
  n1br: {x: N1X, y: ROW[1], t: 'veth · cni0 브리지', sub: '노드로 나오는 문', tip: 'veth 쌍의 다른 쪽 끝은 노드에 있고 cni0 브리지에 꽂혀 있습니다. 파드가 보낸 패킷은 이 문을 지나 노드의 네트워크 처리로 들어옵니다.'},
  n1nf: {x: N1X, y: ROW[2], t: 'netfilter (kube-proxy 규칙)', sub: 'DNAT · conntrack 기록', tip: 'kube-proxy가 미리 깔아 둔 iptables(또는 nftables) 규칙입니다. 목적지가 Service IP인 패킷을 보면 파드 하나를 골라 목적지를 그 파드 IP로 바꾸고(DNAT), 이 연결을 conntrack 표에 적어 둡니다.'},
  n1vx: {x: N1X, y: ROW[3], t: 'flannel.1 (VXLAN 감싸기)', sub: '10.244.2.0/24 → node2', tip: 'Flannel이 만든 VXLAN 장치입니다. 노드의 경로 표에 "10.244.2.0/24는 flannel.1로, 건너편은 192.168.10.12"가 적혀 있어서, 패킷을 노드 IP 헤더로 한 겹 더 감쌉니다.'},
  n2pod: {x: N2X, y: ROW[0], t: 'agent-api 파드 · eth0', sub: '10.244.2.8', tip: 'agent-api 파드입니다. 18081에서 gunicorn이 연결을 기다립니다.'},
  n2br: {x: N2X, y: ROW[1], t: 'cni0 브리지 · veth', sub: '파드로 들어가는 문', tip: 'node2의 cni0 브리지와 agent-api 파드로 이어진 veth입니다. 브리지는 목적지 10.244.2.8이 어느 veth 뒤에 있는지 알고 그쪽으로 넘깁니다.'},
  n2rt: {x: N2X, y: ROW[2], t: '노드 경로 표', sub: '10.244.2.0/24 → cni0', tip: 'node2의 경로 표입니다. 자기 파드 대역 10.244.2.0/24는 cni0 브리지로 보내라고 적혀 있습니다. 들어오는 쪽에는 DNAT가 없습니다. 주소 변환은 보낸 쪽 노드에서 이미 끝났습니다.'},
  n2vx: {x: N2X, y: ROW[3], t: 'flannel.1 (VXLAN 풀기)', sub: 'UDP 8472로 받음', tip: 'node2의 VXLAN 장치입니다. UDP 8472로 들어온 패킷의 바깥 헤더를 벗겨 원래 파드 패킷을 꺼냅니다.'},
  net: {x: 20, y: 252, w: 420, t: '사내망 192.168.10.0/24', sub: '노드 IP만 보고 배달', tip: '사내 라우터와 스위치입니다. 바깥 헤더의 노드 IP(192.168.10.11 → 192.168.10.12)만 보고 배달합니다. 안에 든 파드 IP는 열어 보지 않습니다.'},
};

const STEPS = [
  {
    t: '이름을 ClusterIP로',
    at: ['n1pod'],
    inner: '(아직 없음)',
    outer: '-',
    msg: 'ingest-api가 agent-api를 부르기 전에 CoreDNS(10.96.0.10)에 이름을 묻습니다. 검색 목록 덕분에 agent-api.rag.svc.cluster.local로 찾아지고 답은 Service의 ClusterIP 10.96.12.40입니다.',
  },
  {
    t: '파드가 첫 패킷을 보냄',
    at: ['n1pod'],
    inner: '10.244.1.5:51234 → 10.96.12.40:18081',
    outer: '-',
    msg: 'TCP 연결의 첫 패킷(SYN)입니다. 보내는 쪽은 자기 파드 IP와 아무 포트(51234), 받는 쪽은 Service IP와 Service port입니다. 파드는 이 주소가 가상이라는 것을 모릅니다.',
  },
  {
    t: 'veth를 지나 노드로',
    at: ['n1br'],
    inner: '10.244.1.5:51234 → 10.96.12.40:18081',
    outer: '-',
    msg: '파드의 eth0으로 나간 패킷은 veth 쌍의 반대편, 즉 node1 쪽 끝에서 나옵니다. 이제 노드의 커널이 이 패킷을 처리합니다.',
  },
  {
    t: 'DNAT: Service IP를 파드 IP로',
    at: ['n1nf'],
    inner: '10.244.1.5:51234 → 10.244.2.8:18081',
    outer: '-',
    changed: 'inner',
    msg: '목적지가 10.96.12.40:18081이라 kube-proxy 규칙에 걸립니다. agent-api 파드 3개 중 하나를 각 1/3 확률로 골라(여기서는 node2의 10.244.2.8) 목적지를 바꿉니다. 이 바꿈은 conntrack 표에 적혀, 같은 연결의 나머지 패킷도 같은 파드로 갑니다. 보내는 쪽 IP는 그대로입니다.',
  },
  {
    t: '경로 찾기와 VXLAN 감싸기',
    at: ['n1vx'],
    inner: '10.244.1.5:51234 → 10.244.2.8:18081',
    outer: '192.168.10.11 → 192.168.10.12 · UDP 8472',
    changed: 'outer',
    msg: '목적지 10.244.2.8은 node1의 경로 표에서 "10.244.2.0/24 → flannel.1"에 걸립니다. flannel.1은 원래 패킷을 통째로 UDP 데이터로 넣고 바깥에 노드 IP 헤더를 붙입니다. 바깥 헤더가 50바이트라 파드 쪽 MTU는 1500이 아니라 1450입니다.',
  },
  {
    t: '사내망은 노드 IP만 봄',
    at: ['net'],
    inner: '10.244.1.5:51234 → 10.244.2.8:18081',
    outer: '192.168.10.11 → 192.168.10.12 · UDP 8472',
    msg: '라우터와 스위치는 바깥 헤더만 봅니다. 192.168.10.12는 아는 주소라 node2로 배달합니다. 파드 IP를 몰라도 되는 이유가 이 감싸기입니다.',
  },
  {
    t: 'node2에서 풀기',
    at: ['n2vx', 'n2rt'],
    inner: '10.244.1.5:51234 → 10.244.2.8:18081',
    outer: '(벗겨짐)',
    changed: 'outer',
    msg: 'UDP 8472로 들어온 패킷을 node2의 flannel.1이 받아 바깥 헤더를 벗깁니다. 꺼낸 패킷의 목적지 10.244.2.8은 node2 경로 표에서 cni0 브리지로 갑니다.',
  },
  {
    t: 'agent-api가 받음',
    at: ['n2br', 'n2pod'],
    inner: '10.244.1.5:51234 → 10.244.2.8:18081',
    outer: '-',
    msg: '브리지가 veth로 넘기고 agent-api의 gunicorn이 연결을 받습니다. agent-api가 보는 보낸 쪽 주소는 10.244.1.5로, ingest-api 파드의 IP 그대로입니다. 파드 사이에 NAT가 없다는 네트워크 모델의 약속이 이것입니다.',
  },
  {
    t: '응답이 돌아옴',
    at: ['n2pod', 'net', 'n1nf', 'n1pod'],
    inner: '10.96.12.40:18081 → 10.244.1.5:51234',
    outer: '192.168.10.12 → 192.168.10.11 · UDP 8472 (오는 길)',
    changed: 'inner',
    msg: 'agent-api는 10.244.2.8 → 10.244.1.5로 답합니다. 같은 길을 거꾸로(감싸고, 배달하고, 풀고) 와서 node1의 conntrack이 이 연결을 알아보고 보낸 쪽 주소를 10.96.12.40:18081로 되돌립니다. ingest-api는 자기가 부른 Service IP에서 답이 온 것으로 봅니다.',
  },
];

function Station({id, on, tip}) {
  const st = ST[id];
  const w = st.w || SW;
  const cx = st.x + w / 2;
  const color = id === 'net' ? 'var(--va)' : 'var(--vok)';
  return (
    <g {...tip}>
      <rect
        x={st.x}
        y={st.y}
        width={w}
        height={SH}
        rx={7}
        fill={on ? tint('var(--vb)', 24) : tint(color, 8)}
        stroke={on ? 'var(--vb)' : color}
        strokeWidth={on ? 2.4 : 1.3}
        pointerEvents="all"
      />
      <text x={cx} y={st.y + 17} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
        {st.t}
      </text>
      <TipMark x={cx} y={st.y + 17} text={st.t} size={12} bold dy={3} />
      <text x={cx} y={st.y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
        {st.sub}
      </text>
    </g>
  );
}

function VArrow({x, y1, y2}) {
  const up = y2 < y1;
  const tip = up ? y2 + 1 : y2 - 1;
  return (
    <g pointerEvents="none">
      <line x1={x} y1={y1} x2={x} y2={up ? tip + 6 : tip - 6} stroke={MUTED} strokeWidth={1.4} />
      <polygon points={up ? `${x},${tip} ${x - 4},${tip + 7} ${x + 4},${tip + 7}` : `${x},${tip} ${x - 4},${tip - 7} ${x + 4},${tip - 7}`} fill={MUTED} />
    </g>
  );
}

export default function ClusterNetworkingPacketPath() {
  const [step, setStep] = useState(0);
  const {tipProps, tipLayer} = useSvgTip();
  const last = STEPS.length - 1;
  const st = STEPS[step];
  const on = new Set(st.at);

  const cell = (label, value, hot) => (
    <div
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'baseline',
        fontSize: '0.82rem',
        padding: '3px 0',
      }}
    >
      <span style={{minWidth: '9.5em', color: 'var(--ifm-color-emphasis-700)'}}>{label}</span>
      <code style={{fontWeight: hot ? 700 : 400, color: hot ? 'var(--vb)' : undefined, background: 'none', border: 'none', padding: 0}}>{value}</code>
    </div>
  );

  return (
    <Viz
      title="ingest-api(node1) → Service agent-api → agent-api 파드(node2)"
      caption="CNI는 Flannel(VXLAN), kube-proxy는 iptables 모드라고 둔 경우입니다. 주황으로 칠한 칸이 지금 패킷이 있는 곳이고, 아래 표는 그 순간의 패킷 주소입니다. 주소가 바뀌는 곳은 두 군데뿐입니다. 보내는 노드에서 Service IP가 파드 IP로 바뀌고(DNAT), 노드를 건너는 동안만 바깥 헤더가 한 겹 붙었다 떨어집니다. Cilium처럼 eBPF로 kube-proxy를 대신하는 CNI는 DNAT를 더 앞(소켓 단계)에서 하지만, 바뀌는 내용은 같습니다."
    >
      <Controls>
        <Btn onClick={() => setStep(0)}>처음</Btn>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>Prev</Btn>
        <Btn onClick={() => setStep(Math.min(last, step + 1))}>Next</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`step ${step + 1}: ${st.t}. 왼쪽 node1에는 위에서부터 ingest-api 파드, veth와 cni0 브리지, kube-proxy 규칙, flannel.1이 있고, 오른쪽 node2에는 아래에서부터 flannel.1, 경로 표, cni0 브리지, agent-api 파드가 있다. 두 노드 사이 아래에 사내망이 있다. 지금 패킷은 ${st.at.map((a) => ST[a].t).join(', ')}에 있다. 안쪽 패킷 주소는 ${st.inner}, 바깥 헤더는 ${st.outer}.`}
        >
          <g {...tipProps('node1(노드 IP 192.168.10.11, 파드 대역 10.244.1.0/24)입니다. 패킷은 위에서 아래로 지나갑니다.')}>
            <rect x={8} y={6} width={210} height={236} rx={9} fill="none" stroke="var(--va)" strokeWidth={1.5} pointerEvents="all" />
            <text x={18} y={25} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              node1 · 192.168.10.11
            </text>
            <TipMark x={18} y={25} text="node1 · 192.168.10.11" size={12.5} bold anchor="start" dy={3} />
          </g>
          <g {...tipProps('node2(노드 IP 192.168.10.12, 파드 대역 10.244.2.0/24)입니다. 패킷은 아래에서 위로 지나갑니다.')}>
            <rect x={242} y={6} width={210} height={236} rx={9} fill="none" stroke="var(--va)" strokeWidth={1.5} pointerEvents="all" />
            <text x={252} y={25} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              node2 · 192.168.10.12
            </text>
            <TipMark x={252} y={25} text="node2 · 192.168.10.12" size={12.5} bold anchor="start" dy={3} />
          </g>

          <VArrow x={N1X + SW / 2} y1={ROW[0] + SH} y2={ROW[1]} />
          <VArrow x={N1X + SW / 2} y1={ROW[1] + SH} y2={ROW[2]} />
          <VArrow x={N1X + SW / 2} y1={ROW[2] + SH} y2={ROW[3]} />
          <VArrow x={N1X + SW / 2} y1={ROW[3] + SH} y2={252} />
          <VArrow x={N2X + SW / 2} y1={252} y2={ROW[3] + SH} />
          <VArrow x={N2X + SW / 2} y1={ROW[3]} y2={ROW[2] + SH} />
          <VArrow x={N2X + SW / 2} y1={ROW[2]} y2={ROW[1] + SH} />
          <VArrow x={N2X + SW / 2} y1={ROW[1]} y2={ROW[0] + SH} />

          {Object.keys(ST).map((id) => (
            <Station key={id} id={id} on={on.has(id)} tip={tipProps(ST[id].tip)} />
          ))}
        </svg>
        {tipLayer}
      </div>
      <div
        aria-live="polite"
        style={{
          marginTop: 8,
          padding: '8px 10px',
          border: '1px solid var(--ifm-color-emphasis-300)',
          borderRadius: 8,
          background: 'color-mix(in srgb, var(--ifm-color-emphasis-200) 35%, transparent)',
        }}
      >
        <div style={{fontSize: '0.85rem', fontWeight: 700}}>
          step {step + 1} · {st.t}
        </div>
        {cell('안쪽 패킷 (출발 → 도착)', st.inner, st.changed === 'inner')}
        {cell('바깥 헤더 (VXLAN)', st.outer, st.changed === 'outer')}
        <div style={{fontSize: '0.82rem', marginTop: 4}}>{st.msg}</div>
      </div>
      <Stats>
        <Stat label="step" value={`${step + 1} / ${STEPS.length}`} />
        <Stat label="바깥 헤더" value={st.outer.startsWith('192.') ? '붙어 있음' : '없음'} />
      </Stats>
    </Viz>
  );
}
