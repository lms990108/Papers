---
title: 자료구조와 알고리즘
sidebar_position: 0
---

데이터를 어떤 모양으로 담아 두고 어떤 순서로 찾는지에 관한 지식입니다. 같은 10만 건이라도 담는 모양에 따라 한 번에 찾기도 하고 끝까지 다 뒤지기도 합니다.

처음이면 시간 복잡도부터 봅니다. 뒤의 글이 모두 "데이터가 늘 때 일이 얼마나 느는가"로 비교하기 때문입니다.

| 개념 | 쉽게 말하면 | 이 지식이 쓰이는 글 |
| --- | --- | --- |
| [시간 복잡도](./big-o.md) | 데이터가 늘 때 일이 얼마나 느는지 적는 표기입니다. O(n)은 데이터가 2배면 일도 2배, O(n²)은 4배입니다. | [셀프 어텐션](../../ai/nlp/self-attention.md) |
| [배열과 연결 리스트](./array-linked-list.md) | 배열은 값을 나란히 붙여 두어 몇 번째인지 알면 바로 읽습니다. 연결 리스트는 다음 값의 위치를 따라가므로 중간에 끼워 넣기가 쉽습니다. | [배칭](../../ai/inference/serving.md) |
| [스택과 큐](./stack-queue.md) | 먼저 들어온 것이 먼저 나가는 줄입니다. 보내는 쪽과 처리하는 쪽의 속도가 다를 때 사이에 둡니다. | [Kafka 기초](../../infra/kafka/kafka-basics.md), [Elasticsearch 장애 대응](../../infra/elasticsearch/es-troubleshooting.md) |
| [해시](./hash.md) | 어떤 입력이든 정해진 길이의 값으로 바꾸는 계산입니다. 입력이 같으면 결과도 늘 같아서, 내용이 바뀌었는지 보거나 데이터를 나눠 담을 곳을 정할 때 씁니다. | [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md), [Kafka 토픽 설계](../../infra/kafka/topic-design.md) |
| [이진 탐색](./binary-search.md) | 순서대로 놓인 목록은 사전처럼 중간을 펴서 찾을 수 있습니다. 두 목록에 함께 있는 값도 앞에서부터 한 번만 훑으면 나옵니다. | [역색인](../../infra/elasticsearch/inverted-index.md) |
| [트리](./tree.md) | 위에서 아래로 갈라지는 구조입니다. 갈림길마다 볼 범위가 줄어서 데이터가 많아도 몇 번 만에 찾습니다. 앞부분이 같은 글자나 token을 한 줄기로 묶는 트리도 있습니다. | [프롬프트 캐싱](../../ai/inference/prompt-caching.md) |
| [힙과 우선순위 큐](./heap.md) | 가장 큰 값이나 가장 작은 값을 늘 맨 위에 두는 구조입니다. 100만 개 중 상위 10개만 뽑을 때 전부 정렬하지 않아도 됩니다. | [벡터 인덱스](../../ai/rag/vector-index.md), [segment별 검색](../../infra/elasticsearch/segment-search.md) |
| [그래프](./graph.md) | 점(노드)과 점을 잇는 선(간선)으로 관계를 나타냅니다. 막대그래프와는 다른 말입니다. | [지식 그래프](../../ai/rag/graph/knowledge-graph.md), [벡터 인덱스](../../ai/rag/vector-index.md), [에이전트 워크플로](../../ai/agent/agent-workflows.md) |
| [정렬](./sorting.md) | 값을 순서대로 놓는 일입니다. 메모리에 다 들어가지 않는 데이터는 나눠서 정렬한 뒤 합칩니다. | [refresh와 merge](../../infra/elasticsearch/refresh-merge.md) |
| [동적 계획법](./dynamic-programming.md) | 작은 문제의 답을 적어 두고 다시 써서 같은 계산을 반복하지 않는 방법입니다. | [전방 알고리즘](../../ai/machine-learning/forward-algorithm.md), [비터비](../../ai/machine-learning/viterbi.md) |
