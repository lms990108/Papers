---
title: 프롬프트 캐싱 (prompt caching)
sidebar_position: 2.3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PrefixMatch from '@site/src/components/viz/inference/PrefixMatch';
import PromptCachingResend from '@site/src/components/viz/inference/PromptCachingResend';
import Term from '@site/src/components/Term';

prompt caching은 요청 사이에서 <Term>prompt</Term> 앞부분의 [KV cache](./kv-cache.md)를 다시 쓰는 기능입니다. 앞부분이 <Term>token</Term> 단위로 완전히 같으면 그 구간의 <Term>prefill</Term>을 건너뛰고 뒤의 새 token만 계산합니다. 호스팅 API에서는 입력 단가와 첫 응답 지연이 줄고 직접 서빙하면 prefill에 쓰던 <Term>GPU</Term> 시간이 줄어 같은 장비로 더 많은 요청을 받습니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **요청 JSON**: 켜는 방법이 제공사마다 다릅니다. Anthropic은 `cache_control`로 표시하고 OpenAI와 Gemini는 기본으로 켜져 있습니다.
- **응답 usage**: `cache_read_input_tokens`, `cache_creation_input_tokens`, `cached_tokens`가 적중 여부를 알려 줍니다. 로그에 남기지 않으면 캐시가 깨져도 청구서를 받아야 압니다.
- **prompt 조립 코드**: 도구 정의, <Term>system prompt</Term>, 대화 기록을 어떤 순서로 이어 붙이고 어떻게 직렬화하는지가 적중률을 정합니다.
- **자체 서빙 옵션**: <Term>vLLM</Term>의 `--enable-prefix-caching`, <Term>SGLang</Term>의 <Term>radix cache</Term>가 엔진 쪽 같은 기능입니다. → [컨티뉴어스 배칭](./serving.md)

## 배경

에이전트는 호출할 때마다 <Term>context</Term> 전체를 다시 보냅니다. [context engineering](../agent/context-engineering.md)의 12단계 예에서는 시스템 prompt와 도구 정의 6,000 token에 단계마다 3,500 token이 붙고 12번 호출의 입력을 모두 더하면 303,000 token입니다. 그런데 호출마다 새로 생긴 것은 3,500 token뿐이고 나머지는 직전 호출과 같은 글입니다. 아래 그림은 12번 호출의 입력을 막대로 그린 것입니다. 회색은 직전 호출 때 이미 보낸 글이고 주황은 이번 호출에서 처음 생긴 글입니다.

<PromptCachingResend />

그림 아래쪽 합계 막대처럼 303,000 token 중 258,500 token, 85.3%가 이미 보낸 글을 다시 보낸 양입니다. 같은 글이니 계산 결과를 저장해 두고 싶습니다. 모델의 답은 질문마다 달라서 저장할 수 없지만 앞 token의 <Term>key</Term>와 <Term>value</Term>는 저장할 수 있습니다. [프리필과 디코드](./prefill-decode.md)에서 본 대로 token 하나의 key와 value는 앞 token들이 정해지면 뒤에 무엇이 붙어도 바뀌지 않기 때문입니다. 한 요청 안에서 쓰는 이 저장을 요청 사이로 넓히면 prompt caching이 됩니다. 다만 아무 조각이나 재사용할 수는 없습니다. 처음부터 이어서 같은 구간만 됩니다.

## 원리: 왜 앞부분이 같아야 하는가

token 6개 \(t_1 \dots t_6\)으로 따라가 봅니다. 모델은 <Term>층</Term>을 지나며 token마다 벡터를 만듭니다. 첫 층에서 \(t_i\)의 key와 value는 \(t_i\) 자신의 <Term>임베딩</Term>에서 나옵니다. 둘째 층부터는 입력이 첫 층 <Term>어텐션</Term>의 출력인데, 생성용 모델의 어텐션은 각 token이 자기와 앞 token을 읽어 섞은 값입니다([셀프 어텐션](../nlp/self-attention.md)). 그래서 \(t_i\)의 key와 value는 층이 깊어질수록 \(t_1 \dots t_i\) 전부에 의존합니다. 뒤 token은 영향을 주지 못합니다(앞만 읽으므로).

위치도 앞에서부터 셉니다. [RoPE](../nlp/rope.md)는 token의 자리 번호만큼 <Term>query</Term>와 key 벡터를 회전시킵니다. 같은 token이어도 3번째에 있을 때와 4번째에 있을 때의 key가 다릅니다. 앞에 token이 하나 끼면 뒤 token의 자리 번호가 모두 하나씩 밀려서 key가 모두 달라집니다.

| 바뀐 곳 | 그대로 재사용 | 다시 계산 | 이유 |
| --- | --- | --- | --- |
| \(t_6\)만 바뀜 | \(t_1 \dots t_5\) | \(t_6\) | 앞 5개는 \(t_6\)을 읽지 않음 |
| \(t_4\)가 바뀜 | \(t_1 \dots t_3\) | \(t_4 \dots t_6\) | \(t_5\), \(t_6\)이 \(t_4\)를 읽으므로 내용이 같아도 값이 달라짐 |
| \(t_1\)이 바뀜 | 없음 | 6개 전부 | 모든 token이 \(t_1\)을 읽음 |
| \(t_1\) 앞에 \(t_0\)이 끼어듦 | 없음 | 7개 전부 | 내용은 그대로여도 자리 번호가 모두 밀림 |

네 번째 줄이 에이전트에서 가장 자주 나는 사고입니다. system prompt 맨 앞에 시각을 넣으면 뒤의 수천 token이 한 글자도 안 바뀌어도 전부 다시 계산합니다.

단위는 글자가 아니라 token입니다. 눈으로 같아 보여도 공백 하나가 달라지면 그 지점부터 token 열이 달라질 수 있습니다([토큰화](../nlp/tokenization.md)). 그리고 "가운데만 같은 구간"은 재사용하지 못합니다. 앞이 다르면 가운데의 key와 value도 달라지기 때문입니다. 재사용할 수 있는 것은 처음부터 이어서 같은 구간 하나입니다. 이 구간을 prefix라고 부릅니다.

## 엔진은 어떻게 맞춰 보나

직접 서빙하는 엔진은 token 열을 처음부터 끝까지 대조하지 않습니다. 저장된 prefix가 수천 개면 하나씩 비교할 수 없기 때문입니다. 대신 token 열을 일정한 개수로 잘라 블록(block)을 만들고 블록마다 hash(내용을 짧은 값으로 줄인 이름표)를 붙입니다. hash를 만들 때 앞 블록의 hash도 함께 넣어서 블록 하나의 hash가 처음부터 그 블록까지의 token 열 전체를 대표합니다. 그래서 맨 앞 블록 하나가 달라지면 뒤 블록의 hash가 줄줄이 달라집니다.

새 요청이 오면 엔진은 prompt를 블록으로 잘라 앞에서부터 hash를 찾고 처음으로 없는 곳에서 멈춥니다. 거기까지가 hit입니다. 가득 찬 블록만 저장되므로 끝에 남은 덜 찬 블록은 같아도 매번 다시 계산합니다. 블록이 16 token일 때 앞 4,010 token이 같으면 가득 찬 블록 250개, 즉 4,000 token이 hit이고 나머지 10 token은 다시 계산합니다. vLLM이 이 방식을 씁니다. SGLang은 같은 일을 나무 구조(radix tree)로 하지만 앞에서부터 이어서 같은 구간만 재사용한다는 점은 같습니다. 그래서 prompt를 짜는 규칙도 엔진과 상관없이 같습니다.

### 그림: 앞이 바뀌면 어디까지 hit인가
방금 설명한 조회를 아래 그림으로 그대로 따라가 봅니다. 위 줄은 이전 요청이 저장해 둔 블록 사슬(도구 3개, system 2개, 대화 4개)이고 아래 줄은 이번 요청의 블록으로, 앞에서부터 한 블록씩 비교합니다. 초록 실선은 hit, 빨강은 처음 달라진 블록입니다. 주황 점선은 miss가 된 블록입니다. 같은 내용의 블록이 저장돼 있는데도 앞이 달라 hash가 달라진 경우입니다. "맨 앞에 시각 추가"를 끝까지 따라가면 내용이 그대로인 블록의 hash가 왜 모두 바뀌는지 note로 볼 수 있습니다. 마지막 두 token은 어느 경우에도 블록이 다 차지 않아 캐시되지 않습니다.

<PrefixMatch />

### 왜 빠른가

hit한 구간은 prefill을 건너뜁니다. prefill은 입력 token을 병렬로 계산하는 단계라 입력이 길수록 첫 token이 늦게 나옵니다([프리필과 디코드](./prefill-decode.md)). 12번째 호출의 입력 44,500 token 중 41,000이 hit이면 새로 prefill할 token은 3,500이고 token 수로는 약 12.7배 적습니다. 새 token도 캐시된 key와 value를 읽어야 하므로 시간이 정확히 이 비율로 줄지는 않습니다. <Term>TTFT</Term>(첫 token이 나오기까지의 시간)가 줄고 직접 서빙한다면 GPU가 prefill에 쓰던 시간이 비어 다른 요청에 돌아가니 <Term>처리량</Term>도 늘어납니다. 같은 system prompt를 쓰는 요청끼리는 그 구간의 <Term>KV cache</Term>를 한 벌만 두고 나눠 쓰므로 GPU 메모리도 줄어듭니다.

반대로 새 요청이 기존 요청과 prefix를 공유하지 않으면 얻는 것이 없습니다. 또 줄어드는 것은 prefill 시간뿐이라 답이 긴 작업에서는 전체 시간에서 차지하는 몫이 작습니다.

## 호스팅 API에서는

호스팅 API는 내부 구현을 공개하지 않지만 겉모습은 같습니다. 앞에서부터 정확히 같은 구간만 재사용하고 어디까지 맞았는지는 응답 usage로 알려 줍니다. 제공사마다 켜는 법과 확인하는 필드가 다릅니다.

| | 켜는 법 | 특징 | 확인 |
| --- | --- | --- | --- |
| Anthropic | `cache_control`로 캐시할 끝 지점(breakpoint)을 표시 | 표시한 곳까지를 저장하고 읽음, 수명 선택 | `cache_read_input_tokens`, `cache_creation_input_tokens` |
| OpenAI | 기본 자동, `prompt_cache_key`는 라우팅 힌트 | hit를 보장하지 않음 | `cached_tokens` |
| Gemini | implicit 기본, explicit은 `caches.create` | implicit은 hit를 보장하지 않음 | 캐시된 token 필드 |

Anthropic의 usage는 이런 모양입니다. 12단계 예의 마지막 호출을 설명용으로 옮긴 값이고, 전체 입력은 세 입력 값의 합입니다.

```json
{
  "usage": {
    "input_tokens": 0,
    "cache_read_input_tokens": 41000,
    "cache_creation_input_tokens": 3500,
    "output_tokens": 500
  }
}
```

캐시에는 수명(TTL)이 있습니다. Anthropic은 기본 5분이고 읽을 때마다 갱신되며 추가 비용을 내고 1시간으로 늘릴 수 있습니다. 최소 길이(이보다 짧으면 오류 없이 캐시되지 않음), 가격 배율, 어떤 설정을 바꾸면 캐시가 무효가 되는지 같은 세부는 모델과 시기마다 달라서 쓰는 모델의 공식 문서로 확인합니다(아래 '더 깊이'의 링크).

## 에이전트 루프에서 적중률 지키기

배치 규칙은 하나로 모입니다. 요청마다 같은 것을 앞에, 바뀌는 것을 뒤에 두고 이미 보낸 부분은 건드리지 않습니다. 깨지는 원인은 대부분 이 규칙을 어긴 코드입니다.

| 규칙 | 깨지는 예 | 이유 |
| --- | --- | --- |
| 정적 → 동적 순서 | 도구 정의, system 지침, 장기 참고 자료, 대화 기록, 최신 질문 순서를 거꾸로 둠 | 바뀌는 곳 뒤는 전부 miss |
| 시각, 요청 ID를 앞에 넣지 않음 | system prompt 첫 줄에 `현재 시각: 14:03:22` | 위 그림의 시각 추가. 필요하면 최신 user 메시지 끝에 둠 |
| 도구 정의를 고정 | 상황에 따라 도구를 넣고 빼거나 순서를 바꿈, 설명 문구를 다듬음 | 도구 정의는 맨 앞이라 바뀌면 세 구간 전부 miss |
| 직렬화를 고정 | JSON 키 순서가 요청마다 다름(정렬 안 된 map이나 set을 순회), 공백이나 숫자 표기가 다름 | 사람 눈에는 같아도 token 열이 다름 |
| append-only | 이전 메시지를 고치거나 지우거나 순서를 바꿈 | 고친 위치부터 miss. 그림의 중간 수정과 삭제 |
| 모델과 설정을 고정 | 모델을 바꿈, thinking이나 <Term>effort</Term>, 이미지 유무를 바꿈 | 모델마다 KV가 따로이고, 추론 설정이나 이미지처럼 요청 앞부분의 렌더링을 바꾸는 설정은 그 뒤를 무효로 함(세부는 제공사 문서) |

직렬화는 눈으로 안 보여서 가장 늦게 발견됩니다. Python은 dict가 삽입 순서를 유지하지만 `set`을 JSON으로 바꾸거나 여러 곳에서 만든 dict를 합칠 때 순서가 달라집니다. 요청 본문을 만든 뒤 token 수를 세는 코드와 같은 함수를 쓰고 직렬화한 문자열의 hash를 로그에 남기면 앞부분이 바뀐 호출을 찾을 수 있습니다.

### compaction과 도구 결과 정리

오래된 기록을 요약하거나 지우면 정의상 앞부분이 바뀝니다. 바뀐 지점부터 뒤는 전부 새로 씁니다. 12단계 예에서 <Term k="compaction (context)">compaction</Term>이 일어난 호출은 시스템 6,000 token의 prefix를 그대로 읽고 요약 1,500 token과 새 내용을 쓰게 됩니다(계산은 [context engineering](../agent/context-engineering.md)). 그래서 건드리는 위치를 기록 부분으로 한정하고 system과 도구 정의는 그대로 둡니다. 도구 결과를 매 단계 하나씩 지우면 매번 miss가 나고, 가끔 한 번에 크게 지우면 한 번 쓰고 오래 읽습니다.

### 서브에이전트와 prefix 공유

서브에이전트마다 system prompt와 도구가 다르면 호출마다 첫 블록부터 달라서 캐시를 못 나눠 씁니다. 공유하려면 세 가지를 지킵니다.

- **공통 앞부분을 같게 둡니다.** 도구 정의(합집합으로 고정)와 공통 지침을 맨 앞에 두고, 역할별 지시는 그 뒤에 붙입니다. 쓰지 않을 도구가 context를 조금 차지하는 대가가 있고 그 대가가 miss보다 싼지는 12단계 예처럼 숫자로 확인합니다.
- **부모의 기록을 앞에 둔 채 이어 붙입니다.** 부모 context를 그대로 복사해 그 뒤에 지시를 붙이면 부모가 쓴 캐시를 읽습니다. 반대로 요약만 넘기면 새로 쓰는 대신 context가 작습니다. 어느 쪽이 싼지는 [멀티 에이전트](../agent/multi-agent.md)에서 본 token 계산과 같은 방식으로 비교합니다.
- **<Term>병렬 호출</Term>은 한 번 먼저 보냅니다.** 캐시는 첫 응답이 시작된 뒤에 읽을 수 있습니다. 같은 prefix로 서브에이전트 10개를 동시에 보내면 모두 쓰기가 되므로, 하나를 먼저 보내 응답이 시작된 뒤 나머지를 보냅니다.

## 측정과 비용 계산

적중률은 usage 값 세 개로 계산합니다. Anthropic은 전체 입력이 `cache_read_input_tokens + cache_creation_input_tokens + input_tokens`입니다.

\[
\text{적중률} = \frac{\text{cache\_read}}{\text{cache\_read} + \text{cache\_creation} + \text{input\_tokens}}
\]

12단계 루프를 이어서 계산합니다. 호출 \(k\)의 입력은 \(6{,}000 + 3{,}500k\)(\(k = 0 \dots 11\))입니다. 첫 호출만 6,000 전부를 쓰며 이후 호출은 직전 입력을 읽고 새로 붙은 3,500을 씁니다. 12번 합치면 새로 쓴 양은 \(6{,}000 + 11 \times 3{,}500 = 44{,}500\), 읽은 양은 \(303{,}000 - 44{,}500 = 258{,}500\)이라 적중률은 \(258{,}500 / 303{,}000 \approx 85.3\%\)입니다. 호출별로 보면 이렇습니다.

| 호출 | 입력 | 읽음 | 쓴 양 | 적중률 |
| --- | --- | --- | --- | --- |
| 1 | 6,000 | 0 | 6,000 | 0% |
| 2 | 9,500 | 6,000 | 3,500 | 63.2% |
| 6 | 23,500 | 20,000 | 3,500 | 85.1% |
| 12 | 44,500 | 41,000 | 3,500 | 92.1% |

호출이 쌓일수록 새로 붙는 양(3,500)이 전체에서 차지하는 몫이 줄어서 적중률이 올라갑니다. 비용은 가정으로 계산합니다. 읽기는 기본 입력 단가의 0.1배, 쓰기는 1.25배라고 두면(예시 가정이고 제공사와 모델마다 다릅니다) 상황별로 이렇습니다.

| 상황 | 입력 단가 환산 (token) | 캐시 없음 대비 |
| --- | --- | --- |
| 캐시 없음 | 303,000 | 100% |
| 정상: 끝 breakpoint가 매번 따라감 | \(44{,}500 \times 1.25 + 258{,}500 \times 0.1 = 81{,}475\) | 26.9% |
| 중간 메시지를 한 번 고침(7번째 호출, 앞 13,500 token 뒤가 바뀜) | 92,975 | 30.7% |
| system에만 breakpoint | \(6{,}000 \times 1.25 + 11 \times 6{,}000 \times 0.1 + 231{,}000 = 245{,}100\) | 80.9% |
| 맨 앞에 시각이 있어 매번 miss, 캐시는 켬 | \(303{,}000 \times 1.25 = 378{,}750\) | 125% |

마지막 줄을 보세요. 앞이 매번 달라지는데 캐시를 켜면 읽기는 한 번도 없고 쓰기 할증만 매번 붙어서, 켜지 않은 것보다 25% 비쌉니다. 위 계산은 모두 python으로 검산한 값입니다. system에만 breakpoint를 두는 설정은 도구 정의와 system만 읽고 대화 기록은 매번 새로 내는 구조라 이득이 작습니다.

### 몇 번 재사용해야 이득인가

쓰기에 할증이 있으면 한 번만 쓰고 끝나는 prefix는 손해입니다. 읽기 0.1배, 쓰기 1.25배라면 같은 prefix를 두 번째로 보낼 때부터 이득입니다(1.25 + 0.1 = 1.35가 캐시 없는 2보다 작음). 1시간 수명처럼 쓰기가 2배라면 세 번째부터 이득입니다. 재사용이 드문 prefix에는 긴 수명이 맞지 않습니다. 계산은 아래 '더 깊이'에 있습니다.

## 함정

- **TTL 만료.** 사용자가 5분 넘게 답하지 않거나 에이전트가 오래 걸리는 도구(긴 빌드, 느린 API)를 기다리면 캐시가 사라지고 다음 호출은 전부 쓰기입니다. 이어지는 간격이 길면 긴 TTL을 쓰되 위 손익분기를 확인합니다. 읽을 때마다 수명이 갱신되니 1~2분 간격으로 이어지는 루프는 만료되지 않습니다.
- **동시 요청.** 서브에이전트나 배치 작업을 한꺼번에 던지면 전부 쓰기가 됩니다. 앞의 "병렬 호출은 한 번 먼저 보냅니다"로 피합니다.
- **hit 보장 없음.** OpenAI는 key가 라우팅에 영향을 줄 뿐 보장하지 않는다고 적고 Gemini implicit도 보장하지 않습니다. 기대한 적중률은 usage로 직접 재야 합니다. 로그에 한 줄을 남기세요: 전체 입력 token, 읽은 token, 쓴 token, 적중률.
- **공유 범위.** 호스팅 API의 캐시는 조직(제공사에 따라 workspace) 사이에 공유되지 않습니다. 재사용되는 것은 입력의 계산 결과일 뿐 답이 아니라서, 사용자 A의 prompt에 대한 답이 사용자 B에게 가지는 않습니다. 직접 서빙하면 서버 하나의 모든 사용자가 같은 캐시를 쓰므로, 테넌트를 나눠야 하면 엔진 문서에서 격리 옵션을 확인합니다.
- **시맨틱 캐시와 다릅니다.** 시맨틱 캐시는 질문 임베딩이 비슷하면 이전 답을 그대로 돌려주어 모델 호출 자체를 건너뜁니다. prompt caching은 모델을 매번 돌리고 앞부분 계산만 재사용하므로 답은 요청마다 새로 만들어집니다. 시맨틱 캐시의 권한 문제와 도입 순서는 → [에이전트 스택 지도](../agent/agent-stack.md).

## 정리

1. 재사용 조건은 앞에서부터 token 단위로 완전히 같은 구간
   - causal 어텐션이라 token i의 key와 value가 앞 token 전부에 의존하고, <Term>RoPE</Term>의 자리 번호도 앞에서부터 셈
   - 앞에 한 token이 끼면 뒤 전부 miss. 가운데나 뒤만 같은 구간은 못 씀
2. 엔진은 블록마다 붙인 hash로 앞에서부터 맞춰 봄
   - hash에 앞 블록의 hash가 들어가 하나가 처음부터의 열을 대표. 가득 찬 블록만 캐시되어 끝의 덜 찬 부분은 매번 다시 계산
3. API는 켜는 법과 확인 필드만 다르고 원리는 같음
   - Anthropic은 `cache_control`로 표시, OpenAI와 Gemini는 기본 자동이지만 hit를 보장하지 않음
   - 최소 길이, 수명, 가격 배율, 무효화 조건은 모델과 시기마다 달라서 공식 문서로 확인
4. 정적 앞, 동적 뒤, 이미 보낸 부분은 건드리지 않음
   - 시각과 ID는 뒤로, 도구 정의와 JSON 키 순서는 고정, 기록은 append-only, compaction은 기록 부분만
   - 서브에이전트는 공통 도구와 지침을 앞에 두고 병렬 호출은 하나를 먼저 보냄
5. 적중률은 usage로 직접 측정하고 쓰기 할증을 계산에 넣음
   - 12단계 예에서 정상이면 적중률 85.3%, 비용 26.9%(읽기 0.1, 쓰기 1.25 가정). 앞이 매번 깨지면 125%라 캐시를 안 쓴 것보다 비쌈
   - 5분 TTL은 두 번째 호출부터, 1시간 TTL(쓰기 2배 가정)은 세 번째부터 이득

## 퀴즈

<Quiz items={[
  {ask: 'block이 16 token인 엔진에서 새 요청의 앞 4,010 token이 저장된 요청과 같습니다. 재사용되는 token은 몇 개인가요?', opts: ['4,010개. 같은 만큼 모두 재사용한다', '4,000개. 가득 찬 block 250개까지만 재사용한다', '3,984개. 안전하게 한 block을 덜 쓴다'], ans: 1, why: '가득 찬 block만 hash가 만들어져 재사용됩니다. 4,010 ÷ 16의 몫이 250이므로 250 × 16 = 4,000 token이 hit이고 나머지 10 token은 덜 찬 block이라 다시 계산합니다.'},
  {ask: '긴 system prompt의 첫 줄에 요청 ID를 넣고 prompt caching을 켰더니, 켜기 전보다 입력 비용이 늘었습니다. 읽기 0.1배, 쓰기 1.25배 가정에서 가장 그럴듯한 원인은 무엇인가요?', opts: ['읽기 단가가 입력 단가보다 높아서', 'TTL이 5분이라 캐시가 너무 빨리 사라져서', '앞이 매번 달라 hit가 없고 쓰기 할증만 매번 붙어서'], ans: 2, why: '첫 줄이 달라지면 뒤의 모든 블록 hash가 달라져 읽기가 0이 되고, 전체를 쓰기 단가(1.25배)로 매번 냅니다. 입력 전체 기준으로 캐시를 안 쓸 때의 125%가 됩니다. 요청 ID는 맨 뒤의 최신 user 메시지로 옮깁니다.'},
]} />

## 영상으로 보기

- [What is Prompt Caching? Optimize LLM Latency with AI Transformers](https://www.youtube.com/watch?v=u57EnkQaUTY): IBM Technology, 약 9분, 영어
- [KV 캐시, 15분 만에 이해하기 — 클로드 코드·코덱스 프롬프트 캐시와 같은 걸까?](https://www.youtube.com/watch?v=0AHNPdxJtTQ): 단테, 약 15분

<details>
<summary>더 깊이: 손익분기 계산, 확인한 공식 문서</summary>

prefix를 \(n\)번 보낼 때 첫 번째가 쓰기이고 나머지가 읽기라면 비용은 \(w + (n-1)r\)이고 캐시 없이는 \(n\)입니다.

```python
r, w = 0.1, 1.25
n = 1
while w + (n - 1) * r >= n:
    n += 1
print(n)  # 2
```

\(w = 1.25\), \(r = 0.1\)이면 \(n = 1\)에서 1.25 대 1로 손해이고 \(n = 2\)에서 1.35 대 2로 이득입니다. 쓰기를 2배로 가정하면 \(n = 2\)가 2.1 대 2로 손해이고 \(n = 3\)에서 2.2 대 3으로 이득입니다. 요청마다 읽을지 쓸지가 확률 \(p\)로 갈린다면 \(p \cdot r + (1-p) \cdot w < 1\)에서 \(p > (w-1)/(w-r)\)이므로 쓰기 1.25배는 약 21.7%, 2배는 약 52.6%를 넘어야 이득입니다.

엔진 내부는 이렇습니다. vLLM은 block hash에 앞 block의 hash와 token, 그리고 LoRA ID나 멀티모달 입력의 hash 같은 추가 값을 넣습니다. 쓰는 요청 수(ref count)가 0이 된 block은 바로 지우지 않고 대기열에 두었다가 오래 안 쓴 것부터 덮어씁니다(LRU). SGLang의 radix tree는 간선에 token 열을 붙이고, 새 요청이 간선 중간까지만 같으면 노드를 둘로 쪼개 앞 반을 공유합니다.

hit한 구간의 key와 value는 이전에 계산한 값 그대로 읽는 것이라 원리상 다시 계산한 값과 같아야 하지만, 엔진 구현에 따라 연산 순서가 달라 수치가 미세하게 다를 수 있는지는 공식 문서로 확인하지 못했습니다.

참고한 공식 문서입니다(2026년 12월 확인).

- vLLM Automatic Prefix Caching 설계: https://docs.vllm.ai/en/latest/design/prefix_caching/ (block hash의 구성, 가득 찬 block만 캐시, ref count, free queue와 LRU, block 4 token 예)
- vLLM Automatic Prefix Caching 사용: https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/ (켜는 플래그, 이득이 없는 경우, 앞에서 이어진 가득 찬 block만 재사용)
- SGLang RadixAttention 소개: https://lmsys.org/blog/2024-01-17-sglang/ (radix tree, 노드 쪼개기, 잎 LRU, cache-aware scheduling)
- SGLang HiCache 설계: https://docs.sglang.io/advanced_features/hicache_design.html (page 크기와 일치 단위)
- Anthropic prompt caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching (automatic과 explicit, prefix 순서, TTL, usage 필드, 무효화 조건, 동시 요청, 격리)
- OpenAI prompt caching: https://developers.openai.com/api/docs/guides/prompt-caching (기본 자동, `prompt_cache_key`, 수명 설정, `cached_tokens`, prefix를 바꾸는 원인)
- Gemini caching: https://aistudio.google.com/docs/caching (implicit 기본, 보장 없음, explicit의 `caches.create`)

확인하지 못해서 단정하지 않은 것은 다음과 같습니다.

- vLLM의 요청별 cache salt 파라미터 이름과 prefix caching의 현재 기본값(위 사용 문서는 기본값을 적지 않음). 버전 확인 필요.
- Gemini의 explicit cache 기본 TTL과 가격, 세 제공사의 모델별 최소 길이와 가격 배율(이 문서의 배율은 모두 예시 가정).
- 서브에이전트에서 부모 기록을 그대로 복사해 prefix를 공유하는 방식의 효과는 위 원리에서 따라오는 설계 방법이고, 제공사 문서가 이 방식을 권한다고 확인하지는 않았습니다.

hash 충돌에 대해서는 vLLM 문서가 v0.11 이전에는 충돌이 없다고 보장되지 않았고 기본값이 `sha256`로 바뀌었다고 적습니다. 그림의 네 자리 hash는 설명용 FNV-1a이고 실제 엔진의 값이 아닙니다.

</details>
