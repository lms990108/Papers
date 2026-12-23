---
title: Apache Parquet
sidebar_position: 7.5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ParquetRowVsColumn from '@site/src/components/viz/infra/ParquetRowVsColumn';
import ParquetRowGroupSkip from '@site/src/components/viz/infra/ParquetRowGroupSkip';
import Term from '@site/src/components/Term';

Apache Parquet(파케이)은 표 데이터를 담는 파일 형식입니다. CSV처럼 행과 열로 된 데이터를 담지만, 같은 열의 값끼리 모아 압축해 두기 때문에 파일이 작고 필요한 열만 골라 읽을 수 있습니다. 서버를 띄우는 DB가 아니라 `.parquet` 파일 하나입니다.

이런 상황에서 쓰입니다.

- 수집 이력이나 API 로그처럼 계속 쌓이는 표를 오래 보관할 때
- 임베딩을 원본 그대로 따로 보관해 두었다가 다시 색인할 때
- DB에서 뽑은 데이터를 다른 팀이나 분석 도구에 파일로 넘길 때
- 몇 GB짜리 표에서 열 두세 개만 골라 집계할 때

## 문제점

외부 시스템에서 받은 문서의 처리 이력을 CSV로 쌓는다고 합시다. 한 줄이 문서 한 건입니다.

```text
doc_id,received_at,source,status,size_bytes,title
doc-0000000,2026-01-01 00:00:05,groupware,success,6749,회의록 관련 문서 410609
doc-0000001,2026-01-01 00:00:16,mail,success,14814,인사 발령 관련 문서 768803
```

100만 건이 쌓인 뒤 "실패가 몇 건이지?"를 알고 싶습니다. 필요한 것은 `status` 열 하나인데 CSV에서는 파일을 처음부터 끝까지 읽어야 합니다. `status`가 파일 여기저기에 흩어져 있고, 다음 줄이 어디서 시작하는지는 앞줄을 다 읽어야 알 수 있기 때문입니다.

<ParquetRowVsColumn />

CSV는 한 행을 다 적고 다음 행으로 넘어갑니다. 이런 방식을 <Term>행 지향</Term>이라고 합니다. Parquet은 `doc_id`를 모두 적고, 그다음 `source`를 모두 적고, 그다음 `status`를 모두 적습니다. 이런 방식을 <Term>열 지향</Term>이라고 합니다. `status`가 한곳에 모여 있으니 그 부분만 읽으면 됩니다.

## 얼마나 줄어드나

위 모양의 데이터 100만 건을 만들어 직접 재 봤습니다.

| 저장 방식 | 파일 크기 | CSV와 비교 |
| --- | --- | --- |
| CSV | 87.1MB | 100% |
| CSV를 gzip으로 압축 | 15.5MB | 18% |
| Parquet (기본 압축 <Term>Snappy</Term>) | 22.8MB | 26% |
| Parquet (<Term k="Zstandard">zstd</Term> 압축) | 11.3MB | 13% |

크기만 보면 gzip으로 압축한 CSV도 작습니다. 차이는 읽을 때 납니다. `status`만 필요할 때 gzip CSV는 15.5MB를 모두 풀어야 하지만, Snappy Parquet은 22.8MB 중 `status`가 든 0.12MB만 읽습니다.

파일이 클수록, 그리고 파일이 <Term>오브젝트 스토리지</Term>나 NAS처럼 네트워크 너머에 있을수록 이 차이가 커집니다. 반대로 작은 파일을 내 PC에서 통째로 읽는다면 큰 이득이 없습니다. 위 데이터의 모든 열을 pandas로 읽었을 때는 CSV와 Parquet 모두 약 20ms였습니다.

## 왜 작아지나

같은 열에는 비슷한 값이 모입니다. `status`에는 `success`, `failed`, `skipped` 세 가지만 100만 번 나옵니다. 같은 글자를 매번 적는 대신 목록을 한 번 적고 번호로 가리키면 됩니다. 이것을 <Term>딕셔너리 인코딩</Term>이라고 합니다.

```text
원래 값      success  success  failed  success  skipped

목록         0 = success,  1 = failed,  2 = skipped
본문         0        0        1       0        2
```

크기를 계산해 봅니다. Parquet에서 글자를 그대로 적으면 값마다 길이를 적는 4바이트가 붙습니다.

```text
그대로 적을 때
  값 하나       success 7바이트 + 길이 4바이트 = 11바이트
  100만 개      11바이트 × 1,000,000 = 11,000,000바이트 ≈ 11MB

번호로 적을 때
  번호 하나     세 가지를 구별하려면 2비트 (2비트로 네 가지까지 구별)
  100만 개      2비트 × 1,000,000 = 2,000,000비트
                2,000,000 ÷ 8 = 250,000바이트 = 0.25MB
```

11MB가 0.25MB로 줄었습니다. 실제 파일에서는 0.12MB로 더 작았습니다. 95%가 `success`라서 같은 번호가 길게 이어지고, 이런 구간은 "0이 40번"처럼 줄여 적기(<Term>RLE</Term>) 때문입니다. 마지막에 Snappy나 zstd로 한 번 더 압축합니다.

값이 모두 다르면 목록을 만들어도 이득이 없습니다. 임베딩이 그렇습니다. 1,024차원 벡터 2만 개는 숫자만 81.9MB인데 Parquet으로 저장해도 82.6MB였습니다. 임베딩을 Parquet에 두는 이유는 크기가 아니라 타입과 구조가 그대로 남기 때문입니다.

## 파일 안은 어떻게 생겼나

100만 행을 열마다 통째로 이어 놓으면 "3월 1일 것만" 찾을 때도 열 전체를 읽어야 합니다. 그래서 Parquet은 행을 먼저 몇만~몇백만 개씩 끊고, 그 안에서 열끼리 모읍니다.

| 이름 | 무엇인가 |
| --- | --- |
| <Term>row group</Term> | 행을 일정 개수씩 끊은 묶음 |
| <Term>column chunk</Term> | row group 안에서 열 하나의 값을 모은 구간 |
| <Term k="Parquet page">page</Term> | column chunk를 더 잘게 나눈 조각. 압축하는 단위 |
| <Term k="Parquet footer">footer</Term> | 파일 끝의 안내 정보. 열의 타입, 각 구간의 위치, 최솟값과 최댓값 |

footer에 최솟값과 최댓값이 있어서, 읽지 않아도 되는 row group을 열어 보지 않고 알아냅니다. 이력을 10만 행씩 끊어 row group 10개로 저장하고 3월 1일의 상태별 건수를 구해 봅니다.

<ParquetRowGroupSkip />

1. 파일 끝의 footer를 읽습니다. row group마다 `received_at`의 범위가 적혀 있습니다.
2. 3월 1일이 들어갈 수 있는 묶음은 5번(2월 20일 ~ 3월 2일) 하나입니다. 나머지 9개는 건너뜁니다.
3. 5번에서도 `received_at`과 `status` 두 열만 읽습니다.

이렇게 조건에 맞지 않는 구간을 미리 빼는 것을 predicate pushdown이라고 합니다. 데이터가 조건으로 쓰는 열을 따라 **정렬돼 있어야** 효과가 있습니다. 같은 데이터를 무작위로 섞어 저장했더니 첫 번째 row group의 범위가 1월 1일 ~ 4월 10일, 곧 전체 기간이 되어 건너뛸 수 있는 묶음이 없었습니다. 파일도 27.3MB에서 30.5MB로 커졌습니다. 날짜로 자주 찾는다면 날짜로 정렬해 저장합니다.

## 직접 써 보기

### Python에서 읽고 쓰기

pandas는 <Term>pyarrow</Term>를 설치하면 Parquet을 읽고 씁니다.

```bash
pip install pandas pyarrow
```

```python
import pandas as pd

df = pd.read_csv("history.csv", parse_dates=["received_at"])

# 저장. 자주 찾는 열로 정렬하고, 10만 행마다 끊는다
df.sort_values("received_at").to_parquet(
    "history.parquet", compression="zstd", row_group_size=100_000, index=False
)

# 필요한 열과 기간만 읽기
march_1 = pd.read_parquet(
    "history.parquet",
    columns=["received_at", "status"],
    filters=[
        ("received_at", ">=", pd.Timestamp("2026-03-01")),
        ("received_at", "<", pd.Timestamp("2026-03-02")),
    ],
)
```

`columns`와 `filters`를 적지 않으면 전부 읽습니다. 다 읽은 뒤 pandas에서 거르면 Parquet을 쓰는 이점이 사라집니다.

### SQL로 바로 조회하기

<Term>DuckDB</Term>를 쓰면 DB에 넣지 않고 파일에 바로 SQL을 씁니다. 필요한 열과 row group만 읽는 일은 DuckDB가 알아서 합니다.

```python
import duckdb   # pip install duckdb

duckdb.sql("""
  SELECT status, count(*) AS cnt
  FROM 'history.parquet'
  WHERE received_at >= '2026-03-01' AND received_at < '2026-03-02'
  GROUP BY status
  ORDER BY cnt DESC
""").show()
```

```text
success   9549
failed     321
skipped    209
```

### 파일 안 들여다보기

Parquet은 메모장으로 열면 깨져 보입니다. 구조와 내용은 이렇게 봅니다.

```python
import duckdb
import pyarrow.parquet as pq

pf = pq.ParquetFile("history.parquet")
print(pf.schema_arrow)               # 열 이름과 타입
print(pf.metadata)                   # 행 수, row group 수
print(pf.metadata.row_group(0).column(1).statistics)   # 최솟값, 최댓값

duckdb.sql("SELECT * FROM 'history.parquet' LIMIT 5").show()
```

## 언제 쓰고 언제 쓰지 않나

| 상황 | 어울리는 것 | 이유 |
| --- | --- | --- |
| 쌓인 이력을 보관하고 집계 | Parquet | 작고 필요한 열만 읽음 |
| 임베딩 원본 보관 | Parquet | 타입이 남고 여러 도구가 읽음 |
| 한 건씩 넣고 고치고 지움 | DB | Parquet은 한 행만 고칠 수 없어 파일을 다시 써야 함 |
| 한 건씩 흘려보내는 메시지 | JSON, <Term>Avro</Term> | 한 건을 통째로 읽고 쓰므로 행 지향이 나음 |
| 사람이 열어 보고 고치는 작은 표 | CSV, Excel | 바로 열림 |

CSV와 달리 타입이 파일에 남는 점도 큽니다. 부서 코드 `00123`을 CSV로 저장했다가 pandas로 읽으면 숫자 `123`이 되지만, Parquet에서는 글자 `00123` 그대로 돌아옵니다.

## 자주 겪는 문제

**파일을 너무 잘게 나눔.** 문서가 들어올 때마다 Parquet 파일을 하나씩 만들면 이점이 사라집니다. 같은 100만 행을 1,000행짜리 파일 1,000개로 나눴더니 전체 크기가 22.8MB에서 33.3MB로 늘고, `status`를 읽는 시간은 8ms에서 55ms로 늘었습니다. 파일마다 footer를 따로 읽고 목록도 따로 적기 때문입니다. 들어오는 것은 DB나 Kafka, JSON 파일에 받아 두고 한 시간이나 하루치를 모아 한 번에 씁니다.

**쓰다 만 파일.** footer는 맨 마지막에 적히므로 쓰는 도중 프로세스가 죽으면 파일 전체를 읽을 수 없습니다. 이때 pyarrow는 `Parquet magic bytes not found in footer` 오류를 냅니다. 임시 이름으로 다 쓴 뒤 이름을 바꾸면 다른 프로그램이 쓰다 만 파일을 읽지 않습니다.

```python
import os

df.to_parquet("history.parquet.tmp", index=False)
os.replace("history.parquet.tmp", "history.parquet")   # 같은 디스크 안에서는 한 번에 바뀐다
```

**파일마다 타입이 다름.** 어제 파일의 `size_bytes`는 정수인데 오늘 파일에는 빈 값이 섞여 실수로 저장되는 식입니다. 여러 파일을 함께 읽을 때 오류가 나거나 타입이 바뀝니다. 쓰는 쪽에서 열의 타입을 정해 두고 맞춥니다.

**여러 파일을 표 하나처럼 고치고 싶음.** Parquet 자체에는 어느 파일이 최신인지 기록하는 기능이 없습니다. 수정과 삭제, 이전 시점 조회가 필요하면 Parquet 위에 Apache Iceberg나 Delta Lake 같은 <Term>테이블 포맷</Term>을 씁니다.

## 정리

1. Parquet은 같은 열의 값끼리 모아 저장하는 파일 형식. DB가 아니라 파일
2. 필요한 열만 읽을 수 있고, 같은 값이 많은 열은 번호로 바꿔 적어 크게 줄어듦
3. 행을 row group으로 끊고 footer에 최솟값과 최댓값을 적어 둠
   - 조건에 맞지 않는 row group은 건너뜀. 자주 찾는 열로 정렬해야 효과가 있음
4. 한 행만 고칠 수 없음. 모아서 한 번에 쓰고, 잘게 나누지 않음
5. 임베딩처럼 값이 모두 다른 열은 거의 줄지 않음

## 퀴즈

<Quiz items={[
  {ask: '열이 40개인 처리 이력에서 `status`별 건수만 자주 셉니다. CSV를 Parquet으로 바꾸면 읽는 양이 줄어드는 가장 큰 이유는?', opts: ['Parquet이 결과를 미리 계산해 두어서', '`status` 열이 모여 있어 그 부분만 읽을 수 있어서', 'Parquet은 메모리에만 저장되어서'], ans: 1, why: '열 지향이라 같은 열의 값이 이어져 있고, footer에 위치가 적혀 있습니다. 나머지 39개 열은 읽지 않습니다.'},
  {ask: '날짜로 자주 조회하는 이력을 무작위 순서로 Parquet에 저장했습니다. 하루치를 조회할 때 어떻게 됩니까?', opts: ['row group마다 날짜 범위가 넓어 건너뛸 묶음이 거의 없다', 'footer가 날짜를 정렬해 주므로 상관없다', '파일을 열 수 없다'], ans: 0, why: '묶음마다 최솟값과 최댓값이 전체 기간에 가까워져 모든 묶음이 조건에 걸립니다. 저장하기 전에 날짜로 정렬하면 해당 날짜가 든 묶음만 읽습니다.'},
  {ask: '수신 API가 문서 한 건을 받을 때마다 Parquet 파일을 하나씩 만들고 있습니다. 어떻게 바꾸는 것이 좋습니까?', opts: ['압축을 zstd로 바꾼다', '기존 Parquet 파일 끝에 한 행씩 덧붙인다', '다른 곳에 받아 두고 하루치를 모아 한 번에 쓴다'], ans: 2, why: '작은 파일이 많으면 파일마다 footer를 읽느라 느려지고 압축도 덜 됩니다. Parquet은 끝에 footer가 있어 한 행씩 덧붙이는 용도로도 맞지 않습니다.'},
]} />

## 영상으로 보기

- [Parquet File Format - Explained to a 5 Year Old!](https://www.youtube.com/watch?v=5NA57Pfpdr4): Data Mozart, 약 11분, 영어

<details>
<summary>더 깊이: 파일의 바이트 배치, row group 크기, 측정 조건, 참고한 문서</summary>

**파일의 바이트 배치.** 파일은 네 글자 `PAR1`로 시작하고 끝납니다. 처음의 `PAR1` 뒤에 row group들이 놓이고, 그 뒤에 footer(파일 메타데이터), footer의 길이(4바이트), `PAR1`이 옵니다. 읽는 프로그램은 맨 끝 8바이트로 footer의 길이를 알아낸 뒤 footer를 읽습니다. footer를 뒤에 두는 이유는 데이터를 다 쓴 뒤에야 위치와 통계를 알 수 있어서입니다. 덕분에 앞으로 돌아가지 않고 한 번에 쓸 수 있습니다.

**row group 크기.** 크게 잡으면 압축이 잘 되고 한 번에 길게 읽지만, 건너뛰는 단위가 커지고 쓸 때 메모리를 더 씁니다. 공식 문서는 HDFS 기준으로 512MB~1GB를 권합니다. pyarrow는 행 수로 정하며 기본값은 1,048,576행입니다. 그래서 본문의 100만 행은 따로 정하지 않으면 row group 하나가 됩니다. 10만 행씩 끊었을 때 파일은 22.8MB에서 27.3MB로 커졌습니다. 건너뛰는 이점과 크기를 맞바꾼 셈입니다.

**목록이 너무 커지면.** 딕셔너리 인코딩은 목록이 정해진 크기를 넘으면 값을 그대로 적는 방식으로 돌아갑니다. 값이 대부분 다른 `doc_id`나 `title` 열이 그렇습니다.

**폴더로 나누기.** `history/dt=2026-03-01/part-0.parquet`처럼 날짜를 폴더 이름에 넣으면 파일을 열기 전에 폴더 단위로 건너뜁니다. pandas에서는 `partition_cols=["dt"]`를 줍니다. 값의 종류가 많은 열로 나누면 작은 파일이 많아지므로 날짜처럼 종류가 적고 자주 거르는 열을 씁니다.

**측정 조건.** pandas 3.1.2, pyarrow 27.0.0, DuckDB 2.0.1을 쓰고 Apple Silicon Mac의 로컬 디스크에서 쟀습니다. 데이터는 무작위로 만든 100만 행이고 시간은 이미 한 번 읽은 파일을 다시 읽은 중앙값입니다. 실제 데이터에서는 값의 종류와 순서에 따라 크기가 달라집니다.

참고한 문서 (2026년 12월 확인)

- Parquet 개요: https://parquet.apache.org/docs/overview/
- 파일 구조: https://parquet.apache.org/docs/file-format/
- 용어(row group, column chunk, page): https://parquet.apache.org/docs/concepts/
- 인코딩: https://parquet.apache.org/docs/file-format/data-pages/encodings/
- row group과 page 크기: https://parquet.apache.org/docs/file-format/configurations/
- pyarrow write_table 옵션(row_group_size, compression): https://arrow.apache.org/docs/python/generated/pyarrow.parquet.write_table.html
- DuckDB의 Parquet 지원: https://duckdb.org/docs/stable/data/parquet/overview.html

</details>
