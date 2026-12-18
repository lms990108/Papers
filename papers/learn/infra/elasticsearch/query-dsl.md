---
title: 검색 쿼리 (Query DSL)
sidebar_position: 3
sidebar_custom_props:
  short: Query DSL
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import QueryDslFilterShould from '@site/src/components/viz/infra/es/QueryDslFilterShould';
import QueryDslDeepPaging from '@site/src/components/viz/infra/es/QueryDslDeepPaging';
import Term from '@site/src/components/Term';

<Term>Query DSL</Term>은 Elasticsearch에 검색 조건을 JSON으로 적어 보내는 형식입니다. "이 단어가 들어간 청크"를 찾는 조건과 "이 카테고리에 속한 청크"만 남기는 조건을 함께 적고 점수 순서, 페이지, 하이라이트, 집계까지 요청 하나에 담습니다. 사내 문서 검색 시스템에서는 `agent-api`가 질문을 받을 때마다 이 JSON을 만들어 alias `docs`로 보냅니다. 키워드 쪽은 BM25로, 의미 쪽은 kNN으로 찾아 상위 청크 10개를 LLM에 넘깁니다.

필드 타입(`text`, `keyword`)과 분석기는 [매핑과 분석기](./mapping-analyzer.md)에서, 요청이 shard로 퍼졌다 모이는 과정은 [클러스터 구조](./architecture.md#검색-요청-하나가-퍼졌다-모이는-흐름)에서 다뤘습니다. 이 페이지는 그 위에서 쿼리를 짜는 법을 봅니다. 이런 상황에서 쓰입니다.

- **카테고리 필터를 붙였더니 엉뚱한 청크가 LLM에 들어감**: 질문과 관련 없는 청크가 점수 0으로 따라옵니다.
- **조건 하나만 바꿨는데 순위가 달라짐**: 예/아니오로 거르려던 조건이 점수에 섞였습니다.
- **관리 화면에서 페이지를 넘기다 `Result window is too large` 오류**: `from + size`가 10,000을 넘었습니다.
- **카테고리별 청크 수를 세야 함**: 데이터 점검이나 검색 화면의 분류 목록에 집계를 씁니다.
- **BM25와 kNN을 한 요청으로 섞어야 함**: 점수 범위가 달라 섞는 방식을 정해야 합니다.

## 문제점

`agent-api`의 첫 버전은 키워드 검색만 했습니다. 질문 "연차 이월 기준"을 제목과 본문에서 찾는 `should` 두 개를 `bool`로 묶었고 결과는 37건이었습니다. 그 뒤 "인사 카테고리 문서만 봐 달라"는 요구가 들어와 `filter`에 카테고리 조건 하나를 더했습니다.

```json
"query": {
  "bool": {
    "should": [
      { "match": { "title": "연차 이월 기준" } },
      { "match": { "body":  "연차 이월 기준" } }
    ],
    "filter": [ { "term": { "category": "인사" } } ]
  }
}
```

결과 수가 줄어들 줄 알았는데 오히려 크게 늘었고 상위 10개 안에 질문과 상관없는 청크가 섞여 LLM에 들어갔습니다.

<QueryDslFilterShould />

원인은 `minimum_should_match`의 기본값입니다. `bool`에 `should`만 있으면 그중 적어도 하나는 맞아야 합니다(기본 1). 그런데 `must`나 `filter`가 하나라도 있으면 기본값이 0으로 바뀌어 `should`가 하나도 안 맞아도 됩니다. 이때 `should`는 "맞으면 점수를 더해 주는" 가산점이 될 뿐입니다. 그래서 인사 카테고리 청크 전체가 결과가 되고 `hits.total`은 기본 상한인 10,000에서 세기를 멈춰 "10,000건 이상"으로 나옵니다. 인사 카테고리에서 실제로 단어가 맞는 청크는 6개뿐이라, 나머지 4자리는 점수 0인 청크로 채워졌습니다.

고치는 방법은 둘 중 하나입니다. `"minimum_should_match": 1`을 명시하거나, 반드시 맞아야 하는 텍스트 조건을 `must`로 옮깁니다. 이 일은 쿼리의 각 조건이 "점수를 매기는 조건"인지 "거르기만 하는 조건"인지를 구분하지 않아서 생겼습니다. 이 구분부터 봅니다.

## query context와 filter context

Query DSL의 조건은 두 문맥 중 하나에서 실행됩니다.

- **query context**: "이 청크가 질의와 얼마나 잘 맞는가"를 묻고 점수(`_score`)를 계산합니다. `bool`의 `must`, `should` 안, 그리고 최상위 `query`가 여기에 해당합니다.
- **filter context**: "맞는가, 안 맞는가"만 묻고 점수를 계산하지 않습니다. `bool`의 `filter`, `must_not` 안, `constant_score`의 `filter`가 여기에 해당합니다.

filter context는 두 가지가 다릅니다.

**점수에 영향을 주지 않습니다.** 카테고리 조건을 `must`에 두면 카테고리가 맞을 때마다 점수가 더해집니다. 본문 BM25 점수가 7.2인 청크 A와 6.8인 청크 B가 있고 카테고리 `term`이 두 청크에 같은 1.9를 준다고 합시다(설명용 값). 순서는 9.1과 8.7로 그대로지만 점수 자체가 부풀어서 뒤에서 볼 kNN 점수와 섞을 때 BM25 쪽 무게가 커집니다. 카테고리를 `text`로 둔 PoC 인덱스처럼 필드 길이에 따라 카테고리 점수가 청크마다 다르면 순서까지 바뀝니다. 거르기만 할 조건은 `filter`에 둡니다.

**결과를 캐시할 수 있습니다.** 점수가 없으니 "이 segment에서 이 조건에 맞는 청크 목록"을 비트 집합으로 저장해 두었다가 다음 요청에 다시 씁니다. 노드마다 query cache가 하나 있고 기본으로 heap의 10%까지 씁니다. 모든 filter가 캐시되지는 않습니다. 공식 문서 기준으로 청크가 10,000개 이상이면서 shard 전체의 3% 이상을 가진 segment만 캐시하고 자주 쓰이는 조건만 골라 담습니다. `term` 하나처럼 원래 싼 조건은 캐시하지 않습니다. `range`나 여러 조건을 묶은 `bool`처럼 다시 계산하기 아까운 조건이 이득을 봅니다.

점수 없이 거르기만 하는 검색이라면 `constant_score`로 감싸 모든 결과에 같은 점수를 줄 수도 있습니다.

## bool 쿼리

<Term>bool query</Term>는 여러 조건을 네 칸에 나눠 담습니다.

| 칸 | 뜻 | 점수 | 캐시 |
| --- | --- | --- | --- |
| `must` | 반드시 맞아야 함(AND) | 더함 | 안 함 |
| `should` | 맞으면 좋음(OR) | 더함 | 안 함 |
| `filter` | 반드시 맞아야 함(AND) | 무시 | 할 수 있음 |
| `must_not` | 맞으면 제외 | 무시 | 할 수 있음 |

청크의 최종 점수는 맞은 `must`와 `should` 조건의 점수를 더한 값입니다. 많이 맞을수록 점수가 높습니다.

`minimum_should_match`는 `should` 중 몇 개가 맞아야 하는지 정합니다.

| bool 구성 | 기본값 | 결과 |
| --- | --- | --- |
| `should`만 | 1 | 하나 이상 맞아야 결과 |
| `must`나 `filter`가 있음 | 0 | `should`는 가산점일 뿐 |

숫자 대신 비율도 됩니다. `should`가 3개이고 `"75%"`면 3 × 0.75 = 2.25에서 소수점을 버린 2개가 맞아야 합니다. `"-1"`은 "하나 빼고 모두"라는 뜻입니다.

`must`, `filter`, `should`를 함께 쓰는 전형적인 모양입니다.

```json
"query": {
  "bool": {
    "must":   [ { "match": { "body": "연차 이월 기준" } } ],
    "should": [ { "match": { "title": "연차 이월 기준" } } ],
    "filter": [
      { "term":  { "category": "인사" } },
      { "range": { "updated_at": { "gte": "now-3y/d" } } }
    ],
    "must_not": [ { "term": { "doc_id": "HR-2019-OLD-001" } } ]
  }
}
```

본문에 단어가 맞아야 하고(`must`), 제목에도 맞으면 위로 올리고(`should`), 인사 카테고리이면서 최근 3년 안에 고친 청크만 남기고(`filter`), 폐기된 문서 하나는 뺍니다(`must_not`). `now-3y/d`는 "지금부터 3년 전, 날짜 단위로 내림"입니다. 날짜 단위로 내려 두면 하루 동안 같은 값이 되어 캐시에 다시 쓰일 수 있습니다.

## 자주 쓰는 쿼리

### match와 multi_match

`match`는 검색어를 필드의 검색 분석기로 잘라 token마다 찾습니다. 기본은 token 중 하나라도 맞으면 결과가 되는 OR입니다. "연차 이월 기준"은 `연차`, `이월`, `기준` 세 token이 되고 "기준"만 든 청크도 결과에 들어옵니다. 점수는 낮겠지만 결과 수가 늘어납니다. 더 좁히려면 이렇게 씁니다.

```json
{ "match": { "body": { "query": "연차 이월 기준", "operator": "and" } } }
{ "match": { "body": { "query": "연차 이월 기준", "minimum_should_match": "2" } } }
```

첫째는 세 token이 모두 있어야 하고 둘째는 셋 중 둘 이상이면 됩니다. RAG에서는 질문이 길어 `and`가 지나치게 좁으므로 둘째 방식을 많이 씁니다. "연차 휴가"처럼 단어가 붙어 나와야 하면 `match_phrase`를 씁니다. 분석기가 남긴 위치 번호로 순서와 간격을 비교합니다.

`multi_match`는 같은 검색어를 여러 필드에 던집니다. `^2`는 그 필드 점수에 2를 곱하는 boost입니다.

```json
{ "multi_match": { "query": "연차 이월 기준", "fields": ["title^2", "body"], "tie_breaker": 0.3 } }
```

기본 type인 `best_fields`는 필드마다 점수를 구한 뒤 가장 높은 필드 하나의 점수를 씁니다. 제목 점수 4.0, 본문 점수 6.0인 청크라면 제목은 boost로 8.0이 되어 8.0을 씁니다. `tie_breaker`를 주면 나머지 필드 점수에 그 비율을 곱해 더합니다. 0.3이면 8.0 + 0.3 × 6.0 = 9.8입니다. 제목과 본문에 모두 맞은 청크가 한쪽에만 맞은 청크보다 조금 위로 올라갑니다. 다른 type(`most_fields`, `cross_fields`, `phrase`)과 점수 튜닝은 [점수와 랭킹 튜닝](./relevance-tuning.md)에서 다룹니다.

### term, terms, range

`term`은 검색어를 자르지 않고 그대로 찾습니다. `keyword`, 숫자, 날짜 필드에 씁니다. `text` 필드에 쓰면 색인된 token과 모양이 달라 대부분 0건이 됩니다([매핑과 분석기](./mapping-analyzer.md#text와-keyword)).

```json
{ "term":  { "doc_id": "HR-2024-017" } }
{ "terms": { "category": ["인사", "복리후생"] } }
{ "range": { "updated_at": { "gte": "2026-01-01", "lt": "2027-01-01" } } }
{ "range": { "version":    { "gte": 9 } } }
```

`terms`는 값 중 하나라도 맞으면 됩니다(OR). `range`는 `gt`, `gte`, `lt`, `lte`를 씁니다. 날짜 필드에는 `now-30d/d` 같은 날짜 계산식을 쓸 수 있습니다. 이 셋은 거르는 용도이므로 거의 언제나 `filter` 안에 둡니다.

## 하이라이트

검색어가 청크의 어디에 맞았는지 보여 주는 조각을 받습니다. `agent-api`가 답변 아래에 근거 문장을 보여 줄 때 씁니다. LLM에는 청크 전체를 넘기고 사람에게는 하이라이트 조각만 보여 주는 식입니다.

```json
"highlight": {
  "pre_tags": ["[["], "post_tags": ["]]"],
  "fields": { "body": { "fragment_size": 120, "number_of_fragments": 2 } }
}
```

```json
"highlight": {
  "body": [ "... 미사용 [[연차]]는 다음 해로 [[이월]]할 수 없으며 ...",
            "... [[이월]] [[기준]]은 회계연도를 따른다 ..." ]
}
```

기본 하이라이터는 `unified`이고 기본 태그는 `<em>`과 `</em>`입니다. 화면에서 HTML로 그대로 넣을 생각이 없다면 위처럼 다른 표시를 주는 편이 안전합니다. `fragment_size`는 조각 하나의 글자 수(기본 100), `number_of_fragments`는 조각 수(기본 5)입니다. 하이라이트는 fetch 단계에서 뽑힌 청크에 대해서만 만듭니다.

하이라이트는 키워드 쪽 조건의 token으로 만듭니다. 그래서 kNN으로만 찾은 청크에는 하이라이트가 비어 있을 수 있습니다. 뒤의 하이브리드 요청에서도 마찬가지입니다.

## 페이지네이션

`from`과 `size`로 페이지를 넘깁니다. `from: 20, size: 10`이면 21번째부터 10개입니다. 쉬운 방법이지만 뒤로 갈수록 비쌉니다. 각 shard가 앞 페이지까지 포함해 `from + size`개를 보내야 하기 때문입니다.

<QueryDslDeepPaging />

`docs-v1`은 primary shard가 3개입니다. 그림 왼쪽처럼 `from: 5000, size: 10`을 보내면 각 shard가 상위 5,010개씩 보내고 coordinating node는 15,030쌍을 정렬해서 10개만 씁니다. 첫 페이지라면 30쌍이면 됐을 일입니다. 이 비용을 막으려고 `from + size`는 기본 10,000(`index.max_result_window`)을 넘을 수 없고 넘으면 이런 오류가 납니다.

```text
Result window is too large, from + size must be less than or equal to: [10000] but was [10010].
```

상한을 올리는 대신 <Term>search_after</Term>를 씁니다. 정렬 기준이 있는 목록에서 "마지막으로 본 값 다음부터"를 요청하는 방식이라 각 shard가 늘 `size`개만 보내면 됩니다. 그림 오른쪽이 이 경우입니다. 페이지를 넘기는 동안 색인이 계속되면 순서가 흔들리므로 <Term>point in time</Term>(PIT)을 열어 그 시점의 데이터로 고정합니다.

관리 화면에서 인사 카테고리 청크를 최근 수정순으로 전부 훑는 예입니다.

```text
POST docs/_pit?keep_alive=1m                      → { "id": "46To...AA==" }

GET _search
{
  "size": 100,
  "query": { "bool": { "filter": [ { "term": { "category": "인사" } } ] } },
  "pit":   { "id": "46To...AA==", "keep_alive": "1m" },
  "sort":  [ { "updated_at": "desc" } ],
  "track_total_hits": false
}
→ 마지막 결과의 "sort": [ 1797465600000, 48213 ]

GET _search
{ ...같은 요청..., "pit": { "id": "<응답에 온 최신 PIT ID>", "keep_alive": "1m" },
  "search_after": [ 1797465600000, 48213 ] }

DELETE _pit { "id": "<PIT ID>" }                  # 다 읽으면 닫음
```

- PIT를 쓴 요청에는 인덱스 이름을 적지 않습니다(`GET _search`). 어느 인덱스인지는 PIT ID가 압니다.
- `sort`에 `updated_at`만 적었지만 응답의 sort 값은 두 개입니다. PIT 검색은 같은 시각의 청크를 구별하려고 `_shard_doc`을 마지막 정렬 기준으로 몰래 붙입니다. 그 값을 그대로 `search_after`에 넘기면 됩니다.
- `keep_alive`는 다음 요청까지 PIT를 살려 둘 시간입니다. 요청마다 연장됩니다. PIT가 살아 있는 동안 옛 segment를 지우지 못하므로 다 쓰면 닫습니다.
- 예전에 쓰던 scroll API는 공식 문서가 더 이상 깊은 페이지용으로 권하지 않습니다.

`agent-api`처럼 상위 10개만 쓰는 검색에는 페이지네이션이 필요 없습니다. 깊은 페이지는 관리 화면, 데이터 점검, 재처리 배치에서 생깁니다.

## 집계 맛보기

<Term k="aggregation">집계</Term>(aggregation)는 결과 청크를 묶어 개수나 통계를 셉니다. 검색 결과 대신 숫자만 필요하면 `"size": 0`으로 청크는 받지 않습니다. 최근 30일 동안 고쳐진 청크를 카테고리별, 주별로 세 봅니다.

```json
GET docs/_search
{
  "size": 0,
  "query": { "range": { "updated_at": { "gte": "now-30d/d" } } },
  "aggs": {
    "by_category": { "terms": { "field": "category", "size": 20 } },
    "docs":        { "cardinality": { "field": "doc_id" } },
    "per_week":    { "date_histogram": { "field": "updated_at", "calendar_interval": "week" } }
  }
}
```

```json
"aggregations": {
  "by_category": { "doc_count_error_upper_bound": 0, "sum_other_doc_count": 0,
                   "buckets": [ { "key": "인사", "doc_count": 4210 },
                                { "key": "총무", "doc_count": 2875 } ] },
  "docs":        { "value": 1532 },
  ...
}
```

(숫자는 설명용입니다.) 읽을 때 두 가지를 조심합니다.

- **`doc_count`는 문서가 아니라 청크 수입니다.** ES 입장에서 문서는 청크 하나입니다. 원래 문서 수를 세려면 `doc_id`의 `cardinality`를 봅니다. 위 예에서 청크 7,085개는 원래 문서 1,532건입니다. `cardinality`는 정확한 값이 아니라 근사값이지만 이 규모에서는 오차가 거의 없습니다.
- **`terms`의 개수는 shard마다 센 뒤 합친 값입니다.** shard마다 상위 몇 개 값만 보내므로 값의 종류가 많으면 개수가 조금 틀릴 수 있습니다. 그 최대 오차가 `doc_count_error_upper_bound`입니다. 카테고리가 수십 개뿐이면 0으로 나옵니다.

`terms` 기본 `size`는 10이라 카테고리가 더 많으면 `size`를 늘립니다. 집계는 `keyword`, 숫자, 날짜 필드에만 씁니다.

## agent-api가 보내는 하이브리드 요청

`agent-api`는 질문마다 이 요청을 보냅니다. 키워드 쪽 `query`와 의미 쪽 `knn`을 함께 담습니다.

```json
GET docs/_search
{
  "size": 10,
  "_source": ["doc_id", "chunk_id", "title", "body", "updated_at"],
  "query": {
    "bool": {
      "must":   [ { "multi_match": { "query": "연차 이월 기준", "fields": ["title^2", "body"] } } ],
      "filter": [ { "terms": { "category": ["인사", "복리후생"] } },
                  { "range": { "updated_at": { "gte": "now-3y/d" } } } ],
      "boost": 0.3
    }
  },
  "knn": {
    "field": "embedding",
    "query_vector": [0.013, -0.072, 0.051],
    "k": 10,
    "num_candidates": 100,
    "filter": [ { "terms": { "category": ["인사", "복리후생"] } },
                { "range": { "updated_at": { "gte": "now-3y/d" } } } ],
    "boost": 0.7
  },
  "highlight": { "fields": { "body": { "number_of_fragments": 2 } } }
}
```

(`query_vector`는 실제로는 1024개 값이고 여기서는 줄였습니다.) 눈여겨볼 곳이 세 군데 있습니다.

**같은 filter를 두 번 적습니다.** `query`와 `knn`은 OR로 합쳐집니다. `query`의 `filter`는 키워드 쪽 결과만 거르고 `knn` 쪽 결과는 거르지 않습니다. `knn`에 `filter`를 빼먹으면 총무 카테고리 청크가 kNN으로 들어와 LLM에 넘어갑니다. `knn`의 `filter`는 근사 검색 중에 적용되므로 거른 뒤에도 `k`개를 채웁니다. 키워드 쪽 텍스트 조건을 `must`에 둔 것도 앞의 문제점 절과 같은 이유입니다. `should`로 두면 기본값 0 때문에 필터를 통과한 모든 청크가 키워드 쪽 결과가 됩니다.

**점수는 boost를 곱해 더합니다.** 공식 문서 기준으로 청크 점수는 `0.3 × 키워드 점수 + 0.7 × kNN 점수`이고 한쪽에만 나온 청크는 다른 쪽 점수가 0입니다. 문제는 범위입니다. BM25 점수는 0에서 십여 점까지 나오고 cosine 유사도의 kNN 점수는 0에서 1 사이입니다(설명용 값으로 계산합니다).

```text
청크 A: BM25 12.0, kNN 0.91  →  0.3 × 12.0 + 0.7 × 0.91 = 3.60 + 0.64 = 4.24
청크 B: BM25 없음, kNN 0.95  →  0.3 × 0    + 0.7 × 0.95 = 0.67
청크 C: BM25 2.0,  kNN 없음  →  0.3 × 2.0  + 0          = 0.60
```

0.7을 준 kNN 쪽이 사실상 힘을 쓰지 못합니다. 의미상 가장 가까운 B가 키워드가 조금 맞은 C와 비슷한 자리에 놓입니다. BM25 점수 범위가 질문마다 달라서 boost를 고정값으로 맞춰 두기도 어렵습니다.

**그래서 순위로 합치는 RRF를 씁니다.** 점수 대신 각 쪽의 순위로 합치면 범위 문제가 사라집니다. Elasticsearch 9.x에서는 `retriever`로 적습니다.

```json
GET docs/_search
{
  "size": 10,
  "retriever": {
    "rrf": {
      "retrievers": [
        { "standard": { "query": { "bool": {
            "must":   [ { "multi_match": { "query": "연차 이월 기준", "fields": ["title^2", "body"] } } ],
            "filter": [ { "terms": { "category": ["인사", "복리후생"] } } ] } } } },
        { "knn": { "field": "embedding", "query_vector": [0.013, -0.072, 0.051],
                   "k": 50, "num_candidates": 200,
                   "filter": [ { "terms": { "category": ["인사", "복리후생"] } } ] } }
      ],
      "rank_window_size": 50,
      "rank_constant": 60
    }
  }
}
```

각 쪽에서 상위 50개(`rank_window_size`)를 받아 순위로 합친 뒤 10개를 돌려줍니다. RRF 식과 가중치, 다른 제품과의 비교는 [필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md)에 있습니다. RRF와 linear retriever는 라이선스 확인이 필요합니다. Elastic 포럼 답변에서는 Enterprise 라이선스 기능이라고 안내하고 있으니, 기본(Basic) 라이선스로 운영한다면 위의 `query` + `knn` 방식이나 애플리케이션에서 직접 합치는 방식을 씁니다.

Python 쪽은 `elasticsearch` 클라이언트로 같은 내용을 보냅니다. 응답의 `_shards`를 꼭 봅니다([클러스터 구조](./architecture.md#검색-요청-하나가-퍼졌다-모이는-흐름)).

```python
resp = es.search(index="docs", size=10, query=query, knn=knn, highlight=highlight)
if resp["_shards"]["failed"]:
    log.warning("partial search: %s", resp["_shards"])
chunks = [h["_source"] for h in resp["hits"]["hits"]]
```

## 흔한 실수

- **`filter`를 더하고 `should`만 남겨 둡니다.** `minimum_should_match` 기본값이 0이 되어 관련 없는 청크가 따라옵니다. 텍스트 조건은 `must`에 두거나 `minimum_should_match`를 명시합니다.
- **거르는 조건을 `must`에 둡니다.** 점수가 부풀고 캐시를 쓰지 못합니다. 예/아니오 조건은 `filter`입니다.
- **`text` 필드에 `term`, `keyword` 필드에 `match`를 섞어 씁니다.** 필드 타입과 쿼리 종류를 맞춥니다.
- **하이브리드 요청에서 `knn`의 `filter`를 빼먹습니다.** 권한이나 카테고리 밖의 청크가 kNN 쪽으로 들어옵니다.
- **`from`을 키워 깊은 페이지를 읽습니다.** 10,000에서 막힙니다. `search_after`와 PIT를 씁니다.
- **집계의 `doc_count`를 문서 수로 읽습니다.** 청크 수입니다. 문서 수는 `doc_id`의 `cardinality`로 셉니다.

쿼리를 확인할 때 쓰는 명령입니다.

```text
GET docs/_validate/query?explain { "query": ... }   # Lucene 쿼리로 어떻게 바뀌는지
GET docs/_count { "query": ... }                     # 결과 수만
GET docs/_search { "explain": true, "query": ... }   # 청크마다 점수 계산 내역
GET docs/_search { "profile": true, "query": ... }   # shard마다 어디서 시간이 걸렸는지
GET docs-v1/_explain/<청크 ID> { "query": ... }       # 이 청크는 왜 맞았나(또는 안 맞았나)
```

`_validate/query?explain`은 `bool`이 실제로 어떤 Lucene 쿼리가 됐는지 보여 줍니다. 앞의 문제점 절 쿼리를 넣어 보면 텍스트 조건 앞에 필수 표시(`+`)가 없는 것이 보입니다.

## 정리

1. query context는 점수를 계산하고 filter context는 맞는지만 보고 캐시될 수 있음
   - 예/아니오 조건(카테고리, 날짜, 권한)은 `filter`
2. bool의 네 칸: `must`(AND, 점수), `should`(OR, 점수), `filter`(AND, 점수 없음), `must_not`(제외)
   - `must`나 `filter`가 있으면 `minimum_should_match` 기본값이 0이 되어 `should`는 가산점이 됨
3. `match`는 검색어를 잘라서, `term`은 그대로 찾음
   - `multi_match`의 `best_fields`는 가장 높은 필드 점수 + `tie_breaker` × 나머지
4. 하이라이트는 키워드 쪽 token으로 만들고 fetch 단계에서 뽑힌 청크에만 붙음
5. `from + size`는 기본 10,000까지. 깊은 페이지는 `search_after` + PIT
6. 집계의 `doc_count`는 청크 수. 문서 수는 `doc_id`의 `cardinality`
7. 하이브리드 요청은 `query`와 `knn`에 같은 filter를 둘 다 적음
   - boost 합은 점수 범위가 달라 kNN이 묻히기 쉬움. 순위로 합치는 RRF retriever는 라이선스 확인

## 퀴즈

<Quiz items={[
  {ask: 'bool에 filter(category = 인사)와 should 3개(제목, 본문, 요약 필드에 같은 match)가 있습니다. 세 should 중 하나도 맞지 않는 인사 카테고리 청크는 결과에 나옵니까?', opts: ['나오지 않는다. should는 OR이라 하나는 맞아야 한다', '나온다. filter가 있으면 minimum_should_match 기본값이 0이라 점수 0으로 나온다', '오류가 난다'], ans: 1, why: 'bool에 must나 filter가 있으면 minimum_should_match 기본값이 0입니다. should는 맞으면 점수를 더하는 조건이 되고 filter만 통과한 청크도 점수 0으로 결과에 들어옵니다. 하나 이상 맞게 하려면 minimum_should_match: 1을 명시합니다.'},
  {ask: 'multi_match에 fields ["title^2", "body"], tie_breaker 0.5를 줬습니다. 어떤 청크의 제목 점수가 3.0, 본문 점수가 7.0이면 최종 점수는?', opts: ['10.0', '13.0', '7.0'], ans: 0, why: '제목은 boost로 3.0 × 2 = 6.0, 본문은 7.0입니다. best_fields는 가장 높은 본문 7.0을 쓰고 나머지 제목 6.0에 tie_breaker 0.5를 곱해 더합니다. 7.0 + 0.5 × 6.0 = 10.0입니다. 13.0은 두 점수를 그냥 더한 값이고 7.0은 tie_breaker가 0일 때입니다.'},
  {ask: 'primary shard 5개인 인덱스에 from 2000, size 20으로 검색했습니다. query 단계에서 coordinating node가 정렬하는 문서 ID·점수 쌍은 몇 개입니까?', opts: ['100개', '10,100개', '2,020개'], ans: 1, why: '각 shard가 앞 페이지까지 포함해 상위 from + size = 2,020개를 보내고 5개 shard에서 2,020 × 5 = 10,100쌍이 모입니다. 그중 20개만 씁니다. 깊은 페이지는 search_after를 씁니다.'},
]} />

## 영상으로 보기

- [[처음부터 시작하는 elastic] 2-3-1 Query DSL : 풀텍스트](https://www.youtube.com/watch?v=f3-VXa3AGrc): 한국 Elastic 사용자 그룹, 약 12분
- [[처음부터 시작하는 elastic] 2-3-2 Query DSL : Bool Range](https://www.youtube.com/watch?v=5QCdtdt9Y0g): 한국 Elastic 사용자 그룹, 약 12분

<details>
<summary>더 깊이: track_total_hits, query cache 조건, knn과 query의 결합, 참고한 문서</summary>

**`track_total_hits`.** `hits.total`은 기본으로 10,000까지만 정확히 셉니다. 넘으면 `{"value": 10000, "relation": "gte"}`로 나옵니다. 세기를 멈추면 Lucene이 점수가 낮아 상위에 못 들 청크를 건너뛸 수 있어 검색이 빨라집니다. 정확한 수가 필요하면 `"track_total_hits": true`를 주거나 `_count`를 따로 부릅니다. 정확한 수가 필요 없는 페이지네이션 요청에는 `false`를 줍니다.

**query cache 조건.** 노드 query cache는 노드당 하나로 모든 shard가 나눠 쓰고 기본으로 최대 10,000개 쿼리, heap의 10%까지 담으며 오래 안 쓴 것부터 버립니다(`indices.queries.cache.size`). segment 단위로 캐시하고 merge가 일어나면 해당 segment의 캐시는 쓸모가 없어집니다. 그래서 색인이 잦은 인덱스에서는 캐시 적중률이 낮게 나옵니다. 인덱스마다 `index.queries.cache.enabled`(기본 `true`)로 끌 수 있고 인덱스를 만들 때나 닫혀 있을 때만 바꿀 수 있습니다.

**knn과 query의 결합.** 최상위 `knn`과 `query`를 함께 쓰면 ES는 kNN 결과 `k`개와 `query` 결과를 OR로 합친 뒤, 양쪽 점수에 boost를 곱해 더한 값으로 정렬해서 `size`개를 돌려줍니다. 공식 문서도 이 방식은 점수 조정이 필요하므로 RRF를 출발점으로 권합니다. 최상위 `post_filter`는 점수 계산이 끝난 뒤 결과를 거르는 것이라 `knn`이 `k`개를 채운 뒤 걸러져 결과가 모자랄 수 있습니다. 거르는 조건은 `knn.filter`에 두는 편이 맞습니다. 근사 검색 안에서 필터가 어떻게 동작하는지는 [필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md)을 봅니다.

**RRF retriever 버전 정보.** 2026년 12월 기준 문서에서 `rrf` retriever의 `rank_constant` 기본값은 60입니다. `rank_window_size` 기본값은 문서 버전에 따라 `size`로 적힌 곳과 10으로 적힌 곳이 있어 명시하는 편이 안전합니다. 하위 retriever마다 `weight`를 주는 기능은 9.2, `query`와 `fields`만으로 간단히 적는 방식은 9.1부터 GA입니다.

참고한 문서 (2026년 12월 확인, Elasticsearch 9.6 기준)

- Query and filter context: https://www.elastic.co/docs/explore-analyze/query-filter/languages/querydsl
- Boolean query: https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-bool-query
- Node query cache settings: https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/node-query-cache-settings
- Paginate search results: https://www.elastic.co/docs/reference/elasticsearch/rest-apis/paginate-search-results
- Index settings(`index.max_result_window`): https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules
- Approximate kNN query examples(hybrid): https://www.elastic.co/docs/solutions/search/vector/knn/approximate-knn-query-examples
- RRF retriever: https://www.elastic.co/docs/reference/elasticsearch/rest-apis/retrievers/rrf-retriever
- Elastic 포럼 RRF 라이선스 답변: https://discuss.elastic.co/t/use-of-retrievers-in-the-search-api/379145
- Elastic 구독 비교: https://www.elastic.co/subscriptions

</details>
