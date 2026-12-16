import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// 클러스터 장애를 위층부터 묻는 순서를 보여 주는 정적 흐름도.
// 왼쪽 세로줄은 질문(예면 아래로), 오른쪽은 아니오일 때 할 일. 번호는 본문 목록과 같다.
// 좌표: viewBox 460 x 452. 질문 상자 x 10~196, 할 일 상자 x 236~450.

const W = 460;
const H = 452;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const Q = 'var(--va)';
const ACT = 'var(--vb)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const ROWS = [
  {
    q: 'kubectl get nodes 응답?',
    qt: '① API 서버가 대답하는지부터 봅니다. connection refused나 시간 초과면 그 아래층 문제입니다.',
    a: '컨트롤 플레인 노드에 ssh',
    a2: 'crictl ps -a, crictl logs, manifest',
    at: 'API 서버나 etcd가 죽은 경우입니다. crictl ps -a에 없으면 manifest YAML 오류(kubelet 로그), Exited면 옵션 오류(crictl logs)입니다.',
  },
  {
    q: '모든 노드 Ready?',
    qt: '② kubectl get nodes의 STATUS를 봅니다. NotReady인 노드가 있으면 그 노드부터 살립니다.',
    a: '그 노드에 ssh',
    a2: 'systemctl status kubelet, journalctl',
    at: 'kubelet이 꺼졌는지, 설정·인증서·containerd·CNI 오류인지 journalctl -u kubelet의 마지막 오류로 가립니다. describe node의 Conditions도 봅니다.',
  },
  {
    q: 'kube-system 파드 Running?',
    qt: '③ kubectl -n kube-system get pods로 스케줄러, 컨트롤러 매니저, CoreDNS, kube-proxy, CNI 파드를 봅니다.',
    a: '그 파드 describe · logs',
    a2: 'static pod면 노드의 manifest',
    at: '여기부터는 kubectl이 되므로 파드 단위 장애 확인 방법이 통합니다. static pod는 kubectl edit이 아니라 노드의 파일로 고칩니다.',
  },
  {
    q: '이름 해석 되나?',
    qt: '④ 테스트 파드에서 nslookup agent-api와 nslookup kubernetes.default를 돌립니다.',
    a: 'CoreDNS 확인',
    a2: 'resolv.conf, 파드, 로그, Corefile',
    at: 'CoreDNS 파드(label k8s-app=kube-dns), kube-dns Service와 엔드포인트, 파드의 /etc/resolv.conf, coredns ConfigMap의 Corefile 순으로 봅니다.',
  },
];

export default function ClusterTroubleshootingFlow() {
  const {tipProps, tipLayer} = useSvgTip();
  const rowY = (i) => 14 + i * 92;
  const QB = {x: 10, w: 186, h: 50};
  const AB = {x: 236, w: 214, h: 50};

  return (
    <Viz
      title="클러스터 장애는 위층부터 묻는다"
      caption="왼쪽 질문에 '예'면 아래 질문으로, '아니오'면 오른쪽 할 일로 갑니다. 위층이 대답하지 않을 때만 한 층 아래로 내려가므로, 원인이 아닌 곳을 오래 뒤지는 일을 줄입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="1. kubectl get nodes가 응답하지 않으면 컨트롤 플레인 노드에 ssh해 crictl로 본다. 2. 노드가 모두 Ready가 아니면 그 노드에 ssh해 systemctl status kubelet과 journalctl을 본다. 3. kube-system 파드가 Running이 아니면 그 파드를 describe하고 logs를 본다. 4. 이름 해석이 안 되면 CoreDNS를 확인한다. 5. 모두 정상이면 Service, 엔드포인트, NetworkPolicy와 파드 단위 확인으로 넘어간다."
        >
          <defs>
            <marker id="ctfArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>
          {ROWS.map((r, i) => {
            const y = rowY(i);
            const qcx = QB.x + QB.w / 2;
            return (
              <g key={r.q}>
                <g {...tipProps(r.qt)}>
                  <rect x={QB.x} y={y} width={QB.w} height={QB.h} rx={22} fill={tint(Q, 12)} stroke={Q} strokeWidth={1.5} pointerEvents="all" />
                  <text x={qcx} y={y + 30} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5}}>
                    {r.q}
                  </text>
                  <TipMark x={qcx} y={y + 30} text={r.q} size={11.5} bold dy={3} />
                </g>
                <circle cx={QB.x + 12} cy={y + 4} r={9} fill="var(--ifm-font-color-base)" />
                <text x={QB.x + 12} y={y + 8} textAnchor="middle" style={{fontSize: 11, fontWeight: 700, fill: SURF}}>
                  {i + 1}
                </text>

                <line x1={QB.x + QB.w} y1={y + 25} x2={AB.x - 2} y2={y + 25} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#ctfArrow)" />
                <text x={(QB.x + QB.w + AB.x) / 2} y={y + 19} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                  아니오
                </text>

                <g {...tipProps(r.at)}>
                  <rect x={AB.x} y={y} width={AB.w} height={AB.h} rx={7} fill={tint(ACT, 12)} stroke={ACT} strokeWidth={1.4} pointerEvents="all" />
                  <text x={AB.x + AB.w / 2} y={y + 21} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 11.5}}>
                    {r.a}
                  </text>
                  <TipMark x={AB.x + AB.w / 2} y={y + 21} text={r.a} size={11.5} bold dy={3} />
                  <text x={AB.x + AB.w / 2} y={y + 38} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                    {r.a2}
                  </text>
                </g>

                <line x1={qcx} y1={y + QB.h} x2={qcx} y2={rowY(i + 1) - 2} stroke={OK} strokeWidth={1.6} markerEnd="url(#ctfArrow)" />
                <text x={qcx + 6} y={y + QB.h + 25} className={s.ts} style={{fontSize: 10, fill: OK, fontWeight: 700}}>
                  예
                </text>
              </g>
            );
          })}

          <g
            {...tipProps('⑤ 클러스터 구성 요소가 모두 정상이면 통신 경로를 이름, ClusterIP, 파드 IP 순으로 찔러 보고, 그래도 아니면 파드 단위 장애 확인(describe, logs, exec)으로 넘어갑니다.')}
          >
            <rect x={10} y={rowY(4)} width={440} height={58} rx={8} fill={tint(OK, 10)} stroke={OK} strokeWidth={1.5} pointerEvents="all" />
            <text x={230} y={rowY(4) + 23} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12}}>
              클러스터는 정상: 통신 경로와 파드를 본다
            </text>
            <TipMark x={230} y={rowY(4) + 23} text="클러스터는 정상: 통신 경로와 파드를 본다" size={12} bold dy={3} />
            <text x={230} y={rowY(4) + 42} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              이름 → ClusterIP → 파드 IP, 엔드포인트, NetworkPolicy, 파드 describe · logs
            </text>
          </g>
          <circle cx={22} cy={rowY(4) + 4} r={9} fill="var(--ifm-font-color-base)" />
          <text x={22} y={rowY(4) + 8} textAnchor="middle" style={{fontSize: 11, fontWeight: 700, fill: SURF}}>
            5
          </text>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
