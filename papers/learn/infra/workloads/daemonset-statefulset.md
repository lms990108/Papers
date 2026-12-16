---
title: 데몬셋과 스테이트풀셋 (DaemonSet, StatefulSet)
sidebar_position: 2
sidebar_custom_props:
  short: DaemonSet·StatefulSet
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import DaemonsetStatefulsetMisfit from '@site/src/components/viz/infra/workloads/DaemonsetStatefulsetMisfit';
import DaemonsetStatefulsetIdentity from '@site/src/components/viz/infra/workloads/DaemonsetStatefulsetIdentity';
import Term from '@site/src/components/Term';

<Term>DaemonSet</Term>은 노드마다 파드를 하나씩 띄우는 객체이고, <Term>StatefulSet</Term>은 파드마다 바뀌지 않는 이름과 순번, 전용 디스크를 주는 객체입니다. 둘 다 [Deployment](../kubernetes/pod-deployment.md)처럼 파드를 만들고 지켜 주지만 무엇을 약속하는지가 다릅니다. Deployment는 "파드가 몇 개 있다"만 약속합니다. DaemonSet은 "노드마다 하나 있다"를, StatefulSet은 "0번, 1번, 2번이 각자 자기 디스크를 들고 있다"를 약속합니다.

예제 시스템에 붙여 보면 이렇습니다. 노드마다 컨테이너 로그를 읽어 로그 저장소로 보내는 `log-agent`는 DaemonSet입니다. `agent-api`가 색인한 벡터를 담는 벡터 DB `vector-db`는 세 대가 서로를 이름으로 찾고 각자 데이터를 디스크에 쌓으므로 StatefulSet입니다. `ingest-api`와 `agent-api`는 그대로 Deployment입니다.

이런 상황에서 쓰입니다.

- **노드마다 하나씩 있어야 하는 프로그램**: 로그 수집기, 노드 모니터링 에이전트, 네트워크 플러그인, 스토리지 드라이버. 노드를 늘리면 같이 늘어야 합니다.
- **복제본마다 자기 데이터가 있는 프로그램**: 벡터 DB, 메시지 큐, 검색 엔진 클러스터처럼 복제본끼리 이름으로 서로를 찾고, 다시 떠도 같은 디스크를 이어 써야 하는 것.
- **시험**: CKAD는 "알맞은 워크로드 자원 고르기"에서 DaemonSet을 직접 이름으로 꼽습니다. CKA에서도 클러스터 문제를 풀다 보면 `kube-system`의 DaemonSet(kube-proxy, 네트워크 플러그인)을 자주 들여다보게 됩니다.

## 문제점

로그 수집기와 벡터 DB를 둘 다 익숙한 Deployment로 띄워 본다고 합시다. 노드는 워커 3대입니다.

<DaemonsetStatefulsetMisfit />

왼쪽은 `log-agent`를 `replicas: 3`인 Deployment로 띄운 결과입니다. 스케줄러(파드를 놓을 노드를 고르는 프로그램)는 자원이 남는 노드를 고를 뿐 "노드마다 하나"를 모릅니다. 그래서 worker-1에 두 개가 뜨고 worker-3에는 하나도 뜨지 않을 수 있습니다. 그러면 worker-3에서 도는 `ingest-api`의 로그는 아무도 모으지 않습니다. 노드를 4대로 늘려도 replicas는 3 그대로라 새 노드는 처음부터 빠집니다.

오른쪽은 `vector-db`를 `replicas: 3`인 Deployment로 띄우고 PVC 하나를 붙인 결과입니다. 세 파드가 같은 PVC를 가리키니, ReadWriteOnce 볼륨이면 다른 노드에 뜬 파드는 볼륨을 붙이지 못하고 멈춥니다. 붙는다 해도 세 프로세스가 한 디렉터리에 같은 파일 이름으로 쓰니 데이터가 깨집니다. 파드 이름도 `vector-db-7c9d8b6f5d-x2k8q`처럼 끝이 무작위라, 복제본끼리 "1번에게 내 데이터를 복제하라"고 설정할 이름이 없습니다. 파드 하나가 다시 뜨면 이름도 IP도 바뀝니다.

두 경우 모두 Deployment가 지키는 것이 "개수"뿐이라서 생기는 문제입니다.

## DaemonSet

### log-agent 매니페스트

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata: {name: log-agent, namespace: rag}
spec:
  selector: {matchLabels: {app: log-agent}}
  updateStrategy:
    type: RollingUpdate
    rollingUpdate: {maxUnavailable: 1}   # 기본값. 한 번에 노드 하나씩 바꾼다
  template:
    metadata: {labels: {app: log-agent}}
    spec:
      tolerations:                        # 컨트롤 플레인 노드에도 띄운다
        - key: node-role.kubernetes.io/control-plane
          operator: Exists
          effect: NoSchedule
      containers:
        - name: log-agent
          image: registry.example.com/team/log-agent:20261216.092613
          resources:
            requests: {cpu: 50m, memory: 64Mi}
            limits: {memory: 128Mi}
          volumeMounts:
            - {name: varlog, mountPath: /var/log, readOnly: true}
            - {name: state, mountPath: /var/lib/log-agent}
      volumes:
        - name: varlog
          hostPath: {path: /var/log}      # 노드의 /var/log/pods 아래에 컨테이너 로그가 쌓인다
        - name: state
          hostPath: {path: /var/lib/log-agent, type: DirectoryOrCreate}
```

Deployment와 달리 `replicas`가 없습니다. 파드 수는 조건에 맞는 노드 수로 정해집니다. `hostPath`는 노드의 디렉터리를 그대로 파드에 붙이는 볼륨입니다. 노드에 하나씩 뜨는 DaemonSet은 노드의 파일을 읽는 일을 맡는 경우가 많아 hostPath와 자주 함께 쓰입니다. `state` 디렉터리에는 각 로그 파일을 어디까지 읽었는지 적어 둡니다. 파드가 다시 떠도 같은 노드의 같은 디렉터리를 붙이므로 이어서 읽고, 같은 줄을 두 번 보내거나 건너뛰지 않습니다.

```text
$ kubectl -n rag get ds log-agent
NAME        DESIRED   CURRENT   READY   UP-TO-DATE   AVAILABLE   NODE SELECTOR   AGE
log-agent   4         4         4       4            4           <none>          2d
$ kubectl -n rag get pods -l app=log-agent -o wide
NAME              READY   STATUS    RESTARTS   AGE   IP            NODE
log-agent-8zq4d   1/1     Running   0          2d    10.244.0.12   cp-1
log-agent-c2w7n   1/1     Running   0          2d    10.244.1.20   worker-1
log-agent-kx9fp   1/1     Running   0          2d    10.244.2.18   worker-2
log-agent-r5tmb   1/1     Running   0          2d    10.244.3.9    worker-3
```

DESIRED는 이 DaemonSet이 파드를 띄워야 하는 노드 수입니다. 노드 하나에 정확히 하나씩 떠 있습니다. worker-4를 클러스터에 붙이면 DaemonSet 컨트롤러가 곧바로 그 노드에도 파드를 만들어 DESIRED가 5가 되고, 노드를 빼면 그 노드의 파드도 정리됩니다.

### 어느 노드에 띄우나: taint와 toleration

위 클러스터에는 컨트롤 플레인 노드 `cp-1`과 워커 3대가 있습니다. kubeadm으로 만든 클러스터는 컨트롤 플레인 노드에 `node-role.kubernetes.io/control-plane:NoSchedule`이라는 <Term>taint</Term>를 붙입니다. taint는 노드에 붙이는 "이 표시를 견디지 못하는 파드는 오지 마시오" 표시이고, 파드 쪽의 <Term>toleration</Term>은 "나는 그 표시를 견딘다"는 선언입니다.

위 매니페스트에서 tolerations를 빼면 DESIRED가 3이 됩니다. 컨트롤 플레인 노드의 컨테이너 로그(API 서버, etcd 등)도 모아야 하면 지금처럼 toleration을 넣고, 앱 로그만 보면 된다면 빼서 컨트롤 플레인 노드의 자원을 아낍니다. 매니지드 쿠버네티스는 컨트롤 플레인 노드가 클러스터에 보이지 않으므로 이 고민이 없습니다.

DaemonSet 컨트롤러는 몇 가지 toleration을 알아서 붙입니다. 노드가 준비되지 않았거나(`not-ready`) 연락이 끊겨도(`unreachable`) 파드를 쫓아내지 않고, 디스크·메모리·PID가 모자란 노드나 `kubectl cordon`으로 새 파드를 막은 노드(`unschedulable`)에도 파드를 둡니다. 그래서 `kubectl drain`으로 노드를 비울 때도 DaemonSet 파드는 남습니다. drain 명령에 `--ignore-daemonsets`를 붙이는 이유가 이것입니다. 컨트롤 플레인 taint는 이 목록에 없어서 직접 적어야 합니다.

반대로 일부 노드에만 띄우려면 파드 template에 `nodeSelector`를 적습니다. 예를 들어 GPU 노드에만 GPU 모니터링 에이전트를 띄우려면 `nodeSelector: {gpu: "true"}`처럼 씁니다. taint, toleration, nodeSelector의 자세한 규칙은 [스케줄링](./scheduling.md)에서 다룹니다.

### 업데이트 전략

`updateStrategy.type`은 둘 중 하나입니다.

- **RollingUpdate(기본)**: template이 바뀌면 노드마다 옛 파드를 지우고 새 파드를 띄웁니다. 한 번에 몇 노드씩 바꿀지는 `maxUnavailable`(기본 1)이 정합니다.
- **OnDelete**: template이 바뀌어도 아무것도 하지 않습니다. 사람이 파드를 지울 때 그 노드에만 새 파드가 뜹니다. 네트워크 플러그인처럼 노드 하나씩 확인하며 바꿔야 할 때 씁니다.

노드 4대, 새 파드가 Ready가 되기까지 20초라면 maxUnavailable 1로는 한 대씩 네 번이라 약 80초가 걸립니다. 그동안 한 노드씩 20초 정도 로그 수집이 멈추지만 로그 파일은 노드 디스크에 남아 있으니, 새 파드가 읽은 위치부터 이어서 따라잡습니다. 노드가 40대면 같은 설정으로 800초(13분 20초)가 걸립니다. 이때는 `maxUnavailable: 10%`로 올리면 4대씩 열 번이라 200초로 줄어듭니다. 퍼센트는 올림해 계산합니다.

`maxSurge`를 쓰면 새 파드를 먼저 띄우고 옛 파드를 나중에 내립니다(이때 maxUnavailable은 0이어야 합니다). 수집이 끊기지 않는 대신, 잠깐 같은 노드에 두 파드가 함께 떠 같은 로그를 두 번 보낼 수 있습니다. 파드가 `hostPort`(노드의 포트를 직접 여는 설정)를 쓰면 두 파드가 같은 포트를 잡을 수 없어 새 파드가 뜨지 못하고 업데이트가 멈춥니다.

```bash
kubectl -n rag rollout status ds/log-agent
kubectl -n rag rollout history ds/log-agent
kubectl -n rag rollout undo ds/log-agent
```

배포 확인과 되돌리기 명령은 Deployment와 같습니다.

## StatefulSet

### headless Service와 고정된 이름

StatefulSet은 이름을 알려 줄 Service를 먼저 요구합니다. 가상 IP를 받지 않는 <Term>headless Service</Term>입니다.

```yaml
apiVersion: v1
kind: Service
metadata: {name: vector-db, namespace: rag}
spec:
  clusterIP: None            # headless: 가상 IP 없이 DNS가 파드 IP를 바로 돌려준다
  selector: {app: vector-db}
  ports: [{name: http, port: 6333}]
---
apiVersion: apps/v1
kind: StatefulSet
metadata: {name: vector-db, namespace: rag}
spec:
  serviceName: vector-db     # 위 headless Service 이름
  replicas: 3
  selector: {matchLabels: {app: vector-db}}
  template:
    metadata: {labels: {app: vector-db}}
    spec:
      containers:
        - name: vector-db
          image: registry.example.com/team/vector-db:20261216.092613
          ports: [{containerPort: 6333}]
          readinessProbe: {httpGet: {path: /readyz, port: 6333}, periodSeconds: 5}
          volumeMounts:
            - {name: data, mountPath: /var/lib/vector-db}
  volumeClaimTemplates:      # 파드마다 PVC를 하나씩 만든다
    - metadata: {name: data}
      spec:
        accessModes: [ReadWriteOnce]
        resources: {requests: {storage: 50Gi}}
```

이 매니페스트를 apply하면 아래 그림과 같은 모양이 됩니다.

<DaemonsetStatefulsetIdentity />

파드 이름은 `StatefulSet 이름-순번`입니다. replicas 3이면 `vector-db-0`, `vector-db-1`, `vector-db-2`가 생깁니다. 순번은 0부터 붙고, 파드가 지워졌다 다시 떠도 같은 순번과 이름으로 돌아옵니다.

각 파드는 `파드 이름.Service 이름.namespace.svc.cluster.local` 꼴의 DNS 이름을 받습니다.

- `vector-db-0.vector-db.rag.svc.cluster.local` → vector-db-0의 IP
- `vector-db-1.vector-db.rag.svc.cluster.local` → vector-db-1의 IP
- `vector-db.rag.svc.cluster.local` → Ready인 파드 세 개의 IP 전부

같은 namespace 안에서는 `vector-db-0.vector-db`까지만 써도 됩니다. 벡터 DB 설정의 복제본 목록에 이 이름 세 개를 적어 두면, 파드가 다른 노드에서 다시 떠 IP가 바뀌어도 이름은 그대로라 서로를 다시 찾습니다. 일반 Service는 가상 IP 하나 뒤에서 아무 파드에나 요청을 넘기지만 headless Service는 그 가상 IP가 없어서 특정 복제본에 붙을 수 있습니다. 어느 파드든 상관없는 읽기 요청은 `vector-db:6333`으로 보내면 DNS가 IP 여러 개를 돌려줍니다.

```bash
kubectl -n rag run dns-test --rm -it --image=busybox:1.36 --restart=Never -- nslookup vector-db-0.vector-db
# Name:    vector-db-0.vector-db.rag.svc.cluster.local
# Address: 10.244.2.15
```

새 파드가 막 떴을 때는 이름 조회가 몇 초 늦게 될 수 있습니다. 파드가 생기기 전에 누가 그 이름을 물어봤다면 "없음"이라는 답이 DNS 캐시(CoreDNS 기본 30초)에 남기 때문입니다.

### 순서대로 띄우고 거꾸로 내리기

기본값(`podManagementPolicy: OrderedReady`)에서는 0번부터 차례로 띄웁니다. vector-db-0이 Running이고 Ready가 되어야 vector-db-1을 만들고, 1번이 Ready가 되어야 2번을 만듭니다. 줄일 때는 반대로 큰 순번부터 지우고, 앞 파드가 완전히 내려간 뒤 다음 파드를 지웁니다.

벡터 DB가 디스크의 색인을 읽어 Ready가 되기까지 40초 걸린다면, 처음 세 개를 띄우는 데 40 × 3 = 120초가 걸립니다. 0번이 먼저 떠서 클러스터의 첫 구성원이 되고 1번, 2번이 그 0번에 합류하는 프로그램이라면 이 순서가 필요합니다.

복제본끼리 순서가 상관없다면 `podManagementPolicy: Parallel`로 바꿉니다. 세 개를 동시에 만들어 약 40초면 모두 뜨고, 줄일 때도 한꺼번에 지웁니다. 이름과 디스크는 그대로 고정되고 순서만 사라집니다. 이 값은 StatefulSet을 만든 뒤에는 바꿀 수 없습니다.

### 파드마다 PVC: volumeClaimTemplates

<Term>volumeClaimTemplates</Term>는 PVC를 만드는 틀입니다. StatefulSet 컨트롤러가 파드마다 PVC를 하나씩 만들고 이름을 `틀 이름-파드 이름`으로 붙입니다.

```text
$ kubectl -n rag get pvc
NAME               STATUS   VOLUME                                     CAPACITY   ACCESS MODES   AGE
data-vector-db-0   Bound    pvc-3f1c2a7e-6b1d-4c55-9f7e-0e2c9d1a4b11   50Gi       RWO            5d
data-vector-db-1   Bound    pvc-8a0d4e19-2c7f-4b8e-a3d2-7f6e5c4b3a21   50Gi       RWO            5d
data-vector-db-2   Bound    pvc-c5b7e3d2-9a1f-4e6c-b8d0-1a2b3c4d5e31   50Gi       RWO            5d
```

`vector-db-1` 파드를 지우면 컨트롤러가 같은 이름의 파드를 다시 만들고, 그 파드는 `data-vector-db-1`을 다시 붙입니다. 1번이 쌓아 둔 데이터를 1번이 이어 씁니다. 공유 볼륨 하나를 여럿이 함께 쓰는 `dump-storage`(Deployment + ReadWriteMany)와 반대되는 방식입니다. 공식 문서는 운영에서는 ReadWriteOnce 대신, 노드가 아니라 파드 하나만 붙일 수 있는 ReadWriteOncePod을 권합니다. PVC와 접근 방식은 [볼륨과 PVC](../kubernetes/volume-pvc.md)에서 다룹니다.

### 지워도 남는 PVC

StatefulSet을 지우거나 replicas를 줄여도 PVC는 기본으로 남습니다. 데이터를 실수로 날리지 않게 하려는 설계입니다.

replicas를 3에서 1로 줄이면 vector-db-2, vector-db-1 순서로 파드가 지워지지만 `data-vector-db-1`, `data-vector-db-2`는 남습니다. 50Gi 두 개, 100Gi의 디스크가 아무도 쓰지 않는 채로 요금만 나갑니다. 일주일 뒤 다시 3으로 늘리면 새 vector-db-1, vector-db-2가 일주일 묵은 옛 데이터를 그대로 붙여 뜹니다. 벡터 DB가 이 묵은 데이터를 최신이라고 믿으면 검색 결과에 지운 문서가 다시 나옵니다.

이 동작은 `persistentVolumeClaimRetentionPolicy`로 바꿉니다. 1.32에서 GA가 되었습니다.

```yaml
spec:
  persistentVolumeClaimRetentionPolicy:
    whenDeleted: Retain   # StatefulSet을 지울 때: PVC를 남긴다 (기본)
    whenScaled: Delete    # replicas를 줄일 때: 줄어든 파드의 PVC를 지운다
```

두 값 모두 `Retain`(기본)이나 `Delete`입니다. 위처럼 두면 StatefulSet을 실수로 지워도 데이터는 남고, 줄일 때는 더 쓰지 않을 PVC가 정리됩니다. 이 정책은 StatefulSet 삭제와 축소에만 적용됩니다. 노드가 죽어 파드가 다시 만들어질 때는 언제나 원래 PVC를 다시 붙입니다.

PVC가 지워지면 그 뒤의 PV와 실제 디스크가 지워지는지는 StorageClass의 reclaimPolicy가 정합니다. 동적으로 만든 볼륨은 대개 `Delete`라 디스크까지 사라지니, `Delete`를 고르기 전에 백업이 있는지 확인합니다.

### 업데이트와 partition

StatefulSet의 RollingUpdate는 큰 순번부터 하나씩 바꿉니다. vector-db-2를 지우고 새 template으로 다시 만든 뒤, 그 파드가 Running이고 Ready가 되면 vector-db-1로, 그다음 vector-db-0으로 넘어갑니다. Ready까지 40초라면 세 개를 바꾸는 데 약 120초가 걸립니다. Deployment처럼 새 파드를 먼저 하나 더 띄우는 일(surge)은 없습니다. 같은 이름의 파드가 동시에 둘 있을 수 없기 때문입니다.

새 버전 벡터 DB를 한 대에만 먼저 올려 보고 싶으면 <Term>partition</Term>을 씁니다. partition이 2면 순번이 2 이상인 파드만 새 template으로 바뀌고 0번과 1번은 옛 버전에 머뭅니다. 이 둘은 지워져도 옛 버전으로 다시 만들어집니다.

```bash
# 1) vector-db-2만 새 버전으로
kubectl -n rag patch sts vector-db -p '{"spec":{"updateStrategy":{"rollingUpdate":{"partition":2}}}}'
kubectl -n rag set image sts/vector-db vector-db=registry.example.com/team/vector-db:20261220.101500
# 2) 검색 결과와 오류율을 확인한 뒤 나머지도
kubectl -n rag patch sts vector-db -p '{"spec":{"updateStrategy":{"rollingUpdate":{"partition":0}}}}'
kubectl -n rag rollout status sts/vector-db
```

partition을 replicas보다 크게 두면(예: replicas 3에 partition 3) template을 바꿔도 어떤 파드도 바뀌지 않습니다. 배포를 잠시 묶어 둘 때 씁니다.

한 가지 함정이 있습니다. 새 template의 파드가 끝내 Ready가 되지 못하면(이미지 오류, 설정 오류) 업데이트가 거기서 멈춥니다. 이때 template만 옛 것으로 되돌려서는 풀리지 않습니다. StatefulSet이 고장 난 파드가 Ready가 되기를 계속 기다리기 때문입니다. template을 되돌린 뒤 고장 난 파드를 직접 지워야 옛 template으로 다시 만들어집니다. `updateStrategy.type: OnDelete`로 두면 DaemonSet처럼 사람이 파드를 지울 때만 바뀝니다.

## 무엇을 고르나

| 질문 | 고를 것 | 예제 |
| --- | --- | --- |
| 파드 몇 개만 있으면 되고, 어느 노드에 뜨든 상관없고, 데이터는 밖(DB, 공유 볼륨)에 둔다 | Deployment | `ingest-api`, `agent-api` |
| 노드마다 하나씩 있어야 하고, 노드의 파일이나 장치를 다룬다 | DaemonSet | `log-agent` |
| 복제본마다 고정 이름과 자기 디스크가 있어야 하고, 뜨는 순서가 중요할 수 있다 | StatefulSet | `vector-db` |
| 여러 파드가 같은 파일을 함께 읽고 쓴다 | Deployment + ReadWriteMany PVC | `dump-storage` |

StatefulSet은 이름과 디스크를 고정해 줄 뿐입니다. 복제본 사이의 데이터 복제, 장애 때 다른 복제본으로 넘기기, 백업은 그 프로그램이나 그 프로그램용 오퍼레이터(운영 절차를 코드로 만든 컨트롤러)가 맡습니다. 직접 운영할 여력이 없으면 클라우드의 매니지드 DB나 벡터 DB 서비스를 쓰고, 클러스터에는 Deployment만 두는 편이 단순합니다.

## 시험에서는

`kubectl create`에는 daemonset과 statefulset이 없습니다. Deployment 뼈대를 만들어 고칩니다.

```bash
kubectl -n rag create deployment log-agent --image=busybox:1.36 --dry-run=client -o yaml > ds.yaml
# ds.yaml에서: kind를 DaemonSet으로, replicas·strategy·status 줄을 지운다

kubectl -n rag create service clusterip vector-db --clusterip=None --tcp=6333:6333 --dry-run=client -o yaml
kubectl -n rag create deployment vector-db --image=busybox:1.36 --replicas=3 --dry-run=client -o yaml > sts.yaml
# sts.yaml에서: kind를 StatefulSet으로, strategy를 지우고 serviceName과 volumeClaimTemplates를 넣는다

kubectl get ds -A                      # kube-system의 kube-proxy, 네트워크 플러그인도 DaemonSet
kubectl explain sts.spec.persistentVolumeClaimRetentionPolicy
kubectl -n rag scale sts vector-db --replicas=2
```

자주 틀리는 곳은 이렇습니다.

- **필드 이름**: Deployment의 `strategy`가 DaemonSet과 StatefulSet에서는 `updateStrategy`입니다. 그대로 두면 알 수 없는 필드로 거절됩니다.
- **volumeClaimTemplates의 자리**: 파드 template 안이 아니라 StatefulSet `spec` 바로 아래입니다. 파드의 `volumeMounts` 이름과 틀의 `metadata.name`이 같아야 합니다.
- **serviceName**: headless Service 이름과 맞아야 `파드이름.서비스이름` DNS가 생깁니다. Service가 `clusterIP: None`인지 확인합니다.
- **PVC가 남는 것**: StatefulSet을 지우고 같은 이름으로 다시 만들면 옛 PVC가 그대로 붙습니다. 깨끗하게 다시 하려면 `kubectl get pvc`로 확인하고 직접 지웁니다.
- **DaemonSet에 컨트롤 플레인 포함**: "모든 노드에"라는 요구가 있으면 컨트롤 플레인 taint의 toleration을 넣어야 합니다. `kubectl describe node <이름> | grep Taints`로 taint를 확인합니다.

## 정리

1. Deployment는 파드 "개수"만 약속함. 노드마다 하나, 복제본마다 고정 이름·디스크는 약속하지 않음
2. DaemonSet은 조건에 맞는 노드마다 파드 하나
   - replicas가 없고, 노드가 늘면 같이 늘어남
   - 컨트롤 플레인 노드는 taint 때문에 빠지므로 필요하면 toleration을 넣음. 고장 난 노드·cordon된 노드용 toleration은 자동으로 붙음
   - updateStrategy는 RollingUpdate(maxUnavailable 기본 1) 또는 OnDelete
3. StatefulSet은 순번 이름(`vector-db-0`), headless Service를 통한 파드별 DNS, 파드별 PVC를 줌
   - 기본은 0번부터 차례로 띄우고 큰 순번부터 내림. Parallel이면 순서만 없앰
   - 업데이트는 큰 순번부터 하나씩. partition으로 일부만 먼저 바꿈
   - PVC는 지워도 남는 것이 기본. persistentVolumeClaimRetentionPolicy로 바꿈
4. 데이터 복제와 백업은 StatefulSet이 아니라 그 프로그램이나 오퍼레이터의 몫

## 퀴즈

<Quiz items={[
  {ask: '컨트롤 플레인 노드 1대(control-plane NoSchedule taint)와 워커 5대가 있습니다. 그중 워커 1대는 kubectl cordon으로 새 파드를 막아 두었습니다. toleration을 따로 적지 않은 DaemonSet의 DESIRED는 몇입니까?', opts: ['4', '5', '6'], ans: 1, why: 'DaemonSet 컨트롤러는 unschedulable(cordon) toleration을 자동으로 붙이므로 cordon된 워커에도 파드가 뜹니다. 그래서 워커 5대가 모두 대상입니다. 컨트롤 플레인 taint의 toleration은 자동으로 붙지 않으니 컨트롤 플레인 노드는 빠집니다. 5입니다.'},
  {ask: 'replicas 5인 StatefulSet web에 partition 3을 두고 이미지를 바꿨습니다. 새 이미지로 바뀌는 파드는?', opts: ['web-3, web-4', 'web-0, web-1, web-2', 'web-4 하나만'], ans: 0, why: 'partition 이상의 순번만 바뀝니다. 순번 3과 4, 즉 web-3과 web-4가 큰 순번부터(web-4 다음 web-3) 바뀌고 web-0~2는 옛 이미지에 머뭅니다.'},
  {ask: 'volumeClaimTemplates로 파드마다 20Gi PVC를 받는 StatefulSet을 replicas 6에서 2로 줄였습니다. retention policy는 적지 않았습니다. 아무도 쓰지 않는데 남아 있는 PVC 용량은?', opts: ['0Gi', '40Gi', '80Gi'], ans: 2, why: '기본값은 whenScaled: Retain이라 줄어든 파드 4개(순번 2~5)의 PVC가 남습니다. 20Gi × 4 = 80Gi입니다. whenScaled: Delete로 두면 이 PVC들이 지워집니다.'},
]} />

## 영상으로 보기

- [[따배쿠] 6-4. 쿠버네티스 DaemonSet! + RollingUpdate](https://www.youtube.com/watch?v=wJeb561CMOg): TTABAE-LEARN, 약 17분
- [[따배쿠] 6-5. 쿠버네티스 StatefulSet](https://www.youtube.com/watch?v=Mx3y9un1KeI): TTABAE-LEARN, 약 14분

<details>
<summary>더 깊이: DaemonSet 파드의 배치 방식, StatefulSet의 maxUnavailable과 Recreate, 시작 순번, 참고한 공식 문서</summary>

**DaemonSet 파드는 누가 노드에 놓나**: DaemonSet 컨트롤러가 노드마다 파드를 만들 때 `nodeAffinity`에 그 노드 이름(`metadata.name`)을 적어 둡니다. 실제로 노드에 묶는 일은 기본 스케줄러가 합니다. 노드에 자리가 없으면 스케줄러가 우선순위가 낮은 파드를 밀어낼 수 있으므로, 꼭 떠야 하는 에이전트에는 높은 PriorityClass를 줍니다.

**DaemonSet 파드와 통신하기**: 로그 수집기처럼 밖으로 보내기만 하는 경우가 많습니다. 반대로 앱이 "내 노드의 에이전트"에 보내야 하면 `hostPort`로 노드 IP의 포트를 열거나, Service에 `internalTrafficPolicy: Local`을 걸어 같은 노드의 파드로만 보내게 합니다.

**StatefulSet의 maxUnavailable**: `updateStrategy.rollingUpdate.maxUnavailable`로 한 번에 여러 파드를 바꿀 수 있습니다. 기능 단계는 2026년 12월 기준 beta이고, 1.35.4~1.36에서는 기본으로 꺼져 있다가 1.37에서 다시 기본으로 켜졌습니다. 쓰기 전에 클러스터 버전의 기능 게이트 기본값을 확인합니다. Parallel과 함께 쓰면 maxUnavailable 개수만큼 동시에 지우고 만들어 업데이트가 빨라집니다.

**StatefulSet의 Recreate**: 1.37에 alpha로 `updateStrategy.type: Recreate`가 추가되었습니다. 모든 파드를 한꺼번에 지운 뒤 새로 만듭니다. 옛 버전과 새 버전이 함께 돌면 디스크 형식이 깨지는 프로그램용입니다. alpha라 기능 게이트를 켜야 합니다.

**시작 순번**: `spec.ordinals.start`로 순번을 0이 아닌 수부터 시작하게 할 수 있습니다(1.31 GA). 클러스터를 옮기며 일부 순번만 새 클러스터로 넘길 때 씁니다.

**파드별 label**: StatefulSet은 파드에 `statefulset.kubernetes.io/pod-name`과 `apps.kubernetes.io/pod-index` label을 붙입니다. `statefulset.kubernetes.io/pod-name: vector-db-0`을 selector로 쓰는 Service를 만들면 0번 파드 하나만 가리키는 Service가 됩니다.

**지우는 순서**: StatefulSet을 바로 지우면 파드가 어떤 순서로 내려갈지 보장하지 않습니다. 순서가 중요하면 먼저 `kubectl scale sts vector-db --replicas=0`으로 줄여 거꾸로 내리고 나서 지웁니다. `terminationGracePeriodSeconds: 0`이나 강제 삭제는 같은 이름 파드가 두 개 뜰 수 있어 피합니다.

참고한 공식 문서 (2026년 12월 확인, Kubernetes v1.37 문서)

- DaemonSet: https://kubernetes.io/docs/concepts/workloads/controllers/daemonset/
- DaemonSet 롤링 업데이트: https://kubernetes.io/docs/tasks/manage-daemon/update-daemon-set/
- StatefulSet: https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/
- StatefulSet 기초 튜토리얼: https://kubernetes.io/docs/tutorials/stateful-application/basic-stateful-set/
- 파드와 Service의 DNS: https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
- taint와 toleration: https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/
- 잘 알려진 label·taint(node-role.kubernetes.io/control-plane): https://kubernetes.io/docs/reference/labels-annotations-taints/
- 기능 단계(StatefulSetAutoDeletePVC, MaxUnavailableStatefulSet, StatefulSetRecreateStrategy, StatefulSetStartOrdinal): https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
