---
title: 인증과 인가 (authentication and authorization)
sidebar_position: 9
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import OauthPkce from '@site/src/components/viz/cs/net/OauthPkce';
import Term from '@site/src/components/Term';

<Term>인증</Term>은 요청한 쪽이 누구인지 확인하는 일이고, <Term>인가</Term>는 그 사람이 이 일을 해도 되는지 정하는 일입니다. API를 만들면 둘 다 필요하고, 남의 API를 부르면 둘 중 어느 쪽에서 막혔는지 알아야 합니다.

이런 상황에서 쓰입니다.

- 서비스에 로그인 기능을 붙일 때
- 에이전트가 사용자를 대신해 다른 서비스(캘린더, 저장소)를 써야 할 때
- 401과 403을 구별해 원인을 찾을 때
- API key를 발급하고 관리할 때

## 문제점

HTTP는 요청 하나하나가 따로입니다. 로그인에 성공해도 다음 요청에는 그 사실이 남지 않습니다. 매번 아이디와 비밀번호를 보내면 비밀번호가 자주 오가고 클라이언트가 저장해야 합니다. 그래서 한 번 확인한 뒤 **대신 내보일 증표**를 줍니다. 증표를 어떻게 만들고 확인할지가 방식의 차이입니다.

증표로 누구인지 알아낸 다음에는 권한을 따로 확인합니다. 보통 누구인지 모르면 401, 알지만 권한이 없으면 403을 돌려줍니다. "로그인한 사용자면 통과"만 검사하면 `GET /users/8/files`를 7번 사용자가 읽을 수 있습니다. 데이터마다 주인을 확인하는 것이 인가입니다.

## 세션 쿠키

서버가 로그인 정보를 자기 저장소에 적고, 그 번호(세션 ID)만 쿠키로 줍니다(<Term>세션 쿠키</Term>).

```text
HTTP/1.1 200 OK
Set-Cookie: session=fake-9f2c; HttpOnly; Secure; SameSite=Lax
```

브라우저는 다음 요청마다 쿠키를 자동으로 붙이고, 서버는 번호로 저장소를 찾아봅니다. 로그아웃은 서버에서 지우면 끝입니다. 대신 요청마다 저장소를 조회해야 하고, 서버가 여러 대면 저장소를 함께 써야 합니다. `HttpOnly`는 스크립트가 쿠키를 못 읽게, `Secure`는 HTTPS로만 보내게, `SameSite`는 다른 사이트에서 시작한 요청에 붙는 것을 제한합니다.

## JWT

<Term>JWT</Term>는 로그인 정보를 토큰 안에 담고 서명한 것입니다. 점으로 나뉜 세 조각입니다. 아래는 가짜 비밀값으로 이 글을 위해 만든 것입니다.

```text
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9
.eyJzdWIiOiJ1c2VyLTE3Iiwicm9sZSI6InZpZXdlciIsImV4cCI6MTc5ODUyNDAwMH0
.J4VkowhVc1Z_R-YGiohTRLBOxzjPKqO-pL2ep0RT9-I
```

앞 두 조각은 base64url로 글자만 바꾼 JSON이라 누구나 읽을 수 있습니다.

```text
header    {"alg":"HS256","typ":"JWT"}
payload   {"sub":"user-17","role":"viewer","exp":1798524000}
signature header와 payload에 키로 만든 서명
```

**암호화가 아니라 서명입니다.** 누가 `viewer`를 `admin`으로 고치면 서명 검증이 실패하지만, 내용을 읽는 것은 막지 못합니다. payload에 비밀번호나 개인정보를 넣지 않습니다.

서버는 저장소 조회 없이 키만으로 검증할 수 있습니다. `HS256`은 만드는 쪽과 검증하는 쪽이 같은 비밀값을 쓰고, `RS256`은 [비밀 키로 서명하고 공개 키로 검증](./public-key.md)해서 검증하는 서비스에 비밀 키를 나눠 주지 않습니다.

대가는 취소가 어렵다는 것입니다. 발급한 토큰은 `exp`까지 유효합니다. 그래서 수명을 짧게 두고, 새로 받는 용도의 refresh token을 서버가 관리합니다. 검증할 때는 서명뿐 아니라 만료(`exp`), 발급자(`iss`), 받는 대상(`aud`)을 확인하고, 허용할 `alg`를 코드에 고정합니다.

## OAuth 2.0과 PKCE

내 앱이 사용자의 캘린더를 읽어야 합니다. 사용자의 비밀번호를 받아 두는 것은 앱이 모든 것을 할 수 있게 되니 곤란합니다. <Term>OAuth 2.0</Term>은 사용자가 인증 서버에서 직접 로그인하고, 앱은 범위가 제한된 <Term>access token</Term>만 받게 합니다. 지금 권장되는 흐름은 authorization code에 <Term>PKCE</Term>를 더한 것입니다.

<OauthPkce />

code는 브라우저 주소를 거쳐 오므로 새어 나갈 수 있습니다. PKCE는 처음에 verifier의 해시만 보내 두고, token을 받을 때 원본을 요구해 code만으로는 쓸 수 없게 합니다. access token은 <Term>bearer token</Term>이라 가진 사람이 곧 사용자로 취급됩니다. 로그에 남기지 않습니다. MCP의 원격 서버 인증도 이 계열을 씁니다([MCP](../../ai/agent/mcp.md)).

## OIDC

OAuth 2.0은 "무엇을 해도 되는가"를 위한 것이라, 로그인한 사람이 누구인지 알려 주는 표준 형식이 없습니다. <Term>OIDC</Term>는 그 위에 ID token(JWT)을 더합니다. "Google로 로그인"이 이것입니다. ID token은 **내 앱이** 사용자를 알기 위한 것이고, API 호출에는 access token을 씁니다.

## API key

<Term>API key</Term>는 서비스가 발급한 긴 문자열입니다. 사람이 아니라 프로젝트나 앱을 알아보는 데 쓰며, LLM API가 대표적입니다.

```bash
curl https://api.example.com/v1/models \
  -H "Authorization: Bearer sk-fake-do-not-use"
```

만료가 없는 경우가 많아 새면 오래 악용됩니다. 브라우저나 모바일 앱에 넣지 않고 서버를 거쳐 부릅니다. 환경변수나 비밀값 저장소에 두고, 용도별로 나눠 발급해 하나만 폐기할 수 있게 합니다.

## 흔한 실수

- **JWT를 디코딩만 하고 믿습니다.** 서명을 검증하지 않으면 누구나 내용을 만들 수 있습니다.
- **화면에서 버튼을 숨기는 것으로 권한을 막습니다.** API를 직접 부르면 그만입니다. 서버에서 검사합니다.
- **직접 로그인 프로토콜을 만듭니다.** 검증된 라이브러리와 인증 서비스를 씁니다.

## 정리

1. 인증은 누구인지(401), 인가는 해도 되는지(403)
2. 증표의 방식
   - 세션: 서버가 저장, 취소 쉬움
   - JWT: 토큰에 내용과 서명, 조회 불필요, 취소 어려움
3. JWT는 읽을 수 있음. 서명은 변조만 막음
4. 대리 접근
   - OAuth 2.0 + PKCE로 access token
   - 로그인 확인은 OIDC의 ID token

## 퀴즈

<Quiz items={[
  {ask: 'JWT payload에 {"role":"user","ssn":"..."}를 담았습니다. HS256 서명이 있으니 안전합니까?', opts: ['예. 비밀값 없이는 내용을 못 읽는다', '예. 내용을 바꾸면 검증이 실패하므로 충분하다', '아니요. 누구나 payload를 읽을 수 있다'], ans: 2, why: '서명은 바꾸는 것을 막을 뿐 숨기지 않습니다. base64url만 풀면 주민번호가 그대로 보입니다.'},
  {ask: '로그인한 사용자가 /orders/1002를 열었는데 남의 주문이 보입니다. 빠진 것은?', opts: ['인증', '이 주문의 주인인지 보는 인가', 'HTTPS'], ans: 1, why: '누구인지는 확인됐습니다. 그 사용자가 1002번을 볼 수 있는지를 검사하지 않았습니다.'},
]} />

## 영상으로 보기

- [세션 VS. 토큰! JWT가 뭔가요?](https://www.youtube.com/watch?v=1QiOXWEbqYQ): 얄팍한 코딩사전, 약 15분
- [홍실의 OAuth 2.0](https://www.youtube.com/watch?v=Mh3LaHmA21I): 우아한테크, 약 11분

<details>
<summary>더 깊이: 토큰 저장 위치, client credentials, 참고한 문서</summary>

**브라우저의 저장 위치.** `localStorage`의 토큰은 페이지에 끼어든 스크립트(XSS)가 읽을 수 있습니다. `HttpOnly` 쿠키는 못 읽지만 자동으로 붙기 때문에 다른 사이트가 요청을 시키는 공격(CSRF)을 `SameSite`와 CSRF token으로 막아야 합니다. 서버가 token을 보관하고 브라우저에는 세션 쿠키만 주는 구성도 씁니다.

**사용자가 없는 호출.** 서버끼리의 배치 작업에는 OAuth의 client credentials 흐름을 씁니다. 앱 자신이 access token을 받습니다.

**권한 모델.** 역할에 권한을 묶는 RBAC이 흔합니다. 쿠버네티스의 예는 [RBAC](../../infra/cluster/rbac.md)에 있습니다.

참고한 문서

- RFC 7519 (JWT), RFC 8725 (JWT 권장 사항): https://www.rfc-editor.org/rfc/rfc7519 , https://www.rfc-editor.org/rfc/rfc8725
- RFC 6749 (OAuth 2.0), RFC 7636 (PKCE), RFC 9700 (보안 권장): https://www.rfc-editor.org/rfc/rfc6749 , https://www.rfc-editor.org/rfc/rfc7636 , https://www.rfc-editor.org/rfc/rfc9700
- OpenID Connect Core: https://openid.net/specs/openid-connect-core-1_0.html

</details>
