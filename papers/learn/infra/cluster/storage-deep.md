---
title: 스토리지 심화 (StorageClass, CSI)
sidebar_position: 9
sidebar_custom_props:
  short: 스토리지 심화
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import StorageDeepZoneConflict from '@site/src/components/viz/infra/cluster/StorageDeepZoneConflict';
import StorageDeepCsiFlow from '@site/src/components/viz/infra/cluster/StorageDeepCsiFlow';
import Term from '@site/src/components/Term';

[볼륨과 PVC](../kubernetes/volume-pvc.md)에서는 PVC라는 요청서를 내면 저장소가 붙는다는 데까지 봤습니다. 이 페이지는 그 요청서 뒤에서 일어나는 일을 다룹니다. PV를 누가 언제 만드는지, 어느 노드 근처에 만드는지, 다 쓴 디스크를 어떻게 늘리고 되돌리고 다시 쓰는지입니다. CKA 시험의 Storage 영역(비중 10%)이 묻는 내용이기도 합니다. 2026년 12월, 쿠버네티스 1.37 기준으로 정리했습니다.

이 페이지도 namespace `rag`의 시스템을 따라갑니다. `ingest-api`(포트 18083)와 `agent-api`(포트 18081)는 NFS 위의 공유 PVC `dump-storage`로 덤프 파일을 주고받습니다. 여기에 색인 결과를 담는 벡터 DB `vector-db`(StatefulSet)를 새로 올립니다. 벡터 DB는 파드마다 빠른 디스크를 따로 가져야 해서 NFS 대신 클라우드 블록 디스크나 노드의 로컬 SSD를 씁니다. 이런 상황에서 쓰입니다.

- **디스크가 엉뚱한 곳에 생김**: PVC는 `Bound`인데 파드가 `Pending`이고 이벤트에 `volume node affinity conflict`가 나옵니다.
- **디스크가 모자람**: `vector-db`의 20Gi가 다 차서 늘려야 합니다.
- **되돌릴 지점이 필요함**: 밤마다 도는 재색인 CronJob `reindex`가 색인을 망가뜨리기 전에 디스크를 떠 두고 싶습니다.
- **지운 PVC의 데이터를 살림**: `Retain`으로 남긴 PV를 새 PVC에 다시 붙여야 합니다.

## 문제점

`vector-db`를 처음 올린 클러스터는 클라우드의 두 <Term>가용 영역</Term> a와 b에 노드가 두 대씩 있었습니다. 관리자가 만들어 둔 StorageClass `fast-ssd`로 PVC `vector-data`를 먼저 만들었더니 바로 `Bound`가 됐습니다. 그런데 이 PVC를 붙인 `vector-db` 파드는 계속 `Pending`이었습니다.

<StorageDeepZoneConflict />

```bash
$ kubectl -n rag describe pod vector-db-0
Events:
  Warning  FailedScheduling  default-scheduler  0/4 nodes are available:
    2 Insufficient memory, 2 node(s) had volume node affinity conflict.
```

그림 왼쪽이 이 장면입니다. 클라우드 블록 디스크는 만들어진 영역 안의 VM에만 붙습니다. PVC를 만든 순간 provisioner가 디스크를 영역 a에 만들었고 PV에는 "영역 a의 노드에서만 쓸 수 있다"는 조건(node affinity)이 붙었습니다. 그런데 `vector-db`는 메모리를 8Gi 요청하고 영역 a의 두 노드에는 남은 메모리가 2Gi씩뿐입니다. 메모리가 넉넉한 영역 b의 노드는 디스크 조건에 걸립니다. 네 노드 모두 탈락이라 파드는 어디에도 뜨지 못합니다.

디스크를 만들 때 "이 디스크를 쓸 파드가 어느 노드에 뜰지"를 몰랐다는 게 원인입니다. 그림 오른쪽처럼 파드의 자리를 먼저 정하고 그 영역에 디스크를 만들면 풀립니다. 이 순서를 정하는 것이 StorageClass의 `volumeBindingMode`이고 그 일을 실제로 하는 프로그램이 CSI 드라이버입니다. 아래에서 차례로 봅니다.

## 정적 프로비저닝과 동적 프로비저닝

PV가 생기는 길은 둘입니다.

<Term>정적 프로비저닝</Term>은 관리자가 PV를 미리 만들어 두는 방식입니다. 이미 있는 NFS 디렉터리를 그대로 쓰고 싶을 때 쓰입니다. PVC는 조건(크기, 접근 방식, 클래스 이름)이 맞는 PV를 찾아 묶입니다.

```yaml
apiVersion: v1
kind: PersistentVolume
metadata: {name: dump-nfs-pv}            # PV는 namespace가 없음
spec:
  capacity: {storage: 10Gi}
  accessModes: [ReadWriteMany]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: ""                   # 클래스 없는 PV
  nfs: {server: 10.0.0.5, path: /export/dump}
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: dump-storage, namespace: rag}
spec:
  accessModes: [ReadWriteMany]
  storageClassName: ""                   # 빈 문자열을 꼭 적는다. 생략하면 기본 StorageClass가 붙음
  volumeName: dump-nfs-pv                # 특정 PV를 지목(선택)
  resources: {requests: {storage: 10Gi}}
```

<Term>동적 프로비저닝</Term>은 PVC가 들어오면 StorageClass에 적힌 provisioner가 저장소를 새로 만들고 PV도 등록하는 방식입니다. 팀 열 곳이 PVC를 세 개씩 쓴다면 정적 방식에서는 관리자가 PV 30개를 크기별로 미리 만들어야 합니다. 동적 방식에서는 StorageClass 하나면 됩니다. 요청보다 큰 PV가 묶여 공간이 남는 일도 없습니다. 정적 방식에서는 20Gi를 요청한 PVC가 50Gi짜리 PV에 묶일 수 있고 남는 30Gi는 다른 PVC가 쓰지 못합니다.

| | 정적 | 동적 |
| --- | --- | --- |
| PV를 만드는 쪽 | 관리자(`kubectl apply`) | StorageClass의 provisioner |
| PVC의 `storageClassName` | `""` 또는 PV와 같은 이름 | 클래스 이름(생략하면 기본 클래스) |
| 크기 | PV 크기 그대로(요청보다 클 수 있음) | 요청한 크기대로 |
| 쓰이는 곳 | 이미 있는 NFS 경로, 로컬 디스크, 시험의 hostPath PV 문제 | 클라우드 디스크, Ceph, NFS provisioner |

PVC의 `storageClassName`에서 실수가 가장 많이 나옵니다. 필드를 아예 빼면 기본 StorageClass가 채워지고 클래스 없는 정적 PV와는 묶이지 않습니다. 정적 PV에 묶으려면 `""`를 직접 적습니다. 기본 클래스는 `kubectl get sc` 결과에서 이름 뒤에 `(default)`가 붙은 것입니다.

## CSI: 디스크를 만들고 붙이는 프로그램

예전에는 클라우드 디스크를 다루는 코드가 쿠버네티스 안에 들어 있었습니다(in-tree 플러그인). 저장소 회사가 기능을 하나 고치려 해도 쿠버네티스 릴리스를 기다려야 했습니다. 그래서 저장소 쪽 코드를 쿠버네티스 밖으로 빼고 둘 사이의 약속만 정한 것이 <Term>CSI</Term>(Container Storage Interface)입니다. 2026년 12월 기준으로 AWS EBS 같은 in-tree 드라이버는 대부분 제거됐고 공식 문서도 새 저장소는 CSI를 쓰라고 권합니다. 스냅샷과 확장 같은 기능도 CSI 드라이버에서만 됩니다.

CSI 드라이버는 보통 두 덩어리로 설치됩니다.

- **controller 플러그인**: Deployment(또는 StatefulSet)로 한두 개 뜹니다. 저장소 API를 불러 디스크를 만들고 지우고, 어느 VM에 붙일지 정하고, 크기를 늘리고, 스냅샷을 뜹니다. 쿠버네티스 쪽 일은 옆에 붙은 사이드카 컨테이너가 맡습니다. PVC를 보고 디스크 생성을 부르는 `external-provisioner`, 붙이기를 맡는 `external-attacher`, 확장의 `external-resizer`, 스냅샷의 `csi-snapshotter`입니다.
- **node 플러그인**: DaemonSet으로 모든 노드에 하나씩 뜹니다. 그 노드에 붙은 디스크를 포맷하고 파드 디렉터리에 마운트합니다. kubelet은 노드의 유닉스 소켓(`/var/lib/kubelet/plugins/<드라이버 이름>/`)으로 이 플러그인을 부르고 사이드카 `node-driver-registrar`가 드라이버를 kubelet에 등록합니다.

`vector-db-0`의 디스크가 붙기까지를 따라가 봅니다. 그림의 번호와 같습니다.

<StorageDeepCsiFlow />

1. `vector-db` StatefulSet이 PVC `data-vector-db-0`을 만듭니다.
2. controller 플러그인의 `external-provisioner`가 이 PVC를 보고 드라이버에 디스크 생성(`CreateVolume`)을 요청합니다. 디스크가 생기면 PV를 등록하고 PVC와 묶습니다.
3. 스케줄러가 파드를 노드 `b1`에 배정합니다. 컨트롤 플레인이 "이 PV를 `b1`에 붙여라"는 <Term>VolumeAttachment</Term> 오브젝트를 만듭니다.
4. `external-attacher`가 이것을 보고 클라우드 API로 디스크를 `b1` VM에 붙입니다(`ControllerPublishVolume`).
5. `b1`의 kubelet이 node 플러그인을 불러 디스크를 포맷하고 파드 디렉터리에 마운트합니다(`NodeStageVolume`, `NodePublishVolume`). 그다음 컨테이너가 뜹니다.

어느 단계에서 멈췄는지 보는 명령은 이렇습니다.

```bash
kubectl get csidrivers                          # 설치된 드라이버와 attachRequired 여부
kubectl -n rag describe pvc data-vector-db-0    # 2단계: provisioning 이벤트
kubectl get volumeattachment                    # 3~4단계: ATTACHED 칸이 true인지
kubectl -n rag describe pod vector-db-0         # 5단계: FailedMount, FailedAttachVolume 이벤트
kubectl -n kube-system logs deploy/ebs-csi-controller -c csi-provisioner   # 드라이버 쪽 로그(이름은 드라이버마다 다름)
```

NFS 드라이버처럼 "VM에 붙이기"라는 단계가 없는 저장소도 있습니다. 이런 드라이버는 CSIDriver 오브젝트에 `attachRequired: false`를 적어 두고 3~4단계를 건너뜁니다.

## StorageClass: 파라미터와 volumeBindingMode

`vector-db`용 StorageClass를 다시 만들면 이렇습니다. AWS EBS CSI 드라이버를 예로 들었습니다.

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata: {name: fast-ssd}
provisioner: ebs.csi.aws.com            # 이 클래스로 디스크를 만들 CSI 드라이버
parameters:                             # 드라이버에 그대로 전달. 키는 드라이버 문서를 따름
  type: gp3
  csi.storage.k8s.io/fstype: ext4
reclaimPolicy: Retain                   # 생략하면 Delete
allowVolumeExpansion: true              # PVC 크기를 늘릴 수 있게 함
volumeBindingMode: WaitForFirstConsumer # 생략하면 Immediate
```

`parameters`는 쿠버네티스가 해석하지 않고 provisioner에 넘기는 값입니다. EBS라면 디스크 종류, NFS provisioner라면 서버 주소와 경로를 적습니다. 키 이름이 틀려도 StorageClass는 만들어지고 PVC를 만들 때 provisioner가 거절하면서 PVC 이벤트에 오류가 남습니다. `mountOptions`(예: NFS의 `nfsvers=4.1`)도 검증 없이 PV에 복사되므로 틀린 값은 마운트할 때 실패합니다. StorageClass는 만든 뒤 `parameters`나 `provisioner`를 고칠 수 없어서 지우고 다시 만들어야 합니다.

<Term>volumeBindingMode</Term>는 디스크를 언제 만들지 정합니다.

| 값 | 디스크를 만드는 때 | 어울리는 저장소 |
| --- | --- | --- |
| `Immediate`(기본값) | PVC가 생기는 즉시 | NFS, Ceph처럼 어느 노드에서나 붙는 저장소 |
| `WaitForFirstConsumer` | 그 PVC를 쓰는 파드가 노드에 배정된 뒤 | 영역별 블록 디스크, 로컬 디스크 |

문제점의 그림으로 돌아가 숫자를 따라갑니다. 노드는 `a1`, `a2`(남은 메모리 2Gi씩)와 `b1`, `b2`(12Gi씩)이고 `vector-db`는 8Gi를 요청합니다.

- **Immediate**: PVC가 생기는 순간 provisioner가 영역을 정합니다. 파드 사정을 모르니 a와 b 중 아무 데나 고르고 a를 고르면 파드가 뜰 노드가 하나도 남지 않습니다. 영역이 둘이면 두 번에 한 번꼴로 이 사고가 납니다.
- **WaitForFirstConsumer**: PVC는 `Pending`으로 기다립니다. 파드가 생기면 스케줄러가 메모리 조건으로 `a1`, `a2`를 걸러 내고 `b1`을 고른 뒤 그 결과를 PVC에 적습니다(`volume.kubernetes.io/selected-node` annotation). provisioner는 이것을 보고 영역 b에 디스크를 만듭니다.

<Term>WaitForFirstConsumer</Term> 클래스의 PVC는 파드가 생기기 전까지 `Pending`이 정상입니다. 이벤트에도 `waiting for first consumer to be created before binding`이라고 나옵니다. 고장으로 보고 PVC를 지웠다 만들기를 반복하지 않도록 합니다. 공식 문서가 적어 둔 함정이 하나 더 있습니다. 이 모드에서 파드에 `nodeName`을 직접 적으면 스케줄러를 거치지 않기 때문에 PVC가 계속 `Pending`에 머뭅니다. 노드를 고정하려면 `nodeSelector`에 `kubernetes.io/hostname`을 씁니다.

드물게 디스크를 만들 영역 자체를 제한하고 싶으면 StorageClass의 `allowedTopologies`에 영역 목록을 적습니다. 대부분은 WaitForFirstConsumer만으로 충분합니다.

## 볼륨 확장

`vector-db`의 20Gi가 거의 찼습니다. StorageClass에 `allowVolumeExpansion: true`가 있으면 PVC의 요청 크기만 고치면 됩니다. 새 PV가 생기는 게 아니라 붙어 있는 디스크가 커집니다. 쓰던 중인 볼륨을 늘리는 온라인 확장은 쿠버네티스 1.24에서 GA가 됐습니다.

```bash
kubectl -n rag patch pvc data-vector-db-0 \
  -p '{"spec":{"resources":{"requests":{"storage":"40Gi"}}}}'
kubectl -n rag get pvc data-vector-db-0 -o jsonpath='{.status.capacity.storage}'   # 20Gi → 40Gi로 바뀌면 끝
```

안에서는 두 단계가 진행됩니다. controller 쪽 `external-resizer`가 저장소 API로 디스크를 40Gi로 키우고, 그다음 파드가 떠 있는 노드의 kubelet이 파일시스템을 넓힙니다. 파일시스템 단계를 기다리는 동안 PVC의 conditions에 `FileSystemResizePending`이 보이기도 합니다. 드라이버가 온라인 확장을 지원하지 않으면 파드를 다시 띄워야 이 단계가 끝납니다. 파일시스템을 넓힐 수 있는 것은 XFS, ext3, ext4입니다.

지켜야 할 규칙이 몇 가지 있습니다.

- **줄일 수는 없습니다.** 40Gi를 30Gi로 바꾸면 거절됩니다.
- **PV의 크기를 직접 고치지 않습니다.** 공식 문서는 PV의 용량을 직접 바꾸면 자동 확장이 막힐 수 있다고 경고합니다. 항상 PVC를 고칩니다.
- **너무 크게 요청해 실패했다면 더 작은 값으로 다시 요청합니다.** 저장소에 남은 공간이 15Gi뿐인데 20Gi에서 100Gi로 늘리려다 실패했다면, 컨트롤러는 그대로 두면 계속 재시도합니다. 이때 요청을 35Gi로 낮춰 다시 내면 됩니다. 새 값은 현재 크기(`.status.capacity`, 여기서는 20Gi)보다 커야 합니다. 이 복구 방법은 1.34에서 GA가 됐습니다.

## VolumeSnapshot: 디스크를 떠 두고 되돌리기

CronJob `reindex`는 밤마다 벡터 색인을 새로 씁니다. 중간에 잘못되면 망가진 색인만 남으니 돌기 전에 디스크의 그 시점 상태를 떠 둡니다. 그 상태를 가리키는 오브젝트가 <Term>VolumeSnapshot</Term>입니다.

스냅샷은 PV·PVC와 짝이 같습니다. 사용자가 만드는 요청서가 VolumeSnapshot이고, 실제 저장소의 스냅샷을 가리키는 것이 VolumeSnapshotContent(PV에 해당), 만드는 방법이 VolumeSnapshotClass(StorageClass에 해당)입니다. 세 가지 모두 쿠버네티스 기본 API가 아니라 CRD입니다. CRD와 스냅샷 컨트롤러는 배포판(클러스터 설치 도구나 매니지드 서비스)이 깔아야 하고 CSI 드라이버만 지원합니다. `kubectl get crd | grep snapshot`이 비어 있으면 이 기능을 쓸 수 없는 클러스터입니다.

```yaml
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshotClass
metadata:
  name: fast-ssd-snap
  annotations: {snapshot.storage.kubernetes.io/is-default-class: "true"}   # 드라이버마다 기본 하나
driver: ebs.csi.aws.com
deletionPolicy: Retain          # VolumeSnapshot을 지워도 실제 스냅샷은 남김(Delete면 함께 지움)
---
apiVersion: snapshot.storage.k8s.io/v1
kind: VolumeSnapshot
metadata: {name: vector-data-20261216, namespace: rag}
spec:
  volumeSnapshotClassName: fast-ssd-snap
  source: {persistentVolumeClaimName: data-vector-db-0}
```

`kubectl -n rag get volumesnapshot`의 `READYTOUSE`가 `true`가 되면 다 뜬 것입니다. 되돌릴 때는 기존 PVC를 덮어쓰지 않고 스냅샷을 `dataSource`로 하는 새 PVC를 만들어 파드를 그쪽으로 옮깁니다.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata: {name: vector-data-restore, namespace: rag}
spec:
  storageClassName: fast-ssd
  dataSource:
    name: vector-data-20261216
    kind: VolumeSnapshot
    apiGroup: snapshot.storage.k8s.io
  accessModes: [ReadWriteOnce]
  resources: {requests: {storage: 40Gi}}     # 스냅샷 원본 크기 이상
```

스냅샷은 대개 원본과 같은 저장소 시스템 안에 남습니다. 저장소 계정이나 리전이 통째로 사라지는 사고까지 대비하려면 바깥으로 복사하는 백업이 따로 있어야 합니다. → [Velero 백업](../ecosystem/velero.md)

## 볼륨 모드: Filesystem과 Block

PV와 PVC의 `volumeMode`는 디스크를 파일시스템으로 붙일지, 포맷하지 않은 장치 그대로 줄지 정합니다. 기본값은 `Filesystem`이고 빈 블록 디스크라면 쿠버네티스가 파일시스템을 만들어 디렉터리로 마운트합니다. 지금까지의 예는 모두 이 모드입니다.

<Term>블록 볼륨</Term>(`volumeMode: Block`)은 파일시스템 없이 장치 파일로 파드에 들어갑니다. 저장 엔진이 디스크를 직접 다루는 일부 데이터베이스가 씁니다. 컨테이너 쪽 필드 이름이 바뀐다는 점이 시험에 나옵니다.

```yaml
spec:
  containers:
    - name: vector-db
      volumeDevices:                       # volumeMounts가 아님
        - {name: data, devicePath: /dev/xvda}   # mountPath가 아니라 devicePath
  volumes:
    - name: data
      persistentVolumeClaim: {claimName: vector-raw}   # 이 PVC는 volumeMode: Block
```

PV와 PVC의 모드가 다르면 묶이지 않습니다. 한쪽만 `Block`이면 PVC는 `Pending`에 머뭅니다.

## PV 상태와 Released PV 다시 쓰기

`kubectl get pv`의 `STATUS` 칸에는 네 가지 상태(phase)가 나옵니다.

```text
Available ──PVC와 묶임──▶ Bound ──PVC 삭제──▶ Released ──(reclaimPolicy)──▶ Delete면 PV째 사라짐
    ▲                                            │                           Retain이면 Released로 남음
    └──────── 관리자가 claimRef를 지움 ◀─────────┘                           자동 정리 실패면 Failed
```

- **Available**: 아직 어느 PVC와도 묶이지 않은 PV
- **Bound**: PVC와 묶인 PV
- **Released**: 묶였던 PVC가 지워졌지만 아직 회수되지 않은 PV
- **Failed**: 자동 회수가 실패한 PV

`Released`가 헷갈립니다. `Retain` 정책의 PV는 PVC를 지워도 데이터와 함께 남지만 같은 이름의 PVC를 다시 만들어도 묶이지 않습니다. PV의 `spec.claimRef`가 지워진 옛 PVC(이름과 고유 ID)를 계속 가리키고 있어서입니다. 이전 사용자의 데이터가 남은 볼륨이 다른 PVC에 실수로 넘어가지 않게 하는 장치입니다.

`dump-storage`를 실수로 지웠다가 되살리는 순서는 이렇습니다.

```bash
$ kubectl get pv dump-nfs-pv
NAME          CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS     CLAIM              STORAGECLASS
dump-nfs-pv   10Gi       RWX            Retain           Released   rag/dump-storage
# 1. 옛 PVC 기록을 지운다 → Available
$ kubectl patch pv dump-nfs-pv --type json -p '[{"op":"remove","path":"/spec/claimRef"}]'
# 2. 새 PVC에 volumeName: dump-nfs-pv, storageClassName: "" 를 적어 다시 만든다 → Bound
```

claimRef를 지우는 순간 그 PV는 조건만 맞으면 어느 PVC에나 묶일 수 있습니다. 특정 PVC에만 주려면 claimRef를 지우는 대신 새 PVC의 이름과 namespace로 바꿔 적어 예약합니다. 동적 프로비저닝으로 만든 PV라도 `Retain`이면 같은 방법이 통합니다.

## 로컬 PV

<Term>로컬 PV</Term>는 노드에 꽂힌 디스크나 파티션을 PV로 등록한 것입니다. 네트워크를 거치지 않아 빠르므로 `vector-db`처럼 디스크 지연에 민감하고 데이터 복제를 애플리케이션이 직접 하는 경우에 쓰입니다.

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata: {name: local-nvme}
provisioner: kubernetes.io/no-provisioner      # 동적 프로비저닝 없음
volumeBindingMode: WaitForFirstConsumer
---
apiVersion: v1
kind: PersistentVolume
metadata: {name: local-nvme-b1}
spec:
  capacity: {storage: 100Gi}
  accessModes: [ReadWriteOnce]
  persistentVolumeReclaimPolicy: Retain
  storageClassName: local-nvme
  local: {path: /mnt/disks/nvme0}
  nodeAffinity:                                # 로컬 PV에는 필수
    required:
      nodeSelectorTerms:
        - matchExpressions:
            - {key: kubernetes.io/hostname, operator: In, values: [b1]}
```

[hostPath](../kubernetes/volume-pvc.md)와 비슷해 보이지만 다릅니다. hostPath는 파드가 우연히 뜬 노드의 디렉터리를 붙이고 스케줄러는 그 사실을 모릅니다. 로컬 PV는 `nodeAffinity`가 PV에 적혀 있어서 스케줄러가 이 PVC를 쓰는 파드를 반드시 `b1`에 보냅니다. 그래서 로컬 PV에는 `nodeAffinity`가 필수이고 StorageClass는 WaitForFirstConsumer로 둡니다. 그래야 파드의 다른 조건(메모리, affinity)까지 보고 PV를 고릅니다.

대신 노드에 묶인 만큼 노드가 죽으면 그 데이터도 못 씁니다. `b1`이 고장 나면 `vector-db-0`은 다른 노드로 옮겨 가지 못하고 `Pending`이 됩니다. 쿠버네티스가 로컬 PV를 동적으로 만들어 주지도 않으니 디스크마다 PV를 직접 만들거나 local static provisioner 같은 도구를 씁니다. 지울 때도 디스크 정리를 사람이 해야 합니다.

## 시험에서는

CKA 커리큘럼(v1.37)의 Storage 영역은 10%이고 세 항목입니다. StorageClass와 동적 프로비저닝, 볼륨 종류·접근 방식·reclaimPolicy, PV와 PVC 관리입니다. CKAD는 "영구 볼륨과 임시 볼륨 쓰기"가 Application Design and Build 영역에 들어 있습니다. VolumeSnapshot과 CSI 내부 구조는 커리큘럼에 따로 적혀 있지 않지만 CKA의 "확장 인터페이스(CNI, CSI, CRI) 이해" 항목과 이어집니다.

PV, PVC, StorageClass는 `kubectl create`로 만드는 명령형 명령이 없습니다. 공식 문서의 YAML을 복사해 고치는 게 가장 빠르고 필드 이름이 기억나지 않으면 `kubectl explain`을 씁니다.

```bash
kubectl explain pv.spec.local                     # 로컬 PV 필드
kubectl explain pvc.spec --recursive | less        # PVC의 모든 필드
kubectl get pv,pvc -A                              # 한 번에 보기. PVC는 namespace를 꼭 확인
kubectl patch storageclass fast-ssd \
  -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'
kubectl patch pv dump-nfs-pv -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'
```

시험에서 자주 틀리는 지점입니다.

- **`storageClassName` 불일치**: 문제에서 주어진 PV에 클래스 이름이 있는데 PVC에 빠뜨리면 기본 클래스가 채워져 엉뚱한 새 PV가 생기거나 `Pending`이 됩니다. PV와 PVC의 클래스 이름, 접근 방식, 크기를 나란히 놓고 비교합니다.
- **크기 단위**: `Gi`(2의 거듭제곱)와 `G`(10의 거듭제곱)는 다릅니다. 문제의 단위를 그대로 씁니다.
- **WaitForFirstConsumer의 Pending**: 파드를 아직 안 만들었으면 PVC가 `Pending`인 게 맞습니다. 파드를 만든 뒤 다시 확인합니다.
- **확장 문제**: StorageClass의 `allowVolumeExpansion`부터 봅니다. 없으면 PVC 패치가 거절됩니다.
- **블록 볼륨**: `volumeDevices`와 `devicePath`를 씁니다.

## 정리

1. PV는 관리자가 미리 만들거나(정적) StorageClass의 provisioner가 PVC를 보고 만듦(동적)
   - 정적 PV에 묶으려면 PVC에 `storageClassName: ""`를 적음. 생략하면 기본 클래스가 붙음
2. CSI 드라이버는 controller 플러그인(만들기·붙이기·확장·스냅샷)과 node 플러그인(노드에서 포맷·마운트)으로 나뉨
   - 멈춘 단계는 PVC 이벤트, VolumeAttachment, 파드 이벤트 순서로 확인
3. `volumeBindingMode: WaitForFirstConsumer`는 파드의 노드가 정해진 뒤 디스크를 만듦
   - 영역별 디스크와 로컬 디스크에 필요. 그동안 PVC가 `Pending`인 것은 정상
4. 확장은 StorageClass의 `allowVolumeExpansion: true`가 있을 때 PVC 크기를 늘려서 함
   - 줄일 수 없음. 실패하면 현재 크기보다 크고 처음 요청보다 작은 값으로 다시 요청
5. VolumeSnapshot은 CSI 드라이버와 스냅샷 CRD가 있어야 쓰고 되돌릴 때는 `dataSource`로 새 PVC를 만듦
   - 같은 저장소 안의 사본이라 바깥 백업을 대신하지 못함
6. `Released` PV는 claimRef가 옛 PVC를 가리켜 다시 묶이지 않음
   - claimRef를 지우거나 새 PVC로 바꿔 적음. 로컬 PV는 nodeAffinity 필수, 노드가 죽으면 데이터도 못 씀

## 퀴즈

<Quiz items={[
  {ask: '영역 a와 b에 노드가 두 대씩 있고, 파드가 요청한 메모리가 남은 노드는 영역 b의 두 대뿐입니다. StorageClass가 Immediate 모드일 때 PVC를 먼저 만들면 무슨 일이 생길 수 있습니까?', opts: ['항상 영역 b에 디스크가 생긴다', 'provisioner가 영역 a에 디스크를 만들면 파드가 뜰 노드가 없어 Pending이 된다', 'PVC가 Pending에 머물고 파드가 생기기를 기다린다'], ans: 1, why: 'Immediate는 PVC가 생기는 즉시 파드 사정을 모른 채 디스크를 만듭니다. 영역 a에 만들어지면 PV의 node affinity 때문에 영역 a 노드만 후보인데 메모리가 모자라 파드가 Pending이 됩니다. 파드를 기다리는 것은 WaitForFirstConsumer입니다.'},
  {ask: '20Gi PVC를 100Gi로 늘리려다 저장소 공간이 모자라 실패했습니다. 저장소에는 15Gi가 남아 있습니다. 다시 요청할 값으로 맞는 것은 무엇입니까?', opts: ['15Gi', '35Gi', '120Gi'], ans: 1, why: '디스크가 20Gi이고 남은 공간이 15Gi이니 늘릴 수 있는 최대는 35Gi입니다. 새 값은 현재 크기 20Gi보다 커야 하므로 15Gi는 줄이기라 거절되고, 120Gi는 공간이 모자라 또 실패합니다.'},
  {ask: 'Retain 정책의 PV가 Released 상태입니다. 같은 이름의 PVC를 다시 만들었는데 Pending입니다. 왜 그렇습니까?', opts: ['Released PV는 쿠버네티스가 영구히 잠근다', 'PV의 claimRef가 지워진 옛 PVC를 계속 가리키고 있다', 'PVC 이름이 같으면 새 PV가 필요하다'], ans: 1, why: 'claimRef에는 옛 PVC의 이름뿐 아니라 고유 ID도 들어 있어서 이름이 같은 새 PVC와는 다릅니다. claimRef를 지우면 PV가 Available이 되고, 새 PVC가 volumeName으로 지목해 묶을 수 있습니다.'},
]} />

<details>
<summary>더 깊이: CSI 호출 순서, VolumeAttributesClass, 복제와 임시 볼륨, 참고한 공식 문서</summary>

**CSI 호출 이름.** CSI 명세는 gRPC 서비스 세 개로 나뉩니다. Identity(드라이버 이름과 기능 알리기), Controller(`CreateVolume`, `DeleteVolume`, `ControllerPublishVolume`=붙이기, `ControllerExpandVolume`, `CreateSnapshot`), Node(`NodeStageVolume`=노드 전역 경로에 포맷·마운트, `NodePublishVolume`=파드 경로에 bind mount, `NodeExpandVolume`=파일시스템 확장)입니다. 본문 그림의 4단계가 ControllerPublish, 5단계가 NodeStage와 NodePublish입니다. 사이드카는 emptyDir에 둔 유닉스 소켓으로 드라이버와 이야기하고 kubelet은 hostPath로 공유한 `/var/lib/kubelet/plugins/<드라이버>/csi.sock`으로 node 플러그인을 부릅니다. 마운트가 호스트에서 보이도록 node 플러그인의 `/var/lib/kubelet/pods` 마운트에는 `mountPropagation: Bidirectional`을 줍니다.

**VolumeAttributesClass.** 디스크의 IOPS나 처리량처럼 크기가 아닌 성질을 PVC를 다시 만들지 않고 바꾸는 오브젝트입니다. PVC의 `volumeAttributesClassName`을 바꾸면 드라이버가 디스크 성질을 고칩니다. 1.34에서 GA가 됐고 드라이버가 `ControllerModifyVolume`을 지원해야 합니다.

**볼륨 복제.** PVC의 `dataSource`에 `kind: PersistentVolumeClaim`으로 다른 PVC를 적으면 그 내용을 복사한 새 볼륨을 만듭니다. 스냅샷처럼 CSI 드라이버만 지원하고 같은 namespace 안에서만 됩니다.

**ReadWriteOncePod.** 클러스터 전체에서 파드 하나만 붙일 수 있는 접근 방식으로 1.29에서 GA가 됐습니다. CSI 볼륨만 지원합니다. 같은 노드의 다른 파드도 막아야 할 때 RWO 대신 씁니다.

**PV 삭제 보호 finalizer.** `Delete` 정책의 PV를 먼저 지워도 실제 디스크가 남는 일이 있었습니다. 이를 막으려고 CSI 볼륨 PV에는 `external-provisioner.volume.kubernetes.io/finalizer`가 붙어, 실제 디스크를 지운 뒤에 PV 오브젝트가 사라집니다.

**Recycle 정책.** reclaimPolicy의 세 번째 값 `Recycle`(볼륨 안을 `rm -rf`로 비우고 다시 Available)은 deprecated입니다. 오래된 시험 자료에 나오더라도 새로 쓰지 않습니다.

참고한 공식 문서

- PersistentVolume(프로비저닝, 바인딩, 상태, 확장, 블록 볼륨, 예약): https://kubernetes.io/docs/concepts/storage/persistent-volumes/
- StorageClass(volumeBindingMode, allowedTopologies, local): https://kubernetes.io/docs/concepts/storage/storage-classes/
- 동적 프로비저닝: https://kubernetes.io/docs/concepts/storage/dynamic-provisioning/
- 볼륨 종류(local, csi): https://kubernetes.io/docs/reference/storage/volume-types/ , https://kubernetes.io/docs/concepts/storage/volumes/
- VolumeSnapshot, VolumeSnapshotClass: https://kubernetes.io/docs/concepts/storage/volume-snapshots/ , https://kubernetes.io/docs/concepts/storage/volume-snapshot-classes/
- VolumeAttributesClass: https://kubernetes.io/docs/concepts/storage/volume-attributes-classes/
- 기능 단계(RecoverVolumeExpansionFailure, VolumeAttributesClass): https://kubernetes.io/docs/reference/command-line-tools-reference/feature-gates/
- CSI 드라이버 배포 구조(Kubernetes CSI 문서): https://kubernetes-csi.github.io/docs/deploying.html
- CKA 커리큘럼 v1.37: https://github.com/cncf/curriculum

</details>
