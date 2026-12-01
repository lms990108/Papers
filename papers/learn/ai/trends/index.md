---
title: 최신 동향 (timeline)
sidebar_position: 0
---

LLM과 에이전트 쪽은 몇 달 단위로 바뀝니다. 이 페이지는 이 사이트의 글이 다루는 사건을 시기별로 모았습니다. 글 자체는 주제별 섹션에 있고, 여기서는 "언제 무엇이 나왔나"를 보고 해당 글로 넘어갑니다. 날짜는 각 글에 적힌 것만 옮겼고 모델과 제품 이름은 예시입니다. 이름은 바뀌어도 글이 다루는 개념은 남습니다.

시간에 민감한 글은 이 섹션에 직접 있습니다. [추론 모델](./reasoning-models.md)은 모델 종류와 정책이 빨리 바뀌어서, 읽기 전에 날짜부터 확인합니다.

## 2026

**4분기 (10~12월)**

- 11월: DFly2 논문. speculative decoding에서 token을 먼저 제안하는 drafter가, 희소 어텐션 모델이 이미 골라 둔 위치만 읽게 한 방법입니다. → [drafter](../inference/speculative-drafters.md), [논문 리뷰](../../../paper/dfly2.md)

**3분기 (7~9월)**

- 7월: PyTorch 2.13이 `nn.LinearCrossEntropyLoss`를 추가했습니다. 큰 vocabulary에서 학습 메모리 최대치를 줄입니다. → [PyTorch의 새 개념](../inference/pytorch-new-concepts.md)

**2분기 (4~6월)**

- 4월 24일: DeepSeek이 V4 Preview를 발표했습니다. 공지는 attention에 "Token-wise compression + DSA"(DeepSeek Sparse Attention, 과거 token 중 일부만 골라 읽는 방식)를 쓰고 1M context를 기본으로 제공한다고 적었습니다. → [희소 어텐션](../inference/sparse-attention.md)

**1분기 (1~3월)**

- 3월: PyTorch 2.11이 FlexAttention에 FlashAttention-4 kernel backend(Hopper, Blackwell)를 넣었습니다. → [PyTorch의 새 개념](../inference/pytorch-new-concepts.md)

## 2025

**4분기 (10~12월)**

- 12월: DeepSeek-V3.2 논문이 DSA를 lightning indexer를 앞 부품으로 하는 두 부품 구조로 설명했습니다. → [희소 어텐션](../inference/sparse-attention.md)
- 12월: MCP(에이전트와 도구를 잇는 규격)가 Linux Foundation 산하 Agentic AI Foundation으로 이관됐습니다. → [에이전트와 도구](../agent/agents-and-tools.md)
- 11월: Anthropic이 브라우저 에이전트의 prompt injection 방어 결과를 공개했습니다. → [에이전트 보안](../agent/agent-security.md)
- 10월: PyTorch Monarch(스크립트 하나로 여러 GPU를 다루는 도구)가 공개됐습니다. → [PyTorch의 새 개념](../inference/pytorch-new-concepts.md)
- 9월 29일: DeepSeek이 DSA를 넣은 V3.2-Exp를 공개하고 API 가격을 내렸습니다. → [희소 어텐션](../inference/sparse-attention.md)

**2분기 (4~6월)**

- 6월: Simon Willison이 lethal trifecta(사적 데이터 접근, 신뢰할 수 없는 글, 외부 전송이 한 에이전트에 겹치는 위험)를 정리했습니다. A2A(에이전트끼리 작업을 주고받는 규격)가 Linux Foundation 프로젝트가 됐습니다. → [에이전트 보안](../agent/agent-security.md), [에이전트와 도구](../agent/agents-and-tools.md)
- 5월: PyTorch 블로그가 torchao float8과 FSDP2를 함께 쓴 float8 학습을 소개했습니다. → [PyTorch의 새 개념](../inference/pytorch-new-concepts.md)
- 4월: Google이 A2A를 발표했습니다. → [에이전트와 도구](../agent/agents-and-tools.md)

**1분기 (1~3월)**

- 2월: Claude 3.7 Sonnet 같은 hybrid reasoning 모델(한 모델이 일반 응답과 긴 생각을 모두 하는 모델)이 나왔습니다. → [추론 모델](./reasoning-models.md)
- 1월: DeepSeek-R1 논문이 검산 가능한 보상의 강화학습만으로 긴 추론이 생긴다는 것을 보였습니다. → [추론 모델](./reasoning-models.md)

## 2024

- 11월: Anthropic이 MCP(Model Context Protocol)를 공개했습니다. → [에이전트와 도구](../agent/agents-and-tools.md)

## 주제별로 보려면

시기가 아니라 주제로 찾을 때는 [추론·서빙](../inference/index.md), [에이전트](../agent/index.md), [RAG](../rag/index.md), [평가](../evaluation/index.md) 섹션의 첫 페이지에서 시작합니다.
