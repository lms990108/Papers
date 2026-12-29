---
title: 트랜잭션 (transaction)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import IsolationTimeline from '@site/src/components/viz/cs/db/IsolationTimeline';
import Term from '@site/src/components/Term';

<Term k="DB 트랜잭션">트랜잭션</Term>은 여러 SQL을 하나로 묶어 전부 반영하거나 전부 취소하게 하는 단위입니다. 중간까지만 반영된 상태가 남지 않게 하고, 동시에 도는 다른 작업이 어중간한 값을 보지 않게 합니다.

이런 상황에서 쓰입니다.

- **주문 저장과 재고 차감처럼 함께 성공해야 하는 쓰기**
- **배치 작업이 중간에 실패해 데이터가 반쯤 바뀌었을 때**
- **같은 요청 안에서 두 번 읽은 값이 달라졌을 때**
- **에이전트의 도구가 DB를 여러 번 고치다 실패할 수 있을 때**

## 문제점

게시판에서 글을 쓰면 `posts`에 행을 넣고, 작성자의 글 수 `users.post_count`를 1 올린다고 합시다. 두 문장을 따로 실행하다가 첫 문장 뒤에 서버가 죽으면, 글은 있는데 글 수는 그대로입니다. 어느 쪽이 맞는지 나중에는 알기 어렵습니다.

```sql
BEGIN;
INSERT INTO posts (id, user_id, title) VALUES (5, 4, '첫 글');
UPDATE users SET post_count = post_count + 1 WHERE id = 4;
COMMIT;
```

`COMMIT`이 성공해야 두 변경이 확정됩니다. 그 전에 오류가 나서 `ROLLBACK`하거나 연결이 끊기면 둘 다 없던 일이 됩니다. SQLite에서 위의 두 문장을 실행한 뒤 `ROLLBACK`하면 글은 다시 4건이고 최민의 글 수는 0입니다. 확정하는 일을 <Term>커밋</Term>, 취소하는 일을 <Term>롤백</Term>이라고 합니다.

## ACID

트랜잭션이 약속하는 네 가지를 첫 글자로 ACID라고 부릅니다.

| 이름 | 뜻 | 게시판에서 |
| --- | --- | --- |
| Atomicity(원자성) | 전부 되거나 전부 안 됨 | 글만 저장되고 글 수가 빠지는 일이 없음 |
| Consistency(일관성) | 정한 규칙을 깨지 않음 | 없는 작성자의 글은 거절 |
| Isolation(격리성) | 동시 작업끼리 간섭을 제한 | 커밋 전 글 수는 남에게 안 보임 |
| Durability(지속성) | 커밋한 것은 남음 | 커밋 직후 전원이 꺼져도 유지 |

지속성은 [WAL](./wal.md)이, 격리성은 아래의 격리 수준과 [잠금](./db-lock.md)이 맡습니다.

## 격리 수준

격리를 완벽하게 하려면 동시 작업을 차례로 돌린 것처럼 만들어야 하고, 그만큼 기다리거나 다시 해야 합니다. 그래서 DB는 어디까지 허용할지 <Term>격리 수준</Term>으로 고르게 합니다. 약하면 아래 세 가지 현상이 생길 수 있습니다.

**Dirty read**: 커밋하지 않은 값을 읽습니다.

| 시간 | 트랜잭션 A | 트랜잭션 B |
| --- | --- | --- |
| 1 | | 조회수 120 → 999로 UPDATE |
| 2 | 조회수 읽기 → 999 | |
| 3 | | ROLLBACK |

A는 한 번도 존재한 적 없는 999를 읽었습니다.

**Non-repeatable read**: 같은 행을 두 번 읽는데 값이 다릅니다. 사이에 다른 트랜잭션이 고치고 커밋한 경우입니다.

**Phantom read**: 같은 조건으로 두 번 찾는데 행의 집합이 다릅니다. 사이에 다른 트랜잭션이 조건에 맞는 행을 넣거나 지운 경우입니다. 댓글 수를 두 번 세는 아래 예가 여기에 해당합니다.

<IsolationTimeline />

SQL 표준은 네 수준을 둡니다. 표의 "가능"은 표준이 허용한다는 뜻이고 DB에 따라 더 엄격하게 막기도 합니다.

| 격리 수준 | dirty read | non-repeatable read | phantom read |
| --- | --- | --- | --- |
| Read uncommitted | 가능 | 가능 | 가능 |
| Read committed | 막음 | 가능 | 가능 |
| Repeatable read | 막음 | 막음 | 가능 |
| Serializable | 막음 | 막음 | 막음 |

그림의 `REPEATABLE READ`가 3을 읽은 것은 PostgreSQL과 InnoDB가 트랜잭션의 처음 읽은 모습을 계속 보여 주기 때문입니다.

기본값은 DB마다 다릅니다.

- **PostgreSQL**: `Read committed`. 문장마다 그 시점까지 커밋된 값을 봅니다. `Read uncommitted`를 골라도 `Read committed`처럼 동작하고, `Repeatable read`는 phantom read까지 막습니다.
- **MySQL InnoDB**: `REPEATABLE READ`. 일반 `SELECT`는 트랜잭션에서 처음 읽은 시점의 모습을 계속 봅니다.

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ;   -- PostgreSQL 문법
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;   -- MySQL: 다음 트랜잭션에 적용
```

PostgreSQL의 `Repeatable read` 이상에서는 내가 시작한 뒤 남이 고친 행을 고치려 하면 `could not serialize access due to concurrent update` 오류가 납니다. 트랜잭션 전체를 처음부터 다시 실행해야 합니다.

## MVCC

읽는 쪽과 쓰는 쪽이 서로 기다리지 않는 것은 <Term>MVCC</Term> 덕분입니다. DB는 행을 고칠 때 이전 버전을 바로 버리지 않고 남겨 둡니다. 읽는 트랜잭션은 자기 시점에 커밋돼 있던 버전을 골라 읽습니다. B가 고치는 중이어도 A는 이전 값을 읽고 지나갑니다. 대신 쓰지 않게 된 옛 버전을 치워야 합니다(PostgreSQL의 `VACUUM`, InnoDB의 purge). 그래서 트랜잭션을 오래 열어 두면 옛 버전이 쌓입니다.

## 흔한 실수

- **트랜잭션 안에서 외부 API나 LLM을 호출합니다.** 수십 초 동안 잠금과 옛 버전이 남습니다. 호출을 마치고 트랜잭션을 여는 쪽이 낫습니다.
- **트랜잭션이 DB 밖의 일도 취소한다고 생각합니다.** 이미 보낸 메일과 결제 요청은 롤백되지 않습니다. [멱등성](../distributed/idempotency.md) 설계가 따로 필요합니다.
- **autocommit을 모른 채 씁니다.** `BEGIN` 없이 실행한 문장은 보통 하나하나가 따로 커밋됩니다. 라이브러리 기본값을 확인합니다.

## 정리

1. 트랜잭션
   - `BEGIN` 뒤의 변경을 `COMMIT`으로 확정하거나 `ROLLBACK`으로 취소
   - ACID: 원자성, 일관성, 격리성, 지속성
2. 격리 수준
   - dirty, non-repeatable, phantom read를 어디까지 막는지의 선택
   - PostgreSQL 기본 Read committed, InnoDB 기본 Repeatable read
3. MVCC
   - 옛 버전을 남겨 읽기와 쓰기가 서로 안 기다림
   - 긴 트랜잭션은 피함

## 퀴즈

<Quiz items={[
  {ask: 'PostgreSQL 기본 설정의 한 트랜잭션에서 잔여 좌석을 두 번 조회했는데 값이 다릅니다. 어떻게 설명할 수 있습니까?', opts: ['버그다. 트랜잭션 안에서는 항상 같은 값이 나온다', 'Read committed라서 문장마다 최신 커밋 값을 보기 때문이다', '커밋 전의 다른 트랜잭션 값이 보인 것이다'], ans: 1, why: 'Read committed는 문장이 시작할 때까지 커밋된 값을 봅니다. 같은 모습으로 계속 읽어야 하면 Repeatable read를 씁니다. 커밋 전 값은 PostgreSQL에서 보이지 않습니다.'},
  {ask: '주문을 저장하고 확인 메일을 보낸 뒤 재고 차감에서 실패해 롤백했습니다. 결과는 무엇입니까?', opts: ['주문과 메일이 모두 취소된다', '주문은 취소되지만 메일은 이미 나갔다', '주문만 남는다'], ans: 1, why: '롤백은 DB 안의 변경만 되돌립니다. 메일 같은 바깥 작업은 커밋이 성공한 뒤에 보내는 쪽이 안전합니다.'},
]} />

## 영상으로 보기

- [DB 트랜잭션 격리 수준 제대로 이해하기 - 1편](https://www.youtube.com/watch?v=sDSU8KrOcxc): 10x 개발자, 약 14분

<details>
<summary>더 깊이: Serializable과 write skew, InnoDB의 잠금 읽기, 참고한 문서</summary>

**Write skew.** Repeatable read에서도 두 트랜잭션이 각자 같은 조건을 확인하고 서로 다른 행을 고치면 규칙이 깨질 수 있습니다. 당직자가 최소 한 명이어야 하는데 두 사람이 "다른 한 명이 있으니 나는 빠진다"를 동시에 하는 경우입니다. Serializable은 이런 경우 한쪽을 오류로 실패시키거나 기다리게 합니다. 애플리케이션은 재시도해야 합니다.

**InnoDB의 잠금 읽기.** `SELECT ... FOR UPDATE`와 `UPDATE`는 처음 시점의 모습이 아니라 최신 커밋 값을 읽고, 범위 조건에서는 행 사이의 틈까지 잠가(gap lock) 끼어드는 INSERT를 막습니다. 한 트랜잭션에서 일반 `SELECT`와 잠금 읽기를 섞으면 서로 다른 값을 볼 수 있습니다.

참고한 문서 (2026년 12월 확인)

- PostgreSQL 격리 수준: https://www.postgresql.org/docs/current/transaction-iso.html
- MySQL InnoDB 격리 수준: https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html

</details>
