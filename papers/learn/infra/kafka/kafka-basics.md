---
title: 카프카 구조 (Kafka architecture)
sidebar_position: 1
sidebar_custom_props:
  short: Kafka 구조
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KafkaBasicsDirectCall from '@site/src/components/viz/infra/kafka/KafkaBasicsDirectCall';
import KafkaBasicsPartitions from '@site/src/components/viz/infra/kafka/KafkaBasicsPartitions';
import Term from '@site/src/components/Term';

Kafka는 메시지를 보내는 쪽과 읽는 쪽 사이에 두는 로그 저장소입니다. 보내는 쪽(프로듀서)은 메시지를 로그 끝에 덧붙이고 읽는 쪽(컨슈머)은 자기가 어디까지 읽었는지 기억해 두었다가 그다음부터 읽습니다. 읽어 간 메시지도 지우지 않고 정해진 기간 동안 남겨 두기 때문에, 여러 곳이 같은 메시지를 따로 읽을 수 있고 지난 메시지를 다시 읽을 수도 있습니다.

이 페이지의 예제는 사내 문서 검색 RAG 시스템의 색인 경로입니다. 외부 시스템(EAI)이 문서 변경을 `ingest-api`로 보내면 `ingest-api`는 이벤트를 topic `docs.ingest`에 쓰고 consumer group `indexer`가 그 topic을 읽어 청크로 나누고 임베딩해서 Elasticsearch에 색인합니다. 이벤트는 이런 꼴입니다.

```json
{"op": "U", "doc_id": "doc-1001", "version": 2, "category": "규정",
 "title": "출장비 지급 기준", "body": "...", "updated_at": "2026-12-18T09:12:00+09:00"}
```

이런 상황에서 쓰입니다.

- **수신과 색인의 속도가 다를 때**: 임베딩이 느려도 수신 API는 바로 답해야 합니다.
- **지난 이벤트를 다시 처리해야 할 때**: 청킹 규칙을 고쳤거나 색인 버그로 일부 문서가 틀어졌을 때입니다.
- **같은 이벤트를 여러 곳이 읽을 때**: 색인과 별도로 감사 로그나 통계도 같은 변경 이벤트를 받아야 할 때입니다.
- **`kafka-consumer-groups.sh` 출력을 읽어야 할 때**: CURRENT-OFFSET, LOG-END-OFFSET, LAG이 무엇인지 알아야 장애를 봅니다.

## 문제점

Kafka가 없던 처음 구성은 이랬습니다. `ingest-api`가 EAI의 요청을 받으면 그 자리에서 색인 서비스 `indexer`를 HTTP로 부르고 `indexer`가 청킹·임베딩·색인을 끝내고 답해야 EAI에 200을 돌려줍니다.

<KafkaBasicsDirectCall />

그림 위쪽이 이 구성입니다. 평소에는 문서 하나 처리에 2초쯤 걸려 문제가 없습니다. 그런데 월말에 규정 문서가 한꺼번에 바뀌어 EAI가 초당 30건을 보내기 시작하면 사정이 달라집니다. `indexer`가 초당 10건밖에 못 처리하면(설명용 값) 처리하지 못한 요청이 초마다 20건씩 쌓이고 `ingest-api`의 작업자는 모두 `indexer` 응답을 기다리느라 묶입니다. 새 요청은 받을 자리가 없어 EAI 쪽에서 타임아웃이 납니다. 색인이 느린 것뿐인데 수신까지 막힌 것입니다.

두 번째로, 지난 이벤트를 다시 처리할 방법이 없습니다. 청킹 규칙에 버그가 있어 지난 사흘 동안 색인한 문서가 잘못 잘렸다고 합시다. 사흘 치 변경 이벤트는 HTTP 요청으로 한 번 지나갔을 뿐 어디에도 남아 있지 않습니다. EAI에 다시 보내 달라고 하거나 원본 DB를 뒤져야 합니다.

그림 아래쪽처럼 사이에 Kafka를 두면 두 문제가 함께 풀립니다. `ingest-api`는 이벤트를 topic에 쓰고 바로 답합니다. 쓰는 데는 수 밀리초면 됩니다. `indexer`는 topic에서 자기 속도로 읽어 가고 밀린 양은 topic에 쌓여 숫자로 보입니다. 이벤트는 읽은 뒤에도 보관 기간(기본 7일) 동안 남아 있으니, 버그를 고친 뒤 사흘 전 위치부터 다시 읽으면 됩니다.

대신 지켜야 할 것이 생깁니다. `ingest-api`가 "받았다"고 답한 이벤트가 정말 Kafka에 남았는지(→ [프로듀서](./producer.md)), `indexer`가 어디까지 처리했는지 기록하는 방법(→ [컨슈머와 컨슈머 그룹](./consumer.md)), 같은 문서의 변경이 순서대로 처리되는지입니다. 마지막 것은 이 페이지 뒤쪽에서 봅니다.

## 브로커와 topic

Kafka 서버 한 대를 <Term>브로커</Term>(broker)라고 부릅니다. 운영에서는 브로커 셋 이상을 묶어 클러스터로 돌리고 같은 데이터를 여러 브로커에 복사해 한 대가 죽어도 잃지 않게 합니다. 복사 방식과 클러스터 메타데이터를 관리하는 KRaft는 [복제와 KRaft](./replication-kraft.md)에서 다룹니다. Kafka 4.0부터는 ZooKeeper 없이 KRaft로만 돕니다.

<Term>topic</Term>은 메시지를 모아 두는 이름 붙은 로그입니다. 데이터베이스의 테이블과 비슷한 단위라서 용도별로 나눕니다. 이 시스템에는 두 개가 있습니다.

| topic | 내용 | partition | 복제 수 |
|---|---|---|---|
| `docs.ingest` | EAI가 보낸 문서 변경 이벤트 | 6 | 3 |
| `docs.ingest.dlq` | 처리하다 실패한 이벤트 | 1 | 3 |

메시지 하나는 key, value, timestamp, header로 이뤄집니다. value가 위의 JSON이고 key는 `doc_id`입니다. Kafka는 key와 value를 바이트 묶음으로만 다루고 안을 들여다보지 않습니다. JSON인지 검사하지 않으니 형식을 맞추는 일은 보내는 쪽과 읽는 쪽이 약속해야 합니다(→ [토픽 설계와 스키마](./topic-design.md)).

## partition과 offset

topic 하나는 <Term k="Kafka partition">partition</Term> 여러 개로 나뉩니다. partition 하나하나가 끝에 덧붙이기만 하는 독립된 로그입니다. `docs.ingest`는 partition이 6개라서 실제로는 `docs.ingest-0`부터 `docs.ingest-5`까지 로그 여섯 줄이 있습니다.

partition 안의 메시지마다 붙는 일련번호가 <Term>offset</Term>입니다. partition마다 0부터 시작해 메시지가 하나 들어올 때마다 1씩 늘어납니다. 그래서 메시지 하나의 주소는 "topic, partition, offset" 세 값입니다. `docs.ingest` 5번 partition의 offset 2, 이렇게 가리킵니다. 다른 partition의 offset끼리는 아무 관계가 없습니다. 0번 partition의 offset 100이 3번 partition의 offset 50보다 나중에 들어왔다는 보장은 없습니다.

partition을 나누는 이유는 두 가지입니다.

- **나눠 읽기**: partition 하나는 한 그룹 안에서 컨슈머 하나만 읽습니다. partition이 6개면 컨슈머 6개가 동시에 읽을 수 있습니다.
- **나눠 담기**: partition마다 맡는 브로커(리더)가 다를 수 있어서 쓰기와 저장 부담이 브로커 여러 대에 퍼집니다.

partition 수는 나중에 늘릴 수는 있어도 줄일 수는 없습니다. 늘리면 key와 partition의 대응이 바뀌는 문제도 생깁니다. 몇 개로 시작할지는 [토픽 설계와 스키마](./topic-design.md)에서 계산합니다.

### 디스크에는 로그 세그먼트로 남는다

브로커의 데이터 디렉터리를 보면 partition마다 디렉터리가 하나씩 있습니다. 아래는 브로커 한 대짜리 시험 환경(Kafka 4.3.1)에서 5번 partition에 메시지 다섯 개를 쓴 뒤의 모습입니다.

```text
$ ls -la /tmp/kraft-combined-logs/docs.ingest-5/
-rw-r--r-- 1 appuser appuser 10485760 00000000000000000000.index
-rw-r--r-- 1 appuser appuser      375 00000000000000000000.log
-rw-r--r-- 1 appuser appuser 10485756 00000000000000000000.timeindex
-rw-r--r-- 1 appuser appuser        8 leader-epoch-checkpoint
-rw-r--r-- 1 appuser appuser       43 partition.metadata
```

`.log` 파일에 메시지가 차례로 쌓입니다. 파일 이름의 숫자는 이 파일에 든 첫 메시지의 offset입니다. `.index`는 offset으로, `.timeindex`는 시각으로 `.log` 안의 위치를 빨리 찾는 색인입니다(미리 10MiB를 잡아 두기 때문에 커 보입니다).

partition 로그는 파일 하나로 끝없이 커지지 않고 일정 크기나 기간마다 새 파일로 넘어갑니다. 이렇게 잘린 파일 묶음 하나를 <Term>로그 세그먼트</Term>라고 합니다. 기본값은 1GiB(`segment.bytes`)나 7일(`segment.ms`, 브로커 설정으로는 `log.roll.hours` 168) 중 먼저 닿는 쪽입니다. 지금 쓰고 있는 마지막 세그먼트를 활성 세그먼트라고 부르고 오래된 데이터는 세그먼트 단위로 통째로 지웁니다. 메시지 하나만 골라 지우는 기능은 없습니다.

## 읽어도 지워지지 않는다

RabbitMQ나 SQS 같은 메시지 큐에서는 컨슈머가 메시지를 받아 처리했다고 알리면 큐에서 그 메시지가 사라집니다. Kafka는 다릅니다. 컨슈머가 읽어도 로그는 그대로이고 메시지가 지워지는 때는 오직 보관 기간이나 크기 한도를 넘었을 때입니다. 이 기간과 한도를 <Term>retention</Term>이라고 합니다.

```text
$ kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics \
    --entity-name docs.ingest --describe --all | grep -E "retention|segment.bytes|cleanup"
  cleanup.policy=delete
  retention.bytes=-1
  retention.ms=604800000
  segment.bytes=1073741824
```

`retention.ms` 604800000은 7일, `retention.bytes` -1은 크기 한도 없음입니다. `cleanup.policy=delete`는 기간이 지난 세그먼트를 지운다는 뜻입니다. 다른 값인 `compact`는 key마다 마지막 메시지만 남기는 방식인데, [토픽 설계와 스키마](./topic-design.md)에서 봅니다.

그럼 "어디까지 읽었나"는 누가 기억할까요. 메시지에 읽음 표시를 하는 대신, 컨슈머 그룹이 partition마다 "다음에 읽을 offset"을 브로커에 따로 적어 둡니다. 이것을 offset 커밋이라고 하고 적힌 값은 Kafka 안의 내부 topic `__consumer_offsets`에 저장됩니다. 그룹마다 자기 offset을 따로 가지므로 같은 메시지를 여러 그룹이 각자 읽습니다.

| | 메시지 큐(RabbitMQ 등) | Kafka topic |
|---|---|---|
| 처리한 메시지 | 큐에서 지운다 | 보관 기간 동안 남는다 |
| 읽은 위치 | 큐가 메시지 상태로 관리 | 그룹마다 offset으로 관리 |
| 같은 메시지를 두 곳이 읽기 | 큐를 따로 두고 복사해야 함 | 그룹을 하나 더 만들면 됨 |
| 지난 메시지 다시 읽기 | 어렵다 | offset을 되돌리면 된다 |
| 순서 | 큐 하나 안에서 대체로 유지 | partition 안에서만 보장 |

숫자로 보관 비용을 가늠해 봅니다. 하루 변경 이벤트 5만 건에 메시지 평균 4KB(본문 포함, 설명용 값)라면 하루 200MB, 7일이면 1.4GB입니다. 복제 수가 3이니 클러스터 전체 디스크로는 4.2GB입니다. 이 정도면 보관 기간을 14일로 늘려도 부담이 크지 않고 그만큼 "다시 처리하기"에 쓸 수 있는 여유가 길어집니다. 반대로 첨부 본문까지 통째로 넣어 메시지가 커지면 이 숫자가 금방 불어납니다. 메시지 크기 이야기는 [프로듀서](./producer.md)에서 이어집니다.

## 컨슈머 그룹이 partition을 나눠 읽는다

<Term>컨슈머 그룹</Term>은 같은 `group.id`를 쓰는 컨슈머들의 묶음입니다. 그룹 안에서는 partition 하나를 컨슈머 하나에만 맡기고 컨슈머 하나는 partition을 여러 개 맡을 수 있습니다. 이렇게 일을 나누는 것을 할당(assignment)이라고 합니다.

<KafkaBasicsPartitions />

그림 왼쪽 `indexer` 그룹에는 컨슈머가 3개(파드 3개) 있고 partition 6개를 둘씩 나눠 맡았습니다. 각 partition 위의 파란 역삼각형이 이 그룹이 커밋한 offset, 곧 다음에 읽을 위치입니다. 그 칸부터 끝까지가 아직 읽지 않은 메시지입니다. p2는 역삼각형이 점선 칸(다음 메시지가 들어갈 자리)을 가리키니 밀린 메시지가 없습니다.

오른쪽 `audit` 그룹은 변경 이력을 남기는 다른 서비스입니다. 같은 partition을 읽지만 offset(주황 삼각형)은 `indexer`와 상관없이 따로 기록합니다. `audit`이 멈춰 있어도 `indexer`는 계속 읽고 `audit`이 다시 켜지면 자기가 멈춘 곳부터 이어 읽습니다. 메시지 큐였다면 `indexer`가 가져간 메시지는 `audit`에게 남아 있지 않았을 것입니다.

그룹 안의 컨슈머 수가 바뀌면 할당을 다시 합니다.

- 컨슈머가 3개에서 6개로 늘면 하나가 partition 하나씩 맡습니다.
- 7개가 되면 한 개는 맡을 partition이 없어 놉니다. partition 수가 한 그룹이 동시에 읽을 수 있는 최대 컨슈머 수입니다.
- 하나가 죽으면 그 컨슈머가 맡던 partition이 남은 컨슈머에게 넘어가고 넘겨받은 쪽은 마지막으로 커밋된 offset부터 읽습니다.

이렇게 할당을 다시 하는 과정을 리밸런스(rebalance)라고 합니다. 언제 일어나고 처리 중이던 메시지가 어떻게 되는지는 [컨슈머와 컨슈머 그룹](./consumer.md)에서 자세히 봅니다.

## 순서는 partition 안에서만 지켜진다

Kafka가 보장하는 순서는 partition 하나 안의 순서뿐입니다. 같은 partition에 먼저 쓴 메시지는 offset이 더 작고 컨슈머는 offset 순서대로 읽습니다. 서로 다른 partition 사이에는 순서가 없습니다.

문서 검색에서는 이것이 중요합니다. `doc-1001`에 대해 이벤트 세 개가 차례로 왔다고 합시다.

1. `I`(생성), version 1
2. `U`(수정), version 2
3. `D`(삭제), version 3

세 이벤트가 서로 다른 partition에 들어가면 다른 컨슈머가 동시에 처리할 수 있고 삭제가 먼저 끝난 뒤 생성이 늦게 처리되어 지운 문서가 검색에 다시 살아날 수 있습니다. 같은 문서의 이벤트를 같은 partition에 넣어야 하고 그 방법이 key입니다.

### key로 partition 정하기

프로듀서는 메시지에 key가 있으면 key를 해시해서 partition 수로 나눈 나머지를 partition 번호로 씁니다. Java 클라이언트와 Kafka에 딸린 명령행 도구는 murmur2라는 해시를 씁니다.

```text
partition = (murmur2(key) & 0x7fffffff) % partition 수
```

`doc-1001`의 murmur2 값을 양수로 만들면 326,598,857이고 이를 6으로 나눈 나머지는 5입니다. 그래서 `doc-1001`의 이벤트는 몇 개가 오든 모두 5번 partition에 차례로 쌓입니다. 아래 [직접 따라하기](#직접-따라하기)에서 실제로 확인합니다.

key가 같으면 같은 partition이라는 약속에는 조건이 셋 붙습니다.

- **partition 수가 그대로일 때만입니다.** 6개를 12개로 늘리면 나누는 수가 바뀝니다. `doc-1002`는 6개일 때 5번이었다가 12개가 되면 11번으로 갑니다. 늘리기 전에 들어간 옛 이벤트는 5번에, 새 이벤트는 11번에 있게 되어 잠시 순서가 깨질 수 있습니다.
- **모든 프로듀서가 같은 해시를 쓸 때만입니다.** Python에서 많이 쓰는 `confluent-kafka`(librdkafka 기반)의 기본 partitioner는 murmur2가 아니라 CRC32입니다. 같은 `doc-1001`을 Python 기본 설정으로 보내면 2번 partition에 들어갑니다. Java 프로듀서나 Kafka Connect와 같은 topic에 쓴다면 Python 쪽에 `partitioner: murmur2_random`을 줘서 맞춥니다.
- **key가 없으면 순서를 기대할 수 없습니다.** key가 비어 있으면 프로듀서는 partition을 골고루 돌려 가며 고릅니다. 잠시 한 partition에 몰아 넣었다가 다른 partition으로 바꾸는 방식이라, 같은 문서의 이벤트가 어디로 갈지 정해져 있지 않습니다.

key를 무엇으로 고를지, 특정 key에 이벤트가 몰리면 어떻게 되는지는 [프로듀서](./producer.md)에서 계산합니다.

## 직접 따라하기

노트북에서 브로커 한 대짜리 Kafka를 띄워 위 내용을 확인합니다. 공식 이미지 `apache/kafka`는 KRaft 단일 노드로 바로 뜹니다. 명령행 도구는 컨테이너 안의 `/opt/kafka/bin`에 있습니다. 아래 출력은 Kafka 4.3.1 이미지에서 실제로 돌린 결과입니다.

```bash
docker run -d --name kafka-lab apache/kafka:4.4.0
docker exec -it kafka-lab bash
cd /opt/kafka/bin

# partition 6개짜리 topic 만들기 (브로커가 한 대라 복제 수는 1)
./kafka-topics.sh --bootstrap-server localhost:9092 --create \
  --topic docs.ingest --partitions 6 --replication-factor 1
./kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic docs.ingest
```

```text
Topic: docs.ingest  PartitionCount: 6  ReplicationFactor: 1  Configs: min.insync.replicas=1,segment.bytes=1073741824
    Topic: docs.ingest  Partition: 0  Leader: 1  Replicas: 1  Isr: 1
    Topic: docs.ingest  Partition: 1  Leader: 1  Replicas: 1  Isr: 1
    ...
```

topic 이름에 `.`을 쓰면 "`.`과 `_`를 섞어 쓰면 메트릭 이름이 겹칠 수 있다"는 경고가 나옵니다. 둘 중 하나만 쓰면 괜찮습니다.

key를 붙여 메시지를 보냅니다. 콘솔 프로듀서는 한 줄을 메시지 하나로 보내고 `parse.key=true`를 주면 구분자 앞을 key로 씁니다. Kafka 4.2부터 이 옵션의 이름이 `--property`에서 `--reader-property`로 바뀌었습니다(옛 이름은 5.0에서 빠질 예정).

```bash
./kafka-console-producer.sh --bootstrap-server localhost:9092 --topic docs.ingest \
  --reader-property parse.key=true --reader-property key.separator=:
>doc-1001:{"op":"I","doc_id":"doc-1001","version":1}
>doc-1002:{"op":"I","doc_id":"doc-1002","version":1}
>doc-1001:{"op":"U","doc_id":"doc-1001","version":2}
>doc-1003:{"op":"I","doc_id":"doc-1003","version":1}
>doc-1001:{"op":"D","doc_id":"doc-1001","version":3}
```

Ctrl+D로 끝내고 그룹 `indexer-test`로 처음부터 읽습니다. partition과 offset도 함께 찍게 합니다.

```bash
./kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic docs.ingest \
  --group indexer-test --from-beginning \
  --formatter-property print.key=true \
  --formatter-property print.partition=true \
  --formatter-property print.offset=true
```

```text
Partition:5  Offset:0  doc-1001  {"op":"I","doc_id":"doc-1001","version":1}
Partition:5  Offset:1  doc-1002  {"op":"I","doc_id":"doc-1002","version":1}
Partition:5  Offset:2  doc-1001  {"op":"U","doc_id":"doc-1001","version":2}
Partition:5  Offset:3  doc-1001  {"op":"D","doc_id":"doc-1001","version":3}
Partition:0  Offset:0  doc-1003  {"op":"I","doc_id":"doc-1003","version":1}
```

`doc-1001`의 세 이벤트가 5번 partition에 I, U, D 순서로 들어갔습니다. `doc-1002`도 해시 결과가 5라 같은 partition에 끼어 있습니다. key가 다른 문서가 같은 partition을 쓰는 것은 흔한 일이고 문제가 아닙니다. `doc-1003`이 출력에서 맨 뒤에 나온 것도 눈여겨봅니다. `doc-1001`의 삭제 이벤트보다 먼저 보냈지만 둘은 다른 partition에 있어서 컨슈머가 5번 partition을 먼저 다 읽고 0번을 읽었습니다.

Ctrl+C로 컨슈머를 끄고 그룹 상태를 봅니다.

```bash
./kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group indexer-test
```

```text
Consumer group 'indexer-test' has no active members.

GROUP         TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
indexer-test  docs.ingest  0          1               1               0
indexer-test  docs.ingest  1          0               0               0
...
indexer-test  docs.ingest  5          4               4               0
```

- **CURRENT-OFFSET**: 이 그룹이 커밋한 offset, 곧 다음에 읽을 위치입니다. 5번 partition에서 offset 0~3을 읽었으니 4입니다.
- **LOG-END-OFFSET**: partition에 다음 메시지가 들어갈 자리입니다. 메시지가 4개면 4입니다.
- **LAG**: 둘의 차이로, 아직 읽지 않은 메시지 수입니다.

컨슈머가 꺼진 상태에서 메시지를 네 개 더 보내면(`doc-1004`~`doc-1007`) LOG-END-OFFSET만 늘고 CURRENT-OFFSET은 그대로라 LAG이 생깁니다.

```text
GROUP         TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
indexer-test  docs.ingest  0          1               2               1
indexer-test  docs.ingest  3          0               1               1
indexer-test  docs.ingest  4          0               1               1
indexer-test  docs.ingest  5          4               5               1
```

처음부터 다시 읽게 하려면 그룹의 offset을 되돌립니다. 그룹에 살아 있는 컨슈머가 없어야 하고 `--dry-run`으로 먼저 확인한 뒤 `--execute`로 반영합니다.

```bash
./kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group indexer-test \
  --topic docs.ingest --reset-offsets --to-earliest --dry-run
```

partition별 끝 offset만 빠르게 보려면 `kafka-get-offsets.sh`를 씁니다. 출력은 `topic:partition:offset` 꼴입니다.

```text
$ ./kafka-get-offsets.sh --bootstrap-server localhost:9092 --topic docs.ingest
docs.ingest:0:2
docs.ingest:1:0
...
```

실습이 끝나면 `docker rm -f kafka-lab`으로 지웁니다. 쿠버네티스에서 Kafka를 운영하는 방법은 [쿠버네티스에서 운영하기](./strimzi.md)에 있습니다.

## 흔한 실수

- **Kafka를 큐처럼 생각하고 "처리하면 지워진다"고 기대합니다.** 처리 여부와 상관없이 retention이 지나야 지워집니다. 반대로 retention이 지나면 아직 아무도 읽지 않은 메시지도 지워집니다. 컨슈머가 사흘 멈춰 있었는데 retention이 하루라면 이틀 치는 이미 없습니다.
- **topic 전체에 순서가 있다고 가정합니다.** partition 안에서만 순서가 있습니다. 같은 문서의 이벤트는 key를 `doc_id`로 줘야 한 partition에 모입니다.
- **key 없이 보냅니다.** 같은 문서의 이벤트가 여러 partition에 흩어져 삭제가 생성보다 먼저 처리될 수 있습니다.
- **Python과 Java 프로듀서가 같은 topic에 기본 설정으로 씁니다.** 해시가 달라 같은 key가 다른 partition에 들어갑니다.
- **컨슈머 파드를 partition 수보다 많이 띄웁니다.** 남는 파드는 아무것도 읽지 않습니다. `--describe`에서 partition이 배정되지 않은 컨슈머로 보입니다.
- **운영 중에 partition 수를 늘립니다.** key와 partition의 대응이 바뀝니다. 처음부터 여유 있게 잡거나, 늘릴 때는 순서가 잠시 깨져도 되는지 먼저 따집니다.

## 정리

1. Kafka는 메시지를 끝에 덧붙이는 로그 저장소이고 서버 한 대가 브로커
2. topic은 partition 여러 개로 나뉘고 partition마다 offset이 0부터 1씩 늘어남
   - 메시지 주소는 topic, partition, offset 세 값
   - partition은 세그먼트 파일(기본 1GiB 또는 7일)로 나뉘어 디스크에 저장
3. 읽어도 지워지지 않고 retention(기본 7일)이 지난 세그먼트를 통째로 지움
   - 컨슈머 그룹마다 offset을 따로 커밋하므로 여러 그룹이 같은 메시지를 각자 읽음
   - offset을 되돌리면 지난 메시지를 다시 처리
4. 그룹 안에서 partition 하나는 컨슈머 하나만 읽음. partition 수가 동시에 읽는 최대 컨슈머 수
5. 순서는 partition 안에서만 보장. 같은 문서의 이벤트는 key `doc_id`로 같은 partition에
   - partition = murmur2(key) % partition 수. partition 수를 바꾸거나 해시가 다른 클라이언트를 섞으면 대응이 바뀜
6. `kafka-consumer-groups.sh --describe`의 LAG = LOG-END-OFFSET − CURRENT-OFFSET

## 퀴즈

<Quiz items={[
  {ask: '`docs.ingest`(partition 6개)를 `indexer` 그룹과 `audit` 그룹이 함께 읽습니다. `indexer`가 5번 partition의 offset 0~99를 처리하고 커밋했습니다. 이때 `audit` 그룹이 5번 partition에서 처음 읽는 메시지는?', opts: ['offset 100부터. indexer가 읽은 메시지는 이미 지워졌다', 'audit이 커밋해 둔 offset부터. indexer의 커밋과는 상관없다', '5번 partition은 indexer가 맡았으니 audit은 읽을 수 없다'], ans: 1, why: 'Kafka는 읽은 메시지를 지우지 않고 offset은 그룹마다 따로 기록합니다. partition을 하나의 컨슈머에게만 주는 규칙도 그룹 안에서만 적용되므로 audit 그룹은 자기 offset부터 같은 partition을 읽습니다.'},
  {ask: 'partition이 6개인 topic을 읽는 consumer group에 파드를 8개 띄웠습니다. 실제로 메시지를 읽는 파드는 몇 개입니까?', opts: ['8개. partition을 쪼개 나눠 읽는다', '6개. 나머지 2개는 맡을 partition이 없다', '1개. 순서를 지키려고 한 파드만 읽는다'], ans: 1, why: '그룹 안에서 partition 하나는 컨슈머 하나만 읽습니다. partition 6개를 6개 파드가 하나씩 맡고 나머지 2개는 놉니다. 더 많이 읽으려면 partition 수를 늘려야 합니다.'},
  {ask: '하루 5만 건, 메시지 평균 4KB, 복제 수 3인 topic의 retention을 7일에서 14일로 늘리면 클러스터 디스크 사용량은 대략 얼마가 됩니까?', opts: ['약 2.8GB', '약 4.2GB', '약 8.4GB'], ans: 2, why: '하루 5만 × 4KB = 200MB, 14일이면 2.8GB이고 복제 수 3을 곱하면 8.4GB입니다. 7일일 때(4.2GB)의 두 배입니다. 실제로는 세그먼트 단위로 지우므로 이보다 조금 더 남습니다.'},
]} />

## 영상으로 보기

- [kafka 조금 아는 척하기 1 (개발자용)](https://www.youtube.com/watch?v=0Ssx7jJJADI): 최범균, 약 14분

<details>
<summary>더 깊이: 세그먼트가 지워지는 시점, offset 저장소, 메시지 큐 기능(share group), 참고한 문서</summary>

**세그먼트가 지워지는 시점.** retention은 메시지 하나하나가 아니라 세그먼트 단위로 적용됩니다. 브로커는 세그먼트에 든 메시지 중 가장 늦은 timestamp가 retention보다 오래되었을 때 그 세그먼트를 지우고 활성 세그먼트는 지우지 않습니다. 그래서 메시지는 retention보다 오래 남을 수 있습니다. `docs.ingest` 한 partition에 하루 33MB(200MB ÷ 6)가 들어오면 1GiB 세그먼트를 채우는 데 30일이 걸리므로, 세그먼트는 크기가 아니라 7일 기한(`segment.ms`)에 닿아 닫힙니다. 7일 동안 열려 있던 세그먼트가 닫히고 그 안의 마지막 메시지가 다시 7일 지나야 지워지므로 가장 오래된 메시지는 최대 14일쯤 남습니다. 보관 기간을 정확히 맞춰야 하면 `segment.ms`를 retention보다 충분히 짧게 줍니다. 삭제 검사는 `log.retention.check.interval.ms`(기본 5분)마다 돕니다.

**offset 저장소.** 커밋한 offset은 내부 topic `__consumer_offsets`에 그룹·topic·partition을 key로 해서 저장되고 이 topic은 compact 정책이라 key마다 최신 값만 남습니다. 그룹에 컨슈머가 하나도 없는 상태가 `offsets.retention.minutes`(기본 10080분, 7일)를 넘기면 커밋된 offset도 지워집니다. 일주일 넘게 꺼 두었던 그룹을 다시 켜면 커밋 기록이 없어 `auto.offset.reset` 규칙(→ [컨슈머와 컨슈머 그룹](./consumer.md))대로 시작 위치가 정해집니다.

**partition 리더와 복제.** partition마다 복제본이 브로커 여러 대에 있고 그중 한 대가 리더로서 읽기와 쓰기를 받습니다. `--describe` 출력의 Leader, Replicas, Isr 칸이 이 정보입니다. 리더가 죽었을 때 누가 이어받는지는 [복제와 KRaft](./replication-kraft.md)에서 봅니다.

**메시지 큐 기능(share group).** Kafka 4.2부터 share group(KIP-932, "Queues for Kafka")이 정식 기능이 되었습니다. 컨슈머 그룹과 달리 partition 하나를 여러 컨슈머가 함께 읽고 메시지마다 처리 완료를 따로 알립니다. partition 수보다 많은 작업자로 나눠 처리할 수 있는 대신 partition 안의 순서는 지켜지지 않습니다. 같은 문서의 이벤트 순서가 중요한 이 예제의 색인 경로에는 맞지 않고 순서가 상관없는 작업(예: 첨부 파일 텍스트 추출)에 어울립니다.

**Java 클라이언트의 key 없는 메시지.** Kafka 3.3부터(KIP-794) key가 없으면 batch 하나가 찰 때까지 한 partition에 넣고 다음 batch는 다른 partition을 고릅니다. 브로커가 느린 partition에는 덜 보내도록 조정도 합니다. librdkafka도 key가 없으면 `sticky.partitioning.linger.ms`(기본 10ms) 동안 한 partition에 몰아 넣고 다음 partition으로 넘어갑니다.

참고한 문서 (2026년 12월 확인, Apache Kafka 4.4 문서 기준, 실습은 4.3.1 이미지)

- Apache Kafka 다운로드와 릴리스 날짜(4.4.0, 2026-10-22): https://kafka.apache.org/community/downloads/
- Quickstart: https://kafka.apache.org/44/getting-started/quickstart/
- Topic 설정(retention.ms, segment.bytes, segment.ms, cleanup.policy): https://kafka.apache.org/44/configuration/topic-configs/
- Broker 설정(log.retention.hours, log.roll.hours, offsets.retention.minutes): https://kafka.apache.org/44/configuration/broker-configs/
- Kafka 4.2 업그레이드 노트(`--property` → `--reader-property`, `--formatter-property`, KIP-1147): https://kafka.apache.org/42/getting-started/upgrade/
- Kafka 4.2.0 릴리스 공지(share group 정식화): https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/
- librdkafka 설정(partitioner 기본값 consistent_random, murmur2_random): https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md
- KIP-794 Strictly Uniform Sticky Partitioner: https://cwiki.apache.org/confluence/display/KAFKA/KIP-794%3A+Strictly+Uniform+Sticky+Partitioner

</details>
