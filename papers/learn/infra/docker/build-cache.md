---
title: 레이어와 빌드 캐시 (layer, build cache)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerCacheOrder from '@site/src/components/viz/infra/docker/DockerCacheOrder';

<Term>Dockerfile</Term>로 이미지를 빌드하면 파일을 바꾸는 줄마다 <Term>레이어</Term>가 한 장씩 쌓입니다. 도커는 이전에 만든 결과를 남겨 두었다가 같은 줄이 다시 나오면 가져다 씁니다. 이것이 <Term>빌드 캐시</Term>입니다.

레이어와 캐시의 규칙을 알면 몇 분 걸리던 빌드가 몇 초로 줄고, 이미지 크기를 줄이거나 비밀번호가 이미지에 남는 사고를 막을 수 있습니다. Dockerfile의 각 줄이 낯설면 [Dockerfile 작성](./dockerfile.md)을 먼저 읽습니다.

이런 상황에서 쓰입니다.

- **코드 한 줄을 고쳤는데 라이브러리를 처음부터 다시 설치할 때**
- **이미지가 지나치게 커서 push와 pull이 오래 걸릴 때**
- **빌드에 사내 패키지 저장소의 비밀번호가 필요할 때**
- **Dockerfile을 고치지 않았는데 옛 패키지가 계속 들어갈 때**

## 문제점

문서 요약 API `summary-api`의 Dockerfile을 이렇게 적었다고 합시다.

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY . .
RUN pip install --no-cache-dir -r requirements.txt
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

잘 빌드되고 잘 돕니다. 그런데 `app.py`의 오타 하나를 고치고 다시 빌드하면 `pip install`이 처음부터 다시 돕니다. `requirements.txt`는 그대로인데도 그렇습니다. 설치에 3분이 걸린다면 하루에 20번 빌드할 때 60분을 설치 구경에 씁니다(설명용 값).

<DockerCacheOrder />

왼쪽이 지금 상태입니다. 원인은 `COPY . .` 한 줄이 코드와 `requirements.txt`를 한꺼번에 가져온다는 데 있습니다. 오른쪽처럼 순서를 바꾸면 설치 단계를 건너뜁니다. 왜 그런지는 도커가 캐시를 고르는 방식에서 나옵니다.

## 캐시를 다시 쓰는 규칙

도커는 Dockerfile을 위에서 아래로 읽으면서 줄마다 "전에 똑같은 일을 한 적이 있는가"를 확인합니다. "똑같은 일"의 기준은 줄의 종류에 따라 다릅니다.

| 무엇이 바뀌면 | 캐시 |
| --- | --- |
| `FROM`의 base image | 처음부터 다시 |
| `RUN` 줄의 글자 | 그 줄부터 다시 |
| `COPY`, `ADD`가 가져오는 파일의 내용이나 권한 | 그 줄부터 다시 |
| `ARG`에 넣는 값 | 그 `ARG` 아래에서 값을 쓰는 첫 줄부터 다시(`RUN`은 값을 환경 변수로 받음) |
| 파일의 수정 시각(mtime)만 | 그대로 재사용 |

그리고 규칙이 하나 더 있습니다. **한 줄이 캐시를 못 쓰면 그 아래 줄도 모두 다시 실행합니다.** 아래 줄은 위 줄이 만든 파일 위에서 도는데, 그 바탕이 새것이 됐기 때문입니다.

이 규칙으로 처음 Dockerfile을 따라가 봅니다.

```text
FROM python:3.12-slim        그대로          → 재사용
WORKDIR /app                 그대로          → 재사용
COPY . .                     app.py가 바뀜   → 다시 실행
RUN pip install ...          위가 새것       → 다시 실행
```

`requirements.txt`만 먼저 복사하고 설치한 뒤에 코드를 복사하면 이렇게 됩니다.

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

```text
FROM python:3.12-slim        그대로                     → 재사용
WORKDIR /app                 그대로                     → 재사용
COPY requirements.txt .      requirements.txt 그대로    → 재사용
RUN pip install ...          위가 모두 재사용           → 재사용
COPY . .                     app.py가 바뀜              → 다시 실행
```

**잘 안 바뀌는 것을 위에, 자주 바뀌는 것을 아래에** 둔다는 한 문장이 여기서 나옵니다.

직접 확인한 결과입니다. 작은 `nginx:alpine` 이미지를 바탕으로, `pip install` 자리에 20초 걸리는 흉내 명령(`sleep 20` 뒤에 30MB 파일 만들기)을 넣고 `app.py`만 고쳐 다시 빌드했습니다.

```text
# 의존성 목록을 먼저 복사한 Dockerfile
#7 [3/5] COPY requirements.txt .
#7 CACHED
#8 [4/5] RUN sleep 20 && dd if=/dev/zero of=/deps.bin bs=1M count=30
#8 CACHED
#9 [5/5] COPY . .
#9 DONE 0.0s

# 코드를 먼저 복사한 Dockerfile
#7 [3/4] COPY . .
#7 DONE 0.0s
#8 [4/4] RUN sleep 20 && dd if=/dev/zero of=/deps.bin bs=1M count=30
#8 DONE 20.1s
```

`CACHED`가 재사용이라는 표시입니다. 같은 Dockerfile에서 `app.py`의 수정 시각만 바꿨을 때(`touch`)는 모든 줄이 `CACHED`였습니다.

## 지운 파일은 레이어에 남는다

레이어는 한번 만들어지면 바뀌지 않습니다. 아래 줄에서 파일을 지워도 위 레이어 안의 파일은 그대로이고, 새 레이어에 "이 파일은 안 보이게 하라"는 표시가 더해질 뿐입니다.

```dockerfile
RUN dd if=/dev/urandom of=/tmp/big.bin bs=1M count=50
RUN rm /tmp/big.bin
```

```dockerfile
RUN dd if=/dev/urandom of=/tmp/big.bin bs=1M count=50 && rm /tmp/big.bin
```

두 이미지 모두 컨테이너를 띄우면 `/tmp/big.bin`이 없습니다. 크기는 다릅니다. `docker history`가 보여 주는 레이어별 크기와 `docker save`로 뽑은 파일 크기를 직접 재면 이렇습니다.

| | 두 줄로 나눔 | 한 줄로 합침 |
| --- | --- | --- |
| 파일을 만든 `RUN`의 레이어 | 52.4MB | 4.1kB |
| 지우는 `RUN`의 레이어 | 8.19kB | (위 줄에 포함) |
| `docker save` 결과 | 약 81MB | 약 29MB |

레이어는 그 `RUN`이 **끝난 시점**의 변화만 담습니다. 한 줄 안에서 만들고 지우면 끝난 시점에 파일이 없으므로 레이어에도 없습니다. 패키지를 설치하고 내려받은 캐시를 지우는 명령을 `&&`로 이어 쓰는 이유입니다.

## 멀티 스테이지: 결과물만 가져오기

빌드에만 필요하고 실행에는 필요 없는 것이 있습니다. 컴파일러, 헤더 파일, 내려받은 원본 같은 것입니다. <Term>멀티 스테이지 빌드</Term>는 `FROM`을 두 번 이상 써서 작업장과 배송 상자를 나눕니다.

```dockerfile
# 1단계: 설치와 빌드
FROM python:3.12-slim AS build
WORKDIR /app
RUN python -m venv /venv
COPY requirements.txt .
RUN /venv/bin/pip install --no-cache-dir -r requirements.txt

# 2단계: 실행에 필요한 것만
FROM python:3.12-slim
WORKDIR /app
COPY --from=build /venv /venv
COPY . .
CMD ["/venv/bin/uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
```

최종 이미지는 마지막 `FROM` 아래의 내용뿐입니다. 1단계의 레이어는 `COPY --from=build`로 집어 온 파일을 빼면 이미지에 들어가지 않습니다. 두 단계를 같은 base image에서 시작해야 복사해 온 `/venv`가 그대로 돕니다.

효과를 흉내 예로 재 보았습니다. 빌드 도구 자리에 50MB 파일을 두고, 결과물로 작은 HTML 파일 하나를 만들었습니다. 한 단계로 만든 이미지는 `docker save` 결과가 약 81MB, 두 단계로 나눠 결과물만 가져온 이미지는 약 29MB였고 50MB 파일은 들어 있지 않았습니다.

## 빌드 때 쓰는 비밀값

사내 패키지 저장소에서 라이브러리를 받으려면 빌드 중에 비밀번호가 필요합니다. `ARG`나 `ENV`로 넘기면 이미지에 남습니다. `--build-arg`로 시험용 값을 넣고 `docker history`를 보면 이렇게 그대로 보입니다.

```text
ARG TOKEN=demo-token-1234
RUN |1 TOKEN=demo-token-1234 /bin/sh -c test -n "$TOKEN" # buildkit
```

이미지를 받을 수 있는 사람은 누구나 이 명령을 칠 수 있습니다. 대신 secret 마운트를 씁니다. 값은 그 `RUN`이 도는 동안에만 파일로 보이고 레이어와 기록에는 남지 않습니다.

```dockerfile
# pip은 /root/.netrc의 계정 정보를 읽습니다
RUN --mount=type=secret,id=netrc,target=/root/.netrc \
    pip install --no-cache-dir --index-url https://pypi.example.com/simple -r requirements.txt
```

```bash
docker build --secret id=netrc,src=$HOME/.netrc -t registry.example.com/team/summary-api:1.4.2 .
```

같은 방식으로 시험해 보면 `docker history`에는 `RUN` 명령만 있고 값은 없으며, 완성된 컨테이너에는 secret 파일이 없습니다. 다만 그 `RUN`이 값을 다른 파일에 옮겨 적거나 화면에 출력하면 남으니 주의합니다.

## 실무에서 보이는 모습

Dockerfile을 고친 뒤 빌드가 느리거나 이미지가 크면 아래 두 명령부터 봅니다.

```bash
# 어느 줄이 CACHED이고 어느 줄이 다시 도는지
docker build --progress=plain -t summary-api:test .

# 어느 레이어가 큰지
docker history summary-api:test
```

`COPY . .`는 <Term>build context</Term> 폴더를 통째로 가져오므로 `.dockerignore`가 없으면 `.git`이나 로그 파일이 바뀔 때마다 캐시가 깨집니다. `.env`가 딸려 들어가면 비밀번호가 이미지에 남습니다. 빼는 방법은 [Dockerfile 작성](./dockerfile.md)에 있습니다.

CI처럼 빌드 때마다 새 머신을 쓰는 곳에는 로컬 캐시가 없습니다. 이때는 캐시를 레지스트리에 올려 두고 받아 쓰는 옵션(`--cache-to`, `--cache-from`)을 씁니다. 명령 옵션은 [Docker 실무](../practice/docker.md)에, 레이어가 레지스트리에서 어떻게 저장되는지는 [컨테이너와 이미지](../kubernetes/container-image.md)에 있습니다.

## 흔한 실수

- **`apt-get update`와 `apt-get install`을 다른 `RUN`에 적기**: 목록을 받는 줄은 글자가 그대로라 캐시를 계속 씁니다. 몇 달 뒤 패키지를 하나 더 적으면 옛 목록으로 설치해 실패할 수 있습니다. 한 `RUN`에 이어 씁니다.
- **캐시를 믿고 최신 패키지라고 생각하기**: `RUN` 줄은 바깥 저장소가 바뀌어도 알지 못합니다. 새로 받으려면 `docker build --no-cache`를 씁니다. base image의 새 판까지 확인하려면 `--pull`을 더합니다.
- **지웠으니 괜찮다고 생각하기**: `COPY`한 비밀 파일을 다음 줄에서 `rm`해도 앞 레이어에 남습니다. 이미 push했다면 그 비밀값은 바꿔야 합니다.

## 정리

1. 캐시는 위에서부터 줄 단위
   - `RUN`은 명령 글자, `COPY`는 파일 내용을 비교. 한 줄이 깨지면 아래는 모두 다시 실행
   - 의존성 목록 복사와 설치를 위에, 코드 복사를 아래에
2. 레이어는 덧붙이기만 가능
   - 아래 줄의 삭제는 크기를 줄이지 못함. 만들고 지우는 일은 한 `RUN`에서
3. 멀티 스테이지로 작게
   - 마지막 단계에 `COPY --from`으로 결과물만
4. 비밀값은 `--secret`
   - `ARG`와 `ENV`는 이미지 기록에 남음

## 퀴즈

<Quiz items={[
  {ask: '동료의 Dockerfile은 COPY requirements.txt → RUN pip install → COPY . . 순서입니다. requirements.txt에 라이브러리 한 줄을 더하고 빌드하면 어떻게 됩니까?', opts: ['pip install은 캐시를 쓰고 코드 복사만 다시 함', 'COPY requirements.txt부터 아래가 모두 다시 실행됨', 'FROM부터 base image를 다시 받음'], ans: 1, why: '복사하는 파일 내용이 바뀌었으므로 그 COPY부터 캐시를 쓰지 못하고, 아래의 pip install과 코드 복사도 다시 실행됩니다. 위의 FROM은 그대로 재사용합니다.'},
  {ask: '이미지가 1GB를 넘어 RUN rm -rf /root/.cache 줄을 맨 끝에 더했는데 크기가 줄지 않습니다. 무엇을 해야 합니까?', opts: ['rm을 두 번 실행한다', '캐시를 만든 RUN 줄 안에서 함께 지우거나 단계를 나눈다', 'docker build에 --no-cache를 붙인다'], ans: 1, why: '앞 레이어의 파일은 뒤 레이어에서 지워도 남습니다. 만든 RUN 안에서 지워야 레이어에 들어가지 않고, 멀티 스테이지로 결과물만 가져오는 방법도 됩니다.'},
]} />

## 영상으로 보기

- [[10분 테코톡] 포라의 Docker 빌드 속도 최적화](https://www.youtube.com/watch?v=8B8jXKaKBrw): 우아한테크, 약 10분

<details>
<summary>더 깊이: 캐시 마운트, secret과 캐시, 참고한 문서</summary>

**캐시 마운트.** `requirements.txt`가 한 줄만 바뀌어도 설치 레이어는 통째로 다시 만듭니다. `RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt`처럼 쓰면 pip이 내려받은 파일을 빌드 사이에 보관합니다. 설치는 다시 하지만 내려받기는 줄어듭니다. 이 폴더의 내용은 이미지에 들어가지 않습니다. 이때는 pip의 `--no-cache-dir`를 빼야 효과가 있습니다.

**secret 값은 캐시 기준이 아닙니다.** secret의 내용만 바꾸면 도커는 이전 캐시를 씁니다. 다시 실행시키려면 `ARG` 값을 함께 바꾸거나 `--no-cache-filter`로 그 단계를 지정합니다.

**레이어를 지우는 표시.** 뒤 레이어의 삭제 표시를 whiteout이라고 합니다. 파일 시스템을 겹쳐 보여 줄 때 아래 레이어의 파일을 가립니다.

참고한 문서

- 캐시 무효화 규칙: https://docs.docker.com/build/cache/invalidation/
- 멀티 스테이지 빌드: https://docs.docker.com/build/building/multi-stage/
- 빌드 secret: https://docs.docker.com/build/building/secrets/
- 캐시 마운트: https://docs.docker.com/build/cache/optimize/

</details>
