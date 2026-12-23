---
title: Shell (sh)
sidebar_position: 4
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

셸 스크립트를 쓰고 읽을 때 자주 나오는 문법입니다. 항목을 누르면 설명, 사용 목적, 함께 알아 둘 것, 자주 쓰는 형태가 펼쳐집니다. `<FILE>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다. `sh`와 `bash`에서 다르게 동작하는 것은 따로 적었습니다. `grep`이나 `awk` 같은 명령은 [Linux](./linux.md)에 있습니다.

## 스크립트 시작하기

<details className="command">
<summary>`#!/usr/bin/env bash`</summary>

스크립트 첫 줄에 적어 어떤 프로그램으로 실행할지 정합니다. <Term>shebang</Term>이라고 부릅니다. `sh`는 어디에나 있는 기본 <Term>셸</Term>이고 `bash`는 배열이나 `[[ ]]` 같은 기능을 더한 셸입니다. Ubuntu의 `sh`는 dash, Alpine의 `sh`는 BusyBox라서 bash 문법이 동작하지 않습니다.

**사용 목적**: 실행하는 사람의 셸과 상관없이 같은 셸로 돌게 합니다. bash가 없는 작은 이미지에서 돌릴 스크립트는 `#!/bin/sh`로 시작하고 기본 문법만 씁니다.

**자주 쓰는 형태**

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "start: $(date)"
```

**주의**: `sh <SCRIPT>`로 실행하면 첫 줄은 무시되고 `sh`로 돕니다. bash 스크립트가 `[[: not found`로 실패하면 이 경우가 많습니다.

</details>

<details className="command">
<summary>`bash <SCRIPT>`</summary>

스크립트를 실행합니다. `./<SCRIPT>`로 실행하려면 실행 권한이 있어야 하고 `bash <SCRIPT>`는 읽기 권한만 있으면 됩니다. 둘 다 새 셸에서 돌아 안에서 바꾼 변수와 폴더는 지금 셸에 남지 않습니다.

**사용 목적**: 스크립트를 돌리고 어디서 틀렸는지 찾습니다.

**함께 알아 둘 것**

- `-x`: 실행하는 줄을 값이 채워진 상태로 보여 줍니다. 디버깅에 가장 많이 씁니다.
- `-n`: 실행하지 않고 문법만 검사합니다.
- `-c`: 파일 대신 문자열을 실행합니다.

**자주 쓰는 형태**

```bash
chmod +x <SCRIPT>
./<SCRIPT>

# 한 줄씩 보며 실행
bash -x <SCRIPT>

# 문법만 검사
bash -n <SCRIPT>
```

</details>

<details className="command">
<summary>`set -euo pipefail`</summary>

문제가 생기면 스크립트를 바로 멈추게 합니다. 셸은 원래 명령이 실패해도 다음 줄을 계속 실행합니다.

**사용 목적**: 배포나 백업 스크립트에서 앞 단계가 실패했는데 뒤 단계가 도는 사고를 막습니다. 첫 줄 바로 아래에 둡니다.

**함께 알아 둘 것**

- `-e`: 명령이 실패하면 멈춥니다. `if` 조건이나 `||` 앞의 명령은 예외입니다.
- `-u`: 정하지 않은 변수를 쓰면 멈춥니다. 변수 이름 오타를 잡습니다.
- `-o pipefail`: <Term>파이프</Term> 가운데 하나라도 실패하면 전체를 실패로 봅니다. 없으면 마지막 명령의 결과만 봅니다.
- `-x`: 실행하는 줄을 보여 줍니다. `set +x`로 끕니다.

**자주 쓰는 형태**

```bash
set -euo pipefail

# 실패해도 괜찮은 명령은 따로 표시
rm <FILE> || true
```

**주의**: `pipefail`은 오래된 `sh`에 없습니다. `#!/bin/sh`에서는 `set -eu`를 씁니다. `-x`를 켜면 비밀번호도 로그에 찍힙니다.

</details>

<details className="command">
<summary>`source <FILE>`</summary>

파일의 내용을 새 셸이 아니라 지금 셸에서 실행합니다. 그래서 안에서 정한 변수와 함수가 그대로 남습니다. `sh`에서는 `.`을 씁니다.

**사용 목적**: `.env`나 Python 가상 환경을 지금 셸에 적용하고 여러 스크립트가 함께 쓰는 함수를 불러옵니다.

**자주 쓰는 형태**

```bash
source .venv/bin/activate

# .env의 값을 자식 프로세스에도 넘기기
set -a
. ./.env
set +a
```

</details>

## 변수와 따옴표

<details className="command">
<summary>`<NAME>=<VALUE>`</summary>

변수를 정합니다. `=` 앞뒤에 공백을 두면 안 됩니다. 쓸 때는 앞에 `$`를 붙이고 뒤에 글자가 이어지면 `${NAME}`으로 감쌉니다.

**사용 목적**: 경로나 이미지 tag처럼 여러 번 쓰는 값을 한곳에 둡니다.

**함께 알아 둘 것**

- `readonly`: 바꿀 수 없게 합니다.
- `local`: 함수 안에서만 쓰는 변수로 만듭니다.
- `unset`: 변수를 지웁니다.

**자주 쓰는 형태**

```bash
IMAGE="<IMAGE_NAME>"
TAG=$(date +%Y%m%d)
echo "${IMAGE}:${TAG}"
```

</details>

<details className="command">
<summary>`export <NAME>=<VALUE>`</summary>

변수를 <Term k="환경변수">환경 변수</Term>로 만들어 이 <Term>셸</Term>에서 실행하는 프로그램에 넘깁니다. `export` 없이 정한 변수는 셸 안에서만 보입니다. 이 셸을 닫으면 사라집니다.

**사용 목적**: 앱이 읽을 설정값을 넘깁니다.

**함께 알아 둘 것**

- `-p`: 내보낸 변수를 모두 보여 줍니다.

**자주 쓰는 형태**

```bash
export LOG_LEVEL=debug

# 이 명령에만 넘기기
LOG_LEVEL=debug python app.py

# 지금 환경 변수 보기
env | sort
```

</details>

<details className="command">
<summary>`"$VAR" / '$VAR'`</summary>

큰따옴표 안에서는 변수와 `$( )`가 값으로 바뀌고 작은따옴표 안에서는 글자 그대로 남습니다. 따옴표 없이 쓰면 값이 공백에서 나뉘고 `*`가 파일 이름으로 바뀝니다.

**사용 목적**: 공백이 든 파일 이름이나 빈 값 때문에 스크립트가 깨지는 일을 막습니다. 변수는 기본으로 큰따옴표로 감쌉니다.

**자주 쓰는 형태**

```bash
NAME="my file.txt"
rm "$NAME"      # 파일 하나를 지운다
rm $NAME        # my와 file.txt 두 개로 나뉜다

echo "$HOME"    # /home/user
echo '$HOME'    # $HOME
```

</details>

<details className="command">
<summary>`${VAR:-<DEFAULT>}`</summary>

변수가 없거나 비어 있을 때 대신 쓸 값을 정합니다. 같은 자리에 다른 기호를 넣으면 멈추게 하거나 값의 일부를 잘라낼 수 있습니다.

**사용 목적**: 설정하지 않으면 기본값을 쓰고, 꼭 필요한 값이 빠지면 바로 멈추게 합니다.

**함께 알아 둘 것**

- `${VAR:-값}`: 없거나 비어 있으면 이 값을 씁니다. 변수는 바뀌지 않습니다.
- `${VAR:=값}`: 없거나 비어 있으면 변수에 이 값을 넣습니다.
- `${VAR:?메시지}`: 없거나 비어 있으면 메시지를 내고 멈춥니다.
- `${VAR#패턴}`, `${VAR##패턴}`: 앞에서 짧게, 길게 잘라냅니다.
- `${VAR%패턴}`, `${VAR%%패턴}`: 뒤에서 짧게, 길게 잘라냅니다.
- `${#VAR}`: 글자 수입니다.

**자주 쓰는 형태**

```bash
PORT="${PORT:-8080}"
: "${DB_PASSWORD:?DB_PASSWORD가 필요합니다}"

FILE=/data/backup.tar.gz
echo "${FILE##*/}"     # backup.tar.gz
echo "${FILE%.tar.gz}" # /data/backup
```

</details>

<details className="command">
<summary>`$(<COMMAND>)`</summary>

명령을 실행하고 그 출력을 값으로 씁니다. 끝의 줄바꿈은 빠집니다. 예전 문법인 백틱보다 겹쳐 쓰기 쉽습니다.

**사용 목적**: 날짜, git commit, 다른 명령의 결과를 변수에 담습니다.

**자주 쓰는 형태**

```bash
COMMIT=$(git rev-parse --short HEAD)
COUNT=$(wc -l < <FILE>)

# 숫자 계산은 괄호 두 개
NEXT=$((COUNT + 1))
```

</details>

## 인자와 결과

<details className="command">
<summary>`$1 / $@ / $#`</summary>

스크립트나 함수에 넘어온 인자입니다. `$1`은 첫 번째, `$@`는 전부, `$#`은 개수, `$0`은 스크립트 이름입니다.

**사용 목적**: 환경 이름이나 버전을 밖에서 받아 같은 스크립트를 여러 곳에 씁니다.

**함께 알아 둘 것**

- `"$@"`: 인자를 나뉜 그대로 다음 명령에 넘깁니다. 따옴표를 꼭 붙입니다.
- `shift`: 첫 번째 인자를 버리고 하나씩 당깁니다.

**자주 쓰는 형태**

```bash
if [ "$#" -lt 1 ]; then
  echo "사용법: $0 <ENVIRONMENT>" >&2
  exit 1
fi
ENVIRONMENT="$1"
shift
echo "남은 인자: $*"
```

</details>

<details className="command">
<summary>`$?`</summary>

바로 앞 명령의 <Term>종료 코드</Term>입니다. 0이면 성공이고 나머지는 실패입니다. 127은 명령을 찾지 못한 것, 126은 실행 권한이 없는 것, 130은 `Ctrl+C`로 끝난 것입니다.

**사용 목적**: 명령이 성공했는지 확인합니다. 스크립트가 끝날 때는 `exit <NUMBER>`로 결과를 알립니다.

**자주 쓰는 형태**

```bash
<COMMAND>
echo $?

# 대개는 if에 명령을 바로 넣는다
if ! <COMMAND>; then
  echo "실패했습니다" >&2
  exit 1
fi
```

**주의**: 다음 명령을 실행하면 값이 바뀝니다. 나중에 쓰려면 바로 변수에 담습니다.

</details>

<details className="command">
<summary>`<COMMAND_1> && <COMMAND_2>`</summary>

앞 명령이 성공할 때만 뒤 명령을 실행합니다. `||`는 앞이 실패할 때만, `;`은 결과와 상관없이 실행합니다.

**사용 목적**: 빌드가 성공했을 때만 배포하는 식으로 순서를 묶습니다.

**함께 알아 둘 것**

- `&&`: 성공하면 이어서 실행합니다.
- `||`: 실패하면 대신 실행합니다.
- `;`: 항상 이어서 실행합니다.

**자주 쓰는 형태**

```bash
npm run build && npm run deploy

# 폴더로 못 들어가면 멈추기
cd <DIRECTORY> || exit 1
```

**주의**: `A && B || C`는 `if-else`와 다릅니다. A가 성공해도 B가 실패하면 C까지 실행됩니다.

</details>

## 조건과 반복

<details className="command">
<summary>`if [ <CONDITION> ]; then ... fi`</summary>

조건이 맞으면 안의 명령을 실행합니다. `[`는 명령이라서 앞뒤에 공백이 꼭 있어야 합니다. bash에서는 `[[ ]]`가 더 안전하고 `=~`로 <Term>정규식</Term>도 비교할 수 있습니다.

**사용 목적**: 파일이 있는지, 값이 비었는지에 따라 다르게 처리합니다.

**함께 알아 둘 것**

- `-f`, `-d`, `-e`: 파일이면, 폴더면, 무엇이든 있으면 참입니다.
- `-z`, `-n`: 글자가 비었으면, 비어 있지 않으면 참입니다.
- `=`, `!=`: 글자가 같은지 비교합니다.
- `-eq`, `-ne`, `-lt`, `-le`, `-gt`, `-ge`: 숫자를 비교합니다.
- `!`: 조건을 뒤집습니다.

**자주 쓰는 형태**

```bash
if [ -f .env ]; then
  . ./.env
elif [ -z "${CI:-}" ]; then
  echo ".env가 없습니다" >&2
  exit 1
fi

# bash에서 정규식 비교
if [[ "$TAG" =~ ^v[0-9]+ ]]; then echo "release"; fi
```

</details>

<details className="command">
<summary>`for <NAME> in <LIST>; do ... done`</summary>

목록의 값을 하나씩 변수에 넣어 반복합니다. 파일 이름 패턴, 명령 결과, 숫자 범위를 목록으로 쓸 수 있습니다.

**사용 목적**: 여러 파일이나 서버에 같은 작업을 합니다.

**함께 알아 둘 것**

- `continue`: 이번 차례를 건너뜁니다.
- `break`: 반복을 끝냅니다.

**자주 쓰는 형태**

```bash
for f in *.json; do
  [ -e "$f" ] || continue
  echo "처리: $f"
done

# 여러 서버에 같은 명령
for host in <HOST_1> <HOST_2>; do
  ssh "$host" uptime
done

# 1부터 5까지
for i in $(seq 1 5); do echo "$i"; done
```

**주의**: 맞는 파일이 없으면 `*.json`이라는 글자가 그대로 들어옵니다. 첫 예의 `[ -e "$f" ]`가 이 경우를 거릅니다.

</details>

<details className="command">
<summary>`while read -r <LINE>; do ... done < <FILE>`</summary>

파일을 한 줄씩 읽어 처리합니다. `while` 뒤에 다른 조건을 적으면 그 조건이 맞는 동안 반복합니다.

**사용 목적**: 목록 파일을 한 줄씩 처리하거나 서비스가 뜰 때까지 기다립니다.

**함께 알아 둘 것**

- `read -r`: 역슬래시를 바꾸지 않고 그대로 읽습니다.
- `IFS=`: 줄 앞뒤의 공백을 남깁니다.

**자주 쓰는 형태**

```bash
while IFS= read -r line; do
  echo "$line"
done < <FILE>

# 서비스가 뜰 때까지 최대 60초 기다리기
n=0
until curl -fsS <URL> > /dev/null 2>&1; do
  n=$((n + 1))
  [ "$n" -ge 30 ] && { echo "시간 초과" >&2; exit 1; }
  sleep 2
done
```

**주의**: 반복 안에서 `ssh`를 쓰면 남은 줄을 `ssh`가 읽어 버려 한 번만 돌고 끝납니다. `ssh -n`으로 막습니다.

</details>

<details className="command">
<summary>`case "$VAR" in ... esac`</summary>

값 하나를 여러 패턴과 견줘 맞는 곳을 실행합니다. 패턴에 `*`와 `|`를 쓸 수 있고 패턴마다 `;;`로 끝냅니다.

**사용 목적**: `start`, `stop` 같은 하위 명령이나 옵션을 나눠 처리합니다.

**자주 쓰는 형태**

```bash
case "${1:-}" in
  start)      echo "시작" ;;
  stop|down)  echo "중지" ;;
  *)          echo "사용법: $0 start|stop" >&2; exit 1 ;;
esac
```

</details>

<details className="command">
<summary>`<NAME>() { ... }`</summary>

여러 명령을 함수로 묶습니다. 인자는 스크립트처럼 `$1`, `$@`로 받습니다. `return`은 값이 아니라 <Term>종료 코드</Term>를 돌려주므로 값은 `echo`로 출력하고 `$( )`로 받습니다.

**사용 목적**: 로그 출력이나 재시도처럼 반복하는 일을 한곳에 둡니다.

**함께 알아 둘 것**

- `local`: 변수를 함수 안에만 둡니다.
- `return`: 종료 코드를 정하고 함수를 끝냅니다.

**자주 쓰는 형태**

```bash
log() {
  echo "[$(date +%H:%M:%S)] $*" >&2
}

retry() {
  local n=0
  until "$@"; do
    n=$((n + 1))
    [ "$n" -ge 3 ] && return 1
    sleep 1
  done
}

log "배포 시작"
retry curl -fsS <URL>
```

</details>

## 입력과 출력

<details className="command">
<summary>`<COMMAND> > <FILE>`</summary>

출력을 화면 대신 파일에 씁니다. <Term>표준 출력</Term>은 1번, <Term>표준 오류</Term>는 2번이고 `>`는 1번만 보냅니다. 오류까지 담으려면 `2>&1`을 뒤에 붙입니다.

**사용 목적**: 로그를 파일로 남기고 필요 없는 출력을 버립니다.

**함께 알아 둘 것**

- `>`: 파일을 비우고 새로 씁니다.
- `>>`: 파일 끝에 덧붙입니다.
- `2>`: 오류만 파일로 보냅니다.
- `2>&1`: 오류를 표준 출력과 같은 곳으로 보냅니다.
- `<`: 파일을 입력으로 넣습니다.
- `/dev/null`: 버리는 곳입니다.

**자주 쓰는 형태**

```bash
# 출력과 오류를 함께 덧붙이기
<COMMAND> >> <LOG_FILE> 2>&1

# 모두 버리고 성공 여부만 보기
<COMMAND> > /dev/null 2>&1

# 오류 메시지는 표준 오류로 보내기
echo "실패" >&2
```

**주의**: 순서가 중요합니다. `2>&1 > <FILE>`로 쓰면 오류는 화면에 남습니다. 읽는 파일에 바로 `>`를 쓰면 읽기 전에 파일이 비워집니다.

</details>

<details className="command">
<summary>`<COMMAND_1> | <COMMAND_2>`</summary>

앞 명령의 표준 출력을 뒤 명령의 입력으로 넘깁니다. 표준 오류는 넘어가지 않습니다. `tee`를 끼우면 화면에 보이면서 파일에도 남습니다.

**사용 목적**: 작은 명령을 이어 필요한 결과를 만듭니다.

**함께 알아 둘 것**

- `2>&1 |`: 오류까지 함께 넘깁니다.
- `tee`: 화면과 파일에 함께 씁니다. `-a`는 덧붙이기입니다.

**자주 쓰는 형태**

```bash
ps aux | grep '<PATTERN>' | grep -v grep

# 화면에서 보면서 파일에도 남기기
<COMMAND> 2>&1 | tee -a <LOG_FILE>
```

**주의**: <Term>파이프</Term> 오른쪽의 `while` 안에서 바꾼 변수는 밖에 남지 않습니다. 새 셸에서 돌기 때문입니다.

</details>

<details className="command">
<summary>`cat <<'EOF' ... EOF`</summary>

여러 줄의 글을 명령에 넣습니다. <Term>heredoc</Term>이라고 부릅니다. 시작의 `EOF`를 따옴표로 감싸면 변수가 바뀌지 않고, 감싸지 않으면 값이 채워집니다.

**사용 목적**: 스크립트 안에서 설정 파일을 만들거나 여러 줄의 SQL과 YAML을 넘깁니다.

**함께 알아 둘 것**

- `<<EOF`: 변수를 값으로 바꿉니다.
- `<<'EOF'`: 글자 그대로 둡니다.
- `<<-EOF`: 줄 앞의 탭을 없앱니다. 공백은 없어지지 않습니다.

**자주 쓰는 형태**

```bash
# 변수를 채워 파일 만들기
cat > app.env <<EOF
PORT=${PORT}
CREATED=$(date +%F)
EOF

# YAML을 파일 없이 바로 적용
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Namespace
metadata:
  name: <NAMESPACE>
EOF
```

**주의**: 끝의 `EOF`는 줄 맨 앞에 혼자 있어야 합니다. 앞뒤에 공백이 있으면 끝으로 보지 않습니다.

</details>

## 실행 제어

<details className="command">
<summary>`<COMMAND> &`</summary>

명령을 <Term>백그라운드</Term>에서 실행하고 바로 다음 명령을 받습니다. `nohup`을 앞에 붙이면 접속이 끊겨도 계속 돕니다.

**사용 목적**: 오래 걸리는 작업을 띄워 두거나 여러 작업을 동시에 돌립니다.

**함께 알아 둘 것**

- `nohup`: 터미널을 닫아도 끝나지 않게 합니다.
- `jobs`: 이 셸의 백그라운드 작업을 보여 줍니다.
- `fg`, `bg`: 작업을 앞으로 가져오거나 뒤에서 이어 돌립니다. `Ctrl+Z`로 멈춘 작업에 씁니다.
- `wait`: 백그라운드 작업이 끝날 때까지 기다립니다.
- `$!`: 방금 띄운 작업의 <Term>PID</Term>입니다.

**자주 쓰는 형태**

```bash
# 접속을 끊어도 계속 돌리기
nohup ./<SCRIPT> > <LOG_FILE> 2>&1 &
echo $!

# 두 작업을 동시에 돌리고 모두 기다리기
./<SCRIPT_1> &
./<SCRIPT_2> &
wait
```

**주의**: 인자 없는 `wait`는 작업이 실패해도 성공으로 끝납니다. 실패를 잡으려면 PID마다 `wait <PID>`를 합니다.

</details>

<details className="command">
<summary>`trap '<COMMAND>' EXIT`</summary>

스크립트가 끝나거나 <Term k="시그널">신호</Term>를 받을 때 실행할 명령을 정해 둡니다. bash에서 `EXIT`는 정상으로 끝나든 오류나 `Ctrl+C`로 끝나든 실행됩니다. `kill -9`로 죽으면 실행되지 않습니다.

**사용 목적**: 임시 파일을 지우고 띄워 둔 프로세스를 정리합니다.

**함께 알아 둘 것**

- `EXIT`: 스크립트가 끝날 때입니다.
- `INT`, `TERM`: `Ctrl+C`를 눌렀을 때와 종료 신호를 받았을 때입니다.
- `ERR`: 명령이 실패했을 때입니다. bash에만 있습니다.

**자주 쓰는 형태**

```bash
TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

# 실패한 줄 번호 남기기 (bash)
trap 'echo "실패: $LINENO번째 줄" >&2' ERR
```

</details>

<details className="command">
<summary>`exec "$@"`</summary>

새 프로세스를 만들지 않고 지금 셸을 그 명령으로 바꿉니다. 뒤에 적은 줄은 실행되지 않습니다.

**사용 목적**: 컨테이너의 시작 스크립트 마지막 줄에 씁니다. 앱이 1번 <Term>프로세스</Term>가 되어 `docker stop`이 보내는 <Term>SIGTERM</Term>을 직접 받고 정상 종료합니다.

**자주 쓰는 형태**

```bash
#!/bin/sh
set -eu

python manage.py migrate
exec "$@"
```

</details>

<details className="command">
<summary>`timeout <DURATION> <COMMAND>`</summary>

정한 시간이 지나면 명령을 끝냅니다. 시간이 넘으면 <Term>종료 코드</Term>가 124입니다. Linux의 coreutils에 들어 있고 Mac에는 기본으로 없습니다.

**사용 목적**: 응답 없는 명령 때문에 스크립트가 멈춰 있는 일을 막습니다.

**함께 알아 둘 것**

- `-k`: 종료 신호를 보내고도 안 끝나면 얼마 뒤 강제로 죽일지 정합니다.
- `-s`: 보낼 신호를 정합니다.

**자주 쓰는 형태**

```bash
timeout -k 5 30 <COMMAND>
```

</details>

## 터미널에서 빨리 쓰기

<details className="command">
<summary>`history`</summary>

지금까지 친 명령을 번호와 함께 보여 줍니다. `Ctrl+R`을 누르고 글자를 치면 그 글자가 든 옛 명령을 찾아 줍니다.

**사용 목적**: 전에 쳤던 긴 명령을 다시 씁니다.

**함께 알아 둘 것**

- `Ctrl+R`: 옛 명령을 찾습니다. 다시 누르면 더 옛것으로 갑니다.
- `!!`: 바로 앞 명령입니다.
- `!$`: 바로 앞 명령의 마지막 인자입니다.
- `!<NUMBER>`: 그 번호의 명령을 실행합니다.

**자주 쓰는 형태**

```bash
history | grep docker

# 권한 때문에 실패한 명령을 sudo로 다시
sudo !!
```

**주의**: 명령에 적은 비밀번호도 기록에 남습니다.

</details>

<details className="command">
<summary>`Ctrl+A / Ctrl+E`</summary>

줄의 맨 앞과 맨 끝으로 커서를 옮깁니다. bash와 zsh에서 함께 쓰는 단축키입니다.

**사용 목적**: 긴 명령을 화살표로 오가지 않고 고칩니다.

**함께 알아 둘 것**

- `Ctrl+A`, `Ctrl+E`: 맨 앞, 맨 끝으로 갑니다.
- `Ctrl+U`: bash에서는 커서 앞을, zsh에서는 줄 전체를 지웁니다.
- `Ctrl+K`: 커서 뒤를 모두 지웁니다.
- `Ctrl+W`: 커서 앞의 단어 하나를 지웁니다.
- `Ctrl+L`: 화면을 비웁니다.
- `Ctrl+C`: 실행 중인 명령을 끝냅니다.
- `Ctrl+D`: 입력을 끝냅니다. 빈 줄에서 누르면 셸을 나갑니다.
- `Ctrl+Z`: 실행 중인 명령을 잠시 멈춥니다.

**자주 쓰는 형태**

```bash
# 오래 쓰던 명령을 잠시 멈추고 뒤에서 이어 돌리기
# Ctrl+Z를 누른 뒤
bg
```

</details>

<details className="command">
<summary>`alias <NAME>='<COMMAND>'`</summary>

긴 명령에 짧은 이름을 붙입니다. 지금 <Term>셸</Term>에서만 유지되므로 계속 쓰려면 `~/.bashrc`나 `~/.zshrc`에 적습니다. 스크립트 안에서는 기본으로 동작하지 않습니다.

**사용 목적**: 자주 치는 명령을 줄입니다.

**함께 알아 둘 것**

- `unalias`: 별명을 지웁니다.

**자주 쓰는 형태**

```bash
alias k='kubectl'
alias dps="docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'"

# 고친 설정을 지금 셸에 반영
source ~/.bashrc
```

</details>

<details className="command">
<summary>`command -v <NAME>`</summary>

명령이 어디에 있는지 보여 줍니다. 별명이나 함수인지도 알려 줍니다. 없으면 실패로 끝나고 `which`와 달리 모든 `sh`에서 됩니다.

**사용 목적**: 필요한 도구가 설치돼 있는지 스크립트 앞부분에서 확인합니다. 같은 이름의 프로그램이 여러 개일 때 어느 것이 실행되는지도 봅니다.

**자주 쓰는 형태**

```bash
command -v jq > /dev/null || { echo "jq가 필요합니다" >&2; exit 1; }

# 같은 이름을 모두 보기 (bash, zsh)
type -a python
```

</details>
