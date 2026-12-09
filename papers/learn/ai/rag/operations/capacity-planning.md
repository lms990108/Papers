---
title: 용량 산정 (capacity planning)
sidebar_position: 1
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import TierStack from '@site/src/components/viz/ops/TierStack';
import CapacityPartsStack from '@site/src/components/viz/ops/CapacityPartsStack';
import Term from '@site/src/components/Term';

용량 산정은 벡터를 N개 넣었을 때 메모리(RAM)와 디스크를 각각 얼마나 쓰는지 미리 계산하는 일입니다. 이 소분류의 다른 문서는 모두 여기서 계산한 숫자를 기준으로 합니다.

<Term>벡터 DB</Term>나 검색 엔진을 붙일 때 이 계산이 나오는 곳은 네 군데입니다.

- **노드 사양**: 서버 한 대에 RAM과 디스크를 얼마나 달지 정합니다.
- **인덱스 설정**: <Term k="quantization">양자화</Term> 수준, <Term>HNSW</Term>의 `M`, 원본 벡터를 어디에 둘지 고릅니다.
- **<Term>replica</Term>와 <Term>shard</Term> 수**: 복제본을 몇 개 둘지, 몇 조각으로 나눌지 정합니다.
- **비용 견적**: <Term>청크</Term> 수가 10배가 되면 비용이 얼마나 되는지 답해야 합니다.

## 한계

프로토타입은 청크 1만 개로 노트북에서 돌아가지만 문서 100만 건을 청크 100개씩으로 나눈 서비스는 청크가 1억 개입니다. 이때 장애는 대개 두 모양으로 옵니다. 인덱스가 RAM에 들어가지 않아 프로세스가 죽거나 검색이 수 초씩 걸립니다. 또는 색인 도중에 디스크가 가득 차서 작업이 멈춥니다.

미리 계산할 때 먼저 하는 일은 벡터 크기를 곱하는 것입니다. 그런데 이 값은 필요한 양의 일부일 뿐입니다. 실제로는 벡터 말고도 자리를 차지하는 것들이 있습니다.

- 벡터 사이를 잇는 그래프(HNSW)가 따로 자리를 차지합니다.
- ID, 메타데이터, 원문 텍스트도 저장됩니다.
- 복제본(replica)이 있으면 전부 그만큼 곱해집니다.
- 색인을 만들거나 segment(데이터를 담는 파일 묶음)를 합치는 동안 일시적으로 더 큽니다.

청크 1억 개, 1024차원 FP32에서 이 네 가지를 차례로 더해 보겠습니다. 막대 하나가 한 단계이고 각 줄은 앞 줄에 몫을 더한 합입니다. 청크 하나에 ID 8바이트, 메타데이터 200바이트, 원문 2KB가 붙는다고 가정했습니다.

<CapacityPartsStack />

맨 위 줄이 처음 곱해 본 값이고 점선 눈금이 그 길이입니다. 빠뜨린 몫이 이만큼 커서 프로세스가 죽거나 디스크가 먼저 가득 찹니다.

그림은 모든 몫을 한 덩어리로 더했지만 실제 용량은 어디에(RAM인가 디스크인가) 두는지와 몇 비트로 저장하는지에 따라 달라집니다. 아래에서는 이 둘을 축으로 계산표를 만들고 소규모 샘플로 실측해 검증하는 절차까지 다룹니다. 비트를 낮추는 방법은 [양자화 실무](./quantization.md)에서 설명합니다.

## 원본 벡터 크기

기준 예시는 청크 1억 개, <Term>임베딩</Term> 1024차원, FP32(4바이트)입니다.

\[
1024 \times 4\text{B} = 4{,}096\text{B}, \qquad 10^8 \times 4{,}096\text{B} = 409.6\text{GB}
\]

GB는 \(10^9\)바이트 기준입니다. \(2^{30}\) 기준(GiB)으로는 약 381GiB입니다. 이 문서의 GB는 모두 \(10^9\)입니다.

차원과 바이트 수가 곱으로 들어가므로, 둘 중 하나를 줄이면 그대로 줄어듭니다. 같은 1억 개에서 저장 형태별 크기는 아래와 같습니다. 각 열은 "차원 × 값 하나의 크기"입니다.

| 저장 형태 | 값 하나 | 벡터 1개 (1024차원) | 1억 개 |
| --- | --- | --- | --- |
| FP32 | 4B | 4,096B | 409.6GB |
| <Term k="fp16">FP16</Term> / <Term k="bfloat16">BF16</Term> | 2B | 2,048B | 204.8GB |
| <Term>int8</Term> | 1B | 1,024B | 102.4GB |
| <Term>int4</Term> | 0.5B | 512B | 51.2GB |
| binary (1bit) | 1/8B | 128B | 12.8GB |

제품마다 벡터에 보정값을 몇 바이트 덧붙이기도 합니다. <Term>Elasticsearch</Term> 공식 문서의 식은 int8이 `차원 + 16`바이트, int4가 `⌈차원/2⌉ + 16`바이트(⌈ ⌉는 올림), bbq(1비트 이진 양자화)가 `⌈차원/64⌉ × 8 + 14`바이트입니다. 1024차원이면 1,040B, 528B, 142B이고, 1억 개로는 104.0GB, 52.8GB, 14.2GB입니다. 위 표의 이상적인 값보다 조금 큽니다.

## HNSW 그래프 오버헤드

HNSW는 벡터마다 이웃 링크 목록을 들고 있습니다. 링크 하나는 이웃의 번호이고 보통 4바이트입니다. 맨 아래 층은 점마다 최대 \(2M\)개를 이으므로(`M`은 [벡터 인덱스](../vector-index.md)에서 다룬 점당 이웃 수입니다) 다음과 같이 어림합니다.

\[
\text{그래프} \approx N \times 2M \times 4\text{B}
\]

`M = 16`이면 벡터당 16 × 2 × 4B = 128B이고 1억 개에서 12.8GB입니다. `M = 32`면 25.6GB입니다. 위층 링크는 점 수가 급격히 줄어 거의 무시됩니다.

이 값은 구현마다 다르게 적혀 있습니다.

| 출처 | 식 | `M = 16`, 1억 개 |
| --- | --- | --- |
| Elasticsearch 공식 문서 | `num_vectors × 4 × m` | 6.4GB |
| Qdrant 공식 capacity planning | `base × m × 2 × 4 bytes × 1.2` (base는 벡터 수) | 15.4GB |
| 위의 어림식 | `N × 2M × 4B` | 12.8GB |

Milvus 공식 문서의 예(100만 개, 링크 32개, 링크당 4B)는 128MB로, 어림식과 같은 방식입니다. 그래서 계산할 때는 "1024차원 FP32 벡터 크기의 2~4% 안팎이고 `M`에 비례한다"는 정도로 잡고 정확한 값은 실측합니다. FP32에서는 벡터 대비 작지만 벡터를 int8이나 binary로 줄이면 그래프가 차지하는 비중이 커집니다. binary 12.8GB 옆의 그래프 12.8GB가 그 예입니다. 그래프는 양자화로 줄지 않습니다.

## ID, 메타데이터, payload, 원문

벡터 말고도 아래 항목이 같이 저장됩니다. 숫자는 "이 정도로 가정하고 계산하자"는 예시값입니다.

| 항목 | 가정 | 1억 개 |
| --- | --- | --- |
| ID (8B 정수) | 8B | 0.8GB |
| 메타데이터 (출처, 날짜, 태그 등) | 200B | 20GB |
| 원문 청크 | 2KB | 200GB |

한글은 UTF-8에서 글자당 3바이트라서 약 700자 청크가 2KB입니다. 원문 청크를 같은 저장소에 두면 벡터(409.6GB)와 같은 자릿수가 됩니다. 원문은 보통 RAM에 올릴 필요가 없습니다. 검색 결과 상위 몇 건만 읽습니다. 그래서 원문과 큰 payload는 디스크(또는 별도 문서 저장소)에 두고 벡터 저장소에는 ID와 필터에 쓰는 필드만 두는 구성이 흔합니다.

Qdrant 공식 문서는 payload(점에 붙는 JSON 메타데이터)를 따로 계산합니다. 평균 payload 크기의 1.5배를 디스크로, 캐시할 때는 거기에 3배를 곱해 RAM으로 잡습니다. ID 추적에는 점당 52바이트를 더합니다. 필터에 쓰는 필드 인덱스는 이것과 별개로 RAM에 올라갈 수 있어서 필터를 많이 쓰면 [필터 검색](./filtered-hybrid-search.md)에서 다시 계산합니다.

## 메모리에 올릴까 디스크에 둘까

"인덱스가 RAM에 들어가야 한다"는 말은 구조마다 뜻이 다릅니다. 세 가지로 나눠 보면 이렇습니다.

| 구조 | 검색 때 읽는 곳 | RAM이 모자라면 |
| --- | --- | --- |
| 전부 RAM 상주 | 프로세스 메모리 | 올리지 못하거나 <Term>OOM</Term>(out of memory)으로 죽음 |
| 디스크 파일 + mmap / page cache | OS가 자주 읽은 쪽을 RAM에 캐시 | 죽지 않고 느려짐(디스크 읽기가 늘어남) |
| 디스크 기반 구조 (<Term>DiskANN</Term> 계열 등) | <Term>양자화본</Term>만 RAM, 전체는 SSD | 설계상 SSD 읽기를 전제 |

mmap은 파일을 메모리 주소처럼 읽는 OS 기능입니다. 읽은 부분은 page cache(OS가 RAM에 남겨 두는 파일 조각)에 쌓이고 RAM이 모자라면 오래된 쪽부터 밀려납니다. Elasticsearch 공식 문서는 벡터 데이터가 이 page cache에 놓이며 Java heap과 별개라고 설명합니다. 그리고 필요한 양이 RAM에 들어가지 않으면 지연이 크게 늘어난다고 경고합니다. 이 경우 "메모리가 부족한 것"이 오류로 나오지 않고 지연으로 나옵니다.

제품이 노출하는 이름은 다음과 같습니다(버전 확인 필요).

- Qdrant: 벡터와 양자화본의 위치를 `cold`(디스크에서 읽음), `cached`(page cache), `pinned`(RAM 고정) 중에서 고릅니다. v1.19부터의 `memory` 설정이고 이전의 `on_disk`와 `always_ram`이 이것으로 대체되었다고 안내됩니다.
- Elasticsearch: 양자화 인덱스는 원본 float 벡터를 디스크에 두고 양자화본과 그래프만 page cache에 맞추면 됩니다. v9.x의 `bbq_disk`는 HNSW보다 메모리를 아끼는 구조지만 Enterprise 구독이 필요합니다.
- OpenSearch: `mode: on_disk`로 양자화본을 메모리에, 전체 정밀도 벡터를 디스크에 둡니다. 기본 압축은 `32x`입니다.
- Milvus: `DISKANN` 인덱스가 디스크 기반 구조입니다. 제품 내부는 [밀버스](./milvus.md)에서 다룹니다.

원리는 [양자화 실무](./quantization.md)에서 설명하는 2단계입니다. 양자화본으로 후보를 뽑고 원본은 디스크에서 몇 개만 읽어 순위를 바로잡습니다.

## 곱해지는 양: replica와 shard

shard는 데이터를 조각으로 나눠 여러 노드에 흩는 것이고 replica는 같은 조각의 복사본입니다. 총량에 미치는 영향이 다릅니다.

- shard는 총량을 바꾸지 않고 노드당 몫만 줄입니다. 1억 개를 노드 4대에 나누면 노드당 약 1/4입니다.
- replica는 총량을 곱합니다. 가용성과 읽기 처리량을 위해 복제본을 1개 두면 전체가 2배입니다.

\[
\text{클러스터 전체 필요량} = \text{1벌 크기} \times (1 + \text{복제본 수})
\]

예: FP32 HNSW 1벌은 409.6 + 12.8 = 422.4GB입니다. 복제본을 1개 두면 844.8GB이고 복제본 2개면 1,267.2GB입니다. Elasticsearch 공식 문서도 "복사본마다" 필요한 off-heap(Java heap 밖) RAM을 잡으라고 안내합니다. 양자화로 1벌 크기를 줄이면 이 곱셈의 이득도 같이 얻습니다.

## 빌드할 때 일시적으로 더 먹는 양

최종 크기만 맞춰서는 부족합니다. 색인을 만드는 동안 더 먹습니다.

- **index build peak**: HNSW를 만드는 동안 그래프를 메모리에서 키웁니다. 원본 벡터와 그래프가 함께 RAM에 있어야 하는 구현이 많습니다. Milvus 공식 문서는 `efConstruction`이 크면 빌드 시 메모리 사용이 늘어난다고 적습니다.
- **merge / <Term k="compaction (segment)">compaction</Term>**: <Term>Lucene</Term> 계열(Elasticsearch, OpenSearch)과 LSM(log-structured merge) 구조의 DB는 작은 segment를 큰 segment로 합칩니다. 합치는 동안 옛 segment와 새 segment가 함께 디스크에 있어서 일시적으로 2배 가까이 필요합니다. Elasticsearch의 force merge API(segment를 지정한 개수까지 강제로 합치는 기능) 문서는 `max_num_segments`를 1로 하면 해당 shard 크기의 최대 3배까지 여유 공간이 필요할 수 있다고 적습니다. 문서는 쓰기가 끝난 읽기 전용 인덱스에만 force merge를 권합니다.
- **대량 적재**: 백만 단위로 한꺼번에 넣으면 segment가 많이 생겨 합치기가 몰립니다. [대량 색인](./ingestion-pipeline.md)에서 다룹니다.

여유율(headroom)은 이 일시적 증가와 OS 캐시, 운영 중 쓰기를 위한 몫입니다. Qdrant 공식 capacity planning은 최종 RAM과 디스크 합계에 약 20%를 더하라고 안내합니다(합계 × 1.2). 이 20%는 하나의 출발점이고 쓰기가 잦거나 force merge를 하는 인덱스는 더 잡고 실측으로 확인합니다.

## 계산표: 메모리가 터지나, 디스크가 터지나

1억 개, 1024차원, `M = 16`(그래프 12.8GB)입니다. 원본 보관 여부에 따라 아래 두 구성으로 나뉩니다.

- **원본 미보관**: 벡터를 그 형태로만 저장합니다. RAM과 디스크 모두 이 크기입니다.
- **원본 보관 + 양자화본**: 양자화본과 그래프는 RAM, 원본 FP32는 디스크에 둡니다. 디스크는 원본 + 양자화본 + 그래프입니다.

원본 FP32 409.6GB는 디스크에만 있다고 가정합니다(양자화본 RAM 상주 구조). 양자화본 크기는 위 표의 이상적인 바이트 수이고 보정값이 붙는 제품은 조금 더 큽니다. 각 칸은 조각을 더한 값이고 식을 같이 적었습니다(그래프는 12.8GB).

| 저장 형태 | 구성 | RAM (복제본 제외) | 디스크 |
| --- | --- | --- | --- |
| FP32 | 전부 RAM 상주 | 409.6 + 12.8 = 422.4GB | 422.4GB |
| FP16 | 원본 미보관 | 204.8 + 12.8 = 217.6GB | 217.6GB |
| int8 | 원본 미보관 | 102.4 + 12.8 = 115.2GB | 115.2GB |
| int8 | 원본 보관 + 양자화본 | 102.4 + 12.8 = 115.2GB | 409.6 + 102.4 + 12.8 = 524.8GB |
| int4 | 원본 미보관 | 51.2 + 12.8 = 64.0GB | 64.0GB |
| int4 | 원본 보관 + 양자화본 | 51.2 + 12.8 = 64.0GB | 409.6 + 51.2 + 12.8 = 473.6GB |
| binary | 원본 미보관 | 12.8 + 12.8 = 25.6GB | 25.6GB |
| binary | 원본 보관 + 양자화본 | 12.8 + 12.8 = 25.6GB | 409.6 + 12.8 + 12.8 = 435.2GB |

표에서 읽을 것은 두 가지입니다. 첫째, 양자화로 RAM은 크게 줄지만 원본을 보관하면 디스크는 오히려 늡니다(422.4GB에서 435~525GB). Elasticsearch 공식 문서가 "int8은 디스크가 약 25%, int4는 약 12.5%, bbq는 약 3.1% 늘어난다"고 적은 것과 같은 현상입니다. 둘째, 원본 미보관은 가장 작지만 정확도를 되돌릴 방법이 없습니다.

아래 그림은 같은 표를 조각이 놓이는 자리로 보여 줍니다. 왼쪽이 RAM, 오른쪽이 SSD 디스크이고 막대 높이는 GB에 비례합니다. 주황은 원본 FP32, 파랑은 양자화본, 보라는 HNSW 그래프입니다. 디스크에는 모든 조각이 저장되고 RAM에는 검색 때마다 닿는 조각만 올라옵니다. 점선은 FP32를 전부 RAM에 올렸을 때의 합입니다. 구성 버튼을 FP32에서 binary까지 눌러 가며 원본이 RAM에서 내려가고 디스크 합이 늘어나는 것을 보세요.

<TierStack />

여기에 위의 몫을 더합니다. 원문 2KB를 같은 노드에 두면 디스크가 200GB 늘고 복제본이 1개면 표의 RAM과 디스크가 모두 2배입니다. FP32 구성의 RAM은 복제본까지 844.8GB입니다. 여기에 여유 20%를 곱하면 844.8 × 1.2 ≈ 1,014GB입니다. 이 값이 "메모리가 터진다"의 기준선입니다. 노드 사양을 넘으면 양자화, 디스크 기반 구조, shard 증설 중 하나를 고르게 됩니다.

## 비용 감각

저장 계층은 세 단계이고 위일수록 빠르고 비쌉니다.

| 계층 | 읽기 지연의 자릿수 | 쓰임 |
| --- | --- | --- |
| RAM | 약 수백 ns | 그래프와 검색에 매번 닿는 벡터 |
| NVMe SSD | 수십~수백 µs | 원본 벡터, page cache 밖의 인덱스, 원문 |
| 오브젝트 스토리지 | 수십 ms | 스냅샷, 백업, 거의 읽지 않는 원본과 원문 |

지연은 자릿수 감각이고 하드웨어와 클라우드마다 다릅니다. 단가의 비율도 시기와 사업자마다 바뀌므로 여기서는 숫자를 쓰지 않습니다. 변하지 않는 관계는 "RAM은 SSD보다 GB당 훨씬 비싸고 SSD는 오브젝트 스토리지보다 비싸다"입니다. 그래서 설계 방향은 대개 정해져 있습니다. 검색 때마다 닿는 것(양자화본, 그래프)만 RAM에 두고 가끔 닿는 것(원본 벡터, 원문)은 한 계층 아래로 내립니다. 오브젝트 스토리지는 지연이 커서 질의마다 읽는 데는 맞지 않으니 스냅샷과 재색인 원본 보관에 씁니다.

## 실무 절차

1. 벡터 수를 추정합니다. 문서 수 × 문서당 청크 수입니다. 청크 수는 [청킹](../chunking.md) 설정(크기, <Term k="오버랩">overlap</Term>)에 따라 달라지므로 샘플 문서 100건을 실제 설정으로 잘라 평균을 구합니다. 증가율도 같이 적어 1년 뒤 수를 잡습니다.
2. 후보 설정마다 GB를 계산합니다. 위 표를 복제해 차원, 저장 형태, `M`, 원본 보관 여부, 복제본 수를 바꿔 RAM과 디스크를 따로 채웁니다.
3. 소규모 샘플로 실측해 계산과 비교합니다. 10만~100만 개를 실제 설정으로 색인한 뒤 크기를 읽습니다.
4. 여유율을 더합니다. 빌드 peak와 merge 여유를 포함해 최소 20%부터 시작하고 실측이 계산보다 크면 그 비율만큼 올립니다.

실측 명령 예시입니다. 계산과 10% 넘게 다르면 어디서 차이가 나는지(그래프, 보정값, segment 중복)를 찾습니다.

```bash
# Elasticsearch: 인덱스 저장 크기 (primary, 전체)
GET _cat/indices/my-index?v&h=index,docs.count,pri.store.size,store.size
```

```sql
-- pgvector: 테이블과 인덱스 크기
SELECT pg_size_pretty(pg_table_size('chunks'))                AS table_size,
       pg_size_pretty(pg_relation_size('chunks_embedding_idx')) AS index_size;
```

RAM은 프로세스 RSS(resident set size, 실제 물리 메모리에 올라온 양)와 page cache를 구분해서 봅니다. mmap 기반 구조는 RSS는 작아도 page cache가 크게 쓰일 수 있고 그 몫이 모자라면 지연으로 나타납니다.

## 정리

1. 용량은 벡터 크기가 아니라 구성 요소의 합
   - 원본 벡터(차원 × 바이트) + HNSW 그래프(`N × 2M × 4B` 어림) + ID·메타데이터·payload·원문
   - 1억 × 1024 FP32는 벡터만 409.6GB(약 381GiB). 그래프는 `M = 16`에서 약 12.8GB로 구현마다 식이 다름
2. RAM과 디스크는 따로 계산
   - 전부 RAM 상주는 부족하면 죽고 mmap과 page cache 구조는 부족하면 느려짐
   - 양자화는 RAM을 크게 줄이지만 원본을 보관하면 디스크는 늘어남(1억 개 int8: RAM 115.2GB, 디스크 524.8GB)
3. 총량은 복제와 일시 증가로 커짐
   - replica는 총량을 곱하고 shard는 노드당 몫만 나눔
   - build peak와 merge 때 2배 안팎(force merge는 최대 3배)이 필요하므로 최소 20% 여유부터 시작
4. 계산은 실측으로 검증
   - 벡터 수 추정, 후보별 계산, 샘플 실측, 여유율 순서
   - 단가는 변하므로 비율 관계(RAM > NVMe > 오브젝트 스토리지)만 설계 기준으로 사용

## 퀴즈

<Quiz items={[
  {ask: '청크 1억 개, 1024차원, int8 양자화본과 `M = 16` 그래프를 RAM에 두고 원본 FP32는 디스크에 둡니다. 복제본은 없습니다. 노드가 감당해야 하는 RAM과 디스크(그래프는 영속 저장 포함)에 가장 가까운 것은 무엇입니까?', opts: ['RAM 약 115GB, 디스크 약 525GB', 'RAM 약 422GB, 디스크 약 115GB', 'RAM 약 115GB, 디스크 약 115GB'], ans: 0, why: 'RAM은 int8 102.4GB와 그래프 12.8GB를 더한 115.2GB입니다. 디스크에는 원본 409.6GB, 양자화본 102.4GB, 그래프 12.8GB가 모두 있어 524.8GB입니다. 마지막 보기는 원본을 보관하지 않을 때의 값입니다.'},
  {ask: '1벌이 RAM 422.4GB인 인덱스에 복제본 1개를 두고 20% 여유를 더했습니다. 클러스터 전체 RAM 필요량의 어림값은 무엇입니까?', opts: ['약 507GB', '약 845GB', '약 1,014GB'], ans: 2, why: '복제본이 1개면 총 2벌이라 844.8GB이고 여기에 20%를 더하면 약 1,013.8GB입니다. 507GB는 복제본 없이 여유율만 더한 값이고 845GB는 여유율을 빠뜨린 값입니다.'},
]} />

<details>
<summary>더 깊이: 식 정리와 참고한 공식 문서</summary>

계산식을 모으면 아래와 같습니다. \(N\)은 벡터 수, \(d\)는 차원, \(b\)는 값 하나의 바이트 수입니다.

\[
\text{벡터} = N \cdot d \cdot b, \qquad
\text{그래프} \approx N \cdot 2M \cdot 4, \qquad
\text{전체} = (\text{벡터} + \text{그래프} + \text{메타데이터} + \text{원문}) \times (1 + \text{replica}) \times (1 + \text{여유율})
\]

위 식은 어림이며 아래 차이를 감안해야 합니다.

- 그래프 식은 Elasticsearch(`num_vectors × 4 × m`)와 Qdrant(`base × m × 2 × 4 bytes × 1.2`)가 서로 다릅니다. 링크 개수, 링크 크기(압축 여부), 위층 포함 여부가 구현마다 다르기 때문입니다.
- Elasticsearch의 양자화 벡터는 보정값 때문에 int8 `차원 + 16`, int4 `⌈차원/2⌉ + 16`, bbq `⌈차원/64⌉ × 8 + 14`바이트입니다.
- Qdrant의 간이 식은 float32 벡터 전부를 RAM에 둘 때 `벡터 수 × 차원 × 4바이트 × 1.5`이며, 1.5는 메타데이터, 인덱스, point 버전, 최적화 중 임시 segment를 덮는 몫입니다. 새 capacity planning 문서는 항목별 식과 약 20% 여유를 쓰는 방식입니다. 두 방식의 값을 비교해 보면 대략의 범위가 나옵니다.
- OpenSearch의 on_disk 모드에서 rescore용 `oversample_factor`의 기본값은 문서 버전마다 다르게 적혀 있어 여기서는 값을 쓰지 않았습니다.

참고한 공식 문서(2026-12 확인):

- https://www.elastic.co/docs/deploy-manage/production-guidance/optimize-performance/approximate-knn-search
- https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/dense-vector
- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-indices-forcemerge
- https://qdrant.tech/documentation/guides/capacity-planning/
- https://qdrant.tech/documentation/search-tuning/when-your-collection-outgrows-ram/
- https://milvus.io/docs/index-explained.md
- https://milvus.io/docs/hnsw.md
- https://docs.opensearch.org/latest/vector-search/optimizing-storage/disk-based-vector-search/

</details>

이 글은 벡터 저장소의 메모리를 다룹니다. LLM 서빙에서 GPU 메모리를 먹는 KV 캐시는 [KV 캐시](../../inference/kv-cache.md)에서 계산합니다.
