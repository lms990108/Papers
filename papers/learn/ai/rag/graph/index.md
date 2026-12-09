---
title: 그래프 RAG (graph RAG)
sidebar_position: 0
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

문서 조각 하나에 답이 있는 질문은 [기본 RAG](../index.md)로 풀립니다. "김민수가 이끄는 팀이 관리하는 규정은?"처럼 여러 조각을 관계로 이어야 답이 나오는 질문, 또는 문서 모음 전체를 묻는 질문에는 그래프가 필요합니다. 이 묶음은 그래프를 만들고 질의하는 과정을 순서대로 다룹니다.

```text
개념(지식 그래프) → 설계(온톨로지) → 뽑기(엔티티·관계 추출) → 만들기(자동 구축) → 검색에 쓰기(GraphRAG) → 질의하기(Text-to-Cypher)
```

| 단계 | 페이지 | 다루는 것 |
| --- | --- | --- |
| 1 | [지식 그래프와 온톨로지](./knowledge-graph.md) | <Term>벡터 검색</Term>이 못 푸는 질문, 개체와 관계를 세 쌍으로 적는 법, <Term>온톨로지</Term>(개체와 관계의 종류를 정한 약속) |
| 2 | [온톨로지 설계](./ontology-design.md) | 답해야 할 질문에서 클래스와 관계 정하기, 제약, 기존 어휘 재사용, 스키마를 키우는 법 |
| 3 | [엔티티·관계 추출](./entity-extraction.md) | 사전, 학습 모델, <Term>LLM</Term> 중 무엇으로 뽑을지, <Term>coreference</Term>와 <Term k="entity linking">linking</Term>, 한국어 사정, 도구 지도 |
| 4 | [그래프 자동 구축](./graph-construction.md) | LLM 추출 파이프라인, <Term>entity resolution</Term>(같은 개체의 다른 이름 합치기), 품질 점검, 도구 비교(LightRAG, Graphiti 등) |
| 5 | [GraphRAG](./graph-rag.md) | <Term>커뮤니티</Term>(촘촘히 이어진 노드 묶음) 요약과 검색, 색인 비용 |
| 6 | [Text-to-Cypher](./text-to-cypher.md) | 자연어를 그래프 질의(<Term>Cypher</Term>, 그래프 DB의 질의 언어)로 바꾸기, 실패 사례, 읽기 전용 권한 |

처음이라면 1번부터 순서대로 읽습니다. 이미 그래프 DB가 있다면 6번부터, 그래프를 새로 만들어야 한다면 2번부터 봅니다. 뽑는 방법만 궁금하면 3번입니다. <Term>벡터</Term> 저장소의 운영은 [RAG 운영](../operations/index.md)에, 그래프 DB 선택은 [에이전트 스택](../../agent/agent-stack.md)에 있습니다. 평가는 그래프 구축 결과를 [품질 점검](./graph-construction.md#품질-점검)에서, 질의 변환을 [Text-to-Cypher의 평가](./text-to-cypher.md#평가)에서, 검색과 생성의 채점을 [RAG 평가](../../evaluation/rag-evaluation.md)에서 다룹니다.
