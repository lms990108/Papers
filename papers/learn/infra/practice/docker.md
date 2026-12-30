---
title: Docker
sidebar_position: 1
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

평소에 쓰는 명령어를 앞에, 문제가 생겼을 때 쓰는 명령어를 뒤에 나눠 두었습니다. 명령어를 누르면 설명, 사용 목적, 대표 옵션, 자주 쓰는 형태가 펼쳐집니다. `<CONTAINER_NAME>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꾸고 `[ ]`로 감싼 부분은 생략해도 됩니다. 개념은 [도커](../docker/index.md)에서, 이미지와 tag는 [컨테이너와 이미지](../kubernetes/container-image.md)에서 배웁니다.

## 한눈에 보기

**평소**에는 이 정도면 됩니다. 이미지를 만들어 올리고, 서버에서 받아 띄우는 순서입니다.

```bash
# 이미지 만들고 올리기 (개발 PC)
docker build --platform linux/amd64 -t <REGISTRY>/<IMAGE_NAME>:<TAG> .
docker push <REGISTRY>/<IMAGE_NAME>:<TAG>

# 받아서 띄우기 (서버)
docker pull <REGISTRY>/<IMAGE_NAME>:<TAG>
docker run -d --name <CONTAINER_NAME> \
  -p <HOST_PORT>:<CONTAINER_PORT> \
  --env-file <ENV_FILE> \
  --restart unless-stopped \
  <REGISTRY>/<IMAGE_NAME>:<TAG>

# 레지스트리에 접근할 수 없으면 파일로 옮기기
docker save <IMAGE_NAME>:<TAG> -o <FILE>.tar       # 개발 PC
docker load -i <FILE>.tar                          # 서버

# 잘 떴는지 보기
docker ps
docker logs -f --tail 100 <CONTAINER_NAME>

# 멈추고 지우기
docker stop <CONTAINER_NAME>
docker rm <CONTAINER_NAME>

# compose로 띄우는 서버
docker compose up -d
docker compose down
```

**문제가 생겼을 때**는 증상에 따라 먼저 칠 명령이 다릅니다.

| 증상 | 먼저 칠 명령 | 자세히 |
| --- | --- | --- |
| 컨테이너가 안 보이거나 자꾸 죽는다 | `docker ps -a`, `docker logs --tail 100 <CONTAINER_NAME>` | [컨테이너가 죽거나 이상할 때](#컨테이너가-죽거나-이상할-때) |
| 떠 있는데 접속이 안 된다 | `docker port <CONTAINER_NAME>` | [접속이 안 될 때](#접속이-안-될-때) |
| `push`, `pull`이 실패한다 | `docker login <REGISTRY>`, `docker images` | [이미지가 문제일 때](#이미지가-문제일-때) |
| 디스크가 찼다 | `docker system df` | [디스크가 찼을 때](#디스크가-찼을-때) |
| `docker` 명령 자체가 안 된다 | `docker version` | [Docker 자체가 이상할 때](#docker-자체가-이상할-때) |

## 자주 쓰는 명령어

### 배포 순서

<details className="command">
<summary>고친 코드를 서버에 배포하기: 태그 붙여 올리고 교체하고 되돌리기</summary>

**1. 태그를 정합니다.** 배포할 때마다 새 태그를 씁니다. `latest` 하나만 덮어쓰면 서버에 어떤 버전이 떠 있는지 알 수 없고, 되돌릴 이전 버전도 가리킬 수 없습니다.

| 태그 | 예 | 쓰는 때 |
| --- | --- | --- |
| 날짜와 시각 | `20260115.093000` | 손으로 배포할 때. 순서가 바로 보임 |
| git commit | `a1b2c3d` | 자동 배포. 어떤 코드인지 바로 찾음 |
| 버전 | `1.4.2` | 고객사에 전달하거나 버전을 매겨 관리할 때 |

**2. 개발 PC에서 빌드하고 올립니다.** `push`는 이름 앞에 적힌 주소로 올리므로, 처음부터 레지스트리 주소를 넣어 이름을 붙이면 `docker tag`를 따로 하지 않아도 됩니다.

```bash
# 태그를 변수에 담아 두면 아래 명령에서 오타가 나지 않는다
TAG=$(date +%Y%m%d.%H%M%S)          # commit으로 하려면 TAG=$(git rev-parse --short HEAD)

docker login <REGISTRY>
docker build --platform linux/amd64 -t <REGISTRY>/<IMAGE_NAME>:$TAG .

# 올리기 전에 내 PC에서 한 번 띄워 본다. 확인했으면 Ctrl+C로 끈다
docker run --rm -p 8080:<CONTAINER_PORT> --env-file .env <REGISTRY>/<IMAGE_NAME>:$TAG

docker push <REGISTRY>/<IMAGE_NAME>:$TAG
echo $TAG                            # 서버에서 쓸 태그
```

이미 `<IMAGE_NAME>:<TAG>`로 만들어 둔 이미지라면 이름만 하나 더 붙여 올립니다.

```bash
docker tag <IMAGE_NAME>:<TAG> <REGISTRY>/<IMAGE_NAME>:<TAG>
docker push <REGISTRY>/<IMAGE_NAME>:<TAG>
```

**3. 서버에서 교체합니다.** 컨테이너 하나를 `docker run`으로 띄운 서버라면 옛 컨테이너를 지우지 말고 이름만 바꿔 둡니다. 문제가 생기면 그대로 다시 켤 수 있습니다.

```bash
# 멈추기 전에 먼저 받아 두면 서비스가 멈추는 시간이 짧다
docker pull <REGISTRY>/<IMAGE_NAME>:<TAG>

docker stop <CONTAINER_NAME>
docker rename <CONTAINER_NAME> <CONTAINER_NAME>-old

docker run -d --name <CONTAINER_NAME> \
  -p <HOST_PORT>:<CONTAINER_PORT> \
  --env-file <ENV_FILE> \
  --restart unless-stopped \
  <REGISTRY>/<IMAGE_NAME>:<TAG>
```

옛 컨테이너를 어떤 옵션으로 띄웠는지 모르면 멈추기 전에 `docker inspect <CONTAINER_NAME>`으로 포트, 환경 변수, 볼륨을 확인합니다. <Term>볼륨</Term>을 빠뜨리면 데이터가 없는 상태로 뜹니다.

**4. 확인합니다.**

```bash
docker ps --filter name=<CONTAINER_NAME>        # Up인지, 이미지 태그가 맞는지
docker logs --tail 50 <CONTAINER_NAME>          # 시작 오류가 없는지
curl -i http://localhost:<HOST_PORT>/<PATH>     # 실제로 응답하는지
```

**5. 문제가 있으면 되돌립니다.** 새 컨테이너를 지우고 옛 컨테이너의 이름을 되돌려 켭니다.

```bash
docker rm -f <CONTAINER_NAME>
docker rename <CONTAINER_NAME>-old <CONTAINER_NAME>
docker start <CONTAINER_NAME>
```

며칠 지켜본 뒤 문제가 없으면 `docker rm <CONTAINER_NAME>-old`로 정리합니다.

**compose로 띄운 서버라면** 태그를 `.env`에 빼 두는 방법이 편합니다. 배포와 되돌리기가 모두 태그 한 줄을 바꾸는 일이 됩니다.

```yaml
# docker-compose.yml
services:
  app:
    image: <REGISTRY>/<IMAGE_NAME>:${TAG}
    ports:
      - "<HOST_PORT>:<CONTAINER_PORT>"
    env_file: app.env
    restart: unless-stopped
```

```bash
# .env의 TAG를 새 태그로 바꾼 뒤
docker compose pull app
docker compose up -d app       # 이미지가 바뀐 서비스만 새로 만든다
docker compose ps

# 되돌리기: .env의 TAG를 이전 태그로 바꾸고 같은 명령을 다시 친다
```

쿠버네티스에 올린다면 2번까지 같고, 그 뒤는 [배포 예시 시나리오](./kubernetes/index.md#배포-예시-시나리오-example-scenario)를 따라갑니다.

</details>

<details className="command">
<summary>레지스트리 없이 서버로 이미지 옮기기</summary>

서버에서 <Term>레지스트리</Term>에 접근할 수 없으면 이미지를 파일로 만들어 옮깁니다.

```bash
# 1. 개발 PC: 서버 CPU에 맞춰 빌드하고 파일로 저장한다
docker build --platform linux/amd64 -t <IMAGE_NAME>:<TAG> .
docker save <IMAGE_NAME>:<TAG> | gzip > <IMAGE_NAME>_<TAG>.tar.gz

# 2. 서버로 옮긴다
scp <IMAGE_NAME>_<TAG>.tar.gz <USER>@<SERVER>:/tmp/

# 3. 서버: 이미지로 되돌리고 확인한다
docker load -i /tmp/<IMAGE_NAME>_<TAG>.tar.gz
docker images <IMAGE_NAME>
```

개발 PC에서 서버로 SSH 접속이 되면 파일을 만들지 않고 한 줄로 보낼 수도 있습니다.

```bash
docker save <IMAGE_NAME>:<TAG> | gzip | ssh <USER>@<SERVER> docker load
```

그다음은 위의 배포 시나리오 3번부터 같습니다. `docker pull`은 건너뜁니다.

`docker export`와 헷갈리지 않게 주의합니다. `export`는 컨테이너의 파일만 꺼내므로 시작 명령과 환경 변수 설정이 사라집니다. 이미지를 옮길 때는 `save`를 씁니다.

</details>

### 이미지 만들고 옮기기

<details className="command">
<summary>`docker build -t <IMAGE_NAME>:<TAG> .`</summary>

Dockerfile을 읽어 이미지를 만듭니다. 맨 뒤의 `.`은 빌드에 쓸 파일이 있는 폴더(<Term>build context</Term>)입니다. Dockerfile의 줄마다 <Term k="레이어">layer</Term>가 생기고 바뀌지 않은 앞부분은 캐시를 다시 씁니다. 필요 없는 파일은 `.dockerignore`에 적어 뺍니다.

**사용 목적**: 코드를 고친 뒤 새 이미지를 만듭니다.

**대표 옵션**

- `-t`, `--tag`: 이름과 tag를 붙입니다. 여러 번 줄 수 있습니다.
- `-f`, `--file`: 다른 이름의 Dockerfile을 씁니다.
- `--build-arg`: Dockerfile의 `ARG`에 값을 넣습니다. 이미지 기록에 남을 수 있어 비밀번호는 넣지 않습니다.
- `--target`: 여러 단계 빌드에서 특정 단계까지만 만듭니다.
- `--platform`: 대상 CPU 구조를 정합니다. 예: `linux/amd64`
- `--no-cache`: 캐시를 쓰지 않고 처음부터 빌드합니다.
- `--pull`: <Term>base image</Term>의 최신판을 확인해 받습니다.
- `--progress=plain`: 빌드 로그를 접지 않고 모두 보여 줍니다. 실패한 원인을 볼 때 씁니다.

**자주 쓰는 형태**

```bash
# 다른 Dockerfile로 빌드
docker build -f Dockerfile.prod -t <IMAGE_NAME>:<TAG> .

# 옛 패키지가 계속 들어갈 때: 캐시 없이 다시 빌드
docker build --no-cache --pull --progress=plain -t <IMAGE_NAME>:<TAG> .
```

</details>

<details className="command">
<summary>`docker tag <SOURCE_IMAGE>:<TAG> <TARGET_IMAGE>:<TAG>`</summary>

같은 이미지에 이름을 하나 더 붙입니다. 이미지가 복사되지 않아 용량은 늘지 않습니다.

**사용 목적**: 레지스트리에 올리기 전에 레지스트리 주소가 든 이름을 붙입니다. `push`는 이름에 적힌 주소로 올리기 때문입니다.

**자주 쓰는 형태**

```bash
docker tag <IMAGE_NAME>:<TAG> <REGISTRY>/<IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>`docker login <REGISTRY>`</summary>

레지스트리에 로그인하고 인증 정보를 저장합니다. 주소를 빼면 Docker Hub에 로그인합니다. 저장된 정보는 `docker logout <REGISTRY>`로 지웁니다.

**사용 목적**: 비공개 이미지를 받거나 올리기 전에 한 번 합니다. `denied`나 `unauthorized` 오류가 날 때 먼저 확인합니다.

**대표 옵션**

- `-u`, `--username`: 사용자 이름입니다.
- `--password-stdin`: 비밀번호를 <Term>표준 입력</Term>으로 받습니다. 명령 기록에 남지 않습니다.

**자주 쓰는 형태**

```bash
# 스크립트에서 로그인
echo "$REGISTRY_TOKEN" | docker login <REGISTRY> -u <USERNAME> --password-stdin
```

</details>

<details className="command">
<summary>`docker push <REGISTRY>/<IMAGE_NAME>:<TAG>`</summary>

이미지를 레지스트리에 올립니다. 이미 올라가 있는 layer는 건너뜁니다.

**사용 목적**: 다른 서버나 쿠버네티스가 받아 갈 수 있게 배포합니다.

**대표 옵션**

- `-a`, `--all-tags`: 그 이름의 모든 tag를 올립니다.
- `--platform`: 여러 구조가 든 이미지에서 하나만 올립니다.

**자주 쓰는 형태**

```bash
docker push <REGISTRY>/<IMAGE_NAME>:<TAG>
```

**주의**: 같은 tag로 덮어쓰면 서버가 옛 이미지를 계속 쓰는 일이 생깁니다. 배포할 때마다 날짜나 commit으로 새 tag를 붙입니다.

</details>

<details className="command">
<summary>`docker pull <REGISTRY>/<IMAGE_NAME>:<TAG>`</summary>

레지스트리에서 이미지를 받습니다. tag를 빼면 `latest`를 받습니다. 받기만 하고 돌고 있는 컨테이너는 바꾸지 않습니다.

**사용 목적**: 서버에 새 버전을 미리 받아 둡니다. 같은 tag로 이미지가 다시 올라왔다면 `run` 전에 직접 받아야 새 이미지가 쓰입니다.

**대표 옵션**

- `--platform`: 받을 CPU 구조를 정합니다.
- `-a`, `--all-tags`: 모든 tag를 받습니다.

**자주 쓰는 형태**

```bash
docker pull --platform linux/amd64 <REGISTRY>/<IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>`docker save <IMAGE_NAME>:<TAG> -o <FILE>.tar`</summary>

이미지를 layer와 tag까지 묶어 파일 하나로 만듭니다. 이미지 여러 개를 이어 적으면 한 파일에 함께 들어갑니다.

**사용 목적**: 인터넷이나 레지스트리에 접근할 수 없는 <Term>폐쇄망</Term> 서버로 이미지를 옮깁니다.

**대표 옵션**

- `-o`, `--output`: 저장할 파일을 정합니다. 주지 않으면 <Term>표준 출력</Term>으로 나와 압축 프로그램에 넘길 수 있습니다.
- `--platform`: 여러 구조가 든 이미지에서 하나만 묶습니다.

**자주 쓰는 형태**

```bash
# 압축해서 저장
docker save <IMAGE_NAME>:<TAG> | gzip > <FILE>.tar.gz
```

</details>

<details className="command">
<summary>`docker load -i <FILE>.tar.gz`</summary>

`save`로 만든 파일을 이미지로 되돌립니다. gzip으로 압축한 파일도 그대로 읽고 이름과 tag도 살아납니다.

**사용 목적**: 폐쇄망 서버에 파일을 옮긴 뒤 이미지를 등록합니다.

**대표 옵션**

- `-i`, `--input`: 읽을 파일입니다.
- `-q`, `--quiet`: 진행 상황을 숨깁니다.

**자주 쓰는 형태**

```bash
docker load -i <FILE>.tar.gz
```

**주의**: 이 명령은 Docker에만 넣습니다. 쿠버네티스 노드에 넣으려면 `ctr`을 씁니다. 순서는 [이미지 배포 시나리오](./kubernetes/image-scenarios.md#이미지-배포하기)에 있습니다.

</details>

<details className="command">
<summary>`docker images`</summary>

이 서버에 있는 이미지의 이름, <Term>tag</Term>, ID, 크기를 보여 줍니다. tag를 다른 이미지에 뺏긴 옛 이미지는 이름이 `<none>`으로 나옵니다.

**사용 목적**: 원하는 버전을 받아 두었는지, 어떤 이미지가 용량을 많이 차지하는지 봅니다.

**대표 옵션**

- `-a`, `--all`: 숨은 이미지까지 모두 보여 줍니다.
- `-q`, `--quiet`: ID만 출력합니다.
- `-f`, `--filter`: 조건으로 추립니다. `dangling=true`는 tag 없는 이미지입니다.
- `--digests`: 이미지 내용으로 계산한 고유값을 함께 보여 줍니다. tag가 같은데 내용이 다른지 비교할 때 씁니다.

**자주 쓰는 형태**

```bash
# 이름으로 좁혀 보기
docker images <IMAGE_NAME>
```

</details>

### 띄우고 멈추기

<details className="command">
<summary>`docker run <IMAGE_NAME>:<TAG>`</summary>

이미지로 컨테이너를 새로 만들어 실행합니다. 이미지가 없으면 먼저 받습니다. 이미지 이름 뒤에 명령을 적으면 이미지에 정해 둔 기본 명령(CMD) 대신 실행합니다. 칠 때마다 새 컨테이너가 생기므로 멈춘 컨테이너를 다시 켤 때는 `docker start`를 씁니다.

**사용 목적**: <Term>compose</Term> 없이 컨테이너 하나를 띄우거나 이미지가 제대로 만들어졌는지 시험합니다.

**대표 옵션**

- `-d`, `--detach`: 백그라운드에서 띄웁니다.
- `--name`: 컨테이너 이름을 정합니다. 주지 않으면 임의의 이름이 붙습니다.
- `-p`, `--publish`: 포트를 엽니다. `<HOST_PORT>:<CONTAINER_PORT>` 순서입니다.
- `-v`, `--volume`: 호스트 폴더나 볼륨을 붙입니다. 끝에 `:ro`를 붙이면 읽기 전용입니다.
- `-e`, `--env` / `--env-file`: 환경 변수를 하나씩 넣거나 파일로 한꺼번에 넣습니다.
- `--restart`: <Term>재시작 정책</Term>입니다. `unless-stopped`는 직접 멈춘 경우가 아니면 다시 띄웁니다.
- `-m`, `--memory` / `--cpus`: 메모리와 CPU 상한을 겁니다.
- `--network`: 연결할 네트워크를 정합니다.
- `--rm`: 끝나면 컨테이너를 지웁니다. 일회용으로 쓸 때 붙입니다.
- `--entrypoint`: 이미지의 시작 프로그램을 바꿉니다.

**자주 쓰는 형태**

```bash
# 서버에서 앱을 띄우는 기본 형태
docker run -d --name <CONTAINER_NAME> \
  -p <HOST_PORT>:<CONTAINER_PORT> \
  --env-file .env \
  -v <HOST_PATH>:<CONTAINER_PATH> \
  --restart unless-stopped \
  <IMAGE_NAME>:<TAG>

# 뜨자마자 죽는 이미지 안을 들여다보기
docker run --rm -it --entrypoint sh <IMAGE_NAME>:<TAG>
```

**주의**: 옵션은 이미지 이름보다 앞에 둡니다. 뒤에 두면 컨테이너 안 명령의 인자로 넘어갑니다.

</details>

<details className="command">
<summary>`docker ps`</summary>

컨테이너 목록을 보여 줍니다. 옵션 없이 치면 지금 돌고 있는 것만 나옵니다. STATUS 칸에는 떠 있은 시간과 <Term>health check</Term> 결과가, PORTS 칸에는 `호스트 포트->컨테이너 포트`가 나옵니다. 멈춘 컨테이너의 `Exited (1)`에서 괄호 안 숫자는 <Term>종료 코드</Term>입니다. 0은 정상 종료, 1은 대개 앱 오류, 137은 <Term>SIGKILL</Term>로 죽은 것이라 메모리 부족을 의심합니다.

**사용 목적**: 서버에 접속하면 가장 먼저 칩니다. 컨테이너가 떠 있는지, 어느 포트로 열려 있는지, 언제 죽었는지 확인합니다.

**대표 옵션**

- `-a`, `--all`: 멈춘 컨테이너까지 모두 보여 줍니다.
- `-q`, `--quiet`: ID만 출력합니다. 다른 명령에 넘길 때 씁니다.
- `-f`, `--filter`: 조건에 맞는 것만 추립니다. `name=`, `status=exited`, `ancestor=<IMAGE_NAME>`을 자주 씁니다.
- `-n`, `--last`: 최근에 만든 n개만 보여 줍니다.
- `-s`, `--size`: 컨테이너가 쓴 디스크 용량을 함께 보여 줍니다.
- `--format`: 원하는 칸만 골라 출력합니다.

**자주 쓰는 형태**

```bash
# 띄웠는데 안 보일 때: 멈춘 것까지 확인
docker ps -a --filter name=<CONTAINER_NAME>

# 이름, 상태, 포트만 표로 보기
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
```

</details>

<details className="command">
<summary>`docker logs <CONTAINER_NAME>`</summary>

컨테이너가 <Term>표준 출력</Term>과 <Term>표준 오류</Term>로 내보낸 내용을 보여 줍니다. 앱이 파일에만 쓰는 로그는 나오지 않습니다. 멈춘 컨테이너의 로그도 볼 수 있지만 컨테이너를 지우면 함께 사라집니다.

**사용 목적**: 배포 직후 앱이 제대로 뜨는지 지켜보고 죽은 컨테이너의 마지막 오류를 찾습니다.

**대표 옵션**

- `-f`, `--follow`: 새 로그를 계속 따라갑니다. `Ctrl+C`로 빠져나와도 컨테이너는 멈추지 않습니다.
- `-n`, `--tail`: 끝에서 몇 줄만 보여 줍니다. 주지 않으면 처음부터 전부 나옵니다.
- `--since`, `--until`: 시간 범위를 자릅니다. `30m` 같은 길이나 `2026-12-22T09:00:00` 같은 시각을 씁니다.
- `-t`, `--timestamps`: 줄마다 시각을 붙입니다.

**자주 쓰는 형태**

```bash
# 최근 100줄부터 계속 보기
docker logs -f --tail 100 <CONTAINER_NAME>

# 최근 30분에서 오류만 앞뒤 5줄과 함께 찾기
docker logs --since 30m <CONTAINER_NAME> 2>&1 | grep -i -C 5 error
```

**주의**: `grep`으로 거를 때는 `2>&1`을 붙입니다. 빼면 표준 오류로 나온 줄은 걸러지지 않습니다.

</details>

<details className="command">
<summary>`docker stop <CONTAINER_NAME>`</summary>

컨테이너를 정상 종료합니다. 먼저 <Term>SIGTERM</Term>을 보내 앱이 하던 일을 마무리하게 하고 기본 10초 안에 끝나지 않으면 <Term>SIGKILL</Term>로 죽입니다. 컨테이너는 지워지지 않고 멈춘 상태로 남습니다.

**사용 목적**: 컨테이너를 잠시 내리거나 지우기 전에 안전하게 끝냅니다.

**대표 옵션**

- `-t`, `--timeout`: 기다릴 시간을 초 단위로 정합니다. 처리 중인 요청이 길면 늘립니다.
- `-s`, `--signal`: SIGTERM 대신 보낼 신호를 정합니다.

**자주 쓰는 형태**

```bash
# 60초까지 기다리기
docker stop -t 60 <CONTAINER_NAME>
```

</details>

<details className="command">
<summary>`docker start <CONTAINER_NAME>`</summary>

멈춘 컨테이너를 처음 만들 때의 옵션 그대로 다시 켭니다. 컨테이너 안에 쓴 파일도 그대로 남아 있습니다.

**사용 목적**: `stop`했거나 죽은 컨테이너를 되살립니다. 이미지, 포트, 환경 변수를 바꾸려면 지우고 `run`을 다시 해야 합니다.

**대표 옵션**

- `-a`, `--attach`: 켜면서 출력을 화면에 보여 줍니다. 바로 죽는 원인을 볼 때 씁니다.

**자주 쓰는 형태**

```bash
docker start -a <CONTAINER_NAME>
```

</details>

<details className="command">
<summary>`docker restart <CONTAINER_NAME>`</summary>

`stop`과 `start`를 이어서 합니다. 같은 컨테이너를 그대로 다시 켜므로 새 이미지나 바뀐 환경 변수는 반영되지 않습니다.

**사용 목적**: 앱이 멎었거나 마운트한 설정 파일을 다시 읽혀야 할 때 씁니다.

**대표 옵션**

- `-t`, `--timeout`: 강제로 죽이기 전에 기다릴 시간(초)입니다.

**자주 쓰는 형태**

```bash
docker restart <CONTAINER_NAME>
```

</details>

<details className="command">
<summary>`docker rm <CONTAINER_NAME>`</summary>

멈춘 컨테이너를 지웁니다. 컨테이너 안에만 있던 파일과 로그도 함께 사라집니다. 이미지와 이름 있는 볼륨은 남습니다.

**사용 목적**: 같은 이름으로 새로 띄우기 전에 옛 컨테이너를 치웁니다. 이름이 이미 쓰이고 있다는 오류가 날 때도 씁니다.

**대표 옵션**

- `-f`, `--force`: 돌고 있어도 강제로 죽이고 지웁니다.
- `-v`, `--volumes`: 컨테이너에 딸린 이름 없는 볼륨도 지웁니다.

**자주 쓰는 형태**

```bash
# 옛 컨테이너를 바로 치우기
docker rm -f <CONTAINER_NAME>
```

</details>

### docker compose

<details className="command">
<summary>`docker compose up -d [SERVICE_NAME]`</summary>

`compose.yaml`에 적힌 네트워크, 볼륨, 컨테이너를 만들고 띄웁니다. 이미 떠 있으면 설정이나 이미지가 바뀐 서비스만 다시 만듭니다. 서비스 이름을 주면 그 서비스와 의존하는 서비스만 띄웁니다.

**사용 목적**: 여러 컨테이너를 한 번에 띄우고 <Term>compose</Term> 파일이나 `.env`를 고친 뒤 반영합니다.

**대표 옵션**

- `-d`, `--detach`: 백그라운드에서 띄웁니다. 빼면 로그가 화면에 나오고 `Ctrl+C`에 모두 멈춥니다.
- `--build`: 띄우기 전에 이미지를 빌드합니다.
- `--force-recreate`: 바뀐 것이 없어도 컨테이너를 새로 만듭니다.
- `--no-deps`: 의존하는 서비스는 건드리지 않습니다.
- `--remove-orphans`: compose 파일에서 뺀 서비스의 컨테이너를 지웁니다.
- `--scale`: 서비스의 컨테이너 수를 정합니다. 예: `<SERVICE_NAME>=3`
- `--wait`: 서비스가 준비될 때까지 기다립니다.

**자주 쓰는 형태**

```bash
# 코드를 고치고 서비스 하나만 다시 띄우기
docker compose up -d --build --no-deps <SERVICE_NAME>

# 레지스트리의 새 이미지로 갱신하기
docker compose pull && docker compose up -d
```

</details>

<details className="command">
<summary>`docker compose ps`</summary>

이 프로젝트의 서비스별 컨테이너 상태와 포트를 보여 줍니다. compose 파일이 있는 폴더에서 쳐야 합니다.

**사용 목적**: 서비스가 모두 떴는지, <Term>health check</Term>를 통과했는지 봅니다.

**대표 옵션**

- `-a`, `--all`: 멈춘 컨테이너도 보여 줍니다.
- `--services`: 서비스 이름만 출력합니다.
- `--status`: 상태로 추립니다. 예: `running`, `exited`

**자주 쓰는 형태**

```bash
# 뜨지 못한 서비스 찾기
docker compose ps -a --status exited
```

</details>

<details className="command">
<summary>`docker compose logs [SERVICE_NAME]`</summary>

서비스의 로그를 보여 줍니다. 이름을 빼면 모든 서비스의 로그가 시간 순서로 섞이고 줄 앞에 컨테이너 이름이 붙습니다.

**사용 목적**: 여러 서비스가 주고받는 과정을 한 화면에서 봅니다.

**대표 옵션**

- `-f`, `--follow`: 새 로그를 계속 따라갑니다.
- `-n`, `--tail`: 컨테이너마다 끝에서 몇 줄만 보여 줍니다.
- `--since`: 최근 일정 시간의 로그만 보여 줍니다.
- `-t`, `--timestamps`: 시각을 붙입니다.

**자주 쓰는 형태**

```bash
# 두 서비스만 함께 따라가기
docker compose logs -f --tail 100 <SERVICE_NAME> <SERVICE_NAME>
```

</details>

<details className="command">
<summary>`docker compose restart [SERVICE_NAME]`</summary>

컨테이너를 새로 만들지 않고 멈췄다가 다시 켭니다. compose 파일이나 `.env`를 고친 내용은 반영되지 않습니다. 그때는 `up -d`를 씁니다.

**사용 목적**: 프로세스만 새로 시작합니다.

**대표 옵션**

- `--no-deps`: 의존하는 서비스는 다시 시작하지 않습니다.
- `-t`, `--timeout`: 강제로 죽이기 전에 기다릴 시간(초)입니다.

**자주 쓰는 형태**

```bash
docker compose restart <SERVICE_NAME>
```

</details>

<details className="command">
<summary>`docker compose down`</summary>

이 프로젝트의 컨테이너와 네트워크를 지웁니다. 이름 있는 볼륨은 남아서 다시 `up`하면 데이터가 이어집니다. 지우지 않고 멈추기만 하려면 `docker compose stop`을 씁니다.

**사용 목적**: 프로젝트를 통째로 내립니다.

**대표 옵션**

- `-v`, `--volumes`: 볼륨까지 지웁니다. 로컬 DB를 비우고 다시 시작할 때 씁니다.
- `--rmi`: 이미지도 지웁니다. `all`이나 `local`을 줍니다.
- `--remove-orphans`: compose 파일에 없는 서비스의 컨테이너도 지웁니다.
- `-t`, `--timeout`: 강제로 죽이기 전에 기다릴 시간(초)입니다.

**자주 쓰는 형태**

```bash
docker compose down
```

**주의**: `-v`를 붙이면 DB 데이터가 사라집니다. 운영 서버에서는 쓰지 않습니다.

</details>

## 문제가 생겼을 때

### 컨테이너가 죽거나 이상할 때

<details className="command">
<summary>컨테이너가 뜨자마자 죽을 때</summary>

`docker ps`에 안 보이면 멈춘 것까지 봅니다. 로그와 <Term>종료 코드</Term>에 원인이 거의 다 있습니다.

```bash
# 1. 죽었는지, 종료 코드가 무엇인지
docker ps -a --filter name=<CONTAINER_NAME>

# 2. 마지막 로그
docker logs --tail 100 <CONTAINER_NAME>

# 3. 메모리 부족이었는지
docker inspect -f '{{.State.ExitCode}} OOM={{.State.OOMKilled}} {{.State.Error}}' <CONTAINER_NAME>
```

| 종료 코드 | 뜻 | 볼 곳 |
| --- | --- | --- |
| 0 | 할 일을 마치고 끝남 | 시작 명령이 서버를 계속 띄우는 명령인지 |
| 1 | 앱 오류 | 로그. 빠진 환경 변수나 DB 접속 실패가 많음 |
| 126 | 실행 권한이 없음 | 스크립트에 `chmod +x` |
| 127 | 명령을 찾지 못함 | 시작 명령의 경로와 이름 |
| 137 | 강제 종료 | `OOM=true`면 메모리 부족. 아니면 누가 `kill`했거나 `stop`에 제때 끝나지 않음 |

로그로 모르겠으면 앱 대신 셸을 띄워 안에서 직접 실행해 봅니다.

```bash
docker run --rm -it --env-file <ENV_FILE> --entrypoint sh <IMAGE_NAME>:<TAG>
```

들어가서 `env`로 환경 변수를, `ls`로 파일을 확인하고 원래 시작 명령을 손으로 쳐 봅니다. 원래 명령은 이렇게 찾습니다.

```bash
docker inspect -f '{{.Config.Entrypoint}} {{.Config.Cmd}}' <IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>`docker inspect <CONTAINER_NAME>`</summary>

컨테이너의 설정과 상태를 JSON으로 모두 보여 줍니다. <Term k="환경변수">환경 변수</Term>, <Term>마운트</Term>, 네트워크, <Term>재시작 정책</Term>, 종료 원인이 들어 있습니다. 이미지, 볼륨, 네트워크 이름을 줘도 됩니다.

**사용 목적**: 남이 띄운 컨테이너가 어떤 옵션으로 떴는지 알아내거나 갑자기 죽은 원인을 찾습니다.

**대표 옵션**

- `-f`, `--format`: 원하는 값만 뽑습니다. `{{json .Mounts}}`처럼 쓰면 JSON으로 나옵니다.
- `-s`, `--size`: 컨테이너가 쓴 용량을 함께 보여 줍니다.
- `--type`: 이름이 겹칠 때 `container`, `image`, `volume` 가운데 무엇인지 정합니다.

**자주 쓰는 형태**

```bash
# 메모리 부족으로 죽었는지와 종료 코드
docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' <CONTAINER_NAME>

# 어떤 폴더와 볼륨이 붙어 있는지
docker inspect -f '{{json .Mounts}}' <CONTAINER_NAME>

# 재시작 정책
docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' <CONTAINER_NAME>
```

**주의**: 환경 변수에 넣은 비밀번호도 그대로 나오니 출력을 공유할 때 조심합니다.

</details>

<details className="command">
<summary>`docker exec <CONTAINER_NAME> <COMMAND>`</summary>

돌고 있는 컨테이너 안에서 명령을 하나 더 실행합니다. <Term>셸</Term>을 실행하면 컨테이너에 접속한 것처럼 쓸 수 있습니다. 앱 프로세스와 따로 돌기 때문에 셸에서 빠져나와도 앱은 그대로 돕니다.

**사용 목적**: 컨테이너 안의 파일, 환경 변수, 네트워크를 직접 확인합니다.

**대표 옵션**

- `-i`, `--interactive`: 입력을 받을 수 있게 표준 입력을 열어 둡니다.
- `-t`, `--tty`: 터미널을 붙입니다. 셸을 열 때 `-it`로 함께 씁니다.
- `-u`, `--user`: 실행할 사용자를 정합니다. `root`를 주면 권한 문제를 살펴볼 수 있습니다.
- `-e`, `--env`: 이 명령에만 환경 변수를 넣습니다.
- `-w`, `--workdir`: 명령을 실행할 폴더를 정합니다.

**자주 쓰는 형태**

```bash
# 셸 열기. bash가 없는 이미지는 sh
docker exec -it <CONTAINER_NAME> bash

# 환경 변수가 제대로 들어갔는지 보기
docker exec <CONTAINER_NAME> env

# root로 들어가기
docker exec -it -u root <CONTAINER_NAME> sh
```

**주의**: 안에서 고친 파일은 컨테이너를 새로 만들면 사라집니다. 고칠 내용은 이미지나 마운트한 파일에 반영합니다.

</details>

<details className="command">
<summary>`docker stats [CONTAINER_NAME]`</summary>

컨테이너별 CPU, 메모리, 네트워크, 디스크 입출력을 실시간으로 보여 줍니다. 이름을 빼면 돌고 있는 컨테이너가 모두 나옵니다. MEM USAGE / LIMIT의 LIMIT은 컨테이너에 건 메모리 상한이고 상한이 없으면 서버 전체 메모리가 나옵니다. CPU는 코어 하나가 100%라서 200%도 나올 수 있습니다.

**사용 목적**: 서버가 느릴 때 어느 컨테이너가 자원을 많이 쓰는지 찾고 메모리 상한을 얼마로 둘지 정할 때 참고합니다.

**대표 옵션**

- `--no-stream`: 한 번만 찍고 끝냅니다. 스크립트나 기록용으로 씁니다.
- `-a`, `--all`: 멈춘 컨테이너도 보여 줍니다.
- `--format`: 원하는 칸만 출력합니다.

**자주 쓰는 형태**

```bash
# 지금 사용량을 한 번만 보기
docker stats --no-stream

# 이름과 메모리만 보기
docker stats --no-stream --format 'table {{.Name}}\t{{.MemUsage}}\t{{.MemPerc}}'
```

</details>

<details className="command">
<summary>`docker top <CONTAINER_NAME>`</summary>

컨테이너 안에서 도는 프로세스를 호스트에서 보여 줍니다. 뒤에 `ps` 옵션을 그대로 붙일 수 있습니다. <Term>PID</Term>는 컨테이너 안이 아니라 호스트 기준 번호입니다.

**사용 목적**: <Term>gunicorn</Term> worker가 설정한 수만큼 떴는지처럼 <Term>프로세스</Term> 구성을 확인합니다. 이미지에 `ps`가 없어도 볼 수 있습니다.

**자주 쓰는 형태**

```bash
docker top <CONTAINER_NAME>

# CPU와 메모리 비율까지 보기
docker top <CONTAINER_NAME> aux
```

</details>

<details className="command">
<summary>`docker diff <CONTAINER_NAME>`</summary>

이미지와 비교해 컨테이너 안에서 달라진 파일을 보여 줍니다. A는 추가, C는 변경, D는 삭제입니다. 볼륨에 쓴 파일은 나오지 않습니다.

**사용 목적**: <Term>볼륨</Term>이 아닌 곳에 파일을 쓰고 있어 디스크가 차는지, 컨테이너를 지우면 사라질 데이터가 있는지 확인합니다.

**자주 쓰는 형태**

```bash
docker diff <CONTAINER_NAME>
```

</details>

<details className="command">
<summary>`docker events`</summary>

컨테이너의 시작, 종료, 메모리 부족 같은 사건을 일어나는 대로 보여 줍니다. `Ctrl+C`를 누를 때까지 기다립니다.

**사용 목적**: 컨테이너가 자꾸 다시 뜰 때 언제 무슨 일이 있었는지 봅니다.

**대표 옵션**

- `--since`, `--until`: 시간 범위를 정합니다. `--until`을 주면 기다리지 않고 끝납니다.
- `-f`, `--filter`: 조건으로 추립니다. 예: `event=oom`, `container=<CONTAINER_NAME>`

**자주 쓰는 형태**

```bash
# 최근 1시간에 죽은 컨테이너 보기
docker events --since 1h --until 0s --filter event=die
```

</details>

<details className="command">
<summary>`docker kill <CONTAINER_NAME>`</summary>

기다리지 않고 바로 SIGKILL을 보내 죽입니다. 앱이 마무리할 틈이 없습니다. 다른 신호를 보내는 용도로도 씁니다.

**사용 목적**: `stop`으로도 끝나지 않는 컨테이너를 멈춥니다.

**대표 옵션**

- `-s`, `--signal`: 보낼 신호를 정합니다.

**자주 쓰는 형태**

```bash
# 죽이지 않고 SIGHUP만 보내 nginx 설정을 다시 읽히기
docker kill -s HUP <CONTAINER_NAME>
```

**주의**: 쓰던 파일이 깨질 수 있어 DB 컨테이너에는 되도록 쓰지 않습니다.

</details>

<details className="command">
<summary>`docker compose exec <SERVICE_NAME> <COMMAND>`</summary>

돌고 있는 서비스 컨테이너 안에서 명령을 실행합니다. `docker exec`와 달리 터미널이 기본으로 붙어 `-it`를 쓰지 않아도 됩니다.

**사용 목적**: 컨테이너 이름을 몰라도 서비스 이름만으로 들어갑니다.

**대표 옵션**

- `-T`, `--no-tty`: 터미널을 붙이지 않습니다. 스크립트나 파일을 넘길 때 씁니다.
- `-u`, `--user`: 실행할 사용자를 정합니다.
- `--index`: 컨테이너가 여러 개면 몇 번째인지 정합니다.

**자주 쓰는 형태**

```bash
docker compose exec <SERVICE_NAME> bash

# SQL 파일을 DB 컨테이너에 넣기
docker compose exec -T <DB_SERVICE> psql -U <USERNAME> <DB_NAME> < dump.sql
```

</details>

<details className="command">
<summary>`docker compose config`</summary>

변수를 채우고 여러 파일을 합친 최종 설정을 출력합니다. YAML 문법이 틀렸으면 오류를 냅니다.

**사용 목적**: `.env` 값이 제대로 들어갔는지 띄우기 전에 확인합니다.

**대표 옵션**

- `-q`, `--quiet`: 출력 없이 검사만 합니다.
- `--services`: 서비스 이름만 출력합니다.
- `--images`: 쓰는 이미지만 출력합니다.

**자주 쓰는 형태**

```bash
# 파일 두 개를 합친 결과 보기
docker compose -f compose.yaml -f compose.prod.yaml config
```

**주의**: 비밀번호도 채워진 채로 나오니 출력을 공유할 때 조심합니다.

</details>

### 접속이 안 될 때

<details className="command">
<summary>떠 있는데 접속이 안 될 때</summary>

바깥에서 안쪽으로 하나씩 확인합니다.

```bash
# 1. 포트를 열었는지. PORTS가 비어 있으면 -p를 빠뜨린 것
docker ps --filter name=<CONTAINER_NAME> --format '{{.Names}}  {{.Ports}}'

# 2. 서버 안에서는 되는지. 여기서 되면 방화벽 문제
curl -i http://localhost:<HOST_PORT>/<PATH>

# 3. 앱이 어느 주소로 듣고 있는지
docker logs <CONTAINER_NAME> 2>&1 | grep -iE 'listen|running on|started'
```

| 증상 | 원인 | 할 일 |
| --- | --- | --- |
| PORTS가 비어 있거나 `8000/tcp`만 있음 | 포트를 밖으로 열지 않음 | `-p <HOST_PORT>:<CONTAINER_PORT>`로 다시 띄움 |
| 로그에 `127.0.0.1`에서 듣는다고 나옴 | 컨테이너 안에서만 접속됨 | 앱이 `0.0.0.0`에서 듣도록 바꿈 |
| 서버 안에서는 되고 밖에서는 안 됨 | <Term>방화벽</Term>이나 클라우드 보안 그룹 | 그 포트를 허용 |
| `port is already allocated` | 다른 프로그램이 그 포트를 씀 | `docker ps`나 `sudo ss -ltnp`로 찾음 |

**컨테이너에서 다른 컨테이너를 부를 때**는 `localhost`를 쓰면 안 됩니다. 컨테이너 안의 `localhost`는 그 컨테이너 자신입니다. 같은 네트워크에 넣고 컨테이너 이름과 컨테이너 쪽 포트로 부릅니다.

```bash
docker network create <NETWORK_NAME>
docker run -d --name db --network <NETWORK_NAME> -e POSTGRES_PASSWORD=<PASSWORD> postgres:17
docker run -d --name app --network <NETWORK_NAME> -e DB_HOST=db -e DB_PORT=5432 <IMAGE_NAME>:<TAG>
```

compose는 네트워크를 저절로 만들어 주므로 서비스 이름(`db`)으로 바로 부르면 됩니다. 컨테이너에서 서버 자체에 떠 있는 프로그램을 부를 때는 `host.docker.internal`을 씁니다. 리눅스 서버에서는 `--add-host=host.docker.internal:host-gateway`를 붙여야 이 이름을 알아듣습니다.

</details>

<details className="command">
<summary>`docker port <CONTAINER_NAME>`</summary>

컨테이너 포트가 호스트의 어느 주소와 포트에 연결됐는지 보여 줍니다. `0.0.0.0`이면 밖에서도 접속할 수 있고 `127.0.0.1`이면 그 서버 안에서만 접속됩니다.

**사용 목적**: 접속이 안 될 때 포트를 열어 두었는지, 밖으로 열렸는지 확인합니다. 아무것도 안 나오면 `-p` 없이 띄운 것입니다.

**자주 쓰는 형태**

```bash
# 컨테이너 포트 하나만 확인
docker port <CONTAINER_NAME> <CONTAINER_PORT>
```

</details>

<details className="command">
<summary>`docker network ls`</summary>

Docker 네트워크 목록을 보여 줍니다. compose는 `<PROJECT_NAME>_default`라는 네트워크를 자동으로 만듭니다.

**사용 목적**: compose가 만든 네트워크 이름을 찾습니다.

**대표 옵션**

- `-f`, `--filter`: 조건으로 추립니다. 예: `name=<NETWORK_NAME>`

**자주 쓰는 형태**

```bash
docker network ls
```

</details>

<details className="command">
<summary>`docker network inspect <NETWORK_NAME>`</summary>

네트워크의 IP 대역과 연결된 컨테이너, 컨테이너마다 받은 IP를 보여 줍니다.

**사용 목적**: 컨테이너끼리 통신이 안 될 때 같은 네트워크에 있는지 확인합니다. 사내망과 IP 대역이 겹치는지도 봅니다.

**대표 옵션**

- `-f`, `--format`: 원하는 값만 뽑습니다.

**자주 쓰는 형태**

```bash
# 연결된 컨테이너 이름만 보기
docker network inspect -f '{{range .Containers}}{{.Name}} {{end}}' <NETWORK_NAME>
```

</details>

<details className="command">
<summary>`docker run --rm --network container:<CONTAINER_NAME> nicolaka/netshoot <COMMAND>`</summary>

네트워크 진단 도구가 든 컨테이너를 띄워 다른 컨테이너의 네트워크를 함께 쓰게 합니다. 대상 컨테이너 안에서 명령을 친 것과 같은 네트워크 상태가 보입니다.

**사용 목적**: 이미지에 `curl`이나 `ss`가 없을 때 앱 이미지를 건드리지 않고 네트워크를 살펴봅니다.

**자주 쓰는 형태**

```bash
# 열려 있는 포트 보기
docker run --rm --network container:<CONTAINER_NAME> nicolaka/netshoot ss -lntp

# 다른 서비스에 접속되는지 보기
docker run --rm --network container:<CONTAINER_NAME> nicolaka/netshoot curl -sv http://<HOST>:<PORT>
```

</details>

### 이미지가 문제일 때

<details className="command">
<summary>`push`나 `pull`이 실패할 때</summary>

| 오류 문구 | 원인 | 할 일 |
| --- | --- | --- |
| `denied`, `unauthorized` | 로그인하지 않았거나 권한이 없음. 이름에 레지스트리 주소를 빠뜨려 Docker Hub로 올리려는 경우도 많음 | 이름 앞의 주소를 확인하고 `docker login <REGISTRY>` |
| `tag does not exist`, `An image does not exist locally` | 그 이름의 이미지가 내 PC에 없음 | `docker images`로 이름과 태그를 확인하고 `docker tag` |
| `manifest unknown`, `not found` | 그 태그가 레지스트리에 없음 | 태그 오타, `push`를 했는지 확인 |
| `no matching manifest for linux/amd64` | 서버 CPU용 이미지가 없음 | `--platform linux/amd64`로 다시 빌드 |
| `server gave HTTP response to HTTPS client` | 사내 레지스트리가 HTTP만 지원 | 아래처럼 등록 |
| `x509: certificate signed by unknown authority` | 사설 인증서를 믿지 않음 | 인증서를 `/etc/docker/certs.d/<REGISTRY>/ca.crt`에 둠 |

HTTP 레지스트리는 접속하는 쪽 서버의 `/etc/docker/daemon.json`에 등록합니다. 이미 있는 파일이면 항목만 더합니다.

```json
{
  "insecure-registries": ["<REGISTRY>"]
}
```

```bash
sudo systemctl restart docker
```

**주의**: Docker를 재시작하면 돌던 컨테이너도 함께 멈춥니다. <Term>재시작 정책</Term>이 없는 컨테이너는 다시 뜨지 않으니 `docker ps`를 먼저 적어 둡니다. 통신이 암호화되지 않으므로 HTTP 등록은 사내망에서만 씁니다.

</details>

<details className="command">
<summary>빌드가 느리고 이미지가 클 때</summary>

Docker는 Dockerfile을 위에서부터 실행하고, 바뀌지 않은 줄까지는 지난 결과를 다시 씁니다. 한 줄이 바뀌면 그 아래는 모두 다시 실행합니다. 코드를 먼저 복사하고 패키지를 설치하면 코드 한 글자만 고쳐도 설치를 처음부터 다시 합니다. 자주 바뀌는 것을 아래에 둡니다.

```dockerfile
# 1단계: 패키지를 설치한다. 빌드 도구는 여기에만 남는다
FROM python:3.12-slim AS build
WORKDIR /app
RUN python -m venv /venv
COPY requirements.txt .
RUN /venv/bin/pip install --no-cache-dir -r requirements.txt

# 2단계: 실행에 필요한 것만 가져온다
FROM python:3.12-slim
WORKDIR /app
COPY --from=build /venv /venv
COPY . .
RUN useradd --uid 1000 app
USER app
CMD ["/venv/bin/python", "main.py"]
```

- `requirements.txt`만 먼저 복사해 설치하므로 코드만 고치면 설치 단계는 건너뜁니다.
- 단계를 나누면 컴파일러 같은 빌드 도구가 최종 이미지에 들어가지 않습니다.
- `USER app`으로 root가 아닌 계정에서 돌립니다.

`COPY . .`에 필요 없는 파일이 딸려 들어가지 않게 `.dockerignore`를 둡니다. `.env`를 빼지 않으면 비밀번호가 이미지에 담겨 레지스트리까지 올라갑니다.

```text
.git
.venv
__pycache__
node_modules
.env
```

무엇이 용량을 차지하는지는 단계별 크기로 찾습니다.

```bash
docker history --format '{{.Size}}\t{{.CreatedBy}}' <IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>`docker history <IMAGE_NAME>:<TAG>`</summary>

이미지를 이루는 layer를 최신 순서로 보여 줍니다. layer마다 만든 명령과 크기가 나옵니다.

**사용 목적**: 이미지가 큰 원인을 찾거나 남이 만든 이미지가 어떻게 빌드됐는지 짐작합니다.

**대표 옵션**

- `--no-trunc`: 명령을 자르지 않고 모두 보여 줍니다.
- `--format`: 원하는 칸만 출력합니다.

**자주 쓰는 형태**

```bash
# 크기와 명령만 보기
docker history --no-trunc --format '{{.Size}}\t{{.CreatedBy}}' <IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>`docker buildx imagetools inspect <REGISTRY>/<IMAGE_NAME>:<TAG>`</summary>

이미지를 받지 않고 레지스트리에 있는 <Term>manifest</Term>를 봅니다. 지원하는 CPU 구조와 고유값(<Term>digest</Term>)이 나옵니다.

**사용 목적**: 서버에 배포하기 전에 `linux/amd64`가 들어 있는지, 방금 올린 이미지가 맞는지 확인합니다.

**대표 옵션**

- `--raw`: manifest 원문을 JSON으로 출력합니다.

**자주 쓰는 형태**

```bash
docker buildx imagetools inspect <REGISTRY>/<IMAGE_NAME>:<TAG>
```

</details>

### 디스크가 찼을 때

<details className="command">
<summary>서버 디스크가 찼을 때</summary>

배포할 때마다 옛 이미지가 쌓이고, 로그 파일도 기본 설정에서는 끝없이 커집니다. 지우기 전에 무엇이 차지하는지부터 봅니다.

```bash
# 1. 이미지, 컨테이너, 볼륨, 빌드 캐시 가운데 무엇이 큰지
docker system df

# 2. 컨테이너별 로그 파일 크기
sudo sh -c 'du -h /var/lib/docker/containers/*/*-json.log | sort -h | tail'
```

되돌리기 어려운 것은 뒤로 미루고 안전한 것부터 지웁니다.

```bash
# 3. 빌드 캐시. 다음 빌드가 느려질 뿐이다
docker builder prune

# 4. 빌드한 지 7일이 지났고 어떤 컨테이너도 쓰지 않는 이미지
docker image prune -a --filter "until=168h"

# 5. 로그 파일 비우기. 필요한 로그는 먼저 옮겨 둔다
sudo truncate -s 0 "$(docker inspect -f '{{.LogPath}}' <CONTAINER_NAME>)"
```

**주의**: 4번은 되돌릴 때 쓸 이전 버전도 지울 수 있습니다. 레지스트리에 그 태그가 남아 있는지 먼저 확인합니다. `docker volume prune`과 `docker system prune --volumes`는 DB 데이터까지 지울 수 있으니 급하다고 치지 않습니다.

다시 차지 않게 로그 크기에 상한을 둡니다. `/etc/docker/daemon.json`에 적으면 Docker를 재시작한 뒤 **새로 만드는 컨테이너부터** 적용됩니다.

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "50m", "max-file": "3" }
}
```

</details>

<details className="command">
<summary>`docker system df`</summary>

이미지, 컨테이너, 볼륨, <Term>빌드 캐시</Term>가 차지하는 용량을 보여 줍니다. RECLAIMABLE 칸은 지울 수 있는 용량입니다.

**사용 목적**: 서버 디스크가 찼을 때 무엇부터 지울지 정합니다.

**대표 옵션**

- `-v`, `--verbose`: 이미지와 볼륨 하나하나의 용량을 보여 줍니다.

**자주 쓰는 형태**

```bash
docker system df -v
```

</details>

<details className="command">
<summary>`docker image prune`</summary>

<Term>tag</Term>가 없는 이미지(dangling image)를 지웁니다. 같은 tag로 반복해서 빌드하면 옛 이미지가 이렇게 남습니다.

**사용 목적**: 배포나 빌드를 반복한 서버에서 옛 이미지를 정리합니다.

**대표 옵션**

- `-a`, `--all`: tag가 있어도 어떤 컨테이너도 쓰지 않으면 지웁니다.
- `--filter`: 조건을 겁니다. `until=168h`는 만든 지 7일이 넘은 것입니다.
- `-f`, `--force`: 확인을 묻지 않습니다.

**자주 쓰는 형태**

```bash
# 7일이 지났고 쓰지 않는 이미지 모두 지우기
docker image prune -a --filter "until=168h"
```

**주의**: 되돌릴 때 쓸 이전 버전이 레지스트리에 남아 있는지 먼저 확인합니다.

</details>

<details className="command">
<summary>`docker rmi <IMAGE_NAME>:<TAG>`</summary>

이미지를 골라 지웁니다. 같은 이미지에 이름이 여러 개면 그 이름만 떼고 마지막 이름을 지울 때 실제로 지웁니다. 컨테이너가 쓰고 있으면 지워지지 않습니다.

**사용 목적**: 잘못 만든 이미지나 특정 버전 하나만 지웁니다.

**대표 옵션**

- `-f`, `--force`: 멈춘 컨테이너가 쓰고 있어도 지웁니다.

**자주 쓰는 형태**

```bash
docker rmi <IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>`docker container prune`</summary>

멈춘 컨테이너를 모두 지웁니다. 컨테이너 안에만 있던 파일과 로그도 사라집니다.

**사용 목적**: `--rm` 없이 돌린 일회용 컨테이너를 한꺼번에 치웁니다.

**대표 옵션**

- `--filter`: 조건을 겁니다. `until=24h`는 만든 지 하루가 넘은 것입니다.
- `-f`, `--force`: 확인을 묻지 않습니다.

**자주 쓰는 형태**

```bash
docker container prune --filter "until=24h"
```

</details>

<details className="command">
<summary>`docker builder prune`</summary>

쓰지 않는 빌드 캐시를 지웁니다. 다음 빌드는 캐시가 없어 느려집니다.

**사용 목적**: 빌드를 자주 하는 서버의 디스크를 비웁니다.

**대표 옵션**

- `-a`, `--all`: 남아 있는 캐시까지 모두 지웁니다.
- `--filter`: 조건을 겁니다. 예: `until=168h`

**자주 쓰는 형태**

```bash
docker builder prune --filter "until=168h"
```

</details>

<details className="command">
<summary>`docker volume prune`</summary>

어떤 컨테이너에도 붙지 않은 익명 볼륨을 지웁니다. 이름 있는 볼륨은 기본으로 남깁니다.

**사용 목적**: 이름 없이 만들어져 쌓인 볼륨을 정리합니다.

**대표 옵션**

- `-a`, `--all`: 이름 있는 볼륨도 쓰이지 않으면 지웁니다.
- `-f`, `--force`: 확인을 묻지 않습니다.

**자주 쓰는 형태**

```bash
# 지울 후보를 먼저 보기
docker volume ls -f dangling=true
docker volume prune
```

**주의**: `-a`는 컨테이너를 지우고 데이터만 남겨 둔 DB 볼륨도 지웁니다.

</details>

<details className="command">
<summary>`docker system prune`</summary>

멈춘 컨테이너, 안 쓰는 네트워크, tag 없는 이미지, 안 쓰는 빌드 캐시를 한 번에 지웁니다.

**사용 목적**: 개발용 PC를 통째로 정리합니다. 운영 서버에서는 위 명령으로 종류를 골라 지웁니다.

**대표 옵션**

- `-a`, `--all`: 쓰지 않는 이미지까지 모두 지웁니다.
- `--volumes`: 쓰지 않는 익명 볼륨도 지웁니다.
- `-f`, `--force`: 확인을 묻지 않습니다.

**자주 쓰는 형태**

```bash
docker system prune
```

</details>

### Docker 자체가 이상할 때

<details className="command">
<summary>`docker version`</summary>

명령을 치는 쪽(Client)과 실제로 컨테이너를 돌리는 쪽(Server)의 버전을 보여 줍니다. Server 쪽에서 오류가 나면 Docker가 꺼져 있거나 접속 권한이 없는 것입니다.

**사용 목적**: Docker에 접속이 되는지와 버전을 확인합니다.

**대표 옵션**

- `-f`, `--format`: 원하는 값만 뽑습니다.

**자주 쓰는 형태**

```bash
docker version --format '{{.Server.Version}}'
```

</details>

<details className="command">
<summary>`docker info`</summary>

컨테이너 수, 저장 경로, 로그 방식, CPU와 메모리 같은 Docker 전체 설정을 보여 줍니다.

**사용 목적**: 이미지가 어느 디스크에 저장되는지(`Docker Root Dir`), 사내 레지스트리가 등록돼 있는지(`Insecure Registries`) 확인합니다.

**대표 옵션**

- `-f`, `--format`: 원하는 값만 뽑습니다.

**자주 쓰는 형태**

```bash
docker info --format '{{.DockerRootDir}}'
```

</details>

<details className="command">
<summary>`sudo journalctl -u docker`</summary>

<Term>systemd</Term>를 쓰는 리눅스 서버에서 Docker 서비스 자체의 로그를 봅니다. 컨테이너 로그가 아니라 Docker가 컨테이너를 띄우고 네트워크를 만드는 과정의 기록입니다.

**사용 목적**: 컨테이너 로그에는 아무것도 없는데 컨테이너가 안 뜰 때 씁니다.

**대표 옵션**

- `-f`: 새 로그를 계속 따라갑니다.
- `--since`: 시작 시각을 정합니다.
- `-n`: 끝에서 몇 줄만 보여 줍니다.

**자주 쓰는 형태**

```bash
sudo journalctl -u docker --since "1 hour ago"
```

</details>

## 가끔 쓰는 명령어

<details className="command">
<summary>`docker cp <CONTAINER_NAME>:<CONTAINER_PATH> <HOST_PATH>`</summary>

컨테이너와 호스트 사이에서 파일이나 폴더를 복사합니다. 앞이 원본이고 뒤가 대상이라 순서를 바꾸면 호스트 파일을 컨테이너에 넣습니다. 멈춘 컨테이너에서도 됩니다.

**사용 목적**: 마운트하지 않은 로그나 덤프 파일을 꺼냅니다. 죽어서 `exec`로 못 들어가는 컨테이너에서 파일을 건질 때도 씁니다.

**대표 옵션**

- `-a`, `--archive`: 소유자와 권한을 유지합니다.
- `-L`, `--follow-link`: 심볼릭 링크 대신 링크가 가리키는 파일을 복사합니다.

**자주 쓰는 형태**

```bash
# 컨테이너 → 호스트
docker cp <CONTAINER_NAME>:<CONTAINER_PATH> <HOST_PATH>

# 호스트 → 컨테이너
docker cp <HOST_PATH> <CONTAINER_NAME>:<CONTAINER_PATH>
```

</details>

<details className="command">
<summary>`docker update <CONTAINER_NAME>`</summary>

컨테이너를 다시 만들지 않고 재시작 정책과 자원 상한을 바꿉니다. 포트, 환경 변수, 볼륨은 바꿀 수 없습니다.

**사용 목적**: 재부팅 뒤 자동으로 뜨지 않는 컨테이너나 메모리 상한이 작은 컨테이너를 중단 없이 고칩니다.

**대표 옵션**

- `--restart`: 재시작 정책을 바꿉니다. `no`, `on-failure`, `always`, `unless-stopped`가 있습니다.
- `-m`, `--memory`: 메모리 상한을 바꿉니다.
- `--memory-swap`: 메모리와 swap을 더한 상한입니다. 메모리 상한을 올릴 때 함께 줘야 할 수 있습니다.
- `--cpus`: CPU 상한을 바꿉니다.

**자주 쓰는 형태**

```bash
docker update --restart unless-stopped <CONTAINER_NAME>
docker update --memory 4g --memory-swap 4g <CONTAINER_NAME>
```

</details>

<details className="command">
<summary>`docker buildx build --platform <PLATFORM> -t <IMAGE_NAME>:<TAG> --push .`</summary>

<Term>BuildKit</Term>의 확장 기능으로 빌드합니다. 내 PC와 다른 CPU 구조용 이미지를 만들고 빌드하면서 <Term>레지스트리</Term>에 바로 올릴 수 있습니다.

**사용 목적**: Apple Silicon Mac에서 만든 이미지를 amd64 서버에 올릴 때 씁니다. 구조가 다르면 서버에서 `exec format error`가 납니다.

**대표 옵션**

- `--platform`: 대상 구조입니다. `linux/amd64,linux/arm64`처럼 여러 개를 줄 수 있습니다.
- `--push`: 결과를 레지스트리에 올립니다.
- `--load`: 결과를 내 PC의 이미지 목록에 넣습니다.
- `--provenance=false`: 빌드 출처 정보를 붙이지 않습니다.
- `--sbom=false`: 부품 목록을 붙이지 않습니다.

**자주 쓰는 형태**

```bash
# 레지스트리에 이미지 한 줄만 올라가게 빌드해 올리기
docker buildx build --platform linux/amd64 \
  --provenance=false --sbom=false \
  -t <REGISTRY>/<IMAGE_NAME>:<TAG> --push .
```

**주의**: 레지스트리 화면에 `unknown/unknown` 항목이 함께 보이면 <Term k="provenance">출처 정보</Term>가 붙은 것입니다. 위 예처럼 두 옵션을 끄면 사라집니다.

</details>

<details className="command">
<summary>`docker compose run --rm <SERVICE_NAME> <COMMAND>`</summary>

서비스 설정을 그대로 쓰는 컨테이너를 새로 하나 띄워 명령을 실행합니다. 돌고 있는 컨테이너에 들어가는 `exec`와 달리 서비스가 꺼져 있어도 됩니다. 의존하는 서비스는 함께 뜹니다.

**사용 목적**: DB migration이나 배치 스크립트를 한 번 돌립니다.

**대표 옵션**

- `--rm`: 끝나면 컨테이너를 지웁니다.
- `--no-deps`: 의존하는 서비스를 띄우지 않습니다.
- `-e`, `--env`: 환경 변수를 더합니다.
- `--entrypoint`: 시작 프로그램을 바꿉니다.
- `-P`, `--service-ports`: 서비스에 적힌 포트를 엽니다. 기본으로는 열지 않습니다.

**자주 쓰는 형태**

```bash
docker compose run --rm <SERVICE_NAME> python manage.py migrate
```

</details>

<details className="command">
<summary>`docker network create <NETWORK_NAME>`</summary>

네트워크를 새로 만듭니다. 이렇게 만든 네트워크 안에서는 컨테이너 이름으로 서로 부를 수 있습니다. 기본 `bridge` 네트워크에서는 이름으로 부를 수 없습니다.

**사용 목적**: 따로 띄운 컨테이너들을 이름으로 통신하게 합니다.

**대표 옵션**

- `--subnet`: IP 대역을 직접 정합니다. 사내망과 겹칠 때 씁니다.
- `-d`, `--driver`: 네트워크 종류입니다. 기본값은 `bridge`입니다.

**자주 쓰는 형태**

```bash
docker network create --subnet 172.30.0.0/16 <NETWORK_NAME>
```

</details>

<details className="command">
<summary>`docker network connect <NETWORK_NAME> <CONTAINER_NAME>`</summary>

돌고 있는 컨테이너를 네트워크에 추가로 연결합니다. 원래 있던 네트워크도 유지됩니다. 끊을 때는 `docker network disconnect`를 씁니다.

**사용 목적**: 서로 다른 compose 프로젝트의 컨테이너를 다시 띄우지 않고 잇습니다.

**대표 옵션**

- `--alias`: 이 네트워크에서 쓸 다른 이름을 붙입니다.

**자주 쓰는 형태**

```bash
docker network connect --alias <ALIAS> <NETWORK_NAME> <CONTAINER_NAME>
```

</details>

<details className="command">
<summary>`docker volume ls`</summary>

볼륨 목록을 보여 줍니다. 이름이 긴 16진수면 이름을 정하지 않고 만들어진 <Term>익명 볼륨</Term>입니다.

**사용 목적**: DB 데이터가 어느 볼륨에 있는지 찾습니다.

**대표 옵션**

- `-f`, `--filter`: 조건으로 추립니다. `dangling=true`는 어떤 컨테이너에도 붙지 않은 볼륨입니다.
- `-q`, `--quiet`: 이름만 출력합니다.

**자주 쓰는 형태**

```bash
docker volume ls -f dangling=true
```

</details>

<details className="command">
<summary>`docker volume inspect <VOLUME_NAME>`</summary>

볼륨을 만든 시각과 호스트에서의 저장 경로(Mountpoint)를 보여 줍니다. Docker Desktop에서는 이 경로가 PC가 아니라 내부 가상 머신 안에 있습니다.

**사용 목적**: 데이터가 실제로 어디에 있는지 확인합니다.

**대표 옵션**

- `-f`, `--format`: 원하는 값만 뽑습니다.

**자주 쓰는 형태**

```bash
docker volume inspect -f '{{.Mountpoint}}' <VOLUME_NAME>
```

</details>

<details className="command">
<summary>`docker run --rm -v <VOLUME_NAME>:/from -v "$PWD":/to alpine tar czf /to/<FILE>.tar.gz -C /from .`</summary>

일회용 컨테이너에 볼륨과 현재 폴더를 함께 붙여 볼륨 내용을 압축 파일로 만듭니다. Docker에 볼륨 백업 명령이 따로 없어 이렇게 합니다.

**사용 목적**: 볼륨을 백업하거나 다른 서버로 옮깁니다. DB는 컨테이너를 멈추고 해야 파일이 어긋나지 않습니다.

**자주 쓰는 형태**

```bash
# 압축 파일을 새 볼륨에 되돌리기
docker run --rm -v <VOLUME_NAME>:/to -v "$PWD":/from alpine \
  tar xzf /from/<FILE>.tar.gz -C /to
```

</details>

<details className="command">
<summary>`docker context ls`</summary>

명령을 보낼 Docker 서버 목록을 보여 줍니다. 별표가 붙은 것이 지금 쓰는 곳이고 `docker context use <CONTEXT_NAME>`으로 바꿉니다.

**사용 목적**: 로컬 Docker와 원격 서버를 오갈 때 엉뚱한 곳에 명령을 보내지 않게 확인합니다.

**자주 쓰는 형태**

```bash
# SSH로 원격 서버의 Docker 등록하기
docker context create <CONTEXT_NAME> --docker "host=ssh://<USER>@<HOST>"
```

</details>
