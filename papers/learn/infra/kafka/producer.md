---
title: 프로듀서 (producer)
sidebar_position: 2
sidebar_custom_props:
  short: 프로듀서
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ProducerAsyncBuffer from '@site/src/components/viz/infra/kafka/ProducerAsyncBuffer';
import ProducerAcksTimeline from '@site/src/components/viz/infra/kafka/ProducerAcksTimeline';
import Term from '@site/src/components/Term';

프로듀서는 Kafka topic에 메시지를 쓰는 클라이언트입니다. 예제 시스템에서는 `ingest-api`가 EAI에게 받은 문서 변경 이벤트를 topic `docs.ingest`(partition 6개, 복제 수 3)에 쓰는 부분이 프로듀서입니다. 코드로는 `producer.produce(...)` 한 줄이지만 그 뒤에서 메시지를 모으고 보내고 실패하면 다시 보내고 결과를 알려 주는 일이 따로 돌아갑니다. 이 페이지는 그 과정을 따라가면서 "받았다"고 답한 이벤트가 정말 Kafka에 남는지를 정하는 설정들을 봅니다. topic, partition, offset이 처음이면 [Kafka 구조](./kafka-basics.md)를 먼저 읽습니다.

이런 상황에서 쓰입니다.

- **EAI에 200을 돌려줬는데 이벤트가 topic에 없을 때**: 응답 시점과 전송 확정 시점이 어긋난 경우가 많습니다.
- **같은 이벤트가 두 번 들어갔을 때**: 재시도가 중복을 만든 경우입니다.
- **초기 전체 적재가 너무 느릴 때**: 한 건씩 확인하며 보내거나 batch가 작은 경우입니다.
- **`RecordTooLargeException`, `MSG_SIZE_TOO_LARGE`가 날 때**: 본문이 큰 문서가 메시지 크기 한도에 걸렸습니다.
- **특정 컨슈머만 바쁠 때**: key 선택 때문에 한 partition에 메시지가 몰렸습니다.

## 문제점

처음 짠 `ingest-api`의 수신 함수는 이랬습니다.

```python
@app.post("/ingest")
def ingest(event: Event):
    producer.produce("docs.ingest", key=event.doc_id, value=event.model_dump_json())
    return {"result": "OK"}          # 여기서 EAI에 200
```

평소에는 잘 돌았습니다. 그러다 월말에 Kafka 브로커 점검이 겹쳤습니다. 브로커에 2분 동안 쓰지 못하는 사이에도 EAI는 초당 30건씩 이벤트를 보냈고 `ingest-api`는 모두 200을 돌려줬습니다. 그 직후 `ingest-api` 새 버전 배포로 파드가 교체되었고 배포가 끝난 뒤 EAI가 보냈다는 이벤트 3,600건(2분 × 60초 × 30건)이 topic에 없었습니다.

<ProducerAsyncBuffer />

그림이 그 이유입니다. `produce()`는 메시지를 브로커에 보내는 함수가 아니라 프로세스 메모리 안의 버퍼에 넣는 함수입니다. 넣는 즉시 돌아오고 실제 전송은 클라이언트 라이브러리의 백그라운드 스레드가 나중에 합니다. 브로커가 응답하지 않으면 메시지는 버퍼에서 기다리며 재시도를 계속하고 confluent-kafka(librdkafka)는 기본으로 최대 5분까지 기다립니다. 그 사이에 프로세스가 끝나면 버퍼 안의 메시지는 함께 사라집니다. 코드는 그 3,600건을 받자마자 200을 돌려줬으므로, EAI는 다시 보낼 이유가 없었습니다.

고칠 것은 둘입니다. 하나는 전송이 확정된 뒤에 200을 돌려주는 것이고(→ [delivery callback 기다리기](#python-코드-delivery-callback-기다리기)), 다른 하나는 "확정"이 무엇을 뜻하는지 정하는 것입니다. 리더 브로커 한 대가 받았을 때인지, 복제본까지 받았을 때인지에 따라 잃을 수 있는 데이터가 달라집니다.

## produce()가 하는 일

메시지 하나가 브로커에 전달되기까지 프로듀서 안에서는 이런 일이 일어납니다.

1. **직렬화**: key와 value를 바이트로 바꿉니다. confluent-kafka는 이미 바이트나 문자열을 받으므로 JSON 변환은 앱이 합니다.
2. **partition 고르기**: key의 해시로 partition 번호를 정합니다(→ [Kafka 구조](./kafka-basics.md#key로-partition-정하기)).
3. **batch에 담기**: partition마다 열려 있는 batch에 메시지를 붙입니다. batch는 같은 partition으로 갈 메시지를 묶은 덩어리입니다.
4. **보내기**: batch가 다 차거나 기다리는 시간(`linger.ms`)이 지나면 백그라운드 스레드가 그 partition의 리더 브로커에 보냅니다.
5. **응답 받기**: 브로커가 `acks` 설정에 맞는 시점에 응답합니다. 실패면 정해진 시간 안에서 다시 보냅니다.
6. **결과 알리기**: 성공이든 최종 실패든 메시지마다 <Term>delivery callback</Term>이 한 번 불립니다. 성공이면 메시지가 들어간 partition과 offset을 알려 줍니다.

5번과 6번을 기다리지 않고 응답하면 위 문제점이 생깁니다. 이제 5번의 "맞는 시점"부터 봅니다.

## acks: 브로커는 언제 "받았다"고 답하나

partition 하나는 복제 수만큼 브로커 여러 대에 복사본이 있고 그중 한 대가 리더입니다. 프로듀서는 리더에게만 쓰고 나머지(팔로워)는 리더에게서 복사해 갑니다. `acks`는 리더가 프로듀서에게 언제 성공을 답할지 정합니다.

<ProducerAcksTimeline />

| acks | 리더가 답하는 시점 | 리더가 응답 직후 죽으면 |
|---|---|---|
| `0` | 답하지 않음. 프로듀서는 보내고 바로 성공으로 침 | 리더가 받았는지조차 모름 |
| `1` | 리더가 자기 로그에 쓴 직후 | 팔로워가 아직 복사하지 않은 메시지는 사라짐 |
| `all`(`-1`) | <Term>ISR</Term>에 든 복제본이 모두 받은 뒤 | ISR 중 한 대가 리더를 이어받으므로 남음 |

ISR(in-sync replicas)은 리더를 제때 따라오고 있는 복제본 목록입니다. 리더 자신도 들어갑니다. 팔로워가 일정 시간(`replica.lag.time.max.ms`, 기본 30초) 넘게 뒤처지면 목록에서 빠집니다.

그림의 세 줄을 비교해 봅니다. `acks=0`은 응답을 기다리지 않으니 가장 빠르지만 실패를 알 길이 없습니다. `acks=1`은 리더가 디스크(정확히는 OS 페이지 캐시)에 쓰자마자 답하므로 팔로워가 복사하기 전에 리더가 죽으면 그 메시지는 새 리더에 없습니다. 프로듀서는 성공 응답을 받았으니 다시 보내지도 않습니다. `acks=all`은 팔로워 복사까지 기다리는 만큼 몇 밀리초 느리지만 응답을 받은 메시지는 ISR의 어느 브로커가 리더가 되어도 남아 있습니다.

### min.insync.replicas와 함께 봐야 한다

`acks=all`의 "ISR 모두"에는 함정이 있습니다. 팔로워 두 대가 모두 뒤처져 ISR에서 빠지면 ISR에는 리더 하나만 남고 그때 `acks=all`은 `acks=1`과 같아집니다. 이를 막는 설정이 <Term>min.insync.replicas</Term>입니다. ISR이 이 값보다 작으면 리더가 쓰기를 거절합니다.

복제 수 3인 `docs.ingest`에 `min.insync.replicas=2`를 주면 이렇게 됩니다.

| 살아 있는 ISR | `acks=all` 쓰기 | 뜻 |
|---|---|---|
| 3대 | 성공 | 평소 |
| 2대 | 성공 | 브로커 한 대 점검 중에도 쓰기 가능 |
| 1대 | `NOT_ENOUGH_REPLICAS`로 거절 | 복사본 하나뿐인 쓰기를 받지 않음 |

ISR이 1대인 동안 프로듀서는 거절 응답을 받고 재시도를 계속하다가 전송 제한 시간이 지나면 delivery callback으로 실패를 알립니다. 쓰기는 멈추지만 "성공이라고 답한 메시지가 사라지는 일"은 없습니다. 브로커 기본값은 `min.insync.replicas=1`이라서 따로 주지 않으면 이 보호가 없습니다. 복제 수 3이면 2를 주는 것이 흔한 조합이고 topic 설정이나 브로커 기본값으로 둡니다.

```bash
kafka-configs.sh --bootstrap-server kafka:9092 --alter --entity-type topics \
  --entity-name docs.ingest --add-config min.insync.replicas=2
```

복제와 ISR이 바뀌는 과정, 리더를 고르는 방식은 [복제와 KRaft](./replication-kraft.md)에서 다룹니다.

## 재시도와 중복

네트워크가 잠깐 끊기거나 리더가 바뀌는 중이면 전송이 실패합니다. 프로듀서는 이런 일시적인 오류를 알아서 다시 보냅니다. 재시도 횟수(`retries`)는 기본이 사실상 무한(2147483647)이고 대신 메시지 하나를 확정하는 데 쓸 전체 시간을 `delivery.timeout.ms`로 묶습니다. 이 시간 안에 성공하지 못하면 delivery callback이 실패로 불립니다. 기본값은 Java 클라이언트가 120초, confluent-kafka가 300초입니다.

재시도에는 부작용이 둘 있습니다.

- **중복**: 브로커가 batch를 받아 로그에 썼는데 응답이 돌아오는 길에 사라지면, 프로듀서는 실패로 보고 같은 batch를 다시 보냅니다. 로그에는 같은 이벤트가 두 번 들어갑니다.
- **순서 뒤바뀜**: 프로듀서는 응답을 기다리지 않고 같은 partition에 batch 여러 개를 연달아 보냅니다(`max.in.flight.requests.per.connection`, Java 기본 5). batch 1이 실패하고 batch 2가 성공한 뒤 batch 1이 재시도로 들어가면 로그에는 2, 1 순서로 쌓입니다. `doc-1001`의 수정 이벤트가 삭제 이벤트 뒤로 밀리는 식입니다.

### 멱등 프로듀서

<Term>멱등 프로듀서</Term>(idempotent producer)는 이 두 문제를 브로커 쪽에서 막습니다. 프로듀서는 시작할 때 브로커에게서 프로듀서 ID를 받고 partition마다 batch에 1씩 늘어나는 순번을 붙여 보냅니다. 브로커는 partition마다 프로듀서 ID별로 마지막 순번을 기억합니다.

- 이미 받은 순번이 다시 오면 쓰지 않고 성공으로 답합니다. 응답이 사라져 재시도한 batch가 중복으로 쌓이지 않습니다.
- 순번이 건너뛰어 오면 거절합니다. 프로듀서는 앞 batch부터 다시 보내므로 순서가 지켜집니다. in-flight가 5 이하일 때 이 보장이 성립합니다.

켜는 조건은 `acks=all`, `retries` 1 이상, in-flight 5 이하이고 비용은 거의 없습니다. 기본값은 클라이언트마다 다르니 주의합니다.

| 클라이언트 | `enable.idempotence` 기본값 | `acks` 기본값 |
|---|---|---|
| Java 3.0 이후 | `true` (3.0.0, 3.1.0은 버그로 실제로는 꺼져 있었고 3.0.1, 3.1.1, 3.2.0에서 고쳐짐) | `all` |
| confluent-kafka(librdkafka) | `false` | `all` |

Java는 `acks`를 `1`로 바꾸는 등 충돌하는 설정을 주면 멱등성이 조용히 꺼집니다. Python에서는 `enable.idempotence: True`를 직접 적어야 합니다.

멱등 프로듀서가 막는 중복은 프로듀서 프로세스 하나가 살아 있는 동안의 재시도뿐입니다. 이 시스템에는 다른 중복 경로가 더 있습니다.

- `ingest-api` 파드가 재시작되면 새 프로듀서 ID를 받으므로, 재시작 전에 보낸 것과 같은 이벤트를 다시 보내면 브로커는 다른 메시지로 봅니다.
- EAI가 응답을 못 받고 같은 이벤트를 다시 보내면 `ingest-api`는 그것을 새 요청으로 받습니다.

그래서 컨슈머 쪽에서 `doc_id`와 `version`으로 이미 반영한 변경인지 확인하는 장치가 여전히 필요합니다. 그 설계는 [전달 보장](./delivery-semantics.md)에서 봅니다.

## batch와 처리량

평소 이 시스템의 이벤트는 하루 5만 건, 평균 초당 0.6건이라 프로듀서 성능을 따질 일이 없습니다. 성능이 문제 되는 때는 처음 연동하면서 문서 20만 건을 한꺼번에 넣는 초기 전체 적재입니다. `ingest-api`가 파일에서 이벤트를 읽어 초당 2,000건(설명용 값, 메시지 평균 4KB)으로 보낸다고 합시다.

batch를 정하는 설정은 셋입니다.

- **`linger.ms`**: batch가 덜 찼어도 이 시간이 지나면 보냅니다. 기다리는 만큼 batch가 커집니다. Java는 Kafka 4.0부터 기본값이 0에서 5로 바뀌었고 confluent-kafka도 5입니다.
- **`batch.size`**: partition 하나의 batch 최대 크기입니다. 차면 `linger.ms`를 기다리지 않고 보냅니다. Java 기본 16,384바이트(16KB), confluent-kafka 기본 1,000,000바이트입니다.
- **`compression.type`**: batch 단위로 압축합니다. `gzip`, `snappy`, `lz4`, `zstd` 중에서 고르고 기본은 `none`입니다.

초당 2,000건이 partition 6개에 고르게 나뉘면 partition 하나에 초당 약 333건이 들어옵니다. confluent-kafka에서 `linger.ms`만 바꿔 보면 이렇습니다.

| `linger.ms` | batch 하나에 모이는 메시지 | batch 크기 | partition 하나가 초당 보내는 batch |
|---|---|---|---|
| 5 | 333 × 0.005 ≈ 1.7건 | 약 7KB | 약 200개 |
| 50 | 333 × 0.05 ≈ 17건 | 약 67KB | 약 20개 |

`linger.ms`를 50으로 올리면 보내는 batch 수가 10분의 1이 되고 메시지마다 붙는 요청 헤더와 브로커의 요청 처리 부담도 그만큼 줄어듭니다. 대신 메시지 하나가 최대 50ms 더 늦게 갑니다. 임베딩에 몇 초씩 걸리는 파이프라인에서 50ms는 무시해도 되는 지연입니다.

Java 클라이언트라면 `batch.size` 16KB가 먼저 걸립니다. 4KB 메시지 네 개면 batch가 차서 `linger.ms`를 다 기다리지 않고 떠납니다. 위 표의 50ms 줄을 Java로 재현하려면 `batch.size`도 65536 이상으로 올려야 합니다.

압축은 batch가 클수록 잘 됩니다. 같은 JSON 키 이름(`"op"`, `"doc_id"`, `"category"`)과 비슷한 한국어 문장이 batch 안에서 반복되기 때문입니다. 압축률이 3분의 1이라면(설명용 값, 실제 비율은 데이터로 재 봅니다) 네트워크와 브로커 디스크에 오가는 양이 초당 8MB에서 2.7MB 남짓으로 줄어듭니다. 브로커는 기본으로 프로듀서가 압축한 그대로 저장합니다(topic의 `compression.type=producer`).

처리량은 batch 설정보다 보내는 방식에서 더 크게 갈립니다. 이벤트를 하나 보내고 확정을 기다린 다음 다음 것을 보내면, 처리량은 왕복 시간으로 정해집니다. `acks=all` 왕복이 5ms라면 초당 200건이 한계이고 `linger.ms`가 20이면 초당 50건 아래로 떨어집니다. 초기 적재처럼 몰아서 보낼 때는 `produce()`를 계속 부르고 delivery callback으로 결과를 모은 뒤 마지막에 `flush()`로 남은 것을 기다립니다. 한 건씩 확정을 기다려야 하는 곳은 EAI에 응답을 돌려줘야 하는 수신 API입니다.

처리량을 직접 재 보려면 Kafka에 딸린 성능 시험 도구를 씁니다. Kafka 4.2부터 프로듀서 설정은 `--command-property`로 넘깁니다.

```bash
kafka-producer-perf-test.sh --bootstrap-server kafka:9092 --topic perf-test \
  --num-records 200000 --record-size 4096 --throughput -1 \
  --command-property acks=all linger.ms=50 batch.size=131072 compression.type=zstd
```

`--record-size`로 만든 메시지는 내용이 같은 바이트라 압축이 지나치게 잘 됩니다. 압축률까지 보려면 실제 이벤트를 모은 파일을 `--payload-file`로 줍니다.

## key 고르기와 partition 쏠림

key는 순서와 부하 분산을 함께 정합니다. 같은 key는 같은 partition에 가므로 순서를 지켜야 하는 단위를 key로 고르되, 그 단위가 고르게 퍼져 있어야 합니다.

`doc_id`는 두 조건을 다 만족합니다. 같은 문서의 I, U, D가 한 partition에 차례로 쌓이고 문서 20만 개가 해시로 partition 6개에 거의 고르게 나뉩니다.

`category`를 key로 고르면 어떻게 될까요. 카테고리가 규정 45%, 공지 30%, 게시판 15%, 기타 10%로 나뉜다고 합시다(설명용 값). 카테고리가 넷뿐이라 partition 6개 중 많아야 4개만 쓰이고 해시가 겹치면 그보다 적어집니다. 규정이 들어간 partition 하나가 전체 이벤트의 45%를 받습니다. 컨슈머 하나가 초당 10건을 처리한다면 그 partition이 초당 10건을 받는 순간이 전체 처리량의 한계입니다. 전체로는 10 ÷ 0.45 ≈ 초당 22건입니다. `doc_id`라면 컨슈머 6개가 함께 일해 초당 60건까지 처리합니다. key 하나 때문에 처리량이 3분의 1로 줄어듭니다.

`doc_id`에도 쏠림이 생길 수 있습니다. 게시판 글 하나의 조회수 필드가 바뀔 때마다 EAI가 이벤트를 보낸다면 그 글의 key만 수천 번 나옵니다. partition별 끝 offset이 늘어나는 속도를 비교하면 쏠림이 보입니다.

```bash
# 10분 간격으로 두 번 찍어 partition별 증가량을 비교
kafka-get-offsets.sh --bootstrap-server kafka:9092 --topic docs.ingest
```

한 partition만 유난히 빨리 늘면 그 partition의 key 분포를 봅니다. 이런 이벤트는 송신 쪽에서 묶어 보내게 하거나 검색에 필요 없는 필드 변경은 걸러 내는 편이 낫습니다.

## 메시지 크기 한도

본문이 긴 규정 문서나 첨부 텍스트를 이벤트에 통째로 넣으면 크기 한도에 걸립니다. 한도는 세 군데에 있습니다.

| 어디 | 설정 | 기본값 |
|---|---|---|
| 프로듀서(Java) | `max.request.size` | 1,048,576바이트(1MiB) |
| 프로듀서(confluent-kafka) | `message.max.bytes` | 1,000,000바이트 |
| 브로커 / topic | `message.max.bytes` / `max.message.bytes` | 1,048,588바이트 |

1.2MB짜리 메시지를 Java 콘솔 프로듀서로 보내 보면 프로듀서가 먼저 거절합니다.

```text
RecordTooLargeException: The message is 1200093 bytes when serialized which is larger
than 1048576, which is the value of the max.request.size configuration.
```

프로듀서 한도만 5MB로 올리면 이번에는 브로커가 거절합니다.

```text
RecordTooLargeException: The request included a message larger than the max message
size the server will accept.
```

한도를 올리려면 프로듀서와 topic(`max.message.bytes`)을 함께 맞춰야 하고 컨슈머가 한 번에 받아 오는 양도 커집니다. 큰 메시지는 메모리와 복제 지연을 키우므로 한도를 올리기보다 본문을 따로 두는 방법을 먼저 검토합니다. 본문은 공유 볼륨이나 객체 저장소에 쓰고 이벤트에는 위치만 넣는 방식입니다.

```json
{"op": "U", "doc_id": "doc-1001", "version": 2, "category": "규정",
 "body_ref": "s3://rag-dump/docs/doc-1001/v2.json", "body_bytes": 3145728}
```

이렇게 하면 메시지는 1KB 안쪽으로 작아지고 retention 계산도 본문 크기와 상관없어집니다. 대신 컨슈머가 읽을 때까지 본문 파일이 지워지지 않게 관리해야 합니다.

## Python 코드: delivery callback 기다리기

confluent-kafka로 문제점의 수신 함수를 고친 모습입니다. 전송이 확정된 뒤에 200을 돌려주고 확정하지 못하면 503을 돌려줘 EAI가 다시 보내게 합니다.

```python
import json, threading
from confluent_kafka import Producer, KafkaException

producer = Producer({
    "bootstrap.servers": "kafka-bootstrap.kafka.svc:9092",
    "client.id": "ingest-api",
    "acks": "all",
    "enable.idempotence": True,        # librdkafka 기본값은 false
    "partitioner": "murmur2_random",   # Java 프로듀서와 같은 partition 계산
    "linger.ms": 20,
    "compression.type": "zstd",
    "delivery.timeout.ms": 30000,      # 30초 안에 확정 못 하면 실패로 콜백
})

def _serve_callbacks():
    # delivery callback은 poll()이나 flush()를 부르는 스레드에서 실행된다
    while True:
        producer.poll(0.1)

threading.Thread(target=_serve_callbacks, daemon=True).start()

def send_event(event: dict, wait: float = 35.0) -> tuple[int, int]:
    done = threading.Event()
    result = {}

    def on_delivery(err, msg):
        result["err"] = err
        if err is None:
            result["pos"] = (msg.partition(), msg.offset())
        done.set()

    producer.produce(
        "docs.ingest",
        key=event["doc_id"].encode(),
        value=json.dumps(event, ensure_ascii=False).encode(),
        on_delivery=on_delivery,
    )
    if not done.wait(wait):
        raise TimeoutError("delivery not confirmed")
    if result["err"] is not None:
        raise KafkaException(result["err"])
    return result["pos"]


@app.post("/ingest")
def ingest(event: Event):
    try:
        partition, offset = send_event(event.model_dump())
    except BufferError:                      # 로컬 버퍼가 가득 참
        return JSONResponse({"result": "RETRY"}, status_code=503)
    except (KafkaException, TimeoutError):   # 브로커가 확정하지 못함
        return JSONResponse({"result": "RETRY"}, status_code=503)
    return {"result": "OK", "partition": partition, "offset": offset}
```

코드에서 볼 점입니다.

- **delivery callback은 저절로 불리지 않습니다.** librdkafka는 응답을 받아 큐에 쌓아 두고 앱이 `poll()`이나 `flush()`를 부를 때 그 스레드에서 콜백을 실행합니다. 위 코드는 전용 스레드가 계속 `poll()`을 부르고 요청 스레드는 `Event`로 기다립니다.
- **`delivery.timeout.ms`를 응답 대기 시간보다 짧게 둡니다.** 30초 안에 확정 못 하면 콜백이 실패로 불리므로 요청 스레드는 35초 안에 반드시 답을 받습니다. 기본값 300초로 두면 EAI 쪽 타임아웃이 먼저 납니다.
- **`BufferError`**: 로컬 버퍼가 꽉 찼다는 뜻입니다(기본 10만 건 또는 1GiB). 브로커가 오래 응답하지 않을 때 납니다. 기다렸다 넣기보다 바로 503을 돌려주는 편이 EAI의 재전송과 맞물립니다.
- **응답에 partition과 offset을 넣어 두면** 나중에 "이 이벤트가 어디 있나"를 바로 찾을 수 있습니다.

파드가 끝날 때는 버퍼에 남은 메시지를 보내고 끝나야 합니다. gunicorn을 쓴다면 워커 종료 훅에서 `flush()`를 부릅니다.

```python
# gunicorn.conf.py
def worker_exit(server, worker):
    from app.kafka import producer
    left = producer.flush(10)   # 최대 10초 기다리고 남은 메시지 수를 돌려준다
    if left:
        server.log.error("kafka: %d messages not delivered", left)
```

위처럼 확정을 기다린 뒤 응답하는 구조라면 종료 시점에 버퍼에 남은 메시지는 아직 EAI에 200을 주지 않은 것들이라 잃어도 EAI가 다시 보냅니다. `flush()`는 그 재전송을 줄이는 장치입니다. 쿠버네티스가 파드를 끝낼 때 주는 유예 시간은 [파드와 디플로이먼트](../kubernetes/pod-deployment.md)를 봅니다.

## 흔한 실수

- **`produce()` 직후에 성공으로 응답합니다.** 버퍼에 넣었을 뿐입니다. delivery callback으로 확정을 받은 뒤 응답합니다.
- **`poll()`을 부르지 않습니다.** 콜백이 영영 불리지 않고 응답 큐가 쌓여 결국 `BufferError`가 납니다.
- **Python에서 멱등성을 켰다고 생각합니다.** confluent-kafka의 `enable.idempotence` 기본값은 `false`입니다.
- **`acks=all`만 주고 `min.insync.replicas`는 1로 둡니다.** ISR이 리더 하나로 줄면 `acks=1`과 같아집니다.
- **gunicorn `--preload`로 마스터 프로세스에서 Producer를 만듭니다.** fork된 워커에서는 librdkafka의 백그라운드 스레드가 따라오지 않아 메시지가 나가지 않습니다. Producer는 워커마다 fork 뒤에 만듭니다(`post_fork` 훅이나 첫 요청 때).
- **초기 적재를 한 건씩 확정하며 보냅니다.** 왕복 시간이 처리량을 정합니다. 몰아서 보내고 마지막에 `flush()`합니다.
- **메시지 크기 한도를 프로듀서만 올립니다.** 브로커와 topic 한도에 다시 걸립니다.

## 정리

1. `produce()`는 프로세스 안 버퍼에 넣을 뿐이고 전송은 백그라운드 스레드가 함
   - 결과는 delivery callback으로 오며 `poll()`/`flush()`를 불러야 실행됨
   - 수신 API는 콜백으로 확정받은 뒤 응답
2. `acks`: 0은 확인 없음, 1은 리더만, `all`은 ISR 전체가 받은 뒤 응답
   - `acks=all` + `min.insync.replicas=2`(복제 수 3)이면 성공 응답한 메시지는 브로커 한 대가 죽어도 남음
3. 재시도는 `delivery.timeout.ms` 안에서 반복되고 중복과 순서 뒤바뀜을 만들 수 있음
   - 멱등 프로듀서(프로듀서 ID + 순번)가 막음. Java는 3.0부터 기본 켜짐, confluent-kafka는 직접 켜야 함
   - 프로세스 재시작과 EAI 재전송으로 생기는 중복은 컨슈머가 `doc_id`·`version`으로 걸러야 함
4. 처리량은 `linger.ms`, `batch.size`, 압축, 그리고 한 건씩 기다리지 않는 전송 방식으로 올림
5. key는 순서를 지킬 단위이면서 고르게 퍼진 값으로. `category` 같은 값은 partition 쏠림을 만듦
6. 메시지 한도는 프로듀서·브로커·topic 세 곳(기본 약 1MB). 큰 본문은 따로 저장하고 위치만 보냄

## 퀴즈

<Quiz items={[
  {ask: '복제 수 3, `min.insync.replicas=2`인 topic에 `acks=all`로 씁니다. 브로커 두 대가 동시에 내려가 ISR에 리더 하나만 남았습니다. 프로듀서가 겪는 일은?', opts: ['리더 하나에만 쓰고 성공 응답을 받는다', 'NOT_ENOUGH_REPLICAS로 거절되고 재시도하다 delivery.timeout.ms가 지나면 콜백으로 실패를 받는다', '프로듀서가 자동으로 acks=1로 낮춰 쓴다'], ans: 1, why: 'ISR이 min.insync.replicas(2)보다 작으면 리더가 acks=all 쓰기를 거절합니다. 프로듀서는 일시적 오류로 보고 재시도하다가 제한 시간이 지나면 실패로 알립니다. 쓰기는 멈추지만 복사본 하나뿐인 데이터를 성공이라고 답하지는 않습니다.'},
  {ask: '초당 1,200건을 partition 6개에 고르게 보냅니다(메시지 4KB, confluent-kafka). linger.ms를 5에서 100으로 올리면 partition 하나의 batch에 모이는 메시지는 대략 몇 건이 됩니까?', opts: ['1건에서 4건', '1건에서 20건', '6건에서 120건'], ans: 1, why: 'partition 하나에 초당 200건입니다. 5ms 동안 200 × 0.005 = 1건, 100ms 동안 200 × 0.1 = 20건이 모입니다. confluent-kafka의 batch.size 기본값은 1,000,000바이트라 80KB batch는 크기 한도에 걸리지 않습니다. Java 기본 16KB라면 4건에서 batch가 차서 먼저 떠납니다.'},
  {ask: 'ingest-api(confluent-kafka)에 acks=all만 설정했습니다. 브로커 응답이 사라져 같은 batch를 재시도했더니 topic에 같은 이벤트가 두 번 들어갔습니다. 가장 직접적인 원인은?', opts: ['acks=all이 중복을 만든다', 'librdkafka의 enable.idempotence 기본값이 false라 브로커가 중복 batch를 걸러 내지 않았다', 'partition 수가 6개라 중복이 생긴다'], ans: 1, why: '멱등 프로듀서는 프로듀서 ID와 순번으로 재시도된 batch를 브로커가 알아보게 합니다. Java는 3.0부터 기본으로 켜지지만 librdkafka 기반 confluent-kafka는 기본값이 false라 직접 켜야 합니다.'},
]} />

## 영상으로 보기

- [kafka 조금 아는 척하기 2 (개발자용) - 프로듀서](https://www.youtube.com/watch?v=geMtm17ofPY): 최범균, 약 18분

<details>
<summary>더 깊이: 시간 설정 사이의 관계, 멱등 프로듀서가 포기하는 경우, 트랜잭션, 참고한 문서</summary>

**시간 설정 사이의 관계.** Java 클라이언트에서 메시지 하나의 일생은 `delivery.timeout.ms` 안에 들어가야 하고 그 안에 batch를 기다리는 `linger.ms`, 요청 하나의 응답을 기다리는 `request.timeout.ms`(기본 30초), 재시도 사이의 `retry.backoff.ms`가 들어갑니다. 그래서 `delivery.timeout.ms`는 `linger.ms + request.timeout.ms` 이상이어야 하고 아니면 프로듀서가 시작할 때 설정 오류가 납니다. confluent-kafka에서는 `delivery.timeout.ms`가 `message.timeout.ms`의 다른 이름이고 기본 300초입니다. 버퍼가 꽉 찼을 때 Java의 `send()`는 `max.block.ms`(기본 60초)까지 멈춰 기다리고 confluent-kafka의 `produce()`는 기다리지 않고 바로 `BufferError`를 냅니다.

**멱등 프로듀서가 포기하는 경우.** 멱등 프로듀서의 순번은 프로듀서 ID별로 브로커가 기억합니다. 메시지가 `delivery.timeout.ms`를 넘겨 실패 처리되면 프로듀서 쪽 순번과 브로커 쪽 기록이 어긋날 수 있는데, 최근 클라이언트는 이때 순번을 다시 맞추거나 새 프로듀서 epoch를 받아 이어 갑니다. 이 과정에서 실패로 보고된 메시지는 앱이 다시 보내야 하고 다시 보낸 메시지는 다른 메시지로 취급됩니다. confluent-kafka는 복구할 수 없는 순번 오류를 치명적 오류(`fatal`)로 알리며 이때는 Producer를 새로 만들어야 합니다.

**트랜잭션.** 여러 partition이나 여러 topic에 걸친 쓰기를 한 묶음으로 확정하거나 취소하려면 `transactional.id`를 주고 트랜잭션 API를 씁니다. 컨슈머가 읽고 처리하고 다른 topic에 쓰는 과정을 "정확히 한 번"으로 묶을 때 씁니다. 외부 시스템인 Elasticsearch 색인은 Kafka 트랜잭션에 들어가지 않으므로, 이 예제에서는 트랜잭션 대신 멱등한 색인(같은 문서를 두 번 써도 결과가 같은)을 씁니다. 자세한 비교는 [전달 보장](./delivery-semantics.md)에 있습니다.

**압축과 크기 한도.** Java 프로듀서는 `max.request.size`를 압축 전 메시지 크기로 검사하고 브로커는 압축된 batch 크기로 `max.message.bytes`를 검사합니다. 그래서 압축이 잘 되는 2MB짜리 텍스트도 프로듀서 한도에서 먼저 걸립니다.

참고한 문서 (2026년 12월 확인. Apache Kafka 4.4, confluent-kafka 2.16.2 기준, 오류 메시지는 Kafka 4.3.1에서 실제로 확인)

- Producer 설정(acks, enable.idempotence, linger.ms 기본값 변경, batch.size, delivery.timeout.ms, max.request.size): https://kafka.apache.org/44/configuration/producer-configs/
- Broker·topic 설정(min.insync.replicas, message.max.bytes, replica.lag.time.max.ms): https://kafka.apache.org/44/configuration/broker-configs/
- KIP-679 Producer will enable the strongest delivery guarantee by default: https://cwiki.apache.org/confluence/display/KAFKA/KIP-679%3A+Producer+will+enable+the+strongest+delivery+guarantee+by+default
- KAFKA-13598 멱등성 기본값이 3.0.0/3.1.0에서 적용되지 않던 버그: https://issues.apache.org/jira/browse/KAFKA-13598
- KIP-1030 기본값 변경(linger.ms 0 → 5): https://cwiki.apache.org/confluence/display/KAFKA/KIP-1030%3A+Change+constraints+and+default+values+for+various+configurations
- librdkafka 설정(enable.idempotence false, batch.size, message.max.bytes, partitioner, queue.buffering.max.*): https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md
- confluent-kafka Python 문서(Producer, poll, flush, on_delivery): https://docs.confluent.io/platform/current/clients/confluent-kafka-python/html/index.html
- confluent-kafka PyPI(2.16.2, 2026-11-18): https://pypi.org/project/confluent-kafka/

</details>
