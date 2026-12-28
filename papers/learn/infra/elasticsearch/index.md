---
title: Elasticsearch
sidebar_position: 0
---

RAG 검색에서 키워드 검색과 벡터 검색을 한 곳에서 처리할 때 가장 많이 쓰는 검색 엔진이 Elasticsearch입니다. 이 묶음은 글을 어떻게 찾고 순서를 매기는지에서 시작해, 검색을 만들고 고치는 법, 여러 서버로 운영하는 법까지 다룹니다. 기초 개념은 게시글 네 건으로 따라가고, 그 뒤로는 사내 문서 20만 건을 청크 100만 개로 나눠 `docs` 인덱스에 넣고 BM25와 kNN을 함께 쓰는 검색 시스템을 예로 씁니다.

벡터 때문에 디스크와 RAM이 커지는 이유, `dense_vector` 설정, OpenSearch와의 차이는 AI 섹션의 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md)에 있습니다. 이 묶음은 그 밖의 ES 전반을 맡습니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| ES에 무엇을 어떤 모양으로 넣는지, DB와 무엇이 다른지 모르겠다 | [문서와 인덱스](./documents.md) |
| `LIKE` 검색이 느리다, 본문에 있는 말인데 검색이 안 된다 | [역색인](./inverted-index.md) |
| 검색 결과가 왜 이 순서인지, `_score`가 무슨 뜻인지 모르겠다 | [BM25 점수](./bm25.md) |
| 인덱스가 디스크에 어떻게 저장되는지 모르겠다 | [저장 구조](./segments.md) |
| segment가 나뉘어 있는데 검색은 어떻게 한 번에 되는지 모르겠다 | [segment별 검색](./segment-search.md) |
| 넣은 문서가 바로 안 나온다, 지웠는데 디스크가 그대로다 | [refresh와 merge](./refresh-merge.md) |
| "연차휴가"로 찾으면 나오는데 "연차"로는 안 나온다, 필드가 수천 개로 늘었다 | [매핑과 분석기](./mapping-analyzer.md) |
| 필터를 걸면 점수가 이상해진다, 10,000번째 결과 뒤로 페이지를 못 넘긴다 | [검색 쿼리](./query-dsl.md) |
| 원하는 문서가 3위 밖으로 밀린다, boost를 어디까지 올려야 할지 모르겠다 | [점수와 랭킹 튜닝](./relevance-tuning.md) |
| 노드, shard, replica가 무엇이고 요청 하나가 어디를 거치는지 모르겠다 | [클러스터 구조](./architecture.md) |
| bulk 색인이 느리거나 일부만 실패한다, 매핑을 바꿔야 하는데 서비스를 멈출 수 없다 | [색인 운영](./indexing-ops.md) |
| shard를 몇 개로 나눌지 모르겠다, 클러스터가 yellow에서 안 돌아온다 | [샤드 설계와 클러스터 운영](./shard-cluster-ops.md) |
| 질의 로그 인덱스가 끝없이 쌓인다, 인덱스를 실수로 지웠다 | [ILM과 스냅샷](./lifecycle-snapshot.md) |
| ES를 쿠버네티스에 올리고 싶다 | [쿠버네티스에서 운영하기](./eck.md) |
| 클러스터가 red다, 검색이 갑자기 느려졌다, 색인 요청이 429로 거절된다 | [장애 대응](./es-troubleshooting.md) |

## 읽는 순서

1. 기초 개념: [문서와 인덱스](./documents.md) → [역색인](./inverted-index.md) → [BM25 점수](./bm25.md) → [저장 구조](./segments.md) → [segment별 검색](./segment-search.md) → [refresh와 merge](./refresh-merge.md)
2. 검색 만들기: [매핑과 분석기](./mapping-analyzer.md) → [검색 쿼리](./query-dsl.md) → [점수와 랭킹 튜닝](./relevance-tuning.md)
3. 클러스터와 운영: [클러스터 구조](./architecture.md) → [색인 운영](./indexing-ops.md) → [샤드 설계와 클러스터 운영](./shard-cluster-ops.md) → [ILM과 스냅샷](./lifecycle-snapshot.md)
4. 배포와 장애: [쿠버네티스에서 운영하기](./eck.md) → [장애 대응](./es-troubleshooting.md)

검색 기능을 만드는 것이 목적이라면 2번까지 읽으면 됩니다. 3번부터는 ES 서버를 직접 운영할 때 필요합니다.

자주 보내는 요청과 복사해서 쓰는 쿼리는 [Elasticsearch 실무](../practice/elasticsearch/)에 있습니다. 쿠버네티스 페이지는 [StatefulSet](../workloads/daemonset-statefulset.md)과 [CRD](../workloads/api-and-crd.md)를 안다고 보고 씁니다. 검색 품질을 숫자로 재는 법은 [검색 지표](../../ai/evaluation/retrieval-metrics.md)에 있습니다.
