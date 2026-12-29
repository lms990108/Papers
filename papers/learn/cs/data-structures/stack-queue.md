---
title: 스택과 큐 (stack, queue)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import StackQueueOrder from '@site/src/components/viz/cs/ds/StackQueueOrder';
import Term from '@site/src/components/Term';

<Term>스택</Term>과 <Term>큐</Term>는 값을 담아 두었다가 꺼내는 순서를 정한 구조입니다. 스택은 마지막에 넣은 것을 먼저 꺼내고, 큐는 먼저 넣은 것을 먼저 꺼냅니다. 규칙은 이것뿐이지만 함수 호출, 작업 처리, 메시지 시스템이 모두 이 순서 위에서 돕니다.

이런 상황에서 쓰입니다.

- **오류 traceback을 읽을 때**
- **재귀 함수가 `RecursionError`로 죽을 때**
- **오래 걸리는 일을 요청 처리에서 떼어 내 뒤로 넘길 때**
- **요청이 몰려 처리 대기 중인 일이 쌓일 때**

## 배경

사용자가 문서를 올리면 잘라서 embedding을 만들어 색인합니다. 이 일이 30초 걸린다고 합시다(설명용 값). 업로드 요청 안에서 다 처리하면 사용자는 30초를 기다리고, 10명이 동시에 올리면 서버가 그 일에 묶입니다. 그래서 "할 일"만 적어 두고 바로 응답한 뒤 나중에 처리합니다. 이때 어느 일부터 꺼낼지 정해야 합니다. 올린 순서대로 하는 것이 공평하므로 큐를 씁니다.

반대로 마지막에 시작한 일을 먼저 끝내야 하는 상황도 있습니다. `answer()`가 `search()`를 부르고 `search()`가 `embed()`를 부르면, 가장 늦게 시작한 `embed()`가 먼저 끝나야 나머지가 이어집니다. 이쪽은 스택입니다.

<StackQueueOrder />

## 스택: 함수 호출

프로그램은 함수를 부를 때마다 지역 변수와 돌아갈 위치를 <Term>콜 스택</Term>에 쌓고, 함수가 끝나면 맨 위를 걷습니다.

```text
answer 호출     [answer]
search 호출     [answer, search]
embed 호출      [answer, search, embed]
embed 종료      [answer, search]
search 종료     [answer]
```

`embed()`에서 오류가 나면 파이썬은 이 스택을 순서대로 보여 줍니다. traceback의 **맨 아래**가 실제로 오류가 난 곳이고, 위로 갈수록 그 함수를 부른 쪽입니다.

함수가 자기 자신을 끝없이 부르면 스택이 계속 쌓입니다. 파이썬은 깊이에 상한(기본 1,000)을 두고 `RecursionError`를 냅니다. 끝나는 조건을 빠뜨렸는지 먼저 보고, 정말 깊어야 하는 일이라면 스택을 `list`로 직접 만들어 반복문으로 바꿉니다.

파이썬 `list`는 `append`로 쌓고 `pop()`으로 꺼내면 그대로 스택입니다. 둘 다 평균 O(1)입니다.

```python
stack = []
stack.append("A")
stack.append("B")
stack.append("C")
print(stack.pop())   # C
print(stack)         # ['A', 'B']
```

## 큐: 작업 대기 줄

큐는 뒤에 넣고 앞에서 꺼냅니다. `list`의 `pop(0)`은 남은 값을 모두 당기므로 `collections.deque`를 씁니다.

```python
from collections import deque

jobs = deque()
jobs.append("A")
jobs.append("B")
jobs.append("C")
print(jobs.popleft())   # A
print(list(jobs))       # ['B', 'C']
```

<Term>작업 큐</Term>는 이 구조를 서비스로 키운 것입니다. 요청을 받는 쪽은 일을 넣기만 하고, worker가 하나씩 꺼내 처리합니다.

```python
import asyncio

async def worker(queue):
    while True:
        doc = await queue.get()     # 비어 있으면 기다림
        print("색인", doc)
        queue.task_done()

async def main():
    queue = asyncio.Queue(maxsize=100)
    task = asyncio.create_task(worker(queue))
    for doc in ["a.pdf", "b.pdf"]:
        await queue.put(doc)        # 가득 차면 기다림
    await queue.join()              # 모두 처리될 때까지
    task.cancel()

asyncio.run(main())
# 색인 a.pdf
# 색인 b.pdf
```

## 큐가 쌓일 때

큐는 속도 차이를 잠시 받아 줄 뿐 없애지는 못합니다. 일이 초당 10개 들어오고 8개만 처리하면 매초 2개가 남습니다.

```text
남는 양   = 10 - 8 = 2개/초
1분 뒤    = 2 × 60 = 120개
1시간 뒤  = 2 × 3,600 = 7,200개
```

그래서 큐를 쓸 때는 길이를 지켜봅니다. 계속 늘면 worker를 늘리거나, `maxsize`처럼 상한을 두어 넣는 쪽을 기다리게 하거나 거절합니다.

프로세스 안의 `deque`나 `asyncio.Queue`는 프로세스가 꺼지면 사라집니다. 잃으면 안 되는 일은 [Kafka](../../infra/kafka/kafka-basics.md)처럼 디스크에 남기는 시스템에 넣습니다. 이때는 같은 일이 두 번 올 수 있어 [멱등성](../distributed/idempotency.md)이 필요합니다.

## 흔한 실수

- **worker를 여러 개 두고 넣은 순서대로 끝난다고 생각합니다.** 꺼내는 순서만 지켜지고 끝나는 순서는 걸리는 시간에 달려 있습니다.
- **상한 없는 큐를 둡니다.** 처리가 밀리면 메모리가 계속 늘다가 프로세스가 죽습니다.
- **`async` 함수 안에서 오래 걸리는 동기 작업을 합니다.** 그동안 다른 worker도 멈춥니다. [비동기 입출력](../os/async-io.md)에서 다룹니다.

## 정리

1. 스택은 LIFO
   - 함수 호출과 traceback, `list`의 `append`와 `pop`
2. 큐는 FIFO
   - 작업 대기 줄, `deque`의 `append`와 `popleft`
3. 큐를 쓸 때
   - 들어오는 속도가 더 빠르면 계속 쌓임
   - 상한과 길이 확인, 잃으면 안 되면 디스크에 남는 큐

## 퀴즈

<Quiz items={[
  {ask: '작업 큐의 길이가 평소에는 0 근처인데 오늘은 1시간째 계속 늘고 있습니다. 무엇을 뜻합니까?', opts: ['들어오는 속도가 처리 속도보다 빠르다', '큐가 꺼내는 순서를 바꿔서 처리가 느려졌다', '잠깐의 몰림이라 저절로 줄어든다'], ans: 0, why: '잠깐 몰린 것이라면 늘었다가 줄어듭니다. 1시간째 늘면 처리량이 모자란 것이라 worker를 늘리거나 입력을 제한해야 합니다.'},
  {ask: 'traceback에서 실제 오류가 난 줄은 보통 어디에 있습니까?', opts: ['맨 위', '맨 아래', '가운데'], ans: 1, why: '파이썬 traceback은 먼저 부른 함수부터 위에 적습니다. 마지막에 부른, 곧 오류가 난 곳이 맨 아래입니다.'},
]} />

## 영상으로 보기

- [스택과 큐 설명! 참 쉽죠~~?](https://www.youtube.com/watch?v=-2YpvLCT5F8): 쉬운코드, 약 14분

<details>
<summary>더 깊이: 스레드에서 쓰는 큐, 참고한 문서</summary>

스레드끼리 일을 주고받을 때는 `queue.Queue`를 씁니다. 잠금을 안에서 처리해 주고, 비어 있으면 `get`이 기다립니다. `asyncio.Queue`는 코루틴용이라 스레드에서 함께 쓰면 안 됩니다. 여러 스레드가 값을 함께 고칠 때 생기는 일은 [경쟁 상태](../os/race-condition.md)에서 다룹니다.

참고한 문서 (2026년 12월 확인)

- asyncio 큐: https://docs.python.org/3/library/asyncio-queue.html
- queue 모듈: https://docs.python.org/3/library/queue.html
- 재귀 깊이 상한: https://docs.python.org/3/library/sys.html#sys.getrecursionlimit

</details>
