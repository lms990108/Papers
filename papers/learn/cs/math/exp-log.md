---
title: 지수와 로그 (exponential and logarithm)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import UnderflowScale from '@site/src/components/viz/cs/math/UnderflowScale';

지수는 같은 수를 몇 번 곱할지 적는 것이고, <Term>로그</Term>는 거꾸로 "몇 번 곱해야 그 수가 되는지"를 구합니다. LLM이 점수를 확률로 바꾸거나 학습 오차를 잴 때 이 둘을 씁니다.

이런 상황에서 쓰입니다.

- **API가 돌려주는 <Term>logprobs</Term>가 왜 음수인지 읽을 때**
- **확률을 곱했더니 0.0이 될 때**
- **<Term k="소프트맥스">softmax</Term>와 <Term>cross entropy</Term> 식을 따라갈 때**
- **`temperature`가 분포를 바꾸는 원리를 볼 때**

## 문제점

문장의 확률은 token 확률을 차례로 곱한 값입니다([확률](./probability.md)). token마다 0.01인 긴 문장을 200 token 곱하면 \(10^{-400}\)이어야 합니다. 파이썬은 이렇게 답합니다.

```python
>>> 0.01 ** 100
1.000000000000002e-200
>>> 0.01 ** 200
0.0
```

<Term>부동소수점</Term>이 담을 수 있는 가장 작은 수보다 작아져 0이 되는 <Term>언더플로</Term>가 생긴 것인데, 이러면 두 문장 중 어느 쪽이 더 그럴듯한지 비교할 수 없습니다.

<UnderflowScale />

## 지수와 로그의 뜻

지수는 \(2^3 = 2 \times 2 \times 2 = 8\)입니다. 로그는 "2를 몇 번 곱해야 8인가"라서 \(\log_2 8 = 3\)입니다. \(10^2 = 100\)이니 \(\log_{10} 100 = 2\)입니다.

AI 식에서는 밑을 \(e \approx 2.718\)로 쓰는 일이 많은데, 이 로그를 <Term>자연로그</Term>(\(\ln\)), 지수를 \(e^x\) 또는 `exp(x)`라고 적습니다. 두 가지만 기억하면 됩니다.

- \(e^x\)는 x가 음수여도 늘 0보다 큽니다. \(e^0 = 1\)입니다.
- \(\ln p\)는 p가 1이면 0이고, p가 0에 가까울수록 큰 음수입니다. 확률의 로그가 0 이하인 이유입니다.

## 곱셈이 덧셈이 된다

\[
\ln(a \times b) = \ln a + \ln b
\]

2를 3번 곱하고 다시 4번 곱하면 총 7번 곱한 셈이라는 성질이며, 확률로도 확인할 수 있습니다.

```text
곱하기:    0.2 × 0.5 = 0.1
로그로:    ln 0.2 + ln 0.5 = −1.609 + (−0.693) = −2.303 = ln 0.1
```

문장 확률을 곱하는 대신 로그를 더하면 작아지는 대신 음수가 커질 뿐이라 0이 되지 않습니다.

```text
ln(0.01^200) = 200 × ln 0.01 = 200 × (−4.605) = −921.0
```

`-921.0`은 담을 수 있는 보통의 수입니다. 두 문장의 로그 확률 -921과 -900을 비교하면 -900 쪽이 더 그럴듯합니다. API의 logprobs를 그냥 더하면 문장의 로그 확률이 되는 이유입니다.

## softmax

모델이 후보마다 내는 점수(<Term>logits</Term>)는 음수일 수도 있고 더해도 1이 아닙니다. 점수를 \(e^{s}\)로 바꿔 모두 양수로 만든 뒤 합으로 나누면 확률이 됩니다. 점수 `(3, 1, 0)`입니다.

```text
e^3 = 20.086,  e^1 = 2.718,  e^0 = 1.000
합  = 23.804
p   = 20.086/23.804, 2.718/23.804, 1.000/23.804
    = 0.844, 0.114, 0.042
```

점수 차이 2가 확률에서는 약 7.4배(\(e^2\))가 됩니다. 점수를 `temperature`로 나누면 이 차이가 벌어지거나 좁아집니다. 동작은 [소프트맥스](../../ai/machine-learning/softmax.md)에 있습니다.

큰 점수는 \(e^s\)가 넘칩니다. `math.exp(1000)`은 `OverflowError`입니다. 모든 점수에서 최댓값을 빼도 결과는 같으므로 실제 구현은 이렇게 계산합니다.

```python
import math
s = [1000, 999, 998]
e = [math.exp(v - max(s)) for v in s]          # [1.0, 0.368, 0.135]
print([round(v / sum(e), 3) for v in e])       # [0.665, 0.245, 0.09]
```

## cross entropy

학습에서는 "정답 후보에 준 확률이 작을수록 벌점을 크게" 줍니다. 그 벌점이 cross entropy로, 정답 확률의 로그에 부호를 바꾼 값입니다.

\[
L = -\ln p_{\text{정답}}
\]

위 `(3, 1, 0)`에서 정답이 첫 후보일 때와 셋째 후보일 때를 비교합니다.

| 정답 후보 | p | \(-\ln p\) |
| --- | --- | --- |
| 첫째 | 0.844 | 0.170 |
| 둘째 | 0.114 | 2.170 |
| 셋째 | 0.042 | 3.170 |

확신해서 맞히면 거의 0이지만, 틀린 쪽에 높은 확률을 주면 벌점이 커집니다. 점수로 바로 쓰면 \(L = \ln(\sum_j e^{s_j}) - s_{\text{정답}}\)입니다. 첫째 후보면 3.170 - 3 = 0.170입니다. 분류에 쓰는 모습은 [로지스틱 회귀](../../ai/machine-learning/logistic-regression.md)에서, 이 값을 줄이는 방법은 [미분](./derivative.md)과 [경사하강법](../../ai/deep-learning/gradient-descent.md)에서 다룹니다.

## 흔한 실수

- **확률을 직접 곱합니다.** 긴 곱은 로그의 합으로 바꿉니다.
- **`log(0)`을 계산합니다.** 음의 무한대가 되어 `NaN`으로 번집니다. 프레임워크의 `cross_entropy`는 점수를 받아 안전하게 계산하므로, softmax 결과에 직접 로그를 취하지 않습니다.
- **로그의 밑을 섞습니다.** `math.log`는 자연로그입니다. 밑이 2면 `math.log2`입니다.

## 정리

1. 지수는 거듭 곱하기, 로그는 그 반대
2. \(\ln(ab) = \ln a + \ln b\)
   - 확률의 곱을 합으로 바꿔 언더플로를 피함
3. softmax는 지수로 양수를 만들고 합으로 나눔
4. cross entropy는 정답 확률의 \(-\ln\)

## 퀴즈

<Quiz items={[
  {ask: '두 답변의 token logprob 합이 A는 -12, B는 -5입니다. 모델이 더 그럴듯하게 본 쪽은 어느 것입니까?', opts: ['A', 'B', '로그 값으로는 비교할 수 없다'], ans: 1, why: '로그 확률은 클수록(0에 가까울수록) 확률이 높습니다. 다만 길이가 다르면 평균으로 비교해야 공정합니다.'},
  {ask: '정답 후보의 확률이 0.001일 때와 0.5일 때 cross entropy는 어떻게 됩니까?', opts: ['0.001 쪽이 훨씬 크다(약 6.9 대 0.69)', '0.001 쪽이 더 작다', '둘 다 1에 가깝다'], ans: 0, why: '-ln 0.001은 약 6.9, -ln 0.5는 약 0.69입니다. 정답에 낮은 확률을 줄수록 벌점이 커집니다.'},
]} />

## 영상으로 보기

- [AI를 위한 수학 1-2강. 로그 함수](https://www.youtube.com/watch?v=1G358PVxLdQ): 혁펜하임, 약 13분

<details>
<summary>더 깊이: 퍼플렉서티, 참고한 문서</summary>

token당 평균 로그 확률에 부호를 바꿔 다시 지수로 돌리면 <Term>퍼플렉서티</Term>입니다. 모델이 평균적으로 후보 몇 개 사이에서 고민했는지로 읽습니다. 계산은 [언어 모델](../../ai/nlp/language-model.md)에 있습니다.

여러 확률을 더해야 할 때(HMM의 전방 알고리즘)는 로그 값끼리 바로 더할 수 없어서, 최댓값을 빼는 방법(log-sum-exp)을 씁니다.

참고한 문서

- Python `math.exp`, `math.log`: https://docs.python.org/3/library/math.html
- PyTorch `cross_entropy`: https://docs.pytorch.org/docs/stable/generated/torch.nn.functional.cross_entropy.html

</details>
