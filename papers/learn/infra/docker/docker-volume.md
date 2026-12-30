---
title: 도커 볼륨 (volume, bind mount)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerVolumeLifetime from '@site/src/components/viz/infra/docker/DockerVolumeLifetime';

컨테이너 안에서 쓴 파일은 컨테이너를 지우면 함께 사라집니다. <Term>볼륨</Term>은 파일을 컨테이너 바깥에 두고 컨테이너 안의 한 경로에 붙여 쓰는 방법입니다. 컨테이너를 새 버전으로 갈아 끼워도 DB 데이터와 업로드 파일이 남는 것은 이 덕분입니다.

이런 상황에서 쓰입니다.

- **DB 컨테이너를 다시 만들 때 데이터를 지켜야 할 때**
- **개발 중에 고친 코드를 이미지 빌드 없이 컨테이너에 반영하고 싶을 때**
- **`Permission denied`로 파일을 못 쓸 때**
- **서버를 옮기거나 백업해야 할 때**

## 문제점

`summary-api`가 문서 요약 결과를 컨테이너 안의 `/app/output` 폴더에 파일로 쌓는다고 합시다.

```bash
docker run -d --name summary-api registry.example.com/team/summary-api:1.4.2
```

일주일 뒤 새 버전을 배포하려고 컨테이너를 지우고 새 이미지로 다시 띄웠더니 결과 파일이 하나도 없습니다. 컨테이너가 파일을 쓰는 곳은 이미지 레이어 위에 얹은 그 컨테이너 전용의 <Term>쓰기 층</Term>이고, 컨테이너를 지우면 그 층도 지워지기 때문입니다. 새 컨테이너는 빈 쓰기 층으로 시작합니다.

<DockerVolumeLifetime />

그림의 주황 칸이 쓰기 층입니다. Next를 눌러 컨테이너를 지우면 주황 칸의 파일은 사라지고 초록색 볼륨의 파일은 남습니다. 직접 해 봐도 같습니다. 쓰기 층에 만든 `/tmp/result.txt`는 컨테이너를 지우고 다시 만들면 이렇게 됩니다.

```text
cat: can't open '/tmp/result.txt': No such file or directory
```

`docker stop`과 `docker start`만 했다면 같은 컨테이너라서 파일이 남아 있습니다. 사라지는 것은 `rm`할 때입니다. 다만 배포는 대개 옛 컨테이너를 지우고 새 컨테이너를 만드는 일이라, 남겨야 할 파일은 처음부터 바깥에 둬야 합니다.

## 세 가지 방식

컨테이너 바깥의 저장 공간을 붙이는 방법은 셋입니다. 무엇을 붙이는지가 다릅니다.

| | <Term>named volume</Term> | <Term>bind mount</Term> | <Term>tmpfs</Term> |
| --- | --- | --- | --- |
| 저장 위치 | 도커가 관리하는 곳 | 내가 적은 호스트 경로 | 메모리 |
| 적는 법 | `-v summary-data:/data` | `-v "$PWD/src":/app/src` | `--tmpfs /scratch` |
| 컨테이너를 지우면 | 남음 | 남음(원래 호스트 파일) | 사라짐 |
| 주로 쓰는 곳 | DB 데이터, 업로드 파일 | 개발 중 코드, 설정 파일 | 잠깐 쓰는 임시 파일 |

`-v`의 왼쪽이 `/`나 `.`로 시작하면 bind mount이고 그냥 이름이면 볼륨입니다. 경로를 쓰려다 `./` 없이 `-v src:/app/src`라고 적으면 `src`라는 이름의 빈 볼륨이 생깁니다. `--mount type=bind,src=...,dst=...`처럼 풀어 쓰면 종류를 직접 적으므로 헷갈리지 않고, 호스트 경로가 없을 때 오류를 냅니다. `-v`는 없는 경로를 폴더로 만들어 버립니다.

### named volume

데이터를 남기는 기본 선택입니다. DB가 대표적인 예이고, postgres 17 이미지는 데이터를 `/var/lib/postgresql/data`에 둡니다.

```bash
docker volume create summary-db
docker run -d --name db \
  -e POSTGRES_PASSWORD=<PASSWORD> \
  -v summary-db:/var/lib/postgresql/data \
  postgres:17
```

이제 `docker rm -f db` 뒤에 같은 `-v`로 다시 띄우면 데이터가 이어집니다. 호스트의 어느 디렉터리에 저장되는지는 신경 쓰지 않아도 됩니다. 맥과 윈도우에서는 도커가 도는 리눅스 VM 안에 있어 Finder나 탐색기에서 바로 열 수 없습니다.

`-v`를 빼면 어떻게 될까요. 이 이미지는 데이터 경로를 볼륨으로 선언해 두었습니다. 그래서 <Term>익명 볼륨</Term>이 자동으로 생기고 데이터가 쓰기 층에 쌓이지는 않습니다. 하지만 새 컨테이너는 옛 익명 볼륨을 다시 붙이지 않습니다. 데이터는 디스크 어딘가에 남았는데 DB는 비어 보이는 상태가 됩니다. 이름을 꼭 적습니다.

### bind mount

개발할 때 코드를 고칠 때마다 이미지를 빌드하기는 번거롭습니다. 내 PC의 폴더를 그대로 붙이면 편집기에서 저장한 내용이 컨테이너에 바로 보입니다.

```bash
docker run --rm -p 127.0.0.1:8000:8000 \
  -v "$PWD/src":/app/src \
  registry.example.com/team/summary-api:1.4.2
```

앱이 파일 변경을 감지해 다시 읽는 기능(`uvicorn --reload` 등)은 따로 켜야 합니다. 컨테이너는 호스트 파일을 고치거나 지울 수도 있으므로 읽기만 필요하면 `:ro`를 붙입니다.

### tmpfs

디스크에 남기고 싶지 않은 임시 파일에 씁니다.

```bash
docker run -d --tmpfs /scratch:size=64m registry.example.com/team/summary-api:1.4.2
```

`/scratch`에 파일을 만든 뒤 `docker restart`를 하면 파일이 없어집니다. 쓴 양은 메모리를 차지하므로 `size`로 상한을 둡니다.

## 붙인 자리에 원래 파일이 있을 때

이미지의 그 경로에 이미 파일이 있으면 방식에 따라 결과가 다릅니다. nginx 이미지의 웹 폴더 `/usr/share/nginx/html`에는 `index.html`과 `50x.html`이 들어 있습니다. 여기에 세 가지를 붙이고 `ls`를 한 결과입니다.

| 붙인 것 | `ls` 결과 | 일어난 일 |
| --- | --- | --- |
| 빈 named volume | `50x.html index.html` | 이미지의 파일이 볼륨으로 **복사**됨 |
| `old.txt`가 든 named volume | `old.txt` | 볼륨 내용이 이미지 파일을 **가림** |
| 빈 호스트 폴더(bind mount) | (아무것도 없음) | 빈 폴더가 이미지 파일을 **가림**. 복사 없음 |

"처음 한 번 복사"는 빈 볼륨에만 있는 규칙입니다. 그래서 두 가지 함정이 생깁니다.

- 이미지를 새 버전으로 올려도 이미 내용이 있는 볼륨에는 새 파일이 들어가지 않습니다. 코드를 볼륨에 두면 배포해도 옛 코드가 도는 일이 생깁니다.
- bind mount로 `/app` 전체를 덮으면 이미지 빌드 때 `/app` 안에 설치한 라이브러리(예: `node_modules`)까지 가려집니다. 필요한 하위 폴더만 붙입니다.

## UID와 권한

리눅스는 파일의 주인을 이름이 아니라 번호(<Term k="UID와 GID">UID</Term>)로 기억합니다. 컨테이너를 root가 아닌 UID 1000으로 띄우고, 이미지에 없는 경로 `/data`에 새 볼륨을 붙여 파일을 만들면 실패합니다.

```text
uid=1000 gid=1000 groups=1000
drwxr-xr-x    2 0        0             4096 Dec 30 06:08 /data
touch: /data/a: Permission denied
```

`/data`의 주인이 0번(root)이고 다른 사용자에게는 쓰기 권한이 없기 때문입니다. 고치는 방법은 둘입니다.

```dockerfile
# 방법 1: 이미지에서 폴더를 만들고 주인을 정해 둡니다
RUN mkdir /data && chown 1000:1000 /data
USER 1000
```

빈 볼륨에 이미지 내용이 복사될 때 주인 번호도 함께 옮겨 가므로, 이렇게 빌드한 이미지에 새 볼륨을 붙이면 `/data`가 `1000 1000`이 되고 파일이 만들어집니다.

```bash
# 방법 2: 이미 만든 볼륨은 root 컨테이너로 한 번 주인을 바꿉니다
docker run --rm -v summary-data:/data --user root <IMAGE_NAME>:<TAG> chown -R 1000:1000 /data
```

bind mount는 호스트 폴더의 주인 번호가 그대로 보입니다. 리눅스 서버에서는 호스트 폴더의 주인과 컨테이너의 UID를 맞춰야 합니다. 맥의 Docker Desktop은 파일 공유 계층이 중간에서 처리해 문제가 드러나지 않을 수 있고, 그대로 리눅스 서버에 올렸을 때 처음 생기기도 합니다. 번호와 권한 비트를 읽는 법은 [파일 권한](../../cs/os/file-permission.md)에 있습니다.

## 백업

볼륨을 백업하는 전용 명령은 없습니다. 볼륨을 붙인 일회용 컨테이너에서 `tar`로 묶어 호스트 폴더에 씁니다.

```bash
# 백업: 볼륨(읽기 전용) → 현재 폴더의 파일
docker run --rm -v summary-data:/from:ro -v "$PWD":/to \
  nginx:alpine tar czf /to/data.tar.gz -C /from .

# 복원: 새 볼륨에 풀기
docker volume create summary-data-restore
docker run --rm -v summary-data-restore:/to -v "$PWD":/from:ro \
  nginx:alpine tar xzf /from/data.tar.gz -C /to
```

`tar`가 들어 있는 작은 이미지면 되고 여기서는 `nginx:alpine`을 썼습니다. 이 방법으로 `result.txt` 하나를 백업해 새 볼륨에 풀면 내용이 그대로 읽힙니다.

DB는 돌고 있는 중에 파일을 묶으면 앞뒤가 맞지 않는 상태가 담길 수 있습니다. 컨테이너를 멈추고 묶거나, postgres라면 `pg_dump` 같은 DB의 백업 도구를 씁니다.

## 흔한 실수

- **`docker compose down -v`나 `docker volume prune -a`를 습관으로 치기**: 볼륨까지 지웁니다. 지운 볼륨은 되돌릴 수 없습니다.
- **bind mount를 운영 서버의 DB에 무심코 쓰기**: 폴더 권한과 경로가 서버마다 달라 옮기기 어렵습니다. DB 데이터는 named volume이 기본 선택입니다.
- **볼륨이 있으니 백업됐다고 생각하기**: 볼륨은 같은 서버의 디스크에 있습니다. 디스크가 고장 나면 함께 잃습니다.

볼륨을 여러 서버가 함께 써야 하거나 서버가 바뀌어도 따라다녀야 하면 도커 한 대의 범위를 넘습니다. 쿠버네티스는 [PV와 PVC](../kubernetes/volume-pvc.md)로 이 일을 다룹니다. 조회와 정리 명령은 [Docker 실무](../practice/docker.md)에 있습니다.

## 정리

1. 쓰기 층은 컨테이너와 함께 삭제
   - 남길 파일은 처음부터 바깥에
2. 세 가지 방식
   - named volume은 데이터, bind mount는 개발 중 코드와 설정, tmpfs는 임시 파일
3. 붙인 자리의 원래 파일
   - 빈 볼륨에만 이미지 내용이 복사됨. 내용 있는 볼륨과 bind mount는 가림
4. 권한은 UID 번호로 판단
   - 이미지에서 `chown`해 두면 새 볼륨에 따라감
5. 볼륨은 백업이 아님
   - `tar` 묶음이나 DB 백업 도구를 따로

## 퀴즈

<Quiz items={[
  {ask: '설정 파일이 든 볼륨으로 앱을 띄우고 있습니다. 새 이미지에는 기본 설정 파일이 추가됐는데 배포해도 컨테이너에 보이지 않습니다. 이유는 무엇입니까?', opts: ['내용이 있는 볼륨에는 이미지 파일이 복사되지 않고 볼륨이 그 경로를 가린다', '새 이미지의 레이어를 받지 못했다', '볼륨은 컨테이너를 다시 만들면 비워진다'], ans: 0, why: '이미지 내용이 볼륨으로 복사되는 것은 볼륨이 비어 있을 때뿐입니다. 이후에는 볼륨에 든 것만 보입니다.'},
  {ask: '리눅스 서버에서 UID 1000으로 도는 앱이 -v /srv/uploads:/data 에 파일을 쓰다 Permission denied가 납니다. /srv/uploads의 주인은 root입니다. 무엇을 합니까?', opts: ['호스트의 /srv/uploads 주인을 1000으로 바꾼다', '이미지의 /data를 chown하면 bind mount에도 적용된다', '컨테이너를 다시 시작한다'], ans: 0, why: 'bind mount는 호스트 폴더를 그대로 보여 주므로 호스트 쪽의 주인 번호가 기준입니다. 이미지에서 정한 권한은 가려지고, 복사도 일어나지 않습니다.'},
]} />

## 영상으로 보기

- [[따배도] 8-1. Docker Container Storage - 이론편](https://www.youtube.com/watch?v=JcgrQnkIePE): TTABAE-LEARN, 약 12분

<details>
<summary>더 깊이: postgres 18의 경로 변경, 볼륨 옵션, 참고한 문서</summary>

**postgres 18부터 경로가 다릅니다.** 공식 이미지 18은 볼륨을 `/var/lib/postgresql`에 붙이고 데이터를 그 아래 버전별 폴더에 둡니다. 17 이하의 `/var/lib/postgresql/data`를 그대로 옮겨 쓰면 안 됩니다. 메이저 버전을 올릴 때는 데이터 파일을 그대로 붙이는 것만으로는 안 되고 `pg_upgrade`나 dump 복원이 필요합니다.

**복사를 끄기.** `--mount type=volume,src=data,dst=/data,volume-nocopy`로 붙이면 빈 볼륨이어도 이미지 내용을 복사하지 않습니다.

**익명 볼륨과 `--rm`.** `--rm`으로 띄운 컨테이너는 끝날 때 익명 볼륨도 지웁니다. 이름 있는 볼륨은 남습니다.

**tmpfs와 swap.** tmpfs의 내용은 메모리가 부족하면 호스트의 swap으로 나갈 수 있습니다. 비밀값이 디스크에 절대 기록되지 않는다고 보장하는 장치는 아닙니다.

참고한 문서

- 볼륨: https://docs.docker.com/engine/storage/volumes/
- bind mount: https://docs.docker.com/engine/storage/bind-mounts/
- tmpfs: https://docs.docker.com/engine/storage/tmpfs/
- postgres 공식 이미지: https://hub.docker.com/_/postgres

</details>
