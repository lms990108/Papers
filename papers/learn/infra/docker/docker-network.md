---
title: 도커 네트워크 (Docker network)
sidebar_position: 6
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerNetworkPaths from '@site/src/components/viz/infra/docker/DockerNetworkPaths';

컨테이너는 기본 설정에서 자기만의 IP 주소와 <Term>포트</Term>를 가집니다. 바깥에서 컨테이너에 접속하는 길, 컨테이너끼리 부르는 길은 따로 열어야 합니다. 도커 네트워크는 이 길을 정하는 기능입니다.

이런 상황에서 쓰입니다.

- **컨테이너는 떠 있는데 브라우저로 접속이 안 될 때**
- **API 컨테이너가 DB 컨테이너에 `localhost`로 접속하다 실패할 때**
- **컨테이너에서 내 PC에 떠 있는 프로그램을 불러야 할 때**
- **방화벽에서 막은 포트가 밖에서 열려 있을 때**

## 문제점

`summary-api`와 `db`를 컨테이너 두 개로 띄웠습니다. API 설정에는 내 PC에서 개발하던 그대로 DB 주소가 `localhost:5432`라고 적혀 있습니다. API는 `Connection refused`를 내고 DB에 접속하지 못합니다. DB는 멀쩡히 떠 있는데도 그렇습니다.

<DockerNetworkPaths />

컨테이너마다 [네트워크 namespace](../../cs/os/container-isolation.md)가 따로라서, 컨테이너 안의 `localhost`는 **그 컨테이너 자신**입니다. API 컨테이너 안의 5432번 포트에는 듣고 있는 프로그램이 없습니다. 그림의 빨간 화살표가 이 길입니다. DB에 가려면 DB 컨테이너의 주소나 이름을 적어야 합니다.

## 컨테이너끼리: 사용자 정의 네트워크

도커를 설치하면 `bridge`라는 <Term>bridge 네트워크</Term>가 하나 있고, `--network`를 적지 않은 컨테이너는 모두 여기에 붙습니다. 호스트 안의 가상 스위치에 컨테이너를 꽂은 모양입니다. 컨테이너마다 `172.17.0.2` 같은 내부 IP를 받습니다.

그런데 이 기본 네트워크에서는 컨테이너 **이름**으로 서로를 찾지 못합니다. nginx 컨테이너를 `papers-docker-b-api`라는 이름으로 띄우고 다른 컨테이너에서 불러 본 결과입니다.

```text
# 기본 bridge, 이름으로
wget: bad address 'papers-docker-b-api'

# 기본 bridge, 내부 IP(172.17.0.2)로
<title>Welcome to nginx!</title>
```

IP는 컨테이너를 다시 만들면 바뀔 수 있어 설정 파일에 적기 어렵습니다. 그래서 네트워크를 하나 만들고 함께 넣습니다. 이렇게 만든 네트워크에서는 도커의 내장 <Term>DNS</Term>가 컨테이너 이름을 IP로 바꿔 줍니다.

```bash
docker network create summary-net

docker run -d --name db --network summary-net \
  -e POSTGRES_PASSWORD=<PASSWORD> \
  -v summary-db:/var/lib/postgresql/data \
  postgres:17

docker run -d --name summary-api --network summary-net \
  -p 8000:8000 \
  -e DB_HOST=db -e DB_PORT=5432 \
  registry.example.com/team/summary-api:1.4.2
```

API는 이제 `db:5432`로 접속합니다. 여기서 `db`의 포트는 컨테이너 안의 포트 5432입니다. DB에는 `-p`를 주지 않았다는 점을 봅니다. 같은 네트워크의 컨테이너끼리는 포트를 열지 않아도 통신합니다.

이름 찾기는 컨테이너 안의 설정 파일에서 확인됩니다. 사용자 정의 네트워크에 붙은 컨테이너의 `/etc/resolv.conf`에는 `nameserver 127.0.0.11`이 적혀 있고, 이 주소가 도커의 내장 DNS입니다. 이름이 주소로 바뀌는 과정은 [DNS](../../cs/network/dns.md)에 있습니다. [Docker Compose](./docker-compose.md)는 이런 네트워크를 자동으로 만들어 서비스 이름으로 부를 수 있게 합니다.

네트워크를 나누면 막는 효과도 있습니다. 서로 다른 사용자 정의 네트워크의 컨테이너는 내부 IP로 바로 통신할 수 없습니다.

## 바깥에서 안으로: -p

컨테이너의 내부 IP는 호스트 바깥에서 알 수 없습니다. <Term>포트 연결</Term>(`-p`)은 호스트의 포트로 들어온 접속을 컨테이너의 포트로 넘깁니다.

```text
-p 8080:8000
   │    └─ 컨테이너 포트: 앱이 듣는 번호
   └────── 호스트 포트: 바깥에서 접속하는 번호
```

`-p 8080:8000`이면 브라우저는 `http://<HOST>:8080`으로 접속하고 앱은 8000에서 받습니다. 같은 이미지를 두 개 띄울 때는 컨테이너 포트는 같게 두고 호스트 포트만 `8080`, `8081`로 다르게 합니다. Dockerfile의 `EXPOSE 8000`은 어느 포트를 쓰는지 적어 두는 표시일 뿐 포트를 열지 않습니다.

`-p`가 있어도 접속이 안 되는 흔한 원인은 앱이 `127.0.0.1`에서만 듣는 경우입니다. 호스트에서 넘어온 접속은 컨테이너의 바깥쪽 네트워크 장치로 들어오는데, 앱은 컨테이너 자신에게서 온 것만 받기 때문입니다. nginx를 `127.0.0.1:80`에서만 듣게 설정해 직접 확인하면 이렇게 갈립니다.

```text
# 컨테이너 안에서
ok
# 호스트에서 -p로 연 포트에
curl: (52) Empty reply from server
```

컨테이너 안의 앱은 `0.0.0.0`(모든 네트워크 장치)에서 듣게 합니다. `uvicorn --host 0.0.0.0`, `gunicorn -b 0.0.0.0:8000`이 그 설정입니다. 주소와 포트의 뜻은 [IP와 포트](../../cs/network/ip-port.md)에 있습니다.

## -p가 여는 범위

`-p 8000:8000`처럼 호스트 쪽 IP를 적지 않으면 호스트의 **모든** 주소(`0.0.0.0`)에 엽니다. 같은 사내망의 다른 사람도, 공인 IP가 있는 서버라면 인터넷에서도 접속할 수 있습니다.

리눅스 서버에서는 ufw로 그 포트를 막아도 소용없을 수 있습니다. 도커는 포트를 열면서 <Term>방화벽</Term> 규칙을 직접 만들고, 컨테이너로 가는 패킷은 ufw가 검사하는 지점에 가기 전에 방향이 바뀝니다. 공식 문서도 도커와 ufw가 함께 잘 맞지 않는다고 적습니다.

같은 서버 안에서만 쓰는 포트는 앞에 `127.0.0.1:`을 붙입니다.

```bash
docker run -d -p 127.0.0.1:8000:8000 registry.example.com/team/summary-api:1.4.2
```

```text
$ docker port <CONTAINER_NAME>
80/tcp -> 127.0.0.1:18931
```

(위 출력은 nginx 컨테이너를 `-p 127.0.0.1:18931:80`으로 띄워 확인한 것입니다.) 서비스를 외부에 공개할 때는 앞단에 [리버스 프록시](../../cs/network/proxy-load-balancer.md)를 두고 그 포트만 열고, API는 `127.0.0.1`에 묶거나 프록시와 같은 네트워크에 넣어 `-p` 없이 둡니다. DB에 `-p 5432:5432`를 붙이기 전에는 정말 호스트 밖에서 접속해야 하는지 먼저 따집니다.

## 컨테이너에서 호스트로

내 PC에 직접 띄운 모델 서버를 컨테이너 안의 API가 불러야 할 때가 있습니다. 여기서도 `localhost`는 컨테이너 자신이라 안 됩니다. `host.docker.internal`이라는 이름을 씁니다.

```bash
# Docker Desktop(맥, 윈도우): 그대로 됨
curl http://host.docker.internal:8000

# 리눅스 서버: 이름을 직접 등록해야 함
docker run --add-host=host.docker.internal:host-gateway <IMAGE_NAME>:<TAG>
```

리눅스에서 `host-gateway`는 도커가 보는 호스트의 내부 주소입니다. 호스트의 프로그램이 `127.0.0.1`에서만 듣고 있으면 이 길로는 접속할 수 없으니 그 프로그램이 듣는 주소도 확인합니다.

## 실무에서 보이는 모습

접속이 안 될 때는 바깥에서 안쪽으로 한 단계씩 확인합니다.

```bash
docker port <CONTAINER_NAME>                     # 어느 호스트 주소와 포트에 열렸나
docker logs <CONTAINER_NAME>                     # 앱이 어느 주소에서 듣는다고 하나
docker network inspect <NETWORK_NAME>            # 두 컨테이너가 같은 네트워크에 있나
```

순서대로 정리한 시나리오와 네트워크 진단용 컨테이너 쓰는 법은 [Docker 실무](../practice/docker.md)에 있습니다. 여러 서버에 걸친 컨테이너를 이름으로 부르는 일은 쿠버네티스의 [Service](../kubernetes/service.md)가 맡습니다.

## 흔한 실수

- **컨테이너끼리 호스트 포트로 부르기**: `-p 5433:5432`로 DB를 열었어도 같은 네트워크의 API는 `db:5432`로 접속합니다. 5433은 바깥에서 쓰는 번호입니다.
- **`-p` 순서를 바꿔 적기**: 왼쪽이 호스트, 오른쪽이 컨테이너입니다.
- **기본 bridge에서 이름이 안 된다고 `--link`를 찾기**: 오래된 기능입니다. 사용자 정의 네트워크를 만듭니다.

## 정리

1. 컨테이너의 `localhost`는 자기 자신
   - 다른 컨테이너는 이름으로, 호스트는 `host.docker.internal`로
2. 이름으로 찾기는 사용자 정의 네트워크에서
   - 기본 `bridge`에서는 IP로만 통신
3. `-p 호스트:컨테이너`로 바깥에 열기
   - 앱은 컨테이너 안에서 `0.0.0.0`에서 들어야 함
4. IP를 안 적은 `-p`는 모든 주소에 공개
   - ufw 규칙을 지나치지 않고 열릴 수 있으므로, 내부용은 `127.0.0.1:`

## 퀴즈

<Quiz items={[
  {ask: 'db를 -p 5433:5432로 띄우고 API를 같은 사용자 정의 네트워크에 넣었습니다. API의 DB 접속 주소로 맞는 것은 무엇입니까?', opts: ['localhost:5433', 'db:5433', 'db:5432'], ans: 2, why: '같은 네트워크의 컨테이너는 컨테이너 이름과 컨테이너 쪽 포트로 접속합니다. 5433은 호스트에서 접속할 때 쓰는 번호이고, localhost는 API 컨테이너 자신입니다.'},
  {ask: '공인 IP가 있는 우분투 서버에서 ufw로 8000을 막고 -p 8000:8000으로 관리용 API를 띄웠습니다. 서버 안에서만 쓰려면 무엇을 합니까?', opts: ['-p 127.0.0.1:8000:8000으로 다시 띄운다', 'ufw를 한 번 껐다 켠다', 'Dockerfile의 EXPOSE를 지운다'], ans: 0, why: '도커가 만든 규칙은 ufw 검사 전에 패킷을 컨테이너로 보냅니다. 여는 주소를 127.0.0.1로 좁혀야 밖에서 접속할 수 없습니다. EXPOSE는 포트를 열지도 닫지도 않습니다.'},
]} />

## 영상으로 보기

- [생활코딩 Docker 입문수업 - 5. 네트워크](https://www.youtube.com/watch?v=SJFO2w5Q2HI): 생활코딩, 약 8분
- [[따배도] 9-1. 컨테이너간 통신(네트워크) - 이론편](https://www.youtube.com/watch?v=jOX80bXND2w): TTABAE-LEARN, 약 20분

<details>
<summary>더 깊이: -p의 동작, 다른 네트워크 방식, 참고한 문서</summary>

**-p가 하는 일.** 리눅스의 도커는 iptables(또는 nftables)에 <Term>NAT</Term> 규칙을 넣어, 호스트 포트로 온 패킷의 목적지를 컨테이너의 내부 IP와 포트로 바꿉니다. ufw가 검사하는 `INPUT` 경로에 가기 전에 `nat` 표에서 방향이 바뀌므로 ufw 규칙이 적용되지 않습니다.

**127.0.0.1에 묶을 때의 버전.** Docker Engine 28.0.0보다 오래된 버전에서는 같은 L2 구간(같은 스위치에 연결된 장비)에서 `127.0.0.1`로 연 포트에 접근할 수 있는 문제가 있었습니다. 서버의 버전을 확인합니다.

**맥과 윈도우.** Docker Desktop은 리눅스 VM 안에서 컨테이너를 돌리고, `-p`로 연 포트를 호스트에 이어 줍니다. 컨테이너의 내부 IP(`172.17.x.x`)는 맥에서 바로 접속할 수 없습니다.

**다른 방식.** `--network host`는 격리 없이 호스트의 네트워크를 그대로 씁니다. 이때 `-p`는 무시됩니다. `--network none`은 loopback만 있는 컨테이너를 만듭니다.

참고한 문서

- bridge 네트워크: https://docs.docker.com/engine/network/drivers/bridge/
- 포트 연결: https://docs.docker.com/engine/network/port-publishing/
- 방화벽과 ufw: https://docs.docker.com/engine/network/packet-filtering-firewalls/
- Docker Desktop 네트워크: https://docs.docker.com/desktop/features/networking/networking-how-tos/

</details>
