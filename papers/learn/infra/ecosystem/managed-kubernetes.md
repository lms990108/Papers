---
title: 매니지드 쿠버네티스 (Managed Kubernetes)
sidebar_position: 14
sidebar_custom_props:
  short: 매니지드 쿠버네티스
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ManagedKubernetesResponsibility from '@site/src/components/viz/infra/eco/ManagedKubernetesResponsibility';
import ManagedKubernetesSupportWindow from '@site/src/components/viz/infra/eco/ManagedKubernetesSupportWindow';
import Term from '@site/src/components/Term';

<Term>매니지드 쿠버네티스</Term>는 클라우드 회사가 컨트롤 플레인(API 서버, etcd, 스케줄러, 컨트롤러 매니저)을 대신 운영해 주는 쿠버네티스 서비스입니다. AWS의 <Term>EKS</Term>, Google Cloud의 <Term>GKE</Term>, Azure의 <Term>AKS</Term>가 대표적입니다. 우리는 API 서버 주소와 kubeconfig를 받아 `kubectl apply`를 하고, 그 뒤에서 마스터 서버가 죽거나 etcd 디스크가 차는 일은 클라우드가 처리합니다. 예제 시스템의 `rag` namespace와 ingest-api, agent-api 매니페스트는 어느 클러스터에서나 같지만, 그 매니페스트가 올라갈 클러스터를 누가 어떻게 운영하느냐가 이 페이지의 주제입니다.

이런 상황에서 쓰입니다.

- **클러스터를 새로 고를 때**: 사내 서버에 kubeadm으로 세울지, 클라우드 서비스를 쓸지, 쓴다면 어느 클라우드의 어떤 모드를 쓸지 정합니다.
- **비용을 추정할 때**: 컨트롤 플레인 요금, 노드 요금, 버전을 오래 끌 때 붙는 추가 요금을 미리 계산합니다.
- **업그레이드 일정을 잡을 때**: 클라우드마다 버전 지원 기간이 달라서, 놓치면 추가 요금이 붙거나 강제로 올라갑니다.
- **클라우드 기능과 이어 붙일 때**: 파드가 객체 스토리지를 읽을 권한, 외부 로드밸런서, 디스크와 파일 공유는 클라우드마다 방식이 다릅니다.

## 배경

[kubeadm 설치와 업그레이드](../cluster/kubeadm.md)에서처럼 클러스터를 직접 세우면 모든 층이 내 일입니다. 예제 시스템을 사내 서버 세 대에 kubeadm으로 올렸다고 하면, 앱을 배포하는 일 외에 이런 일이 따라옵니다.

- **etcd 백업과 복구**: 클러스터의 모든 객체가 etcd에 있습니다. 매일 snapshot을 뜨고, 복구 절차가 실제로 되는지 가끔 연습합니다. → [etcd 백업과 복구](../cluster/etcd-backup.md)
- **컨트롤 플레인 이중화**: API 서버가 한 대뿐이면 그 서버가 재부팅되는 동안 kubectl도, 컨트롤러도 멈춥니다. 컨트롤 플레인 노드를 3대로 늘리고 앞에 로드밸런서를 둡니다.
- **인증서 갱신**: kubeadm이 만든 인증서는 기본 1년짜리라 업그레이드를 1년 넘게 미루면 갱신해야 합니다.
- **버전 업그레이드**: 쿠버네티스는 약 4개월마다 마이너 버전을 내고, 업스트림은 마이너 버전 하나를 1년 남짓 패치합니다. 1년에 두세 번은 컨트롤 플레인과 노드를 한 버전씩 올립니다.
- **노드 운영**: OS 보안 패치, containerd와 kubelet 업그레이드, CNI 플러그인과 CoreDNS 버전 맞추기, 디스크가 찬 노드 정리까지 모두 직접 합니다.

데이터 연동이 본업인 팀에게는 이 목록이 꽤 무겁습니다. 매니지드 쿠버네티스는 위쪽 항목들을 클라우드로 넘깁니다. 다만 어디까지 넘어가는지는 서비스와 모드에 따라 다릅니다.

<ManagedKubernetesResponsibility />

그림에서 가운데 칸이 EKS·GKE·AKS의 기본 모드입니다. etcd와 API 서버 가용성은 클라우드가 맡지만 노드는 내 계정의 가상 머신이라 크기·개수·업그레이드 시점을 내가 정합니다. 오른쪽 칸은 노드까지 클라우드에 맡기는 모드로, <Term>EKS Auto Mode</Term>, <Term>GKE Autopilot</Term>, <Term>AKS Automatic</Term>이 여기에 해당합니다. 어느 쪽이든 맨 아래 줄의 앱, 권한(RBAC), 네트워크 정책, 비밀값은 내 책임입니다.

## 세 클라우드 한눈에

2026년 12월 기준 각 클라우드의 공식 가격 페이지와 문서를 정리한 표입니다. 요금은 미국 달러 정가이고 지역에 따라 다를 수 있습니다.

| 항목 | EKS (AWS) | GKE (Google Cloud) | AKS (Azure) |
| --- | --- | --- | --- |
| 컨트롤 플레인 요금 | 클러스터당 시간당 \$0.10 | 클러스터당 시간당 \$0.10 | Free 티어 \$0, Standard 티어 시간당 \$0.10 |
| 무료 혜택 | 없음 | 결제 계정당 월 \$74.40 크레딧(zonal 또는 Autopilot 클러스터 1개 몫) | Free 티어(SLA 없음, 10노드 이하 권장) |
| 노드까지 맡기는 모드 | EKS Auto Mode(인스턴스마다 관리 요금 추가) | GKE Autopilot(파드 requests 기준 과금) | AKS Automatic |
| 버전 지원 | 표준 14개월 + 확장 12개월 | 표준 약 14개월, Extended 채널이면 총 24개월 | 12개월 + LTS 12개월(Premium 티어) |
| 오래 머물 때 요금 | 확장 기간 시간당 \$0.60 | 확장 기간 시간당 \$0.60 | Premium 티어 시간당 \$0.60 |
| 기본 파드 네트워크 | Amazon VPC CNI(파드가 VPC IP를 받음) | VPC-native, Dataplane V2(Autopilot 기본) | Azure CNI Overlay 권장, kubenet은 2028년 3월 은퇴 |
| 파드에 클라우드 권한 주기 | EKS Pod Identity, IRSA | Workload Identity Federation for GKE | Microsoft Entra Workload ID |
| 기본 StorageClass | Auto Mode는 직접 만들어야 함 | `standard-rwo` | `default`(= `managed-csi`, Standard SSD) |

표의 항목을 하나씩 풀어 봅니다.

### 컨트롤 플레인 요금 계산하기

컨트롤 플레인 요금은 클러스터가 떠 있는 시간에 붙습니다. 한 달을 730시간(1년 8,760시간 ÷ 12)으로 잡고 계산합니다.

```text
EKS 클러스터 1개, 표준 지원     $0.10 × 730 = $73/월
EKS 클러스터 1개, 확장 지원     $0.60 × 730 = $438/월
dev·stg·prod 3개, 표준 지원    $73 × 3 = $219/월
```

예제 시스템을 dev, stg, prod 세 클러스터로 운영하면 컨트롤 플레인만 월 \$219입니다. 그중 prod가 버전 업그레이드를 미뤄 확장 지원에 들어가면 그 클러스터 몫이 \$73에서 \$438로 6배가 됩니다.

GKE는 결제 계정마다 월 \$74.40 크레딧이 있어서 zonal 클러스터나 Autopilot 클러스터 하나의 관리 요금(\$73)이 사라집니다. 다만 이 크레딧은 zonal과 Autopilot 클러스터에만 쓰이고, 컨트롤 플레인을 여러 영역에 두는 regional Standard 클러스터에는 쓰이지 않습니다. AKS는 Free 티어로 두면 컨트롤 플레인 요금이 없지만 금전 보상이 있는 가용성 SLA도 없어서 운영 클러스터는 보통 Standard 티어로 둡니다.

컨트롤 플레인 요금보다 큰 것은 노드입니다. AWS 가격 페이지의 예인 c6a.2xlarge(8 vCPU)는 시간당 \$0.306입니다. 이 노드 3대를 한 달 돌리면 이렇습니다.

```text
노드 3대        $0.306 × 3 × 730 = $670.14/월
컨트롤 플레인    $0.10 × 730       = $73/월
Auto Mode로 바꾸면 인스턴스 관리 요금 $0.03672 × 3 × 730 = $80.42/월 추가
```

노드 비용이 컨트롤 플레인의 9배쯤 됩니다. 그래서 매니지드냐 아니냐보다 노드를 얼마나 알뜰하게 쓰느냐가 청구서를 더 크게 움직입니다. 노드를 줄이고 늘리는 도구는 [KEDA와 Karpenter](./keda-karpenter.md)에서 다룹니다.

### 버전과 지원 기간

매니지드라고 버전을 영원히 그대로 둘 수는 없습니다. 각 클라우드는 업스트림보다 조금 길게 지원하지만 결국 끝이 있고, 끝나면 강제로 올립니다.

<ManagedKubernetesSupportWindow />

그림의 막대를 클라우드별로 보면 이렇습니다.

- **EKS**: 버전이 EKS에 나온 날부터 14개월이 표준 지원입니다. 그 뒤 12개월은 확장 지원으로 자동으로 넘어가며(업그레이드 정책 기본값 `EXTENDED`) 요금이 \$0.60이 됩니다. 26개월이 지나면 컨트롤 플레인이 자동으로 올라가는데, 관리형 노드 그룹과 애드온은 따라 올라가지 않으므로 직접 올려야 합니다.
- **GKE**: 표준 지원은 적어도 14개월이고, Extended 릴리스 채널에 등록한 클러스터만 총 24개월까지 머물 수 있습니다. 그리고 GKE는 지원 기간 안에서도 기본으로 컨트롤 플레인을 자동 업그레이드합니다. 유지 보수 제외 기간으로 늦출 수는 있지만 적어도 90일에 한 번은 올립니다.
- **AKS**: 각 마이너 버전은 GA부터 12개월 지원됩니다. LTS를 켜면 12개월이 더 붙는데, 클러스터를 Premium 티어로 바꿔야 하고 자동으로 등록되지 않습니다. 지원이 끝난 뒤 60일 유예가 지나면 플랫폼이 직접 올리는데, 2027년 6월부터 시행되는 이 업그레이드는 유지 보수 창을 따르지 않고 노드 비우기를 막는 PodDisruptionBudget도 무시할 수 있다고 문서에 적혀 있습니다.

작은 예로 따라가 봅시다. 오늘(2026년 12월 16일) 예제 시스템의 EKS 클러스터가 1.34라고 합시다. EKS 1.34의 표준 지원은 2026년 12월 2일에 끝났으니 이미 확장 지원 요금을 내고 있습니다. 1.35로 올리면 표준 지원이 2027년 3월 27일까지라 석 달 뒤 같은 고민을 다시 합니다. 1.36으로 올리면 2027년 8월 2일까지 버팁니다. EKS는 제자리 업그레이드를 한 번에 마이너 버전 하나씩만 하므로 1.34 → 1.35 → 1.36 두 번을 해야 하고, 버전마다 제거된 API를 쓰는 매니페스트가 없는지 확인합니다.

업그레이드 때 노드 버전은 컨트롤 플레인보다 최대 세 마이너 버전까지 뒤처져도 동작합니다(쿠버네티스 버전 차이 정책). 그래서 보통 컨트롤 플레인을 먼저 올리고 노드를 나중에 바꿉니다. 노드를 비울 때 서비스가 끊기지 않게 하는 PodDisruptionBudget은 [KEDA와 Karpenter](./keda-karpenter.md#줄일-때-서비스-지키기-poddisruptionbudget)에서 다룹니다.

### 노드를 관리하는 방식

세 클라우드 모두 두 갈래를 둡니다.

**노드를 내가 고르는 모드**는 EKS 관리형 노드 그룹, GKE Standard, AKS 노드 풀입니다. 인스턴스 종류와 대수를 정하고, 필요하면 Cluster Autoscaler를 켭니다. 노드에 SSH로 들어가 디스크를 보거나, 커널 설정이 필요한 보안 에이전트를 DaemonSet으로 깔 수 있습니다. 대신 노드 OS 패치와 버전 업그레이드 시점은 내가 챙깁니다.

**노드까지 맡기는 모드**는 이렇게 다릅니다.

- **EKS Auto Mode**: Karpenter를 바탕으로 파드에 맞춰 EC2 인스턴스를 고르고, 파드 네트워킹, 로드밸런서 연동, EBS 블록 스토리지, Pod Identity 에이전트까지 기본 구성 요소로 넣어 줍니다. 노드는 최대 21일마다 새것으로 바뀌고 SSH·SSM 접속이 막혀 있습니다. EC2 요금에 인스턴스별 관리 요금이 더 붙습니다.
- **GKE Autopilot**: Google이 노드를 만들고 관리하며, 일반 워크로드는 노드가 아니라 실행 중인 파드의 CPU·메모리·임시 저장소 requests만큼 초 단위로 냅니다. requests가 최소값이나 CPU·메모리 비율에 맞지 않으면 Autopilot이 올려 버리므로 requests를 정확히 적어야 합니다. 특정 하드웨어(GPU 등)를 고르는 워크로드는 노드 기준으로 과금됩니다. Google은 Autopilot을 GKE의 권장 방식으로 소개합니다.
- **AKS Automatic**: Karpenter 기반 노드 자동 프로비저닝, Workload ID, Standard 티어 SLA가 미리 켜진 구성입니다. 파드가 준비되는 시간까지 SLA로 약속합니다.

이 모드들은 운영 부담을 크게 덜어 주지만 노드에 손대야 하는 워크로드와는 잘 맞지 않습니다. 특수한 커널 모듈이나 노드 파일 시스템을 직접 만지는 에이전트가 필요하다면 먼저 그 모드에서 허용되는지 확인합니다.

### 네트워킹: CNI

파드 IP를 어디서 받느냐가 클라우드마다 다릅니다. 이 차이 때문에 IP 주소 계획에서 실제로 문제가 생깁니다. CNI(Container Network Interface, 파드에 IP를 주고 파드끼리 통신하게 하는 플러그인)의 일반 원리는 [클러스터 네트워킹](../cluster/cluster-networking.md)에서 다룹니다.

- **EKS의 Amazon VPC CNI**: 파드가 VPC 서브넷의 실제 IP를 받습니다. 사내망이나 다른 AWS 서비스에서 파드 IP로 바로 접근할 수 있는 장점이 있지만 파드 수만큼 서브넷 IP를 씁니다. /24 서브넷(쓸 수 있는 IP 약 250개)에 노드 10대가 파드 30개씩 띄우면 IP가 바닥나 파드가 `ContainerCreating`에 머뭅니다. 서브넷을 넉넉히 잡거나 보조 CIDR을 붙입니다.
- **GKE**: VPC-native 클러스터가 기본이라 파드도 VPC의 보조 IP 범위에서 주소를 받습니다. Dataplane V2(eBPF 기반, Cilium으로 구현)가 NetworkPolicy를 처리하며 Autopilot에서는 기본으로 켜져 있습니다.
- **AKS**: Azure CNI Overlay를 대부분의 경우에 권장합니다. 파드가 VNet과 분리된 사설 대역에서 IP를 받아 VNet 주소를 아낍니다. 대신 VNet 밖에서 파드 IP로 직접 들어올 수는 없습니다. 예전 방식인 kubenet은 2028년 3월 31일에 은퇴합니다.

### 파드에 클라우드 권한 주기

agent-api가 객체 스토리지에서 첨부 파일을 읽어야 한다고 합시다. 액세스 키를 Secret에 넣어 환경 변수로 주면 동작은 하지만, 키가 새면 누구든 그 권한을 쓰고 키를 바꾸는 일도 사람이 챙겨야 합니다. 세 클라우드 모두 쿠버네티스 ServiceAccount와 클라우드 IAM의 역할을 잇는 방식이 있습니다. 파드는 ServiceAccount 토큰으로 클라우드에서 수명이 짧은 자격 증명을 받아 오므로 저장된 키가 없습니다.

공통으로 쓰는 쿠버네티스 쪽 설정은 ServiceAccount 하나와 Deployment의 `serviceAccountName` 한 줄입니다.

```yaml
apiVersion: v1
kind: ServiceAccount
metadata: {name: agent-api, namespace: rag}
---
# agent-api Deployment의 파드 template 안
    spec:
      serviceAccountName: agent-api
```

클라우드 쪽에서 이 ServiceAccount를 IAM 역할에 묶는 방법이 다릅니다.

**EKS Pod Identity**: 노드마다 Pod Identity Agent(Auto Mode에는 내장)를 두고, EKS API로 "이 namespace의 이 ServiceAccount는 이 IAM 역할"이라는 연결을 만듭니다. 역할의 신뢰 정책에는 `pods.eks.amazonaws.com` 하나만 넣으면 되어 클러스터가 늘어도 역할을 고치지 않습니다.

```bash
aws eks create-pod-identity-association --cluster-name rag-prod \
  --namespace rag --service-account agent-api \
  --role-arn arn:aws:iam::111122223333:role/agent-api-read-attachments
```

예전 방식인 IRSA(IAM Roles for Service Accounts)는 클러스터의 OIDC 공급자를 IAM에 등록하고 ServiceAccount에 `eks.amazonaws.com/role-arn` annotation을 다는 방식입니다. 여전히 쓸 수 있지만 Pod Identity가 클러스터마다 OIDC 공급자를 등록할 필요가 없어 더 간단하다고 AWS 문서가 설명합니다. Fargate 파드는 Pod Identity를 지원하지 않습니다.

**GKE Workload Identity Federation**: Autopilot에서는 늘 켜져 있고 Standard에서는 켜 줘야 합니다. ServiceAccount를 principal 식별자로 바로 IAM에 넣습니다.

```bash
gcloud storage buckets add-iam-policy-binding gs://rag-attachments \
  --role=roles/storage.objectViewer \
  --member=principal://iam.googleapis.com/projects/123456789/locations/global/workloadIdentityPools/my-project.svc.id.goog/subject/ns/rag/sa/agent-api
```

**AKS Microsoft Entra Workload ID**: 클러스터의 OIDC issuer와 Workload ID를 켜고(AKS Automatic은 기본), 관리 ID에 "이 issuer의 `system:serviceaccount:rag:agent-api`를 믿는다"는 federated credential을 만듭니다. 쿠버네티스 쪽에는 ServiceAccount annotation과 파드 label이 하나씩 더 필요합니다.

```yaml
metadata:
  annotations: {azure.workload.identity/client-id: "<관리 ID의 client ID>"}   # ServiceAccount에
---
  template:
    metadata:
      labels: {app: agent-api, azure.workload.identity/use: "true"}       # 파드 template에
```

파드 label을 빠뜨리면 웹훅이 토큰을 주입하지 않아 앱이 인증에 실패합니다. AKS 쪽에서 가장 흔한 실수입니다. 클러스터 안의 권한(RBAC)과 이 클라우드 권한은 서로 별개라는 점도 기억해 둡니다. RBAC는 [인증과 RBAC](../cluster/rbac.md), 비밀값을 클라우드 금고에서 가져오는 방법은 [비밀값 관리](./secrets-management.md)에서 다룹니다.

### 로드밸런서와 기본 StorageClass

`type: LoadBalancer` Service를 만들면 세 클라우드 모두 클라우드 로드밸런서를 만들어 붙입니다. EKS는 AWS Load Balancer Controller(Auto Mode에는 내장)가 NLB와 ALB를, GKE는 Google Cloud 부하 분산기를, AKS는 Azure Standard Load Balancer를 씁니다. 세부 동작은 annotation으로 바꾸는데 annotation 이름이 클라우드마다 달라서 매니페스트를 다른 클라우드로 옮길 때 가장 많이 고치는 부분입니다. HTTP 라우팅은 [Ingress와 Gateway API](../cluster/ingress-gateway.md)를 봅니다.

StorageClass 쪽에는 예제 시스템이 바로 걸리는 함정이 있습니다. 세 클라우드의 기본 StorageClass는 모두 블록 디스크라 ReadWriteOnce만 됩니다. 그런데 `dump-storage`는 ingest-api와 agent-api가 다른 노드에서 함께 쓰는 ReadWriteMany 볼륨입니다. `storageClassName`을 비워 두면 기본 클래스로 가서 PVC가 만들어지지 않거나 한 노드에서만 붙습니다. 파일 공유 스토리지를 쓰는 클래스를 골라 적어야 합니다.

| 클라우드 | 기본(ReadWriteOnce) | ReadWriteMany용 |
| --- | --- | --- |
| EKS | Auto Mode는 직접 만들어야 함(`ebs.csi.eks.amazonaws.com`, gp3) | Amazon EFS CSI 드라이버로 만든 클래스 |
| GKE | `standard-rwo` | Filestore CSI 드라이버 클래스 |
| AKS | `default`(= `managed-csi`) | `azurefile-csi` |

EKS Auto Mode는 StorageClass를 만들어 주지 않으므로 클러스터를 만든 직후 하나를 만들고 기본으로 지정해 둡니다.

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: auto-ebs-sc
  annotations: {storageclass.kubernetes.io/is-default-class: "true"}
provisioner: ebs.csi.eks.amazonaws.com
volumeBindingMode: WaitForFirstConsumer
parameters: {type: gp3, encrypted: "true"}
```

접근 방식과 StorageClass의 일반 원리는 [볼륨과 PVC](../kubernetes/volume-pvc.md)와 [스토리지 심화](../cluster/storage-deep.md)에 있습니다.

## 온프레미스라면

망 분리나 데이터 반출 규정 때문에 클라우드를 쓸 수 없는 곳도 많습니다. kubeadm으로 직접 세울 수도 있지만 운영 부담을 덜어 주는 배포판이 있습니다.

- **RKE2와 Rancher**: SUSE가 만드는 배포판 RKE2는 보안 기준을 맞춘 설정으로 설치되고, Rancher는 여러 클러스터를 한 화면에서 만들고 업그레이드하는 관리 도구입니다. 사내 서버 여러 곳에 클러스터를 둘 때 많이 씁니다.
- **OpenShift**: Red Hat의 상용 배포판으로 이미지 레지스트리, 빌드, 라우터, 모니터링, 보안 정책을 한 묶음으로 넣고 구독으로 기술 지원을 받습니다. 기본 보안 설정이 엄격해 root로 도는 이미지가 그대로 뜨지 않는 경우가 많습니다.
- **k3s**: 바이너리 하나로 도는 가벼운 배포판입니다. 메모리가 작은 장비, 엣지, 개발용 단일 노드에 맞습니다.

어느 것을 쓰든 etcd 백업, 업그레이드 일정, 노드 패치는 사내 팀의 일로 남습니다. 도구가 그 일을 쉽게 해 줄 뿐 대신 해 주지는 않습니다.

## 고르는 기준

질문 순서대로 따라가면 대부분 결정됩니다.

1. **이미 쓰는 클라우드가 있는가.** 데이터, IAM, 네트워크(VPN, 전용선)가 이미 한 클라우드에 있으면 그 클라우드의 서비스가 거의 항상 이깁니다. 클러스터만 다른 클라우드에 두면 권한 연동과 데이터 전송 비용이 계속 따라옵니다.
2. **클라우드를 쓸 수 없는가.** 그렇다면 온프레미스 배포판에서 고릅니다.
3. **노드에 손댈 일이 있는가.** GPU 드라이버, 특수 보안 에이전트, 커널 설정이 필요하면 노드를 내가 고르는 모드로 갑니다. 없다면 Auto Mode, Autopilot, Automatic이 운영 부담을 많이 덜어 줍니다.
4. **업그레이드를 1년에 두세 번 할 수 있는가.** 어렵다면 확장 지원 비용(시간당 \$0.60, 월 \$438)을 예산에 넣거나, GKE처럼 자동 업그레이드를 기본으로 두는 쪽에 맞춰 매니페스트를 늘 최신 API로 유지합니다.
5. **비용 구조가 맞는가.** 파드 requests 합이 노드 용량보다 훨씬 작은 클러스터는 Autopilot처럼 파드 단위로 내는 편이 싸고, 노드를 꽉 채워 쓰는 클러스터는 노드 단위가 쌉니다.

예제 시스템이라면 이렇게 판단할 수 있습니다. 외부 시스템과 데이터가 이미 한 클라우드에 있으니 그 클라우드의 서비스를 씁니다. ingest-api와 agent-api는 노드에 손댈 일이 없어 노드까지 맡기는 모드로 시작합니다. 다만 `dump-storage`에 ReadWriteMany 파일 스토리지가 필요하고 클라우드마다 클래스가 다르니 그것부터 확인합니다. 망 분리 환경의 고객사에 같은 시스템을 납품한다면 RKE2 같은 온프레미스 배포판을 따로 준비합니다.

## 시험에서는

매니지드 쿠버네티스는 CKA·CKAD 범위가 아닙니다. 2026년 12월 기준 CNCF 커리큘럼(쿠버네티스 v1.37)의 CKA는 kubeadm으로 만든 클러스터를 다루고, "Create and manage Kubernetes clusters using kubeadm", "Manage the lifecycle of Kubernetes clusters" 항목이 직접 설치와 업그레이드를 묻습니다. [kubeadm 설치와 업그레이드](../cluster/kubeadm.md)와 [CKA·CKAD 범위 지도](../certification/cka-ckad.md)를 봅니다.

이 페이지에서 시험에 그대로 가져갈 지식은 버전 규칙입니다.

```bash
kubectl version                     # Client Version과 Server Version
kubectl get nodes                   # VERSION 열이 각 노드의 kubelet 버전
kubeadm upgrade plan                # 올릴 수 있는 다음 버전 확인
```

- 컨트롤 플레인은 마이너 버전을 하나씩만 올립니다. 1.35에서 1.37로 가려면 1.36을 거칩니다.
- kubelet은 API 서버보다 새로우면 안 되고, 최대 세 마이너 버전까지 낮을 수 있습니다. 그래서 컨트롤 플레인을 먼저, 노드를 나중에 올립니다.
- kubectl은 API 서버와 위아래 한 마이너 버전 안이면 됩니다.

## 정리

1. 매니지드 쿠버네티스는 컨트롤 플레인 운영을 클라우드에 넘김
   - etcd 백업, API 서버 가용성은 클라우드. 앱·RBAC·정책은 어느 쪽이든 내 일
   - 노드까지 맡기는 모드(EKS Auto Mode, GKE Autopilot, AKS Automatic)는 노드 패치·크기·애드온까지 넘김
2. 요금은 시간당 요금 × 730시간으로 계산
   - 컨트롤 플레인 \$0.10/시간 = 월 \$73, 확장 지원이나 AKS Premium은 \$0.60/시간 = 월 \$438
   - GKE는 zonal·Autopilot 클러스터 1개 몫 크레딧, AKS Free 티어는 요금도 SLA도 없음
   - 노드 비용이 보통 훨씬 큼
3. 버전 지원은 EKS 14+12개월, GKE 약 14개월(Extended 채널이면 24개월), AKS 12+12개월(LTS)
   - 끝나면 세 곳 모두 강제 업그레이드. 1년에 두세 번 올릴 계획을 세움
4. CNI는 IP 계획에 영향. EKS VPC CNI는 파드마다 서브넷 IP를 씀
5. 파드의 클라우드 권한은 키 대신 ServiceAccount 연동(EKS Pod Identity, GKE Workload Identity Federation, AKS Workload ID)
6. 기본 StorageClass는 모두 ReadWriteOnce. 공유 볼륨은 파일 스토리지 클래스를 지정
7. 온프레미스는 RKE2·Rancher, OpenShift, k3s. 고를 때는 이미 쓰는 클라우드가 가장 큰 기준

## 퀴즈

<Quiz items={[
  {ask: 'EKS 클러스터 두 개를 한 달(730시간) 운영합니다. 하나는 표준 지원 버전, 하나는 확장 지원 버전입니다. 컨트롤 플레인 요금의 합은?', opts: ['$146', '$511', '$876'], ans: 1, why: '표준 지원은 $0.10 × 730 = $73, 확장 지원은 $0.60 × 730 = $438입니다. 합하면 $511입니다. 확장 지원 클러스터 하나가 표준 클러스터 여섯 개 값입니다.'},
  {ask: 'GKE 결제 계정 하나에 zonal Standard 클러스터 1개와 regional Standard 클러스터 1개를 한 달 운영합니다. 무료 크레딧을 반영한 클러스터 관리 요금은?', opts: ['$0', '$71.60', '$73'], ans: 2, why: '두 클러스터의 관리 요금은 각 $73입니다. 월 $74.40 크레딧은 zonal과 Autopilot 클러스터에만 쓰이므로 zonal 클러스터의 $73만 지웁니다. 남은 크레딧은 regional 클러스터에 쓰이지 않고 이월되지도 않아 $73을 냅니다.'},
  {ask: 'AKS에서 ingest-api와 agent-api가 함께 쓰는 dump-storage PVC를 accessModes: ReadWriteMany로, storageClassName은 비워서 만들었습니다. 어떻게 됩니까?', opts: ['기본 클래스가 Azure Files라 바로 공유 볼륨이 생긴다', '기본 클래스 default(= managed-csi)는 Azure Disk라 ReadWriteMany를 줄 수 없어 PVC가 만들어지지 않는다', 'AKS가 접근 방식을 보고 알맞은 클래스를 자동으로 고른다'], ans: 1, why: 'storageClassName을 비우면 기본 클래스로 갑니다. AKS의 기본은 Azure Disk를 쓰는 managed-csi라 한 노드에만 붙는 ReadWriteOnce입니다. 여러 노드에서 함께 쓰려면 storageClassName: azurefile-csi처럼 파일 공유 클래스를 적어야 합니다.'},
]} />

## 영상으로 보기

- [[따배EKS] 01. EKS 소개 / 30분 만에 알게 되는 EKS에 대한 모든 것](https://www.youtube.com/watch?v=r44-FRjgf9M): TTABAE-LEARN, 약 26분

<details>
<summary>더 깊이: EKS의 컨트롤 플레인 등급, Autopilot의 과금 세부, AKS의 플랫폼 업그레이드, 참고한 공식 문서</summary>

**EKS Provisioned Control Plane**: 기본 컨트롤 플레인은 부하에 따라 AWS가 알아서 키웁니다. API 요청이 매우 많은 대형 클러스터를 위해 컨트롤 플레인 용량을 미리 정해 두는 등급(XL, 2XL, 4XL, 8XL)이 있고, 2026년 12월 기준 XL이 기본 요금에 더해 시간당 \$1.65입니다. 예제 규모의 클러스터에는 필요 없습니다.

**EKS 버전 되돌리기**: 제자리 업그레이드한 클러스터는 완료 후 7일 안에 직전 마이너 버전으로 되돌릴 수 있습니다. 확장 지원 버전으로 되돌리려면 업그레이드 정책이 `EXTENDED`여야 하고, 확장 지원이 끝나 자동으로 올라간 클러스터는 되돌릴 수 없습니다.

**GKE Autopilot의 과금 세부**: 실행 중인 파드의 requests에 초 단위로 매기고 최소 시간이 없습니다. 스케줄된 뒤 CrashLoopBackOff로 재시작을 반복하는 파드도 과금됩니다. 수정하지 않은 시스템 DaemonSet, OS 오버헤드, 할당되지 않은 공간, 스케줄되지 못한 파드에는 매기지 않습니다. 가속기나 특정 머신 계열을 고르는 워크로드는 Compute Engine 요금에 Autopilot 관리 프리미엄을 더하는 노드 기준 과금입니다.

**AKS의 티어와 SLA**: Standard와 Premium 티어는 API 서버 가용성을 가용 영역을 쓰면 99.95%, 아니면 99.9%로 약속합니다. Premium 티어는 LTS 지원 계획(`--k8s-support-plan AKSLongTermSupport`)과 함께 켜고 끕니다. AKS Automatic은 Standard 티어로 만들어지며, 가격 API에는 컨트롤 플레인(Automatic Hosted Control Plane) 시간당 \$0.16과 vCPU 시간당 관리 요금 항목이 따로 있습니다(Korea Central 소매가 기준).

**AKS 플랫폼 업그레이드**: 지원이 끝난 버전(N-3)은 기능 문제는 지원하지 않고 플랫폼 문제만 돕는 "플랫폼 지원" 상태가 되고 새 클러스터를 만들 수 없습니다. 60일 유예가 끝나면 AKS가 한 마이너 버전씩 올리며, 이 작업은 유지 보수 창과 제거된 API 검사를 건너뛰고 노드 비우기를 막는 PDB를 무시할 수 있습니다.

**업스트림 지원과 클라우드 지원의 차이**: 쿠버네티스 프로젝트는 마이너 버전마다 약 1년 동안 패치를 냅니다. 클라우드의 확장 지원은 그 뒤에도 클라우드가 보안 패치를 직접 백포트해 주는 기간이라 비용이 붙습니다.

**IRSA와 Pod Identity의 신뢰 정책 차이**: IRSA는 역할의 신뢰 정책에 클러스터마다 다른 OIDC 공급자 주소를 넣어야 해서, 같은 앱을 클러스터 세 곳에 두면 신뢰 정책에 세 줄이 들어갑니다. Pod Identity는 `pods.eks.amazonaws.com` 서비스 주체 하나로 끝나고, 연결(association)은 클러스터별로 EKS API에서 만듭니다.

참고한 공식 문서 (2026년 12월 확인)

- EKS 가격(컨트롤 플레인, 확장 지원, Auto Mode, Provisioned Control Plane): https://aws.amazon.com/eks/pricing/
- EKS 버전 수명 주기(14+12개월, 자동 업그레이드, 버전별 날짜): https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html
- EKS 표준 지원 버전 릴리스 노트: https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions-standard.html
- EKS Auto Mode: https://docs.aws.amazon.com/eks/latest/userguide/automode.html
- EKS Auto Mode StorageClass: https://docs.aws.amazon.com/eks/latest/userguide/create-storage-class.html
- EKS Pod Identity: https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html
- GKE 가격(관리 요금, 무료 크레딧, 확장 지원, Autopilot 과금): https://cloud.google.com/kubernetes-engine/pricing
- GKE 버전 관리와 지원: https://docs.cloud.google.com/kubernetes-engine/versioning
- GKE Autopilot 개요: https://docs.cloud.google.com/kubernetes-engine/docs/concepts/autopilot-overview
- GKE Workload Identity Federation: https://docs.cloud.google.com/kubernetes-engine/docs/how-to/workload-identity
- GKE 영구 볼륨(기본 클래스 standard-rwo): https://docs.cloud.google.com/kubernetes-engine/docs/concepts/persistent-volumes
- AKS 가격 티어: https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers
- AKS 가격(소매가 API, Korea Central): https://prices.azure.com/api/retail/prices
- AKS 지원 버전과 플랫폼 업그레이드: https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions
- AKS CNI 개요(Overlay 권장, kubenet 은퇴): https://learn.microsoft.com/en-us/azure/aks/concepts-network-cni-overview
- AKS Workload ID: https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview
- AKS 스토리지(기본 클래스): https://learn.microsoft.com/en-us/azure/aks/concepts-storage
- 쿠버네티스 버전 차이 정책: https://kubernetes.io/releases/version-skew-policy/
- CNCF CKA·CKAD 커리큘럼(v1.37): https://github.com/cncf/curriculum

</details>
