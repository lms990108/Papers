---
title: 정렬 (sorting)
sidebar_position: 9
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import MergeSortSteps from '@site/src/components/viz/cs/ds/MergeSortSteps';
import Term from '@site/src/components/Term';

정렬은 값을 정한 기준의 순서로 늘어놓는 일입니다. 파이썬에서는 `sorted` 한 줄이라 직접 짤 일은 거의 없습니다. 알아야 하는 것은 비용이 얼마인지, 기준이 같은 것들의 순서는 어떻게 되는지, 메모리에 안 들어가면 어떻게 하는지입니다.

이런 상황에서 쓰입니다.

- **검색 결과를 점수순, 날짜순으로 보여 줄 때**
- **[이진 탐색](./binary-search.md)이나 중복 제거를 하려고 먼저 늘어놓을 때**
- **DB의 `ORDER BY`가 느려 실행 계획을 볼 때**
- **메모리보다 큰 로그 파일을 순서대로 만들 때**

## 배경

값 10,000개를 정렬할 때, "가장 작은 것을 찾아 앞으로 보내기"를 반복하면 남은 값을 매번 다 훑습니다. 비교가 약 5,000만 번으로 O(n²)입니다. 100만 개면 약 5,000억 번이라 끝나지 않는 것과 같습니다. 한 번 비교해 알게 된 앞뒤를 다음에 다시 쓰는 방법이 필요합니다.

## merge sort 따라가기

<Term>merge sort</Term>는 **정렬된 두 목록은 앞에서부터 한 번만 훑으면 합칠 수 있다**는 점을 씁니다. `[2, 5]`와 `[1, 8]`을 합쳐 봅니다.

```text
2 와 1 → 1을 꺼냄      결과 [1]
2 와 8 → 2를 꺼냄      결과 [1, 2]
5 와 8 → 5를 꺼냄      결과 [1, 2, 5]
왼쪽이 끝남, 8을 붙임   결과 [1, 2, 5, 8]
```

두 목록의 맨 앞끼리만 비교하면 됩니다. 이제 값을 하나씩 쪼갠 데서 시작해 둘씩 합쳐 올라갑니다.

<MergeSortSteps />

값이 8개면 합치는 층이 3개이고 층마다 최대 8개를 옮깁니다. 10,000개면 층이 14개라 약 14만 번 이내입니다. 이것이 O(n log n)입니다.

```python
def merge_sort(a):
    if len(a) < 2:
        return a
    mid = len(a) // 2
    left, right = merge_sort(a[:mid]), merge_sort(a[mid:])
    out, i, j = [], 0, 0
    while i < len(left) and j < len(right):
        if right[j] < left[i]:
            out.append(right[j]); j += 1
        else:
            out.append(left[i]); i += 1
    return out + left[i:] + right[j:]

print(merge_sort([5, 2, 8, 1, 9, 3, 7, 4]))
# [1, 2, 3, 4, 5, 7, 8, 9]
```

## sorted와 안정 정렬

실제 코드에서는 `sorted`(새 목록)나 `list.sort`(제자리)를 씁니다. `key`로 기준을 정합니다. 파이썬의 정렬은 <Term>안정 정렬</Term>입니다. 기준이 같은 항목은 원래 앞뒤 순서를 지킵니다.

```python
docs = [("규정A", 2), ("공지B", 3), ("규정C", 3), ("공지D", 2), ("규정E", 3)]

by_name = sorted(docs, key=lambda d: d[0])
result = sorted(by_name, key=lambda d: d[1], reverse=True)
print(result)
```

```text
[('공지B', 3), ('규정C', 3), ('규정E', 3), ('공지D', 2), ('규정A', 2)]
```

점수가 3인 셋은 앞서 맞춘 이름순(공, 규, 규)이 남아 있습니다. 그래서 두 번째 기준을 먼저, 첫 번째 기준을 나중에 정렬해도 됩니다. 한 번에 하려면 `key=lambda d: (-d[1], d[0])`처럼 튜플을 줍니다.

DB는 다릅니다. `ORDER BY score`만 적으면 점수가 같은 행의 순서는 보장되지 않아, 페이지를 넘길 때 같은 행이 두 번 나오거나 빠질 수 있습니다. `ORDER BY score DESC, id`처럼 겹치지 않는 열을 끝에 더합니다.

## 메모리보다 클 때: 외부 정렬

100GB 로그를 8GB 메모리에서 정렬하려면 한 번에 올릴 수 없습니다. <Term>외부 정렬</Term>은 merge sort의 합치기를 파일에 씁니다.

1. 1GB씩 읽어 메모리에서 정렬하고 파일로 씁니다. 정렬된 파일 100개가 생깁니다.
2. 100개 파일의 맨 앞 줄만 읽어 가장 작은 것을 출력하고, 그 파일에서 다음 줄을 읽습니다.

2단계에서 메모리에 있는 것은 파일마다 조금씩입니다. 파이썬은 `heapq.merge`가 이 일을 합니다. `a.txt`에 1, 4, 9가, `b.txt`에 2, 3, 10이 한 줄씩 정렬돼 있다면 이렇습니다.

```python
import heapq

with open("a.txt") as f, open("b.txt") as g:
    print(list(heapq.merge(map(int, f), map(int, g))))
    # [1, 2, 3, 4, 9, 10]
```

DB도 정렬할 양이 정해 둔 메모리를 넘으면 디스크를 씁니다. PostgreSQL의 `EXPLAIN ANALYZE`에 `external merge`가 보이면 이 경우입니다. 정렬 기준에 맞는 [인덱스](../database/db-index.md)가 있으면 이미 정렬된 순서로 읽어 정렬을 건너뛸 수 있습니다.

## 흔한 실수

- **문자열 숫자를 그대로 정렬합니다.** `sorted(["9", "10"])`은 `['10', '9']`입니다. `key=int`를 줍니다.
- **`x = items.sort()`로 씁니다.** `sort`는 제자리에서 바꾸고 `None`을 돌려줍니다.
- **상위 몇 개만 필요한데 전체를 정렬합니다.** [힙](./heap.md)으로 충분합니다.

## 정리

1. 비교 정렬의 비용은 O(n log n)
   - merge sort는 쪼갠 뒤 정렬된 목록끼리 합침
2. 파이썬 `sorted`는 안정 정렬
   - DB의 `ORDER BY`는 동점 순서를 보장하지 않아 열을 더함
3. 메모리보다 크면 외부 정렬
   - 조각 정렬 후 병합

## 퀴즈

<Quiz items={[
  {ask: '검색 API가 점수순으로 10개씩 페이지를 넘기는데, 같은 문서가 1페이지와 2페이지에 모두 나옵니다. 점수 동점이 많습니다. 무엇을 고칩니까?', opts: ['정렬 기준 끝에 문서 ID를 더한다', '페이지 크기를 20으로 늘린다', '점수를 문자열로 바꿔 정렬한다'], ans: 0, why: '동점의 순서가 요청마다 달라질 수 있기 때문입니다. 겹치지 않는 ID를 두 번째 기준으로 주면 순서가 하나로 정해집니다.'},
  {ask: '메모리 4GB인 서버에서 40GB 파일을 정렬해야 합니다. 맞는 방법은?', opts: ['전부 읽어 sorted를 부른다', '조각마다 정렬해 파일로 쓰고 병합한다', '앞 4GB만 정렬한다'], ans: 1, why: '병합은 파일마다 앞부분만 메모리에 두면 되어 전체 크기가 메모리보다 커도 됩니다.'},
]} />

## 영상으로 보기

- [어? 재밌네? 정렬 알고리즘, 한방에 이해하기!](https://www.youtube.com/watch?v=Bor_CRWEIXo): 노마드 코더, 약 11분
- [병합정렬(Merge Sort) 구현하기](https://www.youtube.com/watch?v=QAyl79dCO_k): 엔지니어 대한민국, 약 7분

<details>
<summary>더 깊이: 파이썬이 쓰는 알고리즘, 비교 정렬의 한계, 참고한 문서</summary>

CPython의 정렬은 merge sort 계열인 Timsort를 바탕으로 합니다. 입력에 이미 정렬된 구간이 있으면 그대로 이용하므로, 거의 정렬된 데이터에서는 O(n)에 가깝게 끝납니다.

두 값을 비교하는 방식만 쓰는 정렬은 최악의 경우 n log n 모양보다 적은 비교로 끝낼 수 없습니다. n개의 가능한 순서는 n!가지이고 비교 한 번은 그 후보를 둘로 가를 뿐이기 때문입니다. 값의 범위가 좁은 정수처럼 다른 정보를 쓰는 counting sort는 이 한계를 받지 않습니다.

참고한 문서 (2026년 12월 확인)

- 파이썬 정렬 HOWTO: https://docs.python.org/3/howto/sorting.html
- PostgreSQL 행 정렬: https://www.postgresql.org/docs/current/queries-order.html

</details>
