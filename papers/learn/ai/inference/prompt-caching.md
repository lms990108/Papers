---
title: 프롬프트 캐싱 (prompt caching)
sidebar_position: 2.3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PrefixMatch from '@site/src/components/viz/inference/PrefixMatch';

prompt caching은 요청 사이에서 prompt 앞부분의 [KV cache](./kv-cache.md)를 다시 쓰는 기능입니다. 앞부분이 token 단위로 완전히 같으면 그 구간의 prefill을 건너뛰고 뒤의 새 token만 계산합니다. 호스팅 API에서는 입력 단가와 첫 응답 지연이 줄고 직접 서빙하면 prefill에 쓰던 GPU 시간이 줄어 같은 장비로 더 많은 요청을 받습니다.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **요청 JSON**: Anthropic은 `cache_control`, OpenAI는 `prompt_cache_key`, Gemini는 `caches.create`와 `cached_content`입니다. 켜는 방법이 제공사마다 다릅니다.
- **응답 usage**: `cache_read_input_tokens`, `cache_creation_input_tokens`, `cached_tokens`가 적중 여부를 알려 줍니다. 로그에 남기지 않으면 캐시가 깨져도 청구서를 받아야 압니다.
- **prompt 조립 코드**: 도구 정의, system prompt, 대화 기록을 어떤 순서로 이어 붙이고 어떻게 직렬화하는지가 적중률을 정합니다.
- **자체 서빙 옵션**: vLLM의 `--enable-prefix-caching`, SGLang의 radix cache가 엔진 쪽 같은 기능입니다. → [컨티뉴어스 배칭](./serving.md)

## 배경

에이전트는 호출할 때마다 context 전체를 다시 보냅니다. [context engineering](../agent/context-engineering.md)의 12단계 예에서는 시스템 prompt와 도구 정의 6,000 token에 단계마다 3,500 token이 붙고 12번 호출의 입력을 모두 더하면 303,000 token입니다. 그런데 호출마다 새로 생긴 것은 3,500 token뿐이고 나머지는 직전 호출과 같은 글입니다.

같은 글이니 계산 결과를 저장해 두고 싶습니다. 모델의 답은 질문마다 달라서 저장할 수 없습니다. 저장할 수 있는 것은 앞 token의 key와 value입니다. [프리필과 디코드](./prefill-decode.md)에서 본 대로 token 하나의 key와 value는 앞 token들이 정해지면 뒤에 무엇이 붙어도 바뀌지 않기 때문입니다. 한 요청 안에서 쓰는 이 저장을 요청 사이로 넓히면 prompt caching이 됩니다.

다만 아무 조각이나 재사용할 수는 없습니다. 어떤 조건에서 재사용이 가능한지가 이 문서의 첫 주제이고 그 조건 때문에 prompt를 어떻게 짜야 하는지가 마지막 주제입니다.

## 원리: 왜 앞부분이 같아야 하는가

token 6개 \(t_1 \dots t_6\)으로 따라가 봅니다. 모델은 층을 지나며 token마다 벡터를 만듭니다. 첫 층에서 \(t_i\)의 key와 value는 \(t_i\) 자신의 임베딩에서 나옵니다. 둘째 층부터는 입력이 첫 층 어텐션의 출력인데, 생성용 모델의 어텐션은 각 token이 자기와 앞 token을 읽어 섞은 값입니다([셀프 어텐션](../nlp/self-attention.md)). 그래서 \(t_i\)의 key와 value는 층이 깊어질수록 \(t_1 \dots t_i\) 전부에 의존합니다. 뒤 token은 영향을 주지 못합니다(앞만 읽으므로).

위치도 앞에서부터 셉니다. [RoPE](../nlp/rope.md)는 token의 자리 번호만큼 query와 key 벡터를 회전시킵니다. 같은 token이어도 3번째에 있을 때와 4번째에 있을 때의 key가 다릅니다. 앞에 token이 하나 끼면 뒤 token의 자리 번호가 모두 하나씩 밀려서 key가 모두 달라집니다.

| 바뀐 곳 | 그대로 재사용 | 다시 계산 | 이유 |
| --- | --- | --- | --- |
| \(t_6\)만 바뀜 | \(t_1 \dots t_5\) | \(t_6\) | 앞 5개는 \(t_6\)을 읽지 않음 |
| \(t_4\)가 바뀜 | \(t_1 \dots t_3\) | \(t_4 \dots t_6\) | \(t_5\), \(t_6\)이 \(t_4\)를 읽으므로 내용이 같아도 값이 달라짐 |
| \(t_1\)이 바뀜 | 없음 | 6개 전부 | 모든 token이 \(t_1\)을 읽음 |
| \(t_1\) 앞에 \(t_0\)이 끼어듦 | 없음 | 7개 전부 | 내용은 그대로여도 자리 번호가 모두 밀림 |

네 번째 줄이 에이전트에서 가장 자주 나는 사고입니다. system prompt 맨 앞에 시각을 넣으면 뒤의 수천 token이 한 글자도 안 바뀌어도 전부 다시 계산합니다.

단위는 글자가 아니라 token입니다. 눈으로 같아 보여도 공백 하나가 달라지면 그 지점부터 token 열이 달라질 수 있습니다([토큰화](../nlp/tokenization.md)). 그리고 "가운데만 같은 구간"은 재사용하지 못합니다. 앞이 다르면 가운데의 key와 value도 달라지기 때문입니다. 재사용할 수 있는 것은 처음부터 이어서 같은 구간 하나입니다. 이 구간을 prefix라고 부릅니다.

## 엔진 쪽 구현

직접 서빙하는 엔진이 이 조건을 어떻게 판정하는지 봅니다. token 열을 처음부터 끝까지 대조하면 요청마다 비용이 들고 저장된 prefix가 수천 개일 때 하나씩 비교할 수도 없습니다. 그래서 엔진은 미리 정한 단위로 이름표를 붙이고 이름표를 찾는 방식을 씁니다. 두 가지가 대표적입니다.

### vLLM: 블록 hash 사슬

vLLM은 KV cache를 block(고정된 개수의 token을 담는 칸, [PagedAttention](./serving.md))으로 나눠 저장합니다. 가득 찬 block마다 hash(내용을 짧은 값으로 줄인 이름표)를 만들고 이 hash에 앞 block의 hash를 넣습니다. 공식 설계 문서의 구성은 이렇습니다.

```text
block hash = hash(앞 block의 hash, 이 block의 token들, 추가 값)
추가 값: LoRA ID, 멀티모달 입력의 hash, cache salt 등
```

앞 block의 hash가 들어가므로 block의 hash 하나가 처음부터 거기까지의 token 열 전체를 대표합니다. 맨 앞 block 하나가 달라지면 뒤 block의 hash가 줄줄이 달라집니다. 그래서 hash만 찾으면 prefix 일치가 판정됩니다. 요청이 오면 prompt를 block으로 잘라 앞에서부터 hash를 계산하고 저장된 hash 표에 있는 동안만 hit로 칩니다. 처음 없는 곳에서 멈춥니다.

저장된 block은 ref count(지금 그 block을 쓰는 요청이 몇 개인지 센 값)를 가집니다. 새 요청이 hit한 block을 쓰면 값이 늘고 요청이 끝나면 줄어듭니다. 0이 되어도 바로 지우지 않고 free queue라는 줄로 보냅니다. 문서에 따르면 다시 쓸 block을 새로 할당할 때 이 줄의 맨 앞(가장 오래 안 쓴 것, LRU)부터 꺼내 hash를 지우고 덮어씁니다. 요청이 끝나 block을 반납할 때는 그 요청의 마지막 block부터 줄에 넣어서 먼저 지워지게 합니다. 뒤쪽 block일수록 더 긴 token 열을 대표해서 다시 쓰일 가능성이 낮다는 이유입니다.

block이 4 token인 문서의 예로 따라갑니다. 요청 1이 14 token이면 가득 찬 block은 3개(token 1~4, 5~8, 9~12)이고 남은 2 token은 덜 찬 block이라서 저장되지 않습니다. 요청 2가 앞 10 token을 요청 1과 공유하고 이후가 다릅니다. 앞 두 block(8 token)은 hash가 같아 hit이고 셋째 block은 4 token 중 2개만 같아서 hash가 다르므로 miss입니다. 다시 계산하는 token은 같은 2개를 포함해 6개입니다.

같은 10 token 공유라도 block 크기에 따라 hit 폭이 달라집니다.

| block 크기 | hit | 다시 계산 |
| --- | --- | --- |
| 2 token | 10 | 4 |
| 4 token | 8 | 6 |
| 8 token | 8 | 6 |
| 16 token | 0 | 14 |

block 크기는 서로 맞바꾸는 선택입니다. 크면 관리해야 할 이름표가 줄지만 가득 차지 않아 버리는 끝부분이 커집니다. 12단계 예에서 12번째 호출의 hit 구간 41,000 token은 block 16이면 40,992 token(8 token은 덜 찬 block)입니다. 길이가 수천 token이면 이 오차는 작습니다. 공식 문서는 prefix caching이 앞에서 이어진 가득 찬 block만 재사용한다고 적고 다중 라운드 대화는 이전 메시지가 token 단위로 같고 새 내용이 끝에 붙을 때만 재사용된다고 설명합니다.

### SGLang: radix tree

SGLang의 RadixAttention은 같은 문제를 나무로 풉니다. 공식 블로그 설명에서 radix tree는 token 열을 key로, 그 token들의 KV cache를 value로 저장하고 한 칸이 token 하나인 일반 trie와 달리 간선(edge)에 token 열 전체를 붙입니다. 요청 3개를 보면 이렇습니다.

```text
요청 1: [S S S S] [a b]       S = 공통 system prompt
요청 2: [S S S S] [a c]
요청 3: [S S S S] [d]

root ─ [S S S S] ─┬─ [a] ─┬─ [b]     요청 1
                  │       └─ [c]     요청 2
                  └─ [d]             요청 3
```

새 요청은 root에서 내려가며 가장 길게 맞는 길을 찾습니다. 간선 중간까지만 같으면 그 노드를 둘로 쪼개서 앞 반을 공유합니다. 메모리가 모자라면 LRU로 잎(leaf) 노드부터 지웁니다. 블로그는 여기에 적중률을 높이는 cache-aware scheduling을 붙인다고 적습니다. 세부 정책은 확인하지 못했습니다.

### 같은 점과 다른 점

| | vLLM | SGLang |
| --- | --- | --- |
| 조회 | block마다 hash를 계산해 표에서 찾음 | 나무를 내려가며 token 열을 대조 |
| 일치 단위 | 가득 찬 block | token 열(블로그 설명에서 token 하나가 page 하나). HiCache 문서는 page 크기를 1보다 크게 두면 page 단위 일치라고 적음 |
| 쪼개기 | block 경계에서 끊음 | 간선 중간에서 노드를 쪼갬 |
| 제거 | LRU (free queue) | LRU로 잎부터 |
| 공통 | 앞에서부터 이어진 구간만 재사용. 첫 miss 뒤로는 재사용 불가. 요청 사이에 KV를 공유하고 메모리가 모자라면 오래 안 쓴 것부터 제거 | |

사용자 입장에서 다른 점은 거의 없습니다. 둘 다 앞에서부터 같은 구간만 재사용하므로 아래 prompt 배치 규칙이 같습니다.

### 왜 빠른가

hit한 구간은 prefill을 건너뜁니다. prefill은 입력 token을 병렬로 계산하는 단계라 입력이 길수록 첫 token이 늦게 나옵니다([프리필과 디코드](./prefill-decode.md)). 12번째 호출의 입력 44,500 token 중 41,000이 hit이면 새로 prefill할 token은 3,500이고, token 수로는 약 12.7배 적습니다. 새 token도 캐시된 key와 value를 읽어야 하므로 시간이 정확히 이 비율로 줄지는 않습니다. TTFT(첫 token이 나오기까지의 시간)가 줄고 GPU가 prefill에 쓰던 시간이 비어 다른 요청의 prefill과 decode에 돌아가니 처리량도 늘어납니다.

메모리도 줄어듭니다. 같은 6,000 token system prompt를 쓰는 요청이 100개일 때, token당 128KiB인 모델(→ [KV 캐시](./kv-cache.md)의 GQA 예)이면 요청마다 따로 두면 약 73.2GiB이고 block을 공유하면 약 0.73GiB 한 벌입니다.

반대로 이득이 없는 경우도 문서가 적습니다. 새 요청이 기존 요청과 prefix를 공유하지 않으면 얻는 것이 없고 줄어드는 것은 prefill 시간뿐이라 답이 긴 작업에서는 전체 시간에서 차지하는 몫이 작습니다.

### 그림: 앞이 바뀌면 어디까지 hit인가

아래 그림은 이전 요청이 저장해 둔 블록 사슬(위 줄, 도구 3개와 system 2개와 대화 4개)과 이번 요청의 블록(아래 줄)을 앞에서부터 한 블록씩 비교합니다. 블록 하나는 4 token이고 글자는 내용(T 도구 정의, S system, U user, A assistant, R 도구 결과, D 시각), 아래의 네 자리 값이 hash입니다. 초록은 hit, 빨강은 처음 달라진 블록, 주황은 내용이 저장된 것과 같은데 앞이 달라 miss가 된 블록입니다. 위 줄과 아래 줄을 잇는 초록 실선은 hit이고, 주황 점선은 같은 내용의 블록이 저장돼 있는데도 hash가 달라 쓰지 못한다는 뜻입니다.

해 볼 일은 두 가지입니다. 먼저 "맨 앞에 시각 추가"를 끝까지 따라가면서, 내용이 그대로인 블록의 hash가 왜 모두 바뀌는지 note의 설명과 함께 보세요. 다음으로 "마지막 질문만 바꿈", "중간 메시지 A1을 수정", "오래된 도구 결과 R1을 삭제"를 차례로 눌러 적중률이 바뀐 위치에 따라 달라지는 것을 비교하세요. 마지막 두 token은 어느 경우에도 블록이 다 차지 않아 캐시되지 않습니다.

<PrefixMatch />

## 호스팅 API에서는

호스팅 API는 내부 구현을 공개하지 않지만 겉모습은 같습니다. 앞에서부터 정확히 같은 구간만 재사용하고, 어디까지 맞았는지는 응답 usage로 알려 줍니다. 아래 내용은 2026년 12월에 공식 문서로 확인한 것이고 지원 모델과 가격 배율은 모델과 시기마다 달라서 적지 않았습니다.

### Anthropic

두 가지 방법이 있습니다. 하나는 요청 최상위에 `cache_control`을 한 번 쓰는 automatic caching입니다. 시스템이 마지막으로 캐시 가능한 블록에 breakpoint를 두고 대화가 길어질 때 앞으로 옮겨 줍니다. 다른 하나는 블록마다 `cache_control`을 두는 explicit breakpoint로, 최대 4개입니다. 둘을 같이 쓸 수 있습니다(automatic은 Amazon Bedrock에서 지원되지 않고 400 오류를 돌려준다고 문서가 적습니다).

```json
{
  "model": "MODEL_ID",
  "max_tokens": 1024,
  "cache_control": {"type": "ephemeral"},
  "tools": [{"name": "read_file", "description": "...", "input_schema": {"type": "object"}}],
  "system": [
    {"type": "text", "text": "(긴 지침)", "cache_control": {"type": "ephemeral"}}
  ],
  "messages": [{"role": "user", "content": "..."}]
}
```

위 요청에서 system 블록의 `cache_control`은 "여기까지(도구 정의와 system)는 항상 같다"는 표시이고, 최상위 `cache_control`은 대화가 늘어나는 끝부분을 맡습니다. 규칙은 이렇습니다.

- **prefix 순서**는 `tools` → `system` → `messages`입니다. breakpoint 블록까지의 전체가 한 덩어리이고, 한 단계가 바뀌면 그 단계와 뒤 단계가 무효입니다.
- **쓰기는 breakpoint에서만** 일어납니다. 읽을 때는 breakpoint에서 일치하는 항목이 없으면 앞쪽을 한 블록씩 거슬러 올라가며 이전 요청이 쓴 항목을 찾는데, 그 범위가 breakpoint당 20 위치입니다. 한 요청에서 블록이 20개 넘게 늘어나면 중간에 breakpoint를 하나 더 두어야 합니다.
- **breakpoint는 요청 사이에 같은 마지막 블록**에 둡니다. 시각이나 최신 질문처럼 바뀌는 블록에는 두지 않습니다.
- **최소 길이**는 모델과 플랫폼마다 다릅니다. 짧으면 오류 없이 캐시되지 않으므로 usage의 두 필드가 모두 0인지로 확인합니다.
- **TTL**의 기본은 5분이고 `"ttl": "1h"`는 추가 비용이 듭니다. 캐시를 읽을 때마다 추가 비용 없이 수명이 갱신됩니다. 수명은 요청을 보낸 시점부터 세어서 스트리밍 시간도 포함합니다.

응답의 usage가 적중을 알려 줍니다. 12단계 예의 마지막 호출이라면 설명용으로 이런 모양입니다(`input_tokens`는 마지막 breakpoint 뒤의 캐시되지 않은 양이고 전체 입력은 세 값의 합입니다).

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

문서는 무엇을 바꾸면 어느 구간이 무효가 되는지 표로 정리합니다. 요약하면 이렇습니다.

| 바꾸는 것 | tools | system | messages |
| --- | --- | --- | --- |
| 도구 정의(이름, 설명, 파라미터) | 무효 | 무효 | 무효 |
| web search 켜고 끄기, citations 켜고 끄기, speed 설정 | 유지 | 무효 | 무효 |
| `tool_choice`, 이미지 추가·삭제 | 유지 | 유지 | 무효 |
| thinking 파라미터, `output_config.effort` | 모델에 따라 다름 | 모델에 따라 다름 | 무효 |
| thinking block을 빼고 보내기 | 유지 | 유지 | 무효 |

### OpenAI

OpenAI는 지원 모델에서 기본으로 켜져 있고 따로 표시하지 않아도 됩니다. 문서는 "렌더링된 prefix 전체가 일치해야 재사용된다"고 적습니다. 최소 길이는 모델 세대에 따라 다르고(1,024 token 같은 값이 쓰입니다) 이전 세대 모델에서는 hit한 token 수가 128의 배수로 내림됩니다. `prompt_cache_key`는 같은 계열의 요청을 같은 캐시로 보내는 데 쓰는 라우팅 힌트이고 문서는 "특정 기계에 고정하거나 hit를 보장하지 않는다"고 덧붙입니다. 수명 설정(`prompt_cache_retention`, 신세대 모델은 `prompt_cache_options.ttl`)도 세대마다 다르니 쓰는 모델의 문서를 확인합니다.

```json
{
  "model": "MODEL_ID",
  "input": [{"role": "developer", "content": "(긴 지침)"}, {"role": "user", "content": "..."}],
  "prompt_cache_key": "agent-session-7"
}
```

```json
{"usage": {"input_tokens": 44500, "input_tokens_details": {"cached_tokens": 40960}}}
```

위 usage는 설명용입니다(이전 세대 모델은 128의 배수로 내려서 41,000이 40,960이 됩니다). 문서는 같은 prefix와 key 조합이 분당 15개 안팎을 넘으면 요청이 다른 기계로 넘쳐 재사용이 줄 수 있다고 적고 바쁜 경우 key를 나눠 쓰라고 권합니다. 도구 이름·설명·schema·순서, `parallel_tool_calls`, `text.format`, `reasoning.effort`, `text.verbosity`, 이전 메시지 편집, `context_management`로 하는 compaction이 prefix를 바꾸는 원인으로 나열됩니다.

### Google Gemini

Gemini는 최신 모델(2.5 이상)에서 implicit caching이 기본으로 켜집니다. 문서는 이 캐시가 기회가 닿을 때 적용되며 보존 기간과 절감을 보장하지 않는다고 적고 공통 내용을 앞에 두고 비슷한 요청을 시간상 가깝게 보내라고 권합니다. 적중은 usage의 캐시된 token 필드(GenerateContent에서는 `usage_metadata.cached_content_token_count`)와 전체 입력 token의 비율로 봅니다. 직접 수명을 관리하는 explicit caching은 `caches.create`에 `ttl`을 주어 만들고 요청에 `cached_content`로 넘깁니다. 모델 세대에 따라 explicit 지원이 다르니 문서를 확인합니다. 최소 길이와 가격은 모델별이라 적지 않습니다.

세 방식을 한 줄로 비교하면 이렇습니다.

| | 켜는 법 | 특징 | 확인 |
| --- | --- | --- | --- |
| Anthropic | `cache_control`로 표시 | 표시한 곳에서 쓰고 읽음, TTL 선택 | `cache_read_input_tokens` 등 |
| OpenAI | 기본 자동, `prompt_cache_key` 힌트 | hit를 보장하지 않음 | `cached_tokens` |
| Gemini | implicit 기본, explicit은 `caches.create` | implicit은 보장하지 않음 | 캐시된 token 필드 |

## 에이전트 루프에서 적중률 지키기

배치 규칙은 하나로 모입니다. 요청마다 같은 것을 앞에, 바뀌는 것을 뒤에 두고 이미 보낸 부분은 건드리지 않습니다. 깨지는 원인은 대부분 이 규칙을 어긴 코드입니다.

| 규칙 | 깨지는 예 | 이유 |
| --- | --- | --- |
| 정적 → 동적 순서 | 도구 정의, system 지침, 장기 참고 자료, 대화 기록, 최신 질문 순서를 거꾸로 둠 | 바뀌는 곳 뒤는 전부 miss |
| 시각, 요청 ID를 앞에 넣지 않음 | system prompt 첫 줄에 `현재 시각: 14:03:22` | 위 그림의 시각 추가. 필요하면 최신 user 메시지 끝에 둠 |
| 도구 정의를 고정 | 상황에 따라 도구를 넣고 빼거나 순서를 바꿈, 설명 문구를 다듬음 | 도구 정의는 맨 앞이라 바뀌면 세 구간 전부 miss |
| 직렬화를 고정 | JSON 키 순서가 요청마다 다름(정렬 안 된 map이나 set을 순회), 공백이나 숫자 표기가 다름 | 사람 눈에는 같아도 token 열이 다름 |
| append-only | 이전 메시지를 고치거나 지우거나 순서를 바꿈 | 고친 위치부터 miss. 그림의 중간 수정과 삭제 |
| 모델과 설정을 고정 | 모델을 바꿈, thinking이나 effort, 이미지 유무를 바꿈 | 모델마다 KV가 따로이고 설정은 위 표대로 일부 구간을 무효로 함 |

직렬화는 눈으로 안 보여서 가장 늦게 발견됩니다. Python은 dict가 삽입 순서를 유지하지만 `set`을 JSON으로 바꾸거나 여러 곳에서 만든 dict를 합칠 때 순서가 달라집니다. 요청 본문을 만든 뒤 token 수를 세는 코드와 같은 함수를 쓰고 직렬화한 문자열의 hash를 로그에 남기면 앞부분이 바뀐 호출을 찾을 수 있습니다.

### compaction과 도구 결과 정리

오래된 기록을 요약하거나 지우면 정의상 앞부분이 바뀝니다. 바뀐 지점부터 뒤는 전부 새로 씁니다. 12단계 예에서 compaction이 일어난 호출은 시스템 6,000 token의 prefix를 그대로 읽고 요약 1,500 token과 새 내용을 쓰게 됩니다(계산은 [context engineering](../agent/context-engineering.md)). 그래서 건드리는 위치를 기록 부분으로 한정하고 system과 도구 정의는 그대로 둡니다. 도구 결과를 매 단계 하나씩 지우면 매번 miss가 나고 높은 `trigger`로 가끔 크게 지우면 한 번 쓰고 오래 읽습니다. Anthropic 문서도 clearing이 캐시된 앞부분을 무효로 하니 `clear_at_least`로 한 번에 충분히 지우라고 합니다.

### 서브에이전트와 prefix 공유

서브에이전트마다 system prompt와 도구가 다르면 호출마다 첫 블록부터 달라서 캐시를 못 나눠 씁니다. 공유하려면 세 가지를 지킵니다.

- **공통 앞부분을 같게 둡니다.** 도구 정의(합집합으로 고정)와 공통 지침을 맨 앞에 두고, 역할별 지시는 그 뒤에 붙입니다. 쓰지 않을 도구가 context를 조금 차지하는 대가가 있고 그 대가가 miss보다 싼지는 12단계 예처럼 숫자로 확인합니다.
- **부모의 기록을 앞에 둔 채 이어 붙입니다.** 부모 context를 그대로 복사해 그 뒤에 지시를 붙이면 부모가 쓴 캐시를 읽습니다. 반대로 요약만 넘기면 새로 쓰는 대신 context가 작습니다. 어느 쪽이 싼지는 [멀티 에이전트](../agent/multi-agent.md)에서 본 token 계산과 같은 방식으로 비교합니다.
- **병렬 호출은 한 번 먼저 보냅니다.** 캐시는 첫 응답이 시작된 뒤에 읽을 수 있습니다. 같은 prefix로 서브에이전트 10개를 동시에 보내면 모두 쓰기가 되므로, 하나를 먼저 보내 응답이 시작된 뒤 나머지를 보냅니다.

## 측정과 비용 계산

적중률은 usage 값 세 개로 계산합니다. Anthropic은 전체 입력이 `cache_read_input_tokens + cache_creation_input_tokens + input_tokens`입니다.

\[
\text{적중률} = \frac{\text{cache\_read}}{\text{cache\_read} + \text{cache\_creation} + \text{input\_tokens}}
\]

12단계 루프를 이어서 계산합니다. 호출 \(k\)의 입력은 \(6{,}000 + 3{,}500k\)(\(k = 0 \dots 11\))이고 첫 호출만 6,000 전부를 쓰며 이후 호출은 직전 입력을 읽고 새로 붙은 3,500을 씁니다. 12번 합치면 입력 303,000, 새로 쓴 양 44,500, 읽은 양 258,500입니다. 적중률은 \(258{,}500 / 303{,}000 \approx 85.3\%\)입니다. 호출별로 보면 이렇습니다.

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

쓰기에 할증이 있으면 한 번만 쓰고 끝나는 prefix는 손해입니다. prefix를 \(n\)번 보낼 때 첫 번째가 쓰기이고 나머지가 읽기라면 비용은 \(w + (n-1)r\)이고 캐시 없이는 \(n\)입니다.

```python
r, w = 0.1, 1.25
n = 1
while w + (n - 1) * r >= n:
    n += 1
print(n)  # 2
```

\(w = 1.25\), \(r = 0.1\)이면 \(n = 1\)에서 1.25 대 1로 손해이고 \(n = 2\)에서 1.35 대 2로 이득입니다. 두 번째 호출부터 이득입니다. 1시간 TTL의 쓰기를 2배로 가정하면 \(n = 2\)가 2.1 대 2로 손해이고 \(n = 3\)에서 2.2 대 3으로 이득입니다. 요청마다 읽을지 쓸지가 확률 \(p\)로 갈린다면 \(p \cdot r + (1-p) \cdot w < 1\)에서 \(p > (w-1)/(w-r)\)이므로 5분 TTL은 약 21.7%, 1시간(쓰기 2배)은 약 52.6%를 넘어야 이득입니다. 재사용이 드문 prefix에는 긴 TTL이 맞지 않습니다.

## 함정

- **TTL 만료.** 사용자가 5분 넘게 답하지 않거나 에이전트가 오래 걸리는 도구(긴 빌드, 느린 API)를 기다리면 캐시가 사라지고 다음 호출은 전부 쓰기입니다. 이어지는 간격이 길면 긴 TTL을 쓰되 위 손익분기를 확인합니다. 읽을 때마다 수명이 갱신되니 1~2분 간격으로 이어지는 루프는 만료되지 않습니다.
- **동시 요청.** 캐시는 첫 응답이 시작된 뒤부터 읽힙니다(Anthropic 문서). 서브에이전트나 배치 작업을 한꺼번에 던지면 전부 쓰기가 됩니다. 앞의 "먼저 하나 보내기"로 피합니다.
- **hit 보장 없음.** OpenAI는 key가 라우팅에 영향을 줄 뿐 보장하지 않는다고 적고 Gemini implicit도 보장하지 않습니다. 기대한 적중률은 usage로 직접 재야 합니다. 로그에 한 줄을 남기세요: 전체 입력 token, 읽은 token, 쓴 token, 적중률.
- **조직 단위 격리.** Anthropic 문서에서 캐시는 조직 사이에 공유되지 않고 Claude API에서는 workspace 사이에도 격리됩니다(Google Cloud와 Amazon Bedrock은 조직 단위). OpenAI도 조직 사이에 공유하지 않습니다. 같은 조직 안의 사용자들은 같은 prefix를 같이 쓸 수 있습니다. 재사용되는 것은 입력의 계산 결과일 뿐 답이 아니라서, 사용자 A의 prompt에 대한 답이 사용자 B에게 가지는 않습니다. 자체 서빙에서는 서버 하나의 모든 사용자가 같은 캐시를 씁니다. vLLM 문서는 block hash에 cache salt 같은 추가 값이 들어간다고 적으므로, 테넌트마다 salt를 나눠 격리할 수 있는지는 쓰는 버전의 문서에서 요청 파라미터 이름과 함께 확인합니다.
- **시맨틱 캐시와 다릅니다.** 시맨틱 캐시는 질문 임베딩이 비슷하면 이전 답을 그대로 돌려주어 모델 호출 자체를 건너뜁니다. prompt caching은 모델을 매번 돌리고 앞부분 계산만 재사용하므로 답은 요청마다 새로 만들어집니다. 시맨틱 캐시의 권한 문제와 도입 순서는 → [에이전트 스택 지도](../agent/agent-stack.md).

## 정리

1. 재사용 조건은 앞에서부터 token 단위로 완전히 같은 구간
   - causal 어텐션이라 token i의 key와 value가 앞 token 전부에 의존하고, RoPE의 자리 번호도 앞에서부터 셈
   - 앞에 한 token이 끼면 뒤 전부 miss. 가운데나 뒤만 같은 구간은 못 씀
2. 엔진은 이름표로 prefix 일치를 판정
   - vLLM은 block hash에 앞 block hash를 넣은 사슬이라 hash 하나가 처음부터의 열을 대표. 가득 찬 block만 캐시되고 ref count와 LRU로 관리
   - SGLang은 radix tree에서 가장 길게 맞는 길을 찾고 중간 일치는 노드를 쪼갬. 사용자 쪽 규칙은 둘이 같음
3. API 쪽은 켜는 방법과 확인 필드가 다르고 원리는 같음
   - Anthropic은 `cache_control`(automatic과 explicit 4개), 읽기·쓰기·입력 usage 필드. OpenAI는 기본 자동과 `prompt_cache_key`. Gemini는 implicit 기본과 explicit
   - 지원 모델, 최소 길이, 가격 배율은 모델과 시기마다 달라서 쓰는 모델의 공식 문서로 확인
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
<summary>더 깊이: 확인한 공식 문서와 확인하지 못한 것</summary>

hit한 구간의 key와 value는 이전에 계산한 값 그대로 읽는 것이라 원리상 다시 계산한 값과 같아야 하지만, 엔진 구현에 따라 연산 순서가 달라 수치가 미세하게 다를 수 있는지는 공식 문서로 확인하지 못했습니다.

참고한 공식 문서입니다(2026년 12월 확인).

- vLLM Automatic Prefix Caching 설계: https://docs.vllm.ai/en/latest/design/prefix_caching/ (block hash의 구성, 가득 찬 block만 캐시, ref count, free queue와 LRU, block 4 token 예)
- vLLM Automatic Prefix Caching 사용: https://docs.vllm.ai/en/latest/features/automatic_prefix_caching/ (켜는 플래그, 이득이 없는 경우, 앞에서 이어진 가득 찬 block만 재사용)
- SGLang RadixAttention 소개: https://lmsys.org/blog/2024-01-17-sglang/ (radix tree, 노드 쪼개기, 잎 LRU, cache-aware scheduling)
- SGLang HiCache 설계: https://docs.sglang.io/advanced_features/hicache_design.html (page 크기와 일치 단위)
- Anthropic prompt caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching (automatic과 explicit, prefix 순서, lookback 20 위치, TTL, usage 필드, 무효화 표, 동시 요청, 격리). 문서의 앞 100,000자는 읽었고 뒤쪽은 다중 턴 예시만 확인했습니다.
- OpenAI prompt caching: https://developers.openai.com/api/docs/guides/prompt-caching (기본 자동, `prompt_cache_key`, 수명 설정, `cached_tokens`, prefix를 바꾸는 원인, 분당 요청 수 안내)
- Gemini caching: https://aistudio.google.com/docs/caching (implicit 기본, 보장 없음, explicit의 `caches.create`)

확인하지 못해서 단정하지 않은 것은 다음과 같습니다.

- vLLM의 요청별 cache salt 파라미터 이름과 prefix caching의 현재 기본값(위 사용 문서는 기본값을 적지 않음). 버전 확인 필요.
- SGLang의 reference count 처리와 `--page-size` 기본값.
- Gemini의 explicit cache 기본 TTL과 가격, 세 제공사의 모델별 최소 길이와 가격 배율(이 문서의 배율은 모두 예시 가정).
- 서브에이전트에서 부모 기록을 그대로 복사해 prefix를 공유하는 방식의 효과는 위 원리에서 따라오는 설계 방법이고, 제공사 문서가 이 방식을 권한다고 확인하지는 않았습니다.

hash 충돌에 대해서는 vLLM 문서가 v0.11 이전에는 충돌이 없다고 보장되지 않았고 기본값이 `sha256`로 바뀌었다고 적습니다. 그림의 네 자리 hash는 설명용 FNV-1a이고 실제 엔진의 값이 아닙니다.

</details>
