import React from 'react';
import {Viz, styles as s} from '../Viz';
import {useSvgTip, TipMark} from '../SvgTip';

// 클러스터 > 노드 > 파드 > 컨테이너가 겹쳐 있는 모습을 보여 주는 정적 그림.
// 색: 컨트롤 플레인 보라(--vc), 워커 노드 회색, 파드·컨테이너 파랑(--va).
// 좌표: viewBox 460 x 344. 클러스터 y 8~336, cp-1 y 40~108, 워커 노드 y 120~324(node-1 x 20~224, node-2 x 236~440),
//   파드 높이 56(y 164, 228), 노드 아래 띠 y 292~316.

const W = 460;
const H = 344;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const RUN = 'var(--va)';
const CP = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const NODE_Y = 120;
const NODE_H = 204;
const NODE_W = 204;
const POD_W = 188;
const POD_H = 56;

const NODES = [
  {x: 20, name: 'node-1', pods: ['ingest-api'], tip: '워커 노드는 앱의 파드가 실제로 도는 서버 한 대입니다. 물리 서버일 수도 있고 가상 머신(VM)일 수도 있습니다.'},
  {x: 236, name: 'node-2', pods: ['agent-api', 'ingest-api'], tip: '두 번째 워커 노드입니다. 한 노드에 파드가 여러 개 놓일 수 있고, 같은 앱의 파드가 여러 노드에 나뉘어 놓이기도 합니다.'},
];

const POD_TIP = '파드는 쿠버네티스가 배치하는 가장 작은 단위입니다. 컨테이너를 하나 이상 담고, 통째로 한 노드에 놓입니다.';
const CON_TIP = '컨테이너는 이미지로 띄운 실행 중인 프로그램입니다. 보통 파드 하나에 앱 컨테이너 하나를 둡니다.';

export default function NodeInsideCluster() {
  const {tipProps, tipLayer} = useSvgTip();

  return (
    <Viz
      title="클러스터 안에 노드, 노드 안에 파드, 파드 안에 컨테이너"
      caption="바깥에서 안으로 클러스터, 노드, 파드, 컨테이너 순서로 겹쳐 있습니다. 노드 한 대가 서버 한 대입니다. 노드 수와 파드 배치는 설명을 위한 예입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="클러스터 안에 컨트롤 플레인 노드 cp-1과 워커 노드 node-1, node-2가 있다. cp-1에는 API 서버, etcd, 스케줄러, 컨트롤러 매니저가 돈다. node-1에는 ingest-api 파드가, node-2에는 agent-api 파드와 ingest-api 파드가 있고 파드마다 컨테이너가 들어 있다. 워커 노드마다 kubelet과 containerd가 돈다."
        >
          <g {...tipProps('클러스터는 쿠버네티스가 하나로 묶어 관리하는 서버들 전체입니다. 사용자는 서버를 고르지 않고 클러스터에 "이렇게 띄워 달라"고 요청합니다.')}>
            <rect x={8} y={8} width={W - 16} height={328} rx={12} fill={tint(MUTED, 3)} stroke={MUTED} strokeWidth={1.6} pointerEvents="all" />
            <text x={20} y={28} className={s.t} style={{fontWeight: 700}}>
              클러스터
            </text>
            <TipMark x={20} y={28} text="클러스터" bold anchor="start" />
          </g>

          <g {...tipProps('컨트롤 플레인 노드는 클러스터를 관리하는 서버입니다. 어떤 파드를 몇 개, 어느 노드에 둘지 정하고 그 상태를 기록합니다. 앱 파드는 보통 여기에 두지 않습니다.')}>
            <rect x={20} y={40} width={420} height={68} rx={9} fill={tint(CP, 10)} stroke={CP} strokeWidth={1.4} pointerEvents="all" />
            <text x={32} y={60} className={s.t} style={{fontWeight: 700}}>
              cp-1 · 컨트롤 플레인 노드
            </text>
            <text x={428} y={60} textAnchor="end" className={s.ts}>
              관리하는 서버
            </text>
          </g>
          <g {...tipProps('API 서버는 모든 요청이 거치는 창구, etcd는 클러스터 상태를 저장하는 저장소입니다. 스케줄러는 새 파드를 놓을 노드를 고르고, 컨트롤러 매니저는 원하는 상태와 실제 상태를 맞춥니다.')}>
            <rect x={32} y={72} width={396} height={24} rx={6} fill={tint(CP, 18)} stroke="none" pointerEvents="all" />
            <text x={W / 2} y={88} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
              API 서버 · etcd · 스케줄러 · 컨트롤러 매니저
            </text>
          </g>

          {NODES.map((n) => (
            <g key={n.name}>
              <g {...tipProps(n.tip)}>
                <rect x={n.x} y={NODE_Y} width={NODE_W} height={NODE_H} rx={9} fill={tint(MUTED, 8)} stroke={MUTED} strokeWidth={1.3} pointerEvents="all" />
                <text x={n.x + 12} y={NODE_Y + 18} className={s.t} style={{fontWeight: 700}}>
                  {n.name} · 워커 노드
                </text>
                <text x={n.x + 12} y={NODE_Y + 34} className={s.ts}>
                  앱이 도는 서버
                </text>
              </g>
              {n.pods.map((pod, i) => {
                const x = n.x + 8;
                const y = NODE_Y + 44 + i * 64;
                return (
                  <g key={pod}>
                    <g {...tipProps(POD_TIP)}>
                      <rect x={x} y={y} width={POD_W} height={POD_H} rx={8} fill={tint(RUN, 8)} stroke={RUN} strokeWidth={1.4} pointerEvents="all" />
                      <text x={x + POD_W / 2} y={y + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
                        {pod} 파드
                      </text>
                    </g>
                    <g {...tipProps(CON_TIP)}>
                      <rect x={x + 48} y={y + 28} width={92} height={20} rx={4} fill={tint(RUN, 24)} stroke={RUN} strokeWidth={1} />
                      <text x={x + POD_W / 2} y={y + 42} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)'}}>
                        컨테이너
                      </text>
                    </g>
                  </g>
                );
              })}
              <g {...tipProps('kubelet은 노드마다 도는 쿠버네티스의 담당 프로그램으로, 이 노드에 배정된 파드를 띄우고 상태를 보고합니다. containerd는 kubelet의 요청을 받아 컨테이너를 실제로 실행합니다.')}>
                <rect x={n.x + 8} y={292} width={POD_W} height={24} rx={6} fill={tint(MUTED, 18)} stroke="none" pointerEvents="all" />
                <text x={n.x + NODE_W / 2} y={308} textAnchor="middle" className={s.ts} style={{fill: 'var(--ifm-font-color-base)', fontWeight: 600}}>
                  kubelet · containerd
                </text>
              </g>
            </g>
          ))}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
