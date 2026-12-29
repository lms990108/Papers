---
title: 벡터 DB 고르기 (vector database selection)
sidebar_position: 6
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import VectorDbFourKinds from '@site/src/components/viz/ops/VectorDbFourKinds';
import Term from '@site/src/components/Term';

벡터 저장소를 고른다는 것은 "<Term>임베딩</Term>을 어디에 두고 어떤 구조로 검색할지"를 정하는 일입니다. 이 문서는 제품을 순위 매기지 않고, 병목(메모리·디스크·지연·운영 인력)을 기준으로 후보를 좁히는 방법을 다룹니다.

개발할 때 이 선택이 나오는 곳은 다음과 같습니다.

- **프로토타입에서 서비스로 넘어갈 때**: 노트북에서 쓰던 Chroma나 FAISS를 그대로 서비스에 올려도 되는지 판단해야 합니다.
- **이미 쓰는 DB가 있을 때**: Postgres나 <Term>Elasticsearch</Term>에 <Term>벡터 검색</Term>을 추가할지, 전용 벡터 DB를 새로 들일지 정해야 합니다.
- **규모가 커져 비용이 문제일 때**: 메모리 비용이 커지면 디스크나 오브젝트 스토리지 기반 제품으로 옮길지 따져야 합니다.
- **테넌트가 많을 때**: 고객별로 데이터를 나누는 방식이 제품마다 달라 구조 선택에 영향을 줍니다.

## 문제점

벡터 DB 목록을 보면 이름이 수십 개이고 소개 문구는 모두 "빠르고 확장 가능"입니다. 이름만 보고 하나를 고르면 몇 달 뒤 이런 일이 생깁니다. 데이터가 늘자 메모리 비용이 감당되지 않거나, 필터를 걸었더니 결과가 비거나, 테넌트가 늘어 컬렉션 수가 한계에 도달합니다. 이전하려 하면 인덱스 포맷이 제품마다 달라 처음부터 다시 만들어야 합니다.

제품 이름 대신 "구조"로 나누면 선택이 쉬워집니다. 벡터가 메모리에 사는지, 디스크에 사는지, 오브젝트 스토리지에 사는지가 비용과 지연의 대부분을 정하기 때문입니다. 여기서는 저장소를 네 부류로 나누고 제품별로 공식 문서에서 확인되는 사실만 표로 모읍니다. 벤더가 발표한 QPS·지연·가격 숫자는 조건이 제각각이고 자주 바뀌어서 싣지 않았습니다. 구조가 만드는 차이와 그 대가만 씁니다. 인덱스 알고리즘 자체는 [ANN 알고리즘](./ann-algorithms.md), 양자화는 [양자화 실무](./quantization.md), 기본 개념은 [벡터 인덱스](../vector-index.md)에서 다룹니다. pgvector, Qdrant, Milvus를 직접 띄우고 쓰는 법은 [벡터 DB](../../../infra/vector-db/index.md)에 있습니다.

## 벡터 저장소의 네 부류

먼저 네 부류가 앱과 어떻게 붙고 벡터와 인덱스를 어디에 두는지 그림으로 봅니다. 그다음 표에서 부류마다 대표 제품과 특징을 모읍니다.

<VectorDbFourKinds />

| 부류 | 대표 제품 | 한 줄 특징 |
| --- | --- | --- |
| 1. 라이브러리·임베디드 | FAISS, hnswlib, ScaNN, Chroma, LanceDB, DuckDB VSS | 내 프로세스 안에서 돌아감. 서버가 없음 |
| 2. 범용 DB의 벡터 확장 | pgvector·pgvectorscale·VectorChord, Elasticsearch, OpenSearch, MongoDB Atlas Vector Search, Redis | 이미 쓰는 DB에 벡터 검색을 추가. 기존 데이터와 한 곳에 둠 |
| 3. 전용 벡터 DB | <Term>Milvus</Term>, Qdrant, Weaviate, Pinecone, Vespa | 벡터 검색이 본업. 샤딩·복제·필터를 이 용도로 설계 |
| 4. 오브젝트 스토리지 기반 서버리스 | turbopuffer, Amazon S3 Vectors, LanceDB Enterprise | 원본 데이터가 오브젝트 스토리지(S3 등)에 있고 메모리·SSD는 캐시 |

경계는 겹칩니다. LanceDB는 임베디드 라이브러리이면서 Enterprise 쪽은 오브젝트 스토리지를 기본 저장소로 둡니다. Pinecone도 namespace 데이터를 오브젝트 스토리지의 불변 파일(slab)로 두고 executor가 메모리나 로컬 SSD에 캐시하는 구조입니다. 부류는 "구조가 어느 쪽에 가까운가"를 보는 틀이고 제품을 한 칸에 못 박는 선은 아닙니다.

## 제품별 사실 카드

공식 문서나 공식 저장소에서 확인한 내용만 적었습니다. 확인하지 못한 칸은 열이나 행을 뺐으므로, 표에 없다고 해서 지원하지 않는다는 뜻이 아닙니다. Elasticsearch와 Milvus의 내부 구조는 [Elasticsearch](./elasticsearch.md), [Milvus](./milvus.md)에서 깊게 다루므로 여기서는 비교에 필요한 칸만 둡니다.

### 부류 1: 라이브러리·임베디드

| 제품 | 확인된 사실 | 대가 |
| --- | --- | --- |
| FAISS | MIT 라이선스. 정확 검색, 양자화 코드, 이진 벡터, <Term>HNSW</Term>·NSG 같은 그래프 방식을 제공. CPU와 GPU(CUDA·ROCm, cuVS는 선택 백엔드) 지원 | 공식 소개가 "유사도 검색 라이브러리"로 한정됨. 서버·복제·메타데이터 저장은 직접 구성 |
| hnswlib | 헤더 전용 C++에 Python 바인딩. `save_index`·`load_index`로 저장. `mark_deleted`로 삭제 표시. `knn_query`에 `filter` 지정 가능 | `max_elements`가 고정이라 넘기면 예외. `ef`는 저장되지 않아 불러온 뒤 다시 설정. Python 필터는 멀티스레드에서 느려 `num_threads=1` 권장 |
| ScaNN | Google 연구 코드. 탐색 공간 pruning과 <Term k="quantization">양자화</Term>(anisotropic quantization) 구현. x86 AVX 최적화 | "연구 목적으로 공개"라고 명시. 저장·서버 기능 없음 |
| Chroma | Apache 2.0. 로컬 실행, 자체 호스팅, Chroma Cloud(관리형). dense·sparse·hybrid 검색과 메타데이터 필터 | 문서에서 인덱스 종류와 스케일 방식을 확인하지 못함. 규모가 커질 때의 동작은 직접 재야 함 |
| LanceDB | Apache-2.0. 같은 프로세스 안에서 동작. 로컬 디스크나 오브젝트 스토리지에 Lance 포맷으로 저장. `IVF_PQ`, `IVF_RQ`, `IVF_HNSW_SQ`, `IVF_FLAT` 인덱스. 벡터·전문·SQL 검색 | 분산 서빙은 LanceDB Enterprise 영역. 쿼리 metric이 인덱스 빌드 때 정한 값과 다르면 인덱스를 못 쓰고 전수 스캔 |
| DuckDB VSS | 실험적 확장. `FLOAT[N]` 컬럼에 HNSW 인덱스. 기본은 in-memory DB에서만 동작 | 디스크 저장은 `hnsw_enable_experimental_persistence` 플래그가 필요하고, 비정상 종료 시 인덱스 손상 가능성을 문서가 경고. 인덱스가 RAM에 들어가야 하고 `memory_limit`에도 잡히지 않음 |

### 부류 2·3·4: 서버형 제품의 라이선스와 배포 형태

| 제품 | 라이선스·배포 형태 |
| --- | --- |
| pgvector | PostgreSQL License. Postgres 확장 |
| pgvectorscale | PostgreSQL License. pgvector 위에 설치하는 Postgres 확장(Rust). Timescale Cloud에서도 사용 가능 |
| VectorChord | AGPLv3 또는 Elastic License v2 중 선택. Postgres 확장이며 pgvector의 타입과 문법에 의존 |
| Elasticsearch | SSPL, Elastic License 2.0, AGPLv3 중 선택(AGPL은 2024-08 추가). 일부 기능(`bbq_disk` 등)은 Enterprise 구독 필요 |
| OpenSearch | Apache 2.0 |
| MongoDB Atlas Vector Search | Atlas, 자체 관리 배포, Atlas CLI 로컬 배포에서 사용. 운영에는 별도 search node 권장 |
| Redis | 8.0 이후 RSALv2·SSPLv1·AGPLv3 중 선택. Intel 최적화(LVQ·LeanVec)는 RSALv2로 배포된 경우만 사용 가능 |
| Milvus | Apache 2.0. Milvus Lite, Standalone, Distributed(Kubernetes), Zilliz Cloud(관리형) |
| Qdrant | Apache 2.0. 자체 설치 또는 Qdrant Cloud |
| Weaviate | 저장소 대부분 BSD 3-Clause. `wl/` 폴더는 상용 라이선스이고 enterprise 기능은 라이선스 키 필요. Weaviate Cloud 제공 |
| Pinecone | 관리형 서비스(AWS·GCP·Azure). BYOC와 dedicated read nodes 옵션 문서가 있음 |
| Vespa | Apache 2.0. 노드를 온라인으로 추가·제거 |
| turbopuffer | 관리형 서비스. multi-tenant(기본), single-tenant, BYOC |
| Amazon S3 Vectors | AWS 서비스. 벡터 전용 bucket(vector bucket) 안에 index를 만듦 |

### 인덱스·양자화·디스크

| 제품 | 인덱스 | 양자화 | 디스크·메모리 |
| --- | --- | --- | --- |
| pgvector | HNSW, IVFFlat | `halfvec`(16비트) 표현식 인덱스, `binary_quantize`로 이진 인덱스 후 원본 재정렬 | Postgres 저장소에 저장. 인덱스 가능 차원은 `vector` 2,000, `halfvec` 4,000, `bit` 64,000 |
| pgvectorscale | StreamingDiskANN | Statistical Binary Quantization(SBQ) | 이름대로 DiskANN 계열 |
| VectorChord | `vchordrq` | <Term>RaBitQ</Term>와 rerank, `RaBitQ4`·`RaBitQ8` 타입 | 프로젝트가 "disk-friendly"라고 소개 |
| Elasticsearch | `hnsw`, `int8_hnsw`, `int4_hnsw`, `bbq_hnsw`, `flat` 계열 | scalar(<Term>int8</Term>·<Term>int4</Term>), BBQ. `rescore_vector`로 원본 <Term>rescoring</Term> | `bbq_disk`는 클러스터링+이진 양자화로 HNSW보다 메모리를 적게 쓰도록 설계됐고 Enterprise 구독 필요 |
| MongoDB | HNSW(<Term>ANN</Term>), ENN(전수) | `scalar`(int8), `binary` | 그래프와 양자화 벡터는 메모리, 원본 벡터는 디스크. binary의 RAM 감소가 32배에 못 미치는 이유는 그래프가 압축되지 않아서(문서 설명) |
| Redis | `FLAT`, `HNSW`, `SVS-VAMANA` | HNSW에 `COMPRESSION SQ8`(8.12 이후). SVS-VAMANA는 LVQ·LeanVec | 압축은 인메모리 인덱스에만 적용. 디스크 기반 인덱스는 `COMPRESSION`을 무시 |
| Milvus | `FLAT`, `IVF_*`, `HNSW*`, `DISKANN`, `SCANN`, GPU 계열 | SQ8, <Term>PQ</Term>, RaBitQ 계열 | <Term>mmap</Term>으로 RAM보다 큰 데이터를 올림(HNSW 권장, <Term>IVF</Term> 계열은 성능 하락이 큼, <Term>DiskANN</Term>·GPU 인덱스와는 병용 불가). DiskANN은 그래프를 디스크에 둠. <Term>Tiered Storage</Term>(2.6.4 이후)는 필요할 때 로드 |
| Qdrant | HNSW | scalar, binary, product, turbo(`bits8`~`bits1`) | 양자화 벡터와 원본을 함께 저장. 원본을 디스크에 두고 양자화본만 RAM에 둘 수 있음. 디스크 원본은 rescoring이 켜져 있으면 검색을 느리게 함 |
| Weaviate | HNSW(기본, 전부 메모리), flat(디스크 기반), dynamic(flat에서 HNSW로 전환), HFresh(v1.36) | PQ, <Term k="이진 양자화">BQ</Term>, <Term k="스칼라 양자화">SQ</Term>, RQ. `rescoreLimit`으로 rescoring | HFresh는 압축된 중심점만 메모리에 두고 posting list는 디스크에서 읽음 |

오브젝트 스토리지 기반 제품은 인덱스와 양자화 옵션보다 저장 구조가 선택 기준이라 따로 모았습니다.

| 제품 | 저장 구조 |
| --- | --- |
| turbopuffer | 오브젝트 스토리지가 원본(source of truth). 벡터는 중심점 기반 ANN 인덱스(SPFresh), 전문 검색은 <Term>BM25</Term> <Term>역색인</Term>. 첫 쿼리는 오브젝트 스토리지에서 읽고 이후 NVMe SSD와 메모리에 캐시. 새로 쓴 데이터는 비동기로 색인되고 그 전까지는 <Term>WAL</Term>을 훑어 찾음 |
| Pinecone | namespace별 데이터를 slab(불변 파일)으로 오브젝트 스토리지에 저장. 작은 slab은 가벼운 인덱스로 두고 큰 slab으로 병합하며 무거운 인덱싱을 나눠 처리. executor가 slab을 메모리·로컬 SSD에 캐시 |
| S3 Vectors | vector bucket 안의 index에 벡터와 메타데이터 저장. index당 최대 20억 벡터, 차원 1~4,096 |
| LanceDB Enterprise | 오브젝트 스토리지가 기본 상태 저장소이고 서빙 계층에서 NVMe·메모리로 캐시 |

### 필터링

| 제품 | 방식 |
| --- | --- |
| pgvector | 인덱스 스캔 뒤에 적용. `hnsw.ef_search` 기본 40이라 10%만 조건에 맞으면 약 4개만 남음. 해결책은 `hnsw.iterative_scan`(`strict_order`·`relaxed_order`), 부분 인덱스, 파티셔닝 |
| MongoDB | 인덱스에 등록한 필드로 <Term>pre-filter</Term>(boolean·date·ObjectId·number·string·UUID) |
| Redis | batches 방식과 ad-hoc brute force 방식을 휴리스틱으로 자동 선택. 조건에 맞는 문서가 적으면 후자로 전환해 정확한 결과를 냄 |
| Qdrant | payload index를 만든 필드는 가속됨. 없으면 결과는 맞지만 점마다 검사 |
| Pinecone | 메타데이터 조건에 안 맞는 레코드를 순위 매기기 전에 제외 |
| Vespa | `nearestNeighbor`와 boolean 조건을 같은 쿼리(YQL)에서 결합 |
| turbopuffer | metadata 필터는 exact index |
| S3 Vectors | 메타데이터는 기본으로 모두 filterable. 일부만 non-filterable로 지정 가능 |

### 하이브리드(희소+밀집)

희소는 BM25처럼 단어 단위로 점수를 매기는 방식이고 밀집은 임베딩 벡터 검색입니다. 두 결과를 합치는 <Term>RRF</Term> 같은 방식은 [필터·하이브리드·멀티테넌시](./filtered-hybrid-search.md)에서 계산해 봅니다.

| 제품 | 방식 |
| --- | --- |
| pgvector | Postgres 전문 검색과 직접 결합. 합치는 방법(RRF 등)은 사용자가 구현 |
| Elasticsearch | 키워드+벡터를 한 요청에서 RRF로 병합 |
| MongoDB | 벡터+전문 검색 결합 |
| Redis | `FT.HYBRID` |
| Milvus | dense·sparse를 한 컬렉션에 두고 BM25 전문 검색 제공. 여러 검색 결과를 함수로 재정렬 |
| Qdrant | sparse vector, `prefetch` 기반 다단계 쿼리, RRF·DBSF 병합 |
| Weaviate | BM25F+벡터. 병합은 Relative Score Fusion(v1.24부터 기본)과 Ranked Fusion, `alpha`로 비중 조절 |
| Pinecone | sparse+dense를 한 쿼리에서 결합. 전문 검색(BM25) 제공 |
| Vespa | 텍스트·구조화·ANN 조건을 하나의 쿼리 트리로 계획 |
| turbopuffer | 벡터(dense·sparse)와 전문 검색 제공 |
| S3 Vectors | 같은 index에서 전문(BM25)+벡터 hybrid |

### 스케일 방식과 일관성

일관성은 방금 쓴 데이터가 검색에 얼마나 바로 보이는지를 가리킵니다.

| 제품 | 스케일 | 트랜잭션·일관성 |
| --- | --- | --- |
| pgvector | Postgres의 복제·PITR(WAL) | ACID. `JOIN` 가능 |
| Milvus | 컴포넌트 분리형(아래 구성 요소 표) | 일관성 4단계(Strong, Bounded staleness, Session, Eventually). 기본 Bounded |
| Qdrant | `shard_number`, `replication_factor`. 자체 설치는 <Term>replica</Term>와 <Term>shard</Term> 이동을 수동으로. resharding은 Cloud만(v1.13.0 기준) | 기본은 가용성·처리량 우선. `write_consistency_factor`(기본 1), read `consistency`(기본 1), 쓰기 `ordering`(`weak`·`medium`·`strong`) |
| Weaviate | 수평 확장, 복제, multi-tenancy | 객체는 eventual consistency(leaderless, ONE·QUORUM·ALL). 스키마·tenant 메타데이터는 Raft |
| Pinecone | namespace 단위 분리. 읽기와 쓰기 경로가 독립 | 쓰기는 sequence number로 순서를 기록하고 memtable도 조회하므로 새 데이터가 바로 검색됨 |
| turbopuffer | 큰 namespace는 하나의 WAL을 공유하는 여러 내부 인덱스로 분할 | 기본은 strong. 낮은 지연을 위해 eventual로 바꾸면 최대 약 1시간 뒤처질 수 있음 |
| S3 Vectors | 한도: index당 쓰기 요청 초당 1,000건, 벡터 2,500개 | 쓰기는 strongly consistent |

Vespa는 HNSW 인덱스를 tensor 필드에 두고 `tensor<int8>` 패킹이나 이진+hamming 거리로 벡터를 줄이며, content cluster에 노드를 온라인으로 추가·제거하고 복제 수는 애플리케이션이 지정합니다. Redis는 클러스터에서 샤드별로 가져올 개수 비율을 `$SHARD_K_RATIO`로 조절합니다. Elasticsearch의 샤드 구조는 [Elasticsearch](./elasticsearch.md), Milvus의 구성은 [Milvus](./milvus.md)를 봅니다.

운영 구성 요소는 제품마다 다릅니다. 이 차이가 "운영 복잡도"의 실체입니다.

| 제품 | 구성 요소(공식 문서 기준) |
| --- | --- |
| pgvector 등 Postgres 확장 | Postgres 서버 하나. 이미 운영 중이면 새 시스템이 없음 |
| Milvus Distributed | 프록시, coordinator, worker 노드(streaming·query·data) + 메타 저장소 etcd + 오브젝트 스토리지(MinIO·S3·Azure Blob) + WAL(Kafka·Pulsar·Woodpecker) |
| Qdrant 클러스터 | Raft 합의로 토폴로지 관리. 내결함성에는 노드 3대와 replication factor 2 이상 권장 |
| Vespa | config server가 애플리케이션 패키지 하나로 전체를 관리 |
| 관리형(Pinecone, turbopuffer, S3 Vectors, Atlas 등) | 서버 구성 없음. 대신 한도와 요청 모델이 서비스에 고정됨 |

## 병목별 선택 기준

아래는 "이 병목이면 이 후보부터 본다"는 출발점입니다. 정답표가 아니며, 마지막 열의 대가를 내 상황에서 받아들일 수 있는지가 판단 기준입니다.

| 병목·상황 | 후보 | 이유 | 대가 |
| --- | --- | --- | --- |
| 메모리가 병목 | Milvus(mmap·DiskANN), Qdrant(원본 디스크 + 양자화 RAM), MongoDB(원본 디스크), pgvectorscale·VectorChord, Elasticsearch `bbq_*` | 벡터 전체를 FP32로 RAM에 두는 구조를 피함. 양자화(SQ·PQ·이진·RaBitQ)로 후보 검색을 하고 원본으로 rescoring | <Term k="인덱스 recall">recall</Term>이 내려가고, rescoring이 디스크 I/O를 부름. 그래프 링크는 양자화로 줄지 않음 |
| 디스크(스토리지)가 병목 | turbopuffer, S3 Vectors, Pinecone, LanceDB Enterprise | 원본을 오브젝트 스토리지에 두는 구조라 저장 단가가 낮음 | cold 쿼리는 오브젝트 스토리지 왕복이 여러 번 필요. 쓰기도 durable commit을 거쳐 지연이 큼 |
| 지연이 병목 | 메모리 상주 HNSW(Qdrant, Milvus, Weaviate, Redis, Elasticsearch) | 그래프를 메모리에서 탐색 | 데이터가 늘수록 RAM 비용이 직접 늘어남. 오브젝트 스토리지형은 캐시 워밍업 필요 |
| 운영 인력이 병목 | 관리형(Pinecone, Qdrant Cloud, Zilliz Cloud, Weaviate Cloud, Atlas, S3 Vectors, turbopuffer) 또는 이미 운영 중인 Postgres | 샤딩·복제·업그레이드를 서비스가 맡음 | 한도와 API가 서비스에 묶임. 데이터 위치와 비용 구조를 직접 통제하기 어려움 |
| 이미 Postgres를 씀 | pgvector, 규모가 커지면 pgvectorscale·VectorChord | 같은 트랜잭션·JOIN 안에서 메타데이터와 함께 조회. 새 시스템이 없음 | 단일 DB가 검색 부하까지 받음. 필터가 <Term>post-filter</Term>라 설정을 신경 써야 함 |
| 이미 Elasticsearch를 씀 | Elasticsearch의 `dense_vector` | 키워드 검색 인프라 위에서 RRF로 하이브리드 | 디스크 사용량이 커지는 구조([Elasticsearch](./elasticsearch.md)). 자세한 선택은 아래 참고 |
| <Term>멀티테넌시</Term>·수만 테넌트 | Pinecone(namespace), turbopuffer(namespace), Weaviate(multi-tenancy), Qdrant(shard key) | 테넌트 단위로 데이터를 분리하는 기능이 제품에 있음 | 테넌트당 한도와 분리 방식이 제품마다 다름. 필터로 나눌지 분리할지는 [필터·하이브리드·멀티테넌시](./filtered-hybrid-search.md)에서 다룸 |
| 데이터가 100만 이하 | pgvector, 전수 비교(<Term>FLAT</Term>), Chroma·LanceDB 임베디드 | 이 규모에는 전수 비교도 보통 충분. 시스템을 늘리지 않음 | 성장하면 이전해야 하므로 원본 벡터를 따로 보관해 둠(아래 참고) |

### 공통 시나리오(1억 × 1024)에서 부류가 갈리는 지점

청크 1억 개, 1024차원 FP32의 원본 벡터는 409.6GB입니다. 계산은 [용량 산정](./capacity-planning.md)에서 풉니다. 양자화 비율만 적용하면 SQ8은 409.6 ÷ 4 = 102.4GB, 이진은 409.6 ÷ 32 = 12.8GB입니다(벡터 부분만이고 그래프·메타데이터는 제외).

| 부류 | 이 규모에서 부딪히는 문제 |
| --- | --- |
| 라이브러리 | 한 머신의 메모리와 디스크에 다 들어가야 함. 갱신·복제·샤딩은 직접 구현 |
| 범용 DB 확장 | 기존 DB의 샤드·단일 노드 한계 안에서 풂. Postgres는 단일 인스턴스의 디스크·메모리 한도, Elasticsearch는 샤드 수와 디스크 |
| 전용 벡터 DB | 샤드·replica·양자화·디스크 인덱스가 내장. 구성 요소와 운영 부담이 늘어남 |
| 오브젝트 스토리지 기반 | 원본은 저렴하게 보관되고 메모리는 자주 쓰는 데이터만 담당. S3 Vectors는 한 index가 최대 20억 벡터, 차원 4,096 이하라 이 시나리오가 한 index에 들어감 |

## 벡터 DB가 필요 없는 경우

벡터 DB가 없어도 되는 상황이 있습니다. <Term>청크</Term>가 수만~수십만 개면 원본 벡터는 작습니다. 1024차원 FP32는 벡터당 4,096B라서 100만 개면 4,096B × 100만 = 4.096GB, 10만 개면 409.6MB입니다. 한 머신 메모리에 그대로 올라갑니다. 전수 비교는 정확하며 인덱스 튜닝이 없습니다. 이 규모에서는 다음 둘로 충분한 경우가 많습니다.

- **pgvector**: 이미 Postgres가 있으면 `vector` 컬럼 하나와 HNSW 인덱스로 끝납니다.
- **FLAT(전수 비교)**: 인덱스 없이 NumPy 행렬 곱으로도 검색됩니다. Redis 문서도 `FLAT`은 100만 미만이거나 정확도가 지연보다 중요할 때, `HNSW`는 그보다 큰 데이터에 권합니다.

벡터 DB가 필요해지는 신호는 대체로 이렇습니다. 전수 비교 지연이 목표를 넘기 시작함, 메모리에 안 들어감, 필터가 복잡해져 결과가 비는 일이 생김, 테넌트별 분리가 필요해짐. 신호가 오기 전에 전용 시스템을 들이면 운영 대상만 늘어납니다.

## Elasticsearch를 이미 쓰고 있다면

이미 Elasticsearch로 키워드 검색을 운영 중이면 `dense_vector`를 먼저 검토할 이유가 있습니다. 문서가 같은 인덱스에 있어 키워드와 벡터를 한 요청에서 RRF로 합칠 수 있고, 인증·모니터링·백업 체계를 그대로 씁니다. 대가는 [Elasticsearch](./elasticsearch.md)에서 다루듯 디스크 사용량과 노드 구성이 벡터 규모에 맞춰 커진다는 점입니다. 벡터를 메모리 안에서 다루는 전용 제품보다 지연 특성도 다를 수 있으니 직접 재야 합니다.

판단은 이렇게 나눕니다.

- 문서가 이미 Elasticsearch에 있고 검색이 키워드 중심에 벡터를 보태는 형태라면 그대로 둡니다.
- 벡터가 주(主)이고 규모가 매우 커서 비용이 문제라면 `bbq_*`와 `rescore_vector`로 먼저 줄여 보고([양자화 실무](./quantization.md)), 그래도 부담이면 벡터만 전용 저장소로 분리합니다.
- 분리하면 두 시스템의 문서 ID를 맞추는 동기화가 운영 부담이 됩니다. 색인 흐름은 [색인 파이프라인](./ingestion-pipeline.md)을 봅니다.

## 벤더 락인과 이전 비용

락인은 두 층에서 생깁니다.

- **임베딩은 모델에 종속**됩니다. 모델을 바꾸면 벡터 공간이 달라 기존 벡터를 쓸 수 없고, 전체를 다시 임베딩해야 합니다. 이 비용은 DB를 어디로 고르든 같습니다.
- **인덱스 포맷은 제품에 종속**됩니다. HNSW 그래프든 DiskANN이든 제품마다 파일 형식과 양자화 설정이 달라 다른 제품으로 옮길 수 없습니다. 다만 원본 벡터만 있으면 인덱스는 다시 만들 수 있습니다.

그래서 원본 벡터를 DB와 별도로 오브젝트 스토리지에 보관해 둡니다. 이렇게 하면 DB 이전, 양자화 변경, 인덱스 파라미터 변경이 모두 "<Term>재색인</Term>"이라는 같은 작업이 됩니다. 보관 형식은 이런 식입니다.

```text
s3://my-bucket/embeddings/model=<임베딩 모델 이름>/version=<날짜>/
  part-0000.parquet    # 컬럼: chunk_id, vector(float32 배열), metadata, content_hash
  part-0001.parquet
```

Parquet은 열마다 모아 저장하는 파일 형식입니다(→ [Apache Parquet](../../../infra/parquet.md)). 모델 이름과 버전을 경로에 넣는 이유는 어떤 모델이 만든 벡터인지 나중에 구분하기 위해서입니다. 청크 원문은 `content_hash`로 따로 찾을 수 있게 두면 모델을 바꿀 때 원문부터 다시 임베딩하기 쉽습니다. 이전할 때는 새 저장소에 병렬로 색인하고, 같은 질의로 결과를 비교한 뒤 읽기 대상을 전환하는 순서를 권합니다.

## 내 데이터로 비교하는 절차

공개 벤치마크는 참고용입니다. 알아 둘 한계는 다음과 같습니다.

- **ANN-Benchmarks**: 라이브러리 비교가 중심이고, README에 더 이상 활발히 유지되지 않는다고 적혀 있습니다. 한 코어에 한 실험, 데이터가 RAM에 들어가야 하며, 차원은 약 1,000 이하입니다. 필터와 갱신은 다루지 않습니다. 10억 규모는 관련 프로젝트 big-ann-benchmarks 몫입니다.
- **VectorDBBench**: Zilliz(Milvus 개발사)가 후원하는 프로젝트입니다. QPS·latency·recall·비용(QP$)·filtered search·full-text·streaming 케이스가 있고 Parquet 파일로 내 데이터를 넣을 수 있습니다. 후원사가 있고 기본 데이터셋과 설정이 정해져 있으니 결과를 그대로 믿지 말고, 커스텀 데이터셋 기능으로 내 데이터를 돌리는 용도로 씁니다.

내 환경에서 재는 순서는 이렇습니다.

1. **데이터 준비**: 실제 청크에서 표본을 뽑습니다. 운영 규모의 10~100%가 이상적이고, 규모가 달라지면 메모리·지연 결과가 달라집니다.
2. **질의 준비**: 실제 사용자 질문 수백 개를 임베딩합니다. 필터를 쓰는 서비스라면 필터 조건도 실제 비율(<Term>통과율</Term> 1%, 10%, 50% 등)로 섞습니다.
3. **정답 만들기**: 전수 비교(FLAT)의 질문별 상위 k개를 정답으로 둡니다.
4. **후보 설정마다 측정**: 제품별로 recall@k(정답과 겹친 비율), 지연의 p50·p95·p99(100번 중 50·95·99번이 이 시간 안에 끝나는 값, 동시 요청 수를 고정), 메모리와 디스크 사용량, 색인 시간, 갱신·삭제 후 동작을 기록합니다.
5. **cold와 warm 분리**: 오브젝트 스토리지형이나 mmap 구성은 첫 쿼리와 캐시된 쿼리가 다르므로 따로 잽니다.
6. **비용 환산**: 위 조건을 충족하는 인스턴스 구성이나 서비스 요금을 그때의 공식 가격표로 계산합니다.

recall 계산은 이 정도입니다.

```python
import numpy as np

def recall_at_k(exact_ids, approx_ids, k):
    # exact_ids, approx_ids: (질문 수, k) 이상의 ID 배열
    hit = [len(set(e[:k]) & set(a[:k])) for e, a in zip(exact_ids, approx_ids)]
    return float(np.mean(hit)) / k
```

이 값은 인덱스가 정확한 검색을 얼마나 따라가는지를 보여 줄 뿐, 검색 품질 자체는 아닙니다. 검색 품질은 사람이 표시한 정답으로 [검색 지표](../../evaluation/retrieval-metrics.md)에서 따로 잽니다.

## 정리

1. 제품 이름보다 구조로 후보를 좁힘
   - 라이브러리, 범용 DB 확장, 전용 벡터 DB, 오브젝트 스토리지형 네 부류가 메모리·디스크·지연·운영 부담의 대부분을 정함
   - 경계는 겹치므로 "어느 쪽에 가까운가"로 읽음
2. 병목이 후보를 정함
   - 메모리는 양자화와 디스크 인덱스, 디스크 비용은 오브젝트 스토리지형, 지연은 메모리 상주 HNSW
   - 모든 선택에 대가가 있음: recall 하락, cold 지연, 메모리 비용
3. 작은 규모와 기존 스택을 먼저 확인
   - 수십만 청크는 pgvector나 FLAT으로 충분한 경우가 많음
   - Postgres나 Elasticsearch가 있으면 그 위에서 시작하고, 부하와 비용이 신호를 주면 분리
4. 이전 가능성은 원본 벡터 보관으로 확보
   - 임베딩은 모델에 종속되고 인덱스 포맷은 제품에 종속
   - 원본 벡터를 오브젝트 스토리지에 두면 이전은 재색인
5. 공개 벤치마크는 참고, 결정은 내 측정
   - 내 데이터와 내 질의로 recall@k·지연·메모리·비용을 같은 조건에서 비교

## 퀴즈

<Quiz items={[
  {ask: '청크 20만 개를 pgvector로 서비스 중입니다. 질의 지연이 목표 안이고 메모리에도 여유가 있습니다. 전용 벡터 DB로 옮겨야 할 이유가 있습니까?', opts: ['없다. 신호(지연 초과·메모리 부족·필터 문제·테넌트 분리)가 없으면 옮길 이유가 약하다', '있다. 전용 DB가 항상 recall이 높다', '있다. Postgres는 벡터를 저장할 수 없다'], ans: 0, why: '20만 개 × 1024차원 FP32는 약 819MB이고 전수 비교도 보통 충분합니다. 지연·메모리·필터 문제 같은 신호가 없으면 시스템만 늘어납니다.'},
  {ask: 'DB를 바꾸려는데 원본 벡터를 오브젝트 스토리지에 Parquet으로 보관해 두었습니다. 같은 임베딩 모델을 유지한다면 이전에 필요한 작업은 무엇입니까?', opts: ['모든 청크를 새 모델로 다시 임베딩', '보관한 벡터로 새 저장소에 인덱스를 다시 만들고 질의 결과를 비교', '기존 DB의 인덱스 파일을 새 DB에 복사'], ans: 1, why: '벡터 값은 그대로이므로 재임베딩은 필요 없습니다. 인덱스 포맷은 제품마다 달라 복사할 수 없으니 새 저장소에서 인덱스를 다시 만드는 재색인으로 이전합니다.'},
]} />

## 영상으로 보기

- [벡터 DB, 꼭 필요할까? 클로드 코드는 왜 grep을 쓸까](https://www.youtube.com/watch?v=Hor72QTVlzA): 단테, 약 21분
- [Are Vector Databases Still Needed? RAG, AI Agents & Search](https://www.youtube.com/watch?v=rXFV1ivDe6c): IBM Technology, 약 10분, 영어
- [Vector Databases Explained for System Design Interviews](https://www.youtube.com/watch?v=Fq73E8DQprc): Hello Interview, 약 25분, 영어

<details>
<summary>더 깊이: 제품별 설정 이름과 참고한 공식 문서</summary>

**자주 쓰는 설정 이름(버전은 확인한 문서 기준)**

- pgvector: `hnsw.ef_search`(기본 40), `hnsw.iterative_scan`(`strict_order`·`relaxed_order`), `hnsw.max_scan_tuples`(기본 20,000)
- Elasticsearch: `index_options.type`(`bbq_hnsw` 등), `rescore_vector`의 `oversample`(1.0 초과 10.0 미만이면 oversampling, 0이면 rescoring 끔)
- MongoDB: 인덱스 정의 필드에 `quantization: "scalar"` 또는 `"binary"`. 변경하면 인덱스가 재빌드됨
- Qdrant: `shard_number`, `replication_factor`, `write_consistency_factor`, 쓰기 `ordering`
- Weaviate: `rescoreLimit`, hybrid의 `alpha`와 fusion 방식
- Redis: `HNSW`의 `M`(기본 16), `EF_CONSTRUCTION`(기본 200), `EF_RUNTIME`(기본 10), `COMPRESSION SQ8`
- LanceDB: 인덱스 빌드 때 정한 metric이 쿼리 metric과 다르면 인덱스를 쓰지 못함

**버전별로 달라질 수 있는 점**

Qdrant의 resharding은 문서 기준 Cloud 전용이고(v1.13.0), 자체 설치에서는 새 컬렉션을 만들어야 합니다. Weaviate의 HFresh는 v1.36에서 추가됐고, Relative Score Fusion은 v1.24부터 기본입니다. Redis의 HNSW `COMPRESSION`은 8.12 이후이고 SVS-VAMANA는 8.2 이후입니다. Milvus의 Tiered Storage는 2.6.4 이후입니다. 제품 문서는 자주 바뀌므로 도입 전에 최신 문서를 다시 확인합니다.

**참고한 공식 문서**

- https://github.com/pgvector/pgvector
- https://github.com/timescale/pgvectorscale
- https://github.com/tensorchord/VectorChord
- https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/dense-vector
- https://www.elastic.co/docs/solutions/search/hybrid-search
- https://www.elastic.co/blog/elasticsearch-is-open-source-again
- https://github.com/opensearch-project/OpenSearch
- https://www.mongodb.com/docs/atlas/atlas-vector-search/vector-search-overview/
- https://www.mongodb.com/docs/vector-search/about/vector-quantization.md
- https://redis.io/docs/latest/develop/ai/search-and-query/vectors/
- https://github.com/redis/redis
- https://milvus.io/docs/architecture_overview.md
- https://milvus.io/docs/mmap.md
- https://milvus.io/docs/index-explained.md
- https://milvus.io/docs/consistency.md
- https://github.com/milvus-io/milvus
- https://qdrant.tech/documentation/guides/quantization/
- https://qdrant.tech/documentation/scaling/distributed_deployment/
- https://qdrant.tech/documentation/scaling/consistency-guarantees/
- https://qdrant.tech/documentation/concepts/hybrid-queries/
- https://qdrant.tech/documentation/concepts/filtering/
- https://github.com/qdrant/qdrant
- https://docs.weaviate.io/weaviate/concepts/vector-index
- https://docs.weaviate.io/weaviate/concepts/vector-quantization
- https://docs.weaviate.io/weaviate/concepts/replication-architecture/consistency
- https://docs.weaviate.io/weaviate/search/hybrid
- https://github.com/weaviate/weaviate
- https://docs.pinecone.io/guides/get-started/database-architecture
- https://docs.pinecone.io/guides/get-started/overview
- https://docs.pinecone.io/guides/index-data/indexing-overview
- https://docs.vespa.ai/en/learn/overview.html
- https://docs.vespa.ai/en/querying/nearest-neighbor-search.html
- https://github.com/vespa-engine/vespa
- https://turbopuffer.com/docs
- https://turbopuffer.com/docs/architecture
- https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-vectors.html
- https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-vectors-limitations.html
- https://github.com/facebookresearch/faiss
- https://github.com/nmslib/hnswlib
- https://github.com/google-research/google-research/tree/master/scann
- https://docs.trychroma.com/docs/overview/introduction
- https://github.com/lancedb/lancedb
- https://docs.lancedb.com/indexing/
- https://duckdb.org/docs/2.0/core_extensions/vss.html
- https://github.com/erikbern/ann-benchmarks
- https://github.com/zilliztech/VectorDBBench

</details>
