---
title: 데이터베이스
sidebar_position: 0
---

데이터를 표로 나눠 저장하고, 빨리 찾고, 여러 사람이 함께 고쳐도 어긋나지 않게 하는 방법입니다. Elasticsearch와 Kafka 글도 관계형 DB와 비교하며 설명하는 곳이 많습니다.

일곱 글이 같은 사내 게시판 예제를 이어 씁니다. 앞에서부터 읽는 것이 편합니다.

| 개념 | 쉽게 말하면 | 이 지식이 쓰이는 글 |
| --- | --- | --- |
| [테이블과 정규화](./relational-model.md) | 데이터를 행과 열로 된 표에 담습니다. 같은 값을 한 곳에만 두는 것이 정규화, 읽기 편하게 일부러 복사해 두는 것이 비정규화입니다. | [문서와 인덱스](../../infra/elasticsearch/documents.md) |
| [조인](./join.md) | 나눠 둔 두 테이블을 공통 값으로 이어 붙여 한 번에 읽습니다. | [pgvector](../../infra/vector-db/pgvector.md) |
| [인덱스](./db-index.md) | 원하는 행을 빨리 찾으려고 따로 만들어 두는 목록입니다. Elasticsearch에서는 데이터를 담는 묶음을 인덱스라고 불러 뜻이 다릅니다. | [문서와 인덱스](../../infra/elasticsearch/documents.md), [역색인](../../infra/elasticsearch/inverted-index.md) |
| [트랜잭션](./transaction.md) | 여러 작업을 하나로 묶어 모두 반영하거나 모두 취소합니다. 계좌 이체에서 출금만 되고 입금이 안 되는 일을 막습니다. | [Kafka 전달 보장](../../infra/kafka/delivery-semantics.md), [CDC](../../infra/kafka/connect-cdc.md) |
| [동시 수정과 잠금](./db-lock.md) | 읽을 때의 버전을 기억했다가, 저장할 때 버전이 바뀌었으면 거절합니다. 남이 먼저 고친 내용을 덮어쓰지 않습니다. | [Elasticsearch 색인 운영](../../infra/elasticsearch/indexing-ops.md) |
| [먼저 적는 로그 (WAL)](./wal.md) | 데이터를 고치기 전에 할 일을 로그 파일에 적어 둡니다. 도중에 꺼져도 로그를 보고 되살립니다. | [Elasticsearch 클러스터 구조](../../infra/elasticsearch/architecture.md), [CDC](../../infra/kafka/connect-cdc.md) |
| [행 저장과 열 저장](./row-column-store.md) | 행 저장은 한 건의 값을 모아 두고, 열 저장은 같은 항목의 값을 모아 둡니다. 한 건을 통째로 읽을 때는 행, 한 항목을 집계할 때는 열이 빠릅니다. | [Apache Parquet](../../infra/parquet.md) |
