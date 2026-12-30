---
title: Dockerfile 작성 (Dockerfile)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerExecShellSignal from '@site/src/components/viz/infra/docker/DockerExecShellSignal';

<Term>Dockerfile</Term>은 컨테이너 이미지를 만드는 순서를 적은 텍스트 파일입니다. 어떤 이미지에서 출발해, 무슨 파일을 넣고, 무엇을 설치하고, 컨테이너가 뜨면 무엇을 실행할지 위에서부터 적습니다. `docker build`가 이 파일을 읽어 이미지를 만듭니다.

이런 상황에서 쓰입니다.

- **내가 만든 API를 처음 이미지로 만들 때**
- **남이 만든 Dockerfile을 읽고 고쳐야 할 때**
- **`docker stop`이 늘 10초 걸리고 처리 중인 요청이 끊길 때**
- **이미지에 `.env`나 `.git`이 들어간 것을 발견했을 때**

## 배경

Python이 든 컨테이너를 띄우고 안에 들어가 라이브러리를 설치한 뒤 코드를 복사하면 `summary-api`는 돕니다. 하지만 그 결과는 그 컨테이너의 쓰기 층에만 있습니다. 다른 서버에서 같은 것을 만들려면 친 명령을 기억해 다시 쳐야 합니다. Dockerfile은 이 명령들을 파일에 적어 두어, 누가 만들어도 같은 순서로 만들어지게 합니다. 파일은 git으로 코드와 함께 관리합니다.

## 한 줄씩 완성하기

폴더에 `app.py`와 `requirements.txt`(쓸 라이브러리 목록)가 있다고 합시다. 먼저 출발점을 고르고 코드를 넣습니다.

```dockerfile
# 출발점 이미지(base image). Python이 설치돼 있음
FROM python:3.12-slim
# 이후 명령을 실행할 폴더. 없으면 만듦
WORKDIR /app
# build context의 파일을 이미지로 복사
COPY requirements.txt .
# 빌드할 때 실행하고 결과를 이미지에 남김
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
```

`FROM`의 이미지를 <Term>base image</Term>라고 합니다. `RUN`은 **빌드할 때** 한 번 실행되고, 아래에서 볼 `CMD`는 **컨테이너를 띄울 때** 실행됩니다. 라이브러리 설치를 코드 복사보다 먼저 둔 이유는 [레이어와 빌드 캐시](./build-cache.md)에서 다룹니다.

이어서 실행 방법을 적으면 완성입니다.

```dockerfile
# 로그를 모아 두지 않고 바로 내보냄
ENV PYTHONUNBUFFERED=1
# root가 아닌 사용자를 만들어 그 사용자로 실행
RUN useradd --uid 1000 --create-home app
USER app
# 이 앱이 8000번을 쓴다는 표시
EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

```bash
docker build -t registry.example.com/team/summary-api:1.4.2 .
```

| 명령 | 뜻 | 주의 |
| --- | --- | --- |
| `ENV` | 환경 변수. 이미지에 남고 컨테이너에서도 보임 | `docker run -e`로 덮어씀 |
| `ARG` | 빌드할 때만 쓰는 값. `--build-arg`로 넘김 | 컨테이너에는 없음 |
| `EXPOSE` | 쓰는 포트를 적어 둠 | 포트를 열지는 않음. 여는 것은 `docker run -p` |
| `USER` | 이후 `RUN`과 컨테이너를 실행할 사용자 | 적지 않고 base image도 정하지 않았으면 root |

`ARG`는 `ARG PYTHON_VERSION=3.12`를 `FROM` 앞에 두고 `FROM python:${PYTHON_VERSION}-slim`처럼 씁니다. 비밀번호나 API 키는 `ARG`나 `ENV`로 넘기지 않습니다. 이미지와 빌드 기록에 남을 수 있습니다. 빌드 때 필요한 비밀값은 [레이어와 빌드 캐시](./build-cache.md)의 `--secret`을 씁니다.

## CMD와 ENTRYPOINT

둘 다 컨테이너가 뜰 때 실행할 것을 정합니다. 다른 점은 `docker run 이미지` 뒤에 무언가를 적었을 때입니다.

- `CMD`: **기본 명령**. 뒤에 적은 것이 `CMD` 전체를 바꿉니다.
- `ENTRYPOINT`: **고정 실행 파일**. 뒤에 적은 것은 그 뒤에 인자로 붙습니다. 이때 `CMD`는 기본 인자가 됩니다.

`ENTRYPOINT ["echo", "summary-api"]`와 `CMD ["--port", "8000"]`을 적은 시험 이미지 `demo`를 직접 만들어 실행한 결과입니다. `echo`라서 만들어진 명령줄이 그대로 찍힙니다.

```text
$ docker run --rm demo
summary-api --port 8000
$ docker run --rm demo --port 9000
summary-api --port 9000
```

앱 서버 이미지는 `CMD`만 적어도 충분합니다. 그러면 `docker run 이미지 python migrate.py`처럼 다른 명령을 쉽게 실행할 수 있습니다. 이미지가 도구 하나처럼 늘 같은 프로그램을 실행해야 하면 `ENTRYPOINT`를 씁니다. `ENTRYPOINT`를 바꿔 실행하려면 `--entrypoint` 옵션이 필요합니다.

## exec form과 shell form

`CMD`, `ENTRYPOINT`, `RUN`은 두 가지로 적습니다.

```dockerfile
# exec form: 프로그램을 바로 실행
CMD ["uvicorn", "app:app"]

# shell form: /bin/sh -c 로 실행
CMD uvicorn app:app
```

<Term>exec form</Term>은 JSON 배열이라 큰따옴표를 씁니다. <Term>shell form</Term>은 셸을 거치므로 `$PORT` 같은 변수를 바꿔 주고 `&&`를 쓸 수 있습니다. 대신 셸이 <Term>PID 1</Term>이 되고 앱은 그 자식이 될 수 있습니다. `docker stop`의 신호는 PID 1에만 가고 셸은 자식에게 넘기지 않습니다.

`nginx:alpine`에 SIGTERM을 받으면 정리하고 끝나는 스크립트 `app.sh`를 넣고, 두 형식으로 적어 `docker stop -t 10`으로 잰 결과입니다.

<DockerExecShellSignal />

셸에 따라 명령이 하나뿐이면 셸이 자신을 그 프로그램으로 바꾸기도 합니다. 이 시험에서도 `CMD /app.sh` 한 명령은 앱이 PID 1이 됐습니다. 셸의 종류에 기대지 않으려면 다음처럼 적습니다.

- `CMD`와 `ENTRYPOINT`는 exec form으로 씁니다.
- 변수 치환이나 준비 작업 때문에 셸이 필요하면 마지막 명령에 `exec`를 붙입니다. `exec`는 셸을 그 프로그램으로 바꿔 PID 1을 넘겨 줍니다.

```dockerfile
CMD ["sh", "-c", "exec uvicorn app:app --host 0.0.0.0 --port $PORT"]
```

## build context와 .dockerignore

`docker build` 끝의 `.`은 <Term>build context</Term>, 곧 빌드에 넘기는 폴더입니다. `COPY`는 이 안의 파일만 가져올 수 있습니다. `COPY . .`는 그 안의 것을 모두 담으므로 뺄 것은 같은 폴더의 `.dockerignore`에 적습니다.

30MB 데이터 폴더, `.git`, `.env`가 있는 폴더를 `COPY . .`로 직접 빌드해 비교했습니다.

```text
.dockerignore 없음
  transferring context: 30.01MB
  이미지의 /app: .env .git Dockerfile app.py data

.dockerignore 에 .git, .env, data 를 적음
  transferring context: 109B
  이미지의 /app: .dockerignore Dockerfile app.py
```

빌드가 가벼워지는 것보다 중요한 점은 `.env`의 비밀값이 이미지에 들어가지 않는다는 것입니다. Python 프로젝트라면 `.venv`, `__pycache__`도 적습니다.

## 흔한 실수

- **명령과 같은 줄에 주석 달기.** Dockerfile의 `#`은 줄 맨 앞에서만 주석입니다. 명령 뒤에 적으면 명령의 일부로 읽힙니다.
- **`RUN cd /app`으로 폴더를 옮기기.** 다음 `RUN`은 다시 원래 위치에서 시작합니다. `WORKDIR`를 씁니다.
- **서버를 `RUN uvicorn ...`으로 띄우기.** `RUN`은 빌드 중에 실행돼 빌드가 끝나지 않습니다.
- **`--host 127.0.0.1`로 듣기.** 컨테이너 밖에서 온 연결을 받지 못합니다. `0.0.0.0`으로 듣습니다.

## 정리

1. Dockerfile은 이미지를 만드는 순서
   - `RUN`은 빌드할 때, `CMD`·`ENTRYPOINT`는 컨테이너를 띄울 때
2. `ENV`는 이미지에 남고 `ARG`는 빌드에만 씀
   - 비밀값은 둘 다 쓰지 않음
3. `CMD`는 바뀌는 기본 명령, `ENTRYPOINT`는 고정 실행 파일
4. 신호가 앱에 전달되게 exec form, 셸이 필요하면 `exec`
5. `.dockerignore`로 build context에서 불필요한 파일과 비밀값 제외

## 퀴즈

<Quiz items={[
  {ask: 'Dockerfile 마지막 줄이 CMD python migrate.py && uvicorn app:app --host 0.0.0.0 입니다. 배포 때마다 docker stop이 10초 걸립니다. 어떻게 고칩니까?', opts: ['EXPOSE 8000을 추가한다', 'docker stop -t 30으로 늘린다', 'uvicorn 앞에 exec를 붙인다'], ans: 2, why: '셸이 PID 1로 남으면 SIGTERM이 uvicorn에 전달되지 않습니다. exec로 uvicorn이 셸을 대신하게 합니다. 시간을 늘리면 더 오래 기다릴 뿐입니다.'},
  {ask: '같은 이미지로 가끔 python migrate.py만 실행하고, 평소에는 서버를 띄우려 합니다. 알맞은 작성은 무엇입니까?', opts: ['서버 실행 명령을 CMD에 적는다', '서버 실행 명령을 RUN에 적는다', '서버 실행 명령 전체를 ENTRYPOINT에 적는다'], ans: 0, why: 'CMD는 docker run 뒤에 적은 명령으로 바뀝니다. ENTRYPOINT였다면 python migrate.py가 서버 명령의 인자로 붙습니다.'},
]} />

## 영상으로 보기

- [도커 : 이미지 만드는 법 - Dockerfile & build](https://www.youtube.com/watch?v=0kQC19w0gTI): 생활코딩, 약 18분
- [도커파일(Dockerfile) 작성하기 -이론편-](https://www.youtube.com/watch?v=8p9RvxVOQEY): 어라운드 허브 스튜디오, 약 10분

<details>
<summary>더 깊이: COPY와 ADD, base image가 정한 값, 참고한 문서</summary>

**`COPY`와 `ADD`.** `ADD`는 URL에서 받기, 압축 파일 풀기 같은 일을 더 합니다. 파일을 복사만 할 때는 `COPY`를 씁니다.

**base image의 `CMD`.** base image에 `CMD`가 있어도 내 Dockerfile에서 `ENTRYPOINT`를 새로 적으면 그 `CMD`는 비워집니다.

**`STOPSIGNAL`.** 앱이 SIGTERM이 아닌 신호로 정상 종료한다면 Dockerfile에 `STOPSIGNAL`을 적습니다. 공식 nginx 이미지는 SIGQUIT을 씁니다. 그래서 위 시험 이미지에는 `STOPSIGNAL SIGTERM`을 적었습니다.

참고한 문서

- Dockerfile reference: https://docs.docker.com/reference/dockerfile/
- Build context: https://docs.docker.com/build/concepts/context/
- Building best practices: https://docs.docker.com/build/building/best-practices/

</details>
