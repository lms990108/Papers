---
title: RAG 운영 (vector DB operations)
sidebar_position: 0
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

<Term>RAG</Term>는 모델 바깥의 저장소와 파이프라인 위에서 돌아갑니다. <Term>청크</Term> 수천 개일 때는 어떤 저장소를 써도 되지만, 수천만~수억 개가 되면 메모리가 모자라거나 디스크가 차고, 색인을 다시 만드는 데 며칠이 걸립니다. 이 섹션은 그 단계에서 생기는 문제를 "얼마나 먹는가, 왜 먹는가, 어떻게 줄이는가, 대가는 무엇인가"로 풀어 모았습니다.

<Term>임베딩</Term> 검색의 개념은 [검색](../retrieval.md)과 [벡터 인덱스](../vector-index.md)에서, 키워드 검색에 쓰는 <Term>역색인</Term>("단어 → 그 단어가 든 문서 목록" 표)은 [Elasticsearch](./elasticsearch.md)에서 다룹니다. 여기서는 그 아래의 숫자와 설정을 봅니다. 매핑, 쿼리, shard 설계, 장애 대응 같은 ES 운영 전반은 Infra의 [Elasticsearch](../../../infra/elasticsearch/index.md) 묶음에 있습니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 벡터가 N개일 때 메모리와 디스크가 얼마나 필요한지 모르겠다 | [용량 산정](./capacity-planning.md) |
| 메모리가 모자라서 <Term k="quantization">양자화</Term>(벡터를 적은 비트로 저장) 비트를 낮춰야 한다 | [양자화 실무](./quantization.md) |
| 인덱스 종류(<Term>HNSW</Term>, <Term>IVF</Term>, <Term>DiskANN</Term>)를 규모에 맞게 고르고 싶다 | [ANN 알고리즘](./ann-algorithms.md) |
| <Term>Elasticsearch</Term>의 디스크가 예상보다 빨리 찬다 | [Elasticsearch](./elasticsearch.md) |
| <Term>Milvus</Term>의 메모리가 예상보다 많이 든다 | [Milvus](./milvus.md) |
| 어떤 <Term>벡터 DB</Term>를 써야 할지 모르겠다 | [벡터 DB 고르기](./vector-db-comparison.md) |
| 테넌트(고객사)·권한·날짜 필터를 걸면 검색이 이상하다, 키워드 검색도 함께 쓰고 싶다 | [필터·하이브리드 검색](./filtered-hybrid-search.md) |
| 문서 수천만 건을 색인해야 하고, 바뀐 문서도 반영해야 한다 | [색인 파이프라인](./ingestion-pipeline.md) |
| 임베딩 모델과 <Term>reranker</Term>(후보 순서를 다시 매기는 모델)를 어떻게 돌릴지 모르겠다 | [임베딩·리랭커 서빙](./embedding-reranker-serving.md) |

## 읽는 순서

1. [용량 산정](./capacity-planning.md): 모든 판단의 기준이 되는 계산
2. [ANN 알고리즘](./ann-algorithms.md)과 [양자화 실무](./quantization.md): 메모리와 검색 정확도(<Term k="인덱스 recall">recall</Term>)를 맞바꾸는 두 수단
3. [Elasticsearch](./elasticsearch.md)와 [Milvus](./milvus.md): 두 제품의 자원 사용 구조
4. [벡터 DB 고르기](./vector-db-comparison.md), [필터·하이브리드 검색](./filtered-hybrid-search.md): 선택과 운영
5. [색인 파이프라인](./ingestion-pipeline.md), [임베딩·리랭커 서빙](./embedding-reranker-serving.md): 데이터를 넣고 질의를 받는 쪽

벡터 DB가 아니라 <Term>에이전트</Term>에 필요한 부품(메모리, 캐시, 파서, 관측)이 궁금하면 [에이전트 스택](../../agent/agent-stack.md)을 봅니다.
