---
title: 정책 엔진 (policy engine)
sidebar_position: 11
sidebar_custom_props:
  short: 정책 엔진
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PolicyReviewGap from '@site/src/components/viz/infra/eco/PolicyReviewGap';
import PolicyAdmissionFlow from '@site/src/components/viz/infra/eco/PolicyAdmissionFlow';
import Term from '@site/src/components/Term';

정책 엔진은 "image tag `latest` 금지", "CPU·메모리 requests 필수", "사내 레지스트리 이미지만 허용" 같은 팀 규칙을 클러스터가 직접 검사하게 만드는 도구입니다. 사람이 리뷰에서 눈으로 찾던 규칙을 코드로 적어 두면 규칙을 어긴 매니페스트는 API 서버가 받아들이지 않습니다. 쿠버네티스에 내장된 <Term>ValidatingAdmissionPolicy</Term>, 따로 설치하는 <Term>Kyverno</Term>와 <Term>OPA Gatekeeper</Term>가 대표입니다. 2026년 12월 기준으로 정리했습니다.

예제 시스템에서는 이런 장면에 쓰입니다.

- **`rag` namespace의 공통 규칙**: `ingest-api`, `agent-api`, 벡터 DB `vector-db`, 로그 수집 DaemonSet `log-agent`가 모두 같은 규칙을 지키게 함
- **기존 위반 찾기**: 규칙을 켜기 전에 이미 떠 있는 리소스 중 무엇이 어긋나는지 보고서로 받음
- **예외 관리**: 외부 이미지를 꼭 써야 하는 `vector-db` 하나만 허용하고 그 사실을 기록으로 남김

## 한계

규칙을 문서에 적고 PR 리뷰에서 지키는 방식은 처음에는 잘 돌아갑니다. 리뷰어가 `image: ...:latest`나 빠진 `resources.requests`를 보고 수정을 요청합니다. 그런데 클러스터에 들어오는 길은 PR 하나만이 아닙니다. 아래 그림은 `rag` namespace에 매니페스트가 들어오는 네 갈래 길입니다.

<PolicyReviewGap />

리뷰를 거치는 길은 그림 맨 위 하나뿐입니다. 장애 중에 `kubectl edit`으로 이미지를 바꾸는 일, 외부 Helm 차트를 그대로 설치하는 일, 다른 팀이 자기 저장소에서 같은 namespace에 배포하는 일은 리뷰어 앞을 지나가지 않습니다. 리뷰를 거치는 길에서도 사람은 놓칩니다. 매니페스트 변경이 한 주에 40건이고 리뷰어가 규칙 위반을 5% 확률로 놓친다면 한 주에 2건이 그대로 들어갑니다. 한 달이면 8건이고 이렇게 쌓인 위반은 누군가 일부러 찾기 전에는 드러나지 않습니다.

네 갈래 길이 모두 지나는 곳은 하나입니다. 그림 오른쪽의 API 서버입니다. `kubectl`, Helm, Argo CD 무엇을 쓰든 결국 API 서버에 생성·수정 요청을 보냅니다. 그래서 규칙 검사를 API 서버가 요청을 받아들이는 단계에 두면 길과 상관없이 모든 변경이 검사를 거칩니다.

## admission 단계에서 막기

API 서버는 요청을 받으면 바로 etcd에 쓰지 않고 몇 단계를 거칩니다. 그중 저장 직전에 요청 내용을 보고 고치거나 거절하는 단계를 <Term>admission</Term>이라고 합니다. 아래 그림이 그 순서입니다.

<PolicyAdmissionFlow />

그림의 ①은 인증입니다. 요청을 보낸 주체가 누구인지 확인합니다. ②는 인가([RBAC](../cluster/rbac.md))로, 그 주체가 `rag` namespace에 Deployment를 만들 권한이 있는지 봅니다. RBAC은 "누가 무엇을 할 수 있나"까지만 정하고 "만들려는 Deployment의 내용이 괜찮은가"는 보지 않습니다. 내용 검사는 그다음 admission 단계가 맡습니다.

③ mutating admission은 요청 내용을 고칩니다. 쿠버네티스에 내장된 LimitRange도 이 단계에서 requests 기본값을 채워 넣습니다. ④에서 스키마를 검사한 뒤 ⑤ validating admission이 최종 내용을 보고 받아들일지 거절할지 정합니다. 고치는 단계가 검사하는 단계보다 앞에 있으므로 검사는 기본값까지 채워진 최종 모습을 봅니다.

admission 규칙을 실행하는 방법은 두 가지입니다.

- **API 서버 안에서 실행**: ValidatingAdmissionPolicy와 MutatingAdmissionPolicy입니다. 규칙을 <Term>CEL</Term>(Common Expression Language, 짧은 조건식 언어)로 적으면 API 서버가 직접 평가합니다. 따로 띄울 서버가 없습니다.
- **웹훅으로 밖에 물어봄**: Kyverno와 Gatekeeper입니다. 클러스터 안에 정책 서버를 띄우고 API 서버가 요청마다 그 서버에 HTTPS로 물어봅니다.

웹훅 방식에는 대가가 하나 있습니다. 정책 서버가 죽거나 느리면 어떻게 할지 `failurePolicy`로 정해야 합니다. `Fail`이면 정책 서버가 응답하지 않는 동안 그 웹훅이 걸린 모든 생성 요청이 실패합니다. `Ignore`면 그동안 규칙 검사 없이 통과합니다. 웹훅 응답을 기다리는 시간(`timeoutSeconds`)의 기본값은 10초라서 정책 서버가 멈춘 상태에서는 `kubectl apply`가 10초씩 걸리다 실패합니다. 그래서 정책 서버는 레플리카를 2개 이상 두고 `kube-system`처럼 클러스터를 살리는 데 필요한 namespace는 웹훅 대상에서 뺍니다.

## 예제 규칙 세 개

이 페이지 내내 같은 세 규칙을 세 가지 도구로 적어 봅니다.

| 규칙 | 지키면 | 어기면 |
| --- | --- | --- |
| R1. tag를 명시하고 `latest`를 쓰지 않음 | `registry.example.com/team/ingest-api:20261216.092613` | `...ingest-api:latest`, tag 없는 `busybox` |
| R2. 모든 컨테이너에 CPU·메모리 requests | `resources: {requests: {cpu: 250m, memory: 512Mi}}` | `resources` 없음 |
| R3. 사내 레지스트리 이미지만 | `registry.example.com/...` | `docker.io/qdrant/qdrant:v1.15.0` |

R1에서 tag 없는 `busybox`도 위반으로 잡아야 합니다. tag를 적지 않은 이미지는 `latest`로 받아지기 때문입니다. `:latest`로 끝나는지만 보는 규칙은 이 경우를 놓칩니다.

## 내장 ValidatingAdmissionPolicy

ValidatingAdmissionPolicy(VAP)는 1.30에서 GA가 된 쿠버네티스 내장 기능입니다. 정책 본문(`ValidatingAdmissionPolicy`)과 어디에 어떻게 적용할지(`ValidatingAdmissionPolicyBinding`) 두 오브젝트로 나뉩니다. 바인딩이 없으면 정책은 아무 일도 하지 않습니다.

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata: {name: rag-workload-rules}
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: ["apps"]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["deployments", "statefulsets", "daemonsets"]
  variables:
    - name: containers
      expression: "object.spec.template.spec.containers"
  validations:
    - expression: >-
        variables.containers.all(c,
          c.image.contains('@') ||
          (c.image.substring(c.image.lastIndexOf('/') + 1).contains(':') && !c.image.endsWith(':latest')))
      message: "R1: image tag를 명시하고 latest를 쓰지 않습니다"
    - expression: >-
        variables.containers.all(c, has(c.resources) && has(c.resources.requests) &&
          'cpu' in c.resources.requests && 'memory' in c.resources.requests)
      message: "R2: 모든 컨테이너에 cpu·memory requests가 필요합니다"
    - expression: "variables.containers.all(c, c.image.startsWith('registry.example.com/'))"
      message: "R3: registry.example.com/ 이미지만 쓸 수 있습니다"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata: {name: rag-workload-rules}
spec:
  policyName: rag-workload-rules
  validationActions: [Warn, Audit]      # 처음에는 막지 않고 경고와 감사 기록만
  matchResources:
    namespaceSelector:
      matchLabels: {kubernetes.io/metadata.name: rag}
```

R1의 식을 `ingest-api` 이미지로 따라가 봅니다. `registry.example.com/team/ingest-api:20261216.092613`에서 마지막 `/`의 위치를 찾고 그 뒤를 자르면 `ingest-api:20261216.092613`입니다. 여기에 `:`이 있고 `:latest`로 끝나지 않으니 통과입니다. `busybox`는 `/`가 없어 `lastIndexOf`가 -1, 더하기 1은 0이라 문자열 전체 `busybox`를 보고 `:`이 없으니 위반입니다. 마지막 `/` 뒤만 보는 이유는 `registry.example.com:5000/team/app`처럼 레지스트리 주소의 포트 번호에도 `:`이 들어가기 때문입니다. `@`가 있으면 `@sha256:...` digest로 고정한 이미지라 tag 없이도 통과시킵니다.

`validationActions`는 위반했을 때 할 일입니다.

- **`Deny`**: 요청을 거절합니다.
- **`Warn`**: 요청은 받아들이고 `kubectl`에 `Warning:` 줄로 위반을 알립니다.
- **`Audit`**: 요청은 받아들이고 API 서버 감사 로그에 위반을 기록합니다.

처음에는 위 예처럼 `[Warn, Audit]`으로 켜서 무엇이 걸리는지 본 다음 `[Deny]`로 바꿉니다. 같은 정책을 두고 바인딩만 두 개 만들어 개발 namespace는 `Deny`, 운영 namespace는 `Warn`으로 따로 적용할 수도 있습니다.

VAP는 설치가 없고 API 서버 안에서 돌기 때문에 웹훅 장애를 걱정하지 않아도 됩니다. 대신 할 수 있는 일이 검사뿐입니다. 위반 결과를 모아 보는 보고서 오브젝트가 없고 다른 리소스를 새로 만들지도 못합니다. 값을 고치는 쪽은 MutatingAdmissionPolicy가 1.36에서 stable이 되어 내장으로 쓸 수 있습니다.

## Kyverno

<Term>Kyverno</Term>는 쿠버네티스 전용 정책 엔진입니다. 정책을 쿠버네티스 리소스처럼 YAML로 적고 검사(validate)만이 아니라 고치기(mutate), 다른 리소스 만들기(generate), 이미지 서명 검증, 오래된 리소스 지우기까지 합니다. CNCF graduated 프로젝트이고 2026년 11월 v1.20.0이 최신입니다.

**정책 형식이 바뀌는 중입니다.** 지금 인터넷의 Kyverno 예제 대부분은 `kyverno.io/v1`의 `ClusterPolicy`입니다. 규칙 하나에 `validate`, `mutate`, `generate` 중 하나를 적는 형식입니다.

```yaml
# 옛 형식 (kyverno.io/v1 ClusterPolicy) — 1.19에서 deprecated
apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata: {name: disallow-latest-tag}
spec:
  background: true
  rules:
    - name: require-tag
      match: {any: [{resources: {kinds: [Pod]}}]}
      validate:
        failureAction: Audit          # Audit은 기록만, Enforce는 거절
        message: "R1: latest 금지"
        pattern:
          spec:
            containers:
              - image: "!*:latest"
```

Kyverno는 1.19에서 이 옛 형식을 deprecated로 정했고 1.20부터는 옛 형식의 정책을 새로 만들거나 `spec`을 고치는 요청을 기본으로 거절합니다. 이미 클러스터에 저장된 옛 정책은 계속 적용되고 1.21에서 옛 형식 자체를 없앨 계획입니다. 새로 쓰는 정책은 CEL 기반의 `policies.kyverno.io/v1` 형식으로 씁니다. 종류가 하는 일별로 나뉘어 있습니다.

| 종류 | 하는 일 | 옛 형식에서 해당하는 것 |
| --- | --- | --- |
| `ValidatingPolicy` | 검사 | `validate` 규칙 |
| `MutatingPolicy` | 고치기 | `mutate` 규칙 |
| `GeneratingPolicy` | 다른 리소스 만들기 | `generate` 규칙 |
| `ImageValidatingPolicy` | 이미지 서명·증명 검증 | `verifyImages` 규칙 |
| `DeletingPolicy` | 조건에 맞는 리소스 주기적 삭제 | `ClusterCleanupPolicy` |

각각 namespace 안에서만 쓰는 `Namespaced...` 판도 있습니다. 새 형식은 VAP와 거의 같은 모양이라 VAP를 읽을 줄 알면 그대로 읽힙니다. R1~R3을 `ValidatingPolicy`로 적으면 이렇습니다.

```yaml
apiVersion: policies.kyverno.io/v1
kind: ValidatingPolicy
metadata: {name: rag-workload-rules}
spec:
  validationActions: [Audit]            # 처음에는 기록만. 막을 때 [Deny]
  matchConstraints:
    resourceRules:
      - apiGroups: [""]
        apiVersions: [v1]
        operations: [CREATE, UPDATE]
        resources: [pods]
    namespaceSelector:
      matchLabels: {kubernetes.io/metadata.name: rag}
  validations:
    - expression: >-
        object.spec.containers.all(c, c.image.contains('@') ||
          (c.image.substring(c.image.lastIndexOf('/') + 1).contains(':') && !c.image.endsWith(':latest')))
      message: "R1: image tag를 명시하고 latest를 쓰지 않습니다"
    - expression: >-
        object.spec.containers.all(c, has(c.resources) && has(c.resources.requests) &&
          'cpu' in c.resources.requests && 'memory' in c.resources.requests)
      message: "R2: 모든 컨테이너에 cpu·memory requests가 필요합니다"
    - expression: "object.spec.containers.all(c, c.image.startsWith('registry.example.com/'))"
      message: "R3: registry.example.com/ 이미지만 쓸 수 있습니다"
```

VAP 판과 다른 점은 파드(`pods`)만 대상으로 적었다는 것입니다. Kyverno는 파드 규칙을 보고 Deployment, StatefulSet, DaemonSet, Job, CronJob 같은 파드 컨트롤러용 규칙을 자동으로 만들어 줍니다(autogen, 기본으로 켜짐). 그래서 `object.spec.containers`를 Deployment에서는 `object.spec.template.spec.containers`로 바꿔 검사하고 위반한 Deployment는 만드는 순간 거절됩니다. VAP는 이 기능이 없어 위에서 컨트롤러 종류와 경로를 직접 적었습니다.

고치기와 만들기는 VAP에 없는 Kyverno의 장점입니다. 예를 들어 `rag`에 새 namespace가 생길 때마다 기본 NetworkPolicy나 ResourceQuota를 넣어 두는 일을 `GeneratingPolicy`로 합니다. `MutatingPolicy`로는 파드에 팀 label을 붙이거나 빠진 기본값을 채웁니다. 다만 requests 같은 값을 정책이 몰래 채우면 개발자는 자기 매니페스트와 실제 파드가 왜 다른지 모르게 됩니다. 팀 규칙을 가르치는 목적이라면 고쳐 주기보다 거절하고 이유를 보여 주는 편이 낫습니다.

## OPA Gatekeeper

<Term>OPA Gatekeeper</Term>는 범용 정책 엔진 OPA(Open Policy Agent, CNCF graduated)를 쿠버네티스 admission에 붙인 프로젝트입니다. 정책 로직은 OPA의 언어 <Term>Rego</Term>로 쓰고 두 층으로 나눕니다.

- **`ConstraintTemplate`**: 규칙의 로직과 받을 매개변수 모양. 템플릿을 적용하면 그 이름의 새 리소스 종류(CRD)가 생깁니다.
- **Constraint**: 템플릿이 만든 종류의 리소스. 어디에 적용할지와 매개변수 값을 적습니다.

R3을 Gatekeeper로 적으면 이렇습니다. 템플릿은 공식 라이브러리(gatekeeper-library)의 `k8sallowedrepos`를 줄인 것입니다.

```yaml
apiVersion: templates.gatekeeper.sh/v1
kind: ConstraintTemplate
metadata: {name: k8sallowedrepos}
spec:
  crd:
    spec:
      names: {kind: K8sAllowedRepos}
      validation:
        openAPIV3Schema:
          type: object
          properties:
            repos: {type: array, items: {type: string}}
  targets:
    - target: admission.k8s.gatekeeper.sh
      rego: |
        package k8sallowedrepos

        violation[{"msg": msg}] {
          container := input.review.object.spec.containers[_]
          not strings.any_prefix_match(container.image, input.parameters.repos)
          msg := sprintf("R3: <%v>의 이미지 <%v>는 허용된 레지스트리가 아닙니다", [container.name, container.image])
        }
---
apiVersion: constraints.gatekeeper.sh/v1beta1
kind: K8sAllowedRepos
metadata: {name: rag-internal-registry}
spec:
  enforcementAction: dryrun            # deny(기본) | dryrun | warn
  match:
    kinds: [{apiGroups: [""], kinds: ["Pod"]}]
    namespaces: ["rag"]
  parameters:
    repos: ["registry.example.com/"]
```

Rego는 "위반이 성립하는 조건"을 적는 방식입니다. 위 `violation` 규칙은 "컨테이너 중 하나라도 이미지가 허용 목록의 어떤 접두어로도 시작하지 않으면 위반"으로 읽습니다. 허용 목록 끝의 `/`가 중요합니다. `registry.example.com`만 적으면 `registry.example.com.attacker.io/evil:1`도 그 문자열로 시작하므로 통과합니다. 공식 라이브러리 설명도 레지스트리 뒤에 `/`를 붙이라고 경고합니다.

Gatekeeper의 특징은 감사(audit)가 기본으로 돈다는 점입니다. 감사 컨트롤러가 60초마다 클러스터의 기존 리소스를 모든 Constraint에 대 보고 결과를 Constraint의 `status.totalViolations`와 `status.violations`(기본 최대 20건)에 적습니다. `enforcementAction: dryrun`으로 두면 막지 않고 감사 결과만 쌓이므로 도입 첫 단계로 씁니다.

Gatekeeper도 CEL을 받아들입니다. 템플릿에 Rego 대신 `K8sNativeValidation` 엔진으로 CEL 식을 적을 수 있고 그런 템플릿에서는 Gatekeeper가 같은 내용의 VAP를 만들어 API 서버 안에서 돌리게 할 수 있습니다(3.20부터 beta, 기본으로 켜짐). 2026년 12월 9일 v3.24.0이 나왔습니다. Kyverno와 달리 파드 규칙을 Deployment용으로 바꿔 주는 기능이 기본으로 켜져 있지 않습니다. Pod만 대상으로 한 Constraint를 `deny`로 켜면 Deployment는 만들어지는데 파드가 생기지 않는 일이 벌어집니다(아래 흔한 실수 참조).

## 셋 중 무엇을 고르나

| 기준 | ValidatingAdmissionPolicy | Kyverno | OPA Gatekeeper |
| --- | --- | --- | --- |
| 설치 | 없음 (1.30부터 GA) | 컨트롤러 여러 개 | 컨트롤러와 감사 파드 |
| 규칙 언어 | CEL | CEL (옛 형식은 YAML 패턴) | Rego 또는 CEL |
| 실행 위치 | API 서버 안 | 웹훅 (일부를 VAP로 내릴 수 있음) | 웹훅 (CEL 템플릿은 VAP로 내릴 수 있음) |
| 고치기 | MutatingAdmissionPolicy (1.36 stable) | MutatingPolicy | Assign 계열 mutation 리소스 |
| 다른 리소스 만들기 | 없음 | GeneratingPolicy | 없음 |
| 기존 리소스 감사 | 없음 (감사 로그는 새 요청만) | 백그라운드 스캔 → PolicyReport | 감사 → Constraint status |
| 파드 규칙을 컨트롤러로 확장 | 직접 적음 | 자동 (autogen) | 직접 적거나 expansion 기능 |
| 예외 | 바인딩의 선택자·제외 규칙 | PolicyException 리소스 | `excludedNamespaces`, Config |
| 쿠버네티스 밖 정책과 공유 | 불가 | 일부 (JSON 검사) | OPA로 API 게이트웨이·Terraform 등과 같은 언어 |

이렇게 고릅니다.

- **검사 규칙 몇 개면 충분하고 운영할 컴포넌트를 늘리기 싫다**: VAP. 설치도 장애 지점도 없습니다. 기존 위반을 찾는 일은 `kubectl get` 스크립트나 CI 검사로 따로 합니다.
- **보고서, 예외 관리, 기본 리소스 생성까지 원한다**: Kyverno. 새 정책은 `policies.kyverno.io/v1`으로 씁니다.
- **회사가 이미 OPA로 다른 시스템 정책을 운영한다**: Gatekeeper. Rego 규칙과 테스트를 함께 쓸 수 있습니다.

규칙 언어가 CEL로 모이고 있다는 점도 판단에 들어갑니다. VAP, Kyverno 새 형식, Gatekeeper CEL 템플릿이 모두 CEL이므로 오늘 CEL로 쓴 규칙은 나중에 도구를 바꿔도 대부분 옮겨 갈 수 있습니다.

## 정책 예외

`vector-db`는 공개 이미지 `docker.io/qdrant/qdrant`를 씁니다. tag는 `latest` 대신 `v1.15.0`으로 고정하면 R1을 지킬 수 있지만 사내 레지스트리로 복사해 쓰라는 R3은 당장 지키기 어렵다고 합시다. R3을 끌 수는 없으니 이 워크로드 하나만 예외로 둡니다.

Kyverno에서는 예외를 `PolicyException` 리소스로 따로 적습니다. 정책을 고치지 않으므로 예외를 누가 언제 왜 만들었는지 git 기록으로 남습니다.

```yaml
apiVersion: policies.kyverno.io/v1
kind: PolicyException
metadata:
  name: vector-db-public-image
  namespace: policy-exceptions          # 예외를 둘 수 있게 허용한 namespace
  annotations:
    reason: "qdrant 이미지 사내 미러 구축 전까지. 담당: 플랫폼팀, 2027-03-31 재검토"
spec:
  policyRefs:
    - {name: rag-workload-rules, kind: ValidatingPolicy}
  matchConditions:
    - name: only-vector-db
      # StatefulSet vector-db와 그 파드 vector-db-0, vector-db-1 ...
      expression: "object.metadata.namespace == 'rag' && object.metadata.name.startsWith('vector-db')"
```

PolicyException은 기본으로 꺼져 있습니다. Kyverno 설치 시 `enablePolicyException`을 켜고 `exceptionNamespace`로 예외를 둘 namespace를 하나 정합니다. 그 namespace에 쓰기 권한이 있는 사람은 사실상 정책을 끌 수 있으므로 RBAC으로 플랫폼팀만 쓰게 합니다. 예외에는 만료 필드가 없으니 위처럼 재검토 날짜를 annotation에 적고 주기적으로 훑습니다.

위 예외는 정책 전체(R1~R3)를 건너뜁니다. R3만 빼고 R1·R2는 계속 지키게 하고 싶다면 R3을 별도 정책으로 나눠 그 정책에만 예외를 겁니다. 정책을 규칙 하나 단위로 잘게 나누는 이유가 여기에 있습니다.

VAP에는 예외 리소스가 없습니다. 바인딩의 `matchResources.excludeResourceRules`나 선택자로 대상을 빼거나, 정책 식 안에 label 조건을 넣습니다. Gatekeeper는 Constraint의 `match.excludedNamespaces`나 전역 `Config`의 제외 목록을 씁니다.

## 기존 위반 리소스 감사

admission은 새로 들어오는 요청만 봅니다. 정책을 켜기 전에 이미 떠 있던 리소스는 그대로입니다. 그래서 도입은 세 단계로 나눕니다.

1. **기록만** (`Audit`, `dryrun`): 정책을 켜고 기존·신규 위반을 모읍니다.
2. **고치기**: 보고서를 보고 매니페스트를 고칩니다.
3. **막기** (`Deny`, `deny`): 위반이 0이 된 namespace부터 바꿉니다.

Kyverno는 정책에 `evaluation.background.enabled`가 켜져 있으면(기본) 보고서 컨트롤러가 기존 리소스를 주기적으로 다시 검사해(기본 1시간) 결과를 <Term>PolicyReport</Term>로 남깁니다. 리소스 하나에 보고서 하나가 붙습니다.

```text
$ kubectl -n rag get policyreport -o wide
NAME        KIND          NAME         PASS   FAIL   WARN   ERROR   SKIP   AGE
3f1c9a...   Deployment    ingest-api   2      1      0      0       0      12m
8d02b7...   Deployment    agent-api    2      1      0      0       0      12m
a61e44...   StatefulSet   vector-db    1      2      0      0       0      12m
c90d1e...   DaemonSet     log-agent    3      0      0      0       0      12m
```

`rag-workload-rules`의 규칙 세 개(R1~R3)에 대해 리소스마다 통과·실패 개수가 나옵니다. `vector-db`는 FAIL 2이니 두 규칙을 어겼습니다. 어떤 규칙인지는 `kubectl -n rag get policyreport a61e44... -o yaml`의 `results[].message`에 정책 메시지 그대로 나옵니다. 이 클러스터에서는 리소스 4개 중 3개가 실패라 바로 `Deny`로 바꾸면 다음 배포 세 건이 모두 막힙니다. 셋을 고치고 FAIL이 0이 된 뒤에 바꿉니다.

## ingest-api에 적용하면

예제 `ingest-api` Deployment를 다시 봅니다. 이미지는 `registry.example.com/team/ingest-api:20261216.092613`이고 `resources` 블록이 없습니다. 같은 시스템의 다른 워크로드도 함께 대 보면 이렇습니다.

| 워크로드 | 이미지 | requests | R1 tag | R2 requests | R3 레지스트리 |
| --- | --- | --- | --- | --- | --- |
| `ingest-api` | `registry.example.com/team/ingest-api:20261216.092613` | 없음 | 통과 | **위반** | 통과 |
| `agent-api` | `registry.example.com/team/agent-api:20261215.181040` | 없음 | 통과 | **위반** | 통과 |
| `vector-db` | `docker.io/qdrant/qdrant:latest` | 있음 | **위반** | 통과 | **위반** |
| `log-agent` | `registry.example.com/infra/log-agent:3.2.1` | 있음 | 통과 | 통과 | 통과 |

규칙을 `Deny`로 켠 뒤 `ingest-api`를 그대로 다시 배포하면 API 서버가 거절합니다.

```text
$ kubectl apply -f ingest-api.yaml
configmap/ingest-api-config unchanged
service/ingest-api unchanged
Error from server: error when applying patch: ... admission webhook "vpol.validate.kyverno.svc-fail" denied the request:
  Policy rag-workload-rules failed: R2: 모든 컨테이너에 cpu·memory requests가 필요합니다
```

이미 떠 있는 `ingest-api` 파드는 영향을 받지 않습니다. 막히는 것은 다음 배포입니다. 이 점이 운영에서 중요합니다. 정책을 켠 날은 아무 일도 없다가 몇 주 뒤 장애 대응 중에 이미지 하나 바꾸려던 배포가 거절당합니다. 그래서 정책을 `Deny`로 바꾸는 날 namespace의 모든 워크로드를 한 번씩 다시 적용해 보거나, 앞 절의 보고서에서 FAIL이 0인지 먼저 확인합니다.

고치는 방법은 매니페스트에 requests를 넣는 것입니다. 값을 정하는 법은 [리소스 요청과 제한](../workloads/resources.md)에서 다룹니다.

```yaml
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261216.092613
          resources:
            requests: {cpu: 250m, memory: 512Mi}
            limits: {memory: 1Gi}
```

## 시험에서는

Kyverno와 Gatekeeper는 CKA·CKAD 범위가 아닙니다. 2026년 12월 기준 커리큘럼(시험 환경 Kubernetes v1.37)에는 CKAD의 "Understand authentication, authorization and admission control", "Understand requests, limits, quotas"와 CKA의 "Configure Pod admission and scheduling (limits, node affinity, etc.)"가 있습니다. 시험에서 admission은 주로 내장 admission 플러그인과 LimitRange·ResourceQuota로 나옵니다.

```bash
# API 서버에 켜진 admission 플러그인 확인 (kubeadm 클러스터)
grep admission /etc/kubernetes/manifests/kube-apiserver.yaml
# --enable-admission-plugins=NodeRestriction

# requests 필수를 내장 기능으로: namespace에 requests 쿼터를 걸면 requests 없는 파드가 거절됨
kubectl -n rag create quota rag-quota --hard=requests.cpu=4,requests.memory=8Gi
kubectl -n rag describe quota rag-quota

# 기본값을 채워 넣는 LimitRange
kubectl explain limitrange.spec.limits.defaultRequest

# 클러스터에 걸린 정책·웹훅 확인
kubectl get validatingadmissionpolicies,validatingadmissionpolicybindings
kubectl get validatingwebhookconfigurations,mutatingwebhookconfigurations
```

자주 틀리는 지점은 거절 메시지를 어디서 보느냐입니다. ResourceQuota나 파드 대상 정책에 걸린 경우 `kubectl apply`로 만든 Deployment는 성공하고 파드를 만드는 ReplicaSet이 거절당합니다. `kubectl get pods`에 아무것도 없을 때 `kubectl -n rag describe rs -l app=ingest-api`의 Events에서 `FailedCreate ... forbidden: failed quota`를 찾습니다.

## 흔한 실수

- **파드만 대상으로 한 정책을 바로 Deny로 켬**: VAP나 Gatekeeper에서 Pod만 매치하면 Deployment는 만들어지고 ReplicaSet이 파드를 만들지 못합니다. `kubectl apply`는 성공으로 끝나므로 아무도 모르다가 READY `0/1`을 보고 알게 됩니다. 컨트롤러 종류를 함께 매치하거나 Kyverno의 autogen을 씁니다.
- **`:latest`로 끝나는지만 검사**: tag 없는 이미지(`busybox`)를 놓칩니다.
- **레지스트리 접두어에 `/`를 빼먹음**: `registry.example.com`은 `registry.example.com.attacker.io/...`도 통과시킵니다.
- **웹훅 `failurePolicy: Fail`에 레플리카 1개**: 정책 서버 파드가 재시작하는 동안 namespace의 모든 배포가 실패합니다. `kube-system`까지 대상이면 클러스터 복구도 막힙니다.
- **Kyverno 1.20으로 올린 뒤 옛 `ClusterPolicy`를 고치려다 거절됨**: 1.20은 옛 형식의 새 생성과 `spec` 변경을 막습니다. 새 형식으로 옮겨 쓰고 급할 때만 임시 스위치(`blockLegacyPolicyAPIs`)를 끕니다. 이 스위치는 1.21에서 없어질 예정입니다.
- **Audit로 켜 두고 잊음**: 보고서는 쌓이는데 아무도 보지 않습니다. FAIL 개수를 Prometheus 지표로 보내 대시보드에 올립니다.

## 정리

1. 리뷰만으로는 규칙을 지킬 수 없음
   - 클러스터로 들어오는 길은 PR 말고도 많고 사람은 놓침. 모든 길이 지나는 API 서버의 admission 단계에서 검사
2. admission은 인증·인가 뒤, 저장 전
   - mutating이 먼저 고치고 validating이 최종 모습을 검사. 웹훅 방식은 `failurePolicy`로 장애 시 동작을 정함
3. 도구는 세 가지
   - VAP: 내장, CEL, 검사 전용, 설치 없음. Kyverno: 검사·고치기·만들기·보고서, 1.20부터 새 정책은 `policies.kyverno.io/v1`. Gatekeeper: Rego(또는 CEL) 템플릿과 Constraint, 60초 주기 감사
4. 도입은 기록 → 고치기 → 막기 순서
   - `Audit`/`dryrun`으로 PolicyReport나 Constraint status를 보고 FAIL이 0이 된 뒤 `Deny`
5. 예외는 정책 밖의 리소스로 남김
   - Kyverno PolicyException은 기본 꺼짐, 둘 수 있는 namespace와 작성 권한을 좁히고 재검토 날짜를 적음

## 퀴즈

<Quiz items={[
  {ask: 'VAP에 R3(사내 레지스트리만)을 파드(pods)만 대상으로 적어 Deny로 켰습니다. vector-db를 docker.io 이미지로 배포하는 StatefulSet을 kubectl apply 하면 어떻게 됩니까?', opts: ['kubectl apply가 정책 메시지와 함께 거절된다', 'StatefulSet은 만들어지지만 파드가 생기지 않고, StatefulSet 이벤트에 거절 이유가 남는다', '파드가 만들어진 뒤 정책이 그 파드를 지운다'], ans: 1, why: '정책은 pods 생성 요청만 봅니다. StatefulSet 자체는 검사 대상이 아니라 그대로 저장되고, StatefulSet 컨트롤러가 파드를 만들 때 거절당합니다. kubectl apply는 성공으로 끝나므로 describe의 Events를 봐야 알 수 있습니다. 컨트롤러 종류도 함께 매치하거나 Kyverno autogen을 씁니다.'},
  {ask: 'R1을 "c.image.endsWith(\':latest\') 이면 위반"으로만 적었습니다. 다음 중 이 규칙을 통과해 버리는 이미지는 무엇입니까?', opts: ['registry.example.com/team/ingest-api:latest', 'busybox', 'registry.example.com/team/ingest-api@sha256:3b1f...'], ans: 1, why: 'tag를 적지 않은 busybox는 실제로는 latest로 받아지지만 문자열이 :latest로 끝나지 않아 통과합니다. 마지막 / 뒤에 : 이 있는지를 함께 검사해야 합니다. digest로 고정한 이미지는 내용이 바뀌지 않으므로 통과시켜도 괜찮습니다.'},
  {ask: 'Kyverno 정책을 Audit로 켠 뒤 rag의 PolicyReport에서 리소스 4개 중 3개가 FAIL이었습니다. 지금 바로 Deny로 바꾸면 무엇이 일어납니까?', opts: ['FAIL인 파드 3개가 즉시 종료된다', '떠 있는 파드는 그대로이고, 그 세 워크로드의 다음 배포나 수정이 거절된다', '아무 일도 없다. Deny는 새 namespace에만 적용된다'], ans: 1, why: 'admission은 새로 들어오는 생성·수정 요청만 검사합니다. 이미 떠 있는 리소스를 지우지는 않습니다. 대신 위반 상태인 워크로드는 이미지 하나만 바꾸려 해도 거절되므로, 장애 대응 중에 배포가 막히는 일이 생깁니다. FAIL을 0으로 만든 뒤 Deny로 바꿉니다.'},
]} />

<details>
<summary>더 깊이: admission 세부 동작, CEL 작성 요령, 옛 Kyverno 형식에서 옮기기, 참고한 공식 문서</summary>

**mutating 웹훅의 재호출.** mutating 웹훅이 여러 개면 순서대로 부르고 뒤의 웹훅이 내용을 바꾸면 앞의 웹훅이 그 결과를 다시 봐야 할 수 있습니다. `reinvocationPolicy: IfNeeded`를 주면 한 번 더 부릅니다. validating 웹훅과 VAP는 내용을 바꾸지 않으므로 병렬로 부를 수 있고 순서가 없습니다.

**VAP의 매개변수.** 허용 레지스트리 목록처럼 바뀔 수 있는 값은 정책 식에 박지 않고 `paramKind`로 ConfigMap이나 CRD를 가리킨 뒤 바인딩의 `paramRef`에서 고릅니다. 식에서는 `params.data.registry`처럼 읽습니다. 바인딩마다 다른 매개변수를 줄 수 있어 namespace별로 허용 목록을 다르게 둘 수 있습니다. `messageExpression`을 쓰면 `'image ' + c.image + ' is not allowed'`처럼 위반한 값을 메시지에 넣을 수 있습니다.

**CEL 비용 제한.** API 서버는 CEL 식이 너무 오래 돌지 않도록 식마다 예상 비용을 계산해 상한을 넘으면 정책 생성 자체를 거절합니다. 컨테이너 목록에 `all`을 중첩하고 그 안에서 다시 긴 문자열 처리를 하면 걸릴 수 있습니다. `variables`로 공통 부분을 한 번만 계산하면 비용이 줄고 읽기도 쉬워집니다.

**initContainers와 CronJob.** 위 예제 식은 `containers`만 봅니다. 실제 정책에서는 `initContainers`와 `ephemeralContainers`도 검사합니다(`object.spec.?initContainers.orValue([])`). CronJob은 파드 템플릿이 `spec.jobTemplate.spec.template.spec`에 있어 경로가 다르므로 VAP에서는 별도 식이 필요합니다. Kyverno autogen은 이 경로를 알아서 바꿉니다.

**LimitRange와 Deployment 단계 검사.** LimitRange는 파드를 만들 때 requests 기본값을 채우는 내장 mutating admission입니다. Deployment에는 적용되지 않습니다. 그래서 namespace에 LimitRange가 있어 실제 파드에는 requests가 들어가는데도 Deployment 단계에서 R2를 검사하면 거절됩니다. 팀이 LimitRange 기본값을 허용하는 방침이라면 R2를 파드 단계에서만 검사합니다.

**옛 Kyverno 형식에서 옮기기.** `ClusterPolicy`의 `validate.pattern`은 `ValidatingPolicy`의 CEL `validations`로, `validationFailureAction`(또는 규칙별 `failureAction`)의 `Enforce`/`Audit`은 `validationActions`의 `Deny`/`Audit`으로 옮깁니다. `match.any[].resources.kinds`는 `matchConstraints.resourceRules`로, `background: true`는 `evaluation.background.enabled`로 바뀝니다. 1.20에서는 옛 정책이 계속 적용되므로 새 정책을 `Audit`으로 나란히 켜 두고 두 보고서의 결과가 같은지 확인한 뒤 옛 정책을 지웁니다. Kyverno CLI(`kyverno apply`, `kyverno test`)로 매니페스트를 클러스터 밖에서 미리 돌려 볼 수 있어 CI에 넣기 좋습니다.

**Kyverno 정책을 VAP로 내리기.** `ValidatingPolicy`의 `autogen.validatingAdmissionPolicy`를 켜면 Kyverno가 같은 내용의 VAP와 바인딩을 만들어 API 서버 안에서 평가하게 합니다. 웹훅 왕복이 없어지고 Kyverno가 죽어도 검사는 계속됩니다. 대신 VAP로 표현할 수 없는 기능(외부 데이터 조회, 파드 컨트롤러 autogen)을 쓰는 정책은 내릴 수 없습니다.

**Gatekeeper의 mutation과 expansion.** Gatekeeper는 `Assign`, `AssignMetadata`, `ModifySet`, `AssignImage` 리소스로 고치기를 지원합니다. `ExpansionTemplate`을 만들면 Deployment가 들어올 때 그 안의 파드 템플릿을 가상의 파드로 펼쳐 Pod 대상 Constraint로 검사하므로 위 흔한 실수의 "Deployment는 생기는데 파드가 안 생기는" 문제를 피할 수 있습니다.

참고한 공식 문서

- admission 컨트롤러: https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/
- ValidatingAdmissionPolicy: https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/
- MutatingAdmissionPolicy: https://kubernetes.io/docs/reference/access-authn-authz/mutating-admission-policy/
- 동적 admission 웹훅: https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/
- 쿠버네티스의 CEL: https://kubernetes.io/docs/reference/using-api/cel/
- ResourceQuota: https://kubernetes.io/docs/concepts/policy/resource-quotas/
- LimitRange: https://kubernetes.io/docs/concepts/policy/limit-range/
- Kyverno ValidatingPolicy: https://kyverno.io/docs/policy-types/validating-policy/
- Kyverno MutatingPolicy, GeneratingPolicy: https://kyverno.io/docs/policy-types/mutating-policy/ , https://kyverno.io/docs/policy-types/generating-policy/
- Kyverno 예외: https://kyverno.io/docs/exceptions/
- Kyverno PolicyReport: https://kyverno.io/docs/policy-reports/
- Kyverno 1.20 옛 형식 제거 계획: https://github.com/kyverno/kyverno/issues/17214
- Gatekeeper 사용법: https://open-policy-agent.github.io/gatekeeper/website/docs/howto
- Gatekeeper 감사: https://open-policy-agent.github.io/gatekeeper/website/docs/audit
- Gatekeeper와 VAP: https://open-policy-agent.github.io/gatekeeper/website/docs/validating-admission-policy
- gatekeeper-library allowedrepos: https://github.com/open-policy-agent/gatekeeper-library/tree/master/library/general/allowedrepos
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
