---
title: 커스터마이즈 (Kustomize)
sidebar_position: 2
sidebar_custom_props:
  short: Kustomize
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KustomizeBaseOverlay from '@site/src/components/viz/infra/eco/KustomizeBaseOverlay';
import KustomizeHashRollout from '@site/src/components/viz/infra/eco/KustomizeHashRollout';
import Term from '@site/src/components/Term';

<Term>Kustomize</Term>는 평범한 쿠버네티스 YAML을 그대로 두고, 그 위에 환경마다 다른 부분만 덧대어 최종 매니페스트를 만드는 도구입니다. 템플릿 문법 없이 공통 매니페스트(<Term>base</Term>)와 환경별 차이(<Term>overlay</Term>)를 나눠 적습니다. `kubectl`에 들어 있어서 `kubectl apply -k`로 바로 쓸 수 있습니다. 2026년 12월 기준이고 확인한 버전은 Kustomize 5.8.3과 kubectl 1.34에 든 Kustomize 5.7.1입니다.

이 페이지도 데이터 수신 API `ingest-api`(namespace `rag`, 포트 18083)를 개발·스테이징·운영에 배포하는 장면을 따라갑니다. Kustomize는 이런 상황에서 쓰입니다.

- **환경별 배포**: 공통 Deployment·Service·ConfigMap을 base에 두고 overlay에는 image tag, replicas, 설정값처럼 달라지는 것만 적습니다.
- **설정을 바꾸면 파드도 새로**: `configMapGenerator`가 ConfigMap 이름에 내용 해시를 붙여서, 설정을 바꾸면 `rollout restart` 없이 롤링 업데이트가 일어납니다.
- **남이 준 YAML 고치기**: 공개 chart나 벤더가 준 매니페스트를 포크하지 않고 패치만 덧댑니다.

쿠버네티스 매니페스트의 기본은 [쿠버네티스 기초](../kubernetes/kubernetes-basics.md)에, 템플릿으로 같은 문제를 푸는 방법은 [Helm](./helm.md)에 있습니다.

## 배경

`ingest-api` 매니페스트를 세 환경에 배포하려고 디렉터리를 복사해 `deploy/dev`, `deploy/staging`, `deploy/prod`를 만들었습니다. 세 벌은 image tag, replicas, ConfigMap의 `API_TIMEOUT`과 `AGENT_API` 정도만 다르고 나머지는 같습니다. 그림 위쪽이 이 상태입니다.

<KustomizeBaseOverlay />

복사본은 시간이 지나면 어긋납니다. `API_TIMEOUT`을 1200초에서 1800초로 늘리면서 개발·스테이징만 고치고 운영을 빠뜨리거나, readinessProbe 경로를 한 곳만 바꾸는 식입니다. 세 파일을 `diff`로 비교하면 원래 달라야 하는 줄과 실수로 달라진 줄이 섞여 나와서 무엇이 실수인지 바로 알 수 없습니다.

[Helm](./helm.md)은 이 문제를 템플릿으로 풉니다. 달라질 자리를 `{{ .Values.replicaCount }}`처럼 빈칸으로 뚫어 두고 values 파일로 채웁니다. 대신 매니페스트가 더는 평범한 YAML이 아니어서 `kubectl apply -f`로 바로 적용할 수 없고, 빈칸으로 열어 두지 않은 필드는 values로 바꿀 수 없습니다. 운영에서만 `tolerations`를 넣고 싶은데 템플릿에 그 자리가 없으면 템플릿부터 고쳐야 합니다.

Kustomize는 그림 아래쪽처럼 접근합니다. base에는 지금까지 쓰던 YAML을 그대로 두고, overlay에는 "운영에서는 replicas를 3으로, tag를 이것으로" 같은 차이만 적습니다. base를 고치면 세 환경에 함께 반영되고, overlay 파일을 열면 그 환경이 base와 어떻게 다른지가 전부 보입니다. 빈칸을 미리 뚫어 둘 필요가 없어서 어느 필드든 overlay에서 덧댈 수 있습니다.

## kustomization.yaml과 build

Kustomize의 단위는 `kustomization.yaml` 파일이 있는 디렉터리입니다. 이 파일에 어떤 YAML을 읽고 어떤 변환을 할지 적습니다. base는 이렇습니다.

```text
deploy/ingest-api/
  base/
    kustomization.yaml
    deployment.yaml      # 지금까지 쓰던 매니페스트 그대로 (namespace만 뺌)
    service.yaml
    config.xml           # ConfigMap에 넣을 파일
  overlays/
    dev/kustomization.yaml
    staging/kustomization.yaml
    prod/
      kustomization.yaml
      resources-patch.yaml
```

```yaml
# base/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - deployment.yaml
  - service.yaml
configMapGenerator:
  - name: ingest-api-config
    literals:
      - API_PORT=18083
      - API_TIMEOUT=1200
      - AGENT_API=http://agent-api:18081/agent/v2/api/ingest
      - BASE_DUMP_PATH=/usr/src/data/dump/v2
    files:
      - config.xml
```

`resources`는 읽어 들일 YAML 파일이나 다른 kustomization 디렉터리 목록입니다. `configMapGenerator`는 ConfigMap 매니페스트를 직접 쓰는 대신 키-값과 파일로 ConfigMap을 만들어 줍니다. 이 부분은 뒤에서 자세히 봅니다.

결과를 만드는 일을 build라고 합니다. Kustomize는 이 디렉터리를 읽어 변환을 모두 적용한 YAML을 표준 출력으로 내보내고 클러스터에는 아무것도 하지 않습니다.

```bash
kubectl kustomize deploy/ingest-api/overlays/prod      # 결과 YAML만 출력 (kustomize build와 같음)
kubectl apply -k deploy/ingest-api/overlays/prod       # build 결과를 바로 apply
kubectl diff -k deploy/ingest-api/overlays/prod        # 클러스터와 차이
kubectl delete -k deploy/ingest-api/overlays/prod      # build 결과에 있는 오브젝트 삭제
```

`kubectl`에 든 Kustomize는 kubectl 버전에 묶여 있어서 독립 실행 파일 `kustomize`보다 조금 늦습니다. `kubectl version --client`가 둘을 함께 보여 줍니다. 이 페이지의 결과는 kubectl 1.34.1에 든 Kustomize 5.7.1로 직접 build해 확인한 것입니다.

## base와 overlay

overlay는 base를 `resources`로 불러온 다음 변환을 더한 kustomization입니다. base는 자기를 누가 쓰는지 모르고, 한 base를 여러 overlay가 나눠 씁니다. 운영 overlay를 봅니다.

```yaml
# overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: rag
resources:
  - ../../base
images:
  - name: registry.example.com/team/ingest-api
    newTag: "20261216.092613"
replicas:
  - name: ingest-api
    count: 3
configMapGenerator:
  - name: ingest-api-config
    behavior: merge                 # base의 ConfigMap에 키를 덮어씀
    literals:
      - API_TIMEOUT=1800
      - AGENT_API=http://agent-api.rag.svc:18081/agent/v2/api/ingest
patches:
  - path: resources-patch.yaml
```

이 파일 하나가 운영이 base와 다른 점의 전부입니다. 각 줄이 하는 일은 이렇습니다.

| 필드 | 하는 일 | 운영 overlay의 효과 |
| --- | --- | --- |
| `namespace` | 모든 오브젝트의 namespace를 정함 | 세 오브젝트 모두 `rag` |
| `images` | 이름이 일치하는 컨테이너 이미지의 tag·이름·digest를 바꿈 | `...ingest-api:latest` → `...ingest-api:20261216.092613` |
| `replicas` | 이름이 일치하는 Deployment 등의 replicas를 바꿈 | 1 → 3 |
| `configMapGenerator` + `behavior: merge` | base가 만든 ConfigMap에 키를 덮어씀 | `API_TIMEOUT` 1200 → 1800 |
| `patches` | 그 밖의 필드를 패치로 고침 | 리소스 요청·제한 추가 |

`images`는 base의 `image:` 값에서 이름 부분(`registry.example.com/team/ingest-api`)으로 컨테이너를 찾습니다. tag는 YAML이 숫자로 읽지 않도록 따옴표로 감쌉니다. 개발 overlay에는 방금 빌드한 이미지의 tag 하나만 적고 replicas는 base의 1을 그대로 씁니다. 스테이징 overlay에는 tag와 replicas 2를 적습니다.

배포 스크립트는 tag를 손으로 고치지 않고 명령으로 바꿉니다. `kustomize edit set image registry.example.com/team/ingest-api:20261217.101500`을 overlay 디렉터리에서 실행하면 `images` 항목을 고쳐 줍니다. 이 명령은 독립 실행 파일 `kustomize`에만 있습니다.

### namePrefix와 label: 바뀌는 것과 안 바뀌는 것

`namePrefix: dev-`를 적으면 모든 오브젝트 이름 앞에 `dev-`가 붙습니다. 한 클러스터의 다른 namespace에 개발용 사본을 하나 더 띄울 때 씁니다. Kustomize는 이름을 바꾸면서 그 이름을 가리키는 곳도 같이 고칩니다. 직접 build해 본 결과입니다.

```text
Deployment                ingest-api              → dev-ingest-api
ConfigMap                 ingest-api-config-…     → dev-ingest-api-config-…   (envFrom, volumes의 참조도 같이 바뀜)
Secret 참조 (secretRef)   ingest-api-auth         → ingest-api-auth           ← 그대로
PVC 참조 (claimName)      dump-storage            → dump-storage              ← 그대로
Service selector          app: ingest-api         → app: ingest-api           ← 그대로
```

Kustomize가 고치는 참조는 자기가 build한 오브젝트를 가리키는 것뿐입니다. Secret `ingest-api-auth`는 값 때문에 `kubectl create secret`으로 따로 만들었고 PVC도 base에 없으니 이름이 그대로입니다. 그 namespace에 같은 이름의 Secret과 PVC가 있어야 파드가 뜹니다. label도 바뀌지 않습니다. 같은 namespace에 `ingest-api`와 `dev-ingest-api`를 함께 띄우면 두 Service가 모두 `app: ingest-api` 파드를 고르므로 요청이 섞입니다. namespace를 나누거나 label도 같이 바꿔야 합니다.

모든 오브젝트에 label을 붙이는 필드는 `labels`입니다. 예전의 `commonLabels`는 Kustomize 5.0에서 deprecated되었는데, 이 필드는 label을 Deployment의 `selector`에도 넣습니다. 이미 배포된 Deployment의 selector는 바꿀 수 없는 필드라서 운영 중에 `commonLabels`를 추가하면 다음 apply가 "field is immutable" 오류로 실패합니다. `labels`는 기본으로 selector를 건드리지 않고, `includeSelectors: true`를 줄 때만 넣습니다.

## patches: 원하는 필드만 고치기

`images`나 `replicas`로 안 되는 필드는 패치로 고칩니다. 패치에는 두 형식이 있습니다.

<Term>strategic merge patch</Term>는 고칠 오브젝트와 같은 모양의 YAML 조각입니다. 바꾸고 싶은 필드만 적고, 어느 오브젝트인지는 `kind`와 `metadata.name`으로 정합니다.

```yaml
# overlays/prod/resources-patch.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ingest-api
spec:
  template:
    spec:
      containers:
        - name: ingest-api          # 이 이름의 컨테이너를 찾아 합침
          resources:
            requests: {cpu: 500m, memory: 1Gi}
            limits: {memory: 2Gi}
```

평범한 병합과 다른 점은 목록을 다루는 방식입니다. `containers`는 목록인데 쿠버네티스 API가 "`name`으로 항목을 맞춰 합친다"고 정해 두었습니다. 그래서 패치의 `- name: ingest-api` 항목은 base의 같은 이름 컨테이너에 `resources`만 더하고, `image`·`envFrom`·`volumeMounts`는 그대로 남습니다.

이 규칙 때문에 생기는 함정이 있습니다. 패치에서 컨테이너 이름을 `ingest-apii`로 잘못 적고 build하면 오류가 나지 않습니다. 이름이 맞는 항목이 없으니 `resources`만 있고 `image`가 없는 두 번째 컨테이너가 목록에 추가됩니다. 직접 build해 보면 `containers`에 `ingest-apii`와 `ingest-api` 두 항목이 나오고, apply하면 API 서버가 이미지가 없다고 거부합니다. 패치를 바꾼 뒤에는 `kubectl kustomize`로 결과를 한 번 보는 습관이 필요합니다.

<Term>JSON Patch</Term>(RFC 6902)는 경로와 동작을 적는 형식입니다. 특정 위치의 값 하나를 바꾸거나 지울 때 씁니다.

```yaml
patches:
  - target: {kind: Deployment, name: ingest-api}
    patch: |-
      - op: replace
        path: /spec/template/spec/containers/0/readinessProbe/periodSeconds
        value: 5
      - op: remove
        path: /spec/template/spec/containers/0/livenessProbe
```

`op`는 `add`, `remove`, `replace`, `move`, `copy`, `test` 중 하나입니다. 경로의 `containers/0`처럼 목록을 번호로 가리키는 점이 약점입니다. 누가 base에 사이드카 컨테이너를 맨 앞에 추가하면 0번이 다른 컨테이너가 되어 엉뚱한 곳을 고치거나, 위 이름 오타 예처럼 앞에 항목이 끼어들면 "doc is missing path" 오류로 build가 멈춥니다. 두 형식 중 고르는 기준은 이렇습니다.

| 하고 싶은 일 | 형식 |
| --- | --- |
| 필드 몇 개를 더하거나 바꿈 (resources, tolerations, env 추가) | strategic merge |
| 필드 하나를 지움 | JSON Patch `remove` (strategic merge는 `$patch: delete` 같은 지시어가 필요) |
| 이름으로 맞출 수 없는 목록의 특정 항목 | JSON Patch |
| CRD처럼 병합 규칙이 정해지지 않은 오브젝트 | JSON Patch (strategic merge는 목록을 통째로 바꿈) |

예전의 `patchesStrategicMerge`, `patchesJson6902` 필드는 Kustomize 5.0부터 deprecated이고 둘 다 `patches` 하나로 씁니다. `kustomize edit fix`가 옛 필드를 새 형식으로 바꿔 줍니다.

## configMapGenerator와 해시 이름

[설정과 비밀값](../kubernetes/configmap-secret.md)에서 ConfigMap 값만 바꾸면 Deployment의 파드 템플릿이 그대로라 새 파드가 뜨지 않고, 그래서 `kubectl rollout restart`를 따로 해야 한다고 했습니다. `configMapGenerator`는 이 문제를 이름으로 풉니다.

<KustomizeHashRollout />

그림 위쪽은 ConfigMap을 매니페스트로 직접 쓸 때입니다. `API_TIMEOUT`을 1200에서 1800으로 바꿔도 이름은 `ingest-api-config` 그대로입니다. Deployment는 이 이름을 가리킬 뿐이어서 파드 템플릿에 바뀐 글자가 없고, 롤링 업데이트가 일어나지 않습니다.

그림 아래쪽이 `configMapGenerator`입니다. Kustomize는 ConfigMap 내용으로 해시를 계산해 이름 끝에 붙이고, 이 ConfigMap을 가리키는 `envFrom`과 `volumes`의 이름도 같이 바꿉니다. 직접 build해서 나온 이름입니다.

```text
API_TIMEOUT=1200    ConfigMap 이름  ingest-api-config-d8t8mk2tm4
API_TIMEOUT=1800    ConfigMap 이름  ingest-api-config-bc46tggb2g

Deployment 파드 템플릿 안에서 바뀌는 곳
  envFrom[0].configMapRef.name:   ingest-api-config-d8t8mk2tm4 → ingest-api-config-bc46tggb2g
  volumes[1].configMap.name:      ingest-api-config-d8t8mk2tm4 → ingest-api-config-bc46tggb2g
```

순서대로 따라가면 이렇습니다.

1. 값 하나가 바뀌면 해시가 바뀌고, 그래서 ConfigMap 이름이 바뀝니다.
2. 이름을 가리키는 파드 템플릿의 두 줄이 바뀝니다.
3. Deployment는 파드 템플릿이 바뀌었으니 새 ReplicaSet을 만들고 롤링 업데이트를 합니다.
4. 새 파드는 새 ConfigMap `…bc46tggb2g`를 읽고 `API_TIMEOUT=1800`으로 시작합니다. subPath로 붙인 `config.xml`도 새 파일입니다.

apply 결과에는 새 ConfigMap이 created로 나오고 옛 ConfigMap은 지워지지 않고 남습니다. 이것이 오히려 쓸모가 있습니다. 새 설정이 문제를 일으켜 `kubectl rollout undo deployment/ingest-api`를 하면 옛 ReplicaSet이 옛 이름 `…d8t8mk2tm4`를 가리키고, 그 ConfigMap이 아직 있으니 설정까지 함께 되돌아갑니다. 이름이 고정된 ConfigMap이었다면 이미지는 되돌아가도 설정은 새 값으로 남습니다. 대신 배포할 때마다 옛 ConfigMap이 쌓이므로 [Argo CD](./argocd.md)의 prune 같은 방식으로 정리합니다.

해시를 붙이지 않으려면 `generatorOptions: {disableNameSuffixHash: true}`를 씁니다. 다른 팀의 앱이 이 ConfigMap을 이름으로 직접 찾는다면 고정 이름이 필요할 수 있지만, 그러면 위의 자동 롤링도 사라집니다.

`secretGenerator`도 같은 방식으로 Secret을 만듭니다. 다만 `literals`나 `files`에 비밀값을 적은 파일을 저장소에 커밋하면 Secret을 매니페스트로 커밋하는 것과 같은 문제가 생깁니다. 예제처럼 계정 Secret은 클러스터에서 따로 만들거나 [비밀값 관리](./secrets-management.md)의 도구를 씁니다.

## components: 골라 붙이는 묶음

overlay가 여럿이 되면 "개발과 스테이징에만 디버그 로그를 켠다"처럼 일부 환경에만 같은 변경을 넣고 싶어집니다. base에 넣으면 운영까지 바뀌고, 두 overlay에 복사하면 다시 복사본 문제로 돌아갑니다. <Term>Kustomize component</Term>는 이럴 때 쓰는 재사용 묶음입니다.

```yaml
# components/debug-log/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1alpha1
kind: Component
configMapGenerator:
  - name: ingest-api-config
    behavior: merge
    literals:
      - LOG_LEVEL=DEBUG
```

```yaml
# overlays/dev/kustomization.yaml (일부)
resources:
  - ../../base
components:
  - ../../components/debug-log
```

component는 `kind: Component`이고 apiVersion이 `v1alpha1`입니다. overlay와 달리 혼자 build되지 않고 불러온 쪽의 결과에 변환을 더합니다. 위 개발 overlay를 build하면 ConfigMap에 `LOG_LEVEL: DEBUG`가 더해지고 해시도 새로 계산됩니다. 운영 overlay는 이 component를 부르지 않으니 영향이 없습니다. 인증 사이드카, 추가 볼륨, 모니터링 annotation처럼 켜고 끄는 기능 단위로 component를 만들어 두면 overlay는 component 목록과 환경 값만 남습니다.

## Helm과 비교하고 함께 쓰기

두 도구는 같은 문제를 반대 방향에서 풉니다.

| | Helm | Kustomize |
| --- | --- | --- |
| 방식 | 템플릿에 빈칸을 뚫고 values로 채움 | 평범한 YAML에 패치를 덧댐 |
| 원본 | Go template이 섞인 YAML | 그대로 apply할 수 있는 YAML |
| 바꿀 수 있는 곳 | chart가 values로 열어 둔 곳만 | 어느 필드든 |
| 배포 기록과 되돌리기 | release·revision, `helm rollback` | 없음. git 기록과 `kubectl rollout undo` |
| 설정 변경 시 롤링 | `checksum/config` annotation 직접 작성 | `configMapGenerator`가 이름 해시로 자동 |
| 배포 대상 | 우리 앱, 남에게 나눠 줄 패키지 | 우리 앱의 환경별 차이 |
| 설치 | 별도 CLI | `kubectl` 내장 |

실무에서는 둘을 같이 쓰는 일이 흔합니다. 공개 chart는 Helm으로 받고 chart가 열어 두지 않은 필드는 Kustomize로 덧대는 식입니다. Kustomize의 `helmCharts` 필드는 build 중에 Helm을 불러 chart를 렌더링하고 그 결과에 패치를 적용합니다.

```yaml
# monitoring/overlays/prod/kustomization.yaml
helmCharts:
  - name: kube-prometheus-stack
    repo: oci://ghcr.io/prometheus-community/charts
    version: <고정한 버전>
    releaseName: monitoring
    namespace: monitoring
    valuesFile: values-prod.yaml
patches:
  - path: prometheus-tolerations.yaml     # chart values에 없는 필드를 패치로
```

이 기능은 `kustomize build --enable-helm`처럼 플래그를 켜야 동작하고, 기계에 `helm` 실행 파일이 있어야 합니다. 내부적으로 `helm template`을 쓰므로 Helm release 기록은 남지 않고 Helm hook도 일반 오브젝트로 나옵니다. `kubectl kustomize`에도 `--enable-helm` 플래그가 있습니다.

[Argo CD](./argocd.md)는 Git 디렉터리에 `kustomization.yaml`이 있으면 Kustomize 앱으로 알아보고 build 결과를 클러스터에 맞춥니다. `helmCharts`를 쓰려면 Argo CD 설정 ConfigMap `argocd-cm`의 `kustomize.buildOptions`에 `--enable-helm`을 넣습니다. Argo CD Application에서도 `spec.source.kustomize`로 `images`, `replicas`, `namePrefix`, `patches`, `components`를 덮어쓸 수 있어서, CI가 새 이미지 tag를 Git의 overlay에 커밋하고 Argo CD가 그것을 반영하는 흐름을 자주 씁니다.

## 시험에서는

2026년 12월 기준 CNCF 커리큘럼(v1.37)에서 CKAD의 "Application Deployment"(20%)에 Kustomize가 따로 한 줄로 들어 있고, CKA의 "Cluster Architecture, Installation and Configuration"(25%)에도 "Helm과 Kustomize로 클러스터 구성 요소 설치하기"가 있습니다. 시험 환경에 독립 실행 파일 `kustomize`가 있다고 기대하지 말고 `kubectl`의 `-k`와 `kubectl kustomize`로 풉니다.

```bash
kubectl kustomize /opt/app/overlays/prod                 # 결과 먼저 확인
kubectl kustomize /opt/app/overlays/prod > /opt/out.yaml # "결과를 파일로 저장하라"
kubectl apply -k /opt/app/overlays/prod
kubectl get -k /opt/app/overlays/prod                    # build 결과에 든 오브젝트 상태
kubectl explain deployment.spec.template.spec.containers.resources   # 패치 필드 이름 확인
```

자주 틀리는 지점은 이렇습니다.

- **`-k`에 파일을 줌**: `-k`는 `kustomization.yaml`이 있는 디렉터리를 받습니다. `kubectl apply -k overlays/prod/kustomization.yaml`은 실패합니다.
- **`-f`로 apply**: `kubectl apply -f overlays/prod`는 디렉터리의 YAML을 그대로 적용하려 해서 `kustomization.yaml`을 오브젝트로 읽다가 오류가 나거나, 패치 파일만 덩그러니 적용합니다.
- **resources 경로**: overlay에서 base는 `../../base`처럼 overlay 디렉터리 기준 상대 경로입니다.
- **패치 이름 불일치**: strategic merge 패치의 `metadata.name`과 컨테이너 `name`이 base와 같아야 합니다. 다르면 오류 없이 엉뚱한 결과가 나올 수 있으니 apply 전에 `kubectl kustomize`로 봅니다.
- **namespace 필드**: overlay의 `namespace:`가 base의 모든 오브젝트 namespace를 덮어씁니다. 문제에서 정한 namespace와 맞는지 확인합니다.

시험 범위 전체는 [CKA·CKAD 범위 지도](../certification/cka-ckad.md)에, kubectl을 빠르게 쓰는 요령은 [kubectl 실전](../certification/kubectl-fluency.md)에 있습니다.

## 정리

1. 공통 YAML은 base, 환경 차이는 overlay
   - overlay는 base를 `resources`로 부르고 `namespace`, `images`, `replicas`, `configMapGenerator`, `patches`로 차이만 적음
   - 결과는 `kubectl kustomize`로 보고 `kubectl apply -k`로 적용
2. 패치 두 형식
   - strategic merge는 같은 모양의 조각을 합치고 `containers`는 `name`으로 맞춤. 이름이 틀리면 항목이 추가됨
   - JSON Patch는 경로로 정확히 고치지만 목록 번호가 바뀌면 깨짐
3. configMapGenerator의 해시 이름
   - 내용이 바뀌면 이름이 바뀌고, 참조하는 파드 템플릿이 바뀌어 롤링 업데이트가 일어남. `rollout restart`가 필요 없음
   - 옛 ConfigMap이 남아 `rollout undo`로 설정까지 되돌아감. 대신 정리가 필요
4. 이름과 label
   - `namePrefix`는 Kustomize가 build한 오브젝트 참조만 고침. 밖에서 만든 Secret·PVC 이름과 label은 그대로
   - `commonLabels`는 selector까지 바꿔 운영 중 추가하면 실패. `labels`를 씀
5. Helm과의 관계
   - 템플릿과 release 기록은 Helm, 어느 필드든 덧대는 일은 Kustomize. `helmCharts`와 Argo CD로 함께 씀

## 퀴즈

<Quiz items={[
  {ask: 'ingest-api의 설정을 configMapGenerator로 만들고 envFrom으로 넣습니다. overlay에서 API_TIMEOUT을 1200에서 1800으로 바꿔 kubectl apply -k를 했습니다. 다음 중 맞는 것은?', opts: ['ConfigMap 내용만 바뀌므로 kubectl rollout restart를 해야 새 값이 들어간다', 'ConfigMap 이름의 해시가 바뀌고 파드 템플릿의 참조도 바뀌어 롤링 업데이트가 저절로 일어난다', '해시가 바뀌어 옛 ConfigMap이 지워지고 기존 파드가 CreateContainerConfigError가 된다'], ans: 1, why: 'configMapGenerator는 내용으로 계산한 해시를 이름에 붙이고, 그 이름을 가리키는 envFrom과 volumes도 함께 바꿉니다. 파드 템플릿이 바뀌었으니 Deployment가 새 ReplicaSet으로 롤링 업데이트를 합니다. 옛 ConfigMap은 apply로 지워지지 않고 남아서 옛 파드와 rollout undo가 계속 쓸 수 있습니다.'},
  {ask: '운영 overlay의 strategic merge 패치에 containers: [{name: ingest-apii, resources: ...}]라고 이름을 잘못 적었습니다. kubectl kustomize 결과는 어떻게 됩니까?', opts: ['이름이 없어 build가 오류로 멈춘다', 'ingest-api 컨테이너에 resources가 정상으로 들어간다', 'containers에 image 없이 resources만 있는 두 번째 컨테이너가 추가된다'], ans: 2, why: 'containers 목록은 name으로 항목을 맞춰 합칩니다. 맞는 항목이 없으면 새 항목으로 추가하므로 build는 성공하고 image 없는 컨테이너가 하나 더 생깁니다. apply 단계에서 API 서버가 이미지가 없다고 거부합니다. 그래서 패치 뒤에는 결과를 눈으로 확인합니다.'},
  {ask: '개발 overlay에 namePrefix: dev- 를 넣었습니다. base에는 Deployment, Service, configMapGenerator가 있고 Secret ingest-api-auth와 PVC dump-storage는 클러스터에서 따로 만들었습니다. build 결과에서 이름이 바뀌지 않는 것은?', opts: ['Deployment 이름과 Service 이름', 'envFrom의 ConfigMap 참조', 'secretRef의 ingest-api-auth와 claimName의 dump-storage'], ans: 2, why: 'namePrefix는 Kustomize가 build한 오브젝트의 이름과, 그 오브젝트를 가리키는 참조만 바꿉니다. Secret과 PVC는 build 대상이 아니라서 참조도 그대로입니다. 그 namespace에 같은 이름의 Secret과 PVC가 있어야 파드가 뜹니다.'},
]} />

## 영상으로 보기

- [Simplify Kubernetes YAML with Kustomize](https://www.youtube.com/watch?v=5gsHYdiD6v8): That DevOps Guy, 약 21분, 영어

<details>
<summary>더 깊이: build 순서, strategic merge의 목록 규칙, replacements, 참고한 공식 문서</summary>

**build가 변환을 적용하는 순서.** Kustomize는 `resources`를 읽고 generator(`configMapGenerator`, `secretGenerator`)로 오브젝트를 만든 뒤 변환(namespace, 이름 접두사·접미사, labels, images, replicas, patches)을 적용하고, 마지막에 이름이 바뀐 오브젝트를 가리키는 참조를 고칩니다. overlay가 base를 부르면 base의 build 결과가 overlay의 입력이 됩니다. Kustomize는 오브젝트의 원래 이름도 기억하므로, base에 `namePrefix: x-`가 있어 이름이 `x-ingest-api`가 되었어도 overlay 패치는 `name: ingest-api`로 대상을 찾습니다. 직접 build해서 확인한 동작입니다. 생성된 ConfigMap의 해시는 맨 마지막 내용으로 계산되므로 component나 overlay에서 키를 merge하면 해시도 다시 계산됩니다. 이 페이지에서 해시가 namespace와 상관없다는 점도 확인했습니다. namespace가 없는 base와 `namespace: rag`인 overlay에서 `API_TIMEOUT=1200`의 이름은 둘 다 `ingest-api-config-d8t8mk2tm4`였습니다.

**strategic merge의 목록 규칙.** 쿠버네티스 API 타입마다 목록 필드에 병합 키가 정해져 있습니다. `containers`, `env`, `volumes`, `volumeMounts`(mountPath)는 키로 항목을 맞춰 합치고, `args`나 `command` 같은 문자열 목록은 통째로 바뀝니다. 예를 들어 패치에 `args: ["--workers", "4"]`를 적으면 base의 args는 모두 사라지고 이 두 개만 남습니다. 항목을 지우려면 `$patch: delete`를, 목록 전체를 바꾸려면 `$patch: replace`를 씁니다. CRD는 이런 정보가 없어서 strategic merge가 목록을 통째로 바꾸므로 JSON Patch를 쓰는 편이 예측하기 쉽습니다.

**replacements.** 한 오브젝트의 필드 값을 다른 오브젝트의 필드로 복사합니다. 예전 `vars`를 대신합니다. Service 이름을 ConfigMap의 `AGENT_API` 주소 안에 넣는 식으로 쓸 수 있지만, 많이 쓰면 overlay를 읽는 사람이 값의 출처를 따라가기 어려워지므로 꼭 필요할 때만 씁니다. Kustomize 5.8부터는 ConfigMap 값 안에 든 JSON·YAML 문자열의 필드도 대상으로 삼을 수 있습니다.

**원격 base.** `resources`에 Git 주소(`https://github.com/org/repo//deploy/base?ref=v1.2.0`)를 적어 다른 저장소의 base를 쓸 수 있습니다. `ref`를 빼면 기본 브랜치를 따라가므로 운영에서는 tag나 커밋으로 고정합니다.

**apply와 지워진 오브젝트.** `kubectl apply -k`는 build 결과에 있는 것만 만들거나 고칩니다. overlay에서 오브젝트를 뺐다고 클러스터에서 지워지지는 않습니다. 해시가 붙은 옛 ConfigMap이 쌓이는 것도 같은 이유입니다. `kubectl apply --prune`은 label이나 ApplySet으로 지울 대상을 고르는 기능인데, 2026년 12월 기준 kubectl 문서에서 여전히 alpha로 표시되어 있어 운영에서는 Argo CD 같은 도구의 prune을 더 많이 씁니다.

**버전 표기.** Kustomize 독립 실행 파일의 최신은 2026년 10월에 나온 5.8.3입니다. Kustomization API의 정식 버전 `kustomize.config.k8s.io/v1`은 아직 나오지 않아 `v1beta1`을 씁니다. deprecated된 필드(`commonLabels`, `patchesStrategicMerge`, `patchesJson6902`, `vars`, `bases`)는 `v1beta1`에서는 계속 동작하지만 경고를 냅니다.

참고한 공식 문서

- Kustomize로 쿠버네티스 오브젝트 관리하기: https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/
- kustomization 필드 참조(commonLabels deprecated, patches, images, replicas): https://kubectl.docs.kubernetes.io/references/kustomize/kustomization/
- commonLabels: https://kubectl.docs.kubernetes.io/references/kustomize/kustomization/commonlabels/
- helmCharts: https://kubectl.docs.kubernetes.io/references/kustomize/kustomization/helmcharts/
- components: https://kubectl.docs.kubernetes.io/guides/config_management/components/
- Kustomize 릴리스(5.0.0 deprecated 목록, 5.8.x): https://github.com/kubernetes-sigs/kustomize/releases
- strategic merge patch: https://kubernetes.io/docs/tasks/manage-kubernetes-objects/update-api-object-kubectl-patch/
- JSON Patch(RFC 6902): https://datatracker.ietf.org/doc/html/rfc6902
- Argo CD의 Kustomize 처리: https://argo-cd.readthedocs.io/en/stable/user-guide/kustomize/
- CKA·CKAD 커리큘럼(v1.37): https://github.com/cncf/curriculum

</details>
