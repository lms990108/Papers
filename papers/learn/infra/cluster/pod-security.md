---
title: 파드 보안 (Pod security)
sidebar_position: 5
sidebar_custom_props:
  short: 파드 보안
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PodSecurityDefaults from '@site/src/components/viz/infra/cluster/PodSecurityDefaults';
import PodSecurityAdmissionFlow from '@site/src/components/viz/infra/cluster/PodSecurityAdmissionFlow';
import Term from '@site/src/components/Term';

파드 보안은 컨테이너 안의 프로세스가 노드와 커널에 대해 얼마나 큰 힘을 갖는지 정하는 일입니다. 장치는 세 가지입니다. 파드 매니페스트에 적는 <Term>securityContext</Term>가 "이 컨테이너는 이렇게 돌린다"를 정하고, namespace에 다는 <Term>Pod Security Admission</Term> 라벨이 "이 namespace에는 이 수준을 지킨 파드만 들인다"를 검사하고, 그 밖의 규칙은 admission 정책으로 더합니다. 예제의 `ingest-api` Deployment에 있는 `securityContext: {runAsUser: 1000, runAsGroup: 1000}`이 첫 번째 장치를 조금 쓴 상태입니다.

이런 상황에서 쓰입니다.

- **root로 도는 컨테이너 없애기**: 이미지가 root로 뜨더라도 uid 1000으로 돌리고 root로 뜨려 하면 막습니다.
- **namespace에 최소 기준 걸기**: `rag`에는 특권 컨테이너나 노드 디렉터리를 붙이는 파드가 들어오지 못하게 합니다.
- **"파드가 안 떠요"의 원인 찾기**: Deployment는 만들어졌는데 파드가 하나도 없을 때 보안 검사에 걸렸는지 확인합니다.
- **조직 규칙 강제하기**: 이미지는 사내 레지스트리에서만 받게 하는 식의 규칙을 admission 정책으로 겁니다.

## 문제점

`ingest-api`는 EAI가 보낸 문서와 첨부 파일을 받아 처리합니다. 첨부를 여는 라이브러리에 취약점이 있어서 누군가 컨테이너 안에서 명령을 실행할 수 있게 됐다고 합시다. 그다음 무엇을 할 수 있는지는 컨테이너를 어떻게 띄웠느냐에 달려 있습니다. 아래 그림의 왼쪽이 securityContext를 거의 비워 둔 경우입니다.

<PodSecurityDefaults />

그림 왼쪽 위부터 보면, 이미지에 `USER`를 적지 않은 컨테이너는 root(uid 0)로 돕니다. 공식 Python 이미지를 그대로 쓰면 이렇습니다. 쿠버네티스는 이를 막지 않고, 파드에 아무것도 적지 않으면 컨테이너 런타임의 기본값이 그대로 쓰입니다. root 프로세스는 컨테이너 파일시스템 어디에나 쓸 수 있고, 런타임이 기본으로 켜 둔 <Term>capability</Term>를 모두 갖고, <Term>seccomp</Term> 필터 없이 커널 시스템 콜을 거의 다 부를 수 있습니다. 파드에는 ServiceAccount 토큰도 붙어 있습니다. 이런 힘은 컨테이너를 빠져나가 노드로 가는 공격의 재료가 됩니다.

root 컨테이너는 실무에서 다른 문제도 만듭니다. 예제 시스템에서 `agent-api`는 root로 돌고 `ingest-api`는 uid 1000으로 돌았는데, `agent-api`가 공유 볼륨에 먼저 만든 디렉터리의 주인이 root라서 `ingest-api`가 덤프 파일을 쓰지 못했습니다([볼륨과 PVC](../kubernetes/volume-pvc.md)). 모든 컨테이너를 같은 비root uid로 돌리는 규칙이 있었다면 생기지 않았을 일입니다.

그림 오른쪽처럼 바꾸는 방법이 이 페이지의 내용입니다. securityContext로 하나씩 막고 namespace 라벨로 빠뜨린 파드를 걸러 냅니다.

## securityContext: 파드 수준과 컨테이너 수준

securityContext는 두 곳에 적습니다. 파드의 `spec.securityContext`는 그 파드의 모든 컨테이너에 적용되고 컨테이너의 `securityContext`는 그 컨테이너에만 적용됩니다. 둘 다 적으면 컨테이너 쪽이 이깁니다. 필드마다 적을 수 있는 곳이 다릅니다.

| 필드 | 파드 수준 | 컨테이너 수준 |
| --- | --- | --- |
| `runAsUser`, `runAsGroup`, `runAsNonRoot` | O | O |
| `seccompProfile` | O | O |
| `fsGroup`, `supplementalGroups` | O | X |
| `allowPrivilegeEscalation`, `readOnlyRootFilesystem` | X | O |
| `capabilities`, `privileged` | X | O |

사용자와 seccomp는 파드에 한 번 적고 컨테이너마다 달라야 하는 나머지는 컨테이너에 적는 것이 보통입니다. 필드 이름과 위치가 기억나지 않으면 `kubectl explain pod.spec.securityContext`와 `kubectl explain pod.spec.containers.securityContext`로 확인합니다.

### runAsUser와 runAsNonRoot

`runAsUser`는 프로세스의 uid를 정하고 `runAsGroup`은 주 그룹을 정합니다. 이미지의 `USER` 지시어보다 우선합니다. `runAsNonRoot: true`는 uid를 정하지 않고 **검사만** 합니다. 컨테이너를 시작하기 직전에 kubelet이 실제로 쓰일 uid를 보고 0이면 시작하지 않습니다. 둘을 함께 써야 "uid 1000으로 돌리고, 혹시 설정이 빠져 root로 뜨려 하면 멈춘다"가 됩니다.

네 경우를 따라가 봅시다. 모두 `runAsNonRoot: true`가 있습니다.

| 이미지 `USER` | `runAsUser` | 결과 |
| --- | --- | --- |
| 없음(root) | 없음 | 시작 거부: `container has runAsNonRoot and image will run as root` |
| 없음(root) | 1000 | uid 1000으로 시작 |
| `app`(이름) | 없음 | 시작 거부: 이름만으로는 root인지 알 수 없음(`non-numeric user`) |
| `1000`(숫자) | 없음 | uid 1000으로 시작 |

거부된 파드는 `CreateContainerConfigError` 상태로 남고 `kubectl describe pod`의 이벤트에 위 문구가 찍힙니다. 셋째 줄이 자주 걸립니다. Dockerfile에서 `useradd app` 뒤 `USER app`으로 이름만 적으면 kubelet은 `/etc/passwd`를 열어 보지 않으므로 판단을 못 합니다. `USER 1000`처럼 숫자로 적거나 매니페스트에 `runAsUser`를 줍니다.

### readOnlyRootFilesystem

`readOnlyRootFilesystem: true`는 컨테이너 이미지에서 온 파일시스템을 읽기 전용으로 붙입니다. 볼륨으로 붙인 경로만 쓸 수 있습니다. 공격자가 도구를 내려받아 두거나 앱 코드를 바꿔 다음 재시작까지 남기는 일을 막습니다.

앱이 어디에 쓰는지 먼저 알아야 합니다. `ingest-api`는 덤프를 `/usr/src/data/dump`(PVC)에 쓰므로 괜찮지만 gunicorn은 worker마다 상태 확인용 임시 파일을 만들고 기본 위치가 시스템 임시 디렉터리 `/tmp`입니다. 읽기 전용으로 바꾸면 기동 중에 쓸 수 있는 임시 디렉터리를 찾지 못했다는 오류로 멈춥니다. `/tmp`에 <Term>emptyDir</Term> 볼륨을 붙이거나 gunicorn에 `--worker-tmp-dir /dev/shm`을 줘서 풉니다. Python이 `__pycache__`를 쓰지 못하는 것은 오류 없이 넘어갑니다.

### allowPrivilegeEscalation

Linux에는 setuid 비트가 붙은 실행 파일이 있습니다. `sudo`나 `passwd`처럼, 누가 실행하든 파일 주인(보통 root)의 권한으로 도는 프로그램입니다. uid 1000으로 돌려도 이미지 안에 이런 파일이 남아 있으면 그것을 통해 root가 되는 길이 열립니다. `allowPrivilegeEscalation: false`는 커널의 `no_new_privs` 플래그를 켜서 이 프로세스와 자식 프로세스가 실행 파일을 통해 권한을 더 얻지 못하게 합니다. 적지 않으면 `true`입니다. `privileged: true`나 `SYS_ADMIN` capability와는 함께 쓸 수 없습니다.

### capabilities

전통적인 Linux에서 root는 무엇이든 할 수 있었습니다. capability는 그 힘을 수십 개 조각으로 나눈 것입니다. 파일 주인 바꾸기(`CHOWN`), uid 바꾸기(`SETUID`), 1024번 아래 포트 열기(`NET_BIND_SERVICE`), 시스템 관리 전반(`SYS_ADMIN`) 같은 식입니다. 컨테이너 런타임은 컨테이너에 이 중 여러 개를 기본으로 켜 둡니다.

```yaml
securityContext:
  capabilities:
    drop: ["ALL"]                   # 런타임 기본 목록을 모두 뺀다
    # add: ["NET_BIND_SERVICE"]     # 80번 포트를 직접 열어야 한다면 이것만 다시 넣는다
```

이름에는 `CAP_` 접두사를 붙이지 않습니다(`CAP_NET_BIND_SERVICE`가 아니라 `NET_BIND_SERVICE`). `ingest-api`는 18083번 포트를 쓰므로 1024보다 커서 아무것도 다시 넣을 필요가 없습니다. 앱이 80번이나 443번을 직접 열지 않게 하고, 바깥 포트는 [Service](../kubernetes/service.md)에서 바꾸는 편이 간단합니다.

### seccompProfile

seccomp는 프로세스가 부를 수 있는 커널 시스템 콜을 거르는 Linux 기능입니다. 커널에는 시스템 콜이 수백 개 있고 웹 앱이 실제로 쓰는 것은 그 일부입니다. 나머지 중에는 커널 모듈 다루기나 다른 프로세스 메모리 들여다보기처럼 컨테이너 탈출에 쓰이는 것들이 있습니다.

```yaml
securityContext:
  seccompProfile:
    type: RuntimeDefault   # 런타임(containerd 등)이 제공하는 기본 필터
```

값은 `RuntimeDefault`, `Localhost`(노드에 둔 프로필 파일), `Unconfined`(거르지 않음) 중 하나입니다. 적지 않으면 `Unconfined`입니다. kubelet 설정에 `seccompDefault: true`를 켜면 노드 전체의 기본값이 `RuntimeDefault`로 바뀌지만 이는 노드 설정이라 매니페스트만 보고는 알 수 없습니다. 매니페스트에 직접 적어 두는 쪽이 확실합니다.

### 다 넣은 ingest-api

여기까지를 예제 Deployment에 넣으면 이렇습니다. 바뀐 부분만 보입니다.

```yaml
spec:
  template:
    spec:
      serviceAccountName: ingest-api
      automountServiceAccountToken: false   # API를 쓰지 않으니 토큰을 붙이지 않는다
      securityContext:                      # 파드 수준: 모든 컨테이너에 적용
        runAsUser: 1000
        runAsGroup: 1000
        runAsNonRoot: true
        seccompProfile: {type: RuntimeDefault}
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261216.092613
          securityContext:                  # 컨테이너 수준
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: {drop: ["ALL"]}
          volumeMounts:
            - {name: dump, mountPath: /usr/src/data/dump}
            - {name: config, mountPath: /app/config/config.xml, subPath: config.xml}
            - {name: tmp, mountPath: /tmp}  # gunicorn 임시 파일
      volumes:
        - name: tmp
          emptyDir: {sizeLimit: 64Mi}
        # dump(PVC), config(ConfigMap)는 그대로
```

토큰과 ServiceAccount 이야기는 [인증과 RBAC](./rbac.md)에 있습니다. 볼륨 디렉터리의 주인을 맞추는 `fsGroup`은 [볼륨과 PVC](../kubernetes/volume-pvc.md)에서 다룹니다.

## Pod Security Standards와 Pod Security Admission

securityContext는 매니페스트를 쓰는 사람이 챙겨야 효과가 있습니다. 누가 빠뜨리면 그 파드는 기본값으로 뜹니다. 그래서 namespace 쪽에서 기준을 걸어 두고 어긴 파드를 걸러 냅니다.

<Term>Pod Security Standards</Term>(PSS)는 쿠버네티스가 정한 세 단계 기준입니다.

| 수준 | 막는 것 | 어울리는 곳 |
| --- | --- | --- |
| privileged | 아무것도 막지 않음 | CNI, 노드의 로그를 읽는 `log-agent` DaemonSet처럼 노드에 손대야 하는 구성 요소 |
| baseline | 노드 네트워크·프로세스 공유(`hostNetwork`, `hostPID`, `hostIPC`), `privileged`, `hostPath` 볼륨, `hostPort`, 목록 밖 capability 추가 등 | 고치지 않은 보통 앱이 대부분 통과하는 최소선 |
| restricted | baseline 전부 + `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, capability `drop: [ALL]`(추가는 `NET_BIND_SERVICE`만), seccomp `RuntimeDefault` 또는 `Localhost`, 볼륨 종류 제한 | 보안 설정을 갖춘 앱 |

restricted의 볼륨 종류 제한은 `configMap`, `csi`, `downwardAPI`, `emptyDir`, `ephemeral`, `persistentVolumeClaim`, `projected`, `secret`만 허용한다는 뜻입니다. `ingest-api`가 쓰는 PVC, ConfigMap, emptyDir은 모두 들어 있습니다. `readOnlyRootFilesystem`은 restricted에도 요구 사항이 아닙니다. 기준을 통과해도 더 할 일이 있다는 뜻입니다.

기준을 검사하는 것은 API 서버에 내장된 <Term>admission controller</Term> `PodSecurity`이고 이 방식을 Pod Security Admission(PSA)이라고 부릅니다. 1.25부터 stable이고 기본으로 켜져 있습니다. namespace에 라벨을 달아 씁니다.

```bash
kubectl label --overwrite ns rag \
  pod-security.kubernetes.io/enforce=restricted \
  pod-security.kubernetes.io/enforce-version=v1.37 \
  pod-security.kubernetes.io/warn=restricted \
  pod-security.kubernetes.io/warn-version=v1.37 \
  pod-security.kubernetes.io/audit=restricted \
  pod-security.kubernetes.io/audit-version=v1.37
```

라벨 이름은 `pod-security.kubernetes.io/<모드>`이고 모드는 셋입니다.

- **enforce**: 어긴 파드를 거부합니다.
- **warn**: 받아 주되 kubectl 화면에 경고를 띄웁니다.
- **audit**: 받아 주되 API 서버 감사 로그에 표시를 남깁니다.

`-version` 라벨은 어느 버전의 기준으로 검사할지 정합니다. 적지 않으면 `latest`, 곧 지금 API 서버 버전의 기준입니다.

### enforce는 파드에만 걸린다

PSA에서 가장 헷갈리는 점입니다. enforce는 파드 오브젝트를 만들 때만 걸리고 Deployment 같은 워크로드 자원에는 걸리지 않습니다. warn과 audit는 워크로드 자원의 파드 template에도 걸립니다. 규칙을 어긴 `ingest-api` Deployment를 apply하면 무슨 일이 생기는지 그림으로 따라가 봅시다.

<PodSecurityAdmissionFlow />

1. **①~②**: apply한 Deployment는 PodSecurity 검사를 받지만 enforce 대상이 아니라 저장됩니다. warn 라벨이 있으니 화면에 경고 한 줄이 찍히고 apply는 성공으로 끝납니다.
2. **③~④**: ReplicaSet 컨트롤러가 파드를 만들려 하자 이번에는 enforce가 걸려 거부됩니다. 오류를 받는 쪽은 사람이 아니라 컨트롤러입니다.
3. **⑤**: 사람 눈에는 Deployment가 `0/1`이고 파드가 하나도 없는 것으로만 보입니다. 원인은 ReplicaSet 이벤트에 있습니다.

```text
$ kubectl -n rag describe rs -l app=ingest-api | tail -3
Events:
  Type     Reason        Age   From                   Message
  Warning  FailedCreate  12s   replicaset-controller  Error creating: pods "ingest-api-6f7b9c8d4-" is forbidden: violates PodSecurity "restricted:v1.37": runAsNonRoot != true (...), seccompProfile (...)
```

warn 라벨 없이 enforce만 달면 ②의 경고조차 나오지 않습니다. enforce를 달 때는 같은 수준으로 warn도 함께 답니다.

### 버전을 고정하는 이유

기준도 쿠버네티스 버전에 따라 조금씩 바뀝니다. 예를 들어 1.34에서 baseline에 "probe와 lifecycle hook의 `host` 필드는 비워 둘 것"이라는 항목이 생겼습니다. `enforce-version`이 `latest`인 namespace에서 이 필드를 쓰던 파드가 있었다면, 클러스터를 1.33에서 1.34로 올린 뒤 파드가 다시 만들어질 때(배포, 노드 교체) 거부됩니다. 업그레이드와 보안 기준 변경이 한꺼번에 일어나는 셈입니다.

`enforce-version=v1.33`으로 고정해 두면 1.34로 올려도 1.33 기준으로 검사합니다. 업그레이드를 마친 뒤 `warn-version`만 먼저 `v1.34`로 올려 경고를 보고 다 고친 다음 `enforce-version`을 올립니다. 이렇게 하면 한 번에 하나씩만 바뀝니다.

## ingest-api를 restricted에 맞추기

기초 페이지의 예제 매니페스트(`runAsUser: 1000, runAsGroup: 1000`만 있는 상태)로 돌아가서 `rag`에 restricted를 거는 과정을 처음부터 따라가 봅시다. `agent-api`는 이미지 기본값대로 root로 돌고 있다고 합시다.

**1. 라벨을 달기 전에 지금 파드를 검사합니다.** `--dry-run=server`를 주면 라벨은 바뀌지 않고 API 서버가 지금 떠 있는 파드를 새 기준으로 검사한 결과만 돌려줍니다.

```text
$ kubectl label --dry-run=server --overwrite ns rag pod-security.kubernetes.io/enforce=restricted
Warning: existing pods in namespace "rag" violate the new PodSecurity enforce level "restricted:latest"
Warning: agent-api-5c8f7d9b6-q4m2z: allowPrivilegeEscalation != false, unrestricted capabilities, runAsNonRoot != true, seccompProfile
Warning: ingest-api-7c9d8b6f5d-x2k8q: allowPrivilegeEscalation != false, unrestricted capabilities, runAsNonRoot != true, seccompProfile
namespace/rag labeled (server dry run)
```

`ingest-api`는 이미 uid 1000으로 도는데도 `runAsNonRoot != true`가 나옵니다. restricted는 실제 uid가 아니라 `runAsNonRoot: true`라는 필드가 적혀 있는지를 봅니다. 네 항목은 각각 이 필드 때문입니다.

| 경고 | 채울 필드 | 위치 |
| --- | --- | --- |
| `allowPrivilegeEscalation != false` | `allowPrivilegeEscalation: false` | 컨테이너 |
| `unrestricted capabilities` | `capabilities: {drop: ["ALL"]}` | 컨테이너 |
| `runAsNonRoot != true` | `runAsNonRoot: true` | 파드 또는 컨테이너 |
| `seccompProfile` | `seccompProfile: {type: RuntimeDefault}` | 파드 또는 컨테이너 |

**2. 먼저 warn만 겁니다.** 바로 enforce를 걸면 다음 배포부터 파드가 안 뜹니다. warn과 audit만 달고 매니페스트를 고쳐 가며 경고가 사라지는지 봅니다.

```bash
kubectl label --overwrite ns rag pod-security.kubernetes.io/warn=restricted pod-security.kubernetes.io/audit=restricted
```

**3. ingest-api를 고칩니다.** 위의 "다 넣은 ingest-api" 매니페스트를 apply하면 경고 없이 적용됩니다. 새 파드가 뜨면 실제 uid와 파일시스템을 확인합니다.

```text
$ kubectl -n rag exec deploy/ingest-api -- id
uid=1000 gid=1000 groups=1000
$ kubectl -n rag exec deploy/ingest-api -- touch /app/x
touch: cannot touch '/app/x': Read-only file system
```

**4. agent-api에서 막힙니다.** 같은 설정을 `agent-api`에 넣으면서 `runAsUser`를 빼먹으면, apply는 경고 없이 통과하는데 파드가 `CreateContainerConfigError`에 머뭅니다. 이미지가 root로 뜨는데 `runAsNonRoot: true`라 kubelet이 시작을 거부한 것입니다. PSA는 필드만 보고 kubelet은 실제 uid를 보는, 서로 다른 두 검사입니다. `runAsUser: 1000`을 넣으면 뜹니다.

**5. 이번에는 앱이 실패합니다.** uid 1000이 된 `agent-api`가 공유 볼륨에서 예전에 root로 만든 디렉터리를 쓰려다 `PermissionError`를 냅니다. 남은 root 소유 디렉터리는 한 번 `chown`으로 정리하거나 `fsGroup`으로 그룹을 맞춥니다([볼륨과 PVC](../kubernetes/volume-pvc.md)). 보안 설정을 올릴 때는 이렇게 앱 쪽 수정이 따라오는 경우가 많아서 warn 단계를 길게 두는 것입니다.

**6. enforce를 겁니다.** 두 Deployment가 경고 없이 배포되고 파드가 정상인 것을 확인한 뒤 enforce와 버전 고정을 겁니다. 다시 한 번 dry-run으로 경고가 없는지 보고 실제로 답니다.

```bash
kubectl label --dry-run=server --overwrite ns rag pod-security.kubernetes.io/enforce=restricted   # 경고가 없어야 한다
kubectl label --overwrite ns rag \
  pod-security.kubernetes.io/enforce=restricted pod-security.kubernetes.io/enforce-version=v1.37
```

노드마다 로그를 모으는 `log-agent` DaemonSet은 노드의 `/var/log`를 `hostPath`로 붙이므로 baseline도 통과하지 못합니다. 이런 구성 요소는 `logging` 같은 별도 namespace에 두고 그 namespace만 privileged로 둡니다. namespace를 신뢰 수준별로 나누는 이유가 여기에도 있습니다.

## admission controller와 ValidatingAdmissionPolicy

PodSecurity는 admission controller 여러 개 중 하나입니다. admission은 인증과 인가를 통과한 요청이 etcd에 저장되기 직전에 거치는 단계이고 두 단계로 나뉩니다.

1. **mutating admission**: 요청 내용을 고칩니다. 파드에 ServiceAccount 토큰 볼륨을 붙이는 `ServiceAccount`, 자원 요청 기본값을 넣는 `LimitRanger`가 여기에 속합니다.
2. **validating admission**: 내용을 검사해 통과시키거나 거부합니다. `PodSecurity`, namespace 자원 총량을 세는 `ResourceQuota`가 여기에 속합니다.

1.37 기준으로 기본으로 켜진 플러그인에는 이 밖에 `NamespaceLifecycle`, `DefaultStorageClass`, `MutatingAdmissionWebhook`, `ValidatingAdmissionWebhook`, `MutatingAdmissionPolicy`, `ValidatingAdmissionPolicy` 등이 있습니다. 끝의 네 개가 사용자가 규칙을 더하는 입구입니다.

- **webhook**: 규칙을 담은 HTTP 서버를 따로 띄우고 API 서버가 요청마다 그 서버에 묻습니다. 무엇이든 할 수 있지만 서버를 운영해야 하고 그 서버가 죽으면 설정에 따라 요청이 모두 막히거나 모두 통과합니다. Kyverno, OPA Gatekeeper 같은 정책 엔진이 이 방식입니다. → [정책 엔진](../ecosystem/policy.md)
- **admission policy**: 규칙을 <Term>CEL</Term>(Common Expression Language) 식으로 써서 오브젝트로 올리면 API 서버가 직접 평가합니다. 따로 띄울 서버가 없습니다. <Term>ValidatingAdmissionPolicy</Term>는 1.30부터 stable이고 내용을 고치는 MutatingAdmissionPolicy는 1.36부터 stable입니다(둘 다 `admissionregistration.k8s.io/v1`).

쓰기 전에 클러스터가 지원하는지 확인합니다. 서버 버전이 1.30 이상이고 아래 명령에 자원이 보이면 됩니다.

```bash
kubectl version | grep Server
kubectl api-resources | grep -i admissionpolic
```

RBAC 페이지에서 남겨 둔 구멍을 하나 막아 봅시다. 파이프라인 계정은 Deployment를 고칠 수 있으니 이미지 주소도 아무것으로나 바꿀 수 있습니다. `rag`의 Deployment는 사내 레지스트리 이미지만, `latest` tag 없이 쓰게 합니다.

```yaml
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata: {name: rag-image-source}
spec:
  failurePolicy: Fail
  matchConstraints:
    resourceRules:
      - apiGroups: ["apps"]
        apiVersions: ["v1"]
        operations: ["CREATE", "UPDATE"]
        resources: ["deployments"]
  validations:
    - expression: "object.spec.template.spec.containers.all(c, c.image.startsWith('registry.example.com/'))"
      message: "rag의 이미지는 registry.example.com에서만 받습니다"
    - expression: "object.spec.template.spec.containers.all(c, !c.image.endsWith(':latest'))"
      message: "latest tag는 쓰지 않습니다. 날짜 tag를 붙입니다"
---
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicyBinding
metadata: {name: rag-image-source}
spec:
  policyName: rag-image-source
  validationActions: [Deny]           # Warn, Audit도 있다. 처음엔 Warn으로 시작해도 된다
  matchResources:
    namespaceSelector:
      matchLabels: {kubernetes.io/metadata.name: rag}
```

정책(`ValidatingAdmissionPolicy`)은 "무엇을 검사할지", 바인딩(`ValidatingAdmissionPolicyBinding`)은 "어디에 어떻게 적용할지"입니다. RBAC의 Role과 RoleBinding처럼 나뉘어 있어서 정책 하나를 여러 namespace에 다르게 걸 수 있습니다. 식 안의 `object`는 들어온 오브젝트이고, `containers.all(c, ...)`는 모든 컨테이너가 조건을 만족하는지 봅니다. 이제 누군가 `docker.io/library/python:latest`로 바꾸려 하면 apply 단계에서 바로 거부됩니다.

```text
$ kubectl -n rag set image deployment/ingest-api ingest-api=docker.io/library/python:latest
error: failed to patch image update to pod template: deployments.apps "ingest-api" is forbidden: ValidatingAdmissionPolicy 'rag-image-source' with binding 'rag-image-source' denied request: rag의 이미지는 registry.example.com에서만 받습니다
```

PSA와 달리 이 정책은 Deployment 자체에 걸었으므로 사람이 apply하는 순간 오류를 봅니다. 대신 파드를 직접 만드는 경로(`kubectl run`)나 Job, CronJob은 이 정책을 피해 갑니다. 막고 싶은 자원을 `resourceRules`에 모두 적거나, 파드에 거는 정책을 따로 둡니다.

## 이미지 보안

컨테이너를 아무리 묶어 둬도 이미지 자체가 오염됐으면 소용이 없습니다. 실무에서 챙기는 것은 세 가지입니다.

- **어떤 이미지인지 고정**: tag는 다시 붙일 수 있습니다. 같은 tag를 재사용하면 노드가 옛 이미지를 쓰는 문제도 생깁니다([컨테이너 이미지](../kubernetes/container-image.md)). digest(`image@sha256:...`)로 적으면 내용이 바뀔 수 없습니다.
- **누가 만들었는지 확인**: CI가 이미지를 push한 뒤 Sigstore의 cosign 같은 도구로 <Term>이미지 서명</Term>을 붙이고 클러스터는 admission 단계에서 서명을 확인한 이미지만 받습니다. 쿠버네티스 자체에는 서명 검증 기능이 없어서 정책 엔진이나 서명 검증용 admission controller를 씁니다. → [정책 엔진](../ecosystem/policy.md)
- **알려진 취약점 확인**: CI에서 Trivy, Grype 같은 스캐너로 이미지의 패키지 목록을 CVE 데이터베이스와 맞춰 보고 심각한 취약점이 있으면 배포를 멈춥니다.

예제에서는 buildx의 `--provenance=false --sbom=false`로 레지스트리에 manifest가 하나만 올라가게 했습니다. 깔끔한 대신 레지스트리에 SBOM과 빌드 출처 기록이 붙지 않습니다. 스캔은 CI 단계에서 따로 돌리고 필요하면 SBOM을 별도 산출물로 남깁니다.

## 흔한 실수

- **`runAsNonRoot`만 적고 uid는 안 정함**: 이미지가 root면 파드가 `CreateContainerConfigError`로 멈춥니다. `runAsUser`를 함께 줍니다.
- **capabilities를 파드 수준에 적음**: `spec.securityContext.capabilities`는 없는 필드라 API 서버가 알 수 없는 필드라며 거부합니다. 컨테이너의 `securityContext`에 적습니다.
- **`CAP_` 접두사**: `drop: ["CAP_ALL"]`이 아니라 `drop: ["ALL"]`입니다.
- **enforce만 달고 warn은 안 담**: apply는 조용히 성공하고 파드만 안 뜹니다.
- **`latest` 버전으로 enforce**: 클러스터 업그레이드 때 기준이 함께 바뀝니다. 버전을 고정합니다.
- **readOnlyRootFilesystem만 켜고 쓰는 경로를 안 챙김**: `/tmp`, 앱의 캐시 디렉터리에 emptyDir을 붙입니다.

## 시험에서는

2026년 12월 기준 CNCF 커리큘럼(쿠버네티스 v1.37)에서 CKAD는 "Understand Application Security (SecurityContexts, Capabilities, etc.)"와 "Understand authentication, authorization and admission control"을, CKA는 "Configure Pod admission and scheduling"을 다룹니다. 두 커리큘럼 모두 Pod Security Standards나 이미지 서명을 따로 적어 두지는 않았습니다. 시험에서 많이 나오는 것은 "이 파드를 uid 1000으로, 권한 상승 없이, 특정 capability를 넣어 돌려라" 꼴의 securityContext 문제입니다.

```bash
kubectl run sec-test --image=busybox:1.37 --dry-run=client -o yaml -- sleep 3600 > pod.yaml
kubectl explain pod.spec.securityContext                     # 파드 수준 필드 목록
kubectl explain pod.spec.containers.securityContext.capabilities
vi pod.yaml                                                  # securityContext 채우기
kubectl apply -f pod.yaml
kubectl exec sec-test -- id                                  # uid·gid 확인
kubectl exec sec-test -- sh -c 'touch /x'                    # 읽기 전용인지 확인
kubectl label ns rag pod-security.kubernetes.io/enforce=baseline   # namespace 기준 걸기
```

시험장에서 자주 틀리는 곳은 이렇습니다.

- **필드 위치**: `capabilities`, `allowPrivilegeEscalation`, `readOnlyRootFilesystem`은 컨테이너에만 있습니다. 문제에서 "파드의 모든 컨테이너"라고 해도 컨테이너마다 적어야 합니다.
- **덮어쓰기**: 파드에 `runAsUser: 1000`, 컨테이너에 `runAsUser: 2000`이면 그 컨테이너는 2000입니다. 문제의 의도대로 한 곳에만 적습니다.
- **capability 이름**: `add: ["NET_ADMIN", "SYS_TIME"]`처럼 `CAP_` 없이 대문자로 씁니다.
- **확인**: `kubectl exec ... -- id`로 실제 uid를 봅니다. 설정이 맞아도 컨테이너가 이전 파드라면 반영되지 않았을 수 있으니 파드 이름도 확인합니다.

## 정리

1. securityContext는 파드 수준(모든 컨테이너)과 컨테이너 수준에 적고 둘 다 있으면 컨테이너 쪽이 이김
   - 사용자(`runAsUser`, `runAsGroup`, `runAsNonRoot`)와 `seccompProfile`은 양쪽, `capabilities`·`allowPrivilegeEscalation`·`readOnlyRootFilesystem`은 컨테이너에만
2. `runAsNonRoot: true`는 uid를 정하지 않고 검사만 함. 이미지가 root이거나 USER가 이름이면 `runAsUser`를 함께
3. restricted에 필요한 넷: `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, `seccompProfile: RuntimeDefault`
   - `readOnlyRootFilesystem`은 restricted 밖의 추가 조치. 쓰는 경로엔 emptyDir
4. Pod Security Admission은 namespace 라벨로 enforce·warn·audit를 privileged·baseline·restricted 중 하나로 검
   - enforce는 파드에만 걸려서 Deployment는 저장되고 파드만 안 뜸. warn을 함께 달기
   - `-version`을 고정해 업그레이드와 기준 변경을 떼어 놓기
   - 라벨을 달기 전에 `kubectl label --dry-run=server`로 지금 파드를 검사
5. admission은 mutating → validating 순. 규칙을 더하려면 webhook(정책 엔진) 또는 CEL로 쓰는 ValidatingAdmissionPolicy(1.30 stable)
6. 이미지는 digest로 고정하고, 서명 확인과 취약점 스캔은 CI와 admission 정책으로

## 퀴즈

<Quiz items={[
  {ask: 'namespace rag에 pod-security.kubernetes.io/enforce=restricted 라벨만 달려 있습니다. runAsNonRoot가 빠진 Deployment를 kubectl apply했을 때 보이는 것은?', opts: ['apply가 forbidden 오류로 실패한다', 'apply는 경고 없이 성공하고, 파드가 만들어지지 않으며 원인은 ReplicaSet 이벤트에 남는다', 'apply가 경고와 함께 성공하고 파드도 정상으로 뜬다'], ans: 1, why: 'enforce는 파드 오브젝트에만 걸리고 Deployment에는 걸리지 않습니다. warn 라벨이 없으니 apply 화면에는 경고도 없습니다. ReplicaSet 컨트롤러가 파드를 만들 때 거부되고, 그 오류는 ReplicaSet의 FailedCreate 이벤트에 남습니다.'},
  {ask: '파드 securityContext에 runAsUser: 1000만 적은 ingest-api를 restricted 기준으로 검사했습니다. 경고 목록에 runAsNonRoot != true가 나오는 이유는?', opts: ['uid 1000은 root로 간주되기 때문이다', 'restricted는 실제 uid가 아니라 runAsNonRoot: true 필드가 적혀 있는지를 보기 때문이다', 'runAsUser는 컨테이너 수준에 적어야 인정되기 때문이다'], ans: 1, why: 'Pod Security Admission은 매니페스트의 필드만 봅니다. runAsUser가 0이 아니어도 runAsNonRoot: true가 파드나 모든 컨테이너에 적혀 있지 않으면 restricted 위반입니다. runAsUser는 파드 수준에 적어도 됩니다.'},
  {ask: '이미지 Dockerfile에 USER app(이름)만 있고, 매니페스트에는 runAsNonRoot: true만 있습니다. 파드는 어떻게 됩니까?', opts: ['uid가 무엇이든 app 사용자로 정상 시작한다', 'kubelet이 root인지 확인할 수 없다며 시작을 거부해 CreateContainerConfigError가 된다', 'Pod Security Admission이 파드 생성을 거부한다'], ans: 1, why: 'runAsNonRoot는 kubelet이 컨테이너 시작 직전에 uid를 확인하는 검사입니다. USER가 이름이면 kubelet은 숫자 uid를 알 수 없어 시작을 거부합니다. USER 1000처럼 숫자로 적거나 매니페스트에 runAsUser를 주면 됩니다. PSA는 runAsNonRoot: true가 적혀 있으니 통과시킵니다.'},
]} />

<details>
<summary>더 깊이: PodSecurityPolicy가 사라진 이유, PSA 예외, user namespace, CEL 정책 더 쓰기, 참고한 공식 문서</summary>

**PodSecurityPolicy의 역사**: 예전에는 PodSecurityPolicy(PSP)라는 오브젝트로 같은 일을 했습니다. 1.21에서 deprecated, 1.25에서 제거됐습니다. PSP는 어느 정책이 적용되는지가 "파드를 만든 계정이 어떤 PSP를 use할 권한이 있나"라는 RBAC 조합으로 정해져서, 같은 파드가 누가 만들었느냐에 따라 다르게 처리되고 정책이 파드를 고치기까지 해서 결과를 예측하기 어려웠습니다. 그 자리를 namespace 단위로 단순하게 거는 PSA와, 세밀한 규칙을 위한 정책 엔진·ValidatingAdmissionPolicy가 나눠 맡았습니다. 옛 글에서 `kind: PodSecurityPolicy`가 보이면 지금 클러스터에서는 쓸 수 없는 내용입니다.

**PSA 예외(exemption)**: API 서버의 admission 설정 파일로 특정 사용자, RuntimeClass, namespace를 검사에서 아예 뺄 수 있습니다. 사용자 예외는 그 사용자가 파드를 직접 만들 때만 효과가 있고 Deployment로 만든 파드는 컨트롤러가 만드므로 예외가 아닙니다. 그렇다고 `replicaset-controller` 같은 컨트롤러 계정을 예외로 넣으면 Deployment를 만들 수 있는 모든 사람이 예외가 되니 넣지 않습니다. 클러스터 전체 기본값(라벨이 없는 namespace에 적용할 수준)도 이 설정 파일에서 정할 수 있습니다.

**PSA가 검사하지 않는 갱신**: 이미 떠 있는 파드의 metadata(seccomp·AppArmor annotation 제외), `activeDeadlineSeconds`, `tolerations`만 바꾸는 갱신은 검사하지 않습니다. 그래서 enforce를 건 뒤에도 기존 파드에 label을 붙이는 일은 막히지 않습니다.

**user namespace**: 파드에 `hostUsers: false`를 주면 컨테이너 안의 uid가 노드의 다른 uid 범위로 옮겨집니다. 컨테이너 안에서는 root(0)여도 노드에서는 권한 없는 큰 번호의 uid라, 탈출해도 노드의 root가 아닙니다. 1.36부터 stable입니다. 노드의 커널과 런타임이 지원해야 하므로 매니지드 클러스터라면 지원 여부를 먼저 확인합니다.

**AppArmor와 SELinux**: seccomp가 시스템 콜을 거른다면, AppArmor와 SELinux는 파일 경로나 레이블 단위로 접근을 거릅니다. 노드 OS가 어느 쪽을 쓰느냐에 따라 다르고 baseline은 이 설정을 느슨하게 바꾸는 것만 막습니다.

**CEL 정책을 더 쓰려면**: 위 예의 `!c.image.endsWith(':latest')`는 tag를 아예 생략한 `python`(암묵적으로 latest)을 잡지 못하고 `initContainers`도 보지 않습니다. 실무 정책은 이런 빈틈을 하나씩 메웁니다. `variables`로 식의 중간 값을 이름 붙여 재사용하고, `messageExpression`으로 어느 컨테이너가 걸렸는지 메시지에 넣고, `paramKind`로 허용 레지스트리 목록을 ConfigMap 같은 별도 오브젝트에서 읽게 할 수 있습니다. 바인딩의 `validationActions`를 `[Warn, Audit]`로 시작해 영향을 본 뒤 `[Deny]`로 바꾸는 순서가 안전합니다.

**privileged가 필요한 것들**: CNI 플러그인, CSI 노드 드라이버, 노드 로그를 읽는 에이전트는 hostPath나 hostNetwork, privileged가 필요해서 baseline도 통과하지 못합니다. 이들을 앱과 같은 namespace에 두면 namespace 전체를 privileged로 낮춰야 하니, 처음부터 구성 요소별 namespace를 나눕니다.

참고한 공식 문서 (2026년 12월 확인, 쿠버네티스 v1.37 문서)

- Pod Security Standards: https://kubernetes.io/docs/concepts/security/pod-security-standards/
- Pod Security Admission: https://kubernetes.io/docs/concepts/security/pod-security-admission/
- namespace 라벨로 기준 걸기: https://kubernetes.io/docs/tasks/configure-pod-container/enforce-standards-namespace-labels/
- namespace 단위 PSS 적용 튜토리얼(경고 형식): https://kubernetes.io/docs/tutorials/security/ns-level-pss/
- 클러스터 단위 PSS 적용 튜토리얼(dry-run 경고 형식): https://kubernetes.io/docs/tutorials/security/cluster-level-pss/
- securityContext 설정: https://kubernetes.io/docs/tasks/configure-pod-container/security-context/
- seccomp(기본값 Unconfined, seccompDefault): https://kubernetes.io/docs/tutorials/security/seccomp/
- PodSecurityPolicy 제거: https://kubernetes.io/docs/concepts/security/pod-security-policy/
- admission controller(단계와 기본 활성 목록): https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/
- ValidatingAdmissionPolicy(1.30 stable): https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/
- MutatingAdmissionPolicy(1.36 stable): https://kubernetes.io/docs/reference/access-authn-authz/mutating-admission-policy/
- user namespace(1.36 stable): https://kubernetes.io/docs/concepts/workloads/pods/user-namespaces/
- RBAC 권장 사항(워크로드 생성 권한과 PSS): https://kubernetes.io/docs/concepts/security/rbac-good-practices/
- CKA·CKAD 커리큘럼(v1.37): https://github.com/cncf/curriculum

</details>
