---
title: Linux
sidebar_position: 3
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

서버에서 자주 쓰는 Linux 명령어입니다. 명령어를 누르면 설명, 사용 목적, 대표 옵션, 자주 쓰는 형태가 펼쳐집니다. `<FILE>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다. Ubuntu와 RHEL 같은 서버를 기준으로 적었고 Mac에서는 옵션이 다른 명령이 있습니다. 명령을 묶어 스크립트로 만드는 방법은 [Shell](./shell.md)에 있습니다.

## 파일과 폴더

<details className="command">
<summary>`ls <PATH>`</summary>

폴더 안의 파일 목록을 보여 줍니다. `-l`을 붙이면 권한, 소유자, 크기, 수정 시각이 나옵니다. 맨 앞 글자가 `d`면 폴더, `-`면 파일, `l`이면 <Term>심볼릭 링크</Term>입니다.

**사용 목적**: 파일이 있는지, 누구 소유인지, 언제 바뀌었는지 확인합니다.

**대표 옵션**

- `-l`: 자세한 정보를 한 줄씩 보여 줍니다.
- `-a`: `.env`처럼 점으로 시작하는 숨은 파일도 보여 줍니다.
- `-h`: 크기를 KB, MB 단위로 바꿉니다. `-l`과 함께 씁니다.
- `-t`: 최근에 바뀐 순서로 정렬합니다.
- `-S`: 큰 순서로 정렬합니다.
- `-r`: 순서를 뒤집습니다.
- `-d`: 폴더 안이 아니라 폴더 자체의 정보를 봅니다.

**자주 쓰는 형태**

```bash
# 가장 최근에 바뀐 파일이 맨 아래에 오게 보기
ls -lahtr <PATH>

# 폴더 자체의 권한 보기
ls -ld <DIRECTORY>
```

</details>

<details className="command">
<summary>`cd <PATH>`</summary>

작업 폴더를 옮깁니다. 경로 없이 치면 홈 폴더로 갑니다. `..`은 한 단계 위, `~`는 홈 폴더, `-`는 바로 전에 있던 폴더입니다.

**사용 목적**: 폴더를 오갑니다. 지금 위치는 `pwd`로 봅니다.

**자주 쓰는 형태**

```bash
# 바로 전 폴더로 돌아가기
cd -

# 지금 위치 보기
pwd
```

</details>

<details className="command">
<summary>`mkdir <DIRECTORY>`</summary>

폴더를 만듭니다. 이미 있거나 중간 폴더가 없으면 오류가 납니다.

**사용 목적**: 로그나 데이터를 둘 폴더를 준비합니다.

**대표 옵션**

- `-p`: 중간 폴더까지 만들고 이미 있어도 오류를 내지 않습니다. 스크립트에서는 거의 항상 붙입니다.
- `-m`: 만들면서 권한을 정합니다.

**자주 쓰는 형태**

```bash
mkdir -p <PATH>/{data,logs,conf}
```

</details>

<details className="command">
<summary>`cp <SOURCE> <TARGET>`</summary>

파일을 복사합니다. 같은 이름의 파일이 있으면 묻지 않고 덮어씁니다. 폴더는 `-r`이나 `-a`를 붙여야 복사됩니다.

**사용 목적**: 설정 파일을 고치기 전에 원본을 남기거나 폴더를 통째로 백업합니다.

**대표 옵션**

- `-r`: 폴더를 안까지 복사합니다.
- `-a`: 폴더를 복사하면서 권한, 소유자, 시각, 링크를 유지합니다.
- `-p`: 파일의 권한과 시각을 유지합니다.
- `-i`: 덮어쓰기 전에 묻습니다.
- `-n`: 이미 있는 파일은 건너뜁니다.

**자주 쓰는 형태**

```bash
# 고치기 전에 날짜를 붙여 백업
cp -p <FILE> <FILE>.bak.$(date +%Y%m%d)

# 폴더 통째로 복사
cp -a <SOURCE_DIR> <TARGET_DIR>
```

</details>

<details className="command">
<summary>`mv <SOURCE> <TARGET>`</summary>

파일이나 폴더를 옮깁니다. 같은 폴더 안에서 쓰면 이름이 바뀝니다. 같은 디스크 안에서는 큰 파일도 바로 끝나고 다른 디스크로 옮기면 복사한 뒤 지우므로 오래 걸립니다.

**사용 목적**: 이름을 바꾸거나 파일을 정리합니다.

**대표 옵션**

- `-i`: 덮어쓰기 전에 묻습니다.
- `-n`: 이미 있는 파일은 덮어쓰지 않습니다.

**자주 쓰는 형태**

```bash
mv -i <OLD_NAME> <NEW_NAME>
```

</details>

<details className="command">
<summary>`rm <FILE>`</summary>

파일을 지웁니다. 휴지통이 없어 되돌릴 수 없습니다.

**사용 목적**: 필요 없는 파일과 폴더를 지웁니다.

**대표 옵션**

- `-r`: 폴더를 안까지 지웁니다.
- `-f`: 묻지 않고 지우고 파일이 없어도 오류를 내지 않습니다.
- `-i`: 하나씩 확인합니다.

**자주 쓰는 형태**

```bash
# 무엇이 지워지는지 먼저 보고 지우기
ls -d <PATH>/*.log
rm <PATH>/*.log

# 폴더 지우기
rm -r <DIRECTORY>
```

**주의**: `rm -rf "$DIR/"*`에서 `DIR`이 비어 있으면 `/` 아래를 지웁니다. 스크립트에서는 `"${DIR:?}"`로 써서 비어 있을 때 멈추게 합니다.

</details>

<details className="command">
<summary>`ln -s <TARGET> <LINK_NAME>`</summary>

다른 파일이나 폴더를 가리키는 심볼릭 링크를 만듭니다. 순서는 원본이 먼저이고 링크 이름이 나중입니다. 원본을 지우면 링크는 깨진 채로 남습니다.

**사용 목적**: `current` 링크가 새 버전 폴더를 가리키게 바꾸는 식으로 배포 경로를 고정합니다.

**대표 옵션**

- `-s`: 심볼릭 링크를 만듭니다. 빼면 <Term>하드 링크</Term>가 됩니다.
- `-f`: 같은 이름의 링크가 있으면 바꿉니다.
- `-n`: 링크가 폴더를 가리킬 때 그 폴더 안에 만들지 않고 링크 자체를 바꿉니다.

**자주 쓰는 형태**

```bash
# current가 새 버전을 가리키게 바꾸기
ln -sfn <RELEASE_DIR> current

# 링크가 실제로 가리키는 곳 보기
readlink -f current
```

</details>

<details className="command">
<summary>`find <PATH> <CONDITION>`</summary>

폴더 아래를 모두 뒤져 조건에 맞는 파일을 찾습니다. 조건을 여러 개 적으면 모두 맞는 것만 나옵니다.

**사용 목적**: 이름, 크기, 수정 시각으로 파일을 찾고 찾은 파일에 명령을 실행합니다.

**대표 옵션**

- `-name`, `-iname`: 이름으로 찾습니다. `-iname`은 대소문자를 가리지 않습니다.
- `-type`: 종류입니다. `f`는 파일, `d`는 폴더입니다.
- `-size`: 크기입니다. `+100M`은 100MB보다 큰 것입니다.
- `-mtime`: 수정한 날입니다. `+7`은 7일보다 오래된 것, `-1`은 하루 안에 바뀐 것입니다.
- `-maxdepth`: 몇 단계 아래까지 찾을지 정합니다. 다른 조건보다 앞에 둡니다.
- `-exec`: 찾은 파일마다 명령을 실행합니다. `{}` 자리에 파일 이름이 들어갑니다.
- `-delete`: 찾은 파일을 지웁니다. 맨 뒤에 둡니다.

**자주 쓰는 형태**

```bash
# 100MB보다 큰 파일 찾기
find <PATH> -type f -size +100M -exec ls -lh {} +

# 7일 지난 로그: 먼저 보고 나서 지우기
find <LOG_DIR> -name '*.log' -mtime +7
find <LOG_DIR> -name '*.log' -mtime +7 -delete
```

**주의**: `-delete`를 조건보다 앞에 두면 조건을 보기 전에 모두 지웁니다. 이름은 따옴표로 감쌉니다.

</details>

## 내용 보기와 찾기

<details className="command">
<summary>`cat <FILE>`</summary>

파일 내용을 끝까지 한 번에 출력합니다. 파일을 여러 개 주면 이어서 출력합니다.

**사용 목적**: 짧은 설정 파일을 보거나 파일 여러 개를 하나로 합칩니다. 긴 파일은 `less`로 봅니다.

**대표 옵션**

- `-n`: 줄 번호를 붙입니다.
- `-A`: 탭과 줄 끝을 기호로 보여 줍니다. Windows에서 만든 파일의 `^M`을 찾을 때 씁니다.

**자주 쓰는 형태**

```bash
# 파일 합치기
cat <FILE_1> <FILE_2> > <OUTPUT_FILE>

# 줄 끝 문자 확인
cat -A <FILE> | head
```

</details>

<details className="command">
<summary>`less <FILE>`</summary>

파일을 한 화면씩 보여 줍니다. 전체를 읽어 들이지 않아 큰 파일도 바로 열립니다. `/`로 찾고 `n`으로 다음 결과, `G`로 맨 끝, `g`로 맨 앞에 가고 `q`로 나옵니다.

**사용 목적**: 큰 로그 파일을 살펴봅니다. 고치지 않고 보기만 하므로 운영 서버에서 `vim`보다 안전합니다.

**대표 옵션**

- `-N`: 줄 번호를 붙입니다.
- `-S`: 긴 줄을 접지 않고 옆으로 넘겨 봅니다.
- `-R`: 색이 든 로그를 색 그대로 보여 줍니다.
- `+F`: 새로 쌓이는 내용을 따라갑니다. `Ctrl+C`로 멈추면 위로 올려 볼 수 있습니다.

**자주 쓰는 형태**

```bash
less -NS <FILE>

# 다른 명령의 긴 출력 보기
<COMMAND> | less
```

</details>

<details className="command">
<summary>`tail <FILE>`</summary>

파일의 끝부분을 보여 줍니다. 기본은 10줄입니다. 앞부분은 `head`로 봅니다.

**사용 목적**: 로그의 최근 내용을 보고 새로 쌓이는 줄을 지켜봅니다.

**대표 옵션**

- `-n`: 줄 수를 정합니다. `-n +2`는 두 번째 줄부터 끝까지입니다.
- `-f`: 새 줄을 계속 따라갑니다.
- `-F`: 로그 파일이 새 파일로 바뀌어도(<Term k="로그 회전">log rotation</Term>) 이어서 따라갑니다.

**자주 쓰는 형태**

```bash
# 최근 100줄부터 계속 보기
tail -n 100 -F <FILE>

# 오류만 골라 따라가기
tail -F <FILE> | grep --line-buffered -i error

# 앞 20줄 보기
head -n 20 <FILE>
```

</details>

<details className="command">
<summary>`grep <PATTERN> <FILE>`</summary>

패턴이 든 줄을 찾아 보여 줍니다. 패턴은 <Term>정규식</Term>입니다. 찾으면 <Term>종료 코드</Term>가 0, 못 찾으면 1이라 스크립트의 조건으로도 씁니다.

**사용 목적**: 로그에서 오류를 찾고 설정값이 어느 파일에 있는지 찾습니다.

**대표 옵션**

- `-i`: 대소문자를 가리지 않습니다.
- `-r`: 폴더 아래의 모든 파일에서 찾습니다.
- `-n`: 줄 번호를 붙입니다.
- `-v`: 패턴이 없는 줄만 보여 줍니다.
- `-l`: 줄 대신 파일 이름만 보여 줍니다.
- `-c`: 맞는 줄의 수를 셉니다.
- `-E`: `|`, `+`, `()`를 그대로 쓰는 확장 정규식을 씁니다.
- `-F`: 정규식이 아니라 글자 그대로 찾습니다.
- `-A`, `-B`, `-C`: 뒤, 앞, 앞뒤 몇 줄을 함께 보여 줍니다.
- `--include`: `-r`로 찾을 파일 이름을 좁힙니다.

**자주 쓰는 형태**

```bash
# 오류 앞뒤 5줄까지 보기
grep -n -i -C 5 'error' <FILE>

# 여러 낱말 가운데 하나라도 든 줄
grep -E 'ERROR|WARN|Timeout' <FILE>

# 설정 이름이 어느 YAML에 있는지 찾기
grep -rn --include='*.yaml' '<KEY>' <DIRECTORY>
```

</details>

<details className="command">
<summary>`wc <FILE>`</summary>

줄, 단어, 바이트 수를 셉니다.

**사용 목적**: 데이터가 몇 건인지, 검색 결과가 몇 줄인지 셉니다.

**대표 옵션**

- `-l`: 줄 수만 셉니다.
- `-c`: 바이트 수를 셉니다.
- `-m`: 글자 수를 셉니다. 한글은 바이트 수와 다릅니다.

**자주 쓰는 형태**

```bash
# 파일 개수 세기
find <DIRECTORY> -type f | wc -l
```

</details>

<details className="command">
<summary>`diff <FILE_1> <FILE_2>`</summary>

두 파일의 다른 부분을 보여 줍니다. 같으면 아무것도 나오지 않고 종료 코드가 0입니다.

**사용 목적**: 서버마다 설정이 같은지, 백업본에서 무엇이 바뀌었는지 비교합니다.

**대표 옵션**

- `-u`: git과 같은 형식으로 앞뒤 줄까지 보여 줍니다.
- `-r`: 폴더끼리 비교합니다.
- `-q`: 내용은 빼고 다른 파일 이름만 보여 줍니다.
- `-w`: 공백 차이는 무시합니다.

**자주 쓰는 형태**

```bash
diff -u <OLD_FILE> <NEW_FILE>

# 다른 서버의 파일과 비교
ssh <USER>@<HOST> cat <REMOTE_PATH> | diff -u <LOCAL_FILE> -
```

</details>

## 텍스트 다루기

<details className="command">
<summary>`sort <FILE>`</summary>

줄을 정렬합니다. 기본은 글자 순서라 10이 9보다 앞에 옵니다. 같은 줄을 세는 `uniq -c`는 붙어 있는 줄만 합치므로 앞에 `sort`를 둡니다.

**사용 목적**: 로그에서 가장 많이 나온 값을 뽑습니다.

**대표 옵션**

- `-n`: 숫자 크기로 정렬합니다.
- `-h`: `2K`, `1G` 같은 단위를 알아보고 정렬합니다.
- `-r`: 큰 것부터 정렬합니다.
- `-k`: 몇 번째 칸으로 정렬할지 정합니다.
- `-t`: 칸을 나누는 글자를 정합니다.
- `-u`: 같은 줄을 하나만 남깁니다.

**자주 쓰는 형태**

```bash
# 접속 로그에서 요청이 많은 IP 10개
awk '{print $1}' <ACCESS_LOG> | sort | uniq -c | sort -rn | head

# CSV를 세 번째 칸의 숫자로 정렬
sort -t, -k3,3n <FILE>
```

</details>

<details className="command">
<summary>`awk '{print $1}' <FILE>`</summary>

줄을 칸으로 나눠 원하는 칸을 뽑고 계산합니다. `$1`은 첫 번째 칸, `$NF`는 마지막 칸, `$0`은 줄 전체, `NR`은 줄 번호입니다. 앞에 조건을 적으면 맞는 줄만 처리합니다.

**사용 목적**: 명령 출력에서 필요한 칸만 뽑거나 합계와 평균을 냅니다.

**대표 옵션**

- `-F`: 칸을 나누는 글자를 정합니다. 기본은 공백입니다.
- `-v`: <Term>셸</Term> 변수의 값을 awk 안으로 넘깁니다.

**자주 쓰는 형태**

```bash
# 첫 번째와 마지막 칸
awk '{print $1, $NF}' <FILE>

# 상태 코드(9번째 칸)가 500 이상인 요청만
awk '$9 >= 500' <ACCESS_LOG>

# CSV 두 번째 칸의 합계
awk -F, '{sum += $2} END {print sum}' <FILE>
```

</details>

<details className="command">
<summary>`sed 's/<OLD>/<NEW>/g' <FILE>`</summary>

글자를 바꾸거나 원하는 줄만 뽑아 출력합니다. 옵션이 없으면 원본 파일은 바뀌지 않습니다. 맨 뒤의 `g`가 없으면 줄마다 첫 번째만 바꿉니다.

**사용 목적**: 편집기를 열지 않고 설정값을 바꾸고 로그의 일부만 잘라 봅니다.

**대표 옵션**

- `-i`: 파일을 직접 고칩니다. `-i.bak`으로 쓰면 원본을 `.bak`으로 남깁니다.
- `-n`: 자동 출력을 끕니다. `p`와 함께 써서 원하는 줄만 봅니다.
- `-E`: 확장 정규식을 씁니다.

**자주 쓰는 형태**

```bash
# 원본을 남기고 고치기
sed -i.bak 's/<OLD>/<NEW>/g' <FILE>

# 100~120번째 줄만 보기
sed -n '100,120p' <FILE>

# 경로처럼 /가 든 글자는 구분자를 바꿔 쓰기
sed 's|<OLD_PATH>|<NEW_PATH>|g' <FILE>
```

**주의**: Mac의 `sed`는 `-i` 뒤에 백업 확장자가 꼭 있어야 합니다. `-i.bak`은 Linux와 Mac에서 모두 됩니다.

</details>

<details className="command">
<summary>`cut -d '<DELIMITER>' -f <NUMBER> <FILE>`</summary>

한 글자를 기준으로 줄을 나눠 원하는 칸만 뽑습니다. 공백이 여러 개면 빈 칸으로 세므로 그때는 `awk`를 씁니다.

**사용 목적**: CSV나 `이름=값` 꼴의 파일에서 칸 하나를 빠르게 뽑습니다.

**대표 옵션**

- `-d`: 나눌 글자입니다. 기본은 탭입니다.
- `-f`: 뽑을 칸입니다. `1,3`이나 `2-`처럼 씁니다.
- `-c`: 글자 위치로 뽑습니다.

**자주 쓰는 형태**

```bash
# .env에서 값만 뽑기 (값에 =가 있어도 유지)
grep '^<KEY>=' .env | cut -d '=' -f 2-
```

</details>

<details className="command">
<summary>`jq '<FILTER>' <FILE>`</summary>

JSON을 보기 좋게 펼치고 원하는 값만 뽑습니다. 기본으로 설치돼 있지 않은 서버가 많아 따로 설치합니다.

**사용 목적**: API 응답과 JSON 로그를 읽습니다.

**대표 옵션**

- `-r`: 문자열의 따옴표를 뺍니다. 변수에 넣을 때 씁니다.
- `-c`: 한 줄로 출력합니다.
- `-e`: 결과가 `null`이나 `false`면 실패로 끝납니다.
- `--arg`: 셸 변수의 값을 넘깁니다.

**자주 쓰는 형태**

```bash
# 응답을 펼쳐 보기
curl -s <URL> | jq .

# 배열에서 이름만 뽑기
jq -r '.items[].name' <FILE>

# 조건에 맞는 것만
jq '.items[] | select(.status == "FAILED")' <FILE>
```

</details>

<details className="command">
<summary>`xargs <COMMAND>`</summary>

앞 명령의 출력을 다음 명령의 인자로 바꿔 넣습니다. `rm`이나 `kill`처럼 <Term>표준 입력</Term>을 읽지 않는 명령에 목록을 넘길 때 필요합니다.

**사용 목적**: 찾은 파일이나 프로세스에 같은 명령을 한꺼번에 실행합니다.

**대표 옵션**

- `-n`: 한 번에 넘길 개수입니다.
- `-I`: 값이 들어갈 자리를 정합니다. `-I {}`를 많이 씁니다.
- `-P`: 동시에 실행할 수입니다.
- `-0`: 파일 이름을 NUL 문자로 나눕니다. 이름에 공백이 있어도 안전합니다.
- `-r`: 입력이 비어 있으면 실행하지 않습니다.

**자주 쓰는 형태**

```bash
# 이름에 공백이 있어도 안전하게 넘기기
find <PATH> -name '*.json' -print0 | xargs -0 grep -l '<PATTERN>'

# URL 목록을 4개씩 동시에 부르기
cat <URL_FILE> | xargs -P 4 -I {} curl -s -o /dev/null -w '%{http_code} {}\n' {}
```

</details>

## 권한과 사용자

<details className="command">
<summary>`chmod <MODE> <FILE>`</summary>

파일의 권한을 바꿉니다. 읽기 4, 쓰기 2, 실행 1을 더한 숫자를 소유자, 그룹, 나머지 순서로 적습니다. `640`은 소유자가 읽고 쓰고 그룹은 읽기만 하고 나머지는 못 봅니다. 폴더에서 실행 권한은 들어갈 수 있다는 뜻입니다.

**사용 목적**: 스크립트에 실행 권한을 주거나 비밀 키를 다른 사용자가 못 읽게 막습니다.

**대표 옵션**

- `-R`: 폴더 안까지 모두 바꿉니다.
- `--reference`: 다른 파일과 같은 권한으로 맞춥니다.

**자주 쓰는 형태**

```bash
# 스크립트에 실행 권한 주기
chmod +x <SCRIPT>

# 비밀 키는 소유자만 읽고 쓰기
chmod 600 <KEY_FILE>

# 폴더에만 실행 권한을 주며 한꺼번에 바꾸기
chmod -R u=rwX,g=rX,o= <DIRECTORY>
```

**주의**: 권한 오류를 `777`로 푸는 것은 누구나 고칠 수 있게 여는 것입니다. 소유자가 맞는지 먼저 봅니다.

</details>

<details className="command">
<summary>`chown <USER>:<GROUP> <FILE>`</summary>

파일의 소유자와 그룹을 바꿉니다. 대개 `sudo`가 필요합니다. 이름 대신 숫자 UID와 GID를 줄 수 있습니다.

**사용 목적**: 컨테이너에 <Term>마운트</Term>한 폴더에서 `Permission denied`가 날 때 컨테이너 안의 사용자 번호에 맞춥니다.

**대표 옵션**

- `-R`: 폴더 안까지 모두 바꿉니다.
- `--reference`: 다른 파일과 같은 소유자로 맞춥니다.

**자주 쓰는 형태**

```bash
sudo chown -R <UID>:<GID> <DIRECTORY>

# 숫자로 된 소유자 확인
ls -ln <DIRECTORY>
```

</details>

<details className="command">
<summary>`sudo <COMMAND>`</summary>

명령을 <Term>root</Term>나 다른 사용자의 권한으로 실행합니다. 비밀번호는 내 계정의 것을 넣습니다.

**사용 목적**: 시스템 설정을 고치거나 서비스를 다시 시작합니다.

**대표 옵션**

- `-u`: root 대신 다른 사용자로 실행합니다.
- `-i`: 그 사용자로 로그인한 것처럼 셸을 엽니다.
- `-l`: 내가 쓸 수 있는 권한을 보여 줍니다.
- `-E`: 지금 <Term k="환경변수">환경 변수</Term>를 유지합니다.

**자주 쓰는 형태**

```bash
# 서비스 계정으로 파일이 읽히는지 확인
sudo -u <USER> cat <FILE>

# root 권한으로 파일에 쓰기
echo '<LINE>' | sudo tee -a <FILE>
```

**주의**: `sudo echo ... > <FILE>`은 실패합니다. 파일을 여는 일은 `sudo`가 아니라 내 <Term>셸</Term>이 하기 때문입니다. 위 예처럼 `tee`를 씁니다.

</details>

<details className="command">
<summary>`su - <USER>`</summary>

다른 사용자로 바꿔 새 <Term>셸</Term>을 엽니다. 그 사용자의 비밀번호를 묻습니다. 비밀번호를 모르고 내 계정에 `sudo` 권한이 있으면 `sudo su - <USER>`로 바꿉니다. `exit`를 치면 원래 계정으로 돌아옵니다.

**사용 목적**: 앱을 설치하고 운영하는 전용 계정으로 바꿔 작업합니다.

**대표 옵션**

- `-`: 그 사용자로 새로 로그인한 것처럼 홈 폴더와 <Term k="환경변수">환경 변수</Term>까지 바꿉니다. 빼면 지금 있던 폴더와 설정이 남아 `Permission denied`가 나거나 명령을 못 찾기도 합니다.
- `-c`: 명령 하나만 실행하고 돌아옵니다.

**자주 쓰는 형태**

```bash
sudo su - <USER>

# 지금 누구인지 확인
whoami

# 원래 계정으로 돌아가기
exit
```

**주의**: `-`와 `~`를 헷갈리기 쉽습니다. 사용자 이름 앞에는 `-`를 쓰고 양쪽을 띄웁니다.

</details>

<details className="command">
<summary>`id [USER]`</summary>

사용자의 <Term k="UID와 GID">UID, GID</Term>, 속한 그룹을 보여 줍니다. 이름을 빼면 내 정보가 나옵니다.

**사용 목적**: 파일 권한 문제가 소유자나 그룹 때문인지 확인합니다. 그룹에 추가한 뒤에는 다시 로그인해야 반영됩니다.

**대표 옵션**

- `-u`: UID만 출력합니다.
- `-g`: GID만 출력합니다.
- `-n`: 숫자 대신 이름을 출력합니다. `-un`처럼 함께 씁니다.

**자주 쓰는 형태**

```bash
id <USER>

# 사용자를 docker 그룹에 추가
sudo usermod -aG docker <USER>
```

**주의**: `usermod`에서 `-a`를 빼면 원래 속해 있던 다른 그룹에서 빠집니다. `docker` 그룹은 root와 같은 권한을 얻을 수 있으니 필요한 사용자만 넣습니다.

</details>

## 디스크

<details className="command">
<summary>`df -h`</summary>

<Term>파일 시스템</Term>마다 전체, 사용, 남은 용량과 <Term>마운트</Term> 위치를 보여 줍니다.

**사용 목적**: `No space left on device` 오류가 날 때 어느 디스크가 찼는지 봅니다.

**대표 옵션**

- `-h`: GB, MB 단위로 보여 줍니다.
- `-i`: 용량이 아니라 <Term>inode</Term> 수를 봅니다. 용량이 남았는데 파일이 안 만들어질 때 확인합니다.
- `-T`: 파일 시스템 종류를 함께 보여 줍니다. <Term>NFS</Term>인지 확인할 때 씁니다.

**자주 쓰는 형태**

```bash
# 이 폴더가 속한 디스크만 보기
df -hT <PATH>
df -i <PATH>
```

</details>

<details className="command">
<summary>`du -sh <PATH>`</summary>

폴더가 차지하는 용량을 계산합니다. 파일을 모두 훑으므로 큰 폴더는 오래 걸립니다.

**사용 목적**: 디스크가 찼을 때 어느 폴더가 큰지 좁혀 갑니다.

**대표 옵션**

- `-s`: 폴더마다 합계만 보여 줍니다.
- `-h`: GB, MB 단위로 보여 줍니다.
- `-d`: 몇 단계 아래까지 보여 줄지 정합니다.
- `-x`: 다른 디스크로 넘어가지 않습니다.

**자주 쓰는 형태**

```bash
# 한 단계 아래에서 큰 폴더 10개
sudo du -xh -d 1 <PATH> | sort -rh | head
```

</details>

<details className="command">
<summary>`lsof`</summary>

<Term>프로세스</Term>가 열고 있는 파일과 네트워크 연결을 보여 줍니다. 다른 사용자의 프로세스까지 보려면 `sudo`가 필요합니다.

**사용 목적**: 포트나 파일을 누가 쓰는지 찾습니다. 큰 파일을 지웠는데 용량이 안 줄 때도 씁니다.

**대표 옵션**

- `-i`: 네트워크 연결을 봅니다. `-i :8080`처럼 포트를 줍니다.
- `-p`: 프로세스 하나가 연 것만 봅니다.
- `-n`, `-P`: 주소와 포트를 이름으로 바꾸지 않아 빠릅니다.
- `+L1`: 지워졌는데 프로세스가 아직 열고 있는 파일을 봅니다.

**자주 쓰는 형태**

```bash
# 포트를 쓰는 프로세스 찾기
sudo lsof -nP -i :<PORT>

# 지웠는데 용량을 차지하는 파일 찾기
sudo lsof +L1
```

**주의**: 지운 파일을 프로세스가 열고 있으면 그 프로세스를 다시 시작해야 용량이 돌아옵니다.

</details>

## 프로세스와 자원

<details className="command">
<summary>`ps aux`</summary>

실행 중인 모든 <Term>프로세스</Term>를 보여 줍니다. RSS는 실제로 쓰는 메모리(KB)이고 STAT의 `D`는 디스크 응답을 기다리는 상태, `Z`는 끝났지만 정리되지 않은 상태입니다.

**사용 목적**: 앱이 떠 있는지, 어떤 옵션으로 실행됐는지, 메모리를 얼마나 쓰는지 봅니다.

**대표 옵션**

- `aux`: 모든 사용자의 프로세스를 자세히 보여 줍니다. 앞에 `-`를 붙이지 않습니다.
- `-ef`: 부모 프로세스 번호(PPID)까지 보여 줍니다.
- `-o`: 원하는 칸만 보여 줍니다.
- `--sort`: 정렬합니다. `-%mem`은 메모리가 큰 순서입니다.

**자주 쓰는 형태**

```bash
# 메모리를 많이 쓰는 프로세스
ps aux --sort=-%mem | head

# 프로세스가 언제 시작했는지 보기
ps -o pid,lstart,etime,cmd -p <PID>
```

</details>

<details className="command">
<summary>`top`</summary>

CPU와 메모리 사용량을 몇 초마다 새로 보여 줍니다. 화면에서 `P`는 CPU 순, `M`은 메모리 순, `1`은 코어별 보기, `q`는 종료입니다.

**사용 목적**: 서버가 느릴 때 원인이 되는 프로세스를 찾습니다. CPU 줄의 `wa`가 높으면 디스크를 기다리는 것입니다.

**대표 옵션**

- `-b`: 화면을 갱신하지 않고 글자로 출력합니다. 파일에 남길 때 씁니다.
- `-n`: 몇 번 출력하고 끝낼지 정합니다.
- `-p`: 프로세스 하나만 봅니다.
- `-H`: 스레드별로 보여 줍니다.

**자주 쓰는 형태**

```bash
# 지금 상태를 한 번만 남기기
top -b -n 1 | head -n 20
```

</details>

<details className="command">
<summary>`free -h`</summary>

메모리와 <Term k="swap(실무)">swap</Term> 사용량을 보여 줍니다. 앱이 더 쓸 수 있는 양은 `free`가 아니라 `available` 칸입니다. `buff/cache`는 필요하면 돌려받는 메모리입니다.

**사용 목적**: 메모리가 부족한지 확인합니다.

**대표 옵션**

- `-h`: GB, MB 단위로 보여 줍니다.
- `-s`: 몇 초마다 다시 보여 줍니다.

**자주 쓰는 형태**

```bash
free -h

# CPU 코어 수와 부하 함께 보기
nproc
uptime
```

</details>

<details className="command">
<summary>`kill <PID>`</summary>

프로세스에 <Term k="시그널">신호</Term>를 보냅니다. 기본은 정상 종료를 부탁하는 <Term>SIGTERM</Term>(15)입니다. <Term>SIGKILL</Term>(9)은 바로 죽여서 앱이 정리할 틈이 없습니다.

**사용 목적**: 멎은 프로세스를 끝내거나 설정을 다시 읽게 합니다.

**대표 옵션**

- `-15`, `-TERM`: 정상 종료를 부탁합니다. 기본값입니다.
- `-9`, `-KILL`: 강제로 죽입니다. 정상 종료가 안 될 때만 씁니다.
- `-HUP`: 설정을 다시 읽으라는 뜻으로 받는 프로그램이 많습니다.
- `-0`: 신호는 보내지 않고 프로세스가 있는지만 확인합니다.

**자주 쓰는 형태**

```bash
# 먼저 정상 종료, 안 되면 강제 종료
kill <PID>
kill -9 <PID>
```

</details>

<details className="command">
<summary>`pgrep -af <PATTERN>`</summary>

이름이나 실행 명령으로 프로세스를 찾아 번호를 보여 줍니다. `ps aux | grep`과 달리 찾는 명령 자신은 나오지 않습니다. `pkill`은 같은 방법으로 찾아 신호를 보냅니다.

**사용 목적**: <Term>PID</Term>를 빠르게 알아냅니다.

**대표 옵션**

- `-f`: 프로세스 이름만이 아니라 실행 명령 전체에서 찾습니다.
- `-a`: 실행 명령 전체를 함께 보여 줍니다.
- `-u`: 그 사용자의 프로세스만 찾습니다.

**자주 쓰는 형태**

```bash
# 무엇이 걸리는지 먼저 보고 종료하기
pgrep -af '<PATTERN>'
pkill -f '<PATTERN>'
```

</details>

<details className="command">
<summary>`dmesg -T`</summary>

<Term>커널</Term>이 남긴 기록을 보여 줍니다. 디스크 오류, 네트워크 장치 문제, 메모리 부족으로 프로세스를 죽인 기록이 나옵니다.

**사용 목적**: 앱 로그에 아무것도 없이 프로세스가 사라졌을 때 <Term k="OOM(실무)">메모리 부족(OOM)</Term> 때문인지 확인합니다.

**대표 옵션**

- `-T`: 시각을 읽기 좋게 바꿉니다.
- `-w`: 새 기록을 계속 보여 줍니다.
- `-l`: 수준으로 추립니다. 예: `err,warn`

**자주 쓰는 형태**

```bash
sudo dmesg -T | grep -i -E 'out of memory|killed process'
```

</details>

## 서비스와 예약 작업

<details className="command">
<summary>`systemctl status <SERVICE_NAME>`</summary>

<Term>systemd</Term>가 관리하는 서비스의 상태와 최근 로그를 보여 줍니다. `status` 자리에 다른 동작을 넣어 서비스를 켜고 끕니다. `enable`은 부팅할 때 자동으로 뜨게 하는 설정이고 지금 켜지는 것은 `start`입니다.

**사용 목적**: nginx, docker 같은 서비스가 살아 있는지 보고 다시 시작합니다.

**대표 옵션**

- `start`, `stop`, `restart`: 켜기, 끄기, 다시 시작하기입니다.
- `reload`: 서비스를 끄지 않고 설정만 다시 읽습니다. 지원하는 서비스에서만 됩니다.
- `enable --now`: 부팅할 때 뜨게 하고 지금도 켭니다.
- `daemon-reload`: 서비스 정의 파일을 고친 뒤 systemd가 다시 읽게 합니다.
- `cat`: 서비스 정의 파일을 보여 줍니다.
- `--failed`: 실패한 서비스만 보여 줍니다.

**자주 쓰는 형태**

```bash
systemctl status <SERVICE_NAME>
sudo systemctl restart <SERVICE_NAME>

# 서비스 파일을 고친 뒤
sudo systemctl daemon-reload && sudo systemctl restart <SERVICE_NAME>

# 실패한 서비스 찾기
systemctl --failed
```

</details>

<details className="command">
<summary>`journalctl -u <SERVICE_NAME>`</summary>

systemd가 모은 로그를 보여 줍니다. 서비스가 <Term>표준 출력</Term>으로 내보낸 내용도 들어 있습니다.

**사용 목적**: `systemctl status`에 나온 몇 줄로 원인을 알 수 없을 때 전체 로그를 봅니다.

**대표 옵션**

- `-u`: 서비스를 정합니다.
- `-f`: 새 로그를 계속 따라갑니다.
- `-n`: 끝에서 몇 줄만 봅니다.
- `-e`: 맨 끝부터 봅니다.
- `-b`: 이번 부팅 이후만 봅니다. `-b -1`은 지난 부팅입니다.
- `-p`: 심각도로 추립니다. 예: `err`
- `--since`, `--until`: 시간 범위를 정합니다.
- `--no-pager`: 화면 단위로 멈추지 않고 모두 출력합니다.

**자주 쓰는 형태**

```bash
journalctl -u <SERVICE_NAME> -n 100 -f

# 최근 1시간의 오류만
journalctl -u <SERVICE_NAME> -p err --since "1 hour ago" --no-pager

# 로그가 차지하는 용량 보기
journalctl --disk-usage
```

</details>

<details className="command">
<summary>`crontab -e`</summary>

내 계정의 예약 작업을 편집기로 엽니다. 한 줄에 `분 시 일 월 요일 명령` 순서로 적습니다. 사용자마다 목록이 따로 있습니다.

**사용 목적**: 백업이나 정리 스크립트를 정해진 시각에 실행합니다.

**대표 옵션**

- `-e`: 고칩니다.
- `-l`: 목록을 보여 줍니다.
- `-u`: 다른 사용자의 목록을 다룹니다. root만 쓸 수 있습니다.
- `-r`: 목록을 모두 지웁니다.

**자주 쓰는 형태**

```bash
# 매일 새벽 3시 30분에 실행하고 로그 남기기
30 3 * * * <SCRIPT_PATH> >> <LOG_FILE> 2>&1

# 10분마다 실행
*/10 * * * * <SCRIPT_PATH>
```

**주의**: <Term>cron</Term>은 내 셸 설정을 읽지 않아 `PATH`가 짧습니다. 명령과 파일은 절대 경로로 적습니다. `-r`은 묻지 않고 전부 지우니 옆 글쇠인 `-e`와 헷갈리지 않게 합니다.

</details>

## 네트워크

<details className="command">
<summary>`curl <URL>`</summary>

URL에 요청을 보내고 응답을 출력합니다. 기본은 GET이고 `-d`를 주면 POST가 됩니다. 404나 500이 와도 기본 종료 코드는 0입니다.

**사용 목적**: API가 살아 있는지, 응답이 맞는지, 어디서 느린지 확인합니다.

**대표 옵션**

- `-X`: 메서드를 정합니다. 예: `PUT`, `DELETE`
- `-H`: 헤더를 넣습니다.
- `-d`: 본문을 보냅니다. `@<FILE>`로 파일을 보낼 수 있습니다.
- `-i`: 응답 헤더를 함께 보여 줍니다.
- `-v`: 연결과 TLS 과정까지 모두 보여 줍니다.
- `-s`, `-S`: 진행 표시를 숨기고 오류는 보여 줍니다. `-sS`로 함께 씁니다.
- `-f`: 4xx, 5xx면 실패로 끝납니다. 스크립트에서 씁니다.
- `-o`: 응답을 파일에 저장합니다.
- `-w`: 상태 코드나 걸린 시간을 출력합니다.
- `-L`: redirect를 따라갑니다.
- `-m`, `--max-time`: 전체 제한 시간(초)입니다.
- `-k`: 인증서 검사를 건너뜁니다. 사설 인증서를 시험할 때만 씁니다.
- `-N`: 응답을 모으지 않고 바로 출력합니다. LLM streaming 응답을 볼 때 씁니다.

**자주 쓰는 형태**

```bash
# JSON 보내기
curl -sS -X POST <URL> \
  -H 'Content-Type: application/json' \
  -d '{"query": "hello"}'

# 상태 코드와 걸린 시간만 보기
curl -s -o /dev/null -w '%{http_code} %{time_total}s\n' <URL>

# streaming 응답 보기
curl -N -H 'Accept: text/event-stream' <URL>
```

</details>

<details className="command">
<summary>`ss -lntp`</summary>

열려 있는 포트와 연결을 보여 줍니다. `127.0.0.1:8080`이면 서버 안에서만, `0.0.0.0:8080`이나 `*:8080`이면 밖에서도 접속할 수 있습니다. 예전에 쓰던 `netstat`을 대신합니다.

**사용 목적**: 앱이 포트를 열었는지, 어느 주소로 열었는지, 어느 프로세스가 쓰는지 봅니다.

**대표 옵션**

- `-l`: 접속을 기다리는 포트만 봅니다.
- `-n`: 포트를 이름으로 바꾸지 않습니다.
- `-t`, `-u`: TCP와 UDP를 고릅니다.
- `-p`: 프로세스를 보여 줍니다. 다른 사용자의 것은 `sudo`가 필요합니다.
- `-a`: 연결된 것과 기다리는 것을 모두 봅니다.
- `-s`: 상태별 개수를 요약합니다.

**자주 쓰는 형태**

```bash
sudo ss -lntp

# 포트 하나에 맺어진 연결 보기
ss -nt state established '( sport = :<PORT> )'
```

</details>

<details className="command">
<summary>`nc -zv <HOST> <PORT>`</summary>

상대 포트에 연결되는지만 확인하고 끊습니다. `succeeded`나 `open`이면 연결됩니다. `refused`면 서버까지는 연결됐지만 포트가 닫혀 있는 것이고 응답이 없으면 <Term>방화벽</Term>을 의심합니다.

**사용 목적**: DB, Kafka, 다른 서버까지 네트워크가 열려 있는지 앱 없이 확인합니다.

**대표 옵션**

- `-z`: 데이터를 보내지 않고 연결만 봅니다.
- `-v`: 결과를 보여 줍니다.
- `-w`: 기다릴 시간(초)입니다.
- `-l`: 반대로 포트를 열고 기다립니다. 방화벽을 시험할 때 씁니다.

**자주 쓰는 형태**

```bash
nc -zv -w 3 <HOST> <PORT>

# nc가 없는 서버에서 bash로 확인
timeout 3 bash -c '</dev/tcp/<HOST>/<PORT>' && echo open
```

</details>

<details className="command">
<summary>`dig <DOMAIN>`</summary>

<Term>DNS</Term> 서버에 도메인의 IP를 물어봅니다. `ANSWER SECTION`이 결과입니다. `/etc/hosts`에 적은 내용은 반영되지 않습니다.

**사용 목적**: 도메인이 옳은 IP로 연결되는지, DNS 변경이 퍼졌는지 확인합니다.

**대표 옵션**

- `+short`: 결과만 짧게 보여 줍니다.
- `@<DNS_SERVER>`: 물어볼 DNS 서버를 정합니다.
- `-x`: IP로 도메인을 찾습니다.

**자주 쓰는 형태**

```bash
dig +short <DOMAIN>
dig @8.8.8.8 +short <DOMAIN>

# /etc/hosts까지 포함해 앱이 보는 결과와 같게 확인
getent hosts <DOMAIN>
```

</details>

<details className="command">
<summary>`ping <HOST>`</summary>

상대 서버에 신호를 보내 응답이 오는지와 걸린 시간을 봅니다. 방화벽이 ping만 막는 곳도 많아 응답이 없다고 서버가 죽은 것은 아닙니다.

**사용 목적**: 서버까지 네트워크가 이어지는지, 중간에 끊기거나 느린지 봅니다.

**대표 옵션**

- `-c`: 보낼 횟수입니다. 주지 않으면 계속 보냅니다.
- `-W`: 응답을 기다릴 시간(초)입니다.

**자주 쓰는 형태**

```bash
ping -c 4 <HOST>
```

</details>

<details className="command">
<summary>`ip addr`</summary>

서버의 네트워크 장치와 IP 주소를 보여 줍니다. 예전에 쓰던 `ifconfig`를 대신합니다.

**사용 목적**: 이 서버의 IP를 확인하고 어느 경로로 나가는지 봅니다.

**대표 옵션**

- `-br`, `-brief`: 장치마다 한 줄로 짧게 보여 줍니다.
- `-4`, `-6`: IPv4나 IPv6만 봅니다.

**자주 쓰는 형태**

```bash
ip -br addr

# 상대 서버까지 어느 장치와 gateway로 나가는지
ip route get <IP>
```

</details>

## 원격 접속과 전송

<details className="command">
<summary>`ssh <USER>@<HOST>`</summary>

다른 서버에 암호화된 연결로 접속합니다. 뒤에 명령을 적으면 그 명령만 실행하고 돌아옵니다. 자주 쓰는 서버는 `~/.ssh/config`에 별명으로 적어 둡니다.

**사용 목적**: 서버에 접속해 작업하고 밖에서 직접 접근할 수 없는 DB에 <Term k="터널(SSH)">터널</Term>로 접속합니다.

**대표 옵션**

- `-i`: 비밀 키 파일을 정합니다.
- `-p`: 포트를 정합니다. 기본은 22입니다.
- `-L`: 내 PC의 포트를 서버 너머의 주소에 잇습니다.
- `-J`: 중간 서버(<Term>bastion</Term>)를 거쳐 접속합니다.
- `-N`: 명령을 실행하지 않고 터널만 엽니다.
- `-v`: 접속 과정을 보여 줍니다. 인증이 안 될 때 씁니다.

**자주 쓰는 형태**

```bash
ssh -i <KEY_FILE> -p <PORT> <USER>@<HOST>

# 내 PC의 15432로 서버 너머 DB에 접속하기
ssh -N -L 15432:<DB_HOST>:5432 <USER>@<HOST>

# 중간 서버를 거쳐 접속하기
ssh -J <USER>@<BASTION_HOST> <USER>@<HOST>
```

</details>

<details className="command">
<summary>`ssh-keygen -t ed25519`</summary>

접속에 쓸 키 한 쌍을 만듭니다. `.pub`이 붙은 <Term>공개 키</Term>는 서버에 등록하고 붙지 않은 비밀 키는 내 PC에만 둡니다.

**사용 목적**: 비밀번호 대신 키로 서버와 GitHub에 접속합니다.

**대표 옵션**

- `-t`: 키 종류입니다. 요즘은 `ed25519`를 씁니다.
- `-C`: 어떤 키인지 알아볼 메모를 붙입니다.
- `-f`: 저장할 파일을 정합니다.
- `-R`: `known_hosts`에서 서버 하나의 기록을 지웁니다.

**자주 쓰는 형태**

```bash
ssh-keygen -t ed25519 -C '<COMMENT>'

# 공개 키를 서버에 등록하기
ssh-copy-id -i <KEY_FILE>.pub <USER>@<HOST>

# 서버를 새로 설치해 host key 경고가 날 때
ssh-keygen -R <HOST>
```

**주의**: <Term>host key</Term> 경고는 엉뚱한 서버에 접속할 때도 납니다. 서버가 실제로 바뀐 것을 확인한 뒤에 기록을 지웁니다.

</details>

<details className="command">
<summary>`scp <SOURCE> <USER>@<HOST>:<PATH>`</summary>

SSH로 파일을 복사합니다. 앞뒤를 바꾸면 서버에서 내려받습니다. 끊기면 처음부터 다시 보내야 하므로 큰 파일은 `rsync`가 낫습니다.

**사용 목적**: 설정 파일이나 이미지 묶음 하나를 서버로 옮깁니다.

**대표 옵션**

- `-r`: 폴더를 복사합니다.
- `-i`: 비밀 키 파일을 정합니다.
- `-P`: 포트를 정합니다. `ssh`와 달리 대문자입니다.
- `-C`: 압축해서 보냅니다.

**자주 쓰는 형태**

```bash
# 올리기
scp <FILE> <USER>@<HOST>:<REMOTE_PATH>

# 내려받기
scp -r <USER>@<HOST>:<REMOTE_DIR> <LOCAL_DIR>
```

</details>

<details className="command">
<summary>`rsync -av <SOURCE>/ <USER>@<HOST>:<PATH>/`</summary>

바뀐 파일만 골라 복사합니다. 원본 뒤에 `/`를 붙이면 폴더 안의 내용을, 빼면 폴더 자체를 옮깁니다. 내 PC와 서버 양쪽에 설치돼 있어야 합니다.

**사용 목적**: 큰 폴더를 옮기고 같은 폴더를 반복해서 맞춥니다.

**대표 옵션**

- `-a`: 권한, 시각, 링크를 유지하며 폴더를 복사합니다.
- `-v`: 옮긴 파일을 보여 줍니다.
- `-z`: 압축해서 보냅니다.
- `-n`, `--dry-run`: 실제로 옮기지 않고 무엇이 바뀔지만 보여 줍니다.
- `-P`: 진행률을 보여 주고 끊긴 파일을 이어받게 남겨 둡니다.
- `--exclude`: 뺄 파일을 정합니다.
- `--delete`: 원본에 없는 파일을 대상에서 지웁니다.
- `-e`: 접속 방법을 정합니다. 예: `'ssh -p <PORT>'`

**자주 쓰는 형태**

```bash
# 무엇이 바뀌는지 먼저 보기
rsync -avn --delete <SOURCE_DIR>/ <USER>@<HOST>:<TARGET_DIR>/

# 실제로 옮기기
rsync -avzP --exclude '.git' <SOURCE_DIR>/ <USER>@<HOST>:<TARGET_DIR>/
```

**주의**: `--delete`는 원본과 대상을 거꾸로 적으면 필요한 파일을 지웁니다. 먼저 `-n`으로 봅니다.

</details>

## 시나리오: 서버의 설치 폴더로 파일 옮기기

서버에 접속하는 계정과 앱을 운영하는 계정이 다른 경우가 많습니다. 접속 계정은 설치 폴더에 쓸 권한이 없어 `scp`로 바로 보내면 `Permission denied`가 납니다. 이때는 접속 계정의 홈 폴더로 보낸 뒤, 서버 안에서 옮기고 소유자를 바꿉니다.

<details className="command">
<summary>홈 폴더로 보내고, 옮기고, 소유자 바꾸기</summary>

```bash
# 1. 내 PC: 접속 계정의 홈 폴더로 보낸다. 폴더째 보내려면 -r을 붙인다
scp <FILE> <LOGIN_USER>@<HOST>:~/

# 2. 서버에 접속한다
ssh <LOGIN_USER>@<HOST>

# 3. 설치 폴더로 옮기고 소유자를 운영 계정으로 바꾼다
ls -ld <INSTALL_DIR>                                # 폴더의 소유자와 그룹 확인
sudo mv ~/<FILE> <INSTALL_DIR>/
sudo chown <APP_USER>:<APP_GROUP> <INSTALL_DIR>/<FILE>

# 4. 운영 계정으로 바꿔 확인한다
sudo su - <APP_USER>
ls -l <INSTALL_DIR>
```

- `~`는 지금 계정의 홈 폴더입니다. 1번의 `~/`는 서버에 있는 접속 계정의 홈이고, root로 바꾼 뒤의 `~`는 root의 홈입니다. root로 작업한다면 `/home/<LOGIN_USER>/<FILE>`처럼 전체 경로를 적습니다.
- `mv`는 소유자를 바꾸지 않습니다. 3번에서 `chown`을 빼면 파일의 주인이 여전히 접속 계정이라 운영 계정이 고치지 못할 수 있습니다.
- 운영 계정으로 바로 `scp`하려면 그 계정으로 SSH 접속이 되어야 합니다. 내 키가 접속 계정에만 등록돼 있으면 안 됩니다.
- 폴더를 옮겼다면 `chown -R`로 안쪽까지 바꿉니다. 경로를 잘못 적으면 다른 파일의 주인까지 바뀌니 치기 전에 다시 확인합니다.

</details>

## 압축과 설치

<details className="command">
<summary>`tar -czf <FILE>.tar.gz <DIRECTORY>`</summary>

여러 파일을 하나로 묶고 압축합니다. `c`는 만들기, `x`는 풀기, `t`는 목록 보기이고 `f` 바로 뒤에 파일 이름이 옵니다.

**사용 목적**: 폴더를 서버로 옮기거나 백업합니다.

**대표 옵션**

- `-c`, `-x`, `-t`: 만들기, 풀기, 목록 보기입니다. 하나만 고릅니다.
- `-z`: gzip으로 압축합니다.
- `-f`: 파일 이름을 정합니다.
- `-v`: 처리하는 파일을 보여 줍니다.
- `-C`: 작업할 폴더를 정합니다. 풀 때는 풀릴 위치입니다.
- `--exclude`: 뺄 파일을 정합니다. 묶을 폴더보다 앞에 둡니다.

**자주 쓰는 형태**

```bash
# 묶기
tar -czf <FILE>.tar.gz --exclude='.git' <DIRECTORY>

# 풀기 전에 목록 보기
tar -tzf <FILE>.tar.gz | head

# 정한 폴더에 풀기
tar -xzf <FILE>.tar.gz -C <TARGET_DIR>
```

</details>

<details className="command">
<summary>`apt install <PACKAGE_NAME>`</summary>

Debian과 Ubuntu에서 패키지를 설치합니다. 먼저 `apt update`로 목록을 새로 받아야 최신 버전을 찾습니다. RHEL, Rocky Linux에서는 `dnf`를 씁니다.

**사용 목적**: 서버나 이미지에 필요한 도구를 설치합니다.

**대표 옵션**

- `-y`: 확인을 묻지 않습니다.
- `--no-install-recommends`: 꼭 필요한 패키지만 설치합니다. 이미지 크기를 줄일 때 씁니다.
- `--only-upgrade`: 이미 설치된 패키지만 올립니다.

**자주 쓰는 형태**

```bash
sudo apt update && sudo apt install -y <PACKAGE_NAME>

# 설치된 버전과 받을 수 있는 버전 보기
apt-cache policy <PACKAGE_NAME>

# Dockerfile에서 쓰는 형태
apt-get update && apt-get install -y --no-install-recommends <PACKAGE_NAME> && rm -rf /var/lib/apt/lists/*

# RHEL, Rocky Linux
sudo dnf install -y <PACKAGE_NAME>
```

</details>

## 서버 정보와 세션

<details className="command">
<summary>`uname -a`</summary>

<Term>커널</Term> 버전과 CPU 구조를 보여 줍니다. `x86_64`는 amd64, `aarch64`는 arm64입니다. 배포판 이름은 `/etc/os-release`에 있습니다.

**사용 목적**: 프로그램이나 이미지를 받기 전에 서버의 CPU 구조와 운영체제를 확인합니다.

**대표 옵션**

- `-a`: 모두 보여 줍니다.
- `-m`: CPU 구조만 보여 줍니다.
- `-r`: 커널 버전만 보여 줍니다.

**자주 쓰는 형태**

```bash
uname -m
cat /etc/os-release
```

</details>

<details className="command">
<summary>`date`</summary>

서버의 현재 시각을 보여 주고 원하는 형식으로 바꿉니다.

**사용 목적**: 로그 시각이 UTC인지 한국 시각인지 확인하고 파일 이름에 날짜를 붙입니다.

**대표 옵션**

- `-u`: UTC로 보여 줍니다.
- `-d`: 지금이 아닌 시각을 계산합니다. 예: `'7 days ago'`
- `+<FORMAT>`: 출력 형식입니다. `%Y%m%d`, `%H%M%S`를 자주 씁니다.

**자주 쓰는 형태**

```bash
date '+%Y-%m-%d %H:%M:%S %Z'

# 7일 전 날짜
date -d '7 days ago' +%Y%m%d

# 로그의 epoch 시각을 읽을 수 있게
date -d @<EPOCH_SECONDS>
```

</details>

<details className="command">
<summary>`tmux new -s <SESSION_NAME>`</summary>

접속이 끊겨도 서버에 남아 있는 터미널을 만듭니다. `Ctrl+b`를 누르고 뗀 뒤 `d`를 누르면 작업을 둔 채 빠져나옵니다.

**사용 목적**: 오래 걸리는 이전 작업이나 재색인을 SSH가 끊겨도 계속 돌게 합니다.

**대표 옵션**

- `ls`: 남아 있는 세션을 보여 줍니다.
- `attach -t`: 세션에 다시 들어갑니다.
- `kill-session -t`: 세션을 끝냅니다. 안에서 돌던 작업도 끝납니다.

**자주 쓰는 형태**

```bash
tmux new -s <SESSION_NAME>

# 다시 접속한 뒤 이어서 보기
tmux ls
tmux attach -t <SESSION_NAME>
```

</details>
