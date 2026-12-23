---
title: 다음 token (next-token prediction)
sidebar_position: 35
mdx:
  format: mdx
---

import NextTokenLoop from '@site/src/components/viz/nlp/g5/NextTokenLoop';
import SentenceVsToken from '@site/src/components/viz/nlp/g7/SentenceVsToken';
import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

다음 token 예측은 지금까지의 <Term>token</Term>으로 다음 token의 비율을 만들고, 하나를 골라 이어 붙이는 일을 되풀이하는 방식입니다. <Term>LLM</Term>이 글을 만드는 기본 방식입니다.

에이전트를 만들 때 이 과정은 호출 파라미터로 나타납니다.

- **<Term>sampling</Term> 설정**: `temperature`, `top_p`, `top_k`가 비율에서 token을 고르는 방식을 정합니다.
- **출력 길이와 지연 시간**: token을 하나씩 만들기 때문에 출력이 길수록 오래 걸립니다. `max_tokens`와 <Term>stop sequence</Term>(이 문자열이 나오면 출력을 멈추게 하는 설정)가 멈추는 지점을 정합니다. → [프리필과 디코드](../inference/prefill-decode.md)
- **<Term>logprobs</Term>**: 고른 token의 비율을 돌려주는 옵션입니다. 분류나 라우팅의 신뢰도로 읽고 싶어지는 값입니다.
- **<Term>구조화 출력</Term>**: JSON이나 <Term k="tool calling">tool call</Term> 인자도 token을 하나씩 이어 쓴 결과입니다.

## 한계

LLM은 <Term>prompt</Term>를 받아 그 뒤에 올 글을 씁니다. 글은 token(단어 또는 단어 조각)이 이어진 열이고, 모델이 아는 token의 목록을 <Term>어휘</Term>라고 합니다. 문장을 통째로 한 번에 고르려고 하면 후보가 너무 많습니다. 어휘가 5만 개인 모델에서 20 token짜리 문장은 \(50{,}000^{20}\), 곧 약 \(10^{94}\)가지입니다(어휘 크기는 예입니다). 이 가운데 하나에 점수를 매기는 모델은 만들 수 없습니다.

그래서 문제를 쪼갭니다. "지금까지의 token이 주어졌을 때 다음 token 하나"만 고르면 선택지가 어휘 크기인 5만 개로 줄고, 문장은 이 선택을 되풀이해 이어 붙인 결과가 됩니다. 문장을 통째로 고르는 경우(그림 위쪽)와 달리 아래쪽은 token을 하나씩 고릅니다.

<SentenceVsToken />

그림 아래쪽의 선택 하나하나마다 모델은 다음 token의 비율을 만듭니다. 앞 token 몇 개 뒤에 나온 횟수를 세어 이 비율을 만드는 방법이 [언어 모델](./language-model.md)의 <Term k="n-gram">엔그램</Term>입니다. 이 문서의 방식은 그 비율을 [트랜스포머](./transformer.md)로 만듭니다. <Term>트랜스포머</Term>가 마지막 자리에 만든 <Term>벡터</Term>에서 어휘의 모든 token에 점수를 내고, 점수를 [소프트맥스](../machine-learning/softmax.md)로 비율로 바꿉니다.

## 학습과 생성

학습에서는 글을 한 칸 밀어 정답으로 씁니다. 사람이 <Term>레이블</Term>을 달지 않아도 어떤 글이든 "여기까지 읽고 다음에 온 token"이라는 문제와 정답이 생기므로 모아 둔 글을 그대로 학습에 쓸 수 있습니다. "오늘 날씨 좋다"에서 입력이 오늘, 날씨이면 정답은 날씨, 좋다입니다. 날씨 자리(입력이 날씨까지 왔고 정답은 좋다인 자리)에서 모델이 단어마다 낸 점수가 (오늘 0, 날씨 0, 좋다 2, 나쁘다 0)이라고 합시다(사전이 네 단어인 장난감 예입니다). [소프트맥스](../machine-learning/softmax.md)는 점수마다 \(e^{\text{점수}}\)를 구해 전체 합으로 나눕니다. \(e^0 = 1\)이 세 칸, \(e^2 \approx 7.389\)가 한 칸이라 합이 10.389이고, 좋다의 비율은 \(7.389 / 10.389 \approx 0.711\)입니다.

\[
E = -\log p(\text{정답}) = -\log 0.711 \approx 0.341
\]

\(p(\text{정답})\)은 모델이 정답 token(여기서는 좋다)에 준 비율이고, \(\log\)는 <Term>자연로그</Term>입니다. 정답에 준 비율이 클수록 <Term>오차</Term>는 작고, 1이면 0입니다. 0.5이면 0.693, 0.1이면 2.303이라 정답을 낮게 볼수록 오차가 빠르게 커집니다. 모델은 이 오차가 줄도록 <Term>가중치</Term>를 고치고, 고치는 방법은 [역전파](../deep-learning/backpropagation.md)와 [경사하강법](../deep-learning/gradient-descent.md)입니다.

생성에서는 정답이 없습니다. 같은 비율에서 token 하나를 골라 입력 뒤에 붙이고 다시 비율을 만듭니다. 이 과정은 아래 반복문과 같습니다.

```python
tokens = tokenize(prompt)
while True:
    probs = model(tokens)        # 마지막 자리 다음에 올 token의 비율
    nxt = sample(probs)          # temperature, top_p 같은 설정으로 하나를 고름
    if nxt == EOS or len(tokens) >= limit:
        break                    # 끝 token이 나오거나 max_tokens에 도달하면 멈춤
    tokens.append(nxt)
```

아래 그림은 "오늘"에서 시작해 이 반복문을 세 바퀴 돌립니다. 한 바퀴는 점수, 비율, 하나 고르기, 이어 붙이기 네 단계입니다. 점수가 비율이 되는 것, 0과 1 사이를 비율대로 나눈 칸에서 숫자 하나로 token을 고르는 것, 입력 맨 뒤에 붙는 것을 차례로 보여 줍니다. 둘째 바퀴가 위 계산의 날씨 자리와 같습니다. 멈추는 장면까지 보이려고 사전에 `<끝>`을 한 칸 더했습니다. 맨 위의 T 버튼은 아래에서 설명하는 <Term>temperature</Term>이니 먼저 T=1인 채로 한 바퀴를 따라가 보세요.

<NextTokenLoop />

그림의 '하나 고르기' 단계가 위 반복문의 `sample`입니다. 가장 큰 칸을 늘 고르면(<Term>greedy</Term>) 같은 입력에 같은 글이 나오고, 그림처럼 비율대로 뽑으면 매번 달라집니다. 점수를 temperature \(T\)로 나눈 뒤 <Term>소프트맥스</Term>를 하면 비율의 쏠림이 바뀝니다.

```text
점수 (0, 0, 2, 0)에서 좋다의 비율
T=0.5   0.948
T=1     0.711
T=2     0.475
```

\(T=2\)이면 점수가 (0, 0, 1, 0)이 되어 \(e^1 = 2.718\), 합이 \(2.718 + 3 = 5.718\)이라 \(2.718 / 5.718 \approx 0.475\)입니다. \(T=0.5\)이면 점수가 (0, 0, 4, 0)이 되어 \(e^4 = 54.598\), 합이 57.598이라 \(54.598 / 57.598 \approx 0.948\)입니다. \(T\)가 작으면 1등 칸으로 쏠리고, 크면 평평해집니다. 그림의 T 버튼으로 같은 점수에서 비율 막대가 달라지는 것을 볼 수 있습니다. 뽑는 숫자는 고정해 두었으므로 고른 token은 같고 칸의 폭만 달라집니다.

## 정리

1. temperature는 생성할 때만 쓰고 모델을 바꾸지 않음
   - 가중치는 그대로이고 비율만 평평하게 하거나 한쪽으로 몲. 낮을수록 안정적, 높을수록 다양
   - tool call 인자나 JSON처럼 정확해야 하면 낮게, 아이디어를 여러 개 뽑을 때는 높게
   - <Term>top-k</Term>는 큰 k개만, <Term>top-p</Term>는 합이 p가 될 때까지만 남김. temperature와 top_p는 하나만 조정하라는 것이 API 문서의 흔한 권장
2. 출력이 길수록 느리고 비쌈
   - token 하나마다 모델이 한 번 돌아서 출력 token 수가 두 배면 시간도 대체로 두 배. 단가도 보통 입력보다 높음
   - 답을 짧게 쓰게 하고 `max_tokens`를 필요한 만큼으로 제한
3. 한 번 고른 token은 되돌리지 못함
   - 앞에서 틀어지면 뒤가 그 위에서 이어져 JSON 중간에 형식이 깨지기도 함
   - 파싱이 중요하면 prompt로 부탁하기보다 structured outputs 사용 → [구조화 출력](../agent/structured-output.md)
4. logprobs는 정확도가 아님
   - 0.711은 "71% 확률로 맞다"는 보증이 아님. 정답에 준 확률이 0.4, 나머지가 0.2씩이어도 가장 큰 칸이 맞으면 정확도로는 맞음(오차 \(-\log 0.4 \approx 0.916\))
   - 신뢰도로 쓰려면 실제 정답과 대조해 보정

## 퀴즈

<Quiz items={[
  {ask: 'temperature를 올리면 모델이 학습한 지식을 더 창의적으로 조합하게 되나요?', opts: ['그렇다', '아니다. 비율이 평평해져 낮은 후보가 더 자주 뽑힐 뿐이다', '모델의 가중치가 바뀐다'], ans: 1, why: '점수의 순서는 그대로이고 나눗셈으로 비율만 평평해집니다. 점수 (0, 0, 2, 0)에서 좋다는 T=1에서 0.711, T=2에서 0.475입니다. 새로운 조합을 만드는 것이 아니라 덜 그럴듯한 token이 더 자주 뽑히는 것입니다.'},
  {ask: '입력은 그대로 두고 출력 token 수만 두 배로 늘렸습니다. 응답 시간은 대략 어떻게 되나요?', opts: ['거의 변하지 않는다', '출력 부분이 두 배에 가깝게 늘어난다', '네 배가 된다'], ans: 1, why: '출력은 token마다 모델이 한 번씩 돌아서 시간이 출력 길이에 거의 비례합니다. 입력 처리(prefill)는 한 번이라 그대로입니다.'},
]} />

## 영상으로 보기

- [LLM 설명 (요약버전)](https://www.youtube.com/watch?v=HnvitMTkXro): 3Blue1Brown 한국어, 약 8분

<details>
<summary>더 깊이: 학습 오차와 기울기, 평균과 퍼플렉서티</summary>

- 점수에 대한 오차의 기울기는 \(p - y\)입니다. \(y\)는 정답 칸이면 1이고 나머지는 0입니다. 위 예에서 좋다는 \(0.711 - 1 = -0.289\)이고 나머지는 각각 \(+0.096\)입니다. 점수를 이 기울기의 반대로 옮기면 좋다의 점수는 오르고 나머지는 내립니다.
- 학습은 자리별 오차의 평균을 줄입니다. 오늘 자리의 정답 확률이 0.475, 날씨 자리가 0.711이면 평균은 \((0.744 + 0.341)/2 \approx 0.542\)이고, 그 지수 약 1.72가 퍼플렉서티입니다.
- 학습할 때는 앞 자리의 정답이 다음 자리의 입력으로 그대로 들어갑니다(teacher forcing). 생성할 때는 모델이 고른 token이 들어가므로 두 상황이 조금 다릅니다.
- 학습은 \(T = 1\)에서 계산하고, temperature는 학습이 끝난 뒤 쓰는 값입니다.
- 사람이 더 낫다고 고른 답을 목표로 다시 맞추는 단계는 [포스트 트레이닝](./post-training.md)에서 봅니다. 이 학습을 긴 글에 평균 내고 앞만 보는 블록으로 쌓은 것이 [LLM](./llm.md)이고, 가린 칸을 앞뒤로 보고 맞히는 쪽이 [버트](./bert.md)입니다.

</details>
