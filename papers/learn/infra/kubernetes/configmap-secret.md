---
title: 설정과 비밀값 (ConfigMap, Secret)
sidebar_position: 9
sidebar_custom_props:
  short: ConfigMap·Secret
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ConfigBakeVsInject from '@site/src/components/viz/infra/ConfigBakeVsInject';
import ConfigUpdatePaths from '@site/src/components/viz/infra/ConfigUpdatePaths';
import Term from '@site/src/components/Term';

<Term>ConfigMap</Term>과 <Term>Secret</Term>은 앱의 설정값을 컨테이너 이미지 밖에 두고, 파드가 뜰 때 넣어 주는 쿠버네티스 오브젝트입니다. ConfigMap에는 포트, 연동 주소, 설정 파일 같은 평범한 값을 두고 Secret에는 계정과 비밀번호처럼 감춰야 하는 값을 둡니다. 2026년 12월 기준 정리입니다.

이 페이지는 데이터 수신 API `ingest-api`를 namespace `rag`에 띄우는 예제를 따라갑니다. 예제에서 두 오브젝트가 맡는 일은 이렇습니다.

- **ConfigMap `ingest-api-config`**: 포트 `18083`, 타임아웃 `1200`, 색인을 맡길 `agent-api` 주소, 덤프 경로, 그리고 `config.xml` 파일 내용을 담습니다.
- **Secret `ingest-api-auth`**: 외부 시스템(EAI)이 이 API를 부를 때 쓰는 계정 `INGEST_AUTH_USERNAME`, `INGEST_AUTH_PASSWORD`를 담습니다.
- **앱에 넣는 방법**: 두 오브젝트의 키를 <Term>환경변수</Term>로 한꺼번에 넣고(`envFrom`), `config.xml`만 파일로 붙입니다.
- **운영에서 겪는 일**: 값을 바꿨는데 반영이 안 되거나, 계정이 빠진 채로 떠서 모든 요청이 401로 실패하는 일입니다.

파드와 Deployment가 처음이라면 [파드와 디플로이먼트](./pod-deployment.md)를 먼저 보면 좋습니다.

## 배경

`ingest-api`는 받은 문서를 `agent-api`로 넘깁니다. 개발 클러스터에서는 개발용 `agent-api` 주소를, 운영 클러스터에서는 운영용 주소를 불러야 합니다. 이 주소를 `config.py`나 `config.xml`에 적어 이미지에 함께 복사하면, 주소가 다른 환경마다 이미지를 따로 빌드하게 됩니다. 그림 위쪽이 이 상황이고 아래쪽이 설정을 이미지 밖으로 뺀 모습입니다.

<ConfigBakeVsInject />

환경마다 빌드하면 몇 가지가 어긋납니다. 운영에 올라가는 이미지는 개발에서 시험한 그 파일이 아닙니다. 두 빌드 사이에 기반 이미지나 라이브러리 버전이 바뀌었다면 운영에서 처음 보는 문제가 생길 수 있습니다. 타임아웃 값 하나를 1200초에서 1800초로 바꾸려 해도 빌드, 레지스트리 업로드, 배포를 다시 거쳐야 합니다. 비밀번호까지 이미지에 넣었다면 이미지를 내려받을 수 있는 사람은 누구나 `docker run ... cat config.py`로 그 값을 꺼내 볼 수 있습니다.

그래서 이미지는 한 번만 빌드하고 환경마다 다른 값은 클러스터 쪽에 둡니다. 그림 아래쪽처럼 같은 이미지 `ingest-api:20261216.092613`을 두 클러스터에 올리고, 각 클러스터에 이름은 같고 값만 다른 ConfigMap을 둡니다. 개발에서 시험한 이미지가 그대로 운영에 올라갑니다.

## ConfigMap: 키-값과 파일 내용

ConfigMap은 `data` 아래에 키와 값을 적는 오브젝트입니다. 값은 항상 문자열이라 숫자도 `"18083"`처럼 따옴표로 감쌉니다. 값에 여러 줄 텍스트를 넣으면 파일 내용 하나를 통째로 담을 수도 있습니다. 예제의 `config.xml`이 그런 경우입니다.

```yaml
apiVersion: v1
kind: ConfigMap
metadata: {name: ingest-api-config, namespace: rag}
data:
  API_PORT: "18083"                 # 키-값: 환경변수로 넣을 값
  API_TIMEOUT: "1200"
  AGENT_API: http://agent-api:18081/agent/v2/api/ingest
  BASE_DUMP_PATH: /usr/src/data/dump/v2
  config.xml: |                     # 파일 내용: | 아래 여러 줄이 값 하나
    <CONFIG>...</CONFIG>
```

한 ConfigMap에 담을 수 있는 데이터는 1MiB까지입니다. 큰 사전 파일이나 모델 가중치는 ConfigMap이 아니라 [볼륨](./volume-pvc.md)에 둡니다.

ConfigMap은 namespace에 속합니다. `rag` namespace의 파드는 `rag`에 있는 ConfigMap만 이름으로 가져다 씁니다. 개발과 운영을 namespace나 클러스터로 나누면 같은 이름 `ingest-api-config`로 환경마다 다른 값을 둘 수 있고, Deployment 매니페스트는 손대지 않아도 됩니다.

## 앱에 넣는 두 방법

ConfigMap의 값을 컨테이너에 넣는 길은 두 가지입니다. 환경변수로 넣거나, 볼륨으로 붙여 파일로 읽게 합니다.

| 방법 | 매니페스트 | 앱에서 읽는 법 | 어울리는 값 |
| --- | --- | --- | --- |
| 환경변수 (키 하나씩) | `env[].valueFrom.configMapKeyRef` | `os.environ["API_PORT"]` | 몇 개만 골라 넣을 때, 이름을 바꿔 넣을 때 |
| 환경변수 (전부) | `envFrom[].configMapRef` | 같음 | 키가 그대로 환경변수 이름일 때 |
| 볼륨 마운트 | `volumes[].configMap` + `volumeMounts` | 파일을 엶 | 설정 파일, 여러 줄 텍스트 |

예제는 두 방법을 함께 씁니다. 키-값은 <Term>envFrom</Term>으로 한꺼번에 넣고 `config.xml`은 파일로 붙입니다.

```yaml
      containers:
        - name: ingest-api
          envFrom:
            - configMapRef: {name: ingest-api-config}   # data의 모든 키가 환경변수가 됨
            - secretRef: {name: ingest-api-auth}
          volumeMounts:
            - {name: config, mountPath: /app/config/config.xml, subPath: config.xml}
      volumes:
        - name: config
          configMap: {name: ingest-api-config}
```

`envFrom`은 ConfigMap의 키를 모두 환경변수로 만듭니다. 위 ConfigMap이면 `API_PORT`, `API_TIMEOUT`, `AGENT_API`, `BASE_DUMP_PATH`, 그리고 `config.xml`까지 다섯 개가 대상입니다. 그런데 `config.xml`은 점이 들어간 이름이라 환경변수 이름으로는 어색합니다. 이런 키를 어떻게 다루는지는 쿠버네티스 버전마다 다릅니다. 최근 API 문서는 `=`만 아니면 받는다고 적고 예전 버전은 건너뛰면서 `InvalidEnvironmentVariableNames` 이벤트를 남깁니다. 어느 쪽이든 앱은 이 값을 환경변수가 아니라 파일로 읽습니다. 환경변수 쪽에 여러 줄 XML이 섞이는 것이 거슬리면 `config.xml`만 다른 ConfigMap으로 나눕니다.

볼륨으로 붙이면 ConfigMap의 키 하나가 파일 하나가 됩니다. `configMap` 볼륨을 `/etc/ingest` 같은 디렉터리에 붙이면 그 안에 `API_PORT`, `API_TIMEOUT`, …, `config.xml`이라는 파일이 생기고 각 파일의 내용이 값입니다.

## 한 파일만 붙이기: subPath

`config.xml`을 앱이 기대하는 자리 `/app/config/config.xml`에 놓고 싶습니다. 그런데 `/app/config` 디렉터리에 볼륨을 통째로 붙이면, 이미지 안에 원래 있던 `/app/config`의 다른 파일들(예: `logging.ini`)이 가려져 보이지 않게 됩니다. 디렉터리에 무언가를 마운트하면 그 자리의 원래 내용은 마운트한 것으로 덮이기 때문입니다.

<Term>subPath</Term>는 볼륨 안의 한 경로만 골라 붙이는 필드입니다. 예제처럼 `mountPath`에 파일 경로를, `subPath`에 ConfigMap의 키를 적으면 그 파일 하나만 그 자리에 놓이고 같은 디렉터리의 다른 파일은 그대로 남습니다.

```text
이미지 안의 /app/config/        subPath로 붙인 뒤
  logging.ini                    logging.ini      ← 그대로
  config.xml (빌드 때 넣은 기본값)  config.xml       ← ConfigMap의 config.xml 키 내용으로 바뀜
```

대가가 하나 있습니다. subPath로 붙인 파일은 ConfigMap을 고쳐도 갱신되지 않습니다. 다음 절에서 이 점을 봅니다.

## 바꾼 값은 언제 반영되나

`kubectl apply`로 ConfigMap의 `API_TIMEOUT`을 1200에서 1800으로 바꿨다고 합시다. 쿠버네티스에 저장된 값은 바로 바뀝니다. 하지만 이미 떠 있는 파드가 새 값을 언제 보는지는 전달 경로마다 다릅니다. 아래 그림이 값을 고친 직후의 세 경로입니다.

<ConfigUpdatePaths />

그림의 ①부터 봅니다. 환경변수는 컨테이너가 시작할 때 프로세스에 한 번 들어갑니다. 떠 있는 gunicorn 프로세스의 `os.environ["API_TIMEOUT"]`은 계속 `"1200"`이고 파드를 새로 띄워야 `"1800"`이 됩니다. 쿠버네티스 문서도 환경변수로 쓰는 ConfigMap은 자동으로 갱신되지 않으며 파드를 재시작해야 한다고 적습니다.

②는 ConfigMap 전체를 디렉터리로 붙인 경우입니다. 예제에는 없지만 `/etc/ingest`에 붙였다면 그 안의 `API_TIMEOUT` 파일은 시간이 지나 1800으로 바뀝니다. 각 노드에서 파드를 돌보는 <Term>kubelet</Term>이 주기적으로 ConfigMap을 확인해 파일을 고쳐 쓰기 때문입니다. 걸리는 시간은 kubelet의 동기화 주기에 캐시 지연을 더한 만큼이라 바로는 아닙니다. 파일이 바뀌어도 앱이 시작할 때 한 번만 읽었다면 여전히 옛 값을 씁니다. 파일을 다시 읽는 코드가 있어야 의미가 있습니다.

③은 예제의 `config.xml`입니다. subPath로 붙인 파일은 kubelet의 갱신 대상에서 빠지므로 파드가 살아 있는 동안 처음 받은 내용 그대로입니다.

결국 세 경로 모두에 확실히 새 값을 넣는 방법은 파드를 새로 띄우는 것입니다. Deployment는 매니페스트의 파드 템플릿이 바뀌어야 새 파드를 만드는데, ConfigMap만 고치면 템플릿은 그대로라 아무 일도 일어나지 않습니다. 이때 쓰는 명령이 `rollout restart`입니다.

```bash
kubectl -n rag apply -f ingest-api-config.yaml          # 1. ConfigMap 값 변경 (파드는 그대로)
kubectl -n rag rollout restart deployment/ingest-api    # 2. 파드 템플릿에 재시작 시각을 달아 새 파드를 띄움
kubectl -n rag rollout status deployment/ingest-api     # 3. 새 파드가 다 뜰 때까지 확인
kubectl -n rag exec deploy/ingest-api -- printenv API_TIMEOUT   # 4. 1800이 나오면 반영됨
```

`rollout restart`는 새 파드가 준비된 뒤 옛 파드를 내리는 순서로 진행합니다(롤링 업데이트). 과정은 [파드와 디플로이먼트](./pod-deployment.md)에서 다룹니다.

## Secret: 감춰야 하는 값

Secret은 ConfigMap과 쓰는 법이 거의 같습니다. `envFrom`의 `secretRef`로 환경변수에 넣거나 볼륨으로 붙입니다. 다른 점은 값을 저장하는 방식과 다루는 사람의 범위입니다.

Secret을 `kubectl get secret -o yaml`로 열면 값이 알아보기 힘든 문자열로 보입니다.

```yaml
apiVersion: v1
kind: Secret
metadata: {name: ingest-api-auth, namespace: rag}
type: Opaque
data:
  INGEST_AUTH_USERNAME: dGVzdGlk
  INGEST_AUTH_PASSWORD: dGVzdHB3IQ==
```

이 문자열은 <Term>base64</Term>로 바꾼 값입니다. base64는 바이트를 글자 64종(A–Z, a–z, 0–9, `+`, `/`)으로 옮겨 적는 <Term>인코딩</Term>입니다. 열쇠 없이 누구나 되돌릴 수 있으므로 암호화가 아닙니다. `"testid"`가 `dGVzdGlk`가 되는 과정을 따라가 봅니다.

```text
1. 글자를 바이트로        t     e     s     t     i     d
                          0x74  0x65  0x73  0x74  0x69  0x64
2. 8비트씩 이어 붙임      01110100 01100101 01110011 | 01110100 01101001 01100100
3. 6비트씩 다시 자름      011101 000110 010101 110011 | 011101 000110 100101 100100
4. 10진수로               29     6      21     51    | 29     6      37     36
5. 표에서 글자를 찾음     d      G      V      z     | d      G      l      k
   (0–25 → A–Z, 26–51 → a–z, 52–61 → 0–9, 62 → +, 63 → /)
```

3바이트(24비트)가 6비트 글자 4개가 되므로 6바이트 `testid`는 8글자 `dGVzdGlk`가 됩니다. 비밀번호 `testpw!`는 7바이트라 3의 배수가 아니어서 끝을 `=`로 채운 `dGVzdHB3IQ==`가 됩니다. 되돌리는 데는 명령 한 줄이면 충분합니다.

```bash
$ echo dGVzdGlk | base64 -d
testid
$ kubectl -n rag get secret ingest-api-auth -o jsonpath='{.data.INGEST_AUTH_PASSWORD}' | base64 -d
testpw!
```

쿠버네티스가 base64를 쓰는 이유는 바이너리 값(인증서, 키 파일)도 YAML과 JSON에 문자열로 담기 위해서입니다. 감추는 효과는 없습니다. 그러면 Secret은 무엇으로 보호될까요. 공식 문서는 Secret이 기본 설정에서 API 서버의 저장소인 <Term>etcd</Term>에 암호화되지 않은 채 저장된다고 적고 안전하게 쓰려면 다음을 하라고 권합니다.

- **저장 시 암호화(encryption at rest)**: API 서버가 Secret을 etcd에 쓰기 전에 암호화하도록 설정합니다.
- **<Term>RBAC</Term> 최소 권한**: Secret을 읽을(`get`, `list`) 수 있는 사람과 서비스 계정을 줄입니다.
- **파드 생성 권한도 같은 무게로 본다**: namespace에 파드나 Deployment를 만들 수 있으면 그 파드에 Secret을 붙여 값을 읽을 수 있습니다.

이 셋은 클러스터 관리자의 설정 몫입니다. 앱 개발자가 할 일은 Secret이 ConfigMap보다 안전하다고 가정하지 않는 것, 그리고 아래처럼 값이 저장소 밖으로 새지 않게 하는 것입니다.

## Secret 값은 git에 커밋하지 않는다

ConfigMap 매니페스트는 git에 두고 리뷰하면 됩니다. Secret 매니페스트에 `data`를 적어 커밋하면 사정이 다릅니다. base64는 바로 풀리고 git 기록은 나중에 파일을 지워도 남습니다. 저장소를 읽을 수 있는 사람은 모두 비밀번호를 알게 됩니다. 공식 모범 사례 문서도 base64로 적은 Secret 매니페스트를 공유하거나 저장소에 넣지 말라고 적습니다.

그래서 예제는 Secret만 매니페스트 없이 명령으로 만듭니다.

```bash
kubectl -n rag create secret generic ingest-api-auth \
  --from-literal=INGEST_AUTH_USERNAME=... \
  --from-literal=INGEST_AUTH_PASSWORD=...
```

`generic`은 타입이 `Opaque`(형식을 정하지 않은 일반 키-값)인 Secret을 만듭니다. 값은 명령이 base64로 바꿔 저장하므로 직접 인코딩하지 않습니다. `--from-literal`은 셸 기록(`~/.bash_history`)에 값이 남으니, 그게 싫으면 `KEY=value` 줄을 적은 파일을 `--from-env-file`로 읽게 하고 파일은 지웁니다. 저장소에는 "이 이름의 Secret에 이 두 키가 있어야 한다"는 설명만 남깁니다.

Secret 값을 바꿀 때도 ConfigMap과 같습니다. 예제는 `envFrom`으로 넣으므로 Secret을 고친 뒤 `kubectl rollout restart`로 파드를 새로 띄워야 새 비밀번호가 적용됩니다.

## 설정이 빠지면 뜨지 않게 만든다

Secret을 명령으로 따로 만들다 보면 빠뜨리는 일이 생깁니다. 새 클러스터에 매니페스트만 적용하고 `kubectl create secret`을 잊거나, 키 이름을 `INGEST_AUTH_USER`로 잘못 적는 경우입니다. 두 경우는 결과가 다릅니다.

| 상황 | 쿠버네티스의 반응 | 앱이 아무 검사도 하지 않을 때 |
| --- | --- | --- |
| Secret `ingest-api-auth`가 아예 없음 | `envFrom`이 가리키는 Secret이 없으면 컨테이너를 시작하지 않음. 파드가 `CreateContainerConfigError`에 머묾 | (뜨지 않으니 해당 없음) |
| Secret은 있는데 키 이름이 틀림 | `envFrom`은 있는 키만 넣으므로 오류 없이 뜸. `INGEST_AUTH_USERNAME` 환경변수가 없음 | 파드는 Ready, 외부 요청은 모두 401. 첫 요청이 올 때까지 아무도 모름 |

두 번째 줄이 위험합니다. 그래서 예제의 `ingest-api`는 필수 계정 환경변수가 없으면 기동을 거부합니다.

```python
# app/settings.py — gunicorn이 앱을 불러올 때 실행됨
import os, sys

REQUIRED = ["INGEST_AUTH_USERNAME", "INGEST_AUTH_PASSWORD"]
missing = [k for k in REQUIRED if not os.environ.get(k)]
if missing:
    sys.exit(f"필수 환경변수가 없습니다: {', '.join(missing)}")
```

이렇게 하면 키 이름이 틀린 Secret으로 배포했을 때 gunicorn worker가 뜨지 못하고 컨테이너가 종료됩니다. 쿠버네티스는 컨테이너를 다시 시작하다가 파드를 `CrashLoopBackOff`로 표시하고 Deployment의 새 파드가 Ready가 되지 않으니 롤링 업데이트는 옛 파드를 내리지 않습니다. `kubectl logs`에는 빠진 키 이름이 바로 찍힙니다. 설정 누락을 운영 중의 401이 아니라 배포 단계의 기동 실패로 드러내는 설계입니다. 상태 확인과 로그 보는 법은 [문제 해결](./troubleshooting.md)에서 다룹니다.

## 같은 키가 겹치면 뒤의 것이 이긴다

`envFrom`에 ConfigMap과 Secret을 함께 적으면 두 곳에 같은 키가 있을 수 있습니다. 쿠버네티스 API 문서가 정한 규칙은 두 가지입니다.

- `envFrom` 안에서 같은 키가 여러 출처에 있으면 **목록의 마지막 출처** 값이 이깁니다.
- `env`에 같은 이름을 직접 적으면 `envFrom`보다 `env`가 이깁니다.

개발 편의로 누군가 ConfigMap에 `INGEST_AUTH_USERNAME: devuser`를 넣어 뒀다고 합시다. Secret에는 진짜 값 `realuser`가 있습니다.

| 매니페스트 | 컨테이너가 받는 `INGEST_AUTH_USERNAME` |
| --- | --- |
| `envFrom: [configMapRef, secretRef]` (예제 순서) | `realuser` (뒤에 적은 Secret이 이김) |
| `envFrom: [secretRef, configMapRef]` | `devuser` (ConfigMap이 덮어씀, 오류 없음) |
| 위 어느 쪽이든 `env`에 `INGEST_AUTH_USERNAME: x`를 추가 | `x` |

두 번째 줄처럼 순서만 바뀌어도 오류 없이 다른 값이 들어갑니다. 비밀값은 Secret 한 곳에만 두고 `envFrom`의 Secret은 뒤에 적어 둡니다. 실제로 들어간 값은 `kubectl exec ... -- printenv INGEST_AUTH_USERNAME`으로 확인합니다.

## 정리

1. 설정은 이미지 밖에 둠
   - 이미지는 한 번 빌드해 모든 환경에 같은 것을 올리고, 환경마다 다른 값은 ConfigMap과 Secret에 둠
   - ConfigMap은 문자열 키-값과 파일 내용을 담고 1MiB까지
2. 넣는 방법은 환경변수와 볼륨 마운트
   - `envFrom`은 모든 키를 환경변수로. 파일은 `configMap` 볼륨으로 붙이고, 한 파일만 놓을 때는 `subPath`
3. 바꾼 값의 반영 시점이 경로마다 다름
   - 환경변수는 파드를 새로 띄워야, 디렉터리 마운트 파일은 kubelet이 시간이 지나 갱신, subPath 파일은 갱신 안 됨
   - 확실한 방법은 `kubectl rollout restart deployment/ingest-api`
4. Secret의 base64는 인코딩이지 암호화가 아님
   - `testid`는 `dGVzdGlk`이고 `base64 -d` 한 번이면 풀림. 보호는 etcd 저장 시 암호화와 RBAC, 즉 클러스터 설정 몫
   - 값은 git에 커밋하지 않고 `kubectl create secret generic`으로 만듦
5. 설정 누락은 기동 단계에서 잡음
   - Secret이 없으면 쿠버네티스가 막지만 키 이름이 틀리면 그대로 뜸. 앱이 필수 env가 없을 때 종료하게 만듦
   - `envFrom`에서 같은 키는 뒤의 출처가, `env`는 `envFrom`보다 우선

## 퀴즈

<Quiz items={[
  {ask: 'ConfigMap의 API_TIMEOUT을 1200에서 1800으로 바꿔 kubectl apply 했습니다. ingest-api는 envFrom으로 값을 받습니다. 10분이 지나도 요청이 1200초에서 끊깁니다. 무엇을 해야 합니까?', opts: ['kubelet이 갱신할 때까지 더 기다린다', 'kubectl rollout restart deployment/ingest-api로 파드를 새로 띄운다', 'ConfigMap을 한 번 더 apply 한다'], ans: 1, why: '환경변수는 컨테이너가 시작할 때 한 번 들어가고, 떠 있는 프로세스에서는 바뀌지 않습니다. kubelet이 시간이 지나 갱신하는 것은 디렉터리로 붙인 볼륨 파일뿐입니다. ConfigMap만 고치면 Deployment의 파드 템플릿은 그대로라서 새 파드도 생기지 않으므로 rollout restart로 새 파드를 띄웁니다.'},
  {ask: '동료가 저장소에 Secret 매니페스트를 커밋하며 "값은 base64라서 괜찮다"고 합니다. data에 INGEST_AUTH_USERNAME: dGVzdGlk 가 적혀 있습니다. 저장소를 읽을 수 있는 사람은 무엇을 알 수 있습니까?', opts: ['아무것도 모른다. 클러스터의 키가 있어야 풀린다', '사용자 이름이 testid라는 것을 바로 안다', '길이가 8글자라는 것만 안다'], ans: 1, why: 'base64는 열쇠가 없는 인코딩입니다. echo dGVzdGlk | base64 -d 한 줄이면 testid가 나옵니다. 8글자는 인코딩 결과의 길이이고 원래 값은 6바이트입니다. Secret 값은 git에 넣지 않고 kubectl create secret으로 만듭니다.'},
  {ask: 'envFrom에 secretRef(INGEST_AUTH_USERNAME=realuser)를 먼저, configMapRef(INGEST_AUTH_USERNAME=devuser)를 나중에 적었고 env에는 이 이름이 없습니다. 컨테이너의 INGEST_AUTH_USERNAME은 무엇입니까?', opts: ['realuser', 'devuser', '키가 겹쳐 파드가 뜨지 않는다'], ans: 1, why: 'envFrom 안에서 같은 키가 여러 출처에 있으면 목록의 마지막 출처 값이 이깁니다. 오류는 나지 않습니다. 그래서 비밀값은 Secret 한 곳에만 두고, Secret을 뒤에 적습니다. env에 같은 이름을 적었다면 env가 둘 다 이깁니다.'},
]} />

## 영상으로 보기

- [\[따배쿠\] 11. Kubernetes Secret](https://www.youtube.com/watch?v=aW2RAVnOHFY): TTABAE-LEARN, 약 22분

<details>
<summary>더 깊이: 볼륨 갱신 방식, 자동 재시작 패턴, 참고한 공식 문서</summary>

**볼륨으로 붙인 ConfigMap이 바뀌는 방식.** `configMap` 볼륨 디렉터리를 `ls -la`로 보면 키 이름의 파일들이 `..data/` 아래를 가리키는 심볼릭 링크입니다. kubelet은 새 내용을 새 디렉터리에 다 쓴 뒤 `..data` 링크를 한 번에 바꿔 걸어서, 앱이 반쯤 바뀐 파일을 읽지 않게 합니다. subPath는 이 링크가 아니라 마운트 시점의 파일 하나를 직접 붙이므로 링크가 바뀌어도 따라가지 않습니다. 파일 변경을 감지하는 코드를 짠다면 파일 하나의 수정 시각보다 디렉터리의 링크 교체를 기준으로 삼아야 합니다.

kubelet이 ConfigMap 변경을 알아채는 방식은 kubelet 설정의 `configMapAndSecretChangeDetectionStrategy`로 고르며 watch(기본), TTL 캐시, API 서버 직접 조회가 있습니다. 반영까지 걸리는 시간은 kubelet 동기화 주기에 이 캐시의 지연을 더한 만큼입니다.

**ConfigMap이 바뀌면 자동으로 파드를 새로 띄우는 패턴.** Deployment는 파드 템플릿이 바뀔 때만 롤링 업데이트를 하므로, ConfigMap 내용의 해시를 파드 템플릿에 넣어 두면 값이 바뀔 때 템플릿도 바뀝니다. kustomize의 `configMapGenerator`는 ConfigMap 이름 끝에 내용 해시를 붙이고, Helm 차트에서는 템플릿 annotation에 `checksum/config` 같은 해시를 다는 방식을 흔히 씁니다. 손으로 운영한다면 `rollout restart`를 배포 절차에 넣는 쪽이 단순합니다.

**불변(immutable) ConfigMap과 Secret.** `immutable: true`를 달면 값을 바꿀 수 없고, kubelet이 변경을 감시하지 않아 API 서버 부담이 줄어듭니다. 한번 불변으로 만들면 되돌릴 수 없고, 값을 바꾸려면 새 이름으로 만들어 파드가 그것을 가리키게 해야 합니다.

**stringData.** Secret 매니페스트에서 `data` 대신 `stringData`를 쓰면 평문으로 적고 저장은 base64로 됩니다. 평문을 적는 만큼 이 매니페스트는 더더욱 저장소에 두면 안 됩니다. 저장소로 관리해야 한다면 암호화해서 넣는 도구(Sealed Secrets, SOPS)나 외부 비밀 저장소를 클러스터에 연결하는 방식(External Secrets, Secrets Store CSI Driver)을 씁니다. 공식 문서는 외부 Secret 저장소 제공자를 검토하라고 권합니다.

**Secret 크기와 optional.** Secret 하나는 1MiB까지입니다. `secretRef`에 `optional: true`를 달면 Secret이 없어도 파드가 뜨는데, 필수 계정에는 달지 않습니다.

참고한 공식 문서

- ConfigMap: https://kubernetes.io/docs/concepts/configuration/configmap/
- 파드에 ConfigMap 쓰기: https://kubernetes.io/docs/tasks/configure-pod-container/configure-pod-configmap/
- Secret: https://kubernetes.io/docs/concepts/configuration/secret/
- Secret 모범 사례: https://kubernetes.io/docs/concepts/security/secrets-good-practices/
- Secret으로 자격 증명 넣기: https://kubernetes.io/docs/tasks/inject-data-application/distribute-credentials-secure/
- 컨테이너 환경변수 정의: https://kubernetes.io/docs/tasks/inject-data-application/define-environment-variable-container/
- Pod API의 `envFrom` 우선순위와 `subPath`: https://kubernetes.io/docs/reference/kubernetes-api/workload-resources/pod-v1/
- subPath: https://kubernetes.io/docs/concepts/storage/volumes/#using-subpath
- etcd 저장 시 암호화: https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/

</details>
