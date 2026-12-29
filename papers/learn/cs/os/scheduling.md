---
title: CPU 스케줄링 (scheduling)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import SchedulingSlices from '@site/src/components/viz/cs/os/SchedulingSlices';

서버에서 돌고 있는 <Term>스레드</Term>는 수백 개인데 <Term k="CPU 코어">코어</Term>는 몇 개뿐입니다. 커널의 <Term>CPU 스케줄러</Term>가 코어 시간을 잘게 나눠 스레드에게 번갈아 줍니다. 이 나눠 주는 일이 스케줄링입니다.

이런 상황에서 쓰입니다.

- **CPU 사용률은 낮은데 응답이 느릴 때**
- **쿠버네티스에서 CPU limit을 정할 때**
- **worker와 스레드를 늘렸는데 처리량이 그대로일 때**

## 문제점

코어가 하나인 서버에 작업 세 개가 들어왔습니다. A는 CPU를 60ms 써야 하고 B와 C는 10ms면 됩니다. 들어온 순서대로 끝까지 실행하면 10ms짜리 B가 A의 60ms를 모두 기다립니다.

<SchedulingSlices />

## 시간을 잘라 번갈아 주기

위 그림의 아래 줄은 10ms씩 번갈아 준 경우입니다. 끝나는 시각을 따라가 보면 이렇습니다.

1. 0~10ms: A가 실행됩니다. A는 50ms 남았습니다.
2. 10~20ms: B가 실행되고 20ms에 끝납니다.
3. 20~30ms: C가 실행되고 30ms에 끝납니다.
4. 30~80ms: 남은 A가 50ms를 씁니다. 30 + 50 = 80ms에 끝납니다.

전체가 끝나는 시각은 두 방식 모두 60 + 10 + 10 = 80ms입니다. 일의 양은 줄지 않습니다. 짧은 작업이 긴 작업 뒤에서 기다리지 않게 될 뿐입니다. 리눅스의 실제 스케줄러는 고정 10ms를 쓰지 않고, 지금까지 적게 받은 쪽을 우선하며 길이를 조절합니다.

대기 중인 스레드는 이 순서에 끼지 않습니다. 네트워크 응답을 기다리는 스레드는 잠들어 있다가 데이터가 오면 다시 줄에 섭니다. 스레드 200개가 있어도 대부분 기다리는 중이면 코어는 한가합니다.

## 문맥 교환

코어가 A를 내려놓고 B를 실행하려면 A가 어디까지 했는지(레지스터 값 등)를 저장하고 B의 것을 불러와야 합니다. 이 일이 <Term>문맥 교환</Term>입니다. 바꾼 직후에는 CPU 캐시에 새 스레드의 데이터가 없어서 잠시 더 느립니다. 코어보다 계산 스레드가 훨씬 많으면 일 대신 바꾸는 데 시간을 더 쓰게 됩니다. 계산 작업의 동시 실행 수를 코어 수 근처로 두는 이유입니다.

## 쿠버네티스 CPU limit과 throttling

컨테이너의 CPU limit은 코어 개수를 잘라 주는 것이 아니라 **100ms마다 쓸 수 있는 CPU 시간**입니다. 이 시간을 다 쓰면 다음 100ms까지 멈춥니다. 이것이 <Term>CPU throttling</Term>입니다.

limit이 `1`(1코어)인 파드에서 스레드 4개가 4개 코어에서 동시에 계산한다고 합시다.

1. 100ms 동안 쓸 수 있는 CPU 시간은 100ms입니다.
2. 스레드 4개가 함께 돌면 1ms에 4ms씩 씁니다.
3. 100 ÷ 4 = 25ms 만에 한도를 다 씁니다.
4. 남은 100 − 25 = 75ms 동안 네 스레드 모두 멈춥니다.

평균 사용량은 1코어를 넘지 않는데 요청은 중간에 75ms씩 멈춥니다. 그래서 평균 CPU 그래프만 보면 원인이 잘 안 보입니다.

컨테이너 안에서 직접 볼 수 있습니다. `--cpus 0.5`로 띄운 컨테이너에서 2초 동안 빈 반복문을 돌린 뒤의 cgroup 파일입니다.

```text
$ cat /sys/fs/cgroup/cpu.max
50000 100000
$ grep -E 'nr_periods|nr_throttled|throttled_usec' /sys/fs/cgroup/cpu.stat
nr_periods 21
nr_throttled 20
throttled_usec 996361
```

`50000 100000`은 100,000µs(100ms)마다 50,000µs를 쓸 수 있다는 뜻입니다. 주기 21번 중 20번 한도에 걸렸고, 멈춘 시간은 약 1초입니다. 2초의 절반입니다. 이 파일 경로는 cgroup v2 기준입니다. Prometheus에서는 `container_cpu_cfs_throttled_periods_total`로 같은 것을 봅니다.

limit과 request를 정하는 방법은 [리소스 요청과 제한](../../infra/workloads/resources.md)에 있습니다. 이름이 비슷한 [쿠버네티스 스케줄링](../../infra/workloads/scheduling.md)은 파드를 놓을 노드를 고르는 일이고, 여기서 다룬 것은 노드 안에서 코어를 나누는 일입니다.

## 정리

1. 스케줄러는 코어 시간을 잘라 스레드에 번갈아 배정
   - 짧은 작업이 긴 작업 뒤에서 기다리지 않음
   - 기다리는 스레드는 CPU를 쓰지 않음
2. 문맥 교환에는 비용이 있음
   - 계산 작업의 동시 수는 코어 수 근처
3. CPU limit은 100ms당 CPU 시간
   - 스레드가 많으면 짧은 시간에 다 쓰고 멈춤
   - `cpu.stat`의 `nr_throttled`로 확인

## 퀴즈

<Quiz items={[
  {ask: 'CPU limit 2코어인 파드에서 계산 스레드 8개가 8개 코어에서 동시에 돕니다. 100ms 주기마다 어떻게 됩니까?', opts: ['25ms 돌고 75ms 멈춘다', '100ms 내내 돌되 4분의 1 속도가 된다', '50ms 돌고 50ms 멈춘다'], ans: 0, why: '한 주기의 한도는 2 × 100 = 200ms의 CPU 시간입니다. 8개가 함께 쓰면 200 ÷ 8 = 25ms에 다 쓰고 남은 75ms를 멈춥니다.'},
  {ask: '평균 CPU 사용률은 limit의 40%인데 p99 지연이 튑니다. 가장 먼저 확인할 것은 무엇입니까?', opts: ['cpu.stat의 nr_throttled', '디스크 남은 용량', 'worker의 PID'], ans: 0, why: '짧은 순간에 몰아 쓰면 평균은 낮아도 그 주기에는 한도에 걸립니다. throttling 횟수를 보면 확인됩니다.'},
]} />

## 영상으로 보기

- [컨텍스트 스위칭 뽀개기! 의미와 종류와 왜 스레드 컨텍스트 스위칭이 더 빠른지](https://www.youtube.com/watch?v=Xh9Nt7y07FE): 쉬운코드, 약 16분

<details>
<summary>더 깊이: 리눅스 스케줄러, request와 CPU 가중치, 참고한 문서</summary>

**스케줄러 종류.** 리눅스의 일반 프로세스는 오랫동안 CFS(Completely Fair Scheduler)가 맡았고, 6.6부터는 EEVDF 방식으로 바뀌었습니다. CPU limit을 구현하는 부분의 이름에는 지금도 `cfs`가 남아 있습니다.

**request는 가중치.** CPU request는 노드가 붐빌 때 나눠 받는 비율(cgroup v2의 `cpu.weight`)이 됩니다. 노드에 여유가 있으면 request보다 더 쓸 수 있고, limit은 여유가 있어도 넘지 못합니다.

참고한 문서

- sched(7): https://man7.org/linux/man-pages/man7/sched.7.html
- CFS Bandwidth Control: https://docs.kernel.org/scheduler/sched-bwc.html
- Kubernetes 리소스 관리: https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/

</details>
