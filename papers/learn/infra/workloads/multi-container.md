---
title: 멀티 컨테이너 파드 (multi-container Pod)
sidebar_position: 3
sidebar_custom_props:
  short: 멀티 컨테이너
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import MultiContainerStartupRace from '@site/src/components/viz/infra/workloads/MultiContainerStartupRace';
import MultiContainerLifecycle from '@site/src/components/viz/infra/workloads/MultiContainerLifecycle';
import Term from '@site/src/components/Term';

[파드](../kubernetes/pod-deployment.md)에는 컨테이너를 여러 개 넣을 수 있습니다. 앱 컨테이너 하나를 중심에 두고, 앱이 뜨기 전에 한 번 돌고 끝나는 <Term>init 컨테이너</Term>나 앱 옆에서 계속 도는 <Term>사이드카</Term>를 붙이는 식입니다. 같은 파드의 컨테이너는 같은 노드에 함께 뜨고 네트워크와 볼륨을 나눠 씁니다. 앱 이미지를 고치지 않고도 기능을 덧붙일 수 있습니다.

예제에서는 `ingest-api` 파드에 두 가지를 붙입니다. 하나는 `agent-api`가 응답할 때까지 기다렸다가 끝나는 init 컨테이너, 다른 하나는 `ingest-api`가 파일로 남기는 접근 로그를 읽어 로그 저장소로 보내는 사이드카 `log-shipper`입니다.

이런 상황에서 쓰입니다.

- **앱이 뜨기 전 준비**: 의존 서비스 기다리기, 설정 파일 만들기, 볼륨 디렉터리 소유자 맞추기. 예를 들어 root가 만든 덤프 디렉터리에 uid 1000인 앱이 쓰지 못할 때, init 컨테이너가 먼저 소유자를 바꿔 둡니다.
- **앱 옆에서 계속 도는 보조 프로그램**: 로그 보내기, 외부로 나가는 요청의 프록시, 인증서 갱신, 메트릭 형식 바꾸기.
- **Job에 보조 프로그램 붙이기**: 재색인 Job에 로그 전송기를 붙여도 Job이 제때 끝나게 하기.
- **시험**: CKAD 커리큘럼(v1.37)에 "멀티 컨테이너 파드 설계 패턴 이해(사이드카, init 등)"가 그대로 들어 있습니다.

## 문제점

클러스터를 재부팅하거나 두 앱을 한꺼번에 처음 배포하면 `ingest-api`와 `agent-api`가 동시에 뜹니다. `agent-api`는 모델과 색인 설정을 읽느라 Ready까지 60초가 걸리고, `ingest-api`는 3초면 뜹니다. `ingest-api`가 기동할 때 `agent-api`에 한 번 연결해 보고, 실패하면 설정이 틀린 것으로 보고 종료하도록 만들었다고 합시다. 아래 그림의 가운데 줄이 그때 일어나는 일입니다.

<MultiContainerStartupRace />

`ingest-api`는 3초 만에 종료하고 kubelet은 한 번은 곧바로 다시 띄웁니다. 그다음부터는 10초, 20초, 40초로 기다리는 시간을 늘립니다. 그래서 3초, 6초, 19초, 42초에 종료합니다. `agent-api`는 60초에 이미 준비되었지만 `ingest-api`는 40초 대기를 마친 82초에야 다시 떠서 87초에 Ready가 됩니다. 그 사이 RESTARTS가 4가 되고 기다리는 동안 상태가 `CrashLoopBackOff`로 보여 장애 알림이 울립니다. `agent-api`가 5분 걸리는 날이면 대기 시간이 최대 5분까지 늘어 준비된 뒤에도 몇 분을 더 놉니다.

앱 코드에 "agent-api가 뜰 때까지 다시 시도" 반복문을 넣을 수도 있습니다. 하지만 앱마다 같은 코드를 넣어야 하고, 기다리는 데 쓸 `wget` 같은 도구를 앱 이미지에 넣으면 이미지가 커지고 공격받을 곳도 늘어납니다.

로그도 비슷합니다. `ingest-api`의 gunicorn이 접근 로그를 표준 출력이 아니라 `/usr/src/app/logs/access.log` 파일에 쓰면, `kubectl logs`에도 보이지 않고 노드마다 도는 로그 수집기([DaemonSet](./daemonset-statefulset.md))도 읽지 못합니다. 노드 수집기는 컨테이너의 표준 출력이 쌓이는 `/var/log/pods`만 보기 때문입니다. 그 파일을 읽을 수 있는 것은 같은 파드 안의 컨테이너뿐입니다.

그림 아래 줄처럼 init 컨테이너가 먼저 `agent-api`를 기다리면 `ingest-api`는 62초에 한 번 떠서 67초에 Ready가 됩니다. 재시작도 알림도 없습니다.

## 같은 파드 안에서 나눠 쓰는 것

컨테이너를 같은 파드에 넣을지 판단하려면 무엇을 나눠 쓰는지부터 알아야 합니다.

- **네트워크**: 파드 IP 하나를 함께 씁니다. 같은 파드의 컨테이너끼리는 `localhost:포트`로 부릅니다. 그래서 두 컨테이너가 같은 포트를 열 수 없습니다. `ingest-api`가 18083을 쓰면 사이드카는 다른 포트를 써야 합니다.
- **볼륨**: 파드에 선언한 볼륨을 컨테이너마다 원하는 경로에 붙입니다. 파일을 주고받을 때는 보통 <Term>emptyDir</Term>을 씁니다. 파드가 노드에 생길 때 빈 디렉터리로 만들어지고, 컨테이너가 다시 시작해도 남으며, 파드가 지워질 때 함께 지워집니다.
- **수명과 노드**: 같은 노드에 함께 뜨고 함께 지워집니다. replicas를 3으로 늘리면 사이드카도 3개가 됩니다.

나눠 쓰지 않는 것도 있습니다. 파일 시스템은 컨테이너마다 자기 이미지의 것이라, 볼륨으로 붙인 경로 밖의 파일은 서로 보이지 않습니다. 프로세스도 기본으로는 서로 보이지 않고 `shareProcessNamespace: true`를 적어야 `ps`로 보입니다.

그래서 `ingest-api`와 `agent-api`를 한 파드에 넣으면 안 됩니다. 둘은 따로 늘리고 따로 배포해야 하는 별개의 서비스이고 [Service](../kubernetes/service.md)로 부르면 됩니다. 한 파드에 넣을 것은 앱 하나와, 그 앱 없이는 의미가 없는 보조 프로그램입니다.

## init 컨테이너

### 순서대로 돌고 끝난다

```yaml
spec:
  template:
    spec:
      securityContext: {runAsUser: 1000, runAsGroup: 1000}
      initContainers:
        - name: wait-agent-api
          image: busybox:1.36
          command: ["sh", "-c",
            "until wget -q -T 2 -O /dev/null http://agent-api:18081/health; do echo waiting; sleep 2; done"]
        - name: fix-dump-owner
          image: busybox:1.36
          securityContext: {runAsUser: 0}          # 소유자를 바꾸려고 이 컨테이너만 root
          command: ["sh", "-c", "mkdir -p /usr/src/data/dump/v2 && chown 1000:1000 /usr/src/data/dump/v2"]
          volumeMounts:
            - {name: dump, mountPath: /usr/src/data/dump}
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261216.092613
          # 이하 기존과 같음
```

`agent-api`에도 `/health`가 있다고 가정한 예입니다. init 컨테이너는 `initContainers`에 적은 순서대로 하나씩 돕니다. 하나가 종료 코드 0으로 끝나야 다음 것이 시작되고, 모두 끝나야 `containers`의 앱 컨테이너가 시작됩니다. 위 예에서는 `wait-agent-api`가 끝나야 `fix-dump-owner`가 돌고, 그다음에 `ingest-api`가 뜹니다.

그동안 `kubectl get pods`의 STATUS는 이렇게 바뀝니다.

```text
NAME                          READY   STATUS            RESTARTS   AGE
ingest-api-6d8f9c7b5-q4w2e    0/1     Init:0/2          0          20s
ingest-api-6d8f9c7b5-q4w2e    0/1     Init:1/2          0          62s
ingest-api-6d8f9c7b5-q4w2e    0/1     PodInitializing   0          63s
ingest-api-6d8f9c7b5-q4w2e    1/1     Running           0          67s
```

`Init:0/2`는 init 컨테이너 2개 중 0개가 끝났다는 뜻입니다. 기다리는 동안 무엇을 하는지는 init 컨테이너 이름을 주고 로그를 봅니다.

```bash
kubectl -n rag logs ingest-api-6d8f9c7b5-q4w2e -c wait-agent-api
# waiting
# waiting
```

init 컨테이너가 다 끝나기 전에는 파드가 Ready가 될 수 없으니 Service도 이 파드로 요청을 보내지 않습니다.

### 실패하면

init 컨테이너가 0이 아닌 코드로 끝나면 파드의 `restartPolicy`를 따릅니다.

- **Deployment(`Always`)**: init 컨테이너만 다시 띄웁니다. 앱 컨테이너와 같은 back-off(곧바로, 10초, 20초, … 최대 5분)를 거치고 STATUS는 `Init:Error`, `Init:CrashLoopBackOff`로 보입니다. 앞에서 끝난 init 컨테이너는 다시 돌지 않습니다.
- **Job(`Never`)**: init 컨테이너 하나가 실패하면 파드 전체가 `Failed`가 되고 Job이 backoffLimit 안에서 새 파드를 만듭니다. ([Job과 CronJob](./jobs.md))

`wait-agent-api`처럼 끝없이 기다리는 init 컨테이너는 `agent-api`가 영영 뜨지 않으면 파드도 영영 `Init:0/2`에 머뭅니다. 기다리는 횟수에 상한을 두고(예: 2초씩 150번 = 5분) 넘으면 `exit 1`로 끝내면, 상태가 `Init:Error`로 바뀌어 무엇이 잘못됐는지 바로 보입니다.

### 알아 둘 성질

- **파드가 새로 시작할 때마다 다시 돈다.** 앱 컨테이너만 재시작할 때는 다시 돌지 않지만, 파드가 새로 만들어지면 처음부터 다시 돕니다. 두 번 돌아도 괜찮게 만듭니다. `mkdir -p`처럼 이미 있어도 실패하지 않는 명령을 씁니다.
- **probe를 쓸 수 없다.** liveness, readiness, startup probe와 lifecycle hook 필드를 받지 않습니다. 끝났으면 성공, 아니면 실패입니다.
- **기동 순간만 지킨다.** `wait-agent-api`는 파드가 뜰 때 한 번 기다릴 뿐입니다. 한참 뒤 `agent-api`가 내려가면 `ingest-api`는 그 상황을 스스로 다뤄야 합니다. 요청마다 짧게 다시 시도하는 코드는 여전히 필요합니다.
- **root로 도는 init 컨테이너**: `runAsUser: 0`은 namespace에 Pod Security Standards의 restricted 수준이 걸려 있으면 거절됩니다. 그때는 볼륨을 만드는 쪽(스토리지 설정이나 `fsGroup`)에서 권한을 맞춥니다. [파드 보안](../cluster/pod-security.md)에서 다룹니다.

## 사이드카

### 예전 방식: containers에 하나 더

사이드카를 `containers`에 앱과 나란히 적는 방식이 오래 쓰였습니다. 지금도 동작하지만 세 가지가 아쉽습니다.

1. **시작 순서가 없습니다.** `containers`의 컨테이너는 적힌 순서대로 시작 명령을 받지만 앞 컨테이너가 준비되기를 기다리지 않습니다. 프록시 사이드카가 뜨기 전에 앱이 첫 요청을 보내 실패할 수 있습니다.
2. **종료 순서가 없습니다.** 파드가 지워질 때 모든 컨테이너가 동시에 SIGTERM을 받습니다. 로그 전송기가 먼저 끝나면 앱이 마지막에 쓴 로그는 보내지지 않습니다.
3. **Job이 끝나지 않습니다.** Job은 파드의 모든 컨테이너가 끝나야 파드가 끝난 것으로 봅니다. 재색인 컨테이너가 끝나도 로그 전송기는 계속 돌기 때문에 파드는 `Running`, Job은 영영 `0/1`에 머뭅니다.

### native sidecar: initContainers에 restartPolicy: Always

이 문제를 풀려고 쿠버네티스는 사이드카를 init 컨테이너의 한 종류로 만들었습니다. `initContainers`에 넣고 컨테이너 수준에 `restartPolicy: Always`를 적으면 <Term>native sidecar</Term>가 됩니다. 1.28에 alpha로 들어와 1.29부터 기본으로 켜졌고, 1.33에서 GA가 되었습니다. 2026년 12월 기준으로 지원되는 모든 버전에서 쓸 수 있습니다.

```yaml
spec:
  template:
    spec:
      initContainers:
        - name: wait-agent-api                # 일반 init 컨테이너: 끝나야 다음으로
          image: busybox:1.36
          command: ["sh", "-c", "until wget -q -T 2 -O /dev/null http://agent-api:18081/health; do sleep 2; done"]
        - name: log-shipper                   # native sidecar: 뜨면 바로 다음으로, 계속 돈다
          image: registry.example.com/team/log-shipper:20261216.092613
          restartPolicy: Always
          args: ["--path=/var/log/ingest/*.log", "--to=http://log-store.logging:9880"]
          resources:
            requests: {cpu: 50m, memory: 64Mi}
          volumeMounts:
            - {name: app-logs, mountPath: /var/log/ingest, readOnly: true}
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261216.092613
          volumeMounts:
            - {name: app-logs, mountPath: /usr/src/app/logs}
            # dump, config 마운트는 기존과 같음
      volumes:
        - name: app-logs
          emptyDir: {sizeLimit: 1Gi}
```

`ingest-api`는 `/usr/src/app/logs/access.log`에 쓰고, `log-shipper`는 같은 emptyDir을 `/var/log/ingest`에 읽기 전용으로 붙여 그 파일을 읽습니다. 경로는 달라도 같은 디렉터리입니다. 이렇게 파일을 주고받는 것이 사이드카의 가장 흔한 모양입니다.

native sidecar는 아래처럼 움직입니다. 그림 위쪽이 이 파드가 뜨고 지는 과정입니다.

<MultiContainerLifecycle />

1. **시작**: `wait-agent-api`가 끝나면 `log-shipper`가 시작됩니다. 일반 init 컨테이너와 달리 끝나기를 기다리지 않고, 시작되었다(started)고 보이는 순간 다음으로 넘어가 `ingest-api`가 뜹니다. `startupProbe`를 달면 그 probe가 성공할 때까지 다음 컨테이너를 기다리게 할 수 있습니다.
2. **도는 동안**: 사이드카가 죽으면 앱과 상관없이 사이드카만 다시 띄웁니다. readiness probe를 달면 그 결과가 파드의 Ready에 반영됩니다. `kubectl get pods`의 READY는 사이드카까지 세어 `2/2`로 보입니다.
3. **종료**: 파드가 지워지면 먼저 앱 컨테이너에 SIGTERM을 보내고, 앱이 완전히 끝난 뒤에 사이드카를 적힌 순서의 반대로 끝냅니다. 그래서 `ingest-api`가 마지막에 쓴 로그까지 `log-shipper`가 보낼 시간이 있습니다. 다만 종료 유예 시간(`terminationGracePeriodSeconds`, 기본 30초)은 함께 쓰는 것이라, 앱이 30초를 다 쓰면 사이드카는 곧바로 강제 종료됩니다.

### Job과 사이드카

그림 아래쪽이 재색인 Job에 `log-shipper`를 붙인 경우입니다. 예전 방식(`containers`에 나란히)이면 `reindex`가 40분 만에 끝나도 `log-shipper`가 계속 돌아 파드가 끝나지 않습니다. Job은 `Running`, COMPLETIONS는 `0/1`로 남고 activeDeadlineSeconds를 걸어 두었다면 결국 그 시간에 `Failed`가 됩니다. 일은 다 했는데 실패로 기록되는 것입니다.

native sidecar로 바꾸면 Job은 주 컨테이너(`containers`)만 보고 끝을 판단합니다. `reindex`가 0으로 끝나면 kubelet이 `log-shipper`를 끝내고 파드는 `Completed`, Job은 `Complete`가 됩니다.

native sidecar가 나오기 전에는 앱이 끝날 때 공유 볼륨에 표시 파일을 쓰고 사이드카가 그 파일을 보고 스스로 끝나게 하는 식으로 우회했습니다. 오래된 Helm 차트나 문서에서 이런 스크립트를 보면 그 이유입니다. 지금은 이 우회가 필요 없습니다.

## 사이드카, ambassador, adapter

컨테이너를 붙이는 방식은 역할에 따라 이름이 있습니다. 2015년 쿠버네티스 블로그에서 정리한 이름이 지금도 쓰이고, CKAD 커리큘럼도 "사이드카, init 등"이라고 이 이름을 씁니다.

| 패턴 | 하는 일 | 예제 시스템에서 |
| --- | --- | --- |
| 사이드카(sidecar) | 앱 기능을 바깥에서 거든다 | `log-shipper`가 `ingest-api`의 로그 파일을 읽어 보낸다 |
| <Term>ambassador</Term> | 앱이 밖으로 나가는 연결을 대신 맡는다 | `agent-api`가 외부 임베딩 API를 부를 때 `localhost:8080`의 프록시가 인증·재시도·사내 프록시 경유를 처리한다 |
| <Term>adapter</Term> | 앱이 내놓는 것을 바깥이 원하는 형식으로 바꾼다 | `ingest-api`의 `/stats` JSON을 읽어 Prometheus 형식 `/metrics`로 내놓는 exporter |

셋 다 같은 파드 안에서 localhost나 공유 볼륨으로 앱과 이야기합니다. 패턴 이름은 역할을 나눈 것이고, 구현은 모두 앞에서 본 native sidecar(`initContainers` + `restartPolicy: Always`)로 하면 됩니다. Istio 같은 서비스 메시가 파드마다 넣는 프록시도 ambassador에 가까운 사이드카입니다. Istio는 사이드카 없이 노드 단위 프록시를 쓰는 방식(ambient mode)도 내놓았는데 이 방식은 [Istio와 서비스 메시](../ecosystem/istio.md)에서 다룹니다.

## 시험에서는

CKAD에서는 "이 파드에 사이드카를 붙여 로그 파일을 표준 출력으로 내보내라", "init 컨테이너가 파일을 만들고 앱이 그 파일을 읽게 하라" 같은 형태로 나옵니다. 명령 한 줄로 멀티 컨테이너 파드를 만들 수는 없으니 단일 컨테이너 뼈대를 만든 뒤 YAML을 고칩니다.

```bash
kubectl -n rag run web --image=nginx:1.27 --dry-run=client -o yaml > pod.yaml
# pod.yaml에 initContainers, 두 번째 컨테이너, emptyDir 볼륨을 추가

# 이미 떠 있는 파드에 컨테이너를 추가할 수는 없다: 받아서 고치고 다시 만든다
kubectl -n rag get pod web -o yaml > web.yaml
kubectl -n rag replace --force -f web.yaml

kubectl -n rag logs web -c log-shipper          # 컨테이너를 꼭 고른다
kubectl -n rag logs web --all-containers
kubectl -n rag exec -it web -c log-shipper -- sh
kubectl explain pod.spec.initContainers.restartPolicy
kubectl -n rag get pod web -o jsonpath='{.spec.initContainers[*].name} {.spec.containers[*].name}'
```

자주 틀리는 곳은 이렇습니다.

- **`-c`를 빼먹기**: 컨테이너가 여럿이면 `kubectl logs`와 `kubectl exec`는 기본 컨테이너(첫 번째 컨테이너나 `kubectl.kubernetes.io/default-container` annotation으로 지정한 것)를 고릅니다. 사이드카 로그를 보려면 `-c`를 줍니다.
- **볼륨은 양쪽에 붙여야 한다**: `volumes`에 emptyDir을 선언하고 두 컨테이너의 `volumeMounts`에 각각 붙여야 합니다. 한쪽만 붙이면 다른 쪽은 빈 디렉터리가 아니라 자기 이미지의 경로를 봅니다.
- **사이드카 자리**: native sidecar는 `initContainers` 아래에 `restartPolicy: Always`를 적어야 합니다. 1.35부터는 컨테이너별 restartPolicy(ContainerRestartRules, beta)가 생겨 `containers` 아래에 `restartPolicy: Always`를 적어도 오류가 나지 않을 수 있습니다. 그래도 그것은 사이드카가 아니라 평범한 앱 컨테이너입니다.
- **문제가 "사이드카"라고만 할 때**: Job이나 시작·종료 순서 조건이 없으면 예전 방식과 native sidecar 모두 동작합니다. 문제 문장이 컨테이너를 둘 자리(`containers`인지 `initContainers`인지)를 정해 주면 그대로 따릅니다.

## 정리

1. 같은 파드의 컨테이너는 노드, 네트워크(localhost), 파드에 선언한 볼륨을 나눠 씀. 파일 시스템과 프로세스는 기본으로 나누지 않음
2. 한 파드에는 앱 하나와 그 앱 없이는 의미 없는 보조 프로그램만. 따로 늘릴 서비스는 다른 파드로
3. init 컨테이너는 적힌 순서대로 하나씩 돌고, 모두 0으로 끝나야 앱이 시작됨
   - 실패하면 Deployment에서는 그 init 컨테이너만 back-off로 다시, Job(Never)에서는 파드가 Failed
   - 파드가 새로 뜰 때마다 다시 도니 두 번 돌아도 괜찮게. 기동 순간만 지키니 앱의 재시도는 여전히 필요
4. native sidecar는 `initContainers`에 `restartPolicy: Always` (1.33 GA)
   - 앞 컨테이너 다음에 시작하고, 앱이 끝난 뒤 거꾸로 끝남
   - Job은 주 컨테이너만 보고 끝나므로 사이드카가 Job 완료를 막지 않음
5. 역할에 따라 사이드카(거들기), ambassador(나가는 연결 대리), adapter(형식 바꾸기)

## 퀴즈

<Quiz items={[
  {ask: 'initContainers에 [A(일반 init, 10초 걸림), B(restartPolicy: Always 사이드카), C(일반 init, 5초 걸림)] 순서로 적고 containers에 app을 두었습니다. app이 시작되는 시점에 돌고 있는 컨테이너는?', opts: ['app만', 'B와 app', 'A, B, C, app 모두'], ans: 1, why: 'A가 0~10초에 돌고 끝나면 B가 시작되고, B가 started가 되면 C가 0으로 끝날 때까지 돕니다(약 15초). 그다음 app이 시작됩니다. A와 C는 끝났고 B는 계속 돌므로 B와 app이 함께 돕니다.'},
  {ask: '재색인 Job 파드의 containers에 reindex와 log-shipper(계속 도는 프로그램)를 나란히 넣었습니다. activeDeadlineSeconds는 7200이고 reindex는 40분 만에 0으로 끝났습니다. Job은 어떻게 됩니까?', opts: ['40분에 Complete', '파드가 끝나지 않다가 2시간에 Failed(DeadlineExceeded)', 'log-shipper가 자동으로 종료되어 40분에 Complete'], ans: 1, why: '예전 방식의 사이드카는 일반 컨테이너라 파드는 모든 컨테이너가 끝나야 끝납니다. log-shipper가 계속 돌아 Job이 완료되지 않고, 7200초에 시간 한도로 Failed가 됩니다. log-shipper를 initContainers에 restartPolicy: Always로 옮기면 reindex가 끝날 때 Job이 Complete가 됩니다.'},
  {ask: 'Deployment 파드의 init 컨테이너 wait-agent-api가 agent-api 주소를 잘못 적어 매번 5초 만에 종료 코드 1로 끝납니다. 이 파드의 상태로 맞는 것은?', opts: ['파드가 Failed가 되고 ReplicaSet이 새 파드를 만든다', 'init 컨테이너만 back-off로 다시 돌고 STATUS가 Init:CrashLoopBackOff로 보인다', '실패한 init 컨테이너를 건너뛰고 앱 컨테이너가 시작된다'], ans: 1, why: 'Deployment 파드의 restartPolicy는 Always라 init 컨테이너는 OnFailure처럼 다시 시도됩니다. 기다리는 간격이 늘어나며 Init:Error와 Init:CrashLoopBackOff로 보이고, 앱 컨테이너는 시작되지 않습니다. 파드 전체가 Failed가 되는 것은 restartPolicy Never일 때입니다.'},
]} />

## 영상으로 보기

- [[따배쿠] 5-3, 4. 쿠버네티스 Pod - init container & infra container](https://www.youtube.com/watch?v=ChArV14J6Ek): TTABAE-LEARN, 약 22분

<details>
<summary>더 깊이: 파드 요청 자원 계산, pause 컨테이너, 사이드카 재시작, 참고한 공식 문서</summary>

**파드의 요청 자원(effective request)**: 스케줄러는 파드가 요청한 CPU·메모리 합으로 노드를 고릅니다. 일반 init 컨테이너는 하나씩 돌고 끝나므로 서로 더하지 않고, 앱 컨테이너들의 합과 비교해 큰 쪽을 씁니다. native sidecar는 계속 돌기 때문에 앱 쪽 합에 더하고, 그 사이드카보다 뒤에 적힌 init 컨테이너에도 더합니다. 예를 들어 init `wait-agent-api` 10m, 사이드카 `log-shipper` 50m, 앱 `ingest-api` 500m이면 앱 쪽은 500 + 50 = 550m, init 쪽은 사이드카보다 앞에 있으니 10m라 파드 요청은 550m입니다. 사이드카 뒤에 CPU 1000m짜리 init 컨테이너를 하나 더 두면 init 쪽이 1000 + 50 = 1050m가 되어 파드 요청이 1050m로 오릅니다. 순서가 요청량을 바꾸는 것입니다. 자세한 계산은 [리소스 요청과 제한](./resources.md)에서 다룹니다.

**pause 컨테이너**: 파드마다 눈에 보이지 않는 작은 컨테이너(흔히 pause 또는 infra 컨테이너)가 먼저 떠서 네트워크 namespace를 잡고 있습니다. 다른 컨테이너들이 그 namespace에 들어가므로 IP 하나를 함께 쓰고, 앱 컨테이너가 다시 시작해도 파드 IP가 바뀌지 않습니다. 위 영상이 이 컨테이너를 다룹니다.

**사이드카 재시작과 init 재실행**: native sidecar는 죽으면 kubelet이 그 컨테이너만 다시 띄우고, 파드의 다른 컨테이너나 init 컨테이너는 다시 돌리지 않습니다. 사이드카 이미지를 바꾸면 파드를 새로 만들지 않고 그 컨테이너만 다시 시작합니다. 일반 init 컨테이너의 이미지를 바꿔도 이미 뜬 파드는 다시 시작하지 않습니다(Deployment template을 바꾸면 롤링 업데이트로 새 파드가 생기는 것과는 별개입니다).

**종료 중 사이드카의 종료 코드**: 앱이 유예 시간을 다 쓰면 사이드카는 SIGTERM 직후 SIGKILL을 받을 수 있습니다. 그래서 종료할 때 사이드카의 종료 코드가 0이 아닌 것은 흔하고, 공식 문서도 외부 도구가 이를 무시하라고 적고 있습니다.

**컨테이너별 restartPolicy와 rules**: 1.34에 alpha, 1.35에 beta(기본 켜짐)로 들어온 ContainerRestartRules는 일반 컨테이너에도 `restartPolicy`와 `restartPolicyRules`(종료 코드별 재시작 규칙)를 줍니다. 예를 들어 Job 파드(restartPolicy Never)의 특정 컨테이너만 종료 코드 42일 때 그 자리에서 다시 띄우게 할 수 있습니다. 2026년 12월 기준 beta이니 쓰기 전에 클러스터 버전을 확인합니다.

참고한 공식 문서 (2026년 12월 확인, Kubernetes v1.37 문서)

- init 컨테이너: https://kubernetes.io/docs/concepts/workloads/pods/init-containers/
- 사이드카 컨테이너: https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/
- 사이드카 도입 튜토리얼: https://kubernetes.io/docs/tutorials/configuration/pod-sidecar-containers/
- 파드 종료와 사이드카: https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/
- 파드 수명 주기(컨테이너 재시작 back-off, 컨테이너별 restartPolicy): https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/
- 파드의 실효 요청·제한: https://kubernetes.io/docs/concepts/resource-management/effective-pod-requests-limits/
- Kubernetes v1.33 릴리스(사이드카 GA): https://kubernetes.io/blog/2025/04/23/kubernetes-v1-33-release/
- native sidecar 소개 블로그: https://kubernetes.io/blog/2023/08/25/native-sidecar-containers/
- 복합 컨테이너 패턴(sidecar, ambassador, adapter): https://kubernetes.io/blog/2015/06/the-distributed-system-toolkit-patterns/
- 기능 단계(SidecarContainers, ContainerRestartRules): https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
