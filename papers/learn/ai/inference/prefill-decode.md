---
title: 프리필과 디코드 (prefill, decode)
sidebar_position: 1
sidebar_custom_props:
  short: prefill과 decode
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PrefillDecodeFlow from '@site/src/components/viz/inference/i1/PrefillDecodeFlow';
import PrefillDecodeTimeBars from '@site/src/components/viz/inference/i1/PrefillDecodeTimeBars';
import Term from '@site/src/components/Term';

<Term>LLM</Term> 서빙은 두 구간으로 나뉩니다. <Term>prompt</Term>의 <Term>token</Term>을 한꺼번에 읽는 구간이 prefill이고, 그다음부터 token을 하나씩 이어 쓰는 구간이 decode입니다. 응답이 느릴 때 어느 구간이 느린지에 따라 고칠 곳이 완전히 달라집니다.

- **지연 시간**: 첫 token이 나오기까지의 시간(TTFT)은 prefill이, token 사이의 간격(TPOT)은 decode가 정합니다.
- **<Term>에이전트 루프</Term>**: 단계마다 쌓인 기록 전체를 다시 읽으므로, 짧은 답을 내는 단계에서도 prefill이 시간의 큰 몫을 차지할 수 있습니다.
- **입력과 출력의 단가 차이**: 입력 token과 출력 token의 요금은 두 구간의 계산 방식 차이 때문에 다릅니다.
- **<Term>prompt caching</Term>**: 앞부분이 같으면 prefill을 건너뜁니다. → [프롬프트 캐싱](./prompt-caching.md)

## 배경

LLM은 token을 하나씩 이어 쓰고([다음 token](../nlp/next-token.md)), 새 token 하나를 만들려면 그 앞의 모든 token을 읽어야 합니다. 그래서 서빙에는 성격이 다른 일이 둘 생깁니다. 사용자가 보낸 prompt를 읽는 일은 token이 이미 다 주어져 있어서 한꺼번에 처리할 수 있습니다. 답을 쓰는 일은 <Term>다음 token</Term>이 앞 token을 고른 뒤에야 정해져서 하나씩 순서대로 할 수밖에 없습니다. 앞의 일이 prefill, 뒤의 일이 decode입니다.

모델을 한 번 돌린다는 것은 <Term>가중치</Term>(모델이 학습으로 얻은 숫자 묶음)를 메모리에서 읽어 token의 숫자에 곱하는 일입니다. 70억 <Term>파라미터</Term> 모델은 수 하나를 2바이트로 저장하는 <Term>bfloat16</Term> 형식에서 14GB입니다. 같은 모델이 prompt 4 token을 읽는 prefill과 이어서 token을 하나씩 쓰는 decode를 아래 그림에 나란히 놓았습니다.

<PrefillDecodeFlow />

prefill은 모델 한 번에 token 4개를 함께 처리하고 decode는 token마다 모델을 한 번씩 돌립니다. 이 차이가 뒤에서 시간 차이의 이유가 됩니다.

두 구간은 <Term>KV cache</Term>로 이어집니다. 그림의 보라색 칸이 KV cache입니다. prefill이 prompt를 읽으며 token마다 <Term>key</Term>와 <Term>value</Term>([셀프 어텐션](../nlp/self-attention.md)에서 <Term>어텐션</Term> 점수와 출력을 만드는 데 쓰는 값)를 만들어 <Term>GPU</Term> 메모리에 남깁니다. 앞 token의 key와 value는 뒤에 무엇이 붙어도 바뀌지 않습니다. 그래서 decode는 한 step마다 새 token의 몫만 계산해 덧붙이고(주황색 칸) 앞의 것은 남겨 둔 값을 읽습니다. 그 계산과 메모리는 [KV 캐시](./kv-cache.md)에서 다룹니다.

## 계산

TTFT(time to first token)는 요청을 보낸 뒤 첫 token이 나올 때까지의 시간이고, TPOT(time per output token)는 그 뒤 출력 token 하나당 걸리는 시간입니다. 응답 시간은 대략 이렇게 나뉩니다.

\[
\text{응답 시간} \approx \mathrm{TTFT} + (\text{출력 token 수}) \times \mathrm{TPOT}
\]

token 하나당 걸리는 시간은 prefill이 decode보다 훨씬 짧습니다. 하는 일이 다르기 때문입니다. prefill은 token 여러 개가 가중치를 한 번 읽는 동안 함께 곱해져서 계산이 빽빽합니다(계산 속도가 시간을 정하는 compute-bound). decode는 token 하나를 만들 때마다 가중치 전체를 다시 읽습니다. 위의 14GB를 메모리 대역폭(1초에 읽을 수 있는 양)이 초당 2TB인 GPU가 읽으면 읽는 데만 7ms가 듭니다(메모리에서 읽는 속도가 시간을 정하는 memory-bound). token 하나에 최소 7ms이므로 요청 하나의 속도는 이론상 초당 140 token 안팎이 상한입니다.

이 차이를 예시 값으로 옮겨 봅니다. prefill이 초당 10,000 token을 읽고 TPOT가 25ms라고 합시다(서빙 환경마다 다르며, 계산을 보이려고 고른 값입니다). 입력이 2,000 token이면 TTFT는 약 0.2초, 20,000 token이면 약 2초입니다. 입력이 아주 길어지면 어텐션 계산이 길이보다 빨리 늘어서 이보다 더 걸립니다.

같은 식에 성격이 다른 요청 두 개를 넣어 봅니다.

```text
요청             입력      출력    prefill   decode           합
챗 답변          2,000     500     0.2초     500 × 25ms = 12.5초    12.7초
에이전트 한 단계  30,000     80     3.0초      80 × 25ms =  2.0초     5.0초
```

이 표를 같은 눈금의 막대로 그리면 아래와 같습니다. 파랑이 prefill, 주황이 decode입니다. 아래 두 줄은 <Term>에이전트</Term> 한 단계를 고치는 두 가지 방법을 더한 것입니다.

<PrefillDecodeTimeBars />

첫 줄의 챗 답변은 시간 대부분이 decode라서 답을 짧게 쓰게 하면 줄어듭니다. 둘째 줄의 에이전트 한 단계는 반대로 prefill이 더 큽니다. 대화 기록과 도구 결과가 쌓여 입력은 긴데 내놓는 것은 짧은 도구 호출이기 때문입니다. 셋째 줄처럼 출력을 80 token에서 40 token으로 줄이면 40 × 25ms = 1.0초가 빠집니다. 넷째 줄은 입력 30,000 token 중 26,000 token이 캐시에 적중한 경우입니다. 그만큼은 읽지 않으니 26,000 ÷ 10,000 = 2.6초가 빠집니다. 같은 "느리다"라도 어디를 고칠지는 두 구간을 나눠 재야 정해집니다.

## 느린 구간 가려내기

호스팅 API는 서버 안을 볼 수 없으니 클라이언트에서 잽니다. 스트리밍으로 받으면서 시각 세 개를 기록합니다. 요청을 보낸 시각, 첫 token이 도착한 시각, 마지막 token이 도착한 시각입니다. 요청 시각을 0초로 두고 첫 token이 3.1초, 마지막 token이 5.1초에 왔고 출력이 80 token이었다면 이렇게 계산합니다.

```text
TTFT = 3.1 − 0 = 3.1초
TPOT = (5.1 − 3.1) ÷ 80 = 0.025초 = 25ms
```

TTFT에는 prefill 말고도 네트워크 왕복과 서버 대기열에서 기다린 시간이 섞여 있습니다. 이 몫을 떼어 내려면 입력이 아주 짧은 요청을 기준으로 함께 잽니다. 입력 500 token 요청의 TTFT가 0.4초라면 0.4초 안팎은 입력 길이와 상관없는 고정 몫입니다. 입력 30,000 token에서 TTFT가 3.1초라면 그중 약 2.7초가 입력을 읽는 데 들어간 시간입니다.

prefill 때문인지 확인하려면 같은 요청을 입력 길이만 바꿔 보냅니다. 1,000, 10,000, 30,000 token처럼 늘려 가며 각각 여러 번 보내고 가운데 값을 봅니다. 입력 길이를 따라 TTFT가 늘고 TPOT는 거의 그대로라면 prefill이 원인입니다. 입력 길이와 상관없이 TTFT가 들쭉날쭉하면 대기열이나 네트워크 쪽을 의심합니다.

길이는 짐작하지 말고 API 응답의 usage에서 읽습니다. 다음 두 값을 확인합니다.

- **입력 token 수**: 이미지 한 장은 수백에서 수천 token이 되기도 해서 생각보다 입력이 훨씬 긴 경우가 많습니다. → [VLM](../deep-learning/vlm.md)
- **캐시에서 읽은 token 수**: 0이면 매번 처음부터 prefill하고 있다는 뜻입니다. 필드 이름은 제공사마다 다릅니다. → [프롬프트 캐싱](./prompt-caching.md)

출력 쪽도 usage로 확인합니다. <Term>추론 모델</Term>은 화면에 보이지 않는 생각 token도 출력 token으로 세므로, 보이는 답이 짧아도 decode가 길 수 있습니다. → [추론 모델](./reasoning-models.md)

모델 서버를 직접 운영하면 <Term>vLLM</Term> 같은 엔진이 TTFT와 token 간격을 지표로 내주므로 대시보드에서 바로 볼 수 있습니다. 이때 엔진이 prefill과 decode를 한 회전에 섞어 돌리므로 한 사용자의 긴 prompt가 다른 사용자의 token 간격을 벌리기도 합니다. → [컨티뉴어스 배칭](./serving.md), [KV 캐시의 증상](./kv-cache.md#에이전트와-서빙에서-보이는-증상)

## 구간별로 줄이는 방법

TTFT가 문제라면 prefill에서 읽을 token을 줄입니다.

- **prompt caching**: <Term>system prompt</Term>, 도구 정의, 긴 문서처럼 매번 같은 내용을 앞에 두고 현재 시각이나 사용자 이름처럼 바뀌는 값은 뒤에 둡니다. 앞부분이 한 글자라도 바뀌면 그 뒤는 전부 다시 계산합니다.
- **쌓이는 기록 정리**: 오래된 도구 결과를 지우거나 요약합니다. → [컨텍스트 엔지니어링](../agent/context-engineering.md)
- **넣는 양 조절**: 검색 결과 개수를 줄이고 이미지 해상도는 읽어야 할 글자가 깨지지 않을 만큼만 남깁니다.

TPOT와 출력 길이가 문제라면 decode 쪽을 줄입니다.

- **출력 줄이기**: 간결하게 답하라는 지시, `max_tokens` 상한, JSON에서 쓰지 않는 필드 제거, 추론 모델의 생각 예산 조절이 효과가 있습니다.
- **더 작거나 양자화한 모델**: decode는 가중치를 읽는 시간이 정하므로 읽는 바이트가 줄면 TPOT가 줄어듭니다. → [효율적 추론](./efficient-inference.md)

스트리밍은 총 시간을 줄이지 않고 첫 token이 보이는 시점만 앞당깁니다. 사람이 읽는 챗 화면에서는 체감이 크게 나아지지만, 도구 호출처럼 인자가 다 와야 실행할 수 있는 출력에서는 기다리는 시간이 같습니다.

## 정리

1. 응답 시간은 TTFT와 출력 token 수 × TPOT의 합
   - TTFT는 prefill과 대기열·네트워크가, TPOT는 decode가 정함
   - 스트리밍 시각 세 개로 나눠 재고 짧은 입력 요청으로 고정 몫을 뗌
2. 어느 구간이 큰지는 입력과 출력의 비율이 정함
   - 챗 답변(입력 2,000, 출력 500)은 98%가 decode, 에이전트 한 단계(입력 30,000, 출력 80)는 60%가 prefill
   - 입력 길이만 바꿔 보내 TTFT가 따라 늘면 prefill이 원인
3. prefill 쪽은 읽을 token을 줄임
   - 바뀌지 않는 내용을 앞에 두어 캐시 적중을 지킴. [LLM](../nlp/llm.md)의 에이전트 루프 예에서 캐시가 유지되면 10번의 prefill이 110,000 token에서 20,000 token으로 줄어듦
   - 적중 여부와 입력 token 수는 usage에서 확인. 캐시에는 유효 시간이 있어 오래 끊기면 사라짐
4. decode 쪽은 출력을 줄임
   - 간결한 지시, `max_tokens`, 불필요한 필드 제거, 생각 예산. 보이지 않는 생각 token도 decode 시간
5. 두 구간을 잇는 KV cache는 메모리를 씀
   - 긴 <Term>context</Term>와 많은 동시 요청이 GPU 메모리를 채우고 모자라면 대기나 재계산으로 TTFT가 늘어남 → [KV 캐시](./kv-cache.md)

## 퀴즈

<Quiz items={[
  {ask: '긴 system prompt 맨 앞에 "현재 시각: 14:03:22"를 넣었습니다. 매 요청마다 시각이 바뀝니다. prompt caching은 어떻게 되나요?', opts: ['시각이 바뀌어도 그 뒤의 긴 system prompt는 캐시된다', '앞부분이 바뀌므로 그 뒤 전체가 매번 다시 계산된다', '시각 부분만 다시 계산된다'], ans: 1, why: '캐시는 앞에서부터 이어서 같은 구간에만 적용됩니다. 맨 앞이 바뀌면 그 뒤가 같아도 캐시를 쓰지 못합니다. 바뀌는 값은 prompt 뒤쪽으로 옮겨야 합니다.'},
  {ask: '챗 답변이 너무 느려서 줄이려 합니다. 입력을 1,000 token 줄이는 것과 출력을 100 token 줄이는 것 중 보통 어느 쪽이 시간을 더 줄이나요?', opts: ['입력 1,000 token 줄이기', '출력 100 token 줄이기', '거의 같다'], ans: 1, why: '출력은 token마다 한 번씩 모델이 돌아 100 token이면 TPOT 25ms 기준 2.5초입니다. 입력 1,000 token은 prefill에서 한꺼번에 처리되어 보통 그보다 짧게 걸립니다(초당 10,000 token이면 0.1초). 서빙 환경에 따라 달라지지만 token당 시간은 출력이 훨씬 큽니다.'},
  {ask: '에이전트의 한 단계를 재 보니 TTFT 3.1초, 출력 80 token, 총 5.1초였습니다. 입력 500 token짜리 요청의 TTFT는 0.4초입니다. 먼저 볼 곳은 어디인가요?', opts: ['출력을 줄이도록 지시를 고친다', 'usage에서 입력 token 수와 캐시 적중을 확인한다', '스트리밍을 켠다'], ans: 1, why: '5.1초 중 3.1초가 첫 token 전이고, 짧은 입력의 0.4초를 빼면 약 2.7초가 입력을 읽는 데 들었습니다. 입력이 얼마나 길고 그중 얼마가 캐시에 적중했는지부터 봐야 합니다. 출력 80 token은 2초라 줄여도 이득이 작고, 스트리밍은 도구 호출이 끝나는 시간을 바꾸지 않습니다.'},
]} />

<details>
<summary>더 깊이: 바이트당 연산, KV recomputation, 긴 입력의 prefill, 디코딩 방법</summary>

- 연산 횟수를 읽은 바이트로 나눈 값이 arithmetic intensity입니다. \(4 \times 4\) 가중치(bfloat16, 32바이트)에 token \(M\)개를 곱하면 연산이 \(2 \times M \times 16\)번입니다. prefill 4 token은 128번 연산에 32바이트 읽기라 바이트당 4번이고, decode 1 token은 32번에 32바이트라 바이트당 1번입니다. 행렬이 커져도 이 값은 한 번에 곱하는 token 수가 정합니다. 여러 요청을 묶어 decode에 token을 늘리는 것이 continuous batching의 원리입니다.
- 캐시가 없으면 다섯째 token을 만들 때 앞 4 token의 곱을 다시 합니다. 이 예에서 연산이 32번 대신 160번입니다. 캐시가 모자라 지우고 prefill을 처음부터 다시 하는 것을 KV recomputation이라고 합니다.
- prefill의 연산 중 가중치를 곱하는 부분은 입력 길이 \(n\)에 비례하고, 어텐션 점수는 token 쌍마다 하나라 \(n^2\)에 비례합니다. 입력이 2배가 되면 어텐션 몫은 4배입니다. 짧은 입력에서는 가중치 곱이 대부분이라 TTFT가 길이에 거의 비례하지만, 수만 token을 넘으면 어텐션 몫이 커져 그보다 빨리 늘어납니다. → [희소 어텐션](./sparse-attention.md)
- 모델은 token마다 점수(logit)를 내고, 소프트맥스를 거쳐 비율이 되며, 그 로그가 logprob입니다. 점수 2, 1, 0의 비율은 0.665, 0.245, 0.090입니다.
- greedy는 가장 큰 비율을 고릅니다. top-k는 상위 k개만 남깁니다. top-p는 큰 비율부터 더해 합이 p가 되는 곳에서 끊습니다. p가 0.9면 0.665와 0.245가 남습니다. min-p는 1등 비율에 정한 값을 곱한 것보다 작은 후보를 버립니다.
- EOS는 문장이 끝났다는 특수 token으로, 이것이 뽑히면 decode를 멈춥니다. beam search는 후보 문장을 여러 개 유지하며 logprob 합이 큰 길을 남깁니다.
- 요청 하나의 TPOT를 줄이려면 모델을 작게 하거나 양자화해 읽는 바이트를 줄이는 방법이 있습니다. 처리량을 올리려면 여러 요청을 묶습니다. → [컨티뉴어스 배칭](./serving.md)

</details>
