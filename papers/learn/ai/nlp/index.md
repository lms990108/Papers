---
title: 자연어 처리 (natural language processing, NLP)
sidebar_position: 1
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

자연어 처리(NLP)는 입력이 글인 문제를 부르는 이름입니다. 학습 방법의 이름이 아니라서, 쓰는 도구는 [머신러닝](../machine-learning/)과 같습니다. 글은 길이가 문장마다 다르고 더하거나 곱할 수 없는 기호의 열이라, 수로 바꾸는 단계가 먼저 필요합니다.

<Term>LLM</Term> 에이전트의 입력과 출력은 거의 다 글이어서, 이 영역의 개념이 곧 LLM과 <Term>RAG</Term>의 바탕입니다.

- **<Term>prompt</Term>와 응답**: 글을 <Term>token</Term>으로 자르고 번호로 바꿔 모델에 넣습니다. 비용과 <Term>context window</Term>(한 번에 넣을 수 있는 token 한도)가 token 수로 정해집니다. → [토큰화](./tokenization.md)
- **검색(RAG)**: 글을 <Term>벡터</Term>로 바꿔 가까운 것을 찾고, 키워드 검색과 섞어 씁니다. → [임베딩](./embedding.md), [코사인 유사도](./cosine-similarity.md), [TF-IDF](./tf-idf.md)
- **생성**: <Term>다음 token</Term>의 확률을 만들어 하나씩 고릅니다. → [다음 token](./next-token.md), [언어 모델](./language-model.md)
- **서빙과 비용**: prompt를 읽는 구간과 token을 이어 쓰는 구간의 성격이 다릅니다. [추론·서빙](../inference/index.md) 섹션에서 이어집니다. → [프리필과 디코드](../inference/prefill-decode.md), [KV 캐시](../inference/kv-cache.md)

## 읽는 순서

왼쪽 목차는 개념이 쌓이는 순서입니다(토큰화, 전처리, 단어 주머니, TF-IDF, 코사인 유사도, 언어 모델, 임베딩, 순환 신경망, 어텐션, 트랜스포머, LLM 순). 처음부터 차례로 읽어도 되고, LLM을 쓰는 데 바로 필요한 것만 보려면 아래 표의 순서로 읽으면 됩니다.

| 주제 | 에이전트 개발에서 쓰이는 곳 |
| --- | --- |
| [토큰화](./tokenization.md) | token 수, 비용, context window |
| [코사인 유사도](./cosine-similarity.md) | 임베딩 검색의 유사도 점수 |
| [임베딩](./embedding.md) | 벡터 검색, 의미 비교 |
| [언어 모델](./language-model.md) | <Term>logprobs</Term>, <Term>퍼플렉서티</Term>, <Term>n-gram</Term>(<Term>BLEU</Term>, <Term>ROUGE</Term>, 반복 억제) |
| [다음 token](./next-token.md) | 생성, 학습 목표 |
| [어텐션](./attention.md), [셀프 어텐션](./self-attention.md), [트랜스포머](./transformer.md), [디코더 블록](./block.md) | LLM의 내부 구조 |
| [LLM](./llm.md), [포스트 트레이닝](./post-training.md), [파인튜닝](./fine-tuning.md) | 모델 종류, 정렬, 직접 후속 학습(LoRA) |
| [위치 인코딩과 RoPE](./rope.md) | 긴 context 설정, 서빙 엔진의 rope 옵션 |
| [프리필과 디코드](../inference/prefill-decode.md), [KV 캐시](../inference/kv-cache.md) | 지연과 GPU 메모리(추론·서빙 섹션) |

아래는 LLM 이전의 방법들입니다. 직접 쓰는 일은 드물고, 키워드 검색과 평가 지표를 이해하는 정도로 필요합니다.

| 주제 | 남아 있는 접점 |
| --- | --- |
| [단어 주머니](./bag-of-words.md) | 임베딩이 왜 필요한지, 키워드 검색의 바탕 |
| [TF-IDF](./tf-idf.md) | <Term>BM25</Term>와 <Term>hybrid search</Term> |
| [텍스트 전처리](./text-preprocessing.md) | 검색 엔진의 분석기 설정(<Term>불용어</Term>, <Term>어간 추출</Term>) |
| [워드투벡터](./word2vec.md), [패딩](./padding.md), [순환 신경망](./rnn.md), [장단기 메모리](./lstm.md), [버트](./bert.md), [개체명 인식](./ner.md) | 임베딩과 트랜스포머가 나오기까지의 흐름, 분류와 추출 모델 |

## 한국어에서 조심할 것

한국어는 조사와 어미가 단어에 붙습니다. `날씨가`는 `날씨`에 조사 `가`가 붙은 한 어절입니다. 띄어쓰기로만 자르면 `날씨`, `날씨가`, `날씨는`이 서로 다른 조각이 되어 키워드 검색과 횟수 기반 방법이 흩어집니다.

LLM의 <Term>tokenizer</Term>는 이 문제를 학습한 조각으로 풀지만, 같은 뜻의 영어보다 token을 더 쓰는 경향이 있어서 비용과 context window에 영향을 줍니다. 키워드 검색에서는 <Term>형태소 분석기</Term>(단어를 뜻 있는 조각으로 나누는 도구)로 조사를 떼는 설정을 따로 확인합니다.

선수 지식은 [머신러닝](../machine-learning/)과 [신경망](../deep-learning/neural-network.md)의 기초입니다. 첫 페이지는 [토큰화](./tokenization.md)입니다.
