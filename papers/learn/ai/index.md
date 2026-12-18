---
title: AI
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

<Term>에이전트</Term>와 <Term>LLM</Term>을 만들 때 나오는 개념을 주제별로 모았습니다. 값을 직접 고르는 실무 개념과 배경 지식이 섞여 있습니다. 아래 순서대로 앞 섹션이 뒤 섹션의 바탕이 되니, 처음이라면 머신러닝부터 읽습니다. <Term>RAG</Term>나 에이전트가 목적이면 맨 아래의 학습 pipeline을 따라갑니다.

- [머신러닝](./machine-learning/): 데이터로 <Term>파라미터</Term>를 정하는 방법의 기초입니다.
- [딥러닝](./deep-learning/): <Term>신경망</Term>과 학습 절차, 이미지를 다루는 모델, <Term>멀티모달</Term>, 이미지 생성입니다. 신경망 기초까지 읽고 자연어처리로 넘어가도 됩니다.
- [자연어처리](./nlp/): 글을 <Term>token</Term>으로 바꾸는 일부터 LLM의 내부 구조까지입니다.
- [추론·서빙](./inference/): 모델이 token을 만들 때 시간과 메모리가 어디에 드는지, 그 비용을 줄이는 방법입니다. <Term>prefill</Term>과 <Term>decode</Term>, <Term k="KV cache">KV 캐시</Term>와 <Term k="prompt caching">프롬프트 캐싱</Term>, 서빙, <Term k="quantization">양자화</Term>, <Term>MoE</Term>를 다룹니다.
- [RAG](./rag/): LLM이 모르는 문서를 찾아 붙여 답하게 하는 방법입니다. 기본 흐름, 그래프 RAG, <Term>벡터 DB</Term> 운영의 세 묶음입니다.
- [에이전트](./agent/): 도구 호출 루프, <Term>구조화 출력</Term>, <Term k="workflow">워크플로</Term>(<Term>LangGraph</Term>), 보안, 메모리·캐시 같은 주변 부품입니다.
- [평가](./evaluation/): 생성 평가(<Term>pass@k</Term>), 검색 지표, RAG 평가(<Term>RAGAS</Term>), <Term>LLM 심판</Term>, 에이전트 평가, <Term>벤치마크</Term> 읽는 법입니다. 만든 시스템이 잘 되는지 재는 방법을 모았습니다.

## 학습 pipeline

### 1단계: 기초

- [토큰화](./nlp/tokenization.md): token 수, 비용, <Term>context window</Term>
- [LLM](./nlp/llm.md): <Term>다음 token</Term>을 이어 쓰는 구조
- [소프트맥스](./machine-learning/softmax.md): 점수에서 확률로, <Term>temperature</Term>
- [포스트 트레이닝](./nlp/post-training.md): 지시를 따르는 모델이 되는 과정
- [파인튜닝](./nlp/fine-tuning.md): 말투와 형식을 가중치에 새기는 후속 학습, LoRA

### 2단계: 검색

- [임베딩](./nlp/embedding.md): 글을 벡터로
- [코사인 유사도](./nlp/cosine-similarity.md): 벡터 사이의 거리
- [TF-IDF](./nlp/tf-idf.md): 키워드 검색(<Term>BM25</Term>)의 바탕

### 3단계: RAG

- [RAG 개요](./rag/): 전체 파이프라인과 단계별 설정
- [청킹](./rag/chunking.md): 문서를 자르는 크기와 경계
- [검색](./rag/retrieval.md): <Term>임베딩</Term> 모델, <Term>top-k</Term>, 키워드 검색 병행
- [그라운딩](./rag/grounding.md): 찾은 조각을 <Term>prompt</Term>에 붙이는 방법
- [벡터 인덱스](./rag/vector-index.md): 검색 속도와 메모리

### 4단계: 에이전트

- [에이전트 루프](./agent/agents-and-tools.md): 도구 호출 루프
- [컨텍스트 엔지니어링](./agent/context-engineering.md): <Term>context</Term>에 넣고 뺄 것을 설계, <Term k="compaction (context)">compaction</Term>, 캐시
- [도구 호출](./agent/tool-calling.md): 호출 규격, 도구 정의, 오류 처리
- [MCP](./agent/mcp.md): 도구를 표준 규격으로 붙이는 구조와 보안
- [구조화 출력](./agent/structured-output.md): tool call 인자와 JSON이 깨지지 않게 <Term>schema</Term>를 강제
- [에이전트 워크플로](./agent/agent-workflows.md): 분기, 재시도, 중단 후 재개를 상태 그래프로
- [멀티 에이전트](./agent/multi-agent.md): 역할 분담 패턴과 token 비용
- [에이전트 보안](./agent/agent-security.md): <Term>prompt injection</Term>, 도구 권한, 메모리 오염
- [추론 모델](./inference/reasoning-models.md): 오래 생각하는 모델, 정확도와 token의 교환

### 5단계: 운영

- [프리필과 디코드](./inference/prefill-decode.md): 지연이 생기는 두 구간
- [KV 캐시](./inference/kv-cache.md): 저장되는 값, 크기 계산, 줄이는 방법
- [프롬프트 캐싱](./inference/prompt-caching.md): 같은 앞부분을 다시 계산하지 않는 법, 적중률과 비용 계산
- [KV 캐시 확장](./inference/kv-cache-offload.md): CPU·디스크로 내리기, prefill/decode 분리, 캐시 기반 라우팅
- [컨티뉴어스 배칭](./inference/serving.md): <Term>처리량</Term>을 높이는 서빙
- [효율적 추론](./inference/efficient-inference.md): quantization, <Term>distillation</Term>, <Term>speculative decoding</Term>
- [평가](./evaluation/): 지표를 고르는 법, 점수 읽는 법, 시험 문제 오염
- [RAG 평가](./evaluation/rag-evaluation.md), [에이전트 평가](./evaluation/agent-evaluation.md): 검색과 생성 중 어디가 틀렸는지, 에이전트의 경로 채점

### 6단계: 벡터 DB 운영

- [용량 산정](./rag/operations/capacity-planning.md): 벡터 N개의 메모리와 디스크 계산
- [양자화 실무](./rag/operations/quantization.md): 비트를 낮출 때 줄어드는 것과 잃는 recall
- [Elasticsearch](./rag/operations/elasticsearch.md), [Milvus](./rag/operations/milvus.md): 디스크와 메모리가 커지는 이유
- [벡터 DB 고르기](./rag/operations/vector-db-comparison.md): 병목별 선택 기준
- [색인 파이프라인](./rag/operations/ingestion-pipeline.md): 대용량 적재, <Term>증분 갱신</Term>, <Term>재색인</Term>
- [에이전트 스택](./agent/agent-stack.md): 메모리, 캐시, 파서, 관측 같은 나머지 부품
- [RAG 운영](./rag/operations/): 이 묶음의 전체 지도

### 7단계: 고도화

- [고급 RAG](./rag/advanced-rag.md): <Term>hybrid search</Term>, <Term>reranking</Term>, 검색 반복
- [임베딩 품질](./rag/embedding-quality/): 검색이 놓치는 질문 찾기, 내 데이터로 품질 재기, 점수 임계값, 입력 다듬기, 한국어, 파인튜닝, 모델 교체
- [그래프 RAG](./rag/graph/): <Term>지식 그래프</Term>, 자동 구축, <Term>GraphRAG</Term>, <Term>Text-to-Cypher</Term>. 문서 사이의 관계를 묻는 질문
- [온톨로지 설계](./rag/graph/ontology-design.md): 클래스와 관계, 제약, 스키마를 키우는 법
- [엔티티·관계 추출](./rag/graph/entity-extraction.md): 개체와 관계를 뽑는 방법과 도구
- [MoE](./inference/moe.md), [병렬화](./inference/parallel.md): 모델을 직접 호스팅할 때
