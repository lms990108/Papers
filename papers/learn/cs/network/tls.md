---
title: TLS와 인증서 (TLS and certificates)
sidebar_position: 7
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import TlsHandshake from '@site/src/components/viz/cs/net/TlsHandshake';
import Term from '@site/src/components/Term';

TLS는 TCP 연결 위에서 상대를 확인하고 내용을 암호화하는 약속입니다. `https://`의 `s`가 이것입니다. 중간에서 엿듣거나 내용을 바꾸지 못하게 합니다. 접속한 서버가 그 도메인의 주인인지도 확인합니다.

이런 상황에서 쓰입니다.

- 서비스에 HTTPS를 붙일 때
- `certificate verify failed` 오류를 읽어야 할 때
- 사내 CA를 쓰는 환경에서 파이썬이나 Node 앱이 접속에 실패할 때
- 서비스끼리 서로를 확인하도록 mTLS를 설정할 때

## 문제점

[공개 키 암호](./public-key.md)를 쓰면 서버가 공개 키를 보내 암호화를 시작할 수 있습니다. 그런데 그 공개 키가 정말 `api.example.com`의 것인지는 알 수 없습니다. 중간에 있는 누군가가 자기 공개 키를 대신 보내면, 클라이언트는 그 사람과 암호화해서 통신하게 됩니다. 암호화만으로는 부족하고 **누구와** 암호화하는지를 확인해야 합니다.

## 인증서와 신뢰 사슬

<Term k="TLS 인증서">인증서</Term>는 "이 공개 키의 주인은 `api.example.com`이다"라고 적고 <Term>인증 기관</Term>(CA)이 서명한 파일입니다. 안에는 이런 것이 들어 있습니다.

- 유효한 이름 목록(<Term>SAN</Term>)
- 서버의 공개 키
- 유효 기간
- 서명한 CA의 이름과 서명

클라이언트가 모든 서버를 알 수는 없습니다. 대신 믿는 CA의 목록이 운영체제나 브라우저에 미리 들어 있습니다. 맨 위의 root CA는 보통 서버 인증서에 직접 서명하지 않고 중간 CA에게 맡깁니다. 그래서 서명이 층층이 이어지는 <Term>신뢰 사슬</Term>이 됩니다.

```text
서버 인증서 (api.example.com)
  └ 서명: 중간 CA
       └ 서명: root CA   ← 내 컴퓨터의 신뢰 목록에 있음
```

클라이언트는 아래에서 위로 서명을 하나씩 검증합니다. 서버는 자기 인증서와 **중간 인증서까지** 함께 보내야 합니다. root는 클라이언트의 목록에 이미 있습니다. 실제 사슬은 아래 명령으로 볼 수 있습니다.

```bash
openssl s_client -connect example.com:443 -servername example.com </dev/null
```

## 핸드셰이크 순서

인증서를 받았다는 것만으로는 부족합니다. 인증서는 공개된 파일이라 누구나 복사할 수 있습니다. 서버는 짝이 되는 비밀 키의 주인임을 서명으로 보여야 합니다.

<TlsHandshake />

양쪽은 각자 만든 키 조각을 교환해 같은 <Term>대칭 키</Term>를 계산합니다. 조각을 엿들어도 그 키는 만들 수 없습니다(키 합의 방식). 인증서의 키는 지금 대화 상대가 진짜 서버임을 보이는 서명에 씁니다. 이름이 담긴 첫 메시지(<Term>SNI</Term>)를 보고 서버는 여러 도메인 중 맞는 인증서를 고릅니다.

## 오류 읽기

아래는 임시 사설 CA를 만들고 이 맥의 로컬 서버에 `curl`로 접속해 얻은 메시지입니다.

| 메시지 | 뜻 | 확인할 것 |
| --- | --- | --- |
| `certificate has expired` | 유효 기간이 지남 | 갱신 여부, 갱신 후 서버가 새 파일을 읽었는지, 클라이언트 시계 |
| `no alternative certificate subject name matches target host name` | 접속한 이름이 SAN에 없음 | 주소를 IP나 다른 이름으로 적지 않았는지 |
| `unable to get local issuer certificate` | 믿는 CA까지 사슬이 이어지지 않음 | 사설 CA인지, 서버가 중간 인증서를 빠뜨렸는지 |

파일의 내용은 이렇게 봅니다.

```bash
openssl x509 -in server.crt -noout -subject -issuer -dates -ext subjectAltName
```

브라우저에서는 되는데 코드에서만 `unable to get local issuer certificate`가 나는 경우가 있습니다. 서버가 중간 인증서를 빠뜨려도 브라우저는 스스로 보충하기도 하고, 앱은 운영체제와 다른 CA 목록을 쓰기도 하기 때문입니다.

## 사설 CA

사내 서비스는 회사가 만든 CA로 서명하는 일이 많습니다. 그 CA는 기본 목록에 없으니 클라이언트에게 알려 줘야 합니다.

| 도구 | 설정 |
| --- | --- |
| curl | `--cacert ca.crt` |
| Python requests | 환경변수 `REQUESTS_CA_BUNDLE` |
| Node.js | 환경변수 `NODE_EXTRA_CA_CERTS` |

`REQUESTS_CA_BUNDLE`은 지정한 파일이 기본 목록을 대신합니다. 공개 사이트도 부른다면 공개 CA와 사설 CA를 합친 파일을 줍니다. 컨테이너에는 호스트의 CA 목록이 따라오지 않으므로 이미지나 마운트로 넣습니다. 클러스터에서 발급하고 배포하는 방법은 [cert-manager](../../infra/ecosystem/cert-manager.md)에 있습니다.

## mTLS

보통의 TLS는 클라이언트가 서버만 확인합니다. <Term>mTLS</Term>는 서버도 클라이언트의 인증서를 요구합니다. 핸드셰이크에서 서버가 인증서를 요청하면 클라이언트가 인증서와 서명을 보냅니다. 서비스끼리 통신할 때 비밀번호 없이 상대를 확인할 수 있습니다.

```bash
curl --cacert ca.crt --cert client.crt --key client.key https://api.example.com/
```

클라이언트 인증서를 빠뜨리면 연결 자체가 TLS alert로 끊깁니다. 오류 문구는 라이브러리마다 다릅니다.

## 흔한 실수

- **`verify=False`나 `curl -k`로 넘깁니다.** 암호화는 되지만 상대 확인이 사라져 중간자를 막지 못합니다. CA 파일을 지정하는 것이 해결입니다.
- **만료를 알림 없이 둡니다.** 자동 갱신을 걸고 남은 기간을 감시합니다.
- **HTTPS면 내용까지 안전하다고 여깁니다.** 프록시에서 [TLS 종료](./proxy-load-balancer.md)를 하면 그 뒤는 평문일 수 있습니다.

## 정리

1. TLS는 상대 확인 + 암호화
2. 인증서
   - 이름과 공개 키를 CA가 서명
   - 서버 → 중간 CA → 믿는 root로 이어져야 통과
3. 오류
   - 만료, 이름 불일치, 모르는 CA를 메시지로 구별
   - 검증을 끄지 않고 CA를 알려 줌
4. mTLS는 양쪽이 인증서를 제시

## 퀴즈

<Quiz items={[
  {ask: 'https://10.0.3.15로 접속하니 이름 불일치 오류가 납니다. 인증서의 SAN에는 api.example.com만 있습니다. 해결은?', opts: ['인증서 검증을 끈다', 'api.example.com 이름으로 접속하게 한다', '클라이언트 시계를 맞춘다'], ans: 1, why: '클라이언트는 접속에 쓴 이름이나 IP가 SAN에 있는지 봅니다. 이름으로 부르고 DNS가 그 IP를 답하게 하면 됩니다.'},
  {ask: '브라우저에서는 정상인데 다른 서버의 curl에서만 unable to get local issuer certificate가 납니다. 공인 CA 인증서를 씁니다. 가능성이 큰 원인은?', opts: ['서버가 중간 인증서를 함께 보내지 않음', '인증서가 만료됨', '서버의 비밀 키가 클라이언트에 없음'], ans: 0, why: '브라우저는 빠진 중간 인증서를 스스로 보충할 때가 있지만 curl은 사슬을 잇지 못합니다. 만료라면 브라우저도 거부합니다. 서버의 비밀 키는 클라이언트에 있으면 안 됩니다.'},
]} />

## 영상으로 보기

- [비대칭키가 인터넷 환경에서 사용되는 기본 원리](https://www.youtube.com/watch?v=jyZ7TQaFy_o): 널널한 개발자 TV, 약 8분

<details>
<summary>더 깊이: TLS 1.2와의 차이, 인증서 수명, 참고한 문서</summary>

**TLS 1.3**은 1.2보다 왕복이 하나 적고, 인증서가 암호화된 구간에서 전달됩니다. 예전 설명에 자주 나오는 "클라이언트가 대칭 키를 서버의 공개 키로 암호화해 보낸다"는 방식(RSA 키 교환)은 1.3에서 없어졌습니다. 지금은 양쪽의 임시 키 조각으로 합의해서, 나중에 서버의 비밀 키가 새어도 예전 통신을 풀 수 없습니다.

**SNI는 평문**입니다. 암호화된 연결이어도 어느 도메인에 접속하는지는 중간에서 보일 수 있습니다.

**인증서 수명**은 계속 짧아지는 추세라 손으로 갈아 끼우기보다 ACME 같은 자동 발급을 씁니다.

참고한 문서

- RFC 8446 (TLS 1.3): https://www.rfc-editor.org/rfc/rfc8446
- RFC 5280 (X.509): https://www.rfc-editor.org/rfc/rfc5280
- curl TLS 검증: https://curl.se/docs/sslcerts.html

</details>
