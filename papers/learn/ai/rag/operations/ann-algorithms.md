---
title: ANN 알고리즘 (ANN algorithms)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import AnnAlgoRamBars from '@site/src/components/viz/ops/AnnAlgoRamBars';
import DiskAnnPath from '@site/src/components/viz/ops/DiskAnnPath';

ANN 알고리즘은 벡터를 전부 비교하지 않고 가까운 벡터를 찾는 방법입니다. 알고리즘마다 메모리, 디스크, 빌드 시간, 업데이트 비용이 다르고, 규모가 커지면 이 차이가 곧 서버 대수와 비용 차이가 됩니다.

[벡터 인덱스](../vector-index.md)가 HNSW의 동작과 `M`, `ef` 파라미터를 다뤘다면, 이 문서는 그 아래 층을 봅니다. 같은 데이터를 넣었을 때 각 알고리즘이 RAM과 SSD를 얼마나 쓰는지입니다.

- **인덱스 타입 고르기**: Milvus의 `HNSW`, `IVF_PQ`, `DISKANN`, pgvector(PostgreSQL의 벡터 검색 확장)의 `hnsw`, `ivfflat`처럼 타입 이름 하나가 서버 사양을 정합니다.
- **메모리 부족**: 인덱스가 RAM에 안 들어가면 느려지거나 OOM(메모리 부족으로 프로세스가 죽는 일)이 납니다. 원인이 어느 구성요소인지 알아야 줄일 수 있습니다.
- **업데이트와 삭제**: 문서가 매일 바뀌는 서비스에서 어떤 인덱스는 주기적 재빌드가 필요합니다.
- **디스크 기반 인덱스**: DiskANN 같은 이름이 나올 때 무엇을 RAM에 두고 무엇을 SSD에 두는지 알아야 합니다.

용량 계산 자체는 [용량 산정](./capacity-planning.md)에서 합니다. 여기서는 그 결과를 알고리즘별로 가져다 씁니다.

## 한계

공통 시나리오는 청크 1억 개, 임베딩 1024차원 FP32입니다. 벡터 하나는 1024 × 4B = 4,096B이고 전체는 409.6GB입니다(계산은 [용량 산정](./capacity-planning.md)).

질문마다 1억 개를 전부 비교하는 전수 비교(FLAT)를 생각해 봅시다. 질의 하나에 곱셈이 1억 × 1024 = 약 1,024억 번 들고, 원본 벡터 409.6GB를 매번 읽어야 합니다. 느려서 쓸 수 없습니다.

그래서 ANN 인덱스를 씁니다. 그런데 ANN 인덱스가 약속하는 것은 "빠르다"뿐이고 자원 쪽 약속은 없습니다. 알고리즘에 따라 같은 1억 개가 RAM 7GB로 되기도 하고 422GB가 필요하기도 합니다. 아래 그림에 같은 1억 개를 알고리즘별로 담을 때 필요한 RAM(파랑)과 SSD(회색)를 한 화면에 놓았고 점선은 원본 벡터 409.6GB의 크기입니다.

<AnnAlgoRamBars />

점선에 닿는 FLAT, IVF-Flat, HNSW는 원본을 통째로 RAM에 올립니다. 점선보다 훨씬 짧은 IVF-PQ와 DiskANN류는 RAM을 적게 쓰는 대신 대가를 냅니다. RAM을 적게 쓰는 쪽은 recall(정확한 전수 비교의 상위 결과를 얼마나 찾아냈는지)이 낮거나, 업데이트가 어렵거나, 지연이 늘어납니다. 어느 자원을 아끼고 무엇을 내줄지 고르는 것이 이 문서의 주제입니다.

## 알고리즘별로 무엇이 메모리에 올라가나

### FLAT: 인덱스 없이 전부 비교

벡터를 그대로 저장하고 전부 비교합니다. 정확하고 빌드가 필요 없습니다. 메모리는 원본 크기 그대로여서 1억 개면 409.6GB입니다. Faiss(Meta가 만든 벡터 검색 라이브러리) 문서도 FLAT이 유일한 exact 옵션이고 학습이 필요 없다고 설명합니다. 10만 개 안팎(원본 약 0.41GB)에서는 이것으로 충분합니다.

### IVF: 군집으로 나누고 가까운 군집만 봄

IVF(inverted file)는 벡터를 `nlist`개의 군집으로 나눠 두고, 질문과 가까운 `nprobe`개 군집만 훑습니다. 도서관에서 서가 번호를 먼저 정하고 그 서가만 보는 방식입니다. 군집 중심(centroid)은 k-means로 학습합니다. k-means는 점들을 가까운 것끼리 묶고 각 묶음의 평균을 중심으로 삼는 일을 되풀이하는 군집화 방법입니다.

- `nlist`: 군집 수입니다. 인덱스를 만들 때 정합니다. Faiss 가이드는 1억~10억 규모에서 `IVF1048576`(2^20) 정도를 예로 듭니다.
- `nprobe`: 검색 때 훑을 군집 수입니다. 올리면 recall이 오르고 느려집니다. 요청마다 바꿉니다.

IVF-Flat은 원본 벡터를 그대로 담으므로 메모리가 FLAT과 거의 같습니다. 원본 409.6GB에 ID(8B × 1억 = 0.8GB)와 군집 중심 2^20개(2^20 × 4,096B = 약 4.3GB)가 더해져 약 414.7GB입니다. 줄이는 쪽은 압축을 붙인 IVF-PQ입니다.

### IVF-PQ: 벡터를 코드로 압축

PQ(product quantization)는 1024차원 벡터를 조각으로 잘라 조각마다 가장 가까운 대표값 번호만 저장합니다. 대표값이 보통 256개라 번호 하나가 1B이고, 조각 64개로 자르면 벡터 하나가 64B 코드가 됩니다. 4,096B가 64B로 줄어듭니다(압축 방법과 대가는 [양자화 실무](./quantization.md)).

1억 개로 계산하면 코드 64B + ID 8B = 72B이므로 7.2GB입니다. 조각을 128개로 하면 13.6GB입니다. 한 대에 올라가는 크기입니다. 대신 거리가 근사값이라 recall이 떨어지고, 원본 벡터로 다시 계산하는 rescoring을 붙이는 경우가 많습니다. 원본은 SSD에 둘 수 있어 쓰는 방식입니다.

### HNSW: 그래프를 따라 이동

HNSW는 가까운 벡터끼리 이은 그래프를 따라 걷습니다. 질의 지연이 가장 낮은 편이고 recall도 높게 맞추기 쉽습니다. 대신 메모리가 큽니다. Faiss 가이드의 식은 이렇습니다.

\[
\text{벡터당 바이트} = d \times 4 + M \times 2 \times 4
\]

`d`는 차원, `M`은 점당 이웃 수입니다. 링크 하나가 이웃 번호 4B이고 맨 아래 층은 점마다 최대 `2M`개를 잇기 때문에 `M × 2 × 4`가 붙습니다.

1024차원, `M=16`이면 4,096 + 128 = 4,224B입니다. 1억 개면 422.4GB, `M=32`면 435.2GB입니다. 원본 409.6GB 위에 그래프 링크가 13~25GB 더해집니다. 링크 몫은 작지만, 더 큰 문제는 원본 벡터 전체가 같이 올라가야 한다는 점입니다.

## HNSW는 왜 RAM에 다 올라가야 하나

HNSW 검색은 한 노드에서 시작해 이웃 목록을 읽고, 그 이웃의 벡터와 질문의 거리를 계산하고, 더 가까운 이웃으로 옮겨 가는 일의 반복입니다. 방문하는 노드마다 필요한 것이 둘입니다.

1. 이웃 목록(그래프 링크)
2. 그 노드의 벡터(거리 계산용)

다음에 읽을 노드는 지금 노드의 이웃 목록을 읽어야 알 수 있습니다. 읽기가 줄줄이 이어지는 구조라 여러 개를 동시에 요청해 숨길 수 없습니다. 게다가 어느 노드를 방문할지 질문마다 달라 미리 읽어 둘 수도 없습니다. 이런 접근을 랜덤 접근이라 부릅니다.

RAM에서는 이 랜덤 접근이 거의 공짜입니다. 디스크로 내리면 사정이 달라집니다. DiskANN 논문은 일반 SSD가 랜덤 읽기 하나에 수백 μs가 걸리고 초당 약 30만 번을 처리한다고 씁니다. RAM 접근이 100ns 안팎이라고 가정하면 천 배 이상 차이입니다.

작은 가정으로 계산해 봅니다. 한 질의가 노드 500개를 방문한다고 하고, 읽기 하나를 300μs로 잡으면 500 × 0.3ms = 150ms입니다. 같은 일이 RAM에서는 1ms 안에 끝납니다(방문 수는 설명용 가정이고 실제는 `ef`와 데이터에 따라 다름). 그래서 HNSW 파일을 mmap(파일을 메모리처럼 읽는 OS 기능)으로 SSD에 두면 page cache(OS가 읽은 파일 조각을 RAM에 남겨 두는 캐시)에 안 들어간 부분이 느려집니다. Elasticsearch 문서도 HNSW는 모든 벡터 데이터가 node의 page cache에 들어가야 효율적이라고 적습니다.

## DiskANN은 이를 어떻게 줄이나

DiskANN은 SSD에 두는 것을 전제로 설계한 그래프 인덱스입니다. 논문(NeurIPS 2019)은 세 가지로 읽기 횟수를 줄입니다.

1. **압축 벡터는 RAM, 원본과 그래프는 SSD**: 질문과 후보의 거리는 RAM의 PQ 코드로 근사 계산합니다. 후보를 고르는 데는 디스크를 읽지 않습니다.
2. **한 번 읽을 때 같이 가져옴**: 노드의 이웃 목록과 원본 벡터를 같은 위치에 저장합니다. 이웃 목록을 읽으면서 원본도 따라오므로, 마지막에 원본으로 순위를 다시 매기는 데 읽기가 더 들지 않습니다.
3. **읽기를 묶고 횟수를 줄임**: 한 번에 `W`개(보통 4~8)의 노드를 병렬로 읽습니다. SSD는 작은 읽기 몇 개를 동시에 내도 하나 읽는 시간과 비슷합니다. 또 DiskANN이 쓰는 Vamana 그래프는 HNSW나 NSG(다른 그래프 인덱스)보다 수렴까지의 읽기 왕복(hop)이 2~3배 적다고 논문이 보고합니다.

이 중 1번과 2번이 SSD 읽기를 실제로 얼마나 줄이는지 같은 질문 하나로 세어 봅니다. 아래 그림은 HNSW를 SSD에 내려놓았을 때와 DiskANN이 그 질문 하나에 SSD를 몇 번 읽는지 비교합니다. 왼쪽 상자가 RAM이고 오른쪽 상자가 SSD이며, SSD 안의 14개짜리 축소 그래프를 시작 노드에서 질문 쪽으로 따라갑니다. 두 방식이 가는 길(주황 선)은 같습니다. 빨간 노드는 SSD에서 읽은 노드이고 파란 고리는 SSD를 읽지 않은 노드로, RAM의 PQ 코드만으로 거리를 어림했습니다. 왼쪽 아래의 빨간 칸이 SSD 읽기 한 번입니다. 읽기 1번을 300μs로 둔 것은 앞에서 쓴 가정이고 노드 수와 읽기 횟수는 이 예에 맞춰 정한 값입니다. RAM 칸의 PQ 코드 51.2GB는 아래 표에서 계산합니다.

<DiskAnnPath />

위쪽 버튼으로 방식을 고르면 처음부터 자동으로 재생되고, 다음 걸음과 이전 걸음으로 노드를 하나씩 넘겨 볼 수도 있습니다. 끝까지 재생한 뒤 두 방식의 읽기 횟수와 읽기 지연 합계를 비교해 보세요. 이 축소 그래프에서는 HNSW를 SSD에 내려놓은 쪽이 12번, DiskANN이 6번 읽습니다. HNSW 쪽은 이웃의 거리를 재려고 노드마다 벡터를 읽지만(그림의 빨간 노드가 많은 이유), DiskANN은 이웃을 파란 고리처럼 PQ 코드로 어림하고 다음에 따라갈 노드만 읽기 때문입니다. 그 노드를 읽을 때 원본 벡터와 이웃 목록이 한 번에 오므로 마지막 순위 재계산에도 읽기가 더 들지 않습니다.

논문이 보고한 결과는 이렇습니다. 128차원 SIFT1B 10억 개를 RAM 64GB 한 대와 SSD로 서빙했고, 16코어에서 초당 5,000건 이상, 평균 지연 3ms 미만, 1-recall@1(검색 1등이 진짜 1등과 같은 비율) 95% 이상이었습니다. 같은 메모리에서 PQ 기반 방식(Faiss, IVFOADC+G+P)은 50% 근처에서 멈췄습니다. 노드당 서빙 가능한 점 수는 HNSW, NSG보다 5~10배 많다고 합니다. 2019년 논문의 자체 측정이고, 데이터가 128차원이라 1024차원에 그대로 옮길 수 없습니다.

1억 × 1024에 적용하면 어떻게 되는지 Milvus의 `DISKANN` 설정으로 계산합니다. Milvus 문서 기준으로 `PQCodeBudgetGBRatio` 기본값은 0.125이고, RAM에 두는 PQ 코드 크기는 원본 크기 × 이 값입니다.

| 구성요소 | 위치 | 1억 × 1024 크기 |
| --- | --- | --- |
| PQ 코드 (비율 0.125) | RAM | 409.6GB × 0.125 = 51.2GB |
| 그래프 + 원본 벡터 | SSD | 원본 409.6GB + 링크. `MaxDegree` 56이면 노드당 4,096B + 4B × 57 = 약 4,324B로 약 432GB (직접 계산한 추정, 아래 details) |

HNSW가 422GB를 RAM에 둔다면 DiskANN은 51GB를 RAM에, 약 430GB를 NVMe SSD에 둡니다. RAM이 대략 8분의 1입니다. 노드 하나가 4,324B로 SSD의 기본 읽기 단위 4KB(4,096B)를 넘으니 읽기가 늘 수 있습니다. 구현이 이를 어떻게 처리하는지는 버전 확인이 필요합니다.

Milvus에서 쓰려면 `queryNode.enableDisk: true`를 켜고 데이터 디렉터리를 NVMe에 둡니다. 검색 파라미터 `search_list`(기본 100)는 후보 풀 크기로, 올리면 recall이 오르고 지연이 늘어납니다. 빌드 파라미터(`MaxDegree`, `SearchListSize` 등)는 `milvus.yaml`에서 정합니다. 값이 클수록 빌드가 오래 걸립니다.

## 업데이트와 삭제

### IVF: 중심이 낡음

IVF의 군집 중심은 인덱스를 만들 때 데이터로 학습한 값입니다. 새 벡터는 가장 가까운 기존 중심의 군집에 들어갈 뿐 중심은 움직이지 않습니다. 데이터 분포가 바뀌면(새 주제의 문서가 몰려 들어오는 등) 한 군집만 커지고, `nprobe`로 훑는 양이 늘어 느려지거나 recall이 떨어집니다. 그때는 중심을 다시 학습해야 하고, 사실상 인덱스를 새로 만드는 일입니다. pgvector 문서가 IVFFlat은 데이터가 있는 뒤에 만들라고 하는 이유도 학습에 데이터가 필요해서입니다. 벡터 하나를 지우는 일 자체는 군집 목록에서 빼면 됩니다.

### HNSW: 삭제는 표시만, 그래프는 점점 나빠짐

그래프에서 노드를 진짜로 빼면, 그 노드를 지나던 길이 끊깁니다. 그래서 많은 구현이 삭제 표시(tombstone)만 하고 검색 결과에서 숨깁니다. hnswlib의 `mark_deleted`가 이 방식이고, `allow_replace_deleted`를 켜면 삭제된 자리를 새 벡터가 재사용합니다. Faiss의 HNSW는 벡터 제거를 지원하지 않는다고 가이드에 적혀 있습니다. pgvector 문서는 HNSW의 vacuum이 느릴 수 있어 `REINDEX INDEX CONCURRENTLY`를 먼저 하라고 권합니다.

삭제를 되풀이하면 문제가 생깁니다. FreshDiskANN 논문은 HNSW, Vamana, NSG에 기존 삭제 방식을 쓰고 같은 점을 지우고 다시 넣는 일을 반복하면 recall이 계속 떨어진다고 보고합니다. 그래프의 평균 연결 수가 줄어 탐색이 어려워지기 때문입니다. 그래서 운영에서는 삭제 비율이 쌓이면 인덱스를 다시 빌드합니다. 재빌드도 싸지 않습니다. 같은 논문은 48코어 장비에서 1억 점 HNSW를 만드는 데 1.5~2시간이 걸린다고 적습니다.

### 업데이트를 따로 풀려는 연구

- **FreshDiskANN**: SSD의 큰 인덱스와 메모리의 작은 최신 인덱스를 두고, 백그라운드에서 합칩니다(StreamingMerge). 논문 실험은 10억 점에 가까운 SIFT1B 부분 집합을 DRAM 128GB 미만, SSD 3.2TB로 일주일 동안 돌렸습니다.
- **SPFresh**: 디스크 기반 IVF 계열 인덱스에서 전체 재빌드 없이 제자리 갱신(LIRE)을 합니다. 논문 초록은 재빌드 방식 시스템 대비 DRAM 약 1%, 코어 10% 미만으로 가능하다고 주장합니다.

둘 다 논문 단계의 주장입니다. 쓰는 제품이 이 기법을 실제로 구현했는지는 제품 문서에서 따로 확인합니다. DiskANN 저장소 README는 실시간 업데이트 지원을 적고 있으나 제품마다 다를 수 있습니다.

## 그 밖의 방식

- **SPANN**(NeurIPS 2021): 군집 중심만 RAM에 두고 군집별 목록(posting list)을 SSD에 둡니다. 초록은 같은 메모리에서 DiskANN보다 약 2배 빠르게 90% recall에 이른다고, 32GB 메모리로 약 1ms에 90% recall을 낸다고 보고합니다. 디스크 기반 IVF의 대표 사례입니다.
- **ScaNN**(Google): 압축 시 질의와의 내적 오차에 맞춰 양자화하는 anisotropic quantization을 씁니다. Milvus는 `SCANN` 타입을 "빠르고 recall이 높지만 메모리가 큼"으로 분류합니다. 이 문서에서는 위치만 알아 둡니다.

## 알고리즘 비교

1억 × 1024 FP32 기준입니다. 메모리는 이 문서의 계산이고 recall과 지연은 설정에 따라 달라 숫자를 적지 않았습니다.

| | FLAT | IVF-Flat | IVF-PQ | HNSW | DiskANN류 |
| --- | --- | --- | --- | --- | --- |
| RAM 필요량 | 409.6GB | 약 414.7GB | 7.2GB(조각 64개) ~ 13.6GB(조각 128개) | 422.4GB(M=16) | 약 51GB(PQ), 원본은 SSD |
| 디스크 | 없음 | 없음 | rescoring용 원본 409.6GB를 SSD에 둘 수 있음 | 없음 | 약 430GB NVMe |
| 빌드 시간 | 없음 | k-means 학습 | 학습 + 코드 생성 | IVFFlat보다 느림(pgvector 문서) | 그래프 빌드 + PQ 학습 |
| 삭제·업데이트 | 쉬움 | 삽입은 쉬움, 분포가 변하면 재학습 | 위와 같음 | 삭제 표시, 누적되면 재빌드 | 구현에 따라 다름 |
| 필터링 | 쉬움 | 군집 내 필터 | 군집 내 필터 | 그래프 탐색 중 필터가 어려움 | 제품별 |
| 주요 파라미터 | 없음 | `nlist`, `nprobe` | `nlist`, `nprobe`, PQ 조각 수 | `M`, `efConstruction`, `ef` | `MaxDegree`, `search_list`, PQ 비율 |

필터링과의 궁합은 [필터 검색·하이브리드·멀티테넌시](./filtered-hybrid-search.md)에서 이어집니다.

## 상황에서 알고리즘 고르기

RAM이 넉넉하면 HNSW로 시작하는 것이 보통이고, 메모리 예산이 부족해질 때 압축이나 디스크 기반으로 내려갑니다. 아래는 이 문서의 계산에서 나온 시작점이며, 실제 선택은 본인 데이터의 recall과 지연을 재서 정합니다.

| 상황 | 원본 벡터 크기(1024 FP32) | 후보 | 이유 |
| --- | --- | --- | --- |
| 10만 개 | 0.41GB | FLAT | 전수 비교로도 충분. 인덱스 운영이 필요 없음 |
| 100만 개 | 4.1GB | HNSW (RAM) | 한 대 RAM에 여유 있게 들어감 |
| 1,000만 개 | 41GB | HNSW + 양자화, 또는 IVF-PQ | RAM이 빠듯하면 압축으로 절반 이하로 줄임([양자화 실무](./quantization.md)) |
| 1억 개 이상, RAM 충분 | 409.6GB | 샤딩한 HNSW | 노드를 여러 대로 나눔. 비용이 큼 |
| 1억 개 이상, RAM 부족 | 409.6GB | DiskANN류, IVF-PQ + rescoring | 압축본만 RAM에 둠. NVMe SSD 필요 |
| 문서가 자주 바뀜 | | HNSW + 주기적 재빌드, 또는 실시간 업데이트를 구현한 제품 | 삭제 누적이 recall을 낮춤 |
| 지연 목표가 한 자릿수 ms | | RAM 상주 인덱스 | 디스크 읽기가 지연에 직접 들어감 |

recall을 목표에 맞추는 파라미터 조정은 [벡터 인덱스](../vector-index.md)를 따릅니다. 제품별 지원 여부는 [벡터 DB 선택](./vector-db-comparison.md), Milvus 설정은 [밀버스](./milvus.md)에서 이어집니다.

## 정리

1. 알고리즘이 RAM과 SSD 사용량을 정함
   - 1억 × 1024에서 FLAT 409.6GB, HNSW(M=16) 422.4GB, IVF-PQ 7.2~13.6GB, DiskANN류 RAM 약 51GB
   - 압축이 크면 RAM이 줄고 recall이 내려가므로 rescoring을 붙임
2. HNSW는 순차 의존하는 랜덤 접근이라 RAM이 필요함
   - 다음 노드를 현재 노드를 읽어야 알 수 있어 읽기를 병렬화할 수 없음
   - 디스크로 내리면 노드당 수백 μs가 쌓임
3. DiskANN은 RAM에 압축본, SSD에 원본과 그래프를 둠
   - 이웃 목록과 원본을 함께 저장해 rescoring 읽기를 따로 안 함
   - 병렬 읽기와 hop 수 감소로 지연을 낮춤
4. 업데이트가 잦으면 재빌드 주기를 계획함
   - IVF는 분포가 변하면 중심을 재학습
   - HNSW는 삭제 표시가 쌓이면 그래프 품질이 내려감

## 퀴즈

<Quiz items={[
  {ask: '청크 1억 개, 1024차원 FP32를 HNSW(M=16)로 서빙하려고 합니다. 인덱스가 RAM에 상주해야 한다면 필요한 RAM은 대략 얼마입니까?', opts: ['약 7GB', '약 51GB', '약 422GB'], ans: 2, why: '벡터당 1024 × 4 + 16 × 2 × 4 = 4,224B이고 1억 개면 422.4GB입니다. 7GB는 IVF-PQ 코드, 51GB는 DiskANN의 PQ 코드 몫입니다.'},
  {ask: 'HNSW 파일을 SSD에 mmap으로 두자 질의가 크게 느려졌습니다. 가장 알맞은 설명은 무엇입니까?', opts: ['다음에 읽을 노드가 현재 노드를 읽어야 정해져 읽기를 병렬로 낼 수 없고, 랜덤 읽기마다 수백 μs가 쌓인다', 'SSD는 벡터를 압축해서 저장하기 때문에 거리 계산이 부정확해진다', 'SSD에서는 HNSW의 M 값이 자동으로 작아진다'], ans: 0, why: 'DiskANN은 압축 벡터를 RAM에 두고, 이웃과 원본을 함께 저장하고, 병렬 읽기로 이 문제를 줄입니다. 나머지 보기는 실제로 일어나지 않는 일입니다.'},
]} />

## 영상으로 보기

- [Vector Database Search - Hierarchical Navigable Small Worlds (HNSW) Explained](https://www.youtube.com/watch?v=77QH0Y2PYKg): DataMListic, 약 8분, 영어

<details>
<summary>더 깊이: 계산 근거와 참고한 공식 문서</summary>

**계산 (GB는 10^9B)**

- 원본: 1억 × 1024 × 4B = 409.6GB(약 381.5GiB)
- HNSW: \((1024 \times 4 + M \times 2 \times 4) \times 10^8\). `M=16`이면 422.4GB, `M=32`이면 435.2GB. Faiss 가이드의 식이고 최하층 링크 기준입니다.
- IVF-Flat: \(10^8 \times (4096 + 8) + 2^{20} \times 4096 = 414.7\)GB. 군집 중심 2^20개는 `IVF1048576`을 가정했습니다.
- IVF-PQ: \(10^8 \times (M_{\text{PQ}} + 8)\). 64이면 7.2GB, 128이면 13.6GB. 8B는 ID입니다.
- DiskANN(Milvus): PQ 코드 = 409.6GB × 0.125 = 51.2GB. 노드 크기 = 원본 4,096B + 링크 4B × (56 + 1) = 4,324B로 가정한 추정입니다.

**논문과 문서에서 확인한 사실**

- DiskANN 논문은 SSD 랜덤 읽기가 수백 μs, 초당 약 30만 회라고 적습니다. 지연은 읽기 왕복 수에 좌우되고 목표를 10회 미만으로 잡습니다.
- 같은 논문에서 NSG 인덱스는 1억 개 128차원 float 벡터에서 메모리가 약 75GB라고 합니다.
- Milvus `DISKANN` 기본값: `MaxDegree` 56, `SearchListSize` 100, `PQCodeBudgetGBRatio` 0.125, `SearchCacheBudgetGBRatio` 0.10, `BeamWidthRatio` 4.0.
- pgvector 기본값: `m` 16, `ef_construction` 64, `hnsw.ef_search` 40. IVFFlat `lists`는 100만 행까지 rows/1000, 그 이상은 sqrt(rows)를 권장합니다.
- Faiss 가이드는 IVF 군집 수로 1M~10M은 65536, 10M~100M은 262144, 100M~1B는 1048576을 예로 듭니다.

**참고한 공식 문서**

- DiskANN 논문: https://suhasjs.github.io/files/diskann_neurips19.pdf
- FreshDiskANN: https://arxiv.org/abs/2105.09613
- SPANN: https://arxiv.org/abs/2111.08566
- SPFresh: https://arxiv.org/abs/2410.14452
- Faiss 인덱스 선택 가이드: https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index
- Faiss 10억 벡터 인덱싱: https://github.com/facebookresearch/faiss/wiki/Indexing-1G-vectors
- Milvus DISKANN: https://milvus.io/docs/diskann.md
- Milvus 인덱스 설명: https://milvus.io/docs/index.md
- pgvector: https://github.com/pgvector/pgvector
- hnswlib: https://github.com/nmslib/hnswlib
- DiskANN 저장소: https://github.com/microsoft/DiskANN
- ScaNN: https://github.com/google-research/google-research/tree/master/scann
- Elasticsearch approximate kNN: https://www.elastic.co/docs/solutions/search/vector/knn/approximate-knn

</details>
