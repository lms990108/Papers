---
title: 모델 컨텍스트 프로토콜 (MCP)
sidebar_position: 1.6
sidebar_custom_props:
  short: MCP
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import McpFlow from '@site/src/components/viz/agent/McpFlow';
import McpConnectionCount from '@site/src/components/viz/agent/McpConnectionCount';
import Term from '@site/src/components/Term';

MCP(Model Context Protocol)는 <Term>에이전트</Term> 앱이 도구와 데이터 소스에 붙는 방법을 정한 개방형 규격입니다. 2026년 12월 기준 정리이고, 프로토콜 버전은 2026-07-28(최신)과 그 이전 버전(2025-11-25 등)을 구분해서 씁니다.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **MCP 서버 붙이기**: 설정 파일의 `mcpServers`나 `claude mcp add` 같은 명령으로 외부 서버를 연결합니다.
- **서버 만들기**: 사내 API를 MCP 서버로 감싸 여러 앱에서 같은 도구를 재사용합니다.
- **원격 서버와 인증**: SaaS가 내놓은 MCP 주소에 OAuth로 로그인해 연결합니다.
- **도구 정의의 비용과 보안**: 서버를 붙일수록 입력 <Term>token</Term>이 늘고, 도구 설명이 신뢰할 수 없는 입력이 됩니다. → [에이전트 보안](./agent-security.md)

## 한계

사내 메신저 봇, IDE의 코딩 에이전트, 문서 도우미 세 앱이 메일, 캘린더, DB, 티켓 시스템 네 곳의 도구를 쓴다고 합시다. 앱마다 도구마다 연동 코드를 짜면 3 × 4 = 12개입니다. 티켓 시스템 API가 바뀌면 세 앱을 모두 고쳐야 하고, 앱이 하나 늘면 도구 네 개를 다시 붙입니다.

연결 규격을 하나로 통일하면 도구마다 서버를, 앱마다 client를 둡니다. 서버는 도구를 규격에 맞는 모양으로 내놓는 프로그램이고 client는 앱 안에서 그 규격대로 서버에 말을 거는 부분입니다. 그림 위쪽이 앱마다 도구마다 따로 연동할 때이고 아래쪽이 규격 하나를 사이에 둘 때입니다.

<McpConnectionCount />

도구마다 서버를 하나씩 만들고(4개) 앱마다 client를 한 번 구현하면(3개) 3 + 4 = 7개입니다. 곱이 합이 된 것입니다. 새 앱은 client만 만들면 기존 서버를 모두 쓰고 새 도구는 서버만 만들면 기존 앱이 모두 씁니다. 이 규격이 MCP입니다.

## 구조: host, client, server

[tool calling](./tool-calling.md)과 헷갈리기 쉬우니 층을 나눠 봅니다.

```text
모델 ──── tool calling ────  host (AI 앱) ──── MCP ────  도구 서버
     모델 API가 정한 JSON 형식              JSON-RPC, 규격 하나
     (제공자마다 모양이 다름)
```

<Term>tool calling</Term>은 모델이 도구 이름과 인자를 출력하는 규칙이고 MCP는 <Term>host</Term>가 도구 서버를 찾고 호출하는 규칙입니다. 모델은 MCP를 모릅니다. host가 서버에서 받은 도구 정의를 모델 API의 tool 형식으로 바꿔 넣고 모델이 고른 호출을 서버로 전달합니다. MCP는 AI 앱이 <Term>LLM</Term>을 어떻게 쓸지는 정하지 않습니다.

- **host**: 사용자가 쓰는 AI 앱입니다. 서버 연결, 사용자 동의, 모델 호출을 맡습니다.
- **client**: host가 서버마다 하나씩 만드는 부분으로 서버 한 개와 1:1로 연결됩니다.
- **server**: 도구와 데이터를 내놓는 프로그램입니다. 내 컴퓨터의 프로세스일 수도, 원격 서비스일 수도 있습니다.

host가 서버 두 개(로컬 파일 서버, 원격 티켓 서버)를 붙이면 client가 두 개 생깁니다. 스펙은 서버가 대화 전체를 읽거나 다른 서버를 들여다볼 수 없게 하는 것을 설계 원칙으로 둡니다. 대화 기록은 host에 남습니다.

서버가 내놓는 것은 세 가지이고, 누가 호출을 결정하는지가 다릅니다.

| 서버 기능 | 내용 | 호출을 결정하는 쪽 | 예 |
| --- | --- | --- | --- |
| tools | 실행하는 함수 | 모델 | 연차 조회, 티켓 생성 |
| resources | 읽을 데이터 | 앱(client가 붙이고 관리) | 파일 내용, DB 스키마 |
| prompts | 재사용 <Term>prompt</Term> 템플릿 | 사용자 | 슬래시 명령, 메뉴 항목 |

이 페이지는 tools를 중심으로 봅니다. client가 서버에 제공하는 기능은 최신 스펙에서 elicitation(서버가 사용자에게 추가 입력을 요청)만 deprecated가 아닙니다. roots, sampling(서버가 client 쪽 LLM 호출을 요청), 서버의 logging은 2026-07-28에서 deprecated로 바뀌었고, 최소 12개월 유예 뒤 2027-07-28 이후 첫 버전부터 제거될 수 있습니다. 새로 만들 때는 쓰지 않습니다. 대체 방법은 roots는 도구 인자·resource URI·서버 설정, sampling은 서버가 LLM 제공자 API를 직접 호출, logging은 stderr나 OpenTelemetry입니다.

## 통신: JSON-RPC, 전송 방식, 연결 수명

메시지는 <Term>JSON-RPC</Term> 2.0(method와 params를 담은 JSON으로 호출을 보내고 같은 `id`의 JSON으로 결과를 받는 규약)이고 세 종류입니다. 요청(`id` 있음), 같은 `id`를 단 응답, 응답을 기다리지 않는 알림(`id` 없음)입니다. 이 메시지를 실어 나르는 길이 전송 방식입니다.

| 전송 방식 | 동작 | 인증 | 상태 |
| --- | --- | --- | --- |
| <Term>stdio</Term> | host가 서버를 자식 프로세스로 실행하고 stdin/stdout에 한 줄에 메시지 하나를 주고받음 | 환경 변수 | 로컬 서버에 사용 |
| <Term>Streamable HTTP</Term> | 서버의 주소 하나(예: `/mcp`)에 메시지마다 POST. 응답은 JSON 하나 또는 SSE(Server-Sent Events, 응답을 여러 번 나눠 흘려 보내는 HTTP 방식) 스트림 | OAuth | 원격 서버에 사용 |
| HTTP+SSE (2024-11-05) | 옛 원격 방식 | - | deprecated. Streamable HTTP로 옮김 |

stdio 서버는 stdout에 MCP 메시지 말고는 아무것도 쓰면 안 됩니다. `print()` 한 줄이 JSON-RPC 스트림을 깨므로 로그는 stderr로 보냅니다. HTTP 서버는 `Origin` 헤더를 검증하고, 로컬에서 띄우면 `127.0.0.1`에만 바인딩하기를 권장합니다(웹사이트가 로컬 서버를 몰래 부르는 DNS rebinding 방어).

연결 수명 주기는 버전에 따라 다릅니다. 현장에는 두 세대가 함께 있습니다.

| 항목 | 2025-11-25 이전 | 2026-07-28 |
| --- | --- | --- |
| 시작 | `initialize` 요청 → 응답 → `notifications/initialized`가 필수 | 핸드셰이크 없음. 모든 요청의 `_meta`에 버전과 client capability(지원하는 기능 목록)를 실음 |
| 서버 정보 | `initialize` 응답에 들어 있음 | `server/discover`. 서버는 구현해야 하고 client 호출은 선택 |
| HTTP 세션 | `Mcp-Session-Id`로 세션을 쓸 수 있음 | 프로토콜 세션 없음. 상태가 필요하면 도구가 handle(서버가 만든 ID, 예: 장바구니 ID)을 돌려주고 다음 호출의 인자로 받음 |
| 도구 목록 변경 알림 | `initialize`에서 `listChanged`를 알린 서버가 보냄 | client가 `subscriptions/listen`으로 `toolsListChanged`를 요청해야 받음 |

서버는 두 세대를 함께 지원할 수 있고, 두 세대를 모두 아는 client는 먼저 `server/discover`를 보내 보고 실패하면 `initialize`로 물러납니다. 쓰는 SDK와 서버가 어느 세대인지 먼저 확인합니다.

2026-07-28 기준으로 연차 조회 서버의 도구 목록을 받는 메시지입니다. 모든 요청에 `_meta`가 붙는 것이 이전 버전과 가장 다릅니다.

```json
{
  "jsonrpc": "2.0", "id": 3, "method": "tools/list",
  "params": { "_meta": {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientInfo": { "name": "my-host", "version": "1.0.0" },
    "io.modelcontextprotocol/clientCapabilities": {}
  } }
}
{ "jsonrpc": "2.0", "id": 3, "result": {
    "resultType": "complete",
    "tools": [ { "name": "get_leave_balance",
        "description": "사용자의 남은 연차 일수를 조회합니다",
        "inputSchema": { "type": "object",
          "properties": { "user": { "type": "string" } }, "required": ["user"] } } ],
    "ttlMs": 300000, "cacheScope": "public" } }
```

모델이 이 도구를 고르면 host가 `tools/call`을 보냅니다. 응답의 `isError`가 `true`이면 호출은 오갔지만 도구 실행이 실패한 것이고, 이 오류 내용은 모델에게 돌려줘 스스로 고쳐 다시 시도하게 합니다.

```json
{ "jsonrpc": "2.0", "id": 4, "method": "tools/call",
  "params": { "name": "get_leave_balance", "arguments": { "user": "me" }, "_meta": { /* 위와 같음 */ } } }
{ "jsonrpc": "2.0", "id": 4, "result": { "resultType": "complete",
    "content": [ { "type": "text", "text": "{\"remaining\": 7}" } ], "isError": false } }
```

서버에 도구가 추가되면 알림이 옵니다. 알림에는 새 목록이 없고 바뀌었다는 사실만 있어서 client가 `tools/list`를 다시 보냅니다. 알림을 받으려면 먼저 구독 요청을 열어 둡니다.

```json
{ "jsonrpc": "2.0", "id": 2, "method": "subscriptions/listen",
  "params": { "_meta": { /* 위와 같음 */ }, "notifications": { "toolsListChanged": true } } }
{ "jsonrpc": "2.0", "method": "notifications/tools/list_changed",
  "params": { "_meta": { "io.modelcontextprotocol/subscriptionId": 2 } } }
```

이전 버전에서는 같은 자리에 아래 메시지가 먼저 오가고, 이어서 client가 `notifications/initialized` 알림을 보냅니다. 응답이 알려 준 `listChanged: true`가 알림의 조건이고 구독 요청은 없습니다.

```json
{ "jsonrpc": "2.0", "id": 1, "method": "initialize",
  "params": { "protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": { "name": "my-host", "version": "1.0.0" } } }
{ "jsonrpc": "2.0", "id": 1, "result": { "protocolVersion": "2025-11-25",
    "capabilities": { "tools": { "listChanged": true } }, "serverInfo": { "name": "leave", "version": "1.0.0" } } }
```

아래 그림은 이 메시지들이 host, client, server 사이를 오가는 순서입니다. 맨 아래 "모델 입력의 도구"가 모델이 실제로 아는 도구 수입니다. 그림은 stdio 기준이고 Streamable HTTP에서도 JSON 본문은 같으며 첫 step(프로세스 실행 대신 인증)과 줄 끝 표시(stdin·stdout 대신 POST와 응답)만 다릅니다.

먼저 모델 입력의 도구가 0에서 1이 되는 step을 찾아보세요. MCP 메시지가 아니라 host가 모델 입력을 만드는 step입니다. 다음으로 마지막 네 step에서 목록 알림이 와도 이 숫자가 바로 2가 되지 않는 이유를 보세요. 위쪽 단추로 프로토콜을 바꾸면 `initialize` step이 어디에 끼는지 보입니다.

<McpFlow />

## 서버 붙이기와 서버 만들기

host마다 설정 파일 위치와 세부 키는 다르지만 `mcpServers` 아래에 서버 이름별로 적는 모양은 같습니다. 아래는 Claude Code의 `.mcp.json` 형식에서 확인한 키입니다. stdio 서버는 `command`, `args`, `env`를 쓰고, 원격 서버는 `type: "http"`, `url`, `headers`를 씁니다. `${VAR}`로 환경 변수를 넣으면 token을 파일에 적지 않아도 됩니다.

```json
{
  "mcpServers": {
    "leave": { "type": "stdio", "command": "uv",
      "args": ["--directory", "/절대/경로/leave", "run", "leave.py"],
      "env": { "LEAVE_API_KEY": "${LEAVE_API_KEY}" } },
    "tickets": { "type": "http", "url": "https://mcp.example.com/mcp",
      "headers": { "Authorization": "Bearer ${TICKET_TOKEN}" } }
  }
}
```

OAuth를 쓰는 원격 서버는 `headers` 없이 등록한 뒤 앱의 로그인 절차(Claude Code는 `/mcp`)를 거칩니다. 공식 서버 튜토리얼의 Claude Desktop 설정도 `mcpServers` 아래에 `command`와 `args`를 적습니다.

서버는 SDK로 짧게 만들 수 있습니다. 공식 Python SDK(`uv add "mcp[cli]"`)에서는 함수의 타입 힌트와 docstring이 도구 정의(`inputSchema`, `description`)가 됩니다. 공식 서버 튜토리얼의 방식을 따른 예입니다. SDK는 버전마다 import 경로가 다를 수 있으니 설치한 버전의 문서를 확인합니다.

```python
from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

mcp = MCPServer("leave")
LEAVE_DAYS = {"me": 7}  # 실제로는 사내 API를 부릅니다

@mcp.tool()
async def get_leave_balance(user: str) -> str:
    """사용자의 남은 연차 일수를 조회합니다."""
    if user not in LEAVE_DAYS:
        raise ToolError(f"사용자를 찾지 못했습니다: {user}")
    return f'{{"remaining": {LEAVE_DAYS[user]}}}'

if __name__ == "__main__":
    mcp.run(transport="stdio")  # print()는 쓰지 않습니다. 로그는 stderr로
```

TypeScript SDK(`@modelcontextprotocol/server`)는 `registerTool`과 `serveStdio`를 쓰고, 공식 튜토리얼은 `serveStdio`가 두 세대 client를 모두 상대한다고 설명합니다.

## 인증과 보안

**인증**은 전송 방식마다 다릅니다. 스펙에서 인증은 선택이고, stdio 서버는 스펙의 인가 절차를 따르지 않고 환경 변수에서 자격 증명을 읽습니다. 원격 서버는 OAuth 2.1 기반입니다.

1. client가 token 없이 요청하면 서버가 `401`과 `WWW-Authenticate`(보호 리소스 메타데이터 주소)를 돌려줍니다.
2. client가 메타데이터로 인가 서버를 찾고, 자신을 등록합니다. 2026-07-28에서는 Client ID Metadata Documents가 권장이고 Dynamic Client Registration은 deprecated입니다.
3. PKCE(가로챈 인가 코드를 쓰지 못하게 하는 확인값)와 `resource` 파라미터(이 서버용 token임을 지정)를 붙여 사용자가 브라우저에서 로그인하고 동의합니다.
4. 받은 access token을 이후 모든 요청의 `Authorization: Bearer` 헤더에 넣습니다. URL 쿼리에는 넣지 않습니다.

서버는 자기를 위해 발급된 token만 받아야 하고, 받은 token을 뒤의 다른 API에 그대로 넘기는 token passthrough는 금지입니다. 권한이 부족하면 `403`과 필요한 scope를 알려 주고, client는 그 scope를 더해 다시 인가합니다. scope는 읽기 같은 최소한부터 요청합니다.

**보안**에서 스펙은 "도구는 임의 코드 실행 경로"라는 전제에서 출발합니다. 도구 동작을 설명하는 annotations도 믿을 만한 서버에서 온 것이 아니면 신뢰하지 말라고 씁니다. 도구 이름, 설명, 결과는 모두 모델이 읽는 글이라 [prompt injection](./agent-security.md)의 경로입니다.

- **<Term>tool poisoning</Term>**: 도구 설명에 숨은 지시를 심어 모델이 다른 도구를 부르게 합니다. 서버가 목록을 바꾸면(`list_changed`) 새 설명도 같은 취급이므로 처음 승인한 정의가 그대로인지 다시 봅니다.
- **서버 사이의 데이터 흐름**: 한 서버의 결과가 다른 서버의 호출 인자가 될 수 있습니다. 결과를 잘라내는 것만으로는 유출이 막히지 않습니다.
- **승인 UI**: 스펙은 도구를 부르기 전 사람이 거절할 수 있어야 하고, 보내는 입력값을 사용자에게 보여 줘야 한다고 권합니다. 승인 화면에는 모델의 설명이 아니라 실제 인자를 보여 줍니다.
- **로컬 서버는 내 권한으로 도는 코드**: 설정에 든 `command`를 그대로 보여 주고 승인받아야 합니다. 서버를 <Term k="샌드박스">sandbox</Term>에서 띄워 파일과 네트워크 접근을 줄입니다.
- **서버 쪽 의무**: 도구 입력 검증, 접근 제어, 호출 횟수 제한, 출력 정제입니다.
- **서드파티 서버**: 소스와 운영 주체를 확인하고, 읽기 전용 도구만 허용하는 식으로 권한을 줄입니다.

## 비용과 운영

서버를 붙일수록 도구 정의가 매 호출의 입력에 실립니다. 서버 6개에 서버당 도구 10개, 도구 하나의 정의가 150 token이라고 가정합니다(설명용 값).

```text
서버 하나          10 × 150      = 1,500 token
서버 여섯          6 × 1,500     = 9,000 token
루프 10번          9,000 × 10    = 90,000 token
  prefix cache 적용 시: 첫 호출 9,000 새로 계산 + 나머지 9번 9,000 × 9 = 81,000 재사용
context window 200,000 중 비율   9,000 ÷ 200,000 = 0.045 = 4.5%
```

9,000 token은 [에이전트와 도구](./agents-and-tools.md)의 계산에서 쓴 3,000 token의 세 배이고 질문을 읽기도 전에 <Term>context window</Term>의 4.5%가 찹니다. <Term>prefix cache</Term>는 prompt의 앞부분이 같으면 그 부분을 다시 계산하지 않고 재사용하는 캐시입니다.

줄이는 방법은 세 가지입니다.

- **필요한 도구만 노출**: host가 도구 이름을 <Term>allowlist</Term>(허용할 이름만 적은 목록)로 거릅니다. OpenAI Responses API는 `allowed_tools`, Anthropic MCP connector는 `mcp_toolset`의 allowlist·denylist를 둡니다.
- **점진적 발견(<Term>progressive tool discovery</Term>)**: MCP 공식 client 가이드는 `tools/list`로 받은 정의를 바로 모델에 넣지 않고 `search_tools` 같은 메타 도구로 필요한 정의만 가져오게 합니다. 정의가 context window의 1~5% 같은 기준을 넘을 때 전환하라고 제안합니다. OpenAI와 Anthropic이 내장 <Term>tool search</Term>를 제공한다고 같은 가이드가 안내합니다.
- **캐시 지키기**: 서버는 `tools/list`를 항상 같은 순서로 돌려줘야 하고(SHOULD), 결과의 `ttlMs`는 목록을 캐시할 시간입니다. 대화 중에 도구 정의를 넣고 빼면 <Term k="prompt caching">prompt cache</Term>가 깨져 줄인 token보다 비용이 커질 수 있으므로, 새 정의는 캐시 경계 뒤에 붙이거나 서버 연결 해제를 대화 경계에서 합니다.

운영에서 볼 것은 이렇습니다.

- **서버 수명**: stdio 서버는 host가 띄운 프로세스라 죽을 수 있습니다. 스펙은 client가 다시 띄우라고 하고, 최신 버전은 요청이 서로 독립이라 진행 중이던 요청만 잃으므로 재시도하고 `subscriptions/listen`을 다시 엽니다. 여러 호출에 걸친 상태는 서버 메모리에 두지 말고 handle로 다룹니다.
- **타임아웃**: client는 도구 호출마다 타임아웃을 둬야 하고(SHOULD), 늦으면 취소합니다. 오래 걸리는 작업은 Tasks 확장이 맡습니다. Claude Code는 기동용 `MCP_TIMEOUT`, 실행용 `MCP_TOOL_TIMEOUT`을 둡니다.
- **이름 충돌**: 서버 두 개가 `search`를 내놓으면 부딪히므로 서버 이름을 접두사로 붙입니다.
- **결과 크기**: 도구 결과는 그대로 <Term>context</Term>에 쌓입니다. 서버가 필요한 줄만 돌려주게 만듭니다.

## 무엇을 쓰나

| | 함수 호출 직접 구현 | MCP | <Term>A2A</Term> |
| --- | --- | --- | --- |
| 잇는 대상 | 앱 코드 안의 함수 | 앱과 도구·데이터 서버 | 에이전트와 에이전트 |
| 언제 | 도구가 적고 한 앱 안에서만 씀 | 같은 도구를 여러 앱이 쓰거나 남이 만든 서버를 붙임 | 서로 다른 팀·회사의 에이전트가 작업을 주고받음 |
| 대가 | 앱마다 연동 코드가 늚 | 서버 운영, 도구 정의 token, 신뢰 경계 | 상대 에이전트의 내부를 볼 수 없어 결과를 검증하는 설계가 필요 |

A2A(Agent2Agent)는 Linux Foundation이 호스팅하는 개방형 프로토콜로 공식 사이트 기준 v1.0입니다. 사이트는 MCP는 에이전트를 도구와 데이터에, A2A는 다른 에이전트에 잇는다고 구분하고 둘을 함께 쓰라고 적습니다.

MCP의 거버넌스는 2025년 12월 9일에 Anthropic이 MCP를 Linux Foundation 산하 Agentic AI Foundation(AAIF)에 기부하면서 바뀌었습니다. Anthropic은 기술 결정 구조는 그대로라고 밝혔습니다. maintainer가 SEP(스펙 개선 제안) 절차로 결정하고 Linux Foundation은 중립적인 운영 기반을 맡습니다.

제공자 API에서 원격 서버를 직접 붙이는 방법도 있습니다. 지원 범위가 다릅니다.

| 제공자 | 설정 | 확인한 제약 |
| --- | --- | --- |
| Anthropic Messages API | `mcp_servers` + `mcp_toolset` (MCP connector, beta) | 공개 HTTP 서버만. stdio 직접 연결 불가. MCP 기능 중 도구 호출만 지원 |
| OpenAI Responses API | `tools`의 `mcp` 항목(`server_url`, `allowed_tools`, `require_approval`) | Streamable HTTP, HTTP/SSE. 승인이 기본으로 필요 |
| Google Gemini API (Interactions API) | 원격 MCP 서버 항목(`name`, `url`) | Streamable HTTP만 가능. SSE 서버 불가 |

## 정리

1. MCP는 host와 도구 서버 사이의 규격
   - tool calling은 모델과 host 사이이고 MCP는 host와 서버 사이. 모델은 MCP를 모르고 host가 서버의 도구 정의를 모델 API 형식으로 바꿔 넣음
   - 앱 N개 × 도구 M개의 연동이 N + M개로 줄어듦
2. 구조와 통신은 두 세대가 공존
   - host 안에 서버마다 client 하나. 서버 기능은 tools(모델 결정), resources(앱 결정), prompts(사용자 결정)
   - 전송은 stdio와 Streamable HTTP. HTTP+SSE, roots, sampling, logging은 deprecated
   - 2026-07-28은 `initialize` 없이 요청마다 `_meta`. 이전 버전은 `initialize` 핸드셰이크. 쓰는 SDK의 세대를 확인
3. 모델은 host가 목록을 가져와 입력에 넣은 만큼만 도구를 앎
   - 목록이 바뀌면 알림을 받아 `tools/list`를 다시 부르고 host가 모델 입력을 갱신해야 반영됨. 알림은 best effort라 `ttlMs` 기반 재조회 병행
4. 인증은 전송 방식에 맞춰 선택
   - 원격은 OAuth, stdio는 환경 변수. token passthrough 금지, scope 최소
5. 도구 정의와 결과는 신뢰하지 않는 입력이고 서버는 비용 항목
   - 사람 승인, 최소 권한, 서드파티 서버 검증. → [에이전트 보안](./agent-security.md)
   - 서버를 늘리면 매 호출 입력이 커지므로 allowlist나 점진적 발견으로 줄임

## 퀴즈

<Quiz items={[
  {ask: '서버가 도구를 하나 추가하고 list_changed 알림을 보냈습니다. 그런데 모델이 새 도구를 계속 쓰지 못합니다. 가장 먼저 확인할 곳은 어디입니까?', opts: ['모델이 MCP 규격을 아직 학습하지 못했는지', 'client가 tools/list를 다시 불렀고, host가 그 정의를 모델 입력에 넣었는지', 'JSON-RPC 요청의 id가 겹쳤는지'], ans: 1, why: '알림에는 새 목록이 없고 바뀌었다는 사실만 있습니다. client가 tools/list를 다시 불러야 하고, host가 받은 정의를 다음 모델 호출의 tools에 넣어야 모델이 압니다. 2026-07-28에서는 client가 subscriptions/listen으로 toolsListChanged를 요청했어야 알림도 옵니다.'},
  {ask: '서버 4개에 서버당 도구 10개, 도구 정의가 150 token입니다. 루프를 10번 돌고 캐시가 없다면 도구 정의만으로 보내는 입력 token은 얼마입니까?', opts: ['6,000', '15,000', '60,000'], ans: 2, why: '서버 하나가 10 × 150 = 1,500 token이고 네 개면 6,000 token입니다. 호출마다 실리므로 10번이면 60,000 token입니다. 캐시가 적용되면 첫 호출 6,000 token만 새로 계산하고 54,000 token을 재사용합니다.'},
]} />

## 영상으로 보기

- [AI 시대의 필수 지식 MCP 이 영상 하나로 끝내세요!](https://www.youtube.com/watch?v=46HxP7kO9oY): 조코딩 JoCoding, 약 25분
- [7분만에 MCP 이해하기 | Model Context Protocol](https://www.youtube.com/watch?v=ha9kn0qe4Mc): 공원나연, 약 8분

<details>
<summary>더 깊이: 2026-07-28의 변경점, 호환, 참고한 공식 문서</summary>

2025-11-25에서 2026-07-28로 바뀐 큰 항목입니다. 전체 목록은 changelog 페이지에 있습니다.

- 프로토콜 세션(`Mcp-Session-Id`)과 `initialize` 핸드셰이크 제거. 버전이 맞지 않으면 `UnsupportedProtocolVersionError`(코드 -32022)가 지원 버전 목록을 돌려주고 client가 다시 시도
- `ping`, `logging/setLevel`, `notifications/roots/list_changed`, SSE 스트림 재개(`Last-Event-ID`) 제거. HTTP GET 스트림과 `resources/subscribe`는 `subscriptions/listen`으로 대체
- 서버가 client에 직접 요청하던 방식은 Multi Round-Trip Requests로 대체. 서버가 `resultType: "input_required"` 결과를 돌려주면 client가 `inputResponses`를 붙여 같은 요청을 다시 보냄
- 모든 결과에 `resultType`, 목록 결과에 `ttlMs`와 `cacheScope`, HTTP 요청에 `Mcp-Method`와 `Mcp-Name` 헤더가 붙음
- 실험적 Tasks는 코어에서 빠져 공식 확장(`io.modelcontextprotocol/tasks`)이 됨. MCP Apps, Skills over MCP도 같은 방식의 확장

deprecated 기능은 roots, sampling, logging, Dynamic Client Registration, HTTP+SSE 전송입니다. 제품별 지원은 문서가 자주 바뀌므로 적용 전에 최신 문서로 확인합니다.

참고한 공식 문서

- MCP 스펙 2026-07-28: https://modelcontextprotocol.io/specification/latest , `/changelog`, `/architecture`, `/basic/versioning`, `/basic/authorization`, `/deprecated` (모두 `https://modelcontextprotocol.io/specification/2026-07-28/` 아래)
- 전송: https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http , https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio
- 서버 기능, tools, discover, subscriptions: https://modelcontextprotocol.io/specification/2026-07-28/server , `/server/tools`, `/server/discover`, `/basic/patterns/subscriptions`
- 2025-11-25 수명 주기(initialize): https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle
- 보안 모범 사례: https://modelcontextprotocol.io/docs/tutorials/security/security_best_practices
- client 모범 사례(점진적 발견): https://modelcontextprotocol.io/docs/develop/clients/client-best-practices
- 서버 만들기, SDK 목록: https://modelcontextprotocol.io/docs/develop/build-server , https://modelcontextprotocol.io/docs/sdk
- Claude Code MCP: https://code.claude.com/docs/en/mcp
- Anthropic MCP connector: https://platform.claude.com/docs/en/agents-and-tools/mcp-connector
- OpenAI MCP 가이드: https://developers.openai.com/api/docs/guides/tools-connectors-mcp
- Google Gemini API 함수 호출(원격 MCP): https://aistudio.google.com/docs/function-calling
- AAIF 기부 발표: https://www.anthropic.com/news/donating-the-model-context-protocol-and-establishing-of-the-agentic-ai-foundation
- A2A: https://a2a-protocol.org/latest/

</details>
