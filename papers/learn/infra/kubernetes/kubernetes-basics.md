---
title: 쿠버네티스 개요 (Kubernetes)
sidebar_position: 2
sidebar_custom_props:
  short: 쿠버네티스 개요
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ClusterManualDocker from '@site/src/components/viz/infra/ClusterManualDocker';
import ClusterReconcileLoop from '@site/src/components/viz/infra/ClusterReconcileLoop';
import Term from '@site/src/components/Term';

<Term>쿠버네티스</Term>는 여러 서버에 컨테이너를 나눠 띄우고, 죽으면 다시 띄우고, 이름으로 찾아갈 수 있게 해 주는 플랫폼입니다. 사람은 "이런 상태였으면 좋겠다"를 파일로 적어 보내고 쿠버네티스는 실제 상태가 그와 같아지도록 계속 손을 봅니다. `kubectl apply -f`로 매니페스트를 보내 본 적이 있다면 이미 그 파일을 써 본 셈입니다.

이 섹션의 예제는 데이터 수신 API `ingest-api`를 namespace `rag`에 띄웁니다. 외부 시스템이 보낸 문서를 받아 공유 볼륨에 덤프 파일로 쓰고 같은 클러스터의 `agent-api`를 불러 색인을 맡깁니다. 예제 매니페스트에는 설정 값을 담는 ConfigMap, 컨테이너를 몇 개 어떻게 띄울지 정하는 Deployment, 그 컨테이너를 찾아갈 고정된 이름을 주는 Service가 들어 있습니다. 계정을 담은 Secret과 저장소를 요청하는 PVC는 이름으로 가리킵니다. 이 페이지는 그 모두에 공통인 틀을 봅니다.

이런 상황에서 쓰입니다.

- **매니페스트 읽기**: 어느 파일이든 `apiVersion`, `kind`, `metadata`, `spec`의 같은 틀로 되어 있습니다.
- **apply 뒤에 일어나는 일**: 명령은 금방 끝나는데 컨테이너는 조금 뒤에 뜨는 이유가 조정 루프에 있습니다.
- **명령이 어느 클러스터로 가는지**: 개발 클러스터에 보내려던 apply가 운영 클러스터로 가는 사고는 kubeconfig의 context에서 생깁니다.
- **다음 페이지로 가는 지도**: 예제의 오브젝트 하나하나가 어느 페이지에서 다뤄지는지 이 페이지 끝에 모았습니다.

## 문제점

쿠버네티스 없이 서버 세 대로 같은 일을 해 봅니다. 서버 A에 ssh로 들어가 `docker run`으로 `ingest-api`를 띄우고 서버 B에서 `agent-api`를 띄웠습니다. `ingest-api` 설정에는 `AGENT_API=http://10.0.0.12:18081`처럼 서버 B의 IP를 적었습니다. 며칠 잘 돌다가 서버 B가 멈춥니다.

<ClusterManualDocker />

그림의 세 가지가 모두 사람 몫으로 남습니다.

1. **누가 다시 띄우나**: `docker run`은 한 번 실행하고 끝나는 명령입니다. "agent-api가 하나 떠 있어야 한다"는 사실을 기억하는 프로그램이 없어서 누군가 알아챌 때까지 색인이 멈춰 있습니다. docker의 재시작 옵션은 같은 서버 안에서만 다시 띄우므로 서버 자체가 멈추면 소용이 없습니다.
2. **어디에 띄우나**: 서버 C가 비어 있다는 것을 사람이 확인하고 골라야 합니다. 서버가 열 대, 컨테이너가 서른 개가 되면 남은 CPU와 메모리를 따져 자리를 고르는 일이 금방 틀어집니다.
3. **주소가 바뀐다**: 서버 C에 띄우면 `agent-api`의 주소가 10.0.0.13이 됩니다. 부르는 쪽인 서버 A의 설정을 찾아 고치고 `ingest-api`도 다시 띄워야 합니다.

그래서 원하는 상태를 기억하고 지켜보는 주체, 자리를 고르는 주체, 컨테이너가 옮겨 가도 바뀌지 않는 이름이 있어야 합니다. 쿠버네티스는 이 세 가지를 서버 묶음 전체의 수준에서 맡습니다. 세 번째의 이름은 [서비스](./service.md)가 맡습니다. 이 페이지는 앞의 두 가지가 어떻게 돌아가는지를 봅니다.

## 클러스터: 컨트롤 플레인과 노드

쿠버네티스가 한 덩어리로 관리하는 서버 묶음을 <Term>클러스터</Term>라고 합니다. 클러스터는 두 부분으로 나뉩니다. 전체를 관리하는 <Term>컨트롤 플레인</Term>과 컨테이너가 실제로 도는 <Term>노드</Term>입니다. 쿠버네티스는 컨테이너를 그대로 노드에 올리지 않고 파드(Pod)라는 단위로 감쌉니다. 파드는 컨테이너 하나 이상과 그 실행 설정을 묶은 것이고, 예제에서는 `ingest-api` 컨테이너 하나가 파드 하나입니다. → [클러스터와 노드](./node.md), [파드](./pod.md)

```text
kubectl ---> API 서버 <---> etcd (모든 오브젝트를 저장)
               ^
               |-- 컨트롤러 매니저: 조정 루프들을 돌림
               |-- 스케줄러: 노드가 정해지지 않은 파드를 노드에 배정
               |-- kubelet (노드마다 하나): 배정된 파드를 컨테이너 런타임으로 실행
```

| 구성 요소 | 자리 | 하는 일 |
| --- | --- | --- |
| <Term>API 서버</Term> (kube-apiserver) | 컨트롤 플레인 | 쿠버네티스 HTTP API의 입구. 모든 읽기와 쓰기가 여기를 거침 |
| etcd | 컨트롤 플레인 | 오브젝트를 저장하는 키-값 저장소 |
| <Term>스케줄러</Term> (kube-scheduler) | 컨트롤 플레인 | 노드가 정해지지 않은 파드를 알맞은 노드에 배정 |
| 컨트롤러 매니저 (kube-controller-manager) | 컨트롤 플레인 | Deployment 등을 맡는 기본 컨트롤러들을 실행 |
| <Term>kubelet</Term> | 각 노드 | 자기 노드에 배정된 파드의 컨테이너를 런타임에 띄우게 하고 상태를 보고 |
| 컨테이너 런타임 | 각 노드 | 이미지를 받고 컨테이너를 실제로 실행 (containerd 등) |
| kube-proxy (선택) | 각 노드 | Service로 가는 트래픽 규칙을 노드에 설정 |

구성 요소끼리는 서로 직접 일을 시키지 않습니다. kubectl도, 컨트롤러도, kubelet도 모두 API 서버를 통해 오브젝트를 읽고 씁니다. 컨트롤러가 "파드를 하나 더 만들어 달라"고 API 서버에 적으면, 스케줄러가 그것을 보고 노드를 고르고 그 노드의 kubelet이 자기 몫임을 보고 컨테이너를 띄웁니다. 서로 게시판을 보고 일하는 셈입니다.

## 선언형 관리와 조정 루프

`docker run`을 세 번 치는 것은 명령형입니다. "지금 이것을 실행하라"는 지시이고 실행이 끝나면 지시도 끝납니다. 쿠버네티스에서는 대신 <Term>선언형</Term>으로 적습니다.

```yaml
spec:
  replicas: 3          # 파드가 3개 떠 있어야 한다
```

이것은 지시가 아니라 상태에 대한 약속입니다. 지금 파드가 몇 개든 3개가 되도록 맞추고 나중에 하나가 사라져도 다시 3개로 맞추라는 뜻입니다. 이 약속을 지키는 프로그램이 <Term>컨트롤러</Term>입니다. 컨트롤러가 도는 방식은 <Term>조정 루프</Term>라고 부릅니다. 공식 문서는 온도 조절기를 예로 듭니다. 원하는 온도를 맞춰 두면 조절기는 실제 온도를 재서 낮으면 난방을 켜고 높으면 끕니다. 이 일을 멈추지 않고 되풀이합니다.

예제는 `replicas: 1`이지만 흐름이 잘 보이도록 3으로 바꿨다고 합시다. 아래 그림에서 단추로 한 단계씩 넘기며 봅니다.

<ClusterReconcileLoop />

1~4 step이 처음 배포입니다. apply는 API 서버에 `replicas: 3`을 저장하는 데서 끝납니다. 그 뒤로 컨트롤러가 3 − 0 = 3을 계산해 파드 오브젝트 3개를 만들고, 스케줄러가 노드를 정하고, 각 노드의 kubelet이 컨테이너를 띄웁니다. `kubectl apply`는 금방 끝나는데 파드가 조금 뒤에 뜨는 이유가 이것입니다.

5~8 step이 장애입니다. 노드 2가 멈춰도 쿠버네티스는 바로 움직이지 않습니다. 잠깐 끊긴 것일 수도 있어서 기본 설정에서는 5분 동안 파드 b를 그 노드에 묶어 둡니다. 그사이 컨트롤러가 세는 파드 수는 여전히 3이라 할 일이 없습니다. 5분이 지나 파드 b가 쫓겨나면 수가 2로 줄고 컨트롤러가 3 − 2 = 1을 계산해 파드 d를 하나 만듭니다. 스케줄러는 멈춘 노드 2를 빼고 노드 3을 고릅니다. 문제점 절의 ①과 ②를 사람 대신 컨트롤러와 스케줄러가 맡은 것입니다.

이 방식에서는 "어떻게"를 적지 않아도 됩니다. replicas를 3에서 5로 바꿔 apply하면 2개가 늘고, 2로 바꾸면 하나가 줄어듭니다. 사람은 숫자만 바꾸고 차이를 어떻게 메울지는 컨트롤러가 정합니다.

## 오브젝트와 매니페스트

컨트롤러가 보는 "원하는 상태"는 클러스터에 저장된 <Term>오브젝트</Term>에 들어 있습니다. 오브젝트를 YAML로 적은 파일이 <Term>매니페스트</Term>입니다(이미지의 manifest와는 다른 말입니다). YAML이 처음이면 [매니페스트 읽는 법](./read-manifest.md)을 함께 봅니다. 종류가 무엇이든 매니페스트는 같은 틀을 가집니다. 예제의 Service로 보면 이렇습니다.

```yaml
apiVersion: v1                # 이 종류가 속한 API 그룹과 버전
kind: Service                 # 오브젝트 종류
metadata:                     # 이름표: 이름, namespace, label
  name: ingest-api
  namespace: rag
spec:                         # 원하는 상태 (사람이 적음)
  type: ClusterIP
  selector: {app: ingest-api}
  ports: [{port: 18083, targetPort: 18083}]
# status:                     # 현재 상태 (쿠버네티스가 채움, 파일에는 적지 않음)
```

| 필드 | 뜻 | 예제에서 |
| --- | --- | --- |
| `apiVersion` | API 그룹/버전. 핵심 그룹은 그룹 이름 없이 `v1` | ConfigMap·Service는 `v1`, Deployment는 `apps/v1` |
| `kind` | 오브젝트 종류 | `ConfigMap`, `Deployment`, `Service` |
| `metadata` | 이름, namespace, label 같은 식별 정보 | `name: ingest-api`, `namespace: rag` |
| `spec` | 원하는 상태 | `replicas: 1`, `selector`, `ports` |
| `status` | 현재 상태. 쿠버네티스가 채움 | 준비된 파드 수, 할당된 IP 등 |

`spec`과 `status`를 나눠 둔 것이 조정 루프의 바탕입니다. 컨트롤러는 둘을 비교해 차이를 메웁니다. `kubectl -n rag get deploy ingest-api -o yaml`로 받아 보면 내가 적지 않은 `status`가 붙어 있습니다. kubectl은 YAML을 JSON으로 바꿔 API 서버에 HTTP로 보냅니다.

## namespace

<Term>namespace</Term>는 클러스터 하나를 이름 공간으로 나누는 단위입니다. 이름은 namespace 안에서만 겹치지 않으면 되므로, `rag`와 `test` 두 namespace에 각각 `ingest-api`라는 Deployment가 있어도 됩니다. 클러스터를 처음 만들면 `default`, `kube-system`(쿠버네티스 자체 구성 요소), `kube-public`, `kube-node-lease`가 있습니다. 운영에서는 `default`를 쓰지 말고 용도별 namespace를 만들라고 공식 문서가 권합니다.

namespace를 빠뜨리면 명령이 엉뚱한 곳으로 갑니다. 아래 두 명령은 다른 결과를 냅니다.

```bash
kubectl get pods            # context에 정한 namespace(대개 default)의 파드
kubectl -n rag get pods     # rag의 파드
```

namespace는 이름 찾기에도 영향을 줍니다. ConfigMap의 `AGENT_API: http://agent-api:18081/...`처럼 짧은 이름 `agent-api`는 같은 namespace의 Service를 가리킵니다. 다른 namespace의 Service를 부르려면 `agent-api.rag.svc.cluster.local`처럼 namespace를 붙입니다. → [서비스](./service.md) 노드와 PersistentVolume처럼 클러스터 전체에 하나뿐인 자원은 namespace에 속하지 않습니다.

## label과 selector

<Term>label</Term>은 오브젝트에 붙이는 `key=value` 꼬리표이고, <Term>selector</Term>는 label 조건으로 오브젝트를 고르는 식입니다. 이름은 하나의 오브젝트를 가리키지만, label은 여러 오브젝트가 같은 값을 가질 수 있어서 "이런 꼬리표를 단 것 전부"를 고를 때 씁니다. 예제에서는 이렇게 쓰입니다.

```yaml
# Deployment
spec:
  selector: {matchLabels: {app: ingest-api}}   # 내가 맡을 파드는 app=ingest-api
  template:
    metadata: {labels: {app: ingest-api}}      # 내가 만드는 파드에 붙일 label
---
# Service
spec:
  selector: {app: ingest-api}                  # 트래픽을 보낼 파드는 app=ingest-api
```

Deployment와 Service는 서로를 이름으로 가리키지 않습니다. 둘 다 `app=ingest-api`라는 label로 같은 파드를 찾을 뿐입니다. 그래서 Deployment의 `selector`와 `template`의 label이 어긋나면 API 서버가 매니페스트를 거부합니다. Service의 selector에 오타가 있으면 Service는 만들어지지만 보낼 곳이 없습니다.

작은 예로 따라가 봅니다. `rag`에 파드가 4개 있습니다.

```text
파드                   label
ingest-api-...-x2k8p   app=ingest-api
ingest-api-...-m7q4z   app=ingest-api
agent-api-...-p9d2c    app=agent-api
debug-shell            app=ingest-api   ← 디버깅하려고 손으로 띄우며 label을 복사함
```

`kubectl -n rag get pods -l app=ingest-api`는 3개를 돌려줍니다. Service도 같은 식으로 고르므로, `debug-shell`이 18083 포트를 열고 준비 상태라면 요청 세 개 중 하나 꼴로 그 파드에 갑니다. label은 꼬리표일 뿐이라 누가 붙였는지 따지지 않습니다. 디버깅용 파드에는 다른 label을 붙입니다.

## kubectl apply, get, describe

<Term>kubectl</Term>은 API 서버에 요청을 보내는 명령줄 도구입니다. 매일 쓰는 흐름은 세 단계입니다.

```bash
# 1. 적용: 파일의 원하는 상태를 API 서버에 보냄
kubectl apply -f ingest-api.yaml
#   configmap/ingest-api-config created
#   deployment.apps/ingest-api created
#   service/ingest-api created

# 2. 목록: 지금 상태를 한 줄씩
kubectl -n rag get deploy,pod,svc

# 3. 상세: 한 오브젝트의 설정과 최근 이벤트
kubectl -n rag describe pod ingest-api-7d9c6b5f4-x2k8p
```

`apply`는 없는 오브젝트는 만들고 있는 오브젝트는 파일과 맞게 고칩니다. 같은 파일을 다시 적용하면 `unchanged`, 바뀐 곳이 있으면 `configured`가 나옵니다. 몇 번을 실행해도 결과가 같으니 매니페스트를 git에 두고 고칠 때마다 apply하면 됩니다. 적용 전에 무엇이 바뀔지 보려면 `kubectl diff -f ingest-api.yaml`을 씁니다.

`apply`가 성공했다는 것은 API 서버가 원하는 상태를 받아 저장했다는 뜻일 뿐, 파드가 떴다는 뜻이 아닙니다. 그래서 다음에 `get`으로 상태를 봅니다. `get`의 STATUS가 `Running`이 아니면 `describe`의 맨 아래 Events를 봅니다. 조정 루프의 각 step이 이벤트로 남습니다(메시지는 버전마다 조금 다릅니다).

```text
Events:
  Type    Reason     From               Message
  Normal  Scheduled  default-scheduler  Successfully assigned rag/ingest-api-7d9c6b5f4-x2k8p to node-2
  Normal  Pulling    kubelet            Pulling image "registry.example.com/team/ingest-api:20261216.092613"
  Normal  Pulled     kubelet            Successfully pulled image ...
  Normal  Created    kubelet            Created container ingest-api
  Normal  Started    kubelet            Started container ingest-api
```

`Scheduled`는 스케줄러가, 그 아래는 kubelet이 남긴 것입니다. 어느 줄에서 멈췄는지 보면 누구 단계에서 막혔는지 알 수 있습니다. → [문제 해결](./troubleshooting.md)

## kubeconfig와 context

kubectl이 명령을 어느 클러스터로 보낼지는 <Term>kubeconfig</Term> 파일이 정합니다. 기본 위치는 `~/.kube/config`이고 환경 변수 `KUBECONFIG`나 `--kubeconfig` 옵션으로 다른 파일을 쓸 수 있습니다. 이 파일에는 클러스터 주소, 사용자 인증 정보, 그리고 둘을 묶은 <Term k="kubeconfig context">context</Term>가 들어 있습니다. context 하나는 클러스터, 사용자, 기본 namespace 세 가지를 한 이름으로 묶습니다. kubectl은 현재 context를 따라갑니다.

```bash
kubectl config current-context            # 지금 명령이 갈 context
kubectl config get-contexts               # 목록. 현재 것에 * 표시
kubectl config use-context dev-cluster    # 바꾸기
kubectl config set-context --current --namespace=rag   # 현재 context의 기본 namespace를 rag로
```

개발 클러스터와 운영 클러스터를 한 파일에 함께 넣어 두면, 어제 운영을 보느라 바꿔 둔 context가 오늘의 `kubectl apply`를 운영으로 보냅니다. apply나 delete 전에는 `current-context`를 확인하거나, 명령마다 `--context dev-cluster`를 붙여 대상을 못 박습니다. 기본 namespace를 `rag`로 정해 두면 `-n rag`를 빼도 됩니다. 다만 남이 읽을 문서와 스크립트에는 `-n`을 적어 둡니다.

## 예제 매니페스트 지도

예제 배포를 이루는 오브젝트와 각각을 자세히 다루는 페이지입니다. 화살표는 "이름이나 label로 가리킨다"는 뜻입니다.

```text
namespace rag
│
├─ Deployment ingest-api ──만듦──▶ 파드 (label app=ingest-api)
│    │  image ─────────────────▶ 레지스트리 (imagePullSecrets: registry-auth)
│    ├─ envFrom ───────────────▶ ConfigMap ingest-api-config
│    ├─ envFrom ───────────────▶ Secret ingest-api-auth (명령으로 만듦)
│    ├─ volume config ─────────▶ ConfigMap ingest-api-config 의 config.xml
│    ├─ volume dump ───────────▶ PVC dump-storage (agent-api와 함께 씀)
│    └─ readiness/liveness ────▶ GET /health :18083
│
└─ Service ingest-api ──selector app=ingest-api──▶ 위의 파드
```

| 무엇 | 하는 일 | 자세히 |
| --- | --- | --- |
| 이미지와 레지스트리 인증 | 실행할 코드, 날짜 tag, imagePullSecrets | [컨테이너와 이미지](./container-image.md) |
| Deployment와 파드 | 파드 템플릿, replicas, 롤링 업데이트 | [파드와 디플로이먼트](./pod-deployment.md) |
| Service | 바뀌지 않는 이름 `ingest-api:18083`, port-forward | [서비스](./service.md) |
| ConfigMap과 Secret | API_PORT 등 설정, 계정 env, config.xml 파일 | [컨피그맵과 시크릿](./configmap-secret.md) |
| PVC | 두 파드가 함께 쓰는 덤프 저장소, 마운트 경로와 권한 | [볼륨과 PVC](./volume-pvc.md) |
| readiness·liveness probe | 준비 확인과 살아 있는지 확인 | [프로브](./probes.md) |
| 안 될 때 | get, describe, logs로 막힌 단계 찾기 | [문제 해결](./troubleshooting.md) |

## 정리

1. 서버에 컨테이너를 손으로 띄우면 세 가지가 사람 몫
   - 죽으면 다시 띄우기, 자리 고르기, 바뀐 주소 고치기
2. 클러스터는 컨트롤 플레인과 노드
   - 컨트롤 플레인: API 서버, etcd, 스케줄러, 컨트롤러 매니저. 노드: kubelet, 컨테이너 런타임
   - 모든 구성 요소는 API 서버를 거쳐 오브젝트를 읽고 씀
3. 선언형 관리와 조정 루프
   - spec에 원하는 상태를 적으면 컨트롤러가 현재 상태와 비교해 차이를 메움. replicas 3인데 2개면 1개를 더 만듦
   - apply 성공은 저장 성공일 뿐. 파드가 뜨는 것은 그 뒤의 일
4. 매니페스트는 apiVersion, kind, metadata, spec의 같은 틀
   - status는 쿠버네티스가 채움. 이름은 namespace 안에서만 유일
   - Deployment와 Service는 label selector로 같은 파드를 찾음
5. kubectl은 apply → get → describe 순서로 확인
   - 명령이 가는 클러스터와 namespace는 kubeconfig의 현재 context가 정함. apply 전에 확인

## 퀴즈

<Quiz items={[
  {ask: 'replicas: 4인 Deployment의 파드 4개가 노드 두 대에 2개씩 떠 있습니다. 그중 한 노드가 멈췄고, 기본 설정 그대로입니다. 1분 뒤와 6분 뒤에 컨트롤러가 새로 만든 파드는 각각 몇 개입니까?', opts: ['1분 뒤 2개, 6분 뒤 2개', '1분 뒤 0개, 6분 뒤 2개', '1분 뒤 0개, 6분 뒤 0개'], ans: 1, why: '노드가 멈춰도 기본 설정에서는 5분 동안 파드를 그 노드에 묶어 둡니다. 그동안 컨트롤러가 세는 수는 4라서 4 − 4 = 0, 만들지 않습니다. 5분이 지나 두 파드가 쫓겨나면 4 − 2 = 2가 되어 2개를 만듭니다.'},
  {ask: 'Deployment의 template label은 app: ingest-api인데, Service의 selector를 app: ingest로 잘못 적어 apply했습니다. 어떻게 됩니까?', opts: ['API 서버가 Service를 거부한다', 'Service는 만들어지지만 보낼 파드가 없어 요청이 실패한다', 'Service가 이름이 비슷한 Deployment를 찾아 연결한다'], ans: 1, why: 'Service는 Deployment를 이름으로 찾지 않고 selector로 파드를 고릅니다. app=ingest라는 label을 단 파드가 없으니 고른 파드가 0개이고, 오브젝트 자체는 정상으로 만들어집니다. 반면 Deployment 안에서 selector와 template label이 어긋나면 API 서버가 거부합니다.'},
  {ask: '어제 운영 클러스터를 보느라 kubectl config use-context prod를 실행했습니다. 오늘 개발 클러스터에 새 이미지를 올리려고 kubectl apply -f ingest-api.yaml을 실행하면 어디에 적용됩니까?', opts: ['개발 클러스터. 파일에 namespace: rag가 있으므로', '운영 클러스터. 현재 context가 prod이므로', '둘 다. kubeconfig에 두 클러스터가 있으므로'], ans: 1, why: 'kubectl은 현재 context가 가리키는 클러스터로 명령을 보냅니다. namespace는 클러스터 안의 이름 공간일 뿐 클러스터를 고르지 못합니다. apply 전에 kubectl config current-context로 확인하거나 --context를 붙입니다.'},
]} />

## 영상으로 보기

- [\[초보를 위한 쿠버네티스 안내서\] 쿠버네티스 아키텍처 1/3 (구성/설계)](https://www.youtube.com/watch?v=SNA1sSNlmy0): 44BITS, 약 15분
- [5분만에 Kubernetes 리소스 9개 이해하기](https://www.youtube.com/watch?v=bM6-AbChWPE): 코드팩토리, 약 6분

<details>
<summary>더 깊이: Deployment와 ReplicaSet, 이벤트를 기다리는 컨트롤러, 쫓겨난 파드, 참고한 공식 문서</summary>

**Deployment와 파드 사이에는 ReplicaSet이 있습니다.** 그림에서는 "컨트롤러" 하나로 줄였지만 실제로는 두 단계입니다. Deployment 컨트롤러는 파드 템플릿마다 ReplicaSet을 하나 만들고, ReplicaSet 컨트롤러가 파드 수를 맞춥니다. 이미지 tag를 바꾸면 Deployment가 새 ReplicaSet을 만들고 옛 것과 새 것의 replicas를 조금씩 옮겨 롤링 업데이트를 합니다. → [파드와 디플로이먼트](./pod-deployment.md)

**컨트롤러는 "무엇이 일어났나"보다 "지금 어떤가"를 봅니다.** 컨트롤러는 API 서버의 변경을 지켜보다가(watch) 깨어나지만, 깨어나서 하는 일은 매번 원하는 상태와 현재 상태를 처음부터 비교하는 것입니다. 이벤트 하나를 놓쳐도 다음 비교에서 차이가 드러나 메워집니다. 컨트롤러 자신은 파드를 실행하지 않고 API 서버에 오브젝트를 만들거나 지우라고 요청할 뿐이라는 점도 공식 문서가 강조하는 부분입니다.

**쫓겨난 파드는 잠시 남아 보일 수 있습니다.** 노드가 NotReady나 unreachable이 되면 그 노드에 `NoExecute` taint가 붙고 파드에 자동으로 붙는 toleration의 `tolerationSeconds: 300` 때문에 5분 뒤 쫓겨납니다. 이 값은 파드 스펙에서 바꿀 수 있습니다. 쫓겨난 파드는 지움 표시가 붙어 컨트롤러의 셈에서 빠지지만, 멈춘 노드의 kubelet이 확인해 주지 못하므로 `Terminating`으로 한동안 목록에 남을 수 있습니다. 컨테이너가 죽기만 하고 노드가 살아 있으면 이야기가 다릅니다. 그때는 파드를 새로 만들지 않고 kubelet이 같은 파드 안에서 컨테이너를 다시 띄웁니다.

**apply는 마지막에 적용한 내용을 기억합니다.** 클라이언트 쪽 apply는 오브젝트에 `kubectl.kubernetes.io/last-applied-configuration` annotation으로 마지막 파일 내용을 남기고 다음 apply 때 파일, 그 기록, 현재 오브젝트를 비교해 바꿀 곳을 정합니다. 그래서 파일에서 지운 필드는 오브젝트에서도 지워지고, 다른 도구가 바꾼 필드는 건드리지 않고 둡니다.

참고한 공식 문서(2026년 12월 기준)

- 쿠버네티스 개요(배포 방식의 변화, 제공 기능): https://kubernetes.io/docs/concepts/overview/
- 클러스터 구성 요소: https://kubernetes.io/docs/concepts/overview/components/
- 컨트롤러와 조정 루프(온도 조절기 예): https://kubernetes.io/docs/concepts/architecture/controller/
- 오브젝트(spec, status, 필수 필드): https://kubernetes.io/docs/concepts/overview/working-with-objects/
- namespace: https://kubernetes.io/docs/concepts/overview/working-with-objects/namespaces/
- label과 selector: https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/
- 선언형 오브젝트 관리(kubectl apply, diff): https://kubernetes.io/docs/tasks/manage-kubernetes-objects/declarative-config/
- kubeconfig와 context: https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/
- taint 기반 eviction(기본 300초): https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/

</details>
