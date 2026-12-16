import React from 'react';
import {Viz, styles as s} from '../../Viz';
import {useSvgTip} from '../../SvgTip';

// etcd 스냅샷에 들어 있는 것과 들어 있지 않은 것을 나눠 보여 주는 정적 그림.
//   왼쪽: API로 만든 오브젝트(Deployment, Service, ConfigMap, Secret, PVC-PV 연결, RBAC 등)
//   오른쪽: etcd 밖에 있어서 따로 챙겨야 하는 것(볼륨 데이터, pki, 암호화 설정, 이미지, 로그)
//   아래: 복구는 클러스터 전체를 한 시점으로 되돌린다는 주의
// 색: 들어 있음 초록(--vok), Secret 주의 주황(--vb), 들어 있지 않음 빨강(--vbad).
// 좌표: viewBox 460 x 304. 두 열 y 10~240, 아래 주의 y 252~296.

const W = 460;
const H = 304;

const SURF = 'var(--ifm-background-surface-color)';
const OK = 'var(--vok)';
const WARN = 'var(--vb)';
const BAD = 'var(--vbad)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const COL_W = 210;
const LEFT_X = 16;
const RIGHT_X = 234;
const HEAD_Y = 10;
const HEAD_H = 30;
const ITEM_Y0 = 50;
const ITEM_GAP = 31;
const ITEM_H = 25;

const IN = [
  {text: 'Deployment ingest-api, agent-api', tip: '파드 템플릿, replicas, 이미지 tag까지 Deployment의 spec과 status가 모두 들어 있습니다. 복구하면 스냅샷 시점의 이미지 tag로 돌아갑니다.'},
  {text: 'Service, ConfigMap (설정 값)', tip: 'Service의 ClusterIP와 포트, ConfigMap의 API_PORT, AGENT_API, config.xml 내용이 들어 있습니다.'},
  {text: 'Secret ingest-api-auth', warn: true, tip: '명령으로 만들어 매니페스트 파일에 없는 Secret도 들어 있습니다. 저장 시 암호화를 켜지 않았다면 계정 값이 평문으로 들어 있으니 스냅샷 파일을 비밀번호처럼 다룹니다.'},
  {text: 'PVC dump-storage와 PV의 연결', tip: 'PVC 오브젝트와 어느 PV에 묶였는지는 들어 있습니다. PV가 가리키는 저장소의 실제 파일은 들어 있지 않습니다.'},
  {text: 'RBAC, CRD와 그 오브젝트', tip: 'Role, RoleBinding, ServiceAccount, CRD 정의와 CRD로 만든 오브젝트도 모두 API로 만든 것이라 etcd에 있습니다.'},
  {text: 'Node, Lease, Event, 파드', tip: '노드 목록, 리더 선출 Lease, 이벤트, 파드 오브젝트도 들어 있습니다. 복구 뒤 노드의 실제 상태와 다른 것은 컨트롤러와 kubelet이 다시 맞춥니다.'},
];

const OUT = [
  {text: 'dump-storage 안의 덤프 파일', tip: '볼륨에 쌓인 JSON 덤프 파일은 저장소(NFS, 디스크 등)에 있습니다. etcd 복구와 상관없이 그대로 남고, 따로 백업하지 않으면 저장소 장애 때 사라집니다. Velero나 저장소의 스냅샷 기능을 씁니다.'},
  {text: '/etc/kubernetes/pki 의 CA와 키', tip: '노드 디스크의 파일입니다. 새 서버에 복구할 때 CA가 바뀌면 워커의 kubelet과 기존 kubeconfig가 새 API 서버를 믿지 못하고, sa.key가 바뀌면 ServiceAccount token이 모두 무효가 됩니다.'},
  {text: '저장 시 암호화 설정 파일과 키', tip: '저장 시 암호화를 켰다면 스냅샷 속 Secret은 암호문입니다. 같은 설정 파일과 키가 없으면 복구한 Secret을 읽을 수 없습니다.'},
  {text: '레지스트리의 컨테이너 이미지', tip: 'etcd에는 이미지 이름과 tag만 있습니다. 이미지 자체는 레지스트리에 있으니 레지스트리가 살아 있어야 파드가 다시 뜹니다.'},
  {text: '노드의 컨테이너 로그', tip: '로그는 노드 디스크에 있고 etcd에 들어가지 않습니다. 로그를 남기려면 로그 수집 도구로 클러스터 밖에 모읍니다.'},
];

export default function EtcdBackupScope() {
  const {tipProps, tipLayer} = useSvgTip();

  const item = (x, i, it, color) => {
    const y = ITEM_Y0 + i * ITEM_GAP;
    return (
      <g key={it.text} {...tipProps(it.tip)}>
        <rect x={x} y={y} width={COL_W} height={ITEM_H} rx={6} fill={tint(color, 12)} stroke={color} strokeWidth={1.2} pointerEvents="all" />
        <text x={x + 10} y={y + 17} className={s.ts} style={{fontSize: 11, fill: 'var(--ifm-font-color-base)'}}>
          {it.text}
        </text>
        {it.warn ? (
          <text x={x + COL_W - 8} y={y + 17} textAnchor="end" className={s.ts} style={{fontSize: 10, fontWeight: 700, fill: WARN}}>
            평문 주의
          </text>
        ) : null}
      </g>
    );
  };

  return (
    <Viz
      title="etcd 스냅샷에 들어 있는 것과 들어 있지 않은 것"
      caption="왼쪽은 API 서버를 거쳐 etcd에 저장된 것이라 스냅샷 하나로 돌아옵니다. 오른쪽은 etcd 밖에 있어서 따로 챙겨야 합니다. 항목에 마우스를 올리면 설명이 나옵니다."
    >
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label="etcd 스냅샷에 들어 있는 것: Deployment, Service, ConfigMap, Secret(저장 시 암호화가 없으면 평문), PVC와 PV의 연결, RBAC와 CRD 오브젝트, Node, Lease, Event, 파드. 들어 있지 않은 것: 볼륨 안의 덤프 파일, /etc/kubernetes/pki의 CA와 키, 저장 시 암호화 설정 파일과 키, 레지스트리의 이미지, 노드의 컨테이너 로그. 복구하면 클러스터 전체가 스냅샷 시점으로 돌아간다."
        >
          <rect x={LEFT_X} y={HEAD_Y} width={COL_W} height={HEAD_H} rx={7} fill={tint(OK, 24)} stroke={OK} strokeWidth={1.6} />
          <text x={LEFT_X + COL_W / 2} y={HEAD_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            스냅샷에 들어 있음
          </text>
          <rect x={RIGHT_X} y={HEAD_Y} width={COL_W} height={HEAD_H} rx={7} fill={tint(BAD, 16)} stroke={BAD} strokeWidth={1.6} />
          <text x={RIGHT_X + COL_W / 2} y={HEAD_Y + 20} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
            들어 있지 않음, 따로 백업
          </text>

          {IN.map((it, i) => item(LEFT_X, i, it, it.warn ? WARN : OK))}
          {OUT.map((it, i) => item(RIGHT_X, i, it, BAD))}

          <g {...tipProps('rag namespace의 ConfigMap 하나를 살리려고 etcd를 복구하면 다른 namespace의 배포까지 모두 스냅샷 시점으로 돌아갑니다. 오브젝트 하나는 git의 매니페스트나 Velero로 되살리고, etcd 복구는 클러스터를 통째로 잃었을 때 씁니다.')}>
            <rect x={16} y={252} width={W - 32} height={42} rx={7} fill={tint(WARN, 10)} stroke={WARN} strokeWidth={1.2} strokeDasharray="5 3" pointerEvents="all" />
            <text x={W / 2} y={269} textAnchor="middle" className={s.t} style={{fontSize: 12, fontWeight: 700}}>
              복구는 클러스터 전체를 스냅샷 시점으로 되돌림
            </text>
            <text x={W / 2} y={286} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
              오브젝트 하나를 살리는 데는 쓰지 않음 (git 매니페스트, Velero)
            </text>
          </g>
        </svg>
        {tipLayer}
      </div>
    </Viz>
  );
}
