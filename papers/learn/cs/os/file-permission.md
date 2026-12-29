---
title: 파일 권한과 사용자 (permission, UID)
sidebar_position: 10
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import PermissionBits from '@site/src/components/viz/cs/os/PermissionBits';

리눅스는 파일마다 누가 읽고, 쓰고, 실행할 수 있는지를 적어 둡니다. <Term>프로세스</Term>는 어떤 사용자 번호로 도는지에 따라 그 범위 안에서만 움직입니다.

이런 상황에서 쓰입니다.

- **컨테이너에서 `Permission denied`로 파일을 못 쓸 때**
- **스크립트를 `./run.sh`로 실행했더니 거절될 때**
- **SSH가 개인 키 권한이 너무 열려 있다며 거절할 때**
- **파드를 root가 아닌 사용자로 돌리도록 바꿀 때**

## 배경

여러 사람과 여러 서비스가 한 서버를 함께 씁니다. 웹 서버가 DB의 데이터 파일이나 남의 개인 키를 읽을 수 있으면 웹 서버 하나가 뚫렸을 때 전부 새어 나갑니다. 그래서 파일에는 주인과 <Term k="권한 비트">권한</Term>이 있습니다.

## rwx와 숫자 표기

`ls -l`의 첫 칸이 권한입니다.

```text
-rw-r--r--    1 root     root             8 Dec 29 05:59 run.sh
```

<PermissionBits />

r(읽기)은 4, w(쓰기)는 2, x(실행)는 1이고 묶음마다 더합니다.

| 표기 | 계산 | 쓰는 곳 |
| --- | --- | --- |
| 644 | 6 = 4+2, 4, 4 | 일반 파일. 주인만 수정 |
| 755 | 7 = 4+2+1, 5 = 4+1, 5 | 실행 파일, 디렉터리 |
| 600 | 6 = 4+2, 0, 0 | 개인 키, 비밀번호 파일 |

디렉터리에서는 뜻이 조금 다릅니다. r은 이름 목록 보기, w는 안에 파일을 만들고 지우기, x는 그 안으로 들어가기입니다. 파일을 지울 수 있는지는 파일의 권한이 아니라 **디렉터리의 w**가 정합니다.

실행 권한이 없으면 내용이 맞아도 실행되지 않습니다.

```text
$ ./run.sh
sh: ./run.sh: Permission denied      # 종료 코드 126
$ chmod 755 run.sh && ./run.sh
hi
```

## UID: 번호로 판단한다

커널은 이름이 아니라 <Term k="UID와 GID">UID</Term> 번호로 판단합니다. 프로세스의 UID가 파일 주인과 같으면 첫 묶음, 아니고 파일 그룹에 속하면 둘째, 둘 다 아니면 셋째를 적용합니다. <Term>root</Term>(UID 0)는 대부분의 검사를 건너뜁니다. 지금 누구인지는 `id`로 봅니다.

## 컨테이너에서 Permission denied

root가 만든 `755` 디렉터리에 UID 1000 사용자가 파일을 만들면 실패합니다.

```text
$ ls -ld data
drwxr-xr-x  ... root root ... data
$ su app -c "touch /tmp/data/x"      # app의 UID는 1000
touch: /tmp/data/x: Permission denied
```

1000은 주인도 그룹도 아니라 셋째 묶음 `r-x`가 적용되고, w가 없습니다. 컨테이너에서는 이미지에 만든 파일의 주인과 실행 사용자가 어긋나거나, 붙인 볼륨의 주인이 다를 때 이런 일이 생깁니다. 볼륨은 이름이 같아도 번호가 다르면 다른 사용자입니다.

```bash
id                    # 내가 몇 번인지
ls -ln /data          # 주인을 번호로 보기
```

이미지에서는 주인을 맞춰 복사합니다.

```dockerfile
COPY --chown=1000:1000 . /app
USER 1000
```

쿠버네티스에서는 <Term>securityContext</Term>로 정합니다. <Term>fsGroup</Term>은 볼륨의 그룹을 맞춰 주는 설정입니다(지원하는 볼륨 종류에서).

```yaml
spec:
  securityContext:
    runAsUser: 1000
    fsGroup: 1000
```

`chmod 777`은 누구나 고칠 수 있게 만듭니다. 주인과 그룹을 맞추는 쪽으로 해결합니다. 파드의 설정은 [파드 보안](../../infra/cluster/pod-security.md), 명령 옵션은 [Linux 명령어](../../infra/practice/linux.md)에 있습니다.

## SSH 개인 키와 chmod 600

SSH는 남이 읽을 수 있는 개인 키를 쓰지 않습니다. 644인 키를 읽게 하면 이렇게 거절합니다.

```text
@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @
Permissions 0644 for './k' are too open.
It is required that your private key files are NOT accessible by others.
This private key will be ignored.
```

`chmod 600 <KEY_FILE>`로 주인만 읽고 쓰게 하면 됩니다. 쿠버네티스 Secret을 파일로 붙일 때도 `defaultMode: 0400`처럼 권한을 정할 수 있습니다.

## 정리

1. 권한은 소유자, 그룹, 그 밖 세 묶음의 rwx
   - r=4, w=2, x=1을 더해 숫자로
2. 커널은 UID와 GID 번호로 판단
3. 컨테이너의 Permission denied는 실행 UID와 파일 주인 번호부터 확인
4. 개인 키는 600

## 퀴즈

<Quiz items={[
  {ask: '파일 권한이 640이고 주인은 UID 1000, 그룹은 GID 2000입니다. UID 1001, 그룹 2000에 속한 프로세스는 무엇을 할 수 있습니까?', opts: ['읽기만', '읽기와 쓰기', '아무것도 못 함'], ans: 0, why: '주인이 아니고 그룹에 속하므로 둘째 숫자 4(r)가 적용됩니다.'},
  {ask: '파드를 runAsUser 1000으로 바꾼 뒤 기존 볼륨에 로그 파일을 못 씁니다. ls -ln을 보니 디렉터리 주인이 0:0이고 권한은 755입니다. 알맞은 해결은 무엇입니까?', opts: ['디렉터리의 주인이나 그룹을 실행 번호에 맞춘다(fsGroup 등)', '파일 이름을 바꾼다', '컨테이너를 재시작한다'], ans: 0, why: 'UID 1000에게는 셋째 묶음 r-x만 적용됩니다. 소유를 맞추고 필요한 쓰기 권한만 줍니다.'},
]} />

## 영상으로 보기

- [리눅스 권한의 이해, r w x permission, chmod](https://www.youtube.com/watch?v=UM3n4rlteP0): IT기초탄탄, 약 8분

<details>
<summary>더 깊이: umask, capability, 참고한 문서</summary>

**umask.** 새 파일의 기본 권한에서 빼는 값입니다. 흔한 값 022면 파일은 666에서 644로, 디렉터리는 777에서 755로 만들어집니다.

**capability.** 리눅스는 root의 권한을 잘게 나눠 둡니다. 예를 들어 1024 미만 포트를 여는 권한은 `NET_BIND_SERVICE`입니다. 컨테이너에는 필요한 것만 남깁니다.

참고한 문서

- chmod(1): https://man7.org/linux/man-pages/man1/chmod.1.html
- capabilities(7): https://man7.org/linux/man-pages/man7/capabilities.7.html
- securityContext: https://kubernetes.io/docs/tasks/configure-pod-container/security-context/

</details>
