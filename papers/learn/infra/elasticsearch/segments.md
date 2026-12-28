---
title: 저장 구조 (shard, segment)
sidebar_position: 4
sidebar_custom_props:
  short: 저장 구조
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import StorageLayers from '@site/src/components/viz/infra/es/StorageLayers';
import SegmentStores from '@site/src/components/viz/infra/es/SegmentStores';
import SegmentDocIds from '@site/src/components/viz/infra/es/SegmentDocIds';
import Term from '@site/src/components/Term';

Elasticsearch의 인덱스는 디스크에서 두 층으로 나뉩니다. 인덱스를 나눈 조각이 <Term>shard</Term>이고, shard 안에 쌓이는 파일 묶음이 <Term>segment</Term>입니다. 앞에서 본 [역색인](./inverted-index.md)도, 문서 원문도 모두 이 segment 안에 들어 있습니다. 이 페이지에서는 인덱스에서 파일까지 한 층씩 내려가면서 무엇이 어디에 저장되는지 봅니다.

이런 상황에서 쓰입니다.

- **인덱스, shard, segment가 각각 무엇인지 헷갈릴 때**
- **역색인의 `1, 3` 같은 숫자가 무엇을 가리키는지 궁금할 때**
- **`text` 필드로 정렬하려다 오류가 날 때**

## 배경

지금까지 `posts`는 표 하나처럼 그렸습니다. 게시글 네 건을 넣었고, 역색인도 하나였습니다. 실제 서버의 디스크를 열어 보면 `posts`라는 파일은 없고 이런 구조가 있습니다.

<StorageLayers />

바깥에서 안으로 한 층씩 봅니다.

## 인덱스에서 파일까지

### 인덱스: 이름으로 부르는 묶음

인덱스는 shard 여러 개를 한 이름으로 부르는 묶음입니다. 매핑과 설정이 인덱스에 붙지만 데이터 자체는 shard에 있습니다. 검색을 `posts`로 보내면 ES가 그 이름에 속한 shard를 모두 찾아 결과를 합칩니다.

### shard: 서버에 놓이는 단위

shard는 디스크의 폴더 하나입니다. 자기 문서와 역색인을 모두 갖고 있어서 혼자서도 검색이 되는 완전한 검색 엔진입니다. 정확히는 ES가 쓰는 검색 라이브러리 <Term>Lucene</Term>의 인덱스 하나입니다.

`posts`는 따로 정하지 않았으니 shard가 기본값인 하나입니다. 문서가 많아 서버 한 대에 담기 어려울 것 같으면 처음부터 shard를 여러 개로 만듭니다. 그러면 문서가 shard에 나뉘어 들어가고 서버마다 shard를 나눠 가집니다. 어느 서버에 어떻게 놓이고 복사본은 어떻게 두는지는 [클러스터 구조](./architecture.md)에서 다룹니다. 여기서는 shard 하나 안을 들여다봅니다.

### segment: 고치지 않는 파일 묶음

shard 안에서 문서는 다시 segment로 나뉩니다. 그림에서는 문서 1~3이 `_0`에, 나중에 들어온 문서 4가 `_1`에 있습니다. 파일 하나에 모두 담지 않는 이유는 역색인 파일의 모양에 있습니다. 단어를 정렬하고 문서 번호를 촘촘히 눌러 담은 파일이라, 가운데에 단어 하나를 끼워 넣으려면 뒤를 모두 밀어 다시 써야 합니다.

문서가 들어올 때마다 이렇게 할 수는 없습니다. 그래서 ES는 이미 쓴 파일을 고치지 않고, 새로 들어온 문서들만 담은 작은 segment를 하나 더 만듭니다.

운영체제에서 말하는 메모리 세그먼트와는 이름만 같습니다. 여기서 segment는 디스크에 있는 파일입니다. 메모리가 끼어드는 곳은 따로 있습니다. 막 들어온 문서는 segment가 되기 전에 잠깐 메모리에 모이는데, 이 과정은 [refresh와 merge](./refresh-merge.md)에서 봅니다.

## segment 하나에 들어 있는 것

한 층 더 내려가 segment의 파일을 봅니다. segment 안에는 역색인만 있지 않습니다. 같은 문서를 쓰임새에 맞춰 여러 모양으로 저장합니다. 아래 그림은 게시글 3번의 각 필드가 어디로 들어가는지 보여 줍니다. 알아보기 쉽게 네 건이 segment 하나에 모여 있다고 하고 그렸습니다.

<SegmentStores />

모양이 여럿인 이유는 묻는 방향이 다르기 때문입니다. 역색인은 "연차가 든 문서는?"에 빨리 답하지만 "문서 3의 조회수는?"에는 답하지 못합니다.

| 저장 모양 | 빨리 답하는 질문 | 쓰는 곳 | 들어가는 필드 |
| --- | --- | --- | --- |
| 역색인 | 이 단어가 든 문서는? | `match`, `term` | `text`, `keyword` |
| <Term>BKD tree</Term> | 값이 이 범위인 문서는? | `range` | 숫자, 날짜 |
| <Term>doc values</Term> | 이 문서의 값은? | 정렬, 집계, 스크립트 | `keyword`, 숫자, 날짜(`text`는 기본으로 없음) |
| <Term>_source</Term> | 이 문서의 원문은? | 결과 돌려주기, 부분 수정, 재색인 | 문서 전체 |

벡터 필드가 있으면 벡터 원본과 이웃 그래프도 segment마다 들어갑니다([벡터 검색 설정](../../ai/rag/operations/elasticsearch.md#벡터-검색-설정)).

### 내부 번호가 저장소를 잇는다

역색인에서 문서 번호를 얻었다면 그 번호로 원문도 조회수도 찾을 수 있어야 합니다. 지금까지는 알아보기 쉽게 `_id`를 문서 번호로 적었지만, 실제 파일에는 `_id` 대신 segment 안에서 0부터 매긴 내부 번호가 들어갑니다. `_id`는 `HR-2026-0012`처럼 길 수 있어서, 역색인에 수없이 적기에는 짧은 정수가 낫습니다.

아래 그림에서 문서를 하나 골라 보세요. 그 문서의 내부 번호가 저장소마다 어디에 적혀 있는지 표시됩니다.

<SegmentDocIds />

`_id`가 3인 글은 `_0`의 세 번째 문서라 내부 번호가 2입니다. 검색어 "절차"로 이 글을 찾는 과정은 이렇습니다.

| 저장소 | 읽는 값 | 하는 일 |
| --- | --- | --- |
| 역색인 | 절차 → 2 | 단어로 내부 번호를 얻음 |
| doc values | 2 → 120 | 조회수로 정렬할 때 읽음 |
| 원문 | 2 → `_id` 3, "연차 신청 절차" | 결과에 돌려줌 |

`_id` 4를 고르면 내부 번호가 다시 0입니다. 번호를 segment마다 새로 매기기 때문이고, 그래서 `_0`의 0번과 `_1`의 0번은 다른 글입니다. segment가 합쳐지면 번호도 새로 매겨집니다. 이렇게 바뀌는 값이라 응답에는 나오지 않고, 우리는 변하지 않는 `_id`만 씁니다.

반대로 `GET posts/_doc/3`처럼 `_id`로 찾을 때는 `_id`에서 내부 번호를 찾는 역색인을 먼저 봅니다. `_id`도 단어 하나처럼 색인되어 있습니다.

### 요청 하나가 읽는 순서

"제목에 연차가 있고 조회수가 100 이상인 글을 조회수 많은 순으로" 찾는 요청을 따라가 봅니다. 여기서도 문서를 `_id`로 부르고, 네 건이 segment 하나에 있다고 하겠습니다.

```json
GET posts/_search
{
  "query": { "bool": {
    "must":   [ { "match": { "title": "연차" } } ],
    "filter": [ { "range": { "view_count": { "gte": 100 } } } ]
  } },
  "sort": [ { "view_count": "desc" } ]
}
```

1. **역색인**에서 `연차`를 찾습니다. 문서 2, 3입니다.
2. **BKD tree**에서 100 이상을 찾습니다. 조회수는 문서 1부터 차례로 80, 210, 120, 45이므로 문서 2, 3입니다.
3. 두 목록에 모두 있는 문서는 2, 3입니다.
4. **doc values**에서 두 문서의 조회수를 읽습니다. 210과 120이니 2, 3 순서로 놓습니다.
5. 돌려줄 문서가 정해진 뒤에 **_source**에서 원문을 읽습니다.

원문은 마지막에, 보여 줄 문서 수만큼만 읽습니다. 결과를 10건 받으면 원문도 10건만 읽습니다.

`title`로 정렬하면 오류가 나는 이유도 표에 있습니다. `text` 필드에는 doc values가 없어 4단계에서 읽을 값이 없습니다. 제목순 정렬이 필요하면 같은 값을 `keyword`로 한 번 더 넣습니다([multi-field](./mapping-analyzer.md#한-필드를-두-방식으로-multi-field)).

## 폴더를 열어 보면

지금까지 본 것이 서버의 데이터 폴더에는 이런 파일로 놓여 있습니다.

```text
indices/
└─ Xk3f9.../              인덱스 posts (이름 대신 고유 번호)
   └─ 0/                  shard 0
      ├─ index/
      │   ├─ _0.tim       segment _0의 단어 목록
      │   ├─ _0.doc       단어마다 딸린 내부 번호와 나온 횟수
      │   ├─ _0.pos       단어가 나온 위치
      │   ├─ _0.dvd       doc values
      │   ├─ _0.kdd       BKD tree
      │   ├─ _0.fdt       원문(_source)과 _id
      │   ├─ _1.tim       segment _1의 단어 목록
      │   ├─ ...
      │   └─ segments_3   지금 쓰는 segment 목록
      └─ translog/        받은 작업을 적어 두는 로그
```

인덱스와 shard는 폴더이고, segment는 폴더가 아니라 `_0`, `_1`처럼 앞 이름이 같은 파일 한 벌입니다. "절차"를 찾으면 `_0.tim`에서 단어를 찾고, `_0.doc`에서 내부 번호 2를 읽고, `_0.fdt`에서 2번 원문을 읽습니다.

파일은 압축된 형식이라 열어도 사람이 읽을 수 없습니다. 작은 segment는 이 파일들을 `.cfs` 하나로 묶어 두기도 하고 파일 이름은 버전마다 조금씩 달라서, 위와 똑같이 보이지 않을 수 있습니다.

## 정리

1. 인덱스 → shard → segment → 파일
   - 인덱스는 이름으로 부르는 묶음, shard는 서버에 놓이는 폴더이자 완전한 검색 엔진 하나
   - segment는 고치지 않는 파일 한 벌. 역색인뿐 아니라 원문까지 모두 들어 있음
2. 같은 문서를 쓰임새별로 저장
   - 단어 찾기는 역색인, 범위는 BKD tree, 정렬·집계는 doc values, 원문은 `_source`
   - `text`에는 doc values가 없어 정렬·집계가 안 됨
3. 저장소끼리는 내부 번호로 이어짐
   - segment마다 0부터 매기고, 밖에서는 `_id`만 씀

다음 페이지에서는 [검색이 여러 segment를 찾아 합치는 과정](./segment-search.md)을 봅니다.

## 퀴즈

<Quiz items={[
  {ask: 'segment _0의 역색인에 "신청 → 0, 2"가 있고 segment _1의 역색인에 "신청 → 0"이 있습니다. 두 0은 같은 문서입니까?', opts: ['같은 문서다', '다른 문서다. 내부 번호는 segment마다 0부터 매긴다', '_id가 0인 문서다'], ans: 1, why: '내부 번호는 그 segment 안에서만 뜻이 있습니다. _0의 0번은 _id 1인 글이고 _1의 0번은 _id 4인 글입니다.'},
  {ask: '검색 결과를 title 필드로 정렬했더니 오류가 났습니다. view_count로는 정렬이 됩니다. 왜 그렇습니까?', opts: ['title의 역색인이 깨졌다', 'text 필드에는 정렬할 때 읽을 doc values가 없다', '한글은 정렬할 수 없다'], ans: 1, why: '정렬은 문서 번호로 값을 읽는 일이라 doc values를 씁니다. text 필드에는 doc values가 없으므로 같은 값을 keyword로 한 번 더 넣어 그 필드로 정렬합니다.'},
]} />

<details>
<summary>더 깊이: 폴더 이름 찾기, 참고한 문서</summary>

**인덱스 폴더 이름.** `posts`가 아니라 ES가 붙인 고유 번호라 `GET _cat/indices?v&h=index,uuid`로 확인합니다. 파일을 직접 고치거나 지우면 인덱스가 깨지므로 구경만 합니다.

참고한 문서 (2026년 12월 확인)

- doc_values: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/doc-values
- `_source` field: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-source-field
- Lucene 파일 형식: https://lucene.apache.org/core/10_0_0/core/org/apache/lucene/codecs/lucene100/package-summary.html

</details>
