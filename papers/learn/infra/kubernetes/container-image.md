---
title: 컨테이너와 이미지 (container, image)
sidebar_position: 1
sidebar_custom_props:
  short: 컨테이너·이미지
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ContainerTagReuse from '@site/src/components/viz/infra/ContainerTagReuse';
import ContainerImageStructure from '@site/src/components/viz/infra/ContainerImageStructure';
import Term from '@site/src/components/Term';

<Term>컨테이너</Term>는 앱 하나를 다른 프로세스와 격리해서 실행하는 방식이고 <Term>컨테이너 이미지</Term>는 그 컨테이너를 띄우는 데 필요한 파일과 실행 설정을 묶은 꾸러미입니다. 쿠버네티스는 컨테이너를 직접 만들지 않습니다. 매니페스트에 적힌 이미지 이름을 보고 노드가 이미지를 받아 띄우게 할 뿐입니다. 그래서 이미지 이름 한 줄을 잘못 다루면 그 뒤의 설정이 아무리 정확해도 엉뚱한 코드가 돕니다.

이 섹션은 데이터 수신 API `ingest-api`를 namespace(클러스터 안을 나누는 이름 공간) `rag`에 띄우는 예제를 따라갑니다. 이 페이지가 다루는 부분은 Deployment(파드를 몇 개 어떻게 띄울지 적은 오브젝트) 매니페스트의 아래 세 줄입니다. 파드는 쿠버네티스가 컨테이너를 감싸 노드(컨테이너가 실제로 도는 서버)에 올리는 단위입니다.

```yaml
imagePullSecrets: [{name: registry-auth}]
image: registry.example.com/team/ingest-api:20261216.092613
imagePullPolicy: IfNotPresent
```

이런 상황에서 쓰입니다.

- **이미지 빌드와 push**: Dockerfile로 이미지를 만들어 사내 레지스트리에 올립니다.
- **배포한 코드가 바뀌지 않을 때**: 고쳐서 다시 올렸는데 파드가 옛 코드를 돌리는 원인이 대개 tag와 pull 정책에 있습니다.
- **레지스트리 화면이 이상할 때**: 이미지 하나를 올렸는데 항목이 여러 개 보이는 이유가 manifest 구조에 있습니다.
- **비공개 레지스트리**: 계정 정보가 없으면 노드가 이미지를 받지 못해 파드가 뜨지 않습니다.

## 문제점

개발 서버에서 `ingest-api`를 돌리고 있다고 합시다. 오전 9시에 이미지를 빌드해 `ingest-api:dev`로 올렸고 노드 1에서 잘 돌았습니다. 오후 2시에 버그를 고쳐 같은 `dev` tag로 다시 올리고 `kubectl apply`를 했습니다. 그런데 아무 일도 일어나지 않습니다. 매니페스트의 `image:` 줄이 오전과 글자 하나 다르지 않으니 쿠버네티스가 보기에는 바뀐 것이 없기 때문입니다.

그래서 파드를 다시 띄웠습니다. 이번에는 더 이상한 일이 생깁니다. 새 파드 하나는 고친 코드로 돌고 다른 하나는 여전히 옛 코드로 돕니다. 아래 그림이 그 순간입니다.

<ContainerTagReuse />

레지스트리의 `dev`는 오후 2시부터 새 이미지 `bbb`를 가리킵니다. 노드 1은 오전에 받아 둔 `dev`(`aaa`)를 갖고 있습니다. `imagePullPolicy: IfNotPresent`는 "노드에 있으면 받지 않는다"는 뜻이라서 노드 1은 레지스트리에 묻지도 않습니다. 처음 받는 노드 2만 `bbb`를 내려받습니다. 같은 이름 아래 두 버전이 함께 도는 셈입니다.

이 일을 풀려면 이미지가 무엇으로 이루어져 있는지, tag와 <Term>digest</Term>가 각각 무엇을 가리키는지부터 알아야 합니다. 아래에서 컨테이너, 이미지, 레지스트리 순서로 보고 마지막에 이 문제로 돌아옵니다.

## 컨테이너: 격리해서 실행하는 프로세스

컨테이너는 특별한 기계가 아니라 호스트에서 도는 평범한 프로세스입니다. 다만 운영체제가 그 프로세스에 울타리를 칩니다. 컨테이너 안의 `ingest-api`는 자기 파일 시스템만 보고(`/app`에 코드, `/usr/local/lib/python3.12`에 라이브러리), 자기 프로세스 목록만 보고, CPU와 메모리도 정해진 만큼만 씁니다. 호스트에 python이 깔려 있지 않아도, 옆 컨테이너가 다른 버전의 python을 써도 서로 부딪히지 않습니다.

<Term>가상 머신</Term>과 비교하면 차이가 분명해집니다.

| | 가상 머신 | 컨테이너 |
| --- | --- | --- |
| 무엇을 띄우나 | 가상 하드웨어 위에 OS 하나를 통째로 | 호스트 OS 위의 격리된 프로세스 |
| 커널 | VM마다 따로 | 호스트와 나눠 씀 |
| 시작 시간 | OS가 부팅하는 시간 | 프로세스 하나가 뜨는 시간 |
| 격리 강도 | 강함 | 상대적으로 약함 |

커널을 나눠 쓰니 가볍고 빨리 뜨지만 호스트 커널이 리눅스라면 리눅스용 프로그램만 돌릴 수 있습니다. 노드에서 이미지를 받고 컨테이너를 실제로 만드는 프로그램은 <Term>컨테이너 런타임</Term>(containerd, CRI-O 등)입니다. 쿠버네티스는 이 런타임에 일을 맡깁니다.

## 이미지: 레이어 묶음과 설정

컨테이너가 볼 파일 시스템과 시작 명령은 이미지에서 옵니다. 이미지는 <Term>Dockerfile</Term>로 만듭니다. `ingest-api`의 Dockerfile이 아래와 같다고 합시다.

```dockerfile
# ① 기반 이미지의 레이어를 그대로 가져옴
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
# ② 라이브러리 레이어
RUN pip install --no-cache-dir -r requirements.txt
# ③ 앱 코드 레이어
COPY . /app
USER 1000
CMD ["gunicorn", "-b", "0.0.0.0:18083", "app:app"]
```

`docker build`는 위에서 아래로 한 줄씩 실행합니다. 파일을 바꾸는 줄(`FROM`, `COPY`, `RUN`)마다 그 변경분이 <Term>레이어</Term> 한 장이 되고 `WORKDIR`, `USER`, `CMD`처럼 실행 방법만 정하는 줄은 config라는 설정 문서에 기록됩니다. 그래서 이미지는 "레이어 여러 장 + config 하나"입니다. 컨테이너를 띄우면 런타임이 레이어를 아래부터 겹쳐 파일 시스템 하나로 보여 주고 맨 위에 그 컨테이너만 쓰는 얇은 쓰기 층을 올립니다.

레이어는 한번 만들어지면 바뀌지 않고 내용에서 계산한 해시 값으로 저장됩니다. 이 성질 덕분에 다시 빌드하고 다시 받는 일이 싸집니다. 크기를 예로 들어 따라가 봅니다(설명용 값).

```text
레이어              크기      코드만 고친 두 번째 빌드
① python:3.12-slim   45MB     캐시 재사용
② pip install       120MB     캐시 재사용 (requirements.txt가 그대로)
③ COPY . /app         2MB     새로 만듦
합                  167MB     새로 만든 것 2MB, 노드가 새로 받는 것도 2MB
```

`docker build`는 어떤 줄이 바뀌면 그 줄부터 아래를 모두 다시 실행합니다. `requirements.txt`를 코드보다 먼저 복사해 둔 이유가 이것입니다. 코드를 바꿔도 ②는 그대로라 120MB짜리 설치를 건너뜁니다. 노드도 이미 가진 레이어는 다시 받지 않으므로 ③ 2MB만 받습니다.

두 가지를 기억해 둡니다. 첫째, 쓰기 층은 컨테이너와 함께 사라집니다. `ingest-api`가 덤프 파일을 컨테이너 안 아무 곳에나 쓰면 파드가 다시 뜰 때 없어지므로, 남겨야 할 파일은 볼륨에 씁니다. → [볼륨과 PVC](./volume-pvc.md) 둘째, `USER 1000`처럼 이미지가 정한 실행 사용자는 볼륨 디렉터리의 권한과 맞아야 합니다. root가 만든 디렉터리에 uid 1000 프로세스는 쓰지 못합니다.

## 레지스트리, 저장소, tag, digest

빌드한 이미지는 내 컴퓨터에만 있으니 노드가 받을 수 있는 곳에 올려야 합니다. 그곳이 <Term>레지스트리</Term>입니다. 이미지 이름은 레지스트리 주소, 저장소(<Term>repository</Term>), <Term>tag</Term> 세 조각으로 이루어집니다. 그 이름이 레지스트리 안에서 무엇을 가리키는지 따라가면 아래 그림과 같습니다.

<ContainerImageStructure />

그림 맨 위 줄부터 읽습니다. `registry.example.com`이 레지스트리, `team/ingest-api`가 저장소, `20261216.092613`이 tag입니다. 레지스트리 주소를 빼면 Docker Hub로 보고 tag를 빼면 `latest`로 봅니다. 그래서 `busybox`는 `docker.io/library/busybox:latest`와 같은 이름입니다.

tag는 레이어 파일을 직접 가리키지 않고 <Term>manifest</Term>나 manifest의 목록을 가리킵니다. manifest는 "config는 이것, 레이어는 이것과 이것"을 digest로 적은 JSON 문서이고, 노드는 manifest를 먼저 읽고 거기 적힌 레이어를 받습니다. digest는 내용에서 계산한 `sha256:` 해시라서 내용이 한 바이트만 달라도 바뀝니다. 두 이름의 성질을 나란히 놓으면 이렇습니다.

| | tag | digest |
| --- | --- | --- |
| 모양 | `:20261216.092613`, `:dev` | `@sha256:1f…` (64자리 16진수) |
| 누가 정하나 | 사람이 붙임 | 내용에서 계산됨 |
| 바뀌나 | 같은 이름으로 다시 push하면 다른 이미지를 가리킴 | 바뀌지 않음 |
| 쓰임 | 사람이 읽고 고르기 | 정확히 같은 이미지 고정 |

빌드하고 올리는 명령은 아래와 같습니다. 마지막 줄로 tag가 지금 어떤 digest를 가리키는지 확인할 수 있습니다.

```bash
TAG=$(date +%Y%m%d.%H%M%S)          # 예: 20261216.092613
docker buildx build --platform linux/amd64 \
  -t registry.example.com/team/ingest-api:$TAG --push .
docker buildx imagetools inspect registry.example.com/team/ingest-api:$TAG
```

## manifest가 여러 개 올라가는 이유

위 그림의 가운데 줄을 보면 tag 아래에 manifest가 하나가 아니라 여러 개 매달릴 수 있습니다. 둘을 묶는 것이 <Term>image index</Term>(manifest list라고도 함)입니다. 원래 목적은 멀티 아키텍처입니다. `--platform linux/amd64,linux/arm64`로 빌드하면 아키텍처마다 manifest가 하나씩 생기고 index가 이를 모읍니다. amd64 노드와 arm64 노드가 같은 이름으로 받아도 각자 자기 것을 골라 받습니다.

amd64 하나만 빌드했는데도 레지스트리 화면에 항목이 세 줄 보이는 일이 있습니다. <Term>buildx</Term>가 이미지에 attestation(빌드에 관한 증명 문서)을 붙이기 때문입니다. Docker 문서 기준으로 <Term>provenance</Term>(어떤 소스와 설정으로 빌드했는지)는 최소 수준(`mode=min`)이 기본으로 붙고, <Term>SBOM</Term>(이미지에 든 패키지 목록)은 `--sbom=true`로 켜야 붙습니다. attestation은 실행할 이미지가 아니라서 별도 manifest로 index에 들어가고 플랫폼이 `unknown/unknown`으로 표시됩니다. 그래서 하나만 올렸는데 아래 세 개가 생깁니다.

```text
image index           sha256:1f…   ← tag가 가리킴
├─ manifest           sha256:7a…   linux/amd64 (실행할 이미지)
└─ attestation        sha256:e4…   unknown/unknown (provenance)
```

노드는 index에서 자기 플랫폼의 manifest만 고르므로 attestation이 있다고 실행이 틀어지지는 않습니다. 다만 레지스트리 화면이 어지러워지고 digest를 고정할 때 index digest와 manifest digest 중 무엇을 적었는지 헷갈리기 쉽습니다. 공급망 보안 검사에 provenance나 SBOM을 쓰지 않는다면 빌드할 때 끄면 됩니다. 그러면 tag가 manifest 하나만 가리킵니다.

```bash
docker buildx build --platform linux/amd64 --provenance=false --sbom=false \
  -t registry.example.com/team/ingest-api:$TAG --push .
```

반대로 보안 검사에 쓴다면 켜 둡니다. 끄는지 켜는지는 팀에서 한 번 정해 빌드 스크립트에 고정합니다.

## tag는 바뀔 수 있는 이름표

이제 문제점 절의 장면으로 돌아갑니다. 원인은 두 가지입니다.

**첫째, 매니페스트가 그대로면 새 파드가 생기지 않습니다.** Deployment는 파드 템플릿(`template` 아래)이 바뀔 때 새 파드로 갈아 끼웁니다. 같은 tag를 다시 쓰면 `image:` 줄이 그대로라 `kubectl apply`를 해도 바뀐 것이 없습니다. → [파드와 디플로이먼트](./pod-deployment.md)

**둘째, 파드를 새로 띄워도 노드가 레지스트리에 묻지 않습니다.** <Term>imagePullPolicy</Term>는 컨테이너를 띄울 때 이미지를 다시 받을지 정합니다.

| 값 | 동작 |
| --- | --- |
| `IfNotPresent` | 노드에 같은 이름의 이미지가 없을 때만 받음 |
| `Always` | 컨테이너를 띄울 때마다 런타임에 pull을 맡김. 레이어가 이미 있으면 캐시를 씀 |
| `Never` | 받지 않음. 노드에 없으면 시작 실패 |

필드를 비워 두면 쿠버네티스가 오브젝트를 처음 만들 때 아래 규칙으로 채웁니다.

| 이미지 이름 | 비워 둘 때 정해지는 값 |
| --- | --- |
| tag가 `:latest`이거나 tag를 생략 | `Always` |
| digest를 적음 | `IfNotPresent` |
| 그 밖의 tag | `IfNotPresent` |

`dev` 같은 tag는 세 번째 줄이라 `IfNotPresent`가 됩니다. 이 값은 처음 만들 때 한 번 정해지고 나중에 tag를 `latest`로 바꿔도 따라 바뀌지 않습니다.

해결은 "같은 이름이 다른 이미지를 가리킬 일"을 없애는 것입니다.

1. **빌드마다 새 tag**: 날짜와 시각으로 `20261216.092613`처럼 붙입니다. 이름이 매번 다르니 `image:` 줄이 바뀌어 롤아웃이 일어나고, 노드에도 그 이름이 없으니 `IfNotPresent`여도 받습니다. 어떤 빌드가 도는지 이름만 봐도 알 수 있고 되돌릴 때는 이전 tag로 바꿔 apply하면 됩니다.
2. **digest로 고정**: `image: registry.example.com/team/ingest-api@sha256:7a…`처럼 적습니다. tag와 digest를 함께 적으면 pull에는 digest만 쓰입니다. 가장 확실하지만 사람이 읽기 어렵습니다.
3. **`Always`**: 같은 tag를 꼭 써야 하는 개발 환경이라면 씁니다. 레이어가 캐시에 있으면 다시 받지 않으니 생각보다 싸지만, 컨테이너를 띄울 때마다 레지스트리에 물어야 하므로 레지스트리가 내려가면 파드가 뜨지 못합니다. 그리고 첫째 원인은 여전히 남아 있어서 파드를 직접 다시 띄워야 합니다.

예제 매니페스트가 날짜 tag와 `IfNotPresent`를 함께 쓰는 이유가 이것입니다. 공식 문서도 운영 환경에서는 `:latest`를 피하고 `v1.42.0` 같은 의미 있는 tag나 digest를 쓰라고 권합니다.

## 비공개 레지스트리 인증

사내 레지스트리는 보통 로그인을 요구합니다. 내 컴퓨터에서 `docker login`을 했어도 노드는 그 계정을 모릅니다. 노드가 쓸 계정을 Secret으로 만들어 두고 파드 스펙의 <Term>imagePullSecrets</Term>에 그 이름을 적습니다.

```bash
kubectl -n rag create secret docker-registry registry-auth \
  --docker-server=registry.example.com \
  --docker-username=<계정> --docker-password=<비밀번호>
```

```yaml
spec:
  imagePullSecrets: [{name: registry-auth}]
```

이 명령이 만드는 Secret의 타입은 `kubernetes.io/dockerconfigjson`입니다. Secret은 파드와 같은 namespace에 있어야 합니다. `default` namespace에 만들어 두고 `rag`의 파드에서 쓰려 하면 찾지 못합니다. 인증이 틀리거나 Secret이 없으면 파드 상태가 `ErrImagePull`을 거쳐 `ImagePullBackOff`(받기를 실패해 간격을 늘려 가며 다시 시도하는 상태)가 됩니다. `kubectl -n rag describe pod`의 Events에 레지스트리가 돌려준 오류가 그대로 나옵니다. → [문제 해결](./troubleshooting.md)

## 정리

1. 컨테이너는 격리된 프로세스
   - 자기 파일 시스템, 프로세스 목록, 자원 한도를 갖지만 커널은 호스트와 나눠 씀. VM보다 가볍고 빨리 뜸
   - 쓰기 층은 컨테이너와 함께 사라지므로 남길 파일은 볼륨에
2. 이미지는 레이어 묶음과 config
   - Dockerfile에서 파일을 바꾸는 줄마다 레이어 한 장. 레이어는 바뀌지 않고 digest로 저장돼 재사용됨
   - 자주 바뀌는 줄(코드 복사)을 아래에 두면 빌드와 pull이 작아짐
3. 이름은 레지스트리/저장소:tag, 고정은 digest
   - tag는 다시 push하면 옮겨 가는 이름표, digest는 내용에서 계산돼 바뀌지 않음
   - tag 아래에 image index와 플랫폼별 manifest가 달림. buildx의 provenance·SBOM은 attestation manifest로 추가되고 `--provenance=false --sbom=false`로 끔
4. 같은 tag를 다시 쓰지 않음
   - 매니페스트가 그대로면 롤아웃이 없고, `IfNotPresent`면 노드가 캐시를 씀
   - 빌드마다 날짜 tag를 새로 붙이거나 digest로 고정
5. 비공개 레지스트리는 imagePullSecrets
   - `docker-registry` 타입 Secret을 파드와 같은 namespace에 두고 이름을 적음

## 퀴즈

<Quiz items={[
  {ask: '동료가 Dockerfile을 FROM python:3.12-slim → COPY . /app → RUN pip install -r requirements.txt 순서로 바꿨습니다. 코드 한 줄만 고쳐 다시 빌드하면 어떤 일이 다시 실행됩니까?', opts: ['COPY만 다시 실행되고 pip install은 캐시를 씀', 'COPY와 그 아래 pip install이 모두 다시 실행됨', '기반 이미지부터 전부 다시 받음'], ans: 1, why: '어떤 줄의 입력이 바뀌면 그 줄과 그 아래 줄이 모두 다시 실행됩니다. 코드가 바뀌어 COPY . /app이 다시 돌고, 그 아래에 있는 pip install도 캐시를 못 쓰고 120MB 설치를 다시 합니다. requirements.txt만 먼저 복사하고 설치한 뒤 코드를 복사하면 이 설치를 건너뜁니다.'},
  {ask: 'imagePullPolicy를 적지 않은 Deployment가 image: registry.example.com/team/ingest-api:dev 로 돌고 있습니다. 같은 dev tag로 새 이미지를 push하고 kubectl rollout restart로 파드를 다시 띄웠습니다. 오전부터 그 이미지를 가진 노드에서는 어떻게 됩니까?', opts: ['tag가 latest가 아니므로 IfNotPresent가 되어 노드에 있는 옛 이미지를 씀', '파드를 다시 띄웠으므로 항상 새 이미지를 받음', 'tag가 바뀌지 않았으므로 파드가 다시 뜨지 않음'], ans: 0, why: 'latest가 아닌 tag에 정책을 비워 두면 IfNotPresent로 정해집니다. 노드에 dev 이미지가 이미 있으니 레지스트리에 묻지 않고 옛 이미지로 컨테이너를 띄웁니다. rollout restart는 파드를 새로 만들 뿐, pull 정책을 바꾸지 않습니다.'},
  {ask: 'amd64 하나만 buildx로 빌드해 push했는데 레지스트리에 index, manifest, unknown/unknown 항목이 함께 보입니다. 실행용 이미지 하나만 남기려면 무엇을 바꿉니까?', opts: ['--platform linux/amd64,linux/arm64로 바꾼다', '빌드에 --provenance=false --sbom=false를 붙인다', 'imagePullPolicy를 Always로 바꾼다'], ans: 1, why: 'unknown/unknown 항목은 buildx가 붙인 attestation manifest입니다. provenance는 기본으로 붙으므로 끄고, SBOM도 함께 꺼 두면 tag가 실행용 manifest 하나만 가리킵니다. 플랫폼을 늘리면 manifest가 오히려 늘고, pull 정책은 레지스트리 구조와 관계가 없습니다.'},
]} />

## 영상으로 보기

- [도커 한방에 정리 (모든 개발자들이 배워보고 싶어 하는 툴!) + 실습](https://www.youtube.com/watch?v=LXJhA3VWXFA): 드림코딩, 약 21분
- [왕초보도 따라하는 도커 기초 강의 6 이미지 비밀 레이어](https://www.youtube.com/watch?v=I07EGQaHT1E): 재즐보프, 약 18분

<details>
<summary>더 깊이: 격리의 원리, OCI 규격, Always의 실제 동작, 참고한 공식 문서</summary>

**격리는 리눅스 커널 기능의 조합입니다.** 컨테이너 런타임은 프로세스를 만들 때 리눅스 namespace(쿠버네티스의 namespace와는 다른 커널 기능)로 보이는 범위를 나눕니다. mount namespace는 파일 시스템, PID namespace는 프로세스 목록, network namespace는 네트워크 장치와 포트를 따로 보이게 합니다. cgroup은 CPU와 메모리 사용량에 한도를 겁니다. 그래서 컨테이너 안에서 `ps`를 치면 자기 프로세스만 보이지만, 호스트에서는 같은 프로세스가 평범한 프로세스로 보입니다.

**OCI 규격.** 이미지 형식(manifest, index, config, 레이어)과 레지스트리 API는 OCI(Open Container Initiative) 규격으로 표준화되어 있습니다. 그래서 docker로 빌드한 이미지를 containerd나 CRI-O가 그대로 실행하고 어느 레지스트리에든 올릴 수 있습니다. Docker 고유 형식(`application/vnd.docker.distribution.manifest.v2+json`)과 OCI 형식(`application/vnd.oci.image.manifest.v1+json`)이 함께 쓰이지만 구조는 같습니다.

**Always는 매번 전부 받지 않습니다.** `Always`이면 kubelet이 컨테이너를 띄울 때마다 런타임에 pull을 맡깁니다. 런타임은 레지스트리에 tag가 가리키는 digest를 묻고, 그 digest의 레이어가 노드에 이미 있으면 받지 않습니다. 네트워크로 오가는 것은 manifest 정도라서 가볍지만, 레지스트리에 접근할 수 없으면 시작이 실패합니다.

**index digest와 manifest digest.** attestation이나 멀티 아키텍처 때문에 index가 생기면 tag는 index를 가리키고 `docker buildx imagetools inspect`가 맨 위에 보여 주는 digest도 index의 것입니다. 이 digest로 고정하면 노드는 index에서 자기 플랫폼 manifest를 고르므로 정상 동작합니다. 특정 플랫폼 manifest의 digest로 고정하면 다른 아키텍처 노드에서는 맞지 않는 이미지를 받게 됩니다.

**attestation 기본값은 환경에 따라 다를 수 있습니다.** Docker 문서는 provenance `mode=min`이 기본으로 붙고 SBOM은 직접 켜야 한다고 적습니다. `BUILDX_NO_DEFAULT_ATTESTATIONS` 환경 변수로 기본 provenance를 끌 수도 있습니다. 빌드 드라이버(docker, docker-container)와 이미지 저장소 설정에 따라 동작이 달라질 수 있으니 빌드 스크립트에 플래그를 명시해 둡니다.

참고한 공식 문서(2026년 12월 기준)

- 쿠버네티스 이미지(이름, tag, digest, imagePullPolicy 기본값, image index, imagePullSecrets): https://kubernetes.io/docs/concepts/containers/images/
- 쿠버네티스 컨테이너 개요(이미지 정의, 불변성, 런타임): https://kubernetes.io/docs/concepts/containers/
- 쿠버네티스 개요(가상화와 컨테이너 배포 비교): https://kubernetes.io/docs/concepts/overview/
- Docker 이미지 레이어: https://docs.docker.com/get-started/docker-concepts/building-images/understanding-image-layers/
- Docker 빌드 캐시: https://docs.docker.com/build/cache/
- Docker attestation(provenance, SBOM 기본값과 끄는 법): https://docs.docker.com/build/metadata/attestations/
- Docker attestation 저장 방식(unknown/unknown 플랫폼): https://docs.docker.com/build/metadata/attestations/attestation-storage/

</details>
