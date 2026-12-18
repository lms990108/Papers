---
title: 클러스터 구조 (cluster architecture)
sidebar_position: 1
sidebar_custom_props:
  short: 클러스터 구조
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ArchitectureSingleNode from '@site/src/components/viz/infra/es/ArchitectureSingleNode';
import ArchitectureQueryThenFetch from '@site/src/components/viz/infra/es/ArchitectureQueryThenFetch';
import Term from '@site/src/components/Term';

Elasticsearch <Term k="ES 클러스터">클러스터</Term>는 서버 여러 대가 인덱스를 <Term>shard</Term>로 나눠 들고 요청 하나를 여럿이 나눠 처리한 뒤 결과를 합쳐 돌려주는 구조입니다. 서버 한 대 한 대를 <Term k="ES 노드">노드</Term>라고 부릅니다. 이 페이지는 사내 문서 검색 시스템의 ES가 노드 세 대로 어떻게 나뉘어 돌아가는지 따라갑니다. 색인 쪽에서는 consumer group `indexer`가 청크를 인덱스 `docs-v1`에 bulk로 쓰고 검색 쪽에서는 `agent-api`가 alias `docs`로 BM25와 kNN 검색을 보냅니다.

역색인, segment, BM25처럼 shard 하나 안에서 일어나는 일은 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)에서 다뤘습니다. 여기서는 shard 바깥, 곧 노드끼리 역할을 나누고 요청을 주고받는 방식을 봅니다. 이런 상황에서 쓰입니다.

- **노드 한 대로 띄웠더니 상태가 늘 yellow**: 데이터는 멀쩡해 보이는데 `_cluster/health`가 green이 되지 않습니다.
- **노드 하나를 재시작했더니 검색이 잠깐 실패**하거나, 반대로 아무 일도 없이 넘어갑니다. 차이는 replica가 어디 있었느냐입니다.
- **방금 색인한 청크가 검색되지 않음**: 색인 API는 성공을 돌려줬는데 1초쯤 지나야 결과에 나옵니다.
- **`master not discovered yet` 로그만 반복**: 노드는 떠 있는데 클러스터가 만들어지지 않습니다.
- **검색 응답은 200인데 결과 수가 들쭉날쭉**: 응답의 `_shards.failed`가 0이 아닌 경우입니다.

## 배경

처음 PoC에서는 ES를 파드 하나(`es-0`)로 띄웠습니다. 청크 100만 개가 든 `docs-v1`을 만들 때 shard 수와 replica 수는 기본값 그대로 두었습니다. 둘 다 기본값이 1입니다.

<ArchitectureSingleNode />

그림에서 primary shard는 `es-0`에 놓였지만 replica는 어디에도 놓이지 않았습니다. ES는 같은 shard의 사본 두 개를 한 노드에 두지 않습니다. 노드가 죽으면 둘이 함께 사라지기 때문입니다. 놓일 곳이 없는 replica는 `UNASSIGNED`로 남고 클러스터 상태(health)는 yellow가 됩니다. 이유는 아래 명령으로 바로 확인됩니다.

```json
GET _cluster/allocation/explain
{ "index": "docs-v1", "shard": 0, "primary": false }
```

```text
"unassigned_info": { "reason": "INDEX_CREATED", ... },
"can_allocate": "no",
"node_allocation_decisions": [ {
  "node_name": "es-0",
  "deciders": [ { "decider": "same_shard", "decision": "NO",
    "explanation": "a copy of this shard is already allocated to this node ..." } ] } ]
```

yellow는 데이터를 잃었다는 뜻이 아닙니다. 다만 노드가 한 대뿐이라 세 가지가 함께 걸립니다.

- **장애가 곧 중단입니다.** `es-0`이 재시작하는 몇십 초 동안 `indexer`의 bulk 요청과 `agent-api`의 검색이 모두 실패합니다.
- **디스크가 망가지면 복구할 사본이 없습니다.** 스냅샷([ILM과 스냅샷](./lifecycle-snapshot.md))에서 되살릴 때까지 검색이 멈춥니다.
- **한 대의 CPU와 RAM이 상한입니다.** 질의가 초당 20건에서 더 늘거나 청크가 늘어도 나눠 맡길 곳이 없습니다.

그래서 노드를 세 대로 늘립니다. 노드가 여럿이 되면 새로 정할 것이 생깁니다. 누가 어떤 일을 맡는지(역할), 누가 shard 배치를 정하는지(마스터), 요청이 어느 노드로 들어가서 어떻게 합쳐지는지(요청 흐름), 쓰기가 사본 사이에 어떻게 전해지는지(쓰기 경로)입니다. 아래 절에서 이 순서대로 봅니다.

## 노드와 역할

노드는 ES 프로세스 하나입니다. 쿠버네티스에서는 보통 파드 하나가 노드 하나이고 디스크를 오래 들고 있어야 하므로 StatefulSet으로 띄웁니다([DaemonSet과 StatefulSet](../workloads/daemonset-statefulset.md)). 노드마다 `elasticsearch.yml`의 `node.roles`로 맡을 일을 정합니다.

| 역할 | `node.roles` 값 | 하는 일 |
| --- | --- | --- |
| 마스터 후보 | `master` | 선출되면 클러스터 상태를 관리합니다. 인덱스 생성·삭제, shard 배치, 노드 합류·이탈을 결정합니다 |
| 데이터 | `data` 또는 `data_content`·`data_hot`·`data_warm`·`data_cold`·`data_frozen` | shard를 들고 색인과 검색을 실제로 수행합니다. CPU, RAM, 디스크를 가장 많이 씁니다 |
| 인제스트 | `ingest` | 색인 전에 문서를 고치는 ingest pipeline을 실행합니다 |
| 조정 전용 | `[]` (빈 목록) | shard를 들지 않고 요청을 받아 나눠 보내고 결과를 합치기만 합니다 |
| 그 밖 | `ml`, `transform`, `remote_cluster_client`, `voting_only` | 머신러닝 작업, 변환 작업, 원격 클러스터 검색, 투표만 하는 마스터 후보 |

몇 가지를 덧붙입니다.

- **`node.roles`를 적지 않으면 `voting_only`를 뺀 모든 역할을 맡습니다.** 하나라도 적으면 적은 역할만 맡습니다. 클러스터에는 `master`와 함께 `data`, 또는 `data_content`와 `data_hot`을 맡은 노드가 반드시 있어야 합니다.
- **<Term>data tier</Term>는 데이터의 나이에 따라 노드를 나누는 방식입니다.** 로그처럼 시간이 지나면 덜 읽는 데이터를 hot에서 warm, cold로 옮깁니다. `docs-v1`처럼 시계열이 아닌 일반 인덱스는 content tier에 놓입니다. 그래서 이 시스템의 데이터 노드에는 `data_content`가 있어야 합니다. tier 사이 이동은 [ILM과 스냅샷](./lifecycle-snapshot.md)에서 다룹니다.
- **조정(coordinating)은 따로 켜는 역할이 아닙니다.** 요청을 받은 노드는 어떤 역할이든 그 요청의 <Term>coordinating node</Term>가 됩니다. `node.roles: []`는 조정만 하는 노드를 만들 뿐입니다. 조정 전용 노드도 클러스터 상태를 받아 두어야 하므로, 너무 많이 두면 마스터의 부담이 커진다고 공식 문서가 경고합니다.

이 시스템의 규모(청크 100만 개, 초당 질의 20건)에서는 세 노드가 모든 역할을 함께 맡아도 충분합니다.

```yaml
# es-0, es-1, es-2 공통
node.roles: [ master, data_content, data_hot, ingest ]
```

클러스터가 커지면 역할을 떼어 냅니다. 데이터 노드가 무거운 집계나 대량 색인으로 바쁘면 같은 프로세스에 든 마스터의 응답이 늦어지고, 마스터가 늦으면 클러스터 전체가 흔들립니다. 공식 문서는 노드가 몇 대를 넘어가면 마스터 후보를 모두 마스터 전용(`[ master ]`)으로 두라고 권합니다. 보통 세 대를 따로 둡니다.

노드가 어떤 역할로 떠 있는지는 `_cat/nodes`로 봅니다.

```text
GET _cat/nodes?v&h=name,node.role,master,heap.percent,disk.used_percent

name node.role master heap.percent disk.used_percent
es-0 hims      -      41           38.2
es-1 hims      *      37           37.9
es-2 hims      -      44           38.5
```

`node.role` 칸의 글자는 역할 머리글자입니다. `h`는 hot, `i`는 ingest, `m`은 master, `s`는 content입니다(`d`는 data, `w`는 warm, `-`는 조정 전용). `master` 칸의 `*`가 지금 선출된 마스터입니다.

## 마스터 선출과 클러스터 상태

<Term>클러스터 상태</Term>(cluster state)는 클러스터 전체가 공유하는 설계도입니다. 어떤 노드가 있는지, 인덱스마다 매핑과 설정이 무엇인지, shard 사본 하나하나가 어느 노드에 있는지(routing table)가 들어 있습니다. 이 상태는 선출된 마스터 한 대만 고칠 수 있습니다. 마스터가 바꾼 상태를 모든 노드에 보내면(publish) 각 노드는 그걸 보고 shard를 받거나 지우고 요청을 어디로 보낼지 정합니다.

마스터는 마스터 후보 노드들이 투표로 뽑습니다. 투표에 참여하는 노드 목록을 voting configuration이라 하고 그 과반이 응답해야 결정이 납니다. 이 과반을 <Term>quorum</Term>이라고 합니다. 후보 수에 따라 몇 대까지 죽어도 버티는지 계산해 봅니다.

| 마스터 후보 수 | quorum | 버티는 장애 수 |
| --- | --- | --- |
| 1 | 1 | 0 |
| 2 | 2 | 0 |
| 3 | 2 | 1 |
| 4 | 2(투표 대상을 3대로 맞춘 뒤의 과반) | 1 |
| 5 | 3 | 2 |

두 대는 한 대보다 나을 것이 없습니다. 하나가 죽으면 남은 하나는 과반(2표)을 채울 수 없어 마스터를 뽑지 못합니다. 네 대는 세 대와 버티는 수가 같습니다. 그래서 마스터 후보는 세 대 또는 다섯 대로 둡니다. 공식 문서도 고가용성에는 마스터 후보가 적어도 세 대 필요하다고 적습니다.

과반 규칙은 네트워크가 둘로 갈라질 때 클러스터가 둘로 쪼개지는 것도 막습니다(split brain). `es-0`, `es-1`과 `es-2` 사이의 네트워크가 끊겼다고 합시다. 두 대 쪽은 2표로 과반이라 마스터를 유지하고 한 대 쪽은 1표라 마스터를 뽑지 못합니다. 한 대 쪽은 쓰기를 받지 않으므로 같은 문서가 양쪽에서 다르게 고쳐지는 일이 생기지 않습니다.

마스터가 없으면 인덱스 생성, 매핑 변경, shard 재배치처럼 클러스터 상태를 바꾸는 일이 모두 멈춥니다. API는 `master_not_discovered_exception`을 돌려주고 노드 로그에는 `master not discovered yet`가 반복해서 찍힙니다.

### 처음 클러스터를 만들 때

클러스터를 처음 띄울 때는 첫 투표에 누가 참여할지 알려 줘야 합니다. 이것을 bootstrap이라고 합니다.

```yaml
# 마스터 후보 노드의 elasticsearch.yml
cluster.name: docs-search
discovery.seed_hosts: [ es-0.es-headless, es-1.es-headless, es-2.es-headless ]
cluster.initial_master_nodes: [ es-0, es-1, es-2 ]   # 처음 한 번만
```

- `discovery.seed_hosts`는 노드가 켜질 때 다른 마스터 후보를 찾으러 갈 주소입니다. 쿠버네티스에서는 headless Service가 만들어 주는 파드별 DNS 이름을 씁니다.
- `cluster.initial_master_nodes`는 클러스터가 처음 만들어질 때만 쓰입니다. 공식 문서는 클러스터가 만들어진 뒤에는 이 설정을 지우라고 합니다. 남겨 두면 나중에 노드 디스크가 비어 새로 뜰 때 기존 클러스터에 합류하지 않고 새 클러스터를 따로 만들 위험이 있습니다. 노드마다 목록이 다르게 적혀 있어도 클러스터가 둘 생길 수 있습니다.

ECK 오퍼레이터를 쓰면 이 설정을 오퍼레이터가 알아서 넣고 뺍니다. 직접 StatefulSet으로 띄울 때만 신경 쓰면 됩니다([쿠버네티스에서 운영하기](./eck.md)).

## shard와 replica가 노드에 놓이는 모습

노드가 세 대가 되었으니 `docs-v1`을 다시 만듭니다. primary shard 3개에 replica 1벌입니다.

```json
PUT docs-v1
{ "settings": { "number_of_shards": 3, "number_of_replicas": 1 } }
```

shard 사본은 primary 3개와 replica 3개로 모두 6개입니다. 마스터는 같은 번호의 primary와 replica를 다른 노드에 놓고 노드마다 개수가 비슷해지게 나눕니다.

```text
GET _cat/shards/docs-v1?v&h=index,shard,prirep,state,docs,store,node

index   shard prirep state   docs   store node
docs-v1 0     p      STARTED 333412 2.1gb es-0
docs-v1 0     r      STARTED 333412 2.1gb es-1
docs-v1 1     p      STARTED 333197 2.1gb es-1
docs-v1 1     r      STARTED 333197 2.1gb es-2
docs-v1 2     p      STARTED 333391 2.1gb es-2
docs-v1 2     r      STARTED 333391 2.1gb es-0
```

(`docs`와 `store` 값은 설명용입니다.) 노드마다 primary 하나와 다른 번호의 replica 하나를 들고 있습니다. shard 하나는 그 자체로 완결된 Lucene 인덱스이고 안에 segment 여러 개가 있습니다. 그 내부는 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)를 봅니다.

### 문서는 어느 shard로 가나

청크 하나를 색인하면 ES는 문서의 routing 값을 해시해서 shard 번호를 고릅니다. routing 값은 따로 주지 않으면 문서 `_id`이고 이 시스템은 `_id`로 `chunk_id`를 씁니다. Elasticsearch 9.4 이후 만든 인덱스의 식은 이렇습니다.

```text
shard 번호 = hash(_routing) % number_of_shards
```

해시값이 1,234,567인 청크라면 1,234,567 % 3 = 1이라 shard 1로 갑니다. 해시는 고르게 흩어지므로 shard마다 청크가 약 33만 개씩 들어갑니다.

이 식 때문에 primary shard 수는 인덱스를 만든 뒤 바꿀 수 없습니다. shard를 4개로 바꾸면 같은 청크가 1,234,567 % 4 = 3, 곧 shard 3에 있어야 한다는 계산이 나옵니다. 하지만 그 청크는 shard 1에 들어 있으니 `_id`로 찾을 때 엉뚱한 shard를 뒤지게 됩니다. shard 수를 바꾸려면 새 인덱스를 만들어 옮기거나 split·shrink API를 씁니다. shard 수를 처음에 어떻게 정하는지는 [샤드 설계와 클러스터 운영](./shard-cluster-ops.md)에서 계산합니다. replica 수는 언제든 바꿀 수 있습니다.

### 노드 하나가 죽으면

`es-1`이 죽었다고 합시다. `es-1`에는 shard 1의 primary와 shard 0의 replica가 있었습니다.

1. 마스터가 `es-1`이 빠진 것을 감지합니다. 앞의 `_cat/nodes` 출력처럼 `es-1`이 마스터였다면 남은 두 대가 먼저 새 마스터를 뽑습니다(3대 중 2표로 과반).
2. shard 1은 primary를 잃었으므로 `es-2`에 있던 replica를 primary로 올립니다. 데이터는 그대로이고 이 순간부터 shard 1의 쓰기를 `es-2`가 받습니다.
3. shard 0과 shard 1은 이제 사본이 하나뿐입니다. 클러스터 상태가 yellow가 됩니다.
4. 마스터는 바로 새 replica를 만들지 않고 기다립니다. `index.unassigned.node_left.delayed_timeout`(기본 1분) 안에 `es-1`이 돌아오면 원래 사본을 다시 씁니다. 1분이 지나도 안 돌아오면 남은 노드에 새 replica를 만들기 시작합니다. 2.1GB짜리 shard를 네트워크로 복사하는 일이라 그 사이 디스크와 네트워크가 바빠집니다.

사본이 모두 남아 있는 동안 검색과 색인은 계속됩니다. 상태 색의 뜻은 이렇습니다.

| 상태 | 뜻 | 이 시스템에서 |
| --- | --- | --- |
| green | 모든 primary와 replica가 배치됨 | 정상 |
| yellow | 모든 primary는 배치됐지만 replica 일부가 빠짐 | 검색·색인은 됨. 노드 하나가 더 죽으면 데이터를 잃을 수 있음 |
| red | primary가 하나라도 배치되지 않음 | 그 shard에 든 청크(전체의 약 3분의 1)가 검색에서 빠지고, 그 shard로 가는 색인은 실패 |

## 검색 요청 하나가 퍼졌다 모이는 흐름

`agent-api`가 alias `docs`로 검색을 보내면 요청은 쿠버네티스 Service를 거쳐 세 노드 중 하나에 들어갑니다. 받은 노드가 coordinating node가 되어 일을 나눕니다. 이 과정을 <Term>query then fetch</Term>라고 부릅니다. 이름처럼 두 단계로 나뉩니다. 아래 그림은 `size: 10`인 검색이 `es-1`에 들어온 경우입니다.

<ArchitectureQueryThenFetch />

그림의 번호를 따라갑니다.

1. **shard 고르기.** `es-1`은 클러스터 상태에서 alias `docs`가 `docs-v1`을 가리키고 shard가 0, 1, 2 세 개임을 압니다. shard마다 primary와 replica 중 한 사본을 고릅니다. 기본으로 adaptive replica selection을 써서 최근 응답이 빠르고 검색 대기열이 짧은 노드의 사본을 고릅니다.
2. **query 단계.** 고른 사본 세 개에 질의를 보냅니다. 각 shard는 자기 청크 약 33만 개 중 점수가 높은 10개를 골라 문서 ID와 점수만 돌려줍니다. 본문은 아직 보내지 않습니다. coordinating node에 모이는 것은 10 × 3 = 30쌍입니다.
3. **병합.** 30쌍을 점수순으로 정렬해 상위 10개를 고릅니다. 이 예에서는 shard 0에서 4개, shard 1에서 3개, shard 2에서 3개가 뽑혔습니다.
4. **fetch 단계.** 뽑힌 10개를 가진 shard에만 본문(`_source`)과 하이라이트를 달라고 요청합니다. 나머지 20개는 본문을 읽지 않습니다.
5. **응답.** 본문이 붙은 10개를 순서대로 `agent-api`에 돌려줍니다.

본문 읽기를 뒤로 미루는 이유는 비용입니다. 청크 본문이 2KB라면 query 단계에서 30개 본문을 모두 보내면 60KB지만, fetch 단계로 미루면 20KB만 읽고 보냅니다. 페이지를 넘길수록 이 차이는 커집니다. `from: 90, size: 10`이면 각 shard가 상위 100개를 보내야 하고 coordinating node는 300쌍을 정렬해서 그중 10개만 씁니다. 깊은 페이지가 비싼 이유이고 대안은 [검색 쿼리](./query-dsl.md)에서 다룹니다.

두 가지를 더 알아 둡니다.

- **점수는 shard마다 따로 계산됩니다.** BM25의 IDF(단어가 얼마나 드문지)는 기본적으로 shard 안의 통계로 셉니다. "연차"가 shard 0에 유난히 많으면 shard 0의 "연차" 점수가 조금 낮게 나옵니다. 청크 100만 개가 고르게 흩어져 있으면 차이가 작지만 문서가 몇 백 개뿐인 테스트 인덱스에서는 순위가 눈에 띄게 흔들릴 수 있습니다. `search_type=dfs_query_then_fetch`를 주면 먼저 모든 shard의 통계를 모아 점수를 맞추는 대신 왕복이 한 번 늘어납니다.
- **shard 일부가 실패해도 200이 옵니다.** 기본값(`allow_partial_search_results: true`)에서는 shard 하나가 실패해도 나머지 결과로 응답합니다. 응답의 `_shards`를 봐야 압니다.

```json
"_shards": { "total": 3, "successful": 2, "skipped": 0, "failed": 1 }
```

이 응답은 청크의 3분의 1을 보지 못한 결과입니다. `agent-api`가 이걸 모르고 LLM에 넘기면 근거가 빠진 답이 나옵니다. `failed`가 0보다 크면 로그를 남기고 정확성이 중요하면 요청에 `allow_partial_search_results=false`를 줘서 아예 오류로 받습니다.

kNN 검색도 같은 틀입니다. shard마다 `num_candidates`개를 살펴 상위 `k`개를 돌려주고 coordinating node가 합칩니다. 설정 값은 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md#벡터-검색-설정)를 봅니다.

## 쓰기 경로

`indexer`가 청크 500개를 bulk로 보내면 coordinating node는 청크마다 shard 번호를 계산해 그 shard의 primary가 있는 노드로 나눠 보냅니다. shard 1에 들어갈 청크라면 이렇게 흐릅니다.

```text
indexer ─bulk→ es-0 (coordinating)
                 │  hash(chunk_id) % 3 = 1
                 ▼
              es-1: shard 1 primary
                 ├─ 1. 문서 검사, 메모리 버퍼에 추가, translog에 기록
                 ├─ 2. in-sync replica로 전달 ──→ es-2: shard 1 replica
                 │                                 (같은 일을 하고 응답)
                 └─ 3. replica 응답을 모두 받으면 성공 응답
```

primary는 자기 쪽 처리를 마친 뒤 replica에 같은 작업을 보내고 replica가 모두 끝내야 성공을 돌려줍니다. 여기서 "모든 replica"는 마스터가 관리하는 <Term>in-sync copies</Term> 목록에 있는 사본입니다. replica 하나가 쓰기에 실패하면 primary는 마스터에게 그 사본을 목록에서 빼 달라고 요청하고 마스터가 뺐다고 확인한 뒤에 성공을 돌려줍니다. 목록에서 빠진 사본은 다시 복구될 때까지 검색에도 쓰이지 않습니다. 그래서 응답이 성공이면 남아 있는 사본은 모두 같은 내용을 갖고 있습니다.

메모리 버퍼에 들어간 청크는 아직 검색되지 않고 디스크의 segment에도 없습니다. 이 청크가 검색되고 디스크에 안전하게 남기까지 세 가지 장치가 따로 움직입니다.

| 장치 | 하는 일 | 언제 | 결과 |
| --- | --- | --- | --- |
| <Term>translog</Term> | 받은 작업을 순서대로 적는 로그. 요청마다 디스크에 fsync | 기본 `index.translog.durability: request`라 bulk 요청마다 | 프로세스가 죽어도 응답한 작업은 translog에서 되살림 |
| <Term>refresh</Term> | 메모리 버퍼를 새 segment로 만들어 검색에 열어 줌 | 기본 1초마다 | 이때부터 검색 결과에 나옴. 디스크에 확정된 것은 아님 |
| <Term>flush</Term> | Lucene commit으로 segment를 디스크에 확정하고 translog를 새로 시작 | translog가 커지면(기본 10GB) 자동으로 | 재시작 때 translog에서 다시 실행할 양이 줄어듦 |

색인 API가 성공을 돌려줬는데 검색에 안 나오는 이유가 refresh입니다. 성공 응답은 translog에 안전하게 적혔다는 뜻이고 검색에 보인다는 뜻은 아닙니다. 다음 refresh까지 최대 1초를 기다려야 합니다. 테스트 코드처럼 쓰자마자 검색해야 한다면 색인 요청에 `refresh=wait_for`를 붙여 다음 refresh가 끝난 뒤 응답을 받습니다. 문서 하나를 `_id`로 읽는 `GET docs-v1/_doc/<id>`는 refresh 없이도 최신 값을 돌려줍니다.

한 가지 함정이 있습니다. `refresh_interval`을 직접 적지 않은 인덱스는 30초(`index.search.idle.after`) 동안 검색이 없던 shard의 refresh를 건너뜁니다. 밤새 검색이 없다가 아침 첫 검색이 들어오면 그 검색이 refresh가 끝나기를 기다리느라 평소보다 느립니다. 값을 기본값과 같은 `1s`로라도 명시하면 이 동작이 꺼집니다. 대량 색인 중에 refresh를 끄는 설정은 [색인 운영](./indexing-ops.md)에서 다룹니다.

## 흔한 실수

- **노드 한 대에 `number_of_replicas: 1`을 두고 yellow를 무시합니다.** 개발 환경이라면 replica를 0으로 두는 편이 상태를 읽기 쉽습니다. 운영에서 yellow가 기본 상태가 되면 진짜 장애를 놓칩니다.
- **마스터 후보를 두 대로 둡니다.** 한 대가 죽으면 마스터를 뽑지 못해 클러스터 상태를 바꾸는 모든 작업이 멈춥니다. 세 대로 둡니다.
- **`cluster.initial_master_nodes`를 계속 남겨 둡니다.** 디스크를 잃은 노드가 새 클러스터를 따로 만들 수 있습니다. 클러스터가 만들어진 뒤에는 지웁니다.
- **색인 직후 검색하는 테스트가 가끔 실패합니다.** refresh 때문입니다. `sleep`을 넣지 말고 `refresh=wait_for`를 씁니다.
- **`_shards.failed`를 보지 않습니다.** 200 응답 안에 빠진 shard가 있을 수 있습니다.
- **shard 수를 나중에 바꾸면 된다고 생각합니다.** primary shard 수는 인덱스를 만들 때 정해집니다. 바꾸려면 재색인이나 split이 필요합니다.

확인할 때 쓰는 명령입니다.

```text
GET _cluster/health                     # status, unassigned_shards, number_of_nodes
GET _cat/nodes?v&h=name,node.role,master,heap.percent,disk.used_percent
GET _cat/master?v                       # 지금 마스터
GET _cat/shards/docs-v1?v               # 사본마다 노드와 상태
GET _cat/shards?v&h=index,shard,prirep,state,unassigned.reason&s=state
GET _cluster/allocation/explain         # 배치되지 않은 사본 하나의 이유
```

클러스터 밖에서 확인할 때는 `kubectl -n rag port-forward svc/<ES Service 이름> 9200` 으로 포트를 열고 `curl`로 부릅니다. 쿠버네티스 쪽 확인은 [장애 확인](../kubernetes/troubleshooting.md)에 있습니다.

## 정리

1. 노드는 ES 프로세스 하나이고 `node.roles`로 역할을 나눔
   - master(클러스터 상태 관리), data(shard 보관·검색), ingest, 조정 전용(`[]`)
   - 요청을 받은 노드는 역할과 상관없이 coordinating node가 됨
2. 클러스터 상태는 선출된 마스터 한 대가 고치고 모든 노드에 보냄
   - 마스터 후보의 과반(quorum)이 있어야 선출. 세 대면 한 대 장애를 견딤, 두 대는 견디지 못함
   - `cluster.initial_master_nodes`는 처음 한 번만 쓰고 지움
3. 같은 shard의 primary와 replica는 다른 노드에 놓임
   - 노드 한 대에 replica 1이면 yellow. `_cluster/allocation/explain`의 `same_shard`
   - 문서는 `hash(_routing) % number_of_shards`로 shard가 정해지므로 primary shard 수는 바꿀 수 없음
4. 검색은 query then fetch
   - shard마다 상위 `from + size`개의 ID와 점수만 보내고 합친 뒤 뽑힌 문서의 본문만 가져옴
   - shard 일부가 실패해도 200. `_shards.failed`를 확인
5. 쓰기는 primary에서 in-sync replica로 전해지고 모두 끝나야 성공
   - translog는 안전, refresh(1초)는 검색 노출, flush는 디스크 확정

## 퀴즈

<Quiz items={[
  {ask: '마스터 후보를 3대에서 4대로 늘리면 동시에 2대가 죽어도 마스터를 다시 뽑을 수 있다고 보장됩니까?', opts: ['보장된다. 남은 2대가 4대의 절반이다', '보장되지 않는다. 투표 대상이 3대로 맞춰져 있어 죽은 2대가 모두 투표 대상이면 남은 표가 1표뿐이다', '보장된다. 마스터 후보가 하나라도 남으면 된다'], ans: 1, why: '과반은 절반보다 많아야 하므로 4대 중 2대로는 결정할 수 없습니다. ES는 짝수일 때 한 대를 투표 대상에서 빼 3대로 맞추는데, 죽은 두 대가 모두 투표 대상이면 1표만 남습니다. 공식 문서도 3대나 4대는 1대 장애까지만 견딘다고 적습니다. 그래서 마스터 후보는 3대나 5대로 둡니다.'},
  {ask: 'primary shard 6개, replica 1벌인 인덱스에 size 20으로 검색했습니다. query 단계에서 coordinating node에 모이는 문서 ID·점수 쌍은 몇 개이고 fetch 단계에서 본문을 읽는 문서는 몇 개입니까?', opts: ['240개, 20개', '120개, 20개', '120개, 120개'], ans: 1, why: '검색은 shard마다 사본 하나(primary나 replica)만 씁니다. 6개 shard가 상위 20개씩 보내 120쌍이 모이고 병합해서 고른 20개의 본문만 fetch합니다. replica는 사본이라 같은 shard를 두 번 검색하지 않습니다.'},
  {ask: 'indexer가 bulk 색인을 마치고 성공 응답을 받은 직후 agent-api로 같은 청크를 검색했는데 나오지 않았습니다. 2초 뒤에는 나옵니다. 원인은?', opts: ['replica에 아직 복제가 안 됐다', 'refresh가 아직 안 돌아 새 segment가 검색에 열리지 않았다', 'translog가 fsync되지 않아 데이터가 사라졌다가 복구됐다'], ans: 1, why: '성공 응답은 primary와 in-sync replica 모두에 기록됐다는 뜻이지만 검색에 보이려면 refresh가 새 segment를 열어야 합니다. 기본 1초 간격입니다. 바로 검색해야 하면 색인 요청에 refresh=wait_for를 붙입니다.'},
]} />

## 영상으로 보기

- [[처음부터 시작하는 elastic] 1-5 elasticsearch 클러스터 구성](https://www.youtube.com/watch?v=LM5IqDTWN60): 한국 Elastic 사용자 그룹, 약 23분

<details>
<summary>더 깊이: 9.4 전 routing 식, voting configuration, translog async, 참고한 문서</summary>

**9.4 전에 만든 인덱스의 routing 식.** 2026년 12월 기준 최신은 Elasticsearch 9.6입니다. 9.4.0 이전에 만든 인덱스는 `index.number_of_routing_shards`를 거친 식을 씁니다.

```text
routing_factor = num_routing_shards / num_primary_shards
shard_num      = (hash(_routing) % num_routing_shards) / routing_factor
```

`num_routing_shards`는 split API로 shard를 2배, 4배로 나눌 수 있게 미리 크게 잡아 둔 값입니다. 9.4.0 이후 만든 인덱스에는 이 설정이 효과가 없고 9.6에서 deprecated 되었습니다. 어느 식이든 primary shard 수를 마음대로 바꿀 수 없다는 결론은 같습니다.

**voting configuration.** 노드가 합류하고 빠질 때 ES가 투표 대상 목록을 자동으로 고칩니다. 목록이 짝수가 되지 않게 한 대를 빼 두기도 합니다. 마스터 후보를 여러 대 한꺼번에 내리면 목록이 미처 줄어들지 않아 과반을 잃을 수 있으므로, 한 대씩 내리고 목록이 고쳐진 것을 확인한 뒤 다음 노드를 내립니다. 절반 이상을 한꺼번에 빼야 한다면 `POST _cluster/voting_config_exclusions`로 미리 투표 대상에서 빼 둡니다. `voting_only` 역할을 준 마스터 후보는 투표만 하고 마스터가 되지는 않습니다. 데이터 노드 두 대에 투표 전용 한 대를 붙여 동점을 깨는 용도로 씁니다.

**translog `async`.** `index.translog.durability: async`로 두면 요청마다 fsync하지 않고 `sync_interval`(기본 5초)마다 몰아서 합니다. 색인 처리량은 늘지만 노드가 갑자기 꺼지면 마지막 몇 초 동안 성공 응답을 받은 작업을 잃을 수 있습니다. 이 시스템은 Kafka에 원본 이벤트가 남아 있어 다시 소비할 수 있지만 consumer offset을 이미 커밋했다면 그 몇 초분을 찾아 다시 보내야 합니다. 기본값 `request`를 유지하는 편이 단순합니다.

**쓰기 대기 사본 수.** `wait_for_active_shards`(기본 1)는 쓰기를 시작하기 전에 살아 있어야 하는 사본 수입니다. 기본값이면 primary만 살아 있어도 쓰기를 시작합니다. 이 값은 시작 전 확인일 뿐이고 시작한 쓰기는 앞에서 본 대로 in-sync 사본 모두에 전해집니다.

**primary가 죽은 순간의 쓰기.** primary가 사라지면 진행 중인 작업은 마스터가 replica를 올릴 때까지 기다립니다(기본 최대 1분). 그 안에 새 primary가 정해지면 그쪽으로 다시 보냅니다.

참고한 문서 (2026년 12월 확인, Elasticsearch 9.6 기준)

- Node roles: https://www.elastic.co/docs/deploy-manage/distributed-architecture/clusters-nodes-shards/node-roles
- Reading and writing documents: https://www.elastic.co/docs/deploy-manage/distributed-architecture/reading-and-writing-documents
- Discovery and cluster formation: https://www.elastic.co/docs/deploy-manage/distributed-architecture/discovery-cluster-formation
- Quorum-based decision making: https://www.elastic.co/docs/deploy-manage/distributed-architecture/discovery-cluster-formation/modules-discovery-quorums
- Voting configurations: https://www.elastic.co/docs/deploy-manage/distributed-architecture/discovery-cluster-formation/modules-discovery-voting
- Bootstrapping a cluster: https://www.elastic.co/docs/deploy-manage/distributed-architecture/discovery-cluster-formation/modules-discovery-bootstrap-cluster
- `_routing` field: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-routing-field
- Index settings(number_of_shards, refresh_interval, search.idle.after): https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules
- Translog: https://www.elastic.co/docs/reference/elasticsearch/index-settings/translog
- Near real-time search: https://www.elastic.co/docs/manage-data/data-store/near-real-time-search
- Search shard routing: https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-shard-routing
- Elasticsearch 릴리스 노트: https://www.elastic.co/docs/release-notes/elasticsearch

</details>
