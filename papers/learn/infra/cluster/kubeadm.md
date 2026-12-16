---
title: kubeadm 설치와 업그레이드 (kubeadm)
sidebar_position: 2
sidebar_custom_props:
  short: kubeadm
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KubeadmUpgradeSkew from '@site/src/components/viz/infra/cluster/KubeadmUpgradeSkew';
import Term from '@site/src/components/Term';

<Term>kubeadm</Term>은 리눅스 서버 몇 대를 쿠버네티스 클러스터로 묶고, 나중에 그 클러스터의 버전을 올리는 공식 도구입니다. `kubeadm init`이 첫 컨트롤 플레인을 세우고, `kubeadm join`이 나머지 노드를 붙이고, `kubeadm upgrade`가 버전을 올립니다. 서버를 만드는 일, 컨테이너 런타임과 패키지를 까는 일, 파드 네트워크(CNI)를 고르는 일은 하지 않습니다. 이 페이지는 사람이 해야 하는 준비와 kubeadm이 하는 일을 나눠서 봅니다.

2026년 12월 기준 최신 마이너 버전은 v1.37(패치 1.37.4)이고 지원되는 버전은 1.37, 1.36, 1.35입니다. 예제 클러스터는 [컨트롤 플레인 구조](./architecture.md)와 같습니다. 컨트롤 플레인 `cp-1`(10.0.0.10), 워커 `node-1`(10.0.0.21), `node-2`(10.0.0.22)에 namespace `rag`의 `ingest-api`와 `agent-api`가 돕니다.

이런 상황에서 쓰입니다.

- **사내 서버에 클러스터 세우기**: 클라우드의 매니지드 서비스를 쓸 수 없는 온프레미스 환경입니다. → [매니지드 쿠버네티스](../ecosystem/managed-kubernetes.md)
- **노드 늘리기**: 새 서버를 사 와서 워커로 붙입니다. 처음 받은 join 명령은 24시간 뒤 쓸 수 없게 됩니다.
- **버전 올리기**: 마이너 버전은 1년 남짓 지원되므로 해마다 몇 번은 올려야 합니다.
- **인증서 만료**: 1년 동안 업그레이드를 안 하면 어느 날 kubectl이 인증서 오류를 냅니다.
- **CKA 시험**: kubeadm으로 클러스터 만들기와 관리하기, 고가용성 컨트롤 플레인 구성이 커리큘럼 항목입니다.

## 한계

1.36으로 돌던 클러스터를 1.37로 올리려고 모든 노드에서 `sudo apt-get update && sudo apt-get upgrade`를 실행하면 아무것도 올라가지 않습니다. kubeadm 설치 안내대로 세 패키지를 `apt-mark hold`로 묶어 두었고 패키지 저장소 주소에도 `v1.36`이 박혀 있기 때문입니다. 둘 다 실수로 버전이 넘어가는 것을 막는 장치입니다.

장치를 풀고 패키지를 올려도 순서가 틀리면 문제가 생깁니다. 워커의 kubelet을 먼저 1.37로 올리면 kubelet이 API 서버(1.36)보다 새것이 되는데, 이 조합은 지원되지 않습니다. 1.35에서 1.37로 한 번에 건너뛰는 것도 지원되지 않습니다. 구성 요소마다 서로 얼마나 버전이 달라도 되는지 정한 규칙이 <Term>버전 차이 정책</Term>(version skew policy)입니다.

<KubeadmUpgradeSkew />

그림 위쪽이 업그레이드 경로입니다. 마이너 버전은 한 번에 하나씩만 올립니다. 아래쪽은 API 서버가 1.37일 때 각 구성 요소가 가질 수 있는 버전입니다. 이 표가 업그레이드 순서를 정합니다.

1. **API 서버가 가장 먼저**: kubelet, 스케줄러, 컨트롤러 매니저는 API 서버보다 새것이면 안 되므로 API 서버부터 올립니다.
2. **컨트롤 플레인의 나머지가 바로 뒤**: 스케줄러와 컨트롤러 매니저는 API 서버보다 한 단계까지만 뒤처질 수 있습니다. `kubeadm upgrade apply`가 이 넷을 한 번에 올립니다.
3. **kubelet은 나중에, 노드 하나씩**: kubelet은 세 단계까지 뒤처져도 되므로 노드를 하나씩 비우며 천천히 올립니다.

## 설치 전 준비: 노드마다

kubeadm은 준비가 된 서버에서만 돕니다. 아래는 모든 노드(컨트롤 플레인과 워커)에서 할 일입니다.

### 서버 조건과 swap

| 항목 | 조건 |
| --- | --- |
| CPU, 메모리 | 컨트롤 플레인은 CPU 2개 이상, 모든 노드 메모리 2GB 이상 |
| 식별 값 | 호스트 이름, MAC 주소, `/sys/class/dmi/id/product_uuid`가 노드마다 달라야 함. VM을 복제해 만들면 같을 수 있음 |
| 포트 | 컨트롤 플레인 6443, 2379~2380, 10250, 10257, 10259. 워커 10250, NodePort 범위 30000~32767 |
| swap | kubelet은 기본 설정(`failSwapOn: true`)에서 swap이 켜져 있으면 뜨지 않음 |

swap은 끄는 것이 보통입니다. `swapoff -a`는 재부팅하면 풀리므로 `/etc/fstab`의 swap 줄도 지웁니다. swap을 쓰고 싶다면 kubelet 설정에 `failSwapOn: false`를 주고 파드가 실제로 swap을 쓰게 하려면 `swapBehavior`까지 따로 정해야 합니다.

```bash
sudo swapoff -a
sudo sed -i '/ swap / s/^/#/' /etc/fstab
```

### 커널 설정

리눅스는 기본으로 네트워크 인터페이스 사이에 IPv4 패킷을 넘겨주지 않습니다. 파드 네트워크는 이 전달이 켜져 있어야 돌아가므로 공식 문서는 다음 설정을 요구합니다.

```bash
cat <<EOF | sudo tee /etc/sysctl.d/k8s.conf
net.ipv4.ip_forward = 1
EOF
sudo sysctl --system
sysctl net.ipv4.ip_forward     # = 1 이어야 함
```

예전 안내서에 늘 나오던 `overlay`, `br_netfilter` 모듈과 `net.bridge.bridge-nf-call-iptables`는 지금 공식 문서의 필수 목록에서 빠졌습니다. 다만 쓰는 CNI 플러그인이나 kube-proxy 모드에 따라 필요할 수 있으니 CNI 설치 안내를 따릅니다.

### 컨테이너 런타임과 cgroup 드라이버

kubelet은 CRI 규격을 지키는 런타임만 씁니다. containerd를 깔았다면 소켓은 `unix:///run/containerd/containerd.sock`입니다. 여기서 놓치기 쉬운 설정이 <Term>cgroup 드라이버</Term>입니다. 컨테이너의 CPU·메모리 한도를 리눅스 cgroup에 적는 방식인데 `systemd`와 `cgroupfs` 두 가지가 있고 kubelet과 런타임이 같은 것을 써야 합니다. 둘이 다르면 노드의 자원 관리가 두 갈래로 나뉘어 자원이 빠듯할 때 노드가 불안정해질 수 있습니다.

kubeadm은 kubelet을 `systemd`로 맞추므로 containerd도 `systemd`로 맞춥니다. containerd 2.x에서는 설정 경로가 1.x와 다릅니다.

```bash
containerd config default | sudo tee /etc/containerd/config.toml >/dev/null
sudo vi /etc/containerd/config.toml
```

```toml
# containerd 2.x
[plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]
  SystemdCgroup = true
# containerd 1.x 라면
# [plugins."io.containerd.grpc.v1.cri".containerd.runtimes.runc.options]
#   SystemdCgroup = true
```

```bash
sudo systemctl restart containerd
```

cgroup 버전도 확인합니다. v1.37에서 kubelet의 `failCgroupV1`이 기본으로 켜져 있어서 cgroup v1만 있는 오래된 배포판에서는 kubelet이 뜨지 않습니다. `stat -fc %T /sys/fs/cgroup`이 `cgroup2fs`를 찍으면 v2입니다.

### 패키지: pkgs.k8s.io

kubelet, kubeadm, kubectl 패키지는 `pkgs.k8s.io`에서 받습니다. 예전 `apt.kubernetes.io`, `yum.kubernetes.io`는 얼어붙어 더 갱신되지 않습니다. 새 저장소는 마이너 버전마다 주소가 따로입니다.

```bash
sudo apt-get update
sudo apt-get install -y apt-transport-https ca-certificates curl gpg
curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.37/deb/Release.key \
  | sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.37/deb/ /' \
  | sudo tee /etc/apt/sources.list.d/kubernetes.list

sudo apt-get update
sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl
sudo systemctl enable --now kubelet
```

주소의 `v1.37`이 이 저장소에서 받을 수 있는 버전의 상한입니다. 이 줄을 `v1.38`로 바꾸기 전에는 `apt-get upgrade`를 몇 번 해도 1.38이 오지 않습니다. 설치 직후 kubelet은 몇 초마다 재시작을 반복하는데, kubeadm이 설정을 넣어 주기를 기다리는 정상 상태입니다.

## kubeadm init: 첫 컨트롤 플레인

준비가 끝난 `cp-1`에서 실행합니다. 나중에 컨트롤 플레인을 늘릴 생각이면 처음부터 로드 밸런서 주소를 `--control-plane-endpoint`로 줍니다. 이 값 없이 만든 한 대짜리 클러스터는 kubeadm으로 고가용성 구성으로 바꿀 수 없습니다.

```bash
sudo kubeadm init \
  --control-plane-endpoint "10.0.0.100:6443" \
  --pod-network-cidr "10.244.0.0/16" \
  --upload-certs
```

| 플래그 | 뜻 | 예제 값 |
| --- | --- | --- |
| `--control-plane-endpoint` | 모든 노드와 kubectl이 붙을 API 주소. 로드 밸런서나 DNS 이름 | `10.0.0.100:6443` |
| `--pod-network-cidr` | 파드 IP 대역. CNI 설정과 같아야 하고 노드·Service 대역과 겹치면 안 됨 | `10.244.0.0/16` |
| `--upload-certs` | 컨트롤 플레인끼리 나눌 인증서를 클러스터에 암호화해 올림. 컨트롤 플레인 join에 필요 | |
| `--apiserver-advertise-address` | 이 노드의 API 서버가 알릴 IP. 기본은 기본 게이트웨이 쪽 인터페이스 | (생략) |
| `--cri-socket` | 런타임이 여러 개일 때 고름 | (생략) |

Service 대역을 따로 주지 않으면 `10.96.0.0/12`를 씁니다. 사내망이 `10.96.x.x`를 쓰고 있다면 `--service-cidr`로 다른 대역을 줘야 합니다. 대역은 나중에 바꾸기 어려우니 처음에 사내 네트워크 담당자와 맞춥니다.

`init`은 정해진 단계(phase)를 차례로 밟습니다. 어디서 실패했는지 출력의 대괄호 이름으로 알 수 있습니다.

```text
[preflight]        swap, 포트, 런타임, ip_forward 등 점검
[certs]            /etc/kubernetes/pki 에 CA와 인증서 생성
[kubeconfig]       admin.conf, super-admin.conf, kubelet.conf, controller-manager.conf, scheduler.conf
[etcd]             /etc/kubernetes/manifests/etcd.yaml
[control-plane]    kube-apiserver, kube-controller-manager, kube-scheduler 매니페스트
[kubelet-start]    kubelet 설정을 쓰고 kubelet 시작 → 스태틱 파드가 뜸
[upload-config]    kubeadm-config, kubelet-config ConfigMap
[upload-certs]     kubeadm-certs Secret (2시간 뒤 지워짐)
[mark-control-plane]  taint node-role.kubernetes.io/control-plane:NoSchedule
[bootstrap-token]  join용 token 생성 (24시간)
[addons]           CoreDNS, kube-proxy
```

끝나면 출력에 나온 대로 kubeconfig를 복사합니다.

```bash
mkdir -p $HOME/.kube
sudo cp -i /etc/kubernetes/admin.conf $HOME/.kube/config
sudo chown $(id -u):$(id -g) $HOME/.kube/config
kubectl get nodes
#   NAME   STATUS     ROLES           AGE   VERSION
#   cp-1   NotReady   control-plane   1m    v1.37.4
```

`super-admin.conf`는 `system:masters` 그룹이라 RBAC를 건너뜁니다. 평소에는 `admin.conf`를 쓰고 `super-admin.conf`는 다른 곳에 옮겨 비상용으로 둡니다.

### 설정 파일로 init하기

플래그가 늘어나면 설정 파일 하나로 모읍니다. 2026년 12월 기준 kubeadm 1.37이 기본으로 쓰는 형식은 `kubeadm.k8s.io/v1beta4`입니다(`v1`은 준비 중). 형식이 버전마다 바뀌므로 `kubeadm config print init-defaults`로 지금 kubeadm의 기본값을 뽑아 고쳐 씁니다.

```yaml
apiVersion: kubeadm.k8s.io/v1beta4
kind: ClusterConfiguration
kubernetesVersion: v1.37.4
controlPlaneEndpoint: "10.0.0.100:6443"
networking:
  podSubnet: "10.244.0.0/16"
  serviceSubnet: "10.96.0.0/12"
---
apiVersion: kubelet.config.k8s.io/v1beta1
kind: KubeletConfiguration
cgroupDriver: systemd
```

```bash
sudo kubeadm init --config kubeadm-config.yaml --upload-certs
```

## CNI 설치

init 직후 노드가 `NotReady`이고 CoreDNS 파드가 `Pending`인 것은 정상입니다. 파드에 IP를 나눠 줄 <Term>CNI</Term> 플러그인이 아직 없기 때문입니다. kubeadm은 CNI를 고르지 않으므로 Calico, Cilium, Flannel 같은 플러그인 하나를 그 프로젝트의 안내대로 설치합니다. 클러스터에는 파드 네트워크를 하나만 둡니다.

```bash
# 플러그인 설치 명령은 각 프로젝트 문서를 따른다 (매니페스트 apply 또는 Helm)
kubectl get nodes                          # Ready 로 바뀜
kubectl -n kube-system get pods -l k8s-app=kube-dns   # CoreDNS Running
```

CNI 설정의 파드 대역은 `--pod-network-cidr`과 같아야 합니다. Flannel의 기본 대역은 `10.244.0.0/16`이고 Calico의 예제 매니페스트는 `192.168.0.0/16`이라서 init에 다른 값을 줬다면 플러그인 설정도 고쳐야 합니다. 사내망이 `192.168.x.x`를 쓰는데 Calico 기본값을 그대로 쓰면 파드가 사내 서버로 가는 패킷이 클러스터 안에서 맴돕니다. → [클러스터 네트워킹](./cluster-networking.md)

## 노드 붙이기와 token

init 출력의 마지막 줄이 join 명령입니다. 워커 `node-1`, `node-2`에서 root로 실행합니다.

```bash
sudo kubeadm join 10.0.0.100:6443 --token abcdef.0123456789abcdef \
  --discovery-token-ca-cert-hash sha256:7c2e6913...ec866
```

두 값이 하는 일이 다릅니다.

- **token**(<Term>부트스트랩 토큰</Term>): 새 노드가 "나는 이 클러스터에 들어올 자격이 있다"를 보이는 임시 비밀번호입니다. `[a-z0-9]{6}.[a-z0-9]{16}` 꼴이고 기본 수명은 24시간입니다. 이 값만 있으면 누구든 노드를 붙일 수 있으니 채팅방에 붙여 넣지 않습니다.
- **ca-cert-hash**: 새 노드가 "내가 붙으려는 곳이 진짜 이 클러스터다"를 확인하는 CA 공개 키의 해시입니다. 가짜 API 서버에 붙는 것을 막습니다.

3일 뒤에 `node-3`을 붙이려면 token이 만료되어 있습니다. 새로 만듭니다.

```bash
kubeadm token list                              # TTL 열에 남은 시간
kubeadm token create --print-join-command       # 새 token으로 join 명령 전체를 출력
```

컨트롤 플레인을 늘릴 때는 join에 `--control-plane --certificate-key <키>`를 더합니다. 이 키로 init 때 올린 `kubeadm-certs` Secret의 인증서를 풀어 받는데, 이 Secret과 키는 2시간 뒤 지워집니다. 그보다 늦었다면 기존 컨트롤 플레인에서 다시 올리고 새 키를 받습니다.

```bash
sudo kubeadm init phase upload-certs --upload-certs   # 마지막 줄이 새 certificate-key
```

## 업그레이드: 1.36에서 1.37로

예제 클러스터가 1.36.8이고 1.37.4로 올린다고 합시다. 업그레이드 전에 etcd를 백업해 둡니다. → [etcd 백업과 복구](./etcd-backup.md)

### 1. 첫 컨트롤 플레인 (cp-1)

```bash
# 저장소 주소를 v1.37로 바꾼다 (모든 노드에서 언젠가 해야 함)
sudo sed -i 's|/v1.36/|/v1.37/|' /etc/apt/sources.list.d/kubernetes.list
sudo apt-get update
apt-cache madison kubeadm | head -3             # 받을 수 있는 버전 확인: 1.37.4-1.1 등

sudo apt-mark unhold kubeadm && \
sudo apt-get install -y kubeadm='1.37.4-*' && \
sudo apt-mark hold kubeadm
kubeadm version

sudo kubeadm upgrade plan                       # 올릴 수 있는 버전과 바뀌는 구성 요소 표
sudo kubeadm upgrade apply v1.37.4
#   [upgrade/successful] SUCCESS! Your cluster was upgraded to "v1.37.4". Enjoy!
```

`upgrade apply`는 etcd와 컨트롤 플레인 스태틱 파드 매니페스트를 새 버전으로 바꾸고 이 노드가 관리하는 인증서도 갱신합니다. 이 시점에 `kubectl get nodes`의 VERSION은 아직 1.36.8입니다. 그 열은 kubelet 버전이기 때문입니다. CNI 플러그인에 따로 업그레이드 안내가 있으면 이때 따릅니다.

### 2. 나머지 컨트롤 플레인

컨트롤 플레인이 여러 대라면 나머지 노드에서는 같은 방법으로 kubeadm 패키지를 올린 뒤 `apply` 대신 이것을 씁니다. `upgrade plan`은 다시 하지 않아도 됩니다.

```bash
sudo kubeadm upgrade node
```

CoreDNS와 kube-proxy 같은 애드온은 마지막 컨트롤 플레인까지 올라간 뒤에 kubeadm이 올립니다. 그러니 컨트롤 플레인은 한 대씩 차례로, 앞 노드가 끝난 뒤에 다음 노드를 올립니다.

### 3. 컨트롤 플레인의 kubelet과 kubectl

```bash
kubectl drain cp-1 --ignore-daemonsets
sudo apt-mark unhold kubelet kubectl && \
sudo apt-get install -y kubelet='1.37.4-*' kubectl='1.37.4-*' && \
sudo apt-mark hold kubelet kubectl
sudo systemctl daemon-reload
sudo systemctl restart kubelet
kubectl uncordon cp-1
```

### 4. 워커 노드, 한 대씩

워커마다 같은 순서입니다. `node-1`이 끝나고 `Ready`가 된 것을 본 뒤 `node-2`로 넘어갑니다.

```bash
# node-1 에서
sudo apt-mark unhold kubeadm && sudo apt-get install -y kubeadm='1.37.4-*' && sudo apt-mark hold kubeadm
sudo kubeadm upgrade node          # 워커에서는 kubelet 설정만 새로 받음

# kubectl 이 되는 곳(cp-1)에서
kubectl drain node-1 --ignore-daemonsets --delete-emptydir-data

# node-1 에서
sudo apt-mark unhold kubelet kubectl && sudo apt-get install -y kubelet='1.37.4-*' kubectl='1.37.4-*' && sudo apt-mark hold kubelet kubectl
sudo systemctl daemon-reload && sudo systemctl restart kubelet

# cp-1 에서
kubectl uncordon node-1
kubectl get nodes          # node-1 VERSION v1.37.4, STATUS Ready
```

<Term>drain</Term>은 노드를 스케줄 대상에서 빼고(<Term>cordon</Term>) 그 위의 파드를 내보내는 명령입니다. DaemonSet 파드는 어차피 그 노드에 다시 뜨므로 `--ignore-daemonsets`로 건너뛰고, emptyDir을 쓰는 파드가 있으면 그 데이터가 지워진다는 데 동의하는 `--delete-emptydir-data`가 필요합니다. 끝나면 `uncordon`으로 다시 스케줄 대상에 넣습니다. uncordon을 잊으면 노드는 Ready인데 새 파드가 하나도 가지 않습니다.

drain이 서비스에 주는 영향은 replicas로 따져 봅니다. `ingest-api`가 replicas 1이고 `node-1`에 있다면, drain하는 순간 파드가 지워지고 `node-2`에 새 파드가 뜨기까지(이미지가 노드에 있으면 readiness 통과까지 10~20초쯤) 요청을 받을 파드가 없습니다. EAI가 그 사이에 보낸 문서는 실패합니다. replicas를 2로 늘리고 두 파드가 다른 노드에 있으면 한쪽이 내려가도 다른 쪽이 받습니다. PodDisruptionBudget에 `minAvailable: 1`을 걸어 두면 drain이 마지막 남은 파드를 내보내지 않고 기다립니다. 반대로 replicas 1에 `minAvailable: 1`이면 drain이 영원히 기다리니 업그레이드 전에 맞춰 둡니다.

### 버전 차이 허용 범위

업그레이드 중에는 구성 요소 버전이 섞여 있습니다. 2026년 12월 기준 정책을 API 서버 1.37 기준으로 정리합니다.

| 구성 요소 | API 서버 1.37일 때 허용 | 규칙 |
| --- | --- | --- |
| 다른 kube-apiserver (HA) | 1.37, 1.36 | 가장 새것과 가장 옛것이 한 단계 이내 |
| kube-controller-manager, kube-scheduler, cloud-controller-manager | 1.37, 1.36 | API 서버보다 새것이면 안 되고 한 단계까지 뒤처짐 |
| kubelet, kube-proxy | 1.37, 1.36, 1.35, 1.34 | API 서버보다 새것이면 안 되고 세 단계까지 뒤처짐 |
| kubectl | 1.38, 1.37, 1.36 | 위아래로 한 단계 |

작은 예로 따라가 봅니다. 몇 년 방치된 클러스터가 1.34라면 1.37까지는 1.35, 1.36, 1.37 세 번의 `upgrade apply`가 필요합니다. kubelet은 세 단계까지 뒤처져도 되므로 컨트롤 플레인을 1.37까지 올리는 동안 워커 kubelet을 1.34에 둬도 정책 안입니다. 하지만 그다음 1.38로 가려면 kubelet 1.34는 네 단계 차이가 되므로, 컨트롤 플레인을 1.38로 올리기 전에 워커를 먼저 올려야 합니다. 워커를 매번 함께 올리면 이런 계산을 할 일이 없습니다.

## 인증서 만료와 kubeadm certs

kubeadm이 만든 인증서는 1년, CA는 10년짜리입니다. 2025년 12월 20일에 만든 클러스터를 한 번도 업그레이드하지 않았다면 2026년 12월 20일에 API 서버와 kubeconfig의 인증서가 만료되고 kubectl은 `x509: certificate has expired or is not yet valid`를 냅니다. `kubeadm upgrade`가 인증서를 함께 갱신하므로 해마다 한 번 이상 업그레이드하면 이 일은 생기지 않습니다.

```bash
sudo kubeadm certs check-expiration
#   CERTIFICATE                EXPIRES                  RESIDUAL TIME   CERTIFICATE AUTHORITY   EXTERNALLY MANAGED
#   admin.conf                 Dec 20, 2026 02:11 UTC   3d              ca                      no
#   apiserver                  Dec 20, 2026 02:11 UTC   3d              ca                      no
#   apiserver-etcd-client      Dec 20, 2026 02:11 UTC   3d              etcd-ca                 no
#   ...
#   CERTIFICATE AUTHORITY   EXPIRES                  RESIDUAL TIME   EXTERNALLY MANAGED
#   ca                      Dec 18, 2035 02:11 UTC   9y              no
```

손으로 갱신할 때는 세 단계입니다.

```bash
sudo kubeadm certs renew all          # 컨트롤 플레인이 여러 대면 모든 컨트롤 플레인 노드에서

# 스태틱 파드를 다시 띄워 새 인증서를 읽게 한다
sudo mkdir -p /root/manifests-off
sudo mv /etc/kubernetes/manifests/*.yaml /root/manifests-off/
sleep 20                              # kubelet이 파일이 없어진 것을 보고 파드를 내림
sudo mv /root/manifests-off/*.yaml /etc/kubernetes/manifests/

# admin.conf 도 새로 만들어졌으니 kubeconfig 를 다시 복사
sudo cp /etc/kubernetes/admin.conf $HOME/.kube/config
```

`renew`만 하고 파드를 다시 띄우지 않으면 파일은 새것인데 프로세스는 옛 인증서를 계속 쓰고 있어서 만료일에 똑같이 장애가 납니다. kubelet의 클라이언트 인증서는 kubeadm이 자동 교체를 켜 두므로 `/var/lib/kubelet/pki`에서 스스로 바뀌고 위 목록에도 나오지 않습니다.

## 시험에서는

CKA 커리큘럼 v1.37에는 "kubeadm으로 클러스터 만들고 관리하기", "클러스터 수명 주기 관리", "고가용성 컨트롤 플레인 구성", "설치를 위한 기반 준비"가 들어 있습니다. CKAD 범위는 아닙니다. 과제는 대개 "컨트롤 플레인만 1.37.x로 올려라", "이 노드를 클러스터에 붙여라"처럼 주어집니다.

시험장에서 빠르게 쓰는 명령입니다.

```bash
kubeadm token create --print-join-command        # join 명령을 통째로
apt-cache madison kubeadm                        # 받을 수 있는 패키지 버전 표기 확인
kubeadm upgrade plan                             # 어느 버전으로 갈 수 있나
kubectl get nodes -o wide                        # VERSION 과 OS, 런타임 버전
kubectl drain <node> --ignore-daemonsets --delete-emptydir-data
```

자주 틀리는 지점입니다.

- **저장소 주소를 안 바꾼다**: `/v1.36/` 그대로면 `kubeadm='1.37.4-*'`가 "버전을 찾을 수 없음"으로 실패합니다.
- **hold를 안 푼다**: `apt-mark unhold` 없이 install하면 묶인 패키지라고 거부합니다.
- **워커에서 `upgrade apply`를 친다**: 워커와 두 번째 이후 컨트롤 플레인은 `upgrade node`입니다.
- **drain을 노드 안에서 친다**: 워커에는 보통 kubeconfig가 없습니다. drain과 uncordon은 kubectl이 되는 곳에서, 패키지와 kubelet 재시작은 그 노드에서 합니다. ssh와 exit을 오갈 때 지금 어느 호스트인지 프롬프트를 봅니다.
- **`daemon-reload`를 빼먹는다**: 새 패키지의 systemd 설정이 반영되지 않아 옛 설정으로 뜰 수 있습니다.
- **과제가 요구하지 않은 것까지 올린다**: "컨트롤 플레인만"이라고 했는데 워커까지 올리면 점수에 도움이 되지 않고 시간만 듭니다. 패치 버전도 문제에 적힌 그대로 씁니다.

## 정리

1. kubeadm은 init, join, upgrade, certs를 맡고 서버·런타임·패키지·CNI 준비는 사람 몫
2. 노드 준비
   - swap 끄기(또는 `failSwapOn: false`), `net.ipv4.ip_forward = 1`, containerd 설치
   - kubelet과 런타임의 cgroup 드라이버를 `systemd`로 맞춤. v1.37 kubelet은 cgroup v1에서 기본으로 뜨지 않음
   - 패키지는 `pkgs.k8s.io`의 마이너 버전별 저장소에서 받고 `apt-mark hold`
3. init과 join
   - 고가용성을 생각하면 처음부터 `--control-plane-endpoint`. 파드 대역은 CNI 설정과 맞추고 사내망과 겹치지 않게
   - CNI를 깔기 전에는 노드 NotReady, CoreDNS Pending이 정상
   - token은 24시간, 컨트롤 플레인 join용 certificate-key는 2시간. 만료되면 다시 만듦
4. 업그레이드는 마이너 한 단계씩, API 서버부터
   - 첫 컨트롤 플레인 `upgrade apply`, 나머지는 `upgrade node`, 노드마다 drain → kubelet·kubectl → restart → uncordon
   - kubelet은 API 서버보다 새것이면 안 되고 세 단계까지 뒤처질 수 있음. kubectl은 위아래 한 단계
5. 인증서는 1년. 업그레이드가 갱신해 주고 손으로 갱신하면 스태틱 파드를 다시 띄워야 반영됨

## 퀴즈

<Quiz items={[
  {ask: '컨트롤 플레인과 워커가 모두 1.35인 클러스터를 1.37로 올리려 합니다. 최소한 몇 번의 kubeadm upgrade apply가 필요하고, 워커 kubelet은 언제까지 1.35에 둘 수 있습니까?', opts: ['1번. 워커는 마지막에 한 번만 올리면 된다', '2번. 컨트롤 플레인이 1.37이 되어도 kubelet 1.35는 두 단계 차이라 허용된다', '2번. 컨트롤 플레인이 1.36이 되는 순간 워커도 반드시 올려야 한다'], ans: 1, why: '마이너 버전은 건너뛸 수 없으니 1.35→1.36, 1.36→1.37 두 번입니다. kubelet은 API 서버보다 세 단계까지 뒤처질 수 있으므로 API 서버 1.37과 kubelet 1.35(두 단계 차이)는 정책 안입니다. 다만 다음에 1.38로 가려면 차이가 세 단계가 되므로 그 전에 올려 두는 편이 안전합니다.'},
  {ask: 'ingest-api가 replicas 1이고 PodDisruptionBudget minAvailable: 1이 걸려 있습니다. 파드가 있는 node-1을 kubectl drain하면 어떻게 됩니까?', opts: ['파드가 node-2로 옮겨 가고 drain이 끝난다', '파드를 내보내면 가용 파드가 0이 되므로 drain이 내보내기를 계속 재시도하며 끝나지 않는다', 'drain이 PDB를 무시하고 파드를 지운다'], ans: 1, why: 'drain은 eviction API로 파드를 내보내고, eviction은 PDB를 지킵니다. 파드 1개 중 1개가 늘 있어야 하니 하나도 내보낼 수 없어 drain이 기다립니다. replicas를 2로 늘려 다른 노드에 하나를 더 띄우거나 PDB를 조정한 뒤 drain합니다.'},
  {ask: '인증서 만료 사흘 전에 kubeadm certs renew all을 실행했고 check-expiration도 1년 뒤로 바뀌었습니다. 그런데 사흘 뒤 API 서버가 etcd에 붙지 못합니다. 빠뜨린 단계는 무엇입니까?', opts: ['CA까지 새로 만들지 않았다', '컨트롤 플레인 스태틱 파드를 다시 띄우지 않았다', 'kubectl의 캐시를 지우지 않았다'], ans: 1, why: 'renew는 디스크의 인증서 파일만 바꿉니다. 이미 떠 있는 kube-apiserver, etcd 등은 시작할 때 읽은 옛 인증서를 계속 씁니다. 매니페스트를 잠시 빼었다가 되돌려 스태틱 파드를 다시 띄워야 새 파일을 읽습니다.'},
]} />

## 영상으로 보기

- [Setup Kubernetes Cluster Using Kubeadm \[Multi-node\]](https://www.youtube.com/watch?v=xX52dc3u2HU): DevopsCube, 약 16분, 영어

<details>
<summary>더 깊이: 업그레이드가 실패했을 때, cgroup 드라이버 바꾸기, kubeadm reset, 참고한 공식 문서</summary>

**업그레이드가 중간에 끊기면 다시 실행합니다.** `kubeadm upgrade`는 같은 명령을 다시 실행해도 결과가 같도록 만들어져 있어서 전원이 꺼지는 등으로 중간에 멈췄다면 같은 명령을 다시 치면 됩니다. 버전은 그대로 두고 상태만 바로잡으려면 `kubeadm upgrade apply --force`를 씁니다. 업그레이드 전에 kubeadm은 etcd 데이터와 매니페스트를 `/etc/kubernetes/tmp/kubeadm-backup-etcd-<날짜>-<시각>`, `kubeadm-backup-manifests-<날짜>-<시각>`에 남깁니다. 이 디렉터리는 자동으로 지워지지 않으니 디스크를 보며 정리합니다. 업그레이드에 etcd 버전 변경이 들어 있으면 etcd가 다시 뜨는 동안 API 요청이 멈출 수 있어서 공식 문서는 kube-apiserver를 SIGTERM으로 먼저 정상 종료시키고 20초쯤 기다린 뒤 `kubeadm upgrade`를 실행하는 방법을 안내합니다.

**업그레이드하면 컨테이너가 모두 다시 뜹니다.** 새 버전의 kubelet이 계산하는 컨테이너 스펙 해시가 달라지기 때문입니다. drain을 하는 이유 중 하나입니다.

**이미 붙은 노드의 cgroup 드라이버 바꾸기.** 클러스터에 붙은 노드의 cgroup 드라이버를 그 자리에서 바꾸면 기존 파드의 샌드박스를 다시 만들다 오류가 날 수 있습니다. 공식 문서는 노드를 drain하고 바꾸거나, 바뀐 설정으로 새 노드를 만들어 교체하라고 안내합니다. kubeadm은 `cgroupDriver`를 비워 두면 `systemd`로 채우므로, 기존 클러스터가 `cgroupfs`를 쓴다면 업그레이드 때 바뀌지 않도록 값을 명시해 둡니다.

**노드 빼기와 kubeadm reset.** 노드를 영구히 빼려면 `kubectl drain <노드> --delete-emptydir-data --force --ignore-daemonsets` → 그 노드에서 `kubeadm reset` → `kubectl delete node <노드>` 순서입니다. reset은 iptables 규칙, IPVS 표, `/etc/cni/net.d`, `$HOME/.kube`를 지우지 않으니 같은 서버를 다시 쓸 때는 직접 정리합니다.

**external etcd 구성.** etcd를 컨트롤 플레인 밖 별도 서버 3대 이상에 두면 컨트롤 플레인 노드를 잃어도 etcd 멤버는 잃지 않습니다. kubeadm 설정의 `etcd.external.endpoints`와 클라이언트 인증서 경로로 연결하며 etcd 서버 자체의 설치와 업그레이드는 kubeadm이 하지 않습니다. kubeadm 1.37이 기본으로 쓰는 etcd 버전은 3.7.0이고 외부 etcd로 받는 최소 버전은 3.5.24입니다(kubeadm 소스의 상수 기준).

참고한 공식 문서(2026년 12월 기준, v1.37)

- kubeadm 설치(조건, swap, pkgs.k8s.io): https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/install-kubeadm/
- 컨테이너 런타임(ip_forward, cgroup 드라이버, containerd 2.x 설정): https://kubernetes.io/docs/setup/production-environment/container-runtimes/
- cgroup 드라이버 설정(kubeadm 기본 systemd): https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/configure-cgroup-driver/
- kubeadm으로 클러스터 만들기(init, join, CNI, taint, reset): https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/create-cluster-kubeadm/
- 고가용성 클러스터(upload-certs, certificate-key 2시간): https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/high-availability/
- kubeadm token(기본 TTL 24h): https://kubernetes.io/docs/reference/setup-tools/kubeadm/kubeadm-token/
- kubeadm 업그레이드(1.36→1.37): https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-upgrade/
- 버전 차이 정책: https://kubernetes.io/releases/version-skew-policy/
- 릴리스 목록(지원 버전 1.37, 1.36, 1.35): https://kubernetes.io/releases/
- kubeadm 인증서 관리: https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-certs/
- 노드 drain과 PDB: https://kubernetes.io/docs/tasks/administer-cluster/safely-drain-node/
- kubeadm 1.37 기본 etcd 버전(소스 상수): https://github.com/kubernetes/kubernetes/blob/release-1.37/cmd/kubeadm/app/constants/constants.go
- CKA 커리큘럼(v1.37): https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/

</details>
