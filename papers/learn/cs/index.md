---
title: CS 기초 지식
sidebar_label: CS
---

AI와 Infra 글을 읽다 보면 해시, 프로세스, 내적처럼 이미 안다고 보고 넘어가는 말이 나옵니다. 이 사이트의 글에 실제로 쓰이는 것을 골라 일곱 과목으로 나누고 개념마다 한 페이지씩 두었습니다. 처음부터 다 읽을 필요는 없습니다. 읽으려는 글에 필요한 것부터 보고, 막히면 돌아와 찾습니다.

## 읽을 글에 따라 먼저 볼 것

| 읽을 글 | 먼저 볼 지식 |
| --- | --- |
| [머신러닝](../ai/machine-learning/index.md), [딥러닝](../ai/deep-learning/index.md) | [미분과 기울기](./math/derivative.md), [확률과 조건부 확률](./math/probability.md), [지수와 로그](./math/exp-log.md) |
| [자연어처리](../ai/nlp/index.md) | [벡터와 내적](./math/vector-dot-product.md), [행렬 곱](./math/matrix.md), [문자 인코딩](./computer/text-encoding.md) |
| [추론·서빙](../ai/inference/index.md) | [비트와 바이트](./computer/bits-bytes.md), [부동소수점](./computer/floating-point.md), [메모리 계층](./computer/memory-hierarchy.md), [지연과 처리량](./distributed/latency-throughput.md) |
| [RAG](../ai/rag/index.md) | [벡터와 내적](./math/vector-dot-product.md), [그래프](./data-structures/graph.md), [해시](./data-structures/hash.md), [비트와 바이트](./computer/bits-bytes.md) |
| [에이전트](../ai/agent/index.md) | [HTTP](./network/http.md), [비동기 I/O](./os/async-io.md), [재시도와 멱등성](./distributed/idempotency.md), [실시간 통신](./network/realtime.md) |
| [도커](../infra/docker/index.md) | [프로세스와 스레드](./os/process-thread.md), [컨테이너 격리](./os/container-isolation.md), [시그널과 종료 코드](./os/signal-exit-code.md), [IP와 포트](./network/ip-port.md) |
| [쿠버네티스](../infra/kubernetes/index.md) | [프로세스와 스레드](./os/process-thread.md), [메모리](./os/memory.md), [시그널과 종료 코드](./os/signal-exit-code.md), [IP와 포트](./network/ip-port.md), [DNS](./network/dns.md) |
| [Elasticsearch](../infra/elasticsearch/index.md) | [이진 탐색](./data-structures/binary-search.md), [트리](./data-structures/tree.md), [디스크와 페이지 캐시](./os/page-cache.md), [샤딩](./distributed/sharding.md) |
| [벡터 DB](../infra/vector-db/index.md) | [벡터와 내적](./math/vector-dot-product.md), [트랜잭션](./database/transaction.md), [일관성](./distributed/consistency.md) |
| [Apache Kafka](../infra/kafka/index.md) | [스택과 큐](./data-structures/stack-queue.md), [해시](./data-structures/hash.md), [복제](./distributed/replication.md), [재시도와 멱등성](./distributed/idempotency.md) |

## 과목별 목차

### [자료구조와 알고리즘](./data-structures/index.md)

데이터를 어떤 모양으로 담아 두고 어떤 순서로 찾는지에 관한 지식입니다.

- [시간 복잡도](./data-structures/big-o.md)
- [배열과 연결 리스트](./data-structures/array-linked-list.md)
- [스택과 큐](./data-structures/stack-queue.md)
- [해시](./data-structures/hash.md)
- [이진 탐색](./data-structures/binary-search.md)
- [트리](./data-structures/tree.md)
- [힙과 우선순위 큐](./data-structures/heap.md)
- [그래프](./data-structures/graph.md)
- [정렬](./data-structures/sorting.md)
- [동적 계획법](./data-structures/dynamic-programming.md)

### [운영체제](./os/index.md)

프로그램이 서버에서 어떻게 돌고 메모리와 디스크를 어떻게 쓰는지에 관한 지식입니다.

- [프로세스와 스레드](./os/process-thread.md)
- [CPU 스케줄링](./os/scheduling.md)
- [동시성 문제와 락](./os/race-condition.md)
- [비동기 I/O](./os/async-io.md)
- [메모리](./os/memory.md)
- [디스크와 페이지 캐시](./os/page-cache.md)
- [커널과 시스템 콜](./os/kernel-syscall.md)
- [컨테이너 격리](./os/container-isolation.md)
- [시그널과 종료 코드](./os/signal-exit-code.md)
- [파일 권한](./os/file-permission.md)
- [표준 입출력과 파이프](./os/stdio-pipe.md)

### [네트워크](./network/index.md)

서비스끼리 서로를 찾아 요청을 주고받고, 그 내용을 지키는 방법입니다.

- [네트워크 계층](./network/network-layers.md)
- [IP와 포트](./network/ip-port.md)
- [TCP와 UDP](./network/tcp-udp.md)
- [DNS](./network/dns.md)
- [HTTP](./network/http.md)
- [공개 키 암호화](./network/public-key.md)
- [TLS와 인증서](./network/tls.md)
- [프록시와 로드밸런서](./network/proxy-load-balancer.md)
- [인증과 인가](./network/auth.md)
- [실시간 통신](./network/realtime.md)

### [데이터베이스](./database/index.md)

데이터를 표로 나눠 저장하고, 빨리 찾고, 여러 사람이 함께 고쳐도 어긋나지 않게 하는 방법입니다.

- [테이블과 정규화](./database/relational-model.md)
- [조인](./database/join.md)
- [인덱스](./database/db-index.md)
- [트랜잭션](./database/transaction.md)
- [동시 수정과 잠금](./database/db-lock.md)
- [먼저 적는 로그 (WAL)](./database/wal.md)
- [행 저장과 열 저장](./database/row-column-store.md)

### [분산 시스템](./distributed/index.md)

서버가 여러 대일 때 데이터를 나누고, 복사하고, 고장을 견디는 방법입니다.

- [샤딩](./distributed/sharding.md)
- [복제](./distributed/replication.md)
- [일관성](./distributed/consistency.md)
- [과반 합의](./distributed/quorum.md)
- [재시도와 멱등성](./distributed/idempotency.md)
- [캐시](./distributed/cache.md)
- [지연과 처리량](./distributed/latency-throughput.md)

### [컴퓨터 구조와 데이터 표현](./computer/index.md)

숫자와 글자가 컴퓨터 안에서 차지하는 크기와 모양, 그리고 그것을 읽어 오는 속도입니다.

- [비트와 바이트](./computer/bits-bytes.md)
- [부동소수점](./computer/floating-point.md)
- [문자 인코딩](./computer/text-encoding.md)
- [직렬화](./computer/serialization.md)
- [압축](./computer/compression.md)
- [메모리 계층](./computer/memory-hierarchy.md)

### [AI를 위한 수학](./math/index.md)

AI 글의 계산은 대부분 이 다섯 가지로 되어 있습니다.

- [벡터와 내적](./math/vector-dot-product.md)
- [행렬 곱](./math/matrix.md)
- [미분과 기울기](./math/derivative.md)
- [확률과 조건부 확률](./math/probability.md)
- [지수와 로그](./math/exp-log.md)
