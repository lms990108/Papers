---
title: 해시 (hash)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import HashBuckets from '@site/src/components/viz/cs/ds/HashBuckets';
import Term from '@site/src/components/Term';

<Term>해시 함수</Term>는 길이가 제각각인 입력을 정해진 범위의 값으로 바꾸는 함수입니다. 입력이 같으면 결과도 늘 같습니다. 이 성질 하나로 "어느 칸에 담을지"를 정하고, "내용이 그대로인지"를 확인합니다. 파이썬의 `dict`와 `set`이 빠른 것도 해시 덕분입니다.

이런 상황에서 쓰입니다.

- **ID로 값을 바로 꺼내야 할 때(`dict`, `set`)**
- **문서가 바뀌었는지 보고 다시 embedding할지 정할 때**
- **데이터를 여러 서버나 partition에 나눠 담을 때**
- **비밀번호를 저장할 때**

## 배경

사용자 100만 명 중에서 `user_id`가 `"u-482913"`인 사람을 찾습니다. `list`에 담았다면 앞에서부터 하나씩 비교해 많게는 100만 번입니다. 값을 넣을 때 "이 key는 몇 번 칸"이라고 계산해 그 칸에 두면, 찾을 때도 같은 계산을 해 그 칸만 보면 됩니다. 이 계산이 해시이고, 이렇게 담는 구조가 <Term>해시 테이블</Term>입니다.

## 나머지로 칸 정하기

칸이 8개 있다고 합시다. 칸 하나를 <Term>버킷</Term>이라고 부릅니다. 해시값은 아무 큰 수라도 8로 나눈 나머지는 0부터 7 사이이므로 그대로 칸 번호가 됩니다. 여기서는 따라 계산할 수 있게 글자 바이트 값을 모두 더하는 설명용 해시를 씁니다.

```text
cat  = 99 + 97 + 116        = 312 → 312 % 8 = 0
dog  = 100 + 111 + 103      = 314 → 314 % 8 = 2
bird = 98 + 105 + 114 + 100 = 417 → 417 % 8 = 1
act  = 97 + 99 + 116        = 312 → 312 % 8 = 0
```

<HashBuckets />

`cat`과 `act`는 글자 구성이 같아 합이 같고, 같은 칸에 들어갑니다. 이것이 <Term>해시 충돌</Term>입니다. 서로 다른 key는 끝없이 많고 칸은 정해져 있으니 충돌은 피할 수 없습니다. 같은 칸에 여러 개를 이어 두거나 다른 빈칸을 찾아 넣고, 찾을 때는 key가 정말 같은지 비교합니다.

좋은 해시 함수는 값을 칸에 고르게 흩습니다. 설명용 함수처럼 한쪽에 몰리면 한 칸을 훑는 시간이 길어져 O(n)까지 느려집니다. 칸이 많이 차면 해시 테이블은 칸을 늘리고 다시 배치합니다. 그래서 넣기와 찾기가 평균 O(1)입니다.

## 파이썬 dict

```python
users = {"u-482913": "admin"}

users["u-482913"]      # 'admin'
users.get("u-000000")  # None
```

`dict`와 `set`이 이 구조입니다. 칸 번호를 key의 해시값으로 정하므로 key는 바뀌지 않는 값이어야 합니다. `list`를 key로 쓰면 `TypeError`가 납니다. 내용이 바뀌면 해시값도 달라져 넣어 둔 칸을 다시 찾을 수 없기 때문입니다.

파이썬의 `hash()`는 문자열의 경우 프로그램을 새로 실행할 때마다 값이 달라집니다. 저장하거나 서버끼리 맞춰야 하는 값에는 쓰지 않고 `hashlib`을 씁니다.

## 내용 해시: 바뀌었는지 확인

<Term>내용 해시</Term>는 글 전체를 SHA-256 같은 함수에 넣은 값입니다. 글자 하나만 달라도 전혀 다른 값이 나옵니다.

```python
import hashlib

def content_hash(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()

print(content_hash("연차 규정 v1")[:16])   # a10919f5bde747aa
print(content_hash("연차 규정 v2")[:16])   # 4993135bb4309fce
```

저장해 둔 값과 같으면 문서를 다시 embedding하지 않아도 됩니다. [수집 파이프라인](../../ai/rag/operations/ingestion-pipeline.md)에서 청크 ID를 이렇게 만듭니다.

같은 생각이 서버 나누기에도 쓰입니다. Kafka는 key의 해시값을 partition 수로 나눈 나머지로 partition을 고릅니다([토픽 설계](../../infra/kafka/topic-design.md)). 나누는 수가 바뀌면 대부분의 key가 자리를 옮깁니다. 이 문제는 [샤딩](../distributed/sharding.md)에서 다룹니다.

## 비밀번호 해시는 다른 도구

해시값에서 원래 입력을 계산해 내기는 어렵습니다. 그래서 서버는 비밀번호 대신 해시값을 저장하고, 로그인 때 입력을 같은 방법으로 해시해 비교합니다. 다만 SHA-256처럼 **빠른** 해시를 쓰면 안 됩니다. DB가 새면 공격자가 흔한 비밀번호를 대량으로 해시해 맞춰 봅니다. 비밀번호에는 일부러 느리고 메모리를 많이 쓰는 Argon2id, scrypt, bcrypt를 쓰고, 사람마다 다른 <Term>솔트</Term>를 섞습니다. 인증 전체 흐름은 [인증과 인가](../network/auth.md)에서 다룹니다.

| 쓰임 | 원하는 성질 | 예 |
| --- | --- | --- |
| 해시 테이블 | 빠르고 고르게 흩음 | `dict` 내부 |
| 내용 해시 | 빠르고, 같은 값의 다른 글을 찾기 어려움 | SHA-256 |
| 비밀번호 해시 | 일부러 느림, 솔트 사용 | Argon2id, scrypt, bcrypt |

## 흔한 실수

- **`hash()` 값을 DB에 저장합니다.** 다시 실행하면 값이 달라집니다.
- **해시를 암호화로 생각합니다.** 되돌려 읽을 수 없으므로, 다시 읽어야 하는 값에는 쓸 수 없습니다.
- **비밀번호를 SHA-256 한 번으로 저장합니다.** 비밀번호용 함수를 씁니다.

## 정리

1. 해시 함수는 입력을 정해진 범위의 값으로 바꿈
   - 같은 입력은 같은 값
2. 해시 테이블
   - 나머지로 칸을 정해 평균 O(1)에 찾음
   - 충돌은 생기며 key를 비교해 구분
3. 용도에 맞는 함수
   - 내용 확인은 SHA-256, 비밀번호는 느린 함수와 솔트

## 퀴즈

<Quiz items={[
  {ask: '문서 10만 건 중 바뀐 것만 다시 embedding하려고 합니다. 서버를 재시작해도 동작해야 합니다. 무엇을 저장합니까?', opts: ['hash(text) 값', '문서의 SHA-256 값', '문서 길이'], ans: 1, why: 'hash()는 실행할 때마다 문자열 값이 달라집니다. 길이는 내용이 달라도 같을 수 있습니다. SHA-256은 같은 내용이면 언제 어디서나 같은 값입니다.'},
  {ask: 'key 수만 개를 담은 해시 테이블에서 거의 모든 key가 한 칸에 몰렸습니다. 어떻게 됩니까?', opts: ['여전히 O(1)이다', '그 칸을 하나씩 비교해야 해서 목록을 훑는 것처럼 느려진다', '충돌한 key는 저장되지 않는다'], ans: 1, why: '충돌한 key도 저장되지만 같은 칸 안에서 비교해야 합니다. 몰리면 O(n)에 가까워지므로 고르게 흩는 함수가 필요합니다.'},
]} />

## 영상으로 보기

- [맵(map)과 해시 테이블(hash table) 혹은 해시 맵(hash map)의 핵심만 모아보기!](https://www.youtube.com/watch?v=ZBu_slSH5Sk): 쉬운코드, 약 23분

<details>
<summary>더 깊이: 비밀번호 해시 코드, 해시 무작위화, 참고한 문서</summary>

**scrypt 예.** 값은 시험용입니다. 솔트는 무작위로 만들어 결과와 함께 저장합니다. 설정값은 OWASP가 권하는 최소 조합 중 하나(N=2^17, r=8, p=1)입니다.

```python
import hashlib, hmac, os

def make(password: bytes):
    salt = os.urandom(16)
    digest = hashlib.scrypt(password, salt=salt, n=2**17, r=8, p=1,
                            maxmem=256 * 1024 * 1024)
    return salt, digest

def check(password: bytes, salt, digest):
    again = hashlib.scrypt(password, salt=salt, n=2**17, r=8, p=1,
                           maxmem=256 * 1024 * 1024)
    return hmac.compare_digest(again, digest)
```

**해시 무작위화.** 파이썬이 실행마다 문자열 해시를 바꾸는 이유는, 누군가 한 칸에 몰리는 key를 골라 보내 서버를 느리게 하는 공격을 막기 위해서입니다. `PYTHONHASHSEED` 환경 변수로 고정할 수 있지만 저장용으로 기대지는 않습니다.

참고한 문서 (2026년 12월 확인)

- hashlib: https://docs.python.org/3/library/hashlib.html
- 객체의 해시: https://docs.python.org/3/reference/datamodel.html#object.__hash__
- OWASP 비밀번호 저장: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html

</details>
