import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// CKA와 CKAD의 공식 도메인 비중(커리큘럼 v1.37, 2026년 12월 확인)을 막대로 나란히 보여 주는 정적 그림.
// 막대 길이는 비중에 비례(1% = 7.4px). hover하면 그 도메인의 커리큘럼 항목이 나온다.
// 색: CKA 파랑, CKAD 보라. 좌표: viewBox 460 x 414.

const W = 460;
const H = 414;

const SURF = 'var(--ifm-background-surface-color)';
const LINE = 'var(--ifm-color-emphasis-300)';
const CKA = 'var(--va)';
const CKAD = 'var(--vc)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const PX = 7.4; // 1%당 픽셀
const BAR_X = 196;

const CKA_ROWS = [
  {name: 'Troubleshooting', w: 30, tip: 'Troubleshooting 30%: 클러스터와 노드, 클러스터 구성 요소, 자원 사용량 관찰, 컨테이너 출력 스트림, Service와 네트워킹 문제 해결.'},
  {name: '설치·구성·아키텍처', w: 25, tip: 'Cluster Architecture, Installation & Configuration 25%: RBAC, kubeadm 설치와 수명 주기, 고가용성 컨트롤 플레인, Helm·Kustomize로 구성 요소 설치, CNI·CSI·CRI, CRD와 오퍼레이터.'},
  {name: 'Services & Networking', w: 20, tip: 'Services & Networking 20%: 파드 사이 연결, NetworkPolicy, ClusterIP·NodePort·LoadBalancer와 엔드포인트, Gateway API, Ingress, CoreDNS.'},
  {name: 'Workloads & Scheduling', w: 15, tip: 'Workloads & Scheduling 15%: 롤링 업데이트와 롤백, ConfigMap·Secret, 오토스케일링, 스스로 회복하는 배포, 파드 admission과 스케줄링.'},
  {name: 'Storage', w: 10, tip: 'Storage 10%: StorageClass와 동적 프로비저닝, 볼륨 종류·접근 방식·reclaimPolicy, PV와 PVC 관리.'},
];

const CKAD_ROWS = [
  {name: '환경·설정·보안', w: 25, tip: 'Application Environment, Configuration and Security 25%: CRD와 오퍼레이터, 인증·인가·admission, requests·limits·quota, ConfigMap, Secret, ServiceAccount, SecurityContext와 capabilities.'},
  {name: '설계와 빌드', w: 20, tip: 'Application Design and Build 20%: 컨테이너 이미지 빌드, 알맞은 워크로드 고르기, 멀티 컨테이너 파드 패턴, 영구·임시 볼륨.'},
  {name: '배포', w: 20, tip: 'Application Deployment 20%: 블루/그린·카나리 배포, Deployment와 롤링 업데이트, Helm으로 기존 패키지 배포, Kustomize.'},
  {name: 'Services & Networking', w: 20, tip: 'Services and Networking 20%: NetworkPolicy 기본, Service로 접근시키고 문제 해결, Ingress 규칙.'},
  {name: '관찰과 유지보수', w: 15, tip: 'Application Observability and Maintenance 15%: API deprecation, probe, 기본 CLI로 관찰, 컨테이너 로그, 디버깅.'},
];

export default function CertCkaCkadDomains() {
  const {tipProps, tipLayer} = useSvgTip();

  const block = (title, sub, rows, color, y0) => (
    <g>
      <text x={10} y={y0} className={s.t} style={{fontWeight: 700, fontSize: 13, fill: color}}>
        {title}
      </text>
      <text x={10} y={y0 + 16} className={s.ts} style={{fontSize: 10.5}}>
        {sub}
      </text>
      {rows.map((r, i) => {
        const y = y0 + 28 + i * 30;
        return (
          <g key={r.name} {...tipProps(r.tip)}>
            <rect x={6} y={y - 2} width={W - 12} height={26} fill="transparent" pointerEvents="all" />
            <text x={BAR_X - 8} y={y + 15} textAnchor="end" className={s.t} style={{fontSize: 11.5}}>
              {r.name}
            </text>
            <TipMark x={BAR_X - 8} y={y + 15} text={r.name} size={11.5} anchor="end" dy={3} />
            <rect x={BAR_X} y={y + 2} width={r.w * PX} height={18} rx={3} fill={tint(color, 30)} stroke={color} strokeWidth={1.2} />
            <text x={BAR_X + r.w * PX + 6} y={y + 15} className={s.t} style={{fontSize: 11.5, fontWeight: 700}}>
              {r.w}%
            </text>
          </g>
        );
      })}
    </g>
  );

  return (
    <Viz
      title="CKA와 CKAD의 공식 도메인 비중 (커리큘럼 v1.37)"
      caption="두 시험 모두 2시간에 15~20개 과제를 터미널에서 풉니다. CKA는 Troubleshooting과 설치·구성이 절반을 넘고, CKAD는 앱의 설정·보안과 빌드·배포에 무게가 실립니다. 막대에 마우스를 올리면 커리큘럼 항목이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="CKA 비중: Troubleshooting 30%, 설치·구성·아키텍처 25%, Services & Networking 20%, Workloads & Scheduling 15%, Storage 10%. CKAD 비중: 환경·설정·보안 25%, 설계와 빌드 20%, 배포 20%, Services & Networking 20%, 관찰과 유지보수 15%."
        >
          {[0, 10, 20, 30].map((p) => (
            <g key={p}>
              <line x1={BAR_X + p * PX} y1={24} x2={BAR_X + p * PX} y2={H - 8} stroke={LINE} strokeWidth={1} strokeDasharray={p ? '3 3' : undefined} />
              <text x={BAR_X + p * PX} y={14} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                {p}%
              </text>
            </g>
          ))}
          {block('CKA', '클러스터를 설치·운영하는 관리자', CKA_ROWS, CKA, 44)}
          {block('CKAD', '클러스터 위에 앱을 올리는 개발자', CKAD_ROWS, CKAD, 238)}
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
