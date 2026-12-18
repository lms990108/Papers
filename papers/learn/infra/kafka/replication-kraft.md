---
title: 복제와 KRaft (replication, KRaft)
sidebar_position: 5
sidebar_custom_props:
  short: 복제·KRaft
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ReplicationKraftAcksLoss from '@site/src/components/viz/infra/kafka/ReplicationKraftAcksLoss';
import ReplicationKraftBrokerFailover from '@site/src/components/viz/infra/kafka/ReplicationKraftBrokerFailover';
import Term from '@site/src/components/Term';

Kafka는 partition마다 같은 데이터를 여러 브로커에 복사해 두고, 그중 하나가 읽기와 쓰기를 맡습니다. 이 복사를 복제(replication)라고 하고, 몇 벌을 둘지가 <Term>replication factor</Term>입니다. 브로커가 죽었을 때 누가 대신 일을 맡을지, 지금 어느 브로커가 살아 있는지 같은 클러스터 정보는 컨트롤러가 관리합니다. 지금의 Kafka는 이 정보를 <Term>KRaft</Term>라는 방식으로 컨트롤러끼리 직접 복제합니다. 사내 문서 검색 시스템의 `docs.ingest` topic은 partition 6개, replication factor 3입니다. 이 페이지는 이 설정이 브로커 장애를 몇 대까지 견디는지, 한 대가 죽으면 어떤 순서로 일이 넘어가는지, 컨트롤러는 어떻게 구성하는지 따라갑니다.

이런 상황에서 쓰입니다.

- **브로커 한 대를 재시작했는데 프로듀서가 `NotEnoughReplicas` 오류를 냄**: replication factor와 `min.insync.replicas`가 맞지 않습니다.
- **브로커가 죽은 뒤 분명 성공 응답을 받은 이벤트가 사라짐**: `acks` 설정을 확인합니다.
- **partition이 리더 없이 멈춰 있음**: 복제본이 모두 뒤처져 있고 unclean 리더 선출이 꺼져 있습니다.
- **ZooKeeper 설정이 있는 옛 문서를 보고 클러스터를 꾸리려 할 때**: Kafka 4.0부터 ZooKeeper가 없어졌습니다.
- **가용 영역(AZ) 셋에 브로커를 나눠 둘 때, 브로커를 늘린 뒤 데이터를 옮길 때**

브로커, topic, partition이 무엇인지는 [Kafka 구조](./kafka-basics.md), `acks`를 프로듀서에서 어떻게 주는지는 [프로듀서](./producer.md)에 있습니다.

## 문제점

개발 클러스터에서 쓰던 설정을 그대로 운영에 가져왔다고 합시다. `docs.ingest`는 replication factor 3이지만 `ingest-api` 프로듀서는 예전 코드에 남은 `acks=1`로 보내고 있습니다. `acks=1`은 리더가 자기 디스크(정확히는 페이지 캐시)에 쓰자마자 성공을 돌려주는 설정입니다. 팔로워가 복사해 갔는지는 기다리지 않습니다.

<ReplicationKraftAcksLoss />

0번 partition의 리더는 브로커 1이고 팔로워는 브로커 2, 3입니다. 이벤트가 몰리는 오후, 리더는 offset 1250까지 썼고 팔로워들은 1200까지 복사했습니다. 1201~1250의 50개는 리더에만 있지만 `acks=1`이라 `ingest-api`는 이미 성공을 받았고 EAI에도 200을 돌려줬습니다.

이때 브로커 1의 노드가 꺼집니다. 컨트롤러는 남은 복제본 중 브로커 2를 새 리더로 세우고, 브로커 2에는 1200까지만 있습니다. 브로커 1이 다시 살아나면 새 리더에 맞춰 자기 로그의 1201~1250을 잘라 냅니다. EAI는 보냈고 `ingest-api`는 성공을 받았는데 그 50개 문서 변경은 어디에도 남지 않습니다.

복제본이 셋이어도 성공 응답을 언제 주느냐에 따라 데이터를 잃습니다. 아래에서 `acks=all`과 `min.insync.replicas`가 이 틈을 어떻게 막는지, 그 대가로 무엇을 잃는지 봅니다.

## 리더, 팔로워, ISR

partition의 복제본 중 하나가 리더(leader)이고 나머지는 팔로워(follower)입니다. 프로듀서와 컨슈머는 기본적으로 리더하고만 주고받습니다. 팔로워는 리더에게 계속 새 데이터를 달라고 요청(fetch)해서 같은 로그를 만듭니다.

```text
$ kafka-topics.sh --bootstrap-server kafka:9092 --describe --topic docs.ingest
Topic: docs.ingest  PartitionCount: 6  ReplicationFactor: 3  Configs: min.insync.replicas=2
  Topic: docs.ingest  Partition: 0  Leader: 1  Replicas: 1,2,3  Isr: 1,2,3
  Topic: docs.ingest  Partition: 1  Leader: 2  Replicas: 2,3,1  Isr: 2,3,1
  Topic: docs.ingest  Partition: 2  Leader: 3  Replicas: 3,1,2  Isr: 3,1
  ...
```

`Replicas`는 복제본이 놓인 브로커 목록이고 첫 번째가 선호 리더(preferred leader)입니다. `Isr`가 <Term>ISR</Term>(in-sync replicas)로, 리더를 잘 따라오고 있는 복제본 목록입니다. 리더 자신도 들어갑니다. 팔로워가 `replica.lag.time.max.ms`(기본 30초) 동안 리더의 끝까지 따라오지 못하면 리더가 ISR에서 뺍니다. 위에서 2번 partition은 브로커 2가 뒤처져 ISR이 `3,1`로 줄어 있습니다.

컨슈머가 어디까지 읽을 수 있는지도 ISR에 달려 있습니다. ISR의 모든 복제본에 들어 있는 마지막 위치가 <Term>high watermark</Term>이고 컨슈머는 그 앞까지만 받습니다. 위 그림에서 리더가 1250까지 썼어도 팔로워가 1200까지라면 컨슈머는 1200까지만 읽습니다. 리더에만 있는 데이터를 컨슈머에게 주지 않아야 리더가 바뀌어도 읽었던 이벤트가 사라지지 않기 때문입니다.

## acks와 min.insync.replicas가 견디는 장애 수

`acks=all`로 두면 리더는 그 시점 ISR 전원이 받을 때까지 기다린 뒤 성공을 돌려줍니다. Kafka 3.0부터 Java 프로듀서의 기본값이고 Python confluent-kafka도 기본값이 `all`입니다. 그런데 ISR이 리더 하나로 줄면 `acks=all`도 리더 하나만 확인하고 성공을 줍니다. 앞의 그림과 같은 손실이 다시 생길 수 있습니다.

ISR이 최소 몇 개여야 쓰기를 받을지 정하는 값이 <Term>min.insync.replicas</Term>입니다. `acks=all` 쓰기는 ISR 크기가 이 값 이상일 때만 받아들여집니다. 모자라면 브로커가 `NotEnoughReplicas` 오류로 거절합니다. topic 설정이고 기본값은 1입니다.

```bash
kafka-configs.sh --bootstrap-server kafka:9092 --alter \
  --entity-type topics --entity-name docs.ingest --add-config min.insync.replicas=2
```

브로커 3대에 replication factor 3인 topic에서 몇 대가 죽을 때까지 쓰기가 계속되는지, 성공 응답을 받은 이벤트는 몇 대가 죽을 때까지 지켜지는지 설정별로 비교합니다.

| replication factor | min.insync.replicas | acks | 쓰기가 계속되는 장애 수 | 성공한 이벤트를 지키는 장애 수 | 쓸 때 |
|---|---|---|---|---|---|
| 3 | 2 | all | 1대 | 1대 | 권장. 이 페이지의 설정 |
| 3 | 1 | all | 2대 | 0대(ISR이 1로 줄면) | 쓰기를 멈추지 않는 것이 더 중요할 때 |
| 3 | 3 | all | 0대 | 2대 | 쓰지 않음. 재시작 한 번에 쓰기가 멈춤 |
| 3 | 무관 | 1 | 2대 | 0대 | 쓰지 않음. 위 그림의 손실 |
| 2 | 2 | all | 0대 | 1대 | 재시작마다 쓰기가 멈춤 |
| 1 | 1 | all | 0대 | 0대 | 개발용 |

권장 줄을 따라가 봅니다. 브로커 3대 중 1대가 죽으면 ISR은 2이고 2 ≥ 2라 쓰기가 계속됩니다. 성공한 이벤트는 적어도 2대에 있었으니 어느 1대가 죽어도 남은 한 곳에 있습니다. 2대가 죽으면 ISR이 1이 되어 쓰기가 거절됩니다. `ingest-api`는 오류를 받고 EAI에 실패를 돌려주므로 "성공했다고 했는데 없는" 이벤트는 생기지 않습니다. 이미 쓰인 데이터는 남은 리더에서 계속 읽을 수 있습니다.

`min.insync.replicas=3`은 더 안전해 보이지만 브로커를 하나씩 재시작하는 평범한 작업에서도 그동안 쓰기가 막힙니다. 잃지 않는 것과 멈추지 않는 것 사이의 선택이고, replication factor 3에 `min.insync.replicas` 2가 둘 사이의 흔한 균형점입니다.

`__consumer_offsets`(컨슈머 커밋 위치)와 `__transaction_state`(트랜잭션 상태) 같은 내부 topic도 같은 규칙을 따릅니다. 기본값은 `offsets.topic.replication.factor=3`, `transaction.state.log.replication.factor=3`, `transaction.state.log.min.isr=2`입니다. 브로커가 1대인 개발 클러스터에서는 이 값을 1로 낮춰 띄우는데, 그 설정 파일을 운영에 그대로 가져가면 커밋 위치가 복제본 하나에만 남습니다.

## unclean 리더 선출

ISR이 모두 죽고 ISR 밖의 뒤처진 복제본만 살아 있으면 고를 길이 둘입니다.

1. ISR에 있던 복제본이 돌아올 때까지 partition을 멈춰 둡니다. 데이터는 지키고 그동안 읽기와 쓰기를 못 합니다.
2. 뒤처진 복제본을 리더로 세웁니다. 곧바로 다시 쓸 수 있지만 그 복제본에 없던 데이터는 잃습니다.

2번이 <Term>unclean leader election</Term>입니다. `unclean.leader.election.enable`의 기본값은 `false`로 1번을 고릅니다. 숫자로 예를 들면 0번 partition의 ISR 리더가 1250까지 쓴 상태로 죽었고 살아 있는 브로커 3은 ISR에서 빠질 때 1180까지 받아 둔 상태였습니다. unclean 선출을 하면 1181~1250의 70개를 잃습니다. `indexer`가 1230까지 커밋해 둔 상태였다면 그 위치가 새 로그 끝보다 뒤라서, 컨슈머는 `auto.offset.reset` 설정에 따라 처음이나 끝으로 위치를 다시 잡습니다.

이 시스템에서 이벤트를 잃으면 그 문서들은 다음 변경이 올 때까지 옛 내용으로 검색됩니다. 원본과 색인을 맞춰 보는 전체 비교 작업이 따로 있다면 잃은 이벤트를 나중에 메울 수 있으니, 장애가 길어질 때 잠깐 켜는 선택지가 됩니다. 켤 때는 topic 하나에만 걸고 선출이 끝나면 되돌립니다.

```bash
# 0번 partition만 unclean 선출(topic 설정은 건드리지 않음)
kafka-leader-election.sh --bootstrap-server kafka:9092 \
  --election-type unclean --topic docs.ingest --partition 0

# 선호 리더로 되돌리기
kafka-leader-election.sh --bootstrap-server kafka:9092 \
  --election-type preferred --topic docs.ingest --partition 0
```

## 브로커 하나가 죽으면

이제 권장 설정(replication factor 3, `min.insync.replicas` 2, `acks=all`)에서 브로커 2가 노드 장애로 사라질 때 일어나는 일을 시간순으로 봅니다. 6개 partition의 리더는 브로커마다 둘씩 나뉘어 있고 브로커 2는 1번과 4번 partition의 리더였습니다.

<ReplicationKraftBrokerFailover />

1. **0초: 브로커 2가 사라짐.** 1번과 4번 partition으로 가던 쓰기와 읽기가 응답을 받지 못합니다. 나머지 4개 partition은 영향이 없습니다.
2. **0~9초: 컨트롤러가 기다림.** 브로커는 활성 컨트롤러에 2초(`broker.heartbeat.interval.ms`)마다 heartbeat를 보냅니다. `broker.session.timeout.ms`(기본 9초) 동안 소식이 없으면 컨트롤러가 그 브로커를 끊어 냅니다(fence).
3. **약 9초: 새 리더 선출.** 컨트롤러는 브로커 2가 리더였던 1번, 4번 partition에서 ISR에 남은 브로커 중 하나를 새 리더로 고르고, 모든 partition의 ISR에서 브로커 2를 뺍니다. 이 결정은 메타데이터 기록으로 남고 다른 브로커들이 받아 갑니다. ISR은 `3,1`처럼 2개가 되고 2 ≥ 2라 쓰기는 계속됩니다.
4. **곧이어: 클라이언트가 따라옴.** 프로듀서와 컨슈머는 `NOT_LEADER_OR_FOLLOWER` 같은 오류를 받고 메타데이터를 새로 받아 새 리더로 다시 보냅니다. 프로듀서는 `delivery.timeout.ms`(기본 2분) 안에서 재시도하므로 10초 남짓의 공백은 `ingest-api`에 오류로 드러나지 않습니다. 멱등 프로듀서라면 재시도로 생기는 중복도 없습니다.
5. **몇 분 뒤: 브로커 2가 돌아옴.** 디스크가 그대로면 자기 로그의 끝부터 리더를 따라잡고, 따라잡으면 ISR에 다시 들어갑니다. 디스크를 잃었다면 같은 `node.id`로 띄워 모든 복제본을 처음부터 다시 받습니다. 받을 양이 많으면 시간이 걸리고 그동안 다른 브로커의 네트워크를 씁니다.
6. **최대 5분 뒤: 리더 되돌리기.** 브로커 2가 ISR에 돌아와도 리더는 1번, 3번 브로커가 계속 맡고 있어 부하가 한쪽으로 쏠립니다. `auto.leader.rebalance.enable`(기본 `true`)이면 컨트롤러가 `leader.imbalance.check.interval.seconds`(기본 300초)마다 확인해 선호 리더인 브로커 2에게 리더를 돌려줍니다.

계획된 재시작은 다릅니다. 브로커를 정상 종료하면(controlled shutdown) 먼저 자기가 맡은 리더를 다른 브로커로 넘기고 나서 내려가므로 2~3단계의 9초 공백이 거의 없습니다. 쿠버네티스에서 브로커 파드를 지울 때 종료 유예 시간이 너무 짧으면 이 과정이 끝나기 전에 강제 종료됩니다. Strimzi가 이 순서를 어떻게 지키는지는 [쿠버네티스에서 운영하기](./strimzi.md)에 있습니다.

## KRaft: 컨트롤러 쿼럼

위 3단계에서 리더를 고른 "컨트롤러"는 클러스터 메타데이터를 관리하는 역할입니다. topic과 partition 목록, partition마다의 리더와 ISR, 브로커 등록과 설정이 메타데이터에 들어갑니다. 예전 Kafka는 이 정보를 별도 시스템인 ZooKeeper에 두었습니다. KRaft는 컨트롤러 몇 대가 Raft 합의 방식으로 메타데이터 로그(`__cluster_metadata`)를 서로 복제하고, 브로커는 그 로그를 받아 최신 상태를 유지하는 방식입니다. 운영할 시스템이 하나 줄고, partition이 많아도 리더 선출과 재시작이 빨라집니다.

2026년 12월 기준 상황입니다.

- Kafka 4.0(2025년 3월)에서 ZooKeeper 모드가 제거됐습니다. 4.x는 KRaft 모드로만 동작합니다.
- ZooKeeper를 쓰던 클러스터는 3.9에서 KRaft로 옮긴 뒤에야 4.x로 올릴 수 있습니다.
- 최신은 4.4(2026년 10월)이고 ZooKeeper 관련 설정은 더 이상 쓰이지 않습니다. 인터넷 문서의 `zookeeper.connect` 예제는 옛 버전 기준입니다.

컨트롤러는 여러 대가 과반으로 결정합니다. 한 대가 활성 컨트롤러(리더)이고 나머지는 대기합니다. 과반이 살아 있어야 메타데이터를 바꿀 수 있으므로 견디는 장애 수는 이렇습니다.

| 컨트롤러 수 | 과반 | 견디는 장애 수 |
|---|---|---|
| 1 | 1 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |

4대는 3대와 견디는 수가 같아 이득이 없으니 3대나 5대로 둡니다. 컨트롤러 과반이 죽어도 브로커는 알고 있는 마지막 메타데이터로 읽기와 쓰기를 계속합니다. 다만 브로커가 죽었을 때 새 리더를 세우거나 topic을 만드는 일은 못 합니다.

서버마다 역할을 `process.roles`로 정합니다.

```properties
# 컨트롤러 전용 서버(controller-0)
process.roles=controller
node.id=100
controller.listener.names=CONTROLLER
listeners=CONTROLLER://:9093
controller.quorum.bootstrap.servers=controller-0:9093,controller-1:9093,controller-2:9093

# 브로커 전용 서버(broker-1)
process.roles=broker
node.id=1
broker.rack=zone-a
listeners=PLAINTEXT://:9092
controller.listener.names=CONTROLLER
controller.quorum.bootstrap.servers=controller-0:9093,controller-1:9093,controller-2:9093
```

`process.roles=broker,controller`로 한 프로세스가 둘을 함께 맡는 결합(combined) 모드도 있습니다. 공식 문서는 컨트롤러와 브로커를 따로 재시작하거나 늘릴 수 없다는 이유로 중요한 환경에는 권하지 않습니다. 개발 클러스터에서만 씁니다.

`controller.quorum.bootstrap.servers`는 Kafka 3.9의 동적 쿼럼(KIP-853) 방식입니다. 컨트롤러를 나중에 추가하거나 뺄 수 있습니다. 이전 방식인 `controller.quorum.voters`는 모든 컨트롤러의 `id@host:port`를 고정으로 적는 정적 쿼럼입니다. 어느 방식인지는 저장소를 포맷할 때 정해지고, `kafka-features.sh describe`에서 `kraft.version`이 1 이상이면 동적입니다. 쿼럼 상태는 다음처럼 확인합니다.

```text
$ kafka-metadata-quorum.sh --bootstrap-server kafka:9092 describe --status
ClusterId:              3fT0nKxXQ8aYwq1n9Zp2Lg
LeaderId:               100
LeaderEpoch:            12
HighWatermark:          184233
MaxFollowerLag:         0
MaxFollowerLagTimeMs:   0
CurrentVoters:          [{"id": 100, ...}, {"id": 101, ...}, {"id": 102, ...}]
CurrentObservers:       [{"id": 1, ...}, {"id": 2, ...}, {"id": 3, ...}]
```

`CurrentVoters`가 컨트롤러, `CurrentObservers`가 메타데이터 로그를 받아 가기만 하는 브로커입니다. `MaxFollowerLag`이 계속 크면 뒤처진 컨트롤러가 있습니다. `describe --replication`으로 노드별 지연을 봅니다.

## rack awareness

브로커 3대가 모두 같은 가용 영역에 있으면 그 영역 하나가 멈출 때 replication factor 3도 소용없습니다. 브로커마다 `broker.rack`에 위치를 적어 두면 Kafka가 partition의 복제본을 서로 다른 rack에 나눠 놓습니다. 이것이 <Term>rack awareness</Term>입니다. 한 partition이 걸치는 rack 수는 `min(rack 수, replication factor)`입니다.

| 배치 | 0번 partition 복제본 | 영역 하나가 멈추면 |
|---|---|---|
| rack 정보 없음, 브로커 1·2가 zone-a | 1, 2, 3 | zone-a가 멈추면 2개를 잃어 ISR 1, 쓰기 거절 |
| `broker.rack`을 zone-a/b/c로 | 1(a), 2(b), 3(c) | 어느 영역이 멈춰도 ISR 2, 쓰기 계속 |

rack마다 브로커 수가 다르면 브로커가 적은 rack에 복제본이 몰리니 rack마다 같은 수를 둡니다. 클라우드에서는 영역을 건너는 네트워크 비용이 따로 붙는 경우가 많습니다. 컨슈머가 같은 영역의 팔로워에서 읽게 하면 그 비용을 줄일 수 있습니다(KIP-392).

```properties
# 브로커
replica.selector.class=org.apache.kafka.common.replica.RackAwareReplicaSelector
# 컨슈머(indexer)
client.rack=zone-a
```

팔로워에서 읽으면 리더보다 조금 늦은 데이터를 받지만 high watermark까지만 읽으니 커밋된 데이터만 봅니다. 쿠버네티스에서는 노드의 영역 label을 `broker.rack`으로 넘겨야 하는데, Strimzi는 `rack.topologyKey` 설정으로 이를 해 줍니다.

## partition 재배치

브로커 4를 새로 붙여도 기존 partition은 저절로 옮겨 가지 않습니다. 새로 만드는 topic만 브로커 4를 씁니다. 기존 복제본을 옮기려면 `kafka-reassign-partitions.sh`로 계획을 만들고 실행합니다.

```bash
# 1. 옮길 topic 목록
echo '{"version":1,"topics":[{"topic":"docs.ingest"}]}' > topics.json

# 2. 브로커 1~4에 고르게 나누는 계획 만들기(출력에 현재 배치와 제안 배치가 나온다)
kafka-reassign-partitions.sh --bootstrap-server kafka:9092 \
  --topics-to-move-json-file topics.json --broker-list "1,2,3,4" --generate

# 3. 제안 배치를 plan.json으로 저장하고, 현재 배치는 되돌리기용으로 따로 보관한 뒤 실행
kafka-reassign-partitions.sh --bootstrap-server kafka:9092 \
  --reassignment-json-file plan.json --execute --throttle 50000000

# 4. 진행 확인. 끝난 뒤 한 번 더 돌려야 throttle이 풀린다
kafka-reassign-partitions.sh --bootstrap-server kafka:9092 \
  --reassignment-json-file plan.json --verify
```

`--throttle`은 복제본을 옮기는 트래픽 상한(바이트/초)입니다. 50000000은 50MB/s입니다. partition 복제본 하나가 20GB라면 20,000MB ÷ 50MB/s = 400초, 7분쯤 걸립니다. 옮길 복제본이 6개면 동시에 옮기더라도 브로커가 받는 총량이 상한을 넘지 않으니 대략 40분을 잡습니다. throttle 없이 돌리면 평소 복제와 클라이언트 트래픽이 밀려 ISR이 줄어들 수 있습니다. `--verify`를 끝난 뒤에도 돌리지 않으면 throttle 설정이 남아 평소 복제까지 느려집니다.

같은 도구로 replication factor도 바꿉니다. `"replicas":[1,2,3]`을 `[1,2,3,4]`처럼 늘린 계획 파일을 직접 써서 `--execute`합니다. 재배치를 자주 해야 하는 클러스터라면 Cruise Control 같은 도구를 씁니다. 이런 도구는 부하를 보고 계획을 대신 짜 줍니다. Strimzi는 이를 `KafkaRebalance` 리소스로 감싸 둡니다.

## 확인 명령

```bash
# ISR이 replication factor보다 작은 partition
kafka-topics.sh --bootstrap-server kafka:9092 --describe --under-replicated-partitions
# ISR이 min.insync.replicas보다 작아 acks=all 쓰기가 거절되는 partition
kafka-topics.sh --bootstrap-server kafka:9092 --describe --under-min-isr-partitions
# ISR이 딱 min.insync.replicas인 partition(한 대 더 죽으면 쓰기 거절)
kafka-topics.sh --bootstrap-server kafka:9092 --describe --at-min-isr-partitions
# 리더가 없는 partition
kafka-topics.sh --bootstrap-server kafka:9092 --describe --unavailable-partitions
# 컨트롤러 쿼럼
kafka-metadata-quorum.sh --bootstrap-server kafka:9092 describe --status
```

평소에는 위 네 목록이 모두 비어 있어야 합니다. 브로커 재시작 중에는 under-replicated가 잠깐 생겼다가 사라집니다. 오래 남으면 그 브로커의 디스크나 네트워크가 느린지 봅니다. 같은 값을 지표로 보는 방법은 [모니터링과 장애 대응](./kafka-troubleshooting.md)에서 다룹니다.

## 흔한 실수

- **replication factor 3에 `min.insync.replicas` 3**: 브로커 하나만 재시작해도 쓰기가 멈춥니다. 2로 둡니다.
- **프로듀서 코드에 남은 `acks=1`**: replication factor와 상관없이 리더 장애에 성공한 이벤트를 잃습니다. 기본값 `all`을 덮어쓰고 있지 않은지 봅니다.
- **`min.insync.replicas`를 기본값 1로 둔 채 `acks=all`만 믿음**: ISR이 리더 하나로 줄어든 동안에는 `acks=1`과 같습니다.
- **개발용 내부 topic 설정을 운영에 가져감**: `offsets.topic.replication.factor=1`이면 커밋 위치가 브로커 하나에만 있습니다.
- **컨트롤러를 짝수로 둠, 운영에서 결합 모드를 씀**: 4대는 3대보다 견디는 수가 늘지 않습니다. 운영은 컨트롤러 전용 3대나 5대로 둡니다.
- **unclean 선출을 켜 놓고 잊음**: 장애 때 잠깐 쓰고 되돌리지 않으면 다음 장애에서 소리 없이 데이터를 잃습니다.
- **`--verify`를 마지막에 안 돌림**: 재배치 throttle이 남아 평소 복제가 느려집니다.
- **ZooKeeper 기준 옛 글을 따라 함**: 4.x에는 `zookeeper.connect`도, `kafka-topics.sh --zookeeper` 옵션도 없습니다.

## 정리

1. partition마다 리더 하나와 팔로워들이 있고, 리더를 잘 따라오는 복제본 목록이 ISR
   - `replica.lag.time.max.ms`(기본 30초) 동안 못 따라오면 ISR에서 빠짐
   - 컨슈머는 ISR 전원이 가진 위치(high watermark)까지만 읽음
2. `acks=all` + `min.insync.replicas`가 성공 응답의 의미를 정함
   - replication factor 3, `min.insync.replicas` 2, `acks=all`: 1대 장애에도 쓰기가 계속되고 성공한 이벤트를 잃지 않음
   - 2대가 죽으면 쓰기를 거절해 성공 응답을 받고도 사라지는 이벤트를 막음
3. unclean 리더 선출(기본 꺼짐)은 가용성을 얻는 대신 뒤처진 만큼 데이터를 잃음. 켜야 하면 partition 단위로 잠깐
4. 브로커가 죽으면 약 9초(`broker.session.timeout.ms`) 뒤 컨트롤러가 새 리더를 세우고, 돌아온 브로커는 따라잡아 ISR에 들어간 뒤 선호 리더로 되돌려짐
5. Kafka 4.0부터 ZooKeeper가 없고 KRaft 컨트롤러 쿼럼(3대나 5대)이 메타데이터를 관리
6. `broker.rack`으로 복제본을 영역마다 나누고, 브로커를 늘린 뒤에는 `kafka-reassign-partitions.sh`로 throttle을 걸어 옮김

## 퀴즈

<Quiz items={[
  {ask: '브로커 3대, docs.ingest는 replication factor 3, min.insync.replicas 2, 프로듀서는 acks=all입니다. 브로커 2대가 동시에 죽었습니다. 무슨 일이 생깁니까?', opts: ['쓰기는 계속되고 남은 1대에만 기록된다', 'ISR이 1이라 쓰기가 NotEnoughReplicas로 거절되고, 이미 쓰인 데이터는 남은 리더에서 읽을 수 있다', '읽기와 쓰기가 모두 멈춘다'], ans: 1, why: 'ISR이 1로 줄어 min.insync.replicas 2보다 작으니 acks=all 쓰기가 거절됩니다. 리더는 살아 있으므로 이미 쓰인 데이터는 high watermark까지 읽을 수 있습니다. 성공 응답을 받고 사라지는 이벤트는 생기지 않습니다.'},
  {ask: 'KRaft 컨트롤러를 4대로 두자는 제안이 나왔습니다. 3대와 비교한 판단으로 맞는 것은?', opts: ['4대는 2대 장애를 견뎌 3대보다 낫다', '4대는 과반이 3이라 3대와 같이 1대 장애만 견디니 늘리려면 5대로 간다', '4대면 결합 모드를 쓸 수 있다'], ans: 1, why: '과반이 살아 있어야 메타데이터를 바꿀 수 있습니다. 4대의 과반은 3이라 1대 장애까지만 견딥니다. 2대 장애를 견디려면 5대(과반 3)가 필요합니다.'},
  {ask: 'partition 복제본 6개(각 30GB)를 새 브로커로 옮기려 합니다. --throttle 50000000을 주면 브로커가 받는 총량이 50MB/s로 묶인다고 할 때 대략 얼마나 걸립니까?', opts: ['약 10분', '약 1시간', '약 6시간'], ans: 1, why: '총 6 × 30GB = 180GB = 180,000MB이고 50MB/s로 나누면 3,600초, 약 1시간입니다. 끝난 뒤 --verify를 한 번 더 돌려 throttle을 풀어야 합니다.'},
]} />

## 영상으로 보기

- [아파치 카프카 | Broker, Replication, ISR 👀핵심요소 3가지!](https://www.youtube.com/watch?v=qpEEoGpWVig): 데브원영 DVWY, 약 7분

<details>
<summary>더 깊이: high watermark와 로그 잘라 내기, ELR, KRaft 선출과 pre-vote, 컨트롤러 포맷, 참고한 문서</summary>

**high watermark와 로그 잘라 내기.** 리더가 바뀔 때마다 리더 epoch가 하나 올라갑니다. 돌아온 옛 리더나 뒤처진 팔로워는 새 리더에게 "내가 아는 마지막 epoch가 끝난 위치"를 물어 그 뒤의 로그를 잘라 냅니다. 문제점 절에서 브로커 1이 1201~1250을 버린 과정이 이것입니다. 예전에는 high watermark를 기준으로 잘랐는데, 그 방식에서 생기던 데이터 불일치를 막으려고 Kafka 0.11(KIP-101)부터 epoch 기준으로 바뀌었습니다.

**ELR(Eligible Leader Replicas).** `min.insync.replicas`를 지키다 보면 ISR이 그 값보다 작아진 순간에는 high watermark가 더 나아가지 않습니다. 그 뒤 ISR에서 빠진 복제본은 high watermark까지의 데이터가 모두 있는데도 예전에는 리더 후보가 될 수 없었습니다. KIP-966은 이런 복제본을 ELR로 따로 기록해, ISR이 비었을 때 unclean 선출 없이도 안전하게 리더로 세울 수 있게 했습니다. 선출 순서는 ISR, 그다음 ELR, 마지막으로 마지막 리더입니다. 4.0에서는 미리보기로 꺼져 있고(`eligible.leader.replicas.version=1`로 켬), 4.1부터는 새로 만드는 클러스터에서 기본으로 켜집니다. 켜지면 `min.insync.replicas`를 브로커별로 둘 수 없고 클러스터 수준 값으로 관리하며, topic의 `min.insync.replicas`를 바꾸면 그 topic의 ELR 기록이 지워집니다. ELR 기록은 DescribeTopicPartitions API로 조회되고, admin client로 topic을 describe하면 함께 받아 옵니다.

**KRaft 선출과 pre-vote.** 컨트롤러 리더가 응답하지 않으면 다른 컨트롤러가 선거를 시작합니다. 네트워크가 잠깐 끊겼던 컨트롤러가 돌아와 불필요한 선거를 일으키면 멀쩡한 리더가 흔들립니다. 이 일을 막으려고 Kafka 4.0에 pre-vote(KIP-996)가 들어왔습니다. 정식 선거 전에 "이길 수 있는지"를 먼저 물어봅니다.

**컨트롤러 포맷.** KRaft 서버는 처음 띄우기 전에 저장소를 포맷합니다. `kafka-storage.sh random-uuid`로 클러스터 ID를 하나 만들고 모든 서버를 같은 ID로 포맷합니다. 동적 쿼럼에서 첫 컨트롤러 하나로 시작하려면 `format --standalone`, 여러 대를 한꺼번에 시작하려면 `--initial-controllers`, 이미 도는 클러스터에 컨트롤러를 더하려면 `--no-initial-controllers`, 브로커는 옵션 없이 포맷합니다. Strimzi를 쓰면 오퍼레이터가 이 과정을 대신합니다.

**브로커 장애 감지 시간.** 9초는 컨트롤러가 브로커를 끊어 내는 시간입니다. 클라이언트가 새 리더를 알아차리기까지는 요청 타임아웃과 메타데이터 갱신 주기가 더해집니다. 리더가 프로세스만 죽고 노드는 살아 있으면 TCP 연결이 바로 끊겨 클라이언트가 더 빨리 반응하기도 합니다.

참고한 문서 (2026년 12월 확인, Apache Kafka 4.4 문서 기준)

- Kafka Design(복제, ISR, unclean 리더 선출): https://kafka.apache.org/44/design/design/
- Broker Configs(replica.lag.time.max.ms, broker.session.timeout.ms, broker.heartbeat.interval.ms, auto.leader.rebalance.enable, offsets.topic.replication.factor 등): https://kafka.apache.org/44/configuration/broker-configs/
- Topic Configs(min.insync.replicas, unclean.leader.election.enable): https://kafka.apache.org/44/configuration/topic-configs/
- KRaft 운영(process.roles, 컨트롤러 수, 결합 모드, 동적 쿼럼, kafka-metadata-quorum.sh): https://kafka.apache.org/44/operations/kraft/
- Eligible Leader Replicas: https://kafka.apache.org/44/operations/eligible-leader-replicas/
- 기본 운영(partition 재배치, throttle, rack awareness, replication factor 늘리기): https://kafka.apache.org/44/operations/basic-kafka-operations/
- Kafka 4.0.0 릴리스 공지(ZooKeeper 제거, KIP-996): https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/
- Kafka 4.1 업그레이드 노트(ELR 기본 켜짐): https://kafka.apache.org/41/getting-started/upgrade/
- Kafka 릴리스 목록(4.4.0, 2026년 10월): https://kafka.apache.org/blog
- librdkafka 설정(acks 기본값): https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md

</details>
