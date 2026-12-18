---
title: 입력 다듬기 (input preprocessing)
sidebar_position: 4
sidebar_custom_props:
  short: 입력 다듬기
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import InputQualityNoiseShare from '@site/src/components/viz/rag/embedding/InputQualityNoiseShare';
import InputQualityContextualPipeline from '@site/src/components/viz/rag/embedding/InputQualityContextualPipeline';
import Term from '@site/src/components/Term';

<Term>임베딩</Term> 모델은 받은 글을 그대로 벡터 하나로 요약합니다. 모델을 바꾸지 않아도 무엇을 넣느냐에 따라 검색 품질이 크게 달라집니다. 입력 다듬기는 청크와 질문을 임베딩 모델에 넣기 전에 잡음을 걷어 내고, 빠진 맥락을 붙이고, 모델의 규칙에 맞추는 일입니다.

사내 문서 검색 예제에서는 `indexer`가 Kafka 토픽 `docs.ingest`에서 문서 변경 이벤트를 읽어 청크로 나누고 임베딩합니다. 이벤트의 `body`는 사내 게시판과 규정 시스템에서 온 HTML이라 사람이 화면으로 볼 때와 모델이 읽을 때가 아주 다릅니다. 이런 상황에서 이 페이지의 내용이 쓰입니다.

- **잡음이 섞인 청크**: HTML 태그, 붙여 넣은 이미지의 base64 문자열, 모든 글에 붙는 머리말·꼬리말이 청크의 절반을 차지합니다.
- **맥락이 빠진 청크**: "15일입니다", "제2항에 따른다"처럼 앞뒤가 잘려 무엇의 이야기인지 모르는 청크가 검색되지 않습니다.
- **뒤가 잘리는 청크**: 모델의 최대 입력 길이를 넘은 부분이 에러 없이 버려집니다.
- **짧거나 대화에 기댄 질문**: "그럼 병가는?"처럼 앞 대화가 없으면 뜻이 안 서는 질문이 들어옵니다.

모든 방법은 [내 데이터로 품질 재기](./measuring-quality.md)의 평가 세트로 적용 전후를 비교하면서 하나씩 넣습니다. 이 페이지도 그 순서를 따라갑니다.

## 문제점

`indexer`의 첫 버전은 이벤트 `body`를 그대로 500 <Term>token</Term>씩 잘라 임베딩했습니다. 게시판 글 하나를 열어 보면 첫 청크가 아래 그림 위쪽처럼 생겼습니다. 숫자는 설명용 값입니다.

<InputQualityNoiseShare />

그림 위쪽 청크 500 token 중 글쓴이가 쓴 본문은 150 token뿐입니다. 나머지는 모든 공지에 똑같이 붙는 머리말 "[사내 공지] 본 문서는 대외비이며…"(40), `<div class="...">` 같은 태그와 속성(110), 본문에 붙여 넣은 캡처 이미지의 base64 문자열(170), 담당 부서 연락처 꼬리말(30)입니다.

이 청크의 벡터는 본문보다 잡음 쪽을 더 많이 담습니다. 문제가 세 갈래로 나타납니다.

- **본문의 뜻이 묽어집니다.** 임베딩은 입력 전체를 벡터 하나로 요약하므로 본문 150 token의 내용이 나머지 350 token에 섞여 흐려집니다.
- **청크끼리 비슷해집니다.** 같은 머리말과 꼬리말이 수만 개 청크에 똑같이 들어가면 내용이 다른 청크끼리도 벡터가 가까워집니다. "대외비 문서 취급"을 물으면 머리말 때문에 공지 수만 개가 비슷한 점수로 올라옵니다.
- **본문이 밀려납니다.** 쓸모없는 token이 청크 길이를 차지해서 같은 본문이 더 많은 청크로 쪼개지고, 모델 최대 입력을 넘으면 본문 뒷부분이 잘립니다.

그림 아래쪽은 잡음을 걷어 내고 문서 제목 경로를 앞에 붙인 청크입니다. 같은 500 token에 본문 480 token이 들어갑니다. 이런 다듬기는 모델을 바꾸는 것보다 싸고 재색인 한 번으로 끝납니다.

## 바꾸기 전에 측정 틀부터

입력 다듬기는 한 번에 여러 개를 넣으면 무엇이 효과였는지 알 수 없습니다. 방법 하나마다 이렇게 합니다.

1. 지금 설정으로 만든 인덱스에서 평가 세트 200문항의 recall@10과 MRR을 기준점으로 기록합니다([검색 지표](../../evaluation/retrieval-metrics.md)).
2. 다듬기 하나를 적용한 실험 인덱스 `docs-exp-<이름>`을 만듭니다. 청크 100만 개를 모두 다시 만들 필요는 없고 평가 세트 정답이 들어 있는 문서와 무작위 문서 1~2만 건으로 작은 인덱스를 만들어도 비교에는 충분합니다.
3. 같은 질문으로 재고 전체 평균과 함께 **질문별로 나빠진 문항**을 봅니다.

평균만 보면 놓치는 것이 있습니다. 설명용 숫자로 따라가 봅니다. recall@10이 0.78에서 0.83으로 올랐다면 200문항 중 정답을 찾은 문항이 156개에서 166개로 늘었다는 뜻입니다. 그런데 질문별로 보면 새로 찾은 문항이 14개, 새로 놓친 문항이 4개일 수 있습니다. 놓친 4개가 모두 "오류 코드 E-4031" 같은 코드 검색이라면 잡음 제거 규칙이 코드까지 지웠다는 신호입니다.

```python
def compare(base: dict[str, bool], exp: dict[str, bool]):
    gained = [q for q in base if not base[q] and exp[q]]
    lost = [q for q in base if base[q] and not exp[q]]
    print(f"찾은 문항 {sum(base.values())} → {sum(exp.values())}, +{len(gained)} / -{len(lost)}")
    for q in lost:
        print("새로 놓침:", q)
```

평가 세트를 만드는 법과 표본 수가 적을 때의 해석은 [내 데이터로 품질 재기](./measuring-quality.md)에 있습니다.

## 잡음 걷어 내기

| 잡음 | 생기는 곳 | 처리 |
| --- | --- | --- |
| HTML·XML 태그와 속성 | 게시판 편집기, 규정 시스템의 XML | 태그를 벗기되 제목·목록·표 구조는 글로 남김 |
| `<script>`, `<style>`, 주석 | 편집기가 넣은 코드 | 내용째 삭제 |
| base64 이미지 | 본문에 붙여 넣은 캡처(`data:image/png;base64,...`) | 삭제. `alt` 글이나 첨부 파일명이 있으면 남김 |
| 반복 머리말·꼬리말 | 모든 공지에 붙는 안내문, 연락처 | 같은 줄이 문서 대부분에 나오면 삭제 |
| 표 | `<table>` | 행마다 "열 이름: 값" 문장으로 바꿈 |
| 공백·특수문자 반복 | 줄바꿈 깨짐, `■■■`, `-----` | 하나로 줄이거나 삭제 |

### 원문은 그대로 두고 임베딩 입력만 다듬는다

다듬기는 `ingest-api`가 아니라 `indexer`에서 합니다. 수신 API는 받은 이벤트를 그대로 Kafka에 쓰고 `indexer`가 청크를 만들 때 임베딩할 글만 따로 다듬습니다. ES에는 화면에 보여 줄 원문 `body`와 임베딩에 쓴 글을 따로 남겨 둡니다. 다듬기 규칙은 실험하면서 자주 바뀌는데, 원문이 남아 있으면 Kafka나 ES에서 다시 읽어 새 규칙으로 재색인할 수 있습니다.

```python
import re
from bs4 import BeautifulSoup

BASE64_IMG = re.compile(r"data:image/[a-z]+;base64,[A-Za-z0-9+/=]+")

def html_to_text(html: str) -> str:
    html = BASE64_IMG.sub("", html)
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style"]):
        tag.decompose()
    for img in soup.find_all("img"):
        img.replace_with(f"[이미지: {img.get('alt', '')}]" if img.get("alt") else "")
    for level in range(1, 4):
        for h in soup.find_all(f"h{level}"):
            h.replace_with(f"\n{'#' * level} {h.get_text(strip=True)}\n")
    for table in soup.find_all("table"):
        table.replace_with(table_to_sentences(table))
    text = soup.get_text("\n")
    return re.sub(r"\n{3,}", "\n\n", text).strip()
```

제목은 뒤에서 청크마다 제목 경로를 붙일 때 쓰려고 마크다운 `#`으로 남겨 둡니다.

### 반복 머리말·꼬리말 찾기

어떤 줄이 머리말인지 사람이 목록을 만들면 금방 낡습니다. 줄 단위로 몇 개 문서에 나오는지 세면 됩니다. 문서 20만 건 중 18만 건에 같은 줄이 있다면 내용이 아니라 양식입니다.

```python
from collections import Counter

line_df = Counter()
for doc in sample_docs:                     # 카테고리별로 1만 건쯤 뽑아 셈
    line_df.update(set(l.strip() for l in doc.splitlines() if l.strip()))

boilerplate = {l for l, n in line_df.items() if n / len(sample_docs) > 0.3}
```

기준 30%는 시작값입니다. 카테고리마다 양식이 다르니 카테고리별로 세고 지우기 전에 목록을 사람이 한 번 훑어봅니다. "연차휴가는 입사 1년 후 15일" 같은 문장이 여러 규정에 되풀이된다면 그것은 지우면 안 되는 내용입니다.

### 표는 행 문장으로

표를 `get_text()`로 벗기면 칸이 줄바꿈으로 흩어져 "대리 15일 입사 1년 이상 과장 20일"처럼 어느 값이 어느 열인지 알 수 없게 됩니다. 행마다 머리글을 붙여 문장으로 만들면 한 행이 그 자체로 뜻을 가집니다.

```text
원래 표            | 직급 | 연차 일수 | 비고          |
                   | 대리 | 15일      | 입사 1년 이상 |
행 문장            직급: 대리, 연차 일수: 15일, 비고: 입사 1년 이상
```

행이 많은 표는 행 몇 개씩 청크로 묶고 청크마다 표 제목을 붙입니다.

### 지우지 말아야 할 것

규정 번호(`제23조`), 오류 코드(`E-4031`), 제품명, 숫자는 특수문자가 섞여 있어도 남깁니다. 정규식으로 "특수문자 제거"를 한 번에 하면 이런 값이 함께 깨집니다. 임베딩이 원래 약한 부분이라 BM25가 받쳐 줘야 하는 값인데, 입력에서 지워지면 BM25도 못 찾습니다([임베딩 검색이 놓치는 것](./retrieval-failures.md)).

## 청크에 제목 붙이기

청크는 문서를 자른 조각이라 앞뒤 맥락이 빠집니다. 취업규칙의 한 청크가 이렇다고 합시다.

```text
② 제1항에도 불구하고 1년간 80퍼센트 미만 출근한 근로자에게는 1개월 개근 시 1일을 부여한다.
③ 휴가는 근로자가 청구한 시기에 주어야 한다.
```

"신입사원 연차 며칠이야?"라는 질문과 이 청크 사이에는 "연차"라는 말이 없습니다. 이 조항이 연차휴가 조항이라는 사실은 문서 제목과 절 제목에만 있습니다. 청크 앞에 문서 제목과 상위 절 제목을 붙이면 맥락이 돌아옵니다.

```text
문서: 취업규칙 > 제5장 휴가 > 제23조 연차휴가
② 제1항에도 불구하고 1년간 80퍼센트 미만 출근한 근로자에게는 ...
```

제목 경로는 이벤트의 `title`과 앞 절에서 남겨 둔 `#` 제목으로 만듭니다. 청크를 자를 때 지금 어느 제목 아래에 있는지를 따라가며 붙이면 됩니다. [청킹](../chunking.md)에서 경계를 제목 기준으로 잡으라고 한 것과 같은 정보입니다.

비용도 계산해 둡니다. 제목 경로가 평균 30 token이면 청크 100만 개에 3,000만 token이 늘어납니다. 청크가 500 token이면 6%입니다. 모델 최대 입력이 512인 모델이라면 본문을 470 token 안으로 줄여야 합니다(뒤의 [최대 입력 길이](#최대-입력-길이를-넘으면-뒤가-사라진다)).

BM25 쪽은 ES에 `title` 필드가 따로 있으니 거기에 넣으면 되고, 임베딩 쪽은 필드를 나눌 수 없어 글 안에 넣어야 합니다. ES 문서에는 원문 청크와 임베딩 입력을 따로 저장해 화면에는 원문을, 디버깅에는 임베딩 입력을 볼 수 있게 합니다.

## 문서 맥락 문장 붙이기: contextual retrieval

제목 경로로도 부족한 경우가 있습니다. "전년도 대비 3% 늘었다"는 청크는 어느 부서의 어느 해 이야기인지 제목만으로는 알 수 없습니다. Anthropic이 2024년 9월에 공개한 <Term>contextual retrieval</Term>은 청크마다 LLM에게 문서 전체와 그 청크를 주고, 이 청크가 문서 안에서 무슨 이야기인지 짧은 맥락 문장을 쓰게 한 뒤 그 문장을 청크 앞에 붙여 임베딩과 BM25 색인을 합니다. 아래 그림이 그 흐름입니다.

<InputQualityContextualPipeline />

그림 맨 위의 문서 하나(청크 5개)가 들어오면 LLM 호출이 청크마다 한 번, 모두 5번 일어납니다. 호출마다 문서 전체를 읽히는데, 문서 부분은 5번 모두 같으니 <Term>prompt caching</Term>으로 두 번째부터는 캐시에서 읽습니다. 출력은 청크마다 50~100 token(그림에서는 평균 75)의 맥락 문장이고, 이것을 청크 앞에 붙여 맨 아래의 임베딩 모델과 BM25 색인(ES의 `body`)으로 보냅니다.

Anthropic 글에 나온 수치는 이렇습니다. 자체 데이터셋에서 상위 20개 안에 정답이 없는 비율(top-20 실패율)을 쟀습니다.

| 설정 | top-20 실패율 | 줄어든 비율 |
| --- | --- | --- |
| 기존 임베딩 | 5.7% | - |
| 맥락 문장 + 임베딩 | 3.7% | 35% |
| 맥락 문장 + 임베딩 + BM25 | 2.9% | 49% |
| 위에 리랭크 추가 | 1.9% | 67% |

이 수치는 그 글의 데이터셋과 모델(맥락 생성에 Claude 3 Haiku)에서 나온 것이라 사내 문서에서도 같으리라는 보장은 없습니다. 효과가 있는지는 내 평가 세트로 잽니다.

### 우리 규모에서의 비용

모든 숫자는 예제 규모(문서 20만 건, 청크 100만 개, 청크당 500 token, 문서당 평균 청크 5개)로 계산합니다.

```text
문서 평균 길이     5 청크 × 500 = 2,500 token
호출 한 번 입력    문서 2,500 + 청크 500 + 지시문 50 = 3,050 token
최초 색인 입력     100만 호출 × 3,050 ≈ 30.5억 token
  그중 캐시 대상   문서 부분 2,500 × 100만 = 25억 token (문서마다 첫 호출만 캐시에 쓰고 나머지 4번은 캐시에서 읽음)
최초 색인 출력     100만 × 75 token = 7,500만 token
매일 증분          변경 이벤트 5만 건 × 청크 5개 = 25만 호출
```

입력의 80% 이상이 같은 문서를 되풀이해 읽는 부분이라 prompt caching이 비용을 크게 줄입니다. Anthropic 글은 caching을 쓰면 문서 100만 token당 1.02달러(당시 가격, 청크 800 token·문서 8,000 token 가정)로 추정했습니다. 가격은 모델과 시점마다 다르니 쓰는 LLM의 현재 단가로 다시 계산합니다.

### 맥락 문장 prompt

원문 prompt는 문서 전체를 `<document>` 태그에, 청크를 `<chunk>` 태그에 넣고 "이 청크를 문서 전체 안에서 찾을 수 있도록 짧은 맥락을 써라, 맥락만 답하라"고 요청합니다. 사내 문서용으로 한국어로 옮기면 이렇습니다.

```text
<document>
{문서 전체}
</document>
아래는 위 문서의 일부입니다.
<chunk>
{청크}
</chunk>
이 청크가 문서 안에서 무엇에 관한 부분인지 검색에 도움이 되도록 한두 문장으로 쓰세요.
문서에 있는 내용만 쓰고, 맥락 문장만 답하세요.
```

결과는 이렇게 붙습니다.

```text
[맥락] 2026년 인사팀 연간 보고서 중 채용 현황 절이며, 2025년 대비 신규 채용 인원 변화를 다룬다.
전년도 대비 3% 늘었다. ...
```

운영할 때 몇 가지를 정해 둡니다.

- **맥락 문장을 따로 저장합니다.** ES에 `context` 필드를 두면 검색이 이상할 때 LLM이 무엇을 썼는지 볼 수 있습니다. LLM이 문서에 없는 말을 지어 넣으면 그 말 때문에 엉뚱한 질문에 걸립니다.
- **문서가 바뀌면 그 문서의 맥락을 모두 다시 만듭니다.** 청크 하나만 고쳐져도 다른 청크의 맥락 문장이 틀릴 수 있습니다. `version`이 바뀐 문서의 청크 전체를 다시 처리합니다.
- **문서가 LLM context보다 길면** 문서 전체 대신 청크가 속한 장(章)이나 앞뒤 몇 청크를 넣습니다.
- **제목 붙이기를 먼저 해 봅니다.** 제목 경로는 LLM 호출 없이 공짜로 만들어집니다. 제목 붙이기로 얻은 개선 위에 맥락 문장이 얼마나 더하는지를 재서 비용을 정당화합니다.

## 질의와 문서의 접두어·지시문

모델에 따라 질의와 문서에 서로 다른 접두어나 지시문을 붙여야 합니다. multilingual-e5-large는 `query: `와 `passage: `, Qwen3-Embedding은 질의에만 한 문장 지시문, BGE-M3는 아무것도 붙이지 않습니다. 모델별 규칙과 빠뜨렸을 때의 증상은 [임베딩·리랭커 서빙](../operations/embedding-reranker-serving.md)의 접두어 절에 정리했습니다.

입력 다듬기 관점에서는 지시문을 내 업무에 맞게 바꿀 수 있다는 점이 중요합니다. Qwen3-Embedding 모델 카드는 질의 쪽 형식을 `Instruct: {과제 설명}\nQuery:{질의}`로 두고, 과제와 상황에 맞게 지시문을 직접 쓰라고 권하며 다국어 환경에서도 지시문은 영어로 쓰라고 안내합니다. 질의 쪽에 지시문을 쓰지 않으면 검색 성능이 1~5% 정도 떨어질 수 있다고도 적습니다.

```python
task = "Given an employee's question, retrieve internal company regulation passages that answer it"

def query_input(q: str) -> str:
    return f"Instruct: {task}\nQuery:{q}"
```

지시문은 질의 쪽에만 붙으니 바꿔도 문서를 다시 임베딩할 필요가 없습니다. 기본 지시문과 사내용 지시문 두세 개를 평가 세트로 비교하는 데 비용이 거의 들지 않습니다. 반대로 문서 쪽 접두어가 있는 모델(e5의 `passage: `)에서 그 접두어를 바꾸면 전체 재색인입니다.

## 최대 입력 길이를 넘으면 뒤가 사라진다

모델마다 한 번에 읽는 token 수에 상한이 있고, 넘은 부분은 대개 조용히 잘립니다.

| 모델·도구 | 최대 입력 | 넘으면 |
| --- | --- | --- |
| multilingual-e5-large | 512 | 모델 카드: 긴 글은 512 token으로 잘림 |
| BGE-M3 | 8,192 | 서빙 도구에 설정한 길이에서 잘림 |
| Qwen3-Embedding | 32K | 서빙 도구에 설정한 길이에서 잘림 |
| OpenAI `text-embedding-3-small` | 8,192 | API 레퍼런스: 입력이 모델 최대 token을 넘으면 안 됨. 보내기 전에 직접 자름 |
| sentence-transformers | 모델의 `max_seq_length` | 앞쪽 `max_seq_length` token만 남기고 잘림 |
| TEI | 모델 최대 길이 | `--auto-truncate`(기본 true)면 에러 없이 잘림 |

잘림은 에러도 경고도 없어서 검색이 안 되는 이유를 찾기 어렵습니다. 흔한 원인은 청커와 임베딩 모델이 token을 다르게 센다는 점입니다. 설명용 숫자로 보면, 청커가 tiktoken으로 500 token을 세어 잘랐는데 e5의 tokenizer로 세면 640 token일 수 있습니다. 여기에 `passage: `와 제목 경로 30 token까지 붙으면 670 token이고, 512를 넘는 158 token, 곧 청크 뒷부분의 4분의 1이 임베딩에 반영되지 않습니다. 그 부분에 답이 있는 질문은 이 청크를 찾지 못합니다. 한국어는 tokenizer마다 token 수 차이가 특히 큽니다([한국어 임베딩](./korean-embedding.md)).

```python
from transformers import AutoTokenizer

tok = AutoTokenizer.from_pretrained("intfloat/multilingual-e5-large")
MAX = 512

def check(text: str) -> int:
    n = len(tok(text)["input_ids"])          # 특수 token 포함
    if n > MAX:
        metrics.truncated_chunks.inc()       # 잘린 청크 수를 지표로 남김
    return n
```

- 청크 길이는 **임베딩 모델의 tokenizer**로 셉니다. 접두어와 제목 경로까지 붙인 최종 입력 기준입니다.
- 색인 때 잘린 청크 수를 지표로 남깁니다. 0이 아니면 청크 크기를 줄이거나 잘린 청크만 둘로 나눕니다.
- 모델 카드에 적힌 최대 길이는 상한일 뿐입니다. sentence-transformers 문서도 짧은 글로 학습한 모델은 긴 글의 표현이 좋지 않을 수 있다고 경고합니다. 긴 입력이 실제로 좋은지는 청크 크기를 바꿔 가며 잽니다.

## 질의 쪽 다듬기

문서만 다듬고 질문은 사용자가 친 그대로 넣으면 질문 쪽 잡음이 남습니다. 질문은 짧고, 대화에 기대고, 문서와 말투가 다릅니다.

### 질의 재작성

<Term>query rewriting</Term>은 검색 전에 LLM에게 질문을 검색하기 좋은 문장으로 다시 쓰게 하는 것입니다.

```text
대화      사용자: 연차는 며칠이야?
          에이전트: 입사 1년 후 15일입니다.
          사용자: 그럼 병가는?
그대로    "그럼 병가는?"
재작성    "병가 일수와 병가 신청 절차"
```

"그럼 병가는?"을 그대로 임베딩하면 '병가'라는 말 하나에 의존합니다. 재작성하면 앞 대화에서 빠진 "며칠"이라는 뜻이 돌아옵니다. 대화형 에이전트에서는 효과가 큰 편이지만 검색할 때마다 LLM 호출이 하나 늘어 수백 ms가 더해집니다. 앞 대화가 있는 질문에만 재작성을 돌리는 식으로 범위를 좁히기도 합니다. 개념은 [고급 RAG](../advanced-rag.md)에 있습니다.

### HyDE

<Term>HyDE</Term>(Gao 외, 2022)는 LLM에게 질문에 답하는 가상의 문서를 먼저 쓰게 하고, 질문 대신 그 문서를 임베딩해 검색합니다. 질문은 짧은 물음이고 청크는 서술문이라 둘의 말투 차이를 메우는 방법입니다.

```text
질문         "신입 연차 며칠?"
가상 문서    "입사 첫해에는 1개월 개근 시 1일의 연차가 발생하며, 1년간 80% 이상 출근하면 15일의 연차휴가가 주어진다."
```

가상 문서에는 틀린 내용이 섞일 수 있습니다. 논문은 임베딩이 세부를 걸러 내고 비슷한 실제 문서를 찾는 데 쓰인다고 설명합니다. 다만 사내 규정은 LLM이 모르는 회사만의 내용이라 가상 문서가 일반 법률 지식 쪽으로 치우칠 수 있습니다. 예를 들어 회사가 연차를 더 주는 규정이 있으면 가상 문서는 법정 기준 문장을 쓰고 검색도 법정 기준을 설명한 다른 문서 쪽으로 끌려갈 수 있습니다. 쓸지 말지는 평가 세트로 정합니다.

### 질의를 다듬을 때 주의할 것

- 질문 쪽 다듬기는 문서를 다시 임베딩하지 않아서 실험이 쌉니다. 같은 인덱스로 여러 방식을 비교합니다.
- LLM이 바꾼 질문을 로그에 원래 질문과 함께 남깁니다. 검색이 틀렸을 때 재작성이 문제인지 검색이 문제인지 가릅니다.
- 질문 원문과 재작성 질문을 둘 다 검색해 합치는 방법도 있습니다. 재작성이 엇나가도 원문 검색이 받쳐 줍니다.

## 흔한 실수

- **한 번에 여러 다듬기를 넣습니다.** 좋아져도 무엇 때문인지 모르고, 나빠지면 무엇을 빼야 할지 모릅니다. 하나씩 넣고 잽니다.
- **원문을 버리고 다듬은 글만 저장합니다.** 규칙을 바꿀 때 원문이 없어 이벤트를 다시 받아야 합니다.
- **특수문자를 일괄 제거합니다.** `E-4031`, `제23조` 같은 값이 깨져 임베딩과 BM25 양쪽에서 못 찾습니다.
- **청크 길이를 다른 tokenizer로 셉니다.** 모델 tokenizer로 세면 최대 입력을 넘어 뒷부분이 조용히 잘립니다.
- **맥락 문장을 문서 변경 때 다시 만들지 않습니다.** 고쳐진 문서의 청크가 옛 맥락 문장을 달고 검색됩니다.
- **질문 지시문만 바꿀 일을 재색인으로 합니다.** Qwen3처럼 지시문이 질의 쪽에만 붙는 모델은 문서를 다시 임베딩하지 않아도 됩니다.

## 정리

1. 다듬기는 하나씩 넣고 평가 세트로 전후를 잼
   - 평균 recall과 함께 질문별로 새로 놓친 문항을 봄
2. 잡음 제거는 indexer에서, 원문은 남김
   - HTML 태그·base64·반복 머리말과 꼬리말을 걷고, 표는 "열 이름: 값" 행 문장으로
   - 규정 번호, 오류 코드, 숫자는 지우지 않음
3. 청크에 맥락을 붙임
   - 문서 제목·절 제목 경로가 가장 쌈. 청크 100만 개에 30 token이면 3,000만 token
   - contextual retrieval은 LLM이 청크마다 맥락 문장을 씀. 문서 부분은 prompt caching으로 줄이고, 문서가 바뀌면 다시 만듦
4. 모델의 입력 규칙을 지킴
   - 접두어·지시문은 모델 카드대로. 질의 쪽 지시문은 재색인 없이 실험 가능
   - 길이는 모델 tokenizer로 세고 잘린 청크 수를 지표로 남김
5. 질문도 다듬음
   - 대화에 기댄 질문은 재작성, 말투 차이는 HyDE. 둘 다 LLM 호출 하나만큼 지연이 늘어남

## 퀴즈

<Quiz items={[
  {
    ask: 'multilingual-e5-large(최대 512 token)로 색인합니다. 청크는 tiktoken으로 480 token씩 잘랐고 앞에 제목 경로 30 token과 "passage: "를 붙입니다. e5 tokenizer로 세면 본문이 600 token입니다. 무엇이 일어납니까?',
    opts: ['에러가 나서 색인이 멈춘다', '512 token을 넘는 뒷부분이 에러 없이 잘려 임베딩에 반영되지 않는다', '모델이 자동으로 청크를 둘로 나눠 벡터 두 개를 만든다'],
    ans: 1,
    why: '본문 600 + 제목 30 + 접두어를 더하면 630 token이 넘습니다. 모델 카드대로 512 token에서 잘리고 나머지는 버려집니다. 청크 길이를 모델 tokenizer로, 붙이는 글까지 포함해 세야 합니다.',
  },
  {
    ask: '문서 20만 건, 문서당 청크 5개, 청크 500 token입니다. contextual retrieval을 적용할 때 LLM 호출 입력 중 같은 문서를 되풀이해 읽는 부분이 얼마나 되고, 이를 줄이는 방법은?',
    opts: ['호출마다 문서 2,500 token을 읽어 전체 입력의 80% 이상. prompt caching으로 줄인다', '청크 500 token만 읽으므로 되풀이되는 부분이 없다', '문서를 한 번만 읽으므로 20만 × 2,500 token이다'],
    ans: 0,
    why: '호출 하나의 입력은 문서 2,500 + 청크 500 + 지시문 50 = 3,050 token이고 그중 문서 2,500 token이 같은 문서의 청크 5번 호출에서 반복됩니다. 2,500 ÷ 3,050 ≈ 82%입니다. 문서 부분을 prompt caching하면 두 번째 호출부터 캐시에서 읽습니다.',
  },
  {
    ask: 'Qwen3-Embedding으로 색인한 인덱스가 있습니다. 질의 지시문을 기본값에서 사내 규정용 문장으로 바꿔 효과를 보고 싶습니다. 무엇이 필요합니까?',
    opts: ['청크 100만 개를 모두 다시 임베딩한다', '질의 쪽 지시문만 바꿔 같은 인덱스에서 평가 세트로 비교한다', '지시문은 바꿀 수 없다'],
    ans: 1,
    why: 'Qwen3-Embedding은 지시문을 질의에만 붙이고 문서에는 붙이지 않습니다. 문서 벡터는 그대로 두고 질의 쪽만 바꿔 비교하면 됩니다. e5의 passage: 처럼 문서 쪽 접두어를 바꾸는 경우에만 재색인이 필요합니다.',
  },
]} />

<details>
<summary>더 깊이: 표를 행 문장으로 바꾸는 코드, late chunking, 참고한 문서</summary>

**표를 행 문장으로.** 첫 행을 머리글로 보고 나머지 행마다 "머리글: 값"을 이어 붙입니다. 병합된 칸(`rowspan`, `colspan`)이 있으면 값이 밀리니, 그런 표가 많으면 pandas `read_html`로 먼저 펼친 뒤 바꿉니다.

```python
def table_to_sentences(table) -> str:
    rows = [[c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])] for tr in table.find_all("tr")]
    if len(rows) < 2:
        return " ".join(sum(rows, []))
    head, body = rows[0], rows[1:]
    lines = [", ".join(f"{h}: {v}" for h, v in zip(head, r) if v) for r in body]
    caption = table.find("caption")
    title = caption.get_text(strip=True) + "\n" if caption else ""
    return "\n" + title + "\n".join(lines) + "\n"
```

**late chunking**(Günther 외, 2024). 문서 전체를 긴 입력을 받는 임베딩 모델에 한 번 넣고 token별 출력을 청크 경계에서 나눠 청크마다 평균을 내는 방식입니다. 청크 벡터가 문서 전체를 본 상태에서 만들어져서 맥락 문장을 따로 생성하지 않아도 앞뒤 맥락이 조금 들어갑니다. LLM 호출이 필요 없는 대신 모델의 token별 출력을 직접 다뤄야 해서 서빙 API가 벡터 하나만 돌려주는 경우에는 쓰기 어렵습니다.

**맥락 문장과 BM25.** Anthropic 글은 맥락 문장을 임베딩에만 붙이지 않고 BM25 색인에도 넣었습니다. 위 표의 "맥락 문장 + 임베딩 + BM25" 행이 그 결과입니다. ES에서는 `body`에 맥락 문장을 붙여 넣거나 `context` 필드를 따로 두고 `multi_match`로 함께 검색합니다.

**지식이 작으면 RAG가 필요 없을 수도 있습니다.** 같은 글은 지식 전체가 20만 token(약 500쪽)보다 작으면 검색 없이 prompt에 통째로 넣는 쪽을 먼저 고려하라고 권합니다. 예제의 문서 20만 건은 이보다 훨씬 커서 해당하지 않습니다.

참고한 문서 (2026년 12월 확인)

- Anthropic, Introducing Contextual Retrieval (2024-09-19): https://www.anthropic.com/news/contextual-retrieval
- multilingual-e5-large 모델 카드(접두어, 512 token 잘림): https://huggingface.co/intfloat/multilingual-e5-large
- Qwen3-Embedding 모델 카드(지시문 형식, 영어 지시문 권장, 1~5%): https://huggingface.co/Qwen/Qwen3-Embedding-0.6B
- BGE-M3 모델 카드: https://huggingface.co/BAAI/bge-m3
- sentence-transformers 임베딩 계산(Input Sequence Length): https://sbert.net/examples/sentence_transformer/applications/computing-embeddings/README.html
- TEI(`--auto-truncate`): https://github.com/huggingface/text-embeddings-inference
- OpenAI 임베딩 가이드: https://developers.openai.com/api/docs/guides/embeddings
- Gao 외, Precise Zero-Shot Dense Retrieval without Relevance Labels (HyDE), 2022: https://arxiv.org/abs/2212.10496
- Günther 외, Late Chunking: Contextual Chunk Embeddings Using Long-Context Embedding Models, 2024: https://arxiv.org/abs/2409.04701
- OpenAI Embeddings API 레퍼런스(입력 8,192 token 상한): https://developers.openai.com/api/reference/resources/embeddings/methods/create

</details>
