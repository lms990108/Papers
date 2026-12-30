---
title: 컨테이너 실행과 수명 (container lifecycle)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerContainerLifecycle from '@site/src/components/viz/infra/docker/DockerContainerLifecycle';

`docker run`은 이미지로 <Term>컨테이너</Term>를 만들어 시작하는 명령입니다. 컨테이너는 켜 두는 컴퓨터가 아니라 프로세스 하나를 중심으로 생기고 끝납니다. 이 점을 알면 "띄우자마자 꺼지는" 일이나 "고쳐 둔 파일이 사라지는" 일의 이유가 보입니다.

이런 상황에서 쓰입니다.

- **`docker run`을 했는데 곧바로 `Exited`가 될 때**
- **배포할 때 컨테이너를 멈추는 데 매번 10초가 걸릴 때**
- **서버를 재부팅한 뒤 API가 떠 있지 않을 때**
- **설정 값을 이미지를 다시 만들지 않고 바꿔 넣을 때**

## 문제점

서버에 접속해 `docker run registry.example.com/team/summary-api:1.4.2`를 쳤습니다. 터미널이 로그로 가득 차고 다른 명령을 칠 수 없습니다. 창을 닫고 다음 날 보니 API가 응답하지 않습니다. 로그를 보려고 컨테이너 안의 파일을 고쳐 두었는데 컨테이너를 새로 만들자 그 파일도 없습니다.

모두 컨테이너의 수명을 정하는 규칙에서 나온 일입니다. 명령 한 줄에 무엇을 적었는지부터 읽습니다.

## docker run 한 줄 읽기

```bash
docker run -d --name summary-api -p 8000:8000 \
  -e DATABASE_HOST=db --restart unless-stopped \
  registry.example.com/team/summary-api:1.4.2
```

| 조각 | 뜻 |
| --- | --- |
| `-d` | <Term>분리 실행</Term>. 뒤에서 돌리고 터미널은 바로 돌려받음 |
| `--name summary-api` | 컨테이너 이름. 뒤의 명령에서 이 이름을 씀 |
| `-p 8000:8000` | 서버의 8000번(앞)으로 온 연결을 컨테이너의 8000번(뒤)으로 보냄. [도커 네트워크](./docker-network.md) |
| `-e DATABASE_HOST=db` | 환경 변수(프로세스가 시작할 때 받는 이름과 값) |
| `--restart unless-stopped` | 재시작 정책 |
| 마지막 인자 | 이미지. 이 뒤에 더 적으면 컨테이너에서 실행할 명령이 됨 |

옵션은 이미지 이름 **앞**에 적습니다. 뒤에 적은 `-d`는 도커가 아니라 컨테이너 안의 명령에 넘어갑니다.

## 상태와 수명

컨테이너는 만들어진 상태(`created`), 실행 중(`running`), 끝난 상태(`exited`)를 오갑니다. 상태가 바뀌는 동안 그 컨테이너의 <Term>쓰기 층</Term>이 어떻게 되는지 함께 봅니다.

<DockerContainerLifecycle />

컨테이너를 시작할 때 실행한 프로세스가 주 프로세스이고 컨테이너 안에서는 <Term>PID 1</Term>이 됩니다. 컨테이너는 이 프로세스가 끝나면 함께 끝납니다. 아래는 `nginx:alpine` 이미지의 명령을 바꿔 직접 실행한 결과입니다. 괄호 앞의 숫자가 <Term>종료 코드</Term>입니다.

```text
$ docker run --name demo nginx:alpine echo "요약 끝"
요약 끝
$ docker ps -a --filter name=demo --format '{{.Status}}'
Exited (0) Less than a second ago
```

`echo`는 글자를 찍고 끝나는 프로그램이라 컨테이너도 바로 끝났습니다. 웹 서버가 곧바로 `Exited`라면 서버 프로세스가 오류로 끝났거나, 프로그램이 자기 자신을 뒤로 보내고 먼저 끝난 것입니다. 컨테이너에서는 서버를 앞에서(foreground) 실행해야 합니다. 원인은 `docker logs <NAME>`으로 확인합니다.

## -d, -it, --rm

| 옵션 | 쓰는 때 |
| --- | --- |
| 없음 | 출력을 지금 터미널에서 보며 실행 |
| `-d` | 서버처럼 오래 도는 앱 |
| `-it` | 안에서 직접 명령을 칠 때. `-i`는 입력을 열어 두고 `-t`는 터미널을 붙임 |
| `--rm` | 끝나면 컨테이너를 자동으로 지움. 한 번 쓰고 버릴 실행 |

예를 들어 `docker run --rm -it python:3.12-slim bash`는 셸에 들어갔다가 `exit`하면 컨테이너까지 없어집니다. 이미 떠 있는 컨테이너에 들어갈 때는 새로 띄우는 `run`이 아니라 `docker exec -it summary-api sh`를 씁니다.

## stop: 먼저 알리고, 안 끝나면 강제로

`docker stop`은 주 프로세스에 <Term>SIGTERM</Term>(정리하고 끝내라는 신호)을 보내고 10초를 기다립니다. 그래도 살아 있으면 <Term>SIGKILL</Term>(즉시 종료)을 보냅니다. 이미지에 `STOPSIGNAL`이 있으면 SIGTERM 대신 그 신호를 먼저 보내고, 대기 시간은 `-t`로 바꿉니다.

신호를 처리하지 않는 `sleep`을 주 프로세스로 두고 재면 10초를 다 기다립니다(직접 실행).

```text
$ docker run -d --stop-signal SIGTERM --name demo nginx:alpine sleep 100
$ time docker stop -t 10 demo      # 10.13초
$ docker inspect -f '{{.State.ExitCode}}' demo
137
```

137은 128 + 9, 곧 SIGKILL로 끝났다는 뜻입니다. 앱이 신호를 받지 못하는 흔한 이유는 [Dockerfile 작성](./dockerfile.md)에, 번호와 종료 코드는 [시그널과 종료 코드](../../cs/os/signal-exit-code.md)에 있습니다.

## 재시작 정책

`--restart`의 <Term>재시작 정책</Term>은 컨테이너가 끝났을 때 도커가 다시 띄울지 정합니다.

| 값 | 끝났을 때 | 도커(dockerd)가 다시 시작됐을 때 |
| --- | --- | --- |
| `no` (기본값) | 그대로 둠 | 그대로 둠 |
| `on-failure[:N]` | 종료 코드가 0이 아니면 다시 시작(N회까지) | 다시 띄우지 않음 |
| `always` | 다시 시작 | 다시 띄움 |
| `unless-stopped` | 다시 시작 | 직접 `stop`한 것은 빼고 다시 띄움 |

`docker stop`으로 직접 멈추면 그 자리에서는 어느 정책이든 다시 띄우지 않습니다. 시작하자마자 실패하는 컨테이너에 `on-failure:3`을 걸면 처음 한 번과 재시작 세 번, 모두 네 번 실행하고 멈춥니다(직접 실행).

```text
$ docker run -d --restart on-failure:3 --name demo nginx:alpine \
    sh -c 'echo "DB 연결 실패"; exit 1'
$ docker inspect -f '{{.State.Status}} restarts={{.RestartCount}}' demo
exited restarts=3
$ docker logs demo
DB 연결 실패
DB 연결 실패
DB 연결 실패
DB 연결 실패
```

## 환경 변수와 쓰기 층

같은 이미지를 개발과 운영에서 쓰려면 달라지는 값은 실행할 때 넣습니다. 하나씩은 `-e 이름=값`, 여러 개는 한 줄에 `이름=값` 하나를 적은 파일을 `--env-file app.env`로 넘깁니다. 비밀번호를 이미지에 넣으면 이미지를 받은 누구나 읽을 수 있습니다.

컨테이너 안에서 고친 파일은 쓰기 층에 남습니다. `nginx:alpine` 컨테이너의 `index.html`을 `v2`로 고치고 `stop`, `start` 하니 `v2`가 그대로였고, 지우고 새로 만드니 원래 페이지가 나왔습니다. `docker diff <NAME>`은 쓰기 층에서 바뀐 파일을 보여 줍니다. 남겨야 할 데이터는 [도커 볼륨](./docker-volume.md)에 둡니다.

## 흔한 실수

- **컨테이너 안에 들어가 코드를 고쳐 배포를 끝내기.** 다음에 새로 만들면 사라집니다. 이미지를 다시 만듭니다.
- **다시 띄울 때마다 `docker run`을 또 치기.** `run`은 새 컨테이너를 만듭니다. 멈춘 것을 살리려면 `docker start <NAME>`입니다.

## 정리

1. `docker run`은 컨테이너 생성과 시작
   - 옵션은 이미지 이름 앞, 뒤에 적은 것은 컨테이너의 명령
2. 컨테이너의 수명은 주 프로세스의 수명
   - `exited`가 되어도 지우기 전까지 남음
3. `stop`은 SIGTERM, 10초 뒤 SIGKILL
4. 재시작 정책은 기본이 `no`
   - 서버에서 계속 돌릴 앱은 `unless-stopped`나 `always`
5. 쓰기 층은 컨테이너를 지우면 사라짐

## 퀴즈

<Quiz items={[
  {ask: 'summary-api를 -d로만 띄웠습니다. 서버를 재부팅하니 API가 응답하지 않습니다. 가장 알맞은 조치는 무엇입니까?', opts: ['--rm을 붙여 띄운다', '--restart unless-stopped를 붙여 띄운다', 'EXPOSE 8000을 Dockerfile에 적는다'], ans: 1, why: '재시작 정책의 기본값은 no입니다. unless-stopped는 도커가 다시 시작될 때 직접 멈추지 않은 컨테이너를 다시 띄웁니다. 도커 자체가 부팅 때 켜지도록 돼 있어야 합니다.'},
  {ask: '운영 중인 컨테이너에 들어가 버그를 고치고 docker restart를 하니 잘 돕니다. 다음 배포에서 무슨 일이 생깁니까?', opts: ['고친 내용이 이미지에 반영돼 유지된다', '같은 컨테이너를 다시 쓰므로 유지된다', '새 컨테이너에는 고친 내용이 없어 버그가 돌아온다'], ans: 2, why: '고친 파일은 그 컨테이너의 쓰기 층에만 있습니다. 배포는 이미지로 새 컨테이너를 만듭니다.'},
]} />

## 영상으로 보기

- [생활코딩 Docker 입문수업 - 4. 컨테이너 run](https://www.youtube.com/watch?v=iLcUr0EQdrM): 생활코딩, 약 7분
- [왕초보도 따라하는 도커 기초 강의 4 도커 라이프사이클 이해하기](https://www.youtube.com/watch?v=1SPsdXzAtDE): 재즐보프, 약 5분

<details>
<summary>더 깊이: PID 1과 --init, 참고한 문서</summary>

**PID 1의 특별한 점.** 리눅스는 컨테이너의 1번 프로세스에게, 처리 코드를 달지 않은 신호의 기본 동작(종료)을 적용하지 않습니다. 위의 `sleep`이 SIGTERM에 끝나지 않은 이유입니다. `docker run --init`을 쓰면 작은 init 프로그램이 1번이 되어 신호를 자식에게 넘깁니다.

**`-p`와 `-e`는 만들 때 정해집니다.** 이미 만든 컨테이너의 포트나 환경 변수는 바꿀 수 없어 지우고 새로 만듭니다. 재시작 정책은 `docker update --restart`로 바꿀 수 있습니다.

참고한 문서

- Running containers: https://docs.docker.com/engine/containers/run/
- Start containers automatically: https://docs.docker.com/engine/containers/start-containers-automatically/
- docker container stop: https://docs.docker.com/reference/cli/docker/container/stop/

</details>
