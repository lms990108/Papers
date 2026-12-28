---
title: ILM과 스냅샷 (ILM, snapshot)
sidebar_position: 13
sidebar_custom_props:
  short: ILM·스냅샷
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import LifecycleSnapshotOneIndex from '@site/src/components/viz/infra/es/LifecycleSnapshotOneIndex';
import LifecycleSnapshotIncremental from '@site/src/components/viz/infra/es/LifecycleSnapshotIncremental';
import Term from '@site/src/components/Term';

이 페이지는 Elasticsearch에 쌓인 데이터를 시간에 따라 정리하고 잃지 않게 지키는 두 기능을 다룹니다. <Term>ILM</Term>(index lifecycle management)은 인덱스가 만들어진 뒤 얼마가 지나면 새 인덱스로 넘기고, 오래되면 싼 노드로 옮기고, 끝내 지우는 일을 정책 하나로 자동화합니다. <Term>스냅샷</Term>(snapshot)은 인덱스를 S3 같은 바깥 저장소에 떠 두었다가 필요할 때 되살리는 백업입니다.

사내 문서 검색 RAG 시스템에는 성격이 다른 인덱스가 섞여 있습니다. 문서 청크를 담은 `docs-v1`(검색은 alias `docs`)은 문서가 바뀔 때마다 고쳐 쓰는 인덱스입니다. `agent-api`가 남기는 검색 질의 로그와 `indexer`가 남기는 색인 이력은 시간 순서대로 쌓이기만 하고 고치지 않습니다. ILM은 뒤쪽에 맞고 스냅샷은 양쪽 모두에 필요합니다.

이런 상황에서 쓰입니다.

- **질의 로그가 디스크를 채움**: 하루 170만 건씩 쌓여 디스크 경보가 뜨고, 오래된 로그를 지우는 `delete_by_query`가 몇 시간씩 돕니다.
- **보관 기간 규칙**: "질의 로그는 90일, 색인 이력은 180일만 보관"을 사람 손 없이 지켜야 합니다.
- **인덱스를 잘못 지움**: 누군가 `DELETE docs-v1`을 실행했거나 재색인 스크립트가 잘못된 매핑으로 인덱스를 덮어썼습니다.
- **클러스터를 통째로 잃음**: PVC가 들어 있던 디스크가 망가졌거나 클러스터를 새로 만들어 옮겨야 합니다.
- **백업이 정말 되는지 확인**: 스냅샷은 매일 성공으로 찍히는데, 되살려 본 적은 한 번도 없습니다.

## 문제점

질의 로그부터 봅니다. `agent-api`는 질문마다 질문 문장, 찾아낸 청크 ID, 점수, 지연 시간을 문서 하나로 남깁니다. 초당 20건이면 하루 20 × 86,400 = 172만 8천 건입니다. 문서 하나를 2KB로 잡으면(설명용 값) 하루 약 3.5GB가 primary <Term>shard</Term>에 쌓이고 <Term>replica</Term>까지 치면 7GB입니다. 이 로그를 인덱스 하나 `rag-query-logs`에 계속 넣으면 아래 그림 위쪽처럼 됩니다.

<LifecycleSnapshotOneIndex />

90일이 지난 로그를 지우려면 `delete_by_query`로 "90일보다 오래된 문서"를 찾아 지워야 합니다. Elasticsearch의 삭제는 문서에 삭제 표시만 하고 실제 공간은 나중에 <Term>segment</Term>를 합칠 때(merge) 돌아옵니다. 날마다 수백만 건에 표시를 하고 다시 합치느라 CPU와 디스크 I/O를 쓰고 그동안 디스크는 오히려 더 찹니다. 인덱스 하나가 수백 GB로 커지면 shard 하나도 그만큼 커져서 노드를 옮기거나 복구할 때 오래 걸립니다(shard 크기 기준은 [샤드 설계와 클러스터 운영](./shard-cluster-ops.md)).

그림 아래쪽은 같은 로그를 날짜 구간별 인덱스로 나눠 쌓은 경우입니다. 오래된 구간은 인덱스째 지우면 되므로 `DELETE` 한 번에 끝나고 디스크도 바로 돌아옵니다. 남은 문제는 "언제 새 인덱스로 넘길지, 언제 지울지"를 매일 누가 챙기느냐입니다. 이 일을 맡는 것이 data stream과 ILM입니다.

## data stream과 rollover

<Term>data stream</Term>은 시간 순서로 쌓이는 데이터를 위한 이름 하나입니다. 앱은 `rag-query-logs`라는 이름에만 쓰고 읽습니다. 그 뒤에는 실제 인덱스(backing index)가 여러 개 있고 새 문서는 가장 최근 것(write index) 하나에만 들어갑니다. backing index 이름은 `.ds-rag-query-logs-2026.12.18-000001`처럼 `.ds-<이름>-<날짜>-<세대 번호>` 꼴로 자동으로 붙습니다.

<Term>rollover</Term>는 조건이 차면 새 backing index를 만들어 write index를 넘기는 동작입니다. 앞 그림 아래쪽에서 칸 하나가 rollover 한 번에 해당합니다.

data stream을 쓰려면 지켜야 할 조건이 있습니다.

- 모든 문서에 `@timestamp` 필드(`date` 또는 `date_nanos`)가 있어야 합니다.
- 추가만 합니다(append-only). data stream 이름으로는 기존 문서를 `_id`로 고치거나 지울 수 없습니다. 꼭 필요하면 backing index를 직접 가리키거나 `update_by_query`, `delete_by_query`를 씁니다.
- bulk로 쓸 때는 `index`가 아니라 `create` 동작을 씁니다.

data stream은 <Term>index template</Term>으로 만듭니다. 이름이 템플릿 패턴에 맞는 곳에 처음 쓰면 data stream과 첫 backing index가 자동으로 생깁니다.

```json
PUT _index_template/rag-query-logs
{
  "index_patterns": ["rag-query-logs*"],
  "data_stream": {},
  "priority": 200,
  "template": {
    "settings": {
      "index.lifecycle.name": "rag-query-logs-policy",
      "index.number_of_shards": 1,
      "index.number_of_replicas": 1
    },
    "mappings": {
      "properties": {
        "@timestamp":    { "type": "date" },
        "question":      { "type": "text", "analyzer": "nori" },
        "category":      { "type": "keyword" },
        "top_chunk_ids": { "type": "keyword" },
        "latency_ms":    { "type": "integer" }
      }
    }
  }
}
```

`agent-api`는 이렇게 씁니다. bulk의 동작이 `create`인 점을 봅니다.

```json
POST rag-query-logs/_bulk
{ "create": {} }
{ "@timestamp": "2026-12-18T02:10:11Z", "question": "연차 이월 규정", "category": "hr", "top_chunk_ids": ["d1042#3", "d0877#1"], "latency_ms": 412 }
```

`index.lifecycle.name`이 이 템플릿과 정책을 잇습니다. 새 backing index가 만들어질 때마다 이 설정이 들어가므로 rollover로 생긴 인덱스도 같은 정책을 따릅니다. 템플릿 우선순위 `priority`는 내장 템플릿(`logs-*-*` 등은 100)과 겹치지 않게 그보다 높게 둡니다.

## ILM 정책과 단계

ILM 정책은 단계(phase) 몇 개와 단계마다 할 동작(action)으로 이뤄집니다. 단계는 다섯 가지이고 순서가 정해져 있습니다.

| 단계 | 인덱스 상태 | 이 단계에서 쓰는 주요 동작 |
| --- | --- | --- |
| hot | 계속 쓰고 자주 검색함 | rollover, set priority, force merge, shrink |
| warm | 더 쓰지 않거나 드물게 씀, 검색은 함 | read-only, force merge, shrink, allocate·migrate(warm 노드로) |
| cold | 쓰지 않고 검색도 드묾, 느려도 됨 | allocate·migrate(cold 노드로), searchable snapshot |
| frozen | 거의 검색하지 않음, 매우 느려도 됨 | searchable snapshot(필수) |
| delete | 지울 때가 됨 | wait for snapshot, delete |

단계마다 `min_age`를 적습니다. rollover를 쓰는 인덱스에서 `min_age`는 인덱스가 만들어진 때가 아니라 **rollover된 때**부터 잽니다. 질의 로그 정책을 써 봅니다.

```json
PUT _ilm/policy/rag-query-logs-policy
{
  "policy": {
    "phases": {
      "hot": {
        "actions": {
          "rollover": { "max_age": "7d", "max_primary_shard_size": "50gb" }
        }
      },
      "warm": {
        "min_age": "7d",
        "actions": {
          "readonly": {},
          "forcemerge": { "max_num_segments": 1 }
        }
      },
      "delete": {
        "min_age": "90d",
        "actions": { "delete": {} }
      }
    }
  }
}
```

숫자로 따라가 봅니다. primary에 하루 3.5GB가 쌓이니 7일이면 약 24.5GB입니다. `max_primary_shard_size` 50GB보다 `max_age` 7일이 먼저 차므로 backing index는 일주일에 하나씩 생깁니다. rollover 조건은 `max_*` 중 하나만 차도 넘어갑니다.

12월 1일 0시에 만들어진 backing index를 따라가면 이렇습니다.

```text
12/01 00:00  생성, hot (write index)
12/08 00:00  max_age 7d 도달 → rollover. 새 인덱스가 write index가 되고 이 인덱스는 쓰기가 끝남
12/15 00:00  rollover 후 7일 → warm. 읽기 전용, segment 1개로 force merge
03/08 00:00  rollover 후 90일 → delete
```

12월 1일 0시에 쓴 첫 문서는 다음 해 3월 8일, 약 97일 뒤에 지워집니다. 마지막 문서(12월 7일 밤)는 약 90일 뒤입니다. 지우는 단위가 인덱스라서 보관 기간은 "정확히 90일"이 아니라 "90일에서 rollover 주기만큼 더"가 됩니다. 규정상 보관 기간이 엄격하면 rollover 주기를 줄이거나 `min_age`를 그만큼 당깁니다. rollover 뒤 90일 동안 남는 인덱스가 90 ÷ 7 ≈ 13개이고 지금 쓰는 write index가 하나 더 있어, 디스크에는 backing index 14개 남짓이 남습니다. primary 기준 14 × 24.5GB ≈ 340GB입니다.

색인 이력(`rag-ingest-history`)은 하루 5만 건 × 1KB(설명용 값)로 50MB밖에 안 됩니다. 이런 인덱스를 7일마다 넘기면 0.35GB짜리 작은 shard만 잔뜩 생깁니다. `max_age: 30d`로 길게 잡고 `delete`의 `min_age`를 180일로 둡니다. 작은 shard가 많으면 heap을 쓰고 클러스터 상태가 무거워집니다.

몇 가지 동작 방식을 알아 둡니다.

- **ILM은 주기적으로 확인합니다.** 조건을 확인하는 간격 `indices.lifecycle.poll_interval` 기본값이 10분이라, 7일이 되는 순간이 아니라 그 뒤 몇 분 안에 넘어갑니다.
- **빈 인덱스는 넘기지 않습니다.** 문서가 하나도 없으면 `max_age`가 지나도 rollover하지 않습니다. 쓰기가 멈춘 data stream에서 빈 인덱스가 계속 생기지 않게 막는 기본 동작입니다.
- **warm·cold로 "옮기는" 일은 그 역할의 노드가 있어야 합니다.** 노드마다 `data_hot`, `data_warm`, `data_cold`, `data_frozen`, `data_content` 같은 역할(<Term>data tier</Term>)이 있습니다. warm 단계에 들어가면 ILM이 인덱스의 tier 선호를 `data_warm,data_hot`으로 바꿉니다. warm 노드가 없으면 그대로 hot 노드에 남습니다. 노드 3대가 모든 역할을 겸하는 작은 클러스터라면 warm 단계는 "읽기 전용으로 바꾸고 segment를 합치는 단계" 정도의 뜻입니다.
- **frozen과 searchable snapshot은 Enterprise 구독 기능입니다.** <Term>searchable snapshot</Term>은 인덱스를 스냅샷 저장소에 둔 채 검색하는 기능이라 디스크를 크게 아끼지만 무료(Basic) 라이선스로는 쓸 수 없습니다. ILM 자체, 스냅샷, SLM은 Basic에서 됩니다. 라이선스 확인은 [쿠버네티스에서 운영하기](./eck.md)를 봅니다.

진행 상황은 explain API로 봅니다. 어느 단계의 어느 동작에서 멈췄는지, 오류가 있으면 무엇인지 나옵니다.

```json
GET rag-query-logs/_ilm/explain?filter_path=indices.*.phase,indices.*.action,indices.*.step,indices.*.age

{
  "indices": {
    ".ds-rag-query-logs-2026.12.01-000001": { "phase": "warm", "action": "complete", "step": "complete", "age": "17.1d" },
    ".ds-rag-query-logs-2026.12.08-000002": { "phase": "hot",  "action": "complete", "step": "complete", "age": "10.1d" },
    ".ds-rag-query-logs-2026.12.15-000003": { "phase": "hot",  "action": "rollover", "step": "check-rollover-ready", "age": "3.1d" }
  }
}
```

000002는 rollover된 지 3일째라 아직 hot에 있고 000003은 write index라 rollover 조건을 기다리는 중입니다. `step`이 `ERROR`면 `step_info`에 이유가 나오고 원인을 고친 뒤 `POST <인덱스>/_ilm/retry`로 다시 돌립니다.

보관 기간만 정하면 되는 경우에는 ILM 대신 data stream lifecycle을 쓸 수도 있습니다. 템플릿의 `template.lifecycle.data_retention`에 `"90d"`처럼 적으면 rollover와 삭제를 Elasticsearch가 알아서 합니다. 단계별 노드 이동이나 force merge 같은 세밀한 제어가 필요하면 ILM을 씁니다.

## 문서 인덱스에는 맞지 않는 이유

같은 방식을 `docs-v1`에 쓰면 어떨까요. 맞지 않습니다. 이유가 셋입니다.

- **문서를 고쳐 씁니다.** EAI는 `U`(수정)와 `D`(삭제) 이벤트를 보내고 `indexer`는 `chunk_id`를 `_id`로 같은 문서를 덮어씁니다(→ [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)). data stream은 이름으로 `_id` 덮어쓰기를 받지 않습니다.
- **rollover하면 같은 문서가 둘이 됩니다.** 같은 문서의 옛 버전이 이전 backing index에, 새 버전이 새 write index에 들어가 검색 결과에 둘 다 나옵니다. 옛 버전을 찾아 지우는 일을 앱이 떠안게 됩니다.
- **시간이 지났다고 지울 데이터가 아닙니다.** 3년 전에 만든 사내 규정도 지금 유효하면 검색되어야 합니다. 문서가 사라지는 시점은 나이가 아니라 원본 시스템의 `D` 이벤트입니다.

그래서 `docs-v1`은 rollover 없이 인덱스 하나에 두고 alias `docs`로 검색합니다. 매핑을 바꾸거나 임베딩 모델을 바꿀 때는 `docs-v2`를 새로 색인해 alias를 넘기는 방식을 씁니다(→ [색인 운영](./indexing-ops.md)). 이 인덱스에는 수명 관리 대신 백업이 필요합니다.

| 인덱스 | 데이터 모양 | 관리 방식 |
| --- | --- | --- |
| `docs-v1` (alias `docs`) | `doc_id`로 덮어쓰고 지움, 나이와 무관 | 인덱스 하나 + alias 교체, 매일 스냅샷 |
| `rag-query-logs` | 시간순 추가만, 90일 보관 | data stream + ILM(7일 rollover, 90일 삭제) |
| `rag-ingest-history` | 시간순 추가만, 180일 보관 | data stream + ILM(30일 rollover, 180일 삭제) |

## 스냅샷 저장소

ILM이 오래된 데이터를 버리는 일이라면, 스냅샷은 아직 필요한 데이터를 잃지 않게 하는 일입니다. replica가 있으니 백업이 따로 필요 없다고 생각하기 쉽습니다. replica는 노드 하나가 죽었을 때를 막아 줄 뿐입니다. `DELETE docs-v1`이나 잘못된 재색인은 replica에도 그대로 반영됩니다. 클러스터 바깥에 떠 둔 사본이 따로 있어야 합니다.

노드의 데이터 디렉터리를 파일째 복사하거나 PVC 디스크 스냅샷을 뜨는 것은 Elasticsearch가 지원하는 백업 방법이 아닙니다. 쓰는 도중의 파일을 복사하면 복원할 때 실패하거나 일부 데이터가 조용히 빠질 수 있다고 공식 문서가 경고합니다. [Velero](../ecosystem/velero.md)로 PVC를 떠 두는 방식도 같은 이유로 Elasticsearch 데이터에는 맞지 않고, 스냅샷 API를 씁니다.

스냅샷을 담는 곳이 <Term>snapshot repository</Term>입니다. S3, GCS, Azure Blob, 모든 노드가 같이 마운트한 공유 파일시스템(`fs`) 등을 쓸 수 있습니다. S3 저장소를 등록합니다.

```json
PUT _snapshot/rag-backup
{
  "type": "s3",
  "settings": {
    "bucket": "rag-es-snapshots",
    "base_path": "prod",
    "client": "default"
  }
}
```

접근 키는 요청 본문에 넣지 않고 각 노드의 keystore에 `s3.client.default.access_key`, `s3.client.default.secret_key`로 넣습니다. ECK에서는 쿠버네티스 Secret을 `spec.secureSettings`로 걸면 operator가 keystore에 넣어 줍니다(→ [쿠버네티스에서 운영하기](./eck.md)). EKS라면 서비스 계정 기반 인증도 됩니다. MinIO 같은 S3 호환 저장소는 `s3.client.default.endpoint`를 지정하는데, 공식 문서는 "AWS S3와 완전히 호환되어야 하며 아니면 스냅샷 데이터가 위험하다"고 적습니다.

등록한 뒤 두 가지를 확인합니다.

```json
POST _snapshot/rag-backup/_verify
POST _snapshot/rag-backup/_analyze?blob_count=10&max_blob_size=1mb&timeout=120s
```

`_verify`는 모든 노드가 저장소에 쓸 수 있는지 봅니다. `_analyze`(repository analysis)는 저장소가 Elasticsearch가 기대하는 대로 동작하는지 읽기·쓰기를 실제로 해 봅니다. 실패하거나 지나치게 느리면 그 저장소는 쓰면 안 됩니다. 운영 클러스터에서 처음 돌릴 때는 작은 값으로 시작합니다.

## 스냅샷이 증분인 원리

매일 전체를 떠도 저장소가 날마다 전체 크기만큼 늘지는 않습니다. 원리는 segment가 불변이라는 데 있습니다. segment는 한 번 쓰면 고치지 않고 문서가 바뀌면 새 segment가 생기며 merge는 작은 segment 몇 개를 합친 새 segment를 만들고 옛것을 버립니다([segment의 일생](../../ai/rag/operations/elasticsearch.md)).

스냅샷은 shard마다 지금 있는 segment 파일 목록을 보고, 저장소에 아직 없는 파일만 올립니다. 이미 있는 파일은 "이 스냅샷도 저 파일을 쓴다"고 목록에만 적습니다. 아래 그림은 `docs-v1` shard 하나를 사흘 동안 떠 본 모습입니다. 칸 하나가 segment 파일 하나이고 크기는 설명용 값입니다.

<LifecycleSnapshotIncremental />

그림의 숫자를 따라갑니다.

- **1일차**: segment A(3GB), B(2GB), C(1GB)가 있습니다. 저장소에 아무것도 없으므로 6GB를 모두 올립니다.
- **2일차**: 밤사이 문서 수정이 새 segment D(0.4GB)에 들어갔습니다. A, B, C는 그대로라 D만 올립니다. 2일차 스냅샷은 A, B, C, D를 가리키지만 새로 올린 양은 0.4GB입니다.
- **3일차**: merge가 C와 D를 합쳐 E(1.3GB)를 만들고 C, D를 버렸습니다. 새 segment F(0.3GB)도 생겼습니다. 저장소에 없는 E와 F, 1.6GB를 올립니다.

변경 이벤트가 하루 5만 건이어도 merge가 큰 segment를 다시 쓰는 날에는 그만큼 더 올라갑니다. 그래서 하루 증분은 "바뀐 문서 수"보다 "그날 새로 생긴 segment 크기"를 따라갑니다. 대량 재색인을 한 다음 날은 거의 전체가 다시 올라갑니다.

스냅샷은 저마다 완결된 사본입니다. 1일차 스냅샷을 지워도 2일차, 3일차가 쓰는 A, B는 남고 어느 스냅샷도 쓰지 않게 된 파일만 저장소에서 지워집니다. 1일차와 2일차를 모두 지우면 C와 D가 지워집니다. 증분이라고 해서 "전체 백업 + 차분" 체인을 순서대로 복원해야 하는 구조가 아니고, 어느 스냅샷 하나만 있으면 그 시점을 통째로 되살립니다.

스냅샷은 primary에서만 읽습니다. replica는 올리지 않으므로 저장소 크기는 primary 크기를 따라갑니다. 그리고 저장소 안의 파일을 손으로 지우거나 옮기면 안 됩니다. 어떤 파일을 어느 스냅샷이 쓰는지는 Elasticsearch만 알기 때문에, 바깥에서 건드리면 다음 스냅샷이나 복원이 깨집니다. 오래된 스냅샷은 API나 아래 SLM 보관 규칙으로만 지웁니다.

## SLM으로 매일 뜨기

스냅샷을 cron Job으로 직접 뜰 수도 있지만 Elasticsearch 안에 스케줄러가 있습니다. <Term>SLM</Term>(snapshot lifecycle management)은 언제 뜰지, 무엇을 뜰지, 얼마나 남길지를 정책 하나로 적습니다.

```json
PUT _slm/policy/rag-nightly
{
  "schedule": "0 0 18 * * ?",
  "name": "<rag-nightly-{now/d}>",
  "repository": "rag-backup",
  "config": {
    "indices": ["docs-v*", "rag-ingest-history"],
    "include_global_state": true
  },
  "retention": {
    "expire_after": "30d",
    "min_count": 7,
    "max_count": 60
  }
}
```

- **`schedule`**: 초 분 시 일 월 요일 꼴의 cron 식입니다. 시각은 UTC라서 `0 0 18 * * ?`는 한국 시각 새벽 3시입니다.
- **`name`**: `{now/d}`가 날짜로 바뀌어 `rag-nightly-2026.12.18-<무작위 접미사>` 같은 이름이 됩니다.
- **`config.indices`**: `docs-v*`로 적어 두면 `docs-v2`로 넘어가도 정책을 고치지 않아도 됩니다. 질의 로그는 잃어도 되는 데이터라 뺐습니다.
- **`include_global_state`**: 클러스터 상태(인덱스 템플릿, ILM 정책, ingest pipeline, 영구 설정)까지 함께 뜹니다. 클러스터를 통째로 다시 만들 때 템플릿과 정책도 되살려야 하므로 켭니다.
- **`retention`**: 30일 지난 스냅샷을 지우되 최소 7개는 남기고 60개를 넘지 않게 합니다. 이 규칙은 이 정책이 만든 스냅샷에만 적용됩니다.

바로 한 번 떠 보고 상태를 확인합니다.

```json
POST _slm/policy/rag-nightly/_execute
GET _slm/policy/rag-nightly?filter_path=*.last_success,*.last_failure,*.next_execution
GET _cat/snapshots/rag-backup?v&s=end_epoch
```

`last_failure`가 있으면 거기에 오류가 남습니다. SLM이 실패해도 앱에는 아무 증상이 없어서 몇 주 동안 모르고 지나가기 쉽습니다. 성공 시각이 하루 넘게 갱신되지 않으면 알림이 가게 모니터링에 걸어 둡니다.

스냅샷 주기는 잃어도 되는 시간(<Term>RPO</Term>)으로 정합니다. 매일 밤 뜨면 최악의 경우 하루치 변경을 잃습니다. 이 시스템에서는 그 하루치를 다른 곳에서 되찾을 수 있습니다. 변경 이벤트가 Kafka 토픽 `docs.ingest`에 남아 있기 때문입니다. 아래 리허설에서 이 점을 씁니다.

## 복원과 복원 리허설

복원은 스냅샷에서 인덱스를 골라 되살리는 요청입니다. 운영 중인 `docs-v1`과 이름이 겹치면 안 되므로(열려 있는 같은 이름의 인덱스에는 복원할 수 없습니다) 이름을 바꿔 복원합니다.

```json
POST _snapshot/rag-backup/rag-nightly-2026.12.18-abc12/_restore
{
  "indices": "docs-v1",
  "rename_pattern": "(.+)",
  "rename_replacement": "restored-$1",
  "include_aliases": false,
  "include_global_state": false,
  "index_settings": { "index.number_of_replicas": 0 }
}
```

- `rename_pattern`, `rename_replacement`: 정규식으로 이름을 바꿉니다. `docs-v1`이 `restored-docs-v1`이 됩니다.
- `include_aliases: false`: 기본값은 true라서 스냅샷 당시의 alias까지 되살아납니다. 이름을 바꿔 복원해도 alias `docs`가 `restored-docs-v1`에 붙으면 운영 검색이 두 인덱스를 함께 읽어 같은 청크가 두 번씩 나옵니다.
- `include_global_state: false`: 운영 클러스터의 템플릿과 정책을 스냅샷 시점 것으로 덮어쓰지 않습니다. 기본값도 false지만 실수를 막으려고 적어 둡니다.
- `index_settings`: 리허설용 사본이라 replica를 0으로 둬 디스크를 아낍니다.

복원 중에는 클러스터가 yellow나 red로 보일 수 있습니다. 새로 생긴 인덱스의 shard가 아직 채워지는 중이라서 그렇습니다. 진행은 이렇게 봅니다.

```json
GET _cat/recovery/restored-docs-v1?v&h=index,shard,stage,bytes_percent,time&active_only=true
GET _cat/shards/restored-docs-v1?v&h=index,shard,prirep,state,node
```

백업을 실제로 되살려 보는 일이 **복원 리허설**입니다. 스냅샷 상태가 `SUCCESS`라는 것은 "올리기를 마쳤다"는 뜻일 뿐, 그 스냅샷으로 서비스를 되살릴 수 있다는 보장이 아닙니다. 저장소 권한이 바뀌었거나, 복원할 클러스터 디스크가 모자라거나, 되살린 뒤 Kafka를 다시 읽는 절차를 아무도 모르는 문제는 해 봐야 드러납니다. 분기에 한 번 정도 아래 순서로 해 봅니다.

1. **복원**: 위 요청으로 `restored-docs-v1`을 만들고 걸린 시간을 적습니다. 이 시간이 복구 목표 시간(<Term>RTO</Term>)의 바닥입니다.
2. **건수 비교**: `GET _cat/count/restored-docs-v1`과 스냅샷 시각의 `docs-v1` 건수를 비교합니다. 운영 쪽은 그 뒤 변경이 더해졌으므로 차이가 하루치 변경 규모 안에 있는지 봅니다.
3. **검색 확인**: 평가용 질문 몇 개를 `restored-docs-v1`에 직접 보내 BM25와 kNN 결과가 나오는지 봅니다. 벡터 필드가 빠졌거나 매핑이 달라졌으면 여기서 드러납니다.
4. **따라잡기 연습**: 스냅샷 시각 이후 이벤트를 다시 읽는 절차를 확인합니다. 리허설 전용 consumer group을 만들어 offset을 스냅샷 시각으로 돌리고(`kafka-consumer-groups.sh --reset-offsets --to-datetime ...`, → [컨슈머와 컨슈머 그룹](../kafka/consumer.md)) `restored-docs-v1`에 색인하게 합니다. `chunk_id`를 `_id`로 쓰므로 같은 이벤트를 두 번 반영해도 결과가 같습니다.
5. **치우기**: `DELETE restored-docs-v1`. 실제 장애였다면 이 단계 대신 alias `docs`를 되살린 인덱스로 넘깁니다.

4번이 되려면 Kafka가 이벤트를 스냅샷 주기보다 오래 들고 있어야 합니다. 스냅샷이 매일이면 토픽 보관 기간(`retention.ms`)은 최소 하루에 여유를 더해 잡습니다. 스냅샷이 사흘 연속 실패했는데 토픽 보관이 이틀이면 그 사이 변경은 어디에도 남지 않습니다. 걸린 시간도 설명용 값으로 셈해 봅니다. primary 6GB를 저장소에서 초당 100MB로 받으면 약 1분, 하루치 이벤트 5만 건을 초당 200건으로 다시 색인하면 약 4분입니다. 실제 값은 리허설에서 잽니다.

## 흔한 실수

- **문서 인덱스에 rollover를 건다**: 고쳐 쓰는 인덱스를 나누면 같은 문서가 여러 인덱스에 남습니다. 시간순 추가만 하는 데이터에만 씁니다.
- **bulk에서 `index` 동작으로 data stream에 쓴다**: data stream은 `create`만 받습니다. 항목별 오류가 나므로 bulk 응답의 `errors`를 확인합니다.
- **`min_age`를 생성 시각 기준으로 계산한다**: rollover 이후부터 잽니다. 보관 기간이 rollover 주기만큼 길어집니다.
- **replica를 백업으로 여긴다**: 잘못된 삭제와 덮어쓰기는 replica에도 그대로 반영됩니다.
- **저장소 파일을 S3 수명 규칙으로 지운다**: 여러 스냅샷이 같은 파일을 나눠 쓰므로 바깥에서 지우면 남은 스냅샷이 깨집니다. 보관은 SLM `retention`으로 합니다.
- **이름을 바꿔 복원하면서 alias를 함께 되살린다**: `include_aliases: false`를 빠뜨리면 운영 alias가 리허설 인덱스까지 가리킵니다.
- **복원해 본 적이 없다**: 스냅샷 성공 표시만 보고 넘어가지 말고 정기적으로 리허설합니다.

## 정리

1. 시간순으로 쌓이기만 하는 인덱스는 data stream + ILM
   - 앱은 이름 하나에 쓰고, rollover가 backing index를 나눔. 지울 때는 인덱스째 삭제
   - 단계는 hot → warm → cold → frozen → delete. `min_age`는 rollover 시각부터
   - 질의 로그 예: 7일 rollover, 90일 삭제 → 보관은 90~97일, backing index 14개 남짓
2. frozen·searchable snapshot은 Enterprise. ILM·스냅샷·SLM은 Basic에서 됨
3. 고쳐 쓰는 문서 인덱스(`docs-v1`)는 ILM 대상이 아님. alias 교체로 버전을 바꾸고 스냅샷으로 지킴
4. 스냅샷은 저장소에 없는 segment 파일만 올리는 증분 방식
   - 스냅샷마다 완결된 사본이라 하나만 있으면 그 시점을 복원
   - 하루 증분은 바뀐 문서 수가 아니라 새로 생긴 segment 크기를 따라감
5. SLM으로 매일 뜨고 보관 개수를 정함. 실패를 알림으로 받음
6. 복원은 이름을 바꿔(`include_aliases: false`) 하고 리허설로 시간과 Kafka 따라잡기 절차까지 확인

## 퀴즈

<Quiz items={[
  {ask: '질의 로그 data stream이 `max_age: 7d`로 rollover하고 delete 단계 `min_age`가 30d입니다. 12월 1일 0시에 만들어진 backing index의 첫 문서는 언제쯤 지워집니까?', opts: ['12월 31일쯤(생성 후 30일)', '1월 7일쯤(rollover된 12월 8일부터 30일)', '1월 14일쯤(rollover 후 warm 7일 + 30일)'], ans: 1, why: '`min_age`는 rollover된 시각부터 잽니다. 12월 8일에 rollover되고 그로부터 30일 뒤인 1월 7일쯤 delete 단계에 들어갑니다. 첫 문서 기준으로는 37일쯤 보관되는 셈입니다.'},
  {ask: '`docs-v1` shard에 1일차 segment A(3GB), B(2GB)가 있어 스냅샷 S1을 떴습니다. 2일차에 merge가 B와 새 문서를 합쳐 C(2.5GB)를 만들고 B를 버렸습니다. S2를 뜰 때 새로 올라가는 양과, 그 뒤 S1을 지웠을 때 저장소에서 지워지는 파일은?', opts: ['5.5GB 업로드, 아무것도 안 지워짐', '2.5GB 업로드, B가 지워짐', '2.5GB 업로드, A와 B가 지워짐'], ans: 1, why: 'S2는 A와 C를 가리킵니다. A는 이미 저장소에 있으니 C 2.5GB만 올립니다. S1을 지우면 S1만 쓰던 B가 지워지고, S2도 쓰는 A는 남습니다.'},
  {ask: '복원 리허설에서 `docs-v1`을 `restored-docs-v1`로 이름만 바꿔 복원했더니 운영 검색 결과에 같은 청크가 두 번씩 나옵니다. 가장 그럴듯한 원인은?', opts: ['복원 중이라 클러스터가 yellow여서', '`include_aliases`가 기본값 true라 alias `docs`가 복원된 인덱스에도 붙어서', '스냅샷이 증분이라 segment가 중복 복원되어서'], ans: 1, why: '복원은 기본으로 스냅샷 당시의 alias도 되살립니다. 이름을 바꿔도 alias `docs`가 `restored-docs-v1`에 붙으면 alias 검색이 두 인덱스를 함께 읽습니다. 리허설 복원에는 `include_aliases: false`를 줍니다.'},
]} />

<details>
<summary>더 깊이: rollover의 다른 조건, 복원할 수 있는 버전, 스냅샷에 들어가지 않는 것, 참고한 문서</summary>

**rollover 조건 전체.** `max_*` 조건은 `max_age`, `max_docs`, `max_primary_shard_size`, `max_primary_shard_docs`, `max_size`(deprecated, `max_primary_shard_size`를 권장)가 있고 하나만 차도 넘어갑니다. 정책에는 `max_*`가 최소 하나 있어야 합니다. `min_*` 조건(`min_age`, `min_docs`, `min_primary_shard_size` 등)은 모두 차야 넘어갑니다. 빈 인덱스도 넘기고 싶으면 `"min_docs": 0`을 적습니다. 조건을 하나도 적지 않아도 shard 하나가 2억 건에 도달하면 넘어가는데, 보통은 그 전에 50GB에 도달합니다.

**alias 기반 rollover.** data stream 이전 방식으로, 이름이 `rag-query-logs-000001`처럼 `-숫자`로 끝나는 인덱스와 쓰기용 alias를 두고 `index.lifecycle.rollover_alias`에 alias 이름을 적습니다. 같은 `_id`로 덮어쓰기가 필요한 시계열 데이터라면 data stream 대신 이 방식을 씁니다.

**복원할 수 있는 버전.** 스냅샷은 같은 버전이나 더 새로운 버전의 클러스터에만 복원할 수 있습니다. 9.0~9.6 클러스터는 8.0 이후에 만든 인덱스를 받습니다. 7.x에서 만든 인덱스는 archive index나 searchable snapshot 같은 제한된 방식으로만 읽습니다. 그래서 업그레이드 전에 스냅샷을 떠 둡니다. 거꾸로 업그레이드한 뒤 뜬 스냅샷은 이전 버전으로 되돌려 복원할 수 없습니다.

**스냅샷에 들어가지 않는 것.** 기본 스냅샷은 클러스터 상태와 일반 인덱스, data stream을 담습니다. transient 설정, 등록된 저장소 정보, 노드 설정 파일(`elasticsearch.yml`), 보안 설정 파일은 들어가지 않습니다. 닫힌 인덱스도 빠집니다. 시스템 인덱스(보안, Kibana 등)는 feature state로만 백업하고 복원합니다. 클러스터 상태를 포함한 스냅샷은 기본으로 모든 feature state를 함께 담습니다.

**searchable snapshot의 두 방식.** fully mounted는 스냅샷 데이터를 노드 디스크에 모두 내려받아 두고 검색하므로 일반 인덱스와 비슷한 속도입니다(ILM hot·cold 단계). partially mounted는 최근 검색한 부분만 로컬 캐시에 두고 나머지는 저장소에서 읽어 느립니다(frozen 단계). 둘 다 Enterprise 기능입니다.

참고한 문서 (2026년 12월 확인, Elasticsearch 9.6 기준)

- Index lifecycle: https://www.elastic.co/docs/manage-data/lifecycle/index-lifecycle-management/index-lifecycle
- Rollover action: https://www.elastic.co/docs/reference/elasticsearch/index-lifecycle-actions/ilm-rollover
- Data streams: https://www.elastic.co/docs/manage-data/data-store/data-streams
- Snapshot and restore: https://www.elastic.co/docs/deploy-manage/tools/snapshot-and-restore
- S3 repository: https://www.elastic.co/docs/deploy-manage/tools/snapshot-and-restore/s3-repository
- Create snapshots(SLM): https://www.elastic.co/docs/deploy-manage/tools/snapshot-and-restore/create-snapshots
- Restore a snapshot: https://www.elastic.co/docs/deploy-manage/tools/snapshot-and-restore/restore-snapshot
- Searchable snapshots: https://www.elastic.co/docs/deploy-manage/tools/snapshot-and-restore/searchable-snapshots

</details>
