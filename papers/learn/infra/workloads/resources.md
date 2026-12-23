---
title: 리소스 요청과 제한 (requests, limits)
sidebar_position: 4
sidebar_custom_props:
  short: 리소스 요청·제한
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ResourcesNoRequests from '@site/src/components/viz/infra/workloads/ResourcesNoRequests';
import ResourcesLimitEffects from '@site/src/components/viz/infra/workloads/ResourcesLimitEffects';
import Term from '@site/src/components/Term';

컨테이너마다 CPU와 메모리를 얼마나 쓸지 적어 두는 칸이 `resources`이고 그 안에 두 값이 들어갑니다. <Term>requests</Term>는 "이만큼은 내 몫으로 잡아 달라"는 예약이고 <Term>limits</Term>는 "이 이상은 쓰지 못하게 막아 달라"는 상한입니다. 기초 편의 예제 매니페스트에는 이 칸이 없습니다. 이 페이지는 `ingest-api`에 이 칸을 채우면서 값이 스케줄링과 실행 중의 동작을 어떻게 바꾸는지 따라갑니다.

이런 상황에서 쓰입니다.

- **파드가 Pending에서 멈춤**: Events에 `Insufficient memory`가 찍힙니다. requests를 노드가 받아 줄 수 없다는 뜻입니다.
- **RESTARTS가 늘고 Last State가 OOMKilled**: 메모리 limits를 넘었습니다. → [장애 확인](../kubernetes/troubleshooting.md)
- **이유 없이 응답이 느려짐**: CPU limits에 걸려 실행이 멈췄다 풀리기를 반복하고 있을 수 있습니다.
- **노드 메모리가 모자랄 때 어떤 파드가 먼저 쫓겨나는지** 정해야 할 때
- **namespace 하나가 클러스터 자원을 다 가져가지 못하게** 막아야 할 때
- **오토스케일링을 켤 때**: CPU 비율을 계산하려면 requests가 있어야 합니다. → [오토스케일링](./autoscaling.md)

## 문제점

`resources`를 비워 둔 채로 운영하면 어떤 일이 생기는지 봅니다. 노드 한 대에서 파드가 쓸 수 있는 메모리가 7.5Gi라고 합시다. 낮에는 문제없다가 밤에 `reindex` CronJob이 돌면서 `agent-api`와 벡터 DB `vector-db`가 한꺼번에 메모리를 많이 쓰기 시작합니다.

<ResourcesNoRequests />

그림 왼쪽은 <Term>스케줄러</Term>가 이 노드를 보는 방식입니다. 스케줄러는 실제 사용량이 아니라 파드가 적어 낸 requests의 합으로 노드의 남은 자리를 셉니다. 네 파드 모두 requests가 없으니 합은 0이고, 스케줄러 눈에는 7.5Gi가 통째로 비어 있습니다. 그래서 파드를 더 놓아도 된다고 판단합니다.

오른쪽은 같은 시각의 실제 사용량입니다. ingest-api 1.1Gi, agent-api 2.6Gi, vector-db 3.2Gi, reindex 0.9Gi를 더하면 7.8Gi로 노드가 줄 수 있는 양을 넘습니다. 이때부터는 노드의 kubelet이 파드를 골라 내보내거나 커널이 프로세스를 강제로 끝냅니다. 누가 먼저 끝날지는 뒤에서 볼 QoS 클래스가 정하는데, requests가 없는 파드는 모두 가장 먼저 내보내지는 등급입니다. 1200초짜리 요청을 처리하던 ingest-api가 하필 그 대상이 되면 EAI가 보낸 문서가 중간에 끊깁니다.

문제는 두 가지입니다. 스케줄러가 노드에 얼마나 들어갈지 알 수 없었고, 노드가 모자랄 때 지켜야 할 파드를 가릴 기준도 없었습니다. requests와 limits가 이 두 정보를 줍니다.

## requests와 limits

ingest-api 컨테이너에 값을 채운 모습입니다. 값을 어떻게 정했는지는 뒤의 [ingest-api 값 정하기](#ingest-api-값-정하기)에서 계산합니다.

```yaml
spec:
  template:
    spec:
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261216.092613
          resources:
            requests: {cpu: 250m, memory: 768Mi}   # 스케줄러가 자리를 잡을 때 쓰는 값
            limits:   {cpu: "1", memory: 1280Mi}   # 실행 중 넘지 못하게 막는 값
```

두 값은 쓰는 주체가 다릅니다.

- **requests**: 스케줄러가 파드를 놓을 노드를 고를 때 씁니다. 노드에 놓인 뒤에는 이 양만큼은 이 컨테이너 몫으로 잡혀 있습니다. 노드에 여유가 있으면 requests보다 더 써도 됩니다.
- **limits**: 노드의 kubelet과 리눅스 커널이 실행 중에 지킵니다. CPU와 메모리가 넘었을 때 반응이 서로 다른데, 뒤에서 따로 봅니다.

`resources`는 파드가 아니라 컨테이너마다 적습니다. 파드 하나에 컨테이너가 둘이면 파드의 requests는 둘을 더한 값입니다. limits만 적고 requests를 비우면 쿠버네티스가 limits 값을 requests에 그대로 복사합니다.

### 단위: CPU millicore, 메모리 Mi와 M

CPU 1은 노드의 CPU 코어(가상 머신이면 vCPU) 하나를 다 쓰는 양입니다. 그보다 작은 양은 1000분의 1 단위인 <Term>millicore</Term>로 적고 `m`을 붙입니다. `250m`은 코어 4분의 1, `"1"`과 `1000m`은 같은 값입니다. `0.25`처럼 소수로 적어도 되지만 `m` 표기가 읽기 쉽습니다. 가장 작은 단위는 `1m`입니다.

메모리는 바이트 단위이고 접미사가 두 계열입니다.

| 표기 | 뜻 | 바이트 |
|---|---|---|
| `768Mi` | 768 × 2²⁰ (mebibyte) | 805,306,368 |
| `768M` | 768 × 10⁶ (megabyte) | 768,000,000 |
| `1Gi` | 2³⁰ | 1,073,741,824 |
| `1G` | 10⁹ | 1,000,000,000 |

`1Gi`가 `1G`보다 약 7% 큽니다. 앱 설정이 MiB로 계산돼 있다면 `Mi`, `Gi`로 맞춰 적습니다. 대소문자도 중요합니다. `memory: 768m`이라고 쓰면 768 밀리바이트, 곧 0.768바이트라는 뜻이 됩니다. 오류는 나지 않고 컨테이너가 뜨자마자 메모리 한도에 걸립니다.

### 스케줄러는 requests만 본다

노드가 파드에 내줄 수 있는 양은 `kubectl describe node`에서 확인합니다. 전체 용량(Capacity)에서 운영체제와 kubelet 몫으로 떼어 둔 양을 뺀 값이 <Term>allocatable</Term>이고, 스케줄러는 이 값을 기준으로 셉니다.

```text
$ kubectl describe node node-2
Allocatable:
  cpu:     4
  memory:  7680Mi
...
Allocated resources:
  Resource  Requests      Limits
  --------  --------      ------
  cpu       3250m (81%)   6 (150%)
  memory    6Gi (80%)     11Gi (146%)
```

`Allocated resources`의 Requests 칸이 이미 놓인 파드들의 requests 합입니다. 여기에 ingest-api 파드 하나(250m, 768Mi)를 더 놓을 수 있는지 계산해 봅니다.

- CPU: 3250m + 250m = 3500m. allocatable 4000m 이하라 통과
- 메모리: 6Gi(6144Mi) + 768Mi = 6912Mi. 7680Mi 이하라 통과

둘 다 통과해야 이 노드가 후보가 됩니다. requests가 2Gi인 파드라면 6144 + 2048 = 8192Mi로 넘치므로 이 노드에는 놓이지 않습니다. 모든 노드에서 이렇게 넘치면 파드는 Pending으로 남고 Events에 `Insufficient memory`가 찍힙니다. 노드의 실제 사용량이 아무리 적어도 결과는 같습니다.

Limits 칸이 150%인 점도 봐 둡니다. 스케줄러는 limits의 합을 보지 않으므로 limits는 노드 용량을 넘게 적혀도 됩니다. 이를 오버커밋(overcommit)이라고 합니다. 모든 파드가 동시에 limits까지 쓰지는 않는다는 가정에 기대는 셈이고 그 가정이 깨지는 날이 위 그림의 밤입니다.

CPU requests는 노드 CPU가 붐빌 때 나눠 갖는 비율로도 쓰입니다. 코어가 다 찬 노드에서 requests가 250m인 파드와 750m인 파드가 함께 CPU를 더 달라고 하면 남은 시간을 대략 1대 3으로 나눠 받습니다.

## limits를 넘으면: CPU는 느려지고 메모리는 끝난다

같은 "한도 초과"라도 CPU와 메모리는 결과가 다릅니다. CPU는 나눠 쓰다 잠시 멈춰도 되는 자원이라 속도만 떨어지고 메모리는 이미 쥔 것을 돌려받을 수 없어 프로세스를 끝내는 방법밖에 없기 때문입니다.

<ResourcesLimitEffects />

위 그림은 CPU limits가 `500m`인 컨테이너입니다. 리눅스는 CPU 시간을 100ms 단위로 끊어 관리하고 `500m`은 100ms마다 50ms까지만 CPU를 쓸 수 있다는 뜻입니다. 단일 스레드로 CPU 시간이 200ms 필요한 일, 예를 들어 큰 JSON을 파싱하는 일을 맡겼다고 합시다. limits가 없으면 200ms에 끝납니다. `500m`이면 50ms 일하고 50ms 쉬기를 네 번 반복해 400ms 걸립니다. 이렇게 한도에 걸려 기다리는 것을 <Term>CPU throttling</Term>이라고 합니다. 컨테이너는 재시작되지 않고 로그에도 남지 않습니다. 응답 시간만 늘어서 원인을 찾기 어렵습니다.

아래 그림은 메모리 limits가 `1280Mi`인 ingest-api입니다. 큰 첨부를 처리하는 요청이 겹쳐 사용량이 1280Mi를 넘는 순간 커널의 OOM killer가 컨테이너를 끝냅니다. kubelet은 컨테이너를 다시 띄우고 `kubectl describe pod`의 Last State에 `OOMKilled`와 종료 코드 137이 남습니다. 처리 중이던 요청은 모두 끊깁니다. 재시작된 컨테이너는 같은 파드 안에서 다시 뜨므로 파드 이름과 IP는 그대로입니다. 종료 코드를 읽는 법은 [장애 확인](../kubernetes/troubleshooting.md)에 있습니다.

정리하면 CPU limits는 "느려짐"을, 메모리 limits는 "재시작"을 대가로 노드의 다른 파드를 지킵니다.

## QoS 클래스와 노드 메모리 압박

쿠버네티스는 requests와 limits를 적은 모양을 보고 파드마다 <Term>QoS 클래스</Term>를 하나 붙입니다. 노드 메모리가 모자랄 때 누구를 먼저 내보낼지 가늠하는 등급입니다.

| 클래스 | 조건 | 이 시스템의 예 |
|---|---|---|
| Guaranteed | 모든 컨테이너가 CPU와 메모리 둘 다 requests = limits | `vector-db`: requests와 limits 모두 cpu 2, memory 8Gi |
| Burstable | Guaranteed는 아니지만 컨테이너 하나라도 CPU나 메모리 requests 또는 limits가 있음 | `ingest-api`: requests 768Mi, limits 1280Mi |
| BestEffort | 어느 컨테이너에도 CPU·메모리 requests와 limits가 없음 | 기초 편 예제 매니페스트 그대로의 파드 |

limits만 적어도 requests가 같은 값으로 복사되므로 Guaranteed가 됩니다. 클래스는 파드 상태에 적혀 있습니다.

```bash
kubectl -n rag get pods -o custom-columns=NAME:.metadata.name,QOS:.status.qosClass
```

노드에서 사용 가능한 메모리가 kubelet의 한계값 밑으로 떨어지면(리눅스 기본값은 100Mi) kubelet이 파드를 골라 노드에서 내보냅니다. 이것을 <Term>축출</Term>(eviction)이라고 합니다. kubelet이 고르는 순서는 이렇습니다.

1. 메모리 사용량이 requests를 넘은 파드가 먼저입니다. 이들 사이에서는 우선순위(PriorityClass)가 낮은 파드가 먼저이고 우선순위가 같으면 requests를 많이 넘은 파드가 먼저입니다.
2. 사용량이 requests 안에 있는 파드는 마지막이고 우선순위 순서로 고릅니다.

BestEffort는 requests가 0이라 조금만 써도 1번에 들어가고 Guaranteed는 limits = requests라 넘을 수가 없어 2번에 남습니다. QoS 클래스 순서대로 쫓겨난다고 기억해도 대체로 맞는 이유입니다. 다만 kubelet이 직접 보는 것은 클래스가 아니라 "requests를 얼마나 넘었나"입니다.

숫자로 확인해 봅니다. 우선순위가 모두 같은 노드에 이런 파드가 있습니다.

| 파드 | 클래스 | requests | 사용량 | requests 초과분 |
|---|---|---|---|---|
| log-agent | BestEffort | 0 | 200Mi | 200Mi |
| ingest-api | Burstable | 768Mi | 1100Mi | 332Mi |
| agent-api | Burstable | 2Gi | 1.6Gi | 없음 |
| vector-db | Guaranteed | 8Gi | 7Gi | 없음 |

첫 번째 대상은 BestEffort인 log-agent가 아니라 초과분이 332Mi로 더 큰 ingest-api입니다. 그다음이 log-agent이고 requests 안에서 쓰고 있는 agent-api와 vector-db는 맨 뒤입니다. ingest-api를 지키고 싶다면 메모리 requests를 실제 사용량에 가깝게 올리거나 우선순위를 높입니다.

축출과 OOMKilled는 다른 일입니다. 축출은 kubelet이 파드를 통째로 내보내는 것이라 파드 상태가 `Failed`, 이유가 `Evicted`로 남고 Deployment가 새 파드를 만들어 다른 노드에 놓을 수 있습니다. OOMKilled는 커널이 컨테이너 프로세스를 끝내는 것이라 같은 파드 안에서 컨테이너만 다시 뜹니다. kubelet의 축출이 늦으면 커널 OOM이 먼저 일어나는데, 이때도 QoS 클래스에 따라 커널이 고르는 순서가 정해져 있습니다(아래 details).

## ingest-api 값 정하기

값은 감으로 정하지 않고 재서 정합니다. 클러스터에 metrics-server가 있으면 `kubectl top`으로 컨테이너별 현재 사용량을 볼 수 있습니다. metrics-server는 [오토스케일링](./autoscaling.md)에서 다룹니다.

```bash
kubectl -n rag top pod -l app=ingest-api --containers
```

ingest-api는 <Term>gunicorn</Term> 워커 프로세스 2개가 스레드를 3개씩 써서 요청을 동시에 6개까지 받습니다. 부하를 걸어 잰 값이 이렇다고 합시다.

- gunicorn 주 프로세스: 50Mi
- 워커 프로세스 하나(앱을 불러온 상태): 200Mi
- 큰 첨부를 처리하는 요청 하나가 더 쓰는 양: 최대 120Mi
- CPU: 평소 80m, JSON 파싱이 몰릴 때 400m 안팎

메모리부터 계산합니다.

- 평소(요청 2개 처리 중): 50 + 200 × 2 + 120 × 2 = 690Mi
- 최악(6자리가 모두 큰 첨부): 50 + 200 × 2 + 120 × 6 = 1170Mi

requests는 평소 값에 여유를 둬 768Mi, limits는 최악 값에 10% 남짓 더해 1280Mi로 잡았습니다. 이렇게 하면 노드에 촘촘히 놓을 수 있지만 사용량이 768Mi를 넘는 동안에는 앞에서 본 축출 순서의 앞쪽에 섭니다. 요청 하나가 20분씩 걸리는 서비스라 중간에 끊기는 비용이 크다면 메모리 requests를 limits와 같은 1280Mi로 올리는 쪽이 안전합니다. 노드 자리를 더 쓰는 대신 사용량이 requests를 넘지 않으니 축출 순서의 뒤로 갑니다.

CPU는 requests를 250m로 두었습니다. limits는 `"1"`로 넉넉히 두어 파싱이 몰려도 throttling이 거의 일어나지 않게 했습니다. CPU limits를 아예 두지 않는 팀도 있습니다. 놀고 있는 CPU를 끝까지 쓸 수 있고 붐빌 때는 requests 비율로 나눠 갖기 때문입니다. 다만 namespace에 뒤에서 볼 LimitRange 기본값이 있으면 limits가 자동으로 붙습니다.

워커 수를 정할 때 흔히 생기는 실수가 하나 있습니다. gunicorn 문서는 워커 수를 코어 수의 2~4배로 권하는데, 설정 파일에서 `multiprocessing.cpu_count() * 2 + 1`처럼 계산하면 컨테이너 안에서도 노드 전체의 코어 수가 나옵니다. CPU limits는 이 값에 반영되지 않습니다. 16코어 노드라면 워커가 33개 뜨고 33 × 200Mi = 6.6Gi를 쓰려다 기동하자마자 OOMKilled가 됩니다. 워커 수는 `--workers 2`처럼 고정하거나, gunicorn이 기본값으로 읽는 `WEB_CONCURRENCY` 환경 변수로 넘깁니다.

## LimitRange: namespace의 기본값과 범위

팀원 모두가 `resources`를 빠짐없이 적으리라 기대하기는 어렵습니다. <Term>LimitRange</Term>는 namespace 안의 컨테이너에 기본값을 채우고 허용 범위를 정하는 객체입니다.

```yaml
apiVersion: v1
kind: LimitRange
metadata: {name: rag-defaults, namespace: rag}
spec:
  limits:
    - type: Container
      defaultRequest: {cpu: 100m, memory: 256Mi}   # requests를 안 적으면 이 값
      default:        {cpu: 500m, memory: 512Mi}   # limits를 안 적으면 이 값
      min:            {cpu: 50m,  memory: 64Mi}
      max:            {cpu: "2",  memory: 4Gi}
```

이 LimitRange가 있는 `rag`에 `resources`가 빈 파드를 만들면 requests 100m/256Mi, limits 500m/512Mi가 채워져 BestEffort 대신 Burstable이 됩니다. `max`를 넘는 값을 적은 파드는 API 서버가 `403 Forbidden`으로 거절합니다.

알아 둘 점이 셋 있습니다.

- **파드를 만들 때만 적용됩니다.** LimitRange를 새로 만들거나 고쳐도 이미 떠 있는 파드는 그대로입니다. 다음에 파드가 새로 만들어질 때 반영됩니다.
- **기본값끼리 맞는지 확인하지 않습니다.** 컨테이너가 requests.memory 768Mi만 적고 limits를 비우면 limits에 기본값 512Mi가 들어가 requests보다 작아집니다. 이 파드는 `must be less than or equal to memory limit` 오류로 거절됩니다. requests를 적을 때는 limits도 함께 적습니다.
- **limits만 적은 경우**에는 requests가 limits 값으로 복사되고 `defaultRequest`는 쓰이지 않습니다.

## ResourceQuota: namespace 전체의 합계

LimitRange가 컨테이너 하나를 본다면 <Term>ResourceQuota</Term>는 namespace 전체의 합을 봅니다. 여러 팀이 클러스터 하나를 나눠 쓸 때 `rag` namespace가 쓸 수 있는 총량을 정합니다.

```yaml
apiVersion: v1
kind: ResourceQuota
metadata: {name: rag-quota, namespace: rag}
spec:
  hard:
    requests.cpu: "4"
    requests.memory: 8Gi
    limits.cpu: "8"
    limits.memory: 16Gi
    pods: "20"
    persistentvolumeclaims: "5"
```

```text
$ kubectl -n rag describe quota rag-quota
Resource          Used    Hard
--------          ----    ----
limits.memory     9Gi     16Gi
requests.memory   7Gi     8Gi
...
```

Quota가 걸리면 두 가지가 달라집니다.

**첫째, CPU나 메모리를 quota에 넣었다면 새 파드는 그 자원의 requests나 limits를 꼭 적어야 합니다.** 기초 편 매니페스트처럼 `resources`가 빈 Deployment를 apply하면 Deployment 자체는 만들어지지만 파드가 생기지 않습니다. ReplicaSet의 Events에 `failed quota: rag-quota: must specify ...` 같은 문구가 남습니다(문구는 버전마다 조금씩 다릅니다). LimitRange를 함께 두면 기본값이 채워지므로 이 문제가 없어집니다.

**둘째, 합계가 넘치는 파드는 만들어지지 않습니다.** 위 상태에서 requests.memory 사용량은 7Gi입니다. ingest-api 4개(768Mi × 4 = 3Gi)와 agent-api 2개(2Gi × 2 = 4Gi)의 합입니다. 여기서 롤링 업데이트를 하면 새 파드가 먼저 하나 더 뜹니다(→ [파드와 디플로이먼트](../kubernetes/pod-deployment.md)).

- ingest-api 업데이트: 7Gi + 768Mi = 7.75Gi. 8Gi 이하라 진행됩니다.
- agent-api 업데이트: 7Gi + 2Gi = 9Gi. 8Gi를 넘어 새 파드가 거절되고 롤링 업데이트가 멈춥니다.

이때 ReplicaSet Events에는 `exceeded quota: rag-quota, requested: requests.memory=2Gi, used: requests.memory=7Gi, limited: requests.memory=8Gi` 꼴의 문구가 남습니다. quota는 평소 사용량에 롤링 업데이트의 maxSurge만큼 여유를 더해 잡습니다.

## 실행 중인 파드의 값 바꾸기

예전에는 requests와 limits를 바꾸려면 파드를 새로 만들어야 했습니다. Deployment의 template을 고치면 롤링 업데이트로 새 파드가 뜨는 방식입니다. 지금도 이 방식이 기본입니다.

<Term>in-place resize</Term>는 떠 있는 파드의 CPU와 메모리 값을 파드를 다시 만들지 않고 바꾸는 기능입니다. Kubernetes v1.35에서 GA(정식)가 되었고 2026년 12월 기준 최신 v1.37에서도 기본으로 켜져 있습니다. 파드의 `resize` 하위 자원을 고칩니다(kubectl v1.32 이상).

```bash
kubectl -n rag patch pod ingest-api-7c9d8b6f5d-x2k8q --subresource resize --patch \
  '{"spec":{"containers":[{"name":"ingest-api","resources":{"requests":{"cpu":"500m"},"limits":{"cpu":"2"}}}]}}'
```

컨테이너마다 `resizePolicy`로 값이 바뀔 때 재시작할지 정합니다. 기본은 `NotRequired`(재시작 없이 바로 적용)입니다. Python 프로세스는 늘어난 메모리 한도를 알아서 쓰지만 시작할 때 메모리 크기를 정하는 런타임(JVM 힙 등)은 메모리에 `RestartContainer`를 줘야 바뀐 값이 쓰입니다.

```yaml
resizePolicy:
  - {resourceName: cpu, restartPolicy: NotRequired}
  - {resourceName: memory, restartPolicy: RestartContainer}
```

제약도 있습니다.

- QoS 클래스는 바뀌지 않습니다. Guaranteed 파드는 바꾼 뒤에도 requests = limits여야 하고 BestEffort 파드에는 값을 새로 넣을 수 없습니다.
- 노드에 자리가 없으면 바로 적용되지 않고 파드 상태에 `PodResizePending`(이유 `Deferred`)이 붙은 채 기다립니다. 노드 allocatable 자체를 넘는 값은 API 서버가 처음부터 거절합니다.
- Deployment가 만든 파드를 이렇게 고치면 template과 실제 파드가 달라집니다. 파드가 다시 만들어지면 template 값으로 돌아갑니다. 손으로 쓰기보다는 [VPA](./autoscaling.md)의 `InPlaceOrRecreate` 모드처럼 도구가 쓰도록 둡니다.

## 시험에서는

CKAD 커리큘럼은 "requests, limits, quotas"와 "resource requirements 정의"를, CKA는 "Pod admission and scheduling(limits 등)"과 "리소스 사용량 모니터링"을 다룹니다(2026년 12월 기준 시험 환경 Kubernetes v1.37). 시험장에서는 YAML을 처음부터 쓰기보다 명령으로 만들고 고칩니다.

```bash
# Deployment 컨테이너에 값 넣기
kubectl -n rag set resources deployment/ingest-api -c ingest-api \
  --requests=cpu=250m,memory=768Mi --limits=cpu=1,memory=1280Mi

# ResourceQuota 만들기
kubectl -n rag create quota rag-quota \
  --hard=requests.cpu=4,requests.memory=8Gi,limits.cpu=8,limits.memory=16Gi,pods=20

# LimitRange는 create 명령이 없다. 필드 이름을 확인하고 문서 예제를 고쳐 쓴다
kubectl explain limitrange.spec.limits

# 사용량과 배정 현황
kubectl top pod -A --sort-by=memory
kubectl describe node node-2 | grep -A 8 "Allocated resources"
kubectl get pod <이름> -o jsonpath='{.status.qosClass}'
```

자주 틀리는 지점입니다.

- `memory: 500m`처럼 메모리에 소문자 `m`을 씁니다. `500Mi`를 뜻했다면 오답입니다.
- `resources`를 파드의 `spec` 바로 아래에 적습니다. 컨테이너 항목 안에 적어야 합니다.
- quota가 있는 namespace에서 `resources` 없이 Deployment를 만들고 "생성됨"만 보고 넘어갑니다. `kubectl get pods`로 파드가 실제로 떴는지 봅니다.
- Deployment의 파드를 `kubectl edit pod`로 고치려 합니다. template을 고쳐야 다음 파드에도 남습니다.

## 정리

1. requests는 스케줄러가 노드를 고를 때 쓰는 예약, limits는 실행 중 넘지 못하는 상한
   - 스케줄러는 실제 사용량이 아니라 노드 allocatable과 requests의 합을 비교
   - limits만 적으면 requests가 같은 값으로 복사됨
2. 단위: CPU `250m` = 0.25코어, 메모리 `Mi`(2²⁰)와 `M`(10⁶)은 다르고 소문자 `m`은 밀리바이트
3. CPU limits를 넘으면 throttling(느려짐), 메모리 limits를 넘으면 OOMKilled(컨테이너 재시작, 종료 코드 137)
4. QoS 클래스: Guaranteed(requests = limits), Burstable, BestEffort(아무것도 없음)
   - 노드 메모리 압박 시 kubelet은 requests를 넘은 파드부터, 우선순위와 초과분 순으로 축출
5. 값은 재서 정함. gunicorn 워커 수는 노드 코어 수로 계산하지 말고 고정
6. LimitRange는 컨테이너 기본값과 범위, ResourceQuota는 namespace 합계. 둘 다 파드를 만들 때 검사
   - quota는 롤링 업데이트의 maxSurge 여유까지 포함해 잡음
7. in-place resize는 v1.35부터 GA. QoS 클래스는 바뀌지 않고 Deployment 파드는 template이 기준

## 퀴즈

<Quiz items={[
  {ask: 'allocatable이 cpu 4, memory 7680Mi인 노드에 이미 놓인 파드들의 requests 합이 cpu 3500m, memory 6Gi입니다. requests가 cpu 600m, memory 1Gi인 파드를 이 노드에 놓을 수 있습니까?', opts: ['놓을 수 있다. 메모리 합이 7Gi로 7680Mi보다 작다', '놓을 수 없다. CPU 합이 4100m로 4000m를 넘는다', '놓을 수 있다. 실제 CPU 사용량이 낮으면 스케줄러가 허용한다'], ans: 1, why: '메모리는 6144Mi + 1024Mi = 7168Mi로 통과하지만 CPU가 3500m + 600m = 4100m로 allocatable 4000m를 넘습니다. 스케줄러는 두 자원이 모두 들어가야 후보로 삼고, 실제 사용량은 보지 않습니다.'},
  {ask: '같은 우선순위의 파드 셋이 있는 노드에 메모리 압박이 왔습니다. A는 BestEffort로 300Mi 사용, B는 Burstable로 requests 1Gi에 사용 1.5Gi, C는 Guaranteed로 requests·limits 2Gi에 사용 1.8Gi입니다. kubelet이 가장 먼저 축출하는 파드는?', opts: ['A. BestEffort가 항상 먼저다', 'B. requests 초과분이 512Mi로 A의 300Mi보다 크다', 'C. 사용량이 가장 크다'], ans: 1, why: 'kubelet은 먼저 사용량이 requests를 넘은 파드(A, B)를 고르고, 우선순위가 같으면 초과분이 큰 순서로 내보냅니다. A는 300Mi, B는 1.5Gi − 1Gi = 512Mi를 넘었으니 B가 먼저입니다. C는 requests 안에서 쓰고 있어 마지막입니다.'},
  {ask: 'rag namespace에 LimitRange(default memory 512Mi, defaultRequest 256Mi)가 있습니다. 컨테이너에 requests.memory: 768Mi만 적고 limits는 비운 Deployment를 apply했더니 파드가 생기지 않습니다. 이유는?', opts: ['LimitRange가 limits에 기본값 512Mi를 넣어 requests 768Mi보다 작아졌다', 'LimitRange가 requests를 256Mi로 덮어썼다', 'limits가 없는 파드는 BestEffort라 거절된다'], ans: 0, why: 'LimitRange는 비어 있는 limits에 default 값을 넣지만, 그 값이 적어 둔 requests보다 작은지 확인하지 않습니다. limits 512Mi < requests 768Mi인 파드는 must be less than or equal to memory limit 오류로 거절됩니다. requests를 적을 때 limits도 함께 적으면 됩니다.'},
]} />

## 영상으로 보기

- [[따배쿠] 5-6 쿠버네티스 Pod - Pod에 Resource 할당하기 (CPU/memory requests, limits)](https://www.youtube.com/watch?v=lxCtyWPsb-0): TTABAE-LEARN, 약 26분

<details>
<summary>더 깊이: allocatable 계산, CFS quota, 커널 OOM의 순서, 파드 단위 resources, 참고한 공식 문서</summary>

**allocatable 계산.** `Allocatable = Capacity − kubeReserved − systemReserved − 축출 한계값`입니다. 8Gi 노드에서 kubeReserved 메모리 300Mi, systemReserved 200Mi, 축출 한계값 100Mi라면 파드가 쓸 수 있는 양은 8192 − 300 − 200 − 100 = 7592Mi입니다. 값은 kubelet 설정(KubeletConfiguration)으로 정하고 배포판마다 기본값이 다릅니다.

**CFS quota.** 리눅스 CFS 스케줄러는 cgroup마다 `cpu.max`(cgroup v2)에 "주기당 쓸 수 있는 시간/주기"를 둡니다. 쿠버네티스 기본 주기는 100ms이고 CPU limits가 `500m`이면 `50000 100000`, `"2"`이면 `200000 100000`입니다. limits가 `"2"`인 컨테이너에서 스레드 4개가 동시에 돌면 25ms 만에 200ms 몫을 다 써서 남은 75ms를 멈춰 있게 됩니다. 평균 CPU 사용률은 낮아 보이는데 지연이 튀는 이유가 이것입니다. CPU requests는 `cpu.weight`(v1에서는 `cpu.shares`)가 되어 붐빌 때의 비율을 정합니다.

**커널 OOM의 순서.** kubelet이 축출할 틈 없이 메모리가 바닥나면 커널의 OOM killer가 움직입니다. kubelet은 컨테이너마다 `oom_score_adj`를 Guaranteed −997, BestEffort 1000, Burstable은 `min(max(2, 1000 − 1000 × 메모리 requests / 노드 메모리), 999)`로 둡니다. 8Gi 노드에서 requests 768Mi인 ingest-api는 1000 − 1000 × 768 / 8192 ≈ 906입니다. requests가 작을수록 먼저 끝납니다. cgroup v2 노드에서 kubelet은 기본으로 `memory.oom.group`을 켜므로(kubelet 설정 `singleProcessOOMKill` 기본 false) OOM이 나면 워커 하나가 아니라 컨테이너의 프로세스 전체가 함께 끝납니다. gunicorn 워커 하나만 죽고 주 프로세스가 새 워커를 띄우는 cgroup v1 시절과 다릅니다.

**파드 단위 resources.** `spec.resources`에 파드 전체의 requests와 limits를 적고 컨테이너들이 그 안에서 나눠 쓰게 하는 기능입니다. `PodLevelResources` 기능 게이트로 v1.34에서 beta가 되어 기본으로 켜져 있고, 2026년 12월(v1.37) 기준 아직 beta입니다. 사이드카가 많은 파드에서 컨테이너마다 값을 쪼개는 수고를 덜어 줍니다.

**Memory QoS.** cgroup v2의 `memory.high`로 limits에 도달하기 전에 메모리 할당을 늦추는 기능입니다. v1.37에서 beta로 기능 게이트가 기본으로 켜졌지만, kubelet 설정의 `memoryThrottlingFactor`를 따로 주지 않으면 실제 동작은 일어나지 않습니다.

**ephemeral-storage.** 컨테이너 로그와 쓰기 가능한 레이어, emptyDir가 쓰는 노드 디스크도 `ephemeral-storage`로 requests와 limits를 줄 수 있습니다. 넘으면 OOM 대신 kubelet이 파드를 축출합니다. 덤프 파일은 PVC에 쓰므로 여기에 포함되지 않습니다.

참고한 공식 문서 (2026년 12월 확인, Kubernetes v1.37 기준)

- Resource Management for Pods and Containers: https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/
- Pod Quality of Service Classes: https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/
- Node-pressure Eviction: https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/
- Limit Ranges: https://kubernetes.io/docs/concepts/policy/limit-range/
- Configure Default Memory Requests and Limits for a Namespace: https://kubernetes.io/docs/tasks/administer-cluster/manage-resources/memory-default-namespace/
- Resource Quotas: https://kubernetes.io/docs/concepts/policy/resource-quotas/
- Configure Memory and CPU Quotas for a Namespace: https://kubernetes.io/docs/tasks/administer-cluster/manage-resources/quota-memory-cpu-namespace/
- Resize CPU and Memory Resources assigned to Containers: https://kubernetes.io/docs/tasks/configure-pod-container/resize-container-resources/
- Feature gate InPlacePodVerticalScaling(1.35 GA), PodLevelResources(1.34 beta), MemoryQoS(1.37 beta): https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- Reserve Compute Resources for System Daemons: https://kubernetes.io/docs/tasks/administer-cluster/reserve-compute-resources/
- Kubelet Configuration(singleProcessOOMKill): https://kubernetes.io/docs/reference/config-api/kubelet-config.v1beta1/
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum
- gunicorn workers 설정(WEB_CONCURRENCY): https://gunicorn.org/reference/settings/

</details>
