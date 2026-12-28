---
title: 자주 쓰는 명령어
sidebar_position: 1
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

Elasticsearch에 자주 보내는 요청입니다. 누르면 설명, 사용 목적, 대표 옵션, 자주 쓰는 형태가 펼쳐집니다. Kibana의 Dev Tools에 그대로 붙여 넣는 형식이고, curl로 보내는 법은 [요청을 보내는 두 가지 방법](./index.md#요청을-보내는-두-가지-방법)에 있습니다. `<INDEX>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다. 검색 조건을 적는 법은 [쿼리 문법](./query.md)에 따로 모았습니다.

## 상태 보기

`_cat`으로 시작하는 요청은 사람이 읽기 좋은 표로 답합니다. 옵션이 모두 같습니다.

| 옵션 | 뜻 | 예 |
| --- | --- | --- |
| `v` | 칸 이름을 함께 표시 | `_cat/indices?v` |
| `h` | 볼 칸 고르기 | `h=index,docs.count` |
| `s` | 정렬 | `s=store.size:desc` |
| `help` | 쓸 수 있는 칸 이름 보기 | `_cat/indices?help` |
| `bytes` | 크기 단위 고정 | `bytes=gb` |
| `format` | 출력 형식 | `format=json` |

프로그램이 읽을 값이라면 `_cat` 대신 JSON으로 답하는 `_cluster/health`, `_stats` 같은 요청을 씁니다.

<details className="command">
<summary>`GET _cluster/health`</summary>

클러스터 전체 상태를 green, yellow, red로 알려 줍니다. 노드 수와 할당되지 않은 <Term>shard</Term> 수도 함께 나옵니다.

**사용 목적**: 장애가 의심될 때 가장 먼저 보고, 작업 뒤에 정상으로 돌아왔는지 확인합니다.

**대표 옵션**

- `wait_for_status=green`: 그 상태가 될 때까지 기다립니다.
- `timeout`: 기다릴 시간입니다. 넘으면 `timed_out`이 `true`로 옵니다.
- `level=indices`: 인덱스별 상태까지 보여 줍니다.

**자주 쓰는 형태**

```json
GET _cluster/health

# 인덱스 하나가 green이 될 때까지 최대 1분 기다리기
GET _cluster/health/<INDEX>?wait_for_status=green&timeout=60s
```

</details>

<details className="command">
<summary>`GET _cat/nodes?v`</summary>

노드마다 역할, 메모리, CPU, 디스크 사용률을 보여 줍니다. `master` 칸의 별표가 지금 master인 노드입니다.

**사용 목적**: 빠진 노드가 있는지, 한 노드만 바쁜지 봅니다.

**대표 옵션**

- `h`: `name`, `node.role`, `master`, `heap.percent`, `cpu`, `load_1m`, `disk.used_percent`를 자주 씁니다.

**자주 쓰는 형태**

```json
GET _cat/nodes?v&h=name,node.role,master,heap.percent,cpu,load_1m,disk.used_percent&s=name
```

</details>

<details className="command">
<summary>`GET _cat/indices?v`</summary>

인덱스마다 상태, shard 수, 문서 수, 크기를 보여 줍니다. `store.size`는 replica까지 더한 크기이고 `pri.store.size`는 primary만의 크기입니다.

**사용 목적**: 어떤 인덱스가 있는지, 무엇이 디스크를 많이 쓰는지 봅니다.

**대표 옵션**

- `<패턴>`: `_cat/indices/logs-*`처럼 이름으로 추립니다.
- `health`: `green`, `yellow`, `red` 중 하나만 봅니다.
- `expand_wildcards=all`: 숨은 인덱스까지 보여 줍니다.

**자주 쓰는 형태**

```json
# 큰 것부터
GET _cat/indices?v&s=store.size:desc&h=health,index,pri,rep,docs.count,store.size

# 문제 있는 것만
GET _cat/indices?v&health=red
```

</details>

<details className="command">
<summary>`GET _cat/shards/<INDEX>?v`</summary>

shard가 어느 노드에 있고 상태가 무엇인지 보여 줍니다. `prirep` 칸의 `p`는 primary, `r`은 replica입니다.

**사용 목적**: 할당되지 않은 shard를 찾고, shard가 한 노드에 몰렸는지 봅니다.

**대표 옵션**

- `h=...,unassigned.reason`: 할당되지 않은 이유를 함께 봅니다.
- `s=state:desc`: `UNASSIGNED`를 위로 올립니다.

**자주 쓰는 형태**

```json
GET _cat/shards?v&h=index,shard,prirep,state,docs,store,node,unassigned.reason&s=state:desc
```

</details>

<details className="command">
<summary>`GET _cat/allocation?v`</summary>

노드마다 shard 수와 디스크 사용량을 보여 줍니다.

**사용 목적**: 디스크가 찬 노드를 찾습니다. 85%를 넘은 노드에는 새 shard가 배치되지 않고 95%를 넘으면 쓰기가 막힙니다(기본값). 디스크가 수 TB로 크면 퍼센트 대신 남은 용량이 기준이 됩니다.

**자주 쓰는 형태**

```json
GET _cat/allocation?v&h=node,shards,disk.indices,disk.used,disk.avail,disk.percent&s=disk.percent:desc
```

</details>

<details className="command">
<summary>`GET _cluster/allocation/explain`</summary>

shard가 왜 그 자리에 있는지, 왜 할당되지 않는지 노드별로 설명합니다. 본문 없이 보내면 할당되지 않은 shard 하나를 골라 설명하고, 그런 shard가 없으면 오류로 답합니다.

**사용 목적**: yellow나 red의 원인을 찾습니다.

**대표 옵션**

- `index`, `shard`, `primary`: 볼 shard를 본문에 적어 고릅니다.

**자주 쓰는 형태**

```json
GET _cluster/allocation/explain
{ "index": "<INDEX>", "shard": 0, "primary": false }
```

</details>

<details className="command">
<summary>`GET _cat/thread_pool/<POOL_NAME>?v`</summary>

검색(`search`)과 색인(`write`) 작업의 처리 중, 대기, 거절 수를 보여 줍니다. `rejected`는 노드가 켜진 뒤의 누적입니다.

**사용 목적**: 429 오류가 날 때 어느 노드가 밀리는지 봅니다. 몇 초 간격으로 두 번 보내 `rejected`가 늘고 있는지 확인합니다.

**자주 쓰는 형태**

```json
GET _cat/thread_pool/search,write?v&h=node_name,name,active,queue,rejected&s=rejected:desc
```

</details>

<details className="command">
<summary>`GET _health_report`</summary>

shard, 디스크, master, 스냅샷 같은 항목을 ES가 스스로 점검해 증상과 해결 방법을 알려 줍니다.

**사용 목적**: 무엇부터 볼지 모를 때 씁니다.

**대표 옵션**

- `verbose=false`: 자세한 진단을 빼고 가볍게 봅니다.

**자주 쓰는 형태**

```json
GET _health_report?filter_path=status,indicators.*.status,indicators.*.symptom
```

</details>

## 인덱스

<details className="command">
<summary>`PUT <INDEX>`</summary>

인덱스를 만듭니다. 본문 없이 보내면 shard 1개, replica 1개로 생깁니다. 이름은 소문자만 됩니다.

**사용 목적**: 필드 타입과 분석기를 미리 정합니다. 만들지 않고 문서부터 넣으면 타입이 자동으로 정해지고, 그 타입은 나중에 못 바꿉니다.

**대표 옵션**

- `number_of_shards`: 만든 뒤에는 바꿀 수 없습니다.
- `number_of_replicas`: 언제든 바꿀 수 있습니다.
- `mappings.dynamic`: `strict`로 두면 매핑에 없는 필드가 든 문서를 거절합니다.
- `aliases`: 만들면서 alias를 붙입니다.

`nori`는 한국어 분석기이고 플러그인을 설치해야 쓸 수 있습니다([설치 방법](#서버에서-치는-명령)).

**자주 쓰는 형태**

```json
PUT docs-v1
{
  "settings": { "number_of_shards": 1, "number_of_replicas": 1 },
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "doc_id":     { "type": "keyword" },
      "category":   { "type": "keyword" },
      "title":      { "type": "text", "analyzer": "nori",
                      "fields": { "raw": { "type": "keyword", "ignore_above": 256 } } },
      "body":       { "type": "text", "analyzer": "nori" },
      "view_count": { "type": "integer" },
      "updated_at": { "type": "date" },
      "embedding":  { "type": "dense_vector", "dims": 1024, "similarity": "cosine" }
    }
  },
  "aliases": { "docs": {} }
}
```

</details>

<details className="command">
<summary>`GET <INDEX>`</summary>

인덱스의 alias, 매핑, 설정을 한 번에 보여 줍니다. `_mapping`, `_settings`, `_alias`를 붙이면 그 부분만 나옵니다.

**사용 목적**: 비슷한 인덱스를 새로 만들 때 바탕으로 쓰거나 운영과 개발의 설정을 비교합니다.

**대표 옵션**

- `_mapping/field/<FIELD>`: 필드 하나의 타입만 봅니다.
- `flat_settings=true`: 설정을 한 줄씩 펼쳐 보여 줍니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_mapping
GET <INDEX>/_mapping/field/<FIELD>
GET <INDEX>/_settings?flat_settings=true
```

</details>

<details className="command">
<summary>`PUT <INDEX>/_mapping`</summary>

이미 있는 인덱스에 필드를 추가합니다. 있던 필드의 타입은 바꿀 수 없습니다.

**사용 목적**: 새 필드를 색인하기 전에 타입을 정해 둡니다.

추가하기 전에 넣은 문서에는 새 필드가 없습니다. 값을 채우려면 다시 색인하거나 `_update_by_query`로 채웁니다.

**자주 쓰는 형태**

```json
PUT <INDEX>/_mapping
{
  "properties": {
    "<NEW_FIELD>": { "type": "keyword" }
  }
}
```

</details>

<details className="command">
<summary>`PUT <INDEX>/_settings`</summary>

운영 중에 바꿀 수 있는 설정을 고칩니다. 값에 `null`을 주면 기본값으로 돌아갑니다.

**사용 목적**: 대량 색인 전후에 replica와 refresh를 조절합니다.

**대표 옵션**

- `number_of_replicas`: replica 수입니다.
- `refresh_interval`: 새 문서가 검색에 보이기까지의 간격입니다. `-1`이면 끕니다.

replica가 0인 동안 노드가 죽으면 그 데이터를 잃습니다. 원본에서 다시 넣을 수 있을 때만 씁니다.

**자주 쓰는 형태**

```json
# 대량 색인 전
PUT <INDEX>/_settings
{ "index": { "number_of_replicas": 0, "refresh_interval": "-1" } }

# 끝난 뒤
PUT <INDEX>/_settings
{ "index": { "number_of_replicas": 1, "refresh_interval": null } }
```

</details>

<details className="command">
<summary>`DELETE <INDEX>`</summary>

인덱스를 데이터까지 통째로 지웁니다. 확인을 묻지 않습니다.

**사용 목적**: 교체가 끝난 옛 인덱스나 필요 없는 로그를 지워 디스크를 비웁니다.

`DELETE logs-*`처럼 별표를 쓰는 삭제는 기본으로 막혀 있습니다(`action.destructive_requires_name`).

**대표 옵션**

- `ignore_unavailable=true`: 없는 인덱스여도 오류를 내지 않습니다.

**자주 쓰는 형태**

```json
# 지우기 전에 alias가 붙어 있는지, 크기가 예상과 맞는지 본다
GET _cat/aliases?v
GET _cat/indices/<INDEX>?v

DELETE <INDEX>
```

</details>

<details className="command">
<summary>`POST _aliases`</summary>

<Term>alias</Term>를 붙이고 뗍니다. 한 요청에 적은 동작은 한꺼번에 적용됩니다.

**사용 목적**: 앱 설정을 고치지 않고 검색 대상 인덱스를 교체합니다.

**대표 옵션**

- `add`, `remove`: 붙이고 뗍니다.
- `remove_index`: 인덱스 자체를 지웁니다. `remove`와 헷갈리지 않게 주의합니다.
- `is_write_index`: alias가 인덱스 여러 개를 가리킬 때 쓰기를 받을 하나를 정합니다.

**자주 쓰는 형태**

```json
GET _cat/aliases?v

POST _aliases
{
  "actions": [
    { "remove": { "index": "<OLD_INDEX>", "alias": "<ALIAS>" } },
    { "add":    { "index": "<NEW_INDEX>", "alias": "<ALIAS>" } }
  ]
}
```

</details>

<details className="command">
<summary>`POST _reindex`</summary>

한 인덱스의 문서를 다른 인덱스로 복사합니다. 설정과 매핑은 복사하지 않으므로 받을 인덱스를 먼저 만듭니다.

**사용 목적**: 매핑, 분석기, shard 수를 바꿀 때와 일부 문서만 옮길 때 씁니다.

**대표 옵션**

- `wait_for_completion=false`: 뒤에서 실행하고 작업 번호를 돌려줍니다.
- `slices=auto`: 나눠서 동시에 복사합니다. 빨라지지만 부하도 커집니다.
- `requests_per_second`: 초당 처리량을 제한합니다.
- `source.query`: 맞는 문서만 복사합니다.

**자주 쓰는 형태**

```json
POST _reindex?wait_for_completion=false
{
  "source": {
    "index": "<OLD_INDEX>",
    "query": { "term": { "category": "인사" } }
  },
  "dest": { "index": "<NEW_INDEX>" }
}
```

</details>

<details className="command">
<summary>`POST <INDEX>/_refresh`</summary>

방금 넣은 문서를 바로 검색에 보이게 합니다.

**사용 목적**: 테스트에서 넣은 직후 검색하거나, `refresh_interval`을 끈 인덱스를 확인할 때 씁니다. 문서마다 부르면 색인이 느려집니다.

**자주 쓰는 형태**

```json
POST <INDEX>/_refresh
```

</details>

<details className="command">
<summary>`POST <INDEX>/_forcemerge`</summary>

작은 segment를 큰 것으로 합치고 삭제 표시된 문서를 실제로 비웁니다. 디스크와 CPU를 많이 씁니다.

**사용 목적**: 더는 쓰지 않는 지난달 로그 인덱스를 정리합니다. 계속 쓰는 인덱스에는 하지 않습니다.

**대표 옵션**

- `max_num_segments=1`: segment 하나로 합칩니다.
- `only_expunge_deletes=true`: 지운 문서가 많은 segment만 정리합니다.

**자주 쓰는 형태**

```json
POST <INDEX>/_forcemerge?max_num_segments=1&wait_for_completion=false
```

</details>

## 문서

<details className="command">
<summary>`PUT <INDEX>/_doc/<DOC_ID>`</summary>

문서를 넣습니다. 같은 id가 있으면 통째로 덮어씁니다. id를 정하지 않으려면 `POST <INDEX>/_doc`으로 보냅니다.

**사용 목적**: 한 건을 넣거나 시험 데이터를 만듭니다.

**대표 옵션**

- `_create/<DOC_ID>`: `_doc` 대신 쓰면 이미 있을 때 덮어쓰지 않고 409로 실패합니다.
- `refresh=wait_for`: 검색에 보일 때까지 기다렸다가 답합니다.

**자주 쓰는 형태**

```json
PUT <INDEX>/_doc/<DOC_ID>?refresh=wait_for
{
  "doc_id": "HR-001",
  "title": "연차 규정",
  "category": "인사",
  "updated_at": "2026-12-01"
}
```

</details>

<details className="command">
<summary>`GET <INDEX>/_doc/<DOC_ID>`</summary>

id로 문서 하나를 꺼냅니다. refresh를 기다리지 않아 방금 넣은 문서도 나옵니다.

**사용 목적**: 문서가 있는지, 어떤 값으로 들어갔는지 확인합니다.

**대표 옵션**

- `_source/<DOC_ID>`: `_doc` 대신 쓰면 원문만 나옵니다.
- `_source_includes`: 필요한 필드만 받습니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_doc/<DOC_ID>?_source_includes=title,category

# 여러 건 한 번에
GET <INDEX>/_mget
{ "ids": ["<DOC_ID_1>", "<DOC_ID_2>"] }
```

</details>

<details className="command">
<summary>`POST <INDEX>/_update/<DOC_ID>`</summary>

문서의 일부만 고칩니다. 적지 않은 필드는 그대로 남습니다.

**사용 목적**: 조회 수를 올리거나 상태값 하나만 바꿉니다.

**대표 옵션**

- `doc`: 바꿀 필드를 적습니다.
- `script`: 지금 값을 바탕으로 계산합니다.
- `doc_as_upsert`: 문서가 없으면 `doc`으로 새로 만듭니다.
- `retry_on_conflict`: 다른 요청과 겹치면 다시 시도할 횟수입니다.

**자주 쓰는 형태**

```json
POST <INDEX>/_update/<DOC_ID>
{ "doc": { "category": "총무" }, "doc_as_upsert": true }

POST <INDEX>/_update/<DOC_ID>?retry_on_conflict=3
{ "script": { "source": "ctx._source.view_count += params.n", "params": { "n": 1 } } }
```

</details>

<details className="command">
<summary>`DELETE <INDEX>/_doc/<DOC_ID>`</summary>

문서 하나를 지웁니다. `_doc/<DOC_ID>`를 빠뜨리면 인덱스 전체가 지워지므로 경로를 다시 확인합니다.

**사용 목적**: 잘못 들어간 문서를 뺍니다.

**자주 쓰는 형태**

```json
DELETE <INDEX>/_doc/<DOC_ID>
```

</details>

<details className="command">
<summary>`POST <INDEX>/_bulk`</summary>

넣기, 고치기, 지우기를 한 요청에 여러 건 담습니다. 한 줄에 JSON 하나씩 적고 `delete`에는 문서 줄이 없습니다.

**사용 목적**: 문서가 여러 건이면 한 건씩 보내지 않고 bulk로 보냅니다. 요청 하나를 5~15MB로 맞추는 데서 시작합니다.

일부가 실패해도 HTTP 상태는 200입니다. 응답의 `errors`가 `true`면 `items`에서 실패한 항목을 찾습니다.

**대표 옵션**

- `index`: 넣거나 덮어씁니다.
- `create`: 없을 때만 넣습니다.
- `update`: 다음 줄에 `{"doc": {...}}`를 적습니다.
- `delete`: 지웁니다.

**자주 쓰는 형태**

```json
POST <INDEX>/_bulk
{ "index":  { "_id": "1" } }
{ "title": "연차 규정", "category": "인사" }
{ "update": { "_id": "2" } }
{ "doc": { "category": "총무" } }
{ "delete": { "_id": "3" } }
```

</details>

<details className="command">
<summary>`POST <INDEX>/_update_by_query`</summary>

조건에 맞는 문서를 모두 고칩니다. `script`를 빼면 값은 그대로 두고 다시 색인만 합니다.

**사용 목적**: 값을 한꺼번에 바꾸거나, 새로 추가한 하위 필드를 기존 문서에 채웁니다.

**대표 옵션**

- `conflicts=proceed`: 충돌한 문서를 건너뜁니다.
- `wait_for_completion=false`: 뒤에서 실행합니다.
- `script`: 고칠 내용을 적습니다.

**자주 쓰는 형태**

```json
POST <INDEX>/_update_by_query?conflicts=proceed&wait_for_completion=false
{
  "query":  { "term": { "category": "총무부" } },
  "script": { "source": "ctx._source.category = params.to", "params": { "to": "총무" } }
}
```

</details>

<details className="command">
<summary>`POST <INDEX>/_delete_by_query`</summary>

조건에 맞는 문서를 모두 지웁니다. 되돌릴 수 없으므로 같은 `query`로 `_count`를 먼저 봅니다.

**사용 목적**: 특정 분류나 기간의 문서만 지웁니다.

**대표 옵션**

- `conflicts=proceed`: 충돌한 문서를 건너뜁니다.
- `max_docs`: 지울 최대 건수를 정합니다.
- `requests_per_second`: 처리 속도를 제한합니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_count
{ "query": { "range": { "updated_at": { "lt": "now-3y/d" } } } }

POST <INDEX>/_delete_by_query?conflicts=proceed&wait_for_completion=false
{ "query": { "range": { "updated_at": { "lt": "now-3y/d" } } } }
```

</details>

## 검색 확인

<details className="command">
<summary>`GET <INDEX>/_search`</summary>

조건에 맞는 문서를 찾습니다. 조건 없이 보내면 10건이 나옵니다.

**사용 목적**: 검색 결과를 확인합니다. 조건 적는 법은 [쿼리 문법](./query.md)에 있습니다.

**대표 옵션**

- `q`: 간단한 조건을 주소에 적습니다. 예: `q=category:인사`
- `size`: 받을 건수입니다.
- `filter_path`: 응답에서 볼 부분만 고릅니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_search?size=3

# 점수와 제목만
GET <INDEX>/_search?filter_path=hits.total,hits.hits._score,hits.hits._source.title
{ "query": { "match": { "title": "연차" } } }
```

</details>

<details className="command">
<summary>`GET <INDEX>/_count`</summary>

조건에 맞는 문서 수만 돌려줍니다. 검색의 `hits.total`과 달리 10,000에서 멈추지 않습니다.

**사용 목적**: 색인이 다 됐는지, 지울 문서가 몇 건인지 셉니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_count
{ "query": { "term": { "category": "인사" } } }
```

</details>

<details className="command">
<summary>`GET <INDEX>/_analyze`</summary>

글이 분석기를 거쳐 어떤 token으로 잘리는지 보여 줍니다.

**사용 목적**: 있는 단어가 검색되지 않을 때 저장된 글과 검색어의 token을 비교합니다.

**대표 옵션**

- `field`: 그 필드의 색인용 분석기를 씁니다.
- `analyzer`: 분석기 이름을 직접 고릅니다.
- `explain`: 단계별 결과와 품사까지 보여 줍니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_analyze
{ "field": "body", "text": "연차휴가의 사용 기한" }

# 인덱스 없이 분석기만 시험
GET _analyze
{ "analyzer": "nori", "text": "연차휴가의 사용 기한" }
```

</details>

<details className="command">
<summary>`GET <INDEX>/_explain/<DOC_ID>`</summary>

문서 하나가 쿼리에 맞는지, 점수가 어떻게 나왔는지 설명합니다.

**사용 목적**: 꼭 나와야 할 문서가 빠졌거나 순위가 이상할 때 봅니다. 읽는 법은 [점수와 랭킹 튜닝](../../elasticsearch/relevance-tuning.md#explain으로-점수-읽기)에 있습니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_explain/<DOC_ID>
{ "query": { "match": { "body": "연차 이월" } } }
```

</details>

<details className="command">
<summary>`GET <INDEX>/_validate/query?explain=true`</summary>

쿼리를 실행하지 않고 문법이 맞는지, 실제로 어떤 조건으로 바뀌는지 보여 줍니다.

**사용 목적**: 프로그램이 만든 쿼리가 의도대로 해석되는지 확인합니다.

**대표 옵션**

- `rewrite=true`: 더 풀어 쓴 형태를 보여 줍니다.

**자주 쓰는 형태**

```json
GET <INDEX>/_validate/query?explain=true
{ "query": { "match": { "body": "연차 이월" } } }
```

</details>

## 작업과 설정

<details className="command">
<summary>`GET _tasks`</summary>

지금 실행 중인 작업을 보여 줍니다. `wait_for_completion=false`로 시작한 작업은 끝난 뒤에도 번호로 결과를 볼 수 있습니다.

**사용 목적**: reindex 진행률을 보거나 오래 걸리는 검색을 찾습니다.

**대표 옵션**

- `actions`: 종류로 추립니다. `*reindex`, `*search`, `*byquery`
- `detailed=true`: 어떤 쿼리인지, 몇 건 처리했는지 보여 줍니다.
- `_cancel`: 작업을 멈춥니다. 이미 처리한 문서는 되돌아오지 않습니다.

**자주 쓰는 형태**

```json
GET _tasks?actions=*reindex&detailed=true
GET _tasks/<TASK_ID>
POST _tasks/<TASK_ID>/_cancel
```

</details>

<details className="command">
<summary>`PUT _cluster/settings`</summary>

재시작 없이 클러스터 전체 설정을 바꿉니다. `persistent`에 적으면 재시작해도 남고, `null`을 주면 기본값으로 돌아갑니다.

**사용 목적**: 노드를 점검하는 동안 shard가 옮겨 다니지 않게 하거나 디스크 기준을 조절합니다.

점검 뒤에 되돌리지 않으면 replica가 계속 할당되지 않아 yellow로 남습니다.

**대표 옵션**

- `include_defaults=true`: 조회할 때 기본값까지 보여 줍니다.
- `flat_settings=true`: 한 줄씩 펼쳐 보여 줍니다.

**자주 쓰는 형태**

```json
GET _cluster/settings?flat_settings=true

# 노드 재시작 전: primary만 할당
PUT _cluster/settings
{ "persistent": { "cluster.routing.allocation.enable": "primaries" } }

# 노드가 돌아온 뒤: 기본값으로
PUT _cluster/settings
{ "persistent": { "cluster.routing.allocation.enable": null } }
```

</details>

<details className="command">
<summary>`POST _cluster/reroute?retry_failed=true`</summary>

여러 번 실패해 할당을 포기한 shard를 다시 시도하게 합니다.

**사용 목적**: 디스크를 비우는 등 원인을 고친 다음에 씁니다. 원인이 남아 있으면 또 실패합니다.

**자주 쓰는 형태**

```json
POST _cluster/reroute?retry_failed=true
```

</details>

<details className="command">
<summary>`GET _nodes/hot_threads`</summary>

CPU를 많이 쓰는 스레드가 무엇을 하는지 보여 줍니다.

**사용 목적**: CPU가 높은데 원인을 모를 때 검색 때문인지 segment 합치기 때문인지 가릅니다.

**대표 옵션**

- `threads`: 노드마다 볼 스레드 수입니다.

**자주 쓰는 형태**

```json
GET _nodes/hot_threads
GET _nodes/<NODE_NAME>/hot_threads?threads=5
```

</details>

<details className="command">
<summary>`GET _nodes/stats`</summary>

노드의 메모리, 디스크, 스레드 풀 통계를 JSON으로 돌려줍니다. 양이 많아 필요한 부분만 고릅니다.

**사용 목적**: heap 사용량과 메모리 차단 횟수(`breakers`의 `tripped`)를 확인합니다.

**대표 옵션**

- `_nodes/stats/jvm,breaker`: 항목을 고릅니다.
- `human=true`: 크기를 읽기 쉬운 단위로 보여 줍니다.

**자주 쓰는 형태**

```json
GET _nodes/stats/jvm,breaker?human=true&filter_path=nodes.*.name,nodes.*.jvm.mem.heap_used_percent,nodes.*.breakers.*.tripped
```

</details>

## 스냅샷

<details className="command">
<summary>`PUT _snapshot/<REPO_NAME>/<SNAPSHOT_NAME>`</summary>

인덱스를 저장소에 백업합니다. 두 번째부터는 바뀐 부분만 저장합니다. 저장소는 미리 등록해 둬야 합니다([ILM과 스냅샷](../../elasticsearch/lifecycle-snapshot.md)).

**사용 목적**: 큰 변경이나 삭제 전에 되돌릴 수 있는 지점을 만듭니다.

**대표 옵션**

- `indices`: 백업할 인덱스입니다.
- `include_global_state`: 클러스터 설정까지 담을지 정합니다.
- `wait_for_completion=true`: 끝날 때까지 기다립니다.

**자주 쓰는 형태**

```json
GET _snapshot
GET _cat/snapshots/<REPO_NAME>?v

PUT _snapshot/<REPO_NAME>/<SNAPSHOT_NAME>?wait_for_completion=true
{ "indices": "<INDEX>", "include_global_state": false }

# 진행 상황
GET _snapshot/<REPO_NAME>/<SNAPSHOT_NAME>/_status
```

</details>

<details className="command">
<summary>`POST _snapshot/<REPO_NAME>/<SNAPSHOT_NAME>/_restore`</summary>

스냅샷에서 인덱스를 되살립니다. 같은 이름의 인덱스가 열려 있으면 실패합니다.

**사용 목적**: 지운 인덱스를 되살리거나, 다른 이름으로 복원해 필요한 문서만 꺼냅니다.

**대표 옵션**

- `rename_pattern`, `rename_replacement`: 다른 이름으로 복원합니다.
- `include_aliases=false`: alias를 함께 되살리지 않습니다. 옆에 시험 삼아 복원할 때 운영 alias에 끼어들지 않게 합니다.

**자주 쓰는 형태**

```json
POST _snapshot/<REPO_NAME>/<SNAPSHOT_NAME>/_restore
{
  "indices": "<INDEX>",
  "include_global_state": false,
  "include_aliases": false,
  "rename_pattern": "(.+)",
  "rename_replacement": "restored-$1"
}

GET _cat/recovery?v&active_only=true
```

</details>

## 계정과 권한

<details className="command">
<summary>`GET _security/_authenticate`</summary>

지금 접속한 계정과 역할을 보여 줍니다.

**사용 목적**: `403 security_exception`이 날 때 어떤 계정으로 붙었는지 먼저 확인합니다. 401은 로그인 실패, 403은 권한 부족입니다.

**자주 쓰는 형태**

```json
GET _security/_authenticate
```

</details>

<details className="command">
<summary>`POST _security/api_key`</summary>

앱이 쓸 API key를 만듭니다. 응답의 `encoded` 값을 `Authorization: ApiKey` 뒤에 붙여 씁니다. 이 값은 만들 때 한 번만 보여 주므로 바로 비밀값 저장소에 넣습니다.

**사용 목적**: 앱에 관리자 계정 `elastic`의 비밀번호를 주지 않고 필요한 인덱스 권한만 줍니다.

**대표 옵션**

- `expiration`: 유효 기간입니다. 예: `90d`
- `role_descriptors`: 줄 권한입니다. 읽기만 하는 앱은 `read`와 `view_index_metadata`면 됩니다.

**자주 쓰는 형태**

```json
POST _security/api_key
{
  "name": "<APP_NAME>",
  "expiration": "90d",
  "role_descriptors": {
    "search_only": {
      "indices": [
        { "names": ["<INDEX>"], "privileges": ["read", "view_index_metadata"] }
      ]
    }
  }
}

# 못 쓰게 만들기
DELETE _security/api_key
{ "name": "<APP_NAME>" }
```

</details>

## 서버에서 치는 명령

ES가 설치된 서버나 컨테이너 안에서 실행합니다. 경로는 설치 폴더(`/usr/share/elasticsearch`) 기준입니다.

<details className="command">
<summary>`bin/elasticsearch-plugin install <PLUGIN_NAME>`</summary>

플러그인을 설치합니다. **모든 노드**에 설치하고 노드를 재시작해야 적용됩니다.

**사용 목적**: 한국어 분석기 `nori`를 넣을 때 가장 많이 씁니다.

**대표 옵션**

- `list`: 설치된 플러그인을 봅니다.
- `remove`: 지웁니다.
- `--batch`: 확인을 묻지 않습니다. 이미지 빌드에서 씁니다.

**자주 쓰는 형태**

```bash
bin/elasticsearch-plugin list
bin/elasticsearch-plugin install analysis-nori

# 컨테이너로 운영한다면 이미지에 넣는다
# FROM docker.elastic.co/elasticsearch/elasticsearch:<VERSION>
# RUN bin/elasticsearch-plugin install --batch analysis-nori
```

</details>

<details className="command">
<summary>`bin/elasticsearch-reset-password -u <USER>`</summary>

기본 계정의 비밀번호를 새로 만듭니다. 옛 비밀번호는 바로 못 쓰게 되므로 그 계정을 쓰는 앱이 있는지 먼저 확인합니다.

**사용 목적**: 처음 설치한 뒤 `elastic` 비밀번호를 잃어버렸을 때 씁니다.

**대표 옵션**

- `-i`: 새 비밀번호를 직접 입력합니다.

**자주 쓰는 형태**

```bash
bin/elasticsearch-reset-password -u elastic -i
```

</details>

<details className="command">
<summary>`kubectl port-forward service/<ES_NAME>-es-http 9200`</summary>

쿠버네티스에 [ECK](../../elasticsearch/eck.md)로 띄운 ES를 내 PC에서 접속하게 이어 줍니다.

**사용 목적**: 외부 주소가 없는 클러스터 안의 ES에 curl을 보냅니다.

**대표 옵션**

- `-n <NAMESPACE>`: ES가 있는 <Term>namespace</Term>입니다.

**자주 쓰는 형태**

```bash
# 비밀번호 꺼내기. 화면에 그대로 나오므로 주의한다
kubectl -n <NAMESPACE> get secret <ES_NAME>-es-elastic-user \
  -o go-template='{{.data.elastic | base64decode}}'

kubectl -n <NAMESPACE> port-forward service/<ES_NAME>-es-http 9200
```

</details>
