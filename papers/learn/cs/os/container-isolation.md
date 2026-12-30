---
title: 컨테이너 격리 (namespace, cgroup)
sidebar_position: 8
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import VmVsContainer from '@site/src/components/viz/cs/os/VmVsContainer';

<Term>컨테이너</Term>는 작은 컴퓨터처럼 보이지만 실체는 호스트에서 도는 <Term>프로세스</Term>입니다. 커널이 그 프로세스에게 **보이는 범위**를 좁히고 **쓸 수 있는 양**을 제한합니다. 앞의 일을 <Term>리눅스 namespace</Term>가, 뒤의 일을 <Term>cgroup</Term>이 맡습니다.

이런 상황에서 쓰입니다.

- **컨테이너 안에서는 PID가 1인데 호스트에서는 다른 번호일 때**
- **컨테이너에서 `localhost`로 다른 컨테이너에 접속이 안 될 때**
- **메모리나 CPU 한도가 실제로 어떻게 걸리는지 볼 때**
- **VM 대신 컨테이너를 써도 되는지 따질 때**

## 배경

한 서버에 앱 두 개를 그냥 띄우면 같은 포트 8080을 동시에 쓸 수 없고, 서로의 프로세스가 보이며, 한쪽이 메모리를 다 쓰면 다른 쪽이 죽습니다. 예전에는 앱마다 VM을 따로 만들었습니다. VM은 <Term>하이퍼바이저</Term> 위에서 운영체제 전체를 하나씩 더 띄웁니다.

<VmVsContainer />

컨테이너는 커널을 새로 띄우지 않으므로 시작이 빠르고 가볍습니다. 대신 [커널을 함께 쓰므로](./kernel-syscall.md) 격리 수준은 VM보다 낮습니다. 서로 믿을 수 없는 코드를 돌릴 때 VM을 쓰는 이유입니다.

## namespace: 보이는 범위

| 종류 | 컨테이너가 따로 갖는 것 |
| --- | --- |
| pid | 프로세스 번호와 목록 |
| net | 네트워크 장치, IP, 포트 |
| mnt | 마운트, 곧 보이는 파일시스템 |
| uts | 호스트 이름 |
| ipc | 공유 메모리, 메시지 큐 |
| user | 사용자 번호 대응(설정한 경우) |

`sleep`을 실행한 컨테이너에서 프로세스를 보면 자기 것만 보입니다.

```text
$ docker exec csos-t ps
PID   USER     TIME  COMMAND
    1 root      0:00 sleep 100
    7 root      0:00 ps
```

호스트의 수많은 프로세스는 보이지 않고, `sleep`이 1번입니다. 호스트에서 보면 같은 프로세스에 다른 번호가 붙어 있습니다. 프로세스가 어느 namespace에 속했는지는 `ls -l /proc/self/ns`로 봅니다.

net namespace가 따로이므로 컨테이너의 `localhost`는 자기 자신입니다. 옆 컨테이너에는 [도커 네트워크](../../infra/docker/docker-network.md)의 컨테이너 이름이나 [서비스](../../infra/kubernetes/service.md)로 접속합니다. 쿠버네티스의 한 [파드](../../infra/kubernetes/pod.md) 안에 있는 컨테이너들은 net namespace를 함께 써서 `localhost`로 통합니다.

## cgroup: 쓸 수 있는 양

cgroup은 프로세스 묶음의 사용량을 재고 한도를 겁니다. `--memory 100m --cpus 0.5`로 띄운 컨테이너 안에서 읽은 값입니다(cgroup v2).

```text
$ cat /sys/fs/cgroup/memory.max
104857600
$ cat /sys/fs/cgroup/cpu.max
50000 100000
```

100 × 1,024 × 1,024 = 104,857,600바이트이고, CPU는 100ms마다 50ms입니다. 쿠버네티스의 `limits`가 이 파일들의 값이 됩니다. 메모리를 넘으면 [OOM](./memory.md)으로 끝나고, CPU를 넘으면 [멈췄다가](./scheduling.md) 다시 돕니다.

## 파일시스템은 어디서 오나

컨테이너가 보는 `/`는 [이미지](../../infra/kubernetes/container-image.md)의 층을 겹치고 맨 위에 쓰기 층을 하나 얹은 것입니다. 컨테이너를 지우면 쓰기 층도 사라집니다. 남길 데이터는 [볼륨](../../infra/kubernetes/volume-pvc.md)에 둡니다.

## 흔한 실수

- **컨테이너 안의 root는 안전하다고 생각하기.** user namespace를 따로 설정하지 않으면 컨테이너의 UID 0은 호스트의 UID 0과 같은 번호입니다. `runAsNonRoot`로 일반 사용자를 씁니다([파일 권한](./file-permission.md)).
- **`free`, `nproc` 결과를 컨테이너 한도로 읽기.** 이런 명령은 호스트 값을 보여 줄 수 있습니다. 한도는 cgroup 파일에서 확인합니다.

## 정리

1. 컨테이너는 격리 설정이 붙은 프로세스
2. namespace는 보이는 범위, cgroup은 쓸 수 있는 양
3. VM은 커널이 따로, 컨테이너는 호스트 커널을 함께
   - 가볍고 빠른 대신 격리는 VM이 더 강함

## 퀴즈

<Quiz items={[
  {ask: '한 서버에 컨테이너 두 개를 띄우고 둘 다 안에서 8080 포트를 엽니다. 결과는 어떻게 됩니까?', opts: ['두 번째가 포트 충돌로 실패한다', 'net namespace가 따로라 둘 다 열린다', 'cgroup이 포트를 나눠 준다'], ans: 1, why: '포트는 net namespace 안에서만 겹치면 안 됩니다. 다만 호스트의 같은 포트로 둘 다 내보내면(-p 8080:8080) 거기서는 충돌합니다.'},
  {ask: '컨테이너의 메모리 상한을 정하는 것은 무엇입니까?', opts: ['pid namespace', 'cgroup', '이미지의 층'], ans: 1, why: 'namespace는 무엇이 보이는지를, cgroup은 얼마나 쓸 수 있는지를 정합니다.'},
]} />

## 영상으로 보기

- [20분 만에 전공자처럼 도커, 가상화 이해하기!](https://www.youtube.com/watch?v=zh0OMXg2Kog): 널널한 개발자 TV, 약 22분

<details>
<summary>더 깊이: 맥에서의 컨테이너, 더 강한 격리, 참고한 문서</summary>

**맥과 윈도우.** namespace와 cgroup은 리눅스 커널 기능입니다. Docker Desktop은 리눅스 VM을 하나 띄우고 그 안에서 리눅스 컨테이너를 돌립니다.

**더 강한 격리.** gVisor는 시스템 콜을 사용자 공간의 커널이 대신 받고, Kata Containers는 컨테이너를 가벼운 VM 안에 넣습니다.

참고한 문서

- namespaces(7): https://man7.org/linux/man-pages/man7/namespaces.7.html
- cgroups(7): https://man7.org/linux/man-pages/man7/cgroups.7.html
- cgroup v2: https://docs.kernel.org/admin-guide/cgroup-v2.html

</details>
