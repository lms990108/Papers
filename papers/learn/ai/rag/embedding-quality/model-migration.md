---
title: 모델 교체와 품질 감시 (model migration, monitoring)
sidebar_position: 7
sidebar_custom_props:
  short: 모델 교체·감시
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import MigrationMixedSpace from '@site/src/components/viz/rag/embedding/MigrationMixedSpace';
import MigrationTimeline from '@site/src/components/viz/rag/embedding/MigrationTimeline';
import Term from '@site/src/components/Term';

<Term>임베딩</Term> 모델을 바꾸는 일은 설정값 하나를 고치는 일이 아닙니다. 저장된 <Term>청크</Term> 벡터를 전부 새 모델로 다시 만들고, 검색에 쓰는 인덱스와 질문을 임베딩하는 모델을 같은 순간에 바꿔야 합니다. 이 페이지는 그 전환을 서비스를 멈추지 않고 하는 절차와, 전환한 뒤에도 검색 품질이 조용히 떨어지지 않는지 지켜보는 방법을 다룹니다.

예제는 사내 문서 검색 시스템입니다. 외부 시스템(EAI)이 보낸 문서 변경은 `ingest-api`를 거쳐 Kafka 토픽 `docs.ingest`(파티션 6개)에 쌓이고, <Term k="컨슈머 그룹">consumer group</Term> `indexer`가 이를 읽어 청크로 나누고 임베딩해 Elasticsearch 인덱스 `docs-v1`에 넣습니다. `agent-api`는 alias `docs`로 검색합니다. 문서 20만 건, 청크 100만 개, 하루 변경 이벤트 약 5만 건, 질의는 초당 20건입니다.

이런 상황에서 쓰입니다.

- **더 좋은 모델로 갈아탐**: BGE-M3에서 다른 후보 모델로, 또는 [임베딩 파인튜닝](./fine-tuning.md)으로 만든 모델로 바꿀 때입니다.
- **API 모델이 지원 종료됨**: 공급사가 쓰던 임베딩 모델의 종료일을 공지하면 정해진 날짜 전에 옮겨야 합니다.
- **전환 뒤 품질이 떨어졌는지 의심됨**: 사용자 불만이 늘었는데 원인이 모델인지, 문서인지, 질문이 바뀐 것인지 가려야 합니다.

## 문제점

BGE-M3와 multilingual-e5-large는 둘 다 1024차원 벡터를 냅니다. `docs-v1`의 `embedding` 필드도 1024차원입니다. 그래서 모델을 바꾸면서 `indexer` 설정만 고치면 Elasticsearch는 새 모델의 벡터를 아무 오류 없이 받습니다. 오늘 이후 바뀐 문서는 새 모델 벡터로, 나머지 99%는 옛 모델 벡터로 한 인덱스에 섞입니다. `agent-api` 쪽 질의 모델까지 바꾸면 질문은 새 모델로, 대부분의 청크는 옛 모델로 임베딩된 채 비교됩니다.

아래 그림은 이 상황을 2차원으로 줄인 것입니다. 실제 모델 공간이 이렇게 단순히 돌아간 관계는 아니고 같은 문장도 모델마다 전혀 다른 자리에 놓인다는 것을 보이기 위한 장난감 값입니다.

<MigrationMixedSpace />

숫자로 따라가 보겠습니다. 모델 A(옛 모델)에서 "연차 이월 규정" 청크는 (1, 0), "법인카드 분실 신고" 청크는 (0, 1)에 있습니다. 모델 B(새 모델)는 같은 두 청크를 (0, 1)과 (−1, 0)에 놓습니다. 직원이 "안 쓴 연차 내년으로 넘어가?"라고 묻고, 질문은 새 모델 B로 임베딩되어 (0.1, 0.99)가 됩니다. 질문 벡터의 길이는 √(0.1² + 0.99²) ≈ 0.995입니다.

```text
B 공간에서 비교 (정상)
  연차 이월 (0, 1):     (0.1×0 + 0.99×1) ÷ 0.995 = 0.99
  법인카드  (−1, 0):    (0.1×(−1) + 0.99×0) ÷ 0.995 = −0.10

A 벡터와 비교 (섞인 경우)
  연차 이월 (1, 0):     (0.1×1 + 0.99×0) ÷ 0.995 = 0.10
  법인카드  (0, 1):     (0.1×0 + 0.99×1) ÷ 0.995 = 0.99   ← 1위
```

같은 질문이 섞인 인덱스에서는 법인카드 청크를 1위로 가져옵니다. 계산은 정상적으로 돌았고 점수도 0.99로 높아서 로그만 봐서는 이상한 점이 없습니다. 두 모델은 따로 학습되어 각자의 좌표계를 가집니다. 차원 수가 같은 것은 칸 수가 같다는 뜻일 뿐이고, 첫 번째 칸이 무슨 뜻인지는 모델마다 다릅니다. [임베딩](../../nlp/embedding.md)과 [색인 파이프라인](../operations/ingestion-pipeline.md#재색인)에서 본 원칙 그대로, 다른 모델의 벡터는 한 인덱스에 섞을 수 없습니다.

그래서 모델 교체는 이렇게 합니다. 옆에 새 인덱스 `docs-v2`를 만들어 청크 100만 개를 새 모델로 다시 임베딩하고, 그동안 들어오는 문서 변경도 `docs-v2`에 반영하고, 두 인덱스를 비교해 새 쪽이 낫다고 확인한 뒤 alias와 질의 모델을 함께 옮깁니다. 아래에서 이 순서대로 봅니다.

## 인덱스와 벡터에 모델 버전 기록하기

섞임을 막는 첫 단계는 어떤 벡터가 어떤 모델에서 나왔는지 적어 두는 것입니다. 두 군데에 적습니다.

**인덱스 단위.** Elasticsearch 매핑의 `_meta`는 앱이 원하는 정보를 적어 두는 칸입니다. 공식 문서는 Elasticsearch가 이 값을 전혀 쓰지 않는다고 설명합니다. 그래서 검색에 영향 없이 메모를 남길 수 있고, 매핑 수정 API로 나중에 고칠 수도 있습니다.

```json
PUT docs-v2
{
  "mappings": {
    "_meta": {
      "embedding_model": "bge-m3-ft-20261218",
      "embedding_dims": 1024,
      "query_prefix": "",
      "chunker": "chunk-v3"
    },
    "properties": {
      "doc_id":      {"type": "keyword"},
      "chunk_id":    {"type": "keyword"},
      "category":    {"type": "keyword"},
      "title":       {"type": "text", "analyzer": "nori"},
      "body":        {"type": "text", "analyzer": "nori"},
      "updated_at":  {"type": "date"},
      "embed_model": {"type": "keyword"},
      "embedding":   {"type": "dense_vector", "dims": 1024, "similarity": "cosine"}
    }
  }
}
```

**청크 단위.** 청크마다 `embed_model` 필드에 만든 모델 이름을 넣습니다. 인덱스 하나에 모델 이름이 하나만 있어야 정상이고, 집계 질의 하나로 확인합니다.

```json
GET docs/_search
{
  "size": 0,
  "aggs": {"models": {"terms": {"field": "embed_model"}}}
}
```

버킷이 둘 이상 나오면 어딘가에서 다른 모델의 벡터가 새어 들어온 것입니다. 이 검사를 전환 뒤와 매일 한 번 돌립니다.

모델 이름은 정확한 버전까지 씁니다. `bge-m3`보다 `bge-m3@<커밋 해시>`나 `bge-m3-ft-20261218`처럼 씁니다. Hugging Face의 모델 저장소는 같은 이름으로 가중치가 바뀔 수 있어서, 직접 서빙하는 모델은 `SentenceTransformer("BAAI/bge-m3", revision="<커밋 해시>")`처럼 커밋을 고정하고 가중치 사본을 사내 저장소에 둡니다.

**질의 쪽.** `agent-api`는 질문을 임베딩할 모델을 자기 설정이 아니라 인덱스의 `_meta`에서 정하게 합니다. 요청이 오면 alias `docs`가 가리키는 실제 인덱스 이름을 확인하고(결과는 몇십 초 캐시), 그 인덱스의 `embedding_model`에 맞는 모델로 질문을 임베딩한 뒤, alias가 아니라 확인한 인덱스 이름으로 검색합니다. 이렇게 하면 요청 하나 안에서는 인덱스와 질의 모델이 항상 짝이 맞습니다. 전환하는 동안에는 두 모델을 모두 띄워 둡니다.

## 전환 절차

전체 흐름을 먼저 봅니다. 가로축이 시간이고, 위쪽 두 줄은 Kafka 컨슈머가 이벤트를 읽어 각 인덱스에 쓰는 흐름, 아래 줄은 검색이 어느 인덱스로 가는지입니다.

<MigrationTimeline />

1. **기록 시점 T0를 정하고 새 consumer group의 위치를 잡습니다.** 그림의 1번입니다.
2. **`docs-v2`에 전체를 다시 임베딩해 넣습니다(<Term>backfill</Term>).** 2번입니다. 그동안 `docs-v1`과 `indexer`는 평소대로 돕니다.
3. **새 consumer group `indexer-v2`를 켜서 T0 이후 변경을 따라잡습니다.** 3번입니다.
4. **두 인덱스를 golden set으로 비교하고, 실제 질문으로 <Term>그림자 검색</Term>을 돌립니다.** 4번입니다.
5. **alias를 `docs-v2`로 옮깁니다.** 5번입니다.
6. **며칠 지켜본 뒤 `docs-v1`과 `indexer`를 정리합니다.** 6번입니다. 그 전까지는 되돌릴 수 있게 둘 다 살려 둡니다.

### 재임베딩 비용과 시간

시작하기 전에 얼마나 걸리고 얼마가 드는지 계산합니다. 청크 100만 개, 청크당 약 500 <Term>token</Term>이면 다시 임베딩할 양은 이렇습니다.

```text
1,000,000 × 500 = 500,000,000 token (5억)
```

**직접 서빙하는 모델.** GPU 임베딩 서버가 초당 청크 400개를 처리한다면(설명용 값) 다음과 같습니다.

```text
1,000,000 ÷ 400 = 2,500초 ≈ 42분
```

**API 모델.** OpenAI `text-embedding-3-small`은 2026년 12월 가격표 기준 100만 token에 \$0.02입니다.

```text
500 × $0.02 = $10
```

돈보다 한도가 문제입니다. 계정의 분당 token 한도(TPM)가 100만이라면(설명용 값) 5억 ÷ 100만 = 500분 ≈ 8.3시간이 걸립니다. 동기 API로 이 속도를 내려면 재시도와 대기를 잘 짜야 하고, 급하지 않으면 Batch API를 씁니다([색인 파이프라인](../operations/ingestion-pipeline.md#처리량-계산)). `text-embedding-3-small`은 1536차원이라 이 모델로 옮기면 `dims`도 바뀌고 그것 역시 새 인덱스를 만드는 이유가 됩니다.

**색인과 저장 공간.** 임베딩만 끝났다고 끝이 아닙니다. Elasticsearch에 bulk로 넣고 벡터 그래프(HNSW)를 만드는 시간이 더해집니다. 이 시간은 노드 수와 [양자화](../operations/quantization.md) 설정에 따라 크게 달라서 청크 1만 개로 먼저 재 보고 곱합니다. 전환 기간에는 인덱스 두 개가 동시에 있으므로 디스크도 두 벌이 필요합니다. 1024차원 float32 원본 벡터만 1,000,000 × 1,024 × 4바이트 ≈ 4.1GB이고, replica와 텍스트, 그래프가 더해집니다. 노드에 여유가 있는지는 [Elasticsearch](../operations/elasticsearch.md)와 [용량 산정](../operations/capacity-planning.md)으로 확인합니다.

**원본 텍스트.** 다시 임베딩하려면 청크 텍스트가 있어야 합니다. 청킹 규칙을 그대로 둔다면 `docs-v1`의 `_source`에 저장된 `title`, `body`를 읽어 다시 임베딩하면 되므로 EAI에 문서를 다시 보내 달라고 할 필요가 없습니다. 청킹 규칙까지 바꾼다면 문서 원문이 필요합니다. 어느 쪽이든 원문을 지울 수 없게 보관해 두는 것이 모델 교체의 전제입니다.

### backfill 중에 들어오는 변경 따라잡기

backfill에 몇 시간이 걸리는 동안에도 문서 변경은 하루 5만 건 속도로 들어옵니다. backfill이 읽은 뒤에 바뀐 문서는 `docs-v2`에 옛 내용으로 남습니다. 이 틈을 Kafka로 메웁니다.

`indexer`와 같은 코드를 쓰되 임베딩 모델과 대상 인덱스만 바꾼 컨슈머를 다른 group 이름 `indexer-v2`로 띄웁니다. Kafka는 group마다 어디까지 읽었는지(<Term>offset</Term>)를 따로 기억하므로, 두 group은 같은 토픽을 서로 간섭 없이 처음부터 끝까지 각자 읽습니다([컨슈머와 컨슈머 그룹](../../../infra/kafka/consumer.md)). 한 컨슈머가 두 인덱스에 같이 쓰게 하는 방법도 있지만 그러면 `docs-v2` 쪽 임베딩 서버가 느리거나 실패할 때 서비스 중인 `docs-v1` 반영까지 막힙니다. group을 나누면 실패도 나뉩니다.

순서가 중요합니다.

**T0 잡기(1번).** backfill을 시작하기 직전에 `indexer-v2`의 offset을 지금보다 1시간 앞의 위치로 맞춥니다. 컨슈머를 아직 띄우지 않은 상태라야 합니다. Kafka 문서는 offset을 바꿀 때 컨슈머가 멈춰 있어야 한다고 안내합니다.

```bash
kafka-consumer-groups.sh --bootstrap-server kafka:9092 \
  --group indexer-v2 --topic docs.ingest \
  --reset-offsets --by-duration PT1H --execute
```

`--by-duration PT1H`는 지금부터 1시간 전 시각의 offset으로 맞춥니다. 특정 시각을 주는 `--to-datetime`도 있지만 시간대 해석을 따로 확인해야 해서 실행 시점 기준으로 상대 시간을 주는 쪽이 실수가 적습니다. `--execute`를 빼고 돌리면 바꿀 offset을 보여 주기만 하므로 먼저 확인합니다.

**backfill(2번).** `docs-v1`을 처음부터 끝까지 읽어(point in time과 `search_after`로 나눠 읽기) 청크마다 새 모델로 임베딩하고 `docs-v2`에 bulk로 넣습니다. 이때 `indexer-v2`는 아직 꺼져 있습니다. 색인 요령은 [색인 운영](../../../infra/elasticsearch/indexing-ops.md)에 있습니다.

**따라잡기(3번).** backfill이 끝나면 `indexer-v2`를 켭니다. T0부터 쌓인 이벤트를 순서대로 다시 적용해 `docs-v2`를 현재 상태로 끌어올립니다. 남은 양은 `--describe`의 LAG 열로 봅니다.

```bash
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group indexer-v2
# GROUP       TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
# indexer-v2  docs.ingest  0          1843210         1845002         1792
# ...
```

여섯 파티션의 LAG이 모두 `indexer`와 비슷한 수준까지 줄면 따라잡은 것입니다. LAG의 의미와 지켜보는 법은 <Term>consumer lag</Term> 설명과 [컨슈머](../../../infra/kafka/consumer.md)에 있습니다.

이 순서로 하면 결과가 맞는 이유는 이렇습니다. 이벤트는 문서 전체 내용(`title`, `body`)을 담고 있고, key가 `doc_id`라서 같은 문서의 이벤트는 같은 파티션에 순서대로 있습니다. 문서 d7을 예로 들겠습니다. T0 = 09:00이고 backfill은 10:00에 시작해 d7을 10:30에 읽었습니다.

| 시각 | 이벤트 | backfill 뒤 `docs-v2`의 d7 | 다시 적용한 뒤 |
| --- | --- | --- | --- |
| 09:20 | U, version 4 | | version 4로 덮음 |
| 10:10 | U, version 5 | backfill이 10:30에 읽은 version 5 | version 5로 덮음 |
| 11:40 | D | | 삭제 |

backfill만 했다면 d7은 version 5로 남아 지워진 문서가 검색됩니다. `indexer-v2`가 09:00부터 이벤트를 다시 적용하면 version 4, 5를 거쳐 삭제로 끝납니다. 중간에 잠깐 옛 version이 들어가지만 이 시점의 `docs-v2`는 아직 서비스하지 않으므로 상관없습니다. 마지막 이벤트까지 적용하면 원래 순서대로 처리한 것과 같은 상태가 됩니다. 그래서 T0는 backfill 시작보다 이르기만 하면 되고, 1시간을 앞당겨 이미 반영된 이벤트를 몇 개 더 적용해도 결과는 같습니다. 반대로 T0가 backfill 시작보다 늦거나, backfill이 끝난 뒤 `indexer-v2`를 최신 위치부터 시작하면 그 사이의 변경을 잃습니다.

따라잡을 양도 계산해 둡니다. backfill이 6시간 걸린다면 T0부터 쌓인 이벤트는 7시간 분량입니다.

```text
50,000 × 7 ÷ 24 ≈ 14,600 이벤트
문서당 청크 약 5개(100만 ÷ 20만) → 약 73,000 청크
73,000 ÷ 400청크/s ≈ 183초 ≈ 3분
```

조건이 하나 있습니다. T0 이후의 이벤트가 토픽에 남아 있어야 합니다. Kafka는 정해진 <Term k="retention">보관 기간</Term>이 지난 메시지를 지웁니다. 브로커 기본값은 7일(`log.retention.hours=168`)이지만 토픽마다 줄여 두었을 수 있습니다. backfill이 보관 기간보다 오래 걸리면 앞쪽 이벤트가 사라져 처음부터 다시 해야 하므로, 시작 전에 토픽 설정을 확인합니다([토픽 설계](../../../infra/kafka/topic-design.md)).

## 두 인덱스 비교하기

`docs-v2`가 따라잡았으면 비교합니다. 두 가지를 봅니다.

### golden set 비교

golden set 200개와 일반 질문 세트를 두 인덱스에 똑같은 검색 방식(BM25 + kNN 하이브리드, 같은 k)으로 돌려 <Term>recall@k</Term>, <Term>MRR</Term>를 잽니다. 재는 방법은 [내 데이터로 품질 재기](./measuring-quality.md)를 따릅니다. 질문별로 결과가 갈린 것도 셉니다. 설명용 값으로 이런 결과가 나왔다고 합시다.

| | `docs-v1` | `docs-v2` |
| --- | --- | --- |
| golden set recall@10 | 0.71 | 0.82 |
| 일반 질문 recall@10 | 0.80 | 0.79 |
| v2에서 새로 찾은 질문 | | 26 |
| v2에서 새로 놓친 질문 | | 4 |

전환 기준은 미리 정해 두고 결과를 봅니다. 결과를 본 뒤에 기준을 정하면 기준이 결과에 맞춰집니다. 예를 들면 "golden set recall@10이 0.03 이상 오르고, 일반 질문은 0.02 넘게 떨어지지 않고, 새로 놓친 질문을 사람이 읽어 납득할 수 있을 것"입니다. 위 결과는 통과입니다. 새로 놓친 4개는 하나씩 읽어 같은 카테고리에 몰려 있지 않은지 봅니다.

점수 임계값도 다시 정합니다. 모델이 바뀌면 코사인 점수의 분포 자체가 바뀝니다. `docs-v1`에서 "top-1 점수 0.5 미만이면 근거 없음으로 답한다"였던 기준이 `docs-v2`에서는 너무 느슨하거나 빡빡할 수 있습니다([유사도 점수와 임계값](./similarity-scores.md)).

### 그림자 검색

golden set은 200개뿐입니다. 실제 질문은 더 다양하므로, 서비스 중인 질문 일부를 `docs-v2`에도 몰래 보내 결과를 비교합니다. 이것을 그림자 검색(shadow search)이라고 부릅니다. 사용자에게 가는 답은 여전히 `docs-v1` 결과로 만들고, `docs-v2` 결과는 로그에만 남깁니다.

질의가 초당 20건이고 10%만 그림자로 보내면 `docs-v2`에 초당 2건의 검색과 새 모델의 질의 임베딩 2건이 더해집니다. 사용자 응답을 늦추지 않도록 그림자 요청은 비동기로 보내고 결과를 기다리지 않습니다.

비교 지표는 상위 결과가 얼마나 겹치는지인 <Term>overlap@k</Term>입니다. 한 질문의 상위 5개 문서가 이렇게 나왔다고 합시다.

```text
docs-v1: a, b, c, d, e
docs-v2: a, c, f, b, g
겹치는 것: a, b, c → overlap@5 = 3 ÷ 5 = 0.6
```

하루치를 모아 평균 overlap과 분포를 봅니다. overlap이 낮다고 `docs-v2`가 나쁜 것은 아닙니다. 모델을 바꾼 목적이 결과를 바꾸는 것이니 어느 정도는 달라야 합니다. 그림자 검색의 쓸모는 다른 곳에 있습니다.

- **크게 달라진 질문 찾기**: overlap이 0인 질문을 모아 사람이 읽거나 LLM 판정으로 어느 쪽이 나은지 봅니다. 그중 좋은 예는 golden set에 보탭니다.
- **이상 징후**: 특정 카테고리에서만 overlap이 0에 가깝거나, `docs-v2` 결과가 0건이거나, 지연 p95가 크게 늘면 따라잡기나 매핑에 문제가 있는 것입니다.

## alias 전환과 되돌리기

비교를 통과하면 alias를 옮깁니다. 한 요청에 `remove`와 `add`를 같이 보내면 원자적으로 바뀌어, 어느 순간에도 alias가 비거나 두 인덱스를 동시에 가리키지 않습니다.

```json
POST _aliases
{
  "actions": [
    {"remove": {"index": "docs-v1", "alias": "docs"}},
    {"add":    {"index": "docs-v2", "alias": "docs"}}
  ]
}
```

`agent-api`가 앞에서처럼 인덱스의 `_meta`를 보고 질의 모델을 고르면 alias 전환만으로 질의 모델도 따라 바뀝니다. 캐시가 갱신되기 전 몇십 초 동안은 옛 인덱스와 옛 모델 짝으로 검색하므로 짝이 어긋나지 않습니다. alias를 옮기는 원리와 운영 명령은 [색인 운영](../../../infra/elasticsearch/indexing-ops.md)에 있습니다.

전환 뒤 며칠은 `docs-v1`과 consumer group `indexer`를 그대로 둡니다. `indexer`가 계속 돌아야 `docs-v1`도 최신이고, 문제가 생기면 같은 `_aliases` 요청을 거꾸로 보내 바로 되돌릴 수 있습니다. `indexer`를 먼저 멈추면 되돌린 순간 `docs-v1`에는 그동안의 변경이 빠져 있습니다. 안정되면 `indexer`를 멈추고 `docs-v1`을 지우고, 다음 교체 때는 `indexer-v2`가 기준 group이 됩니다.

## 운영 중 품질 감시

모델을 바꾸지 않아도 검색 품질은 변합니다. 새 카테고리의 문서가 들어오고, 직원들이 새 약어를 쓰기 시작하고, 수집 오류로 일부 문서가 빠집니다. 이런 변화는 오류를 내지 않아서 지표를 정해 지켜봐야 보입니다. `agent-api`가 질문마다 BM25 결과 수, kNN top-1 점수, 상위 청크의 `doc_id`, 사용자 피드백을 로그로 남기게 하고 아래 지표를 만듭니다.

| 지표 | 계산 | 무엇을 알려 주나 |
| --- | --- | --- |
| BM25 0건 비율 | BM25 결과가 0건인 질문 ÷ 전체 질문 | 오타, 문서에 없는 새 용어, 분석기 문제 |
| top-1 점수 미달 비율 | kNN top-1 점수가 임계값 미만인 질문 ÷ 전체 | 문서에 없는 주제를 묻는 질문, 모델이 모르는 표현 |
| top-1 점수 분포 | 하루 단위 p10, p50 | 분포가 통째로 움직이면 모델·인덱스·입력 쪽 변화 |
| 사용자 피드백 | 싫어요 비율, 1분 안에 다시 묻는 비율 | 사용자가 체감하는 실패 |
| golden set 정기 평가 | 매주 recall@10, MRR | 기준선 대비 변화. 수집 누락이나 삭제 누락도 잡힘 |

kNN 결과가 0건인 비율은 지표가 되지 않습니다. Elasticsearch 문서는 근사 kNN이 가까운 벡터가 하나도 없어도 k개를 돌려주려 한다고 설명합니다. 그래서 kNN 쪽은 결과 수가 아니라 top-1 점수로 봅니다. kNN 요청에 `similarity` 값을 주면 그보다 먼 결과를 빼서 0건이 나올 수 있지만 그 경우에도 결국 점수 기준을 정하는 일입니다.

숫자로 봅니다. 질의가 초당 20건이면 하루 20 × 86,400 = 1,728,000건입니다. 지난주에 top-1 점수 미달 질문이 하루 34,560건(2.0%)이었는데 이번 주에 58,752건(3.4%)이 되었습니다. 늘어난 2만 4천 건을 카테고리별로 나눠 보니 대부분 새로 생긴 "복지포인트" 관련 질문이라면, 그 문서가 아직 수집되지 않았거나 모델이 새 용어를 모르는 것입니다. 앞쪽이면 수집 경로를, 뒤쪽이면 [입력 다듬기](./input-quality.md)나 [파인튜닝](./fine-tuning.md)을 봅니다.

몇 가지를 같이 챙깁니다.

- **기준선은 모델마다 다시 잡습니다.** 모델을 바꾸면 점수 분포가 바뀌므로, 전환 전후의 top-1 점수 p50을 비교해 "떨어졌다"고 판단하면 안 됩니다. 전환한 날부터 새 기준선을 쌓습니다.
- **golden set도 낡습니다.** 규정이 개정되면 정답 청크가 바뀌고 옛 정답은 지워집니다. 매주 평가에서 정답 청크가 인덱스에 없는 질문이 나오면 golden set을 고칩니다. 분기마다 최근 질문 로그에서 새 질문을 골라 보탭니다.
- **경보는 추세로 겁니다.** 하루 값은 요일과 공지에 따라 흔들립니다. 7일 이동평균이 기준선보다 일정 비율 넘게 벗어나면 알리는 식으로 겁니다.

## API 모델이 지원 종료될 때

API 임베딩 모델은 공급사가 지원을 끝낼 수 있습니다. 2026년 12월 기준 공식 페이지에서 확인한 예는 이렇습니다.

| 공급사 | 모델 | 종료일 | 안내한 대체 모델 |
| --- | --- | --- | --- |
| OpenAI | `text-search-ada-doc-001` 등 1세대 임베딩 16종 | 2024-01-04 (공지 2023-07-06) | `text-embedding-3-small` |
| Google Gemini API | `embedding-001` | 2025-10-30 | `gemini-embedding-2` |
| Google Gemini API | `text-embedding-004` | 2026-01-14 | `gemini-embedding-2` |
| Google Gemini API | `gemini-embedding-001` | 2028-05-14 예정 | `gemini-embedding-2` |

OpenAI 지원 종료 페이지는 정식 출시 모델에 최소 6개월 전 공지를 원칙으로 하고, 프리뷰 모델은 2주처럼 훨씬 짧게 공지할 수 있다고 적습니다. 공지를 받은 날부터 종료일까지가 이 페이지의 전환 절차를 끝내야 하는 기간입니다. 종료일이 지나면 질문을 임베딩할 수 없어서 검색 전체가 멈춥니다. 저장된 청크 벡터는 남아 있어도 같은 모델로 질문을 임베딩할 방법이 없기 때문입니다.

그래서 <Term>deprecated</Term> 공지가 오기 전에 준비해 둡니다.

- **정확한 모델 이름을 고정합니다.** 버전이 붙은 이름을 쓰고 "latest" 같은 별명은 쓰지 않습니다.
- **원본 텍스트를 보관합니다.** 청크 텍스트가 있어야 다른 모델로 다시 임베딩할 수 있습니다.
- **비용을 미리 계산해 둡니다.** 위의 재임베딩 계산을 후보 모델마다 해 두면 공지를 받았을 때 일정을 바로 잡습니다.
- **절차를 한 번 연습합니다.** 이 페이지의 전환을 평소에 한 번 해 보면 golden set 비교, 그림자 검색, alias 전환 스크립트가 준비됩니다. 공지를 받고 처음 해 보면 6개월이 짧습니다.
- **공지 경로를 정합니다.** 공급사의 지원 종료 페이지와 계정 메일을 누가 확인할지 정해 둡니다.

## 흔한 실수

- **차원이 같아서 섞인 줄 모름**: 1024차원끼리는 오류가 나지 않습니다. `embed_model` 집계로 매일 확인합니다.
- **alias만 옮기고 질의 모델은 그대로**: 질의 모델을 설정 파일에 따로 두면 둘이 어긋나는 순간이 생깁니다. 인덱스 `_meta`에서 읽게 합니다.
- **`indexer-v2`를 backfill이 끝난 뒤 최신 offset부터 시작**: backfill 중의 변경이 빠집니다. offset은 backfill 시작 전에, 시작보다 앞선 위치로 잡습니다.
- **backfill이 토픽 보관 기간보다 오래 걸림**: T0 이후 이벤트가 지워져 따라잡을 수 없습니다. 시작 전에 `retention.ms`를 확인합니다.
- **전환하자마자 `docs-v1`을 지움**: 되돌릴 곳이 없어집니다. `indexer`도 같이 살려 둬야 되돌린 인덱스가 최신입니다.
- **옛 임계값을 그대로 씀**: 모델이 바뀌면 점수 분포가 바뀝니다.
- **overlap이 낮다고 실패로 판단**: overlap은 얼마나 달라졌는지이지 어느 쪽이 나은지가 아닙니다. 나은지는 golden set과 사람 판정으로 봅니다.

## 정리

1. 다른 모델의 벡터는 차원이 같아도 섞을 수 없음
   - 좌표계가 달라서 계산은 돌지만 결과가 엉뚱함. 오류가 없어 늦게 발견됨
   - 인덱스 `_meta`와 청크 `embed_model`에 모델 버전을 적고 집계로 확인. 질의 모델은 인덱스 `_meta`에서 고름
2. 전환은 새 인덱스에 backfill → 변경 따라잡기 → 비교 → alias 전환 → 정리
   - 청크 100만 개 × 500 token = 5억 token. 초당 400개면 약 42분, `text-embedding-3-small`이면 \$10이지만 TPM 한도가 시간을 정함
   - 인덱스 두 벌을 둘 디스크와 원본 텍스트가 전제
3. backfill 중의 변경은 consumer group을 하나 더 두어 다시 적용
   - offset을 backfill 시작보다 앞(예: 1시간 전)에 맞추고, backfill 뒤에 켜서 LAG이 줄 때까지 따라잡음
   - 이벤트가 문서 전체 내용을 담고 문서별 순서가 지켜져서 다시 적용해도 최종 상태가 같음. 토픽 보관 기간 안에 끝내야 함
4. golden set으로 품질을, 그림자 검색으로 실제 질문의 변화를 봄
   - 전환 기준은 결과를 보기 전에 정함. 점수 임계값은 새로 정함
   - overlap은 달라진 정도. 크게 달라진 질문을 골라 사람이 판정
5. alias는 `_aliases` 한 요청으로 원자적으로 옮기고, `docs-v1`과 `indexer`는 며칠 살려 둠
6. 운영 중에는 BM25 0건 비율, top-1 점수 미달 비율과 분포, 사용자 피드백, 주간 golden set을 봄
   - kNN은 항상 k개를 돌려주려 하므로 결과 수가 아니라 점수로 봄. 기준선은 모델마다 새로
7. API 모델은 지원 종료 공지 후 정해진 기간 안에 옮겨야 함
   - 이름 고정, 원본 보관, 비용 계산, 절차 연습을 미리 해 둠

## 퀴즈

<Quiz items={[
  {ask: 'backfill을 10:00에 시작해 16:00에 끝냈습니다. indexer-v2의 offset을 어떻게 잡아야 docs-v2가 최신 상태가 됩니까?', opts: ['16:00에 indexer-v2를 최신 offset부터 시작한다', '10:00 전에 offset을 09:00 위치로 맞춰 두고 16:00에 켠다', '16:00에 offset을 10:00 위치로 맞추고 켜는 것만 가능하다'], ans: 1, why: '최신 offset부터 시작하면 10:00~16:00 사이 변경이 docs-v2에 빠집니다. backfill 시작보다 앞선 위치로 offset을 맞춰 두면, 이벤트가 문서 전체 내용을 담고 문서별 순서가 지켜지므로 다시 적용해도 최종 상태가 같습니다. 1시간 앞당겨 이미 반영된 이벤트를 다시 적용해도 결과는 바뀌지 않습니다.'},
  {ask: '청크 100만 개(청크당 500 token)를 API로 다시 임베딩합니다. 단가는 100만 token당 $0.02, 계정의 분당 token 한도는 50만입니다. 가장 먼저 걸리는 것은?', opts: ['비용 $10', '한도 때문에 약 16.7시간', '비용 $100'], ans: 1, why: '총 5억 token이라 비용은 500 × $0.02 = $10입니다. 시간은 5억 ÷ 50만 = 1,000분 ≈ 16.7시간입니다. 비용보다 한도가 일정을 정하므로 Batch API나 한도 상향을 함께 검토합니다.'},
  {ask: '모델을 바꾼 다음 주에 kNN top-1 점수의 중앙값이 0.62에서 0.48로 떨어졌습니다. golden set recall@10은 0.71에서 0.82로 올랐습니다. 어떻게 판단합니까?', opts: ['품질이 떨어졌으므로 되돌린다', '점수 분포는 모델마다 달라서 비교 대상이 아니고, 새 모델 기준으로 기준선과 임계값을 다시 잡는다', 'golden set이 잘못되었으므로 버린다'], ans: 1, why: '코사인 점수의 분포는 모델마다 다릅니다. 같은 질문에 대한 정답 여부는 golden set이 직접 재므로 그쪽이 좋아졌다면 품질은 나아진 것입니다. 대신 0.5 같은 옛 임계값은 새 분포에 맞지 않을 수 있으니 다시 정하고, 점수 감시의 기준선도 전환한 날부터 새로 쌓습니다.'},
]} />

<details>
<summary>더 깊이: 재임베딩 없이 옮기는 연구, 외부 버전 관리, 참고한 문서</summary>

**재임베딩을 피하는 방법.** 청크가 수억 개라 다시 임베딩하기 부담스러울 때를 위한 연구가 있습니다. Drift-Adapter(Vejendla, EMNLP 2025)는 옛 모델과 새 모델의 벡터 쌍 일부로 작은 변환(직교 회전, 저랭크 변환, 작은 MLP)을 학습해, 새 모델의 질문 벡터를 옛 모델 공간으로 옮겨 기존 인덱스를 그대로 쓰는 방법을 제안합니다. 저자들은 MTEB 데이터와 CLIP 모델 교체 실험에서 전체 재임베딩한 경우의 recall의 95~99%를 회복했다고 보고합니다. 저자 보고 수치이고, 새 모델의 장점 일부를 포기하는 방법이라 내 golden set으로 재 보고 판단해야 합니다. 청크 100만 개 규모라면 다시 임베딩하는 편이 단순합니다.

**backfill과 실시간 반영이 동시에 쓰는 경우.** 본문 절차는 backfill이 끝난 뒤 `indexer-v2`를 켜서 두 쓰기가 겹치지 않게 했습니다. 둘을 동시에 돌리고 싶다면 이벤트의 `version`을 Elasticsearch의 외부 버전(`version_type=external`)으로 넘겨, 더 낮은 version의 쓰기가 높은 version을 덮지 못하게 하는 방법이 있습니다. 다만 한 문서가 청크 여러 개로 나뉘는 구조에서는 청크 단위 버전 관리와 삭제 처리가 복잡해지므로, 겹치지 않게 순서를 나누는 쪽이 이해하기 쉽습니다.

**offset을 정확히 복사하는 방법.** `--by-duration` 대신 `indexer`의 현재 offset을 그대로 복사할 수도 있습니다. `kafka-consumer-groups.sh`의 `--export`로 offset을 CSV로 뽑아 `--from-file`로 `indexer-v2`에 넣으면 시간이 아니라 정확한 위치에서 출발합니다. 다만 `indexer`가 밀려 있으면 그만큼 `docs-v1`도 오래된 상태이므로, 이 경우에도 backfill이 `docs-v1`을 읽기 시작한 시점보다 앞선 위치여야 한다는 조건은 같습니다.

**kNN `similarity` 값.** kNN 요청의 `similarity`는 필드의 유사도 함수에 따라 뜻이 다릅니다. `l2_norm`이면 최대 거리이고, cosine이면 최소 유사도라서 이 값보다 낮은 결과를 뺍니다. 필터와 후보 수집 뒤 마지막에 적용되므로 k보다 적게 나올 수 있습니다.

참고한 문서 (2026년 12월 확인)
- Elasticsearch `_meta` 필드: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-meta-field
- Elasticsearch 근사 kNN 예제(`similarity`, k개 반환): https://www.elastic.co/docs/solutions/search/vector/knn/approximate-knn-query-examples
- Elasticsearch alias: https://www.elastic.co/docs/manage-data/data-store/aliases
- Kafka 기본 운영(컨슈머 그룹 offset 재설정): https://kafka.apache.org/41/operations/basic-kafka-operations/
- KIP-122 Reset Consumer Group Offsets tooling: https://cwiki.apache.org/confluence/display/KAFKA/KIP-122:+Add+Reset+Consumer+Group+Offsets+tooling
- OpenAI 지원 종료: https://developers.openai.com/api/docs/deprecations
- OpenAI 가격: https://developers.openai.com/api/docs/pricing
- Gemini API 지원 종료: https://aistudio.google.com/docs/deprecations
- Drift-Adapter: https://arxiv.org/abs/2509.23471

</details>
