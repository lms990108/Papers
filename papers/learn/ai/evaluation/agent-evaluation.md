---
title: 에이전트 평가와 관측 (agent evaluation, observability)
sidebar_position: 5
mdx:
  format: mdx
---

import AgentEvalLuckyPass from '@site/src/components/viz/eval/AgentEvalLuckyPass';
import AgentEvalPassHatK from '@site/src/components/viz/eval/AgentEvalPassHatK';
import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

에이전트 평가는 <Term>에이전트</Term>가 맡은 일을 얼마나 해내는지 숫자로 확인하는 일이고 관측(observability)은 실행 중에 일어난 일을 기록해 나중에 뜯어볼 수 있게 하는 일입니다. 둘은 붙어 다닙니다. 기록이 있어야 채점할 수 있고 채점에서 걸린 실패는 기록으로 원인을 찾습니다. 2026년 11월 기준 정리이고 제품 기능과 규격 상태는 제공사 문서를 확인하세요.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **<Term>prompt</Term>, 모델, 도구를 바꾼 뒤**: 전보다 나빠지지 않았는지 확인해야 합니다. → [생성 평가](./generation-evaluation.md)
- **운영 중 신고**: 사용자가 "이상하게 답했다"고 하면 어느 단계에서 틀렸는지 찾아야 합니다.
- **비용 급증**: 어느 단계가 <Term>token</Term>을 쓰는지 단계별로 봐야 합니다.
- **같은 질문, 다른 결과**: 어제는 되던 일이 오늘은 안 됩니다. → [에이전트 루프](../agent/agents-and-tools.md)

## 문제점

코딩 에이전트에게 "실패하는 테스트를 고쳐 줘"를 시키고 채점은 마지막에 테스트가 통과했는지만 본다고 합시다. 두 번 돌렸더니 둘 다 통과입니다. 첫 번째 실행은 파일을 열고 한 줄을 고치고 테스트를 돌렸습니다. 두 번째 실행은 같은 수정을 여섯 번 되돌렸다 다시 하고 확인 없이 끝냈습니다. 점수는 같은데 믿을 수 있는 정도는 다릅니다. 두 번째는 운이 좋았을 뿐이라 다음에는 실패할 수 있습니다. 그림 위쪽에 이 두 실행을 그렸습니다. 아래쪽은 에이전트가 틀렸을 때로, 뒤에서 이어서 다룹니다.

<AgentEvalLuckyPass />

이런 일은 드물지 않습니다. AgentLens라는 연구는 <Term>SWE-bench Verified</Term>(코드 수정 과제 모음. [벤치마크](./benchmarks.md))에서 OpenHands(오픈소스 코딩 에이전트)가 통과한 실행의 10.7%가 "<Term>lucky pass</Term>"였다고 보고했습니다. 다른 글(Agentic AI Foundation, AAIF)이 소개한 정의로는 되돌리기를 반복하거나, 이유 없이 재시도하거나, 검증 없이 끝난 통과입니다. 최종 결과만 채점하면 이 통과들이 정상 통과와 섞입니다.

반대쪽도 있습니다. 에이전트가 틀렸을 때 최종 답만 있으면 그림 아래쪽처럼 20단계 중 어디서 틀렸는지 알 수 없습니다. 에이전트는 [도구 호출 루프](../agent/agents-and-tools.md)로 단계를 이어 가므로 앞 단계의 작은 오류가 뒤로 번집니다. 원인 단계를 찾으려면 단계마다 무엇을 입력받고 무엇을 내놓았는지 기록이 남아 있어야 합니다.

## 동작 방식

### 무엇을 채점하나

LangChain은 평가 단위를 세 가지로 나눕니다.

```text
single-step   모델 호출 한 번     맞는 도구를 골랐나, 인자가 맞나
full-turn     한 번의 실행 전체   최종 답, 상태 변화, 거친 경로(trajectory)가 맞나
multi-turn    여러 번 오가는 대화  앞 턴의 내용을 기억하고 이어 가나
```

<Term>trajectory</Term>는 한 번의 실행에서 거친 단계의 순서입니다. <Term>full-turn</Term> 평가는 결과와 이 순서를 같이 봅니다. 두 번째 실행처럼 결과는 맞아도 경로가 나쁜 경우를 여기서 잡습니다. 대체로 full-turn과 <Term>multi-turn</Term>은 에이전트가 깨졌는지를 알려 주고 <Term>single-step</Term>은 어디서 깨졌는지를 알려 줍니다. single-step은 모델 호출 하나만 돌리면 되어 빠르고 쌉니다. 다만 multi-turn은 앞 턴에서 경로가 갈라지면 미리 써 둔 다음 사용자 메시지가 맞지 않게 되어 만들기 어렵습니다.

### trace를 남깁니다

<Term>trace</Term>는 한 번의 실행에서 모델 호출과 도구 호출을 단계별로 적은 기록입니다. 단계마다 입력, 출력, 걸린 시간, token 수를 둡니다. 위 테스트 고치기 같은 실행이 이런 나무 모양으로 남습니다(숫자는 예시이고 단계는 줄여 적었습니다).

```text
trace
└─ invoke_agent  fix-tests          41s
   ├─ chat          모델 호출 1      2.1s   입력 3,020 token
   ├─ execute_tool  run_tests        6.4s   실패 3건
   ├─ chat          모델 호출 2      2.4s   입력 3,435 token
   └─ execute_tool  edit_file        0.1s   성공
```

이 기록이 있으면 실패한 실행을 단계별로 읽을 수 있습니다. 같은 도구를 반복 호출하는 루프나 token이 갑자기 커지는 단계도 눈에 띕니다. 기록 형식은 <Term>OpenTelemetry</Term>의 <Term>GenAI semantic conventions</Term>(기록에 붙일 이름과 형식을 정한 규약)가 정하고 있습니다. 모델 호출은 `chat`, 에이전트 한 번의 실행은 `invoke_agent`, 도구 한 번의 호출은 `execute_tool`이라는 <Term>span</Term>(위 나무의 한 줄)으로 둡니다. <Term>하위 에이전트</Term>는 `invoke_agent` 안에 다시 `invoke_agent`로 넣는 모양입니다. 다만 `gen_ai.*` 이름은 아직 대부분 Development 단계라 릴리스 사이에 바뀔 수 있습니다(현황은 아래 '더 깊이'). 쓰는 SDK 버전을 고정하고 속성 이름을 한곳에 모아 둡니다.

### 실패를 eval 데이터셋에 넣습니다

```text
운영 trace에서 실패 발견 (신고, 낮은 점수)
  → 실패 직전의 입력과 상태를 뽑음
  → eval 데이터셋에 케이스로 추가
  → 고친 뒤 offline eval에서 전체 데이터셋을 다시 돌림
  → 이전 케이스까지 통과하면 배포
```

이렇게 하면 한 번 겪은 실패가 <Term>회귀 테스트</Term>(고친 것이 다시 깨지지 않는지 확인하는 테스트)로 남습니다. LangChain의 개념 안내도 운영 trace가 평가 데이터셋이 된다고 설명합니다. <Term>offline eval</Term>은 배포 전에 정해진 데이터셋으로 돌리는 평가로, 코드의 단위 테스트와 비슷하게 커밋마다 돌릴 수 있습니다. <Term>online eval</Term>은 운영 트래픽에서 일부를 뽑아 채점하는 평가입니다. 운영에는 정답이 없으므로 정답 없이도 채점할 수 있는 기준을 씁니다. 도구 호출 오류가 났는지, 단계 수 상한을 넘었는지, 비용이 평소보다 큰지 같은 규칙이 먼저입니다.

### LLM 심판은 규칙으로 확인할 수 없는 곳에만 씁니다

<Term k="LLM 심판">심판</Term> 방식과 편향의 일반론은 [LLM 심판](./llm-judge.md)에 있습니다. 심판이 순서에 흔들리고 채점 대상 안의 지시문에 속는 문제는 [생성 평가](./generation-evaluation.md)에서 다뤘습니다. 에이전트에는 하나가 더 붙습니다. 채점할 대상이 한 문장이 아니라 수십 단계의 trace라서 입력이 길고 어느 부분을 근거로 점수를 줬는지 알기 어렵습니다. 도구가 오류를 냈는지, 테스트가 통과했는지처럼 규칙으로 확인되는 것은 규칙으로 하고 심판을 쓸 때는 사람이 먼저 채점한 소수의 trace와 점수가 맞는지 확인합니다.

## 계산

### 단계 오류 누적

도구 호출 단계 5개가 각각 0.95로 맞고 서로 독립이면 전체 성공률은 단계마다 0.95를 곱한 값입니다.

\[
\begin{aligned}
0.95^2 &= 0.95 \times 0.95 = 0.9025 \\
0.95^3 &= 0.9025 \times 0.95 \approx 0.8574 \\
0.95^4 &= 0.8574 \times 0.95 \approx 0.8145 \\
0.95^5 &= 0.8145 \times 0.95 \approx 0.7738
\end{aligned}
\]

단계마다 95%라서 좋아 보여도 다섯 단계를 다 맞히는 비율은 77%입니다. 다섯 번째 단계만 0.80으로 떨어지면 앞 네 단계의 0.8145에 0.80을 곱해 \(0.8145 \times 0.80 \approx 0.652\)입니다. 최종 성공률만 보면 0.774에서 0.652로 내려갔다는 것만 보입니다. 단계별 점수가 있어야 어느 단계가 약해졌는지 보입니다. 단계 수에 따른 변화는 [에이전트 루프](../agent/agents-and-tools.md)의 10단계, 20단계 계산을 봅니다.

### 반복 지표

같은 작업도 실행마다 경로가 달라집니다. <Term>decode</Term>가 token을 확률로 고르기 때문입니다([프리필과 디코드](../inference/prefill-decode.md)). 그래서 한 번 돌려 본 결과만으로는 얼마나 믿을 만한지 알 수 없고 같은 작업을 \(n\)번 돌려 성공한 횟수 \(c\)를 셉니다. \(n = 5\)번 돌려 \(c = 4\)번 성공했다고 합시다. 계산에는 \(\binom{n}{k}\)가 쓰이는데, \(n\)개 중 \(k\)개를 고르는 경우의 수입니다. 5번 중 3번을 고르면 \(\binom{5}{3} = (5 \times 4 \times 3) / (3 \times 2 \times 1) = 10\)가지입니다.

[생성 평가](./generation-evaluation.md)의 <Term>pass@k</Term>는 \(k\)번 중 하나라도 성공할 확률입니다. 하나도 성공하지 못하는 경우는 틀린 \(n - c\)번에서만 \(k\)번을 고르는 경우이고, 그 비율을 1에서 뺍니다. 틀린 것이 1번뿐이라 3번을 골라서는 틀린 것만 고를 수 없어서 \(\binom{1}{3} = 0\)이고, \(\mathrm{pass@}3 = 1 - 0/10 = 1\)입니다. 반면 <Term>pass^k</Term>는 \(k\)번이 모두 성공할 확률입니다. \(\tau\)-bench 논문이 에이전트의 신뢰도를 재려고 제안했고 정의는 이렇습니다.

\[
\mathrm{pass}^k = \mathbb{E}_{\text{task}}\left[\binom{c}{k} \Big/ \binom{n}{k}\right]
\]

\(\mathbb{E}_{\text{task}}\)는 과제 전체에 대한 평균입니다. 위 5번의 기록에서는 성공한 4번 중에서만 3번을 고르는 경우가 \(\binom{4}{3} = 4\)가지이므로 \(\mathrm{pass}^3 = 4/10\)입니다. 그림은 5번 중 3번을 고르는 10가지를 모두 늘어놓고 k를 바꿔 가며 두 값을 셉니다.

<AgentEvalPassHatK />

```python
from math import comb
n, c = 5, 4
for k in (1, 3, 5):
    at_k = 1 - comb(n - c, k) / comb(n, k)   # 하나라도 성공
    hat_k = comb(c, k) / comb(n, k)          # 전부 성공
    print(k, at_k, hat_k)
```

\(k = 1\)에서는 둘 다 0.8이고 \(k\)가 커질수록 pass@k는 오르고 pass^k는 내려갑니다. 매번 맞아야 하는 서비스에서는 pass^k가 맞는 지표입니다. 참고로 매번 독립적으로 0.8의 확률로 성공하는 에이전트라면 pass^8은 \(0.8^8 \approx 0.17\)입니다.

## 정리

1. 결과가 같아도 경로를 봄
   - 최종 결과와 함께 단계 수, 같은 도구의 반복 호출, 검증 단계 유무, token 비용을 기록하고 이상한 실행을 사람이 읽음
   - AAIF의 글은 trace를 다섯 개쯤 직접 읽은 뒤에 도구를 더 만들라고 권함. 위험한 동작(파일 삭제, 외부 전송)이나 재시도가 많았던 실행부터 읽음
2. 반복 지표는 목적에 맞춰 고름
   - 하나만 통과하면 되는 일(코드 생성 후 테스트 선별)은 pass@k, 매번 맞아야 하는 일(고객 응대, 결제)은 pass^k
   - 리더보드의 pass@k가 높다고 운영에서 안정적이라는 뜻은 아님. 같은 과제를 몇 번 돌렸는지(n)도 같이 적음
3. 심판 점수는 사람 라벨로 보정
   - 규칙으로 확인되는 항목은 규칙으로 채점하고, LLM 심판은 규칙으로 확인할 수 없는 항목에만 씀
   - 사람이 채점한 소수의 trace와 일치도를 먼저 보고, 심판 prompt를 바꾸면 다시 확인. 일치하지 않는 심판은 추세를 읽는 데도 쓰기 어려움

## 퀴즈

<Quiz items={[
  {ask: '같은 작업을 5번 돌려 4번 성공했습니다. 3번 연속 모두 성공해야 쓸 수 있는 서비스라면 어떤 값을 봐야 하나요?', opts: ['pass@3 = 1.0. 3번 안에 성공이 반드시 있으니 안심해도 된다', 'pass^3 = 0.4. 3번이 모두 성공할 비율이다', 'pass@1 = 0.8. 한 번의 성공률이면 충분하다'], ans: 1, why: 'pass@3은 하나라도 성공하면 되는 값이라 연속 성공을 보장하지 않습니다. 5번 중 3번을 고르는 10가지 중 성공 4번만으로 이루어진 경우는 4가지뿐이라 pass^3은 0.4입니다.'},
  {ask: '두 에이전트 A와 B가 같은 과제에서 최종 통과율이 80%로 같습니다. 두 에이전트의 품질도 같다고 볼 수 있나요?', opts: ['같다. 결과가 같기 때문이다', '알 수 없다. 단계 수, 재시도, 검증 여부, 비용이 다를 수 있어 trace를 봐야 한다', '다르다. 같은 점수일 리 없다'], ans: 1, why: '최종 결과만 채점하면 재시도를 반복하다 운 좋게 통과한 실행이 정상 통과와 섞입니다. 경로와 비용은 trace에 있어서, 같은 점수라도 trace를 읽어야 차이가 보입니다.'},
]} />

<details>
<summary>더 깊이: 규약 현황, 연구 보고, 확인한 한계</summary>

- OpenTelemetry GenAI 규약은 Dash0의 정리 글(2026년 9월 갱신)에서 `gen_ai.*` 대부분이 Development 단계라고 소개됩니다. 공식 규격 문서가 아니라 제3자 정리라서 현재 상태는 다를 수 있습니다. 규약은 2026년 6월에 별도 저장소로 옮겨져 공식 문서 사이트의 GenAI 페이지에는 "별도 저장소로 이동했다"는 안내만 남아 있습니다. 최신 상태는 `open-telemetry/semantic-conventions-genai` 저장소에서 확인해야 합니다. 에이전트 규약이 "agent application"과 "agent framework" 둘로 나뉘어 논의된다는 설명은 OpenTelemetry 블로그(2025)에 있습니다.
- \(\tau\)-bench(Yao 외, 2024)의 초록은 당시 최신 function calling 에이전트가 과제의 50% 미만을 풀고 retail 영역에서 pass^8이 25% 미만이라고 보고했습니다. 2024년의 모델 결과이므로 지금 모델에 그대로 적용하면 안 됩니다. pass^k가 에이전트 신뢰도를 보려고 도입된 지표라는 점이 요점입니다.
- AgentLens의 10.7%는 OpenHands와 SWE-bench Verified의 한 표본(과제 60개, 실행 기록 2,614건 중 일부 과제를 뺀 1,815건)에서 나온 값입니다. 이 페이지는 초록과 AAIF의 인용에 기댔으므로 lucky pass의 정확한 판정 기준은 논문 본문을 확인해야 합니다.
- LangChain 자료는 운영 대화의 앞 N-1턴을 그대로 쓰고 마지막 턴만 에이전트가 생성하게 하는 N-1 testing을 소개합니다. multi-turn 케이스를 직접 쓰기 어려울 때의 방법입니다.
- 이 페이지의 LangChain, AAIF 자료는 각 제공사의 입장이 담긴 글입니다. 특정 제품(LangSmith, Langfuse 등)의 기능은 쓰기 전에 공식 문서로 확인합니다.

참고 자료

- Yao 외, \(\tau\)-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains, 2024. https://arxiv.org/abs/2406.12045
- AgentLens, the lucky-pass problem in SWE-agent evaluation, 2026. https://arxiv.org/abs/2605.12925
- AAIF, Agent Observability: What to Track First. https://aaif.io/blog/agent-observability-what-to-track-first
- LangChain, Agent Observability Powers Agent Evaluation. https://www.langchain.com/conceptual-guides/agent-observability-powers-agent-evaluation
- OpenTelemetry, AI Agent Observability: Evolving Standards and Best Practices, 2025. https://opentelemetry.io/blog/2025/ai-agent-observability/
- OpenTelemetry GenAI semantic conventions 저장소. https://github.com/open-telemetry/semantic-conventions-genai

</details>
