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
import SegmentLife from '@site/src/components/viz/ops/SegmentLife';
import Term from '@site/src/components/Term';

Elasticsearch의 인덱스는 디스크에서 두 층으로 나뉩니다. 인덱스를 나눈 조각이 <Term>shard</Term>이고, shard 안에 쌓이는 파일 묶음이 <Term>segment</Term>입니다. 앞에서 본 [역색인](./inverted-index.md)은 이 segment 안에 들어 있습니다. 이 페이지에서는 인덱스에서 파일까지 한 층씩 내려가 본 다음, 문서를 넣고 고칠 때 이 구조가 어떻게 바뀌는지 봅니다.

이런 상황에서 쓰입니다.

- **저장하고 바로 검색하는 테스트가 가끔 실패할 때**
- **문서를 많이 지웠는데 디스크 사용량이 그대로일 때**
- **필드 하나만 고치는데도 색인 부하가 클 때**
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

운영체제에서 말하는 메모리 세그먼트와는 이름만 같습니다. 여기서 segment는 디스크에 있는 파일입니다. 메모리가 끼어드는 곳은 따로 있습니다. 막 들어온 문서는 segment가 되기 전에 잠깐 메모리에 모이는데, 이 과정은 [뒤에서](#넣고-고치고-합치기) 봅니다.

### 검색은 segment마다 한다

역색인이 segment마다 따로 있으니 "신청"을 찾으면 두 곳을 모두 봅니다.

```text
segment _0   신청 → 1, 3
segment _1   신청 → 4
합친 결과    신청 → 1, 3, 4
```

[역색인](./inverted-index.md) 페이지의 `신청 → 1, 3, 4`는 이렇게 합친 결과입니다. shard가 여러 개면 shard마다 이 일을 하고 그 결과를 한 번 더 합칩니다. segment가 많을수록 볼 곳이 늘어 검색이 느려집니다.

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

### 요청 하나가 읽는 순서

"제목에 연차가 있고 조회수가 100 이상인 글을 조회수 많은 순으로" 찾는 요청을 따라가 봅니다.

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

## 넣고, 고치고, 합치기

여기까지가 멈춰 있는 모습입니다. 문서가 계속 들어오면 이 구조도 움직입니다. 게시글 5번을 넣고 바로 검색해 보면 이상한 일이 생깁니다.

```text
PUT posts/_doc/5   {"title": "경조 휴가 규정", ...}    → "result": "created"
GET posts/_search  title에서 "경조" 찾기               → 0건
GET posts/_doc/5                                       → 문서가 나옴
(1초쯤 뒤)
GET posts/_search  title에서 "경조" 찾기               → 1건
```

넣는 데 성공했고 번호로도 읽히는데 검색에만 안 나옵니다. 문서가 사라진 것이 아니라, 5번이 든 segment가 아직 만들어지지 않은 것입니다. 아래 그림에서 segment가 생기고 합쳐지는 과정을 따라가 봅니다.

그림의 칸 하나가 문서 하나입니다. 단계를 넘기면서 맨 아래 디스크 합계를 함께 보세요. HNSW 표시는 벡터 필드가 있을 때만 생기는 그래프이니 지금은 넘어가도 됩니다.

<SegmentLife />

### 1~3단계: refresh가 돌아야 검색된다

들어온 문서는 먼저 메모리에 모입니다. 이때는 역색인이 아직 없어 검색되지 않습니다. 모인 문서로 새 segment를 만들어 검색에 여는 작업이 <Term>refresh</Term>이고 기본으로 1초마다 돕니다. 앞에서 5번 글이 1초쯤 뒤에 나온 까닭입니다. 번호로 읽는 `GET posts/_doc/5`는 역색인을 거치지 않으므로 바로 됩니다.

저장 직후 검색 결과가 꼭 필요하면 색인 요청에 `refresh=wait_for`를 붙입니다. 다음 refresh가 끝난 뒤에 응답이 옵니다.

```json
PUT posts/_doc/5?refresh=wait_for
{ "title": "경조 휴가 규정", "category": "HR", "view_count": 0 }
```

테스트나 관리 화면에는 알맞지만 대량으로 넣는 요청에는 붙이지 않습니다. refresh 간격을 조정하는 방법은 [색인 운영](./indexing-ops.md#refresh와-대량-적재)에 있습니다.

메모리에 있는 동안 서버가 꺼져도 문서는 사라지지 않습니다. 받은 작업을 따로 적어 두는 로그(translog)가 있기 때문이고, 자세한 흐름은 [클러스터 구조의 쓰기 경로](./architecture.md#쓰기-경로)에서 봅니다.

### 4단계: 고치면 새로 쓰고, 옛것에는 표시만 한다

segment는 고칠 수 없으니 문서를 수정하면 옛 문서에 삭제 표시를 붙이고 새 문서를 새 segment에 씁니다. 그림에서 문서 3개를 고쳤더니 합계가 14개에서 17개로 늘었습니다. 검색할 때는 표시된 문서를 빼고 보여 줍니다.

조회수 하나만 바꾸는 `_update`도 마찬가지입니다. `_source`에서 원문을 읽어 값을 고친 뒤 **문서 전체**를 다시 색인합니다. 본문이 길거나 벡터가 있으면 숫자 하나 때문에 그것까지 다시 넣습니다. 조회수처럼 자주 바뀌는 값을 매번 보내지 않고 모아서 반영하거나 DB에 두는 이유입니다.

삭제도 표시만 합니다. 그래서 문서를 지운 직후에는 디스크가 줄지 않습니다.

### 5~6단계: merge가 공간을 돌려준다

refresh가 1초마다 돌면 작은 segment가 계속 쌓입니다. 검색은 segment를 모두 찾아야 하니 개수가 많으면 느려집니다. <Term k="segment merge">merge</Term>는 작은 segment 여러 개를 큰 것 하나로 다시 쓰는 작업이고 ES가 뒤에서 알아서 합니다. 이때 삭제 표시된 문서를 빼므로 디스크 공간이 돌아옵니다.

합치는 동안에는 옛것과 새것이 함께 있어 디스크를 잠깐 더 씁니다. 그림에서도 merge 중에 31개로 가장 커졌다가 끝나고 14개가 됩니다. 디스크를 빠듯하게 채우면 안 되는 이유입니다.

지금 segment가 몇 개이고 삭제 표시된 문서가 얼마나 남았는지는 이렇게 봅니다.

```text
GET _cat/segments/posts?v&h=segment,docs.count,docs.deleted,size
GET _cat/indices/posts?v&h=index,docs.count,docs.deleted,store.size
```

## 흔한 실수

- **넣고 나서 `sleep(1)`을 둡니다.** refresh가 늦으면 여전히 실패합니다. `refresh=wait_for`를 씁니다.
- **문서를 넣을 때마다 `refresh=true`를 붙입니다.** 문서 하나짜리 segment가 쏟아져 merge가 바빠집니다.
- **디스크가 찼다고 문서를 지웁니다.** 표시만 붙어 바로 줄지 않습니다. 오래된 인덱스를 통째로 지우면 바로 비워집니다.
- **쓰기가 계속되는 인덱스에 `_forcemerge`를 돌립니다.** 아주 큰 segment가 생기면 그 뒤에 쌓이는 삭제 표시가 잘 정리되지 않습니다. 더 쓰지 않는 인덱스에만 씁니다.

## 정리

1. 인덱스 → shard → segment → 파일
   - 인덱스는 이름으로 부르는 묶음, shard는 서버에 놓이는 폴더이자 완전한 검색 엔진 하나
   - segment는 고치지 않는 파일 묶음. 새 문서는 새 segment로 들어가고 검색은 모든 segment를 찾아 합침
2. 같은 문서를 쓰임새별로 저장
   - 단어 찾기는 역색인, 범위는 BKD tree, 정렬·집계는 doc values, 원문은 `_source`
   - `text`에는 doc values가 없어 정렬·집계가 안 됨
3. refresh가 돌아야 검색에 보임
   - 기본 1초. 바로 봐야 하면 `refresh=wait_for`, 번호로 읽기는 바로 됨
4. 수정은 다시 쓰기, 삭제는 표시만 하기
   - 필드 하나를 고쳐도 문서 전체를 다시 색인
   - 공간은 merge가 끝나야 돌아오고, merge 중에는 디스크를 더 씀

## 퀴즈

<Quiz items={[
  {ask: '게시글 100만 건 중 30만 건을 조건으로 지웠습니다. 검색에서는 사라졌는데 디스크 사용량은 그대로입니다. 왜 그렇습니까?', opts: ['삭제가 실패했다', '삭제 표시만 붙었고 merge가 돌아야 공간이 돌아온다', 'DB의 원본이 남아 있어서다'], ans: 1, why: 'segment는 고칠 수 없어 삭제도 표시만 붙입니다. 검색은 표시된 문서를 빼고 보여 주므로 결과에서는 바로 사라집니다. 실제 공간은 merge가 표시된 문서를 빼고 새 segment를 다 쓴 뒤에 돌아옵니다.'},
  {ask: '글을 열 때마다 앱이 _update로 view_count를 1씩 올립니다. 본문은 그대로인데 색인 부하가 큽니다. 원인은 무엇입니까?', opts: ['doc values는 숫자 필드에 없어서', '필드 하나만 바꿔도 문서 전체를 다시 색인하기 때문', 'refresh가 멈춰서'], ans: 1, why: '_update는 _source를 읽어 고친 문서 전체를 새 segment에 다시 씁니다. 본문 분석과 벡터 색인도 다시 합니다. 조회수를 몇 분 단위로 모아 반영하거나 DB에서 읽어 보여 주면 부하가 줄어듭니다.'},
]} />

<details>
<summary>더 깊이: refresh가 쉬는 경우, 디스크 확정, merge를 정하는 기준, 참고한 문서</summary>

**30초 동안 검색이 없으면 refresh가 쉽니다.** `index.refresh_interval`을 직접 정하지 않은 인덱스는 최근 30초 안에 검색 요청이 있어야 1초마다 refresh합니다. 쉬던 인덱스는 다음 검색이 올 때 refresh합니다.

**refresh는 디스크 확정이 아닙니다.** 새 segment는 먼저 운영체제의 파일 캐시에 쓰이고 그 상태로 검색됩니다. 디스크에 확실히 남기는 작업은 flush라고 따로 부릅니다.

**번호로 읽기가 바로 되는 이유.** 아직 segment에 없는 문서도 메모리와 translog의 위치를 기억해 두었다가 찾아 줍니다. 여러 문서를 한 번에 읽는 `_mget`도 같습니다.

**어떤 segment를 합칠지.** 크기가 비슷한 것끼리 모아 합치고, 기본 설정에서는 5GB쯤을 넘는 segment를 만들지 않습니다. `_forcemerge`로 이보다 큰 segment를 만들면 자동 merge 대상에서 한동안 빠져 삭제 표시가 쌓입니다.

**디스크의 실제 경로.** 서버의 데이터 폴더 아래 `indices/<인덱스 고유 번호>/<shard 번호>/`가 shard 하나의 폴더이고, 그 안의 `index/`에 segment 파일이, `translog/`에 로그가 있습니다. 폴더 이름은 `posts`가 아니라 ES가 붙인 고유 번호라 `GET _cat/indices?v&h=index,uuid`로 확인합니다. 작은 segment는 역색인과 doc values 같은 파일을 하나로 묶어 저장하기도 합니다. 파일을 직접 고치거나 지우면 인덱스가 깨지므로 구경만 합니다.

**점수에 쓰는 통계는 shard 단위입니다.** [BM25](./bm25.md)의 전체 글 수와 단어가 든 글 수는 segment마다 따로 쓰지 않고 shard 안의 segment를 모두 합쳐 셉니다.

참고한 문서 (2026년 12월 확인)

- Near real-time search: https://www.elastic.co/docs/manage-data/data-store/near-real-time-search
- doc_values: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/doc-values
- `_source` field: https://www.elastic.co/docs/reference/elasticsearch/mapping-reference/mapping-source-field
- Force merge API: https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-forcemerge

</details>
