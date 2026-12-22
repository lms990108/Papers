---
title: Docker
sidebar_position: 1
mdx:
  format: mdx
---

실무에서 자주 쓰는 Docker 명령어입니다. 명령어를 누르면 설명과 사용 목적이 펼쳐집니다. 예제의 `ingest-api`는 컨테이너나 이미지 이름이니 내 것으로 바꿔 씁니다. 이미지와 tag의 개념은 [컨테이너와 이미지](../kubernetes/container-image.md)에 있습니다.

## 컨테이너 보기

<details className="command">
<summary>`docker ps`</summary>

**설명**: 지금 돌고 있는 컨테이너의 이름, 이미지, 뜬 시간, 연결된 포트를 보여 줍니다.

**사용 목적**: 서버에 접속하면 가장 먼저 칩니다. 컨테이너가 떠 있는지와 어느 포트로 열려 있는지를 확인합니다.

</details>

<details className="command">
<summary>`docker ps -a`</summary>

**설명**: 멈춘 컨테이너까지 모두 보여 줍니다. STATUS 칸의 `Exited (1)`에서 괄호 안 숫자가 종료 코드입니다.

**사용 목적**: 띄웠는데 `docker ps`에 안 보일 때 씁니다. 종료 코드 0은 정상 종료, 1은 대개 앱 오류, 137은 SIGKILL로 죽은 것이라 메모리 부족을 의심합니다.

</details>

<details className="command">
<summary>`docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'`</summary>

**설명**: 필요한 칸만 골라 표로 보여 줍니다.

**사용 목적**: 컨테이너가 많아 한 줄이 화면을 넘길 때 이름, 상태, 포트만 봅니다.

</details>

<details className="command">
<summary>`docker stats --no-stream`</summary>

**설명**: 컨테이너별 CPU, 메모리, 네트워크, 디스크 사용량을 한 번 찍습니다. `--no-stream`을 빼면 계속 갱신됩니다.

**사용 목적**: 서버가 느릴 때 어느 컨테이너가 자원을 많이 쓰는지 찾습니다.

</details>

<details className="command">
<summary>`docker top ingest-api`</summary>

**설명**: 컨테이너 안에서 도는 프로세스를 보여 줍니다.

**사용 목적**: gunicorn worker 수가 설정대로 떴는지 확인합니다. 이미지에 `ps`가 없어도 볼 수 있습니다.

</details>

<details className="command">
<summary>`docker port ingest-api`</summary>

**설명**: 컨테이너 포트가 호스트의 어느 포트에 연결됐는지 보여 줍니다.

**사용 목적**: 접속이 안 될 때 포트를 제대로 열었는지 확인합니다.

</details>

<details className="command">
<summary>`docker inspect ingest-api`</summary>

**설명**: 컨테이너의 전체 설정과 상태를 JSON으로 보여 줍니다. 환경 변수, 마운트, 네트워크, 재시작 정책이 모두 들어 있습니다.

**사용 목적**: 남이 띄운 컨테이너가 어떤 옵션으로 떴는지 알아낼 때 씁니다.

**주의**: 환경 변수에 넣은 비밀번호도 그대로 나오니 출력을 공유할 때 조심합니다.

</details>

<details className="command">
<summary>`docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' ingest-api`</summary>

**설명**: `inspect` 결과에서 원하는 값만 뽑습니다. 이 예는 메모리 부족으로 죽었는지와 종료 코드입니다.

**사용 목적**: 컨테이너가 갑자기 죽은 원인이 메모리인지 가립니다. 같은 방식으로 다른 값도 뽑습니다.

```bash
# 마운트만 보기
docker inspect -f '{{json .Mounts}}' ingest-api
# 재시작 정책만 보기
docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' ingest-api
```

</details>

## 로그와 접속

<details className="command">
<summary>`docker logs -f --tail 100 ingest-api`</summary>

**설명**: 최근 100줄을 보여 주고 새 로그를 계속 따라갑니다. `Ctrl+C`로 빠져나와도 컨테이너는 멈추지 않습니다.

**사용 목적**: 배포 직후 앱이 제대로 뜨는지 지켜봅니다. `--tail` 없이 치면 처음부터 전부 쏟아집니다.

</details>

<details className="command">
<summary>`docker logs --since 30m -t ingest-api`</summary>

**설명**: 최근 30분 로그만 시각을 붙여 보여 줍니다. `--since 2026-12-22T09:00:00`처럼 시각을 줘도 됩니다.

**사용 목적**: 장애가 난 시간대만 잘라 봅니다.

</details>

<details className="command">
<summary>`docker logs ingest-api 2>&1 | grep -i error`</summary>

**설명**: 로그에서 error가 든 줄만 찾습니다. `docker logs`는 표준 오류를 따로 내보내므로 `2>&1`로 합쳐야 `grep`에 모두 걸립니다.

**사용 목적**: 긴 로그에서 오류만 추립니다. 앞뒤 줄까지 보려면 `grep -i -C 5 error`로 씁니다.

</details>

<details className="command">
<summary>`docker exec -it ingest-api bash`</summary>

**설명**: 돌고 있는 컨테이너 안에서 셸을 엽니다. `bash`가 없는 이미지는 `sh`로 바꿉니다.

**사용 목적**: 컨테이너 안의 파일, 환경 변수, 네트워크를 직접 확인합니다.

**주의**: 안에서 고친 파일은 컨테이너를 새로 만들면 사라집니다. 고칠 내용은 이미지나 마운트한 파일에 반영합니다.

</details>

<details className="command">
<summary>`docker exec ingest-api env`</summary>

**설명**: 셸에 들어가지 않고 명령 하나만 실행합니다. 이 예는 환경 변수 목록입니다.

**사용 목적**: 설정값이 컨테이너에 제대로 들어갔는지 확인합니다.

</details>

<details className="command">
<summary>`docker exec -it -u root ingest-api sh`</summary>

**설명**: root 사용자로 셸을 엽니다.

**사용 목적**: 일반 사용자로 도는 컨테이너에서 권한 문제를 살펴보거나 진단 도구를 잠깐 설치할 때 씁니다.

</details>

<details className="command">
<summary>`docker cp ingest-api:/app/logs/app.log ./app.log`</summary>

**설명**: 컨테이너와 호스트 사이에서 파일을 복사합니다. 앞뒤를 바꾸면 호스트 파일을 컨테이너에 넣습니다.

**사용 목적**: 마운트하지 않은 로그나 덤프 파일을 꺼냅니다. 멈춘 컨테이너에서도 됩니다.

</details>

<details className="command">
<summary>`docker diff ingest-api`</summary>

**설명**: 이미지와 비교해 컨테이너 안에서 추가(A), 변경(C), 삭제(D)된 파일을 보여 줍니다.

**사용 목적**: 볼륨이 아닌 곳에 파일을 쓰고 있어 디스크가 차는지 확인합니다.

</details>

## 실행과 중지

<details className="command">
<summary>`docker run -d --name ingest-api -p 18083:18083 ingest-api:1.0`</summary>

**설명**: 이미지로 컨테이너를 만들어 백그라운드에서 띄웁니다. `-p`는 `호스트 포트:컨테이너 포트` 순서입니다.

**사용 목적**: compose 없이 컨테이너 하나를 바로 띄웁니다.

</details>

<details className="command">
<summary>`docker run -d --name ingest-api --env-file .env -v "$PWD/dump:/data/dump" ingest-api:1.0`</summary>

**설명**: 환경 변수를 파일로 넣고 호스트 폴더를 컨테이너에 붙입니다.

**사용 목적**: 설정과 데이터를 이미지 밖에 둡니다. 컨테이너를 지워도 `dump` 폴더는 남습니다.

</details>

<details className="command">
<summary>`docker run --rm -it --entrypoint sh ingest-api:1.0`</summary>

**설명**: 원래 시작 명령 대신 셸을 열고 빠져나오면 컨테이너를 지웁니다.

**사용 목적**: 뜨자마자 죽는 이미지의 안을 들여다봅니다. 파일이 제대로 복사됐는지, 패키지가 깔렸는지 확인합니다.

</details>

<details className="command">
<summary>`docker run -d --restart unless-stopped --memory 2g --cpus 1.5 ingest-api:1.0`</summary>

**설명**: 재시작 정책과 자원 상한을 걸어 띄웁니다. `unless-stopped`는 직접 멈춘 경우가 아니면 다시 띄웁니다.

**사용 목적**: 서버가 재부팅돼도 살아나게 하고 컨테이너 하나가 서버 메모리를 다 쓰지 못하게 합니다.

</details>

<details className="command">
<summary>`docker stop ingest-api`</summary>

**설명**: SIGTERM을 보내고 기본 10초를 기다린 뒤 그래도 살아 있으면 SIGKILL로 죽입니다.

**사용 목적**: 컨테이너를 정상 종료합니다. 처리 중인 요청이 길면 `-t 60`으로 기다리는 시간을 늘립니다.

</details>

<details className="command">
<summary>`docker start ingest-api`</summary>

**설명**: 멈춘 컨테이너를 처음 만들 때의 옵션 그대로 다시 띄웁니다.

**사용 목적**: `stop`했던 컨테이너를 되살립니다. 이미지나 옵션을 바꾸려면 지우고 `run`을 다시 해야 합니다.

</details>

<details className="command">
<summary>`docker restart ingest-api`</summary>

**설명**: 컨테이너를 멈췄다가 다시 띄웁니다.

**사용 목적**: 앱이 멎었거나 마운트한 설정 파일을 다시 읽혀야 할 때 씁니다. 새 이미지나 바뀐 환경 변수는 반영되지 않습니다.

</details>

<details className="command">
<summary>`docker kill ingest-api`</summary>

**설명**: 기다리지 않고 바로 SIGKILL을 보냅니다.

**사용 목적**: `stop`으로도 끝나지 않을 때 씁니다.

**주의**: 쓰던 파일이 깨질 수 있어 DB 컨테이너에는 되도록 쓰지 않습니다.

</details>

<details className="command">
<summary>`docker rm -f ingest-api`</summary>

**설명**: 컨테이너를 강제로 멈추고 지웁니다. `-f`가 없으면 멈춘 컨테이너만 지웁니다.

**사용 목적**: 같은 이름으로 새로 띄우기 전에 옛 컨테이너를 치웁니다.

**주의**: 볼륨이나 호스트 폴더에 두지 않은 데이터는 함께 사라집니다.

</details>

<details className="command">
<summary>`docker update --restart unless-stopped ingest-api`</summary>

**설명**: 컨테이너를 다시 만들지 않고 재시작 정책이나 자원 상한을 바꿉니다.

**사용 목적**: 재부팅 뒤 자동으로 뜨지 않는 컨테이너를 중단 없이 고칩니다.

</details>

## 이미지 빌드와 배포

<details className="command">
<summary>`docker build -t ingest-api:1.0 .`</summary>

**설명**: 현재 폴더의 Dockerfile로 이미지를 만들고 이름과 tag를 붙입니다.

**사용 목적**: 코드를 고친 뒤 새 이미지를 만듭니다. 다른 파일을 쓰려면 `-f Dockerfile.prod`를 붙입니다.

</details>

<details className="command">
<summary>`docker build --no-cache --pull -t ingest-api:1.0 .`</summary>

**설명**: 캐시를 쓰지 않고 base image도 새로 받아 빌드합니다.

**사용 목적**: 패키지를 새로 받아야 하는데 캐시 때문에 옛 버전이 들어갈 때 씁니다. 시간이 오래 걸리니 필요할 때만 씁니다.

</details>

<details className="command">
<summary>`docker build --progress=plain -t ingest-api:1.0 .`</summary>

**설명**: 빌드 로그를 접지 않고 전부 보여 줍니다.

**사용 목적**: 빌드가 중간에 실패했는데 오류 메시지가 잘려 보일 때 씁니다.

</details>

<details className="command">
<summary>`docker buildx build --platform linux/amd64 -t registry.example.com/team/ingest-api:20261222 --push .`</summary>

**설명**: 지정한 CPU 구조로 빌드해 레지스트리에 바로 올립니다.

**사용 목적**: Apple Silicon Mac에서 만든 이미지를 amd64 서버에 올릴 때 씁니다. 빠뜨리면 서버에서 `exec format error`가 납니다.

</details>

<details className="command">
<summary>`docker buildx build --platform linux/amd64 --provenance=false --sbom=false -t registry.example.com/team/ingest-api:20261222 --push .`</summary>

**설명**: 빌드 출처와 부품 목록 같은 부가 정보를 빼고 이미지 manifest 하나만 올립니다.

**사용 목적**: 레지스트리 화면에 tag 하나가 여러 줄로 올라가거나 `unknown/unknown` 항목이 보일 때 씁니다.

</details>

<details className="command">
<summary>`docker images`</summary>

**설명**: 서버에 있는 이미지의 이름, tag, 크기를 보여 줍니다.

**사용 목적**: 원하는 버전을 받아 두었는지, 어떤 이미지가 용량을 많이 차지하는지 봅니다.

</details>

<details className="command">
<summary>`docker tag ingest-api:1.0 registry.example.com/team/ingest-api:1.0`</summary>

**설명**: 같은 이미지에 이름을 하나 더 붙입니다. 이미지가 복사되지는 않습니다.

**사용 목적**: 레지스트리에 올리기 전에 그 주소가 든 이름을 붙입니다.

</details>

<details className="command">
<summary>`docker push registry.example.com/team/ingest-api:1.0`</summary>

**설명**: 이미지를 레지스트리에 올립니다.

**사용 목적**: 다른 서버나 쿠버네티스가 받아 갈 수 있게 배포합니다.

</details>

<details className="command">
<summary>`docker pull registry.example.com/team/ingest-api:1.0`</summary>

**설명**: 레지스트리에서 이미지를 받습니다.

**사용 목적**: 같은 tag로 이미지가 다시 올라왔다면 `run` 전에 직접 받아야 새 이미지가 쓰입니다.

</details>

<details className="command">
<summary>`docker login registry.example.com`</summary>

**설명**: 레지스트리에 로그인합니다.

**사용 목적**: 비공개 이미지를 받거나 올리기 전에 한 번 합니다. 스크립트에서는 비밀번호가 명령 기록에 남지 않게 표준 입력으로 넣습니다.

```bash
echo "$REGISTRY_TOKEN" | docker login registry.example.com -u deploy --password-stdin
```

</details>

<details className="command">
<summary>`docker history --no-trunc ingest-api:1.0`</summary>

**설명**: 이미지를 이루는 layer마다 만든 명령과 크기를 보여 줍니다.

**사용 목적**: 이미지가 큰 원인을 찾거나 남이 만든 이미지가 어떻게 빌드됐는지 짐작합니다.

</details>

<details className="command">
<summary>`docker buildx imagetools inspect registry.example.com/team/ingest-api:1.0`</summary>

**설명**: 이미지를 받지 않고 레지스트리에 있는 manifest와 지원하는 CPU 구조를 봅니다.

**사용 목적**: 서버에 배포하기 전에 `linux/amd64`가 들어 있는지 확인합니다.

</details>

<details className="command">
<summary>`docker save ingest-api:1.0 | gzip > ingest-api.tar.gz`</summary>

**설명**: 이미지를 파일 하나로 묶습니다.

**사용 목적**: 인터넷이나 레지스트리에 닿지 않는 폐쇄망 서버로 이미지를 옮길 때 씁니다.

</details>

<details className="command">
<summary>`docker load -i ingest-api.tar.gz`</summary>

**설명**: `save`로 묶은 파일을 이미지로 되돌립니다. gzip으로 압축한 파일도 그대로 읽습니다.

**사용 목적**: 폐쇄망 서버에 파일을 옮긴 뒤 이미지를 등록합니다.

</details>

## docker compose

<details className="command">
<summary>`docker compose up -d`</summary>

**설명**: `compose.yaml`에 적힌 서비스를 모두 백그라운드로 띄웁니다. 이미 떠 있으면 설정이나 이미지가 바뀐 서비스만 다시 만듭니다.

**사용 목적**: 여러 컨테이너를 한 번에 띄우고 compose 파일을 고친 뒤 반영합니다.

</details>

<details className="command">
<summary>`docker compose up -d --build ingest-api`</summary>

**설명**: 이미지를 다시 빌드한 뒤 그 서비스를 띄웁니다. 의존하는 서비스가 꺼져 있으면 함께 뜹니다.

**사용 목적**: 로컬에서 코드를 고치고 바로 확인합니다.

</details>

<details className="command">
<summary>`docker compose pull && docker compose up -d`</summary>

**설명**: 새 이미지를 받고 바뀐 서비스만 다시 만듭니다.

**사용 목적**: 레지스트리에 새 이미지가 올라온 뒤 서버를 갱신합니다.

</details>

<details className="command">
<summary>`docker compose ps`</summary>

**설명**: 이 compose 프로젝트의 컨테이너 상태를 보여 줍니다. 멈춘 것까지 보려면 `-a`를 붙입니다.

**사용 목적**: 서비스가 모두 떴는지, health check를 통과했는지 봅니다.

</details>

<details className="command">
<summary>`docker compose logs -f --tail 100 ingest-api`</summary>

**설명**: 서비스 이름으로 로그를 따라갑니다. 이름을 빼면 모든 서비스의 로그가 섞여 나옵니다.

**사용 목적**: 여러 서비스가 주고받는 과정을 한 화면에서 봅니다.

</details>

<details className="command">
<summary>`docker compose exec ingest-api bash`</summary>

**설명**: 돌고 있는 서비스 컨테이너에서 셸을 엽니다.

**사용 목적**: 컨테이너 이름을 몰라도 서비스 이름만으로 들어갑니다.

</details>

<details className="command">
<summary>`docker compose run --rm ingest-api python manage.py migrate`</summary>

**설명**: 서비스 설정을 그대로 쓰는 일회용 컨테이너에서 명령을 실행하고 지웁니다.

**사용 목적**: DB migration이나 배치 스크립트를 한 번 돌립니다.

</details>

<details className="command">
<summary>`docker compose restart ingest-api`</summary>

**설명**: 서비스를 멈췄다가 다시 띄웁니다.

**사용 목적**: 프로세스만 새로 시작합니다. compose 파일이나 `.env`를 고쳤다면 반영되지 않으니 `up -d`를 씁니다.

</details>

<details className="command">
<summary>`docker compose up -d --force-recreate ingest-api`</summary>

**설명**: 바뀐 것이 없어도 컨테이너를 새로 만듭니다.

**사용 목적**: 컨테이너 안의 상태가 꼬여 처음부터 다시 띄우고 싶을 때 씁니다.

</details>

<details className="command">
<summary>`docker compose config`</summary>

**설명**: 변수를 채우고 여러 파일을 합친 최종 설정을 출력합니다.

**사용 목적**: `.env` 값이 제대로 들어갔는지, YAML에 오류가 없는지 띄우기 전에 확인합니다.

**주의**: 비밀번호도 채워진 채로 나옵니다. 검사만 하려면 `-q`를 붙입니다.

</details>

<details className="command">
<summary>`docker compose down`</summary>

**설명**: 컨테이너와 네트워크를 지웁니다. 이름 있는 볼륨은 남습니다.

**사용 목적**: 프로젝트를 통째로 내립니다.

</details>

<details className="command">
<summary>`docker compose down -v`</summary>

**설명**: 컨테이너, 네트워크와 함께 볼륨까지 지웁니다.

**사용 목적**: 로컬 DB를 비우고 처음부터 다시 시작합니다.

**주의**: DB 데이터가 사라집니다. 운영 서버에서는 쓰지 않습니다.

</details>

## 네트워크와 볼륨

<details className="command">
<summary>`docker network ls`</summary>

**설명**: Docker 네트워크 목록을 보여 줍니다.

**사용 목적**: compose가 만든 네트워크 이름을 찾습니다.

</details>

<details className="command">
<summary>`docker network inspect rag_default`</summary>

**설명**: 네트워크의 IP 대역과 연결된 컨테이너를 보여 줍니다.

**사용 목적**: 컨테이너끼리 통신이 안 될 때 같은 네트워크에 있는지 확인합니다.

</details>

<details className="command">
<summary>`docker network create rag-net`</summary>

**설명**: 네트워크를 새로 만듭니다. 이렇게 만든 네트워크 안에서는 컨테이너 이름으로 서로 부를 수 있습니다.

**사용 목적**: 따로 띄운 컨테이너들을 이름으로 통신하게 합니다. 기본 `bridge` 네트워크에서는 이름으로 부를 수 없습니다.

</details>

<details className="command">
<summary>`docker network connect rag-net ingest-api`</summary>

**설명**: 돌고 있는 컨테이너를 네트워크에 추가로 연결합니다.

**사용 목적**: 서로 다른 compose 프로젝트의 컨테이너를 다시 띄우지 않고 잇습니다.

</details>

<details className="command">
<summary>`docker run --rm --network container:ingest-api nicolaka/netshoot ss -lntp`</summary>

**설명**: 다른 컨테이너의 네트워크를 함께 쓰는 진단용 컨테이너를 띄웁니다. 이 예는 열려 있는 포트를 봅니다.

**사용 목적**: 이미지에 `curl`이나 `ss`가 없을 때 앱 이미지를 건드리지 않고 네트워크를 살펴봅니다.

</details>

<details className="command">
<summary>`docker volume ls`</summary>

**설명**: 볼륨 목록을 보여 줍니다.

**사용 목적**: DB 데이터가 어느 볼륨에 있는지 찾습니다.

</details>

<details className="command">
<summary>`docker volume inspect rag_db-data`</summary>

**설명**: 볼륨이 호스트의 어느 경로에 있는지 보여 줍니다.

**사용 목적**: 백업할 위치를 확인합니다. Docker Desktop에서는 이 경로가 Mac이 아니라 내부 가상 머신 안에 있습니다.

</details>

<details className="command">
<summary>`docker run --rm -v rag_db-data:/from -v "$PWD:/to" alpine tar czf /to/db-data.tar.gz -C /from .`</summary>

**설명**: 일회용 컨테이너에 볼륨과 현재 폴더를 함께 붙여 볼륨 내용을 압축 파일로 만듭니다.

**사용 목적**: 볼륨을 백업하거나 다른 서버로 옮깁니다. DB는 컨테이너를 멈추고 해야 파일이 어긋나지 않습니다.

</details>

## 디스크 정리

<details className="command">
<summary>`docker system df`</summary>

**설명**: 이미지, 컨테이너, 볼륨, 빌드 캐시가 차지하는 용량과 지울 수 있는 용량을 보여 줍니다. `-v`를 붙이면 항목별로 나옵니다.

**사용 목적**: 서버 디스크가 찼을 때 무엇을 지울지 정합니다.

</details>

<details className="command">
<summary>`docker image prune`</summary>

**설명**: tag가 없는 이미지(dangling image)를 지웁니다.

**사용 목적**: 같은 tag로 반복해서 빌드하면 쌓이는 옛 이미지를 치웁니다.

</details>

<details className="command">
<summary>`docker image prune -a --filter "until=168h"`</summary>

**설명**: 어떤 컨테이너도 쓰지 않는 이미지 가운데 만든 지 7일이 넘은 것을 지웁니다.

**사용 목적**: 배포를 반복한 서버에서 옛 버전을 정리합니다.

**주의**: 되돌릴 때 쓸 이전 버전이 레지스트리에 남아 있는지 먼저 확인합니다.

</details>

<details className="command">
<summary>`docker container prune`</summary>

**설명**: 멈춘 컨테이너를 모두 지웁니다.

**사용 목적**: `--rm` 없이 돌린 일회용 컨테이너를 한꺼번에 치웁니다.

</details>

<details className="command">
<summary>`docker builder prune`</summary>

**설명**: 쓰지 않는 빌드 캐시를 지웁니다.

**사용 목적**: 빌드 서버의 디스크를 비웁니다. 다음 빌드는 캐시가 없어 느려집니다.

</details>

<details className="command">
<summary>`docker volume prune`</summary>

**설명**: 어떤 컨테이너도 쓰지 않는 익명 볼륨을 지웁니다. `-a`를 붙이면 이름 있는 볼륨까지 지웁니다.

**사용 목적**: 이름 없이 만들어져 쌓인 볼륨을 정리합니다.

**주의**: `-a`는 멈춰서 지워 둔 DB의 볼륨도 지웁니다. `docker volume ls`로 먼저 확인합니다.

</details>

<details className="command">
<summary>`docker system prune`</summary>

**설명**: 멈춘 컨테이너, 안 쓰는 네트워크, tag 없는 이미지, 안 쓰는 빌드 캐시를 한 번에 지웁니다.

**사용 목적**: 개발용 PC를 통째로 정리합니다. 운영 서버에서는 위 명령으로 종류를 골라 지우는 편이 안전합니다.

</details>

## Docker 자체 확인

<details className="command">
<summary>`docker version`</summary>

**설명**: client와 server(Docker Engine)의 버전을 보여 줍니다.

**사용 목적**: server 쪽에서 오류가 나면 Docker가 꺼져 있거나 접속 권한이 없는 것입니다.

</details>

<details className="command">
<summary>`docker info`</summary>

**설명**: 저장 경로, storage driver, 로그 방식, CPU와 메모리 같은 Docker 전체 설정을 보여 줍니다.

**사용 목적**: 이미지가 어느 디스크에 저장되는지(`Docker Root Dir`) 확인합니다.

</details>

<details className="command">
<summary>`docker events --since 1h`</summary>

**설명**: 컨테이너의 시작, 종료, OOM 같은 사건을 시간순으로 보여 주고 계속 기다립니다.

**사용 목적**: 컨테이너가 자꾸 다시 뜰 때 언제 무슨 일이 있었는지 봅니다.

</details>

<details className="command">
<summary>`docker context ls`</summary>

**설명**: 명령을 보낼 Docker 서버 목록을 보여 줍니다. 별표가 붙은 것이 지금 쓰는 곳입니다.

**사용 목적**: 로컬 Docker와 원격 서버를 오갈 때 엉뚱한 곳에 명령을 보내지 않게 확인합니다.

</details>

<details className="command">
<summary>`sudo journalctl -u docker --since "1 hour ago"`</summary>

**설명**: systemd를 쓰는 리눅스 서버에서 Docker 서비스 자체의 로그를 봅니다.

**사용 목적**: 컨테이너 로그에는 아무것도 없는데 컨테이너가 안 뜰 때 씁니다.

</details>
