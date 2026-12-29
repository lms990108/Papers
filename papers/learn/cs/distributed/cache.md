---
title: 캐시 (cache)
sidebar_position: 6
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import CacheLru from '@site/src/components/viz/cs/dist/CacheLru';
import Term from '@site/src/components/Term';

캐시는 한 번 얻은 결과를 가까운 곳에 잠시 두고 다시 쓰는 저장 공간입니다. 원본을 매번 읽거나 계산하는 것보다 빠르고 원본의 부담도 줄입니다. 대신 원본이 바뀌면 캐시에는 옛 값이 남습니다.

이런 상황에서 쓰입니다.

- **같은 DB 조회나 외부 API 호출이 반복될 때 Redis를 앞에 둘 때**
- **LLM의 prompt caching 적중률을 볼 때**
- **"고쳤는데 화면은 그대로"라는 문제를 찾을 때**
- **인기 데이터가 만료될 때마다 DB가 치솟는 원인을 찾을 때**

## 배경

에이전트가 요청마다 사용자 설정을 DB에서 읽는데 한 번에 50ms가 걸리고 초당 1,000번 조회한다고 합시다. 설정은 하루에 몇 번 바뀔까 말까입니다. 거의 같은 답을 1초에 1,000번 다시 계산하는 셈입니다. 메모리에 있는 캐시는 1ms 안팎에 답할 수 있습니다.

## 적중률과 평균 지연

캐시에서 찾으면 hit, 없어서 원본까지 가면 miss입니다. 전체 중 hit의 비율이 <Term>적중률</Term>입니다. hit은 1ms, miss는 캐시를 확인한 1ms에 DB 50ms를 더해 51ms라고 합시다.

```text
평균 지연 = 적중률 × 1ms + (1 - 적중률) × 51ms

적중률  0%: 0 × 1    + 1 × 51    = 51ms
적중률 90%: 0.9 × 1  + 0.1 × 51  = 6ms
적중률 99%: 0.99 × 1 + 0.01 × 51 = 1.5ms
```

(지연 값은 설명용입니다.) DB가 받는 요청은 miss뿐이라 초당 1,000건이 90%에서는 100건, 99%에서는 10건이 됩니다. 90%에서 99%로 올리면 DB 부하는 10분의 1입니다. 거꾸로 캐시 서버가 죽거나 비워지면 DB에 갑자기 100배가 몰립니다.

## cache-aside와 TTL

가장 흔한 방식은 <Term>cache-aside</Term>입니다. 앱이 캐시를 먼저 보고, 없으면 DB에서 읽어 캐시에 넣습니다.

```python
import json
import random

def get_user(user_id):
    key = f"user:{user_id}"
    cached = r.get(key)                      # r: Redis 클라이언트
    if cached is not None:
        return json.loads(cached)
    user = db.find_user(user_id)             # db: 앱의 DB 접근 코드
    r.set(key, json.dumps(user), ex=300 + random.randint(0, 30))
    return user
```

`ex`가 <Term>만료 시간</Term>(TTL)입니다. 300초가 지나면 값이 지워지고 다음 조회가 DB에서 새로 읽습니다. TTL이 길면 적중률이 오르지만 옛 값이 오래 남습니다.

## 원본이 바뀌면: 무효화

TTL을 기다릴 수 없으면 원본을 고칠 때 캐시를 지웁니다. 이것이 <Term>캐시 무효화</Term>입니다.

```python
def update_user(user_id, fields):
    db.update_user(user_id, fields)   # 커밋까지 끝낸 뒤
    r.delete(f"user:{user_id}")
```

순서는 DB를 먼저 고치고 캐시를 지웁니다. 먼저 지우면 그 틈에 들어온 조회가 옛 값을 다시 채웁니다. 이 순서에도 드문 틈은 있습니다. 조회가 DB에서 옛 값을 읽고 캐시에 넣기 전에, 수정과 삭제가 끝나 버리면 옛 값이 남습니다. 그래서 무효화를 해도 TTL을 함께 둡니다.

## 공간이 차면: LRU

캐시는 원본보다 작습니다. 꽉 찼을 때 무엇을 내보낼지(<Term>eviction</Term>) 정해야 합니다. 흔한 규칙 LRU(least recently used)는 가장 오래 안 쓴 것을 내보냅니다. 방금 쓴 값은 곧 다시 쓰일 가능성이 높다고 보는 것입니다. 3칸 캐시에 A, B, C, A, D, B를 차례로 조회해 봅니다.

<CacheLru />

A를 다시 쓴 덕분에 D가 들어올 때 A는 남고 B가 나갑니다. Redis는 정확한 LRU 대신 키 몇 개를 뽑아 그중 가장 오래된 것을 내보내는 근사 방식을 씁니다. 메모리 상한과 규칙은 설정으로 정합니다.

```bash
redis-cli config set maxmemory 256mb
redis-cli config set maxmemory-policy allkeys-lru
redis-cli info stats | grep keyspace   # keyspace_hits, keyspace_misses
```

## 한꺼번에 만료되면: stampede

초당 200번 읽히는 값이 만료되었고, DB에서 다시 만드는 데 0.5초가 걸린다고 합시다. 첫 요청이 값을 채우기 전까지 들어오는 요청은 모두 miss입니다.

```text
200건/초 × 0.5초 = 100건이 같은 조회를 DB에 보냄
```

DB가 느려지면 0.5초가 더 길어져 몰리는 수도 늘어납니다. 이것이 <Term>cache stampede</Term>입니다.

- **한 요청만 만들게 하기**: Redis의 `SET lock:키 값 NX EX 10`처럼 잠금을 얻은 요청만 DB에 가고, 나머지는 잠깐 기다렸다 캐시를 다시 봅니다.
- **만료 시각 흩기**: 위 코드의 `random.randint(0, 30)`처럼 TTL에 무작위를 더합니다. 같은 때 채운 키 여러 개가 동시에 만료되는 것을 막습니다.
- **만료 전에 갱신하기**: 인기 키는 백그라운드에서 미리 새로 씁니다.

## KV cache, prompt caching과 비교

LLM의 [KV cache](../../ai/inference/kv-cache.md)와 [prompt caching](../../ai/inference/prompt-caching.md)도 "한 번 한 계산을 다시 쓰기"입니다. 공간이 한정되어 내보내야 하고, 적중률이 비용과 지연을 정한다는 점이 같습니다. 다른 점은 이렇습니다.

| | 앱의 캐시 | prompt caching |
| --- | --- | --- |
| 저장하는 것 | 조회 결과, 응답 | prompt 앞부분의 key와 value |
| 찾는 조건 | 내가 정한 키가 같음 | 처음부터 이어서 token이 같음 |
| 옛 값 문제 | 원본이 바뀌면 생김, 무효화 필요 | 내용이 바뀌면 다른 내용이라 miss |
| 만료 | 내가 정함 | 제공사가 정함. Anthropic은 기본 5분이고 읽을 때마다 갱신 |

비슷한 질문에 이전 답을 돌려주는 시맨틱 캐시는 또 다릅니다. 질문이 비슷해도 답이 달라야 할 수 있어 틀린 답을 줄 위험이 있습니다.

## 흔한 실수

- **키에 조건을 빠뜨립니다.** `report:2026-12`에 사용자 ID가 없으면 남의 결과가 보입니다. 권한과 언어처럼 답을 바꾸는 값은 모두 키에 넣습니다.
- **TTL 없이 넣습니다.** 무효화를 한 곳 빠뜨리면 옛 값이 계속 남습니다.
- **캐시가 없으면 못 버티는 것을 모릅니다.** 비워졌을 때 DB가 받을 양을 계산해 둡니다.

## 정리

1. 캐시는 결과를 가까이 두고 다시 쓰는 사본
2. 평균 지연과 원본 부하는 적중률이 결정
3. cache-aside: 읽을 때 채우고, 원본을 고치면 삭제, TTL 병행
4. 꽉 차면 LRU 같은 규칙으로 내보냄
5. 만료 순간의 몰림은 잠금, TTL 분산, 미리 갱신으로 대응

## 퀴즈

<Quiz items={[
  {ask: '상품 가격을 DB에서 고쳤는데 최대 10분 동안 옛 가격이 보입니다. TTL은 600초입니다. 알맞은 조치는 무엇입니까?', opts: ['TTL을 3600초로 늘린다', '가격 수정 후 해당 캐시 키를 삭제한다', '캐시 메모리를 늘린다'], ans: 1, why: '옛 값이 TTL 동안 남는 문제입니다. 수정 시점에 키를 지우면 다음 조회가 새 값을 읽습니다.'},
  {ask: '매일 0시에 상품 1만 개를 같은 TTL 1시간으로 캐시에 넣습니다. 1시에 DB가 느려집니다. 가장 먼저 해 볼 것은 무엇입니까?', opts: ['TTL에 무작위 시간을 더해 만료를 흩는다', 'LRU를 끈다', '조회마다 캐시를 지운다'], ans: 0, why: '같은 때 넣은 키가 같은 때 만료되어 miss가 한꺼번에 생깁니다. 만료 시각을 흩으면 DB 요청이 나뉩니다.'},
]} />

## 영상으로 보기

- [Redis 입문·실전 - 3.2. 데이터를 캐싱할 때 사용하는 전략 (Cache Aside, Write Around)](https://www.youtube.com/watch?v=fYgOdQJ3oj8): JSCODE 박재성, 약 7분
- [Redis 입문·실전 - 3.3. Cache Aside, Write Around 전략의 한계점 / 해결 방법](https://www.youtube.com/watch?v=ZLrVjeSNLQw): JSCODE 박재성, 약 6분

<details>
<summary>더 깊이: 쓰기 방식, 없는 값 캐시, 참고한 문서</summary>

**write-through**는 쓸 때 캐시와 DB를 함께 고치고, **write-back**은 캐시에 먼저 쓰고 DB에는 나중에 모아 씁니다. write-back은 빠르지만 캐시가 죽으면 아직 옮기지 못한 쓰기를 잃습니다.

**없는 값도 캐시할 수 있습니다.** 존재하지 않는 ID를 계속 조회하면 매번 miss가 되어 DB로 갑니다. "없음"을 짧은 TTL로 저장해 둡니다.

**Redis의 메모리 상한.** `maxmemory`를 정하지 않으면 64비트 시스템에서는 상한이 없습니다. 상한과 `maxmemory-policy`를 함께 확인합니다.

참고한 문서 (2026년 12월 확인)

- Redis eviction: https://redis.io/docs/latest/develop/reference/eviction/
- Redis SET 옵션: https://redis.io/docs/latest/commands/set/
- Anthropic prompt caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching

</details>
