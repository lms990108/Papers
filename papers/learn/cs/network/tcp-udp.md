---
title: TCP와 UDP (TCP and UDP)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ConnectFail from '@site/src/components/viz/cs/net/ConnectFail';
import Term from '@site/src/components/Term';

네트워크는 <Term>패킷</Term>을 잃어버리거나 순서를 바꿔 전달할 수 있습니다. <Term>TCP</Term>는 그 위에서 데이터를 빠짐없이 순서대로 전달하는 방식이고, <Term>UDP</Term>는 그런 관리 없이 바로 보내는 방식입니다. HTTP, DB 접속, SSH처럼 서버 개발에서 쓰는 대부분의 통신은 TCP 위에 있습니다.

이런 상황에서 쓰입니다.

- `Connection refused`와 `timeout`을 보고 원인을 가를 때
- 가끔씩만 `connection reset`이 나는 문제를 추적할 때
- HTTP 클라이언트의 연결 풀 크기와 유휴 시간을 정할 때
- LLM API 호출에 connect timeout과 read timeout을 따로 줄 때

## 문제점

서버 호출이 실패했을 때 두 로그는 비슷해 보여도 뜻이 다릅니다. 아래는 이 맥에서 `curl`로 실행해 얻은 출력입니다. 첫 번째는 아무도 듣지 않는 내 PC의 포트를, 두 번째는 응답하지 않는 주소를 불렀습니다.

```text
curl: (7) Failed to connect to 127.0.0.1 port 59999 after 0 ms: Couldn't connect to server
curl: (28) Failed to connect to 10.255.255.1 port 80 after 3006 ms: Timeout was reached
```

첫 번째는 0ms 만에 거절당했고, 두 번째는 정해 둔 3초를 다 기다렸습니다. 차이는 TCP가 연결을 여는 방식에서 나옵니다.

<ConnectFail />

## 연결 열기: 3-way handshake

TCP는 데이터를 보내기 전에 세 번을 주고받습니다. 이것이 <Term>3-way handshake</Term>입니다.

1. 클라이언트 → 서버 `SYN`: 연결하고 싶습니다. 내 번호는 여기서 시작합니다.
2. 서버 → 클라이언트 `SYN-ACK`: 받았습니다. 내 번호는 여기서 시작합니다.
3. 클라이언트 → 서버 `ACK`: 서버의 번호도 받았습니다.

번호를 서로 알려 두는 이유는 뒤에서 순서를 맞추고 빠진 것을 찾기 위해서입니다. 세 번이 끝나야 요청을 보낼 수 있으니, 왕복 100ms인 서버에는 첫 바이트를 보내기 전에 100ms가 듭니다.

## 거부와 타임아웃으로 원인 가르기

| 증상 | 일어난 일 | 먼저 볼 것 |
| --- | --- | --- |
| Connection refused | 상대 컴퓨터까지 갔고 RST가 돌아옴 | 앱이 떠 있는지, 포트 번호, [bind 주소](./ip-port.md) |
| Timeout | SYN을 보냈는데 답이 없음 | 방화벽·보안 그룹, IP가 맞는지, 서버가 꺼졌는지, 경로(VPN) |

방화벽은 보통 패킷을 말없이 버리기 때문에 타임아웃이 됩니다. 거절 응답을 보내도록 설정한 방화벽이라면 거부로 보일 수도 있습니다. 그래도 거부가 났다면 "누군가 답했다"는 사실은 확실합니다.

연결이 열린 뒤에 나는 타임아웃(read timeout)은 다른 문제입니다. 서버가 요청은 받았는데 답을 늦게 주는 경우라 네트워크보다 서버 처리 시간을 봅니다. LLM 호출처럼 답이 오래 걸리면 connect timeout은 짧게, read timeout은 길게 둡니다.

```python
import httpx

timeout = httpx.Timeout(120.0, connect=3.0)  # 연결은 3초, 나머지는 120초
client = httpx.Client(timeout=timeout)
```

## 순서 맞추기와 재전송

TCP는 보낸 바이트마다 번호를 매깁니다. 받는 쪽은 "다음에 받고 싶은 번호"를 `ACK`로 알려 줍니다. 1,000바이트씩 세 조각을 보내는데 두 번째가 사라졌다고 합시다(번호는 설명용 값입니다).

```text
보냄: 1~1000      → 도착.  ACK 1001 (다음은 1001부터)
보냄: 1001~2000   → 유실
보냄: 2001~3000   → 도착.  ACK 1001 (1001이 아직 안 옴)
재전송: 1001~2000 → 도착.  ACK 3001 (3000까지 다 받음)
```

보내는 쪽은 `ACK`가 오지 않거나 같은 번호가 반복해서 오면 그 부분을 다시 보냅니다. 받는 앱은 1~3000이 순서대로 온 것만 봅니다. 대가는 지연입니다. 두 번째 조각이 다시 올 때까지 세 번째 조각도 앱에 전달되지 못합니다.

TCP가 보장하는 것은 연결이 살아 있는 동안의 순서와 전달입니다. 연결이 끊기면 서버 앱이 요청을 처리했는지는 알 수 없습니다. 그래서 다시 보낼 때는 [멱등성](../distributed/idempotency.md)을 따져야 합니다.

UDP는 번호, `ACK`, 재전송이 없습니다. 조금 잃어도 늦지 않는 편이 나은 음성·영상 통화, 한 번 묻고 답하는 DNS 조회가 씁니다.

## 연결을 다시 쓰기: keep-alive와 연결 풀

요청마다 연결을 새로 열면 handshake와 TLS 비용이 매번 듭니다. 그래서 HTTP는 응답 뒤에도 연결을 열어 두고 다음 요청에 다시 쓰며(<Term>keep-alive</Term>), DB 드라이버와 HTTP 클라이언트는 그런 연결을 <Term>연결 풀</Term>에 모아 둡니다.

```python
client = httpx.Client()          # 앱 시작 때 한 번 만들고
client.get("https://api.example.com/a")
client.get("https://api.example.com/b")  # 같은 연결을 다시 씀
client.close()                   # 앱 종료 때 닫음
```

여기서 가끔 나는 오류가 생깁니다. 서버나 중간 장비는 오래 놀고 있는 연결을 닫습니다. 클라이언트가 그 사실을 알기 전에 그 연결로 요청을 보내면 `connection reset`이 납니다. 클라이언트 풀의 유휴 시간을 서버 쪽 유휴 시간보다 짧게 두면 줄어듭니다. 예를 들어 uvicorn의 keep-alive 기본값은 5초이고 `--timeout-keep-alive`로 바꿉니다.

## 흔한 실수

- **요청마다 클라이언트 객체를 새로 만듭니다.** 연결을 다시 쓰지 못하고, 닫지 않으면 파일 디스크립터가 쌓입니다.
- **timeout을 주지 않습니다.** 답이 없는 상대 때문에 작업이 계속 멈춰 있을 수 있습니다. 라이브러리의 기본값을 확인하고 명시합니다.
- **타임아웃인데 앱 코드를 고칩니다.** 연결 단계의 타임아웃이면 요청은 앱에 도착하지도 않았습니다.

## 정리

1. TCP는 연결, 순서 번호, 재전송으로 빠짐없이 전달
   - UDP는 그 관리 없이 바로 전송
2. 연결 거부와 타임아웃
   - 거부는 답이 온 것: 앱, 포트, bind 주소 확인
   - 타임아웃은 답이 없는 것: 방화벽, IP, 경로 확인
3. 연결 재사용
   - keep-alive와 풀로 handshake 비용 절감
   - 유휴 연결이 먼저 닫히면 reset 발생

## 퀴즈

<Quiz items={[
  {ask: '새로 만든 서버를 호출하니 30초 뒤 연결 타임아웃이 납니다. 가장 먼저 의심할 것은?', opts: ['방화벽이나 보안 그룹이 패킷을 버림', '앱의 SQL이 느림', '포트에 듣는 프로그램이 없어 즉시 거절됨'], ans: 0, why: '연결 타임아웃은 SYN에 답이 없는 상태입니다. SQL은 연결이 열리고 요청이 도착한 뒤의 일이고, 듣는 프로그램이 없으면 보통 바로 거부됩니다.'},
  {ask: '한동안 요청이 없다가 첫 호출만 가끔 connection reset이 납니다. 시도해 볼 것은?', opts: ['connect timeout을 늘린다', '클라이언트 풀의 유휴 연결 유지 시간을 서버보다 짧게 둔다', 'UDP로 바꾼다'], ans: 1, why: '쉬는 동안 상대가 연결을 닫았는데 클라이언트가 그 연결을 다시 쓴 상황과 맞습니다. 클라이언트가 먼저 버리면 새 연결을 엽니다.'},
]} />

## 영상으로 보기

- [연결지향형 TCP 프로토콜: TCP 3Way Handshake](https://www.youtube.com/watch?v=Ah4-MWISel8): 따라하면서 배우는 IT, 약 14분

<details>
<summary>더 깊이: 연결 닫기, TIME_WAIT, 흐름 제어, 참고한 문서</summary>

**닫기.** 정상 종료는 양쪽이 각각 `FIN`을 보내고 `ACK`를 받습니다. `RST`는 즉시 끊는 신호입니다.

**TIME_WAIT.** 먼저 닫은 쪽은 늦게 도착하는 패킷이 새 연결에 섞이지 않도록 그 연결 정보를 한동안 남겨 둡니다. 연결을 짧게 자주 여는 프로그램에서는 이 상태가 많이 쌓입니다. 연결 재사용이 가장 먼저 할 대책입니다.

**흐름 제어와 혼잡 제어.** 받는 쪽은 한 번에 받을 수 있는 양을 알려 주고, 보내는 쪽은 유실이 보이면 속도를 줄입니다.

**QUIC**은 UDP 위에 재전송과 암호화를 다시 만든 방식이며 HTTP/3가 씁니다.

참고한 문서

- RFC 9293 (TCP): https://www.rfc-editor.org/rfc/rfc9293
- uvicorn 설정: https://uvicorn.dev/settings/
- HTTPX timeout: https://www.python-httpx.org/advanced/timeouts/

</details>
