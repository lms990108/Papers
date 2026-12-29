---
title: 프록시와 로드밸런서 (proxy and load balancer)
sidebar_position: 8
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ProxyDirection from '@site/src/components/viz/cs/net/ProxyDirection';
import Term from '@site/src/components/Term';

프록시는 요청을 대신 받아 다른 곳으로 넘기는 중계 프로그램입니다. <Term>로드밸런서</Term>는 넘길 서버가 여러 대일 때 나눠 보냅니다. 실서비스의 요청은 앱에 도착하기 전에 이런 중계를 한 번 이상 거치고, 그래서 앱만 보면 설명되지 않는 일이 생깁니다.

이런 상황에서 쓰입니다.

- 앱 서버를 여러 대로 늘리고 주소 하나로 받을 때
- HTTPS 인증서를 앱 대신 앞단에서 처리할 때
- 사내망에서 `HTTPS_PROXY`를 설정해야 외부 API가 불릴 때
- 앱 로그의 접속 IP가 전부 같은 값일 때

## 문제점

API 서버가 한 대면 그 서버가 곧 한계이고, 죽으면 서비스가 멈춥니다. 두 대로 늘리면 클라이언트가 어느 주소를 불러야 할지, 한 대가 죽었을 때 누가 알려 줄지가 문제가 됩니다. 클라이언트마다 서버 목록을 관리하게 하는 대신, 앞에 하나를 두고 거기서 고르게 합니다.

## 정방향과 역방향

<ProxyDirection />

<Term>정방향 프록시</Term>는 클라이언트 편입니다. 사내 PC가 바깥으로 나갈 때 거치며, 접속을 기록하고 막습니다. 많은 도구가 환경변수를 읽습니다.

```bash
export HTTPS_PROXY=http://proxy.example.com:3128
export NO_PROXY=localhost,127.0.0.1,.internal.example.com
```

`NO_PROXY`에 내부 주소를 빠뜨리면 사내 서비스 호출까지 프록시로 나가 실패합니다.

<Term>역방향 프록시</Term>는 서버 편입니다. 클라이언트는 프록시의 주소만 알고, 뒤에 서버가 몇 대인지 모릅니다. nginx, Envoy, 클라우드 로드밸런서, 쿠버네티스의 [Ingress](../../infra/cluster/ingress-gateway.md)가 이 자리에 있습니다. 아래는 모두 이쪽 이야기입니다.

## L4와 L7

| | <Term>L4</Term> | <Term>L7</Term> |
| --- | --- | --- |
| 보는 것 | IP, 포트 | 호스트, 경로, 헤더, 쿠키 |
| 나누는 단위 | 연결 | 요청 |
| 할 수 있는 일 | 빠르게 넘기기, TCP면 무엇이든 | 경로별 분배, 인증서 처리, 재시도, 헤더 추가 |

L4는 연결이 생길 때 서버를 한 번 고르고, 그 연결의 모든 요청이 같은 서버로 갑니다. [keep-alive](./tcp-udp.md)나 HTTP/2처럼 연결 하나를 오래 쓰면 요청이 한쪽에 몰릴 수 있습니다. 요청마다 나누려면 L7이 필요합니다.

L7 프록시가 HTTP를 읽으려면 암호를 풀어야 합니다. 프록시에서 인증서로 [TLS](./tls.md)를 풀고 뒤로는 HTTP로 넘기는 것을 <Term>TLS 종료</Term>라고 합니다.

## 나누는 방법

- <Term>라운드로빈</Term>: 1번, 2번, 3번 순서로 돌립니다.
- <Term>least connections</Term>: 지금 처리 중인 것이 가장 적은 서버에 보냅니다.

차이는 요청마다 걸리는 시간이 다를 때 납니다. 서버 A는 40초짜리 LLM 요청 3개를 처리 중이고 B는 0개라고 합시다. 새 요청 두 개가 오면 라운드로빈은 순서대로 A와 B에 하나씩 보내 A가 4개가 됩니다. least connections는 둘 다 B로 보내 A 3개, B 2개가 됩니다.

## health check

<Term>health check</Term>는 프록시가 서버에 주기적으로 요청해 살아 있는지 확인하는 일입니다. 보통 `GET /healthz`가 200을 주면 정상으로 봅니다. 정해진 횟수를 실패하면 목록에서 빼고, 다시 성공하면 넣습니다. 정상 서버가 하나도 없으면 [503](./http.md)이 나갑니다.

검사 주소에 DB나 외부 API 호출까지 넣으면, 그 의존성이 잠깐 느려질 때 모든 서버가 동시에 빠질 수 있습니다. 이 서버에 요청을 보내도 되는지를 가볍게 답하게 만듭니다.

## sticky session

로그인 상태를 앱 메모리에 두면 다음 요청이 다른 서버로 갈 때 로그인이 풀립니다. <Term>sticky session</Term>은 쿠키나 IP를 보고 같은 서버로 계속 보내 이를 막습니다. 다만 부하가 고르지 않게 되고, 그 서버가 죽으면 상태도 사라집니다. 상태를 Redis나 DB 같은 바깥에 두는 편이 낫습니다. LLM 서빙처럼 서버 안의 캐시를 다시 쓰려고 일부러 같은 곳에 보내기도 합니다.

## X-Forwarded-For

프록시가 서버에 새 연결을 열기 때문에, 앱이 보는 접속 IP는 프록시의 것입니다. 원래 IP는 프록시가 <Term>X-Forwarded-For</Term> 헤더에 적어 줍니다.

```text
X-Forwarded-For: 203.0.113.50, 10.0.1.7
```

왼쪽이 처음 클라이언트, 그 뒤가 거쳐 온 프록시입니다(설명용 값). 프록시는 받은 값 **뒤에** 덧붙이므로, 클라이언트가 가짜 값을 미리 넣어 보내면 맨 왼쪽은 거짓일 수 있습니다. IP로 접근을 제한한다면 내가 관리하는 프록시가 붙인 오른쪽부터 믿습니다. `X-Forwarded-Proto`는 원래 요청이 http였는지 https였는지 알려 줍니다.

nginx의 가장 작은 설정은 이렇습니다.

```nginx
upstream api {
    least_conn;
    server 10.0.1.11:8000;
    server 10.0.1.12:8000;
}
server {
    listen 80;
    location / {
        proxy_pass http://api;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## 흔한 실수

- **프록시의 제한을 잊습니다.** nginx는 요청 본문 크기 기본 제한이 1MB라 파일 업로드가 413으로 막히고, 응답 대기 기본값이 60초라 긴 요청이 504가 됩니다.
- **앞단 IP를 사용자 IP로 기록합니다.** rate limit을 IP로 걸면 모든 사용자가 한 명으로 묶입니다.

## 정리

1. 정방향 프록시는 클라이언트 대신, 역방향 프록시는 서버 대신
2. L4는 연결 단위, L7은 요청 단위로 분배
3. 분배와 상태
   - 처리 시간이 들쭉날쭉하면 least connections
   - health check로 죽은 서버 제외
   - 상태는 서버 밖에 두는 것이 우선, sticky session은 차선
4. 원래 IP는 `X-Forwarded-For`, 믿을 범위를 정해야 함

## 퀴즈

<Quiz items={[
  {ask: 'gRPC 클라이언트 하나가 L4 로드밸런서 뒤의 서버 3대를 부르는데 한 대만 바쁩니다. 이유는?', opts: ['health check가 실패해서', '연결 하나에 모든 요청이 실려 처음 고른 서버로만 감', '라운드로빈은 gRPC를 지원하지 않아서'], ans: 1, why: 'gRPC는 HTTP/2 연결 하나를 오래 씁니다. L4는 연결이 생길 때만 고르므로 요청 단위 분배가 필요하면 L7을 씁니다.'},
  {ask: '서버를 두 대로 늘렸더니 로그인이 자꾸 풀립니다. 근본적인 해결은?', opts: ['세션을 두 서버가 함께 보는 저장소에 둔다', 'health check 간격을 늘린다', 'X-Forwarded-For를 지운다'], ans: 0, why: '세션이 한 서버의 메모리에만 있어 다른 서버가 모릅니다. 공용 저장소에 두면 어느 서버로 가도 됩니다.'},
]} />

## 영상으로 보기

- [제이미의 Forward Proxy, Reverse Proxy, Load Balancer](https://www.youtube.com/watch?v=YxwYhenZ3BE): 우아한테크, 약 11분

<details>
<summary>더 깊이: 로드밸런서 자체의 이중화, 참고한 문서</summary>

**로드밸런서도 한 대면 단일 장애점**입니다. 여러 대를 두고 DNS나 가상 IP로 넘기며, 클라우드 로드밸런서는 이것을 대신 해 줍니다.

**배포와 drain.** 서버를 내릴 때는 새 요청을 먼저 끊고 처리 중인 요청이 끝나기를 기다립니다. 그냥 끄면 사용자에게 502가 갑니다.

참고한 문서

- nginx upstream: https://nginx.org/en/docs/http/ngx_http_upstream_module.html
- nginx proxy 설정: https://nginx.org/en/docs/http/ngx_http_proxy_module.html
- RFC 7239 (Forwarded 헤더): https://www.rfc-editor.org/rfc/rfc7239

</details>
