---
title: 쿼리 문법
sidebar_position: 2
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

복사해서 값만 바꿔 쓰는 검색 쿼리 모음입니다. 누르면 설명과 예시가 펼쳐집니다. 예시는 사내 문서를 담은 `docs` 인덱스를 씁니다. `category`와 `doc_id`는 `keyword`, `title`과 `body`는 `text`, `updated_at`은 `date`, `view_count`는 `integer`, `embedding`은 `dense_vector` 필드입니다. 인덱스를 만드는 요청은 [자주 쓰는 명령어](./commands.md#인덱스)에 있습니다. 점수와 필터의 원리는 [검색 쿼리](../../elasticsearch/query-dsl.md)에서 설명합니다.

## 요청의 전체 모양

검색 요청은 `query` 하나에 필요한 항목을 더해 가는 구조입니다. 필요 없는 줄은 빼면 됩니다.

```json
GET docs/_search
{
  "query": { "match": { "body": "연차 이월" } },
  "_source": ["doc_id", "title"],
  "sort": [ { "updated_at": "desc" } ],
  "from": 0,
  "size": 10,
  "highlight": { "fields": { "body": {} } },
  "aggs": { "by_category": { "terms": { "field": "category" } } }
}
```

| 항목 | 하는 일 | SQL로 치면 |
| --- | --- | --- |
| `query` | 어떤 문서를 찾을지 | `WHERE` |
| `_source` | 어떤 필드를 받을지 | `SELECT` 뒤의 칸 |
| `sort` | 정렬. 없으면 점수 높은 순 | `ORDER BY` |
| `from`, `size` | 몇 번째부터 몇 건 | `OFFSET`, `LIMIT` |
| `highlight` | 맞은 단어에 표시하기 | 없음 |
| `aggs` | 묶어서 세기 | `GROUP BY` |

응답에서는 `hits.total.value`가 맞은 문서 수, `hits.hits[]._score`가 점수, `hits.hits[]._source`가 원문입니다. `hits.total.relation`이 `gte`면 실제로는 그보다 많다는 뜻입니다.

## SQL과 비교

필드 타입에 따라 쓰는 쿼리가 갈립니다. `text`는 단어로 잘려 저장되므로 `match`로, `keyword`·숫자·날짜는 값 그대로 저장되므로 `term`이나 `range`로 찾습니다.

| SQL | ES 쿼리 |
| --- | --- |
| `category = '인사'` | `{ "term": { "category": "인사" } }` |
| `category IN ('인사', '총무')` | `{ "terms": { "category": ["인사", "총무"] } }` |
| `category <> '인사'` | `bool`의 `must_not` 안에 `term` |
| `view_count BETWEEN 10 AND 20` | `{ "range": { "view_count": { "gte": 10, "lte": 20 } } }` |
| `category IS NOT NULL` | `{ "exists": { "field": "category" } }` |
| `category IS NULL` | `bool`의 `must_not` 안에 `exists` |
| `doc_id LIKE 'HR-%'` | `{ "prefix": { "doc_id": "HR-" } }` |
| `A AND B` | `bool`의 `must` 또는 `filter` |
| `A OR B` | `bool`의 `should` |

## 글에서 단어 찾기

<details className="command">
<summary>`match`: 단어로 찾기</summary>

검색어를 단어로 잘라 찾습니다. 기본은 하나라도 맞으면 결과에 들어오는 OR입니다. 많이 맞을수록 점수가 높습니다.

```json
# 기본: 연차 또는 이월
GET docs/_search
{ "query": { "match": { "body": "연차 이월" } } }

# 둘 다 있어야 함
GET docs/_search
{ "query": { "match": { "body": { "query": "연차 이월", "operator": "and" } } } }

# 셋 중 둘 이상
GET docs/_search
{ "query": { "match": { "body": { "query": "연차 이월 기준", "minimum_should_match": 2 } } } }
```

</details>

<details className="command">
<summary>`multi_match`: 여러 필드에서 찾기</summary>

같은 검색어를 여러 필드에서 찾습니다. `title^2`는 제목 점수에 2를 곱한다는 뜻입니다.

```json
GET docs/_search
{
  "query": {
    "multi_match": {
      "query": "연차 이월",
      "fields": ["title^2", "body"],
      "type": "best_fields",
      "tie_breaker": 0.3
    }
  }
}
```

| `type` | 점수 계산 | 쓰는 때 |
| --- | --- | --- |
| `best_fields` | 가장 높은 필드의 점수(기본) | 제목이나 본문 한쪽에 몰려 있는 글 |
| `most_fields` | 필드 점수를 더함 | 같은 글을 여러 분석기로 저장했을 때 |
| `cross_fields` | 여러 필드를 한 필드처럼 봄 | 성(姓)과 이름처럼 값이 나뉘어 있을 때 |
| `phrase` | 필드마다 `match_phrase` | 이어진 표현을 찾을 때 |

</details>

<details className="command">
<summary>`match_phrase`: 이어진 표현 찾기</summary>

단어가 적은 순서대로 붙어 있어야 맞습니다. `slop`은 사이에 끼어도 되는 간격입니다.

```json
GET docs/_search
{ "query": { "match_phrase": { "body": { "query": "연차 이월", "slop": 1 } } } }
```

</details>

<details className="command">
<summary>`match_phrase_prefix`: 입력 중인 검색어로 찾기</summary>

마지막 단어를 앞부분만 맞아도 되는 것으로 봅니다. 간단한 자동 완성에 씁니다. 사용자가 많으면 필드 타입을 `search_as_you_type`으로 두는 쪽이 빠릅니다.

```json
GET docs/_search
{ "size": 5, "_source": ["title"], "query": { "match_phrase_prefix": { "title": "연차 이" } } }
```

</details>

<details className="command">
<summary>`fuzziness`: 오타 허용하기</summary>

영문은 몇 글자 틀려도 찾게 할 수 있습니다. `AUTO`는 단어 길이에 따라 0~2글자까지 허용합니다. 한글은 짧은 단어에서 전혀 다른 말까지 맞을 수 있어 결과를 확인하고 씁니다.

```json
GET docs/_search
{ "query": { "match": { "title": { "query": "kuberntes", "fuzziness": "AUTO" } } } }
```

</details>

<details className="command">
<summary>`simple_query_string`: 검색창 문법 받기</summary>

사용자가 `+`, `-`, 큰따옴표를 직접 쓰게 합니다. 문법이 틀려도 오류를 내지 않아 검색창에 안전합니다. 비슷한 `query_string`은 틀리면 오류가 나므로 관리 도구에서만 씁니다.

```json
GET docs/_search
{
  "query": {
    "simple_query_string": {
      "query": "\"연차 이월\" +규정 -폐기",
      "fields": ["title", "body"],
      "default_operator": "and"
    }
  }
}
```

</details>

## 값으로 거르기

맞는지 아닌지만 따지는 조건입니다. 점수가 필요 없으므로 `bool`의 `filter` 안에 넣습니다.

<details className="command">
<summary>`term`, `terms`: 같은 값 찾기</summary>

값이 정확히 같아야 맞습니다. `text` 필드에 쓰면 대부분 0건이 나옵니다. 자동으로 만들어진 문자열 필드라면 `<FIELD>.keyword`로 찾습니다.

```json
GET docs/_search
{ "query": { "bool": { "filter": [ { "term": { "category": "인사" } } ] } } }

GET docs/_search
{ "query": { "bool": { "filter": [ { "terms": { "category": ["인사", "총무"] } } ] } } }
```

</details>

<details className="command">
<summary>`range`: 범위로 찾기</summary>

`gt`(초과), `gte`(이상), `lt`(미만), `lte`(이하)를 씁니다. 날짜에는 계산식을 쓸 수 있습니다.

```json
# 최근 7일
GET docs/_search
{ "query": { "bool": { "filter": [ { "range": { "updated_at": { "gte": "now-7d/d" } } } ] } } }

# 한국 시간으로 12월 한 달
GET docs/_search
{
  "query": { "bool": { "filter": [
    { "range": { "updated_at": { "gte": "2026-12-01", "lt": "2027-01-01", "time_zone": "+09:00" } } }
  ] } }
}
```

`now-7d/d`의 `/d`는 하루 단위로 내린다는 뜻입니다. ES는 날짜를 UTC로 다루므로 `time_zone`을 빼면 하루의 경계가 한국 시간 오전 9시가 됩니다. `now` 자체에는 `time_zone`이 적용되지 않지만 `/d`로 내리는 기준에는 적용됩니다.

</details>

<details className="command">
<summary>`exists`: 값이 있는지 보기</summary>

필드에 값이 있는 문서를 찾습니다. 비어 있는 문서를 찾으려면 `must_not`에 넣습니다.

```json
# embedding이 빠진 문서 찾기
GET docs/_search
{ "query": { "bool": { "must_not": [ { "exists": { "field": "embedding" } } ] } } }
```

</details>

<details className="command">
<summary>`prefix`, `wildcard`: 일부만 맞는 값 찾기</summary>

`keyword` 필드에서 앞부분이나 모양으로 찾습니다. `*`는 여러 글자, `?`는 한 글자입니다. `*연차*`처럼 별표로 시작하면 모든 값을 훑어 느립니다.

```json
GET docs/_search
{ "query": { "prefix": { "doc_id": "HR-2026-" } } }

GET docs/_search
{ "query": { "wildcard": { "doc_id": { "value": "HR-*-001", "case_insensitive": true } } } }
```

</details>

<details className="command">
<summary>`ids`: id로 찾기</summary>

문서 id 목록으로 찾습니다. 다른 조건과 함께 쓸 수 있습니다.

```json
GET docs/_search
{ "query": { "ids": { "values": ["<DOC_ID_1>", "<DOC_ID_2>"] } } }
```

</details>

<details className="command">
<summary>`nested`: 객체 배열 안에서 찾기</summary>

배열에 든 객체 하나가 조건을 **모두** 만족해야 할 때 씁니다. 필드 타입을 `nested`로 만들어 둬야 합니다. 일반 객체 배열은 필드별로 흩어져 저장되어, 서로 다른 객체의 값이 섞여 맞습니다.

```json
# 매핑: "approvers": { "type": "nested", "properties": { "name": {"type":"keyword"}, "status": {"type":"keyword"} } }
GET <INDEX>/_search
{
  "query": {
    "nested": {
      "path": "approvers",
      "query": { "bool": { "filter": [
        { "term": { "approvers.name": "<USER_NAME>" } },
        { "term": { "approvers.status": "승인" } }
      ] } }
    }
  }
}
```

</details>

## 조건 합치기

<details className="command">
<summary>`bool`: AND, OR, NOT</summary>

조건을 네 칸에 나눠 담습니다.

```json
GET docs/_search
{
  "query": {
    "bool": {
      "must":     [ { "match": { "body": "연차 이월" } } ],
      "filter":   [ { "term": { "category": "인사" } },
                    { "range": { "updated_at": { "gte": "now-3y/d" } } } ],
      "should":   [ { "match": { "title": "연차 이월" } } ],
      "must_not": [ { "term": { "doc_id": "HR-2019-OLD-001" } } ]
    }
  }
}
```

| 칸 | 뜻 | 점수 |
| --- | --- | --- |
| `must` | 꼭 맞아야 함 | 더함 |
| `filter` | 꼭 맞아야 함 | 안 더함 |
| `should` | 맞으면 점수를 더함 | 더함 |
| `must_not` | 맞으면 뺌 | 안 더함 |

</details>

<details className="command">
<summary>`(A 또는 B) 그리고 C` 만들기</summary>

`must`나 `filter`가 함께 있으면 `should`는 하나도 안 맞아도 됩니다. OR를 꼭 지켜야 하는 조건으로 쓰려면 `minimum_should_match`를 1로 적습니다.

```json
GET docs/_search
{
  "query": {
    "bool": {
      "filter": [ { "range": { "updated_at": { "gte": "now-1y/d" } } } ],
      "should": [
        { "term": { "category": "인사" } },
        { "match": { "title": "휴가" } }
      ],
      "minimum_should_match": 1
    }
  }
}
```

</details>

<details className="command">
<summary>`function_score`: 최신 문서 올리기</summary>

검색 점수에 날짜나 조회 수를 반영합니다. 아래는 고친 지 30일까지는 그대로 두고, 그 뒤 180일이 더 지나면 점수를 절반으로 낮춥니다.

```json
GET docs/_search
{
  "query": {
    "function_score": {
      "query": { "match": { "body": "연차 이월" } },
      "functions": [
        { "gauss": { "updated_at": { "origin": "now", "offset": "30d", "scale": "180d", "decay": 0.5 } } }
      ],
      "boost_mode": "multiply"
    }
  }
}
```

값을 정하는 법은 [점수와 랭킹 튜닝](../../elasticsearch/relevance-tuning.md#최신-문서-가산-function_score와-decay)에 있습니다.

</details>

## 결과 다듬기

<details className="command">
<summary>`_source`: 필요한 필드만 받기</summary>

본문이나 벡터처럼 큰 필드를 빼면 응답이 빨라집니다.

```json
GET docs/_search
{ "_source": ["doc_id", "title"], "query": { "match_all": {} } }

GET docs/_search
{ "_source": { "excludes": ["embedding", "body"] }, "query": { "match_all": {} } }
```

</details>

<details className="command">
<summary>`sort`: 정렬</summary>

`keyword`, 숫자, 날짜 필드로 정렬합니다. `text` 필드로는 정렬할 수 없어 `title.raw` 같은 `keyword` 하위 필드를 씁니다. 필드로 정렬하면 `_score`는 비어서 옵니다.

```json
GET docs/_search
{
  "query": { "match": { "body": "연차" } },
  "sort": [ "_score", { "updated_at": { "order": "desc", "missing": "_last" } }, { "doc_id": "asc" } ]
}
```

위처럼 `sort`에 `_score`를 넣으면 점수가 계산됩니다. 점수가 같으면 뒤의 기준을 씁니다.

</details>

<details className="command">
<summary>`from`, `size`: 앞쪽 페이지</summary>

`from`은 건너뛸 건수입니다. 3페이지를 10건씩 보려면 20입니다. `from + size`는 10,000을 넘을 수 없습니다.

```json
GET docs/_search
{ "from": 20, "size": 10, "query": { "match_all": {} } }
```

</details>

<details className="command">
<summary>`search_after`: 끝까지 넘기기</summary>

마지막으로 본 문서 다음부터 받습니다. 모두 내려받거나 깊은 페이지로 갈 때 씁니다. <Term k="point in time">PIT</Term>를 열어 두면 읽는 동안 색인이 돼도 순서가 흔들리지 않습니다.

```json
# 1. 지금 시점을 고정하고 응답의 id를 적어 둔다
POST docs/_pit?keep_alive=1m

# 2. 첫 묶음. 인덱스 이름은 적지 않는다
GET _search
{
  "size": 1000,
  "query": { "match_all": {} },
  "pit":  { "id": "<PIT_ID>", "keep_alive": "1m" },
  "sort": [ { "_shard_doc": "asc" } ],
  "track_total_hits": false
}

# 3. 마지막 문서의 sort 값을 넣어 다음 묶음. hits가 빌 때까지 되풀이한다
GET _search
{
  "size": 1000,
  "query": { "match_all": {} },
  "pit":  { "id": "<PIT_ID>", "keep_alive": "1m" },
  "sort": [ { "_shard_doc": "asc" } ],
  "track_total_hits": false,
  "search_after": [<LAST_SORT_VALUE>]
}

# 4. 다 읽었으면 닫는다
DELETE _pit
{ "id": "<PIT_ID>" }
```

PIT id는 응답마다 달라질 수 있으므로 다음 요청에는 방금 받은 `pit_id`를 씁니다.

</details>

<details className="command">
<summary>`highlight`: 맞은 단어 표시하기</summary>

본문에서 검색어가 나온 부분만 잘라 표시해 줍니다.

```json
GET docs/_search
{
  "query": { "match": { "body": "연차 이월" } },
  "highlight": {
    "pre_tags": ["<mark>"], "post_tags": ["</mark>"],
    "fields": { "body": { "fragment_size": 120, "number_of_fragments": 2 } }
  }
}
```

원문에 HTML이 들어 있을 수 있으면 `"encoder": "html"`을 더해 원문의 태그를 글자로 바꾼 뒤 화면에 넣습니다.

</details>

<details className="command">
<summary>`collapse`: 같은 문서의 조각 하나만 남기기</summary>

문서를 여러 조각으로 나눠 저장했을 때 `doc_id`마다 점수가 가장 높은 조각 하나만 보여 줍니다.

```json
GET docs/_search
{
  "query": { "match": { "body": "연차 이월" } },
  "collapse": {
    "field": "doc_id",
    "inner_hits": { "name": "chunks", "size": 3, "_source": ["title"] }
  }
}
```

`hits.total`은 합치기 전의 조각 수입니다. 문서 수가 필요하면 `doc_id`에 `cardinality` 집계를 함께 씁니다.

</details>

<details className="command">
<summary>`track_total_hits`: 전체 건수 세기</summary>

기본으로는 10,000건까지만 정확히 셉니다. `true`면 끝까지 세고 `false`면 세지 않아 빨라집니다.

```json
GET docs/_search
{ "track_total_hits": true, "size": 0, "query": { "term": { "category": "인사" } } }
```

</details>

## 묶어서 세기 (집계)

<Term k="aggregation">집계</Term>는 `aggs` 아래에 이름을 정하고 종류를 적습니다. 문서가 필요 없으면 `"size": 0`을 둡니다. `query`를 함께 적으면 맞는 문서만 셉니다.

<details className="command">
<summary>`terms`: 값별 개수</summary>

SQL의 `GROUP BY category`입니다. 개수가 많은 순으로 10개가 나오므로 더 필요하면 `size`를 늘립니다.

```json
GET docs/_search
{
  "size": 0,
  "aggs": { "by_category": { "terms": { "field": "category", "size": 50, "missing": "(없음)" } } }
}
```

</details>

<details className="command">
<summary>`date_histogram`: 날짜별 개수</summary>

하루, 한 주, 한 달 단위로 묶습니다. 빈 날도 0으로 나옵니다.

```json
GET docs/_search
{
  "size": 0,
  "query": { "range": { "updated_at": { "gte": "now-30d/d" } } },
  "aggs": {
    "per_day": {
      "date_histogram": {
        "field": "updated_at", "calendar_interval": "day",
        "time_zone": "Asia/Seoul", "format": "yyyy-MM-dd"
      }
    }
  }
}
```

</details>

<details className="command">
<summary>`stats`, `percentiles`, `cardinality`: 통계와 고유 개수</summary>

`stats`는 개수, 최소, 최대, 평균, 합을 한 번에 줍니다. `percentiles`는 p95 같은 값을, `cardinality`는 서로 다른 값의 수를 근삿값으로 줍니다.

```json
GET docs/_search
{
  "size": 0,
  "aggs": {
    "views":     { "stats": { "field": "view_count" } },
    "views_pct": { "percentiles": { "field": "view_count", "percents": [50, 95, 99] } },
    "doc_count_unique": { "cardinality": { "field": "doc_id" } }
  }
}
```

</details>

<details className="command">
<summary>집계 안에 집계: 묶음마다 통계 내기</summary>

집계 안에 `aggs`를 또 적으면 묶음마다 계산합니다. `top_hits`는 묶음마다 대표 문서를 보여 줍니다.

```json
GET docs/_search
{
  "size": 0,
  "aggs": {
    "by_category": {
      "terms": { "field": "category", "order": { "avg_views": "desc" } },
      "aggs": {
        "avg_views": { "avg": { "field": "view_count" } },
        "latest":    { "top_hits": { "size": 1, "sort": [ { "updated_at": "desc" } ], "_source": ["title"] } }
      }
    }
  }
}
```

</details>

<details className="command">
<summary>`composite`: 모든 값을 끝까지 훑기</summary>

값의 종류가 수만 개라 `terms`로 다 받기 어려울 때 나눠 받습니다. 응답의 `after_key`를 다음 요청의 `after`에 넣습니다.

```json
GET docs/_search
{
  "size": 0,
  "aggs": {
    "all_docs": {
      "composite": {
        "size": 1000,
        "sources": [ { "doc": { "terms": { "field": "doc_id" } } } ],
        "after": { "doc": "<LAST_KEY>" }
      }
    }
  }
}
```

첫 요청에서는 `after`를 뺍니다.

</details>

## 벡터 검색

<details className="command">
<summary>`knn`: 뜻이 비슷한 문서 찾기</summary>

질문을 색인할 때와 **같은 임베딩 모델**로 바꾼 벡터를 보냅니다. `k`는 찾을 개수, `num_candidates`는 shard마다 살펴볼 후보 수입니다. 후보를 늘리면 정확해지고 느려집니다.

```json
GET docs/_search
{
  "size": 10,
  "_source": ["doc_id", "title"],
  "knn": {
    "field": "embedding",
    "query_vector": [0.013, -0.072, 0.051],
    "k": 10,
    "num_candidates": 100,
    "filter": { "term": { "category": "인사" } }
  }
}
```

예시의 벡터는 줄여 적은 것이고 실제로는 매핑의 `dims`와 길이가 같아야 합니다. 거를 조건은 `knn` 안의 `filter`에 둡니다. `post_filter`에 두면 찾은 뒤에 걸러 결과가 `k`개보다 적어집니다.

</details>

<details className="command">
<summary>`query`와 `knn` 함께 쓰기</summary>

키워드 점수와 벡터 점수를 더합니다. 두 점수의 범위가 달라 `boost`로 맞춥니다. 조건은 양쪽에 똑같이 적습니다. 한쪽만 적으면 걸러야 할 문서가 다른 쪽에서 들어옵니다.

```json
GET docs/_search
{
  "size": 10,
  "query": {
    "bool": {
      "must":   [ { "multi_match": { "query": "연차 이월", "fields": ["title^2", "body"] } } ],
      "filter": [ { "term": { "category": "인사" } } ],
      "boost": 0.1
    }
  },
  "knn": {
    "field": "embedding",
    "query_vector": [0.013, -0.072, 0.051],
    "k": 10,
    "num_candidates": 100,
    "filter": { "term": { "category": "인사" } },
    "boost": 0.9
  }
}
```

점수 대신 순위로 합치는 `rrf`와 라이선스 조건은 [하이브리드 요청](../../elasticsearch/query-dsl.md#agent-api가-보내는-하이브리드-요청)에 있습니다.

</details>

## 스크립트 (Painless)

문서를 고치거나 점수를 계산할 때 ES 안에서 실행하는 짧은 코드입니다. 바뀌는 값은 코드에 직접 적지 말고 `params`로 넘깁니다. 코드가 같으면 한 번만 컴파일합니다.

<details className="command">
<summary>문서 값 바꾸기</summary>

`ctx._source`가 문서 원문입니다. `_update`, `_update_by_query`, `_reindex`에서 같은 문법을 씁니다.

```text
// 값 바꾸기
ctx._source.category = params.to

// 필드 지우기
ctx._source.remove('old_field')

// 필드 이름 바꾸기
ctx._source.new_name = ctx._source.remove('old_name')

// 배열에 없을 때만 넣기
if (ctx._source.tags == null) { ctx._source.tags = [] }
if (!ctx._source.tags.contains(params.tag)) { ctx._source.tags.add(params.tag) }

// 조건에 맞는 문서는 고치지 않고 건너뛰기
if (ctx._source.view_count > 0) { ctx.op = 'noop' }
```

요청에는 `"script": { "source": "...", "params": { ... } }`로 넣습니다. Dev Tools에서는 여러 줄 코드를 `"""`로 감쌀 수 있습니다.

</details>

<details className="command">
<summary>여러 줄 스크립트를 요청에 넣기</summary>

세 겹 큰따옴표는 Dev Tools에서만 됩니다. curl로 보낼 때는 한 줄로 적습니다.

```json
POST docs/_update_by_query?conflicts=proceed
{
  "query": { "exists": { "field": "old_name" } },
  "script": {
    "source": """
      ctx._source.new_name = ctx._source.remove('old_name');
    """
  }
}
```

</details>

## ES|QL

여러 단계를 `|`로 이어 적는 쿼리 언어입니다. SQL처럼 표로 답하므로 로그 분석과 집계에 편합니다. Kibana의 Discover에서도 쓸 수 있습니다.

<details className="command">
<summary>기본 모양</summary>

`_query`에 문자열로 보냅니다. `format=txt`를 주면 표로 나옵니다. `LIMIT`를 빼면 1,000줄까지만 나옵니다.

```json
POST _query?format=txt
{
  "query": """
    FROM docs
    | WHERE category == "인사" AND updated_at >= NOW() - 30 days
    | KEEP doc_id, title, updated_at
    | SORT updated_at DESC
    | LIMIT 20
  """
}
```

</details>

<details className="command">
<summary>묶어서 세기</summary>

`STATS ... BY`가 SQL의 `GROUP BY`입니다. `EVAL`은 새 칸을 계산합니다.

```text
FROM docs
| STATS chunks = COUNT(*), docs = COUNT_DISTINCT(doc_id), views = AVG(view_count) BY category
| EVAL chunks_per_doc = ROUND(chunks / docs::double, 1)
| SORT chunks DESC
```

정수끼리 나누면 소수점이 버려지므로 `::double`로 바꿔 나눕니다.

</details>

<details className="command">
<summary>글에서 단어 찾기, 날짜로 묶기, 글자 뽑기</summary>

`text` 필드의 단어 검색에는 `MATCH`를 씁니다. `==`로 비교하면 글 전체가 같아야 맞습니다.

```text
// 단어 검색: 점수 높은 순
FROM docs METADATA _score
| WHERE MATCH(body, "연차 이월")
| KEEP title, _score
| SORT _score DESC
| LIMIT 10

// 날짜별 개수
FROM docs
| STATS cnt = COUNT(*) BY day = DATE_TRUNC(1 day, updated_at)
| SORT day

// 문자열에서 값 뽑기: HR-2026-001 → HR, 2026, 001
FROM docs
| DISSECT doc_id "%{dept}-%{year}-%{no}"
| STATS cnt = COUNT(*) BY dept, year
```

</details>

## Kibana 검색창 (KQL)

Discover와 대시보드의 검색창에서 쓰는 짧은 문법입니다. 거르기만 하고 정렬이나 집계는 하지 못합니다.

| 찾을 것 | KQL |
| --- | --- |
| 값이 같음 | `category: "인사"` |
| 여러 값 중 하나 | `category: ("인사" or "총무")` |
| 그리고, 또는, 아님 | `category: "인사" and not doc_id: "HR-001"` |
| 범위 | `view_count >= 10` |
| 최근 7일 | `updated_at >= "now-7d"` |
| 값이 있음 | `category: *` |
| 앞부분이 같음 | `doc_id: HR-2026*` |

`and`가 `or`보다 먼저 묶이므로 섞어 쓸 때는 괄호를 칩니다.

## Python에서 보내기

`elasticsearch` 패키지를 씁니다. 패키지의 큰 버전을 서버와 맞춥니다. 서버가 9.x면 `pip install "elasticsearch>=9,<10"`입니다.

<details className="command">
<summary>접속하고 검색하기</summary>

위 JSON의 바깥 항목(`query`, `size`, `aggs`)이 그대로 인자 이름이 됩니다. `_source`는 `source`로, `from`은 `from_`으로 적습니다.

```python
import os
from elasticsearch import Elasticsearch

es = Elasticsearch(
    os.environ["ES_URL"],
    api_key=os.environ["ES_API_KEY"],
    ca_certs=os.environ["ES_CA_FILE"],
    request_timeout=10,
)

resp = es.search(
    index="docs",
    size=10,
    source=["doc_id", "title"],
    query={"bool": {
        "must": [{"match": {"body": question}}],
        "filter": [{"term": {"category": "인사"}}],
    }},
)
for hit in resp["hits"]["hits"]:
    print(hit["_score"], hit["_source"]["title"])
```

사용자 입력은 문자열을 이어 붙여 JSON을 만들지 말고 위처럼 딕셔너리 값으로 넣습니다.

</details>

<details className="command">
<summary>많은 문서 넣기</summary>

`streaming_bulk`가 나눠 보내고 429로 거절된 항목을 다시 보냅니다. 실패한 항목은 직접 기록해야 합니다.

```python
from elasticsearch import helpers

def actions(chunks):
    for c in chunks:
        yield {"_op_type": "index", "_index": "docs", "_id": c["chunk_id"], "_source": c}

for ok, item in helpers.streaming_bulk(
    es, actions(chunks), chunk_size=500, max_retries=5, raise_on_error=False
):
    if not ok:
        print("실패:", item)
```

</details>

<details className="command">
<summary>모든 문서 꺼내기</summary>

`helpers.scan`이 끝까지 나눠 읽어 줍니다. 순서는 보장하지 않습니다.

```python
for hit in helpers.scan(es, index="docs", query={"query": {"term": {"category": "인사"}}}, size=1000):
    print(hit["_id"], hit["_source"]["title"])
```

</details>
