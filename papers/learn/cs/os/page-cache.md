---
title: 페이지 캐시 (page cache)
sidebar_position: 6
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import PageCacheRead from '@site/src/components/viz/cs/os/PageCacheRead';

<Term>page cache</Term>는 운영체제가 읽고 쓴 파일 조각을 남는 RAM에 보관해 두는 공간입니다. 디스크는 RAM보다 훨씬 느리므로 한 번 읽은 것을 다시 디스크에서 읽지 않으려는 것입니다. 앱 코드는 그대로인데 저절로 일어납니다.

이런 상황에서 쓰입니다.

- **같은 파일이나 쿼리가 두 번째부터 빠를 때**
- **`free`에서 남은 메모리가 거의 없어 보일 때**
- **서버를 재시작한 직후 검색이나 DB가 느릴 때**
- **"저장 성공" 뒤에 전원이 나가 데이터가 없어졌을 때**

## 배경

100MB 파일을 읽는 배치를 두 번 돌렸더니 첫 번째는 1초, 두 번째는 0.05초가 걸렸다고 합시다(설명용 값). 코드도 파일도 같습니다. 달라진 것은 파일 내용이 이미 RAM에 있다는 점입니다. 아래 그림을 넘겨 보세요.

<PageCacheRead />

## 읽기: 두 번째가 빠른 이유

프로그램이 파일을 읽어 달라고 하면 [커널](./kernel-syscall.md)은 page cache부터 봅니다. 있으면 RAM에서 복사해 주고, 없으면 디스크에서 읽어 page cache에 넣은 뒤 복사합니다. 캐시는 프로세스가 아니라 커널의 것이라 프로그램이 끝나도 남고, 다른 프로세스가 같은 파일을 읽어도 씁니다.

`cat`으로 확인할 때는 같은 파일을 두 번 `time`으로 재면 됩니다. 다만 방금 만들거나 복사한 파일은 이미 캐시에 있어 첫 번째부터 빠를 수 있습니다.

## free의 buff/cache 읽기

캐시는 `free`의 `buff/cache` 칸에 잡힙니다. 컨테이너에서 500MB 파일을 만들기 전, 만든 뒤, 지운 뒤입니다(`free -m`, 단위 MiB, Mem 줄의 일부).

| 시점 | used | free | buff/cache | available |
| --- | --- | --- | --- | --- |
| 만들기 전 | 1609 | 1674 | 637 | 2135 |
| 500MB 파일을 만든 뒤 | 1612 | 1160 | 1147 | 2131 |
| 파일을 지운 뒤 | 1612 | 1671 | 637 | 2132 |

`free`가 약 500 줄고 `buff/cache`가 약 500 늘었지만 `available`은 그대로입니다. 캐시는 앱이 메모리를 달라고 하면 비워 줄 수 있기 때문입니다. 남은 메모리를 판단할 때는 `free` 칸이 아니라 `available`을 봅니다. (컨테이너에서 `free`는 컨테이너 한도가 아니라 호스트나 VM 전체를 보여 줍니다.)

## 쓰기: fsync

`write`가 성공해도 데이터는 보통 page cache까지만 간 상태입니다. 커널이 잠시 뒤에 디스크로 내려보냅니다. 그 사이에 서버 전원이 나가면 사라집니다. 반드시 남아야 하면 <Term>fsync</Term>를 부릅니다.

```python
import os

with open("result.json", "w") as f:
    f.write(data)
    f.flush()              # 파이썬 버퍼 → 커널
    os.fsync(f.fileno())   # page cache → 디스크
```

`fsync`는 디스크가 받았다고 할 때까지 기다리므로 느립니다. 그래서 DB는 모든 데이터 파일을 매번 내리지 않고, 먼저 로그에 적고 그 로그만 `fsync`합니다([WAL](../database/wal.md)). 앱 프로세스만 죽는 경우에는 커널이 살아 있으므로 `write`한 내용은 남습니다.

## mmap과 순차·랜덤 읽기

<Term>mmap</Term>은 파일을 메모리 주소에 연결해 배열처럼 읽게 합니다. 읽는 순간 page cache의 페이지가 그대로 보이므로 복사가 줄고, 파일 전체를 미리 올리지 않아도 됩니다. 벡터 DB와 검색 엔진이 큰 인덱스 파일을 이렇게 읽습니다. 파일이 RAM보다 크면 죽지 않고, 없는 부분을 디스크에서 읽어 오느라 느려집니다. [ANN 알고리즘](../../ai/rag/operations/ann-algorithms.md)과 [refresh와 merge](../../infra/elasticsearch/refresh-merge.md)에 이 영향이 나옵니다.

읽는 순서도 속도를 바꿉니다. <Term>순차 읽기</Term>를 하면 커널이 뒤쪽을 미리 읽어 캐시에 넣어 둡니다(read-ahead). 랜덤 읽기는 다음 위치를 예측할 수 없어 매번 디스크를 기다리기 쉽고, 디스크 자체도 흩어진 작은 읽기가 더 느립니다. 계층별 속도 차이는 [메모리 계층](../computer/memory-hierarchy.md)에 있습니다.

## 흔한 실수

- **첫 번째 실행과 두 번째 실행을 비교해 "코드가 빨라졌다"고 판단하기.** 캐시 상태를 맞춰 여러 번 재야 합니다.
- **`free`가 적다고 메모리를 늘리기.** `available`을 먼저 봅니다.

## 정리

1. 커널은 읽고 쓴 파일 조각을 남는 RAM에 보관
   - 두 번째 읽기는 디스크에 가지 않음
2. `buff/cache`는 필요하면 비울 수 있는 부분, 여유는 `available`
3. `write` 성공은 디스크 저장 완료가 아님
   - 남아야 하는 데이터는 `fsync`
4. 순차 읽기는 미리 읽기 덕을 보고, 랜덤 읽기는 캐시에 없으면 느림

## 퀴즈

<Quiz items={[
  {ask: '서버의 free 출력에서 free는 300MB, available은 12GB입니다. 어떻게 판단합니까?', opts: ['메모리가 거의 없으니 증설한다', '대부분이 비울 수 있는 캐시라 당장은 여유가 있다', 'swap이 가득 찼다는 뜻이다'], ans: 1, why: 'available은 새 프로그램이 쓸 수 있는 양을 어림한 값입니다. free가 작은 것은 캐시로 RAM을 잘 쓰고 있다는 뜻일 수 있습니다.'},
  {ask: '검색 서버를 재부팅한 직후 몇 분간 검색이 느리다가 점점 빨라집니다. 가장 그럴듯한 이유는 무엇입니까?', opts: ['인덱스 파일이 아직 page cache에 없어서', 'fsync가 밀려서', 'CPU가 예열돼야 해서'], ans: 0, why: '재부팅하면 RAM의 캐시가 비워집니다. 요청이 들어오며 자주 읽는 부분이 다시 캐시에 올라가면 빨라집니다.'},
]} />

<details>
<summary>더 깊이: dirty page, O_DIRECT, 참고한 문서</summary>

**dirty page.** 고쳤지만 아직 디스크에 안 내린 페이지입니다. `/proc/meminfo`의 `Dirty`에서 양을 봅니다. `sync` 명령은 이 페이지들을 내려보냅니다.

**O_DIRECT.** page cache를 거치지 않고 디스크와 직접 주고받는 방식입니다. 자체 캐시를 관리하는 일부 DB가 씁니다.

**새 파일의 fsync.** 새로 만든 파일이 디렉터리에 확실히 남으려면 디렉터리도 `fsync`해야 합니다.

참고한 문서

- fsync(2): https://man7.org/linux/man-pages/man2/fsync.2.html
- mmap(2): https://man7.org/linux/man-pages/man2/mmap.2.html
- free(1): https://man7.org/linux/man-pages/man1/free.1.html

</details>
