---
title: 배포 전략 (Deployment strategies)
sidebar_position: 7
sidebar_custom_props:
  short: 배포 전략
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import DeploymentStrategiesTrafficShare from '@site/src/components/viz/infra/workloads/DeploymentStrategiesTrafficShare';
import DeploymentStrategiesCanaryConnections from '@site/src/components/viz/infra/workloads/DeploymentStrategiesCanaryConnections';
import Term from '@site/src/components/Term';

배포 전략은 새 버전을 운영에 내보낼 때 옛 버전과 새 버전을 어떤 순서로, 어느 비율로 바꿀지 정하는 방법입니다. Deployment 하나가 기본으로 해 주는 것은 Recreate와 RollingUpdate 두 가지입니다. 여기에 쿠버네티스 기본 객체(Deployment, Service, label)만 조합해 <Term>블루그린 배포</Term>와 <Term>카나리 배포</Term>를 만들 수 있습니다. 예제에서는 수신 API `ingest-api`와 색인 API `agent-api`를 새 버전으로 바꾸는 장면이 여기에 해당합니다. 2026년 12월 기준(쿠버네티스 v1.37)으로 정리했습니다.

배포 일을 하다 보면 이런 상황에서 쓰입니다.

- **한 번에 바꾸고 바로 되돌릴 수 있어야 할 때**: 새 버전을 옆에 띄워 확인한 뒤 Service가 가리키는 곳만 바꿉니다(블루그린).
- **새 버전을 일부 요청에만 먼저 보여 줄 때**: 새 색인 로직을 요청 20%에만 적용해 오류율을 비교합니다(카나리).
- **배포 도중 멈추고 지표를 봐야 할 때**: 사람이 손으로 하기 버거워지면 [Argo Rollouts](../ecosystem/argo-rollouts.md)나 [Istio](../ecosystem/istio.md)로 넘어갑니다.
- **CKAD 시험**: "쿠버네티스 기본 객체로 블루그린이나 카나리를 구현하라"는 과제가 범위에 들어 있습니다.

## 한계

Deployment의 두 기본 전략은 [파드와 디플로이먼트](../kubernetes/pod-deployment.md)에서 다뤘습니다. Recreate는 옛 파드를 모두 내린 뒤 새 파드를 띄우고, RollingUpdate는 maxSurge와 maxUnavailable 한도 안에서 조금씩 바꿉니다. 아래 그림은 네 가지 방식에서 시간에 따라 요청 몇 %가 새 버전으로 가는지를 나란히 놓은 것입니다. 이 절에서는 위의 두 줄을 봅니다.

<DeploymentStrategiesTrafficShare />

`agent-api`에 새 청킹 로직을 넣은 이미지를 RollingUpdate로 배포한다고 합시다. replicas 4, 기본값 25%면 새 파드가 Ready가 되는 대로 다음 걸음으로 넘어갑니다. 파드가 빨리 뜨면 1~2분 만에 4개가 모두 새 버전이 됩니다. 그런데 새 로직이 특정 문서 형식에서만 색인을 실패한다는 사실은 한 시간쯤 요청이 쌓여야 드러납니다. readiness probe는 `/health`가 응답하는지만 보므로 이 실패를 잡지 못합니다. 결과가 드러났을 때는 이미 모든 요청이 새 버전으로 가고 있습니다.

되돌리기도 바로 되지 않습니다. `kubectl rollout undo`는 옛 ReplicaSet으로 다시 롤링 업데이트를 하는 것이라 같은 시간이 한 번 더 걸립니다. 그동안에도 일부 요청은 고장 난 버전으로 갑니다. Recreate는 버전이 섞이지 않는 대신 바꾸는 동안 요청을 받을 파드가 없습니다.

정리하면 기본 두 전략은 이런 것을 해 주지 않습니다.

- 새 버전을 일부 비율에서 **멈춰 두고 지켜보기**
- 문제가 생겼을 때 **몇 초 안에** 옛 버전으로 돌리기
- 새 버전을 운영 트래픽에 노출하기 **전에** 클러스터 안에서 확인하기

그림의 아래 두 줄이 이 빈자리를 메우는 방식입니다. 둘 다 Deployment를 두 개 띄우고 Service가 어느 파드를 고르는지를 label로 조절하는 데서 출발합니다.

## 블루그린: Deployment 둘과 selector 전환

블루그린은 지금 운영 중인 버전(blue)과 새 버전(green)을 같은 크기로 나란히 띄워 두고 Service의 selector만 바꿔 트래픽을 한 번에 옮기는 방식입니다. Service가 label로 파드를 고른다는 성질([서비스](../kubernetes/service.md))을 그대로 씁니다.

`ingest-api`를 블루그린으로 운영하려면 Deployment를 버전 label로 나눕니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: {name: ingest-api-blue, namespace: rag}
spec:
  replicas: 4
  selector: {matchLabels: {app: ingest-api, version: blue}}     # version까지 넣어 green과 겹치지 않게
  template:
    metadata: {labels: {app: ingest-api, version: blue}}
    spec:
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261216.092613
          # envFrom, probe, volumeMounts는 기존 예제와 같다
---
# ingest-api-green: 이름, version: green, image tag만 다르다
#   image: registry.example.com/team/ingest-api:20261217.101500
---
apiVersion: v1
kind: Service
metadata: {name: ingest-api, namespace: rag}
spec:
  selector: {app: ingest-api, version: blue}   # 이 한 줄이 스위치
  ports: [{port: 18083, targetPort: 18083}]
```

배포 순서는 이렇습니다.

1. **green 띄우기**: `ingest-api-green`을 apply합니다. Service selector가 `version: blue`라 green 파드는 아직 요청을 받지 않습니다.
2. **green 확인**: green만 고르는 확인용 Service를 하나 더 둡니다. 이름은 `ingest-api-preview`, selector는 `{app: ingest-api, version: green}`입니다. `kubectl -n rag port-forward svc/ingest-api-preview 18183:18083`으로 붙어 시험 요청을 보냅니다.
3. **전환**: Service selector의 `version`을 green으로 바꿉니다.

   ```bash
   kubectl -n rag patch service ingest-api -p '{"spec":{"selector":{"version":"green"}}}'
   kubectl -n rag get endpointslices -l kubernetes.io/service-name=ingest-api   # green 파드 IP로 바뀌었는지
   ```

4. **지켜보기**: blue는 지우지 않고 그대로 둡니다. 문제가 생기면 같은 patch로 `blue`를 넣으면 되돌아갑니다. 파드가 이미 떠 있으니 몇 초면 끝납니다.
5. **정리**: 충분히 지켜본 뒤 blue의 replicas를 0으로 줄이거나 지웁니다. 다음 배포 때는 blue와 green의 역할이 바뀝니다.

patch는 selector 맵에 `version` 키만 덮어씁니다. `app: ingest-api`는 그대로 남습니다.

### 블루그린에서 따로 챙길 것

- **자원이 두 배 듭니다.** 전환 전후로 blue 4개와 green 4개, 모두 8개가 떠 있어야 합니다. 클러스터에 파드 4개분 여유가 없으면 green이 Pending에 머뭅니다.
- **진행 중인 긴 요청.** `ingest-api`는 첨부까지 동기로 받아 요청 하나가 최대 1200초(`API_TIMEOUT`) 걸립니다. selector를 바꿔도 이미 맺어진 연결은 blue 파드에 남아 있을 수 있습니다. 그래서 blue는 적어도 가장 긴 요청이 끝날 시간만큼 지우지 않고 둡니다.
- **함께 쓰는 자원.** blue와 green은 같은 `dump-storage` PVC에 덤프를 쓰고 같은 `agent-api`를 부릅니다. green이 덤프 파일 형식을 바꾸면 되돌린 뒤에도 그 파일이 남아 있습니다. 공유 볼륨과 DB에 쓰는 형식은 옛 버전도 읽을 수 있게 바꿔야 블루그린의 "즉시 되돌리기"가 실제로 됩니다.

## 카나리: replicas 비율로 나누기

카나리는 새 버전을 적은 수로 띄워 요청 일부만 받게 하고 지표가 괜찮으면 비율을 늘리는 방식입니다. 이번에는 Service selector에 버전 label을 넣지 **않습니다**. 옛 버전과 새 버전 파드가 모두 Service의 selector에 걸리게 하고 두 Deployment의 replicas 비율로 몫을 나눕니다.

`agent-api`의 새 청킹 로직을 카나리로 내보내 봅니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: {name: agent-api, namespace: rag}
spec:
  replicas: 4
  selector: {matchLabels: {app: agent-api, track: stable}}
  template:
    metadata: {labels: {app: agent-api, track: stable}}
    spec:
      containers:
        - {name: agent-api, image: registry.example.com/team/agent-api:20261210.140000}
---
apiVersion: apps/v1
kind: Deployment
metadata: {name: agent-api-canary, namespace: rag}
spec:
  replicas: 1
  selector: {matchLabels: {app: agent-api, track: canary}}
  template:
    metadata: {labels: {app: agent-api, track: canary}}
    spec:
      containers:
        - {name: agent-api, image: registry.example.com/team/agent-api:20261217.101500}
---
apiVersion: v1
kind: Service
metadata: {name: agent-api, namespace: rag}
spec:
  selector: {app: agent-api}            # track을 넣지 않아 두 Deployment의 파드를 모두 고른다
  ports: [{port: 18081, targetPort: 18081}]
```

Service 뒤에 파드가 stable 4개, canary 1개로 모두 5개입니다. 연결이 파드에 고르게 퍼진다면 canary 몫은 1 / (4 + 1) = 20%입니다. 비율을 바꾸는 것은 replicas뿐입니다.

| stable : canary | canary 몫 | 파드 수 합 |
| --- | --- | --- |
| 4 : 1 | 1/5 = 20% | 5 |
| 9 : 1 | 1/10 = 10% | 10 |
| 3 : 1 | 1/4 = 25% | 4 |
| 2 : 2 | 2/4 = 50% | 4 |

여기서 한계가 하나 보입니다. 5%를 만들려면 stable 19개, canary 1개로 파드가 20개 있어야 합니다. 비율의 눈금이 파드 수로 정해지므로 replicas가 작은 서비스에서는 거친 단계로밖에 나눌 수 없습니다.

지표가 괜찮으면 canary를 늘리고 stable을 줄여 가다가, 마지막에 stable Deployment의 이미지를 새 tag로 바꾸고 canary를 지웁니다. 순서를 바꿔 canary부터 지우면 잠깐 파드가 4개로 줄어드니 stable을 먼저 바꿉니다.

```bash
kubectl -n rag scale deployment/agent-api-canary --replicas=2      # 2/6 ≈ 33%
kubectl -n rag set image deployment/agent-api agent-api=registry.example.com/team/agent-api:20261217.101500
kubectl -n rag rollout status deployment/agent-api
kubectl -n rag delete deployment agent-api-canary
```

문제가 보이면 canary만 0으로 줄입니다. stable 4개는 손대지 않았으니 그대로 요청을 받습니다.

```bash
kubectl -n rag scale deployment/agent-api-canary --replicas=0
```

### 20%는 연결 단위의 평균입니다

"4:1이면 20%"는 Service가 요청마다 파드를 고른다고 가정한 계산입니다. 실제로 Service의 가상 IP를 처리하는 kube-proxy는 **새 연결**이 생길 때 뒤의 파드 하나를 고르고(기본 iptables 모드에서는 무작위) 그 연결로 오가는 요청은 모두 같은 파드로 갑니다. 그래서 클라이언트가 연결을 어떻게 쓰느냐에 따라 몫이 크게 달라집니다.

<DeploymentStrategiesCanaryConnections />

그림 왼쪽은 요청마다 연결을 새로 여는 클라이언트입니다. 연결 20개가 다섯 파드에 무작위로 흩어지니 canary가 받는 수는 평균 20 × 1/5 = 4개 근처에서 오르내립니다.

오른쪽은 `ingest-api`가 `agent-api`를 부르는 실제 모양에 가깝습니다. `ingest-api` 파드 2개에 gunicorn worker가 4개씩 있고 worker마다 HTTP <Term>keep-alive</Term> 연결 하나를 오래 붙잡고 다시 쓴다고 합시다. 연결은 8개뿐이고 각 연결이 처음 한 번만 파드를 고릅니다. 연결 하나가 stable로 갈 확률은 4/5이므로 8개가 모두 stable로 갈 확률은 0.8⁸ ≈ 0.17입니다. 배포 여섯 번 중 한 번꼴로 canary가 요청을 하나도 받지 못한다는 뜻입니다. 반대로 8개 중 3개가 canary에 걸리면(확률 약 0.20) canary 몫은 3/8 ≈ 38%가 됩니다.

그러니 replicas 비율은 "대략 이 정도"를 정하는 손잡이로만 씁니다. canary가 실제로 받은 몫은 지표로 따로 확인합니다. 요청 단위로 정확한 비율이 필요하면 연결 안의 요청을 하나씩 나눠 주는 L7 프록시가 있어야 합니다. 이 이야기는 뒤에서 이어집니다.

## 롤백 기준과 지표

카나리든 블루그린이든 "지켜본다"가 무엇을 보는 것인지 배포 전에 정해 둡니다. 정하지 않으면 지켜보는 동안 대시보드를 몇 번 보고 괜찮아 보여서 넘어가게 됩니다.

| 지표 | `agent-api`에서 | 되돌리는 기준의 예 |
| --- | --- | --- |
| 오류율 | 응답 5xx 비율, 색인 실패 건수 | canary가 stable보다 1%p 이상 높음 |
| 지연 | p95 응답 시간 | canary p95가 stable의 1.5배 초과 |
| 포화 | 재시작 수, OOMKilled, CPU 제한에 걸린 시간 | canary에서 재시작 1회 이상 |
| 업무 지표 | 색인된 문서 수, 덤프 파일 읽기 실패 | 시간당 색인 수가 stable 대비 10% 이상 적음 |

기준은 절대값보다 **같은 시간대 stable과의 비교**로 잡는 편이 낫습니다. 새벽에는 요청이 적어 모든 지표가 달라지기 때문입니다. 지표를 버전별로 나눠 보려면 메트릭과 로그에 `track`이나 이미지 tag가 붙어 있어야 합니다. 파드 label을 메트릭 label로 옮기는 방법은 [Prometheus와 Grafana](../ecosystem/prometheus.md)에서 다룹니다.

얼마나 오래 지켜볼지는 표본 수로 정합니다. `agent-api`가 분당 30건을 받고 canary 몫이 20%라면 canary는 분당 6건을 받습니다. 10분이면 60건이라, 실패 한 건이 1/60 ≈ 1.7%를 움직입니다. stable 오류율이 0.5%이고 canary가 2%인지를 가리려면 canary 실패가 몇 건은 쌓여야 합니다. 2%에서 5건이 나오려면 5 / 0.02 = 250건이 필요하고 분당 6건이면 약 42분입니다. 요청이 적은 서비스일수록 오래 지켜보거나 canary 몫을 키워야 판단할 수 있습니다.

되돌리는 방법과 걸리는 시간도 전략마다 다릅니다.

| 전략 | 되돌리기 | 걸리는 시간 |
| --- | --- | --- |
| RollingUpdate | `kubectl rollout undo` | 롤링 업데이트 한 번만큼 |
| 블루그린 | Service selector를 blue로 patch | 몇 초 (blue가 살아 있을 때) |
| 카나리 | canary replicas를 0으로 | 몇 초 |

## 서비스 메시와 Argo Rollouts로 넘어가는 이유

기본 객체만으로 하는 카나리에는 앞에서 본 문제가 남습니다.

1. **비율이 거칩니다.** 5%를 만들려면 파드 20개가 필요하고, 비율을 바꾸면 파드 수도 바뀝니다.
2. **비율이 정확하지 않습니다.** kube-proxy는 연결 단위로 나누므로 keep-alive 클라이언트 앞에서는 0%도 38%도 될 수 있습니다.
3. **"이 요청은 canary로" 같은 규칙을 쓸 수 없습니다.** 특정 header를 단 사내 테스트 요청만 새 버전으로 보내는 일은 Service로는 못 합니다.
4. **모든 단계를 사람이 합니다.** scale, 지표 확인, 다음 단계, 되돌리기를 손으로 하다 보면 새벽 배포에서 한 단계를 빠뜨립니다.

1~3은 요청을 하나씩 읽고 나눠 주는 L7 프록시가 있으면 풀립니다. Gateway API의 HTTPRoute는 `weight: 90`, `weight: 10`처럼 backend Service마다 가중치를 줄 수 있어서 replicas와 상관없이 비율을 정합니다. [Ingress와 Gateway API](../cluster/ingress-gateway.md)에서 다룹니다. [Istio](../ecosystem/istio.md) 같은 <Term>서비스 메시</Term>는 클러스터 안의 서비스끼리 부르는 연결에도 이 일을 합니다. `ingest-api`가 `agent-api`를 부르는 요청도 요청 단위로 90:10을 나누고 header로 고를 수 있습니다.

4는 배포 단계를 객체로 적어 두고 컨트롤러가 진행하게 하면 풀립니다. [Argo Rollouts](../ecosystem/argo-rollouts.md)는 Deployment 대신 `Rollout`이라는 커스텀 리소스를 쓰고 그 안에 단계를 적습니다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: {name: agent-api, namespace: rag}
spec:
  replicas: 4
  strategy:
    canary:
      steps:
        - setWeight: 20          # 20%로 보내고
        - pause: {duration: 45m} # 45분 지켜본 뒤
        - setWeight: 50
        - pause: {}              # 사람이 promote할 때까지 대기
  # selector, template은 Deployment와 같다
```

트래픽 라우터(Istio, Gateway API 등)와 연결하지 않으면 Argo Rollouts도 replicas 비율로 최대한 맞추는 것이 전부입니다. 연결하면 `setWeight`가 프록시의 가중치로 바뀌어 요청 단위로 나뉩니다. 여기에 Prometheus 쿼리로 판정하는 분석 단계를 붙이면 앞 절의 롤백 기준을 컨트롤러가 직접 보고 자동으로 되돌립니다. 이렇게 지표를 보며 단계적으로 넓혀 가는 방식을 <Term>점진적 배포</Term>라고 부릅니다. 2026년 12월 기준 Argo Rollouts 최신 릴리스는 v1.11.0입니다. 두 도구 모두 CKA·CKAD 시험 범위가 아니고 실무 도구입니다.

언제 넘어가는지 판단 기준을 하나 두면 이렇습니다. 배포가 한 달에 몇 번이고 replicas가 4~10개 수준이면 이 페이지의 수동 카나리로 충분합니다. 하루에도 여러 번 배포하거나, 클러스터 안 서비스끼리의 호출을 나눠야 하거나, 5% 같은 작은 비율이 필요하면 도구를 들입니다.

## 시험에서는

CKAD 범위의 "Application Deployment" 영역(20%)에 "쿠버네티스 기본 객체로 흔한 배포 전략(블루그린, 카나리 등)을 구현"이 들어 있습니다(2026년 12월 기준 커리큘럼 v1.37). 서비스 메시나 Argo Rollouts는 쓰지 않고 Deployment, Service, label만으로 풉니다. 자주 나오는 형태는 이렇습니다.

- 기존 Deployment `agent-api`(replicas 4)가 있고, 새 이미지로 Deployment를 하나 더 만들어 Service `agent-api`로 가는 요청 약 20%가 새 버전으로 가게 하라. 전체 파드 수는 5개 이하.
- 블루 Deployment와 Service가 있다. 그린 Deployment를 만들고 Service를 그린으로 전환하라.

카나리 과제를 빠르게 푸는 순서는 이렇습니다.

```bash
k -n rag get deploy agent-api -o yaml > canary.yaml   # 기존 것을 복사해 시작
k -n rag get svc agent-api -o jsonpath='{.spec.selector}'   # Service가 무엇으로 고르는지 먼저 확인
# canary.yaml에서: name을 agent-api-canary로, replicas 1, image 새 tag,
#   selector와 template label에 Service selector의 label을 그대로 두고 구분용 label 하나 추가
#   status, uid, resourceVersion, creationTimestamp 줄은 지운다
k apply -f canary.yaml
k -n rag get endpointslices -l kubernetes.io/service-name=agent-api   # 파드 5개 IP가 다 보이는지
```

시험에서 자주 틀리는 지점입니다.

- **`kubectl create deployment`가 붙이는 label**: `kubectl create deployment agent-api-canary --image=...`는 label을 `app: agent-api-canary`로 붙입니다. Service selector `app: agent-api`에 걸리지 않아 canary가 요청을 0% 받습니다. 명령형으로 만들었다면 `--dry-run=client -o yaml`로 받아 label을 고친 뒤 apply합니다.
- **selector가 겹침**: stable과 canary Deployment의 selector가 둘 다 `app: agent-api`뿐이면 서로의 파드를 자기 것으로 셀 수 있습니다. 공식 문서도 컨트롤러끼리 selector를 겹치지 말라고 경고합니다. 각 Deployment selector에는 구분용 label(`track`)을 넣고 Service selector에서만 뺍니다.
- **template이 아니라 metadata에만 label을 넣음**: Deployment 자신의 `metadata.labels`는 파드에 붙지 않습니다. Service가 보는 것은 `spec.template.metadata.labels`입니다.
- **파드 수 제한**: "전체 5개 이하"라면 stable을 4로 두고 canary 1, 또는 stable 3과 canary 1 등 문제가 말한 비율과 합을 둘 다 맞춥니다.
- **블루그린에서 selector 전환을 edit로 하다 들여쓰기를 깨뜨림**: `kubectl patch`나 `kubectl set selector`가 더 안전합니다. `set selector`는 selector 전체를 바꾸니 `app=ingest-api,version=green`처럼 모든 키를 적습니다.

## 흔한 실수

- **기존 Deployment를 둔 채 블루그린을 시작함**: 예제의 `ingest-api` Deployment는 selector가 `app: ingest-api` 하나입니다. 그대로 두고 `ingest-api-blue`와 `-green`을 만들면 옛 Deployment의 selector에 새 파드가 모두 걸립니다. selector는 만든 뒤 바꿀 수 없으므로, blue를 먼저 띄워 Ready를 확인한 뒤 옛 Deployment를 지웁니다.
- **readiness probe 없이 블루그린 전환**: green 파드가 Running이라도 앱이 아직 설정을 읽는 중이면 전환 직후 요청이 실패합니다. 전환 전에 `kubectl -n rag rollout status deployment/ingest-api-green`으로 모두 Ready인지 봅니다.
- **카나리 지표를 버전별로 나누지 않음**: 전체 오류율만 보면 canary 몫 20%의 오류가 5분의 1로 희석됩니다. stable 0.5%, canary 5%여도 전체는 0.8 × 0.5 + 0.2 × 5 = 1.4%라 "조금 올랐네"로 보입니다.
- **canary 이미지 tag를 재사용**: `latest`나 같은 tag를 다시 쓰면 노드에 남은 옛 이미지로 canary가 떠서 새 버전을 시험한 줄 알았는데 옛 버전을 본 것이 됩니다. 날짜 tag를 매번 새로 붙입니다.

## 정리

1. 기본 전략 둘의 빈자리
   - RollingUpdate는 일부 비율에서 멈춰 지켜볼 수 없고, undo도 롤링 업데이트 한 번만큼 걸림
   - Recreate는 버전이 섞이지 않는 대신 바꾸는 동안 끊김
2. 블루그린 = Deployment 둘 + Service selector 전환
   - 전환과 되돌리기가 몇 초. 대신 파드가 두 배 필요
   - 긴 요청, 공유 볼륨, 데이터 형식이 옛 버전과 맞아야 실제로 되돌릴 수 있음
3. 카나리 = 같은 label을 가진 Deployment 둘 + replicas 비율
   - 4:1이면 약 20%. 비율 눈금은 파드 수로 정해짐
   - kube-proxy가 연결 단위로 고르므로 keep-alive 클라이언트 앞에서는 크게 어긋남
4. 롤백 기준은 배포 전에 지표와 숫자로 정함
   - stable과 같은 시간대 비교, 버전별로 나눈 지표, 판단에 필요한 표본 수
5. 정확한 비율, header 기반 선택, 자동 진행·자동 롤백이 필요하면 Gateway API 가중치, 서비스 메시, Argo Rollouts로 넘어감(시험 범위 밖)
6. 시험에서는 `create deployment`의 자동 label, 겹치는 selector, template label을 확인

## 퀴즈

<Quiz items={[
  {ask: 'Service agent-api(selector app: agent-api) 뒤에 stable Deployment가 replicas 6으로 떠 있습니다. canary를 추가해 요청 약 25%가 새 버전으로 가게 하려면 canary replicas는 몇 개입니까? stable은 그대로 둡니다.', opts: ['1개', '2개', '3개'], ans: 1, why: 'canary 몫은 canary / (stable + canary)입니다. 2 / (6 + 2) = 25%입니다. 1개면 1/7 ≈ 14%, 3개면 3/9 ≈ 33%입니다. 이 값은 연결이 파드에 고르게 퍼진다는 가정 아래의 평균입니다.'},
  {ask: 'stable 4개, canary 1개인데 canary 파드 로그에 요청이 하나도 찍히지 않습니다. 호출하는 쪽은 worker 8개가 각자 keep-alive 연결 하나를 계속 다시 씁니다. 가장 그럴듯한 설명은?', opts: ['Service는 새 파드에 요청을 보내기 전에 한 시간을 기다린다', '연결 8개가 처음 생길 때 모두 stable 파드를 골랐고, 그 연결이 끊기지 않아 계속 stable로 간다', 'canary 비율은 replicas가 아니라 이미지 크기로 정해진다'], ans: 1, why: 'kube-proxy는 새 연결이 생길 때 파드를 고르고 그 연결 안의 요청은 같은 파드로 갑니다. 연결 하나가 stable로 갈 확률이 4/5이면 8개가 모두 stable로 갈 확률은 0.8⁸ ≈ 17%입니다. 연결을 다시 맺게 하거나 요청 단위로 나누는 L7 프록시를 써야 합니다.'},
  {ask: 'agent-api가 분당 10건을 받고 canary 몫은 10%입니다. canary 오류율이 2%인지 가리려고 canary 실패가 4건쯤 쌓일 때까지 보려 합니다. 대략 얼마나 지켜봐야 합니까?', opts: ['약 20분', '약 3시간 20분', '약 2분'], ans: 1, why: 'canary는 분당 10 × 0.1 = 1건을 받습니다. 2% 오류율에서 4건이 나오려면 4 / 0.02 = 200건이 필요하니 200분, 약 3시간 20분입니다. 요청이 적은 서비스는 canary 몫을 키우거나 더 오래 봐야 합니다.'},
]} />

## 영상으로 보기

- [[따배쿠] 9-4. kubernetes Canary Deployment](https://www.youtube.com/watch?v=u588KXtBoKU): TTABAE-LEARN, 약 18분

<details>
<summary>더 깊이: 연결 단위 분배의 확률, 블루그린 전환의 세부, pause의 쓰임, 참고한 공식 문서</summary>

**연결 수와 canary 몫의 분포**: 연결 n개가 각자 확률 p로 canary를 고르면 canary가 받는 연결 수는 이항분포 B(n, p)를 따릅니다. n = 8, p = 0.2이면 0개 0.168, 1개 0.336, 2개 0.294, 3개 이상 0.203입니다. 평균은 np = 1.6개(20%)지만 표준편차가 √(np(1−p)) ≈ 1.13개라 몫이 0%에서 40% 가까이 흔들립니다. n이 1000이면 표준편차가 약 12.6개(1.3%p)로 줄어 20%에 가까워집니다. 연결을 짧게 쓰는 클라이언트가 많을수록 replicas 비율이 잘 맞는 이유입니다.

**연결을 다시 맺게 하는 방법**: 클라이언트 쪽 연결 풀에 최대 수명(예: 몇 분마다 연결을 닫음)을 두면 새 연결이 생길 때마다 파드를 다시 고르므로 시간이 지나며 비율이 평균에 가까워집니다. 서버 쪽에서 keep-alive 요청 수에 상한을 두는 방법도 있습니다. 다만 둘 다 근사일 뿐 요청 단위의 정확한 비율은 아닙니다.

**sessionAffinity**: Service에 `sessionAffinity: ClientIP`를 두면 같은 클라이언트 IP는 정해진 시간 동안 같은 파드로 갑니다. 카나리 비율을 더 거칠게 만들 수 있으니 카나리 대상 Service에서는 설정을 확인합니다.

**블루그린 전환과 EndpointSlice**: selector를 바꾸면 EndpointSlice 컨트롤러가 green 파드로 목록을 바꾸고 각 노드의 kube-proxy가 이를 받아 규칙을 고칩니다. 노드마다 반영 시각이 조금씩 달라 아주 짧은 순간 두 버전이 함께 응답할 수 있습니다.

**rollout pause의 쓰임**: `kubectl rollout pause`는 공식 문서 설명대로 여러 변경을 한 번의 rollout으로 묶으려고 쓰는 기능입니다. 멈춘 동안에는 template 변경이 새 rollout을 만들지 않고 진행 기한도 검사하지 않으며 undo도 할 수 없습니다. 비율을 정해 멈추는 카나리 도구로 쓰기에는 맞지 않습니다.

**StatefulSet 카나리**: StatefulSet은 `updateStrategy.rollingUpdate.partition`으로 번호가 큰 파드만 먼저 바꿀 수 있습니다. 벡터 DB `vector-db` 같은 상태 있는 앱의 카나리는 데이터 호환을 따로 따져야 해서 코어 쿠버네티스 범위를 넘습니다. → [DaemonSet과 StatefulSet](./daemonset-statefulset.md)

참고한 공식 문서 (2026년 12월 확인)

- 워크로드 관리, 카나리 배포 절: https://kubernetes.io/docs/concepts/workloads/management/
- 카나리 배포 튜토리얼(replicas 비율, HTTPRoute 가중치, 자동화 도구): https://kubernetes.io/docs/tutorials/stateless-application/canary-deployment/
- Deployment(겹치는 selector 경고, pause와 resume): https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- Service의 가상 IP와 kube-proxy 모드: https://kubernetes.io/docs/reference/networking/virtual-ips/
- kubectl 빠른 참조(set image, scale, patch): https://kubernetes.io/docs/reference/kubectl/quick-reference/
- CKAD 커리큘럼 v1.37: https://github.com/cncf/curriculum
- Argo Rollouts 카나리 전략(v1.11.0): https://argo-rollouts.readthedocs.io/en/stable/features/canary/

</details>
