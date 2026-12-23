---
title: 모니터링과 장애 대응 (Kafka monitoring, troubleshooting)
sidebar_position: 9
sidebar_custom_props:
  short: Kafka 장애 대응
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KafkaTroubleshootingHiddenLag from '@site/src/components/viz/infra/kafka/KafkaTroubleshootingHiddenLag';
import KafkaTroubleshootingLagPatterns from '@site/src/components/viz/infra/kafka/KafkaTroubleshootingLagPatterns';
import Term from '@site/src/components/Term';

Kafka를 사이에 두면 `ingest-api`와 `indexer`가 서로를 기다리지 않습니다. 같은 이유로 `indexer`가 멈춰도 `ingest-api`는 멀쩡해 보입니다. 이 페이지는 `docs.ingest` → `indexer` → Elasticsearch 파이프라인에서 무엇을 지표로 보고 증상이 나타나면 어떤 명령으로 원인을 좁히며 지나간 메시지를 어떻게 다시 처리하는지 정리합니다. 명령은 [쿠버네티스에서 운영하기](./strimzi.md)에서 만든 `rag-kafka` 클러스터와 `kafka-cli` 파드를 씁니다.

이런 상황에서 쓰입니다.

- **"어제 고친 규정이 아직 옛 내용으로 답변된다"는 문의가 왔을 때**: API도 Kafka도 오류가 없는데 검색 결과가 늦습니다.
- **`indexer` 파드가 계속 재시작하거나 같은 로그가 반복될 때**
- **`ingest-api`가 EAI에 시간 초과로 응답할 때**
- **배포한 청킹 코드에 버그가 있어 특정 시점부터 다시 색인해야 할 때**
- **경보 규칙을 처음 만들 때**: 무엇에 경보를 걸어야 하는지 정해야 합니다.

## 문제점

평일 오전, 임베딩 서버가 느려졌다고 합시다. 수치는 설명용 값입니다. `docs.ingest`에는 시간당 5,000건씩 이벤트가 들어오고, `indexer` 파드 3개는 평소 시간당 21,600건(파드당 초당 2건)을 처리합니다. 09:00부터 임베딩 요청 대부분이 429(요청 과다)로 돌아와 재시도하느라 처리량이 시간당 1,000건으로 떨어집니다.

<KafkaTroubleshootingHiddenLag />

그림 위쪽 줄은 이 동안 `ingest-api`가 본 세상입니다. 이벤트를 받아 Kafka에 쓰고 200을 돌려주는 일은 아무 문제가 없습니다. EAI도, `ingest-api`의 오류율 지표도 정상입니다. 아래쪽 그래프에서 처리되지 않은 이벤트 수, 곧 <Term>consumer lag</Term>은 시간당 5,000 − 1,000 = 4,000건씩 쌓여 11:00에 8,000건이 됩니다.

건수만 보면 크기를 가늠하기 어렵습니다. 시간으로 바꿔 봅니다. 09:00부터 11:00까지 들어온 이벤트는 10,000건이고 그중 처리된 것은 2,000건입니다. 이벤트는 partition 안에서 들어온 순서대로 처리되니 처리된 것은 앞쪽 2,000건, 곧 09:00~09:24에 들어온 것입니다. 11:00에 검색되는 문서는 09:24까지의 변경만 반영돼 있어 1시간 36분 늦습니다. 사용자는 이것을 "답이 틀렸다"로 겪습니다.

Kafka가 장애를 숨긴다는 것이 이 페이지의 출발점입니다. 앞단이 정상이라는 것은 뒷단이 정상이라는 증거가 아닙니다. 그래서 lag을 직접 재고 경보를 걸어야 합니다.

## 꼭 볼 지표

| 지표 | Prometheus 이름(Strimzi 예제 기준) | 정상 | 무엇을 뜻하나 |
|---|---|---|---|
| consumer lag | `kafka_consumergroup_lag` | 낮고 오르내림 | 쌓였지만 처리 안 된 건수. 계속 오르면 처리가 유입을 못 따라감 |
| under-replicated partitions | `kafka_server_replicamanager_underreplicatedpartitions` | 0 | 복제본 중 일부가 leader를 못 따라감. 브로커 장애·재시작·디스크 느림 |
| under-min-ISR partitions | `kafka_server_replicamanager_underminisrpartitioncount` | 0 | ISR이 `min.insync.replicas`보다 적음. `acks=all` 쓰기가 실패함 |
| offline partitions | `kafka_controller_kafkacontroller_offlinepartitionscount` | 0 | leader가 없는 partition. 읽기도 쓰기도 안 됨 |
| active controller 수 | `kafka_controller_kafkacontroller_activecontrollercount` | 클러스터 합이 1 | 0이면 메타데이터를 쓸 controller가 없음 |
| ISR shrink 비율 | `kafka_server_replicamanager_isrshrinks_total` | 롤링 재시작 때만 오름 | 평소에 자주 오르면 브로커가 자꾸 뒤처짐(네트워크, GC, 디스크) |
| 요청 지연 | JMX `kafka.network:type=RequestMetrics,name=TotalTimeMs,request=Produce` | 평소 값 유지 | produce·fetch 처리 시간. 브로커 과부하의 첫 신호 |
| 디스크 남은 양 | `kubelet_volume_stats_available_bytes` | 20% 이상 | 브로커 PVC. 다 차면 그 볼륨의 partition이 offline |

<Term>under-replicated partition</Term>은 브로커 하나가 잠깐 재시작해도 생기니 짧은 것은 정상입니다. 몇 분 넘게 0이 아니면 봅니다. <Term>offline partition</Term>과 under-min-ISR은 그 순간 쓰기가 실패하고 있다는 뜻이라 바로 경보합니다.

요청 지연은 Strimzi 예제 JMX Exporter 설정(`kafka-metrics.yaml`)이 `RequestMetrics`를 일부러 뺍니다. 시계열이 많아서입니다. 보려면 `request=Produce`와 `FetchConsumer`만 고르는 규칙을 추가합니다.

브로커 지표만으로는 부족합니다. `indexer`가 직접 내놓는 지표가 원인을 좁혀 줍니다. 초당 처리 이벤트 수, 임베딩 호출 지연과 429 횟수, bulk 실패 수, DLQ로 보낸 수입니다. `/metrics`를 여는 방법은 [Prometheus와 Grafana](../ecosystem/prometheus.md)에 있습니다.

경보 규칙의 예입니다. lag은 건수와 함께 "그 건수를 지금 처리 속도로 다 처리하는 데 걸리는 시간"으로도 봅니다.

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata: {name: kafka-indexer, namespace: rag}
spec:
  groups:
    - name: indexer
      rules:
        - alert: IndexerLagHigh
          expr: sum(kafka_consumergroup_lag{consumergroup="indexer"}) > 2000
          for: 15m
        - alert: IndexerLagMinutesHigh          # 지금 속도로 lag을 다 치우는 데 걸리는 분
          expr: |
            sum(kafka_consumergroup_lag{consumergroup="indexer"})
              / clamp_min(sum(rate(kafka_consumergroup_current_offset{consumergroup="indexer"}[10m])), 0.01)
              / 60 > 30
          for: 10m
        - alert: DlqIncoming
          expr: sum(increase(kafka_topic_partition_current_offset{topic="docs.ingest.dlq"}[1h])) > 20
        - alert: UnderMinIsr
          expr: max(kafka_server_replicamanager_underminisrpartitioncount) > 0
          for: 1m
        - alert: OfflinePartitions
          expr: sum(kafka_controller_kafkacontroller_offlinepartitionscount) > 0
```

`IndexerLagMinutesHigh`는 처리 속도가 0에 가까우면 아주 큰 값이 되어 바로 울립니다. `clamp_min`은 0으로 나누지 않게 하는 장치입니다. 임계값 2,000건과 30분은 이 시스템의 하루 이벤트 수와 "검색 반영이 얼마나 늦어도 괜찮은가"에서 정한 값이라 시스템마다 다릅니다. 앞 그림에서는 09:30에 lag이 2,000건을 넘고 15분 뒤인 09:45에 경보가 울립니다.

## 확인 명령

아래 명령은 `kafka-cli` 파드에서 실행합니다. 접속 옵션이 길어서 셸 변수 `BS`에 담아 씁니다.

```bash
BS='--bootstrap-server rag-kafka-kafka-bootstrap:9093 --command-config /tmp/admin.properties'
kubectl -n rag exec kafka-cli -- bin/kafka-consumer-groups.sh $BS --describe --group indexer
```

### consumer group 읽기

```text
GROUP    TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG    CONSUMER-ID         HOST         CLIENT-ID
indexer  docs.ingest  0          120411          120588          177    indexer-7f9c-a1...  /10.0.4.21   indexer-7f9c
indexer  docs.ingest  1          118002          131877          13875  indexer-7f9c-a1...  /10.0.4.21   indexer-7f9c
indexer  docs.ingest  2          119560          119702          142    indexer-5d2e-b7...  /10.0.4.35   indexer-5d2e
indexer  docs.ingest  3          121004          121130          126    indexer-5d2e-b7...  /10.0.4.35   indexer-5d2e
indexer  docs.ingest  4          117883          118020          137    indexer-c41a-9e...  /10.0.5.12   indexer-c41a
indexer  docs.ingest  5          120977          121091          114    indexer-c41a-9e...  /10.0.5.12   indexer-c41a
```

- `CURRENT-OFFSET`: 이 그룹이 커밋한 위치. 다음에 읽을 메시지 번호입니다.
- `LOG-END-OFFSET`: partition의 끝. 다음에 쓰일 메시지 번호입니다.
- `LAG`: 둘의 차이. partition 1만 13,875로 튀어 있습니다.
- `CONSUMER-ID`, `HOST`: 이 partition을 맡은 컨슈머. `-`이면 맡은 컨슈머가 없습니다.

한 번만 보면 판단하기 어렵습니다. 1~2분 뒤 다시 실행해 `CURRENT-OFFSET`이 움직이는지 봅니다. partition 1의 `CURRENT-OFFSET`이 118002에서 그대로이고 다른 partition은 계속 움직인다면, partition 1의 맨 앞 메시지(offset 118002)에서 처리가 막힌 것입니다.

lag의 모양을 보면 원인을 대체로 좁힐 수 있습니다.

<KafkaTroubleshootingLagPatterns />

- **모든 partition이 고르게 늘고 offset은 움직임**: 처리량이 유입을 못 따라갑니다. 앞의 임베딩 서버 장애가 이 모양입니다.
- **한 partition만 늘고 그 offset이 멈춤**: 그 위치의 메시지를 처리하지 못하는 것입니다. 다음 절의 poison pill입니다.
- **모든 partition이 늘고 `CONSUMER-ID`가 `-`**: 컨슈머가 그룹에 없습니다. 파드가 죽었거나 리밸런스가 끝나지 않고 반복됩니다.

그룹 자체의 상태는 `--state`로 봅니다. `Stable`이면 정상, `PreparingRebalance`나 `CompletingRebalance`가 계속 보이면 리밸런스가 반복되는 중이고 `Empty`는 멤버가 하나도 없다는 뜻입니다.

```bash
kubectl -n rag exec kafka-cli -- bin/kafka-consumer-groups.sh $BS --describe --group indexer --state
kubectl -n rag exec kafka-cli -- bin/kafka-consumer-groups.sh $BS --describe --group indexer --members
```

### topic과 복제 상태

```bash
# ISR이 복제본 수보다 적은 partition만
kubectl -n rag exec kafka-cli -- bin/kafka-topics.sh $BS --describe --under-replicated-partitions
# ISR이 min.insync.replicas보다 적은 partition만 (쓰기 실패 중)
kubectl -n rag exec kafka-cli -- bin/kafka-topics.sh $BS --describe --under-min-isr-partitions
# leader가 없거나 leader 브로커가 죽은 partition만
kubectl -n rag exec kafka-cli -- bin/kafka-topics.sh $BS --describe --unavailable-partitions
```

```text
	Topic: docs.ingest	Partition: 1	Leader: 4	Replicas: 3,4,5	Isr: 4,5	(뒤 칸 생략)
```

복제본은 3, 4, 5인데 ISR에 3이 없습니다. broker 3이 뒤처졌거나 내려가 있습니다. 같은 브로커가 여러 partition에서 빠져 있으면 그 브로커 파드를 봅니다(`kubectl -n rag describe pod rag-kafka-broker-3`, 로그, PVC). 출력이 비어 있으면 해당하는 partition이 없다는 뜻이라 정상입니다.

## 증상별 대응

| 증상 | 먼저 볼 것 | 흔한 원인 | 조치 |
|---|---|---|---|
| lag이 계속 늘어남 | lag 모양, `indexer` 처리 속도와 임베딩 지연 | 임베딩·ES 느려짐, 유입 급증 | 하위 서비스 복구, 컨슈머를 partition 수까지 늘림 |
| 리밸런스 반복 | `--state`, 컨슈머 로그의 `max.poll.interval.ms` 경고, 파드 재시작 | 한 묶음 처리가 5분을 넘김, probe에 죽음 | 묶음 크기 줄이기, 시간 한도 늘리기 |
| 같은 메시지를 끝없이 재처리 | partition 하나의 멈춘 offset, 반복되는 같은 예외 | 처리할 수 없는 메시지(poison pill) | 다시 해도 안 되는 오류는 DLQ로 보내고 넘어감 |
| 디스크 가득 | PVC 사용량, 브로커 로그 `No space left on device` | 보관 기간이 긴 topic, 세그먼트 단위 삭제 | PVC 늘리기, `KafkaTopic`의 retention 줄이기 |
| 프로듀서 시간 초과 | `--under-min-isr-partitions`, 브로커 연결 | ISR 부족, 인증·네트워크 문제 | 브로커 복구, `ingest-api`는 503을 돌려 EAI가 재시도하게 |

### lag이 계속 늘어날 때

먼저 처리 능력을 숫자로 봅니다. `indexer` 파드 하나가 이벤트 하나를 0.5초에 처리하면(청킹, 청크 5개 임베딩, bulk 색인) 파드당 시간당 7,200건, 3개면 21,600건입니다. 유입이 시간당 5,000건이니 평소에는 넉넉합니다. 임베딩이 이벤트당 2초로 느려지면 3개가 시간당 5,400건이라 겨우 버티고 그보다 느려지면 lag이 쌓입니다.

컨슈머를 늘리는 것은 partition 수까지만 효과가 있습니다. `docs.ingest`는 partition이 6개라 파드 6개면 시간당 43,200건(0.5초 기준)이 상한이고 7번째 파드는 맡을 partition이 없어 놉니다. 그보다 더 필요하면 partition을 늘리거나([토픽 설계와 스키마](./topic-design.md)) 컨슈머 안에서 여러 이벤트의 청크를 모아 임베딩을 배치로 부르는 식으로 이벤트당 시간을 줄입니다.

원인이 하위 서비스(임베딩 서버, ES)라면 컨슈머를 늘리는 것은 역효과입니다. 이미 429를 내는 임베딩 서버에 요청이 두 배로 몰립니다. 하위 서비스를 먼저 살립니다.

### 리밸런스가 반복될 때

컨슈머는 `poll`(Python 클라이언트에서는 `consume`)을 부른 뒤 `max.poll.interval.ms`(기본 300,000ms, 5분) 안에 다시 불러야 그룹에 남습니다. 넘기면 그룹에서 빠지고 리밸런스가 일어납니다.

`consume(num_messages=50)`으로 50건씩 가져와 건당 0.5초면 25초라 문제없습니다. 임베딩이 느려져 건당 8초가 되면 50건에 400초로 5분을 넘습니다. 그룹에서 빠지는 사이 커밋하지 못했으니 다른 파드가 그 partition을 넘겨받아 같은 50건을 처음부터 다시 처리하고 그 파드도 400초가 걸려 빠집니다. 리밸런스마다 모든 컨슈머가 잠깐 멈추니 전체 처리량도 떨어집니다.

대응은 한 묶음의 처리 시간을 한도 안에 두는 것입니다.

- 묶음을 줄입니다. 10건이면 건당 8초에도 80초입니다.
- 한도를 늘립니다. `max.poll.interval.ms`를 600,000으로 두되, 진짜로 멈춘 컨슈머를 알아차리는 시간도 그만큼 늦어집니다.
- 묶음 안에서 시간을 재다가 한도가 가까워지면 거기까지만 커밋하고 다음 `consume`을 부릅니다.

liveness probe가 느린 처리 중인 파드를 죽여 리밸런스가 반복되는 경우도 있습니다. 처리 루프와 상관없는 가벼운 HTTP 응답을 probe에 씁니다([Probe](../kubernetes/probes.md)). 새 리밸런스 프로토콜(KIP-848)은 리밸런스 때 모든 컨슈머가 멈추는 일을 줄이지만 `max.poll.interval.ms`는 그대로 적용됩니다. 자세한 것은 [컨슈머와 컨슈머 그룹](./consumer.md)에 있습니다.

### 같은 메시지를 끝없이 재처리할 때: poison pill

body가 깨진 JSON이거나, 필수 필드가 없거나, 임베딩 모델 입력 한도를 넘는 이벤트가 하나 들어왔다고 합시다. `indexer`는 예외를 내고 죽습니다. 커밋하지 못했으니 다시 뜨면 같은 메시지부터 읽어 또 죽습니다. 파드는 `CrashLoopBackOff`에 빠지고 그 partition의 lag만 쌓입니다. 이렇게 처리할 수 없어 소비를 막는 메시지를 <Term>poison pill</Term>이라고 합니다. 앞 출력의 partition 1이 이 모양입니다.

오류를 두 종류로 나눠 다룹니다.

- **다시 해도 같은 결과인 오류**: 형식 오류, 필수 필드 없음, 입력 길이 초과. 몇 번을 다시 해도 실패하니 바로 DLQ(`docs.ingest.dlq`)로 보내고 다음으로 넘어갑니다.
- **시간이 지나면 풀리는 오류**: 임베딩 429·시간 초과, ES 503. DLQ로 보내면 안 됩니다. 임베딩 서버가 한 시간 멈추면 그동안의 이벤트 5,000건이 전부 DLQ로 가고 다시 넣는 일만 커집니다. 몇 번 기다렸다 재시도하고 그래도 안 되면 처리를 멈춰 lag 경보가 울리게 둡니다.

```python
def handle_with_retry(msg, attempts=4):
    for i in range(attempts):
        try:
            return handle(msg)                 # 청킹 → 임베딩 → bulk 색인
        except Retryable:                      # 임베딩 429·시간 초과, ES 503
            time.sleep(2 ** i)                 # 1, 2, 4, 8초
    raise DownstreamDown(msg)                  # DLQ로 보내지 않고 멈춘다

for msg in consumer.consume(num_messages=20, timeout=1.0):
    try:
        handle_with_retry(msg)
    except NonRetryable as e:                  # 형식 오류, 필수 필드 없음, 입력 길이 초과
        send_to_dlq(msg, e)                    # header에 오류와 원래 topic·partition·offset
    consumer.store_offsets(msg)                # 처리했거나 DLQ로 보낸 것만 커밋 대상
```

`DownstreamDown`이 나면 프로세스를 끝내 재시작에 맡기거나, partition을 `pause()`한 채 `poll`을 계속 불러 그룹에 남아 기다립니다. 재시도 대기의 합(1+2+4+8 = 15초)에 묶음 크기를 곱한 값이 `max.poll.interval.ms`를 넘지 않게 묶음을 정합니다. 20건이면 최악 300초로 한도와 같으니 10건 정도로 줄이는 편이 안전합니다.

DLQ로 보낼 때 원래 topic, partition, offset, 오류 메시지를 header에 붙여 둡니다. 나중에 DLQ를 열었을 때 왜 실패했는지, 원본이 어디 있는지 바로 보입니다. DLQ 일반은 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에 있습니다.

### 디스크가 찰 때

브로커 PVC가 다 차면 그 볼륨에 있는 partition이 offline이 되고 볼륨이 하나뿐인 브로커는 멈춥니다. 디스크는 다 찬 뒤가 아니라 남은 양이 20% 밑일 때 경보로 알아야 합니다.

```bash
kubectl -n rag exec rag-kafka-broker-3 -- df -h /var/lib/kafka/data-0
# topic·partition별 크기(JSON)
kubectl -n rag exec kafka-cli -- bin/kafka-log-dirs.sh $BS --describe --topic-list docs.ingest,docs.ingest.dlq
```

retention은 메시지 단위가 아니라 세그먼트 파일 단위로 지웁니다. 세그먼트는 기본 1GiB(`segment.bytes`)가 차거나 7일(`segment.ms`)이 지나면 닫힙니다. 닫힌 세그먼트 안의 가장 새 메시지가 retention보다 오래돼야 파일째 지워집니다. 하루 400MB가 쌓이는 partition이라면 세그먼트 하나가 차는 데 약 2.5일이 걸립니다. retention 7일이면 첫 세그먼트는 2.5 + 7 = 9.5일째에야 지워집니다. 디스크에는 7일이 아니라 최대 9.5일어치가 남습니다. 디스크를 계산할 때 이만큼 더 잡습니다.

조치는 늘리기와 줄이기입니다. Strimzi에서는 `KafkaNodePool`의 볼륨 `size`를 늘리고(StorageClass가 확장을 지원할 때) 원인 topic의 `KafkaTopic`에서 `retention.ms`를 줄입니다. 브로커 파드에 들어가 로그 파일을 직접 지우면 Kafka가 아는 상태와 파일이 어긋나 복구가 더 어려워집니다. 하지 않습니다.

### 프로듀서가 시간 초과를 낼 때

`ingest-api`(confluent-kafka)는 메시지를 내부 큐에 넣고 백그라운드에서 보냅니다. 브로커가 받지 못하면 두 가지 오류가 납니다.

- 전달 콜백에 `Local: Message timed out`: `message.timeout.ms`(librdkafka 기본 300,000ms, 5분) 동안 재시도해도 못 보냈습니다.
- `produce()`에서 `BufferError: Local: Queue full`: 보내지 못한 메시지가 큐 한도(`queue.buffering.max.messages` 기본 100,000건)를 채웠습니다.

먼저 `--under-min-isr-partitions`를 봅니다. ISR이 모자라면 `acks=all` 쓰기가 `NOT_ENOUGH_REPLICAS`로 거절되고 클라이언트는 시간이 다 될 때까지 재시도합니다. 아니면 브로커에 연결하지 못하는 것입니다. 인증서 만료, 비밀번호 변경, NetworkPolicy를 봅니다.

`ingest-api`는 전달이 확인되기 전에 EAI에 200을 돌려주면 안 됩니다. 요청마다 `flush`로 전달을 기다리고 실패하면 503을 돌려 EAI가 다시 보내게 합니다. 이때 `message.timeout.ms`를 EAI의 HTTP 타임아웃보다 짧게(예: 30초) 둡니다. 5분 기본값 그대로면 EAI가 먼저 끊고 다시 보내 같은 이벤트가 두 번 들어갑니다. 설정은 [프로듀서](./producer.md)에 있습니다.

## 다시 처리하기

### offset을 시각으로 되돌리기

2026년 12월 17일 14:00(한국 시각)에 배포한 청킹 코드가 청크 경계를 잘못 잘랐고 18:00에 고쳤습니다. 14:00 이후 이벤트를 다시 색인해야 합니다. Kafka에 메시지가 남아 있으니(retention 7일) `indexer` 그룹의 offset을 14:00으로 돌립니다.

```bash
# 1. 그룹을 비운다. 멤버가 있으면 offset을 바꿀 수 없다
kubectl -n rag scale deploy/indexer --replicas=0
kubectl -n rag exec kafka-cli -- bin/kafka-consumer-groups.sh $BS --describe --group indexer --state   # Empty 확인

# 2. 미리 보기 (--dry-run이 기본)
kubectl -n rag exec kafka-cli -- bin/kafka-consumer-groups.sh $BS --group indexer --topic docs.ingest \
  --reset-offsets --to-datetime 2026-12-17T14:00:00.000+09:00 --dry-run

# 3. 실행하고 컨슈머를 다시 띄운다
kubectl -n rag exec kafka-cli -- bin/kafka-consumer-groups.sh $BS --group indexer --topic docs.ingest \
  --reset-offsets --to-datetime 2026-12-17T14:00:00.000+09:00 --execute
kubectl -n rag scale deploy/indexer --replicas=3
```

시간대를 꼭 붙입니다. `2026-12-17T14:00:00.000`처럼 시간대 없이 쓰면 UTC로 읽어 한국 시각 23:00이 됩니다. 14:00~23:00의 아홉 시간이 재처리에서 빠지는데 명령은 성공으로 끝납니다. `--dry-run` 출력의 `NEW-OFFSET`이 예상한 범위인지 봅니다.

다음 날 09:00에 되돌린다면 다시 읽을 이벤트는 19시간어치입니다. 하루 5만 건이 업무 시간에 몰린다면 대략 4만 건쯤이고(설명용 값) 평소 처리량 시간당 21,600건으로 약 2시간이 걸립니다. 18:00 이후 이미 바르게 처리된 이벤트도 다시 처리되는데, 색인이 멱등이면 결과가 같습니다([전달 보장](./delivery-semantics.md)). 운영 중인 `indexer`를 멈추고 싶지 않으면 새 그룹 `indexer-replay`를 만들어 그 구간만 읽게 하는 방법도 있습니다. 이때는 두 그룹이 임베딩 서버를 함께 쓰니 부하를 확인합니다.

### DLQ 다시 넣기

DLQ에 쌓인 것을 먼저 열어 봅니다.

```bash
kubectl -n rag exec kafka-cli -- bin/kafka-console-consumer.sh $BS --topic docs.ingest.dlq \
  --from-beginning --max-messages 5 \
  --property print.key=true --property print.headers=true
```

header의 오류를 보고 코드를 고치거나 원천에 데이터를 고쳐 달라고 한 뒤에 다시 넣습니다. 고치기 전에 넣으면 그대로 DLQ로 돌아옵니다. 다시 넣을 때는 작은 스크립트가 DLQ를 그룹 `dlq-replayer`로 읽어 원래 key(`doc_id`)와 value 그대로 `docs.ingest`에 씁니다.

순서를 조심합니다. DLQ에 있던 `doc-123`의 U 이벤트(`version: 8`)를 다시 넣는 사이 `doc-123`이 이미 지워졌을 수 있습니다(D, `version: 9`). 다시 넣은 U가 지운 문서를 되살리지 않도록 `indexer`가 버전을 비교해야 합니다. 이 장면은 [전달 보장](./delivery-semantics.md)의 "D가 I보다 먼저 처리될 때"에 있습니다.

## indexer 장애 시간표

앞 그림의 오전을 시간표로 정리합니다. 수치는 설명용 값입니다.

| 시각 | 일어난 일 | 보인 것 | 한 일 |
|---|---|---|---|
| 09:00 | 임베딩 서버 replica 2개 중 1개가 죽어 429 응답이 늘어남 | `indexer` 처리량 시간당 21,600 → 1,000건 | (아직 모름) |
| 09:30 | lag 2,000건 돌파 | Grafana의 lag 그래프 | (아직 모름) |
| 09:45 | lag 3,000건 | `IndexerLagHigh` 경보(15분 지속) | 당번이 확인 시작 |
| 10:00 | lag 4,000건 | `--describe`: 6개 partition이 고르게 늘고 offset은 움직임. DLQ는 그대로 | poison pill이 아니라 처리량 문제로 판단. 로그에서 429 확인 |
| 10:20 | 원인 확인 | 임베딩 서버 파드 하나가 OOMKilled | 임베딩 서버 메모리 limits 조정 후 재기동 |
| 11:00 | 임베딩 정상화, lag 8,000건 | 처리량 시간당 21,600건으로 회복 | 관찰 |
| 11:29 | lag 0 | 검색 반영 정상 | 사후 정리 |

복구 뒤 lag이 줄어드는 속도는 처리량에서 유입을 뺀 값입니다. 21,600 − 5,000 = 시간당 16,600건이라 8,000건을 치우는 데 약 29분이 걸렸습니다. 10:20에 원인을 알았을 때 `indexer`를 6개로 늘렸다면 43,200 − 5,000 = 38,200건이라 약 13분이면 됩니다. 하위 서비스가 정상으로 돌아온 뒤에만 늘립니다.

사후 정리에서 나올 만한 항목입니다.

- 경보가 45분 늦었습니다. 건수 경보에 더해 처리 속도가 평소의 절반 밑으로 떨어지면 울리는 경보를 둡니다.
- 429를 재시도 가능한 오류로 분류해 둔 덕분에 DLQ가 넘치지 않았고 다시 넣을 것도 없었습니다.
- 그사이 `ingest-api`와 EAI는 한 번도 오류를 내지 않았습니다. 검색 반영이 최대 1시간 36분 늦었다는 사실은 lag으로만 알 수 있었습니다.

## 흔한 실수

- **`ingest-api`의 오류율만 봄**: Kafka 뒤의 장애는 앞단 지표에 나타나지 않습니다. lag을 따로 봅니다.
- **`--to-datetime`에 시간대를 빼먹음**: UTC로 읽혀 아홉 시간이 어긋납니다.
- **컨슈머가 떠 있는 채로 offset reset**: 그룹이 비어 있지 않으면 거절됩니다. 먼저 `replicas=0`으로 내립니다.
- **재시도로 풀리는 오류를 DLQ로 보냄**: 하위 서비스 장애 동안의 이벤트가 전부 DLQ로 가고 순서도 흐트러집니다.
- **DLQ에 경보가 없음**: DLQ가 조용히 쌓이면 그 문서는 검색에서 영영 빠져 있습니다.
- **하위 서비스가 느린데 컨슈머를 늘림**: 429가 더 늘고 partition 수보다 많은 파드는 놉니다.
- **브로커 디스크에서 로그 파일을 직접 지움**: Kafka가 아는 상태와 어긋납니다. retention을 줄이거나 볼륨을 늘립니다.
- **`message.timeout.ms` 기본 5분을 그대로 둠**: EAI가 먼저 끊고 다시 보내 중복이 생깁니다.

## 정리

1. Kafka는 앞단과 뒷단을 떼어 놓아 뒷단 장애가 앞단 지표에 보이지 않음. lag을 직접 재고 경보를 둠
   - lag 건수와 함께 "지금 속도로 다 치우는 시간"과 "반영이 몇 분 늦었나"로 바꿔 봄
2. 꼭 볼 지표: consumer lag, under-replicated, under-min-ISR, offline partitions, active controller 수, ISR shrink, 요청 지연, 디스크
   - Strimzi 예제 JMX 설정은 RequestMetrics를 빼므로 요청 지연은 규칙을 추가해야 보임
3. `kafka-consumer-groups.sh --describe`를 두 번 실행해 lag 모양을 봄
   - 고르게 늘면 처리량 부족, 한 partition만 멈추면 poison pill, `CONSUMER-ID`가 `-`면 컨슈머 없음
4. 리밸런스 반복은 대개 한 묶음 처리가 `max.poll.interval.ms`(5분)를 넘긴 것. 묶음을 줄이거나 한도를 늘림
5. 다시 해도 같은 오류는 DLQ로, 시간이 지나면 풀리는 오류는 재시도 후 멈춤
6. retention은 세그먼트 단위라 디스크에는 retention보다 오래 남음. 파일을 직접 지우지 않음
7. 재처리: 그룹을 비우고 `--reset-offsets --to-datetime`(시간대 포함) → `--dry-run` → `--execute`. DLQ는 고친 뒤 다시 넣고 버전 비교로 순서를 지킴
8. lag이 줄어드는 속도는 처리량 − 유입. 컨슈머는 partition 수까지만 하위 서비스가 정상일 때만 늘림

## 퀴즈

<Quiz items={[
  {ask: 'indexer의 lag이 8,000건입니다. 유입은 시간당 5,000건이고 indexer 파드 3개의 처리량은 합쳐서 시간당 21,600건입니다. lag이 0이 되기까지 대략 얼마나 걸립니까?', opts: ['약 22분 (8,000 ÷ 21,600)', '약 29분 (8,000 ÷ (21,600 − 5,000))', '약 1시간 36분 (8,000 ÷ 5,000)'], ans: 1, why: '처리하는 동안에도 새 이벤트가 들어오므로 lag이 줄어드는 속도는 처리량에서 유입을 뺀 시간당 16,600건입니다. 8,000 ÷ 16,600 ≈ 0.48시간, 약 29분입니다.'},
  {ask: 'kafka-consumer-groups.sh --describe를 2분 간격으로 두 번 실행했습니다. partition 1만 LAG이 13,875에서 13,903으로 늘었고 CURRENT-OFFSET은 118002로 같습니다. 다른 partition의 CURRENT-OFFSET은 계속 늘고 있습니다. 가장 먼저 의심할 것은?', opts: ['임베딩 서버가 느려져 전체 처리량이 부족하다', 'partition 1의 offset 118002 메시지를 처리하지 못하고 있다(poison pill)', 'partition 1을 맡은 컨슈머가 없다'], ans: 1, why: '처리량 부족이면 모든 partition이 고르게 밀립니다. 다른 partition은 움직이고 partition 1의 커밋 위치만 멈춰 있으니 그 위치의 메시지에서 막힌 것입니다. CONSUMER-ID가 있는데 offset이 멈춰 있다는 점도 컨슈머 부재가 아님을 보여 줍니다. indexer 로그에서 그 offset의 예외를 확인하고, 다시 해도 같은 오류라면 DLQ로 보내도록 고칩니다.'},
  {ask: '한국 시각 2026-12-17 14:00부터 다시 처리하려고 indexer를 0개로 내린 뒤 --reset-offsets --to-datetime 2026-12-17T14:00:00.000 --execute를 실행했습니다. 어떻게 됩니까?', opts: ['한국 시각 14:00부터 다시 처리된다', '시간대가 없어 UTC 14:00(한국 시각 23:00)으로 읽혀 14:00~23:00 이벤트가 재처리에서 빠진다', '시간대가 없어 명령이 오류로 끝난다'], ans: 1, why: 'Kafka 도구는 시간대가 없는 시각에 Z(UTC)를 붙여 읽습니다. 명령은 성공하지만 한국 시각 23:00 위치로 돌아가 아홉 시간이 빠집니다. 2026-12-17T14:00:00.000+09:00처럼 시간대를 붙이고, --dry-run의 NEW-OFFSET을 먼저 확인합니다.'},
]} />

## 영상으로 보기

- [카프카, 대규모 클러스터 운영 후기 / if(kakao)2022](https://www.youtube.com/watch?v=kGYdLiPzTOI): kakao tech, 약 26분
- [Burrow = 카프카 컨슈머 Lag 모니터링 필수요소](https://www.youtube.com/watch?v=b3i6D4eeBGw): 데브원영 DVWY, 약 5분

<details>
<summary>더 깊이: lag을 시간으로 재기, unclean leader election, 브로커 재시작이 오래 걸릴 때, 참고한 문서</summary>

**lag을 시간으로 재기.** 건수 lag을 처리 속도로 나눈 값은 "지금 속도라면 몇 분 뒤 따라잡나"이고 사용자가 겪는 지연은 "지금 처리 중인 메시지가 몇 분 전에 들어왔나"입니다. 둘은 다릅니다. 뒤의 것을 정확히 재려면 컨슈머가 처리한 메시지의 timestamp(기본은 프로듀서가 보낸 시각)와 현재 시각의 차이를 `indexer`가 지표로 내놓으면 됩니다. 예를 들어 `indexer_event_age_seconds` gauge에 partition별 마지막 처리 메시지의 나이를 넣습니다. Burrow 같은 도구는 lag이 줄고 있는지, 컨슈머 offset이 멈췄는지를 시간 창으로 보고 상태(OK, WARN, STALL)를 매깁니다.

**unclean leader election.** ISR에 든 복제본이 모두 죽으면 partition은 offline이 됩니다. `unclean.leader.election.enable=true`면 ISR 밖의 뒤처진 복제본을 leader로 세워 다시 열 수 있지만 그 복제본이 못 받은 메시지는 사라집니다. 기본값은 `false`이고 이 시스템도 그대로 둡니다. 원천(EAI)이 다시 보내 줄 수 없는 데이터를 잃는 것보다 잠시 쓰지 못하는 편이 낫습니다. Kafka 4.x의 ELR(eligible leader replicas, KIP-966)은 `min.insync.replicas`를 지킨 복제본을 따로 기억해 이런 상황에서 데이터를 잃지 않는 leader 후보를 넓힙니다. 자세한 것은 [복제와 KRaft](./replication-kraft.md)에 있습니다.

**브로커 재시작이 오래 걸릴 때.** 브로커가 깨끗하게 종료되지 않으면 다시 뜰 때 로그 세그먼트를 검사하느라 시간이 걸립니다. partition과 세그먼트가 많을수록 길어집니다. 그동안 파드는 Ready가 아니고 그 브로커의 복제본은 under-replicated로 남습니다. 종료 대기 시간(`terminationGracePeriodSeconds`)이 너무 짧아 강제 종료되는 일이 반복되면 이 시간이 매번 붙습니다. Strimzi는 기본값을 Kafka 종료에 맞게 두므로 함부로 줄이지 않습니다.

**`kafka_consumergroup_lag`의 출처.** 이 지표는 브로커가 아니라 Extra Metrics(Strimzi 1.4.0, 이전에는 Kafka Exporter)가 주기적으로 그룹의 커밋 offset과 partition 끝 offset을 물어 계산합니다. 수집 주기만큼 늦고 수집이 실패하면 마지막 값이 남습니다. Strimzi 예제 규칙에는 Extra Metrics 자체의 수집 실패 경보(`ExtraMetricsStale`)가 있으니 함께 둡니다.

참고한 문서 (2026년 12월 확인, Kafka 4.4, Strimzi 1.4.0 기준)

- Kafka Monitoring(지표 이름과 의미): https://kafka.apache.org/44/operations/monitoring/
- Kafka Basic Operations(consumer group 조회, offset reset, `--to-datetime` 형식): https://kafka.apache.org/44/operations/basic-kafka-operations/
- `--to-datetime` 시간대 처리(Utils.getDateTime): https://github.com/apache/kafka/blob/trunk/clients/src/main/java/org/apache/kafka/common/utils/Utils.java
- kafka-topics.sh `--under-replicated-partitions` 등 옵션(TopicCommand): https://github.com/apache/kafka/blob/trunk/tools/src/main/java/org/apache/kafka/tools/TopicCommand.java
- librdkafka 설정 기본값(`message.timeout.ms`, `max.poll.interval.ms`, `queue.buffering.max.messages`): https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md
- Strimzi 예제 메트릭 설정과 경보 규칙: https://github.com/strimzi/strimzi-kafka-operator/tree/main/packaging/examples/metrics
- Deploying and Managing Strimzi(Extra Metrics, 스토리지 문제 복구): https://strimzi.io/docs/operators/latest/deploying
- Burrow: https://github.com/linkedin/Burrow

</details>
