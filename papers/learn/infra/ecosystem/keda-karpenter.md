---
title: KEDA와 카펜터 (KEDA, Karpenter)
sidebar_position: 13
sidebar_custom_props:
  short: KEDA·Karpenter
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KedaKarpenterTwoLayers from '@site/src/components/viz/infra/eco/KedaKarpenterTwoLayers';
import KedaKarpenterPendingFlow from '@site/src/components/viz/infra/eco/KedaKarpenterPendingFlow';
import Term from '@site/src/components/Term';

쿠버네티스의 오토스케일(부하에 맞춰 자동으로 늘리고 줄이기)은 두 층으로 나뉩니다. 위층은 파드를 몇 개 띄울지 정하고, 아래층은 그 파드를 올릴 노드(서버)를 몇 대 둘지 정합니다. <Term>KEDA</Term>는 위층 도구로, CPU 사용률 대신 큐에 쌓인 메시지 수나 Prometheus 쿼리 결과 같은 바깥 값을 보고 파드 수를 정합니다. 아무 일이 없으면 0개까지 줄이기도 합니다. <Term>Karpenter</Term>와 <Term>Cluster Autoscaler</Term>는 아래층 도구로, 자리가 없어 대기 중인 파드를 보고 노드를 새로 만들고 비거나 덜 쓰이는 노드를 지웁니다.

예제 시스템에서는 이런 장면에 쓰입니다.

- **큐 길이에 맞춰 워커 늘리기**: 아침마다 외부 시스템이 문서를 한꺼번에 보내 색인 요청이 수천 건 밀립니다. 큐에 남은 건수를 보고 색인 워커를 늘렸다가 다 비면 0개로 줄입니다.
- **업무 시간에만 늘려 두기**: agent-api를 평일 9시부터 18시까지는 4개로 두고 밤에는 1개로 줄입니다.
- **늘어난 파드가 들어갈 노드 마련하기**: 파드 수만 늘리면 노드가 모자라 Pending에 머뭅니다. 노드를 자동으로 붙이고, 밤에 비면 지워 비용을 줄입니다.
- **싼 스팟 노드에 배치 작업 몰기**: 중간에 끊겨도 다시 하면 되는 색인 워커는 할인된 스팟 노드에, 오래 걸리는 요청을 받는 ingest-api는 일반 노드에 둡니다.

파드 수를 CPU·메모리로 조절하는 기본 HPA는 [오토스케일링](../workloads/autoscaling.md)에서 다룹니다. 이 페이지는 그 위에 더해 쓰는 KEDA와, 그 아래에서 노드를 맡는 도구를 다룹니다.

## 문제점

예제 시스템을 조금 바꿔 봅시다. ingest-api가 받은 문서를 agent-api에 곧바로 넘기면 요청 하나가 첨부 다운로드와 색인이 끝날 때까지 이어져서 오래 걸립니다(그래서 `API_TIMEOUT`이 1200초입니다). 대신 ingest-api는 받은 요청을 Kafka 토픽 `rag-ingest`에 넣고 바로 답하고 새 Deployment `index-worker`가 토픽에서 메시지를 꺼내 색인한다고 합시다. 토픽에 쌓였지만 아직 아무 워커도 꺼내 가지 않은 메시지 수를 <Term>consumer lag</Term>라고 부릅니다.

아침 9시에 외부 시스템이 문서를 몰아 보내 lag가 1,000까지 올라갔습니다. 아래 그림이 그 순간입니다.

<KedaKarpenterTwoLayers />

첫 번째 문제는 파드 층에서 생깁니다. 기본 HPA는 파드의 CPU 사용률을 봅니다. 그런데 index-worker는 일의 대부분이 원격 저장소에서 파일을 받고 agent-api의 응답을 기다리는 시간이라 CPU는 30%도 쓰지 않습니다. 큐가 1,000건 밀려 있어도 HPA는 늘릴 이유를 찾지 못합니다. 반대로 큐가 비어도 최소 1개는 남겨 둡니다. 파드 수를 정할 진짜 기준인 lag는 쿠버네티스 바깥(Kafka)에 있습니다.

두 번째 문제는 노드 층에서 생깁니다. lag를 보고 index-worker를 10개로 늘렸다고 해도, 노드 A·B에 남은 자리는 4칸뿐이라 6개만 뜨고 4개는 `Pending`에 머뭅니다. 스케줄러는 파드를 둘 노드를 고를 뿐 노드를 만들지는 않습니다. 반대로 밤에 파드가 모두 빠져도 노드는 그대로 남아 비용이 나갑니다.

그래서 두 층을 따로 자동화합니다.

| 층 | 무엇을 바꾸나 | 기준이 되는 값 | 도구 |
| --- | --- | --- | --- |
| 파드 층 | Deployment의 `replicas` | CPU·메모리(HPA), 큐 길이·쿼리 결과·시각(KEDA) | HPA, KEDA |
| 노드 층 | 노드 대수와 종류 | 스케줄되지 못한 파드, 덜 쓰이는 노드 | Cluster Autoscaler, Karpenter |

두 층은 서로를 직접 부르지 않습니다. 파드 층이 replicas를 올리면 스케줄러가 자리를 찾고, 자리가 없어 Pending이 생기면 노드 층이 그것을 보고 움직입니다. 둘을 이어 주는 것은 파드의 `resources.requests`입니다. 스케줄러도, 노드 층 도구도 "이 파드가 CPU와 메모리를 얼마 요청했는가"로 자리를 계산하므로 requests가 없으면 둘 다 엉뚱하게 움직입니다. requests를 정하는 법은 [리소스 요청과 제한](../workloads/resources.md)에서 다룹니다.

## KEDA: 이벤트로 파드 수 정하기

KEDA(Kubernetes Event-driven Autoscaling)는 CNCF 졸업 프로젝트로, 2026년 12월 기준 최신은 2.21입니다. 클러스터에 설치하면 operator(사용자 정의 객체를 지켜보며 대신 일하는 컨트롤러)와 metrics server가 뜨고, 우리는 <Term>ScaledObject</Term>라는 객체만 만들면 됩니다.

KEDA가 HPA를 대신하는 것은 아닙니다. ScaledObject를 만들면 KEDA가 `keda-hpa-<이름>`이라는 HPA를 만들어 두고, 파드 1개와 N개 사이의 조절은 그 HPA에 맡깁니다. KEDA가 직접 하는 일은 두 가지입니다.

- **바깥 값을 HPA가 읽을 수 있게 내놓기**: HPA는 쿠버네티스 API로 들어오는 메트릭만 읽습니다. KEDA metrics server가 Kafka, Prometheus 같은 곳(KEDA에서는 scaler라고 부르고, 70가지가 넘습니다)에서 값을 읽어 외부 메트릭(external metrics) API로 내놓습니다.
- **0과 1 사이를 맡기**: 할 일이 없으면 파드를 0개로 내리고, 일이 생기면 1개로 올립니다. 이 판단을 activation이라고 부릅니다.

### ScaledObject 만들기

index-worker를 lag 기준으로 늘리는 ScaledObject입니다.

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: {name: index-worker, namespace: rag}
spec:
  scaleTargetRef: {name: index-worker}   # 같은 namespace의 Deployment 이름
  pollingInterval: 30                    # 값을 읽는 간격(초). 기본 30
  cooldownPeriod: 300                    # 일이 끊긴 뒤 0개로 내리기까지 기다림(초). 기본 300
  minReplicaCount: 0                     # 기본 0
  maxReplicaCount: 12                    # 기본 100
  triggers:
    - type: kafka
      metadata:
        bootstrapServers: kafka.data.svc:9092
        consumerGroup: index-worker      # index-worker가 쓰는 consumer group
        topic: rag-ingest
        lagThreshold: "100"              # 파드 하나가 맡을 lag. 기본 10
        activationLagThreshold: "5"      # lag가 이 값을 넘어야 0 → 1. 기본 0
```

Kafka에 계정이 필요하면 `TriggerAuthentication` 객체에 Secret을 연결하고 trigger에서 `authenticationRef`로 가리킵니다. 비밀번호를 metadata에 그대로 적지 않습니다.

적용한 뒤에는 두 객체를 함께 봅니다.

```text
$ kubectl -n rag get scaledobject,hpa        # 일부 열 생략
NAME                                READY   ACTIVE   ...
scaledobject.keda.sh/index-worker   True    True

NAME                                                        REFERENCE                 TARGETS         MINPODS   MAXPODS   REPLICAS
horizontalpodautoscaler.autoscaling/keda-hpa-index-worker   Deployment/index-worker   100/100 (avg)   1         12        10
```

HPA의 MINPODS가 0이 아니라 1인 점을 보세요. 1 밑은 HPA가 아니라 KEDA가 맡기 때문입니다. `ACTIVE`가 True면 lag가 activation 기준을 넘었다는 뜻입니다.

### lag로 파드 수 계산하기

Kafka scaler는 consumer group의 lag를 모든 파티션에 걸쳐 더한 값을 HPA에 넘기고, 목표는 "파드 하나당 평균 `lagThreshold`"로 둡니다. 그래서 원하는 파드 수는 이렇게 나옵니다.

```text
원하는 파드 수 = 올림(전체 lag ÷ lagThreshold)
             = 올림(1,000 ÷ 100) = 10
```

lag가 1,050이면 10.5를 올림해 11개, 150이면 2개입니다. 여기에 두 가지 상한이 붙습니다.

- **maxReplicaCount**: 12로 적었으니 lag가 5,000이어도 12개에서 멈춥니다.
- **파티션 수**: Kafka는 한 consumer group 안에서 파티션 하나를 파드 하나에만 줍니다. 파티션보다 파드가 많으면 남는 파드는 받을 파티션이 없어 놉니다. 그래서 KEDA는 기본으로 파드 수를 토픽의 파티션 수 이하로 묶습니다. `rag-ingest`의 파티션이 6개라면 lag 1,000에서도 6개까지만 늘고, maxReplicaCount 12는 의미가 없습니다. 더 늘리고 싶으면 파티션부터 늘립니다.

### 0으로 줄이기

`minReplicaCount: 0`이면 lag가 `activationLagThreshold`(5) 이하로 내려간 상태가 `cooldownPeriod`(300초) 동안 이어질 때 KEDA가 파드를 0개로 내립니다. 밤새 index-worker가 하나도 없으니 그만큼 노드 자원이 빕니다. 다음 날 lag가 6이 되면 KEDA가 다음 polling(최대 30초 뒤)에서 1개를 띄우고 그 뒤는 HPA가 이어받습니다.

대가는 첫 메시지의 지연입니다. 0개에서 깨어나려면 polling을 기다리고, 파드가 뜨고, 이미지를 받고, readiness를 통과해야 합니다. 노드까지 없으면 노드가 생길 때까지 더 기다립니다. 메시지가 몇 분 늦어도 되는 색인 워커에는 맞고, 요청을 바로 받아야 하는 ingest-api 같은 HTTP API에는 맞지 않습니다. HTTP 요청 자체를 붙잡아 두고 깨우는 KEDA HTTP add-on이 따로 있지만 별도 설치가 필요합니다.

1개와 N개 사이의 축소는 cooldownPeriod가 아니라 HPA가 맡습니다. HPA는 기본으로 최근 5분 동안 나온 계산값 중 가장 큰 값을 써서 천천히 줄입니다. 이 동작을 바꾸려면 ScaledObject의 `advanced.horizontalPodAutoscalerConfig.behavior`에 HPA의 `behavior`를 그대로 적습니다.

쿠버네티스 1.37부터는 HPA만으로도 0까지 내릴 수 있습니다. `HPAScaleToZero` 기능이 beta가 되어 기본으로 켜졌고, Object나 External 메트릭을 쓰는 HPA에 `minReplicas: 0`을 적을 수 있습니다. 다만 그 External 메트릭을 내놓는 어댑터는 여전히 따로 설치해야 해서, 큐나 쿼리를 기준으로 삼는다면 KEDA가 어댑터와 activation을 한 번에 해 주는 편이 간단합니다.

### 다른 trigger: Prometheus와 cron

trigger는 Kafka만 있는 것이 아닙니다. ingest-api를 초당 요청 수로 늘리고 싶다면 Prometheus 쿼리를 씁니다.

```yaml
  triggers:
    - type: prometheus
      metadata:
        serverAddress: http://prometheus.monitoring.svc:9090
        query: sum(rate(http_requests_total{namespace="rag", service="ingest-api"}[2m]))
        threshold: "20"          # 파드 하나가 맡을 초당 요청 수
```

쿼리 결과가 초당 90건이면 올림(90 ÷ 20) = 5개입니다. 메트릭을 어떻게 모으는지는 [Prometheus와 Grafana](./prometheus.md)에서 다룹니다.

시각으로 정할 때는 cron trigger를 씁니다. agent-api를 평일 업무 시간에 4개로 두는 예입니다.

```yaml
  minReplicaCount: 1
  triggers:
    - type: cron
      metadata:
        timezone: Asia/Seoul
        start: 0 9 * * 1-5       # 평일 09:00부터
        end: 0 18 * * 1-5        # 18:00까지
        desiredReplicas: "4"
```

trigger를 여러 개 적으면 HPA가 trigger마다 원하는 수를 계산해 가장 큰 값을 씁니다. cron으로 4개를 깔아 두고 Prometheus 쿼리가 6개를 원하면 6개가 됩니다.

### ScaledJob: 메시지마다 Job 하나

Deployment를 늘렸다 줄이는 방식에는 약점이 있습니다. HPA가 파드를 줄일 때는 어느 파드가 일하는 중인지 모르고 하나를 골라 종료 신호를 보냅니다. 메시지 하나를 처리하는 데 20분이 걸린다면 그 작업이 중간에 끊깁니다. 밤마다 도는 전체 재색인처럼 오래 걸리는 일이 이렇습니다.

<Term>ScaledJob</Term>은 파드 수를 조절하는 대신, 쌓인 메시지만큼 [Job](../workloads/jobs.md)을 만듭니다. Job은 일을 끝내면 스스로 끝나므로 축소 때문에 잘릴 일이 없습니다.

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledJob
metadata: {name: reindex, namespace: rag}
spec:
  jobTargetRef:
    backoffLimit: 2
    template:
      spec:
        restartPolicy: Never
        containers:
          - name: reindex
            image: registry.example.com/team/agent-api:20261216.092613
            args: ["reindex", "--one-message"]   # 메시지 하나를 처리하고 끝나는 모드
  pollingInterval: 30
  maxReplicaCount: 5             # 동시에 돌 Job 수의 상한
  triggers:
    - type: kafka
      metadata: {bootstrapServers: kafka.data.svc:9092, consumerGroup: reindex, topic: rag-reindex, lagThreshold: "1"}
```

정리하면 짧은 메시지를 계속 처리하는 소비자는 ScaledObject, 오래 걸리고 끊기면 안 되는 작업 단위는 ScaledJob입니다.

### 흔한 실수

- **HPA와 ScaledObject를 같은 Deployment에 함께 둠**: KEDA가 만든 HPA와 직접 만든 HPA가 서로 replicas를 바꿔 숫자가 출렁입니다. 하나만 둡니다. CPU 기준도 필요하면 ScaledObject에 `type: cpu` trigger를 함께 적습니다.
- **매니페스트에 replicas를 남겨 둠**: Deployment 파일에 `replicas: 1`이 적혀 있으면 apply나 GitOps 동기화 때마다 1로 돌아갔다가 KEDA가 다시 올립니다. 오토스케일 대상의 매니페스트에서는 replicas를 지웁니다.
- **파티션 수를 잊음**: maxReplicaCount를 아무리 올려도 파티션 수를 넘지 못합니다.
- **종료 처리 없이 축소**: 축소될 때 파드는 SIGTERM을 받습니다. 처리 중인 메시지를 마치고 offset을 커밋한 뒤 끝나도록 앱이 SIGTERM을 처리하게 하고 `terminationGracePeriodSeconds`를 처리 시간보다 길게 둡니다. 그래도 같은 메시지를 두 번 처리할 수 있으니 색인은 같은 문서를 다시 넣어도 결과가 같게 만듭니다.
- **requests 없이 배포**: 노드 층 도구는 requests로 노드 크기를 계산합니다. requests가 없으면 노드가 하나도 늘지 않거나 너무 작은 노드가 생깁니다.

## 노드 층: Pending 파드가 노드를 얻기까지

파드 층이 replicas를 늘린 뒤 노드 층이 이어받는 과정을 한 단계씩 넘겨 보세요. 마지막 step까지 가면 줄어드는 과정도 나옵니다.

<KedaKarpenterPendingFlow />

그림의 흐름을 단계별로 보면 이렇습니다.

1. **step 2**: lag 1,000을 본 HPA가 replicas를 10으로 바꿉니다. 파드 층은 30초 안에 반응합니다.
2. **step 3**: 스케줄러가 빈 칸 4개를 채우고 남은 4개가 Pending이 됩니다. 여기까지는 노드 층 도구가 없어도 똑같이 일어납니다.
3. **step 4~5**: 노드 층 도구가 Pending 파드를 보고 노드를 요청합니다. 인스턴스가 부팅하고 kubelet이 등록할 때까지 걸리는 시간이 파드 층보다 훨씬 깁니다. 그래서 급한 서비스는 노드에 약간의 여유를 남겨 두기도 합니다.
4. **step 6**: 새 노드에 파드가 놓이고 이미지를 받은 뒤 Running이 됩니다.
5. **step 7~9**: lag가 빠지면 HPA가 천천히 줄이고, KEDA가 0으로 내리고, 빈 노드를 노드 층 도구가 지웁니다.

노드 층 도구는 두 가지가 널리 쓰입니다. step 4에서 무엇을 하느냐가 다릅니다.

### Cluster Autoscaler

Cluster Autoscaler(CA)는 쿠버네티스 SIG Autoscaling이 만드는 오래된 도구입니다. 노드를 직접 고르지 않고 클라우드의 **노드 그룹** 대수를 조절합니다. 노드 그룹은 같은 인스턴스 종류의 서버를 몇 대에서 몇 대까지 둘지 정한 묶음으로, AWS의 Auto Scaling Group, GCP의 Managed Instance Group, Azure의 VM Scale Set이 여기에 해당합니다. GKE와 AKS에서는 노드 풀 설정에서 켜는 내장 기능으로 들어 있습니다.

- **늘릴 때**: 10초마다(`--scan-interval`) 스케줄되지 못한 파드를 찾습니다. 노드 그룹마다 "이 그룹에 노드를 하나 더하면 파드가 들어가는가"를 흉내 내 보고 들어가는 그룹이 여럿이면 expander(고르는 규칙. least-waste, price, priority 등)로 하나를 골라 대수를 늘립니다.
- **줄일 때**: 노드에 올라간 파드들의 requests 합이 노드 allocatable(파드에 줄 수 있는 몫)의 50% 밑이고(`--scale-down-utilization-threshold` 0.5), 그 상태가 10분 이어지며(`--scale-down-unneeded-time` 10m), 그 노드의 파드를 다른 노드로 옮길 수 있으면 노드를 비우고 지웁니다. 노드를 막 늘린 뒤 10분 동안은 줄이지 않습니다(`--scale-down-delay-after-add`).

작은 숫자로 따라가 봅시다. 노드 B의 allocatable CPU가 3.9코어이고, 그 위에 agent-api(요청 0.9코어) 하나만 남았습니다. 0.9 ÷ 3.9 ≈ 23%로 50% 밑입니다. 10분 동안 이 상태가 이어지고 노드 A에 0.9코어 자리가 있으면, CA는 agent-api를 내보내고(evict) 노드 B를 지웁니다. 반대로 요청 합이 2.1코어라면 54%라서 후보가 되지 않습니다. 실제 사용량이 아니라 requests로 계산한다는 점이 중요합니다.

이런 파드가 있으면 노드를 지우지 못합니다.

- PodDisruptionBudget 때문에 지금 내보낼 수 없는 파드
- Deployment 같은 컨트롤러 없이 직접 만든 파드(지우면 다시 생기지 않음)
- hostPath나 디스크를 쓰는 emptyDir처럼 노드 로컬 저장소를 쓰는 파드
- `cluster-autoscaler.kubernetes.io/safe-to-evict: "false"` annotation이 붙은 파드
- PDB 없는 kube-system 파드

CA의 한계는 노드 그룹에서 옵니다. 그룹마다 인스턴스 종류가 정해져 있어서, GPU 파드용, 메모리 큰 파드용, 스팟용 그룹을 미리 다 만들어 두어야 합니다. 4코어 그룹만 있는데 6코어를 요청하는 파드가 오면 영원히 Pending입니다.

### Karpenter

Karpenter는 노드 그룹 없이 파드를 보고 인스턴스를 직접 고릅니다. AWS가 시작했고 지금은 쿠버네티스 SIG Autoscaling의 하위 프로젝트로, 2026년 12월 기준 최신은 v1.15(LTS는 v1.14)입니다. 노드 그룹 대신 두 객체를 둡니다.

- <Term>NodePool</Term>: 어떤 노드를 만들어도 되는지의 허용 범위입니다. 인스턴스 계열, 스팟 허용 여부, 가용 영역, 전체 CPU 상한, 줄이는 규칙을 적습니다.
- **NodeClass**: 클라우드별 세부 설정입니다. AWS는 `EC2NodeClass`(서브넷, 보안 그룹, AMI), Azure는 `AKSNodeClass`입니다.

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: {name: default}
spec:
  template:
    spec:
      nodeClassRef: {group: karpenter.k8s.aws, kind: EC2NodeClass, name: default}
      requirements:
        - {key: karpenter.sh/capacity-type, operator: In, values: ["on-demand"]}
        - {key: karpenter.k8s.aws/instance-category, operator: In, values: ["c", "m", "r"]}
      expireAfter: 720h          # 노드 최대 수명. 기본 720h(30일)
  limits: {cpu: "64"}            # 이 NodePool이 만드는 노드의 CPU 합 상한
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized
    consolidateAfter: 1m
```

step 4에서 Karpenter는 몇 초 동안 Pending 파드를 모은 뒤, 그 파드들의 requests 합과 nodeSelector·affinity·toleration을 모두 만족하는 인스턴스 종류를 NodePool이 허용하는 범위에서 찾고 그중 싼 것으로 노드를 만듭니다. 만든 노드는 NodeClaim이라는 객체로 추적합니다. 6코어 파드가 오면 8코어 인스턴스를, GPU를 요청하면 GPU 인스턴스를 고릅니다. 그룹을 미리 만들 필요가 없습니다.

줄이는 일은 disruption이라고 부르고 여러 갈래가 있습니다.

- <Term>consolidation</Term>: 노드를 지우거나 더 싼 노드로 바꿀 수 있는지 계속 계산합니다. `WhenEmpty`는 빈 노드만, `WhenEmptyOrUnderutilized`(기본)는 파드를 다른 노드로 옮기고 지우거나 작은 노드로 바꾸는 것까지 합니다. 최근 버전에는 파드 이동을 줄이는 `Balanced` 정책도 있고 EKS Auto Mode는 쿠버네티스 1.37부터 새 NodePool의 기본을 `Balanced`로 바꿨습니다. `consolidateAfter`는 노드에 파드가 오가지 않은 채 이 시간이 지나야 고려한다는 뜻입니다.
- **drift**: NodePool이나 NodeClass를 고쳐서(예: AMI 변경) 이미 떠 있는 노드가 설정과 달라지면 새 노드로 바꿉니다.
- **expiration**: `expireAfter`가 지난 노드를 바꿉니다. 노드가 오래 살아 패치가 밀리는 것을 막습니다.

이 교체가 한꺼번에 일어나면 위험하므로 NodePool의 `disruption.budgets`로 동시에 흔들 노드 수를 제한합니다. 적지 않으면 노드의 10%입니다.

**지원하는 클라우드는 꼭 확인합니다.** Karpenter 본체는 클라우드 중립이지만 실제 노드를 만드는 부분은 클라우드마다 provider가 따로 있습니다. 2026년 12월 기준으로 이렇습니다.

- **AWS**: 원조 provider입니다. EKS Auto Mode가 Karpenter를 바탕으로 노드를 관리하므로, Auto Mode를 쓰면 설치 없이 NodePool만 다룹니다.
- **Azure**: AKS의 노드 자동 프로비저닝(Node Auto Provisioning)이 Karpenter Azure provider로 돌아가고 `AKSNodeClass`를 씁니다. AKS Automatic에는 기본으로 켜져 있습니다. Windows 노드 풀은 지원하지 않습니다.
- **그 밖**: Karpenter 저장소 README에 GCP, Oracle Cloud, IBM Cloud, Alibaba Cloud, Cluster API 등의 provider가 올라 있지만 GCP를 비롯해 대부분 해당 클라우드나 커뮤니티가 따로 관리합니다. GKE는 자체 기능(노드 자동 프로비저닝과 Autopilot)을 씁니다. 온프레미스라면 Cluster API provider나 CA를 봅니다.

### 둘 중 무엇을 쓰나

| 항목 | Cluster Autoscaler | Karpenter |
| --- | --- | --- |
| 단위 | 미리 만든 노드 그룹의 대수 | 파드에 맞춰 고른 노드 하나하나 |
| 인스턴스 종류 | 그룹마다 고정 | NodePool이 허용한 범위에서 매번 고름 |
| 줄이는 기준 | requests 50% 미만이 10분 | 빈 노드, 덜 쓰는 노드, 더 싼 조합(consolidation), drift, 수명 |
| 지원 범위 | 대부분의 클라우드와 Cluster API | AWS·Azure는 공식, 나머지는 provider마다 다름 |
| 잘 맞는 곳 | GKE·AKS 기본 노드 풀, 노드 종류가 한두 가지인 클러스터 | EKS, 파드 크기가 제각각이거나 스팟을 섞는 클러스터 |

한 클러스터에서 둘을 함께 켜면 같은 Pending 파드를 보고 둘 다 노드를 만들 수 있으니 하나만 씁니다.

## 줄일 때 서비스 지키기: PodDisruptionBudget

노드 층 도구가 노드를 지울 때는 그 노드의 파드를 먼저 내보냅니다. ingest-api 파드 3개 중 2개가 하필 지울 노드에 있었다면, 두 개를 한꺼번에 내보내는 순간 요청을 받을 파드가 1개로 줄어듭니다. 이것을 막는 객체가 <Term>PodDisruptionBudget</Term>(PDB)입니다.

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: {name: ingest-api, namespace: rag}
spec:
  maxUnavailable: 1                          # 또는 minAvailable: 2 (둘 중 하나만)
  selector: {matchLabels: {app: ingest-api}}
```

PDB는 "자발적인 중단" 때 지켜야 할 최소 가용 수를 적습니다. 자발적인 중단은 노드 비우기(drain), 오토스케일러의 노드 삭제, 클러스터 업그레이드처럼 사람이나 자동화가 일부러 일으키는 중단입니다. 이런 도구는 파드를 그냥 지우지 않고 Eviction API로 "내보내도 되는지" 묻고, API 서버는 PDB를 어기는 요청을 거절합니다. 하드웨어 고장이나 커널 패닉 같은 비자발적 중단은 막지 못합니다.

ingest-api replicas 3, `maxUnavailable: 1`로 따라가 봅시다.

```text
$ kubectl -n rag get pdb ingest-api
NAME         MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
ingest-api   N/A             1                 1                     2d
```

1. 지울 노드에 ingest-api 파드 2개가 있습니다. 첫 번째 eviction은 허용됩니다(ALLOWED DISRUPTIONS 1 → 0).
2. 두 번째 eviction은 거절됩니다. 도구는 잠시 뒤 다시 시도합니다.
3. Deployment가 다른 노드에 새 파드를 띄우고, 그 파드가 Ready가 되면 다시 건강한 파드가 3개라 허용 수가 1이 됩니다.
4. 이제 두 번째 파드를 내보내고 노드를 지웁니다.

이 과정 내내 Ready인 ingest-api는 2개 이상입니다. Ready 판단은 readiness probe가 하므로 [상태 검사](../kubernetes/probes.md)가 제대로 되어 있어야 PDB도 의미가 있습니다.

PDB의 흔한 실수는 너무 꽉 묶는 것입니다. replicas 1에 `minAvailable: 1`을 걸면 허용 수가 늘 0이라 그 파드가 있는 노드는 영원히 비울 수 없습니다. Karpenter consolidation도, CA 축소도, 노드 업그레이드도 그 노드 앞에서 멈춥니다. 매니지드 서비스는 결국 강제로 진행하기도 하는데, 예를 들어 AKS는 지원이 끝난 버전을 자동으로 올릴 때 노드 비우기를 막는 PDB를 무시할 수 있다고 문서에 적어 두었습니다. 내보내면 안 되는 파드는 PDB로 꽁꽁 묶기보다 replicas를 2 이상으로 늘리는 편이 낫습니다.

PDB는 개수를 지킬 뿐, 지금 처리 중인 일을 지켜 주지는 않습니다. index-worker가 20분짜리 메시지를 처리하는 중에 노드를 비우면 그 일은 잘립니다. Karpenter에서는 이런 파드에 `karpenter.sh/do-not-disrupt: "true"` annotation을 달아 consolidation과 drift 대상에서 빼고 CA에서는 `cluster-autoscaler.kubernetes.io/safe-to-evict: "false"`를 답니다. 다만 노드 수명 만료나 스팟 회수는 막지 못합니다.

## 스팟 인스턴스

<Term>스팟 인스턴스</Term>는 클라우드가 남는 서버를 크게 할인해 빌려주는 대신, 필요해지면 짧은 예고 뒤에 회수하는 인스턴스입니다. AWS는 회수 2분 전에 알리고 GKE의 Spot VM은 기본으로 30초의 종료 유예를 줍니다.

예제 시스템의 워크로드를 하나씩 따져 보면 이렇습니다.

- **index-worker: 스팟에 맞습니다.** 끊겨도 커밋하지 않은 메시지는 다른 워커가 다시 처리합니다. 색인이 같은 문서를 두 번 넣어도 결과가 같다면 잃는 것은 처리 시간뿐입니다.
- **ingest-api: 맞지 않습니다.** 요청 하나가 첨부 다운로드까지 최대 1200초 걸립니다. 2분 예고로는 처리 중인 요청을 마칠 수 없어 외부 시스템이 실패를 받습니다.
- **vector-db(StatefulSet): 맞지 않습니다.** 회수될 때마다 디스크를 다른 노드에 다시 붙이고 데이터를 맞추느라 시간이 걸립니다.

Karpenter에서는 NodePool을 나눠 표현합니다. 한 NodePool이 스팟과 온디맨드를 모두 허용하면 Karpenter는 예약 용량, 스팟, 온디맨드 순으로 고르고 스팟을 못 구하면 온디맨드로 넘어갑니다. 스팟만 쓰는 배치 전용 NodePool을 만들고 taint로 다른 파드를 막습니다.

```yaml
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: {name: batch-spot}
spec:
  template:
    metadata: {labels: {workload: batch}}
    spec:
      nodeClassRef: {group: karpenter.k8s.aws, kind: EC2NodeClass, name: default}
      requirements:
        - {key: karpenter.sh/capacity-type, operator: In, values: ["spot"]}
        - {key: karpenter.k8s.aws/instance-category, operator: In, values: ["c", "m"]}
      taints: [{key: workload, value: batch, effect: NoSchedule}]
  limits: {cpu: "32"}
```

index-worker의 파드 template에는 이 노드로 가도록 두 줄을 더합니다.

```yaml
      nodeSelector: {workload: batch}
      tolerations: [{key: workload, operator: Equal, value: batch, effect: NoSchedule}]
```

인스턴스 계열을 넓게 열어 둘수록 좋습니다. 스팟은 종류마다 남는 양이 달라서, 한두 종류로 묶으면 그 종류가 바닥났을 때 노드를 못 구합니다. taint와 toleration, nodeSelector는 [스케줄링](../workloads/scheduling.md)에서 자세히 다룹니다.

## 시험에서는

KEDA, Karpenter, Cluster Autoscaler는 CKA·CKAD 범위가 아닙니다. 2026년 12월 기준 CNCF 커리큘럼(쿠버네티스 v1.37)에서 CKA의 "Configure workload autoscaling"은 기본 HPA를 뜻하므로 [오토스케일링](../workloads/autoscaling.md)을 봅니다. 이 페이지에서 시험과 관련된 부분은 PDB와 노드 비우기입니다. kubeadm 업그레이드 문제에서 노드를 drain할 때 PDB 때문에 멈추는 장면이 나올 수 있습니다.

```bash
# PDB를 명령으로 만들기
kubectl -n rag create poddisruptionbudget ingest-api --selector=app=ingest-api --max-unavailable=1
kubectl -n rag get pdb                      # ALLOWED DISRUPTIONS 열을 본다
kubectl explain pdb.spec                    # 필드 이름이 기억나지 않을 때

# 노드 비우기와 되돌리기
kubectl drain node-b --ignore-daemonsets --delete-emptydir-data
kubectl uncordon node-b
```

시험에서 자주 틀리는 지점은 이렇습니다.

- `minAvailable`과 `maxUnavailable`을 한 PDB에 같이 적으면 거절됩니다. 하나만 씁니다.
- drain이 `Cannot evict pod as it would violate the pod's disruption budget`을 반복하며 멈추면 PDB의 ALLOWED DISRUPTIONS가 0인지 봅니다. 문제에서 PDB를 지우라고 하지 않았다면 replicas를 늘리거나 기다리는 쪽이 맞습니다.
- DaemonSet 파드가 있는 노드는 `--ignore-daemonsets` 없이는 drain이 진행되지 않습니다.

## 정리

1. 오토스케일은 두 층
   - 파드 층(HPA, KEDA)이 replicas를 정하고 노드 층(CA, Karpenter)이 Pending 파드를 보고 노드를 정함
   - 둘을 잇는 것은 파드의 requests
2. KEDA는 바깥 값으로 파드 수를 정함
   - ScaledObject를 만들면 `keda-hpa-<이름>` HPA가 생기고 1↔N은 HPA, 0↔1은 KEDA가 맡음
   - Kafka는 올림(lag ÷ lagThreshold), 다만 파티션 수와 maxReplicaCount를 넘지 못함
   - 0으로 줄이면 비용은 줄지만 첫 메시지가 늦음. HTTP API보다 큐 소비자에 맞음
   - 오래 걸리고 끊기면 안 되는 일은 ScaledJob
3. Cluster Autoscaler는 노드 그룹 대수를 조절
   - requests 합이 allocatable의 50% 미만인 상태가 10분 이어지면 축소 후보
4. Karpenter는 NodePool 범위 안에서 인스턴스를 직접 고름
   - consolidation, drift, expiration으로 줄이고 budgets로 속도를 제한
   - AWS·Azure 외 클라우드는 provider 상태를 확인
5. 축소 중 가용성은 PodDisruptionBudget
   - Eviction API를 쓰는 자발적 중단만 막음. replicas 1에 minAvailable 1은 노드를 영원히 묶음
6. 스팟은 끊겨도 다시 하면 되는 워크로드에만

## 퀴즈

<Quiz items={[
  {ask: 'index-worker의 ScaledObject가 lagThreshold 100, maxReplicaCount 20이고, 토픽 rag-ingest의 파티션은 6개입니다. lag가 1,800일 때 index-worker는 몇 개가 됩니까? (allowIdleConsumers는 기본값)', opts: ['18개', '20개', '6개'], ans: 2, why: '계산값은 올림(1,800 ÷ 100) = 18개지만, 한 consumer group에서 파티션 하나는 파드 하나에만 가므로 KEDA는 기본으로 파드 수를 파티션 수 이하로 묶습니다. 그래서 6개입니다. 더 늘리려면 파티션부터 늘려야 합니다.'},
  {ask: 'Cluster Autoscaler 기본값을 쓰는 클러스터입니다. 노드 X는 allocatable CPU 4코어에 파드 requests 합이 1.6코어, 노드 Y는 4코어에 2.4코어입니다. 두 노드 모두 이 상태로 15분이 지났고, 파드는 다른 노드로 옮길 수 있습니다. 축소 대상이 될 수 있는 노드는?', opts: ['X만', 'Y만', '둘 다'], ans: 0, why: 'X는 1.6 ÷ 4 = 40%로 기본 기준 50% 밑이고 10분 넘게 이어졌으니 후보입니다. Y는 2.4 ÷ 4 = 60%라 후보가 아닙니다. 실제 CPU 사용량이 아니라 requests 합으로 계산합니다.'},
  {ask: 'agent-api가 replicas 1이고 PodDisruptionBudget에 minAvailable: 1이 걸려 있습니다. Karpenter가 이 파드가 있는 빈약한 노드를 consolidation으로 정리하려고 합니다. 어떻게 됩니까?', opts: ['파드를 먼저 다른 노드에 띄운 뒤 옛 파드를 내보내므로 바로 정리된다', 'eviction이 계속 거절되어 그 노드는 consolidation으로 정리되지 않는다', 'PDB는 Karpenter에는 적용되지 않아 바로 정리된다'], ans: 1, why: '건강한 파드 1개에서 minAvailable 1을 빼면 허용되는 중단이 0개라 Eviction API가 거절합니다. Karpenter는 PDB를 지키므로 그 노드는 묶입니다. 노드를 비울 수 있게 하려면 replicas를 2로 늘리고 maxUnavailable: 1 같은 여유를 둡니다.'},
]} />

## 영상으로 보기

- [Kubernetes Autoscaling: HPA vs. VPA vs. Keda vs. CA vs. Karpenter vs. Fargate](https://www.youtube.com/watch?v=hsJ2qtwoWZw): Anton Putra, 약 15분, 영어
- [Karpenter for Kubernetes | Karpenter vs Cluster Autoscaler](https://www.youtube.com/watch?v=FIBc8GkjFU0): Containers from the Couch(AWS), 약 7분, 영어

<details>
<summary>더 깊이: HPA가 External 메트릭을 계산하는 식, KEDA 내부 구조, Karpenter의 스팟 교체, 참고한 공식 문서</summary>

**External 메트릭의 계산**: HPA의 기본 식은 `원하는 수 = 올림(현재 수 × 현재 값 ÷ 목표 값)`입니다. KEDA trigger의 `metricType`은 기본이 `AverageValue`이고, 이때 현재 값은 "전체 값 ÷ 현재 파드 수"입니다. 대입하면 현재 파드 수가 약분되어 `올림(전체 값 ÷ 목표)`만 남습니다. 파드 4개일 때 lag 1,000이면 현재 값 250, 목표 100이라 올림(4 × 250 ÷ 100) = 10입니다. `metricType: Value`로 바꾸면 전체 값을 파드 수로 나누지 않고 목표와 바로 비교하므로, 늘어날수록 값이 줄어드는 메트릭(예: 평균 지연 시간)에 씁니다.

**tolerance**: HPA는 현재 값 ÷ 목표 값이 0.9~1.1 안이면 숫자를 바꾸지 않습니다(기본 10%). 파드 10개에 lag 1,050이면 비율이 1.05라 11개로 늘지 않습니다. 쿠버네티스 1.37에서 정식 기능이 된 설정으로 HPA마다 늘릴 때와 줄일 때의 tolerance를 따로 정할 수 있고, KEDA에서는 `advanced.horizontalPodAutoscalerConfig.behavior` 안에 적습니다.

**KEDA 구성 요소**: keda-operator가 ScaledObject를 지켜보며 HPA를 만들고 activation을 판단합니다. keda-operator-metrics-apiserver가 `external.metrics.k8s.io` API를 맡아 HPA의 질문에 답합니다. 이 API는 클러스터에 하나만 등록할 수 있어서 다른 외부 메트릭 어댑터와 함께 쓰기 어렵습니다. admission webhook은 같은 Deployment를 두 ScaledObject가 가리키는 식의 잘못된 설정을 미리 거릅니다.

**activation과 scaling 기준이 따로인 이유**: lagThreshold(100)는 1↔N에서 파드 하나가 맡을 양이고, activationLagThreshold(5)는 0↔1을 가르는 문턱입니다. 둘을 나눠 두면 lag가 1~5 사이에서 출렁일 때 파드가 0과 1을 오가며 깨었다 잠드는 일을 줄입니다.

**Karpenter의 스팟 처리**: AWS provider는 EC2의 회수 예고, 재조정 권고, 예정된 유지보수 이벤트를 SQS 큐로 받아 해당 노드를 미리 비웁니다. 스팟 노드를 더 싼 스팟 노드로 바꾸는 consolidation은 기본으로 꺼져 있고 `SpotToSpotConsolidation` 기능 플래그로 켭니다. 켜더라도 노드 하나를 바꿀 때는 더 싼 후보 종류가 15개 이상 있어야 하는데, 회수가 잦은 종류로만 옮겨 다니는 것을 막기 위해서입니다.

**Karpenter와 PDB, do-not-disrupt의 범위**: consolidation과 drift는 PDB와 do-not-disrupt annotation을 지킵니다. 노드 수명 만료(expiration), 스팟 회수, 사람이 직접 지운 노드는 이 annotation을 무시합니다. NodePool에 `terminationGracePeriod`를 두면 그 시간이 지난 뒤에는 PDB가 막아도 노드를 비웁니다.

**Cluster Autoscaler의 expander**: 노드 그룹이 여럿일 때 고르는 규칙입니다. `least-waste`는 늘린 뒤 남는 CPU·메모리가 가장 적은 그룹, `priority`는 사람이 매긴 우선순위, `price`는 가장 싼 그룹을 고릅니다. 스팟 그룹을 우선 쓰고 싶으면 priority expander에 스팟 그룹을 높게 둡니다.

참고한 공식 문서 (2026년 12월 확인)

- KEDA ScaledObject 명세(기본값, keda-hpa 이름, cooldownPeriod 범위, v2.21): https://keda.sh/docs/latest/reference/scaledobject-spec/
- KEDA 동작 방식(activation과 scaling 단계): https://keda.sh/docs/latest/concepts/scaling-deployments/
- KEDA Kafka scaler(lagThreshold 기본 10, 파티션 상한): https://keda.sh/docs/latest/scalers/apache-kafka/
- HPA(계산식, 1.37 scale to zero beta): https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/
- 중단과 PodDisruptionBudget: https://kubernetes.io/docs/concepts/workloads/pods/disruptions/
- Cluster Autoscaler FAQ(축소 조건, 기본값, expander): https://github.com/kubernetes/autoscaler/blob/master/cluster-autoscaler/FAQ.md
- Karpenter NodePool(capacity-type 우선순위): https://karpenter.sh/docs/concepts/nodepools/
- Karpenter disruption(consolidation, budgets 10%, expireAfter 720h, v1.15): https://karpenter.sh/docs/concepts/disruption/
- Karpenter provider 목록: https://github.com/kubernetes-sigs/karpenter
- EKS Auto Mode(Karpenter 기반): https://docs.aws.amazon.com/eks/latest/userguide/automode.html
- EKS 1.37 릴리스 노트(Auto Mode Balanced 기본값): https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions-standard.html
- AKS 노드 자동 프로비저닝: https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning
- AKS 지원 버전(플랫폼 업그레이드가 PDB를 무시할 수 있음): https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions
- GKE Spot VM(기본 종료 유예 30초): https://docs.cloud.google.com/kubernetes-engine/docs/concepts/spot-vms
- EC2 스팟 회수 예고(2분): https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html
- CNCF CKA·CKAD 커리큘럼(v1.37): https://github.com/cncf/curriculum

</details>
