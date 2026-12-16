---
title: 인증과 RBAC (authentication, RBAC)
sidebar_position: 4
sidebar_custom_props:
  short: 인증·RBAC
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import RbacSharedAdmin from '@site/src/components/viz/infra/cluster/RbacSharedAdmin';
import RbacBindingScope from '@site/src/components/viz/infra/cluster/RbacBindingScope';
import Term from '@site/src/components/Term';

kubectl 명령 하나는 <Term>API 서버</Term>로 가는 HTTPS 요청 하나입니다. API 서버는 요청을 받을 때마다 두 가지를 묻습니다. 먼저 보낸 쪽이 누구인지 확인하는 <Term>인증</Term>이고 다음은 그 사람이 이 일을 해도 되는지 판단하는 <Term>인가</Term>입니다. <Term>RBAC</Term>은 쿠버네티스가 기본으로 쓰는 인가 방식으로, "이 역할은 이 자원에 이런 동작을 할 수 있다"는 규칙을 만들고 그 역할을 사람이나 앱에 묶습니다. 예제 시스템에서는 namespace `rag`에 `ingest-api`와 `agent-api`를 배포하는 파이프라인 계정, 그리고 파드 안에서 도는 앱 자신의 계정이 여기에 해당합니다.

이런 상황에서 쓰입니다.

- **배포 파이프라인 권한 줄이기**: CI가 `rag`의 Deployment 이미지 tag만 바꿀 수 있게 합니다.
- **새 팀원에게 kubeconfig 만들어 주기**: 관리자 파일을 복사해 주지 않고 그 사람 이름으로 된 자격 증명을 발급합니다.
- **`forbidden` 오류 원인 찾기**: 어떤 계정에 어떤 권한이 빠졌는지 `kubectl auth can-i`로 확인합니다.
- **파드 안의 토큰 다루기**: 쿠버네티스 API를 쓰지 않는 앱에는 토큰을 붙이지 않습니다.
- **CKA·CKAD 준비**: 두 시험 모두 이 내용을 다룹니다(아래 "시험에서는" 절).

## 문제점

kubeadm으로 클러스터를 세우면 컨트롤 플레인 노드에 `/etc/kubernetes/admin.conf`가 생깁니다. 클러스터의 모든 일을 할 수 있는 <Term>kubeconfig</Term>입니다. 처음에는 이 파일을 개발자 노트북에 복사하고 배포 파이프라인의 비밀값 저장소에도 넣어 쓰게 됩니다. 아래 그림이 그 상태입니다.

<RbacSharedAdmin />

그림 위쪽처럼 셋 모두 같은 파일을 쓰니 API 서버는 셋을 구별하지 못합니다. 감사 로그에는 개발자 A가 지운 것도, 파이프라인이 바꾼 것도 모두 `kubernetes-admin` 한 사용자로 남습니다. 그림 아래쪽은 파이프라인이 실제로 하는 일과 받은 권한의 차이입니다. 파이프라인은 `rag`의 Deployment 두 개에서 이미지 tag를 바꾸고 배포가 끝나기를 기다릴 뿐인데, 받은 권한은 `kube-system`의 Secret 읽기와 노드 삭제까지 포함합니다.

회수는 더 곤란합니다. admin.conf 안에는 클라이언트 인증서가 들어 있고 쿠버네티스 1.37은 인증서 폐기(revocation)를 지원하지 않습니다. CI 저장소에서 이 파일이 새면 인증서가 만료될 때까지(kubeadm 기본 1년) 막을 방법이 사실상 없습니다. 클러스터의 인증 기관(CA)을 통째로 바꾸는 수밖에 없습니다.

해결은 두 갈래입니다. 사람마다, 파이프라인마다 다른 신원을 주는 것이 인증 쪽 일이고 각 신원에 꼭 필요한 권한만 주는 것이 RBAC 쪽 일입니다.

## 요청이 지나는 세 관문

API 서버는 요청 하나를 세 단계로 처리합니다.

1. **인증(authentication)**: 요청에 붙은 인증서나 토큰으로 사용자 이름과 그룹을 알아냅니다. 실패하면 `401 Unauthorized`입니다.
2. **인가(authorization)**: 그 사용자가 이 동작을 해도 되는지 봅니다. 거절되면 `403 Forbidden`이고 kubectl에는 `... is forbidden: User "..." cannot patch resource ...`로 보입니다.
3. **admission**: 통과한 요청의 내용을 고치거나 검사합니다. 파드 보안 규칙이 여기서 걸립니다. → [파드 보안](./pod-security.md)

인가 단계에서 RBAC은 요청을 몇 개의 속성으로 쪼개 규칙과 비교합니다. 파이프라인이 이미지 tag를 바꾸는 명령으로 따라가 봅시다.

```bash
kubectl -n rag set image deployment/ingest-api \
  ingest-api=registry.example.com/team/ingest-api:20261217.101500
```

kubectl은 이 명령을 HTTP 요청 `PATCH /apis/apps/v1/namespaces/rag/deployments/ingest-api`로 바꿔 보냅니다. RBAC이 보는 속성은 이렇습니다.

| 속성 | 값 | 어디서 왔나 |
| --- | --- | --- |
| 사용자, 그룹 | `system:serviceaccount:rag:deployer`, `system:serviceaccounts:rag` 등 | 인증 단계 결과 |
| verb | `patch` | HTTP 메서드 PATCH |
| API group | `apps` | 경로의 `/apis/apps/` |
| resource | `deployments` | 경로의 자원 이름(복수형) |
| namespace | `rag` | 경로의 `/namespaces/rag/` |
| name | `ingest-api` | 경로 끝 |

HTTP 메서드와 verb는 이렇게 이어집니다. POST는 `create`, PUT은 `update`, PATCH는 `patch`, DELETE는 `delete`(여럿을 한꺼번에 지우면 `deletecollection`)입니다. GET은 하나를 읽으면 `get`, 목록을 읽으면 `list`, 변화를 지켜보면 `watch`입니다. 같은 "읽기"라도 셋이 다른 verb라서 `get`만 주면 `kubectl get deployments`(목록이라 `list`)가 거절됩니다.

## 인증: 쿠버네티스에는 사용자 오브젝트가 없다

쿠버네티스가 다루는 계정은 두 종류입니다. 사람이 쓰는 **사용자**와 앱이 쓰는 **<Term>ServiceAccount</Term>**입니다. 둘의 차이가 처음에 가장 헷갈립니다.

- **사용자는 오브젝트가 아닙니다.** `kubectl create user` 같은 명령은 없고 etcd에 사용자 목록도 없습니다. API 서버는 요청에 붙은 자격 증명에서 이름을 읽어 낼 뿐이고 그 이름이 처음 보는 이름이어도 상관하지 않습니다.
- **ServiceAccount는 오브젝트입니다.** namespace 안에 만들고 지우며 파드가 이 신원으로 API를 부릅니다.

사용자 이름을 알아내는 방법은 여럿이고 API 서버는 켜 둔 방법을 차례로 시도합니다.

- **클라이언트 인증서**: 클러스터 CA가 서명한 <Term>X.509 인증서</Term>를 내밀면 인증서 주체(subject)의 CN(Common Name)을 사용자 이름으로, O(Organization)를 그룹으로 읽습니다. O는 여러 개 넣을 수 있습니다. 주체가 `/CN=minji/O=rag-dev`이면 사용자 `minji`, 그룹 `rag-dev`입니다. 인증에 성공한 요청에는 `system:authenticated` 그룹도 붙습니다.
- **<Term>bearer token</Term>**: HTTP 헤더 `Authorization: Bearer <토큰>`으로 보냅니다. ServiceAccount 토큰, 클러스터 설치 때 쓰는 bootstrap token이 이 방식입니다.
- **<Term>OIDC</Term>**: 회사의 로그인 서버(Keycloak, Entra ID, Google 등)가 발급한 ID 토큰을 bearer token으로 씁니다. 사람 계정을 회사 계정과 묶을 때 쓰는 방식입니다. 예전에는 API 서버의 `--oidc-*` 플래그로 설정했고 지금은 설정 파일(`--authentication-config`, 1.34부터 stable)로 여러 발급자를 함께 등록할 수 있습니다.

지금 내가 누구로 보이는지는 이렇게 확인합니다.

```text
$ kubectl auth whoami
ATTRIBUTE   VALUE
Username    kubernetes-admin
Groups      [kubeadm:cluster-admins system:authenticated]
```

kubeadm의 admin.conf는 그룹이 `kubeadm:cluster-admins`이고 이 그룹이 RBAC으로 `cluster-admin` 역할에 묶여 있어 모든 일을 할 수 있습니다. kubeadm은 이와 별도로 `super-admin.conf`도 만드는데, 이 파일의 그룹 `system:masters`는 RBAC 검사 자체를 건너뜁니다. 바인딩을 지워도 권한을 거둘 수 없으므로 이 파일은 비상용으로만 보관하고 아무에게도 주지 않습니다.

### 사람에게 kubeconfig 만들어 주기

새 팀원 `minji`에게 클라이언트 인증서를 발급해 봅시다. 쿠버네티스에는 인증서 발급 요청을 담는 <Term>CertificateSigningRequest</Term>(CSR) 오브젝트가 있어서 CA 키 파일을 직접 만지지 않고 API로 서명을 받을 수 있습니다. 흐름은 "개인 키 만들기 → 서명 요청 올리기 → 관리자가 승인 → 인증서 받기 → kubeconfig에 넣기"입니다.

```bash
# 1. 개인 키와 서명 요청 파일(CN=사용자, O=그룹)
openssl genrsa -out minji.key 3072
openssl req -new -key minji.key -out minji.csr -subj "/CN=minji/O=rag-dev"

# 2. CertificateSigningRequest 오브젝트로 올린다
cat <<EOF | kubectl apply -f -
apiVersion: certificates.k8s.io/v1
kind: CertificateSigningRequest
metadata:
  name: minji
spec:
  request: $(base64 < minji.csr | tr -d '\n')
  signerName: kubernetes.io/kube-apiserver-client   # API 서버용 클라이언트 인증서
  expirationSeconds: 86400                            # 하루
  usages: ["client auth"]
EOF

# 3. 관리자가 확인하고 승인한다
kubectl get csr                      # CONDITION이 Pending
kubectl certificate approve minji    # Approved,Issued 로 바뀜

# 4. 발급된 인증서를 꺼낸다
kubectl get csr minji -o jsonpath='{.status.certificate}' | base64 -d > minji.crt

# 5. kubeconfig에 사용자와 context를 넣는다
kubectl config set-credentials minji --client-key=minji.key --client-certificate=minji.crt --embed-certs=true
kubectl config set-context minji@rag --cluster=kubernetes --user=minji --namespace=rag
kubectl --context minji@rag auth whoami   # Username minji, Groups [rag-dev system:authenticated]
```

`kubernetes.io/kube-apiserver-client` 서명자는 자동 승인되지 않으므로 3단계에서 사람이 `approve`해야 합니다. 이 시점의 minji는 인증은 되지만 아무 권한이 없어 `kubectl get pods`도 `forbidden`입니다. 권한은 뒤의 RBAC으로 줍니다. 권한을 그룹 `rag-dev`에 묶어 두면 다음 팀원은 같은 O로 인증서만 발급하면 됩니다.

`expirationSeconds`는 10분보다 짧게 줄 수 없고 서명자 설정(`--cluster-signing-duration`, 기본 1년)보다 길게 줘도 그 값으로 잘립니다. 인증서는 폐기가 안 되니 짧게 발급하는 편이 안전합니다. 사람이 많은 조직이라면 매일 인증서를 새로 발급하기보다 OIDC로 회사 로그인과 묶는 쪽이 운영하기 쉽습니다.

## ServiceAccount와 파드 토큰

ServiceAccount는 namespace에 속한 오브젝트이고 API 서버에는 `system:serviceaccount:<namespace>:<이름>`이라는 사용자로 보입니다. 그룹으로는 `system:serviceaccounts`(모든 ServiceAccount)와 `system:serviceaccounts:<namespace>`가 붙습니다. namespace마다 `default`라는 ServiceAccount가 자동으로 하나 있고 파드에 `serviceAccountName`을 적지 않으면 이 계정으로 돕니다. 기본 RBAC 설정은 `kube-system` 밖의 ServiceAccount에 API 탐색(어떤 API가 있는지 묻는 정도) 말고는 아무 권한도 주지 않습니다.

파드가 뜨면 ServiceAccount admission controller가 파드에 <Term>projected volume</Term>을 하나 붙여 `/var/run/secrets/kubernetes.io/serviceaccount`에 마운트합니다. 그 안에는 세 파일이 있습니다.

- `token`: kubelet이 TokenRequest API로 받아 온 토큰. 기본 수명은 1시간이고 kubelet이 만료 전에 새 토큰으로 바꿔 씁니다. 이 파드에 묶여 있어서 파드가 지워지면 토큰도 무효가 됩니다.
- `ca.crt`: API 서버 인증서를 확인할 CA 묶음(`kube-root-ca.crt` ConfigMap에서 옴)
- `namespace`: 파드가 속한 namespace 이름

쿠버네티스 1.24 전에는 ServiceAccount마다 만료 없는 토큰을 Secret으로 만들어 두었습니다. 옛 글에서 `kubectl get secret`으로 토큰을 꺼내는 방법이 나오는 것은 이 때문인데, 지금은 자동으로 만들지 않고 권장하지도 않습니다.

`ingest-api`는 쿠버네티스 API를 부르지 않습니다. EAI에서 문서를 받아 파일로 쓰고 `agent-api`를 HTTP로 부를 뿐입니다. 이런 앱에는 토큰을 붙이지 않는 것이 좋습니다. 컨테이너가 뚫렸을 때 공격자가 가져갈 것이 하나 줄어듭니다.

```yaml
apiVersion: v1
kind: ServiceAccount
metadata: {name: ingest-api, namespace: rag}
automountServiceAccountToken: false     # 이 계정을 쓰는 파드에는 기본으로 토큰을 붙이지 않는다
---
# Deployment의 파드 template 안
spec:
  serviceAccountName: ingest-api
  automountServiceAccountToken: false   # 파드에 적은 값이 ServiceAccount의 값보다 우선한다
```

ServiceAccount와 파드에 모두 값이 있으면 파드 쪽이 이깁니다. 반대로 언젠가 `agent-api`가 쿠버네티스 API로 Job을 만들어야 한다면, `agent-api` 전용 ServiceAccount를 만들어 거기에만 권한을 줍니다. `default`에 권한을 주면 `serviceAccountName`을 적지 않은 같은 namespace의 모든 파드가 그 권한을 얻습니다.

클러스터 밖의 파이프라인이 ServiceAccount로 API를 부를 때는 짧은 토큰을 그때그때 받아 씁니다.

```bash
kubectl -n rag create token deployer --duration 15m
```

이 명령은 TokenRequest API로 15분짜리 토큰을 만들어 출력할 뿐, 클러스터에 아무것도 저장하지 않습니다. 이 명령을 실행할 수 있는 계정(`serviceaccounts/token`에 `create` 권한)이 따로 있어야 하므로, 실무에서는 CI 플랫폼의 OIDC 토큰을 API 서버가 직접 믿게 설정해 이 단계를 없애기도 합니다.

## 인가: RBAC의 네 오브젝트

RBAC은 오브젝트 네 개로 이루어집니다. 규칙을 담는 둘과 규칙을 누군가에게 묶는 둘입니다.

| 오브젝트 | 범위 | 하는 일 |
| --- | --- | --- |
| <Term>Role</Term> | namespace 하나 | 그 namespace 안 자원에 대한 규칙 목록 |
| <Term>ClusterRole</Term> | 클러스터 | 규칙 목록. nodes 같은 클러스터 범위 자원도 적을 수 있음 |
| <Term>RoleBinding</Term> | namespace 하나 | Role이나 ClusterRole을 사용자·그룹·ServiceAccount에 묶음. 효력은 그 namespace 안 |
| <Term>ClusterRoleBinding</Term> | 클러스터 | ClusterRole을 묶음. 효력은 모든 namespace와 클러스터 범위 자원 |

규칙은 "허용"만 있고 "금지"는 없습니다. 묶인 규칙을 모두 합친 것이 권한이고 어느 규칙에도 맞지 않으면 거절입니다. 그래서 "모두 허용하되 Secret만 빼기" 같은 규칙은 쓸 수 없고 필요한 것을 하나씩 나열해야 합니다.

### 조합에 따라 달라지는 범위

ClusterRole을 RoleBinding으로 묶는 조합이 헷갈립니다. 이름에 Cluster가 붙어 있지만 RoleBinding으로 묶으면 그 RoleBinding이 있는 namespace 안에서만 통합니다. 다섯 가지 조합을 그림으로 보면 이렇습니다.

<RbacBindingScope />

그림의 줄을 따라가면 규칙이 어디서 효력을 갖는지는 **바인딩 쪽이 정한다**는 것을 알 수 있습니다.

1. **Role + RoleBinding**: 둘 다 `rag`에 있으면 `rag` 안에서만 통합니다. RoleBinding은 같은 namespace의 Role만 가리킬 수 있습니다.
2. **ClusterRole + RoleBinding**: ClusterRole의 규칙을 RoleBinding이 있는 namespace 안으로 좁혀 씁니다. ClusterRole에 nodes 규칙이 있어도 이 조합에서는 효력이 없습니다.
3. **ClusterRole + RoleBinding 여러 개**: 같은 규칙을 여러 namespace에 나눠 줄 때 쓰는 방식입니다.
4. **ClusterRole + ClusterRoleBinding**: 모든 namespace와 클러스터 범위 자원까지 통합니다.
5. **Role + ClusterRoleBinding**: 만들 수 없습니다. ClusterRoleBinding의 `roleRef`는 ClusterRole만 가리킵니다.

3번이 왜 좋은지 작은 숫자로 따져 봅시다. 개발자 그룹 `rag-dev`에게 `rag`, `rag-dev`, `rag-stg` 세 namespace의 읽기 권한을 준다고 합시다. namespace마다 Role을 만들면 Role 3개와 RoleBinding 3개, 모두 6개를 관리해야 하고 읽을 자원이 하나 늘면 Role 3개를 똑같이 고쳐야 합니다. 쿠버네티스에 이미 있는 읽기 전용 ClusterRole `view`를 RoleBinding 3개로 묶으면 새로 만들 것은 3개이고 규칙을 고칠 일도 없습니다. 쿠버네티스는 이런 용도로 쓰라고 `admin`, `edit`, `view` ClusterRole을 미리 넣어 둡니다.

```bash
for ns in rag rag-dev rag-stg; do
  kubectl -n $ns create rolebinding rag-dev-view --clusterrole=view --group=rag-dev
done
```

바인딩의 `roleRef`는 만든 뒤 바꿀 수 없습니다. 다른 역할로 바꾸려면 바인딩을 지우고 다시 만듭니다. 바인딩을 고칠 권한만 가진 사람이 묶인 역할을 몰래 더 큰 역할로 바꾸지 못하게 하려는 설계입니다.

### verbs, resources, subresources

Role의 규칙 한 줄은 이렇게 생겼습니다.

```yaml
rules:
  - apiGroups: ["apps"]               # API group. core group은 빈 문자열 ""
    resources: ["deployments"]        # 자원 이름. 소문자 복수형
    verbs: ["get", "list", "watch", "patch"]
    resourceNames: ["ingest-api"]     # 선택. 특정 이름의 오브젝트로 좁힘
```

`apiGroups`는 자원이 속한 API group입니다. 파드, Service, ConfigMap, Secret, ServiceAccount처럼 `apiVersion: v1`인 자원은 core group이고 빈 문자열 `""`로 적습니다. Deployment, StatefulSet은 `apps`, Job과 CronJob은 `batch`, Ingress와 NetworkPolicy는 `networking.k8s.io`입니다. 어떤 자원이 어느 group에 있고 어떤 verb를 받는지는 클러스터에 물어보는 것이 가장 정확합니다.

```text
$ kubectl api-resources | grep -E '^(NAME|deployments|pods|secrets|cronjobs) '
NAME          SHORTNAMES   APIVERSION   NAMESPACED   KIND
pods          po           v1           true         Pod
secrets                    v1           true         Secret
deployments   deploy       apps/v1      true         Deployment
cronjobs      cj           batch/v1     true         CronJob
```

APIVERSION이 `apps/v1`이면 group은 `apps`, `v1`이면 core group입니다. NAME 칸이 규칙에 적을 소문자 복수형 이름입니다. `-o wide`를 붙이면 자원마다 받는 verb 목록도 나옵니다.

일부 동작은 자원 밑의 <Term>subresource</Term>로 따로 권한을 줍니다. 자원 이름 뒤에 `/`를 붙여 적습니다.

| 하는 일 | 규칙에 적는 것 |
| --- | --- |
| `kubectl logs` | `pods/log`에 `get` |
| `kubectl exec` | `pods/exec`에 `create` |
| `kubectl port-forward` | `pods/portforward`에 `create` |
| `kubectl scale deployment` | `deployments/scale`에 `update` 또는 `patch` |
| 앱이 자기 status만 고칠 때 | `deployments/status` 등 |

`pods`에 `get`을 줬다고 로그까지 보이지는 않습니다. 개발자에게 "파드 목록과 로그는 보되 exec은 못 하게" 하려면 `pods`에 `get`, `list`, `watch`, `pods/log`에 `get`을 주고 `pods/exec`은 빼면 됩니다.

### aggregated ClusterRole

`admin`, `edit`, `view` 같은 기본 ClusterRole은 <Term>aggregated ClusterRole</Term>입니다. 규칙을 직접 적지 않고 특정 label이 붙은 다른 ClusterRole의 규칙을 모아 자기 규칙으로 삼습니다. 컨트롤 플레인이 label을 지켜보다가 새 ClusterRole이 생기면 규칙을 합쳐 넣습니다.

예를 들어 `vector-db`를 운영하는 operator가 `vectorindexes.vectordb.example.com`이라는 CRD(사용자 정의 자원)를 추가했다고 합시다. `view`를 받은 개발자도 이 자원을 읽게 하려면 아래 ClusterRole 하나를 만들면 됩니다. `view`를 직접 고치지 않습니다.

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: vectorindexes-view
  labels:
    rbac.authorization.k8s.io/aggregate-to-view: "true"   # view에 합쳐진다
    rbac.authorization.k8s.io/aggregate-to-edit: "true"   # edit에도
    rbac.authorization.k8s.io/aggregate-to-admin: "true"  # admin에도
rules:
  - apiGroups: ["vectordb.example.com"]
    resources: ["vectorindexes"]
    verbs: ["get", "list", "watch"]
```

같은 방식으로 내 ClusterRole을 aggregated로 만들 수도 있습니다. `aggregationRule.clusterRoleSelectors`에 label 조건을 적고 `rules`는 비워 둡니다. `rules`에 무언가 적어 두면 컨트롤 플레인이 덮어씁니다. CRD 자체는 [API 버전과 CRD](../workloads/api-and-crd.md)에서 다룹니다.

## 예: 배포 파이프라인에 deployments 갱신만 허용하기

앞의 문제점으로 돌아가 파이프라인 계정을 만들어 봅시다. 파이프라인이 하는 일은 두 가지입니다.

1. `kubectl -n rag set image deployment/ingest-api ...`로 이미지 tag 바꾸기 → `deployments`에 `get`, `patch`
2. `kubectl -n rag rollout status deployment/ingest-api`로 배포가 끝나기를 기다리기 → `deployments`에 `get`, `list`, `watch`

`rollout status`는 Deployment 하나를 이름으로 걸러 `list`와 `watch`로 지켜보므로 셋이 다 필요합니다. 매니페스트 파일을 `kubectl apply`로 적용하는 파이프라인이라면 이미 있는 Deployment를 읽고(`get`) 고치므로(`patch`) 같은 목록으로 충분합니다. 새 Deployment를 처음 만드는 일까지 맡기려면 `create`를 더합니다.

```yaml
apiVersion: v1
kind: ServiceAccount
metadata: {name: deployer, namespace: rag}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: {name: deployer, namespace: rag}
rules:
  - apiGroups: ["apps"]
    resources: ["deployments"]
    verbs: ["get", "list", "watch", "patch", "update"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: {name: deployer, namespace: rag}
subjects:
  - kind: ServiceAccount
    name: deployer
    namespace: rag          # ServiceAccount는 namespace를 꼭 적는다
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: deployer
```

명령형으로는 세 줄입니다. `kubectl create role`은 `--resource=deployments`를 보고 API group `apps`를 알아서 채워 줍니다.

```bash
kubectl -n rag create serviceaccount deployer
kubectl -n rag create role deployer --verb=get,list,watch,patch,update --resource=deployments
kubectl -n rag create rolebinding deployer --role=deployer --serviceaccount=rag:deployer
```

이제 관리자 계정으로 `--as`를 붙여 파이프라인 계정의 권한을 미리 확인합니다. `--as`는 다른 사용자인 척 요청을 보내는 <Term>impersonation</Term> 기능이고 관리자 계정에는 이 권한이 있습니다.

```text
$ SA=system:serviceaccount:rag:deployer
$ kubectl auth can-i patch deployments -n rag --as=$SA
yes
$ kubectl auth can-i delete deployments -n rag --as=$SA
no
$ kubectl auth can-i get secrets -n rag --as=$SA
no
$ kubectl auth can-i patch deployments -n kube-system --as=$SA
no
$ kubectl auth can-i create pods -n rag --as=$SA
no
$ kubectl auth can-i --list -n rag --as=$SA
Resources                                       Non-Resource URLs   Resource Names   Verbs
deployments.apps                                []                  []               [get list watch patch update]
selfsubjectreviews.authentication.k8s.io        []                  []               [create]
...
```

`--as`에는 ServiceAccount 이름만(`deployer`) 쓰면 안 되고 `system:serviceaccount:rag:deployer` 전체를 씁니다. 이름만 쓰면 `deployer`라는 사용자를 흉내 낸 것이 되어 엉뚱하게 모두 `no`가 나옵니다.

### 이 권한으로도 남는 구멍

`deployments`에 `patch`를 가진 계정은 이미지 tag만이 아니라 파드 template 전체를 바꿀 수 있습니다. 파이프라인 토큰을 손에 넣은 사람은 template에 `serviceAccountName`을 다른 계정으로 바꾸거나, `rag`의 아무 Secret이나 볼륨으로 붙이거나, `privileged: true` 컨테이너를 넣을 수 있습니다. 공식 문서의 RBAC 권장 사항도 워크로드를 만들 수 있는 권한은 그 namespace의 Secret, ConfigMap, ServiceAccount 권한을 사실상 함께 주는 것이라고 경고합니다.

RBAC은 "어떤 오브젝트를 고칠 수 있나"까지만 정하고 "어떤 내용으로 고칠 수 있나"는 정하지 못합니다. 내용 쪽은 admission에서 막습니다. 파드가 root로 돌거나 특권을 얻지 못하게 하는 방법은 [파드 보안](./pod-security.md)에서 다룹니다. 이미지가 지정한 레지스트리에서만 오게 하는 정책도 그 페이지에 있습니다. 같은 이유로, 믿는 정도가 다른 앱은 namespace를 나눠 두는 것이 안전합니다.

## 흔한 실수

규칙을 잘못 적어도 API 서버는 대부분 오류를 내지 않습니다. 맞는 규칙이 없을 뿐이라 나중에 `forbidden`으로 나타납니다.

- **API group을 비워 둠**: `apiGroups: [""]`에 `resources: ["deployments"]`를 적으면 core group에서 deployments를 찾으므로 아무것도 허용하지 않습니다. Deployment는 `apps`입니다. 반대로 pods를 `apps`에 적어도 마찬가지입니다.
- **단수형이나 Kind 이름을 씀**: `resources: ["Deployment"]`나 `["deployment"]`는 저장은 되지만 맞는 요청이 없습니다. 소문자 복수형 `deployments`를 씁니다.
- **ServiceAccount의 namespace를 빼먹음**: ClusterRoleBinding의 `subjects`에서 ServiceAccount의 `namespace`를 빼면 API 서버가 받아 주지 않습니다. RoleBinding에서는 받아 주되 바인딩이 있는 namespace의 ServiceAccount로 칩니다. `ci` namespace의 ServiceAccount를 `rag`의 RoleBinding에 묶으면서 `namespace: ci`를 빼면, 있지도 않은 `rag`의 같은 이름 계정에 권한이 갑니다. 명령형에서는 `--serviceaccount=ci:deployer`처럼 `namespace:이름` 꼴이어야 합니다.
- **바인딩을 엉뚱한 namespace에 만듦**: `-n`을 빼고 `kubectl create rolebinding`을 하면 현재 context의 namespace(흔히 `default`)에 생깁니다. `kubectl get rolebinding -A | grep deployer`로 어디 생겼는지 봅니다.
- **subresource를 잊음**: `pods`에 `get`을 주고 `kubectl logs`가 안 된다고 찾아다닙니다. `pods/log`가 따로 있습니다.
- **`*`로 때움**: `verbs: ["*"]`, `resources: ["*"]`는 나중에 생기는 자원과 verb까지 자동으로 허용합니다. 당장 편해도 권한이 계속 커집니다.

## 시험에서는

2026년 12월 기준 CNCF 커리큘럼(쿠버네티스 v1.37)에서 CKA는 "Manage role based access control (RBAC)"을, CKAD는 "Understand authentication, authorization and admission control"과 "Understand ServiceAccounts"를 다룹니다. 시험 문제는 대개 "namespace X에 ServiceAccount를 만들고 Y만 할 수 있게 하라"이거나 "이 파드가 API 호출에 실패한다. 고쳐라" 꼴입니다. YAML을 처음부터 쓰지 말고 명령형으로 만듭니다.

```bash
kubectl -n rag create sa deployer
kubectl -n rag create role deployer --verb=get,list,watch,patch --resource=deployments
kubectl -n rag create rolebinding deployer --role=deployer --serviceaccount=rag:deployer
kubectl create clusterrole node-reader --verb=get,list,watch --resource=nodes
kubectl create clusterrolebinding minji-node-reader --clusterrole=node-reader --user=minji
kubectl -n rag set serviceaccount deployment/agent-api agent-api   # 파드 template의 serviceAccountName 바꾸기
kubectl auth can-i patch deployments -n rag --as=system:serviceaccount:rag:deployer
kubectl explain role.rules        # 필드 이름이 기억나지 않을 때
```

시험장에서 자주 틀리는 곳은 이렇습니다.

- **`--serviceaccount` 형식**: `rag:deployer`처럼 namespace를 앞에 붙입니다. `--serviceaccount=deployer`는 오류입니다.
- **`-n` 누락**: Role과 RoleBinding은 문제에서 말한 namespace에 만들어야 합니다. 문제마다 context가 바뀌니 `kubectl config use-context`부터 합니다.
- **`--resource`에 group이 겹치는 이름**: 같은 이름의 자원이 여러 group에 있으면 `deployments.apps`처럼 group까지 적습니다.
- **확인을 건너뜀**: 마지막에 `kubectl auth can-i ... --as=...`로 yes와 no를 하나씩 확인하면 실수가 바로 드러납니다.
- **CSR 승인**: 사용자 인증서 문제가 나오면 `kubectl certificate approve <이름>`을 잊지 않습니다.

## 정리

1. API 서버는 요청마다 인증(누구인가, 실패하면 401) → 인가(해도 되나, 실패하면 403) → admission 순으로 처리
2. 사용자는 오브젝트가 아니라 자격 증명에서 읽어 낸 이름
   - 클라이언트 인증서는 CN이 사용자, O가 그룹. 인증서는 폐기할 수 없으니 짧게 발급
   - 새 사용자 인증서는 CertificateSigningRequest를 올리고 `kubectl certificate approve`로 승인
   - 사람이 많으면 OIDC로 회사 로그인과 묶음
3. ServiceAccount는 namespace에 속한 오브젝트이고 `system:serviceaccount:<ns>:<이름>`으로 보임
   - 파드에는 1시간짜리 projected token이 자동으로 붙고 kubelet이 갈아 끼움
   - API를 쓰지 않는 앱은 `automountServiceAccountToken: false`. 파드 값이 ServiceAccount 값보다 우선
4. RBAC은 허용 규칙만 있음. Role·ClusterRole은 규칙, RoleBinding·ClusterRoleBinding은 묶기
   - 범위는 바인딩이 정함. ClusterRole + RoleBinding은 그 namespace 안에서만
   - Role을 ClusterRoleBinding으로 묶을 수 없음. `roleRef`는 바꿀 수 없음
5. 규칙은 apiGroups(core는 `""`, Deployment는 `apps`), 소문자 복수형 resources, verbs. 로그·exec 같은 subresource는 따로
6. `kubectl auth can-i ... --as=system:serviceaccount:<ns>:<이름>`으로 권한을 미리 확인
7. Deployment를 고칠 권한은 파드 내용까지 바꾸는 권한. 내용은 admission으로 막음

## 퀴즈

<Quiz items={[
  {ask: '개발자 그룹 rag-dev에게 ClusterRole edit를 주려고 namespace rag에 RoleBinding을 만들었습니다(roleRef: ClusterRole edit, subject: Group rag-dev). 이 그룹은 어디서 edit 권한을 갖습니까?', opts: ['모든 namespace에서 갖는다. ClusterRole이기 때문이다', 'rag namespace 안에서만 갖는다', '아무 곳에서도 갖지 못한다. RoleBinding은 Role만 가리킬 수 있다'], ans: 1, why: 'ClusterRole을 RoleBinding으로 묶으면 그 RoleBinding이 있는 namespace 안에서만 규칙이 통합니다. 범위는 바인딩이 정합니다. RoleBinding은 같은 namespace의 Role이나 ClusterRole을 가리킬 수 있습니다.'},
  {ask: 'Role에 rules: [{apiGroups: [""], resources: ["deployments"], verbs: ["get", "patch"]}]를 적고 ServiceAccount deployer에 묶었습니다. kubectl auth can-i patch deployments -n rag --as=system:serviceaccount:rag:deployer 의 결과는?', opts: ['yes', 'no, deployments는 apps group에 있어서 이 규칙에 맞지 않는다', 'Role을 만들 때 API 서버가 오류를 낸다'], ans: 1, why: '빈 문자열 ""는 core group입니다. Deployment는 apps group이므로 이 규칙에 맞는 요청이 없습니다. API 서버는 이런 규칙도 그대로 저장하므로 오류 없이 만들어지고, 권한 확인 때 no가 나옵니다.'},
  {ask: 'namespace rag의 파드가 serviceAccountName 없이 떠 있고, 누군가 rag의 default ServiceAccount에 Secret 읽기 권한을 묶었습니다. 이때 생기는 일로 맞는 것은?', opts: ['serviceAccountName을 적지 않은 rag의 모든 파드가 Secret을 읽을 수 있게 된다', 'default ServiceAccount에는 권한을 묶을 수 없다', '이미 떠 있는 파드는 토큰이 없어서 영향이 없다'], ans: 0, why: 'serviceAccountName을 적지 않은 파드는 default ServiceAccount로 돌고, 기본으로 그 토큰이 파드에 붙습니다. 그래서 default에 준 권한은 그 namespace의 그런 파드 전부가 얻습니다. 권한이 필요한 앱은 전용 ServiceAccount를 만들어 거기에만 줍니다.'},
]} />

## 영상으로 보기

- [Understand Role Based Access Control in Kubernetes](https://www.youtube.com/watch?v=G3R24JSlGjY): Microsoft Azure, 약 7분, 영어

<details>
<summary>더 깊이: 권한 상승 방지, resourceNames의 함정, 토큰 갱신 시점, 인가 모드, 참고한 공식 문서</summary>

**escalate와 bind**: RBAC은 자기가 갖지 않은 권한을 남에게 주지 못하게 막습니다. Role을 만들거나 고치려면 그 Role에 적는 권한을 내가 이미 갖고 있거나, `roles`·`clusterroles`에 `escalate` verb가 있어야 합니다. 바인딩을 만들 때도 묶을 역할의 권한을 내가 갖고 있거나 그 역할에 `bind` verb가 있어야 합니다. 그래서 `escalate`와 `bind`는 사실상 관리자 권한이니 함부로 주지 않습니다. 팀 리더에게 "자기 namespace에서 view와 edit만 나눠 줄 수 있게" 하려면 `clusterroles`에 `bind`를 주되 `resourceNames: ["view", "edit"]`로 좁힙니다.

**resourceNames의 함정**: `resourceNames`로 이름을 좁히면 `create`와 `deletecollection`에는 효력이 없습니다(만들기 전에는 이름을 모르기 때문). `list`와 `watch`를 이름으로 좁히면 클라이언트가 `--field-selector=metadata.name=...`을 붙여 요청해야 통과합니다. `kubectl rollout status`는 내부에서 이 필터를 붙이므로 파이프라인 Role에 `resourceNames: ["ingest-api", "agent-api"]`를 더해도 동작하지만 `kubectl get deployments` 같은 전체 목록 조회는 거절됩니다.

**토큰 갱신 시점**: projected token을 직접 설정해 `expirationSeconds`를 주면, kubelet은 토큰이 수명의 80%를 넘었거나 24시간이 지났을 때 새로 받습니다. 수명이 3600초면 2880초(48분) 무렵에 바꿉니다. 앱은 파일을 다시 읽어야 새 토큰을 씁니다. 공식 클라이언트 라이브러리는 이를 알아서 합니다. 하지만 직접 짠 코드가 기동 때 토큰을 한 번 읽어 변수에 담아 두면 1시간 뒤부터 401을 받습니다.

**옛 Secret 토큰 정리**: 1.24 전에 자동으로 만들어진 Secret 기반 토큰은 1.29부터 1년 동안 쓰이지 않으면 무효로 표시되고 다시 1년이 지나면 지워집니다.

**인가 모드**: API 서버는 `--authorization-mode`(또는 `--authorization-config` 설정 파일)에 적은 순서대로 인가 모듈에 묻습니다. kubeadm 기본은 `Node,RBAC`입니다. Node 모드는 kubelet이 자기 노드의 파드와 관련된 Secret, ConfigMap만 읽게 하는 전용 인가기이고 나머지는 RBAC이 맡습니다. 회사 권한 시스템에 물어보는 Webhook 모드를 더할 수도 있습니다.

**impersonation 권한**: `--as`가 동작하려면 요청자에게 `users`, `groups`, `serviceaccounts`에 대한 `impersonate` verb가 있어야 합니다. cluster-admin에는 있고 보통 사용자에게는 없습니다. 그래서 일반 개발자는 `kubectl auth can-i --as`로 남의 권한을 확인할 수 없습니다.

**kubectl auth reconcile**: RBAC 매니페스트를 apply로 적용하면 `roleRef`가 다를 때 실패합니다. `kubectl auth reconcile -f rbac.yaml`은 빠진 규칙과 subject를 채우고 필요하면 바인딩을 지웠다 다시 만듭니다.

참고한 공식 문서 (2026년 12월 확인, 쿠버네티스 v1.37 문서)

- RBAC: https://kubernetes.io/docs/reference/access-authn-authz/rbac/
- RBAC 권장 사항(워크로드 생성 권한의 위험): https://kubernetes.io/docs/concepts/security/rbac-good-practices/
- 인가 개요(HTTP 메서드와 verb): https://kubernetes.io/docs/reference/access-authn-authz/authorization/
- 인증(사용자, 인증서 CN/O, OIDC, 설정 파일, 폐기 미지원): https://kubernetes.io/docs/reference/access-authn-authz/authentication/
- CSR로 클라이언트 인증서 발급: https://kubernetes.io/docs/tasks/tls/certificate-issue-client-csr/
- CertificateSigningRequest: https://kubernetes.io/docs/reference/access-authn-authz/certificate-signing-requests/
- ServiceAccount 개념: https://kubernetes.io/docs/concepts/security/service-accounts/
- ServiceAccount 관리(projected token, admission controller, 옛 토큰 정리): https://kubernetes.io/docs/reference/access-authn-authz/service-accounts-admin/
- 파드에 ServiceAccount 설정(automount 우선순위, 토큰 갱신 시점): https://kubernetes.io/docs/tasks/configure-pod-container/configure-service-account/
- kubeadm 구현 세부(admin.conf와 super-admin.conf): https://kubernetes.io/docs/reference/setup-tools/kubeadm/implementation-details/
- kubectl auth can-i: https://kubernetes.io/docs/reference/kubectl/generated/kubectl_auth/kubectl_auth_can-i/
- kubectl create token: https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_token/
- CKA·CKAD 커리큘럼(v1.37): https://github.com/cncf/curriculum

</details>
