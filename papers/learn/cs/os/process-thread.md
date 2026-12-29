---
title: 프로세스와 스레드 (process, thread)
sidebar_position: 1
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import ProcessThreadMemory from '@site/src/components/viz/cs/os/ProcessThreadMemory';

<Term>프로세스</Term>는 실행 중인 프로그램 하나입니다. <Term>스레드</Term>는 그 프로세스 안에서 코드를 실행하는 흐름입니다. 프로세스에는 스레드가 하나 이상 있습니다. 서버가 요청을 동시에 처리하게 만들 때는 프로세스를 늘릴지, 스레드를 늘릴지를 고르게 됩니다.

이런 상황에서 쓰입니다.

- **웹 서버의 worker 수와 thread 수를 정할 때**
- **worker를 늘렸더니 메모리가 몇 배로 늘었을 때**
- **전역 변수에 캐시를 두었는데 요청마다 값이 다르게 보일 때**
- **파이썬에서 스레드를 늘려도 계산이 빨라지지 않을 때**

## 문제점

API 서버가 요청 수를 `count`라는 전역 변수에 센다고 합시다. 개발할 때는 프로세스 하나라 잘 맞습니다. 운영에서 <Term k="worker 프로세스">worker</Term>를 2개로 띄우자 `/stats`를 부를 때마다 다른 숫자가 나옵니다. 코드는 그대로인데 `count`가 두 개가 되었기 때문입니다.

<ProcessThreadMemory />

요청 하나가 프로세스 A로 가면 A의 `count`만 올라갑니다. B의 `count`는 그대로입니다.

## 메모리를 함께 쓰는지가 가르는 것

운영체제는 프로세스마다 따로 된 메모리 공간을 줍니다. 한 프로세스는 다른 프로세스의 변수를 읽을 수 없습니다. 반대로 한 프로세스 안의 스레드들은 <Term k="힙 메모리">힙</Term>과 전역 변수를 함께 씁니다. 함수의 지역 변수를 쌓는 <Term k="스택 메모리">스택</Term>만 스레드마다 따로 있습니다.

| | 프로세스 여러 개 | 스레드 여러 개 |
| --- | --- | --- |
| 메모리 | 따로 | 함께 |
| 데이터 주고받기 | 소켓, 파이프, 외부 저장소 | 변수를 바로 읽고 씀 |
| 하나가 비정상 종료하면 | 나머지는 계속 돎 | 프로세스 전체가 끝남 |
| 만드는 비용과 메모리 | 큼 | 작음 |
| 조심할 것 | 상태가 서로 다름 | 동시에 고치면 값이 깨짐 |

직접 확인할 수 있습니다. 같은 함수를 스레드에서 한 번, 프로세스에서 한 번 실행합니다.

```python
import threading, multiprocessing as mp

items = []
def add(): items.append(1)

if __name__ == "__main__":
    t = threading.Thread(target=add); t.start(); t.join()
    print("thread 뒤:", items)
    p = mp.Process(target=add); p.start(); p.join()
    print("process 뒤:", items)
```

```text
thread 뒤: [1]
process 뒤: [1]
```

스레드가 넣은 1은 보입니다. 프로세스는 자기 쪽 `items`에 넣고 끝났기 때문에 부모의 목록은 1개 그대로입니다. 여러 worker가 함께 봐야 하는 값(세션, 대화 기록, 횟수)은 Redis나 DB처럼 바깥에 둡니다. 스레드끼리 동시에 고칠 때 생기는 문제는 [경쟁 상태](./race-condition.md)에서 다룹니다.

## 파이썬의 GIL: 계산과 기다림

흔히 쓰는 CPython에는 <Term>GIL</Term>이 있어서 한 프로세스에서는 한 번에 한 스레드만 파이썬 코드를 실행합니다. 파일이나 네트워크를 기다리는 동안에는 GIL을 놓습니다. 그래서 일의 종류에 따라 결과가 갈립니다.

- **CPU 작업**(CPU-bound): 계산 자체가 시간을 씁니다. 큰 JSON 파싱, 직접 짠 반복문이 여기에 듭니다.
- **대기 작업**(I/O-bound): 상대의 응답을 기다리는 시간이 대부분입니다. LLM API 호출, DB 쿼리가 여기에 듭니다.

2,000만 번 더하는 함수 `cpu()`와 1초 자는 함수 `wait()`를 각각 4개씩 돌린 결과입니다(10코어 맥, Python 3.15).

| 작업 4개 | 걸린 시간 |
| --- | --- |
| `cpu()` 차례대로 | 1.41초 |
| `cpu()` 스레드 4개 | 1.37초 |
| `cpu()` 프로세스 4개 | 0.53초 |
| `wait()` 스레드 4개 | 1.01초 |

계산은 스레드를 4개로 늘려도 차례대로 한 것과 거의 같습니다. 프로세스는 각자 GIL을 가지므로 <Term k="CPU 코어">코어</Term> 여러 개에서 동시에 계산합니다. 기다림은 스레드로도 겹쳐집니다. 4초 걸릴 대기가 1초에 끝났습니다. NumPy처럼 C로 계산하는 라이브러리는 계산 중에 GIL을 놓기도 합니다. 3.13부터는 GIL을 끈 빌드도 따로 제공됩니다.

## worker 수 정하기

gunicorn처럼 worker 프로세스를 띄우는 서버는 worker 수와 worker당 스레드 수를 따로 받습니다.

```bash
gunicorn app:app --workers 4 --threads 8
```

동시에 처리할 수 있는 요청은 4 × 8 = 32개입니다. 정할 때는 두 가지를 봅니다.

1. **메모리**: worker 하나가 300MB라면 4개는 300 × 4 = 1,200MB입니다. 모델이나 큰 데이터를 올리는 앱은 이 곱셈이 먼저 한도를 정합니다.
2. **CPU**: gunicorn 문서는 (2 × 코어 수) + 1을 출발점으로 제안합니다. 코어 2개면 2 × 2 + 1 = 5입니다. 정답은 아니고, 부하를 걸어 재면서 고칩니다.

컨테이너에서는 `os.cpu_count()`가 CPU limit이 아니라 노드의 코어 수를 돌려줄 수 있습니다. 코어가 64개인 노드에서 이 값으로 worker 수를 계산하면 limit이 1코어인 파드에 129개가 뜹니다. worker 수는 환경 변수로 직접 넣는 편이 안전합니다. 대기 작업이 대부분인 서버라면 스레드 대신 [비동기](./async-io.md)를 쓰는 방법도 있습니다.

## 정리

1. 프로세스는 메모리가 따로, 스레드는 함께
   - worker 프로세스끼리 나눌 값은 바깥 저장소에
   - 스레드끼리 함께 쓰는 값은 동시 수정에 주의
2. CPython의 GIL은 한 프로세스에서 파이썬 코드를 한 스레드씩 실행
   - 계산은 프로세스로, 기다림은 스레드나 비동기로
3. worker 수는 메모리 곱셈과 CPU limit을 함께 보고 결정

## 퀴즈

<Quiz items={[
  {ask: 'LLM API를 부르고 응답을 기다리는 일이 대부분인 파이썬 서버가 있습니다. 메모리가 빠듯한데 동시 요청을 더 받고 싶습니다. 먼저 해 볼 것은 무엇입니까?', opts: ['worker 프로세스를 크게 늘린다', 'worker당 스레드 수를 늘리거나 비동기로 처리한다', 'GIL 때문에 방법이 없다'], ans: 1, why: '기다리는 동안에는 GIL이 풀리므로 스레드로도 겹쳐 기다릴 수 있습니다. 프로세스를 늘리면 메모리가 worker 수만큼 곱해집니다.'},
  {ask: 'worker 4개인 서버에서 업로드 진행률을 전역 dict에 저장합니다. 진행률 조회가 가끔 "없음"으로 나오는 이유는 무엇입니까?', opts: ['dict를 저장한 worker와 조회를 받은 worker가 다를 수 있어서', 'GIL이 dict를 지워서', '스택이 함수 종료 때 지워져서'], ans: 0, why: '프로세스마다 메모리가 따로라서 dict도 4개입니다. 진행률은 Redis나 DB처럼 모두가 보는 곳에 둡니다.'},
]} />

## 영상으로 보기

- [프로세스는 뭐고 스레드는 뭔가요?](https://www.youtube.com/watch?v=iks_Xb9DtTM): 얄팍한 코딩사전, 약 6분

<details>
<summary>더 깊이: fork, 리눅스의 스레드, 참고한 문서</summary>

**fork와 메모리.** 리눅스에서 프로세스를 `fork`하면 처음에는 부모의 메모리 페이지를 함께 보다가, 쓰는 페이지만 그때 복사합니다(copy-on-write). 그래서 gunicorn의 `--preload`로 큰 데이터를 먼저 올리면 worker끼리 일부를 나눠 쓸 수 있습니다. 파이썬은 객체의 참조 횟수를 고치며 페이지에 쓰기가 생기므로 절약이 기대보다 작을 수 있습니다.

**리눅스 커널이 보는 스레드.** 커널은 스레드를 메모리를 함께 쓰는 실행 단위로 다루고, 스케줄링도 스레드 단위로 합니다.

참고한 문서

- pthreads(7): https://man7.org/linux/man-pages/man7/pthreads.7.html
- Python의 GIL: https://docs.python.org/3/glossary.html#term-global-interpreter-lock
- Free-threaded Python: https://docs.python.org/3/howto/free-threading-python.html
- Gunicorn 설계: https://gunicorn.org/design/

</details>
