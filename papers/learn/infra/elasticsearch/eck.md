---
title: 쿠버네티스에서 운영하기 (ECK)
sidebar_position: 14
sidebar_custom_props:
  short: ECK
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import EckRestartTooFast from '@site/src/components/viz/infra/es/EckRestartTooFast';
import EckNodeSets from '@site/src/components/viz/infra/es/EckNodeSets';
import Term from '@site/src/components/Term';

<Term>ECK</Term>(Elastic Cloud on Kubernetes)는 Elastic이 만든 쿠버네티스 <Term>Operator</Term>입니다. `Elasticsearch`라는 새 종류의 자원(<Term>CRD</Term>)을 클러스터에 더하고, 사용자가 "버전 9.6.0, 노드 6대, 이 중 3대는 master"라고 적어 두면 그에 맞는 <Term>StatefulSet</Term>, Service, 인증서, 비밀번호, 디스크를 만들고 운영 중에도 계속 맞춰 줍니다. Operator와 CRD가 무엇인지는 [API 버전과 CRD](../workloads/api-and-crd.md)에 있습니다.

사내 문서 검색 RAG 시스템에서는 namespace `rag`에 Elasticsearch 클러스터 `rag-es`를 ECK로 띄우고, `indexer`가 여기에 bulk 색인을 하고 `agent-api`가 검색합니다. 이 페이지는 그 클러스터의 매니페스트를 한 칸씩 채우면서 각 칸이 무엇을 정하는지 따라갑니다.

이런 상황에서 쓰입니다.

- **쿠버네티스에 Elasticsearch를 처음 올릴 때**: Helm 차트, 직접 만든 StatefulSet, ECK 중 무엇을 쓸지 정합니다.
- **파드가 뜨자마자 죽음**: 로그에 `max virtual memory areas vm.max_map_count [65530] is too low`가 찍힙니다.
- **노드 업그레이드가 멈춤**: `kubectl drain`이 "Cannot evict pod as it would violate the pod's disruption budget"을 내며 끝나지 않습니다.
- **디스크가 1Gi로 잡힘**: 매니페스트에 용량을 적지 않아 기본값 1Gi PVC가 생겼습니다.
- **버전 올리기**: 9.5에서 9.6으로 올리는데 검색이 끊기지 않게 하고 싶습니다.
- **라이선스 확인**: 지금 쓰는 기능이 무료(Basic) 범위인지 알아야 합니다.

## 문제점

Elasticsearch는 노드끼리 데이터를 나눠 들고 있는 상태 있는 시스템입니다. 일반 웹 서버처럼 파드를 아무 때나 하나씩 갈아 끼우면 안 됩니다. 직접 StatefulSet으로 띄운 클러스터에서 설정 하나를 바꿔 롤링 업데이트를 하면 아래 그림 위쪽처럼 됩니다.

<EckRestartTooFast />

StatefulSet의 기본 롤링 업데이트는 파드가 Ready가 되면 바로 다음 파드를 내립니다(→ [DaemonSet과 StatefulSet](../workloads/daemonset-statefulset.md)). 쿠버네티스가 보는 Ready는 "프로세스가 떠서 HTTP에 답한다"는 뜻이지 "이 노드가 들고 있던 shard의 복사본이 다시 맞춰졌다"는 뜻이 아닙니다. `es-1`이 다시 뜬 직후에는 그 노드의 replica가 아직 복구 중이라 클러스터가 yellow입니다. 이때 `es-2`를 내리면 `es-1`에서 복구 중이던 shard의 primary가 `es-2`에 있던 경우 그 shard는 어느 노드에서도 쓸 수 없는 상태가 되어 클러스터가 red가 됩니다. 검색은 그 shard에 든 청크를 빼고 돌거나 오류를 냅니다.

이 밖에도 직접 챙겨야 할 것이 많습니다. 처음 클러스터를 묶을 때 쓰는 master 후보 목록(`cluster.initial_master_nodes`), 노드 사이 TLS 인증서, `elastic` 사용자 비밀번호, 커널 설정 `vm.max_map_count`, 노드 수를 줄일 때 데이터를 먼저 다른 노드로 옮기는 일, 노드 점검 때 한 번에 몇 대까지 내려도 되는지 등입니다. 그림 아래쪽처럼 ECK는 "클러스터가 green인지"를 보고 다음 파드로 넘어가고, 나머지 일도 operator가 맡습니다.

## 설치

2026년 12월 기준 ECK 최신은 3.6이고 Kubernetes 1.32~1.37, Elasticsearch 8.x·9.x를 지원합니다. CRD와 operator를 차례로 설치합니다.

```bash
kubectl create -f https://download.elastic.co/downloads/eck/3.6.0/crds.yaml
kubectl apply  -f https://download.elastic.co/downloads/eck/3.6.0/operator.yaml

kubectl -n elastic-system get pods          # elastic-operator-0 가 Running
kubectl -n elastic-system logs -f statefulset.apps/elastic-operator
```

operator는 `elastic-system` namespace에 StatefulSet 파드 하나로 뜹니다. Elasticsearch 클러스터는 그 namespace가 아니라 앱 namespace(`rag`)에 만듭니다. Helm으로 설치하는 방법도 있고(`elastic/eck-operator` 차트), 어느 쪽이든 operator와 CRD 버전은 함께 올립니다.

## Elasticsearch 자원과 nodeSets

`rag-es` 클러스터의 뼈대입니다. 노드를 역할별 묶음(<Term>nodeSet</Term>)으로 나눠 적습니다.

```yaml
apiVersion: elasticsearch.k8s.elastic.co/v1
kind: Elasticsearch
metadata: {name: rag-es, namespace: rag}
spec:
  version: 9.6.0
  nodeSets:
    - name: master
      count: 3
      config:
        node.roles: ["master"]
    - name: data
      count: 3
      config:
        node.roles: ["data_hot", "data_content", "ingest"]
```

- **`version`**: Elasticsearch 버전입니다. 이 값만 바꾸면 버전 업그레이드가 시작됩니다.
- **`nodeSets`**: 이름, 노드 수, 설정이 같은 노드 묶음입니다. nodeSet 하나가 StatefulSet 하나가 됩니다.
- **`config`**: 그 노드들의 `elasticsearch.yml`에 들어갈 내용입니다. `node.roles`로 역할을 정합니다. 역할별 의미는 [클러스터 구조](./architecture.md)에 있습니다.

`master` nodeSet은 클러스터 상태를 관리하는 일만 하고, `data` nodeSet은 shard를 들고 색인과 검색을 맡습니다. `data_content`는 `docs-v1`처럼 시간과 무관한 인덱스가, `data_hot`은 질의 로그 data stream의 최근 인덱스가 놓이는 역할입니다([ILM과 스냅샷](./lifecycle-snapshot.md)). 청크 100만 개 규모라면 역할을 나누지 않고 모든 역할을 겸하는 노드 3대짜리 nodeSet 하나로 시작해도 됩니다. 색인이 몰릴 때 master가 같이 느려지는 일이 생기면 그때 나눕니다. nodeSet 이름을 바꾸면 ECK는 새 이름으로 노드를 새로 만들고 데이터를 옮긴 뒤 옛 노드를 지우므로, 이름은 처음부터 역할을 드러내게 짓습니다.

이 매니페스트를 apply하면 operator가 아래 그림의 자원을 만듭니다.

<EckNodeSets />

그림 왼쪽의 `Elasticsearch` 자원 하나에서 nodeSet마다 StatefulSet이 하나씩 생깁니다. 이름은 `<클러스터>-es-<nodeSet>` 꼴이라 `rag-es-es-master`, `rag-es-es-data`이고 파드는 `rag-es-es-data-0`, `-1`, `-2`입니다. 앱이 붙는 Service는 `rag-es-es-http`(포트 9200)입니다. 노드 사이 통신용 `rag-es-es-transport`도 생깁니다. 비밀번호와 인증서는 Secret으로 생깁니다.

```bash
kubectl -n rag get elasticsearch
# NAME     HEALTH   NODES   VERSION   PHASE   AGE
# rag-es   green    6       9.6.0     Ready   12m

kubectl -n rag get sts,svc,pdb -l elasticsearch.k8s.elastic.co/cluster-name=rag-es
PASSWORD=$(kubectl -n rag get secret rag-es-es-elastic-user -o go-template='{{.data.elastic | base64decode}}')
kubectl -n rag port-forward svc/rag-es-es-http 9200
curl -k -u "elastic:$PASSWORD" "https://localhost:9200/_cat/health?v"
```

`kubectl get elasticsearch`의 HEALTH 칸은 operator가 Elasticsearch에 물어본 클러스터 상태입니다. 이 값이 green이고 PHASE가 Ready면 만들기가 끝난 것입니다. 기본으로 HTTP도 TLS가 켜져 있고 자체 서명 인증서를 쓰므로, 위 `curl`은 확인용으로 `-k`를 붙였습니다. 앱에서는 `rag-es-es-http-certs-public` Secret의 `ca.crt`를 신뢰하도록 설정합니다.

operator는 이 자원들을 계속 지켜봅니다. 누가 StatefulSet의 replicas를 손으로 바꾸면 operator가 매니페스트 값으로 되돌립니다. 바꾸고 싶은 것은 언제나 `Elasticsearch` 자원에 적습니다.

## 디스크: volumeClaimTemplates와 StorageClass

ECK는 nodeSet마다 <Term>volumeClaimTemplates</Term>로 파드마다 PVC를 하나씩 만듭니다. 적지 않으면 기본값으로 **1Gi**짜리 PVC를 기본 <Term>StorageClass</Term>에 만듭니다. 운영에서 그대로 두면 며칠 안에 디스크가 찹니다.

```yaml
    - name: data
      count: 3
      volumeClaimTemplates:
        - metadata: {name: elasticsearch-data}   # 이 이름이어야 데이터 경로에 붙는다
          spec:
            accessModes: [ReadWriteOnce]
            storageClassName: fast-ssd
            resources: {requests: {storage: 320Gi}}
```

용량을 계산해 봅니다. 데이터 노드 3대가 나눠 들 데이터는 이렇습니다(replica 1, 설명용 값).

| 인덱스 | primary | replica 포함 |
| --- | --- | --- |
| `docs-v1` 청크 100만 개 (벡터 원본 4KB + BBQ·그래프 약 0.2KB + 텍스트 1.5KB) | 약 5.8GB | 약 11.6GB |
| `rag-query-logs` 90일 남짓 보관 | 약 340GB | 약 680GB |
| `rag-ingest-history` 180일 보관 | 약 9GB | 약 18GB |
| 합계 | | 약 710GB |

노드 한 대에 710 ÷ 3 ≈ 237GB입니다. 디스크 사용률이 85%(low watermark)를 넘으면 새 shard가 그 노드에 놓이지 않으므로 평소 75% 안쪽에 머물게 237 ÷ 0.75 ≈ 316GB, 그래서 320Gi로 잡았습니다. 표를 보면 문서 인덱스보다 질의 로그가 디스크를 훨씬 많이 씁니다. 디스크가 빠듯하면 질의 로그의 replica를 0으로 두거나 보관 기간을 줄이는 쪽이 효과가 큽니다. 벡터 크기 계산은 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)를 봅니다.

StorageClass에서 알아 둘 점입니다(→ [스토리지 심화](../cluster/storage-deep.md)).

- **`volumeBindingMode: WaitForFirstConsumer`인 클래스를 씁니다.** 파드가 놓일 노드가 정해진 뒤 같은 영역(zone)에 디스크를 만들어 디스크와 파드가 다른 zone에 생기는 문제를 막습니다.
- **용량 늘리기는 됩니다.** StorageClass가 `allowVolumeExpansion: true`면 `storage` 값을 올리기만 하면 ECK가 기존 PVC를 늘리고 StatefulSet을 다시 만듭니다.
- **줄이기와 클래스 바꾸기는 안 됩니다.** 쿠버네티스가 막습니다. 새 이름의 nodeSet을 새 설정으로 만들고 옛 nodeSet을 지우면, ECK가 데이터를 새 노드로 옮긴 뒤 옛 파드를 내립니다.
- **클러스터를 지우면 PVC도 지워집니다.** `volumeClaimDeletePolicy` 기본값이 `DeleteOnScaledownAndClusterDeletion`이라 `Elasticsearch` 자원을 지우면 PVC까지 사라집니다. 실수로 지워도 디스크를 남기려면 `DeleteOnScaledownOnly`로 둡니다. 그래도 백업은 [스냅샷](./lifecycle-snapshot.md)으로 따로 합니다.

## vm.max_map_count

Elasticsearch는 인덱스 파일을 <Term>mmap</Term>으로 엽니다. 파일을 메모리 주소에 그대로 붙여 읽는 방식이라 파일 조각마다 메모리 영역을 하나씩 씁니다. 리눅스는 프로세스 하나가 가질 수 있는 영역 수를 <Term>vm.max_map_count</Term>로 제한하고, 기본값 65530은 Elasticsearch에 모자랍니다. Elasticsearch 8.16 이후는 1048576(그 전은 262144)을 요구하고, 부족하면 기동할 때 검사에서 멈춥니다.

이 값은 컨테이너가 아니라 **노드 커널**의 설정입니다. 컨테이너 안에서 바꾸는 것처럼 보여도 실제로는 그 노드 전체의 값이 바뀝니다. 방법은 셋입니다.

| 방법 | 하는 일 | 대가 |
| --- | --- | --- |
| init 컨테이너 | Elasticsearch 파드가 뜰 때마다 privileged 컨테이너가 `sysctl -w`를 실행 | privileged 파드가 필요. Pod Security가 baseline 이상인 namespace에서는 거절됨 |
| DaemonSet | 노드마다 하나씩 뜬 privileged 파드가 값을 맞춤 | 그 DaemonSet만 별도 namespace에서 권한을 받으면 됨 |
| 노드 설정 | 노드 이미지나 부팅 스크립트, 매니지드 노드 그룹 설정에서 미리 맞춤 | 클러스터 관리자 몫. 가장 깔끔함 |

init 컨테이너 방식은 이렇게 적습니다. <Term>init 컨테이너</Term>는 본 컨테이너보다 먼저 한 번 돌고 끝납니다.

```yaml
    - name: data
      podTemplate:
        spec:
          initContainers:
            - name: sysctl
              securityContext: {privileged: true, runAsUser: 0}
              command: ['sh', '-c', 'sysctl -w vm.max_map_count=1048576']
```

`rag` namespace에 [Pod Security](../cluster/pod-security.md) baseline이 걸려 있으면 privileged 컨테이너가 든 이 파드는 만들어지지 않습니다. 이때는 노드 설정이나 별도 namespace의 DaemonSet으로 맞춥니다. ECK 빠른 시작 예제는 이 문제를 피하려고 `node.store.allow_mmap: false`로 mmap을 끄는데, 공식 문서는 운영에서는 이 설정을 두지 말고 `vm.max_map_count`를 올리라고 권합니다.

## 리소스와 heap

Elasticsearch 컨테이너에 `resources`를 적지 않으면 ECK가 메모리 requests와 limits를 2Gi로 채웁니다. CPU는 채우지 않습니다. 시험용 값이라 운영에서는 직접 적습니다(requests와 limits 일반은 → [리소스 요청과 제한](../workloads/resources.md)).

```yaml
    - name: data
      config:
        node.roles: ["data_hot", "data_content", "ingest"]
        node.processors: 2
      podTemplate:
        spec:
          containers:
            - name: elasticsearch
              resources:
                requests: {cpu: "2", memory: 8Gi}
                limits:   {memory: 8Gi}
```

- **메모리는 requests = limits로 둡니다.** 노드가 붐빌 때 축출 순서의 뒤로 가고, 쓸 수 있는 양이 고정되어 heap 계산이 흔들리지 않습니다.
- **heap은 자동으로 정해집니다.** Elasticsearch가 노드 역할과 컨테이너 메모리 limits를 보고 <Term>JVM heap</Term> 크기를 계산합니다. 공식 문서는 대부분의 운영 환경에서 자동 값을 쓰라고 권합니다. 직접 정하려면 `ES_JAVA_OPTS=-Xms4g -Xmx4g`처럼 최솟값과 최댓값을 같게, 메모리의 절반 이하로, 26GB 안쪽으로 둡니다.
- **CPU limits를 두지 않았다면 `node.processors`를 적습니다.** Elasticsearch는 CPU 수로 검색·색인 스레드 풀 크기를 정하는데, limits가 없으면 노드 전체 코어 수를 봅니다. 32코어 노드에서 requests 2짜리 파드가 스레드를 32코어 기준으로 만들면 서로 CPU를 다툽니다.

heap 바깥 메모리가 왜 중요한지 숫자로 봅니다. 8Gi 중 heap을 절반 이하로 잡으면 4Gi 넘게 남고, 이 몫을 OS page cache가 씁니다. 벡터 검색은 heap이 아니라 page cache에 올라간 벡터 파일을 읽습니다. 데이터 노드 한 대가 드는 청크는 100만 × 2벌 ÷ 3 ≈ 67만 개입니다. BBQ 양자화 사본과 그래프는 한 개에 약 206B라 67만 × 206B ≈ 0.14GB로 넉넉히 들어갑니다. rescore 때 읽는 원본 벡터는 67만 × 4KB ≈ 2.7GB라 남은 몫의 대부분을 씁니다. 원본까지 page cache에 두고 싶다면 heap을 늘리지 말고 limits를 늘립니다. heap을 키우면 page cache 몫이 줄어 오히려 느려집니다.

컨테이너가 OOMKilled(종료 코드 137)로 재시작한다면 heap이 아니라 컨테이너 전체 메모리가 limits를 넘은 것입니다. heap이 찬 경우는 Elasticsearch 로그에 `OutOfMemoryError`나 circuit breaker 오류로 남습니다. 둘의 구분은 [장애 대응](./es-troubleshooting.md)에서 다룹니다.

## 업그레이드와 노드 점검: PDB와 변경 예산

노드 하나를 언제 내려도 되는지는 두 곳에서 정해집니다. 하나는 쿠버네티스가 노드를 비울 때 보는 <Term>PodDisruptionBudget</Term>(PDB)이고, 다른 하나는 operator가 스스로 파드를 바꿀 때 지키는 규칙입니다.

**PDB.** ECK는 클러스터마다 PDB `rag-es-es-default`를 만듭니다. 기본 규칙은 "클러스터가 green일 때만 파드 하나를 내려도 된다"입니다. 클러스터 관리자가 쿠버네티스 노드를 업그레이드하려고 `kubectl drain`을 돌리면 이렇게 됩니다.

```text
$ kubectl -n rag get pdb rag-es-es-default
NAME                MIN AVAILABLE   MAX UNAVAILABLE   ALLOWED DISRUPTIONS   AGE
rag-es-es-default   N/A             1                 1                     3d     ← green

# worker-1 drain → rag-es-es-data-0 축출 → 클러스터 yellow (replica 복구 중)
$ kubectl -n rag get pdb rag-es-es-default
rag-es-es-default   N/A             1                 0                     3d     ← yellow 동안 0

# worker-2 drain 시도
error when evicting pods/"rag-es-es-data-1" -n "rag" (will retry after 5s):
Cannot evict pod as it would violate the pod's disruption budget.
```

worker-2의 drain은 실패가 아니라 기다리는 중입니다. `data-0`이 다른 노드에 다시 떠서 replica 복구가 끝나 green이 되면 허용 수가 1로 돌아오고 drain이 이어집니다. 앞 그림의 "red로 가는 두 번째 재시작"을 쿠버네티스 쪽에서 막는 장치입니다. 위 출력의 칸 값은 ECK가 만든 PDB를 예로 보인 것이고 실제 필드 구성은 버전에 따라 다를 수 있습니다. Enterprise 라이선스에서는 ECK 3.2부터 역할별 PDB(master는 yellow여도 하나 허용 등)를 만듭니다. 직접 PDB를 정의하려면 `spec.podDisruptionBudget`에 적습니다.

**operator의 롤링 재시작.** 설정이나 버전을 바꾸면 operator가 파드를 하나씩 다시 띄웁니다. ECK가 만든 StatefulSet은 업데이트 전략이 `OnDelete`라서 StatefulSet 컨트롤러가 스스로 파드를 바꾸지 않고 operator가 지울 때만 새 버전으로 다시 만듭니다. operator가 지우는 순서는 이렇습니다.

1. 바꿀 파드 하나를 고르고 Elasticsearch의 node shutdown API로 "이 노드는 곧 재시작한다"고 알립니다. 그러면 Elasticsearch는 잠깐 사라질 노드의 shard를 다른 노드로 옮기느라 디스크와 네트워크를 쓰지 않고 기다립니다.
2. 파드를 지웁니다. StatefulSet이 같은 이름, 같은 PVC로 새 버전 파드를 띄웁니다.
3. 노드가 클러스터에 다시 들어오고 green이 될 때까지 기다립니다. 버전 업그레이드 중에는 복구 중이거나 옮기는 shard가 없다면 yellow에서도 진행합니다.
4. 다음 파드로 넘어갑니다. master 노드는 한 번에 하나만 바꿉니다.

버전 업그레이드는 `spec.version`만 9.6.0에서 다음 버전으로 바꾸면 위 순서로 진행됩니다. 노드가 3대 미만인 클러스터는 하나를 내리면 과반을 잃어 롤링이 진행될 수 없으므로 전체를 한꺼번에 재시작합니다. 개발용 1노드 클러스터는 업그레이드 중에 잠깐 끊깁니다.

한 번에 몇 대까지 바꿀지는 `spec.updateStrategy.changeBudget`이 정합니다. 기본값은 `maxSurge: -1`(새 파드는 제한 없이 먼저 만듦), `maxUnavailable: 1`(한 번에 하나까지 내림)입니다. 노드 3대짜리 데이터 nodeSet에서 `maxUnavailable`을 2로 올리면 replica 1개짜리 shard의 두 벌이 동시에 내려갈 수 있으니 기본값을 둡니다.

## Kibana와 앱 연결

Kibana도 같은 방식으로 자원 하나를 적습니다. `elasticsearchRef`로 클러스터 이름만 주면 접속 주소, CA, 계정을 operator가 이어 줍니다.

```yaml
apiVersion: kibana.k8s.elastic.co/v1
kind: Kibana
metadata: {name: rag-kb, namespace: rag}
spec:
  version: 9.6.0
  count: 1
  elasticsearchRef: {name: rag-es}
```

```bash
kubectl -n rag get kibana                       # HEALTH green 이면 준비 완료
kubectl -n rag port-forward svc/rag-kb-kb-http 5601
```

브라우저에서 `https://localhost:5601`로 열고 `elastic` 사용자로 로그인합니다. Kibana의 Dev Tools에서 이 사이트의 `GET _cat/...` 명령을 그대로 실행할 수 있습니다.

`agent-api`와 `indexer`는 `https://rag-es-es-http.rag.svc:9200`으로 붙습니다. `elastic`은 모든 권한을 가진 관리자 계정이라 앱에 주지 않습니다. 앱마다 필요한 권한만 가진 API key를 만들어 Secret으로 넘깁니다.

```json
POST _security/api_key
{
  "name": "agent-api",
  "role_descriptors": {
    "docs-read": { "indices": [ { "names": ["docs", "docs-v*"], "privileges": ["read"] },
                                { "names": ["rag-query-logs"], "privileges": ["create_doc"] } ] }
  }
}
```

응답의 `encoded` 값을 `kubectl -n rag create secret generic agent-api-es --from-literal=ES_API_KEY=...`로 넣고 CA는 `rag-es-es-http-certs-public` Secret을 볼륨으로 붙입니다. 스냅샷 저장소의 S3 키는 `spec.secureSettings`에 Secret 이름을 적으면 operator가 모든 노드의 keystore에 넣어 줍니다.

```yaml
spec:
  secureSettings:
    - secretName: es-s3-credentials   # 키: s3.client.default.access_key, s3.client.default.secret_key
```

## 라이선스 확인

ECK를 기본으로 설치하면 operator와 그것이 관리하는 Elasticsearch, Kibana 모두 Basic 라이선스로 돕니다. Basic은 무료입니다. 2026년 12월 기준으로 이 페이지와 [ILM과 스냅샷](./lifecycle-snapshot.md)에서 쓰는 기능의 범위는 이렇습니다.

| 기능 | Basic에서 | 비고 |
| --- | --- | --- |
| ECK operator 기본 기능(배포, 롤링 업그레이드, 디스크 확장, TLS) | 됨 | |
| 역할별 PDB, Elasticsearch autoscaling, Elastic Maps Server | 안 됨 | operator의 Enterprise 기능 |
| ILM, 스냅샷, SLM | 됨 | |
| searchable snapshot, frozen tier | 안 됨 | Enterprise |
| `bbq_disk`(DiskBBQ) 벡터 인덱스 | 안 됨 | Enterprise, [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md) 참고 |

지금 상태는 두 곳에서 봅니다.

```bash
# operator가 2분마다 기록하는 라이선스와 메모리 사용량
kubectl -n elastic-system get configmap elastic-licensing -o json | jq .data
# {"eck_license_level": "basic", "total_managed_memory": "...", ...}

# Elasticsearch 쪽 라이선스
curl -k -u "elastic:$PASSWORD" "https://localhost:9200/_license?filter_path=license.type,license.status"
# {"license":{"type":"basic","status":"active"}}
```

Enterprise 기능을 써 보려면 operator namespace에 `license.k8s.elastic.co/type: enterprise_trial` label과 `elastic.co/eula: accepted` annotation을 단 Secret을 만들어 30일 체험판을 켤 수 있습니다. 한 번만 켤 수 있습니다. 매니페스트를 다른 팀 예제에서 가져왔다면 위 표의 Enterprise 기능이 들어 있지 않은지 먼저 봅니다.

## OpenSearch Operator와 비교

OpenSearch를 쓰는 팀은 OpenSearch Kubernetes Operator를 씁니다. 구조는 비슷하지만 자원 이름과 범위가 다릅니다.

| 항목 | ECK | OpenSearch Operator |
| --- | --- | --- |
| 자원 | `Elasticsearch`, `Kibana` 따로 | `OpenSearchCluster` 하나에 Dashboards까지 |
| 노드 묶음 | `nodeSets` | `nodePools` |
| API 그룹 | `elasticsearch.k8s.elastic.co/v1` | `opensearch.org`로 옮기는 중(`opensearch.opster.io`는 deprecated) |
| 라이선스 | operator는 Basic 무료, 일부 기능 Enterprise | Apache-2.0 |
| 롤링 업그레이드·디스크 확장·TLS | 지원 | 지원 |

OpenSearch Operator 3.0.0은 OpenSearch 2.19.2 이후 2.x와 3.x를 지원합니다. 두 제품은 API가 갈라져 있어 매니페스트와 설정을 그대로 옮길 수 없습니다.

## 흔한 실수

- **volumeClaimTemplates를 빠뜨린다**: 기본 1Gi PVC가 생깁니다. 처음부터 용량과 StorageClass를 적습니다.
- **볼륨 이름을 바꾼다**: 이름이 `elasticsearch-data`가 아니면 데이터 경로에 붙지 않아 데이터가 컨테이너 안에 쌓였다가 재시작 때 사라집니다.
- **운영에 `node.store.allow_mmap: false`를 그대로 둔다**: 빠른 시작 예제의 설정입니다. `vm.max_map_count`를 노드에서 올리고 이 줄은 지웁니다.
- **heap을 메모리 대부분으로 키운다**: 벡터 검색이 쓰는 page cache 몫이 사라집니다. 자동 값에 맡기고 늘리려면 limits를 늘립니다.
- **StatefulSet을 직접 고친다**: operator가 되돌립니다. 바꿀 것은 `Elasticsearch` 자원에 적습니다.
- **drain이 멈췄다고 PDB를 지운다**: yellow 상태에서 두 번째 노드를 내리면 red가 될 수 있습니다. green이 될 때까지 기다립니다.
- **앱에 `elastic` 계정을 준다**: 앱별 API key에 필요한 권한만 줍니다.

## 정리

1. ECK는 `Elasticsearch` CRD를 읽어 StatefulSet·Service·Secret·PDB를 만들고 계속 맞추는 operator
   - 2026년 12월 기준 ECK 3.6, Kubernetes 1.32~1.37, Elasticsearch 8.x·9.x
2. nodeSet 하나 = StatefulSet 하나. `node.roles`로 역할을 나누고 이름은 `<클러스터>-es-<nodeSet>`
3. 디스크는 `elasticsearch-data` 이름의 volumeClaimTemplates로. 기본 1Gi, 늘리기는 되고 줄이기·클래스 변경은 새 nodeSet으로
4. `vm.max_map_count`는 노드 커널 설정. 8.16 이후 1048576. init 컨테이너는 privileged가 필요
5. 메모리는 requests = limits, heap은 자동. heap 밖 메모리가 벡터 검색의 page cache
6. PDB는 green일 때만 하나를 허용하고, operator는 node shutdown API → 파드 삭제 → green 대기 순으로 하나씩 재시작
7. Basic은 무료. searchable snapshot·역할별 PDB·autoscaling·DiskBBQ는 Enterprise

## 퀴즈

<Quiz items={[
  {ask: '데이터 노드 3대(replica 1)인 `rag-es`가 green입니다. 쿠버네티스 노드 업그레이드로 worker-1을 drain해 `data-0`이 내려갔고, 곧바로 worker-2를 drain했더니 PDB를 어긴다는 오류가 나오며 멈춥니다. 어떻게 해야 합니까?', opts: ['PDB를 지우고 drain을 다시 실행한다', '`data-0`이 다시 떠서 클러스터가 green이 될 때까지 기다린다', '`maxUnavailable`을 2로 올린다'], ans: 1, why: 'ECK의 기본 PDB는 green일 때만 파드 하나를 내리도록 허용합니다. `data-0`의 replica가 복구되는 동안은 yellow라 허용 수가 0입니다. green이 되면 drain이 이어집니다. 지금 두 번째 노드를 내리면 primary와 복구 중인 replica가 동시에 사라져 red가 될 수 있습니다.'},
  {ask: '데이터 노드 limits가 8Gi이고 kNN 검색이 디스크를 많이 읽으며 느립니다. 동료가 `ES_JAVA_OPTS=-Xms7g -Xmx7g`로 heap을 키우자고 합니다. 맞는 판단은?', opts: ['맞다. 벡터는 heap에 올라가므로 heap을 키우면 빨라진다', '틀리다. 벡터는 page cache에서 읽으므로 heap을 키우면 page cache 몫이 1Gi로 줄어 더 느려진다', '상관없다. heap과 page cache는 따로 잡힌다'], ans: 1, why: '벡터 파일은 mmap으로 열려 OS page cache에 올라갑니다. 컨테이너 메모리 8Gi 중 heap이 7Gi를 가져가면 page cache에 남는 몫이 1Gi 안팎이라 디스크 읽기가 더 늘어납니다. heap은 자동 값(메모리 절반 이하)에 두고 limits를 늘립니다.'},
  {ask: 'StorageClass를 `standard`에서 `fast-ssd`로 바꾸려고 data nodeSet의 `storageClassName`만 고쳐 apply했습니다. 어떻게 됩니까?', opts: ['ECK가 PVC를 새 클래스로 바꿔 단다', '쿠버네티스가 volumeClaimTemplates의 클래스 변경을 허용하지 않으므로 새 이름의 nodeSet을 만들어 옮겨야 한다', '다음 재시작 때 자동으로 새 클래스 디스크가 생긴다'], ans: 1, why: 'StatefulSet의 volumeClaimTemplates는 클래스 변경과 용량 축소를 받지 않습니다. 새 설정으로 `data-ssd` 같은 새 nodeSet을 만들고 옛 nodeSet을 지우면 ECK가 데이터를 옮긴 뒤 옛 파드를 내립니다. 용량을 늘리는 것만은 StorageClass가 허용하면 그 자리에서 됩니다.'},
]} />

## 영상으로 보기

- [Kubernetes Operator simply explained in 10 mins](https://www.youtube.com/watch?v=ha3LjlD6g7g): TechWorld with Nana, 약 10분, 영어

<details>
<summary>더 깊이: 직접 만든 StatefulSet과 Helm 차트, operator가 바꾸는 설정, 참고한 문서</summary>

**직접 만든 StatefulSet과 Helm 차트.** Elastic이 예전에 내던 Elasticsearch Helm 차트(`elastic/elasticsearch`)는 더는 관리되지 않고 Elastic은 ECK를 권합니다(ECK 자체를 설치하는 Helm 차트 `elastic/eck-operator`, `eck-stack`은 있습니다). Bitnami 같은 제3자 차트는 StatefulSet을 만들어 주지만 green을 확인하며 재시작하는 일, 노드를 줄일 때 데이터를 먼저 옮기는 일은 operator 없이는 사람이 해야 합니다.

**operator가 바꾸는 설정.** 노드 구성이 바뀌면 ECK가 `discovery.seed_hosts`, 처음 클러스터를 묶을 때의 `cluster.initial_master_nodes`, master 투표 구성 같은 값을 알아서 고칩니다. master 노드를 줄일 때는 투표 구성에서 먼저 빼고 내립니다. `config`에 이 값들을 직접 적지 않습니다.

**재시작 지연.** 짧은 재시작에 shard를 옮기지 않도록 operator는 node shutdown API의 `allocation_delay`를 씁니다. 노드가 오래 걸려 돌아오는 환경이면 `Elasticsearch` 자원의 `restart-allocation-delay` annotation으로 이 값을 늘립니다.

**CPU와 스레드 풀.** CPU limits가 있으면 Elasticsearch는 limits를 올림한 값을 프로세서 수로 봅니다. `node.processors`는 감지된 값보다 클 수 없고 limits가 있으면 그것을 올림한 값보다 클 수 없으며 넘으면 기동하지 않습니다.

참고한 문서 (2026년 12월 확인, ECK 3.6·Elasticsearch 9.6 기준)

- ECK 개요·지원 버전: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s
- YAML로 설치: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/install-using-yaml-manifest-quickstart
- Elasticsearch 빠른 시작: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/elasticsearch-deployment-quickstart
- Kibana 빠른 시작: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/kibana-instance-quickstart
- Volume claim templates: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/volume-claim-templates
- Virtual memory: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/virtual-memory
- Manage compute resources: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/manage-compute-resources
- Pod disruption budget: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/pod-disruption-budget
- Update strategy: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/update-strategy
- Nodes orchestration: https://www.elastic.co/docs/deploy-manage/deploy/cloud-on-k8s/nodes-orchestration
- Upgrade on ECK: https://www.elastic.co/docs/deploy-manage/upgrade/deployment-or-cluster/upgrade-on-eck
- Manage your license in ECK: https://www.elastic.co/docs/deploy-manage/license/manage-your-license-in-eck
- JVM settings: https://www.elastic.co/docs/reference/elasticsearch/jvm-settings
- OpenSearch Kubernetes Operator: https://github.com/opensearch-project/opensearch-k8s-operator

</details>
