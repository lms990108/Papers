---
title: Apache Kafka
sidebar_position: 0
---

Apache Kafka는 데이터를 보내는 쪽과 받는 쪽 사이에 두는 메시지 로그입니다. 수신 API가 색인 서비스를 직접 부르면 색인이 느려질 때 수신도 함께 막히고 처리 중 실패한 문서를 다시 처리하기도 어렵습니다. 사이에 Kafka를 두면 수신은 메시지를 쓰고 바로 끝납니다. 색인은 자기 속도로 읽어 가며 지난 메시지를 처음부터 다시 읽을 수도 있습니다.

이 묶음의 예제 파이프라인에서는 외부 시스템(EAI)이 보낸 문서 변경 이벤트를 `ingest-api`가 토픽 `docs.ingest`에 쓰고 consumer group `indexer`가 읽어 청킹·임베딩한 뒤 Elasticsearch에 색인합니다. 색인 파이프라인 일반(처리량, 멱등 ID, 재색인)은 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에 있습니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| topic, partition, offset이 무엇이고 큐와 무엇이 다른지 모르겠다 | [Kafka 구조](./kafka-basics.md) |
| 보낸 메시지가 가끔 사라지거나 두 번 들어간다, 처리량이 안 나온다 | [프로듀서](./producer.md) |
| 컨슈머가 계속 리밸런스한다, lag이 줄지 않는다 | [컨슈머와 컨슈머 그룹](./consumer.md) |
| 같은 문서가 두 번 색인되거나 삭제가 먼저 처리된다 | [전달 보장](./delivery-semantics.md) |
| 브로커 하나가 죽었을 때 데이터가 남는지 모르겠다, ZooKeeper는 이제 없나 | [복제와 KRaft](./replication-kraft.md) |
| 파티션을 몇 개로 할지, 며칠 보관할지, 메시지 형식을 어떻게 맞출지 모르겠다 | [토픽 설계와 스키마](./topic-design.md) |
| API 호출이 아니라 DB 테이블 변경을 이벤트로 받고 싶다 | [Kafka Connect와 CDC](./connect-cdc.md) |
| Kafka를 쿠버네티스에 올리고 싶다 | [쿠버네티스에서 운영하기](./strimzi.md) |
| lag이 계속 늘어난다, 같은 메시지에서 컨슈머가 멈춘다, 지난 메시지를 다시 처리하고 싶다 | [모니터링과 장애 대응](./kafka-troubleshooting.md) |

## 읽는 순서

1. 기본: [Kafka 구조](./kafka-basics.md) → [프로듀서](./producer.md) → [컨슈머와 컨슈머 그룹](./consumer.md)
2. 신뢰성: [전달 보장](./delivery-semantics.md) → [복제와 KRaft](./replication-kraft.md)
3. 설계와 연동: [토픽 설계와 스키마](./topic-design.md) → [Kafka Connect와 CDC](./connect-cdc.md)
4. 운영: [쿠버네티스에서 운영하기](./strimzi.md) → [모니터링과 장애 대응](./kafka-troubleshooting.md)

처음이면 1단계 세 페이지만 읽어도 이 파이프라인이 어떻게 도는지 그릴 수 있습니다. 전달 보장은 색인 결과가 어긋날 때 다시 읽으면 됩니다.
