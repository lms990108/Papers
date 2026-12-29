---
title: 큐드런트 (Qdrant)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import FilterModes from '@site/src/components/viz/ops/FilterModes';

Qdrant는 필터가 붙은 벡터 검색에 초점을 둔 전용 벡터 DB입니다. 컨테이너 하나로 뜨고 etcd나 오브젝트 스토리지 같은 딸린 구성요소가 없어, 전용 벡터 DB를 처음 들일 때 시작하기 쉽습니다.

이런 상황에서 쓰입니다.

- **조건을 걸고 찾을 때**: "인사팀 문서 중 2026년 이후 것"처럼 필터와 벡터 검색을 함께 씁니다.
- **작은 팀이 직접 운영할 때**: 서버 한 대에서 시작하고 필요하면 노드를 늘립니다.
- **에이전트의 기억 저장소**: 대화 요약을 벡터로 넣고 사용자별로 걸러 찾습니다.

## 문제점

사내 문서 100만 개에서 인사팀 문서는 1,000개, 전체의 0.1%입니다. "인사팀 문서 중에서 휴가 규정과 가까운 5개"를 찾는데, 먼저 전체에서 가까운 100개를 뽑고 그다음 부서를 거르면 어떻게 될까요. 부서와 상관없이 고르게 섞여 있다면 100개 중 인사팀 문서는 평균 100 × 0.001 = 0.1개입니다. 5개를 달라고 했는데 빈 결과가 옵니다.

필터를 언제 적용하는지에 따라 결과가 달라집니다.

<FilterModes />

Qdrant는 가까운 벡터를 따라가는 도중에 조건을 확인합니다. 필터에 쓸 값으로 인덱스를 만들어 두면 같은 값을 가진 점끼리 그래프에 길을 더 놓고, 조건에 맞는 점이 적으면 그 점들만 직접 비교하는 쪽으로 바꿉니다. 자세한 비교는 [필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md)에 있습니다.

## 띄우기

```bash
docker run -d --name qdrant -p 127.0.0.1:6333:6333 -p 127.0.0.1:6334:6334 -v "$(pwd)/qdrant_storage:/qdrant/storage:z" qdrant/qdrant:<VERSION>
```

- `-v`로 연결한 폴더에 데이터가 남습니다. 빼면 컨테이너를 지울 때 데이터도 사라집니다.
- `127.0.0.1:`을 붙여 같은 서버에서만 접속하게 했습니다. Qdrant는 기본 설정에 인증이 없습니다.

| 포트 | 쓰임 |
| --- | --- |
| 6333 | REST API, 웹 화면 `/dashboard`, 상태 `/healthz`·`/readyz`, 지표 `/metrics` |
| 6334 | gRPC. 대량으로 넣을 때 빠름 |
| 6335 | 클러스터 노드끼리의 통신 |

외부에서 접속해야 하면 API key를 켜고 TLS를 앞에 둡니다. key는 환경 변수 `QDRANT__SERVICE__API_KEY`로 넣고, 클라이언트는 `api-key` 헤더로 보냅니다. TLS가 없으면 이 key가 네트워크에 그대로 보입니다.

## collection 만들고 검색하기

Qdrant의 데이터 한 건은 **point**입니다. id, 벡터, 그리고 **payload**라는 JSON으로 이뤄집니다. payload에는 정해진 틀이 없어 아무 값이나 넣을 수 있습니다.

### 1. collection과 payload 인덱스

```python
from qdrant_client import QdrantClient, models

client = QdrantClient(url="http://localhost:6333")   # 시험용은 QdrantClient(":memory:")

client.create_collection(
    collection_name="chunks",
    vectors_config=models.VectorParams(size=1024, distance=models.Distance.COSINE),
)
client.create_payload_index("chunks", field_name="dept", field_schema=models.PayloadSchemaType.KEYWORD)
```

필터에 쓸 필드의 인덱스는 **데이터를 넣기 전에** 만듭니다. 그래프를 만들 때 이 값을 보고 길을 더 놓기 때문입니다. 나중에 만들면 필터는 동작하지만 이미 만든 그래프에는 그 길이 없습니다.

### 2. 넣기

```python
import uuid

def point_id(doc_id, seq):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"{doc_id}-{seq}"))

client.upsert("chunks", wait=True, points=[
    models.PointStruct(
        id=point_id(10, 0),
        vector=embed("연차는 3일 전에 신청한다"),
        payload={"doc_id": 10, "dept": "HR", "body": "연차는 3일 전에 신청한다"},
    ),
])
```

id는 0 이상의 정수나 UUID만 됩니다. `"10-0"` 같은 문자열은 쓸 수 없어서, 위처럼 문서 번호와 순서로 늘 같은 UUID를 만들어 씁니다. 같은 문서를 다시 넣으면 같은 id라 덮어씁니다.

`wait=True`는 넣은 데이터가 검색에 반영될 때까지 기다립니다. `False`면 받았다는 답만 먼저 와서 대량으로 넣을 때 빠르지만, 바로 검색하면 안 보일 수 있습니다.

### 3. 찾기

```python
hits = client.query_points(
    "chunks",
    query=embed("휴가 며칠 전에 내야 해?"),
    query_filter=models.Filter(must=[
        models.FieldCondition(key="dept", match=models.MatchValue(value="HR")),
    ]),
    limit=5,
    with_payload=True,
).points

for hit in hits:
    print(hit.score, hit.payload["body"])
```

조건은 세 묶음으로 적습니다. `must`는 모두 맞아야 하고, `should`는 하나라도 맞으면 되고, `must_not`은 맞으면 뺍니다.

벡터 없이 조건만으로 훑을 때는 `scroll`, 지울 때는 `delete`입니다.

```python
hr = models.Filter(must=[models.FieldCondition(key="dept", match=models.MatchValue(value="HR"))])

points, next_offset = client.scroll("chunks", scroll_filter=hr, limit=100)
client.count("chunks", count_filter=hr)
client.delete("chunks", points_selector=models.FilterSelector(filter=hr))
```

`scroll`은 한 번에 `limit`개씩 주고 다음 시작점을 `next_offset`으로 알려 줍니다. `None`이 올 때까지 되풀이하면 전체를 읽습니다. `delete`는 되돌릴 수 없으니 같은 필터로 `count`를 먼저 확인합니다.

## 인덱스는 언제 만들어지나

넣은 데이터는 먼저 <Term>WAL</Term>에 적히고 <Term>segment</Term>에 들어갑니다. segment가 작을 때는 HNSW 그래프를 만들지 않고 전부 비교합니다. 적은 양은 전부 비교해도 빠르기 때문입니다. 기준은 `indexing_threshold`이고 기본값은 10,000KB입니다.

1024차원 벡터로 계산하면 이렇습니다.

```text
벡터 하나   1024차원 × 4바이트 = 4,096바이트 = 4KB
기준 도달   10,000KB ÷ 4KB     = 2,500개
```

segment 하나에 약 2,500개가 넘으면 뒤에서 그래프를 만들기 시작합니다. 대량으로 넣은 직후 검색이 느리다면 그래프를 만드는 중일 수 있습니다. 상태는 이렇게 봅니다.

```python
info = client.get_collection("chunks")
print(info.status, info.points_count, info.indexed_vectors_count)
```

`status`가 `green`이면 최적화가 끝난 상태이고 `yellow`면 진행 중입니다.

## 여러 대로 늘리기

| 설정 | 뜻 | 주의할 점 |
| --- | --- | --- |
| `shard_number` | collection을 몇 조각으로 나눌지 | 만들 때 정함. 노드를 늘릴 계획이면 여유 있게 |
| `replication_factor` | 조각마다 복사본 수 | 기본값 1. 노드 하나가 죽으면 그 조각을 읽지 못함 |

오픈소스판은 노드를 추가해도 shard를 자동으로 옮기지 않습니다. 클러스터 API로 직접 옮겨야 새 노드가 일을 나눠 맡습니다. 자동 재배치는 Qdrant Cloud의 기능입니다.

## 운영에서 챙길 것

- **백업**: snapshot은 노드마다, collection마다 만듭니다. 노드가 세 대면 세 대에서 각각 만들어야 전체가 됩니다. 복구할 때는 같은 minor 버전이나 바로 다음 minor 버전이어야 합니다.
- **메모리**: 벡터를 디스크에 두고 압축한 벡터만 메모리에 두는 구성이 가능합니다. 원리는 [양자화 실무](../../ai/rag/operations/quantization.md)에 있습니다.
- **쿠버네티스**: 공식 <Term>Helm</Term> chart가 있지만 커뮤니티 지원입니다. 파드가 다시 떠도 데이터가 남도록 <Term>PVC</Term>를 붙입니다.
- **지표**: `/metrics`를 <Term>Prometheus</Term>로 모으고 검색 지연, 메모리, collection 상태를 봅니다.

## 흔한 실수

- **고객사마다 collection을 만듭니다.** collection마다 고정 비용이 있어 수천 개가 되면 메모리가 낭비됩니다. 한 collection에 두고 `tenant_id`로 거릅니다.
- **필터 필드에 인덱스를 만들지 않습니다.** 결과는 나오지만 점마다 payload를 읽어 확인하느라 느립니다.
- **옛 예제의 `search`, `on_disk`를 그대로 씁니다.** 지금은 검색이 `query_points`로 합쳐졌고, 저장 위치 설정도 바뀌었습니다. 클라이언트와 서버 버전을 맞추고 그 버전의 문서를 봅니다.

## 정리

1. point = id + 벡터 + payload
   - id는 정수나 UUID. 문서 번호로 만들면 다시 넣어도 덮어씀
   - payload는 틀이 없는 JSON
2. 필터가 붙은 검색
   - 필터 필드의 payload 인덱스를 데이터보다 먼저 생성
   - 맞는 점이 적으면 그 점만 직접 비교
3. 운영
   - 기본 설정에 인증 없음. API key와 TLS
   - `shard_number`는 만들 때 결정, snapshot은 노드마다

## 퀴즈

<Quiz items={[
  {ask: '문서 200만 개를 다 넣은 뒤에야 dept에 payload 인덱스를 만들었습니다. 어떤 상태입니까?', opts: ['필터 검색이 오류를 낸다', '필터는 빨라지지만, 이미 만든 그래프에는 dept를 고려한 연결이 없다', '먼저 만든 것과 완전히 같다'], ans: 1, why: 'payload 인덱스는 나중에 만들어도 조건 확인에 쓰입니다. 다만 같은 값끼리 이어 주는 추가 연결은 그래프를 만들 때 생기므로, 그래프를 다시 만들어야 효과를 다 봅니다.'},
  {ask: '노드 3대 클러스터에 replication_factor 1로 collection을 만들었습니다. 노드 한 대가 꺼지면 어떻게 됩니까?', opts: ['그 노드에 있던 shard의 데이터를 읽지 못한다', '다른 노드가 복사본으로 답한다', 'shard가 자동으로 다른 노드에 다시 만들어진다'], ans: 0, why: '1은 원본 하나뿐이라는 뜻입니다. 노드 한 대의 장애를 견디려면 2 이상으로 둡니다.'},
]} />

## 영상으로 보기

- [Getting Started with Qdrant](https://www.youtube.com/watch?v=LRcZ9pbGnno): Qdrant, 약 24분, 영어

<details>
<summary>더 깊이: REST로 같은 일 하기, 참고한 문서</summary>

SDK 없이 확인할 때는 `curl`을 씁니다.

```bash
curl -s http://localhost:6333/collections/chunks
```

```bash
curl -s -X POST http://localhost:6333/collections/chunks/points/count -H 'Content-Type: application/json' -d '{"filter":{"must":[{"key":"dept","match":{"value":"HR"}}]},"exact":true}'
```

```bash
curl -s -X POST http://localhost:6333/collections/chunks/snapshots
```

참고한 문서 (2026년 12월 확인, 1.21 기준. 코드는 문서와 SDK 소스로 확인했고 서버에서 실행해 보지는 않았습니다)

- 시작하기: https://qdrant.tech/documentation/quickstart/
- payload와 필터: https://qdrant.tech/documentation/concepts/filtering/
- 인덱스: https://qdrant.tech/documentation/concepts/indexing/
- 분산 배포: https://qdrant.tech/documentation/guides/distributed_deployment/
- 보안: https://qdrant.tech/documentation/guides/security/
- snapshot: https://qdrant.tech/documentation/concepts/snapshots/

</details>
