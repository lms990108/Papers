---
title: 잠금 (lock)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import LostUpdate from '@site/src/components/viz/cs/db/LostUpdate';
import Term from '@site/src/components/Term';

<Term k="DB 잠금">잠금</Term>은 한 트랜잭션이 고치는 중인 데이터를 다른 트랜잭션이 동시에 고치지 못하게 잠깐 잡아 두는 장치입니다. 여러 요청이 같은 행을 바꾸는 서비스에서 값이 사라지거나 두 번 처리되는 일을 막습니다.

이런 상황에서 쓰입니다.

- **조회수, 재고, 잔액처럼 같은 행을 동시에 고칠 때**
- **두 사람이 같은 문서를 편집해 저장할 때**
- **worker 여러 개가 작업 테이블에서 일감을 하나씩 가져갈 때**
- **로그에 `deadlock detected`가 나올 때**

## 문제점

글을 열 때마다 애플리케이션이 조회수를 읽어 1을 더해 저장합니다. 혼자 쓸 때는 잘 됩니다. 두 요청이 겹치면 이렇게 됩니다.

<LostUpdate />

한쪽의 증가가 덮였습니다. 이를 <Term>갱신 유실</Term>이라고 합니다. [트랜잭션](./transaction.md)으로 감싸도 기본 격리 수준(PostgreSQL의 Read committed)에서는 막히지 않습니다. 둘 다 커밋 전의 120을 정상적으로 읽었기 때문입니다. 코드에서 생기는 같은 모양의 문제는 [경쟁 상태](../os/race-condition.md)에서 다룹니다.

## 먼저 한 문장으로

읽기와 계산을 DB에 맡기면 가장 간단합니다.

```sql
UPDATE posts SET views = views + 1 WHERE id = 1;
```

`UPDATE`는 고치는 행을 자동으로 잠급니다. 두 번째 요청은 첫 번째가 커밋할 때까지 기다렸다가 새 값 121에 1을 더합니다. 결과는 122입니다. 덧셈, 차감처럼 SQL로 쓸 수 있으면 이것으로 끝납니다. 재고는 `WHERE stock >= 1`을 붙이고 고쳐진 행이 0이면 품절로 처리합니다.

읽은 값을 보고 애플리케이션에서 복잡한 판단을 해야 하면 다음 두 방법 중 하나를 씁니다.

## SELECT FOR UPDATE: 먼저 잠근다

<Term>비관적 잠금</Term>은 읽을 때부터 행을 잠급니다. PostgreSQL과 MySQL의 문법입니다(SQLite에는 없습니다).

```sql
BEGIN;
SELECT views FROM posts WHERE id = 1 FOR UPDATE;   -- 행을 잠금
-- 애플리케이션이 값을 보고 판단
UPDATE posts SET views = 121 WHERE id = 1;
COMMIT;                                            -- 잠금이 풀림
```

B가 같은 `SELECT ... FOR UPDATE`를 실행하면 A가 커밋할 때까지 기다린 뒤 121을 읽습니다. `FOR UPDATE`가 없는 일반 `SELECT`는 막히지 않고 이전 값을 읽습니다. 그래서 읽고 나서 고치는 **모든** 경로가 `FOR UPDATE`를 써야 합니다.

일감 가져가기에는 `FOR UPDATE SKIP LOCKED`를 씁니다. 남이 잠근 행은 건너뛰고 다음 행을 잠그므로 worker끼리 기다리지 않습니다(PostgreSQL, MySQL 8).

## version 열: 저장할 때 확인한다

<Term>낙관적 잠금</Term>은 잠그지 않습니다. 읽을 때 version을 같이 가져오고, 저장할 때 그 version이 그대로인지 조건으로 겁니다. `posts`에 `version` 열(처음 값 1)을 추가합니다. 두 사람이 1번 글을 version 1로 열었습니다.

```sql
-- 첫 번째 저장: 1행이 바뀜, version은 2가 됨
UPDATE posts SET title = '배포 절차 안내 (수정)', version = version + 1
WHERE id = 1 AND version = 1;

-- 두 번째 저장: 0행이 바뀜
UPDATE posts SET title = '배포 절차 v2', version = version + 1
WHERE id = 1 AND version = 1;
```

바뀐 행 수가 0이면 그사이 누가 저장한 것입니다. 최신 내용을 다시 읽어 재시도하거나 사용자에게 알립니다. SQLite에서 위 두 문장을 실행하면 바뀐 행 수가 차례로 1, 0입니다. HTTP API에서는 `ETag`와 `If-Match`로 같은 일을 합니다.

## 언제 무엇을

| 상황 | 방법 |
| --- | --- |
| 값을 더하거나 빼기만 함 | `UPDATE ... SET x = x + 1` |
| 같은 행의 충돌이 잦고, 판단 뒤 반드시 써야 함 | `SELECT ... FOR UPDATE` |
| 충돌이 드물고, 사람이 화면을 오래 들여다봄 | version 열 |

사람이 편집 화면을 열어 둔 몇 분 동안 DB 트랜잭션을 열어 둘 수는 없습니다. 이럴 때는 version 열이 맞습니다.

## 데드락

잠금을 둘 이상 잡을 때 순서가 엇갈리면 <Term>데드락</Term>이 생깁니다.

| 시간 | 트랜잭션 A | 트랜잭션 B |
| --- | --- | --- |
| 1 | 글 1 UPDATE (1을 잠금) | |
| 2 | | 글 2 UPDATE (2를 잠금) |
| 3 | 글 2 UPDATE: B를 기다림 | |
| 4 | | 글 1 UPDATE: A를 기다림 |

서로 상대가 끝나기를 기다리므로 영원히 끝나지 않습니다. PostgreSQL과 InnoDB는 이를 감지해 한쪽을 오류로 실패시킵니다. 남은 쪽은 진행합니다. 대책은 두 가지입니다.

- **잠그는 순서를 통일합니다.** 모두 id가 작은 것부터 잠그면 B는 1번에서 기다릴 뿐 2번을 먼저 쥐지 않습니다.
- **실패하면 트랜잭션 전체를 재시도합니다.** 순서를 다 맞추기는 어려우므로 함께 둡니다.

## 흔한 실수

- **`FOR UPDATE`를 트랜잭션 밖에서 씁니다.** autocommit이면 문장이 끝나는 즉시 잠금이 풀립니다.
- **조건 열에 인덱스가 없습니다.** InnoDB는 훑은 인덱스 범위를 잠그므로, 인덱스가 없으면 훨씬 많은 행이 잠깁니다.
- **애플리케이션 메모리의 lock만 겁니다.** 서버가 두 대면 서로의 lock을 모릅니다. DB에서 막아야 합니다.

## 정리

1. 갱신 유실
   - 읽고 계산해 쓰는 사이에 남이 끼어듦
2. 막는 방법
   - 가능하면 `UPDATE` 한 문장
   - 충돌이 잦으면 `FOR UPDATE`, 드물면 version 열
3. 데드락
   - 잠그는 순서를 통일하고, 실패한 트랜잭션은 재시도

## 퀴즈

<Quiz items={[
  {ask: '사용자가 위키 문서를 열어 10분 동안 고친 뒤 저장합니다. 다른 사람의 저장을 덮지 않으려면 무엇이 맞습니까?', opts: ['문서를 열 때 FOR UPDATE를 걸고 저장할 때까지 트랜잭션을 유지한다', '저장할 때 version이 같은지 확인하는 낙관적 잠금', '아무것도 하지 않아도 트랜잭션이 막아 준다'], ans: 1, why: '사람이 고치는 긴 시간 동안 트랜잭션과 연결을 붙잡을 수 없습니다. 저장 시점에 version을 비교해 충돌을 알립니다.'},
  {ask: '계좌 이체 코드가 가끔 deadlock 오류를 냅니다. 보내는 계좌를 먼저, 받는 계좌를 나중에 잠급니다. 무엇을 바꿔야 합니까?', opts: ['항상 계좌 id가 작은 쪽부터 잠그고, 실패하면 재시도한다', '격리 수준을 Read uncommitted로 낮춘다', '잠금을 모두 없앤다'], ans: 0, why: 'A→B 이체와 B→A 이체가 겹치면 잠그는 순서가 반대가 됩니다. 순서를 id로 통일하면 서로 기다리는 고리가 생기지 않습니다.'},
]} />

## 영상으로 보기

- [[10분 테코톡] 우주의 낙관적인 락, 비관적인 락](https://www.youtube.com/watch?v=era8W7q3CeQ): 우아한테크, 약 10분

<details>
<summary>더 깊이: 잠금의 종류, advisory lock, 참고한 문서</summary>

**공유 잠금과 배타 잠금.** `FOR SHARE`는 여럿이 함께 잡을 수 있고 수정만 막습니다. `FOR UPDATE`는 하나만 잡습니다. PostgreSQL은 키를 바꾸지 않는 `UPDATE`에 더 약한 `FOR NO KEY UPDATE`를 잡습니다.

**기다리지 않기.** `FOR UPDATE NOWAIT`는 잠겨 있으면 바로 오류를 냅니다. `lock_timeout`(PostgreSQL), `innodb_lock_wait_timeout`(MySQL)으로 대기 시간을 제한합니다.

**Advisory lock.** 행이 아닌 "일" 자체(예: 야간 배치 하나만 실행)를 잠그고 싶으면 PostgreSQL의 `pg_advisory_lock`, MySQL의 `GET_LOCK`을 씁니다.

참고한 문서 (2026년 12월 확인)

- PostgreSQL 명시적 잠금: https://www.postgresql.org/docs/current/explicit-locking.html
- PostgreSQL SELECT의 잠금 절: https://www.postgresql.org/docs/current/sql-select.html
- InnoDB 잠금: https://dev.mysql.com/doc/refman/8.4/en/innodb-locking.html

</details>
