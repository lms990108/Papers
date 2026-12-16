import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// kubeadm으로 직접 세운 클러스터, 매니지드 기본 모드, 노드까지 맡기는 모드에서 누가 무엇을 맡는지 비교하는 정적 표 그림.
// 색: 내가 맡음 주황(--vb), 클라우드가 맡음 파랑(--va), 나눠 맡음 보라(--vc).
// 좌표: viewBox 460 x 376. 왼쪽 라벨 열 x 16~136, 칸 세 개는 폭 100씩.

const W = 460;
const H = 376;
const SURF = 'var(--ifm-background-surface-color)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const WHO = {
  me: {label: '나', color: 'var(--vb)'},
  cloud: {label: '클라우드', color: 'var(--va)'},
  split: {label: '나눔', color: 'var(--vc)'},
};

const COLS = [
  {name: '직접 구축', sub: 'kubeadm', tip: '직접 구축: kubeadm 같은 도구로 서버에 컨트롤 플레인과 노드를 직접 설치한 클러스터입니다. 모든 층을 내가 운영합니다.'},
  {name: '매니지드', sub: 'EKS·GKE·AKS', tip: '매니지드 기본 모드: EKS(노드 그룹), GKE Standard, AKS 기본 노드 풀입니다. 컨트롤 플레인은 클라우드가 운영하고 노드는 내 계정의 VM으로 내가 관리합니다.'},
  {name: '노드까지', sub: 'Auto Mode 등', tip: '노드까지 맡기는 모드: EKS Auto Mode, GKE Autopilot, AKS Automatic입니다. 노드의 종류·개수·패치와 주요 애드온까지 클라우드가 맡고 나는 워크로드를 적습니다.'},
];

const ROWS = [
  {
    name: 'etcd 백업·복구',
    cells: [
      ['me', 'snapshot·복구 직접'],
      ['cloud', '보이지도 않음'],
      ['cloud', '보이지도 않음'],
    ],
    tips: [
      '직접 구축: etcd는 클러스터의 모든 객체가 저장되는 곳입니다. etcdctl snapshot으로 정기 백업하고 복구 절차를 연습해 두는 것까지 내 일입니다.',
      '매니지드: etcd는 클라우드가 운영하고 사용자는 접근할 수 없습니다. 대신 객체 단위 백업(Velero 등)은 여전히 내가 합니다.',
      '노드까지 맡기는 모드: 매니지드 기본 모드와 같습니다. etcd는 보이지 않습니다.',
    ],
  },
  {
    name: 'API 서버 가용성',
    cells: [
      ['me', '마스터 3대 구성'],
      ['cloud', 'SLA로 보장'],
      ['cloud', 'SLA로 보장'],
    ],
    tips: [
      '직접 구축: API 서버가 죽지 않게 하려면 컨트롤 플레인 노드 3대와 앞단 로드밸런서를 직접 꾸려야 합니다.',
      '매니지드: 클라우드가 여러 가용 영역에 컨트롤 플레인을 띄우고 가용성을 SLA로 약속합니다. AKS는 Free 티어에는 금전 보상이 있는 SLA가 없습니다.',
      '노드까지 맡기는 모드: 컨트롤 플레인은 매니지드 기본 모드와 같고, AKS Automatic은 파드 준비 시간 SLA를 더합니다.',
    ],
  },
  {
    name: '컨트롤 플레인 버전',
    cells: [
      ['me', 'kubeadm upgrade'],
      ['split', '시점은 나'],
      ['split', '시점은 나'],
    ],
    tips: [
      '직접 구축: kubeadm upgrade plan/apply를 컨트롤 플레인 노드마다 직접 실행합니다. 마이너 버전은 하나씩만 올릴 수 있습니다.',
      '매니지드: 버튼이나 명령 하나로 클라우드가 올려 줍니다. 언제 올릴지, 제거된 API를 쓰는 매니페스트가 없는지 확인하는 것은 내 몫입니다. GKE는 기본으로 자동 업그레이드하고, 지원이 끝난 버전은 세 클라우드 모두 결국 강제로 올립니다.',
      '노드까지 맡기는 모드: 시점 결정과 사전 점검은 여전히 내 몫입니다. 노드는 컨트롤 플레인 버전을 따라 자동으로 올라갑니다.',
    ],
  },
  {
    name: '노드 OS·kubelet',
    cells: [
      ['me', '패치·교체 직접'],
      ['split', '도구는 있음'],
      ['cloud', '자동 교체'],
    ],
    tips: [
      '직접 구축: OS 보안 패치, containerd와 kubelet 업그레이드, 노드 증설을 모두 직접 합니다.',
      '매니지드: 관리형 노드 그룹·노드 풀의 업그레이드 기능은 있지만 언제 누를지, 몇 대를 어떤 크기로 둘지는 내가 정합니다. EKS는 컨트롤 플레인을 올려도 노드 그룹이 따라 올라가지 않습니다.',
      '노드까지 맡기는 모드: 노드 크기와 개수를 파드 요청에 맞춰 고르고 패치도 알아서 합니다. EKS Auto Mode는 노드를 최대 21일마다 새것으로 바꿉니다. 대신 노드에 SSH로 들어가거나 OS를 고칠 수 없습니다.',
    ],
  },
  {
    name: '애드온 (CNI 등)',
    cells: [
      ['me', '설치·버전 직접'],
      ['split', '버전 올리기는 나'],
      ['cloud', '내장'],
    ],
    tips: [
      '직접 구축: CNI 플러그인, CoreDNS, CSI 드라이버, metrics-server를 골라 설치하고 버전을 맞춥니다.',
      '매니지드: 클라우드가 관리형 애드온으로 제공합니다. EKS는 VPC CNI·CoreDNS·kube-proxy 애드온 버전을 클러스터 업그레이드 뒤 직접 올려야 합니다.',
      '노드까지 맡기는 모드: 파드 네트워킹, DNS, 블록 스토리지 드라이버, 로드밸런서 연동이 기본 구성 요소로 들어 있어 클라우드가 버전을 관리합니다.',
    ],
  },
  {
    name: '앱·RBAC·정책',
    cells: [
      ['me', '내 일'],
      ['me', '내 일'],
      ['me', '내 일'],
    ],
    tips: [
      '직접 구축: Deployment, Service, RBAC, NetworkPolicy, Secret 관리는 당연히 내 일입니다.',
      '매니지드: 어떤 매니지드 서비스를 써도 워크로드와 그 권한·네트워크 정책·비밀값은 내가 책임집니다.',
      '노드까지 맡기는 모드: 여기도 같습니다. 클라우드가 맡는 것은 클러스터 기반이지 앱이 아닙니다.',
    ],
  },
];

const LABEL_X = 16;
const COL_X0 = 140;
const COL_W = 100;
const COL_GAP = 2;
const HEAD_Y = 14;
const ROW_Y0 = 58;
const ROW_H = 44;
const ROW_GAP = 4;

export default function ManagedKubernetesResponsibility() {
  const {tipProps, tipLayer} = useSvgTip();
  const colX = (j) => COL_X0 + j * (COL_W + COL_GAP);
  const rowY = (i) => ROW_Y0 + i * (ROW_H + ROW_GAP);
  const legendY = rowY(ROWS.length) + 18;

  return (
    <Viz
      title="누가 무엇을 맡나"
      caption="kubeadm으로 직접 세운 클러스터와 매니지드 쿠버네티스의 두 모드를 비교했습니다. 아래 줄로 갈수록 앱에 가깝습니다. 매니지드로 옮기면 위쪽 줄이 클라우드로 넘어가지만, 맨 아래 줄은 어느 쪽이든 내 일입니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="세로 여섯 줄은 etcd 백업, API 서버 가용성, 컨트롤 플레인 버전, 노드 OS와 kubelet, 애드온, 앱과 RBAC다. 가로 세 칸은 kubeadm 직접 구축, 매니지드 기본 모드, 노드까지 맡기는 모드다. 직접 구축은 모든 줄이 나, 매니지드는 위 두 줄이 클라우드이고 가운데 세 줄은 나눠 맡으며 맨 아래는 나, 노드까지 맡기는 모드는 컨트롤 플레인 버전만 나눠 맡고 앱 줄만 나다."
        >
          {COLS.map((c, j) => (
            <g key={c.name} {...tipProps(c.tip)}>
              <rect x={colX(j)} y={HEAD_Y} width={COL_W} height={38} rx={6} fill="none" pointerEvents="all" />
              <text x={colX(j) + COL_W / 2} y={HEAD_Y + 15} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
                {c.name}
              </text>
              <TipMark x={colX(j) + COL_W / 2} y={HEAD_Y + 15} text={c.name} size={12.5} bold dy={3} />
              <text x={colX(j) + COL_W / 2} y={HEAD_Y + 32} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {c.sub}
              </text>
            </g>
          ))}

          {ROWS.map((r, i) => (
            <g key={r.name}>
              <text x={LABEL_X} y={rowY(i) + ROW_H / 2 + 4} className={s.t} style={{fontSize: 12, fontWeight: 600}}>
                {r.name}
              </text>
              {r.cells.map(([who, text], j) => {
                const m = WHO[who];
                return (
                  <g key={j} {...tipProps(r.tips[j])}>
                    <rect
                      x={colX(j)}
                      y={rowY(i)}
                      width={COL_W}
                      height={ROW_H}
                      rx={6}
                      fill={tint(m.color, 18)}
                      stroke={m.color}
                      strokeWidth={1.2}
                      pointerEvents="all"
                    />
                    <text x={colX(j) + COL_W / 2} y={rowY(i) + 18} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12, fill: m.color}}>
                      {m.label}
                    </text>
                    <TipMark x={colX(j) + COL_W / 2} y={rowY(i) + 18} text={m.label} size={12} bold dy={3} />
                    <text x={colX(j) + COL_W / 2} y={rowY(i) + 35} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                      {text}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}

          {Object.keys(WHO).map((k, idx) => {
            const m = WHO[k];
            const x = 120 + idx * 96;
            return (
              <g key={k}>
                <rect x={x} y={legendY - 10} width={14} height={12} rx={2} fill={tint(m.color, 18)} stroke={m.color} />
                <text x={x + 20} y={legendY} className={s.ts}>
                  {m.label}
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
