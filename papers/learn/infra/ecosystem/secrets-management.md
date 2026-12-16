---
title: 비밀값 관리 (secrets management)
sidebar_position: 10
sidebar_custom_props:
  short: 비밀값 관리
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import SecretsManagementGitGap from '@site/src/components/viz/infra/eco/SecretsManagementGitGap';
import SecretsManagementPaths from '@site/src/components/viz/infra/eco/SecretsManagementPaths';
import Term from '@site/src/components/Term';

비밀값 관리는 비밀번호, API 토큰, 레지스트리 계정 같은 값을 어디에 두고 누가 어떤 경로로 클러스터에 넣을지 정하는 일입니다. 쿠버네티스에는 Secret 오브젝트가 있지만 그 Secret을 어디서 만들고 어떻게 git과 맞출지는 정해 주지 않습니다. 이 빈자리를 <Term>Sealed Secrets</Term>, <Term>SOPS</Term>, <Term>External Secrets Operator</Term>, <Term>Vault</Term> 같은 도구가 채웁니다. 2026년 12월 기준으로 정리했습니다.

예제 시스템에서는 이런 값이 비밀값입니다.

- **`ingest-api-auth`**: 외부 시스템(EAI)이 `ingest-api`를 부를 때 쓰는 계정 `INGEST_AUTH_USERNAME`, `INGEST_AUTH_PASSWORD`
- **`registry-auth`**: 노드가 `registry.example.com`에서 이미지를 받을 때 쓰는 레지스트리 계정
- **지금 만드는 법**: 매니페스트 없이 `kubectl -n rag create secret generic ingest-api-auth --from-literal=...`을 손으로 실행

Secret 자체가 처음이라면 [설정과 비밀값](../kubernetes/configmap-secret.md)을 먼저 보면 좋습니다. 이 페이지는 그 Secret을 git 기반 배포와 함께 운영하는 방법을 다룹니다.

## 문제점

[Argo CD와 GitOps](./argocd.md)를 도입하면 규칙이 하나 생깁니다. 클러스터에 있어야 할 것은 모두 git에 있고 클러스터는 git을 따라간다는 규칙입니다. Deployment, Service, ConfigMap은 이 규칙에 잘 맞습니다. Secret은 맞지 않습니다. 아래 그림이 그 빈자리입니다.

<SecretsManagementGitGap />

그림 왼쪽 저장소에는 매니페스트 세 개가 있고 Secret만 빠져 있습니다. 운영 클러스터에서는 누군가 예전에 `kubectl create secret`을 손으로 실행해 두었기 때문에 문제가 드러나지 않습니다. 오른쪽처럼 새 클러스터에 같은 저장소를 동기화하면 Deployment는 생기지만 `envFrom`이 가리키는 `ingest-api-auth`가 없어서 파드가 `CreateContainerConfigError`에 머뭅니다. 재해 복구 훈련이나 클러스터 이전 때 처음 알게 되는 경우가 많습니다.

빠진 Secret을 그냥 git에 넣으면 더 나빠집니다. Secret 매니페스트의 값은 <Term>base64</Term>일 뿐이라 `base64 -d` 한 번이면 평문이 나옵니다. git 기록은 파일을 지워도 남으므로 한 번 커밋한 비밀번호는 저장소를 읽을 수 있는 모든 사람과 저장소 사본에 영원히 남습니다.

손으로 만드는 방식에는 다른 문제도 있습니다.

- **누가 언제 바꿨는지 모릅니다.** `kubectl edit secret`으로 바꾼 기록은 git에 남지 않습니다.
- **환경 사이에 값이 어긋납니다.** 개발 클러스터와 운영 클러스터에 같은 이름의 Secret을 따로 만들다 보면 키 이름이 하나 다른 일이 생깁니다.
- **회전(rotation)이 어렵습니다.** 비밀번호를 주기적으로 바꾸려면 사람이 매번 명령을 실행하고 파드를 다시 띄워야 합니다.

풀어야 할 질문은 "git에 무엇을 두면 평문을 두지 않고도 클러스터가 Secret을 다시 만들 수 있는가"입니다.

## 세 갈래의 해법

도구는 많지만 git에 무엇을 두느냐로 나누면 세 갈래입니다. 그림의 세 줄이 각각 한 갈래이고 줄마다 평문이 존재하는 곳과 열쇠를 쥔 곳이 다릅니다.

<SecretsManagementPaths />

1. **암호문을 git에 둔다.** 값을 암호화한 파일을 커밋하고 클러스터 안의 무언가가 풀어서 Secret을 만듭니다. Sealed Secrets와 SOPS가 여기에 속합니다. 열쇠는 클러스터(또는 KMS)에 있습니다.
2. **참조만 git에 둔다.** git에는 "AWS Secrets Manager의 `rag/ingest-api` 항목을 `ingest-api-auth`라는 Secret으로 만들어라" 같은 설명만 두고 값은 외부 비밀 저장소에 둡니다. External Secrets Operator가 대표입니다.
3. **파드가 직접 받는다.** 쿠버네티스 Secret을 거치지 않고 파드 안에 파일로 비밀값을 넣습니다. Vault Agent Injector와 Secrets Store CSI Driver가 이 방식입니다.

아래에서 하나씩 보고 마지막에 고르는 기준을 표로 모읍니다.

## Sealed Secrets: 클러스터 열쇠로 잠근 봉투

Sealed Secrets는 클러스터에 컨트롤러를 하나 설치하고 그 컨트롤러만 풀 수 있게 암호화한 `SealedSecret`을 git에 두는 도구입니다. 컨트롤러는 설치될 때 RSA 키 쌍을 만들어 개인키는 `kube-system`의 Secret으로 숨기고 공개키는 인증서로 내줍니다. 개발자는 공개키로 잠그기만 하고 풀 수는 없습니다.

```bash
# 1. 평소처럼 Secret을 만들되 클러스터에 넣지 않고 YAML로만 뽑는다
kubectl -n rag create secret generic ingest-api-auth \
  --from-literal=INGEST_AUTH_USERNAME=eai \
  --from-literal=INGEST_AUTH_PASSWORD='s3cr3t!' \
  --dry-run=client -o yaml > /tmp/ingest-api-auth.yaml

# 2. kubeseal이 컨트롤러의 공개키로 암호화한다
kubeseal --format yaml < /tmp/ingest-api-auth.yaml > deploy/rag/ingest-api-auth.sealed.yaml
rm /tmp/ingest-api-auth.yaml          # 평문 파일은 지운다
```

커밋하는 파일은 이렇게 생겼습니다.

```yaml
apiVersion: bitnami.com/v1alpha1
kind: SealedSecret
metadata: {name: ingest-api-auth, namespace: rag}
spec:
  encryptedData:
    INGEST_AUTH_USERNAME: AgBy8hCi...   # 실제로는 수백 글자
    INGEST_AUTH_PASSWORD: AgCtr3Kd...
  template:
    metadata: {name: ingest-api-auth, namespace: rag}
    type: Opaque
```

Argo CD가 이 파일을 클러스터에 적용하면 컨트롤러가 개인키로 풀어 같은 이름의 Secret `ingest-api-auth`를 만듭니다. 파드 쪽 매니페스트(`envFrom.secretRef`)는 바꿀 것이 없습니다.

**범위(scope)가 이름과 namespace를 묶습니다.** 기본값 `strict`에서는 암호화할 때 Secret 이름과 namespace가 암호문에 함께 들어갑니다. 그래서 위 파일의 `namespace`를 `rag-dev`로 고쳐 다른 곳에 적용하면 컨트롤러가 풀지 못하고 오류를 남깁니다. 누군가 저장소의 SealedSecret을 복사해 자기 namespace에 적용해서 값을 꺼내는 일을 막는 장치입니다. `--scope namespace-wide`는 같은 namespace 안에서 이름을 바꿀 수 있게, `--scope cluster-wide`는 어디서든 풀 수 있게 풀어 줍니다. 범위를 넓힐수록 그 장치가 약해지므로 기본값을 씁니다.

**개인키를 잃으면 저장소의 모든 SealedSecret이 쓸모없어집니다.** 클러스터를 새로 만들면 컨트롤러도 새 키를 만들고 옛 키로 잠근 파일은 하나도 풀리지 않습니다. 그림 첫째 줄의 열쇠가 클러스터 안에만 있다는 뜻이 이것입니다. 재해 복구를 생각하면 키를 따로 백업해야 합니다.

```bash
# 컨트롤러가 쓰는 모든 키를 파일로 (이 파일 자체가 최고 등급 비밀값이다)
kubectl -n kube-system get secret -l sealedsecrets.bitnami.com/sealed-secrets-key -o yaml > sealed-secrets-keys.yaml
```

컨트롤러는 30일마다 새 키를 만들어 목록에 더하고 옛 키는 지우지 않습니다. 새로 잠그는 파일은 최신 키를 쓰고 옛 파일은 옛 키로 계속 풀립니다. 이것은 열쇠를 바꾸는 일일 뿐 비밀번호 자체를 바꾸는 일이 아닙니다. 공식 문서도 키 갱신이 실제 비밀값 회전을 대신하지 못한다고 적습니다. 키가 샜다면 저장소에 남은 모든 옛 암호문이 풀린다고 보고 비밀번호를 바꿔야 합니다.

현재 상태: 저장소는 `bitnami-labs/sealed-secrets`(Apache-2.0)이고 2026년 10월 v0.41.2가 나왔습니다. 컨트롤러 이미지는 `docker.io/bitnami/sealed-secrets-controller`입니다. CNCF 프로젝트는 아닙니다.

## SOPS: 값만 암호화한 YAML

<Term>SOPS</Term>는 YAML·JSON 파일에서 키 이름은 그대로 두고 값만 암호화하는 CLI 도구입니다. 열쇠로는 <Term>age</Term> 키, 클라우드 KMS(AWS KMS, GCP KMS, Azure Key Vault), PGP, Vault를 쓸 수 있습니다. 쿠버네티스 전용이 아니라 아무 설정 파일에나 쓰입니다.

저장소 맨 위에 규칙 파일을 두면 어떤 파일의 어떤 필드를 어떤 열쇠로 잠글지 정해집니다.

```yaml
# .sops.yaml
creation_rules:
  - path_regex: deploy/.*/secrets/.*\.yaml$
    encrypted_regex: ^(data|stringData)$          # 이 필드 아래 값만 암호화
    age: age1q7x0...k3m                             # 공개키 (팀 수만큼 여러 개 가능)
```

```bash
sops --encrypt --in-place deploy/rag/secrets/ingest-api-auth.yaml
```

암호화한 파일은 키 이름이 보여서 리뷰할 때 "비밀번호 키가 추가됐다"는 것까지는 diff로 알 수 있습니다.

```yaml
apiVersion: v1
kind: Secret
metadata: {name: ingest-api-auth, namespace: rag}
type: Opaque
stringData:
  INGEST_AUTH_USERNAME: ENC[AES256_GCM,data:Zm9v...,type:str]
  INGEST_AUTH_PASSWORD: ENC[AES256_GCM,data:YmFy...,type:str]
sops:
  age: [{recipient: age1q7x0...k3m, enc: "-----BEGIN AGE ENCRYPTED FILE-----..."}]
  mac: ENC[AES256_GCM,data:...]       # 파일이 바뀌지 않았는지 확인하는 값
```

누가 이 파일을 푸느냐가 GitOps 도구마다 다릅니다.

- **Flux**: kustomize-controller가 SOPS를 직접 지원합니다. `Kustomization`에 `decryption: {provider: sops, secretRef: {name: sops-age}}`를 적고 age 개인키를 `sops-age` Secret으로 넣어 두면 적용하기 직전에 풉니다.
- **Argo CD**: 기본 기능에 SOPS 해독이 없어서 KSOPS나 helm-secrets 같은 플러그인을 붙여 매니페스트를 만드는 단계에서 풉니다. Argo CD 공식 문서는 이렇게 매니페스트 생성 단계에서 비밀값을 끼워 넣는 방식을 권하지 않습니다. 렌더링 결과가 Argo CD의 Redis 캐시에 평문으로 남고 Argo CD 자체가 비밀값을 알게 되기 때문입니다.

현재 상태: 2023년 CNCF Sandbox 프로젝트가 되면서 저장소가 `getsops/sops`(MPL-2.0)로 옮겨졌고 2026년 7월 v3.13.3이 최신입니다.

## External Secrets Operator: 외부 저장소에서 끌어오기

<Term>External Secrets Operator</Term>(ESO)는 값을 git에 두지 않습니다. 값은 AWS Secrets Manager, GCP Secret Manager, Azure Key Vault, Vault 같은 외부 비밀 저장소에 두고 git에는 "어느 저장소의 어느 항목을 어떤 Secret으로 만들라"는 오브젝트만 둡니다. 오퍼레이터가 그 설명을 읽고 주기적으로 값을 가져와 쿠버네티스 Secret을 만들거나 고칩니다.

오브젝트는 두 층입니다.

- **`SecretStore`**: 외부 저장소에 어떻게 접속하는지(주소, 리전, 인증 방법). namespace에 속합니다. 클러스터 전체에서 함께 쓰려면 `ClusterSecretStore`를 씁니다.
- **`ExternalSecret`**: 그 저장소의 어떤 항목을 어떤 Secret으로 만들지.

EKS에서 AWS Secrets Manager를 쓰는 예입니다. 접속 인증은 ServiceAccount에 IAM 역할을 연결하는 방식이라 액세스 키를 어디에도 적지 않습니다.

```yaml
apiVersion: external-secrets.io/v1
kind: SecretStore
metadata: {name: aws-sm, namespace: rag}
spec:
  provider:
    aws:
      service: SecretsManager
      region: ap-northeast-2
      auth:
        jwt:
          serviceAccountRef: {name: eso-reader}   # IAM 역할이 연결된 ServiceAccount
---
apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata: {name: ingest-api-auth, namespace: rag}
spec:
  refreshInterval: 1h                  # 1시간마다 다시 읽음 (기본값도 1h)
  secretStoreRef: {name: aws-sm, kind: SecretStore}
  target:
    name: ingest-api-auth              # 만들 Secret 이름 (파드가 envFrom으로 가리키는 이름)
    creationPolicy: Owner              # ExternalSecret을 지우면 Secret도 지움
  data:
    - secretKey: INGEST_AUTH_USERNAME
      remoteRef: {key: rag/ingest-api, property: username}
    - secretKey: INGEST_AUTH_PASSWORD
      remoteRef: {key: rag/ingest-api, property: password}
```

AWS 쪽 항목 `rag/ingest-api`에는 `{"username": "eai", "password": "..."}` 같은 JSON이 들어 있고 `property`가 그 안의 필드를 고릅니다. 결과로 `rag` namespace에 보통의 Secret `ingest-api-auth`가 생기고 상태는 `kubectl -n rag get externalsecret`의 `STATUS`(`SecretSynced`)와 `READY`로 확인합니다.

`refreshInterval`은 외부 값이 바뀐 뒤 Secret에 반영되기까지 걸리는 최대 시간입니다. `0`으로 두면 처음 한 번만 만들고 다시 읽지 않습니다. 짧게 잡을수록 반영은 빠르지만 외부 저장소 API 호출이 늘어납니다. ExternalSecret 100개를 1분 주기로 돌리면 한 시간에 6,000번을 부르게 되고 AWS Secrets Manager는 호출 건수로 요금을 매깁니다.

**ClusterSecretStore는 권한 경계를 흐립니다.** `ClusterSecretStore` 하나에 넓은 IAM 권한을 주면 어느 namespace에서든 ExternalSecret만 만들면 그 권한으로 읽을 수 있는 값을 모두 꺼낼 수 있습니다. 팀마다 namespace를 나눈 클러스터라면 namespace별 `SecretStore`와 그 namespace 항목만 읽는 IAM 역할을 짝지어 둡니다. ClusterSecretStore를 쓰더라도 `spec.conditions`로 쓸 수 있는 namespace를 제한합니다.

현재 상태: CNCF Sandbox 프로젝트이고 Apache-2.0입니다. 2025년 8월 유지보수 인력 부족으로 릴리스를 멈췄다가 새 유지보수자들이 들어오면서 재개했고 2025년 11월 v1.0, 2026년 2월 v2.0을 거쳐 2026년 11월 v2.15.0이 나왔습니다. API 그룹은 `external-secrets.io/v1`입니다. 예전 글에 나오는 `v1beta1`은 쓰지 않습니다.

## Vault: 저장소이자 발급기

<Term>Vault</Term>는 비밀값을 저장하는 서버이면서 요청이 올 때마다 짧게 쓰고 버리는 자격 증명을 새로 만들어 주는 발급기입니다. 예를 들어 데이터베이스 엔진을 켜 두면 `agent-api`가 접속할 때마다 유효 시간 1시간짜리 DB 계정을 새로 받습니다. 그 계정이 새도 한 시간 뒤에는 쓸모가 없습니다. 이런 동적 비밀값은 앞의 세 도구에는 없는 기능입니다.

파드가 쿠버네티스 ServiceAccount 토큰으로 Vault에 로그인하고 값을 받는 길은 세 가지입니다.

| 방식 | 하는 일 | 값이 놓이는 곳 |
| --- | --- | --- |
| Vault Agent Injector | 파드 생성 요청을 가로채 vault-agent 컨테이너를 끼워 넣음 | 파드 안 `/vault/secrets/` 아래 파일 |
| Secrets Store CSI Driver + Vault provider | CSI 볼륨을 붙일 때 Vault에서 값을 받아 파일로 씀 | 파드에 붙은 볼륨 파일, 원하면 Secret으로도 복사 |
| ESO 또는 Vault Secrets Operator | Vault 값을 읽어 쿠버네티스 Secret을 만듦 | 보통의 Secret |

Agent Injector는 annotation만 달면 됩니다.

```yaml
  template:
    metadata:
      labels: {app: ingest-api}
      annotations:
        vault.hashicorp.com/agent-inject: "true"
        vault.hashicorp.com/role: ingest-api                       # Vault 쪽 쿠버네티스 인증 역할
        vault.hashicorp.com/agent-inject-secret-auth.env: secret/data/rag/ingest-api
        vault.hashicorp.com/agent-inject-template-auth.env: |
          {{- with secret "secret/data/rag/ingest-api" -}}
          INGEST_AUTH_USERNAME={{ .Data.data.username }}
          INGEST_AUTH_PASSWORD={{ .Data.data.password }}
          {{- end }}
```

이렇게 하면 파드 안에 `/vault/secrets/auth.env` 파일이 생깁니다. 환경변수가 아니라 파일이므로 앱이 이 파일을 읽도록 고쳐야 합니다. 예제 `ingest-api`는 `os.environ`에서 계정을 읽고 없으면 기동을 거부하므로 시작 스크립트에서 이 파일을 `source`하거나 설정 로더를 바꿔야 합니다. 이 비용 때문에 앱을 고치기 싫으면 세 번째 방식(Secret으로 동기화)을 고릅니다.

Secrets Store CSI Driver는 `kubernetes-sigs` 프로젝트이고 2026년 11월 v1.6.2가 최신입니다. 볼륨으로만 받으면 값이 etcd에 저장되지 않는다는 장점이 있습니다. 다만 값이 바뀌었을 때 볼륨 파일을 갱신하는 자동 회전 기능은 2026년 12월 기준으로도 알파이고 기본으로 꺼져 있습니다(`--enable-secret-rotation`, 확인 주기 기본 2분).

**라이선스가 바뀌었습니다.** 2023년 8월 발표에 따라 Vault는 1.15부터 MPL-2.0이 아니라 Business Source License 1.1로 배포되고 2025년 IBM이 HashiCorp를 인수한 뒤 라이선스 주체도 IBM으로 바뀌었습니다. 회사 내부에서 쓰는 것은 허용되지만 Vault를 서비스로 되파는 경쟁 용도는 막혀 있습니다. 이 변경에 맞서 Linux Foundation 산하 OpenSSF에서 MPL-2.0 포크 OpenBao가 나왔고 2026년 11월 v2.7.3까지 릴리스됐습니다. 2026년 12월 기준 Vault 최신은 v2.2.2입니다. 새로 도입한다면 사내 법무 기준에 따라 둘 중 하나를 고릅니다.

## etcd 저장 암호화와의 관계

지금까지 본 도구 대부분은 git 쪽과 공급 경로를 지킵니다. Sealed Secrets, SOPS, ESO는 결국 클러스터 안에 보통의 Secret을 만들고 그 Secret은 API 서버를 거쳐 <Term>etcd</Term>에 저장됩니다. 기본 설정의 etcd에는 Secret이 암호화되지 않은 채 들어갑니다. etcd 백업 파일이나 디스크를 가져간 사람은 git을 아무리 잘 지켜도 값을 읽습니다.

그래서 클러스터 쪽에서는 따로 API 서버의 저장 시 암호화(encryption at rest)를 켭니다. API 서버에 `--encryption-provider-config`로 아래 파일을 주면 첫 번째 provider로 암호화해서 쓰고 읽을 때는 목록 순서대로 풀어 봅니다.

```yaml
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
  - resources: [secrets]
    providers:
      - kms:
          apiVersion: v2                     # KMS v2: 1.29부터 stable
          name: cloud-kms
          endpoint: unix:///var/run/kmsplugin/socket.sock
      - identity: {}                         # 켜기 전에 평문으로 저장된 Secret을 읽기 위한 자리
```

KMS provider는 <Term>봉투 암호화</Term>를 씁니다. Secret은 데이터 키로 암호화하고 데이터 키는 클러스터 밖 KMS에 있는 키로 한 번 더 암호화해서 함께 저장합니다. 그래서 etcd만 빼 가서는 풀 수 없습니다. KMS v1은 1.28부터 deprecated이고 1.29부터 기본으로 꺼져 있으니 새로 구성한다면 v2를 씁니다. 매니지드 쿠버네티스(EKS, GKE, AKS)는 이 설정을 콘솔이나 옵션 하나로 켜게 해 둡니다.

정리하면 두 층은 서로 대신하지 못합니다.

- **git·공급 경로 보호** (Sealed Secrets, SOPS, ESO, Vault): 저장소와 배포 경로에서 평문이 새지 않게 함
- **etcd 저장 보호** (EncryptionConfiguration, KMS v2): 클러스터에 들어온 뒤 저장 매체에서 새지 않게 함

CSI 볼륨으로만 받고 Secret 동기화를 끄면 etcd에 값이 들어가지 않으므로 두 번째 층의 부담이 줄어듭니다. 이 설정은 [컨트롤 플레인 구조](../cluster/architecture.md)와 [etcd 백업과 복구](../cluster/etcd-backup.md)에서 클러스터 쪽 관점으로 다시 나옵니다.

## 값을 바꿨을 때 파드에 닿기까지

비밀번호를 바꾸는 날 가장 많이 생기는 사고는 "외부 저장소의 값은 바꿨는데 파드는 옛 값을 쓴다"입니다. 원인은 두 구간에 있습니다. 외부 저장소에서 Secret까지, 그리고 Secret에서 프로세스까지.

두 번째 구간은 도구와 관계없이 쿠버네티스 규칙을 따릅니다. [설정과 비밀값](../kubernetes/configmap-secret.md)에서 본 대로 `envFrom`으로 넣은 값은 파드를 새로 띄워야 바뀌고, 디렉터리로 붙인 볼륨 파일은 kubelet이 시간이 지나 바꾸고, `subPath` 파일은 바뀌지 않습니다. 예제 `ingest-api`는 `envFrom`을 쓰므로 Secret이 바뀌어도 누군가 `rollout restart`를 해야 합니다.

이 재시작을 자동으로 해 주는 작은 컨트롤러가 <Term>Reloader</Term>(Stakater)입니다. Deployment에 annotation을 달아 두면 그 Secret이 바뀔 때 롤링 재시작을 겁니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ingest-api
  namespace: rag
  annotations:
    secret.reloader.stakater.com/reload: "ingest-api-auth"   # 이 Secret이 바뀌면 재시작
```

이제 EAI 담당자와 `INGEST_AUTH_PASSWORD`를 바꾸기로 한 날을 따라가 봅니다. ESO의 `refreshInterval`은 `1h`, 마지막 동기화는 09:20, `ingest-api`는 레플리카 2개이고 새 파드 하나가 Ready가 되는 데 1분 걸립니다.

| 시각 | 일어나는 일 | 파드가 받아 주는 비밀번호 |
| --- | --- | --- |
| 10:00 | AWS Secrets Manager의 값을 새 비밀번호로 바꿈 | 옛 것 |
| 10:00–10:20 | ESO는 아직 다음 주기 전. Secret도 옛 값 | 옛 것 |
| 10:20 | ESO 동기화, Secret `ingest-api-auth`가 새 값으로 바뀜 | 옛 것 (envFrom) |
| 10:20 | Reloader가 변경을 보고 롤링 재시작 시작 | 섞임 |
| 10:22 | 새 파드 2개 모두 Ready, 옛 파드 종료 | 새 것 |

10:00에 EAI가 곧바로 새 비밀번호로 보내기 시작하면 10:22까지 들어오는 요청은 401로 실패합니다. 최악의 경우는 마지막 동기화가 막 끝난 직후에 값을 바꿨을 때이고 그러면 `refreshInterval` 60분에 재시작 2분을 더한 62분 동안 어긋납니다. 사고를 막는 순서는 이렇습니다.

1. 저장소 값을 바꾸고 `kubectl -n rag annotate externalsecret ingest-api-auth force-sync=$(date +%s) --overwrite`로 즉시 동기화를 요청합니다.
2. `kubectl -n rag rollout status deployment/ingest-api`로 새 파드가 다 뜬 것을 확인합니다.
3. 그다음에 EAI가 새 비밀번호로 바꿉니다.

받는 쪽이 옛 값과 새 값을 잠시 함께 받아 주게 만들 수 있다면(예: 비밀번호 키 두 개를 두고 둘 다 허용) 순서를 맞추지 않아도 됩니다. DB 비밀번호처럼 받는 쪽이 하나만 허용한다면 Vault 동적 계정처럼 계정 자체를 새로 만들고 옛 계정을 나중에 지우는 방식이 안전합니다.

## 고르는 기준

| 기준 | Sealed Secrets | SOPS | External Secrets Operator | Vault (Injector/CSI) |
| --- | --- | --- | --- | --- |
| git에 두는 것 | 암호문 (SealedSecret) | 값만 암호화한 YAML | 참조 (ExternalSecret) | annotation이나 SecretProviderClass |
| 열쇠·값이 있는 곳 | 클러스터 안 컨트롤러 개인키 | age 키나 클라우드 KMS | 외부 비밀 저장소 | Vault 서버 |
| 더 운영할 것 | 컨트롤러 하나, 키 백업 | 키 배포, 해독 위치 | 오퍼레이터, 외부 저장소 비용 | Vault 클러스터 자체(고가용성, 봉인 해제) |
| 값 바꾸기 | 다시 `kubeseal` 해서 커밋 | 다시 암호화해서 커밋 | 외부 저장소에서 바꾸면 주기마다 반영 | Vault에서 바꾸면 agent가 파일 갱신 |
| Argo CD와 맞춤 | 좋음 (권장 방식) | 플러그인 필요 (권장하지 않음) | 좋음 (권장 방식) | 좋음 |
| Flux와 맞춤 | 좋음 | 내장 지원 | 좋음 | 좋음 |
| 클러스터를 새로 만들 때 | 옛 키를 복원해야 풀림 | 키만 있으면 됨 | 새 클러스터에 접근 권한만 주면 됨 | 새 클러스터 인증 설정 |
| 잘 맞는 곳 | 클라우드 비밀 저장소가 없는 사내 클러스터, 소규모 | Flux 사용, 쿠버네티스 밖 설정 파일도 함께 관리 | 이미 클라우드 비밀 저장소가 있음, 여러 클러스터 | 동적 자격 증명, 엄격한 감사 |

예제 시스템이라면 이렇게 고릅니다.

- **사내 서버에 직접 구축한 클러스터, Argo CD 사용, 비밀값 10개 안쪽**: Sealed Secrets. 설치가 가장 가볍습니다. 대신 키 백업 파일을 클러스터 밖 안전한 곳에 두는 일을 운영 절차에 넣습니다.
- **EKS에서 운영, 다른 서비스도 AWS Secrets Manager를 이미 씀**: ESO. 비밀번호를 바꾸는 사람이 쿠버네티스를 몰라도 됩니다.
- **`agent-api`가 쓰는 DB 계정을 짧은 수명으로 돌리고 싶음**: Vault나 OpenBao의 동적 비밀값. 운영 부담이 가장 크므로 이 요구가 분명할 때만 고릅니다.

어느 쪽을 고르든 etcd 저장 시 암호화와 Secret 읽기 권한을 좁히는 [RBAC](../cluster/rbac.md)은 별도로 챙깁니다.

## 시험에서는

CKA·CKAD 커리큘럼(2026년 12월 기준, 시험 환경 Kubernetes v1.37)에는 Secret을 만들고 쓰는 것(CKAD "Create & consume Secrets", CKA "Use ConfigMaps and Secrets to configure applications")만 들어 있습니다. Sealed Secrets, SOPS, ESO, Vault는 시험 범위가 아니고 etcd 저장 시 암호화는 CKS 쪽 주제입니다. 시험장에서는 이 정도를 빠르게 칠 수 있으면 됩니다.

```bash
kubectl -n rag create secret generic ingest-api-auth --from-literal=INGEST_AUTH_USERNAME=eai --from-literal=INGEST_AUTH_PASSWORD=pw
kubectl -n rag create secret docker-registry registry-auth --docker-server=registry.example.com --docker-username=u --docker-password=p
kubectl -n rag get secret ingest-api-auth -o jsonpath='{.data.INGEST_AUTH_PASSWORD}' | base64 -d
kubectl explain pod.spec.containers.envFrom.secretRef
```

자주 틀리는 지점은 `-n`을 빼서 `default` namespace에 Secret을 만드는 것, 그리고 매니페스트에 `data`를 쓰면서 base64로 바꾸지 않은 평문을 넣는 것입니다(평문을 쓰려면 `stringData`).

## 흔한 실수

- **Sealed Secrets 키를 백업하지 않음**: 클러스터를 다시 만든 날 저장소의 SealedSecret이 전부 `no key could decrypt secret` 오류를 냅니다.
- **범위를 `cluster-wide`로 넓혀 둠**: 다른 namespace에서도 풀리므로 그 namespace에 쓰기 권한만 있으면 값을 꺼낼 수 있습니다.
- **SOPS로 푼 파일을 커밋**: `sops -d`로 풀어 고친 뒤 다시 암호화하지 않고 커밋하는 일이 생깁니다. `sops edit`으로 고치고 pre-commit 훅으로 `ENC[` 없는 Secret 파일을 막습니다.
- **ClusterSecretStore 하나에 모든 권한**: 아무 namespace에서나 운영 DB 비밀번호를 꺼낼 수 있게 됩니다.
- **외부 값만 바꾸고 끝냄**: `envFrom`은 재시작해야 바뀝니다. Reloader를 쓰거나 절차에 `rollout restart`를 넣습니다.
- **암호화했으니 Secret 읽기 권한은 넓어도 된다고 생각함**: 클러스터 안의 Secret은 평문과 같습니다. `get secret` 권한과 파드 생성 권한을 좁힙니다.

## 정리

1. 문제는 GitOps와 Secret의 틈
   - git에 없는 Secret은 새 클러스터에서 빠지고 base64 Secret을 커밋하면 저장소 기록에 평문이 영원히 남음
2. 해법은 git에 무엇을 두느냐로 세 갈래
   - 암호문(Sealed Secrets, SOPS), 참조(ESO), 파드에 직접(Vault Agent, CSI Driver)
3. 도구마다 지킬 것이 다름
   - Sealed Secrets는 개인키 백업과 `strict` 범위, SOPS는 해독 위치(Flux 내장, Argo CD는 플러그인), ESO는 `refreshInterval`과 SecretStore 권한 경계, Vault는 앱 수정 비용과 라이선스(BSL, 대안 OpenBao)
4. etcd 저장 시 암호화는 별개 층
   - 공급 경로를 지켜도 클러스터 안 Secret은 etcd에 저장됨. EncryptionConfiguration과 KMS v2로 따로 보호
5. 회전은 두 구간의 지연을 더해 계산
   - 외부 저장소 → Secret은 `refreshInterval`까지, Secret → 프로세스는 `envFrom`이면 재시작까지. Reloader로 재시작을 자동화하고 받는 쪽이 새 값을 받을 준비가 된 뒤에 보내는 쪽을 바꿈

## 퀴즈

<Quiz items={[
  {ask: 'Sealed Secrets로 운영하던 클러스터가 고장 나 새로 만들었습니다. Sealed Secrets 컨트롤러를 다시 설치하고 Argo CD로 저장소를 동기화했더니 Secret이 하나도 생기지 않습니다. 가장 먼저 할 일은 무엇입니까?', opts: ['kubeseal로 저장소의 모든 SealedSecret을 다시 암호화한다', '옛 클러스터에서 백업해 둔 sealed-secrets 키 Secret을 kube-system에 복원하고 컨트롤러를 재시작한다', 'SealedSecret의 scope를 cluster-wide로 바꾼다'], ans: 1, why: '새 컨트롤러는 새 키 쌍을 만들기 때문에 옛 공개키로 잠근 파일을 풀 수 없습니다. 다시 암호화하려 해도 평문이 없으면 불가능합니다. 백업해 둔 옛 개인키를 복원해야 풀립니다. scope는 이름과 namespace 제약일 뿐 열쇠 문제와 관계가 없습니다.'},
  {ask: 'ESO ExternalSecret의 refreshInterval이 30m이고 마지막 동기화가 14:05였습니다. 14:06에 AWS Secrets Manager의 비밀번호를 바꿨고, ingest-api는 envFrom으로 값을 받으며 Reloader는 없습니다. 파드가 새 비밀번호를 쓰기 시작하는 때는 언제입니까?', opts: ['14:06', '14:35쯤', '누군가 파드를 다시 띄우기 전까지는 쓰지 않는다'], ans: 2, why: '14:35에 ESO가 Secret을 새 값으로 바꾸지만, envFrom으로 넣은 환경변수는 컨테이너가 시작할 때 한 번 정해집니다. Reloader도 없으니 rollout restart나 다른 이유로 파드가 새로 뜨기 전까지는 옛 비밀번호를 씁니다.'},
  {ask: '팀이 Sealed Secrets로 git 쪽 비밀값은 모두 암호화했습니다. 보안 점검에서 "etcd 백업 파일에서 ingest-api-auth 비밀번호가 평문으로 보인다"는 지적을 받았습니다. 맞는 조치는 무엇입니까?', opts: ['SealedSecret을 SOPS로 바꾼다', 'API 서버에 EncryptionConfiguration(KMS v2 등)을 설정하고 기존 Secret을 다시 써서 암호화한다', 'Secret의 값을 base64로 한 번 더 인코딩한다'], ans: 1, why: 'Sealed Secrets와 SOPS는 git과 공급 경로를 지킵니다. 컨트롤러가 만든 Secret은 보통의 Secret으로 etcd에 저장되고, 기본 설정에서는 암호화되지 않습니다. etcd 쪽은 API 서버의 저장 시 암호화로 따로 지키고, 켜기 전에 저장된 Secret은 다시 써야 암호화됩니다.'},
]} />

<details>
<summary>더 깊이: 각 도구의 암호화 방식, 동기화 세부 동작, 참고한 공식 문서</summary>

**Sealed Secrets의 암호화.** 값마다 32바이트 일회용 세션 키를 새로 만들어 AES-256-GCM으로 암호화하고 그 세션 키를 컨트롤러 공개키로 RSA-OAEP(SHA-256) 암호화해 함께 붙입니다. `strict` 범위에서는 namespace와 이름이 RSA-OAEP의 label로 들어가므로 둘 중 하나만 달라도 풀리지 않습니다. 컨트롤러 인증서는 30일마다 새로 만들어지고 유효 기간은 10년입니다. `kubeseal --fetch-cert`로 받은 인증서를 저장소에 두면 클러스터에 접속하지 않고도 `kubeseal --cert`로 잠글 수 있습니다. 옛 키를 정리하려면 먼저 `kubeseal --re-encrypt`로 모든 파일을 최신 키로 다시 잠가야 합니다.

**SOPS의 구조.** 파일마다 데이터 키를 하나 만들어 값들을 AES-256-GCM으로 암호화하고 그 데이터 키를 `.sops.yaml`에 적힌 열쇠(age 수신자, KMS 키) 각각으로 암호화해 `sops:` 블록에 저장합니다. 수신자를 여러 개 두면 그중 하나만 있어도 풀립니다. 팀원이 나가면 `sops updatekeys`로 수신자 목록을 고치지만 그 사람이 이미 받아 둔 옛 데이터 키로 옛 커밋을 풀 수 있으므로 실제 값도 바꿉니다. `mac`은 파일 전체에 대한 무결성 값이라 암호문 일부를 손으로 고치면 해독이 실패합니다.

**ESO의 세부 동작.** `refreshPolicy`는 `Periodic`(기본, `refreshInterval`마다), `OnChange`(ExternalSecret이 바뀔 때만), `CreatedOnce`(처음 한 번만)가 있습니다. `target.creationPolicy`는 `Owner`(기본, ExternalSecret이 Secret을 소유해 함께 지워짐), `Merge`(이미 있는 Secret에 키만 더함), `Orphan`, `None`이 있습니다. 반대 방향으로 클러스터에서 만든 값을 외부 저장소에 써 넣는 `PushSecret`도 있습니다. 2026년 v2 계열에서는 유지보수되지 않던 일부 provider(Alibaba, Device42)를 v2.0.0에서 뺐으니 provider가 목록에 남아 있는지 확인합니다.

**Vault Secrets Operator.** HashiCorp가 만든 오퍼레이터로 Vault 값을 쿠버네티스 Secret으로 동기화합니다. ESO와 하는 일이 겹치지만 Vault 전용 기능(동적 비밀값 갱신 후 롤아웃 트리거 등)을 더 깊게 지원합니다. 2026년 10월 v1.6.2가 최신입니다.

**KMS v2의 데이터 키.** KMS v2는 쓰기마다 새 데이터 키를 씁니다. 매번 KMS를 부르지 않도록 API 서버가 KMS에서 한 번 받은 시드에서 키 유도 함수로 데이터 키를 만들고 시드는 KMS 쪽 키가 바뀔 때 바뀝니다. 그래서 v1보다 KMS 호출이 크게 줄었습니다. 설정을 켠 뒤에는 `kubectl get secrets -A -o json | kubectl replace -f -`처럼 기존 Secret을 한 번씩 다시 써야 암호화되어 저장됩니다.

**Reloader의 다른 방식.** `reloader.stakater.com/auto: "true"`는 파드 템플릿이 참조하는 모든 ConfigMap·Secret을 감시합니다. Helm 차트에서는 파드 템플릿 annotation에 Secret 내용의 해시를 넣어 값이 바뀌면 템플릿도 바뀌게 하는 방식을 쓰기도 하는데, 이 방식은 Helm으로 배포할 때만 동작하고 ESO가 나중에 바꾼 값은 감지하지 못합니다.

참고한 공식 문서

- Secret: https://kubernetes.io/docs/concepts/configuration/secret/
- Secret 모범 사례: https://kubernetes.io/docs/concepts/security/secrets-good-practices/
- etcd 저장 시 암호화: https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/
- KMS provider: https://kubernetes.io/docs/tasks/administer-cluster/kms-provider/
- Sealed Secrets README와 암호 설명: https://github.com/bitnami-labs/sealed-secrets , https://github.com/bitnami-labs/sealed-secrets/blob/main/docs/developer/crypto.md
- SOPS: https://getsops.io/docs/
- Flux SOPS 연동: https://fluxcd.io/flux/guides/mozilla-sops/
- Argo CD 비밀값 관리 권고: https://argo-cd.readthedocs.io/en/stable/operator-manual/secret-management/
- External Secrets Operator ExternalSecret API: https://external-secrets.io/latest/api/externalsecret/
- ESO AWS Secrets Manager: https://external-secrets.io/latest/provider/aws-secrets-manager/
- Vault Agent Injector: https://developer.hashicorp.com/vault/docs/platform/k8s/injector
- Vault 라이선스(BSL 1.1): https://github.com/hashicorp/vault/blob/main/LICENSE
- OpenBao: https://openbao.org/
- Secrets Store CSI Driver 자동 회전: https://secrets-store-csi-driver.sigs.k8s.io/topics/secret-auto-rotation
- Reloader: https://github.com/stakater/Reloader
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
