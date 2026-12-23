---
title: 매핑과 분석기 (mapping, analyzer)
sidebar_position: 2
sidebar_custom_props:
  short: 매핑·분석기
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import MappingAnalyzerTokenMismatch from '@site/src/components/viz/infra/es/MappingAnalyzerTokenMismatch';
import MappingAnalyzerPipeline from '@site/src/components/viz/infra/es/MappingAnalyzerPipeline';
import Term from '@site/src/components/Term';

<Term k="mapping">매핑</Term>은 인덱스의 필드마다 타입과 색인 방법을 적어 둔 스키마입니다. 관계형 DB의 테이블 정의와 비슷하지만 한 번 정한 필드 타입을 바꿀 수 없다는 점이 훨씬 엄격합니다. <Term k="analyzer">분석기</Term>는 그중 글자를 담는 `text` 필드를 검색 단위인 <Term>token</Term>으로 자르는 규칙입니다. 사내 문서 검색 시스템의 `docs-v1`에서는 `title`과 `body`가 한국어 분석기를 거치고 `doc_id`, `category` 같은 필드는 자르지 않고 통째로 저장됩니다.

이런 상황에서 쓰입니다.

- **`term` 쿼리로 찾았는데 0건**: 넣은 값과 똑같은 글자로 찾았는데도 안 나옵니다.
- **"휴가"로는 나오는데 "휴가를"로는 안 나옴**: 한국어 조사가 붙은 모양 그대로 색인된 경우입니다.
- **`Limit of total fields [1000] has been exceeded`로 색인 실패**: 이벤트에 새 키가 들어올 때마다 필드가 늘어났습니다.
- **동의어를 추가했는데 검색 결과가 그대로**: 동의어를 어느 단계에 넣었는지에 따라 반영 방법이 다릅니다.
- **필드 타입을 고치려는데 `PUT _mapping`이 거절됨**: 매핑은 고칠 수 없고 다시 색인해야 합니다.

## 문제점

PoC에서 `indexer`는 매핑을 따로 만들지 않고 청크를 바로 `docs-v1`에 넣었습니다. ES는 처음 보는 필드의 타입을 값 모양을 보고 정합니다. 문자열은 `text`가 되고 기본 분석기인 standard 분석기가 붙습니다. 그 상태로 "연차휴가 기한"을 검색했더니 정작 연차휴가 사용 기한을 설명한 청크가 아래쪽으로 밀렸습니다.

<MappingAnalyzerTokenMismatch />

위 줄이 standard 분석기입니다. standard 분석기는 공백과 문장부호에서 끊기만 하고 한국어 조사를 떼지 않습니다. 본문의 "연차휴가의"는 `연차휴가의`라는 token 하나로 들어가고 질의의 "연차휴가"는 `연차휴가`가 됩니다. 글자 하나 차이로 둘은 다른 token이라 맞지 않습니다. 겹치는 token은 `기한` 하나뿐이고 "기한"이라는 말만 들어간 다른 청크들과 점수 차이가 나지 않습니다.

아래 줄은 한국어 형태소 분석기 nori입니다. "연차휴가의"를 `연차`, `휴가`, `의`로 나누고 조사 `의`를 버립니다. 질의도 같은 규칙으로 `연차`, `휴가`, `기한`이 되므로 세 token이 모두 맞습니다.

검색은 색인할 때 만든 token과 검색할 때 만든 token이 같은지 비교하는 일입니다. 어떤 필드를 자를지, 어떻게 자를지를 정하는 것이 매핑과 분석기입니다. 역색인 자체의 구조는 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md#기초-구조)를 봅니다.

## text와 keyword

문자열 필드는 두 타입 중 하나로 둡니다.

| | `text` | `keyword` |
| --- | --- | --- |
| 저장 방식 | 분석기로 잘라 token마다 역색인 | 값 전체를 token 하나로 역색인 |
| 맞는 쿼리 | `match`, `multi_match`(검색어도 같은 분석기로 자름) | `term`, `terms`, `prefix`(검색어를 그대로 비교) |
| 정렬·집계 | 기본으로 안 됨 | 됨(doc values에 열 단위로 저장) |
| 이 시스템의 예 | `title`, `body` | `doc_id`, `chunk_id`, `category` |

차이를 작은 예로 봅니다. `category` 값이 `HR/근태`인 청크가 있다고 합시다.

- `text`(standard 분석기)로 두면 소문자로 바꾸고 `/`에서 끊어 `hr`, `근태` 두 token이 됩니다. `{"term": {"category": "HR/근태"}}`는 `HR/근태`라는 token을 찾는데 그런 token이 없어 0건입니다. `{"term": {"category": "HR"}}`도 대문자라 0건입니다.
- `keyword`로 두면 `HR/근태` 하나가 token입니다. `term`으로 정확히 맞고 `category`별 청크 수 집계도 됩니다.

`text` 필드로 집계하면 `Fielddata is disabled on [category] in [docs-v1]`로 시작하는 오류가 납니다. `keyword`를 쓰라는 뜻입니다. 필터, 정렬, 집계에 쓰는 값은 `keyword`로 두고 사람이 쓴 문장만 `text`로 둡니다.

### 한 필드를 두 방식으로: multi-field

`title`은 검색할 때는 잘라서 써야 하지만 관리 화면에서 제목순으로 정렬하거나 제목이 정확히 같은 문서를 찾을 때는 통째 값이 필요합니다. 이럴 때 <Term>multi-field</Term>로 같은 값을 두 번 색인합니다.

```json
"title": {
  "type": "text",
  "analyzer": "ko_index",
  "fields": {
    "raw": { "type": "keyword", "ignore_above": 256 }
  }
}
```

`title`은 nori로 자른 `text`이고 `title.raw`는 같은 값을 `keyword`로 둔 하위 필드입니다. 문서를 보낼 때는 `title` 하나만 보내면 ES가 두 곳에 함께 넣습니다. `ignore_above: 256`은 256자를 넘는 값은 `title.raw`에 넣지 않는다는 뜻입니다. 긴 값으로 keyword 색인이 부풀지 않게 막습니다. 대신 256자를 넘는 제목은 `title.raw`로 찾을 수 없습니다.

## dynamic mapping의 함정

매핑에 없는 필드가 들어오면 ES가 타입을 추측해서 매핑에 추가합니다. 이것을 <Term>dynamic mapping</Term>이라고 합니다. 기본 규칙은 이렇습니다.

| 들어온 JSON 값 | 정해지는 타입 |
| --- | --- |
| `"연차 규정"` | `text` + 하위 필드 `.keyword`(`ignore_above: 256`) |
| `"2026-12-18T09:00:00+09:00"` | `date`(날짜 감지가 기본으로 켜져 있음) |
| `"10"` | `text` + `.keyword`(숫자 감지는 기본으로 꺼져 있음) |
| `10` | `long` |
| `1.5` | `float` |
| `{"a": ...}` | `object`, 안쪽 키마다 다시 추측 |

PoC에서는 편하지만 운영에서는 세 가지 문제를 일으킵니다.

**첫째, 숫자를 문자열로 보내면 문자열로 굳습니다.** EAI가 `version`을 `"9"`, `"10"`처럼 따옴표로 보낸다고 합시다. 첫 문서에서 `version`이 `text` + `keyword`로 정해지면 이후 값은 모두 문자열로 비교됩니다. "버전 9 이상"을 `range`로 찾으면 글자 순서로 비교해 `"10"`이 `"9"`보다 앞에 오므로 버전 10 문서가 빠집니다. 정렬도 1, 10, 2, 9 순서가 됩니다.

**둘째, 처음 들어온 값이 타입을 정하고 다른 모양은 거절됩니다.** 첫 이벤트의 `updated_at`이 `"2026-12-18T09:00:00+09:00"`이라 `date`가 되었는데, 다른 경로에서 `"2026.12.18 09:00"`이 오면 날짜로 읽지 못해 `mapper_parsing_exception`으로 그 문서 전체가 거절됩니다. `indexer`는 이 이벤트를 `docs.ingest.dlq`로 보내게 됩니다([컨슈머와 컨슈머 그룹](../kafka/consumer.md)).

**셋째, 필드가 끝없이 늘어납니다(<Term>mapping explosion</Term>).** 이벤트에 결재선 정보가 `"attrs": {"approver_1001": "...", "approver_1002": "..."}`처럼 사람 ID를 키로 해서 들어온다고 합시다. 키 하나가 `text`와 `.keyword` 두 필드가 됩니다. 결재자가 500명이면 1,000개가 늘어나 인덱스의 필드 상한 `index.mapping.total_fields.limit`(기본 1,000)에 걸리고 그 뒤로 새 키가 든 문서는 `Limit of total fields [1000] has been exceeded`로 거절됩니다. 필드 정의는 클러스터 상태에 들어가므로 필드가 늘수록 마스터가 모든 노드에 보내는 상태도 커집니다([클러스터 구조](./architecture.md#마스터-선출과-클러스터-상태)).

세 문제를 막는 방법은 같습니다. 매핑을 미리 쓰고 모르는 필드를 받지 않는 것입니다. `dynamic` 값으로 정합니다.

| `dynamic` | 모르는 필드가 오면 |
| --- | --- |
| `true`(기본) | 추측해서 매핑에 추가 |
| `runtime` | 색인하지 않고 runtime field로 추가(검색할 때 `_source`에서 읽음) |
| `false` | 무시. `_source`에는 남지만 검색되지 않음 |
| `strict` | 문서 전체를 거절(`strict_dynamic_mapping_exception`) |

이 시스템은 최상위를 `strict`로 두어 이벤트 형식이 바뀌면 바로 알 수 있게 했습니다. 키가 자유로운 `attrs`가 꼭 필요하다면 `"type": "flattened"`로 두어 객체 전체를 필드 하나로 셉니다. 검색할 필요가 없으면 `"enabled": false`로 두어 `_source`에만 남깁니다.

`docs-v1`의 매핑 전체입니다. 분석기 `ko_index`와 `ko_search`는 뒤의 절에서 만듭니다. `version`은 이벤트의 버전 번호를 숫자로 담는 필드입니다.

```json
"mappings": {
  "dynamic": "strict",
  "properties": {
    "doc_id":     { "type": "keyword" },
    "chunk_id":   { "type": "keyword" },
    "category":   { "type": "keyword" },
    "version":    { "type": "long" },
    "title":      { "type": "text", "analyzer": "ko_index", "search_analyzer": "ko_search",
                    "fields": { "raw": { "type": "keyword", "ignore_above": 256 } } },
    "body":       { "type": "text", "analyzer": "ko_index", "search_analyzer": "ko_search" },
    "updated_at": { "type": "date" },
    "embedding":  { "type": "dense_vector", "dims": 1024, "similarity": "cosine" }
  }
}
```

`indexer`는 이 매핑에 맞춰 `version`을 정수로 바꿔 보냅니다. EAI가 문자열로 보내도 ES의 `long` 필드는 `"10"`을 숫자 10으로 받아 줍니다(coerce, 기본 켜짐). 다만 `"10a"`처럼 숫자가 아닌 값은 거절됩니다.

## 분석 과정 따라가기

분석기는 세 단계를 차례로 거칩니다.

1. **<Term>char filter</Term>**: 자르기 전에 글자를 고칩니다. HTML 태그 제거(`html_strip`), 특정 문자 치환(`mapping`) 등. 0개 이상.
2. **<Term k="ES tokenizer">tokenizer</Term>**: 글자를 token으로 자릅니다. 정확히 1개. token마다 위치(position)와 원문 속 글자 위치(offset)를 붙입니다.
3. **<Term>token filter</Term>**: 자른 token을 고치거나 버리거나 더합니다. 소문자화, 품사 제거, 동의어 추가 등. 0개 이상, 적은 순서대로.

`body`에 `<p>연차휴가의 사용 기한</p>`이 들어왔을 때 `ko_index` 분석기가 하는 일을 그림으로 따라갑니다.

<MappingAnalyzerPipeline />

1. `html_strip`이 `<p>`와 `</p>`를 지웁니다. 남은 글자는 `연차휴가의 사용 기한`입니다.
2. `nori_tokenizer`가 형태소 사전을 보고 `연차`, `휴가`, `의`, `사용`, `기한`으로 자릅니다. 위치는 0, 1, 2, 3, 4입니다. "연차휴가"처럼 붙여 쓴 말도 사전에 있는 단어 단위로 나눕니다.
3. `nori_part_of_speech`가 품사가 조사인 `의`를 버립니다. 버린 자리의 위치 번호는 비어 있게 남습니다(`사용`은 그대로 3).
4. `lowercase`는 한글에는 영향이 없고 영문 약어(`HR` → `hr`)를 맞춥니다.

최종 token은 `연차`(0), `휴가`(1), `사용`(3), `기한`(4)입니다. 위치 번호는 "연차 휴가"처럼 붙은 말을 찾는 구문 검색에 쓰입니다.

단계마다 무슨 일이 일어나는지는 `_analyze`로 직접 봅니다. 사전과 버전에 따라 자르는 결과가 달라질 수 있으니 문서에 적힌 결과보다 이 명령의 결과를 믿습니다.

```json
GET docs-v1/_analyze
{
  "analyzer": "ko_index",
  "text": "<p>연차휴가의 사용 기한</p>",
  "explain": true,
  "attributes": ["leftPOS"]
}
```

`explain: true`를 주면 응답의 `detail` 아래에 `charfilters`, `tokenizer`, `tokenfilters`가 단계별로 나옵니다. `tokenizer` 단계의 token마다 `leftPOS`에 품사가 붙어 있어서 어떤 token이 왜 버려졌는지 알 수 있습니다. 필드에 걸린 분석기 그대로 보려면 `"analyzer"` 대신 `"field": "body"`를 줍니다. 이미 색인된 청크 하나에 실제로 어떤 token이 들어갔는지는 `GET docs-v1/_termvectors/<청크 ID>?fields=body`로 봅니다.

## 한국어 분석기 nori

<Term>nori</Term>는 Lucene에 들어 있는 한국어 형태소 분석기이고 Elasticsearch에서는 `analysis-nori` 플러그인으로 씁니다. 모든 노드에 설치하고 재시작해야 합니다.

```bash
bin/elasticsearch-plugin install analysis-nori
```

쿠버네티스에서는 플러그인을 넣은 이미지를 따로 빌드하거나 ECK의 init container로 설치합니다([쿠버네티스에서 운영하기](./eck.md)). 공식 문서는 클러스터의 모든 노드에 설치하라고 합니다. shard가 어느 노드로 옮겨 가든 같은 분석기를 쓸 수 있어야 하기 때문입니다.

미리 만들어진 `nori` 분석기는 `nori_tokenizer` + `nori_part_of_speech` + `nori_readingform`(한자를 한글 읽기로) + `lowercase`입니다. 보통은 이를 바탕으로 설정을 바꾼 custom 분석기를 만듭니다. 손대는 곳은 세 군데입니다.

### 복합어 처리: decompound_mode

사전에 복합어로 올라 있는 단어를 어떻게 내보낼지 정합니다. 공식 문서의 예 "가곡역"으로 봅니다.

| 값 | "가곡역"의 결과 | 특징 |
| --- | --- | --- |
| `none` | `가곡역` | 나누지 않음. "가곡"으로는 안 나옴 |
| `discard`(기본) | `가곡`, `역` | 나누고 원형은 버림 |
| `mixed` | `가곡역`, `가곡`, `역` | 둘 다 냄. 통째 일치에 점수를 더 줄 수 있지만 token이 늘어남 |

사내 문서 검색은 부분 단어로도 찾혀야 하므로 기본값 `discard`로 시작합니다. 통째 일치를 따로 우대하고 싶으면 `mixed`를 고려하는데, 원형 token이 두 자리에 걸쳐 놓여서 구문 검색이 예상과 다르게 동작할 수 있으니 `_analyze`로 확인하고 씁니다.

### 사용자 사전

nori는 mecab-ko-dic 사전을 씁니다. 사전에 없는 사내 용어는 엉뚱하게 쪼개질 수 있습니다. 결재 시스템 이름이 "온결재"(설명용 이름)라면 사전에 없으니 `온`과 `결재`로 나뉘거나 다른 모양이 될 수도 있습니다. 사용자 사전에 넣으면 명사 하나로 다룹니다.

```json
"tokenizer": {
  "ko_tokenizer": {
    "type": "nori_tokenizer",
    "decompound_mode": "discard",
    "user_dictionary_rules": [ "온결재", "비급여", "세종시 세종 시" ]
  }
}
```

한 줄에 단어 하나이고 `세종시 세종 시`처럼 뒤에 나눌 모양을 적으면 복합어로 등록됩니다. 규칙이 많으면 `user_dictionary: userdict_ko.txt`로 파일을 노드의 config 폴더에 둡니다. 파일 방식은 모든 노드에 같은 파일이 있어야 합니다.

사용자 사전은 tokenizer 설정이라 색인할 때 쓰입니다. 사전을 고치면 이미 색인된 청크는 옛 사전으로 잘린 token을 그대로 갖고 있습니다. 고친 사전을 반영하려면 인덱스를 닫고(`POST docs-v1/_close`) 설정을 바꾼 뒤 다시 열고 기존 청크는 다시 색인해야 합니다. 그래서 사전은 처음 인덱스를 만들 때 최대한 채워 두고 바꿀 때는 뒤에서 볼 재색인과 함께 합니다.

### 품사 필터: nori_part_of_speech

nori는 token마다 품사를 붙이고 `nori_part_of_speech`는 정해 둔 품사(`stoptags`)의 token을 버립니다. 기본 목록에는 조사(J로 시작), 어미(E로 시작), 감탄사(IC), 부사(MAG, MAJ), 관형사(MM), 기호, 접두사(XPN), 접미사(XSN, XSV, XSA) 등이 들어 있습니다. 앞의 예에서 `의`가 사라진 것이 이 필터 때문입니다.

기본 목록에 접두사(XPN)가 들어 있다는 점을 조심합니다. 공식 문서의 예로 "비급여"는 `비`가 접두사로 잘려 버려지고 `급여`만 남습니다. 그러면 "비급여 항목"을 찾는 질문에 "급여" 청크가 섞여 나옵니다. 규정 문서에는 이렇게 접두사 하나로 뜻이 갈리는 말이 섞여 있을 수 있습니다. 막는 방법은 두 가지입니다.

- `user_dictionary_rules`에 `비급여`를 넣어 명사 하나로 만듭니다(위 예). 특정 단어만 지킬 때 씁니다.
- `stoptags`를 직접 적어 `XPN`을 뺍니다. 모든 접두사가 남아 잡음이 조금 늘어납니다.

```json
"filter": {
  "ko_pos": {
    "type": "nori_part_of_speech",
    "stoptags": [ "EP", "EF", "EC", "ETN", "ETM",
                  "JKS", "JKC", "JKG", "JKO", "JKB", "JKV", "JKQ", "JX", "JC",
                  "IC", "MAG", "MAJ", "MM", "SP", "SSC", "SSO", "SC", "SE",
                  "XSA", "XSN", "XSV", "UNA", "NA", "VSV" ]
  }
}
```

`stoptags`를 적으면 기본 목록 대신 이 목록만 씁니다. 위 목록은 Lucene의 기본 목록에서 `XPN`만 뺀 것입니다. 조사와 어미는 `J`, `E` 한 글자가 아니라 `JKS`, `EC` 같은 세부 품사 이름으로 적어야 합니다. 한 글자 이름은 품사 목록에 없어 설정 오류가 납니다. 또 공식 문서 페이지에 기본값 예시로 적힌 목록에는 조사와 어미가 빠져 있어서 그 목록을 그대로 복사해 넣으면 `의`, `를` 같은 조사가 token으로 남습니다. 목록을 바꾼 뒤에는 `_analyze`로 조사가 빠지는지 꼭 확인합니다.

## 동의어

"연차"로 물었는데 규정에는 "연가"로 적혀 있으면 BM25로는 찾지 못합니다. 이런 말을 동의어로 묶습니다. 동의어는 색인할 때 넣을 수도 있고 검색할 때 넣을 수도 있는데, 공식 문서는 대부분 검색할 때 넣으라고 권합니다.

- **색인할 때**: 동의어를 바꾸면 기존 청크를 모두 다시 색인해야 합니다. token이 늘어 인덱스도 커집니다.
- **검색할 때**: 질의만 넓히므로 동의어를 바꾸면 다음 검색부터 바로 반영됩니다. 그래서 `ko_index`와 `ko_search`를 나누고 동의어 필터는 `ko_search`에만 둡니다.

동의어 목록은 synonyms API로 클러스터에 저장해 두고 이름으로 가리킵니다. 파일 방식은 모든 노드에 같은 파일을 두고 바꿀 때마다 분석기를 다시 읽혀야 해서 번거롭습니다.

```json
PUT _synonyms/docs-synonyms
{
  "synonyms_set": [
    { "id": "leave",  "synonyms": "연차, 연가" },
    { "id": "remote", "synonyms": "재택, 원격근무" }
  ]
}
```

이 목록을 쓰는 검색 분석기입니다. 인덱스를 만들기 전에 동의어 목록이 먼저 있어야 합니다. 없는 목록을 가리키면 인덱스가 제대로 열리지 않을 수 있습니다.

```json
"analysis": {
  "filter": {
    "ko_synonyms": { "type": "synonym_graph", "synonyms_set": "docs-synonyms", "updateable": true }
  },
  "analyzer": {
    "ko_index":  { "type": "custom", "char_filter": ["html_strip"],
                   "tokenizer": "ko_tokenizer", "filter": ["ko_pos", "lowercase"] },
    "ko_search": { "type": "custom",
                   "tokenizer": "ko_tokenizer", "filter": ["ko_pos", "lowercase", "ko_synonyms"] }
  }
}
```

"연차 이월"을 검색하면 `ko_search`가 `연차` token과 같은 자리에 `연가`를 덧붙입니다. 질의는 "(연차 또는 연가) 그리고 이월"처럼 동작합니다. 규칙을 고칠 때는 규칙 하나만 바꿉니다. 저장하면 그 목록을 쓰는 분석기가 자동으로 다시 읽힙니다.

```json
PUT _synonyms/docs-synonyms/leave
{ "synonyms": "연차, 연가, 연차휴가" }
```

세 가지를 알아 둡니다.

- **`synonym_graph`는 검색 분석기에만 씁니다.** 여러 token짜리 동의어("원격근무" = "원격 근무"처럼 잘리는 말)를 그래프로 처리하는데, 이 그래프를 색인에 저장할 수는 없습니다. 색인할 때 동의어를 넣어야 한다면 `synonym` 필터를 씁니다.
- **동의어 규칙도 앞 단계를 거쳐 잘립니다.** 규칙의 "연차휴가"는 `ko_tokenizer`와 `ko_pos`를 거쳐 `연차 휴가` 두 token이 됩니다. 앞의 필터가 규칙 속 단어를 버리면 그 규칙이 깨지거나 오류가 날 수 있으니, 규칙을 넣은 뒤 `_analyze`로 `ko_search`의 결과를 확인합니다.
- **임베딩 검색은 동의어가 필요 없을 때가 많습니다.** "연차"와 "연가"는 벡터 공간에서 이미 가깝습니다. 동의어는 BM25 쪽에서 놓치는 말을 메우는 용도입니다. 하이브리드 검색에서 두 쪽이 어떻게 합쳐지는지는 [검색 쿼리](./query-dsl.md)에서 봅니다.

## 매핑은 바꿀 수 없다: 재색인

이미 있는 필드의 타입이나 색인용 분석기는 바꿀 수 없습니다. 이미 색인된 청크의 token과 doc values가 옛 규칙으로 만들어져 불변인 segment 안에 들어 있기 때문입니다. 규칙만 바꾸면 옛 청크와 새 청크가 서로 다른 token을 갖게 되어 같은 검색어로 일부만 찾힙니다. ES는 이런 상태를 만들지 않으려고 변경 자체를 거절합니다.

```text
PUT docs-v1/_mapping
{ "properties": { "category": { "type": "text" } } }

→ illegal_argument_exception: mapper [category] cannot be changed from type [keyword] to [text]
```

바꿀 수 있는 것과 없는 것을 나눠 보면 이렇습니다.

| 바꾸려는 것 | 가능 여부 | 방법 |
| --- | --- | --- |
| 새 필드 추가 | 가능 | `PUT docs-v1/_mapping`. 기존 청크에는 값이 없음 |
| 기존 필드에 multi-field 추가 | 가능 | 기존 청크는 비어 있으니 `_update_by_query`로 다시 채움 |
| `ignore_above` 같은 일부 설정 | 가능 | `PUT _mapping` |
| `search_analyzer` 교체 | 가능 | `PUT _mapping`(타입과 `analyzer`를 같이 적음) |
| 검색용 동의어 | 가능 | synonyms API |
| 필드 타입 | 불가 | 새 인덱스 + 재색인 |
| 색인용 분석기, 사용자 사전 | 기존 청크에 반영 불가 | 새 인덱스 + 재색인 |
| primary shard 수 | 불가 | 새 인덱스 + 재색인(또는 split) |

새 인덱스로 옮기려면 앱이 인덱스 이름 대신 alias를 써야 합니다. `agent-api`는 처음부터 `docs-v1`이 아니라 alias `docs`로 검색하고 있으니 alias만 옮기면 됩니다.

```text
1. PUT docs-v2 { 새 settings, 새 mappings }
2. POST _reindex?wait_for_completion=false
   { "source": { "index": "docs-v1" }, "dest": { "index": "docs-v2" } }
3. 건수와 검색 품질 확인
4. POST _aliases                       # 두 동작이 한 번에 적용됨
   { "actions": [
       { "remove": { "index": "docs-v1", "alias": "docs" } },
       { "add":    { "index": "docs-v2", "alias": "docs" } } ] }
```

`_reindex`는 `docs-v1`의 `_source`를 읽어 `docs-v2`의 새 분석기로 다시 색인합니다. 그동안 `indexer`가 `docs-v1`에 쓴 변경을 어떻게 따라잡을지, Kafka offset을 되감아 다시 소비할지는 [색인 운영](./indexing-ops.md)에서 다룹니다. 재색인 전체의 단계와 품질 게이트는 [색인 파이프라인](../../ai/rag/operations/ingestion-pipeline.md#재색인)에 있습니다. 벡터 필드가 있는 인덱스를 재색인할 때 `_source`의 벡터가 어떻게 되는지는 [Elasticsearch와 OpenSearch](../../ai/rag/operations/elasticsearch.md#디스크가-커지는-이유)를 봅니다.

## 흔한 실수

- **매핑 없이 첫 문서를 넣습니다.** 첫 값의 모양이 타입을 정합니다. 인덱스를 만들 때 매핑을 함께 넣거나 index template로 미리 정해 둡니다.
- **`category`를 `text`로 둡니다.** `term` 필터가 안 맞고 집계가 안 됩니다. 필터·집계용 값은 `keyword`입니다.
- **`text` 필드에 `term` 쿼리를 씁니다.** 검색어는 자르지 않고 색인 쪽만 잘려 있어 어긋납니다. `text`에는 `match`를 씁니다.
- **색인 분석기와 검색 분석기의 tokenizer를 다르게 둡니다.** 동의어처럼 검색 쪽에만 더하는 것 말고는 둘이 같은 방식으로 잘라야 맞습니다.
- **사용자 사전을 고치고 기존 청크를 다시 색인하지 않습니다.** 새 청크와 옛 청크가 다른 token을 갖습니다.
- **`ko_pos` 기본 목록을 그대로 쓰다 "비급여"류를 놓칩니다.** 규정 문서의 핵심 용어는 `_analyze`로 한 번씩 확인합니다.

확인할 때 쓰는 명령입니다.

```text
GET docs-v1/_mapping                         # 전체 매핑
GET docs-v1/_mapping/field/title             # 필드 하나의 매핑
GET docs-v1/_settings?filter_path=**.analysis
GET docs-v1/_analyze { "field": "body", "text": "연차휴가의 사용 기한" }
GET docs-v1/_termvectors/<청크 ID>?fields=body   # 실제로 색인된 token
GET _synonyms/docs-synonyms
```

## 정리

1. 매핑은 필드마다 타입과 색인 방법. 한 번 정한 타입은 못 바꿈
2. `text`는 분석기로 잘라 `match`로 찾고 `keyword`는 통째로 두어 `term`·정렬·집계에 씀
   - 둘 다 필요하면 multi-field(`title`과 `title.raw`)
3. dynamic mapping은 첫 값으로 타입을 추측
   - 숫자 문자열은 문자열로 굳고 다른 날짜 모양은 거절되고 자유로운 키는 필드 폭발(기본 상한 1,000)
   - 운영 인덱스는 `dynamic: strict`와 명시 매핑
4. 분석기 = char filter → tokenizer → token filter. `_analyze`의 `explain`으로 단계별 확인
5. nori: `decompound_mode`(기본 `discard`), 사용자 사전, `nori_part_of_speech`(조사·어미 제거, 접두사 XPN 주의)
6. 동의어는 검색 분석기에 `synonym_graph` + synonyms API. 고치면 바로 반영
7. 타입·색인 분석기·사전을 바꾸려면 새 인덱스로 재색인하고 alias를 옮김

## 퀴즈

<Quiz items={[
  {ask: 'category가 dynamic mapping으로 text + category.keyword가 된 상태입니다. 값이 "HR/근태"인 청크를 {"term": {"category": "HR/근태"}}로 찾으면 몇 건이 나옵니까?', opts: ['맞는 청크가 모두 나온다', '0건. text 필드에는 hr, 근태로 잘린 token만 있다', '오류가 난다'], ans: 1, why: 'term은 검색어를 자르지 않고 그대로 찾습니다. text 필드에는 standard 분석기가 소문자로 바꾸고 /에서 잘라 만든 hr, 근태만 들어 있어 "HR/근태" token이 없습니다. category.keyword로 찾거나 처음부터 keyword로 매핑합니다.'},
  {ask: '검색 분석기의 동의어 목록에 "재택, 원격근무"를 synonyms API로 추가했습니다. 이미 색인된 청크 100만 개에 반영하려면 무엇이 필요합니까?', opts: ['전체 재색인', '아무것도 필요 없다. 검색할 때 질의가 넓어지므로 다음 검색부터 반영된다', '인덱스를 닫았다가 연다'], ans: 1, why: '검색 시점 동의어는 질의 쪽 token만 늘립니다. 색인된 청크는 그대로이고 synonyms API로 저장하면 그 목록을 쓰는 검색 분석기가 자동으로 다시 읽힙니다. 색인 시점 동의어였다면 재색인이 필요합니다.'},
  {ask: 'EAI 이벤트의 attrs 객체에 결재자 ID가 키로 들어옵니다. dynamic: true인 인덱스에 결재자 600명의 키가 들어오면 attrs 아래에만 필드가 몇 개 생기고 어떤 일이 생깁니까? (다른 필드는 없다고 가정)', opts: ['600개. 상한 안이다', '1,200개(text와 .keyword). 상한 1,000을 넘는 순간부터 새 키가 든 문서가 거절된다', '1개. 객체는 필드 하나로 센다'], ans: 1, why: '문자열 키 하나가 text와 하위 필드 .keyword 두 개가 됩니다. 500명째에서 1,000개에 도달하고 그 뒤 새 키가 든 문서는 Limit of total fields 오류로 거절됩니다. attrs를 flattened로 두거나 enabled: false로 두면 막을 수 있습니다.'},
]} />

## 영상으로 보기

- [[처음부터 시작하는 elastic] 2-4 데이터 색인과 텍스트 분석](https://www.youtube.com/watch?v=H5P4LLwgv4I): 한국 Elastic 사용자 그룹, 약 18분
- [[처음부터 시작하는 elastic] 2-5 노리 (nori) 한글 형태소 분석기](https://www.youtube.com/watch?v=haAih_Ek5jg): 한국 Elastic 사용자 그룹, 약 15분

<details>
<summary>더 깊이: nori 기본 품사 목록, 필드 수 세는 법, 분석기 설정 바꾸기, 참고한 문서</summary>

**nori 기본 품사 목록.** 문서 페이지의 `stoptags` 기본값 예시에는 IC, MAG, MAJ, MM, SP, SSC, SSO, SC, SE, XPN, XSA, XSN, XSV, UNA, NA, VSV가 적혀 있습니다. 실제 기본값은 Lucene의 `KoreanPartOfSpeechStopFilter.DEFAULT_STOP_TAGS`이고 여기에는 위 목록에 더해 어미(EP, EF, EC, ETN, ETM)와 조사(JKS, JKC, JKG, JKO, JKB, JKV, JKQ, JX, JC)가 세부 품사로 들어 있습니다. ES의 `nori_part_of_speech`는 `stoptags`를 주지 않으면 이 Lucene 기본값을 씁니다. 조사가 기본으로 빠지는 것은 이 때문입니다. 품사 이름은 Lucene `POS.Tag`의 이름과 정확히 같아야 하고(대소문자는 무시), 없는 이름을 적으면 분석기를 만들 때 오류가 납니다.

**필드 수 세는 법.** `index.mapping.total_fields.limit`은 object 필드, multi-field 하위 필드, field alias, runtime field까지 셉니다. 앞의 `docs-v1` 매핑은 8개 필드에 `title.raw`가 더해져 9개입니다. 상한을 올릴 수는 있지만 공식 문서는 성능과 메모리 문제를 경고합니다. `index.mapping.total_fields.ignore_dynamic_beyond_limit`를 `true`로 두면 상한을 넘는 새 필드를 거절하지 않고 무시한 채 `_ignored`에 이름을 남깁니다(logsdb 인덱스 모드에서는 기본 `true`, 그 밖에서는 `false`). 그 밖의 상한은 object 깊이 `index.mapping.depth.limit` 기본 20, `nested` 매핑 수 `index.mapping.nested_fields.limit` 기본 100입니다.

**분석기 설정 바꾸기.** 인덱스의 `analysis` 설정(새 분석기 정의, tokenizer 설정 변경)은 열린 인덱스에서는 바꿀 수 없고 `_close` → `PUT _settings` → `_open` 순서로 바꿉니다. 닫혀 있는 동안 그 인덱스는 검색도 색인도 안 되므로 운영 인덱스에서는 쓰기 어렵습니다. 바꾼 뒤에도 기존 청크는 옛 token 그대로입니다. 검색 분석기에 넣은 `updateable: true` 필터는 예외로, 열린 상태에서 다시 읽힙니다(synonyms API는 자동, 파일 방식은 `POST docs-v1/_reload_search_analyzers`).

**index template.** 재색인할 때마다 같은 settings와 mappings를 다시 적지 않으려면 `PUT _index_template/docs`에 `index_patterns: ["docs-v*"]`로 넣어 둡니다. `docs-v2`를 만들면 자동으로 적용됩니다. 템플릿 관리는 [ILM과 스냅샷](./lifecycle-snapshot.md)에서도 다룹니다.

참고한 문서 (2026년 12월 확인, Elasticsearch 9.6 기준)

- Dynamic field mapping: https://www.elastic.co/docs/manage-data/data-store/mapping/dynamic-field-mapping
- `dynamic` parameter: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/dynamic
- Mapping limit settings: https://www.elastic.co/docs/reference/elasticsearch/index-settings/mapping-limit
- Update mappings examples: https://www.elastic.co/docs/manage-data/data-store/mapping/update-mappings-examples
- `search_analyzer`: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/search-analyzer
- nori_tokenizer: https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori-tokenizer
- nori_part_of_speech: https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori-speech
- nori analyzer: https://www.elastic.co/docs/reference/elasticsearch/plugins/analysis-nori-analyzer
- Lucene KoreanPartOfSpeechStopFilter 소스: https://github.com/apache/lucene/blob/main/lucene/analysis/nori/src/java/org/apache/lucene/analysis/ko/KoreanPartOfSpeechStopFilter.java
- Search with synonyms: https://www.elastic.co/docs/solutions/search/full-text/search-with-synonyms
- Synonym graph token filter: https://www.elastic.co/docs/reference/text-analysis/analysis-synonym-graph-tokenfilter

</details>
