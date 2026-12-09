---
title: 에이전트 (agent)
sidebar_position: 0
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

에이전트는 [LLM](../nlp/llm.md)이 도구를 호출하고 그 결과를 읽으며 다음 행동을 정하는 반복입니다. 이 섹션은 그 반복을 만들고 운영할 때 생기는 문제를 모았습니다. 모델 자체(추론 모델, 비용)는 [추론·서빙](../inference/index.md)과 [추론 모델](../inference/reasoning-models.md)에, 만든 에이전트를 재는 방법은 [평가](../evaluation/index.md)에 있습니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 도구를 붙이고 루프를 어떻게 돌리는지 모르겠다 | [에이전트 루프](./agents-and-tools.md) |
| 긴 작업에서 <Term>context</Term>가 차서 비용이 늘고 답이 흐려진다 | [컨텍스트 엔지니어링](./context-engineering.md) |
| 모델이 도구를 어떻게 부르는지, 도구 정의를 어떻게 써야 하는지 모르겠다 | [도구 호출](./tool-calling.md) |
| <Term>MCP</Term>(도구를 붙이는 표준 규격)가 무엇이고 서버를 붙여도 되는지 모르겠다 | [MCP](./mcp.md) |
| tool call 인자나 JSON이 가끔 깨져서 파서가 죽는다 | [구조화 출력](./structured-output.md) |
| 분기, 재시도, 사람 승인, 중단 후 재개가 필요하다 | [에이전트 워크플로](./agent-workflows.md) |
| 에이전트를 여러 개로 나누는 게 맞는지, 나누면 비용이 얼마나 느는지 궁금하다 | [멀티 에이전트](./multi-agent.md) |
| 에이전트가 읽은 글 속 지시를 따라가 버릴까 걱정된다 | [에이전트 보안](./agent-security.md) |
| 메모리, 캐시, 파서, 관측 같은 주변 부품을 한눈에 보고 싶다 | [에이전트 스택](./agent-stack.md) |
| 에이전트가 잘 되는지 재고 싶다 | [에이전트 평가](../evaluation/agent-evaluation.md) |

## 읽는 순서

1. [에이전트 루프](./agents-and-tools.md): 도구 호출을 반복하는 루프
2. [컨텍스트 엔지니어링](./context-engineering.md): context에 무엇을 넣고 뺄지 설계하는 법
3. [도구 호출](./tool-calling.md): 호출 규격, 도구 정의, 오류를 돌려주는 법
4. [MCP](./mcp.md): 도구를 표준 규격으로 붙이는 구조와 보안
5. [구조화 출력](./structured-output.md): 호출 인자가 깨지지 않게 하는 기본 장치
6. [에이전트 워크플로](./agent-workflows.md): 루프를 상태 그래프로 설계하는 법(<Term>LangGraph</Term>)
7. [멀티 에이전트](./multi-agent.md): 역할을 나누는 패턴과 그 비용
8. [에이전트 보안](./agent-security.md): <Term>prompt injection</Term>(읽는 글에 숨은 지시)과 권한·승인 구조
9. [에이전트 스택](./agent-stack.md): 나머지 부품의 전체 지도

처음이면 1번과 9번을 먼저 읽어 전체 모양을 잡고, 만들면서 2번부터 8번을 찾아 읽어도 됩니다.
