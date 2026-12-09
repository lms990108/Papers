---
title: 검색 지표 (recall, precision, MRR, nDCG)
sidebar_position: 2
mdx:
  format: mdx
---

import RetrievalMetricsSituation from '@site/src/components/viz/eval/RetrievalMetricsSituation';
import RetrievalMetricsRankStrip from '@site/src/components/viz/eval/RetrievalMetricsRankStrip';
import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

검색 지표는 검색 결과의 상위 k개가 사람이 정해 둔 정답을 얼마나 담았고 얼마나 앞쪽에 놓았는지를 숫자로 바꾼 값입니다. recall@k, precision@k, <Term>hit rate@k</Term>, MRR, nDCG@k가 많이 쓰이고 모두 "정답 라벨"에서 출발합니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **<Term>청킹</Term>을 바꿀 때**: <Term>청크</Term> 크기나 분할 방식을 바꾸고 나서 검색이 나아졌는지 이 숫자로 비교합니다. → [청킹](../rag/chunking.md)
- **<Term>top-k</Term>를 정할 때**: k를 3, 5, 10으로 바꿔 가며 정답이 들어오는 비율을 봅니다. → [검색](../rag/retrieval.md)
- **<Term>reranker</Term>나 <Term>hybrid search</Term>를 붙일 때**: 붙이기 전후를 같은 질문 모음으로 재서 비교합니다. → [고급 RAG](../rag/advanced-rag.md)
- **<Term>임베딩</Term> 모델을 고를 때**: 모델 소개에 나오는 <Term>MTEB</Term>나 <Term>BEIR</Term> 점수가 이 지표입니다. → [벤치마크](./benchmarks.md)

## 배경

<Term>RAG</Term>가 틀린 답을 냈을 때 원인은 둘 중 하나입니다. 검색이 정답이 담긴 청크를 못 가져왔거나, 가져왔는데 모델이 못 읽었습니다. 끝에서 끝 정확도만 보면 어느 쪽인지 알 수 없어서 고칠 곳이 청킹인지 <Term>prompt</Term>인지 모릅니다. 검색 단계만 따로 재야 합니다.

그런데 "검색이 잘 됐다"는 것은 정답을 알아야 말할 수 있습니다. 검색은 청크마다 질문과 닮은 정도를 유사도 점수로 매기고 높은 순서로 돌려줍니다. 아래 그림 위쪽에는 방금 말한 두 갈래를, 아래쪽에는 "연차는 며칠인가요?"에 검색이 돌려준 청크 세 개를 그렸습니다.

<RetrievalMetricsSituation />

그림 아래쪽에서 점수가 가장 높은 것은 1위(0.91)인데 답이 든 청크는 2위입니다. 유사도 점수는 닮은 정도일 뿐 그 청크에 답이 있는지는 알려 주지 않습니다([검색](../rag/retrieval.md)). 그래서 사람이 표시한 정답 라벨을 먼저 만듭니다.

1. 실제 사용자가 할 법한 질문을 수십 개 모읍니다. 로그가 있으면 거기서 뽑고 없으면 문서를 보며 직접 씁니다.
2. 질문마다 문서에서 답이 들어 있는 청크를 사람이 찾아 표시합니다. 이것이 정답 청크입니다.
3. 정답이 하나가 아니면 전부 표시합니다. 답이 두 청크에 나뉘어 있거나 보충 설명 청크가 있는 경우입니다. 필요하면 "반드시 필요함(2)", "도움이 됨(1)", "무관함(0)"처럼 등급을 매깁니다.

이 모음이 있으면 검색 결과를 그것과 대조해 숫자로 바꿀 수 있습니다. 질문 수십 개면 시작하기에 충분하고 서비스에서 틀린 사례가 나올 때마다 한 줄씩 보태면 됩니다.

## 계산

질문 A 하나로 모든 지표를 계산합니다. A에는 정답 청크 4개가 라벨되어 있고 등급은 2, 2, 1, 1입니다. 검색이 상위 10개를 돌려줬는데 그중 정답은 2위(등급 2), 5위(등급 1), 9위(등급 1)에 있습니다. 나머지 정답 하나(등급 2)는 10위 안에 없습니다. k=5로 잽니다.

그림 위쪽에 이 순위 목록을 놓고 가운데에서 상위 5개 칸만 세어 네 지표를 냅니다. 칸 안의 숫자는 그 청크의 정답 등급입니다.

<RetrievalMetricsRankStrip />

그림에서 센 값을 정의와 함께 아래 표에 모았습니다.

| 지표 | 정의 | 질문 A (k=5) |
| --- | --- | --- |
| recall@5 | 상위 5개에 든 정답 수 ÷ 라벨된 정답 전체 수 | 2 ÷ 4 = 0.5 |
| precision@5 | 상위 5개에 든 정답 수 ÷ 5 | 2 ÷ 5 = 0.4 |
| hit rate@5 | 상위 5개에 정답이 하나라도 있으면 1, 없으면 0 | 1 |
| <Term>reciprocal rank</Term> | 첫 정답 순위의 역수. 첫 정답이 2위 | 1/2 = 0.5 |
| nDCG@5 | DCG ÷ 이상적인 순서의 DCG | 1.649 ÷ 4.193 = 0.393 |

앞의 네 개는 그림 가운데처럼 세면 나옵니다. nDCG는 그림 아래쪽 표를 따라가며 설명합니다.

### nDCG는 앞순위일수록 더 쳐 줍니다

<Term>DCG</Term>(순위로 할인한 등급의 합)는 순위마다 그 청크의 등급을 \(\log_2(\text{순위}+1)\)로 나눠 더한 값입니다. \(\log_2 x\)는 2를 몇 번 곱해야 \(x\)가 되는지를 뜻합니다. \(\log_2 2 = 1\), \(\log_2 4 = 2\), \(\log_2 8 = 3\)이고 그 사이는 \(\log_2 3 \approx 1.585\)처럼 소수가 되어 \(x\)가 커질수록 천천히 커집니다.

\[
\text{DCG@}k = \sum_{i=1}^{k} \frac{\text{등급}_i}{\log_2(i+1)}
\]

나누는 값이 순위에 따라 커진다는 뜻입니다. 순위별로 청크가 쳐 주는 비율은 \(1/\log_2(\text{순위}+1)\)이라 1위 \(1/\log_2 2 = 1.0\), 2위 \(1/\log_2 3 = 0.631\), 3위 0.5, 5위 0.387, 10위 0.289입니다. 그림의 '할인 비율' 줄에 1위부터 5위까지가 나옵니다. 같은 정답이어도 1위에 있으면 전부 인정되고 10위에 있으면 29%만 인정됩니다. 사용자는 위쪽 결과를 먼저 보므로 이 방식은 앞순위의 가치를 더 크게 잡습니다. 하필 로그인 것은 처음 몇 칸에서 가장 급하게 줄고 뒤로 갈수록 완만하게 줄기 때문입니다.

A의 DCG@5는 그림의 '받은 몫' 줄에서 0이 아닌 칸 둘(2위의 등급 2, 5위의 등급 1)을 더해 이렇게 구합니다.

\[
\begin{aligned}
\text{DCG@5} &= \frac{2}{\log_2 3} + \frac{1}{\log_2 6} \\
&= \frac{2}{1.585} + \frac{1}{2.585} \\
&= 1.262 + 0.387 = 1.649
\end{aligned}
\]

이 값만으로는 좋은지 알 수 없으니 이상적인 순서와 비교합니다. 라벨된 정답을 등급이 높은 순서로 1위부터 놓으면(그림의 '이상적 등급' 줄) 등급 2, 2, 1, 1이 되고 같은 식으로 셉니다.

\[
\begin{aligned}
\text{이상적 DCG@5} &= \frac{2}{\log_2 2} + \frac{2}{\log_2 3} + \frac{1}{\log_2 4} + \frac{1}{\log_2 5} \\
&= 2 + 1.262 + 0.5 + 0.431 = 4.193
\end{aligned}
\]

A의 값을 이것으로 나누면 \(1.649 \div 4.193 = 0.393\)이 나옵니다. 1.0이면 이상적인 순서와 같고 정답이 하나도 위에 없으면 0이 됩니다.

### 질문 여러 개로 평균합니다

질문 B와 C를 보탭니다. B는 정답이 하나뿐(등급 1)이고 1위에 있습니다. C는 정답이 둘(등급 1, 1)인데 상위 10개에 하나도 없습니다. 질문마다 위 계산을 하고 평균하면 모음 전체의 점수가 됩니다.

| 질문 | recall@5 | precision@5 | hit rate@5 | RR | nDCG@5 |
| --- | --- | --- | --- | --- | --- |
| A | 0.5 | 0.4 | 1 | 0.5 | 0.393 |
| B | 1 | 0.2 | 1 | 1 | 1 |
| C | 0 | 0 | 0 | 0 | 0 |
| 평균 | 0.5 | 0.2 | 0.667 | 0.5 | 0.464 |

RR(reciprocal rank)의 평균이 MRR(mean reciprocal rank)입니다. 여기서는 \((0.5 + 1 + 0) \div 3 = 0.5\)입니다. 전부 Python으로 검산하면 이렇습니다(질문 A).

```python
from math import log2

def dcg(grades):                      # 순위 i의 등급을 log2(i+1)로 나눠 더한다
    return sum(g / log2(i + 1) for i, g in enumerate(grades, 1))

k = 5
got = [0, 2, 0, 0, 1, 0, 0, 0, 1, 0][:k]     # 순위별 등급
labeled = [2, 2, 1, 1]                        # A에 라벨된 정답 전체의 등급
hits = sum(g > 0 for g in got)
print(hits / len(labeled), hits / k)          # 0.5 0.4  (recall, precision)
print(1 / (1 + next(i for i, g in enumerate(got) if g > 0)))   # 0.5  (RR)
print(dcg(got) / dcg(sorted(labeled, reverse=True)[:k]))       # 0.3932 (nDCG)
```

## 어느 지표를 언제 쓰나

RAG에서 검색 결과의 상위 k개는 통째로 <Term>LLM</Term>의 <Term>context</Term>에 붙습니다. 정답 청크가 그 k개 안에만 있으면 모델이 읽을 수 있고 밖에 있으면 읽을 방법이 없습니다. 그래서 이 구조에서는 recall@k가 먼저입니다. 정답이 k개 안의 몇 위인지는 그 다음 문제입니다. 질문 A로 보면 정답 두 개가 2위와 5위여도 1위와 2위여도 recall@5는 0.5로 같습니다. nDCG@5는 달라집니다. 등급 2인 청크를 1위, 등급 1인 청크를 2위에 놓으면 DCG는 \(2/\log_2 2 + 1/\log_2 3 = 2 + 0.631 = 2.631\)이고 \(2.631 \div 4.193 = 0.628\)로, 0.393에서 올라갑니다. recall은 순서를 보지 않기 때문입니다.

반대로 순서가 결과가 되는 곳에서는 순서를 보는 지표를 씁니다.

| 상황 | 볼 지표 | 이유 |
| --- | --- | --- |
| 청크 k개를 LLM에 붙이는 RAG | recall@k, 보조로 hit rate@k | 정답이 context에 있어야 답할 수 있음 |
| 화면에 결과를 위에서부터 보여 주는 검색 | MRR, nDCG@k | 사용자가 위에서부터 읽음 |
| 정답이 하나인 질문(FAQ) | MRR | 첫 정답이 몇 위인지가 전부임 |
| 정답에 등급이 있음 | nDCG@k | 등급을 반영하는 것은 nDCG뿐임 |
| reranker 전후 비교 | nDCG@k, MRR | <Term>reranking</Term>은 순서만 바꿈([고급 RAG](../rag/advanced-rag.md)) |
| 1단계(reranker 앞에서 후보를 모으는 단계) 후보 수 n 정하기 | recall@n | 후보 밖의 정답은 reranker가 살리지 못함 |

precision@k는 k개 중 정답의 비율입니다. 정답이 하나뿐이면 k=5에서 최대 0.2라서 점수가 낮은 것이 나쁜 검색이라는 뜻은 아닙니다. 무관한 청크가 prompt에 얼마나 섞였는지 보는 용도로 쓰고 1.0을 목표로 삼지 않습니다.

k가 다르면 비교할 수 없습니다. 위 평균 표에서 recall은 k=5이면 0.5입니다. k=3이면 정답이 2위뿐인 A는 1 ÷ 4 = 0.25라서 \((0.25 + 1 + 0) \div 3 = 0.417\), k=10이면 A가 3 ÷ 4 = 0.75라서 \((0.75 + 1 + 0) \div 3 = 0.583\)입니다. 같은 검색이 k만 바꿔도 이만큼 달라집니다. "recall 0.6"이라는 숫자는 k가 적혀 있어야 뜻이 있습니다. 다른 글의 값과 비교할 때나 내 시스템의 전후를 비교할 때나 k와 질문 모음을 같게 맞춥니다.

## recall이라는 같은 이름, 다른 기준

[벡터 인덱스](../rag/vector-index.md)에도 recall@K가 나옵니다. 식은 같지만 "정답"이 다릅니다.

```text
검색 지표의 recall@k      정답 = 사람이 표시한 정답 청크
인덱스의 recall@K         정답 = 전수 비교(정확한 검색)가 돌려준 상위 K개
```

인덱스의 recall@K는 근사 검색이 정확한 검색의 결과를 얼마나 따라갔는지만 봅니다. 정확한 검색의 1위가 엉뚱한 청크여도 인덱스가 그것을 똑같이 찾으면 점수가 높습니다. 사람이 표시한 정답은 비교 대상에 없습니다. 반대로 이 페이지의 recall@k는 어떤 검색 방식이든 사람이 정한 정답을 기준으로 결과를 잽니다. 그래서 인덱스 recall이 1.0이어도 검색 지표의 recall@k는 낮을 수 있고 이때 고칠 곳은 인덱스가 아니라 임베딩 모델과 청킹입니다. 두 숫자를 같이 보고하면 이름 뒤에 기준을 적습니다.

## 오픈 벤치마크에서는

BEIR 논문(Thakur 외, 2021)은 검색 모델을 처음 보는 데이터에서 시험하는 <Term>벤치마크</Term>로, 18개 공개 데이터셋을 모았습니다. 논문의 평가 지표 절은 nDCG@10을 모든 데이터셋의 주 지표로 쓴다고 밝히고 이유로 정답 여부만 있는 라벨과 등급 있는 라벨을 모두 다룰 수 있는 점을 듭니다. precision과 recall은 순위를 보지 않고 MRR과 <Term>MAP</Term>(mean average precision, 아래 "더 깊이")은 등급 있는 관련도를 다루지 못한다고 이 논문은 설명합니다. Recall@100은 Table 9에 따로 보고합니다.

MTEB 논문(Muennighoff 외, 2022)은 임베딩 모델 벤치마크로 8개 task, 58개 데이터셋, 112개 언어를 다룹니다. 검색 task에서는 BEIR의 공개 데이터셋을 쓰고 논문은 "nDCG@10 serves as the main metric"이라고 적습니다. MRR@k, MAP@k, precision@k, recall@k도 여러 k에서 계산한다고 합니다. 임베딩 모델 소개의 검색 점수는 대개 nDCG@10이라는 뜻입니다. 이 점수는 모델의 상대 순위를 볼 때 참고가 되고 내 문서에서의 recall@k를 대신하지 못합니다. 내 질문과 내 청크로 직접 재야 합니다.

## 정리

1. recall과 precision에는 상한이 있음
   - recall@k의 분모는 라벨된 정답 수. 정답 청크 4개에 k=3이면 recall@3은 최대 0.75, 정답 1개에 k=5이면 precision@5는 최대 0.2
   - 점수가 1에 못 미치는 것이 검색 탓이 아닐 수 있으니 라벨 수와 k를 같이 보고 상한과 비교
2. 라벨에 없는 청크는 오답으로 셈
   - 실제로 답을 담은 청크도 라벨하지 않았으면 틀린 것으로 계산. 새 검색 방식이 몰랐던 정답을 찾을수록 점수가 내려가 보일 수 있음
   - 점수가 떨어진 질문의 결과 몇 개는 직접 열어 보고 라벨이 빠졌으면 추가
3. 청킹을 바꾸면 청크 ID 라벨이 쓸모없어짐
   - 정답을 "청크 번호 37"로 적으면 청크 크기를 바꾸는 순간 번호가 다른 글을 가리킴
   - 정답은 원문의 문서와 위치(또는 정답 문장)로 적고, 청크가 그 위치를 포함하면 정답으로 인정하는 규칙을 쓰면 청킹을 바꿔도 같은 라벨로 비교됨

## 퀴즈

<Quiz items={[
  {ask: '정답 청크가 질문마다 하나뿐인 모음에서 precision@5의 평균이 0.18이 나왔습니다. 검색이 나쁜가요?', opts: ['나쁘다. 1.0에 한참 못 미친다', '판단할 수 없다. 정답이 하나뿐이면 precision@5의 최대가 0.2라서, 0.18이면 오히려 대부분의 질문에서 정답을 5위 안에 넣은 것이다', '나쁘다. 0.5 아래면 무관한 청크가 더 많다는 뜻이다'], ans: 1, why: '정답이 1개이고 k=5이면 정답을 찾아도 precision은 1/5 = 0.2입니다. 이 모음에서는 0.2가 만점이라 0.18은 약 90%의 질문에서 정답을 찾았다는 뜻입니다. 이럴 때는 hit rate@5나 recall@5가 더 읽기 쉽습니다.'},
  {ask: '검색 결과 상위 5개를 LLM에 붙이는 RAG에서 정답 청크가 1위에서 5위로 밀렸습니다. 어느 지표가 바뀌고 어느 지표는 그대로인가요?', opts: ['recall@5와 nDCG@5가 둘 다 내려간다', 'recall@5는 그대로이고 MRR과 nDCG@5는 내려간다', 'MRR은 그대로이고 recall@5만 내려간다'], ans: 1, why: 'recall@5는 상위 5개 안에 있는지만 보므로 1위든 5위든 같습니다. MRR은 1에서 0.2로, nDCG는 앞순위 가중이 줄어 같이 내려갑니다. RAG의 검색 단계에서 먼저 확인할 것은 정답이 k개 안에 있는지이고, 순서는 그다음입니다.'},
]} />

## 영상으로 보기

- [EP05. Retrieval 평가지표에 대한 이해(recall, precision, f1 score, NDCG, mAP, mRR) (#AutoRAG 라이브 편집본)](https://www.youtube.com/watch?v=uOWYV1T_g-w): 테디노트, 약 6분

<details>
<summary>더 깊이: nDCG 변형, MAP, 정의 출처</summary>

- nDCG의 식은 구현마다 두 가지가 쓰입니다. 위에서는 등급을 그대로 더하고 \(\log_2(i+1)\)로 나눴습니다. 다른 변형은 등급을 \(2^{\text{등급}} - 1\)로 바꿔 높은 등급의 가치를 더 키웁니다. Stanford CS276 평가 강의 자료는 높은 등급을 더 강조하는 대안 식이 있다고 소개하고 로그의 밑은 임의로 써도 된다고 적습니다. 같은 자료의 DCG 식은 1위는 나누지 않고 2위부터 \(\log_2 i\)로 나누는 형태입니다. 질문 A에 \(2^{\text{등급}} - 1\) 변형을 쓰면 nDCG@5가 0.393 대신 0.391이 됩니다. 라이브러리를 바꾸면 숫자가 달라질 수 있으니 비교는 같은 구현으로 합니다.
- MAP(mean average precision)은 정답이 나온 순위마다 그 지점까지의 precision을 구해 평균하는 지표입니다. 정답이 여럿이고 등급이 없을 때 순서까지 보려고 쓰고 BEIR 논문은 MRR과 MAP이 등급 있는 관련도를 다루지 못한다고 설명합니다.
- hit rate@k는 질문 중 정답이 하나라도 상위 k에 든 비율이라 정답이 하나일 때 recall@k와 같습니다.
- 이 페이지의 정의 확인: BEIR과 MTEB는 논문 본문(arXiv HTML)에서 직접 확인했습니다. 정의의 출처로 둔 Manning, Raghavan, Schütze의 "Introduction to Information Retrieval" 8장은 이 작업 중 사이트에 접속하지 못했습니다. 대신 Stanford CS276 평가 강의 자료에서 DCG와 nDCG의 정의, 로그 밑에 관한 설명을 확인했습니다. 8장의 식 표기는 책에서 직접 확인하기를 권합니다.
- 생성 쪽 점수(pass@k, LLM 심판)는 [생성 평가](./generation-evaluation.md), 에이전트의 단계별 평가는 [에이전트 평가](./agent-evaluation.md)에서 다룹니다.

참고 자료

- Thakur 외, BEIR: A Heterogenous Benchmark for Zero-shot Evaluation of Information Retrieval Models, 2021. https://arxiv.org/abs/2104.08663
- Muennighoff 외, MTEB: Massive Text Embedding Benchmark, 2022. https://arxiv.org/abs/2210.07316
- Stanford CS276, Evaluation 강의 자료. https://web.stanford.edu/class/cs276/handouts/EvaluationNew-handout-1-per.pdf
- Manning, Raghavan, Schütze, Introduction to Information Retrieval, 8장 Evaluation in information retrieval. https://nlp.stanford.edu/IR-book/

</details>
