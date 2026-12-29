---
title: 컨텍스트 엔지니어링 (context engineering)
sidebar_position: 1.1
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ContextBudget from '@site/src/components/viz/agent/ContextBudget';
import ContextEngineeringResend from '@site/src/components/viz/agent/ContextEngineeringResend';
import Term from '@site/src/components/Term';

context engineering은 모델을 부를 때마다 <Term>context window</Term>에 무엇을 넣고 무엇을 뺄지 설계하는 일입니다. <Term>prompt</Term> 문구를 다듬는 일은 그 일부입니다. 2026년 12월 기준 정리이고 베타 기능과 설정 이름은 바뀔 수 있으므로 쓰기 전에 공식 문서를 확인하세요.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **긴 작업이 중간에 느려지거나 멈출 때**: 도구 결과가 단계마다 쌓여 입력이 한계에 도달합니다. → [에이전트 루프](./agents-and-tools.md)
- **Claude Code 사용**: `/context`로 무엇이 자리를 차지하는지 보고 `/compact`로 요약하며 <Term>CLAUDE.md</Term>에 규칙을 둡니다.
- **API 설정**: `context_management`, <Term k="compaction (context)">compaction</Term>, <Term>memory tool</Term>, <Term>prompt caching</Term>(`cache_control`)을 켭니다.
- **도구 설계**: 도구가 돌려주는 결과의 크기와 도구 정의의 크기가 매 호출의 입력을 정합니다. → [도구 호출](./tool-calling.md)

## 배경

에이전트는 모델을 부를 때마다 도구 정의와 지금까지의 메시지를 전부 다시 보냅니다. 모델은 이전 호출을 기억하지 못하기 때문입니다. 코딩 에이전트가 파일을 열고 테스트를 돌릴 때마다 결과가 그 목록 끝에 붙습니다. 아래 그림은 코딩 에이전트가 모델을 10번 부르는 동안 호출마다 보내는 입력입니다. 막대 하나가 호출 한 번의 입력 전체이고, 길이는 <Term>token</Term> 수(모델이 글을 세는 단위)입니다.

<ContextEngineeringResend />

회색 시스템·도구 정의는 매 호출에 같은 내용으로 실리고 1단계의 결과(칸 안의 1)처럼 한번 붙은 결과도 옅은 칸으로 계속 따라옵니다. 작업이 끝날 때까지 빠지는 것이 없으므로 단계(모델 호출 한 번과 도구 실행 한 번)가 늘수록 입력이 커집니다.

## 문제점

입력이 커지면 세 가지 문제가 생깁니다.

- **비용과 지연**: 입력 token이 늘면 읽는 시간과 요금이 늡니다. → [프리필과 디코드](../inference/prefill-decode.md)
- **한도**: 모델이 한 번에 받을 수 있는 입력의 최대 길이(context window)를 넘으면 요청을 보낼 수 없습니다. → [LLM](../nlp/llm.md)
- **정확도**: 길수록 모델이 입력을 고르게 쓰지 못한다는 보고가 있습니다. 아래에 조건을 붙여 적습니다.

정확도 쪽 근거는 출처마다 성격이 다릅니다. Liu 외(2023, "<Term>Lost in the Middle</Term>")는 여러 문서에서 답을 찾는 질문과 key-value 검색에서, 관련 정보가 입력의 처음이나 끝에 있을 때 성능이 가장 높고 가운데에 있으면 크게 떨어진다고 보였습니다. 긴 <Term>context</Term>용으로 만든 모델도 같았다고 합니다(연구 측정). Chroma의 보고서(2025년 7월, 18개 모델)는 단순한 과제에서도 입력이 길수록 성능이 들쭉날쭉해진다고 보고했습니다. 같은 질문을 약 300 token의 집중된 입력과 약 113,000 token의 입력(무관한 내용 포함)으로 비교하면 뒤쪽이 크게 나빴습니다. 저자들은 과제를 일부러 단순하게 만들었고 입력 길이와 과제 난이도를 완전히 분리하지는 못했다고 밝힙니다(벡터 DB 회사의 측정).

window가 큰 모델에 전부 넣어 볼 수도 있습니다. 한도 문제는 미루지만 나머지는 그대로입니다. 입력이 길어지는 만큼 비용과 지연이 늘고 위 보고가 말하는 정확도 문제도 남습니다. 한도와 가격은 모델마다 다르므로 여기서는 숫자를 정하지 않습니다.

context engineering은 이 문제를 정면으로 다룹니다. Anthropic의 엔지니어링 글은 prompt engineering을 지시문을 쓰고 정리하는 일로, context engineering을 도구, 데이터, 메시지 기록까지 포함해 추론 시점에 모델이 보는 token 전체를 고르는 일로 구분합니다. 목표는 원하는 결과가 나올 가능성을 높이는 가장 작은 고신호 token 집합입니다. 모델을 부를 때마다 반복되는 일이어서 한 번 쓰고 끝나지 않습니다.

## context를 이루는 것

줄이려면 먼저 무엇이 자리를 차지하는지 알아야 합니다. 한 번의 호출에 들어가는 것은 대략 여섯 가지입니다.

| 구성 요소 | 언제 커지나 | 누가 통제하나 |
| --- | --- | --- |
| system prompt | 규칙과 예시를 덧붙일 때 | 개발자. 거의 고정 |
| 도구 정의 | 도구나 <Term>MCP</Term> 서버를 붙일 때. 매 호출 앞에 실림 | 개발자 |
| 메시지 기록 | 사용자 입력과 모델 출력이 쌓일 때 | 사용자와 모델. <Term>harness</Term>가 자름 |
| 도구 결과 | 파일 읽기, 검색, 로그처럼 단계마다. 보통 가장 빨리 큼 | 도구 설계자와 harness |
| 검색 문서 | 질문마다 <Term>RAG</Term>가 끼워 넣을 때 → [RAG](../rag/index.md) | 검색 설정(<Term>top-k</Term>, <Term>청크</Term> 크기) |
| 메모리 | 세션 시작 때 읽는 파일(CLAUDE.md 등)이 길 때 | 사용자나 에이전트가 쓰고 harness가 읽어 옴 |

Claude Code는 `/context`로 이 범주별 사용량과 줄일 방법을 보여 줍니다. 공식 문서가 context window에 들어간다고 적은 것은 대화 기록, 파일 내용, 명령 출력, CLAUDE.md, auto memory, 불러온 skill, 시스템 지시입니다.

## 기법 지도

아래 표는 문제에서 기법으로, 그 기법의 대가로 읽습니다. 공식 이름이 없는 것은 설계 원칙이라 "없음"이라 적었습니다.

| 문제 | 기법 | 공식 제품·API의 이름 | 대가 |
| --- | --- | --- | --- |
| 도구 결과가 큼 | 필요한 부분만 돌려줌. 페이지네이션, 기본 상한 | Claude Code는 도구 응답 기본 상한 25,000 token(Anthropic 글) | 잘린 곳에 필요한 정보가 있을 수 있음 |
| 오래된 결과가 쌓임 | 결과 <Term>clearing</Term> | Anthropic context editing `clear_tool_uses_20250919`(베타) | 원문이 사라지고 캐시가 깨짐 |
| 기록이 한도에 다가감 | 요약(compaction) | Anthropic `compact_20260112`(베타), OpenAI `context_management`의 `compaction`과 `/responses/compact`, Claude Code `/compact`와 자동 compaction | 요약이 빠뜨린 것은 복구 불가 |
| 오래 써야 할 사실 | 바깥에 적어 두고 읽기 | Anthropic memory tool `memory_20250818`, Claude Code CLAUDE.md와 auto memory | 잘못 적은 사실이 계속 재사용됨 |
| 자료가 많음 | <Term>just-in-time</Term> 검색 | 없음(Anthropic 글의 패턴). Claude Code skill은 설명만 먼저 싣고 본문은 쓸 때 로드 | 읽는 호출이 늘어 지연이 늚 |
| 큰 읽기 작업 | <Term>하위 에이전트</Term>로 격리 | Claude Code subagents → [멀티 에이전트](./multi-agent.md) | 총 token 증가 |
| 앞부분이 매번 같음 | prompt caching | Anthropic `cache_control`, OpenAI prompt caching | 앞부분을 바꾸면 깨짐 |
| 도구 정의가 큼 | 도구 설계, 필요한 것만 노출 | <Term>tool search</Term>의 `defer_loading` → [도구 호출](./tool-calling.md) | 검색 단계가 하나 늚 |

### 도구 결과 줄이기

가장 먼저 손댈 곳입니다. 도구가 처음부터 작게 돌려주면 이후 모든 호출이 가벼워집니다. Anthropic의 도구 작성 글은 길어질 수 있는 응답에 페이지네이션, 범위 선택, 필터링, 기본값이 있는 truncation을 권하고 잘렸을 때는 작고 구체적인 검색을 여러 번 하라고 안내하는 문구를 넣으라고 합니다. 같은 글의 Slack 도구 예에서는 concise 응답이 206 token 대신 72 token이었지만 이어지는 호출에 필요한 ID가 빠졌습니다. 줄이다 보면 다음 호출에 필요한 정보까지 빠질 수 있다는 점이 대가입니다.

```text
나쁜 결과   테스트 로그 전체(통과한 테스트 수백 줄 포함)
좋은 결과   실패 3건의 이름, 메시지, 스택 위쪽 5줄
            "전체 로그: /tmp/test.log (더 보려면 read_file로 읽을 것)"
```

좋은 결과는 줄이는 것과 just-in-time 읽기를 같이 합니다. 전체 로그는 경로만 들고 있다가 필요할 때 읽습니다.

### 오래된 결과 지우기와 요약

두 기법은 이미 쌓인 context를 줄입니다. Anthropic 문서는 대부분의 긴 대화에는 server-side compaction을 권하고 context editing은 무엇을 지울지 세밀하게 정하고 싶을 때 쓰라고 합니다.

결과 clearing은 오래된 도구 결과를 자리표시 문구로 바꿉니다. 아래는 문서 예시의 모양입니다(베타 헤더 `anthropic-beta: context-management-2025-06-27`).

```json
"context_management": {
  "edits": [{
    "type": "clear_tool_uses_20250919",
    "trigger": {"type": "input_tokens", "value": 30000},
    "keep": {"type": "tool_uses", "value": 3},
    "clear_at_least": {"type": "input_tokens", "value": 5000},
    "exclude_tools": ["web_search"]
  }]
}
```

`trigger`는 지우기 시작하는 입력 크기(기본 100,000), `keep`은 남길 최근 도구 사용 수(기본 3), `exclude_tools`는 지우지 않을 도구입니다. `clear_tool_inputs`를 `true`로 하면 도구 호출 인자도 지웁니다. 지운 양은 응답의 `context_management.applied_edits`에 옵니다. 문서는 clearing이 캐시된 앞부분을 무효화하므로 `clear_at_least`로 한 번에 충분히 지우라고 합니다.

compaction은 기록을 요약 하나로 바꿉니다. Anthropic의 token 기준 compaction(베타 헤더 `compact-2026-01-12`)은 이렇게 켭니다.

```json
"context_management": {
  "edits": [{
    "type": "compact_20260112",
    "trigger": {"type": "input_tokens", "value": 150000},
    "instructions": "코드 조각, 변수 이름, 기술 결정을 우선 보존할 것."
  }]
}
```

`trigger` 기본값은 150,000이고 50,000 이상이어야 합니다. `instructions`를 주면 기본 요약 prompt를 대체하므로 보존할 항목을 직접 적어야 합니다. 응답은 `compaction` 블록으로 시작하고, 다음 요청에 응답 내용을 그대로 붙이면 API가 그 블록 앞의 내용을 버립니다. 요약 호출도 별도 <Term>sampling</Term>이라 `usage.iterations`를 합해야 실제 사용량이 나옵니다. 문서에는 필요한 시점에 요약만 요청하는 on-demand 방식(`compaction` 파라미터, 헤더 `compact-2026-09-04`)도 있습니다. OpenAI는 `"context_management": [{"type": "compaction", "compact_threshold": 200000}]`로 서버가 알아서 줄이게 하거나 `/responses/compact`로 직접 부릅니다. OpenAI의 compaction 항목은 암호화된 불투명한 값이어서 사람이 읽어도 무엇이 남았는지 확인할 수 없습니다.

### 바깥에 적어 두고 필요할 때 읽기

에이전트가 노트 파일에 진행 상황을 적고 나중에 읽으면 context 밖에 기억을 둘 수 있습니다. Anthropic memory tool은 이 패턴을 도구로 만든 것입니다. 정의는 `{"type": "memory_20250818", "name": "memory"}` 한 줄이고 모델은 `/memories` 아래에서 `view`, `create`, `str_replace`, `insert`, `delete`, `rename` 여섯 명령을 요청합니다. 실행은 client-side입니다. 내 애플리케이션이 저장소에 읽고 쓰고 결과를 돌려줍니다.

```json
{"type": "tool_use", "name": "memory", "input": {"command": "view", "path": "/memories"}}
```

공식 문서는 요약을 거쳐도 남아야 하는 정보를 memory에 두고 compaction과 함께 쓰기를 권합니다. 모든 경로가 `/memories` 안에 있는지 검증하는 것은 구현자의 책임입니다(경로 탈출 공격). Claude Code에서는 CLAUDE.md(내가 쓰는 규칙)와 auto memory(Claude가 쓰는 메모)가 같은 역할입니다. 문서는 CLAUDE.md를 200줄 안쪽으로 쓰라고 합니다. 길수록 context를 더 쓰고 지시를 덜 따릅니다.

### 하위 에이전트와 caching

하위 에이전트는 자기 context에서 읽고 요약만 돌려줍니다. Anthropic 글은 이 요약이 1,000~2,000 token 정도인 경우가 많다고 적습니다. 효과와 총 token 계산은 → [멀티 에이전트](./multi-agent.md)에 있습니다.

prompt caching은 같은 앞부분을 다시 계산하지 않는 기법이고 context를 줄여 주지는 않습니다. 원리와 엔진·API 쪽 구현은 → [프롬프트 캐싱](../inference/prompt-caching.md)에 있고 여기서는 깨지는 조건만 봅니다. 두 제공사 모두 앞에서부터 정확히 같은 구간만 재사용합니다. Anthropic은 `tools`, `system`, `messages` 순서의 <Term>prefix</Term>이고 도구 정의(이름, 설명, 파라미터)를 바꾸면 세 구간의 캐시가 모두 무효입니다. 기본 <Term>TTL</Term>은 5분입니다(1시간 옵션이 있음). 최소 길이도 모델마다 있어 짧은 prompt는 조용히 캐시되지 않습니다. OpenAI는 도구 이름, 설명, <Term>schema</Term>, 순서를 바꾸면 prefix가 달라지고, 시각처럼 매번 바뀌는 값은 뒤에 두라고 합니다. 확인은 응답의 usage에서 합니다. Anthropic은 `cache_read_input_tokens`와 `cache_creation_input_tokens`, OpenAI는 `usage.input_tokens_details.cached_tokens`입니다.

## 계산

단계가 길 때 어떤 기법이 얼마나 줄이는지 작은 숫자로 따라갑니다. 모든 값은 설명용 가정입니다. 코딩 에이전트의 12단계 작업이고 시스템 prompt와 도구 정의가 6,000 token입니다. 단계마다 모델 출력 500과 도구 결과 3,000이 붙고(합 3,500) 한계는 40,000으로 둡니다. 실제 window보다 작게 잡은 것은 12단계 안에 한계가 보이게 하려는 것이고 비율만 보면 됩니다. 모델은 호출할 때마다 context 전체를 다시 받으므로 \(k\)단계 뒤의 context는 그다음 호출의 입력이 되고 누적 입력은 호출마다의 입력을 더한 값입니다. 첫 호출의 입력은 0단계 뒤의 6,000입니다.

**그대로 둘 때**, \(k\)단계 뒤의 context는 다음과 같습니다.

\[
\text{context}_k = 6{,}000 + (500 + 3{,}000)\,k
\]

9단계 뒤가 37,500이고 10단계 뒤가 41,000이라 10단계째에 한계를 넘습니다. 10번 호출은 0~9단계 뒤의 context를 입력으로 받습니다.

```text
10번 호출 (0~9단계 뒤)    10 × 6,000 + 3,500 × (0 + 1 + … + 9)  = 60,000 + 3,500 × 45 = 217,500
12번 호출 (0~11단계 뒤)   12 × 6,000 + 3,500 × (0 + 1 + … + 11) = 72,000 + 3,500 × 66 = 303,000
```

12번 호출은 한계가 없다고 가정한 값입니다. 재전송량 자체가 늘어나는 이유는 [LLM](../nlp/llm.md)과 [에이전트 루프](./agents-and-tools.md)의 계산을 보세요.

**도구 결과 정리**는 최근 3개만 원문으로 두고 이전 결과를 자리표시자 20 token으로 바꿉니다. \(k\)단계 뒤의 context는 \(6{,}000 + 500k + 3{,}000 \min(k, 3) + 20 \max(0, k - 3)\)이고 12단계 뒤 \(6{,}000 + 6{,}000 + 9{,}000 + 180 = 21{,}180\)입니다. 12번 호출의 누적 입력은 이렇게 나옵니다.

```text
0~3단계 뒤  정리할 결과가 아직 없어 그대로와 같다
            6,000 + 9,500 + 13,000 + 16,500 = 45,000
4~11단계 뒤 context = 6,000 + 500k + 9,000 + 20(k − 3) = 14,940 + 520k
            8 × 14,940 + 520 × (4 + 5 + … + 11) = 119,520 + 31,200 = 150,720
합          45,000 + 150,720 = 195,720
```

**compaction**은 context가 30,000을 넘으면 시스템 부분을 뺀 기록을 1,500 token 요약으로 바꿉니다. 7단계 뒤가 6,000 + 3,500 × 7 = 30,500이라 여기서 작동합니다. 기록 24,500 token이 1,500으로 줄어 약 16배 작아지고 이후 context는 \(6{,}000 + 1{,}500 = 7{,}500\)에서 시작해 5단계를 더 쌓아 \(7{,}500 + 5 \times 3{,}500 = 25{,}000\)이 됩니다. 요약도 모델 호출이라 그 입력 30,500이 누적 입력에 더해집니다.

```text
0~6단계 뒤 (요약 전)     7 × 6,000 + 3,500 × (0 + 1 + … + 6) = 42,000 + 73,500 = 115,500
요약 호출                 입력 30,500
요약 뒤 5번 호출          context = 7,500 + 3,500 × j (j = 0~4)
                          5 × 7,500 + 3,500 × 10 = 37,500 + 35,000 = 72,500
합                        115,500 + 30,500 + 72,500 = 218,500
```

| 전략 | 10단계 뒤 | 12단계 뒤 | 한계 40,000 | 누적 입력 |
| --- | --- | --- | --- | --- |
| 그대로 | 41,000 | 도달 못 함 | 10단계째에 초과, 작업 중단 | 217,500 (10번 호출) |
| 도구 결과 정리 | 20,140 | 21,180 | 도달하지 않음 | 195,720 (12번) |
| compaction | 18,000 | 25,000 | 도달하지 않음 | 218,500 (12번, 요약 호출 입력 30,500 포함) |

위 표에서는 compaction의 누적 입력(218,500)이 그대로(217,500)보다 오히려 크게 보이는데, 그대로는 10번에서 멈췄고 compaction은 12번까지 갔기 때문입니다. 같은 12번 호출로 맞추면 303,000 대 218,500입니다. 이득은 단계가 더 길 때 커집니다. 한계를 200,000으로 가정하면 같은 증가 속도로 56단계째에 한계를 넘습니다(6,000 + 3,500 × 56 = 202,000). 40단계 뒤에 요약하는 경우를 50번 호출까지 비교하면 이렇습니다.

```text
40단계 뒤 context   6,000 + 3,500 × 40 = 146,000   (시스템 6,000 + 기록 140,000)
요약하면            6,000 + 4,000 = 10,000

이후 10번 호출 (40~49단계 뒤)
  그대로        10 × 146,000 + 3,500 × 45 = 1,460,000 + 157,500 = 1,617,500
  compaction    10 ×  10,000 + 3,500 × 45 =   100,000 + 157,500 =   257,500   (약 6.3배 작음)

50번 호출 전체 (0~49단계 뒤)
  그대로        50 × 6,000 + 3,500 × 1,225 = 300,000 + 4,287,500 = 4,587,500
  compaction    (40 × 6,000 + 3,500 × 780) + 146,000(요약 호출) + 257,500
                = 2,970,000 + 146,000 + 257,500 = 3,373,500   (26% 줄어듦)
```

prompt caching을 같이 보면 이야기가 달라집니다. 각 호출은 앞 호출과 같은 앞부분에 3,500만 붙으므로 그 앞부분은 캐시에서 읽고 붙은 부분만 새로 계산합니다. 12번 호출 기준으로 새로 계산하는 양은 이렇습니다.

```text
그대로          6,000 + 11 × 3,500 = 44,500            캐시에서 읽음 303,000 − 44,500 = 258,500
compaction      6,000 + 21,000(1~6단계) + 3,500(7단계) + 1,500(요약) + 14,000(8~11단계) = 46,000
                                                       캐시에서 읽음 218,500 − 46,000 = 172,500
도구 결과 정리  0~3단계 뒤 호출  6,000 + 3 × 3,500 = 16,500
                4~11단계 뒤 호출 8번: 매번 (k − 3)단계의 결과가 3,000에서 20으로 바뀌어
                그 뒤쪽 전부를 새로 계산한다. 모델 출력 3개 1,500 + 자리표시자 20 + 결과 3개 9,000
                = 10,520 × 8 = 84,160
                합 16,500 + 84,160 = 100,660            (누적 입력 195,720의 약 51%)
```

읽은 token은 새로 계산한 token보다 싸게 과금되지만 0은 아니고 배율은 제공자와 모델마다 다릅니다. compaction은 새로 계산하는 양이 그대로와 거의 같으므로(44,500 대 46,000), 캐시가 잘 맞는 환경에서 compaction의 가치는 한계를 넘지 않는 것, 읽는 양, 정확도에 있습니다. 반대로 도구 결과 정리를 매 단계 하나씩 하면 4단계부터 앞쪽 내용이 매번 바뀌어 새로 계산하는 양이 늘어납니다. 그래서 `clear_at_least`나 높은 `trigger`로 가끔 크게 지웁니다.

아래 그림은 이 12단계 작업을 세 전략으로 한 단계씩 보여 줍니다. 막대 하나가 한 step 뒤의 context 전체이고 빨간 점선이 한계입니다. 먼저 그대로를 끝까지 재생해 막대가 몇 단계째에 빨간 선을 넘는지 보세요. 도구 결과 정리에서는 단계 3의 제약 문구 원문이 언제 사라지는지, compaction에서는 7단계 막대의 점선 조각이 '요약' 막대의 초록 한 칸으로 줄어드는 순간과 그때 아래에 나오는 "잃은 것"을 보세요. 그 사례는 설명을 위해 고정한 것이고 실제 요약이 항상 그렇게 빠뜨린다는 뜻은 아닙니다.

<ContextBudget />

## 실패 양상과 대응

| 증상 | 원인 | 대응 |
| --- | --- | --- |
| 요약 뒤에 앞서 준 제약을 어김 | 요약이 그 문구를 빼먹음. Claude Code 문서도 compaction 때 대화 초반의 상세 지시가 사라질 수 있다고 씀 | 지켜야 할 규칙은 요약에 의존하지 않는 곳에 둠. 프로젝트 루트 CLAUDE.md는 compaction 뒤 디스크에서 다시 주입된다고 문서가 적음. `instructions`에 보존 항목을 적음 |
| 낡은 도구 결과가 남아 판단이 흐려짐 | 이미 고친 파일의 이전 내용이나 지난 로그가 context에 남음. Chroma 보고서에서 주제가 비슷한 방해 문서가 정확도를 낮췄고 정도는 모델마다 달랐음 | 오래된 결과를 지우고, 같은 파일을 다시 읽으면 이전 결과를 대체 |
| 가운데에 둔 정보가 덜 쓰임 | Liu 외(2023)가 보인 위치 효과 | 중요한 지시와 질문은 앞이나 끝에 두고, 긴 자료는 필요한 부분만 넣음 |
| 메모리에 적은 틀린 사실이 계속 쓰임 | 저장된 기록은 모델이 스스로 쓴 믿을 만한 기록처럼 읽힘 | 출처를 같이 적고, 신뢰할 수 없는 입력에서 나온 내용은 바로 쓰지 않음. → [에이전트 보안](./agent-security.md) |
| 비용이 예상보다 큼 | 도구 정의 변경, 맨 앞에 시각 삽입, 중간 편집, 잦은 clearing으로 캐시가 깨짐 | 앞부분을 고정하고 바뀌는 값은 뒤로. usage의 cache read 값을 로그로 확인 |
| compaction이 되풀이됨 | 큰 출력 하나가 요약 직후 context를 다시 채움. Claude Code는 몇 번 시도한 뒤 멈추고 오류를 표시 | 그 도구 결과를 줄이거나 하위 에이전트로 읽게 함 |

## 설계 절차

세 단계입니다. 순서를 바꾸지 않습니다.

1. **한 호출의 context를 구성 요소별로 센다.** 호출 직전에 system, 도구 정의, 메시지 기록, 도구 결과, 검색 문서, 메모리의 token 수를 로그로 남깁니다. 제공사의 token counting 기능이나 <Term>tokenizer</Term>를 씁니다. 총합은 응답 usage에서 확인합니다. Anthropic은 `input_tokens`(마지막 <Term>breakpoint</Term> 뒤의 양)에 `cache_read_input_tokens`와 `cache_creation_input_tokens`를 더한 값이 전체 입력입니다. Claude Code는 `/context`가 같은 일을 합니다.
2. **가장 큰 것부터 줄인다.** 표의 기법 지도에서 그 구성 요소에 맞는 것을 고릅니다. 도구 결과가 가장 크면 도구가 돌려주는 양부터 줄이고 그다음 clearing이나 compaction을 씁니다. 요약은 정보를 잃으므로 먼저 손대지 않습니다.
3. **줄인 뒤 과제 성공률을 같은 평가로 비교한다.** 줄이기 전과 후를 같은 과제 묶음에 여러 번 돌려 성공률, 단계 수, 누적 입력, 지연을 같이 봅니다. token이 줄었어도 성공률이 떨어졌다면 그 기법이 중요한 정보를 지운 것입니다. → [에이전트 평가와 관측](../evaluation/agent-evaluation.md)

## 정리

1. context engineering은 매 호출에 들어갈 token을 고르는 일
   - prompt 문구는 그 일부. 도구 정의, 메시지 기록, 도구 결과, 검색 문서, 메모리까지 대상
   - 에이전트는 호출마다 전체를 다시 보내므로 단계가 길수록 비용, 한도, 정확도가 동시에 압박
2. 길어질수록 정확도가 흐려진다는 근거는 조건부
   - Liu 외(2023): 가운데 정보가 덜 쓰임. Chroma(2025): 단순 과제에서도 길이에 따라 성능이 불안정(벡터 DB 회사의 측정, 저자들이 한계를 밝힘)
   - window가 큰 모델은 한도를 미룰 뿐 비용과 정확도 문제를 없애지 않음
3. 기법은 문제에 맞춰 고르고 대가를 같이 봄
   - 도구 결과 줄이기와 just-in-time 읽기가 먼저. 그다음 clearing, compaction, 바깥 저장소, 하위 에이전트
   - 요약은 되돌릴 수 없음. 지켜야 할 규칙은 요약 밖(CLAUDE.md, system prompt, memory)에 둠
4. 줄이는 일과 캐시는 서로 부딪힘
   - 앞부분을 고정하고 바뀌는 값은 뒤에 두면 재사용. 도구 정의 변경, 중간 편집, 잦은 clearing은 캐시를 깸
   - 12단계 예에서 compaction은 새로 계산하는 양을 줄이지 않고(44,500 대 46,000) 한계와 읽는 양을 지킴
5. 줄이기 전과 후를 같은 평가로 비교
   - 구성 요소별 token 로그, 가장 큰 것부터, 성공률과 누적 입력을 같이 확인

## 퀴즈

<Quiz items={[
  {ask: '시스템 prompt와 도구 정의가 6,000 token이고 단계마다 3,500 token이 붙습니다. 아무것도 줄이지 않을 때 context가 한계 40,000을 처음 넘는 단계는 언제입니까?', opts: ['9단계', '11단계', '10단계'], ans: 2, why: '9단계 뒤는 6,000 + 3,500 × 9 = 37,500으로 한계 안이고 10단계 뒤는 41,000으로 넘습니다.'},
  {ask: '에이전트가 compaction 뒤에 "마이그레이션 파일은 수정하지 말 것"이라는 초반 지시를 어겼습니다. 가장 먼저 할 조치는 무엇입니까?', opts: ['window가 더 큰 모델로 바꾼다', '그 규칙을 매 세션 다시 주입되는 CLAUDE.md나 system prompt에 옮기고 요약 instructions에도 적는다', '도구 결과 clearing을 끈다'], ans: 1, why: '요약은 앞부분 지시를 빠뜨릴 수 있습니다. Claude Code 문서는 프로젝트 루트 CLAUDE.md가 compaction 뒤 디스크에서 다시 주입된다고 적습니다. 큰 window는 요약 손실을 막지 못하고 clearing은 이 문제와 별개입니다.'},
]} />

## 영상으로 보기

- [[프롬프트 강의] 프롬프트 엔지니어링과 컨텍스트 엔지니어링](https://www.youtube.com/watch?v=CeZPsKo1nXw): 프롬수진, 약 20분
- [Context Engineering for Agents](https://www.youtube.com/watch?v=4GiqzUHD5AA): LangChain, 약 22분, 영어

<details>
<summary>더 깊이: 확인한 범위, 한계, 참고 자료</summary>

확인한 범위와 확인하지 못한 것입니다.

- Anthropic의 context editing, compaction(token 기준과 on-demand), memory tool, prompt caching 문서는 2026-12에 읽었습니다. context editing과 compaction은 베타이고 헤더 이름과 기본값이 바뀔 수 있습니다. memory tool은 문서에서 stable로 표시되고 베타 헤더가 필요 없습니다.
- 문서의 지원 모델 목록과 가격 배율은 적지 않았습니다. prompt caching은 최소 길이가 모델마다 다르다는 것만 썼습니다.
- compaction 문서의 모델 지원 목록에 서로 맞지 않는 줄이 있어(Haiku 4.5 표기) 모델별 지원은 쓰지 않았습니다.
- OpenAI는 compaction 가이드와 prompt caching 가이드를 읽었습니다. 모델별 최소 길이와 TTL 옵션은 모델 세대마다 달라 쓰지 않았습니다.
- Liu 외(2023)는 초록 수준으로 확인했고, 시험한 모델 이름은 확인하지 못했습니다. 당시 모델의 결과라 최신 모델이 같은지는 따로 확인해야 합니다.
- Chroma 보고서는 벡터 DB 회사가 낸 기술 보고서이고 동료 심사를 거친 논문이 아닙니다.
- 12단계와 56단계 계산의 token 값, 한계, trigger, 요약 크기는 모두 설명용 가정입니다. 그림의 "단계 3의 제약 문구가 요약에서 빠짐"은 고정한 사례입니다.
- Claude Code의 compaction 동작과 CLAUDE.md 권장 크기(200줄)는 버전에 따라 바뀔 수 있습니다.

참고 자료

- Anthropic, Effective context engineering for AI agents. https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents
- Anthropic, Writing effective tools for agents. https://www.anthropic.com/engineering/writing-tools-for-agents
- Anthropic, Context editing. https://platform.claude.com/docs/en/build-with-claude/context-editing
- Anthropic, Compaction. https://platform.claude.com/docs/en/build-with-claude/compaction
- Anthropic, Compaction at a token threshold. https://platform.claude.com/docs/en/build-with-claude/compaction-threshold
- Anthropic, Compaction on demand. https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand
- Anthropic, Memory tool. https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool
- Anthropic, Prompt caching. https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- OpenAI, Compaction. https://developers.openai.com/api/docs/guides/compaction
- OpenAI, Prompt caching. https://developers.openai.com/api/docs/guides/prompt-caching
- Claude Code, How Claude Code works. https://code.claude.com/docs/en/how-claude-code-works
- Claude Code, Explore the context window. https://code.claude.com/docs/en/context-window
- Claude Code, How Claude remembers your project. https://code.claude.com/docs/en/memory
- Liu 외, Lost in the Middle, 2023. https://arxiv.org/abs/2307.03172
- Hong, Troynikov, Huber, Context Rot, Chroma, 2025. https://www.trychroma.com/research/context-rot

</details>
