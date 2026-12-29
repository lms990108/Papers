---
title: 커널과 시스템 콜 (kernel, system call)
sidebar_position: 7
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import SyscallRead from '@site/src/components/viz/cs/os/SyscallRead';

<Term>커널</Term>은 CPU, 메모리, 디스크, 네트워크를 직접 다루는 운영체제의 중심입니다. 일반 프로그램은 이것들을 직접 만지지 못하고 <Term>시스템 콜</Term>이라는 정해진 창구로 커널에 부탁합니다.

이런 상황에서 쓰입니다.

- **프로그램이 멈춰 있는데 로그에 아무것도 없을 때**
- **`Permission denied`, `Too many open files` 같은 오류가 날 때**
- **컨테이너 이미지는 Ubuntu인데 `uname`이 다른 커널 버전을 보일 때**
- **컨테이너 보안 설정에서 capability나 seccomp를 볼 때**

## 배경

아무 프로그램이나 디스크와 메모리를 직접 다룰 수 있다면 버그 하나가 남의 파일을 덮어쓰고 서버 전체를 멈출 수 있습니다. 그래서 CPU에는 두 가지 실행 상태가 있습니다. <Term>사용자 모드</Term>에서는 위험한 명령이 막혀 있고, <Term>커널 모드</Term>에서는 모두 할 수 있습니다. 우리가 짠 코드는 사용자 모드에서 돌고, 하드웨어가 필요하면 시스템 콜로 커널 모드의 커널에 넘깁니다.

## read 한 번의 흐름

파이썬에서 `f.read()`를 부르면 파이썬 런타임이 결국 `read` 시스템 콜을 부릅니다. 아래 그림을 따라가 보세요.

<SyscallRead />

여기서 두 가지를 볼 수 있습니다. 커널은 요청을 그대로 실행하지 않고 먼저 검사합니다. 권한 오류는 이 검사에서 나옵니다. 그리고 데이터가 아직 없으면 [스레드](./process-thread.md)는 잠들고 코어는 다른 일을 합니다. 사용자 모드와 커널 모드를 오가는 데도 비용이 있어서, 1바이트씩 100만 번 읽는 것보다 큰 덩어리로 나눠 읽는 편이 훨씬 빠릅니다.

자주 나오는 시스템 콜은 이렇습니다.

| 하는 일 | 시스템 콜 |
| --- | --- |
| 파일 열기, 읽기, 쓰기 | `openat`, `read`, `write`, `close` |
| 프로세스 만들고 실행 | `clone`, `execve` |
| 네트워크 | `socket`, `connect`, `sendto`, `recvfrom` |
| 메모리 | `mmap`, `brk` |

## strace로 엿보기

<Term>strace</Term>는 프로그램이 부르는 시스템 콜을 보여 줍니다. 아래는 리눅스에서의 모습을 설명하려고 줄인 예시이고 실제 출력은 훨씬 깁니다. macOS에는 strace가 없습니다.

```text
$ strace -f -e trace=openat,read,connect python3 app.py      # 설명용
openat(AT_FDCWD, "/app/config.yaml", O_RDONLY|O_CLOEXEC) = -1 ENOENT (No such file or directory)
openat(AT_FDCWD, "/etc/app/config.yaml", O_RDONLY|O_CLOEXEC) = 3
read(3, "db_host: db.internal\n", 4096) = 21
connect(4, {sa_family=AF_INET, sin_port=htons(5432), ...}, 16) = ...
```

`=` 뒤가 결과입니다. 첫 줄은 파일이 없어 실패했고(`ENOENT`), 다음 경로에서 열려 번호 3을 받았습니다. 설정 파일을 어디서 읽는지, 어느 주소에 연결하다 멈췄는지를 코드 없이 확인할 수 있습니다. 컨테이너에서는 strace가 없거나 권한이 모자라 안 될 수 있습니다.

## 컨테이너는 커널을 함께 쓴다

[컨테이너 이미지](../../infra/kubernetes/container-image.md)에 든 Ubuntu나 Alpine은 명령과 라이브러리 파일이고 커널은 없습니다. 컨테이너 안의 프로세스가 부르는 시스템 콜은 **노드의 커널**이 처리합니다. Alpine 이미지 컨테이너에서 확인하면 이렇습니다.

```text
$ docker run --rm nginx:alpine uname -r
6.12.67-linuxkit
```

Alpine의 버전이 아니라 Docker Desktop이 띄운 리눅스 VM의 커널 버전입니다. 그래서 이런 일이 따라옵니다.

- 새 커널 기능이 필요한 프로그램은 이미지를 바꿔도 노드의 커널이 낡았으면 동작하지 않습니다.
- 커널 설정 일부(`vm.max_map_count` 등)는 컨테이너가 아니라 노드에서 바꿉니다.
- 커널의 취약점은 그 노드의 모든 컨테이너에 영향을 줍니다. 그래서 위험한 시스템 콜을 막는 seccomp와 capability 설정을 둡니다([파드 보안](../../infra/cluster/pod-security.md)).

컨테이너가 서로를 어떻게 못 보게 되는지는 [컨테이너 격리](./container-isolation.md)에서 다룹니다.

## 정리

1. 프로그램은 사용자 모드, 커널은 커널 모드
   - 파일, 네트워크, 프로세스는 시스템 콜로 부탁
2. 커널은 검사 후 처리하고, 기다릴 때는 스레드를 재움
3. strace는 시스템 콜을 보여 주는 도구
4. 컨테이너에는 자기 커널이 없고 노드의 커널을 공유

## 퀴즈

<Quiz items={[
  {ask: '1GB 파일을 1바이트씩 시스템 콜로 읽는 코드가 매우 느립니다. 주된 이유는 무엇입니까?', opts: ['시스템 콜을 약 10억 번 부르며 모드를 오가서', '파일이 page cache에 절대 안 올라가서', '커널이 1바이트 읽기를 거부해서'], ans: 0, why: '데이터가 캐시에 있어도 호출마다 사용자 모드와 커널 모드를 오갑니다. 큰 덩어리로 읽으면 호출 수가 크게 줄어듭니다.'},
  {ask: '개발 PC에서는 되던 컨테이너가 고객사의 오래된 리눅스 노드에서 "Function not implemented"로 실패합니다. 먼저 의심할 것은 무엇입니까?', opts: ['이미지의 배포판 버전이 바뀌었다', '노드 커널이 앱이 쓰는 시스템 콜을 지원하지 않는다', 'PID 1 문제다'], ans: 1, why: '같은 이미지라도 시스템 콜은 그 노드의 커널이 처리합니다. 커널이 낡으면 새 기능이 없을 수 있습니다.'},
]} />

## 영상으로 보기

- [인터럽트와 시스템 콜, 유저 모드와 커널 모드를 설명합니다](https://www.youtube.com/watch?v=v30ilCpITnY): 쉬운코드, 약 15분

<details>
<summary>더 깊이: libc, vDSO, 참고한 문서</summary>

**libc.** 대부분의 프로그램은 시스템 콜을 직접 부르지 않고 C 표준 라이브러리(glibc, musl)의 함수를 씁니다. Alpine은 musl을 써서 glibc용으로 빌드한 바이너리가 안 돌 수 있습니다.

**vDSO.** 현재 시각 읽기처럼 자주 부르는 일부는 커널이 사용자 공간에 코드를 올려 두어 모드 전환 없이 처리합니다.

참고한 문서

- syscalls(2): https://man7.org/linux/man-pages/man2/syscalls.2.html
- strace(1): https://man7.org/linux/man-pages/man1/strace.1.html

</details>
