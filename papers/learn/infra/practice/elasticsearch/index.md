---
title: Elasticsearch
sidebar_position: 0
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

Elasticsearch(ES)를 쓰면서 자주 찾는 요청과 쿼리, 상황별로 일하는 순서를 모았습니다.

| 하려는 일 | 볼 페이지 |
| --- | --- |
| 인덱스를 보고, 문서를 넣고 지우고, 클러스터 상태를 확인한다 | [자주 쓰는 명령어](./commands.md) |
| 검색 조건, 정렬, 집계, 벡터 검색 쿼리를 복사해서 쓴다 | [쿼리 문법](./query.md) |
| 검색이 안 되거나 인덱스를 바꿔야 하는데 무엇부터 할지 모르겠다 | 이 페이지의 [실무 시나리오](#실무-시나리오) |

동작 원리는 [Elasticsearch](../../elasticsearch/index.md) 묶음에 있습니다. `<INDEX>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다. 문법은 Elasticsearch 9.x 기준입니다.

## 요청을 보내는 두 가지 방법

ES에는 전용 명령어 대신 HTTP 요청을 보냅니다. 같은 요청을 두 곳에서 보낼 수 있습니다.

**Kibana의 Dev Tools**: 메서드와 경로만 적고 실행 버튼을 누릅니다. 주소와 로그인은 Kibana가 처리하고 자동 완성도 됩니다. 이 묶음의 예시는 이 형식입니다.

```json
GET <INDEX>/_search
{
  "query": { "match_all": {} }
}
```

**터미널의 curl**: Kibana가 없는 서버에서 씁니다. 경로 앞에 주소를 붙이고, 본문이 있으면 `-H`와 `-d`를 더합니다.

```bash
# 접속 주소와 사용자를 변수에 담아 둔다
ES=https://<HOST>:9200

# 본문이 없는 요청. 비밀번호는 -u 뒤에 적지 않으면 물어본다
curl -s --cacert <CA_FILE> -u <USER> "$ES/_cat/indices?v"

# 본문이 있는 요청
curl -s --cacert <CA_FILE> -u <USER> -H 'Content-Type: application/json' \
  "$ES/<INDEX>/_search?pretty" -d '
{
  "query": { "match_all": {} }
}'
```

- 주소는 큰따옴표로 감쌉니다. 감싸지 않으면 `&` 뒤가 잘리고 zsh에서는 `?`에서 오류가 납니다.
- `?pretty`를 붙이면 JSON이 줄바꿈되어 나옵니다.
- 비밀번호 대신 API key를 쓰면 `-u` 자리에 `-H "Authorization: ApiKey <ENCODED_KEY>"`를 넣습니다.
- 인증서 파일이 없을 때 쓰는 `-k`는 상대 서버가 진짜인지 확인하지 않으므로 개발 환경에서만 씁니다.

경로는 대부분 `메서드 대상/_기능?옵션` 모양입니다. 밑줄로 시작하는 부분이 기능 이름입니다.

| 메서드 | 하는 일 | 예 |
| --- | --- | --- |
| `GET` | 읽기 | `GET <INDEX>/_mapping` |
| `POST` | 실행하기, id 없이 문서 넣기 | `POST <INDEX>/_refresh` |
| `PUT` | 이름을 정해 만들기, 설정 바꾸기 | `PUT <INDEX>` |
| `DELETE` | 지우기 | `DELETE <INDEX>` |

`DELETE <INDEX>`는 확인을 묻지 않고 인덱스를 통째로 지웁니다. 되돌리려면 <Term>스냅샷</Term>이 있어야 합니다.

## 실무 시나리오

| 상황 | 하는 일 |
| --- | --- |
| 처음 보는 클러스터를 맡았다 | 버전 → 상태 → 인덱스 → 매핑 → 문서 한 건 |
| 있는 문서가 검색에 안 나온다 | 문서 확인 → 매핑 → 분석 결과 → 점수 설명 |
| 매핑이나 분석기를 바꿔야 한다 | 새 인덱스 → 복사 → 비교 → alias 옮기기 |
| 조건에 맞는 문서만 고치거나 지운다 | 개수 → 표본 → 실행 → 진행 확인 |
| 파일에 든 문서를 한꺼번에 넣는다 | bulk 파일 → 전송 → 실패 항목 확인 |
| 클러스터가 yellow나 red다 | 상태 → 문제 shard → 이유 → 조치 |
| 색인이 갑자기 안 된다 | 오류 문구 → 디스크 또는 대기열 |
| 검색이 느리다 | 실행 중인 작업 → 쿼리 분석 → 대기열 |

<details className="command" open>
<summary>처음 보는 클러스터 파악하기</summary>

읽기만 하는 요청이라 운영 서버에서도 데이터가 바뀌지 않습니다.

```json
# 1. 버전과 클러스터 이름
GET /

# 2. 내가 어떤 계정이고 어떤 역할인지
GET _security/_authenticate

# 3. 전체 상태와 노드
GET _cluster/health
GET _cat/nodes?v&h=name,node.role,heap.percent,cpu,disk.used_percent

# 4. 큰 인덱스부터 보기
GET _cat/indices?v&s=store.size:desc&h=health,index,pri,rep,docs.count,store.size

# 5. 앱이 쓰는 이름이 어느 인덱스를 가리키는지
GET _cat/aliases?v

# 6. 필드 구조와 실제 문서 한 건
GET <INDEX>/_mapping
GET <INDEX>/_search?size=1
```

5번이 중요합니다. 앱이 `docs`로 검색해도 `docs`는 <Term>alias</Term>이고 실제 인덱스는 `docs-v1`일 수 있습니다. 인덱스를 지우거나 바꾸기 전에 꼭 확인합니다.

`docs.count`는 nested로 저장한 하위 문서까지 세므로 앱에서 아는 문서 수보다 클 수 있습니다. 검색 기준의 개수는 `GET <INDEX>/_count`로 봅니다.

</details>

<details className="command">
<summary>있는 문서가 검색에 안 나올 때</summary>

문서가 없는 것인지, 있는데 조건에 안 맞는 것인지부터 가릅니다.

```json
# 1. 문서가 있는지 id로 직접 꺼낸다
GET <INDEX>/_doc/<DOC_ID>
```

`"found": false`면 색인이 안 된 것입니다. 색인 프로그램의 로그와 bulk 응답을 봅니다. 1번에서는 나오는데 검색에만 안 나오면 방금 넣은 문서일 수 있습니다. 검색에는 <Term>refresh</Term> 뒤에 보입니다(기본 1초 간격).

```json
# 2. 필드 타입을 본다
GET <INDEX>/_mapping/field/<FIELD>

# 3. 저장된 글과 검색어가 각각 어떤 token으로 잘리는지 비교한다
GET <INDEX>/_analyze
{ "field": "<FIELD>", "text": "연차휴가의 사용 기한" }

# 4. 이 문서가 왜 맞거나 안 맞는지 묻는다
GET <INDEX>/_explain/<DOC_ID>
{
  "query": { "match": { "<FIELD>": "연차" } }
}
```

| 보이는 것 | 원인 | 할 일 |
| --- | --- | --- |
| 필드가 `text`인데 `term`으로 찾음 | 저장된 token과 검색어 모양이 다름 | `match`로 바꾸거나 `<FIELD>.keyword`를 찾음 |
| 필드가 `keyword`인데 단어 일부로 찾음 | 값 전체가 같아야 맞음 | `text` 필드를 찾거나 `wildcard` 사용 |
| 3번 결과에 찾는 단어가 없음 | 분석기가 다르게 자름 | 사용자 사전이나 분석기 수정 뒤 재색인 |
| 매핑에 필드가 없음 | 필드 이름 오타, 색인에서 빠짐 | 문서의 `_source`와 이름 비교 |
| `_explain`은 맞는데 결과에 없음 | 다른 필터에 걸리거나 순위가 밀림 | `filter` 조건을 하나씩 빼 봄 |

`_analyze`에 `field`를 주면 색인용 분석기를 씁니다. 매핑에 `search_analyzer`가 따로 있으면 `"analyzer": "<SEARCH_ANALYZER>"`로 한 번 더 실행해 비교합니다. 자세한 원리는 [매핑과 분석기](../../elasticsearch/mapping-analyzer.md)에 있습니다.

</details>

<details className="command">
<summary>매핑이나 분석기 바꾸기: 새 인덱스로 옮기고 alias 교체</summary>

이미 있는 필드의 타입과 분석기는 바꿀 수 없습니다. 새 인덱스를 만들어 복사한 뒤 앱이 쓰는 alias를 옮깁니다. 필드를 **추가**만 한다면 `PUT <INDEX>/_mapping`으로 끝나므로 이 절차가 필요 없습니다.

```json
# 1. 지금 설정과 매핑을 꺼내 고칠 바탕으로 쓴다
GET <OLD_INDEX>

# 2. 새 인덱스를 만든다. 복사가 빨라지도록 replica와 refresh를 잠시 끈다
PUT <NEW_INDEX>
{
  "settings": { "number_of_shards": 1, "number_of_replicas": 0, "refresh_interval": "-1" },
  "mappings": {
    "properties": {
      "<FIELD>": { "type": "keyword" }
    }
  }
}

# 3. 뒤에서 복사한다. 응답의 task 값을 적어 둔다
POST _reindex?wait_for_completion=false
{
  "source": { "index": "<OLD_INDEX>" },
  "dest":   { "index": "<NEW_INDEX>" }
}

# 4. 진행 상황. completed가 true가 되고 response.failures가 비어 있어야 한다
GET _tasks/<TASK_ID>

# 5. 설정을 되돌리고 새로 고친 뒤 개수를 비교한다
PUT <NEW_INDEX>/_settings
{ "index": { "number_of_replicas": 1, "refresh_interval": null } }

POST <NEW_INDEX>/_refresh
GET <OLD_INDEX>/_count
GET <NEW_INDEX>/_count

# 6. alias를 한 요청으로 옮긴다
POST _aliases
{
  "actions": [
    { "remove": { "index": "<OLD_INDEX>", "alias": "<ALIAS>" } },
    { "add":    { "index": "<NEW_INDEX>", "alias": "<ALIAS>" } }
  ]
}
```

- `_reindex`는 설정과 매핑을 복사하지 않습니다. 2번을 건너뛰면 필드 타입이 자동으로 정해집니다.
- 되돌릴 때는 6번의 두 인덱스 이름을 바꿔 다시 보냅니다. 옛 인덱스는 며칠 지켜본 뒤 지웁니다.
- 복사하는 동안 들어온 새 문서는 빠질 수 있습니다. 쓰기를 잠시 멈추거나 따라잡는 절차가 필요합니다. [무중단 교체](../../elasticsearch/indexing-ops.md#reindex와-alias로-무중단-교체)에 있습니다.
- 앱이 alias 없이 인덱스 이름을 직접 쓰고 있다면 이번에 alias를 만들고 앱 설정을 alias로 바꿉니다. 기존 인덱스와 같은 이름의 alias는 만들 수 없습니다.

</details>

<details className="command">
<summary>조건에 맞는 문서만 고치거나 지우기</summary>

SQL의 `UPDATE ... WHERE`, `DELETE ... WHERE`에 해당합니다. 같은 `query`를 개수 세기, 표본 보기, 실행에 그대로 씁니다.

```json
# 1. 몇 건인지 센다
GET <INDEX>/_count
{ "query": { "term": { "category": "폐기" } } }

# 2. 정말 그 문서들인지 몇 건 본다
GET <INDEX>/_search
{ "size": 5, "query": { "term": { "category": "폐기" } } }

# 3-1. 지운다
POST <INDEX>/_delete_by_query?wait_for_completion=false&conflicts=proceed
{ "query": { "term": { "category": "폐기" } } }

# 3-2. 또는 값을 고친다
POST <INDEX>/_update_by_query?wait_for_completion=false&conflicts=proceed
{
  "query":  { "term": { "category": "폐기" } },
  "script": { "source": "ctx._source.category = params.to", "params": { "to": "보관" } }
}

# 4. 진행 상황을 보고, 잘못됐으면 멈춘다
GET _tasks/<TASK_ID>
POST _tasks/<TASK_ID>/_cancel
```

- 멈춰도 이미 지우거나 고친 문서는 되돌아오지 않습니다. 운영 데이터라면 먼저 스냅샷을 만듭니다.
- `conflicts=proceed`는 작업 중에 다른 곳에서 바뀐 문서를 건너뛰고 계속합니다. 건너뛴 수는 결과의 `version_conflicts`에 나옵니다. 0이 아니면 1번부터 다시 합니다.
- 지운 직후에는 디스크가 줄지 않습니다. 삭제 표시만 해 두고 segment를 합칠 때 실제로 비웁니다. 인덱스 전체를 비우려면 인덱스를 지우고 새로 만드는 쪽이 빠릅니다.

</details>

<details className="command">
<summary>파일에 든 문서를 한꺼번에 넣기</summary>

bulk 파일은 한 줄에 JSON 하나씩, 동작과 문서를 번갈아 적습니다. **마지막 줄 끝에도 줄바꿈이 있어야 합니다.**

```bash
# 1. 파일을 만든다
cat > docs.ndjson <<'EOF'
{"index":{"_id":"HR-001#1"}}
{"doc_id":"HR-001","title":"연차 규정","category":"인사"}
{"index":{"_id":"HR-001#2"}}
{"doc_id":"HR-001","title":"연차 이월","category":"인사"}
EOF

# 2. 보낸다. -d는 줄바꿈을 지우므로 --data-binary를 쓴다
curl -s --cacert <CA_FILE> -u <USER> -H 'Content-Type: application/x-ndjson' \
  "$ES/<INDEX>/_bulk" --data-binary @docs.ndjson > result.json

# 3. 일부만 실패해도 HTTP 200이다. errors를 꼭 본다
jq '.errors' result.json
jq -c '.items[][] | select(.error) | {_id, status, reason: .error.reason}' result.json
```

`_id`를 직접 정해 두면 같은 파일을 다시 보내도 문서가 늘지 않고 덮어써집니다. `_id`를 빼면 보낼 때마다 새 문서가 생깁니다.

파일이 크면 나눠 보냅니다. 동작과 문서가 두 줄씩 짝이므로 줄 수는 짝수로 자릅니다.

```bash
split -l 2000 docs.ndjson part_
```

프로그램에서 넣는다면 Python의 `helpers.streaming_bulk`가 나누기와 재시도를 맡아 줍니다. 예시는 [쿼리 문법](./query.md#python에서-보내기)에 있습니다.

</details>

<details className="command">
<summary>클러스터가 yellow나 red일 때</summary>

yellow는 replica 일부가 없는 상태라 검색과 색인은 됩니다. red는 primary가 없는 <Term>shard</Term>가 있어 그 부분의 데이터를 쓸 수 없습니다.

```json
# 1. 할당되지 않은 shard가 몇 개인지
GET _cluster/health

# 2. 어느 인덱스가 문제인지
GET _cat/indices?v&health=red
GET _cat/indices?v&health=yellow

# 3. 어느 shard인지. UNASSIGNED가 위에 온다
GET _cat/shards?v&h=index,shard,prirep,state,node,unassigned.reason&s=state:desc

# 4. 왜 할당되지 않는지. 본문 없이 보내면 문제 shard 하나를 골라 설명한다
GET _cluster/allocation/explain
```

4번 응답은 `explanation`이 핵심입니다.

| 보이는 것 | 뜻 | 할 일 |
| --- | --- | --- |
| `same_shard` | 같은 shard의 사본이 이미 그 노드에 있음 | 노드를 늘리거나 개발용 1대라면 replica를 0으로 |
| `disk_threshold` | 노드의 디스크가 기준을 넘음 | 디스크 확보 |
| `max_retry` | 여러 번 실패해 재시도를 멈춤 | 원인을 고친 뒤 `POST _cluster/reroute?retry_failed=true` |
| `NODE_LEFT` | shard가 있던 노드가 빠짐 | 그 노드를 되살림 |

노드가 하나뿐인 개발 서버는 replica를 놓을 곳이 없어 늘 yellow입니다.

```json
PUT <INDEX>/_settings
{ "index": { "number_of_replicas": 0 } }
```

red일 때 인덱스를 지우고 다시 만드는 것은 마지막 방법입니다. 순서는 [장애 대응](../../elasticsearch/es-troubleshooting.md#red와-unassigned-shard)에 있습니다.

</details>

<details className="command">
<summary>색인이 갑자기 안 될 때</summary>

오류 문구로 갈립니다.

| 오류 문구 | 원인 | 할 일 |
| --- | --- | --- |
| `disk usage exceeded flood-stage watermark` | 디스크 95% 초과로 쓰기 차단 | 아래 순서로 디스크 확보 |
| `es_rejected_execution_exception` | 대기열이 가득 참 | 동시 요청과 bulk 크기를 줄이고 간격을 늘려 재시도 |
| `document_parsing_exception` | 값이 필드 타입과 안 맞음 | `reason`에 나온 필드의 값과 매핑 비교 |
| `strict_dynamic_mapping_exception` | 매핑에 없는 필드가 들어옴 | 매핑에 필드를 추가하거나 보내는 쪽에서 뺌 |
| `version_conflict_engine_exception` | 다른 요청이 먼저 고침 | 다시 읽고 재시도 |
| `Limit of total fields [1000] has been exceeded` | 필드가 너무 많이 늘어남 | 자유 형식 데이터는 `flattened` 타입으로 |
| `index_not_found_exception` | 인덱스나 alias 이름이 없음 | `GET _cat/aliases?v`로 이름 확인 |

디스크가 원인일 때의 순서입니다.

```json
# 1. 어느 노드가 찼는지
GET _cat/allocation?v&h=node,shards,disk.used,disk.avail,disk.percent

# 2. 무엇이 큰지
GET _cat/indices?v&s=store.size:desc&h=index,docs.count,docs.deleted,store.size

# 3. 필요 없는 것이 확실한 인덱스를 지운다
DELETE <INDEX>
```

사용률이 90% 아래로 내려오면 쓰기 차단은 저절로 풀립니다. 다시 차지 않게 하려면 [ILM](../../elasticsearch/lifecycle-snapshot.md)으로 오래된 로그 인덱스를 자동으로 지웁니다.

</details>

<details className="command">
<summary>검색이 느릴 때</summary>

클러스터 전체가 바쁜지, 특정 쿼리만 느린지 나눠 봅니다.

```json
# 1. 노드가 바쁜지, 검색이 대기하거나 거절되는지
GET _cat/nodes?v&h=name,cpu,heap.percent,load_1m
GET _cat/thread_pool/search?v&h=node_name,active,queue,rejected

# 2. 오래 걸리는 검색이 지금 돌고 있는지
GET _tasks?actions=*search&detailed=true

# 3. 필요하면 그 작업만 멈춘다
POST _tasks/<TASK_ID>/_cancel

# 4. 느린 쿼리에 profile을 켜 어디서 시간을 쓰는지 본다
GET <INDEX>/_search
{
  "profile": true,
  "query": { "match": { "body": "연차 이월" } }
}
```

| 흔한 원인 | 고치는 방법 |
| --- | --- |
| `*연차*`처럼 앞에 별표가 붙은 `wildcard` | `match`로 바꾸거나 `ngram` 분석기, `wildcard` 타입 필드 사용 |
| 깊은 `from` | `search_after`로 교체 |
| 거르기만 할 조건이 `must`에 있음 | `filter`로 옮김 |
| 큰 `size`와 불필요한 필드 | `size`를 줄이고 `_source`로 필요한 필드만 |
| 모든 결과를 정확히 셈 | `"track_total_hits": false` |

어떤 쿼리가 느린지 모르면 slow log를 켭니다. 기준을 넘은 검색이 노드의 로그 파일에 남습니다.

```json
PUT <INDEX>/_settings
{ "index.search.slowlog.threshold.query.warn": "1s" }
```

다 봤으면 값을 `null`로 보내 끕니다. slow log에는 검색어가 그대로 남으므로 개인정보가 들어올 수 있는 서비스라면 보관 기간을 정해 둡니다.

</details>
