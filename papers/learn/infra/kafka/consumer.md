---
title: 컨슈머와 컨슈머 그룹 (consumer, consumer group)
sidebar_position: 3
sidebar_custom_props:
  short: 컨슈머·컨슈머 그룹
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ConsumerRebalanceLoop from '@site/src/components/viz/infra/kafka/ConsumerRebalanceLoop';
import ConsumerLagOffsets from '@site/src/components/viz/infra/kafka/ConsumerLagOffsets';
import Term from '@site/src/components/Term';

컨슈머는 Kafka topic에서 메시지를 읽는 클라이언트이고 같은 `group.id`를 쓰는 컨슈머들이 모여 컨슈머 그룹을 이룹니다. 그룹은 topic의 partition을 나눠 맡아 함께 읽고 partition마다 어디까지 처리했는지(offset)를 브로커에 기록합니다. 예제 시스템에서는 consumer group `indexer`가 topic `docs.ingest`(partition 6개)를 읽어 문서를 청크로 나누고 임베딩해서 Elasticsearch에 bulk 색인합니다. 실패한 이벤트는 `docs.ingest.dlq`로 보냅니다. partition과 offset이 처음이면 [Kafka 구조](./kafka-basics.md)를 먼저 읽습니다.

이런 상황에서 쓰입니다.

- **컨슈머가 같은 메시지를 계속 다시 처리할 때**: 리밸런스가 반복되고 있을 가능성이 큽니다.
- **lag이 줄지 않을 때**: 처리 속도가 들어오는 속도보다 느리거나 컨슈머 일부가 놀고 있습니다.
- **파드를 늘렸는데 처리량이 그대로일 때**: partition 수보다 컨슈머가 많습니다.
- **새로 띄운 컨슈머가 지난 이벤트를 건너뛸 때**: `auto.offset.reset` 기본값이 `latest`입니다.
- **배포할 때마다 색인이 한동안 멈출 때**: 리밸런스 방식과 static membership을 봅니다.

## 문제점

초기 전체 적재를 시작한 지 한 시간이 지났는데 `indexer`의 lag이 줄지 않습니다. 파드 6개 모두 CPU를 바쁘게 쓰고 있고 Elasticsearch에도 색인 요청이 계속 들어갑니다. 그런데 컨슈머 그룹을 보면 커밋된 offset이 한 시간째 같은 자리입니다. 로그에는 이런 줄이 몇 분마다 찍힙니다.

```text
Application maximum poll interval (300000ms) exceeded by 12ms
```

`indexer`는 메시지를 200건씩 받아 청킹·임베딩·색인을 끝낸 뒤 offset을 커밋합니다. 평소 문서는 청크가 평균 5개라 200건이면 청크 1,000개, 파드 하나가 초당 청크 40개를 임베딩하면(설명용 값) 25초에 끝납니다. 그런데 초기 적재 때는 규정집처럼 긴 문서가 몰려 들어와 문서 하나에 청크가 60개씩 나왔습니다. 200건이면 청크 12,000개, 12,000 ÷ 40 = 300초입니다.

<ConsumerRebalanceLoop />

그림이 그다음에 일어난 일입니다. 컨슈머는 다음 메시지를 가져가겠다는 신호(poll)를 300초(`max.poll.interval.ms` 기본값) 안에 보내야 하는데, 임베딩이 300초를 넘기는 바람에 그룹은 이 컨슈머가 멈췄다고 보고 쫓아냅니다. 쫓겨난 컨슈머는 처리를 끝냈어도 커밋할 수 없습니다. 이미 그 partition의 주인이 아니기 때문입니다. partition은 다른 컨슈머에게 넘어가고 새 주인은 마지막으로 커밋된 offset부터, 곧 방금 처리한 그 200건부터 다시 읽습니다. 같은 긴 문서들이니 또 300초를 넘기고 또 쫓겨납니다.

일은 계속하는데 커밋은 한 번도 되지 않는 상태입니다. Elasticsearch에는 같은 문서가 몇 번씩 덮어써지고 lag은 그대로입니다. 이 페이지는 이 상황을 이해하는 데 필요한 것들, 곧 poll 루프, offset 커밋, 리밸런스, lag을 차례로 보고 마지막에 고치는 방법을 정리합니다.

## poll 루프

컨슈머 프로그램의 뼈대는 "가져오기 → 처리 → 커밋"을 반복하는 루프입니다. 이것을 <Term>poll 루프</Term>라고 부릅니다. confluent-kafka(librdkafka 기반 Python 클라이언트)로 쓴 `indexer`의 뼈대입니다.

```python
import json, os, signal
from confluent_kafka import Consumer, KafkaException

consumer = Consumer({
    "bootstrap.servers": "kafka-bootstrap.kafka.svc:9092",
    "group.id": "indexer",
    "enable.auto.commit": False,       # 처리 뒤에 직접 커밋
    "auto.offset.reset": "earliest",   # 커밋 기록이 없으면 처음부터
    "max.poll.interval.ms": 900000,    # poll 사이 최대 15분
})
consumer.subscribe(["docs.ingest"])

running = True
def _stop(*_):
    global running
    running = False
signal.signal(signal.SIGTERM, _stop)

try:
    while running:
        msgs = consumer.consume(num_messages=50, timeout=1.0)
        if not msgs:
            continue
        events = []
        for m in msgs:
            if m.error():
                raise KafkaException(m.error())
            events.append(json.loads(m.value()))
        index_events(events)                    # 청킹 → 임베딩 → ES bulk, 실패 건은 DLQ로
        consumer.commit(asynchronous=False)     # 처리가 끝난 뒤에 커밋
finally:
    consumer.close()                            # 그룹에서 정상적으로 나감
```

- `subscribe()`는 "이 topic을 그룹으로 읽겠다"는 선언입니다. 어느 partition을 맡을지는 그룹이 정해 줍니다.
- `consume()`은 최대 50건을 가져옵니다. 한 건씩 받으려면 `poll()`을 씁니다. 두 함수 모두 그룹에 "살아서 다음 일을 받고 있다"는 신호를 겸합니다.
- `commit()`을 인자 없이 부르면 맡은 partition마다 "지금까지 받아 간 마지막 메시지 + 1"을 커밋합니다.
- `close()`는 커밋을 마무리하고 그룹에 나간다고 알립니다. 부르지 않고 프로세스가 끝나면 그룹은 세션 제한 시간(기본 45초)이 지나야 이 컨슈머가 사라진 것을 압니다. 그동안 이 컨슈머가 맡던 partition은 아무도 읽지 않습니다.

## offset 커밋: 언제 적느냐가 결과를 바꾼다

<Term>offset 커밋</Term>은 그룹이 partition마다 "다음에 읽을 위치"를 브로커에 적는 일입니다. 컨슈머가 재시작되거나 partition이 다른 컨슈머로 넘어가면 이 값부터 읽습니다. 그래서 처리와 커밋의 순서가 장애 때의 결과를 정합니다.

| 순서 | 커밋과 처리 사이에 컨슈머가 죽으면 | 결과 |
|---|---|---|
| 커밋 → 처리 | 커밋은 됐는데 처리는 안 됨 | 그 메시지는 영영 처리되지 않음(유실) |
| 처리 → 커밋 | 처리는 됐는데 커밋은 안 됨 | 다음 주인이 다시 처리(중복) |

색인은 중복이 유실보다 낫습니다. 같은 청크 ID로 다시 쓰면 결과가 같기 때문입니다([색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)의 멱등 ID). 그래서 위 코드는 처리 뒤에 커밋합니다. 이런 전달 방식을 at-least-once라고 하며 중복을 어떻게 흡수하는지는 [전달 보장](./delivery-semantics.md)에서 봅니다.

### 자동 커밋은 왜 끄나

`enable.auto.commit`의 기본값은 `true`이고 5초(`auto.commit.interval.ms`)마다 offset을 알아서 커밋합니다. 그런데 이때 커밋되는 offset은 처리가 끝났는지와 상관없이 정해집니다. confluent-kafka는 메시지를 앱에 돌려주는 순간 그 offset을 "커밋할 값"으로 적어 두고(`enable.auto.offset.store` 기본 `true`), 백그라운드 스레드가 5초마다 그 값을 커밋합니다. 앱이 50건을 받아 임베딩하는 데 40초가 걸리면, 처리하는 동안 커밋이 먼저 나갑니다. 그 사이에 파드가 OOMKilled로 죽으면 50건은 커밋된 채 처리되지 않습니다.

자동 커밋을 쓰고 싶다면 offset을 적어 두는 시점을 처리 뒤로 옮깁니다.

```python
consumer = Consumer({
    # ...
    "enable.auto.commit": True,
    "enable.auto.offset.store": False,   # 받았다고 바로 적지 않음
})
# 처리가 끝난 메시지만 커밋 대상으로 적어 둔다
index_events(events)
for m in msgs:
    consumer.store_offsets(message=m)
```

Java 클라이언트의 자동 커밋은 다음 `poll()`을 부를 때 이전 `poll()`이 돌려준 offset을 커밋하므로, 루프 안에서 처리를 끝내고 다음 `poll()`을 부르는 구조라면 처리 뒤에 커밋됩니다. 같은 이름의 설정이라도 클라이언트마다 동작이 다르다는 점을 기억해 둡니다.

## 리밸런스

<Term>리밸런스</Term>는 그룹이 partition을 컨슈머들에게 다시 나누는 과정입니다. 이런 때 일어납니다.

- **컨슈머가 들어오거나 나갈 때**: 파드를 늘리거나 줄일 때, 배포로 파드가 교체될 때입니다.
- **컨슈머가 신호를 끊었을 때**: 백그라운드 heartbeat가 세션 제한 시간(기본 45초) 동안 오지 않으면 죽었다고 봅니다. 파드가 노드째 사라지거나 네트워크가 끊긴 경우입니다.
- **poll 간격이 너무 길 때**: `max.poll.interval.ms`(기본 300초) 안에 다음 `poll()`/`consume()`을 부르지 않으면 컨슈머 스스로 그룹을 떠납니다. 문제점의 경우입니다.
- **읽는 topic의 partition 수가 바뀌거나 구독 목록이 바뀔 때**

heartbeat와 poll 간격은 따로 검사합니다. heartbeat는 라이브러리의 백그라운드 스레드가 보내므로 임베딩이 오래 걸려도 계속 나갑니다. 그래서 "프로세스는 살아 있는데 일이 멈춘" 경우를 잡으려고 poll 간격을 따로 봅니다. 문제점의 컨슈머는 heartbeat로는 멀쩡했지만 poll 간격에 걸렸습니다.

### 느린 처리와 max.poll.interval.ms

<Term>max.poll.interval.ms</Term>는 앱이 처리 한 번에 쓸 수 있는 시간의 상한입니다. 정확히는 "`consume()`이 돌려준 메시지를 처리하고 다음 `consume()`을 부르기까지"의 최대 시간입니다. 문제점을 숫자로 다시 보면 이렇습니다.

| 설정 | batch 하나의 청크 수 | 처리 시간(초당 청크 40개) | 300초 안에 끝나나 |
|---|---|---|---|
| 200건, 평소 문서(청크 5개) | 1,000 | 25초 | 끝남 |
| 200건, 긴 문서(청크 60개) | 12,000 | 300초 | 넘김 |
| 50건, 긴 문서(청크 60개) | 3,000 | 75초 | 끝남 |

고치는 방향은 셋이고 보통 함께 씁니다.

1. **batch를 작게**: `num_messages`를 줄입니다. 더 정확하게는 문서 수가 아니라 청크 수로 batch를 끊습니다. 청크가 2,000개를 넘으면 그 자리에서 처리하고 커밋하는 식입니다.
2. **상한을 넉넉하게**: `max.poll.interval.ms`를 최악의 batch 처리 시간보다 여유 있게 올립니다. 위 코드의 15분이 그 예입니다. 너무 크게 잡으면 정말로 멈춘 컨슈머를 늦게 알아챕니다.
3. **처리 시간을 잰다**: batch마다 걸린 시간과 청크 수를 메트릭으로 남겨 상한에 얼마나 가까운지 봅니다.

임베딩 서버가 아예 응답하지 않아 처리가 끝없이 길어지는 경우도 있습니다. 임베딩 호출에 타임아웃을 두고 실패한 이벤트는 `docs.ingest.dlq`로 보낸 뒤 다음으로 넘어가야 partition 전체가 한 메시지에 묶이지 않습니다.

### 리밸런스 동안 무슨 일이 생기나

예전 방식(지금은 classic 프로토콜이라 부름)에서는 그룹 안의 컨슈머 하나가 할당을 계산하고 모든 컨슈머가 이 과정에 맞춰 멈췄다 다시 시작합니다. confluent-kafka의 기본 할당 방식(`range,roundrobin`)은 리밸런스 때마다 모든 컨슈머가 맡던 partition을 전부 내려놓고 새로 받습니다. 파드 6개짜리 `indexer`를 롤링 업데이트하면 파드가 하나씩 나가고 들어올 때마다, 많게는 12번, 그룹 전체가 멈춥니다. `cooperative-sticky` 방식을 고르면 옮겨 갈 partition만 내려놓아 멈춤이 줄어듭니다.

Kafka 4.0부터는 새 리밸런스 프로토콜(KIP-848)이 정식 기능입니다. 할당 계산을 브로커의 그룹 코디네이터가 맡고 컨슈머는 heartbeat로 자기 몫이 바뀌었는지 받아 옵니다. 그룹 전체가 맞춰 멈추는 단계가 없고 옮겨 갈 partition을 가진 컨슈머만 그 partition을 내려놓습니다. 나머지 컨슈머는 하던 일을 계속합니다.

2026년 12월 기준 상태는 이렇습니다.

- 브로커: Kafka 4.0 이상이면 기본으로 받아 줍니다.
- 클라이언트: 기본값은 여전히 `classic`이고 `group.protocol=consumer`로 직접 켭니다. Java `KafkaConsumer`는 5.0에서 기본값을 바꾸고 6.0에서 classic 지원을 빼는 계획(KIP-1274)이 Kafka 4.4 문서에 적혀 있습니다.
- confluent-kafka: 2.12.0부터 정식 지원입니다(이 글 기준 최신 2.16.2).
- 새 프로토콜에서는 클라이언트의 `session.timeout.ms`, `heartbeat.interval.ms`, `partition.assignment.strategy`를 쓰지 않습니다. 세션과 heartbeat는 브로커 설정(`group.consumer.session.timeout.ms` 기본 45초, `group.consumer.heartbeat.interval.ms` 기본 5초)이 정하고 할당 방식은 브로커가 고릅니다(기본 `uniform`). 클라이언트에서 고르려면 `group.remote.assignor`를 씁니다.
- `max.poll.interval.ms`는 새 프로토콜에서도 클라이언트가 그대로 검사합니다. 문제점의 리밸런스 반복은 프로토콜을 바꾼다고 풀리지 않습니다.

```python
consumer = Consumer({
    # ...
    "group.protocol": "consumer",   # KIP-848 (브로커 4.0+, confluent-kafka 2.12+)
})
```

리밸런스 콜백(`on_assign`, `on_revoke`)을 쓰는 코드라면 새 프로토콜에서는 콜백에 바뀐 partition만 들어옵니다. 콜백 안에서도 `assign()`/`unassign()` 대신 `incremental_assign()`/`incremental_unassign()`을 써야 합니다.

### static membership

배포나 OOMKilled로 컨슈머가 잠깐 재시작될 때도 리밸런스가 일어납니다. 나갈 때 한 번, 다시 들어올 때 한 번입니다. <Term>static membership</Term>은 컨슈머에게 고정 이름(`group.instance.id`)을 주어, 같은 이름으로 세션 제한 시간 안에 돌아오면 리밸런스 없이 원래 partition을 그대로 돌려주는 기능입니다.

이름은 재시작해도 같아야 하므로 파드 이름을 씁니다. Deployment 파드는 이름에 무작위 꼬리가 붙어 새 파드가 뜰 때마다 바뀌므로, 같은 이름이 돌아오는 것은 같은 파드 안에서 컨테이너만 재시작될 때뿐입니다. `indexer-0`, `indexer-1`처럼 이름이 고정되는 StatefulSet에서 돌려야 롤링 업데이트 때도 효과가 납니다(→ [DaemonSet과 StatefulSet](../workloads/daemonset-statefulset.md)).

```yaml
env:
  - name: POD_NAME
    valueFrom: {fieldRef: {fieldPath: metadata.name}}
```

```python
"group.instance.id": os.environ["POD_NAME"],
```

대가도 있습니다. static 멤버는 정말로 사라져도 세션 제한 시간(45초)이 지나기 전에는 partition이 다른 컨슈머로 넘어가지 않습니다. 그동안 그 partition의 lag이 쌓입니다. 또 같은 `group.instance.id`로 두 프로세스가 동시에 뜨면 새 프로토콜에서는 나중에 들어온 쪽이 `UNRELEASED_INSTANCE_ID` 오류로 막힙니다.

## partition보다 컨슈머가 많으면

그룹 안에서 partition 하나는 컨슈머 하나만 맡으므로 partition 6개에 컨슈머 7개면 하나는 놉니다. 브로커 한 대짜리 시험 환경에서 `indexer` 그룹에 컨슈머 7개를 붙여 실제로 본 결과입니다(새 프로토콜, Kafka 4.3.1).

```text
$ kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group indexer --members
GROUP    CONSUMER-ID             HOST        CLIENT-ID   #PARTITIONS
indexer  velqDZUnSwCgWBDLjdMw0g  /127.0.0.1  indexer-5   1
indexer  Sjbp-TpyRG-wQuoRXfUOgA  /127.0.0.1  indexer-6   1
indexer  GBb6aTzeQoKgRtcs2qtw1A  /127.0.0.1  indexer-2   0
...

$ kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group indexer --state
GROUP    COORDINATOR (ID)      ASSIGNMENT-STRATEGY  STATE   #MEMBERS
indexer  localhost:9092  (1)   uniform              Stable  7
```

`indexer-2`의 `#PARTITIONS`가 0입니다. 이 파드는 그룹에 들어와 있고 CPU와 메모리를 쓰지만 아무것도 읽지 않습니다. 쓸모가 없지는 않아서 다른 컨슈머가 죽으면 바로 그 partition을 넘겨받는 대기 인원이 됩니다. 처리량을 늘리려고 파드를 6개보다 많이 띄우는 것은 소용이 없고 partition을 늘리거나([토픽 설계와 스키마](./topic-design.md)) 컨슈머 하나의 처리량을 올려야 합니다. lag을 보고 파드 수를 자동으로 조절하는 KEDA도 기본으로 partition 수를 넘겨 늘리지 않습니다(→ [KEDA와 Karpenter](../ecosystem/keda-karpenter.md)).

## lag 읽기

<Term k="consumer lag">lag</Term>은 partition마다 "끝 offset − 커밋된 offset"이고 아직 처리하지 않은 메시지 수입니다. 그룹 전체의 lag은 partition별 lag의 합입니다.

<ConsumerLagOffsets />

그림은 초기 전체 적재를 시작하고 30분이 지난 시점의 `indexer`입니다. 숫자로 따라가 봅니다.

- 들어오는 속도: 문서 20만 건을 30분(1,800초)에 걸쳐 보냈으니 초당 약 111건
- 처리 속도: 파드 하나가 초당 문서 10건(평소 문서 기준, 설명용 값), 파드 6개면 초당 60건
- 30분 동안 처리한 양: 60 × 1,800 = 108,000건
- 30분 시점의 lag: 200,000 − 108,000 = 92,000건

그림의 partition별 lag(15,050~15,610)을 더하면 92,000입니다. 이제 더 들어오는 이벤트가 없으니 lag은 초당 60건씩 줄어 92,000 ÷ 60 ≈ 1,533초, 약 26분 뒤에 0이 됩니다. 전체 적재는 시작부터 약 56분(200,000 ÷ 60 ≈ 3,333초)에 끝납니다.

lag을 건수 말고 시간으로 바꿔 보면 감이 옵니다. lag이 92,000이고 처리 속도가 초당 60건이면, 지금 막 들어온 이벤트는 약 26분 뒤에야 검색에 반영됩니다. 같은 lag 1,000이라도 처리 속도가 초당 60건이면 17초, 초당 1건이면 17분입니다. 경보는 건수보다 "처리 속도로 나눈 시간"으로 거는 편이 뜻이 분명합니다.

평소에는 어떨까요. 하루 5만 건이 업무 시간 9시간에 80% 몰린다고 하면 초당 40,000 ÷ 32,400 ≈ 1.2건입니다. 처리 능력 초당 60건에 비해 한참 작으니 lag은 거의 0에 머물러야 합니다. 평소에 lag이 계속 늘고 있다면 처리 속도가 떨어졌거나(임베딩 서버 지연), 컨슈머가 리밸런스를 반복하고 있거나, 특정 partition에 이벤트가 몰린 것입니다.

```bash
kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group indexer
```

```text
GROUP    TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG    CONSUMER-ID  HOST  CLIENT-ID
indexer  docs.ingest  0          18010           33210           15200  ...
indexer  docs.ingest  1          18000           33480           15480  ...
...
```

출력을 읽을 때 볼 점입니다.

- **한 partition만 lag이 크면**: 그 partition의 컨슈머가 느리거나, 한 메시지에서 계속 실패하고 있거나, key가 쏠렸습니다(→ [프로듀서](./producer.md#key-고르기와-partition-쏠림)).
- **CONSUMER-ID가 `-`이면**: 그 partition을 맡은 컨슈머가 없습니다. 그룹이 리밸런스 중이거나 모두 꺼져 있습니다.
- **lag이 batch 크기만큼 오르내리면**: 정상입니다. 처리 뒤에 커밋하므로 처리 중인 batch는 lag에 포함됩니다.

lag이 늘어날 때 원인을 좁히는 순서와 지난 메시지를 다시 처리하는 방법은 [모니터링과 장애 대응](./kafka-troubleshooting.md)에 있습니다.

## auto.offset.reset: 커밋 기록이 없을 때

<Term>auto.offset.reset</Term>은 그룹에 이 partition의 커밋 기록이 없을 때 어디서부터 읽을지 정합니다. 커밋 기록이 있으면 이 설정은 쓰이지 않습니다.

| 값 | 시작 위치 | 쓰는 경우 |
|---|---|---|
| `latest`(기본값) | 지금 끝. 이전 메시지는 건너뜀 | 지난 데이터가 필요 없는 실시간 알림 |
| `earliest` | 남아 있는 가장 오래된 메시지 | 색인처럼 빠짐없이 처리해야 할 때 |
| `none` | 시작하지 않고 오류 | 시작 위치를 사람이 정해야 할 때 |

`ingest-api`를 먼저 배포해 하루 동안 이벤트를 쌓은 뒤 `indexer`를 처음 띄웠다고 합시다. 기본값 `latest`라면 그 하루 치를 건너뛰고 지금부터 읽습니다. 오류도 경고도 없이 문서 수만 건이 검색에 빠집니다. 색인용 컨슈머는 `earliest`로 둡니다.

커밋 기록은 "없던" 경우만 있는 것이 아니라 "사라지는" 경우도 있습니다. 그룹의 컨슈머가 모두 꺼진 상태로 7일(`offsets.retention.minutes` 기본값)이 지나면 커밋된 offset이 지워집니다. 오래 꺼 두었던 `indexer`를 다시 켜면 `earliest` 규칙대로 retention 안에 남은 모든 메시지를 처음부터 다시 처리합니다. 색인이 멱등이라 결과는 같지만 시간이 듭니다. Java 클라이언트는 `by_duration:P1D`처럼 "지금부터 하루 전" 위치를 시작점으로 주는 값도 받습니다.

## 흔한 실수

- **자동 커밋을 켠 채 오래 걸리는 처리를 합니다.** confluent-kafka는 처리 전에 커밋할 수 있습니다. 끄고 처리 뒤에 커밋하거나 `enable.auto.offset.store=False`와 `store_offsets()`를 씁니다.
- **batch 크기를 문서 수로만 정합니다.** 긴 문서가 몰리면 처리 시간이 `max.poll.interval.ms`를 넘어 리밸런스가 반복됩니다. 청크 수로 끊습니다.
- **`close()` 없이 프로세스를 끝냅니다.** 그룹이 45초 뒤에야 알아채고 그동안 partition이 멈춥니다. SIGTERM을 받아 루프를 빠져나와 `close()`를 부릅니다.
- **partition보다 파드를 많이 띄우고 처리량이 늘기를 기대합니다.** 남는 파드는 놉니다.
- **기본값 `latest`로 색인 컨슈머를 처음 띄웁니다.** 이전에 쌓인 이벤트를 건너뜁니다.
- **Deployment에 `group.instance.id`로 파드 이름을 줍니다.** 롤링 업데이트 때마다 이름이 바뀌어 효과가 없습니다. 오히려 사라진 이름이 맡던 partition을 45초 동안 아무도 읽지 않습니다.
- **새 프로토콜을 켜고 `session.timeout.ms`를 클라이언트에서 조정합니다.** 쓰이지 않습니다. 브로커의 `group.consumer.session.timeout.ms`를 바꿉니다.

## 정리

1. 컨슈머는 poll 루프로 "가져오기 → 처리 → 커밋"을 반복하고 끝날 때 `close()`
2. 커밋 → 처리 순서면 유실, 처리 → 커밋 순서면 중복. 색인은 처리 뒤에 커밋하고 중복은 멱등 색인으로 흡수
   - confluent-kafka 자동 커밋은 처리 전에 커밋될 수 있음
3. 리밸런스는 컨슈머가 들고 날 때, heartbeat가 끊길 때, `max.poll.interval.ms`(기본 300초)를 넘길 때 일어남
   - 처리가 느려 상한을 넘기면 커밋 없이 쫓겨나 같은 batch를 반복 처리. batch를 청크 수로 끊고 상한을 넉넉히
4. KIP-848 새 프로토콜은 Kafka 4.0부터 정식, 클라이언트는 `group.protocol=consumer`로 켬(2026년 12월 기준 기본값 아님)
   - 브로커가 할당하고 옮겨 갈 partition만 멈춤. 세션 설정은 브로커 쪽으로 이동
5. static membership(`group.instance.id`)은 재시작 때 리밸런스를 없앰. 이름이 고정되는 StatefulSet과 맞음
6. partition 수가 그룹의 최대 동시 컨슈머 수. 넘는 컨슈머는 `#PARTITIONS` 0
7. lag = 끝 offset − 커밋된 offset. 처리 속도로 나누면 반영 지연 시간
8. `auto.offset.reset` 기본값 `latest`는 처음 띄울 때 이전 이벤트를 건너뜀. 색인 컨슈머는 `earliest`

## 퀴즈

<Quiz items={[
  {ask: 'indexer가 메시지를 100건씩 받아 처리합니다. 문서 하나당 청크 30개, 파드 하나가 초당 청크 20개를 임베딩합니다. max.poll.interval.ms가 기본값(300초)일 때 일어나는 일은?', opts: ['batch 하나에 150초가 걸리므로 문서가 길어져도 안전하다', 'batch 하나에 600초가 걸려 매번 쫓겨난다', 'batch 하나에 150초라 지금은 상한 안이지만 청크가 60개인 문서가 몰리면 300초가 되어 쫓겨날 수 있다'], ans: 2, why: '100 × 30 = 3,000개, 3,000 ÷ 20 = 150초로 지금은 300초 안입니다. 같은 batch 크기에서 문서당 청크가 60개가 되면 6,000 ÷ 20 = 300초로 상한에 도달해 리밸런스가 반복될 수 있습니다. batch를 문서 수가 아니라 청크 수로 끊어야 하는 이유입니다.'},
  {ask: 'partition 6개인 topic에서 그룹 lag이 30,000이고 파드 6개가 각각 초당 5건을 처리합니다. 새 이벤트가 더 들어오지 않는다면 lag이 0이 되기까지 대략 얼마나 걸립니까?', opts: ['약 17분', '약 100분', '약 6분'], ans: 0, why: '처리 속도는 6 × 5 = 초당 30건이고 30,000 ÷ 30 = 1,000초, 약 17분입니다. 파드를 12개로 늘려도 partition이 6개라 6개만 일하므로 이 시간은 줄지 않습니다.'},
  {ask: '새로 만든 consumer group으로 indexer를 처음 배포했습니다. topic에는 이미 이틀 치 이벤트가 쌓여 있고 auto.offset.reset은 설정하지 않았습니다. indexer가 처음 처리하는 메시지는?', opts: ['이틀 전 가장 오래된 메시지', '배포 이후에 새로 들어온 메시지', '그룹 이름이 같은 이전 그룹의 offset부터'], ans: 1, why: '커밋 기록이 없는 새 그룹은 auto.offset.reset을 따르고 기본값은 latest입니다. 쌓여 있던 이틀 치는 건너뜁니다. 색인 컨슈머는 earliest로 두어야 합니다.'},
]} />

## 영상으로 보기

- [kafka 조금 아는 척하기 3 (개발자용)- 컨슈머](https://www.youtube.com/watch?v=xqrIDHbGjOY): 최범균, 약 12분

<details>
<summary>더 깊이: classic 프로토콜의 단계, 커밋을 비동기로 할 때, pause/resume, 참고한 문서</summary>

**classic 프로토콜의 단계.** classic 리밸런스는 두 번의 요청으로 이뤄집니다. 모든 컨슈머가 그룹 코디네이터(브로커)에 JoinGroup을 보내면 코디네이터가 그중 하나를 리더로 정해 멤버 목록을 넘기고 리더 컨슈머가 클라이언트 쪽에서 할당을 계산해 SyncGroup으로 돌려보냅니다. 코디네이터는 이 결과를 각 멤버에게 나눠 줍니다. 모든 멤버가 JoinGroup을 보낼 때까지 기다리는 단계가 있어서 느린 멤버 하나가 그룹 전체를 붙잡습니다. eager 방식(`range`, `roundrobin`)에서는 JoinGroup 전에 모든 partition을 내려놓고 cooperative 방식은 옮길 partition만 두 번째 리밸런스에서 내려놓습니다. KIP-848은 이 계산을 코디네이터로 옮기고 멤버마다 heartbeat로 따로 맞춰 가는 방식이라 그룹 전체가 맞춰 기다리는 단계가 없습니다.

**커밋을 비동기로 할 때.** `commit(asynchronous=False)`는 브로커 응답을 기다리므로 batch마다 왕복 시간이 더해집니다. batch가 작고 많다면 `asynchronous=True`로 보내고 결과는 `on_commit` 콜백으로 확인할 수 있습니다. 대신 비동기 커밋은 결과를 기다리지 않으므로 실패를 콜백에서 따로 확인해야 합니다. 그래서 보통 루프 안에서는 비동기로, 종료 직전과 partition을 내려놓기 직전(`on_revoke`)에는 동기로 커밋합니다.

**pause/resume.** 처리 시간을 짧게 나누기 어렵다면 처리를 별도 스레드에 맡기고 메인 루프는 맡은 partition을 `pause()`한 채 `poll()`을 계속 불러 그룹에 살아 있음을 알릴 수 있습니다. pause된 partition에서는 메시지가 오지 않으므로 처리가 끝나면 커밋하고 `resume()`합니다. 구현이 복잡하고 리밸런스 중에 처리 스레드를 멈추는 처리까지 해야 하므로, 먼저 batch를 작게 하는 방법을 써 봅니다.

**heartbeat 스레드와 GIL.** confluent-kafka의 heartbeat는 C 라이브러리(librdkafka)의 자체 스레드에서 돌므로 Python 코드가 CPU를 오래 써도 끊기지 않습니다. 끊기는 것은 `max.poll.interval.ms` 쪽입니다.

참고한 문서 (2026년 12월 확인. Apache Kafka 4.4, confluent-kafka 2.16.2 기준, 명령 출력은 Kafka 4.3.1에서 실제로 확인)

- Consumer 설정(max.poll.interval.ms, session.timeout.ms, enable.auto.commit, auto.offset.reset, group.protocol, group.instance.id): https://kafka.apache.org/44/configuration/consumer-configs/
- Consumer Rebalance Protocol(KIP-848 상태, 쓰지 않는 설정, 5.0·6.0 계획): https://kafka.apache.org/44/operations/consumer-rebalance-protocol/
- KIP-848 The Next Generation of the Consumer Rebalance Protocol: https://cwiki.apache.org/confluence/display/KAFKA/KIP-848%3A+The+Next+Generation+of+the+Consumer+Rebalance+Protocol
- KIP-1274 Deprecate and remove support for Classic rebalance protocol in KafkaConsumer: https://cwiki.apache.org/confluence/display/KAFKA/KIP-1274:+Deprecate+and+remove+support+for+Classic+rebalance+protocol+in+KafkaConsumer
- Broker 설정(group.consumer.session.timeout.ms, group.consumer.heartbeat.interval.ms, group.consumer.assignors, offsets.retention.minutes): https://kafka.apache.org/44/configuration/broker-configs/
- librdkafka 설정(enable.auto.offset.store, partition.assignment.strategy, group.protocol): https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md
- confluent-kafka-python KIP-848 이전 안내(2.12.0 정식, static membership, incremental_assign): https://github.com/confluentinc/confluent-kafka-python/blob/master/docs/kip-848-migration-guide.md
- librdkafka 변경 이력(2.12.0에서 KIP-848 정식): https://docs.confluent.io/kafka-clients/librdkafka/current/changelog.html
- KIP-345 Static membership: https://cwiki.apache.org/confluence/display/KAFKA/KIP-345%3A+Introduce+static+membership+protocol+to+reduce+consumer+rebalances

</details>
