---
title: 운영체제
sidebar_position: 0
---

프로그램이 서버에서 어떻게 돌고 메모리와 디스크를 어떻게 쓰는지에 관한 지식입니다. 컨테이너도 운영체제가 관리하는 프로세스라서, 쿠버네티스에서 생기는 문제의 상당수는 여기서 원인을 찾습니다.

프로세스와 스레드를 먼저 읽고, 쿠버네티스를 공부한다면 메모리, 시그널과 종료 코드, 컨테이너 격리로 이어 갑니다.

| 개념 | 쉽게 말하면 | 이 지식이 쓰이는 글 |
| --- | --- | --- |
| [프로세스와 스레드](./process-thread.md) | 프로세스는 실행 중인 프로그램 하나이고, 스레드는 그 안에서 일을 나눠 하는 일꾼입니다. 한 프로세스의 스레드끼리는 메모리를 함께 씁니다. | [컨테이너와 이미지](../../infra/kubernetes/container-image.md), [Kafka 프로듀서](../../infra/kafka/producer.md) |
| [CPU 스케줄링](./scheduling.md) | CPU보다 많은 프로그램이 돌 때 순서를 정해 조금씩 나눠 쓰게 하는 일입니다. 컨테이너의 CPU 제한도 이 단계에서 걸립니다. | [리소스](../../infra/workloads/resources.md) |
| [동시성 문제와 락](./race-condition.md) | 두 스레드가 같은 값을 한꺼번에 고치면 한쪽 결과가 사라질 수 있습니다. 락은 한 번에 하나만 고치게 막습니다. | [색인 운영](../../infra/elasticsearch/indexing-ops.md) |
| [비동기 I/O](./async-io.md) | 앞의 일이 끝나기를 기다리지 않고 다음 일을 시작하는 방식입니다. 끝나는 순서가 달라질 수 있어 결과를 짝짓는 방법이 따로 필요합니다. | [도구 호출](../../ai/agent/tool-calling.md), [Kafka 컨슈머](../../infra/kafka/consumer.md) |
| [메모리](./memory.md) | 쓸 수 있는 메모리를 넘기면 운영체제가 프로세스를 강제로 끝냅니다. | [리소스](../../infra/workloads/resources.md) |
| [디스크와 페이지 캐시](./page-cache.md) | 메모리는 빠르지만 전원이 꺼지면 사라지고, 디스크는 느리지만 남습니다. 운영체제는 읽은 파일을 남는 메모리에 담아 두는데 이것이 페이지 캐시입니다. | [ANN 알고리즘](../../ai/rag/operations/ann-algorithms.md), [refresh와 merge](../../infra/elasticsearch/refresh-merge.md) |
| [커널과 시스템 콜](./kernel-syscall.md) | 커널은 하드웨어를 직접 다루는 운영체제의 중심입니다. 프로그램은 시스템 콜로 커널에 파일 읽기나 통신을 부탁합니다. 컨테이너들은 노드의 커널 하나를 함께 씁니다. | [파드 보안](../../infra/cluster/pod-security.md) |
| [컨테이너 격리](./container-isolation.md) | 컨테이너는 작은 가상 머신이 아니라 보이는 범위와 쓸 수 있는 자원을 제한한 프로세스입니다. | [컨테이너와 이미지](../../infra/kubernetes/container-image.md), [파드 보안](../../infra/cluster/pod-security.md) |
| [시그널과 종료 코드](./signal-exit-code.md) | 시그널은 운영체제가 프로세스에 보내는 신호입니다. SIGTERM은 정리하고 끝내라는 요청, SIGKILL은 강제 종료입니다. 종료 코드는 0이면 정상으로 끝났다는 뜻입니다. | [상태 검사](../../infra/kubernetes/probes.md), [장애 확인](../../infra/kubernetes/troubleshooting.md) |
| [파일 권한](./file-permission.md) | 파일마다 누가 읽고, 쓰고, 실행할 수 있는지 정해져 있습니다. 프로세스도 사용자 번호(UID)를 갖고 그 권한만큼만 움직입니다. | [Linux 명령어](../../infra/practice/linux.md), [파드 보안](../../infra/cluster/pod-security.md) |
| [표준 입출력과 파이프](./stdio-pipe.md) | 표준 출력은 프로그램이 결과를 내보내는 기본 통로입니다. 파이프는 한 프로그램의 출력을 다음 프로그램의 입력으로 잇습니다. | [로그 수집](../../infra/ecosystem/logging.md), [sh 명령어](../../infra/practice/shell.md) |
