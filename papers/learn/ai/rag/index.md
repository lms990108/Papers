---
title: RAG (retrieval-augmented generation)
sidebar_position: 1
mdx:
  format: mdx
---

import RagIndexSituation from '@site/src/components/viz/rag/r1/RagIndexSituation';
import RagPipeline from '@site/src/components/viz/rag/r1/RagPipeline';
import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

RAG는 질문에 답하기 전에 관련 문서 조각을 찾아 <Term>prompt</Term>에 붙이고, [LLM](../nlp/llm.md)이 그 조각을 읽고 답하게 하는 방법입니다.

<Term>에이전트</Term>를 만들 때 가장 먼저 쓰게 되는 구조입니다.

- **사내 문서 Q&A**: 규정, 위키, 티켓 이력에서 근거를 찾아 답합니다.
- **코딩 에이전트**: 저장소에서 관련 파일과 함수를 찾아 <Term>context</Term>에 넣습니다.
- **에이전트의 search tool**: 모델이 필요할 때 검색을 호출하고, 결과를 읽고 다음 행동을 정합니다.

## 배경

모델은 학습에 없던 사내 규정을 모릅니다. 사용자가 "연차는 며칠인가요?"라고 물으면 모델은 일반적인 휴가 일수를 떠올려 그럴듯하게 답할 뿐이고, 그 답이 우리 회사 규정과 맞는지는 알 수 없습니다. 그렇다고 규정 전체를 매번 prompt에 넣기도 어렵습니다. <Term>context window</Term>(모델이 한 번에 읽는 입력 길이의 한도)가 모자라거나 비용이 큽니다. 규정집이 <Term>token</Term>(모델이 글을 잘라 읽는 단위) 10,000개라고 할 때, 같은 질문을 세 가지로 보낸 장면이 아래 그림입니다.

<RagIndexSituation />

그림 ①은 질문만 보낸 경우라 모델에 규정이 전달되지 않아 근거 없는 답이 나옵니다. ②는 규정집 전체를 붙인 경우입니다. 답에 필요한 것은 두어 줄인데 질문마다 전체를 보냅니다. 규정집이 context window보다 커지면 넣을 수도 없습니다. ③이 RAG입니다. 규정집을 작은 조각(<Term>청크</Term>)으로 나눠 두고 질문과 가까운 조각 몇 개만 골라 붙입니다.

## 이 섹션의 구성

- **기초**(이 페이지와 <Term>청킹</Term>, 검색, <Term>벡터 인덱스</Term>, <Term>그라운딩</Term>, 고급 RAG): 파이프라인과 단계별 설정입니다.
- **[임베딩 품질](./embedding-quality/index.md)**: 임베딩 검색이 놓치는 질문을 찾고, 품질을 재고, 올리고, 모델을 바꿀 때 지키는 방법입니다.
- **[그래프 RAG](./graph/index.md)**: 관계를 따라가야 하는 질문을 위한 <Term>지식 그래프</Term>입니다.
- **[RAG 운영](./operations/index.md)**: 규모가 커질 때 생기는 메모리, 디스크, <Term>벡터 DB</Term> 선택 문제입니다.

## 파이프라인

미리 해 두는 일과 질문이 올 때 하는 일로 나뉩니다. 미리 문서를 청크로 자르고, 청크마다 <Term>임베딩</Term>(뜻을 담은 숫자 <Term>벡터</Term>)을 계산해 검색용 색인에 넣어 둡니다. 질문이 오면 질문도 임베딩해 가까운 청크 k개(<Term>top-k</Term>)를 찾고, 그 청크와 질문을 prompt로 묶어 <Term>LLM</Term>에 보냅니다.

```text
문서 → 청크 → 임베딩 → 색인 (미리)
질문 → 검색(top-k) → [근거 + 질문]을 prompt로 → LLM → 답
```

아래 그림에서 단계 버튼이나 다음 버튼으로 문서가 답이 되는 길을 따라가 보세요. 검색 단계부터 나오는 질문과 k를 바꾸면 어느 단계에서 빗나가는지 보입니다.

<RagPipeline />

단계마다 내가 정해야 하는 설정이 있습니다.

| 단계 | 정하는 것 | 참고 |
| --- | --- | --- |
| 청킹 | 청크 크기, <Term>오버랩</Term>, 자르는 경계 | [청킹](./chunking.md) |
| 검색 | 임베딩 모델, top-k, 키워드 검색 병행 여부 | [검색](./retrieval.md) |
| 색인 | 인덱스 종류, 메모리와 recall(정답을 얼마나 찾아내는지)의 균형 | [벡터 인덱스](./vector-index.md) |
| prompt | 근거 배치, 인용 형식, 모르면 모른다고 하는 지시 | [그라운딩](./grounding.md) |
| 보강 | <Term>hybrid search</Term>(키워드 검색과 임베딩 검색 합치기), <Term>reranking</Term>(후보 순서 다시 매기기), 검색 반복 | [고급 RAG](./advanced-rag.md) |
| 관계형 질문 | 지식 그래프, <Term>커뮤니티</Term>(촘촘히 이어진 노드 묶음) 요약 | [그래프 RAG](./graph/index.md): [지식 그래프](./graph/knowledge-graph.md), [그래프 자동 구축](./graph/graph-construction.md), [GraphRAG](./graph/graph-rag.md), [Text-to-Cypher](./graph/text-to-cypher.md) |
| 대규모 운영 | 메모리와 디스크 계산, <Term k="quantization">양자화</Term>(벡터를 적은 비트로 저장), 벡터 DB 선택, <Term>색인 파이프라인</Term> | [RAG 운영](./operations/index.md) |

## 정리

1. 답이 틀리면 검색부터 확인
   - 로그에 prompt에 들어간 조각을 남기고 정답 조각이 있었는지 먼저 봄
   - 조각이 맞았는데 답이 틀렸을 때 prompt와 모델을 봄
2. RAG, 긴 prompt, <Term>fine-tuning</Term>은 목적이 다름
   - 문서 전체가 context window에 들어가고 호출이 많지 않으면 전부 넣는 쪽이 단순
   - 문서가 context window보다 크거나 질문마다 필요한 부분이 작으면 RAG
   - 말투나 출력 형식을 바꾸려면 fine-tuning(모델을 추가로 학습). 새 사실을 넣는 용도로는 RAG가 잘 맞음
3. 문서가 바뀌면 색인도 고침
   - 바뀐 문서의 청크를 다시 만들고 옛 청크를 색인에서 지움
   - 옛 청크가 남으면 검색이 옛 규정을 가져옴

## 퀴즈

<Quiz items={[
  {ask: '답이 틀려서 로그를 열었더니, 정답이 적힌 청크가 prompt에 들어 있었습니다. 먼저 손볼 곳은 어디입니까?', opts: ['청크 크기를 줄인다', 'top-k를 늘린다', 'prompt 지시와 모델을 본다'], ans: 2, why: '정답 조각이 이미 입력에 있었으니 검색은 맞았습니다. 모델이 그 조각을 따르지 않았거나 다른 조각에 끌려간 경우이므로 생성 쪽을 봅니다.'},
  {ask: '연차 규정이 15일에서 20일로 바뀌었습니다. 문서 파일만 새 버전으로 교체하면 에이전트의 답이 바뀝니까?', opts: ['바뀐다. RAG는 문서만 참고하기 때문이다', '색인에 옛 청크가 남아 있으면 바뀌지 않을 수 있다', 'fine-tuning을 다시 해야만 바뀐다'], ans: 1, why: '검색은 색인에 들어 있는 청크를 찾습니다. 새 문서의 청크를 다시 임베딩해 넣고 옛 청크를 지워야 합니다.'},
]} />

<details>
<summary>더 깊이: 이 사이트의 RAG 글 읽는 순서 (기초, 그래프, 운영)</summary>

- 기본 흐름은 청킹, 검색, 그라운딩 순서입니다. [LLM](../nlp/llm.md), [임베딩](../nlp/embedding.md), [코사인 유사도](../nlp/cosine-similarity.md)를 먼저 읽어 두면 편합니다.
- 검색 속도와 메모리를 다룰 일이 생기면 [벡터 인덱스](./vector-index.md)를 봅니다. 벡터가 수천만 개가 되는 규모에서는 [RAG 운영](./operations/index.md)으로 이어집니다.
- 기본 RAG가 틀리는 자리를 보강하는 hybrid search, reranking, agentic RAG(모델이 search tool을 여러 번 부르는 방식)는 [고급 RAG](./advanced-rag.md)가 다룹니다.
- 한 청크에 답이 없는 질문이나 코퍼스 전체를 묻는 질문은 [지식 그래프](./graph/knowledge-graph.md)와 [GraphRAG](./graph/graph-rag.md)가 다룹니다.
- 생성 단계의 계산은 [LLM](../nlp/llm.md)과 같습니다. RAG는 새 손실 함수를 만들지 않고 입력에 조각이 더 붙을 뿐입니다.

</details>
