---
title: 필터 검색·하이브리드·멀티테넌시 (filtered and hybrid search)
sidebar_position: 7
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import FilterModes from '@site/src/components/viz/ops/FilterModes';
import FilteredSearchRecallLoss from '@site/src/components/viz/ops/FilteredSearchRecallLoss';
import FilteredSearchRrf from '@site/src/components/viz/ops/FilteredSearchRrf';
import RrfScoreBoard from '@site/src/components/viz/ops/RrfScoreBoard';
import Term from '@site/src/components/Term';

필터 검색은 "tenant가 A이고 권한이 맞는 문서 중에서 질문과 가까운 k개"처럼 조건을 걸고 <Term>벡터 검색</Term>을 하는 일입니다. 하이브리드 검색은 키워드(<Term>BM25</Term>)와 벡터 검색을 합쳐 한 목록으로 만드는 일입니다. 두 기능 모두 인덱스 설계와 운영 비용에 영향을 줍니다.

- **tenant_id, 권한(<Term>ACL</Term>), 날짜 필터**: 거의 모든 서비스형 RAG가 거는 조건입니다. 걸자마자 <Term k="인덱스 recall">recall</Term>이 무너지거나 느려지는 일이 흔합니다.
- **멀티테넌시**: 고객사나 사용자가 수만 명일 때 컬렉션을 어떻게 나눌지 정해야 합니다.
- **hybrid 설정**: `rrf`, `fusion`, `alpha`, `RRFRanker` 같은 옵션을 제품마다 다른 이름으로 나옵니다.
- **<Term>에이전트</Term> 도구 설계**: 에이전트가 검색 도구를 호출할 때 누구의 권한으로 어떤 필터를 걸지 정해야 합니다.

<Term>ANN</Term> 인덱스 자체의 메모리와 디스크 특성은 [ANN 알고리즘](./ann-algorithms.md)에서 다뤘습니다. hybrid의 개념과 RRF의 기본은 [고급 RAG](../advanced-rag.md)에 있어서, 이 문서는 구현과 운영(인덱스를 몇 개 두는지, 어디서 합치는지, 비용)을 봅니다.

## 한계

ANN 인덱스는 "전체에서 가장 가까운 k개"를 빨리 찾도록 만들어졌습니다. 서비스에서는 조건이 붙습니다. 고객사 A의 문서만, 이 사용자가 읽을 수 있는 문서만, 최근 1년 문서만 찾아야 합니다.

먼저 평소처럼 질문과 가까운 후보를 받고 조건에 맞는 것만 남기면 됩니다. 이를 post-filter라고 합니다. 여기서 k는 돌려받고 싶은 결과 개수(아래에서는 10개)이고, 통과율은 문서 전체 중 조건을 통과하는 비율입니다. 아래 그림은 같은 질문을 통과율 10%와 1%에서 처리합니다.

<FilteredSearchRecallLoss />

그림 위쪽은 통과율 10%에서 인덱스가 후보 40개를 돌려준 경우입니다. 후보 중 조건을 통과하는 비율이 곧 통과율이라 평균 4개만 남고 결과 10개 중 6자리가 빕니다. pgvector 문서가 드는 예도 같습니다(조건이 행의 10%와 일치하고 후보 수 `hnsw.ef_search` 기본값이 40). 그림 아래쪽은 통과율 1%에서 후보를 100개로 늘려도 평균 1개입니다.

후보 \(N\)개 중 평균 \(N \times \text{통과율}\)개가 남으므로 k개를 채우려면 \(N = k \div \text{통과율}\)이 필요합니다. 통과율 1%에서 k=10이면 10 ÷ 0.01 = 1,000개입니다. 통과율이 낮은 질의는 후보를 늘려야 하고 늘리면 느려집니다. 반대로 조건에 맞는 문서를 먼저 추려 놓고 전부 비교(pre-filter)하면 통과 수가 많을 때 전수 스캔으로 되돌아갑니다. 먼저 제품들이 이 두 극단 사이를 어떻게 푸는지 봅니다.

## 필터를 거는 세 가지 방식

| 방식 | 순서 | 장점 | 문제 |
| --- | --- | --- | --- |
| post-filter | ANN 검색 후 필터 | 구현이 단순 | 통과율이 낮으면 결과가 k보다 적음 |
| pre-filter | 필터 후 전수 비교 | 결과가 정확하고 k개를 채움 | 통과 수가 많으면 전수 스캔이 됨 |
| in-graph(filterable) | 그래프를 따라가며 필터를 확인 | 둘의 중간. 필터에 맞는 노드만 결과에 넣음 | 통과율이 아주 낮으면 그래프가 끊겨 recall이 떨어지거나 느려짐 |

아래 그림은 점 100개로 세 방식을 같은 질문(보라 Q)에서 나란히 비교합니다. 파랑 점은 필터를 통과한 점이고 회색 점은 통과하지 못한 점입니다. 주황 테두리는 방식이 실제로 검사한 점이고, 초록은 결과로 반환된 점입니다. k는 3, post-filter의 후보 수는 10입니다. 그림은 통과율 10%에서 결과가 나온 상태로 열립니다.

<FilterModes />

통과율을 50%, 5%로 바꾸고 재생을 눌러 세 방식이 점을 검사하는 과정을 비교해 보세요.

1억 × 1024 시나리오에서 테넌트가 1만 곳이고 크기가 같다면 테넌트 하나는 1억 ÷ 1만 = 1만 벡터이고 통과율은 1만 ÷ 1억 = 0.01%(0.0001)입니다.

- post-filter: k=10을 얻으려면 평균 후보 10 ÷ 0.0001 = 10만 개가 필요합니다. 인덱스에서 그만큼 꺼내는 것은 부담입니다.
- pre-filter: 1만 개 × 4,096B = 40,960,000B, 약 41MB를 읽고 곱셈 1만 × 1024 = 10,240,000, 약 1,024만 번이면 끝납니다. 질의 하나로는 가볍습니다.

그래서 통과율이 아주 낮을 때는 전수 비교가 낫고, 높을 때는 post-filter로 충분합니다. 가운데 구간에서 in-graph 방식이 필요합니다. 제품들은 이 전환을 자동으로 하거나 옵션으로 둡니다.

## 제품은 필터를 어떻게 처리하나

아래는 공식 문서에서 확인한 내용입니다. 버전에 따라 바뀌므로 쓰는 버전의 문서를 다시 확인합니다.

| 제품 | 방식 | 확인한 설정과 값 |
| --- | --- | --- |
| Qdrant | filterable <Term>HNSW</Term>. 인덱스한 payload 필드의 같은 값을 가진 점끼리 그래프에 추가 간선을 만듦 | query planner가 세그먼트마다 일치 수를 추정해 `full_scan_threshold`(기본 10,000KB, 1024차원에서 약 2,500벡터) 이하면 전수 비교 |
| Qdrant ACORN | 이웃의 이웃(2 hop)까지 확인 | v1.16.0+, 기본 꺼짐, `max_selectivity` 기본 0.4. 문서는 일반적으로 2~10배 느리다고 설명 |
| Weaviate | <Term>역색인</Term>으로 allow list를 만들어 HNSW에 전달 | `filterStrategy` 기본 `acorn`(v1.34부터 기본), `flatSearchCutoff` 기본 40000개 |
| <Term>Elasticsearch</Term> | `knn` 안의 `filter`는 검색 중에 적용되어 k개를 보장 | <Term>Lucene</Term>이 세그먼트별로 brute force로 전환하는 조건 두 가지(필터 일치 수가 후보 수 이하, 또는 그래프 방문 수가 일치 수 초과). 9.1 이후 생성 인덱스는 ACORN 기본(Preview) |
| pgvector | 근사 인덱스를 훑은 뒤 필터 | `hnsw.iterative_scan`(`strict_order`, `relaxed_order`), `hnsw.max_scan_tuples` 기본 20000. v0.8.0부터 |
| <Term>Milvus</Term> | 요청마다 `expr` 필터 | hybrid 문서에서 `AnnSearchRequest`마다 `expr`을 둘 수 있음. 내부 동작은 버전별 확인 필요 |

주의할 점이 몇 가지 있습니다.

- Elasticsearch는 `knn` 밖에 `bool` 쿼리의 `filter`를 두면 post-filter가 되어 k개보다 적게 나올 수 있습니다. 공식 문서가 이 차이를 경고합니다. 필터는 `knn` 안에 넣습니다.
- Qdrant의 추가 간선은 필드별로 만들어집니다. 필터를 두세 개 겹쳐 거는 질의에서는 recall이 떨어질 수 있어 ACORN이 나왔다고 문서가 설명합니다.
- pgvector에서 `ef_search`를 올려 해결할 수도 있지만, 통과율이 낮으면 iterative scan을 켜는 쪽이 간단합니다.

```sql
-- pgvector: 필터가 걸린 근사 검색
CREATE INDEX ON chunks USING hnsw (embedding vector_cosine_ops);
SET hnsw.iterative_scan = strict_order;   -- 결과가 모자라면 인덱스를 더 훑음
SET hnsw.max_scan_tuples = 20000;         -- 훑는 상한(기본값)

SELECT id FROM chunks
WHERE tenant_id = 't42'
ORDER BY embedding <=> '[0.1, 0.2, 0.3]' LIMIT 10;
```

`<=>`는 코사인 거리 연산자라서 `ORDER BY ... LIMIT 10`은 질문과 가장 가까운 10개를 뜻합니다.

## 통과율과 payload 인덱스

통과율은 필터를 통과하는 점(벡터 한 건)의 비율, 곧 통과 수 ÷ 전체입니다. 제품 문서는 selectivity(선택도)라고 부릅니다. 앞의 계산대로 이 값이 전략을 가릅니다.

| 통과율 | 상황 | 보통 알맞은 처리 |
| --- | --- | --- |
| 50% 이상 | 거의 다 통과 | post-filter, 후보를 조금 더 받음 |
| 1~50% | 중간 | in-graph 필터. 후보 수를 올려 recall을 맞춤 |
| 매우 낮음 | 작은 테넌트 | 일치 점만 전수 비교, 또는 테넌트를 인덱스 단위로 분리 |

구간 경계는 데이터와 제품마다 다릅니다. 위 표는 설명용 구분이고, 본인 데이터로 재서 정합니다.

제품이 통과율을 추정하려면 필터 필드에 스칼라 인덱스가 있어야 합니다(Qdrant는 payload 인덱스라 부르고 payload는 점에 붙는 JSON 메타데이터입니다). 없으면 점마다 필드를 읽어 검사합니다. 공식 문서가 권하는 점은 다음과 같습니다.

- Qdrant: 필터에 쓰는 필드에 payload 인덱스를 만들고, 데이터를 넣기 전에 만듭니다. 나중에 만들어도 필터는 동작하지만 filterable HNSW의 추가 간선은 인덱스를 다시 빌드해야 생깁니다.
- Milvus: partition key 필드에 `INVERTED` 같은 스칼라 인덱스를 만들어 전체 스캔을 피하라고 합니다.
- pgvector: 필터 컬럼에 B-tree를 만들면 통과 수가 적을 때 정확한 검색이 빠릅니다. 값이 몇 종류뿐이면 부분 인덱스, 값이 많으면 파티셔닝을 씁니다.

Qdrant에서 payload 인덱스를 만드는 요청은 이렇습니다.

```json
PUT /collections/chunks/index
{ "field_name": "tenant_id", "field_schema": "keyword" }
```

## 멀티테넌시

테넌트(고객사, 사용자, 팀)가 여럿일 때 데이터를 나누는 방식은 세 가지입니다. 테넌트 수와 크기 분포가 선택을 좌우합니다.

| 방식 | 설명 | 장점 | 한계 |
| --- | --- | --- | --- |
| 테넌트별 컬렉션 | 테넌트마다 컬렉션(인덱스)을 따로 둠 | 격리가 강하고 삭제가 쉬움 | 수만 개면 컬렉션 오버헤드가 폭증 |
| 한 컬렉션 + tenant 필터 | 모든 테넌트를 한곳에 두고 `tenant_id`로 거름 | 테넌트 수가 늘어도 컬렉션 수 고정 | 격리가 약하고 필터 성능에 의존. 큰 테넌트가 다른 테넌트에 영향 |
| 파티션·샤드 라우팅 | 테넌트(또는 해시)를 샤드나 파티션에 매핑하고 질의를 그쪽으로만 보냄 | 필터 없이 일부만 스캔 | 샤드 수 한도와 운영 복잡도 |

제품별 확인한 내용입니다.

- Qdrant: 컬렉션마다 오버헤드가 있어 컬렉션당 테넌트 방식은 피하라고 권합니다. Qdrant Cloud는 클러스터당 기본 1,000개 컬렉션 상한이 있습니다. 한 컬렉션에서는 tenant 필드에 `is_tenant: true`를 둔 keyword 인덱스(v1.11.0+)를 만들면 같은 테넌트의 점을 함께 저장합니다.

```json
PUT /collections/chunks/index
{ "field_name": "tenant_id", "field_schema": { "type": "keyword", "is_tenant": true } }
```

  테넌트가 많고 비슷한 크기라면 이 방식입니다. 큰 테넌트가 섞여 있으면 사용자 정의 샤딩(v1.7.0+)으로 테넌트마다 shard key를 두고, 작은 테넌트와 큰 테넌트가 섞이면 tiered multitenancy(v1.16.0+)로 작은 테넌트는 기본 샤드에, 커진 테넌트는 전용 샤드로 승격합니다. 문서는 승격 기준으로 약 20,000 points를, 전용 샤드는 클러스터당 약 1,000개 미만을 제안합니다.
- Milvus: 문서가 네 단계를 비교합니다. database는 기본 최대 64개, collection은 기본 65,536개(`maxCollectionNum`), partition은 컬렉션당 최대 1,024개, partition key는 수백만 테넌트까지입니다. partition key는 확장성이 가장 크지만 격리가 가장 약하고 hot/cold 처리가 아직 없다고 설명합니다. `partitionkey.isolation`을 켜면 key 그룹마다 별도 인덱스를 만들지만 HNSW에서만 되고 필터에 key 값이 정확히 하나여야 합니다.
- Weaviate: 테넌트마다 샤드 하나를 줍니다. 노드당 활성 샤드 5만 개 이상이 가능하다고 하고, 테넌트 삭제는 샤드 삭제라 다른 테넌트에 영향이 없습니다. 상태는 `ACTIVE`, `INACTIVE`, `OFFLOADED`가 있어 안 쓰는 테넌트를 내릴 수 있습니다.

앞의 테넌트 1만 곳 시나리오로 보면, 컬렉션으로 나누면 컬렉션이 1만 개로 Qdrant Cloud 기본 상한(1,000개)의 10배입니다. 한 컬렉션에 두면 테넌트 하나가 1만 벡터라서 질의 하나가 앞에서 본 pre-filter 계산(약 41MB 읽기) 안팎으로 끝납니다.

| 테넌트 분포 | 알맞은 시작점 |
| --- | --- |
| 수십 곳, 크기가 크고 격리 요구가 강함 | 테넌트별 컬렉션 또는 database |
| 수만 곳, 대부분 작고 비슷함 | 한 컬렉션 + tenant 필터와 tenant 인덱스 |
| 소수의 큰 테넌트 + 다수의 작은 테넌트 | 큰 테넌트는 전용 샤드나 컬렉션, 나머지는 공용 컬렉션 |

제품별 차이와 지원 범위는 [벡터 DB 선택](./vector-db-comparison.md)에서 비교합니다.

## 권한 필터는 검색 단계에서 건다

문서마다 접근 가능한 그룹을 `acl_groups` 같은 필드로 저장하고, 질의 때 사용자의 그룹을 필터로 겁니다.

```json
POST /collections/chunks/points/query
{
  "query": [0.1, 0.2, 0.3],
  "filter": { "must": [
    { "key": "tenant_id",  "match": { "value": "t42" } },
    { "key": "acl_groups", "match": { "any": ["g1", "g7"] } }
  ] },
  "limit": 10
}
```

이 조건은 에이전트나 <Term>LLM</Term>이 정하는 값이 아니고, 로그인한 사용자 정보에서 서버가 채웁니다. 이유는 두 가지입니다.

- 검색 결과가 <Term>prompt</Term>에 들어간 순간 모델은 그 내용을 볼 수 있습니다. 나중에 "이 문서는 사용자가 못 보니 쓰지 마"라고 시켜도 <Term>prompt injection</Term>이나 단순 실수로 새어 나갈 수 있습니다. LLM은 데이터와 지시를 구분하지 못한다는 점은 [에이전트 보안](../../agent/agent-security.md)에서 다룹니다.
- 에이전트가 검색 도구의 인자로 `tenant_id`를 직접 넘기게 만들면, 조작된 입력으로 다른 테넌트의 값을 넣을 수 있습니다. 도구 안에서 서버가 사용자 세션의 값으로 덮어씁니다.

필터가 너무 좁아 결과가 0건이면 그대로 0건을 돌려줍니다. 권한 때문에 비는 것을 "필터를 풀어서 다시 검색"으로 처리하면 같은 문제가 생깁니다. 권한이 바뀌었을 때 문서의 `acl_groups` 갱신이 인덱스에 반영되는 시점도 확인해 둡니다.

## 하이브리드 검색: 구현과 운영

키워드(BM25)는 질문의 단어가 문서에 있는지 봅니다. 밀집 벡터는 뜻이 가까운지 봅니다. 오류 코드나 고유명사는 키워드가, 바꿔 말한 질문은 벡터가 잘 찾습니다. 둘을 합치는 이유는 [고급 RAG](../advanced-rag.md)와 [검색](../retrieval.md)에 있고, 여기서는 합치는 방법을 봅니다.

### 점수를 합칠 때 생기는 문제

BM25 점수는 상한이 없고(예: 12.4), <Term>코사인 유사도</Term>는 보통 0~1입니다(예: 0.83). 두 값을 더하면 BM25가 결과를 지배합니다. 해결책은 두 가지입니다.

**RRF(Reciprocal Rank Fusion)**는 점수 대신 순위를 씁니다.

\[
\mathrm{RRF}(d) = \sum_{r} \frac{1}{k + \mathrm{rank}_r(d)}
\]

\(d\)는 문서, \(r\)은 BM25 목록이나 벡터 목록 같은 각 검색 결과, \(\mathrm{rank}_r(d)\)는 그 목록에서 \(d\)의 순위(1등이 1)입니다. \(k\)는 상위권 순위 사이의 점수 차를 완만하게 만드는 상수입니다.

\(k\)=60으로 계산해 봅니다. BM25 목록이 c7, c3, c9 순이고 벡터 목록이 c3, c5, c7 순입니다. 아래 그림에서 왼쪽이 BM25 목록, 오른쪽이 벡터 목록이고, 같은 색 선이 같은 문서를 가운데 칸으로 잇습니다. 칸 안의 1/61 같은 값이 그 순위에서 받는 몫입니다.

<FilteredSearchRrf />

그림의 값을 문서별로 합친 계산입니다. 한 목록에만 있는 문서는 그 목록의 항만 받습니다.

<RrfScoreBoard />

점수 스케일을 신경 쓰지 않아도 되는 것은 RRF의 장점입니다. 다만 점수 차이가 크게 난 정보는 버립니다.

**가중 합**은 점수를 먼저 같은 범위(0~1)로 맞춘 뒤 `alpha` 등으로 섞습니다. 범위를 맞추는 일이 정규화입니다. 예를 들어 BM25 점수가 12.4, 8.0, 3.1이면 가장 높은 값을 1, 가장 낮은 값을 0으로 두고 나머지를 비례해 놓습니다. 8.0은 (8.0 − 3.1) ÷ (12.4 − 3.1) = 0.53이 됩니다. 이렇게 맞춘 두 점수를 \(\alpha \times \text{벡터} + (1 - \alpha) \times \text{BM25}\)로 섞으면, \(\alpha = 0.7\)일 때 벡터 1, BM25 0.53인 문서는 0.7 × 1 + 0.3 × 0.53 = 0.86입니다. Weaviate의 `relativeScoreFusion`(v1.24부터 기본)이 대표입니다. `alpha`가 1이면 벡터만, 0이면 키워드만 씁니다. Qdrant의 `dbsf`는 점수를 평균과 표준편차로 정규화합니다. 통계가 검색된 상위 k개에서 나오므로 순위가 불안정하면 prefetch `limit`을 올리라고 문서가 안내합니다. 정규화가 후보 구성에 영향을 받는 점이 RRF와 다릅니다.

### 희소 벡터

BM25 대신 학습한 <Term>희소 벡터</Term>(SPLADE 계열)를 쓰기도 합니다. 단어 일치를 유지하면서 문서에 없던 연관 단어를 점수에 넣는 용어 확장이 특징입니다. Qdrant 글에 따르면 희소 벡터는 약 30,000 차원 중 문서당 0이 아닌 값이 20~200개입니다. 같은 글의 추정 방식(항목 100개, 항목당 8B. 항목 하나는 차원 번호와 값의 쌍)을 공통 시나리오에 적용하면 1억 × 100 × 8B = 80GB로, 밀집 409.6GB의 5분의 1 수준입니다. 이 값은 추정이고 실제는 모델과 제품 저장 형식에 따릅니다.

Qdrant가 2024년에 낸 BM42는 이름을 자주 봅니다. 해당 글은 이후 벤치마크 평가 스크립트 오류로 수치를 고쳤고, BM42가 다른 벤더의 BM25 구현보다 낫지 않다고 밝히며 실험적 접근이라고 적습니다. 도입 근거로 삼지 않습니다.

### 제품별 구현

| 제품 | 결합 방법 | 확인한 이름과 값 |
| --- | --- | --- |
| Elasticsearch | `rrf` retriever | `rank_constant` 기본 60, `rank_window_size` 기본은 요청의 `size`. 공식 문서가 hybrid에 RRF를 권장 |
| Qdrant | Query API의 `prefetch` + `fusion` | `rrf`, `dbsf`(v1.11+). RRF의 `k`는 v1.16+, `weights`는 v1.17+. 기본 k가 ES와 달라 명시 권장 |
| Milvus | `hybrid_search()` | `AnnSearchRequest`를 필드마다 만들고 `RRFRanker`나 `WeightedRanker`로 결합. 벡터 필드마다 인덱스 하나 |
| Weaviate | `hybrid` 쿼리 | `alpha`, `fusion_type`(`relativeScoreFusion` 기본, `rankedFusion`) |
| pgvector | SQL에서 직접 | `tsvector`와 `ts_rank_cd`로 키워드 쪽을 만들고 RRF나 <Term>cross-encoder</Term>로 합침 |

pgvector의 `ts_rank_cd`는 BM25와 다른 점수입니다. Postgres 전문 검색은 BM25 인덱스를 기본으로 제공하지 않습니다.

```json
GET chunks/_search
{
  "retriever": { "rrf": {
    "retrievers": [
      { "standard": { "query": { "match": { "text": "ERR-4021" } } } },
      { "knn": { "field": "embedding", "query_vector": [0.1, 0.2, 0.3],
                 "k": 50, "num_candidates": 100,
                 "filter": { "term": { "tenant_id": "t42" } } } }
    ],
    "rank_window_size": 50,
    "rank_constant": 60
  } }
}
```

### 운영에서 정할 것

- **인덱스 수**: 하이브리드는 키워드용(역색인)과 벡터용(HNSW 등)을 모두 가집니다. Milvus는 벡터 필드마다 인덱스가 하나라 필드가 늘면 메모리도 그만큼 늘어납니다. 용량은 [용량 산정](./capacity-planning.md)에서 필드별로 더합니다.
- **결합 위치**: DB 안에서 합치면(위 표의 `rrf`, `prefetch`, `hybrid_search`) 요청 한 번으로 끝나고 코드가 짧습니다. 애플리케이션에서 합치면 두 DB를 섞거나 가중치를 자유롭게 바꿀 수 있지만 요청이 두 번이고 합치는 코드를 직접 유지합니다.
- **후보 수**: 각 검색이 가져오는 후보(`rank_window_size`, prefetch `limit`)가 작으면 두 목록이 겹치지 않아 결합 효과가 줄고, 크면 비용이 늡니다. 실제 질문으로 재서 정합니다.
- **비용**: 질의마다 검색이 두 번 돌고 둘 중 느린 쪽이 지연을 정합니다. 뒤에 <Term>reranker</Term>가 있으면 후보가 많아져 reranker 비용도 늡니다([임베딩·리랭커 서빙](./embedding-reranker-serving.md)).
- **필터는 양쪽에 모두**: tenant와 ACL 필터는 키워드 검색과 벡터 검색에 모두 걸려야 합니다. 한쪽에만 걸면 다른 쪽이 권한 없는 문서를 후보에 넣습니다. 제품에서 하위 검색마다 필터가 적용되는지 확인합니다.

## 정리

1. 필터는 ANN 인덱스의 recall과 지연을 흔듦
   - post-filter는 통과율이 1%이고 후보가 100개면 평균 1개
   - 통과율이 매우 낮으면 전수 비교가 낫고 가운데 구간은 in-graph 필터
2. 통과율을 알려면 필터 필드에 스칼라 인덱스가 필요
   - Qdrant는 데이터를 넣기 전에 만들 것을 권장
   - 필터를 겹치면 recall이 떨어질 수 있어 ACORN 같은 보완이 나옴
3. 멀티테넌시는 테넌트 수와 크기로 정함
   - 수만 테넌트를 컬렉션으로 나누면 컬렉션 수가 한도를 넘음
   - 큰 테넌트는 전용 샤드나 컬렉션으로 분리
4. 권한 필터는 검색 쿼리에 서버가 넣음
   - LLM에게 검색 후 권한 판단을 맡기지 않음
   - 하이브리드의 두 검색 모두에 필터를 적용
5. hybrid는 순위로 합치거나 점수를 정규화해 합침
   - RRF는 스케일 문제가 없고, 가중 합은 정규화가 필요

## 퀴즈

<Quiz items={[
  {ask: '통과율이 1%인 필터를 post-filter로 걸고 후보를 200개 받았습니다. 통과하는 후보는 평균 몇 개이고, k=10을 채울 수 있습니까?', opts: ['평균 200개이므로 충분하다', '평균 2개이므로 모자란다', '평균 10개이므로 정확히 채운다'], ans: 1, why: '200 × 0.01 = 2개입니다. k=10을 채우려면 평균 1,000개 후보가 필요합니다. 통과율이 낮으면 pre-filter 전수 비교나 in-graph 필터를 씁니다.'},
  {ask: '에이전트가 검색 도구를 부릅니다. 사용자 권한에 맞는 결과만 쓰게 하려면 어떻게 합니까?', opts: ['검색 결과를 prompt에 넣고 LLM에게 볼 수 없는 문서는 무시하라고 지시한다', '도구가 받은 tenant_id와 acl_groups를 그대로 필터에 쓴다', '서버가 로그인 세션의 값으로 필터를 채워 검색 쿼리에 건다'], ans: 2, why: '검색 단계에서 걸러야 권한 없는 문서가 prompt에 들어가지 않습니다. LLM이나 에이전트가 넘긴 인자를 그대로 쓰면 조작될 수 있어 서버가 세션 값으로 덮어씁니다.'},
]} />

## 영상으로 보기

- [10분 만에 이해하는 RAG 핵심 원리: 칭킹부터 하이브리드 검색까지 정리](https://www.youtube.com/watch?v=0RCkKrm8Hgw): 바이브랩스, 약 11분
- [Top 3 RAG Retrieval Strategies: Sparse, Dense, & Hybrid Explained](https://www.youtube.com/watch?v=r0Dciuq0knU): IBM Technology, 약 8분, 영어

<details>
<summary>더 깊이: 공식 문서에서 확인한 수치와 참고 문서</summary>

**계산 가정 (GB는 10^9B)**

- 통과율 \(p\)에서 k개를 얻는 데 필요한 후보 수의 기댓값 \(k / p\)는 필터와 질문이 독립이라고 가정한 값입니다. 필터가 질문과 상관이 있으면(예: 특정 주제 문서만 통과) 달라집니다.

**버전과 확인 필요 항목**

- Qdrant `is_tenant` v1.11.0+, custom sharding v1.7.0+, tiered multitenancy v1.16.0+, ACORN v1.16.0+, `dbsf` v1.11.0+, RRF `k` v1.16.0+, `weights` v1.17.0+.
- Weaviate `acorn`이 기본 filterStrategy가 된 것은 v1.34. 필터 개념 문서는 flat 전환 기준을 데이터 크기의 약 15%라고 적고, 설정 참조 문서는 `flatSearchCutoff` 기본값을 40000이라고 적습니다. 두 설명이 달라 이 문서는 설정 참조의 값을 썼습니다.
- Elasticsearch ACORN은 9.1 이후 생성 인덱스에서 기본이며 문서상 Preview입니다. 설정은 `index.dense_vector.hnsw_filter_heuristic`.
- Milvus의 일반 필터가 내부에서 어떻게 처리되는지는 이번에 확인하지 못했습니다.
- Qdrant의 RRF 기본 k와 순위 기준(0부터)은 문서에 적힌 값이고 Elasticsearch(60, 1부터)와 다릅니다. 같은 입력이라도 점수가 달라지므로 `k`를 명시합니다.

**참고한 공식 문서**

- Qdrant 필터링 개념: https://qdrant.tech/documentation/concepts/filtering/
- Qdrant filterable HNSW 글: https://qdrant.tech/articles/vector-search-filtering/
- Qdrant 검색(ACORN): https://qdrant.tech/documentation/search/search/
- Qdrant 멀티테넌시: https://qdrant.tech/documentation/guides/multiple-partitions/
- Qdrant hybrid queries: https://qdrant.tech/documentation/concepts/hybrid-queries/
- Qdrant sparse vectors 글: https://qdrant.tech/articles/sparse-vectors/
- Qdrant BM42 글: https://qdrant.tech/articles/bm42/
- Weaviate 필터링: https://docs.weaviate.io/weaviate/concepts/filtering
- Weaviate 벡터 인덱스 설정: https://docs.weaviate.io/weaviate/config-refs/indexing/vector-index
- Weaviate 멀티테넌시: https://docs.weaviate.io/weaviate/concepts/data#multi-tenancy
- Weaviate hybrid: https://docs.weaviate.io/weaviate/search/hybrid
- Elasticsearch 필터링 kNN: https://www.elastic.co/docs/solutions/search/vector/knn/filtered-knn-search
- Elasticsearch RRF: https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion
- Elasticsearch hybrid: https://www.elastic.co/docs/solutions/search/hybrid-search
- pgvector: https://github.com/pgvector/pgvector
- Milvus partition key: https://milvus.io/docs/use-partition-key.md
- Milvus 멀티테넌시: https://milvus.io/docs/multi_tenancy.md
- Milvus 멀티 벡터 hybrid search: https://milvus.io/docs/multi-vector-search.md

</details>
