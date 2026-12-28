---
title: 문서와 인덱스 (document, index)
sidebar_position: 1
sidebar_custom_props:
  short: 문서·인덱스
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import DocumentJourney from '@site/src/components/viz/infra/es/DocumentJourney';
import DocumentTableView from '@site/src/components/viz/infra/es/DocumentTableView';
import Term from '@site/src/components/Term';

Elasticsearch(ES)는 글을 JSON으로 받아 두고, 검색어가 들어오면 잘 맞는 순서로 돌려주는 검색 서버입니다. JSON 한 덩어리를 <Term k="ES 문서">문서</Term>, 문서를 모아 두는 곳을 <Term k="ES 인덱스">인덱스</Term>라고 부릅니다. 이 페이지에서는 게시글 네 건을 넣고 찾아보면서 이 두 가지가 무엇인지, 관계형 DB와 어떻게 다르게 써야 하는지 봅니다.

이런 상황에서 쓰입니다.

- **검색 기능을 새로 붙일 때**: 데이터는 이미 DB에 있는데 ES에 무엇을 어떤 모양으로 넣을지 정해야 합니다.
- **ES를 DB처럼 써도 되는지 물을 때**: 저장도 되고 조회도 되니 DB를 없애도 될 것처럼 보입니다.
- **부서 이름이 바뀌었는데 검색 결과에는 옛 이름이 나올 때**: 문서 안에 값을 복사해 둔 설계 때문입니다.

## 배경

사내 게시판의 글은 DB에 들어 있습니다. 글 번호 3번을 여는 일은 DB가 잘합니다. 사용자가 검색창에 "연차 신청"을 치면 사정이 다릅니다. 이 말은 글 번호도 분류 값도 아니고 본문 어딘가에 있을 단어입니다. 두 단어가 다 든 글, 하나만 든 글이 섞여 나오니 어느 글을 먼저 보여 줄지도 정해야 합니다.

DB의 일반 조회는 조건에 맞는 행을 찾는 일이고, 잘 맞는 순서로 줄을 세우지는 않습니다. 그래서 검색을 맡을 서버를 따로 두고 DB의 글을 복사해 넣습니다. 아래 그림은 게시글 한 건이 복사되어 검색 결과로 나오기까지의 길입니다.

<DocumentJourney />

원본은 계속 DB에 있고 ES에는 검색에 필요한 값만 담은 사본이 있습니다. 결과로 받은 문서 번호 3으로 DB의 원래 글을 다시 열 수 있습니다.

## 문서와 인덱스

그림에서 보낸 JSON입니다. 이것이 문서 하나입니다.

```json
{ "title": "연차 신청 절차", "category": "HR", "view_count": 120 }
```

`title`, `category`, `view_count`를 **필드**라고 부릅니다. 문서마다 고유한 번호 `_id`가 붙고, 직접 정하지 않으면 ES가 만들어 줍니다. DB의 글 번호를 `_id`로 쓰면 같은 글을 다시 보냈을 때 새 문서가 생기지 않고 덮어써집니다.

JSON만 보면 DB의 테이블이 떠오르지 않지만, 같은 인덱스를 필드별로 줄 맞춰 놓으면 테이블과 거의 같은 모양입니다. 맨 위 칸이 필드 이름과 타입을 정한 것으로, DB의 스키마에 해당하고 **매핑**(mapping)이라고 부릅니다.

<DocumentTableView />

관계형 DB의 말로 옮기면 이렇습니다.

| 관계형 DB | Elasticsearch | 다른 점 |
| --- | --- | --- |
| 테이블 | 인덱스 | DB에서 조회를 빠르게 하는 "인덱스"와 이름만 같고 다른 것 |
| 행 | 문서 | 배열과 객체를 그대로 담을 수 있음 |
| 열 | 필드 | 필드마다 찾기용 표가 따로 만들어짐 |
| 스키마 | 매핑(mapping) | 이미 정한 필드 타입은 바꿀 수 없음 |
| `INSERT` | <Term>색인</Term>(indexing) | 저장하면서 찾기용 표까지 만드는 일 |

"인덱스"는 문서를 모아 두는 곳이고 "색인"은 문서를 넣는 일입니다. 영어로는 둘 다 index라 문서를 읽다가 헷갈리기 쉽습니다.

## 인덱스를 만들고 문서 넣기

ES에는 HTTP로 JSON을 보냅니다. ES 서버 자체에는 화면이 없어서 보통 Kibana라는 웹 화면을 함께 띄워 씁니다. 아래 예시는 Kibana의 Dev Tools에 그대로 붙여 넣는 모양입니다. 먼저 `posts` 인덱스를 만들면서 필드 타입을 정합니다. 앞의 그림에서 맨 위 칸을 만드는 요청입니다.

```json
PUT posts
{
  "mappings": {
    "properties": {
      "title":      { "type": "text" },
      "category":   { "type": "keyword" },
      "view_count": { "type": "integer" }
    }
  }
}
```

문자열 타입이 두 가지입니다. `text`는 단어로 잘라서 넣는 타입이라 "신청"으로 "연차 신청 절차"를 찾을 수 있습니다. `keyword`는 자르지 않고 통째로 넣는 타입이라 `HR`처럼 값이 정확히 같은지 볼 때 씁니다. 고르는 기준은 [매핑과 분석기](./mapping-analyzer.md)에서 다룹니다.

이제 게시글 네 건을 넣습니다. 주소의 숫자가 `_id`입니다.

```json
PUT posts/_doc/1
{ "title": "휴가 신청 방법", "category": "HR", "view_count": 80 }

PUT posts/_doc/2
{ "title": "연차 휴가 일수", "category": "HR", "view_count": 210 }

PUT posts/_doc/3
{ "title": "연차 신청 절차", "category": "HR", "view_count": 120 }

PUT posts/_doc/4
{ "title": "출장 신청 방법 출장 신청 서식", "category": "총무", "view_count": 45 }
```

처음 넣으면 응답의 `result`가 `created`이고, 같은 `_id`로 다시 보내면 `updated`입니다. 앞으로 [역색인](./inverted-index.md), [BM25 점수](./bm25.md), [저장 구조](./segments.md) 페이지도 이 네 건을 계속 씁니다.

## 번호로 읽기와 단어로 찾기

ES에서 문서를 꺼내는 길은 두 가지입니다. 번호를 알면 그 문서를 바로 읽습니다.

```json
GET posts/_doc/3
```

번호를 모르면 검색합니다. `match`는 검색어를 단어로 잘라 그 단어가 든 문서를 찾는 쿼리입니다.

```json
GET posts/_search
{
  "query": { "match": { "title": "연차 신청" } }
}
```

응답에서 볼 부분만 남기면 이렇습니다. 점수는 셋째 자리까지만 적었습니다.

```json
{
  "_shards": { "total": 1, "successful": 1, "failed": 0 },
  "hits": {
    "total": { "value": 4, "relation": "eq" },
    "hits": [
      { "_id": "3", "_score": 1.143, "_source": { "title": "연차 신청 절차", ... } },
      { "_id": "2", "_score": 0.755, "_source": { "title": "연차 휴가 일수", ... } },
      { "_id": "4", "_score": 0.420, "_source": { "title": "출장 신청 방법 출장 신청 서식", ... } },
      { "_id": "1", "_score": 0.388, "_source": { "title": "휴가 신청 방법", ... } }
    ]
  }
}
```

- **`hits.total`**: 맞은 문서 수입니다. 두 단어 중 하나만 있어도 맞은 것으로 치므로 네 건이 모두 나왔습니다.
- **`_score`**: 얼마나 잘 맞는지를 나타내는 점수입니다. 두 단어가 다 든 3번이 가장 높습니다. 계산은 [BM25 점수](./bm25.md)에서 따라갑니다.
- **<Term>_source</Term>**: 넣을 때 보낸 JSON 원문입니다.
- **`_shards`**: 인덱스를 나눈 조각 중 몇 개가 답했는지입니다. `failed`가 0이 아니면 일부 문서를 못 본 결과입니다.

`WHERE`에 해당하는 조건, 정렬, 집계는 [검색 쿼리](./query-dsl.md)에 있습니다.

## 스키마와 데이터를 눈으로 보기

DBeaver 같은 도구로 DB의 테이블을 열어 보듯이, ES의 인덱스는 Kibana에서 열어 봅니다.

| 보고 싶은 것 | Kibana에서 | 요청으로 |
| --- | --- | --- |
| 인덱스 목록 | Index Management | `GET _cat/indices?v` |
| 매핑(스키마) | Index Management에서 인덱스를 누르고 Mappings 탭 | `GET posts/_mapping` |
| 데이터를 표로 | Discover | ES\|QL 질의(아래) |

**Discover**는 문서 하나를 한 행으로 보여 주는 화면입니다. 왼쪽 필드 목록에서 `title`, `category`, `view_count`를 고르면 그림의 가운데 표처럼 열이 놓입니다.

Dev Tools에서는 **ES|QL**로 표를 바로 받을 수 있습니다. ES|QL은 `|`로 처리를 이어 붙이는 질의 언어입니다. `?format=txt`를 붙이면 결과가 글자로 그린 표로 옵니다.

```text
POST _query?format=txt
{
  "query": """
    FROM posts METADATA _id
    | KEEP _id, title, category, view_count
    | SORT _id
    | LIMIT 10
  """
}
```

돌아오는 표의 내용은 이렇습니다.

| _id | title | category | view_count |
| --- | --- | --- | --- |
| 1 | 휴가 신청 방법 | HR | 80 |
| 2 | 연차 휴가 일수 | HR | 210 |
| 3 | 연차 신청 절차 | HR | 120 |
| 4 | 출장 신청 방법 출장 신청 서식 | 총무 | 45 |

- `FROM posts`는 볼 인덱스입니다. `_id`는 필드가 아니라서 `METADATA _id`로 따로 불러옵니다.
- 따옴표 세 개(`"""`)는 여러 줄을 그대로 적는 Dev Tools의 표기입니다.
- `KEEP`은 SQL의 `SELECT`처럼 보여 줄 열을 고르고, `SORT`와 `LIMIT`은 순서와 개수를 정합니다.

표로 보인다고 해서 DB 테이블과 똑같지는 않습니다. 문서에 없는 필드는 빈칸으로 나오고, 한 칸에 값이 여러 개 들어 있기도 합니다. 테이블 사이의 관계를 그린 ERD에 해당하는 화면도 없습니다. 인덱스끼리 외래 키로 잇지 않기 때문인데, 그 대신 어떻게 하는지는 다음 절에서 봅니다.

## DB와 다르게 설계하는 부분

DB 테이블을 그대로 옮기면 곧 막히는 곳이 있습니다. 게시글 테이블에 부서 이름이 아니라 `dept_id: 17`만 있는 경우입니다. DB에서는 부서 테이블과 조인(join)해서 이름을 가져오지만, 평소 쓰는 ES 검색은 문서 하나하나를 따로 보고 맞는지 판단합니다. "인사팀"으로 찾으려면 그 말이 문서 안에 들어 있어야 합니다.

그래서 넣기 전에 DB에서 미리 합쳐 이름까지 담은 문서를 만듭니다. 이런 설계를 <Term>비정규화</Term>라고 부릅니다.

```json
{ "title": "연차 신청 절차", "dept_id": 17, "dept_name": "인사팀", "view_count": 120 }
```

이 설계의 대가는 고칠 때 나타납니다. "인사팀"이 "피플팀"으로 바뀌면 DB에서는 부서 테이블 한 줄만 고치면 되지만, ES에서는 그 이름을 복사해 둔 게시글을 모두 고쳐야 합니다. 인사팀 글이 3만 건이면 3만 건입니다. 자주 바뀌면서 검색에는 쓰지 않는 값은 문서에 넣지 않고 `_id`로 DB에서 읽는 편이 낫습니다.

ES 하나로 DB까지 대신하기 어려운 이유도 비슷합니다.

| 필요한 일 | 관계형 DB | Elasticsearch |
| --- | --- | --- |
| 여러 건을 한꺼번에 성공시키거나 취소 | 트랜잭션으로 됨 | 문서 하나 단위로만 보장 |
| 방금 저장한 값이 바로 조회에 나옴 | 됨 | `_id`로 읽으면 바로, 검색에는 기본 1초쯤 뒤([refresh와 merge](./refresh-merge.md)) |
| 다른 테이블과 합치기 | 조인 | 미리 합쳐서 넣음 |
| 단어로 찾고 잘 맞는 순서로 줄 세우기 | 별도 기능이 필요 | 기본 기능 |

원본은 DB에 두고 ES에는 사본을 두면 ES 인덱스를 잃어도 DB에서 다시 만들 수 있습니다. 필드 타입을 잘못 정해 인덱스를 새로 만들어야 할 때도 마찬가지입니다. 대신 DB의 변경을 ES로 옮기는 길이 하나 더 필요합니다. 그 방법은 [Kafka Connect와 CDC](../kafka/connect-cdc.md)와 [색인 운영](./indexing-ops.md)에 있습니다.

## 뒤 페이지에서 쓰는 예제 시스템

기초 개념 페이지는 게시글 네 건짜리 `posts`를 쓰고, 그 뒤 페이지들은 규모가 있는 사내 문서 검색 시스템을 씁니다. 이름만 미리 알아 두면 됩니다.

| 이름 | 역할 |
| --- | --- |
| `indexer` | 바뀐 사내 문서를 받아 조각(청크)으로 자르고 ES에 넣는 프로그램 |
| `docs-v1` | 청크 100만 개가 든 실제 인덱스 |
| `docs` | `docs-v1`을 가리키는 별명(alias). 인덱스를 새로 만들면 가리키는 곳만 바꿈 |
| `agent-api` | 사용자 질문을 받아 `docs`에서 검색하고 결과를 LLM에 넘기는 프로그램 |

긴 문서를 통째로 넣지 않고 청크로 자르는 이유는 [청킹](../../ai/rag/chunking.md)에 있습니다. ES에서는 청크 하나가 문서 하나입니다.

## 흔한 실수

- **매핑 없이 바로 넣습니다.** ES가 값의 모양을 보고 타입을 알아서 정합니다. 나중에 바꾸려면 인덱스를 새로 만들어 옮겨야 하므로 필드 타입은 먼저 정합니다.
- **`_id`를 ES에 맡기고 같은 글을 다시 보냅니다.** 보낼 때마다 새 문서가 생겨 검색 결과에 같은 글이 여러 번 나옵니다. DB의 번호를 `_id`로 씁니다.
- **DB 테이블마다 인덱스를 하나씩 만듭니다.** 검색 화면에 필요한 값을 한 문서에 모아야 합니다. 테이블 모양이 아니라 검색 결과 한 줄에 무엇이 필요한지에서 출발합니다.
- **ES에만 저장합니다.** 매핑을 고치거나 인덱스를 잃었을 때 다시 만들 원본이 없습니다.

## 정리

1. 문서는 JSON 한 덩어리, 인덱스는 문서를 모아 둔 곳
   - 문서마다 `_id`가 있고 같은 `_id`로 보내면 덮어씀
   - 필드 타입을 정한 것이 매핑. `text`는 단어로 잘라 넣고 `keyword`는 통째로 넣음
   - 표로 보려면 Kibana의 Discover나 ES|QL, 스키마는 `GET posts/_mapping`
2. 번호를 알면 `GET posts/_doc/3`, 단어로 찾으면 `_search`
   - 결과는 `_score`가 높은 순서
3. 원본은 DB, ES는 검색용 사본
   - 조인 대신 필요한 값을 미리 합쳐 넣음. 복사한 값이 바뀌면 문서를 모두 고쳐야 함
   - 여러 문서를 묶는 트랜잭션이 없음

## 퀴즈

<Quiz items={[
  {ask: '게시글 하나를 고칠 때마다 앱이 POST posts/_doc 로 내용을 보냈습니다(_id 없음). 같은 글을 세 번 고치면 검색 결과는 어떻게 됩니까?', opts: ['마지막 내용 하나만 나온다', '같은 글의 옛 내용과 새 내용이 여러 문서로 나온다', '두 번째 요청부터 오류가 난다'], ans: 1, why: '_id를 주지 않으면 보낼 때마다 새 번호를 가진 문서가 만들어집니다. DB의 글 번호를 _id로 써서 PUT posts/_doc/3 처럼 보내면 같은 문서가 덮어써집니다.'},
  {ask: '게시글 문서에 작성자 이름을 복사해 넣었습니다. 작성자가 이름을 바꾸면 무엇을 해야 합니까?', opts: ['아무것도 안 해도 된다. 검색할 때 DB와 조인된다', '그 사람이 쓴 게시글 문서를 모두 고친다', '매핑에서 작성자 필드의 타입을 바꾼다'], ans: 1, why: '값이 문서마다 복사돼 있으므로 복사본을 가진 문서를 모두 고쳐야 합니다. 검색에 쓰지 않는 이름이라면 문서에 넣지 않고 결과를 받은 뒤 DB에서 읽는 방법도 있습니다.'},
]} />

<details>
<summary>더 깊이: 객체 배열과 nested, 문서끼리 연결하는 기능, 참고한 문서</summary>

**객체 배열은 필드별로 풀립니다.** 결재자 목록 `[{"name": "김", "status": "승인"}, {"name": "이", "status": "대기"}]`를 넣으면 ES 안에서는 `approvers.name: [김, 이]`와 `approvers.status: [승인, 대기]`로 따로 저장됩니다. 누가 어떤 상태인지 짝이 사라져서 "김이면서 대기"를 찾아도 이 문서가 나옵니다. 짝을 지켜야 하면 필드를 `nested` 타입으로 둡니다. 쿼리 예시는 [쿼리 문법](../practice/elasticsearch/query.md)에 있습니다.

**조인과 비슷한 기능.** 부모와 자식 문서를 잇는 `join` 필드 타입이 있고, 데이터를 표처럼 다루는 질의 언어 ES|QL에는 다른 인덱스의 값을 붙이는 `LOOKUP JOIN`이 있습니다. 둘 다 제약이 있어서 검색 화면용 문서는 미리 합쳐 넣는 방식이 기본입니다.

**문서의 모양이 조금씩 달라도 됩니다.** 필드가 빠진 문서도 들어가고, 매핑에 없는 필드가 오면 기본 설정에서는 타입을 추측해 매핑에 더합니다. 이 동작을 막는 방법은 [매핑과 분석기](./mapping-analyzer.md#dynamic-mapping의-함정)에 있습니다.

**Kibana 없이 보기.** Elasticvue는 인덱스와 문서를 표로 보여 주는 오픈 소스 도구입니다. 데스크톱 앱, 브라우저 확장, Docker로 쓸 수 있습니다. 문서를 고치거나 지우는 기능도 있으니 운영 서버에는 읽기 전용 계정으로 접속합니다.

참고한 문서 (2026년 12월 확인)

- Discover: https://www.elastic.co/docs/explore-analyze/discover/discover-get-started
- ES|QL REST API: https://www.elastic.co/docs/reference/query-languages/esql/esql-rest
- Elasticvue: https://github.com/cars10/elasticvue
- Index fundamentals: https://www.elastic.co/docs/manage-data/data-store/index-basics
- Near real-time search: https://www.elastic.co/docs/manage-data/data-store/near-real-time-search
- `_source` field: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-source-field

</details>
