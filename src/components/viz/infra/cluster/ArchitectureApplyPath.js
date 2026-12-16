import React, {useState} from 'react';
import {Viz, Controls, Btn, Stats, Stat, Note, styles as s} from '../../Viz';
import {useSvgTip, TipMark} from '../../SvgTip';

// kubectl apply 한 번이 컨테이너가 되기까지의 경로를 한 걸음씩 보여 주는 단계형 그림.
// kubectl -> API 서버(인증 -> 인가 -> admission -> 저장) -> etcd
// -> 컨트롤러가 watch로 깨어나 ReplicaSet과 파드 오브젝트 생성 -> 스케줄러가 node-2에 바인딩
// -> node-2 kubelet: CSI로 볼륨 마운트 -> CRI(containerd)로 샌드박스 -> CNI로 IP -> 이미지 받고 컨테이너 시작, Ready 보고.
// 색: 지금 일하는 곳 파랑(--va), 파드 준비 중 주황(--vb), 준비 완료 초록(--vok).
// 좌표: viewBox 460 x 334. 위 줄(kubectl, API 서버, etcd) y 8~76, 컨트롤러·스케줄러 y 94~138, node-2 y 152~328.

const W = 460;
const H = 334;

const SURF = 'var(--ifm-background-surface-color)';
const MUTED = 'var(--ifm-color-emphasis-600)';
const ACT = 'var(--va)';
const WAIT = 'var(--vb)';
const OK = 'var(--vok)';
const tint = (c, p) => `color-mix(in srgb, ${c} ${p}%, ${SURF})`;

const API = {x: 112, y: 8, w: 250, h: 68};
const API_CHIPS = [
  {id: 'authn', label: '인증', tip: '누가 보낸 요청인지 확인합니다. 클라이언트 인증서라면 CN이 사용자, O가 그룹입니다.'},
  {id: 'authz', label: '인가', tip: '그 사용자가 이 일을 해도 되는지 확인합니다. kubeadm 클러스터는 Node와 RBAC 두 방식을 씁니다.'},
  {id: 'admission', label: 'admission', tip: '저장 직전에 요청을 고치거나(mutating) 거절하는(validating) 플러그인들입니다. 기본값 채우기, ResourceQuota, Pod Security 검사가 여기서 돕니다.'},
  {id: 'store', label: '저장', tip: '통과한 오브젝트를 etcd에 씁니다. 저장에 성공하면 API 서버가 kubectl에 응답합니다.'},
];
const CHIP_W = 56;
const chipX = (i) => API.x + 6 + i * 61;

const BOX = {
  kubectl: {x: 16, y: 14, w: 84, h: 56},
  etcd: {x: 374, y: 14, w: 70, h: 56},
  ctrl: {x: 112, y: 94, w: 120, h: 44},
  sched: {x: 242, y: 94, w: 120, h: 44},
};
const NODE = {x: 16, y: 152, w: 428, h: 176};
const NODE_CHIPS = [
  {id: 'kubelet', label: 'kubelet', x: 28, w: 86, tip: 'nodeName이 node-2인 파드를 watch하다가 새 파드를 받아 이 노드에서 준비를 시작합니다. 직접 컨테이너를 만들지는 않고 아래 셋에 일을 맡깁니다.'},
  {id: 'csi', label: 'CSI 드라이버', x: 124, w: 92, tip: '저장소 종류마다 있는 볼륨 드라이버입니다. kubelet이 CSI 규격으로 "이 볼륨을 이 경로에 붙여 달라"고 부르면 실제 마운트를 합니다.'},
  {id: 'cri', label: 'containerd', x: 226, w: 100, tip: '컨테이너 런타임입니다. kubelet과 CRI라는 gRPC 규격으로 이야기하며, 소켓은 /run/containerd/containerd.sock입니다.'},
  {id: 'cni', label: 'CNI 플러그인', x: 336, w: 96, tip: '파드 네트워크를 만드는 플러그인입니다. containerd가 /etc/cni/net.d의 설정을 읽어 부르고, 플러그인이 파드에 IP를 붙이고 경로를 깝니다.'},
];
const CHIP_Y = 176;
const CHIP_H = 28;
const POD = {x: 28, y: 216, w: 404, h: 102};

// pod: none(오브젝트 없음), pending(노드 미정), bound(node-2 배정), volume(볼륨 준비), sandbox(IP 받음), ready(실행·Ready)
const STEPS = [
  {
    on: ['kubectl'],
    pod: 'none',
    title: 'kubectl: kubeconfig에서 주소와 인증서를 꺼내 요청을 보냄',
    msg: 'kubectl apply -f ingest-api.yaml을 실행하면 kubectl이 현재 context의 서버 주소 https://10.0.0.10:6443과 클라이언트 인증서를 꺼내, 바뀐 이미지 tag를 담은 PATCH 요청을 보냅니다. kubectl은 응답을 기다립니다.',
  },
  {
    on: ['authn'],
    pod: 'none',
    title: 'API 서버 1: 인증, 누가 보냈나',
    msg: '클라이언트 인증서의 CN과 O를 읽어 사용자와 그룹을 정합니다. admin.conf라면 kubeadm:cluster-admins 그룹입니다. 인증서가 만료됐거나 다른 클러스터의 CA로 서명됐으면 여기서 401이 납니다.',
  },
  {
    on: ['authz'],
    pod: 'none',
    title: 'API 서버 2: 인가, 해도 되나',
    msg: '이 사용자가 namespace rag의 deployments를 patch할 권한이 있는지 RBAC 규칙으로 확인합니다. 권한이 없으면 403 Forbidden입니다. kubectl auth can-i patch deployments -n rag로 미리 확인할 수 있습니다.',
  },
  {
    on: ['admission'],
    pod: 'none',
    title: 'API 서버 3: admission, 고치거나 거절',
    msg: 'mutating 플러그인이 빠진 기본값을 채우고, 스키마 검증 뒤 validating 플러그인이 정책 위반을 거절합니다. 여기서 검사받는 것은 Deployment 오브젝트입니다. 파드는 나중에 따로 이 관문을 지납니다.',
  },
  {
    on: ['store', 'etcd'],
    pod: 'none',
    title: 'API 서버 4: etcd에 저장, kubectl은 여기서 끝',
    msg: '오브젝트를 /registry/deployments/rag/ingest-api 키에 쓰고 resourceVersion이 올라갑니다. 저장에 성공하면 API 서버가 응답하고 kubectl은 deployment.apps/ingest-api configured를 찍고 끝납니다. 아직 파드는 바뀌지 않았습니다.',
  },
  {
    on: ['ctrl'],
    pod: 'pending',
    title: '컨트롤러: watch로 깨어나 ReplicaSet과 파드 오브젝트를 만듦',
    msg: 'Deployment 컨트롤러가 watch로 변경을 받고, 새 파드 템플릿용 ReplicaSet ingest-api-6f8b9c7d5를 만듭니다. ReplicaSet 컨트롤러가 원하는 수 1, 지금 수 0을 보고 파드 오브젝트를 하나 만듭니다. 이 파드 생성 요청도 인증부터 admission까지 다시 거칩니다. nodeName은 아직 비어 있습니다.',
  },
  {
    on: ['sched'],
    pod: 'bound',
    title: '스케줄러: node-2를 골라 Binding',
    msg: '스케줄러가 nodeName이 빈 파드를 watch로 받아, 자원과 taint를 따져 후보를 거르고 점수를 매깁니다. node-2가 이기면 Binding을 보내 파드의 spec.nodeName에 node-2를 적게 합니다. 스케줄러도 노드에 직접 명령하지 않습니다.',
  },
  {
    on: ['kubelet', 'csi'],
    pod: 'volume',
    title: 'node-2 kubelet: 파드를 받고 CSI로 볼륨부터 붙임',
    msg: 'node-2의 kubelet이 자기 노드로 배정된 파드를 watch로 받습니다. 먼저 PVC dump-storage에 연결된 볼륨을 CSI 드라이버에 맡겨 노드에 마운트합니다. 볼륨이 준비되지 않으면 ContainerCreating에 머물고 이벤트에 FailedMount가 남습니다.',
  },
  {
    on: ['cri', 'cni'],
    pod: 'sandbox',
    title: 'CRI와 CNI: 샌드박스를 만들고 IP를 붙임',
    msg: 'kubelet이 containerd에 RunPodSandbox를 부르면 containerd가 파드의 네트워크 namespace를 쥘 pause 컨테이너를 띄우고 CNI 플러그인을 부릅니다. 플러그인이 10.244.2.17을 붙입니다. 여기서 실패하면 FailedCreatePodSandBox 이벤트가 남습니다.',
  },
  {
    on: ['kubelet', 'cri'],
    pod: 'ready',
    title: '이미지를 받아 컨테이너 시작, Ready 보고',
    msg: 'containerd가 이미지 ingest-api:20261216.092613을 받아 컨테이너를 만들고 시작합니다. kubelet이 readinessProbe GET /health:18083을 돌리고 통과하면 파드가 Ready라고 API 서버에 보고합니다. EndpointSlice에 10.244.2.17:18083이 준비됨으로 적히면 kube-proxy가 규칙을 고치고 요청이 새 파드로 갑니다.',
  },
];

const ACTOR = {
  kubectl: 'kubectl',
  authn: 'API 서버',
  authz: 'API 서버',
  admission: 'API 서버',
  store: 'API 서버, etcd',
  ctrl: '컨트롤러 매니저',
  sched: '스케줄러',
  kubelet: 'node-2',
  csi: 'node-2',
  cri: 'node-2',
};

const POD_STATE = {
  none: '오브젝트 없음',
  pending: 'Pending · 노드 미정',
  bound: 'node-2 배정',
  volume: 'ContainerCreating',
  sandbox: 'ContainerCreating',
  ready: 'Running · Ready',
};
const POD_RANK = {none: 0, pending: 1, bound: 2, volume: 3, sandbox: 4, ready: 5};

export default function ArchitectureApplyPath() {
  const [step, setStep] = useState(0);
  const {tipProps, tipLayer} = useSvgTip();
  const last = STEPS.length - 1;
  const cur = STEPS[step];
  const on = (id) => cur.on.includes(id);
  const rank = POD_RANK[cur.pod];
  const done = step >= 4;

  const box = (id, label, sub, tip) => {
    const b = BOX[id];
    const a = on(id);
    return (
      <g {...tipProps(tip)}>
        <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill={a ? tint(ACT, 18) : tint(MUTED, 5)} stroke={a ? ACT : MUTED} strokeWidth={a ? 2.4 : 1.2} pointerEvents="all" />
        <text x={b.x + b.w / 2} y={b.y + (sub ? b.h / 2 - 2 : b.h / 2 + 4)} textAnchor="middle" className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
          {label}
        </text>
        <TipMark x={b.x + b.w / 2} y={b.y + (sub ? b.h / 2 - 2 : b.h / 2 + 4)} text={label} size={12.5} bold />
        {sub ? (
          <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 14} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
            {sub}
          </text>
        ) : null}
      </g>
    );
  };

  const podChip = (x, w, label, shown, color) => (
    <g>
      <rect x={x} y={POD.y + 38} width={w} height={26} rx={6} fill={shown ? tint(color, 16) : 'none'} stroke={shown ? color : MUTED} strokeWidth={1.3} strokeDasharray={shown ? undefined : '3 3'} opacity={shown ? 1 : 0.5} />
      <text x={x + w / 2} y={POD.y + 55} textAnchor="middle" className={s.ts} style={{fontSize: 10.5, fontWeight: shown ? 700 : 400, opacity: shown ? 1 : 0.6}}>
        {label}
      </text>
    </g>
  );

  const podColor = cur.pod === 'ready' ? OK : WAIT;

  return (
    <Viz
      title="kubectl apply 한 번이 컨테이너가 되기까지"
      caption="ingest-api의 이미지 tag를 바꿔 apply했을 때 요청이 지나가는 길입니다. 파란 테두리가 지금 일하는 곳, 점선은 watch(바뀐 것을 흘려 받는 연결)입니다. 노드 이름, IP, ReplicaSet 이름은 설명을 위한 예입니다."
    >
      <Controls>
        <Btn onClick={() => setStep(Math.max(0, step - 1))}>이전 걸음</Btn>
        <Btn onClick={() => setStep(Math.min(last, step + 1))}>다음 걸음</Btn>
        <Btn onClick={() => setStep(0)}>처음으로</Btn>
      </Controls>
      <div className={s.tipWrap}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className={s.svg}
          role="img"
          aria-label={`${step + 1}단계: ${cur.title}. 파드 상태 ${POD_STATE[cur.pod]}.`}
        >
          <defs>
            <marker id="aapArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 1 L10 5 L0 9 z" fill={MUTED} />
            </marker>
          </defs>

          {/* 선: kubectl -> API, API -> etcd, watch 점선 */}
          <line x1={BOX.kubectl.x + BOX.kubectl.w + 2} y1={42} x2={API.x - 3} y2={42} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#aapArrow)" />
          <line x1={API.x + API.w + 2} y1={42} x2={BOX.etcd.x - 3} y2={42} stroke={MUTED} strokeWidth={1.5} markerEnd="url(#aapArrow)" />
          <line x1={BOX.ctrl.x + BOX.ctrl.w / 2} y1={BOX.ctrl.y} x2={BOX.ctrl.x + BOX.ctrl.w / 2} y2={API.y + API.h} stroke={MUTED} strokeWidth={1.4} strokeDasharray="3 3" />
          <line x1={BOX.sched.x + BOX.sched.w / 2} y1={BOX.sched.y} x2={BOX.sched.x + BOX.sched.w / 2} y2={API.y + API.h} stroke={MUTED} strokeWidth={1.4} strokeDasharray="3 3" />
          <path d={`M71 ${CHIP_Y} V146 H104 V66 H${API.x}`} fill="none" stroke={MUTED} strokeWidth={1.4} strokeDasharray="3 3" />
          <text x={100} y={142} textAnchor="end" className={s.ts} style={{fontSize: 10}}>
            watch
          </text>

          {/* kubectl */}
          {box('kubectl', 'kubectl', done ? '끝남' : '응답 대기', 'kubeconfig의 현재 context에 적힌 API 서버 주소와 인증서로 요청을 보냅니다. API 서버가 저장에 성공했다고 응답하면 끝납니다.')}

          {/* API 서버 */}
          <g {...tipProps('모든 읽기와 쓰기의 입구입니다. 들어온 요청은 인증, 인가, admission을 차례로 지나야 etcd에 저장됩니다. etcd에 직접 붙는 구성 요소는 API 서버뿐입니다.')}>
            <rect x={API.x} y={API.y} width={API.w} height={API.h} rx={8} fill={tint(MUTED, 4)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={API.x + 10} y={API.y + 18} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              kube-apiserver
            </text>
            <TipMark x={API.x + 10} y={API.y + 18} text="kube-apiserver" size={12.5} bold anchor="start" />
            <text x={API.x + API.w - 10} y={API.y + 18} textAnchor="end" className={s.ts} style={{fontSize: 10.5}}>
              :6443
            </text>
          </g>
          {API_CHIPS.map((c, i) => {
            const a = on(c.id);
            const x = chipX(i);
            return (
              <g key={c.id} {...tipProps(c.tip)}>
                <rect x={x} y={API.y + 32} width={CHIP_W} height={28} rx={6} fill={a ? tint(ACT, 22) : SURF} stroke={a ? ACT : MUTED} strokeWidth={a ? 2.2 : 1} pointerEvents="all" />
                <text x={x + CHIP_W / 2} y={API.y + 50} textAnchor="middle" className={s.ts} style={{fontSize: c.label.length > 4 ? 9.5 : 11, fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
                  {c.label}
                </text>
                {i < API_CHIPS.length - 1 ? (
                  <text x={x + CHIP_W + 2.5} y={API.y + 50} textAnchor="middle" className={s.ts} style={{fontSize: 10}}>
                    ›
                  </text>
                ) : null}
              </g>
            );
          })}

          {box('etcd', 'etcd', ':2379', '클러스터의 원하는 상태가 키-값으로 저장되는 곳입니다. Deployment는 /registry/deployments/rag/ingest-api 키에 들어갑니다.')}
          {box('ctrl', '컨트롤러 매니저', 'Deployment, ReplicaSet', 'Deployment, ReplicaSet 등 기본 컨트롤러가 도는 프로세스입니다. API 서버를 watch하다가 원하는 상태와 현재 상태가 다르면 오브젝트를 만들거나 지웁니다.')}
          {box('sched', '스케줄러', 'nodeName 정하기', 'nodeName이 빈 파드를 찾아 노드를 고르고 Binding으로 적습니다. 컨테이너를 띄우지는 않습니다.')}

          {/* 노드 미정 파드 */}
          {cur.pod === 'pending' ? (
            <g>
              <rect x={372} y={101} width={72} height={30} rx={15} fill={tint(WAIT, 16)} stroke={WAIT} strokeWidth={1.5} strokeDasharray="4 3" />
              <text x={408} y={113} textAnchor="middle" className={s.ts} style={{fontSize: 9.5, fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
                새 파드
              </text>
              <text x={408} y={125} textAnchor="middle" className={s.ts} style={{fontSize: 9.5}}>
                노드 미정
              </text>
            </g>
          ) : null}

          {/* node-2 */}
          <g {...tipProps('파드가 실제로 도는 워커 노드입니다. kubelet과 containerd는 노드의 systemd 서비스로 돕니다.')}>
            <rect x={NODE.x} y={NODE.y} width={NODE.w} height={NODE.h} rx={9} fill={tint(MUTED, 4)} stroke={MUTED} strokeWidth={1.2} pointerEvents="all" />
            <text x={NODE.x + 10} y={NODE.y + 17} className={s.t} style={{fontWeight: 700, fontSize: 12.5}}>
              node-2
            </text>
            <TipMark x={NODE.x + 10} y={NODE.y + 17} text="node-2" size={12.5} bold anchor="start" />
          </g>
          {NODE_CHIPS.map((c) => {
            const a = on(c.id);
            return (
              <g key={c.id} {...tipProps(c.tip)}>
                <rect x={c.x} y={CHIP_Y} width={c.w} height={CHIP_H} rx={6} fill={a ? tint(ACT, 22) : SURF} stroke={a ? ACT : MUTED} strokeWidth={a ? 2.2 : 1} pointerEvents="all" />
                <text x={c.x + c.w / 2} y={CHIP_Y + 18} textAnchor="middle" className={s.ts} style={{fontSize: 11, fontWeight: 700, fill: 'var(--ifm-font-color-base)'}}>
                  {c.label}
                </text>
              </g>
            );
          })}

          {/* 파드 */}
          {rank >= 2 ? (
            <g>
              <rect x={POD.x} y={POD.y} width={POD.w} height={POD.h} rx={10} fill={tint(podColor, 7)} stroke={podColor} strokeWidth={1.6} strokeDasharray={cur.pod === 'ready' ? undefined : '5 3'} />
              <text x={POD.x + 10} y={POD.y + 18} className={s.ts} style={{fontWeight: 700, fontSize: 11, fill: 'var(--ifm-font-color-base)'}}>
                파드 ingest-api-6f8b9c7d5-q7k2m
              </text>
              <text x={POD.x + POD.w - 10} y={POD.y + 18} textAnchor="end" className={s.ts} style={{fontWeight: 700, fontSize: 11, fill: podColor}}>
                {POD_STATE[cur.pod]}
              </text>
              {podChip(POD.x + 12, 120, rank >= 3 ? '볼륨 dump-storage' : '볼륨 준비 전', rank >= 3, WAIT)}
              {podChip(POD.x + 142, 120, rank >= 4 ? 'pause · 10.244.2.17' : '샌드박스 전', rank >= 4, WAIT)}
              {podChip(POD.x + 272, 120, rank >= 5 ? 'ingest-api :18083' : '컨테이너 전', rank >= 5, OK)}
              <text x={POD.x + POD.w / 2} y={POD.y + 88} textAnchor="middle" className={s.ts} style={{fontSize: 10.5}}>
                {rank >= 5 ? 'readiness 통과 → EndpointSlice에 준비됨으로 적힘' : rank >= 3 ? 'kubelet이 준비하는 중' : 'API에 nodeName: node-2가 적힘, kubelet이 받기 직전'}
              </text>
            </g>
          ) : (
            <text x={POD.x + POD.w / 2} y={POD.y + 52} textAnchor="middle" className={s.ts}>
              {rank === 1 ? '파드 오브젝트는 생겼지만 아직 이 노드에 배정되지 않음' : '아직 파드 오브젝트가 없음'}
            </text>
          )}
        </svg>
        {tipLayer}
      </div>
      <Stats>
        <Stat label="걸음" value={`${step + 1} / ${STEPS.length}`} />
        <Stat label="일하는 곳" value={ACTOR[cur.on[0]]} />
        <Stat label="kubectl" value={done ? 'configured, 끝남' : '응답 대기'} tone={done ? 'good' : undefined} />
        <Stat label="새 파드" value={POD_STATE[cur.pod]} tone={cur.pod === 'ready' ? 'good' : undefined} />
      </Stats>
      <Note>
        <b>{cur.title}</b>
        <br />
        {cur.msg}
      </Note>
    </Viz>
  );
}
