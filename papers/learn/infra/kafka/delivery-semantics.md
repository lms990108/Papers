---
title: 전달 보장 (delivery semantics)
sidebar_position: 4
sidebar_custom_props:
  short: 전달 보장
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import DeliverySemanticsCommitTimeline from '@site/src/components/viz/infra/kafka/DeliverySemanticsCommitTimeline';
import DeliverySemanticsDeleteOrder from '@site/src/components/viz/infra/kafka/DeliverySemanticsDeleteOrder';
import Term from '@site/src/components/Term';

전달 보장은 메시지 하나가 처리되는 횟수를 시스템이 어디까지 약속하는지를 말합니다. 한 번도 처리되지 않을 수 있는지, 두 번 처리될 수 있는지가 핵심입니다. 이름은 셋으로 나뉩니다. <Term>at-most-once</Term>(많아야 한 번)는 잃을 수는 있어도 두 번 처리하지 않고, <Term>at-least-once</Term>(적어도 한 번)는 두 번 처리할 수는 있어도 잃지 않으며, <Term>exactly-once</Term>(정확히 한 번)는 둘 다 막습니다. 사내 문서 검색 시스템에서는 `ingest-api`가 문서 변경 이벤트를 `docs.ingest` topic에 쓰고 consumer group `indexer`가 읽어 Elasticsearch(ES)에 색인합니다. 이 페이지는 그 길에서 이벤트가 빠지거나 두 번 들어가는 지점을 찾고, 어디까지를 Kafka에 맡기고 어디부터 직접 막아야 하는지 따라갑니다.

이런 상황에서 쓰입니다.

- **재시작 뒤 검색 결과에 같은 청크가 두 번 나옴**: 처리는 끝났는데 offset 커밋 전에 컨슈머가 죽었습니다.
- **분명 보낸 문서가 색인에 없음**: 커밋을 먼저 하고 처리하다 죽었거나 실패한 이벤트를 건너뛰었습니다.
- **지운 문서가 다시 검색됨**: 삭제(D) 뒤에 옛 등록(I)이 늦게 처리됐습니다.
- **"exactly-once 켜면 되지 않나요?"라는 질문에 답할 때**: Kafka 트랜잭션이 어디까지를 묶는지 알아야 합니다.
- **수신 API가 DB와 Kafka에 함께 써야 할 때**: 둘 중 하나만 성공하는 경우를 outbox 패턴으로 막습니다.

topic, partition, offset, consumer group이 처음이면 [Kafka 구조](./kafka-basics.md)를 먼저 읽습니다. offset 커밋 방법 자체는 [컨슈머와 컨슈머 그룹](./consumer.md)에서 자세히 다룹니다.

## 문제점

`indexer`는 `docs.ingest`에서 이벤트를 100개씩 가져와 처리합니다. 처리는 청크로 나누고 임베딩해서 ES에 bulk로 쓰는 일입니다. 다 처리했으면 "여기까지 읽었다"는 위치, 곧 <Term>offset 커밋</Term>을 Kafka에 남깁니다. 컨슈머가 다시 뜨면 마지막으로 커밋한 위치부터 읽습니다.

이번 묶음은 offset 1000~1099입니다. 60개를 처리한 시점(1000~1059 완료)에 파드가 OOMKilled로 죽었다고 합시다. 결과는 커밋을 처리 전에 했는지 후에 했는지에 따라 달라집니다.

<DeliverySemanticsCommitTimeline />

위 줄은 가져오자마자 1100을 커밋하고 처리를 시작한 경우입니다. 다시 뜬 컨슈머는 1100부터 읽으니 처리하지 못한 1060~1099, 40개는 영영 처리되지 않습니다. 오류도 남지 않아서 누군가 "그 문서가 검색이 안 된다"고 말하기 전까지 아무도 모릅니다.

아래 줄은 100개를 다 처리한 뒤에 커밋하는 경우입니다. 커밋 전에 죽었으니 마지막 커밋은 여전히 1000이고, 다시 뜬 컨슈머는 1000부터 읽습니다. 잃는 이벤트는 없지만 이미 처리한 1000~1059, 60개를 한 번 더 처리합니다. 청크 ID를 매번 새로 만들었다면 ES에 같은 청크가 두 벌 들어갑니다.

커밋 시점 하나로는 "잃지도 않고 두 번 하지도 않는" 길이 없습니다. 처리와 커밋이 서로 다른 시스템(ES와 Kafka)에서 따로 일어나고, 그 사이에서 죽는 순간이 반드시 있기 때문입니다. 실무에서는 잃지 않는 쪽(at-least-once)을 고르고, 두 번 처리해도 결과가 같게 만드는 것으로 문제를 풉니다.

## 세 가지 보장

| 보장 | 커밋 시점 | 죽으면 | 이 시스템에서 |
|---|---|---|---|
| at-most-once | 처리 전 | 처리 못 한 이벤트를 잃음 | 문서가 색인에서 빠짐. 쓰지 않음 |
| at-least-once | 처리 후 | 처리한 이벤트를 다시 처리 | 기본 선택. 처리를 멱등으로 만듦 |
| exactly-once | 처리 결과와 커밋을 한 번에 | 둘 다 반영되거나 둘 다 안 됨 | 결과가 Kafka topic일 때만 가능 |

Python 클라이언트(confluent-kafka)로 앞의 두 방식을 쓰면 차이는 줄 순서 하나입니다.

```python
from confluent_kafka import Consumer

consumer = Consumer({
    "bootstrap.servers": "kafka:9092",
    "group.id": "indexer",
    "enable.auto.commit": False,      # 커밋 시점을 코드가 정한다
    "auto.offset.reset": "earliest",
})
consumer.subscribe(["docs.ingest"])

# at-most-once: 커밋 먼저, 처리 나중
msg = consumer.poll(1.0)
consumer.commit(message=msg, asynchronous=False)
index_to_es(msg)

# at-least-once: 처리 먼저, 커밋 나중
msg = consumer.poll(1.0)
index_to_es(msg)
consumer.commit(message=msg, asynchronous=False)
```

`commit(message=msg)`는 그 메시지 offset에 1을 더한 값을 커밋합니다. 커밋된 offset은 "다음에 읽을 위치"라서 1059까지 처리했다면 1060이 커밋됩니다.

자동 커밋(`enable.auto.commit=true`, 기본값)은 이 순서를 코드가 아니라 타이머에 맡깁니다. 5초(`auto.commit.interval.ms` 기본값)마다 그때까지 저장된 위치를 커밋합니다. confluent-kafka는 기본 설정에서 `poll`이 메시지를 돌려주는 순간 그 위치를 저장해 두므로, 처리가 길어지면 처리가 끝나기 전에 커밋될 수 있습니다. 그러면 죽었을 때 at-most-once처럼 이벤트를 잃습니다. 처리 시간이 긴 `indexer`는 자동 커밋을 끄고 처리 뒤에 직접 커밋합니다. 자동 커밋을 유지하려면 `enable.auto.offset.store=false`로 두고 처리를 마친 메시지만 `store_offsets`로 저장하는 방법도 있습니다. 자세한 내용은 [컨슈머와 컨슈머 그룹](./consumer.md)에 있습니다.

## 중복이 생기는 지점

at-least-once를 고르면 중복은 언젠가 반드시 생깁니다. 어디서 생기는지 알아야 어디서 막을지 정할 수 있습니다. EAI에서 ES까지 가는 길에는 중복이 생기는 곳이 세 군데 있습니다.

1. **프로듀서 재시도.** `ingest-api`가 이벤트를 브로커에 보냈고 브로커는 기록까지 했는데 응답이 네트워크에서 사라졌습니다. 프로듀서는 실패로 알고 다시 보냅니다. <Term>멱등 프로듀서</Term>를 켜면 이 경우는 Kafka가 막아 줍니다. 브로커가 프로듀서마다 번호(producer ID)와 partition별 일련번호를 보고 이미 받은 묶음을 버리기 때문입니다. Java 클라이언트는 Kafka 3.0부터 `enable.idempotence=true`가 기본값이지만 Python confluent-kafka(librdkafka)는 기본값이 `false`라서 프로듀서 설정에 `"enable.idempotence": True`를 직접 넣습니다. 켜더라도 같은 프로듀서 객체가 살아 있는 동안의 재시도만 막습니다. 자세한 동작은 [프로듀서](./producer.md)에 있습니다.
2. **수신 API 재전송.** `ingest-api`가 Kafka에 쓰는 데 성공한 직후 죽어서 EAI에 200 응답을 못 줬습니다. EAI는 같은 이벤트를 다시 보내고 `ingest-api`의 새 프로세스는 이것을 새 메시지로 씁니다. topic에 같은 이벤트가 두 개 들어갑니다. 프로듀서 멱등성은 이 경우를 막지 못합니다. Kafka가 보기에는 서로 다른 두 번의 `send`이기 때문입니다.
3. **컨슈머 재시작과 리밸런스.** 앞의 그림 아래 줄입니다. 처리 후 커밋 전에 죽거나, partition이 다른 컨슈머로 넘어가는 <Term>리밸런스</Term>가 일어나면 마지막 커밋 이후의 이벤트를 새 주인이 다시 처리합니다.

1번은 Kafka가 막고 2번과 3번은 남습니다. 둘 다 결국 "같은 이벤트를 `indexer`가 두 번 처리한다"로 나타나므로, 막는 자리는 마지막 단계인 ES 쓰기 한 곳으로 모입니다.

## Kafka 트랜잭션: Kafka 안에서만 exactly-once

Kafka에도 exactly-once 기능이 있습니다. 묶는 대상은 "읽은 위치의 커밋"과 "다른 topic에 쓴 결과"입니다. 청크 나누기를 별도 단계로 떼어 `docs.ingest`를 읽고 `docs.chunks` topic에 쓰는 `chunker`가 있다고 합시다. <Term>Kafka 트랜잭션</Term>을 쓰면 `docs.chunks`에 쓴 청크들과 `docs.ingest`의 offset 커밋이 한꺼번에 반영되거나 한꺼번에 취소됩니다.

```python
from confluent_kafka import Consumer, Producer

consumer = Consumer({
    "bootstrap.servers": "kafka:9092",
    "group.id": "chunker",
    "enable.auto.commit": False,
    "isolation.level": "read_committed",   # 커밋된 트랜잭션의 메시지만 읽는다
})
producer = Producer({
    "bootstrap.servers": "kafka:9092",
    "transactional.id": "chunker-0",       # 인스턴스마다 고정된 이름
})
producer.init_transactions()
consumer.subscribe(["docs.ingest"])

while True:
    msgs = consumer.consume(num_messages=100, timeout=1.0)
    if not msgs:
        continue
    producer.begin_transaction()
    try:
        for m in msgs:
            for chunk in split(m.value()):
                producer.produce("docs.chunks", key=m.key(), value=chunk)
        # 읽은 위치 커밋을 같은 트랜잭션에 넣는다
        producer.send_offsets_to_transaction(
            consumer.position(consumer.assignment()),
            consumer.consumer_group_metadata(),
        )
        producer.commit_transaction()
    except Exception:
        producer.abort_transaction()
        # 마지막 커밋 위치로 되감고 다시 처리한다(생략)
```

설정 두 개가 짝을 이룹니다.

- **`transactional.id`**: 프로듀서에 붙이는 고정 이름입니다. 같은 이름으로 새 프로듀서가 `init_transactions()`를 부르면 Kafka는 옛 프로듀서를 밀어냅니다(fencing). 죽은 줄 알았던 옛 인스턴스가 늦게 살아나 결과를 또 쓰는 일을 막습니다. `transactional.id`를 주면 멱등성도 함께 켜집니다.
- **`isolation.level=read_committed`**: 아래 단계 컨슈머 설정입니다. `read_uncommitted`이면 취소된 트랜잭션의 메시지까지 읽어서 트랜잭션을 쓴 의미가 없어집니다. 기본값이 클라이언트마다 다릅니다. Java 컨슈머는 `read_uncommitted`, confluent-kafka는 `read_committed`라서 위 코드처럼 적어 두는 편이 안전합니다. `read_committed`이면 커밋된 것만 읽고, 아직 열려 있는 트랜잭션이 있으면 그 앞까지만 읽습니다.

`chunker`가 청크 60개를 쓴 뒤 죽으면 트랜잭션은 커밋되지 않습니다. `transaction.timeout.ms`(기본 60초) 안에 같은 `transactional.id`로 다시 뜬 프로듀서가 이를 정리하거나, 시간이 지나면 코디네이터가 취소합니다. `read_committed` 컨슈머는 그 60개를 끝내 보지 못하고 offset도 커밋되지 않았으니 새 `chunker`가 처음부터 다시 합니다. 결과 topic 기준으로는 정확히 한 번입니다.

그런데 `indexer`의 결과는 Kafka topic이 아니라 ES입니다. 트랜잭션 코디네이터가 함께 커밋할 수 있는 것은 Kafka topic에 쓴 메시지와 Kafka가 보관하는 offset뿐입니다. ES bulk 요청은 이 약속 밖에서 일어납니다. ES에 쓴 뒤 트랜잭션 커밋 전에 죽으면 Kafka 쪽은 취소되지만 ES에 들어간 청크는 그대로 남습니다. 공식 문서도 다른 저장소까지 exactly-once를 얻으려면 그 저장소의 협조가 필요하다고 적고 있습니다. 그래서 exactly-once는 Kafka에서 Kafka로 가는 구간의 성질이고 ES까지 가는 구간은 다음 절의 멱등 처리로 맞춥니다.

## ES까지는 멱등 처리로

<Term k="멱등">멱등</Term> 처리는 같은 이벤트를 몇 번 처리해도 ES의 최종 상태가 같게 만드는 것입니다. 두 가지를 정합니다.

**첫째, 청크 ID를 이벤트에서 정해지는 값으로 만듭니다.** `doc_id`와 청크 순번을 붙여 `doc-123:0`, `doc-123:1`처럼 쓰면 같은 이벤트를 다시 처리해도 같은 `_id`에 덮어씁니다. 무작위 ID나 ES 자동 ID를 쓰면 다시 처리할 때마다 청크가 늘어납니다. ID를 내용 해시로 만드는 방법과 그 비용은 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에서 다룹니다.

**둘째, 이벤트의 `version`으로 덮어쓰기 여부를 ES가 판단하게 합니다.** ES 문서에 `version_type: external`로 버전을 주면 ES는 저장된 버전보다 큰 버전만 받아들입니다. 이 페이지에서는 공통 예제의 필드에 `version`(long)을 하나 더 두어 검색으로도 버전을 볼 수 있게 합니다.

```json
POST _bulk
{"index": {"_index": "docs", "_id": "doc-123:0", "version": 7, "version_type": "external"}}
{"doc_id": "doc-123", "chunk_id": "doc-123:0", "version": 7, "category": "규정", "title": "출장비 규정", "body": "…", "updated_at": "2026-12-01T09:00:00Z", "embedding": [0.012, -0.033]}
{"index": {"_index": "docs", "_id": "doc-123:1", "version": 7, "version_type": "external"}}
{"doc_id": "doc-123", "chunk_id": "doc-123:1", "version": 7, "category": "규정", "title": "출장비 규정", "body": "…", "updated_at": "2026-12-01T09:00:00Z", "embedding": [0.021, 0.007]}
```

`embedding`은 실제로는 1024개 값입니다. 쓰기를 alias `docs`로 하려면 alias가 쓰기 인덱스 하나(`docs-v1`)를 가리키고 있어야 합니다.

작은 숫자로 따라가 봅니다. `doc-123`의 U 이벤트 `version: 7`이 들어와 청크 8개(`doc-123:0`~`doc-123:7`)를 버전 7로 썼습니다.

- **같은 이벤트를 다시 처리**: 청크마다 저장된 버전 7과 보낸 버전 7이 같습니다. ES는 이 항목을 409 `version_conflict_engine_exception`으로 거절합니다. bulk 응답에서 이 오류는 "이미 반영됨"으로 보고 성공 처리합니다. 결과는 처음과 같습니다.
- **옛 이벤트 `version: 6`이 늦게 도착**: 6은 7보다 작아서 역시 409로 거절됩니다. 새 내용이 옛 내용으로 덮이지 않습니다.
- **새 이벤트 `version: 8`**: 8은 7보다 커서 받아들여집니다. 그런데 문서가 짧아져 청크가 6개(`:0`~`:5`)가 됐다면 `doc-123:6`, `doc-123:7`은 버전 7로 남습니다. 새 청크를 쓴 뒤 같은 `doc_id`에서 `version`이 8보다 작은 청크를 지웁니다.

```json
POST docs/_delete_by_query
{"query": {"bool": {"filter": [
  {"term": {"doc_id": "doc-123"}},
  {"range": {"version": {"lt": 8}}}
]}}}
```

이렇게 하면 같은 이벤트를 몇 번 처리하든, 옛 이벤트가 늦게 오든 ES에는 가장 큰 버전의 청크만 남습니다. 남은 구멍은 삭제입니다.

## D가 I보다 먼저 처리될 때

`docs.ingest`는 key가 `doc_id`라서 같은 문서의 I, U, D는 같은 partition에 들어온 순서대로 쌓이고 그 순서대로 읽힙니다. 그래서 평소에는 D가 I를 앞지르지 않습니다. 순서가 뒤집히는 것은 이벤트가 topic을 한 바퀴 더 도는 경우입니다.

- I 처리가 임베딩 서버 오류로 실패해 `docs.ingest.dlq`로 갔고 그사이 D는 정상 처리됐습니다. 10분 뒤 DLQ를 재처리하면 I가 D 뒤에 처리됩니다.
- EAI가 응답을 못 받은 I를 재전송했는데 그사이 D가 먼저 들어갔습니다.
- partition 수를 늘려 같은 `doc_id`가 다른 partition으로 가게 됐습니다([topic 설계와 스키마](./topic-design.md)).

<DeliverySemanticsDeleteOrder />

그림은 10:00에 들어온 I `version: 8`이 임베딩 서버 오류로 DLQ에 가고, 10:02에 D `version: 9`가 처리된 뒤, 10:12에 DLQ 재처리로 I `version: 8`이 돌아오는 경우입니다. 위 줄은 D를 받으면 그 문서의 청크를 지우고 끝내는 방식입니다. I가 돌아왔을 때 ES에는 `doc-123` 청크가 하나도 없으니 비교할 버전도 없고 버전 8 청크가 새로 만들어집니다. 원본에서 지운 문서가 검색됩니다. 권한이 회수돼 지운 문서였다면 그대로 정보 유출입니다.

ES도 지운 문서의 버전을 잠시 기억하긴 합니다. 다만 같은 `_id`를 `version_type: external`로 지웠을 때만이고 기억하는 시간은 `index.gc_deletes`(기본 60초)입니다. 10분 뒤 돌아오는 DLQ 재처리에는 소용이 없습니다. `_delete_by_query`는 외부 버전을 남기지도 않습니다.

아래 줄은 문서마다 "마지막으로 본 버전과 삭제 여부"를 지우지 않고 남겨 두는 방식입니다. 작은 상태 인덱스 `docs-state`에 `doc_id`를 `_id`로 하나씩 둡니다.

```json
PUT docs-state/_doc/doc-123?version=9&version_type=external
{"doc_id": "doc-123", "version": 9, "deleted": true, "updated_at": "2026-12-02T10:00:00Z"}
```

`indexer`는 이벤트마다 먼저 `docs-state`를 봅니다. 이벤트 버전이 저장된 버전보다 크지 않으면 처리하지 않고 넘어갑니다. 크면 청크를 쓰거나 지운 뒤 `docs-state`를 새 버전으로 갱신합니다. D는 청크만 지우고 `docs-state` 문서는 `deleted: true`로 남깁니다. 이 상태 문서는 지우지 않으므로 몇 분 뒤든 며칠 뒤든 I `version: 8`은 9보다 작아 버려집니다. 문서 20만 건이면 상태 문서도 20만 개라 크기 부담은 작습니다. RDB에 같은 표를 두어도 됩니다.

이 방법은 이벤트의 `version`이 문서마다 늘어나는 값이라는 전제에 기대고 있습니다. `updated_at`을 버전으로 쓰면 같은 초에 두 번 바뀐 경우를 가르지 못하니 송신 쪽이 주는 증가 번호를 씁니다. DLQ를 재처리할 때도 ES에 바로 쓰지 말고 이벤트를 `docs.ingest`에 다시 넣으면, 같은 `doc_id`의 처리가 한 컨슈머 안에서 차례로 일어나 상태 확인과 쓰기 사이에 끼어드는 처리가 없습니다.

## outbox 패턴: DB와 Kafka에 함께 쓸 때

지금까지는 이벤트가 Kafka에 들어간 뒤의 이야기였습니다. 들어가기 전에도 틈이 있습니다. `ingest-api`가 요청마다 처리 이력(요청 식별자, 받은 시각)을 RDB에 남기고 이벤트를 Kafka에 쓴다고 합시다. 이 두 쓰기는 한 트랜잭션으로 묶이지 않습니다(이중 쓰기, dual write).

- DB 커밋 후 Kafka 쓰기 전에 죽으면: 이력에는 "받음"인데 topic에는 이벤트가 없습니다. EAI는 200을 받았으니 다시 보내지 않습니다.
- Kafka 쓰기 후 DB 커밋 전에 죽으면: 이벤트는 처리되는데 이력이 없어 같은 요청이 다시 오면 또 받아들입니다.

<Term>outbox 패턴</Term>은 Kafka에 직접 쓰지 않고 보낼 이벤트를 같은 DB의 `outbox` 표에 이력과 함께 한 트랜잭션으로 넣습니다. 그다음 별도의 중계 프로세스가 `outbox` 표를 읽어 Kafka에 씁니다.

```sql
BEGIN;
INSERT INTO ingest_history (request_id, doc_id, received_at) VALUES ('req-81f2', 'doc-123', now());
INSERT INTO outbox (id, aggregatetype, aggregateid, type, payload)
VALUES ('evt-5d1a', 'docs', 'doc-123', 'U', '{"op":"U","doc_id":"doc-123","version":8}');
COMMIT;
```

DB 트랜잭션이 둘을 함께 커밋하므로 "이력은 있는데 이벤트는 없는" 상태가 생기지 않습니다. 중계는 두 가지로 만듭니다.

- **CDC로 읽기**: Debezium이 DB 변경 로그에서 `outbox` 삽입을 읽어 Kafka로 보냅니다. Debezium의 outbox event router는 위 열 이름(`aggregatetype`, `aggregateid`, `payload` 등)을 기본으로 쓰고 `aggregateid`를 메시지 key로 삼아 같은 문서의 순서를 지킵니다. 다만 기본 topic 이름은 `outbox.event.docs`처럼 `aggregatetype` 값으로 정해지니 `docs.ingest`로 보내려면 라우팅 설정을 바꿉니다. → [Kafka Connect와 CDC](./connect-cdc.md)
- **주기적으로 조회**: 작은 작업이 몇 초마다 보내지 않은 행을 읽어 Kafka에 쓰고 보냈다고 표시합니다. 만들기 쉽지만 조회 주기만큼 늦어지고 DB에 부하가 갑니다.

중계도 보내고 표시하기 전에 죽으면 다시 보내므로 at-least-once입니다. outbox는 "잃지 않음"을 주고 "두 번 처리해도 괜찮음"은 여전히 `indexer`의 멱등 처리가 맡습니다.

## 확인 명령

컨슈머가 어디까지 커밋했는지는 consumer group 상태로 봅니다.

```text
$ kafka-consumer-groups.sh --bootstrap-server kafka:9092 --describe --group indexer
GROUP    TOPIC        PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG   CONSUMER-ID       HOST          CLIENT-ID
indexer  docs.ingest  0          1000            1100            100   indexer-7f9c-...  /10.0.3.21    indexer
indexer  docs.ingest  1          4820            4820            0     indexer-7f9c-...  /10.0.3.21    indexer
...
```

`CURRENT-OFFSET`이 마지막 커밋, `LOG-END-OFFSET`이 partition 끝, `LAG`이 그 차이입니다. 위 그림의 상황이라면 0번 partition은 재시작 뒤 1000부터 다시 읽습니다. 처리 수와 커밋 수가 함께 늘지 않고 커밋만 멈춰 있으면 처리 후 커밋 코드가 돌지 않는 것입니다.

트랜잭션을 쓰는 구간은 열린 트랜잭션을 확인합니다.

```bash
kafka-transactions.sh --bootstrap-server kafka:9092 list
kafka-transactions.sh --bootstrap-server kafka:9092 describe --transactional-id chunker-0
kafka-transactions.sh --bootstrap-server kafka:9092 find-hanging --broker-id 1
```

`read_committed` 컨슈머의 lag가 줄지 않는데 메시지가 계속 들어온다면 오래 열린 트랜잭션이 읽기를 막고 있을 수 있습니다. ES 쪽에서는 bulk 응답의 409 건수를 지표로 남겨 둡니다. 재시작 직후 409가 늘었다가 줄어드는 것은 정상입니다. 평소에도 많다면 이벤트가 중복으로 들어오고 있는 것이니 수신 쪽을 살펴봅니다.

## 흔한 실수

- **자동 커밋을 켠 채 오래 걸리는 처리를 함**: 처리 도중 커밋이 나가 죽으면 이벤트를 잃습니다. 처리 뒤 직접 커밋합니다.
- **"Kafka가 exactly-once를 지원하니 중복은 없다"고 믿음**: 트랜잭션은 Kafka topic끼리만 묶습니다. ES, DB, 외부 API에 쓰는 단계는 멱등 처리가 따로 필요합니다.
- **프로듀서 멱등성이 수신 API 재전송도 막는다고 생각함**: 막는 것은 같은 프로듀서 세션 안의 재시도뿐입니다. EAI가 다시 보낸 요청은 새 메시지입니다. 요청 식별자로 거르거나 소비 쪽 버전 비교로 막습니다.
- **청크 ID를 무작위로 만듦**: 재처리마다 청크가 늘어납니다. `doc_id`와 순번처럼 이벤트에서 정해지는 값으로 만듭니다.
- **D를 받으면 흔적 없이 지움**: 늦게 온 옛 I가 문서를 되살립니다. 삭제 표시와 마지막 버전을 남깁니다.
- **`read_committed`를 빼먹음**: 트랜잭션으로 쓴 topic을 Java 컨슈머 기본값 `read_uncommitted`로 읽으면 취소된 메시지까지 처리합니다. 다른 팀의 Java 컨슈머가 같은 topic을 읽는다면 그쪽 설정도 확인합니다.
- **`transactional.id`를 파드마다 무작위로 만듦**: 재시작한 인스턴스가 이전 인스턴스의 열린 트랜잭션을 바로 정리하지 못해 타임아웃까지 `read_committed` 컨슈머가 막힐 수 있습니다. StatefulSet 파드 이름처럼 재시작해도 같은 이름을 씁니다.

## 정리

1. at-most-once는 처리 전 커밋(잃을 수 있음), at-least-once는 처리 후 커밋(중복될 수 있음)
   - 처리와 커밋이 다른 시스템에서 일어나므로 커밋 시점만으로는 둘 다 막을 수 없음
2. 중복이 생기는 곳: 프로듀서 재시도(멱등 프로듀서가 막음), 수신 API 재전송, 컨슈머 재시작·리밸런스
3. Kafka 트랜잭션은 결과 topic 쓰기와 offset 커밋을 한 번에 반영
   - `transactional.id`로 옛 인스턴스를 밀어내고 아래 단계는 `read_committed`로 읽음
   - 결과가 ES처럼 Kafka 밖이면 이 약속에 들어가지 않음
4. ES까지는 at-least-once + 멱등 처리
   - 청크 ID는 `doc_id:순번`, `version_type: external`로 큰 버전만 반영, 409는 성공으로 봄
   - 청크 수가 줄면 옛 버전 청크를 `doc_id`와 `version`으로 지움
5. 삭제는 마지막 버전과 삭제 여부를 남겨 두고 비교. ES가 지운 문서 버전을 기억하는 시간은 `index.gc_deletes` 기본 60초뿐
6. DB와 Kafka에 함께 써야 하면 outbox 표에 한 트랜잭션으로 넣고 CDC나 조회로 중계

## 퀴즈

<Quiz items={[
  {ask: 'indexer가 offset 2000~2099를 가져와 처리 뒤 커밋하는 방식으로 돌다가 2000~2069를 ES에 쓴 시점에 죽었습니다. 다시 뜬 뒤 일어나는 일은?', opts: ['2070부터 읽어 잃는 것도 중복도 없다', '2000부터 다시 읽어 2000~2069 70개를 한 번 더 처리한다', '2100부터 읽어 2070~2099 30개를 잃는다'], ans: 1, why: '처리 뒤 커밋 방식이라 이 묶음의 커밋은 아직 나가지 않았고 마지막 커밋은 2000입니다. 다시 뜨면 2000부터 읽고, 이미 쓴 70개를 다시 처리합니다. 청크 ID와 버전 비교로 멱등하게 만들어 두면 결과는 같습니다.'},
  {ask: 'chunker가 Kafka 트랜잭션으로 docs.ingest를 읽고 docs.chunks에 씁니다. 같은 방식으로 indexer에도 트랜잭션을 걸면 ES 색인까지 exactly-once가 됩니까?', opts: ['된다. send_offsets_to_transaction이 ES 쓰기도 함께 커밋한다', '안 된다. 트랜잭션은 Kafka topic과 offset만 묶어서 ES에 쓴 청크는 취소되지 않는다', '된다. read_committed로 읽으면 ES도 커밋된 것만 받는다'], ans: 1, why: '트랜잭션 코디네이터가 함께 커밋하는 것은 Kafka에 쓴 메시지와 Kafka가 보관하는 offset뿐입니다. ES bulk는 그 밖에서 일어나므로, ES에 쓴 뒤 트랜잭션이 취소되면 청크는 남습니다. ES 구간은 멱등 처리로 맞춥니다.'},
  {ask: 'doc-55의 D(version 12)를 처리해 청크를 모두 지웠습니다. 20분 뒤 DLQ에서 I(version 11)가 재처리됩니다. 문서가 되살아나지 않게 하는 방법으로 맞는 것은?', opts: ['청크를 지울 때 version_type external을 썼으니 ES가 막아 준다', 'docs-state에 doc-55의 version 12와 deleted 표시를 남겨 두고 이벤트마다 비교한다', 'DLQ 재처리를 ES에 직접 쓰게 하면 순서가 지켜진다'], ans: 1, why: 'ES가 지운 문서의 버전을 기억하는 시간은 index.gc_deletes 기본 60초라 20분 뒤에는 소용이 없습니다. 지우지 않는 상태 기록에 마지막 버전과 삭제 여부를 남기고, 11은 12보다 작으니 버립니다.'},
]} />

<details>
<summary>더 깊이: 멱등 프로듀서의 번호, 트랜잭션의 마커와 LSO, KIP-890, Kafka Streams, 참고한 문서</summary>

**멱등 프로듀서의 번호.** 브로커는 프로듀서마다 producer ID(PID)와 epoch를 주고, 프로듀서는 partition마다 묶음에 0부터 늘어나는 일련번호를 붙입니다. 브로커는 partition마다 최근 묶음 5개의 번호를 기억해서 이미 받은 번호면 버리고 번호가 건너뛰면 `OutOfOrderSequenceException`을 냅니다. 그래서 `max.in.flight.requests.per.connection`이 5 이하일 때 멱등성과 순서가 함께 지켜집니다. 프로듀서를 새로 만들면 PID가 바뀌므로 이전 프로듀서가 보낸 것과의 중복은 가리지 못합니다.

**트랜잭션의 마커와 LSO.** 트랜잭션 메시지는 커밋 전에도 partition 로그에 바로 쓰입니다. 커밋하면 코디네이터가 관련 partition마다 COMMIT 마커를, 취소하면 ABORT 마커를 씁니다. `read_committed` 컨슈머는 아직 마커가 없는 트랜잭션 중 가장 앞선 것의 시작 위치, 곧 LSO(last stable offset)까지만 받습니다. 그래서 트랜잭션 하나가 오래 열려 있으면 그 뒤에 쓰인 일반 메시지까지 읽히지 않습니다. 취소된 메시지는 컨슈머가 받은 뒤 걸러 내므로 네트워크로는 오갑니다.

**KIP-890.** Kafka 4.0에서 트랜잭션 프로토콜이 바뀌었습니다(Transactions Server-Side Defense). 트랜잭션마다 epoch를 올려 이미 끝난 트랜잭션에 늦게 도착한 쓰기가 다음 트랜잭션에 섞여 들어가는 "매달린 트랜잭션"을 서버 쪽에서 막습니다. 4.0으로 업그레이드를 마무리(finalize)하면 켜집니다.

**`transactional.id`와 좀비 차단.** Kafka 2.5(KIP-447) 이전에는 입력 partition마다 `transactional.id`를 하나씩 정해야 좀비 인스턴스를 막을 수 있었습니다. 지금은 `send_offsets_to_transaction`에 consumer group 메타데이터를 함께 넘기므로 group의 세대(generation)로도 옛 인스턴스를 가립니다. 그래도 인스턴스마다 고정된 `transactional.id`를 쓰면 재시작한 인스턴스가 이전의 열린 트랜잭션을 바로 정리해 `read_committed` 컨슈머가 `transaction.timeout.ms`만큼 기다리지 않습니다.

**Kafka Streams.** Kafka Streams는 `processing.guarantee=exactly_once_v2`로 위 consume-transform-produce 흐름을 대신 처리해 줍니다. 상태 저장소의 변경 로그도 topic이라 같은 트랜잭션에 들어갑니다. 결과를 외부 시스템에 쓰는 것은 마찬가지로 이 보장 밖입니다.

**offset을 결과와 같은 곳에 저장하기.** 결과 저장소가 트랜잭션을 지원하는 RDB라면 처리 결과와 "partition별 다음 offset"을 같은 DB 트랜잭션에 쓰고 시작할 때 Kafka 커밋 대신 DB에 저장된 offset으로 `seek`하는 방법으로 exactly-once를 얻을 수 있습니다. ES는 여러 문서를 묶는 트랜잭션이 없어 이 방법을 쓰기 어렵고, 그래서 버전 비교를 씁니다.

참고한 문서 (2026년 12월 확인, Apache Kafka 4.4 문서 기준)

- Kafka Design(메시지 전달 보장, 멱등 프로듀서, 트랜잭션): https://kafka.apache.org/44/design/design/
- Producer Configs(acks, enable.idempotence, transactional.id, transaction.timeout.ms 기본값): https://kafka.apache.org/44/configuration/producer-configs/
- Consumer Configs(isolation.level, enable.auto.commit, auto.commit.interval.ms): https://kafka.apache.org/44/configuration/consumer-configs/
- librdkafka 설정(enable.idempotence, isolation.level, enable.auto.offset.store 기본값): https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md
- Kafka 4.0.0 릴리스 공지(KIP-890): https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/
- Kafka 4.1 업그레이드 노트: https://kafka.apache.org/41/getting-started/upgrade/
- Elasticsearch Delete API(version_type external, 삭제 문서 버전 보관): https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-delete
- Elasticsearch index settings(index.gc_deletes 기본 60s): https://www.elastic.co/docs/reference/elasticsearch/index-settings/index-modules
- Debezium Outbox Event Router(3.x 문서): https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html

</details>
