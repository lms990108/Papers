---
title: API 버전과 CRD (API versions, CRD)
sidebar_position: 8
sidebar_custom_props:
  short: API 버전·CRD
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ApiAndCrdRemovedVersion from '@site/src/components/viz/infra/workloads/ApiAndCrdRemovedVersion';
import ApiAndCrdOperatorFlow from '@site/src/components/viz/infra/workloads/ApiAndCrdOperatorFlow';
import Term from '@site/src/components/Term';

매니페스트 첫 줄의 `apiVersion`은 그 객체가 쿠버네티스 API의 어느 묶음, 어느 판에 속하는지를 적은 값입니다. 이 값은 클러스터를 업그레이드하면 더 이상 받아 주지 않게 될 수 있고, 반대로 Argo CD나 cert-manager 같은 도구를 설치하면 전에 없던 `apiVersion`과 `kind`가 새로 생깁니다. 이 페이지는 앞의 것(API 그룹, 버전, deprecation)과 뒤의 것(<Term>CRD</Term>, Operator)을 함께 다룹니다. 예제에서는 `rag` namespace의 밤마다 재색인하는 CronJob `reindex`와, 벡터 DB `vector-db`의 색인을 관리하는 커스텀 리소스가 여기에 해당합니다. 2026년 12월 기준(쿠버네티스 v1.37)으로 정리했습니다.

배포와 운영 일을 하다 보면 이런 상황에서 쓰입니다.

- **클러스터 업그레이드 전 점검**: 몇 년 전에 쓴 매니페스트나 Helm chart에 이제 없는 `apiVersion`이 있는지 찾습니다.
- **처음 보는 kind 확인**: `kubectl get applications`가 무엇인지, 어떤 필드를 쓰는지 `api-resources`와 `explain`으로 알아냅니다.
- **도구 설치와 삭제**: 생태계 도구는 CRD와 컨트롤러로 설치됩니다. CRD를 지우면 그 종류의 객체가 모두 사라진다는 것을 알고 다룹니다.
- **CKA·CKAD 시험**: 두 시험 모두 API deprecation과 CRD·Operator가 범위에 있습니다.

## 문제점

클러스터를 v1.24에서 v1.25로 올린 다음 날, 재색인 CronJob의 schedule을 바꾸려고 몇 년 전에 써 둔 `reindex.yaml`을 apply했더니 이런 오류가 납니다.

```text
$ kubectl apply -f reindex.yaml
error: resource mapping not found for name: "reindex" namespace: "rag" from "reindex.yaml":
no matches for kind "CronJob" in version "batch/v1beta1"
ensure CRDs are installed first
```

파일 첫 줄은 `apiVersion: batch/v1beta1`입니다. 어제까지 잘 되던 파일인데 클러스터가 이 버전을 더 이상 받지 않습니다. 아래 그림이 그 사이에 일어난 일입니다.

<ApiAndCrdRemovedVersion />

CronJob은 v1.21에 `batch/v1`으로 정식(GA)이 되었고, 같은 때 옛 `batch/v1beta1`에 "곧 없어진다"는 deprecation 표시가 붙었습니다. 그 뒤 네 번의 릴리스 동안 `batch/v1beta1`로 요청하면 kubectl이 경고를 찍었지만 경고만 나고 동작은 했으니 아무도 파일을 고치지 않았습니다. 그리고 v1.25에서 `batch/v1beta1`이 제거되었습니다.

여기서 헷갈리기 쉬운 점이 하나 있습니다. 클러스터에 이미 있던 `reindex` CronJob은 사라지지 않았고 밤마다 잘 돌고 있습니다. API 서버는 객체를 저장된 형식에서 요청받은 버전으로 바꿔 내주는데, 제거된 것은 `batch/v1beta1`이라는 **창구**이지 객체가 아니기 때문입니다. 깨진 것은 그 창구로 말을 거는 쪽, 즉 옛 매니페스트 파일, 옛 Helm chart, 옛 클라이언트 라이브러리입니다. 그래서 이 문제는 업그레이드 당일이 아니라 누군가 그 파일을 다시 apply하는 날 드러납니다.

## API 그룹과 버전

쿠버네티스 API는 여러 <Term>API 그룹</Term>으로 나뉘고, 그룹마다 버전이 따로 있습니다. `apiVersion`은 `그룹/버전` 꼴이고 가장 오래된 핵심 그룹(core)만 그룹 이름 없이 버전만 씁니다.

| apiVersion | 그룹 | 예제에서 쓰는 kind | REST 경로 |
| --- | --- | --- | --- |
| `v1` | core(이름 없음) | Pod, Service, ConfigMap, Secret, PersistentVolumeClaim | `/api/v1` |
| `apps/v1` | apps | Deployment, StatefulSet, DaemonSet | `/apis/apps/v1` |
| `batch/v1` | batch | Job, CronJob | `/apis/batch/v1` |
| `networking.k8s.io/v1` | networking.k8s.io | Ingress, NetworkPolicy | `/apis/networking.k8s.io/v1` |
| `autoscaling/v2` | autoscaling | HorizontalPodAutoscaler | `/apis/autoscaling/v2` |

kubectl은 YAML을 이 경로로 보냅니다. 예를 들어 `rag` namespace의 Deployment 목록은 `GET /apis/apps/v1/namespaces/rag/deployments`입니다. 이 경로가 없으면 앞의 "no matches for kind" 오류가 납니다.

### alpha, beta, GA

버전 이름은 그 API가 얼마나 굳었는지를 말합니다.

| 단계 | 이름 예 | 기본으로 켜져 있나 | 언제 없어질 수 있나 |
| --- | --- | --- | --- |
| alpha | `v1alpha1` | 꺼져 있음 | 예고 없이 아무 릴리스에서나 |
| beta | `v1beta1`, `v2beta2` | 꺼져 있음(v1.22 전에 생긴 beta는 켜져 있었음) | deprecation 뒤 9개월 또는 3개 릴리스 중 긴 쪽이 지나면 |
| GA(stable) | `v1`, `v2` | 켜져 있음 | 메이저 버전(현재 1) 안에서는 없어지지 않음 |

예전에는 beta API가 기본으로 켜져 있어서 많은 사람이 운영에서 `v1beta1`을 그대로 썼고 그것이 위의 CronJob 사례처럼 줄줄이 깨졌습니다. 지금은 새 beta API가 기본으로 꺼져 있으니 운영 매니페스트에서는 GA 버전을 쓰는 것이 기본입니다. 단, 쿠버네티스 자체 API가 아니라 Argo CD처럼 도구가 만든 API는 각 프로젝트가 정한 정책을 따릅니다.

## deprecation 정책과 제거된 API

쿠버네티스는 API를 바로 없애지 않고 먼저 <Term>deprecation</Term>(곧 없앤다는 예고)을 붙입니다. 정책의 핵심 숫자는 앞 표의 beta 줄입니다. 쿠버네티스 릴리스는 대략 4개월에 하나씩 나오므로, "3개 릴리스"는 약 12개월이라 보통 9개월보다 깁니다. CronJob으로 따라가 보면 이렇습니다.

1. v1.21(2021년 4월): `batch/v1` 등장, `batch/v1beta1`에 deprecation 표시
2. v1.22 ~ v1.24: `batch/v1beta1`으로 요청하면 경고만 나옴
3. v1.25(2022년 8월): `batch/v1beta1` 제거. deprecation에서 제거까지 4개 릴리스, 약 16개월

`kubectl`은 deprecated API를 쓰면 이렇게 알려 줍니다.

```text
Warning: batch/v1beta1 CronJob is deprecated in v1.21+, unavailable in v1.25+; use batch/v1 CronJob
```

이 경고를 CI 로그에서 놓치지 않는 것이 가장 싼 대비입니다. 공식 "Deprecated API Migration Guide"에 릴리스별로 제거된 API와 옮겨 갈 버전이 정리되어 있습니다. 2026년 12월 기준 이 목록의 가장 최근 제거는 v1.32(`flowcontrol.apiserver.k8s.io/v1beta3`)이고 자주 다루게 될 것은 v1.22와 v1.25에 몰려 있습니다.

| 제거된 릴리스 | 옛 apiVersion | 옮겨 갈 apiVersion |
| --- | --- | --- |
| v1.16 | `extensions/v1beta1` Deployment | `apps/v1` |
| v1.22 | `networking.k8s.io/v1beta1` Ingress | `networking.k8s.io/v1` (필드 모양도 바뀜) |
| v1.22 | `apiextensions.k8s.io/v1beta1` CRD | `apiextensions.k8s.io/v1` |
| v1.25 | `batch/v1beta1` CronJob | `batch/v1` |
| v1.25 | `policy/v1beta1` PodDisruptionBudget | `policy/v1` |
| v1.26 | `autoscaling/v2beta2` HPA | `autoscaling/v2` |

`apiVersion` 한 줄만 바꾸면 되는 경우도 있지만 아닌 경우도 있습니다. Ingress는 v1에서 `serviceName`, `servicePort`가 `service.name`, `service.port.number`로 바뀌었고, HPA v2는 `targetAverageUtilization` 대신 `target.type: Utilization`과 `target.averageUtilization`을 씁니다. 바꾼 뒤에는 꼭 `--dry-run=server`로 API 서버에 검사를 받아 봅니다.

### 찾는 명령

| 명령 | 알려 주는 것 |
| --- | --- |
| `kubectl api-versions` | 이 클러스터가 지금 받는 `그룹/버전` 목록 |
| `kubectl api-resources` | kind마다 이름, 줄임말, apiVersion, namespace 단위인지 |
| `kubectl explain <kind>` | 그 kind의 그룹·버전과 필드 설명 |
| `kubectl convert` (플러그인) | 파일을 다른 apiVersion으로 바꿔 출력 |

```bash
kubectl api-versions | grep batch
# batch/v1                          ← v1beta1이 없다

kubectl api-resources --api-group=batch
# NAME       SHORTNAMES   APIVERSION   NAMESPACED   KIND
# cronjobs   cj           batch/v1     true         CronJob
# jobs                    batch/v1     true         Job

kubectl explain cronjob | head -4
# GROUP:      batch
# KIND:       CronJob
# VERSION:    v1

kubectl api-resources | grep -i deploy          # 이름 일부로 찾기
kubectl api-resources --namespaced=false        # namespace에 속하지 않는 것들 (Node, PV, CRD …)
```

`kubectl convert`는 kubectl에 기본으로 들어 있지 않은 별도 플러그인(`kubectl-convert`)입니다. 설치했다면 이렇게 씁니다.

```bash
kubectl convert -f reindex.yaml --output-version batch/v1 > reindex-v1.yaml
```

공식 문서는 이 변환이 "이상적이지 않은 기본값"을 넣을 수 있다고 적고 있으니, 결과를 눈으로 확인하고 apply합니다.

클러스터 쪽에서 누가 deprecated API를 부르는지는 API 서버 메트릭 `apiserver_requested_deprecated_apis`와 감사 로그로 찾습니다. 업그레이드 전에 이 메트릭에 값이 남아 있으면 어떤 클라이언트가 옛 창구를 쓰고 있다는 뜻입니다.

## CRD: API에 새 종류 더하기

지금까지는 쿠버네티스에 들어 있는 kind를 다뤘습니다. <Term>커스텀 리소스</Term>는 사용자가 새로 정의한 kind이고, 그 정의를 API 서버에 등록하는 객체가 CRD(CustomResourceDefinition)입니다. CRD를 하나 apply하면 API 서버에 새 REST 경로가 생기고, 그 뒤로는 Deployment처럼 `kubectl get`, `apply`, `delete`, RBAC, `explain`이 모두 그대로 됩니다.

예제 시스템에서 벡터 DB `vector-db`(StatefulSet)의 컬렉션을 손으로 만들고, 재색인 CronJob도 컬렉션마다 따로 써 왔다고 합시다. 컬렉션 하나를 "이 이름, 이 차원, 이 재색인 주기"로 적어 두면 나머지가 알아서 맞춰지게 하고 싶습니다. 그 "적어 두는 칸"을 CRD로 만듭니다.

```yaml
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: vectorindexes.rag.example.com     # <plural>.<group> 이어야 한다
spec:
  group: rag.example.com
  scope: Namespaced
  names:
    plural: vectorindexes
    singular: vectorindex
    kind: VectorIndex
    shortNames: [vi]
  versions:
    - name: v1alpha1
      served: true          # 이 버전으로 요청을 받는다
      storage: true         # etcd에는 이 버전 모양으로 저장한다 (딱 하나만 true)
      subresources:
        status: {}          # status는 컨트롤러만 따로 고치게
      additionalPrinterColumns:
        - {name: Dim, type: integer, jsonPath: .spec.dimension}
        - {name: Phase, type: string, jsonPath: .status.phase}
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              required: [collection, dimension]
              properties:
                collection: {type: string}
                dimension: {type: integer, minimum: 1, maximum: 4096}
                reindexSchedule: {type: string, default: "0 2 * * *"}
              x-kubernetes-validations:
                - rule: "self.collection.matches('^[a-z][a-z0-9-]*$')"
                  message: "collection은 소문자, 숫자, -만 쓴다"
            status:
              type: object
              properties:
                phase: {type: string}
                documentCount: {type: integer}
```

중요한 부분은 세 군데입니다.

- **names와 scope**: `kubectl get vectorindexes`, `kubectl get vi`가 이 이름으로 됩니다. `Namespaced`라 `rag` 같은 namespace 안에 만듭니다.
- **schema**: `apiextensions.k8s.io/v1` CRD는 OpenAPI v3 스키마가 꼭 있어야 합니다. `dimension: "1024"`처럼 타입이 틀리거나 4096을 넘으면 API 서버가 저장을 거절합니다. `x-kubernetes-validations`는 CEL 식으로 조금 더 복잡한 규칙을 적는 칸입니다. 스키마에 없는 필드는 저장할 때 잘려 나갑니다(pruning).
- **versions**: 한 CRD가 여러 버전을 동시에 낼 수 있고, `storage: true`인 버전은 하나뿐입니다. 이것이 그 CRD의 <Term>storage version</Term>입니다.

이제 커스텀 리소스를 만들 수 있습니다.

```yaml
apiVersion: rag.example.com/v1alpha1
kind: VectorIndex
metadata: {name: docs, namespace: rag}
spec:
  collection: docs
  dimension: 1024
```

```bash
kubectl apply -f docs-index.yaml
kubectl -n rag get vi
# NAME   DIM    PHASE
# docs   1024
kubectl explain vectorindex.spec          # 스키마에서 읽은 필드 설명이 나온다
```

PHASE가 비어 있습니다. 그리고 `vector-db`에는 아무 일도 일어나지 않았습니다. CRD는 API 서버에 저장 칸을 만들 뿐이고 저장된 값을 읽어 실제로 무언가를 하는 프로그램은 따로 있어야 하기 때문입니다.

### CRD의 버전 올리기

`v1alpha1`을 쓰다가 필드를 정리해 `v1`을 내고 싶다고 합시다. `versions`에 `v1`을 더하고 두 버전 모두 `served: true`로 둡니다. 두 버전의 모양이 같으면 `conversion.strategy: None`(기본값)으로 충분합니다. API 서버가 `apiVersion` 값만 바꿔 내줍니다. 필드 이름이나 구조가 바뀌면 둘 사이를 변환하는 conversion webhook을 직접 띄워야 합니다.

옛 버전을 없앨 때는 순서가 있습니다. storage를 `v1`으로 옮긴 뒤, 이미 `v1alpha1` 모양으로 저장된 객체를 모두 새 모양으로 다시 써야 합니다. CRD의 `status.storedVersions`에 `v1alpha1`이 더 없을 때 비로소 `v1alpha1`을 `served: false`로 내리고 목록에서 지울 수 있습니다. 쿠버네티스 자체 API가 deprecation 기간을 두는 것과 같은 일을, CRD를 만든 쪽이 직접 해야 하는 셈입니다.

## 컨트롤러와 Operator 패턴

[쿠버네티스 기초](../kubernetes/kubernetes-basics.md)의 조정 루프를 떠올리면 됩니다. Deployment 컨트롤러는 Deployment 객체의 `spec`(원하는 상태)을 지켜보다가 실제 파드와 차이가 나면 메웁니다. 커스텀 리소스에도 같은 일을 하는 컨트롤러를 붙일 수 있고, 특정 앱의 운영 지식(설치, 설정, 백업, 업그레이드 순서)을 코드로 담은 그런 컨트롤러를 <Term>Operator</Term>라고 부릅니다. 아래 그림은 `VectorIndex`를 맡는 Operator가 도는 모습입니다.

<ApiAndCrdOperatorFlow />

그림의 번호를 따라가면 이렇습니다.

1. **CRD 등록**: `vectorindexes.rag.example.com`을 apply해 API 서버에 `VectorIndex`라는 kind가 생깁니다.
2. **원하는 상태 적기**: 사람이 `VectorIndex docs`(dimension 1024)를 apply합니다. 여기까지는 저장만 됩니다.
3. **알아채기**: Operator(`rag` namespace의 Deployment로 도는 파드)가 API 서버에서 `VectorIndex` 변경을 watch하다가 `docs`가 생긴 것을 봅니다.
4. **맞추기**: `vector-db`에 `docs` 컬렉션이 없으니 만들고, `reindex-docs` CronJob이 없으니 `spec.reindexSchedule`대로 만듭니다. CronJob에는 주인이 `VectorIndex docs`라는 ownerReference를 답니다.
5. **결과 적기**: `status.phase: Ready`, `documentCount`를 status에 씁니다. 이제 `kubectl get vi`의 PHASE 칸이 찹니다.

그 뒤로도 루프는 계속 돕니다. 누가 `reindex-docs` CronJob을 지우면 Operator가 다시 만들고, `reindexSchedule`을 바꾸면 CronJob을 고칩니다. `VectorIndex docs`를 지우면 ownerReference 덕분에 CronJob도 함께 지워집니다. 사람이 하던 "컬렉션 만들고, CronJob 쓰고, 빠진 것 없나 확인"이 Operator 코드로 옮겨 간 것입니다.

Operator를 직접 만드는 일은 보통 Go의 kubebuilder나 Operator SDK, Python의 kopf 같은 프레임워크로 합니다. 대개는 직접 만들기보다 남이 만든 Operator(데이터베이스, 메시지 큐, 인증서 등)를 설치해 씁니다.

## 생태계 도구가 CRD로 붙는 방식

쿠버네티스 생태계 도구 대부분은 "CRD 몇 개 + 그것을 맡는 컨트롤러 Deployment" 모양으로 설치됩니다. 설치하고 나면 그 도구를 쓰는 방법이 곧 커스텀 리소스를 쓰는 방법입니다.

| 도구 | 대표 커스텀 리소스 | 이 시스템에서 쓰면 |
| --- | --- | --- |
| [Argo CD](../ecosystem/argocd.md) | `Application` (`argoproj.io/v1alpha1`) | "git 저장소의 `deploy/rag` 경로를 `rag` namespace에 맞춰 둬라" |
| [cert-manager](../ecosystem/cert-manager.md) | `Certificate` (`cert-manager.io/v1`) | "ingest-api 도메인 인증서를 발급받아 Secret에 넣고 만료 전에 갱신해라" |
| [Argo Rollouts](../ecosystem/argo-rollouts.md) | `Rollout` (`argoproj.io/v1alpha1`) | "agent-api를 20%, 50%, 100% 단계로 배포해라" |

예를 들어 Argo CD의 `Application`은 이렇게 생겼습니다(2026년 12월 기준 Argo CD v3.6에서도 `v1alpha1`입니다).

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: {name: rag, namespace: argocd}
spec:
  project: default
  source: {repoURL: https://git.example.com/team/deploy.git, targetRevision: main, path: deploy/rag}
  destination: {server: https://kubernetes.default.svc, namespace: rag}
  syncPolicy: {automated: {prune: true, selfHeal: true}}
```

cert-manager의 `Certificate`도 같은 방식입니다.

```yaml
apiVersion: cert-manager.io/v1
kind: Certificate
metadata: {name: ingest-api-tls, namespace: rag}
spec:
  secretName: ingest-api-tls          # 발급된 인증서가 들어갈 Secret
  dnsNames: [ingest.example.com]
  issuerRef: {name: internal-ca, kind: ClusterIssuer}
```

이 구조를 알면 처음 보는 도구도 같은 순서로 파악할 수 있습니다.

```bash
kubectl get crd | grep cert-manager.io          # 이 도구가 더한 kind들
kubectl api-resources --api-group=cert-manager.io
kubectl explain certificate.spec                # 어떤 필드를 쓰는지
kubectl -n cert-manager get deploy              # 그 kind를 맡는 컨트롤러
```

다룰 때 조심할 점이 두 가지 있습니다.

- **CRD를 지우면 그 종류의 객체가 모두 지워집니다.** `kubectl delete crd certificates.cert-manager.io`를 하면 클러스터의 모든 `Certificate`가 함께 사라집니다. 도구를 지우거나 다시 설치할 때 CRD를 건드리는지 먼저 확인합니다.
- **CRD 버전 업그레이드는 따로 챙깁니다.** Helm은 chart의 `crds/` 폴더에 든 CRD를 처음 설치할 때만 넣고 업그레이드나 삭제는 하지 않습니다. 도구를 새 버전으로 올릴 때 CRD를 별도 단계로 올리라는 안내가 붙는 이유입니다. → [Helm](../ecosystem/helm.md)

## admission webhook (짧게)

CRD가 API에 새 **종류**를 더한다면, <Term>admission webhook</Term>은 API에 들어오는 **요청**을 저장 직전에 고치거나 거절하는 확장입니다. 요청은 인증 → 인가(RBAC) → mutating admission(고치기) → 스키마 검사 → validating admission(허락 여부) → etcd 저장 순서로 지나갑니다. 웹훅은 이 중 admission 단계에서 API 서버가 HTTPS로 부르는 외부 서버입니다.

- **mutating**: 파드에 사이드카 컨테이너를 끼워 넣거나 기본 label을 붙입니다. Istio가 사이드카 모드에서 파드에 프록시를 넣는 방식이 이것입니다.
- **validating**: "`latest` tag 이미지는 거절", "`rag` namespace의 파드는 `runAsNonRoot` 필수" 같은 규칙을 강제합니다. Kyverno, OPA Gatekeeper 같은 정책 엔진이 이 자리에 붙습니다. → [정책 엔진](../ecosystem/policy.md)

웹훅은 별도 서버라 운영 부담이 있어서 2026년 12월 기준으로는 API 서버 안에서 CEL 식으로 규칙을 돌리는 ValidatingAdmissionPolicy(v1.30 GA)와 MutatingAdmissionPolicy(v1.36 GA)도 쓸 수 있습니다.

운영에서 가장 흔한 사고는 웹훅 서버가 죽었을 때입니다. `failurePolicy`의 기본값은 `Fail`이라, 웹훅이 응답하지 않으면 그 웹훅이 맡은 요청이 모두 거절됩니다. 정책 엔진 파드가 내려간 사이 `rag` namespace에 파드를 하나도 만들 수 없게 되는 식입니다. 웹훅이 어느 요청을 맡는지(`rules`, `namespaceSelector`)와 실패 시 정책을 함께 봅니다. 기본 제공 admission 중 파드 보안 기준을 강제하는 것은 [파드 보안](../cluster/pod-security.md)에서 다룹니다.

## 시험에서는

2026년 12월 기준 커리큘럼(v1.37)에서 이 페이지의 주제는 이렇게 들어 있습니다.

- **CKA** Cluster Architecture, Installation and Configuration(25%): "CRD를 이해하고 Operator를 설치·설정"
- **CKAD** Application Environment, Configuration and Security(25%): "쿠버네티스를 확장하는 리소스(CRD, Operator)를 찾아 쓰기", "인증, 인가, admission control 이해"
- **CKAD** Application Observability and Maintenance(15%): "API deprecation 이해"

시험장에서 쓰는 명령은 거의 정해져 있습니다.

```bash
k api-resources | grep -i <kind>          # 이 kind의 정확한 apiVersion과 줄임말
k explain <kind>.spec --recursive | less  # 필드 이름과 들여쓰기를 문서 대신
k get crd                                 # 설치된 커스텀 리소스 종류
k get <커스텀 kind> -A                     # 그 종류의 객체들
k apply -f fixed.yaml --dry-run=server    # 고친 apiVersion이 받아들여지는지 서버에 검사
```

자주 틀리는 지점입니다.

- **deprecated 매니페스트를 고치라는 문제에서 `apiVersion`만 바꿈**: Ingress, HPA처럼 필드 모양이 바뀐 경우가 있습니다. `kubectl explain`으로 현재 필드 이름을 확인합니다.
- **`kubectl convert`가 있다고 가정함**: 별도 플러그인이라 시험 환경에 없을 수 있습니다. 손으로 고치는 법을 알아 둡니다.
- **CRD 이름 규칙**: `metadata.name`은 `<plural>.<group>`이어야 합니다. `VectorIndex.rag.example.com`처럼 kind로 쓰면 거절됩니다.
- **커스텀 리소스의 apiVersion**: CRD 자신은 `apiextensions.k8s.io/v1`이고, 그것으로 만든 객체는 `<group>/<version>`(`rag.example.com/v1alpha1`)입니다. 둘을 섞어 씁니다.
- **Operator 설치 문제에서 CRD만 확인**: CRD가 있어도 컨트롤러 파드가 떠 있지 않으면 커스텀 리소스는 저장만 되고 아무 일도 일어나지 않습니다. 컨트롤러 Deployment와 로그까지 봅니다.

## 정리

1. `apiVersion`은 `그룹/버전`. core 그룹만 그룹 이름 없이 `v1`
   - alpha는 언제든 없어질 수 있고, beta는 deprecation 뒤 9개월 또는 3개 릴리스 중 긴 쪽 뒤에 없어질 수 있고, GA는 메이저 버전 안에서 남음
2. API 버전 제거는 객체가 아니라 창구를 없앰
   - 이미 있는 객체는 남고 옛 버전으로 말을 거는 매니페스트·chart·클라이언트가 깨짐
   - kubectl 경고 `api-versions`, `api-resources`, `explain`, migration guide로 찾고 필드 모양까지 확인해 고침
3. CRD는 API 서버에 새 kind와 스키마를 등록
   - `<plural>.<group>` 이름, OpenAPI 스키마, 여러 버전 중 storage는 하나
   - 버전을 없앨 때는 storage 이동, 저장된 객체 다시 쓰기, `storedVersions` 확인 순서
4. 커스텀 리소스는 저장만 되고 컨트롤러가 조정 루프로 실제 일을 함. 운영 지식을 담은 컨트롤러가 Operator
5. 생태계 도구는 CRD + 컨트롤러로 붙음. CRD를 지우면 그 종류의 객체가 모두 지워짐
6. admission webhook은 저장 전 요청을 고치거나 거절. 기본 `failurePolicy: Fail`이라 웹훅이 죽으면 요청이 막힘

## 퀴즈

<Quiz items={[
  {ask: '클러스터를 v1.25로 올린 뒤에도 batch/v1beta1로 만들어 두었던 CronJob reindex가 밤마다 잘 돕니다. 그런데 같은 파일을 다시 apply하면 오류가 납니다. 왜입니까?', opts: ['업그레이드할 때 CronJob 객체가 지워졌다가 캐시로만 돌고 있다', 'API 서버는 객체를 batch/v1으로 내주지만, batch/v1beta1이라는 요청 창구가 없어져 옛 파일을 받지 못한다', 'CronJob은 업그레이드 뒤 한 번 재시작해야 apply를 받는다'], ans: 1, why: '제거되는 것은 API 버전이라는 창구이고, 저장된 객체는 다른 버전으로 계속 읽고 쓸 수 있습니다. 파일의 apiVersion을 batch/v1으로 바꾸면 됩니다.'},
  {ask: 'CRD vectorindexes.rag.example.com과 VectorIndex docs를 apply했는데 status가 비어 있고 vector-db에도 변화가 없습니다. 가장 먼저 확인할 것은?', opts: ['CRD의 storage version이 v1인지', '그 종류를 맡는 컨트롤러(Operator) 파드가 떠 있고 로그에 오류가 없는지', 'kubectl의 apiVersion 캐시를 지웠는지'], ans: 1, why: 'CRD는 저장 칸만 만듭니다. 커스텀 리소스를 읽고 실제 일을 하는 것은 컨트롤러입니다. 컨트롤러 Deployment, 그 파드의 로그, 그리고 컨트롤러가 그 kind를 읽을 RBAC 권한이 있는지를 봅니다.'},
  {ask: '어떤 beta API에 v1.40에서 deprecation이 붙었다고 합시다. 릴리스가 4개월마다 나온다면, 정책상 가장 이르게 제거될 수 있는 릴리스는?', opts: ['v1.41', 'v1.43', 'v1.46'], ans: 1, why: 'beta는 deprecation 뒤 9개월 또는 3개 릴리스 중 긴 쪽이 지나야 제거됩니다. 3개 릴리스는 3 × 4 = 12개월로 9개월보다 길어서 v1.40 + 3 = v1.43이 가장 이른 시점입니다. 실제로는 이보다 늦게 제거되기도 합니다.'},
]} />

## 영상으로 보기

- [Kubernetes Operators Explained](https://www.youtube.com/watch?v=i9V4oCa5f9I): IBM Technology, 약 10분, 영어(한국어 자막 있음)

<details>
<summary>더 깊이: 저장 형식과 변환, CRD 스키마의 세부, 웹훅 설정 값, 참고한 공식 문서</summary>

**저장 형식과 변환**: API 서버는 한 리소스에 대해 하나의 버전 모양으로 etcd에 저장하고 다른 버전으로 요청이 오면 변환해 내줍니다. deprecation 정책은 "같은 릴리스 안에서 버전 사이를 오가도 정보가 사라지지 않아야 한다"는 규칙을 둡니다. 그래서 `batch/v1beta1`로 만든 CronJob을 `batch/v1`으로 읽고 다시 써도 내용이 같습니다. 정책 문서는 한 번 저장에 쓰인 버전은 서빙을 끄더라도 API 서버가 그 데이터를 읽을 수 있어야 한다고도 적고 있습니다.

**`--runtime-config`**: API 서버 시작 옵션으로 특정 그룹·버전을 켜거나 끌 수 있습니다. `--runtime-config=batch/v1beta1=false`처럼 곧 없어질 버전을 미리 꺼서 업그레이드 전에 시험해 볼 수 있습니다. 바꾸면 API 서버와 컨트롤러 매니저를 다시 시작해야 합니다. kubeadm 클러스터에서는 static pod 매니페스트를 고칩니다. → [kubeadm 설치와 업그레이드](../cluster/kubeadm.md)

**structural schema와 pruning**: `apiextensions.k8s.io/v1` CRD는 모든 필드의 타입이 적힌 구조적 스키마여야 합니다. 스키마에 없는 필드는 저장 때 잘려 나가고 kubectl의 기본 필드 검사(`--validate=strict`)는 이를 오류로 알려 줍니다. 자유 형식 필드가 필요하면 그 아래에 `x-kubernetes-preserve-unknown-fields: true`를 둡니다.

**CEL 검증 규칙**: `x-kubernetes-validations`의 `rule`은 CEL 식이고 `self`가 그 위치의 값입니다. `oldSelf`를 쓰면 "한 번 정한 dimension은 바꿀 수 없다"(`self == oldSelf`) 같은 변경 규칙도 적을 수 있습니다. 이 기능은 v1.29에 GA가 되었습니다.

**deprecated 버전 표시**: CRD의 `versions[]` 항목에 `deprecated: true`와 `deprecationWarning`을 적으면, 그 버전으로 요청하는 클라이언트에게 쿠버네티스 자체 API처럼 경고가 나갑니다.

**status subresource**: `subresources.status`를 켜면 `/status` 경로가 따로 생겨 사용자의 `kubectl apply`는 `spec`만, 컨트롤러는 `status`만 고치게 나눌 수 있습니다. RBAC도 `vectorindexes`와 `vectorindexes/status`로 따로 줍니다.

**finalizer**: Operator가 커스텀 리소스 삭제 전에 외부 자원(예: `vector-db`의 컬렉션)을 지워야 한다면 객체에 finalizer를 답니다. finalizer가 남아 있으면 `kubectl delete`가 끝나지 않고 객체가 `Terminating`에 머뭅니다. 컨트롤러가 정리 후 finalizer를 지우면 그때 삭제됩니다. 컨트롤러가 먼저 지워져 Terminating에서 멈추는 일이 흔합니다.

**웹훅 설정 값**: `timeoutSeconds`의 기본은 10초이고 짧게 잡으라고 권합니다. 웹훅 서버 인증서는 `<service>.<namespace>.svc` 이름에 맞아야 하고 `caBundle`로 검증합니다. mutating 웹훅이 고친 결과를 다른 mutating 웹훅이 다시 고칠 수 있으므로, 최종 모양을 보고 판단해야 하는 정책은 validating 쪽에 둡니다.

참고한 공식 문서 (2026년 12월 확인)

- Kubernetes API 개요(그룹, 버전, alpha·beta·stable, runtime-config): https://kubernetes.io/docs/reference/using-api/
- Deprecation 정책: https://kubernetes.io/docs/reference/using-api/deprecation-policy/
- Deprecated API Migration Guide(kubectl convert 포함): https://kubernetes.io/docs/reference/using-api/deprecation-guide/
- 커스텀 리소스: https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/
- CRD 만들기: https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/
- CRD 버전 관리: https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definition-versioning/
- Operator 패턴: https://kubernetes.io/docs/concepts/extend-kubernetes/operator/
- 동적 admission control(웹훅): https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/
- MutatingAdmissionPolicy(v1.36 GA): https://kubernetes.io/docs/reference/access-authn-authz/mutating-admission-policy/
- CKA·CKAD 커리큘럼 v1.37: https://github.com/cncf/curriculum
- Argo CD Application 예시(v3.6.7): https://argo-cd.readthedocs.io/en/stable/operator-manual/declarative-setup/
- Helm의 CRD 처리: https://helm.sh/docs/chart_best_practices/custom_resource_definitions/

</details>
