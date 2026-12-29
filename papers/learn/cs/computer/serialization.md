---
title: 직렬화 (serialization)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import SerializeBytes from '@site/src/components/viz/cs/comp/SerializeBytes';

프로그램 안의 객체는 그 프로세스의 메모리에만 있습니다. 파일에 저장하거나 다른 서버로 보내려면 <Term>바이트</Term> 줄로 바꿔야 합니다. 이 일이 <Term>직렬화</Term>이고, 받은 바이트를 객체로 되돌리는 일이 역직렬화입니다.

이런 상황에서 쓰입니다.

- **API 요청과 응답의 형식을 정할 때**
- **Kafka 같은 메시지 큐에 넣을 데이터의 형식을 정할 때**
- **이미 저장한 데이터가 있는데 필드를 추가하거나 빼야 할 때**
- **받은 모델 파일이나 캐시 파일을 불러올 때**

## 배경

검색 결과 하나를 다른 서비스로 보낸다고 합니다.

```json
{"id":1024,"user":"user-17","score":0.93,"active":true}
```

이 JSON은 55바이트입니다. 사람이 읽을 수 있고 어디서나 열립니다. 그런데 `"id"`, `"user"`, `"score"`, `"active"`라는 이름과 따옴표, 쉼표가 결과마다 반복됩니다. 같은 값을 Protobuf로 적으면 23바이트입니다. 이름 대신 미리 약속한 번호를 적기 때문입니다.

<SerializeBytes />

## 형식마다 다른 약속

| 형식 | 모양 | 구조 정의 | 쓰이는 곳 |
| --- | --- | --- | --- |
| JSON | 글자 | 없어도 됨 | 웹 API, 설정 파일 |
| <Term>Protobuf</Term> | 이진 | `.proto` 필요 | gRPC, 서비스 사이 통신 |
| <Term>Avro</Term> | 이진 | 스키마 필요(JSON으로 적음) | Kafka, 데이터 파이프라인 |
| <Term>pickle</Term> | 이진 | 파이썬 객체 그대로 | 파이썬끼리의 임시 저장 |

`.proto`는 이렇게 적습니다. 끝의 `= 1`은 값이 아니라 필드 번호입니다.

```protobuf
message Result {
  int32 id = 1;
  string user = 2;
  double score = 3;
  bool active = 4;
}
```

23바이트를 풀면 이렇습니다.

```text
08 80 08                     필드 1, 정수 1024
12 07 75 73 65 72 2d 31 37   필드 2, 길이 7, "user-17"
19 c3 f5 28 5c 8f c2 ed 3f   필드 3, 8바이트 실수 0.93
20 01                        필드 4, true
```

바이트만 봐서는 `08`이 `id`인지 알 수 없습니다. 읽는 쪽에도 `.proto`가 있어야 합니다. 작아지는 대신 구조 정의를 함께 관리해야 합니다.

## 크기와 압축

같은 모양의 레코드 1,000개(`user`는 50명 중 하나, `score`는 소수 둘째 자리)를 직접 만들어 재 보았습니다.

| 형식 | 그대로 | gzip | zstd |
| --- | --- | --- | --- |
| JSON | 54,709 | 6,351 | 6,552 |
| Protobuf | 24,455 | 6,414 | 7,384 |
| Avro | 18,750 | 5,462 | 6,141 |
| pickle | 34,595 | 6,104 | 7,003 |

압축하지 않으면 JSON이 2~3배 큽니다. 압축하면 반복되는 이름이 거의 사라져 차이가 작아집니다. Protobuf 쪽이 압축 후에 JSON보다 조금 큰 것처럼, 순위는 데이터에 따라 바뀝니다. 이진 형식을 고르는 이유는 크기만이 아니라 타입이 정해져 있고 글자를 숫자로 바꾸는 일이 적다는 점도 있습니다. 압축은 [압축](./compression.md)에서 다룹니다.

## schema가 바뀔 때

데이터를 쓰는 쪽과 읽는 쪽은 한꺼번에 배포되지 않습니다. 옛 코드가 새 데이터를 읽거나 새 코드가 옛 데이터를 읽는 시기가 생깁니다. `lang` 필드를 더하는 경우입니다.

```protobuf
  string lang = 5;   // 새로 추가
```

- **옛 코드가 새 데이터를 읽음**: 모르는 5번 필드를 건너뜁니다.
- **새 코드가 옛 데이터를 읽음**: 5번이 없으므로 기본값(빈 문자열)이 됩니다.

필드를 지울 때는 번호를 `reserved 3;`처럼 남겨 둡니다. 3번을 다른 뜻으로 다시 쓰면 옛 데이터의 3번이 새 필드로 읽혀 값이 망가집니다. Avro는 번호 대신 쓴 쪽과 읽는 쪽의 <Term>schema</Term>를 이름으로 맞추고, 새 필드에 기본값이 있어야 옛 데이터를 읽을 수 있습니다. Kafka에서는 <Term>Schema Registry</Term>가 이 규칙을 등록할 때 검사합니다([토픽 설계](../../infra/kafka/topic-design.md)).

JSON은 강제하는 장치가 없어서, 읽는 코드가 없는 필드를 어떻게 처리할지 직접 정합니다. Pydantic 같은 검증 도구로 타입과 기본값을 적어 두면 잘못된 데이터를 입구에서 막습니다.

## pickle은 불러올 때 코드가 실행된다

pickle은 객체를 만드는 방법까지 저장합니다. 그래서 읽는 순간 임의의 함수가 호출될 수 있습니다.

```python
import pickle

class Boom:
    def __reduce__(self):
        return (print, ('pickle을 읽는 순간 실행됨',))

pickle.loads(pickle.dumps(Boom()))   # pickle을 읽는 순간 실행됨
```

여기서는 `print`지만 파일을 지우는 명령을 넣을 수도 있습니다. 파이썬 문서도 믿을 수 있는 데이터만 읽으라고 경고합니다. 밖에서 받은 `.pkl`이나 pickle 형식의 모델 파일은 실행 파일처럼 다룹니다. 가중치를 주고받을 때는 코드를 담지 않는 `safetensors` 같은 형식을 씁니다.

## 흔한 실수

- **큰 정수를 JSON 숫자로 보냅니다.** 자바스크립트는 2^53을 넘는 정수를 정확히 담지 못합니다. ID는 문자열로 보냅니다.
- **지운 Protobuf 필드 번호를 다시 씁니다.** `reserved`로 막아 둡니다.
- **pickle을 서비스 사이 형식으로 씁니다.** 파이썬 버전과 클래스 위치에 묶이고 보안 위험이 있습니다.

## 정리

1. 직렬화는 객체를 바이트로 바꾸는 일
2. 형식 고르기
   - JSON은 읽기 쉬움, Protobuf와 Avro는 작고 타입이 정해짐
   - 압축하면 크기 차이가 줄어듦
3. 바뀌는 구조
   - 새 필드는 기본값을 두고, 번호는 다시 쓰지 않음
4. 안전
   - 믿을 수 없는 pickle은 읽지 않음

## 퀴즈

<Quiz items={[
  {ask: 'Protobuf 메시지에서 안 쓰는 4번 bool 필드를 지우고 새 문자열 필드를 넣으려 합니다. 알맞은 방법은 무엇입니까?', opts: ['새 필드를 4번으로 넣는다', '4번을 reserved로 두고 새 번호를 쓴다', '4번의 타입만 문자열로 바꾼다'], ans: 1, why: '옛 데이터에는 4번이 bool로 남아 있습니다. 같은 번호를 다른 뜻으로 읽으면 값이 망가지거나 읽기에 실패합니다.'},
  {ask: '사용자가 올린 모델 파일(.pkl)을 서버에서 불러오는 기능을 만들려 합니다. 가장 큰 문제는 무엇입니까?', opts: ['불러올 때 서버에서 임의의 코드가 실행될 수 있다', '파일이 JSON보다 커서 느리다', '한글 파일 이름이 깨질 수 있다'], ans: 0, why: 'pickle은 읽는 순간 함수를 호출할 수 있습니다. 올린 사람이 서버에서 명령을 실행하게 됩니다.'},
]} />

## 영상으로 보기

- [The Need for Protocol Buffers](https://www.youtube.com/watch?v=BywIOD_Y3CE): Stephane Maarek, 약 5분, 영어

<details>
<summary>더 깊이: varint, Avro 인코딩, 참고한 문서</summary>

**varint.** Protobuf의 정수는 값이 작을수록 짧습니다. 1바이트의 맨 앞 비트가 "다음 바이트가 더 있다"는 표시이고 나머지 7비트가 값입니다. 1024는 `80 08` 두 바이트가 됩니다. 필드 번호 1~15는 번호와 타입을 1바이트에 담으므로 자주 쓰는 필드에 둡니다.

**Avro의 19바이트.** 위 레코드를 Avro 명세의 이진 인코딩 규칙대로 적으면 이름도 번호도 없이 값만 순서대로 놓여 19바이트입니다. 스키마 없이는 어디서 끊어야 할지 알 수 없어서, Avro 파일은 앞에 스키마를 함께 담습니다. 위 표의 Avro 크기는 스키마를 뺀 값입니다.

참고한 문서

- Protobuf 언어 안내: https://protobuf.dev/programming-guides/proto3/
- Protobuf 인코딩: https://protobuf.dev/programming-guides/encoding/
- Avro 명세: https://avro.apache.org/docs/1.12.0/specification/
- Python `pickle`: https://docs.python.org/3/library/pickle.html
- safetensors: https://huggingface.co/docs/safetensors/index

</details>
