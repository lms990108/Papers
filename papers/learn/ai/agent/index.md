---
title: 에이전트 (agent)
sidebar_position: 0
---

에이전트는 [LLM](../nlp/llm.md)이 도구를 호출하고 그 결과를 읽으며 다음 행동을 정하는 반복입니다. 이 섹션은 그 반복을 만들고 운영할 때 마주치는 문제를 모았습니다. 모델 자체(추론 모델, 비용)는 [추론·서빙](../inference/index.md)과 [추론 모델](../trends/reasoning-models.md)에, 만든 에이전트를 재는 방법은 [평가](../evaluation/index.md)에 있습니다.

## 어떤 문제를 만났나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 도구를 붙이고 루프를 어떻게 돌리는지, MCP(도구를 붙이는 표준 규격)가 무엇인지 모르겠다 | [에이전트와 도구](./agents-and-tools.md) |
| tool call 인자나 JSON이 가끔 깨져서 파서가 죽는다 | [구조화 출력](./structured-output.md) |
| 분기, 재시도, 사람 승인, 중단 후 재개가 필요하다 | [에이전트 워크플로](./agent-workflows.md) |
| 에이전트가 읽은 글 속 지시를 따라가 버릴까 걱정된다 | [에이전트 보안](./agent-security.md) |
| 메모리, 캐시, 파서, 관측 같은 주변 부품을 한눈에 보고 싶다 | [에이전트 스택](./agent-stack.md) |
| 에이전트가 잘 되는지 재고 싶다 | [에이전트 평가](../evaluation/agent-evaluation.md) |

## 읽는 순서

1. [에이전트와 도구](./agents-and-tools.md): 루프와 도구 호출, MCP, context engineering(context에 무엇을 넣을지 설계)
2. [구조화 출력](./structured-output.md): 호출 인자가 깨지지 않게 하는 기본 장치
3. [에이전트 워크플로](./agent-workflows.md): 루프를 상태 그래프로 설계하는 법(LangGraph)
4. [에이전트 보안](./agent-security.md): prompt injection(읽는 글에 숨은 지시)과 권한·승인 구조
5. [에이전트 스택](./agent-stack.md): 나머지 부품의 전체 지도

처음이면 1번과 5번을 먼저 읽어 전체 모양을 잡고, 만들면서 2번, 3번, 4번을 찾아 읽어도 됩니다.
