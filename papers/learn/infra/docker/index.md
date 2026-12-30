---
title: 도커 (Docker)
sidebar_position: 0
---

도커는 앱과 그 앱이 쓰는 라이브러리를 이미지 하나로 묶어, 어느 서버에서나 같은 모습으로 띄우는 도구입니다. 컨테이너를 처음 쓰는 사람도 따라올 수 있게 도커가 무엇인지부터 시작해 이미지를 만들고, 데이터를 남기고, 여러 컨테이너를 잇고, 서버에서 운영하는 데까지 다룹니다. 쿠버네티스도 여기서 만든 이미지를 띄우므로, 쿠버네티스가 처음이면 이 글들을 먼저 읽습니다.

모든 페이지가 같은 예제를 따라갑니다. 문서를 요약하는 API `summary-api`를 이미지로 만들고, 데이터베이스 `db`와 함께 띄웁니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 이미지, 컨테이너, 도커가 서로 무슨 관계인지 모르겠다 | [도커 개요](./docker-overview.md) |
| `docker run`을 했는데 바로 꺼진다, 서버를 재부팅했더니 컨테이너가 없다 | [컨테이너 실행과 수명](./container-run.md) |
| Dockerfile을 어디서부터 써야 할지, `CMD`와 `ENTRYPOINT`가 어떻게 다른지 모르겠다 | [Dockerfile 작성](./dockerfile.md) |
| 코드 한 줄을 고쳤는데 빌드가 몇 분씩 걸린다, 이미지가 너무 크다 | [레이어와 빌드 캐시](./build-cache.md) |
| 컨테이너를 다시 만들었더니 데이터가 사라졌다, 볼륨에 쓰기 권한이 없다 | [도커 볼륨](./docker-volume.md) |
| 컨테이너에서 `localhost`로 DB에 접속이 안 된다 | [도커 네트워크](./docker-network.md) |
| 띄울 컨테이너가 여러 개라 `docker run`을 매번 길게 친다 | [Docker Compose](./docker-compose.md) |
| 서버에 올려 둔 컨테이너가 메모리나 디스크를 다 쓴다 | [서버에서 운영하기](./docker-production.md) |
| 도커로 충분한지, 쿠버네티스로 옮겨야 하는지 모르겠다 | [도커에서 쿠버네티스로](./docker-to-kubernetes.md) |

## 읽는 순서

1. [도커 개요](./docker-overview.md): 명령 한 줄이 컨테이너가 되기까지, 이미지와 컨테이너와 레지스트리
2. [컨테이너 실행과 수명](./container-run.md): `docker run` 읽기, 뜨고 멈추고 사라지는 과정, 재시작 정책
3. [Dockerfile 작성](./dockerfile.md): 이미지 만드는 순서 적기, `CMD`와 `ENTRYPOINT`
4. [레이어와 빌드 캐시](./build-cache.md): 빌드를 빠르게, 이미지를 작게
5. [도커 볼륨](./docker-volume.md): 컨테이너를 지워도 남는 데이터
6. [도커 네트워크](./docker-network.md): 밖에서 들어오는 포트, 컨테이너끼리의 이름
7. [Docker Compose](./docker-compose.md): 여러 컨테이너를 파일 하나로 띄우기
8. [서버에서 운영하기](./docker-production.md): 자원 제한, 로그, 권한, 디스크
9. [도커에서 쿠버네티스로](./docker-to-kubernetes.md): 서버 한 대로 부족해지는 때와 개념 대응

## 함께 볼 글

- [Docker 명령어와 시나리오](../practice/docker.md): 이미지를 서버에 배포하고 되돌리기, 오류 문구로 원인 찾기, 명령어별 옵션
- [컨테이너와 이미지](../kubernetes/container-image.md): 레지스트리, tag와 digest, 여러 CPU용 이미지
- [컨테이너 격리](../../cs/os/container-isolation.md): 컨테이너를 만드는 리눅스 기능인 namespace와 cgroup
