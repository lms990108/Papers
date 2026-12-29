---
title: 파드와 디플로이먼트 (Pod, Deployment)
sidebar_position: 7
sidebar_custom_props:
  short: 파드·디플로이먼트
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PodNoOwner from '@site/src/components/viz/infra/PodNoOwner';
import RolloutSteps from '@site/src/components/viz/infra/RolloutSteps';
import Term from '@site/src/components/Term';

<Term>파드</Term>(Pod)는 쿠버네티스가 컨테이너를 띄울 때 쓰는 가장 작은 단위이고, <Term>Deployment</Term>는 그 파드를 몇 개 유지할지, 어떤 이미지로 바꿀지를 맡는 객체입니다. 예제 매니페스트에서는 `kind: Deployment` 부분이 여기에 해당합니다. 우리가 파드를 직접 만드는 일은 거의 없고, Deployment에 "이 모양의 파드를 1개 유지해 달라"고 적어 두면 나머지는 쿠버네티스가 맞춥니다.

배포 일을 하다 보면 이런 상황에서 쓰입니다.

- **새 이미지 배포**: image tag를 바꿔 `kubectl apply`를 하면 옛 파드가 새 파드로 하나씩 바뀝니다.
- **배포 확인과 되돌리기**: `kubectl rollout status`로 끝났는지 보고, 문제가 있으면 `kubectl rollout undo`로 되돌립니다.
- **설정만 바꿨을 때 다시 띄우기**: ConfigMap만 고치면 파드가 그대로라 `kubectl rollout restart`가 필요합니다. → [설정과 비밀값](./configmap-secret.md)
- **볼륨이 붙은 파드 하나를 배포할 때**: 새 파드가 볼륨을 못 붙여 배포가 멈추면 교체 방식을 바꿉니다.

## 배경

파드는 컨테이너 하나 또는 여러 개를 묶은 상자입니다. 한 파드 안의 컨테이너는 항상 같은 노드(쿠버네티스가 컨테이너를 돌리는 서버 한 대)에서 함께 뜨고, 네트워크와 볼륨을 나눠 씁니다. 그래서 같은 파드의 컨테이너끼리는 `localhost`로 부를 수 있습니다. 예제의 `ingest-api` 파드에는 gunicorn을 돌리는 컨테이너 하나만 들어 있습니다.

파드는 생길 때 클러스터 안에서 쓰는 IP를 하나 받습니다. 예를 들어 `10.244.1.17`입니다. 이 IP는 파드가 살아 있는 동안만 유효합니다.

쿠버네티스는 파드를 오래 고쳐 쓰는 서버가 아니라 쓰고 버리는 물건으로 다룹니다. 노드가 꺼지면 그 위의 파드는 지워질 뿐 다른 노드로 옮겨지지 않습니다. 대신 거의 똑같은 새 파드를 만들어 자리를 채웁니다. 새 파드는 내부 ID가 다르고 다른 노드에 생길 수 있고 IP도 새로 받습니다. 이미지를 바꿔 배포할 때도 기존 파드 안의 컨테이너를 고치는 것이 아니라 새 파드를 만들고 옛 파드를 지웁니다. 다른 서비스가 파드 IP를 적어 두고 부르면 안 되는 이유가 여기에 있고 그 해결책이 [서비스](./service.md)입니다.

## 문제점

파드도 매니페스트로 바로 만들 수 있습니다. `kind: Pod`로 적어 `kubectl apply`를 하면 파드 하나가 뜹니다. 아래 그림 위쪽이 그렇게 만든 파드가 있던 노드가 죽었을 때입니다.

<PodNoOwner />

직접 만든 파드는 노드가 죽거나, 누가 `kubectl delete pod`를 하거나, 메모리가 모자라 노드에서 쫓겨나면 사라지고 그것으로 끝입니다. 이 파드가 몇 개 있어야 한다고 기억하는 주체가 없기 때문입니다. 새벽에 노드 하나가 재부팅되면 아침까지 `ingest-api`가 없는 상태로 남고, 외부 시스템이 보낸 문서는 그동안 모두 실패합니다.

그림 아래쪽처럼 Deployment로 만들면 "ingest-api 파드는 1개 있어야 한다"는 약속이 클러스터에 남습니다. 파드가 0개가 된 것을 컨트롤러가 알아채고 다른 노드에 새 파드를 만듭니다. 이때 새 파드는 이름 끝과 IP가 다릅니다.

## Deployment, ReplicaSet, 파드

Deployment는 파드를 직접 만들지 않고 중간에 <Term>ReplicaSet</Term>을 하나 둡니다. 세 층의 역할은 이렇습니다.

- **Deployment**: 원하는 파드 모양(template)과 개수(replicas), 바꾸는 방식(strategy)을 적어 둡니다. template이 바뀌면 새 ReplicaSet을 만들고 옛 것과 새 것의 파드 수를 조절합니다.
- **ReplicaSet**: template 하나를 맡아 그 모양의 파드가 정해진 개수만큼 있게 합니다. 모자라면 만들고 남으면 지웁니다.
- **파드**: ReplicaSet이 template대로 찍어 낸 실제 실행 단위입니다.

`kubectl get`으로 세 층을 함께 보면 이름이 이어져 있습니다.

```text
$ kubectl -n rag get deploy,rs,pods -l app=ingest-api
NAME                         READY   UP-TO-DATE   AVAILABLE   AGE
deployment.apps/ingest-api   1/1     1            1           3d

NAME                                    DESIRED   CURRENT   READY   AGE
replicaset.apps/ingest-api-7c9d8b6f5d   1         1         1       3d

NAME                              READY   STATUS    RESTARTS   AGE
pod/ingest-api-7c9d8b6f5d-x2k8q   1/1     Running   0          3d
```

ReplicaSet 이름의 `7c9d8b6f5d`는 파드 template을 해시한 값이고, 파드 이름 끝의 `x2k8q`는 파드마다 붙는 임의의 글자입니다. template이 바뀌면 해시가 달라지므로 새 ReplicaSet은 다른 이름으로 생깁니다. ReplicaSet은 Deployment가 관리하니 직접 고치지 않습니다.

### template과 selector의 label

예제 Deployment에서 이 둘을 살펴봅니다.

```yaml
spec:
  replicas: 1
  selector: {matchLabels: {app: ingest-api}}      # ① 어떤 파드를 내 것으로 셀지
  template:
    metadata: {labels: {app: ingest-api}}         # ② 만들 파드에 붙일 label
    spec:
      containers:
        - name: ingest-api
          image: registry.example.com/team/ingest-api:20261216.092613
```

<Term>label</Term>은 객체에 붙이는 `키: 값` 꼬리표이고, <Term>selector</Term>는 "이 label이 붙은 것"을 고르는 조건입니다. ②는 새로 만들 파드에 `app: ingest-api` 꼬리표를 붙이라는 뜻이고, ①은 그 꼬리표가 붙은 파드를 세어 replicas와 맞추라는 뜻입니다.

둘이 맞아야 하는 이유는 ReplicaSet이 파드 수를 셀 때 이름이 아니라 label로 세기 때문입니다. 만약 template은 `app: ingest`인데 selector가 `app: ingest-api`라면, 파드를 만들어도 셀 때는 0개로 보여 끝없이 더 만들게 됩니다. 이런 실수를 막으려고 API 서버는 selector가 template의 label과 맞지 않는 Deployment를 처음부터 받아 주지 않습니다.

이 부분에서 기억할 것이 두 가지 더 있습니다.

- **selector는 바꿀 수 없습니다.** `apps/v1` Deployment는 만든 뒤 selector를 고칠 수 없어서 바꾸려면 Deployment를 지우고 다시 만들어야 합니다. 처음에 `app: <이름>`처럼 단순하고 오래 쓸 label을 고릅니다.
- **다른 Deployment와 label이 겹치지 않게 합니다.** 두 Deployment가 모두 `app: api`를 쓰면 서로의 파드를 자기 것으로 셀 수 있습니다. 같은 label은 [서비스](./service.md)가 파드를 고를 때도 쓰입니다.

### replicas

`replicas`는 유지할 파드 수입니다. 적지 않으면 1입니다. 예제는 1이지만 요청이 몰려 4로 늘린다고 합시다. 매니페스트의 `replicas: 4`를 apply하면 ReplicaSet이 파드를 3개 더 만들어 4개가 됩니다. 이 상태에서 파드 하나를 `kubectl delete pod`로 지우면 ReplicaSet이 곧바로 하나를 새로 만들어 다시 4개로 맞춥니다.

replicas만 바꾸면 template은 그대로라 새 ReplicaSet이 생기지 않습니다. 기존 ReplicaSet의 개수만 바뀝니다. `kubectl scale deployment/ingest-api --replicas=4`로도 바꿀 수 있지만 매니페스트 파일에는 여전히 1이 적혀 있어서 다음 apply 때 1로 돌아갑니다. 운영에서는 파일을 고쳐 apply하는 편이 헷갈리지 않습니다.

## 롤링 업데이트

새 이미지를 빌드해 `20261217.101500` tag로 올렸다고 합시다. 매니페스트의 `image:` 줄만 이 tag로 바꿔 apply하면 template이 달라지므로 Deployment가 새 ReplicaSet을 만듭니다. 그리고 새 ReplicaSet의 파드를 늘리면서 옛 ReplicaSet의 파드를 줄입니다. 이렇게 한꺼번에 바꾸지 않고 조금씩 바꾸는 방식이 <Term>롤링 업데이트</Term>이고 Deployment의 기본 교체 방식입니다.

얼마나 조금씩 바꿀지는 두 값이 정합니다.

- <Term>maxSurge</Term>: replicas보다 몇 개까지 더 띄워도 되는지. 기본 25%, 소수는 올림
- <Term>maxUnavailable</Term>: replicas보다 Ready(요청을 받을 준비가 된) 파드가 몇 개까지 모자라도 되는지. 기본 25%, 소수는 내림

replicas 4로 계산하면 4 × 25% = 1이라 둘 다 1개입니다. 그러면 교체하는 동안 파드는 4 + 1 = 5개를 넘지 않고, Ready인 파드는 4 − 1 = 3개 밑으로 내려가지 않습니다. 이 두 한도 안에서 옛 파드 4개가 새 파드 4개로 바뀌는 과정을 아래 그림에서 한 단계씩 넘겨 볼 수 있습니다.

<RolloutSteps />

그림의 "새 버전이 정상일 때"를 따라가면 이렇습니다.

1. **step 2**: 새 ReplicaSet이 생기고 새 파드 1개가 뜹니다. 파드 수는 5개로 상한입니다.
2. **step 3~4**: Ready가 4개라 1개를 내릴 여유가 있으므로 옛 파드 1개를 내리고, 생긴 자리에 새 파드를 하나 더 띄웁니다. 이제 파드 5개, Ready 3개로 두 한도에 모두 도달했습니다.
3. **step 5**: 여기서 Deployment는 기다립니다. 새 파드가 Ready가 되어야 다음으로 넘어갑니다. 새 파드 2개가 Ready가 되면 Ready가 5개라 옛 파드를 2개 내릴 수 있습니다.
4. **step 6~9**: 같은 일을 되풀이해 새 파드 4개가 모두 Ready가 되고 옛 파드가 모두 내려갑니다.

어느 step에서도 Ready는 3개 이상이므로 요청을 받을 파드가 끊기지 않습니다.

새 파드가 Ready가 되었는지는 readiness probe(파드가 요청을 받을 준비가 됐는지 주기적으로 묻는 검사)가 판단합니다. 예제에서는 `/health`가 응답해야 Ready입니다. 그림을 "새 버전이 readiness를 통과하지 못할 때"로 바꾸면, 새 파드가 계속 Ready가 되지 못해 step 5에서 멈추는 것을 볼 수 있습니다. 옛 파드 3개가 계속 요청을 받으니 서비스는 살아 있습니다. readiness probe가 없으면 컨테이너가 뜨자마자 Ready로 쳐서 이 보호가 사라집니다. probe를 어떻게 정하는지는 [상태 검사](./probes.md)에서 다룹니다.

replicas가 1이면 숫자가 달라집니다. maxSurge는 1 × 25% = 0.25를 올림해 1, maxUnavailable은 0.25를 내림해 0입니다. 즉 새 파드를 먼저 하나 띄우고, 그 파드가 Ready가 된 뒤에야 옛 파드를 내립니다. 잠깐 파드가 2개가 되는 대신 끊김이 없습니다. 이 "먼저 띄우고 나중에 내린다"는 성질이 볼륨 문제를 만들기도 하는데, 뒤에서 봅니다.

## 배포 확인과 되돌리기

apply는 Deployment를 고치는 순간 끝나고, 실제 교체는 그 뒤에 일어납니다. 교체가 끝났는지는 따로 확인합니다.

```bash
kubectl -n rag rollout status deployment/ingest-api
# Waiting for deployment "ingest-api" rollout to finish: 2 out of 4 new replicas have been updated...
# deployment "ingest-api" successfully rolled out
```

이 명령은 교체가 끝날 때까지 기다렸다가 돌아옵니다. 배포 스크립트 끝에 넣어 두면 성공했을 때만 다음 단계로 넘어가게 할 수 있습니다. 새 파드가 진척 없이 `progressDeadlineSeconds`(기본 600초)를 넘기면 `exceeded its progress deadline` 오류로 끝납니다.

지난 배포 기록은 이렇게 봅니다.

```bash
kubectl -n rag rollout history deployment/ingest-api
# REVISION  CHANGE-CAUSE
# 1         <none>
# 2         <none>
kubectl -n rag rollout history deployment/ingest-api --revision=1   # 그 버전의 template(이미지 tag 등)
```

revision 하나가 ReplicaSet 하나입니다. 교체가 끝난 옛 ReplicaSet은 지워지지 않고 파드 0개로 남아 있다가 되돌릴 때 다시 쓰입니다. 기본으로 10개까지 남깁니다(`revisionHistoryLimit`). CHANGE-CAUSE 칸은 Deployment에 `kubernetes.io/change-cause` annotation을 달아 두면 채워집니다.

되돌리기는 이렇게 합니다.

```bash
kubectl -n rag rollout undo deployment/ingest-api                  # 바로 앞 revision으로
kubectl -n rag rollout undo deployment/ingest-api --to-revision=1  # 특정 revision으로
```

되돌리기도 롤링 업데이트와 같은 방식으로 파드를 바꿉니다. 한 가지 함정이 있습니다. undo는 클러스터 안의 Deployment만 바꾸고 내 매니페스트 파일은 그대로입니다. 파일에 고장 난 tag가 남아 있으면 다음 apply 때 그 tag가 다시 배포됩니다. undo를 했으면 파일의 tag도 되돌려 둡니다.

## 설정만 바꿨을 때: rollout restart

`ingest-api-config` ConfigMap의 `API_TIMEOUT`을 1200에서 1800으로 바꿔 apply했다고 합시다. 앱은 여전히 1200으로 동작합니다. 예제는 ConfigMap 값을 환경 변수(`envFrom`)로 넘기는데, 환경 변수는 컨테이너가 시작할 때 한 번 읽히고 그 뒤에는 바뀌지 않습니다. `subPath`로 붙인 `config.xml` 파일도 ConfigMap이 바뀌어도 갱신되지 않습니다. 그런데 Deployment 쪽은 template이 그대로라 새 ReplicaSet도 생기지 않습니다.

이럴 때 파드를 새로 띄우는 명령이 있습니다.

```bash
kubectl -n rag rollout restart deployment/ingest-api
```

이 명령은 파드 template에 재시작 시각을 적은 annotation(`kubectl.kubernetes.io/restartedAt`)을 붙입니다. template이 바뀌었으니 새 ReplicaSet이 생기고, 위에서 본 롤링 업데이트가 그대로 일어나 새 값을 읽은 파드로 바뀝니다. `kubectl delete pod`로 파드를 지워도 새로 뜨긴 하지만 한꺼번에 지우면 잠깐 Ready 파드가 0개가 됩니다. restart는 maxUnavailable을 지키며 바꾸므로 더 안전합니다. 어떤 값이 언제 반영되는지는 [설정과 비밀값](./configmap-secret.md)에서 자세히 다룹니다.

## 볼륨이 붙은 파드 하나: Recreate

replicas가 1이고 PVC(파드가 다시 떠도 남는 저장소를 요청하는 객체)의 접근 방식이 <Term>ReadWriteOnce</Term>인 경우를 봅시다. ReadWriteOnce는 볼륨을 한 번에 노드 하나에서만 읽고 쓰게 붙일 수 있다는 뜻입니다. 같은 노드 안이라면 여러 파드가 함께 쓸 수 있지만 다른 노드에서는 붙일 수 없습니다.

앞에서 replicas 1의 롤링 업데이트는 새 파드를 먼저 띄운다고 했습니다. 새 파드가 옛 파드와 같은 노드에 생기면 문제없습니다. 다른 노드에 생기면 볼륨이 이미 옛 노드에 붙어 있어 새 파드가 볼륨을 붙이지 못합니다. 새 파드는 `ContainerCreating`에 머물고, 이벤트에 `Multi-Attach error`가 찍힙니다. 옛 파드는 maxUnavailable이 0이라 새 파드가 Ready가 되기 전에는 내려가지 않습니다. 서로 상대를 기다리다가 진행 기한을 넘겨 배포가 실패합니다. 노드가 하나뿐인 개발 클러스터에서는 잘 되다가 노드가 여러 대인 운영에서 처음 생기는 일이기도 합니다.

이때 쓰는 방법이 Recreate 전략입니다.

```yaml
spec:
  replicas: 1
  strategy:
    type: Recreate     # 옛 파드를 모두 내린 뒤 새 파드를 만든다
```

Recreate는 옛 파드를 모두 내린 다음 새 파드를 만듭니다. 볼륨이 풀린 뒤에 새 파드가 붙이므로 막히지 않습니다. 그 대가로 옛 파드가 내려가고 새 파드가 Ready가 될 때까지는 요청을 받을 파드가 없습니다. 배포 때 잠깐 끊겨도 되는 서비스에 맞습니다. replicas 1이면 롤링 업데이트에 `maxSurge: 0`, `maxUnavailable: 1`을 줘도 "먼저 내리고 나중에 띄우기"가 되어 결과가 같습니다.

예제의 `dump-storage`는 ingest-api와 agent-api가 함께 쓰므로 두 파드가 다른 노드에 있어도 붙일 수 있는 ReadWriteMany로 만드는 경우가 많습니다. 그런 볼륨이라면 이 문제가 생기지 않습니다. 접근 방식과 공유 볼륨은 [볼륨과 PVC](./volume-pvc.md)에서 다룹니다.

## 정리

1. 파드는 컨테이너를 묶은 배포의 최소 단위이고 일회용
   - 지워지면 옮겨지지 않고 새 파드로 대체됨. 이름 끝과 IP가 바뀜
   - 직접 만든 파드는 지워지면 아무도 다시 만들지 않음
2. Deployment → ReplicaSet → 파드
   - Deployment는 template, replicas, strategy를 적고, ReplicaSet은 template 하나의 파드 수를 맞춤
   - selector와 template의 label이 맞아야 하고, selector는 만든 뒤 바꿀 수 없음
3. 롤링 업데이트는 template이 바뀔 때 새 ReplicaSet으로 조금씩 교체
   - maxSurge(기본 25%, 올림)와 maxUnavailable(기본 25%, 내림)이 파드 수의 상한과 Ready 수의 하한을 정함
   - 새 파드가 Ready가 되어야 다음 단계로 넘어감. readiness probe가 이 판단을 맡음
4. 배포 뒤에는 `rollout status`로 확인하고 문제가 있으면 `rollout undo`
   - undo 뒤에는 매니페스트 파일의 tag도 되돌림
5. ConfigMap만 바꿨으면 `rollout restart`로 파드를 새로 띄움
6. replicas 1에 ReadWriteOnce 볼륨이면 롤링 업데이트가 막힐 수 있으니 `strategy: Recreate`

## 퀴즈

<Quiz items={[
  {ask: 'replicas가 10이고 strategy를 따로 적지 않은 Deployment의 image tag를 바꿨습니다. 교체하는 동안 파드 수의 상한과 Ready 수의 하한은 얼마입니까?', opts: ['상한 12개, 하한 8개', '상한 13개, 하한 8개', '상한 13개, 하한 7개'], ans: 1, why: '기본값은 둘 다 25%이고 10 × 25% = 2.5입니다. maxSurge는 올림해 3개라 상한은 10 + 3 = 13개, maxUnavailable은 내림해 2개라 하한은 10 − 2 = 8개입니다.'},
  {ask: 'ConfigMap의 API_TIMEOUT을 1800으로 바꿔 apply했는데 앱은 여전히 1200으로 동작합니다. 값은 envFrom으로 넘기고 있습니다. 무엇을 해야 합니까?', opts: ['Deployment 매니페스트를 그대로 다시 apply한다', 'kubectl rollout restart deployment/ingest-api', 'kubectl rollout undo deployment/ingest-api'], ans: 1, why: '환경 변수는 컨테이너가 시작할 때만 읽습니다. Deployment를 그대로 다시 apply하면 template이 같아 아무 일도 일어나지 않습니다. rollout restart가 template에 재시작 시각을 붙여 롤링 업데이트로 파드를 새로 띄웁니다. undo는 이전 revision으로 돌아가는 명령이라 엉뚱한 이미지가 배포될 수 있습니다.'},
  {ask: 'replicas 1, ReadWriteOnce PVC를 쓰는 Deployment를 배포했더니 새 파드가 ContainerCreating에서 Multi-Attach error로 멈추고 옛 파드는 계속 Running입니다. 옛 파드가 내려가지 않는 이유로 맞는 것은?', opts: ['maxUnavailable이 1 × 25%를 내림해 0이라, 새 파드가 Ready가 되기 전에는 옛 파드를 내리지 않는다', 'maxSurge가 0이라 새 파드를 만들 수 없다', 'ReadWriteOnce 볼륨은 롤링 업데이트를 지원하지 않는다는 오류가 났다'], ans: 0, why: 'replicas 1에서 maxSurge는 올림해 1, maxUnavailable은 내림해 0입니다. 그래서 새 파드를 먼저 만들고 Ready가 될 때까지 옛 파드를 남깁니다. 새 파드가 다른 노드에 생기면 볼륨을 붙이지 못해 서로 기다리게 됩니다. strategy를 Recreate로 바꾸면 옛 파드를 먼저 내립니다.'},
]} />

## 영상으로 보기

- [[따배쿠] 6-2. ReplicaSet(ReplicationController와의 차이점은?) 쿠버네티스 pod 개수 보장](https://www.youtube.com/watch?v=78QmQdjovCc): TTABAE-LEARN, 약 17분

<details>
<summary>더 깊이: pod-template-hash, 종료 중인 파드의 셈, 진행 기한, 참고한 공식 문서</summary>

**pod-template-hash**: Deployment 컨트롤러는 ReplicaSet마다 template의 해시를 `pod-template-hash` label로 붙이고, 같은 값을 ReplicaSet의 selector와 그 파드에도 붙입니다. 그래서 같은 Deployment의 옛 ReplicaSet과 새 ReplicaSet은 둘 다 `app: ingest-api`를 가져도 서로의 파드를 세지 않습니다. 이 label은 손대지 않습니다.

**종료 중인 파드**: Deployment가 파드 수를 셀 때 종료 중(Terminating)인 파드는 빼고 셉니다. 그래서 옛 파드가 요청을 마무리하며 천천히 내려가는 동안에는 실제로 떠 있는 파드가 replicas + maxSurge보다 많아 보일 수 있고 자원도 그만큼 더 씁니다.

**minReadySeconds**: 새 파드가 Ready가 된 뒤 몇 초 동안 문제없이 버텨야 "사용 가능"으로 칠지 정합니다. 기본 0이라 Ready가 되는 즉시 다음 단계로 넘어갑니다. 뜨자마자 잠깐 성공하다 죽는 앱이면 이 값을 늘려 롤링 업데이트를 늦춥니다.

**progressDeadlineSeconds**: 기본 600초입니다. 이 시간 동안 진척이 없으면 Deployment 상태에 `Progressing=False`, 이유 `ProgressDeadlineExceeded`가 적히고 `rollout status`가 실패로 끝납니다. 쿠버네티스가 자동으로 되돌리지는 않으니 undo는 사람이나 배포 도구가 합니다.

**template 밖의 변경**: replicas나 strategy만 바꾸면 rollout이 생기지 않습니다. 새 revision은 `.spec.template` 아래가 바뀔 때만 생깁니다. 이미지 tag, 환경 변수, label, annotation, probe 설정이 모두 template 안입니다.

참고한 공식 문서 (2026년 12월 확인)

- Deployment: https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- ReplicaSet: https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/
- 파드: https://kubernetes.io/docs/concepts/workloads/pods/
- 파드 수명 주기(파드는 다른 노드로 옮겨지지 않음): https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/
- label과 selector: https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/
- ConfigMap(환경 변수와 subPath는 자동 갱신되지 않음): https://kubernetes.io/docs/concepts/configuration/configmap/
- PersistentVolume 접근 방식: https://kubernetes.io/docs/concepts/storage/persistent-volumes/#access-modes
- kubectl rollout restart: https://kubernetes.io/docs/reference/kubectl/generated/kubectl_rollout/kubectl_rollout_restart/

</details>
