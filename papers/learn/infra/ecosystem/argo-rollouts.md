---
title: 아르고 롤아웃 (Argo Rollouts)
sidebar_position: 4
sidebar_custom_props:
  short: Argo Rollouts
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ArgoRolloutsRollingLimit from '@site/src/components/viz/infra/eco/ArgoRolloutsRollingLimit';
import ArgoRolloutsCanarySteps from '@site/src/components/viz/infra/eco/ArgoRolloutsCanarySteps';
import Term from '@site/src/components/Term';

<Term>Argo Rollouts</Term>는 Deployment 대신 쓰는 <Term>Rollout</Term>이라는 객체와 그것을 처리하는 컨트롤러입니다. 새 버전을 일부 요청에만 먼저 보내 보는 canary, 새 버전을 옆에 다 띄워 두고 한 번에 넘기는 blue-green을 단계별로 적을 수 있고 단계 사이에 Prometheus 지표를 재서 나쁘면 스스로 되돌립니다. 이렇게 지표를 보며 조금씩 넓혀 가는 배포를 <Term>progressive delivery</Term>라고 부릅니다. 예제에서는 `ingest-api` Deployment를 Rollout으로 바꿔, 새 이미지가 요청을 실제로 잘 처리하는지 확인하면서 배포합니다.

이런 상황에서 쓰입니다.

- **새 버전을 조금만 먼저**: 요청의 10%만 새 버전으로 보내고 5분 지켜본 뒤 넓힙니다.
- **지표로 자동 판정**: 새 버전의 5xx 비율이 기준을 넘으면 사람이 보기 전에 되돌립니다.
- **한 번에 전환**: 새 버전을 미리보기 주소로 확인한 뒤, 운영 Service를 한 번에 새 버전으로 넘깁니다.
- **정확한 비율**: Istio나 Gateway API와 붙여 파드 수와 상관없이 요청 5%만 새 버전으로 보냅니다.

Argo Rollouts는 CKA·CKAD 시험 범위가 아닙니다. 다만 CKAD에는 "쿠버네티스 기본 객체로 blue/green이나 canary를 구현하기"가 있어서 끝에 따로 정리했습니다. 이 페이지는 2026년 12월 기준 Argo Rollouts v1.11.0으로 확인했습니다.

## 한계

[파드와 디플로이먼트](../kubernetes/pod-deployment.md)의 롤링 업데이트는 옛 파드를 새 파드로 조금씩 바꿉니다. 조절할 수 있는 것은 `maxSurge`와 `maxUnavailable`, 즉 속도뿐입니다. 다음 단계로 넘어갈지는 새 파드가 Ready인지로만 정하고 Ready는 readiness probe가 판단합니다. 예제의 readiness probe는 `/health`에 200이 오는지만 봅니다.

새 `ingest-api` 이미지에 `config.xml`의 특정 항목을 잘못 읽는 버그가 있어, `/health`는 정상인데 실제 수신 요청의 약 4%가 500으로 실패한다고 합시다. replicas 10인 Deployment에 이 이미지를 배포하면 아래 그림의 빨간 선처럼 됩니다.

<ArgoRolloutsRollingLimit />

새 파드는 모두 Ready가 되므로 Deployment는 멈출 이유가 없습니다. 1분마다 새 파드 비율이 30%, 60%, 90%로 늘고 4분 만에 100%가 됩니다. 사용자가 받는 오류율도 비율 × 4%로 따라 올라 1.2%, 2.4%, 3.6%를 거쳐 4%에서 멈춥니다. 오류 알림을 본 사람이 `kubectl rollout undo`를 할 때까지 모든 요청의 4%가 실패합니다.

Deployment로는 이 상황을 막기 어려운 이유가 셋 있습니다.

- **지표를 볼 곳이 없습니다.** "5xx가 1%를 넘으면 멈춤" 같은 조건을 적을 필드가 없습니다. readiness probe에 넣을 수도 없습니다. 파드 하나가 자기 오류율을 알기 어렵고 readiness가 실패하면 그 파드가 요청에서 빠질 뿐 배포가 되돌아가지 않습니다.
- **멈춰 둘 수 없습니다.** "10%만 바꾸고 30분 지켜보기"를 하려면 사람이 `kubectl rollout pause`를 제때 쳐야 합니다.
- **비율이 파드 수에 묶입니다.** Service는 Ready 파드에 요청을 고르게 나누므로 요청 비율은 파드 비율과 같습니다. replicas 4에서는 25%보다 작게 나눌 수 없습니다.

그림의 파란 선이 같은 이미지를 Argo Rollouts canary로 배포한 경우입니다. 새 버전을 10%에만 두고 성공률을 재다가 기준에 못 미치자 스스로 되돌립니다. 그동안 사용자가 받은 오류율은 0.4%입니다.

## Rollout: Deployment에 단계를 더한 객체

설치는 컨트롤러와 CRD를 올리고 따로 kubectl 플러그인을 깝니다.

```bash
kubectl create namespace argo-rollouts
kubectl apply -n argo-rollouts -f https://github.com/argoproj/argo-rollouts/releases/download/v1.11.0/install.yaml
brew install argoproj/tap/kubectl-argo-rollouts     # kubectl argo rollouts 플러그인
```

Rollout은 Deployment와 거의 같습니다. `apiVersion`과 `kind`가 다르고 `strategy` 자리에 `canary`나 `blueGreen`을 적습니다. `replicas`, `selector`, `template`은 Deployment에서 그대로 옮깁니다.

```yaml
apiVersion: argoproj.io/v1alpha1        # Deployment는 apps/v1
kind: Rollout                            # Deployment는 Deployment
metadata: {name: ingest-api, namespace: rag}
spec:
  replicas: 10
  revisionHistoryLimit: 3
  selector: {matchLabels: {app: ingest-api}}
  template:                              # Deployment의 template과 같다
    metadata: {labels: {app: ingest-api}}
    spec:
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261217.101500
          ports: [{containerPort: 18083}]
          readinessProbe: {httpGet: {path: /health, port: 18083}, periodSeconds: 10}
          # envFrom, volumeMounts 등은 예제 Deployment와 같다
  strategy:
    canary:
      steps:
        - setWeight: 10
        - pause: {duration: 5m}
        - analysis:
            templates: [{templateName: ingest-success-rate}]
            args:
              - name: canary-hash
                valueFrom: {podTemplateHashValue: Latest}
        - setWeight: 50
        - pause: {}
```

Rollout도 template마다 ReplicaSet을 만들고 파드는 ReplicaSet이 만듭니다. 지금 요청을 받는 옛 버전 ReplicaSet을 stable, 새로 시험하는 ReplicaSet을 canary라고 부릅니다. Service `ingest-api`는 손대지 않아도 됩니다. selector `app: ingest-api`가 두 ReplicaSet의 파드를 모두 고르므로, 요청은 파드 수 비율대로 나뉩니다.

## canary steps

`steps`는 위에서부터 차례로 실행되는 배포 계획입니다. 쓰는 단계는 셋입니다.

- **setWeight**: 새 버전으로 보낼 요청 비율(%)입니다. traffic router가 없으면 파드 수로 맞춥니다.
- **pause**: 멈춥니다. `duration`이 있으면 그만큼 기다렸다 넘어가고 `pause: {}`처럼 비워 두면 사람이 `kubectl argo rollouts promote`를 할 때까지 무기한 기다립니다.
- **analysis**: 지표를 재는 단계입니다. 성공하면 넘어가고 실패하면 Rollout 전체를 되돌립니다. 다음 절에서 다룹니다.

image tag를 바꾼 뒤 위 steps가 어떻게 흘러가는지 아래 그림에서 한 단계씩 넘겨 볼 수 있습니다.

<ArgoRolloutsCanarySteps />

"새 버전이 정상일 때"를 따라가면 이렇습니다.

1. **setWeight: 10**: canary ReplicaSet이 생기고 새 파드 1개가 뜹니다. traffic router가 없으므로 replicas 10의 10%인 1개가 canary, stable은 9개로 줄어 요청의 약 10%가 새 버전으로 갑니다.
2. **pause 5분**: 그대로 둡니다. Rollout 상태는 `Paused`입니다.
3. **analysis**: 1분 간격으로 성공률을 세 번 잽니다. 0.996, 0.995, 0.997 모두 기준 0.99 이상이라 성공입니다.
4. **setWeight: 50**: canary 5개, stable 5개가 됩니다.
5. **pause: {}**: 사람이 대시보드를 보고 `promote`할 때까지 멈춥니다.
6. **promote 뒤**: 남은 단계가 없으므로 canary를 10개로 늘리고 새 ReplicaSet을 stable로 삼고 옛 ReplicaSet을 0개로 줄입니다.

"새 버전 오류율이 높을 때"로 바꾸면 3번에서 측정값이 0.97, 0.96으로 나옵니다. 실패가 2번이 되는 순간 분석이 실패하고 Rollout은 abort됩니다. canary 파드를 내리고 stable을 다시 10개로 늘려 모든 요청이 옛 버전으로 돌아갑니다. Rollout 상태는 `Degraded`로 남습니다. template에는 여전히 새 tag가 적혀 있으므로 그대로 두면 같은 tag로는 다시 진행하지 않습니다. 고친 이미지를 새 tag로 배포하거나, git의 tag를 되돌리거나, 같은 tag로 다시 시도하려면 `kubectl argo rollouts retry rollout ingest-api`를 씁니다.

파드 수로 비율을 맞출 때 나누어떨어지지 않으면, 원하는 비율에 가장 가까운 정수 조합을 고르고 똑같이 가까우면 올림합니다. replicas 10에서 `setWeight: 41`이면 canary 4개, stable 6개입니다. 정확한 비율이 필요하면 뒤에서 다룰 traffic router를 붙입니다.

## AnalysisTemplate: 지표로 판정하기

analysis 단계가 재는 방법은 <Term>AnalysisTemplate</Term>에 적습니다. 단계가 실행될 때마다 이 틀로 <Term>AnalysisRun</Term>이라는 실행 기록이 하나씩 생깁니다. Job 틀과 Job의 관계와 비슷합니다.

`ingest-api`가 Python `prometheus_client`로 `http_requests_total{code="200"}` 같은 요청 수 지표를 내보내고 Prometheus가 파드 label `rollouts-pod-template-hash`를 지표 label로 옮겨 수집한다고 합시다. 지표를 내보내고 수집하는 방법은 [Prometheus와 Grafana](./prometheus.md)에서 다룹니다. canary 파드의 성공률을 재는 틀은 이렇습니다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: {name: ingest-success-rate, namespace: rag}
spec:
  args:
    - name: canary-hash                  # Rollout이 새 ReplicaSet의 hash를 넘겨준다
  metrics:
    - name: success-rate
      interval: 1m                       # 1분마다 잰다
      count: 3                           # 세 번 잰다
      successCondition: result[0] >= 0.99
      failureLimit: 1                    # 실패가 1번을 "넘으면" Failed
      provider:
        prometheus:
          address: http://prometheus.monitoring:9090
          query: |
            sum(rate(http_requests_total{namespace="rag", app="ingest-api",
                rollouts_pod_template_hash="{{args.canary-hash}}", code!~"5.."}[2m]))
            /
            sum(rate(http_requests_total{namespace="rag", app="ingest-api",
                rollouts_pod_template_hash="{{args.canary-hash}}"}[2m]))
```

Rollout 쪽에서 `valueFrom: {podTemplateHashValue: Latest}`로 넘긴 값이 새 ReplicaSet의 hash라서, 쿼리는 canary 파드가 받은 요청만 셉니다. 전체 요청으로 재면 stable 90%에 희석되어 새 버전의 문제가 잘 보이지 않습니다. 그림의 경우 canary만 재면 성공률 0.96이지만 전체로 재면 1 − 0.004 = 0.996이라 기준을 통과해 버립니다.

판정은 측정마다 내립니다. 1분째에 `result[0]`이 0.97이면 0.99에 못 미치므로 실패 1번입니다. `failureLimit: 1`은 실패를 1번까지 봐준다는 뜻이라 아직 계속 잽니다. 2분째에 0.96이면 실패 2번이 되어 1을 넘었으므로 3분째를 기다리지 않고 AnalysisRun이 `Failed`로 끝납니다. 세 번 모두 통과하면 `Successful`입니다. 기본값은 `failureLimit: 0`이라 한 번만 실패해도 `Failed`입니다.

결과는 셋 중 하나이고 Rollout은 그에 따라 움직입니다.

| AnalysisRun 결과 | Rollout |
|---|---|
| Successful | 다음 단계로 넘어감 |
| Failed | abort. canary를 내리고 stable로 되돌림 |
| Inconclusive | 지금 단계에서 멈춤. 사람이 promote나 abort를 고름 |

Inconclusive는 성공 조건과 실패 조건(`failureCondition`)을 모두 적었는데 어느 쪽도 맞지 않을 때 나옵니다. 예를 들어 0.99 이상이면 성공, 0.95 미만이면 실패로 적고 0.97이 나오면 사람에게 맡기는 식입니다. Prometheus에 연결이 안 되는 등 측정 자체가 오류이면 연속 4번(`consecutiveErrorLimit` 기본값)까지는 다시 시도하고 그보다 많아지면 분석이 오류로 끝나 Rollout이 abort됩니다.

### 요청이 적은 서비스에서 주의할 점

`ingest-api`에 들어오는 요청이 초당 2건이라고 합시다. canary가 10%를 받으면 초당 0.2건, 2분 창(`[2m]`)에 24건입니다. 이 중 1건만 우연히 실패해도 성공률은 23 / 24 ≈ 0.958로 0.99 기준에 걸립니다. 버그가 없어도 운 나쁜 측정 두 번이면 배포가 되돌아갑니다. 반대로 정말 4%가 실패하는 버그도 24건 중 1건, 0건으로 들쭉날쭉하게 보입니다.

이럴 때는 숫자를 키웁니다. 창을 10분(`[10m]`)으로 늘리면 120건이라 1건 실패는 0.992로 기준을 통과하고 4% 버그는 약 5건 실패로 0.96 근처에 모입니다. canary 비율을 30%로 올려 표본을 늘리거나, 요청 수가 일정 수 이상일 때만 판정하도록 조건을 더하는 방법도 있습니다. 요청이 0건이면 0 나누기 0이 되어 값이 나오지 않으므로, 밤처럼 요청이 없는 시간의 배포에서 분석이 실패하거나 오류로 끝날 수 있다는 점도 알아 둡니다.

### 단계 분석과 배경 분석

위처럼 steps 안에 넣은 분석은 그 자리에서 끝날 때까지 기다리는 단계 분석입니다. `strategy.canary.analysis`에 적으면 배경 분석이 되어, steps가 진행되는 내내 옆에서 계속 잽니다. 배경 분석은 `count`를 비우면 Rollout이 끝날 때까지 돌고 실패하면 어느 단계에 있든 abort합니다. "배포 전 과정 동안 5xx 1% 초과 금지"는 배경 분석, "50%로 넓히기 전에 확인"은 단계 분석이 맞습니다.

여러 namespace에서 같은 틀을 쓰려면 클러스터 범위의 `ClusterAnalysisTemplate`을 만들고 Rollout에서 `clusterScope: true`로 가리킵니다.

## blue-green

<Term>blue-green 배포</Term>는 비율을 나누지 않습니다. 새 버전 파드를 옛 버전과 같은 수만큼 옆에 다 띄워 두고 확인이 끝나면 운영 Service가 가리키는 대상을 한 번에 바꿉니다. 바꾼 뒤 문제가 있으면 Service를 다시 옛 쪽으로 돌리면 되니 되돌리기가 빠릅니다.

색인을 맡는 `agent-api`(replicas 3)에 써 봅시다. `ingest-api`는 `http://agent-api:18081`로 부르므로 Service `agent-api`가 운영용(active)이고 확인용 Service `agent-api-preview`를 하나 더 만듭니다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: {name: agent-api, namespace: rag}
spec:
  replicas: 3
  selector: {matchLabels: {app: agent-api}}
  template: {}                           # agent-api Deployment의 template을 그대로
  strategy:
    blueGreen:
      activeService: agent-api            # 운영 요청이 가는 Service
      previewService: agent-api-preview   # 새 버전 확인용 Service
      autoPromotionEnabled: false         # 사람이 promote할 때까지 전환하지 않는다 (기본 true)
      prePromotionAnalysis:
        templates: [{templateName: agent-smoke-test}]
      scaleDownDelaySeconds: 30           # 전환 뒤 옛 파드를 30초 남겨 둔다 (기본 30)
```

두 Service의 selector는 둘 다 `app: agent-api`로 만들어 두면 됩니다. 컨트롤러가 selector에 `rollouts-pod-template-hash`를 덧붙여 각 Service가 어느 ReplicaSet을 가리킬지 정합니다. 새 tag를 배포하면 이렇게 흘러갑니다.

1. 새 ReplicaSet이 생기고 `agent-api-preview`가 새 ReplicaSet을 가리킵니다. `agent-api`는 여전히 옛 ReplicaSet입니다.
2. 새 ReplicaSet이 3개로 뜹니다. 이 동안 파드는 옛 3 + 새 3 = 6개입니다. `previewReplicaCount: 1`을 주면 미리보기 동안은 새 파드를 1개만 띄워 4개로 줄일 수 있습니다.
3. 새 파드가 모두 준비되면 `prePromotionAnalysis`를 돌립니다. 보통 미리보기 Service에 요청을 넣어 보는 분석을 둡니다. 실패하면 전환하지 않고 abort합니다.
4. `autoPromotionEnabled: false`라 여기서 멈춥니다. 사람이 `kubectl -n rag port-forward svc/agent-api-preview 18181:18081`로 직접 불러 보고 `kubectl argo rollouts promote agent-api`를 합니다.
5. `agent-api` Service의 selector가 새 ReplicaSet hash로 바뀝니다. 이 순간부터 운영 요청이 새 버전으로 갑니다.
6. `scaleDownDelaySeconds` 30초가 지나면 옛 ReplicaSet을 0개로 줄입니다.

6번에서 주의할 숫자가 있습니다. Service가 바뀌어도 이미 옛 파드에 들어가 처리 중인 요청은 옛 파드에서 끝나야 합니다. 예제처럼 요청 하나가 첨부 다운로드까지 동기로 처리해 최대 1200초(`API_TIMEOUT`)가 걸린다면, 30초 뒤 옛 파드를 내리는 순간 그 요청이 끊깁니다. 파드 종료 유예 시간(`terminationGracePeriodSeconds`, 기본 30초)도 같이 걸립니다. 긴 요청을 받는 서비스는 `scaleDownDelaySeconds`를 가장 긴 요청보다 길게(예: 1300) 잡거나, 요청을 짧게 끊고 뒤 작업을 비동기로 돌리는 쪽으로 앱을 고칩니다.

canary와 blue-green 중 고르는 기준은 대략 이렇습니다. 비용 면에서 blue-green은 잠시 파드가 두 배 필요하고 canary는 거의 늘지 않습니다. 위험 면에서 canary는 처음에 일부 사용자만 영향을 받지만 blue-green은 전환 순간 모든 사용자가 새 버전으로 갑니다. 두 버전이 동시에 요청을 받으면 안 되는 경우, 예를 들어 덤프 파일 형식이 바뀌어 옛 `agent-api`가 새 형식을 못 읽는다면 canary는 쓸 수 없고 blue-green이 맞습니다.

## traffic router로 정확한 비율 맞추기

traffic router를 붙이면 요청 비율을 파드 수가 아니라 네트워크 계층에서 나눕니다. canary 파드가 1개뿐이어도 요청의 5%만 보낼 수 있고 stable은 10개 그대로 둘 수 있습니다. Argo Rollouts는 Istio, Gateway API(플러그인), AWS ALB, NGINX Ingress, Traefik 등을 지원합니다.

**Gateway API**: 새로 구성하는 클러스터라면 이쪽이 표준 방향입니다. Ingress NGINX 프로젝트가 은퇴해 업계가 Gateway API로 옮겨 가는 중이기 때문입니다([Ingress와 Gateway API](../cluster/ingress-gateway.md) 참고). Argo Rollouts 본체가 아니라 플러그인(`argoproj-labs/gatewayAPI`, 2026년 12월 기준 v0.18.0)으로 붙입니다. 먼저 컨트롤러 설정에 플러그인을 등록합니다.

```yaml
apiVersion: v1
kind: ConfigMap
metadata: {name: argo-rollouts-config, namespace: argo-rollouts}
data:
  trafficRouterPlugins: |-
    - name: "argoproj-labs/gatewayAPI"
      location: "https://github.com/argoproj-labs/rollouts-plugin-trafficrouter-gatewayapi/releases/download/v0.18.0/gatewayapi-plugin-linux-amd64"
```

그다음 stable용과 canary용 Service를 하나씩 만들고 HTTPRoute가 두 Service를 backend로 갖게 한 뒤 Rollout에 연결합니다.

```yaml
  strategy:
    canary:
      stableService: ingest-api-stable
      canaryService: ingest-api-canary
      trafficRouting:
        plugins:
          argoproj-labs/gatewayAPI:
            httpRoute: ingest-api          # 이 HTTPRoute의 backendRefs weight를 바꾼다
            namespace: rag
      steps:
        - setWeight: 5
        - pause: {duration: 10m}
        - setWeight: 25
        - pause: {}
```

`setWeight: 5`가 되면 컨트롤러가 HTTPRoute의 두 backend weight를 95와 5로 고칩니다. 플러그인은 HTTPRoute를 고쳐야 하므로 `gateway.networking.k8s.io` 그룹의 `httproutes`에 `get`, `update`, `patch` 권한을 Argo Rollouts 서비스 계정에 줍니다.

**Istio**: VirtualService의 route weight를 고칩니다. Istio를 이미 쓰는 클러스터라면 이쪽이 자연스럽습니다. 서비스 메시는 [Istio와 서비스 메시](./istio.md)에서 다룹니다.

```yaml
      trafficRouting:
        istio:
          virtualService:
            name: ingest-api
            routes: [primary]               # VirtualService의 http route 이름
```

traffic router가 있으면 파드 수도 따로 다룰 수 있습니다. 기본으로는 canary 진행 중에도 stable을 100% 그대로 두어 언제든 즉시 되돌릴 수 있습니다. `dynamicStableScale: true`를 주면 요청이 옮겨 가는 만큼 stable을 줄여 자원을 아낍니다. `setCanaryScale` 단계로 "요청은 0%인데 canary 파드는 2개 미리 띄우기"처럼 비율과 파드 수를 떼어 놓을 수도 있습니다.

## 기존 Deployment에서 옮기기

운영 중인 `ingest-api` Deployment를 지우고 Rollout을 새로 만들면, 그사이 파드가 없는 순간이 생깁니다. 두 가지 길이 있습니다.

**workloadRef로 가리키기**: Rollout에 template을 다시 적지 않고 기존 Deployment를 가리킵니다. 파드 template은 계속 Deployment에서 고치고 Rollout은 그것을 가져다 자기 ReplicaSet으로 파드를 만듭니다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: {name: ingest-api, namespace: rag}
spec:
  replicas: 10
  selector: {matchLabels: {app: ingest-api}}
  workloadRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ingest-api
    scaleDown: progressively       # Rollout 파드가 늘어나는 만큼 Deployment를 줄인다
  strategy:
    canary:
      steps: [{setWeight: 10}, {pause: {duration: 5m}}, {setWeight: 50}, {pause: {}}]
```

`scaleDown`은 세 가지입니다. `never`는 Deployment를 줄이지 않아 사람이 나중에 0으로 만듭니다. `onsuccess`는 Rollout이 Healthy가 된 뒤 줄이고 `progressively`는 Rollout이 늘어나는 만큼 줄입니다. 문서가 기본값을 밝히지 않으니 꼭 적습니다. `onsuccess`나 `never`면 옮기는 동안 Deployment 10개와 Rollout 10개, 파드가 20개까지 뜨니 노드 자원을 미리 확인합니다.

**매니페스트를 바꾸기**: `apiVersion`을 `argoproj.io/v1alpha1`로, `kind`를 `Rollout`으로 바꾸고 `strategy`를 `canary`나 `blueGreen`으로 고칩니다. 이 경우에도 Rollout을 먼저 띄워 Healthy가 된 것을 보고 Deployment를 지워야 끊기지 않습니다.

옮길 때 같이 고칠 것이 있습니다.

- **HPA**: `scaleTargetRef`를 `apiVersion: argoproj.io/v1alpha1`, `kind: Rollout`으로 바꿉니다. 그대로 두면 HPA가 0개가 된 Deployment를 계속 가리킵니다.
- **Argo CD**: Argo CD는 Rollout의 health를 기본으로 이해합니다. pause 단계에 있으면 Application이 `Suspended`, abort되면 `Degraded`로 보입니다. [Argo CD](./argocd.md)와 함께 쓰면 "git에 tag commit → Argo CD sync → Rollout steps" 순서가 됩니다. abort 뒤 git에는 여전히 새 tag가 있으므로, Argo CD에서는 Synced인데 Degraded로 보입니다. git의 tag를 되돌리는 commit으로 정리합니다.
- **Service selector**: Rollouts가 Service selector에 hash를 덧붙이므로, 같은 Service를 다른 도구가 함께 관리하면 서로 덮어쓰게 됩니다.

## kubectl argo rollouts 플러그인

Rollout의 진행 상황은 `kubectl get`만으로는 읽기 어렵습니다. 플러그인이 단계와 ReplicaSet, AnalysisRun을 한 화면에 보여 줍니다.

```bash
kubectl argo rollouts -n rag get rollout ingest-api --watch   # 단계, 비율, 파드, 분석을 계속 보여 줌
kubectl argo rollouts -n rag set image ingest-api ingest-api=registry.example.com/team/ingest-api:20261217.101500
kubectl argo rollouts -n rag promote ingest-api          # 지금 pause를 넘김
kubectl argo rollouts -n rag promote ingest-api --full   # 남은 단계를 모두 건너뛰고 100%로
kubectl argo rollouts -n rag abort ingest-api            # 되돌리기 (stable로)
kubectl argo rollouts -n rag retry rollout ingest-api    # abort된 Rollout을 같은 tag로 다시
kubectl argo rollouts -n rag undo ingest-api             # 이전 revision의 template으로
kubectl argo rollouts dashboard                          # 웹 대시보드 (localhost:3100)
```

`set image`와 `undo`는 클러스터의 Rollout만 바꿉니다. Argo CD로 관리한다면 selfHeal이 git 내용으로 되돌리므로, tag 변경은 git에서 합니다. `promote`, `abort`, `retry`는 진행 상태만 바꾸므로 Argo CD와 부딪히지 않습니다.

## 시험에서는

CKA·CKAD에서는 Argo Rollouts를 쓰지 않습니다. 대신 CKAD 범위의 "기본 객체로 blue/green이나 canary 구현"이 나오면 Deployment 두 개와 Service 하나로 풉니다. 원리는 이 페이지에서 본 것과 같습니다. Service가 label이 맞는 파드에 고르게 나누므로 파드 수 비율이 요청 비율이 됩니다.

```bash
# canary: stable 9개 + canary 1개를 같은 Service가 고르게
kubectl -n rag create deployment ingest-api-canary \
  --image=registry.example.com/team/ingest-api:20261217.101500 --replicas=1 \
  --dry-run=client -o yaml > canary.yaml
# canary.yaml의 selector와 template label을 app: ingest-api, track: canary로 고친 뒤
kubectl apply -f canary.yaml
kubectl -n rag scale deployment ingest-api --replicas=9

# blue-green: Service selector를 새 Deployment의 label로 바꾼다
kubectl -n rag patch service ingest-api -p '{"spec":{"selector":{"app":"ingest-api","version":"green"}}}'
kubectl -n rag get endpointslices -l kubernetes.io/service-name=ingest-api   # 바뀐 파드 IP 확인
```

시험에서 자주 틀리는 곳은 이렇습니다.

- `kubectl create deployment`는 label을 `app: <이름>`으로 붙입니다. 그대로 두면 Service selector `app: ingest-api`에 canary 파드가 잡히지 않습니다.
- Deployment의 selector는 만든 뒤 바꿀 수 없으므로 apply 전에 파일에서 고칩니다.
- blue-green 전환 뒤 Service의 endpoints가 실제로 새 파드로 바뀌었는지 확인해야 합니다. selector 오타면 endpoints가 비어 모든 요청이 실패합니다.

이 방식은 [배포 전략](../workloads/deployment-strategies.md)에서 자세히 다룹니다.

## 흔한 실수

- **`pause: {}`를 넣고 잊음**: 기간 없는 pause는 누가 promote할 때까지 멈춰 있습니다. 밤에 배포를 걸어 두고 아침에 보니 canary 10%로 밤새 돌고 있는 일이 생깁니다.
- **전체 요청으로 분석**: canary만 고르지 않으면 stable에 희석되어 문제를 놓칩니다. `podTemplateHashValue: Latest`나 canaryService 이름으로 canary만 잽니다.
- **readiness probe를 빼 버림**: Rollouts도 파드가 Ready인지로 다음 step을 정합니다. 분석이 readiness를 대신하지 않습니다.
- **abort 뒤 그대로 둠**: abort된 Rollout은 `Degraded`로 남고 다음 배포가 올 때까지 경보가 계속 울립니다. git의 tag를 정리합니다.
- **DB나 파일 형식 변경과 canary**: 새 버전이 덤프 파일을 새 형식으로 쓰는데 옛 `agent-api`가 그 파일을 읽으면, canary 10% 동안 옛 버전이 깨집니다. 형식은 앞뒤로 읽을 수 있게 먼저 바꾸고 배포합니다.

## 정리

1. Deployment 롤링 업데이트는 속도만 조절하고 Ready만 확인
   - 지표 기반 중단이 없고 요청 비율이 파드 비율에 묶임
2. Rollout은 Deployment에 `strategy.canary` 또는 `strategy.blueGreen`을 더한 CRD
   - stable ReplicaSet과 canary ReplicaSet을 두고 steps대로 진행
3. canary steps: `setWeight`, `pause`(기간 없으면 promote 대기), `analysis`
   - traffic router가 없으면 파드 수로 비율을 맞춤. replicas 10에서 10%는 1개
4. AnalysisTemplate으로 Prometheus 지표를 잼
   - 실패 수가 `failureLimit`을 넘으면 Failed → abort. 기본 `failureLimit` 0
   - Inconclusive면 멈추고 사람에게 맡김
   - canary 파드만 고르고 요청이 적으면 창을 늘림
5. blue-green: activeService·previewService, `autoPromotionEnabled`(기본 true), `scaleDownDelaySeconds`(기본 30)
   - 잠시 파드가 두 배. 긴 요청이 있으면 scaleDownDelaySeconds를 늘림
6. Istio나 Gateway API 플러그인을 붙이면 파드 수와 상관없이 정확한 비율
7. 기존 Deployment는 `workloadRef`와 `scaleDown`으로 끊김 없이 옮김. HPA 대상도 Rollout으로
8. CKAD에서는 Deployment 두 개와 Service label로 canary·blue-green을 구현

## 퀴즈

<Quiz items={[
  {ask: 'replicas 4인 Rollout에 traffic router 없이 setWeight: 5를 줬습니다. 새 버전으로 가는 요청 비율은 대략 얼마가 됩니까?', opts: ['정확히 5%', '0% 또는 25% 중 하나. 파드 4개로는 25% 단위로만 나눌 수 있다', '50%'], ans: 1, why: 'traffic router가 없으면 Service가 파드에 고르게 나누므로 요청 비율 = 파드 비율입니다. 파드 4개로 만들 수 있는 비율은 0, 25, 50, 75, 100%뿐이라 5%는 만들 수 없습니다. 정확한 5%가 필요하면 Istio나 Gateway API 플러그인 같은 traffic router를 붙입니다.'},
  {ask: 'AnalysisTemplate이 interval 1m, count 5, successCondition result[0] >= 0.99, failureLimit 2입니다. 측정값이 차례로 0.995, 0.98, 0.992, 0.97, 0.96이면 결과는?', opts: ['Successful. 5번을 다 쟀다', '4번째 측정에서 Failed', '5번째 측정에서 Failed'], ans: 2, why: '0.99 미만인 측정은 0.98(2번째), 0.97(4번째), 0.96(5번째)입니다. 4번째까지 실패는 2번이라 failureLimit 2를 넘지 않습니다. 5번째에서 실패가 3번이 되어 2를 넘으므로 Failed이고 Rollout은 abort됩니다.'},
  {ask: 'agent-api를 blue-green으로 배포합니다. 요청 하나가 최대 20분까지 걸리고 scaleDownDelaySeconds는 기본값입니다. promote 직후 무엇이 걱정됩니까?', opts: ['previewService가 옛 버전을 계속 가리킨다', '전환 30초 뒤 옛 파드가 내려가면서 처리 중이던 긴 요청이 끊긴다', 'activeService selector가 바뀌지 않는다'], ans: 1, why: 'promote하면 activeService selector가 새 ReplicaSet으로 바뀌어 새 요청은 새 파드로 가지만, 이미 옛 파드에서 처리 중인 요청은 옛 파드에 남습니다. scaleDownDelaySeconds 기본 30초 뒤 옛 ReplicaSet을 줄이면 그 요청이 끊깁니다. 가장 긴 요청보다 길게 잡거나 앱을 비동기 처리로 바꿉니다.'},
]} />

## 영상으로 보기

- [Argo Rollouts Demo](https://www.youtube.com/watch?v=hIL0E2gLkf8): Argo Proj, 약 9분, 영어

<details>
<summary>더 깊이: 비율 계산, 분석 공급자, 진행 기한, 참고한 공식 문서</summary>

**파드 수로 비율을 맞추는 계산**: traffic router가 없을 때 컨트롤러는 `replicas × setWeight / 100`에 가장 가까운 정수를 canary 수로 고르고 나머지를 stable로 둡니다. 똑같이 가까우면 올림합니다. 진행 중에는 `maxSurge`(기본 25%)와 `maxUnavailable`(기본 25%)도 지킵니다. 예를 들어 setWeight 10에서 50으로 바뀔 때 canary를 한꺼번에 4개 늘리지 않고 한도 안에서 나눠 늘립니다. 공식 문서 예시는 replicas 10에서 maxUnavailable을 0으로 둡니다. maxSurge와 maxUnavailable을 둘 다 0으로 둘 수는 없습니다.

**analysis 공급자**: Prometheus 말고도 Datadog, New Relic, CloudWatch, Wavefront, Kayenta, InfluxDB, Graphite, 그리고 임의 HTTP 주소를 부르는 Web, Job을 돌려 종료 코드로 판정하는 Job 공급자가 있습니다. Job 공급자로 `curl`이나 짧은 Python 스크립트를 돌리면 "미리보기 Service에 샘플 문서 하나를 넣어 색인까지 되는지" 같은 스모크 테스트를 만들 수 있습니다. blue-green의 `prePromotionAnalysis`에 잘 맞습니다.

**dryRun**: 분석 metric에 `dryRun`을 걸면 측정은 하되 결과가 Rollout에 영향을 주지 않습니다. 새 지표와 기준을 처음 도입할 때 며칠 dryRun으로 돌려 오탐이 없는지 보고 켭니다.

**진행 기한**: Rollout도 `progressDeadlineSeconds`(기본 600초) 동안 진척이 없으면 진행 실패로 표시합니다. 기본으로는 표시만 하고 `progressDeadlineAbort: true`를 주면 그때 abort합니다.

**abort 뒤 canary 파드**: traffic router를 쓰면 abort 뒤에도 canary ReplicaSet을 `abortScaleDownDelaySeconds`(기본 30초) 동안 남겨 두었다 줄입니다. 요청은 즉시 stable로 돌아가므로 이 시간 동안 canary 파드에서 로그를 볼 수 있습니다.

**Experiment**: steps에 `experiment` 단계를 넣으면 옛 버전과 새 버전을 각각 별도 ReplicaSet으로 잠깐 띄워 같은 조건에서 지표를 비교할 수 있습니다. 운영 요청 비율과 무관한 A/B 비교에 씁니다.

**Argo 자격증**: CAPA(Certified Argo Project Associate)에서 Argo Rollouts는 18%이고 기본 개념, 점진적 배포 전략, AnalysisTemplate과 AnalysisRun을 다룹니다.

참고한 공식 문서 (2026년 12월 확인, Argo Rollouts v1.11.0, Gateway API 플러그인 v0.18.0)

- 설치: https://argoproj.github.io/argo-rollouts/installation/
- canary: https://argoproj.github.io/argo-rollouts/features/canary/
- blue-green: https://argoproj.github.io/argo-rollouts/features/bluegreen/
- analysis와 progressive delivery: https://argoproj.github.io/argo-rollouts/features/analysis/
- Rollout 전체 명세(기본값): https://argoproj.github.io/argo-rollouts/features/specification/
- Deployment에서 옮기기(workloadRef): https://argoproj.github.io/argo-rollouts/migrating/
- Istio 연동: https://argoproj.github.io/argo-rollouts/features/traffic-management/istio/
- kubectl 플러그인: https://argoproj.github.io/argo-rollouts/features/kubectl-plugin/
- Gateway API 플러그인 설치·빠른 시작: https://rollouts-plugin-trafficrouter-gatewayapi.readthedocs.io/en/latest/installation/
- CKAD 커리큘럼: https://github.com/cncf/curriculum/tree/main/ckad
- CAPA 커리큘럼: https://github.com/cncf/curriculum/tree/main/capa

</details>
