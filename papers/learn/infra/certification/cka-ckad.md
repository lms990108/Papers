---
title: CKA·CKAD 범위 지도 (CKA, CKAD)
sidebar_position: 1
sidebar_custom_props:
  short: CKA·CKAD
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import CertCkaCkadDomains from '@site/src/components/viz/infra/cert/CertCkaCkadDomains';
import Term from '@site/src/components/Term';

<Term>CKA</Term>(Certified Kubernetes Administrator)와 <Term>CKAD</Term>(Certified Kubernetes Application Developer)는 CNCF와 Linux Foundation이 운영하는 쿠버네티스 자격증입니다. 둘 다 객관식이 아니라 실제 클러스터에서 명령을 쳐서 문제를 푸는 시험입니다. 이 페이지는 두 시험이 무엇을 묻는지, 시험 범위가 이 사이트의 어느 페이지에 해당하는지, 어떤 순서로 준비하면 되는지를 한 장에 모았습니다. 시험 정보는 2026년 12월에 공식 커리큘럼과 Linux Foundation 안내 페이지에서 확인했고 시험 환경은 쿠버네티스 1.37입니다.

이 사이트의 다른 쿠버네티스 페이지는 namespace `rag`에 `ingest-api`(포트 18083)와 `agent-api`(포트 18081)를 올리는 예제를 따라갑니다. 시험 문제도 결국 그런 매니페스트를 빠르게 만들고 고치는 일이라, 예제를 손으로 다시 만들어 보는 것이 그대로 시험 준비가 됩니다. 이런 상황에서 쓰입니다.

- **어느 시험을 볼지 고를 때**: 앱을 배포하는 쪽인지, 클러스터를 운영하는 쪽인지에 따라 고릅니다.
- **공부 범위를 잡을 때**: 도메인별 비중을 보고 시간을 나눕니다.
- **이 사이트로 공부할 때**: 도메인마다 읽을 페이지를 표에서 찾습니다.

## 배경

AX 에이전트를 만드는 백엔드 개발자도 결국 쿠버네티스에 서비스를 올리게 됩니다. `kubectl apply`까지는 해 봤어도, 파드가 안 뜰 때 어디를 봐야 하는지, 노드가 죽으면 무슨 일이 생기는지는 따로 공부하지 않으면 잘 모릅니다. CKA와 CKAD는 이 빈칸을 범위가 정해진 과제로 바꿔 주고 실습형이라 붙고 나면 실제로 손이 빨라집니다.

<CertCkaCkadDomains />

두 시험 모두 2시간 동안 15~20개의 과제를 터미널에서 풉니다. 문제당 평균 6~8분입니다. 개념을 아는 것만으로는 부족하고 YAML을 처음부터 손으로 쓰거나 문서를 오래 뒤지면 시간이 모자랍니다. 그림처럼 두 시험은 Deployment, Service, ConfigMap, NetworkPolicy 같은 주제를 함께 다루지만 무게중심이 다릅니다. CKA는 Troubleshooting(30%)과 클러스터 설치·구성(25%)이 절반을 넘고 CKAD는 앱의 설정·보안(25%)과 빌드·배포(각 20%)가 중심입니다.

## 두 시험의 대상과 차이

| | CKA | CKAD |
| --- | --- | --- |
| 대상 | 클러스터를 설치하고 운영하는 관리자 | 클러스터 위에 앱을 만들어 올리는 개발자 |
| 관점 | 클러스터가 건강한가, 고장 나면 어디인가 | 내 앱이 잘 뜨고 설정·노출·관찰되는가 |
| CKA에만 있는 주제 | kubeadm 설치와 업그레이드, etcd, 노드와 컨트롤 플레인 장애, StorageClass, Gateway API, CoreDNS, CNI·CSI·CRI | |
| CKAD에만 있는 주제 | | 이미지 빌드, 블루/그린·카나리 배포, probe, API deprecation 대응, ServiceAccount, SecurityContext와 capabilities, ResourceQuota |
| 함께 나오는 주제 | Deployment와 롤링 업데이트, ConfigMap·Secret, Service, Ingress, NetworkPolicy, Helm·Kustomize, CRD, requests·limits, 로그 | 같음 |

AX 개발자라면 CKAD가 하는 일과 더 가깝습니다. 다만 사내에 운영 전담이 없어 클러스터까지 직접 만지는 팀이라면 CKA가 더 쓸모 있습니다. 두 시험이 겹치는 주제가 많으니 하나를 붙고 나서 다른 하나를 2~3주 더 준비해 보는 사람도 많습니다. 보통 CKA를 먼저 하면 CKAD에서 추가로 볼 것은 probe, 배포 전략, 보안 설정 정도로 줄어듭니다.

## 시험 형식

Linux Foundation 안내 페이지와 시험 FAQ로 확인한 내용입니다(2026년 12월 기준). 응시료나 정책은 자주 바뀌니 접수 전에 공식 페이지를 다시 봅니다.

| 항목 | CKA | CKAD |
| --- | --- | --- |
| 형식 | 온라인 감독, 실습형(performance-based) | 같음 |
| 시간 | 2시간 | 2시간 |
| 과제 수 | 15~20개 | 15~20개 |
| 합격선 | 66% | 66% |
| 쿠버네티스 버전 | 1.37 | 1.37 |
| 재응시 | 1회 포함 | 1회 포함 |
| 응시 가능 기간 | 구매 후 12개월 | 같음 |
| 유효 기간 | 2년 | 2년 |
| 응시료 | 445달러 | 445달러 |
| 모의 시험 | killer.sh 2회(1회당 36시간 열림) | 같음 |
| 볼 수 있는 문서 | kubernetes.io/docs, kubernetes.io/blog, helm.sh/docs, gateway-api.sigs.k8s.io | kubernetes.io/docs, kubernetes.io/blog, helm.sh/docs |

시험 환경은 감독용 브라우저(PSI Secure Browser) 안의 원격 리눅스 데스크톱입니다. 터미널과 Firefox가 있고 문서는 Firefox로 위 사이트만 엽니다. kubernetes.io 안의 검색은 써도 되지만 검색 결과에서 바깥 사이트로 나가면 안 됩니다. 터미널에는 `kubectl`과 줄임말 `k`, 자동 완성, `yq`, `curl`이 준비되어 있습니다. 문제마다 작업할 호스트가 적혀 있어 `ssh <호스트>`로 들어가서 풀고 관리자 권한은 `sudo -i`로 얻습니다.

시험장에서 손이 꼬이는 지점이 몇 가지 있습니다.

- **복사와 붙여넣기**: 터미널에서는 `Ctrl+Shift+C`, `Ctrl+Shift+V`입니다. 탭을 닫는 `Ctrl+W`를 단어 지우기로 쓰면 브라우저 탭이 닫히니 조심합니다.
- **Insert 키 금지**: vim에서 입력 모드는 `i`로 들어갑니다.
- **base 호스트**: 처음 터미널이 열리는 호스트(base)는 재부팅하면 안 됩니다.
- **결과 발표**: 시험이 끝나고 24시간 안에 메일로 옵니다.

## 공식 도메인별 비중과 읽을 페이지

CNCF 커리큘럼 저장소(github.com/cncf/curriculum)의 현재 버전(v1.37)입니다. 왼쪽은 커리큘럼 항목을 옮긴 것이고 오른쪽은 이 사이트에서 그 항목을 다루는 페이지입니다.

### CKA

| 도메인(비중) | 커리큘럼 항목 | 읽을 페이지 |
| --- | --- | --- |
| Cluster Architecture, Installation & Configuration (25%) | RBAC 관리 | [인증과 RBAC](../cluster/rbac.md) |
| | 설치할 인프라 준비, kubeadm으로 클러스터 만들고 관리, 클러스터 수명 주기 | [쿠버네티스 개요](../kubernetes/kubernetes-basics.md), [컨트롤 플레인 구조](../cluster/architecture.md), [kubeadm 설치와 업그레이드](../cluster/kubeadm.md), [etcd 백업과 복구](../cluster/etcd-backup.md) |
| | 고가용성 컨트롤 플레인 | [kubeadm 설치와 업그레이드](../cluster/kubeadm.md) |
| | Helm과 Kustomize로 클러스터 구성 요소 설치 | [Helm](../ecosystem/helm.md), [Kustomize](../ecosystem/kustomize.md) |
| | 확장 인터페이스(CNI, CSI, CRI) | [클러스터 네트워킹](../cluster/cluster-networking.md), [스토리지 심화](../cluster/storage-deep.md), [컨테이너 이미지](../kubernetes/container-image.md) |
| | CRD 이해, 오퍼레이터 설치·설정 | [API 버전과 CRD](../workloads/api-and-crd.md) |
| Workloads & Scheduling (15%) | 롤링 업데이트와 롤백 | [파드와 디플로이먼트](../kubernetes/pod-deployment.md), [배포 전략](../workloads/deployment-strategies.md) |
| | ConfigMap과 Secret | [설정과 비밀값](../kubernetes/configmap-secret.md) |
| | 워크로드 오토스케일링 | [오토스케일링](../workloads/autoscaling.md) |
| | 스스로 회복하는 배포의 기본 요소 | [probe](../kubernetes/probes.md), [Job과 CronJob](../workloads/jobs.md), [DaemonSet과 StatefulSet](../workloads/daemonset-statefulset.md), [멀티 컨테이너 파드](../workloads/multi-container.md) |
| | 파드 admission과 스케줄링(limits, node affinity 등) | [리소스 요청과 제한](../workloads/resources.md), [스케줄링](../workloads/scheduling.md), [파드 보안](../cluster/pod-security.md) |
| Services & Networking (20%) | 파드 사이 연결, CoreDNS | [클러스터 네트워킹](../cluster/cluster-networking.md) |
| | NetworkPolicy | [NetworkPolicy](../cluster/network-policy.md) |
| | ClusterIP, NodePort, LoadBalancer, 엔드포인트 | [서비스](../kubernetes/service.md) |
| | Gateway API, Ingress 컨트롤러와 Ingress | [Ingress와 Gateway API](../cluster/ingress-gateway.md) |
| Storage (10%) | StorageClass와 동적 프로비저닝, 볼륨 종류·접근 방식·reclaimPolicy, PV와 PVC | [볼륨과 PVC](../kubernetes/volume-pvc.md), [스토리지 심화](../cluster/storage-deep.md) |
| Troubleshooting (30%) | 클러스터와 노드, 클러스터 구성 요소 | [클러스터 장애 확인](../cluster/cluster-troubleshooting.md) |
| | 클러스터와 앱의 자원 사용량 관찰 | [클러스터 장애 확인](../cluster/cluster-troubleshooting.md), [리소스 요청과 제한](../workloads/resources.md) |
| | 컨테이너 출력 스트림 | [장애 확인](../kubernetes/troubleshooting.md) |
| | Service와 네트워킹 문제 해결 | [장애 확인](../kubernetes/troubleshooting.md), [클러스터 장애 확인](../cluster/cluster-troubleshooting.md) |

### CKAD

| 도메인(비중) | 커리큘럼 항목 | 읽을 페이지 |
| --- | --- | --- |
| Application Design and Build (20%) | 컨테이너 이미지 정의·빌드·수정 | [컨테이너 이미지](../kubernetes/container-image.md) |
| | 알맞은 워크로드 고르기(Deployment, DaemonSet, CronJob 등) | [파드와 디플로이먼트](../kubernetes/pod-deployment.md), [Job과 CronJob](../workloads/jobs.md), [DaemonSet과 StatefulSet](../workloads/daemonset-statefulset.md) |
| | 멀티 컨테이너 파드 패턴(sidecar, init 등) | [멀티 컨테이너 파드](../workloads/multi-container.md) |
| | 영구 볼륨과 임시 볼륨 | [볼륨과 PVC](../kubernetes/volume-pvc.md) |
| Application Deployment (20%) | 블루/그린, 카나리 같은 배포 전략 | [배포 전략](../workloads/deployment-strategies.md) |
| | Deployment와 롤링 업데이트 | [파드와 디플로이먼트](../kubernetes/pod-deployment.md) |
| | Helm으로 기존 패키지 배포, Kustomize | [Helm](../ecosystem/helm.md), [Kustomize](../ecosystem/kustomize.md) |
| Application Observability and Maintenance (15%) | API deprecation 이해 | [API 버전과 CRD](../workloads/api-and-crd.md) |
| | probe와 상태 확인 | [probe](../kubernetes/probes.md) |
| | 기본 CLI로 앱 관찰, 컨테이너 로그, 디버깅 | [장애 확인](../kubernetes/troubleshooting.md), [kubectl 실전](./kubectl-fluency.md) |
| Application Environment, Configuration and Security (25%) | 쿠버네티스를 확장하는 자원(CRD, 오퍼레이터) | [API 버전과 CRD](../workloads/api-and-crd.md) |
| | 인증, 인가, admission control, ServiceAccount | [인증과 RBAC](../cluster/rbac.md) |
| | requests, limits, quota | [리소스 요청과 제한](../workloads/resources.md) |
| | ConfigMap, Secret 만들고 쓰기 | [설정과 비밀값](../kubernetes/configmap-secret.md) |
| | 앱 보안(SecurityContext, capabilities 등) | [파드 보안](../cluster/pod-security.md) |
| Services and Networking (20%) | NetworkPolicy 기본 | [NetworkPolicy](../cluster/network-policy.md) |
| | Service로 앱에 접근시키고 문제 해결 | [서비스](../kubernetes/service.md), [장애 확인](../kubernetes/troubleshooting.md) |
| | Ingress 규칙으로 앱 노출 | [Ingress와 Gateway API](../cluster/ingress-gateway.md) |

두 표에 공통으로 [kubectl 실전](./kubectl-fluency.md)을 더합니다. 시험 범위를 직접 다루지는 않지만 명령형으로 YAML 뼈대를 만드는 법과 시간 줄이는 습관이 모든 도메인의 점수를 좌우합니다. [Argo CD](../ecosystem/argocd.md), [Istio](../ecosystem/istio.md), [Prometheus](../ecosystem/prometheus.md) 같은 생태계 페이지는 두 시험 범위 밖입니다.

## 공부 순서

이 사이트로 처음부터 준비한다면 평일 하루 1시간, 주말 하루 3~4시간을 기준으로 6주 정도 잡습니다. 주당 9시간쯤입니다. CKA를 기준으로 짰고 CKAD만 본다면 3주 차의 kubeadm·etcd를 빼고 4~5주로 줄입니다.

| 주 | 읽을 페이지 | 손으로 할 것 |
| --- | --- | --- |
| 1 | 쿠버네티스 기초 8페이지 | kind로 노드 3개짜리 클러스터를 만들고 예제 `ingest-api`를 YAML 없이 명령형으로 다시 만들기 |
| 2 | 워크로드 심화 8페이지 | Job, CronJob, DaemonSet, StatefulSet, HPA를 문제 형태로 하나씩 만들기 |
| 3 | 컨트롤 플레인 구조, kubeadm, etcd 백업, RBAC, 파드 보안 | VM 2~3대에 kubeadm으로 클러스터 설치, 한 마이너 버전 업그레이드, etcd 스냅샷과 복구 |
| 4 | 클러스터 네트워킹, NetworkPolicy, Ingress와 Gateway API, 스토리지 심화, Helm, Kustomize | NetworkPolicy로 `rag` 막고 열기, PV·PVC·StorageClass 문제, Helm으로 차트 설치 |
| 5 | 장애 확인, 클러스터 장애 확인, kubectl 실전 | 일부러 고장 내고 고치기(kubelet 멈추기, manifest 오타, CoreDNS 0개로 줄이기) |
| 6 | 틀린 주제 다시 읽기 | killer.sh 1회차 → 틀린 문제 복습 → 2회차 → 시험 |

시간 계산을 한 번 해 둡니다. 120분에 17문제라면 문제당 7분입니다. 1회차 killer.sh에서 문제당 10분 넘게 걸린다면 개념보다 손 속도가 모자란 것이니 [kubectl 실전](./kubectl-fluency.md)의 명령형 생성과 `kubectl explain`부터 연습합니다. 합격선이 66%라는 것은 반대로 34%를 놓쳐도 된다는 뜻입니다. 배점이 고르게 나뉘어 있다고 치면 17문제 중 5문제까지는 못 풀어도 붙습니다(6문제를 놓치면 64.7%). 막히는 문제에 매달리지 말고 표시해 두고 넘어가는 습관이 점수에 바로 나타납니다.

## 연습 환경

| 환경 | 좋은 점 | 한계 |
| --- | --- | --- |
| <Term>kind</Term> | 노트북 Docker 위에 노드 여러 개짜리 클러스터를 1~2분에 만듦. 노드 컨테이너 안에서 `crictl`, `systemctl`, `/etc/kubernetes/manifests`도 볼 수 있음 | 노드가 컨테이너라 kubeadm 업그레이드나 노드 재부팅 연습은 어색함 |
| <Term>minikube</Term> | 설치가 쉽고 `minikube ssh`로 노드에 들어감. 애드온으로 metrics-server, Ingress를 켬 | 기본은 노드 하나. 여러 노드도 되지만 무거움 |
| VM 2~3대 + kubeadm | 시험의 kubeadm, etcd, kubelet 문제와 가장 비슷함 | 만드는 데 시간이 들고 VM 자원이 필요함 |
| killer.sh | 시험 구매에 포함된 모의 시험 2회. 실제 시험과 같은 원격 데스크톱 형태이고 채점과 풀이가 나옴 | 1회당 36시간만 열림. CKA·CKAD는 두 회차 문제가 다름 |
| Killercoda | killer.sh가 안내하는 파트너 플랫폼. 브라우저에서 바로 쓰는 실습 시나리오 | 시나리오마다 수준과 최신성이 다름 |

kind로 시험과 비슷한 3노드 클러스터를 만드는 설정입니다.

```yaml
# kind-cka.yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
  - role: worker
  - role: worker
```

```bash
kind create cluster --name cka --config kind-cka.yaml   # --image 로 시험과 같은 마이너 버전의 kindest/node 이미지를 고를 수 있음
docker exec -it cka-worker bash                          # 노드 안으로. 여기서 systemctl status kubelet, crictl ps
```

killer.sh는 아껴 둡니다. 36시간이 지나면 같은 회차를 다시 열 수 없으니, 1회차는 범위를 한 바퀴 돈 5~6주 차에 쓰고 2회차는 시험 며칠 전에 씁니다.

## 다른 자격증

CNCF 커리큘럼 저장소에는 CKA와 CKAD 말고도 시험이 여럿 있습니다. 쿠버네티스와 직접 이어지는 것만 짧게 적습니다.

| 시험 | 형식 | 대상 |
| --- | --- | --- |
| <Term>KCNA</Term>(Kubernetes and Cloud Native Associate) | 객관식, 90분 | 입문. 쿠버네티스 기초(44%), 컨테이너 오케스트레이션, 클라우드 네이티브 전반 |
| KCSA(Kubernetes and Cloud Native Security Associate) | 객관식, 90분 | 보안 입문 |
| <Term>CKS</Term>(Certified Kubernetes Security Specialist) | 실습형, 2시간, 합격선 67% | 클러스터 보안. CKA를 먼저 붙어 있어야 응시 가능. 공급망 보안, 런타임 보안(Falco) 등 |

이 밖에 Prometheus(PCA), Istio(ICA), Argo(CAPA), OpenTelemetry(OTCA) 같은 도구별 시험이 있습니다. 실무에서 그 도구를 쓰게 되면 그때 생태계 페이지와 함께 보면 됩니다.

## 정리

1. CKA는 클러스터 운영, CKAD는 앱 배포·설정이 중심이고 Deployment, Service, ConfigMap, NetworkPolicy, Helm 같은 주제는 겹침
2. 둘 다 2시간 15~20문제의 실습형, 합격선 66%, 쿠버네티스 1.37, 재응시 1회와 killer.sh 2회 포함
   - 시험 중에는 kubernetes.io 문서, 블로그, Helm 문서만 열 수 있음(CKA는 Gateway API 문서도)
3. CKA는 Troubleshooting(30%)과 설치·구성(25%)이 절반 이상, CKAD는 환경·설정·보안(25%)이 가장 큼
4. 도메인마다 이 사이트의 기초·워크로드·클러스터 페이지가 대응하고 kubectl 실전이 모든 도메인의 속도를 받침
5. 6주 계획은 기초 → 워크로드 → 클러스터 운영 → 네트워크·스토리지 → 장애 연습 → 모의 시험 순
   - 문제당 약 7분. 막히면 넘어가고 killer.sh는 범위를 한 바퀴 돈 뒤에 씀

## 퀴즈

<Quiz items={[
  {ask: 'CKA에서 Troubleshooting과 Storage 영역을 합치면 전체의 몇 %입니까?', opts: ['30%', '40%', '55%'], ans: 1, why: 'Troubleshooting이 30%, Storage가 10%라 합쳐 40%입니다. 나머지 60%는 클러스터 설치·구성(25%), Services & Networking(20%), Workloads & Scheduling(15%)입니다.'},
  {ask: '120분 동안 16문제가 나왔고 배점이 고르다고 가정합니다. 합격선 66%를 넘기려면 최소 몇 문제를 맞혀야 합니까?', opts: ['10문제', '11문제', '13문제'], ans: 1, why: '16문제 × 0.66 = 10.56이므로 11문제를 맞혀야 66%를 넘깁니다. 10문제는 62.5%입니다. 실제로는 문제마다 배점이 다를 수 있으니, 시간이 오래 걸리는 문제를 뒤로 미루는 판단이 중요합니다.'},
  {ask: '앱 개발자인데 사내 클러스터의 kubeadm 업그레이드와 etcd 백업도 맡게 됐습니다. 두 주제를 범위에 포함하는 시험은 무엇입니까?', opts: ['CKAD', 'CKA', 'KCNA'], ans: 1, why: 'kubeadm으로 클러스터를 만들고 관리하는 일과 클러스터 수명 주기는 CKA의 Cluster Architecture, Installation & Configuration 영역입니다. CKAD는 클러스터 위의 앱을, KCNA는 객관식으로 개념을 묻습니다.'},
]} />

<details>
<summary>더 깊이: 커리큘럼 버전 규칙, 시험 버전이 바뀌는 시점, 참고한 공식 문서</summary>

**커리큘럼 버전.** CNCF 커리큘럼 문서의 버전 앞 두 자리는 쿠버네티스 버전과 같습니다(v1.37이면 쿠버네티스 1.37). 세 번째 자리는 같은 버전 안에서 문서를 고친 횟수입니다. 현재 커리큘럼은 언제나 `CKA_Curriculum.pdf`, `CKAD_Curriculum.pdf`라는 같은 파일 이름으로 올라오고 이전 버전은 저장소의 `old-versions/` 폴더로 옮겨집니다. 오래된 강의나 블로그가 지금 커리큘럼과 다르면 이 폴더에서 그 강의가 기준으로 삼은 버전을 찾아 비교할 수 있습니다.

**시험 환경 버전.** Linux Foundation은 쿠버네티스 새 마이너 버전이 나오고 대략 4~8주 안에 시험 환경을 그 버전으로 맞춘다고 안내합니다. 준비하는 동안 버전이 하나 올라갈 수 있으니, 접수 직전에 안내 페이지의 버전을 다시 봅니다. 기능 단계(beta에서 GA로)가 바뀐 기능은 시험에서 쓰는 필드 이름이 달라질 수 있습니다.

**재응시와 갱신.** 첫 응시에 떨어지면 이유와 상관없이 재응시 기회가 한 번 있습니다. 자격은 2년 동안 유효하고 2024년 4월 1일 이전에 딴 CKA·CKAD는 3년입니다. 갱신은 만료 전에 같은 시험을 다시 붙는 방식입니다.

**CKS 응시 조건.** CKS는 CKA를 먼저 붙어야 응시할 수 있습니다. 시험 중 열 수 있는 문서에 Falco, etcd, Cilium, Istio 문서 등이 더해집니다.

참고한 공식 문서

- CNCF 시험 커리큘럼 저장소(CKA·CKAD v1.37): https://github.com/cncf/curriculum
- CKA 안내: https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/
- CKAD 안내: https://training.linuxfoundation.org/certification/certified-kubernetes-application-developer-ckad/
- CKS 안내: https://training.linuxfoundation.org/certification/certified-kubernetes-security-specialist/
- KCNA 안내: https://training.linuxfoundation.org/certification/kubernetes-cloud-native-associate/
- KCSA 안내: https://training.linuxfoundation.org/certification/kubernetes-and-cloud-native-security-associate-kcsa/
- CKA·CKAD 시험 환경 안내(과제 수, 호스트, 단축키): https://docs.linuxfoundation.org/tc-docs/certification/tips-cka-and-ckad
- 시험 중 볼 수 있는 문서: https://docs.linuxfoundation.org/tc-docs/certification/certification-resources-allowed
- CKA·CKAD·CKS FAQ(합격선, 유효 기간, 재응시): https://docs.linuxfoundation.org/tc-docs/certification/faq-cka-ckad-cks
- killer.sh FAQ(모의 시험 회차와 시간): https://killer.sh/faq
- kind 빠른 시작: https://kind.sigs.k8s.io/docs/user/quick-start/

</details>
