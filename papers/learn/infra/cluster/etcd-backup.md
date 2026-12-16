---
title: etcd 백업과 복구 (etcd Backup)
sidebar_position: 3
sidebar_custom_props:
  short: etcd 백업
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import EtcdBackupScope from '@site/src/components/viz/infra/cluster/EtcdBackupScope';
import EtcdBackupRestorePath from '@site/src/components/viz/infra/cluster/EtcdBackupRestorePath';
import Term from '@site/src/components/Term';

etcd 백업은 클러스터의 모든 오브젝트가 들어 있는 etcd 데이터를 파일 하나로 떠 두는 일이고 복구는 그 파일로 etcd를 그 시점 상태로 되돌리는 일입니다. kubeadm으로 만든 클러스터에서 etcd는 컨트롤 플레인 노드의 스태틱 파드로 돌고, 데이터는 그 노드의 `/var/lib/etcd`에 있습니다(→ [컨트롤 플레인 구조](./architecture.md)). 이 페이지는 스냅샷을 뜨고, 확인하고, 복구하고, 복구가 됐는지 확인하는 과정을 CKA 과제 형태 그대로 따라갑니다.

2026년 12월 기준 kubeadm 1.37이 기본으로 쓰는 etcd는 3.7.0입니다. etcd 3.6부터 스냅샷 복구 명령이 `etcdctl`에서 `etcdutl`로 옮겨졌으므로, 예전 강의나 블로그의 명령을 그대로 쓰면 실패할 수 있습니다. 예제 클러스터는 컨트롤 플레인 `cp-1`(10.0.0.10) 한 대와 워커 두 대이고 namespace `rag`에 `ingest-api`, `agent-api`, PVC `dump-storage`가 있습니다.

이런 상황에서 쓰입니다.

- **컨트롤 플레인 디스크 장애**: 컨트롤 플레인이 한 대뿐인 클러스터에서 그 노드의 디스크가 죽으면 스냅샷 없이는 클러스터를 처음부터 다시 만들어야 합니다.
- **업그레이드 전**: kubeadm 업그레이드 안내도 업그레이드 전에 중요한 상태를 백업하라고 합니다. → [kubeadm 설치와 업그레이드](./kubeadm.md)
- **CKA 시험**: 오래도록 나온 대표 과제입니다. 엔드포인트와 인증서 경로를 찾는 것까지가 과제입니다.

## 문제점

컨트롤 플레인이 한 대인 클러스터에서 `cp-1`의 디스크가 고장 났다고 합시다. 새 서버에 kubeadm으로 컨트롤 플레인을 다시 세우면 빈 클러스터가 생깁니다. Deployment `ingest-api`도, ConfigMap `ingest-api-config`도, 명령으로 만들어 매니페스트 파일에 없는 Secret `ingest-api-auth`도 없습니다. 매니페스트를 git에 둔 것은 다시 apply하면 되지만 명령으로 만든 것과 누가 언제 바꿨는지 모르는 설정은 돌아오지 않습니다.

이때 etcd 스냅샷이 있으면 클러스터를 스냅샷을 뜬 시점의 상태로 되돌릴 수 있습니다. 그런데 스냅샷이 모든 것을 담지는 않습니다.

<EtcdBackupScope />

그림 왼쪽은 API 서버를 거쳐 저장된 것, 오른쪽은 그 밖에 있는 것입니다.

1. **오브젝트는 들어 있다**: Deployment, Service, ConfigMap, Secret, PVC와 PV의 연결 정보, RBAC, CRD로 만든 오브젝트까지 API로 만든 것은 모두 etcd에 있습니다.
2. **볼륨 안의 데이터는 없다**: PVC `dump-storage`라는 오브젝트는 있지만 그 볼륨에 쌓인 JSON 덤프 파일은 저장소에 있고 etcd에는 없습니다. 볼륨 데이터는 따로 백업합니다. → [Velero 백업](../ecosystem/velero.md)
3. **노드의 파일도 없다**: `/etc/kubernetes/pki`의 CA와 키, 암호화 설정 파일, 컨테이너 이미지는 etcd 밖에 있습니다. 새 서버에서 복구하려면 이것들도 따로 챙겨야 합니다.

그리고 etcd 복구는 클러스터 전체를 한 시점으로 되돌립니다. `rag`의 ConfigMap 하나를 잘못 지웠다고 etcd를 복구하면, 그사이 다른 namespace에서 일어난 배포까지 모두 되돌아갑니다. 오브젝트 하나를 살리는 일은 git의 매니페스트나 Velero 같은 도구로 하고, etcd 복구는 클러스터를 통째로 잃었을 때 씁니다.

## etcd가 담는 것

API 서버는 오브젝트를 `/registry/<자원>/<namespace>/<이름>` 꼴의 키로 etcd에 씁니다. 컨트롤 플레인 노드에서 키만 뽑아 보면 이렇습니다(인증서 옵션은 아래 절에서 설명합니다).

```bash
sudo etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  get /registry --prefix --keys-only | grep '/rag/'
#   /registry/configmaps/rag/ingest-api-config
#   /registry/deployments/rag/agent-api
#   /registry/deployments/rag/ingest-api
#   /registry/persistentvolumeclaims/rag/dump-storage
#   /registry/pods/rag/ingest-api-6f8b9c7d5-q7k2m
#   /registry/secrets/rag/ingest-api-auth
#   /registry/services/specs/rag/ingest-api
#   ...
```

Secret도 같은 곳에 있습니다. 쿠버네티스는 Secret을 base64로 인코딩해 보여 줄 뿐 암호화하지 않으므로, 저장 시 암호화를 따로 켜지 않았다면 스냅샷 파일 안에 `ingest-api-auth`의 계정 값이 그대로 들어 있습니다. 그래서 스냅샷 파일은 비밀번호 파일처럼 다뤄야 합니다.

## 스냅샷 뜨기

백업과 복구는 다른 도구로 다른 자리에서 일어납니다. 스냅샷은 살아 있는 etcd에 네트워크로 붙어 받고, 복구는 etcd가 쓰지 않는 새 디렉터리에 파일로 풀어 놓은 뒤 etcd가 그 디렉터리를 쓰도록 바꿉니다. 아래 그림이 전체 흐름이고 이 절과 다음 절이 그림의 왼쪽에서 오른쪽으로 따라갑니다.

<EtcdBackupRestorePath />

### 엔드포인트와 인증서 경로 찾기

kubeadm의 etcd는 TLS 클라이언트 인증서를 요구합니다. 주소와 인증서 경로를 외울 필요는 없고 etcd 스태틱 파드 매니페스트에서 찾습니다.

```bash
sudo grep -E 'listen-client-urls|cert-file|key-file|trusted-ca-file' /etc/kubernetes/manifests/etcd.yaml
#   - --cert-file=/etc/kubernetes/pki/etcd/server.crt
#   - --key-file=/etc/kubernetes/pki/etcd/server.key
#   - --listen-client-urls=https://127.0.0.1:2379,https://10.0.0.10:2379
#   - --peer-cert-file=/etc/kubernetes/pki/etcd/peer.crt
#   - --peer-key-file=/etc/kubernetes/pki/etcd/peer.key
#   - --peer-trusted-ca-file=/etc/kubernetes/pki/etcd/ca.crt
#   - --trusted-ca-file=/etc/kubernetes/pki/etcd/ca.crt
```

`etcdctl` 옵션과 매니페스트 플래그는 이렇게 짝을 짓습니다.

| etcdctl 옵션 | 매니페스트에서 찾을 플래그 | 예제 값 |
| --- | --- | --- |
| `--endpoints` | `--listen-client-urls` (또는 `--advertise-client-urls`) | `https://127.0.0.1:2379` |
| `--cacert` | `--trusted-ca-file` | `/etc/kubernetes/pki/etcd/ca.crt` |
| `--cert` | `--cert-file` | `/etc/kubernetes/pki/etcd/server.crt` |
| `--key` | `--key-file` | `/etc/kubernetes/pki/etcd/server.key` |

`peer-`가 붙은 플래그는 etcd 멤버끼리 쓰는 것이니 고르지 않습니다. API 서버 매니페스트의 `--etcd-cafile`, `--etcd-certfile`(`apiserver-etcd-client.crt`), `--etcd-keyfile`로도 붙을 수 있습니다. API 서버가 바로 그 인증서로 etcd에 붙기 때문입니다. 매니페스트 파일을 읽을 수 없는 환경이라면 `kubectl -n kube-system describe pod etcd-cp-1`의 Command 부분에 같은 내용이 있습니다.

### snapshot save

```bash
sudo mkdir -p /opt/backup
sudo ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /opt/backup/etcd-20261216-0200.db
#   ... Saved snapshot to /opt/backup/etcd-20261216-0200.db
```

`ETCDCTL_API=3`은 etcdctl 3.4부터 기본값이라 없어도 되지만, 2.x API가 기본이던 아주 옛날 etcdctl에서 `snapshot` 명령이 없다고 나오는 것을 막아 주므로 붙여 둬도 손해는 없습니다. 스냅샷은 살아 있는 멤버 하나에서 뜨고, 뜨는 동안 etcd 성능에 큰 영향을 주지 않습니다.

`cp-1`에 etcdctl이 깔려 있지 않다면 etcd 파드 안의 etcdctl을 쓸 수 있습니다. 파드 안의 경로는 매니페스트의 hostPath로 노드와 이어진 곳만 노드에 남는다는 점을 기억합니다.

```bash
kubectl -n kube-system exec etcd-cp-1 -- etcdctl version
```

### snapshot status: 확인

파일이 생겼다고 끝내지 않고 내용을 확인합니다. 이 일은 etcd에 붙지 않고 파일만 읽으므로 `etcdutl`이 맡습니다.

```bash
sudo etcdutl --write-out=table snapshot status /opt/backup/etcd-20261216-0200.db
#   +----------+----------+------------+------------+---------+
#   |   HASH   | REVISION | TOTAL KEYS | TOTAL SIZE | VERSION |
#   +----------+----------+------------+------------+---------+
#   | 3e5f1c2a |   482193 |       1874 |      18 MB |   3.7.0 |
#   +----------+----------+------------+------------+---------+
```

REVISION은 etcd가 지금까지 처리한 쓰기의 일련번호이고, TOTAL KEYS는 저장된 키 수입니다. 오브젝트가 수천 개인 작은 클러스터라면 키는 수천 개, 크기는 수십 MB 정도입니다. TOTAL KEYS가 0이거나 수십 개뿐이면 엉뚱한 etcd(예: 테스트용 빈 인스턴스)에서 떴을 수 있습니다.

## etcdctl과 etcdutl

두 도구의 역할이 버전에 따라 바뀌었습니다. 예전 자료와 지금 환경이 어긋나는 곳이라 정리해 둡니다.

| | etcdctl | <Term>etcdutl</Term> |
| --- | --- | --- |
| 붙는 대상 | 살아 있는 etcd에 네트워크로 | 디스크의 파일을 직접 |
| 스냅샷 뜨기 | `snapshot save` | 없음 |
| 스냅샷 확인 | 3.5에서 deprecated, 3.6에서 제거 | `snapshot status` |
| 스냅샷 복구 | 3.5에서 deprecated, 3.6에서 제거 | `snapshot restore` |
| 인증서 옵션 | 필요 | 필요 없음 (파일만 다룸) |

```bash
etcdctl version     # etcdctl version: 3.7.0, API version: 3.7
etcdutl version
```

2022년쯤의 CKA 강의와 블로그는 대부분 `ETCDCTL_API=3 etcdctl snapshot restore ...`를 씁니다. 그때의 etcdctl 3.5에서는 경고와 함께 돌았지만 3.6 이상의 etcdctl에서는 그 명령이 없습니다. 반대로 3.5 환경에서는 etcdutl이 깔려 있지 않을 수도 있습니다. 어느 환경이든 먼저 `version`으로 확인하고, 있는 도구를 씁니다. 복구에 쓰는 옵션(`--data-dir`)은 두 도구가 같습니다.

## 복구

새벽 2시에 뜬 스냅샷으로, 오전 10시 30분에 `cp-1`의 etcd를 되돌린다고 합시다. 공식 문서가 권하는 순서는 "API 서버를 모두 멈춘다 → etcd를 복구한다 → API 서버를 다시 띄운다"입니다. 복구 중에 API 서버가 옛 데이터와 새 데이터를 섞어 보는 일을 막기 위해서입니다.

### 1. API 서버 멈추기

```bash
sudo mv /etc/kubernetes/manifests/kube-apiserver.yaml /root/
# 20초쯤 뒤 kubelet이 kube-apiserver 파드를 내림
sudo crictl ps | grep kube-apiserver      # 아무것도 안 나오면 멈춘 것
```

컨트롤 플레인이 여러 대라면 모든 노드에서 멈춥니다. 이 동안에는 kubectl이 되지 않습니다.

### 2. 새 디렉터리에 풀기

```bash
sudo etcdutl snapshot restore /opt/backup/etcd-20261216-0200.db \
  --data-dir /var/lib/etcd-restore
sudo ls /var/lib/etcd-restore           # member 디렉터리가 생김
```

`--data-dir`은 아직 없는 디렉터리여야 하고, etcdutl이 새로 만듭니다. 지금 etcd가 쓰는 `/var/lib/etcd`를 그대로 주면 이미 있다고 거부합니다. 같은 경로에 풀고 싶다면 etcd를 멈추고 옛 디렉터리를 옮긴 뒤 풀어야 하는데, 새 경로에 풀고 매니페스트만 바꾸는 편이 되돌리기도 쉽습니다.

### 3. etcd 매니페스트의 hostPath 바꾸기

etcd 컨테이너는 안에서 늘 `/var/lib/etcd`를 봅니다. 그 경로가 노드의 어느 디렉터리인지는 `volumes`의 hostPath가 정합니다. 그러니 바꿀 곳은 `etcd-data` 볼륨의 `path` 한 줄입니다.

```yaml
# /etc/kubernetes/manifests/etcd.yaml
spec:
  containers:
  - command:
    - etcd
    - --data-dir=/var/lib/etcd          # 컨테이너 안 경로. 그대로 둠
    ...
    volumeMounts:
    - mountPath: /var/lib/etcd
      name: etcd-data
  volumes:
  - hostPath:
      path: /var/lib/etcd-restore       # ← /var/lib/etcd 에서 바꿈
      type: DirectoryOrCreate
    name: etcd-data
```

`--data-dir` 플래그만 `/var/lib/etcd-restore`로 바꾸고 hostPath를 그대로 두면, 컨테이너 안에는 그런 경로가 없으니 etcd가 빈 디렉터리를 새로 만들어 빈 클러스터로 뜹니다. 플래그와 mountPath와 hostPath를 모두 바꾸는 방법도 되지만 고칠 곳이 셋이라 하나를 빠뜨리기 쉽습니다.

저장하면 kubelet이 매니페스트가 바뀐 것을 보고 etcd 파드를 새로 띄웁니다. 1분 가까이 걸릴 수 있습니다.

```bash
watch sudo crictl ps --name etcd        # 새 컨테이너가 Running 으로 남는지
```

### 4. API 서버 되살리기

```bash
sudo mv /root/kube-apiserver.yaml /etc/kubernetes/manifests/
sudo systemctl restart kubelet           # 스케줄러, 컨트롤러 매니저도 새로 읽도록
```

공식 문서는 kube-scheduler, kube-controller-manager, kubelet도 다시 띄워 옛 데이터에 기대지 않게 하라고 권합니다. 복구가 진행되는 동안 이들은 리더 Lease를 잃고 스스로 다시 시작하기도 합니다.

마지막으로 kubeadm이 기억하는 데이터 경로도 맞춰 둡니다. `kube-system`의 `kubeadm-config` ConfigMap에 `etcd.local.dataDir`가 옛 경로로 남아 있으면, 다음 `kubeadm upgrade`가 etcd 매니페스트를 옛 경로로 다시 씁니다.

```bash
kubectl -n kube-system edit cm kubeadm-config
#   etcd:
#     local:
#       dataDir: /var/lib/etcd-restore
```

## 복구 후 확인

etcd가 떴다는 것과 클러스터가 스냅샷 시점으로 돌아왔다는 것을 차례로 확인합니다.

```bash
# etcd 자체
sudo etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key \
  endpoint status -w table          # DB SIZE, RAFT INDEX, IS LEADER

# 클러스터
kubectl get nodes
kubectl get pods -A | grep -v Running        # 아직 안 뜬 것
kubectl -n rag get deploy,cm,secret,pvc
```

되돌아간 것이 무엇인지 시간으로 따져 봅니다. 스냅샷은 02:00, 복구는 10:30입니다.

| 시각 | 일어난 일 | 복구 뒤 |
| --- | --- | --- |
| 01:00 | `ingest-api` 이미지 tag `20261215.231000` 배포 | 남아 있음 |
| 02:00 | 스냅샷 | 이 시점으로 돌아감 |
| 09:00 | `ingest-api` 이미지 tag `20261216.092613` 배포 | 사라짐. Deployment가 01:00의 tag를 가리킴 |
| 09:30 | `kubectl -n rag create secret ... ingest-api-auth` 로 비밀번호 교체 | 사라짐. 옛 비밀번호로 돌아감 |
| 10:00 | 덤프 파일 120개가 `dump-storage`에 쌓임 | 그대로 있음. 볼륨 데이터는 etcd 밖 |

09:00의 배포가 사라졌으니 컨트롤러가 Deployment를 01:00의 tag에 맞추려고 파드를 다시 굴립니다. 09:30에 바꾼 비밀번호도 옛것으로 돌아가므로 EAI 쪽 계정과 어긋납니다. 복구 뒤에는 스냅샷 이후 바뀐 것을 git과 작업 기록에서 찾아 다시 적용해야 합니다. 스냅샷 간격이 짧을수록 다시 할 일이 줄어듭니다.

## 정기 백업과 암호화

손으로 한 번 뜨는 것으로는 부족합니다. 컨트롤 플레인 노드의 cron으로 주기적으로 뜨고, 그 노드 밖으로 옮기고, 암호화합니다. 노드 디스크가 죽는 상황에 대비하는 백업이 같은 디스크에만 있으면 함께 사라집니다.

```bash
# /usr/local/bin/etcd-backup.sh  (cp-1 에서 root 로 실행)
set -euo pipefail
TS=$(date +%Y%m%d-%H%M)
OUT=/var/backups/etcd/etcd-$TS.db
etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save "$OUT"
etcdutl snapshot status "$OUT" -w json > "$OUT.status.json"   # 깨진 파일이면 여기서 실패
age -r "$BACKUP_PUBKEY" -o "$OUT.age" "$OUT" && rm "$OUT"       # 공개 키로 암호화
rclone copy "$OUT.age" backup-remote:etcd/                      # 노드 밖 저장소로
find /var/backups/etcd -name '*.age' -mtime +7 -delete          # 노드에는 7일만
```

```text
# /etc/cron.d/etcd-backup
0 */6 * * * root /usr/local/bin/etcd-backup.sh >> /var/log/etcd-backup.log 2>&1
```

6시간마다 뜨고 7일을 남기면 노드에 28개가 쌓입니다. 하나가 18MB라면 500MB 남짓입니다. 6시간 간격이면 최악의 경우 6시간 치 변경을 다시 해야 한다는 뜻이니, 배포가 잦은 클러스터라면 간격을 줄입니다. 암호화 도구(`age`, `gpg`)와 원격 저장소 도구(`rclone`)는 예시이고, 회사에서 쓰는 것으로 바꿉니다.

암호화는 두 가지로 나눠 생각합니다.

- **스냅샷 파일 암호화**: 위 스크립트처럼 파일 자체를 암호화합니다. 공식 문서도 스냅샷 파일을 암호화하라고 권합니다. 복호화 키는 백업과 다른 곳에 둡니다.
- **저장 시 암호화(encryption at rest)**: API 서버에 `--encryption-provider-config`를 주면 Secret을 etcd에 쓸 때부터 암호화합니다. kubeadm은 이것을 기본으로 켜지 않습니다. 켜 두었다면 스냅샷 속 Secret도 암호문이라 안전하지만 복구할 때 같은 암호화 설정 파일과 키가 없으면 Secret을 읽을 수 없습니다. 그 파일도 백업 목록에 넣습니다.

새 서버에 복구할 때를 생각하면 스냅샷과 함께 `/etc/kubernetes/pki` 전체(특히 `ca.crt`, `ca.key`, `etcd/ca.*`, `sa.key`, `sa.pub`)도 백업합니다. CA가 바뀌면 워커 노드의 kubelet과 기존 kubeconfig가 새 API 서버를 믿지 못하고, `sa.key`가 바뀌면 파드들이 가진 ServiceAccount token이 모두 무효가 됩니다.

## 흔한 실수

- **엔드포인트를 빼먹는다**: `--endpoints`를 주지 않으면 etcdctl은 `127.0.0.1:2379`에 평문으로 붙으려다 `context deadline exceeded`로 끝납니다. https와 인증서 셋을 모두 줍니다.
- **peer 인증서를 쓴다**: `--peer-cert-file`의 `peer.crt`는 멤버끼리 쓰는 것입니다. 클라이언트로는 `server.crt`나 `apiserver-etcd-client.crt`를 씁니다.
- **엉뚱한 호스트에서 뜬다**: 시험과 실무 모두 여러 서버를 ssh로 오갑니다. 백업 파일 경로가 "그 노드의" `/opt/...`인지 확인합니다.
- **etcd가 쓰는 디렉터리에 바로 푼다**: `/var/lib/etcd`에 그대로 풀려다 거부되거나, 지우고 풀다가 원본을 잃습니다. 새 디렉터리에 풉니다.
- **`--data-dir` 플래그만 바꾼다**: hostPath를 그대로 두면 etcd가 빈 디렉터리로 떠서 클러스터가 텅 빈 것처럼 보입니다.
- **복구 뒤 기다리지 않는다**: etcd와 API 서버가 다시 뜨는 데 1분 남짓 걸립니다. 그사이 `kubectl`이 실패한다고 매니페스트를 또 고치면 일이 꼬입니다. `crictl ps`로 컨테이너가 Running으로 남는지 보고 기다립니다.
- **오래된 명령을 그대로 쓴다**: etcd 3.6 이상에서 `etcdctl snapshot restore`는 없는 명령입니다.

## 시험에서는

etcd 백업과 복구는 오랫동안 CKA의 대표 과제였습니다. 2026년 12월 기준 CKA 커리큘럼(v1.37)에는 이 작업이 항목 이름으로 적혀 있지 않고, "클러스터 수명 주기 관리" 같은 넓은 항목에 들어갈 수 있는 정도입니다. 나오지 않을 수도 있지만 나오면 아래 형태가 전형입니다. CKAD 범위는 아닙니다.

> `https://127.0.0.1:2379`에서 도는 etcd의 스냅샷을 `/opt/etcd-backup.db`로 저장하라. CA는 `/etc/kubernetes/pki/etcd/ca.crt`, 클라이언트 인증서와 키는 ... 를 쓰라. 그다음 `/opt/etcd-backup-old.db`로 복구하라.

푸는 순서입니다.

1. 문제가 가리키는 노드로 ssh합니다. 프롬프트의 호스트 이름을 봅니다.
2. 문제에 인증서 경로가 없으면 `/etc/kubernetes/manifests/etcd.yaml`에서 찾습니다.
3. `etcdctl ... snapshot save`로 뜨고 `etcdutl snapshot status`로 확인합니다.
4. 복구는 `etcdutl snapshot restore ... --data-dir /var/lib/etcd-restore`, 매니페스트의 `etcd-data` hostPath 변경, `crictl ps`로 etcd가 다시 뜨는지 확인 순서입니다.
5. `kubectl get pods -A`가 응답하는지 보고 끝냅니다.

`etcdutl`이 없고 `etcdctl`이 3.5라면 `etcdctl snapshot restore`로 같은 옵션을 씁니다. `sudo`가 필요한 경로(인증서, `/var/lib`)가 많으니 `sudo -i`로 root 셸에서 하는 편이 빠릅니다.

## 정리

1. etcd 스냅샷은 API로 만든 모든 오브젝트를 담음
   - Secret도 들어 있어서 저장 시 암호화가 없으면 평문. 파일을 비밀번호처럼 다룸
   - 볼륨 안 데이터, 인증서와 키, 암호화 설정 파일, 이미지는 들어 있지 않음
   - 복구는 클러스터 전체를 한 시점으로 되돌림. 오브젝트 하나를 살리는 데 쓰지 않음
2. 뜨기는 etcdctl, 확인과 복구는 etcdutl
   - 엔드포인트와 `--cacert`, `--cert`, `--key`는 etcd 매니페스트의 `listen-client-urls`, `trusted-ca-file`, `cert-file`, `key-file`에서 찾음
   - etcd 3.6부터 etcdctl의 restore와 status는 없음. kubeadm 1.37의 기본 etcd는 3.7.0
3. 복구 순서
   - API 서버 멈춤 → `etcdutl snapshot restore --data-dir` 새 디렉터리 → 매니페스트 `etcd-data` hostPath 변경 → etcd 재기동 확인 → API 서버 되살림 → `kubeadm-config`의 dataDir 갱신
   - 스냅샷 이후의 변경은 사라지므로 다시 적용해야 함
4. 정기 백업은 노드 밖으로, 암호화해서
   - 간격이 곧 잃을 수 있는 변경의 양. pki 디렉터리와 암호화 설정 파일도 함께 백업

## 퀴즈

<Quiz items={[
  {ask: '스냅샷을 /var/lib/etcd-restore에 풀고 etcd.yaml에서 --data-dir=/var/lib/etcd-restore로 플래그만 바꿨습니다. hostPath는 /var/lib/etcd, mountPath도 /var/lib/etcd 그대로입니다. 어떻게 됩니까?', opts: ['복구된 데이터로 정상 기동한다', '컨테이너 안에 /var/lib/etcd-restore가 없으니 etcd가 빈 데이터 디렉터리로 떠서 클러스터가 빈 것처럼 보인다', 'kubelet이 매니페스트 오류로 etcd를 띄우지 않는다'], ans: 1, why: '컨테이너 안에서 보이는 노드 디렉터리는 hostPath와 mountPath가 정합니다. 노드의 /var/lib/etcd-restore는 컨테이너에 연결되지 않았으므로 etcd는 컨테이너 안에 새 디렉터리를 만들어 빈 상태로 시작합니다. hostPath의 path를 /var/lib/etcd-restore로 바꾸는 것이 고칠 곳 하나로 끝나는 방법입니다.'},
  {ask: '스냅샷은 매일 03:00에 뜹니다. 어느 날 14:00에 복구했다면, 그날 10:00에 kubectl로 만든 Secret과 10:00 이후 PVC에 쌓인 덤프 파일은 각각 어떻게 됩니까?', opts: ['둘 다 사라진다', 'Secret은 사라지고 덤프 파일은 남는다', 'Secret은 남고 덤프 파일은 사라진다'], ans: 1, why: 'Secret은 etcd에 저장된 오브젝트라 03:00 시점으로 돌아가며 사라집니다. 덤프 파일은 PVC가 가리키는 저장소에 있고 etcd에는 없으므로 etcd 복구와 상관없이 그대로 남습니다.'},
  {ask: 'etcdctl version이 3.7.0입니다. 블로그에서 본 ETCDCTL_API=3 etcdctl snapshot restore backup.db --data-dir /var/lib/etcd-new를 실행하면 어떻게 됩니까?', opts: ['정상 복구된다. ETCDCTL_API=3이면 옛 명령도 된다', 'etcd 3.6부터 etcdctl에서 restore가 빠졌으므로 명령이 없다고 실패한다. etcdutl snapshot restore를 써야 한다', '경고만 출력하고 복구된다'], ans: 1, why: 'etcdctl의 snapshot restore와 status는 3.5에서 deprecated였고 3.6에서 제거되었습니다. ETCDCTL_API는 API 버전을 고르는 변수일 뿐 빠진 명령을 되살리지 않습니다. 같은 옵션으로 etcdutl snapshot restore를 씁니다.'},
]} />

## 영상으로 보기

- [\[따배씨\] 01. ETCD Backup&Restore](https://www.youtube.com/watch?v=dv_5WCYS5P8): TTABAE-LEARN, 약 26분

<details>
<summary>더 깊이: 멤버가 여럿일 때의 복구, revision 올리기, 파일 복사로 뜬 스냅샷, 매니지드 쿠버네티스, 참고한 공식 문서</summary>

**멤버가 여럿이면 모든 멤버를 같은 스냅샷에서 새로 만듭니다.** etcd 3대짜리 클러스터를 복구할 때는 같은 스냅샷 파일을 세 노드에 나눠 두고, 노드마다 자기 이름과 주소를 넣어 풉니다. 이렇게 하면 기존 멤버 정보를 버리고 새 클러스터 ID로 시작합니다.

```bash
# cp-1 에서 (cp-2, cp-3 은 --name 과 --initial-advertise-peer-urls 만 바꿈)
etcdutl snapshot restore etcd.db --data-dir /var/lib/etcd-restore \
  --name cp-1 \
  --initial-cluster cp-1=https://10.0.0.10:2380,cp-2=https://10.0.0.11:2380,cp-3=https://10.0.0.12:2380 \
  --initial-cluster-token etcd-restore-20261216 \
  --initial-advertise-peer-urls https://10.0.0.10:2380
```

한 대짜리 kubeadm 클러스터에서 위 본문처럼 `--name` 없이 풀면 멤버 이름이 `default`, peer 주소가 `http://localhost:2380`인 멤버가 만들어집니다. 멤버가 하나뿐이라 그대로 돌지만 나중에 멤버를 늘릴 생각이라면 매니페스트의 `--name`, `--initial-advertise-peer-urls`와 같은 값을 넣어 푸는 편이 깔끔합니다.

**revision 올리기.** 스냅샷으로 되돌리면 etcd의 revision도 과거로 돌아갑니다. 컨트롤러들은 마지막으로 본 revision 이후의 변경을 watch하고 있었으므로, revision이 뒤로 가면 캐시가 어긋날 수 있습니다. etcd 문서는 쿠버네티스에서 복구할 때 `--bump-revision 1000000000 --mark-compacted`를 함께 주어 revision을 크게 건너뛰고 옛 revision을 compaction된 것으로 표시하라고 권합니다. 그러면 기존 watch가 끊기고 클라이언트가 list부터 다시 받습니다.

**파일 복사로 뜬 스냅샷.** etcd가 쓰지 않는 데이터 디렉터리의 `member/snap/db` 파일을 복사해도 스냅샷이 됩니다. 이 파일에는 `snapshot save`가 붙이는 무결성 해시가 없으므로 복구할 때 `--skip-hash-check`가 필요합니다. 돌고 있는 etcd의 db 파일을 복사하면 쓰는 도중의 파일이 될 수 있으니 이 방법은 etcd를 멈춘 상태에서만 씁니다.

**매니지드 쿠버네티스에는 etcd 백업이 없습니다.** EKS, GKE, AKS 같은 매니지드 서비스는 etcd를 사용자에게 보여 주지 않고 클라우드 업체가 백업합니다. 사용자가 할 수 있는 백업은 API로 오브젝트를 내보내고 볼륨 스냅샷을 뜨는 Velero 같은 방식입니다. → [매니지드 쿠버네티스](../ecosystem/managed-kubernetes.md)

**etcd 크기 관리.** etcd는 기본 저장 한도(`--quota-backend-bytes`, 기본 2GB)를 넘으면 쓰기를 거부하고 NOSPACE 경보를 냅니다. 쿠버네티스 API 서버는 주기적으로 compaction을 요청해 옛 revision을 지우지만 지운 공간을 디스크에서 돌려받으려면 `etcdctl defrag`가 필요합니다. 스냅샷 크기가 갑자기 커졌다면 Event나 큰 ConfigMap이 쌓이고 있지 않은지 봅니다.

참고한 공식 문서(2026년 12월 기준)

- etcd 운영(백업, 복구, 매니페스트 hostPath, kubeadm-config dataDir, 스냅샷 암호화 권고): https://kubernetes.io/docs/tasks/administer-cluster/configure-upgrade-etcd/
- etcd 재해 복구(etcdutl restore, --bump-revision, --mark-compacted, 고장 허용): https://etcd.io/docs/v3.6/op-guide/recovery/
- etcd 3.6 발표(etcdctl snapshot restore 제거, etcdutl로 이동): https://etcd.io/blog/2025/announcing-etcd-3.6/
- etcd 3.7 발표: https://etcd.io/blog/2026/announcing-etcd-3.7/
- kubeadm 1.37 기본 etcd 버전(소스 상수 DefaultEtcdVersion 3.7.0-0): https://github.com/kubernetes/kubernetes/blob/release-1.37/cmd/kubeadm/app/constants/constants.go
- 저장 시 암호화: https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/
- kubeadm으로 만든 클러스터의 한계(etcd 데이터 디렉터리 /var/lib/etcd, 정기 백업 권고): https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/create-cluster-kubeadm/
- CKA 커리큘럼(v1.37): https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/

</details>
