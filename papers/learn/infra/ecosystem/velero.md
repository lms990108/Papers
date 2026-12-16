---
title: Velero 백업 (Velero backup)
sidebar_position: 12
sidebar_custom_props:
  short: Velero 백업
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import VeleroNamespaceDelete from '@site/src/components/viz/infra/eco/VeleroNamespaceDelete';
import VeleroArchitecture from '@site/src/components/viz/infra/eco/VeleroArchitecture';
import Term from '@site/src/components/Term';

<Term>Velero</Term>는 쿠버네티스 리소스와 볼륨 데이터를 클러스터 밖 <Term>오브젝트 스토리지</Term>에 백업하고 필요할 때 namespace나 label 단위로 골라 되살리는 도구입니다. 클러스터 전체를 한 시점으로 되돌리는 etcd 백업과 달리 "지워진 `rag` namespace만", "`ingest-api`의 ConfigMap만"처럼 범위를 좁혀 복원하고 다른 클러스터로 옮기는 데도 씁니다. 2026년 12월 기준으로 정리했습니다.

예제 시스템에서 Velero가 지키는 것은 이렇습니다.

- **`rag` namespace의 리소스**: `ingest-api`, `agent-api` Deployment, Service, ConfigMap, Secret, 밤마다 도는 CronJob `reindex`
- **볼륨 데이터**: 덤프 파일이 쌓이는 공유 PVC `dump-storage`(50Gi), 벡터 DB StatefulSet `vector-db`의 PVC `data-vector-db-0`(100Gi)
- **쓰는 장면**: 실수로 지운 namespace 되살리기, 클러스터 업그레이드 전 백업, 새 클러스터로 이전, 정기 복원 리허설

## 문제점

운영 작업 중 터미널에 열어 둔 kubectl context가 개발 클러스터인 줄 알고 `kubectl delete namespace rag`를 실행했는데, 실제로는 운영 클러스터였다고 합시다. 아래 그림이 이 명령 하나로 일어나는 일입니다.

<VeleroNamespaceDelete />

namespace를 지우면 그 안의 오브젝트가 모두 지워집니다. 그림 왼쪽 위의 Deployment, Service, ConfigMap, Secret, CronJob이 한꺼번에 사라지고 오른쪽의 PVC도 지워집니다. PVC가 지워지면 연결된 PV는 `persistentVolumeReclaimPolicy`를 따르는데, StorageClass로 자동으로 만든 PV의 기본값은 `Delete`입니다. 그래서 PV가 지워지고 스토리지의 실제 디스크까지 지워집니다. 덤프 파일 50Gi와 벡터 인덱스 100Gi가 함께 사라집니다.

[Argo CD](./argocd.md)로 배포했다면 매니페스트는 git에 있으니 다시 적용하면 됩니다. 하지만 git으로 되살릴 수 없는 것이 그림 아래쪽에 남습니다.

- **볼륨 데이터**: 덤프 파일은 EAI가 보낸 원본이고 다시 보내 달라고 하기 어렵습니다. 벡터 인덱스는 덤프에서 다시 만들 수 있지만 몇 시간이 걸립니다.
- **손으로 만든 Secret**: `kubectl create secret`으로 만든 `ingest-api-auth`의 값은 git에 없습니다. [비밀값 관리](./secrets-management.md)를 해 두지 않았다면 담당자에게 다시 받아야 합니다.
- **git 밖에서 바꾼 것**: 장애 중 `kubectl edit`으로 고친 값, 다른 도구가 만든 리소스는 git과 다를 수 있습니다.

이 상황에서 필요한 것은 "`rag` namespace를 어제 새벽 상태로, 볼륨 데이터까지, 다른 namespace는 건드리지 않고" 되살리는 방법입니다.

## etcd 백업과 무엇이 다른가

쿠버네티스의 모든 오브젝트는 <Term>etcd</Term>에 저장되므로 [etcd 백업과 복구](../cluster/etcd-backup.md)에서 다루는 `etcdctl snapshot save`로도 백업은 됩니다. 두 방식은 겨냥하는 장애가 다릅니다.

| 기준 | etcd 스냅샷 | Velero |
| --- | --- | --- |
| 담는 것 | etcd 전체 (클러스터의 모든 오브젝트) | API로 읽은 오브젝트 중 고른 것 + 볼륨 데이터 |
| 볼륨 데이터 | 없음 (PV 오브젝트 정의만) | 스냅샷이나 파일 복사로 포함 |
| 복원 단위 | 클러스터 전체를 그 시점으로 | namespace, label, 리소스 종류 단위 |
| 다른 namespace에 미치는 영향 | 모두 그 시점으로 되돌아감 | 없음 |
| 필요한 권한 | 컨트롤 플레인 노드 접근 | 클러스터 API 권한 |
| 매니지드 쿠버네티스(EKS 등) | 사용자가 etcd에 접근할 수 없음 | 사용 가능 |
| 다른 클러스터로 이전 | 같은 클러스터 재구성용 | 버전·구성이 다른 클러스터로도 가능 |

`rag` namespace 하나를 지운 사고에 etcd 스냅샷을 복원하면, 스냅샷 이후 다른 팀이 배포한 변경까지 모두 스냅샷 시점으로 돌아갑니다. 게다가 덤프 파일은 돌아오지 않습니다. 반대로 컨트롤 플레인이 망가져 클러스터 자체가 뜨지 않는 사고는 Velero로 고칠 수 없습니다. Velero는 API 서버가 살아 있어야 동작하기 때문입니다. 직접 구축한 클러스터라면 둘 다 운영합니다. etcd 스냅샷은 클러스터를 살리는 용도, Velero는 애플리케이션과 데이터를 살리는 용도입니다.

## Velero 구조

Velero는 클러스터 안의 서버와 클러스터 밖의 저장소로 이뤄집니다. 아래 그림이 백업 하나가 흘러가는 길입니다.

<VeleroArchitecture />

그림 왼쪽 클러스터 안에는 두 가지가 뜹니다.

- **Velero 서버**: `velero` namespace의 Deployment입니다. `Backup`, `Restore`, `Schedule` 같은 커스텀 리소스를 보고 일을 합니다. `velero` CLI는 이 리소스를 만들어 주는 도구일 뿐입니다.
- **node-agent**: 노드마다 뜨는 DaemonSet입니다. 볼륨 파일을 직접 읽어 올리는 백업(파일 수준 백업, 스냅샷 데이터 이동)을 할 때만 필요합니다.

오른쪽 클러스터 밖에는 저장소가 둘 있습니다.

- **BackupStorageLocation(BSL)**: 리소스를 묶은 tar 파일과 백업 메타데이터, 볼륨 데이터 저장소를 둘 S3 호환 오브젝트 스토리지(AWS S3, GCS, MinIO 등)입니다. 반드시 있어야 합니다.
- **VolumeSnapshotLocation(VSL)**: 클라우드 공급자 플러그인으로 디스크 스냅샷(예: EBS 스냅샷)을 찍을 때 어느 리전·계정에 찍을지 정합니다. CSI 스냅샷을 쓰면 필요 없습니다.

사내 클러스터에 별도 서버로 띄운 MinIO를 저장소로 쓰는 설치 예입니다. 저장소를 같은 클러스터 안에 두면 클러스터가 통째로 사라질 때 백업도 함께 사라지므로 클러스터 밖에 둡니다.

```bash
velero install \
  --provider aws \
  --plugins velero/velero-plugin-for-aws:v1.15.0 \
  --bucket rag-backup \
  --secret-file ./credentials-velero \
  --backup-location-config region=minio,s3ForcePathStyle="true",s3Url=http://backup-nas.internal:9000 \
  --use-volume-snapshots=false \
  --use-node-agent \
  --features=EnableCSI
```

`--provider aws`는 AWS를 쓴다는 뜻이 아니라 S3 프로토콜을 쓴다는 뜻이라 MinIO에도 씁니다. 플러그인 v1.15.x는 Velero 1.19.x용입니다. 클라우드 디스크 스냅샷을 쓰지 않으니 `--use-volume-snapshots=false`로 VSL을 만들지 않고 CSI 스냅샷(`EnableCSI`)과 파일 수준 백업(`--use-node-agent`)을 켭니다. 설치하면 BSL이 이렇게 만들어집니다.

```yaml
apiVersion: velero.io/v1
kind: BackupStorageLocation
metadata: {name: default, namespace: velero}
spec:
  provider: aws
  objectStorage: {bucket: rag-backup, prefix: prod}
  config: {region: minio, s3ForcePathStyle: "true", s3Url: "http://backup-nas.internal:9000"}
  accessMode: ReadWrite
```

`kubectl -n velero get backupstoragelocation`의 `PHASE`가 `Available`이어야 백업이 됩니다.

현재 상태: 2026년 11월 v1.19.0이 나왔고 CNCF Sandbox 프로젝트입니다. 1.19부터 저장소가 `vmware-tanzu/velero`에서 `velero-io/velero`로 옮겨졌습니다. 컨테이너 이미지(`velero/velero`)와 CLI 사용법은 그대로입니다.

## 백업 범위 지정

백업 하나는 "어떤 리소스를, 볼륨은 어떻게"를 정한 요청입니다. 범위는 namespace, label, 리소스 종류로 좁힙니다.

```bash
# rag namespace 전체 (그 안의 모든 오브젝트 + PVC가 가리키는 PV)
velero backup create rag-before-upgrade --include-namespaces rag

# ingest-api에 딸린 것만 (label app=ingest-api)
velero backup create ingest-api-only --include-namespaces rag --selector app=ingest-api

# rag에서 이벤트와 재생성되는 오브젝트는 빼고
velero backup create rag-lean --include-namespaces rag --exclude-resources events,events.events.k8s.io

# 진행 상황과 결과
velero backup describe rag-before-upgrade --details
velero backup logs rag-before-upgrade
```

`--include-namespaces`로 namespace를 고르면 그 안의 namespace 범위 오브젝트가 모두 들어가고 클러스터 범위 오브젝트는 namespace 안의 것과 관련된 것(PVC가 묶인 PV 등)만 함께 들어갑니다. 지정하지 않으면 모든 namespace가 대상입니다. `--selector`는 label이 붙은 오브젝트만 고르므로, label을 빠뜨린 ConfigMap이나 Secret은 빠집니다. 예제 매니페스트의 ConfigMap `ingest-api-config`에는 `app` label이 없어서 두 번째 명령으로는 백업되지 않습니다. label로 범위를 정하려면 매니페스트 전체에 label을 일관되게 붙여야 합니다.

1.19부터는 namespace를 label로 고르는 기능이 더해졌습니다. `backup: daily` label이 붙은 namespace를 백업이 시작될 때마다 찾아서 넣으므로, namespace가 늘어도 스케줄을 고칠 필요가 없습니다(ResourcePolicy ConfigMap으로 설정).

## 볼륨 백업

리소스 백업은 API에서 JSON을 읽어 묶으면 끝이지만 볼륨 데이터는 방식이 셋입니다.

| 방식 | 데이터가 놓이는 곳 | 시점 일관성 | 필요한 것 |
| --- | --- | --- | --- |
| CSI 스냅샷 | 스토리지 시스템 안 (스냅샷) | 스냅샷 시점 한 번 | 스냅샷을 지원하는 CSI 드라이버, VolumeSnapshotClass |
| CSI 스냅샷 + 데이터 이동 | 오브젝트 스토리지 | 스냅샷 시점 한 번 | 위 조건 + node-agent, `--snapshot-move-data` |
| 파일 수준 백업 (File System Backup) | 오브젝트 스토리지 | 없음 (파일을 차례로 읽음) | node-agent, 볼륨이 붙은 실행 중인 파드 |

**CSI 스냅샷**은 스토리지 시스템이 순식간에 찍는 스냅샷이라 빠르고 시점이 정확합니다. 대신 데이터가 원래 스토리지 안에 남습니다. 스토리지 장비 자체가 고장 나거나 다른 클러스터·다른 클라우드로 옮길 때는 쓸 수 없습니다. Velero는 `velero.io/csi-volumesnapshot-class: "true"` label이 붙은 VolumeSnapshotClass로 스냅샷을 찍습니다.

**데이터 이동**(`--snapshot-move-data`)은 스냅샷을 찍은 뒤 그 내용을 읽어 오브젝트 스토리지로 옮기고 끝나면 스냅샷을 지웁니다. 시점 일관성과 스토리지 독립성을 함께 얻는 방식입니다. 1.19의 데이터 이동기는 두 가지입니다. 기본인 `velero-fs`는 스냅샷을 파일 시스템으로 읽어 Kopia로 올리고, 1.19에 새로 생긴 `velero-block`은 블록 단위로 읽고 CSI Changed Block Tracking을 지원하는 드라이버에서는 바뀐 블록만 올립니다.

**파일 수준 백업**은 node-agent가 파드에 붙은 볼륨 디렉터리를 직접 읽어 <Term>Kopia</Term>로 올립니다. NFS처럼 스냅샷을 지원하지 않는 볼륨에 씁니다. 파드 annotation으로 대상 볼륨을 고르거나(opt-in, 기본), 백업에 `--default-volumes-to-fs-backup`을 주고 제외할 볼륨만 적습니다(opt-out). `hostPath` 볼륨은 지원하지 않습니다. 예전에 쓰던 Restic 경로는 1.17에서 새 백업이 막혔고 1.19에서 완전히 없어져 지금은 Kopia 하나입니다.

예제에 맞춰 고르면 이렇습니다. `dump-storage`는 두 파드가 함께 쓰는 RWX 볼륨이라 NFS 위에 있고 스냅샷이 없으니 파일 수준 백업을 씁니다. `vector-db`의 `data-vector-db-0`은 블록 스토리지 CSI 볼륨이니 스냅샷 + 데이터 이동을 씁니다.

```yaml
# ingest-api 파드 템플릿: dump 볼륨을 파일 수준 백업 대상으로 (opt-in)
  template:
    metadata:
      labels: {app: ingest-api}
      annotations:
        backup.velero.io/backup-volumes: dump      # volumes[].name
```

`dump-storage`는 `agent-api`도 같은 PVC를 붙이므로 두 파드 중 한쪽에만 annotation을 답니다. 양쪽에 달면 같은 데이터를 두 번 읽습니다.

Kopia는 파일을 조각으로 나눠 이미 올린 조각은 다시 올리지 않습니다. `dump-storage`가 50Gi이고 하루에 덤프 파일이 2Gi씩 새로 쌓인다고 해 봅니다(옛 파일은 지우지 않음). 매일 한 번 백업해 7일치를 보관하면 각 백업이 본 볼륨 크기는 50, 52, 54, 56, 58, 60, 62Gi입니다. 통째로 복사한다면 합계 392Gi가 필요하지만 Kopia 저장소에는 서로 다른 조각만 남으므로 마지막 상태인 62Gi 정도(압축 전)면 됩니다. 매일 올리는 양도 첫날 50Gi 뒤로는 새로 생긴 2Gi 남짓입니다.

## 스케줄과 TTL

사고는 예고 없이 일어나므로 백업은 정해진 주기로 돌립니다. `Schedule`은 cron 식으로 백업을 만듭니다.

```bash
# cron 시각은 Velero 서버 시간대 기준(보통 UTC). UTC 18시 = 한국 03시
# --ttl 168h: 7일 보관 (기본값은 30일)
velero schedule create rag-daily \
  --schedule="0 18 * * *" \
  --include-namespaces rag \
  --snapshot-move-data \
  --ttl 168h
```

스케줄이 만든 백업 이름은 `rag-daily-20261216180000`처럼 스케줄 이름 뒤에 시각이 붙습니다. 첫 백업은 만든 즉시가 아니라 다음 cron 시각에 돕니다. TTL이 지난 백업은 Velero의 가비지 컬렉션(기본 1시간 주기)이 오브젝트 스토리지와 스냅샷까지 함께 지웁니다. 매일 1회에 TTL 7일이면 늘 7개 남짓이 남습니다.

주기는 잃어도 되는 데이터의 양으로 정합니다. 이 양을 <Term>RPO</Term>(복구 시점 목표)라고 합니다. 매일 03시에 백업하는데 17시에 namespace를 지웠다면 03시 이후 14시간 동안 쌓인 덤프 파일은 백업에 없습니다. 최악은 백업 직전에 사고가 나는 경우로, 주기 24시간만큼을 잃습니다. 덤프를 1시간 이상 잃으면 안 된다면 `dump-storage`만 따로 매시간 백업하는 스케줄을 하나 더 둡니다(TTL 48h면 48개). 리소스 정의는 자주 바뀌지 않으니 하루 한 번으로 충분합니다.

## 복원

`rag`를 지운 그 사고로 돌아갑니다. 지운 직후 할 일은 셋입니다.

```bash
# 1. 쓸 백업을 고른다 (가장 최근 Completed)
velero backup get --selector velero.io/schedule-name=rag-daily

# 2. 복원한다
velero restore create rag-restore-1216 --from-backup rag-daily-20261215180000

# 3. 결과를 확인한다
velero restore describe rag-restore-1216 --details
velero restore logs rag-restore-1216 | grep -i -E 'error|warn'
kubectl -n rag get pods,pvc
```

Velero는 정해진 순서로 되살립니다. CRD, Namespace, StorageClass, 스냅샷 관련 오브젝트, PV, PVC를 먼저 만들고 그 뒤에 ServiceAccount·Role, Secret, ConfigMap, Pod 순으로 만듭니다. PVC가 파드보다 먼저 생기고 볼륨 데이터 복원이 끝나야 파드가 그 볼륨을 씁니다. 파일 수준 백업의 데이터 복원은 기본 4시간 제한 안에 끝나야 하고 그동안 복원은 `InProgress`로 남습니다.

복원은 기본으로 기존 리소스를 덮어쓰지 않습니다. 이미 있는 오브젝트는 건너뛰고 경고만 남깁니다. 그래서 namespace를 통째로 잃은 경우에는 그대로 복원하면 되고, 일부만 망가뜨린 경우에는 망가진 것만 지우고 복원하거나 `--existing-resource-policy update`로 기존 오브젝트를 백업 내용으로 고치게 합니다.

필요한 것만 골라 되살릴 수도 있습니다. 누군가 `ingest-api-config`의 `AGENT_API`를 잘못 고쳐 놓은 경우입니다.

```bash
velero restore create cm-only --from-backup rag-daily-20261215180000 \
  --include-resources configmaps --include-namespaces rag \
  --existing-resource-policy update
```

## 다른 클러스터로 이전

Velero는 오브젝트 스토리지를 기준으로 삼습니다. 새 클러스터에 Velero를 설치하고 같은 버킷을 BSL로 연결하면, 버킷에 있는 백업을 찾아 새 클러스터에 `Backup` 리소스로 만들어 줍니다. 그다음은 같은 `velero restore create`입니다. 이전 중에 원래 클러스터가 같은 버킷에 백업을 계속 쓰면 섞이므로 새 클러스터 쪽 BSL은 `accessMode: ReadOnly`로 둡니다.

옮길 때 막히는 지점은 클러스터마다 다른 것들입니다.

- **StorageClass 이름**: 옛 클러스터의 `nfs-client`가 새 클러스터에 없으면 PVC가 Pending에 머뭅니다. Velero namespace에 `velero.io/change-storage-class: RestoreItemAction` label을 단 ConfigMap을 만들고 `data`에 `nfs-client: nfs-csi`처럼 옛 이름과 새 이름을 적으면 복원하면서 바꿉니다.
- **CSI 드라이버**: 스냅샷만 찍고 데이터 이동을 하지 않은 백업은 같은 스토리지에 있는 스냅샷을 가리키므로 다른 스토리지로 옮길 수 없습니다. 이전용 백업은 `--snapshot-move-data`나 파일 수준 백업으로 만듭니다.
- **namespace 이름 바꾸기**: `--namespace-mappings rag:rag-v2`로 다른 이름으로 되살립니다.
- **클러스터마다 다른 값**: LoadBalancer IP, 노드 label에 묶인 `nodeSelector`, 다른 레지스트리 주소는 복원 뒤 고치거나 복원 시 리소스 수정 규칙(restore resource modifier)으로 바꿉니다.

## 복원 리허설

복원해 본 적 없는 백업은 백업이라고 하기 어렵습니다. 백업은 매일 `Completed`로 끝나는데 막상 복원하면 Secret이 빠졌거나, 볼륨 annotation을 빠뜨려 덤프 파일이 비어 있거나, StorageClass가 달라 PVC가 Pending에 머무는 일을 실제 사고 날에 처음 알게 됩니다.

한 달에 한 번 같은 클러스터의 다른 namespace나 스테이징 클러스터에 복원해 봅니다.

```bash
velero restore create rehearsal-1216 --from-backup rag-daily-20261215180000 \
  --namespace-mappings rag:rag-rehearsal
kubectl -n rag-rehearsal get pods,pvc
kubectl -n rag-rehearsal exec deploy/ingest-api -- ls /usr/src/data/dump/v2 | wc -l   # 덤프 파일 개수 확인
```

리허설에서 확인할 것은 이렇습니다.

1. 모든 파드가 Ready가 되는가. Secret이 빠졌다면 `CreateContainerConfigError`가 납니다.
2. 볼륨 데이터가 있는가. 덤프 파일 개수와 크기를 원래 namespace와 비교합니다.
3. 얼마나 걸렸는가. 이 시간이 실제 사고 때 서비스가 멈추는 시간의 하한이고 <Term>RTO</Term>(복구 시간 목표)를 정하는 근거가 됩니다.

시간은 데이터 양으로 어림할 수 있습니다. `data-vector-db-0` 100Gi를 오브젝트 스토리지에서 초당 200MiB로 받아 온다면 102,400MiB ÷ 200MiB/s = 512초, 약 8.5분입니다. 여기에 50Gi 덤프 복원 약 4.3분과 파드 기동이 더해집니다. 벡터 인덱스만 놓고 보면, 덤프에서 다시 만드는 데 6시간(360분)이 걸리는 것을 백업에서는 8.5분에 되살리니 40배 넘게 빠릅니다.

리허설이 끝나면 `kubectl delete namespace rag-rehearsal`로 지웁니다. 이때 context가 맞는지 다시 확인합니다.

## 한계

**클러스터 밖의 데이터는 담지 않습니다.** `agent-api`가 문서 메타데이터를 클러스터 밖 매니지드 PostgreSQL에 쓴다면 그 DB는 Velero 백업에 없습니다. DB는 DB 서비스의 백업 기능으로 따로 지키고 복원할 때는 Velero 백업 시각과 DB 복원 시각을 맞춰야 덤프 파일과 DB 기록이 어긋나지 않습니다.

**쓰는 중인 데이터는 어긋날 수 있습니다.** 파일 수준 백업은 파일을 차례로 읽으므로, 백업이 도는 10분 사이에 `ingest-api`가 새 덤프를 쓰면 일부는 들어가고 일부는 빠집니다. 쓰다 만 덤프 파일이 반쪽으로 담길 수도 있습니다. CSI 스냅샷도 디스크 블록의 한 시점일 뿐, 메모리에만 있고 아직 디스크에 쓰지 않은 데이터는 담지 못합니다. 벡터 DB처럼 메모리에 쓰기를 모아 두는 앱은 백업 직전에 디스크로 내려 쓰게 해야 합니다.

이때 쓰는 것이 백업 훅(hook)입니다. 파드 annotation에 백업 전후로 컨테이너 안에서 실행할 명령을 적습니다.

```yaml
# vector-db 파드 템플릿
      annotations:
        pre.hook.backup.velero.io/container: vector-db
        pre.hook.backup.velero.io/command: '["/bin/sh", "-c", "curl -sf -X POST localhost:6333/collections/docs/snapshots"]'
        pre.hook.backup.velero.io/timeout: 120s
        pre.hook.backup.velero.io/on-error: Fail
```

이 예는 벡터 DB(Qdrant)가 제공하는 스냅샷 API로 일관된 사본을 먼저 만들게 합니다. 그 사본이 백업되는 볼륨 안에 쓰여야 의미가 있습니다. 훅의 기본 제한 시간은 30초이고 기본 `on-error`는 `Fail`이라 훅이 실패하면 그 백업은 실패로 남습니다. `ingest-api`처럼 요청을 받는 앱은 훅으로 멈추기 어려우니, 덤프 파일을 임시 이름으로 다 쓴 뒤 이름을 바꾸는(rename) 방식으로 반쪽 파일이 정식 이름으로 보이지 않게 만드는 편이 현실적입니다.

**백업에는 Secret이 들어 있습니다.** Velero 백업의 tar 파일에는 Secret 오브젝트가 그대로(base64) 들어갑니다. 버킷을 읽을 수 있는 사람은 비밀번호를 읽을 수 있으므로 버킷 접근 권한을 좁히고 저장 시 암호화를 켭니다.

**리소스 사이의 원자성은 없습니다.** 백업은 API를 차례로 읽으므로 백업이 도는 동안 바뀐 오브젝트는 앞뒤가 섞인 상태로 담길 수 있습니다. 큰 배포 도중에는 백업을 피합니다.

## 시험에서는

Velero는 CKA·CKAD 시험 범위가 아니고 시험 환경에도 설치되어 있지 않습니다. 2026년 12월 기준 CKA 커리큘럼(시험 환경 Kubernetes v1.37)은 백업을 따로 항목으로 두지 않지만 "Manage the lifecycle of Kubernetes clusters" 준비에서 `etcdctl snapshot save`·`snapshot restore`를 함께 연습하는 경우가 많습니다. 그 내용은 [etcd 백업과 복구](../cluster/etcd-backup.md)에 있습니다. 이 페이지와 연결되는 시험 지식은 PV의 reclaim policy(CKA Storage 영역)입니다.

```bash
kubectl get pv -o custom-columns=NAME:.metadata.name,CLAIM:.spec.claimRef.name,POLICY:.spec.persistentVolumeReclaimPolicy
kubectl patch pv <pv-name> -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'
kubectl explain pv.spec.persistentVolumeReclaimPolicy
```

`Retain`으로 바꿔 두면 PVC를 지워도 PV와 디스크가 남습니다. 남은 PV는 `Released` 상태가 되고 다시 쓰려면 `spec.claimRef`를 지워 `Available`로 돌려야 한다는 점이 시험에서 자주 틀리는 지점입니다.

## 흔한 실수

- **백업 저장소를 같은 클러스터 안에 둠**: 클러스터 안 MinIO에 백업하면 클러스터를 잃을 때 백업도 잃습니다.
- **스냅샷만 찍고 안심함**: 데이터 이동 없이 찍은 CSI 스냅샷은 원래 스토리지에 있습니다. 스토리지 장애와 클러스터 이전에는 쓸모가 없습니다.
- **파일 수준 백업 annotation을 빠뜨림**: opt-in이 기본이라 annotation이 없는 볼륨은 조용히 빠집니다. `velero backup describe --details`에서 볼륨 백업 목록을 확인합니다.
- **label selector로만 범위를 정함**: label이 없는 ConfigMap·Secret이 빠집니다.
- **복원을 한 번도 안 해 봄**: 백업 성공 표시는 복원 성공을 뜻하지 않습니다. 정기 리허설을 둡니다.
- **TTL을 기본값으로 둠**: 기본 30일이라 매시간 스케줄이면 720개가 쌓이고 저장소 비용이 커집니다.

## 정리

1. 문제는 namespace 삭제의 연쇄
   - namespace를 지우면 PVC가 지워지고, 기본 `Delete` 정책의 PV와 디스크까지 지워짐. git은 매니페스트만 되살림
2. etcd 백업과 Velero는 겨냥하는 장애가 다름
   - etcd는 클러스터 전체를 한 시점으로, Velero는 namespace·label 단위로 볼륨 데이터까지, 다른 클러스터로도
3. 구조는 서버, node-agent, 오브젝트 스토리지
   - BSL은 필수, VSL은 클라우드 디스크 스냅샷용. 저장소는 클러스터 밖에
4. 볼륨은 세 방식 중 고름
   - CSI 스냅샷(빠르지만 원래 스토리지에 남음), 스냅샷 + 데이터 이동(`velero-fs`, 1.19의 `velero-block`), 파일 수준 백업(Kopia, NFS용). Restic은 1.19에서 제거
5. 스케줄과 리허설로 RPO·RTO를 숫자로 만듦
   - 주기가 잃을 수 있는 데이터 양, 리허설 시간이 복구 시간의 하한. 쓰는 중인 데이터는 훅이나 앱 설계로 일관성을 맞춤

## 퀴즈

<Quiz items={[
  {ask: '매일 03시(한국 시각)에 rag를 백업합니다. 오늘 16시에 실수로 rag namespace를 지웠고 오늘 03시 백업으로 복원했습니다. 잃은 덤프 파일은 어느 범위입니까?', opts: ['없다. Velero가 마지막 상태를 복원한다', '오늘 03시부터 16시 사이에 쓴 덤프 파일', '어제 03시부터 오늘 03시 사이에 쓴 덤프 파일'], ans: 1, why: '복원은 백업 시점의 상태로 되돌립니다. 03시 백업에는 그 뒤 13시간 동안 쓴 덤프가 없습니다. 이 손실을 줄이려면 덤프 볼륨만 더 짧은 주기로 백업합니다. 주기가 곧 잃을 수 있는 데이터의 최대 양(RPO)입니다.'},
  {ask: 'vector-db 볼륨을 CSI 스냅샷으로만 백업해 왔습니다(--snapshot-move-data 없음). 스토리지 장비가 고장 나 새 장비를 단 새 클러스터로 옮겨야 합니다. 이 백업으로 볼륨 데이터를 되살릴 수 있습니까?', opts: ['있다. 백업은 오브젝트 스토리지에 있다', '없다. 스냅샷 데이터는 고장 난 원래 스토리지 안에 있었다', '있다. Velero가 스냅샷을 자동으로 새 스토리지에 복사한다'], ans: 1, why: '데이터 이동 없이 찍은 CSI 스냅샷은 원래 스토리지 시스템 안에 남고, 오브젝트 스토리지에는 스냅샷을 가리키는 메타데이터만 올라갑니다. 스토리지가 고장 나면 스냅샷도 함께 잃습니다. 스토리지와 독립된 백업이 필요하면 데이터 이동이나 파일 수준 백업을 씁니다.'},
  {ask: 'ingest-api ConfigMap만 어제 백업 상태로 되돌리려고 velero restore create --from-backup ... --include-resources configmaps 를 실행했는데 값이 바뀌지 않았습니다. 이유는 무엇입니까?', opts: ['ConfigMap은 Velero 백업 대상이 아니다', '복원은 기본으로 이미 있는 리소스를 건너뛴다', 'ConfigMap 복원은 파드를 재시작해야 보인다'], ans: 1, why: 'Velero 복원은 기본으로 비파괴적이라 같은 이름의 오브젝트가 있으면 건너뛰고 경고만 남깁니다. --existing-resource-policy update를 주거나 망가진 ConfigMap을 지운 뒤 복원합니다. 값이 바뀐 뒤 envFrom으로 쓰는 파드는 재시작해야 반영되지만, 이 경우는 그 전에 ConfigMap 자체가 바뀌지 않았습니다.'},
]} />

<details>
<summary>더 깊이: 백업 한 건의 내부 순서, Kopia 저장소 관리, 1.19 기능, 참고한 공식 문서</summary>

**백업 한 건이 도는 순서.** `velero backup create`는 `Backup` 리소스를 만들 뿐입니다. Velero 서버의 BackupController가 이것을 검증하고 범위에 맞는 리소스를 API에서 차례로 읽어 JSON으로 tar에 담습니다. 파드를 처리할 때 pre 훅을 실행하고 볼륨 정책에 따라 CSI 스냅샷을 만들거나 node-agent에 파일 수준 백업(`PodVolumeBackup`)이나 데이터 이동(`DataUpload`)을 맡깁니다. 그다음 post 훅을 실행하고 모든 볼륨 작업이 끝나면 tar와 메타데이터를 BSL에 올리고 상태를 `Completed`(일부 실패면 `PartiallyFailed`)로 바꿉니다. 1.15부터는 서로 묶인 리소스(파드와 그 PVC 등)를 ItemBlock 단위로 처리해, 한 블록의 모든 파드 pre 훅이 끝난 뒤 백업하고 post 훅을 실행합니다.

**오브젝트 스토리지가 기준이다.** Velero는 버킷을 진실의 원천으로 봅니다. 버킷에 있는 백업이 클러스터에 `Backup` 리소스로 없으면 만들어 주고 클러스터에는 있는데 버킷에서 사라진 `Completed` 백업은 클러스터에서도 지웁니다. 클러스터를 새로 만들어도 같은 버킷을 연결하면 백업 목록이 돌아오는 이유입니다.

**Kopia 저장소 관리.** 파일 수준 백업과 `velero-fs` 데이터 이동은 namespace마다 Kopia 저장소를 버킷 안에 만듭니다. TTL로 백업을 지워도 더 이상 참조되지 않는 조각은 저장소 유지보수 작업이 돌아야 실제로 지워집니다. 유지보수는 Velero가 Job으로 주기적으로 실행하고, 주기와 자원은 저장소 유지보수 ConfigMap에서 정합니다. 1.19부터 새로 만드는 Kopia 저장소의 해시 알고리즘이 `HMAC-SHA256-128`로 바뀌었고 기존 저장소는 그대로입니다.

**1.19에서 새로 생긴 것.** 블록 데이터 이동기(`velero-block`, CSI Changed Block Tracking 지원 드라이버에서 증분), 기존 볼륨에 바로 덮어쓰는 볼륨 데이터 in-place 복원, namespace별·리소스 종류별 세밀한 백업·복원 필터, namespace label로 백업 대상 고르기, 전역 볼륨 정책, 기본 복원 리소스 수정 규칙이 들어왔습니다. 블록 데이터 이동기의 증분은 부모 스냅샷을 남겨야 하는 드라이버(예: Ceph RBD)에서는 1.19.0 기준으로 동작하지 않아 매번 전체를 읽습니다.

**Restic에서 넘어올 때.** 1.17부터 Restic 경로로는 새 백업을 만들 수 없었고 1.19에서 완전히 없어졌습니다. 1.19로 올리면 Restic 경로로 만든 옛 백업은 복원이 `FailedValidation`으로 거절되고 버킷에서 클러스터로 동기화되지도 않습니다. Restic 백업에서 복원해야 할 일이 남았다면 1.18 이하에서 끝내고 올립니다.

**훅의 다른 위치.** 훅은 파드 annotation 말고 `Backup`이나 `Schedule`의 `spec.hooks`에 namespace와 label selector로 적을 수도 있습니다. 매니페스트를 고칠 수 없는 외부 차트의 파드에 쓸 때 편합니다. 복원 쪽에도 복원된 파드에 init 컨테이너를 넣거나 명령을 실행하는 restore 훅이 있습니다.

참고한 공식 문서

- Velero 동작 방식: https://velero.io/docs/v1.19/how-velero-works/
- 파일 수준 백업: https://velero.io/docs/v1.19/file-system-backup/
- CSI 스냅샷: https://velero.io/docs/v1.19/csi/
- CSI 스냅샷 데이터 이동: https://velero.io/docs/v1.19/csi-snapshot-data-movement/
- 백업 훅: https://velero.io/docs/v1.19/backup-hooks/
- 복원 참조: https://velero.io/docs/v1.19/restore-reference/
- 리소스 필터링: https://velero.io/docs/v1.19/resource-filtering/
- Velero 1.19.0 릴리스 노트: https://github.com/velero-io/velero/releases/tag/v1.19.0
- AWS 플러그인 호환표: https://github.com/velero-io/velero-plugin-for-aws
- PV reclaim policy: https://kubernetes.io/docs/concepts/storage/persistent-volumes/#reclaiming
- namespace: https://kubernetes.io/docs/concepts/overview/working-with-objects/namespaces/
- etcd 백업: https://kubernetes.io/docs/tasks/administer-cluster/configure-upgrade-etcd/
- CKA 커리큘럼: https://github.com/cncf/curriculum

</details>
