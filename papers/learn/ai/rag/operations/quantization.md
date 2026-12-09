---
title: 양자화 실무 (quantization)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import TierStack from '@site/src/components/viz/ops/TierStack';
import QuantizationRescoreList from '@site/src/components/viz/ops/QuantizationRescoreList';
import QuantizationGridSnap from '@site/src/components/viz/ops/QuantizationGridSnap';
import SqSnapBoard from '@site/src/components/viz/ops/SqSnapBoard';
import PqSizeBoard from '@site/src/components/viz/ops/PqSizeBoard';
import Term from '@site/src/components/Term';

양자화는 벡터 값 하나를 더 적은 비트로 저장해 메모리를 줄이는 방법입니다. 대신 거리 계산에 오차가 생기고 이 손실을 원본 벡터로 순위를 다시 매겨(rescoring) 되돌립니다.

<Term>벡터 DB</Term>와 검색 엔진을 설정할 때 이 선택이 드러나는 곳은 네 군데입니다.

- **인덱스 타입 이름**: `int8_hnsw`, `bbq_hnsw`, `HNSW_SQ`, `IVF_PQ`처럼 이름에 양자화 방식이 들어 있습니다.
- **oversampling과 rescore 설정**: 후보를 몇 배 넓게 뽑을지, 원본으로 다시 점수를 낼지 정합니다.
- **원본 벡터 위치**: 원본을 RAM, 디스크, 오브젝트 스토리지 중 어디에 둘지가 메모리와 디스크의 균형을 정합니다.
- **<Term>임베딩</Term> 차원**: 차원을 줄일지 비트를 줄일지, 둘 다 쓸지 정합니다.

## 한계

[용량 산정](./capacity-planning.md)에서 본 대로 청크 1억 개, 1024차원 FP32는 벡터만 409.6GB입니다. RAM에 올리는 구조라면 그래프까지 합쳐 422.4GB라서 서버 한 대에 들어가지 않습니다.

값 하나의 비트를 낮추면 벡터가 작아집니다. FP32를 <Term>int8</Term>로 바꾸면 크기가 1/4, 1비트로 바꾸면 1/32입니다. 이렇게 비트를 낮춰 저장한 벡터를 이 문서에서는 양자화본이라 부릅니다. 그러나 양자화본은 거칠어서 질문과의 거리를 정확히 못 잽니다. 진짜 이웃의 순서가 뒤바뀌어 <Term k="인덱스 recall">recall</Term>이 떨어집니다. 여기서 recall은 [벡터 인덱스](../vector-index.md)에서 정의한 것과 같습니다. 정확하게 전수 비교해 얻은 상위 K개를 인덱스가 얼마나 재현했는지를 가리킵니다.

청크 8개로 줄인 예로 보겠습니다. 질문과 가까운 상위 2개가 필요하고 양자화본이 잰 거리(근사 거리)는 아래 그림 왼쪽 목록과 같다고 합니다. 근사 거리만 믿으면 진짜 이웃 A가 3위로 밀려서 상위 2개에 못 들어갑니다. 해법은 두 단계입니다.

<QuantizationRescoreList />

1. 양자화본으로 후보를 필요한 개수보다 넉넉하게 뽑습니다. 이것이 oversampling입니다. 그림 왼쪽의 파란 띠가 상위 2개의 3배인 후보 6개입니다.
2. 후보만 원본(또는 더 정밀한) 벡터로 다시 점수를 냅니다. 이것이 rescoring입니다. 그림 오른쪽처럼 후보 6개를 원본으로 다시 재면 A가 1위로 돌아옵니다.

원본은 후보만 읽으면 되므로 RAM에 둘 필요가 없고 디스크에 둬도 됩니다. 메모리 부담은 디스크로 넘기고 잃은 정확도는 rescoring으로 되찾습니다.

## 비트를 낮추는 방법들

### 스칼라 양자화 (SQ)

차원마다 값의 범위를 \(b\)비트 눈금으로 나눠 정수로 저장합니다. 수식은 [벡터 인덱스](../vector-index.md)의 더 깊이 항목에 있습니다. 작은 숫자로 따라가 보겠습니다. 어떤 차원의 값이 \(-0.5\)에서 \(0.5\) 사이이고 int8(눈금 256개)로 저장합니다. 아래 그림에서 이 값 0.1234가 가장 가까운 눈금으로 옮겨집니다. 비교를 위해 눈금이 16개뿐인 <Term>int4</Term>도 같이 그렸습니다.

<QuantizationGridSnap />

그림의 값이 어떻게 나오는지 칠판으로 따라갑니다. 값을 저장하는 것은 가장 가까운 눈금의 번호(코드)이고 다시 읽을 때는 번호로 눈금 위치를 되살립니다(복원값). \(\operatorname{round}\)는 가장 가까운 정수로 반올림하는 함수입니다.

<SqSnapBoard />

오차는 눈금 간격의 절반(int8에서는 0.00196) 이하입니다. 비트가 줄면 눈금이 듬성해져 이 상한도 커집니다. int8에서 int4로 가면 눈금 간격이 약 17배 넓어지는데 이 값에서는 int8이 우연히 눈금 가까이 떨어져 오차가 180배로 벌어졌습니다. 값 하나가 FP32 4B에서 1B(int8) 또는 0.5B(int4)가 되므로 4배, 8배 줍니다. 제품 문서들은 오차가 작은 편이라서 int8을 기본 또는 첫 선택으로 둡니다. Elasticsearch 9.0은 float 벡터를 항상 `int8_hnsw`로 색인했고 Milvus `HNSW_SQ`의 `sq_type` 기본값은 `SQ8`입니다.

### 프로덕트 양자화 (PQ)

벡터를 조각(서브벡터)으로 자르고 조각마다 대표점 목록(코드북)을 만들어 가장 가까운 대표점의 번호만 저장합니다. 8차원 벡터로 따라가 보겠습니다.

1. 8차원을 4차원씩 2조각으로 자릅니다. 조각 수 \(m = 2\)입니다.
2. 조각마다 대표점 256개를 학습해 코드북으로 둡니다. 번호는 0~255라서 1바이트입니다.
3. 벡터 하나는 번호 2개, 곧 2바이트로 저장됩니다. 원본 FP32는 32바이트였으므로 16배 줍니다.

1024차원으로 키워 같은 계산을 해 보겠습니다. 조각 수 \(m\)이 128인 경우와 64인 경우, 그리고 코드북 크기를 칠판에 적습니다.

<PqSizeBoard />

<Term>Milvus</Term> 문서의 압축비식은 \((D \times 32)/(m \times nbits)\)입니다. \(D\)는 차원, \(nbits\)는 조각 번호 하나의 비트 수이고 위 \(m = 128\), 8bit이면 \(1024 \times 32 / (128 \times 8) = 32\)배로 칠판과 같습니다.

PQ는 압축률이 가장 높지만 값이 대표점으로 뭉개져 오차가 크고 학습(코드북 만들기) 단계가 있습니다. Qdrant 문서는 PQ가 SQ보다 느리다고 적습니다(거리 계산을 CPU가 한 번에 묶어 처리하기 어렵기 때문입니다).

### 이진 양자화 (BQ)와 RaBitQ

값 하나를 부호 1비트로 줄입니다. 0보다 크면 1, 아니면 0입니다. 4차원 벡터 \([0.3, -0.1, 0.7, -0.4]\)는 `1010`이 됩니다. 두 벡터의 거리는 서로 다른 비트 수(Hamming distance)로 셉니다. `1010`과 `1100`은 둘째와 셋째 비트가 달라 거리가 2입니다. 1024차원이면 1024비트, 곧 1024 ÷ 8 = 128B이고 4,096B의 1/32입니다. 비트 연산이라 거리 계산도 빠릅니다.

가장 거칠기 때문에 임베딩이 이를 견디는 정도가 중요합니다. Qdrant 문서는 이진 양자화가 값의 분포가 0 근처에 모여 있는 고차원 벡터에서 잘 동작하고, 1000차원 미만에서는 정밀도 손실이 크다고 적습니다. 같은 문서에는 OpenAI text-embedding-3 계열(1536차원 이상)에서 3배 oversampling과 rescoring으로 recall이 0.98 안팎이라는 측정이 있습니다. 벤더가 모은 예시이므로 내 모델에서는 직접 재야 합니다.

RaBitQ는 1비트 계열 중 오차의 이론적 상한(error bound)을 증명한 방법입니다. 벡터를 D비트 문자열로 줄이고 거리를 비트 연산으로 추정합니다(원 논문 arXiv 2405.12497). 제품에서는 두 군데 확인됩니다.

- <Term>Elasticsearch</Term> BBQ(Better Binary Quantization)는 RaBitQ에서 가져온 아이디어에 기반합니다. 공식 블로그는 Elastic 구현이 중심점(centroid)을 하나만 쓰고 무작위 회전을 하지 않는 등 원 논문과 다르다고 밝힙니다. 이름이 연결되지만 같은 구현이 아닙니다.
- Milvus의 `IVF_RABITQ`는 <Term>IVF</Term> 군집과 RaBitQ를 결합한 인덱스입니다. 문서에서 Milvus 2.6.x 호환의 beta로 표시됩니다.

### FP16 / BF16 저장

16비트 부동소수점으로 저장하면 2배 줍니다. 값의 표현 방식은 그대로라서 정밀도 손실이 가장 작습니다. pgvector의 `halfvec`, Elasticsearch의 `element_type: bfloat16`, OpenSearch의 `half_float`, Milvus `HNSW_SQ`의 `sq_type: FP16/BF16`이 이 방식입니다. 압축률이 2배라 1억 개에서 204.8GB에 그치므로 크기 문제를 푸는 용도보다는 정확도를 거의 안 잃는 첫 단계로 씁니다.

### Matryoshka 차원 축소와의 차이

Matryoshka는 비트를 줄이지 않고 차원을 줄입니다. 벡터 앞쪽 칸에 중요한 정보가 모이도록 학습된 모델이면, 1024차원 벡터에서 앞 256칸만 잘라 써도 쓸 만합니다. 방법은 [Matryoshka Representation Learning](../../../../paper/matryoshka-representation-learning.md) 논문에 있습니다.

| 구분 | 양자화 | Matryoshka 차원 축소 |
| --- | --- | --- |
| 줄이는 것 | 값 하나의 비트 수 | 차원 수 |
| 모델 조건 | 없음(후처리) | 그렇게 학습된 모델만 해당 |
| 예 (1024차원 FP32에서) | int8이면 1/4 | 256차원이면 1/4 |
| 겹쳐 쓰기 | 가능 | 가능 |

둘은 곱해집니다. 1024차원을 256차원으로 자르고 int8로 저장하면 벡터당 256 × 1B = 256B로 4,096B의 1/16입니다. 1억 개면 25.6GB입니다. Matryoshka로 학습되지 않은 모델의 벡터를 앞에서 자르면 정보가 고르게 퍼져 있어 손실이 큽니다. 잘라 쓴 벡터는 코사인 계산을 위해 정규화를 다시 해야 합니다.

## 크기 비교

1억 개, 1024차원 기준입니다. 벡터 크기만 비교합니다. 그래프와 원본 보관분은 [용량 산정](./capacity-planning.md)의 표를 봅니다.

| 방식 | 벡터당 | 1억 개 | 줄어든 배율 |
| --- | --- | --- | --- |
| FP32 | 4,096B | 409.6GB | 1배 |
| <Term k="fp16">FP16</Term> / <Term k="bfloat16">BF16</Term> | 2,048B | 204.8GB | 2배 |
| SQ int8 | 1,024B | 102.4GB | 4배 |
| SQ int4 | 512B | 51.2GB | 8배 |
| PQ (`m = 128`, 8bit) | 128B | 12.8GB | 32배 |
| PQ (`m = 64`, 8bit) | 64B | 6.4GB | 64배 |
| 이진 / RaBitQ 계열 | 128B | 12.8GB | 32배 |

이 표는 벡터 크기만 잰 것이라 양자화하면 모든 곳이 줄어드는 것처럼 보입니다. 같은 1억 개를 조각이 놓이는 자리로 보면 다릅니다. 아래 그림은 구성별로 RAM과 SSD 디스크에 놓이는 양을 보여 줍니다. 원본을 디스크에 보관하는 구성에서는 디스크가 늘고 그래프는 어느 구성에서도 12.8GB 그대로입니다. 계산 과정은 [용량 산정](./capacity-planning.md)에 있습니다.

<TierStack />

recall 손실의 순서는 대체로 비트가 낮을수록 큽니다(FP16, int8, int4, PQ·이진 순으로 커짐). 손실의 크기는 모델과 데이터에 따라 달라서 이 표에는 recall 숫자를 넣지 않았습니다. 참고로 벤더 측정 두 가지를 조건과 함께 적습니다.

- Elastic 블로그: 1024차원 Cohere v3 임베딩 100만 개에서 1비트(BBQ)와 HNSW가 oversampling 3배로 recall 90%를 넘었습니다(Elastic 측정, 조건은 해당 블로그 참고).
- Qdrant 글: DBPedia-entity 한 shard에서 1비트 recall@10이 rescoring 없이 0.605, oversampling 1로 rescoring하면 0.951, oversampling 4면 0.988이었습니다. 비교 기준은 정확 검색이고 Qdrant가 노트북에서 잰 값입니다.

둘 다 "rescoring이 없으면 쓰기 어렵고 있으면 쓸 만하다"는 같은 방향입니다. rescoring의 대가도 있습니다. 같은 Qdrant 글은 메모리를 4GiB로 제한한 조건에서 원본을 디스크에서 다시 읽게 되자 p50 지연이 4.3ms에서 43.4ms로 늘었다고 보고합니다.

## rescoring의 구조와 원본 위치

top 10이 필요하고 oversampling이 3이면 양자화본(RAM)에서 후보 10 × 3 = 30개를 뽑고 그 30개의 원본 FP32를 디스크에서 읽어 정확한 점수로 상위 10개를 고릅니다. 읽는 양은 30 × 4,096B = 122,880B, 약 123KB입니다.

원본 읽기는 질의마다 30번의 작은 읽기입니다. 초당 1,000 질의면 초당 30,000번의 읽기가 되므로, 원본을 SSD에 둘 때는 이 읽기 수를 SSD가 감당하는지 먼저 확인합니다. 원본이 page cache(OS가 읽은 파일 조각을 RAM에 남겨 두는 캐시, [용량 산정](./capacity-planning.md))에 남아 있으면 빠르고 쫓겨나면 위의 Qdrant 측정처럼 느려집니다. 원본을 오브젝트 스토리지에 두면 질의마다 읽기에는 지연이 커서 현실적이지 않습니다. 이 경우는 벡터 저장소에는 양자화본만 두고 원본은 재색인과 감사용으로 보관합니다.

[벡터 인덱스](../vector-index.md)에서 본 대로 rescoring은 후보 안의 순서만 바로잡습니다. 진짜 이웃이 후보에 못 들어온 누락은 oversampling과 `ef`를 올려 후보를 넓혀야 줄어듭니다. 그래서 rescoring을 켰는데 recall이 안 오르면 누락 쪽을 의심합니다.

## 제품별로 노출되는 이름

최신 이름과 기본값은 공식 문서로 확인한 값이고 버전이 바뀌면 달라질 수 있습니다. 내부 구조는 [엘라스틱서치](./elasticsearch.md)와 [밀버스](./milvus.md)에서 다룹니다.

| 제품 | 설정 이름 | 양자화 종류 | 원본과 rescore |
| --- | --- | --- | --- |
| Elasticsearch | `dense_vector`의 `index_options.type`: `int8_hnsw`, `int4_hnsw`, `bbq_hnsw`, `bbq_disk`(Enterprise), `*_flat` | int8, int4, 1비트(BBQ) | 원본 float는 디스크에 유지. `rescore_vector.oversample` |
| OpenSearch | Lucene·Faiss 내장 scalar quantization, Faiss PQ, binary quantization, `mode: on_disk` + `compression_level` | SQ, PQ, 이진 | on_disk는 기본 압축 `32x`이고 rescoring은 기본 켜짐, 원본은 디스크에서 읽음 |
| Milvus | `IVF_SQ8`, `IVF_PQ`, `IVF_RABITQ`, `HNSW_SQ`, `HNSW_PQ`, `HNSW_PRQ`, `DISKANN` | SQ, PQ, RaBitQ | `refine`, `refine_type`, `refine_k`(지원 인덱스에서) |
| Qdrant | `quantization_config`의 `scalar`, `product`, `binary` | int8, PQ, 이진 | 검색 `params.quantization`의 `rescore`, `oversampling`. 원본 벡터는 함께 저장 |
| pgvector | `halfvec`, `bit`, `binary_quantize()`, `subvector()` | FP16, 이진 | 양자화 표현식 인덱스로 후보를 뽑고 원본 컬럼으로 정렬(SQL을 직접 작성) |

Elasticsearch의 기본값은 버전마다 다릅니다. 9.0은 float 벡터를 항상 `int8_hnsw`로 색인했고, 9.1부터는 384차원 이상이면 `bbq_hnsw`, 미만이면 `int8_hnsw`입니다. 9.4와 Serverless에서는 라이선스가 허용하면 `bbq_disk`입니다. 공식 문서 기준으로 `rescore_vector.oversample`은 1.0 초과 10.0 미만이거나 0(끔)이어야 합니다. 새 인덱스를 만들 때 이전 버전의 기본값을 가정하면 메모리 계산이 틀립니다.

Milvus는 같은 문서에서 `IVF_RABITQ`의 `refine_type`을 `SQ6`, `SQ8`, `FP16`, `BF16`, `FP32`로 고르게 합니다. `HNSW_SQ`는 `sq_type`이 `SQ4U`, `SQ6`, `SQ8`, `BF16`, `FP16`이고 `refine_type`은 `sq_type`보다 정밀해야 합니다. `SQ4U`는 Milvus 2.6.8 이상입니다. Qdrant에는 이 외에 TurboQuant(v1.18.0 이상)가 있고 `bits8`(4배)부터 `bits1`(32배)까지 고릅니다. 1비트 계열은 rescoring이 기본 켜져 있고 SQ와 PQ는 기본이 꺼져 있다고 문서에 적혀 있습니다.

설정 예시입니다. 1024차원 임베딩에 Elasticsearch는 이렇게 씁니다.

```json
PUT chunks
{
  "mappings": {
    "properties": {
      "embedding": {
        "type": "dense_vector",
        "dims": 1024,
        "index_options": {
          "type": "bbq_hnsw",
          "rescore_vector": { "oversample": 3.0 }
        }
      }
    }
  }
}
```

Qdrant는 컬렉션에서 양자화본을 RAM에 고정하고 검색 때 rescoring 폭을 정합니다. 위치 설정 이름은 v1.19부터 `memory`입니다(이전 버전은 문서의 Legacy Settings 참고).

```json
PUT /collections/chunks
{
  "vectors": { "size": 1024, "distance": "Cosine" },
  "quantization_config": {
    "scalar": { "type": "int8", "quantile": 0.99, "memory": "pinned" }
  }
}

POST /collections/chunks/points/query
{
  "query": [0.2, 0.1, 0.9],
  "params": { "quantization": { "ignore": false, "rescore": true, "oversampling": 2.0 } },
  "limit": 10
}
```

`quantile`은 눈금 범위를 정할 때 극단값 일부를 잘라내는 기준이고, `ignore: false`는 양자화본을 쓰겠다는 뜻입니다. `oversampling: 2.0`은 `limit`의 2배인 20개를 양자화본으로 뽑아 원본으로 rescoring한다는 뜻입니다.

Milvus의 `HNSW_SQ`는 6비트로 그래프를 짓고 8비트로 rescoring하는 예가 공식 문서에 있습니다.

```python
index_params.add_index(
    field_name="embedding", index_type="HNSW_SQ", metric_type="L2",
    params={"M": 64, "efConstruction": 100,
            "sq_type": "SQ6", "refine": True, "refine_type": "SQ8"})
search_params = {"params": {"ef": 10, "refine_k": 1}}
```

pgvector는 양자화와 rescoring을 SQL로 직접 짭니다. `vector` 타입의 HNSW 인덱스는 2000차원까지이고 `halfvec`는 4000차원, `bit`는 64,000차원까지 색인됩니다. 3072차원 모델은 `halfvec` 인덱스가 필요하다는 뜻입니다.

```sql
-- 이진 양자화 인덱스. 테이블에는 원본 vector 컬럼이 그대로 남음
CREATE INDEX ON chunks USING hnsw ((binary_quantize(embedding)::bit(1024)) bit_hamming_ops);

-- 1단계: 이진으로 후보 30개, 2단계: 원본으로 상위 10개
SELECT * FROM (
  SELECT * FROM chunks
  ORDER BY binary_quantize(embedding)::bit(1024) <~> binary_quantize('[...]') LIMIT 30
) ORDER BY embedding <=> '[...]' LIMIT 10;
```

`<~>`는 Hamming 거리, `<=>`는 코사인 거리 연산자입니다. 안쪽 쿼리가 이진 거리로 후보 30개를 뽑고 바깥 쿼리가 원본으로 상위 10개를 고릅니다.

## 내 데이터에서 재는 방법

일반 경향은 방향만 줄 뿐입니다. 아래 절차로 내 임베딩 모델과 질문에서 직접 잽니다.

1. 실제 질문 300~1000개를 모읍니다. 청크에서 만든 합성 질문보다 실제 로그가 낫습니다.
2. FP32 전수 비교(<Term>FLAT</Term>)로 질문마다 상위 K개를 구해 정답으로 둡니다.
3. 설정별로 같은 질문을 검색해 정답과 겹치는 비율의 평균(<Term k="recall@k">recall@K</Term>)을 구합니다.
4. 설정마다 RAM, 디스크, p95 지연(100번 중 95번이 이 시간 안에 끝나는 값)을 함께 기록합니다.

```python
def recall_at_k(truth, got, k=10):
    # truth, got: 질문별 ID 리스트. 전수 비교 결과 대비 겹친 비율의 평균
    return sum(len(set(t[:k]) & set(g[:k])) / k for t, g in zip(truth, got)) / len(truth)
```

결과는 단계별로 하나의 표에 모읍니다. 칸의 값은 직접 잰 것을 채우며 예시 틀입니다.

| 설정 | oversample | RAM | 디스크 | recall@10 | p95 지연 |
| --- | --- | --- | --- | --- | --- |
| FP32 HNSW (기준) | 없음 | | | | |
| int8 + rescore | 2 | | | | |
| 1비트 + rescore | 3 | | | | |
| 1비트, rescore 끔 | 없음 | | | | |

마지막 줄은 rescoring이 얼마나 되돌리는지 보려는 대조군입니다. 이 recall은 검색 품질이 아니라 FP32 전수 비교와의 일치도입니다. 사람이 표시한 정답 청크 기준의 지표는 [검색 지표](../../evaluation/retrieval-metrics.md)에서 따로 보고 최종 판단에는 두 값을 함께 씁니다.

## 양자화 수준을 낮춰 대응하기 전 체크리스트

메모리가 부족해서 양자화를 내리기로 하기 전에 아래를 확인합니다.

- **줄어드는 곳**: RAM에 상주하는 벡터 부분입니다. int8은 1/4, 이진은 1/32입니다.
- **안 줄어드는 곳**: <Term>HNSW</Term> 그래프(`M`에 비례), 원본 벡터 사본, ID·메타데이터·원문입니다. 이진으로 내리면 그래프가 벡터와 같은 크기가 됩니다(1억 개에서 둘 다 12.8GB).
- **디스크는 늘 수 있음**: Elasticsearch 공식 문서는 원본을 유지하므로 디스크가 int8 약 25%, int4 약 12.5%, bbq 약 3.1% 늘어난다고 적습니다. Qdrant는 원본을 양자화본과 함께 저장합니다. 디스크가 먼저 부족한 환경이면 양자화가 해법이 아닙니다.
- **rescoring 경로**: 원본을 읽을 저장소가 질의 지연을 받쳐 줄 만큼 빠른지 확인합니다(NVMe 등).
- **차원이 낮은 모델**: 1000차원 미만이면 이진은 손실이 클 수 있습니다. int8이나 FP16부터 시도합니다.
- **되돌릴 수 있는지**: 양자화는 인덱스를 만드는 단계의 설정이라 원본이 있으면 인덱스만 다시 빌드하면 됩니다. 원본을 버렸다면 되돌릴 수 없습니다.

선택은 "상황 → 선택"으로 정리합니다.

| 상황 | 선택 | 근거 |
| --- | --- | --- |
| RAM이 조금 모자람 | FP16 또는 int8 | 손실이 작고 문서들이 기본으로 둠 |
| RAM이 많이 모자라고 차원 1024 이상 | 이진 + rescoring | 32배 감소, 위 측정들이 보여 준 방향 |
| 디스크도 빠듯함 | 원본 미보관 또는 Matryoshka 차원 축소 병행 | 원본 보관이 디스크를 늘림 |
| 후보를 많이 뽑을 여유가 없음 | int8 | rescoring 의존도가 낮음 |

## 정리

1. 양자화는 메모리를 줄이는 대신 거리 오차를 만듦
   - 값당 비트: FP32 → FP16 2배, int8 4배, int4 8배, 이진 32배. PQ는 `m`으로 조절(`m = 128`이면 32배)
   - 줄어드는 곳은 RAM 상주 벡터뿐. HNSW 그래프와 원본 사본, 원문은 그대로
2. 손실은 rescoring으로 되돌림
   - 양자화본으로 후보를 oversampling해 뽑고 원본으로 rescoring. 후보 안의 순서 오류만 바로잡음
   - 원본을 디스크에 두면 RAM은 줄고 디스크는 늘어남(1억 개 int8에서 RAM 115.2GB, 디스크 524.8GB)
3. 비트를 줄이는 것과 차원을 줄이는 것은 다른 축
   - Matryoshka는 학습된 모델에서만 앞쪽 칸을 잘라 쓰고 양자화와 곱해짐(256차원 + int8이면 1/16)
   - 이진 양자화는 값 분포가 0 근처에 모인 고차원 모델에서 잘 버틴다고 Qdrant 문서에 적혀 있으나 내 데이터로 재야 함
4. 제품마다 이름과 기본값이 다름
   - Elasticsearch `int8_hnsw`·`bbq_hnsw`, Milvus `HNSW_SQ`·`IVF_RABITQ`, Qdrant `quantization_config`, pgvector `halfvec`·`binary_quantize`
   - 기본 양자화가 버전마다 바뀌므로 새 인덱스 전에 공식 문서의 버전별 기본값 확인

## 퀴즈

<Quiz items={[
  {ask: '1024차원 FP32 벡터 1억 개를 PQ(`m = 64`, 코드 8비트)로 저장합니다. 벡터 부분의 크기와 압축 배율은 무엇입니까?', opts: ['6.4GB, 64배', '12.8GB, 32배', '102.4GB, 4배'], ans: 0, why: '벡터당 코드가 64바이트이고 원본은 4,096바이트라 64배 줍니다. 1억 개면 64B × 1억 = 6.4GB입니다. 12.8GB는 m이 128일 때, 102.4GB는 int8일 때의 값입니다.'},
  {ask: '이진 양자화로 RAM 문제를 풀었는데 디스크가 부족해졌습니다. 원본 FP32를 보관하는 구성입니다. 가장 그럴듯한 원인은 무엇입니까?', opts: ['이진 양자화가 원본을 두 배로 복제하기 때문이다', '원본에 더해 양자화본과 그래프가 추가로 저장되기 때문이다', 'rescoring이 원본을 인덱스 안에 다시 쓰기 때문이다'], ans: 1, why: '양자화본은 원본을 대체하지 않고 원본 옆에 추가됩니다. 1억 개 기준 원본 409.6GB 위에 양자화본과 그래프가 더해져 디스크가 늘어납니다. Elasticsearch 문서가 bbq에서 약 3.1% 증가를 적은 것과 같은 현상입니다.'},
]} />

<details>
<summary>더 깊이: 이진 양자화의 거리 추정과 참고한 공식 문서</summary>

이진 양자화에서 두 벡터의 거리는 Hamming distance로 셉니다. 1024비트 두 개의 XOR을 구하고 1의 개수(popcount)를 세면 되므로 FP32 곱셈 1024번보다 훨씬 적은 연산입니다. Milvus의 `IVF_RABITQ` 문서는 이 성능이 하드웨어 popcount 명령에 의존하므로 AVX512 VPOPCNTDQ를 지원하는 CPU(Intel Ice Lake 이상, AMD Zen 4 이상)를 권한다고 적습니다.

RaBitQ는 벡터를 중심점으로 정규화한 뒤 D비트 코드로 바꾸고 거리의 추정 오차에 이론적 상한을 줍니다(원 논문의 주장). Elasticsearch BBQ는 벡터당 1비트 코드에 보정용 float 값을 붙입니다(유클리드 2개, 내적 3개). 질의 쪽은 int4로 양자화해(비대칭 양자화) 비트 연산으로 점수를 추정합니다. 이 정보는 Elastic 블로그 기준입니다.

버전과 문서 차이로 이 문서에서 단정하지 않은 것은 다음과 같습니다.

- OpenSearch `on_disk` 모드의 rescore 기본 `oversample_factor`: 문서 버전마다 값이 다르게 적혀 있어 생략했습니다.
- Milvus `HNSW_SQ`에서 `refine`을 켰을 때 FP32 원본이 따로 저장되는지: 해당 문서에 명시되어 있지 않습니다. `IVF_PQ` 문서에는 refine 옵션이 나오지 않습니다.
- Milvus `HNSW_PQ`, `HNSW_PRQ`의 파라미터: 인덱스 목록에서 이름만 확인했습니다.
- Qdrant TurboQuant의 설정 키 이름: 문서에서 `bits` 값만 확인했습니다.

참고한 공식 문서(2026-12 확인):

- https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/dense-vector
- https://www.elastic.co/search-labs/blog/better-binary-quantization-lucene-elasticsearch
- https://docs.opensearch.org/latest/vector-search/optimizing-storage/knn-vector-quantization/
- https://docs.opensearch.org/latest/vector-search/optimizing-storage/disk-based-vector-search/
- https://milvus.io/docs/index-explained.md
- https://milvus.io/docs/hnsw-sq.md
- https://milvus.io/docs/ivf-pq.md
- https://milvus.io/docs/ivf-rabitq.md
- https://qdrant.tech/documentation/guides/quantization/
- https://qdrant.tech/documentation/search-tuning/when-your-collection-outgrows-ram/
- https://github.com/pgvector/pgvector
- https://arxiv.org/abs/2405.12497

</details>

이 글의 양자화는 벡터 DB에 저장하는 벡터 값의 양자화입니다. LLM 가중치의 양자화(int8, fp8, GGUF)는 [효율적 추론](../../inference/efficient-inference.md)에서 다룹니다.
