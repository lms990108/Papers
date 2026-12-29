---
title: 그래프 (graph)
sidebar_position: 8
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import GraphOrder from '@site/src/components/viz/cs/ds/GraphOrder';
import Term from '@site/src/components/Term';

그래프는 점(**노드**)과 점을 잇는 선(**간선**)으로 관계를 나타내는 구조입니다. 막대그래프의 그래프와는 다른 말입니다. 누가 누구를 팔로우하는지, 어느 작업이 먼저인지, 에이전트가 다음에 어느 함수로 가는지가 모두 그래프입니다.

이런 상황에서 쓰입니다.

- **작업 사이에 선후 관계가 있어 실행 순서를 정할 때**
- **[에이전트 워크플로](../../ai/agent/agent-workflows.md)를 LangGraph의 node와 edge로 짤 때**
- **[지식 그래프](../../ai/rag/graph/knowledge-graph.md)에서 관계를 몇 다리 건너 찾을 때**
- **[벡터 인덱스](../../ai/rag/vector-index.md) HNSW가 어떻게 찾는지 볼 때**

## 배경

문서 색인 작업에는 순서가 있습니다. 수집을 해야 자를 수 있고, 잘라야 embedding과 키워드 색인을 할 수 있고, 둘 다 끝나야 배포합니다. 코드에 순서대로 적어 두면 단계가 늘수록 "이 작업은 무엇이 끝나야 하나", "어느 것끼리 동시에 돌려도 되나"를 사람이 따져야 합니다. 관계를 데이터로 적으면 프로그램이 따질 수 있습니다. 그 데이터 모양이 그래프입니다.

간선에 방향이 있으면 **유향** 그래프, 없으면 무향 그래프입니다. "A를 해야 B"는 방향이 있고, "A와 B는 친구"는 방향이 없습니다.

## 적는 방법: 인접 목록

<Term>인접 목록</Term>은 노드마다 바로 갈 수 있는 노드를 적습니다. 파이썬에서는 `dict` 하나면 됩니다.

```python
graph = {
    "A": ["B", "C"],
    "B": ["D"],
    "C": ["D", "E"],
    "D": ["F"],
    "E": ["F"],
    "F": [],
}
```

메모리는 노드 수와 간선 수에 비례합니다. 노드마다 모든 노드와의 연결 여부를 표로 적는 인접 행렬도 있지만 노드가 100만 개면 칸이 1조 개라, 연결이 드문 그래프에는 인접 목록을 씁니다.

## BFS와 DFS

그래프를 빠짐없이 방문하는 방법은 두 가지가 기본입니다. <Term>BFS</Term>는 가까운 노드부터 넓혀 가고, <Term>DFS</Term>는 한 길을 끝까지 간 뒤 되돌아옵니다.

<GraphOrder />

코드의 차이는 다음에 볼 노드를 어디에 담느냐입니다. [큐](./stack-queue.md)에 담으면 BFS, 스택(여기서는 함수 호출)을 쓰면 DFS입니다. 위의 `graph`에 이어 실행합니다.

```python
from collections import deque

def bfs(start):
    seen, queue, order = {start}, deque([start]), []
    while queue:
        node = queue.popleft()
        order.append(node)
        for nxt in graph[node]:
            if nxt not in seen:
                seen.add(nxt)
                queue.append(nxt)
    return order

def dfs(node, seen, order):
    seen.add(node)
    order.append(node)
    for nxt in graph[node]:
        if nxt not in seen:
            dfs(nxt, seen, order)
    return order

print(bfs("A"))              # ['A', 'B', 'C', 'D', 'E', 'F']
print(dfs("A", set(), []))   # ['A', 'B', 'D', 'F', 'C', 'E']
```

`seen`이 없으면 같은 노드를 여러 번 방문하고, 되돌아오는 길이 있는 그래프에서는 끝나지 않습니다. 둘 다 노드와 간선을 한 번씩 보므로 O(노드 + 간선)입니다. 간선 수가 가장 적은 경로나 "2다리 안의 관계"는 BFS, 끝까지 따라가 확인하는 일은 DFS가 자연스럽습니다.

## DAG와 작업 순서

방향이 있고, 따라가다 출발점으로 돌아오는 길(cycle)이 없는 그래프를 <Term>DAG</Term>라고 합니다. 색인 작업의 관계가 그렇습니다. cycle이 있다면 A는 B를 기다리고 B는 A를 기다려 시작할 수 없습니다. DAG는 <Term>위상 정렬</Term>로 "앞서야 하는 것이 앞에 오는" 순서를 뽑을 수 있습니다. 파이썬은 `graphlib`이 해 줍니다. 여기서는 작업마다 **먼저 끝나야 하는 것**을 적습니다.

```python
from graphlib import TopologicalSorter

deps = {
    "청크 나누기": ["문서 수집"],
    "embedding": ["청크 나누기"],
    "키워드 색인": ["청크 나누기"],
    "배포": ["embedding", "키워드 색인"],
}

ts = TopologicalSorter(deps)
ts.prepare()
while ts.is_active():
    ready = ts.get_ready()
    print(ready)          # 지금 동시에 돌릴 수 있는 작업
    ts.done(*ready)
```

```text
('문서 수집',)
('청크 나누기',)
('embedding', '키워드 색인')
('배포',)
```

cycle이 있으면 `prepare()`에서 `CycleError`가 납니다. 빌드 도구와 데이터 파이프라인 도구도 작업을 DAG로 다룹니다.

에이전트의 실행 그래프는 DAG가 아닐 수 있습니다. "검색 결과가 부족하면 다시 검색"은 되돌아가는 간선입니다. LangGraph는 cycle을 허용하므로 끝나는 조건과 반복 횟수 상한을 직접 둡니다.

## HNSW도 그래프

벡터 검색의 HNSW는 가까운 벡터끼리 간선으로 이은 그래프입니다. 질문과 가까워지는 이웃으로 옮겨 가며 찾으므로 모든 벡터와 비교하지 않습니다. 대신 정확한 상위 K개를 놓칠 수 있습니다. 층을 쌓는 방법과 설정값은 [ANN 알고리즘](../../ai/rag/operations/ann-algorithms.md)에서 다룹니다.

## 흔한 실수

- **방문 표시를 빠뜨립니다.** cycle이 있으면 무한 반복입니다.
- **깊은 그래프를 재귀 DFS로 돕니다.** `RecursionError`가 날 수 있어 스택을 직접 쓰는 반복문으로 바꿉니다.
- **DFS가 찾은 첫 경로를 가장 짧은 경로로 씁니다.** 간선 수가 가장 적은 경로는 BFS가 찾습니다.

## 정리

1. 그래프는 노드와 간선
   - 코드에서는 인접 목록 `dict`
2. BFS는 큐로 넓게, DFS는 스택이나 재귀로 깊게
   - 방문 표시 필수
3. DAG는 cycle 없는 유향 그래프
   - 위상 정렬로 실행 순서와 동시에 돌릴 작업이 나옴

## 퀴즈

<Quiz items={[
  {ask: '"이 직원과 2다리 안에서 연결된 팀"을 찾으려고 합니다. 어떤 방문이 맞습니까?', opts: ['BFS로 2단계까지만', 'DFS로 막힐 때까지', '위상 정렬'], ans: 0, why: 'BFS는 거리 순서로 방문하므로 2단계에서 멈추면 됩니다. DFS는 먼 길로 먼저 들어갑니다.'},
  {ask: '파이프라인 정의를 고친 뒤 위상 정렬에서 CycleError가 났습니다. 무엇을 뜻합니까?', opts: ['작업 수가 너무 많다', '서로를 기다리는 선후 관계가 생겼다', '어떤 작업이 실행 중 실패했다'], ans: 1, why: 'cycle 안의 작업은 무엇도 먼저 시작할 수 없습니다. 실행 전에 관계 정의를 고쳐야 합니다.'},
]} />

## 영상으로 보기

- [DFS BFS 깊이 너비 우선탐색 알고리즘 5분만에 이해하기](https://www.youtube.com/watch?v=BsYbdUnKZ-Y): 개발자로 취직하기, 약 5분
- [위상 정렬(Topology Sort)](https://www.youtube.com/watch?v=qzfeVeajuyc): 동빈나, 약 13분

<details>
<summary>더 깊이: 가중치와 최단 경로, 참고한 문서</summary>

간선에 거리나 비용(가중치)이 있으면 BFS로는 가장 싼 경로를 찾지 못합니다. 음수가 없다면 Dijkstra 알고리즘을 쓰며, 여기서 "지금까지 가장 싼 노드"를 꺼내는 데 [힙](./heap.md)이 쓰입니다.

참고한 문서 (2026년 12월 확인)

- graphlib: https://docs.python.org/3/library/graphlib.html
- LangGraph 문서: https://docs.langchain.com/oss/python/langgraph/graph-api

</details>
