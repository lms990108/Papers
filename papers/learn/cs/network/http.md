---
title: HTTP (HyperText Transfer Protocol)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import GatewayErrors from '@site/src/components/viz/cs/net/GatewayErrors';
import Term from '@site/src/components/Term';

HTTP는 클라이언트가 요청을 보내고 서버가 응답하는 형식을 정한 약속입니다. 웹 페이지, REST API, LLM API가 모두 이 형식을 씁니다. TCP가 바이트를 빠짐없이 날라 주면, HTTP는 그 바이트를 "무엇을 해 달라"와 "결과가 이렇다"로 읽게 해 줍니다.

이런 상황에서 쓰입니다.

- API를 만들 때 메서드와 상태 코드를 고를 때
- 401, 429, 502 같은 응답을 보고 누가 고칠지 정할 때
- 실패한 요청을 자동으로 다시 보내도 되는지 판단할 때
- 헤더 하나 때문에 요청이 거절되는 원인을 찾을 때

## 문제점

앱이 문서 등록 API를 부르다 타임아웃이 났습니다. 그냥 다시 보냈더니 같은 문서가 두 건 생겼습니다. 다른 날에는 사용자 화면에 502가 떴는데 앱 로그에는 아무 기록이 없었습니다. 두 문제 모두 HTTP의 약속을 알면 어디를 볼지 정해집니다.

## 요청과 응답의 모양

요청은 첫 줄(메서드, 경로), <Term k="HTTP 헤더">헤더</Term>, 빈 줄, 본문 순서입니다.

```text
POST /v1/documents HTTP/1.1
Host: api.example.com
Content-Type: application/json
Authorization: Bearer fake-token-123
Content-Length: 18

{"title": "guide"}
```

응답은 첫 줄에 <Term>상태 코드</Term>가 옵니다(설명용 예입니다).

```text
HTTP/1.1 201 Created
Content-Type: application/json
Location: /v1/documents/42

{"id": 42}
```

`Content-Type`은 본문의 형식을, `Authorization`은 [누구인지](./auth.md)를 알립니다. 본문이 JSON인데 `Content-Type`을 빠뜨리면 서버가 415나 422로 거절할 수 있습니다.

## 메서드와 멱등성

<Term k="HTTP 메서드">메서드</Term>는 하려는 일을 나타냅니다. 같은 요청을 여러 번 보내도 서버의 상태가 한 번 보낸 것과 같으면 <Term k="멱등성">멱등</Term>하다고 합니다.

| 메서드 | 하는 일 | 멱등 |
| --- | --- | --- |
| GET | 읽기 | 예 |
| POST | 새로 만들기, 처리 요청 | 아니요 |
| PUT | 그 주소의 것을 통째로 바꾸기 | 예 |
| PATCH | 일부 바꾸기 | 보장 안 됨 |
| DELETE | 지우기 | 예 |

문서 등록이 두 건 생긴 이유가 여기 있습니다. 타임아웃은 "서버가 안 했다"가 아니라 "답을 못 들었다"입니다. `PUT /v1/documents/42`는 두 번 보내도 42번 문서 하나지만, `POST /v1/documents`는 두 번 만들 수 있습니다. POST를 안전하게 다시 보내려면 요청마다 고유한 키를 함께 보내 서버가 중복을 걸러야 합니다([멱등성](../distributed/idempotency.md)).

멱등은 상태에 관한 약속입니다. DELETE를 두 번 보내 두 번째에 404가 와도 "지워진 상태"는 같습니다. 그리고 이 약속은 서버를 그렇게 구현해야 성립합니다. 조회수를 올리는 GET을 만들면 깨집니다.

## 상태 코드

첫 자리로 누구 쪽 문제인지 먼저 봅니다. 2xx는 성공, 3xx는 다른 곳을 보라, 4xx는 요청을 고치라, 5xx는 서버 쪽 문제입니다.

| 코드 | 뜻 | 할 일 |
| --- | --- | --- |
| 200, 201, 204 | 성공, 만들어짐, 본문 없는 성공 | |
| 301, 302 | 다른 주소로 이동 | `Location` 확인 |
| 400, 422 | 형식이나 값이 틀림 | 요청을 고침 |
| 401 | 누구인지 확인 못 함 | token 확인 |
| 403 | 누구인지는 알지만 권한 없음 | 권한 확인 |
| 404 | 없음 | 경로와 ID 확인 |
| 429 | 너무 자주 보냄 | `Retry-After`만큼 쉬고 재시도 |
| 500 | 서버 코드에서 예외 | 서버 로그 |

같은 요청을 그대로 다시 보내서 나아질 수 있는 것은 429와 일부 5xx입니다. 400이나 403은 고치지 않으면 계속 실패합니다.

## 502, 503, 504

실서비스에서는 앱 앞에 [프록시나 로드밸런서](./proxy-load-balancer.md)가 있습니다. 앱 대신 프록시가 만들어 보내는 오류가 있습니다.

<GatewayErrors />

- **502 Bad Gateway**: 프록시가 앱에 연결하지 못했거나 연결이 중간에 끊겼습니다. 앱이 죽었는지, 포트와 bind 주소가 맞는지 봅니다.
- **503 Service Unavailable**: 지금 처리할 수 없습니다. 정상 판정을 받은 서버가 하나도 없거나 과부하, 점검 중일 때입니다.
- **504 Gateway Timeout**: 앱이 정한 시간 안에 답하지 않았습니다. 느린 작업인지, 프록시의 timeout이 너무 짧은지 봅니다.

502와 504는 요청이 앱 코드까지 가지 못했거나, 앱은 아직 일하는 중일 수 있습니다. 그래서 앱 로그에 오류가 없을 수 있습니다. 프록시 로그부터 봅니다. 504 뒤에 POST를 다시 보내면 첫 작업이 뒤늦게 끝나 두 번 처리될 수 있습니다.

## HTTP/1.1과 HTTP/2

HTTP/1.1은 연결 하나에서 응답을 받은 뒤 다음 요청을 보내는 식으로 씁니다. 동시에 여러 개를 보내려면 연결을 여러 개 엽니다. HTTP/2는 연결 하나에 여러 요청을 섞어 동시에 보내고, 반복되는 헤더를 압축합니다. 메서드, 상태 코드, 헤더의 뜻은 같아서 앱 코드는 대개 그대로입니다. `curl -v https://example.com/`를 실행하면 `using HTTP/2`처럼 어느 쪽인지 나옵니다.

## 흔한 실수

- **실패해도 200을 주고 본문에 오류를 적습니다.** 클라이언트, 모니터링, 로드밸런서가 모두 성공으로 셉니다.
- **GET에 상태를 바꾸는 일을 넣습니다.** 미리 읽기나 자동 재시도가 그 주소를 부르면 일이 실행됩니다.
- **token을 URL에 붙입니다.** URL은 접속 로그에 남습니다. `Authorization` 헤더에 담습니다.

## 정리

1. 요청은 메서드·경로·헤더·본문, 응답은 상태 코드·헤더·본문
2. 멱등
   - GET, PUT, DELETE는 다시 보내도 상태가 같음
   - POST 재시도는 중복을 거를 키가 필요
3. 상태 코드
   - 4xx는 요청 수정, 5xx는 서버 확인
   - 502는 연결 실패, 503은 받을 곳 없음, 504는 응답 지연

## 퀴즈

<Quiz items={[
  {ask: '사용자에게 504가 갔는데 앱 로그에는 요청이 200으로 70초 만에 끝났다고 남아 있습니다. 원인은?', opts: ['앱이 죽었다', '프록시의 대기 시간이 처리 시간보다 짧다', 'DNS가 틀렸다'], ans: 1, why: '앱은 정상으로 끝냈지만 프록시가 그 전에 기다리기를 포기하고 504를 보냈습니다. 작업을 짧게 하거나, 프록시 timeout을 늘리거나, 비동기 처리로 바꿉니다.'},
  {ask: '타임아웃이 난 요청 중 자동 재시도를 그냥 걸어도 가장 안전한 것은?', opts: ['PUT /users/7 (전체 정보를 덮어씀)', 'POST /payments', 'POST /documents'], ans: 0, why: '같은 값으로 덮어쓰는 PUT은 여러 번 해도 결과가 같습니다. POST는 첫 요청이 처리됐을 수 있어 중복을 거를 장치가 필요합니다.'},
]} />

## 영상으로 보기

- [HTTP 메서드와 상태코드](https://www.youtube.com/watch?v=QcKEJFvPryI): 우아한테크, 약 11분

<details>
<summary>더 깊이: HTTP/3, 캐시 헤더, 참고한 문서</summary>

**HTTP/3**는 TCP 대신 UDP 위의 QUIC을 씁니다. HTTP/2는 TCP 조각 하나가 유실되면 섞여 있던 모든 요청이 함께 기다리는데, QUIC은 흐름을 따로 관리해 이를 줄입니다.

**캐시.** 응답의 `Cache-Control`, `ETag` 헤더는 브라우저와 중간 캐시가 응답을 다시 써도 되는지 정합니다([캐시](../distributed/cache.md)).

**본문 길이.** 길이를 미리 알면 `Content-Length`, 모르고 흘려 보내면 HTTP/1.1에서는 `Transfer-Encoding: chunked`를 씁니다([실시간 통신](./realtime.md)).

참고한 문서

- RFC 9110 (HTTP 의미): https://www.rfc-editor.org/rfc/rfc9110
- RFC 9113 (HTTP/2): https://www.rfc-editor.org/rfc/rfc9113

</details>
