---
title: 일래스틱서치와 오픈서치 (Elasticsearch·OpenSearch)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ElasticsearchDiskStack from '@site/src/components/viz/ops/ElasticsearchDiskStack';
import SegmentLife from '@site/src/components/viz/ops/SegmentLife';
import Term from '@site/src/components/Term';

Elasticsearch는 <Term>역색인</Term>(inverted index)으로 키워드 검색을 하는 검색 엔진이고, 8.x부터 <Term>벡터 검색</Term>(`dense_vector`, <Term>HNSW</Term>)도 같은 인덱스에서 합니다. OpenSearch는 같은 계보에서 갈라진 프로젝트로, 벡터는 `knn_vector` 필드와 k-NN 플러그인으로 다룹니다.

<Term>RAG</Term>나 <Term>에이전트</Term>를 만들 때 이 문서의 내용은 이런 상황에서 쓰입니다.

- **디스크 경보**: 벡터를 색인하자 <Term>shard</Term> 용량이 예상보다 훨씬 크게 늘고 watermark 경보가 뜹니다.
- **knn 지연**: 데이터가 늘자 검색 지연이 갑자기 튑니다. 원인이 CPU가 아니라 RAM(page cache, OS가 읽은 파일 조각을 RAM에 남겨 두는 캐시)인 경우가 많습니다.
- **<Term k="quantization">양자화</Term> 선택**: `int8_hnsw`, `bbq_hnsw` 같은 `index_options` 중 무엇을 고를지 정해야 합니다.
- **ES냐 전용 <Term>벡터 DB</Term>냐**: 이미 ES를 운영 중일 때 벡터까지 추가할지 판단합니다.

## 배경

RAG 검색은 [임베딩 검색](../retrieval.md)만으로 끝나지 않습니다. 오류 코드 `E-4031`, 제품명, 사람 이름처럼 글자가 정확히 맞아야 하는 질문은 <Term>임베딩</Term>이 약해서 키워드 검색을 함께 씁니다. 벡터 DB를 따로 두면 필터(권한, 날짜, 문서 종류)도 두 곳에 맞춰야 하므로, 이미 ES를 쓰고 있다면 같은 인덱스에 벡터 필드를 하나 더 두는 쪽이 간단해 보입니다.

대가는 디스크와 RAM으로 치릅니다. 벡터는 문서 하나당 4KB(1024차원 FP32)로, 텍스트 청크 하나보다 큽니다. 여기에 HNSW 그래프, 양자화 사본(검색용으로 따로 만드는 압축본), <Term>replica</Term>, merge 여유 공간이 겹칩니다. 아래 그림은 청크 하나가 디스크에 남기는 조각을 합친 뒤 거기에 1억 개와 replica를 곱합니다. 숫자는 벡터를 <Term>int8</Term>로 압축하는 `int8_hnsw` 설정으로 색인한 경우입니다.

<ElasticsearchDiskStack />

벡터 원본이 청크 하나의 절반이 넘습니다. 양자화 사본과 replica까지 더하면 최종 디스크는 벡터 원본의 몇 배가 됩니다(1억 개의 원본 크기 계산은 [용량 산정](./capacity-planning.md)). 반면 검색 때 RAM에 올려 두어야 하는 몫은 이 중 양자화 사본과 그래프뿐입니다. 이 문서는 이 숫자가 어디서 나오는지 구성요소별로 분해한 뒤 줄이는 설정과 그 대가를 정리합니다. 벡터 DB 쪽 사정은 [Milvus](./milvus.md)에서 메모리 중심으로 다룹니다.

## 기초 구조

**역색인**은 "단어 → 그 단어가 든 문서 목록" 표입니다. 책 뒤의 찾아보기와 같습니다. 문서 3개로 만들어 봅니다.

| 문서 | 내용 |
| --- | --- |
| 1 | 휴가 신청 방법 |
| 2 | 연차 휴가 일수 |
| 3 | 연차 신청 절차 |

| 단어 | 문서 목록 |
| --- | --- |
| 휴가 | 1, 2 |
| 신청 | 1, 3 |
| 연차 | 2, 3 |
| 방법 · 일수 · 절차 | 각각 1 · 2 · 3 |

"연차 신청"을 검색하면 "연차"의 목록(2번, 3번)과 "신청"의 목록(1번, 3번)을 겹쳐 3번이 두 단어를 모두 가졌음을 바로 압니다. 문서를 처음부터 읽지 않습니다. 실제 인덱스에는 단어 위치(positions)와 문서 길이(norms)도 같이 저장되어 구문 검색과 점수 계산에 쓰입니다.

**BM25**는 이 목록으로 점수를 매기는 기본 공식입니다. 단어가 문서에 많이 나올수록, 흔하지 않은 단어일수록, 문서가 짧을수록 점수가 높습니다. 많이 나온다고 점수가 끝없이 오르지는 않습니다. 기본값 `k1 = 1.2`(단어 빈도 효과가 포화되는 속도), `b = 0.75`(문서 길이 보정의 세기)에서 문서 길이가 평균일 때 단어 빈도(tf)에 따른 점수 기여는 \(\dfrac{tf \times (k_1 + 1)}{tf + k_1} = \dfrac{tf \times 2.2}{tf + 1.2}\)입니다.

```text
tf = 1    1 × 2.2 / (1 + 1.2)   = 2.2 / 2.2   = 1.00
tf = 3    3 × 2.2 / (3 + 1.2)   = 6.6 / 4.2   ≈ 1.57
tf = 10  10 × 2.2 / (10 + 1.2)  = 22 / 11.2   ≈ 1.96
```

빈도가 10배여도 점수는 2배가 되지 않습니다. 전체 공식은 아래 details에 있습니다. [TF-IDF](../../nlp/tf-idf.md)의 개량판으로 보면 됩니다.

저장 단위는 이렇게 쌓입니다.

```text
index (예: chunks)
 ├─ primary shard 0 ── replica 0'      shard = 독립된 Lucene 인덱스. 문서가 해시로 나뉘어 들어감
 ├─ primary shard 1 ── replica 1'
 └─ ...
      각 shard = 여러 segment (한 번 쓰면 수정 불가, immutable)
```

- **shard**: 인덱스를 나눈 조각입니다. `index.number_of_shards` 기본값은 1이고 생성 시에만 정합니다.
- **replica**: shard의 복사본입니다. `index.number_of_replicas` 기본값은 1이라 디스크가 기본으로 2배입니다.
- **segment**: shard 안의 불변 파일 묶음입니다. 문서를 수정하면 옛 문서에 삭제 표시만 하고 새 문서를 새 segment에 씁니다.
- **refresh**: 새 문서를 검색되게 만드는 작업으로, 새 segment를 만듭니다. `index.refresh_interval` 기본값은 `1s`입니다.
- **merge**: 작은 segment를 큰 segment로 합치고, 이때 삭제 표시된 문서를 실제로 버립니다. 백그라운드에서 자동으로 돕니다.

segment가 불변이라는 점이 디스크 용량에 영향을 줍니다. 아래 그림은 한 shard 안에서 segment가 생기고 문서가 수정되고 merge로 합쳐지는 과정을 단계별로 따라갑니다. 칸 하나가 문서 하나이고 숫자는 설명용입니다. 파랑은 삭제되지 않은 문서, 주황은 수정으로 새로 쓰인 문서, 회색 빗금은 삭제 표시만 된 문서(공간은 그대로 차지합니다), 보라는 merge가 새로 쓰는 segment입니다. 맨 아래 막대가 디스크 합계입니다.

4단계(문서 수정)에서 문서를 고쳤는데 합계가 왜 늘어나는지, 5단계(merge 진행 중)에서 합계가 왜 가장 커지는지 보세요.

<SegmentLife />

## 디스크가 커지는 이유

벡터 필드가 있는 인덱스의 디스크는 아래 조각의 합입니다. 각 조각을 줄이는 설정이 다르므로 어느 조각이 큰지부터 봅니다. 필드별 크기는 Analyze index disk usage API로 잴 수 있습니다.

| 조각 | 무엇이 쌓이나 | 줄이는 설정 (대가) |
| --- | --- | --- |
| 벡터 원본 | `dense_vector` 원본이 차원 × 4B(float). 양자화해도 원본은 디스크에 남음 | `element_type: bfloat16`으로 절반(9.3+. 값이 약간 달라짐) |
| HNSW 그래프 | 벡터마다 이웃 링크. 공식 식은 벡터당 `4 × m`B(`m` 기본 16) | `m` 낮춤(<Term k="인덱스 recall">recall</Term> 하락) |
| 양자화 사본 | 검색용 양자화 사본이 원본 옆에 추가됨. `int8` 약 +25%, `int4` 약 +12.5%, `bbq` 약 +3.1% | 더 낮은 비트 선택(recall 하락, rescore로 보완) |
| `_source` | 문서 원문 JSON을 통째로 저장 | 벡터 제외(아래), `best_compression`, synthetic source(구독 필요) |
| 역색인·doc values | text는 역색인, keyword·숫자는 doc values(정렬·집계용 열 저장) | `"index": false`, `"doc_values": false`, `dynamic: false`, `match_only_text` |
| replica | shard 전체의 복사본 | `number_of_replicas` 낮춤(장애 내성 하락) |
| merge 임시 공간 | 합치는 동안 옛 segment와 새 segment가 공존 | 디스크 여유 확보. force merge는 공식 문서 기준 최대 3배 |
| 삭제 문서 | 삭제 표시만 되고 merge 때까지 공간 차지 | 정기 merge에 맡김. 쓰기 중인 인덱스에 force merge는 금물 |

세 가지를 살펴봅니다.

- **벡터가 `_source`에 또 들어가는가.** 9.x 문서 기준 `index.mapping.exclude_source_vectors`가 새 인덱스에서 기본 켜져 있어 벡터는 저장된 `_source`에서 빠지고, reindex 때는 내부 저장분에서 복원됩니다. 이 설정을 `false`로 두면 원문 벡터와 내부 표현이 둘 다 저장되어 크기가 늘어납니다. 이전 버전 인덱스는 벡터가 `_source`에 들어 있을 수 있으므로 버전을 확인합니다.
- **`_source` 자체를 끄는 것은 위험합니다.** `"_source": {"enabled": false}`는 update, reindex, 하이라이트가 안 됩니다. 문서는 꼭 필요할 때만 쓰라고 합니다. 텍스트 청크는 보통 답변 생성에 필요하니 끄지 않습니다.
- **`best_compression`**은 `_source`와 stored fields를 더 세게 압축합니다. 최신 문서 기준 ZSTD를 쓰고 stored fields 읽기가 느려집니다. 벡터 원본에는 큰 효과가 없습니다. 실수 4바이트는 잘 압축되지 않습니다.

경보 쪽 숫자도 알아 둡니다. 디스크 사용률이 85%(`watermark.low`)를 넘으면 새 replica 할당이 멈추고 90%(`high`)에서 shard를 옮기려 하며 95%(`flood_stage`)에서 인덱스가 읽기 전용이 됩니다. 계산한 용량을 100%로 채우면 안 됩니다.

```json
PUT chunks
{
  "settings": {
    "index": { "number_of_shards": 6, "number_of_replicas": 1,
               "codec": "best_compression", "refresh_interval": "30s" }
  },
  "mappings": {
    "dynamic": false,
    "properties": {
      "text":     { "type": "text" },
      "doc_id":   { "type": "keyword", "doc_values": false },
      "tenant":   { "type": "keyword" },
      "embedding": {
        "type": "dense_vector", "dims": 1024, "similarity": "cosine",
        "index_options": { "type": "bbq_hnsw" }
      }
    }
  }
}
```

## 벡터 검색 설정

`dense_vector`의 `index_options.type`은 이렇습니다(9.x 문서 기준).

| type | 저장 방식 | 비고 |
| --- | --- | --- |
| `hnsw` | 양자화 없음 | `byte`, `bit` 원소의 기본값 |
| `int8_hnsw` | int8 양자화 | 9.0에서 float 기본값. 이후 384차원 미만 기본값 |
| `int4_hnsw` | <Term>int4</Term> 양자화 | RAM 약 8분의 1. rescore가 도움이 됨 |
| `bbq_hnsw` | <Term>이진 양자화</Term>(BBQ) | 9.1부터 384차원 이상 float 기본값. RAM 약 32분의 1 |
| `flat` · `int8_flat` · `int4_flat` · `bbq_flat` | 그래프 없이 전수 비교 | 작은 인덱스나 필터 후 소량 |
| `bbq_disk` | <Term>k-means</Term> 분할 + BBQ(DiskBBQ) | 9.2+, Enterprise 구독. 9.4+ 기본값(라이선스 허용 시) |

공통 값은 `m` 기본 16, `ef_construction` 기본 100, `similarity` 기본 `cosine`, `dims` 최대 4096입니다. HNSW 파라미터의 뜻은 [벡터 인덱스](../vector-index.md)를, 양자화 방식 비교는 [양자화 실무](./quantization.md)를 봅니다.

검색 요청에서 만지는 값은 `k`, `num_candidates`, `rescore_vector`입니다.

```json
POST chunks/_search
{
  "knn": {
    "field": "embedding", "query_vector": [0.12, -0.03],
    "k": 10, "num_candidates": 100,
    "rescore_vector": { "oversample": 3.0 },
    "filter": { "term": { "tenant": "a" } }
  }
}
```

- **`num_candidates`**: shard마다 모으는 후보 수입니다. 기본값은 `1.5 × k`, 상한은 10,000입니다. 올리면 recall이 오르고 느려집니다. shard가 6개이고 100이면 후보 600개를 모아 합쳐 상위 `k`개를 고릅니다.
- **`rescore_vector.oversample`**: 양자화 필드에서 `k × oversample`개를 원본 벡터로 다시 계산해 순서를 바로잡습니다. BBQ 필드의 매핑 기본값은 3.0입니다. 비양자화 필드에서는 무시됩니다. 원본을 읽으므로 원본이 page cache에 없으면 디스크를 읽습니다.
- **필터**: 근사 검색 중에 적용되는 <Term>pre-filter</Term>입니다. 자세한 동작은 [필터·하이브리드 검색](./filtered-hybrid-search.md)에서 다룹니다. 키워드와 벡터를 합치는 <Term k="hybrid search">하이브리드</Term>(<Term>RRF</Term>, retriever)도 같은 문서를 봅니다.

**벡터는 JVM heap이 아니라 OS page cache에 올라갑니다.** 벡터 파일이 <Term>mmap</Term>으로 열려 있고, 자주 읽는 부분을 OS가 남는 RAM에 캐시합니다. 그래서 heap을 늘려도 소용없고, 노드의 heap 밖 RAM이 중요합니다. 공식 문서의 필요 RAM 식은 이렇습니다.

| 타입 | 필요 RAM (벡터 `n`개, 차원 `d`) |
| --- | --- |
| 비양자화 HNSW | `n × 4d` (원본) + `n × 4 × m` (그래프) |
| `int8_hnsw` | `n × (d + 16)` + 그래프 |
| `int4_hnsw` | `n × (⌈d/2⌉ + 16)` + 그래프 |
| `bbq_hnsw` | `n × (⌈d/64⌉ × 8 + 14)` + 그래프 |

양자화하면 원본은 rescore 때만 읽으므로 필수 RAM에서 빠집니다. 하지만 RAM이 모자라도 오류는 나지 않고 느려집니다. 공식 문서 표현으로 working set(검색 중 자주 읽는 데이터 묶음)이 캐시에 안 들어가면 "지연이 급격히 오릅니다". 디스크 용량 문제가 아니라 지연 문제입니다.

**segment 수가 지연을 정합니다.** shard의 segment마다 HNSW 그래프가 따로 있어 knn 검색은 모든 segment를 각각 탐색합니다. 공식 문서는 segment가 적으면 검색이 "최대 몇 배" 빨라질 수 있다고 적습니다. 대량 색인 중에는 `refresh_interval`을 `-1`(refresh 끔)로 두고 `index.merge.policy.max_merged_segment`(합쳐진 segment 크기의 상한, 기본 5GB)를 10~20GB로 올려 더 크게 합쳐지게 하라고 문서가 권합니다. 그러면 segment 수가 줄어듭니다. 색인을 마친 읽기 전용 인덱스에서만 `max_num_segments=1` force merge를 씁니다. 그때는 shard 크기의 최대 3배 여유가 필요합니다.

## 오픈서치와 차이

OpenSearch 문서의 최신판(3.x) 기준입니다. 같은 이름의 개념이 다르게 노출됩니다.

| 항목 | Elasticsearch | OpenSearch |
| --- | --- | --- |
| 벡터 필드 | `dense_vector` | `knn_vector` (인덱스에 `index.knn: true`) |
| 엔진 | <Term>Lucene</Term> 단일 | `faiss`(기본값), `lucene`, `nmslib`(deprecated. 3.0에서 새 인덱스 생성이 막혔다는 릴리스 노트 보고가 있어 버전 확인 필요), `jvector`(플러그인) |
| 방법 | HNSW, flat, DiskBBQ | `hnsw`, `ivf`(Faiss, 학습 필요), `flat`, `disk_ann`(jvector) |
| 양자화 | `int8`·`int4`·`bbq`를 `index_options`로 | `compression_level`(`1x`~`32x`), Faiss `sq`(fp16, bf16, 1·2·4비트)·`pq`, Lucene scalar |
| 디스크 모드 | `bbq_disk` (Enterprise) | `mode: on_disk` (2.17+). 기본 `32x`, 2단계 검색(양자화 사본 → 원본 rescore) |
| 최대 차원 | 4096 | 16,000 |
| 메모리 모델 | Lucene이 page cache(mmap) 사용 | Faiss·nmslib 인덱스는 JVM 밖 native memory에 로드하고 k-NN circuit breaker가 상한을 관리. Lucene 엔진은 Lucene 자체 방식 |
| 벡터 `_source` | 새 인덱스 기본 제외 | `index.knn.derived_source.enabled` 기본 `true`(k-NN 인덱스) |

`mode: on_disk`는 양자화 사본을 메모리에 두고 원본은 디스크에서 읽어 rescore합니다. "메모리를 줄이는 대신 지연을 조금 내준다"는 설계입니다. 원본이 디스크에 남는다는 점은 ES와 같습니다. rescore 배수 `oversample_factor`의 기본값은 문서 버전마다 달라 여기서는 적지 않습니다. 두 제품은 API가 갈라진 지 오래라 쿼리 DSL과 설정을 그대로 옮길 수 없습니다. 쓰는 쪽 버전의 문서를 따로 확인합니다.

## 규모 계산

공통 시나리오(청크 1억 개, 1024차원 FP32)를 ES에 적용합니다. 계산 가정은 이렇습니다.

- 벡터 원본은 문서당 4,096B이고 GB는 10^9입니다.
- 그래프는 공식 식대로 `4 × m`B이고 `m = 16`이라 64B입니다.
- 양자화 사본은 공식 식대로 int8 1,040B, int4 528B, bbq 142B입니다.
- 벡터를 `_source`에 저장하지 않습니다(9.x 새 인덱스 기본).
- 텍스트와 메타 필드(역색인, doc values, `_source` 본문)는 문서당 1,500B로 가정합니다. 이 값은 가정이므로 실제 데이터로 재야 합니다.
- replica는 1(총 2벌)입니다. merge 여유와 watermark 여유는 포함하지 않았습니다.

| 설정 | 원본 | 양자화 사본 | 그래프 | 텍스트 | 1벌 디스크 | replica 1 포함 | 필수 RAM (1벌) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `hnsw` (float) | 409.6GB | 0 | 6.4GB | 150GB | 566.0GB | 1,132GB | 416.0GB |
| `int8_hnsw` | 409.6GB | 104.0GB | 6.4GB | 150GB | 670.0GB | 1,340GB | 110.4GB |
| `int4_hnsw` | 409.6GB | 52.8GB | 6.4GB | 150GB | 618.8GB | 1,237.6GB | 59.2GB |
| `bbq_hnsw` | 409.6GB | 14.2GB | 6.4GB | 150GB | 580.2GB | 1,160.4GB | 20.6GB |
| `bbq_hnsw` + `bfloat16` | 204.8GB | 14.2GB | 6.4GB | 150GB | 375.4GB | 750.8GB | 20.6GB |

각 칸은 문서당 바이트에 10^8을 곱한 값입니다(4,096B → 409.6GB, 1,040B → 104.0GB, 64B → 6.4GB, 텍스트 1,500B → 150GB). 1벌 디스크는 네 칸의 합이고 필수 RAM은 양자화 사본과 그래프의 합입니다(양자화 없는 `hnsw`는 원본과 그래프). 예를 들어 `int8_hnsw`는 디스크 409.6 + 104.0 + 6.4 + 150 = 670.0GB, RAM 104.0 + 6.4 = 110.4GB입니다.

읽는 법입니다.

- **비트를 낮춰도 디스크는 크게 줄지 않습니다.** `int8_hnsw`에서 `bbq_hnsw`로 비트를 낮추면 1벌당 89.8GB가 줄지만 원본 409.6GB는 그대로입니다. 비트를 낮춰서 얻는 가장 큰 이득은 디스크가 아니라 RAM(110.4GB → 20.6GB)입니다.
- **원본 자체를 줄이려면** `bfloat16`(절반), replica 수, 벡터 차원 축소([양자화 실무](./quantization.md)의 <Term>Matryoshka</Term>)가 필요합니다.
- **벡터를 `_source`에도 저장하면** 위 표에 최소 409.6GB가 더 붙습니다(JSON 텍스트라 실제로는 더 큼). `hnsw` 기준 566GB가 975.6GB로 약 1.7배가 됩니다. 이전 버전 인덱스에서 디스크가 예상보다 크게 나오는 원인이 될 수 있습니다.
- **DiskBBQ(`bbq_disk`)** 는 RAM을 더 줄입니다. 공식 식으로 중심점 약 0.27GB와 클러스터 최대 28.8GB(보수적 상한)이므로, 인덱스 전체보다 훨씬 작은 RAM으로 돌 수 있습니다. 대신 Enterprise 구독이 필요합니다.

shard 크기를 50GB로 잡는다면(가정) `hnsw` 1벌 566GB는 shard 11~12개가 됩니다. 노드 수와 shard 배치를 잡는 방법은 [용량 산정](./capacity-planning.md)을 봅니다.

## 맞는 상황과 아닌 상황

| 상황 | 선택 | 근거 |
| --- | --- | --- |
| 이미 ES를 운영 중이고 키워드, 필터, 벡터를 한 곳에서 | ES에 `dense_vector` 추가 | 시스템과 권한·필터 모델이 하나 |
| 청크 수천만 개 이하, 전용 클러스터가 부담스러움 | ES `bbq_hnsw`나 `int8_hnsw` | 디스크 수백 GB 안에서 해결 |
| 정확 일치(코드, 이름)와 의미 검색을 모두 써야 함 | ES 하이브리드(RRF) | BM25와 knn을 한 요청에서 결합 |
| 벡터만 수억 개 이상, 키워드는 거의 안 씀 | 전용 벡터 DB([비교](./vector-db-comparison.md)) | 원본이 디스크에 항상 남는 구조라 디스크 비용이 큼 |
| 메모리를 더 줄여야 하고 디스크 SSD는 넉넉 | ES `bbq_disk`(Enterprise)나 [Milvus](./milvus.md)의 <Term>DiskANN</Term> | 인덱스 일부를 디스크에 두는 설계 |

## 정리

1. ES 디스크는 조각의 합이고 벡터 원본이 최대 조각
   - 1억 × 1024에서 원본 409.6GB, 그래프 6.4GB, 양자화 사본 14~104GB
   - 양자화 사본은 원본 옆에 추가됨. 비트를 낮춰도 원본은 줄지 않음
2. 양자화 비트 하향은 RAM 절감책
   - `int8_hnsw` → `bbq_hnsw`로 필수 RAM 110.4GB → 20.6GB, 디스크는 89.8GB 감소
   - 디스크가 목표면 `bfloat16`, replica, `_source` 벡터 제외를 먼저 점검
3. 벡터는 page cache에 올라감
   - heap 조정은 무관. RAM이 모자라면 오류 없이 느려짐
   - segment 수가 많을수록 knn 지연이 커지므로 대량 색인 뒤 segment 정리
4. OpenSearch는 이름과 모델이 다름
   - `knn_vector`, 엔진 선택, `mode: on_disk`, `compression_level`. 설정을 그대로 옮길 수 없음

## 퀴즈

<Quiz items={[
  {ask: '1억 × 1024 FP32를 `int8_hnsw`로 쓰다가 디스크가 부담이라 `bbq_hnsw`로 바꿨습니다. 원본은 그대로입니다. 1벌당 디스크는 대략 얼마나 줄어듭니까?', opts: ['약 400GB(원본이 사라짐)', '약 90GB(양자화 사본이 104GB에서 14GB로)', '거의 변화 없음'], ans: 1, why: '양자화 사본이 1,040B에서 142B로 줄어 104.0GB에서 14.2GB가 되므로 약 89.8GB 감소입니다. 원본 409.6GB는 rescore용으로 디스크에 남습니다. 대신 필수 RAM이 크게 줄어듭니다.'},
  {ask: '데이터가 늘자 knn 검색 지연이 몇 배로 늘었습니다. CPU 사용률은 낮고 디스크 읽기량이 급증했습니다. 가장 먼저 볼 곳은 무엇입니까?', opts: ['JVM heap 크기를 키운다', '노드의 heap 밖 RAM(page cache)이 벡터 working set을 담는지 확인한다', '`k`를 10에서 1로 줄인다'], ans: 1, why: '벡터는 heap이 아니라 OS page cache에 올라갑니다. working set이 캐시에 안 들어가면 검색이 디스크를 읽어 지연이 급격히 늘어납니다. RAM을 늘리거나 더 낮은 비트로 양자화해 필요한 RAM을 줄입니다.'},
]} />

## 영상으로 보기

- [Inverted Index - The Data Structure Behind Search Engines](https://www.youtube.com/watch?v=iHHqnyThrqE): Arpit Bhayani, 약 15분, 영어
- [What are Elasticsearch shards? Why do they matter?](https://www.youtube.com/watch?v=NxpZyQVO0K4): George Bridgeman, 약 17분, 영어

<details>
<summary>더 깊이: BM25 식과 참고한 공식 문서</summary>

BM25는 질의의 단어 \(t\)마다 점수를 더합니다. \(f\)는 문서 안 단어 빈도, \(|d|\)는 문서 길이, \(\text{avgdl}\)은 평균 길이입니다.

\[
\text{score}(q,d) = \sum_{t \in q} \text{IDF}(t) \cdot \frac{f(t,d)\,(k_1 + 1)}{f(t,d) + k_1\left(1 - b + b\,\frac{|d|}{\text{avgdl}}\right)}
\]

\(k_1\)(기본 1.2)은 빈도가 점수에 미치는 포화 속도, \(b\)(기본 0.75)는 길이 보정의 세기입니다. 본문의 식은 \(|d| = \text{avgdl}\)이라 \(b\) 항이 사라진 경우입니다.

규모 계산은 공식 문서의 벡터당 식을 그대로 곱한 값입니다. 그래프 식은 문서가 `4 × m`B로 적었고, OpenSearch 쪽은 버전별 문서에 `1.1 × (4d + 8m)`B 같은 다른 식이 있어 제품마다 다릅니다. 어느 쪽이든 1억 개에서 그래프는 수 GB~십수 GB로 원본 409.6GB에 비해 작습니다. 최신 버전 번호(ES 9.4 이상의 기본값 변화, OpenSearch 3.x의 새 옵션)는 계속 바뀌므로 쓰는 버전의 문서를 확인합니다.

참고한 공식 문서입니다.

- https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/dense-vector
- https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/approximate-knn-search
- https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/disk-usage
- https://www.elastic.co/docs/solutions/search/vector/knn/optimize-performance-accuracy
- https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-knn-query
- https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-source-field
- https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/doc-values
- https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules
- https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity
- https://www.elastic.co/docs/reference/elasticsearch/configuration-reference/cluster-level-shard-allocation-routing-settings
- https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-forcemerge
- https://docs.opensearch.org/latest/mappings/supported-field-types/knn-vector/
- https://docs.opensearch.org/latest/mappings/supported-field-types/knn-methods-engines/
- https://docs.opensearch.org/latest/vector-search/optimizing-storage/disk-based-vector-search/
- https://docs.opensearch.org/latest/vector-search/settings/
- https://docs.opensearch.org/latest/vector-search/performance-tuning-indexing/

</details>
