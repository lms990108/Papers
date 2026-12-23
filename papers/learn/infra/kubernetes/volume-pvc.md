---
title: 볼륨과 PVC (Volume, PersistentVolumeClaim)
sidebar_position: 10
sidebar_custom_props:
  short: 볼륨·PVC
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import VolumeDumpPathProblem from '@site/src/components/viz/infra/VolumeDumpPathProblem';
import VolumeClaimBinding from '@site/src/components/viz/infra/VolumeClaimBinding';
import Term from '@site/src/components/Term';

<Term>볼륨</Term>은 컨테이너 바깥에 있는 디렉터리를 컨테이너 안의 한 경로에 붙여 주는 쿠버네티스의 장치입니다. 컨테이너가 다시 만들어져도 남아야 하는 파일, 두 파드가 함께 봐야 하는 파일은 볼륨에 씁니다. <Term>PVC</Term>(PersistentVolumeClaim)는 "이만한 크기의 저장소를 이런 방식으로 쓰고 싶다"는 요청서이고 파드는 이 요청서 이름으로 실제 디스크를 붙입니다. 2026년 12월 기준 정리입니다.

이 페이지는 namespace `rag`에 띄운 두 API를 따라갑니다. 외부 시스템(EAI)이 `ingest-api`(포트 18083)로 문서를 보내면, `ingest-api`는 받은 데이터를 JSON 덤프 파일로 쓰고 `agent-api`(포트 18081)에 색인을 요청합니다. `agent-api`는 그 덤프 파일을 열어 읽습니다. 볼륨이 쓰이는 곳은 이렇습니다.

- **덤프 파일 공유**: 두 파드가 PVC `dump-storage` 하나를 `/usr/src/data/dump`에 붙입니다.
- **설정 파일**: `config.xml`을 ConfigMap 볼륨으로 붙입니다. → [설정과 비밀값](./configmap-secret.md)
- **운영에서 겪는 일**: 재시작 뒤 파일이 사라짐, `FileNotFoundError`, `Permission denied`, 다른 노드에서 볼륨이 붙지 않음.

## 문제점

처음에는 `ingest-api`가 덤프를 볼륨 없이 컨테이너 안의 `/usr/src/data/dump/v2/doc1.json`에 썼습니다. 그리고 `agent-api`를 부르면서 요청 본문에 이 절대 경로를 적어 보냈습니다. `agent-api`는 그 경로를 열다가 `FileNotFoundError`를 냈습니다. 그림 위쪽이 이 장면입니다.

<VolumeDumpPathProblem />

위쪽 장면에는 문제가 두 가지 겹쳐 있습니다. 컨테이너가 쓰는 파일시스템은 이미지 위에 그 컨테이너만의 쓰기 층을 올린 것이라 다른 파드에서는 보이지 않습니다. 그리고 컨테이너가 죽었다 다시 뜨면 쓰기 층은 새로 만들어집니다. 쿠버네티스 문서는 컨테이너가 다시 시작되면 그동안 만들거나 고친 파일이 모두 사라지고 깨끗한 상태로 시작한다고 적습니다. 이미지를 새로 배포해 파드가 바뀌어도 마찬가지입니다. `ingest-api` 자신도 재시작 뒤에는 자기가 쓴 덤프를 다시 읽지 못합니다.

그래서 PVC 하나를 만들어 두 파드에 붙였습니다. 이번에는 `ingest-api`는 `/usr/src/data/dump`에, `agent-api`는 `/data/dump`에 붙였습니다. 그림 아래쪽처럼 파일은 같은 저장소에 하나 있는데도 `FileNotFoundError`는 그대로였습니다. 같은 파일이 `agent-api` 안에서는 `/data/dump/v2/doc1.json`으로 보이는데, 요청에는 `/usr/src/data/dump/v2/doc1.json`이 적혀 있었기 때문입니다. 이 페이지는 이 두 장면을 차례로 풀어 갑니다.

## 볼륨: 컨테이너 밖에 두는 디렉터리

볼륨은 파드 매니페스트의 두 군데에 적습니다. `spec.volumes`에 "어떤 저장소를 무슨 이름으로"를 적고, 컨테이너의 `volumeMounts`에 "그 이름을 컨테이너 안 어느 경로에"를 적습니다. 경로는 `mountPath`입니다.

```yaml
    spec:
      containers:
        - name: ingest-api
          volumeMounts:
            - {name: dump, mountPath: /usr/src/data/dump}      # 컨테이너 안에서 보이는 경로
      volumes:
        - name: dump
          persistentVolumeClaim: {claimName: dump-storage}     # 실제 저장소는 PVC가 가리키는 곳
```

볼륨 종류는 여러 가지이고 덤프 파일에 대해 고를 만한 것은 둘입니다.

| | <Term>emptyDir</Term> | PVC (`persistentVolumeClaim`) |
| --- | --- | --- |
| 만들어지는 때 | 파드가 노드에 배치될 때 빈 디렉터리로 | PVC를 만들 때(파드와 따로) |
| 컨테이너 재시작 | 남음 | 남음 |
| 파드 삭제·재배포 | 지워짐 | 남음 |
| 함께 쓸 수 있는 범위 | 같은 파드 안의 컨테이너끼리 | 여러 파드(접근 방식이 허락하면) |
| 어울리는 용도 | 임시 파일, 같은 파드의 사이드카와 주고받기 | 남겨야 하는 데이터, 파드 사이 공유 |

`ingest-api`와 `agent-api`는 서로 다른 Deployment의 다른 파드입니다. emptyDir은 한 파드 안에서만 공유되고 파드가 지워지면 데이터도 지워지므로 이 경우에는 답이 아닙니다. 파드 밖에 따로 있는 저장소, 즉 PVC가 필요합니다.

## PV, PVC, StorageClass: 요청서와 실제 디스크

PVC를 쓰면 이름이 비슷한 오브젝트 세 개가 함께 나옵니다. 역할을 나눠 보면 이렇습니다.

- **PVC**: 개발자가 만드는 요청서입니다. 크기, 접근 방식, 어떤 종류의 저장소인지를 적습니다. namespace에 속합니다.
- **<Term>PV</Term>(PersistentVolume)**: 클러스터에 등록된 볼륨 하나입니다. NFS 서버 주소와 경로처럼 실제 저장소가 어디 있는지를 담습니다. 클러스터 전체에 속합니다.
- **<Term>StorageClass</Term>**: PV를 만드는 방법입니다. 어떤 프로그램(provisioner)으로 어떤 저장소를 만들지 적혀 있고 보통 관리자가 미리 만들어 둡니다.

<VolumeClaimBinding />

그림을 위에서 아래로 따라갑니다. 두 파드는 `claimName: dump-storage`라는 PVC 이름만 압니다. PVC는 `storageClassName: nfs`로 클래스를 지목합니다. 조건에 맞는 PV가 없으면 그 클래스의 provisioner가 NFS 서버에 디렉터리를 만들고 그 디렉터리를 가리키는 PV를 새로 등록합니다(동적 프로비저닝). 이어서 PVC와 PV가 1대1로 묶이고(바인딩) PVC 상태가 `Pending`에서 `Bound`로 바뀝니다. 파드가 뜨면 kubelet이 PV가 가리키는 디렉터리를 컨테이너의 `mountPath`에 붙입니다.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: dump-storage, namespace: rag}
spec:
  accessModes: [ReadWriteMany]
  storageClassName: nfs          # 생략하면 클러스터의 기본 StorageClass를 씀
  resources:
    requests: {storage: 10Gi}
```

```bash
$ kubectl -n rag get pvc dump-storage
NAME           STATUS   VOLUME          CAPACITY   ACCESS MODES   STORAGECLASS   AGE
dump-storage   Bound    pvc-3f2a...     10Gi       RWX            nfs            3d
```

`STATUS`가 계속 `Pending`이면 맞는 PV가 없고 만들어 줄 StorageClass도 없다는 뜻입니다. 예를 들어 50Gi짜리 PV만 있는 클러스터에서 100Gi를 요청하면 PVC는 맞는 PV가 생길 때까지 무기한 기다립니다. `kubectl describe pvc dump-storage`의 이벤트에 이유가 나옵니다. 파드는 같은 namespace의 PVC만 쓸 수 있으므로 `rag`의 파드가 다른 namespace의 PVC를 가리킬 수는 없습니다.

## accessModes: 두 파드가 같은 PVC를 쓰려면

PVC의 `accessModes`는 이 볼륨을 몇 곳에서 어떻게 붙일지를 정합니다. 네 가지가 있습니다.

| 모드 | 줄임 | 뜻 |
| --- | --- | --- |
| `ReadWriteOnce` | RWO | **노드 하나**에서 읽고 쓰기. 같은 노드의 파드라면 여럿이 함께 쓸 수 있음 |
| `ReadOnlyMany` | ROX | 여러 노드에서 읽기만 |
| `ReadWriteMany` | RWX | 여러 노드에서 읽고 쓰기 |
| `ReadWriteOncePod` | RWOP | 클러스터 전체에서 **파드 하나**만 읽고 쓰기 (CSI 볼륨만) |

RWO는 헷갈리기 쉽습니다. 이름에 Once가 있어서 파드 하나만 쓴다고 생각하기 쉽지만 단위는 노드입니다. `ingest-api`와 `agent-api`가 우연히 같은 노드에 뜨면 RWO 볼륨도 둘이 함께 씁니다. 그러다 재배포 때 `agent-api`가 다른 노드로 옮겨 가면, 클라우드 블록 디스크 같은 RWO 볼륨은 그 노드에 붙지 못해 파드가 `ContainerCreating`에 머뭅니다(`kubectl describe pod` 이벤트에 `Multi-Attach error` 같은 메시지가 나옵니다). 어제까지 되던 배포가 오늘 안 되는 이유가 이것일 때가 많습니다.

두 파드가 어느 노드에 뜨든 같은 덤프 디렉터리를 읽고 쓰려면 RWX가 필요하고 저장소도 RWX를 지원해야 합니다. 공식 문서의 표에서 NFS, CephFS, AzureFile은 RWX를 지원하고 iSCSI나 노드 로컬 디스크(HostPath)는 지원하지 않습니다. CSI 드라이버는 드라이버마다 다릅니다. 예제는 <Term>NFS</Term> StorageClass로 RWX PVC를 만들었습니다.

두 가지를 덧붙입니다. 접근 방식은 PVC와 PV를 짝지을 때와 어디에 붙일지를 정할 때 쓰이고 붙인 뒤의 쓰기를 막지는 않습니다. ROX로 만들었다고 해서 실제로 읽기 전용이 된다는 보장은 없습니다. 읽기만 해야 하는 쪽은 `volumeMounts`에 `readOnly: true`를 직접 적습니다. 그리고 한 볼륨은 여러 모드를 지원하더라도 한 번에 한 모드로만 붙습니다.

## mountPath와 파일에 적힌 경로

이제 문제점의 두 번째 장면으로 돌아갑니다. PVC 안에서 파일의 위치는 `v2/doc1.json` 하나입니다. 컨테이너 안에서 보이는 경로는 각 파드의 `mountPath` 뒤에 이 위치를 이어 붙인 것입니다.

```text
PVC 안의 위치            v2/doc1.json
ingest-api mountPath    /usr/src/data/dump   →  /usr/src/data/dump/v2/doc1.json  (요청에 적은 경로)
agent-api  mountPath    /data/dump           →  /data/dump/v2/doc1.json          (실제로 보이는 경로)
```

`ingest-api`는 자기 눈에 보이는 절대 경로를 요청에 적었고 `agent-api`는 그 문자열을 자기 파일시스템에서 열었습니다. `/usr/src/data/dump`는 `agent-api` 컨테이너에 없는 경로이니 `FileNotFoundError`가 납니다. 파일도 권한도 멀쩡해서 원인을 찾기 어려운 오류입니다.

고치는 방법은 두 가지이고 함께 써도 됩니다.

1. **두 파드의 `mountPath`를 같게 맞춘다.** 예제는 두 Deployment 모두 `/usr/src/data/dump`에 붙입니다. 경로가 두 서비스 사이의 약속이 되므로, 매니페스트에 주석으로 "agent-api도 같은 PVC를 같은 경로에 붙인다"고 적어 둡니다.
2. **요청에는 볼륨 기준 상대 경로를 보낸다.** `ingest-api`는 `v2/doc1.json`을 보내고 받는 쪽이 자기 마운트 경로를 앞에 붙입니다. 한쪽 `mountPath`가 바뀌어도 깨지지 않습니다.

```python
from pathlib import Path

DUMP_ROOT = Path("/usr/src/data/dump")          # 이 파드의 mountPath
written = DUMP_ROOT / "v2" / "doc1.json"
rel = written.relative_to(DUMP_ROOT)            # PosixPath('v2/doc1.json') → 요청에 이것을 보냄
# agent-api 쪽: Path(os.environ["DUMP_ROOT"]) / rel  → /data/dump/v2/doc1.json
```

어느 쪽이든 `kubectl exec`로 양쪽에서 같은 파일이 보이는지 확인하면 빨리 끝납니다.

```bash
kubectl -n rag exec deploy/ingest-api -- ls -l /usr/src/data/dump/v2/doc1.json
kubectl -n rag exec deploy/agent-api  -- ls -l /usr/src/data/dump/v2/doc1.json
```

## 권한: 누가 이 디렉터리에 쓸 수 있나

경로를 맞추고 나니 이번에는 `ingest-api`가 덤프를 쓰지 못했습니다. 로그에는 `PermissionError: [Errno 13] Permission denied: '/usr/src/data/dump/v2/doc1.json'`이 찍혔습니다.

예제 Deployment는 파드에 <Term>securityContext</Term>를 두어 컨테이너 프로세스를 root가 아닌 사용자로 돌립니다.

```yaml
      securityContext: {runAsUser: 1000, runAsGroup: 1000}   # 프로세스는 uid 1000, gid 1000
```

그런데 `agent-api`는 root(uid 0)로 돌고 있었고 먼저 떠서 `v2` 디렉터리를 만들었습니다. 두 파드에서 확인해 보면 이렇습니다.

```bash
$ kubectl -n rag exec deploy/ingest-api -- id
uid=1000 gid=1000 groups=1000
$ kubectl -n rag exec deploy/ingest-api -- ls -ld /usr/src/data/dump /usr/src/data/dump/v2
drwxrwxrwx 3 root root 4096 Dec 16 09:20 /usr/src/data/dump
drwxr-xr-x 2 root root 4096 Dec 16 09:21 /usr/src/data/dump/v2
```

`ls -ld`의 첫 칸을 세 글자씩 끊어 읽습니다. `drwxr-xr-x`에서 `d`는 디렉터리, 그다음 `rwx`는 소유자(root), `r-x`는 그룹(root), 마지막 `r-x`는 그 밖의 사용자 몫입니다. 숫자로는 7(rwx), 5(r-x), 5(r-x)라서 755입니다. uid 1000은 소유자도 아니고 root 그룹도 아니므로 마지막 `r-x`가 적용됩니다. 읽고 들어갈 수는 있지만 `w`가 없어서 그 안에 파일을 만들 수 없습니다.

고치는 방법은 이렇습니다.

- **두 파드를 같은 uid로 돌린다.** `agent-api`에도 `runAsUser: 1000`을 주면 누가 먼저 디렉터리를 만들든 소유자가 1000입니다. 가장 확실하고 root로 돌지 않으니 보안에도 낫습니다.
- **`fsGroup`으로 그룹을 맞춘다.** 파드의 `securityContext`에 <Term>fsGroup</Term>을 적으면 쿠버네티스가 볼륨을 붙일 때 소유 그룹을 그 GID로 바꾸고 그룹 쓰기 권한을 줍니다. 컨테이너 프로세스도 그 그룹에 들어갑니다. 공식 문서의 예에서 `fsGroup: 2000`을 준 볼륨은 `drwxrwsrwx root 2000`이 되고 그룹 자리의 `s`(setgid) 때문에 안에 새로 만든 파일도 그룹 2000을 물려받습니다.
- **이미 있는 디렉터리는 한 번 고친다.** root로 도는 일회성 파드나 init container에서 `chown -R 1000:1000 /usr/src/data/dump`를 실행합니다.

fsGroup에는 한계가 있습니다. 소유권 변경을 지원하는 볼륨에만 적용되는데, CSI 드라이버는 `fsGroupPolicy` 설정에 따라 아예 적용하지 않거나, 기본값이면 파일시스템 타입이 지정된 RWO 볼륨에만 적용합니다. NFS 같은 RWX 볼륨에서는 fsGroup을 적어도 소유권이 바뀌지 않는 일이 흔합니다. 그리고 기본 동작(`fsGroupChangePolicy: Always`)은 마운트할 때마다 볼륨 안의 파일을 전부 돌며 소유권을 바꾸므로, 덤프가 수십만 개 쌓이면 파드 기동이 느려집니다. `OnRootMismatch`로 두면 최상위 디렉터리가 이미 맞을 때는 건너뜁니다. 그래서 공유 볼륨에서는 fsGroup에 기대기보다 두 파드의 uid를 맞추는 쪽을 먼저 택합니다.

## 파드를 지워도 PVC와 데이터는 남는다

PVC는 파드와 따로 사는 오브젝트입니다. `kubectl delete pod`나 재배포로 파드가 몇 번 바뀌어도 PVC와 그 안의 덤프 파일은 그대로입니다. 새 파드가 같은 `claimName`을 적으면 같은 파일이 다시 보입니다.

PVC를 지우면 이야기가 달라집니다. 묶여 있던 PV가 어떻게 될지는 PV의 <Term>reclaimPolicy</Term>가 정합니다.

| reclaimPolicy | PVC를 지우면 | 데이터 |
| --- | --- | --- |
| `Delete` | PV 오브젝트와 실제 저장소(디스크, NFS 디렉터리)를 함께 지움 | 사라짐 |
| `Retain` | PV는 `Released` 상태로 남고 다른 PVC에 다시 묶이지 않음 | 남음. 관리자가 직접 정리하거나 새 PV로 다시 등록 |

동적으로 만들어진 PV는 StorageClass의 reclaimPolicy를 물려받고 StorageClass에 적지 않았으면 기본값은 `Delete`입니다. 즉 대부분의 클러스터에서 `kubectl delete pvc dump-storage` 한 줄은 덤프 전체를 지우는 명령입니다. 지우기 전에 `kubectl get pv`의 `RECLAIM POLICY` 칸을 확인하고 남겨야 하는 데이터라면 PV를 `Retain`으로 바꿔 둡니다.

```bash
$ kubectl get pv pvc-3f2a...
NAME          CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM              STORAGECLASS
pvc-3f2a...   10Gi       RWX            Delete           Bound    rag/dump-storage   nfs
$ kubectl patch pv pvc-3f2a... -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'
```

파드가 쓰고 있는 PVC를 지우면 바로 사라지지 않고 `Terminating`에 머뭅니다. 그 PVC를 쓰는 파드가 모두 없어질 때까지 삭제를 미루는 보호 장치(Storage Object in Use Protection)입니다. 지운 줄 알았는데 남아 있다면 이것 때문입니다.

## hostPath는 쓰지 않는다

<Term>hostPath</Term>는 노드 서버의 디렉터리를 그대로 파드에 붙이는 볼륨입니다. 설정이 쉬워서 시험 삼아 쓰기 쉽지만 공식 문서는 피할 수 있으면 피하라고 경고합니다. 노드의 파일시스템에 접근하면 kubelet 자격 증명이나 컨테이너 런타임 소켓에 접근해 컨테이너 밖으로 빠져나가는 길이 될 수 있습니다. 같은 매니페스트라도 파드가 어느 노드에 뜨느냐에 따라 보이는 파일이 달라서 `agent-api`가 다른 노드에 뜨면 덤프가 없는 디렉터리를 보게 됩니다. 노드 디스크 사용량도 파드의 임시 저장소로 집계되지 않아 따로 지켜봐야 합니다. 파드 사이에 공유할 데이터는 PVC로 둡니다.

## 정리

1. 컨테이너 파일시스템은 그 컨테이너만의 것이고 다시 뜨면 비워짐
   - 남겨야 하거나 다른 파드와 나눌 파일은 볼륨에 씀. emptyDir은 같은 파드 안, PVC는 파드 밖에 따로 삶
2. PVC는 요청서, PV는 실제 볼륨, StorageClass는 만드는 방법
   - 파드는 PVC 이름만 앎. PVC와 PV는 1대1로 묶이고 `Bound`가 되어야 씀. 파드와 PVC는 같은 namespace
3. 두 파드가 같은 PVC를 쓰려면 접근 방식을 봄
   - RWO의 단위는 노드라 다른 노드의 파드는 붙지 못함. 노드와 상관없이 공유하려면 RWX와 이를 지원하는 저장소(NFS 등)
4. 파일 경로는 각 파드의 mountPath에 달림
   - 두 파드의 mountPath를 같게 맞추거나, 요청에는 볼륨 기준 상대 경로를 보냄
5. 권한은 프로세스의 uid와 디렉터리 소유자로 정해짐
   - `id`와 `ls -ld`로 확인. 두 파드의 uid를 맞추는 것이 먼저이고 fsGroup은 볼륨 종류에 따라 적용되지 않을 수 있음
6. 파드를 지워도 데이터는 남지만 PVC를 지우면 reclaimPolicy를 따름
   - 동적 PV의 기본값은 Delete. 남길 데이터는 Retain으로. hostPath는 쓰지 않음

## 퀴즈

<Quiz items={[
  {ask: 'ingest-api는 /usr/src/data/dump에, agent-api는 같은 PVC를 /mnt/dump에 붙였습니다. ingest-api가 /usr/src/data/dump/v2/a.json을 쓰고 이 경로를 agent-api에 보냈습니다. agent-api 안에서 이 파일의 실제 경로는 무엇입니까?', opts: ['/usr/src/data/dump/v2/a.json', '/mnt/dump/v2/a.json', '/mnt/dump/usr/src/data/dump/v2/a.json'], ans: 1, why: 'PVC 안에서 파일의 위치는 v2/a.json입니다. agent-api에서는 자기 mountPath /mnt/dump 뒤에 이것을 붙인 /mnt/dump/v2/a.json으로 보입니다. 받은 절대 경로 /usr/src/data/dump/...를 그대로 열면 FileNotFoundError가 납니다.'},
  {ask: 'dump-storage를 ReadWriteOnce 블록 디스크로 만들었습니다. 지금까지는 두 파드가 같은 노드에 떠서 잘 됐는데, 재배포 뒤 agent-api가 다른 노드에 떴습니다. 어떻게 됩니까?', opts: ['아무 문제 없다. RWO는 파드 하나 제한이 아니다', 'agent-api가 볼륨을 붙이지 못해 ContainerCreating에 머문다', 'ingest-api가 자동으로 agent-api의 노드로 옮겨 간다'], ans: 1, why: 'RWO는 노드 하나에서만 읽고 쓰기로 붙일 수 있다는 뜻입니다. 같은 노드의 파드끼리는 함께 쓸 수 있지만 다른 노드에서는 붙지 않습니다. 쿠버네티스가 파드를 알아서 같은 노드로 모아 주지도 않습니다. 노드와 상관없이 공유하려면 NFS처럼 RWX를 지원하는 저장소로 PVC를 만듭니다.'},
  {ask: 'ls -ld 결과가 drwxr-xr-x 2 root root 인 디렉터리가 있습니다. runAsUser 1000, runAsGroup 1000으로 도는 ingest-api가 이 안에 파일을 만들 수 있습니까?', opts: ['만들 수 있다. 마지막 세 글자에 r과 x가 있다', '만들 수 없다. 그 밖의 사용자 몫인 r-x에 w가 없다', '만들 수 있다. 볼륨 안에서는 권한 검사를 하지 않는다'], ans: 1, why: 'uid 1000은 소유자 root도, 그룹 root도 아니므로 마지막 r-x가 적용됩니다. 디렉터리에 파일을 만들려면 w가 필요합니다. 디렉터리를 만든 쪽(root로 도는 파드)도 uid 1000으로 돌리거나, 이미 있는 디렉터리의 소유자를 chown으로 바꿉니다.'},
]} />

## 영상으로 보기

- [Kubernetes Volumes explained | Persistent Volume, Persistent Volume Claim & Storage Class](https://www.youtube.com/watch?v=0swOh5C3OVM): TechWorld with Nana, 약 21분, 영어

<details>
<summary>더 깊이: 정적 프로비저닝, 볼륨 확장, subPath와 권한, 참고한 공식 문서</summary>

**정적 프로비저닝.** StorageClass 없이 관리자가 PV를 먼저 만들어 두고 PVC가 거기에 묶이게 할 수도 있습니다. 이미 있는 NFS 디렉터리를 그대로 쓰고 싶을 때 이 방식을 씁니다. PVC에 `storageClassName: ""`를 명시하면 기본 StorageClass로 동적 프로비저닝이 일어나지 않고, 클래스가 없는 PV에만 묶입니다. 빈 문자열을 적지 않고 필드를 생략하면 기본 StorageClass가 붙는다는 점이 다릅니다. 이때 PV의 reclaimPolicy는 PV에 직접 적은 값을 따릅니다.

**바인딩 규칙.** 컨트롤 플레인은 요청 크기와 접근 방식을 만족하는 PV를 찾아 묶고, 요청보다 큰 PV가 묶일 수도 있습니다. 한 번 묶이면 다른 PVC가 그 PV를 가져갈 수 없습니다. `Retain` PV를 다시 쓰려면 PV의 `claimRef`를 지워야 새 PVC가 묶입니다.

**볼륨 확장.** StorageClass에 `allowVolumeExpansion: true`가 있으면 PVC의 `resources.requests.storage`를 늘려 볼륨을 키울 수 있습니다. 줄이는 것은 지원하지 않습니다.

**subPath와 권한.** 볼륨의 하위 디렉터리만 붙이는 `subPath`는 PVC에도 쓸 수 있고, `subPathExpr`은 `$(POD_NAME)` 같은 환경변수로 하위 경로를 만듭니다. 파드마다 디렉터리를 나눌 때 쓰입니다. 권한은 하위 디렉터리마다 따로 붙으므로, 다른 파드가 root로 먼저 만든 하위 디렉터리라면 본문의 `ls -ld` 확인을 그 경로에 대해서도 합니다.

**fsGroup을 CSI 드라이버에 맡기기.** 일부 드라이버는 kubelet이 재귀적으로 소유권을 바꾸는 대신 마운트 옵션으로 fsGroup을 적용합니다(CSIDriver의 위임 기능, 1.26 GA). 이 경우 `fsGroupChangePolicy`는 효과가 없습니다. 쓰는 스토리지의 드라이버 문서에서 `fsGroupPolicy`가 무엇인지 확인합니다.

참고한 공식 문서

- 볼륨 개념: https://kubernetes.io/docs/concepts/storage/volumes/
- 볼륨 종류(emptyDir, hostPath, nfs 등): https://kubernetes.io/docs/reference/storage/volume-types/
- PersistentVolume, 접근 방식, reclaimPolicy, 보호 장치: https://kubernetes.io/docs/concepts/storage/persistent-volumes/
- StorageClass와 기본 StorageClass: https://kubernetes.io/docs/concepts/storage/storage-classes/
- 파드 securityContext, fsGroup, fsGroupChangePolicy: https://kubernetes.io/docs/tasks/configure-pod-container/security-context/
- Pod API의 PodSecurityContext와 VolumeMount: https://kubernetes.io/docs/reference/kubernetes-api/workload-resources/pod-v1/
- PV reclaimPolicy 바꾸기: https://kubernetes.io/docs/tasks/administer-cluster/change-pv-reclaim-policy/
- CSI 드라이버의 fsGroup 지원(Kubernetes CSI 문서): https://kubernetes-csi.github.io/docs/support-fsgroup.html

</details>
