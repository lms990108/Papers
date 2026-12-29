---
title: 도구 호출 (tool calling)
sidebar_position: 1.3
sidebar_custom_props:
  short: tool calling
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ToolCallFlow from '@site/src/components/viz/agent/ToolCallFlow';
import ToolCallingManualVsApi from '@site/src/components/viz/agent/ToolCallingManualVsApi';
import Term from '@site/src/components/Term';

tool calling은 모델이 "이 도구를 이 인자로 불러 달라"는 요청을 정해진 모양으로 출력하고, 호출자(<Term>harness</Term>)가 그것을 실행해 결과를 다음 요청에 돌려주는 규격입니다. 모델은 실행하지 않습니다. 2026년 12월 기준 정리이고 필드 이름과 지원 범위는 제공사 문서에서 확인한 내용이라 바뀔 수 있습니다. 예제의 모델 이름은 `MODEL_ID`로 적었습니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **도구 정의 작성**: 이름, description, 입력 <Term>schema</Term>를 쓰는 일이 도구 선택 정확도를 좌우합니다.
- **호출 loop 구현**: 응답에서 호출을 꺼내 실행하고 결과를 붙여 다시 부르는 코드입니다. → [에이전트와 도구](./agents-and-tools.md)
- **오류 처리**: 인자가 틀리거나 도구가 실패했을 때 모델이 고치게 할지 멈출지 정합니다.
- **도구가 많아졌을 때**: <Term>MCP</Term> 서버를 붙이면 정의가 수십 개로 늘어 <Term>token</Term>과 선택 정확도에 영향을 줍니다. → [MCP](./mcp.md)

## 한계

모델은 내 시스템의 데이터를 모르고 DB를 조회하지도 못합니다. 필요한 자료를 <Term>prompt</Term>에 미리 붙일 수 있지만 무엇이 필요한지 미리 알 때만 통합니다. 연차 질문에 전 직원의 연차 표를 붙일 수는 없습니다.

이번에는 모델에게 "조회가 필요하면 JSON을 써 줘"라고 부탁하고 그 글을 직접 파싱해 함수를 불러 봅시다. 되기는 하지만 문제가 세 가지 있습니다. 형식이 가끔 어긋납니다(`{"user": me}`처럼 따옴표가 빠지거나 앞에 설명 문장이 붙습니다). 도구 목록을 prompt에 어떻게 적을지, 결과를 어떤 모양으로 돌려줄지를 서비스마다 새로 정해야 합니다. 호출과 결과가 짝이 맞는지, 한 번에 여러 개를 불렀는지도 직접 추적해야 합니다.

아래 그림은 이 세 가지를 위아래로 놓습니다. 위쪽은 부탁하고 직접 읽을 때 글이 어떻게 어긋나는지이고 아래쪽은 같은 문제가 API 규격에서는 어느 칸에 담기는지입니다. 블록은 요청이나 응답 안에서 종류가 정해진 한 덩어리 데이터이고 id는 호출마다 붙는 이름표입니다.

<ToolCallingManualVsApi />

tool calling은 이 세 가지를 API 규격이 맡게 한 것입니다. 서비스마다 파싱 규칙을 새로 정하지 않아도 됩니다. 인자가 schema와 틀리지 않게 강제하는 옵션(<Term>strict</Term>)은 [구조화 출력](./structured-output.md)과 같은 기술을 씁니다.

## 한 번의 왕복

흐름은 네 단계이고 제공사가 달라도 같습니다. 입력 schema는 도구가 받는 인자의 이름과 타입을 적은 JSON 틀입니다.

```text
1. 요청: 사용자 메시지 + 도구 정의(이름, description, 입력 schema)
2. 응답: 모델이 호출을 출력 (이름 + JSON 인자). 실행은 안 함
3. harness: 호출을 읽어 함수를 실행하고, 결과를 메시지 목록에 붙임
4. 요청: 지금까지의 메시지 전부 + 결과 → 모델이 답하거나 호출을 또 출력
```

아래 그림은 이 네 단계를 "이번 달 연차 며칠 남았고, 공휴일은 언제야?"라는 질문으로 step마다 보여 줍니다. 도구는 `get_leave_balance`, `get_holidays` 두 개입니다. 왼쪽 세 칸은 지금 일하는 쪽(모델, harness, 도구)이고 불이 켜진 칸이 이번 step의 주인입니다. 오른쪽이 모델을 부를 때마다 통째로 보내는 메시지 목록이며 화면 아래 두 줄은 이번 step에서 모델이 한 일과 harness가 한 일을 나눠 적습니다. `정상`을 끝까지 보면 두 호출이 서로 독립이라 한 번에 나오고 결과도 한 메시지로 모여 돌아옵니다. 이 <Term>병렬 호출</Term>은 아래 "호출 제어"에서 다시 다룹니다.

<ToolCallFlow />

Anthropic Messages API에서 보면 이렇습니다. 도구는 `tools`에 `name`, `description`, `input_schema`(JSON Schema)로 적습니다.

```json
{
  "model": "MODEL_ID",
  "max_tokens": 1024,
  "tools": [
    {
      "name": "get_leave_balance",
      "description": "직원의 남은 휴가 일수를 조회한다. 사용자가 자신이나 특정 직원의 연차·병가가 얼마나 남았는지 물을 때 쓴다. 휴가 신청 내역이나 승인 상태는 돌려주지 않는다.",
      "input_schema": {
        "type": "object",
        "properties": {
          "user": {"type": "string", "description": "조회할 직원의 사번. 본인이면 \"me\""},
          "kind": {"type": "string", "enum": ["annual", "sick"], "description": "휴가 종류. 생략하면 annual"}
        },
        "required": ["user"]
      }
    }
  ],
  "messages": [{"role": "user", "content": "이번 달 연차 며칠 남았어?"}]
}
```

응답은 `stop_reason`이 `"tool_use"`이고 `content`에 `tool_use` 블록이 옵니다. 이 값이 "도구 결과를 기다린다"는 신호입니다. `id`가 이 호출의 이름표입니다.

```json
{
  "role": "assistant",
  "stop_reason": "tool_use",
  "content": [
    {"type": "text", "text": "연차를 조회하겠습니다."},
    {"type": "tool_use", "id": "toolu_01A", "name": "get_leave_balance", "input": {"user": "me"}}
  ]
}
```

다음 요청에는 같은 `tools`와 앞의 메시지를 그대로 보내고, 응답의 `content`를 `assistant` 메시지로, 결과를 `tool_result` 블록이 든 `user` 메시지로 덧붙입니다.

```json
"messages": [
  {"role": "user", "content": "이번 달 연차 며칠 남았어?"},
  {"role": "assistant", "content": [ ...위 응답의 content를 그대로... ]},
  {"role": "user", "content": [
    {"type": "tool_result", "tool_use_id": "toolu_01A", "content": "{\"remaining\": 7}"}
  ]}
]
```

OpenAI Responses API는 모양이 다릅니다. 도구 정의에 `type: "function"`을 두고 `input_schema` 대신 `parameters`를 씁니다. 호출은 `output` 안의 `function_call` 항목이고, 결과는 `input`에 `function_call_output` 항목으로 보냅니다.

```json
{"type": "function", "name": "get_leave_balance", "description": "...", "strict": true,
 "parameters": {"type": "object", "properties": {"user": {"type": "string"}},
                "required": ["user"], "additionalProperties": false}}

{"type": "function_call", "call_id": "call_12345xyz", "name": "get_leave_balance", "arguments": "{\"user\":\"me\"}"}

{"type": "function_call_output", "call_id": "call_12345xyz", "output": "{\"remaining\": 7}"}
```

| 항목 | Anthropic | OpenAI (Responses API) |
| --- | --- | --- |
| 정의의 schema 칸 | `input_schema` | `parameters` |
| 호출 | `tool_use` 블록, `input`은 JSON 객체 | `function_call` 항목, `arguments`는 JSON 문자열(직접 파싱) |
| 호출과 결과를 잇는 키 | `id` ↔ `tool_use_id` | `call_id` ↔ `call_id` |
| 결과를 담는 곳 | `user` 메시지 안의 `tool_result` 블록 | `input` 목록의 `function_call_output` 항목 |
| 호출이 있다는 신호 | `stop_reason: "tool_use"` | `output`에 `function_call` 항목이 있음 |

OpenAI는 모델의 `response.output` 항목들을 `input` 목록에 먼저 붙인 뒤 `function_call_output`을 덧붙여 보냅니다. <Term>추론 모델</Term>은 호출과 함께 온 reasoning 항목도 같이 돌려줘야 한다고 문서가 적습니다. Google Gemini도 같은 구조입니다. Interactions API 문서에서는 `function_call` 단계가 오고 `function_result`에 `call_id`와 `result`를 담아 돌려줍니다.

## 도구 정의 쓰기

도구 정의는 모델이 읽는 prompt입니다. 모델은 정의 문장만 보고 언제 쓸지 정하므로 사람이 다른 개발자에게 API를 소개하듯 씁니다. Anthropic 문서는 description이 도구 성능에서 가장 중요한 요소라고 하고 도구당 3~4문장 이상을 권합니다.

| 항목 | 쓸 것 | 약한 예 |
| --- | --- | --- |
| 이름 | 동사로 시작하고 서비스를 앞에 붙임(`hr_get_leave_balance`). Anthropic은 `^[a-zA-Z0-9_-]{1,128}$` 규칙 | `tool1`, `query` |
| description | 무엇을 하는지, 언제 쓰는지, 언제 쓰지 않는지, 돌려주지 않는 정보 | "연차 조회" |
| 파라미터 | 형식과 예(`YYYY-MM`), 생략하면 어떻게 되는지 | 설명 없는 `string` |
| <Term>enum</Term>, required | 고를 수 있는 값은 enum, 꼭 필요한 값은 required | 자유 문자열로 열어 둠 |
| 반환 값 | 다음 판단에 필요한 필드만. 안정적인 식별자(slug, UUID) | DB 행 전체, 내부 코드 |

OpenAI 문서도 같은 방향입니다. 언제 쓰고 언제 쓰지 않을지 적고, enum과 객체 구조로 잘못된 상태를 막고, 코드가 이미 아는 값은 모델에게 채우게 하지 말라고 합니다. 이미 아는 값의 예로 현재 로그인한 사용자의 사번을 들 수 있습니다. 인자로 받지 않고 harness가 넣습니다.

도구가 늘면 두 가지 문제가 생깁니다. 정의가 모두 입력 token이라 매 호출마다 비용이 들고, 후보가 많아지면 모델이 엉뚱한 도구를 고르기 쉽습니다. 문서가 제시하는 기준은 이렇습니다.

- OpenAI: 한 turn을 시작할 때 쓸 수 있는 함수는 20개 미만을 권하는 soft suggestion입니다.
- Anthropic: 도구가 30~50개를 넘으면 선택 정확도가 떨어진다고 적습니다. 비슷한 동작은 `action` 파라미터를 둔 도구 하나로 합치라고 권합니다(`create_pr`, `review_pr`, `merge_pr` 대신 `pr` 하나).
- Google: 대략 20~30개를 넘으면 도구 검색(retrieval)을 고려하라고 합니다.

대응은 두 가지입니다. 이번 요청에 필요한 도구만 `tools`에 넣거나, 공식 <Term>tool search</Term> 기능으로 정의를 필요할 때 불러옵니다. Anthropic은 도구에 `defer_loading: true`를 두고 `tool_search_tool_regex_20251119` 또는 `tool_search_tool_bm25_20251119` 도구를 함께 넣습니다. 모델이 검색해서 찾은 도구만 <Term>context</Term>에 들어옵니다(기본 5개까지). 단 정의 전체는 매 요청에 여전히 보내야 하고 자주 쓰는 도구 3~5개는 deferred로 두지 않기를 권합니다. OpenAI도 `defer_loading: true`와 `namespace`로 비슷한 기능을 제공하고 문서는 이를 `gpt-5.4` 이후 모델로 적습니다. 지원 모델은 바뀌므로 쓰기 전에 확인합니다.

## 호출 제어

모델이 도구를 부를지 말지, 어느 것을 부를지를 요청으로 정할 수 있습니다.

| 의도 | Anthropic `tool_choice` | OpenAI `tool_choice` |
| --- | --- | --- |
| 모델이 알아서 | `{"type": "auto"}` (기본) | `"auto"` (기본) |
| 반드시 하나 이상 | `{"type": "any"}` | `"required"` |
| 이 도구를 반드시 | `{"type": "tool", "name": "get_holidays"}` | `{"type": "function", "name": "get_holidays"}` |
| 도구를 쓰지 못하게 | `{"type": "none"}` | `"none"` |
| 일부 도구만 허용 | 확인하지 못함(`tools` 자체를 줄임) | `{"type": "allowed_tools", ...}`. `tools` 목록은 그대로라 <Term>prompt caching</Term>에 유리 |

Google은 `tool_choice`에 `auto`, `any`, `none`, `validated`와 `allowed_tools`를 둔다고 Interactions API 문서가 적습니다. Anthropic에서 `any`나 `tool`을 쓰면 응답이 곧바로 `tool_use`로 시작해서 앞에 설명 문장이 붙지 않습니다. 문서는 모델과 설정(manual extended thinking 등)에 따라 `any`와 `tool`이 400 오류인 경우가 있다고 하므로 모델별 표를 확인합니다. `tool_choice`를 바꾸면 Anthropic에서는 캐시된 메시지 블록이 무효화됩니다.

**병렬 호출**은 한 응답에 호출이 여러 개 오는 경우입니다. Anthropic에서는 기본으로 켜져 있어 한 `assistant` 메시지에 `tool_use` 블록이 여러 개 들어 있습니다. 결과를 돌려줄 때 규칙은 두 가지입니다. 호출마다 `tool_result`를 하나씩 만들고(실패했거나 실행하지 않은 호출도 `is_error: true`와 이유를 담습니다) 전부 다음 `user` 메시지 하나에 모읍니다. 이 메시지에서는 `tool_result`가 text보다 앞에 와야 하며 어기면 400 오류가 날 수 있습니다. 실행 순서는 API가 정하지 않으니 읽기만 하는 독립 호출은 동시에 돌리고, 부작용이 있거나 순서가 있는 호출은 차례로 돌리면 됩니다. 끄는 방법은 Anthropic이 `tool_choice` 안의 `disable_parallel_tool_use: true`(`auto`면 최대 하나, `any`/`tool`이면 정확히 하나), OpenAI가 `parallel_tool_calls: false`(0개 또는 1개)입니다.

**strict**는 호출 인자를 schema에 맞게 강제하는 옵션입니다. Anthropic은 도구 정의에 `strict: true`를 두고, OpenAI는 `strict: true`에 더해 모든 객체에 `additionalProperties: false`를 쓰고 모든 필드를 `required`에 넣어야 합니다(선택 필드는 `["string", "null"]` 타입). 동작 원리와 schema 제약은 → [구조화 출력](./structured-output.md). strict는 인자의 모양만 보장하고 값이 맞는지(사번이 존재하는지)는 보장하지 않으므로 아래 검증이 그대로 필요합니다.

## 실행 쪽의 책임

모델은 호출을 적을 뿐이므로 나머지는 모두 harness의 몫입니다.

| 책임 | 하는 일 |
| --- | --- |
| 인자 검증 | schema로 다시 검사하고, 값(존재하는 사번인지, 허용 범위인지)도 확인 |
| 권한과 승인 | 이 사용자의 이 도구 호출이 허용되는지 확인. 삭제, 결제, 외부 전송은 사람 승인 → [에이전트 보안](./agent-security.md) |
| 타임아웃 | 도구마다 제한 시간을 두고, 넘으면 오류 결과로 돌려줌 |
| <Term>멱등성</Term> | 같은 호출이 두 번 가도 한 번만 반영되게 요청 키를 둠. 재시도가 있으니 필요 |
| 결과 크기 | 길면 필요한 줄만 자르고 잘렸다고 표시. 안 자르면 context가 찬다 |
| <Term>최대 단계 수</Term> | loop 횟수 상한을 두고, 같은 호출이 반복되면 중단 |

공식 문서에는 타임아웃, 멱등성, 최대 단계 수에 대한 규정이 없고 이 표는 설계 원칙입니다. 다만 Anthropic 문서도 오류를 돌려주면 모델이 같은 도구를 다시 부를 수 있으니 loop의 재시도 횟수를 제한하라고 적습니다.

오류 처리를 따로 봅니다. 도구가 예외를 던졌을 때 harness가 같이 죽으면 사용자는 오류 화면을 봅니다. 오류 내용을 결과로 돌려주면 모델이 읽고 인자를 고치거나 다른 방법을 씁니다. Anthropic은 `tool_result`에 `is_error: true`를 두는 필드를 제공합니다.

```json
{
  "type": "tool_result",
  "tool_use_id": "toolu_01B",
  "content": "오류: month는 YYYY-MM 형식이어야 합니다. 받은 값: \"12월\". 예: \"2026-12\"",
  "is_error": true
}
```

Anthropic 문서는 오류 문구에 무엇이 틀렸고 다음에 무엇을 해 볼지를 쓰라고 합니다("failed"만 적지 않습니다). OpenAI 문서에는 오류 전용 필드나 절이 없고, 돌려줄 값이 없는 함수는 성공이나 실패를 알리는 문자열을 돌려주라고만 합니다. 그래서 OpenAI에서는 오류 문구를 `output`에 적어 돌려주면 됩니다. 도구 결과에는 웹 페이지나 메일처럼 바깥에서 온 글이 섞이므로 지시를 따르지 않도록 신뢰하지 않는 입력으로 다룹니다. → [에이전트 보안](./agent-security.md)

위 "한 번의 왕복" 그림의 `도구 오류를 돌려줘 재시도` 버튼이 이 장면입니다. 오류 문구가 어느 메시지에 담겨 가는지, 모델 호출이 정상일 때보다 몇 번 늘어나는지 보세요.

## 흔한 실패

| 증상 | 원인 | 대응 |
| --- | --- | --- |
| 없는 도구를 부름 | 이름 오타, 이전 대화에서 본 도구를 지어냄 | 사용 가능한 도구 이름을 담은 오류 결과를 돌려줌. 호출 전에 이름을 `tools`와 대조 |
| 필수 인자 누락 | 질문에 정보가 없어 모델이 빈칸을 추측하거나 비움 | description에 형식을 쓰고 strict를 켬. 누락은 오류 결과로 알려 되묻게 함 |
| 같은 호출 반복 | 오류 문구가 모호해 고칠 방향을 모름 | 같은 이름과 인자의 호출을 세어 N번이면 중단. 오류 문구에 시도할 값을 적음 |
| 결과를 무시하고 답함 | 결과가 너무 길거나 구조가 복잡해 핵심이 묻힘 | 결과를 짧게 줄이고 핵심 필드를 앞에 둠. 평가에서 호출 경로를 확인 → [에이전트 평가](../evaluation/agent-evaluation.md) |

## 계산

**도구 정의의 입력 비용**: 정의는 요청마다 입력 token으로 들어갑니다(Anthropic 문서는 `tools`의 이름, description, schema가 모두 입력 token이라고 적고 `tools`를 쓰면 도구 사용용 system prompt도 자동으로 더해진다고 합니다). 도구 하나의 정의가 평균 150 token이고 모델을 10번 부른다고 합시다.

```text
도구 20개:  20 × 150  =  3,000 token   → 10번 부르면  3,000 × 10 =  30,000 token
도구 100개: 100 × 150 = 15,000 token   → 10번 부르면 15,000 × 10 = 150,000 token
```

같은 앞부분은 <Term>prefix cache</Term>가 줄여 줍니다. → [에이전트와 도구](./agents-and-tools.md). tool search로 필요한 5개만 불러오면 정의는 \(5 \times 150 = 750\) token이고 100개 전체(15,000)의 \(750 / 15{,}000 = 5\%\)입니다. 검색 도구 자신의 정의는 따로 들어가며 크기는 확인하지 못했습니다. Anthropic 문서는 deferred 도구가 system prompt의 prefix에서 빠진다고 설명합니다.

**왕복 횟수**: 호출 사이의 의존 관계가 모델 호출 횟수를 정합니다. 최종 답을 내는 호출 1번을 포함해 셉니다.

| 상황 | 모델 호출 |
| --- | --- |
| 독립인 호출 3개(A, B, C)를 병렬로 | 2번 (호출 3개를 한 번에 출력 → 결과 → 답) |
| 같은 3개를 한 번에 하나씩(병렬 끔) | 4번 (호출 1개씩 세 번 + 답) |
| A와 B는 독립, C는 B의 결과가 필요 | 3번 (A, B → C → 답) |
| A → B → C 순서 의존 | 4번 |

정의가 3,000 token이면 병렬은 \(2 \times 3{,}000 = 6{,}000\) token, 순차는 \(4 \times 3{,}000 = 12{,}000\) token을 정의에 씁니다(cache가 없을 때, 메시지는 제외). 병렬이 지연과 비용 모두에서 유리하지만 부작용이 있는 호출 사이에 순서가 있다면 병렬로 낼 수 없습니다.

## 정리

1. 모델은 호출을 출력하고 harness가 실행
   - 요청에 도구 정의, 응답에 호출 블록, 다음 요청에 결과 블록. 제공사마다 필드 이름은 다름
   - Anthropic은 `tool_use`/`tool_result`와 `stop_reason: "tool_use"`, OpenAI Responses는 `function_call`/`function_call_output`
2. 도구 정의는 모델이 읽는 prompt
   - description에 언제 쓰고 언제 쓰지 않을지 적고 enum과 required로 인자를 좁힘
   - 정의는 매 호출 입력 token. 도구가 20~30개를 넘으면 필요한 것만 노출하거나 tool search로 지연 로딩
3. 오류는 예외로 던지지 않고 결과로 돌려줌
   - Anthropic은 `is_error: true`와 고칠 방향이 담긴 문구. 재시도 횟수와 최대 단계 수에 상한
   - 인자 검증, 권한과 승인, 타임아웃, 결과 자르기는 harness의 책임
4. 독립인 호출은 병렬로
   - 결과는 호출마다 하나씩 한 메시지에 모아 돌려줌. 호출 3개가 독립이면 모델 호출 2번, 순차면 4번
   - strict는 인자의 모양만 보장. 값의 검증은 별도

## 퀴즈

<Quiz items={[
  {ask: '도구 호출이 실패했습니다(월 형식 오류). harness는 어떻게 해야 모델이 스스로 고칠 수 있습니까?', opts: ['예외를 위로 던져 요청 전체를 실패 처리한다', '무엇이 틀렸는지 적은 오류 문구를 오류 표시와 함께 결과로 돌려준다', '아무 말 없이 빈 결과를 돌려준다'], ans: 1, why: '모델은 결과 메시지를 읽고 다음 호출을 정합니다. 오류 문구가 있어야 month 형식을 고칠 수 있습니다. Anthropic은 is_error: true와 함께 무엇이 틀렸고 무엇을 해 볼지 적으라고 합니다. 빈 결과는 모델이 성공으로 오해하기 쉽습니다.'},
  {ask: '서로 독립인 도구 호출이 4개 필요합니다. 병렬 호출을 허용하면 최종 답까지 모델은 몇 번 불립니까?', opts: ['5번', '4번', '2번'], ans: 2, why: '첫 호출에서 4개를 한 번에 출력하고, harness가 4개를 실행해 결과 4개를 한 메시지로 돌려준 뒤, 두 번째 호출에서 답합니다. 병렬을 끄고 하나씩 부르면 4번의 호출과 답 1번으로 5번입니다.'},
]} />

## 영상으로 보기

- [What is Tool Calling? Connecting LLMs to Your Data](https://www.youtube.com/watch?v=h8gMhXYAv1k): IBM Technology, 약 5분, 영어

<details>
<summary>더 깊이: 확인하지 못한 것과 참고한 공식 문서</summary>

- Chat Completions API의 `tool_calls`와 `role: "tool"` 모양은 위 OpenAI 문서에서 확인하지 못해 다루지 않았습니다. 기존 코드가 이 API를 쓴다면 API reference를 확인하세요.
- Gemini는 `ai.google.dev` 문서가 `aistudio.google.com/docs/function-calling`으로 이동했고, 거기서 읽은 부분은 Interactions API(`function_call`, `function_result`) 기준이었습니다. `generateContent` 방식의 필드 이름은 확인하지 못했습니다. 페이지의 뒷부분(약 36,000자)은 읽지 않았습니다.
- tool search의 정의 token 절감 폭은 Anthropic 문서가 "typically over 85 percent"라고 적은 값이며 조건에 따라 달라집니다. 위 계산의 5%는 150 token짜리 도구 5개를 불러온 가정이고 검색 도구 정의는 뺀 값입니다.
- 도구 사용용 system prompt가 자동으로 더해지는 token 수는 모델마다 다릅니다(문서 표에서 수백 token). 이 문서의 계산에는 넣지 않았습니다.
- 타임아웃, 멱등성, 최대 단계 수, 같은 호출 반복 감지는 공식 규정이 아니라 설계 원칙입니다.

참고한 공식 문서

- Anthropic, Tool use with Claude. https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview
- Anthropic, Define tools. https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools
- Anthropic, Handle tool calls. https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls
- Anthropic, Parallel tool use. https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use
- Anthropic, Tool search tool. https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool
- OpenAI, Function calling. https://developers.openai.com/api/docs/guides/function-calling
- Google, Function calling with the Gemini API. https://aistudio.google.com/docs/function-calling

</details>
