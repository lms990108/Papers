---
title: 서버에서 운영하기 (Docker in production)
sidebar_position: 8
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerProdNoLimits from '@site/src/components/viz/infra/docker/DockerProdNoLimits';

내 PC에서 잘 돌던 컨테이너를 서버에 올리면 몇 주, 몇 달을 쉬지 않고 돕니다. 그동안 메모리가 새고, 로그가 쌓이고, 누군가 앱의 약점을 찌를 수 있습니다. 도커의 기본 설정은 이런 일을 대부분 막아 주지 않아서 몇 가지를 직접 정해야 합니다.

이런 상황에서 쓰입니다.

- **첫 배포 전 점검**: `summary-api`를 서버에 올리기 전에 상한과 재시작 방법을 정합니다.
- **서버가 느려지거나 멈출 때**: 어느 컨테이너가 메모리나 디스크를 차지했는지 찾습니다.
- **보안 점검**: 앱이 뚫렸을 때 서버까지 넘어가지 않게 권한을 줄입니다.

## 문제점

`summary-api`에 큰 문서를 붙잡고 놓지 않는 버그가 있다고 합시다. 컨테이너에는 기본으로 메모리 상한이 없어서 서버의 메모리를 쓸 수 있는 만큼 씁니다. 같은 서버의 `db`까지 메모리가 모자라고, 리눅스가 프로세스를 골라 죽이는 일(<Term k="OOM(실무)">OOM</Term>)이 생기면 죽는 쪽이 `db`일 수도 있습니다. 로그도 기본 설정에서는 파일 하나에 끝없이 붙습니다.

<DockerProdNoLimits />

## 메모리와 CPU 상한

`docker run`에서는 `--memory 1g --cpus 1.5`로, compose에서는 `mem_limit: 1g`, `cpus: 1.5`로 겁니다. 이 상한은 리눅스의 <Term>cgroup</Term>이 지킵니다([컨테이너 격리](../../cs/os/container-isolation.md)). CPU를 넘게 쓰려 하면 느려질 뿐이지만 메모리를 넘으면 커널이 프로세스를 죽입니다.

상한 64MB를 걸고 메모리를 계속 먹는 명령을 실행해 봤습니다.

```bash
docker run --name <NAME> --memory 64m --memory-swap 64m nginx:alpine sh -c 'tail /dev/zero'
docker inspect -f 'exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' <NAME>
```

```text
exit=137 oom=true
```

종료 코드 137은 `SIGKILL`로 죽었다는 뜻이고([종료 코드](../../cs/os/signal-exit-code.md)), `oom=true`가 메모리 때문이었다고 알려 줍니다. `--memory`만 걸면 서버에 swap(디스크를 메모리처럼 쓰는 공간)이 있을 때 같은 크기만큼 swap을 더 쓸 수 있습니다. 위에서 두 값을 같게 준 것은 swap을 막으려는 것입니다.

상한은 평소 사용량을 `docker stats`로 본 뒤 여유를 두고 정합니다. 서버 한 대의 컨테이너 상한을 더한 값이 실제 메모리보다 작아야 서로 밀어내지 않습니다.

## 로그 회전

컨테이너가 화면에 출력한 내용은 도커가 파일로 저장합니다. 기본 방식인 `json-file`은 크기 제한이 없습니다. 파일이 일정 크기가 되면 새 파일로 넘어가고 오래된 것을 지우는 <Term>로그 회전</Term>을 켜야 합니다.

```yaml
    logging:
      driver: json-file
      options: {max-size: "10m", max-file: "3"}   # 10MB짜리 3개까지
```

이러면 이 컨테이너의 로그는 30MB 안팎에서 멈춥니다. 서버의 `/etc/docker/daemon.json`에 적어 모든 컨테이너의 기본값으로 둘 수도 있습니다. 이 기본값은 도커를 다시 시작한 뒤 **새로 만든 컨테이너**에만 적용되고, 도커를 다시 시작하면 컨테이너가 멈출 수 있으므로 시간을 정해 작업합니다.

## 죽었을 때와 답이 없을 때

`restart: unless-stopped`를 적으면 프로세스가 끝났을 때 도커가 다시 띄웁니다. 직접 멈춘 것은 그대로 둡니다([재시작 정책](./container-run.md)). 서버가 재부팅돼도 도커가 자동으로 켜지게 설치돼 있으면 함께 올라옵니다.

재시작 정책은 프로세스가 **끝나야** 움직입니다. 프로세스는 살아 있는데 요청에 답하지 못하는 상태는 <Term>healthcheck</Term>로 알아냅니다. 그런데 도커 단독(compose 포함)에서는 unhealthy가 돼도 다시 띄우지 않습니다. 항상 실패하는 검사와 `--restart always`를 함께 걸고 20초 뒤에 본 결과입니다.

```text
health=unhealthy failing=9 restarts=0
```

검사가 9번 연달아 실패했지만 재시작 횟수는 0입니다. unhealthy는 표시일 뿐입니다. 감시 도구가 이 상태를 보고 알림을 보내게 하거나, 앱이 스스로 복구할 수 없다고 판단하면 종료하게 만듭니다. `summary-api`의 검사는 이렇게 적습니다. `python:slim` 같은 이미지에는 `curl`이 없으므로 파이썬으로 부릅니다.

```yaml
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/health', timeout=3)"]
      interval: 30s
      retries: 3
      start_period: 20s
```

## 권한 줄이기

컨테이너 안의 사용자는 이미지에서 따로 정하지 않으면 root(관리자)입니다. 앱에 약점이 있으면 공격자도 그 권한을 갖습니다. 세 가지를 줄입니다.

**일반 사용자로 실행합니다.** Dockerfile에 `USER`를 두거나([Dockerfile 작성](./dockerfile.md)) compose에 `user: "1000:1000"`을 적습니다. 마운트한 폴더를 그 UID가 쓸 수 있어야 합니다([볼륨](./docker-volume.md)).

**파일 시스템을 읽기 전용으로 둡니다.** `read_only: true`를 걸면 공격자가 파일을 심거나 코드를 바꾸기 어렵습니다. 앱이 꼭 써야 하는 임시 폴더만 `tmpfs`(메모리에 만드는 임시 저장 공간)로 열어 줍니다. nginx에 `--read-only`만 걸면 이렇게 죽습니다.

```text
nginx: [emerg] mkdir() "/var/cache/nginx/client_temp" failed (30: Read-only file system)
```

`/var/cache/nginx`와 `/var/run`을 `--tmpfs`로 열어 주자 정상으로 떴고, 다른 곳에 파일을 만드는 명령은 계속 거부됐습니다. 이렇게 오류 로그를 보며 필요한 경로만 엽니다.

**<Term>capability</Term>를 뺍니다.** root 권한을 잘게 나눈 조각입니다. 도커는 기본으로 일부만 주는데, 웹 API에는 그마저 대부분 필요 없습니다. `cap_drop: [ALL]`로 모두 뺍니다. 여기에 `security_opt: ["no-new-privileges:true"]`를 더하면 실행 중에 권한을 새로 얻는 것도 막습니다.

## docker.sock은 관리자 열쇠

`docker` 명령은 <Term>docker.sock</Term>이라는 파일로 도커에 일을 시킵니다. 모니터링이나 CI 도구를 붙이면서 이 파일을 컨테이너에 넣는 예가 흔합니다.

```yaml
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock   # 주의
```

이 컨테이너는 도커에게 무엇이든 시킬 수 있습니다. 서버의 `/` 폴더를 통째로 붙인 새 컨테이너를 만들 수 있으므로 사실상 서버의 관리자입니다. 끝에 `:ro`를 붙여도 파일로 보내는 요청은 막히지 않습니다. 꼭 필요한 도구에만 주고, 인터넷에서 요청을 받는 앱에는 주지 않습니다.

## 버전과 디스크

**tag를 고정합니다.** `latest`로 두면 다시 받을 때 무엇이 올라올지 모릅니다. `summary-api:1.4.2`처럼 적고, 올릴 때 파일의 숫자를 바꾼 뒤 `docker compose pull`, `docker compose up -d`를 합니다. 되돌릴 때는 숫자를 되돌립니다. 완전히 같은 이미지를 보장하려면 [digest](../kubernetes/container-image.md)를 씁니다. 베이스 이미지의 보안 수정은 저절로 반영되지 않으므로 주기적으로 다시 빌드합니다.

**디스크를 확인합니다.** 옛 이미지와 빌드 캐시가 쌓입니다. `docker system df`로 무엇이 큰지 먼저 봅니다. 지우는 순서와 주의할 명령은 [명령어와 시나리오](../practice/docker.md)에 있습니다.

## 한 파일에 모으면

```yaml
services:
  api:
    image: registry.example.com/team/summary-api:1.4.2
    restart: unless-stopped
    mem_limit: 1g
    cpus: 1.5
    user: "1000:1000"
    read_only: true
    tmpfs: ["/tmp"]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    logging:
      driver: json-file
      options: {max-size: "10m", max-file: "3"}
```

healthcheck와 포트는 위와 [compose](./docker-compose.md)의 설정을 더합니다. DB 이미지에 같은 값을 그대로 복사하면 뜨지 않을 수 있습니다. 서비스마다 하나씩 켜고 로그를 확인합니다.

## 흔한 실수

- **unhealthy면 알아서 재시작된다고 믿기**: 도커 단독에서는 표시만 바뀝니다.
- **daemon.json을 고치고 옛 컨테이너도 바뀐 줄 알기**: 컨테이너를 새로 만들어야 적용됩니다.
- **권한 오류가 나자 `privileged: true`를 켜기**: 거의 모든 격리를 풉니다. 어떤 파일이나 capability가 필요한지 찾습니다.

## 정리

1. 상한
   - 메모리를 넘으면 강제 종료(137), CPU를 넘으면 느려짐
2. 로그
   - 기본은 무제한, `max-size`와 `max-file`을 지정
3. 복구
   - 재시작 정책은 프로세스 종료에만 반응, unhealthy는 표시뿐
4. 권한
   - 일반 사용자, 읽기 전용, capability 제거, docker.sock은 주지 않기
5. 유지
   - tag 고정, 주기적 재빌드, 디스크 확인

## 퀴즈

<Quiz items={[
  {ask: 'summary-api가 Up (unhealthy) 상태로 30분째 요청에 답하지 않습니다. restart: unless-stopped가 걸려 있고 서버는 도커 compose만 씁니다. 어떻게 됩니까?', opts: ['retries를 넘겼으므로 곧 자동으로 재시작된다', '프로세스가 끝나지 않는 한 그대로이고, 사람이나 별도 감시 도구가 조치해야 한다', '컨테이너가 지워지고 같은 이름으로 새로 만들어진다'], ans: 1, why: '재시작 정책은 컨테이너의 프로세스가 끝났을 때만 움직입니다. 도커 단독의 healthcheck는 상태를 표시할 뿐입니다.'},
  {ask: '컨테이너가 종료 코드 137로 자꾸 죽고 inspect에 OOMKilled=true가 나옵니다. 가장 먼저 할 일은 무엇입니까?', opts: ['사용량을 확인해 상한이 너무 낮은지, 메모리가 새는지 본다', '재시작 정책을 always로 바꿔 문제를 해결한다', '로그 회전 크기를 늘린다'], ans: 0, why: 'OOMKilled는 메모리 상한을 넘었다는 뜻입니다. 정상 사용량이 상한보다 큰지, 시간이 갈수록 늘어나는지에 따라 상한을 올리거나 코드를 고칩니다. 재시작은 같은 일을 되풀이합니다.'},
]} />

## 영상으로 보기

- [[따배도] 7-1. Docker 컨테이너 리소스를 관리해야지 - 이론편](https://www.youtube.com/watch?v=7HA_00KNtbc): TTABAE-LEARN, 약 18분

<details>
<summary>더 깊이: rootless 모드, 기본 capability, local 로그 드라이버, 참고한 공식 문서</summary>

**<Term>rootless</Term> 모드**: 컨테이너 안 사용자만 바꾸는 것과 달리 도커 데몬 자체를 일반 사용자로 돌립니다. 데몬에 약점이 있어도 피해 범위가 그 사용자로 줄어듭니다. 별도로 설치 설정이 필요하고 일부 기능에 제약이 있습니다.

**기본 capability**: 도커 29.2에서 `nginx:alpine`의 첫 프로세스가 가진 값(`CapEff`)은 `00000000a80425fb`로 14개입니다. `--cap-drop ALL`을 붙이면 `0000000000000000`이 됩니다. 프로그램이 시작하면서 사용자를 바꾸는 이미지는 모두 빼면 뜨지 못할 수 있어, 필요한 것만 `cap_add`로 더합니다.

**`local` 로그 드라이버**: 공식 문서는 디스크가 차는 것을 막으려면 기본으로 회전하는 `local` 드라이버를 권합니다. `json-file` 파일을 직접 읽는 수집기가 있다면 `json-file`에 회전 옵션을 둡니다.

참고한 문서(2026년 12월 기준)

- 자원 제한: https://docs.docker.com/engine/containers/resource_constraints/
- 로그 설정: https://docs.docker.com/engine/logging/configure/
- 재시작 정책: https://docs.docker.com/engine/containers/start-containers-automatically/
- 보안(데몬 접근, capability): https://docs.docker.com/engine/security/
- rootless: https://docs.docker.com/engine/security/rootless/

</details>
