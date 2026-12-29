---
title: AI를 위한 수학
sidebar_position: 0
---

AI 글의 계산은 대부분 이 다섯 가지로 되어 있습니다. 증명보다 무엇을 구하는 계산인지 아는 것이 먼저라서, 작은 숫자로 한 줄씩 따라갑니다.

검색과 임베딩을 공부한다면 벡터와 내적부터, 모델 학습을 공부한다면 미분부터 봅니다.

| 개념 | 쉽게 말하면 | 이 지식이 쓰이는 글 |
| --- | --- | --- |
| [벡터와 내적](./vector-dot-product.md) | 벡터는 숫자를 줄 세운 것입니다. 내적은 같은 자리끼리 곱해 모두 더한 값으로, (1, 2)와 (3, 4)의 내적은 1×3 + 2×4 = 11입니다. | [코사인 유사도](../../ai/nlp/cosine-similarity.md), [어텐션](../../ai/nlp/attention.md) |
| [행렬 곱](./matrix.md) | 행렬은 숫자를 표로 놓은 것이고, 행렬 곱은 앞 표의 행과 뒤 표의 열을 하나씩 짝지어 내적한 결과입니다. | [파인튜닝](../../ai/nlp/fine-tuning.md) |
| [미분과 기울기](./derivative.md) | 입력을 아주 조금 바꿀 때 결과가 얼마나 변하는지입니다. 모델은 이 값을 보고 오차가 줄어드는 쪽으로 가중치를 옮깁니다. | [경사하강법](../../ai/deep-learning/gradient-descent.md), [역전파](../../ai/deep-learning/backpropagation.md) |
| [확률과 조건부 확률](./probability.md) | 조건부 확률은 어떤 일이 이미 일어났다고 보고 따지는 확률입니다. "앞 글이 이럴 때 다음 token이 저것일 확률"이 여기에 듭니다. | [언어 모델](../../ai/nlp/language-model.md), [HMM](../../ai/machine-learning/hmm.md) |
| [지수와 로그](./exp-log.md) | 지수 함수는 음수를 넣어도 양수가 나옵니다. 로그는 그 반대 계산이고 곱셈을 덧셈으로 바꿔 줍니다. | [소프트맥스](../../ai/machine-learning/softmax.md), [로지스틱 회귀](../../ai/machine-learning/logistic-regression.md) |
