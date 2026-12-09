---
title: 엔티티·관계 추출 (entity and relation extraction)
sidebar_position: 1.6
mdx:
  format: mdx
---

import ExtractionSteps from '@site/src/components/viz/rag/r5/ExtractionSteps';
import EntityExtractionProblem from '@site/src/components/viz/rag/r5/EntityExtractionProblem';
import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

엔티티·관계 추출은 글에서 개체(엔티티)와 개체 사이의 관계를 뽑아 (주어, 관계, 목적어) 세 쌍으로 만드는 일입니다. 이 글은 그 일을 어떤 방법과 도구로 할지 고르는 기준을 다룹니다.

[그래프 자동 구축](./graph-construction.md)은 <Term>LLM</Term>으로 뽑는 파이프라인 도구(LightRAG, <Term>GraphRAG</Term>, Graphiti 등)를 비교합니다. 이 글은 그 아래 층입니다.

- **추출 방법 선택**: 사전, 학습한 <Term k="개체명 인식">NER</Term>, 전용 모델, LLM 중 무엇으로 뽑을지 정합니다.
- **도구 선택**: spaCy, GLiNER, LangExtract, Instructor 같은 도구가 각각 무엇을 하는지 가립니다.
- **어려운 구간**: <Term>coreference</Term>, <Term>entity linking</Term>, 한국어 조사, 긴 문서에서 결과가 어떻게 틀리는지 봅니다.
- **평가**: 방법을 바꿀 때 비교할 작은 평가 세트를 만듭니다.

## 문제점

그래프가 질문에 답하지 못할 때 원인은 추출에 있는 경우가 많습니다. 문서에 "인사팀은 연차 규정을 관리합니다. 그 팀의 팀장 김민수는 HR팀과 협의했습니다."가 있다고 합시다. "연차 규정을 관리하는 팀의 팀장은?"에 답하려면 두 번째 문장의 "그 팀"이 인사팀임을 알아야 합니다. 이 연결을 놓치면 팀장 관계가 그래프에 없거나 엉뚱한 노드에 붙습니다. "그 팀"처럼 앞에 나온 개체를 가리키는 말이 있습니다. 이런 말이 무엇을 가리키는지 찾는 일을 coreference 해소라고 합니다. 같은 <Term>청크</Term>(문서를 잘라 놓은 조각)에서 이 일을 놓쳤을 때와 해냈을 때의 그래프가 아래 그림에 나란히 있습니다.

<EntityExtractionProblem />

이렇게 "그 팀"을 못 풀면 그래프 검색을 아무리 잘 만들어도 답이 나오지 않습니다. 추출 방법마다 이 문제를 풀어 주는 정도가 다릅니다. 전부 LLM에 맡기면 문서가 수백만 청크일 때 호출 수가 부담이 되고 LLM이 문장에 없는 사실을 만들어 내기도 합니다. 사전과 정규식은 싸고 빠르지만 사전에 없는 이름과 대명사에서 막힙니다. 아래에서는 추출이 어떤 단계로 이루어지는지 먼저 보고 단계마다 맞는 방법을 고릅니다.

## 추출은 단계의 사슬

추출은 한 번의 동작이 아니라 여섯 단계입니다. 단계마다 틀리는 모습이 다릅니다.

| 단계 | 하는 일 | 틀리면 그래프에서 보이는 모습 |
| --- | --- | --- |
| 1 입력 구분 | 비정형 글, 표·목록 같은 반정형, DB 같은 정형을 가름 | 표를 글처럼 읽어 행과 열의 관계가 사라짐. 정형 데이터는 추출 대신 매핑 |
| 2 개체 찾기 (NER) | 이름 구간과 유형을 찾음 | 노드가 빠짐. 경계가 틀려 "서울대학교병원"이 "서울"이 됨 |
| 3 coreference 해소 | "그 팀", "그는"이 가리키는 것을 찾음 | 관계가 주어 없이 버려지거나 엉뚱한 노드에 붙음 |
| 4 linking·정규화 | 같은 것을 가리키는 표기를 한 노드로 묶음 | 노드가 갈라져 길이 끊기거나, 다른 개체가 섞임 |
| 5 관계 추출 | 개체 사이의 관계와 방향을 정함 | 방향이 뒤집힘. 부정문("승인하지 않았다")이 긍정 사실이 됨 |
| 6 <Term>트리플</Term>과 출처 | 세 쌍에 근거 문장과 위치를 붙임 | 근거가 없어 틀린 사실을 검증할 수 없음 |

추출은 닫힌(closed) 방식과 열린(open) 방식으로 나뉩니다. 닫힌 추출은 개체 유형과 관계 유형을 미리 정한 스키마(<Term>온톨로지</Term>, [온톨로지 설계](./ontology-design.md))를 주고 그 안에서만 뽑습니다. 결과가 일정하지만 스키마 밖의 사실은 버려집니다. 열린 추출은 모델이 알아서 이름을 붙입니다. 놓치는 것은 적지만 같은 관계에 "관리한다", "담당한다"처럼 이름이 제각각 붙습니다. 이 맞교환은 [스키마 주도 추출과 자유 추출](./graph-construction.md#스키마-주도-추출과-자유-추출)에서 같은 두 문장으로 봤으므로 여기서는 반복하지 않습니다.

## 같은 문장, 세 방법

아래 그림은 위 두 문장을 원문에서 트리플까지 단계별로 처리하고 처리 방법을 사전·규칙, 학습한 소형 NER, LLM + <Term>구조화 출력</Term> 가운데서 고르게 합니다. 방법을 바꿔 가며 어느 단계에서 무엇을 놓치는지 비교해 보세요. 마지막 단계에서 LLM의 "근거 검사"를 켜면 근거 없는 트리플이 걸러집니다.

<ExtractionSteps />

## 방법 지도

| 방법 | 어떻게 | 잘하는 것 | 못하는 것 | 필요한 것 | 언제 |
| --- | --- | --- | --- | --- | --- |
| 사전·정규식·규칙 (gazetteer) | 이름 목록과 패턴에 맞는 구간을 찾음 | 전화번호·날짜·코드 같은 정해진 형식. 결과가 결정적이고 거의 공짜 | 사전에 없는 이름, 대명사, 문맥에 따라 바뀌는 유형 | 사전과 패턴 관리 | 형식이 고정된 값, 사내 용어집이 이미 있을 때 |
| 학습한 NER | <Term>token</Term>마다 <Term>BIO</Term> 표지(개체의 시작 B, 안쪽 I, 밖 O)를 분류([개체명 인식](../../nlp/ner.md)) | 학습한 유형을 빠르게. 소형 모델은 CPU로도 | 학습 때 없던 유형과 관계 | 라벨 데이터(유형을 바꾸려면 재학습) | 유형이 고정되고 처리량이 큼 |
| <Term>zero-shot</Term> NER (GLiNER 등) | 유형 이름을 입력으로 받아 해당 구간을 찾음 | 재학습 없이 유형을 바꿈. 개체를 병렬로 뽑음 | 관계, coreference. 한국어 성능은 모델마다 다름 | 유형 이름 목록 | 라벨이 없고 유형이 자주 바뀔 때 |
| 관계 추출 전용 (REBEL 등) | 글을 받아 관계 세 쌍을 end-to-end로 생성 | 관계를 한 번에(REBEL은 200개 넘는 관계 유형) | 학습 때 본 유형 밖, 학습 언어 밖 | 모델 호스팅 | 영어 문서에서 일반 관계를 싸게 뽑을 때 |
| LLM <Term>prompt</Term> + 구조화 출력 | 청크와 지시문을 주고 JSON으로 받음([구조화 출력](../../agent/structured-output.md)) | 개체, coreference, 관계를 한 번에. 유형을 prompt로 바꿈 | 호출 비용과 지연. 없는 사실을 지어냄 | API 또는 호스팅 LLM | 유형이 많거나 문장이 복잡하고 양이 감당될 때 |
| LLM 전용 추출 도구 (LangExtract, NuExtract 등) | 예시나 템플릿을 주면 근거 위치와 함께 뽑음 | 출처 위치, 긴 문서 처리, 템플릿 고정 | 도구가 정한 입출력 방식을 따라야 함 | 모델(Gemini, 로컬, 자체 호스팅) | 근거 위치가 꼭 필요하고 직접 파이프라인을 짜기 싫을 때 |
| 정형 데이터 매핑 | 표의 열과 외래 키를 노드와 간선으로 변환 | 틀릴 일이 없음. 대량 | 표에 없는 사실 | 스키마와 매핑 규칙 | DB에 이미 있는 사실 |

방법별 비용, 지연, 정확도는 정성적으로만 말할 수 있습니다. 사전과 규칙은 추론 비용이 거의 없습니다. 소형 NER과 GLiNER는 token을 하나씩 생성하지 않아 LLM 호출보다 가볍습니다. GLiNER 논문은 개체를 병렬로 뽑는다고 설명합니다. LLM은 청크마다 호출하므로 가장 무겁습니다. 정확도는 문서와 유형에 크게 좌우됩니다. 영어 관계 추출에서 GPT-3 <Term>few-shot</Term>이 <Term>지도 학습</Term> 모델에 근접했다는 보고가 있습니다(Wadhwa 외, ACL 2023). 반대로 GPT-4가 최고 성능의 IE 방법과 눈에 띄는 격차가 있다는 보고도 있습니다(Han 외, 2023). 두 결과는 데이터와 평가 방식이 달라서 한쪽이 옳다고 읽지 말고, 내 청크로 재야 합니다(아래 "평가").

관계 추출 전용 모델 REBEL은 모델 카드 기준으로 영어이고 라이선스가 cc-by-nc-sa-4.0이라 상업 사용은 확인이 필요합니다. 카드는 다국어 후속 모델 mREBEL을 안내하지만 한국어 지원은 확인하지 못했습니다.

### LLM으로 뽑을 때의 모양

스키마에 근거 문장을 넣는 방식이 흔합니다. [구조화 출력](../../agent/structured-output.md)처럼 Pydantic으로 모양을 고정하고, Instructor 같은 라이브러리가 검증 실패 시 오류를 모델에 돌려 다시 시킵니다(Instructor 문서: `response_model`, 검증 오류로 재시도).

```python
from typing import Literal
from pydantic import BaseModel

class Triple(BaseModel):
    subject: str
    relation: Literal["MANAGES", "LEADS"]   # 닫힌 추출: 허용 관계만
    object: str
    evidence: str                           # 근거 문장 (원문에서 그대로 복사)

class Extraction(BaseModel):
    triples: list[Triple]

# client = instructor.from_provider("<제공사/모델>")
# out = client.create(response_model=Extraction, messages=[...])
```

LangExtract는 예시 몇 개와 지시문을 받아 추출마다 원문의 위치를 매핑합니다. README에 따르면 위치를 찾지 못한 추출은 `char_interval`이 `None`이라 걸러낼 수 있고, 긴 문서는 <Term>청킹</Term>, 병렬 처리, 여러 번의 pass로 다룹니다. Gemini를 기본으로 하고 Ollama(로컬)와 OpenAI도 쓸 수 있습니다. 라이선스는 Apache 2.0입니다. README는 "공식 지원 제품이 아니다"라고 밝히므로 운영에 쓰기 전에 유지 상태를 봅니다. NuExtract 2.0은 채울 필드를 JSON 템플릿으로 주고, 찾지 못한 필드는 `null`로 돌려줍니다(모델 카드). 8B는 MIT, 4B는 Qwen Research License로 크기마다 라이선스가 다릅니다. 카드는 <Term>temperature</Term>를 0 근처로 쓰라고 권합니다. 두 도구 모두 개체와 관계를 한 번에 주는 방식이라 coreference 해소와 linking은 앞뒤 단계에서 설계해야 합니다.

GLiNER는 README의 예처럼 `model.predict_entities(text, ["person", "team", "regulation"], threshold=0.5)`로 부릅니다. 두 번째 인자가 곧 유형 목록이라 재학습 없이 바꿉니다. README에는 개체와 관계를 함께 뽑는 RelEx 구조의 모델(예 `knowledgator/gliner-relex-large-v1.0`)도 있습니다. 다국어 모델 `urchade/gliner_multi-v2.1`은 모델 카드가 다국어라고만 적고 언어 목록은 없으므로, 한국어에서는 내 데이터로 점수를 재야 합니다.

## 조합 설계

방법 하나로 모든 단계를 푸는 것보다 단계마다 맞는 방법을 잇는 편이 싸고 안정적입니다.

```text
청크 (제목·맥락 붙임)
 ├ 형식이 정해진 값 ── 정규식 (날짜, 코드, 전화번호)
 ├ 이름·유형 ───────── NER 또는 LLM
 ├ 관계 ────────────── LLM (스키마 + 근거 문장)
 ├ linking·정규화 ─────── 별칭 사전 → 임베딩 후보 → LLM 확인
 ├ 온톨로지 검사 ───── 유형·방향이 스키마와 맞는지 ([온톨로지 설계](./ontology-design.md))
 └ 두 번째 pass ────── 근거 문장이 청크에 있는지, 다른 모델로 재확인
```

근거 문장(evidence span)을 요구하면 두 가지가 풀립니다. 뽑은 트리플이 청크에 실제로 있는지 문자열로 확인하고, 그래프에 저장할 때 출처로 씁니다. 저장은 트리플마다 청크 id와 원문 안의 시작·끝 오프셋을 함께 둡니다. 나중에 틀린 사실이 나오면 어느 청크에서 왔는지 추적하고 그 청크만 다시 뽑습니다. 검사 코드는 이렇게 짧습니다.

```python
def grounded(t, text, aliases):
    ev = t["evidence"]
    if ev not in text:                      # 근거가 원문에 없으면 탈락
        return False
    return any(a in ev for a in aliases[t["s"]]) and any(a in ev for a in aliases[t["o"]])
```

위 두 문장에서 (김민수, 이끈다, 인사팀)의 근거는 "그 팀의 팀장 김민수는 HR팀과…"입니다. 근거에 "인사팀"이 없으므로 `aliases`에 인사팀의 별칭 "그 팀", "HR팀"이 들어 있어야 통과합니다. 별칭 없이 검사하면 맞는 트리플이 탈락합니다. 직접 돌려 보면 맞는 둘은 통과하고, 어떤 문장에도 없는 (김민수, 관리한다, 연차 규정)은 걸러집니다.

선택은 조건에서 출발합니다.

| 조건 | 방법 |
| --- | --- |
| 값이 형식으로 정해짐 (날짜, 전화번호, 코드) | 정규식 |
| 정형 DB에 이미 있음 | 매핑(아래 도구 지도) |
| 유형이 고정이고 라벨 데이터가 있고 문서가 아주 많음 | 학습한 NER |
| 라벨이 없고 유형이 자주 바뀜 | zero-shot NER, 안 되면 LLM |
| 관계가 복잡하거나 유형이 많고 문서가 수만 청크 이하 | LLM + 구조화 출력 |
| 문서가 수백만 청크이고 예산이 빠듯함 | NER으로 개체를 먼저, 관계는 개체가 둘 이상인 청크에만 LLM |
| 근거 위치가 필수 | 근거 문장 필드나 LangExtract |

## 어려운 부분

### coreference

coreference(공통으로 같은 대상을 가리키는 말을 이어 주는 일)는 "그 팀", "그는" 같은 말이 앞에 나온 어느 개체를 가리키는지 푸는 일입니다. 청킹으로 두 문장이 다른 청크에 갈리면 청크 하나만 보는 추출기는 "그 팀"이 어느 팀인지 알 수 없습니다. 해법은 세 가지입니다.

- **청크에 맥락 붙이기**: 청크 앞에 문서 제목, 절 제목, 한두 줄 요약을 붙입니다. Anthropic의 Contextual Retrieval이 검색을 위해 쓰는 방식입니다(청크 "회사의 매출은 3% 늘었다" 앞에 어느 회사의 몇 분기 글인지 설명을 붙임). 추출 prompt에도 같은 맥락을 넣을 수 있습니다. → [청킹](../chunking.md)
- **<Term>오버랩</Term>**: 앞 청크 끝 문장이 뒤 청크에 겹쳐 들어가게 합니다. "그 팀"의 선행어가 바로 앞 문장이면 풀립니다.
- **전처리로 대명사 풀기**: 문서 전체를 먼저 LLM으로 "그 팀을 인사팀으로 바꿔 써라"처럼 고쳐 쓴 뒤 추출합니다. 호출이 한 번 더 들고, 고쳐 쓰는 과정에서 원문이 바뀔 수 있어 오프셋은 원문 기준으로 따로 둡니다.

전용 모델로는 spaCy에 실험용 coreference 컴포넌트(`experimental_coref`, `spacy-experimental` 패키지)가 있습니다. 문서에는 지원 언어가 적혀 있지 않아 한국어는 확인하지 못했습니다.

### entity linking

entity linking은 문장 속 이름을 하나의 노드(또는 외부 knowledge base의 항목)에 연결하는 일입니다. 두 단계로 나눕니다. 먼저 후보를 만듭니다(별칭 사전에서 찾기, 이름을 <Term>임베딩</Term>해 가까운 노드 찾기). 그다음 후보 중 하나를 고르거나 "없음"으로 둡니다(문맥을 보는 모델이나 LLM). spaCy의 `EntityLinker`가 이 구조입니다. 문서에 따르면 `KnowledgeBase`가 필요하고 후보 생성기는 기본으로 별칭을 정확히 찾으며, 점수가 임계값을 넘는 후보가 없으면 `NIL`로 둡니다.

연결 대상은 둘 중에서 고릅니다. Wikidata 같은 외부 knowledge base에 연결하면 공용 식별자를 얻지만, 사내 팀 이름이나 규정은 거기에 없습니다. Wikidata의 `wbsearchentities`는 label과 alias로 항목을 찾는 검색 API라 후보 생성에 쓸 수 있습니다(`language` 필수, `limit` 기본 7). 사내 개체는 사내 마스터 데이터(직원 목록, 조직도)에 연결하는 편이 맞고, 후보 생성이 별칭 사전이 됩니다. 이름 합치기 기법 비교는 [엔티티 정규화](./graph-construction.md#엔티티-정규화)를 봅니다.

### 관계 추출

- **방향**: "A가 B에게 보고한다"에서 주어와 목적어가 뒤집히면 질의가 반대로 나옵니다. 스키마에 방향까지 적고 온톨로지 검사로 거릅니다.
- **부정과 가정**: "승인하지 않았다", "승인될 경우"를 긍정 사실로 저장하지 않게 prompt에 "부정·가정문은 뽑지 않는다"를 적고 예시를 줍니다.
- **시점**: "2024년까지 팀장이었다"는 관계에 기간이 붙어야 합니다. 시점이 필요하면 시간 축을 가진 구조(Graphiti 같은 도구)를 쓰거나 기간 속성을 스키마에 넣습니다.

### 긴 문서와 파싱

청크가 클수록 한 호출에서 놓치는 개체가 늘고(GraphRAG 논문의 600과 2,400 token 비교, [그래프 자동 구축](./graph-construction.md#prompt로-뽑기)), 작을수록 coreference 단서가 잘립니다. 더 앞 단계인 파싱도 결과를 좌우합니다. 표가 글처럼 풀리면 "열 이름 - 값" 관계가 사라지고, PDF의 단과 머리말이 섞이면 문장이 끊깁니다. Docling과 Unstructured 같은 <Term>문서 파서</Term>가 표 구조와 읽는 순서를 살려 Markdown이나 JSON으로 바꿉니다. 파서의 위치는 [에이전트 스택](../../agent/agent-stack.md)을 봅니다.

## 한국어 사정

한국어는 조사가 붙어서 같은 개체의 표층형이 여러 가지로 나타납니다. "김민수가", "김민수는", "김민수를"이 모두 김민수입니다. 공백 기준으로 자르면 세 개로 읽히므로 형태소 분석으로 조사를 떼서 정규화합니다. <Term>형태소 분석기</Term> Kiwi(Apache 2.0, 파이썬은 `kiwipiepy`)로 직접 돌려 본 결과입니다(kiwipiepy 0.25.1).

```python
from kiwipiepy import Kiwi
kiwi = Kiwi()

def strip_josa(surface):
    toks = kiwi.tokenize(surface)
    while toks and toks[-1].tag.startswith("J"):   # 조사 태그는 J로 시작
        toks.pop()
    return surface[: toks[-1].start + toks[-1].len] if toks else surface

# "김민수가" -> "김민수", "HR팀과" -> "HR팀", "연차 규정을" -> "연차 규정"
```

"HR팀"은 분석기가 "HR"과 "팀"으로 가르므로, 마지막 조사 토큰만 자르는 이 방식이 안전합니다. 사용자 사전 등록(`add_user_word`)과 띄어쓰기 교정(`space()`)도 README에 있습니다. 한영 혼용과 약어("인사팀"과 "HR팀", "HR")는 형태소 분석으로 풀리지 않으므로 별칭 사전이나 linking 단계에서 묶습니다.

한국어를 지원하는 모델과 데이터는 이렇게 확인했습니다.

- **KLUE 벤치마크**: 8개 과제에 NER이 있고, Hugging Face 데이터셋 카드 기준 NER은 train 21,008건, validation 5,000건입니다. BIO로 13개 표지(유형 6개)이고 라이선스는 CC BY-SA 4.0입니다.
- **spaCy**: 한국어 파이프라인(`ko_core_news_sm` 등)에 `ner` 컴포넌트가 있습니다. 유형은 DT, LC, OG, PS, QT, TI 여섯 개이고, 학습 데이터는 UD Korean Kaist와 KLUE입니다(`sm` 릴리스 노트 기준). "규정"이나 "팀장 직책" 같은 유형은 없습니다.
- **Stanza**: 공식 NER 모델 표(2026-12 확인)에 한국어가 없습니다. 한국어는 <Term>토큰화</Term>, 품사, 표제어, 의존 구문 모델만 있습니다.
- **GLiNER 다국어, NuExtract, LLM**: 한국어 점수는 내 문서로 재야 합니다.

모델이 정해 둔 유형(사람, 장소, 기관)이 내 개체 유형과 다르다는 점이 더 자주 문제입니다. 규정, 시스템, 제품명 같은 사내 개체는 학습한 NER에 없으므로 zero-shot 모델이나 LLM이나 사전이 필요합니다.

## 도구 지도

| 도구 | 무엇을 하나 | 입력 → 출력 | 한국어 | 라이선스·호스팅 | 대가 |
| --- | --- | --- | --- | --- | --- |
| spaCy | 파이프라인(토큰화, NER, EntityLinker) | 글 → 개체 구간과 유형 | 공식 한국어 파이프라인에 NER 있음 | 라이브러리, 모델은 CC BY-SA 4.0(한국어 sm) | 유형이 모델에 고정 |
| Stanza | 토큰화, 품사, 의존 구문, NER | 글 → 분석 결과 | NER은 없음 | 라이브러리 | 한국어 개체는 다른 도구 필요 |
| Hugging Face 토큰 분류 | `AutoModelForTokenClassification`으로 NER 학습·추론 | 글 → BIO 표지 | 한국어 모델에 따름(예 KLUE로 학습) | 모델마다 다름 | 라벨 데이터와 학습 |
| GLiNER 계열 | 유형 이름을 주고 개체 추출, 일부는 관계까지 | 글 + 유형 목록 → 구간과 유형 | 다국어 모델은 있으나 점수는 직접 확인 | Apache-2.0, 로컬 호스팅 | 관계·coreference는 다른 단계 |
| REBEL | 관계 세 쌍 생성(seq2seq) | 글 → `<triplet>` 형식 문자열 | 영어 | cc-by-nc-sa-4.0 | 영어와 비상업 조건 |
| LangExtract | 예시 기반 추출, 원문 위치 매핑 | 글 + 지시문 + 예시 → 근거 위치 포함 추출 | 모델에 따름 | Apache 2.0, Gemini·Ollama·OpenAI | 공식 지원 제품 아님 |
| NuExtract | 템플릿 기반 추출 모델 | 글 + JSON 템플릿 → JSON | 다국어(언어 목록 없음) | 8B MIT, 4B는 Qwen Research License | 크기별 라이선스, 자체 호스팅 |
| Instructor + Pydantic | 스키마 검증과 재시도 | 글 + Pydantic 모델 → 객체 | LLM에 따름 | MIT, 15개 이상 제공사 | 호출 비용은 그대로 |
| 모델 API의 구조화 출력 | 서버가 schema를 강제 | 글 + JSON schema → JSON | LLM에 따름 | 제공사 API | 지원 schema 제한 |
| LlamaIndex property graph 추출기 | `SimpleLLMPathExtractor`(자유), `DynamicLLMPathExtractor`(유형은 안내), `SchemaLLMPathExtractor`(`strict`로 스키마 강제) | 노드 → 그래프 경로 | LLM에 따름 | 라이브러리 | 추출기 선택이 닫힌·열린을 정함 |
| neo4j-graphrag `SimpleKGPipeline` | 추출, 정규화, 저장을 묶음([그래프 자동 구축](./graph-construction.md)) | 글 → Neo4j | LLM에 따름 | Neo4j 필요 | 스키마는 기본 안내일 뿐 |
| Docling, Unstructured | 문서 파서(PDF, DOCX 등 → Markdown, JSON, 표 구조) | 파일 → 구조화된 텍스트 | 파서 자체는 언어 중립 | MIT(Docling), Apache-2.0(Unstructured) | 추출 전 단계 |
| Label Studio | 텍스트 라벨링 도구 | 청크 → 정답 라벨 | 설정에 따름 | Apache 2.0 | 평가 세트 만들 때 |

정형 데이터는 추출하지 않고 변환합니다. W3C의 R2RML은 관계형 DB를 <Term>RDF</Term>로 옮기는 매핑 언어이고, 행마다 트리플을 만드는 triples map을 씁니다. <Term>속성 그래프</Term>(Neo4j)로는 Data Importer, `LOAD CSV`, 대량(약 천만 행 이상, 다운타임 허용 시) `neo4j-admin database import`가 문서에 안내됩니다. 어느 쪽이든 그래프 모델을 먼저 정해야 합니다.

## 평가

추출기를 바꿀 때마다 같은 기준으로 재야 합니다. 점수는 세 가지를 씁니다. <Term k="정밀도">precision</Term>은 모델이 뽑은 것 중 맞은 비율이고 <Term k="재현율">recall</Term>은 정답 중 모델이 찾은 비율입니다. <Term>F1</Term>은 둘의 <Term>조화평균</Term>(\(2PR / (P + R)\))이라 한쪽만 높아서는 오르지 않습니다. 정답 트리플이 10개인데 모델이 8개를 뽑고 그중 6개가 맞았다면 다음과 같습니다([검색 지표](../../evaluation/retrieval-metrics.md)에서도 같은 식을 씁니다).

```text
precision = 6 / 8 = 0.75
recall    = 6 / 10 = 0.6
F1        = 2 × 0.75 × 0.6 / (0.75 + 0.6) = 0.9 / 1.35 ≈ 0.667
```

개체는 이름 하나가 맞는지([개체명 인식](../../nlp/ner.md)), 트리플은 세 칸이 모두 같아야 맞는 것으로 세어 각각 F1을 냅니다. 채점 방법과 라벨 누락 구분은 [품질 점검](./graph-construction.md#품질-점검)을 봅니다.

작은 평가 세트는 청크 50개를 사람이 라벨해 시작합니다. 문서 종류가 여러 개면 종류마다 골고루 뽑고, coreference와 표처럼 어려운 청크를 일부러 섞습니다. 청크당 정답 트리플이 평균 3개라면 150개가 됩니다. 라벨러가 놓친 사실이 있으므로 모델이 낸 것 중 "틀림"으로 센 항목은 한 번 더 읽어 라벨 누락인지 확인합니다. 라벨링은 Label Studio 같은 도구로 하고, 라벨러 둘이 같은 청크 몇 개를 따로 달아 보면 기준이 흔들리는 곳이 드러납니다. 개체 F1과 트리플 F1을 따로 적어 두면 문제가 개체를 못 찾는 쪽인지 관계를 틀리는 쪽인지 알 수 있습니다.

## 계산: 단계별 오류는 곱해진다

각 단계가 어느 정도 맞아도 이어 쓰면 낮아집니다. "연차 규정을 관리하는 팀의 팀장은?"은 트리플 둘과 개체 셋(김민수, 인사팀, 연차 규정)이 필요합니다. 단계가 서로 독립이라고 단순화해 python으로 계산했습니다.

| 조건 | 계산 | 결과 |
| --- | --- | --- |
| 트리플 둘이 모두 추출됨 (recall 각 0.8) | 0.8 × 0.8 | 0.64 |
| 트리플 둘이 모두 맞음 (precision 각 0.9) | 0.9 × 0.9 | 0.81 |
| 개체 셋이 모두 올바른 노드에 연결됨 (linking 각 0.95) | 0.95 × 0.95 = 0.9025, 0.9025 × 0.95 | 0.857 |
| 필요한 두 트리플이 있고 linking도 맞음 | 0.64 × 0.857 | 0.549 |
| 이은 경로가 모두 맞고 linking도 맞음 | 0.81 × 0.857 | 0.694 |

단계마다 0.8~0.95로 괜찮아 보여도 두 <Term>홉</Term> 질문에서 필요한 사실을 모두 찾고 이을 확률은 0.55입니다. 홉이 늘수록 더 내려갑니다. 단계들이 실제로는 독립이 아니므로(같은 청크가 어려우면 둘 다 틀림) 이 값은 감을 잡는 용도이고, 실제 값은 평가 세트에서 잽니다.

호출 수와 token 수도 방식마다 다릅니다. 청크 100만 개를 LLM으로 뽑는다고 하고 token은 이렇게 가정합니다(가정이며 금액은 계산하지 않습니다). 청크는 600 token([GraphRAG](./graph-rag.md)에서 쓴 크기)입니다.

- **청크당 1번**: 지시문과 예시 800 token을 청크에 더해 입력하고 출력은 300 token입니다.
- **개체 먼저, 관계 나중(청크당 2번)**: 개체 호출은 지시문 400 token을 더해 입력하고 개체 목록 80 token을 냅니다. 관계 호출은 지시문 500 token과 방금 나온 개체 목록 80 token을 청크에 더해 입력하고 220 token을 냅니다.

| 방식 | 청크당 호출 | 청크당 입력 token | 청크당 출력 token | 100만 청크 합계 (호출, 입력, 출력) |
| --- | --- | --- | --- | --- |
| 청크당 1번 | 1 | 600 + 800 = 1,400 | 300 | 100만, 14억, 3억 |
| 개체 먼저, 관계 나중 | 2 | (600 + 400) + (600 + 500 + 80) = 2,180 | 80 + 220 = 300 | 200만, 21.8억, 3억 |

개체 먼저 방식은 호출이 2배, 입력 token이 2,180 ÷ 1,400 ≈ 1.56배(14억 → 21.8억)입니다. 청크를 두 번 읽기 때문입니다. 대신 개체 목록을 linking하고 검사한 뒤 관계 호출에 넘길 수 있고 개체가 둘 미만인 청크는 관계 호출을 건너뛸 수 있습니다. 이 건너뛰기가 많을수록 추가 비용이 줄어든다는 것은 구조에서 나온 추론이고 계산으로 확인하지는 않았습니다. 얼마나 줄지는 내 문서의 개체 분포에 달려 있습니다.

## 정리

1. 추출은 단계의 사슬이고 오류가 곱해짐
   - coreference → linking → 관계 순으로 이어져 앞 단계의 오류가 뒤에서 사라지지 않음
   - 단계별 0.8~0.95여도 두 홉 질문에 필요한 사실이 모두 맞을 확률은 0.55 수준(독립 가정)
2. 방법은 단계마다 고름
   - 형식이 정해진 값은 정규식, 이름은 NER·zero-shot 모델·LLM, 관계는 LLM, 정형 데이터는 매핑
   - 사전은 못 찾는 것을 빠뜨리고, LLM은 없는 사실을 지어냄. 실패 모양이 다름
3. 근거 문장과 출처는 설계 단계에서 넣음
   - 근거가 원문에 있는지 문자열로 검사하고, 청크 id와 오프셋을 같이 저장
   - coreference로 풀린 트리플은 별칭을 같이 줘야 검사에서 탈락하지 않음
4. 한국어는 조사와 유형이 먼저 걸림
   - 조사는 형태소 분석으로 떼서 정규화, 한영 혼용 별칭은 사전이나 linking에서 묶음
   - 학습한 NER의 유형은 고정이라 사내 개체는 zero-shot, LLM, 사전이 필요
5. 방법은 내 청크로 비교함
   - 청크 50개를 라벨해 개체 F1과 트리플 F1을 따로 기록
   - 모델 카드와 논문의 점수는 학습 때 본 데이터에서 나온 값

## 퀴즈

<Quiz items={[
  {
    ask: '필요한 두 트리플의 recall이 각각 0.8이고 개체 셋의 linking 정확도가 각각 0.95일 때, 두 트리플이 모두 추출되고 linking도 맞을 확률은 (독립 가정) 약 얼마입니까?',
    opts: ['약 0.80', '약 0.55', '약 0.64'],
    ans: 1,
    why: '0.8 × 0.8 = 0.64이고 0.95를 세 번 곱하면 0.857입니다. 둘을 곱하면 0.64 × 0.857 ≈ 0.549입니다. 0.64는 linking을 빼고 센 값입니다.',
  },
  {
    ask: 'LLM 추출 결과를 "근거 문장이 청크 원문에 있는가"로만 검사했더니 (김민수, 이끈다, 인사팀)이 탈락했습니다. 근거는 "그 팀의 팀장 김민수는 HR팀과 협의했습니다."입니다. 먼저 의심할 것은?',
    opts: ['근거에 "인사팀"이 없는데 별칭("그 팀", "HR팀")을 검사에 반영하지 않았다', '모델이 사실을 지어냈다', '청크 크기가 너무 작다'],
    ans: 0,
    why: '이 트리플은 coreference로 풀린 사실이라 근거 문장에 "인사팀"이라는 글자가 없습니다. 근거 문장이 원문에 있는지와, 주어·목적어가 근거 또는 그 별칭에 있는지를 나눠 검사하고 별칭 사전을 같이 줘야 합니다.',
  },
]} />

<details>
<summary>더 깊이: 확인한 것과 확인하지 못한 것</summary>

- 계산(곱셈, token 수)은 python으로 검산했습니다. `strip_josa`와 `grounded` 코드는 kiwipiepy 0.25.1에서 직접 돌려 위 예의 결과를 확인했습니다. GLiNER, Instructor, LangExtract 코드는 공식 README나 문서의 예를 줄여 쓴 것이고 직접 실행하지 않았습니다.
- 각 도구의 모델 ID, 최신 버전, 지원 모델 목록은 바뀝니다. LangExtract README 예의 모델 ID는 시점마다 달라 코드에 넣지 않았습니다.
- spaCy 한국어 파이프라인의 컴포넌트와 유형은 `ko_core_news_sm` 3.8.0 릴리스 노트에서 확인했고, 공식 models 페이지(spacy.io/models/ko)는 구성 정보를 불러오지 못했습니다.
- spaCy `experimental_coref`, GLiNER 다국어 모델, mREBEL, NuExtract의 한국어 지원은 문서에서 확인하지 못했습니다. Label Studio의 NER 전용 템플릿도 확인하지 못했습니다.
- Wadhwa 외(2023)와 Han 외(2023)는 초록으로만 확인했고 두 논문의 모델과 데이터 조건이 다릅니다.
- 한국어 NER 모델의 점수와 LLM별 한국어 추출 정확도는 비교할 공식 수치를 찾지 못해 쓰지 않았습니다.

참고한 자료

- 도구: LangExtract https://github.com/google/langextract , GLiNER https://github.com/urchade/GLiNER (논문 https://arxiv.org/abs/2311.08526), https://huggingface.co/urchade/gliner_multi-v2.1 , REBEL https://huggingface.co/Babelscape/rebel-large , NuExtract https://huggingface.co/numind/NuExtract-2.0-8B , Instructor https://python.useinstructor.com/
- LlamaIndex: https://developers.llamaindex.ai/python/framework/module_guides/indexing/lpg_index_guide/
- spaCy: https://spacy.io/models , https://spacy.io/api/entitylinker , https://spacy.io/api/coref , https://github.com/explosion/spacy-models/releases/tag/ko_core_news_sm-3.8.0
- Stanza: https://stanfordnlp.github.io/stanza/ner_models.html , https://stanfordnlp.github.io/stanza/performance.html
- 한국어: KLUE https://github.com/KLUE-benchmark/KLUE , https://huggingface.co/datasets/klue/klue , Kiwi https://github.com/bab2min/Kiwi , https://github.com/bab2min/kiwipiepy
- 기타 도구: https://huggingface.co/docs/transformers/tasks/token_classification , Docling https://github.com/docling-project/docling , Unstructured https://github.com/Unstructured-IO/unstructured , Label Studio https://github.com/HumanSignal/label-studio
- linking·정형 데이터: https://www.wikidata.org/w/api.php?action=help&modules=wbsearchentities , https://www.w3.org/TR/r2rml/ , https://neo4j.com/docs/getting-started/data-import/relational-to-graph-import/
- 맥락 붙이기와 LLM 추출: https://www.anthropic.com/news/contextual-retrieval , Wadhwa 외(ACL 2023) https://arxiv.org/abs/2305.05003 , Han 외(2023) https://arxiv.org/abs/2305.14450

</details>
