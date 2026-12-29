---
title: 벡터 DB
sidebar_position: 0
mdx:
  format: mdx
---

import ChunkInThreeDbs from '@site/src/components/viz/infra/vdb/ChunkInThreeDbs';
import Term from '@site/src/components/Term';

벡터 DB는 <Term>임베딩</Term> 벡터를 저장해 두고, 질문 벡터와 가까운 것을 빨리 찾아 주는 데이터베이스입니다. 사내 문서를 <Term>청크</Term>로 잘라 벡터로 바꿔 넣어 두면 "휴가 며칠 전에 내야 해?"라는 질문으로 "연차는 3일 전에 신청한다"는 문장을 찾을 수 있습니다.

이 묶음은 벡터 DB를 직접 띄우고 데이터를 넣고 운영하는 일을 다룹니다. 가까운 벡터를 어떻게 빨리 찾는지, 메모리가 얼마나 드는지는 RAG 쪽 글에 있어 아래에 연결해 두었습니다.

## 무엇을 저장하나

벡터만으로는 쓸 수 없습니다. 찾은 뒤 화면에 보여 줄 본문, 원본 문서 번호, "인사팀 문서만"처럼 거를 때 쓸 값이 함께 있어야 합니다. 제품마다 이 묶음을 담는 틀이 다릅니다.

<ChunkInThreeDbs />

| 하는 일 | pgvector | Qdrant | Milvus |
| --- | --- | --- | --- |
| 데이터를 모아 두는 곳 | 테이블 | collection | collection |
| 한 건 | 행 | point | entity |
| 벡터 옆의 값 | 열 | payload(JSON) | 필드. 정하지 않은 값은 dynamic field |
| 틀을 미리 정하나 | 정한다 | 벡터 크기와 거리만 정한다 | 정한다 |
| 쓰는 말 | SQL | REST, gRPC, SDK | SDK, REST |

## 무엇을 고를까

처음에는 이미 운영하는 DB부터 봅니다. 시스템이 하나 늘면 백업, 인증, 모니터링, 버전 관리도 하나씩 늘어나기 때문입니다.

| 지금 상황 | 먼저 볼 것 | 이유 |
| --- | --- | --- |
| PostgreSQL을 쓰고 있고 청크가 수백만 개 이하 | [pgvector](./pgvector.md) | 확장 하나로 끝나고 권한·문서 테이블과 바로 조인 |
| 검색을 Elasticsearch로 하고 있음 | [Elasticsearch](../elasticsearch/index.md)의 `dense_vector` | 키워드 검색과 벡터 검색을 한 요청에서 합침 |
| 전용 DB가 필요하지만 운영 인력이 적음 | [Qdrant](./qdrant.md) | 컨테이너 하나로 시작하고 딸린 구성요소가 없음 |
| 벡터가 수억 개 이상이거나 검색·색인 노드를 따로 늘려야 함 | [Milvus](./milvus.md) | 역할별로 노드를 나눠 확장 |
| 노트북에서 시험 | Milvus Lite, Qdrant 로컬 모드 | 서버 없이 Python 안에서 실행 |

개수는 대략적인 출발점입니다. 차원 수, 필터, 초당 요청 수에 따라 달라지므로 실제 데이터로 재 보고 정합니다. 제품을 더 넓게 비교한 표는 [벡터 DB 선택](../../ai/rag/operations/vector-db-comparison.md)에 있습니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 이미 있는 PostgreSQL에 벡터 검색을 붙이고 싶다 | [pgvector](./pgvector.md) |
| 인덱스를 만들었는데 쿼리가 인덱스를 타지 않는다 | [pgvector](./pgvector.md) |
| 벡터 DB를 가볍게 띄워 필터가 있는 검색을 만들고 싶다 | [Qdrant](./qdrant.md) |
| 데이터를 넣었는데 검색에 바로 안 나온다 | [Qdrant](./qdrant.md), [Milvus](./milvus.md) |
| etcd, MinIO가 왜 같이 뜨는지 모르겠다 | [Milvus](./milvus.md) |
| 메모리가 모자라 컬렉션을 올리지 못한다 | [Milvus](./milvus.md), [용량 산정](../../ai/rag/operations/capacity-planning.md) |

## 함께 읽을 글

- 원리: [벡터 인덱스](../../ai/rag/vector-index.md), [ANN 알고리즘](../../ai/rag/operations/ann-algorithms.md), [코사인 유사도](../../ai/nlp/cosine-similarity.md)
- 크기와 비용: [용량 산정](../../ai/rag/operations/capacity-planning.md), [양자화 실무](../../ai/rag/operations/quantization.md)
- 검색 만들기: [필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md), [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)
- 제품 내부: [Milvus 구조와 메모리](../../ai/rag/operations/milvus.md), [Elasticsearch의 벡터 검색](../../ai/rag/operations/elasticsearch.md)

## 어느 제품을 쓰든 지킬 것

1. **원본 텍스트와 벡터를 벡터 DB 밖에도 둡니다.** 인덱스 형식이 제품마다 달라 옮기려면 다시 넣어야 합니다. [Parquet](../parquet.md) 파일로 남겨 두면 임베딩을 다시 만들지 않아도 됩니다.
2. **임베딩 모델 이름과 차원을 함께 적어 둡니다.** 모델이 다르면 벡터끼리 비교할 수 없습니다. 모델을 바꿀 때는 새 collection에 전부 다시 넣고 한 번에 전환합니다.
3. **id는 직접 정합니다.** 문서 번호와 청크 순서로 id를 만들면 같은 데이터를 두 번 넣어도 덮어쓰기가 됩니다.
4. **인증 없이 외부에 열지 않습니다.** Qdrant와 Milvus는 기본 설정에서 인증이 꺼져 있습니다.
