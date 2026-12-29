---
title: 동적 계획법 (dynamic programming)
sidebar_position: 10
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import EditDistanceTable from '@site/src/components/viz/cs/ds/EditDistanceTable';
import Term from '@site/src/components/Term';

<Term>동적 계획법</Term>은 작은 문제의 답을 적어 두고 다시 써서 큰 문제를 푸는 방법입니다. 이름은 어렵지만 하는 일은 "한 번 계산한 것은 다시 계산하지 않기"입니다. 두 글이 얼마나 다른지 재는 일, HMM에서 가장 그럴듯한 상태 열을 찾는 일이 이 방법을 씁니다.

이런 상황에서 쓰입니다.

- **재귀 함수가 입력이 조금만 커져도 끝나지 않을 때**
- **오타 교정이나 `diff`처럼 두 문자열의 차이를 잴 때**
- **[비터비](../../ai/machine-learning/viterbi.md)와 [전방 알고리즘](../../ai/machine-learning/forward-algorithm.md)을 읽을 때**

## 문제점

피보나치 수는 앞의 두 수를 더한 값입니다. 정의를 그대로 옮기면 이렇습니다.

```python
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)
```

`fib(30)`은 832,040 하나를 구하려고 함수를 2,692,537번 부릅니다. `fib(5)`만 펼쳐 봐도 이유가 보입니다.

```text
fib(5) = fib(4) + fib(3)
fib(4) = fib(3) + fib(2)     ← fib(3)을 또 계산
fib(3) = fib(2) + fib(1)     ← fib(2)도 여러 번
```

서로 다른 문제는 `fib(0)`부터 `fib(30)`까지 31개뿐인데 같은 것을 수없이 되풀이합니다.

## 메모이제이션

함수의 결과를 입력별로 적어 두는 것을 <Term>메모이제이션</Term>이라고 합니다. 파이썬은 `functools.cache` 한 줄입니다.

```python
from functools import cache

@cache
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(30))   # 832040, 함수 본문은 31번만 실행
```

269만 번이 31번이 됩니다. 이 방법이 통하려면 두 가지가 필요합니다. 큰 문제의 답이 작은 문제의 답으로 만들어지고, 같은 작은 문제가 **여러 번 나와야** 합니다. 같은 입력에는 같은 답이 나와야 하는 것도 조건입니다.

거꾸로 작은 것부터 차례로 표를 채워도 됩니다. 재귀가 없어 깊이 상한에 걸리지 않습니다.

```python
def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b   # 직전 두 값만 있으면 됨
    return a
```

## 편집 거리: 표 채우기

<Term>편집 거리</Term>는 글자 하나를 넣거나, 빼거나, 바꾸는 일을 몇 번 해야 한 문자열이 다른 문자열이 되는지입니다. `sort`를 `spot`으로 바꿔 봅니다.

작은 문제는 "`sort`의 앞 i글자를 `spot`의 앞 j글자로 바꾸는 횟수"입니다. 마지막 글자를 어떻게 처리하느냐는 셋 중 하나이므로, 칸 하나는 이웃 세 칸에서 나옵니다.

```text
위 칸 + 1        글자를 하나 뺌
왼쪽 칸 + 1      글자를 하나 넣음
대각선 칸 + 0    두 글자가 같음 (다르면 + 1, 바꾸기)
이 셋 중 가장 작은 값
```

한 칸을 직접 계산해 봅니다. `so`를 `spo`로 바꾸는 칸은 위(`s`→`spo`)가 2, 왼쪽(`so`→`sp`)이 1, 대각선(`s`→`sp`)이 1이고 마지막 글자 `o`와 `o`가 같습니다.

```text
min(2 + 1, 1 + 1, 1 + 0) = 1
```

<EditDistanceTable />

```python
def edit_distance(a, b):
    prev = list(range(len(b) + 1))        # 첫 줄
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1,            # 빼기
                           cur[j - 1] + 1,         # 넣기
                           prev[j - 1] + (x != y)))  # 바꾸기 또는 그대로
        prev = cur
    return prev[-1]

print(edit_distance("sort", "spot"))        # 2
print(edit_distance("kitten", "sitting"))   # 3
```

길이가 m, n이면 칸이 m × n개라 O(mn)입니다. 모든 고치는 순서를 시도하면 경우가 지수로 늘지만, 칸마다 답을 한 번만 구해 둡니다. 윗줄만 있으면 다음 줄을 만들 수 있어 코드는 두 줄만 들고 있습니다.

## 다른 곳에서

비터비는 같은 방식으로 격자를 채웁니다. 칸마다 "여기까지 오는 가장 그럴듯한 경로" 하나만 남기므로 상태 열을 모두 만들어 보지 않아도 됩니다. 검색에서 오타를 허용하는 fuzzy 검색도 편집 거리를 기준으로 합니다.

## 흔한 실수

- **겹치는 작은 문제가 없는데 캐시를 붙입니다.** 매번 입력이 다르면 메모리만 씁니다.
- **부작용이 있는 함수에 `@cache`를 씁니다.** DB를 읽거나 현재 시각에 따라 답이 달라지면 옛 값이 계속 나옵니다.
- **긴 문서 두 개의 편집 거리를 글자 단위로 잽니다.** 10만 글자끼리면 칸이 100억 개입니다. 줄이나 문단 단위로 먼저 비교합니다.

## 정리

1. 작은 문제의 답을 저장해 다시 씀
   - 작은 문제가 겹칠 때 효과
2. 방법 두 가지
   - 재귀에 결과 저장(메모이제이션), 작은 것부터 표 채우기
3. 편집 거리
   - 칸은 위, 왼쪽, 대각선의 세 칸에서 계산, O(mn)

## 퀴즈

<Quiz items={[
  {ask: '어떤 재귀 함수가 느린데, 호출마다 입력이 모두 다릅니다. @cache를 붙이면?', opts: ['크게 빨라진다', '거의 빨라지지 않고 메모리를 더 쓴다', '결과가 틀려진다'], ans: 1, why: '저장한 답을 다시 쓸 일이 없기 때문입니다. 겹치는 입력이 있어야 효과가 납니다.'},
  {ask: 'cat을 cart로 바꾸는 편집 거리는 얼마입니까?', opts: ['1', '2', '3'], ans: 0, why: 'a와 t 사이에 r을 하나 넣으면 됩니다. 뒤 글자를 모두 바꾸는 방법은 더 비싸서 표가 가장 작은 값 1을 고릅니다.'},
]} />

## 영상으로 보기

- [DP 동적계획 다이나믹 프로그래밍 알고리즘 설명 10분만에 이해하기](https://www.youtube.com/watch?v=0bqfTzpWySY): 개발자로 취직하기, 약 12분

<details>
<summary>더 깊이: 고친 순서 되짚기, cache의 상한, 참고한 문서</summary>

**어디를 고쳤는지 알기.** 거리뿐 아니라 고친 내용이 필요하면 표 전체를 남기고, 마지막 칸에서 어느 이웃에서 왔는지 거꾸로 따라갑니다. 비터비의 역추적과 같은 방식입니다.

**`lru_cache`.** `functools.cache`는 지우지 않고 계속 쌓습니다. 오래 도는 서버에서는 `lru_cache(maxsize=1000)`처럼 상한을 두어 오래 안 쓴 값을 버립니다. 서버 여러 대가 함께 쓰는 [캐시](../distributed/cache.md)는 따로 둡니다.

참고한 문서 (2026년 12월 확인)

- functools: https://docs.python.org/3/library/functools.html

</details>
