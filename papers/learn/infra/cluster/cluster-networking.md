---
title: 클러스터 네트워킹 (Cluster Networking)
sidebar_position: 6
sidebar_custom_props:
  short: 클러스터 네트워킹
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ClusterNetworkingRanges from '@site/src/components/viz/infra/cluster/ClusterNetworkingRanges';
import ClusterNetworkingPacketPath from '@site/src/components/viz/infra/cluster/ClusterNetworkingPacketPath';
import Term from '@site/src/components/Term';

클러스터 네트워킹은 파드가 어느 노드에 뜨든 서로 IP로 접근하고 Service 이름과 가상 IP가 실제 파드로 이어지게 만드는 아래층 장치들을 말합니다. 쿠버네티스는 "모든 파드는 주소 변환 없이 서로 통신한다"는 약속만 정하고 그 약속은 <Term>CNI</Term> 플러그인, <Term>kube-proxy</Term>, <Term>CoreDNS</Term>가 나눠서 지킵니다. 예제에서 ingest-api가 ConfigMap의 `AGENT_API: http://agent-api:18081/...`로 agent-api를 부를 때 이름이 IP로 바뀌고 그 IP가 다른 노드의 파드까지 가는 길 전체가 이 페이지의 범위입니다. Service 객체 자체는 [서비스](../kubernetes/service.md)에서 다뤘으니 여기서는 그 밑을 봅니다. 2026년 12월 기준이고 쿠버네티스 v1.37로 확인했습니다.

이런 상황에서 쓰입니다.

- **클러스터를 만들 때**: 파드 대역과 서비스 대역을 정하고 CNI를 고릅니다. [kubeadm](./kubeadm.md)의 `--pod-network-cidr`가 여기서 정한 값입니다.
- **노드를 건너면 연결이 안 될 때**: 같은 노드에선 되는데 다른 노드의 파드로는 안 되면 CNI 쪽입니다.
- **이름이 안 풀리거나 느릴 때**: CoreDNS 설정과 파드의 `ndots`를 봅니다.
- **CKA 시험**: 커리큘럼의 "파드 사이 연결 이해", "CoreDNS 이해와 사용", "CNI·CSI·CRI 같은 확장 인터페이스 이해"가 이 내용입니다.

## 배경

쿠버네티스 이전에 Docker만으로 서버 여러 대를 쓸 때는 컨테이너가 다른 서버의 컨테이너에 바로 접근할 수 없었습니다. 컨테이너 IP는 그 서버 안에서만 통했으므로 `-p 18083:18083`처럼 서버 포트에 묶어 열고 상대는 "서버 IP:포트"로 불렀습니다. 서버 한 대에 같은 포트를 쓰는 컨테이너를 둘 띄울 수 없고 포트 번호를 사람이 나눠 관리해야 했습니다.

쿠버네티스는 이 방식을 버리고 파드마다 IP를 하나씩 줍니다. 그러면 새 문제가 생깁니다. 노드 두 대짜리 클러스터에서 ingest-api가 node1에, agent-api가 node2에 떴다고 합시다. 아래 그림이 그 상황입니다.

<ClusterNetworkingRanges />

사내 라우터와 스위치가 아는 주소는 노드 IP(192.168.10.11, 192.168.10.12)뿐입니다. 파드 IP 10.244.1.5와 10.244.2.8은 쿠버네티스가 노드 안에서 만든 주소라 사내망은 모릅니다. ingest-api가 10.244.2.8로 보낸 패킷을 node1이 그대로 사내망에 내보내면 라우터는 보낼 곳을 찾지 못합니다. 그림 가운데의 물음표가 이 문제입니다. 아래쪽 Service IP 10.96.12.40은 사정이 더 묘합니다. 이 주소를 가진 네트워크 카드는 어느 노드에도 없습니다.

이 두 주소로 실제 통신이 되게 만드는 것이 이 페이지의 내용입니다. 파드 IP 사이의 길은 CNI 플러그인이, Service IP를 파드 IP로 바꾸는 일은 kube-proxy가, 이름을 Service IP로 바꾸는 일은 CoreDNS가 맡습니다.

## 네트워크 모델: 쿠버네티스가 약속하는 것

쿠버네티스 공식 문서의 네트워크 모델은 다음을 요구합니다.

1. 파드마다 클러스터 전체에서 겹치지 않는 IP가 하나 있습니다. 파드 안의 컨테이너들은 그 IP와 네트워크를 함께 쓰므로 서로 `localhost`로 접근합니다.
2. 모든 파드는 같은 노드든 다른 노드든 다른 모든 파드와 통신할 수 있습니다. 중간에 프록시나 주소 변환(<Term>NAT</Term>)이 없어서 agent-api가 보는 보낸 쪽 주소는 ingest-api 파드의 IP 그대로입니다.
3. 노드의 에이전트(kubelet 등)는 그 노드의 모든 파드와 통신할 수 있습니다.
4. Service는 파드가 바뀌어도 그대로인 IP와 이름을 주고 NetworkPolicy로 이 기본 연결을 좁힐 수 있습니다.

쿠버네티스 본체가 직접 구현하는 부분은 적습니다. 나머지는 API만 정하고 바깥 부품에 맡깁니다.

| 하는 일 | 맡는 부품 | 예제에서 |
| --- | --- | --- |
| 파드의 네트워크 공간 만들기 | 컨테이너 런타임(containerd 등) | 파드가 뜰 때 빈 네트워크 공간을 만듦 |
| 파드에 IP 주고 노드 사이 길 놓기 | CNI 플러그인(Calico, Cilium, Flannel 등) | 10.244.1.5에서 10.244.2.8로 가는 길 |
| Service IP를 파드 IP로 바꾸기 | kube-proxy(또는 이를 대신하는 CNI) | 10.96.12.40 → 10.244.2.8 |
| 이름을 IP로 바꾸기 | CoreDNS | `agent-api` → 10.96.12.40 |
| 파드 사이 연결 막기 | CNI 플러그인 | [NetworkPolicy](./network-policy.md) |
| 클러스터 밖에서 들어오기 | Ingress 컨트롤러, Gateway 구현 | [Ingress와 Gateway API](./ingress-gateway.md) |

## 세 대역: 노드 IP, 파드 CIDR, 서비스 CIDR

클러스터에는 겹치면 안 되는 주소 대역이 셋 있습니다. 주소 대역은 <Term>CIDR</Term> 표기로 적습니다. `10.244.0.0/16`은 앞 16비트가 고정이라는 뜻이고 남은 16비트로 2의 16제곱, 65,536개의 주소를 담습니다.

| 대역 | 예제 값 | 누가 정하고 나눠 주나 |
| --- | --- | --- |
| 노드 IP | `192.168.10.0/24` | 사내망(DHCP나 고정 IP). kubelet이 노드 객체에 적음 |
| 파드 CIDR | `10.244.0.0/16` | 클러스터를 만들 때 정함. 노드마다 `/24`씩 잘라 주고 CNI가 그 안에서 파드에 줌 |
| 서비스 CIDR | `10.96.0.0/12` | kube-apiserver의 `--service-cluster-ip-range`. Service를 만들 때 하나씩 줌 |

kubeadm으로 만든다면 이렇게 정합니다. `10.96.0.0/12`는 kubeadm의 기본값이고 파드 대역은 CNI 설명서가 권하는 값을 따릅니다(Flannel의 기본 매니페스트는 `10.244.0.0/16`을 씁니다).

```bash
sudo kubeadm init --pod-network-cidr=10.244.0.0/16 --service-cidr=10.96.0.0/12
```

숫자로 따라가 봅니다. 파드 대역 `/16`을 노드마다 `/24`로 자르면 노드 몫은 256칸이고 `/16` 안에 `/24`는 2의 8제곱, 256개 들어갑니다. 노드는 256대까지, 노드 한 대에는 파드가 250개 남짓까지 들어갑니다. kubelet이 노드 한 대에 띄우는 파드 수의 기본 한도가 110개라 칸은 넉넉합니다. 서비스 대역 `/12`는 2의 20제곱, 약 104만 개라 Service가 모자랄 일은 거의 없습니다.

노드가 받은 파드 대역은 노드 객체에서 볼 수 있습니다.

```text
$ kubectl get nodes -o custom-columns=NAME:.metadata.name,IP:.status.addresses[0].address,PODCIDR:.spec.podCIDR
NAME    IP              PODCIDR
node1   192.168.10.11   10.244.1.0/24
node2   192.168.10.12   10.244.2.0/24
```

Calico처럼 자체 주소 관리(IPAM)를 쓰는 CNI는 이 값을 무시하고 자기 방식으로 칸을 나누기도 합니다. 그때는 CNI의 명령으로 확인합니다.

**대역이 겹치면 생기는 일**: 사내에 `10.96.0.0/16`을 쓰는 서버 대역이 이미 있다고 합시다. 서비스 대역 `10.96.0.0/12`가 그 범위를 덮으므로, 파드에서 사내 서버 `10.96.5.20`으로 보낸 연결은 kube-proxy 규칙이나 노드 경로에 먼저 걸려 사내망으로 나가지 못합니다. 증상은 "클러스터 밖에서는 잘 되는 사내 서버에 파드만 못 붙는다"로 나타납니다. 대역은 클러스터를 만든 뒤 바꾸기 어려우므로 처음에 사내망 담당자와 겹치지 않는 범위를 확인합니다.

## CNI 플러그인이 하는 일

CNI(Container Network Interface)는 "파드가 생길 때 네트워크를 붙이고 지워질 때 떼는 프로그램"의 규격입니다. 파드가 노드에 배정되면 다음 순서로 일이 일어납니다.

1. kubelet이 컨테이너 런타임(containerd)에 파드를 만들라고 합니다.
2. 런타임이 파드용 빈 네트워크 공간(network namespace)을 만들고 `/etc/cni/net.d/`의 설정 파일을 읽어 `/opt/cni/bin/` 아래의 CNI 실행 파일을 부릅니다.
3. CNI 플러그인이 <Term>veth</Term> 쌍을 만들어 한쪽 끝을 파드 안에 `eth0`으로 넣고 다른 끝은 노드에 둡니다.
4. 노드의 파드 대역에서 IP 하나(10.244.1.5)를 골라 파드의 `eth0`에 붙이고 기본 경로를 노드 쪽으로 잡습니다.
5. 노드 쪽 끝을 브리지(Flannel이면 `cni0`)에 꽂거나 노드 경로 표에 이 파드로 가는 경로를 적습니다.

같은 노드의 파드끼리는 여기까지만으로 이미 통신이 됩니다. node1의 ingest-api와 reindex는 같은 브리지에 꽂혀 있으니 스위치에 연결된 두 컴퓨터처럼 통신합니다.

CNI가 아직 설치되지 않은 클러스터에서는 노드가 `NotReady`로 남고 CoreDNS 파드가 `Pending`에서 넘어가지 않습니다. kubeadm으로 클러스터를 만든 직후 가장 흔히 보는 상태입니다.

```text
$ kubectl describe node node1 | grep -i network
  Ready  False ... container runtime network not ready: NetworkReady=false
                   reason:NetworkPluginNotReady message:Network plugin returns error: cni plugin not initialized
```

노드에 들어가서 보면 CNI가 어떻게 설정됐는지 알 수 있습니다.

```bash
ls /etc/cni/net.d/          # 예: 10-flannel.conflist
ls /opt/cni/bin/            # bridge, host-local, loopback, flannel, portmap ...
ip -br addr | grep -E 'cni0|flannel|veth'
```

### 노드를 건너는 두 가지 방식

다른 노드의 파드로 가는 길은 크게 두 가지입니다.

**<Term>오버레이 네트워크</Term>**: 파드 패킷을 노드 IP 패킷 안에 통째로 넣어 보냅니다. 많이 쓰는 형식이 <Term>VXLAN</Term>입니다. ingest-api가 보낸 패킷(10.244.1.5 → 10.244.2.8)을 node1이 UDP 패킷(192.168.10.11 → 192.168.10.12)의 내용물로 넣고 node2가 받아서 꺼냅니다. 사내망은 바깥의 노드 IP만 보고 배달하므로 파드 대역을 몰라도 됩니다. 노드끼리 UDP 한 포트(Flannel과 Cilium의 VXLAN 기본은 8472)만 통하면 어디서나 동작합니다.

대가는 크기입니다. VXLAN이 붙이는 바깥 헤더는 50바이트(이더넷 14 + IP 20 + UDP 8 + VXLAN 8)입니다. 노드 네트워크의 <Term>MTU</Term>(패킷 하나의 최대 크기)가 1500이면 파드 쪽은 1450으로 줄여야 합니다. CNI가 보통 알아서 맞추지만 노드 네트워크가 이미 1450짜리 터널 위에 있는 환경에서 CNI가 1450을 그대로 쓰면 큰 패킷만 사라집니다. 작은 요청은 되는데 큰 응답이나 첨부 다운로드만 멈추면 MTU를 의심합니다.

**라우팅**: 감싸지 않고 경로 표로 보냅니다. 각 노드나 사내 라우터에 "10.244.2.0/24는 192.168.10.12로"라는 경로를 넣습니다. 경로를 알리는 방법은 노드가 같은 L2 망에 있을 때 노드 경로 표에 직접 적는 방식(Flannel의 host-gw), 라우터와 <Term>BGP</Term>로 경로를 주고받는 방식(Calico) 등이 있습니다. 헤더가 붙지 않아 MTU를 줄일 필요가 없고 패킷 처리도 가볍습니다. 대신 사내망이 파드 대역을 받아 줘야 합니다. 클라우드에서는 VPC가 모르는 출발 주소를 버리기도 해서 클라우드 전용 CNI(AWS VPC CNI 등)는 아예 파드에 VPC 주소를 줍니다. 이 부분은 [매니지드 쿠버네티스](../ecosystem/managed-kubernetes.md)에서 다룹니다.

| | 오버레이(VXLAN 등) | 라우팅(BGP, host-gw 등) |
| --- | --- | --- |
| 사내망에 요구하는 것 | 노드끼리 UDP 한 포트 | 파드 대역 경로를 받아 줄 것 |
| 패킷 크기 | 50바이트 손해, MTU 1450 | 손해 없음 |
| 패킷 캡처에서 보이는 것 | 바깥은 노드 IP, 안은 파드 IP | 파드 IP 그대로 |
| 맞는 환경 | 망을 마음대로 못 바꾸는 곳, 처음 구축 | 망 팀과 협의 가능, 성능이 중요한 곳 |

## 주요 CNI: Calico, Cilium, Flannel

2026년 12월 기준으로 온프렘 클러스터에서 자주 고르는 세 가지입니다(확인한 버전: Calico v3.33, Cilium v1.20, Flannel v0.28).

| | Flannel | Calico | Cilium |
| --- | --- | --- | --- |
| 노드 사이 방식 | VXLAN(권장 기본), host-gw, WireGuard | BGP 라우팅, VXLAN, IP-in-IP | VXLAN(기본) 또는 Geneve 오버레이, 네이티브 라우팅 |
| 패킷 처리 | 리눅스 브리지·경로 표 | iptables, nftables, <Term>eBPF</Term> 중 선택 | eBPF |
| NetworkPolicy | 본체는 집행 안 함. Helm 차트 옵션이나 다른 CNI와 묶어야 함 | 집행함. 자체 정책 객체(전역 정책 등)도 있음 | 집행함. L7(HTTP 경로 등) 정책도 있음 |
| kube-proxy 대체 | 없음 | eBPF 모드에서 가능 | 가능(kube-proxy 없이 운영) |
| 고르는 이유 | 가장 단순함, 실습·작은 클러스터 | 정책이 필요하고 망 팀과 BGP를 맞출 수 있음 | 대규모, 관측(Hubble), L7 정책, 서비스 메시 기능 |

eBPF는 리눅스 커널 안에서 검증된 작은 프로그램을 돌리는 기능입니다. iptables는 규칙 목록을 위에서부터 훑지만 Cilium은 Service와 파드 정보를 커널 안의 해시 표에 넣고 eBPF 프로그램이 바로 찾아 패킷을 보냅니다. 그래서 Service가 수천 개인 클러스터에서 규칙 갱신과 패킷 처리가 빨라집니다.

예제처럼 사내 서버 몇 대에 RAG 시스템을 올린다면 고르는 기준은 대략 이렇습니다. 실습이나 네트워크 격리가 필요 없는 작은 클러스터면 Flannel로 충분합니다. 다음 페이지의 NetworkPolicy를 쓸 계획이면 처음부터 Calico나 Cilium을 고릅니다. Flannel로 시작해서 나중에 바꾸려면 노드의 네트워크를 다시 짜야 하므로 사실상 재구축입니다.

## kube-proxy: Service IP를 파드 IP로 바꾸기

kube-proxy는 노드마다 DaemonSet으로 하나씩 도는 프로그램입니다. API 서버에서 Service와 <Term>EndpointSlice</Term>의 변화를 지켜보다가, 노드의 커널에 "이 Service IP:port로 가는 패킷은 이 파드들 중 하나로 보내라"는 규칙을 깔아 둡니다. kube-proxy가 패킷을 직접 중계하지는 않습니다. 패킷은 커널이 규칙대로 처리합니다.

리눅스에서 고를 수 있는 모드는 셋입니다.

| 모드 | 상태 (v1.37 기준) | 특징 |
| --- | --- | --- |
| <Term>iptables</Term> | 기본값 | 오래 쓰인 방식. Service와 파드가 수만 개면 규칙 갱신이 느려짐 |
| <Term>nftables</Term> | v1.33부터 GA. 커널 5.13 이상 | iptables의 후속. 갱신과 처리가 빠름. 나중에 기본값이 될 예정 |
| <Term>IPVS</Term> | v1.35부터 deprecated | 커널 로드밸런서를 쓰는 방식. v1.40부터 기본으로 꺼질 예정. nftables나 iptables로 옮기라는 것이 공식 권고 |

공식 문서는 업그레이드 중에 모드가 슬그머니 바뀌지 않도록 설정에 모드를 명시하라고 권합니다. kubeadm 클러스터라면 kube-proxy의 ConfigMap에서 봅니다. `mode: ""`처럼 비어 있으면 기본값(iptables)입니다.

```bash
kubectl -n kube-system get cm kube-proxy -o yaml | grep -n 'mode:'
```

### iptables 모드에서 일어나는 일

agent-api를 replicas 3으로 늘렸다고 합시다. Service ClusterIP는 10.96.12.40, 파드는 10.244.2.8, 10.244.1.12, 10.244.3.4입니다. node1에서 nat 표를 보면 대략 이런 규칙이 있습니다(긴 체인 이름과 주석은 줄였습니다).

```text
$ sudo iptables-save -t nat | grep -E 'agent-api|KUBE-SVC-AGT|KUBE-SEP-AGT'
-A KUBE-SERVICES -d 10.96.12.40/32 -p tcp --dport 18081 -j KUBE-SVC-AGT
-A KUBE-SVC-AGT -m statistic --mode random --probability 0.33333 -j KUBE-SEP-AGT1
-A KUBE-SVC-AGT -m statistic --mode random --probability 0.50000 -j KUBE-SEP-AGT2
-A KUBE-SVC-AGT -j KUBE-SEP-AGT3
-A KUBE-SEP-AGT1 -p tcp -j DNAT --to-destination 10.244.2.8:18081
-A KUBE-SEP-AGT2 -p tcp -j DNAT --to-destination 10.244.1.12:18081
-A KUBE-SEP-AGT3 -p tcp -j DNAT --to-destination 10.244.3.4:18081
```

1. `KUBE-SERVICES`에서 목적지가 10.96.12.40:18081인 TCP 패킷만 `KUBE-SVC-AGT`로 넘어갑니다.
2. `KUBE-SVC-AGT`는 파드를 무작위로 고릅니다. 확률이 1/3, 1/2, 나머지로 적혀 있어 고르지 않아 보이지만 계산하면 같습니다. 첫 줄에 걸릴 확률은 1/3입니다. 둘째 줄은 첫 줄에 안 걸린 2/3 중 절반이라 2/3 × 1/2 = 1/3입니다. 셋째 줄은 남은 1/3입니다.
3. 고른 `KUBE-SEP-` 체인이 목적지를 파드 IP:18081로 바꿉니다. 이 주소 바꿈이 <Term>DNAT</Term>입니다.
4. 커널의 <Term>conntrack</Term>이 이 연결을 기억합니다. 같은 연결의 다음 패킷은 규칙을 다시 타지 않고 같은 파드로 가고 돌아오는 응답의 보낸 쪽 주소는 10.96.12.40으로 되돌려집니다.

DNAT는 받는 노드가 아니라 **보내는 파드가 있는 노드**에서 일어납니다. node1의 ingest-api가 보낸 패킷은 node1을 떠나기 전에 이미 목적지가 파드 IP로 바뀌어 있습니다. 이 규칙은 연결을 맺을 때 한 번 파드를 고르므로, HTTP keep-alive로 연결 하나를 오래 쓰는 클라이언트는 replicas를 늘려도 한 파드에만 요청을 보낼 수 있습니다.

Service IP로 `ping`이 안 되는 것도 같은 이유입니다. 규칙은 Service에 적힌 TCP·UDP 포트에만 걸리고 10.96.12.40에 응답할 네트워크 카드는 없습니다. ping이 안 되는데 `curl agent-api.rag:18081/health`는 되면 정상입니다.

nftables 모드는 같은 일을 nftables 표로 합니다. 노드에서 `sudo nft list table ip kube-proxy`로 봅니다. Cilium처럼 kube-proxy를 대신하는 CNI는 이런 규칙 없이 eBPF로 소켓을 여는 순간 목적지를 파드 IP로 바꿉니다. 이 경우 iptables를 봐도 Service 규칙이 없으니 CNI의 명령(`cilium service list` 등)으로 확인합니다.

## CoreDNS와 ndots

파드가 `agent-api`라는 이름을 IP로 바꿀 때 묻는 곳이 CoreDNS입니다. `kube-system`에 Deployment로 떠 있고 앞에는 `kube-dns`라는 이름의 Service가 있습니다(예전 DNS 서버 이름을 그대로 쓴 것입니다). kubeadm은 이 Service에 서비스 대역의 열 번째 주소, 예제라면 10.96.0.10을 줍니다. kubelet이 파드를 만들 때 `/etc/resolv.conf`에 이 주소를 적습니다.

```text
$ kubectl -n rag exec deploy/ingest-api -- cat /etc/resolv.conf
search rag.svc.cluster.local svc.cluster.local cluster.local
nameserver 10.96.0.10
options ndots:5
```

### Corefile

CoreDNS의 설정 파일은 <Term>Corefile</Term>이고 `kube-system`의 ConfigMap `coredns`에 들어 있습니다. kubeadm이 까는 기본값은 이렇습니다.

```text
.:53 {
    errors
    health {
        lameduck 5s
    }
    ready
    kubernetes cluster.local in-addr.arpa ip6.arpa {
        pods insecure
        fallthrough in-addr.arpa ip6.arpa
        ttl 30
    }
    prometheus :9153
    forward . /etc/resolv.conf
    cache 30
    loop
    reload
    loadbalance
}
```

줄마다 하나의 플러그인입니다. 중요한 것만 봅니다.

- `kubernetes cluster.local ...`: `*.cluster.local` 이름을 API 서버의 Service와 파드 정보로 답합니다. `agent-api.rag.svc.cluster.local`은 여기서 10.96.12.40이 됩니다.
- `forward . /etc/resolv.conf`: 클러스터 이름이 아닌 것은 노드의 DNS 서버로 넘깁니다. `files.partner.example.com` 같은 바깥 이름이 이 길로 갑니다.
- `cache 30`: 답을 30초 동안 기억합니다.
- `reload`: ConfigMap을 고치면 다시 읽습니다. 공식 문서는 반영까지 2분 정도 여유를 두라고 합니다.

사내 DNS에만 있는 이름을 파드에서 풀어야 할 때가 있습니다. EAI 서버나 첨부 파일 서버가 `*.corp.internal` 같은 사내 도메인에 있다면, 그 도메인만 사내 DNS 서버로 보내는 블록을 Corefile에 더합니다.

```text
corp.internal:53 {
    errors
    cache 30
    forward . 192.168.10.53
}
```

```bash
kubectl -n kube-system edit cm coredns            # 위 블록을 .:53 블록 뒤에 추가
kubectl -n kube-system rollout restart deploy coredns   # 기다리지 않고 바로 반영하려면
```

### ndots: 바깥 이름이 느린 이유

`options ndots:5`는 "이름에 점이 다섯 개보다 적으면 검색 목록을 먼저 붙여 본다"는 뜻입니다. 클러스터 안 이름을 짧게 쓰게 해 주는 장치인데, 바깥 이름에는 헛걸음이 생깁니다.

ingest-api가 첨부 파일을 받으려고 `files.partner.example.com`을 부른다고 합시다. 점이 세 개라 5보다 적으므로 리졸버는 이 순서로 묻습니다.

1. `files.partner.example.com.rag.svc.cluster.local` → 없음
2. `files.partner.example.com.svc.cluster.local` → 없음
3. `files.partner.example.com.cluster.local` → 없음
4. `files.partner.example.com` → 찾음

이름 넷을 IPv4(A)와 IPv6(AAAA)로 각각 물으면 질의가 8번이고 그중 6번은 "없음"으로 끝납니다. 노드의 `/etc/resolv.conf`에 검색 도메인이 더 있으면 그만큼 늘어납니다. 요청 하나에 첨부를 여러 개 받는 ingest-api라면 DNS 질의가 몇 배로 불어나 CoreDNS가 바빠지고 가끔 질의 하나가 늦으면 요청 전체가 늦어집니다.

고치는 방법은 둘입니다. 이름 끝에 점을 붙여 `files.partner.example.com.`처럼 완전한 이름으로 적으면 검색 목록을 건너뜁니다. 설정을 손대기 어려우면 파드 spec에서 `ndots`를 낮춥니다.

```yaml
# Deployment ingest-api의 파드 template
spec:
  dnsConfig:
    options:
      - name: ndots
        value: "2"
```

`ndots: 2`면 점이 세 개인 `files.partner.example.com`은 바로 원래 이름으로 묻고(질의 2번) 점이 하나인 `agent-api.rag`는 여전히 검색 목록을 붙여 찾습니다. 점이 둘인 클러스터 안 이름(`agent-api.rag.svc`처럼)을 쓰는 곳이 있다면 원래 이름부터 묻게 되니 그런 이름은 쓰지 않거나 끝까지 적습니다.

이름 풀이를 확인할 때는 공식 문서의 디버깅 파드를 띄워 봅니다.

```bash
kubectl apply -f https://k8s.io/examples/admin/dns/dnsutils.yaml
kubectl exec -it dnsutils -- nslookup agent-api.rag
kubectl -n kube-system logs -l k8s-app=kube-dns --tail=20
```

## 한 요청의 길: ingest-api에서 다른 노드의 agent-api까지

지금까지의 부품을 한 요청에 꿰어 봅니다. CNI는 Flannel(VXLAN), kube-proxy는 iptables 모드, ingest-api는 node1(10.244.1.5), 고른 agent-api 파드는 node2(10.244.2.8)입니다. 아래 그림에서 "다음 step"을 누르며 패킷의 위치와 주소가 어떻게 바뀌는지 따라갑니다.

<ClusterNetworkingPacketPath />

그림의 step을 숫자로 다시 적으면 이렇습니다.

1. **이름 풀기**: `agent-api`는 검색 목록 첫 항목으로 `agent-api.rag.svc.cluster.local`이 되고 CoreDNS가 10.96.12.40을 돌려줍니다.
2. **파드가 보냄**: 첫 패킷은 `10.244.1.5:51234 → 10.96.12.40:18081`입니다.
3. **veth를 지나 노드로**: 주소는 그대로입니다.
4. **DNAT**: node1의 kube-proxy 규칙이 목적지를 `10.244.2.8:18081`로 바꾸고 conntrack에 적습니다. step 1~8 중 안쪽 주소가 바뀌는 곳은 여기와 마지막 응답뿐입니다.
5. **감싸기**: 경로 표의 `10.244.2.0/24 → flannel.1`에 걸려 바깥 헤더 `192.168.10.11 → 192.168.10.12, UDP 8472`가 붙습니다.
6. **사내망**: 라우터는 바깥 헤더의 노드 IP만 보고 node2로 배달합니다.
7. **풀기와 전달**: node2가 바깥 헤더를 벗기고 브리지와 veth를 거쳐 agent-api에 넘깁니다. agent-api가 보는 보낸 쪽은 10.244.1.5입니다.
8. **응답**: `10.244.2.8 → 10.244.1.5`로 돌아와 node1의 conntrack이 보낸 쪽을 10.96.12.40으로 되돌립니다.

연결이 안 될 때는 이 순서를 거꾸로 짚어 층을 가립니다. 이름이 안 풀리면 1(CoreDNS), 파드 IP로 직접은 되는데 Service 이름으로만 안 되면 4(kube-proxy나 EndpointSlice), 같은 노드의 파드끼리는 되는데 다른 노드로만 안 되면 5~7(CNI, 노드 사이 방화벽의 UDP 8472, MTU)입니다.

```bash
# 파드 IP로 직접: CNI 확인
kubectl -n rag run t --rm -it --image=busybox:1.36 --restart=Never -- wget -qO- -T 3 http://10.244.2.8:18081/health
# Service 이름으로: DNS와 kube-proxy 확인
kubectl -n rag run t --rm -it --image=busybox:1.36 --restart=Never -- wget -qO- -T 3 http://agent-api:18081/health
```

## 시험에서는

CKA 커리큘럼(v1.37, 2026년 12월 기준)의 "Services & Networking"(20%)에 파드 사이 연결과 CoreDNS가, "Cluster Architecture, Installation & Configuration"(25%)에 CNI 같은 확장 인터페이스 이해가 들어 있습니다. CKAD는 이 아래층을 직접 묻지 않습니다. 시험장에서 쓰는 명령은 이 정도입니다.

```bash
kubectl get pods -A -o wide | grep -E 'coredns|kube-proxy|calico|cilium|flannel'   # 네트워크 부품이 다 떠 있나
kubectl get nodes -o wide                                     # NotReady면 CNI부터
kubectl -n kube-system get cm coredns -o yaml                 # Corefile
kubectl -n kube-system get svc kube-dns                       # DNS Service IP
kubectl run t --rm -it --image=busybox:1.36 --restart=Never -- nslookup agent-api.rag
kubectl explain pod.spec.dnsConfig                            # 필드 이름이 기억 안 날 때
```

자주 틀리는 곳은 이렇습니다.

- **CNI 설치 문제에서 파드 대역을 안 맞춤**: 매니페스트의 기본 대역(예: `10.244.0.0/16`)과 `kubeadm init --pod-network-cidr` 값이 다르면 파드에 IP가 안 붙거나 노드 사이가 안 됩니다.
- **CoreDNS ConfigMap을 고치고 바로 확인**: `reload`가 읽기 전이라 예전 동작이 보입니다. 기다리거나 CoreDNS를 재시작합니다.
- **busybox의 nslookup 결과를 그대로 믿음**: 일부 busybox 버전의 nslookup은 검색 목록을 다르게 다뤄 헷갈리는 결과를 냅니다. 이상하면 완전한 이름(`agent-api.rag.svc.cluster.local`)으로 다시 묻거나 공식 dnsutils 파드를 씁니다.
- **ping으로 Service를 시험함**: ClusterIP는 ping에 답하지 않는 것이 정상입니다.

## 정리

1. 네트워크 모델: 파드마다 클러스터 전체에서 하나뿐인 IP, 파드 사이에 NAT 없음
   - 쿠버네티스는 약속만 하고 CNI, kube-proxy, CoreDNS가 나눠서 구현
2. 대역 셋은 겹치면 안 됨
   - 노드 IP(사내망), 파드 CIDR(노드마다 `/24`), 서비스 CIDR(kubeadm 기본 `10.96.0.0/12`)
   - 사내망 대역과 겹치면 파드가 그 사내 서버에 못 감
3. CNI는 veth와 IP를 붙이고 노드 사이 길을 놓음
   - 오버레이(VXLAN, 50바이트 손해, MTU 1450) 또는 라우팅(BGP 등, 망 협조 필요)
   - Flannel은 단순, Calico는 정책과 BGP, Cilium은 eBPF와 kube-proxy 대체
4. kube-proxy는 보내는 노드에서 Service IP를 파드 IP로 DNAT
   - 모드: iptables(기본), nftables(v1.33 GA), IPVS(v1.35 deprecated)
   - 파드 고르기는 연결 단위, conntrack이 응답 주소를 되돌림
5. CoreDNS는 `kube-system`의 ConfigMap `coredns`(Corefile)로 설정
   - `ndots:5` 때문에 바깥 이름은 헛질의가 생김. 끝에 점을 붙이거나 `dnsConfig`로 낮춤
6. 안 되면 층을 가름: 이름(CoreDNS) → Service(kube-proxy) → 노드 사이(CNI, UDP 8472, MTU)

## 퀴즈

<Quiz items={[
  {ask: 'agent-api가 replicas 4입니다. iptables 모드의 KUBE-SVC 체인에서 둘째 규칙의 probability는 얼마로 적혀 있어야 네 파드가 똑같이 1/4씩 받을까요?', opts: ['0.25', '0.33333', '0.5'], ans: 1, why: '첫 규칙은 1/4로 걸립니다. 둘째 규칙에는 첫 규칙에 안 걸린 3/4만 오므로, 여기서 1/3로 걸리면 3/4 × 1/3 = 1/4입니다. 셋째는 0.5, 넷째는 확률 없이 나머지를 받습니다.'},
  {ask: 'node1의 ingest-api가 같은 node1의 reindex 파드에는 접근이 되는데, node2의 agent-api 파드 IP로는 연결이 시간 초과로 끝납니다. CoreDNS는 정상입니다. CNI는 Flannel(VXLAN)입니다. 가장 먼저 볼 곳은?', opts: ['노드 사이 방화벽이 UDP 8472를 막는지', 'agent-api Service의 selector', 'CoreDNS의 forward 설정'], ans: 0, why: '같은 노드에서는 되고 노드를 건널 때만 안 되니 노드 사이 길이 문제입니다. Flannel VXLAN은 노드끼리 UDP 8472로 감싼 패킷을 주고받으므로 그 포트가 막히면 파드 IP로도 접근할 수 없습니다. 파드 IP로 직접 부른 것이라 Service와 DNS는 관계가 없습니다.'},
  {ask: 'ndots:5인 파드가 api.vendor.io(점 2개)를 부릅니다. 검색 목록은 rag.svc.cluster.local, svc.cluster.local, cluster.local 셋이고, A와 AAAA를 모두 묻습니다. 실제로 찾기까지 DNS 질의는 몇 번입니까?', opts: ['2번', '6번', '8번'], ans: 2, why: '점이 5개보다 적으니 검색 목록 셋을 먼저 붙여 보고 마지막에 원래 이름을 묻습니다. 이름 4개 × (A, AAAA) 2종 = 8번이고, 앞의 6번은 없음으로 끝납니다. 끝에 점을 붙이거나 ndots를 2로 낮추면 2번이 됩니다.'},
]} />

## 영상으로 보기

- [Container Network Interface (CNI) Explained in 7 Minutes](https://www.youtube.com/watch?v=l2BS_kuQxBA): KodeKloud, 약 6분, 영어

<details>
<summary>더 깊이: 대역 늘리기, nftables로 옮길 때, eBPF가 바꾸는 것, 참고한 공식 문서</summary>

**서비스 대역 늘리기**: v1.33부터 GA인 ServiceCIDR 객체(MultiCIDRServiceAllocator)로 클러스터를 다시 만들지 않고 서비스 대역을 추가할 수 있습니다. 파드 대역을 늘리는 방법은 CNI마다 다릅니다(Calico는 IP 풀을 추가). 처음부터 넉넉하게 잡는 편이 덜 수고롭습니다.

**iptables에서 nftables로**: 공식 문서는 몇 가지 동작 차이를 적어 둡니다. 가장 눈에 띄는 것은 NodePort입니다. iptables 모드는 노드의 모든 로컬 IP에서 NodePort를 받지만, nftables 모드는 기본으로 노드의 주 IP(`--nodeport-addresses primary`)에서만 받습니다. `127.0.0.1:30083`처럼 localhost로 NodePort를 부르던 스크립트가 있다면 옮기기 전에 고칩니다. 모드는 kube-proxy 설정의 `mode: nftables`로 바꾸고 kube-proxy를 재시작합니다.

**IPVS 일정**: IPVS 모드는 v1.35에서 deprecated 되었습니다. 공식 문서(virtual IPs 페이지)는 v1.40부터 기본으로 꺼지고 `KubeProxyIPVS` 기능 게이트로 다시 켤 수 있으며 v1.43에서 완전히 빠진다고 적고 있고, 2026년 11월의 SIG Network 블로그는 "v1.40에서 제거할 계획"이라고 적었습니다. 어느 쪽이든 지금 IPVS를 쓰면 nftables로 옮길 계획을 세울 때입니다.

**eBPF가 바꾸는 것**: Cilium이 kube-proxy를 대신하면 Service 처리가 소켓 단계로 올라가, 파드 안에서 `connect()`를 부르는 순간 목적지가 파드 IP로 정해집니다. 패킷마다 DNAT와 conntrack을 거치지 않으니 대규모에서 빠르고, Hubble로 "어느 파드가 어느 Service의 어느 파드와 통신했는지"를 볼 수 있습니다. 대신 iptables 기반 문제 해결 습관이 통하지 않아 CNI의 도구를 익혀야 합니다.

**파드 안 컨테이너끼리**: 같은 파드의 컨테이너는 네트워크 공간 하나를 나눠 쓰므로 `localhost:18083`으로 접근하고, 같은 포트를 두 컨테이너가 동시에 쓸 수 없습니다. [멀티 컨테이너 파드](../workloads/multi-container.md)의 사이드카가 앱에 `localhost`로 붙는 이유입니다.

**hostNetwork 파드**: `hostNetwork: true`인 파드는 노드의 네트워크를 그대로 써서 IP가 노드 IP입니다. CNI가 IP를 주지 않으므로 CNI 자신이나 kube-proxy처럼 노드 네트워크를 다루는 부품이 이렇게 뜹니다.

참고한 공식 문서 (2026년 12월 확인)

- 네트워크 모델: https://kubernetes.io/docs/concepts/services-networking/
- 클러스터 네트워킹(대역 셋): https://kubernetes.io/docs/concepts/cluster-administration/networking/
- 네트워크 플러그인(CNI): https://kubernetes.io/docs/concepts/extend-kubernetes/compute-storage-net/network-plugins/
- 네트워킹 애드온 목록: https://kubernetes.io/docs/concepts/cluster-administration/addons/
- 가상 IP와 kube-proxy 모드: https://kubernetes.io/docs/reference/networking/virtual-ips/
- NFTablesProxyMode, KubeProxyIPVS 기능 게이트: https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- IPVS 제거 일정 블로그: https://kubernetes.io/blog/2026/11/16/ipvs-removal/
- kube-controller-manager(`--node-cidr-mask-size` 기본 24): https://kubernetes.io/docs/reference/command-line-tools-reference/kube-controller-manager/
- kubeadm 설정(`serviceSubnet` 기본 10.96.0.0/12): https://kubernetes.io/docs/reference/config-api/kubeadm-config.v1beta4/
- DNS 서비스 설정(Corefile): https://kubernetes.io/docs/tasks/administer-cluster/dns-custom-nameservers/
- Service와 파드의 DNS(ndots, dnsConfig): https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
- DNS 디버깅: https://kubernetes.io/docs/tasks/administer-cluster/dns-debugging-resolution/
- Service IP 대역(ServiceCIDR): https://kubernetes.io/docs/concepts/services-networking/cluster-ip-allocation/
- CKA 커리큘럼: https://github.com/cncf/curriculum
- Flannel 백엔드와 정책: https://github.com/flannel-io/flannel/blob/master/Documentation/backends.md
- Cilium 라우팅과 kube-proxy 대체: https://docs.cilium.io/en/stable/network/concepts/routing/ , https://docs.cilium.io/en/stable/network/kubernetes/kubeproxy-free/
- Calico 개요: https://docs.tigera.io/calico/latest/about/

</details>
