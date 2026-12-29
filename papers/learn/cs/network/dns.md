---
title: 도메인 이름 시스템 (DNS)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import DnsLookup from '@site/src/components/viz/cs/net/DnsLookup';
import Term from '@site/src/components/Term';

<Term>DNS</Term>는 `api.example.com` 같은 이름을 IP 주소로 바꿔 주는 체계입니다. 앱 설정에는 이름을 적어 두고, 서버가 바뀌면 DNS의 답만 바꿉니다. 덕분에 클라이언트를 고치지 않고 서버를 옮길 수 있습니다.

이런 상황에서 쓰입니다.

- 서비스에 도메인을 연결할 때
- 서버를 옮겼는데 일부 사용자가 옛 서버로 갈 때
- `Could not resolve host`, `getaddrinfo ENOTFOUND` 오류가 날 때
- 같은 이름이 사내망과 밖에서 다른 IP로 나올 때

## 문제점

API 서버를 새 장비로 옮기고 DNS의 IP를 바꿨습니다. 내 PC에서는 새 서버로 가는데, 어떤 사용자와 어떤 서버는 한참 동안 옛 IP로 요청을 보냅니다. 바꾼 것은 원본 한 곳뿐이고, 답을 이미 받아 간 곳들은 각자 적어 둔 값을 계속 쓰기 때문입니다.

## 찾는 순서

이름 하나를 찾을 때는 가까운 곳부터 묻고, 모르면 위에서부터 안내를 받아 내려갑니다. 대신 묻고 다니는 서버를 <Term>resolver</Term>, 원본을 가진 서버를 <Term>네임서버</Term>라고 합니다.

<DnsLookup />

이름은 오른쪽부터 읽습니다. `api.example.com`은 `com` 안의 `example` 안의 `api`입니다. root 서버는 `.com`을 누가 맡는지만 알고, `.com` 서버는 `example.com`을 누가 맡는지만 압니다. 마지막 네임서버가 실제 IP를 답합니다. 평소에는 resolver의 캐시에 답이 있어 대부분 2번 단계에서 끝납니다.

## 자주 보는 레코드

| 레코드 | 내용 | 예 |
| --- | --- | --- |
| <Term>A 레코드</Term> | 이름 → IPv4 주소 | `api → 203.0.113.10` |
| AAAA | 이름 → IPv6 주소 | `api → 2001:db8::10` |
| <Term>CNAME</Term> | 이름 → 다른 이름 | `docs → mysite.hosting.example.net` |
| TXT | 임의의 글 | 도메인 소유 확인 |
| MX | 메일을 받을 서버 | `mail.example.com` |

CNAME은 별명입니다. 클라우드의 로드밸런서나 호스팅 서비스는 IP가 바뀔 수 있어서 IP 대신 이름을 줍니다. 그 이름을 CNAME으로 걸어 두면 뒤의 IP가 바뀌어도 내 설정은 그대로입니다. CNAME이 있는 이름에는 다른 레코드를 함께 둘 수 없어서, `example.com` 자체(도메인 꼭대기)에는 CNAME을 쓸 수 없습니다. 업체에 따라 ALIAS 같은 자체 기능으로 대신합니다.

## TTL: 얼마나 적어 두는가

답에는 <Term>DNS TTL</Term>(초)이 붙습니다. 받은 쪽은 그 시간 동안 다시 묻지 않습니다. TTL이 3600인 레코드를 10시에 바꿨다고 합시다.

```text
09:50  어떤 resolver가 물어봄 → 옛 IP를 3600초 저장
10:00  원본 레코드를 새 IP로 바꿈
10:30  같은 resolver → 캐시의 옛 IP를 답함 (네임서버에 묻지 않음)
10:50  TTL 만료 → 다시 물어 새 IP를 받음
```

"DNS가 전파되는 중"이라는 말은 각 캐시의 TTL이 다 지나기를 기다리는 중이라는 뜻입니다. 변경을 앞두고 있다면 미리 TTL을 60~300초로 줄이고, **예전 TTL만큼 기다린 뒤** 바꿉니다. 옮긴 뒤에도 옛 서버를 한동안 켜 둡니다.

"없는 이름"이라는 답도 저장됩니다. 레코드를 만들기 전에 조회해 보면, 만든 뒤에도 잠시 없다고 나올 수 있습니다.

## dig로 확인하기

아래는 이 맥에서 `dig www.github.com`을 실행한 결과 중 답 부분입니다. TTL과 IP는 시점과 위치에 따라 다릅니다.

```text
;; ANSWER SECTION:
www.github.com.   950   IN   CNAME   github.com.
github.com.       25    IN   A       20.200.245.247
```

각 줄은 이름, 남은 TTL, 클래스(`IN`), 종류, 값입니다. `www.github.com`은 `github.com`의 별명이고, `github.com`의 A 레코드가 IP입니다. TTL이 25라면 resolver가 25초 뒤에는 다시 묻는다는 뜻입니다.

```bash
dig api.example.com +short          # 값만
dig @1.1.1.1 api.example.com        # 특정 resolver에게 묻기
dig +trace api.example.com          # root부터 따라가기
```

`dig`는 `/etc/hosts`를 보지 않습니다. 그래서 `dig` 결과와 앱이 접속하는 IP가 다르면 hosts 파일이나 앱·OS의 캐시를 확인합니다.

## 컨테이너와 쿠버네티스 안에서

클러스터 안에는 자체 DNS가 있어 `agent-api` 같은 서비스 이름이 풀립니다. 이 이름은 클러스터 밖에서는 풀리지 않습니다. 검색 목록과 정식 이름은 [서비스](../../infra/kubernetes/service.md)에 있습니다.

## 흔한 실수

- **IP를 설정에 직접 적습니다.** 서버가 바뀔 때마다 모든 클라이언트를 고쳐야 합니다.
- **오래 사는 연결을 잊습니다.** 연결 풀의 연결은 처음 찾은 IP에 계속 붙어 있습니다. DNS를 바꿔도 연결을 새로 열 때까지 옛 서버로 갑니다([연결 풀](./tcp-udp.md)).
- **TTL을 바꾼 직후에 IP를 옮깁니다.** 예전 TTL로 저장한 캐시가 아직 남아 있습니다.

## 정리

1. DNS는 이름을 IP로 바꾸는 분산된 표
   - 캐시 → resolver → root → `.com` → 네임서버
2. 레코드
   - A는 IP, CNAME은 다른 이름
3. TTL
   - 만료 전까지 옛 답 사용
   - 옮기기 전에 TTL을 줄이고 예전 TTL만큼 대기

## 퀴즈

<Quiz items={[
  {ask: 'TTL 86400인 A 레코드를 내일 오전에 새 IP로 옮겨야 합니다. 옮기는 순간의 혼선을 줄이려면?', opts: ['옮긴 직후 TTL을 60으로 바꾼다', '지금 TTL을 60으로 줄이고 하루가 지난 뒤 옮긴다', '옮기자마자 옛 서버를 끈다'], ans: 1, why: '이미 저장된 캐시는 예전 TTL(하루)을 따릅니다. 미리 줄여 두고 그 시간이 지나야 모든 캐시가 짧은 TTL로 바뀝니다.'},
  {ask: 'dig로는 새 IP가 나오는데 내 앱만 옛 IP로 접속합니다. 확인할 곳이 아닌 것은?', opts: ['/etc/hosts의 고정 항목', '앱이 열어 둔 기존 연결', '.com 서버의 설정'], ans: 2, why: 'dig가 새 IP를 받았으니 DNS 원본과 위임은 정상입니다. hosts 파일은 dig가 보지 않고, 열린 연결은 다시 조회하지 않습니다.'},
]} />

## 영상으로 보기

- [DNS가 뭔가요? + 도메인, A Record, CName](https://www.youtube.com/watch?v=6fc9NAQkcv0): 얄팍한 코딩사전, 약 7분

<details>
<summary>더 깊이: 내부용 DNS, 조회 순서, 참고한 문서</summary>

**split-horizon DNS.** 사내 resolver는 `api.example.com`에 사설 IP를, 공개 DNS는 공인 IP를 답하도록 구성하기도 합니다. VPN을 켰을 때와 껐을 때 결과가 다른 이유가 될 수 있습니다.

**조회 순서.** 리눅스에서 hosts 파일과 DNS 중 무엇을 먼저 볼지는 `/etc/nsswitch.conf`의 `hosts` 줄이 정합니다. 흔한 기본값은 파일이 먼저입니다. resolver 주소는 `/etc/resolv.conf`에서 읽습니다.

**전송.** DNS 조회는 보통 UDP 53번을 쓰고, 답이 크면 TCP를 씁니다. 암호화한 방식으로 DoT와 DoH가 있습니다.

참고한 문서

- RFC 1034, 1035 (DNS): https://www.rfc-editor.org/rfc/rfc1034 , https://www.rfc-editor.org/rfc/rfc1035
- RFC 2308 (없는 이름의 캐시): https://www.rfc-editor.org/rfc/rfc2308

</details>
