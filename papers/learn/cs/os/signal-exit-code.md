---
title: 시그널과 종료 코드 (signal, exit code)
sidebar_position: 9
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import StopTimeline from '@site/src/components/viz/cs/os/StopTimeline';

<Term>시그널</Term>은 운영체제가 <Term>프로세스</Term>에 보내는 짧은 알림이고, <Term>종료 코드</Term>는 프로세스가 끝나며 남기는 숫자입니다. 배포할 때 요청이 끊기는 문제, 재시작한 이유를 알아내는 일이 여기에 걸려 있습니다.

이런 상황에서 쓰입니다.

- **배포할 때마다 처리 중이던 요청이 실패할 때**
- **`docker stop`이 매번 10초씩 걸릴 때**
- **파드의 `Exit Code: 137`, `143`이 무슨 뜻인지 알아야 할 때**

## 문제점

LLM 응답을 받는 데 8초 걸리는 요청을 처리하던 중에 새 버전을 배포합니다. 옛 프로세스를 바로 없애면 그 요청은 끊깁니다. 영원히 기다려 줄 수도 없습니다. 그래서 종료는 두 단계로 합니다. 먼저 끝내 달라고 알리고, 정해진 시간 안에 안 끝나면 강제로 끝냅니다.

<StopTimeline />

## SIGTERM과 SIGKILL

| 시그널 | 번호 | 뜻 | 프로그램이 처리 |
| --- | --- | --- | --- |
| <Term>SIGTERM</Term> | 15 | 정리하고 끝내 달라 | 가능 |
| SIGINT | 2 | 터미널에서 Ctrl+C | 가능 |
| <Term>SIGKILL</Term> | 9 | 즉시 종료 | 불가능 |

`docker stop`은 SIGTERM을 보내고 기본 10초를 기다린 뒤 SIGKILL을 보냅니다(이미지에 `STOPSIGNAL`이 지정돼 있으면 그 시그널을 먼저 보냅니다). 쿠버네티스는 기본 30초를 기다립니다([파드](../../infra/kubernetes/pod.md)).

## graceful shutdown

<Term>graceful shutdown</Term>은 SIGTERM을 받으면 새 요청을 그만 받고, 하던 것을 마친 뒤, 연결을 닫고 끝내는 것입니다. 셸에서는 `trap`으로 받습니다.

```bash
trap 'echo "SIGTERM 받음, 정리 중"; sleep 1; echo "끝"; exit 0' TERM
while :; do sleep 0.2; done
```

gunicorn과 uvicorn 같은 서버는 SIGTERM을 받으면 스스로 이렇게 동작합니다. 직접 만든 작업 루프(큐 consumer 등)는 파이썬이라면 `signal.signal(signal.SIGTERM, handler)`로 받아, 지금 작업을 마치고 루프를 빠져나오게 만듭니다.

유예 시간은 가장 긴 작업보다 길게 잡습니다.

```yaml
spec:
  terminationGracePeriodSeconds: 60
```

## 종료 코드 읽기

0은 성공, 0이 아니면 실패입니다. 프로그램이 `exit(1)`처럼 직접 정합니다. 시그널 때문에 끝났으면 셸과 컨테이너는 **128 + 시그널 번호**로 적습니다.

| 종료 코드 | 계산 | 흔한 원인 |
| --- | --- | --- |
| 0 | | 정상 종료 |
| 1 | | 앱의 예외 |
| 126 | | 파일은 있는데 실행 권한이 없음 |
| 127 | | 명령을 찾지 못함 |
| 137 | 128 + 9 | SIGKILL. 유예 시간 초과나 [OOM](./memory.md) |
| 143 | 128 + 15 | SIGTERM을 받고 처리 코드 없이 종료 |

137만으로는 원인을 알 수 없습니다. 파드라면 `kubectl describe pod`의 `Reason`이 `OOMKilled`인지 함께 봅니다([장애 확인](../../infra/kubernetes/troubleshooting.md)).

## PID 1 문제

컨테이너에서 처음 실행한 프로세스는 <Term>PID 1</Term>이 됩니다. 1번은 특별해서, 처리 코드를 달지 않은 시그널은 **무시됩니다**. `sleep 100`은 평소에 SIGTERM을 받으면 바로 죽지만, 컨테이너의 1번이면 그렇지 않습니다. `--stop-signal SIGTERM`으로 띄우고 `docker stop -t 10`으로 잰 결과입니다.

| 실행 | `docker stop` 시간 | 종료 코드 |
| --- | --- | --- |
| `sleep`이 1번 | 10.12초 | 137 |
| `--init` 사용(작은 init이 1번) | 0.09초 | 143 |

앞의 것은 10초를 다 기다리고 강제로 죽었습니다. 앱 서버가 셸 스크립트 안에서 뜨는 경우도 같은 일이 생깁니다. 셸이 1번이고 앱은 그 자식이라 SIGTERM이 앱에 전달되지 않습니다.

```bash
#!/bin/sh
python migrate.py
exec gunicorn app:app       # exec: 셸을 gunicorn으로 바꿔 1번이 되게 함
```

Dockerfile에서는 `CMD ["gunicorn", "app:app"]`처럼 배열 형식으로 씁니다. `CMD gunicorn app:app` 형식은 `/bin/sh -c`를 거칩니다.

## 흔한 실수

- **`kill -9`를 먼저 쓰기.** 정리할 틈이 없어 임시 파일이 남거나 작업이 중간에 끊깁니다.
- **SIGTERM을 받고 로그만 남긴 뒤 계속 돌기.** 유예 시간이 지나 SIGKILL을 받습니다.

## 정리

1. SIGTERM은 요청, SIGKILL은 강제
   - `docker stop` 10초, 쿠버네티스 30초 뒤 SIGKILL
2. graceful shutdown: 새 일을 막고, 하던 일을 마치고, 종료
3. 시그널로 끝나면 128 + 번호
4. 컨테이너의 PID 1은 처리 코드가 없는 시그널을 무시
   - `exec`, 배열 형식 `CMD`, `--init`

## 퀴즈

<Quiz items={[
  {ask: '시작 스크립트의 마지막 줄이 "python server.py"입니다. server.py는 SIGTERM 처리 코드가 있는데도 파드를 지우면 30초 뒤에 강제 종료됩니다. 고칠 방법은 무엇입니까?', opts: ['마지막 줄을 "exec python server.py"로 바꾼다', '유예 시간을 0으로 한다', 'SIGKILL 처리 코드를 추가한다'], ans: 0, why: '셸이 1번이라 SIGTERM이 파이썬에 전달되지 않았습니다. exec를 쓰면 파이썬이 1번이 되어 직접 받습니다. SIGKILL은 처리할 수 없습니다.'},
  {ask: '배치 파드가 Exit Code 143으로 끝났습니다. 무슨 뜻입니까?', opts: ['메모리 한도를 넘었다', 'SIGTERM을 받고 끝났다', '실행 파일을 못 찾았다'], ans: 1, why: '143 = 128 + 15이고 15는 SIGTERM입니다. 누가 지웠는지(배포, 축출, 사람)를 이벤트에서 확인합니다.'},
]} />

## 영상으로 보기

- [Sending and Handling Signals in C (kill, signal, sigaction)](https://www.youtube.com/watch?v=83M5-NPDeWs): Jacob Sorber, 약 6분, 영어

<details>
<summary>더 깊이: 종료 중에 오는 요청, 좀비 프로세스, 참고한 문서</summary>

**종료 중에 오는 요청.** 쿠버네티스는 파드에 SIGTERM을 보내는 일과 서비스의 대상 목록에서 빼는 일을 함께 진행합니다. 목록 갱신이 늦으면 종료 중인 파드로 요청이 올 수 있어, `preStop`에서 몇 초 기다리게 하기도 합니다.

**좀비 프로세스.** 자식이 끝나면 부모가 종료 코드를 거둬 가야 목록에서 사라집니다. 거두지 않으면 좀비로 남습니다. 1번이 된 앱이 자식을 많이 만든다면 `--init`(tini)이 대신 거둬 줍니다.

**nginx 이미지.** 공식 nginx 이미지는 `STOPSIGNAL`이 SIGQUIT입니다. nginx의 정상 종료 시그널이 SIGQUIT이기 때문입니다.

참고한 문서

- signal(7): https://man7.org/linux/man-pages/man7/signal.7.html
- pid_namespaces(7): https://man7.org/linux/man-pages/man7/pid_namespaces.7.html
- docker stop: https://docs.docker.com/reference/cli/docker/container/stop/
- Pod 수명 주기: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/

</details>
