---
title: 쿠버네티스에서 Kafka 운영하기 (Strimzi)
sidebar_position: 8
sidebar_custom_props:
  short: Strimzi
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import StrimziPlainRoll from '@site/src/components/viz/infra/kafka/StrimziPlainRoll';
import StrimziRollOrder from '@site/src/components/viz/infra/kafka/StrimziRollOrder';
import Term from '@site/src/components/Term';

<Term>Strimzi</Term>는 Kafka를 쿠버네티스 안에서 돌리고 관리해 주는 <Term>Operator</Term>입니다. 사람이 `Kafka`, `KafkaNodePool`, `KafkaTopic`, `KafkaUser` 같은 리소스(<Term>CRD</Term>)를 YAML로 적어 apply하면, Strimzi가 브로커 파드와 PVC, Service, 인증서, topic, 계정을 그 내용에 맞춰 만들고 고칩니다. CNCF 프로젝트이고 2026년 12월 기준 최신은 Strimzi 1.4.0(12월 14일 출시)이며 Kafka 4.3.x와 4.4.0을 지원합니다. 이 페이지는 namespace `rag`에 Kafka 클러스터 `rag-kafka`를 올려 `ingest-api`와 `indexer`가 붙는 과정을 따라갑니다.

이런 상황에서 쓰입니다.

- **Kafka를 클러스터 안에 직접 띄울 때**: 브로커 3대, topic `docs.ingest`, 앱별 계정을 매니페스트로 관리하고 싶습니다.
- **브로커 설정을 바꾸거나 버전을 올릴 때**: 파드를 한 대씩 다시 띄우는 순서를 사람이 지키지 않아도 되게 하고 싶습니다.
- **브로커를 늘렸는데 새 브로커가 놀 때**: 기존 partition을 옮겨야 합니다.
- **Prometheus로 Kafka를 보고 싶을 때**: 브로커 지표와 consumer lag을 어떻게 내보내는지 알아야 합니다.

## 한계

Kafka 브로커도 결국 고정된 이름과 디스크가 필요한 프로그램이니 [StatefulSet](../workloads/daemonset-statefulset.md)으로 띄우면 될 것 같습니다. 띄우는 것까지는 됩니다. 운영이 문제입니다. 가장 자주 하는 일인 롤링 재시작에서 바로 걸립니다.

<StrimziPlainRoll />

`docs.ingest`의 partition 2는 브로커 셋에 복제본이 하나씩 있고, `min.insync.replicas=2`라서 복제본 둘 이상이 최신이어야 프로듀서의 `acks=all` 쓰기가 성공합니다(복제와 ISR은 [복제와 KRaft](./replication-kraft.md)). 설정을 바꿔 롤링 재시작을 시작하면 StatefulSet은 `kafka-2`, `kafka-1`, `kafka-0` 순으로 파드를 하나씩 다시 띄웁니다. 다음 파드로 넘어가는 기준은 readiness probe 하나입니다.

그림 위쪽이 그때 생기는 일입니다. 다시 뜬 `kafka-2`는 포트가 열려 Ready가 되지만 내려가 있던 동안 쌓인 메시지를 아직 따라잡는 중이라 ISR에 들지 못했습니다. StatefulSet은 이것을 모르고 `kafka-1`을 내립니다. 이제 최신 복제본은 `kafka-0` 하나뿐이고 ISR 1개는 `min.insync.replicas` 2보다 작습니다. 이 순간 `ingest-api`의 쓰기는 `NOT_ENOUGH_REPLICAS`로 실패합니다. 아래쪽처럼 "다음 브로커를 내려도 모든 partition의 ISR이 2 이상 남는가"를 확인한 뒤 넘어가야 하는데, 쿠버네티스는 Kafka 내부 상태를 모릅니다.

StatefulSet으로 직접 운영하면 이 밖에도 사람이 챙길 것이 많습니다.

- **브로커마다 주소가 따로 필요합니다.** 클라이언트는 처음 접속한 브로커에서 partition별 leader 목록을 받아 각 leader에 직접 붙습니다. Service 하나 뒤로 브로커를 숨기면 엉뚱한 브로커에 붙어 실패합니다. 브로커마다 `advertised.listeners`를 맞게 적어야 합니다.
- **인증서와 계정**: 브로커 간 TLS 인증서를 만들고 만료 전에 바꾸고 앱별 계정과 ACL을 관리해야 합니다.
- **topic 설정**: partition 수와 보관 기간을 누가 언제 바꿨는지 Git에 남지 않습니다.

Strimzi는 이 지식을 코드로 가진 Operator입니다.

## Strimzi의 구성

Strimzi를 설치하면 Cluster Operator 파드 하나가 뜹니다. 이것이 리소스를 지켜보다가 실제 상태를 맞춥니다. `Kafka` 리소스에 `entityOperator`를 적으면 Topic Operator와 User Operator가 함께 떠서 `KafkaTopic`, `KafkaUser`를 맡습니다.

| 리소스 | 무엇을 적나 | Strimzi가 만드는 것 |
|---|---|---|
| `Kafka` | 버전, 리스너, 브로커 공통 설정, 부가 구성요소 | Service, 인증서 Secret, ConfigMap, Cruise Control 등 |
| `KafkaNodePool` | 노드 묶음 하나의 역할(controller/broker), 대수, 디스크, 자원 | 파드와 PVC |
| `KafkaTopic` | topic 이름, partition 수, 복제 수, 설정 | Kafka 안의 topic |
| `KafkaUser` | 인증 방식과 ACL | Kafka 계정과 접속 정보 Secret |
| `KafkaConnect`, `KafkaConnector` | Connect 클러스터와 커넥터 | Connect 파드와 커넥터([Kafka Connect와 CDC](./connect-cdc.md)) |
| `KafkaRebalance` | partition 재배치 요청 | Cruise Control이 만든 재배치 계획과 실행 |

몇 가지는 버전에 따라 달라졌으니 블로그 글을 볼 때 주의합니다.

- **KRaft만 지원합니다.** Strimzi 0.46부터 ZooKeeper 기반 클러스터를 지원하지 않습니다. 메타데이터는 controller 역할의 노드들이 직접 관리합니다([복제와 KRaft](./replication-kraft.md)).
- **노드 풀이 기본입니다.** 0.48부터 `strimzi.io/node-pools`, `strimzi.io/kraft` annotation이 필요 없고 붙어 있어도 무시됩니다.
- **API 버전은 `kafka.strimzi.io/v1`만 됩니다.** 1.0.0에서 `v1beta2`가 빠졌습니다. 예전 글의 `v1beta2` 매니페스트는 그대로 apply되지 않습니다.
- **StatefulSet을 쓰지 않습니다.** 파드는 Strimzi 자체 리소스인 `StrimziPodSet`이 관리합니다. 파드마다 설정이 다르고 재시작 순서를 Operator가 정해야 하기 때문입니다.

설치는 공식 빠른 시작대로 하면 됩니다. Operator는 `strimzi` namespace에 두고 `rag`를 지켜보게 합니다.

```bash
kubectl create namespace strimzi
kubectl create -f 'https://strimzi.io/install/latest?namespace=strimzi' -n strimzi
# 기본 설치는 자기 namespace만 지켜본다. rag를 보게 하려면
# Deployment strimzi-cluster-operator의 STRIMZI_NAMESPACE를 rag로 바꾸고 rag에 RoleBinding을 만든다
```

Helm 차트(`oci://quay.io/strimzi-helm/strimzi-kafka-operator`)로도 설치할 수 있고 지켜볼 namespace는 차트 값으로 줍니다. Strimzi 1.3부터 Kubernetes 1.32 이상이 필요합니다.

## Kafka와 KafkaNodePool

`rag-kafka`는 controller 3대와 broker 3대로 나눕니다. 작은 클러스터에서는 한 노드가 두 역할을 겸하게 할 수도 있지만 나누면 브로커를 재시작하거나 늘릴 때 메타데이터 쪽이 흔들리지 않습니다.

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaNodePool
metadata:
  name: controller
  namespace: rag
  labels: {strimzi.io/cluster: rag-kafka}      # 어느 Kafka에 속하는지
spec:
  replicas: 3
  roles: [controller]
  storage:
    type: jbod
    volumes:
      - {id: 0, type: persistent-claim, size: 20Gi, kraftMetadata: shared, deleteClaim: false}
  resources:
    requests: {cpu: 500m, memory: 2Gi}
    limits: {memory: 2Gi}
---
apiVersion: kafka.strimzi.io/v1
kind: KafkaNodePool
metadata:
  name: broker
  namespace: rag
  labels: {strimzi.io/cluster: rag-kafka}
spec:
  replicas: 3
  roles: [broker]
  storage:
    type: jbod
    volumes:
      - {id: 0, type: persistent-claim, size: 100Gi, class: fast-ssd, kraftMetadata: shared, deleteClaim: false}
  resources:
    requests: {cpu: "1", memory: 4Gi}
    limits: {memory: 4Gi}
---
apiVersion: kafka.strimzi.io/v1
kind: Kafka
metadata:
  name: rag-kafka
  namespace: rag
spec:
  kafka:
    version: 4.4.0
    metadataVersion: 4.4-IV2
    listeners:
      - name: tls
        port: 9093
        type: internal
        tls: true
        authentication: {type: scram-sha-512}
    authorization:
      type: simple
      superUsers: [ops-admin]
    config:
      default.replication.factor: 3
      min.insync.replicas: 2
      offsets.topic.replication.factor: 3
      transaction.state.log.replication.factor: 3
      transaction.state.log.min.isr: 2
  entityOperator:
    topicOperator: {}
    userOperator: {}
  cruiseControl: {}
```

apply하고 준비될 때까지 기다립니다.

```bash
kubectl -n rag apply -f rag-kafka.yaml
kubectl -n rag wait kafka/rag-kafka --for=condition=Ready --timeout=600s
kubectl -n rag get kafka,kafkanodepool,strimzipodset,pods,pvc
```

파드 이름은 `<클러스터>-<노드 풀>-<노드 ID>` 꼴이라 `rag-kafka-controller-0`처럼 됩니다. 노드 ID는 클러스터 전체에서 겹치지 않게 매기므로 broker 풀은 `rag-kafka-broker-3`부터 시작할 수 있습니다. 클라이언트가 붙을 주소는 `rag-kafka-kafka-bootstrap.rag.svc:9093`입니다. 이 bootstrap Service로 처음 붙은 뒤에는 브로커별 주소로 각 leader에 직접 붙는데, 그 주소를 Strimzi가 headless Service와 `advertised.listeners`로 맞춰 둡니다.

### 스토리지: JBOD와 PVC

`storage.type`은 세 가지입니다. `ephemeral`은 emptyDir라 파드가 다시 뜨면 데이터가 사라지니 시험용입니다. `persistent-claim`은 볼륨 하나, `jbod`는 볼륨 여러 개를 붙입니다. <Term>JBOD</Term>(just a bunch of disks)는 디스크를 RAID로 묶지 않고 따로 붙여 Kafka가 partition을 디스크마다 나눠 두게 하는 방식입니다. 볼륨이 하나여도 `jbod`로 적어 두면 나중에 `id: 1` 볼륨을 더 붙일 수 있습니다. `kraftMetadata: shared`는 KRaft 메타데이터 로그를 어느 볼륨에 둘지 정합니다.

PVC 이름은 `data-<볼륨 ID>-<파드 이름>`이라 `data-0-rag-kafka-broker-3`입니다. 크기는 이렇게 어림합니다(메시지 크기는 설명용 값).

- 하루 이벤트 5만 건 × 평균 8KB(본문 포함) = 하루 400MB
- 보관 7일 = 2.8GB, 복제 3벌 = 클러스터 전체 8.4GB, 브로커당 약 2.8GB
- Debezium 첫 스냅샷 20만 건 × 8KB = 1.6GB(브로커당 1.6GB)가 한 번 더해짐

브로커당 100Gi면 많이 남습니다. 디스크를 정하는 진짜 기준은 "얼마나 지난 메시지까지 다시 처리할 수 있어야 하나"입니다. `retention.ms`가 7일이면 일주일 전 시점으로 offset을 돌려 다시 색인할 수 있고 8일 전은 이미 지워져 없습니다([모니터링과 장애 대응](./kafka-troubleshooting.md)의 재처리). 그리고 누군가 보관 기간을 무제한(`-1`)으로 둔 topic 하나가 디스크를 채우는 일이 흔하니, 남는 공간은 사고 여유로 둡니다.

크기는 늘릴 수만 있습니다. `size`를 키우면 StorageClass가 `allowVolumeExpansion: true`일 때 Strimzi가 PVC를 늘립니다. 줄이려면 새 볼륨을 붙여 partition을 옮긴 뒤 옛 볼륨을 빼야 합니다. `deleteClaim: false`(기본값)는 `Kafka` 리소스를 지워도 PVC를 남깁니다. 실수로 클러스터를 지웠을 때 데이터를 되살릴 마지막 길이니 바꾸지 않습니다. PVC와 StorageClass는 [스토리지 심화](../cluster/storage-deep.md)에 있습니다.

## 리스너와 접속

리스너는 브로커가 클라이언트를 받는 입구입니다. 위 예제는 클러스터 안에서만 쓰는 `internal` 리스너 하나를 TLS와 SCRAM-SHA-512 인증으로 열었습니다. 리스너마다 `type`을 고릅니다.

| type | 쓰는 곳 |
|---|---|
| `internal` | 클러스터 안. headless Service로 브로커 파드에 붙음 |
| `cluster-ip` | 클러스터 안. 브로커마다 ClusterIP Service |
| `nodeport`, `loadbalancer` | 클러스터 밖 |
| `tlsroute` | 클러스터 밖. Gateway API의 TLSRoute |
| `ingress` | 클러스터 밖. Ingress NGINX용이며 deprecated, `tlsroute`를 권장 |
| `route` | OpenShift 전용 |

`tls: true`면 브로커가 Strimzi의 cluster CA로 서명한 인증서를 씁니다. 클라이언트는 이 CA를 믿어야 하는데, CA 인증서는 Secret `rag-kafka-cluster-ca-cert`의 `ca.crt`에 있습니다. CA는 기본으로 Strimzi가 만들고 주기적으로 갱신하며 인증서가 바뀌면 브로커를 롤링 재시작합니다.

앱 계정은 `KafkaUser`로 만듭니다. `indexer`는 `docs.ingest`를 읽고 그룹 `indexer`로 offset을 커밋하고 DLQ에 씁니다.

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaUser
metadata:
  name: indexer
  namespace: rag
  labels: {strimzi.io/cluster: rag-kafka}
spec:
  authentication: {type: scram-sha-512}
  authorization:
    type: simple
    acls:
      - resource: {type: topic, name: docs.ingest, patternType: literal}
        operations: [Describe, Read]
      - resource: {type: group, name: indexer, patternType: literal}
        operations: [Read]
      - resource: {type: topic, name: docs.ingest.dlq, patternType: literal}
        operations: [Describe, Write]
```

User Operator가 같은 이름의 Secret `indexer`를 만들고 비밀번호(`password`)와 JAAS 설정 한 줄(`sasl.jaas.config`)을 넣습니다. `indexer` Deployment는 이 Secret과 CA Secret을 받아 붙습니다.

```python
from confluent_kafka import Consumer

consumer = Consumer({
    "bootstrap.servers": "rag-kafka-kafka-bootstrap.rag.svc:9093",
    "security.protocol": "SASL_SSL",
    "sasl.mechanism": "SCRAM-SHA-512",
    "sasl.username": "indexer",
    "sasl.password": os.environ["KAFKA_PASSWORD"],   # Secret indexer의 password
    "ssl.ca.location": "/certs/ca.crt",              # Secret rag-kafka-cluster-ca-cert 마운트
    "group.id": "indexer",
    "enable.auto.commit": False,
})
```

`ingest-api`는 같은 방식으로 `docs.ingest`에 `Write` 권한만 가진 계정을 씁니다. 운영자용 `ops-admin`은 `superUsers`에 넣어 ACL과 상관없이 모든 일을 할 수 있게 했습니다.

## KafkaTopic

topic도 매니페스트로 둡니다. Git에 남으니 누가 언제 partition을 늘렸는지 보입니다.

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaTopic
metadata:
  name: docs.ingest
  namespace: rag
  labels: {strimzi.io/cluster: rag-kafka}
spec:
  partitions: 6
  replicas: 3
  config:
    retention.ms: 604800000        # 7일
    min.insync.replicas: 2
```

리소스 이름이 곧 topic 이름입니다. 쿠버네티스 이름에 쓸 수 없는 글자(`_`, 대문자)가 든 topic은 리소스 이름을 따로 짓고 `spec.topicName`에 실제 이름을 적습니다. Topic Operator는 `KafkaTopic`을 기준으로 삼아서 `kafka-configs.sh`로 직접 바꾼 설정은 되돌립니다. partition 수를 줄이면 Kafka가 허용하지 않으므로 리소스 status에 `PartitionDecreaseException`이 남고 실제 topic은 그대로입니다.

```bash
kubectl -n rag get kafkatopic docs.ingest -o jsonpath='{.status.conditions}'
```

## 롤링 업데이트를 Operator가 하는 방식

`spec.kafka.config`의 값 중 재시작이 필요한 것을 바꾸거나, Kafka 버전·이미지·자원·인증서가 바뀌면 Cluster Operator가 파드를 하나씩 다시 띄웁니다. 순서와 기준은 이렇습니다.

1. controller 파드부터, 그다음 broker 파드 순서입니다. 각 묶음 안에서는 준비되지 않은 파드를 먼저 처리합니다.
2. KRaft의 active controller(지금 메타데이터를 쓰는 leader)는 controller 중 맨 마지막입니다. leader 선출이 여러 번 일어나지 않게 하려는 것입니다. controller는 다시 띄워도 quorum이 유지되는지 확인합니다.
3. broker는 다시 띄우기 전에 "이 브로커를 내려도 모든 partition의 ISR이 `min.insync.replicas` 이상 남는가"를 확인합니다. 아니면 목록 뒤로 미루고 다른 파드를 봅니다.
4. 한 번에 한 파드씩, 다시 뜬 파드가 Ready가 된 뒤에 다음으로 넘어갑니다.

<StrimziRollOrder />

그림에서 step을 넘기며 보면 3번 규칙이 실제로 작동하는 지점이 있습니다. `broker-3`이 다시 뜬 직후 `docs.ingest`의 partition 1은 ISR이 `{4, 5}` 둘뿐입니다. 이때 `broker-4`를 내리면 ISR이 1이 되므로 Operator는 기다립니다. `broker-3`이 따라잡아 ISR이 `{3, 4, 5}`가 된 뒤에야 `broker-4`를 내립니다. 앞의 StatefulSet 그림과 다른 점이 이것입니다.

이 확인은 topic 설정이 맞을 때만 의미가 있습니다. `replicas: 3`, `min.insync.replicas: 2`면 한 대씩 내려도 쓰기가 계속됩니다. `replicas: 2`, `min.insync.replicas: 2`인 topic이 있으면 어느 브로커도 내릴 수 없어 롤링이 멈춥니다. `replicas: 1`인 topic은 그 브로커가 내려간 동안 읽기도 쓰기도 안 됩니다.

사람이 특정 파드만 다시 띄우고 싶을 때는 파드를 지우지 말고 annotation을 답니다. 다음 조정 때 Operator가 같은 규칙으로 처리합니다.

```bash
kubectl -n rag annotate pod rag-kafka-broker-4 strimzi.io/manual-rolling-update="true"
```

Strimzi는 PodDisruptionBudget도 만들어 노드 drain 같은 자발적 중단에서 브로커가 한꺼번에 빠지지 않게 합니다. 업그레이드 순서는 Operator 먼저, 그다음 `spec.kafka.version`, 마지막에 `metadataVersion`입니다. 각 단계가 롤링 재시작을 일으킵니다.

## Cruise Control로 partition 재배치

브로커를 늘려도 기존 partition은 저절로 옮겨 가지 않습니다. `docs.ingest`(partition 6 × 복제 3 = 복제본 18개)만 있는 클러스터를 예로 봅니다.

- 브로커 3대: 브로커마다 복제본 6개, leader 2개씩
- broker 풀 `replicas`를 4로 늘린 직후: 새 브로커는 복제본 0개. 새로 만드는 topic만 받음
- 재배치 후: 18 ÷ 4 = 4.5라서 4개나 5개씩, leader는 1~2개씩

Strimzi는 <Term>Cruise Control</Term>을 붙여 이 계획을 세우고 실행합니다. `Kafka`에 `cruiseControl: {}`을 두고 `KafkaRebalance`를 만들면 Cruise Control이 디스크·네트워크·leader 분포 같은 목표를 보고 옮길 계획(proposal)을 냅니다.

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaRebalance
metadata:
  name: add-broker-6
  namespace: rag
  labels: {strimzi.io/cluster: rag-kafka}
spec:
  mode: add-brokers
  brokers: [6]
```

```bash
kubectl -n rag get kafkarebalance add-broker-6        # ProposalReady가 될 때까지
kubectl -n rag describe kafkarebalance add-broker-6   # 옮길 복제본 수, 옮길 데이터 양
kubectl -n rag annotate kafkarebalance add-broker-6 strimzi.io/rebalance="approve"
```

사람이 계획을 보고 `approve`를 달아야 실행됩니다. 옮기는 양을 미리 봅니다. partition 하나가 브로커당 약 0.47GB(2.8GB ÷ 6)라면 새 브로커로 복제본 4~5개, 약 2GB가 복사됩니다. 복사는 브로커 사이 네트워크와 디스크를 쓰므로 한가한 시간에 합니다.

노드 풀 `replicas`를 바꿀 때마다 자동으로 재배치하게 할 수도 있습니다. `spec.cruiseControl.autoRebalance`에 `add-brokers`, `remove-brokers` 모드를 적으면, 늘린 뒤에는 새 브로커로 옮기고 줄이기 전에는 빼낼 브로커를 비웁니다. 1.4.0에는 불균형을 감지하면 재배치하는 기능도 생겼지만 early access라 운영에 쓰지 말라고 안내합니다.

## 모니터링 연결

브로커 지표는 JMX로 나오고 Strimzi가 이를 Prometheus 형식으로 바꿔 내놓습니다. 방법은 둘입니다.

- `metricsConfig.type: jmxPrometheusExporter`: JMX Exporter 규칙을 ConfigMap으로 줍니다. Strimzi 저장소의 `examples/metrics/kafka-metrics.yaml`을 그대로 쓰는 경우가 많습니다.
- `metricsConfig.type: strimziMetricsReporter`: Strimzi가 만든 Kafka 지표 리포터로, `allowList`에 고를 지표를 정규식으로 적습니다.

```yaml
spec:
  kafka:
    metricsConfig:
      type: jmxPrometheusExporter
      valueFrom:
        configMapKeyRef: {name: kafka-metrics, key: kafka-metrics-config.yml}
  extraMetrics:                 # consumer lag (1.4.0부터, kafkaExporter 대체)
    groupRegex: ".*"
    topicRegex: ".*"
    prometheusEndpoint: {}
```

consumer lag은 브로커 JMX에 없습니다. 1.4.0에서 `spec.extraMetrics`(Extra Metrics)가 생겼고 이전의 `spec.kafkaExporter`는 deprecated입니다. 지표 이름(`kafka_consumergroup_lag` 등)은 Kafka Exporter와 같아 기존 대시보드를 그대로 쓸 수 있습니다. 다만 `topicRegex: orders`가 Kafka Exporter에서는 `orders-eu`까지 맞았지만 Extra Metrics에서는 정확히 `orders`만 맞는 식으로 정규식 해석이 다릅니다.

Prometheus가 이 파드들을 긁어 가게 하는 것은 Prometheus Operator의 PodMonitor입니다. Strimzi 예제의 `kafka-resources-metrics` PodMonitor는 label `strimzi.io/kind`가 `Kafka`, `KafkaConnect`인 파드의 `tcp-prometheus` 포트를 긁습니다. kube-prometheus-stack을 쓴다면 PodMonitor에 릴리스 label을 붙여야 하는 점은 [Prometheus와 Grafana](../ecosystem/prometheus.md)와 같습니다. 무엇을 보고 언제 경보를 울릴지는 [모니터링과 장애 대응](./kafka-troubleshooting.md)에서 다룹니다.

## 매니지드 대안

직접 운영하는 대신 클라우드 서비스를 쓸 수도 있습니다.

- **Amazon MSK**: AWS의 Kafka 서비스. 브로커를 직접 고르는 Provisioned, 용량을 신경 쓰지 않는 Serverless가 있고 MSK Connect로 커넥터도 돌립니다.
- **Confluent Cloud**: Kafka를 만든 사람들이 세운 회사의 서비스. Connect 커넥터, 스키마 레지스트리 같은 주변 기능까지 함께 줍니다.

나누는 기준은 운영할 사람과 데이터 위치입니다. 브로커 업그레이드, 디스크 증설, 장애 브로커 교체를 맡을 사람이 없으면 매니지드가 낫습니다. 데이터가 사내망 밖으로 나가면 안 되거나 이미 쿠버네티스를 운영하는 팀이라면 Strimzi가 맞습니다. 하루 5만 건 규모라면 어느 쪽이든 브로커 성능은 문제가 되지 않습니다. 매니지드 쿠버네티스 일반은 [매니지드 쿠버네티스](../ecosystem/managed-kubernetes.md)에 있습니다.

## 흔한 실수

- **블로그의 `v1beta2` 매니페스트를 그대로 씀**: Strimzi 1.x는 `kafka.strimzi.io/v1`만 받습니다. ZooKeeper 설정이 든 예제도 지금은 쓸 수 없습니다.
- **파드나 StrimziPodSet을 직접 고침**: Operator가 다음 조정에서 되돌립니다. `Kafka`와 `KafkaNodePool`을 고칩니다. 파드를 `kubectl delete`로 지우면 ISR 확인 없이 내려갑니다. 재시작은 annotation으로 합니다.
- **`kafka-topics.sh`로 topic을 만듦**: `KafkaTopic` 없이 만든 topic은 Git에 없고 같은 이름의 `KafkaTopic`을 나중에 만들면 그 내용으로 덮입니다.
- **`replicas: 2`, `min.insync.replicas: 2`인 topic**: 브로커를 하나도 내릴 수 없어 롤링 업데이트가 멈춥니다.
- **`deleteClaim: true`**: `Kafka`를 지우면 데이터도 함께 사라집니다.
- **볼륨 확장이 안 되는 StorageClass**: `size`를 늘려도 PVC가 커지지 않습니다. 처음부터 `allowVolumeExpansion`을 확인합니다.
- **클라이언트가 CA를 모름**: `tls: true` 리스너에 붙으면서 `ssl.ca.location`을 주지 않아 `SSL handshake failed`가 납니다.
- **`ingress` 타입으로 외부 노출**: deprecated입니다. Gateway API를 쓰면 `tlsroute`를 씁니다([Ingress와 Gateway API](../cluster/ingress-gateway.md)).

## 확인 명령

```bash
# 리소스 상태와 조건
kubectl -n rag get kafka,kafkanodepool,kafkatopic,kafkauser
kubectl -n rag get kafka rag-kafka -o jsonpath='{.status.conditions}'
kubectl -n strimzi logs deploy/strimzi-cluster-operator --tail=100 | grep -i rag-kafka

# Operator가 파드를 재시작한 기록과 이유(ConfigChangeRequiresRestart, CaCertRenewed 등)
kubectl -n rag get events --field-selector reportingController=strimzi.io/cluster-operator
```

Kafka CLI는 클러스터 안의 임시 파드에서 돌립니다. 위 예제는 인증이 켜진 리스너뿐이라 CA와 `ops-admin` 계정을 파드에 넣습니다. 다음 페이지의 명령도 이 파드를 씁니다.

```yaml
apiVersion: v1
kind: Pod
metadata: {name: kafka-cli, namespace: rag}
spec:
  restartPolicy: Never
  containers:
    - name: cli
      image: quay.io/strimzi/kafka:1.4.0-kafka-4.4.0
      command: ["sleep", "infinity"]
      volumeMounts:
        - {name: ca, mountPath: /certs, readOnly: true}
        - {name: admin, mountPath: /admin, readOnly: true}
  volumes:
    - name: ca
      secret: {secretName: rag-kafka-cluster-ca-cert}
    - name: admin
      secret: {secretName: ops-admin}
```

```bash
kubectl -n rag exec kafka-cli -- sh -c 'cat > /tmp/admin.properties <<EOF
security.protocol=SASL_SSL
sasl.mechanism=SCRAM-SHA-512
sasl.jaas.config=$(cat /admin/sasl.jaas.config)
ssl.truststore.type=PEM
ssl.truststore.location=/certs/ca.crt
EOF'

kubectl -n rag exec kafka-cli -- bin/kafka-topics.sh \
  --bootstrap-server rag-kafka-kafka-bootstrap:9093 --command-config /tmp/admin.properties \
  --describe --topic docs.ingest
```

다 쓰면 `kubectl -n rag delete pod kafka-cli`로 지웁니다.

## 정리

1. Strimzi는 Kafka용 Operator. `Kafka`, `KafkaNodePool`, `KafkaTopic`, `KafkaUser`를 적으면 파드·PVC·Service·인증서·topic·계정을 맞춤
   - 2026년 12월 기준 1.4.0, Kafka 4.3.x·4.4.0, API는 `kafka.strimzi.io/v1`만, KRaft만 지원
2. StatefulSet으로 직접 띄우면 롤링 재시작이 ISR을 모르고 브로커별 주소·인증서·topic 설정을 사람이 챙겨야 함
3. 노드 풀로 controller와 broker를 나누고 스토리지는 `jbod` + `persistent-claim`. 크기는 재처리할 기간(retention)으로 정하고 늘리기만 가능
4. 리스너는 `internal`(클러스터 안)과 `nodeport`·`loadbalancer`·`tlsroute`(밖). TLS면 클라이언트가 `rag-kafka-cluster-ca-cert`의 CA를 믿어야 함
5. 롤링 순서: controller → broker, active controller는 마지막, broker는 ISR이 `min.insync.replicas` 밑으로 떨어지지 않을 때만
6. 브로커를 늘려도 partition은 그대로. Cruise Control `KafkaRebalance`로 계획을 보고 approve하거나 autoRebalance를 켬
7. 지표는 `metricsConfig`(JMX Exporter 또는 Metrics Reporter), consumer lag은 1.4.0의 `extraMetrics`, 수집은 PodMonitor
8. 운영 인력이 없으면 MSK·Confluent Cloud 같은 매니지드를 검토

## 퀴즈

<Quiz items={[
  {ask: 'broker 3대, topic의 replicas 3, min.insync.replicas 2입니다. 설정 변경으로 Strimzi가 롤링 재시작 중이고, 방금 다시 뜬 broker-3이 아직 따라잡지 못해 어떤 partition의 ISR이 {4, 5}입니다. Operator는 다음에 무엇을 합니까?', opts: ['broker-4를 바로 재시작한다. broker-3이 Ready이기 때문이다', 'broker-4와 broker-5 재시작을 미루고 broker-3이 ISR에 돌아올 때까지 기다린다', 'broker-3을 다시 재시작한다'], ans: 1, why: 'broker-4나 broker-5를 내리면 그 partition의 ISR이 1이 되어 min.insync.replicas 2보다 작아집니다. Operator는 이런 파드를 목록 뒤로 미루고, broker-3이 따라잡아 ISR이 {3, 4, 5}가 된 뒤에 다음 브로커를 재시작합니다.'},
  {ask: 'docs.ingest(partition 6, 복제 3)만 있는 브로커 3대 클러스터에 broker 풀 replicas를 4로 늘렸습니다. 아무것도 더 하지 않으면 새 브로커에는 docs.ingest의 복제본이 몇 개 있습니까?', opts: ['0개', '4~5개', '6개'], ans: 0, why: '기존 partition은 저절로 옮겨 가지 않습니다. 새 브로커는 새로 만드는 topic만 받습니다. KafkaRebalance(mode add-brokers)로 계획을 승인하거나 autoRebalance를 켜면 18 ÷ 4 = 4.5라서 4~5개씩 나뉩니다.'},
  {ask: '하루 400MB씩 쌓이는 topic의 retention.ms를 7일로 두었습니다. 9일 전에 배포한 청킹 버그를 오늘 발견해 그날부터 다시 색인하려 합니다. 어떻게 됩니까?', opts: ['--reset-offsets --to-datetime으로 9일 전부터 다시 읽을 수 있다', '7일보다 오래된 메시지는 이미 지워져 Kafka만으로는 9일 전부터 다시 읽을 수 없다', 'replicas가 3이라 다른 브로커에 남아 있다'], ans: 1, why: 'retention은 복제본 모두에 똑같이 적용되므로 7일이 지난 세그먼트는 어느 브로커에도 없습니다(세그먼트 단위로 지워 조금 더 남을 수는 있습니다). 재처리할 수 있는 기간이 곧 retention이므로 디스크 크기는 이 기간을 기준으로 정합니다. 그보다 오래된 것은 원천에서 다시 받아야 합니다.'},
]} />

<details>
<summary>더 깊이: StrimziPodSet, controller 수, Drain Cleaner, 디스크 보호 quota, 참고한 문서</summary>

**StrimziPodSet.** StatefulSet은 모든 파드가 같은 template을 공유하고 번호 순서대로만 바꿉니다. Kafka는 노드 풀마다 역할·자원·디스크가 다르고 재시작 순서를 ISR과 quorum 상태로 정해야 합니다. 그래서 Strimzi는 파드를 하나씩 정의할 수 있는 자체 리소스 `StrimziPodSet`을 쓰고 어떤 파드를 언제 지우고 만들지는 Cluster Operator가 정합니다. `kubectl get strimzipodset`으로 보이지만 직접 고칠 대상은 아닙니다.

**controller 수.** KRaft controller는 과반이 살아 있어야 메타데이터를 쓸 수 있습니다. 3대면 2대, 5대면 3대가 필요하니 견디는 고장 수는 각각 1대, 2대입니다. 롤링 재시작 중에는 이미 1대가 내려가 있으므로, 3대 구성에서 그 순간 다른 controller까지 고장 나면 메타데이터 변경(leader 선출, topic 생성)이 멈춥니다. 이 규모라면 3대로 충분하고 노드 장애와 재시작이 겹치는 것까지 견뎌야 하면 5대를 둡니다.

**Drain Cleaner.** 노드를 drain하면 쿠버네티스가 Eviction API로 파드를 내보냅니다. 이 경로는 Strimzi의 ISR 확인을 거치지 않습니다. Strimzi Drain Cleaner는 Kafka 파드에 대한 eviction 요청을 가로채 거절하고 대신 파드에 `strimzi.io/manual-rolling-update` annotation을 달아 Operator가 같은 규칙으로 옮기게 합니다(기본 모드 기준). 노드 업그레이드가 잦은 매니지드 쿠버네티스에서 쓸모가 있습니다.

**디스크 보호 quota.** `spec.kafka.quotas`에 `type: strimzi`를 두고 `minAvailableBytesPerVolume`(또는 `minAvailableRatioPerVolume`)를 주면, 볼륨의 남은 공간이 그 아래로 내려갈 때 프로듀서를 늦춥니다. 디스크가 완전히 차서 브로커가 멈추는 것보다는 쓰기가 느려지는 편이 낫습니다. 운영자 계정은 `excludedPrincipals`로 빼 둡니다.

**인증서 갱신.** cluster CA와 clients CA는 기본 유효 기간이 지나기 전에 Operator가 갱신하고 그때 롤링 재시작이 일어납니다. 갱신 시각을 업무 외 시간으로 묶으려면 `Kafka`의 `maintenanceTimeWindows`에 cron 식을 적습니다. 1.3부터는 cert-manager로 인증서를 발급하는 기능이 early access로 들어왔습니다([cert-manager](../ecosystem/cert-manager.md)).

참고한 문서 (2026년 12월 확인, Strimzi 1.4.0 기준)

- Strimzi 다운로드와 지원 Kafka 버전: https://strimzi.io/downloads/
- Strimzi 릴리스 노트(1.4.0, 1.3.x, 1.2.0): https://github.com/strimzi/strimzi-kafka-operator/releases
- Strimzi CHANGELOG(0.46 ZooKeeper 제거, 0.48 노드 풀 기본, 1.0.0 v1 API, 1.4.0 extraMetrics): https://github.com/strimzi/strimzi-kafka-operator/blob/main/CHANGELOG.md
- Deploying and Managing Strimzi(리스너, 스토리지, Cruise Control, 메트릭, quota): https://strimzi.io/docs/operators/latest/deploying
- Strimzi 빠른 시작: https://strimzi.io/quickstarts/
- 예제 매니페스트(kafka-persistent, kafka-jbod, kafka-user, kafka-metrics, PodMonitor): https://github.com/strimzi/strimzi-kafka-operator/tree/main/packaging/examples
- KafkaRoller 소스(롤링 순서와 ISR 확인): https://github.com/strimzi/strimzi-kafka-operator/blob/main/cluster-operator/src/main/java/io/strimzi/operator/cluster/operator/resource/KafkaRoller.java
- Amazon MSK: https://aws.amazon.com/msk/
- Confluent Cloud: https://www.confluent.io/confluent-cloud/

</details>
