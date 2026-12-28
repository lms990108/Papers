---
title: refresh와 merge
sidebar_position: 6
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import SegmentLife from '@site/src/components/viz/ops/SegmentLife';
import Term from '@site/src/components/Term';

[저장 구조](./segments.md)에서 본 <Term>segment</Term>는 한 번 쓰면 고치지 않는 파일입니다. 그런데 문서는 계속 들어오고 바뀌고 지워집니다. 이 페이지에서는 고치지 않는 파일로 변화를 어떻게 반영하는지 봅니다.

이런 상황에서 쓰입니다.

- **저장하고 바로 검색하는 테스트가 가끔 실패할 때**
- **문서를 많이 지웠는데 디스크 사용량이 그대로일 때**
- **필드 하나만 고치는데도 색인 부하가 클 때**

## 문제점

게시글 5번을 넣고 바로 검색해 보면 이상한 일이 생깁니다.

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

## 넣고, 고치고, 합치기

### 1~3단계: refresh가 돌아야 검색된다

들어온 문서는 먼저 메모리에 모입니다. 이때는 역색인이 아직 없어 검색되지 않습니다. 모인 문서로 새 segment를 만들어 검색에 여는 작업이 <Term>refresh</Term>이고 기본으로 1초마다 돕니다. 앞에서 5번 글이 1초쯤 뒤에 나온 까닭입니다. 번호로 읽는 `GET posts/_doc/5`는 다릅니다. ES가 아직 segment에 없는 문서의 위치를 `_id`별로 기억해 두므로 바로 찾습니다.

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

refresh가 1초마다 돌면 작은 segment가 계속 쌓입니다. 검색은 [segment마다 따로 찾으므로](./segment-search.md) 개수가 많으면 느려집니다. <Term k="segment merge">merge</Term>는 작은 segment 여러 개를 큰 것 하나로 다시 쓰는 작업이고 ES가 뒤에서 알아서 합니다. 이때 삭제 표시된 문서를 빼므로 디스크 공간이 돌아옵니다.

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

1. refresh가 돌아야 검색에 보임
   - 기본 1초. 바로 봐야 하면 `refresh=wait_for`, 번호로 읽기는 바로 됨
2. 수정은 다시 쓰기, 삭제는 표시만 하기
   - 필드 하나를 고쳐도 문서 전체를 다시 색인
3. merge가 작은 segment를 합치고 공간을 돌려줌
   - 삭제한 문서의 공간은 merge가 끝나야 돌아오고, merge 중에는 디스크를 더 씀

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

참고한 문서 (2026년 12월 확인)

- Near real-time search: https://www.elastic.co/docs/manage-data/data-store/near-real-time-search
- Force merge API: https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-indices-forcemerge

</details>
