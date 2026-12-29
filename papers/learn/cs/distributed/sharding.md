---
title: 샤딩 (sharding)
sidebar_position: 1
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ShardingRehash from '@site/src/components/viz/cs/dist/ShardingRehash';
import Term from '@site/src/components/Term';

<Term>샤딩</Term>은 데이터를 나눠 여러 서버가 각자 일부만 맡게 하는 방법입니다. 나눈 조각 하나를 <Term>shard</Term>라고 부릅니다. 서버 한 대에 다 담을 수 없거나 한 대가 요청을 다 받지 못할 때 씁니다.

이런 상황에서 쓰입니다.

- **Kafka topic의 partition 수를 정할 때**
- **Elasticsearch 인덱스의 shard 수를 정할 때**
- **대화 기록처럼 계속 쌓이는 테이블이 DB 한 대에 버거워질 때**
- **캐시 서버를 여러 대 두고 어느 서버에 물어볼지 정할 때**

## 한계

에이전트 서비스의 대화 기록이 DB 한 대에 쌓인다고 합시다. 하루에 1GB씩 늘면 1년에 365GB입니다. 쓰기 요청도 사용자와 함께 늘어납니다. 더 큰 서버로 바꾸면 한동안 버티지만, 서버 한 대의 디스크, 메모리, CPU에는 끝이 있고 큰 장비일수록 값이 가파르게 오릅니다.

데이터를 4대에 고르게 나누면 한 대는 1년에 약 91GB만 맡고 쓰기도 4분의 1만 받습니다. 읽기를 나누려고 같은 데이터를 여러 대에 두는 [복제](./replication.md)로는 이 문제가 풀리지 않습니다. 복제본은 모두가 전체 데이터를 갖고 모든 쓰기를 받기 때문입니다.

## 해시로 나누기

데이터를 나누려면 규칙이 필요합니다. 나중에 읽을 때 어느 서버에 있는지 알아야 하기 때문입니다. 규칙의 기준이 되는 값을 <Term>샤드 키</Term>라고 하고, 대화 기록이라면 `user_id`를 고를 수 있습니다.

흔한 규칙은 키의 [해시](../data-structures/hash.md)를 서버 수로 나눈 나머지입니다.

```text
서버 번호 = hash(user_id) % 서버 수
```

서버가 3대이고 어떤 사용자의 해시값이 10이면 10 % 3 = 1이라 1번 서버입니다. 해시값은 고르게 흩어지므로 사용자가 많으면 세 서버에 비슷한 수가 들어갑니다. 같은 사용자는 늘 같은 서버로 가니 그 사람의 대화를 읽을 때는 한 대만 보면 됩니다.

반대로 샤드 키가 조건에 없는 질문은 어디에 답이 있는지 알 수 없습니다. "어제 오류가 난 대화 전부"는 모든 서버에 물어보고 결과를 합쳐야 합니다. 그래서 가장 자주 쓰는 조회 조건을 샤드 키로 고릅니다.

## 서버 수를 바꾸면

이 규칙은 서버를 늘릴 때 문제가 됩니다. 나누는 수가 바뀌면 같은 해시값의 답이 달라집니다. 아래 그림에서 해시값 0부터 11까지를 3대에서 4대로 다시 나눠 보세요.

<ShardingRehash />

해시값 3은 3 % 3 = 0에서 3 % 4 = 3으로, 4는 1에서 0으로 바뀝니다. 12개 중 제자리에 남는 것은 0, 1, 2뿐이고 9개가 옮겨집니다. 서버를 1대 늘렸는데 데이터의 75%가 이동하는 셈입니다. 옮기는 동안 네트워크와 디스크를 쓰고, 캐시 서버라면 옮겨진 키는 모두 없는 값이 되어 DB로 몰립니다.

<Term>consistent hashing</Term>은 이 이동을 줄입니다. 서버와 키를 같은 원 위의 자리에 놓고, 키는 시계 방향으로 처음 만나는 서버가 맡습니다. 그림의 3, 4번째 단계처럼 원의 자리가 0부터 99까지이고 서버가 A=10, B=40, C=75라고 합시다.

```text
키 33 → 시계 방향 첫 서버는 40의 B
키 50 → 75의 C
키 80 → 끝을 지나 돌아와 10의 A
```

여기에 D를 60에 넣으면 C가 맡던 구간 중 41부터 60까지만 D의 몫이 됩니다. 그림의 키 8개 중 50과 55 두 개만 옮겨집니다. 평균적으로 3대에 1대를 더할 때 옮기는 양은 나머지 방식이 약 75%, consistent hashing이 약 25%입니다. 25%는 새 서버가 맡아야 할 몫 그대로입니다.

서버 자리가 몇 개뿐이면 구간 크기가 들쭉날쭉합니다. 그래서 실제 구현은 서버 한 대를 원 위의 여러 자리에 올려 두는 가상 노드를 씁니다.

## 쏠림 (hot key)

해시는 **키의 수**를 고르게 나눌 뿐 **요청의 수**는 고르게 만들지 못합니다. 서버 4대가 초당 1,000건을 받는데 그중 400건이 공지 문서 하나를 향한다고 합시다.

```text
나머지 요청 = 1000 - 400 = 600건
서버당      = 600 / 4    = 150건
공지를 가진 서버 = 150 + 400 = 550건
```

한 대는 550건, 나머지 세 대는 150건입니다. 이런 키를 <Term>hot key</Term>라고 합니다. 서버를 늘려도 그 키는 여전히 한 대에 있습니다. 읽기가 몰리면 앞에 [캐시](./cache.md)를 두거나 복제본에서 나눠 읽고, 쓰기가 몰리면 키 뒤에 `-0`, `-1` 같은 번호를 붙여 여러 shard에 흩은 뒤 읽을 때 합칩니다.

## 실무에서 보이는 모습

**Kafka**는 topic을 [partition](../../infra/kafka/kafka-basics.md)으로 나눕니다. 메시지에 key를 주면 기본 설정에서는 key의 해시를 partition 수로 나눠 자리를 정합니다. 그래서 partition 수를 늘리면 같은 key가 다른 partition으로 갈 수 있고, key별 순서를 기대하던 컨슈머가 영향을 받습니다. [토픽 설계](../../infra/kafka/topic-design.md)에서 처음 개수를 계산하는 이유입니다.

**Elasticsearch**는 인덱스를 primary shard로 나눕니다.

```text
shard 번호 = hash(_routing) % number_of_shards
```

`_routing`은 따로 주지 않으면 문서 `_id`입니다. 식에 shard 수가 들어가므로 primary shard 수는 인덱스를 만든 뒤 마음대로 바꿀 수 없고, 바꾸려면 재색인하거나 split·shrink API를 씁니다. → [ES 구조](../../infra/elasticsearch/architecture.md), [샤드 설계](../../infra/elasticsearch/shard-cluster-ops.md)

## 흔한 실수

- **값의 종류가 적은 샤드 키를 고릅니다.** `country`나 `status`로 나누면 서버를 늘려도 값 하나가 한 대에 몰립니다.
- **시간을 샤드 키로 써서 순서대로 나눕니다.** 새 데이터가 모두 마지막 shard 한 대에 쓰입니다.
- **처음부터 샤딩합니다.** 샤드를 넘는 조인과 트랜잭션이 어려워집니다. 인덱스, 캐시, 읽기 복제본으로 버틸 수 있는지 먼저 봅니다.

## 정리

1. 샤딩은 데이터를 나눠 서버마다 일부만 맡게 하는 방법
   - 저장 공간과 쓰기 부담이 나뉨
   - 샤드 키가 없는 조회는 모든 shard에 질의
2. 해시를 서버 수로 나누면 고르지만 서버 수를 바꾸면 대부분 이동
   - consistent hashing은 새 서버의 몫만 이동
3. 키가 고르게 나뉘어도 요청은 쏠릴 수 있음
   - hot key는 캐시, 복제, 키 분할로 대응

## 퀴즈

<Quiz items={[
  {ask: '캐시 서버 4대를 hash(key) % 4로 고르다가 1대를 더했습니다. 직후 DB 부하가 크게 올랐습니다. 가장 그럴듯한 이유는 무엇입니까?', opts: ['새 서버가 느려서 요청이 밀렸다', '대부분의 키가 다른 서버를 가리키게 되어 캐시에 값이 없어졌다', '해시 함수가 바뀌어 DB가 다시 색인했다'], ans: 1, why: '4로 나누던 것을 5로 나누면 같은 해시값의 나머지가 대부분 달라집니다. 값은 옛 서버에 남아 있는데 새 서버에 물어보니 miss가 나고 DB로 갑니다.'},
  {ask: 'user_id로 나눈 shard 4개 중 하나만 CPU가 90%입니다. 사용자 수는 shard마다 비슷합니다. 먼저 확인할 것은 무엇입니까?', opts: ['요청이 특정 사용자에게 몰리는지', 'shard를 8개로 늘릴 수 있는지', '해시 함수를 다른 것으로 바꿀 수 있는지'], ans: 0, why: '키 수가 고른데 한 대만 바쁘면 특정 키에 요청이 몰리는 hot key를 의심합니다. 그 경우 shard를 늘려도 그 사용자는 여전히 한 shard에 있습니다.'},
]} />

## 영상으로 보기

- [대량 데이터를 나누는 기술, 파티셔닝과 샤딩](https://www.youtube.com/watch?v=lVRJv4qVWFo): 코딩하는기술사, 약 8분
- [Consistent Hashing | Algorithms You Should Know #1](https://www.youtube.com/watch?v=UF9Iqmg94tk): ByteByteGo, 약 8분, 영어

<details>
<summary>더 깊이: 범위로 나누기, 고정 slot, 다시 나누기</summary>

**범위로 나누기.** 키의 값 구간을 shard에 맡깁니다. 예를 들어 이름 ㄱ~ㅁ은 1번, ㅂ~ㅇ은 2번입니다. "3월부터 4월까지" 같은 범위 조회가 적은 shard에서 끝나지만, 값이 몰리는 구간은 따로 쪼개야 합니다. 해시로 나누면 고르지만 범위 조회가 모든 shard로 갑니다.

**고정 개수의 slot.** 서버 수와 상관없는 큰 수로 먼저 나눈 뒤 slot을 서버에 배정하는 방법도 흔합니다. Redis Cluster는 키를 16,384개 slot으로 나눕니다. 서버를 늘릴 때는 slot 몇 개를 통째로 옮기고 키와 slot의 대응은 그대로입니다.

**consistent hashing을 처음 정리한 논문**은 1997년 Karger 등의 "Consistent Hashing and Random Trees"입니다. Amazon의 Dynamo 논문(2007)은 가상 노드를 함께 쓰는 구성을 설명합니다.

참고한 문서 (2026년 12월 확인)

- Elasticsearch `_routing`: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-routing-field
- Redis Cluster 명세: https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/
- Dynamo 논문: https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf

</details>
