---
title: 카프카 커넥트와 CDC (Kafka Connect, CDC)
sidebar_position: 7
sidebar_custom_props:
  short: Kafka Connect·CDC
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ConnectCdcPollMiss from '@site/src/components/viz/infra/kafka/ConnectCdcPollMiss';
import ConnectCdcFlow from '@site/src/components/viz/infra/kafka/ConnectCdcFlow';
import Term from '@site/src/components/Term';

<Term>Kafka Connect</Term>는 Kafka와 바깥 시스템(DB, 검색 엔진, 파일 저장소) 사이에서 데이터를 옮기는 일을 코드 대신 설정으로 하게 해 주는 실행 틀입니다. <Term>CDC</Term>(change data capture)는 DB 테이블에서 일어난 INSERT·UPDATE·DELETE를 하나하나 이벤트로 뽑아내는 방법이고 Kafka 쪽에서는 Connect 위에서 도는 <Term>Debezium</Term>이 사실상 표준입니다. 지금까지의 예제는 외부 시스템(EAI)이 `ingest-api`를 호출해 문서 변경을 밀어 넣는(push) 구조였습니다. 이 페이지는 원천이 API 호출이 아니라 DB 테이블일 때 같은 `indexer` 파이프라인에 데이터를 넣는 방법을 따라갑니다.

이런 상황에서 쓰입니다.

- **원천이 DB 테이블뿐일 때**: 사내 게시판이 변경을 알려 주는 API 없이 PostgreSQL 테이블만 열어 줍니다.
- **삭제가 검색에 남을 때**: 주기 조회로 가져오는데 지워진 글이 몇 주째 검색됩니다.
- **반영이 늦을 때**: 5분마다 조회하니 방금 고친 규정이 5분 넘게 옛 내용으로 답변됩니다.
- **Kafka → ES를 코드 없이 잇고 싶을 때**: Elasticsearch sink 커넥터로 충분한지, `indexer`를 계속 직접 짜야 하는지 정해야 합니다.

## 한계

원천이 DB일 때 먼저 떠오르는 방법은 주기 조회(pull)입니다. 게시판 DB의 뷰 테이블 `board_posts_v`를 5분마다 `updated_at`으로 잘라 읽고, 마지막으로 읽은 시각(watermark)을 저장해 다음 조회의 시작점으로 씁니다.

```sql
SELECT id, category, title, body, updated_at
  FROM board_posts_v
 WHERE updated_at > :watermark          -- 지난번에 본 가장 큰 updated_at
 ORDER BY updated_at;
```

10:00에 조회한 뒤 10:05 조회 전까지 테이블에서 이런 일이 있었다고 합시다.

<ConnectCdcPollMiss />

10:05 조회는 `id 3`과 `id 7`만 돌려줍니다. 결과에서 세 가지가 빠집니다.

1. **삭제가 보이지 않습니다.** 10:03에 지워진 `id 5`는 행이 사라졌으니 어떤 `WHERE`로도 돌아오지 않습니다. ES에 있는 `id 5`의 청크는 누가 따로 지우기 전까지 계속 검색됩니다. 권한이 회수돼 지운 글이라면 정보 유출입니다.
2. **늦게 커밋된 행을 놓칩니다.** `id 9`는 10:03:50에 수정이 시작돼 `updated_at`이 10:03:50으로 찍혔지만 트랜잭션이 10:05:03에야 커밋됐습니다. 10:05 조회 때는 아직 보이지 않았고 이번 조회에서 본 가장 큰 값이 `id 7`의 10:04:20이라 watermark가 10:04:20이 됩니다. 다음 조회 조건 `updated_at > 10:04:20`에 10:03:50은 걸리지 않습니다. 이 수정은 영영 반영되지 않습니다.
3. **중간 상태가 합쳐지고 늦습니다.** `id 7`은 INSERT 뒤 UPDATE가 있었지만 조회는 마지막 상태 하나만 봅니다. 색인에는 대개 문제없지만 반영은 최대 5분(조회 주기)에 조회 시간만큼 늦습니다.

삭제 문제는 DB 쪽에 삭제 표시 열(`deleted_yn`)을 두고 실제로는 지우지 않게 하면 주기 조회로도 풀립니다. 매일 밤 원천의 id 20만 개와 ES의 `doc_id` 목록을 비교해 남은 것을 지우는 대사 작업으로 메울 수도 있습니다. 둘 다 DB 쪽 협조나 하루 늦은 반영을 대가로 치릅니다. CDC는 DB가 이미 쓰고 있는 변경 로그를 읽으므로 세 문제가 한 번에 사라집니다. 그림 아래 줄처럼 커밋된 순서대로 `c 7, u 3, d 5, u 7, u 9`가 하나씩 나옵니다.

## Kafka Connect의 구성

Connect는 JVM 프로세스인 <Term k="Connect worker">worker</Term> 여러 개가 한 그룹을 이뤄 도는 클러스터입니다. 사람이 REST API로 "이 클래스로 이 DB를 읽어 Kafka에 써라"라는 설정을 올리면 그것이 커넥터가 되고 worker들이 커넥터의 일을 <Term k="Connect task">task</Term>로 나눠 맡습니다.

| 이름 | 무엇인가 | 이 예제에서 |
|---|---|---|
| worker | 커넥터를 실행하는 JVM 프로세스. 같은 `group.id`를 쓰는 worker끼리 일을 나눔 | Connect 파드 2개 |
| connector | 설정 한 벌과 플러그인 클래스. 일을 task로 쪼개는 방법을 앎 | `board-cdc` (Debezium PostgreSQL) |
| task | 실제로 데이터를 옮기는 단위. worker에 흩어져 실행됨 | `board-cdc-0` 하나 |
| converter | Kafka에 쓸 바이트 형식(JSON, Avro 등)과 Connect 내부 레코드 사이를 바꿈 | JSON |
| transform | 레코드 하나를 가볍게 고치는 단계(SMT, 뒤에서 다룸) | Debezium 이벤트 펼치기 |

커넥터는 방향에 따라 둘로 나뉩니다. <Term>source connector</Term>는 바깥 시스템을 읽어 Kafka topic에 쓰고 <Term>sink connector</Term>는 topic을 읽어 바깥 시스템에 씁니다. 레코드 하나가 지나는 길은 이렇습니다.

- source: 바깥 시스템 → task가 레코드 생성 → transform → converter → Kafka topic
- sink: Kafka topic → converter → transform → task가 바깥 시스템에 씀

worker 여러 대로 띄우는 distributed 모드에서는 상태를 Kafka의 내부 topic 세 개에 둡니다. 커넥터 설정은 `connect-configs`, 어디까지 읽었는지(offset)는 `connect-offsets`, 실행 상태는 `connect-status`에 있습니다. worker 파드가 죽어도 다른 worker가 같은 topic을 읽고 task를 이어받으므로, worker 자체에는 지켜야 할 데이터가 없습니다.

<ConnectCdcFlow />

그림은 이 페이지가 만들 구조입니다. 게시판 DB의 변경은 Debezium task가 topic `board.public.board_posts`에 쓰고 EAI가 보내는 변경은 지금처럼 `ingest-api`가 `docs.ingest`에 씁니다. `indexer`는 두 topic을 함께 구독해 청킹·임베딩·bulk 색인을 그대로 합니다. 데이터가 들어오는 입구만 하나 늘고 뒤쪽은 바뀌지 않습니다.

커넥터는 REST API로 만들고 상태를 봅니다. 쿠버네티스에서는 Strimzi의 `KafkaConnector` 리소스로 같은 일을 합니다([쿠버네티스에서 운영하기](./strimzi.md)).

```bash
# 커넥터 만들기 (설정은 다음 절의 JSON)
curl -s -X POST -H 'Content-Type: application/json' \
  --data @board-cdc.json http://connect:8083/connectors

# 커넥터와 task 상태
curl -s http://connect:8083/connectors/board-cdc/status
# {"name":"board-cdc","connector":{"state":"RUNNING","worker_id":"10.0.3.21:8083"},
#  "tasks":[{"id":0,"state":"RUNNING","worker_id":"10.0.3.22:8083"}],"type":"source"}
```

task 상태가 `FAILED`면 응답의 `trace`에 예외가 들어 있습니다. 커넥터가 `RUNNING`이어도 task가 `FAILED`일 수 있으니 둘 다 봅니다.

## Debezium: DB 변경 로그를 이벤트로

DB는 데이터를 바꾸기 전에 변경 내용을 로그에 먼저 씁니다. 장애가 나도 복구하고 복제본에 변경을 보내기 위해서입니다. MySQL은 이 로그를 <Term>binlog</Term>, PostgreSQL은 <Term>WAL</Term>(write-ahead log)이라고 부릅니다. Debezium은 복제본처럼 DB에 붙어 이 로그를 받아 읽고 커밋된 변경을 한 건씩 Kafka 레코드로 바꿉니다. 테이블을 조회하지 않으므로 지운 행도, 늦게 커밋된 행도 커밋 순서대로 빠짐없이 나옵니다.

PostgreSQL에서는 논리 디코딩(logical decoding)으로 WAL을 읽습니다. 준비할 것은 세 가지입니다.

- DB 설정 `wal_level = logical` (바꾸면 DB 재시작이 필요합니다)
- 복제 권한(`REPLICATION`)과 대상 테이블 `SELECT` 권한이 있는 계정
- Debezium이 어디까지 읽었는지 DB에 남기는 <Term>replication slot</Term>. 권한이 있으면 커넥터가 처음 뜰 때 만듭니다

뷰는 CDC로 읽을 수 없습니다. WAL에는 테이블의 변경만 기록되기 때문입니다. 원천 DB 쪽이 보안상 뷰 조회 권한만 주는 환경이라면 CDC를 쓸 수 없고 앞 절의 삭제 표시 열이나 대사 작업으로 돌아가야 합니다. CDC를 쓸지는 기술보다 DB 담당자가 복제 권한과 `wal_level` 변경을 허락하느냐로 정해지는 경우가 많습니다.

커넥터 설정입니다(Debezium 3.8, 2026년 12월 기준 최신 안정판).

```json
{
  "name": "board-cdc",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "board-db.internal",
    "database.port": "5432",
    "database.user": "debezium",
    "database.password": "${secrets:rag/board-db-auth:password}",
    "database.dbname": "board",
    "topic.prefix": "board",
    "table.include.list": "public.board_posts",
    "plugin.name": "pgoutput",
    "slot.name": "debezium_board",
    "snapshot.mode": "initial",
    "heartbeat.interval.ms": "60000"
  }
}
```

- `topic.prefix`: topic 이름은 `접두어.스키마.테이블`이 되어 `board.public.board_posts`입니다.
- `plugin.name`: 기본값은 `decoderbufs`라서 DB에 그 플러그인이 없으면 시작하지 못합니다. PostgreSQL 10부터 들어 있는 `pgoutput`을 명시합니다. 클라우드 매니지드 PostgreSQL은 대개 `pgoutput`만 됩니다.
- `snapshot.mode: initial`: 처음 뜰 때 테이블 전체를 한 번 읽어 이벤트로 내보낸 뒤 WAL을 따라가기 시작합니다.
- 비밀번호는 Strimzi의 Kubernetes Secret 설정 공급자로 Secret `board-db-auth`에서 읽습니다. 설정 JSON에 비밀번호를 적지 않습니다.
- `heartbeat.interval.ms`: 대상 테이블에 변경이 드물어도 주기적으로 읽은 위치를 DB에 알려 줍니다. 뒤의 흔한 실수에서 이유를 봅니다.

### 이벤트의 모양

`id 3`의 제목을 고친 UPDATE는 이런 레코드가 됩니다. key는 기본 키, value에는 바뀌기 전후의 행과 출처 정보가 들어 있습니다(JSON converter에서 `schema` 부분을 뺀 모습).

```json
// key
{"id": 3}
// value
{
  "before": {"id": 3, "category": null, "title": null, "body": null, "updated_at": null},
  "after":  {"id": 3, "category": "공지", "title": "출장비 규정 개정", "body": "…", "updated_at": 1797642150000000},
  "source": {"connector": "postgresql", "db": "board", "schema": "public", "table": "board_posts",
             "lsn": 24023128, "txId": 5521, "ts_ms": 1797642150120},
  "op": "u",
  "ts_ms": 1797642150311
}
```

`op`는 `c`(insert), `u`(update), `d`(delete), `r`(처음 스냅샷에서 읽은 행) 중 하나입니다. TRUNCATE는 `t`로 나올 수 있지만 기본 설정(`skipped.operations=t`)이 건너뜁니다. `source.lsn`은 WAL 안의 위치라 커밋 순서대로 커집니다.

`before`가 `id`만 빼고 비어 있는 것은 PostgreSQL의 REPLICA IDENTITY가 기본값(`DEFAULT`)이라 WAL에 기본 키만 남기 때문입니다. DELETE도 마찬가지여서 `before`에 `id`만 있습니다. 지운 행의 `category`가 필요하면 `ALTER TABLE board_posts REPLICA IDENTITY FULL;`로 바꿉니다. 행 전체가 WAL에 남는 만큼 WAL이 커집니다.

DELETE 이벤트 뒤에는 같은 key에 value가 `null`인 레코드가 하나 더 옵니다. 이것을 Kafka의 tombstone이라고 합니다. compaction을 켠 topic에서 그 key의 옛 레코드를 모두 지우라는 표시입니다(`tombstones.on.delete` 기본 `true`, compaction은 [토픽 설계와 스키마](./topic-design.md)). 소비하는 쪽은 value가 `null`인 레코드를 받아도 죽지 않게 짜야 합니다.

### indexer 입력으로 맞추기

`indexer`는 `{op: I|U|D, doc_id, version, category, title, body, updated_at}` 꼴의 이벤트를 받습니다. Debezium 이벤트를 이 꼴로 바꾸는 함수를 하나 두면 청킹 이후는 손대지 않아도 됩니다.

```python
OP = {"c": "I", "r": "I", "u": "U", "d": "D"}

def from_debezium(key: dict, value: dict | None) -> dict | None:
    if value is None:                      # DELETE 뒤의 tombstone: 이미 d 이벤트로 처리함
        return None
    row = value["after"] or value["before"]
    return {
        "op": OP[value["op"]],
        "doc_id": f"board-{row['id']}",    # EAI 문서와 겹치지 않게 접두어
        "version": value["source"]["lsn"], # 커밋 순서대로 커지는 값
        "category": row.get("category"),
        "title": row.get("title"),
        "body": row.get("body"),
        "updated_at": value["source"]["ts_ms"],
    }
```

`version`에 LSN을 쓰면 같은 문서의 늦게 온 옛 이벤트를 ES가 걸러 낼 수 있습니다. 버전 비교로 덮어쓰기를 막는 방법은 [전달 보장](./delivery-semantics.md)에 있습니다.

처음 스냅샷은 한꺼번에 들어옵니다. 게시글 20만 건이면 `r` 이벤트 20만 개가 topic에 쌓이고, 글 하나가 청크 5개라면 청크 100만 개를 임베딩해야 합니다. `indexer`가 초당 청크 200개를 임베딩한다면(설명용 값) 100만 ÷ 200 = 5,000초, 약 1시간 23분 동안 lag이 쌓였다가 줄어듭니다. 그동안 EAI 쪽 `docs.ingest` 이벤트도 같은 `indexer`가 처리하니 반영이 함께 늦어집니다. 스냅샷은 사람이 적은 시간에 시작하거나, 스냅샷 동안만 `indexer` 파드를 늘립니다(partition 수가 늘릴 수 있는 상한입니다).

## SMT: 레코드 하나를 가볍게 고치기

<Term>SMT</Term>(single message transform)는 커넥터 설정에 적는 레코드 변환 단계입니다. Kafka에 기본으로 들어 있는 것만 해도 필드 이름 바꾸기(`ReplaceField`), 값의 일부를 key로 올리기(`ValueToKey`), topic 이름 바꾸기(`RegexRouter`), 조건에 맞는 레코드 버리기(`Filter`와 predicate) 등이 있습니다. Debezium은 `before`/`after` 구조를 펼쳐 `after`만 남기는 `ExtractNewRecordState`를 줍니다.

```json
"transforms": "unwrap,route",
"transforms.unwrap.type": "io.debezium.transforms.ExtractNewRecordState",
"transforms.unwrap.add.fields": "op,lsn",
"transforms.unwrap.delete.tombstone.handling.mode": "rewrite",
"transforms.route.type": "org.apache.kafka.connect.transforms.RegexRouter",
"transforms.route.regex": "board\\.public\\.(.*)",
"transforms.route.replacement": "cdc.board.$1"
```

`unwrap`을 거치면 value가 `{"id": 3, "category": "공지", …, "__op": "u", "__lsn": 24023128}`처럼 납작해집니다. `rewrite`로 두면 DELETE는 지운 행의 값에 `"__deleted": "true"`가 붙은 레코드로 남습니다. `route`는 topic 이름을 `cdc.board.board_posts`로 바꿉니다.

SMT에는 분명한 경계가 있습니다. 레코드 하나를 받아 레코드 하나를 돌려주거나 버리는 것(`null` 반환)만 할 수 있습니다. 글 하나를 청크 다섯 개로 나누는 청킹은 레코드가 늘어나는 일이라 SMT로 할 수 없습니다. 임베딩 API 호출처럼 바깥을 부르는 일도 레코드마다 동기로 돌아 처리량을 떨어뜨리고 실패했을 때 재시도·DLQ를 정교하게 다루기 어렵습니다. SMT에는 필드 이름이나 형식을 맞추는 정도만 맡깁니다.

## Elasticsearch sink 커넥터

Kafka에서 ES로 가는 쪽은 Confluent의 Elasticsearch Service Sink 커넥터가 가장 널리 쓰입니다. 2026년 12월 기준 확인한 내용입니다.

- **라이선스**: Confluent Community License입니다. 소스가 공개돼 있고 사내에서 쓰고 고치는 데는 제약이 없지만 이것으로 Confluent와 경쟁하는 SaaS를 제공하는 것은 금지되며 OSI 승인 오픈소스는 아닙니다. 라이선스가 바뀌기 전에 갈라진 Aiven의 포크는 Apache 2.0입니다.
- **버전**: 커넥터 16.x(최신 태그 16.0.1)는 ES 8.x와 9.x를 지원하고 8.19 이상을 권장합니다. ES 7.x에는 15.x를 써야 합니다.

```json
{
  "name": "chunks-es-sink",
  "config": {
    "connector.class": "io.confluent.connect.elasticsearch.ElasticsearchSinkConnector",
    "topics": "docs.chunks",
    "connection.url": "https://es-http.rag.svc:9200",
    "key.ignore": "false",
    "schema.ignore": "true",
    "behavior.on.null.values": "DELETE",
    "tasks.max": "3",
    "errors.tolerance": "all",
    "errors.deadletterqueue.topic.name": "docs.chunks.dlq",
    "errors.deadletterqueue.context.headers.enable": "true"
  }
}
```

- `key.ignore=false`: 레코드 key가 ES 문서 `_id`가 됩니다. `true`로 두면 `_id`가 `topic+partition+offset`이 되어 같은 청크를 다시 보낼 때마다 문서가 새로 생깁니다.
- `behavior.on.null.values`: 기본값 `FAIL`이라 tombstone 하나에 task가 멈춥니다. `DELETE`로 두면 key에 해당하는 문서를 지웁니다.
- 한 레코드가 ES 문서 하나가 됩니다. 이 커넥터는 청킹도 임베딩도 하지 않습니다.

마지막 점이 이 시스템에서 걸립니다. ES의 문서는 글이 아니라 임베딩이 붙은 청크입니다. sink 커넥터를 쓰려면 앞 단계가 청크마다 임베딩을 붙여 `docs.chunks` topic에 써 줘야 합니다. 삭제도 문제입니다. 글 `board-3`이 청크 7개였다가 수정 후 5개가 되면 새 청크 5개는 덮어써지지만 `board-3:5`, `board-3:6`은 누군가 지우라는 레코드를 보내 줘야 지워집니다. 커넥터는 key 하나씩만 지울 수 있어 "`doc_id`가 `board-3`인 청크를 모두 지운다"는 일을 못 합니다. 결국 청크를 만드는 쪽이 지울 key 목록까지 계산해 tombstone을 보내야 하고 그 일을 하는 코드는 이미 `indexer`에 있습니다.

ES 안에서 임베딩까지 하는 방법(`semantic_text` 필드나 inference ingest pipeline)을 쓰면 sink 커넥터가 본문만 넘겨도 됩니다. 대신 청킹 방식과 모델 호출을 ES가 정하게 됩니다. ES 쪽 이야기는 [색인 운영](../elasticsearch/indexing-ops.md)에 있습니다.

## errors.tolerance와 DLQ

Connect는 기본으로 오류 하나에 바로 멈춥니다(fail fast). 기본값을 풀어 쓰면 이렇습니다.

```properties
errors.retry.timeout = 0                # 재시도하지 않음
errors.log.enable = false               # 오류를 로그에 남기지 않음
errors.deadletterqueue.topic.name =     # DLQ 없음
errors.tolerance = none                 # 첫 오류에서 task FAILED
```

`errors.tolerance=all`로 바꾸면 변환에 실패한 레코드를 건너뛰고 계속합니다. sink 커넥터에서는 `errors.deadletterqueue.topic.name`을 주면 건너뛴 레코드를 그 topic에 보냅니다. `errors.deadletterqueue.context.headers.enable=true`면 원래 topic, partition, offset, 예외 이름이 `__connect.errors.`로 시작하는 header에 붙어 나중에 원인을 찾을 수 있습니다. 이 DLQ는 converter, transform, sink 커넥터 쪽 오류에만 쓰입니다. source 커넥터에는 DLQ가 없고 `all`이면 로그만 남기고 버립니다.

둘 중 무엇을 고를지는 숫자로 생각해 봅니다. 하루 이벤트 5만 건 중 0.1%인 50건이 형식이 깨졌다고 합시다.

- `none`: 첫 깨진 레코드에서 task가 멈춥니다. 밤 10시에 멈춰 아침 6시에 사람이 볼 때까지 8시간이면, 시간당 약 2,083건(5만 ÷ 24)이 흘러 1만 6천 건 넘게 밀립니다. 깨진 레코드 하나 때문에 정상 레코드 전부가 늦습니다.
- `all` + DLQ: 50건은 DLQ로 가고 나머지는 제때 반영됩니다. 대신 DLQ를 아무도 보지 않으면 50건은 조용히 사라진 것과 같습니다. DLQ 건수에 경보를 겁니다([모니터링과 장애 대응](./kafka-troubleshooting.md)).

`errors.tolerance=all`만 켜고 DLQ topic을 주지 않으면 실패한 레코드가 로그 한 줄도 없이 버려집니다(`errors.log.enable` 기본값이 `false`). 셋을 함께 켭니다.

## 커넥터 offset

커넥터도 어디까지 처리했는지 기억합니다. 저장하는 곳은 방향마다 다릅니다.

- **source**: worker의 `connect-offsets` topic에 커넥터 이름별로 저장합니다. Debezium은 마지막으로 처리한 LSN을 여기에 둡니다. 다시 뜨면 이 LSN부터 WAL을 읽습니다.
- **sink**: 보통 컨슈머처럼 consumer group에 커밋합니다. 그룹 이름은 `connect-<커넥터 이름>`이라 `chunks-es-sink`의 진행 상황은 `kafka-consumer-groups.sh --describe --group connect-chunks-es-sink`로 봅니다.

Kafka 3.6부터 REST API로 offset을 보고 바꿀 수 있습니다(KIP-875). 바꾸려면 커넥터를 먼저 멈춰야 합니다.

```bash
curl -s http://connect:8083/connectors/chunks-es-sink/offsets          # 현재 offset
curl -s -X PUT http://connect:8083/connectors/chunks-es-sink/stop       # STOPPED로
curl -s -X PATCH -H 'Content-Type: application/json' \
  http://connect:8083/connectors/chunks-es-sink/offsets --data '{
  "offsets": [{"partition": {"kafka_topic": "docs.chunks", "kafka_partition": 2},
               "offset": {"kafka_offset": 1200}}]}'
curl -s -X PUT http://connect:8083/connectors/chunks-es-sink/resume
```

`DELETE /connectors/<이름>/offsets`는 offset을 모두 지웁니다. source 커넥터의 offset 모양은 커넥터마다 다르니 먼저 `GET`으로 모양을 보고 고칩니다.

커넥터를 지웠다가 같은 이름으로 다시 만들어도 `connect-offsets`의 기록은 남아 있습니다. "처음부터 다시 읽게 하려고" 지우고 다시 만든 Debezium 커넥터가 스냅샷 없이 지난 LSN부터 이어 가는 이유입니다. 처음부터 다시 하려면 offset을 지우거나 이름을 바꿉니다.

## 직접 컨슈머냐 Connect냐

| 기준 | Connect 커넥터 | 직접 짠 컨슈머 |
|---|---|---|
| 레코드 대 결과 | 1:1 (레코드 하나 → 행이나 문서 하나) | 1:N도 자유 (글 하나 → 청크 다섯) |
| 변환 | SMT로 필드 정리 정도 | 청킹, 임베딩, 외부 API 호출 |
| 삭제 | key 단위 | `doc_id` 단위 일괄 삭제 등 원하는 대로 |
| 실패 처리 | `errors.*` 설정 몇 개 | 재시도 가능한 오류와 아닌 오류를 나눠 처리 |
| 언어 | JVM 플러그인 | Python 등 팀이 쓰는 언어 |
| 운영 | 설정만 관리, worker는 공용 | 배포·모니터링을 팀이 맡음 |

표준 시스템 사이를 1:1로 옮긴다면(DB → Kafka, Kafka → S3, 가공이 끝난 레코드 → ES) Connect가 낫습니다. 이미 검증된 커넥터를 설정만으로 쓰고, offset·재시작·task 분산을 Connect가 맡습니다. 임베딩처럼 무거운 변환이 끼거나 레코드 하나가 여러 결과로 갈라지면 직접 짠 컨슈머가 낫습니다. 하루 이벤트 5만 건에 청크 다섯이면 임베딩 25만 번인데, 모델 서버의 배치 크기, 429 응답 뒤 대기, GPU 서버 장애 때의 DLQ 정책을 Python으로 직접 다루는 편이 SMT나 커스텀 JVM 커넥터보다 쉽습니다.

이 시스템은 둘을 섞습니다. DB에서 Kafka까지는 Debezium(Connect), Kafka에서 ES까지는 `indexer`(직접 짠 컨슈머)입니다.

## 흔한 실수

- **커넥터를 지운 뒤 replication slot을 남겨 둠**: 슬롯은 DB에 남아 Debezium이 읽어 가기를 기다리며 WAL을 붙잡습니다. 커넥터가 없으니 WAL이 끝없이 쌓여 원천 DB의 디스크가 찹니다. 커넥터를 영구히 내릴 때는 `SELECT pg_drop_replication_slot('debezium_board');`까지 합니다. 커넥터가 오래 멈춰 있을 때도 같은 일이 생깁니다.
- **heartbeat 없이 조용한 테이블을 구독**: 같은 DB의 다른 테이블은 바쁘고 `board_posts`만 조용하면, Debezium이 Kafka에 쓸 이벤트가 없어 읽은 위치를 DB에 알리지 못합니다. WAL이 계속 남습니다. `heartbeat.interval.ms`를 켭니다.
- **`plugin.name`을 비워 둠**: 기본값 `decoderbufs`가 없는 DB에서 커넥터가 시작하지 못합니다.
- **ES sink의 tombstone 처리**: `behavior.on.null.values` 기본값 `FAIL` 때문에 첫 삭제에서 task가 멈춥니다.
- **`errors.tolerance=all`만 켬**: DLQ와 로그 없이 실패 레코드가 사라집니다.
- **뷰에 CDC를 걸려고 함**: WAL에는 테이블 변경만 있습니다. 뷰가 가리키는 원본 테이블을 읽을 권한이 필요합니다.

확인할 때 쓰는 명령입니다.

```bash
# 커넥터·task 상태와 오류 trace
curl -s http://connect:8083/connectors?expand=status | jq

# sink 커넥터가 얼마나 밀렸는지
kafka-consumer-groups.sh --bootstrap-server kafka:9092 \
  --describe --group connect-chunks-es-sink
```

```sql
-- 원천 DB에서: 슬롯이 붙잡고 있는 WAL 크기
SELECT slot_name, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)) AS retained
  FROM pg_replication_slots;
```

`active`가 `f`인데 `retained`가 계속 커지면 커넥터가 멈춘 채 슬롯만 남은 상태입니다.

## 정리

1. 주기 조회(pull)는 삭제를 보지 못하고 늦게 커밋된 행을 놓치며 조회 주기만큼 늦음
   - 삭제 표시 열이나 매일 대사로 메울 수 있지만 DB 쪽 협조나 하루 지연이 따름
2. Kafka Connect: worker가 커넥터의 일을 task로 나눠 실행. source는 바깥 → Kafka, sink는 Kafka → 바깥
   - 설정·offset·상태는 `connect-configs`, `connect-offsets`, `connect-status` topic에 있음
3. Debezium은 binlog·WAL을 읽어 커밋 순서대로 `before`/`after`/`op` 이벤트를 냄
   - PostgreSQL은 `wal_level=logical`, 복제 권한, replication slot, `plugin.name=pgoutput`
   - 뷰는 CDC 불가. REPLICA IDENTITY 기본값이면 DELETE의 `before`에 기본 키만 있음
4. SMT는 레코드 1개 → 1개(또는 버림)만 가능. 청킹·임베딩은 SMT로 하지 않음
5. ES sink 커넥터는 Confluent Community License, 16.x가 ES 8·9 지원. 레코드 1개 = 문서 1개라 청크 단위 삭제는 앞 단계가 맡아야 함
6. `errors.tolerance=all`은 DLQ topic, 로그와 함께 켜고 DLQ 건수에 경보를 둠. DLQ는 sink에만 있음
7. source offset은 `connect-offsets`, sink offset은 `connect-<이름>` 그룹. 같은 이름으로 다시 만들면 offset이 이어짐
8. 1:1로 옮기면 Connect, 무거운 변환이나 1:N이면 직접 짠 컨슈머

## 퀴즈

<Quiz items={[
  {ask: '게시판 DB를 5분마다 updated_at > watermark로 조회하고, watermark는 이번 조회 결과의 가장 큰 updated_at으로 갱신합니다. 10:03:50에 수정을 시작해 10:05:03에 커밋한 행이 있고, 10:05:00 조회에서 가장 큰 updated_at은 10:04:20이었습니다. 이 행은 어떻게 됩니까?', opts: ['10:10 조회에서 반영된다', '영영 반영되지 않는다. updated_at 10:03:50이 다음 watermark 10:04:20보다 작다', '10:05 조회에서 커밋 전 값으로 반영된다'], ans: 1, why: '10:05:00 조회 때는 커밋 전이라 보이지 않고, 다음 조회 조건은 updated_at > 10:04:20입니다. 이 행의 updated_at은 10:03:50이라 이후 어떤 조회에도 걸리지 않습니다. CDC는 커밋 순서대로 로그를 읽으므로 이런 누락이 없습니다.'},
  {ask: 'Elasticsearch sink 커넥터로 청크 topic을 색인합니다. 글이 수정돼 청크가 7개에서 5개로 줄었고, 새 청크 5개 레코드만 topic에 들어왔습니다. ES에는 어떻게 남습니까?', opts: ['청크 5개만 남는다. 커넥터가 같은 doc_id의 나머지를 지운다', '새 청크 5개와 옛 청크 2개(:5, :6)가 함께 남는다', '청크 7개가 모두 지워지고 5개가 새로 들어간다'], ans: 1, why: 'sink 커넥터는 레코드 하나를 key에 해당하는 문서 하나로 쓰거나(tombstone이면) 지울 뿐입니다. :0~:4는 덮어써지지만 :5, :6에 대한 레코드가 오지 않았으니 그대로 남습니다. 지울 key의 tombstone을 앞 단계가 보내거나, doc_id 단위로 지우는 컨슈머를 직접 짭니다.'},
  {ask: 'Debezium 커넥터 board-cdc가 이상해서 지우고 같은 이름, 같은 설정(snapshot.mode=initial)으로 다시 만들었습니다. 테이블 전체를 다시 읽을 것으로 기대했는데 그러지 않았습니다. 이유와 조치로 맞는 것은?', opts: ['connect-offsets에 board-cdc의 LSN이 남아 있어 그 뒤부터 이어 읽었다. 커넥터를 멈추고 offset을 지우거나 이름을 바꾼다', 'initial은 스냅샷을 하지 않는 모드다. never로 바꾼다', 'replication slot이 지워져서 스냅샷을 할 수 없다'], ans: 0, why: '커넥터를 지워도 connect-offsets topic의 기록은 남습니다. initial은 저장된 offset이 없을 때만 스냅샷을 합니다. PUT .../stop 뒤 DELETE .../offsets로 지우거나 새 이름으로 만들면 스냅샷부터 시작합니다.'},
]} />

## 영상으로 보기

- [데이터 파이프라인을 가장 효율적으로 개발, 배포, 운영하는 방법! | 카프카 커넥트 Kafka Connect](https://www.youtube.com/watch?v=UURmOj6Eaoo): 데브원영 DVWY, 약 7분

<details>
<summary>더 깊이: task 재배치, exactly-once source, 증분 스냅샷, MySQL 설정, 참고한 문서</summary>

**task 재배치.** worker가 늘거나 줄면 Connect는 커넥터와 task를 worker에 다시 나눕니다. 예전에는 전부 멈췄다 다시 나눴지만 지금 기본 방식(incremental cooperative rebalancing)은 옮겨야 하는 task만 멈춥니다. worker가 잠깐 끊겼다 돌아오는 경우를 기다려 주는 시간이 `scheduled.rebalance.max.delay.ms`(기본 5분)입니다. 그동안 나간 worker의 task는 다른 곳에서 돌지 않으므로, worker 파드가 아예 사라졌다면 최대 그만큼 처리가 멈출 수 있습니다.

**exactly-once source.** source 커넥터가 쓴 레코드와 offset 기록은 원래 따로 커밋되므로 worker가 죽으면 마지막 몇 건이 다시 나올 수 있습니다. Kafka 3.3부터 worker에 `exactly.once.source.support=enabled`를 주면 레코드와 offset을 Kafka 트랜잭션 하나로 묶을 수 있습니다(KIP-618). 커넥터가 이를 지원해야 하고 결과를 소비하는 쪽이 `read_committed`로 읽어야 의미가 있습니다. ES까지 가는 길의 중복은 어차피 멱등 색인으로 막으므로([전달 보장](./delivery-semantics.md)) 이 시스템에서는 필수가 아닙니다.

**증분 스냅샷.** 처음 스냅샷이 끝난 뒤 테이블을 다시 읽어야 할 때(필드 추가, 색인 재구성) 커넥터를 멈추지 않고 Debezium의 signal(신호 테이블이나 Kafka topic에 명령 기록)로 증분 스냅샷을 요청할 수 있습니다. 테이블을 기본 키 범위 조각으로 나눠 읽으면서 그사이 들어오는 WAL 이벤트와 섞어 내보냅니다.

**MySQL.** binlog를 쓰려면 `binlog_format=ROW`, 행 전체를 남기려면 `binlog_row_image=FULL`이 필요하고 계정에 `REPLICATION SLAVE`, `REPLICATION CLIENT` 권한을 줍니다. binlog 보관 기간보다 커넥터가 오래 멈추면 읽을 위치가 사라져 스냅샷부터 다시 해야 합니다. PostgreSQL은 반대로 슬롯이 WAL을 붙잡아 DB 디스크가 차는 쪽으로 문제가 납니다.

**outbox 패턴.** 앱이 DB와 Kafka에 따로 쓰면 둘 중 하나만 성공할 수 있습니다. DB 트랜잭션 안에서 outbox 테이블에 이벤트를 함께 쓰고 Debezium으로 outbox 테이블만 읽어 Kafka에 보내면 둘이 어긋나지 않습니다. 패턴 설명은 [전달 보장](./delivery-semantics.md)에 있고 Debezium은 이를 위한 `EventRouter` SMT를 줍니다.

참고한 문서 (2026년 12월 확인)

- Kafka Connect User Guide (Kafka 4.4): https://kafka.apache.org/44/kafka-connect/user-guide/
- KIP-875 First-class offsets support in Kafka Connect: https://cwiki.apache.org/confluence/display/KAFKA/KIP-875%3A+First-class+offsets+support+in+Kafka+Connect
- Debezium 릴리스(3.8): https://debezium.io/releases/
- Debezium PostgreSQL connector: https://debezium.io/documentation/reference/stable/connectors/postgresql.html
- Debezium New Record State Extraction SMT: https://debezium.io/documentation/reference/stable/transformations/event-flattening.html
- Elasticsearch Service Sink Connector 개요: https://docs.confluent.io/kafka-connectors/elasticsearch/current/overview.html
- Elasticsearch Service Sink Connector 설정: https://docs.confluent.io/kafka-connectors/elasticsearch/current/configuration_options.html
- kafka-connect-elasticsearch 저장소(라이선스, 태그 v16.0.1): https://github.com/confluentinc/kafka-connect-elasticsearch
- Confluent Community License FAQ: https://www.confluent.io/confluent-community-license-faq/
- Aiven Elasticsearch connector(Apache 2.0 포크): https://github.com/aiven-open/elasticsearch-connector-for-apache-kafka
- Strimzi 설정 공급자(KubernetesSecretConfigProvider): https://strimzi.io/docs/operators/latest/deploying

</details>
