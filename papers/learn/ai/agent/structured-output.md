---
title: 구조화 출력 (structured output, constrained decoding)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import TokenMask from '@site/src/components/viz/agent/TokenMask';
import StructuredOutputBrokenOutputs from '@site/src/components/viz/agent/StructuredOutputBrokenOutputs';
import Term from '@site/src/components/Term';

구조화 출력은 모델의 답을 JSON 같은 정해진 형식으로 받는 방법입니다. 가장 강한 방식은 형식(<Term>schema</Term>)을 API에 주고 모델이 <Term>token</Term>을 고를 때 그 형식에 어긋나는 token을 아예 못 고르게 막는 것입니다. 이 막는 기술을 constrained decoding이라고 부릅니다. 2026년 11월 기준 정리이고 지원 범위와 제한은 자주 바뀌므로 제공사 문서를 확인하세요.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **tool call 인자**: 모델이 만든 JSON 인자를 그대로 함수에 넘깁니다. 인자 하나가 깨지면 함수가 예외를 냅니다. → [도구 호출](./tool-calling.md)
- **추출과 분류**: 문서에서 필드를 뽑거나 티켓의 카테고리를 정할 때 결과를 코드가 바로 읽어야 합니다.
- **다른 시스템에 넘기는 결과**: DB에 쓰거나 다른 API에 보내는 값은 형식이 틀리면 거절됩니다.

## 한계

주문 접수 에이전트가 `book(passengers: int)`라는 함수를 갖고 있다고 합시다. 모델에게 "인원수를 JSON으로 알려 줘"라고 부탁하면 대부분은 `{"passengers": 2}`가 나옵니다. 가끔은 `{"passengers": "two"}`가 나오고 앞에 "다음은 요청하신 JSON입니다:"가 붙기도 하고 마크다운 코드 블록으로 감싸서 나오기도 합니다. 필드 하나가 빠지거나 응답이 `max_tokens`에서 잘려 괄호가 닫히지 않을 수도 있습니다. Anthropic 문서도 <Term>strict</Term> 모드(schema를 강제하는 옵션, 아래 "세 단계")를 쓰지 않으면 `"2"` 같은 맞지 않는 타입이 오거나 필수 필드가 빠질 수 있다고 적습니다.

아래 그림은 같은 부탁에 모델이 쓸 수 있는 글을 줄로 늘어놓고 각각을 `book` 함수에 그대로 넘겼을 때 어떻게 되는지 보여 줍니다. 코드가 글을 JSON으로 읽는 일을 파싱이라 하고 파싱에 실패하면 예외가 납니다.

<StructuredOutputBrokenOutputs />

그림 맨 아래 문구처럼 이 문제는 모델이 글을 쓰는 방식에서 나옵니다. [다음 token 예측](../nlp/next-token.md)은 token을 하나씩 고르고 한 번 고른 token은 되돌리지 못합니다. 형식을 지키라는 <Term>prompt</Term>는 token이 뽑힐 확률을 형식 쪽으로 기울일 뿐입니다. 어긋난 token의 확률이 0이 되지는 않아서 충분히 많이 호출하면 언젠가는 뽑힙니다. 그때가 파싱 예외가 되고 에이전트의 한 단계가 실패합니다. 그래서 "부탁"에서 "강제"로 가는 방법이 나왔습니다.

## 세 단계

| 단계 | 방법 | 얻는 것 |
| --- | --- | --- |
| 1 | prompt로 "JSON으로 답해"라고 부탁 | 없음. 형식이 틀려도 막을 방법이 없음 |
| 2 | <Term>JSON mode</Term> | 파싱되는 JSON. 필드 이름과 타입은 보장 안 됨 |
| 3 | schema를 주는 structured outputs | JSON이 schema를 따름. tool call이면 `strict: true` |

2단계는 OpenAI 문서의 설명입니다. JSON mode는 출력이 "valid and parses without errors"임만 보장하고 특정 schema를 따르는지는 보장하지 않습니다. 같은 문서가 JSON을 내라고 대화 안에서 따로 지시해야 하고 그렇지 않으면 token 한도에 도달할 때까지 이어질 수 있다고 적으며 가능하면 JSON mode 대신 structured outputs를 쓰라고 권합니다. 3단계는 Anthropic에서 `output_config.format`(응답 형식)과 tool 정의의 `strict: true`(tool 인자)로 켭니다. OpenAI에서는 `json_schema`와 `strict: true`입니다. Google도 schema를 주는 방식이 있고 설정 이름은 문서를 확인하세요.

## 동작 방식

3단계가 어떻게 어긋난 token을 막는지 작은 예로 봅니다. schema가 `{"age": 정수}`이고 모델이 `{"age": ` 다음 칸을 고르는 순간입니다. 모델은 후보 token마다 logit(<Term>소프트맥스</Term>를 거치기 전의 점수)을 냅니다. 후보 네 개의 logit이 아래 표의 둘째 열과 같다고 합시다(숫자는 설명용이고 숫자 token은 한 자리씩 나온다고 단순화했습니다).

[소프트맥스](../machine-learning/softmax.md)는 token이 뽑힐 확률을 만드는 식입니다. logit마다 \(e^{\text{logit}}\)을 구하고(\(e\)는 약 2.718이고 \(e^0 = 1\), \(e^1 = 2.718\), \(e^2 = 7.389\), \(e^3 = 20.086\)), 그 값을 전부 더한 합으로 각각을 나눕니다. 표의 "비율"이 그 확률입니다.

```text
token   logit   e^logit   비율 (= e^logit ÷ 합)
"        3.0    20.086    20.086 ÷ 31.19 = 0.644    ← 문자열을 시작하는 따옴표. 정수 자리에는 불가
3        2.0     7.389     7.389 ÷ 31.19 = 0.237
2        1.0     2.718     2.718 ÷ 31.19 = 0.087
N        0.0     1.000     1.000 ÷ 31.19 = 0.032    ← 'N/A' 같은 글자. 불가

합 = 20.086 + 7.389 + 2.718 + 1.000 = 31.19
```

가장 높은 비율은 따옴표의 0.644입니다. 아무 제약이 없으면 이 token이 가장 많이 뽑혀서 `{"age": "서른"}`처럼 정수 자리에 문자열이 들어갑니다. 이 JSON은 파싱은 되지만 schema에는 어긋납니다. JSON mode가 막지 못하는 상황이 바로 이것입니다.

constrained decoding은 소프트맥스 전에 끼어듭니다. schema가 "지금 자리에는 숫자 token만"이라고 하므로, 허용되지 않는 token의 logit을 \(-\infty\)로 바꿉니다. \(e^{-\infty} = 0\)이어서 그 token의 비율은 정확히 0이 됩니다. 남은 둘로 합부터 다시 구해 나눕니다.

\[
\begin{aligned}
\text{합} &= 7.389 + 2.718 = 10.107 \\
p(3) &= \frac{7.389}{10.107} \approx 0.731 \\
p(2) &= \frac{2.718}{10.107} \approx 0.269
\end{aligned}
\]

이제 `"`와 `N`은 뽑힐 수 없습니다. 3과 2의 비율은 7.389 : 2.718로 그대로이고(약 2.72배), 전체가 1이 되도록 다시 맞췄을 뿐입니다. 이 과정이 매 step(token 하나를 고를 때마다) 되풀이됩니다. 숫자를 쓰는 동안에는 숫자 token만, 값이 끝나면 `}`만(필드가 더 있는 schema라면 `,`도), 객체를 닫은 뒤에는 끝 token만 남습니다. 그래서 끝까지 쓰인 결과는 schema의 문법 안에 있습니다.

아래 그림은 위 예를 `{"age": 32}` 전체를 쓰는 일곱 step으로 늘려 보여 줍니다. 네 번째 step(값 자리)의 숫자는 위 계산과 같습니다. step을 따라가며 step마다 지워지는 칸을 보고 문법 마스크를 끈 채 네 번째 step에서 무엇이 뽑히는지 확인해 보세요.

<TokenMask />

```text
schema
  → 문법(허용되는 token의 순서를 정한 규칙)으로 변환 (요청 전에 한 번)
  → 매 step: 지금까지 쓴 글에서 허용되는 token 집합을 구함
  → 그 밖의 token은 logit을 -∞로 가림
  → 남은 token에서 sampling (확률대로 하나를 뽑음)
```

이 문법 변환과 token 가리기를 서버 쪽에서 해 주는 것이 제공사의 structured outputs입니다. Anthropic 문서는 schema를 grammar로 컴파일해 출력을 제약한다고 설명합니다. 모델을 직접 호스팅한다면 오픈소스 도구를 씁니다. XGrammar는 <Term>vLLM</Term>, <Term>SGLang</Term>, TensorRT-LLM, MLC-LLM(모델 서빙 엔진, [모델 서빙](../inference/serving.md))의 기본 structured generation backend라고 README가 밝히고 JSON, regex, context-free grammar를 지원합니다. Outlines는 README가 "생성하는 동안" 구조를 보장한다고 소개하며 JSON schema, Pydantic, regex, 문법을 받습니다.

## 세 겹 구성

실무에서는 한 겹에 기대지 않고 세 겹으로 둡니다.

1. **schema 정의**: tool의 `input_schema`나 `output_config.format`에 schema를 적습니다.
2. **서버 쪽 제약 디코딩**: 위에서 본 token 가리기입니다. 형식을 보장합니다.
3. **클라이언트 검증과 재시도**: 받은 값을 코드에서 다시 검증합니다. 잘림, 거절, 값의 오류를 여기서 잡습니다.

3번은 이렇게 짧게 쓸 수 있습니다. pydantic으로 검증하고 실패하면 오류를 prompt에 붙여 다시 부릅니다.

```python
from pydantic import BaseModel, ValidationError

class Ticket(BaseModel):
    category: str
    priority: int

def ask_with_retry(call_llm, prompt, tries=3):
    for _ in range(tries):
        raw = call_llm(prompt)
        try:
            return Ticket.model_validate_json(raw)
        except ValidationError as e:
            prompt += f"\n\n스키마에 맞지 않습니다: {e.errors()[0]['msg']}\nJSON만 다시 출력하세요."
    raise RuntimeError("검증 실패")
```

`call_llm`은 prompt를 받아 응답 문자열을 돌려주는 함수입니다. `{"priority": "high"}`가 오면 정수가 아니라는 오류를 붙여 다시 부르고 괄호가 닫히지 않은 JSON도 같은 길로 잡힙니다. 서버가 형식을 강제하더라도 이 겹은 지우지 않습니다. 아래 "정리"에서 그 까닭을 봅니다.

잘림과 거절은 응답의 `stop_reason`(Anthropic 응답이 멈춘 이유)으로 알 수 있습니다. 정상 종료는 `end_turn`, 한도에 도달해 잘리면 `max_tokens`, 모델이 응답을 거절하면 `refusal`입니다.

## schema 제약

강제하려면 schema가 서버가 문법으로 바꿀 수 있는 범위여야 합니다. 아래는 2026년 11월 기준으로 각 제공사 문서에서 확인한 내용이며 바뀔 수 있으니 쓰기 전에 문서를 보세요.

| 제공사 | 확인한 제한 |
| --- | --- |
| Anthropic | 재귀 schema, `oneOf`, `minimum`/`maximum`, `minLength`/`maxLength` 미지원. 객체는 `additionalProperties: false`여야 함. 지원하지 않는 기능을 쓰면 400 오류. 요청당 strict tool 20개, optional 파라미터 합계 24개, union 타입 파라미터 합계 16개. 이 밖의 내부 한도를 넘으면 "Schema is too complex" 오류이고 컴파일 timeout은 180초. 중첩 깊이 한도는 문서에서 확인하지 못했습니다. |
| OpenAI | 모든 필드를 `required`로 두고 `additionalProperties: false`를 써야 함. 속성 최대 5,000개, 중첩 최대 10단계. `allOf`, `not`, `if`/`then`/`else` 같은 합성 키워드 미지원. 최상위는 object여야 하고 `anyOf`를 쓰지 못함. |
| Google | 지원 타입과 키워드를 문서가 열거함. `minLength`, `maxLength`, `uniqueItems` 등은 constrained decoding에서 적용되지 않고 오류 없이 제거됨(`minItems`, `maxItems`는 적용). 총 상태 수, 분기, 중첩 깊이 한도를 넘으면 `400 INVALID_ARGUMENT`. |

지연도 같은 곳에서 옵니다. 문법은 "지금까지 쓴 글이 어느 상태인지"를 따라가며 허용 token을 정하므로, schema가 복잡할수록 이 상태가 많아져 컴파일이 오래 걸리고 위 표의 한도에 도달하기 쉽습니다. Anthropic은 처음 쓰는 schema는 grammar를 컴파일하는 동안 지연이 더 생기고 컴파일된 grammar는 마지막 사용 후 24시간 캐시된다고 적습니다. schema 구조나(tool과 함께 쓸 때) tool 집합을 바꾸면 캐시가 무효화되고 `name`이나 `description`만 바꾸는 것은 무효화하지 않습니다. OpenAI도 어떤 schema든 첫 요청은 지연이 더 있다고 적습니다.

## 정리

1. 형식은 보장해도 값은 보장하지 않음
   - schema가 막는 것은 타입과 구조뿐. 나이가 35인데 3을 고르면 정수이지만 틀린 값(Google 문서도 값은 직접 검증하라고 권함)
   - <Term>enum</Term>은 대소문자를 무시하고 비교(Anthropic 문서는 enum 대소문자를 보장하지 않는다고 함)
   - 범위·길이 같은 값의 제약은 서버가 무시하는 곳이 있어 클라이언트 검증에 넣음
2. 잘리거나 거절되면 schema를 따르지 않을 수 있음
   - 강제는 token을 고르는 동안만 작동. `max_tokens`에서 끊기면 JSON이 닫히기 전에 멈춤. `stop_reason: "refusal"`이면 200 응답이어도 출력이 schema와 다를 수 있음(OpenAI는 `refusal` 필드를 따로 둠)
   - 파싱 전에 종료 사유부터 확인하고, 잘렸다면 `max_tokens`를 올려 다시 호출
3. schema는 단순할수록 좋음
   - optional 파라미터 하나가 문법 상태 공간의 일부를 대략 두 배로 만들고, `anyOf`나 `["string", "null"]` 같은 union이 특히 비쌈(Anthropic 문서)
   - 순서: 정말 깨지면 곤란한 tool에만 strict, 가능한 필드는 `required`, 중첩 펴기, 그래도 안 되면 요청 분리. 키를 모르는 map은 `{key, value}` 배열로
4. 추론은 구조 밖에서 시킴
   - grammar는 모델의 직접 출력에만 적용되고 thinking 구간(답하기 전의 추론)에는 적용되지 않음(Anthropic 문서). schema 안에 "step-by-step 추론" 필드를 두면 `reasoning_extraction` 거절로 이어질 수 있으니 이유는 짧은 설명 필드로 요청
   - OpenAI와 Google의 <Term>추론 모델</Term> 지원은 확인하지 못했으니 모델별 문서 확인. citations를 켜면 `output_config.format`과 함께 쓸 수 없어 400 오류

## 퀴즈

<Quiz items={[
  {ask: 'JSON mode로 호출했고 응답이 json.loads에 한 번에 성공했습니다. 이 JSON이 내가 정한 schema를 따른다고 믿어도 되나요?', opts: ['된다. 유효한 JSON이면 schema에 맞게 만든 것이다', '안 된다. JSON mode는 파싱 가능함만 보장하고 필드와 타입은 보장하지 않는다', '안 된다. 대신 99% 이상은 맞는다'], ans: 1, why: 'OpenAI 문서는 JSON mode가 출력이 유효하고 오류 없이 파싱됨을 보장하되 특정 schema를 따르는지는 보장하지 않는다고 설명합니다. schema 준수는 schema를 주는 structured outputs의 몫입니다. 셋째 보기의 수치는 이 문서에서 확인한 근거가 없습니다.'},
  {ask: 'strict 모드를 켠 tool call에서 stop_reason이 max_tokens로 왔습니다. input을 그대로 함수에 넘겨도 되나요?', opts: ['된다. strict는 항상 schema를 보장한다', '안 된다. 잘리면 JSON이 닫히지 않아 schema와 맞지 않을 수 있다', '된다. 잘린 부분은 서버가 알아서 채운다'], ans: 1, why: '강제는 token을 고르는 동안만 작동하고, 한도에 도달해 멈추면 출력이 불완전할 수 있습니다. 종료 사유를 먼저 확인하고 max_tokens를 올려 다시 부르거나 검증에서 걸러야 합니다.'},
]} />

## 영상으로 보기

- [OpenAI Structured Output - All You Need to Know](https://www.youtube.com/watch?v=fuMKrKlaku4): Dave Ebbelaar, 약 25분, 영어

<details>
<summary>더 깊이: 가리는 일이 빠른 이유와 최근 동향</summary>

- 문법에 맞는 token 집합을 매 step 구하는 일이 느리면 서빙 전체가 느려집니다. XGrammar 논문(Dong 외, 2024, arXiv 2411.15100)은 어휘를 문법 상태와 무관하게 미리 검사할 수 있는 token과 실행 중에 확인해야 하는 token으로 나누어 계산을 줄이는 방법을 제안합니다.
- Outlines 논문(Willard & Louf, 2023, arXiv 2307.09702)은 생성을 유한 상태 기계의 상태 전이로 다시 쓰고 정규식과 context-free grammar로 안내하기 위해 어휘 위에 index를 만듭니다. 상태마다 허용되는 token을 미리 찾아 둔다는 발상입니다.
- 속성 순서가 schema에 적은 순서와 다를 수 있습니다. Anthropic 문서에 따르면 required 속성이 먼저 오고 optional이 뒤에 옵니다. 순서가 중요하면 모두 required로 둡니다.
- XGrammar README는 에이전트용으로 다듬은 후속 작업(XGrammar-2)을 인용합니다. 세부는 제공사와 프로젝트 문서에서 확인하세요.
- 이 문서의 제한 표는 2026년 11월 기준입니다. 지원 키워드와 한도는 모델과 API 버전마다 달라질 수 있습니다.

</details>
