---
title: 분산 시스템
sidebar_position: 0
---

서버가 여러 대일 때 데이터를 나누고, 복사하고, 고장을 견디는 방법입니다. Elasticsearch, Kafka, 쿠버네티스가 모두 이 원리로 돌아갑니다.

샤딩과 복제를 먼저 읽고 일관성과 과반 합의로 갑니다. 멱등성, 캐시, 지연은 따로 읽어도 됩니다.

| 개념 | 쉽게 말하면 | 이 지식이 쓰이는 글 |
| --- | --- | --- |
| [샤딩](./sharding.md) | 데이터를 조각내 여러 서버에 나눠 둡니다. 한 대에 다 담지 못하거나 한 대로는 느릴 때 씁니다. | [Elasticsearch 클러스터 구조](../../infra/elasticsearch/architecture.md), [Kafka 기초](../../infra/kafka/kafka-basics.md) |
| [복제](./replication.md) | 같은 데이터를 여러 서버에 둡니다. 한 대가 고장 나도 잃지 않습니다. | [Kafka 복제와 KRaft](../../infra/kafka/replication-kraft.md) |
| [일관성](./consistency.md) | 복사본이 여럿일 때 방금 쓴 값이 어디서나 바로 보이는지에 관한 약속입니다. | [Milvus](../../infra/vector-db/milvus.md), [refresh와 merge](../../infra/elasticsearch/refresh-merge.md) |
| [과반 합의](./quorum.md) | 절반이 넘는 서버가 동의해야 결정합니다. 3대면 1대, 5대면 2대까지 고장 나도 돌아갑니다. | [컨트롤 플레인 구조](../../infra/cluster/architecture.md), [Kafka 복제와 KRaft](../../infra/kafka/replication-kraft.md) |
| [재시도와 멱등성](./idempotency.md) | 멱등성은 같은 요청을 여러 번 보내도 결과가 한 번 보낸 것과 같은 성질입니다. 이 성질이 있어야 응답을 못 받았을 때 마음 놓고 다시 보냅니다. | [Kafka 전달 보장](../../infra/kafka/delivery-semantics.md), [도구 호출](../../ai/agent/tool-calling.md) |
| [캐시](./cache.md) | 자주 쓰는 결과를 가까운 곳에 두고 다시 씁니다. 언제 버릴지 정하는 시간이 TTL입니다. | [에이전트 스택 지도](../../ai/agent/agent-stack.md), [KV 캐시](../../ai/inference/kv-cache.md) |
| [지연과 처리량](./latency-throughput.md) | 처리량은 일정한 시간에 끝낸 일의 양이고, 지연은 요청 하나가 걸린 시간입니다. p99가 1초라면 요청 100개 중 99개가 1초 안에 끝났다는 뜻입니다. | [컨티뉴어스 배칭](../../ai/inference/serving.md), [Prometheus](../../infra/ecosystem/prometheus.md) |
