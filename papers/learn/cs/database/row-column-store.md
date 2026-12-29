---
title: 행 저장과 열 저장 (row store, column store)
sidebar_position: 7
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import RowColumnLayout from '@site/src/components/viz/cs/db/RowColumnLayout';
import Term from '@site/src/components/Term';

표는 2차원이지만 디스크는 한 줄로 이어진 공간입니다. 그래서 DB는 행끼리 붙여 놓을지(<Term>행 지향</Term>), 열끼리 붙여 놓을지(<Term>열 지향</Term>) 정해야 합니다. 이 선택이 "한 건 조회"와 "전체 집계" 중 어느 쪽이 빠른지를 가릅니다.

이런 상황에서 쓰입니다.

- **서비스 DB에서 통계 쿼리를 돌렸더니 서비스까지 느려질 때**
- **분석용으로 어떤 DB나 파일 형식을 쓸지 고를 때**
- **LLM 호출 로그, 평가 결과처럼 쌓이는 데이터를 집계할 때**
- **[Parquet](../../infra/parquet.md) 파일이 왜 작고 빨리 읽히는지 궁금할 때**

## 한계

게시글 전체의 조회수 합계를 냅니다.

```sql
SELECT SUM(views) FROM posts;   -- 120 + 340 + 95 + 210 = 765
```

필요한 것은 `views` 열 하나입니다. 그런데 PostgreSQL, MySQL처럼 행 지향인 DB는 `id`, 작성자, 제목, 본문, `views`를 한 덩어리로 저장합니다. 디스크는 <Term k="DB 페이지">페이지</Term> 단위로 읽으므로 조회수를 꺼내려면 옆에 붙은 본문까지 함께 읽힙니다.

<RowColumnLayout />

## 읽는 양 계산

글 100만 건, 한 행이 약 1,000바이트, 그중 `views`가 8바이트라고 가정합니다(설명용 값, 압축과 부가 정보는 뺌).

```text
행 지향: 1,000,000 × 1,000바이트 = 1,000,000,000바이트 ≈ 1GB
열 지향: 1,000,000 ×     8바이트 =     8,000,000바이트 ≈ 8MB
비율:    1GB ÷ 8MB = 125
```

열 지향은 125분의 1만 읽습니다. 반대로 글 한 건을 통째로 보는 경우를 봅니다. 열이 6개라고 합시다.

```sql
SELECT * FROM posts WHERE id = 2;
```

| | 행 지향 | 열 지향 |
| --- | --- | --- |
| 읽는 곳 | 그 행이 있는 페이지 1곳 | 열마다 따로, 6곳 |
| 한 건 INSERT | 한곳에 행을 붙임 | 6개 열 구간에 나눠 씀 |

(행 지향에서 이 한 곳을 바로 찾는 것은 [인덱스](./db-index.md)의 몫입니다.) 열 지향은 한 건씩 쓰고 고치는 일에 불리해서, 보통 데이터를 모아서 한꺼번에 넣습니다.

## 압축이 잘 된다

열끼리 모으면 같은 종류의 값이 이어집니다. 종류가 적거나 반복되는 열은 크게 줄어듭니다. 부서 이름 열을 예로 듭니다.

```text
원래:        개발팀 개발팀 개발팀 개발팀 인사팀 인사팀 영업팀
사전으로:    개발팀=0, 인사팀=1, 영업팀=2  →  0 0 0 0 1 1 2
반복 줄이기: (0 × 4번) (1 × 2번) (2 × 1번)
```

긴 문자열 대신 작은 번호를 저장하고, 이어지는 같은 번호는 "값과 횟수"로 적습니다(<Term>RLE</Term>). 읽는 바이트가 줄어 디스크 읽기도 함께 줄어듭니다. 원리는 [압축](../computer/compression.md)에서 다룹니다. 행 지향에서는 이름, 제목, 숫자가 번갈아 놓여 이런 반복이 잘 모이지 않습니다.

## OLTP와 OLAP

두 방식은 일의 종류에 맞춰 나뉩니다.

| | <Term>OLTP</Term> | <Term>OLAP</Term> |
| --- | --- | --- |
| 하는 일 | 글 쓰기, 조회, 수정 | 합계, 추이, 비교 |
| 한 번에 만지는 양 | 적은 행의 여러 열 | 많은 행의 적은 열 |
| 맞는 저장 방식 | 행 지향 | 열 지향 |
| 예 | PostgreSQL, MySQL | ClickHouse, DuckDB, BigQuery |

흔한 구성은 서비스 데이터는 행 지향 DB에 두고, 분석할 데이터는 [CDC](../../infra/kafka/connect-cdc.md)나 배치로 열 지향 저장소에 복사하는 것입니다. 무거운 집계가 서비스 DB의 자원을 뺏지 않습니다. 복사본은 원본보다 조금 늦습니다.

파일 몇 개를 분석하는 정도면 서버 없이 DuckDB로 충분합니다.

```sql
-- DuckDB 문법: Parquet에서 필요한 열만 읽어 집계
SELECT model, COUNT(*), SUM(total_tokens)
FROM 'llm_calls.parquet'
GROUP BY model;
```

## 흔한 실수

- **열 지향 DB를 서비스의 주 DB로 씁니다.** 한 건씩 자주 고치는 일에는 맞지 않습니다.
- **열 지향에서도 `SELECT *`를 씁니다.** 모든 열을 읽어 장점이 사라집니다. 필요한 열만 적습니다.
- **처음부터 분석 저장소를 둡니다.** 데이터가 작으면 행 지향 DB와 [인덱스](./db-index.md), 읽기 [복제본](../distributed/replication.md)으로 충분할 수 있습니다.

## 정리

1. 저장 방식
   - 행 지향은 한 행을 붙여 둠: 한 건 읽기와 쓰기에 유리
   - 열 지향은 한 열을 붙여 둠: 집계에 유리
2. 압축
   - 같은 종류의 값이 이어져 사전과 RLE가 잘 먹힘
3. 용도
   - OLTP는 행 지향, OLAP는 열 지향
   - 둘을 함께 쓸 때는 복사 지연이 있음

## 퀴즈

<Quiz items={[
  {ask: 'LLM 호출 기록 5억 건에서 "모델별 월간 token 합계"를 자주 냅니다. 열은 40개입니다. 어느 쪽이 유리합니까?', opts: ['행 지향. 행 전체가 한곳에 있기 때문이다', '열 지향. 필요한 열 몇 개만 읽기 때문이다', '저장 방식은 집계 속도와 관계없다'], ans: 1, why: '40개 중 모델, 날짜, token 열만 읽으면 됩니다. 반복 값이 많은 모델 열은 압축도 잘 됩니다.'},
  {ask: '회원 정보를 id로 한 건씩 읽고 자주 고치는 API가 있습니다. 어떤 저장 방식이 맞습니까?', opts: ['열 지향', '행 지향', '파일을 매번 새로 쓰는 Parquet'], ans: 1, why: '한 행의 여러 열을 한 번에 읽고 고치는 일은 행 지향이 맞습니다. Parquet 파일은 한 건을 제자리에서 고치는 용도가 아닙니다.'},
]} />

## 영상으로 보기

- [OLAP vs OLTP](https://www.youtube.com/watch?v=iw-5kFzIdgY): IBM Technology, 약 5분, 영어

<details>
<summary>더 깊이: 중간 형태와 건너뛰기, 참고한 문서</summary>

**Row group.** Parquet은 표를 먼저 행 묶음(row group)으로 자르고, 묶음 안에서 열끼리 모읍니다. 한 행을 다시 조립하기 쉽고, 여러 일꾼이 묶음을 나눠 처리할 수 있습니다.

**건너뛰기.** 열 저장소는 묶음마다 최솟값과 최댓값을 적어 둡니다. `WHERE created_at >= '2026-12-01'`이면 최댓값이 그보다 작은 묶음은 읽지 않습니다. 데이터가 그 열 순서로 쌓여 있을수록 많이 건너뜁니다.

**행 지향 DB의 covering index**는 필요한 열을 인덱스에 모아 두어, 일부 집계에서 비슷한 효과를 냅니다.

참고한 문서 (2026년 12월 확인)

- DuckDB가 열 지향인 이유: https://duckdb.org/why_duckdb
- ClickHouse 열 지향 설명: https://clickhouse.com/docs/intro
- Parquet 파일 형식: https://parquet.apache.org/docs/file-format/

</details>
