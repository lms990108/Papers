---
title: WAL (write-ahead log)
sidebar_position: 6
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import WalRecovery from '@site/src/components/viz/cs/db/WalRecovery';
import Term from '@site/src/components/Term';

<Term>WAL</Term>(write-ahead log)은 데이터를 고치기 전에 "무엇을 어떻게 바꾸는지"를 로그에 먼저 적는 방식입니다. DB가 `COMMIT` 성공이라고 답한 뒤에는 전원이 꺼져도 그 변경이 남는 것이 이 덕분입니다.

이런 상황에서 쓰입니다.

- **DB 서버가 갑자기 죽었다가 켜졌을 때**
- **복제본(replica)을 붙이거나 특정 시점으로 복원할 때**
- **DB 변경을 Kafka로 흘리는 CDC를 설정할 때**
- **디스크가 `pg_wal` 디렉터리 때문에 차오를 때**

## 문제점

DB는 테이블을 <Term k="DB 페이지">페이지</Term> 단위로 메모리에 올려 고칩니다. 글 하나를 쓰면 `posts` 테이블 페이지, 인덱스 페이지, 글 수를 담은 `users` 페이지까지 여러 곳이 바뀝니다. 이 페이지들을 커밋할 때마다 디스크의 제자리에 모두 쓰면 두 가지 문제가 생깁니다.

- **중간에 꺼지면 반만 남습니다.** 세 페이지 중 하나만 쓰고 전원이 나가면 글은 있는데 인덱스에는 없는 상태가 됩니다.
- **느립니다.** 흩어진 위치에 써야 하고, 8KB 페이지에서 몇 바이트만 바꿔도 통째로 씁니다.

그렇다고 메모리에만 두고 나중에 쓰면 그사이 꺼질 때 커밋한 내용이 사라집니다.

## 고치기 전에 로그부터

WAL의 규칙은 하나입니다. **데이터 파일에 변경을 쓰기 전에, 그 변경을 적은 로그가 먼저 디스크에 있어야 합니다.** 커밋할 때는 로그만 디스크에 확실히 내려쓰고, 데이터 페이지는 나중에 천천히 씁니다.

<Term>fsync</Term>는 운영체제 메모리에만 있는 내용을 디스크까지 보내고 끝날 때까지 기다리는 호출입니다. `write`만 하면 [page cache](../os/page-cache.md)에 머물 수 있어, 커밋은 `fsync`까지 마친 뒤에 성공을 알립니다.

아래에서 조회수를 120에서 121로 바꾸고, 데이터 파일에 쓰기 전에 전원이 꺼지는 경우를 따라가 보세요.

<WalRecovery />

## 꺼진 뒤의 복구

다시 켜진 DB는 사람이 손대지 않아도 이렇게 복구합니다.

1. **최근 <Term k="DB checkpoint">체크포인트</Term>를 찾습니다.** 그 이전 변경은 이미 데이터 파일에 있다고 보장됩니다.
2. **그 지점부터 로그를 순서대로 읽어 다시 적용합니다(redo).** 데이터 파일에 빠진 변경이 채워집니다.
3. **커밋하지 못한 트랜잭션의 변경은 보이지 않게 합니다.** PostgreSQL은 [MVCC](./transaction.md)의 옛 버전 덕분에 그냥 무시하고, InnoDB는 undo log로 되돌립니다.

커밋 기록이 로그에 있으면 살리고, 없으면 버립니다. 그래서 [원자성](./transaction.md)도 지켜집니다. 반대로 `COMMIT` 응답을 받기 전에 꺼졌다면, 로그에 커밋이 남았는지에 따라 반영됐을 수도 아닐 수도 있습니다. 애플리케이션이 재시도할 때 [멱등성](../distributed/idempotency.md)이 필요한 이유입니다.

체크포인트가 없으면 처음부터 모든 로그를 읽어야 합니다. PostgreSQL은 기본 5분마다(`checkpoint_timeout`) 또는 로그가 `max_wal_size`(기본 1GB)에 가까워지면 체크포인트를 합니다.

## 로그를 두 번 쓰는데 왜 빠른가

같은 변경을 로그에도 쓰고 데이터 파일에도 쓰는데 커밋은 빨라집니다. 이유는 **커밋 시점에 기다리는 쓰기**가 바뀌기 때문입니다.

- 로그는 파일 끝에 이어 붙이는 순차 쓰기입니다. 여기저기 찾아다니지 않습니다.
- 로그에는 바뀐 내용을 적으므로 보통 페이지 전체보다 작습니다.
- 동시에 온 커밋 여러 개를 `fsync` 한 번으로 묶을 수 있습니다.

예를 들어 커밋 100번이 각각 페이지 3개를 고친다고 합시다(설명용 계산).

```text
페이지를 바로 쓰기: 100 × 3 = 300곳에 흩어진 쓰기
WAL:                로그 파일 끝에 100건 이어 쓰기 (묶이면 fsync는 100번보다 적음)
```

데이터 페이지는 나중에 쓰되, 같은 페이지가 여러 번 바뀌었으면 마지막 모습을 한 번만 쓰면 됩니다. 다만 PostgreSQL은 쓰다 만 페이지에 대비해 체크포인트 뒤 처음 고치는 페이지는 로그에 통째로 적습니다.

## 복제와 CDC

로그에는 DB에 일어난 변경이 순서대로 들어 있습니다. 그래서 복구 말고도 쓰입니다.

- **[복제](../distributed/replication.md)**: PostgreSQL은 WAL을 다른 서버로 보내 똑같이 적용해 복제본을 만듭니다. MySQL은 InnoDB의 redo log와 별도인 binlog를 보냅니다.
- **시점 복구**: 백업에 그 뒤의 WAL을 원하는 시각까지 다시 적용합니다. 실수로 지운 직전으로 돌아갈 수 있습니다.
- **CDC**: <Term>CDC</Term> 도구는 로그를 읽어 INSERT, UPDATE, DELETE를 이벤트로 냅니다. [Kafka Connect와 CDC](../../infra/kafka/connect-cdc.md)에서 다룹니다.

```sql
-- PostgreSQL: 지금 WAL 위치와 설정 보기
SELECT pg_current_wal_lsn();
SHOW wal_level;            -- CDC(논리 복제)에는 logical이 필요
SHOW synchronous_commit;   -- 기본 on: 커밋이 WAL fsync를 기다림
```

## 흔한 실수

- **`pg_wal`의 파일을 직접 지웁니다.** 복구에 필요한 로그가 사라져 DB가 못 켜질 수 있습니다. 왜 쌓이는지(멈춘 <Term>replication slot</Term>, 실패하는 archive 등)를 고칩니다.
- **빠르게 하려고 `fsync = off`를 씁니다.** 전원 장애 때 데이터가 깨질 수 있습니다.
- **WAL이 백업이라고 생각합니다.** 기준이 되는 백업 없이 로그만으로는 복원할 수 없고, 같은 디스크에 있으면 함께 잃습니다.

## 정리

1. WAL
   - 데이터 파일보다 로그를 먼저 디스크에 씀
   - 커밋은 로그 `fsync`까지 끝나면 성공
2. 복구
   - 체크포인트부터 redo, 커밋 못 한 것은 버림
3. 빠른 이유와 다른 쓰임
   - 순차 쓰기와 묶음 `fsync`
   - 복제, 시점 복구, CDC

## 퀴즈

<Quiz items={[
  {ask: 'COMMIT 성공 응답을 받은 직후 DB 서버의 전원이 꺼졌습니다. 데이터 파일에는 아직 옛 값이 있습니다. 재시작하면 어떻게 됩니까? (기본 설정, 디스크는 정상)', opts: ['옛 값이 남는다', '로그를 다시 적용해 새 값이 된다', '관리자가 SQL을 다시 실행해야 한다'], ans: 1, why: '커밋 응답은 로그가 디스크에 내려간 뒤에 옵니다. 재시작할 때 체크포인트 이후의 로그를 redo합니다.'},
  {ask: '논리 복제를 받던 CDC 커넥터를 며칠 꺼 뒀더니 DB 디스크가 차고 있습니다. 가장 그럴듯한 원인은 무엇입니까?', opts: ['읽어 가지 않은 WAL을 replication slot이 붙잡고 있다', '인덱스가 너무 많다', 'MVCC가 꺼졌다'], ans: 0, why: 'slot은 받는 쪽이 읽지 못한 WAL을 지우지 않습니다. 커넥터를 다시 켜거나, 더 쓰지 않으면 slot을 지웁니다.'},
]} />

## 영상으로 보기

- [Write-Ahead Logs. The secret to fast database queries.](https://www.youtube.com/watch?v=s3hKYMOpp3E): Ben Dicken, 약 11분, 영어

<details>
<summary>더 깊이: synchronous_commit, 다른 곳의 WAL, 참고한 문서</summary>

**`synchronous_commit = off`** 는 PostgreSQL에서 커밋 응답을 `fsync` 전에 보냅니다. 장애 때 마지막 짧은 구간의 커밋을 잃을 수 있지만 DB가 깨지지는 않습니다. 잃어도 되는 로그성 데이터에만 씁니다.

**디스크가 거짓말하는 경우.** 저장 장치의 쓰기 캐시가 전원 보호 없이 "썼다"고 답하면 `fsync`를 해도 잃을 수 있습니다.

**같은 생각이 여러 곳에 있습니다.** Elasticsearch의 translog, SQLite의 WAL 모드, Kafka의 로그가 "먼저 순서대로 적고 나중에 반영한다"는 구조를 씁니다.

참고한 문서 (2026년 12월 확인)

- PostgreSQL WAL 소개: https://www.postgresql.org/docs/current/wal-intro.html
- PostgreSQL WAL 설정과 체크포인트: https://www.postgresql.org/docs/current/wal-configuration.html
- InnoDB redo log: https://dev.mysql.com/doc/refman/8.4/en/innodb-redo-log.html

</details>
