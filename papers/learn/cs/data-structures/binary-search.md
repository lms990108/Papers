---
title: 이진 탐색 (binary search)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import BinarySearchSteps from '@site/src/components/viz/cs/ds/BinarySearchSteps';
import Term from '@site/src/components/Term';

<Term>이진 탐색</Term>은 정렬된 목록에서 가운데 값을 보고 절반을 버리기를 되풀이해 값을 찾는 방법입니다. 종이 사전을 가운데쯤 펴서 앞인지 뒤인지 정하는 것과 같습니다. DB 인덱스와 검색 엔진의 단어 찾기, 로그에서 어느 시점부터 문제가 생겼는지 좁히는 일이 모두 이 생각을 씁니다.

이런 상황에서 쓰입니다.

- **정렬된 시각 목록에서 "10시 이후 첫 기록"을 찾을 때**
- **점수를 구간별 등급으로 바꿀 때**
- **DB 인덱스가 왜 빠른지 볼 때**
- **`git bisect`로 버그가 들어온 커밋을 찾을 때**

## 배경

정렬된 ID 100만 개에서 하나를 찾습니다. 처음부터 비교하면 많게는 100만 번입니다. 그런데 목록이 정렬돼 있다면 한 값만 봐도 알 수 있는 것이 많습니다. 가운데 값이 찾는 값보다 크면, 그 오른쪽 50만 개는 모두 더 크므로 볼 필요가 없습니다. 비교 한 번에 후보가 절반이 되고, 100만 개는 20번이면 1개로 줄어듭니다.

**정렬돼 있어야** 합니다. 섞인 목록에서는 가운데 값이 크다고 오른쪽을 버릴 수 없습니다.

## 한 단계씩 따라가기

값 9개에서 17을 찾습니다. `lo`와 `hi`는 아직 후보인 구간의 양 끝이고, `mid`는 그 가운데입니다.

<BinarySearchSteps />

```text
lo=0 hi=8 mid=4  값 23  17보다 큼   → hi = 3
lo=0 hi=3 mid=1  값 8   17보다 작음 → lo = 2
lo=2 hi=3 mid=2  값 12  17보다 작음 → lo = 3
lo=3 hi=3 mid=3  값 17  찾음
```

코드로는 이렇습니다.

```python
def search(a, target):
    lo, hi = 0, len(a) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if a[mid] == target:
            return mid
        if a[mid] < target:
            lo = mid + 1     # 왼쪽 절반과 mid를 버림
        else:
            hi = mid - 1     # 오른쪽 절반과 mid를 버림
    return -1                # 후보가 없음

a = [3, 8, 12, 17, 23, 31, 45, 56, 70]
print(search(a, 17))   # 3
print(search(a, 18))   # -1
```

`lo = mid + 1`에서 `+1`을 빠뜨리면 구간이 줄지 않아 반복이 끝나지 않을 수 있습니다. 직접 짜기보다 표준 모듈을 쓰는 편이 안전합니다.

## bisect: 들어갈 자리 찾기

파이썬 `bisect`는 값이 **들어갈 자리**를 돌려줍니다. 값이 없어도 답이 있어서 범위를 다룰 때 편합니다.

```python
from bisect import bisect_left

a = [3, 8, 12, 17, 23, 31, 45, 56, 70]
print(bisect_left(a, 23))   # 4   23이 있는 자리
print(bisect_left(a, 24))   # 5   24가 들어갈 자리
# 17 이상 57 미만은 몇 개인가
print(bisect_left(a, 57) - bisect_left(a, 17))   # 5
```

마지막 줄은 값을 하나도 훑지 않고 개수를 셉니다. 시각순 로그에서 "10시부터 11시까지"를 잘라 내는 일도 같습니다.

## DB와 검색 엔진에서

[DB 인덱스](../database/db-index.md)는 값을 정렬해 둔 구조라 같은 방식으로 좁혀 갑니다. 다만 디스크에 맞게 한 번에 둘이 아니라 수백 갈래로 나눕니다. 그 구조는 [트리](./tree.md)에서 다룹니다. [역색인](../../infra/elasticsearch/inverted-index.md)의 단어 사전도 정렬돼 있어서 단어 전체를 훑지 않고 찾습니다.

"앞에서는 모두 거짓, 어느 지점부터 모두 참"인 모양이면 목록이 아니어도 쓸 수 있습니다. 커밋 1,000개 중 어디서 버그가 생겼는지는 가운데를 실행해 보면 절반이 빠지므로 10번 안팎에 나옵니다. `git bisect`가 이 일을 합니다. LLM에 넣을 수 있는 최대 청크 수를 찾는 것도 같은 모양입니다.

## 흔한 실수

- **정렬하지 않은 목록에 `bisect`를 씁니다.** 오류 없이 틀린 답이 나옵니다.
- **한 번 찾으려고 정렬합니다.** 정렬은 O(n log n)이라 한 번이면 훑는 편이 낫습니다. 같은 목록에서 여러 번 찾을 때 이득입니다.
- **자리를 찾았으니 넣는 것도 O(log n)이라 생각합니다.** `bisect.insort`는 자리는 빨리 찾지만 [배열](./array-linked-list.md)의 뒤 값을 밀어야 해 O(n)입니다.

## 정리

1. 정렬된 목록에서 가운데를 보고 절반을 버림
   - 100만 개에 비교 20번, O(log n)
2. `bisect_left`는 들어갈 자리를 돌려줌
   - 범위 안의 개수도 두 번의 탐색으로 나옴
3. 조건
   - 정렬돼 있거나, 거짓에서 참으로 한 번만 바뀌어야 함

## 퀴즈

<Quiz items={[
  {ask: '정렬된 값이 100만 개에서 10억 개가 됐습니다. 이진 탐색의 비교 횟수는 대략 어떻게 됩니까?', opts: ['1,000배가 된다', '약 10번 늘어난다', '2배가 된다'], ans: 1, why: '1,000배는 2를 약 10번 곱한 값입니다. 절반 버리기를 10번 더 하면 되어 20번이 30번이 됩니다.'},
  {ask: '어제까지 되던 기능이 커밋 512개 뒤에 깨졌습니다. 하나씩 확인하지 않으려면 무엇을 합니까?', opts: ['가운데 커밋을 확인해 절반씩 좁힌다', '최신 커밋부터 거꾸로 확인한다', '커밋 메시지를 정렬한다'], ans: 0, why: '어느 지점부터 계속 깨져 있다면 가운데를 확인할 때마다 절반이 빠집니다. 9번이면 됩니다.'},
]} />

## 영상으로 보기

- [(이코테 2021 강의 몰아보기) 5. 이진 탐색](https://www.youtube.com/watch?v=94RC-DsGMLo): 동빈나, 약 26분

<details>
<summary>더 깊이: bisect_right, 답의 범위에서 찾기, 참고한 문서</summary>

`bisect_right`는 같은 값이 있을 때 그 **뒤** 자리를 돌려줍니다. `[3, 8, 23, 31]`에서 `bisect_left(a, 23)`은 2, `bisect_right(a, 23)`은 3입니다. 두 값의 차이가 23의 개수입니다.

구간 경계를 정렬해 두면 점수를 등급으로 바꾸는 일도 한 줄입니다. `"DCBA"[bisect_right([60, 70, 80], score)]`는 75점이면 `B`입니다.

참고한 문서 (2026년 12월 확인)

- bisect: https://docs.python.org/3/library/bisect.html
- git bisect: https://git-scm.com/docs/git-bisect

</details>
