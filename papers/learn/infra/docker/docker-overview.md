---
title: 도커 개요 (Docker)
sidebar_position: 1
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerRunPath from '@site/src/components/viz/infra/docker/DockerRunPath';

도커는 앱과 그 앱이 쓰는 라이브러리를 <Term>컨테이너 이미지</Term> 하나로 묶고, 그 이미지를 <Term>컨테이너</Term>로 띄우는 도구입니다. 컨테이너는 다른 프로세스와 격리한 채 실행하는 프로세스입니다. 이미지만 옮기면 어느 컴퓨터에서든 같은 파일과 같은 시작 명령으로 앱이 뜹니다.

이런 상황에서 쓰입니다.

- **개발 PC에서 만든 API를 서버에 올릴 때**: 서버에 Python과 라이브러리를 손으로 설치하지 않습니다.
- **DB를 잠깐 띄워 시험할 때**: PostgreSQL을 설치하지 않고 컨테이너로 띄웠다가 지웁니다.
- **팀원마다 환경이 다를 때**: 같은 이미지를 받아 씁니다.
- **쿠버네티스에 배포할 때**: 쿠버네티스가 띄우는 것도 여기서 만든 이미지입니다.

## 배경

문서를 요약하는 API `summary-api`를 내 PC에서 만들었다고 합시다. 내 PC에는 Python 3.12가 있고 PDF를 읽는 시스템 라이브러리도 언젠가 설치해 두었습니다. 서버에는 Python 3.10이 있고 그 라이브러리는 없습니다. 코드를 복사해 실행하니 시작하자마자 오류가 납니다. "내 PC에서는 되는데"라는 말이 나오는 상황입니다.

설치 문서를 적어 두어도 한 줄이 빠지거나, 같은 서버의 다른 앱이 다른 버전을 요구합니다. 앱이 기대하는 것은 코드만이 아니라 코드 아래의 파일 전부입니다. 도커는 그 파일들을 코드와 함께 이미지에 담아 옮깁니다. 운영체제의 커널(하드웨어와 프로세스를 관리하는 중심부)은 담지 않고 컨테이너를 돌리는 컴퓨터의 것을 씁니다.

## 이미지, 컨테이너, 레지스트리

| 이름 | 무엇인가 | `summary-api`라면 |
| --- | --- | --- |
| 이미지 | 파일과 실행 설정을 묶은 읽기 전용 꾸러미 | Python, 라이브러리, 코드, 시작 명령 |
| 컨테이너 | 이미지로 띄운 프로세스와 그 컨테이너만의 <Term>쓰기 층</Term> | 지금 요청을 받고 있는 서버 |
| <Term>레지스트리</Term> | 이미지를 올리고 내려받는 서버 | `registry.example.com` |

이미지 하나로 컨테이너를 여러 개 띄울 수 있습니다. 컨테이너가 파일을 고치면 이미지는 그대로이고 그 컨테이너의 쓰기 층만 바뀝니다. 이미지 이름 `registry.example.com/team/summary-api:1.4.2`는 앞에서부터 레지스트리 주소, 저장소, <Term>tag</Term>입니다.

세 가지는 아래 명령으로 이어집니다(설명용 예). Dockerfile은 이미지를 만드는 순서를 적은 파일이고 [Dockerfile 작성](./dockerfile.md)에서 다룹니다.

```bash
# 내 PC: Dockerfile로 이미지를 만들어 레지스트리에 올림
docker build -t registry.example.com/team/summary-api:1.4.2 .
docker push registry.example.com/team/summary-api:1.4.2

# 서버: 이미지를 받아 컨테이너로 띄움
docker run -d -p 8000:8000 registry.example.com/team/summary-api:1.4.2
```

tag와 내용 해시인 digest의 차이, CPU 종류별 이미지는 [컨테이너와 이미지](../kubernetes/container-image.md)에 있습니다.

## docker 명령이 컨테이너가 되기까지

`docker` 명령은 컨테이너를 직접 만들지 않는 <Term>CLI</Term>입니다. 일은 뒤에서 도는 프로그램들이 나눠 합니다. `docker run` 한 줄이 지나가는 순서를 그림으로 따라가 봅니다.

<DockerRunPath />

| 프로그램 | 하는 일 |
| --- | --- |
| `docker` | 명령을 API 요청으로 바꿔 보내고 결과를 보여 줌 |
| <Term>dockerd</Term> | 요청을 받아 이미지, 네트워크, 볼륨, 컨테이너를 관리 |
| <Term>containerd</Term> | 컨테이너의 생성, 시작, 중지를 관리 |
| <Term>shim</Term> | 컨테이너마다 하나씩 붙어 프로세스의 입출력과 종료 코드를 챙김 |
| <Term>runc</Term> | 격리 설정을 하고 프로세스를 시작한 뒤 끝남 |

`docker`와 `dockerd`, 그 사이의 API를 묶어 <Term>Docker Engine</Term>이라고 부릅니다. 나눠져 있어서 CLI는 다른 컴퓨터의 `dockerd`에 요청을 보낼 수도 있습니다. [컨테이너 격리](../../cs/os/container-isolation.md)에서 다루는 namespace(보이는 범위)와 cgroup(쓸 수 있는 양)을 실제로 설정하는 곳이 `runc`입니다.

nginx 컨테이너를 하나 띄우고 리눅스 쪽 프로세스 목록에서 관련 줄만 추리면 이렇게 나옵니다(Docker 29.2로 직접 실행, ID는 줄임). `PPID`는 부모 프로세스의 번호입니다.

```text
  PID  PPID  COMMAND
  215   107  /usr/bin/containerd --config ...
  240   107  /usr/local/bin/dockerd --config-file ...
42417     1  /usr/bin/containerd-shim-runc-v2 -namespace moby -id f5620b283f6d...
42441 42417  nginx: master process nginx -g daemon off;
```

nginx의 부모(`PPID` 42417)는 `dockerd`가 아니라 shim입니다. `runc`는 할 일을 마쳐 목록에 없습니다.

## 맥과 윈도우에서는 리눅스 VM 안에서 돕니다

리눅스 컨테이너는 리눅스 커널의 기능으로 만들어집니다. macOS에는 그 기능이 없으므로 Docker Desktop은 <Term>가상 머신</Term>으로 리눅스를 하나 띄우고, 그 안에서 `dockerd`와 컨테이너를 돌립니다. 윈도우에서 리눅스 컨테이너를 돌릴 때도 같습니다. 맥에서 직접 확인한 결과입니다.

```text
$ uname -sr
Darwin 25.6.0
$ docker run --rm nginx:alpine uname -sr
Linux 6.12.67-linuxkit
```

`docker version`도 `Client`는 `darwin/arm64`, `Server`는 `linux/arm64`로 나뉘어 나옵니다. 그래서 맥의 활성 상태 보기에는 컨테이너 안의 프로세스가 따로 보이지 않고, 컨테이너가 쓸 수 있는 메모리는 맥 전체가 아니라 VM에 나눠 준 만큼입니다.

## 정리

1. 도커는 앱과 필요한 파일을 이미지로 묶어 컨테이너로 띄움
   - 커널은 담지 않고 실행하는 컴퓨터의 것을 씀
2. 이미지, 컨테이너, 레지스트리
   - 이미지는 읽기 전용 꾸러미, 컨테이너는 그것으로 띄운 프로세스와 쓰기 층, 레지스트리는 이미지 보관소
3. 실행 경로: CLI, dockerd, containerd, shim, runc, 프로세스
   - `docker` 명령은 요청을 보낼 뿐이고 `runc`는 시작시킨 뒤 끝남
4. 맥과 윈도우의 리눅스 컨테이너는 리눅스 VM 안에서 실행

## 퀴즈

<Quiz items={[
  {ask: '서버에서 summary-api 컨테이너 안의 설정 파일을 고쳤습니다. 같은 이미지로 두 번째 컨테이너를 띄우면 그 파일은 어떻게 보입니까?', opts: ['고친 내용으로 보인다', '파일이 없어 시작에 실패한다', '이미지에 담긴 원래 내용으로 보인다'], ans: 2, why: '고친 내용은 첫 번째 컨테이너의 쓰기 층에만 있습니다. 이미지는 바뀌지 않습니다.'},
  {ask: '맥에서 docker 명령이 "Cannot connect to the Docker daemon" 오류를 냅니다. 먼저 확인할 것은 무엇입니까?', opts: ['Docker Desktop(리눅스 VM과 dockerd)이 떠 있는지', '이미지의 tag가 맞는지', '맥에 runc를 설치했는지'], ans: 0, why: 'docker CLI는 요청을 보낼 뿐이라 받아 줄 dockerd가 없으면 아무것도 하지 못합니다. 맥에서는 dockerd가 VM 안에 있습니다.'},
]} />

## 영상으로 보기

- [도커 한방에 정리 (모든 개발자들이 배워보고 싶어 하는 툴!) + 실습](https://www.youtube.com/watch?v=LXJhA3VWXFA): 드림코딩, 약 21분

<details>
<summary>더 깊이: 표준 규격, 참고한 문서</summary>

**OCI.** 이미지 형식과 컨테이너 실행 방법은 OCI(Open Container Initiative)라는 규격으로 정해져 있습니다. `runc`는 실행 규격을 구현한 프로그램입니다. 그래서 도커로 만든 이미지를 쿠버네티스 노드의 containerd가 그대로 띄웁니다.

**다른 런타임.** containerd는 `runc` 대신 gVisor나 Kata Containers처럼 격리가 더 강한 런타임을 쓰도록 설정할 수 있습니다.

참고한 문서

- What is Docker: https://docs.docker.com/get-started/docker-overview/
- Alternative container runtimes: https://docs.docker.com/engine/daemon/alternative-runtimes/
- runc: https://github.com/opencontainers/runc

</details>
