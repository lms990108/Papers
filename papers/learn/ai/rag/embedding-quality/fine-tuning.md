---
title: 임베딩 파인튜닝 (embedding fine-tuning)
sidebar_position: 6
sidebar_custom_props:
  short: 임베딩 fine-tuning
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import FineTuningJargonMiss from '@site/src/components/viz/rag/embedding/FineTuningJargonMiss';
import FineTuningInBatch from '@site/src/components/viz/rag/embedding/FineTuningInBatch';
import Term from '@site/src/components/Term';

임베딩 fine-tuning은 이미 학습된 <Term>임베딩</Term> 모델을 내 질문과 정답 <Term>청크</Term>의 쌍으로 조금 더 학습시켜 내 문서에서 질문 벡터와 정답 청크 벡터가 더 가까워지게 만드는 일입니다. LLM [파인튜닝](../../nlp/fine-tuning.md)은 말투와 출력 형식을 가중치에 새기고 임베딩 fine-tuning은 벡터 공간에서 무엇이 무엇과 가까운지를 고칩니다. 글을 생성하는 학습이 아니라 "이 질문의 짝은 이 청크"를 맞히는 짝 맞추기 학습이라서 오차를 계산하는 방식도 다릅니다.

이 페이지는 사내 문서 검색 시스템을 예로 씁니다. `indexer`가 문서를 약 500 <Term>token</Term> 청크로 나눠 BGE-M3로 임베딩하고 Elasticsearch 인덱스 `docs-v1`에 넣습니다. `agent-api`는 <Term>BM25</Term>와 kNN을 섞은 하이브리드 검색으로 상위 청크를 찾습니다. 문서는 20만 건, 청크는 100만 개이고 평가용 질문-정답 세트(<Term>golden set</Term>)가 200개 있습니다.

이런 상황에서 쓰입니다.

- **사내 용어가 들어간 질문이 계속 빗나감**: 직원은 "노트북 가져가기"라고 묻는데 규정에는 "전산 자산 반출"이라고 적혀 있는 경우입니다.
- **다른 방법을 다 써 봤는데 목표에 못 미침**: 하이브리드 검색, 리랭커, 입력 다듬기를 넣고도 golden set의 recall이 오르지 않을 때입니다.
- **오픈 가중치 모델을 직접 서빙 중**: 가중치를 내려받을 수 있어야 학습할 수 있습니다. API 모델은 이 방식으로 학습할 수 없고 공급사가 임베딩 fine-tuning을 따로 제공하는지 확인해야 합니다.

## 문제점

직원이 `agent-api`에 "해외 출장 갈 때 노트북 가져가려면 뭘 해야 해?"라고 물었습니다. 정답은 IT 규정의 "전산 자산 반출 신청" 청크입니다. 아래 그림은 BGE-M3로 이 질문을 검색했을 때 kNN 상위 결과입니다. 점수와 순위는 설명용 값입니다.

<FineTuningJargonMiss />

상위 다섯 개는 모두 "출장"이나 "노트북"이 들어간 청크이고, 정답은 9위에 있습니다. 정답 청크에는 "출장"도 "노트북"도 나오지 않습니다. 이 회사에서 노트북은 "전산 자산"이고 회사 밖으로 가져가는 일은 "반출"이라는 것을 모델이 모릅니다. 모델은 공개 웹 글로 학습했고 거기서 "노트북"과 "전산 자산"이 같은 것을 가리키는 일은 드뭅니다.

BM25도 도움이 안 됩니다. 질문과 정답 청크에 겹치는 단어가 없기 때문입니다. 리랭커는 상위 50개 안에 정답이 있을 때 순서를 고쳐 주지만 리랭커도 사내 용어를 모르기는 마찬가지입니다. 이런 질문이 몇 건이면 질의 확장 사전으로 막을 수 있습니다. 사내 용어가 수백 개이고 질문 표현이 매번 다르면 사전으로 따라가기 어렵습니다. 이때 질문-정답 쌍을 모아 모델에게 "이 회사에서는 이 둘이 가깝다"를 직접 가르치는 것이 fine-tuning입니다.

## fine-tuning 전에 볼 것

fine-tuning은 비쌉니다. 학습 데이터를 만들어야 하고 GPU가 필요하고, 무엇보다 학습이 끝나면 청크 100만 개를 모두 다시 임베딩해야 합니다(뒤의 [전체 재임베딩](#fine-tuning-뒤에는-전체-재임베딩) 절). 그래서 증상을 먼저 나눠 보고 더 싼 방법으로 풀리는지 확인합니다.

| 증상 | 먼저 볼 것 |
| --- | --- |
| 규정 번호, 제품 코드처럼 글자가 그대로 일치해야 하는 질문을 놓침 | BM25 하이브리드 → [필터·하이브리드 검색](../operations/filtered-hybrid-search.md) |
| 상위 50개 안에는 정답이 있는데 10위 밖으로 밀림 | 리랭커 → [고급 RAG](../advanced-rag.md), [서빙](../operations/embedding-reranker-serving.md) |
| 청크만 봐서는 무슨 문서인지 모름, 접두어를 빠뜨림 | 청크에 제목 붙이기, 접두어 맞추기 → [입력 다듬기](./input-quality.md) |
| 자주 쓰는 약어 몇십 개가 문제 | 질의 확장 사전 → [입력 다듬기](./input-quality.md) |
| 사내 표현과 문서 표현이 체계적으로 다르고, 상위 50개에도 정답이 없음 | fine-tuning |

내 질문들이 표의 어느 줄에 해당하는지는 숫자로 확인할 수 있습니다. golden set 200개로 recall@10과 recall@50을 같이 잽니다([내 데이터로 품질 재기](./measuring-quality.md)). 예를 들어 recall@10이 142/200 = 0.71이고 recall@50이 150/200 = 0.75라고 합시다. 50위 안에 정답이 있지만 10위 밖인 질문은 150 − 142 = 8개뿐입니다. 이 8개는 리랭커가 살릴 수 있습니다. 나머지 200 − 150 = 50개는 50위 안에도 정답이 없어서 리랭커가 손댈 수 없습니다. 이 50개를 하나씩 읽어 31개가 사내 용어 때문이라면 fine-tuning 후보입니다. 어느 칸에 몇 개가 떨어지는지 세면 어디에 먼저 돈을 쓸지가 보입니다. 실패 유형을 나누는 법은 [임베딩 검색이 놓치는 것](./retrieval-failures.md)에 있습니다.

## 학습 데이터: 질문과 정답 청크의 쌍

학습 데이터 한 건은 질문 하나와 그 질문의 정답 청크 하나입니다. 질문 쪽을 anchor, 정답 쪽을 positive라고 부릅니다. 틀린 청크(negative)를 하나 더 붙인 세 칸짜리도 씁니다. negative는 뒤의 hard negative 절에서 다룹니다.

| question (anchor) | positive | negative (선택) |
| --- | --- | --- |
| 해외 출장 갈 때 노트북 가져가려면? | 전산 자산을 사외로 반출하려면 IT포털에서 반출 신청을 하고 부서장 승인을 받는다. … | 해외 출장 경비는 귀국 후 7일 이내에 정산한다. … |
| 팀장 선에서 끝나는 품의 금액은? | 위임전결 기준표: 500만 원 이하 구매는 팀장 전결로 한다. … | 구매 요청서는 구매팀 양식을 쓴다. … |
| 안 쓴 연차 내년으로 넘어가? | 미사용 연차는 다음 해로 이월되지 않으며 연차 수당으로 정산한다. … | 경조 휴가는 사유 발생일부터 쓴다. … |

질문은 직원이 실제로 쓰는 말투여야 합니다. 정답 청크의 문장을 그대로 옮긴 질문은 단어가 겹쳐서 원래 모델도 이미 잘 찾습니다. 배울 것이 없는 데이터입니다.

쌍을 얻는 곳은 세 군데입니다.

- **검색 로그**: `agent-api`가 남긴 질문, LLM에게 넘긴 청크, LLM이 답에서 인용한 청크, 사용자의 좋아요·싫어요를 모읍니다. 좋아요를 받고 인용된 청크를 positive로 씁니다. 다만 로그에는 지금 모델이 이미 찾은 정답만 남습니다. 고치고 싶은 것은 지금 모델이 못 찾는 질문인데, 그 질문들은 로그에서 positive가 비어 있습니다. 싫어요를 받은 질문은 사람이 정답 청크를 찾아 붙여야 하고 이 몇백 건이 가장 값진 데이터입니다.
- **LLM 합성**: 청크를 하나씩 LLM에 주고 "이 청크로 답할 수 있는 질문을 직원이 쓰는 말로 두 개 써라. 청크의 단어를 그대로 쓰지 마라"라고 시킵니다. 청크 5,000개에서 질문 10,000개를 얻는 식으로 양을 빨리 늘릴 수 있습니다. 합성한 뒤에는 거릅니다. 청크와 겹치는 단어 비율이 높은 질문, 청크 하나만으로는 답할 수 없는 질문(LLM에게 다시 판정시킵니다)을 빼고 50건쯤은 사람이 읽어 봅니다.
- **이미 있는 문답**: 헬프데스크 티켓에 담당자가 규정 링크를 붙여 답한 기록, 사내 FAQ가 있으면 그대로 쌍이 됩니다.

학습 데이터와 평가 데이터는 반드시 나눕니다. golden set 200개의 질문은 물론이고, golden set의 정답 청크가 학습 데이터의 positive로 들어가도 점수가 부풀려집니다. 모델이 그 청크를 외우기 때문입니다. 그래서 문서(`doc_id`) 단위로 나눕니다. golden set 정답이 나온 문서의 청크는 학습에서 빼고 학습 쌍의 일부를 다시 문서 단위로 떼어 학습 중 점검용 dev 세트를 만듭니다. 나누는 원칙은 [데이터 나누기](../../machine-learning/data-split.md)와 같습니다.

## 대조 학습: in-batch negatives

학습이 가르치는 것은 "질문 벡터는 자기 정답 청크와 가장 가깝고 다른 청크와는 멀어야 한다"입니다. 이렇게 맞는 짝은 당기고 틀린 짝은 밀어내는 학습을 대조 학습이라고 부르고 그 오차를 <Term>contrastive loss</Term>라고 합니다.

밀어낼 "다른 청크"를 따로 준비하지 않아도 됩니다. 학습은 쌍을 여러 개 묶은 <Term>batch</Term> 단위로 도는데, 같은 batch에 든 다른 질문의 정답 청크를 내 질문의 틀린 청크로 씁니다. 이것을 <Term>in-batch negatives</Term>라고 부릅니다. batch에 쌍이 32개면 질문마다 정답 1개와 틀린 청크 31개가 공짜로 생깁니다. sentence-transformers에서 이 방식의 오차가 `MultipleNegativesRankingLoss`입니다.

batch 크기를 4로 줄여 따라가 보겠습니다. 질문 q1~q4와 각 정답 청크 p1~p4가 한 batch에 들었습니다. 아래 그림은 질문 4개와 청크 4개를 모두 짝지어 <Term>코사인 유사도</Term>를 잰 4×4 표입니다. 대각선 칸이 맞는 짝입니다. 값은 설명용입니다.

<FineTuningInBatch />

한 행이 질문 하나입니다. 학습은 행마다 "네 개 중 내 짝이 어느 것인가"를 고르는 4지선다 문제를 냅니다.

**첫 단계.** 표를 그대로 쓰면 차이가 너무 작습니다. q1 행은 0.62, 0.55, 0.30, 0.20이고 정답 칸(0.62)이 1등인데도 <Term>소프트맥스</Term>로 확률을 만들면 정답 확률이 0.30밖에 안 됩니다. 코사인은 −1에서 1 사이라 칸끼리 차이가 1도 안 되기 때문입니다. 그래서 모든 칸에 scale을 곱합니다. 기본값은 20이고 공식 문서는 scale = 1 / <Term>temperature</Term>라고 설명하므로 temperature 0.05와 같습니다.

```text
q1 행 × 20 = 12.4, 11.0, 6.0, 4.0
```

**둘째 단계.** 소프트맥스로 정답 칸의 확률을 구합니다. 정답 칸 12.4를 기준으로 각 칸의 차이를 지수로 바꾸면 계산이 쉽습니다.

```text
e^(12.4−12.4) = 1,   e^(11.0−12.4) = e^(−1.4) = 0.247
e^(6.0−12.4) = 0.0017,   e^(4.0−12.4) = 0.0002
정답 확률 = 1 ÷ (1 + 0.247 + 0.0017 + 0.0002) = 1 ÷ 1.249 = 0.801
```

**셋째 단계.** 오차는 정답 확률에 마이너스 로그를 씌운 값입니다. 정답 확률이 1이면 0이고 작을수록 커집니다. 분류에서 쓰는 <Term>cross entropy</Term>와 같은 식입니다.

```text
q1 오차 = −ln 0.801 = 0.222
```

**넷째 단계.** q2 행은 사정이 다릅니다. 질문 "해외 출장 갈 때 노트북 가져가려면?"의 정답 p2(전산 자산 반출)가 0.51인데, q1의 정답인 p1(출장 경비 정산)이 0.58로 더 높습니다. 그림에서 빨간 칸입니다.

```text
q2 행 × 20 = 11.6, 10.2, 5.0, 6.6        (정답은 둘째 칸 10.2)
e^(11.6−10.2) = e^(1.4) = 4.055,   e^0 = 1,   e^(−5.2) = 0.0055,   e^(−3.6) = 0.0273
정답 확률 = 1 ÷ (4.055 + 1 + 0.0055 + 0.0273) = 1 ÷ 5.088 = 0.197
q2 오차 = −ln 0.197 = 1.627
```

**다섯째 단계.** q3, q4 행은 정답 칸이 다른 칸보다 훨씬 커서 오차가 0.002, 0.006 정도입니다. batch 오차는 네 행의 평균입니다.

```text
(0.222 + 1.627 + 0.002 + 0.006) ÷ 4 = 0.464
```

오차의 대부분이 q2 행에서 나옵니다. 그래서 이 batch의 학습은 주로 q2 벡터를 p2 쪽으로 당기고 p1에서 떼어 놓는 방향으로 가중치를 고칩니다. 이미 잘 맞히는 q3, q4는 거의 건드리지 않습니다. 같은 일이 수천 batch에서 반복되면 "노트북 가져가기"와 "전산 자산 반출"이 가까워집니다.

batch 크기에 대해 알아 둘 것이 셋 있습니다.

- **batch가 클수록 틀린 청크가 많습니다.** 4면 3개, 32면 31개, 128이면 127개입니다. 비교 대상이 많을수록 문제가 어려워져 학습에 도움이 되는 경우가 많습니다. 대신 GPU 메모리를 더 씁니다.
- **gradient accumulation으로는 틀린 청크가 늘지 않습니다.** 작은 batch 여러 번의 기울기를 모아 한 번에 반영하는 기법인데, 오차는 작은 batch 안에서 따로 계산됩니다. 32씩 16번 모아도 질문마다 틀린 청크는 31개입니다. 메모리 안에서 batch 자체를 키우려면 `CachedMultipleNegativesRankingLoss`를 씁니다. 공식 문서는 이 오차가 같은 계산을 캐시로 나눠 해서 추가 메모리 없이 훨씬 큰 batch를 쓰게 해 준다고, 대신 조금 느리다고 설명합니다.
- **같은 텍스트가 한 batch에 두 번 들면 안 됩니다.** 같은 청크가 두 질문의 정답으로 같은 batch에 들어가면, 한 질문 입장에서는 자기 정답이 틀린 청크 칸에도 있게 됩니다. 학습 설정의 `batch_sampler=BatchSamplers.NO_DUPLICATES`가 이것을 막습니다.

## hard negative 채굴

in-batch negatives는 무작위로 섞인 다른 질문의 정답이라 대부분 쉽습니다. 연차 질문에 법인카드 청크가 틀린 짝으로 붙으면 모델은 이미 둘을 구분합니다. 위 예에서 q3, q4 행의 오차가 0.002, 0.006이었던 것처럼, 쉬운 틀린 청크에서는 배울 것이 거의 없습니다. 배울 것이 많은 쪽은 q2 행의 p1처럼 비슷해 보이지만 틀린 청크입니다. 이런 청크를 <Term>hard negative</Term>라고 부릅니다.

hard negative는 원래 모델로 찾습니다. 학습 질문마다 원래 모델로 청크 전체를 검색해 상위 몇십 개를 받고 그중 정답이 아닌 것을 고릅니다. 고른 청크를 세 번째 열(negative)에 넣으면 `MultipleNegativesRankingLoss`가 in-batch negatives에 더해 이 청크도 틀린 짝으로 씁니다. batch 32에 negative 열이 하나면 질문마다 틀린 청크가 in-batch 31개와 hard negative 32개(batch 안 모든 질문의 negative 열)로 63개가 됩니다.

sentence-transformers에는 이 작업을 하는 함수가 있습니다.

```python
from sentence_transformers import SentenceTransformer
from sentence_transformers.util import mine_hard_negatives

base = SentenceTransformer("BAAI/bge-m3")
triplets = mine_hard_negatives(
    pairs,                    # question, positive 두 열짜리 Dataset
    base,
    corpus=corpus_texts,      # 후보로 쓸 청크 텍스트 목록
    range_min=10,             # 상위 10위까지는 건너뜀
    range_max=50,             # 50위까지만 봄
    relative_margin=0.05,     # 정답 점수에 너무 가까운 후보는 버림
    num_negatives=1,
    sampling_strategy="random",
    output_format="triplet",
    use_faiss=True,
)
```

`range_min=10`으로 상위 10개를 건너뛰는 이유가 다음 함정입니다.

### false negative 함정

hard negative로 뽑은 청크가 사실은 정답인 경우가 있습니다. 이것을 <Term>false negative</Term>라고 부릅니다. 사내 문서에서는 특히 흔합니다. 같은 규정이 규정집과 게시판 공지에 둘 다 있고, 해마다 개정판이 쌓이고, 같은 안내가 부서마다 복사되어 있습니다.

질문 "안 쓴 연차 내년으로 넘어가?"의 positive는 2026년 규정집 청크이고 원래 모델 점수가 0.74입니다. 원래 모델로 검색하면 2위에 2025년 게시판 공지 "미사용 연차는 이월되지 않습니다"가 0.73으로 나옵니다. 이 공지도 정답입니다. 이것을 hard negative로 넣으면 모델은 "연차 이월" 질문을 연차 이월 안내에서 떼어 놓으라고 배웁니다. 이런 데이터가 쌓이면 품질이 오히려 떨어집니다.

`relative_margin=0.05`는 정답 점수에서 그 5%를 뺀 값보다 높은 후보를 버립니다.

```text
기준 = 0.74 − 0.74 × 0.05 = 0.74 − 0.037 = 0.703
2025년 공지 0.73  > 0.703 → 버림 (정답일 가능성이 큼)
"연차 수당 지급 기준" 0.62 < 0.703 → hard negative로 씀
```

margin 하나로 다 막히지는 않아서 다음 방법을 함께 씁니다.

- **같은 문서와 중복 문서 빼기**: positive와 `doc_id`가 같은 청크, 텍스트 해시가 같거나 거의 같은 청크(<Term>근접 중복</Term>)는 후보에서 뺍니다.
- **상위 몇 개 건너뛰기**: `range_min`으로 가장 비슷한 몇 개를 아예 보지 않습니다. 가장 어려운 negative를 버리는 대가가 있어서 데이터를 보고 정합니다.
- **다시 판정하기**: 함수의 `cross_encoder` 인자로 <Term>cross-encoder</Term> 점수를 다시 매기거나, LLM에게 "이 청크로 질문에 답할 수 있는가"를 묻게 해서 답할 수 있다는 후보를 뺍니다.
- **눈으로 보기**: 결과에서 50건을 뽑아 negative가 정말 틀린 답인지 읽어 봅니다. 10건 중 1건 넘게 정답이면 설정을 다시 봅니다.

in-batch negatives에도 같은 일이 생깁니다. 연차 이월을 묻는 질문 두 개가 서로 다른 청크(규정집, 공지)를 정답으로 달고 같은 batch에 들면, 한쪽의 정답이 다른 쪽의 틀린 짝이 됩니다. `NO_DUPLICATES`는 글자가 똑같은 텍스트만 막으므로 이런 경우는 못 막습니다. 카테고리가 같은 질문이 몰리지 않게 섞거나, 아래 details의 `GISTEmbedLoss`를 씁니다.

## sentence-transformers로 학습하기

<Term>sentence-transformers</Term>는 임베딩 모델을 불러오고 학습하는 Python 라이브러리입니다. 2026년 12월 기준 최신은 6.3.0(2026-11-11 배포)이고 v3부터 쓰는 `SentenceTransformerTrainer` 방식으로 학습합니다. 옛 예제의 `model.fit()`은 v3에서 이 방식으로 바뀐 이전 API입니다. v6.0 릴리스 노트에는 학습 API의 이름 변경이 없고 평가기 일부가 질문은 `encode_query`, 문서는 `encode_document`로 임베딩하도록 바뀌었다는 내용이 있습니다.

```python
from datasets import load_dataset
from sentence_transformers import (
    SentenceTransformer,
    SentenceTransformerTrainer,
    SentenceTransformerTrainingArguments,
)
from sentence_transformers.evaluation import InformationRetrievalEvaluator
from sentence_transformers.losses import MultipleNegativesRankingLoss
from sentence_transformers.training_args import BatchSamplers

model = SentenceTransformer("BAAI/bge-m3")

# 열 이름이 아니라 열 순서가 역할을 정한다: anchor, positive, negative
train = load_dataset("json", data_files="triplets_train.jsonl", split="train")
train = train.select_columns(["question", "positive", "negative"])

loss = MultipleNegativesRankingLoss(model)  # scale=20.0 (temperature 0.05)

# 학습 중 점검용 dev 세트: 문서 단위로 떼어 둔 질문
dev = InformationRetrievalEvaluator(
    queries=dev_queries,          # {qid: 질문}
    corpus=dev_corpus,            # {chunk_id: 청크 텍스트}
    relevant_docs=dev_relevant,   # {qid: {정답 chunk_id}}
    name="dev",
)

args = SentenceTransformerTrainingArguments(
    output_dir="out/bge-m3-ft",
    num_train_epochs=1,
    per_device_train_batch_size=32,
    learning_rate=2e-5,
    warmup_steps=50,
    bf16=True,
    batch_sampler=BatchSamplers.NO_DUPLICATES,
    eval_strategy="steps",
    eval_steps=50,
    save_strategy="steps",
    save_steps=50,
    save_total_limit=2,
    load_best_model_at_end=True,
    metric_for_best_model="eval_dev_cosine_ndcg@10",
)

trainer = SentenceTransformerTrainer(
    model=model,
    args=args,
    train_dataset=train,
    loss=loss,
    evaluator=dev,
)
trainer.train()
model.save_pretrained("out/bge-m3-ft/final")
```

코드에서 살펴볼 곳은 이렇습니다.

- **열 순서**: 공식 문서는 열 이름은 상관없고 순서만 중요하다고 적습니다. `doc_id` 같은 열이 남아 있으면 입력으로 취급되므로 `select_columns`로 필요한 열만 남깁니다. 순서가 틀려도 오류 없이 학습되고 결과만 망가집니다.
- **dev 세트와 golden set을 나눔**: `load_best_model_at_end`는 dev 점수가 가장 좋은 체크포인트를 고릅니다. golden set으로 체크포인트를 고르면 golden set에 맞춘 셈이 되어 최종 비교가 공정하지 않습니다. golden set은 마지막 비교에만 씁니다.
- **dev corpus**: 학습 중에 청크 100만 개를 매번 임베딩할 수는 없습니다. dev 질문의 정답 청크에 hard negative와 무작위 청크 2만 개쯤을 섞어 작은 corpus를 만듭니다. 점수 절대값은 실제 인덱스와 다르므로 학습 전후의 상대 비교에만 씁니다.
- **값들**: learning rate 2e-5, batch 32는 공식 예제와 블로그 예제에 나오는 값입니다. 출발점일 뿐이고 dev 점수를 보며 고칩니다.
- **접두어가 있는 모델**: multilingual-e5처럼 `query: `, `passage: ` 접두어를 쓰는 모델은 학습 때도 같은 접두어를 붙여야 합니다. 학습 설정의 `prompts` 인자로 열마다 접두어를 줄 수 있습니다. BGE-M3는 모델 카드에 질의 지시문이 필요 없다고 적혀 있습니다.

## 데이터 양과 GPU

필요한 데이터 양은 정해진 값이 없습니다. 확인한 예는 이렇습니다.

- Philipp Schmid의 2024년 블로그 예제는 LLM으로 합성한 질문-문맥 쌍 약 6,300개로 bge-base-en-v1.5(파라미터 1억 900만 개)를 학습했습니다. 24GB GPU(A10G) 한 장에서 4 epoch에 약 3분 26초 걸렸고 그 데이터의 테스트 세트에서 nDCG@10이 0.768에서 0.825로 올랐다고 보고합니다. 그 데이터에서 나온 결과이고 내 데이터에서도 같은 폭으로 오른다는 뜻은 아닙니다.
- sentence-transformers 학습 개요 문서의 예제는 공개 데이터 10만 행으로 학습합니다.

수천 쌍으로 시작해 dev 점수가 더 오르지 않을 때까지 늘려 보는 것이 무난합니다. 이 페이지 예에서는 합성 쌍 5,000개와 사람이 정답을 붙인 실패 질문 300개로 시작한다고 하겠습니다(설명용 값). batch 32면 5,300 ÷ 32 ≈ 166 step이 1 epoch입니다.

GPU 메모리는 [파인튜닝](../../nlp/fine-tuning.md)의 계산을 그대로 씁니다. 전체 가중치를 Adam으로 학습하면 파라미터 하나에 약 16바이트(가중치 2, 기울기 2, Adam 상태 8, fp32 사본 4)가 듭니다. 파라미터 6억 개(0.6B)급 모델이면 이렇습니다.

```text
600,000,000 × 16바이트 = 9,600,000,000바이트 ≈ 9.6GB
```

여기에 활성값이 더해집니다. 활성값은 batch 크기 × 입력 길이 × 열 수에 비례해 늘어납니다. triplet에 batch 32, 청크 512 token이면 텍스트 96개를 한 번에 통과시키므로, 실제로는 이쪽이 9.6GB보다 커지기 쉽습니다. 얼마인지는 모델과 설정에 따라 달라서 작은 batch로 한 번 돌려 재 봅니다. 메모리가 모자라면 batch를 줄이기보다 `CachedMultipleNegativesRankingLoss`의 `mini_batch_size`로 나눠 계산하는 쪽이 틀린 청크 수를 지킵니다.

## 과적합과 일반 질문 성능 확인

학습 데이터가 몇천 쌍이면 금방 외웁니다. 외운 모델은 학습한 사내 용어 질문은 잘 찾지만 평범한 말로 묻는 질문이나 학습 데이터에 없던 카테고리에서 오히려 나빠질 수 있습니다. 원래 능력을 잃는 <Term>catastrophic forgetting</Term>입니다. 그래서 평가 세트를 두 개 둡니다.

- **golden set 200개**: 사내 용어가 많이 든 실제 질문. 올리고 싶은 쪽입니다.
- **일반 질문 세트**: 용어 없이 평범하게 묻는 질문, 학습 데이터에 거의 없던 카테고리의 질문 100~200개. 떨어지면 안 되는 쪽입니다. 공개 한국어 검색 평가 세트를 같이 돌려도 됩니다([한국어 임베딩](./korean-embedding.md)).

epoch마다 두 세트를 재면 이런 표가 나옵니다. 값은 설명용입니다.

| 세트 (recall@10) | 학습 전 | 1 epoch | 3 epoch |
| --- | --- | --- | --- |
| golden set 200 | 0.71 | 0.82 | 0.84 |
| 일반 질문 150 | 0.80 | 0.79 | 0.72 |

3 epoch는 golden set에서 0.02를 더 얻고 일반 질문에서 0.07을 잃었습니다. 1 epoch를 고릅니다. 일반 질문이 0.01쯤 떨어진 것은 질문 150개 중 1~2개 차이라 흔들림일 수 있습니다. 이렇게 작은 차이는 질문별 결과를 봐서 판단합니다.

평균만 보지 않고 질문별로 나눕니다. 1 epoch 모델에서 golden set 200개 중 학습 전에는 놓치고 학습 후에 찾은 질문이 28개, 반대로 학습 전에는 찾았는데 학습 후에 놓친 질문이 6개라면, 6개를 하나씩 읽습니다. 같은 이유로 놓친 질문이 몰려 있으면(예: 특정 카테고리 전부) 학습 데이터에 그 카테고리를 밀어내는 hard negative가 잘못 들어갔을 수 있습니다.

## 학습 전후 비교

dev 점수가 올랐다고 끝이 아닙니다. 마지막 비교는 실제와 같은 조건에서 합니다. 청크 100만 개 전체를 새 모델로 임베딩한 인덱스에서, 실제 검색 방식(BM25 + kNN 하이브리드)으로 golden set과 일반 질문 세트를 돌립니다. 점수 계산과 비교 방법은 [내 데이터로 품질 재기](./measuring-quality.md)를 그대로 따릅니다.

이때 두 가지가 달라집니다.

- **유사도 점수의 분포**: 학습하면 정답 짝의 코사인이 전체적으로 올라가고 틀린 짝은 내려갑니다. 원래 모델에 맞춰 둔 점수 임계값(예: 0.5 미만은 "근거 없음")은 다시 정합니다([유사도 점수와 임계값](./similarity-scores.md)).
- **하이브리드 가중치**: 임베딩 쪽이 좋아지면 BM25와 섞는 비율도 다시 봅니다.

## fine-tuning 뒤에는 전체 재임베딩

fine-tuning한 모델은 새 모델입니다. 가중치가 바뀌었으니 같은 청크도 다른 벡터가 나오고 옛 벡터와 새 벡터를 한 인덱스에 섞을 수 없습니다. 질문을 새 모델로 임베딩하면서 옛 모델로 만든 청크 벡터와 비교하면 오류 없이 엉뚱한 결과가 나옵니다. 그래서 청크 100만 개를 모두 다시 임베딩해 새 인덱스 `docs-v2`를 만들고 검증한 뒤 alias를 옮깁니다.

비용을 대략 계산해 봅니다. 청크 100만 개 × 500 token = 5억 token입니다. 직접 서빙하는 GPU가 초당 청크 400개를 임베딩한다면(설명용 값) 이렇습니다.

```text
1,000,000 ÷ 400 = 2,500초 ≈ 42분
```

여기에 Elasticsearch 색인 시간, 두 인덱스를 동시에 두는 디스크, 비교 평가 시간이 더해집니다. 학습을 다시 할 때마다 이 과정을 반복하므로, 사내 용어가 자주 바뀌는 곳이라면 재학습 주기도 이 비용에 맞춰 정합니다. 전환 절차와 그동안 들어오는 문서 변경을 처리하는 방법은 [모델 교체와 품질 감시](./model-migration.md)에서 이어집니다.

학습한 모델에는 이름과 버전을 붙여 둡니다. `bge-m3-ft-20261218`처럼 바탕 모델과 학습 날짜를 넣고 학습 데이터 파일과 설정, dev·golden 점수를 함께 보관합니다. 몇 달 뒤 결과가 이상할 때 어떤 데이터로 학습한 모델인지 모르면 되돌릴 기준이 없습니다.

## 흔한 실수

- **golden set이 학습 데이터에 섞임**: 질문이 달라도 정답 청크가 겹치면 점수가 부풀려집니다. 문서 단위로 나눕니다.
- **열 순서가 바뀜**: positive가 anchor 자리에 들어가도 오류가 나지 않습니다. 학습 전에 `train[0]`을 출력해 순서를 눈으로 봅니다.
- **hard negative를 너무 위에서 뽑음**: 상위 1~2위는 정답의 다른 판본일 때가 많습니다. margin, `range_min`, 중복 제거를 같이 씁니다.
- **gradient accumulation으로 batch를 키웠다고 생각함**: in-batch negatives 수는 한 번에 통과시키는 batch 크기로 정해집니다.
- **학습과 서빙의 접두어가 다름**: 학습 때 `query: `를 붙였으면 서빙 때도 붙입니다. 색인 쪽과 질의 쪽 설정을 한 곳에서 읽게 합니다([서빙](../operations/embedding-reranker-serving.md)).
- **질의 쪽만 새 모델로 바꿈**: 색인이 옛 벡터 그대로면 검색이 망가집니다. 인덱스와 질의 모델은 같이 바꿉니다.
- **평균 점수만 봄**: 평균이 올라도 특정 카테고리가 통째로 나빠질 수 있습니다. 질문별 득실을 셉니다.

## 정리

1. fine-tuning은 질문-정답 청크 쌍으로 벡터 공간을 고치는 일
   - 사내 용어처럼 질문과 문서의 표현이 체계적으로 다를 때 효과가 있음
   - 하이브리드, 리랭커, 입력 다듬기로 안 풀리는 것을 확인한 뒤에 함. recall@10과 recall@50을 같이 재면 어느 쪽 문제인지 보임
2. 학습 데이터는 로그, LLM 합성, 기존 문답에서 얻음
   - 로그에는 지금 모델이 못 찾는 질문의 정답이 없어서 사람이 붙인 실패 사례가 값짐
   - golden set과는 문서 단위로 나눔
3. 대조 학습은 batch 안 다른 쌍을 틀린 짝으로 씀
   - 코사인 × scale 20 → 행마다 소프트맥스 → 정답 확률의 −ln이 오차. 정답이 1등인 행은 0.222, 틀린 청크가 더 높은 행은 1.627
   - batch가 클수록 틀린 짝이 많음. gradient accumulation으로는 늘지 않고 Cached 오차로 늘림
4. hard negative는 원래 모델의 상위 결과에서 뽑되 false negative를 거름
   - 사내 문서는 같은 내용의 판본이 많음. margin, 상위 건너뛰기, 중복 제거, 재판정을 같이 씀
5. 일반 질문 세트로 잃는 것을 같이 잼
   - golden set이 조금 더 오르는 대신 일반 질문이 크게 떨어지면 앞 epoch를 고름
6. 학습이 끝나면 청크 전체를 다시 임베딩하고 새 인덱스로 전환
   - 청크 100만 개, 초당 400개면 약 42분의 임베딩 시간에 색인과 평가가 더해짐. 재학습마다 되풀이됨

## 퀴즈

<Quiz items={[
  {ask: 'golden set 200개로 재니 recall@10이 0.70, recall@50이 0.93입니다. 다음에 먼저 해 볼 일은?', opts: ['임베딩 모델을 fine-tuning한다', '상위 50개를 리랭커로 다시 정렬한다', 'golden set을 늘린다'], ans: 1, why: '50위 안에는 질문의 93%가 정답을 갖고 있는데 10위 안에는 70%만 있습니다. (0.93 − 0.70) × 200 = 46개 질문은 정답이 이미 후보에 들어와 있고 순서만 밀렸습니다. 순서를 고치는 리랭커가 먼저이고, fine-tuning은 50위 안에도 정답이 없는 질문이 많을 때 봅니다.'},
  {ask: 'batch 크기 16에 gradient accumulation 8을 걸어 실질 batch 128로 학습합니다. MultipleNegativesRankingLoss에서 질문 하나가 보는 in-batch 틀린 청크는 몇 개입니까?', opts: ['127개', '15개', '8개'], ans: 1, why: '오차는 한 번에 통과시키는 batch 16 안에서 계산되므로 질문마다 틀린 청크는 16 − 1 = 15개입니다. accumulation은 기울기만 모아서 반영합니다. 틀린 청크를 늘리려면 CachedMultipleNegativesRankingLoss로 batch 자체를 키웁니다.'},
  {ask: '질문의 정답 청크 점수가 0.80입니다. relative_margin=0.05로 hard negative를 고를 때, 후보 A 0.77과 후보 B 0.70 중 negative로 쓰이는 것은?', opts: ['A만', 'B만', '둘 다'], ans: 1, why: '기준은 0.80 − 0.80 × 0.05 = 0.76입니다. 이보다 높은 A(0.77)는 정답의 다른 판본일 가능성이 커서 버리고, B(0.70)만 negative로 씁니다. margin을 두지 않으면 사내 문서의 중복 판본이 false negative로 들어가 모델이 정답을 밀어내도록 배웁니다.'},
]} />

<details>
<summary>더 깊이: 오차 식, GISTEmbed, Matryoshka, 참고한 문서</summary>

**MultipleNegativesRankingLoss의 식.** batch에 쌍이 \(n\)개이고 \(s\)가 scale, \(\cos(q_i, p_j)\)가 질문 \(i\)와 청크 \(j\)의 코사인일 때 질문 \(i\)의 오차는 다음과 같습니다. 본문의 단계 계산이 이 식입니다. InfoNCE라고도 부릅니다. hard negative 열이 있으면 분모의 합에 그 청크들도 들어갑니다.

\[
\ell_i = -\ln \frac{e^{s \cdot \cos(q_i, p_i)}}{\sum_{j=1}^{n} e^{s \cdot \cos(q_i, p_j)}}
\]

scale을 키우면(temperature를 낮추면) 점수 차이가 확대되어 가장 높은 틀린 짝에 오차가 몰립니다. 너무 키우면 학습이 불안정해질 수 있어서 기본값 20에서 시작합니다. 2026년 12월 문서 기준으로 이 오차에는 `directions`, `partition_mode`, `hardness_mode` 같은 인자도 생겼습니다. 기본값(`directions=("query_to_doc",)`)은 본문처럼 질문 쪽에서 청크를 고르는 방향만 씁니다.

**GISTEmbedLoss.** 학습 중에 따로 둔 guide 모델(보통 원래 모델이나 더 큰 모델)로 batch 안의 틀린 짝을 다시 점수 매기고, guide가 보기에 정답만큼 가까운 짝은 틀린 짝에서 뺍니다. in-batch false negative를 줄이는 방법입니다. 공식 문서 기준 기본값은 `temperature=0.01`, `margin_strategy="absolute"`, `margin=0.0`이고, 큰 batch를 위한 `CachedGISTEmbedLoss`도 있습니다. guide 모델도 계산해야 하므로 학습이 느려집니다.

**MatryoshkaLoss.** 벡터 앞쪽 일부(예: 1024칸 중 앞 256칸)만 잘라 써도 쓸 만하게 학습시키는 오차입니다. 다른 오차를 감싸서 씁니다. 블로그 예제는 이 방식으로 학습해 128칸 벡터가 원래 모델의 768칸보다 높은 점수를 냈다고 보고합니다. 차원을 줄여 저장 비용을 낮추려는 경우에 같이 검토합니다([양자화](../operations/quantization.md)).

**어댑터 학습.** LLM처럼 임베딩 모델에도 LoRA를 붙여 일부만 학습할 수 있습니다. 메모리는 줄지만, 학습 결과가 벡터를 바꾸는 것은 같아서 전체 재임베딩이 필요한 점은 달라지지 않습니다.

**false negative 연구.** NV-Retriever 논문(Moreira 외, 2024)은 정답 점수를 기준으로 후보를 거르는 positive-aware 채굴 방법들을 제안하고, 이것이 false negative를 줄여 학습을 빠르게 하고 검색 정확도를 높인다고 보고합니다. 본문의 `relative_margin`, `max_score`가 같은 생각입니다.

참고한 문서 (2026년 12월 확인)
- sentence-transformers PyPI (6.3.0, 2026-11-11): https://pypi.org/project/sentence-transformers/
- sentence-transformers v6.0.0 릴리스 노트: https://github.com/huggingface/sentence-transformers/releases/tag/v6.0.0
- Training Overview (열 순서, NO_DUPLICATES, 학습 예제): https://sbert.net/docs/sentence_transformer/training_overview.html
- Losses (MultipleNegativesRankingLoss, Cached, GISTEmbedLoss): https://sbert.net/docs/package_reference/sentence_transformer/losses.html
- mine_hard_negatives: https://sbert.net/docs/package_reference/util/hard_negatives.html
- BGE-M3 모델 카드: https://huggingface.co/BAAI/bge-m3
- Philipp Schmid, Fine-tune Embedding models for Retrieval Augmented Generation (2024-06-04): https://www.philschmid.de/fine-tune-embedding-model-for-rag
- NV-Retriever: https://arxiv.org/abs/2407.15831

</details>
