---
title: 밀버스 (Milvus)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import MilvusRoles from '@site/src/components/viz/ops/MilvusRoles';
import MilvusLife from '@site/src/components/viz/ops/MilvusLife';
import Term from '@site/src/components/Term';

Milvus는 <Term>벡터 검색</Term> 전용으로 만든 분산 데이터베이스입니다. 데이터는 오브젝트 스토리지(S3, MinIO)에 두고 검색할 때는 Query Node가 그 데이터를 메모리에 올려(load) 응답합니다. 그래서 용량 문제는 대부분 "Query Node 메모리가 얼마나 필요한가"로 나타납니다.

<Term>RAG</Term>나 <Term>에이전트</Term>를 만들 때 Milvus는 이런 상황에서 쓰입니다.

- **인덱스 선택**: `HNSW`, `IVF_SQ8`, `DISKANN` 중 무엇을 고르느냐가 메모리를 몇 배씩 바꿉니다.
- **Query Node <Term>OOM</Term>**: 컬렉션을 load하는 순간 메모리가 모자라 노드가 죽습니다.
- **<Term>mmap</Term>·<Term>Tiered Storage</Term>**: 메모리를 줄이는 대신 지연을 내주는 설정입니다.
- **재시작 후 지연**: 서비스를 올렸는데 load가 끝날 때까지 검색이 안 됩니다.

이 문서는 2026년 12월 기준 문서의 최신 계열(v3.0.x, 가장 최근 확인한 릴리스는 v3.0.5)로 확인했습니다. 버전마다 다른 항목은 따로 적었습니다. ES 쪽 사정은 [Elasticsearch·OpenSearch](./elasticsearch.md)를, 설치와 코드는 [Milvus 설치와 사용](../../../infra/vector-db/milvus.md)을 봅니다.

## 배경

벡터를 수억 개 다루면 인덱스가 한 대 메모리에 다 올라가지 않습니다. 게다가 쓰기(색인), 인덱스 빌드, 검색이 같은 머신의 CPU와 메모리를 서로 뺏습니다. 한 대짜리 라이브러리(FAISS 등)나 [Elasticsearch](./elasticsearch.md) 같은 범용 엔진에 벡터 검색을 붙이면 규모가 작을 때는 충분하지만 인덱스가 노드 메모리를 넘기면 노드를 키우거나 <Term k="shard">샤딩</Term>을 직접 짜야 합니다.

Milvus는 역할을 나누는 쪽을 택했습니다. 쓰기를 받는 노드, 인덱스를 만드는 노드, 검색하는 노드를 분리하고, 원본 데이터는 값싼 오브젝트 스토리지에 둡니다. 아래 그림의 위쪽이 한 대에 모두 맡긴 경우이고, 아래쪽이 Milvus의 구성입니다.

<MilvusRoles />

다만 구성요소가 많아 운영이 복잡합니다. 검색 노드는 데이터를 메모리에 올려 두는 것이 기본이라 메모리 계산이 중요해집니다.

## 구조

데이터를 담는 단위부터 보면 이렇습니다.

- **collection**: 테이블에 해당합니다. 필드(벡터, 스칼라, primary key)를 정의합니다.
- **partition**: collection 안의 논리 분할입니다. 파티션 단위로 load/release할 수 있고, partition key로 <Term>멀티테넌시</Term>에 씁니다([필터·하이브리드 검색](./filtered-hybrid-search.md)).
- **shard (channel)**: 쓰기를 나눠 받는 통로입니다. 쓰기는 shard별 vchannel로 가서 WAL(write-ahead log, 쓰기를 먼저 적어 두는 로그)에 기록됩니다.
- **segment**: 실제 데이터 묶음입니다. 두 종류가 있습니다.

| 종류 | 상태 | 누가 들고 있나 |
| --- | --- | --- |
| growing segment | 아직 오브젝트 스토리지에 저장되지 않은 새 데이터 | Streaming Node가 로드해 실시간 데이터를 유지 |
| sealed segment | 저장이 끝나 수정 불가 | Query Node가 로드. 인덱스는 sealed segment마다 따로 빌드 |

segment는 `dataCoord.segment.maxSize`(기본 1024MB)와 `sealProportion`(기본 0.12)에 따라 1024MB × 0.12 = 약 123MB가 차면 seal(수정 불가로 닫음)됩니다. growing segment에도 임시 인덱스(interim index)가 쓰이는 설정이 있습니다(`queryNode.segcore.interimIndex.enableIndex`, 2.3 문서 기준 기본 true. 현재 버전 확인 필요).

노드와 저장소는 이렇게 나뉩니다(공식 아키텍처 문서 기준).

| 계층 | 역할 |
| --- | --- |
| Proxy | 클라이언트 접점. 상태 없음. 결과를 모아 돌려줌 |
| Coordinator | 클러스터 구성과 작업 배정 |
| Streaming Node | shard 단위 쓰기 일관성, growing 데이터, 저장(flush)해 sealed로 전환 |
| Query Node | sealed segment를 로드해 검색에 응답 |
| Data Node | compaction(작은 segment를 합치고 삭제된 데이터를 실제로 지우는 작업), 인덱스 빌드 같은 오프라인 작업 |
| etcd | 메타데이터 저장, 서비스 등록 |
| WAL | Woodpecker, Pulsar, Kafka 중 하나. 3.0 문서 기준 Standalone과 Distributed의 기본은 Woodpecker |
| 오브젝트 스토리지 | MinIO, S3, Azure Blob. 데이터와 인덱스 파일의 원본 |

배포 형태는 세 가지입니다. **Milvus Lite**는 Python 라이브러리라 노트북이나 소형 기기에서 쓰고, 별도 서비스가 없습니다. **Standalone**은 서버 한 대에 구성요소를 한 이미지로 묶은 것입니다. **Distributed**는 Kubernetes 위 클러스터입니다. 클라이언트 API는 비슷하지만 기능 차이가 있고 데이터는 따로 옮겨야 하므로 Lite 프로토타입이 그대로 운영으로 이어지지 않습니다. Standalone으로 시작해 측정한 메모리와 부하가 한 대를 넘을 때 Distributed로 가는 흐름이 문서의 권고입니다.

이 구조에서 어느 시점에 어떤 데이터가 메모리에 올라오는지 아래 그림으로 따라갑니다. 왼쪽은 일을 하는 노드이고, 굵게 칠해진 노드가 그 단계의 담당입니다. 오른쪽 위는 오브젝트 스토리지, 오른쪽 아래는 RAM입니다. 막대의 숫자는 실제 용량이 아닌 임의 단위입니다. insert한 데이터는 growing segment로 RAM에 있다가 seal, 인덱스 빌드를 거쳐 오브젝트 스토리지에 놓이고, 4단계(load)가 되어서야 Query Node가 인덱스와 스칼라 필드를 RAM에 올립니다.

load 이후 단계에서 `mmap` 버튼을 누르면 load가 디스크 파일 매핑으로 바뀌어 RAM 상주 막대가 줄고 매핑만 된 부분을 읽을 때 page fault가 나는 모습이 보입니다.

<MilvusLife />

## 메모리가 커지는 이유

공식 문서에 따르면 collection을 load하면 모든 필드의 원본 데이터와 인덱스 파일이 메모리에 올라옵니다(전체 load 모드). Query Node 메모리는 이 조각의 합입니다.

| 조각 | 설명 | 줄이는 방법 (대가) |
| --- | --- | --- |
| 인덱스 상주분 | 벡터 원본 또는 압축 코드 + 그래프·코드북·중심점 | 인덱스 종류 변경, <Term k="quantization">양자화</Term>(<Term k="인덱스 recall">recall</Term> 하락), mmap(지연 증가) |
| 스칼라 필드 | 본문 VARCHAR, JSON, 숫자 필드가 모두 로드됨 | 본문을 Milvus 밖에 두기, 필요한 필드만 load(beta), 스칼라 mmap |
| primary key·스칼라 인덱스 | PK 조회와 필터용 인덱스(`INVERTED`, `BITMAP` 등) | 필터에 안 쓰는 필드는 인덱스 생략 |
| growing segment 버퍼 | 아직 sealed되지 않은 새 데이터 | 쓰기 속도 조절, segment 설정 |
| load 중 일시 피크 | 인덱스 파일을 받아 올리는 동안 임시 사용분 | 공식 수치 없음. 실측하고 여유 확보 |
| <Term>replica</Term> | in-memory replica 하나마다 같은 segment가 다른 Query Node에 또 로드됨 | replica 수 낮춤(가용성·QPS 하락) |
| 쿼리 중 임시 버퍼 | topK, refine 후보 계산에 쓰는 임시 메모리 | topK, `refine_k` 낮춤 |

가장 큰 조각은 인덱스입니다. 공식 문서의 계산법을 1백만 개 × 128차원 <Term>HNSW</Term>에 적용하면 이렇습니다.

```text
그래프  1,000,000 × (이웃 32개 × 4B) = 128MB
원본    1,000,000 × (128차원 × 4B)   = 512MB
합                                   = 640MB
```

IVF 계열은 중심점, 할당 정보, 벡터 코드의 합입니다. 규모를 키운 계산은 아래 "규모 계산"에 있습니다.

스칼라 필드는 눈에 잘 안 띄지만 큽니다. 청크 본문(평균 2KB 가정)을 VARCHAR로 같이 넣으면 1억 × 2KB = 200GB로, 양자화로 줄인 벡터보다 커질 수 있습니다. 본문은 오브젝트 스토리지나 DB에 두고 Milvus에는 ID만 두는 설계가 흔한 이유입니다.

## 줄이는 방법

메모리를 줄이는 선택지는 서로 다른 대가를 냅니다. <Term k="스칼라 양자화">SQ</Term>, <Term>PQ</Term>, <Term>RaBitQ</Term> 같은 양자화 이름의 뜻은 [양자화 실무](./quantization.md)에 있습니다.

| 방법 | 효과 | 대가 |
| --- | --- | --- |
| 인덱스 종류 변경 | `HNSW` → `HNSW_SQ`, `IVF_SQ8`, `IVF_PQ`, `IVF_RABITQ` 등으로 벡터 부분이 줄어듦 | recall 하락. 그래프는 양자화로 줄지 않음 |
| refine | 양자화 후 후보를 정밀 값으로 다시 계산해 recall 회복 | 정밀 데이터가 인덱스에 들어가 메모리 증가 |
| mmap | 데이터를 파일로 매핑해 메모리보다 큰 데이터를 올림 | RAM이 모자라면 page fault(필요한 조각이 RAM에 없어 디스크에서 읽는 일)로 느려짐 |
| <Term>DiskANN</Term>, AISAQ | 그래프와 원본을 SSD에 둠 | SSD IOPS가 병목. mmap 불가(DiskANN) |
| partial load(beta) | 검색·출력에 쓰는 필드만 load | 로드하지 않은 필드는 필터·출력에 못 씀 |
| 파티션 단위 load/release | 쓰지 않는 파티션을 내림 | 내린 파티션은 검색 불가. 다시 load 시간이 듦 |
| Tiered Storage | metadata만 load하고 필드와 인덱스를 필요할 때 가져옴(2.6.4+) | cold(자주 안 읽는) 데이터를 처음 읽을 때 지연 |

**양자화와 refine**은 `HNSW_SQ`로 보면 한 줄입니다. 아래는 공식 문서의 파라미터입니다.

```python
index_params.add_index(
    field_name="embedding",
    index_type="HNSW_SQ",
    metric_type="COSINE",
    params={
        "M": 30,                 # 기본값 30. 그래프 이웃 수
        "efConstruction": 360,   # 기본값 360
        "sq_type": "SQ8",        # SQ4U(2.6.8+), SQ6, SQ8, BF16, FP16. 기본 SQ8
        "refine": True,          # 기본 false
        "refine_type": "FP32",   # sq_type보다 정밀해야 함
    },
)
# 검색 때
search_params = {"params": {"ef": 100, "refine_k": 2}}   # topK x 2개를 정밀 값으로 재정렬
```

`refine_k`는 확대 배수로, [양자화 실무](./quantization.md)의 <Term>oversampling</Term>과 같은 뜻입니다. topK가 100이고 `refine_k`가 2이면 200개를 다시 계산해 100개를 돌려줍니다. 양자화 비트를 낮추면(예: `SQ4U`는 FP32 대비 8배 압축) 순서 오류가 늘어 `refine`의 필요가 커집니다. 누락과 순서 오류의 구분은 [벡터 인덱스](../vector-index.md)와 [양자화 실무](./quantization.md)를 봅니다.

**mmap**은 문서 기준으로 네 군데를 따로 켭니다. `queryNode.mmap`의 `vectorField`, `vectorIndex`, `scalarField`, `scalarIndex`이고 모두 기본값 `false`입니다. 컬렉션 단위는 `collection.set_properties({'mmap.enabled': True})`, 벡터 인덱스 단위는 `alter_index(..., extra_params={"mmap.enabled": True})`로 바꿉니다. 제약이 몇 가지 있습니다.

- load된 컬렉션에서는 켤 수 없어 release 후 바꿉니다.
- DiskANN과 GPU 계열 인덱스에는 지원되지 않습니다.
- 문서 FAQ는 mmap에 HNSW를 권합니다. IVF 계열은 성능이 크게 떨어졌다고 적습니다.
- 메모리가 충분하면 메모리 전용과 성능이 비슷하고, 부족하면 성능이 나빠집니다. 문서의 예로 2 CPU, 8GB 구성에서 최대 4배 데이터를 올릴 수 있다고 합니다. 로컬 저장소는 NVMe를 권합니다.

**Tiered Storage**(2.6.4+)는 load 방식을 바꿉니다. 전체 load는 Query Node가 segment의 모든 필드와 인덱스를 올리지만 Tiered Storage는 metadata만 올리고 필드는 chunk 단위, 인덱스는 segment 단위로 필요할 때 가져옵니다. 메모리나 디스크가 watermark(사용률 한계선, 예시 설정: 0.80에서 내보내기 시작, 0.75에서 중단)를 넘으면 LRU(가장 오래 안 쓴 것부터)로 내보냅니다. 공식 FAQ가 밝히듯 항상 빠르지는 않습니다. cold 데이터를 건드리는 쿼리는 지연이 늘어 지연에 민감한 워크로드는 전체 load를 권합니다. Query Node 자원을 다른 워크로드와 나눠 쓰면 용량 판단이 틀려 죽을 수 있습니다. 3.0 계열에는 lazy loading 옵션도 릴리스 노트에 나옵니다(3.0.4). 컬럼 그룹을 첫 접근 때까지 미루는 옵션입니다.

## 인덱스 종류

이 버전의 공식 `FLOAT_VECTOR` 인덱스 목록 기준입니다. 메모리는 1억 × 1024 FP32에서 원본이 409.6GB인 경우의 대략입니다([규모 계산](#규모-계산) 참고). 알고리즘 설명은 [ANN 알고리즘](./ann-algorithms.md)에 있습니다.

| 인덱스 | 메모리에 올라가는 것 | 디스크 | 용도 |
| --- | --- | --- | --- |
| `FLAT` | 원본 전부 | 원본 | 정확한 검색. 필터로 98% 이상이 걸러져 남는 벡터가 적거나 소규모 |
| `IVF_FLAT` | 원본 + 중심점 | 원본 | 큰 topK에 적합. 메모리는 원본 수준 |
| `IVF_SQ8` | 차원당 1B(원본의 25%) | | 메모리 절감의 기본 선택지 |
| `IVF_PQ` | 벡터당 `m`B 코드 + 코드북 | | 더 큰 압축(문서는 4~32배 예시). recall 하락이 큼 |
| `IVF_RABITQ` | 이진 코드, 원본의 1/32 | | 이진 양자화. 선택적 refine(SQ6·SQ8·FP16·BF16·FP32) |
| `HNSW` | 원본 + 그래프 | | 낮은 지연, 높은 recall. 메모리 최대 |
| `HNSW_SQ` | SQ 코드 + 그래프(+ refine 데이터) | | HNSW 속도를 유지하며 벡터 부분 축소 |
| `HNSW_PQ` | PQ 코드 + 그래프 | | 더 강한 압축 |
| `DISKANN` | PQ 코드(기본 원본의 12.5%) | 원본 + Vamana 그래프 | 원본이 RAM보다 훨씬 클 때. SSD 필요, 기본 비활성(`queryNode.enableDisk`) |
| `AISAQ` (2.6.4+) | 거의 0(PQ까지 SSD) | 더 큼(performance 모드) | DiskANN의 확장. DRAM 최소화 |
| `SCANN` | 양자화 코드(+ `with_raw_data`) | | 파티션 + 비등방 양자화 + 재정렬 |
| `SPARSE_INVERTED_INDEX`, `SPARSE_WAND` | <Term>희소 벡터</Term>용 | | 희소 벡터(<Term>BM25</Term>류) 전용 |

문서의 인덱스 목록에는 `HNSW_PRQ`, `IVF_RABITQ_FASTSCAN`, `GPU_CAGRA`, 이진 벡터용 `BIN_FLAT`·`BIN_IVF_FLAT`·`MINHASH_LSH`도 있으나 이 문서에서는 쓰임새를 다루지 않습니다. 3.0 릴리스 노트에는 희소 인덱스가 SINDI 등 새 알고리즘으로 개편되었다는 항목이 있어, 희소 벡터는 쓰는 버전의 문서를 확인합니다. HNSW의 기본값은 ES(`m` 16)와 달리 `M` 30, `efConstruction` 360입니다.

## 규모 계산

공통 시나리오(청크 1억 개, 1024차원 FP32)의 Query Node 메모리(replica 1)입니다. 계산 가정은 이렇습니다.

- 벡터 원본은 4,096B이고 GB는 10^9입니다.
- HNSW 그래프는 공식 예시대로 벡터당 이웃 32개 × 4B = 128B(12.8GB)입니다.
- IVF는 `nlist = 65,536`(군집 수)을 씁니다. 중심점은 65,536 × 1024 × 4B = 약 0.27GB이고 벡터당 할당은 그 벡터가 속한 군집 번호로 군집이 65,536개 이하라 2B이므로 1억 × 2B = 0.2GB입니다.
- PQ는 `m = 128`, `nbits = 8`(벡터당 128B), RaBitQ는 1비트(벡터당 128B)입니다.
- refine 데이터는 인덱스에 포함되어 메모리에 올라간다고 가정했습니다.
- 스칼라 필드는 별도로 적었고, 본문은 청크당 2KB 가정입니다.

| 인덱스 | 구성 | 메모리 | 원본 대비 |
| --- | --- | --- | --- |
| `FLAT` | 원본 | 409.6GB | 100% |
| `IVF_FLAT` | 409.6GB + 중심점 0.27GB + 할당 0.2GB | 410.1GB | 100% |
| `HNSW` | 원본 + 그래프 12.8GB | 422.4GB | 103% |
| `IVF_SQ8` | 102.4GB + 중심점 0.27GB + 할당 0.2GB | 102.9GB | 25% |
| `HNSW_SQ` (SQ8) | 102.4GB + 그래프 12.8GB | 115.2GB | 28% |
| `HNSW_SQ` (SQ4U) | 51.2GB + 그래프 12.8GB | 64.0GB | 16% |
| `HNSW_SQ` (SQ8) + refine FP32 | 위 + 원본 409.6GB | 524.8GB | 128% |
| `HNSW_PQ` (`m=128`) | 12.8GB + 그래프 12.8GB | 25.6GB | 6% |
| `IVF_PQ` (`m=128`) | 12.8GB + 중심점 0.27GB + 할당 0.2GB | 13.3GB | 3% |
| `IVF_RABITQ` | 12.8GB + 중심점 0.27GB + 할당 0.2GB | 13.3GB | 3% |
| `IVF_RABITQ` + refine SQ8 | 13.3GB + 102.4GB | 115.7GB | 28% |
| `DISKANN` | PQ 코드(비율 0.125) | 51.2GB (+ 캐시 설정분) | 12.5% |
| 스칼라(PK int64 / 본문 2KB) | | 0.8GB / 200GB | |

표에서 읽을 점입니다.

- **그래프는 양자화로 안 줄어듭니다.** `HNSW`에서 `HNSW_SQ`(SQ8)로 가면 422.4GB가 115.2GB로 줄지만, 12.8GB 그래프는 그대로입니다. 압축률이 높아질수록 그래프 비중이 커집니다.
- **refine은 메모리를 되돌립니다.** FP32 refine 데이터가 메모리에 올라가면 양자화의 이득이 사라집니다. mmap으로 refine 데이터를 디스크에 두는 식의 조합은 버전별 동작을 확인하고 측정합니다.
- **replica 2면 표의 값이 2배입니다.** `HNSW`는 844.8GB입니다.
- **DiskANN의 디스크**는 원본 409.6GB와 그래프(`max_degree` 기본 56 × 4B = 224B/벡터, 1억 개에서 22.4GB)로 약 432GB입니다. 이 값은 공식 파라미터로 계산한 추정이고 실제 파일 크기는 다를 수 있습니다.
- **양자화 인덱스에서 원본 벡터 필드를 따로 올리는지**는 버전과 설정에 따라 달라질 수 있어 이 표에 넣지 않았습니다. Query Node 메모리를 실측해 확인합니다.

노드 수, 여유율, 용량 계산 절차는 [용량 산정](./capacity-planning.md)을 봅니다.

## 운영 함정

- **delete는 soft입니다.** 삭제는 표시만 하고 compaction이 실제로 정리합니다. 설정 `dataCoord.compaction.single.ratio.threshold` 기본값이 0.2입니다(문서는 단일 compaction 시작 비율이라고만 설명). compaction으로 새 segment가 생기면 옛 segment는 `Dropped`가 되고, GC가 `dataCoord.gc.dropTolerance`(기본 10,800초, 3시간) 뒤에 지웁니다. 삭제한 뒤에도 오브젝트 스토리지 용량은 바로 줄지 않습니다.
- **compaction이 끝나면** 새 segment가 인덱싱되고 Coordinator가 handoff로 옛 segment를 대체합니다. 대량 삭제 직후에는 이 전환 구간의 메모리와 빌드 부하를 모니터링합니다.
- **인덱스 빌드 시간.** 인덱스는 sealed segment마다 Data Node가 만듭니다. `efConstruction`이 높거나 `HNSW_SQ`처럼 양자화가 붙으면 빌드가 길어집니다. 인덱스 종류를 바꾸면 전체를 다시 빌드합니다.
- **load 시간.** Query Node가 오브젝트 스토리지에서 인덱스와 원본을 받아 올려야 검색이 됩니다. 재시작 후 서비스 재개까지의 시간은 데이터 크기에 비례합니다. 공식 문서 수치는 없으므로 운영 규모로 재야 합니다. Tiered Storage와 warm up이 이 시간을 줄이는 수단입니다.
- **consistency level.** 방금 쓴 데이터가 검색에 얼마나 빨리 보이는지 정하는 설정입니다. 기본은 bounded staleness(정해진 범위의 지연을 허용)이고 strong, session, eventually도 있습니다. 문서는 테스트 때 strong을 권하고, 지연은 strong에서 늘어납니다. 방금 쓴 데이터가 검색에 안 보인다면 일관성 수준을 의심합니다.
- **멀티테넌시.** 테넌트를 collection으로 나눌지 partition key로 나눌지는 [필터·하이브리드 검색](./filtered-hybrid-search.md)에서 비교합니다.
- **버전 확인.** 최신 문서 계열(3.0)과 옛 글은 구성요소 설명(Streaming Node, WAL 기본값)이 다를 수 있습니다. 쓰는 버전의 문서와 대조합니다.

## 맞는 상황과 아닌 상황

| 상황 | 선택 | 근거 |
| --- | --- | --- |
| 벡터가 수억 개 이상이고 노드를 늘려 확장해야 함 | Milvus Distributed | 쓰기·인덱싱·검색 노드를 분리해 확장 |
| 메모리를 줄이는 것이 목표이고 recall 여유가 있음 | `HNSW_SQ`, `IVF_SQ8`, `IVF_RABITQ` | 벡터 부분 4~32배 축소 |
| 원본이 RAM보다 훨씬 크고 SSD 사용 가능 | `DISKANN`, `AISAQ`, mmap + HNSW | 지연을 일부 내주고 용량 확보 |
| 키워드 검색, BM25 랭킹이 중심이고 벡터는 보조 | [Elasticsearch](./elasticsearch.md) | <Term>역색인</Term>과 분석기가 성숙 |
| 청크 수십만~수백만 개, 운영 인력이 적음 | Lite·Standalone 또는 [다른 선택지](./vector-db-comparison.md) | 구성요소(etcd, WAL, 오브젝트 스토리지)를 줄이는 쪽이 이득 |
| 운영 부담이 싫음 | 관리형(Zilliz Cloud 등) | 서버 운영을 맡김 |

## 정리

1. Milvus 용량은 Query Node 메모리로 계산
   - load하면 모든 필드의 원본과 인덱스가 올라감. 본문 VARCHAR가 벡터보다 클 수 있음
   - replica 하나마다 같은 데이터가 한 벌 더 올라가므로 곱하기
2. 인덱스 종류가 메모리를 몇 배씩 바꿈
   - 1억 × 1024에서 `HNSW` 422.4GB, `HNSW_SQ`(SQ8) 115.2GB, `IVF_PQ` 13.3GB
   - 그래프(12.8GB)는 양자화로 줄지 않고, refine을 FP32로 두면 메모리가 되돌아옴
3. 메모리를 지연과 바꾸는 수단은 mmap, DiskANN, Tiered Storage
   - mmap은 HNSW에 권하고 DiskANN에는 안 됨. RAM이 모자라면 느려짐
   - Tiered Storage는 cold 데이터를 처음 읽을 때 지연
4. 운영에서는 compaction, load 시간, consistency를 점검
   - delete는 soft이고 GC까지 시간이 걸림
   - 재시작 후 load가 끝나야 검색 가능

## 퀴즈

<Quiz items={[
  {ask: '1억 × 1024 `HNSW`(원본 + 그래프 422.4GB)를 `HNSW_SQ`(SQ8, refine 없음)로 바꾸면 메모리는 대략 얼마입니까? 그래프는 128B/벡터로 계산합니다.', opts: ['약 105GB(원본의 4분의 1)', '약 115GB', '약 210GB'], ans: 1, why: '벡터 부분은 409.6GB에서 102.4GB로 줄지만 그래프 12.8GB는 그대로이므로 102.4 + 12.8 = 115.2GB입니다. 압축률이 높을수록 그래프가 차지하는 비중이 커집니다.'},
  {ask: 'QueryNode 메모리가 모자라 mmap을 켜려고 합니다. 공식 문서가 mmap과 함께 권하는 인덱스는 무엇입니까?', opts: ['`DISKANN`', '`IVF_PQ`', '`HNSW`'], ans: 2, why: '문서는 mmap에 HNSW를 권합니다. IVF 계열은 mmap에서 성능이 크게 떨어졌고, DiskANN과 GPU 계열은 mmap을 지원하지 않습니다(DiskANN은 이미 디스크 기반 설계입니다).'},
]} />

<details>
<summary>더 깊이: 메모리 식과 참고한 공식 문서</summary>

공식 "Index Explained"의 계산법을 정리하면 이렇습니다. \(N\)은 벡터 수, \(d\)는 차원입니다.

\[
\text{IVF-SQ8} = N \cdot d \cdot 1\text{B} + \text{중심점} + \text{할당},\qquad
\text{HNSW} = N \cdot d \cdot 4\text{B} + N \cdot \text{(이웃 수)} \cdot 4\text{B}
\]

중심점은 `nlist × d × 4B`입니다(할당 2B의 근거는 문서 예시가 `nlist` 2,000에서 2B로 잡은 것입니다). refine 오버헤드는 topK × 확대 배수 × `d` × 4B로 작아서(예: 50개 × 128차원 × 4B = 25.6KB) 규모 계산에서는 무시했습니다.

버전 차이도 있습니다. mmap 설정은 2.4.10에서 `mmapEnabled` 하나가 네 개 키로 나뉘었습니다. Tiered Storage와 AISAQ는 2.6.4+, `SQ4U`는 2.6.8+, 3.0 계열(최신 확인 v3.0.5, 2026-10-30)에서는 Woodpecker가 기본 WAL이고 Standalone은 임베디드로 동작합니다. 위 표의 DiskANN 디스크 크기처럼 공식 문서에 수치가 없는 값은 추정이므로 운영 전에 측정합니다. 벤더가 낸 QPS·지연 수치는 조건이 달라 일반화하지 않았습니다.

참고한 공식 문서입니다.

- https://milvus.io/docs/architecture_overview.md
- https://milvus.io/docs/data_processing.md
- https://milvus.io/docs/index-explained.md
- https://milvus.io/docs/hnsw.md
- https://milvus.io/docs/hnsw-sq.md
- https://milvus.io/docs/hnsw-pq.md
- https://milvus.io/docs/ivf-sq8.md
- https://milvus.io/docs/ivf-pq.md
- https://milvus.io/docs/ivf-rabitq.md
- https://milvus.io/docs/diskann.md
- https://milvus.io/docs/aisaq.md
- https://milvus.io/docs/scann.md
- https://milvus.io/docs/mmap.md
- https://milvus.io/docs/tiered-storage-overview.md
- https://milvus.io/docs/load-and-release.md
- https://milvus.io/docs/replica.md
- https://milvus.io/docs/consistency.md
- https://milvus.io/docs/install-overview.md
- https://milvus.io/docs/configure_datacoord.md
- https://milvus.io/docs/release_notes.md

</details>
