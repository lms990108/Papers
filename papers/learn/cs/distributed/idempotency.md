---
title: 멱등성 (idempotency)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import IdempotencyRetry from '@site/src/components/viz/cs/dist/IdempotencyRetry';
import Term from '@site/src/components/Term';

<Term k="멱등">멱등</Term>은 같은 작업을 여러 번 해도 결과가 한 번 한 것과 같은 성질입니다. 네트워크 너머로 보낸 요청은 다시 보내야 할 때가 있고, 멱등하지 않으면 다시 보낼 때마다 결제나 발송이 한 번 더 일어납니다.

이런 상황에서 쓰입니다.

- **에이전트가 시간 초과 뒤에 메일 발송이나 결제 도구를 다시 호출할 때**
- **SDK의 자동 재시도가 켜진 상태로 POST API를 부를 때**
- **Kafka 컨슈머가 같은 메시지를 두 번 처리할 때**
- **중간에 실패한 배치를 처음부터 다시 돌릴 때**

## 문제점

앱이 결제 서버에 1만 원 결제를 요청했는데 시간 초과가 났습니다. 요청이 가는 길에 사라졌을 수도 있고, 결제는 끝났는데 **응답만** 사라졌을 수도 있습니다. 앱에서는 두 경우가 똑같이 보입니다. 다시 보내지 않으면 결제가 빠질 수 있고, 다시 보내면 두 번 결제될 수 있습니다.

<IdempotencyRetry />

재시도를 없앨 수는 없으니, 서버가 "이 요청은 아까 그 요청"임을 알아보게 만듭니다.

## 원래 멱등한 작업과 아닌 작업

| 작업 | 두 번 실행하면 | 멱등 |
| --- | --- | --- |
| 상태를 `shipped`로 바꿈 | 여전히 `shipped` | 예 |
| ID 7번 문서를 이 내용으로 저장 | 내용이 같음 | 예 |
| 잔액에서 1만 원 빼기 | 2만 원이 빠짐 | 아니오 |
| 새 주문 만들기 | 주문이 두 개 | 아니오 |

[HTTP](../network/http.md) 규약에서는 GET, PUT, DELETE를 멱등한 메서드로 정하고 POST는 그렇게 정하지 않습니다. 실제 동작은 서버 구현에 달려 있습니다.

## idempotency key

클라이언트가 작업 한 건마다 고유한 값을 만들어 요청에 붙입니다. 이것이 <Term>idempotency key</Term>입니다. 재시도할 때는 **같은 키**를 보냅니다. 서버는 처음 보는 키면 처리하고 결과를 저장하며, 이미 본 키면 저장한 결과를 돌려줍니다.

```text
1차 요청  key=pay-7f3a → 처음 봄 → 결제 실행, 결과 저장
2차 요청  key=pay-7f3a → 이미 있음 → 저장한 결과 반환
```

키를 "먼저 찾아보고 없으면 처리"로 확인하면 두 요청이 동시에 올 때 둘 다 "없음"을 보고 둘 다 결제합니다([경쟁 상태](../os/race-condition.md)). 확인과 기록이 한 번에 일어나야 하므로 DB의 <Term>유니크 제약</Term>을 씁니다.

```sql
CREATE TABLE payment_requests (
  idempotency_key text PRIMARY KEY,
  request_hash    text NOT NULL,
  status          text NOT NULL,
  response        jsonb
);

INSERT INTO payment_requests (idempotency_key, request_hash, status)
VALUES ('pay-7f3a', 'a91c...', 'processing')
ON CONFLICT (idempotency_key) DO NOTHING;
```

넣은 행이 1개면 내가 처음이므로 결제를 실행하고 결과를 `response`에 저장합니다. 0개면 저장된 행을 읽습니다.

- `status`가 완료면 저장한 응답을 돌려줍니다.
- `processing`이면 앞의 요청이 아직 처리 중이니 잠시 뒤 다시 오라고 답합니다.
- `request_hash`가 다르면 같은 키를 다른 내용에 쓴 것이므로 오류를 냅니다.

외부 결제사를 부르는 도중에 서버가 죽으면 `processing`인 행이 남습니다. 결제사 API에도 같은 키를 넘기면 다시 불러도 결제가 늘지 않습니다. Stripe는 `Idempotency-Key` 헤더를 받고, 키는 최소 24시간이 지나면 지워질 수 있습니다.

## 유니크 키와 upsert

데이터 저장이라면 키 테이블을 따로 두지 않아도 될 때가 많습니다. 내용에서 늘 같은 ID가 나오게 하고 <Term>upsert</Term>로 씁니다.

```sql
INSERT INTO chunks (doc_id, chunk_no, body)
VALUES (42, 0, '연차는 ...')
ON CONFLICT (doc_id, chunk_no) DO UPDATE SET body = EXCLUDED.body;
```

색인 작업을 세 번 돌려도 행은 하나입니다. 실행할 때마다 `uuid4()`로 ID를 만들면 세 개가 됩니다. Elasticsearch도 `_id`를 정해 색인하면 같은 원리로 덮어씁니다. Kafka의 중복 처리는 [전달 보장](../../infra/kafka/delivery-semantics.md)에서 다룹니다.

## 언제, 얼마 간격으로 다시 보낼까

망가진 서버를 쉬지 않고 두드리면 회복이 더 늦어집니다. <Term>지수 백오프</Term>는 기다리는 시간을 두 배씩 늘립니다. 시작 1초, 상한 30초면 이렇습니다.

```text
n번째 재시도의 대기 = min(30, 1 × 2^(n-1))
1초, 2초, 4초, 8초, 16초, 30초(32를 상한으로 자름)
```

백오프만으로는 부족합니다. 서버가 잠깐 죽어 클라이언트 1,000개가 같은 순간에 실패하면, 1초 뒤에 1,000개가 다시 한꺼번에 옵니다. <Term>jitter</Term>는 대기 시간에 무작위를 섞습니다. 0초부터 계산한 값 사이에서 고르는 방식(full jitter)이면 1차 재시도가 1초에 걸쳐 흩어져 0.1초마다 평균 100개가 됩니다.

```python
import random
import time

RETRYABLE = {429, 500, 502, 503, 504}

def call_with_retry(send, key, max_attempts=5, base=1.0, cap=30.0):
    for attempt in range(max_attempts):
        try:
            res = send(idempotency_key=key)   # 키는 매번 같은 값
            if res.status_code not in RETRYABLE:
                return res
        except TimeoutError:
            res = None
        if attempt < max_attempts - 1:
            time.sleep(random.uniform(0, min(cap, base * 2 ** attempt)))
    if res is None:
        raise TimeoutError("재시도 횟수 초과")
    return res
```

## 재시도하면 안 되는 오류

다시 보내도 결과가 같을 오류는 재시도하지 않습니다.

| 응답 | 뜻 | 재시도 |
| --- | --- | --- |
| 400, 422 | 요청 형식이나 값이 잘못됨 | 하지 않음. 요청을 고침 |
| 401, 403 | 인증 실패, 권한 없음 | 하지 않음. 자격 증명이나 권한 확인 |
| 404 | 대상이 없음 | 보통 하지 않음 |
| 429 | 요청이 너무 많음 | 함. `Retry-After`가 있으면 그만큼 기다림 |
| 500, 502, 503, 504 | 서버나 중간 장비의 일시 오류 가능 | 함. 멱등할 때만 |
| 시간 초과 | 처리 여부를 모름 | 함. 멱등할 때만 |

## 흔한 실수

- **재시도마다 새 키를 만듭니다.** 키는 요청을 보내기 전에 한 번 만들어 재사용합니다.
- **여러 계층에서 각각 재시도합니다.** SDK, 서비스, 작업 큐가 3번씩 시도하면 최악에 3 × 3 × 3 = 27번 호출됩니다. 한 곳에서만 합니다.
- **에이전트의 도구 오류를 그대로 모델에 넘깁니다.** 모델이 새 인자로 다시 호출하면 키가 달라질 수 있습니다. 키는 코드가 작업 단위로 정합니다.

## 정리

1. 멱등은 여러 번 해도 한 번 한 결과와 같은 성질
2. 응답이 사라지면 처리 여부를 알 수 없어 재시도가 필요함
3. 서버는 idempotency key를 유니크 제약으로 기록
   - 데이터 저장은 정해진 ID와 upsert
4. 재시도는 지수 백오프와 jitter, 횟수 제한
   - 400, 401, 403 같은 오류는 재시도하지 않음

## 퀴즈

<Quiz items={[
  {ask: '에이전트의 메일 발송 도구가 시간 초과가 났습니다. 발송 API는 idempotency key를 지원합니다. 어떻게 해야 합니까?', opts: ['처음과 같은 키로 다시 호출한다', '새 키를 만들어 다시 호출한다', '성공으로 간주하고 넘어간다'], ans: 0, why: '이미 보냈다면 서버가 같은 키를 알아보고 다시 보내지 않으며, 못 보냈다면 이번에 보냅니다. 새 키는 새 메일이 됩니다.'},
  {ask: 'API가 401을 돌려주는데 클라이언트가 지수 백오프로 5번 재시도합니다. 평가로 알맞은 것은 무엇입니까?', opts: ['백오프가 있으니 문제없다', 'jitter를 더하면 된다', '재시도하지 말고 API key와 인증 설정을 확인해야 한다'], ans: 2, why: '인증 실패는 시간이 지나도 같은 결과입니다. 재시도는 부하와 지연만 늘립니다.'},
]} />

## 영상으로 보기

- [[10분 테코톡] 밍곰의 멱등성](https://www.youtube.com/watch?v=6znXX1tnIAs): 우아한테크, 약 13분

<details>
<summary>더 깊이: 키 보관 기간, DB 밖의 부수 효과, 참고한 문서</summary>

**키는 얼마나 보관하나.** 클라이언트가 재시도할 수 있는 시간보다 길어야 합니다. 큐에 쌓였다가 며칠 뒤 다시 처리되는 메시지가 있다면 그 기간까지 보관합니다.

**DB와 외부 호출은 한 트랜잭션이 아닙니다.** 메일을 보낸 직후 완료 기록 전에 죽으면 다시 보낼 수 있습니다. 받는 API가 키를 지원하지 않으면 중복이나 누락 중 무엇을 감수할지 정하고, 상대의 조회 API로 처리 여부를 확인하는 절차를 둡니다.

참고한 문서 (2026년 12월 확인)

- Stripe idempotent requests: https://docs.stripe.com/api/idempotent_requests
- PostgreSQL INSERT ON CONFLICT: https://www.postgresql.org/docs/current/sql-insert.html
- HTTP Semantics, 멱등 메서드: https://www.rfc-editor.org/rfc/rfc9110
- Exponential Backoff And Jitter: https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/

</details>
