---
title: 장애 대응 (Elasticsearch troubleshooting)
sidebar_position: 15
sidebar_custom_props:
  short: ES 장애 대응
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import EsTroubleshootingFlow from '@site/src/components/viz/infra/es/EsTroubleshootingFlow';
import Term from '@site/src/components/Term';

Elasticsearch 장애는 앱 쪽에서 먼저 드러납니다. `agent-api`의 검색이 타임아웃 나거나, `indexer`의 bulk 요청이 429를 받거나, Kafka consumer group `indexer`의 lag가 쌓입니다. 이 페이지는 이런 증상에서 출발해 어떤 API를 어떤 순서로 불러 원인을 좁히는지, 실제 응답을 한 줄씩 읽으며 따라갑니다. 명령은 Kibana Dev Tools나 `curl`로 그대로 실행할 수 있습니다. ECK 클러스터에 붙는 방법은 [쿠버네티스에서 운영하기](./eck.md)에 있습니다.

이런 상황에서 쓰입니다.

- **클러스터가 red**: 모니터링 알림이 오고 일부 질문에 답이 빠집니다.
- **색인이 밀림**: bulk 응답에 `es_rejected_execution_exception`이 섞이고 consumer lag가 줄지 않습니다.
- **색인이 아예 안 됨**: bulk가 `disk usage exceeded flood-stage watermark` 오류로 모두 실패합니다.
- **검색이 느림**: 평소 200ms이던 검색이 몇 초씩 걸리고 시간대에 따라 들쭉날쭉합니다.
- **노드가 자꾸 빠짐**: 로그에 GC 경고가 찍히고 노드가 클러스터에서 나갔다 들어옵니다.

## 문제점

새벽 3시에 `agent-api` 로그에 `ConnectionTimeout`이 쌓이기 시작했다고 합시다. 앱이 아는 것은 "검색 요청이 10초 안에 돌아오지 않는다"뿐입니다. 그 뒤에는 원인이 여럿 있을 수 있습니다. 노드 하나가 빠져 일부 shard를 쓸 수 없을 수도, 검색 스레드가 모두 바빠 요청이 줄 서 있을 수도, heap이 차서 GC로 멈춰 있을 수도, 특정 질의 하나가 무거울 수도 있습니다. 원인마다 손볼 곳이 다르고 엉뚱한 곳을 건드리면 더 나빠집니다. 예를 들어 노드가 GC로 멈춘 상황에서 재시작부터 하면 shard 복구까지 겹쳐 부하가 더 커집니다.

그래서 넓게 보고 좁혀 갑니다. 아래 그림은 이 페이지가 따라갈 판단 순서입니다. 클러스터 상태, 노드 자원, 스레드 풀, 개별 질의 순서로 내려가며 단계마다 명령 하나로 다음 갈림길을 고릅니다.

<EsTroubleshootingFlow />

그림 맨 위 갈림길이 `_cluster/health`입니다. red나 yellow면 shard 배치 문제부터 봅니다(왼쪽 가지). green인데 느리거나 거절된다면 노드의 heap·CPU·디스크를 보고(가운데), 자원이 정상이면 스레드 풀 대기열과 느린 질의를 봅니다(오른쪽). 아래 절들이 그림의 가지를 하나씩 따라갑니다.

## 처음 5분: 세 가지 명령

어떤 증상이든 이 세 명령으로 시작합니다.

```json
GET _cluster/health?filter_path=status,number_of_nodes,*_shards

{
  "status": "red",
  "number_of_nodes": 5,
  "active_primary_shards": 41,
  "active_shards": 79,
  "relocating_shards": 0,
  "initializing_shards": 2,
  "unassigned_shards": 5,
  "delayed_unassigned_shards": 0
}
```

<Term>cluster health</Term>의 `status`는 셋 중 하나입니다. green은 모든 shard가 제자리에 있다는 뜻이고, yellow는 primary는 모두 있지만 replica 일부가 없다는 뜻입니다. red는 primary가 없는 shard가 하나 이상 있다는 뜻이라 그 shard의 데이터는 검색도 색인도 안 됩니다. 위 응답은 노드가 6대여야 하는데 5대이고 할당되지 않은 shard가 5개입니다. 노드 하나가 빠졌다는 강한 단서입니다.

```text
GET _cat/nodes?v&h=name,node.role,heap.percent,ram.percent,cpu,load_1m,disk.used_percent&s=name

name               node.role heap.percent ram.percent cpu load_1m disk.used_percent
rag-es-es-data-0   his                 71          99  38    1.62             62.10
rag-es-es-data-1   his                 93          99  97    7.85             86.30
rag-es-es-master-0 m                   34          71   3    0.08              4.20
rag-es-es-master-1 m                   31          70   2    0.05              4.20
rag-es-es-master-2 m                   29          70   2    0.04              4.20
```

`rag-es-es-data-2`가 목록에 없습니다. `data-1`은 heap 93%, CPU 97%로 혼자 바쁩니다. `ram.percent`가 99%인 것은 정상입니다. OS가 남는 메모리를 page cache로 채우기 때문이고 메모리 부족을 볼 때는 이 칸이 아니라 heap과 컨테이너 OOM을 봅니다. `data-1`은 디스크도 86%로 높습니다. `node.role`의 글자는 `h`(data_hot), `i`(ingest), `s`(data_content), `m`(master)이고 범용 data 역할이면 `d`가 붙습니다.

```json
GET _health_report?filter_path=status,indicators.*.status,indicators.*.symptom
```

health report는 shard 할당, 디스크, master 안정성, ILM, SLM 같은 항목을 Elasticsearch가 스스로 점검해 항목마다 상태와 증상을 한 줄로 알려 줍니다. 무엇부터 볼지 모를 때 출발점으로 좋습니다. SLM이 며칠째 실패한 것처럼 앱 증상이 없는 문제도 여기서 드러납니다.

쿠버네티스 쪽도 함께 봅니다. 빠진 노드가 왜 빠졌는지는 대개 파드 상태에 있습니다.

```bash
kubectl -n rag get elasticsearch rag-es
kubectl -n rag get pods -l elasticsearch.k8s.elastic.co/cluster-name=rag-es
kubectl -n rag describe pod rag-es-es-data-2 | sed -n '/Last State/,/Exit Code/p'
```

`Last State: Terminated, Reason: OOMKilled, Exit Code: 137`이면 컨테이너 전체 메모리가 limits를 넘은 것이고, `Pending`이면 노드 자원이나 PVC를 못 잡은 것입니다(→ [장애 확인](../kubernetes/troubleshooting.md)).

## 증상별로 볼 곳

| 증상 | 먼저 볼 명령 | 흔한 원인 | 처치 방향 |
| --- | --- | --- | --- |
| 클러스터 red·yellow | `_cluster/health`, `_cat/shards`, `_cluster/allocation/explain` | 노드 이탈, 디스크 low watermark, 할당 규칙, 재시도 한도 초과 | 노드 복구, 디스크 확보, 원인 해결 뒤 `_cluster/reroute?retry_failed` |
| 색인 거절(429) | `_cat/thread_pool/write`, `_nodes/stats/indexing_pressure` | bulk가 너무 크거나 동시 요청이 많음, 노드 하나에 쓰기가 몰림 | backoff 재시도, bulk 크기·동시성 줄이기 |
| 색인 전부 실패, 읽기 전용 | `_cat/allocation`, 오류 문구 | 디스크 95%(flood stage) | 디스크 확보·확장, 90% 아래로 내려오면 자동 해제 |
| 검색 느림 | slow log, `profile`, `_nodes/hot_threads`, `_cat/thread_pool/search` | 무거운 질의, 큰 `num_candidates`, page cache 부족, segment 과다 | 질의 고치기, 메모리 확보, 대기열 원인 제거 |
| heap 부족·GC | `_nodes/stats/jvm`(old 영역), `_nodes/stats/breaker`, 로그의 GC 경고 | 큰 집계, text 필드 fielddata, shard 과다 | 요청 크기 제한, 매핑 고치기, shard 줄이기 |

## red와 unassigned shard

위 사례를 이어 갑니다. 어떤 shard가 할당되지 않았는지 봅니다.

```text
GET _cat/shards?v&h=index,shard,prirep,state,node,unassigned.reason&s=state

index                       shard prirep state      node              unassigned.reason
docs-v1                     2     p      UNASSIGNED                   NODE_LEFT
docs-v1                     2     r      UNASSIGNED                   NODE_LEFT
docs-v1                     0     r      UNASSIGNED                   NODE_LEFT
.ds-rag-query-logs-...-03   0     r      UNASSIGNED                   NODE_LEFT
rag-ingest-history-...      0     r      UNASSIGNED                   NODE_LEFT
docs-v1                     1     r      INITIALIZING rag-es-es-data-0
...
```

`docs-v1`의 2번 shard는 primary(`p`)와 replica(`r`)가 모두 할당되지 않았습니다. 이것이 red의 원인입니다. 둘 다 `NODE_LEFT`, 즉 그 shard를 들고 있던 노드가 나갔습니다. replica 1인 인덱스에서 primary와 replica가 함께 사라졌다면, 한 노드가 빠지기 전에 다른 노드도 이미 빠져 있었거나 replica가 아직 복구 중이었다는 뜻입니다. 나머지 셋은 replica만 없으니 yellow 몫입니다.

shard 하나를 골라 왜 할당되지 않는지 물어봅니다. 이 API가 장애 대응에서 가장 많이 쓰는 명령입니다.

```json
GET _cluster/allocation/explain
{ "index": "docs-v1", "shard": 0, "primary": false }
```

```json
{
  "index": "docs-v1", "shard": 0, "primary": false,
  "current_state": "unassigned",
  "unassigned_info": { "reason": "NODE_LEFT", "details": "node_left [...]" },
  "can_allocate": "no",
  "allocate_explanation": "Elasticsearch isn't allowed to allocate this shard to any of the nodes in the cluster. ...",
  "node_allocation_decisions": [
    { "node_name": "rag-es-es-data-0", "node_decision": "no",
      "deciders": [ { "decider": "same_shard", "decision": "NO",
                      "explanation": "a copy of this shard is already allocated to this node ..." } ] },
    { "node_name": "rag-es-es-data-1", "node_decision": "no",
      "deciders": [ { "decider": "disk_threshold", "decision": "NO",
                      "explanation": "the node is above the low watermark cluster setting [cluster.routing.allocation.disk.watermark.low=85%] ..." } ] }
  ]
}
```

응답은 줄인 예이고 문구는 버전마다 조금씩 다릅니다. 읽는 순서는 이렇습니다.

1. **`can_allocate`**: `no`면 지금 상태로는 어디에도 놓일 수 없습니다. `yes`나 `throttled`면 곧 놓일 테니 기다립니다.
2. **`node_allocation_decisions`**: 노드마다 왜 안 되는지 나옵니다. 노드별로 `deciders` 안의 `explanation`을 읽습니다.
3. **`data-0`은 `same_shard`**: 이 shard의 primary가 이미 `data-0`에 있습니다. 같은 shard의 두 벌은 같은 노드에 놓지 않으니 정상적인 거절입니다.
4. **`data-1`은 `disk_threshold`**: 디스크가 85%(low watermark)를 넘어 새 shard를 받지 않습니다.

남은 노드가 두 대뿐인데 하나는 이미 같은 shard를 갖고 있고 다른 하나는 디스크가 차서 replica를 놓을 곳이 없습니다. 처치는 `data-2`를 되살리는 것이고 그와 별개로 `data-1`의 디스크를 확보해야 합니다. 노드가 잠깐 빠졌다 돌아오는 경우를 위해 Elasticsearch는 노드가 나간 뒤 1분 동안 replica를 새로 만들지 않고 기다립니다(`delayed_unassigned_shards`에 잡힘). 그 사이 돌아오면 데이터를 처음부터 복사하지 않습니다.

할당이 실패를 거듭하면 Elasticsearch는 몇 번 재시도한 뒤 멈춥니다. 이때 `unassigned.reason`은 `ALLOCATION_FAILED`이고 explain에 재시도 한도에 도달했다는 문구가 나옵니다. 원인을 고친 다음 다시 시도하게 합니다.

```json
POST _cluster/reroute?retry_failed
```

노드가 영영 돌아오지 않고 replica도 없는 primary는 데이터를 잃은 것입니다. 이때 쓸 수 있는 길은 스냅샷에서 그 인덱스를 복원하는 것([ILM과 스냅샷](./lifecycle-snapshot.md)), 원본에서 다시 색인하는 것, 데이터 손실을 받아들이고 `allocate_empty_primary`로 빈 shard를 만드는 것입니다. 마지막 방법은 나중에 옛 노드가 돌아와도 그 데이터가 빈 shard로 덮일 수 있다고 공식 문서가 경고합니다. 이 시스템에서는 `docs-v1`을 스냅샷에서 복원하고 Kafka에서 그 뒤 이벤트를 다시 읽는 쪽이 정석입니다.

## 디스크가 차서 읽기 전용이 될 때

`indexer` 로그가 이렇게 바뀝니다.

```text
429 TOO_MANY_REQUESTS/12/disk usage exceeded flood-stage watermark, index has read-only-allow-delete block
```

디스크 watermark는 세 단계입니다. 85%(low)를 넘으면 그 노드에 새 shard를 놓지 않고, 90%(high)를 넘으면 shard를 다른 노드로 옮기기 시작하며, 95%(flood stage)를 넘으면 그 노드에 shard가 있는 인덱스에 쓰기 차단(`index.blocks.read_only_allow_delete`)을 겁니다. 검색과 삭제는 되고 색인만 막힙니다.

```text
GET _cat/allocation?v&h=node,shards,disk.indices,disk.used,disk.avail,disk.percent

node              shards disk.indices disk.used disk.avail disk.percent
rag-es-es-data-0      27       238gb     251gb      69gb           78
rag-es-es-data-1      27       289gb     304gb      16gb           95
rag-es-es-data-2      26       240gb     253gb      67gb           79
```

`data-1`만 95%입니다. 노드 디스크가 320Gi로 같은데 이 노드에만 질의 로그의 큰 backing index가 몰렸습니다. 처치 순서입니다.

1. **공간을 만듭니다.** 지워도 되는 오래된 질의 로그 backing index를 지우거나, replica를 줄이거나, ECK에서 PVC 용량을 늘립니다(→ [쿠버네티스에서 운영하기](./eck.md)).
2. **차단은 자동으로 풀립니다.** 그 노드 사용률이 high watermark(90%) 아래로 내려오면 Elasticsearch가 쓰기 차단을 스스로 걷습니다. 예전 버전처럼 `index.blocks.read_only_allow_delete: null`을 직접 넣을 일은 보통 없습니다.
3. **재발을 막습니다.** ILM 보관 기간과 rollover 크기를 다시 보고, 디스크 사용률 80%에 알림을 겁니다.

급할 때 watermark 값을 잠깐 올리는 방법도 있지만 디스크가 꽉 차면 merge와 복구가 실패해 더 큰 장애가 되므로 공간을 확보한 뒤 바로 기본값으로 되돌립니다.

## 색인이 밀릴 때: 429와 스레드 풀

`indexer`는 bulk 요청을 보냅니다. 노드가 바쁘면 Elasticsearch는 요청을 무한히 쌓지 않고 429로 거절합니다. 여기서 Python 개발자가 자주 놓치는 점이 있습니다. bulk 요청 전체는 HTTP 200으로 돌아오고 거절은 **항목별로** 들어 있습니다.

```json
{
  "took": 30, "errors": true,
  "items": [
    { "index": { "_index": "docs-v1", "_id": "d1042#3", "status": 201, "result": "created" } },
    { "index": { "_index": "docs-v1", "_id": "d1042#4", "status": 429,
                 "error": { "type": "es_rejected_execution_exception",
                            "reason": "rejected execution of ... on EsThreadPoolExecutor[name = rag-es-es-data-1/write, queue capacity = 10000, ...]" } } }
  ]
}
```

HTTP 상태만 보고 성공으로 처리하면 `d1042#4` 청크가 조용히 빠집니다. `errors`가 true면 항목을 돌며 429는 지수 backoff로 다시 보내고, 400대 다른 오류(매핑 충돌 등)는 다시 보내지 말고 `docs.ingest.dlq`로 넘깁니다. elasticsearch-py의 `helpers.streaming_bulk`는 `max_retries`, `initial_backoff`를 주면 429 항목을 알아서 다시 보냅니다. 재시도해도 결과가 같도록 `chunk_id`를 `_id`로 쓰는 이유는 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에 있습니다.

어느 노드의 어느 <Term>thread pool</Term>이 넘쳤는지 봅니다.

```text
GET _cat/thread_pool/write,search?v&h=node_name,name,size,active,queue,rejected,completed

node_name          name   size active queue rejected completed
rag-es-es-data-0   search    4      1     0        0   1841230
rag-es-es-data-0   write     2      2    12        0    912334
rag-es-es-data-1   search    4      4    37        0   1802210
rag-es-es-data-1   write     2      2  9871     4120    930021
rag-es-es-data-2   search    4      1     0        0   1838871
rag-es-es-data-2   write     2      1     0        0    401220
```

- `size`: 스레드 수입니다. write는 프로세서 수와 같아 `node.processors: 2`면 2입니다.
- `active`: 지금 일하는 스레드, `queue`: 줄 선 작업, `rejected`: 노드가 뜬 뒤 거절한 누적 수입니다.
- write 대기열 상한은 `max(10000, 프로세서 수 × 750)`이라 2코어면 10000입니다. `data-1`이 9871로 거의 찼고 이미 4120건을 거절했습니다.

세 노드 중 `data-1`만 넘쳤으니 쓰기가 한 노드에 몰린 것입니다. 이 시스템에서 흔한 원인은 질의 로그 data stream이 primary shard 1개로 돌아 write index의 primary가 마침 `data-1`에 있는 경우입니다. 초당 20건씩 들어오는 로그와 `indexer`의 bulk가 같은 노드에서 다툽니다. 처치는 이렇습니다.

- **보내는 쪽을 줄입니다.** `indexer`의 동시 bulk 수와 bulk 하나의 크기(문서 수보다 바이트로, 보통 수 MB 단위)를 줄입니다. 대기열이 크다고 좋은 것이 아니라 대기열이 찼다는 것 자체가 처리량보다 많이 보낸다는 신호입니다.
- **쓰기를 고르게 나눕니다.** 쓰기가 많은 인덱스의 primary shard 수를 노드 수에 맞추거나, 쓰기가 몰리는 노드를 확인해 shard 배치를 바꿉니다(→ [샤드 설계와 클러스터 운영](./shard-cluster-ops.md)).
- **대량 재색인 중이면** `refresh_interval`을 늘리는 등 색인 쪽 설정을 봅니다(→ [색인 운영](./indexing-ops.md)).

`queue_size`를 늘리는 것은 처치가 아닙니다. 거절이 늦게 일어날 뿐이고 그동안 대기 작업이 heap을 씁니다. 429 중에는 스레드 풀이 아니라 색인 압력(indexing pressure, 진행 중인 색인 요청이 heap을 일정 비율 넘게 쓰면 거절) 때문인 것도 있습니다. 이때 `reason`에 `coordinating operation`이나 `primary operation` 같은 문구가 들어가고 `GET _nodes/stats?filter_path=nodes.*.indexing_pressure`로 확인합니다. Kafka 쪽에서는 consumer lag로 같은 증상이 보입니다(→ [모니터링과 장애 대응](../kafka/kafka-troubleshooting.md)).

## 검색이 느릴 때

클러스터가 green이고 노드 자원도 멀쩡한데 검색만 느리다면 대기열과 질의를 봅니다. 숫자로 따라가 봅니다(설명용 값). 질의가 초당 20건이고 alias `docs`가 가리키는 `docs-v1`이 primary shard 3개라고 합시다. 검색 하나는 shard마다 한 벌씩, 3개 작업으로 나뉘어 데이터 노드 3대에 고르게 갑니다. 노드 한 대가 받는 shard 작업은 초당 20 × 3 ÷ 3 = 20건입니다.

- shard 작업 하나가 150ms 걸리면 노드마다 동시에 20 × 0.15 = 3개가 돌고 있습니다. search 스레드 풀 크기는 `int(프로세서 수 × 3 ÷ 2) + 1`이라 2코어에서 4입니다. 3개는 4 안에 들어가 대기열이 0입니다.
- 어느 날 page cache가 모자라 shard 작업이 400ms로 늘면 필요한 동시 실행이 20 × 0.4 = 8개가 됩니다. 스레드는 4개뿐이라 노드 한 대가 처리할 수 있는 양은 초당 4 ÷ 0.4 = 10건입니다. 들어오는 20건 중 10건이 매초 대기열에 쌓이고 1분이면 600건이 줄을 섭니다. 기다리는 시간까지 더해져 `agent-api`의 10초 타임아웃에 걸립니다.

작업 시간이 150ms에서 400ms로 3배가 안 되게 늘었을 뿐인데 응답이 수십 배 느려지는 까닭이 이것입니다. 처리 능력을 넘는 순간부터 대기열이 끝없이 자랍니다. 위의 `_cat/thread_pool` 출력에서 `data-1`의 search `active` 4, `queue` 37이 이 상태의 시작입니다. 그러니 "왜 작업 하나가 느려졌나"를 찾아야 합니다. 도구가 셋입니다.

**<Term>slow log</Term>.** 정해진 시간보다 오래 걸린 shard 단위 검색을 로그로 남깁니다. 기본은 꺼져 있습니다(`-1`).

```json
PUT docs-v1/_settings
{
  "index.search.slowlog.threshold.query.warn": "2s",
  "index.search.slowlog.threshold.query.info": "500ms",
  "index.search.slowlog.threshold.fetch.warn": "1s",
  "index.search.slowlog.include.user": true
}
```

컨테이너에서는 로그가 표준 출력으로 나오는 것이 보통이라 `kubectl -n rag logs rag-es-es-data-1 | grep index.search.slowlog`로 거를 수 있습니다. 로그에는 걸린 시간, shard, 질의 본문이 남습니다. 같은 모양의 질의가 반복해서 찍히면 그 질의가 범인입니다.

**profile API.** 의심 가는 질의 하나에 `"profile": true`를 붙여 다시 보내면 shard마다 어느 부분에 시간을 썼는지 나눠 보여 줍니다.

```json
GET docs/_search
{
  "profile": true,
  "query": { "bool": { "must": { "match": { "body": "연차 이월 규정" } },
                       "filter": { "term": { "category": "hr" } } } },
  "knn": { "field": "embedding", "query_vector": [0.12, -0.03], "k": 10, "num_candidates": 2000 }
}
```

응답의 `profile.shards[]`에 질의 종류별 `time_in_nanos`와 세부 항목이 나오고, kNN 부분은 비교한 벡터 수(`vector_operations_count`) 같은 값이 따로 나옵니다. 위 요청에서 kNN 쪽이 시간의 대부분을 쓰고 비교 수가 많다면 `num_candidates` 2000이 원인입니다. 기본값(`1.5 × k`)에서 시작해 recall을 재며 올립니다(→ [검색 쿼리](./query-dsl.md)). profile은 그 자체로 무거우니 운영에서는 질의 하나에만 씁니다.

**hot threads.** 노드에서 지금 CPU를 가장 많이 쓰는 스레드와 그 스택을 보여 줍니다.

```text
GET _nodes/rag-es-es-data-1/hot_threads?threads=3&interval=500ms

::: {rag-es-es-data-1}{...}
   Hot threads at 2026-12-18T03:02:11Z, interval=500ms, busiestThreads=3, ignoreIdleThreads=true:

   96.1% [cpu=96.1%, other=0.0%] (480ms out of 500ms) cpu usage by thread 'elasticsearch[rag-es-es-data-1][search][T#2]'
     ...
       org.apache.lucene.util.hnsw.HnswGraphSearcher.searchLevel(...)
```

(줄인 예) 스레드 이름의 `[search]`, `[write]`, `[refresh]`, `[force_merge]` 등으로 무엇이 CPU를 쓰는지 알 수 있습니다. 검색 스레드가 HNSW 탐색에 몰려 있으면 kNN 비용, `[force_merge]`나 merge 스레드가 상위면 누군가 쓰기 중인 인덱스를 force merge하고 있을 수 있습니다. GC가 많으면 `other` 칸이 커집니다.

kNN이 느린데 CPU가 아니라 디스크 읽기가 많다면 page cache 부족입니다. 벡터는 heap이 아니라 page cache에서 읽히므로 heap을 늘리면 오히려 나빠집니다. segment가 많아도 kNN이 느려집니다. 둘 다 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)에서 다룹니다.

## heap 부족과 GC

heap이 차면 GC(쓰지 않는 메모리를 거둬들이는 작업)가 자주, 오래 돕니다. 그동안 노드가 멈추므로 응답이 늦고, 길게 멈추면 master가 노드가 죽었다고 보고 클러스터에서 뺍니다. 앞 사례의 `data-2`가 빠진 원인이 이것일 수도 있습니다.

heap 사용률(`heap.percent`)은 GC 직전과 직후에 크게 오르내려서 순간값으로는 판단하기 어렵습니다. 공식 문서는 오래 살아남은 객체가 쌓이는 old 영역의 사용률을 보라고 합니다.

```json
GET _nodes/stats?filter_path=nodes.*.name,nodes.*.jvm.mem.pools.old
```

`used_in_bytes ÷ max_in_bytes`가 85%를 계속 넘으면 손봐야 합니다. 로그에는 이런 줄이 남습니다.

```text
[gc][1234] overhead, spent [21s] collecting in the last [40s]
```

40초 중 21초를 GC에 썼다는 뜻입니다. 건강한 노드의 young GC는 50ms 안쪽으로 10초에 한 번쯤, old GC는 1초 안쪽으로 10분에 한 번 이하가 기준입니다.

heap이 모자라기 직전에는 <Term>circuit breaker</Term>가 요청을 먼저 끊습니다. 요청 하나가 heap을 너무 많이 쓸 것 같으면 실행하지 않고 오류를 돌려주는 안전장치입니다. 응답에 `circuit_breaking_exception`과 `[parent] Data too large`가 나오고 HTTP 상태는 429입니다. `GET _nodes/stats/breaker`의 `tripped` 수로 어느 breaker가 몇 번 끊었는지 봅니다.

이 시스템에서 heap을 많이 쓰는 원인은 대체로 이렇습니다.

- **큰 집계**: 관리 화면에서 질의 로그를 `top_chunk_ids`로 수백만 버킷까지 집계합니다. `search.max_buckets`와 요청 크기를 제한합니다.
- **text 필드 fielddata**: `question` 같은 text 필드로 정렬·집계하려고 `fielddata: true`를 켜면 heap에 큰 구조가 올라갑니다. keyword 하위 필드를 두고 그쪽으로 집계합니다(→ [매핑과 분석기](./mapping-analyzer.md)). `GET _cat/fielddata?v&s=size:desc`로 확인합니다.
- **shard가 너무 많음**: 작은 backing index가 수천 개 쌓이면 shard마다 드는 메모리가 합쳐집니다. rollover 주기를 늘리고 오래된 인덱스를 지웁니다(→ [ILM과 스냅샷](./lifecycle-snapshot.md)).

쿠버네티스에서는 두 가지를 구분합니다. heap이 찬 것은 Elasticsearch 로그의 GC 경고, circuit breaker 오류, `OutOfMemoryError`로 나타나고 컨테이너는 그대로입니다. 컨테이너가 `OOMKilled`(137)로 재시작했다면 heap이 아니라 heap 밖 메모리까지 합친 컨테이너 전체가 limits를 넘은 것입니다. 처치도 다릅니다. 앞의 경우는 요청과 매핑을 고치고, 뒤의 경우는 메모리 limits와 heap 비율을 봅니다(→ [쿠버네티스에서 운영하기](./eck.md)).

## 흔한 실수

- **red를 보자마자 노드를 재시작한다**: 원인이 GC나 디스크라면 재시작한 노드의 shard 복구가 부하를 더합니다. `allocation/explain`부터 봅니다.
- **bulk 응답의 HTTP 200만 본다**: 429와 매핑 오류는 `items` 안에 있습니다. `errors` 필드를 반드시 확인합니다.
- **`queue_size`를 늘려 429를 없앤다**: 거절이 늦어질 뿐이고 대기 작업이 heap을 씁니다. 보내는 양을 줄이거나 쓰기를 고르게 나눕니다.
- **`ram.percent` 99%를 메모리 부족으로 본다**: page cache가 채운 값이라 정상입니다. heap(old 영역)과 컨테이너 OOM을 봅니다.
- **느린 kNN에 heap을 늘린다**: 벡터는 page cache에서 읽습니다. heap을 늘리면 page cache 몫이 줄어 더 느려집니다.
- **`allocate_empty_primary`를 먼저 쓴다**: 그 shard의 데이터를 버리는 명령입니다. 노드 복구와 스냅샷 복원을 먼저 시도합니다.
- **slow log를 켜 두지 않는다**: 느려진 뒤 켜면 이미 지난 일은 남지 않습니다. 운영 인덱스에는 warn 정도의 임계값을 미리 켜 둡니다.

## 정리

1. 넓게 보고 좁힘: `_cluster/health` → `_cat/nodes`·`_health_report` → 스레드 풀 → 개별 질의
2. red·yellow는 `_cat/shards`로 고르고 `_cluster/allocation/explain`으로 노드별 거절 이유를 읽음
   - 노드가 나간 뒤 1분은 기다림. 재시도 한도에 도달하면 원인 해결 뒤 `reroute?retry_failed`
   - primary를 잃으면 스냅샷 복원과 원본 재색인이 먼저
3. 디스크 watermark 85%·90%·95%. 95%에서 쓰기 차단, 90% 아래로 내려오면 자동 해제
4. 429는 bulk 항목별로 옴. backoff 재시도, `_cat/thread_pool`로 넘친 노드를 찾아 쓰기를 나눔
5. 작업 시간이 조금만 늘어도 처리 능력을 넘으면 대기열이 끝없이 자람. slow log, profile, hot threads로 느린 작업의 원인을 찾음
6. heap은 old 영역 사용률 85%를 기준으로 봄. circuit breaker 429, GC 경고. 컨테이너 OOMKilled와 구분

## 퀴즈

<Quiz items={[
  {ask: '`_cat/shards`에서 `docs-v1`의 3번 shard replica만 UNASSIGNED이고, explain 응답에서 노드 세 대 중 하나는 `same_shard`, 둘은 `disk_threshold`로 거절했습니다. 가장 알맞은 처치는?', opts: ['`allocate_empty_primary`로 shard를 새로 만든다', '거절한 두 노드의 디스크를 확보하거나 늘려 85% 아래로 내린다', '`POST _cluster/reroute?retry_failed`만 실행한다'], ans: 1, why: 'replica를 놓을 수 있는 후보가 디스크 low watermark(85%)에 걸려 있습니다. 디스크를 확보하면 자동으로 할당됩니다. 원인을 고치지 않고 retry만 하면 같은 이유로 또 거절되고, allocate_empty_primary는 primary를 잃었을 때 데이터 손실을 받아들이는 명령이라 이 상황과 맞지 않습니다.'},
  {ask: '노드 한 대의 search 스레드가 4개이고 이 노드가 받는 shard 작업이 초당 20건입니다. 작업 하나가 150ms에서 250ms로 늘었습니다. 무슨 일이 생깁니까?', opts: ['동시 실행이 5개가 필요해 스레드 4개를 넘으므로 대기열이 계속 자란다', '동시 실행이 3개에서 4개로 늘 뿐이라 문제없다', '대기열은 1000 × 4까지 있으니 응답 시간은 그대로다'], ans: 0, why: '필요한 동시 실행은 20 × 0.25 = 5개인데 스레드는 4개라 노드가 처리할 수 있는 양은 초당 4 ÷ 0.25 = 16건입니다. 매초 4건씩 대기열에 쌓이고 기다리는 시간이 응답에 더해집니다. 대기열이 크면 거절이 늦어질 뿐 응답은 계속 느려집니다.'},
  {ask: '`indexer`가 bulk 요청을 보내고 HTTP 200을 받았습니다. 그런데 일부 청크가 검색되지 않습니다. 가장 먼저 확인할 것은?', opts: ['bulk 응답의 `errors`와 `items[].status`(429 등)', '클러스터 status가 green인지', 'refresh_interval이 1s인지'], ans: 0, why: 'bulk는 요청 전체가 200이어도 항목별로 실패할 수 있습니다. errors가 true면 items에서 429(재시도할 것)와 400대 오류(DLQ로 보낼 것)를 골라 처리해야 합니다. 이것을 보지 않으면 실패한 청크가 조용히 빠집니다.'},
]} />

<details>
<summary>더 깊이: 대기열이 자라는 계산, 스레드 풀 크기, 할당 결정자, 참고한 문서</summary>

**대기열이 자라는 계산.** 평균 동시 실행 수 = 도착률 × 처리 시간입니다(Little의 법칙). 스레드 수가 \(c\), 작업 하나의 시간이 \(s\)초면 노드가 처리할 수 있는 최대 속도는 \(c / s\)건/초입니다. 도착률 \(\lambda\)가 이를 넘으면 대기열은 매초 \(\lambda - c/s\)건씩 늘어납니다. 본문 예에서 \(\lambda = 20\), \(c = 4\), \(s = 0.4\)면 \(20 - 10 = 10\)건/초입니다. 도착률이 처리 능력보다 조금 낮을 때도 도착이 몰리는 순간마다 대기가 생겨, 사용률이 1에 가까울수록 평균 대기 시간이 급격히 커집니다. 스레드 풀 사용률을 70% 안쪽에 두라는 경험칙이 여기서 나옵니다.

**스레드 풀 크기(9.x).** search는 크기 `int(프로세서 × 3 / 2) + 1`, 대기열 `1000 × 크기`입니다. write는 크기가 프로세서 수, 대기열이 `max(10000, 프로세서 × 750)`입니다(9.1 전에는 10000 고정). get은 search와 같은 크기에 대기열 1000입니다. 프로세서 수는 CPU limits를 올림한 값이거나 `node.processors`입니다. ECK에서 CPU limits 없이 `node.processors`도 적지 않으면 노드 전체 코어 수로 계산됩니다.

**할당 결정자(decider) 몇 가지.** `same_shard`(같은 shard 두 벌을 한 노드에 두지 않음), `disk_threshold`(watermark), `filter`(`index.routing.allocation.*` 규칙), `awareness`(zone 등 속성별 분산), `max_retry`(재시도 한도), `enable`(`cluster.routing.allocation.enable`로 할당을 꺼 둠), `throttling`(동시 복구 수 제한)이 자주 나옵니다. 노드 점검 때 `cluster.routing.allocation.enable`을 `primaries`나 `none`으로 바꾸고 되돌리지 않으면 클러스터가 계속 yellow로 남습니다. explain의 `enable` 결정자가 이것을 알려 줍니다.

**JVM 기준.** heap은 `Xms`와 `Xmx`를 같게, 메모리의 50% 이하, 압축 포인터가 유지되는 26GB 안쪽에 둡니다. `GET _nodes?filter_path=nodes.*.name,nodes.*.jvm.using_compressed_ordinary_object_pointers`로 확인합니다.

참고한 문서 (2026년 12월 확인, Elasticsearch 9.6 기준)

- Red or yellow cluster health status: https://www.elastic.co/docs/troubleshoot/elasticsearch/red-yellow-cluster-status
- Diagnose unassigned shards: https://www.elastic.co/docs/troubleshoot/elasticsearch/diagnose-unassigned-shards
- Fix watermark errors: https://www.elastic.co/docs/troubleshoot/elasticsearch/fix-watermark-errors
- Rejected requests: https://www.elastic.co/docs/troubleshoot/elasticsearch/rejected-requests
- High JVM memory pressure: https://www.elastic.co/docs/troubleshoot/elasticsearch/high-jvm-memory-pressure
- Slow log settings: https://www.elastic.co/docs/reference/elasticsearch/index-settings/slow-log
- Thread pool settings: https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/thread-pool-settings
- JVM settings: https://www.elastic.co/docs/reference/elasticsearch/jvm-settings

</details>
