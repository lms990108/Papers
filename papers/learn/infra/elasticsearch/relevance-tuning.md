---
title: 점수와 랭킹 튜닝 (relevance tuning)
sidebar_position: 4
sidebar_custom_props:
  short: 랭킹 튜닝
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import RelevanceTuningBoostGuess from '@site/src/components/viz/infra/es/RelevanceTuningBoostGuess';
import RelevanceTuningExplain from '@site/src/components/viz/infra/es/RelevanceTuningExplain';
import Term from '@site/src/components/Term';

Elasticsearch는 검색 결과마다 `_score`라는 점수를 매기고 그 순서대로 돌려줍니다. 키워드 검색에서 이 점수를 만드는 기본 식이 <Term>BM25</Term>입니다. 랭킹 튜닝은 이 점수가 어디서 나왔는지 읽고, 필드 가중치나 최신 문서 가산 같은 손잡이를 돌린 뒤, 정말 좋아졌는지 정답 세트로 재는 일입니다. 예제 시스템에서는 `agent-api`가 BM25와 kNN을 섞어 상위 청크를 고르는데, 이 페이지는 그중 BM25 쪽 순위를 다룹니다.

이런 상황에서 쓰입니다.

- **정답 청크가 3위 밖으로 밀림**: "연차 이월 한도"를 물었는데 규정 청크가 7위에 있어 LLM에 넘어가지 않습니다.
- **같은 질문인데 순위가 바뀜**: 새로 고칠 때마다 1위와 2위가 뒤바뀝니다. replica마다 통계가 달라서 생기는 일일 수 있습니다.
- **오래된 공지가 위에 뜸**: 2024년 지침과 2026년 지침이 같은 단어를 써서 점수가 비슷합니다.
- **boost를 올렸더니 다른 질문이 나빠짐**: 한 사람의 불만을 고치려다 전체 품질이 떨어집니다.

## 문제점

사내 게시판 담당자가 "연차 이월 한도를 물으면 규정이 안 나온다"고 알려 왔습니다. 확인해 보니 정답인 규정 청크가 7위였고, 제목에 "연차"가 들어 있었습니다. 그래서 `title` 필드 가중치를 5배(`title^5`)로 올렸더니 그 질문은 1위가 됐습니다. 아래 그림은 같은 변경을 평가용 질문 네 개에 적용해 본 결과입니다.

<RelevanceTuningBoostGuess />

불만이 들어온 질문 1은 7위에서 1위로 올랐습니다. 대신 질문 2는 "출장 안내"라는 제목의 일반 공지가 위로 올라와 정답이 1위에서 4위로 밀렸고, 질문 3도 2위에서 6위가 됐습니다. 정답 순위의 역수를 평균한 <Term>MRR</Term>로 보면 0.494에서 0.479로 오히려 떨어졌습니다. 계산은 [평가 절](#_rank_eval로-재기)에서 따라갑니다.

이 일에는 두 가지가 빠졌습니다. 질문 1의 정답이 왜 7위였는지 점수를 열어 보지 않았고, 바꾼 뒤 다른 질문이 어떻게 됐는지 재지 않았습니다. 이 페이지는 이 두 가지를 순서대로 다룹니다. 먼저 explain으로 점수를 읽고, 그다음 손잡이를 하나씩 보고, 마지막으로 `_rank_eval`로 잽니다.

## explain으로 점수 읽기

<Term>explain API</Term>는 문서 하나의 점수가 어떤 계산으로 나왔는지 나무 모양으로 펼쳐 보여 줍니다. 검색 요청에 `"explain": true`를 붙이면 결과마다 설명이 붙고, 특정 문서 하나만 보려면 `_explain` 엔드포인트를 씁니다.

```json
GET docs/_search
{
  "explain": true,
  "size": 3,
  "query": { "match": { "body": "연차 이월" } }
}

GET docs-v1/_explain/rule-0412%233
{
  "query": { "match": { "body": "연차 이월" } }
}
```

`_explain`은 인덱스 이름이 하나여야 해서 alias `docs`가 아니라 `docs-v1`을 적었습니다. 문서 ID `rule-0412#3`의 `#`은 URL에서 `%23`으로 바꿔 적습니다. 결과에서 숫자가 달린 줄만 남기면 이렇습니다. 숫자는 설명용 값입니다.

```json
{
  "_shard": "[docs-v1][0]",
  "_id": "rule-0412#3",
  "_score": 16.617,
  "_explanation": {
    "value": 16.617, "description": "sum of:",
    "details": [
      { "value": 6.047, "description": "weight(body:연차 in 4127) [PerFieldSimilarity], result of:",
        "details": [ { "value": 6.047, "description": "score(freq=2.0), computed as boost * idf * tf from:",
          "details": [
            { "value": 2.2,    "description": "boost" },
            { "value": 4.034,  "description": "idf, computed as log(1 + (N - n + 0.5) / (n + 0.5)) from:" },
            { "value": 0.6813, "description": "tf, computed as freq / (freq + k1 * (1 - b + b * dl / avgdl)) from:" }
          ] } ] },
      { "value": 10.570, "description": "weight(body:이월 in 4127) [PerFieldSimilarity], result of:",
        "details": [ { "value": 10.570, "description": "score(freq=1.0), computed as boost * idf * tf from:",
          "details": [
            { "value": 2.2,    "description": "boost" },
            { "value": 9.299,  "description": "idf, ... from:",
              "details": [ { "value": 30,     "description": "n, number of documents containing term" },
                           { "value": 333412, "description": "N, total number of documents with field" } ] },
            { "value": 0.5166, "description": "tf, ... from:",
              "details": [ { "value": 1.0,   "description": "freq, occurrences of term within document" },
                           { "value": 1.2,   "description": "k1, term saturation parameter" },
                           { "value": 0.75,  "description": "b, length normalization parameter" },
                           { "value": 150.0, "description": "dl, length of field (approximate)" },
                           { "value": 212.4, "description": "avgdl, average length of field" } ] }
          ] } ] }
    ]
  }
}
```

길지만 뼈대는 단순합니다. 아래 그림은 이 나무를 상자로 다시 그린 것입니다.

<RelevanceTuningExplain />

맨 위 `sum of:`는 질문의 단어마다 점수를 따로 내서 더했다는 뜻입니다. nori 분석기가 "연차 이월"을 `연차`와 `이월` 두 토큰으로 나눴고, 두 토큰의 점수 6.047과 10.570을 더해 16.617이 됐습니다. 토큰 하나의 점수는 `boost × idf × tf` 세 값의 곱입니다. `이월`을 따라가 봅니다.

1. **idf 9.299**: 이 shard에서 `body` 필드가 있는 청크가 N = 333,412개이고 그중 `이월`이 든 청크가 n = 30개입니다. log(1 + (333,412 − 30 + 0.5) ÷ (30 + 0.5)) = log(10,932) ≈ 9.299입니다. 드문 단어일수록 커집니다. `연차`는 n = 5,900이라 4.034에 그칩니다.
2. **tf 0.5166**: 이 청크에 `이월`이 1번(freq) 나오고, 청크 길이(dl)가 150 토큰으로 평균(avgdl) 212.4보다 짧습니다. 1 ÷ (1 + 1.2 × (0.25 + 0.75 × 150 ÷ 212.4)) = 1 ÷ 1.9356 ≈ 0.5166입니다. 많이 나올수록, 청크가 짧을수록 커지지만 1을 넘지 않습니다.
3. **boost 2.2**: 질의에 가중치를 따로 주지 않았는데도 2.2가 나옵니다. ES가 옛 BM25 식의 (k1 + 1) = 2.2를 boost 자리에 곱해 두기 때문이고, 모든 단어에 같이 곱해지므로 순위에는 영향이 없습니다. 질의에 `boost: 2`를 주면 이 칸이 4.4가 됩니다.

곱하면 2.2 × 9.299 × 0.5166 ≈ 10.570입니다. 이 청크 점수의 3분의 2가 드문 단어 `이월` 하나에서 왔다는 것을 바로 읽을 수 있습니다. 식 전체와 k1, b의 뜻은 [고급 RAG](../../ai/rag/advanced-rag.md)의 BM25 절에 있습니다.

`dl` 설명에 붙은 `(approximate)`는 실제 토큰 수와 조금 다를 수 있다는 뜻입니다. Lucene이 필드 길이를 1바이트로 줄여 저장하기 때문에 긴 필드는 가까운 값으로 반올림됩니다. 손으로 검산할 때 끝자리가 안 맞는 이유가 대개 이것입니다.

explain을 읽을 때 보는 순서는 이렇습니다.

- **어느 토큰이 점수를 끌고 가는가**: 정답 청크가 밀렸다면 정답에는 없고 오답에 있는 토큰이 큰 idf를 받는 경우가 많습니다.
- **토큰이 예상대로 나뉘었는가**: `weight(body:연차이월 ...)`처럼 한 토큰으로 묶였거나 조사가 붙어 있으면 분석기 문제입니다. [매핑과 분석기](./mapping-analyzer.md)에서 `_analyze`로 확인합니다.
- **어느 shard에서 계산됐는가**: `_shard`가 다르면 N과 n이 다릅니다. 다음 절의 문제입니다.

## shard마다 다른 idf

idf의 N과 n은 인덱스 전체가 아니라 **그 문서가 있는 shard 하나**의 통계입니다. 기본 검색 방식인 `query_then_fetch`는 각 shard가 자기 통계로 점수를 매기고 상위 결과만 모아 합칩니다. 예제의 `docs-v1`은 primary shard가 3개라 청크 100만 개가 약 33만 3천 개씩 나뉘어 있습니다.

`이월`이 든 청크는 인덱스 전체에 60개입니다. 청크는 ID 해시로 shard에 흩어지므로 shard마다 20개 안팎이지만 정확히 20개씩은 아닙니다. shard 0에는 30개, shard 1에는 18개, shard 2에는 12개가 들어갔다고 합시다. 그러면 같은 단어인데 idf가 shard 0에서 9.299, shard 2에서 10.191입니다. shard 2에 있는 청크 B는 같은 `이월`로 약 10% 더 많은 점수를 받습니다.

| 청크 | 위치 | 길이 | shard 통계 점수 | 전체 통계 점수 |
| --- | --- | --- | --- | --- |
| A (규정, 정답) | shard 0 | 150 | 6.05 + 10.57 = **16.62** | 6.03 + 11.04 = **17.07** |
| B (공지) | shard 2 | 170 | 5.86 + 11.10 = **16.96** | 5.86 + 10.58 = **16.43** |

두 청크 모두 `연차` 2번, `이월` 1번이 나옵니다. 전체 통계로 매기면 더 짧은 A가 이기는데, shard 통계로 매기면 B가 이깁니다. 청크가 어느 shard에 들어갔는지라는 우연이 순위를 정한 셈입니다.

`search_type=dfs_query_then_fetch`를 주면 ES가 검색 전에 모든 shard에서 단어 통계를 먼저 모으고 그 전체 통계로 점수를 매깁니다.

```json
GET docs/_search?search_type=dfs_query_then_fetch
{
  "query": { "match": { "body": "연차 이월" } }
}
```

공식 문서는 이 왕복이 대개 싸지만, 필드와 단어가 많거나 fuzzy 질의처럼 통계 모으기 자체가 비싼 경우가 있다고 적습니다. 이 차이가 문제가 되는 경우는 이렇습니다.

- **데이터가 적은데 shard가 많을 때**: 개발용 인덱스에 청크 3,000개를 primary 3개로 넣으면 shard당 1,000개라 n이 0~5 사이에서 크게 흔들립니다. 개발 환경에서 튜닝한 값이 운영에서 안 맞는 흔한 이유입니다. 데이터가 적으면 shard를 1개로 두는 것이 공식 문서의 첫 권고입니다.
- **routing으로 문서를 몰아 넣었을 때**: 한 문서의 청크를 같은 shard에 모으면(`routing=doc_id`) 긴 규정 문서 하나의 단어가 한 shard에 몰려 통계가 치우칩니다.
- **인덱스 두 개를 함께 검색할 때**: 재색인 중에 `docs-v1,docs-v2`를 같이 검색하면 인덱스마다 통계가 다릅니다.

청크 100만 개처럼 데이터가 충분하고 단어가 고르게 흩어져 있으면 shard 사이 차이는 작아집니다. 위 표처럼 점수가 근소하게 붙은 경우에만 뒤집힙니다. 우선 explain으로 `_shard`와 n을 보고 차이가 실제로 순위를 바꾸는지 확인한 뒤 dfs를 켭니다.

### 새로 고칠 때마다 순위가 바뀐다면

같은 shard의 primary와 replica도 통계가 조금씩 다를 수 있습니다. 문서를 지우거나 고치면 옛 문서는 삭제 표시만 된 채 segment merge 전까지 남는데, 이 삭제 문서도 통계에 들어갑니다. merge는 복사본마다 따로 일어나므로 어느 복사본이 검색을 받았느냐에 따라 점수가 달라집니다. 점수가 같을 때 순서를 정하는 내부 문서 번호도 복사본마다 다릅니다. 공식 문서는 이 현상을 "bouncing results"라고 부르고, 사용자 ID나 세션 ID를 `preference`로 넘겨 같은 사용자의 요청이 늘 같은 복사본으로 가게 하라고 권합니다.

```json
GET docs/_search?preference=session-7f3a91
{
  "query": { "match": { "body": "연차 이월" } }
}
```

`agent-api`에서는 대화 세션 ID를 넣으면 됩니다. 평가 스크립트에서는 고정 문자열을 넣어야 두 번 잰 결과가 같습니다.

## 필드 boost와 multi_match

청크에는 `title`(문서 제목)과 `body`(청크 본문)가 있고 둘 다 nori로 분석됩니다. 두 필드를 한 번에 검색할 때 `multi_match`를 쓰고, 필드 이름 뒤에 `^숫자`를 붙여 그 필드 점수에 곱할 <Term>boost</Term>를 줍니다.

```json
GET docs/_search
{
  "query": {
    "multi_match": {
      "query": "연차 이월 한도",
      "fields": ["title^2", "body"],
      "type": "best_fields",
      "tie_breaker": 0.3
    }
  }
}
```

`type`이 점수를 합치는 방법을 정합니다.

| type | 점수 | 맞는 경우 |
| --- | --- | --- |
| <Term>best_fields</Term> (기본) | 가장 높은 필드 점수 하나. `tie_breaker`를 주면 나머지 필드 점수 × tie_breaker를 더함 | 질문이 한 필드에 몰려 있을 때. 예: 본문에 답이 다 있음 |
| `most_fields` | 맞은 필드 점수를 모두 더함 | 같은 글을 분석기만 바꿔 여러 필드로 둔 경우 |
| <Term>cross_fields</Term> | 분석기가 같은 필드들을 큰 필드 하나처럼 보고 단어마다 점수를 냄 | 단어가 여러 필드에 흩어질 때. 예: `연차`는 제목에, `이월`은 본문에 |

`tie_breaker` 기본값은 0.0이라 `best_fields`는 원래 가장 좋은 필드 하나만 셉니다. 숫자로 봅니다. 어떤 청크의 `title` 점수가 6.0, `body` 점수가 16.5라고 합시다.

- `best_fields`, tie_breaker 0: max(6.0, 16.5) = 16.5. 제목이 맞든 안 맞든 같습니다.
- tie_breaker 0.3: 16.5 + 0.3 × 6.0 = 18.3. 제목도 맞은 청크가 조금 앞섭니다.
- `title^2`에 tie_breaker 0.3: 16.5 + 0.3 × 12.0 = 20.1.
- `title^5`에 tie_breaker 0: max(30.0, 16.5) = 30.0. 이제 제목 점수 하나가 순위를 정합니다. [문제점](#문제점)의 그림에서 일어난 일입니다.

boost는 점수를 곱할 뿐이라 효과가 직선으로 오지 않습니다. 제목은 짧아서 tf가 1에 가깝고, 제목 필드는 문서 수가 적어 idf 분포도 본문과 다릅니다. 그래서 `title^5`가 "제목을 5배 중요하게" 만드는 것이 아니라, 제목 점수가 본문 점수를 넘는 순간부터 순위를 통째로 바꿉니다. boost를 올릴 때는 1.5, 2, 3처럼 작게 올리며 정답 세트로 잽니다.

`cross_fields`는 단어 통계를 필드 사이에서 섞어 쓰는데, 공식 문서는 짧은 문자열 필드에 boost 1로 쓸 때 가장 잘 맞고 점수를 해석하기 어렵다면서 `combined_fields` 질의를 더 단단한 대안으로 소개합니다. `match`, `bool` 같은 질의 자체의 문법은 [검색 쿼리](./query-dsl.md)에 있습니다.

## 최신 문서 가산: function_score와 decay

사내 규정은 해마다 새 판이 나옵니다. "연차 이월"을 물으면 2024년 지침과 2026년 지침이 같은 단어를 써서 BM25 점수가 비슷합니다. 이때 <Term>function_score</Term>로 원래 점수에 함수 값을 곱하거나 더해 순위를 조정합니다. 날짜처럼 기준점에서 멀어질수록 값이 줄어드는 함수를 <Term>decay 함수</Term>라고 하며 `gauss`, `exp`, `linear` 세 모양이 있습니다.

```json
GET docs/_search
{
  "query": {
    "function_score": {
      "query": { "match": { "body": "연차 이월" } },
      "functions": [
        { "gauss": { "updated_at": { "origin": "now", "offset": "30d", "scale": "180d", "decay": 0.5 } },
          "weight": 0.3 },
        { "weight": 0.7 }
      ],
      "score_mode": "sum",
      "boost_mode": "multiply"
    }
  }
}
```

`gauss` 함수의 값은 오늘(`origin: now`)에서 30일(`offset`) 안이면 1이고, 거기서 180일(`scale`) 더 지나면 0.5(`decay`)가 됩니다. 함수 두 개를 `score_mode: sum`으로 더하니 최종 배수는 `0.7 + 0.3 × gauss`이고, 이것을 `boost_mode: multiply`로 BM25 점수에 곱합니다.

| 수정된 지 | gauss | 배수 0.7 + 0.3 × gauss | gauss만 곱했다면 |
| --- | --- | --- | --- |
| 10일 | 1.000 | 1.000 | 1.000 |
| 120일 | 0.841 | 0.952 | 0.841 |
| 210일 | 0.500 | 0.850 | 0.500 |
| 390일 | 0.062 | 0.719 | 0.062 |
| 730일 | 0.000 | 0.700 | 0.000 |

`score_mode`와 `boost_mode`의 기본값은 둘 다 `multiply`입니다. 함수 하나만 두고 기본값으로 쓰면 오른쪽 끝 열처럼 1년 지난 청크의 점수가 16분의 1로 줄고, 2년 지난 청크는 사실상 0이 됩니다. 사내 규정은 오래돼도 유효한 경우가 많아서 이러면 정답이 사라집니다. 위처럼 바닥값(0.7)을 깔아 두면 최신 문서는 최대 1 ÷ 0.7 ≈ 1.43배 앞설 뿐이라, 내용이 훨씬 잘 맞는 옛 문서를 밀어내지 않습니다.

예를 들어 390일 된 2024년 지침(BM25 16.62)과 10일 된 2026년 지침(BM25 16.0)이 있으면 16.62 × 0.719 ≈ 11.95 대 16.0 × 1.0 = 16.0으로 새 지침이 앞섭니다. 반면 10일 된 일반 공지(BM25 11.0)는 11.0으로 옛 지침 11.95를 넘지 못합니다.

하이브리드 검색에서 두 결과를 <Term>RRF</Term>로 합치면 점수 크기는 버리고 순위만 씁니다. 그래서 decay는 BM25 목록 안의 순서를 바꾸는 만큼만 최종 결과에 반영됩니다. 점수를 직접 더하는 방식으로 합친다면 BM25 점수의 크기가 바뀐 것이 그대로 전해집니다. 합치는 방법은 [필터·하이브리드 검색](../../ai/rag/operations/filtered-hybrid-search.md)에 있습니다.

## rescore: 상위 몇 개만 다시 매기기

구문 일치(`match_phrase`)처럼 정확하지만 비싼 질의를 모든 청크에 돌리면 느립니다. <Term>rescore</Term>는 먼저 싼 질의로 shard마다 상위 몇 개를 뽑고 그 안에서만 비싼 질의 점수를 더합니다.

```json
GET docs/_search
{
  "query": { "match": { "body": "연차 이월 한도" } },
  "rescore": {
    "window_size": 50,
    "query": {
      "rescore_query": { "match_phrase": { "body": { "query": "연차 이월 한도", "slop": 2 } } },
      "query_weight": 1.0,
      "rescore_query_weight": 2.0,
      "score_mode": "total"
    }
  }
}
```

shard마다 상위 50개(`window_size`)에서만 구문 점수를 계산해 `원래 점수 × 1.0 + 구문 점수 × 2.0`으로 다시 정렬합니다. 세 단어가 붙어 나오는 청크가 앞으로 옵니다. primary 3개면 50 × 3 = 150개를 다시 매기는 셈입니다. `window_size`가 최종 `size`보다 작으면 뒤쪽은 다시 매겨지지 않으니 `size` 이상으로 둡니다. 두 가중치의 기본값은 1이고 `score_mode` 기본값은 `total`(더하기)입니다. `_score` 내림차순이 아닌 `sort`를 함께 쓰면 오류가 납니다.

cross-encoder 같은 모델로 다시 매기는 reranking도 같은 생각입니다. ES 9.x에는 retriever 형태의 rescore와 모델 기반 재정렬도 있지만, 모델을 어디서 돌릴지는 [임베딩·리랭커 서빙](../../ai/rag/operations/embedding-reranker-serving.md)에서 따로 정합니다.

## _rank_eval로 재기

`_rank_eval` API는 질문 목록, 질문마다 정답 문서와 등급, 지표를 받아 검색을 실제로 돌린 뒤 점수를 돌려줍니다. 평가용 정답 세트(golden set) 200개를 만드는 방법은 [내 데이터로 품질 재기](../../ai/rag/embedding-quality/measuring-quality.md)에 있고 여기서는 그 세트를 ES에 넣어 재는 법을 봅니다.

```json
GET docs/_rank_eval
{
  "requests": [
    {
      "id": "q001_연차이월",
      "request": { "query": { "multi_match": { "query": "연차 이월 한도", "fields": ["title^2", "body"] } } },
      "ratings": [
        { "_index": "docs-v1", "_id": "rule-0412#3", "rating": 3 },
        { "_index": "docs-v1", "_id": "rule-0412#4", "rating": 1 }
      ]
    },
    {
      "id": "q002_출장비",
      "request": { "query": { "multi_match": { "query": "출장비 정산 기한", "fields": ["title^2", "body"] } } },
      "ratings": [ { "_index": "docs-v1", "_id": "rule-0090#1", "rating": 3 } ]
    }
  ],
  "metric": { "mean_reciprocal_rank": { "k": 10, "relevant_rating_threshold": 1 } }
}
```

`rating`은 팀이 정하는 정수 등급입니다. 여기서는 0 무관, 1 일부 관련, 3 정답으로 정했습니다. 지표는 `precision`, `recall`, `mean_reciprocal_rank`, `dcg`(`"normalize": true`면 <Term>nDCG</Term>), `expected_reciprocal_rank` 중 하나를 고르고, `k` 기본값은 10, `relevant_rating_threshold` 기본값은 1입니다. 지표의 뜻과 고르는 법은 [검색 지표](../../ai/evaluation/retrieval-metrics.md)에 있습니다.

```json
{
  "rank_eval": {
    "metric_score": 0.479,
    "details": {
      "q001_연차이월": {
        "metric_score": 1.0,
        "unrated_docs": [],
        "hits": [ { "hit": { "_index": "docs-v1", "_id": "rule-0412#3", "_score": 30.1 }, "rating": 3 } ]
      },
      "q002_출장비": {
        "metric_score": 0.25,
        "unrated_docs": [ { "_index": "docs-v1", "_id": "notice-2207#1" }, { "_index": "docs-v1", "_id": "notice-1950#2" } ],
        "hits": [ "..." ]
      }
    }
  }
}
```

맨 위 `metric_score`가 전체 평균이고 `details`에 질문별 점수가 있습니다. 문제점 절의 숫자를 MRR로 따라가 봅니다. 질문 넷의 정답 순위가 바꾸기 전 7, 1, 2, 3위였으므로 (1/7 + 1 + 1/2 + 1/3) ÷ 4 = 1.976 ÷ 4 ≈ 0.494입니다. `title^5`로 바꾼 뒤 1, 4, 6, 2위가 되어 (1 + 1/4 + 1/6 + 1/2) ÷ 4 = 1.917 ÷ 4 ≈ 0.479입니다. 평균만 보면 0.015 차이라 별일 없어 보이지만, 질문별로 보면 하나가 크게 오르고 둘이 크게 떨어졌습니다. 그래서 평균과 함께 질문별 변화를 꼭 봅니다.

`unrated_docs`는 결과에 올라왔지만 등급이 없는 문서입니다. 등급이 없으면 무관(0)으로 셉니다. 설정을 바꾸면 전에 없던 청크가 상위에 올라오는데, 그 청크가 사실 정답이어도 등급이 없어 점수가 떨어진 것처럼 나옵니다. 바꾼 뒤 `unrated_docs`가 늘었다면 그 청크에 등급을 매긴 다음 다시 잽니다.

튜닝 절차는 이렇습니다.

1. 지금 설정으로 잰 값을 기준선으로 저장합니다. `preference`와 `search_type`을 고정해 두 번 재도 같은 값이 나오는지 먼저 봅니다.
2. 한 번에 하나만 바꿉니다(`title^2`, tie_breaker 0.3, decay 바닥값 등).
3. 전체 점수와 질문별 점수를 기준선과 비교합니다. 떨어진 질문은 explain으로 열어 봅니다.
4. `unrated_docs`에 등급을 매기고 다시 잽니다.
5. 좋아진 설정만 남기고 다음 손잡이로 넘어갑니다.

`_rank_eval`은 질의 DSL 검색을 재는 API라 여기서는 BM25 쪽을 재는 데 씁니다. kNN까지 섞은 하이브리드 전체의 품질은 `agent-api`가 실제로 돌리는 경로로 같은 정답 세트를 돌려 잽니다. 정답 세트의 질문을 보고 boost를 고르다 보면 그 200개에만 맞춘 설정이 되기 쉬우므로, 일부를 떼어 두고 마지막 확인에만 씁니다.

## 흔한 실수

- **질문 하나를 보고 boost를 올림**: 문제점 절처럼 한 질문이 좋아지는 동안 다른 질문이 나빠집니다. 바꿀 때마다 정답 세트 전체로 잽니다.
- **BM25 점수로 임계값을 정함**: "점수 10 이상만 LLM에 넘긴다" 같은 규칙은 맞지 않습니다. BM25 점수는 질문의 단어 수, 단어의 idf, shard 통계에 따라 크기가 달라서 질문끼리 비교할 수 없습니다. 임베딩 점수의 임계값 문제는 [유사도 점수와 임계값](../../ai/rag/embedding-quality/similarity-scores.md)에서 다룹니다.
- **작은 개발 인덱스에서 튜닝**: shard 여러 개에 데이터가 적으면 idf가 흔들려 운영과 결과가 다릅니다. 운영과 같은 데이터로, 안 되면 shard 1개짜리 인덱스로 잽니다.
- **decay를 바닥값 없이 곱함**: 오래됐지만 유효한 규정이 사라집니다. 바닥값을 두거나 `boost_mode`를 `sum`으로 씁니다.
- **필터로 걸러야 할 것을 boost로 처리**: 권한이나 카테고리처럼 "맞으면 넣고 아니면 빼는" 조건은 `filter`로 겁니다. `filter` 절은 점수에 영향을 주지 않습니다.
- **분석기를 바꾸고 예전 측정값과 비교**: 토큰이 바뀌면 idf와 tf가 모두 바뀝니다. 분석기를 바꿀 때는 [재색인](./indexing-ops.md#reindex와-alias로-무중단-교체)한 새 인덱스에서 기준선부터 다시 잽니다.

## 정리

1. 점수는 explain으로 읽음
   - 토큰마다 `boost × idf × tf`를 내서 더함. boost 2.2는 (k1 + 1)이라 순위와 무관
   - 점수를 끌고 가는 토큰, 토큰 분리, `_shard`를 확인
2. idf는 shard 단위 통계
   - 데이터가 적거나 routing을 쓰거나 인덱스 두 개를 함께 검색하면 순위가 뒤집힐 수 있음
   - `dfs_query_then_fetch`로 전체 통계 사용, `preference`로 같은 복사본 고정
3. 손잡이는 작게, 하나씩
   - 필드 boost는 점수가 역전되는 순간 순위를 통째로 바꿈. `tie_breaker`로 다른 필드를 조금 반영
   - decay는 바닥값을 두어 최신 문서 가산을 1.43배 같은 범위로 제한
   - rescore는 상위 `window_size` 안에서만 비싼 질의를 더함
4. `_rank_eval`로 잼
   - 전체 평균과 질문별 변화를 함께 보고 `unrated_docs`에 등급을 매긴 뒤 다시 잼

## 퀴즈

<Quiz items={[
  {ask: 'explain에서 단어 `이월`의 idf가 shard 0에서 9.3, shard 2에서 10.2로 나옵니다. 인덱스 전체 청크는 100만 개, primary shard는 3개입니다. 가장 맞는 설명은 무엇입니까?', opts: ['shard 2의 분석기가 다르다', 'idf가 shard마다 자기 통계(N, n)로 계산되어 `이월`이 든 청크 수가 shard마다 다르다', 'shard 2의 replica가 고장 났다'], ans: 1, why: '기본 검색 방식(query_then_fetch)은 shard마다 자기 통계로 점수를 매깁니다. `이월`이 든 청크가 shard 0에는 30개, shard 2에는 12개라면 shard 2의 idf가 더 큽니다. 순위가 실제로 뒤집힌다면 dfs_query_then_fetch로 전체 통계를 씁니다.'},
  {ask: '`gauss` decay(offset 30d, scale 180d, decay 0.5)만 하나 두고 기본값(`boost_mode: multiply`)으로 썼습니다. 390일 전에 고친 규정 청크의 BM25 점수가 16.5라면 최종 점수는 대략 얼마입니까?', opts: ['약 16.5 (오래된 것은 영향 없음)', '약 8.3 (절반)', '약 1.0 (16분의 1)'], ans: 2, why: 'offset을 뺀 거리가 360일로 scale 180일의 2배이므로 gauss 값은 0.5^(2²) = 0.0625입니다. 16.5 × 0.0625 ≈ 1.0이라 사실상 결과에서 사라집니다. 0.7 + 0.3 × gauss처럼 바닥값을 깔면 0.719배인 약 11.9가 됩니다.'},
  {ask: '`title` boost를 2에서 3으로 올린 뒤 `_rank_eval`의 MRR이 0.62에서 0.58로 떨어졌고, 질문별 `unrated_docs`가 평균 0.4개에서 2.1개로 늘었습니다. 다음에 할 일로 가장 맞는 것은 무엇입니까?', opts: ['MRR이 떨어졌으니 바로 boost 2로 되돌린다', '새로 올라온 등급 없는 청크에 등급을 매긴 뒤 다시 잰다', 'k를 10에서 3으로 줄여 다시 잰다'], ans: 1, why: '등급이 없는 문서는 무관으로 셉니다. 새로 올라온 청크 중에 정답이 섞여 있으면 실제로는 좋아졌는데 점수가 떨어진 것처럼 보일 수 있습니다. 등급을 채운 뒤 다시 재야 두 설정을 공정하게 비교할 수 있습니다.'},
]} />

<details>
<summary>더 깊이: 식, 내부 동작, 참고한 문서</summary>

**BM25 식과 explain의 관계.** explain의 `tf`는 \(\dfrac{f}{f + k_1(1 - b + b \cdot dl/avgdl)}\)로, 교과서 식의 분자에 있는 \((k_1 + 1)\)이 빠져 있습니다. 그 대신 boost 자리에 2.2가 곱해지므로 결과는 교과서 식과 같습니다. Lucene 8부터 기본 BM25는 이 상수 배수를 없앴는데(순위가 바뀌지 않으므로), ES는 점수 크기를 예전과 맞추려고 (k1 + 1)을 곱하는 BM25 구현을 씁니다. `k1`과 `b`는 매핑의 `similarity` 설정으로 필드마다 바꿀 수 있지만, 바꾸면 재색인이 필요하고 효과를 정답 세트로 재야 합니다.

**gauss decay 식.** 거리 \(x = \max(0, |v - \text{origin}| - \text{offset})\)일 때 \(\text{gauss} = \text{decay}^{(x/\text{scale})^2}\)입니다. 본문 표의 390일은 \(x = 360\), \(0.5^{(360/180)^2} = 0.5^4 = 0.0625\)입니다. `exp`는 \(\text{decay}^{x/\text{scale}}\)로 꼬리가 더 길고, `linear`는 거리 2 × scale에서 0이 됩니다.

**dfs와 kNN.** `dfs_query_then_fetch`는 BM25 같은 단어 통계를 쓰는 점수에만 영향을 줍니다. kNN 점수는 벡터 유사도라 shard 통계와 관계가 없습니다.

**`_rank_eval`의 다른 기능.** `templates`에 질의 틀을 한 번 적고 요청마다 `template_id`와 `params`로 값만 바꿔 넣을 수 있어, 질문 200개에 같은 질의를 반복해 적지 않아도 됩니다. `precision`에는 등급 없는 문서를 빼고 세는 `ignore_unlabeled`(기본 false)가 있습니다.

**확인한 버전.** 2026년 12월 기준 Elasticsearch 9.x 공식 문서로 확인했습니다. 본문의 explain 숫자, 청크 ID, 질문은 설명용 값입니다.

참고한 문서입니다.

- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-explain
- https://www.elastic.co/docs/api/doc/elasticsearch/v9/operation/operation-search
- https://www.elastic.co/docs/solutions/search/full-text/search-relevance/consistent-scoring
- https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-multi-match-query
- https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-function-score-query
- https://www.elastic.co/docs/reference/elasticsearch/rest-apis/rescore-search-results
- https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval
- https://www.elastic.co/guide/en/elasticsearch/reference/current/search-rank-eval.html
- https://lucene.apache.org/core/8_5_0/misc/org/apache/lucene/search/similarity/LegacyBM25Similarity.html

</details>
