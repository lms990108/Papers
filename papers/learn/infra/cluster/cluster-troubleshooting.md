---
title: 클러스터 장애 확인 (cluster troubleshooting)
sidebar_position: 10
sidebar_custom_props:
  short: 클러스터 장애
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ClusterTroubleshootingLayers from '@site/src/components/viz/infra/cluster/ClusterTroubleshootingLayers';
import ClusterTroubleshootingFlow from '@site/src/components/viz/infra/cluster/ClusterTroubleshootingFlow';
import Term from '@site/src/components/Term';

클러스터 장애 확인은 앱 하나가 아니라 클러스터 자체가 고장 났을 때 어디가 멈췄는지 찾아가는 일입니다. [장애 확인](../kubernetes/troubleshooting.md)에서는 파드 하나가 왜 뜨지 않는지를 `describe`, `logs`, `exec`로 좁혀 갔습니다. 그 방법은 API 서버와 노드가 멀쩡하다는 전제 위에 서 있습니다. 노드가 통째로 응답하지 않거나, API 서버가 내려가 `kubectl` 자체가 안 되면 쓸 수 없습니다. 이 페이지는 그 아래층을 다룹니다. CKA 시험에서 비중이 가장 큰 영역(30%)이기도 합니다. 2026년 12월, 쿠버네티스 1.37과 kubeadm으로 만든 클러스터 기준입니다.

예제는 계속 namespace `rag`의 `ingest-api`(포트 18083)와 `agent-api`(포트 18081)입니다. 이런 상황에서 쓰입니다.

- **노드가 NotReady**: `ingest-api` 파드가 있던 노드가 `NotReady`가 되고 파드가 다른 노드로 옮겨 가지 않습니다.
- **kubectl이 안 됨**: 누군가 API 서버 설정을 고친 뒤 `kubectl`이 `connection refused`만 냅니다.
- **이름으로 못 찾음**: `ingest-api` 로그에 `agent-api`를 해석하지 못했다는 오류가 쌓입니다.
- **느려짐과 축출**: 노드 디스크가 차서 파드가 `Evicted`로 쫓겨납니다.

## 문제점

월요일 아침, 지난 금요일에 API 서버 옵션을 하나 고쳤다는 메모가 있습니다. 평소처럼 파드를 보려 하자 이렇게 나옵니다.

```bash
$ kubectl -n rag get pods
The connection to the server 10.0.0.10:6443 was refused - did you specify the right host or port?
```

기초 페이지에서 배운 명령은 하나도 쓸 수 없습니다. `kubectl get`, `describe`, `logs`, `exec`는 모두 API 서버에 묻는 명령이라서 API 서버가 죽으면 같이 멈춥니다. 파드 이벤트를 보려 해도 그 이벤트가 API 서버에 저장되어 있습니다.

<ClusterTroubleshootingLayers />

그림처럼 클러스터는 층으로 쌓여 있습니다. 맨 아래에 노드마다 운영체제의 서비스로 도는 <Term>containerd</Term>와 kubelet이 있고 kubelet이 그 위에 API 서버 같은 컨트롤 플레인 구성 요소와 앱 파드를 띄웁니다. 위층이 고장 나면 아래층의 도구로 내려가서 봐야 합니다. 서비스 상태는 `systemctl`과 `journalctl`로 보고 컨테이너는 API 서버를 거치지 않고 containerd에 직접 묻는 `crictl`로 봅니다. 고장 난 층보다 한 층 아래의 도구를 집는 것이 이 페이지의 요령입니다.

## 구성 요소는 어디서 도는가

kubeadm으로 만든 클러스터에서 각 구성 요소가 도는 방식은 이렇습니다. 구조 자체는 [컨트롤 플레인 구조](./architecture.md)에서 다룹니다.

| 구성 요소 | 도는 방식 | 고장 나면 | 볼 곳 |
| --- | --- | --- | --- |
| kubelet | 모든 노드의 systemd 서비스 | 그 노드가 `NotReady` | `systemctl status kubelet`, `journalctl -u kubelet` |
| containerd(컨테이너 런타임) | 모든 노드의 systemd 서비스 | 그 노드의 컨테이너가 안 뜸, `NotReady` | `systemctl status containerd` |
| kube-apiserver, etcd | 컨트롤 플레인 노드의 static pod | `kubectl` 전체가 안 됨 | `crictl ps -a`, `crictl logs`, manifest 파일 |
| kube-scheduler | static pod | 새 파드가 `Pending`, 이벤트도 없음 | `kubectl -n kube-system logs` |
| kube-controller-manager | static pod | Deployment를 고쳐도 파드가 안 바뀜 | `kubectl -n kube-system logs` |
| CoreDNS | `kube-system`의 Deployment | 서비스 이름 해석 실패 | `kubectl -n kube-system logs -l k8s-app=kube-dns` |
| kube-proxy, CNI 플러그인 | `kube-system`의 DaemonSet | Service IP나 다른 노드 파드로 통신 실패 | 그 노드의 해당 파드 로그 |

<Term>static pod</Term>는 API 서버가 아니라 kubelet이 직접 띄우는 파드입니다. kubelet은 노드의 `/etc/kubernetes/manifests` 디렉터리(kubelet 설정의 `staticPodPath`)를 지켜보다가 거기 있는 YAML 파일대로 컨테이너를 띄웁니다. 파일이 바뀌면 다시 띄웁니다. API 서버를 띄우는 데 API 서버가 필요하면 안 되니 이런 방식을 씁니다. `kubectl -n kube-system get pods`에 `kube-apiserver-controlplane`처럼 노드 이름이 붙은 파드가 보이는데, 이것은 kubelet이 보고용으로 올린 사본(mirror pod)입니다. 그래서 `kubectl edit`으로 고쳐도 실제 static pod에는 반영되지 않습니다. 고치려면 노드에서 manifest 파일을 고칩니다.

## 확인 순서

클러스터 단위 장애는 위층부터 차례로 묻는 순서가 있습니다. 위층이 대답하지 않으면 거기서 아래층으로 내려갑니다. 대답하면 다음 질문으로 넘어갑니다.

<ClusterTroubleshootingFlow />

1. **`kubectl get nodes`가 대답하는가.** 대답하지 않으면 API 서버나 etcd 문제입니다. 컨트롤 플레인 노드에 들어가 `crictl`로 봅니다.
2. **모든 노드가 `Ready`인가.** 아니면 그 노드에 들어가 kubelet과 containerd를 봅니다.
3. **`kube-system`의 파드가 모두 `Running`인가.** 스케줄러, 컨트롤러 매니저, CoreDNS, kube-proxy, CNI 파드 중 죽은 것이 있으면 그 파드의 `describe`와 `logs`를 봅니다. 여기서부터는 `kubectl`이 되니 기초 페이지의 방법이 통합니다.
4. **이름이 해석되는가.** 테스트 파드에서 `nslookup`을 돌립니다.
5. **여기까지 멀쩡하면** Service, 엔드포인트, NetworkPolicy 순으로 통신 경로를 나눠 보거나 파드 단위 확인으로 넘어갑니다.

아래 절이 이 순서를 하나씩 풉니다. 순서를 바꾸지 않는 게 중요합니다. 노드가 `NotReady`인데 CoreDNS 설정부터 뒤지면, 사실은 CoreDNS 파드가 그 노드에 갇혀 있었을 뿐인 경우를 놓칩니다.

## 노드가 NotReady일 때

```bash
$ kubectl get nodes
NAME           STATUS     ROLES           AGE   VERSION
controlplane   Ready      control-plane   40d   v1.37.0
node01         NotReady   <none>          40d   v1.37.0
node02         Ready      <none>          40d   v1.37.0
```

`kubectl describe node node01`의 `Conditions` 표에서 상태를 읽습니다. 노드의 kubelet이 주기적으로 자기 상태를 API 서버에 보고하고 그 내용이 <Term>노드 condition</Term>으로 남습니다.

| condition | 정상 | 뜻 |
| --- | --- | --- |
| `Ready` | `True` | `False`면 kubelet이 "나는 파드를 받을 수 없다"고 보고한 것. `Unknown`이면 보고 자체가 끊긴 것 |
| `MemoryPressure` | `False` | 노드 메모리가 모자람 |
| `DiskPressure` | `False` | 노드 디스크가 모자람 |
| `PIDPressure` | `False` | 프로세스가 너무 많음 |
| `NetworkUnavailable` | `False` | 노드 네트워크(CNI 경로)가 설정되지 않음 |

`Ready`가 `False`인지 `Unknown`인지부터 가립니다. `False`는 kubelet이 살아서 문제를 보고하고 있다는 뜻이라 `describe`의 메시지에 원인이 적혀 있습니다. `Unknown`은 kubelet이 아예 보고하지 못한다는 뜻입니다. kubelet이 멈췄거나, 노드가 꺼졌거나, 노드와 API 서버 사이 네트워크가 끊긴 경우입니다.

`node01`의 kubelet이 09:00:00에 멈췄다고 하고 시간을 따라가 봅니다.

- **09:00:50**: 컨트롤러 매니저는 보고가 50초(`node-monitor-grace-period` 기본값) 동안 없으면 `Ready`를 `Unknown`으로 바꾸고 `node.kubernetes.io/unreachable` taint를 붙입니다. 새 파드는 이제 이 노드에 배정되지 않습니다.
- **09:05:50**: 파드에는 이 taint를 300초 동안 견디는 toleration이 기본으로 붙어 있습니다. 5분이 지나면 `node01`의 파드에 축출 요청이 나갑니다.
- **그 뒤**: Deployment인 `ingest-api`는 다른 노드에 새 파드가 뜹니다. 하지만 `node01`과 연락이 끊긴 상태라 옛 파드는 `Terminating`으로 남아 있을 수 있습니다.

그러니 노드가 죽은 직후 5분 동안은 파드가 옮겨 가지 않는 게 정상입니다. 기다리지 말고 노드부터 살립니다. 시험에서도 실무에서도 노드에 직접 들어가 봅니다.

```bash
ssh node01
sudo systemctl status kubelet          # Active: 줄을 본다
sudo journalctl -u kubelet --no-pager | tail -30
sudo journalctl -u kubelet -f          # 고친 뒤 실시간으로 지켜보기
```

`systemctl status`의 `Active:` 줄이 `inactive (dead)`면 kubelet이 꺼져 있는 것이고 `activating (auto-restart)`면 뜨자마자 죽기를 되풀이하는 것입니다. 뒤의 경우는 `journalctl`에 마지막으로 남긴 오류가 답입니다. 흔한 원인과 로그는 이렇습니다.

- **kubelet이 꺼져 있음**: `sudo systemctl start kubelet`으로 켜고 재부팅 뒤에도 뜨게 `sudo systemctl enable kubelet`도 합니다.
- **설정 파일 경로나 내용이 틀림**: `failed to load kubelet config file`이 나옵니다. kubeadm은 kubelet 설정을 `/var/lib/kubelet/config.yaml`에, 실행 옵션을 systemd drop-in 파일(`/usr/lib/systemd/system/kubelet.service.d/10-kubeadm.conf`)과 `/var/lib/kubelet/kubeadm-flags.env`에 둡니다. drop-in 파일을 고쳤으면 `sudo systemctl daemon-reload` 뒤에 `restart`합니다.
- **containerd가 죽음**: `container runtime is down`이나 `containerd.sock: connect: no such file or directory`가 나옵니다. `sudo systemctl status containerd`를 보고 살립니다.
- **인증서 문제**: `x509: certificate has expired or is not yet valid`가 나옵니다. kubelet이 API 서버에 접속할 때 쓰는 인증서는 `/etc/kubernetes/kubelet.conf`가 가리키는 `/var/lib/kubelet/pki/kubelet-client-current.pem`이고 정상이라면 kubelet이 만료 전에 알아서 갱신합니다. 갱신이 실패했거나 노드 시계가 크게 틀렸을 때 생깁니다. `sudo openssl x509 -in /var/lib/kubelet/pki/kubelet-client-current.pem -noout -enddate`로 만료일을, `date`로 노드 시계를 봅니다. 컨트롤 플레인 쪽 인증서는 kubeadm이 1년짜리로 만들므로 `sudo kubeadm certs check-expiration`으로 남은 기간을 봅니다.
- **API 서버 주소가 틀림**: `/etc/kubernetes/kubelet.conf`의 `server:` 줄이 엉뚱한 주소나 포트를 가리키면 `connection refused`가 반복됩니다.
- **CNI가 없음**: `network plugin is not ready: cni config uninitialized`가 나오면 kubelet은 살아 있지만 CNI가 설치되지 않았거나 `/etc/cni/net.d`의 설정이 없습니다. 이 경우 노드는 `Ready`가 `False`입니다.

### 디스크와 메모리 압박

`DiskPressure`나 `MemoryPressure`가 `True`가 되면 노드가 `Ready`여도 문제가 생깁니다. kubelet이 노드를 지키려고 파드를 쫓아내기(eviction) 때문입니다. 리눅스 노드의 기본 기준(hard eviction threshold)은 이렇습니다.

| 신호 | 기본 기준 | 100GB 디스크, 16Gi 메모리 노드라면 |
| --- | --- | --- |
| `memory.available` | 100Mi 미만 | 남은 메모리가 100Mi 밑으로 |
| `nodefs.available` | 10% 미만 | 노드 파일시스템 여유가 10GB 밑으로 |
| `imagefs.available` | 15% 미만 | 이미지용 파일시스템 여유가 15GB 밑으로(같은 디스크면 이쪽이 먼저 걸림) |

예를 들어 `ingest-api`가 덤프를 PVC가 아니라 emptyDir이나 컨테이너 안에 쌓고 오래된 이미지도 정리되지 않아 여유 공간이 9GB가 되면 `DiskPressure`가 `True`가 됩니다. 노드에 `node.kubernetes.io/disk-pressure:NoSchedule` taint가 붙고 kubelet은 먼저 안 쓰는 이미지와 죽은 컨테이너를 지우고 그래도 모자라면 파드를 축출합니다. 축출된 파드는 `kubectl get pods`에 `Evicted`로 남습니다.

```bash
kubectl describe node node01 | grep -A8 Conditions
kubectl get pods -A --field-selector status.phase=Failed    # Evicted 파드 찾기
ssh node01
df -h / /var/lib/containerd /var/lib/kubelet               # 어느 파일시스템이 찼나
sudo du -sh /var/log/pods/* | sort -h | tail               # 로그를 많이 쓰는 파드
sudo crictl rmi --prune                                    # 안 쓰는 이미지 정리
```

## 컨트롤 플레인 구성 요소가 멈췄을 때

문제점의 장면으로 돌아갑니다. 금요일에 고친 것은 `/etc/kubernetes/manifests/kube-apiserver.yaml`이었습니다. kubelet은 파일이 바뀐 것을 보고 API 서버를 새 설정으로 다시 띄우려 했고 실패했습니다. API 서버가 없으니 `kubectl`이 안 되고 확인은 컨트롤 플레인 노드 안에서 `<Term>crictl</Term>`로 합니다. crictl은 kubelet과 같은 규약(CRI)으로 containerd에 직접 묻는 명령줄 도구입니다.

```bash
ssh controlplane
sudo crictl ps -a | grep kube-apiserver
```

결과는 두 갈래입니다.

**목록에 아예 없다.** kubelet이 manifest 파일을 읽지 못해 컨테이너를 만들지도 않은 경우입니다. YAML 들여쓰기가 깨졌거나 필드 이름이 틀렸을 때입니다. kubelet 로그에 이유가 남습니다.

```bash
sudo journalctl -u kubelet --no-pager | grep -i apiserver | tail
# 예: "Could not process manifest file" ... "error converting YAML to JSON"
```

**`Exited`로 있고 계속 새로 생긴다.** 파일은 읽혔지만 API 서버 프로세스가 옵션 때문에 뜨자마자 죽는 경우입니다. 컨테이너 로그를 봅니다.

```bash
$ sudo crictl ps -a | grep kube-apiserver
4f1c2a9e8b7d0   ...   Exited    kube-apiserver   7   ...
$ sudo crictl logs 4f1c2a9e8b7d0 | tail -5
Error: invalid argument "--etcd-servers=https://127.0.0.1:2389" ...    # 실제 메시지는 옵션마다 다름
```

컨테이너가 이미 지워져 `crictl logs`로 볼 수 없으면 `/var/log/pods/kube-system_kube-apiserver-controlplane_<uid>/kube-apiserver/` 아래의 로그 파일을 봅니다. 이 예에서는 etcd 포트를 2379가 아닌 2389로 잘못 적은 것이었습니다. API 서버가 etcd에 붙지 못해 끝나고 있었습니다.

고치는 순서는 이렇습니다.

1. manifest를 고치기 전에 **manifests 디렉터리 밖에** 사본을 둡니다(`sudo cp /etc/kubernetes/manifests/kube-apiserver.yaml /root/`). 디렉터리 안에 사본을 두면 kubelet이 그 파일도 static pod로 읽으려 듭니다.
2. 파일을 고칩니다. kubelet은 디렉터리를 주기적으로 다시 읽으므로 따로 재시작하지 않아도 됩니다.
3. `sudo crictl ps | grep kube-apiserver`로 `Running`이 될 때까지 기다립니다. API 서버가 etcd와 연결되고 준비되기까지 수십 초에서 1~2분이 걸립니다. 그사이 `kubectl`이 계속 거절돼도 기다립니다. 급한 마음에 파일을 다시 고치면 처음부터 다시 기다려야 합니다.
4. `kubectl get nodes`가 대답하면 `kubectl get --raw='/readyz?verbose'`로 API 서버 내부 점검 항목이 모두 `ok`인지 봅니다.

API 서버는 살아 있는데 다른 구성 요소가 죽은 경우는 증상으로 짐작합니다.

- **스케줄러가 죽음**: 새 파드가 `Pending`인데 `describe`의 Events가 비어 있습니다. 스케줄러가 있었다면 "어느 노드에도 못 넣었다"는 `FailedScheduling` 이벤트라도 남겼을 것입니다.
- **컨트롤러 매니저가 죽음**: `kubectl -n rag scale deploy ingest-api --replicas=3`을 해도 파드 수가 그대로입니다. ReplicaSet을 맞춰 주는 컨트롤러가 없어서입니다. 노드가 죽어도 `Unknown`으로 바뀌지 않는 것도 이 증상입니다.
- **etcd가 죽음**: API 서버도 etcd에 붙지 못해 죽으므로 첫 번째 갈래와 같은 증상이 됩니다. etcd 데이터 디렉터리 경로를 바꿨다면 [etcd 백업과 복구](./etcd-backup.md)를 봅니다.

```bash
kubectl -n kube-system get pods                       # 이름에 노드명이 붙은 static pod 상태
kubectl -n kube-system logs kube-scheduler-controlplane
kubectl -n kube-system describe pod kube-controller-manager-controlplane
```

## DNS가 안 될 때

`ingest-api` 로그에 이런 줄이 쌓입니다.

```text
NameResolutionError: Failed to resolve 'agent-api' ([Errno -3] Temporary failure in name resolution)
```

파드 안에서 `agent-api`라는 이름은 <Term>CoreDNS</Term>가 Service의 ClusterIP로 바꿔 줍니다. 먼저 같은 namespace에 테스트 파드를 띄워 이름 해석만 따로 확인합니다.

```bash
kubectl -n rag run dnstest --image=busybox:1.28 --rm -it --restart=Never -- nslookup agent-api
kubectl -n rag run dnstest --image=busybox:1.28 --rm -it --restart=Never -- nslookup kubernetes.default
```

`busybox:1.28`은 시험과 예제에서 관례처럼 쓰이는 버전입니다. 더 새 busybox 이미지의 `nslookup`은 search 도메인 처리가 달라 정상인데도 실패처럼 보이는 결과를 낼 때가 있습니다. 공식 문서는 `dnsutils` 이미지로 만든 테스트 파드를 씁니다.

`nslookup`이 실패하면 아래 순서로 봅니다.

```bash
kubectl -n rag exec deploy/ingest-api -- cat /etc/resolv.conf
# nameserver 10.96.0.10                     ← kube-dns Service의 ClusterIP여야 함
# search rag.svc.cluster.local svc.cluster.local cluster.local
kubectl -n kube-system get pods -l k8s-app=kube-dns -o wide     # CoreDNS 파드가 Running인가
kubectl -n kube-system logs -l k8s-app=kube-dns                  # 설정 오류, upstream 실패
kubectl -n kube-system get svc kube-dns                          # ClusterIP가 resolv.conf와 같은가
kubectl -n kube-system get endpointslices -l kubernetes.io/service-name=kube-dns   # 엔드포인트가 비었나
kubectl -n kube-system get configmap coredns -o yaml             # Corefile 오타
```

CoreDNS의 label이 `k8s-app=kube-dns`라는 점이 헷갈립니다. 예전 kube-dns와 호환되도록 이름을 그대로 둔 것입니다. 시험에서 흔한 고장은 CoreDNS Deployment가 0개로 줄어 있거나, Corefile에 오타가 있어 파드가 `CrashLoopBackOff`인 경우입니다. Corefile을 고친 뒤에는 `kubectl -n kube-system rollout restart deploy coredns`로 다시 띄웁니다.

반대로 이름은 IP로 잘 바뀌는데 연결이 안 된다면 DNS 문제가 아닙니다. 다음 절로 넘어갑니다.

## 네트워크 문제 나누기

`ingest-api`가 `agent-api:18081`에 연결하지 못하는 상황을 경로별로 쪼갭니다. 한 번에 하나씩, 테스트 파드에서 목적지를 바꿔 가며 찔러 봅니다.

```bash
kubectl -n rag get svc agent-api                      # ClusterIP 예: 10.103.7.21
kubectl -n rag get endpointslices -l kubernetes.io/service-name=agent-api   # 파드 IP 예: 10.244.2.15
kubectl -n rag get pods -l app=agent-api -o wide      # 그 파드가 있는 노드
kubectl -n rag run nettest --image=busybox:1.28 --rm -it --restart=Never -- \
  wget -qO- -T 3 http://agent-api:18081/             # 이름으로
#   ... http://10.103.7.21:18081/                       ClusterIP로
#   ... http://10.244.2.15:18081/                       파드 IP로
```

HTTP 404 같은 오류라도 응답이 돌아오면 네트워크는 통한 것입니다. `wget`이 시간 초과로 끝날 때만 연결 실패로 봅니다. 결과를 이렇게 읽습니다.

| 이름 | ClusterIP | 파드 IP | 의심할 곳 |
| --- | --- | --- | --- |
| 실패 | 성공 | 성공 | DNS(앞 절) |
| 실패 | 실패 | 성공 | Service: selector가 파드 label과 안 맞아 엔드포인트가 비었거나, 그 노드의 kube-proxy가 죽음 |
| 실패 | 실패 | 실패 | 파드 자체가 안 받음(포트, readiness) 또는 CNI. 같은 노드의 파드에서는 되고 다른 노드에서만 안 되면 CNI 쪽 |
| namespace `rag`로 들어오는 것만 실패 | | | NetworkPolicy가 막음 → [NetworkPolicy](./network-policy.md) |

엔드포인트가 비어 있는 경우가 가장 흔하고 이것은 [서비스](../kubernetes/service.md)의 selector 문제입니다. kube-proxy나 CNI가 의심되면 문제 노드에 뜬 해당 파드를 봅니다.

```bash
kubectl -n kube-system get pods -o wide | grep -E 'kube-proxy|calico|cilium|flannel'
kubectl -n kube-system logs <문제 노드의 kube-proxy 파드>
```

파드끼리 통신하는 구조와 CNI의 역할은 [클러스터 네트워킹](./cluster-networking.md)에서 다룹니다.

## 자원 지표, 이벤트, 컨테이너 출력

**자원 지표.** `kubectl top`은 노드와 파드가 지금 쓰는 CPU와 메모리를 보여 줍니다. 클러스터에 metrics-server가 설치되어 있어야 하고 없으면 `Metrics API not available`이 나옵니다.

```bash
kubectl top nodes
kubectl top pods -n rag --sort-by=memory
kubectl top pods -n rag --containers          # 컨테이너별
kubectl describe node node01 | grep -A8 "Allocated resources"   # requests 합계(예약량)
```

`top`이 보여 주는 것은 실제 사용량이고 스케줄러가 보는 것은 requests 합계입니다. 노드 사용량이 30%인데 새 파드가 `Insufficient memory`로 `Pending`이라면 requests가 이미 다 예약된 것입니다. 이 차이는 [리소스 요청과 제한](../workloads/resources.md)에서 다룹니다. 시험에서는 "CPU를 가장 많이 쓰는 파드 이름을 파일에 적어라" 같은 문제가 나오니 `--sort-by=cpu`와 `-A`를 기억해 둡니다.

**이벤트.** 클러스터 전체의 경고를 시간순으로 모아 봅니다.

```bash
kubectl get events -A --sort-by=.metadata.creationTimestamp | tail -20
kubectl get events -A --field-selector type=Warning
```

이벤트는 API 서버가 기본 1시간(`--event-ttl`)만 보관합니다. 어젯밤 장애의 이벤트는 오늘 아침에 이미 없을 수 있습니다. 오래 남기려면 [로그 수집](../ecosystem/logging.md)으로 따로 모읍니다.

**컨테이너 출력.** 커리큘럼의 "컨테이너 출력 스트림 관리"는 결국 로그를 어디서 보느냐입니다.

```bash
kubectl -n rag logs deploy/ingest-api --since=10m          # 최근 10분
kubectl -n rag logs ingest-api-7d9c6b5f8-x2k4p -p          # 직전에 죽은 컨테이너
kubectl -n rag logs -l app=ingest-api --all-containers --prefix
# API 서버 없이 노드에서: /var/log/pods/<namespace>_<파드>_<uid>/<컨테이너>/0.log
#                       /var/log/containers/ 아래는 그 파일로 가는 링크
```

## 시험에서는

CKA 커리큘럼(v1.37)에서 Troubleshooting은 30%로 다섯 영역 중 가장 큽니다. 항목은 클러스터와 노드, 클러스터 구성 요소, 클러스터와 앱의 자원 사용량 관찰, 컨테이너 출력 스트림, Service와 네트워킹 문제 해결입니다. 이 페이지와 [장애 확인](../kubernetes/troubleshooting.md)이 함께 이 범위를 덮습니다.

시험 환경은 원격 리눅스 데스크톱의 터미널입니다. 문제마다 작업할 호스트가 적혀 있고 `ssh <호스트>`로 들어가 `sudo -i`로 관리자 권한을 얻습니다. ssh 안에서 다시 ssh하는 중첩은 지원하지 않으니 한 문제가 끝나면 `exit`로 나옵니다. 한 문제는 대략 이 순서로 풉니다.

1. 문제의 호스트에 들어갔는지 `hostname`으로 확인합니다. 다른 노드의 kubelet을 고치고 있는 실수가 흔합니다.
2. 위층부터 묻습니다. `kubectl get nodes` → `kubectl -n kube-system get pods` → 해당 노드의 `systemctl status kubelet` 순입니다.
3. 원인을 하나 찾으면 고치고 바로 같은 명령으로 확인합니다. 한 문제에 고장이 둘 숨어 있을 수 있습니다.
4. "재부팅 뒤에도 유지"라는 조건이 있으면 `systemctl enable`까지 합니다.
5. 5~6분 안에 실마리가 안 보이면 표시해 두고 넘어갑니다. 합격선은 66%라 몇 문제를 버려도 됩니다.

자주 틀리는 지점입니다.

- **mirror pod를 `kubectl edit`으로 고침**: 반영되지 않습니다. 노드의 manifest 파일을 고칩니다.
- **manifest 사본을 manifests 디렉터리 안에 둠**: kubelet이 사본도 읽습니다. `/root` 같은 바깥에 둡니다.
- **API 서버를 고치고 바로 포기함**: 다시 뜨는 데 1~2분이 걸릴 수 있습니다. `watch crictl ps`로 지켜봅니다.
- **systemd 설정을 고치고 `daemon-reload`를 빠뜨림**: 서비스 파일이나 drop-in을 바꾸면 `daemon-reload` 뒤에 `restart`합니다.
- **`kubectl get componentstatuses`에 기댐**: deprecated된 명령이라 실제 상태와 다를 수 있습니다. `kube-system` 파드와 `/readyz`를 봅니다.

## 정리

1. `kubectl`은 API 서버를 거치므로 API 서버나 노드가 죽으면 한 층 아래의 도구로 내려감
   - kubelet·containerd는 `systemctl`·`journalctl`, 컨테이너는 `crictl`, 로그 파일은 `/var/log/pods`
2. 확인은 위층부터: API 서버 → 노드 Ready → `kube-system` 파드 → DNS → Service·엔드포인트·NetworkPolicy
3. 노드 `Ready`가 `Unknown`이면 보고가 끊긴 것, `False`면 kubelet이 문제를 보고하는 것
   - 50초 뒤 taint가 붙고 5분 뒤 파드 축출 요청이 나감. 그전에 노드부터 살림
4. 컨트롤 플레인은 static pod라 노드의 `/etc/kubernetes/manifests` 파일로 고침
   - `crictl ps -a`에 없으면 YAML 오류(kubelet 로그), `Exited`면 옵션 오류(`crictl logs`)
5. DNS는 테스트 파드의 `nslookup` → `resolv.conf` → CoreDNS 파드·로그·Service·Corefile 순
6. 연결 문제는 이름, ClusterIP, 파드 IP를 차례로 찔러 어느 층에서 끊기는지 가림
   - `kubectl top`은 실제 사용량, 스케줄링은 requests. 이벤트는 기본 1시간만 남음

## 퀴즈

<Quiz items={[
  {ask: 'kubectl이 "The connection to the server ...:6443 was refused"를 냅니다. 컨트롤 플레인 노드에서 sudo crictl ps -a | grep kube-apiserver를 했더니 아무것도 나오지 않습니다. 다음에 볼 곳은 어디입니까?', opts: ['kubectl -n kube-system logs kube-apiserver-controlplane', 'journalctl -u kubelet 에서 manifest 파일 처리 오류', 'crictl logs 로 API 서버 컨테이너 로그'], ans: 1, why: '컨테이너가 목록에 아예 없으면 kubelet이 manifest를 읽지 못해 만들지도 않은 경우입니다. 이유는 kubelet 로그에 남습니다. kubectl은 API 서버가 없어서 안 되고, crictl logs는 볼 컨테이너가 없습니다.'},
  {ask: 'node01의 kubelet이 10:00:00에 멈췄습니다. 기본 설정이라면 node01의 파드에 축출 요청이 나가기 시작하는 때는 대략 언제입니까?', opts: ['10:00:50', '10:05:00', '10:05:50'], ans: 2, why: '보고가 50초 동안 없으면 10:00:50에 Ready가 Unknown이 되고 unreachable taint가 붙습니다. 파드는 이 taint를 300초 견디는 toleration을 기본으로 가지므로 그로부터 5분 뒤인 10:05:50 무렵 축출이 시작됩니다.'},
  {ask: '테스트 파드에서 agent-api의 ClusterIP로는 응답이 오는데 http://agent-api:18081/ 로는 시간 초과 없이 곧바로 이름을 못 찾았다는 오류가 납니다. 먼저 볼 것은 무엇입니까?', opts: ['agent-api Service의 selector', 'CoreDNS 파드와 kube-dns Service', 'kube-proxy 로그'], ans: 1, why: 'ClusterIP로는 통하니 Service와 kube-proxy, 파드는 정상입니다. 이름을 IP로 바꾸는 단계만 실패하므로 DNS, 즉 CoreDNS 파드 상태와 로그, kube-dns Service와 엔드포인트, 파드의 resolv.conf를 봅니다.'},
]} />

<details>
<summary>더 깊이: kubelet 설정 파일들, kubectl debug node, 노드 문제 감지, 참고한 공식 문서</summary>

**kubelet 설정이 모이는 곳.** kubeadm 클러스터의 kubelet은 세 곳에서 설정을 받습니다. systemd drop-in(`/usr/lib/systemd/system/kubelet.service.d/10-kubeadm.conf`)이 `--bootstrap-kubeconfig`, `--kubeconfig=/etc/kubernetes/kubelet.conf`, `--config=/var/lib/kubelet/config.yaml`을 넘기고 노드별 옵션은 `/var/lib/kubelet/kubeadm-flags.env`에서 옵니다. 클러스터 공통 설정은 `kube-system`의 `kubelet-config` ConfigMap에 올라가 있고 `kubeadm join`이나 업그레이드 때 `config.yaml`로 내려받습니다. 지금 kubelet이 어떤 옵션으로 떠 있는지는 `ps -ef | grep kubelet`으로 가장 빨리 봅니다. 스왑이 켜진 노드에서 기본 설정(`failSwapOn: true`)의 kubelet은 뜨지 않습니다.

**crictl 설정.** `crictl`은 `/etc/crictl.yaml`의 `runtime-endpoint`(containerd라면 `unix:///run/containerd/containerd.sock` 또는 `unix:///var/run/containerd/containerd.sock`)로 런타임을 찾습니다. 설정이 없으면 여러 소켓을 차례로 시도하며 경고를 냅니다. `crictl pods`는 파드 샌드박스, `crictl ps`는 컨테이너, `crictl inspect <id>`는 마운트와 환경변수까지 보여 줍니다.

**kubectl debug node.** 노드에 ssh로 들어갈 수 없는 매니지드 환경에서는 `kubectl debug node/node01 -it --image=busybox:1.28`로 그 노드의 호스트 네임스페이스를 공유하는 디버그 파드를 띄웁니다. 노드 파일시스템은 파드 안의 `/host`에 붙습니다. API 서버가 살아 있어야 쓸 수 있습니다.

**Node Problem Detector.** 커널 오류, 파일시스템 손상, 런타임 멈춤처럼 kubelet이 보지 못하는 노드 문제를 감지해 노드 condition과 이벤트로 올려 주는 DaemonSet입니다. 기본 설치에는 없습니다.

**인증서 갱신.** `kubeadm certs renew all`은 컨트롤 플레인 인증서를 다시 만들지만 이미 떠 있는 static pod는 새 인증서를 읽지 않습니다. 갱신 뒤에는 static pod를 다시 띄웁니다. 공식 문서는 manifest 파일을 잠시 디렉터리 밖으로 옮겼다가(20초 이상) 되돌리는 방법을 적어 둡니다. 클러스터를 1년 안에 한 번씩 업그레이드하면 kubeadm이 그때 인증서를 갱신합니다.

**노드 축출 속도.** 영역 하나의 노드가 대량으로 죽으면 컨트롤러 매니저는 축출 속도를 늦추거나 멈춥니다(`--node-eviction-rate` 기본 초당 0.1개 노드, 비정상 비율이 55%를 넘으면 감속). 네트워크 분할을 노드 고장으로 오해해 클러스터 전체의 파드를 쫓아내지 않게 하는 장치입니다.

참고한 공식 문서

- 클러스터 장애 확인: https://kubernetes.io/docs/tasks/debug/debug-cluster/
- crictl로 노드 디버깅: https://kubernetes.io/docs/tasks/debug/debug-cluster/crictl/
- static pod와 mirror pod: https://kubernetes.io/docs/tasks/configure-pod-container/static-pod/
- kubectl debug node: https://kubernetes.io/docs/tasks/debug/debug-cluster/kubectl-node-debug/
- 노드 상태와 condition: https://kubernetes.io/docs/reference/node/node-status/
- 노드(하트비트, 축출): https://kubernetes.io/docs/concepts/architecture/nodes/
- 노드 압박에 의한 축출: https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/
- DNS 해석 디버깅: https://kubernetes.io/docs/tasks/administer-cluster/dns-debugging-resolution/
- 자원 지표 파이프라인(metrics-server, kubectl top): https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/
- kubeadm의 kubelet 설정: https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/kubelet-integration/
- kubeadm 인증서 관리: https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-certs/
- kubeadm 장애 확인: https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/troubleshooting-kubeadm/
- CKA 시험 환경 안내: https://docs.linuxfoundation.org/tc-docs/certification/tips-cka-and-ckad
- CKA 커리큘럼 v1.37: https://github.com/cncf/curriculum

</details>
