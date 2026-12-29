---
title: 컨트롤 플레인 구조 (Control Plane)
sidebar_position: 1
sidebar_custom_props:
  short: 컨트롤 플레인 구조
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ArchitectureControlPlaneDown from '@site/src/components/viz/infra/cluster/ArchitectureControlPlaneDown';
import ArchitectureApplyPath from '@site/src/components/viz/infra/cluster/ArchitectureApplyPath';
import Term from '@site/src/components/Term';

컨트롤 플레인은 클러스터 전체의 원하는 상태를 저장하고, 그 상태에 맞춰 파드를 어느 노드에 띄울지 정하는 구성 요소 묶음입니다. [쿠버네티스 개요](../kubernetes/kubernetes-basics.md)에서 API 서버, etcd, 스케줄러, 컨트롤러 매니저, kubelet의 이름과 역할을 한 줄씩 봤습니다. 이 페이지는 그 구성 요소들이 어디서 어떻게 실행되는지, `kubectl apply` 한 번이 어떤 순서로 그들을 거쳐 컨테이너가 되는지, 한 대가 멈춰도 클러스터가 버티게 하려면 몇 대가 필요한지를 봅니다. 2026년 12월 기준, 쿠버네티스 v1.37과 kubeadm으로 만든 클러스터를 기준으로 씁니다.

예제는 계속 namespace `rag`의 `ingest-api`(포트 18083)입니다. 클러스터는 컨트롤 플레인 노드 `cp-1`(10.0.0.10)과 워커 노드 `node-1`(10.0.0.21), `node-2`(10.0.0.22)로 이루어져 있다고 합시다.

이런 상황에서 쓰입니다.

- **apply는 됐는데 파드가 안 뜰 때**: 요청이 어느 구성 요소에서 멈췄는지 알아야 볼 로그를 고를 수 있습니다.
- **kubectl이 아예 응답하지 않을 때**: API 서버 자체가 파드라서 kubectl로는 고칠 수 없는 장애가 있습니다.
- **컨트롤 플레인을 몇 대로 꾸릴지 정할 때**: etcd의 과반 규칙 때문에 2대는 1대보다 나을 게 없습니다.
- **CKA 시험**: "Cluster Architecture, Installation & Configuration" 영역(25%)의 바탕입니다.

## 문제점

어느 아침 `kubectl -n rag get pods`가 이런 메시지를 내고 끝납니다.

```text
The connection to the server 10.0.0.10:6443 was refused - did you specify the right host or port?
```

컨트롤 플레인 노드 `cp-1`이 밤사이 디스크가 가득 차서 멈췄습니다. 그런데 EAI 담당자는 문서 전송이 잘 되고 있다고 합니다. 클러스터가 죽었는데 서비스는 살아 있습니다.

<ArchitectureControlPlaneDown />

그림처럼 컨트롤 플레인이 멈춰도 이미 떠 있는 파드는 노드에서 계속 돕니다. 컨테이너를 실행하는 것은 각 노드의 kubelet과 컨테이너 런타임이고, Service로 가는 트래픽 규칙도 각 노드에 이미 깔려 있기 때문입니다. 대신 이런 일이 생깁니다.

1. **바꿀 수 없다**: 새 이미지 배포, replicas 조정, Secret 교체 모두 API 서버를 거쳐야 하므로 막힙니다.
2. **옮길 수 없다**: `node-2`가 이어서 멈추면 그 위의 파드를 다른 노드로 옮길 컨트롤러와 스케줄러가 없습니다. 컨테이너만 죽은 경우라면 kubelet이 같은 노드에서 다시 띄웁니다.
3. **kubectl로 고칠 수 없다**: API 서버도 `cp-1` 위의 파드라서, 고치려면 노드에 ssh로 들어가 kubelet과 컨테이너 런타임을 직접 봐야 합니다.

어느 구성 요소가 무엇을 맡는지, 어디에 떠 있는지를 알아야 이런 상황에서 볼 곳을 고를 수 있습니다. 그리고 한 대가 멈춰도 클러스터가 계속 바뀔 수 있게 하려면 컨트롤 플레인을 여러 대로 꾸려야 합니다.

## 구성 요소와 실행 위치

kubeadm으로 만든 클러스터에서 각 구성 요소가 어떻게 실행되는지 정리합니다. 이 차이가 장애 때 어디를 볼지를 정합니다.

| 구성 요소 | 자리 | 실행 방식 | 포트 | 멈추면 |
| --- | --- | --- | --- | --- |
| kube-apiserver | 컨트롤 플레인 | <Term>스태틱 파드</Term> | 6443 | kubectl, 컨트롤러, kubelet 모두 상태를 읽고 쓰지 못함 |
| etcd | 컨트롤 플레인 | 스태틱 파드 | 2379(클라이언트), 2380(멤버끼리) | API 서버가 읽기·쓰기 실패 |
| kube-scheduler | 컨트롤 플레인 | 스태틱 파드 | 10259 | 새 파드가 Pending에 머묾 |
| kube-controller-manager | 컨트롤 플레인 | 스태틱 파드 | 10257 | replicas가 줄어도 다시 채우지 않음, Deployment 갱신 멈춤 |
| cloud-controller-manager | 컨트롤 플레인 | Deployment 등(클라우드만) | 10258 | LoadBalancer Service, 노드 정보 갱신 멈춤 |
| kubelet | 모든 노드 | systemd 서비스 | 10250 | 그 노드의 파드 관리 중단, 노드가 NotReady |
| 컨테이너 런타임(containerd) | 모든 노드 | systemd 서비스 | 소켓 `/run/containerd/containerd.sock` | 그 노드에서 컨테이너를 만들지 못함 |
| kube-proxy | 모든 노드 | DaemonSet | 10256(헬스) | 그 노드의 Service 규칙 갱신 멈춤 |
| CoreDNS | 아무 노드 | Deployment | 53 | Service 이름 찾기 실패 |

크게 세 갈래입니다. 컨트롤 플레인 구성 요소는 kubelet이 파일을 읽어 띄우는 스태틱 파드이고, kubelet과 containerd는 노드의 systemd 서비스이며, kube-proxy와 CoreDNS는 보통의 쿠버네티스 오브젝트입니다. 그래서 kubelet이 멈추면 `systemctl`과 `journalctl`로 보고, API 서버가 멈추면 `crictl`과 매니페스트 파일로 보고, CoreDNS가 멈추면 `kubectl`로 봅니다.

각 구성 요소를 한 문단씩 살펴봅니다.

- **kube-apiserver**: 모든 읽기와 쓰기의 입구이고 etcd에 직접 붙는 유일한 구성 요소입니다. 상태를 갖지 않아서 여러 대를 띄워 로드 밸런서 뒤에 나란히 둘 수 있습니다.
- **etcd**: 오브젝트를 키-값으로 저장하는 분산 저장소입니다. 클러스터 상태의 원본은 여기 한 곳뿐이라 백업 대상도 여기입니다. → [etcd 백업과 복구](./etcd-backup.md)
- **kube-scheduler**: `spec.nodeName`이 빈 파드를 찾아 노드를 고릅니다. 컨테이너를 띄우지는 않고 "어디서"만 정합니다. → [스케줄링](../workloads/scheduling.md)
- **kube-controller-manager**: Deployment, ReplicaSet, Node, Job, EndpointSlice, ServiceAccount 등 기본 컨트롤러 수십 개를 한 프로세스에서 돌립니다.
- **cloud-controller-manager**: 클라우드 API를 불러야 하는 컨트롤러(노드가 클라우드에서 지워졌는지 확인, LoadBalancer 만들기, 라우트 설정)를 따로 떼어 낸 것입니다. 온프레미스 kubeadm 클러스터에는 보통 없습니다.
- **kubelet**: 자기 노드에 배정된 파드를 컨테이너 런타임에 맡겨 띄우고, 프로브를 돌리고, 상태를 API 서버에 보고합니다. 노드의 생사 신호도 kubelet이 `kube-node-lease` namespace의 Lease를 갱신해서 보냅니다.
- **kube-proxy**: Service와 EndpointSlice를 지켜보다가 노드의 iptables나 nftables 규칙을 고칩니다. 패킷을 직접 나르지는 않습니다. → [클러스터 네트워킹](./cluster-networking.md)
- **컨테이너 런타임**: 이미지를 받고 컨테이너를 만듭니다. kubelet과는 <Term>CRI</Term>라는 gRPC 규격으로 이야기합니다.

## kubectl apply 한 번이 컨테이너가 되기까지

`ingest-api`의 이미지 tag를 `20261216.092613`으로 바꿔 apply했다고 합시다. 명령은 1초 안에 `deployment.apps/ingest-api configured`를 찍고 끝나지만 새 컨테이너가 요청을 받기까지는 열 단계쯤을 더 거칩니다. 아래 그림에서 단추로 한 단계씩 넘기며 따라갑니다.

<ArchitectureApplyPath />

그림의 step을 세 구간으로 나눠 봅니다.

### API 서버 안: 인증, 인가, admission, 저장 (1~5 step)

kubectl은 kubeconfig의 현재 context에서 서버 주소 `https://10.0.0.10:6443`과 클라이언트 인증서를 꺼내 HTTPS로 PATCH 요청을 보냅니다. API 서버는 이 요청을 네 관문에 차례로 통과시킵니다.

1. **인증**: "누구인가". 클라이언트 인증서라면 CN이 사용자 이름, O가 그룹이 됩니다. kubeadm이 만든 `admin.conf`의 인증서는 `kubeadm:cluster-admins` 그룹입니다.
2. **인가**: "이 사용자가 `rag`의 deployments를 patch해도 되나". kubeadm은 API 서버에 `--authorization-mode=Node,RBAC`을 겁니다. 권한이 없으면 여기서 403이 납니다. → [인증과 RBAC](./rbac.md)
3. **<Term>admission</Term>**: 저장 직전에 요청을 고치거나(mutating) 거절하는(validating) 플러그인들입니다. 기본값 채우기, ServiceAccount 붙이기, ResourceQuota 확인, Pod Security 검사 등이 여기서 돕니다. → [파드 보안](./pod-security.md)
4. **etcd 저장**: 통과한 오브젝트를 `/registry/deployments/rag/ingest-api` 키에 씁니다. 저장될 때마다 `resourceVersion`이 올라갑니다.

여기까지가 kubectl이 기다리는 범위입니다. 저장에 성공하면 API 서버가 응답하고 kubectl은 끝납니다.

권한 확인은 시험에서도 실무에서도 바로 쓰입니다.

```bash
kubectl auth can-i patch deployments -n rag                    # 내 권한
kubectl auth can-i create pods -n rag --as=system:serviceaccount:rag:default
```

admission의 순서에서 흔히 헷갈리는 점이 하나 있습니다. Deployment를 apply할 때 admission을 통과하는 것은 Deployment 오브젝트입니다. 파드는 그 뒤에 컨트롤러가 따로 만드는데, 그때 파드 생성 요청이 다시 admission을 거칩니다. namespace의 Pod Security 수준을 어기는 파드라면 apply는 성공하고(경고만 찍힐 수 있습니다) 파드는 하나도 생기지 않습니다. 그 거절은 ReplicaSet의 이벤트에 남습니다.

```bash
kubectl -n rag describe rs -l app=ingest-api | tail -5
#   Warning  FailedCreate  ...  replicaset-controller  Error creating: pods "ingest-api-..." is forbidden: violates PodSecurity "restricted:latest": ...
```

### 컨트롤러와 스케줄러: watch로 깨어남 (6~7 step)

컨트롤러 매니저와 스케줄러는 API 서버에 주기적으로 물어보지 않습니다. 시작할 때 목록을 한 번 받고(list) 그 뒤로 바뀐 것만 흘려 받는 <Term k="쿠버네티스 watch">watch</Term> 연결을 열어 둡니다. etcd에 Deployment가 바뀌었다는 소식이 watch로 오면 이렇게 이어집니다.

- **Deployment 컨트롤러**: 파드 템플릿이 바뀌었으니 새 ReplicaSet `ingest-api-6f8b9c7d5`를 만들고 롤링 업데이트 규칙에 따라 새 것의 replicas를 0에서 1로 올립니다. → [파드와 디플로이먼트](../kubernetes/pod-deployment.md)
- **ReplicaSet 컨트롤러**: 새 ReplicaSet의 원하는 수 1, 지금 수 0을 보고 파드 오브젝트 하나를 만듭니다. 이 파드의 `spec.nodeName`은 비어 있습니다.
- **스케줄러**: nodeName이 빈 파드가 watch로 들어오면 노드를 거릅니다(filter). 자원이 모자라거나 taint를 견디지 못하는 노드를 빼고 남은 `node-1`, `node-2`에 점수를 매깁니다(score). `node-2`가 이기면 Binding이라는 하위 자원을 API 서버에 보내 `spec.nodeName: node-2`를 적게 합니다.

컨트롤러도 스케줄러도 노드에 명령을 보내지 않고 API 서버에 오브젝트를 쓰기만 했다는 점을 기억합니다. 다음 step은 그 기록을 보는 쪽이 이어받습니다.

### 노드 안: kubelet, CSI, CRI, CNI (8~10 step)

`node-2`의 kubelet은 "nodeName이 node-2인 파드"를 watch하고 있다가 새 파드를 받습니다. 이 노드에서 일은 이 순서로 진행됩니다.

1. **볼륨 준비(<Term>CSI</Term>)**: 파드가 쓰는 PVC `dump-storage`가 연결된 볼륨을 노드에 마운트합니다. 저장소 종류마다 다른 드라이버가 CSI(Container Storage Interface) 규격으로 이 일을 맡고, kubelet은 규격대로 "이 볼륨을 이 경로에 붙여 달라"고 부릅니다. 볼륨이 준비되지 않으면 컨테이너 단계로 넘어가지 않고 `ContainerCreating`에 머뭅니다. → [스토리지 심화](./storage-deep.md)
2. **파드 샌드박스(CRI)**: kubelet이 `/run/containerd/containerd.sock`으로 containerd에 RunPodSandbox를 부릅니다. containerd는 파드의 네트워크 namespace를 쥐고 있을 작은 pause 컨테이너를 먼저 띄웁니다.
3. **IP 받기(<Term>CNI</Term>)**: containerd가 `/etc/cni/net.d`의 설정을 읽어 CNI 플러그인을 부르고, 플러그인이 파드에 `10.244.2.17` 같은 IP를 붙이고 경로를 깝니다. CNI 플러그인이 설치되지 않은 노드에서는 여기서 막혀 노드가 NotReady로 남습니다.
4. **이미지와 컨테이너**: 이미지를 받고 `ingest-api` 컨테이너를 만들어 시작합니다. 이어서 kubelet이 readinessProbe를 돌리고 통과하면 파드의 Ready 조건을 API 서버에 보고합니다.

마지막으로 EndpointSlice 컨트롤러가 Service `ingest-api`의 EndpointSlice에 `10.244.2.17:18083`을 적고, 파드가 Ready가 되면 그 주소의 ready 조건을 true로 바꿉니다. 모든 노드의 kube-proxy가 이것을 보고 규칙을 고치면 그때부터 요청이 새 파드로 갑니다.

이 흐름을 알면 `describe`의 Events를 읽는 눈이 생깁니다. `FailedScheduling`이면 스케줄러 단계, `FailedMount`면 CSI 단계, `FailedCreatePodSandBox`면 CRI·CNI 단계, `ErrImagePull`이면 이미지 단계에서 멈춘 것입니다. → [장애 확인](../kubernetes/troubleshooting.md)

## 스태틱 파드와 /etc/kubernetes/manifests

API 서버를 파드로 띄우려면 API 서버가 있어야 할 것 같습니다. kubeadm은 이 닭과 달걀 문제를 kubelet의 기능 하나로 풉니다. kubelet은 API 서버와 상관없이 지정된 디렉터리의 매니페스트 파일을 읽어 그대로 파드를 띄웁니다. 이렇게 뜬 파드가 스태틱 파드입니다.

```bash
# cp-1에서
grep staticPodPath /var/lib/kubelet/config.yaml
#   staticPodPath: /etc/kubernetes/manifests
ls /etc/kubernetes/manifests
#   etcd.yaml  kube-apiserver.yaml  kube-controller-manager.yaml  kube-scheduler.yaml
```

스태틱 파드는 이렇게 다룹니다.

- **고치기**: 파일을 고쳐 저장하면 kubelet이 알아채고 파드를 새로 만듭니다. 다시 apply할 필요가 없습니다. kubelet은 이 디렉터리를 20초쯤마다 다시 읽습니다.
- **멈추기**: 파일을 디렉터리 밖으로 옮기면 파드가 내려가고 다시 넣으면 올라옵니다.
- **API에서 보이는 모습**: kubelet은 API 서버에 같은 내용의 미러 파드를 만들어 `kubectl -n kube-system get pods`에 `kube-apiserver-cp-1`처럼 노드 이름을 붙여 보여 줍니다. 미러 파드는 그림자라서 `kubectl delete`로 지워도 kubelet이 곧 다시 만듭니다.

API 서버가 멈추면 kubectl이 안 되므로 노드에서 직접 봅니다.

```bash
sudo crictl ps -a | grep kube-apiserver          # 컨테이너가 뜨다 죽는지
sudo crictl logs <컨테이너 ID>                    # 마지막 오류
sudo journalctl -u kubelet --since "10 min ago"  # 매니페스트 YAML 오류는 여기 남음
```

매니페스트에 YAML 문법 오류가 있으면 컨테이너가 아예 만들어지지 않으므로 `crictl ps -a`에도 나오지 않고, kubelet 로그에만 남습니다. 플래그 오타처럼 컨테이너가 뜬 뒤에 죽는 오류는 `crictl logs`에 남습니다.

## 고가용성 컨트롤 플레인

문제점 절의 장애를 막으려면 컨트롤 플레인을 여러 대로 꾸립니다. 구성 요소마다 여러 대를 쓰는 방식이 다릅니다.

| 구성 요소 | 여러 대일 때 | 이유 |
| --- | --- | --- |
| kube-apiserver | 모두 동시에 일함(active-active), 앞에 로드 밸런서 | 상태가 없어 누가 받아도 같음 |
| etcd | 모두 일하지만 쓰기는 리더 한 대가 정하고 과반이 동의해야 확정 | 데이터가 어긋나면 안 됨 |
| kube-scheduler, kube-controller-manager | 한 대만 일하고 나머지는 대기(리더 선출) | 둘이 같은 파드를 따로 만들면 안 됨 |

kubeadm은 두 가지 배치를 지원합니다. 컨트롤 플레인 노드마다 etcd를 함께 올리는 stacked 방식과, etcd를 별도 서버 3대 이상에 따로 두는 external 방식입니다. stacked는 서버가 적게 들지만 노드 하나를 잃으면 API 서버와 etcd 멤버를 함께 잃습니다. 어느 쪽이든 kubelet과 kubectl은 개별 노드가 아니라 로드 밸런서 주소(예: `10.0.0.100:6443`)로 붙습니다. 이 주소는 `kubeadm init --control-plane-endpoint`로 정하고, 처음에 이것 없이 한 대로 만든 클러스터는 kubeadm으로 고가용성 구성으로 바꿀 수 없습니다. → [kubeadm 설치와 업그레이드](./kubeadm.md)

### etcd 쿼럼: 몇 대까지 잃어도 되나

etcd는 쓰기를 확정하려면 멤버의 과반이 동의해야 합니다. 이 과반을 <Term>쿼럼</Term>이라고 합니다. 멤버가 N대이면 쿼럼은 N/2를 내림한 값에 1을 더한 값이고, 견딜 수 있는 고장 수는 N에서 쿼럼을 뺀 값입니다.

| 멤버 수 | 쿼럼 | 잃어도 되는 대수 |
| --- | --- | --- |
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |

3대면 1대, 5대면 2대까지 잃어도 됩니다. 2대는 1대보다 나을 게 없습니다. 한 대만 잃어도 남은 1대는 2의 과반이 아니어서 쓰기가 멈추고, 고장 날 수 있는 서버는 두 배가 됩니다. 4대도 3대와 견디는 수가 같은데 동의를 받아야 할 멤버만 늘어납니다. 그래서 etcd는 홀수로 꾸리고, 공식 문서는 운영 환경에 5대를 권합니다.

stacked 구성의 컨트롤 플레인 3대에서 `cp-2`가 꺼지면 etcd 멤버가 2대 남고 쿼럼 2를 채우므로 클러스터는 계속 바뀝니다. 이어서 `cp-3`까지 꺼지면 1대만 남아 쿼럼을 못 채우고, etcd가 쓰기를 거부하므로 API 서버도 쓰기 요청에 실패합니다. 문제점 절의 그림과 같은 상태가 됩니다. 떠 있던 파드는 그대로 돌고, 바꾸는 일만 멈춥니다.

### 리더 선출

kube-scheduler와 kube-controller-manager는 여러 대를 띄워도 한 대만 일합니다. 누가 일할지는 `kube-system` namespace의 Lease 오브젝트로 정합니다. 먼저 Lease를 잡은 인스턴스가 리더가 되어 2초 간격으로 갱신을 시도하고, 10초 안에 갱신하지 못하면 스스로 물러나며, 다른 인스턴스는 Lease가 15초 동안 갱신되지 않으면 가져갑니다(기본값). 이 방식이 <Term>리더 선출</Term>입니다.

```bash
kubectl -n kube-system get lease
#   NAME                      HOLDER                                     AGE
#   kube-controller-manager   cp-2_4f1c...                               30d
#   kube-scheduler            cp-1_9a7e...                               30d
#   apiserver-xxxxxxxx        apiserver-xxxxxxxx_...                     30d
```

HOLDER가 지금 일하는 인스턴스입니다. 스케줄러가 이상하게 동작할 때 `cp-1`의 스케줄러 로그만 보고 있었는데 실제 리더는 `cp-2`였다면 엉뚱한 로그를 본 셈입니다. API 서버 항목(`apiserver-` 접두사)은 리더 선출이 아니라 각 API 서버가 "나 살아 있다"를 알리는 신원 Lease입니다.

## 인증서와 kubeconfig 위치

구성 요소끼리는 모두 TLS 인증서로 서로를 확인합니다. kubeadm은 인증서를 `/etc/kubernetes/pki`에, 구성 요소용 kubeconfig를 `/etc/kubernetes`에 둡니다.

```text
/etc/kubernetes/
├── admin.conf                 # kubectl 관리자용 (kubeadm:cluster-admins 그룹)
├── super-admin.conf           # RBAC를 건너뛰는 비상용. 따로 보관
├── controller-manager.conf    # 컨트롤러 매니저가 API 서버에 붙을 때
├── scheduler.conf             # 스케줄러가 API 서버에 붙을 때
├── kubelet.conf               # kubelet이 API 서버에 붙을 때 (인증서는 /var/lib/kubelet/pki)
├── manifests/                 # 스태틱 파드 매니페스트
└── pki/
    ├── ca.crt, ca.key                       # 클러스터 CA (10년)
    ├── apiserver.crt                        # API 서버의 서버 인증서 (1년)
    ├── apiserver-kubelet-client.crt         # API 서버가 kubelet에 붙을 때
    ├── apiserver-etcd-client.crt            # API 서버가 etcd에 붙을 때
    ├── front-proxy-ca.crt, front-proxy-client.crt
    ├── sa.key, sa.pub                       # ServiceAccount token 서명 키
    └── etcd/
        ├── ca.crt, ca.key                   # etcd 전용 CA
        ├── server.crt, peer.crt             # etcd 서버, 멤버끼리
        └── healthcheck-client.crt
```

CA를 둘로 나눈 데 뜻이 있습니다. etcd는 별도의 CA(`pki/etcd/ca.crt`)로 서명한 인증서만 받으므로, 클러스터 CA로 만든 사용자 인증서로는 etcd에 붙을 수 없습니다. 그래서 etcd 백업 명령에 `pki/etcd/` 아래 파일을 넘깁니다. 인증서 기본 유효 기간은 1년이고 만료되면 API 서버가 etcd나 kubelet에 붙지 못합니다. 갱신은 [kubeadm 설치와 업그레이드](./kubeadm.md)에서 다룹니다.

## 시험에서는

CKA 커리큘럼 v1.37의 "Cluster Architecture, Installation & Configuration"(25%)과 "Troubleshooting"(30%)이 이 페이지의 범위입니다. CKAD에는 컨트롤 플레인 운영이 들어가지 않습니다. 자주 나오는 과제 형태와 쓰는 명령입니다.

- **스태틱 파드 만들기**: 특정 노드에 ssh로 들어가 스태틱 파드를 띄우는 과제입니다. 매니페스트를 손으로 쓰지 말고 만들어서 옮깁니다.

  ```bash
  kubectl run log-agent --image=busybox:1.37 --dry-run=client -o yaml \
    --command -- sh -c 'tail -f /dev/null' > log-agent.yaml
  scp log-agent.yaml node-1:/tmp/ && ssh node-1 'sudo mv /tmp/log-agent.yaml /etc/kubernetes/manifests/'
  ```

  노드마다 `staticPodPath`가 다를 수 있으니 `/var/lib/kubelet/config.yaml`부터 확인합니다.
- **고장 난 컨트롤 플레인 살리기**: kube-apiserver 매니페스트의 플래그나 인증서 경로가 틀어진 상태가 주어집니다. `crictl ps -a`, `crictl logs`, `journalctl -u kubelet` 순으로 보고 매니페스트를 고칩니다. 고친 뒤 API 서버가 다시 뜨기까지 1분 가까이 걸릴 수 있으니 `watch crictl ps`로 기다립니다.
- **구성 요소 상태 보기**: `kubectl get --raw='/readyz?verbose'`는 API 서버가 스스로 점검한 항목(etcd 연결 포함)을 줄마다 보여 줍니다.

자주 틀리는 지점입니다.

- **ssh를 잊는다**: 시험은 여러 클러스터와 노드를 오갑니다. 스태틱 파드 파일은 그 파드를 띄울 노드에 두어야 합니다. 작업 노드에 두면 엉뚱한 노드에 뜹니다.
- **매니페스트를 고친 뒤 kubectl apply를 한다**: 스태틱 파드는 API로 관리되지 않습니다. 파일 저장이 곧 적용입니다.
- **백업 파일을 manifests 안에 둔다**: `kube-apiserver.yaml.bak`도 kubelet은 매니페스트로 읽으려고 할 수 있습니다. 백업은 디렉터리 밖에 둡니다.

## 정리

1. 컨트롤 플레인이 멈춰도 떠 있는 파드는 계속 돎
   - 컨테이너는 노드의 kubelet과 런타임이, 트래픽 규칙은 노드의 kube-proxy가 맡음. 멈추는 것은 바꾸기와 옮기기
2. 실행 방식이 셋으로 갈림
   - API 서버, etcd, 스케줄러, 컨트롤러 매니저는 스태틱 파드. kubelet과 containerd는 systemd. kube-proxy와 CoreDNS는 보통 오브젝트
   - 스태틱 파드는 `/etc/kubernetes/manifests`의 파일을 고치면 kubelet이 다시 띄움. API 서버가 죽으면 `crictl`과 `journalctl`로 봄
3. apply 한 번의 경로
   - 인증 → 인가 → admission → etcd 저장까지가 kubectl이 기다리는 범위
   - 그 뒤 컨트롤러가 ReplicaSet과 파드를 만들고, 스케줄러가 nodeName을 정하고, kubelet이 CSI로 볼륨, CRI로 샌드박스, CNI로 IP를 준비한 뒤 컨테이너를 띄움
   - 파드의 admission 거절은 apply가 아니라 ReplicaSet 이벤트에 남음
4. 고가용성은 구성 요소마다 방식이 다름
   - API 서버는 로드 밸런서 뒤 나란히, 스케줄러와 컨트롤러 매니저는 Lease로 리더 한 대
   - etcd는 과반 동의. 3대면 1대, 5대면 2대까지 잃어도 됨. 2대와 4대는 이득이 없음
5. 인증서는 `/etc/kubernetes/pki`, etcd는 별도 CA를 씀

## 퀴즈

<Quiz items={[
  {ask: 'stacked 구성의 컨트롤 플레인 5대 중 2대가 동시에 꺼졌습니다. kubectl -n rag scale deploy ingest-api --replicas=2는 어떻게 됩니까?', opts: ['성공한다. etcd 멤버 3대가 남아 쿼럼 3을 채운다', '실패한다. 5대 중 2대를 잃으면 과반이 무너진다', '읽기만 되고 쓰기는 실패한다'], ans: 0, why: '멤버 5대의 쿼럼은 5/2를 내림한 2에 1을 더한 3입니다. 3대가 남아 있으니 쓰기가 확정됩니다. 남은 API 서버 3대도 로드 밸런서 뒤에서 요청을 받습니다. 한 대가 더 꺼져 2대가 되면 그때부터 쓰기가 멈춥니다.'},
  {ask: 'Pod Security 수준이 restricted인 namespace rag에 root로 도는 컨테이너를 쓰는 Deployment를 apply했습니다. 경고 한 줄과 함께 configured가 나왔는데 파드가 하나도 없습니다. 거절 사유는 어디서 찾습니까?', opts: ['kube-scheduler 로그의 FailedScheduling', 'ReplicaSet의 이벤트에 남은 FailedCreate', 'node-2의 kubelet 로그'], ans: 1, why: 'apply 때 admission을 거친 것은 Deployment 오브젝트입니다. 파드는 ReplicaSet 컨트롤러가 나중에 만들고, 그 파드 생성 요청이 admission에서 거절됩니다. 파드 오브젝트가 생기지 않았으니 스케줄러와 kubelet은 이 파드를 본 적이 없습니다.'},
  {ask: 'cp-1에서 kube-apiserver.yaml의 --etcd-servers 값을 잘못 고쳐 저장했더니 kubectl이 응답하지 않습니다. 가장 알맞은 다음 행동은 무엇입니까?', opts: ['kubectl -n kube-system delete pod kube-apiserver-cp-1', 'crictl ps -a와 crictl logs로 오류를 확인하고 매니페스트 파일을 고쳐 저장한다', 'kubectl apply -f /etc/kubernetes/manifests/kube-apiserver.yaml'], ans: 1, why: 'API 서버가 죽었으니 kubectl 명령은 모두 실패합니다. 스태틱 파드는 kubelet이 파일을 읽어 띄우므로 노드에서 컨테이너 로그로 원인을 보고 파일을 고치면 kubelet이 다시 띄웁니다.'},
]} />

## 영상으로 보기

- [\[따배쿠\] 4-1. 쿠버네티스 아키텍처 - Kubernetes 동작원리](https://www.youtube.com/watch?v=Iue9TC13vPQ): TTABAE-LEARN, 약 20분

<details>
<summary>더 깊이: watch와 resourceVersion, admission의 세부 순서, CSI attach, 조정된 리더 선출, 참고한 공식 문서</summary>

**watch는 resourceVersion으로 이어 받습니다.** 컨트롤러는 informer라는 클라이언트 라이브러리로 list를 한 번 하고 응답의 `resourceVersion` 이후 변경만 watch로 받습니다. 연결이 끊기면 마지막으로 본 resourceVersion부터 다시 watch를 엽니다. 너무 오래 끊겨 그 버전이 etcd에서 compaction으로 지워졌으면 410 Gone을 받고 list부터 다시 합니다. 컨트롤러가 놓친 이벤트가 있어도 원하는 상태와 현재 상태를 다시 비교하므로 결과가 어긋나지 않습니다. API 서버도 etcd에 watch를 열어 두고, 받은 변경을 watch cache에 담아 여러 클라이언트에 나눠 줍니다.

**admission의 세부 순서.** 인증과 인가를 지난 요청은 mutating admission(내장 플러그인, MutatingAdmissionPolicy, mutating webhook) → 스키마 검증 → validating admission(내장 플러그인, ValidatingAdmissionPolicy, validating webhook)을 거쳐 저장됩니다. 어느 단계든 하나가 거절하면 요청 전체가 거절됩니다. webhook이 응답하지 않으면 `failurePolicy`에 따라 요청이 막힐 수 있어서, 정책 엔진을 설치한 뒤 API 쓰기가 갑자기 느려지거나 실패하면 webhook부터 의심합니다. → [정책 엔진](../ecosystem/policy.md)

**kubelet은 자기 노드 것만 봅니다.** Node 인가 모드와 NodeRestriction admission 플러그인이 함께 kubelet이 자기 노드에 배정된 파드와 그 파드가 쓰는 Secret, ConfigMap만 읽고, 자기 Node 오브젝트만 고치게 제한합니다. 노드 하나가 털려도 다른 노드의 Secret을 읽지 못하게 하려는 장치입니다.

**블록 볼륨은 attach가 먼저입니다.** 클라우드 디스크처럼 노드에 붙여야 하는 볼륨은 kube-controller-manager의 attach/detach 컨트롤러가 VolumeAttachment 오브젝트를 만들고, CSI 드라이버의 external-attacher가 실제로 붙입니다. 그다음 kubelet이 노드에서 마운트합니다. NFS처럼 네트워크로 바로 마운트하는 볼륨은 attach 단계가 없습니다.

**조정된 리더 선출.** v1.33부터 beta인 `CoordinatedLeaderElection` 기능은 업그레이드 중에 버전이 낮은 인스턴스가 리더가 되도록 API 서버가 리더를 골라 줍니다(LeaseCandidate 오브젝트). 2026년 12월 기준 v1.37 문서에서도 beta이고 기본으로 꺼져 있어서, 켜지 않으면 위에서 본 "먼저 잡은 쪽이 리더" 방식으로 돕니다.

**etcd 안에서도 리더가 있습니다.** etcd 멤버들은 Raft 합의 알고리즘으로 리더 한 대를 뽑고, 쓰기는 리더가 받아 다른 멤버에게 복제한 뒤 과반이 기록하면 확정합니다. 리더가 사라지면 남은 멤버가 과반으로 새 리더를 뽑습니다. 이 리더 선출은 위의 Lease 방식과 별개입니다.

참고한 공식 문서(2026년 12월 기준, v1.37)

- 클러스터 구성 요소: https://kubernetes.io/docs/concepts/overview/components/
- API 접근 제어(인증, 인가, admission): https://kubernetes.io/docs/concepts/security/controlling-access/
- admission 컨트롤러: https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/
- 스태틱 파드: https://kubernetes.io/docs/tasks/configure-pod-container/static-pod/
- Lease(노드 하트비트, 리더 선출, API 서버 신원): https://kubernetes.io/docs/concepts/architecture/leases/
- 조정된 리더 선출(v1.33 beta, 기본 꺼짐): https://kubernetes.io/docs/concepts/cluster-administration/coordinated-leader-election/
- 고가용성 토폴로지와 구성: https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/ha-topology/ , https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/high-availability/
- etcd 운영(홀수 멤버, 5대 권장): https://kubernetes.io/docs/tasks/administer-cluster/configure-upgrade-etcd/
- etcd 고장 허용(N-1)/2: https://etcd.io/docs/v3.6/op-guide/recovery/ , https://etcd.io/docs/v3.6/faq/
- 포트와 프로토콜: https://kubernetes.io/docs/reference/networking/ports-and-protocols/
- 인증서 위치와 기간: https://kubernetes.io/docs/setup/best-practices/certificates/ , https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-certs/
- CRI, 컨테이너 런타임 소켓: https://kubernetes.io/docs/setup/production-environment/container-runtimes/
- CKA 커리큘럼(v1.37): https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/ , https://github.com/cncf/curriculum

</details>
