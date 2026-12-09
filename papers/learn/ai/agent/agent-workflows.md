---
title: 에이전트 워크플로와 LangGraph (state graph, checkpoint, multi-agent)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import StateGraphAnim from '@site/src/components/viz/agent/StateGraphAnim';
import WorkflowsLoopVsGraph from '@site/src/components/viz/agent/WorkflowsLoopVsGraph';
import WorkflowsReplayFork from '@site/src/components/viz/agent/WorkflowsReplayFork';
import Term from '@site/src/components/Term';

LangGraph는 <Term>에이전트</Term>의 실행 흐름을 상태(<Term>state</Term>)와 노드(<Term>node</Term>), 노드 사이의 간선(<Term>edge</Term>)으로 짜는 오픈소스 라이브러리입니다. 여기서 그래프는 "다음에 어느 함수를 실행할까"를 나타내는 실행 흐름입니다. 개체와 관계를 저장하는 [지식 그래프](../rag/graph/knowledge-graph.md)와는 관계가 없습니다. 2026년 11월 기준 정리이고 직접 설치해 확인한 버전은 langgraph 1.2.24입니다. API 이름은 버전마다 바뀌므로 쓰기 전에 공식 문서를 확인하세요.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **사람 승인이 낀 작업**: 환불, 삭제, 외부 전송 앞에서 멈췄다가 승인이 오면 이어 가야 합니다. → [에이전트 보안](./agent-security.md)
- **오래 걸리는 작업**: 중간에 서버가 내려가거나 외부 API가 실패해도 처음부터 다시 하지 않아야 합니다.
- **분기와 재시도가 많은 작업**: 분류 결과에 따라 경로가 갈리고, 실패하면 다시 시도하고, 검수를 통과해야 끝납니다.
- **여러 에이전트의 협업**: 역할별로 에이전트를 나눠 두고 서로 일을 넘깁니다.

## 배경

먼저 용어를 가릅니다. Anthropic의 "Building effective agents"는 둘을 이렇게 나눕니다. 워크플로(<Term>workflow</Term>)는 <Term>LLM</Term>과 도구를 미리 정해 둔 코드 경로로 엮은 시스템이고, 에이전트(agent)는 LLM이 스스로 자기 진행 방식과 도구 사용을 정하는 시스템입니다. [에이전트 루프](./agents-and-tools.md)에서 본 루프가 에이전트이고, 경로를 코드가 정하는 쪽이 워크플로입니다. 같은 글은 워크플로의 대표 패턴 다섯 가지를 듭니다.

| 패턴 | 하는 일 | LangGraph에서 |
| --- | --- | --- |
| <Term>prompt chaining</Term> | 앞 LLM 호출의 출력을 다음 호출이 받아 순서대로 처리 | 노드를 순서대로 잇는 edge |
| <Term>routing</Term> | 입력을 분류해 전문화된 다음 작업으로 보냄 | conditional edge |
| <Term>parallelization</Term> | 여러 호출을 동시에 돌리고 코드로 결과를 합침(나누기 또는 투표) | 한 노드에서 나가는 edge가 여럿이면 다음 단계에서 병렬 실행 |
| <Term k="orchestrator-worker">orchestrator-workers</Term> | 중앙 LLM이 일을 쪼개 worker LLM에 맡기고 결과를 종합 | `Send`(항목마다 같은 노드를 한 번씩 돌림. 아래 "더 깊이" 참고) |
| <Term>evaluator-optimizer</Term> | 한 LLM이 만들고 다른 LLM이 평가해 피드백을 주는 반복 | 평가 결과로 앞 노드로 되돌아가는 loop |

같은 글은 복잡도를 결과가 눈에 띄게 좋아질 때만 늘리라고 권합니다. 그래서 LangGraph가 필요한 순간은 호출 한 번으로 안 되는 데다 단계가 늘어 코드로 관리하기 어려워진 뒤입니다.

## 문제점

장면을 하나 봅니다. 환불 에이전트를 while 루프 하나로 짰습니다. 모델이 도구를 고르고, 코드가 실행하고, 결과를 `messages` 리스트에 붙입니다. 처음에는 짧고 잘 돌아갑니다. 요구가 붙으면 이렇게 됩니다.

```text
요구                       while 루프에서 생기는 일
분류 결과로 경로 분기       if/elif가 루프 안에 중첩됨
결제 API 실패 시 재시도     try/except와 재시도 횟수 변수가 루프 안에 섞임
3만 원 넘으면 사람 승인     승인을 기다리는 동안 messages가 프로세스 메모리에만 있음
승인 대기 중 서버 재배포    지역 변수가 사라져 처음부터 다시 해야 함
```

마지막 두 줄을 그림으로 따라가 봅니다. 3만 원이 넘어 사람의 승인을 기다리는 중에 서버를 새 버전으로 재배포한 장면입니다. 그림 아래쪽에는 처음 보는 말이 셋 나옵니다. 노드는 단계 하나를 맡은 함수이고 state는 지금까지 쌓인 값(금액, 실행 기록 같은 것)이며 <Term k="checkpoint (그래프 상태)">checkpoint</Term>는 노드가 끝날 때마다 그 state를 저장해 둔 기록입니다.

<WorkflowsLoopVsGraph />

그림 위쪽처럼 "지금 어느 단계이고 지금까지 무엇이 쌓였는가"가 지역 변수와 호출 스택에 흩어져 있는 것이 문제입니다. 둘 다 프로세스 메모리에만 있어서 프로세스가 끝나면 함께 사라집니다. 밖에서 저장하거나 재개하려면 그 둘을 직접 꺼내 저장하는 코드를 따로 써야 합니다. 그래프 방식은 이 둘을 구조로 만듭니다. 그림 아래쪽처럼 단계를 노드로, 지금까지 쌓인 것을 state로 이름 붙여 두면, 프레임워크가 노드가 끝날 때마다 state를 저장할 수 있습니다. 새 프로세스는 저장된 곳에서 이어 가면 됩니다.

## 동작 방식

### 가장 작은 그래프

LangGraph 공식 문서의 개념 정의를 먼저 봅니다.

- **state**: 노드들이 같이 읽고 갱신하는 공유 데이터입니다. 키마다 갱신 방식을 정할 수 있고, 정하지 않으면 새 값이 옛 값을 덮어씁니다.
- **reducer**: 키 하나에 갱신분을 합치는 함수입니다. 현재 값과 노드가 돌려준 값을 받아 합친 값을 냅니다. 리스트에 `operator.add`를 걸면 이어 붙입니다.
- **node**: state를 받아 바꿀 부분만 dict로 돌려주는 함수입니다.
- **edge**: 다음에 실행할 노드를 정합니다. conditional edge는 함수가 state를 보고 다음 노드 이름을 고릅니다.
- **compile**: 그래프를 실행 가능하게 만듭니다. 실행 전에 반드시 호출합니다.

고객 문의를 분류해 환불이면 처리하고, 처리가 한 번 실패하면 다시 시도하는 그래프입니다. 모델 호출은 가짜 함수로 바꿨습니다.

```python
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END

class S(TypedDict):
    text: str
    kind: str
    ok: bool
    log: Annotated[list[str], operator.add]  # 덮어쓰지 않고 이어 붙임

def classify(s): return {"kind": "refund" if "환불" in s["text"] else "faq", "log": ["classify"]}
def faq(s):      return {"ok": True, "log": ["faq"]}
def refund(s):   return {"ok": "refund" in s["log"], "log": ["refund"]}  # 첫 호출은 실패

g = StateGraph(S)
g.add_node(classify); g.add_node(faq); g.add_node(refund)
g.add_edge(START, "classify")
g.add_conditional_edges("classify", lambda s: s["kind"], {"refund": "refund", "faq": "faq"})
g.add_conditional_edges("refund", lambda s: END if s["ok"] else "refund")
g.add_edge("faq", END)
app = g.compile()
print(app.invoke({"text": "환불해 주세요", "log": []})["log"])
print(app.invoke({"text": "배송 언제 와요?", "log": []})["log"])
```

실행하면 이렇게 나옵니다.

```text
['classify', 'refund', 'refund']
['classify', 'faq']
```

환불 문의는 `refund`가 두 번 돌았습니다. `refund` 노드는 `log`에 이미 "refund"가 있을 때만 성공하게 만들어서 첫 호출은 `ok`가 False입니다. 그래서 `refund`에 걸린 conditional edge가 같은 노드로 되돌려 보냈습니다. `add_conditional_edges`의 세 번째 인자(dict)는 함수가 돌려준 값을 노드 이름으로 바꾸는 표입니다. 두 번째에 성공해 끝났습니다. 모양은 아래와 같습니다. `log`에 reducer가 걸려 있어서 노드가 `["refund"]`만 돌려줘도 앞 기록이 지워지지 않고 이어 붙었습니다. 노드는 바뀐 부분만 돌려주면 됩니다.

```text
START → classify ─┬─ kind=refund → refund ─┬─ ok → END
                  │                  ↑      └─ 실패 ─┘(refund로 되돌아감)
                  └─ kind=faq    → faq → END
```

노드 안의 가짜 분류를 실제 모델 호출로 바꾸면 이 모양이 routing 패턴입니다. 분류 결과를 <Term>enum</Term>(미리 정한 값 중 하나)으로 받으면 분기가 깨지지 않습니다. → [구조화 출력](./structured-output.md)

### 체크포인트: 멈췄다 이어 가기

노드가 끝날 때마다 state를 저장하는 것이 checkpoint이고 저장하는 쪽이 <Term>checkpointer</Term>입니다. `compile(checkpointer=...)`로 붙이고 호출할 때 `thread_id`를 줍니다. thread는 한 작업(한 대화)의 checkpoint들을 묶는 이름입니다. 같은 `thread_id`로 다시 부르면 저장된 상태에서 이어집니다.

사람 승인은 노드 안의 `interrupt()`로 만듭니다. 그래프는 `prepare → approve → pay` 세 노드로 짰고, `approve`가 아래와 같습니다. 실행 결과도 직접 확인했습니다.

```python
def approve(s):
    ans = interrupt({"question": f"{s['amount']}원 환불 승인?"})  # 여기서 멈춤
    return {"approved": ans is True}

app = g.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "t-1"}}
app.invoke({"amount": 30000, "log": []}, cfg)  # approve에서 멈추고 결과에 '__interrupt__'가 담김
app.get_state(cfg).next                        # ('approve',)  다음에 실행할 노드
app.invoke(Command(resume=True), cfg)          # 같은 thread_id로 재개. interrupt()가 True를 돌려줌
```

첫 호출은 `prepare`를 실행하고 `approve`에서 멈춥니다. 질문은 결과의 `__interrupt__`에 담겨 나옵니다. 재개하면 `pay`까지 돌고 `log`가 `['prepare', 'approve', 'pay']`가 됩니다. 이때 눈여겨볼 것은 `prepare`가 다시 돌지 않았고 `approve`는 처음부터 다시 돌았다는 점입니다. 공식 문서도 재개하면 노드가 `interrupt()` 줄이 아니라 노드의 처음부터 다시 실행된다고 설명합니다. 그래서 `interrupt()` 앞에 결제 호출 같은 부작용을 두면 두 번 일어납니다. 부작용은 `interrupt()` 뒤로 옮기거나 여러 번 해도 안전하게 만듭니다.

실패 뒤 재개도 같은 원리입니다. `step1 → step2`에서 `step2`가 예외를 냈을 때 checkpoint가 있으면 `app.get_state(cfg).next`가 `('step2',)`로 남습니다. 원인을 고치고 `app.invoke(None, cfg)`를 부르면 `step1`은 건너뛰고 `step2`부터 다시 돕니다. 일시적인 오류라면 노드에 `retry_policy=RetryPolicy(max_attempts=3)`를 줘서 노드 안에서 자동 재시도하게 할 수 있습니다. 공식 문서의 오류 처리 안내는 일시 오류는 retry policy, 모델이 고칠 수 있는 오류는 state에 적고 되돌려 보내기, 사람이 고칠 수 있는 오류는 `interrupt()`, 예상 못 한 오류(버그)는 그대로 실패시키기로 나눕니다.

checkpoint가 쌓여 있으면 과거 시점으로 돌아가 다시 실행할 수도 있습니다. 공식 문서는 두 가지를 구분합니다.

| 방식 | 호출 | 하는 일 |
| --- | --- | --- |
| <Term>replay</Term> | `app.invoke(None, 과거_checkpoint_config)` | 그 시점 뒤의 노드를 다시 실행. 앞 노드는 저장된 결과를 씀. LLM을 부르는 노드는 다시 부르므로 결과가 달라질 수 있음 |
| <Term>fork</Term> | `app.update_state(과거_checkpoint_config, 새 값)` 후 `invoke(None, fork_config)` | 과거 시점에서 값을 바꿔 새 갈래를 만듦 |

checkpoint 목록은 `app.get_state_history(cfg)`로 봅니다. 아래 그림은 위 그래프가 승인까지 받고 끝난 thread에서 `approve` 직전 checkpoint(초록 테두리)로 돌아가 두 방식으로 다시 시작한 모습입니다.

<WorkflowsReplayFork />

문서의 주의대로 `update_state`는 원래 thread를 되감는 기능이 아니고 기록을 새로 갈라 냅니다. 원래 기록은 그대로 남습니다. 이미 끝난 실행의 마지막 checkpoint(그림 맨 위 오른쪽의 `pay` 끝)에서 replay하면 다시 돌 노드가 없어 아무 일도 일어나지 않습니다.

저장소는 공식 문서가 이렇게 안내합니다. `InMemorySaver`는 RAM에 두므로 재시작하면 사라지고 운영에는 맞지 않습니다. `SqliteSaver`는 파일 기반이라 개발용으로 권합니다. 운영에는 PostgreSQL 기반의 `PostgresSaver`를 권합니다. 대화가 길어지면 checkpoint가 쌓여 지연과 저장 비용이 늘 수 있어 정리 정책이 필요하다고도 적습니다.

결과를 기다리지 않고 진행을 받아 보려면 `app.stream(...)`을 씁니다. `stream_mode="updates"`면 노드가 끝날 때마다 `{'prepare': {'log': ['prepare']}}` 같은 갱신분이 나오고, 멈춘 지점에서는 `__interrupt__` 항목이 나옵니다. 문서에는 `values`(매 단계의 전체 state), `messages`(LLM <Term>token</Term>), `custom` 같은 모드도 있습니다.

### 실행 따라가기

아래 그림은 위의 두 예제를 한 걸음씩 재생합니다. 노드가 끝날 때마다 오른쪽 checkpoint 목록이 한 줄씩 늘어납니다. 환불 문의에서 `ok=False` 때문에 `refund`가 한 번 더 도는 루프를 보고 배송 문의로 바꿔 같은 `classify`가 다른 edge를 고르는 모습을 확인해 보세요. 마지막 예에서는 `approve`에서 멈췄다가 재개할 때 어느 노드가 다시 도는지 보세요.

<StateGraphAnim />

## 멀티 에이전트

그래프의 노드를 에이전트로 두면 여러 에이전트가 역할을 나눠 일하는 구조가 됩니다. LangGraph 문서는 이를 <Term k="하위 에이전트">subagents</Term>(주 에이전트가 하위 에이전트를 도구처럼 호출), <Term k="handoff">handoffs</Term>(도구 호출로 제어권 넘기기), <Term k="router (에이전트)">router</Term>(입력을 분류해 전문 에이전트로 보내기), <Term>subgraph</Term>(컴파일한 그래프를 다른 그래프의 노드로 쓰기)로 나눕니다. 에이전트 하나로 되는 일에는 쓰지 않는 편이 낫습니다. 패턴 비교, <Term>context 격리</Term>, token 비용, 실패 양상은 [멀티 에이전트](./multi-agent.md)에서 따로 다룹니다.

## 비용과 관측

노드마다 모델 호출이 있으면 그래프가 커질수록 호출이 쌓입니다. 위 예제에서 노드 실행 한 번이 모델 호출 한 번이고 `refund`의 재시도를 최대 2번 허용한다고 하면, 환불 경로의 최악 호출 수는 이렇게 셉니다.

```text
classify          1번
refund (처음)     1번
refund (재시도)   2번
합계              1 + 1 + 2 = 4번
```

분기와 재시도 상한은 비용 상한이기도 해서 그래프를 짤 때 같이 정합니다. 위 예제의 루프에는 상한이 없었고 이런 재시도 루프는 횟수 상한을 두지 않으면 끝나지 않습니다.

실행 기록은 <Term>trace</Term>로 봅니다. 노드마다 입력, 출력, 걸린 시간, token이 나뉘어 남으면 어느 노드에서 비용이 새고 어디서 실패했는지 보입니다. → [에이전트 평가와 관측](../evaluation/agent-evaluation.md) LangChain 공식 문서는 LangSmith를 LangGraph와 다른 프레임워크에도 쓸 수 있는 trace, 평가, 배포 플랫폼으로 소개합니다.

LangGraph 말고 직접 짠 루프도 선택지입니다. Anthropic은 먼저 LLM API를 직접 쓰고, 프레임워크를 쓴다면 그 밑의 코드를 이해한 채 쓰라고 권합니다. 같은 글이 프레임워크 예로 Claude Agent SDK, Strands Agents SDK, Rivet, Vellum을 듭니다.

## 정리

1. 재개하면 노드는 처음부터 다시 실행됨
   - `interrupt()`나 실패 지점에서 재개하면 그 노드의 앞부분이 다시 돎. 결제나 메일 발송은 `interrupt()` 뒤에 두거나 중복 실행해도 안전하게(<Term k="멱등성">멱등</Term>) 만듦
   - checkpoint는 노드 경계에 생기므로 노드를 크게 합칠수록 실패 때 반복하는 일이 늘어남
2. replay와 fork는 되감기가 아님
   - replay는 과거 시점 뒤의 LLM 호출을 다시 하므로 결과가 달라질 수 있고, <Term>interrupt</Term>도 다시 걸림. fork는 과거 시점에서 새 갈래를 만들 뿐 원래 기록은 그대로 둠
   - `thread_id`가 상태를 찾는 열쇠. 재개는 같은 값으로, 저장소는 운영에서 `InMemorySaver`가 아닌 것으로
3. 그래프를 쓰는 이유는 제어이지 성능이 아님
   - 분기, 재시도, 승인, 재개가 필요해졌을 때 쓰고, 호출 한 번이나 단순 루프로 되면 그쪽이 나음
   - <Term>멀티 에이전트</Term>는 token이 약 15배(Anthropic 보고)라 도구 선택이 흔들리거나 맥락을 나눠야 할 때만. 에이전트 하나로 먼저 시험. → [멀티 에이전트](./multi-agent.md)

## 퀴즈

<Quiz items={[
  {ask: 'approve 노드는 `interrupt()` 앞에서 결제 API를 한 번 호출하고, 뒤에서 승인 결과를 받습니다. 사람이 승인해 `Command(resume=True)`로 재개하면 결제 API는 몇 번 호출됩니까?', opts: ['한 번. 이미 호출한 줄은 건너뛴다', '두 번. 재개하면 노드가 처음부터 다시 실행된다', '재개할 때 앞 노드까지 모두 다시 실행되므로 노드 수만큼이다'], ans: 1, why: '재개하면 노드는 interrupt() 줄이 아니라 노드의 처음부터 다시 실행됩니다. 앞의 prepare 같은 노드는 체크포인트에 결과가 저장돼 있어 다시 돌지 않습니다. 부작용은 interrupt() 뒤에 두거나 멱등으로 만듭니다.'},
  {ask: '`get_state_history`로 approve 직전 체크포인트를 찾아 `invoke(None, 그_체크포인트_config)`를 호출했습니다. 이전 실행에서 이미 승인까지 끝난 thread입니다. 무슨 일이 일어납니까?', opts: ['아무 일도 일어나지 않는다. 이미 끝난 실행이다', 'approve가 다시 실행되고 interrupt가 다시 걸려 새 승인을 기다린다', '원래 thread가 그 시점으로 되감겨 이후 기록이 지워진다'], ans: 1, why: 'replay는 그 시점 뒤의 노드를 다시 실행하고 interrupt도 다시 걸립니다. 최종 체크포인트에서 replay할 때만 아무 일도 없습니다. 원래 기록은 지워지지 않고 새 체크포인트가 이어집니다.'},
]} />

## 영상으로 보기

- [LangGraph Explained for Beginners](https://www.youtube.com/watch?v=cUfLrn3TM3M): KodeKloud, 약 13분, 영어
- [Agentic Framework LangGraph explained in 8 minutes | Beginners Guide](https://www.youtube.com/watch?v=1Q_MDOWaljk): W.W. AI Adventures, 약 8분, 영어

<details>
<summary>더 깊이: 확인한 범위, 바뀔 수 있는 API, 참고 자료</summary>

- 이 문서의 코드는 Python 3.15.2의 새 가상환경에 `pip install langgraph`로 설치한 langgraph 1.2.24(langgraph-checkpoint 4.3.2)에서 실행해 출력을 확인했습니다. 모델 호출은 가짜 함수로 바꿨습니다. 공식 문서의 streaming과 interrupt 페이지에는 `version="v2"`, `stream_events(..., version="v3")` 같은 새 옵션이 나오지만 여기서는 기본 `invoke`와 `stream`만 썼습니다. 어느 쪽이 지금 권장인지는 문서와 설치한 버전을 확인합니다.
- `SqliteSaver`와 `PostgresSaver`는 공식 문서에서 이름과 권장 용도만 확인했고 실제로 실행하지는 않았습니다. 패키지 설치 이름은 문서에서 확인하지 못해 적지 않았습니다.
- `Command(update=..., goto=...)`는 상태 갱신과 다음 노드 선택을 한 번에 하는 방법이고, `Send`는 항목 수가 실행 중에 정해질 때 같은 노드를 항목마다 한 번씩 돌리는 방법입니다. 공식 그래프 API 문서에 나오며 여기서는 실행해 보지 않았습니다.
- 멀티 에이전트의 supervisor와 swarm 구현(별도 라이브러리)은 이 문서에서 공식 문서로 확인하지 못해 다루지 않았습니다. 확인한 것은 위의 subagents, handoffs, router, subgraph입니다.
- 90.2%, 약 4배, 약 15배, 분산 80%는 Anthropic 글이 자기 시스템과 내부 평가로 보고한 값입니다. 내 작업에 그대로 옮겨 말할 수는 없습니다.
- LangGraph 공식 문서는 LangGraph를 "장기 실행 stateful 에이전트를 위한 저수준 orchestration 프레임워크이자 런타임"이라고 소개하고, 상태와 제어 흐름을 명시적으로 다뤄야 할 때 권합니다.

참고 자료

- Anthropic, Building effective agents, 2024. https://www.anthropic.com/engineering/building-effective-agents
- Anthropic, How we built our multi-agent research system, 2025. https://www.anthropic.com/engineering/multi-agent-research-system
- LangChain, LangGraph overview. https://docs.langchain.com/oss/python/langgraph/overview
- LangChain, Graph API. https://docs.langchain.com/oss/python/langgraph/graph-api
- LangChain, Persistence. https://docs.langchain.com/oss/python/langgraph/persistence
- LangChain, Interrupts. https://docs.langchain.com/oss/python/langgraph/interrupts
- LangChain, Time travel. https://docs.langchain.com/oss/python/langgraph/use-time-travel
- LangChain, Streaming. https://docs.langchain.com/oss/python/langgraph/streaming
- LangChain, Thinking in LangGraph. https://docs.langchain.com/oss/python/langgraph/thinking-in-langgraph
- LangChain, Workflows and agents. https://docs.langchain.com/oss/python/langgraph/workflows-agents
- LangChain, Multi-agent. https://docs.langchain.com/oss/python/langchain/multi-agent
- LangChain, Subgraphs. https://docs.langchain.com/oss/python/langgraph/use-subgraphs

</details>
