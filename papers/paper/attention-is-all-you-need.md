---
title: Attention Is All You Need
sidebar_position: 2
sidebar_custom_props:
  summary: "어텐션만으로 만든 번역 모델, 트랜스포머의 출발점"
  year: 2017
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, Illia Polosukhin. *NeurIPS*, 2017. [원문 PDF](https://arxiv.org/pdf/1706.03762)

## 세 줄 요약

1. <Term>순환 신경망</Term>과 <Term>합성곱</Term> 없이, <Term>어텐션</Term>만으로 만든 모델 트랜스포머(Transformer)를 제안한다.
2. 모든 <Term>token</Term> 쌍의 관계를 한 번에 계산해서 학습을 병렬로 돌릴 수 있다.
3. 기계 번역에서 기존 최고 성능을 넘으면서 학습 비용은 훨씬 적었다.

## 내용

### 풀려던 문제

당시 번역 같은 시퀀스 모델의 표준은 <Term k="장단기 메모리">LSTM</Term>이나 <Term>GRU</Term> 같은 순환 신경망으로 만든 <Term>encoder-decoder</Term>였다. 순환 신경망은 앞 token을 처리해야 다음 token을 처리할 수 있다. 그래서 한 문장 안에서는 병렬화가 안 되고, 문장이 길수록 학습이 느려지고 메모리가 모자란다. 먼 token끼리 정보가 오가려면 그 사이 단계를 모두 거쳐야 하는 것도 문제였다. 어텐션은 이미 쓰이고 있었지만 순환 신경망 위의 보조 장치였다. 이 논문은 그 보조 장치만으로 모델을 만들 수 있는지 묻는다. → [순환 신경망](../learn/ai/nlp/rnn.md)

### 순환, 합성곱, 어텐션 비교

길이 n, 표현 차원 d인 입력에서 층 하나를 비교한 표(논문 Table 1)다.

```text
                      층당 계산량     순서대로 해야 하는 단계    두 token 사이 최대 거리
셀프 어텐션            n²·d            1                          1
순환 신경망            n·d²            n                          n
합성곱 (커널 k)        k·n·d²          1                          log_k(n)
```

논문은 n이 d보다 작으면 <Term>셀프 어텐션</Term>이 순환보다 가볍다고 말한다. d = 512일 때 n = 100이면 어텐션은 100²×512 = 5.1M, 순환은 100×512² = 26.2M이다. n = 1,000이면 어텐션이 512M, 순환이 262M으로 뒤집힌다. 어텐션의 장점은 계산량이 아니라 순서대로 해야 하는 단계가 1이라는 점과, 먼 token끼리 바로 연결된다는 점이다.

### 구조

encoder와 decoder는 각각 같은 층 6개를 쌓는다. 모든 하위 층은 `LayerNorm(x + 하위층(x))` 형태의 <Term>잔차 연결</Term>로 감싸고, 차원은 512로 통일한다.

- **encoder 층**: <Term>멀티 헤드</Term> 셀프 어텐션, 그다음 위치별 <Term k="FFN">feed-forward 신경망</Term>.
- **decoder 층**: 앞 token만 보는 셀프 어텐션, encoder 출력을 읽는 어텐션, feed-forward 신경망.

그래서 어텐션은 세 가지로 쓰인다. encoder 셀프 어텐션은 <Term>query</Term>, <Term>key</Term>, <Term>value</Term>가 모두 이전 encoder 층에서 온다. decoder 셀프 어텐션은 i번째 위치가 i번째 이하만 보도록 뒤를 가린다. encoder-decoder 어텐션은 query는 decoder에서, key와 value는 encoder 출력에서 온다. 입력 token <Term>임베딩</Term>과 출력 직전의 변환은 같은 가중치 행렬을 나눠 쓴다. → [트랜스포머](../learn/ai/nlp/transformer.md)

### 어텐션 계산

\[
\mathrm{Attention}(Q, K, V) = \mathrm{softmax}\!\left(\frac{Q K^\top}{\sqrt{d_k}}\right) V
\]

멀티 <Term k="head">헤드</Term>는 이 계산을 \(h = 8\)벌 두고, 헤드마다 query, key, value를 서로 다른 행렬로 \(d_k = d_v = 512/8 = 64\)칸으로 줄여서 계산한 뒤 이어 붙인다. 헤드 수를 늘려도 칸이 나뉘므로 전체 계산량은 헤드 하나일 때와 비슷하다. → [어텐션](../learn/ai/nlp/attention.md)

### 작은 예: 왜 \(\sqrt{d_k}\)로 나누나

query와 key의 각 칸이 평균 0, 분산 1인 독립된 값이면, 둘의 곱을 더한 점수의 분산은 \(d_k\)다. \(d_k = 64\)이면 점수의 표준편차가 8이고, 두 token의 점수가 8 차이 나면 <Term>소프트맥스</Term>에서 한쪽이 다른 쪽의 \(e^8 \approx 2{,}981\)배가 된다. 비율이 한 칸에 몰려서 <Term>기울기</Term>가 거의 0이 되고 학습이 멈춘다. 8로 나누면 표준편차가 1로 돌아온다. → [소프트맥스](../learn/ai/machine-learning/softmax.md)

### 위치 정보와 FFN

어텐션은 순서를 모르므로 입력 임베딩에 위치별 벡터를 더한다. 논문은 sin과 cos 함수의 주기를 칸마다 다르게 둔 고정 벡터를 썼다.

\[
PE(pos, 2i) = \sin\!\left(pos / 10000^{2i/d_{model}}\right), \quad PE(pos, 2i+1) = \cos\!\left(pos / 10000^{2i/d_{model}}\right)
\]

학습되는 <Term k="위치 인코딩">위치 임베딩</Term>과 비교했을 때 <Term>BLEU</Term>가 거의 같았다(25.7 대 25.8). 고정 함수를 택한 이유는 학습 때 못 본 긴 길이로 확장될 수 있어서다. feed-forward는 \(\max(0, xW_1 + b_1)W_2 + b_2\)이고 안쪽 차원이 2048이다.

### 학습 설정

- **데이터**: <Term>WMT</Term> 2014 영어-독일어 약 450만 쌍(<Term>BPE</Term> 어휘 약 37,000), 영어-프랑스어 3,600만 문장(<Term>word-piece</Term> 32,000). 배치마다 원문과 번역문 token이 각각 약 25,000개다.
- **하드웨어**: P100 GPU 8개 한 대. 기본 모델은 한 step 0.4초, 100,000 step, 12시간. 큰 모델은 1.0초, 300,000 step, 3.5일.
- **옵티마이저**: <Term>Adam</Term>(\(\beta_1 = 0.9, \beta_2 = 0.98\)), 학습률은 처음 4,000 step 동안 선형으로 올리다가 step의 제곱근에 반비례해 줄인다(<Term>warmup</Term>).
- **<Term>정칙화</Term>**: 잔차 <Term>dropout</Term> 0.1(큰 영어-독일어 모델은 0.3)과 <Term>label smoothing</Term> 0.1. 논문은 label smoothing이 <Term k="퍼플렉서티">perplexity</Term>는 나쁘게 하지만 정확도와 BLEU는 올린다고 적는다.
- **추론**: <Term>beam</Term> 4, <Term>길이 페널티</Term> 0.6, 마지막 체크포인트 5개(큰 모델은 20개)의 평균.

### 결과

| 모델 | 영어-독일어 BLEU | 영어-프랑스어 BLEU |
| --- | --- | --- |
| GNMT + RL | 24.6 | 39.92 |
| ConvS2S | 25.16 | 40.46 |
| ConvS2S 앙상블 | 26.36 | 41.29 |
| Transformer (base) | 27.3 | 38.1 |
| Transformer (big) | 28.4 | 41.8 |

영어-독일어에서는 큰 모델이 <Term>앙상블</Term>을 포함한 기존 최고를 2 BLEU 넘게 앞섰다. 학습 연산량은 큰 모델이 \(2.3 \times 10^{19}\) <Term>FLOPs</Term>로, ConvS2S 앙상블의 \(1.2 \times 10^{21}\)보다 두 자릿수 가까이 적다. 번역이 아닌 영어 <Term>구문 분석</Term>(<Term>WSJ</Term> 23절)에서도 4층 모델이 정답 라벨만으로 91.3 F1, 대량의 라벨 없는 문장을 더하면 92.7 F1을 냈다.

## 정리

1. 어텐션은 순서를 모름
   - token 순서를 섞어도 각 token의 어텐션 결과는 같아서 위치 정보를 입력에 따로 더해야 함
   - 이후 모델은 고정 함수 대신 학습하는 방식이나 회전 방식으로 바꿈 → [셀프 어텐션](../learn/ai/nlp/self-attention.md)
2. decoder는 뒤를 가림
   - 학습 때는 정답이 입력에 이미 있으므로 뒤 token을 점수에서 가려야 학습과 생성이 같아짐
   - 이 가림 덕분에 앞 token의 key와 value를 저장해 재사용하는 <Term>KV cache</Term>가 가능 → [프리필과 디코드](../learn/ai/inference/prefill-decode.md)
3. 헤드는 많을수록 좋지 않음
   - 헤드 1개는 기본(8개)보다 BLEU가 0.9 낮았고, 32개는 25.4로 떨어짐(기본 25.8)
   - key 차원을 16이나 32로 줄이면 낮아지고 층 수와 차원은 클수록 좋았음. dropout을 빼면 24.6으로 크게 떨어져 정칙화가 중요

## 퀴즈

<Quiz items={[
  {ask: '입력 길이가 1,000 token이고 차원이 512일 때 층당 계산량은 어텐션과 순환 신경망 중 어느 쪽이 더 클까요?', opts: ['어텐션이 더 작다', '어텐션이 약 2배 더 크다', '같다'], ans: 1, why: '어텐션은 n²·d = 512M, 순환은 n·d² = 262M입니다. 어텐션이 빠른 이유는 계산량이 아니라 순서대로 해야 하는 단계가 1이라서 GPU에서 한꺼번에 돌릴 수 있기 때문입니다.'},
  {ask: 'query와 key를 sqrt(d_k)로 나누지 않으면 d_k가 클 때 어떤 일이 생기나요?', opts: ['점수가 0에 가까워진다', '소프트맥스가 한 칸에 몰려 기울기가 거의 사라진다', '계산이 느려진다'], ans: 1, why: '점수의 표준편차가 sqrt(d_k)로 커져서 차이가 크게 벌어지고, 소프트맥스가 거의 one-hot이 됩니다. 그러면 기울기가 작아 학습이 멈춥니다.'},
  {ask: '멀티 헤드 어텐션에서 헤드를 8개에서 32개로 늘리면 성능은 어떻게 되나요?', opts: ['계속 좋아진다', '논문 실험에서는 오히려 낮아졌다', '변하지 않는다'], ans: 1, why: 'Table 3에서 헤드 8개와 16개는 BLEU 25.8, 32개는 25.4였습니다. 헤드 하나가 보는 차원이 작아지기 때문에 너무 많이 나누면 손해입니다.'},
]} />

<details>
<summary>더 깊이: 모델 크기와 논문 안의 불일치</summary>

- 기본 모델은 층 6개, 은닉 512, feed-forward 2048, 헤드 8개이고 약 6,500만 파라미터다. 큰 모델은 은닉 1024, feed-forward 4096, 헤드 16개, 약 2억 1,300만 파라미터다.
- 논문은 어텐션 시각화에서 헤드마다 하는 일이 다르고 일부는 문장 구조나 대명사 지시와 관련된 것으로 보인다고 적는다.
- 영어-프랑스어 큰 모델의 점수는 본문에서 41.0, 초록과 표에서 41.8로 서로 다르게 적혀 있다.
- 논문이 꼽은 앞으로의 과제는 텍스트가 아닌 입력(이미지, 오디오, 영상)으로의 확장, 큰 입력을 위한 국소 어텐션, 생성을 덜 순차적으로 만드는 것이다.

</details>

## 리뷰

지금 LLM의 뼈대가 된 논문이다. 번역용 구조(encoder-decoder)로 쓰였지만 이후 decoder만 쓰는 모델과 encoder만 쓰는 모델로 갈라져 GPT와 BERT가 되었다. 어텐션 계산량이 입력 길이의 제곱으로 늘어난다는 한계도 이 논문부터 있었고, 논문이 이미 국소 어텐션을 대안으로 언급한다.
