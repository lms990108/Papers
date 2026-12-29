---
title: 실시간 통신 (SSE, WebSocket, gRPC)
sidebar_position: 10
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import RealtimeCompare from '@site/src/components/viz/cs/net/RealtimeCompare';
import Term from '@site/src/components/Term';

보통의 [HTTP](./http.md)는 클라이언트가 물어야 서버가 답합니다. 서버에서 생기는 일을 곧바로 화면에 보여 주려면 다른 방식이 필요합니다. 채팅 답변이 글자씩 나타나는 것, 작업 진행률, 알림이 그런 경우입니다.

이런 상황에서 쓰입니다.

- LLM의 답을 생성되는 대로 보여 줄 때
- 오래 걸리는 작업의 진행 상황을 알릴 때
- 채팅, 공동 편집처럼 양쪽이 자주 주고받을 때
- 서비스끼리 정해진 형식으로 빠르게 호출할 때

## 문제점

LLM이 답을 다 만드는 데 30초가 걸립니다. 응답을 한 번에 돌려주면 사용자는 30초 동안 빈 화면을 봅니다. 첫 단어는 1초 안에 만들어졌는데도 그렇습니다(시간은 설명용 값). 나오는 조각을 그때그때 보내야 합니다.

<RealtimeCompare />

## 네 가지 방식

| 방식 | 방향 | 동작 | 맞는 곳 |
| --- | --- | --- | --- |
| <Term>폴링</Term> | 클라이언트가 반복해서 물음 | 몇 초마다 새 요청 | 가끔 바뀌는 상태 |
| <Term>SSE</Term> | 서버 → 클라이언트 | 응답 하나를 열어 두고 이벤트를 흘림 | LLM 답, 알림, 진행률 |
| <Term>WebSocket</Term> | 양방향 | HTTP로 시작해 연결 방식을 바꿈 | 채팅, 게임, 음성 |
| <Term>gRPC</Term> | 단방향·양방향 | HTTP/2 위의 함수 호출 | 서버끼리의 통신 |

폴링은 가장 만들기 쉽습니다. 5초마다 `GET /jobs/42`를 부르는 식이고 어떤 프록시도 문제없이 지나갑니다. 대신 바뀐 것이 없어도 요청이 가고, 최대 5초 늦게 압니다.

## SSE: LLM 답을 흘려 보내기

SSE의 응답은 `Content-Type: text/event-stream`이고, 본문은 `data:` 줄과 빈 줄의 반복입니다.

```text
data: {"text": "안녕"}

data: {"text": "하세요"}

data: [DONE]
```

빈 줄이 이벤트 하나의 끝입니다. `[DONE]`은 표준이 아니라 일부 API가 쓰는 끝 표시입니다. LLM 답에 SSE를 많이 쓰는 이유는 모양이 맞기 때문입니다. 질문은 한 번 보내고 답만 길게 받습니다. 평범한 HTTP 응답이라 인증 헤더, 로드밸런서, 로그 같은 기존 장치를 그대로 씁니다. 연결을 바꾸는 절차도 없습니다. 중단하고 싶으면 연결을 닫으면 되고, 서버는 끊김을 감지해 생성을 멈춰야 비용이 새지 않습니다.

FastAPI로는 이렇게 만듭니다.

```python
import asyncio, json
from fastapi import FastAPI
from fastapi.responses import StreamingResponse

app = FastAPI()

async def events():
    for word in ["안녕", "하세요"]:
        await asyncio.sleep(0.5)          # 모델이 조각을 만드는 시간 대신
        yield f"data: {json.dumps({'text': word}, ensure_ascii=False)}\n\n"
    yield "data: [DONE]\n\n"

@app.post("/chat")
async def chat():
    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache"})
```

확인할 때 `curl -N`을 쓰면 curl이 출력을 모으지 않고 오는 대로 보여 줍니다.

```bash
curl -N -X POST http://localhost:8000/chat
```

브라우저의 `EventSource`는 끊기면 자동으로 다시 연결해 주지만 GET만 되고 헤더를 마음대로 붙일 수 없습니다. 그래서 질문을 POST 본문에 담는 채팅 화면은 `fetch`로 응답 스트림을 읽는 경우가 많습니다.

## WebSocket과 gRPC

WebSocket은 `Upgrade: websocket` 헤더를 담은 HTTP 요청으로 시작합니다. 서버가 `101 Switching Protocols`를 답하면 그 연결에서 양쪽이 아무 때나 메시지를 보냅니다. 말하는 도중에 끼어들어야 하는 음성 대화처럼 클라이언트도 계속 보낼 때 씁니다. 대신 재연결, 메시지 형식, 연결이 어느 서버에 붙어 있는지를 직접 관리해야 합니다.

gRPC는 `.proto` 파일에 함수와 메시지 형식을 적고, 거기서 클라이언트·서버 코드를 만들어 씁니다. 형식이 작고 타입이 고정돼 서비스끼리 호출할 때 좋습니다. 서버가 여러 번 답하는 스트리밍도 됩니다. 브라우저에서는 gRPC를 그대로 부를 수 없어 gRPC-Web 같은 중간 장치가 필요합니다.

## 프록시가 모아 버리는 문제

로컬에서는 글자가 하나씩 나오는데 배포하면 한꺼번에 나오는 일이 흔합니다. [역방향 프록시](./proxy-load-balancer.md)가 응답을 모았다가 보내기 때문입니다(<Term>프록시 버퍼링</Term>). nginx는 기본으로 켜져 있습니다.

```nginx
location /chat {
    proxy_pass http://api;
    proxy_buffering off;          # 받는 대로 전달
    proxy_read_timeout 300s;      # 조각 사이가 길어도 끊지 않게
}
```

서버가 응답 헤더 `X-Accel-Buffering: no`를 붙여 nginx에 알리는 방법도 있습니다. 압축(gzip) 설정이나 앞단의 CDN도 모을 수 있으니, 앱에 직접 `curl -N`, 프록시를 거쳐 `curl -N`을 차례로 해서 어디서 뭉치는지 찾습니다. `proxy_read_timeout`은 기본 60초 동안 아무것도 안 오면 끊습니다. 생각이 긴 모델이라면 중간에 `: ping` 같은 주석 줄을 보내 연결을 유지합니다.

WebSocket은 nginx에서 `Upgrade` 헤더를 넘기도록 따로 적어야 합니다.

```nginx
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
```

## 흔한 실수

- **스트리밍 중 오류를 상태 코드로 알리려 합니다.** 200은 이미 나갔습니다. 오류 이벤트를 따로 정해 보내고, 클라이언트는 끝 표시 없이 끊기면 실패로 처리합니다.
- **async 함수 안에서 오래 막는 호출을 합니다.** 다른 사용자의 스트림까지 멈춥니다([비동기 입출력](../os/async-io.md)).
- **양방향이 필요 없는데 WebSocket을 고릅니다.** 관리할 것이 늘어납니다.

## 정리

1. 선택 기준은 방향과 빈도
   - 가끔 확인: 폴링
   - 서버에서 계속 받기: SSE
   - 양쪽에서 자주: WebSocket
   - 서버끼리의 정해진 호출: gRPC
2. SSE
   - `data:` 줄 + 빈 줄, 평범한 HTTP 응답
3. 배포 후 뭉치면 프록시 버퍼링과 timeout 확인

## 퀴즈

<Quiz items={[
  {ask: '질문을 한 번 보내고 LLM의 답을 흘려 받는 웹 채팅입니다. 가장 단출한 선택은?', opts: ['1초 폴링', 'SSE 형식의 스트리밍 응답', 'gRPC를 브라우저에서 직접 호출'], ans: 1, why: '보내기는 한 번, 받기는 여러 번이라 SSE와 모양이 맞습니다. 폴링은 늦고 요청이 많으며 브라우저는 gRPC를 직접 부를 수 없습니다.'},
  {ask: '앱 서버에 직접 curl -N 하면 조각이 차례로 오는데 도메인으로 부르면 끝에 한 번에 옵니다. 먼저 볼 곳은?', opts: ['앞단 프록시의 버퍼링 설정', '모델의 생성 속도', 'DNS TTL'], ans: 0, why: '앱은 이미 나눠 보내고 있습니다. 중간 단계에서 모으는 것이 차이의 원인입니다.'},
]} />

## 영상으로 보기

- [SSE (Server Sent Events): 서버가 그대에게 보낸다](https://www.youtube.com/watch?v=i4-MNzNML_c): 얄팍한 코딩사전, 약 8분
- [웹소켓을 알아봅시다](https://www.youtube.com/watch?v=2oMPf-ueQic): 얄팍한 코딩사전, 약 9분

<details>
<summary>더 깊이: 롱 폴링, 연결 수 제한, 참고한 문서</summary>

**롱 폴링**은 서버가 새 소식이 생길 때까지 응답을 미루는 방식입니다. 답을 받으면 클라이언트가 곧바로 다시 묻습니다.

**브라우저의 연결 수.** HTTP/1.1에서는 브라우저가 한 출처에 여는 연결이 보통 6개라, 탭 여러 개에서 SSE를 열면 다른 요청이 대기할 수 있습니다. HTTP/2에서는 연결 하나에 여러 스트림이 실려 훨씬 덜합니다.

**서버 자원.** 열린 연결은 오래 남습니다. 동시 접속 수, 파일 디스크립터 한도, 배포 때 기존 연결을 어떻게 마칠지를 함께 정합니다.

참고한 문서

- SSE 표준: https://html.spec.whatwg.org/multipage/server-sent-events.html
- RFC 6455 (WebSocket): https://www.rfc-editor.org/rfc/rfc6455
- gRPC 소개: https://grpc.io/docs/what-is-grpc/introduction/
- nginx WebSocket: https://nginx.org/en/docs/http/websocket.html

</details>
