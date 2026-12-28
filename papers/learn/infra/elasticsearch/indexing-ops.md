---
title: 색인 운영 (indexing operations)
sidebar_position: 11
sidebar_custom_props:
  short: 색인 운영
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import IndexingOpsBulkPartial from '@site/src/components/viz/infra/es/IndexingOpsBulkPartial';
import IndexingOpsReindexAlias from '@site/src/components/viz/infra/es/IndexingOpsReindexAlias';
import Term from '@site/src/components/Term';

색인은 문서를 Elasticsearch에 넣어 검색할 수 있게 만드는 일입니다. 한 건씩 넣는 것은 어렵지 않지만 운영에서는 하루 수만 건의 변경을 빠짐없이, 순서가 뒤섞여도 옛 내용으로 덮어쓰지 않게, 서비스를 멈추지 않고 넣어야 합니다. 예제 시스템에서는 consumer group `indexer`가 Kafka 토픽 `docs.ingest`의 이벤트를 읽어 청크로 나누고 임베딩한 뒤 ES에 묶어서 넣습니다. 이 페이지는 그 마지막 단계, ES에 쓰는 쪽을 다룹니다.

이런 상황에서 쓰입니다.

- **응답은 성공인데 청크가 빠짐**: bulk 요청이 200을 돌려줬는데 일부 문서가 검색되지 않습니다.
- **옛 내용이 새 내용을 덮어씀**: 재처리나 재색인 뒤에 이미 고친 문서가 예전 본문으로 돌아갑니다.
- **분석기나 shard 수를 바꿔야 함**: 매핑 일부는 만든 뒤 바꿀 수 없어 새 인덱스로 옮겨야 하는데 검색을 멈출 수 없습니다.
- **카테고리 이름을 일괄 변경**: `update_by_query` 한 번에 클러스터가 몇 분간 느려집니다.

## 문제점

indexer가 이벤트 몇십 건을 처리해 청크 500개를 한 번의 bulk 요청으로 보냈습니다. ES는 HTTP 200을 돌려줬고, indexer는 성공으로 보고 Kafka에 "여기까지 처리했다"는 offset을 커밋했습니다. 다음 날 사용자가 어제 올린 게시글이 검색되지 않는다고 알려 왔습니다.

<IndexingOpsBulkPartial />

bulk API는 요청 안의 동작을 하나씩 따로 처리합니다. 일부가 실패해도 요청 전체는 200으로 끝나고 실패는 응답 본문의 `errors: true`와 `items` 배열의 항목별 `status`로만 알려 줍니다. 그림에서는 500개 중 3개가 429(노드가 바빠 거절), 1개가 400(임베딩 차원이 매핑과 다름), 1개가 409(더 새 버전이 이미 있음)였습니다. 409는 무시해도 되지만, 429 3개와 400 1개는 offset을 커밋한 순간 다시 처리될 기회를 잃었습니다. Kafka는 커밋한 offset 이후부터만 다시 읽기 때문입니다.

이 페이지는 bulk 응답을 읽는 법부터 시작해, 같은 이벤트가 두 번 오거나 순서가 뒤바뀌어도 결과가 같게 만드는 법, 대량 변경과 삭제의 비용, 서비스를 멈추지 않고 인덱스를 바꾸는 법을 차례로 봅니다.

## bulk API

<Term>bulk API</Term>는 색인·삭제 여러 건을 한 요청에 묶어 보내는 API입니다. 본문은 한 줄에 JSON 하나씩 적는 NDJSON 형식이고 동작 줄 다음에 문서 줄이 옵니다. `delete`는 문서 줄이 없습니다. 마지막 줄도 줄바꿈으로 끝나야 하고 JSON을 여러 줄로 예쁘게 펴서 적으면 안 됩니다.

```json
POST _bulk
{ "index": { "_index": "docs", "_id": "rule-0412#0", "version": 7, "version_type": "external" } }
{ "doc_id": "rule-0412", "chunk_id": "rule-0412#0", "category": "인사", "title": "연차휴가 운영 지침", "body": "...", "updated_at": "2026-12-08T09:12:00+09:00", "embedding": [0.0132, -0.0481] }
{ "index": { "_index": "docs", "_id": "rule-0412#1", "version": 7, "version_type": "external" } }
{ "doc_id": "rule-0412", "chunk_id": "rule-0412#1", "category": "인사", "title": "연차휴가 운영 지침", "body": "...", "updated_at": "2026-12-08T09:12:00+09:00", "embedding": [0.0207, 0.0119] }
{ "delete": { "_index": "docs", "_id": "rule-0412#6", "version": 7, "version_type": "external" } }
```

`embedding`은 실제로 1024개 값이지만 줄였습니다. `version`과 `version_type`은 뒤의 [멱등 색인과 동시성](#멱등-색인과-동시성)에서 설명합니다. 동작은 네 가지입니다.

| 동작 | 하는 일 | 같은 `_id`가 이미 있으면 |
| --- | --- | --- |
| `index` | 문서를 넣음 | 통째로 바꿈 |
| `create` | 문서를 넣음 | 실패(409) |
| `update` | 일부 필드만 고침 | 고침. 없으면 실패(404). `doc_as_upsert`로 없을 때 넣기 가능 |
| `delete` | 문서를 지움 | 지움. 없으면 `not_found` |

### 부분 실패 응답 읽기

위 그림의 요청에 대한 응답을 줄이면 이렇습니다.

```json
{
  "took": 412,
  "errors": true,
  "items": [
    { "index": { "_index": "docs-v1", "_id": "rule-0412#0", "_version": 7, "result": "updated", "status": 200 } },
    { "index": { "_index": "docs-v1", "_id": "faq-0031#2", "status": 409,
        "error": { "type": "version_conflict_engine_exception",
                   "reason": "[faq-0031#2]: version conflict, current version [9] is higher or equal to the one provided [8]" } } },
    { "index": { "_index": "docs-v1", "_id": "board-77120#0", "status": 400,
        "error": { "type": "document_parsing_exception",
                   "reason": "... different number of dimensions [768] than defined in the mapping [1024]" } } },
    { "index": { "_index": "docs-v1", "_id": "board-77121#0", "status": 429,
        "error": { "type": "es_rejected_execution_exception", "reason": "rejected execution of ..." } } }
  ]
}
```

`items`는 보낸 순서 그대로 돌아오므로 n번째 항목이 n번째 동작의 결과입니다. 상태 코드별로 처리가 다릅니다.

| status | 뜻 | indexer의 처리 |
| --- | --- | --- |
| 200, 201 | 바뀜, 새로 생김 | 성공 |
| 409 | 더 새 version이 이미 있음 | 정상. 옛 이벤트이므로 버림 |
| 429 | 노드의 쓰기 대기열이 가득 참 | 잠시 쉬었다 그 항목만 다시 보냄. 공식 문서는 무작위 지수 백오프를 권함 |
| 400 | 문서가 매핑과 안 맞음 | 다시 보내도 같음. 이벤트를 `docs.ingest.dlq`로 |
| 404 | `update`할 문서가 없음 | 이벤트 종류에 따라 판단 |

Python 클라이언트의 `helpers.streaming_bulk`는 429를 받은 항목을 `max_retries`만큼 백오프하며 다시 보내 줍니다. 나머지 실패는 항목별로 돌려받아 직접 나눕니다.

```python
from elasticsearch import Elasticsearch, helpers

def write_batch(es: Elasticsearch, actions, chunk_to_event, dlq):
    for ok, item in helpers.streaming_bulk(
        es, actions, chunk_size=500, max_retries=5, initial_backoff=2,
        raise_on_error=False, raise_on_exception=False,
    ):
        op, res = next(iter(item.items()))
        if ok or res.get("status") == 409:        # 409: 더 새 version이 이미 있음
            continue
        dlq.send("docs.ingest.dlq", value={         # 400 등: 재시도해도 같음
            "event": chunk_to_event[res["_id"]], "status": res.get("status"), "error": res.get("error"),
        })
    # 이 함수가 끝난 뒤에야 Kafka offset을 커밋한다
```

순서가 중요합니다. 실패를 dead-letter 토픽에 넘기는 것까지 끝낸 뒤에 offset을 커밋해야 위 그림의 유실이 생기지 않습니다. 커밋 시점과 중복 처리의 관계는 [전달 보장](../kafka/delivery-semantics.md)과 [컨슈머](../kafka/consumer.md)에 있습니다.

### 크기 정하기

bulk 한 번에 몇 개를 담을지는 정답이 없습니다. 공식 문서는 노드 하나, shard 하나에서 100개, 200개, 400개처럼 두 배씩 늘려 가며 색인 속도를 재다가 더 오르지 않는 지점에서 멈추라고 안내합니다. 비슷하면 작은 쪽을 고르고, 요청 하나가 수십 MB를 넘지 않게 합니다. HTTP 요청 자체도 기본 100MB로 제한됩니다.

예제 청크의 크기를 대략 셉니다. 아래는 설명용 값입니다.

- `embedding`: 1024개 실수를 JSON 글자로 적으면 값 하나에 약 12바이트라 약 12KB
- `body`(약 500 token)와 나머지 필드: 약 3KB
- 청크 하나: 약 15KB

500개면 약 7.5MB, 2,000개면 약 30MB입니다. 벡터가 JSON으로는 생각보다 크기 때문에 텍스트만 넣을 때보다 개수를 작게 잡아야 합니다. 이 시스템은 250개와 500개 사이에서 재 보는 것으로 시작합니다.

보내는 쪽이 하나뿐이면 클러스터를 다 쓰지 못합니다. 공식 문서는 클러스터의 CPU나 디스크 I/O가 찰 때까지 보내는 worker 수를 늘려 가며 재라고 합니다. 이 시스템에서는 `indexer` 파드 수가 worker 수이고, 파티션이 6개라 최대 6입니다. 평소 변경은 하루 5만 이벤트에 이벤트당 청크 5개라 치면 25만 청크, 초당 약 3개라 worker 하나로 넉넉합니다. worker 수는 처음 100만 청크를 넣을 때 정합니다. 그때 병목은 대개 ES보다 임베딩 쪽이고 계산은 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에 있습니다.

## refresh와 대량 적재

ES에 넣은 문서는 바로 검색되지 않습니다. 메모리에 모아 둔 문서를 새 segment로 만들어 검색에 보이게 하는 작업이 <Term>refresh</Term>이고 기본으로 1초마다 돕니다. 그래서 ES를 "거의 실시간(near real-time)" 검색이라고 부릅니다. segment와 refresh의 기초는 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)에 있습니다.

`index.refresh_interval`을 직접 정하지 않은 인덱스는 30초(`index.search.idle.after`) 동안 검색이 없으면 백그라운드 refresh를 멈췄다가, 다음 검색이 오면 refresh부터 하고 답합니다. 검색이 드문 인덱스는 그 첫 검색이 조금 느려질 수 있습니다. 초당 20건씩 검색하는 `docs`에는 해당하지 않습니다.

refresh는 공짜가 아닙니다. 1초마다 작은 segment가 생기고 나중에 merge가 이것들을 합칩니다. 처음 100만 청크를 새 인덱스에 넣을 때는 공식 문서의 권장대로 refresh와 replica를 꺼 두고 끝난 뒤 되돌립니다.

```json
PUT docs-v2/_settings
{ "index": { "refresh_interval": "-1", "number_of_replicas": 0 } }

// ... 대량 적재 ...

PUT docs-v2/_settings
{ "index": { "refresh_interval": null, "number_of_replicas": 1 } }
```

`null`은 설정을 지워 기본값(1초)으로 돌린다는 뜻입니다. replica 0은 노드 하나를 잃으면 데이터를 잃을 수 있다는 뜻이라, 원본(Kafka 토픽이나 원본 저장소)에서 다시 넣을 수 있을 때만 씁니다. replica를 다시 1로 올리면 primary를 통째로 복사하므로 이 시간까지 계산해 둡니다.

평소 증분 색인에는 1초를 그대로 둡니다. 게시글을 올리고 몇 초 안에 검색되기를 기대하는 사용자가 있기 때문입니다. 검색이 드물고 색인이 많은 인덱스라면 `30s`처럼 늘리는 것도 공식 문서가 권하는 방법입니다. bulk 요청에 `?refresh=true`를 붙이면 요청마다 refresh를 강제해 작은 segment가 쏟아지므로 테스트 코드에서만 씁니다.

## 멱등 색인과 동시성

Kafka는 같은 이벤트를 두 번 줄 수 있습니다. indexer가 bulk를 보내고 offset을 커밋하기 전에 죽으면, 다시 뜬 indexer가 같은 이벤트를 또 처리합니다. 이때 결과가 한 번 처리한 것과 같아야 하는데, 그런 성질을 멱등성이라고 합니다. 청크의 `_id`를 내용에서 정해 두면 됩니다. 이 시스템은 `{doc_id}#{청크 번호}`를 씁니다. 같은 이벤트를 두 번 처리해도 같은 `_id`에 같은 내용을 덮어쓸 뿐 청크가 늘지 않습니다. ID를 만드는 방법과 자동 ID와의 속도 차이는 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에서 다룹니다.

같은 `_id`라는 것만으로는 부족합니다. 순서가 뒤바뀐 경우를 막지 못하기 때문입니다.

### 이벤트 version으로 옛 쓰기 막기

이벤트에는 원본 시스템이 매긴 `version`이 있습니다. 문서 `rule-0412`가 v7에서 v8로 바뀌었는데, 실패했던 v7 이벤트를 dead-letter 토픽에서 꺼내 뒤늦게 다시 처리한다고 합시다. 그냥 `index`하면 v8 본문이 v7로 돌아갑니다.

`version_type=external`을 주면 ES가 문서에 저장된 version보다 **엄격히 큰** version일 때만 씁니다. 같거나 작으면 409로 거절합니다.

| 저장된 version | 들어온 쓰기 | 결과 |
| --- | --- | --- |
| 없음 | v7 | 생성, `_version` = 7 |
| 7 | v8 | 갱신, `_version` = 8 |
| 8 | v7 (뒤늦은 재처리) | 409, 그대로 8 |
| 8 | v8 (같은 이벤트 중복) | 409, 그대로 8 |

중복 이벤트도 409로 돌아오므로 indexer는 409를 성공으로 셉니다. 앞의 코드에서 409를 건너뛴 이유입니다.

청크 수가 줄어드는 경우도 처리해야 합니다. v7에서 청크가 7개(`#0`~`#6`)였는데 v8에서 본문이 짧아져 5개(`#0`~`#4`)가 되면, `#5`와 `#6`은 아무도 덮어쓰지 않아 옛 내용으로 남습니다. indexer는 쓰기 전에 그 문서의 기존 청크 ID를 조회하고, 새 목록에 없는 ID를 같은 bulk에 `delete`(같은 version, external)로 넣습니다. 앞의 bulk 예에 있던 `rule-0412#6` 삭제 줄이 그것입니다. `D` 이벤트도 같은 방식으로 그 문서의 청크를 모두 `delete`합니다.

삭제에는 한 가지 함정이 있습니다. ES는 지운 문서의 version을 `index.gc_deletes`(기본 60초) 동안만 기억합니다. 그보다 늦게 옛 `U` 이벤트가 오면 비교할 version이 없어 문서가 되살아납니다. 같은 문서의 이벤트는 같은 파티션에 순서대로 쌓이므로 평소에는 생기지 않고, dead-letter 이벤트를 며칠 뒤 다시 넣을 때 생깁니다. 다시 넣기 전에 원본 시스템에서 그 문서가 아직 있는지 확인합니다.

### seq_no로 읽고-고치고-쓰기 지키기

<Term>낙관적 동시성 제어</Term>는 "읽은 뒤 아무도 안 고쳤으면 쓰고, 누가 고쳤으면 실패하라"는 방식입니다. 잠금을 걸지 않고 쓸 때 확인만 합니다. ES는 문서를 읽을 때 `_seq_no`와 `_primary_term`을 주고, 쓸 때 이 두 값을 `if_seq_no`, `if_primary_term`으로 넘기면 그사이 다른 쓰기가 있었을 때 409로 거절합니다.

```json
GET docs-v1/_doc/notice-2207%231
// 응답: "_seq_no": 5120, "_primary_term": 3, "_source": { ... }

PUT docs-v1/_doc/notice-2207%231?if_seq_no=5120&if_primary_term=3
{ "doc_id": "notice-2207", "chunk_id": "notice-2207#1", "category": "공지", "hidden": true }
```

두 방식은 쓰임이 다릅니다.

| 방식 | 비교 기준 | 맞는 경우 |
| --- | --- | --- |
| `version_type=external` | 원본 시스템이 매긴 version | 외부 이벤트를 순서와 무관하게 반영 |
| `if_seq_no` + `if_primary_term` | ES가 매긴 쓰기 번호 | 관리 도구가 ES 문서를 읽고 고쳐 다시 씀 |

둘을 같은 문서에 섞으면 문제가 됩니다. `_update`, `_update_by_query`, `if_seq_no` 쓰기는 ES 내부 version 규칙을 따라 `_version`을 1씩 올립니다. 관리 도구가 `rule-0412`의 청크를 고쳐 `_version`이 7에서 8이 되면, 원본 시스템이 보낸 진짜 v8 이벤트가 409로 버려집니다. 이 시스템에서는 청크 내용을 바꾸는 일은 원본 시스템에서 고쳐 이벤트로 다시 보내게 하고, ES에 직접 쓰는 일을 만들지 않습니다.

## update와 delete_by_query의 비용

segment는 한 번 쓰면 고치지 않습니다. 그래서 ES의 "수정"은 문서를 통째로 새로 쓰고 옛 문서에 삭제 표시를 하는 것입니다. `_update`로 `category` 한 필드만 바꿔도, 내부에서는 `_source`를 읽어 고친 뒤 1024차원 벡터까지 포함한 문서 전체를 다시 색인합니다. 벡터 그래프에도 새로 들어갑니다.

예를 들어 조직 개편으로 카테고리 "총무"를 "경영지원"으로 바꾸면, 해당 청크 12만 개가 모두 다시 색인됩니다.

```json
POST docs/_update_by_query?conflicts=proceed&slices=auto&wait_for_completion=false&requests_per_second=500
{
  "query": { "term": { "category": "총무" } },
  "script": { "source": "ctx._source.category = params.to", "params": { "to": "경영지원" } }
}
// 응답: { "task": "oTUltX4IQMOUUVeiohTt8A:12345" }
```

- **`wait_for_completion=false`**: 요청을 기다리지 않고 작업(task) ID를 받습니다. `GET _tasks/oTUltX4IQMOUUVeiohTt8A:12345`로 진행률을 보고 `POST _tasks/<id>/_cancel`로 멈춥니다. 끝나면 `.tasks` 인덱스에 결과 문서가 남으므로 확인 후 지웁니다.
- **`requests_per_second=500`**: 초당 500개로 속도를 묶습니다. 12만 ÷ 500 = 240초, 약 4분입니다. 기본값 -1은 제한이 없어 검색 지연이 튈 수 있습니다.
- **`slices=auto`**: shard 수에 맞춰 나눠 병렬로 돌립니다.
- **`conflicts=proceed`**: 작업 중에 indexer가 같은 청크를 고쳐 version이 바뀌면 기본값(`abort`)은 거기서 멈춥니다. `proceed`는 그 청크를 건너뛰고 계속합니다.

디스크도 봅니다. 고친 12만 개의 옛 문서는 merge 전까지 삭제 표시로 남아 있습니다. 청크 하나가 디스크에서 약 7KB(설명용 값)라면 약 840MB가 잠시 더 필요합니다. 그리고 앞 절에서 본 대로 `_version`이 1씩 올라가니, external version을 쓰는 이 시스템에서는 원본 시스템이 카테고리를 바꾼 이벤트를 다시 보내게 하는 편이 낫습니다.

`_delete_by_query`도 같습니다. 폐지된 게시판의 청크 3만 개를 지우면 삭제 표시만 하고, 공간은 merge 때 돌아옵니다. 작업이 끝나면 관련 shard를 모두 refresh합니다. 이벤트 하나마다 부르면 refresh가 쏟아지므로 indexer는 앞에서처럼 청크 ID를 조회해 bulk `delete`로 지웁니다.

## reindex와 alias로 무중단 교체

shard 수와 필드의 분석기는 인덱스를 만든 뒤 바꿀 수 없습니다. `docs-v1`은 primary shard 3개로 만들었는데 [샤드 설계](./shard-cluster-ops.md)에서 계산해 보니 1개면 충분했고 nori 사용자 사전도 바꿔야 합니다. 새 인덱스 `docs-v2`를 만들어 데이터를 옮기고, 검색이 가리키는 이름을 옮겨야 합니다.

<Term>alias</Term>는 인덱스에 붙이는 별명입니다. `agent-api`는 처음부터 `docs-v1`이 아니라 alias `docs`로 검색했기 때문에, alias가 가리키는 인덱스만 바꾸면 코드를 고치지 않고 인덱스를 교체할 수 있습니다. `_reindex` API는 한 인덱스의 문서를 다른 인덱스로 서버 안에서 복사합니다.

어려운 부분은 복사하는 동안에도 이벤트가 계속 들어온다는 점입니다. 아래 그림은 이 시스템이 쓰는 순서입니다.

<IndexingOpsReindexAlias />

1. **새 인덱스 만들기**: 매핑과 설정을 미리 정해 `docs-v2`를 만듭니다. reindex는 원본의 설정과 매핑을 복사하지 않습니다.

   ```json
   PUT docs-v2
   {
     "settings": { "number_of_shards": 1, "number_of_replicas": 0, "refresh_interval": "-1",
                   "analysis": { "...": "바뀐 nori 사용자 사전" } },
     "mappings": { "properties": { "...": "docs-v1과 같은 필드" } }
   }
   ```

2. **시작 시각 T0 기록 후 복사**: 그림의 T0입니다. `version_type: external`을 주면 `docs-v1`의 `_version`(이벤트 version)을 그대로 가져갑니다.

   ```json
   POST _reindex?wait_for_completion=false&slices=auto
   {
     "conflicts": "proceed",
     "source": { "index": "docs-v1" },
     "dest":   { "index": "docs-v2", "version_type": "external" }
   }
   ```

3. **T0부터 따라잡기**: 복사가 끝나면 `docs-v2`에 쓰는 consumer group `indexer-v2`를 띄우고 시작 위치를 T0보다 조금 앞으로 돌립니다. T0 이후의 이벤트가 순서대로 다시 적용됩니다. 복사본에 이미 같거나 새 version이 있으면 409로 넘어가고, 그사이 지워진 문서는 `D` 이벤트로 지워집니다.

   ```bash
   kafka-consumer-groups.sh --bootstrap-server kafka:9092 --group indexer-v2 --topic docs.ingest \
     --reset-offsets --to-datetime 2026-12-18T00:55:00.000 --execute
   ```

4. **설정 되돌리고 확인**: `indexer-v2`의 lag이 0 가까이 오면 refresh와 replica를 되돌리고 green을 기다립니다. 문서 수를 비교하고 [점수와 랭킹 튜닝](./relevance-tuning.md)의 `_rank_eval`로 두 인덱스를 같은 정답 세트로 잽니다.

   ```json
   PUT docs-v2/_settings
   { "index": { "refresh_interval": null, "number_of_replicas": 1 } }

   GET _cluster/health/docs-v2?wait_for_status=green&timeout=10m
   GET _cat/count/docs-v1?v
   GET _cat/count/docs-v2?v
   ```

5. **alias 옮기기**: 한 요청에 `remove`와 `add`를 함께 보내면 한 번에(원자적으로) 바뀝니다. alias가 두 인덱스를 동시에 가리키거나 아무것도 가리키지 않는 순간이 없습니다.

   ```json
   POST _aliases
   {
     "actions": [
       { "remove": { "index": "docs-v1", "alias": "docs" } },
       { "add":    { "index": "docs-v2", "alias": "docs" } }
     ]
   }
   ```

6. **되돌릴 길 남기기**: 며칠 동안은 원래의 `indexer`도 계속 돌려 `docs-v1`을 최신으로 둡니다. 문제가 생기면 5단계를 거꾸로 보내 되돌립니다. 안정되면 `indexer`를 멈추고 `docs-v1`을 지웁니다.

그림 아래쪽은 문서 X 하나를 따라갑니다. T0 뒤에 X가 v9, v10으로 두 번 바뀌었고 복사는 v10을 가져갔습니다. 3단계에서 v9 이벤트와 v10 이벤트가 다시 적용되는데, 복사본의 `_version`이 10이므로 둘 다 409로 넘어갑니다. 2단계에서 `version_type: external`을 빼면 복사본의 `_version`이 1부터 다시 시작합니다. 그러면 v9 이벤트가 9 > 1이라 받아들여져 X가 잠시 옛 내용으로 돌아가고, 며칠 뒤 dead-letter 토픽에서 꺼낸 v5 이벤트도 5 > 1이라 받아들여집니다. 이벤트 version을 그대로 옮겨야 새 인덱스에서도 옛 이벤트를 걸러 낼 수 있습니다.

임베딩 모델을 바꾸는 경우에는 `_reindex`가 소용없습니다. 벡터를 새 모델로 다시 만들어야 하므로 원본 텍스트에서 파이프라인 전체를 다시 돌립니다. 절차는 [모델 교체와 품질 감시](../../ai/rag/embedding-quality/model-migration.md)에 있습니다. 새 인덱스는 9.x 기본 설정상 벡터를 저장된 `_source`에서 빼지만 reindex 때는 내부 저장분에서 벡터를 되살려 복사합니다.

## ingest pipeline

<Term>ingest pipeline</Term>은 문서가 색인되기 직전에 ES 안에서 필드를 고치는 처리기(processor) 목록입니다. 받은 시각을 붙이거나, 값의 형식을 맞추거나, 필요 없는 필드를 지우는 일을 indexer 코드 대신 ES가 합니다.

```json
PUT _ingest/pipeline/docs-normalize
{
  "processors": [
    { "set":       { "field": "ingested_at", "value": "{{{_ingest.timestamp}}}" } },
    { "trim":      { "field": "title" } },
    { "lowercase": { "field": "source_system", "ignore_missing": true } },
    { "remove":    { "field": "raw_html", "ignore_missing": true } }
  ]
}

PUT docs-v2/_settings
{ "index": { "default_pipeline": "docs-normalize" } }
```

`index.default_pipeline`을 정하면 `pipeline` 인자 없이 들어온 모든 색인 요청에 이 pipeline이 돕니다. 바꾸기 전에는 `_simulate`로 견본 문서를 넣어 결과를 봅니다.

```json
POST _ingest/pipeline/docs-normalize/_simulate
{
  "docs": [ { "_source": { "title": "  연차휴가 운영 지침 ", "source_system": "EAI", "raw_html": "<p>...</p>" } } ]
}
```

처리기가 실패하면 기본으로 그 문서의 색인이 실패하고 bulk 응답에 항목별 오류로 나옵니다. 처리기마다 `ignore_failure`나 `on_failure`를 달아 실패해도 계속 가게 할 수 있습니다.

ES는 inference 처리기나 `semantic_text` 필드로 색인할 때 ES 안에서 임베딩을 만드는 길도 제공합니다. 이 시스템은 indexer가 임베딩을 직접 만듭니다. 모델 서버의 배치 크기와 GPU를 따로 관리하고, 같은 벡터를 다른 저장소에도 쓸 수 있기 때문입니다. 어느 쪽이 맞는지는 [임베딩·리랭커 서빙](../../ai/rag/operations/embedding-reranker-serving.md)의 기준으로 정합니다.

## 흔한 실수

- **bulk의 HTTP 200만 확인**: `errors`와 항목별 `status`를 보지 않으면 일부가 조용히 빠집니다. 실패 처리가 끝난 뒤 offset을 커밋합니다.
- **400을 무한 재시도**: 매핑과 안 맞는 문서는 몇 번을 보내도 실패하고 파티션 전체를 막습니다. 429만 재시도하고 400은 dead-letter 토픽으로 보냅니다.
- **청크 수가 줄었는데 옛 청크를 안 지움**: 본문이 짧아진 문서의 꼬리 청크가 옛 내용으로 검색됩니다.
- **external version 인덱스에 `_update_by_query`**: `_version`이 1씩 올라 다음 진짜 이벤트가 409로 버려집니다.
- **대량 적재 뒤 설정을 안 되돌림**: `refresh_interval: -1`인 채로 두면 새 문서가 검색되지 않고 replica 0이면 노드 하나 장애에 데이터를 잃습니다.
- **alias 없이 인덱스 이름으로 검색**: 교체할 때 `agent-api`를 다시 배포해야 하고 그동안 두 버전이 섞입니다.
- **reindex 중 들어온 변경을 잊음**: 복사 시작 시각을 기록하지 않으면 그사이의 수정·삭제가 새 인덱스에 빠집니다.

확인할 때 쓰는 명령입니다.

```text
GET _cat/indices/docs-*?v&h=index,health,pri,rep,docs.count,docs.deleted,store.size
GET _cat/aliases/docs?v
GET _cat/thread_pool/write?v&h=node_name,active,queue,rejected
GET _tasks?actions=*reindex,*byquery&detailed
GET docs-v2/_settings?filter_path=**.refresh_interval,**.number_of_replicas,**.default_pipeline
```

`docs.deleted`는 삭제 표시만 된 문서 수라 대량 수정 뒤에 늘었다가 merge로 줄어듭니다. `thread_pool/write`의 `rejected`가 늘고 있으면 429가 나고 있다는 뜻입니다.

## 정리

1. bulk는 항목별로 성공·실패
   - HTTP 200이어도 `errors: true`면 `items`를 확인. 429는 백오프 재시도, 400은 dead-letter, 409는 성공으로 셈
   - 크기는 두 배씩 늘려 재고, 요청 하나가 수십 MB를 넘지 않게. 벡터가 JSON으로 커서 청크 수백 개 단위
2. refresh는 검색에 보이게 하는 작업
   - 평소 1초. 대량 적재 때만 `-1`과 replica 0, 끝나면 되돌림
3. 멱등과 순서
   - `_id`를 `{doc_id}#{번호}`로 고정해 중복 처리에도 청크가 늘지 않게
   - `version_type=external`로 옛 이벤트를 409로 거절. 줄어든 청크는 같은 bulk에서 삭제
   - `if_seq_no`는 읽고-고치고-쓰기용. external version과 한 문서에 섞지 않음
4. 대량 수정·삭제는 문서 통째 재색인
   - task로 돌리고 `requests_per_second`로 속도 제한. 공간은 merge 때 돌아옴
5. 인덱스 교체는 reindex + 따라잡기 + alias
   - T0 기록, external version으로 복사, T0부터 이벤트 재적용, 원자적 alias 전환, 되돌릴 길 유지

## 퀴즈

<Quiz items={[
  {ask: 'bulk 요청 하나에 청크 500개를 보냈고 HTTP 200을 받았습니다. 응답에 `errors: true`가 있고 항목 중 2개가 429, 1개가 409입니다. indexer가 할 일로 맞는 것은 무엇입니까?', opts: ['200이므로 offset을 커밋한다', '429 두 개만 백오프 후 다시 보내고, 409는 성공으로 센 뒤 offset을 커밋한다', '500개 전체를 다시 보낸다'], ans: 1, why: 'bulk는 항목별로 처리됩니다. 429는 노드가 바빠 거절한 것이라 그 항목만 다시 보내면 되고, 409는 같거나 더 새 version이 이미 있다는 뜻이라 버려도 됩니다. 전체를 다시 보내도 멱등 ID와 external version 덕에 결과는 같지만 쓸데없는 부하가 생깁니다.'},
  {ask: '문서 `rule-0412`의 저장된 version이 8입니다. dead-letter 토픽에 있던 v7 `U` 이벤트를 다시 처리해 `version_type=external`, `version: 7`로 색인하면 어떻게 됩니까?', opts: ['v7 본문으로 덮어써진다', '409로 거절되고 v8이 그대로 남는다', 'version 9로 저장된다'], ans: 1, why: 'external version은 들어온 version이 저장된 값보다 엄격히 클 때만 씁니다. 7은 8보다 작으므로 거절됩니다. 단 문서가 삭제된 상태였고 삭제 후 60초(index.gc_deletes)가 지났다면 비교할 version이 없어 되살아납니다.'},
  {ask: '`docs-v1`(primary 3개)을 `docs-v2`(primary 1개)로 바꾸려고 합니다. 검색을 멈추지 않으면서 reindex 중 들어온 수정도 놓치지 않는 순서로 맞는 것은 무엇입니까?', opts: ['docs-v1의 number_of_shards를 1로 바꾼다', 'T0 기록 → _reindex(external version) → T0부터 이벤트 재적용 → 설정 복구·확인 → _aliases로 remove와 add를 한 요청에', '_reindex가 끝나면 docs-v1을 지우고 docs-v2 이름을 docs-v1로 바꾼다'], ans: 1, why: 'shard 수는 만든 뒤 바꿀 수 없어 새 인덱스가 필요합니다. 복사 시작 시각을 기록해 그 이후 이벤트를 다시 적용해야 복사 중의 변경이 빠지지 않고, alias 전환은 한 요청에 담아야 중간 상태가 없습니다. ES에는 인덱스 이름을 바꾸는 API가 없습니다.'},
]} />

## 영상으로 보기

- [[처음부터 시작하는 elastic] 3-4-1 인덱스 재색인 : 필드 매핑 개선](https://www.youtube.com/watch?v=R0Tq34Vqt8s): 한국 Elastic 사용자 그룹, 약 13분

<details>
<summary>더 깊이: version 종류, 처리 순서, 참고한 문서</summary>

**version_type 종류.** `internal`(기본)은 ES가 쓰기마다 `_version`을 1씩 올리고, `version` 인자를 주지 않으면 비교하지 않습니다. `external`(별칭 `external_gt`)은 저장된 값보다 클 때만, `external_gte`는 같거나 클 때만 씁니다. `external_gte`는 같은 version을 다시 쓰게 해 주므로 잘못 쓰면 같은 version의 다른 내용이 덮어쓸 수 있어 공식 문서도 주의해서 쓰라고 합니다.

**bulk가 shard로 나뉘는 방식.** 협조 노드는 bulk 요청을 받아 항목마다 `_id` 해시로 shard를 정하고, shard별로 묶어 각 primary에 보냅니다. primary가 쓰고 replica에 복제한 뒤 답합니다. 그래서 한 bulk 안에서도 shard마다 성공과 실패가 따로 나고, 429는 특정 노드의 쓰기 대기열이 찼다는 뜻입니다. 쓰기 경로의 자세한 그림은 [클러스터 구조](./architecture.md)에 있습니다.

**재색인 중 삭제와 gc_deletes.** 본문 순서에서 따라잡기를 복사 뒤로 둔 이유가 여기에 있습니다. 복사와 이벤트 적용을 동시에 하면, 이벤트가 `docs-v2`에서 문서를 지우고 60초가 지난 뒤 복사가 그 문서의 옛 내용을 가져와 되살릴 수 있습니다. 복사가 끝난 뒤 T0부터 이벤트를 다시 적용하면 삭제가 언제나 복사보다 뒤에 옵니다. 이 방법은 Kafka 토픽의 보존 기간이 재색인 시간보다 길어야 쓸 수 있습니다.

**reindex의 그 밖의 인자.** `source.size`(기본 1000)는 한 번에 읽는 묶음 크기, `requests_per_second`(기본 -1)는 속도 제한입니다. 다른 클러스터에서 가져오는 원격 reindex는 `source.remote`와 노드 설정 `reindex.remote.whitelist`가 필요하고 slices를 쓸 수 없습니다.

**확인한 버전.** 2026년 12월 기준 Elasticsearch 9.x 공식 문서로 확인했습니다. 응답의 숫자, 청크 크기, 작업 ID는 설명용 값입니다. 매핑 오류의 `type` 이름은 버전에 따라 `mapper_parsing_exception`으로 나올 수 있습니다.

참고한 문서입니다.

- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-bulk
- https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/indexing-speed
- https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules
- https://www.elastic.co/docs/reference/elasticsearch/rest-apis/optimistic-concurrency-control
- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-update
- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-delete-by-query
- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-reindex
- https://www.elastic.co/docs/manage-data/data-store/aliases
- https://www.elastic.co/docs/manage-data/ingest/transform-enrich/ingest-pipelines

</details>
