---
title: 트러블슈팅 (troubleshooting)
sidebar_position: 3
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

파드가 안 뜨거나, 떴다가 죽거나, 떠 있는데 접속이 안 될 때 원인을 찾는 페이지입니다. `kubectl`이나 `ctr` 명령 자체가 오류를 내면 [명령부터 안 될 때](#명령부터-안-될-때)를 먼저 봅니다. `kubectl get pods`의 STATUS에 자주 나오는 말을 기준으로 정리했습니다. STATUS는 파드가 **어느 단계에서 멈췄는지** 알려 주므로 이름만 보고도 원인을 몇 가지로 좁힐 수 있습니다. 표에서 상태를 찾고, 아래 항목을 누르면 확인할 명령과 고치는 법이 펼쳐집니다.

## 상태 한눈에 보기

파드는 노드 고르기부터 실행까지 표의 순서대로 단계를 지납니다. 예를 들어 `CrashLoopBackOff`가 나왔다면 노드 배정과 이미지 받기는 이미 통과한 것입니다.

| 단계 | STATUS | 한 줄 원인 | 먼저 볼 것 |
| --- | --- | --- | --- |
| <Term>노드</Term> 고르기 | `Pending` | 노드에 자리가 없거나 조건에 맞는 노드가 없음, <Term>PVC</Term>가 준비 안 됨 | `describe`의 Events |
| | `SchedulingGated` | 누군가 배정을 일부러 막아 둠 | 파드의 `schedulingGates` |
| 준비 | `ContainerCreating` | 볼륨이나 네트워크를 붙이지 못함, 이미지가 큼 | `describe`의 Events |
| | `Init:0/2` 등 | 먼저 도는 준비용 컨테이너가 끝나지 않음 | `logs -c <INIT_CONTAINER>` |
| | `PodInitializing` | 준비용 컨테이너가 끝나고 앱 컨테이너를 준비하는 중 | `describe`의 Events |
| 이미지 받기 | `ErrImagePull`, `ImagePullBackOff` | 이미지 이름이나 tag 오타, 로그인 정보 없음, 레지스트리에 접근할 수 없음 | `describe`의 Events |
| | `InvalidImageName` | 이미지 이름의 형식이 틀림 | 매니페스트의 `image` |
| | `ErrImageNeverPull` | 받지 않기로 했는데 노드에 이미지가 없음 | 노드의 `crictl images` |
| 컨테이너 만들기 | `CreateContainerConfigError` | ConfigMap, Secret이나 그 안의 key가 없음 | `describe`의 Events |
| | `CreateContainerError` | 이름 충돌, 볼륨 경로 문제 등으로 만들지 못함 | `describe`의 Events |
| | `RunContainerError` | 만들었지만 시작하지 못함. 실행 파일이 없는 경우가 많음 | `describe`의 Events |
| 실행 | `CrashLoopBackOff` | 앱이 뜨자마자 죽는 일이 반복됨 | `logs --previous` |
| | `Error` | 앱이 오류로 끝남 | `logs`, 종료 코드 |
| | `OOMKilled` | 메모리 한도를 넘어 강제로 종료됨 | `describe`의 Last State |
| | `Running`인데 `0/1` | <Term k="readinessProbe">readiness probe</Term>가 실패함 | `describe`의 Events |
| | DaemonSet이 일부 노드에 없음 | 노드의 taint나 label, 자리 부족 | `get ds`, `describe node` |
| 끝 | `Completed` | 할 일을 마치고 정상 종료 | Job이면 정상 |
| | `Evicted` | 노드에 메모리나 디스크가 모자라 쫓겨남 | `describe`의 Message |
| | `Terminating` | 지워지는 중. 오래가면 막힌 것 | 노드 상태, finalizer |
| 노드 문제 | `Unknown`, `ContainerStatusUnknown` | 노드와 연락이 끊겨 상태를 모름 | `get nodes` |

## 어느 명령을 먼저 칠까

앱이 한 번이라도 떴는지를 먼저 봅니다. 앱이 뜨기 전에 멈춘 상태에서는 로그가 없으므로 Events를 보고, 떴다가 죽은 상태에서는 로그를 봅니다.

```bash
# 앱이 뜨기 전 (Pending, ContainerCreating, ImagePullBackOff, CreateContainerConfigError 등)
kubectl describe pod <POD_NAME> -n <NAMESPACE>        # 맨 아래 Events

# 앱이 떴다가 죽음 (CrashLoopBackOff, Error, OOMKilled)
kubectl logs <POD_NAME> -n <NAMESPACE> --previous     # 죽기 직전 로그

# 문제가 있는 파드만 추리기
kubectl get pods -A | grep -Ev 'Running|Completed'
```

마지막 명령은 `Running`인데 `0/1`인 파드를 걸러 버리므로 READY 칸은 따로 봅니다.

## 노드를 정하지 못함

<details className="command">
<summary>`Pending`</summary>

파드가 만들어졌지만 갈 노드가 정해지지 않았습니다. Events의 `FailedScheduling` 줄에 이유가 그대로 적혀 있습니다.

| Events에 보이는 말 | 원인 | 할 일 |
| --- | --- | --- |
| `Insufficient cpu`, `Insufficient memory` | 요청한 양만큼 남은 노드가 없음 | `requests`를 줄이거나 노드를 늘림 |
| `didn't match Pod's node affinity/selector` | `nodeSelector` 등에 맞는 노드가 없음 | 노드 label과 비교 |
| `untolerated taint` | 노드가 이 파드를 받지 않게 표시돼 있음 | 다른 노드를 쓰거나 toleration 추가 |
| `unbound immediate PersistentVolumeClaims` | PVC가 볼륨에 연결되지 않음 | `kubectl get pvc`, `describe pvc` |
| `unschedulable` | 노드를 `cordon`으로 막아 둠 | 점검이 끝났으면 `kubectl uncordon` |

```bash
kubectl describe pod <POD_NAME> -n <NAMESPACE>
kubectl describe node <NODE_NAME>     # Allocated resources에서 남은 자리 확인
kubectl get pvc -n <NAMESPACE>
```

Events가 비어 있다면 namespace의 사용량 제한이나 스케줄러 자체를 의심합니다. 파드가 아예 만들어지지 않았다면 `kubectl describe rs`에 `exceeded quota`가 있는지 봅니다.

자세한 설명: [클러스터와 노드](../../kubernetes/node.md)

</details>

<details className="command">
<summary>`SchedulingGated`</summary>

파드에 `schedulingGates`가 적혀 있어 스케줄러가 일부러 기다리고 있습니다. 대기열을 관리하는 도구가 순서가 될 때까지 막아 두는 경우입니다. 고장이 아니므로 그 도구의 대기열을 확인합니다.

```bash
kubectl get pod <POD_NAME> -n <NAMESPACE> -o jsonpath='{.spec.schedulingGates}'
```

</details>

## 준비 단계에서 멈춤

<details className="command">
<summary>`ContainerCreating`</summary>

노드는 정해졌고 볼륨과 네트워크를 붙이고 이미지를 받는 중입니다. 큰 이미지를 처음 받으면 몇 분 걸릴 수 있습니다. Events에 `Pulling image`가 마지막이면 기다리면 되고, 경고가 되풀이되면 막힌 것입니다.

| Events에 보이는 말 | 원인 | 할 일 |
| --- | --- | --- |
| `FailedMount`와 `configmap ... not found`, `secret ... not found` | 볼륨으로 붙일 ConfigMap이나 Secret이 없음 | 같은 namespace에 만듦 |
| `FailedMount`와 `mount.nfs` | NAS에 접근할 수 없거나 노드에 NFS 클라이언트가 없음 | 주소, 방화벽, `nfs-common` 확인 |
| `Multi-Attach error` | 한 노드에만 붙는 볼륨을 다른 노드의 파드가 아직 쓰고 있음 | 옛 파드가 내려갔는지 확인 |
| `FailedCreatePodSandBox` | 파드 네트워크를 만들지 못함 | 노드의 네트워크 플러그인(CNI) 파드 확인 |

```bash
kubectl describe pod <POD_NAME> -n <NAMESPACE>
kubectl get pods -n kube-system -o wide     # CNI 파드가 그 노드에서 도는지
```

ConfigMap이나 Secret이 없을 때 볼륨으로 붙였으면 `ContainerCreating`, 환경 변수로 넣었으면 `CreateContainerConfigError`로 나옵니다.

</details>

<details className="command">
<summary>`Init:0/2`, `Init:Error`, `Init:CrashLoopBackOff`, `PodInitializing`</summary>

앱보다 먼저 도는 준비용 컨테이너(init container)의 상태입니다. `Init:0/2`는 두 개 중 하나도 끝나지 않았다는 뜻입니다. `Init:` 뒤에 `Error`나 `ImagePullBackOff`가 붙으면 그 준비용 컨테이너에서 난 문제이고 고치는 법은 아래의 같은 이름과 같습니다.

`Init:0/1`에서 오래 멈춰 있으면 DB가 뜨기를 기다리는 식으로 무언가를 기다리는 중인 경우가 많습니다.

```bash
# 준비용 컨테이너 이름 보기
kubectl get pod <POD_NAME> -n <NAMESPACE> -o jsonpath='{.spec.initContainers[*].name}'

# 그 컨테이너의 로그 보기
kubectl logs <POD_NAME> -n <NAMESPACE> -c <INIT_CONTAINER>
```

`PodInitializing`은 준비용 컨테이너가 끝나고 앱 컨테이너를 준비하는 중이라 보통 금방 지나갑니다.

</details>

## 이미지를 받지 못함

<details className="command">
<summary>`ErrImagePull`, `ImagePullBackOff`</summary>

노드가 이미지를 받지 못했습니다. 둘은 같은 문제입니다. 막 실패했을 때가 `ErrImagePull`, 다음 시도를 기다리는 동안이 `ImagePullBackOff`입니다. Events의 `Failed to pull image` 뒤를 읽습니다.

| Events에 보이는 말 | 원인 | 할 일 |
| --- | --- | --- |
| `not found`, `manifest unknown` | 이름이나 tag가 레지스트리에 없음 | 오타 확인, 이미지를 올렸는지 확인 |
| `401`, `unauthorized`, `pull access denied` | 로그인 정보가 없거나 틀림. 이름 오타일 때도 나옴 | `imagePullSecrets`가 같은 namespace에 있는지 확인 |
| `403`, `denied` | 계정에 읽을 권한이 없음 | 레지스트리에서 권한 부여 |
| `no such host`, `i/o timeout`, `connection refused` | 노드에서 레지스트리에 접근할 수 없음 | 노드에서 주소와 방화벽 확인 |
| `x509: certificate signed by unknown authority` | 사설 인증서를 노드가 믿지 않음 | 노드에 레지스트리 등록 |
| `server gave HTTP response to HTTPS client` | HTTP 레지스트리에 HTTPS로 접속함 | 노드에 HTTP로 등록 |
| `no matching manifest for linux/amd64` | 노드 CPU용 이미지가 없음 | `--platform`을 맞춰 다시 빌드 |
| `toomanyrequests` | Docker Hub의 받기 횟수 제한 | 로그인하거나 사내 레지스트리로 옮김 |

```bash
kubectl describe pod <POD_NAME> -n <NAMESPACE>

# 노드에서 직접 받아 보기
sudo crictl pull <REGISTRY>/<IMAGE_NAME>:<TAG>
```

인증서와 HTTP 레지스트리 등록은 [사내 레지스트리 등록](./containerd.md#사내-레지스트리-등록), 파일로 넣은 이미지를 못 찾는 경우는 [이미지 배포 시나리오](./image-scenarios.md#안-될-때)에 있습니다.

</details>

<details className="command">
<summary>`InvalidImageName`</summary>

이미지 이름의 형식이 틀려 받으려는 시도조차 하지 못했습니다. 대문자가 섞였거나, `https://`를 앞에 붙였거나, `:`가 두 번 들어갔거나, 배포 스크립트의 변수가 비어 `myapp:`으로 끝난 경우입니다.

```bash
kubectl get pod <POD_NAME> -n <NAMESPACE> -o jsonpath='{.spec.containers[*].image}'
```

</details>

<details className="command">
<summary>`ErrImageNeverPull`</summary>

`imagePullPolicy: Never`라서 레지스트리에서 받지 않는데 노드에도 이미지가 없습니다. 파드가 뜬 노드에 이미지를 넣거나 `IfNotPresent`로 바꿉니다. 이미지는 노드마다 따로 넣어야 하므로 다른 노드에만 넣은 것은 아닌지 봅니다.

```bash
kubectl get pod <POD_NAME> -n <NAMESPACE> -o wide     # 어느 노드인지
sudo crictl images | grep <IMAGE_NAME>                # 그 노드에서
```

</details>

## 컨테이너를 만들지 못함

<details className="command">
<summary>`CreateContainerConfigError`</summary>

환경 변수로 넣을 ConfigMap이나 Secret을 찾지 못했습니다. Events에 무엇이 없는지 적혀 있습니다.

| Events에 보이는 말 | 원인 | 할 일 |
| --- | --- | --- |
| `secret "..." not found` | Secret이 없거나 다른 namespace에 있음 | 파드와 같은 namespace에 만듦 |
| `couldn't find key ... in Secret` | Secret은 있는데 그 안에 key가 없음 | key 이름을 맞춤 |
| `container has runAsNonRoot and image will run as root` | root를 금지했는데 이미지가 root로 돎 | `runAsUser`를 적거나 이미지를 고침 |

```bash
kubectl get configmap,secret -n <NAMESPACE>
kubectl describe secret <SECRET_NAME> -n <NAMESPACE>     # key 이름만 나온다
```

빠진 것을 만들면 잠시 뒤 저절로 다시 시도합니다. 만드는 순서는 [Secret 시나리오](./kubectl.md#시나리오-아이디와-비밀번호를-secret으로-넣기)에 있습니다.

</details>

<details className="command">
<summary>`CreateContainerError`, `RunContainerError`</summary>

`CreateContainerError`는 컨테이너를 만들지 못한 것이고 `RunContainerError`는 만들었지만 시작하지 못한 것입니다. 앱이 돌기 전이라 로그가 없으니 Events를 봅니다. 같은 원인이라도 런타임에 따라 둘 중 어느 쪽으로도 나올 수 있고, 되풀이되면 `CrashLoopBackOff`로 보이기도 합니다.

| Events에 보이는 말 | 원인 | 할 일 |
| --- | --- | --- |
| `executable file not found in $PATH` | `command`에 적은 프로그램이 이미지에 없음 | 이름과 경로 확인 |
| `no such file or directory` | 실행 파일이나 스크립트의 첫 줄에 적힌 프로그램이 없음 | 경로, 스크립트 첫 줄, 윈도우 줄바꿈 확인 |
| `permission denied` | 실행 권한이 없음 | Dockerfile에서 `chmod +x` |
| `not a directory` | 파일 자리에 폴더를, 폴더 자리에 파일을 붙임 | `mountPath`와 `subPath` 확인 |

```bash
kubectl describe pod <POD_NAME> -n <NAMESPACE>

# 이미지 안에 그 파일이 있는지 내 PC에서 보기
docker run --rm -it --entrypoint sh <IMAGE_NAME>:<TAG>
```

</details>

## 떴다가 죽음

<details className="command">
<summary>`CrashLoopBackOff`</summary>

앱이 뜨자마자 죽어서 계속 다시 띄우는 중입니다. 다시 띄우는 간격은 최대 5분까지 늘어납니다. `CrashLoopBackOff`는 결과일 뿐이고 원인은 죽기 직전 로그와 종료 코드에 있습니다.

```bash
# 1. 죽기 직전 로그
kubectl logs <POD_NAME> -n <NAMESPACE> --previous

# 2. 종료 코드와 이유
kubectl describe pod <POD_NAME> -n <NAMESPACE> | grep -A 5 'Last State'
```

| 보이는 것 | 원인 | 할 일 |
| --- | --- | --- |
| 로그에 설정이나 환경 변수 오류 | 빠진 값, 틀린 key 이름 | `envFrom`, Secret 확인 |
| 로그에 `connection refused` | DB 같은 다른 서비스에 연결하지 못함 | 주소, 상대 서비스의 상태 확인 |
| 로그가 비어 있고 종료 코드 0 | 할 일을 마치고 바로 끝나는 명령 | 계속 도는 명령으로 바꾸거나 Job으로 띄움 |
| 종료 코드 137과 `OOMKilled` | 메모리 한도 초과 | 아래 `OOMKilled` |
| Events에 `Liveness probe failed` | 앱이 늦게 뜨는데 먼저 죽임 | startup probe를 두거나 시간을 늘림 |
| 로그에 `exec format error` | 이미지와 노드의 CPU가 다름 | `--platform`을 맞춰 다시 빌드 |

고친 뒤에도 기다리는 시간이 남아 바로 뜨지 않을 수 있습니다. `kubectl rollout restart deploy/<DEPLOYMENT_NAME>`으로 새 파드를 만들면 바로 확인됩니다.

</details>

<details className="command">
<summary>`Error`</summary>

컨테이너가 0이 아닌 종료 코드로 끝났습니다. Deployment의 파드라면 곧 다시 떠서 `CrashLoopBackOff`로 이어집니다. 다시 띄우지 않는 Job의 파드라면 `Error`로 남습니다.

```bash
kubectl logs <POD_NAME> -n <NAMESPACE>
kubectl describe pod <POD_NAME> -n <NAMESPACE> | grep 'Exit Code'
```

</details>

<details className="command">
<summary>`OOMKilled`</summary>

컨테이너가 메모리 한도(`limits.memory`)를 넘어 강제로 종료됐습니다. 잠깐 보였다가 `Running`이나 `CrashLoopBackOff`로 바뀌므로 `RESTARTS`가 늘었다면 `describe`의 Last State를 봅니다. 앱이 정리할 틈 없이 끝나 로그는 중간에 끊겨 있습니다.

```bash
kubectl describe pod <POD_NAME> -n <NAMESPACE> | grep -A 5 'Last State'
kubectl top pod <POD_NAME> -n <NAMESPACE> --containers
```

뜨자마자 죽으면 한도가 너무 작은 것이고, 며칠에 한 번씩 죽으면 메모리가 조금씩 새는 것일 수 있습니다. 앞의 경우는 한도를 올리고, 뒤의 경우는 사용량이 계속 오르는지부터 봅니다.

자세한 설명: [리소스 요청과 제한](../../workloads/resources.md)

</details>

## Running인데 이상함

<details className="command">
<summary>`Running`인데 READY가 `0/1`</summary>

앱은 떠 있지만 준비 확인(readiness probe)을 통과하지 못해 Service가 요청을 보내지 않습니다. STATUS만 보면 정상으로 보여 놓치기 쉽습니다.

| Events에 보이는 말 | 원인 | 할 일 |
| --- | --- | --- |
| `connection refused` | 앱이 아직 안 떴거나 포트가 다름 | probe의 `port`와 앱 포트 비교 |
| `HTTP probe failed with statuscode: 404` | 확인하는 주소가 없음 | probe의 `path` 확인 |
| `statuscode: 503` | 앱이 스스로 준비되지 않았다고 답함 | 앱이 확인하는 DB 등의 상태 |
| `context deadline exceeded` | 제한 시간 안에 답하지 못함 | 앱의 부하, `timeoutSeconds` |

파드에 컨테이너가 둘이면 `1/2`처럼 나옵니다. `kubectl logs -c <CONTAINER_NAME>`으로 준비되지 않은 쪽을 봅니다.

자세한 설명: [상태 검사](../../kubernetes/probes.md)

</details>

<details className="command">
<summary>`Running`, `1/1`인데 접속이 안 됨</summary>

파드는 정상이고 파드까지 가는 길이 문제입니다. 안쪽부터 하나씩 확인합니다.

```bash
# 1. 파드에 바로 붙어 보기. 되면 앱은 정상
kubectl port-forward pod/<POD_NAME> 8080:<CONTAINER_PORT> -n <NAMESPACE>

# 2. Service가 파드를 찾았는지. 비어 있으면 selector와 label이 다름
kubectl get endpointslices -l kubernetes.io/service-name=<SERVICE_NAME> -n <NAMESPACE>

# 3. 클러스터 밖에서 들어오는 길
kubectl describe ingress <INGRESS_NAME> -n <NAMESPACE>
```

앱이 `127.0.0.1`에서만 듣고 있으면 1번은 되는데 Service로는 안 됩니다. 앱이 `0.0.0.0`에서 듣도록 바꿉니다.

</details>

## 일부 노드에만 안 뜸

<details className="command">
<summary>DaemonSet이 특정 노드에 없음</summary>

로그 수집기나 모니터링 에이전트처럼 노드마다 하나씩 있어야 할 파드가 몇몇 노드에만 없는 경우입니다. 먼저 숫자를 비교합니다.

```bash
kubectl get ds <DAEMONSET_NAME> -n <NAMESPACE>
kubectl get nodes
```

| 보이는 것 | 뜻 | 볼 곳 |
| --- | --- | --- |
| DESIRED가 노드 수보다 작음 | 그 노드는 처음부터 대상이 아님 | 노드의 taint, `nodeSelector` |
| CURRENT가 DESIRED보다 작음 | 파드를 만들지 못함 | `kubectl describe ds`의 Events |
| READY가 CURRENT보다 작음 | 파드는 있는데 준비되지 않음 | 그 파드의 STATUS |

어느 노드에 없는지는 전체 노드에서 파드가 뜬 노드를 빼서 찾습니다. bash나 zsh에서 칩니다.

```bash
comm -23 \
  <(kubectl get nodes -o name | cut -d/ -f2 | sort) \
  <(kubectl get pods -n <NAMESPACE> -l <LABEL_KEY>=<LABEL_VALUE> \
      -o jsonpath='{range .items[*]}{.spec.nodeName}{"\n"}{end}' | sort)
```

찾은 노드를 봅니다.

```bash
kubectl describe node <NODE_NAME> | grep -A 3 Taints
kubectl get node <NODE_NAME> --show-labels
```

| 원인 | 할 일 |
| --- | --- |
| 노드에 taint가 있음. 컨트롤 플레인이나 GPU 노드가 흔함 | 그 노드에도 띄워야 하면 DaemonSet에 `tolerations` 추가 |
| `nodeSelector`의 label이 노드에 없음 | 노드에 label을 붙이거나 조건 수정 |
| 파드가 `Pending`이고 `Insufficient cpu`, `Insufficient memory` | 노드가 이미 꽉 참. `requests`를 줄이거나 `priorityClassName`을 높여 먼저 자리를 잡게 함 |
| 파드가 `Pending`이고 `didn't have free ports` | 같은 `hostPort`를 쓰는 파드가 이미 있음 |
| 노드가 `NotReady` | 노드부터 복구 |

새로 추가한 노드에만 없다면 taint와 label부터 봅니다. 기존 노드에 붙어 있던 label을 새 노드에 빠뜨린 경우가 많습니다.

자세한 설명: [DaemonSet과 StatefulSet](../../workloads/daemonset-statefulset.md)

</details>

## 끝났거나 사라지는 중

<details className="command">
<summary>`Completed`</summary>

컨테이너가 종료 코드 0으로 끝났습니다. Job과 CronJob의 파드라면 정상입니다. Deployment의 파드가 `Completed`와 `CrashLoopBackOff`를 오간다면 계속 떠 있어야 할 앱이 바로 끝나고 있는 것입니다. 이미지의 시작 명령이 서버를 띄우는 명령인지 확인합니다.

</details>

<details className="command">
<summary>`Evicted`</summary>

노드에 메모리나 디스크가 모자라 kubelet이 파드를 내보냈습니다. 지워지지 않고 기록으로 남아 있을 뿐이고, Deployment의 파드라면 다른 곳에 새로 떠 있습니다.

```bash
# 쫓겨난 이유
kubectl get pod <POD_NAME> -n <NAMESPACE> -o jsonpath='{.status.message}'

# 노드가 아직 부족한지 (MemoryPressure, DiskPressure)
kubectl describe node <NODE_NAME> | grep -A 8 Conditions

# 실패한 파드의 기록 지우기. Evicted 말고 Error로 끝난 파드도 함께 지워진다
kubectl delete pods -n <NAMESPACE> --field-selector=status.phase=Failed
```

`The node was low on resource: ephemeral-storage`면 디스크입니다. 로그나 임시 파일을 컨테이너 안에 쌓는 앱이 없는지 봅니다.

</details>

<details className="command">
<summary>`Terminating`에서 안 사라짐</summary>

지우라는 요청은 받았는데 끝나지 않습니다. 앱이 종료 신호를 받아도 기본 30초 뒤에는 강제로 끝나므로, 몇 분이 지나도 남아 있으면 다른 이유입니다.

| 원인 | 확인 | 할 일 |
| --- | --- | --- |
| 노드가 죽어 확인을 못 받음 | `kubectl get nodes`에서 `NotReady` | 노드를 되살리거나 클러스터에서 제거 |
| finalizer가 남음 | `-o jsonpath='{.metadata.finalizers}'` | 그 작업을 맡은 컨트롤러가 도는지 확인 |
| 볼륨을 떼지 못함 | Events, NAS 연결 상태 | 저장소 연결 복구 |

```bash
# 마지막 수단. 노드에서 정말 꺼졌는지 확인한 뒤에만 쓴다
kubectl delete pod <POD_NAME> -n <NAMESPACE> --grace-period=0 --force
```

**주의**: `--force`는 명단에서 지울 뿐 노드의 컨테이너가 꺼졌는지는 확인하지 않습니다. DB처럼 하나만 떠야 하는 앱에 쓰면 둘이 같은 데이터에 쓸 수 있습니다.

</details>

<details className="command">
<summary>`Unknown`, `ContainerStatusUnknown`</summary>

노드와 연락이 끊겨 파드가 어떤 상태인지 알 수 없습니다. 파드가 아니라 노드를 봅니다.

```bash
kubectl get nodes
kubectl describe node <NODE_NAME>

# 노드에 접속해서
sudo systemctl status kubelet containerd
```

자세한 설명: [클러스터 장애 확인](../../cluster/cluster-troubleshooting.md#노드가-notready일-때)

</details>

## 명령부터 안 될 때

파드를 보기도 전에 명령이 오류를 내는 경우입니다. 대개 앱이 아니라 접속 정보나 권한이 문제입니다.

<details className="command">
<summary>`kubectl`이 `couldn't get current server API group list`를 낼 때</summary>

`kubectl`은 정해진 주소로 요청을 보내고 답을 표로 보여 주는 프로그램입니다. 주소와 로그인 정보는 <Term>kubeconfig</Term> 파일에서 읽습니다. 이 파일이 없으면 `localhost:8080`으로 접속하는데, 거기에는 보통 쿠버네티스가 없습니다. 같은 서버라도 kubeconfig는 계정마다 따로 있어서, 계정을 바꾸면 되던 명령이 안 되기도 합니다.

| 오류 | 뜻 |
| --- | --- |
| `localhost:8080 was refused` | kubeconfig가 없고, 8080 포트에 아무것도 없음 |
| `the server could not find the requested resource` | 응답은 왔지만 쿠버네티스가 아닐 수 있음. 8080에 다른 프로그램이 떠 있는 경우 |
| `Unauthorized`, `Forbidden` | API 서버에는 접속했지만 로그인 정보나 권한이 문제 |
| `No resources found` | 정상. 조건에 맞는 것이 없을 뿐이니 `-n`이 맞는지 확인 |

```bash
# 실제로 어느 주소에 요청하는지 본다
kubectl get namespaces -v=6 2>&1 | grep -i http | head -3

# 이 계정에 kubeconfig가 있는지 본다
whoami
ls -l ~/.kube/config
echo $KUBECONFIG
```

`localhost:8080`이 보이면 kubeconfig가 있는 계정으로 바꿔서 다시 칩니다. 어느 계정인지는 서버를 설치한 사람에게 묻습니다.

```bash
sudo su - <USER>
kubectl get namespaces
```

**주의**: `/etc/kubernetes/admin.conf`는 클러스터의 모든 것을 바꿀 수 있는 관리자 파일입니다. 여러 사람이 쓰는 계정에 복사하지 않습니다.

</details>

<details className="command">
<summary>`ctr`이 `containerd.sock: connect: permission denied`를 낼 때</summary>

`ctr`은 `/run/containerd/containerd.sock`이라는 파일을 통해 <Term>containerd</Term>에 명령합니다. 이 파일은 보통 <Term>root</Term>만 쓸 수 있습니다. `sudo`를 붙이거나 root로 칩니다.

```bash
sudo ctr -n k8s.io images import <FILE>.tar.gz

# sudo: ctr: command not found가 나오면 전체 경로로 친다
sudo "$(command -v ctr)" -n k8s.io images import <FILE>.tar.gz
```

`command not found`는 `sudo`가 내 계정과 다른 폴더 목록에서 명령을 찾기 때문에 나옵니다.

root로 넣은 이미지를 다른 계정에서 쓸 수 있는지는 걱정하지 않아도 됩니다. 이미지는 계정이 아니라 그 서버의 containerd에 저장됩니다. 넣을 때만 root가 필요하고, 배포는 `kubectl`이 되는 계정으로 하면 됩니다.

</details>

## 종료 코드 읽기

`describe`의 Last State에 나오는 Exit Code입니다. 128보다 크면 128을 뺀 값이 앱을 끝낸 <Term>시그널</Term>의 번호입니다.

| 종료 코드 | 뜻 | 흔한 원인 |
| --- | --- | --- |
| 0 | 정상 종료 | 할 일을 마침. 계속 떠야 하는 앱이면 시작 명령 확인 |
| 1 | 앱이 낸 일반 오류 | 로그에 원인이 있음 |
| 2 | 앱이나 셸이 정한 오류 | 잘못된 옵션, 스크립트 문법 오류 |
| 126 | 파일은 있지만 실행할 수 없음 | 실행 권한 없음 |
| 127 | 명령을 찾지 못함 | 경로 오타, 이미지에 프로그램이 없음 |
| 137 | 강제 종료 (128 + 9, SIGKILL) | 메모리 초과, 종료 신호를 받고도 제때 끝나지 않음 |
| 139 | 잘못된 메모리 접근 (128 + 11, SIGSEGV) | 네이티브 라이브러리 충돌 |
| 143 | 종료 요청으로 끝남 (128 + 15, SIGTERM) | 배포나 삭제로 내려감. 보통 정상 |

## 같이 보면 좋은 문서

- [장애 확인](../../kubernetes/troubleshooting.md): 상태가 바뀌는 과정을 예제 하나로 따라가며 설명
- [kubectl 명령어](./kubectl.md#파드가-안-뜰-때): `describe`, `events`, `debug`의 옵션
- [클러스터 장애 확인](../../cluster/cluster-troubleshooting.md): 노드나 클러스터 자체가 문제일 때
