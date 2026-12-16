---
title: 헬름 (Helm)
sidebar_position: 1
sidebar_custom_props:
  short: Helm
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import HelmCopyDrift from '@site/src/components/viz/infra/eco/HelmCopyDrift';
import HelmReleaseFlow from '@site/src/components/viz/infra/eco/HelmReleaseFlow';
import Term from '@site/src/components/Term';

<Term>Helm</Term>은 쿠버네티스 매니페스트를 빈칸이 뚫린 틀(템플릿)로 만들어 두고 환경마다 다른 값을 채워 넣어 배포하는 도구입니다. 틀과 기본값을 묶은 꾸러미를 <Term>chart</Term>라고 하고, chart를 클러스터에 한 번 설치한 결과를 <Term>release</Term>라고 부릅니다. Helm은 release마다 몇 번째 배포인지 기록해 두어 이전 배포로 되돌릴 수 있게 해 줍니다. 2026년 12월 기준이고 확인한 버전은 Helm 4.3.3과 3.22.2입니다.

이 페이지는 데이터 수신 API `ingest-api`(namespace `rag`, 포트 18083)를 개발·스테이징·운영 세 클러스터에 배포하는 장면을 따라갑니다. Helm은 이런 상황에서 쓰입니다.

- **우리 앱 배포**: `ingest-api`의 Deployment, Service, ConfigMap을 chart 하나로 묶고 환경마다 image tag·replicas·설정값만 다른 values 파일을 둡니다.
- **남이 만든 소프트웨어 설치**: Prometheus, 인증서 관리자, 벡터 DB처럼 매니페스트가 수십 개인 것을 공개 chart로 설치하고 값 몇 개만 바꿉니다.
- **배포 이력과 되돌리기**: 배포 단위가 release로 남아서 `helm rollback`으로 몇 번째 배포로 돌아갈지 고를 수 있습니다.

쿠버네티스 매니페스트와 `kubectl apply`가 처음이라면 [쿠버네티스 기초](../kubernetes/kubernetes-basics.md)와 [파드와 디플로이먼트](../kubernetes/pod-deployment.md)를 먼저 보면 좋습니다. 템플릿 없이 YAML을 겹쳐 쓰는 다른 방법은 [Kustomize](./kustomize.md)에서 다룹니다.

## 문제점

처음에는 `ingest-api` 매니페스트 한 벌로 개발 클러스터에만 배포했습니다. 스테이징과 운영이 생기자 파일을 디렉터리째 복사해 `deploy/dev`, `deploy/staging`, `deploy/prod`를 만들고 다른 곳만 고쳤습니다. image tag, replicas, ConfigMap의 `AGENT_API` 주소가 환경마다 다르고 나머지 60줄쯤은 똑같습니다. 몇 주 지나면 아래 그림처럼 됩니다.

<HelmCopyDrift />

그림 가운데 줄이 실제로 생기는 일입니다. 큰 첨부 파일 때문에 요청이 끊겨서 `API_TIMEOUT`을 1200초에서 1800초로 늘렸습니다. 개발과 스테이징 파일은 고쳤는데 운영 파일은 깜빡했습니다. 운영에서만 같은 장애가 다시 나고, 세 파일을 `diff`로 비교해 보면 원래 달라야 하는 줄(tag, replicas, 주소)과 실수로 달라진 줄이 뒤섞여 있어 어느 것이 실수인지 바로 보이지 않습니다. readinessProbe를 바꾸는 일, 리소스 제한을 넣는 일처럼 공통 부분을 고칠 때마다 같은 일을 세 번 해야 하고, 한 번이라도 빠뜨리면 환경끼리 조용히 어긋납니다.

배포 기록도 남지 않습니다. `kubectl apply -f deploy/prod/`는 지금 파일의 내용을 클러스터에 맞출 뿐이라서, "어제 오후 배포 전에는 무슨 값이었나"는 git 기록을 뒤져야 알 수 있습니다. 되돌릴 때도 git에서 옛 파일을 꺼내 다시 적용해야 합니다.

Helm은 두 문제를 이렇게 나눠 풉니다. 똑같은 60줄은 템플릿 한 벌로 두고 달라야 하는 값만 환경별 values 파일로 뺍니다. 배포할 때마다 무엇을 어떤 값으로 적용했는지는 클러스터 안에 번호를 붙여 기록합니다.

## chart의 구조

chart는 정해진 모양의 디렉터리입니다. `helm create ingest-api`로 뼈대를 만들고 필요 없는 파일을 지우면 이렇게 남깁니다.

```text
charts/ingest-api/
  Chart.yaml            # chart 이름과 버전
  values.yaml           # 기본값
  templates/
    _helpers.tpl        # 여러 템플릿이 같이 쓰는 조각 (매니페스트를 만들지 않음)
    configmap.yaml
    deployment.yaml
    service.yaml
    NOTES.txt           # 설치 후 화면에 찍을 안내문
deploy/
  values-dev.yaml       # 환경별 값 (chart 밖에 둠)
  values-staging.yaml
  values-prod.yaml
```

`Chart.yaml`에는 버전이 두 개 있습니다.

```yaml
apiVersion: v2              # chart 형식 버전. Helm 3·4가 쓰는 형식
name: ingest-api
description: 문서를 받아 덤프로 남기고 agent-api에 색인을 맡기는 수신 API
type: application
version: 0.3.0              # chart 자체의 버전. 템플릿을 고치면 올림
appVersion: "20261216.092613"   # 이 chart가 기본으로 배포하는 앱 이미지 tag
```

`version`은 chart 꾸러미의 버전이고 `appVersion`은 안에 든 앱의 버전입니다. 템플릿에 livenessProbe를 추가했다면 `version`을 0.3.0에서 0.4.0으로 올리고, 앱 이미지만 새로 빌드했다면 `appVersion`만 바꿉니다. 실제로는 이미지 tag를 values로 넘기는 경우가 많아서 `appVersion`은 기본값 노릇만 합니다.

`values.yaml`은 템플릿의 빈칸에 들어갈 기본값입니다. 환경과 상관없이 같은 값은 여기에 두고 환경마다 다른 값은 `deploy/values-*.yaml`에서 덮어씁니다.

```yaml
# charts/ingest-api/values.yaml
replicaCount: 1
image:
  repository: registry.example.com/team/ingest-api
  tag: ""                   # 비우면 Chart.yaml의 appVersion을 씀
  pullPolicy: IfNotPresent
config:                     # ConfigMap ingest-api-config에 들어갈 키-값
  API_PORT: "18083"
  API_TIMEOUT: "1200"
  AGENT_API: http://agent-api:18081/agent/v2/api/ingest
  BASE_DUMP_PATH: /usr/src/data/dump/v2
authSecretName: ingest-api-auth   # Secret은 chart 밖에서 kubectl create secret으로 만듦
dumpClaimName: dump-storage
resources: {}
```

## 템플릿 문법

`templates/` 아래 파일은 YAML처럼 보이지만 Helm이 먼저 <Term>Go template</Term> 엔진으로 읽어 빈칸을 채웁니다. `{{ }}` 안이 빈칸이고 그 안에서 쓰는 이름은 몇 가지로 정해져 있습니다.

| 표현 | 뜻 | 예제에서 나오는 값 |
| --- | --- | --- |
| `.Values.replicaCount` | 병합이 끝난 values | `3` (운영) |
| `.Release.Name` | 설치할 때 붙인 release 이름 | `ingest-api` |
| `.Release.Namespace` | release의 namespace | `rag` |
| `.Chart.AppVersion` | `Chart.yaml`의 appVersion | `20261216.092613` |

Deployment 템플릿의 핵심 부분입니다.

```yaml
# templates/deployment.yaml (일부)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}
  labels:
    {{- include "ingest-api.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      app: {{ .Release.Name }}
  template:
    metadata:
      labels:
        app: {{ .Release.Name }}
      annotations:
        checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}
    spec:
      containers:
        - name: ingest-api
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          envFrom:
            - configMapRef:
                name: {{ .Release.Name }}-config
            - secretRef:
                name: {{ .Values.authSecretName }}
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
```

`|`는 앞의 결과를 뒤 함수에 넘기는 파이프입니다. `.Values.image.tag | default .Chart.AppVersion`은 tag가 비어 있으면 appVersion을 쓰라는 뜻입니다. `{{-`처럼 중괄호 안쪽에 붙은 `-`는 그쪽 공백과 줄바꿈을 지웁니다.

`include`는 `_helpers.tpl`에 `define`으로 이름 붙여 둔 조각을 불러옵니다. 여러 오브젝트에 똑같이 붙일 label을 한곳에 둘 때 씁니다.

```yaml
{{/* templates/_helpers.tpl */}}
{{- define "ingest-api.labels" -}}
app.kubernetes.io/name: ingest-api
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Values.image.tag | default .Chart.AppVersion | quote }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
{{- end }}
```

밑줄로 시작하는 파일은 Helm이 매니페스트로 내보내지 않습니다. 조각만 모아 두는 곳입니다.

### 들여쓰기 함정: toYaml과 nindent

`toYaml`은 values의 덩어리(맵이나 목록)를 YAML 텍스트로 바꿉니다. 운영 values에 아래처럼 리소스를 적었다고 합시다.

```yaml
resources:
  requests: {cpu: 500m, memory: 1Gi}
  limits: {memory: 2Gi}
```

`toYaml .Values.resources`의 결과는 들여쓰기가 0인 네 줄입니다. 템플릿 엔진은 YAML 구조를 모르고 글자를 이어 붙이기만 하므로, 이 네 줄을 `resources:` 아래 12칸 들여쓴 자리에 맞춰 넣는 일은 우리 몫입니다. 위 템플릿에서 `containers:`가 6칸, `- name:`이 8칸, `resources:`가 10칸이라 그 자식은 12칸이어야 합니다.

```text
틀린 예:   resources:
             {{ toYaml .Values.resources | indent 12 }}
렌더링:    resources:
                         limits:           ← 줄 앞 12칸 + indent 12칸 = 24칸
               memory: 2Gi                 ← 12 + 2 = 14칸
             requests:                     ← 12칸
결과:      YAML parse error (들여쓰기가 맞지 않음)

맞는 예:   resources:
             {{- toYaml .Values.resources | nindent 12 }}
렌더링:    resources:
             limits:                       ← 12칸
               memory: 2Gi
             requests:
               cpu: 500m
               memory: 1Gi
```

`indent 12`는 모든 줄 앞에 12칸을 붙이는데 첫 줄은 템플릿에 이미 12칸이 있어서 24칸이 됩니다. `nindent 12`는 맨 앞에 줄바꿈을 하나 넣고 모든 줄을 12칸 들여씁니다. 여기에 `{{-`로 앞의 공백과 줄바꿈을 지우면 첫 줄도 정확히 12칸에서 시작합니다. 숫자 12는 템플릿의 위치에 따라 달라지므로 블록을 옮기면 같이 고쳐야 합니다.

### 날짜 tag가 지수 표기로 바뀌는 함정

예제 이미지 tag는 `20261216.092613`처럼 숫자와 점으로만 되어 있습니다. values 파일에 따옴표 없이 적으면 YAML은 이 값을 실수(float)로 읽습니다.

```yaml
image:
  tag: 20261216.092613      # 따옴표 없음 → 실수
```

템플릿이 실수를 글자로 바꿀 때는 Go의 기본 형식을 따르는데, 이 형식은 정수 부분이 7자리 이상이면 지수 표기를 씁니다. 그래서 `image: registry.example.com/team/ingest-api:2.0261216092613e+07`이 렌더링되고, 파드는 그런 이미지가 없어 `ErrImagePull`에 머뭅니다. `tag: 20261216`처럼 정수만 써도 values가 내부에서 JSON 숫자로 바뀌며 같은 일이 생깁니다. tag는 항상 `tag: "20261216.092613"`처럼 따옴표로 감쌉니다. 명령줄에서 넘길 때는 `--set-string image.tag=20261216.092613`이 문자열을 보장합니다.

## values를 겹치는 순서

Helm은 여러 곳에서 온 values를 하나로 합친 뒤 템플릿을 채웁니다. 뒤에 오는 것이 앞의 값을 덮어씁니다.

1. chart의 `values.yaml` (기본값)
2. 상위 chart가 하위 chart에 넘기는 값 (의존 chart일 때)
3. `-f`(또는 `--values`)로 준 파일. 여러 개면 **오른쪽에 적은 파일**이 이김
4. `--set`, `--set-string`, `--set-file`. 가장 우선

운영 배포 명령으로 따라가 봅니다.

```bash
helm upgrade --install ingest-api ./charts/ingest-api -n rag \
  -f deploy/values-common.yaml -f deploy/values-prod.yaml \
  --set-string image.tag=20261217.101500
```

| 키 | values.yaml | values-common.yaml | values-prod.yaml | --set | 최종 |
| --- | --- | --- | --- | --- | --- |
| `replicaCount` | 1 | | 3 | | **3** |
| `image.tag` | "" | | "20261216.092613" | 20261217.101500 | **20261217.101500** |
| `config.API_TIMEOUT` | "1200" | "1800" | | | **"1800"** |
| `config.AGENT_API` | 개발 주소 | | 운영 주소 | | **운영 주소** |
| `config.API_PORT` | "18083" | | | | **"18083"** |

`config`처럼 맵 아래 키는 하나씩 합쳐집니다. `values-prod.yaml`에 `config.AGENT_API`만 적어도 `API_PORT`와 `BASE_DUMP_PATH`는 기본값이 남습니다. 목록은 다릅니다. 기본값에 `extraEnv: [A, B]`가 있고 운영 파일에 `extraEnv: [C]`를 적으면 결과는 `[C]` 하나입니다. 목록은 통째로 바뀌므로 기본값의 항목을 유지하려면 운영 파일에 다시 적어야 합니다. 기본값의 키를 아예 없애고 싶으면 값을 `null`로 적습니다.

실제로 적용된 값은 클러스터에서 확인합니다. `helm get values ingest-api -n rag`는 사용자가 넘긴 값만, `--all`을 붙이면 기본값까지 합친 최종 값을 보여 줍니다.

`helm upgrade`는 기본적으로 이전 배포에서 준 값을 기억하지 않습니다. 매번 `-f`와 `--set`을 빠짐없이 다시 줘야 하고 하나를 빼면 그 값은 기본값으로 돌아갑니다. `--reuse-values`를 붙이면 지난 release의 값을 그대로 가져오는데 chart를 새 버전으로 올리면서 이 옵션을 쓰면 새 버전에서 추가된 기본값이 빠져 템플릿에 빈 값이 들어가는 일이 생깁니다. 환경별 값은 파일로 저장소에 두고 매번 같은 파일을 넘기는 편이 안전합니다.

## release와 revision

`helm install`이나 `helm upgrade`를 한 번 할 때마다 Helm은 아래 순서로 일합니다.

<HelmReleaseFlow />

그림 위쪽 ①은 앞 절에서 본 values 병합이고 ②는 템플릿 렌더링입니다. 렌더링이 끝난 매니페스트는 ③에서 API 서버에 적용됩니다. 여기까지는 우리가 `kubectl apply`로 하던 일과 같습니다. 다른 점은 ④입니다. Helm은 이번 배포의 chart, 최종 values, 렌더링된 매니페스트를 묶어 release namespace에 Secret 하나로 저장합니다. 배포 한 번이 <Term>revision</Term> 하나이고 번호가 1씩 올라갑니다.

```text
$ kubectl -n rag get secret -l owner=helm
NAME                               TYPE                 DATA   AGE
sh.helm.release.v1.ingest-api.v1   helm.sh/release.v1   1      3d
sh.helm.release.v1.ingest-api.v2   helm.sh/release.v1   1      2d
sh.helm.release.v1.ingest-api.v3   helm.sh/release.v1   1      1h
```

명령은 네 가지면 대부분 됩니다.

| 명령 | 하는 일 |
| --- | --- |
| `helm install ingest-api ./charts/ingest-api -n rag -f ...` | release를 새로 만듦. 같은 이름이 있으면 실패 |
| `helm upgrade --install ingest-api ./charts/ingest-api -n rag -f ...` | 없으면 설치, 있으면 새 revision으로 올림. 배포 스크립트는 보통 이것만 씀 |
| `helm rollback ingest-api 2 -n rag` | revision 2의 매니페스트를 다시 적용하고 **새 revision**으로 기록 |
| `helm uninstall ingest-api -n rag` | release가 만든 오브젝트와 기록을 지움 |

배포 이력을 숫자로 따라가 봅니다.

```text
$ helm history ingest-api -n rag
REVISION  STATUS      CHART             APP VERSION       DESCRIPTION
1         superseded  ingest-api-0.3.0  20261216.092613   Install complete
2         superseded  ingest-api-0.3.0  20261216.092613   Upgrade complete      ← replicas 1 → 3
3         failed      ingest-api-0.3.0  20261216.092613   Upgrade "ingest-api" failed: ...  ← tag 20261217.101500
4         deployed    ingest-api-0.3.0  20261216.092613   Rollback to 2
```

revision 3에서 새 이미지가 readinessProbe를 통과하지 못해 실패했고, `helm rollback ingest-api 2 -n rag`를 하자 revision 2의 내용이 revision 4로 다시 기록되었습니다. 되돌리기도 앞으로 쌓이는 기록이라 "언제 무엇으로 되돌렸는지"가 남습니다. 기록은 기본으로 10개까지만 남고(`--history-max`, 기본값 10) 오래된 Secret부터 지워집니다.

### 배포가 끝났다는 기준

Helm이 revision을 `deployed`로 적는 시점을 알아 둬야 합니다. Helm 4의 `helm upgrade`는 `--wait`을 주지 않으면 hook만 기다리고(`hookOnly`) 매니페스트를 API 서버에 넣는 즉시 성공으로 기록합니다. 새 파드가 `CrashLoopBackOff`에 빠져도 revision은 `deployed`입니다. 위 이력의 revision 3이 `failed`로 남은 것은 배포 스크립트에 `--wait --timeout 10m`을 넣어 두었기 때문입니다. 10분 안에 새 파드가 Ready가 되지 않자 Helm이 실패로 기록했습니다.

```bash
helm upgrade --install ingest-api ./charts/ingest-api -n rag -f deploy/values-prod.yaml \
  --wait --timeout 10m --rollback-on-failure
```

`--wait`은 Deployment의 파드가 Ready가 될 때까지 `--timeout`만큼 기다립니다. 여기에 `--rollback-on-failure`(Helm 3의 `--atomic`)를 더하면 실패했을 때 직전 성공 revision으로 Helm이 알아서 되돌립니다. 위 이력에서 사람이 한 `helm rollback`을 Helm이 대신 해 주는 셈이고 결과도 똑같이 revision 4 `Rollback to 2`로 남습니다. 기다리는 동안 파드가 왜 Ready가 안 되는지는 [문제 해결](../kubernetes/troubleshooting.md)의 순서로 봅니다.

`helm upgrade` 도중에 CI 작업이 강제로 끊기면 release가 `pending-upgrade`에 멈춥니다. 다음 배포는 "another operation (install/upgrade/rollback) is in progress" 오류로 거부됩니다. `helm history`로 마지막 `deployed` revision을 찾아 `helm rollback`하면 상태가 풀립니다.

### kubectl로 고친 값은 덮인다

Helm 3부터 upgrade는 직전 revision의 매니페스트, 클러스터의 현재 상태, 새 매니페스트 셋을 비교해 변경분을 만듭니다(3-way merge). 급해서 `kubectl -n rag scale deploy/ingest-api --replicas=5`를 했더라도 다음 `helm upgrade`나 `helm rollback`은 chart가 정한 3으로 되돌립니다. Helm이 관리하는 오브젝트는 Helm으로만 바꾸는 것이 원칙입니다. replicas를 자동으로 조절한다면 템플릿에서 `replicas` 필드를 빼고 HPA에 맡깁니다([오토스케일링](../workloads/autoscaling.md)).

## 배포 전에 확인하기

템플릿 오류는 클러스터에 올리기 전에 잡습니다.

```bash
helm lint ./charts/ingest-api -f deploy/values-prod.yaml          # 문법과 권장 사항 검사
helm template ingest-api ./charts/ingest-api -n rag \
  -f deploy/values-prod.yaml > /tmp/prod.yaml                     # 렌더링 결과만 출력 (클러스터 접속 없음)
helm upgrade --install ingest-api ./charts/ingest-api -n rag \
  -f deploy/values-prod.yaml --dry-run=server                     # API 서버 검증까지, 저장은 안 함
helm diff upgrade ingest-api ./charts/ingest-api -n rag \
  -f deploy/values-prod.yaml                                      # 현재 release와 차이 (플러그인)
```

`helm template`은 렌더링만 하므로 들여쓰기 실수나 지수 표기 tag를 눈으로 찾기 좋습니다. `--dry-run=server`는 API 서버까지 보내 스키마 검증을 받지만 실제로 저장하지 않습니다. `helm diff`는 Helm에 들어 있지 않은 플러그인(databus23/helm-diff)이고, 지금 클러스터에 있는 revision과 이번에 올릴 내용의 차이를 줄 단위로 보여 줍니다. 운영 배포 전에 리뷰에 붙이기 좋습니다. Helm 4는 플러그인을 설치할 때 서명을 확인하므로 git 저장소 주소 대신 배포된 tarball 주소로 설치합니다.

## ConfigMap을 바꾸면 파드도 새로 띄우기

[설정과 비밀값](../kubernetes/configmap-secret.md)에서 본 문제가 Helm에서도 그대로 생깁니다. `config.API_TIMEOUT`만 바꿔 upgrade하면 ConfigMap은 바뀌지만 Deployment의 파드 템플릿은 그대로라서 새 파드가 뜨지 않고, `envFrom`으로 값을 받는 gunicorn은 옛 값을 계속 씁니다.

앞의 Deployment 템플릿에 넣은 `checksum/config` annotation이 이 문제를 풉니다. ConfigMap 템플릿을 렌더링한 결과의 SHA-256 해시를 파드 템플릿에 적어 두는 방법입니다.

```text
API_TIMEOUT "1200" 일 때   checksum/config: 해시 A (16진수 64자)
API_TIMEOUT "1800" 일 때   checksum/config: 해시 B              ← 파드 템플릿이 바뀜 → 롤링 업데이트
그 뒤 image.tag만 바꿈     checksum/config: 해시 B              ← 그대로 (ConfigMap 내용은 같음)
```

설정이 한 글자라도 바뀌면 해시가 바뀌고 파드 템플릿의 annotation이 바뀌었으니 Deployment가 새 ReplicaSet을 만들어 롤링 업데이트를 합니다. `rollout restart`를 따로 할 필요가 없습니다. [Kustomize](./kustomize.md)는 같은 일을 ConfigMap 이름에 해시를 붙이는 방식으로 합니다.

## 의존 chart와 hooks

chart가 다른 chart를 끌어다 쓸 수 있습니다. 개발 환경에서만 `ingest-api` 옆에 테스트용 Redis를 같이 띄운다면, 팀 레지스트리에 올려 둔 redis chart를 `Chart.yaml`에 적습니다.

```yaml
dependencies:
  - name: redis
    version: "~1.4.0"                           # 1.4.x 중 최신
    repository: oci://registry.example.com/charts
    condition: redis.enabled                    # values의 redis.enabled가 true일 때만 설치
```

`helm dependency update ./charts/ingest-api`를 하면 의존 chart를 `charts/` 아래에 내려받고 정확한 버전을 `Chart.lock`에 적습니다. 하위 chart의 값은 상위 values에서 그 chart 이름 아래에 적습니다(`redis.auth.enabled: false`).

<Term>Helm hook</Term>은 release의 특정 시점에 따로 실행할 오브젝트입니다. 예를 들어 upgrade 전에 덤프 디렉터리 구조를 옮기는 Job을 한 번 돌려야 한다면 Job 매니페스트에 annotation을 답니다.

```yaml
metadata:
  name: ingest-api-migrate-dump
  annotations:
    "helm.sh/hook": pre-upgrade
    "helm.sh/hook-weight": "0"                 # 문자열. 작은 값부터 실행
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
```

hook 종류는 `pre-install`, `post-install`, `pre-upgrade`, `post-upgrade`, `pre-rollback`, `post-rollback`, `pre-delete`, `post-delete`, `test`입니다. Job hook이 실패하면 release도 실패합니다. hook이 만든 오브젝트는 release의 일부로 관리되지 않아 `helm uninstall`로 지워지지 않으므로 `hook-delete-policy`나 Job의 `ttlSecondsAfterFinished`로 정리합니다. Job 자체는 [Job과 CronJob](../workloads/jobs.md)에서 다룹니다.

## chart를 OCI 레지스트리에 두기

chart는 `helm package`로 `.tgz` 파일 하나가 되고 이 파일을 이미지와 같은 레지스트리에 올릴 수 있습니다. 이미지 레지스트리가 쓰는 OCI 형식으로 chart를 담는 방식이고 Helm 3.8부터 정식 기능입니다.

```bash
helm package ./charts/ingest-api                      # ingest-api-0.3.0.tgz
helm registry login registry.example.com              # Helm 4는 주소에 경로 없이 도메인만
helm push ingest-api-0.3.0.tgz oci://registry.example.com/charts
helm upgrade --install ingest-api oci://registry.example.com/charts/ingest-api \
  --version 0.3.0 -n rag -f deploy/values-prod.yaml
```

올린 chart는 `registry.example.com/charts/ingest-api:0.3.0`이라는 이름으로 저장됩니다. chart 버전이 tag가 되는 셈입니다. 이미지와 같은 레지스트리, 같은 인증을 쓰므로 `helm repo add`로 따로 chart 저장소를 운영할 필요가 없습니다. 운영 배포에서는 `--version`을 항상 적어 어느 chart로 배포했는지 고정합니다.

## 공개 chart를 values로 다루기

실무에서 Helm을 가장 많이 쓰는 곳은 우리 앱보다 남이 만든 chart입니다. `ingest-api`의 지표를 모으려고 Prometheus와 Grafana를 한꺼번에 설치하는 `kube-prometheus-stack`을 예로 듭니다. 이 chart는 매니페스트가 수백 개이고 values 파일이 수천 줄입니다.

```bash
helm show values oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack \
  --version <확인한 버전> > /tmp/kps-defaults.yaml     # 기본값 전체를 받아 읽기만 함
```

기본값 파일을 복사해 고치지 않습니다. 수천 줄을 복사하면 다음 버전에서 기본값이 바뀌어도 우리 파일이 옛 값으로 덮어써 버리고, 어느 줄을 우리가 바꿨는지도 알 수 없게 됩니다. 바꿀 키만 적은 짧은 파일을 둡니다.

```yaml
# deploy/monitoring/values-prod.yaml — 바꾼 것만
grafana:
  adminPassword: null              # 비밀번호는 Secret으로 따로
  admin:
    existingSecret: grafana-admin
prometheus:
  prometheusSpec:
    retention: 15d
    storageSpec:
      volumeClaimTemplate:
        spec:
          resources: {requests: {storage: 50Gi}}
```

공개 chart를 운영할 때 지킬 것은 세 가지입니다.

- **버전 고정**: `--version`을 빼면 설치할 때마다 최신 chart가 옵니다. 우리 values 파일과 chart 버전을 함께 저장소에 기록합니다.
- **major 버전은 안내를 읽고 올림**: 이 chart는 CRD가 바뀌면 major 버전을 올리고 수동 작업이 필요하다고 안내합니다. Helm은 처음 설치할 때만 chart의 `crds/` 디렉터리를 적용하고 upgrade 때는 CRD를 고치지 않기 때문입니다. CRD는 [API 버전과 CRD](../workloads/api-and-crd.md)에서 다룹니다.
- **uninstall해도 CRD는 남음**: `helm uninstall` 뒤에도 `monitoring.coreos.com` CRD들은 남으므로 완전히 지우려면 `kubectl delete crd`로 따로 지웁니다.

설치한 뒤 지표를 보는 법은 [Prometheus와 Grafana](./prometheus.md)에서 다룹니다.

## Helm 버전: Helm 4

Helm 4.0.0은 2025년 11월 12일에 나왔고 2026년 12월 기준 최신은 4.3.3입니다. Helm 3도 3.22.2까지 보안 수정이 나오고 있습니다. Helm 3용 v2 chart는 Helm 4에서 그대로 돌아가서 chart를 고칠 일은 거의 없고, 바뀐 것은 주로 CLI 동작입니다.

| 바뀐 점 | Helm 3 | Helm 4 |
| --- | --- | --- |
| 적용 방식 | client-side apply | 새로 설치하는 release는 server-side apply. Helm 3에서 만든 release는 upgrade해도 이전 방식 유지(`--server-side=auto`) |
| 실패 시 자동 되돌림 | `--atomic` | `--rollback-on-failure` (옛 이름은 경고와 함께 동작) |
| 강제 교체 | `--force` | `--force-replace` |
| 기다리기 | `--wait` | `--wait`이 kstatus 기반 `watcher` 전략. 값으로 `watcher`, `hookOnly`, `legacy` |
| 플러그인 | 실행 파일 | 서명 확인이 기본, WebAssembly 플러그인 지원. post-renderer도 플러그인으로 |
| 레지스트리 로그인 | URL 허용 | `helm registry login`은 도메인만 |

CI 스크립트에 `--atomic`이나 `--force`가 있다면 새 이름으로 바꿔 둡니다. Argo CD도 3.5부터 chart를 렌더링할 때 Helm 4를 씁니다([Argo CD와 GitOps](./argocd.md)).

## 시험에서는

2026년 12월 기준 CNCF 커리큘럼(v1.37)에서 Helm은 두 시험에 모두 들어 있습니다. CKA는 "Cluster Architecture, Installation and Configuration"(25%)에 "Helm과 Kustomize로 클러스터 구성 요소 설치하기"가, CKAD는 "Application Deployment"(20%)에 "Helm으로 이미 있는 패키지 배포하기"가 있습니다. chart를 직접 만드는 문제보다 저장소를 추가하고, 값을 바꿔 설치하고, 올리고 되돌리는 문제가 나옵니다. 시험 중에는 helm.sh/docs를 열어 볼 수 있습니다.

```bash
helm repo add podinfo https://stefanprodan.github.io/podinfo && helm repo update
helm search repo podinfo/podinfo --versions | head         # 버전 목록
helm show values podinfo/podinfo | grep -n -A3 replicaCount # 바꿀 키 찾기
helm install web podinfo/podinfo -n web --create-namespace --set replicaCount=2
helm list -A                                               # 모든 namespace의 release
helm upgrade web podinfo/podinfo -n web --reuse-values --set replicaCount=3
helm history web -n web && helm rollback web 1 -n web
helm uninstall web -n web
```

저장소 이름과 chart는 문제마다 다릅니다. 위는 흐름을 보이려고 공개 chart 하나를 골랐을 뿐입니다.

자주 틀리는 지점은 이렇습니다.

- **namespace 빠뜨림**: release는 namespace에 속합니다. `-n`을 빼면 `default`에 설치되고 `helm list`도 `-n`이나 `-A` 없이는 안 보입니다. 문제에 namespace가 있으면 `--create-namespace`가 필요한지도 봅니다.
- **upgrade에서 값이 사라짐**: 문제가 "replicas만 바꿔라"라면 처음에 준 `--set`을 다시 주거나 `--reuse-values`를 씁니다. 그렇지 않으면 다른 값이 기본값으로 돌아갑니다.
- **rollback 뒤 revision 번호**: `helm rollback web 1`의 결과는 revision 1이 아니라 새 번호입니다. "현재 revision 번호를 적어라" 같은 문제에서 헷갈립니다.
- **`helm template`과 `helm install` 혼동**: `helm template`은 클러스터에 아무것도 만들지 않습니다. "매니페스트를 파일로 저장하라"는 문제에만 씁니다.

시험 범위 전체 지도는 [CKA·CKAD 범위 지도](../certification/cka-ckad.md)에 있습니다.

## 정리

1. 문제는 복사한 매니페스트가 어긋나는 것
   - 환경마다 파일을 복사하면 공통 부분을 고칠 때 한 곳을 빠뜨리고 배포 기록도 남지 않음
2. chart = 템플릿 + 기본 values
   - `Chart.yaml`의 `version`은 chart 버전, `appVersion`은 앱 버전. `_helpers.tpl`의 조각은 `include`로 씀
   - `toYaml`은 `{{-`와 `nindent`로 들여쓰기를 맞춤. 숫자처럼 보이는 tag는 따옴표로 감쌈
3. values 우선순위
   - `values.yaml` 다음 `-f` 파일(오른쪽이 이김), 마지막이 `--set`. 맵은 키별로 합쳐지고 목록은 통째로 바뀜
4. release와 revision
   - 배포 한 번이 revision 하나이고 release namespace의 Secret에 저장됨. rollback도 새 revision
   - `--wait` 없이는 파드가 죽어도 `deployed`. `--wait --rollback-on-failure`로 실패를 잡음
5. 실무 습관
   - `helm lint`·`helm template`·`helm diff`로 미리 보고, ConfigMap 변경은 `checksum/config`로 롤링
   - 공개 chart는 버전을 고정하고 바꾼 키만 적은 values 파일을 둠. CRD는 upgrade 때 따로 챙김

## 퀴즈

<Quiz items={[
  {ask: 'values.yaml에 replicaCount: 1, values-common.yaml에 replicaCount: 2, values-prod.yaml에 replicaCount: 3이 있습니다. helm upgrade --install ... -f values-prod.yaml -f values-common.yaml --set image.tag=x 로 배포하면 replicas는 몇입니까?', opts: ['1', '2', '3'], ans: 1, why: '-f로 준 파일이 여러 개면 오른쪽에 적은 파일이 이깁니다. 이 명령은 values-common.yaml을 나중에 적었으므로 2가 됩니다. --set은 image.tag만 바꾸므로 replicas와 상관이 없습니다. 운영 값을 이기게 하려면 values-prod.yaml을 맨 오른쪽에 둡니다.'},
  {ask: 'helm history가 revision 1(superseded), 2(superseded), 3(failed)입니다. helm rollback ingest-api 2를 하고 나서 helm history를 보면 맨 아래 줄은 무엇입니까?', opts: ['revision 2가 deployed로 바뀐다', 'revision 4가 생기고 deployed, 설명은 Rollback to 2', 'revision 3이 지워지고 revision 2가 deployed가 된다'], ans: 1, why: 'rollback은 revision 2의 매니페스트를 다시 적용하고 그 결과를 새 revision으로 기록합니다. 기존 기록은 지워지지 않고 번호는 계속 올라가므로 revision 4가 Rollback to 2라는 설명과 함께 deployed가 됩니다.'},
  {ask: 'values-prod.yaml에 image.tag: 20261216.092613 을 따옴표 없이 적고 배포했더니 파드가 ErrImagePull입니다. helm template으로 렌더링하면 image 줄은 어떻게 보일 가능성이 큽니까?', opts: ['ingest-api:20261216.092613', 'ingest-api:2.0261216092613e+07', 'ingest-api:latest'], ans: 1, why: '따옴표 없는 20261216.092613은 YAML에서 실수입니다. 템플릿이 실수를 글자로 바꿀 때 정수 부분이 7자리 이상이면 지수 표기를 쓰므로 2.0261216092613e+07이 되고, 그런 tag의 이미지는 없습니다. tag는 따옴표로 감싸거나 --set-string으로 넘깁니다.'},
]} />

## 영상으로 보기

- [\[인프런\] 대세는 쿠버네티스 \[Helm편\] - 왜 Helm을 써야할까?](https://www.youtube.com/watch?v=m7iZtjeIHJw): 일프로, 약 13분

<details>
<summary>더 깊이: release 기록의 내용, 템플릿 함수, Helm과 Kustomize를 같이 쓰기, 참고한 공식 문서</summary>

**release Secret 안에 든 것.** `sh.helm.release.v1.ingest-api.v3` Secret의 `release` 키는 release 정보 JSON을 gzip으로 압축하고 base64로 두 번 감싼 값입니다. `kubectl get secret ... -o jsonpath='{.data.release}' | base64 -d | base64 -d | gzip -d`로 풀면 chart 메타데이터, 최종 values, 렌더링된 매니페스트, hook 목록이 나옵니다. `helm get manifest ingest-api --revision 2`, `helm get values ingest-api --revision 2`가 이 내용을 꺼내 보여 주는 명령입니다. Secret에도 1MiB 제한이 있으므로 매니페스트가 아주 큰 chart는 이 기록이 부담이 됩니다. Helm 4의 기본 저장 방식도 Secret입니다(`HELM_DRIVER`로 ConfigMap이나 SQL로 바꿀 수 있음).

**자주 쓰는 템플릿 함수.** `default`(빈 값 대체), `quote`(따옴표로 감쌈), `required "메시지" .Values.x`(값이 없으면 렌더링 실패), `toYaml`·`nindent`(덩어리 넣기), `tpl`(values 안의 문자열을 다시 템플릿으로 해석), `lookup`(렌더링 중에 클러스터의 오브젝트 조회. `helm template`과 `--dry-run=client`에서는 빈 값)이 있습니다. `if`·`with`·`range`로 조건과 반복을 쓰는데, `with` 블록 안에서는 `.`이 바뀌므로 release 이름은 `$.Release.Name`처럼 맨 바깥을 가리키는 `$`로 씁니다. `required`는 이 페이지의 Secret 이름처럼 빠지면 안 되는 값에 걸어 두면 설치 단계에서 바로 실패하게 할 수 있습니다.

**values 스키마.** chart 루트에 `values.schema.json`을 두면 `helm install`·`upgrade`·`lint`·`template`이 values를 JSON Schema로 검사합니다. `image.tag`의 타입을 `string`으로 정해 두면 따옴표를 빼먹은 실수가 렌더링 전에 오류로 드러납니다.

**Helm과 Kustomize를 같이 쓰기.** 공개 chart가 지원하지 않는 필드를 고쳐야 할 때가 있습니다. 예를 들어 chart가 `tolerations`를 values로 열어 두지 않았다면 chart를 포크하는 대신 렌더링 결과에 Kustomize 패치를 덧댑니다. 방법은 셋입니다. `helm template` 결과를 파일로 받아 Kustomize의 resources로 넣기, Kustomize의 `helmCharts` 필드로 Kustomize가 Helm을 불러 렌더링하게 하기, Helm의 post-renderer(Helm 4에서는 플러그인)로 렌더링 결과를 Kustomize에 통과시키기입니다. 앞의 두 방법으로는 Helm release 기록이 남지 않습니다. 자세한 비교는 [Kustomize](./kustomize.md)에 있습니다.

**Argo CD가 chart를 다루는 방식.** Argo CD는 chart를 `helm template`으로 렌더링만 하고 적용과 이력은 자기가 맡습니다. 그래서 Argo CD로 배포한 앱은 `helm list`에 나오지 않고 `helm rollback`도 쓸 수 없습니다. Helm hook은 Argo CD의 sync hook으로 바꿔 실행되는데 `pre-rollback`, `post-rollback`처럼 대응하는 것이 없는 hook은 무시됩니다.

**chart API v3.** Helm 4에는 새 chart 형식(`apiVersion: v3`)이 실험 기능으로 들어 있습니다(`HELM_EXPERIMENTAL_CHART_V3=1`). 2026년 12월 기준 실험 단계라서 이 페이지는 v2 chart로 설명했습니다.

참고한 공식 문서

- Helm 소개와 Helm 4 변경점: https://helm.sh/docs/overview/
- Helm 4 출시 글: https://helm.sh/blog/helm-4-released/
- Helm 릴리스 목록(4.3.3, 3.22.2): https://github.com/helm/helm/releases
- chart 구조와 Chart.yaml: https://helm.sh/docs/topics/charts/
- 템플릿 가이드(values, 함수, include, nindent): https://helm.sh/docs/chart_template_guide/
- values 파일 우선순위: https://helm.sh/docs/chart_template_guide/values_files/
- 템플릿 팁(checksum annotation): https://helm.sh/docs/howto/charts_tips_and_tricks/
- helm upgrade 플래그: https://helm.sh/docs/helm/helm_upgrade/
- chart hooks: https://helm.sh/docs/topics/charts_hooks/
- OCI 레지스트리: https://helm.sh/docs/topics/registries/
- Helm 3의 3-way merge와 release 저장: https://helm.sh/docs/faq/changes_since_helm2/
- helm-diff 플러그인: https://github.com/databus23/helm-diff
- kube-prometheus-stack chart: https://github.com/prometheus-community/helm-charts/tree/main/charts/kube-prometheus-stack
- Argo CD의 Helm 처리: https://argo-cd.readthedocs.io/en/stable/user-guide/helm/
- CKA·CKAD 커리큘럼(v1.37): https://github.com/cncf/curriculum
- 시험 중 열람 가능한 문서: https://docs.linuxfoundation.org/tc-docs/certification/certification-resources-allowed

</details>
