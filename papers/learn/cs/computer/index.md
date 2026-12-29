---
title: 컴퓨터 구조와 데이터 표현
sidebar_position: 0
---

숫자와 글자가 컴퓨터 안에서 차지하는 크기와 모양, 그리고 그것을 읽어 오는 속도입니다. 메모리 용량을 계산하는 글은 거의 다 여기서 출발합니다.

비트와 바이트를 먼저 읽습니다. 벡터 DB나 모델 서빙을 공부한다면 부동소수점과 메모리 계층까지 이어 봅니다.

| 개념 | 쉽게 말하면 | 이 지식이 쓰이는 글 |
| --- | --- | --- |
| [비트와 바이트](./bits-bytes.md) | 비트는 0 또는 1 하나이고, 8비트가 1바이트입니다. 값 1,024개를 4바이트씩 담으면 4,096바이트입니다. | [용량 산정](../../ai/rag/operations/capacity-planning.md) |
| [부동소수점](./floating-point.md) | 소수를 정해진 비트로 어림해 담는 방식입니다. FP32는 32비트, FP16은 16비트를 써서 크기가 절반인 대신 덜 정밀합니다. | [양자화](../../ai/rag/operations/quantization.md), [KV 캐시](../../ai/inference/kv-cache.md) |
| [문자 인코딩](./text-encoding.md) | 글자를 바이트로 바꾸는 약속입니다. UTF-8에서 영어 한 글자는 1바이트, 한글 한 글자는 3바이트입니다. | [토큰화](../../ai/nlp/tokenization.md), [한국어 임베딩](../../ai/rag/embedding-quality/korean-embedding.md) |
| [직렬화](./serialization.md) | 프로그램 안의 데이터를 파일이나 네트워크로 보낼 수 있는 바이트로 바꾸는 일입니다. JSON과 Avro가 그 형식입니다. | [Kafka 토픽 설계](../../infra/kafka/topic-design.md) |
| [압축](./compression.md) | 되풀이되는 내용을 짧게 적어 크기를 줄입니다. 비슷한 값이 모여 있을수록 잘 줄어듭니다. | [Apache Parquet](../../infra/parquet.md), [Kafka 프로듀서](../../infra/kafka/producer.md) |
| [메모리 계층](./memory-hierarchy.md) | CPU 캐시, 메모리, 디스크는 빠를수록 작고 비쌉니다. LLM이 답하는 속도도 GPU 메모리를 읽는 속도에 묶입니다. | [KV 캐시](../../ai/inference/kv-cache.md), [ANN 알고리즘](../../ai/rag/operations/ann-algorithms.md) |
