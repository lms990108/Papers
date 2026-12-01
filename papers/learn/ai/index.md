---
title: AI
---

에이전트와 LLM을 만들 때 마주치는 개념을 주제별로 모았습니다. 값을 직접 고르는 실무 개념과 배경 지식이 섞여 있습니다. 아래 순서대로 앞 섹션이 뒤 섹션의 바탕이 되니, 처음이라면 머신러닝부터 읽습니다. RAG나 에이전트가 목적이면 맨 아래의 학습 pipeline을 따라갑니다.

- [머신러닝](./machine-learning/): 데이터로 파라미터를 정하는 방법의 기초입니다.
- [딥러닝](./deep-learning/): 신경망과 학습 절차, 그리고 서빙입니다. 앞쪽 신경망 기초까지 읽고 자연어처리로 넘어가도 됩니다. 뒤쪽의 서빙과 병렬화는 뒤 섹션에서 링크로 이어집니다.
- [자연어처리](./nlp/): 글을 token으로 바꾸는 일부터 LLM이 token을 만드는 과정까지입니다.
- [RAG](./rag/): LLM이 모르는 문서를 찾아 붙여 답하게 하는 방법입니다.
- [RAG·에이전트 인프라](./infra/): 벡터가 수천만 개가 될 때 메모리와 디스크를 계산하고, 양자화와 벡터 DB를 고르고, 색인 파이프라인을 운영하는 방법입니다.
- [평가](./evaluation/): 검색 지표, RAG 평가(RAGAS), LLM 심판, 에이전트 평가, 벤치마크 읽는 법입니다. 만든 시스템이 잘 되는지 재는 방법을 모았습니다.
- [최신 동향](./trends/): 추론 모델, MoE, 에이전트, 효율적 추론처럼 빠르게 바뀌는 쪽입니다. 앞 섹션을 읽은 뒤 봅니다.

## 학습 pipeline

### 1단계: 기초

- [토큰화](./nlp/tokenization.md): token 수, 비용, context window
- [LLM](./nlp/llm.md): 다음 token을 이어 쓰는 구조
- [소프트맥스](./machine-learning/softmax.md): 점수에서 확률로, temperature
- [포스트 트레이닝](./nlp/post-training.md): 지시를 따르는 모델이 되는 과정

### 2단계: 검색

- [임베딩](./nlp/embedding.md): 글을 벡터로
- [코사인 유사도](./nlp/cosine-similarity.md): 벡터 사이의 거리
- [TF-IDF](./nlp/tf-idf.md): 키워드 검색(BM25)의 바탕

### 3단계: RAG

- [RAG 개요](./rag/): 전체 파이프라인과 단계별 설정
- [청킹](./rag/chunking.md): 문서를 자르는 크기와 경계
- [검색](./rag/retrieval.md): 임베딩 모델, top-k, 키워드 검색 병행
- [그라운딩](./rag/grounding.md): 찾은 조각을 prompt에 붙이는 방법
- [벡터 인덱스](./rag/vector-index.md): 검색 속도와 메모리

### 4단계: 에이전트

- [에이전트와 도구](./trends/agents-and-tools.md): 도구 호출 루프, MCP, context engineering
- [에이전트 보안](./trends/agent-security.md): prompt injection, 도구 권한, 메모리 오염
- [추론 모델](./trends/reasoning-models.md): 오래 생각하는 모델, 정확도와 token의 교환

### 5단계: 운영

- [프리필과 디코드](./nlp/prefill-decode.md): 지연이 생기는 두 구간
- [KV 캐시](./nlp/kv-cache.md): 긴 prompt의 반복 비용과 메모리
- [컨티뉴어스 배칭](./deep-learning/serving.md): 처리량을 높이는 서빙
- [효율적 추론](./trends/efficient-inference.md): quantization, distillation, speculative decoding
- [평가](./evaluation/): 지표를 고르는 법, 점수 읽는 법, 시험 문제 오염

### 6단계: 인프라

- [용량 산정](./infra/capacity-planning.md): 벡터 N개의 메모리와 디스크 계산
- [양자화 실무](./infra/quantization.md): 비트를 낮출 때 줄어드는 것과 잃는 recall
- [Elasticsearch](./infra/elasticsearch.md), [Milvus](./infra/milvus.md): 디스크와 메모리가 커지는 이유
- [벡터 DB 고르기](./infra/vector-db-comparison.md): 병목별 선택 기준
- [색인 파이프라인](./infra/ingestion-pipeline.md): 대용량 적재, 증분 갱신, 재색인
- [에이전트 스택](./infra/agent-stack.md): 메모리, 캐시, 파서, 관측 같은 나머지 부품

### 7단계: 고도화

- [고급 RAG](./rag/advanced-rag.md): hybrid search, reranking, 검색 반복
- [지식 그래프](./rag/knowledge-graph.md), [GraphRAG](./rag/graph-rag.md): 문서 사이의 관계를 묻는 질문
- [MoE](./trends/moe.md), [병렬화](./deep-learning/parallel.md): 모델을 직접 호스팅할 때
