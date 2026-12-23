---
title: 잡과 크론잡 (Job, CronJob)
sidebar_position: 1
sidebar_custom_props:
  short: Job·CronJob
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import JobsDeploymentLoop from '@site/src/components/viz/infra/workloads/JobsDeploymentLoop';
import JobsBackoffTimeline from '@site/src/components/viz/infra/workloads/JobsBackoffTimeline';
import JobsConcurrencyPolicy from '@site/src/components/viz/infra/workloads/JobsConcurrencyPolicy';
import Term from '@site/src/components/Term';

<Term>Job</Term>은 끝나는 작업을 성공할 때까지 돌려 주는 객체이고, <Term>CronJob</Term>은 정해 둔 시간표에 맞춰 Job을 만들어 주는 객체입니다. [Deployment](../kubernetes/pod-deployment.md)가 "이 파드가 계속 떠 있어야 한다"를 지킨다면, Job은 "이 작업이 한 번 성공해야 한다"를 지킵니다. 예제 시스템에서는 `agent-api`가 쌓아 둔 색인을 밤마다 처음부터 다시 만드는 재색인 작업 `reindex`가 여기에 해당합니다.

이런 상황에서 쓰입니다.

- **한 번만 돌릴 작업**: 덤프 파일 형식이 바뀌어 기존 덤프를 한 번 변환하거나, 장애 뒤 색인을 손으로 다시 만들 때 Job을 하나 만듭니다.
- **정해진 시각에 도는 작업**: 매일 새벽 2시 재색인, 매주 월요일 오래된 덤프 정리처럼 시간표가 있는 일은 CronJob에 맡깁니다.
- **나눠서 빨리 끝낼 작업**: 문서 묶음 4개를 파드 여러 개로 나눠 동시에 색인할 때 Job의 병렬 실행을 씁니다.
- **시험**: CKAD 커리큘럼(v1.37)에 "알맞은 워크로드 자원 고르기(Deployment, DaemonSet, CronJob 등)"가 들어 있어 Job과 CronJob을 명령 한 줄로 만드는 문제가 자주 나옵니다.

## 문제점

재색인 스크립트는 `agent-api` 이미지 안에 `python -m reindex`로 들어 있습니다. 덤프 디렉터리를 처음부터 읽어 벡터 DB에 다시 넣고, 다 끝나면 종료 코드 0으로 끝납니다. 평소에는 40분쯤 걸립니다. 이 스크립트를 익숙한 Deployment로 띄우면 아래 그림 위쪽처럼 됩니다.

<JobsDeploymentLoop />

Deployment의 파드는 `restartPolicy`가 `Always`로 고정되어 있습니다. 컨테이너가 끝나면 종료 코드가 0이어도 kubelet(노드마다 돌며 컨테이너를 띄우는 프로그램)이 다시 띄웁니다. 그래서 02:40에 재색인이 끝나자마자 같은 재색인이 다시 시작되고, 하루 종일 벡터 DB에 같은 문서를 밀어 넣습니다. `kubectl get pods`의 RESTARTS 칸은 40분마다 1씩 오릅니다. 스크립트가 몇 초 만에 오류로 끝나는 날이면 다시 띄울 때마다 대기 시간이 늘어나 `CrashLoopBackOff`로 보입니다. Deployment는 "끝났다"는 상태를 모르기 때문입니다.

노드 한 대의 crontab에 `kubectl run`을 걸어 두는 방법도 있습니다. 하지만 그 노드가 꺼지면 작업이 통째로 빠지고, 실패했을 때 다시 시도할 주체도, 성공했는지 남겨 둘 곳도 없습니다.

그림 아래쪽이 Job입니다. Job은 파드가 종료 코드 0으로 끝나면 "성공 1회"로 세고, 목표 횟수를 채우면 Job을 `Complete`로 바꾼 뒤 파드를 더 만들지 않습니다. 실패하면 정해진 횟수까지 다시 시도하고 그래도 안 되면 `Failed`로 남깁니다.

## Job 하나 만들기

손으로 한 번 돌리는 재색인 Job입니다.

```yaml
apiVersion: batch/v1
kind: Job
metadata: {name: reindex-manual, namespace: rag}
spec:
  backoffLimit: 2                 # 실패한 파드를 2번까지 다시 만든다 (기본 6)
  activeDeadlineSeconds: 7200     # Job 전체가 2시간을 넘기면 실패로 끝낸다
  ttlSecondsAfterFinished: 86400  # 끝나고 하루 뒤 Job과 파드를 지운다
  template:
    spec:
      restartPolicy: Never        # Job에서는 Never 또는 OnFailure만 쓸 수 있다
      imagePullSecrets: [{name: registry-auth}]
      securityContext: {runAsUser: 1000, runAsGroup: 1000}
      containers:
        - name: reindex
          image: registry.example.com/team/agent-api:20261216.092613
          command: ["python", "-m", "reindex"]
          envFrom:
            - configMapRef: {name: agent-api-config}
          volumeMounts:
            - {name: dump, mountPath: /usr/src/data/dump}   # agent-api와 같은 경로
      volumes:
        - name: dump
          persistentVolumeClaim: {claimName: dump-storage}
```

`template` 아래는 Deployment의 파드 template과 같습니다. 다른 점은 세 가지입니다. `replicas`가 없고, `restartPolicy`를 `Never`나 `OnFailure`로 적어야 하고, `selector`를 적지 않습니다. selector와 label은 Job 컨트롤러가 `batch.kubernetes.io/job-name: reindex-manual` 같은 값으로 알아서 붙입니다.

덤프 볼륨은 `agent-api`와 같은 경로에 붙였습니다. 덤프 파일 안에 절대 경로가 적혀 있으면 경로가 다를 때 `FileNotFoundError`가 나기 때문입니다. [볼륨과 PVC](../kubernetes/volume-pvc.md)에서 본 문제가 Job에서도 그대로 생깁니다.

apply한 뒤에는 이렇게 봅니다.

```text
$ kubectl -n rag get job reindex-manual
NAME             STATUS     COMPLETIONS   DURATION   AGE
reindex-manual   Running    0/1           3m         3m
$ kubectl -n rag get pods -l batch.kubernetes.io/job-name=reindex-manual
NAME                   READY   STATUS    RESTARTS   AGE
reindex-manual-7xk2p   1/1     Running   0          3m
$ kubectl -n rag logs job/reindex-manual -f     # Job의 파드 로그를 바로 본다
```

40분 뒤 STATUS는 `Complete`, COMPLETIONS는 `1/1`이 되고 파드는 `Completed`로 남습니다. 로그를 볼 수 있도록 끝난 파드를 바로 지우지 않습니다. `kubectl delete job reindex-manual`을 하면 Job이 만든 파드도 함께 지워집니다.

### Never와 OnFailure

`restartPolicy`는 파드 안 컨테이너가 끝났을 때 누가 다시 시도하는지를 정합니다.

| | `Never` | `OnFailure` |
| --- | --- | --- |
| 실패하면 | 파드는 `Failed`로 남고 Job 컨트롤러가 **새 파드**를 만든다 | 같은 파드 안에서 kubelet이 **컨테이너만** 다시 띄운다 |
| 실패 횟수를 세는 방법 | `Failed` 파드 수 | 살아 있는 파드의 컨테이너 재시작 횟수 합 |
| 다시 시도 간격 | Job 컨트롤러의 back-off (10초부터 두 배씩, 최대 10분) | kubelet의 back-off (10초부터 두 배씩, 최대 5분) |
| 로그 | 실패한 파드마다 남아 있어 하나씩 볼 수 있다 | `kubectl logs --previous`로 직전 한 번만 보이고, 한도에 도달하면 파드가 지워진다 |

`OnFailure`는 파드를 새로 잡지 않으니 이미지를 다시 받거나 노드를 다시 고르는 시간이 줄어듭니다. 대신 한도에 도달하는 순간 파드가 지워져 실패 원인을 찾기 어렵습니다. 공식 문서도 디버깅할 때는 `Never`를 권합니다. 재색인처럼 한 번 실패의 원인을 꼭 봐야 하는 작업은 `Never`로 둡니다.

어느 쪽이든 같은 작업이 두 번 실행될 수 있습니다. 노드가 갑자기 꺼지면 첫 파드가 일을 절반쯤 한 상태로 새 파드가 처음부터 다시 시작합니다. 재색인 스크립트는 문서 ID로 덮어쓰게 만들어 두 번 돌아도 결과가 같게 합니다. 이 성질을 <Term>멱등성</Term>이라고 합니다.

## 실패 다시 시도와 시간 한도

### backoffLimit와 back-off

<Term>backoffLimit</Term>은 실패를 몇 번까지 참을지 정합니다. 기본값은 6입니다. `Never`일 때는 실패한 파드 수가 backoffLimit를 **넘으면** Job이 실패합니다. backoffLimit 6이면 7번째 실패에서 끝나므로 파드는 최대 7개 생깁니다.

실패한 뒤 바로 새 파드를 만들지는 않습니다. Job 컨트롤러는 실패할 때마다 기다리는 시간을 두 배로 늘립니다. 첫 실패 뒤 10초, 두 번째 뒤 20초, 그다음 40초, 80초로 늘고 10분에서 멈춥니다. 벡터 DB가 내려가 있어 재색인이 30초 만에 연결 오류로 끝나는 밤을 예로 들면 아래 그림과 같습니다.

<JobsBackoffTimeline />

그림을 따라 세어 보면 이렇습니다.

1. 0~30초 첫 파드가 실패하고 10초를 기다립니다. 두 번째 파드는 40초에 시작해 70초에 실패합니다.
2. 대기 시간이 20초, 40초, 80초, 160초로 늘어 세 번째부터 여섯 번째 파드는 90초, 160초, 270초, 460초에 시작합니다.
3. 여섯 번째 실패(490초) 뒤에는 320초를 기다려 810초에 일곱 번째 파드가 뜹니다.
4. 일곱 번째 파드가 840초에 실패하면 실패 7번이 backoffLimit 6을 넘으므로 Job이 `Failed`가 됩니다. 사람이 알게 되기까지 14분이 걸렸습니다.

대기 시간의 합은 10 + 20 + 40 + 80 + 160 + 320 = 630초이고 파드 일곱 개가 30초씩 돈 210초를 더하면 840초입니다. 실제로는 파드를 만들고 이미지를 확인하는 몇 초가 더 붙습니다.

벡터 DB 연결 오류처럼 몇 분 기다려도 낫지 않을 실패라면 backoffLimit를 2로 줄입니다. 그러면 30초, 70초, 120초에 실패해 2분 만에 `Failed`가 되고 알림도 그만큼 빨리 옵니다. 반대로 잠깐 끊기는 네트워크 때문에 실패가 잦다면 기본값을 그대로 둡니다.

### activeDeadlineSeconds

<Term>activeDeadlineSeconds</Term>는 Job 전체가 쓸 수 있는 시간입니다. 파드를 몇 개 만들었든 Job이 시작한 뒤 이 시간이 지나면 돌고 있는 파드를 모두 끝내고 Job을 `Failed`로 바꿉니다. 이유(reason)는 `DeadlineExceeded`입니다.

이 값이 backoffLimit보다 먼저 적용됩니다. 위 그림에 `activeDeadlineSeconds: 600`을 더하면 600초에 Job이 끝납니다. 그 시각 Job은 여섯 번째 실패 뒤 320초를 기다리는 중이었고 실패는 아직 6번이라 backoffLimit에 도달하지 않았지만 일곱 번째 파드는 끝내 만들어지지 않습니다.

재색인처럼 평소 40분 걸리는 작업에는 넉넉히 2시간(7200초)을 줍니다. 벡터 DB가 느려져 재색인이 아침까지 이어지면 낮 시간의 검색 부하와 겹치기 때문에, 그 전에 끊고 알림을 받는 편이 낫습니다.

같은 이름의 필드가 파드 spec에도 있습니다. `spec.activeDeadlineSeconds`(Job)와 `spec.template.spec.activeDeadlineSeconds`(파드)는 다른 필드입니다. 파드 쪽에 적으면 파드 하나의 수명이 되어 파드가 그 시간에 죽어도 Job은 새 파드를 만들어 다시 시도합니다.

### ttlSecondsAfterFinished

끝난 Job과 파드는 지우기 전까지 남습니다. 하루 한 번 손으로 만들면 한 달에 Job 30개와 파드 30개 이상이 쌓이고 모두 API 서버가 들고 있어야 하는 객체입니다. <Term>ttlSecondsAfterFinished</Term>를 적으면 Job이 `Complete`나 `Failed`가 된 뒤 그 시간이 지나 Job과 파드를 함께 지웁니다. 위 예의 86400초면 하루 동안 로그를 볼 수 있고 그 뒤에 지워집니다. 0이면 끝나자마자 지워집니다.

CronJob이 만든 Job은 뒤에서 볼 history limit으로 정리되므로 이 값을 꼭 적지 않아도 됩니다.

### podFailurePolicy: 실패를 골라 세기

모든 실패를 똑같이 세면 두 가지가 아쉽습니다. 설정이 틀려서 나는 실패는 일곱 번 다시 해도 똑같이 실패하고, 노드를 비우느라(drain) 파드가 쫓겨난 것은 작업 잘못이 아닌데도 한 번으로 셉니다. <Term>podFailurePolicy</Term>는 종료 코드와 파드 상태를 보고 실패를 어떻게 다룰지 정합니다. Kubernetes 1.31에서 GA(정식 기능)가 되었습니다.

재색인 스크립트가 설정 오류일 때 종료 코드 42로 끝나도록 만들었다고 합시다.

```yaml
spec:
  backoffLimit: 6
  podFailurePolicy:
    rules:
      - action: FailJob             # 42면 다시 시도하지 않고 Job을 바로 실패로
        onExitCodes:
          containerName: reindex
          operator: In
          values: [42]
      - action: Ignore              # 노드 비우기·선점으로 쫓겨난 것은 세지 않고 새 파드
        onPodConditions:
          - type: DisruptionTarget
  template:
    spec:
      restartPolicy: Never          # podFailurePolicy를 쓰려면 Never여야 한다
```

규칙은 위에서부터 보고 처음 맞는 하나만 적용합니다. 맞는 규칙이 없으면 평소처럼 backoffLimit에 1을 더합니다. 쓸 수 있는 action은 `FailJob`(Job을 바로 실패로), `Ignore`(세지 않고 새 파드), `Count`(평소처럼 셈), `FailIndex`(뒤에서 볼 Indexed Job의 그 번호만 실패로) 네 가지입니다. 이 설정이면 종료 코드 42가 나온 첫 실패에서 바로 `Failed`가 되어 위 그림의 14분이 30초로 줄어듭니다.

## 여러 파드로 나눠 돌리기

`completions`와 `parallelism` 두 값으로 병렬 실행을 정합니다. 둘 다 적지 않으면 1이라 파드 하나가 한 번 성공하면 끝납니다.

- `completions`: 성공해야 하는 파드 수. 이만큼 성공하면 Job이 `Complete`가 됩니다.
- `parallelism`: 동시에 돌릴 파드 수의 상한.

덤프를 문서 묶음 4개로 나눠 색인한다고 합시다. 묶음 하나에 20분이 걸립니다. `completions: 4`, `parallelism: 1`이면 하나씩 돌아 80분, `parallelism: 2`면 두 개씩 두 번이라 40분, `parallelism: 4`면 20분입니다. 다만 동시에 도는 파드가 늘면 `agent-api`와 벡터 DB에 가는 부하도 그만큼 늘어나니, 낮에 서비스 중인 벡터 DB가 버티는 만큼만 올립니다.

그런데 파드 네 개가 똑같은 template으로 뜨면 각자 어느 묶음을 맡을지 알 수 없습니다. 이때 <Term>Indexed Job</Term>을 씁니다.

```yaml
spec:
  completions: 4
  parallelism: 2
  completionMode: Indexed      # 파드마다 0, 1, 2, 3 번호를 붙인다
  backoffLimitPerIndex: 1      # 번호마다 1번까지 다시 시도
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: reindex
          image: registry.example.com/team/agent-api:20261216.092613
          command: ["sh", "-c", "python -m reindex --shard $JOB_COMPLETION_INDEX --shards 4"]
```

파드마다 `JOB_COMPLETION_INDEX` 환경 변수에 0~3 중 하나가 들어가고 파드 이름에도 `reindex-shard-2-x8k2q`처럼 번호가 붙습니다. 번호마다 성공한 파드가 하나씩 있으면 Job이 끝납니다. `backoffLimitPerIndex`를 적으면 실패도 번호별로 셉니다. 2번 묶음만 계속 실패해도 0, 1, 3번은 끝까지 돌고 실패한 번호는 `.status.failedIndexes`에 남습니다. 이 필드는 1.33에서 GA가 되었습니다.

작업 큐(Redis 같은 대기열)에서 일감을 하나씩 꺼내 가는 방식도 있습니다. 이때는 `completions`를 비워 두고 `parallelism`만 적습니다. 파드 중 하나라도 성공해서 끝나면 새 파드를 더 만들지 않으므로, 파드는 큐가 비었을 때만 0으로 끝나야 합니다.

## CronJob

CronJob은 시간표와 Job template을 들고 있다가 시각이 되면 Job을 하나 만듭니다. 그 뒤의 일(파드 만들기, 다시 시도)은 Job이 맡습니다.

```yaml
apiVersion: batch/v1
kind: CronJob
metadata: {name: reindex, namespace: rag}
spec:
  schedule: "0 2 * * *"          # 매일 02:00
  timeZone: Asia/Seoul           # 없으면 kube-controller-manager의 시간대
  concurrencyPolicy: Forbid      # 앞 실행이 안 끝났으면 이번 실행을 건너뛴다
  startingDeadlineSeconds: 1800  # 예정 시각에서 30분 넘게 늦으면 이번 회차는 포기
  successfulJobsHistoryLimit: 3  # 성공한 Job은 최근 3개만 남긴다 (기본 3)
  failedJobsHistoryLimit: 3      # 실패한 Job은 최근 3개만 남긴다 (기본 1)
  jobTemplate:
    spec:
      backoffLimit: 2
      activeDeadlineSeconds: 7200
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: reindex
              image: registry.example.com/team/agent-api:20261216.092613
              command: ["python", "-m", "reindex"]
              # envFrom, volumeMounts, volumes는 위 Job과 같다
```

들여쓰기가 세 단계입니다. CronJob의 `spec.jobTemplate.spec`이 Job의 spec이고, 그 안의 `template.spec`이 파드의 spec입니다. backoffLimit은 가운데 층, restartPolicy는 가장 안쪽 층에 들어갑니다. 시험에서 자주 틀리는 자리입니다.

### schedule과 timeZone

`schedule`은 <Term>cron 표현식</Term> 다섯 칸입니다. 왼쪽부터 분(0~59), 시(0~23), 일(1~31), 월(1~12), 요일(0~6, 0이 일요일)입니다.

| 표현식 | 뜻 |
| --- | --- |
| `0 2 * * *` | 매일 02:00 |
| `*/15 * * * *` | 15분마다 (00, 15, 30, 45분) |
| `0 3 * * 1` | 매주 월요일 03:00 |
| `30 1 1 * *` | 매월 1일 01:30 |
| `@daily` | `0 0 * * *`와 같음 |

시간대를 적지 않으면 kube-controller-manager(컨트롤러들을 돌리는 컨트롤 플레인 프로그램)가 쓰는 시간대로 계산합니다. 이 프로그램은 컨테이너로 뜨는 경우가 많아 대개 UTC입니다. 그러면 `0 2 * * *`는 한국 시간 11:00에 돌고 검색이 많은 점심 직전에 재색인이 시작됩니다. `timeZone: Asia/Seoul`을 적으면 한국 시간 02:00에 돕니다. 이 필드는 1.27에서 GA가 되었습니다. `schedule`에 `CRON_TZ=Asia/Seoul`을 앞에 붙이는 옛 방식은 공식 지원이 아니어서 검증 오류로 거절됩니다.

CronJob 이름은 52자를 넘을 수 없습니다. Job 이름이 `reindex-29437560`처럼 CronJob 이름 뒤에 11자를 붙여 만들어지고, Job 이름은 63자까지만 되기 때문입니다.

### concurrencyPolicy

앞 실행이 아직 도는데 다음 시각이 오면 어떻게 할지 정합니다. 재색인을 한 시간마다 도는 증분 색인으로 바꿨다고 해 봅시다. 보통은 40분이면 끝나는데 13시 실행만 문서가 몰려 100분이 걸렸습니다. 세 값의 차이가 아래 그림에 있습니다.

<JobsConcurrencyPolicy />

<Term>concurrencyPolicy</Term>의 값은 셋입니다.

- **Allow(기본)**: 14:00에 새 Job을 그냥 만듭니다. 14:00~14:40 동안 두 재색인이 같은 색인에 동시에 씁니다. 같은 문서를 두 번 넣거나, 늦게 끝난 쪽이 앞선 결과를 덮어써 색인이 뒤섞일 수 있습니다.
- **Forbid**: 14:00 회차를 그 시각에 만들지 않습니다. 13시 Job이 14:40에 끝나면, 시작 기한이 따로 없으니 밀린 14:00 회차를 그때 만듭니다. 이 Job이 15:20에 끝나니 15:00 회차도 15:20으로 밀립니다. 한 번 늦어지면 뒤 회차가 줄줄이 늦게 돕니다.
- **Replace**: 14:00에 돌고 있던 13시 Job을 지우고 새 Job을 만듭니다. 13시 실행은 끝나지 못한 채 사라집니다. 오래 걸리면 끊고 최신 회차로 다시 하는 게 맞는 작업(예: 최신 상태 동기화)에 씁니다.

재색인처럼 동시에 돌면 안 되는 작업에는 Forbid를 쓰고 밀린 회차가 줄줄이 늦게 도는 문제는 아래 시작 기한으로 막습니다. 이 정책은 같은 CronJob이 만든 Job끼리만 따집니다. CronJob 두 개가 같은 색인을 건드리면 서로 막지 못합니다.

### startingDeadlineSeconds와 놓친 실행

<Term>startingDeadlineSeconds</Term>는 예정 시각에서 몇 초까지 늦게 시작해도 되는지입니다. 그림의 맨 아래 줄은 Forbid에 `startingDeadlineSeconds: 600`을 더한 경우입니다. 14:40에 13시 Job이 끝났을 때 14:00 회차는 40분(2400초) 늦어 기한 600초를 넘었으므로 건너뜁니다. 이벤트에는 `MissSchedule`이 남고, 다음 실행은 제시각인 15:00입니다.

실행을 놓치는 경우는 이 밖에도 있습니다.

- **컨트롤러가 멈췄을 때**: 업그레이드 등으로 kube-controller-manager가 08:29부터 10:21까지 멈췄고 CronJob이 1분마다 돈다면, 놓친 회차가 100개를 넘습니다. 이때는 `TooManyMissedTimes` 경고를 남기고 가장 최근 회차 하나만 돌립니다. 그 앞 회차들은 돌리지 않습니다.
- **suspend를 풀 때**: `spec.suspend: true`로 멈춰 두었던 동안의 회차는 놓친 것으로 칩니다. 시작 기한이 없으면 `false`로 바꾸는 순간 가장 최근에 놓친 회차 하나가 바로 돕니다. 낮에 suspend를 풀었더니 재색인이 바로 시작되는 일이 여기서 생깁니다. 기한을 적어 두면 막을 수 있습니다.

기한을 10초보다 작게 잡으면 안 됩니다. CronJob 컨트롤러가 10초마다 확인하므로 기한 안에 한 번도 확인하지 못해 아예 돌지 않을 수 있습니다.

CronJob은 "대략 한 번"만 약속합니다. 드물게 같은 회차에 Job이 두 개 생기거나 하나도 안 생길 수 있다고 공식 문서가 밝히고 있으니, 여기서도 작업은 두 번 돌아도 괜찮게 만듭니다.

### history limit과 손으로 한 번 돌리기

CronJob은 성공한 Job을 `successfulJobsHistoryLimit`(기본 3)개, 실패한 Job을 `failedJobsHistoryLimit`(기본 1)개까지 남기고 나머지를 지웁니다. 실패 기록이 1개뿐이면 이틀 연속 실패했을 때 첫날 로그가 사라지니, 위 예처럼 3 정도로 올려 둡니다.

새 이미지로 바꾼 CronJob이 밤에 제대로 돌지 미리 보고 싶으면 CronJob의 template으로 Job을 하나 만들어 돌립니다.

```bash
kubectl -n rag create job reindex-test --from=cronjob/reindex
kubectl -n rag logs job/reindex-test -f
```

CronJob을 고쳐도 이미 돌고 있는 Job은 바뀌지 않습니다. 고친 내용은 다음에 만들어지는 Job부터 적용됩니다.

## 시험에서는

CKAD와 CKA는 모두 브라우저 속 터미널에서 실제 클러스터를 다루는 실기 시험입니다. 2026년 12월 기준 커리큘럼은 Kubernetes v1.37에 맞춰져 있습니다. CKAD의 "알맞은 워크로드 자원 고르기(Deployment, DaemonSet, CronJob 등)" 항목이 Job과 CronJob을 직접 가리키고 CKA의 "견고하고 스스로 회복하는 배포에 쓰는 기본 요소" 항목도 이 내용과 이어집니다. YAML을 처음부터 치지 않고 명령으로 뼈대를 만든 뒤 고칩니다.

```bash
# Job 뼈대. -- 뒤가 컨테이너 명령이다
kubectl -n rag create job reindex-once --image=busybox:1.36 \
  --dry-run=client -o yaml -- sh -c 'echo done' > job.yaml

# CronJob 뼈대. schedule은 따옴표로 감싼다
kubectl -n rag create cronjob reindex --image=busybox:1.36 --schedule="0 2 * * *" \
  --dry-run=client -o yaml -- sh -c 'echo reindex' > cj.yaml

# CronJob으로 Job 하나를 바로 돌려 확인
kubectl -n rag create job reindex-now --from=cronjob/reindex

# 필드 위치가 헷갈리면
kubectl explain cronjob.spec.jobTemplate.spec.backoffLimit
kubectl explain job.spec --recursive | less
```

명령이 만들어 주지 않는 필드(completions, parallelism, backoffLimit, activeDeadlineSeconds, timeZone, concurrencyPolicy)는 YAML에 직접 넣습니다. 자주 틀리는 곳은 이렇습니다.

- **restartPolicy**: `Always`는 Job에서 검증 오류가 납니다. `kubectl create job`은 `Never`를, `kubectl create cronjob`은 `OnFailure`를 넣어 줍니다(kubectl 1.34 기준). 문제가 `Never`를 요구하면 cronjob 뼈대는 고쳐야 합니다.
- **필드의 층**: `completions`, `parallelism`, `backoffLimit`, `activeDeadlineSeconds`는 Job spec 자리입니다. CronJob에서는 `jobTemplate.spec` 아래입니다. 파드 spec에 넣으면 오류가 나거나 엉뚱한 필드가 됩니다.
- **schedule 따옴표**: YAML에서 `*`로 시작하는 값은 따옴표가 없으면 문법 오류입니다. `schedule: "*/5 * * * *"`처럼 씁니다.
- **확인**: `kubectl get job -w`로 COMPLETIONS가 목표에 도달하는지 보고, 실패하면 `kubectl describe job`의 이벤트와 `kubectl logs job/<이름>`을 봅니다.

## 정리

1. Deployment는 끝나는 작업을 계속 다시 띄우므로 배치 작업에는 Job을 씀
   - Job은 성공 횟수를 세어 `Complete`가 되면 파드를 더 만들지 않음
   - restartPolicy는 `Never`나 `OnFailure`. 원인을 봐야 하는 작업은 `Never`
2. 실패 다시 시도
   - backoffLimit(기본 6)을 넘으면 `Failed`. 기다리는 시간은 10초부터 두 배씩, 최대 10분
   - activeDeadlineSeconds는 Job 전체 시간 한도이고 backoffLimit보다 먼저 적용됨
   - podFailurePolicy로 다시 해도 소용없는 실패는 바로 끝내고, 쫓겨난 파드는 세지 않음
3. 끝난 Job은 ttlSecondsAfterFinished나 CronJob의 history limit으로 정리
4. completions와 parallelism으로 병렬 실행. 파드마다 맡을 몫이 다르면 Indexed Job
5. CronJob은 시간표대로 Job을 만듦
   - timeZone을 적지 않으면 컨트롤러의 시간대(대개 UTC)로 계산
   - 동시에 돌면 안 되는 작업은 Forbid, 밀린 회차가 줄줄이 늦게 돌지 않게 startingDeadlineSeconds
   - 작업은 두 번 돌아도 결과가 같게 만듦

## 퀴즈

<Quiz items={[
  {ask: 'restartPolicy Never, backoffLimit 3인 Job의 파드가 매번 20초 만에 실패합니다. 대기 시간은 10초부터 두 배씩 늘어난다고 할 때 Job이 Failed가 되는 시각은 대략 몇 초입니까?', opts: ['150초', '80초', '230초'], ans: 0, why: '실패가 backoffLimit 3을 넘는 네 번째 실패에서 끝납니다. 파드 4개가 20초씩 80초, 사이의 대기 10 + 20 + 40 = 70초를 더해 150초입니다. 0~20, 30~50, 70~90, 130~150초에 돌고 150초에 Failed가 됩니다.'},
  {ask: '매시 정각에 도는 CronJob이 concurrencyPolicy Forbid이고 startingDeadlineSeconds가 없습니다. 10시 실행이 11시 50분에 끝났습니다. 11시 회차는 어떻게 됩니까?', opts: ['11시에 건너뛴 뒤 다시는 돌지 않는다', '11시 50분에 늦게 시작한다', '11시에 10시 Job을 지우고 새 Job으로 시작한다'], ans: 1, why: 'Forbid는 앞 Job이 도는 동안 새 Job을 만들지 않습니다. 시작 기한이 없으므로 앞 Job이 끝난 11시 50분에 밀린 11시 회차를 만듭니다. 기한을 600초로 두었다면 50분 늦었으니 건너뛰고 12시 회차를 기다립니다. 세 번째 보기는 Replace의 동작입니다.'},
  {ask: '덤프 묶음 6개를 Indexed Job으로 색인합니다. 묶음 하나는 15분 걸리고 completions 6, parallelism 2입니다. 실패가 없다면 Job이 끝나는 데 걸리는 시간은?', opts: ['15분', '90분', '45분'], ans: 2, why: '한 번에 2개씩 돌므로 6 ÷ 2 = 3번 차례가 돌고, 차례마다 15분이라 45분입니다. parallelism을 6으로 올리면 15분이지만 벡터 DB가 받는 부하도 세 배가 됩니다.'},
]} />

## 영상으로 보기

- [[따배쿠] 6-6. 쿠버네티스 Job Controller](https://www.youtube.com/watch?v=AxplqT55Kdg): TTABAE-LEARN, 약 23분
- [[따배쿠] 6-7. 쿠버네티스 CronJob / 컨트롤러 총정리!](https://www.youtube.com/watch?v=eAvoH0Cqd7E): TTABAE-LEARN, 약 26분

<details>
<summary>더 깊이: 실패를 세는 정확한 규칙, 대체 파드를 만드는 시점, success policy, 참고한 공식 문서</summary>

**backoffLimit의 경계**: Job 컨트롤러 코드는 `Never`일 때 "실패한 파드 수 > backoffLimit"이면 실패로 봅니다. 그래서 backoffLimit 0이면 첫 실패에서 끝나고, N이면 N+1번째 실패에서 끝납니다. `OnFailure`일 때는 살아 있는(Pending·Running) 파드의 컨테이너 재시작 횟수를 더해 그 합이 backoffLimit 이상이면 실패입니다. 두 계산 중 하나라도 걸리면 끝납니다.

**back-off 계산**: 다음 파드를 만들기까지의 대기는 10초 × 2^(실패 횟수 − 1)이고 10분에서 멈춥니다. 대기는 마지막 실패 시각부터 잽니다. 그래서 실패 사이가 이미 그 시간보다 길었다면 바로 새 파드를 만듭니다. 예전 문서는 상한을 6분으로 적었는데, 2026년 12월 기준 문서와 코드는 10분입니다.

**대체 파드를 만드는 시점(podReplacementPolicy)**: 기본값은 `TerminatingOrFailed`라 지워지는 중인 파드가 보이는 순간 새 파드를 만듭니다. 그래서 잠깐 parallelism보다 많은 파드가 떠 있을 수 있습니다. `podReplacementPolicy: Failed`로 바꾸면 옛 파드가 완전히 `Failed`가 된 뒤에 만듭니다. GPU처럼 자원이 빠듯해 두 파드가 겹치면 안 될 때 씁니다. podFailurePolicy를 쓰면 이 값은 `Failed`로 고정됩니다. 1.34에서 GA가 되었습니다.

**끝났다는 표시가 붙는 시점**: 1.31부터 Job은 파드가 모두 종료된 뒤에야 `Complete`나 `Failed` 조건을 붙입니다. 그 사이에는 `SuccessCriteriaMet`나 `FailureTarget` 조건이 먼저 붙고 STATUS 칸에도 그 이름이 보입니다. 다음 Job을 빨리 띄우고 싶으면 이 앞선 조건을 보면 되지만, 그러면 옛 파드와 새 파드가 잠깐 함께 돌 수 있습니다.

**success policy**: Indexed Job에서 `spec.successPolicy`로 "0번이 성공하면 끝" 같은 조건을 걸 수 있습니다. 리더 하나의 성공만 중요한 분산 학습 같은 작업용입니다. 조건을 채우면 남은 파드를 끝내고 `Complete`가 됩니다. 1.33에서 GA가 되었습니다.

**suspend**: Job에도 `spec.suspend`가 있습니다. true로 바꾸면 돌고 있는 파드를 지우고 멈춥니다. 다시 false로 바꾸면 이어서 파드를 만들고, activeDeadlineSeconds 시계는 처음부터 다시 잽니다.

**ttl과 고아 파드**: 직접 만든 Job을 kubectl이 아닌 API로 지우면 기본 삭제 정책이 파드를 남겨 두는 방식(orphan)이라 파드가 한동안 남을 수 있습니다. 공식 문서가 ttlSecondsAfterFinished를 적어 두라고 권하는 이유입니다.

**CronJob이 Job에 붙이는 표시**: 1.32부터 CronJob은 만든 Job에 원래 예정 시각을 `batch.kubernetes.io/cronjob-scheduled-timestamp` annotation으로 남깁니다. Forbid 때문에 늦게 시작한 Job이 원래 몇 시 회차였는지 이것으로 압니다.

참고한 공식 문서 (2026년 12월 확인, Kubernetes v1.37 문서)

- Job: https://kubernetes.io/docs/concepts/workloads/controllers/job/
- CronJob: https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/
- 끝난 Job의 TTL: https://kubernetes.io/docs/concepts/workloads/controllers/ttlafterfinished/
- Pod failure policy: https://kubernetes.io/docs/tasks/job/pod-failure-policy/
- Indexed Job: https://kubernetes.io/docs/tasks/job/indexed-parallel-processing-static/
- 컨테이너 재시작 back-off: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#restart-policy
- 기능 단계(JobPodFailurePolicy, JobBackoffLimitPerIndex, JobPodReplacementPolicy, CronJobTimeZone): https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- Job 컨트롤러 소스(실패 셈과 back-off): https://github.com/kubernetes/kubernetes/blob/master/pkg/controller/job/job_controller.go
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
