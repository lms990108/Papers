---
title: 힙 (heap)
sidebar_position: 7
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import HeapTopK from '@site/src/components/viz/cs/ds/HeapTopK';
import Term from '@site/src/components/Term';

<Term>힙</Term>은 **가장 작은 값(또는 가장 큰 값)을 바로 꺼낼 수 있게** 담아 두는 구조입니다. 전체를 정렬하지는 않습니다. 맨 앞 하나만 보장하는 대신 넣고 빼는 일이 빠릅니다. 메모리 영역을 가리키는 heap과는 이름만 같습니다.

이런 상황에서 쓰입니다.

- **검색 점수가 높은 것 K개만 뽑을 때(<Term>top-k</Term>)**
- **급한 작업을 먼저 처리하는 <Term>우선순위 큐</Term>를 만들 때**
- **정렬된 파일이나 결과 여러 개를 하나로 합칠 때**

## 문제점

검색 점수 100만 개에서 상위 10개가 필요합니다. 전체를 정렬하면 되지만, 100만 개의 순서를 모두 정한 뒤 10개만 쓰고 나머지 999,990개의 순서는 버립니다. 필요한 것은 "지금까지 본 것 중 상위 10개"를 들고 있으면서, 새 점수가 들어오면 그 안에 들 만한지 빨리 아는 것입니다. 새 점수는 10개 중 **가장 낮은 것**하고만 비교하면 됩니다.

## 힙의 모양

최소 힙은 "부모가 자식보다 작거나 같다"는 규칙만 지키는 트리입니다. 그래서 맨 위가 늘 가장 작은 값입니다. 형제 사이의 순서는 정하지 않습니다. 트리를 위에서부터 빈틈없이 채우므로 `list` 하나에 담을 수 있고, `i`번의 자식은 `2i+1`번과 `2i+2`번입니다.

맨 위 읽기는 O(1)입니다. 넣거나 빼면 규칙이 맞을 때까지 한 줄기를 따라 자리를 바꾸는데, 층 수만큼이라 O(log n)입니다.

## 상위 3개 뽑기

점수 8개에서 상위 3개를 뽑습니다. 크기 3짜리 최소 힙을 둡니다. 3개가 차면, 새 점수가 맨 위보다 클 때만 맨 위를 버리고 새 점수를 넣습니다.

<HeapTopK />

그림의 0.30처럼 문턱을 못 넘는 값은 비교 한 번으로 끝납니다. 파이썬에서는 `heapq`가 `list`를 최소 힙으로 다룹니다.

```python
import heapq

def top_k(scores, k):
    heap = []
    for s in scores:
        if len(heap) < k:
            heapq.heappush(heap, s)
        elif s > heap[0]:               # heap[0]이 가장 작은 값
            heapq.heapreplace(heap, s)  # 맨 위를 빼고 s를 넣음
    return sorted(heap, reverse=True)

scores = [0.42, 0.91, 0.15, 0.77, 0.63, 0.88, 0.30, 0.95]
print(top_k(scores, 3))              # [0.95, 0.91, 0.88]
print(heapq.nlargest(3, scores))     # [0.95, 0.91, 0.88]
```

실제 코드에서는 마지막 줄처럼 `heapq.nlargest`를 쓰면 됩니다. 힙 크기가 k라서 일은 O(n log k), 메모리는 O(k)입니다. n이 100만, k가 10이면 값 하나에 드는 일은 많아야 몇 번의 비교입니다.

검색 엔진도 같은 방식입니다. 서버를 여러 대로 나눴다면 각자 자기 상위 k개를 뽑고, 모은 쪽에서 다시 상위 k개를 고릅니다([ES 클러스터 구조](../../infra/elasticsearch/architecture.md)). [벡터 인덱스](../../ai/rag/vector-index.md)가 그래프를 탐색할 때도 가까운 후보를 힙에 들고 갑니다.

## 우선순위 큐

[큐](./stack-queue.md)는 넣은 순서대로 꺼냅니다. 사람이 기다리는 질문과 밤에 돌릴 색인이 같은 줄에 서면 질문이 색인 뒤에 밀립니다. 힙에 `(우선순위, 내용)`을 넣으면 번호가 작은 것부터 나옵니다.

```python
import heapq
from itertools import count

tasks, seq = [], count()

def add(priority, job):
    heapq.heappush(tasks, (priority, next(seq), job))

add(3, "보고서 색인")
add(1, "사용자 질문 답변")
add(2, "알림 발송")

while tasks:
    print(heapq.heappop(tasks)[2])
```

```text
사용자 질문 답변
알림 발송
보고서 색인
```

가운데의 `seq`는 들어온 번호입니다. 우선순위가 같으면 먼저 넣은 것이 먼저 나옵니다. 이 번호가 없으면 파이썬이 내용끼리 비교하려 하고, `dict`처럼 비교할 수 없는 값이면 `TypeError`가 납니다.

## 흔한 실수

- **힙을 정렬된 목록으로 생각합니다.** `heap[1]`이 두 번째로 작은 값이라는 보장은 없습니다. 순서대로 필요하면 `heappop`을 반복합니다.
- **상위 K개를 뽑는데 최대 힙에 전부 넣습니다.** 크기 K의 **최소** 힙이 메모리를 K만큼만 씁니다.
- **낮은 우선순위가 영원히 밀리는 것을 놓칩니다.** 급한 일이 끊이지 않으면 뒤의 일은 실행되지 않습니다. 오래 기다린 일의 우선순위를 올리거나 worker를 나눕니다.

## 정리

1. 힙은 맨 위가 가장 작은(큰) 값
   - 읽기 O(1), 넣고 빼기 O(log n)
2. top-k
   - 크기 k의 최소 힙, 문턱보다 큰 값만 교체
   - 파이썬은 `heapq.nlargest`
3. 우선순위 큐
   - `(우선순위, 번호, 내용)`을 넣음

## 퀴즈

<Quiz items={[
  {ask: '점수가 끝없이 흘러 들어오고, 언제든 지금까지의 상위 100개를 보여 줘야 합니다. 무엇을 둡니까?', opts: ['모든 점수를 list에 두고 볼 때마다 정렬', '크기 100의 최소 힙', '크기 100의 큐'], ans: 1, why: '힙은 100개만 들고 있으면 되고 새 값은 맨 위와 비교해 O(log 100)에 처리합니다. 큐는 최근 100개를 남길 뿐 점수를 보지 않습니다.'},
  {ask: 'heapq로 만든 힙의 list를 그대로 출력했더니 오름차순이 아닙니다. 왜입니까?', opts: ['힙은 부모와 자식의 순서만 지키기 때문', 'heapq에 버그가 있기 때문', '숫자가 float이기 때문'], ans: 0, why: '힙은 맨 위가 최솟값이라는 것과 부모가 자식보다 작거나 같다는 것만 보장합니다.'},
]} />

## 영상으로 보기

- [자료구조: 우선순위 큐(Priority Queue)와 힙(Heap) 10분 핵심 요약](https://www.youtube.com/watch?v=AjFlp951nz0): 동빈나, 약 11분

<details>
<summary>더 깊이: heapify, 정렬된 결과 합치기, 참고한 문서</summary>

**heapify.** 이미 있는 `list`는 `heapq.heapify`로 O(n)에 힙이 됩니다. 하나씩 `heappush`하는 O(n log n)보다 빠릅니다.

**합치기.** 정렬된 입력 여러 개는 `heapq.merge`로 합칩니다. 각 입력의 맨 앞 값만 힙에 두고 가장 작은 것을 꺼내므로 전부 메모리에 올리지 않아도 됩니다. [정렬](./sorting.md)의 외부 정렬에서 씁니다.

참고한 문서 (2026년 12월 확인)

- heapq: https://docs.python.org/3/library/heapq.html

</details>
