---
title: 표준 입출력과 파이프 (stdin, stdout, pipe)
sidebar_position: 11
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import StdioStreams from '@site/src/components/viz/cs/os/StdioStreams';

<Term>프로세스</Term>는 시작할 때 통로 세 개를 갖습니다. 입력을 읽는 <Term k="표준 입력">stdin</Term>, 결과를 내보내는 <Term k="표준 출력">stdout</Term>, 오류를 내보내는 <Term k="표준 오류">stderr</Term>입니다. 프로그램은 반대편이 화면인지 파일인지 몰라도 되고, 실행하는 쪽이 연결을 바꿉니다.

이런 상황에서 쓰입니다.

- **로그를 파일에 저장하는데 에러만 화면에 남을 때**
- **`|`로 명령을 이어 로그를 거를 때**
- **컨테이너 로그가 `kubectl logs`에 안 보일 때**
- **MCP의 stdio 서버에 `print`를 넣었더니 연결이 깨질 때**

## 배경

프로그램이 "화면에 쓰기", "파일에 쓰기", "다른 프로그램에 보내기"를 각각 코드로 갖고 있다면 쓰는 곳이 바뀔 때마다 고쳐야 합니다. 유닉스는 프로그램이 번호 0, 1, 2 통로에만 읽고 쓰게 하고, 그 끝에 무엇을 꽂을지는 바깥에서 정합니다.

<StdioStreams />

| 이름 | 번호 | 평소 연결 |
| --- | --- | --- |
| stdin | 0 | 키보드 |
| stdout | 1 | 터미널 화면 |
| stderr | 2 | 터미널 화면 |

stdout과 stderr는 화면에서 섞여 보여도 서로 다른 통로입니다.

## 리다이렉션

통로의 끝을 파일로 바꾸는 것이 <Term>리다이렉션</Term>입니다. 결과 한 줄과 에러 한 줄을 내는 명령으로 확인합니다.

```bash
(echo ok; ls /nope) > out.log          # 화면에 ls 에러가 보인다
cat out.log                            # ok
(echo ok; ls /nope) > all.log 2>&1     # 둘 다 파일로
cat all.log                            # ok 와 에러 두 줄
```

| 표기 | 뜻 |
| --- | --- |
| `> file` | stdout을 파일로(덮어쓰기) |
| `>> file` | stdout을 파일 끝에 덧붙이기 |
| `2> file` | stderr를 파일로 |
| `> file 2>&1` | stdout을 파일로, stderr도 같은 곳으로 |
| `< file` | 파일을 stdin으로 |

`2>&1`은 "2번을 지금 1번이 가리키는 곳으로"라는 뜻이라 순서가 중요합니다. `2>&1 > file`로 쓰면 stderr는 여전히 화면에 남습니다.

## 파이프

<Term>파이프</Term> `|`는 앞 명령의 stdout을 뒤 명령의 stdin에 바로 잇습니다. 두 프로그램은 동시에 돌며 데이터가 흐르는 대로 처리합니다.

```bash
kubectl logs <POD> | grep ERROR | tail -n 20
kubectl logs <POD> 2>&1 | grep timeout     # stderr도 넘기려면
```

파이프 전체의 종료 코드는 기본으로 **마지막 명령**의 것입니다. 앞이 실패해도 0이 될 수 있습니다.

```text
$ false | cat; echo $?
0
$ set -o pipefail; false | cat; echo $?
1
```

스크립트에서는 `set -o pipefail`을 켭니다([sh 명령어](../../infra/practice/shell.md)). 종료 코드 읽는 법은 [시그널과 종료 코드](./signal-exit-code.md)에 있습니다.

## 컨테이너 로그가 stdout인 이유

컨테이너 런타임은 컨테이너 1번 프로세스의 stdout과 stderr를 받아 파일로 저장합니다. `docker logs`와 `kubectl logs`가 보여 주는 것이 이것입니다. 앱이 컨테이너 안의 파일에만 로그를 쓰면 여기에 안 나오고, 컨테이너가 사라질 때 파일도 사라집니다. 그래서 앱은 stdout에 쓰고 [로그 수집](../../infra/ecosystem/logging.md)은 바깥에 맡깁니다. 공식 nginx 이미지는 로그 파일을 통로에 연결해 둡니다.

```text
$ ls -l /var/log/nginx/
access.log -> /dev/stdout
error.log -> /dev/stderr
```

## 버퍼링: 로그가 늦게 보인다

프로그램은 효율을 위해 출력을 모았다가 내보냅니다. 이것이 <Term>버퍼링</Term>입니다. 파이썬의 stdout은 터미널이면 줄마다, 파이프나 파일이면 버퍼가 차거나 끝날 때 내보냅니다.

```python
import time
print("start")
time.sleep(3)
print("end")
```

출력을 파일로 연결하고 1초 뒤에 열어 본 결과입니다.

| 실행 | 1초 뒤 파일 |
| --- | --- |
| `python3 b.py \| cat > out.txt` | 비어 있음 |
| `PYTHONUNBUFFERED=1 python3 b.py > out.txt` | `start` |

컨테이너에서는 stdout이 터미널이 아니라서, 앱이 비정상 종료하면 버퍼에 있던 마지막 로그가 사라질 수 있습니다. Dockerfile에 `ENV PYTHONUNBUFFERED=1`을 넣거나 `python -u`, `print(..., flush=True)`를 씁니다.

## 흔한 실수

- **stdout을 통신에 쓰는 프로그램에 로그 섞기.** [MCP](../../ai/agent/mcp.md)의 stdio 방식은 stdin과 stdout으로 메시지를 주고받습니다. 로그는 stderr로 보냅니다.
- **`> file`로 원본을 읽으면서 덮기.** `sort a.txt > a.txt`는 셸이 먼저 파일을 비워 내용이 사라집니다.

## 정리

1. 통로는 stdin 0, stdout 1, stderr 2
2. `>`, `<`는 파일로, `|`는 다른 프로세스로 연결
   - stderr까지 넘기려면 `2>&1`
3. 컨테이너 로그는 stdout과 stderr를 런타임이 모은 것
4. 터미널이 아니면 출력이 버퍼에 머물 수 있음

## 퀴즈

<Quiz items={[
  {ask: '"python train.py > train.log"로 실행했더니 에러 traceback은 화면에 나오고 파일에는 없습니다. 이유는 무엇입니까?', opts: ['traceback은 stderr로 나가는데 stdout만 파일로 보냈다', '파일이 가득 찼다', '버퍼링 때문에 화면에만 나온다'], ans: 0, why: '>는 1번만 바꿉니다. 둘 다 담으려면 > train.log 2>&1로 씁니다.'},
  {ask: '파드는 요청을 처리하고 있는데 kubectl logs에 print 출력이 한참 뒤에야 나옵니다. 무엇을 해 보겠습니까?', opts: ['PYTHONUNBUFFERED=1을 설정한다', 'CPU limit을 낮춘다', 'stderr를 닫는다'], ans: 0, why: '컨테이너의 stdout은 터미널이 아니라서 파이썬이 출력을 모았다가 내보냅니다.'},
]} />

## 영상으로 보기

- [Linux - IO Redirection 1 : output](https://www.youtube.com/watch?v=kpcEoSiMgnU): 생활코딩, 약 13분

<details>
<summary>더 깊이: 파일 디스크립터, 파이프 버퍼, 참고한 문서</summary>

**파일 디스크립터.** 0, 1, 2는 프로세스가 연 파일에 붙는 번호의 처음 세 개입니다. 파일이나 소켓을 더 열면 3번부터 붙습니다. `ls -l /proc/<PID>/fd`로 각 번호가 어디에 연결됐는지 봅니다.

**파이프 버퍼.** 파이프는 커널 안의 크기가 정해진 버퍼입니다. 가득 차면 쓰는 쪽이 기다립니다. 자식 프로세스의 출력을 파이프로 받으면서 읽지 않으면 자식이 멈춰 버릴 수 있습니다. 파이썬에서는 `communicate()`를 씁니다.

참고한 문서

- pipe(7): https://man7.org/linux/man-pages/man7/pipe.7.html
- Python -u 옵션: https://docs.python.org/3/using/cmdline.html
- 쿠버네티스 로깅: https://kubernetes.io/docs/concepts/cluster-administration/logging/

</details>
