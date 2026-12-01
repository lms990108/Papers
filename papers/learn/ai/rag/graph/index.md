---
title: 그래프 RAG (graph RAG)
sidebar_position: 0
---

문서 조각 하나에 답이 있는 질문은 [기본 RAG](../index.md)로 풀립니다. "김민수가 이끄는 팀이 관리하는 규정은?"처럼 여러 조각을 관계로 이어야 답이 나오는 질문, 또는 코퍼스 전체를 묻는 질문에는 그래프가 필요합니다. 이 묶음은 그래프를 만들고 질의하는 과정을 순서대로 다룹니다.

```text
개념(지식 그래프) → 만들기(자동 구축) → 검색에 쓰기(GraphRAG) → 질의하기(Text-to-Cypher)
```

| 단계 | 페이지 | 다루는 것 |
| --- | --- | --- |
| 1 | [지식 그래프와 온톨로지](./knowledge-graph.md) | 개체와 관계를 세 쌍으로 적는 법, 스키마 |
| 2 | [그래프 자동 구축](./graph-construction.md) | LLM 추출, entity resolution, 품질 점검, 도구 비교(LightRAG, Graphiti 등) |
| 3 | [GraphRAG](./graph-rag.md) | 커뮤니티 요약과 검색, 색인 비용 |
| 4 | [Text-to-Cypher](./text-to-cypher.md) | 자연어를 그래프 질의로 바꾸기, 실패 사례, 읽기 전용 권한 |

처음이라면 1번부터 순서대로 읽습니다. 이미 그래프 DB가 있다면 4번부터, 그래프를 새로 만들어야 한다면 2번부터 봅니다. 그래프 DB를 포함한 저장소 운영은 [RAG 운영](../operations/index.md)에, 그래프 RAG의 평가는 [RAG 평가](../../evaluation/rag-evaluation.md)와 [그래프 자동 구축의 품질 점검](./graph-construction.md#품질-점검)에 있습니다.
