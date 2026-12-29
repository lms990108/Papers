---
title: 피지벡터 (pgvector)
sidebar_position: 1
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

pgvector는 PostgreSQL에 벡터 타입과 벡터 검색을 더해 주는 확장입니다. 새 서버를 띄우지 않고 쓰던 DB에 열 하나를 추가하면 됩니다. 문서, 권한, 벡터가 한 DB에 있으니 SQL 한 번으로 함께 조회합니다.

이런 상황에서 쓰입니다.

- **PostgreSQL을 이미 쓸 때**: 백업, 인증, 모니터링을 그대로 씁니다.
- **권한이 자주 바뀔 때**: 권한 테이블과 조인해 지금 볼 수 있는 문서만 찾습니다.
- **청크가 수백만 개 이하일 때**: 전용 DB를 따로 운영할 만큼 크지 않은 규모입니다.

## 배경

문서와 권한은 PostgreSQL에, 벡터는 전용 벡터 DB에 두었다고 하겠습니다. 문서를 지우는 코드는 두 곳을 차례로 고칩니다.

```text
1. PostgreSQL에서 문서 10을 지운다        → 성공
2. 벡터 DB에서 문서 10의 청크를 지운다     → 네트워크 오류로 실패
```

이제 검색하면 지운 문서의 문장이 나옵니다. 권한도 마찬가지입니다. 어떤 사람의 접근 권한을 거둬도 벡터 DB에 복사해 둔 권한 값이 바뀌기 전까지는 검색에 걸립니다. 두 저장소를 맞추려면 재시도와 대조 작업을 따로 만들어야 합니다.

벡터가 같은 DB에 있으면 두 삭제를 트랜잭션 하나로 묶습니다. 둘 다 되거나 둘 다 안 됩니다. 벡터 검색 부하까지 DB가 떠안는 것이 대가입니다.

## 설치

Docker에서는 확장이 들어 있는 이미지를 씁니다. tag의 `pg` 뒤 숫자가 PostgreSQL 버전입니다.

```bash
docker run -d --name pgvector -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=<PASSWORD> -v pgdata:/var/lib/postgresql --shm-size=1g pgvector/pgvector:<TAG>
```

데이터 폴더 위치는 PostgreSQL 18부터 `/var/lib/postgresql`이고, 17 이하 이미지는 `/var/lib/postgresql/data`에 연결합니다.

직접 설치한 PostgreSQL이라면 패키지를 깔고, RDS 같은 관리형 서비스라면 지원하는 확장 목록에 있는지 봅니다. 그다음 DB마다 한 번 켭니다.

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

## 테이블 만들고 검색하기

### 1. 테이블

```sql
CREATE TABLE documents (
  id     bigint PRIMARY KEY,
  title  text NOT NULL,
  dept   text NOT NULL
);

CREATE TABLE chunks (
  doc_id    bigint REFERENCES documents(id) ON DELETE CASCADE,
  seq       int,
  body      text NOT NULL,
  embedding vector(1024) NOT NULL,
  PRIMARY KEY (doc_id, seq)
);
```

`vector(1024)`의 숫자는 임베딩 차원입니다. `ON DELETE CASCADE` 덕분에 문서를 지우면 청크와 벡터도 함께 지워집니다.

### 2. 넣기

벡터는 대괄호로 묶은 문자열로 넣습니다. 재시도해도 중복되지 않게 <Term>upsert</Term>로 씁니다.

```sql
INSERT INTO chunks (doc_id, seq, body, embedding)
VALUES (10, 0, '연차는 3일 전에 신청한다', '[0.12, -0.03, ...]')
ON CONFLICT (doc_id, seq)
DO UPDATE SET body = EXCLUDED.body, embedding = EXCLUDED.embedding;
```

`...` 자리에는 1024개 숫자가 모두 들어갑니다. 실제로는 Python에서 `pgvector` 패키지로 배열을 그대로 넘깁니다.

### 3. 찾기

```sql
SELECT d.title, c.body, 1 - (c.embedding <=> :q) AS similarity
FROM chunks c
JOIN documents d ON d.id = c.doc_id
WHERE d.dept = 'HR'
ORDER BY c.embedding <=> :q
LIMIT 5;
```

`:q`는 질문 벡터입니다. `<=>`는 코사인 거리라서 **작을수록 비슷합니다.** 흔히 쓰는 유사도로 바꾸려면 1에서 뺍니다. 거리가 0.2면 유사도는 1 − 0.2 = 0.8입니다.

| 연산자 | 뜻 | 인덱스를 만들 때 쓰는 이름 |
| --- | --- | --- |
| `<=>` | 코사인 거리 | `vector_cosine_ops` |
| `<->` | 직선 거리(L2) | `vector_l2_ops` |
| `<#>` | 내적에 음수를 붙인 값 | `vector_ip_ops` |

내적은 클수록 비슷한데 PostgreSQL의 인덱스는 작은 값부터 찾으므로 음수로 돌려줍니다.

## 인덱스

인덱스가 없으면 모든 행의 거리를 계산합니다. 정확하지만 행이 늘수록 느려집니다. 얼마나 읽는지 계산해 보면 이렇습니다.

```text
벡터 하나    4바이트 × 1024차원 + 8바이트 = 4,104바이트
1만 행       4,104 × 10,000     = 약 41MB
100만 행     4,104 × 1,000,000  = 약 4.1GB
```

1만 행이면 인덱스 없이도 쓸 만하고 100만 행이면 질문마다 4GB를 읽게 됩니다. 이때 가까운 것을 어림해 빨리 찾는 <Term>HNSW</Term> 인덱스를 만듭니다.

```sql
CREATE INDEX CONCURRENTLY chunks_embedding_idx
ON chunks USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
```

- `CONCURRENTLY`는 만드는 동안에도 쓰기를 막지 않습니다. 운영 중인 테이블에는 꼭 붙입니다.
- 데이터를 먼저 다 넣고 만드는 쪽이 훨씬 빠릅니다.
- 만드는 동안 그래프가 `maintenance_work_mem` 안에 들어가야 빠릅니다. 이 세션에서만 크게 잡습니다. Docker라면 이 값이 위에서 준 `--shm-size`를 넘지 않게 합니다.

```sql
SET maintenance_work_mem = '1GB';
SELECT phase, blocks_done, blocks_total FROM pg_stat_progress_create_index;   -- 다른 세션에서 진행 확인
```

어림해서 찾으므로 가끔 빠뜨립니다. 검색할 때 살펴보는 후보 수 `hnsw.ef_search`(기본 40)를 올리면 덜 빠뜨리고 느려집니다.

```sql
BEGIN;
SET LOCAL hnsw.ef_search = 100;
SELECT ... ORDER BY embedding <=> :q LIMIT 5;
COMMIT;
```

`SET LOCAL`은 이 트랜잭션에만 적용됩니다. 그냥 `SET`을 쓰면 connection pool에서 같은 연결을 받은 다른 요청에도 남습니다.

### 인덱스를 타는지 확인하기

`EXPLAIN (ANALYZE, BUFFERS)`를 쿼리 앞에 붙입니다. `Index Scan using chunks_embedding_idx`가 보이면 탄 것이고, `Seq Scan`이면 전부 읽은 것입니다. 타지 않을 때는 이 순서로 봅니다.

1. **연산자가 다릅니다.** `vector_cosine_ops`로 만든 인덱스는 `<=>`에만 쓰입니다.
2. **`ORDER BY`에 계산식을 썼습니다.** `ORDER BY 1 - (embedding <=> :q) DESC`는 인덱스를 쓰지 못합니다. 거리 연산자만 오름차순으로 적습니다.
3. **`LIMIT`이 없습니다.**
4. **행이 적습니다.** 전부 읽는 편이 빠르다고 PostgreSQL이 판단한 것이라 정상입니다.

## 필터와 함께 쓰기

pgvector의 HNSW는 가까운 행을 먼저 꺼내고 `WHERE`를 나중에 확인합니다. 후보 40개를 꺼냈는데 조건에 맞는 행이 전체의 10%라면 평균 4개만 남습니다. `LIMIT 5`를 채우지 못합니다.

| 상황 | 방법 |
| --- | --- |
| 조건에 맞는 행이 적음(수천 개) | 조건 열에 일반 인덱스. 맞는 행만 골라 정확히 비교 |
| 결과가 모자람 | iterative scan. 모자라면 인덱스를 더 훑음. 1.0부터 기본으로 켜짐 |
| 값이 몇 종류뿐 | 값마다 부분 인덱스 `CREATE INDEX ... WHERE (dept = 'HR')` |
| 값이 많고 늘 그 값으로 거름 | 그 열로 테이블 파티셔닝 |

버전이 1.0보다 낮으면 iterative scan을 직접 켭니다.

```sql
SET hnsw.iterative_scan = strict_order;
```

## 운영에서 챙길 것

- **메모리**: 인덱스가 `shared_buffers`와 OS 캐시에 들어가야 빠릅니다. 인덱스 크기는 `SELECT pg_size_pretty(pg_relation_size('chunks_embedding_idx'));`로 봅니다.
- **차원 한도**: `vector` 타입의 인덱스는 2,000차원까지입니다. 3,072차원 모델이면 절반 크기로 저장하는 `halfvec`(4,000차원까지)을 쓰거나 모델의 차원 줄이기 옵션을 씁니다.
- **VACUUM**: 지우고 고치기를 되풀이하면 HNSW 인덱스의 VACUUM이 오래 걸립니다. 공식 문서는 `REINDEX INDEX CONCURRENTLY`를 먼저 하고 VACUUM하라고 권합니다.
- **부하 분리**: 검색이 서비스 쿼리를 느리게 하면 읽기 복제본에서 검색합니다. 그래도 부족하면 [Qdrant](./qdrant.md)나 [Milvus](./milvus.md)로 나눕니다.

## 정리

1. PostgreSQL에 벡터 열을 더하는 확장
   - 문서·권한과 한 트랜잭션, 한 쿼리
   - 검색 부하도 같은 DB가 부담
2. 검색은 `ORDER BY 거리 LIMIT n`
   - `<=>`는 거리라 작을수록 비슷
   - 인덱스의 연산자 이름과 쿼리의 연산자가 같아야 함
3. HNSW 인덱스
   - 데이터를 넣은 뒤 `CONCURRENTLY`로 생성
   - 덜 빠뜨리려면 `ef_search`를 올림
   - 필터로 결과가 모자라면 iterative scan, 부분 인덱스

## 퀴즈

<Quiz items={[
  {ask: 'vector_l2_ops로 HNSW 인덱스를 만들고 ORDER BY embedding <=> :q LIMIT 5로 찾으니 느립니다. 원인은 무엇입니까?', opts: ['쿼리는 코사인 거리인데 인덱스는 L2용이라 쓰이지 않는다', 'LIMIT이 너무 작다', 'ef_search가 너무 작다'], ans: 0, why: '인덱스는 만들 때 정한 거리에만 쓰입니다. vector_cosine_ops로 다시 만들거나 쿼리를 <->로 바꿉니다. EXPLAIN에서 Seq Scan으로 보입니다.'},
  {ask: '청크 300만 개 중 dept가 HR인 것은 2,000개입니다. HR만 자주 검색합니다. 무엇부터 해 봅니까?', opts: ['ef_search를 10,000으로 올린다', '전용 벡터 DB로 옮긴다', 'dept 열에 일반 인덱스를 만들어 2,000개만 정확히 비교한다'], ans: 2, why: '2,000개는 4,104바이트씩 약 8MB라 전부 비교해도 빠르고, 어림이 아니라 빠뜨리는 것도 없습니다.'},
]} />

## 영상으로 보기

- [PostgreSQL 인기비결! AI 시대에도 강력한 이유는?](https://www.youtube.com/watch?v=g8R_bCmXtJY): 토크아이티, 약 7분

<details>
<summary>더 깊이: IVFFlat, 하이브리드 검색, 참고한 문서</summary>

**IVFFlat은 벡터를 여러 묶음으로 나눠 두고 가까운 묶음만 보는 인덱스입니다.** HNSW보다 빨리 만들어지고 메모리를 적게 쓰지만, 같은 속도에서 더 많이 빠뜨립니다. 묶음의 중심을 데이터에서 구하므로 반드시 데이터를 넣은 뒤 만듭니다. 묶음 수 `lists`는 100만 행까지 행 수 ÷ 1000, 그보다 크면 행 수의 제곱근이 문서의 출발점입니다. 50만 행이면 500, 400만 행이면 2,000입니다.

**키워드 검색과 합칠 때는** PostgreSQL의 전문 검색 결과와 벡터 검색 결과를 각각 뽑아 순위로 합칩니다(<Term>RRF</Term>). 기본 전문 검색은 한국어 형태소를 나누지 못해 별도 확장이 필요합니다. 합치는 계산은 [필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md)에 있습니다.

참고한 문서 (2026년 12월 확인, 1.0 기준. SQL은 문서로 확인했고 서버에서 실행해 보지는 않았습니다)

- pgvector README: https://github.com/pgvector/pgvector
- pgvector-python: https://github.com/pgvector/pgvector-python
- CREATE INDEX: https://www.postgresql.org/docs/current/sql-createindex.html

</details>
