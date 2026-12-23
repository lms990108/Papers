---
title: 장애 확인 (troubleshooting)
sidebar_position: 12
sidebar_custom_props:
  short: 장애 확인
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import TroublePodLifecycle from '@site/src/components/viz/infra/TroublePodLifecycle';
import Term from '@site/src/components/Term';

장애 확인은 배포한 앱이 기대대로 돌지 않을 때 어디서 멈췄는지 찾아가는 일입니다. `kubectl apply`의 성공은 API 서버가 매니페스트를 받아 저장했다는 데까지입니다. 파드를 실제로 띄우는 일은 그 뒤에 따로 진행됩니다. 이 페이지는 ingest-api를 배포했는데 "EAI가 보낸 문서가 들어오지 않는다"는 연락을 받았을 때 무엇을 어떤 순서로 보는지 정리합니다.

이런 상황에서 쓰입니다.

- **배포 직후**: 파드가 Running이 되지 않습니다.
- **재시작 반복**: 파드는 떠 있는데 RESTARTS 숫자가 계속 늘어납니다.
- **요청이 오지 않음**: 파드는 멀쩡해 보이는데 요청이 들어오지 않습니다.
- **파일이 안 써짐**: 앱은 도는데 덤프 파일이 생기지 않습니다.

## 문제점

`kubectl apply -f ingest-api.yaml`은 `deployment.apps/ingest-api configured` 한 줄을 남기고 끝납니다. 이 줄은 원하는 상태를 기록했다고 알려 줄 뿐입니다(→ [쿠버네티스 개요](./kubernetes-basics.md)). 그 뒤 파드는 여러 단계를 거쳐 뜨고 어느 단계에서든 멈출 수 있습니다. 보낸 쪽에서는 "연결이 안 된다"는 증상 하나로 보이지만, 멈춘 자리에 따라 원인도 볼 곳도 다릅니다.

<TroublePodLifecycle />

그림의 위쪽 세 단계(노드 배정, 이미지 받기, 컨테이너 만들기)는 앱 코드가 돌기 전이라 앱 로그가 아예 없습니다. 이때 원인은 쿠버네티스가 남기는 <Term>Events</Term>(클러스터 구성 요소가 "무엇을 하다가 무엇에 실패했다"를 적어 두는 기록)에 있습니다. 아래쪽 세 단계는 앱이 뜬 뒤라 원인이 주로 앱 로그에 남습니다. 어느 단계에서 멈췄는지부터 정하면 볼 곳이 반으로 줄어듭니다.

## 확인 순서

명령은 모두 namespace `rag`를 붙여 씁니다. `-n rag`를 빼면 `default` namespace를 보게 되어 "파드가 없다"는 엉뚱한 결과가 나옵니다.

### 1. get: 어느 단계에서 멈췄나

```bash
kubectl -n rag get pods -l app=ingest-api
```

```text
NAME                          READY   STATUS             RESTARTS      AGE
ingest-api-7d9c6b5f8-x2k4p    0/1     CrashLoopBackOff   4 (31s ago)   3m
```

세 열을 봅니다.

- **STATUS**: 멈춘 단계의 이름입니다. 그림 오른쪽에 있는 이름 중 하나가 나옵니다.
- **READY**: Ready인 컨테이너 수 / 전체 컨테이너 수입니다. `0/1`이면 Service가 이 파드에 요청을 보내지 않습니다.
- **RESTARTS**: 컨테이너가 다시 뜬 횟수입니다. 계속 늘고 있으면 컨테이너가 뜬 뒤에 죽고 있습니다.

파드가 하나도 보이지 않으면 Deployment가 파드를 만들지 못한 것이니 `kubectl -n rag describe deploy ingest-api`와 아래의 이벤트 목록을 봅니다.

### 2. describe와 Events: 쿠버네티스가 본 것

```bash
kubectl -n rag describe pod ingest-api-7d9c6b5f8-x2k4p
```

출력이 길지만 볼 곳은 두 군데입니다. 중간의 컨테이너 상태와 맨 아래의 Events입니다.

```text
    State:          Waiting
      Reason:       CrashLoopBackOff
    Last State:     Terminated
      Reason:       Error
      Exit Code:    1
    Ready:          False
    Restart Count:  4
...
Events:
  Type     Reason   Age                From     Message
  ----     ------   ----               ----     -------
  Warning  BackOff  12s (x10 over 2m)  kubelet  Back-off restarting failed container ingest-api in pod …
```

State는 지금 상태, Last State는 직전 컨테이너가 끝난 모습입니다. 재시작을 반복하는 파드라면 Last State의 Reason과 Exit Code가 왜 죽었는지 알려 줍니다. Events는 스케줄러와 <Term>kubelet</Term>이 이 파드에 대해 남긴 기록이고, 위쪽 세 단계에서 멈췄다면 원인이 여기에 그대로 적혀 있습니다.

파드가 여러 번 갈렸거나 이름을 모를 때는 namespace의 이벤트를 시간순으로 봅니다.

```bash
kubectl -n rag get events --sort-by=.metadata.creationTimestamp
```

이벤트는 기본 설정에서 1시간만 보관됩니다(kube-apiserver의 `--event-ttl` 기본값). 어제 생긴 일은 Events로 확인할 수 없으니 그때는 로그를 봅니다.

### 3. logs: 앱이 남긴 것

```bash
kubectl -n rag logs deploy/ingest-api                         # Deployment의 파드 하나를 골라 로그 출력
kubectl -n rag logs -f deploy/ingest-api                      # 새로 쌓이는 로그를 계속 따라 보기
kubectl -n rag logs ingest-api-7d9c6b5f8-x2k4p --previous     # 직전에 죽은 컨테이너의 로그
```

재시작을 반복하는 동안 지금 컨테이너는 막 떴거나 다음 기동을 기다리는 중이라 로그가 비어 있기 쉽습니다. 왜 죽었는지는 직전 컨테이너의 로그에 남아 있으니 `--previous`를 붙입니다. `deploy/ingest-api`로 부르면 파드 하나만 골라 보여 주므로, replicas가 2 이상이면 문제가 난 파드의 이름을 직접 적습니다.

### 4. exec: 컨테이너 안에서 직접 보기

```bash
kubectl -n rag exec deploy/ingest-api -- id
kubectl -n rag exec deploy/ingest-api -- ls -ld /usr/src/data/dump/v2
kubectl -n rag exec deploy/ingest-api -- sh -c 'env | cut -d= -f1 | sort'   # 값은 빼고 이름만
```

실행 중인 컨테이너 안에서 명령을 돌려 실행 사용자, 파일 권한, 환경 변수 이름을 확인합니다. 환경 변수에는 Secret에서 온 계정과 비밀번호도 들어 있으니 `env`를 그대로 찍지 말고 이름만 봅니다. exec는 컨테이너가 떠 있어야 되므로 재시작을 반복하는 중에는 잘 붙지 않고, 이미지에 셸이 없으면 `sh -c`도 쓸 수 없습니다.

### 5. rollout status: 배포가 끝났나

```bash
kubectl -n rag rollout status deploy/ingest-api
```

```text
Waiting for deployment "ingest-api" rollout to finish: 0 of 1 updated replicas are available...
deployment "ingest-api" successfully rolled out
```

새 이미지로 바꿨는데 옛 코드가 돈다면 배포가 아직 끝나지 않았을 수 있습니다. 롤링 업데이트는 새 파드가 Ready가 되어야 옛 파드를 내리므로, 새 파드가 위의 어느 단계에서 멈추면 옛 파드가 계속 요청을 받습니다(→ [파드와 디플로이먼트](./pod-deployment.md)). 진행이 600초(`progressDeadlineSeconds` 기본값) 동안 없으면 Deployment는 `ProgressDeadlineExceeded`로 표시되고, `rollout status`는 0이 아닌 종료 코드로 끝납니다. 배포 스크립트 마지막에 이 명령을 두면 실패한 배포를 바로 알아챌 수 있습니다.

## 상태별 원인과 첫 확인

자주 나오는 상태만 추렸습니다. 더 많은 상태는 [파드 상태로 원인 찾기](../practice/kubernetes/pod-status.md)에 있습니다.

| 증상 | 먼저 볼 명령 | 흔한 원인 |
| --- | --- | --- |
| `Pending` | `describe pod`의 Events, `get pvc` | 노드 CPU·메모리 부족, PVC가 Bound 안 됨 |
| `ErrImagePull`, `ImagePullBackOff` | `describe pod`의 Events | tag 오타, `imagePullSecrets` 누락, 레지스트리 권한 |
| `CreateContainerConfigError` | `describe pod`의 Events | 참조한 ConfigMap·Secret이나 키가 없음 |
| `CrashLoopBackOff` | `logs --previous`, `describe`의 Last State | 앱이 기동 직후 종료(설정·환경 변수 누락, 코드 오류) |
| Last State가 `OOMKilled`, RESTARTS 증가 | `describe`의 Last State | memory limits보다 많이 씀 |
| `Running`인데 READY `0/1` | `describe pod`의 Events | readinessProbe 실패 |
| `Running`, READY `1/1`인데 요청이 안 옴 | `get endpointslices`, `get pods --show-labels` | Service selector와 파드 label 불일치, targetPort 오류 |
| `Running`인데 파일이 안 써짐 | `logs`, `exec -- id`, `exec -- ls -ld` | 볼륨 디렉터리 권한, 파드마다 다른 mountPath |

### Pending: 노드에 배정되지 못함

<Term>Pending</Term>에서 멈춘 파드는 Events에 스케줄러가 남긴 `FailedScheduling`이 있습니다. 문구는 버전마다 조금씩 다르지만 이런 모양입니다.

```text
Warning  FailedScheduling  …  default-scheduler  0/3 nodes are available: 3 Insufficient memory. …
Warning  FailedScheduling  …  default-scheduler  0/3 nodes are available: pod has unbound immediate PersistentVolumeClaims. …
```

첫 줄은 노드 세 대 모두 파드가 요청한 메모리(`resources.requests`)만큼 여유가 없다는 뜻입니다. 예제 매니페스트처럼 requests를 적지 않았다면 이 이유로 멈추지는 않습니다. 적었다면 requests를 줄이거나 노드를 늘립니다.

둘째 줄은 파드가 쓰는 PVC `dump-storage`가 아직 실제 볼륨에 묶이지(Bound) 않아서 나옵니다.

```bash
kubectl -n rag get pvc dump-storage
```

```text
NAME           STATUS    VOLUME   CAPACITY   ACCESS MODES   STORAGECLASS   AGE
dump-storage   Pending                                      nfs-client     5m
```

STATUS가 `Pending`이면 `kubectl -n rag describe pvc dump-storage`의 Events에서 이유를 찾습니다. StorageClass 이름 오타, 볼륨을 만들어 줄 provisioner가 없는 경우가 흔합니다. StorageClass가 `WaitForFirstConsumer` 방식이면 파드가 배정되기 전까지 PVC가 Pending인 것이 정상이니 Events 문구를 함께 봅니다. → [볼륨과 PVC](./volume-pvc.md)

### ErrImagePull, ImagePullBackOff: 이미지를 받지 못함

노드가 이미지를 받다 실패하면 먼저 `ErrImagePull`이 뜨고 실패가 이어지면 다음 시도까지 기다리는 <Term>ImagePullBackOff</Term>로 바뀝니다. 기다리는 시간은 시도할 때마다 늘어 300초(5분)에서 멈춥니다. Events 문구는 컨테이너 런타임마다 다르지만 실마리가 되는 말은 비슷합니다.

```text
Warning  Failed  …  kubelet  Failed to pull image "registry.example.com/team/ingest-api:20261216.09261": … not found
Warning  Failed  …  kubelet  Failed to pull image "registry.example.com/team/ingest-api:20261216.092613": … 401 Unauthorized
```

- **tag 오타**: `not found`, `manifest unknown`이면 그 tag가 레지스트리에 없습니다. 첫 줄은 날짜 tag 끝자리가 빠진 경우입니다.
- **`imagePullSecrets` 누락**: `unauthorized`, `401`이면 레지스트리 계정을 못 쓴 것입니다. `registry-auth` Secret은 파드와 같은 namespace에 있어야 하므로 `kubectl -n rag get secret registry-auth`로 확인합니다.
- **레지스트리 권한**: Secret은 있는데 `denied`, `403`이면 그 계정에 저장소를 읽을 권한이 없습니다.
- **아키텍처**: `no matching manifest for linux/amd64`이면 노드 CPU에 맞는 이미지가 올라가지 않았습니다. → [컨테이너와 이미지](./container-image.md)

### CreateContainerConfigError: 컨테이너를 만들 설정이 없음

이미지는 받았는데 컨테이너에 넣을 설정이 없으면 <Term>CreateContainerConfigError</Term>가 됩니다. ingest-api는 `envFrom`으로 ConfigMap `ingest-api-config`와 Secret `ingest-api-auth`를 참조하므로, 둘 중 하나라도 `rag`에 없으면 여기서 멈춥니다.

```text
Warning  Failed  …  kubelet  Error: secret "ingest-api-auth" not found
```

흔한 원인은 Secret을 만들 때 `-n rag`를 빠뜨려 `default` namespace에 만든 경우입니다. `kubectl -n rag get secret ingest-api-auth`로 확인하고 `rag`에 다시 만들면, kubelet이 잠시 뒤 다시 시도해 컨테이너가 뜹니다. `env`의 `valueFrom.secretKeyRef`처럼 키 하나를 콕 집어 참조했는데 그 키가 Secret에 없을 때도 같은 상태가 됩니다. 앱 코드가 돌기 전이라 `kubectl logs`에는 아무것도 없습니다.

### CrashLoopBackOff: 뜨자마자 종료를 반복

<Term>CrashLoopBackOff</Term>는 컨테이너가 뜨자마자 종료하기를 되풀이해서 kubelet이 다음 재시작까지 기다리는 상태입니다. 원인이 앱 안에 있으니 `logs --previous`가 첫 확인입니다.

ingest-api의 예를 봅니다. Secret `ingest-api-auth`는 있는데 만들 때 키 이름을 `INGEST_AUTH_USER`로 잘못 적었다고 합시다. `envFrom`은 Secret에 있는 키를 있는 그대로 넣을 뿐이라 쿠버네티스 쪽에서는 문제가 없고 컨테이너도 만들어집니다. 그런데 앱은 `INGEST_AUTH_USERNAME`이 없어서 기동을 거부하고 종료 코드 1로 끝납니다. 아래 로그 문구는 예시이고, 실제 문구는 앱마다 다릅니다.

```bash
kubectl -n rag logs ingest-api-7d9c6b5f8-x2k4p --previous
```

```text
RuntimeError: INGEST_AUTH_USERNAME, INGEST_AUTH_PASSWORD가 없어 기동을 중단합니다
```

Secret 자체가 없으면 앞의 CreateContainerConfigError, Secret은 있는데 앱이 원하는 키가 없으면 CrashLoopBackOff입니다. 같은 "계정 설정 누락"이라도 어느 쪽에서 걸렸는지에 따라 상태 이름이 다릅니다.

재시작 사이의 기다림은 <Term>back-off</Term>(실패할 때마다 다음 시도까지의 간격을 늘리는 방식)로 늘어납니다. 첫 종료 뒤에는 바로 다시 띄우고, 그다음부터 10초에서 시작해 두 배씩 늘다가 300초(5분)에서 멈춥니다.

```text
종료 횟수     다시 띄우기까지 기다림
1번째         바로
2번째         10초
3번째         20초
4번째         40초
5번째         80초
6번째         160초
7번째         320초가 아니라 300초 (5분에서 멈춤)
그 뒤         300초마다
처음 일곱 번의 기다림 합   0 + 10 + 20 + 40 + 80 + 160 + 300 = 610초 ≈ 10분
```

배포하고 10분쯤 지나면 재시작이 5분에 한 번으로 느려지는 이유입니다. 이 상태에서 Secret을 고쳐도 지금 기다림이 끝나야 다시 뜨므로, 최대 5분을 기다리거나 `kubectl -n rag rollout restart deploy/ingest-api`로 새 파드를 만듭니다. 컨테이너가 10분 동안 문제없이 돌면 기다림은 처음 값으로 돌아갑니다.

앱 오류 말고 livenessProbe 실패로도 재시작이 반복됩니다. Events에 `Liveness probe failed`가 보이면 앱이 죽은 게 아니라 kubelet이 죽인 것입니다. → [상태 검사](./probes.md)

### OOMKilled: 메모리 한도를 넘음

컨테이너가 memory limits보다 많은 메모리를 쓰면 커널이 프로세스를 강제로 끝냅니다. RESTARTS가 늘고 `describe`의 Last State에 이렇게 남습니다.

```text
    Last State:     Terminated
      Reason:       OOMKilled
      Exit Code:    137
```

<Term>종료 코드</Term> 137은 128 + 9, 곧 SIGKILL(9번 시그널)로 끝났다는 뜻입니다. 앱이 스스로 끝낼 틈이 없어서 로그에는 보통 마지막 줄 없이 뚝 끊겨 있습니다. 예제 매니페스트에는 limits가 없지만, 운영에서 `resources.limits.memory: 512Mi` 같은 한도를 둔다면 큰 첨부를 통째로 메모리에 올리는 요청 하나로도 넘을 수 있습니다. limits를 실제 사용량에 맞게 올리거나 첨부를 나눠 읽게 고칩니다. 클러스터에 metrics-server가 있으면 `kubectl -n rag top pod`로 사용량을 볼 수 있습니다.

### Running인데 요청이 안 옴

READY 열부터 봅니다. `0/1`이면 readinessProbe가 실패하고 있는 것이고, Events에 이유가 남습니다.

```text
Warning  Unhealthy  …  kubelet  Readiness probe failed: Get "http://10.0.1.23:18083/health": context deadline exceeded …
```

`/health`가 1초(`timeoutSeconds` 기본값) 안에 답하지 못했습니다. 앱이 바쁜지, `/health`가 무거운 일을 하는지 봅니다. → [상태 검사](./probes.md)

READY가 `1/1`인데도 요청이 오지 않으면 Service가 이 파드를 고르지 못하는 경우가 많습니다. Service가 요청을 보낼 파드 IP 목록인 <Term>EndpointSlice</Term>를 확인합니다.

```bash
kubectl -n rag get endpointslices -l kubernetes.io/service-name=ingest-api
kubectl -n rag get pods --show-labels
kubectl -n rag get svc ingest-api -o jsonpath='{.spec.selector}'
```

ENDPOINTS 열이 비어 있으면(`<unset>`) Service의 selector `app: ingest-api`와 파드 label이 다른 것입니다. 오타 하나, 대소문자 하나로도 어긋납니다. 목록에 IP가 있는데도 안 된다면 Service의 `targetPort`가 컨테이너가 실제로 여는 18083인지 봅니다. 서버 밖에서 바로 확인하고 싶으면 port-forward로 붙어 봅니다.

```bash
kubectl -n rag port-forward svc/ingest-api 18183:18083
curl -s http://localhost:18183/health      # 다른 터미널에서
```

여기서 응답이 오면 파드와 Service까지는 정상이고, 남은 것은 클러스터 밖에서 들어오는 길입니다. → [서비스와 네트워킹](./service.md)

### 파일 쓰기 실패: 상태는 멀쩡한데 앱 로그에만

볼륨에 파일을 쓰지 못하는 문제는 STATUS에 드러나지 않습니다. 앱이 예외를 잡아 오류 응답만 돌려주면 파드는 Running, READY `1/1` 그대로이고 로그에만 흔적이 남습니다.

```text
PermissionError: [Errno 13] Permission denied: '/usr/src/data/dump/v2/…json'
```

컨테이너 안에서 실행 사용자와 디렉터리 주인을 비교합니다.

```bash
kubectl -n rag exec deploy/ingest-api -- id
kubectl -n rag exec deploy/ingest-api -- ls -ld /usr/src/data/dump/v2
```

```text
uid=1000 gid=1000 groups=1000
drwxr-xr-x 2 root root 4096 Dec 16 09:30 /usr/src/data/dump/v2
```

ingest-api는 `runAsUser: 1000`으로 도는데, 같은 볼륨을 쓰는 agent-api가 root로 이 디렉터리를 먼저 만들었습니다. 주인만 쓸 수 있는 권한(`drwxr-xr-x`)이라 uid 1000은 쓰지 못합니다. 반대로 ingest-api는 썼는데 agent-api가 `FileNotFoundError`를 낸다면, 두 파드가 같은 PVC를 서로 다른 경로에 붙여 덤프 파일에 적힌 절대 경로가 상대 파드에서는 없는 경로가 된 경우입니다. `kubectl -n rag describe deploy agent-api`의 Mounts 항목과 ingest-api의 mountPath를 나란히 봅니다. → [볼륨과 PVC](./volume-pvc.md)

## 정리

1. `kubectl apply` 성공은 기록이 끝났다는 뜻일 뿐
   - 파드는 노드 배정 → 이미지 받기 → 컨테이너 만들기 → 프로세스 시작 → 실행 → 요청 받기를 거치고, 어디서든 멈출 수 있음
   - 앞의 세 단계는 앱 로그가 없어 Events를, 뒤의 세 단계는 앱 로그를 봄
2. 확인 순서는 get → describe(Events) → logs(`--previous`) → exec → rollout status
   - `get`의 STATUS·READY·RESTARTS로 멈춘 단계를 정하고, 명령마다 `-n rag`를 붙임
   - 이벤트는 기본 1시간만 남음
3. 상태 이름이 원인의 범위를 알려 줌
   - Pending: 자원, PVC. ImagePullBackOff: tag, `imagePullSecrets`, 권한. CreateContainerConfigError: ConfigMap·Secret이나 키 없음
   - CrashLoopBackOff: 앱이 기동 직후 종료. 기다림은 10초부터 두 배씩 늘어 300초에서 멈춤
   - OOMKilled: 종료 코드 137, memory limits
4. Running이라고 정상은 아님
   - READY `0/1`이면 readiness 실패, `1/1`인데 요청이 없으면 EndpointSlice와 selector
   - 파일 쓰기 실패는 로그에만 남음. 실행 uid와 디렉터리 주인, 두 파드의 mountPath를 비교

## 퀴즈

<Quiz items={[
  {ask: 'STATUS가 CreateContainerConfigError이고 Events에 secret "ingest-api-auth" not found가 있습니다. 가장 먼저 할 일은 무엇입니까?', opts: ['kubectl logs --previous로 앱 로그를 본다', 'kubectl -n rag get secret ingest-api-auth로 rag namespace에 Secret이 있는지 보고, 없으면 rag에 만든다', '이미지 tag가 맞는지 레지스트리에서 확인한다'], ans: 1, why: '컨테이너를 만들기 전 단계에서 멈췄으므로 앱 로그는 없습니다. Events가 말하는 대로 Secret이 rag에 있는지 봅니다. -n을 빠뜨려 default에 만든 경우가 흔합니다. 이미지는 이미 받았기 때문에 이 단계까지 온 것입니다.'},
  {ask: '앱이 뜨자마자 매번 종료합니다. 첫 종료 뒤에는 바로 다시 띄우고, 그 뒤 기다림은 10초에서 시작해 두 배씩 늘어 300초에서 멈춥니다. 다섯 번째 종료 뒤에는 얼마나 기다립니까?', opts: ['40초', '80초', '160초'], ans: 1, why: '1번째 바로, 2번째 10초, 3번째 20초, 4번째 40초, 5번째 80초입니다. 6번째는 160초, 7번째는 320초가 아니라 300초에서 멈춥니다.'},
  {ask: '파드가 Running, READY 1/1, RESTARTS 0인데 요청이 하나도 오지 않습니다. kubectl get endpointslices의 ENDPOINTS가 비어 있습니다. 가장 그럴듯한 원인은 무엇입니까?', opts: ['readinessProbe가 실패하고 있다', 'Service의 selector와 파드의 label이 다르다', '이미지가 옛 버전이다'], ans: 1, why: 'READY가 1/1이면 readiness는 통과하고 있습니다. 그런데도 목록이 비었다면 Service가 selector로 이 파드를 고르지 못한 것입니다. get pods --show-labels와 Service의 selector를 나란히 봅니다.'},
]} />

## 영상으로 보기

- [Kubectl Basic Commands - Create and Debug Pod in a Minikube cluster](https://www.youtube.com/watch?v=azuwXALfyRg): TechWorld with Nana, 약 18분, 영어

<details>
<summary>더 깊이: 종료 코드, back-off 설정, 셸 없는 이미지, 참고한 공식 문서</summary>

**종료 코드 읽기.** Last State의 Exit Code는 컨테이너의 주 프로세스가 끝난 값입니다. 0은 정상 종료, 1처럼 작은 값은 앱이 스스로 오류로 끝낸 경우입니다. 128보다 크면 시그널로 끝났다는 뜻이고 128을 빼면 시그널 번호가 나옵니다. 137(128 + 9)은 SIGKILL, 143(128 + 15)은 SIGTERM입니다. 137이 늘 OOM인 것은 아닙니다. liveness 실패로 SIGTERM을 받고 유예 시간 안에 끝내지 못해 SIGKILL을 받아도 137이 되므로, 숫자보다 Reason(`OOMKilled`, `Error`)을 먼저 봅니다.

**back-off 설정.** 재시작 기다림 10초 → 300초는 기본값입니다. 2026년 12월 기준 문서에는 이를 바꾸는 기능 게이트가 두 개 있습니다. `ReduceDefaultCrashLoopBackOffDecay`(1.33부터 alpha, 기본 꺼짐)를 켜면 1초에서 시작해 60초에서 멈춥니다. `KubeletCrashLoopBackOffMax`(1.35부터 beta, 기본 켜짐)는 노드마다 kubelet 설정의 `crashLoopBackOff.maxContainerRestartPeriod`로 최대값을 1초~300초 사이에서 정하게 합니다. 이 값을 적지 않으면 300초 그대로입니다. 관리형 클러스터라면 노드 설정에 따라 다를 수 있습니다. 이미지 받기 back-off도 300초에서 멈춥니다.

**셸 없는 이미지.** 이미지에 `sh`가 없으면 `kubectl exec`로 할 수 있는 일이 적습니다. 이때는 `kubectl debug`로 디버깅 도구가 든 임시 컨테이너(ephemeral container)를 실행 중인 파드에 붙여 같은 프로세스와 네트워크를 볼 수 있습니다.

**Terminating에서 멈춤.** 파드를 지웠는데 Terminating에서 넘어가지 않으면 finalizer가 남아 있거나 admission webhook이 finalizer 제거를 막는 경우가 많습니다.

참고한 공식 문서 (2026년 12월 기준)

- Debug Pods(Pending, Waiting, Service의 EndpointSlice 확인): https://kubernetes.io/docs/tasks/debug/debug-application/debug-pods/
- Debug Running Pods(describe, Events, logs --previous, exec, kubectl debug): https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/
- Pod Lifecycle(phase, 컨테이너 상태, CrashLoopBackOff, 재시작 back-off, 기능 게이트): https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/
- Images(ImagePullBackOff, imagePullSecrets): https://kubernetes.io/docs/concepts/containers/images/
- Assign Memory Resources(OOMKilled, exit code 137): https://kubernetes.io/docs/tasks/configure-pod-container/assign-memory-resource/
- Configure a Pod to Use a ConfigMap(참조한 ConfigMap이 없으면 파드가 시작하지 않음): https://kubernetes.io/docs/tasks/configure-pod-container/configure-pod-configmap/
- Persistent Volumes(PVC 바인딩): https://kubernetes.io/docs/concepts/storage/persistent-volumes/
- Deployments(progressDeadlineSeconds, rollout status 종료 코드): https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- kubectl Quick Reference(get events --sort-by, logs deploy/, logs --previous): https://kubernetes.io/docs/reference/kubectl/quick-reference/
- kube-apiserver(--event-ttl 기본 1시간): https://kubernetes.io/docs/reference/command-line-tools-reference/kube-apiserver/

</details>
