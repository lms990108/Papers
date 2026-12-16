import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 컨트롤 플레인 노드 cp-1이 멈췄을 때 무엇이 멈추고 무엇이 계속 도는지 보여 주는 정적 그림.
//   위: kubectl -> cp-1(API 서버, etcd, 스케줄러, 컨트롤러 매니저) 연결 거부
//   가운데: 워커 node-1, node-2의 파드는 계속 요청을 처리
//   아래: 멈추는 일 둘(바꾸기, 옮기기)과 계속되는 일 하나(같은 노드에서 컨테이너 재시작)
// 색: 멈춘 것 빨강(--vbad), 계속 도는 것 초록(--vok), 노드 기본 회색.
// 좌표: viewBox 460 x 324. 위 줄 y 10~92, 노드 줄 y 112~228, 설명 줄 y 246~318.

const W = 460;
const H = 324;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const OK = 'var(--vok)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const CP = {x: 150, y: 10, w: 294, h: 82};
const CP_CHIPS = [
  {name: 'kube-apiserver', tip: 'API 서버가 멈춰 6443 포트가 응답하지 않습니다. kubectl도, 컨트롤러도, kubelet의 상태 보고도 여기를 거치므로 모두 실패합니다.'},
  {name: 'etcd', tip: '클러스터의 원하는 상태가 저장된 곳입니다. 디스크가 살아 있다면 데이터는 그대로지만 읽고 쓸 수 없습니다.'},
  {name: 'kube-scheduler', tip: '새 파드에 노드를 정해 줄 주체가 없습니다. 지금 새 파드가 생긴다면 Pending에 머뭅니다.'},
  {name: 'controller-manager', tip: 'replicas를 지키는 컨트롤러들이 멈췄습니다. 파드 수가 줄어도 다시 채우지 않습니다.'},
];

const NODES = [
  {name: 'node-1', x: 16, app: 'ingest-api', port: 18083, tip: '워커 node-1의 kubelet과 containerd는 컨트롤 플레인과 상관없이 돕니다. 이미 떠 있는 ingest-api 컨테이너는 EAI의 요청을 계속 받습니다.'},
  {name: 'node-2', x: 238, app: 'agent-api', port: 18081, tip: '워커 node-2의 agent-api도 계속 돕니다. ingest-api가 agent-api:18081을 부르는 길도 노드에 이미 깔린 Service 규칙으로 이어집니다.'},
];
const NODE_Y = 112;
const NODE_W = 206;
const NODE_H = 116;

const NOTES = [
  {mark: '멈춤', color: BAD, text: '새 배포, replicas 조정, Secret 교체: API 서버를 거쳐야 함', tip: '원하는 상태를 바꾸는 일은 모두 API 서버에 쓰는 일입니다. API 서버가 없으니 아무것도 바꿀 수 없습니다.'},
  {mark: '멈춤', color: BAD, text: '노드가 죽으면 그 위의 파드를 옮길 주체가 없음', tip: 'node-2가 이어서 멈추면 agent-api를 다른 노드로 옮겨야 하는데, 그 일을 하는 컨트롤러와 스케줄러가 cp-1에서 멈춰 있습니다.'},
  {mark: '계속', color: OK, text: '컨테이너가 죽으면 kubelet이 같은 노드에서 다시 띄움', tip: '컨테이너 재시작은 노드의 kubelet이 혼자 하는 일이라 컨트롤 플레인이 없어도 됩니다. 다만 상태를 API 서버에 보고하지는 못합니다.'},
];

export default function ArchitectureControlPlaneDown() {
  const {tipProps, tipLayer} = useSvgTip();
  const kx = 16;
  const ky = 30;
  const kw = 84;
  const kh = 40;

  return (
    <Viz
      title="컨트롤 플레인이 멈춘 아침: 바꾸는 일은 멈추고, 도는 파드는 계속 돈다"
      caption="컨트롤 플레인 노드 cp-1 한 대가 멈췄을 때입니다. 빨간 것은 멈춘 구성 요소와 할 수 없게 된 일, 초록은 계속 도는 것입니다. 노드 이름과 앱 배치는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="kubectl이 cp-1의 6443 포트에 붙지 못한다. cp-1의 kube-apiserver, etcd, kube-scheduler, kube-controller-manager가 모두 멈췄다. 워커 node-1의 ingest-api와 node-2의 agent-api는 계속 요청을 처리한다. 멈추는 일은 새 배포와 설정 변경, 죽은 노드의 파드 옮기기다. 계속되는 일은 같은 노드에서 kubelet이 컨테이너를 다시 띄우는 것이다."
        >
          <defs>
            <marker id="acpdArrowBad" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={BAD} />
            </marker>
          </defs>

          {/* kubectl */}
          <g {...tipProps('kubeconfig에 적힌 https://10.0.0.10:6443으로 요청을 보내지만 연결이 거부됩니다. get도 apply도 모두 같은 입구를 쓰므로 아무 명령도 되지 않습니다.')}>
            <rect x={kx} y={ky} width={kw} height={kh} rx={8} fill={tint(MUTED, 5)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={kx + kw / 2} y={ky + 25} textAnchor="middle" className={s.t} style={{fontWeight: 700}}>
              kubectl
            </text>
            <TipMark x={kx + kw / 2} y={ky + 25} text="kubectl" bold />
          </g>
          <line x1={kx + kw + 2} y1={ky + kh / 2} x2={CP.x - 4} y2={ky + kh / 2} stroke={BAD} strokeWidth={1.6} strokeDasharray="4 3" markerEnd="url(#acpdArrowBad)" />
          <text x={(kx + kw + CP.x) / 2} y={ky + kh / 2 + 16} textAnchor="middle" className={s.ts} style={{fill: BAD, fontWeight: 700, fontSize: 10}}>
            연결 거부
          </text>

          {/* cp-1 */}
          <rect x={CP.x} y={CP.y} width={CP.w} height={CP.h} rx={9} fill={tint(BAD, 7)} stroke={BAD} strokeWidth={2} />
          <text x={CP.x + 10} y={CP.y + 18} className={s.t} style={{fontWeight: 700}}>
            cp-1 · 컨트롤 플레인
          </text>
          <text x={CP.x + CP.w - 10} y={CP.y + 18} textAnchor="end" className={s.ts} style={{fill: BAD, fontWeight: 700}}>
            멈춤
          </text>
          {CP_CHIPS.map((c, i) => {
            const cx = CP.x + 10 + (i % 2) * 142;
            const cy = CP.y + 28 + Math.floor(i / 2) * 26;
            return (
              <g key={c.name} {...tipProps(c.tip)}>
                <rect x={cx} y={cy} width={132} height={21} rx={5} fill={SURF} stroke={BAD} strokeWidth={1.1} strokeDasharray="4 3" pointerEvents="all" />
                <text x={cx + 66} y={cy + 15} textAnchor="middle" className={s.ts} style={{fontSize: 11, fontFamily: 'var(--ifm-font-family-monospace)'}}>
                  {c.name}
                </text>
                <TipMark x={cx + 66} y={cy + 15} text={c.name} size={11} />
              </g>
            );
          })}

          {/* 워커 노드 */}
          {NODES.map((n) => (
            <g key={n.name} {...tipProps(n.tip)}>
              <rect x={n.x} y={NODE_Y} width={NODE_W} height={NODE_H} rx={9} fill={tint(MUTED, 4)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
              <text x={n.x + 10} y={NODE_Y + 18} className={s.t} style={{fontWeight: 700}}>
                {n.name}
              </text>
              <TipMark x={n.x + 10} y={NODE_Y + 18} text={n.name} bold anchor="start" />
              <text x={n.x + NODE_W - 10} y={NODE_Y + 18} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
                kubelet · containerd
              </text>
              <rect x={n.x + 14} y={NODE_Y + 30} width={NODE_W - 28} height={40} rx={20} fill={tint(OK, 16)} stroke={OK} strokeWidth={1.6} />
              <text x={n.x + NODE_W / 2} y={NODE_Y + 47} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                {n.app} 파드
              </text>
              <text x={n.x + NODE_W / 2} y={NODE_Y + 63} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                :{n.port} 요청 처리 중
              </text>
              <rect x={n.x + 14} y={NODE_Y + 80} width={NODE_W - 28} height={24} rx={5} fill={tint(OK, 7)} stroke="none" />
              <text x={n.x + NODE_W / 2} y={NODE_Y + 96} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                kube-proxy가 깔아 둔 Service 규칙 유지
              </text>
            </g>
          ))}

          {/* 설명 줄 */}
          {NOTES.map((nt, i) => {
            const y = 262 + i * 22;
            return (
              <g key={nt.text} {...tipProps(nt.tip)}>
                <rect x={16} y={y - 15} width={W - 32} height={20} rx={5} fill={tint(nt.color, 7)} stroke="none" pointerEvents="all" />
                <text x={26} y={y} className={s.ts} style={{fill: nt.color, fontWeight: 700, fontSize: 11}}>
                  {nt.mark}
                </text>
                <text x={62} y={y} className={s.t} style={{fontSize: 12}}>
                  {nt.text}
                </text>
              </g>
            );
          })}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
