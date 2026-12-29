---
title: 메모리와 OOM (memory)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import VirtualMemoryMap from '@site/src/components/viz/cs/os/VirtualMemoryMap';

프로그램의 변수와 객체는 RAM에 놓입니다. 운영체제는 RAM을 직접 내주지 않고 <Term>프로세스</Term>마다 <Term>가상 메모리</Term>라는 주소 공간을 보여 준 뒤, 실제 RAM의 어디에 둘지를 뒤에서 관리합니다. 메모리가 모자라면 어떤 프로세스가 강제로 끝나는지도 여기서 정해집니다.

이런 상황에서 쓰입니다.

- **파드가 종료 코드 137과 `OOMKilled`를 남기고 재시작할 때**
- **메모리 사용량이 며칠에 걸쳐 계속 올라갈 때**
- **`ps`의 VSZ가 RAM보다 큰 것을 보고 놀랐을 때**

## 배경

프로그램이 RAM의 실제 위치를 직접 썼다면 두 프로그램이 같은 곳에 쓰다 서로의 값을 깨뜨릴 수 있습니다. 그래서 커널은 프로세스마다 자기 주소를 주고 실제 위치와 이어 줍니다.

<VirtualMemoryMap />

## 가상 메모리와 실제 메모리

커널은 메모리를 <Term k="메모리 페이지">페이지</Term>라는 조각(흔히 4KiB)으로 나눠 연결합니다. 프로그램이 100MB를 달라고 해도 주소만 먼저 잡아 주고, 처음 쓰는 순간에 RAM 페이지를 붙입니다. 그래서 두 숫자가 다릅니다.

| `ps`, `top`의 항목 | 뜻 |
| --- | --- |
| VSZ, VIRT | 잡아 둔 가상 주소의 크기. 아직 안 쓴 것도 포함 |
| RSS, RES | 지금 RAM에 실제로 올라와 있는 크기 |

메모리를 얼마나 쓰는지 볼 때는 RSS를 봅니다.

## 스택과 힙

```python
def handle(request):
    n = len(request.body)        # n이라는 이름은 이 호출의 몫
    rows = load_rows(request)    # 목록 객체는 힙에 생긴다
    return summarize(rows, n)
```

- **<Term k="스택 메모리">스택</Term>**: 함수를 부를 때마다 지역 변수와 돌아갈 위치를 쌓고, 함수가 끝나면 걷습니다. 자동이고 빠르지만 크기 제한이 있습니다. 재귀가 끝없이 깊어지면 넘칩니다(파이썬은 그 전에 `RecursionError`를 냅니다).
- **<Term k="힙 메모리">힙</Term>**: 필요한 만큼 요청해 쓰고 함수가 끝나도 남습니다. 파이썬의 객체는 모두 여기에 있고, 아무도 가리키지 않게 되면 회수됩니다.

서버 메모리가 커지는 원인은 대부분 힙입니다. 큰 파일을 통째로 읽거나 결과를 목록에 모두 담으면 그 크기만큼 늘어납니다.

## 모자랄 때: swap과 OOM killer

RAM이 모자라면 커널은 먼저 다시 읽을 수 있는 [파일 캐시](./page-cache.md)를 비웁니다. <Term k="swap(실무)">swap</Term>이 있으면 덜 쓰는 페이지를 디스크로 내보냅니다. 죽지는 않지만 그 페이지를 다시 만질 때 디스크에서 읽어 와야 해서 크게 느려집니다. 쿠버네티스 노드는 기본적으로 swap 없이 운영하는 경우가 많습니다.

그래도 모자라면 커널의 OOM killer가 프로세스를 골라 SIGKILL로 끝냅니다. 컨테이너에는 노드 전체와 별개로 [cgroup](./container-isolation.md) 메모리 한도가 있어서, 노드에 여유가 있어도 한도를 넘으면 끝납니다.

한도 50MB인 컨테이너에서 메모리를 계속 쓰게 만든 결과입니다.

```text
$ docker run --rm --memory 50m --memory-swap 50m nginx:alpine \
    sh -c 'tail /dev/zero; echo $?; grep oom /sys/fs/cgroup/memory.events'
Killed
137
oom 1
oom_kill 1
oom_group_kill 0
```

137은 128 + 9이고 9는 SIGKILL입니다([종료 코드](./signal-exit-code.md)). 파이썬 코드의 `except MemoryError`로는 이 종료를 잡을 수 없습니다. 쿠버네티스에서는 이렇게 보입니다.

```bash
kubectl describe pod <POD>   # Last State: Terminated, Reason: OOMKilled
kubectl top pod <POD>        # 지금 사용량 (metrics-server 필요)
```

대처는 [장애 확인](../../infra/kubernetes/troubleshooting.md)과 [리소스 요청과 제한](../../infra/workloads/resources.md)에 있습니다.

## 메모리 누수

다 쓴 객체를 누군가 계속 가리키면 회수되지 않고 쌓입니다. 이것이 <Term>메모리 누수</Term>입니다.

```python
history = {}                       # 프로세스가 살아 있는 동안 남는다

def chat(session_id, message):
    history.setdefault(session_id, []).append(message)
```

요청 하나에 20KB씩 남고 하루 요청이 10만 건이면 20KB × 100,000 = 2,000,000KB, 약 2GB입니다. 한도를 늘리면 죽는 시각이 늦춰질 뿐입니다. 캐시에는 최대 개수나 만료 시간을 두고, 대화 기록은 외부 저장소에 둡니다. 그래프가 요청량과 상관없이 오르기만 하고 내려오지 않으면 누수를 의심합니다. 파이썬에서는 `tracemalloc`으로 어느 줄이 메모리를 잡았는지 봅니다.

## 정리

1. 프로세스는 가상 주소를 보고, 커널이 페이지 단위로 RAM에 연결
   - 실제 사용량은 RSS
2. 스택은 함수 호출과 함께 생기고 사라짐, 객체는 힙
3. 모자라면 캐시 비우기, swap, 그래도 안 되면 OOM killer
   - 컨테이너는 cgroup 한도 기준
   - 종료 코드 137은 SIGKILL, 원인은 `Reason`으로 확인
4. 누수는 참조가 남아 계속 쌓이는 것

## 퀴즈

<Quiz items={[
  {ask: '노드에는 메모리가 20GB 남았는데 memory limit 1Gi인 파드가 OOMKilled로 재시작합니다. 이유는 무엇입니까?', opts: ['노드의 swap이 가득 차서', '컨테이너의 cgroup 한도 1Gi를 넘어서', 'VSZ가 RAM보다 커서'], ans: 1, why: '컨테이너 한도는 노드 여유와 따로 적용됩니다. 그 컨테이너가 1Gi를 넘게 쓰려 하면 커널이 안의 프로세스를 끝냅니다.'},
  {ask: '업로드된 2GB CSV를 읽다 파드가 죽습니다. limit은 1Gi입니다. 코드에서 먼저 바꿀 것은 무엇입니까?', opts: ['파일 전체를 읽지 않고 한 줄이나 일정 묶음씩 처리한다', 'except MemoryError로 감싼다', '스레드를 늘린다'], ans: 0, why: '한 번에 메모리에 올리는 양을 줄여야 합니다. SIGKILL은 예외로 잡을 수 없습니다.'},
]} />

## 영상으로 보기

- [짧게 개념만 이해하는! 가상 메모리 구조](https://www.youtube.com/watch?v=rmm2_MkAuxk): 널널한 개발자 TV, 약 7분

<details>
<summary>더 깊이: overcommit, page fault, 참고한 문서</summary>

**overcommit.** 리눅스는 설정에 따라 실제 RAM보다 많은 가상 메모리를 약속합니다. 그래서 할당은 성공하고, 나중에 실제로 쓰는 순간에 모자라 OOM이 납니다.

**page fault.** 아직 RAM이 안 붙은 주소를 만지면 CPU가 커널을 부르고, 커널이 페이지를 붙인 뒤 이어서 실행합니다. 디스크에서 읽어야 하는 경우를 major fault라고 하며 훨씬 느립니다.

**파일 캐시와 cgroup.** 컨테이너가 읽고 쓴 파일의 캐시도 그 cgroup 사용량에 잡힙니다. 커널이 한도 안에서 먼저 비울 수 있는 부분이라, 사용량이 높아도 곧바로 OOM은 아닙니다.

참고한 문서

- cgroup v2 memory: https://docs.kernel.org/admin-guide/cgroup-v2.html
- Kubernetes 리소스 관리: https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/
- tracemalloc: https://docs.python.org/3/library/tracemalloc.html

</details>
