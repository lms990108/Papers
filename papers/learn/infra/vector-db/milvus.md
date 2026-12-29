---
title: 밀버스 (Milvus)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import MilvusRoles from '@site/src/components/viz/ops/MilvusRoles';

Milvus는 벡터 검색 전용으로 만든 분산 데이터베이스입니다. 노트북의 Python 라이브러리로 시작해 같은 코드로 서버 한 대, 쿠버네티스 클러스터까지 옮겨 갈 수 있습니다. 여기서는 띄우고, 넣고, 찾고, 운영하는 순서로 다룹니다. 내부 구조와 메모리 계산은 [Milvus 구조와 메모리](../../ai/rag/operations/milvus.md)에 있습니다.

이런 상황에서 쓰입니다.

- **청크가 수억 개로 늘 때**: 검색하는 노드와 색인하는 노드를 따로 늘립니다.
- **부서나 고객사가 많을 때**: partition key로 데이터를 나눠 필요한 부분만 읽습니다.
- **메모리가 모자랄 때**: 압축 인덱스, 디스크 인덱스처럼 고를 수 있는 인덱스가 많습니다.

## 배경

벡터 1억 개를 서버 한 대에 두면 세 가지 일이 같은 자원을 두고 부딪힙니다. 새 문서를 받아 적고, 인덱스를 만들고, 검색에 답하는 일입니다. 밤에 문서를 대량으로 넣으면 인덱스를 만드느라 CPU가 가득 차고, 그 시간의 검색이 느려집니다.

<MilvusRoles />

Milvus는 이 일을 서로 다른 노드에 맡기고 원본은 S3 같은 오브젝트 스토리지에 둡니다. 색인이 밀리면 색인 노드를, 검색이 느리면 검색 노드를 늘립니다. 대신 딸린 구성요소가 생깁니다.

| 구성요소 | 맡은 일 | 사라지면 |
| --- | --- | --- |
| Milvus | 쓰기, 색인, 검색 | 요청을 처리하지 못함. 데이터는 아래 두 곳에 남음 |
| <Term>etcd</Term> | collection 목록, schema, segment 위치 같은 메타데이터 | 데이터 파일이 있어도 무엇인지 알 수 없음 |
| MinIO 또는 S3 | 벡터와 인덱스 파일 원본 | 데이터를 잃음 |
| <Term>WAL</Term>(Woodpecker, Pulsar, Kafka) | 아직 파일로 저장되지 않은 쓰기 기록 | 최근에 넣은 데이터를 잃을 수 있음 |

그래서 백업할 때는 Milvus 컨테이너가 아니라 etcd와 오브젝트 스토리지를 챙겨야 합니다.

## 띄우기

| 형태 | 어디서 | 알맞은 때 |
| --- | --- | --- |
| Lite | Python 프로세스 안. 데이터는 지정한 `.db` 경로 | 노트북 실험, 테스트 코드 |
| Standalone | 서버 한 대 | 개발 서버, 중간 규모 운영 |
| Distributed | <Term>쿠버네티스</Term> 클러스터 | 한 대로 부족할 때 |

**Lite**는 설치만 하면 됩니다.

```bash
pip install "pymilvus[milvus-lite]"
```

**Standalone**은 Docker Compose로 띄웁니다. 버전은 [릴리스 목록](https://github.com/milvus-io/milvus/releases)에서 확인해 고정합니다.

```bash
wget https://github.com/milvus-io/milvus/releases/download/<VERSION>/milvus-standalone-docker-compose.yaml -O docker-compose.yaml
```

```bash
docker compose up -d
```

`docker compose ps`를 보면 컨테이너가 세 개입니다. `milvus-standalone`이 본체이고 `milvus-etcd`와 `milvus-minio`가 위 표의 메타데이터와 파일을 맡습니다.

| 포트 | 쓰임 |
| --- | --- |
| 19530 | SDK 접속 |
| 9091 | 상태 확인 `/healthz`, <Term>Prometheus</Term> 지표 `/metrics`, 웹 화면 `/webui/` |

이 파일은 포트를 서버의 모든 주소에 엽니다. 같은 서버에서만 쓴다면 `ports`를 `127.0.0.1:19530:19530`처럼 바꿉니다. MinIO의 기본 계정 `minioadmin`도 바꿔야 합니다.

**Distributed**는 <Term>Helm</Term> chart나 Milvus Operator로 설치합니다. 설치 값이 버전마다 달라 공식 설치 문서의 해당 버전 페이지를 따릅니다.

## collection 만들고 검색하기

부서별 규정 문서를 넣고 찾는 예입니다. 먼저 연결합니다. Lite와 서버의 차이는 이 한 줄뿐입니다.

```python
from pymilvus import MilvusClient, DataType

client = MilvusClient("./demo.db")                      # Lite
# client = MilvusClient("http://<HOST>:19530", token="<USER>:<PASSWORD>")   # 서버
```

### 1. schema와 인덱스 정하기

```python
schema = MilvusClient.create_schema(auto_id=False, enable_dynamic_field=True)
schema.add_field(field_name="id", datatype=DataType.VARCHAR, max_length=64, is_primary=True)
schema.add_field(field_name="dept", datatype=DataType.VARCHAR, max_length=32)
schema.add_field(field_name="body", datatype=DataType.VARCHAR, max_length=4000)
schema.add_field(field_name="embedding", datatype=DataType.FLOAT_VECTOR, dim=1024)

index_params = client.prepare_index_params()
index_params.add_index(field_name="embedding", index_type="AUTOINDEX", metric_type="COSINE")

client.create_collection("chunks", schema=schema, index_params=index_params)
```

- `dim`은 임베딩 모델의 출력 차원과 같아야 하고, 만든 뒤에는 바꿀 수 없습니다.
- `max_length`는 글자 수가 아니라 바이트 수입니다. 한글은 UTF-8로 한 글자가 3바이트라서 4,000이면 1,333자 정도입니다.
- `enable_dynamic_field=True`면 schema에 없는 값도 함께 넣을 수 있습니다.
- `AUTOINDEX`는 인덱스 종류를 Milvus에 맡깁니다. 직접 정할 때는 `HNSW`처럼 이름을 적고 `params`를 줍니다. 종류는 [인덱스 종류 표](../../ai/rag/operations/milvus.md)에 있습니다.

`index_params`까지 넘기면 인덱스를 만들고 메모리에 올리는 load까지 이어집니다.

### 2. 넣기

```python
client.upsert("chunks", [
    {"id": "10-0", "dept": "HR", "body": "연차는 3일 전에 신청한다", "embedding": embed("연차는 3일 전에 신청한다")},
    {"id": "20-0", "dept": "IT", "body": "메신저는 사내망에서만 된다", "embedding": embed("메신저는 사내망에서만 된다")},
])
```

`embed`는 임베딩 모델을 부르는 함수입니다. `insert`는 같은 id가 있는지 확인하지 않아 재시도하면 중복이 생깁니다. <Term>upsert</Term>는 같은 id를 덮어씁니다.

### 3. 찾기

```python
hits = client.search(
    "chunks",
    data=[embed("휴가 며칠 전에 내야 해?")],
    filter='dept == "HR"',
    limit=5,
    output_fields=["body", "dept"],
)
for hit in hits[0]:
    print(hit["distance"], hit["entity"]["body"])
```

`data`가 목록인 이유는 질문 여러 개를 한 번에 보낼 수 있어서입니다. 결과도 질문별 목록이라 첫 질문의 답은 `hits[0]`입니다. `metric_type`이 `COSINE`이면 이름은 `distance`여도 값이 클수록 비슷합니다.

벡터 없이 조건만으로 볼 때는 `query`, 지울 때는 `delete`를 씁니다.

```python
client.query("chunks", filter='dept == "HR"', output_fields=["id", "body"], limit=10)
client.delete("chunks", filter='id like "10-%"')
```

## load와 consistency

관계형 DB에 없는 두 개념입니다. "넣었는데 안 나온다"는 문제는 대부분 여기서 생깁니다.

**load**는 collection을 메모리에 올리는 일입니다. 올라와 있지 않은 collection은 검색할 수 없습니다. 쓰지 않는 collection을 내리면 메모리가 돌아옵니다.

```python
client.get_load_state("chunks")
client.release_collection("chunks")   # 내리기
client.load_collection("chunks")      # 올리기
```

**consistency level**은 방금 쓴 데이터가 검색에 보일 때까지 기다릴지를 정합니다.

| 수준 | 뜻 | 쓰는 곳 |
| --- | --- | --- |
| `Strong` | 이전 쓰기가 모두 보일 때까지 기다림 | 넣고 바로 확인하는 테스트 |
| `Bounded` | 정해진 시간만큼 뒤처질 수 있음. 기본값 | 대부분의 문서 검색 |
| `Session` | 내가 쓴 것은 내게 바로 보임 | 사용자가 올린 문서를 바로 찾는 화면 |
| `Eventually` | 기다리지 않음 | 최신성이 중요하지 않을 때 |

검색할 때 `consistency_level="Strong"`을 넘기면 그 요청에만 적용됩니다.

## 부서와 고객사 나누기

부서가 수백 개면 부서마다 collection을 만들기보다 partition key를 씁니다. 필드 하나를 key로 정해 두면 Milvus가 값에 따라 데이터를 나눠 저장하고, 필터에 그 값이 있으면 해당 부분만 읽습니다.

```python
schema.add_field(field_name="dept", datatype=DataType.VARCHAR, max_length=32, is_partition_key=True)
```

나누는 방법은 collection을 만들 때 정해지므로 처음부터 고릅니다. 격리 수준을 비교한 내용은 [필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md)의 멀티테넌시 절에 있습니다.

## 운영에서 챙길 것

- **인증**: 기본은 꺼져 있습니다. 설정 파일 `milvus.yaml`의 `common.security.authorizationEnabled`를 `true`로 바꾸고, 기본 계정 `root`의 비밀번호를 `update_password`로 바로 바꿉니다.
- **백업**: 공식 도구 `milvus-backup`이 메타데이터와 데이터 파일을 함께 백업합니다. MinIO 볼륨만 복사하면 etcd의 메타데이터가 빠집니다.
- **업그레이드**: 먼저 백업합니다. 메시지 큐 종류(Woodpecker, Pulsar 등)는 업그레이드하면서 바꿀 수 없습니다.
- **지표**: `/metrics`를 Prometheus로 모으고 검색 지연, Query Node 메모리, load된 collection 수를 봅니다.
- **데이터 확인**: 웹 화면 `/webui/`나 별도로 설치하는 관리 도구 Attu를 씁니다.

## 흔한 실수

- **본문 전체를 필드에 넣습니다.** 필드도 메모리에 올라갑니다. 청크 1억 개에 본문 2KB씩이면 200GB입니다. 긴 본문은 DB나 오브젝트 스토리지에 두고 id만 넣습니다.
- **Lite로 만든 결과를 그대로 운영에 옮깁니다.** 코드는 같아도 지원하는 인덱스와 기능이 다릅니다. 성능은 서버에서 다시 잽니다.
- **문제가 생기면 `volumes` 폴더를 지우고 다시 띄웁니다.** 이 폴더가 etcd와 MinIO 데이터가 있는 곳이라 전부 사라집니다. 재시작은 `docker compose restart`로 합니다.

## 정리

1. 쓰기, 색인, 검색을 나눠 맡는 분산 벡터 DB
   - 메타데이터는 etcd, 파일은 오브젝트 스토리지
   - 구성요소가 늘어나는 대신 필요한 노드만 확장
2. Lite → Standalone → Distributed
   - 접속 주소만 바꾸면 같은 코드로 시작 가능
   - 기능과 성능은 형태마다 다시 확인
3. 검색 전에 확인할 두 가지
   - collection이 load돼 있는지
   - consistency level이 요구에 맞는지

## 퀴즈

<Quiz items={[
  {ask: '테스트 코드가 upsert 직후 search를 하는데 방금 넣은 문서가 가끔 빠집니다. 컬렉션은 load돼 있습니다. 무엇을 바꿉니까?', opts: ['인덱스를 FLAT으로 바꾼다', '컬렉션을 release했다가 다시 load한다', '그 search에 consistency_level="Strong"을 준다'], ans: 2, why: '기본값 Bounded는 조금 뒤처진 데이터를 볼 수 있습니다. Strong은 앞서 쓴 데이터가 모두 보일 때까지 기다립니다. 대신 지연이 늘어 운영 검색 전체에 켜지는 않습니다.'},
  {ask: 'Standalone 서버를 백업하려고 MinIO 볼륨만 매일 복사했습니다. 복구할 때 무엇이 문제입니까?', opts: ['etcd에 있던 collection 정보와 segment 위치가 없어 파일을 해석할 수 없다', '벡터가 압축돼 있어 열 수 없다', '문제없다. 데이터는 모두 MinIO에 있다'], ans: 0, why: 'MinIO에는 파일만 있고 그 파일이 어느 collection의 어떤 segment인지는 etcd에 있습니다. 두 곳을 함께 다루는 milvus-backup을 씁니다.'},
]} />

## 영상으로 보기

- [What is a Vector Database? Powering Semantic Search & AI Applications](https://www.youtube.com/watch?v=gl1r1XV0SLw): IBM Technology, 약 10분, 영어

<details>
<summary>더 깊이: 인덱스 직접 고르기, 참고한 문서</summary>

**HNSW를 직접 정하는 예입니다.** `M`은 점마다 잇는 이웃 수, `efConstruction`은 만들 때 살펴보는 후보 수입니다. 검색할 때는 `ef`를 줍니다. `ef`는 `limit` 이상이어야 합니다.

```python
index_params.add_index(
    field_name="embedding", index_type="HNSW", metric_type="COSINE",
    params={"M": 30, "efConstruction": 360},
)
client.search("chunks", data=[q], limit=5, search_params={"params": {"ef": 100}})
```

값이 무엇을 바꾸는지는 [ANN 알고리즘](../../ai/rag/operations/ann-algorithms.md)에서 숫자로 따라갑니다.

참고한 문서 (2026년 12월 확인, 3.0 계열 기준. 코드는 문서와 SDK 소스로 확인했고 서버에서 실행해 보지는 않았습니다)

- 설치: https://milvus.io/docs/install_standalone-docker-compose.md
- Milvus Lite: https://milvus.io/docs/milvus_lite.md
- 일관성 수준: https://milvus.io/docs/consistency.md
- partition key: https://milvus.io/docs/use-partition-key.md
- 인증: https://milvus.io/docs/authenticate.md
- 백업: https://github.com/zilliztech/milvus-backup

</details>
