---
title: 인덱스 (index)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import BTreeSearch from '@site/src/components/viz/cs/db/BTreeSearch';
import Term from '@site/src/components/Term';

<Term k="DB 인덱스">인덱스</Term>는 특정 열의 값을 정렬해 두고, 각 값이 어느 행에 있는지 적어 둔 별도의 구조입니다. 책의 찾아보기처럼 원하는 값의 위치를 먼저 알아낸 뒤 그 행만 읽습니다. 느린 쿼리를 고칠 때 가장 먼저 보는 곳입니다.

이런 상황에서 쓰입니다.

- **데이터가 쌓이면서 조회 API가 점점 느려질 때**
- **인덱스를 만들었는데도 쿼리가 빨라지지 않을 때**
- **복합 인덱스의 열 순서를 정할 때**
- **대화 기록이나 작업 로그를 `session_id`와 시간순으로 읽을 때**

## 문제점

게시글이 10만 건으로 늘었습니다. 7번 사용자의 글 100건을 보는 쿼리입니다.

```sql
SELECT * FROM posts WHERE user_id = 7;
```

`user_id`에 아무 장치가 없으면 DB는 어느 행이 7번 것인지 모릅니다. 10만 행을 처음부터 끝까지 읽으며 하나씩 비교합니다. 이를 <Term>전체 훑기</Term>라고 합니다. 100건을 얻으려고 10만 건을 읽고, 글이 100만 건이 되면 10배를 더 읽습니다.

## B-tree

대부분의 DB가 기본으로 만드는 인덱스는 <Term>B-tree</Term>입니다. 정렬된 값을 <Term k="DB 페이지">페이지</Term> 단위로 담고, 그 위에 "어느 값은 어느 페이지에 있다"를 알려 주는 층을 쌓습니다. 맨 위에서 시작해 한 층에 페이지 하나씩 읽고 내려갑니다.

<BTreeSearch />

그림은 id 58 하나를 찾습니다. 값을 정렬해 두고 범위를 좁혀 간다는 점은 [이진 탐색](../data-structures/binary-search.md)과 같고, 한 번에 둘이 아니라 수백 갈래로 나뉜다는 점이 다릅니다. 페이지 하나에 가지가 100개라고 가정하면(설명용 값) 이렇습니다.

```text
1층: 100
2층: 100 × 100       = 10,000
3층: 100 × 100 × 100 = 1,000,000
```

100만 건 중 하나를 페이지 3개로 찾습니다. 데이터가 100배가 되어도 층은 하나 늘어납니다. leaf 페이지는 값 순서로 이어져 있어 `views >= 200` 같은 범위 조건이나 `ORDER BY`에도 씁니다.

## 실행 계획 읽기

인덱스를 쓰는지는 짐작하지 말고 <Term>실행 계획</Term>으로 확인합니다. 아래는 SQLite에 글 10만 건을 넣고 `EXPLAIN QUERY PLAN`을 돌린 결과입니다.

```sql
EXPLAIN QUERY PLAN SELECT * FROM posts WHERE user_id = 7;
-- SCAN posts

CREATE INDEX idx_posts_user_created ON posts(user_id, created_at);

EXPLAIN QUERY PLAN SELECT * FROM posts WHERE user_id = 7;
-- SEARCH posts USING INDEX idx_posts_user_created (user_id=?)
```

`SCAN`은 전부 읽는다는 뜻이고 `SEARCH ... USING INDEX`는 인덱스로 찾아간다는 뜻입니다. PostgreSQL에서는 `EXPLAIN`이라고 쓰며 `Seq Scan`, `Index Scan`, `Index Only Scan`, `Bitmap Heap Scan` 같은 이름이 나옵니다. `EXPLAIN ANALYZE`는 쿼리를 실제로 실행해 걸린 시간까지 보여 주므로 `UPDATE`나 `DELETE`에 붙일 때는 주의합니다.

## 복합 인덱스는 왼쪽부터

방금 만든 <Term>복합 인덱스</Term> `(user_id, created_at)`은 전화번호부처럼 정렬돼 있습니다. 먼저 `user_id`순, 같은 사용자 안에서 날짜순입니다. 그래서 첫 열을 알아야 범위를 좁힐 수 있습니다.

| 조건 | SQLite의 계획 |
| --- | --- |
| `user_id = 7` | `SEARCH ... (user_id=?)` |
| `user_id = 7 AND created_at >= '2026-12-01'` | `SEARCH ... (user_id=? AND created_at>?)` |
| `created_at >= '2026-12-01'` | `SCAN posts` |

날짜만으로 찾는 조건은 사용자마다 흩어져 있어 좁히지 못합니다. 열 순서는 "항상 `=`로 거는 열을 앞에, 범위나 정렬에 쓰는 열을 뒤에"가 기본입니다. PostgreSQL 18처럼 첫 열의 값 종류가 적을 때 건너뛰며 찾는 기능(skip scan)이 있는 DB도 있지만, 여기에 기대고 설계하지는 않습니다.

필요한 열이 모두 인덱스에 있으면 테이블을 읽지 않습니다. `SELECT user_id, created_at ... WHERE user_id = 7`은 계획에 `USING COVERING INDEX`로 나옵니다.

## 인덱스를 못 쓰는 조건

인덱스는 저장된 **원래 값** 순서로 정렬돼 있습니다. 조건이 그 순서와 맞지 않으면 쓸 수 없습니다. `title`에 인덱스를 만든 뒤의 결과입니다.

| 조건 | SQLite의 계획 | 이유 |
| --- | --- | --- |
| `title = '글 7'` | `SEARCH` | 값으로 바로 찾음 |
| `lower(title) = '글 7'` | `SCAN` | 소문자로 바꾼 값의 순서는 인덱스에 없음 |
| `title LIKE '%7'` | `SCAN` | 앞을 모르니 시작 위치가 없음 |
| `user_id + 0 = 7` | `SCAN` | 열에 계산을 함 |

함수를 꼭 써야 하면 계산한 값에 인덱스를 만듭니다. `CREATE INDEX idx_lower ON posts(lower(title))` 뒤에는 같은 `lower(title)` 조건이 `SEARCH`가 됩니다. `LIKE '글%'`처럼 앞이 고정된 패턴은 인덱스를 쓸 수 있는데, PostgreSQL은 DB의 정렬 규칙(locale)이 C가 아니면 `text_pattern_ops`로 만든 인덱스가 필요합니다. 글 중간의 단어를 찾는 검색은 [역색인](../../infra/elasticsearch/inverted-index.md)이 맞습니다.

## 쓰기에는 비용이 든다

행을 하나 넣으면 테이블뿐 아니라 그 테이블의 인덱스마다 정렬 위치를 찾아 값을 넣어야 합니다. 인덱스가 5개면 쓰기 한 번에 고치는 구조가 6개입니다. 디스크와 메모리도 더 씁니다. 그래서 실제로 느린 쿼리를 보고 만들고, 안 쓰는 인덱스는 지웁니다.

값의 종류가 적은 열(예: 참/거짓)은 조건에 걸리는 행이 절반이라 인덱스로 하나씩 찾아가느니 전체를 읽는 편이 쌀 수 있습니다. DB가 인덱스를 두고 훑기를 고르는 것은 이런 이유인 경우가 많습니다.

## 흔한 실수

- **열마다 인덱스를 하나씩 만듭니다.** 함께 거는 조건은 복합 인덱스 하나가 낫습니다.
- **작은 개발 DB에서 계획을 확인합니다.** 행이 몇 개면 DB가 일부러 훑기를 고릅니다. 운영과 비슷한 양으로 봅니다.
- **외래 키에 인덱스가 있다고 믿습니다.** PostgreSQL은 외래 키 열에 인덱스를 자동으로 만들지 않습니다. MySQL InnoDB는 만듭니다.

## 정리

1. 인덱스
   - 정렬된 값과 행 위치의 목록
   - B-tree는 몇 페이지만 읽고 도달
2. 쓰이는 조건
   - 복합 인덱스는 왼쪽 열부터
   - 열에 함수나 계산, 앞 와일드카드면 못 씀
3. 확인과 비용
   - `EXPLAIN`으로 확인
   - 쓰기와 저장 공간이 늘어남

## 퀴즈

<Quiz items={[
  {ask: '인덱스가 (session_id, created_at) 하나 있습니다. 가장 도움을 받기 어려운 쿼리는 무엇입니까?', opts: ['WHERE session_id = 10 ORDER BY created_at', 'WHERE created_at >= 어제', 'WHERE session_id = 10 AND created_at >= 어제'], ans: 1, why: '첫 열 session_id 조건이 없으면 날짜가 세션마다 흩어져 있어 좁힐 수 없습니다. 이런 쿼리가 잦으면 created_at 인덱스를 따로 검토합니다.'},
  {ask: 'email에 인덱스가 있는데 WHERE lower(email) = ... 쿼리가 전체를 훑습니다. 먼저 해 볼 일은 무엇입니까?', opts: ['같은 인덱스를 하나 더 만든다', 'lower(email)에 대한 인덱스를 만들거나 저장할 때 소문자로 통일한다', 'DB 서버를 재시작한다'], ans: 1, why: '인덱스는 원래 값 순서라서 함수를 씌운 값은 찾지 못합니다. 비교하는 형태와 인덱스의 형태를 맞춥니다.'},
]} />

## 영상으로 보기

- [index가 뭔지 설명해보세요 (개발면접시간)](https://www.youtube.com/watch?v=iNvYsGKelYs): 코딩애플, 약 7분

<details>
<summary>더 깊이: B+tree, 클러스터형 인덱스, 다른 인덱스, 참고한 문서</summary>

**B+tree.** 많은 DB의 B-tree는 값과 행 위치를 leaf에만 두고 leaf끼리 연결하는 B+tree 형태입니다.

**클러스터형 인덱스.** MySQL InnoDB는 테이블 자체를 기본 키 순서의 B+tree로 저장합니다. 다른 인덱스의 leaf에는 기본 키 값이 들어 있어, 인덱스에서 찾은 뒤 기본 키 트리를 한 번 더 내려갑니다. 기본 키가 길면 모든 인덱스가 커집니다. PostgreSQL은 테이블(heap)을 따로 두고 인덱스가 행의 위치를 가리킵니다.

**B-tree 말고도** 해시, GIN(배열, JSON, 전문 검색), BRIN(시간순으로 쌓이는 큰 테이블) 같은 인덱스가 있습니다. 벡터 검색용 인덱스는 [벡터 인덱스](../../ai/rag/vector-index.md)에서 다룹니다.

참고한 문서 (2026년 12월 확인)

- PostgreSQL 복합 인덱스: https://www.postgresql.org/docs/current/indexes-multicolumn.html
- PostgreSQL 인덱스 종류와 LIKE: https://www.postgresql.org/docs/current/indexes-types.html
- SQLite 실행 계획: https://www.sqlite.org/eqp.html

</details>
