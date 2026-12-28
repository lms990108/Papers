---
title: Elasticsearch
sidebar_position: 0
---

RAG 검색에서 키워드 검색과 벡터 검색을 한 곳에서 처리할 때 가장 많이 쓰는 검색 엔진이 Elasticsearch입니다. 이 묶음은 ES를 검색 API처럼 부르는 단계를 넘어 클러스터 안에서 무슨 일이 일어나는지와 운영할 때 무엇을 정해야 하는지를 다룹니다. 예제는 사내 문서 20만 건을 청크 100만 개로 나눠 `docs` 인덱스에 넣고 BM25와 kNN을 함께 쓰는 검색 시스템입니다.

벡터 때문에 디스크와 RAM이 커지는 이유, `dense_vector` 설정, OpenSearch와의 차이는 AI 섹션의 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)에 있습니다. 이 묶음은 그 밖의 ES 전반을 맡습니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 노드, shard, replica가 무엇이고 요청 하나가 어디를 거치는지 모르겠다 | [클러스터 구조](./architecture.md) |
| "연차휴가"로 찾으면 나오는데 "연차"로는 안 나온다, 필드가 수천 개로 늘었다 | [매핑과 분석기](./mapping-analyzer.md) |
| 필터를 걸면 점수가 이상해진다, 10,000번째 결과 뒤로 페이지를 못 넘긴다 | [검색 쿼리](./query-dsl.md) |
| 원하는 문서가 3위 밖으로 밀린다, boost를 어디까지 올려야 할지 모르겠다 | [점수와 랭킹 튜닝](./relevance-tuning.md) |
| bulk 색인이 느리거나 일부만 실패한다, 매핑을 바꿔야 하는데 서비스를 멈출 수 없다 | [색인 운영](./indexing-ops.md) |
| shard를 몇 개로 나눌지 모르겠다, 클러스터가 yellow에서 안 돌아온다 | [샤드 설계와 클러스터 운영](./shard-cluster-ops.md) |
| 질의 로그 인덱스가 끝없이 쌓인다, 인덱스를 실수로 지웠다 | [ILM과 스냅샷](./lifecycle-snapshot.md) |
| ES를 쿠버네티스에 올리고 싶다 | [쿠버네티스에서 운영하기](./eck.md) |
| 클러스터가 red다, 검색이 갑자기 느려졌다, 색인 요청이 429로 거절된다 | [장애 대응](./es-troubleshooting.md) |

## 읽는 순서

1. 구조: [클러스터 구조](./architecture.md) → [매핑과 분석기](./mapping-analyzer.md)
2. 검색: [검색 쿼리](./query-dsl.md) → [점수와 랭킹 튜닝](./relevance-tuning.md)
3. 운영: [색인 운영](./indexing-ops.md) → [샤드 설계와 클러스터 운영](./shard-cluster-ops.md) → [ILM과 스냅샷](./lifecycle-snapshot.md)
4. 배포와 장애: [쿠버네티스에서 운영하기](./eck.md) → [장애 대응](./es-troubleshooting.md)

자주 보내는 요청과 복사해서 쓰는 쿼리는 [Elasticsearch 실무](../practice/elasticsearch/)에 있습니다. 쿠버네티스 페이지는 [StatefulSet](../workloads/daemonset-statefulset.md)과 [CRD](../workloads/api-and-crd.md)를 안다고 보고 씁니다. 검색 품질을 숫자로 재는 법은 [검색 지표](../../ai/evaluation/retrieval-metrics.md)에 있습니다.
