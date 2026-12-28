---
title: 샤드 설계와 클러스터 운영 (shard design, cluster operations)
sidebar_position: 10
sidebar_custom_props:
  short: 샤드·클러스터 운영
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ShardClusterOpsHealth from '@site/src/components/viz/infra/es/ShardClusterOpsHealth';
import ShardClusterOpsWatermark from '@site/src/components/viz/infra/es/ShardClusterOpsWatermark';
import Term from '@site/src/components/Term';

Elasticsearch 인덱스는 <Term>shard</Term>라는 조각으로 나뉘어 여러 노드에 흩어지고, 각 shard에는 <Term>replica</Term>라는 복사본이 붙습니다. 인덱스를 만들 때 정하는 primary shard 수는 나중에 바꿀 수 없고, 그 조각들을 어느 노드에 둘지는 클러스터가 계속 판단합니다. 이 페이지는 예제 인덱스 `docs-v1`의 shard 수를 다시 계산하고 노드 3대짜리 클러스터를 돌리면 생기는 상태 색, 디스크 경보, 메모리 한도, 노드 재시작 같은 일을 차례로 봅니다. 노드와 shard의 기본 구조는 [클러스터 구조](./architecture.md)에 있습니다.

이런 상황에서 쓰입니다.

- **새 인덱스의 shard 수를 정함**: "Kafka 파티션이 6개니까 shard도 6개" 같은 근거 없는 숫자를 피하고 싶을 때
- **클러스터가 yellow에서 안 돌아옴**: replica가 배정되지 않은 이유를 찾아야 할 때
- **색인이 429로 막힘**: 디스크가 95%를 넘어 인덱스가 읽기 전용이 됐을 때
- **노드를 재시작하거나 버전을 올림**: 재시작 한 번에 수 GB씩 복사가 일어나지 않게 하고 싶을 때
- **노드 메모리를 정함**: JVM heap을 얼마로 둘지, 나머지는 어디에 쓰이는지 알아야 할 때

## 배경

예제 클러스터는 쿠버네티스 namespace `rag`에서 데이터 노드 3대(`es-data-0`, `es-data-1`, `es-data-2`)로 돕니다. `docs-v1`은 처음 만들 때 primary shard 3개, replica 1로 만들었습니다. 그래서 shard는 모두 6개이고, 청크 100만 개가 약 33만 3천 개씩 나뉘어 있습니다.

어느 날 `es-data-1`의 파드가 재시작되자 클러스터 상태가 yellow로 바뀌었고, 몇 분 뒤 다른 두 노드의 디스크 I/O가 치솟았습니다. 아래 그림은 이때 shard들이 노드에 어떻게 놓여 있었는지와, 상태 색이 무엇을 뜻하는지 보여 줍니다.

<ShardClusterOpsHealth />

왼쪽은 평소 모습입니다. P0~P2는 primary, R0~R2는 replica이고 같은 번호의 primary와 replica는 서로 다른 노드에 있습니다. 가운데는 `es-data-1`이 빠진 순간입니다. 그 노드에 있던 P1은 다른 노드의 R1이 primary로 올라가 이어받았으므로 데이터는 모두 읽을 수 있습니다. 대신 replica 2개가 갈 곳을 잃어 yellow가 됐습니다. 1분이 지나도 노드가 돌아오지 않자 클러스터가 남은 두 노드에 replica를 새로 만들기 시작했고 그래서 디스크 I/O가 치솟았습니다. 오른쪽은 replica가 없던 다른 인덱스의 shard가 사라진 경우로, 그 데이터를 읽을 수 없는 red입니다.

이 장면에는 두 가지 질문이 들어 있습니다. shard 2.4GB짜리 6개라는 구성이 맞았는가, 그리고 잠깐 재시작하는 노드 때문에 복사가 일어나지 않게 할 수 있었는가입니다. 이 페이지는 상태 색을 읽는 법에서 시작해 두 질문에 답합니다.

## 클러스터 health

<Term>cluster health</Term>는 모든 shard가 노드에 배정됐는지를 세 가지 색으로 요약한 값입니다.

| 색 | 뜻 | 검색·색인 |
| --- | --- | --- |
| green | 모든 shard(primary와 replica)가 배정됨 | 정상 |
| yellow | primary는 모두 배정됐지만 replica 일부가 배정 안 됨 | 정상. 노드 하나를 더 잃으면 데이터를 못 읽을 수 있음 |
| red | primary 일부가 배정 안 됨 | 그 shard의 데이터는 검색·색인 불가. 클러스터 시작 직후 잠깐 나올 수 있음 |

```text
GET _cluster/health
{
  "cluster_name": "rag-es", "status": "yellow",
  "number_of_nodes": 2, "number_of_data_nodes": 2,
  "active_primary_shards": 3, "active_shards": 4,
  "unassigned_shards": 2, "delayed_unassigned_shards": 2,
  "active_shards_percent_as_number": 66.7
}
```

`unassigned_shards`가 배정 못 받은 shard 수이고, `delayed_unassigned_shards`는 노드가 돌아올지 몰라 일부러 배정을 미루는 중인 수입니다. 기본 지연은 1분(`index.unassigned.node_left.delayed_timeout`)이라, 그림의 상황은 1분 뒤 복사가 시작됐습니다.

replica가 왜 배정되지 않는지는 `_cluster/allocation/explain`에 물어봅니다. 인자 없이 부르면 배정 안 된 shard 하나를 골라 설명합니다.

```text
GET _cluster/allocation/explain
{ "index": "docs-v1", "shard": 1, "primary": false }

{
  "index": "docs-v1", "shard": 1, "primary": false,
  "current_state": "unassigned",
  "unassigned_info": { "reason": "NODE_LEFT", "details": "node_left [...]" },
  "can_allocate": "no",
  "node_allocation_decisions": [
    { "node_name": "es-data-0", "deciders": [
        { "decider": "same_shard", "decision": "NO",
          "explanation": "a copy of this shard is already allocated to this node [...]" } ] },
    { "node_name": "es-data-2", "deciders": [
        { "decider": "disk_threshold", "decision": "NO",
          "explanation": "the node is above the low watermark cluster setting [...85%] ..." } ] }
  ]
}
```

응답은 줄였고, `es-data-2`의 디스크가 찬 경우를 가정했습니다. 노드마다 "이 노드에는 못 둔다"는 이유(decider)가 나옵니다. `es-data-0`에는 같은 shard의 primary가 이미 있어서(`same_shard`), `es-data-2`는 디스크가 85%를 넘어서(`disk_threshold`) 못 둡니다. 개발용 노드 1대짜리 클러스터가 늘 yellow인 이유도 `same_shard`입니다. primary와 replica를 같은 노드에 두지 않으므로 replica 1이면 노드가 최소 2대 필요합니다. 개발 클러스터에서는 replica를 0으로 둡니다.

평소 shard가 어디에 있는지는 `_cat`으로 봅니다.

```text
GET _cat/shards/docs-v1?v&h=index,shard,prirep,state,docs,store,node
GET _cat/allocation?v
```

## shard 크기와 개수 정하기

primary shard 수는 인덱스를 만들 때 정하고 바꿀 수 없습니다(바꾸려면 새 인덱스로 [reindex](./indexing-ops.md#reindex와-alias로-무중단-교체)하거나 split·shrink API를 씁니다). replica 수는 언제든 바꿀 수 있습니다. 그래서 2026년 12월 기준 공식 문서의 기준을 보고 primary 수를 신중하게 정합니다.

- shard 하나의 크기는 **10GB~50GB**를 목표로 합니다.
- shard 하나의 문서 수는 **2억 개 미만**으로 둡니다. Lucene의 절대 한계는 약 21억 개(삭제 표시된 문서 포함)입니다.
- 검색할 때 shard 하나는 CPU 스레드 하나로 처리됩니다. shard가 많을수록 한 검색이 여러 스레드를 동시에 쓰지만, 너무 많으면 노드의 검색 스레드가 금방 찹니다.
- 작은 shard 여러 개는 큰 shard 몇 개보다 자원을 더 씁니다. 공식 문서는 50MB짜리 1,000개를 검색하는 것이 50GB짜리 1개를 검색하는 것보다 훨씬 비싸다고 적습니다.

### 청크 100만 개 인덱스의 계산

shard 크기를 정하려면 먼저 인덱스 크기를 알아야 합니다. 청크 하나가 디스크에서 차지하는 양을 조각별로 셉니다. 벡터 쪽 숫자는 9.x에서 1024차원 float 벡터의 기본 설정(`bbq_hnsw`) 기준이고, 텍스트 쪽은 설명용 값입니다. 조각별 식은 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)에서 다룹니다.

| 조각 | 청크 하나 | 100만 개 |
| --- | --- | --- |
| 벡터 원본 (1024 × 4B) | 4,096B | 4.10GB |
| BBQ 양자화 사본 | 142B | 0.14GB |
| HNSW 그래프 (`m` = 16) | 64B | 0.06GB |
| 본문·제목·메타, 역색인, `_source` (설명용) | 3,000B | 3.00GB |
| 합계 (복사본 하나) | 7,302B | **약 7.3GB** |

복사본 하나가 7.3GB입니다. 지금의 primary 3개로 나누면 shard 하나가 약 2.4GB로, 권장 범위 하한 10GB의 4분의 1입니다. 검색 하나가 shard 3개를 돌며 스레드 3개를 쓰고, 벡터 검색은 shard마다 후보를 따로 모은 뒤 합칩니다. 2.4GB짜리 shard라면 나눠서 얻는 병렬 이득보다 합치는 비용이 큽니다.

앞으로 늘어날 양도 넣습니다. 문서가 3년 뒤 3배(60만 건, 청크 300만 개)가 된다고 하면 7.3 × 3 ≈ 22GB입니다. 여전히 10~50GB 안이므로 **primary 1개**면 됩니다. 청크가 1,000만 개(73GB)까지 간다면 그때 primary 2개(shard당 36.5GB)인 인덱스로 옮기면 됩니다. alias와 reindex가 있으니 지금 먼 미래까지 맞출 필요는 없습니다.

replica는 장애 대비와 검색 처리량으로 정합니다. replica 1이면 복사본이 2개라 노드 하나를 잃어도 데이터가 남습니다. 검색은 primary와 replica 어느 쪽이든 받을 수 있으므로 replica를 2로 올리면 노드 3대가 모두 복사본을 하나씩 갖고 검색을 나눠 받습니다. 초당 20건이라면 replica 1로 시작하고, 검색 지연이 오르면 replica를 올립니다. 디스크는 7.3GB × 2 = 14.6GB(replica 2면 21.9GB)로 노드당 100GB 볼륨에 넉넉합니다.

이 결론에 따라 [색인 운영](./indexing-ops.md)에서 `docs-v2`를 primary 1개로 만들어 옮깁니다. 추정은 추정일 뿐이므로 실제 크기는 재서 확인합니다.

```text
GET _cat/indices/docs-v1?v&h=index,pri,rep,docs.count,pri.store.size,store.size
POST docs-v1/_disk_usage?run_expensive_tasks=true
```

`pri.store.size`가 복사본 하나의 크기이고 `_disk_usage`는 필드별 크기를 알려 줍니다. 단, `_disk_usage`는 이름 그대로 비싼 작업이라 사용량이 적은 시간에 돌립니다.

### shard가 너무 많으면

shard가 너무 많은 상태를 oversharding이라고 합니다. RAG 시스템에서 흔한 경로는 둘입니다.

- **카테고리마다 인덱스**: 권한 분리를 위해 카테고리 40개를 인덱스 40개로 만들고 각각 primary 1, replica 1을 주면 shard 80개입니다. 대부분 수백 MB입니다.
- **날짜마다 인덱스**: 질의 로그를 `query-log-2026.12.18`처럼 매일 새 인덱스에 쌓으면 1년에 365개, replica까지 730개 shard가 쌓입니다.

shard마다 heap, 파일 핸들, 클러스터 상태(cluster state)에 고정 비용이 듭니다. 클러스터 상태는 master 노드가 모든 노드에 배포하는 인덱스·매핑·shard 위치 정보라, 커질수록 매핑 변경이나 인덱스 생성 같은 작업이 느려집니다. 노드 하나가 열 수 있는 shard 수는 기본 1,000개(`cluster.max_shards_per_node`)로 제한되고, 넘으면 새 인덱스 생성이 거절됩니다. 공식 문서는 master 노드에 인덱스 3,000개당 heap 1GB 정도를 잡으라고 안내합니다.

카테고리 분리는 인덱스를 나누는 대신 한 인덱스에 `category` 필드와 필터로 처리하는 방법을 먼저 봅니다([필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md)의 멀티테넌시). 날짜별 로그는 크기로 넘어가는 rollover와 오래된 인덱스 삭제를 [ILM과 스냅샷](./lifecycle-snapshot.md)에서 다룹니다.

## shard 배치 조정: allocation

shard를 어느 노드에 둘지 정하는 일을 <Term>shard allocation</Term>이라고 합니다. 기본으로는 클러스터가 노드마다 shard 수와 디스크가 고르도록 알아서 놓습니다. 운영에서는 복사본을 둘 영역과 shard를 뺄 노드를 직접 정합니다.

**awareness: 같은 영역에 복사본을 몰지 않기.** 노드 3대가 서로 다른 가용 영역(zone)에 있다고 합시다. 노드마다 속성을 붙이고 클러스터에 그 속성을 알려 주면, ES가 같은 shard의 primary와 replica를 같은 zone에 두지 않습니다.

```yaml
# elasticsearch.yml (노드마다 값이 다름)
node.attr.zone: zone-a
```

```json
PUT _cluster/settings
{
  "persistent": {
    "cluster.routing.allocation.awareness.attributes": "zone",
    "cluster.routing.allocation.awareness.force.zone.values": "zone-a,zone-b,zone-c"
  }
}
```

두 번째 줄(forced awareness)은 zone 하나가 통째로 사라졌을 때의 동작을 바꿉니다. 이 설정이 없으면 남은 두 zone에 사라진 replica를 모두 새로 만들어 남은 노드가 갑자기 부담을 떠안습니다. 켜 두면 사라진 zone이 돌아올 때까지 그 replica를 배정하지 않고 yellow로 기다립니다. 쿠버네티스에서 노드의 zone 라벨을 ES 속성으로 넘기는 방법은 [쿠버네티스에서 운영하기](./eck.md)를 보면 됩니다.

**filtering: 특정 노드에서 shard 빼기.** 노드를 없애기 전에는 그 노드의 shard를 미리 다른 노드로 옮깁니다.

```json
PUT _cluster/settings
{ "persistent": { "cluster.routing.allocation.exclude._name": "es-data-2" } }
```

`GET _cat/allocation?v`에서 `es-data-2`의 shard 수가 0이 되면 노드를 내립니다. 끝나면 값을 `null`로 지웁니다. `include`, `require`도 있고, 인덱스 설정(`index.routing.allocation.require.<속성>`)으로 인덱스 하나만 특정 노드 묶음에 둘 수도 있습니다. 예를 들어 질의 로그 인덱스만 디스크가 크고 싼 노드에 둡니다.

## disk watermark

<Term>disk watermark</Term>는 노드 디스크 사용률이 일정 수준을 넘으면 shard 배치를 막고, 더 넘으면 쓰기를 막는 세 단계 경보선입니다. 디스크가 100% 차서 노드가 망가지기 전에 멈추게 하는 장치입니다.

<ShardClusterOpsWatermark />

| 단계 | 기본값 | 넘으면 |
| --- | --- | --- |
| low | 85% | 이 노드에 replica를 새로 배정하지 않음(새 인덱스의 primary는 예외) |
| high | 90% | 이 노드의 shard를 다른 노드로 옮기기 시작 |
| flood_stage | 95% | 이 노드에 shard가 있는 인덱스에 쓰기 금지(`index.blocks.read_only_allow_delete`) |

디스크가 아주 크면 퍼센트가 너무 보수적이 됩니다. 4TB 디스크의 15%는 600GB나 됩니다. 그래서 퍼센트로 정한 경우에는 여유 공간 요구량에 상한(max_headroom)이 붙습니다. 기본 상한은 low 200GB, high 150GB, flood_stage 100GB입니다. 그림의 두 디스크로 계산해 봅니다.

- **100GB 볼륨**: low는 여유 15GB(15%)와 200GB 중 작은 15GB라 85GB에서, high는 90GB, flood_stage는 95GB에서 걸립니다. 퍼센트 그대로입니다.
- **4TB 디스크**: low는 600GB와 200GB 중 작은 200GB라 3.8TB(95%)에서, high는 3.85TB(약 96%), flood_stage는 3.9TB(97.5%)에서 걸립니다.

flood_stage에 걸리면 indexer의 bulk 요청은 항목마다 429와 `cluster_block_exception`(`TOO_MANY_REQUESTS/12/disk usage exceeded flood-stage watermark, index has read-only-allow-delete block`)을 받습니다. 429라서 indexer는 계속 재시도하고, 그동안 Kafka lag이 쌓입니다. 사용률이 high 아래로 내려가면 쓰기 금지는 자동으로 풀립니다. 오래된 인덱스를 지우거나 볼륨을 키워 공간을 만들면 됩니다.

디스크 계획에서는 평소 크기만 보면 안 됩니다. merge는 합치는 동안 옛 segment와 새 segment를 함께 들고 있고, reindex 중에는 `docs-v1`과 `docs-v2`가 동시에 있습니다. 노드 하나가 shard 복사본 7.3GB를 들고 있다면 reindex 중에는 14.6GB, merge 여유까지 생각해 넉넉히 두 배 이상을 잡습니다. 100GB 볼륨에서는 문제없지만, 같은 노드에 질의 로그가 쌓이고 있다면 그쪽이 먼저 low를 넘깁니다.

## JVM heap과 circuit breaker

ES는 Java로 돌고, 노드 메모리는 두 몫으로 나뉩니다. JVM heap은 ES가 객체를 만들어 쓰는 공간이고, 나머지는 운영체제가 파일을 읽어 둔 page cache입니다. Lucene의 segment와 벡터 파일은 page cache로 읽으므로, heap을 너무 크게 잡으면 오히려 검색이 느려집니다.

2026년 12월 기준 공식 문서의 원칙입니다.

- **기본은 자동**: ES가 노드의 역할과 메모리를 보고 heap을 정하며, 대부분의 운영 환경에 이 기본값을 권합니다.
- **직접 정한다면 메모리의 50% 이하**: 컨테이너에서는 호스트가 아니라 컨테이너의 메모리 한도가 기준입니다.
- **compressed oops 한계 이하**: Java는 heap이 일정 크기 아래면 객체 주소를 4바이트로 줄여 씁니다(compressed oops). 이 한계를 넘으면 주소가 8바이트가 되어 heap을 늘려도 쓸 수 있는 양이 별로 늘지 않습니다. 문서는 26GB가 대부분의 시스템에서 안전하고 일부 시스템에서는 30GB까지 된다고 적습니다.
- **최솟값과 최댓값을 같게**: `-Xms`와 `-Xmx`를 같은 값으로 둡니다.

예제 데이터 노드의 컨테이너 메모리 한도가 8Gi라면 heap은 4GB 이하입니다. 나머지 4GB 남짓이 page cache로 갑니다. 이 노드는 `docs` 복사본을 들고 있는데 그중 벡터 검색에 꼭 필요한 양(BBQ 사본 0.14GB와 그래프 0.06GB)은 그 안에 넉넉히 들어갑니다. 벡터가 heap이 아니라 page cache에 올라가는 이유와 필요한 RAM 계산은 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)에, 쿠버네티스 메모리 한도를 정하는 법은 [리소스 요청과 제한](../workloads/resources.md)에 있습니다.

heap이 모자라 노드가 죽는 것을 막기 위해 ES는 <Term>circuit breaker</Term>를 둡니다. 요청이 쓸 메모리를 미리 어림해 한도를 넘으면 그 요청을 거절하는 장치입니다.

| breaker | 기본 한도 (heap 대비) | 무엇을 세나 |
| --- | --- | --- |
| parent | 95% (실제 사용량 기준) | 전체. 아래 breaker들의 합과 실제 heap 사용량 |
| fielddata | 40% | `text` 필드로 정렬·집계할 때 메모리에 올리는 값 |
| request | 60% | 집계 같은 요청 하나가 쓰는 자료구조 |
| in-flight requests | 100% | 지금 받고 있는 요청 본문 (parent 한도에 묶임) |

걸리면 HTTP 429와 `circuit_breaking_exception`이 돌아옵니다. 예를 들어 heap 4GB 노드에 worker 6개가 30MB짜리 bulk를 동시에 보내고, 그사이 누군가 큰 집계를 돌리면 parent breaker가 걸릴 수 있습니다. indexer는 429라서 재시도하고, 집계를 돌린 사람은 오류를 받습니다. 어느 breaker가 몇 번 걸렸는지는 이렇게 봅니다.

```text
GET _nodes/stats/breaker
GET _cat/nodes?v&h=name,node.role,heap.percent,ram.percent,disk.used_percent
GET _nodes/_all/jvm?filter_path=**.using_compressed_ordinary_object_pointers
```

ES 9.3부터는 `GET _cat/circuit_breaker`로 표 형태로도 볼 수 있습니다.

## 노드 재시작과 롤링 업그레이드

배경 절의 복사 폭주는 노드가 곧 돌아올 줄 모르고 클러스터가 replica를 새로 만든 탓입니다. 계획된 재시작이라면 그 전에 replica 배정을 막아 둡니다. 노드를 하나씩 재시작하는 것을 롤링 재시작이라고 하고, 버전을 하나씩 올리는 롤링 업그레이드도 같은 절차를 씁니다. 공식 문서가 안내하는 절차를 따라가 봅니다.

1. replica 배정 막기. primary 배정만 허용합니다.

   ```json
   PUT _cluster/settings
   { "persistent": { "cluster.routing.allocation.enable": "primaries" } }
   ```

2. (선택) 색인을 잠시 멈추고 `POST _flush`. 메모리에만 있던 변경을 디스크에 써 두면 재시작 후 복구가 빨라집니다.
3. 노드 하나를 멈추고, 설정 변경이나 업그레이드를 합니다.
4. 노드를 다시 띄우고 `GET _cat/nodes`로 클러스터에 들어왔는지 확인합니다.
5. 배정 다시 허용. `null`로 지워 기본값 `all`로 돌립니다.

   ```json
   PUT _cluster/settings
   { "persistent": { "cluster.routing.allocation.enable": null } }
   ```

6. `GET _cat/health`가 green이 되고 복구가 끝날 때까지 기다린 뒤 다음 노드로 넘어갑니다.

1단계 덕분에 노드가 빠진 동안 replica가 다른 노드에 복사되지 않습니다. 노드가 돌아오면 디스크에 남아 있던 자기 shard 복사본을 그대로 다시 쓰고, 빠져 있던 동안의 변경만 따라잡습니다. 수 GB를 통째로 옮기는 일이 몇 초~몇 분의 따라잡기로 줄어듭니다. 5단계를 잊으면 그 뒤로 replica가 영영 배정되지 않아 클러스터가 yellow로 남습니다. 6단계에서 green을 기다리지 않고 다음 노드를 내리면, 아직 복구되지 않은 shard는 마지막 복사본마저 내려가 red가 될 수 있습니다.

쿠버네티스에서 ECK 오퍼레이터로 운영하면 오퍼레이터가 이 절차를 대신 밟습니다. 그러니 파드를 직접 지우지 말고 Elasticsearch 리소스의 버전이나 설정을 바꿔 오퍼레이터에게 맡깁니다. 자세한 동작은 [쿠버네티스에서 운영하기](./eck.md)에, 업그레이드 가능한 버전 조합과 순서는 공식 업그레이드 문서에 있습니다.

## 흔한 실수

- **shard 수를 다른 시스템 숫자에 맞춤**: Kafka 파티션 6개는 소비 병렬도를 위한 숫자라 ES shard 수와 관계가 없습니다. shard 수는 인덱스 크기에서 계산합니다.
- **개발 클러스터에 replica 1**: 노드 1대면 영원히 yellow입니다. 운영 모니터링이 yellow에 둔감해지는 원인이 됩니다.
- **flood_stage를 넘은 뒤 watermark만 올림**: 당장은 풀리지만 디스크가 실제로 꽉 차면 노드가 망가집니다. 공간을 만드는 것이 먼저입니다.
- **heap을 메모리의 대부분으로 잡음**: page cache가 줄어 벡터 검색이 디스크를 읽습니다. 컨테이너 한도의 절반 이하로 둡니다.
- **재시작 뒤 allocation을 다시 켜지 않음**: 클러스터가 yellow로 남고, 다음 장애에 데이터를 잃을 수 있습니다.
- **카테고리·테넌트마다 인덱스**: 작은 shard 수백 개가 heap과 클러스터 상태를 잡아먹습니다. 필드와 필터로 나누는 방법을 먼저 봅니다.

## 정리

1. health는 shard 배정 상태
   - green 모두, yellow replica 일부 미배정, red primary 일부 미배정
   - 이유는 `_cluster/allocation/explain`의 decider로 확인. 노드 1대에 replica 1이면 늘 yellow
2. shard 크기와 개수
   - 10~50GB, 2억 문서 미만. primary 수는 고정, replica 수는 언제든 변경
   - 청크 100만 개는 복사본 하나 약 7.3GB라 primary 1개. 3배로 늘어도 22GB
   - 작은 shard 여러 개는 heap, 클러스터 상태, 검색 스레드를 더 씀
3. allocation
   - awareness로 같은 zone에 복사본을 몰지 않음. forced awareness는 zone 장애 때 남은 노드 과부하를 막음
   - filtering의 `exclude._name`으로 노드를 비운 뒤 내림
4. disk watermark
   - 85% 새 replica 금지, 90% shard 이동, 95% 쓰기 금지. 큰 디스크는 200·150·100GB 상한이 적용
   - 쓰기 금지는 high 아래로 내려가면 자동 해제
5. 메모리
   - heap은 자동 또는 한도의 50% 이하·약 26GB 이하, `-Xms` = `-Xmx`. 나머지는 page cache
   - circuit breaker가 걸리면 429 `circuit_breaking_exception`
6. 롤링 재시작
   - `primaries`로 replica 배정 막기 → 재시작 → `null`로 되돌리기 → green 확인 후 다음 노드

## 퀴즈

<Quiz items={[
  {ask: '청크 하나가 디스크에서 약 7.3KB이고, 청크는 지금 100만 개, 3년 뒤 300만 개로 늘 것으로 봅니다. 공식 문서의 shard 크기 기준(10~50GB)에 따르면 새 인덱스의 primary shard는 몇 개가 맞습니까?', opts: ['1개', '6개 (Kafka 파티션 수에 맞춤)', '12개 (노드 3대 × 4)'], ans: 0, why: '복사본 하나가 지금 약 7.3GB, 3년 뒤 약 22GB라 shard 1개로 10~50GB 범위에 들어갑니다. 6개로 나누면 shard가 1.2~3.7GB로 너무 작아 검색마다 스레드와 합치는 비용만 늘어납니다. 더 커지면 그때 reindex로 옮깁니다.'},
  {ask: '4TB 디스크를 쓰는 노드의 사용량이 3.82TB(95.5%)입니다. watermark는 기본값 그대로입니다. 이 노드에서 지금 일어나는 일은 무엇입니까?', opts: ['쓰기 금지(flood_stage)가 걸렸다', '새 replica 배정이 막혔지만(low) 아직 shard 이동(high)이나 쓰기 금지는 아니다', '아무 일도 없다'], ans: 1, why: '퍼센트 watermark에는 여유 공간 상한이 붙습니다. low는 여유 200GB(3.8TB 사용), high는 150GB(3.85TB), flood_stage는 100GB(3.9TB)에서 걸립니다. 3.82TB는 low만 넘었습니다. 95.5%라고 해서 flood_stage(95%)가 걸리지는 않습니다.'},
  {ask: '롤링 재시작 중에 1단계(`cluster.routing.allocation.enable: primaries`)를 빼먹고 노드를 내렸고, 노드가 다시 뜨는 데 5분이 걸렸습니다. 어떤 일이 생깁니까?', opts: ['아무 일도 없다. 노드가 돌아오면 원래대로 된다', '1분(delayed_timeout) 뒤 남은 노드에 replica를 새로 복사하기 시작해 디스크·네트워크 부하가 생긴다', '클러스터가 red가 된다'], ans: 1, why: 'replica 배정이 열려 있으면 노드가 빠진 뒤 기본 1분이 지나 클러스터가 다른 노드에 replica를 새로 만듭니다. primary는 다른 노드의 replica가 이어받으므로 red는 아닙니다. 노드가 돌아오면 이미 만든 복사본 때문에 shard가 다시 옮겨지기도 합니다.'},
]} />

## 영상으로 보기

- [[처음부터 시작하는 elastic] 2-1 인덱스 샤드 모니터링](https://www.youtube.com/watch?v=1ZQ2n5K4pGg): 한국 Elastic 사용자 그룹, 약 18분
- [토스ㅣSLASH 23 - 대규모 로그 처리도 OK! Elasticsearch 클러스터 개선기](https://www.youtube.com/watch?v=_SJYU4lHa28): 토스, 약 17분

<details>
<summary>더 깊이: 배정 판단, 복구, 참고한 문서</summary>

**allocation decider.** 클러스터는 shard 하나를 놓을 때 노드마다 여러 판정기(decider)를 차례로 묻고, 하나라도 NO면 그 노드에 두지 않습니다. 본문에 나온 `same_shard`(같은 shard 복사본 중복 금지), `disk_threshold`(watermark) 말고도 `awareness`(zone 규칙), `filter`(include·exclude·require), `max_retry`(배정이 여러 번 실패하면 멈춤) 등이 있습니다. `max_retry`로 멈춘 shard는 원인을 고친 뒤 `POST _cluster/reroute?retry_failed=true`로 다시 시도합니다. `allocation/explain` 응답에 decider 이름이 나오므로 이 목록을 알면 원인을 빨리 찾습니다.

**재시작 뒤 복구가 빠른 이유.** 각 쓰기에는 primary가 매긴 순번(sequence number)이 있고, 복사본마다 어디까지 반영했는지 기록합니다. 노드가 돌아오면 primary는 그 복사본이 놓친 순번 이후의 작업만 보내 줍니다(operation 기반 복구). 놓친 작업이 너무 많거나 기록이 정리됐다면 segment 파일을 통째로 복사합니다. flush가 복구를 돕는 이유가 여기에 있습니다.

**노드 종료 API.** 9.x에는 노드를 내리기 전에 클러스터에 알리는 node shutdown API가 있어, 재시작(`restart`)이라고 알리면 그 노드의 replica 배정을 정해진 시간만큼 미룹니다. ECK 같은 오퍼레이터는 이런 API를 이용해 파드를 교체합니다.

**heap 자동 계산.** 자동 계산은 노드 역할과 메모리를 보고 정해지며, 계산식은 버전마다 바뀔 수 있어 본문에 적지 않았습니다. 실제 값은 `GET _cat/nodes?v&h=name,heap.max`로 확인합니다.

**확인한 버전.** 2026년 12월 기준 Elasticsearch 9.x 공식 문서로 확인했습니다. shard 배치, 디스크 크기, 메모리 한도는 설명용 값입니다.

참고한 문서입니다.

- https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/size-shards
- https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/cluster-level-shard-allocation-routing-settings
- https://www.elastic.co/docs/deploy-manage/distributed-architecture/shard-allocation-relocation-recovery/delaying-allocation-when-node-leaves
- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-cluster-health
- https://www.elastic.co/docs/troubleshoot/elasticsearch/fix-watermark-errors
- https://www.elastic.co/docs/reference/elasticsearch/jvm-settings
- https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/circuit-breaker-settings
- https://www.elastic.co/docs/troubleshoot/elasticsearch/circuit-breaker-errors
- https://www.elastic.co/docs/deploy-manage/maintenance/start-stop-services/full-cluster-restart-rolling-restart-procedures
- https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules

</details>
