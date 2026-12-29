---
title: 비동기와 이벤트 루프 (async, event loop)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import AsyncTimeline from '@site/src/components/viz/cs/os/AsyncTimeline';

비동기는 오래 기다리는 일을 시켜 놓고, 끝나기 전에 다른 일을 하는 방식입니다. 파이썬의 `asyncio`와 Node.js는 <Term>스레드</Term> 하나와 <Term>이벤트 루프</Term>로 이것을 합니다. LLM API, DB, 검색을 여러 번 부르는 에이전트 서버는 시간의 대부분이 기다림이라 효과가 큽니다.

이런 상황에서 쓰입니다.

- **서로 상관없는 API 여러 개를 한 요청에서 부를 때**
- **FastAPI에서 `async def`와 `def` 중 무엇을 쓸지 정할 때**
- **비동기 서버인데 요청 하나가 느리면 전부 느려질 때**

## 문제점

검색, 사용자 정보, 추천 API를 차례로 부르는 요청이 있습니다. 각각 1초, 2초, 1.5초가 걸리면 합은 1 + 2 + 1.5 = 4.5초입니다. 그 4.5초 동안 서버의 CPU는 거의 아무것도 하지 않고 응답만 기다립니다.

<AsyncTimeline />

## 블로킹과 동기, 비동기

- **<Term>블로킹</Term> 호출**: 결과가 올 때까지 호출한 스레드가 그 자리에서 멈춥니다. `requests.get`, `time.sleep`이 여기에 듭니다.
- **논블로킹 호출**: 바로 돌아오고, 결과는 준비된 뒤에 받습니다.
- **동기 코드**: 앞의 일이 끝나야 다음 줄로 넘어갑니다.
- **비동기 코드**: 기다리는 지점(`await`)에서 자리를 내주고, 결과가 오면 거기서 이어 갑니다.

`async def`로 만든 함수는 <Term>코루틴</Term>이 됩니다. 코루틴은 `await`에서 멈췄다가 나중에 이어서 실행됩니다. 이벤트 루프는 준비된 코루틴을 하나 골라 다음 `await`까지 실행하고, 또 다음 것을 고르는 반복문입니다. 기다림 자체는 운영체제가 지켜보다가 응답이 오면 알려 줍니다.

## gather로 API 3개 겹쳐 부르기

`asyncio.sleep`으로 API 응답 시간을 흉내 냈습니다.

```python
import asyncio, time

async def call_api(name, sec):
    await asyncio.sleep(sec)
    return name

async def main():
    t = time.perf_counter()
    for n, s in [("a", 1), ("b", 2), ("c", 1.5)]:
        await call_api(n, s)
    print(f"순서대로 {time.perf_counter() - t:.1f}초")

    t = time.perf_counter()
    r = await asyncio.gather(
        call_api("a", 1), call_api("b", 2), call_api("c", 1.5))
    print(r, f"gather {time.perf_counter() - t:.1f}초")

asyncio.run(main())
```

```text
순서대로 4.5초
['a', 'b', 'c'] gather 2.0초
```

`await`만 붙인다고 겹쳐지지 않습니다. 위의 `for` 문은 비동기 함수를 불렀지만 하나가 끝나야 다음을 시작합니다. `gather`는 셋을 함께 시작해 가장 긴 2초에 끝납니다. 결과는 끝난 순서가 아니라 **넣은 순서**로 돌아옵니다.

앞의 결과가 있어야 다음 호출을 만들 수 있다면 겹칠 수 없습니다. 에이전트의 [도구 호출](../../ai/agent/tool-calling.md)도 서로 독립인 것만 동시에 실행합니다.

## 이벤트 루프를 막는 실수

스레드가 하나라서 `await` 없이 오래 걸리는 코드가 있으면 그동안 **모든 요청**이 멈춥니다. 1초짜리 `time.sleep`을 비동기 함수 안에서 부른 경우입니다.

```python
async def bad():
    time.sleep(1)          # 이벤트 루프까지 1초 멈춤

await asyncio.gather(bad(), bad(), bad())          # 3.0초

await asyncio.gather(*[asyncio.to_thread(time.sleep, 1)
                       for _ in range(3)])         # 1.0초
```

`bad()` 셋은 겹치지 않고 1 + 1 + 1 = 3초가 걸립니다. `asyncio.to_thread`는 블로킹 함수를 다른 스레드에서 돌려 루프를 비워 줍니다. 고르는 기준은 이렇습니다.

| 하려는 일 | 방법 |
| --- | --- |
| 비동기 라이브러리가 있음 (`httpx.AsyncClient` 등) | `await`로 부름 |
| 블로킹 라이브러리만 있음 | `asyncio.to_thread` |
| 무거운 계산 | [프로세스](./process-thread.md)를 따로 둠 |

FastAPI는 `def`로 쓴 경로 함수를 별도 스레드에서 실행합니다. 안에서 블로킹 라이브러리를 쓴다면 `async def`보다 `def`가 낫습니다.

## 흔한 실수

- **`await` 빠뜨리기.** `call_api("a", 1)`만 쓰면 코루틴 객체가 생길 뿐 실행되지 않고, `never awaited` 경고가 나옵니다.
- **수백 개를 한꺼번에 `gather`.** 상대 API의 호출 제한에 걸립니다. `asyncio.Semaphore`로 동시 수를 정합니다.
- **`await`를 사이에 둔 공유 값 수정.** 스레드가 하나여도 [경쟁 상태](./race-condition.md)가 생깁니다.

## 정리

1. 비동기는 기다림을 겹치는 방식
   - 계산 시간은 줄지 않음
2. 이벤트 루프는 스레드 하나에서 코루틴을 `await` 단위로 번갈아 실행
3. `await`를 나열하면 차례대로, `gather`는 함께
4. 비동기 함수 안의 블로킹 호출은 전체를 멈춤
   - `to_thread`나 비동기 라이브러리 사용

## 퀴즈

<Quiz items={[
  {ask: 'async def 안에서 requests.get으로 3초 걸리는 API를 부릅니다. 같은 서버에 온 다른 요청은 어떻게 됩니까?', opts: ['바로 처리된다', '그 3초 동안 같은 이벤트 루프의 요청이 모두 멈춘다', 'GIL이 풀리므로 영향이 없다'], ans: 1, why: 'requests.get은 블로킹 호출이고 await가 없어 루프에 자리를 내주지 않습니다. httpx.AsyncClient를 쓰거나 to_thread로 넘깁니다.'},
  {ask: '문서를 검색한 결과로 요약 API를 부르고, 별개로 사용자 설정도 조회합니다. 어떻게 겹치는 것이 맞습니까?', opts: ['세 호출을 모두 gather에 넣는다', '(검색 뒤 요약)을 한 흐름으로 묶고, 그 흐름과 설정 조회를 gather한다', '겹칠 수 있는 것이 없다'], ans: 1, why: '요약은 검색 결과가 필요해 검색과 겹칠 수 없습니다. 설정 조회는 둘과 상관없으니 함께 기다릴 수 있습니다.'},
]} />

## 영상으로 보기

- [[10분 테코톡] 멍토의 Blocking vs Non-Blocking, Sync vs Async](https://www.youtube.com/watch?v=oEIoqGd-Sns): 우아한테크, 약 11분

<details>
<summary>더 깊이: 커널이 알려 주는 방법, 디버그 모드, 참고한 문서</summary>

**epoll.** 리눅스에서 이벤트 루프는 소켓 여러 개를 `epoll`에 등록해 두고, 읽을 것이 생긴 소켓만 알려 달라고 합니다. 그래서 연결이 수천 개여도 연결마다 스레드를 둘 필요가 없습니다.

**막힌 곳 찾기.** `PYTHONASYNCIODEBUG=1`로 실행하면 루프를 0.1초 넘게 붙잡은 콜백을 로그로 알려 줍니다.

참고한 문서

- asyncio 작업과 코루틴: https://docs.python.org/3/library/asyncio-task.html
- asyncio 개발 안내: https://docs.python.org/3/library/asyncio-dev.html
- FastAPI의 async: https://fastapi.tiangolo.com/async/

</details>
