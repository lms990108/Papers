---
title: 문자 인코딩 (text encoding)
sidebar_position: 3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import Utf8Encode from '@site/src/components/viz/cs/comp/Utf8Encode';

컴퓨터에는 글자가 없고 <Term>바이트</Term>만 있습니다. 문자 인코딩은 글자를 바이트로 바꾸고 다시 되돌리는 약속입니다. 지금 가장 널리 쓰는 약속이 <Term>UTF-8</Term>입니다.

이런 상황에서 쓰입니다.

- **CSV나 로그를 열었더니 한글이 `�`나 알 수 없는 글자로 보일 때**
- **macOS에서 만든 파일이 서버에서 "그런 파일 없음"이 될 때**
- **DB 열 길이나 메시지 크기 한도를 바이트로 따질 때**
- **글자 수와 <Term>token</Term> 수가 왜 다른지 설명할 때**

## 문제점

`한글`이 적힌 파일을 만든 프로그램과 읽는 프로그램이 서로 다른 약속을 쓰면 바이트는 그대로인데 글자가 바뀝니다. 파이썬으로 재현할 수 있습니다.

```python
data = '한글'.encode('utf-8')
print(data.decode('cp949', errors='replace'))      # �븳湲�
data = '한글'.encode('cp949')                       # c7 d1 b1 db
print(data.decode('utf-8', errors='replace'))      # �ѱ�
```

`cp949`는 윈도우 한국어 환경에서 오래 써 온 인코딩입니다. 파일 자체는 멀쩡합니다. 읽을 때 잘못 고른 것이라, 원래 인코딩으로 다시 읽으면 살아납니다. 다만 `errors='replace'`로 `�`가 된 결과를 저장해 버리면 원래 바이트는 사라집니다.

## 유니코드와 UTF-8은 다른 일

두 이름이 자주 섞이지만 하는 일이 다릅니다.

- **<Term>유니코드</Term>**: 글자마다 번호를 붙인 표. 그 번호가 <Term>코드 포인트</Term>입니다. `A`는 U+0041, `가`는 U+AC00입니다.
- **UTF-8**: 그 번호를 바이트로 적는 방법. 번호가 클수록 바이트를 더 씁니다.

| 코드 포인트 범위 | 바이트 수 | 예 |
| --- | --- | --- |
| U+0000 ~ U+007F | 1 | 영문, 숫자, 공백 |
| U+0080 ~ U+07FF | 2 | é, 그리스 문자 |
| U+0800 ~ U+FFFF | 3 | 한글 음절, 대부분의 한자 |
| U+10000 이상 | 4 | 많은 이모지 |

영문은 1바이트라서 옛 ASCII 파일은 그대로 UTF-8 파일이기도 합니다.

## '가'를 바이트로 바꾸기

`가`의 번호 U+AC00은 3바이트 구간에 있습니다. 한 단계씩 넘겨 보세요.

<Utf8Encode />

```text
U+AC00            = 1010 1100 0000 0000
4, 6, 6비트로 자름 = 1010  110000  000000
머리 비트를 붙임   = 1110-1010  10-110000  10-000000
16진수            = EA         B0         80
```

머리 비트 덕분에 바이트 하나만 봐도 글자의 첫 바이트(`1110…`)인지 이어지는 바이트(`10…`)인지 압니다. 중간부터 읽어도 다음 글자의 시작을 찾습니다.

대신 바이트 수로 자르면 글자 가운데가 잘릴 수 있습니다. `'가나'`는 6바이트인데 앞 4바이트만 읽으면 `가�`가 됩니다. 스트리밍 응답이나 파일을 고정 크기로 나눠 읽을 때는 조각을 이어 붙인 뒤 디코딩하거나, 파이썬의 `codecs.getincrementaldecoder`처럼 남은 바이트를 들고 있는 디코더를 씁니다.

```python
print(len('AI 에이전트'), len('AI 에이전트'.encode('utf-8')))   # 7 15
```

## 같아 보이는 두 '가': NFC와 NFD

한글은 유니코드에서 두 가지로 적을 수 있습니다.

| 형식 | 코드 포인트 | UTF-8 바이트 |
| --- | --- | --- |
| <Term>NFC</Term>(합친 형) | U+AC00 `가` 1개 | `ea b0 80` 3바이트 |
| <Term>NFD</Term>(풀어 쓴 형) | U+1100 ㄱ + U+1161 ㅏ 2개 | `e1 84 80 e1 85 a1` 6바이트 |

화면에는 똑같이 보이지만 바이트가 달라서 문자열 비교는 다르다고 합니다. 대표적인 곳이 파일 이름입니다. macOS에서 만든 이름이 NFD인 경우가 있고(예전 파일 시스템 HFS+는 이름을 풀어 저장했습니다), 그 파일을 압축해 리눅스 서버에 올린 뒤 코드에 직접 친 `'가.txt'`(NFC)로 열면 파일이 없다고 나옵니다.

```python
import unicodedata
a = unicodedata.normalize('NFC', '가.txt')
b = unicodedata.normalize('NFD', '가.txt')
print(a == b, len(a), len(b))                       # False 5 6
print(unicodedata.normalize('NFC', b) == a)         # True
```

파일 이름, 검색어, ID로 쓸 문자열은 받는 곳에서 한 형식(보통 NFC)으로 맞춘 뒤 저장하고 비교합니다. 검색 색인과 임베딩 입력도 마찬가지입니다.

## 글자, 바이트, token

세 가지는 세는 단위가 다릅니다. LLM의 <Term>token</Term>은 <Term>tokenizer</Term>가 학습해 둔 조각이라 글자 수나 바이트 수에서 바로 계산되지 않습니다. 같은 문장도 모델마다 token 수가 다릅니다. 자르는 방법은 [토큰화](../../ai/nlp/tokenization.md)에서, 한국어가 임베딩에서 겪는 문제는 [한국어 임베딩](../../ai/rag/embedding-quality/korean-embedding.md)에서 다룹니다.

## 흔한 실수

- **`open()`에 인코딩을 적지 않습니다.** 운영체제 설정에 따라 기본값이 달라질 수 있습니다. `open(path, encoding='utf-8')`로 적습니다.
- **엑셀용 CSV를 UTF-8로만 저장합니다.** 일부 엑셀은 한글이 깨집니다. 파일 앞에 표시 바이트(BOM)를 붙이는 `utf-8-sig`를 쓰면 대개 해결됩니다. 반대로 BOM이 붙은 파일을 `utf-8`로 읽으면 첫 열 이름 앞에 보이지 않는 글자가 남습니다.
- **글자 수로 바이트 한도를 정합니다.** 한글은 영문의 3배입니다.

## 정리

1. 유니코드는 번호, UTF-8은 바이트로 적는 방법
   - 영문 1바이트, 한글 3바이트
2. 깨진 글자는 인코딩을 잘못 고른 결과
   - 원래 인코딩으로 다시 읽고, `�`가 섞인 결과는 저장하지 않음
3. 겉모양이 같아도 바이트가 다를 수 있음
   - 비교 전에 NFC로 맞춤

## 퀴즈

<Quiz items={[
  {ask: '업로드된 파일 이름 "보고서.pdf"를 DB의 "보고서.pdf"와 비교했더니 다르다고 나옵니다. 화면에는 똑같습니다. 먼저 확인할 것은 무엇입니까?', opts: ['두 문자열의 길이와 NFC·NFD 여부', '파일 크기', 'DB의 인덱스 종류'], ans: 0, why: '같아 보이는데 다르면 정규화 형식이 다를 수 있습니다. 길이가 다르고 NFC로 바꿔 같아지면 원인이 맞습니다.'},
  {ask: '바이트 단위로 100바이트씩 잘라 오는 스트림에서 한글이 가끔 �로 나옵니다. 가장 알맞은 처리는 무엇입니까?', opts: ['조각마다 errors="ignore"로 디코딩한다', '남은 바이트를 다음 조각에 이어 주는 디코더를 쓴다', '조각 크기를 101바이트로 바꾼다'], ans: 1, why: '한 글자 3바이트가 조각 경계에 걸리면 조각만 따로 디코딩할 수 없습니다. ignore는 글자를 버리고, 크기를 바꿔도 경계는 어딘가에 다시 걸립니다.'},
]} />

## 영상으로 보기

- [문자 인코딩, 유니코드, UTF-8이 뭔가요?](https://www.youtube.com/watch?v=1jo6q4dihoU): 얄팍한 코딩사전, 약 7분

<details>
<summary>더 깊이: UTF-16, 이모지, 참고한 문서</summary>

**UTF-16.** 자바와 자바스크립트의 문자열은 내부에서 UTF-16 단위를 씁니다. U+10000 이상의 글자는 2단위가 되어, 자바스크립트에서 많은 이모지의 `length`가 2입니다.

**보이는 글자 하나가 여러 코드 포인트인 경우.** 가족 이모지처럼 여러 코드 포인트를 이어 붙여 한 글자로 보이는 것이 있습니다. 화면의 글자 수를 셀 때는 grapheme cluster 단위를 다루는 라이브러리를 씁니다.

**NFKC.** 전각 문자나 원 안의 숫자처럼 모양만 다른 글자를 기본 글자로 바꾸는 형식도 있습니다. 검색 전처리에 쓰지만 원래 모양이 사라집니다.

참고한 문서

- RFC 3629(UTF-8): https://datatracker.ietf.org/doc/html/rfc3629
- UAX #15(정규화 형식): https://unicode.org/reports/tr15/
- Python `unicodedata`: https://docs.python.org/3/library/unicodedata.html
- Apple APFS의 파일 이름 처리: https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/APFS_Guide/FAQ/FAQ.html

</details>
