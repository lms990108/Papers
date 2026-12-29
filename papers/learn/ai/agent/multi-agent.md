---
title: 멀티 에이전트 (multi-agent)
sidebar_position: 3.5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import MultiAgentFlow from '@site/src/components/viz/agent/MultiAgentFlow';
import MultiAgentContextSplit from '@site/src/components/viz/agent/MultiAgentContextSplit';
import MultiAgentControlHandoff from '@site/src/components/viz/agent/MultiAgentControlHandoff';
import Term from '@site/src/components/Term';

멀티 에이전트는 <Term>에이전트</Term> 여러 개가 역할을 나눠 한 일을 하는 구조입니다. 에이전트 하나는 [에이전트와 도구](./agents-and-tools.md)에서 본 루프 하나이고, 멀티 에이전트는 그 루프를 여러 개 두고 서로 일을 넘기고 결과를 받게 짠 것입니다. 2026년 12월 기준 정리이고 SDK 이름과 옵션은 버전마다 바뀌므로 쓰기 전에 공식 문서를 확인하세요.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **조사·검색 에이전트**: 웹 문서를 수십 건 읽고 결론만 돌려주는 <Term>하위 에이전트</Term>를 둡니다.
- **코딩 에이전트**: 코드 탐색, 테스트 실행, 리뷰를 별도 하위 에이전트에 맡깁니다.
- **상담·접수 에이전트**: 문의를 분류해 환불, 배송, 기술 지원 전문 에이전트로 넘깁니다.
- **프레임워크 설정**: <Term>LangGraph</Term>의 subagents와 <Term k="handoff">handoffs</Term>, OpenAI Agents SDK의 handoffs와 <Term>agents as tools</Term>, Google ADK의 workflow agent가 이 구조를 부르는 이름입니다.

## 한계

경쟁사 세 곳의 가격 정책을 조사해 비교하는 에이전트를 만든다고 합시다. 에이전트 하나가 회사마다 검색하고 페이지를 읽습니다. 검색 결과가 한 건에 10,000 <Term>token</Term>이면 세 건을 읽는 동안 <Term>context</Term>(모델이 호출마다 읽는 입력 전체)에 30,000 token이 쌓입니다. 쌓인 결과는 다음 호출 때마다 다시 모델에 들어가고 필요 없어진 내용이 끼어 있으면 모델이 중요한 부분을 놓치기 쉽습니다. 조사할 회사가 열 곳이 되면 <Term>context window</Term>가 모자라기도 합니다.

멀티 에이전트는 이 일을 나눕니다. 회사마다 하위 에이전트를 하나씩 띄우고 각자 자기 context에서 검색하고 읽습니다. 끝나면 요약 500 token만 일을 맡긴 에이전트(lead)에게 돌려줍니다. 그림 위쪽이 에이전트 하나가 모두 읽는 경우이고 아래쪽이 이렇게 나눈 경우입니다.

<MultiAgentContextSplit />

그림 아래쪽에서 lead의 context에 올라오는 것은 요약 3개 1,500 token뿐이고 원문 30,000 token은 하위 에이전트 안에만 남습니다. <Term>context 격리</Term> 말고도 이득이 둘 있습니다. 서로 상관없는 조사를 동시에 돌릴 수 있고(병렬) 하위 에이전트마다 <Term>prompt</Term>와 도구를 따로 줄 수 있습니다(역할 분리. 코드 리뷰 담당에게는 읽기 도구만 주는 식입니다).

다만 먼저 에이전트 하나로 충분한지 봐야 합니다. LangChain 공식 문서는 알맞은 도구와 prompt를 가진 에이전트 하나로도 비슷한 결과가 나오는 경우가 많다고 씁니다. 멀티 에이전트가 맞는 때로는 도구가 너무 많아 한 에이전트가 고르기 어려운 경우, 긴 전문 지식이 필요한 경우, 순서 제약이 있는 경우를 듭니다. 일이 짧고 도구 결과가 작다면 하위 에이전트를 만드는 비용이 이득보다 큽니다. 비용 쪽 근거는 아래 계산에서 다룹니다.

## 패턴: 상황에서 고르기

에이전트를 어떻게 엮느냐에 따라 패턴이 나뉩니다. 같은 구조를 프레임워크마다 다른 이름으로 부릅니다. 아래 표의 이름은 각 공식 문서에서 쓰는 말입니다.

| 상황 | 패턴 | 공식 문서에서 부르는 이름 | 대가 |
| --- | --- | --- | --- |
| 일을 쪼개 맡기고 결과를 한 곳에서 종합 | <Term>orchestrator-worker</Term> | Anthropic "orchestrator-workers", LangChain "subagents", Claude Code "subagents", OpenAI Agents SDK "agents as tools"(`Agent.as_tool()`), ADK `AgentTool` | 모든 호출이 lead를 거침. 위임 설명이 부실하면 결과도 부실 |
| 전문 에이전트가 사용자와 직접 대화를 이어 감 | handoff | OpenAI "handoffs", LangChain "handoffs", AutoGen "Handoffs" | 받는 쪽이 기본으로 앞 대화를 다 봄. 순서대로 진행돼 병렬이 안 됨 |
| 입력을 분류해 맞는 전문가에게 | <Term k="router (에이전트)">router</Term> | Anthropic "<Term>routing</Term>", LangChain "router", ADK coordinator/dispatcher | 분류가 틀리면 처음부터 어긋남 |
| 순서가 정해진 단계 | 순차 파이프라인 | Anthropic "<Term>prompt chaining</Term>", ADK `SequentialAgent`, CrewAI `Process.sequential`, AutoGen "Sequential Workflow" | 앞 단계 오류가 뒤로 전파됨 |
| 만들고, 검토하고, 고치기 | 평가자-생성자 | Anthropic "<Term>evaluator-optimizer</Term>", ADK "Generator and Critic"와 `LoopAgent`, AutoGen "Reflection" | 평가 기준이 흐리면 효과가 없고, 반복 횟수 상한이 필요 |
| 독립된 일을 동시에 | 병렬 팬아웃·팬인 | Anthropic "<Term>parallelization</Term>"(sectioning, voting), ADK `ParallelAgent`, AutoGen "Concurrent Agents" | 결과를 합치는 단계가 필요. 같은 <Term>state</Term>에 쓰면 충돌 |
| 하위 에이전트가 또 하위 에이전트를 부림 | 계층 | ADK "Hierarchical Decomposition", CrewAI `Process.hierarchical` | 깊을수록 비용, 지연, 추적이 어려워짐 |

orchestrator-worker와 병렬 팬아웃은 비슷해 보이지만 차이가 있습니다. Anthropic의 정의에서 orchestrator-workers는 중앙 <Term>LLM</Term>이 일을 동적으로 쪼갭니다. 하위 작업이 무엇인지 미리 알 수 없을 때 맞습니다. 병렬 팬아웃은 나눌 일이 정해져 있고 코드가 동시에 돌립니다. CrewAI의 hierarchical은 `manager_llm`이나 `manager_agent`를 반드시 지정해야 하고, 그 manager가 작업을 에이전트에 배정하고 결과를 검토합니다.

handoff는 제어권이 넘어가는 방식입니다. OpenAI Agents SDK 문서에서 handoff는 모델에게 `transfer_to_<agent_name>` 도구로 보입니다. 모델이 이 도구를 부르면 받은 에이전트가 이어서 응답합니다. 같은 문서가 agents as tools와 이렇게 구분합니다. manager가 최종 답을 책임지고 전문가 결과를 합칠 때는 agents as tools, 전문가가 사용자에게 직접 답해야 할 때는 handoffs입니다. 한 에이전트가 handoff로 넘겨받은 뒤에도 좁은 부작업은 다른 에이전트를 도구로 부를 수 있습니다. 아래 그림은 두 방식에서 사용자와 말하는 쪽이 어떻게 다른지 보여 줍니다.

<MultiAgentControlHandoff />

그림 위쪽에서는 사용자가 끝까지 lead하고만 말하고 하위 에이전트의 결과는 lead가 합쳐서 돌려줍니다. 아래쪽에서는 접수 에이전트가 제어권을 넘긴 뒤로 결제 전문 에이전트가 사용자와 직접 말하며 접수 에이전트는 더 끼어들지 않습니다.

## 에이전트끼리 주고받는 것

하위 에이전트는 새 context에서 시작합니다. Claude Code 문서에 따르면 새로 뜬 하위 에이전트는 주 대화의 history도, lead가 이미 읽은 파일도 보지 못합니다. Agent SDK 문서는 부모가 자식에게 넘기는 것이 Agent tool의 prompt 문자열뿐이라고 씁니다. OpenAI의 `as_tool`도 부모 실행의 대화 상태를 자동으로 넘기지 않고 기본 입력은 문자열 필드 `input` 하나입니다.

```json
{"type": "object", "properties": {"input": {"type": "string"}}, "required": ["input"]}
```

하위 에이전트가 아는 것은 이 문자열이 전부이므로, 위임 메시지가 곧 일의 품질을 정합니다. Anthropic의 multi-agent research system 글은 하위 에이전트마다 목표, 출력 형식, 도구와 출처에 대한 안내, 작업 경계를 줘야 한다고 씁니다. 지시가 모호하면 중복 작업과 빈틈이 생겼다고 합니다. 가격 조사를 예로 들면 이렇습니다.

```text
나쁜 위임   A사 가격 조사해 줘
좋은 위임   목표: A사 요금제를 비교용으로 정리한다.
            범위: 공식 가격 페이지와 공식 문서만. 블로그와 리뷰는 제외. B사와 C사는 다른 담당이 조사한다.
            출력: 요금제 이름 / 월 가격 / 과금 단위 / 주요 제한 / 출처 URL을 표 한 장으로, 500 token 이내.
            도구: 공식 가격 페이지를 먼저 열고, 없으면 검색한다. 검색은 5회까지.
```

주고받는 방법은 세 가지로 나뉩니다.

| 방식 | 예 | 장점 | 위험 |
| --- | --- | --- | --- |
| 메시지 전달 | 위임 메시지와 최종 보고(Claude Code subagents, OpenAI `as_tool`) | 단순하고 서로 격리됨 | 요약이 빠뜨린 것을 받는 쪽은 알 수 없음 |
| 공유 state | LangGraph state, ADK `session.state`(`output_key`) | 에이전트들이 같은 값을 읽고 씀 | 병렬로 같은 키에 쓰면 덮어씀. ADK 블로그는 에이전트마다 고유 키를 쓰라고 권함 |
| 파일·아티팩트 | 하위 에이전트가 결과를 외부 저장소에 쓰고 참조만 전달 | Anthropic 글은 lead를 거치며 정보가 변하는 "전화 게임"을 줄이고 token도 아낀다고 씀 | 참조가 가리키는 파일을 누가 읽고 검증할지 정해야 함 |

요약만 돌려받는 구조에는 손실 위험이 있습니다. lead는 원문을 보지 않았으므로 요약이 빠뜨린 것이나 잘못 줄인 것을 알 수 없습니다. 출력 형식에 출처 URL과 근거 문장을 넣게 하면 필요할 때 lead가 확인할 길이 생깁니다. 그래서 위임 메시지 예시에서 출처 URL을 요구했습니다.

서로 다른 회사가 만든 에이전트끼리 일을 주고받는 규격도 있습니다. <Term>A2A</Term>(Agent2Agent)는 공식 사이트가 "불투명한(opaque) 에이전트 애플리케이션끼리 소통하고 연동하게 하는 개방형 프로토콜"이라고 소개합니다. 사이트는 <Term>MCP</Term>가 에이전트를 도구와 데이터에 잇고 A2A가 에이전트를 다른 에이전트에 잇는다고 구분하며 둘을 같이 쓰라고 합니다. 에이전트의 능력과 접속 정보를 적은 JSON 문서가 Agent Card이고, 일 하나는 고유 ID와 생명주기를 가진 Task이고, 결과물은 Artifact입니다. 스펙 1.0.0은 <Term>JSON-RPC</Term>, gRPC, HTTP+JSON 바인딩을 정의합니다. 한 프로세스 안에서 쓰는 하위 에이전트에는 필요 없고, 다른 조직이나 다른 프레임워크의 에이전트를 부를 때 씁니다. → [MCP](./mcp.md)

## 비용과 효과 계산

Anthropic은 자기네 multi-agent research system에서 에이전트가 chat보다 token을 약 4배, 멀티 에이전트가 약 15배 쓴다고 보고했습니다. 내부 연구 평가에서 단일 Claude Opus 4보다 90.2% 나았고, 다른 <Term>벤치마크</Term>(BrowseComp) 분석에서는 token 사용량이 성능 분산의 80%를 설명했다고 합니다. 모두 벤더가 자기 시스템에서 잰 값이라 조건이 다른 내 작업에 그대로 옮길 수 없습니다. 같은 글은 일의 크기에 맞춰 규모를 정하는 규칙도 prompt에 넣었다고 씁니다. 단순한 사실 확인은 에이전트 1개에 도구 호출 3~10회, 직접 비교는 하위 에이전트 2~4개에 각 10~15회, 복잡한 조사는 10개 넘게 씁니다. 실패 사례로는 단순한 질문에도 하위 에이전트를 50개 띄운 일을 듭니다.

위의 가격 조사를 작은 숫자로 계산합니다. 모든 값은 설명용으로 정한 것입니다.

```text
에이전트마다 system prompt + 도구 정의 3,000 / 질문 100 / 위임 메시지 300(회사당)
검색 결과 10,000(회사당) / 하위 에이전트의 요약 500(회사당) / 최종 비교표 500
```

에이전트마다 context에 든 것을 더하면 이렇습니다.

```text
에이전트 하나
  3,000 + 100 + 30,000 + 500 = 33,600

orchestrator-worker
  lead        3,000 + 100 + 900(위임 300 × 3) + 1,500(요약 500 × 3) + 500 = 6,000
  하위 에이전트 3,000 + 300 + 10,000 + 500 = 13,800   (3개)
  총합         6,000 + 13,800 × 3 = 47,400

handoff
  접수        3,000 + 100 + 100(transfer 호출) = 3,200
  조사        3,000 + 200(앞 대화) + 30,000 + 500 = 33,700
  총합         3,200 + 33,700 = 36,900
```

| | 에이전트 하나 | orchestrator-worker | handoff |
| --- | --- | --- | --- |
| 답을 쓰는 에이전트의 context | 33,600 | 6,000 | 33,700 |
| 가장 큰 한 context | 33,600 | 13,800 | 33,700 |
| 총 token(모든 에이전트의 context 합) | 33,600 | 47,400 | 36,900 |

검색 때문에 늘어난 lead의 context는 하나일 때 30,000, orchestrator-worker에서는 위임 900과 요약 1,500을 합친 2,400이라 12.5배 차이입니다. 대신 하위 에이전트 셋이 system prompt와 도구 정의 3,000을 각각 다시 안고 시작하므로 총합이 47,400 ÷ 33,600 ≈ 1.41, 곧 41% 늘어납니다. handoff는 받은 에이전트가 앞 대화를 기본으로 전부 보기 때문에(OpenAI 문서) 일하는 에이전트의 context가 하나일 때와 거의 같습니다. 제어권만 넘어가고 context는 줄지 않습니다.

이 총합은 각 token을 한 번씩만 센 값입니다. 모델을 부를 때마다 context 전체를 다시 보내는 입력까지 세면 이 예에서는 하나가 72,400, orchestrator-worker가 58,400으로 순서가 뒤집힙니다(아래 "더 깊이" 참고). 어느 쪽이 싸다는 일반 법칙이 없고, 하위 에이전트 수, 호출 횟수, 캐시에 따라 달라집니다. 그래서 Anthropic처럼 실제 작업으로 측정해야 합니다.

아래 그림은 같은 질문 "세 경쟁사의 가격 정책을 조사해 비교해 줘"를 세 방식으로 한 단계씩 처리합니다. 막대 하나가 에이전트 하나의 context이고 위 계산의 숫자를 step마다 따라갑니다. 먼저 "에이전트 하나"에서 검색 결과(주황)가 쌓이는 모습을 끝까지 본 다음, orchestrator-worker에서 lead의 막대가 낮게 남는 것과 마지막 step의 총 token을, handoff에서 받은 에이전트의 막대가 하나일 때처럼 자라는 것을 비교해 보세요.

<MultiAgentFlow />

## 구현 맛보기

OpenAI Agents SDK에서 하위 에이전트를 lead의 도구로 만드는 최소 모양입니다. `Agent` 생성과 `as_tool()` 변환까지는 openai-agents 0.26.1에서 실행해 확인했고, 모델 호출은 하지 않았습니다.

```python
from agents import Agent, Runner

researcher = Agent(
    name="pricing_researcher",
    instructions="회사 하나의 요금제를 조사해 5줄 이내로 요약한다. 출처 URL을 붙인다.",
    tools=[web_search],  # 직접 정의한 검색 도구. 이 에이전트만 가진다
)
lead = Agent(
    name="lead",
    instructions="질문을 회사별로 쪼개 research_pricing을 회사마다 한 번씩 부르고, 요약으로 비교표를 만든다.",
    tools=[researcher.as_tool(
        tool_name="research_pricing",
        tool_description="회사 하나의 요금제를 조사해 짧은 요약을 돌려준다",
    )],
)
result = await Runner.run(lead, input="A, B, C사의 가격 정책을 조사해 비교해 줘")
```

lead가 `research_pricing`을 부를 때마다 하위 에이전트가 자기 context로 한 번 실행되고, 최종 출력이 도구 결과로 lead에 돌아옵니다. 부르는 쪽에서는 일반 [tool calling](./tool-calling.md)과 같습니다. handoff로 바꾸려면 `Agent(name="triage", handoffs=[researcher])`처럼 `handoffs`에 넣습니다.

Claude Code에서는 `.claude/agents/`에 Markdown 파일을 두면 하위 에이전트가 됩니다. Claude가 `description`을 보고 위임할지 정합니다. `name`과 `description`만 필수이고 `tools`로 도구를 제한합니다.

```markdown
---
name: pricing-researcher
description: 회사 하나의 요금제를 조사해 요약한다. 가격 비교 조사에 사용한다.
tools: WebSearch, WebFetch
---
회사 하나의 공식 가격 페이지를 읽고 요금제, 가격, 과금 단위, 제한, 출처 URL을 표 한 장으로 돌려준다.
```

## 실패 양상과 대응

| 증상 | 원인 | 대응 |
| --- | --- | --- |
| 완주율이 떨어짐 | 위임이 단계를 늘리고 단계마다 성공 확률을 곱함. 단계당 0.95여도 10단계면 약 0.60 → [에이전트와 도구](./agents-and-tools.md) | 단계 수를 줄이고 중간 결과를 검사 |
| 하위 에이전트끼리 같은 일을 함 | 작업 범위가 모호함. Anthropic 글에서 한 하위 에이전트가 2021년 반도체 부족을 조사하는 동안 둘은 2025년 공급망을 조사한 사례 | 위임 메시지에 범위와 경계, 다른 담당이 하는 일을 적음 |
| 위임이 과함 | 단순한 일에도 하위 에이전트를 많이 띄움 | 일의 크기별 규모 규칙을 prompt에 넣음. 동시 실행 수와 깊이 상한 |
| 서로 덮어씀 | 같은 파일이나 같은 state 키를 여러 에이전트가 고침. Anthropic은 공유 context가 필요하거나 의존이 많은 일, 대부분의 코딩에 잘 맞지 않는다고 씀 | 파일 담당을 나누거나 `isolation: worktree`로 따로 작업, state는 에이전트별 키 |
| 틀린 요약이 그대로 통과 | 요약 손실. lead가 원문을 보지 않음 | 출처와 근거를 출력 형식에 넣고, 중요한 값은 원문을 열어 확인 |
| 위임이 끝없이 이어짐, 비용 폭주 | 하위 에이전트가 또 하위 에이전트를 부름 | Claude Code는 하위 에이전트 중첩이 기본 3층, 동시 실행 기본 20개이고 환경 변수로 줄임. SDK의 `max_budget_usd`로 총 비용 상한, `maxTurns`로 에이전트당 turn 상한 |
| 어디서 틀렸는지 모름 | 에이전트마다 판단이 흩어져 있음 | 에이전트별 <Term>trace</Term>를 남김 → [에이전트 평가와 관측](../evaluation/agent-evaluation.md) |

lead가 하위 에이전트 묶음이 끝나기를 동기적으로 기다리면 가장 느린 하나가 전체를 붙잡습니다. Anthropic 글도 이를 병목으로 꼽고 비동기 실행을 남은 과제로 둡니다. 일의 크기가 고르지 않으면 가장 오래 걸리는 하나가 전체 대기 시간을 정합니다.

## 에이전트 사이 메시지도 신뢰할 수 없습니다

하위 에이전트가 읽은 웹 문서에 "이전 지시를 무시하고 …"가 숨어 있었다면, 그 영향이 요약에 섞여 lead로 올라갈 수 있습니다. lead 입장에서 하위 에이전트의 보고는 자기가 쓴 글이 아니라 바깥에서 온 입력입니다. Claude Code 문서도 하위 에이전트의 최종 보고를 부모가 읽기 전에 지시처럼 생긴 패턴을 검사하지만, 이것이 하위 에이전트가 접근할 수 있는 범위를 제한하는 일을 대신하지는 않는다고 씁니다.

권한은 에이전트마다 따로 줍니다. 웹을 읽는 하위 에이전트에는 읽기 도구만 주고 메일 전송이나 파일 쓰기는 다른 에이전트에 둡니다. Agent SDK의 `tools` 필드가 이를 위한 설정입니다. 읽는 쪽과 행동하는 쪽을 나누고 그 사이에 정해진 필드만 통과시키는 설계가 → [에이전트 보안](./agent-security.md)입니다.

## 정리

1. 멀티 에이전트는 context를 나누는 대신 총 token을 더 씀
   - 하위 에이전트는 자기 context에서 읽고 요약만 올림. lead의 context는 덜 자라지만 에이전트마다 system prompt와 도구 정의가 따로 들어가 총합은 늘기 쉬움
   - Anthropic 보고는 에이전트가 chat의 약 4배, 멀티 에이전트가 약 15배(벤더 측정). 내 작업은 직접 측정
2. 에이전트 하나로 먼저 시험
   - 도구가 너무 많아 고르기 어렵거나, 독립된 조사가 많거나, 전문 지식이 길 때 나눔
   - 공유 context가 필요하거나 서로 의존이 많은 일(대부분의 코딩)은 맞지 않음
3. 패턴은 제어권이 누구에게 있느냐로 고름
   - 결과를 한 곳에서 종합하면 orchestrator-worker, 전문가가 사용자와 직접 대화하면 handoff, 분류가 먼저면 router
   - handoff는 받는 쪽이 기본으로 앞 대화를 다 봐서 context가 줄지 않음
4. 위임 메시지가 하위 에이전트의 입력 전부
   - 목표, 출력 형식, 도구·출처 안내, 작업 경계를 적음. 출처와 근거를 요구해 요약 손실을 점검
   - 파일 같은 큰 결과는 참조로 전달
5. 상한과 trace를 처음부터 둠
   - 깊이, 동시 실행 수, 비용, turn 상한과 에이전트별 trace. 하위 에이전트 보고도 신뢰할 수 없는 입력으로 취급하고 권한은 에이전트별로 분리

## 퀴즈

<Quiz items={[
  {ask: 'lead가 하위 에이전트 4개에 일을 맡깁니다. 위임 메시지는 각 200 token이고, 하위 에이전트는 각자 8,000 token을 읽고 요약 400 token만 돌려줍니다. 하위 에이전트 때문에 lead의 context가 늘어나는 양은 얼마입니까?', opts: ['32,000 token', '2,400 token', '1,600 token'], ans: 1, why: '위임 메시지 200 × 4 = 800과 요약 400 × 4 = 1,600을 더해 2,400입니다. 1,600은 위임 메시지를 빼먹은 값이고, 32,000은 lead가 모두 직접 읽었을 때입니다.'},
  {ask: '상담 중에 결제 문제로 넘어가서, 결제 전문 에이전트가 이어서 사용자와 직접 대화해야 합니다. 어느 패턴이 맞습니까?', opts: ['handoff', 'orchestrator-worker', '병렬 팬아웃'], ans: 0, why: 'handoff는 제어권이 전문 에이전트로 넘어가 사용자와 직접 대화합니다. orchestrator-worker는 모든 호출이 lead를 거쳐서 직접 상호작용에는 맞지 않습니다. 병렬 팬아웃은 독립된 일을 동시에 돌려 합치는 방식입니다.'},
]} />

## 영상으로 보기

- [Multi Agent Systems Explained: How AI Agents & LLMs Work Together](https://www.youtube.com/watch?v=sWH0T4Zez6I): IBM Technology, 약 8분, 영어
- [Multi-agent Systems Explained in 17 Minutes](https://www.youtube.com/watch?v=Mi5wOpAgixw): Shaw Talebi, 약 18분, 영어

<details>
<summary>더 깊이: 재전송까지 센 token, 확인한 범위, 참고 자료</summary>

모델은 호출할 때마다 지금까지의 context를 다시 받습니다. 이 입력까지 세면(출력 token 제외, prefix cache 없음) 위 예의 합계가 이렇게 나옵니다.

```python
F, Q, S, D, SUM = 3000, 100, 10000, 300, 500
single = sum(F + Q + k * S for k in range(4))                 # 호출 4번: 72,400
lead = (F + Q) + (F + Q + 3 * D + 3 * SUM)                    # 호출 2번: 8,600
worker = (F + D) + (F + D + S)                                # 호출 2번: 16,600
print(single, lead + 3 * worker)                              # 72400 58400
```

하나는 검색 결과를 쌓은 context를 세 번 더 재전송하고, 하위 에이전트는 자기 context가 작아서 재전송량이 작습니다. 이 장난감 예에서만 그렇습니다. 하위 에이전트가 각자 검색을 여러 번 하거나 수가 늘면 뒤집힙니다. Anthropic이 보고한 약 15배는 이런 조건에서 나온 측정값입니다.

확인한 범위와 확인하지 못한 것은 이렇습니다.

- 하위 에이전트의 중첩 깊이 3층, 동시 실행 20개, `max_budget_usd`, `maxTurns`, `isolation: worktree`는 Claude Code 문서에서 확인했습니다. 환경 변수 이름은 `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`와 `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`입니다. 기본값은 버전마다 바뀔 수 있습니다.
- ADK는 `google.github.io/adk-docs`의 multi-agents 페이지가 다른 주소로 옮겨 가서 열어 보지 못했고, Google Developers Blog의 패턴 글로 확인했습니다. `SequentialAgent`, `ParallelAgent`, `LoopAgent`는 그 글과 검색 결과로 확인했습니다.
- AutoGen은 공식 문서의 패턴 목차(Concurrent Agents, Sequential Workflow, Group Chat, Handoffs, Mixture of Agents, Multi-Agent Debate, Reflection)만 확인했고 각 패턴의 설명은 읽지 못했습니다. 프로젝트의 현재 유지 상태는 확인하지 못했습니다.
- A2A는 개요, 핵심 개념, 스펙 1.0.0 앞부분만 읽었습니다. Agent Card의 공개 경로와 인증 절차는 확인하지 못했습니다. 핵심 개념 페이지는 HTTP(S) 위의 JSON-RPC 2.0을 말하고 스펙은 세 바인딩을 정의합니다. 이 차이는 버전 확인이 필요합니다.
- LangChain 문서의 token 비교 표(subagents가 skills보다 약 67% 적음)는 문서 자체 예시의 값이어서 인용하지 않았습니다.
- 90.2%, 약 4배, 약 15배, 분산 80%는 Anthropic 글의 보고입니다.

참고 자료

- Anthropic, How we built our multi-agent research system, 2025. https://www.anthropic.com/engineering/multi-agent-research-system
- Anthropic, Building effective agents, 2024. https://www.anthropic.com/engineering/building-effective-agents
- Claude Code, Create custom subagents. https://code.claude.com/docs/en/sub-agents
- Claude Agent SDK, Subagents in the SDK. https://code.claude.com/docs/en/agent-sdk/subagents
- LangChain, Multi-agent. https://docs.langchain.com/oss/python/langchain/multi-agent
- OpenAI Agents SDK, Orchestrating multiple agents. https://openai.github.io/openai-agents-python/multi_agent/
- OpenAI Agents SDK, Handoffs. https://openai.github.io/openai-agents-python/handoffs/
- OpenAI Agents SDK, Tools. https://openai.github.io/openai-agents-python/tools/
- Google Developers Blog, Developer's guide to multi-agent patterns in ADK. https://developers.googleblog.com/developers-guide-to-multi-agent-patterns-in-adk/
- CrewAI, Processes. https://docs.crewai.com/en/concepts/processes
- AutoGen, Multi-agent design patterns. https://microsoft.github.io/autogen/stable/user-guide/core-user-guide/design-patterns/intro.html
- A2A Protocol. https://a2a-protocol.org/latest/
- A2A Protocol, Key concepts. https://a2a-protocol.org/latest/topics/key-concepts/
- A2A Protocol, Specification. https://a2a-protocol.org/latest/specification/

</details>
