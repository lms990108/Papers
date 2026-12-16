---
title: 스케줄링 (scheduling)
sidebar_position: 6
sidebar_custom_props:
  short: 스케줄링
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import SchedulingSpreadProblem from '@site/src/components/viz/infra/workloads/SchedulingSpreadProblem';
import SchedulingFilterScore from '@site/src/components/viz/infra/workloads/SchedulingFilterScore';
import Term from '@site/src/components/Term';

스케줄링은 새 파드를 어느 노드에서 돌릴지 정하는 일입니다. 컨트롤 플레인의 <Term>스케줄러</Term>(kube-scheduler)가 노드가 정해지지 않은 파드를 하나씩 꺼내 알맞은 노드를 고르고 그 노드의 kubelet이 컨테이너를 띄웁니다. 대부분은 스케줄러에 맡겨 두면 되지만 "벡터 DB는 SSD 노드에만", "ingest-api 복제본은 노드마다 하나씩"처럼 원하는 배치가 있으면 파드 spec에 규칙을 적습니다. 이 페이지는 그 규칙들을 예제 시스템에 하나씩 붙여 봅니다.

이런 상황에서 쓰입니다.

- **특정 하드웨어가 있는 노드에만 놓을 때**: `vector-db`를 SSD 노드에 놓습니다.
- **복제본을 여러 노드에 흩어 놓을 때**: 노드 하나가 죽어도 `ingest-api`가 남게 합니다.
- **어떤 노드를 특정 용도로 비워 둘 때**: 일반 파드가 들어오지 못하게 막습니다.
- **자리가 모자랄 때 무엇을 먼저 띄울지 정할 때**: 밤의 `reindex` 배치보다 온라인 API를 먼저 띄웁니다.
- **파드가 Pending인데 Events에 `didn't match`, `untolerated taint`가 보일 때**

## 문제점

ingest-api를 replicas 3으로 늘렸다고 합시다. 노드는 세 대입니다. 파드 3개가 노드마다 하나씩 놓이리라 기대하지만 스케줄러는 그렇게 약속하지 않습니다.

<SchedulingSpreadProblem />

그림 위쪽처럼 node-2와 node-3에 `vector-db`와 `reindex`가 자리를 많이 차지하고 있으면 스케줄러는 여유가 큰 node-1에 세 파드를 모두 놓을 수 있습니다. 스케줄러에는 같은 Deployment의 파드를 흩어 놓으려는 기본 규칙이 있지만, 노드 간 개수 차이를 3까지 봐주는 "되도록" 규칙이라 3개가 한 노드에 모여도 어긋나지 않습니다. 이 상태에서 node-1이 꺼지면 ingest-api는 0개가 되고 새 파드가 다른 노드에 뜰 때까지 EAI의 요청은 모두 실패합니다.

아래쪽은 "같은 앱의 파드는 노드마다 하나"라는 규칙을 적었을 때입니다. 같은 장애에서도 두 파드가 남아 요청을 받습니다. 이 규칙을 적는 방법이 뒤에서 볼 pod anti-affinity와 topologySpreadConstraints입니다. 규칙을 적기 전에 스케줄러가 노드를 고르는 순서부터 봅니다.

## 스케줄러가 노드를 고르는 순서

스케줄러는 파드 하나마다 두 단계를 거칩니다.

1. **filter(거르기)**: 이 파드를 놓을 수 없는 노드를 뺍니다. requests만큼 자리가 없는 노드, 파드가 견디지 못하는 taint가 있는 노드, nodeSelector나 required 규칙에 맞지 않는 노드가 빠집니다. 남은 노드가 없으면 파드는 Pending입니다.
2. **score(점수 매기기)**: 남은 노드마다 점수를 매깁니다. 자원이 넉넉한지, 이미지가 이미 받아져 있는지, preferred 규칙에 얼마나 맞는지 같은 항목을 더합니다. 점수가 가장 높은 노드를 고르고 같으면 그중 하나를 무작위로 고릅니다.

고른 뒤에는 파드의 `spec.nodeName`에 노드 이름을 적습니다. 이것을 binding이라고 하고 그 노드의 kubelet이 이를 보고 컨테이너를 띄웁니다. 아래 그림은 노드 네 대에서 vector-db 파드 하나의 자리를 찾는 과정입니다.

<SchedulingFilterScore />

그림을 따라가면 이렇습니다.

- **node-1**은 컨트롤 플레인 노드라 `node-role.kubernetes.io/control-plane:NoSchedule` taint가 있고 vector-db에는 이를 견디는 toleration이 없어 빠집니다.
- **node-2**는 메모리 requests 합이 이미 커서 vector-db의 requests 8Gi가 들어가지 않습니다.
- **node-3**과 **node-4**는 둘 다 SSD 노드라 남습니다. score 단계에서 남은 자원이 더 많은 node-4가 높은 점수를 받습니다.

어떤 노드도 남지 않으면 Events에 스케줄러가 노드마다 빠진 이유를 세어 남깁니다. 문구는 버전마다 조금씩 다르지만 이런 모양입니다.

```text
Warning  FailedScheduling  default-scheduler  0/4 nodes are available:
  1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: },
  1 Insufficient memory, 2 node(s) didn't match Pod's node affinity/selector. …
```

숫자를 더하면 노드 수와 같아집니다. 노드마다 어느 filter에서 떨어졌는지 읽고 그 규칙이나 노드 쪽을 고칩니다. 자원 부족이면 [리소스 요청과 제한](./resources.md), 나머지는 아래 절들입니다.

## nodeName: 스케줄러를 건너뛰기

파드 spec에 `nodeName`을 직접 적으면 스케줄러는 그 파드를 건너뛰고 적힌 노드의 kubelet이 바로 띄웁니다.

```yaml
spec:
  nodeName: node-3
  containers: [...]
```

스케줄러를 거치지 않으므로 filter도 없습니다. 그 노드의 `NoSchedule` taint와 cordon도 무시됩니다. 다만 kubelet은 자원을 확인하므로 노드에 자리가 없으면 파드는 `OutOfmemory`, `OutOfcpu` 같은 이유로 실패하고, 이름이 틀린 노드를 적으면 파드가 뜨지 않습니다. 평소에는 쓰지 않고 스케줄러가 고장 난 클러스터에서 급히 파드를 띄우거나 직접 만든 스케줄러를 시험할 때 씁니다.

## nodeSelector

노드에는 label이 붙어 있습니다. `kubernetes.io/hostname`, `kubernetes.io/os`, `kubernetes.io/arch`, 클라우드라면 `topology.kubernetes.io/zone` 같은 표준 label이 자동으로 붙고 필요한 것은 직접 붙입니다.

```bash
kubectl label node node-3 disktype=ssd
kubectl label node node-4 disktype=ssd
kubectl get nodes -L disktype
```

<Term>nodeSelector</Term>는 파드가 갈 노드의 label을 `키: 값`으로 적는 가장 간단한 방법입니다. 적은 label을 **모두** 가진 노드만 filter를 통과합니다.

```yaml
# vector-db StatefulSet의 파드 template
spec:
  nodeSelector:
    disktype: ssd
```

## node affinity: required와 preferred

<Term>node affinity</Term>는 nodeSelector를 넓힌 것입니다. 여러 값 중 하나(`In`), 어떤 값만 빼고(`NotIn`), 키가 있기만 하면(`Exists`) 같은 조건을 쓸 수 있고 꼭 지켜야 하는 규칙과 되도록 지키면 좋은 규칙을 나눠 적습니다.

```yaml
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:      # 필수: filter에 쓰임
        nodeSelectorTerms:
          - matchExpressions:
              - {key: disktype, operator: In, values: [ssd, nvme]}
      preferredDuringSchedulingIgnoredDuringExecution:     # 선호: score에 쓰임
        - weight: 50
          preference:
            matchExpressions:
              - {key: topology.kubernetes.io/zone, operator: In, values: [zone-a]}
```

- **required**: 맞지 않는 노드는 filter에서 빠집니다. 맞는 노드가 하나도 없으면 Pending입니다.
- **preferred**: 맞는 노드에 `weight`(1~100)만큼 점수를 더합니다. 맞는 노드가 없어도 다른 노드에 놓입니다. 위 예에서 SSD 노드 node-3(zone-a)과 node-4(zone-b)가 둘 다 남으면 node-3이 50점을 더 받습니다. 다른 점수가 크게 앞서면 node-4가 뽑힐 수도 있습니다.

이름 끝의 `IgnoredDuringExecution`은 "이미 놓인 뒤에는 신경 쓰지 않는다"는 뜻입니다. 파드가 뜬 뒤 노드의 `disktype` label을 지워도 파드는 그 노드에 그대로 남습니다.

조건을 조합하는 규칙도 기억해 둡니다. `nodeSelectorTerms`의 항목끼리는 OR이고 한 항목 안의 `matchExpressions`끼리는 AND입니다. nodeSelector와 node affinity를 함께 적으면 둘 다 맞아야 합니다.

## pod affinity와 anti-affinity: topologyKey

node affinity가 노드의 label을 본다면 pod affinity와 <Term>pod anti-affinity</Term>는 그 노드에 **이미 떠 있는 다른 파드**의 label을 봅니다. "이 파드가 있는 곳 근처에"(affinity) 또는 "이 파드가 있는 곳은 피해서"(anti-affinity)라는 규칙입니다.

"곳"의 범위를 정하는 것이 <Term>topologyKey</Term>입니다. 노드 label의 키를 적으면 그 label 값이 같은 노드들을 한 구역으로 봅니다. `kubernetes.io/hostname`은 노드마다 값이 다르니 구역 = 노드 한 대이고 `topology.kubernetes.io/zone`이면 같은 존의 노드들이 한 구역입니다.

ingest-api를 노드마다 하나씩 놓는 규칙입니다.

```yaml
# ingest-api Deployment의 파드 template
spec:
  affinity:
    podAntiAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        - labelSelector: {matchLabels: {app: ingest-api}}
          topologyKey: kubernetes.io/hostname
```

"`app: ingest-api` 파드가 이미 있는 노드(hostname 구역)에는 놓지 않는다"는 뜻입니다. 노드 세 대에 replicas 3이면 하나씩 들어갑니다. 그런데 replicas를 4로 올리면 네 번째 파드는 갈 곳이 없어 Pending이 됩니다. 노드 수보다 많이 띄울 수 있어야 한다면 `preferred`로 바꾸거나 뒤의 topologySpreadConstraints를 씁니다.

affinity는 반대로 모으는 규칙입니다. agent-api가 vector-db를 자주 부르니 같은 존에 두고 싶다면 이렇게 적습니다.

```yaml
# agent-api Deployment의 파드 template
spec:
  affinity:
    podAffinity:
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 80
          podAffinityTerm:
            labelSelector: {matchLabels: {app: vector-db}}
            topologyKey: topology.kubernetes.io/zone
```

`labelSelector`는 기본으로 같은 namespace의 파드만 봅니다. 다른 namespace를 보려면 `namespaces`나 `namespaceSelector`를 함께 적습니다. pod affinity 계산은 노드 수가 많을수록 무거워서 공식 문서는 노드가 수백 대를 넘는 클러스터에서는 권하지 않습니다.

## taint와 toleration

지금까지는 파드가 노드를 고르는 규칙이었습니다. <Term>taint</Term>는 반대로 노드가 파드를 밀어내는 표시입니다. taint가 붙은 노드에는 그 taint를 견디는 <Term>toleration</Term>이 있는 파드만 들어갈 수 있습니다.

```bash
kubectl taint nodes node-4 dedicated=vector-db:NoSchedule      # 붙이기
kubectl taint nodes node-4 dedicated=vector-db:NoSchedule-     # 끝에 -를 붙이면 떼기
kubectl describe node node-4 | grep -i taints
```

taint는 `키=값:효과` 모양이고 효과는 셋입니다.

| 효과 | 새 파드 | 이미 떠 있는 파드 |
|---|---|---|
| `NoSchedule` | toleration이 없으면 놓지 않음 | 그대로 둠 |
| `PreferNoSchedule` | 되도록 놓지 않음(점수만 깎음) | 그대로 둠 |
| `NoExecute` | toleration이 없으면 놓지 않음 | toleration이 없으면 바로 내보냄 |

파드 쪽 toleration은 이렇게 적습니다. `operator: Equal`이면 키·값·효과가 모두 맞아야 하고 `Exists`면 값 없이 키와 효과만 맞으면 됩니다.

```yaml
# vector-db 파드 template
spec:
  tolerations:
    - {key: dedicated, operator: Equal, value: vector-db, effect: NoSchedule}
  nodeSelector:
    dedicated: vector-db          # 노드에 같은 이름의 label도 붙여 둔다
```

toleration은 "들어가도 된다"는 허락일 뿐 "그 노드로 가라"는 뜻이 아닙니다. toleration만 있는 vector-db 파드는 taint가 없는 다른 노드에도 놓일 수 있습니다. 노드 하나를 vector-db 전용으로 쓰려면 taint로 다른 파드를 막고 label과 nodeSelector(또는 node affinity)로 vector-db를 그 노드로 끌어오는 두 가지를 함께 씁니다.

**컨트롤 플레인 taint.** kubeadm은 컨트롤 플레인 노드에 `node-role.kubernetes.io/control-plane:NoSchedule`을 붙여 일반 파드가 들어오지 못하게 합니다. 노드마다 로그를 모으는 DaemonSet `log-agent`를 컨트롤 플레인 노드에서도 돌리려면 toleration을 줍니다. 실습용 노드 한 대짜리 클러스터라면 이 taint를 떼야 일반 파드가 뜹니다.

```yaml
# log-agent DaemonSet의 파드 template
spec:
  tolerations:
    - {key: node-role.kubernetes.io/control-plane, operator: Exists, effect: NoSchedule}
```

**노드가 죽었을 때의 5분.** 노드가 응답하지 않으면 컨트롤 플레인이 그 노드에 `node.kubernetes.io/unreachable:NoExecute`(또는 `not-ready`) taint를 붙입니다. 그런데 쿠버네티스는 모든 파드에 이 두 taint를 300초 동안 견디는 toleration(`tolerationSeconds: 300`)을 자동으로 넣습니다. 그래서 노드가 죽어도 그 위의 파드는 5분 동안 그대로 있다가 내보내지고 그 뒤에야 Deployment가 다른 노드에 새 파드를 만듭니다. [파드와 디플로이먼트](../kubernetes/pod-deployment.md)에서 본 "노드가 죽으면 새 파드가 뜬다"는 일에 몇 분이 걸리는 이유입니다. 더 빨리 옮기고 싶은 파드는 toleration을 직접 적어 시간을 줄입니다.

## topologySpreadConstraints: maxSkew

<Term>topologySpreadConstraints</Term>는 파드를 구역마다 고르게 흩어 놓는 규칙입니다. anti-affinity가 "한 구역에 하나만"이라면 이것은 "구역 간 개수 차이를 몇 개까지만"입니다. 그 허용 차이가 <Term>maxSkew</Term>입니다.

```yaml
# ingest-api Deployment의 파드 template
spec:
  topologySpreadConstraints:
    - maxSkew: 1
      topologyKey: kubernetes.io/hostname
      whenUnsatisfiable: DoNotSchedule          # 어기게 되면 놓지 않음(기본값)
      labelSelector: {matchLabels: {app: ingest-api}}
      matchLabelKeys: [pod-template-hash]       # 같은 revision의 파드끼리만 셈
```

skew는 "어떤 구역의 파드 수 − 가장 적은 구역의 파드 수"입니다. 노드 세 대에 ingest-api를 하나씩 늘려 가며 계산해 봅니다.

| 파드 | 배치 전 (node-1, 2, 3) | 놓을 수 있는 노드 | 배치 후 |
|---|---|---|---|
| 1번째 | 0, 0, 0 | 셋 다 (놓으면 skew 1) | 1, 0, 0 |
| 2번째 | 1, 0, 0 | node-2, node-3. node-1에 놓으면 2 − 0 = 2라 안 됨 | 1, 1, 0 |
| 3번째 | 1, 1, 0 | node-3만 | 1, 1, 1 |
| 4번째 | 1, 1, 1 | 셋 다 (놓으면 2 − 1 = 1) | 2, 1, 1 |
| 5번째 | 2, 1, 1 | node-2, node-3. node-1이면 3 − 1 = 2라 안 됨 | 2, 2, 1 |

replicas 4에서 pod anti-affinity(required)는 네 번째 파드가 Pending이었지만 maxSkew 1은 2, 1, 1로 놓아 줍니다. 노드 하나가 죽어도 최소 2개가 남습니다.

`whenUnsatisfiable: ScheduleAnyway`로 두면 어기게 되더라도 skew를 줄이는 노드에 점수를 더 줄 뿐 놓기는 합니다. 문제점 절의 기본 규칙이 바로 이것으로, 별도 설정이 없으면 스케줄러는 hostname 기준 maxSkew 3, zone 기준 maxSkew 5의 `ScheduleAnyway` 규칙을 씁니다.

조심할 점이 있습니다.

- `labelSelector`가 파드 자기 label과 맞아야 합니다. 맞지 않으면 자기 자신을 세지 않아 한 노드에 계속 쌓입니다.
- 규칙은 놓을 때만 지켜집니다. 나중에 replicas를 줄이거나 노드가 바뀌어 고르지 않게 되어도 스케줄러가 파드를 옮기지는 않습니다. 다시 고르려면 Descheduler 같은 도구를 씁니다.
- `matchLabelKeys: [pod-template-hash]`를 넣으면 롤링 업데이트 중에 옛 revision 파드는 세지 않고 새 revision 파드끼리 고르게 놓습니다.

## PriorityClass와 선점

자리가 모자랄 때 어떤 파드를 먼저 띄울지 정하는 것이 우선순위입니다. <Term>PriorityClass</Term>는 우선순위 이름과 숫자를 짝지은 클러스터 단위 객체이고 숫자가 클수록 앞섭니다.

```yaml
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata: {name: rag-online}
value: 100000
description: "외부 요청을 받는 API"
---
apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata: {name: rag-batch}
value: 1000
preemptionPolicy: Never          # 자리가 날 때까지 기다리기만 함
description: "밤 재색인 같은 배치"
```

파드 template에 `priorityClassName: rag-online`처럼 적습니다. 사용자가 만드는 PriorityClass 값은 10억 이하이고 그보다 큰 값은 `system-cluster-critical`(2,000,000,000)과 `system-node-critical`(2,000,001,000) 같은 내장 클래스 몫입니다. 아무 클래스도 적지 않은 파드는 `globalDefault: true`인 클래스가 있으면 그 값을, 없으면 0을 받습니다.

우선순위는 두 곳에서 쓰입니다.

1. **대기열 순서**: Pending 파드 중 우선순위가 높은 파드를 먼저 스케줄링합니다.
2. **<Term k="파드 선점">선점</Term>(preemption)**: 높은 우선순위 파드가 어느 노드에도 들어가지 못하면 스케줄러는 우선순위가 낮은 파드 몇 개를 내보내면 들어갈 수 있는 노드를 찾습니다. 찾으면 그 파드들을 종료시키고 새 파드의 `status.nominatedNodeName`에 그 노드를 적어 둡니다.

밤 2시에 `reindex` 파드들이 노드를 채운 상태에서 ingest-api 파드 하나가 다시 떠야 한다고 합시다. ingest-api(100000)는 reindex(1000)보다 높으니 스케줄러가 reindex 파드 하나를 내보내고 그 자리에 ingest-api를 놓습니다. 반대로 `preemptionPolicy: Never`인 rag-batch 파드는 대기열에서 앞설 뿐 다른 파드를 밀어내지는 않습니다.

선점된 파드도 정상 종료 유예 시간(기본 30초)을 받으므로 새 파드는 그만큼 기다립니다. PodDisruptionBudget은 되도록 지키지만 보장하지는 않습니다. 우선순위는 kubelet의 [축출 순서](./resources.md#qos-클래스와-노드-메모리-압박)에도 쓰입니다. 모든 팀이 자기 파드를 가장 높게 적으면 의미가 없어지므로, 높은 클래스는 ResourceQuota로 쓸 수 있는 namespace를 제한하기도 합니다.

## cordon과 스케줄링

노드를 점검하기 전에 `kubectl cordon`으로 새 파드가 들어오지 못하게 합니다.

```bash
kubectl cordon node-2          # STATUS가 Ready,SchedulingDisabled로 바뀜
kubectl drain node-2 --ignore-daemonsets --delete-emptydir-data   # cordon + 파드 내보내기
kubectl uncordon node-2        # 점검 후 되돌리기
```

cordon은 노드의 `spec.unschedulable`을 true로 바꾸고 컨트롤 플레인은 그 노드에 `node.kubernetes.io/unschedulable:NoSchedule` taint를 붙입니다. 결국 NoSchedule taint 하나라서 스케줄링 규칙으로 설명이 됩니다.

- 이미 떠 있는 파드는 그대로입니다. 내보내려면 drain을 씁니다. drain은 PodDisruptionBudget을 지키며 파드를 축출합니다.
- DaemonSet 파드는 이 taint를 견디는 toleration을 자동으로 받습니다. 그래서 drain할 때 `--ignore-daemonsets`로 건너뜁니다.
- `nodeName`을 직접 적은 파드는 스케줄러를 거치지 않으므로 cordon된 노드에도 뜹니다.

노드 업그레이드 순서와 함께 쓰는 법은 [kubeadm 설치와 업그레이드](../cluster/kubeadm.md)에서 다룹니다.

## 시험에서는

CKA 커리큘럼의 Workloads & Scheduling(15%)에 "Configure Pod admission and scheduling (limits, node affinity, etc.)"가 있고 Troubleshooting(30%)에서는 스케줄러가 멈춘 클러스터나 Pending 파드를 고치는 문제가 나올 수 있습니다(2026년 12월 기준 시험 환경 Kubernetes v1.37). CKAD 커리큘럼에는 스케줄링이 따로 적혀 있지 않습니다.

```bash
# 노드 label과 taint
kubectl label node node01 disktype=ssd
kubectl get nodes --show-labels
kubectl taint node node01 dedicated=vector-db:NoSchedule
kubectl describe node node01 | grep -i -A2 taints

# affinity·toleration은 명령형이 없다. 뼈대를 뽑고 필드 이름은 explain으로 확인
kubectl run vdb --image=nginx --dry-run=client -o yaml > pod.yaml
kubectl explain pod.spec.affinity.nodeAffinity.requiredDuringSchedulingIgnoredDuringExecution
kubectl explain pod.spec.topologySpreadConstraints

# PriorityClass
kubectl create priorityclass rag-online --value=100000 --description="online API"

# 어디에 놓였고 왜 못 놓였나
kubectl get pod -o wide
kubectl describe pod <이름> | grep -A5 Events
```

자주 틀리는 지점입니다.

- toleration만 넣고 "그 노드에 놓으라"는 문제를 끝냅니다. 그 노드로 끌어오는 nodeSelector나 node affinity가 따로 필요합니다.
- node affinity를 `requiredDuringScheduling...` 바로 아래에 `matchExpressions`로 적습니다. 사이에 `nodeSelectorTerms` 목록이 있어야 합니다. pod affinity의 preferred는 `podAffinityTerm` 아래에 적습니다. 들여쓰기가 하나만 어긋나도 apply가 실패하니 `kubectl explain`이나 공식 문서 예제를 고쳐 씁니다.
- `operator: Exists`에 `value`를 함께 적습니다. Exists는 값을 받지 않습니다.
- taint를 뗄 때 끝의 `-`를 빠뜨려 같은 taint를 또 붙이려다 오류를 봅니다.
- 스케줄러가 죽은 클러스터에서 파드가 Pending이면 `kube-system`의 `kube-scheduler` 파드(static pod 매니페스트 `/etc/kubernetes/manifests/kube-scheduler.yaml`)부터 봅니다. 급하면 `nodeName`으로 우회할 수 있다는 것도 기억합니다. → [컨트롤 플레인 구조](../cluster/architecture.md)

## 정리

1. 스케줄러는 파드마다 filter(놓을 수 없는 노드 빼기) → score(점수 매기기) → binding(`nodeName` 기록)
   - FailedScheduling 문구의 노드 수를 더하면 전체 노드 수. 노드마다 떨어진 이유를 읽음
2. `nodeName`은 스케줄러를 건너뜀. taint와 cordon도 무시하지만 kubelet의 자원 확인은 받음
3. nodeSelector는 노드 label 완전 일치, node affinity는 In·NotIn·Exists 등과 required(filter)·preferred(score, weight)
4. pod affinity·anti-affinity는 다른 파드의 label과 topologyKey(구역 단위)로 판단
   - required anti-affinity는 구역 수보다 많은 replicas를 Pending으로 만듦
5. taint는 노드가 밀어내고 toleration은 허락할 뿐. 전용 노드는 taint + nodeSelector(affinity)를 함께
   - 효과: NoSchedule, PreferNoSchedule, NoExecute(떠 있는 파드도 내보냄)
   - 노드 장애 시 기본 toleration 300초 뒤에 파드가 내보내짐
6. topologySpreadConstraints는 구역 간 개수 차이(maxSkew)를 제한. 기본은 hostname 3, zone 5의 ScheduleAnyway
7. PriorityClass는 대기열 순서와 선점에 쓰임. `preemptionPolicy: Never`는 밀어내지 않음
8. cordon은 `node.kubernetes.io/unschedulable:NoSchedule` taint. drain은 cordon + 축출

## 퀴즈

<Quiz items={[
  {ask: '노드 세 대에 ingest-api 파드가 각각 2, 2, 1개 있습니다. topologySpreadConstraints가 maxSkew 1, topologyKey kubernetes.io/hostname, DoNotSchedule일 때 여섯 번째 파드를 놓을 수 있는 노드는?', opts: ['세 노드 모두', '파드가 1개인 노드만', '파드가 2개인 두 노드만'], ans: 1, why: '파드가 2개인 노드에 놓으면 3 − 1 = 2로 maxSkew 1을 넘습니다. 1개인 노드에 놓으면 2, 2, 2가 되어 skew 0입니다.'},
  {ask: 'GPU 노드 gpu-1을 임베딩 파드 전용으로 쓰려고 kubectl taint nodes gpu-1 gpu=true:NoSchedule을 하고 임베딩 파드에 같은 toleration을 넣었습니다. 그런데 임베딩 파드가 일반 노드에 놓였습니다. 무엇이 빠졌습니까?', opts: ['taint 효과를 NoExecute로 바꿔야 한다', '임베딩 파드를 gpu-1로 끌어오는 nodeSelector나 node affinity', 'PriorityClass를 높여야 한다'], ans: 1, why: 'toleration은 taint가 있는 노드에 들어가도 된다는 허락일 뿐 그 노드로 가라는 뜻이 아닙니다. gpu-1에 label을 붙이고 임베딩 파드에 nodeSelector(또는 required node affinity)를 함께 적어야 합니다. taint는 다른 파드를 막는 역할입니다.'},
  {ask: '파드가 Pending이고 Events에 "0/5 nodes are available: 1 node(s) had untolerated taint {node-role.kubernetes.io/control-plane: }, 4 node(s) didn\'t match pod anti-affinity rules."가 있습니다. replicas 5인 Deployment에 required podAntiAffinity(topologyKey kubernetes.io/hostname)가 걸려 있습니다. 가장 알맞은 해석은?', opts: ['워커 노드 4대에 이미 같은 앱 파드가 하나씩 있어 다섯 번째가 갈 곳이 없다', '컨트롤 플레인 노드가 고장 났다', '메모리가 모자라다'], ans: 0, why: '노드 5대 중 1대는 컨트롤 플레인 taint로, 4대는 anti-affinity로 빠졌습니다. 노드마다 하나만 허용하는 required 규칙이라 워커 노드 수(4)보다 많은 다섯 번째 파드는 놓일 수 없습니다. preferred로 바꾸거나 topologySpreadConstraints(maxSkew)를 씁니다.'},
]} />

## 영상으로 보기

- [Kubernetes Node Selector vs Node Affinity vs Pod Affinity vs Taints & Tolerations](https://www.youtube.com/watch?v=rX4v_L0k4Hc): Anton Putra, 약 11분, 영어

<details>
<summary>더 깊이: 스케줄링 프레임워크, 점수 계산, NoExecute와 tolerationSeconds, 선점의 한계, 참고한 공식 문서</summary>

**스케줄링 프레임워크.** kube-scheduler는 단계마다 플러그인을 끼우는 구조입니다. 대기열 정렬(QueueSort) → 사전 거르기(PreFilter) → 거르기(Filter) → 선점 시도(PostFilter, 거르기에서 노드가 하나도 안 남았을 때) → 사전 점수(PreScore) → 점수(Score) → 자원 예약(Reserve) → 허가(Permit) → 바인딩(Bind) 순서입니다. 이 페이지의 규칙은 각각 플러그인입니다. 자원은 `NodeResourcesFit`, nodeSelector와 node affinity는 `NodeAffinity`, taint는 `TaintToleration`, pod affinity는 `InterPodAffinity`, 흩어 놓기는 `PodTopologySpread`가 맡고, `nodeName`이 이미 적힌 파드를 걸러 내는 `NodeName` 플러그인도 있습니다. 스케줄러 설정 파일(KubeSchedulerConfiguration)의 profile로 플러그인을 켜고 끄거나 가중치를 바꾸고, 파드의 `schedulerName`으로 다른 profile이나 다른 스케줄러를 고릅니다.

**점수 계산.** 점수 플러그인마다 노드에 0~100점을 주고 플러그인 가중치를 곱해 더합니다. `NodeResourcesFit`의 기본 전략 LeastAllocated는 requests를 놓은 뒤 남는 비율이 클수록 높은 점수를 줍니다. 노드가 아주 많은 클러스터에서는 모든 노드를 다 보지 않고 일정 비율(`percentageOfNodesToScore`)의 통과 노드를 찾으면 거르기를 멈춰 시간을 아낍니다.

**NoExecute와 tolerationSeconds.** NoExecute taint가 붙으면 toleration이 없는 파드는 바로, `tolerationSeconds`가 있는 파드는 그 시간 뒤에 내보내집니다. `tolerationSeconds` 없이 견디는 파드는 계속 남습니다. 노드 장애 taint를 처리하는 일은 v1.29부터 kube-controller-manager의 taint-eviction-controller가 맡습니다. 메모리·디스크 압박 같은 노드 상태도 `node.kubernetes.io/memory-pressure:NoSchedule` 같은 taint로 바뀌어 스케줄링에 반영되고, BestEffort가 아닌 파드에는 memory-pressure toleration이 자동으로 붙습니다.

**pod anti-affinity의 topologyKey 제한.** required anti-affinity의 topologyKey는 `LimitPodHardAntiAffinityTopology` admission 플러그인이 켜져 있으면 `kubernetes.io/hostname`만 허용됩니다. 이 플러그인은 기본으로 꺼져 있습니다. 모든 노드에 topologyKey label이 있어야 의도대로 동작합니다.

**선점의 한계.** 선점할 노드를 고를 때 스케줄러는 "이 노드에서 낮은 우선순위 파드를 모두 빼면 들어가는가"를 먼저 묻고, 들어간다면 필요한 만큼만 뺍니다. 새 파드가 낮은 우선순위 파드에 pod affinity를 걸고 있으면 그 파드를 빼는 순간 규칙이 깨지므로 그 노드에서는 선점하지 않습니다. 다른 노드의 파드를 빼야 풀리는 경우(존 단위 anti-affinity 등)도 선점하지 않습니다. 선점한 노드에 더 높은 우선순위 파드가 먼저 오면 `nominatedNodeName`이 지워지고 다른 노드를 다시 찾습니다. v1.37에는 in-place resize가 Deferred일 때도 선점하는 기능(`InPlacePodVerticalScalingSchedulerPreemption`, alpha)이 추가되었습니다.

**숫자 비교 toleration.** v1.35부터 alpha로 toleration에 `Gt`, `Lt` 연산자를 쓰는 기능(`TaintTolerationComparisonOperators`)이 있습니다. 2026년 12월(v1.37) 기준 아직 alpha라 기본으로 꺼져 있습니다.

참고한 공식 문서 (2026년 12월 확인, Kubernetes v1.37 기준)

- Kubernetes Scheduler: https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/
- Assigning Pods to Nodes(nodeSelector, affinity, nodeName): https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/
- Taints and Tolerations: https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/
- Pod Topology Spread Constraints: https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/
- Pod Priority and Preemption: https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/
- Well-Known Labels, Annotations and Taints(control-plane, unschedulable): https://kubernetes.io/docs/reference/labels-annotations-taints/
- Nodes(cordon): https://kubernetes.io/docs/concepts/architecture/nodes/
- Scheduling Framework와 설정: https://kubernetes.io/docs/reference/scheduling/config/
- Feature gate TaintTolerationComparisonOperators(1.35 alpha), InPlacePodVerticalScalingSchedulerPreemption(1.37 alpha): https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
