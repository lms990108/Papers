---
title: RAG 평가 (RAGAS, faithfulness, context recall)
sidebar_position: 3
mdx:
  format: mdx
---

import RagEvaluationStageBlame from '@site/src/components/viz/eval/RagEvaluationStageBlame';
import RagEvaluationMetricCalc from '@site/src/components/viz/eval/RagEvaluationMetricCalc';
import Quiz from '@site/src/components/viz/Quiz';

RAG 평가는 검색과 생성을 따로 채점해서 답이 틀렸을 때 어느 쪽을 고쳐야 하는지 가리는 일입니다. Ragas는 그 채점 지표(faithfulness, context recall 등)를 계산해 주는 도구입니다. 계산의 대부분을 LLM 심판이 맡습니다. 2026년 11월 기준 정리이고 지표 이름과 API는 버전마다 바뀌므로 공식 문서를 확인하세요.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **검색 설정을 바꾼 뒤**: 청크 크기, top-k, 임베딩 모델을 바꿔서 나아졌는지 봅니다. → [청킹](../rag/chunking.md), [검색](../rag/retrieval.md)
- **prompt를 바꾼 뒤**: 근거만 쓰라는 지시가 실제로 지켜지는지 봅니다. → [그라운딩](../rag/grounding.md)
- **운영 중 오답 신고**: 신고된 답 하나가 검색 탓인지 생성 탓인지 가립니다.

## 문제점

사내 규정 RAG에 "연차는 며칠인가요?"를 물었고 정답은 15일입니다. 아래 네 경우를 최종 답만 보고 채점하면 이렇습니다.

| 경우 | 검색된 청크 | 답 | 최종 답 채점 | 실제 원인 |
| --- | --- | --- | --- | --- |
| A | 병가 청크만 | "20일입니다" | 틀림 | 검색이 연차 청크를 못 찾았고 모델이 지어냄 |
| B | "연차는 15일입니다" 포함 | "14일입니다" | 틀림 | 찾았는데 모델이 못 씀 (생성) |
| C | 개정 전 규정 "연차는 12일입니다" | "12일입니다" | 틀림 | 검색도 생성도 정상, 색인된 문서가 낡음 |
| D | 병가 청크만 | "15일입니다" | 맞음 | 검색 실패를 모델의 일반 지식이 우연히 가림 |

A, B, C는 똑같이 틀림인데 고칠 곳이 청킹, prompt, 문서 갱신으로 다릅니다. D는 만점이지만 규정이 바뀌면 바로 틀립니다. 이 때문에 검색이 가져온 것과 생성이 쓴 것을 따로 잽니다. 검색 쪽은 context precision과 context recall, 생성 쪽은 faithfulness와 response relevancy라는 지표로 재는데, 각 지표의 뜻은 아래 "동작 방식"에서 풀어 씁니다. 그림 위쪽에는 지표마다 맡는 구간을, 아래쪽에는 위 표의 네 경우를 단계별로 다시 채점한 결과를 그렸습니다.

<RagEvaluationStageBlame />

그림 아래쪽에서 A, B, C는 최종 채점이 같아도 실패한 칸이 서로 다릅니다. D는 최종 채점이 맞음인데 검색 칸이 실패로 남아 있습니다.

Ragas의 원 논문(Es 외, 2023)은 사람이 만든 정답 없이도 이런 지표를 계산하는 방법을 제안했습니다. 현재 문서의 지표 중에는 정답 레퍼런스(reference)를 요구하는 것도 있어서 아래에서 구분해서 봅니다.

## 동작 방식

### Ragas 지표 네 가지

현재 공식 문서(docs.ragas.io) 기준입니다.

| 지표 | 보는 쪽 | 계산 입력 | reference |
| --- | --- | --- | --- |
| faithfulness | 생성 | 질문, 답, 검색된 context | 불필요 |
| response relevancy (answer relevancy) | 생성 | 질문, 답 | 불필요 |
| context precision | 검색(순위) | 질문, context, reference 또는 답 | 변형에 따라 다름 |
| context recall | 검색(누락) | 질문, context, reference | 필요 |

faithfulness는 답을 주장(claim) 단위로 쪼개고 각 주장이 검색된 context에서 뒷받침되는지 LLM이 판정합니다. 점수는 뒷받침된 주장 수를 전체 주장 수로 나눈 값입니다. 논문의 정의와 같습니다.

response relevancy는 답만 보고 LLM이 질문을 거꾸로 만들어 보게 합니다(기본 3개). 만든 질문과 원래 질문의 [코사인 유사도](../nlp/cosine-similarity.md) 평균이 점수입니다. 답이 질문에 정확히 답했다면 거꾸로 만든 질문이 원래 질문과 닮습니다. 사실 여부는 보지 않고 답이 불완전하거나 군더더기가 많으면 낮아집니다.

context recall은 reference를 주장으로 쪼개고 각 주장이 검색된 context에서 나올 수 있는지 봅니다. 뒷받침되는 주장 수를 reference의 전체 주장 수로 나눈 값입니다. 정답에 필요한 정보를 빠뜨리지 않고 가져왔는지를 잽니다.

context precision은 검색된 청크를 순위대로 보며 각 청크가 쓸모 있는지 판정하고 쓸모 있는 청크가 위쪽에 몰려 있을수록 높게 줍니다. reference로 판정하는 변형과 reference 없이 생성된 답으로 판정하는 변형이 있습니다.

recall@k, MRR 같은 검색 지표는 정답 청크 ID를 이미 알 때 쓰는 계산이라 [검색 지표](./retrieval-metrics.md)에서 다룹니다. Ragas의 context recall은 청크 ID 대신 reference의 내용을 기준으로 삼는 점이 다릅니다.

### 계산 따라가기

규정 청크 두 개가 있습니다. [1] "연차는 15일입니다. 입사 첫해는 11일입니다." [2] "병가는 연차와 별도입니다." reference는 사람이 써 둔 정답 내용입니다. 아래 그림에서는 이 청크로 세 지표를 위에서부터 faithfulness, context recall, context precision 순서로 계산합니다. ✓와 ✗는 LLM의 판정입니다.

<RagEvaluationMetricCalc />

먼저 faithfulness입니다(그림 위쪽 패널). 답은 이렇게 나왔습니다. "연차는 15일입니다. 입사 첫해는 11일입니다. 병가는 연차와 별도입니다. 미사용 연차는 수당으로 지급됩니다." 이 답을 주장 4개로 쪼개면 LLM의 판정은 이렇습니다.

| 주장 | context에서 뒷받침 |
| --- | --- |
| 연차는 15일 | 예 ([1]) |
| 입사 첫해는 11일 | 예 ([1]) |
| 병가는 연차와 별도 | 예 ([2]) |
| 미사용 연차는 수당으로 지급 | 아니요 (어느 청크에도 없음) |

\[
\text{faithfulness} = \frac{3}{4} = 0.75
\]

다음은 context recall입니다(그림 가운데 패널). reference가 "연차는 15일이고 입사 첫해는 11일이며 병가는 연차와 별도입니다"라면 주장은 3개입니다. 검색이 [1]만 가져왔다면 앞의 둘만 뒷받침되므로 \(2/3 \approx 0.67\)이 됩니다. [2]를 놓쳤다는 신호가 점수에 그대로 나옵니다.

끝으로 context precision입니다(그림 아래쪽 패널). 청크 3개가 쓸모 있음(1) 또는 없음(0)으로 판정됐다고 합시다. 현재 문서의 식은 쓸모 있는 위치에서만 Precision@k를 더해 쓸모 있는 청크 수로 나눕니다. Precision@k는 상위 k개 중 쓸모 있는 청크의 비율입니다(자세한 정의는 [검색 지표](./retrieval-metrics.md)). 아래 표의 k=2: 2/2는 2위까지 2개 중 2개가 쓸모 있다는 뜻입니다. 같은 청크를 순서만 바꿔 넣어 봅니다.

| 순위 판정 | Precision@k가 더해지는 위치 | 점수 |
| --- | --- | --- |
| 1, 1, 0 | k=1: 1/1, k=2: 2/2 | (1 + 1) / 2 = 1.0 |
| 0, 1, 1 | k=2: 1/2, k=3: 2/3 | (0.5 + 0.667) / 2 ≈ 0.58 |

청크는 같아도 쓸모없는 청크가 맨 위에 오면 점수가 내려갑니다. 순위를 보는 지표입니다.

```python
def faithfulness(verdicts):             # 주장별 True/False
    return sum(verdicts) / len(verdicts)

def context_precision(relevant):        # 순위순 True/False
    hits, total = 0, 0.0
    for k, rel in enumerate(relevant, start=1):
        if rel:
            hits += 1
            total += hits / k           # Precision@k
    return total / hits if hits else 0.0
```

`faithfulness([True, True, True, False])`는 0.75, `context_precision([False, True, True])`는 약 0.583입니다. 이 코드는 판정이 나온 뒤의 산수일 뿐이고 어려운 부분인 주장 분해와 판정을 LLM이 합니다.

### LLM 심판이 계산한다는 것

위 판정은 전부 LLM 호출입니다. 이 점이 세 가지로 이어집니다.

- **비용**: 질문 하나에 지표마다 LLM을 여러 번 부릅니다. 지표 4개가 각각 평균 3회 호출한다고 가정하면 질문 하나에 12번, 질문 200개면 2,400번입니다(가정한 숫자입니다). 평가 세트를 키우거나 지표를 바꿀 때마다 같은 비용이 듭니다.
- **심판에 따라 점수가 달라집니다**: Ragas 문서는 LLM 기반 지표가 같은 입력에도 같은 결과를 내지 않을 수 있다고 적습니다. 심판 모델을 바꾸면 과거 점수와 이어 볼 수 없어서 비교할 때는 심판 모델과 버전을 고정하고 기록합니다.
- **사람 라벨과 맞는지 확인합니다**: 논문은 WikiEval(위키백과 문서 50개로 만든 평가 세트)에서 사람의 쌍 비교와의 일치도를 보고했습니다. 심판은 gpt-3.5-turbo-16k였고 faithfulness 0.95, answer relevance 0.78, context relevance 0.70이었습니다. 같은 도구 안에서도 지표마다 믿을 만한 정도가 다릅니다. 내 데이터에서는 30~50건을 사람이 직접 채점해 지표와 일치하는지 먼저 봅니다. 심판 일반의 편향과 보정은 [LLM 심판](./llm-judge.md)을 봅니다.

### 평가 세트 만들기

지표를 계산하려면 질문(과 reference)이 있어야 합니다. 출처는 두 가지를 섞습니다.

문서에서 합성하는 방법입니다. Ragas에는 문서에서 질문을 만들어 주는 테스트 세트 생성 기능이 있습니다. 문서를 청크로 나눠 지식 그래프를 만들고 한 곳에서 답이 나오는 single-hop 질문과 여러 곳을 엮어야 하는 multi-hop 질문을 만듭니다. 시작 가이드는 만든 질문을 직접 훑어 쓸 것만 남기라고 안내합니다. 규모를 빠르게 만들 수 있지만 한계가 있습니다. 질문을 문서를 보고 만들면 문서의 단어를 그대로 가져오기 쉬워서 실제 사용자 질문("휴가 일수가 어떻게 되나요?")보다 검색이 쉬워질 수 있습니다. reference도 같은 문서에서 합성되므로 문서가 낡았거나 틀렸으면 reference도 틀립니다. 이 경우 recall과 faithfulness가 모두 높은데 사용자에게는 틀린 답이 나갑니다. 규모도 봐야 합니다. 질문이 50개이면 한 문제 차이가 0.02라서 그 정도 변화는 잡음일 수 있습니다.

실제 질문도 섞습니다. 운영 로그에서 질문을 뽑아 사람이 정답과 근거 청크를 붙입니다. 한 번 틀린 질문은 회귀 테스트로 남깁니다. 방식은 [에이전트 평가](./agent-evaluation.md)의 "실패를 eval 데이터셋에 넣습니다"와 같습니다.

### 진단 표

| 관찰 | 의심할 곳 | 손볼 것 |
| --- | --- | --- |
| context recall 낮음 | 검색 | 청크 크기·경계, top-k, 임베딩 모델 → [청킹](../rag/chunking.md), [검색](../rag/retrieval.md) |
| recall 높음, context precision 낮음 | 검색 순위와 잡음 | k 줄이기, reranking → [고급 RAG](../rag/advanced-rag.md) |
| recall 높음, faithfulness 낮음 | 생성 | 근거만 쓰라는 지시, context 구성 → [그라운딩](../rag/grounding.md) |
| faithfulness 높음, response relevancy 낮음 | 질문 해석 | 답이 근거에는 충실하지만 질문 밖을 말함. prompt와 질문 재작성 |
| faithfulness 높은데 사람이 보기에 틀림 | context 자체 | 낡은 문서, 잘린 청크, 틀린 reference |

## 정리

1. faithfulness는 사실이 아니라 context 지지 여부
   - 현실에서 맞는 말이어도 context에 없으면 뒷받침 안 된 주장으로 셈. context가 틀렸는데 답이 따르면 만점(위 사례 C)
   - 높다는 말은 모델이 근거를 따랐다는 뜻이지 답이 맞다는 뜻이 아님
2. 같은 이름의 지표가 도구마다 다르게 계산됨
   - 논문의 context relevance는 질문에 꼭 필요한 문장만 뽑아 전체 문장 수로 나눈 값(reference 불필요). 현재 문서에는 이 이름 대신 context precision과 context recall이 있고 계산이 다름
   - DeepEval(같은 일을 하는 다른 도구, 아래 "더 깊이")은 faithfulness에서 context와 모순되지 않으면 truthful로 셈(Ragas는 뒷받침 여부). 다른 글의 숫자와 비교하기 전에 정의부터 맞춤
3. 올바른 "모르겠습니다"도 response relevancy가 낮을 수 있음
   - 근거가 없으면 모른다고 답하게 한 prompt는 좋은 설계인데, 이 지표는 답에서 질문을 되만드는 방식이라 이런 답에 약함
   - Ragas 소스 코드(2026년 11월 확인한 main)는 생성된 질문이 모두 noncommittal(얼버무림)이면 0점. 모른다고 답한 케이스는 분리해서 봄

## 퀴즈

<Quiz items={[
  {ask: 'faithfulness 1.0, context recall 0.33인데 사용자는 "답이 부족하다"고 합니다. 먼저 고칠 곳은 어디인가요?', opts: ['prompt를 더 엄격하게 바꾼다', '검색. 필요한 정보를 덜 가져오고 있다', '심판 모델을 더 큰 모델로 바꾼다'], ans: 1, why: 'faithfulness 1.0은 답이 가져온 context에는 충실하다는 뜻입니다. 부족한 것은 reference에 있는 정보 3개 중 2개가 context에 없다는 recall 쪽이라, 청크와 검색 설정을 먼저 봅니다.'},
  {ask: '합성한 질문 세트에서 recall이 0.95였는데 운영에서는 "원하는 문서를 못 찾는다"는 불만이 많습니다. 가장 먼저 의심할 것은?', opts: ['합성 질문이 문서 단어를 따라 써서 실제 질문보다 쉽다', 'recall이 높으면 운영에서도 반드시 높다', 'faithfulness가 낮을 것이다'], ans: 0, why: '질문을 문서를 보고 만들면 문서와 겹치는 단어가 많아 검색이 쉬워집니다. 운영 로그의 실제 질문을 섞어 같은 지표를 다시 재야 합니다.'},
]} />

## 영상으로 보기

- [RAG 성능 평가하기 - RAG Evaluation을 위한 RAGAS 라이브러리 소개](https://www.youtube.com/watch?v=5Huc8eoxaZQ): AISchool, 약 19분

<details>
<summary>더 깊이: 논문과 현재 문서의 차이, 다른 도구</summary>

- 논문(Es 외, 2023)의 지표는 faithfulness, answer relevance, context relevance 셋이고 모두 reference 없이 계산합니다. 현재 문서는 context relevance를 빼고 context precision과 context recall을 두며 context recall은 reference를 요구합니다. 문서에는 reference 없이 쓰는 context precision 변형, 문자열 유사도로 판정하는 non-LLM 변형, 청크 ID만 비교하는 변형도 있습니다.
- 논문의 answer relevance는 현재 문서의 response relevancy와 같은 방식이고 임베딩은 text-embedding-ada-002였습니다. noncommittal 처리는 소스 코드에만 있고 문서 본문에는 설명이 없습니다.
- 논문의 WikiEval은 2022년 이후 사건을 다룬 위키백과 문서 50개에서 ChatGPT가 질문과 답을 만든 작은 세트라서 내 서비스의 점수를 보증하지 않습니다. 문서에는 faithfulness의 판정 단계를 Vectara의 HHEM-2.1-Open(hallucination 탐지 분류 모델)으로 바꾸는 변형도 있습니다.
- 같은 일을 하는 다른 도구입니다. TruLens는 context relevance, groundedness(답을 주장으로 쪼개 근거를 찾음), answer relevance 셋을 "RAG triad"라고 부릅니다. DeepEval은 faithfulness, contextual precision, contextual recall, answer relevancy 지표를 제공합니다. ARES(Saad-Falcon 외, 2023)는 합성 데이터로 가벼운 심판 모델을 학습시키고 소량의 사람 라벨로 심판 오차를 보정하는 연구입니다. 각 도구의 지표 이름과 구현은 버전마다 바뀌므로 공식 문서로 확인합니다.

참고 자료

- Es 외, Ragas: Automated Evaluation of Retrieval Augmented Generation, 2023. https://arxiv.org/abs/2309.15217
- Ragas 공식 문서 Faithfulness, Context Recall, Context Precision, Response Relevancy, Testset Generation. https://docs.ragas.io
- Saad-Falcon 외, ARES: An Automated Evaluation Framework for Retrieval-Augmented Generation Systems, 2023. https://arxiv.org/abs/2311.09476
- TruLens, RAG Triad. https://www.trulens.org/getting_started/core_concepts/rag_triad/
- DeepEval, Faithfulness. https://deepeval.com/docs/metrics-faithfulness

</details>
