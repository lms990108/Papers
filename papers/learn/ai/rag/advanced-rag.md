---
title: 고급 RAG (hybrid search, reranking, agentic RAG)
sidebar_position: 4.5
mdx:
  format: mdx
---

import AdvancedRagProblems from '@site/src/components/viz/rag/r4/AdvancedRagProblems';
import HybridFuse from '@site/src/components/viz/rag/r4/HybridFuse';
import RerankFunnelAnim from '@site/src/components/viz/rag/r4/RerankFunnelAnim';
import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

고급 RAG는 한 번 검색하고 한 번 답하는 기본 RAG가 틀리는 자리마다 붙이는 보강입니다. 어느 것도 항상 더 좋은 것은 아니고 대가가 있어서, 기본 RAG를 먼저 재 본 뒤에 문제가 보이는 곳에만 붙입니다.

| 부딪히는 문제 | 보강 | 대가 |
| --- | --- | --- |
| 오류 번호나 고유명사를 <Term>임베딩</Term>이 놓침 | hybrid search | 검색기 둘을 운영 |
| 후보에 정답이 있는데 순서가 밀림 | reranking | 후보 수만큼 모델 호출 |
| 질문이 짧거나 앞 대화에 기대서 검색어로 쓰기 약함 | <Term>query rewriting</Term>, <Term>HyDE</Term> | 검색 전 <Term>LLM</Term> 호출 하나 |
| 한 번 검색으로 근거가 다 안 모임 | agentic RAG | 지연, 비용, 오류 누적 |

<Term>에이전트</Term> 개발에서는 마지막 줄이 가장 가깝습니다. 모델에게 search tool을 주고 몇 번 호출할지 맡기는 구조가 agentic RAG입니다.

## 문제점

기본 RAG는 [검색](./retrieval.md)에서 임베딩으로 <Term>top-k</Term>를 한 번 뽑고, [그라운딩](./grounding.md)에서 그것을 붙여 한 번 답합니다. 여기서 top-k는 검색 결과를 점수 순으로 줄 세워 위에서 k개만 <Term>prompt</Term>에 넣는다는 뜻입니다. 이 구조가 틀리는 자리는 로그에서 정답 <Term>청크</Term>가 어디에 있었는지로 가를 수 있습니다. 아래 그림에 그 세 자리와, 정답이 밀릴 때 k를 늘려 보는 경우의 대가를 모았습니다.

<AdvancedRagProblems />

- 정답 청크가 검색 결과 어디에도 없습니다(그림의 1번). 오류 번호 `ERR-4021`을 물었는데 임베딩이 `ERR-4012`를 올린 경우가 그렇습니다. 찾는 방식이나 질문 표현이 문제이므로 hybrid search나 query rewriting을 봅니다.
- 정답 청크가 후보 20위쯤에 있는데 k=5라 prompt에 못 들어왔습니다(2번). 순서 문제이므로 reranking을 봅니다.
- 첫 검색 결과를 읽어야 다음 검색어가 정해집니다(3번). 한 번 검색으로는 근거가 안 모이므로 agentic RAG를 봅니다.

정답이 밀리면 k를 늘려 보고 싶어집니다. 하지만 k를 5에서 20으로 늘리면 근거 부분의 prompt가 그림의 4번처럼 4배가 되고 무관한 청크도 같이 들어와 모델이 흔들립니다([검색](./retrieval.md)의 퀴즈). 그래서 먼저 넓게 후보를 찾고 그중 좋은 것만 좁혀 붙이는 구조가 나옵니다. hybrid search가 후보에 정답을 넣으면 reranking이 후보 안에서 정답을 앞에 둡니다.

query rewriting은 LLM이 질문을 검색하기 좋은 문장으로 고쳐 쓰는 것이고, HyDE는 LLM이 질문에 답하는 가상의 문서를 먼저 쓰고 그 임베딩으로 실제 문서를 찾는 것입니다. 둘 다 검색 전에 LLM을 한 번 더 부르는 방법입니다. 그림으로 볼 수 있는 hybrid search와 reranking부터 차례로 봅니다.

## hybrid search

키워드 검색(<Term>BM25</Term>)은 질문의 글자가 청크에 있는지 보고, 임베딩 검색은 뜻이 가까운지 봅니다. BM25는 질문 단어가 청크에 많이 나올수록, 그 단어가 문서 전체에서 드물수록 점수를 높게 줍니다. 그래서 `ERR-4021` 같은 드문 문자열이 정확히 들어 있는 청크가 크게 오릅니다. 두 방식은 서로 놓치는 것이 달라서 합치면 보완이 됩니다. 다만 키워드 점수와 임베딩의 [코사인 유사도](../nlp/cosine-similarity.md)는 단위가 달라 그대로 더할 수 없어서, 순위만 쓰는 reciprocal rank fusion(<Term>RRF</Term>)으로 합칩니다.

\[
\mathrm{RRF}(d) = \sum_{r} \frac{1}{k + r(d)}
\]

\(r(d)\)는 목록 \(r\)에서 문서 \(d\)의 순위이고, \(\sum_{r}\)은 목록마다 구한 값을 모두 더한다는 뜻입니다. \(k\)는 상수로 60을 흔히 씁니다. 검색에서 고르는 청크 수 k와는 다른 값입니다. 어떤 목록에 문서가 없으면 그 목록의 항은 0입니다. 질문 "ERR-4021"을 예로 봅니다. 청크 c7은 키워드 1위, 임베딩 2위입니다. c8(ERR-4012)은 임베딩 1위이고 키워드 목록에는 없습니다. 아래 그림에 이 질문의 두 목록과 합친 결과가 있고 그림을 열면 이 질문이 선택되어 있습니다. 점수와 순위는 예로 정한 값입니다.

<HybridFuse />

그림 아래 표에서 c7과 c8 줄의 점수를 계산하면 다음과 같습니다.

\[
\begin{aligned}
\mathrm{RRF}(c7) &= \frac{1}{60 + 1} + \frac{1}{60 + 2} = \frac{1}{61} + \frac{1}{62} = 0.0164 + 0.0161 = 0.0325 \\
\mathrm{RRF}(c8) &= \frac{1}{60 + 1} + 0 = \frac{1}{61} = 0.0164
\end{aligned}
\]

c7은 두 목록에서 모두 점수를 받고 c8은 한 목록에서만 받으므로 c7이 1등이 됩니다. 순위만 쓰기 때문에 점수의 크기는 상관없습니다. \(k\)가 클수록 1위와 2위의 차이가 작아져(\(k=60\)이면 \(1/61\)과 \(1/62\)) 특정 목록의 1위가 결과를 독점하지 못합니다. 두 목록을 합치면 항상 좋아질까요? 그림 위쪽 버튼으로 나머지 질문 둘을 눌러 보세요. "휴가 일수"에서는 임베딩만으로 정답 c1이 1등인데, 키워드 목록이 틀린 c4와 c6을 올려 합치면 c1이 3등으로 내려갑니다. "연차 이월"에서는 두 목록의 1등이 같아서 합쳐도 달라지지 않습니다.

## reranking

임베딩 검색은 질문과 청크를 따로 <Term>벡터</Term>로 만들기 때문에 둘이 서로를 보지 못합니다. reranking에서는 <Term>cross-encoder</Term>가 질문과 청크를 한 입력으로 함께 읽고 점수를 매깁니다. 더 정확하지만 질문과 청크 쌍마다 모델을 돌려야 합니다. 청크 100만 개 전부에 쓰면 질문마다 100만 쌍을 돌려야 해서 쓸 수 없습니다. 값싼 검색이 먼저 후보 n개를 넉넉히 뽑고 그 후보 안에서만 순서를 다시 매겨 상위 m개를 prompt에 붙입니다. 예로 n=20, m=5이면 20쌍을 점수화해 5개를 붙입니다. 쌍당 10ms를 순차로 돌리면 \(20 \times 10\text{ms} = 200\text{ms}\)가 듭니다.

아래 그림은 질문 "휴가 일수"로 이 깔때기를 자동으로 되풀이합니다. 1단계 검색이 세운 순서에서 위의 n개가 후보로 뽑힙니다. <Term>reranker</Term>는 후보를 한 쌍씩 읽어 점수를 매기고 점수가 큰 순서로 다시 줄을 세운 뒤 위에서 m개만 prompt로 내보냅니다.

<RerankFunnelAnim />

그림 오른쪽 위 상자에는 호출 횟수와 누적 시간이 쌓입니다. 버튼으로 n을 2로 바꾸면 정답 c1(1단계 3위)이 후보 밖이라 reranker가 한 번도 보지 못하고, n이 3 이상이면 후보에 들어와 1등으로 올라옵니다. 일시정지와 이전·다음으로 한 단계씩 볼 수 있습니다.

## agentic RAG

기본 RAG는 검색을 코드가 고정된 순서로 부릅니다. agentic RAG는 검색을 tool로 주고 모델이 부릅니다. 모델이 검색어를 정하고, 결과를 읽고, 더 찾을지 답할지 고릅니다. 뼈대는 이런 루프입니다. 모델 응답에 search 호출이 있으면 검색해 결과를 <Term>messages</Term>에 붙이고 모델을 다시 부르며, 호출이 없으면 그 응답이 최종 답이라 루프가 끝납니다.

```python
messages = [user_question]
for _ in range(MAX_STEPS):
    reply = llm(messages, tools=[search])
    messages.append(reply)
    if not reply.tool_calls:      # 검색 없이 낸 답이 최종 답
        break
    for call in reply.tool_calls:
        messages.append(tool_result(search(call.query)))
```

"연차 규정을 관리하는 팀의 팀장은 누구인가요?"는 첫 검색에서 팀 이름을 알아야 둘째 검색어를 쓸 수 있어서 이 구조가 맞습니다. `MAX_STEPS`가 검색 횟수 상한입니다.

비용은 검색 횟수에 비례해 늘어납니다. 검색이 \(t\)번이면 모델 호출은 \(t + 1\)번입니다. 마지막 호출이 답을 내기 때문입니다. 모델 호출 한 번이 2,000ms, 검색 한 번이 100ms이고 \(t = 3\)이면 이렇습니다.

```text
모델 호출  (3 + 1) × 2,000ms = 8,000ms
검색       3 × 100ms         =   300ms
합계                           8,300ms
기본 RAG   1 × 2,000ms + 1 × 100ms = 2,100ms
8,300 ÷ 2,100 = 3.95  →  약 4배
```

## 정리

1. 새 기법은 같은 질문 모음으로 전후를 잼
   - hybrid가 임베딩만 쓸 때보다 나빠지는 경우가 있음. 위 "휴가 일수"가 그 예
   - DPR 논문은 학습한 임베딩 검색이 BM25보다 정확했다고, EntityQuestions 논문은 개체 중심 질문에서 임베딩이 크게 나빴다고 보고. 어느 쪽이 나은지는 질문과 데이터에 달려 있으니 내 질문 모음으로 재서 정함
2. reranking은 후보 밖 정답을 살리지 못함
   - 후보에 정답이 없는 누락([벡터 인덱스](./vector-index.md))은 못 고치고, 후보 안에서 순서가 밀린 순서 오류만 고침. 정답이 1단계 120위인데 후보를 100개만 받으면 끝까지 못 찾음
   - n은 recall@n(상위 n개 안에 정답이 든 질문의 비율)으로 정하고, 호출 수가 n에 비례해 늘어난다는 점을 지연 예산에 넣음
   - m을 줄이면 prompt는 짧아지지만 정답이 m 밖으로 밀리면 생성에 전달되지 못함
3. 검색 횟수를 모델에 맡기면 지연이 빠르게 늚
   - 검색 t번이면 모델 호출은 t+1번이라, 위 예(t=3)는 기본 RAG의 약 4배
   - 단일 호출에 검색 결과를 붙이고 prompt에 예시를 몇 개 넣어 다듬는 것으로 충분한 경우가 많음. 필요하면 검색 횟수 상한을 둠
4. 검색과 생성을 따로 평가
   - 검색은 <Term>recall@k</Term>, 생성은 그 청크가 있을 때 답이 근거를 따랐는지로 잼
   - 끝에서 끝 정확도만 보면 검색 실패가 가려짐. → [RAG 평가](../evaluation/rag-evaluation.md), [검색 지표](../evaluation/retrieval-metrics.md)

## 퀴즈

<Quiz items={[
  {ask: 'RRF(k=60)에서 문서 X는 키워드 1위이고 임베딩 목록에는 없습니다. 문서 Y는 키워드 5위, 임베딩 5위입니다. 어느 쪽이 앞섭니까?', opts: ['X. 한 목록에서 1위이기 때문이다', 'Y. 두 목록에서 모두 점수를 받기 때문이다', '동점이다'], ans: 1, why: 'X는 1/61 = 0.0164이고 Y는 1/65 + 1/65 = 0.0308입니다. 한쪽에서만 높은 문서보다 두 목록에 모두 오른 문서가 앞서기 쉽습니다.'},
  {ask: '후보 100개를 reranking합니다. 정답 청크가 1단계 검색에서 120위였다면 어떻게 됩니까?', opts: ['reranking이 1등으로 올려 준다', '후보 밖이라 reranking이 보지 못한다', '후보를 160개로 늘리면 반드시 1등이 된다'], ans: 1, why: 'reranking은 후보 안의 순서만 바로잡습니다. 후보를 120 넘게 넓히면 정답이 후보에 들어오지만 1등이 된다는 보장은 없고, 호출 수만 늘어납니다.'},
  {ask: '검색 시간 100ms, 모델 호출 2,000ms인 에이전트가 검색을 3번 부르면 지연은 기본 RAG(한 번 검색, 한 번 호출)의 몇 배에 가깝습니까?', opts: ['약 1.5배', '약 4배', '약 10배'], ans: 1, why: '모델 호출이 4번이라 4 × 2000 + 3 × 100 = 8,300ms이고 기본 RAG는 2,100ms입니다. 검색 시간보다 모델 호출 횟수가 지연을 좌우합니다.'},
]} />

## 영상으로 보기

- [실전! RAG 고급 기법 - Retriever (2)](https://www.youtube.com/watch?v=ehP4vphl_Us): 모두의AI, 약 22분

<details>
<summary>더 깊이: BM25, query rewriting, HyDE, agentic RAG 정의</summary>

BM25는 단어 빈도와 희귀도(idf)를 쓰는 점수입니다. 질문 단어 \(t\)마다 청크 \(D\)에서 아래를 더합니다. Lucene과 Elasticsearch의 기본값은 \(k_1 = 1.2\), \(b = 0.75\)입니다.

\[
\mathrm{score}(D, Q) = \sum_{t \in Q} \mathrm{idf}(t) \cdot \frac{f(t, D)\,(k_1 + 1)}{f(t, D) + k_1\left(1 - b + b\,\frac{|D|}{\mathrm{avgdl}}\right)}
\]

- \(f(t, D)\)는 단어 \(t\)가 청크 \(D\)에 나오는 횟수, \(|D|\)는 청크 길이, avgdl은 청크 평균 길이입니다. \(\mathrm{idf}(t)\)는 단어가 드물수록 큰 값(전체 청크 수 \(N\)과 \(t\)가 든 청크 수 \(n_t\)로 \(\log\frac{N}{n_t}\) 꼴, \(\log\)는 큰 비율을 완만하게 줄이는 함수)이고 \(k_1\)은 같은 단어가 여러 번 나올 때 점수가 얼마나 빨리 포화하는지, \(b\)는 긴 청크에 얼마나 불이익을 줄지 정하는 값입니다.
- **query rewriting**: 검색 질의가 필요한 지식과 어긋나는 일이 흔해서 LLM이 질의를 다시 쓰게 합니다(Ma 외, 2023). 대화 속 "그건 며칠이에요?"처럼 맥락에 기댄 질문에 효과가 있고, 재작성이 뜻을 바꾸면 검색도 엇나갑니다.
- **HyDE**: LLM이 질문에 대한 가상의 문서를 쓰게 하고 그 임베딩으로 실제 문서를 찾습니다(Gao 외, 2022). 가상 문서는 틀린 사실을 담을 수 있어 검색 질의로만 쓰고 근거로는 쓰지 않습니다. 논문 표에서 HyDE는 관련도 정답 없이 BM25보다 높았지만 정답으로 학습한 DPR과 ANCE보다는 낮았습니다.
- **agentic RAG**: 정의가 문헌마다 다릅니다. ReAct는 추론과 행동을 번갈아 하고, IRCoT는 추론 문장마다 검색을 끼우며, FLARE는 확신이 낮을 때 검색하고, Self-RAG는 반성 token으로 검색 여부를 정합니다. 이 글은 모델의 출력이 다음 검색의 횟수나 내용을 정하는 반복 구조를 넓게 가리킵니다.
- Anthropic의 Contextual Retrieval 글은 자체 평가에서 contextual embedding과 contextual BM25를 합친 설정은 상위 20개에서 정답을 놓친 비율이 2.9%였고, 150개를 가져와 reranking으로 20개로 줄이면 1.9%였다고 밝혔습니다. 한 회사의 설정에서 나온 값입니다.

앞 단계는 [검색](./retrieval.md), [그라운딩](./grounding.md)입니다. 지식 그래프를 따라가는 검색은 [지식 그래프](./graph/knowledge-graph.md)와 [GraphRAG](./graph/graph-rag.md)에서 다룹니다. BM25는 [TF-IDF](../nlp/tf-idf.md)와 같은 계열이고, 재정렬에 쓰는 cross-encoder는 [BERT](../nlp/bert.md)와 이어집니다.

참고 자료

- Cormack, Clarke, Büttcher, Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods, SIGIR 2009. http://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf
- Robertson, Zaragoza, The Probabilistic Relevance Framework: BM25 and Beyond, 2009. https://doi.org/10.1561/1500000019
- Karpukhin 외, Dense Passage Retrieval, EMNLP 2020. https://arxiv.org/abs/2004.04906
- Sciavolino 외, Simple Entity-Centric Questions Challenge Dense Retrievers, EMNLP 2021. https://arxiv.org/abs/2109.08535
- Nogueira, Cho, Passage Re-ranking with BERT, 2019. https://arxiv.org/abs/1901.04085
- Anthropic, Introducing Contextual Retrieval, 2024. https://www.anthropic.com/news/contextual-retrieval
- Ma 외, Query Rewriting for Retrieval-Augmented Large Language Models, EMNLP 2023. https://arxiv.org/abs/2305.14283
- Gao 외, Precise Zero-Shot Dense Retrieval without Relevance Labels (HyDE), 2022. https://arxiv.org/abs/2212.10496
- Anthropic, Building effective agents, 2024. https://www.anthropic.com/engineering/building-effective-agents
- Singh 외, Agentic Retrieval-Augmented Generation: A Survey on Agentic RAG, 2025. https://arxiv.org/abs/2501.09136
- Yao 외, ReAct, ICLR 2023. https://arxiv.org/abs/2210.03629
- Trivedi 외, IRCoT, ACL 2023. https://arxiv.org/abs/2212.10509
- Jiang 외, FLARE, EMNLP 2023. https://arxiv.org/abs/2305.06983
- Asai 외, Self-RAG, 2023. https://arxiv.org/abs/2310.11511
- Es 외, Ragas, 2023. https://arxiv.org/abs/2309.15217

</details>
