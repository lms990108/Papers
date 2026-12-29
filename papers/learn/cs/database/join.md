---
title: 조인 (join)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import JoinSteps from '@site/src/components/viz/cs/db/JoinSteps';
import Term from '@site/src/components/Term';

조인은 두 테이블의 행을 조건에 맞춰 옆으로 이어 붙이는 연산입니다. [관계형 모델](./relational-model.md)에서 나눠 둔 게시글, 사용자, 부서를 화면에 함께 보이려면 다시 합쳐야 합니다. SQL의 `JOIN`이 그 일을 합니다.

이런 상황에서 쓰입니다.

- **글 목록에 작성자 이름과 부서를 함께 보여 줄 때**
- **"글을 한 번도 쓰지 않은 사람"처럼 없는 것을 찾을 때**
- **합계를 냈는데 숫자가 실제보다 클 때**
- **ORM으로 만든 목록 API가 항목 수만큼 쿼리를 보낼 때**

## 배경

`posts`에는 작성자 이름이 없고 `user_id`만 있습니다.

| posts.id | user_id | title |
| --- | --- | --- |
| 1 | 1 | 배포 절차 안내 |
| 2 | 2 | 연차 신청 방법 |
| 3 | 1 | 장애 회고 |
| 4 | 3 | 코드 리뷰 규칙 |

화면에 이름을 보이려면 `user_id`가 1인 사용자를 `users`에서 찾아 옆에 붙여야 합니다. 어떤 행끼리 짝인지 알려 주는 것이 `ON` 조건입니다.

```sql
SELECT u.name, p.title
FROM users u
INNER JOIN posts p ON p.user_id = u.id;
```

## INNER JOIN과 LEFT JOIN

차이는 짝이 없는 행을 어떻게 하느냐입니다. 최민은 쓴 글이 없습니다. 아래 그림에서 사용자를 한 명씩 따라가 보세요.

<JoinSteps />

```sql
SELECT u.name, p.title
FROM users u
LEFT JOIN posts p ON p.user_id = u.id;
```

| name | title |
| --- | --- |
| 김하늘 | 배포 절차 안내 |
| 김하늘 | 장애 회고 |
| 이준 | 연차 신청 방법 |
| 박서연 | 코드 리뷰 규칙 |
| 최민 | NULL |

- `INNER JOIN`: 양쪽에 짝이 있는 행만 남깁니다. 4행입니다.
- `LEFT JOIN`: 왼쪽(`users`) 행은 모두 남기고, 짝이 없으면 오른쪽 열을 <Term>NULL</Term>로 채웁니다. 5행입니다.

`RIGHT JOIN`은 방향만 반대이고, `FULL JOIN`은 양쪽을 모두 남깁니다.

짝이 없는 사람만 고르려면 `LEFT JOIN` 뒤에 `NULL`인 행을 남깁니다. 결과는 최민 한 명입니다.

```sql
SELECT u.name
FROM users u
LEFT JOIN posts p ON p.user_id = u.id
WHERE p.id IS NULL;
```

## 조건을 ON에 둘지 WHERE에 둘지

"모든 사용자와, 그중 조회수 200 이상인 글"을 뽑는다고 합시다. 조건 위치에 따라 결과가 다릅니다.

```sql
-- ON: 짝을 짓는 조건. 사용자는 모두 남는다
... LEFT JOIN posts p ON p.user_id = u.id AND p.views >= 200;

-- WHERE: 조인한 뒤 거르는 조건. NULL은 200 이상이 아니므로 버려진다
... LEFT JOIN posts p ON p.user_id = u.id WHERE p.views >= 200;
```

| 조건 위치 | 결과 |
| --- | --- |
| `ON` | 김하늘 NULL, 이준 연차 신청 방법, 박서연 코드 리뷰 규칙, 최민 NULL (4행) |
| `WHERE` | 이준 연차 신청 방법, 박서연 코드 리뷰 규칙 (2행) |

`WHERE`에 두면 `LEFT JOIN`이 사실상 `INNER JOIN`이 됩니다.

## 조인하면 행이 늘어난다

댓글 테이블 `comments(id, post_id, body)`에 1번 글 댓글 1개, 2번 글 댓글 3개가 있습니다. 글 조회수 합계를 내면서 댓글도 함께 조인하면 이렇게 됩니다.

| post_id | views | 댓글 |
| --- | --- | --- |
| 1 | 120 | 확인했습니다 |
| 2 | 340 | 감사합니다 |
| 2 | 340 | 반영했어요 |
| 2 | 340 | 질문 있어요 |
| 3 | 95 | NULL |
| 4 | 210 | NULL |

2번 글이 3행이 됐습니다.

```text
실제 합계   120 + 340 + 95 + 210             = 765
조인 후 합계 120 + 340 + 340 + 340 + 95 + 210 = 1445
```

"하나"와 "여러 개"가 연결된 관계를 조인하면 "하나" 쪽 값이 여러 번 나옵니다. 합계를 낼 때는 댓글을 먼저 글별로 세어 한 행으로 만든 뒤 붙이거나, 서브쿼리로 셉니다.

```sql
SELECT p.id, p.title, p.views,
       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
FROM posts p;
```

## N+1 문제

ORM에서는 조인을 쓰지 않았는데 쿼리가 쏟아지는 일이 흔합니다. 글 목록을 가져온 뒤 글마다 작성자를 읽으면 이렇게 됩니다.

```python
posts = db.execute("SELECT id, user_id, title FROM posts").fetchall()   # 1번
for post_id, user_id, title in posts:
    db.execute("SELECT name FROM users WHERE id = ?", (user_id,))       # 글마다 1번
```

글 4건이면 쿼리가 5번, 100건이면 101번입니다. 한 번 한 번은 빨라도 DB까지 왕복이 쌓입니다. 이를 <Term>N+1 문제</Term>라고 합니다. 고치는 방법은 둘입니다.

```sql
-- 조인 한 번
SELECT p.title, u.name FROM posts p JOIN users u ON u.id = p.user_id;

-- 또는 필요한 작성자를 모아 한 번 더 (모두 2번)
SELECT id, name FROM users WHERE id IN (1, 2, 3);
```

ORM에는 관계를 미리 가져오는 옵션이 있습니다. 예를 들어 SQLAlchemy의 `joinedload`, `selectinload`, Django의 `select_related`, `prefetch_related`입니다. SQL 로그를 켜고 목록 API를 한 번 불러 보면 금방 드러납니다. 에이전트의 도구가 항목마다 조회를 반복하는 것도 같은 모양입니다.

## 흔한 실수

- **조인 조건을 빠뜨리거나 틀립니다.** 조건 없이 붙이면 모든 행이 모든 행과 짝지어져, 4행과 4행이 16행이 됩니다.
- **`DISTINCT`로 늘어난 행을 덮습니다.** 원인인 일대다 관계를 그대로 두면 합계는 여전히 틀릴 수 있습니다.
- **`= NULL`로 비교합니다.** `NULL`과 비교한 결과는 참도 거짓도 아니라서 한 행도 나오지 않습니다. `IS NULL`을 씁니다.

## 정리

1. 조인
   - `ON` 조건이 맞는 행끼리 옆으로 붙임
   - `INNER`는 짝 있는 행만, `LEFT`는 왼쪽 행 모두
2. 주의할 점
   - `LEFT JOIN`의 오른쪽 조건을 `WHERE`에 두면 짝 없는 행이 사라짐
   - 일대다 조인은 행과 합계를 부풀림
3. N+1 문제
   - 목록 1번 + 항목마다 1번
   - 조인이나 `IN` 한 번으로 묶음

## 퀴즈

<Quiz items={[
  {ask: '"부서별 인원수를 뽑되 인원이 0명인 부서도 보여 달라"는 요청입니다. 어떤 조인이 맞습니까?', opts: ['departments INNER JOIN users', 'users LEFT JOIN departments', 'departments LEFT JOIN users'], ans: 2, why: '남겨야 하는 것은 모든 부서이므로 departments를 왼쪽에 둡니다. 셀 때는 COUNT(*)가 아니라 COUNT(users.id)를 써야 빈 부서가 0으로 나옵니다.'},
  {ask: '주문과 주문 항목을 조인해 배송비(주문 테이블에 있음)를 합산했더니 실제보다 큽니다. 원인은 무엇입니까?', opts: ['항목 수만큼 주문 행이 반복돼 배송비가 여러 번 더해진다', 'INNER JOIN이 주문을 버려서 그렇다', '인덱스가 없어서 그렇다'], ans: 0, why: '일대다 조인에서 "하나" 쪽 열은 "여러 개" 수만큼 반복됩니다. 주문 단위로 먼저 합산해야 합니다.'},
]} />

## 영상으로 보기

- [[SQLD 모든 것] 16. 조인(JOIN): INNER JOIN, OUTER JOIN, CROSS JOIN](https://www.youtube.com/watch?v=y-L9EJx4Hck): 아이리포, 약 17분

<details>
<summary>더 깊이: DB가 조인하는 방법, 참고한 문서</summary>

DB는 조인을 실행할 때 대략 세 가지 방법 중 하나를 고릅니다.

- **Nested loop**: 왼쪽 행마다 오른쪽에서 짝을 찾습니다. 왼쪽이 작고 오른쪽에 [인덱스](./db-index.md)가 있을 때 좋습니다.
- **Hash join**: 작은 쪽으로 [해시 표](../data-structures/hash.md)를 만들고 큰 쪽을 훑으며 찾습니다.
- **Merge join**: 양쪽이 조인 키로 정렬돼 있으면 나란히 훑습니다.

PostgreSQL은 셋 다 쓰고, `EXPLAIN`에 어느 것을 골랐는지 나옵니다. 그림처럼 한 행씩 짝을 찾는 것은 결과를 이해하는 설명 방식이고, 실제 순서는 계획에 따라 다릅니다. `ORDER BY`가 없으면 결과 행 순서는 보장되지 않습니다.

참고한 문서 (2026년 12월 확인)

- PostgreSQL 조인: https://www.postgresql.org/docs/current/queries-table-expressions.html
- PostgreSQL 플래너의 조인 방식: https://www.postgresql.org/docs/current/planner-optimizer.html

</details>
