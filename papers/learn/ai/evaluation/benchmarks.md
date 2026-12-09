---
title: 벤치마크 읽기와 내 eval 세트 (benchmark, eval set)
sidebar_position: 6
mdx:
  format: mdx
---

import BenchmarksPickByScore from '@site/src/components/viz/eval/BenchmarksPickByScore';
import BenchmarksMarginBoard from '@site/src/components/viz/eval/BenchmarksMarginBoard';
import BenchmarksPairedMcnemar from '@site/src/components/viz/eval/BenchmarksPairedMcnemar';
import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

벤치마크는 여러 모델에 같은 문제를 풀게 해서 점수로 줄을 세우는 공개 시험이고 eval 세트는 내 작업에서 뽑은 문제로 만든 나만의 시험입니다. 둘의 점수는 모두 "문제 수가 유한한 시험의 결과"라서 읽는 법이 같습니다. 2026년 11월 기준 정리이고 각 벤치마크의 규모는 아래에 적은 출처에서 확인한 값입니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **모델 고르기**: 리더보드 숫자를 보고 후보를 줄입니다. 그 숫자가 내 작업과 얼마나 닮았는지가 문제입니다.
- **<Term>prompt</Term>, 모델, 도구를 바꾼 뒤**: 좋아졌는지 확인할 내 문제 묶음이 필요합니다. → [에이전트 평가](./agent-evaluation.md)
- **<Term>임베딩</Term> 모델 고르기**: 검색 품질은 <Term>MTEB</Term> 같은 점수로 후보를 보고 내 문서로 다시 잽니다. → [검색](../rag/retrieval.md)

## 한계

모델 A는 <Term>MMLU</Term> 점수가 조금 더 높고 모델 B는 조금 더 쌉니다. 리더보드만 보고 A를 고르면 두 가지를 놓칩니다. 우선 그 점수가 내 작업과 무관한 문제로 나왔을 수 있습니다. MMLU는 57개 과목의 대학 수준 객관식 시험(아래 표)이라서 고객 문의를 분류하는 에이전트에게 그 점수는 간접 증거일 뿐입니다. 또 점수 차이가 문제 수에 비해 작아서 순위가 우연으로 뒤집힐 수도 있습니다. 그림 가운데가 첫째, 아래가 둘째입니다. 아래의 가로 선은 점수가 우연으로 흔들리는 범위(오차)입니다.

<BenchmarksPickByScore />

그러니 공개 점수는 후보를 거르는 데 쓰고 고르는 일은 내 문제로 합니다. 그림 맨 아래 줄이 그 뜻입니다. 내 문제로 재려면 몇 문제가 있어야 하고 점수의 오차가 얼마인지 알아야 합니다. <Term>pass@k</Term>와 <Term k="benchmark contamination">오염</Term>은 [생성 평가](./generation-evaluation.md)에서, <Term>pass^k</Term>는 [에이전트 평가](./agent-evaluation.md)에서 다뤘으므로 여기서는 이어서 씁니다.

## 벤치마크는 무엇을 재나

| 종류 | 벤치마크 | 무엇을 재는가 | 점수의 뜻 |
| --- | --- | --- | --- |
| 지식·추론 | MMLU | 57개 과목의 4지선다. test 14,042문제 | 정답률 |
| 코드 | <Term>HumanEval</Term> | 함수 시그니처와 docstring을 주고 함수를 작성. 164문제 | unit test를 통과한 비율(pass@k) |
| 코드 에이전트 | <Term>SWE-bench Verified</Term> | issue 글과 코드베이스를 주고 수정 patch를 작성. 500문제 | 숨겨진 테스트를 통과한 해결 비율 |
| 에이전트 | <Term>τ-bench</Term> | 사용자 역의 <Term>LLM</Term>과 대화하며 도메인 도구와 정책을 지켜 처리. retail, airline 영역 | 과제 성공 비율. 반복해도 성공하는지는 pass^k |
| 검색 | <Term>BEIR</Term> | 학습에 쓰지 않은 데이터에서의 검색 성능. 공개 데이터셋 18개 | 데이터셋별 <Term k="nDCG">nDCG</Term>@10 |
| 임베딩 | MTEB | 임베딩 task 8종. 데이터셋 58개, 언어 112개 | task별 임베딩 점수 |
| 사람 선호 | <Term>Chatbot Arena</Term> | 사용자가 직접 쓴 prompt에 익명 모델 둘이 답하고 사용자가 더 나은 쪽에 투표 | 투표에서 얻은 <Term>Bradley-Terry</Term> 계수로 낸 순위 |

규모는 MMLU는 Hugging Face 데이터셋 카드, HumanEval은 데이터셋 카드, SWE-bench Verified는 OpenAI의 소개 글, MTEB와 BEIR는 논문 초록, τ-bench는 공식 저장소에서 확인했습니다. 저장소에 τ-bench의 과제 수가 적혀 있지 않아서 쓰지 않았습니다. BEIR의 대표 지표(nDCG@10)는 논문 본문에서 확인했고([검색 지표](./retrieval-metrics.md)), MTEB의 점수 집계 방식은 확인하지 못해 표에 적지 않았습니다.

SWE-bench Verified는 원래 SWE-bench에서 사람 검수자가 문제 설명이나 테스트에 심각한 결함이 있는 샘플을 걸러 낸 부분집합입니다. 1,699개를 검수해 68.3%가 걸러졌고, 남은 약 540개에서 어려운 문제를 우선해 500개를 골라 구성했다고 OpenAI가 밝혔습니다. 점수는 숨겨진 테스트를 통과한 patch를 센 값입니다. Chatbot Arena는 정답이 있는 시험이 아니라 투표를 모은 것이라(순위는 누가 누구를 이겼는지를 Bradley-Terry 모델로 한 줄 점수로 바꾼 값입니다), 투표한 사람의 기준이 내 작업의 기준과 같은지는 직접 봐야 합니다.

## 점수를 읽을 때 따질 것

### 포화됐는지

상위 모델이 모두 90%를 넘으면 순위가 거의 무의미합니다. MMLU-Pro 논문은 MMLU 점수가 정체되어 모델 차이를 가리기 어려워졌다고 보고했고 선택지를 4개에서 10개로 늘려 정확도가 16~33% 떨어지는 시험을 만들었습니다. 점수가 높을수록 남은 몇 문제가 정말 어려운 문제인지, 문제나 정답이 잘못된 것인지도 따져 봐야 합니다. MMLU-Redux 논문은 MMLU 문제의 6.49%에 오류가 있다고 추정했습니다(5,700문제를 다시 검수한 표본 기준).

### 조건이 같은지

같은 모델이 같은 벤치마크에서 조건에 따라 점수가 크게 달라진 기록이 있습니다. Hugging Face는 Open LLM Leaderboard 글에서 MMLU의 구현 세 가지로 LLaMA 65B를 재 보았습니다. 원 저장소 0.636, HELM 0.637, EleutherAI의 평가 도구 하네스(2023년 1월 버전) 0.488이었습니다. prompt 형식과 답을 고르는 방식(A~D 글자의 확률을 비교하느냐, 선택지 전체의 <Term k="logprobs">log-probability</Term>, 곧 확률에 로그를 취한 값을 합하느냐)이 달랐습니다. 하네스는 이후 원 저장소 방식에 맞게 고쳐졌다고 합니다.

에이전트에서는 <Term k="harness">하네스</Term>, 곧 모델을 감싸는 코드(도구, prompt, 재시도)의 차이가 더 큽니다. OpenAI의 글에 따르면 GPT-4의 SWE-bench Lite(SWE-bench를 줄인 판) 점수는 초기 <Term>RAG</Term> 기반 <Term>scaffold</Term>(하네스와 같은 뜻)에서 2.7%, CodeR scaffold에서 28.3%였습니다. 모델은 같고 scaffold만 다릅니다. 비교 전에 <Term k="few-shot">shot</Term> 수(prompt에 넣은 예시 개수), prompt, <Term>temperature</Term>, 도구 사용 여부, 하네스, 시도 횟수를 맞춰 봅니다.

### 누가 보고한 값인지

제공사가 낸 점수와 제3자가 다시 잰 점수가 다를 수 있지만 얼마나 다른지는 사례마다 다릅니다. Epoch AI는 개발사가 보고한 GPQA Diamond(대학원 수준 과학 객관식) 점수를 자체 평가와 비교했습니다. 예를 들어 GPT-5는 보고값 85.7, Epoch 값 84.5였고 모든 차이가 <Term k="95% 신뢰구간">신뢰구간</Term> 안이었다고 합니다. 이 분석은 모델당 하나, 벤치마크 하나만 다뤄서 다른 벤치마크에 그대로 적용하기는 어렵습니다. 보고값과 재현값의 차이는 오차 범위와 함께 읽어야 합니다. 오차 범위 구하는 법은 아래 계산 절에 있습니다.

## 내 eval 세트 만들기

처음에는 30~50문제면 시작할 수 있습니다. 순서는 이렇습니다.

1. 실제 사용자 요청에서 뽑습니다. 상상해서 쓴 문제는 내가 풀 수 있는 쪽으로 쏠립니다. 로그가 없으면 팀원이 실제로 맡기려던 일을 적습니다.
2. 문제마다 정답이나 채점 기준을 답니다. "환불 가능 기간을 14일로 답할 것", "표를 JSON으로 바꾸고 키 이름이 <Term k="schema">스키마</Term>와 같을 것"처럼 사람이 봐도 갈리지 않는 문장으로 씁니다.
3. 쉬운 것과 어려운 것을 섞습니다. 전부 쉬우면 모든 후보가 만점이 되어 <Term>포화</Term>되고 전부 어려우면 모두 0점 근처입니다. 차이가 생기는 중간 난이도가 있어야 비교가 됩니다.
4. 운영에서 실패가 나오면 케이스로 추가합니다. → [에이전트 평가](./agent-evaluation.md)

채점은 규칙으로 되는 것부터 합니다. 정답 문자열 일치, JSON 스키마 통과, 테스트 통과, 도구 호출 인자 일치는 규칙입니다. 규칙으로 안 되는 요약이나 말투만 <Term>LLM 심판</Term>에게 맡깁니다. → [LLM 심판](./llm-judge.md)

```text
{"id": 7, "input": "주문 1234 환불 가능한가요? (주문일 12일 전)",
 "check": "contains", "expect": "14일", "level": "easy"}
```

`check`는 채점 규칙이고 `contains`는 답에 `expect` 문자열이 들어 있으면 통과라는 뜻입니다. `level`은 위 3번의 난이도 표시입니다.

## 계산: 50문제에서 80%는 얼마나 믿을 만한가

문제 \(n\)개에서 정답률이 \(p\)일 때, 문제가 서로 독립이고 \(n\)이 충분히 크다고 보는 정규근사의 95% 신뢰구간(점수가 우연으로 흔들리는 범위)은 이렇습니다. 1.96은 95%에 해당하는 상수이고 \(\sqrt{p(1-p)/n}\)은 <Term>표준오차</Term>, 곧 정답률이 우연으로 흔들리는 크기입니다.

\[
\pm\, 1.96 \sqrt{\frac{p(1-p)}{n}}
\]

\(n = 50\), \(p = 0.8\)이면 80% ± 11%p, 곧 대략 69%~91%입니다. 아래 칠판에서 한 줄씩 따라가고, 이어서 82%와 78%가 이 오차 안에서 구별되는지도 같은 식으로 확인합니다.

<BenchmarksMarginBoard />

82%와 78%의 구간은 크게 겹칩니다. 두 점수의 차이 4%p는 우연으로 생길 수 있는 폭(약 16%p)의 4분의 1입니다.

문제를 4배로 늘리면 \(\sqrt{4} = 2\)이므로 오차가 절반이 됩니다. \(n = 200\)이면 \(1.96 \times \sqrt{0.16/200} \approx 0.055\)입니다.

```python
from math import sqrt
def margin(p, n):
    return 1.96 * sqrt(p * (1 - p) / n)

for n in (50, 200, 800):
    print(n, round(margin(0.8, n) * 100, 1))   # 11.1, 5.5, 2.8
```

오차를 ±5%p로 줄이려면 \(1.96^2 \times 0.16 / 0.05^2 \approx 246\)문제가 필요합니다. 그래서 30~50문제 eval 세트는 큰 차이(예: 20%p 이상)와 명백한 퇴보를 잡는 도구이고 몇 %p 차이로 순위를 가르는 도구가 아닙니다.

### 같은 문제로 두 시스템을 비교할 때

두 시스템을 같은 50문제로 재면 문제별 정오가 짝으로 나옵니다. 두 점수를 따로 비교하면 문제의 난이도 차이가 오차로 섞입니다. 짝지은 비교는 두 시스템이 다르게 답한 문제만 봅니다. A만 맞힌 문제가 \(b\)개, B만 맞힌 문제가 \(c\)개일 때 이 둘이 같은 확률로 나온다고 가정하고(귀무가설) 정확 이항 검정으로 <Term>p-value</Term>(두 시스템의 실력이 같을 때 이만큼 한쪽으로 치우친 결과가 우연히 나올 확률)를 구하는 것이 <Term>McNemar 검정</Term>입니다.

A 41개, B 33개 정답(82%와 66%)이고 \(b = 10\), \(c = 2\)라고 합시다. 둘 다 맞힌 문제는 31개, 둘 다 틀린 문제는 7개입니다. 그림은 이 50문제를 2x2 표로 놓고 두 비교 방법의 결론을 나란히 보여 줍니다.

<BenchmarksPairedMcnemar />

그림 왼쪽처럼 점수를 따로 비교하면 차이 16%p를 차이의 표준오차 약 8.6%p(위와 같은 식으로 구한 값)로 나눈 값 z가 1.85입니다. z가 1.96을 넘어야 우연이 아니라고 보므로 유의하다고 보기 어렵습니다. 그림 오른쪽처럼 짝지어 보면 다르게 답한 12문제 중 10문제가 A 쪽이므로 양측 p-value가 \(2 \times (1 + 12 + 66)/4096 \approx 0.039\)입니다. 12문제가 어느 쪽으로 갈릴지 동전 던지기로 정해진다면 경우의 수는 \(2^{12} = 4096\)가지이고 그중 한쪽이 2개 이하인 경우가 \(\binom{12}{0} + \binom{12}{1} + \binom{12}{2} = 1 + 12 + 66\)가지입니다. 양쪽을 모두 세니 2를 곱했습니다. 같은 데이터인데 결론이 달라집니다. 반대로 \(b = 5\), \(c = 3\)이면 \(p \approx 0.73\)이라 82%와 78%는 여전히 구별되지 않습니다.

```python
from math import comb
def mcnemar_exact(b, c):
    n, k = b + c, min(b, c)
    return min(1.0, 2 * sum(comb(n, i) for i in range(k + 1)) / 2 ** n)

print(mcnemar_exact(10, 2), mcnemar_exact(5, 3))   # 0.0386, 0.7266
```

## prompt를 고칠 때 eval 세트에 과적합됩니다

같은 50문제로 prompt를 열 번 고치며 가장 높은 점수를 고르면 그 점수는 부풀려져 있습니다. 모두 진짜 정답률이 70%인 prompt 10개를 50문제로 재고 최고점을 고르는 시뮬레이션을 2,000번 돌리면 평균이 약 0.80입니다. 실력은 같은데 고른 값이 10%p 높습니다.

```python
import random
random.seed(0)
n, p, variants = 50, 0.7, 10
best = [max(sum(random.random() < p for _ in range(n)) / n for _ in range(variants))
        for _ in range(2000)]
print(sum(best) / len(best))   # 약 0.80
```

그래서 세트를 둘로 나눕니다. 개발용은 prompt를 고치면서 실패 사례를 읽는 데 쓰고 검증용은 고르는 데 쓰지 않고 최종 비교에만 씁니다. 학습 분야의 train, validation, test 구분과 같은 원리입니다. → [데이터 분리](../machine-learning/data-split.md) 다만 50문제를 개발 20, 검증 30으로 나누면 검증용 오차가 80%에서 \(1.96 \times \sqrt{0.16/30} \approx 14\%p\)로 커집니다. 문제를 더 모으거나, 검증용으로는 큰 차이만 판정한다고 정해 둡니다.

## 정리

1. 점수는 문제별 정오로 저장
   - 짝지은 비교는 문제별로 어느 시스템이 맞았는지 알아야 가능. 합계만 남기면 b와 c를 구할 수 없고 점수 따로 비교만 남음
   - 문제 id별 통과 여부를 기록
2. 오차보다 작은 차이로 순위를 매기지 않음
   - 50문제에서 약 ±11%p 안쪽 차이는 순위로 쓰지 않음. 대신 두 시스템이 다르게 답한 문제를 직접 읽음
   - 같은 모델을 여러 번 돌리는 반복 변동은 별도. n번 돌린 값을 쓰는 방법은 [생성 평가](./generation-evaluation.md)
3. 최고점은 선택 편향을 포함
   - 여러 prompt나 설정 중 최고점을 "기대 성능"으로 보고하면 높게 나옴
   - 고른 뒤 처음 보는 검증용에서 한 번 재서 보고

## 퀴즈

<Quiz items={[
  {ask: '50문제 eval 세트에서 prompt A는 82%, prompt B는 78%입니다. 오차를 계산하지 않고 A로 바꾸기로 했다면 무엇이 문제인가요?', opts: ['82%가 80%보다 높으므로 문제없다', '80%일 때 오차가 약 ±11%p라서 4%p 차이는 우연으로 생길 수 있다', 'A와 B는 문제 수가 달라서 비교할 수 없다'], ans: 1, why: '두 점수 모두 같은 50문제에서 나왔으므로 문제 수는 같습니다. 문제는 오차 폭이 차이보다 훨씬 크다는 점입니다. 82%와 78%의 95% 구간은 크게 겹칩니다.'},
  {ask: '같은 50문제로 prompt를 열 번 고치고 최고점 prompt를 골랐습니다. 이 점수를 서비스 기대 성능으로 써도 될까요?', opts: ['된다. 같은 문제로 쟀으므로 공정하다', '안 된다. 최고점을 고르는 과정에서 우연히 높게 나온 값이 섞여 있어 처음 보는 문제에서는 낮아지기 쉽다', '된다. 문제를 많이 쓸수록 점수가 정확해진다'], ans: 1, why: '진짜 정답률이 같은 prompt 10개를 50문제로 재도 최고점의 평균은 진짜 값보다 높게 나옵니다. 고르는 데 쓰지 않은 검증용 문제로 다시 재야 합니다.'},
]} />

<details>
<summary>더 깊이: 정규근사의 한계, 재현성 연구, 확인하지 못한 것</summary>

- 정규근사는 \(np\)와 \(n(1-p)\)가 충분히 클 때 쓰는 근사입니다. 50문제에서 80%는 정답이 40개, 오답이 10개라서 되는 편입니다. 정답률이 95%이거나 문제가 20개 이하이면 맞지 않습니다. 위 값 대신 Wilson 구간을 쓰면 40/50의 95% 구간은 약 67%~89%로, 위쪽이 정규근사의 91%보다 낮습니다.
- "A Sober Look at Progress in Language Model Reasoning"(2025)은 수학 추론 평가가 decoding 설정, random seed, prompt 형식, 하드웨어와 소프트웨어 설정 같은 구현 선택에 민감하다고 보고했습니다. AIME'24처럼 작은 벤치마크에서 과적합이 특히 문제라고 합니다. 초록만 확인했고 개별 수치는 읽지 않았습니다.
- τ-bench 저장소는 airline, retail 과제가 더 갱신되지 않으며 현재 과제와 새 영역은 τ³-bench를 보라고 안내합니다. 쓰기 전에 저장소 상태를 확인합니다.
- HumanEval의 164문제와 MMLU의 test 14,042문제는 Hugging Face 데이터셋 카드를 따랐습니다. 논문이 말하는 전체 문제 수와는 다를 수 있습니다.

참고 자료

- Hendrycks 외, Measuring Massive Multitask Language Understanding. https://arxiv.org/abs/2009.03300 , 데이터셋 카드 https://huggingface.co/datasets/cais/mmlu
- Chen 외, Evaluating Large Language Models Trained on Code. https://arxiv.org/abs/2107.03374 , 데이터셋 카드 https://huggingface.co/datasets/openai/openai_humaneval
- OpenAI, Introducing SWE-bench Verified. https://openai.com/index/introducing-swe-bench-verified/
- Sierra, tau-bench 저장소. https://github.com/sierra-research/tau-bench
- BEIR https://arxiv.org/abs/2104.08663 , MTEB https://arxiv.org/abs/2210.07316 , Chatbot Arena https://arxiv.org/abs/2403.04132
- MMLU-Pro https://arxiv.org/abs/2406.01574 , MMLU-Redux https://arxiv.org/abs/2406.04127
- Hugging Face, What's going on with the Open LLM Leaderboard? https://huggingface.co/blog/open-llm-leaderboard-mmlu
- Epoch AI, self-reported GPQA. https://epoch.ai/data-insights/self-reported-gpqa
- A Sober Look at Progress in Language Model Reasoning. https://arxiv.org/abs/2504.07086

</details>
