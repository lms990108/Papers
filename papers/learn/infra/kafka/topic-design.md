---
title: 토픽 설계와 스키마 (topic design, schema)
sidebar_position: 6
sidebar_custom_props:
  short: 토픽 설계·스키마
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import TopicDesignKeyRemap from '@site/src/components/viz/infra/kafka/TopicDesignKeyRemap';
import TopicDesignCompaction from '@site/src/components/viz/infra/kafka/TopicDesignCompaction';
import Term from '@site/src/components/Term';

topic을 만들 때 정하는 값은 몇 개 되지 않습니다. partition 수, replication factor, 보관 기간, 정리 방식(지울지 압축할지), 그리고 이름입니다. 여기에 메시지 안에 무엇을 어떤 형식으로 넣을지가 더해집니다. 대부분 나중에 바꾸기 어렵거나 바꿀 때 대가가 큽니다. 사내 문서 검색 시스템의 `docs.ingest`는 partition 6개, replication factor 3에 key가 `doc_id`이고 이벤트 `{op, doc_id, version, category, title, body, updated_at}`를 JSON으로 담습니다. 이 페이지는 이 숫자들이 어떻게 나왔는지 계산하고, 문서의 최신 상태를 담는 topic과 큰 본문을 다루는 방법까지 따라갑니다.

이런 상황에서 쓰입니다.

- **새 topic을 만들 때**: partition을 몇 개로, 며칠을 보관할지 정합니다.
- **consumer lag가 계속 쌓여 컨슈머를 늘렸는데 빨라지지 않음**: 컨슈머 수가 partition 수를 넘었습니다.
- **partition을 늘린 뒤 문서가 옛 내용으로 돌아감**: key와 partition의 짝이 바뀌었습니다.
- **브로커 디스크가 계산보다 빨리 참**: 세그먼트 단위로 지우는 방식을 고려하지 않았습니다.
- **ES 인덱스를 처음부터 다시 만들어야 하는데 원본 시스템에 전체를 다시 달라고 하기 어려울 때**: compact topic에서 읽습니다.
- **송신 쪽이 필드를 바꿨는데 컨슈머가 깨짐, 첨부가 큰 문서에서 `RecordTooLargeException`이 남**

topic과 partition, key가 partition을 정하는 방식은 [Kafka 구조](./kafka-basics.md), replication factor와 `min.insync.replicas`는 [복제와 KRaft](./replication-kraft.md)에 있습니다.

## 문제점

처음에는 topic을 따로 만들지 않았다고 합시다. 브로커의 `auto.create.topics.enable` 기본값이 `true`라서 `ingest-api`가 처음 이벤트를 보내는 순간 `docs.ingest`가 자동으로 생겼습니다. 자동 생성 topic은 브로커 기본값을 따릅니다. `num.partitions` 1, `default.replication.factor` 1, 보관 7일입니다.

몇 주 뒤 원본 시스템이 문서 20만 건을 한꺼번에 다시 보냈고 `indexer`의 lag이 몇 시간째 줄지 않습니다. 파드를 4개로 늘렸지만 partition이 하나라서 한 파드만 일하고 셋은 놉니다. 급히 partition을 8개로 늘렸더니 lag은 줄었는데, 다음 날 몇몇 문서가 어제 내용으로 검색된다는 보고가 들어옵니다.

<TopicDesignKeyRemap />

key가 같은 이벤트는 같은 partition에 간다는 약속은 partition 수가 그대로일 때만 지켜집니다. partition은 key의 해시값을 partition 수로 나눈 나머지로 정해집니다. 그림에서 `doc-123`의 해시값이 1004라면 partition 6개일 때는 1004 % 6 = 2번, 8개로 늘린 뒤에는 1004 % 8 = 4번입니다. 늘리기 전에 들어온 U `version: 7`은 lag이 쌓인 2번 partition에서 처리 차례를 기다리고, 늘린 뒤 들어온 U `version: 8`은 한가한 4번 partition에서 먼저 처리됩니다. 몇 시간 뒤 `version: 7`이 처리되면서 새 내용을 옛 내용으로 덮습니다.

브로커 하나가 디스크를 잃는 날에는 replication factor 1이라 그 브로커의 partition이 통째로 사라집니다. 같은 무렵 첨부를 본문으로 풀어 넣은 5MB짜리 이벤트는 `ingest-api`에서 `RecordTooLargeException`으로 거절됩니다. 모두 topic을 만들 때 정했어야 할 값들입니다.

## partition 수 정하기

partition은 consumer group 안에서 병렬로 처리할 수 있는 최대 단위입니다. partition 하나는 group의 컨슈머 하나만 읽으므로, partition이 6개면 `indexer` 파드를 10개 띄워도 6개만 일합니다. 그래서 출발점은 컨슈머 쪽 처리량입니다.

```text
필요한 partition 수 ≥ 목표 처리량 ÷ 컨슈머 하나의 처리량
```

`docs.ingest`의 숫자를 따라가 봅니다. 아래 처리량은 설명용 값입니다. 실제 값은 직접 재야 합니다.

- **컨슈머 하나의 처리량**: `indexer` 파드 하나가 이벤트 하나를 청크 5개로 나눠 임베딩하고 ES에 쓰는 데까지 초당 4건을 처리한다고 잽니다(문서 20만 건에 청크 100만 개이니 문서당 5개).
- **평소**: 하루 5만 건이면 평균 초당 0.6건입니다. 업무 시간 한 시간에 하루치의 20%가 몰린다고 보면 10,000 ÷ 3,600 ≈ 초당 2.8건입니다.
- **전체 재전송**: 원본이 20만 건을 다시 보낼 때 4시간 안에 따라잡고 싶다면 200,000 ÷ 14,400 ≈ 초당 13.9건입니다.

가장 큰 값 13.9 ÷ 4 ≈ 3.5이니 컨슈머 4개가 필요합니다. 여기에 문서가 늘어날 여유를 1.5배 두면 6이 나옵니다. `docs.ingest`의 partition 6개가 이렇게 정해졌습니다. 프로듀서 쪽도 같은 식으로 계산하지만 partition 하나에 쓰는 속도는 보통 컨슈머 처리보다 훨씬 빨라서 이 시스템에서는 컨슈머 쪽이 정합니다.

넉넉히 잡는 이유는 나중에 늘리는 일이 앞의 그림처럼 순서를 깨기 때문입니다. 6개에서 8개로 늘리면 key가 몇 %나 자리를 옮길지 계산해 봅니다. 해시값을 24(6과 8의 최소공배수)로 나눈 나머지가 0~5일 때만 `h % 6`과 `h % 8`이 같습니다. 24개 중 6개, 곧 25%만 제자리이고 75%의 문서가 다른 partition으로 갑니다. 그래서 늘려야 한다면 셋 중 하나를 고릅니다.

1. **lag가 0일 때 늘림**: 프로듀서를 잠시 멈추고 모든 partition을 끝까지 처리한 뒤 늘리면 옛 partition에 기다리는 이벤트가 없어 뒤집힐 일이 없습니다.
2. **새 topic으로 옮김**: `docs.ingest.v2`를 12개로 만들고 프로듀서를 새 topic으로 돌린 뒤 옛 topic을 끝까지 비우고 나서 컨슈머를 옮깁니다.
3. **순서가 뒤집혀도 결과가 같게 만듦**: 컨슈머가 이벤트의 `version`을 비교해 옛 버전을 버리면 처리 순서가 바뀌어도 최종 상태는 같습니다. → [전달 보장](./delivery-semantics.md)

```bash
# partition 늘리기(줄이기는 지원하지 않는다)
kafka-topics.sh --bootstrap-server kafka:9092 --alter --topic docs.ingest --partitions 8
```

늘린 직후 컨슈머가 새 partition을 알아차리기 전에 그 partition에 쓰인 이벤트는, 컨슈머의 `auto.offset.reset`이 기본값 `latest`이면 건너뛸 수 있습니다. `earliest`로 둡니다.

Python 클라이언트를 쓸 때 하나 더 볼 것이 있습니다. Java 프로듀서는 key의 murmur2 해시로 partition을 고르지만 confluent-kafka(librdkafka)의 기본 `partitioner`는 `consistent_random`이라 다른 해시(CRC32)를 씁니다. 같은 topic에 Python과 Java 프로듀서가 함께 쓰면 같은 `doc_id`가 서로 다른 partition에 갑니다. Python 쪽에 `"partitioner": "murmur2_random"`을 주면 Java와 같은 partition을 고릅니다.

partition이 너무 많아도 비용이 있습니다. partition마다 브로커에 파일과 메모리가 들고, 리더 선출과 재배치 대상이 늘어납니다. 처리량 계산에 여유를 더한 정도로 두고 수천 개를 "혹시 몰라" 만들지는 않습니다.

## 보관 기간과 디스크

일반 topic(`cleanup.policy=delete`)은 오래된 데이터를 시간이나 크기 기준으로 지웁니다.

| 설정 | 기본값 | 뜻 |
|---|---|---|
| `retention.ms` | 604800000(7일) | 이보다 오래된 데이터를 지움. -1이면 시간 제한 없음 |
| `retention.bytes` | -1(제한 없음) | **partition 하나**의 크기가 이를 넘으면 오래된 것부터 지움 |
| `segment.bytes` | 1073741824(1GiB) | 로그 파일(세그먼트) 하나의 최대 크기 |
| `segment.ms` | 604800000(7일) | 세그먼트가 덜 찼어도 이 시간이 지나면 새 파일로 넘어감 |

보관 기간은 "컨슈머가 이만큼 멈춰 있어도 이벤트를 잃지 않는다"는 여유이기도 합니다. `indexer`가 주말 내내 멈춰도 7일이면 월요일에 이어서 처리할 수 있습니다.

디스크를 계산해 봅니다. 이벤트 평균 크기는 제목과 본문을 포함해 20KB로 잡습니다(설명용 값).

- 하루 데이터: 50,000건 × 20KB = 1,000,000KB ≈ 1GB
- 7일 보관: 1GB × 7 = 7GB
- replication factor 3: 7GB × 3 = 21GB. 브로커 3대에 고르게 나뉘면 한 대에 7GB
- 전체 재전송 한 번: 200,000건 × 20KB = 4GB, 복제까지 12GB가 7일 동안 더 쌓임

여기서 끝나면 계산보다 디스크가 빨리 찹니다. Kafka는 메시지 하나씩이 아니라 **세그먼트 파일 단위로** 지우고, 지금 쓰고 있는 세그먼트(active segment)는 지우지 않습니다. 세그먼트 안의 가장 새 메시지까지 7일이 지나야 그 파일이 지워집니다.

partition 하나에 하루 1GB ÷ 6 ≈ 170MB가 쌓입니다. 1GiB 세그먼트가 차려면 6일쯤 걸립니다. 0일째부터 6일째까지의 데이터가 한 파일에 있다면 그 파일은 마지막 메시지가 7일이 되는 13일째에야 지워집니다. 오래된 데이터가 최대 2주 가까이 남아 디스크가 계산의 거의 두 배가 됩니다. 세그먼트를 하루 단위로 끊으면 최대 8일 안팎으로 줄어듭니다.

```bash
kafka-topics.sh --bootstrap-server kafka:9092 --create --topic docs.ingest \
  --partitions 6 --replication-factor 3 \
  --config min.insync.replicas=2 \
  --config retention.ms=604800000 \
  --config segment.ms=86400000 \
  --config compression.type=zstd
```

`retention.bytes`는 시간과 함께 쓰는 안전장치입니다. partition마다 2GB로 두면 6개 partition × 2GB = 12GB를 한 벌의 상한으로 둘 수 있고, 둘 중 먼저 도달하는 기준으로 지웁니다. topic 전체 크기가 아니라 partition 하나의 크기라는 점을 자주 틀립니다. 본문은 글자라서 압축이 잘 되는 편이니 `compression.type`을 주면 위 숫자보다 적게 씁니다. 얼마나 줄지는 데이터마다 다르니 `kafka-log-dirs.sh`로 실제 크기를 재서 계산을 고칩니다.

## compact topic: 문서의 최신 상태

`docs.ingest`는 7일이 지나면 이벤트가 사라집니다. 새 임베딩 모델로 `docs-v2` 인덱스를 처음부터 만들어야 할 때는 20만 건 전부가 필요한데, 7일치 변경 이벤트로는 모자랍니다. 그렇다고 이벤트를 영원히 보관하면 같은 문서의 옛 버전까지 계속 쌓입니다.

<Term>log compaction</Term>은 key마다 가장 마지막 값만 남기고 앞의 값을 지우는 정리 방식입니다. `cleanup.policy=compact`로 `docs.latest` topic을 만들고 `indexer`가 문서마다 최신 내용을 key `doc_id`로 써 두면, 이 topic은 "문서 20만 건의 최신본"이 됩니다.

<TopicDesignCompaction />

그림의 맨 위 줄은 정리 전 로그입니다. `doc-1`이 세 번 바뀌었고 `doc-2`는 등록 뒤 삭제됐습니다. 삭제는 key는 있고 값이 없는(null) 메시지로 씁니다. 이것이 <Term k="tombstone (Kafka)">tombstone</Term>입니다. 가운데 줄은 정리 뒤입니다. key마다 마지막 메시지만 남았고 offset은 바뀌지 않습니다. offset 0, 1, 3처럼 중간이 비어도 컨슈머는 다음 offset부터 이어 읽습니다. `doc-2`의 tombstone은 `delete.retention.ms`(기본 1일) 동안 남아 있다가 그 뒤 정리 때 사라집니다(맨 아래 줄). 오른쪽 끝 offset 7, 8은 지금 쓰고 있는 세그먼트(active segment)라서 `doc-5`가 두 번 있어도 정리하지 않습니다.

```bash
kafka-topics.sh --bootstrap-server kafka:9092 --create --topic docs.latest \
  --partitions 6 --replication-factor 3 \
  --config cleanup.policy=compact \
  --config min.compaction.lag.ms=3600000 \
  --config delete.retention.ms=604800000 \
  --config segment.ms=86400000
```

```python
# 문서가 바뀌면 최신본을, 지워지면 tombstone을 쓴다
producer.produce("docs.latest", key=doc_id, value=json.dumps(doc).encode())
producer.produce("docs.latest", key=doc_id, value=None)   # 삭제
```

설정마다 이유가 있습니다.

- **`delete.retention.ms`를 7일로 늘림**: tombstone이 1일 만에 사라지면, 이틀 동안 멈춰 있던 컨슈머는 삭제를 영영 보지 못하고 지운 문서를 계속 가지고 있게 됩니다. 컨슈머가 멈출 수 있는 가장 긴 시간보다 길게 둡니다.
- **`min.compaction.lag.ms`를 1시간으로**: 들어온 지 1시간이 안 된 메시지는 정리하지 않습니다. 바로 뒤따르는 컨슈머가 중간 변경을 볼 시간을 줍니다.
- **`segment.ms`**: 정리도 active segment는 건드리지 않습니다. 쓰는 양이 적은 topic에서 세그먼트가 오래 열려 있으면 그만큼 정리가 늦어집니다.

정리는 지저분한 부분(정리 안 된 메시지)이 로그의 절반(`min.cleanable.dirty.ratio` 0.5)을 넘을 때 돕니다. 디스크는 최신본 크기의 두 배 가까이 잡습니다. 문서 20만 건 × 20KB = 4GB, 복제 3벌에 두 배 여유를 두면 약 24GB입니다.

`docs-v2`를 만들 때는 새 consumer group으로 `docs.latest`를 처음부터 끝까지 읽습니다. 7일 이벤트가 아니라 문서마다 하나씩 20만 건이 나옵니다. 다 읽은 뒤에는 `docs.ingest`에서 그 사이 들어온 변경을 이어 받고, alias `docs`를 `docs-v2`로 바꿉니다. 재색인 절차는 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에 있습니다. 컴팩션이 "key마다 하나만 있다"를 보장하지는 않습니다. 아직 정리되지 않은 부분에는 같은 key가 여럿 있을 수 있으니 컨슈머는 뒤에 나온 값으로 덮어써야 합니다.

## topic 이름 규칙

topic 이름은 영문, 숫자, `.`, `_`, `-`만 쓸 수 있고 249자까지입니다. 이름은 바꿀 수 없으니(새로 만들어 옮기는 수밖에 없음) 처음부터 규칙을 정합니다. 흔한 형태는 `<도메인>.<데이터>.<용도>`입니다.

| topic | 뜻 |
|---|---|
| `docs.ingest` | 수신 API가 받은 문서 변경 이벤트 |
| `docs.ingest.dlq` | `indexer`가 처리하지 못한 이벤트 |
| `docs.latest` | 문서별 최신본(compact) |
| `docs.ingest.v2` | 호환되지 않게 바뀐 새 형식이나 partition 수 |

- **`.`과 `_`를 섞지 않습니다.** Kafka는 지표 이름에서 둘을 같은 글자로 바꾸기 때문에 `docs.ingest`와 `docs_ingest`가 함께 있으면 지표가 겹칩니다. topic을 만들 때 경고도 나옵니다.
- **환경 이름은 클러스터를 나눴다면 넣지 않습니다.** 개발과 운영이 한 클러스터를 같이 쓸 때만 `dev.docs.ingest`처럼 앞에 붙입니다.
- **팀이나 서비스 이름은 넣지 않습니다.** 데이터가 무엇인지로 이름을 지어야 읽는 쪽이 늘어도 이름이 맞습니다.
- **운영 클러스터는 `auto.create.topics.enable=false`로 둡니다.** 오타 난 topic 이름으로 보내면 오류가 나야 하는데, 자동 생성이 켜져 있으면 partition 1개짜리 엉뚱한 topic이 조용히 생깁니다.

## 메시지 스키마

지금 `docs.ingest`의 값은 JSON입니다. 사람이 읽기 쉽고 Python에서 바로 다룰 수 있지만 필드 이름과 타입에 대한 약속이 코드 안에만 있습니다. 송신 쪽이 `title`을 `subject`로 바꾸면 컨슈머는 실행 중에 `KeyError`를 내고 그 이벤트는 DLQ로 갑니다.

| 형식 | 스키마 | 크기 | 쓸 때 |
|---|---|---|---|
| JSON | 없음(코드나 문서로 약속) | 필드 이름이 매번 들어가 큼 | 팀 하나가 양쪽을 다 만들 때, 시작 단계 |
| JSON Schema | 별도 정의 | JSON과 같음 | JSON을 유지하면서 검사를 붙일 때 |
| Avro | 필수. 이름과 타입, 기본값 | 필드 이름 없이 값만 들어가 작음 | 생산자와 소비자 팀이 다를 때 흔한 선택 |
| Protobuf | 필수. 필드 번호 | 작음 | 이미 gRPC 등으로 Protobuf를 쓰는 조직 |

<Term>Schema Registry</Term>는 스키마를 버전별로 보관하고 새 버전이 옛 버전과 호환되는지 등록할 때 검사하는 별도 서버입니다. Apache Kafka에 들어 있지 않으며 Confluent Schema Registry, Apicurio Registry 같은 구현을 따로 띄웁니다. 프로듀서는 스키마를 등록하고 받은 번호(schema ID)를 메시지 앞에 붙여 보내고 컨슈머는 그 번호로 스키마를 받아 읽습니다. 스키마는 기본으로 `<topic>-value` 이름(subject)으로 등록됩니다.

```json
{"type": "record", "name": "DocEvent", "namespace": "rag.docs", "fields": [
  {"name": "op", "type": {"type": "enum", "name": "Op", "symbols": ["I", "U", "D"]}},
  {"name": "doc_id", "type": "string"},
  {"name": "version", "type": "long"},
  {"name": "category", "type": ["null", "string"], "default": null},
  {"name": "title", "type": ["null", "string"], "default": null},
  {"name": "body", "type": ["null", "string"], "default": null},
  {"name": "updated_at", "type": {"type": "long", "logicalType": "timestamp-millis"}}
]}
```

```python
from confluent_kafka.schema_registry import SchemaRegistryClient
from confluent_kafka.schema_registry.avro import AvroSerializer
from confluent_kafka.serialization import SerializationContext, MessageField

sr = SchemaRegistryClient({"url": "http://schema-registry:8081"})
serialize = AvroSerializer(sr, open("doc_event.avsc").read())

value = serialize(event, SerializationContext("docs.ingest", MessageField.VALUE))
producer.produce("docs.ingest", key=event["doc_id"], value=value)
```

등록할 때 어떤 변경을 받아들일지는 <Term>호환성 모드</Term>가 정합니다. 기본값은 BACKWARD입니다.

| 모드 | 뜻 | 허용되는 변경 | 먼저 올릴 쪽 |
|---|---|---|---|
| BACKWARD(기본) | 새 스키마로 바로 이전 버전 데이터를 읽을 수 있음 | 필드 삭제, 기본값 있는 필드 추가 | 컨슈머 |
| FORWARD | 이전 스키마로 새 데이터를 읽을 수 있음 | 필드 추가, 기본값 있는 필드 삭제 | 프로듀서 |
| FULL | 양쪽 다 | 기본값 있는 필드의 추가와 삭제만 | 순서 무관 |
| NONE | 검사 안 함 | 무엇이든 | 조심 |

`_TRANSITIVE`가 붙은 모드(예: BACKWARD_TRANSITIVE)는 바로 이전 버전만이 아니라 모든 이전 버전과 비교합니다. compact topic처럼 아주 오래된 메시지가 남아 있는 topic은 TRANSITIVE를 고려합니다.

BACKWARD에서 몇 가지 변경을 판정해 봅니다.

- `body_uri`를 `"default": null`로 추가: 허용됩니다. 새 스키마로 옛 데이터를 읽으면 기본값 null이 채워집니다. 새 스키마를 쓰는 컨슈머를 먼저 배포하고 프로듀서를 나중에 바꿉니다.
- `title`을 `subject`로 이름만 바꿈: 거절됩니다. `title` 삭제와 기본값 없는 `subject` 추가로 보이고 새 스키마로 옛 데이터를 읽으면 `subject` 값을 채울 수 없기 때문입니다. Avro의 `aliases`로 옛 이름을 연결하거나 새 topic으로 갑니다.
- `version`의 타입을 `long`에서 `string`으로: 거절됩니다.

등록 전에 호환 여부를 미리 물어볼 수 있습니다.

```bash
curl -s -X POST -H "Content-Type: application/vnd.schemaregistry.v1+json" \
  --data "$(jq -n --arg s "$(cat doc_event.avsc)" '{schema: $s}')" \
  http://schema-registry:8081/compatibility/subjects/docs.ingest-value/versions/latest
# {"is_compatible":true}
```

JSON을 유지하기로 했다면 최소한 이벤트에 형식 버전 필드를 두고 컨슈머가 pydantic 같은 도구로 받자마자 검사해 형식이 틀린 이벤트를 이유와 함께 DLQ로 보냅니다. 모르는 필드는 무시하고 없는 필드는 기본값으로 채우는 규칙을 양쪽이 지키면 BACKWARD와 비슷한 효과를 냅니다.

## 큰 본문: claim check

Kafka는 큰 파일을 옮기는 데 맞지 않습니다. 브로커가 받는 묶음 크기 기본 상한은 `message.max.bytes` 1048588바이트(약 1MB), 프로듀서 요청 상한은 `max.request.size` 1MiB입니다. 첨부 PDF를 풀어 본문에 넣은 5MB짜리 이벤트는 보내기 전에 프로듀서에서 거절됩니다.

상한을 10MB로 올리는 방법도 있지만 브로커·프로듀서·컨슈머의 관련 설정을 모두 함께 올려야 하고 큰 메시지 하나가 복제와 fetch를 오래 붙잡습니다. 그보다 흔한 방법이 <Term>claim check</Term>입니다. 본문은 저장소에 두고 메시지에는 찾아갈 주소만 싣습니다. 수하물을 맡기고 번호표만 들고 다니는 것과 같습니다.

```json
{"op": "U", "doc_id": "doc-123", "version": 8, "category": "규정", "title": "출장비 규정",
 "body_uri": "s3://rag-docs/body/doc-123/v8.json", "body_sha256": "9f2c…", "body_bytes": 5242880,
 "updated_at": "2026-12-02T10:00:00Z"}
```

- **경로에 버전을 넣습니다.** `doc-123/v8.json`처럼 버전마다 새 파일로 쓰고 덮어쓰지 않습니다. 옛 이벤트를 다시 처리할 때도 그 시점의 본문을 읽습니다.
- **해시와 크기를 함께 싣습니다.** 컨슈머가 읽은 파일이 프로듀서가 쓴 그 파일인지 확인합니다.
- **파일을 먼저 쓰고 이벤트를 나중에 보냅니다.** 순서가 반대면 컨슈머가 아직 없는 파일을 찾습니다.
- **파일은 topic 보관 기간보다 오래 둡니다.** 이벤트가 7일 남는데 파일을 3일 뒤 지우면 재처리할 때 파일이 없습니다. compact topic이 가리키는 최신 파일은 지우지 않습니다.

이벤트가 작아지면 디스크 계산도 바뀝니다. 평균 20KB이던 이벤트가 1KB 안팎이 되면 `docs.ingest`의 7일 보관량은 복제까지 21GB에서 1GB 남짓으로 줄고 본문은 저장소가 따로 맡습니다. 모든 이벤트에 claim check를 쓸지, 일정 크기(예: 100KB)를 넘는 것만 쓸지는 컨슈머 코드의 단순함과 저장소 호출 비용을 보고 정합니다. 쿠버네티스에서 `ingest-api`와 `agent-api`가 같은 볼륨의 덤프 파일 경로를 주고받던 방식도 같은 생각입니다. 다만 두 파드가 같은 경로로 볼륨을 마운트해야 하는 제약이 따릅니다([볼륨과 PVC](../kubernetes/volume-pvc.md)).

## 확인 명령

```bash
# partition 수, replication factor, topic에 따로 준 설정
kafka-topics.sh --bootstrap-server kafka:9092 --describe --topic docs.ingest
# 기본값까지 포함한 전체 설정
kafka-configs.sh --bootstrap-server kafka:9092 --describe --all \
  --entity-type topics --entity-name docs.ingest
# partition별 실제 디스크 사용량(브로커·디렉터리별 JSON)
kafka-log-dirs.sh --bootstrap-server kafka:9092 --describe --topic-list docs.ingest,docs.latest
# 설정 바꾸기
kafka-configs.sh --bootstrap-server kafka:9092 --alter \
  --entity-type topics --entity-name docs.ingest --add-config segment.ms=86400000
```

`kafka-log-dirs.sh`의 `size`를 partition별로 더해 앞의 계산과 비교합니다. 계산보다 훨씬 크다면 세그먼트가 오래 열려 있거나, compact topic의 정리가 밀렸거나, 평균 메시지 크기를 잘못 잡은 것입니다.

## 흔한 실수

- **자동 생성 topic을 운영에 씀**: partition 1개, replication factor 1로 생깁니다. topic은 명시적으로 만들고 자동 생성은 끕니다.
- **lag만 보고 partition을 늘림**: key 순서가 깨집니다. lag을 비운 뒤 늘리거나 새 topic으로 옮기거나, 컨슈머가 버전을 비교하게 합니다.
- **컨슈머 수를 partition 수보다 많이 띄움**: 남는 컨슈머는 놉니다.
- **`retention.bytes`를 topic 전체 크기로 이해함**: partition 하나의 상한입니다. 6개 partition이면 6배가 됩니다.
- **세그먼트를 고려하지 않고 디스크를 계산함**: 쓰는 양이 적은 topic은 `segment.ms` 때문에 보관 기간의 거의 두 배를 차지할 수 있습니다.
- **compact topic의 `delete.retention.ms`를 기본 1일로 둠**: 하루 넘게 멈춘 컨슈머가 삭제를 놓칩니다.
- **Python과 Java 프로듀서가 같은 topic에 씀**: 기본 해시가 달라 같은 key가 다른 partition에 갑니다. `murmur2_random`으로 맞춥니다.
- **필드 이름을 바꾸고 송신만 먼저 배포함**: 컨슈머가 깨집니다. 스키마 호환성을 검사하고 BACKWARD라면 컨슈머를 먼저 올립니다.
- **본문 전체를 메시지에 실음**: 1MB 상한에 걸리고 디스크와 복제 비용이 커집니다. 저장소 경로를 싣습니다.

## 정리

1. partition 수 ≥ 목표 처리량 ÷ 컨슈머 하나의 처리량, 여기에 성장 여유를 더함
   - 늘리면 key의 partition이 바뀌어 순서가 깨짐(6→8이면 75%가 이동). 줄이기는 불가
   - Python(librdkafka)과 Java의 기본 파티셔너가 다름
2. 보관량 = 하루 건수 × 평균 크기 × 보관 일수 × replication factor
   - 세그먼트 단위로 지우고 active segment는 남으므로 `segment.ms`까지 고려
   - `retention.bytes`는 partition 하나 기준
3. `cleanup.policy=compact`는 key마다 마지막 값만 남겨 문서 최신본 topic을 만듦
   - 삭제는 값이 null인 tombstone, `delete.retention.ms`는 컨슈머가 멈출 수 있는 시간보다 길게
4. topic 이름은 데이터 기준 `<도메인>.<데이터>.<용도>`, `.`과 `_`를 섞지 않고 자동 생성은 끔
5. 스키마는 Avro·Protobuf와 Schema Registry로 등록 시점에 검사, 기본 호환성 BACKWARD는 컨슈머를 먼저 올림
6. 큰 본문은 저장소에 두고 메시지에는 경로·버전·해시만 싣는 claim check

## 퀴즈

<Quiz items={[
  {ask: 'indexer 파드 하나가 초당 5건을 처리합니다. 문서 30만 건을 5시간 안에 다시 색인하려면 partition이 최소 몇 개 필요합니까?', opts: ['3개', '4개', '12개'], ans: 1, why: '300,000 ÷ 18,000초 ≈ 초당 16.7건이고 16.7 ÷ 5 ≈ 3.3이니 컨슈머 4개, partition도 최소 4개가 필요합니다. partition이 컨슈머보다 적으면 남는 컨슈머가 놀기 때문입니다. 실제로는 성장 여유를 더해 잡습니다.'},
  {ask: '하루 2만 건, 평균 50KB 이벤트를 replication factor 3으로 7일 보관합니다. 세그먼트 효과를 빼고 클러스터 전체에 필요한 디스크는 대략 얼마입니까?', opts: ['약 7GB', '약 21GB', '약 63GB'], ans: 1, why: '20,000 × 50KB = 1GB/일, 7일이면 7GB, 복제 3벌이면 21GB입니다. 세그먼트가 늦게 닫히면 이보다 더 쓰니 segment.ms를 함께 정합니다.'},
  {ask: 'docs.ingest-value의 호환성 모드가 BACKWARD입니다. 받아들여지는 변경은?', opts: ['title 필드의 이름을 subject로 바꾼다', 'version 필드 타입을 long에서 string으로 바꾼다', 'body_uri 필드를 기본값 null로 추가한다'], ans: 2, why: 'BACKWARD는 새 스키마로 이전 데이터를 읽을 수 있어야 합니다. 기본값이 있는 필드 추가는 옛 데이터에 기본값을 채우면 되므로 허용됩니다. 이름 변경은 기본값 없는 필드 추가가 되어 거절되고, 타입 변경도 거절됩니다.'},
]} />

## 영상으로 보기

- [Apache Kafka 101: Schema Registry (2023)](https://www.youtube.com/watch?v=_x9RacHDQY0): Confluent, 약 7분, 영어

<details>
<summary>더 깊이: 파티셔너, 세그먼트와 인덱스, 컴팩션의 동작, Schema Registry 전송 형식, 참고한 문서</summary>

**파티셔너.** Java 프로듀서는 key가 있으면 `murmur2(key)`를 양수로 만든 값을 partition 수로 나눈 나머지로 partition을 고릅니다. key가 없으면 한 묶음이 찰 때까지 같은 partition에 보내다 다음으로 옮기는 방식(sticky)을 씁니다. librdkafka의 `partitioner`는 `consistent_random`(기본, CRC32, key가 없으면 무작위), `murmur2`(Java와 같은 해시, key가 없으면 한 partition), `murmur2_random`(Java와 같은 해시, key가 없으면 무작위) 등이 있습니다. Java 기본 동작과 맞추려면 `murmur2_random`입니다.

**세그먼트와 인덱스.** partition은 디렉터리 하나이고 그 안에 세그먼트마다 `.log`(메시지), `.index`(offset → 파일 위치), `.timeindex`(시각 → offset) 파일이 있습니다. 파일 이름은 세그먼트의 첫 offset입니다. 시간 기준 삭제는 세그먼트의 가장 큰 타임스탬프로 판단하므로, 프로듀서가 미래 시각을 넣은 메시지가 섞이면 그 세그먼트가 오래 지워지지 않습니다.

**컴팩션의 동작.** 브로커의 log cleaner 스레드가 정리할 partition을 고릅니다. 정리된 앞부분(clean)과 아직 정리되지 않은 뒷부분(dirty)의 비율이 `min.cleanable.dirty.ratio`를 넘는 partition 중 가장 지저분한 것부터 합니다. dirty 부분의 key별 마지막 offset을 메모리 표로 만들고 앞부분을 다시 쓰면서 더 뒤에 같은 key가 있는 메시지를 버립니다. `max.compaction.lag.ms`를 주면 비율과 상관없이 그 시간이 지난 메시지가 정리 대상이 됩니다. `cleanup.policy=compact,delete`로 두 방식을 함께 쓰면 key별 최신만 남기되 보관 기간이 지난 것은 최신이어도 지웁니다.

**Schema Registry 전송 형식.** Confluent 직렬화기는 메시지 값 앞에 매직 바이트(0) 1바이트와 schema ID 4바이트를 붙이고 그 뒤에 Avro 바이너리를 둡니다. 그래서 이 형식으로 쓴 topic은 일반 JSON 컨슈머로 읽을 수 없습니다. topic 하나에 여러 이벤트 형식을 넣으려면 subject 이름 전략을 `TopicRecordNameStrategy`처럼 바꿉니다.

**claim check 이름.** Enterprise Integration Patterns에 정리된 메시징 패턴 이름입니다. 메시지에서 큰 부분을 떼어 저장소에 두고 꺼낼 수 있는 표(claim check)만 넘깁니다.

참고한 문서 (2026년 12월 확인, Apache Kafka 4.4 문서 기준)

- Topic Configs(cleanup.policy, retention.ms, retention.bytes, segment.bytes, segment.ms, delete.retention.ms, min.compaction.lag.ms, min.cleanable.dirty.ratio, max.message.bytes): https://kafka.apache.org/44/configuration/topic-configs/
- Broker Configs(num.partitions, default.replication.factor, auto.create.topics.enable, message.max.bytes): https://kafka.apache.org/44/configuration/broker-configs/
- Producer Configs(max.request.size): https://kafka.apache.org/44/configuration/producer-configs/
- Consumer Configs(auto.offset.reset): https://kafka.apache.org/44/configuration/consumer-configs/
- 기본 운영(partition 추가와 key 순서, 줄이기 불가): https://kafka.apache.org/44/operations/basic-kafka-operations/
- Kafka Design(log compaction, tombstone): https://kafka.apache.org/44/design/design/
- librdkafka 설정(partitioner 기본값과 종류): https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md
- Confluent Schema Registry 스키마 진화와 호환성(Confluent Platform 8.4 문서): https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html
- Claim Check 패턴: https://www.enterpriseintegrationpatterns.com/patterns/messaging/StoreInLibrary.html

</details>
