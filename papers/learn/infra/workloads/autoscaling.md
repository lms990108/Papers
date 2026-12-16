---
title: 오토스케일링 (autoscaling)
sidebar_position: 5
sidebar_custom_props:
  short: 오토스케일링
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import AutoscalingFixedReplicas from '@site/src/components/viz/infra/workloads/AutoscalingFixedReplicas';
import AutoscalingHpaTimeline from '@site/src/components/viz/infra/workloads/AutoscalingHpaTimeline';
import Term from '@site/src/components/Term';

오토스케일링은 부하에 맞춰 파드 수, 파드 크기, 노드 수를 자동으로 바꾸는 일입니다. 쿠버네티스에는 세 갈래가 있습니다. 파드 수를 바꾸는 <Term>HPA</Term>(HorizontalPodAutoscaler), 파드의 requests와 limits를 바꾸는 <Term>VPA</Term>(VerticalPodAutoscaler), 노드를 늘리고 줄이는 <Term>Cluster Autoscaler</Term>입니다. 예제 시스템에서는 색인을 맡는 `agent-api`의 파드 수를 HPA로 조절하고 요청 하나가 20분까지 걸리는 `ingest-api`에는 왜 같은 방식이 맞지 않는지 따져 봅니다.

이런 상황에서 쓰입니다.

- **시간대마다 부하가 다를 때**: 아침에 문서가 몰리고 밤에는 거의 없습니다.
- **`kubectl scale`로 손으로 늘리고 줄이다 지쳤을 때**
- **requests를 얼마로 잡을지 모를 때**: VPA가 실제 사용량을 보고 값을 추천합니다.
- **파드를 늘렸는데 노드 자리가 없어 Pending일 때**: 노드 오토스케일러가 노드를 붙입니다.

이 페이지는 requests를 안다는 전제로 씁니다. 처음이라면 [리소스 요청과 제한](./resources.md)을 먼저 봅니다.

## 배경

EAI는 업무 시간에 문서를 몰아서 보냅니다. agent-api 파드 하나가 동시에 색인할 수 있는 문서가 4건이고 replicas를 2로 고정해 두었다면, 클러스터는 언제나 8건까지만 처리합니다. 하루 동안 들어오는 색인 요청을 그 처리량과 겹쳐 보면 이렇습니다.

<AutoscalingFixedReplicas />

오전 9~11시에는 요청이 20건 가까이 몰려 처리량 8건을 훨씬 넘습니다. 넘친 요청은 줄을 서다가 보낸 쪽에서 타임아웃이 납니다. 반대로 새벽에는 요청이 1~2건이라 파드 2개가 거의 놀면서 노드 자리를 차지합니다. replicas를 피크에 맞춰 5로 올리면 넘치는 일은 줄지만 하루 대부분은 파드 3개분 자원을 놀립니다.

replicas를 사람이 바꾸는 방법도 있습니다. `kubectl scale deployment/agent-api --replicas=5`를 아침에 치고 저녁에 되돌리는 식입니다. 하지만 누군가 늘 지켜봐야 하고 매니페스트 파일에는 여전히 2가 적혀 있어 다음 apply 때 2로 돌아갑니다. 부하를 재는 일과 replicas를 고치는 일을 클러스터 안의 컨트롤러에 맡기는 것이 HPA입니다.

## metrics-server: 사용량을 재는 쪽

HPA가 CPU 사용률을 보려면 누군가 파드의 사용량을 재서 API로 내놓아야 합니다. 이 일을 하는 애드온이 <Term>metrics-server</Term>입니다. 노드마다 kubelet에서 컨테이너의 CPU·메모리 사용량을 모아 `metrics.k8s.io` API로 내놓고 기본 15초마다 갱신합니다. 쿠버네티스에 기본으로 들어 있지 않아 따로 설치합니다.

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
kubectl get apiservice v1beta1.metrics.k8s.io      # AVAILABLE이 True인지
kubectl -n rag top pod                              # 값이 나오면 준비 완료
```

kubeadm으로 직접 만든 실습 클러스터에서는 kubelet 인증서를 클러스터 CA가 서명하지 않아 metrics-server가 kubelet에 붙지 못하는 일이 흔합니다. 이때 실습용으로 metrics-server 실행 인자에 `--kubelet-insecure-tls`를 넣습니다. 운영에서는 인증서를 맞춥니다.

metrics-server는 오토스케일링에 쓰려고 만든 것이라 지난 값을 저장하지 않습니다. 사용량 그래프와 경보는 [Prometheus](../ecosystem/prometheus.md) 같은 모니터링 도구가 맡습니다.

## HPA

agent-api에 HPA를 붙인 매니페스트입니다. API 버전은 `autoscaling/v2`를 씁니다.

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: {name: agent-api, namespace: rag}
spec:
  scaleTargetRef: {apiVersion: apps/v1, kind: Deployment, name: agent-api}
  minReplicas: 2
  maxReplicas: 8
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: {type: Utilization, averageUtilization: 60}   # requests 대비 평균 60%
```

HPA는 kube-controller-manager 안에서 기본 15초마다 한 번씩 돕니다. 돌 때마다 대상 Deployment의 파드들을 label로 찾아 metrics-server에서 CPU 사용량을 받고 파드 수를 다시 계산해 Deployment의 `replicas`를 고칩니다. 그 뒤 파드를 늘리고 줄이는 일은 Deployment가 평소처럼 합니다.

### 계산식을 숫자로

CPU 사용률(Utilization)은 실제 사용량을 컨테이너 **requests**로 나눈 값입니다. agent-api 컨테이너의 CPU requests가 500m이고 파드 3개가 각각 450m, 480m, 420m를 쓰고 있다면 사용률은 90%, 96%, 84%이고 평균은 90%입니다. HPA의 계산식은 이렇습니다.

```text
desiredReplicas = ceil( currentReplicas × currentMetric / targetMetric )
                = ceil( 3 × 90 / 60 ) = ceil( 4.5 ) = 5
```

`ceil`은 올림입니다. 파드는 3개에서 5개로 늘어납니다. 몇 가지 경우를 더 따라가 봅니다.

- **평균 64%일 때**: 64 / 60 = 1.067입니다. 1에서 0.1(기본 허용 오차) 안이라 아무것도 하지 않습니다. 사용률이 목표 근처에서 조금 출렁일 때마다 파드를 늘렸다 줄이지 않게 하는 장치입니다.
- **평균 200%일 때**: ceil(3 × 200 / 60) = 10이지만 `maxReplicas`가 8이라 8에서 멈춥니다.
- **평균 15%일 때**: ceil(3 × 15 / 60) = ceil(0.75) = 1이지만 `minReplicas`가 2라 2입니다. 그리고 줄이는 쪽은 바로 일어나지 않습니다. 아래 안정화 창에서 봅니다.

`kubectl get hpa`의 TARGETS 칸에 지금 값과 목표가 나옵니다.

```text
$ kubectl -n rag get hpa agent-api
NAME        REFERENCE              TARGETS        MINPODS   MAXPODS   REPLICAS   AGE
agent-api   Deployment/agent-api   cpu: 90%/60%   2         8         3          12m
```

### requests가 없으면 비율을 구하지 못한다

기초 편 예제 매니페스트처럼 컨테이너에 CPU requests가 없으면 분모가 없어 사용률을 계산할 수 없습니다. TARGETS 칸이 `cpu: <unknown>/60%`로 나오고 `kubectl describe hpa`의 Events에 `missing request for cpu`라는 문구가 남은 채 HPA는 아무것도 하지 않습니다. 파드 안 컨테이너 중 **하나라도** requests가 없으면 같은 일이 생기니, 로그 수집 사이드카 같은 보조 컨테이너에도 requests를 적습니다. 보조 컨테이너를 빼고 앱 컨테이너만 보려면 `type: ContainerResource`로 컨테이너 이름을 지정합니다.

### behavior와 안정화 창

부하가 내려가자마자 파드를 줄이면, 잠깐 뒤 부하가 다시 오를 때 파드를 또 만들어야 합니다. 이렇게 오르내림을 반복하는 것을 flapping이라고 합니다. HPA는 이를 막으려고 줄이는 쪽에 <Term>안정화 창</Term>(stabilization window)을 둡니다. 최근 창 길이 동안 계산한 추천값 가운데 **가장 큰 값**을 씁니다. 기본값은 줄일 때 300초, 늘릴 때 0초입니다. 아래 그림은 agent-api에 아침 부하가 왔다가 빠질 때 HPA의 추천값과 실제 replicas를 시간축에 그린 것입니다.

<AutoscalingHpaTimeline />

그림을 따라가면 이렇습니다.

1. **1분**: 평균 사용률이 90%로 오릅니다. 다음 계산(1분 15초)에서 추천값 ceil(3 × 90 / 60) = 5가 나오고 늘리는 쪽은 창이 0초라 바로 5가 됩니다.
2. **4분**: 부하가 빠져 사용률이 24%로 떨어집니다. 추천값은 ceil(5 × 24 / 60) = 2입니다.
3. **4분~9분**: 추천값은 2지만 지난 300초 안에 5라는 추천이 남아 있어 replicas는 5를 유지합니다. 창 안의 가장 큰 값을 쓰기 때문입니다.
4. **9분 15초**: 5라는 추천이 창 밖으로 밀려나 비로소 2로 줄어듭니다.

이 5분 동안 부하가 다시 오르면 파드를 새로 만들 필요 없이 그대로 받습니다. 대신 그만큼 자원을 더 오래 씁니다.

`behavior`로 방향마다 창 길이와 속도를 바꿀 수 있습니다. 색인 작업이 몇 분씩 걸리는 agent-api라면 줄이는 쪽을 더 천천히 둡니다.

```yaml
spec:
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 600       # 10분 동안의 최댓값을 따름
      policies:
        - {type: Pods, value: 1, periodSeconds: 120}   # 2분에 1개씩만 줄임
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - {type: Percent, value: 100, periodSeconds: 30}   # 30초에 최대 두 배
```

8개에서 2개로 줄어야 하는 상황이라면 부하가 빠지고 10분을 기다린 뒤, 2분에 1개씩 6번 줄이므로 다 줄기까지 약 10 + 12 = 22분 걸립니다. 정책을 여러 개 적으면 기본으로 변화량이 가장 큰 정책을 고르고 `selectPolicy: Min`이면 가장 작은 쪽을, `Disabled`면 그 방향을 아예 막습니다. 기본 `scaleUp`은 15초마다 "100% 또는 4개 중 큰 쪽"까지 늘릴 수 있습니다.

기본 허용 오차 0.1을 방향마다 바꾸는 `tolerance` 필드도 있습니다. v1.33에 alpha로 들어와 v1.37에서 GA가 되었습니다.

### autoscaling/v2의 다른 지표

`metrics` 칸에는 CPU 말고도 다섯 종류를 넣을 수 있습니다.

| type | 무엇을 보나 | 값을 내놓는 곳 |
|---|---|---|
| `Resource` | 파드의 CPU·메모리 평균(사용률 또는 절대값) | metrics-server (`metrics.k8s.io`) |
| `ContainerResource` | 파드 안 특정 컨테이너의 CPU·메모리 | metrics-server |
| `Pods` | 파드마다 앱이 내놓는 지표의 평균(처리 중인 요청 수 등) | 커스텀 지표 어댑터 (`custom.metrics.k8s.io`) |
| `Object` | 클러스터 객체 하나의 지표(Ingress의 초당 요청 수 등) | 커스텀 지표 어댑터 |
| `External` | 클러스터 밖의 지표(메시지 큐에 쌓인 건수 등) | 외부 지표 어댑터 (`external.metrics.k8s.io`) |

`Pods`, `Object`, `External`은 Prometheus Adapter나 KEDA 같은 어댑터가 해당 API를 내놓아야 쓸 수 있습니다. 지표를 여러 개 적으면 지표마다 파드 수를 계산해 그중 **가장 큰 값**을 씁니다.

메모리를 기준으로 걸 때는 조심합니다. Python 프로세스는 한 번 늘어난 메모리를 운영체제에 잘 돌려주지 않아서 부하가 빠져도 메모리 사용률이 내려가지 않습니다. 그러면 HPA가 파드를 늘리기만 하고 줄이지 못합니다.

`minReplicas: 0`으로 부하가 없을 때 파드를 0개까지 줄이는 기능(`HPAScaleToZero`)은 v1.37에서 beta가 되어 기본으로 켜졌습니다. `Object`나 `External` 지표가 하나 이상 있어야 하고 파드가 없으면 CPU를 잴 수 없으므로 `Resource` 지표만으로는 쓰지 못합니다.

### HPA를 켜면 매니페스트의 replicas를 지운다

HPA는 Deployment의 `spec.replicas`를 고쳐서 일합니다. 매니페스트 파일에 `replicas: 2`가 남아 있으면 배포할 때마다 apply가 파드 수를 2로 되돌리고 HPA가 다시 5로 올리기를 반복합니다. HPA를 붙인 Deployment는 매니페스트에서 `replicas`를 지웁니다. 그냥 지우고 apply하면 기본값 1로 한 번 줄어들 수 있으니, 공식 문서는 `kubectl apply edit-last-applied`로 마지막 적용 기록에서 먼저 지우는 순서를 안내합니다.

## 1200초 동기 요청 서비스에는 CPU 기준이 맞지 않는다

ingest-api에도 agent-api와 같은 HPA를 걸면 어떻게 될지 숫자로 따져 봅니다. ingest-api는 gunicorn 워커 2개 × 스레드 3개로 파드당 요청 6개를 동시에 받고 요청 하나가 첨부 다운로드까지 동기로 처리해 최대 1200초 걸립니다. CPU requests는 250m입니다.

아침 9시에 EAI가 문서 20건을 한꺼번에 보냅니다. 파드가 2개라면 12건이 처리 중이고 8건은 줄을 섭니다. 그런데 처리 중인 스레드는 대부분 첨부가 내려오기를 기다리는 중이라 CPU를 거의 쓰지 않습니다. 파드 하나가 6건을 처리하면서 쓰는 CPU가 60m라면 사용률은 60 / 250 = 24%입니다.

```text
desiredReplicas = ceil( 2 × 24 / 60 ) = ceil( 0.8 ) = 1  → minReplicas 2에서 멈춤
```

모든 자리가 차서 요청이 넘치는 순간에도 HPA는 파드를 늘리지 않습니다. 오히려 줄이자는 계산이 나옵니다. CPU는 이 서비스가 얼마나 바쁜지 보여 주지 못하는 지표입니다.

줄이는 쪽은 더 위험합니다. HPA가 파드를 줄이면 Deployment는 파드 하나를 골라 종료 신호(SIGTERM)를 보내고 기본 유예 시간 30초가 지나면 강제로 끝냅니다(SIGKILL). 그 파드가 처리하던 1200초짜리 요청 6건은 모두 중간에 끊깁니다.

그래서 이 서비스에는 다음 순서로 손을 댑니다.

1. **바쁜 정도를 직접 재는 지표를 씁니다.** 앱이 처리 중인 요청 수를 Prometheus 지표로 내놓게 하고 Prometheus Adapter를 거쳐 `type: Pods`로 겁니다. 목표를 파드당 4건(6자리 중)으로 두면 두 파드가 모두 6건일 때 ceil(2 × 6 / 4) = 3으로 늘어납니다. 다만 이 지표는 6에서 더 오르지 않아 줄 선 요청의 양은 모릅니다. 대기 건수를 함께 잴 수 있으면 그 지표를 하나 더 넣습니다.
2. **줄일 때 요청을 끊지 않게 합니다.** 파드의 `terminationGracePeriodSeconds`를 1200초보다 길게(예: 1260) 두고 gunicorn이 SIGTERM을 받으면 새 요청을 받지 않고 처리 중인 요청을 마치도록 `--graceful-timeout`도 맞춥니다. HPA `behavior.scaleDown`은 창을 길게, 속도를 느리게 둡니다.
3. **구조를 바꿉니다.** 요청을 받으면 바로 "접수했다"는 응답을 돌려주고 일은 큐에 넣은 뒤, 큐를 꺼내 처리하는 워커 Deployment를 따로 둡니다. 그러면 큐에 쌓인 건수라는 분명한 지표가 생기고 이 지표로 워커를 늘리고 줄이는 데는 KEDA가 잘 맞습니다. → [KEDA와 Karpenter](../ecosystem/keda-karpenter.md)

agent-api처럼 요청이 짧고 일하는 동안 CPU를 꾸준히 쓰는 서비스에는 CPU 기준 HPA가 잘 맞습니다. 지표를 고르기 전에 "이 서비스가 바쁠 때 무엇이 올라가는가"를 먼저 확인합니다.

## VPA

VPA는 파드 수 대신 파드의 requests와 limits를 실제 사용량에 맞춰 바꿉니다. HPA와 달리 쿠버네티스에 들어 있지 않은 CRD(사용자 정의 자원)라서 kubernetes/autoscaler 저장소에서 따로 설치합니다. 2026년 12월 기준 최신 릴리스는 VPA 1.8.1(2026년 10월)이고 API 버전은 `autoscaling.k8s.io/v1`입니다. metrics-server가 있어야 합니다.

VPA는 세 구성 요소로 돕니다. recommender가 사용량 기록을 보고 추천값을 계산하고, updater가 추천값과 많이 다른 파드를 바꾸고, admission controller가 새로 만들어지는 파드에 추천값을 넣습니다. 언제 어떻게 바꿀지는 `updateMode`로 정합니다.

| updateMode | 하는 일 |
|---|---|
| `Off` | 추천값만 계산해 VPA의 status에 적습니다. 파드는 건드리지 않습니다. |
| `Initial` | 파드가 새로 만들어질 때만 추천값을 넣습니다. |
| `Recreate` | 추천값과 많이 다르면 파드를 축출해 새 파드가 추천값으로 뜨게 합니다. |
| `InPlaceOrRecreate` | 먼저 [in-place resize](./resources.md#실행-중인-파드의-값-바꾸기)로 파드를 다시 만들지 않고 바꿔 보고, 안 되면 축출합니다. VPA 1.6.0에서 GA입니다. |
| `InPlace` | in-place로만 바꾸고 축출은 하지 않습니다. VPA 1.7.0의 alpha 기능이라 기능 게이트를 켜야 합니다. |

예전 기본값이던 `Auto`는 VPA 1.4.0부터 deprecated이고 지금은 `Recreate`와 똑같이 동작합니다.

처음에는 `Off`로 걸어 추천값만 받아 봅니다. ingest-api처럼 요청 하나가 길어 파드가 축출되면 곤란한 서비스는 계속 `Off`나 `Initial`로 두고 추천값을 보고 사람이 반영하는 편이 안전합니다.

```yaml
apiVersion: autoscaling.k8s.io/v1
kind: VerticalPodAutoscaler
metadata: {name: ingest-api, namespace: rag}
spec:
  targetRef: {apiVersion: apps/v1, kind: Deployment, name: ingest-api}
  updatePolicy: {updateMode: "Off"}
  resourcePolicy:
    containerPolicies:
      - containerName: ingest-api
        minAllowed: {cpu: 100m, memory: 512Mi}
        maxAllowed: {cpu: "2", memory: 4Gi}
```

```text
$ kubectl -n rag describe vpa ingest-api
  Recommendation:
    Container Recommendations:
      Container Name:  ingest-api
      Lower Bound:     cpu: 80m,  memory: 700Mi
      Target:          cpu: 120m, memory: 900Mi
      Upper Bound:     cpu: 400m, memory: 1400Mi
```

Target이 추천값입니다. 모드를 `Recreate`로 바꾸면 VPA는 기본으로 requests와 limits의 **비율을 유지하며** 둘 다 바꿉니다(`controlledValues: RequestsAndLimits`). 지금 requests 250m/768Mi, limits 1/1280Mi인 ingest-api라면 CPU는 1 / 250m = 4배, 메모리는 1280 / 768 ≈ 1.67배를 유지해 새 값이 이렇게 됩니다.

- CPU: requests 120m, limits 120m × 4 = 480m
- 메모리: requests 900Mi, limits 900Mi × 1.67 ≈ 1500Mi

limits는 그대로 두고 requests만 바꾸려면 `controlledValues: RequestsOnly`로 둡니다.

**HPA와 VPA를 같은 지표에 함께 걸지 않습니다.** VPA가 CPU requests를 올리면 같은 사용량이라도 사용률이 내려가 HPA가 파드를 줄이고, 파드가 줄면 파드당 사용량이 올라 VPA가 requests를 또 올리는 식으로 서로의 결정을 흔듭니다. VPA 문서도 CPU나 메모리에 둘을 함께 쓰지 말라고 적고 있습니다. 둘 다 쓰려면 HPA는 커스텀·외부 지표로, VPA는 CPU·메모리로 나누거나, VPA는 메모리만 맡게 합니다.

## 노드 오토스케일링은 짧게

HPA가 파드를 8개로 늘렸는데 노드에 자리가 없으면 새 파드는 Pending으로 남습니다. Cluster Autoscaler는 이렇게 자원 부족으로 Pending인 파드를 보고 클라우드의 노드 그룹에 노드를 추가하고 반대로 파드가 적게 놓인 노드는 비워서 없앱니다. 판단 기준은 실제 사용량이 아니라 파드의 **requests**입니다. 그래서 requests가 없는 파드로는 노드가 늘지 않습니다.

순서로 보면 부하 증가 → HPA가 replicas 증가 → 자리가 없어 Pending → Cluster Autoscaler가 노드 추가 → 파드 배정입니다. 노드를 새로 만드는 데 보통 몇 분이 걸리므로 그동안의 부하는 기존 파드가 버텨야 합니다. 클라우드 API로 노드를 만드는 구조라 매니지드 쿠버네티스에서 주로 쓰이고 kubeadm으로 직접 꾸린 사내 클러스터에는 대개 없습니다. 노드 그룹 대신 Pending 파드에 맞는 노드를 바로 골라 만드는 Karpenter도 있습니다. 둘의 차이와 KEDA는 [KEDA와 Karpenter](../ecosystem/keda-karpenter.md)에서 다룹니다.

## 시험에서는

CKA 커리큘럼의 Workloads & Scheduling 영역에 "Configure workload autoscaling"이 있습니다(2026년 12월 기준, 시험 환경 Kubernetes v1.37). CKAD 목록에는 오토스케일링이 따로 없지만 requests가 HPA의 전제라는 점은 함께 묻습니다. VPA와 Cluster Autoscaler는 쿠버네티스 본체 밖의 도구라 실습 문제로 나올 가능성은 낮습니다.

```bash
# HPA 만들기 (--cpu-percent는 deprecated, 지금은 --cpu)
kubectl -n rag autoscale deployment agent-api --min=2 --max=8 --cpu=60%

# behavior까지 넣어야 하면 YAML로 뽑아서 고친다
kubectl -n rag autoscale deployment agent-api --min=2 --max=8 --cpu=60% \
  --dry-run=client -o yaml > hpa.yaml
kubectl explain hpa.spec.behavior.scaleDown

# 상태 확인
kubectl -n rag get hpa
kubectl -n rag describe hpa agent-api     # Events, Conditions(ScalingActive, AbleToScale)
kubectl -n rag top pod
```

자주 틀리는 지점입니다.

- 대상 Deployment에 CPU requests가 없어 TARGETS가 `<unknown>`인데 HPA를 다 만들었다고 넘어갑니다. 문제에서 requests를 함께 넣으라는지 확인합니다.
- metrics-server가 없는 클러스터에서 `kubectl top`이 `Metrics API not available`로 실패합니다. HPA도 같은 이유로 동작하지 않습니다.
- `autoscaling/v1`으로 YAML을 쓰고 `behavior`나 `metrics`를 넣으려 합니다. 두 필드는 `autoscaling/v2`에 있습니다.
- `stabilizationWindowSeconds`를 `scaleDown` 아래가 아니라 `behavior` 바로 아래에 적습니다.

## 정리

1. 오토스케일링 세 갈래: HPA(파드 수), VPA(파드 크기), Cluster Autoscaler·Karpenter(노드 수)
2. metrics-server가 `metrics.k8s.io`로 CPU·메모리 사용량을 내놓아야 `kubectl top`과 CPU 기준 HPA가 동작
3. HPA: desiredReplicas = ceil(현재 수 × 현재 지표 / 목표), 15초마다 계산
   - CPU 사용률은 requests 대비라 requests가 없으면 `<unknown>`
   - 비율이 1 ± 0.1 안이면 그대로, min·max 범위로 자름
4. behavior: 줄일 때 기본 300초 안정화 창(창 안 추천값의 최댓값), 늘릴 때 0초. policies로 속도 제한
5. autoscaling/v2는 Resource, ContainerResource, Pods, Object, External 지표. 여러 개면 가장 큰 결과
6. 요청이 길고 I/O를 기다리는 서비스는 CPU가 바쁨을 보여 주지 못함
   - 처리 중 요청 수나 큐 길이로 걸고, 줄일 때 끊기지 않게 유예 시간을 늘리고, 가능하면 큐 구조로 바꿈
7. VPA는 별도 설치 CRD. 모드 Off·Initial·Recreate·InPlaceOrRecreate(·InPlace alpha), Auto는 deprecated
   - HPA와 같은 CPU·메모리 지표에 함께 걸지 않음
8. HPA를 쓰는 Deployment는 매니페스트에서 `replicas`를 지움

## 퀴즈

<Quiz items={[
  {ask: 'CPU requests가 400m인 파드 4개가 각각 200m, 240m, 280m, 240m를 쓰고 있습니다. HPA 목표가 averageUtilization 50%, minReplicas 2, maxReplicas 10이면 다음 계산의 desiredReplicas는?', opts: ['4 (그대로)', '5', '6'], ans: 1, why: '사용률은 50%, 60%, 70%, 60%로 평균 60%입니다. 60 / 50 = 1.2라 허용 오차 0.1을 벗어나고, ceil(4 × 60 / 50) = ceil(4.8) = 5입니다.'},
  {ask: 'HPA가 기본 behavior로 동작합니다. 부하가 빠져 10:00:00부터 추천값이 계속 2인데, 9:57:30의 추천값은 6이었고 그 뒤로는 2였습니다. replicas가 2로 줄어드는 가장 이른 시각은?', opts: ['10:00:00 바로', '10:02:30 무렵', '10:05:00 무렵'], ans: 1, why: '줄이는 쪽의 기본 안정화 창은 300초이고 창 안 추천값의 최댓값을 씁니다. 6이라는 추천은 9:57:30에 나왔으니 300초 뒤인 10:02:30 무렵에 창 밖으로 나가고, 그 뒤 계산에서 2로 줄어듭니다.'},
  {ask: 'ingest-api(gunicorn 워커 2개 × 스레드 3개, 요청 하나 최대 1200초, 대부분 첨부 다운로드 대기)에 HPA를 걸려고 합니다. 가장 알맞은 판단은?', opts: ['CPU 사용률 60% 목표로 걸면 바쁠 때 알아서 늘어난다', 'CPU는 거의 오르지 않으니 처리 중인 요청 수 같은 지표로 걸고, 줄일 때 처리 중 요청이 끊기지 않게 terminationGracePeriodSeconds를 1200초보다 길게 둔다', '메모리 사용률로 걸면 요청 수와 비례하므로 가장 정확하다'], ans: 1, why: '다운로드를 기다리는 스레드는 CPU를 거의 쓰지 않아 자리가 다 찬 순간에도 사용률이 낮게 나오고, HPA는 늘리지 않거나 오히려 줄이려 합니다. 바쁨을 직접 보여 주는 지표로 걸고, 기본 유예 30초로는 1200초 요청이 끊기므로 유예 시간을 늘립니다. Python 메모리는 부하가 빠져도 잘 내려가지 않아 줄이는 판단이 어렵습니다.'},
]} />

## 영상으로 보기

- [Kubernetes Autoscaling: HPA vs. VPA vs. Keda vs. CA vs. Karpenter vs. Fargate](https://www.youtube.com/watch?v=hsJ2qtwoWZw): Anton Putra, 약 15분, 영어

<details>
<summary>더 깊이: 준비 안 된 파드와 빠진 지표의 처리, 여러 지표, 정책 계산, VPA 추천의 근거, 참고한 공식 문서</summary>

**준비 안 된 파드와 빠진 지표.** HPA는 계산 전에 파드를 셋으로 나눕니다. 지워지는 중인 파드와 실패한 파드는 뺍니다. CPU 기준일 때 아직 Ready가 아니거나 Ready가 된 직후라 지표가 믿을 만하지 않은 파드, 그리고 지표가 빠진 파드는 일단 따로 둡니다. 남은 파드로 비율을 구한 뒤, 늘리는 방향이면 따로 둔 파드가 목표의 0%를 쓴다고 보고, 줄이는 방향이면 지표가 빠진 파드가 목표의 100%를 쓴다고 보고 다시 계산합니다. 어느 쪽이든 변화 폭을 줄이는 쪽으로 보수적으로 잡는 것입니다. 다시 계산한 결과가 방향이 뒤집히거나 허용 오차 안으로 들어오면 아무것도 하지 않습니다. 기동 직후 CPU를 많이 쓰는 앱 때문에 엉뚱하게 늘어나지 않도록, kube-controller-manager의 `--horizontal-pod-autoscaler-cpu-initialization-period`(기본 5분) 동안은 Ready가 된 뒤의 지표만 쓰고, `--horizontal-pod-autoscaler-initial-readiness-delay`(기본 30초)로 Ready가 오락가락하는 파드를 걸러 냅니다. startupProbe나 readinessProbe가 기동 부하가 끝난 뒤에 통과하게 두는 것이 좋습니다.

**여러 지표.** 지표마다 desiredReplicas를 계산해 가장 큰 값을 씁니다. 어떤 지표를 가져오지 못했는데 나머지 지표가 줄이자고 하면 줄이지 않습니다. 늘리자는 지표가 하나라도 있으면 늘립니다.

**정책 계산.** `periodSeconds`는 "지난 이 기간 동안 바꾼 양"을 세는 창입니다. 줄이기 정책이 `Pods 4 / 60초`와 `Percent 10 / 60초` 둘이고 `selectPolicy`가 기본(Max)이면, replicas 80에서는 10%인 8개가 더 커서 8개를 줄입니다. 72가 되면 7.2를 올림해 8개, 40개 이하로 내려가면 10%가 4보다 작아져 4개씩 줄입니다. `periodSeconds` 최댓값은 1800초입니다.

**HPA를 잠시 멈추기.** 대상 Deployment의 replicas를 0으로 두고 HPA의 minReplicas가 1 이상이면 HPA는 `ScalingActive=False`로 손을 뗍니다. 점검 중에 HPA를 지우지 않고 멈추는 방법입니다.

**VPA 추천의 근거.** recommender는 CPU 사용량 표본을 시간에 따라 가중치를 줄여 가며 히스토그램에 쌓고, 메모리는 기간별 최대 사용량과 OOM 기록을 반영합니다. Target은 대략 높은 분위수에 여유를 더한 값이고 Lower·Upper Bound는 신뢰 구간입니다. `InPlaceOrRecreate` 모드는 추천값이 범위를 벗어났거나, 빠른 OOM이 났거나, 12시간 넘게 돈 파드에서 추천값과 10% 넘게 차이 날 때 바꾸기를 시도합니다. 추천값이 가장 큰 노드보다 커지면 새 파드가 Pending이 될 수 있어 `maxAllowed`로 상한을 둡니다.

**Cluster Autoscaler와 축소.** 축소 후보 노드에서 파드를 옮길 때 PodDisruptionBudget을 지키고, 컨트롤러 없이 만든 파드가 있으면 그 노드를 비우지 않는 것이 기본 동작입니다. 1200초 요청을 처리 중인 ingest-api 파드도 노드 축소 때 옮겨질 수 있으므로 유예 시간 설정이 여기에도 적용됩니다.

참고한 공식 문서 (2026년 12월 확인, Kubernetes v1.37 기준)

- Horizontal Pod Autoscaling: https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/
- HorizontalPodAutoscaler Walkthrough: https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/
- Vertical Pod Autoscaling: https://kubernetes.io/docs/concepts/workloads/autoscaling/vertical-pod-autoscale/
- Autoscaling Workloads: https://kubernetes.io/docs/concepts/workloads/autoscaling/
- Node Autoscaling: https://kubernetes.io/docs/concepts/cluster-administration/node-autoscaling/
- kubectl autoscale(`--cpu`, `--cpu-percent` deprecated): https://kubernetes.io/docs/reference/kubectl/generated/kubectl_autoscale/
- Feature gate HPAConfigurableTolerance(1.37 GA), HPAScaleToZero(1.37 beta): https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- metrics-server: https://github.com/kubernetes-sigs/metrics-server
- VPA 기능과 알려진 제약(HPA와 같은 지표 금지, InPlaceOrRecreate 단계): https://github.com/kubernetes/autoscaler/tree/master/vertical-pod-autoscaler/docs
- VPA 릴리스(1.8.1): https://github.com/kubernetes/autoscaler/releases
- Cluster Autoscaler FAQ: https://github.com/kubernetes/autoscaler/blob/master/cluster-autoscaler/FAQ.md
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
