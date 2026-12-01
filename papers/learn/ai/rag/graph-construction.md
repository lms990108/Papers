---
title: 그래프 자동 구축 (LLM 추출, entity resolution)
sidebar_position: 5.5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';

그래프 자동 구축은 문서 청크에서 LLM이 개체와 관계를 뽑고, 같은 것을 가리키는 이름을 하나로 합쳐 [지식 그래프](./knowledge-graph.md)로 저장하는 과정입니다. 이름을 합치는 일이 entity resolution(개체 정규화)입니다.

에이전트를 만들 때는 [GraphRAG](./graph-rag.md)나 Neo4j 같은 그래프 DB를 붙이는 순간 만납니다.

- **추출 prompt와 스키마**: 어떤 개체와 관계를 뽑게 할지 정합니다. 결과의 일관성이 여기서 갈립니다.
- **정규화 단계**: 합치는 기준이 약하면 길이 끊기고, 강하면 다른 개체가 섞입니다.
- **품질 점검**: 사람이 라벨한 청크 몇 개로 추출을 채점해 두어야 prompt나 모델을 바꿀 때 비교할 수 있습니다.

## 왜 필요한가

GraphRAG를 켜고 "김민수가 이끄는 팀이 관리하는 규정은 무엇인가요?"라고 물었는데 답이 비어 있다고 합시다. 검색 설정도, 그래프 DB도 문제가 없었습니다. 그래프를 열어 보니 한 청크에서는 팀 이름이 "인사팀", 다른 청크에서는 "HR팀", 또 다른 청크에서는 "인사부"로 뽑혀 노드 세 개가 되어 있었습니다. 김민수는 HR팀 노드에 붙어 있고 규정은 인사팀 노드에 붙어 있으니 두 홉 길이 이어지지 않습니다.

[지식 그래프](./knowledge-graph.md)에서는 세 쌍이 이미 있다고 두고 질의했습니다. [GraphRAG](./graph-rag.md)는 그 세 쌍을 LLM이 만든다는 점까지만 다뤘습니다. 이 글은 그 사이의 단계를 따라갑니다. 추출이 무엇을 내놓는지, 이름이 어디서 갈리는지, 결과가 쓸 만한지 어떻게 재는지입니다.

## 파이프라인

```text
청크 → 추출 → 정규화 → 저장 → 품질 점검
 │      │       │        │       └ 라벨한 청크로 트리플 precision/recall
 │      │       │        └ 노드·간선으로 그래프 DB나 파일에 기록
 │      │       └ "인사팀", "HR팀", "인사부"를 한 노드로 합침 (entity resolution)
 │      └ LLM(또는 전용 모델)이 개체와 관계를 뽑음. 필요하면 스키마를 같이 줌
 └ 청크마다 따로 처리
```

단계마다 실패하는 모양이 다릅니다. 추출은 빼먹거나 지어내고, 정규화는 못 합치거나 잘못 합치고, 저장은 형식이 어긋난 출력을 버립니다. 그래서 마지막 점검 단계가 따로 있습니다. 청크를 나누는 방법은 [청킹](./chunking.md)을 봅니다.

## 추출

### prompt로 뽑기

가장 흔한 방식은 청크와 지시문을 LLM에 주고 개체와 관계를 받는 것입니다. 받는 형식이 JSON이면 [구조화 출력](../trends/structured-output.md)으로 모양을 강제할 수 있습니다.

Microsoft GraphRAG(Edge 외, 2024)의 추출 prompt는 두 단계로 나뉩니다. 저장소의 `extract_graph` prompt를 보면 첫 단계에서 개체마다 이름, 유형, 설명(`entity_name`, `entity_type`, `entity_description`)을 뽑습니다. 둘째 단계에서는 그 개체들 중 분명히 관련된 쌍마다 출발, 도착, 관계 설명, 관계 강도(`source_entity`, `target_entity`, `relationship_description`, `relationship_strength`)를 뽑습니다. 논문은 개체와 관계를 하나의 구분자 목록으로 받는다고 적고, 의학이나 법률 같은 전문 분야에는 그 분야의 few-shot 예시를 권합니다. 관계에는 `MANAGES` 같은 유형 이름이 아니라 설명 문장이 붙는 점이 뒤의 스키마 절과 이어집니다.

한 번 뽑고 끝내면 놓치는 개체가 많아서 gleaning을 씁니다. 논문에 따르면 추출이 끝난 뒤 LLM에게 놓친 개체가 있는지 예/아니오로 묻고, 있다고 답하면 "지난 추출에서 많은 개체를 놓쳤다"고 알려 더 뽑게 합니다. 이 과정은 정해 둔 최대 횟수까지 반복합니다. 예/아니오 답은 logit bias를 100으로 주어 둘 중 하나로 강제한다고 합니다. 쓰는 이유는 청크 크기 때문입니다. 긴 청크는 호출 수가 줄지만, 논문 부록은 HotPotQA 표본에서 GPT-4가 600 token 청크에서 2,400 token 청크보다 거의 두 배의 개체 언급을 뽑았다고 보고합니다. 논문은 gleaning이 있으면 품질 하락 없이 큰 청크를 쓸 수 있다고 주장합니다. 저장소 설정에는 `max_gleanings`가 있고 2026년 11월 기준 코드의 기본값은 1입니다(청크 기본값은 크기 1,200, 오버랩 100 token이고 논문 실험은 600과 100이었습니다). 기본값은 버전마다 바뀔 수 있으니 저장소의 `defaults.py`를 확인하세요.

도구로는 두 가지를 볼 만합니다. 아래는 직접 설치해서 이름과 인자를 확인했습니다(langchain-experimental 0.4.2, neo4j-graphrag 1.6.1). 모델 호출은 실행하지 않았습니다.

```python
from langchain_experimental.graph_transformers import LLMGraphTransformer

transformer = LLMGraphTransformer(
    llm=llm,  # 구조화 출력을 지원하는 chat model
    allowed_nodes=["Team", "Person", "Rule"],
    allowed_relationships=[("Person", "LEADS", "Team"), ("Team", "MANAGES", "Rule")],
    strict_mode=True,
)
graph_docs = transformer.convert_to_graph_documents(documents)  # Document 목록
```

`allowed_nodes`와 `allowed_relationships`는 비워 두면 모든 유형을 허용하고, `strict_mode`가 기본 True라서 허용 목록에 없는 결과는 걸러집니다. `node_properties`, `relationship_properties`, `additional_instructions`, `prompt`도 받습니다. 설치하면 이 패키지가 더 이상 유지보수되지 않는다는 경고(sunset)가 나오므로 새 프로젝트에 쓸지는 따로 판단합니다.

Neo4j의 `neo4j-graphrag` 패키지는 `SimpleKGPipeline`이 청크 나누기, 추출, 정규화, 저장을 한 번에 묶습니다. 1.6.1에서 확인한 인자는 다음과 같습니다.

| 인자 | 하는 일 |
| --- | --- |
| `llm`, `driver`, `embedder` | 추출용 LLM, Neo4j 연결, 청크 임베딩 |
| `entities`, `relations`, `potential_schema` | 개체 유형, 관계 유형, (출발, 관계, 도착) 허용 조합 |
| `enforce_schema` | 기본 `"NONE"`이면 스키마를 줘도 강제하지 않고, `"STRICT"`이면 검증 |
| `on_error` | 기본 `"IGNORE"`이면 추출이 실패한 청크를 건너뜀 |
| `perform_entity_resolution` | 기본 True이면 같은 label과 이름의 개체를 합침 |

공식 문서(current)는 `schema` 인자와 스키마 자동 추출을 설명하는데 이 이름이 1.6.1 설치본의 인자와 다릅니다. 버전에 따라 인자가 다르니 쓰는 버전의 문서를 확인하세요. 기본값 `on_error="IGNORE"`는 형식이 틀린 출력 때문에 청크가 말없이 빠진다는 뜻이어서 빠진 청크 수를 세어 두는 편이 좋습니다.

### 전용 추출 모델

청크마다 큰 LLM을 부르는 비용이 부담이면 추출만 하는 작은 모델이 있습니다. 논문 초록으로 확인한 설명은 한 줄씩입니다.

- **GLiNER**(Zaratiana 외, arXiv 2311.08526): 양방향 트랜스포머 인코더로 어떤 유형의 개체든 찾도록 학습한 작은 NER 모델입니다. token을 하나씩 생성하지 않고 개체를 병렬로 뽑으며, zero-shot 벤치마크에서 ChatGPT와 파인튜닝한 LLM보다 낫다고 보고합니다. 개체를 뽑는 모델이라 관계는 다른 단계가 맡아야 합니다. 평가 방식은 [개체명 인식](../nlp/ner.md)을 봅니다.
- **REBEL**(Huguet Cabot & Navigli, EMNLP Findings 2021): BART 기반 seq2seq 모델로 글에서 관계 세 쌍을 end-to-end로 생성합니다. 200개가 넘는 관계 유형을 다루고 여러 관계 추출 벤치마크에서 최고 성능을 보고했습니다.

두 모델 모두 학습 때 본 문서와 유형에서 보고된 점수이므로, 내 문서에서의 성능은 뒤의 품질 점검 방식으로 따로 재야 합니다.

### 파인튜닝 사례 (NVIDIA)

NVIDIA Technical Blog의 "Insights, Techniques, and Evaluation for LLM-Driven Knowledge Graphs"(2024년 12월 16일)는 트리플 추출용으로 LLM을 파인튜닝한 사례를 소개합니다. 글에 적힌 내용은 이렇습니다.

- Llama-3 70B NIM 모델에 상세한 prompt를 주고 청크에서 트리플을 뽑게 했더니 대체로 잘 됐지만 일부 출력이 부정확했습니다.
- 그래서 더 작은 Llama3-8B를 NVIDIA NeMo Framework와 LoRA로 파인튜닝했습니다. 학습 데이터는 Mixtral-8x7B가 만든 트리플입니다. 양은 글에 나오지 않습니다.
- 추출 prompt에 구두점 정규화와 개체 표기 일관성 지시를 넣고, 출력 파싱을 보강하고, 형식이 깨진 출력은 다시 요청하는 방법을 더했습니다.
- 뉴스 문서 100개로 비교한 그림에서 파인튜닝한 8B와 이런 방법을 합친 쪽이 정확도 98%, 비교 모델이 54%로 나옵니다.

읽을 때 주의할 점이 있습니다. accuracy를 어떻게 정의했는지, precision과 recall이 얼마인지 글에 없습니다. 본문은 비교 모델을 Llama-3 70B라고 쓰는데 그림 설명에는 Llama2-70b라고 적혀 있어서 어느 쪽인지 원문에서 확인해야 합니다. 이 숫자를 내 문서의 기대치로 쓰지 말고, "작은 모델을 파인튜닝해 추출 비용을 줄이는 길도 있다" 정도로 읽고 같은 점검 방식으로 내 데이터에서 재야 합니다.

## 스키마 주도 추출과 자유 추출

스키마(온톨로지)를 주면 모델이 뽑을 수 있는 개체와 관계 유형이 정해집니다. 안 주면 모델이 알아서 이름을 붙입니다. 같은 두 문장으로 비교해 봅니다.

```text
청크: "인사팀은 연차 규정을 관리합니다. 김민수 팀장은 재무팀과 협의해 출장비 한도를 정했습니다."
```

| | 자유 추출 | 스키마 주도 (Person, Team, Rule / LEADS, MANAGES) |
| --- | --- | --- |
| 결과 | (인사팀, 관리한다, 연차 규정), (김민수, 협의했다, 재무팀), (김민수, 정했다, 출장비 한도) | (인사팀, MANAGES, 연차 규정) |
| 다른 청크의 같은 의미 | "담당한다", "운영한다", "관리함" 등 이름이 갈릴 수 있음 | 항상 MANAGES |
| 대가 | 같은 관계를 부르는 이름이 여럿이라 질의가 어려움 | 허용 목록에 없는 협의 관계와 출장비 한도는 버려짐 |

일관성을 얻는 대신 놓치는 것이 생깁니다. 스키마에 없던 사실이 질문에 나중에 필요해져도 이미 그래프에 없습니다. 그래서 처음에는 청크 몇십 개를 자유 추출로 돌려 어떤 유형이 나오는지 보고 허용 목록을 정하는 순서가 안전합니다. GraphRAG 자체도 개체 유형 목록(`entity_types`)은 설정으로 받고, 2026년 11월 기준 저장소 기본값은 organization, person, geo, event입니다. 반면 관계는 앞에서 본 대로 유형 이름 없이 설명 문장으로 둡니다. 스키마를 규모에 맞게 쓰려는 연구로 EDC(Zhang & Soh, EMNLP 2024)가 있습니다. 먼저 자유롭게 뽑고(Extract), 관계의 정의를 쓰게 하고(Define), 스키마에 맞춰 정리하는(Canonicalize) 세 단계이고, 스키마가 큰 경우에는 관련 있는 항목만 검색해서 prompt에 넣습니다.

## 엔티티 정규화

### 숫자로 보기

청크 3개에서 트리플 6개가 나왔다고 합시다.

```text
청크1: (인사팀, 관리한다, 연차 규정)   (인사팀, 관리한다, 휴직 규정)
청크2: (김민수, 이끈다, HR팀)           (HR팀, 보고한다, 경영지원본부)
청크3: (인사부, 관리한다, 복지 규정)   (인사부, 보고한다, 경영지원본부)
```

정규화 전에는 노드가 8개입니다(인사팀, HR팀, 인사부, 김민수, 연차 규정, 휴직 규정, 복지 규정, 경영지원본부). 출발 노드의 도착이 다음 간선의 출발과 같은 두 홉 경로는 김민수 → HR팀 → 경영지원본부 하나뿐입니다. 김민수에서 두 홉으로 닿는 규정은 0개입니다.

인사팀, HR팀, 인사부를 한 노드 "인사팀"으로 합치면 이렇게 바뀝니다. (인사팀, 보고한다, 경영지원본부)가 두 번 나와 간선 하나로 겹치고, 간선은 5개가 됩니다.

| | 노드 | 간선 | 두 홉 경로 | 김민수에서 두 홉으로 닿는 규정 |
| --- | --- | --- | --- | --- |
| 정규화 전 | 8 | 6 | 1 | 0 |
| 정규화 후 | 6 | 5 | 4 | 3 (연차, 휴직, 복지) |

같은 6개 트리플인데 이름만 합쳤더니 질문에 답하는 경로가 0에서 3으로 늘었습니다. 두 홉 경로 수는 1에서 4가 됩니다. 이 숫자는 이 장난감 예에서 직접 센 것이고, 실제 그래프에서는 오염이 더 넓게 퍼집니다.

### Microsoft GraphRAG는 어떻게 합치는가

GraphRAG는 title과 type이 같은 개체를 합칩니다. 공식 문서의 색인 데이터 흐름에 따르면 합칠 때 설명들을 배열로 모으고, LLM이 그 설명들의 고유한 정보를 담은 짧은 요약을 씁니다. 출발과 도착이 같은 관계도 같은 방식으로 합쳐집니다. 논문 3.1.3절은 개체 매칭에 정확한 문자열 일치를 썼고, 약간의 prompt나 코드 수정으로 느슨한 매칭도 쓸 수 있다고 적습니다. 위 예의 "인사팀"과 "HR팀"은 문자열이 달라서 이 기본 방식으로는 합쳐지지 않습니다. 논문은 중복 개체가 있어도 이후 단계에서 보통 같은 커뮤니티로 묶여 요약되므로 GraphRAG가 중복에 비교적 강하다고 설명합니다. 전체를 묻는 글로벌 검색에는 그럴 수 있지만, 위 예처럼 특정 개체에서 출발해 간선을 따라가는 질문은 노드가 갈라지면 길이 끊깁니다. 이 부분은 논문이 보인 결과가 아니라 위 계산에서 나온 추론입니다.

### 방법 비교

| 방법 | 동작 | 장점 | 단점 | 확인한 출처 |
| --- | --- | --- | --- | --- |
| 이름 문자열 일치 | label(유형)과 이름이 같으면 합침 | 싸고 결과가 예측 가능 | "HR팀"과 "인사팀"을 못 잇습니다 | GraphRAG 논문, `SinglePropertyExactMatchResolver` |
| 유사 문자열 | Levenshtein 거리가 가까운 이름을 합침 | 오타와 표기 차이에 강하고 빠름 | 정밀도가 떨어질 수 있음. 철자가 다른 약어는 못 잡음 | Neo4j 문서의 `FuzzyMatchResolver`(RapidFuzz) |
| 임베딩 유사도 | 이름 임베딩의 코사인이 가까우면 합침 | 의미가 가까운 표현을 잡음 | 임계값을 직접 정해야 하고 가까운데 다른 개체가 섞일 수 있음 | Neo4j 문서의 `SpaCySemanticMatchResolver` |
| 임베딩 후보 + LLM 확인 | 임베딩으로 후보를 좁히고 LLM이 맥락을 보고 고름 | 맥락을 볼 수 있어 오탐이 줄 수 있음 | 호출 비용 | EDC 논문(관계 표현에 대해) |
| 추출 prompt에서 통일 | 뽑을 때 "같은 것은 한 이름으로"라고 지시 | 후처리가 필요 없음 | 청크 사이의 일관성은 보장 못함 | NVIDIA 블로그 |

Neo4j 문서의 퍼지와 시맨틱 resolver는 문서(current)에서 확인했으며 1.6.1 설치본에는 없었습니다. 정확 일치 resolver만 설치본에서 확인했고, 문서는 이 resolver들이 KG writer가 만든 노드를 교체한다고 설명합니다. EDC가 임베딩 후보와 LLM 확인을 한 대상은 개체가 아니라 관계 표현이고, 개체 중복 제거는 그 논문이 향후 과제로 남겼습니다. NVIDIA 글은 prompt에 America, USA, US, United States를 같은 노드로 매핑하라고 지시하되 추가 검증이 필요할 수 있다고 적었습니다.

## 품질 점검

추출을 바꿀 때마다 눈으로 훑어서는 비교할 수 없으므로 사람이 라벨한 청크 몇 개를 정답으로 둡니다. 청크 2개에 사람이 쓴 정답 트리플이 5개이고, 추출기가 6개를 냈고, 그중 4개가 정답과 같았다고 합시다.

```text
precision = 일치 / 추출한 수 = 4 / 6 = 0.667
recall    = 일치 / 정답 수   = 4 / 5 = 0.8
F1        = 2 x 0.667 x 0.8 / (0.667 + 0.8) = 0.727
```

[개체명 인식](../nlp/ner.md)의 개체 단위 채점과 같은 식이고, 세는 단위가 이름 하나에서 (출발, 관계, 도착) 세 칸으로 바뀐 것입니다. 세 칸이 모두 같아야 일치로 칩니다. 코드는 이렇게 됩니다.

```python
gold = {("인사팀","관리한다","연차 규정"), ("인사팀","관리한다","휴직 규정"),
        ("김민수","이끈다","인사팀"), ("인사팀","보고한다","경영지원본부"),
        ("연차 규정","적용된다","전 직원")}
pred = {("인사팀","관리한다","연차 규정"), ("인사팀","관리한다","휴직 규정"),
        ("김민수","이끈다","인사팀"), ("인사팀","보고한다","경영지원본부"),
        ("경영지원본부","보고한다","인사팀"), ("인사팀","관리한다","복지 규정")}
tp = len(gold & pred)
precision, recall = tp / len(pred), tp / len(gold)   # 0.667, 0.8
```

여기서 틀린 2개와 놓친 1개는 모양이 다릅니다. (경영지원본부, 보고한다, 인사팀)은 방향이 뒤집힌 오류이고, (연차 규정, 적용된다, 전 직원)은 놓친 사실입니다. (인사팀, 관리한다, 복지 규정)은 원문에는 있는데 라벨러가 빠뜨렸을 수 있습니다. 이런 것은 precision을 실제보다 낮게 만듭니다. 틀린 항목은 한 번씩 읽어서 추출 오류인지 라벨 누락인지 가려야 합니다.

비교하기 전에 이름을 같은 방식으로 정규화해 둡니다. 정답이 "인사팀"이고 추출이 "HR팀"이면 같은 사실이어도 불일치로 셉니다. 정규화 품질이 점수에 섞이니, 개체 단위 F1과 트리플 단위 F1을 따로 적어 두면 문제가 개체를 못 찾는 쪽인지 관계를 틀리는 쪽인지 갈립니다. 트리플이 맞으려면 두 개체가 모두 맞아야 하므로 같은 추출기라면 보통 개체 F1보다 트리플 F1이 낮게 나옵니다. 점수를 읽는 법은 [검색 지표](../evaluation/retrieval-metrics.md)의 precision, recall과 같습니다.

### LLM 심판으로 채점할 때

트리플이 많으면 [LLM 심판](../evaluation/llm-judge.md)에게 "이 트리플을 원문이 뒷받침하는가"를 묻고 싶어집니다. 몇 가지 한계가 있습니다.

- 심판은 보통 주어진 트리플을 판정하므로 precision에 가깝고, 놓친 사실(recall)은 따로 정답이 없으면 못 잽니다.
- 그럴듯한 트리플을 원문이 암시만 해도 맞다고 하는 경향이 있을 수 있어서 사람이 라벨한 표본과 먼저 비교해 일치도를 잽니다.
- 추출한 모델과 같은 계열이 채점하면 자기 출력에 후할 수 있습니다. 이 편향은 LLM 심판 문서의 self-enhancement bias에 정리되어 있습니다.

## 비용

추출은 청크마다 LLM을 한 번 이상 부르고, gleaning을 켜면 청크마다 호출이 더 듭니다. 색인 전체 비용은 [GraphRAG](./graph-rag.md)의 색인 비용에서 보았으니 여기서는 다시 계산하지 않습니다. 이 글에서 새로 생기는 것은 정규화 비용입니다. 문자열 일치는 거의 공짜이고, 임베딩 후보에 LLM 확인을 붙이면 후보 쌍 수만큼 호출이 늘어납니다. 전용 모델이나 파인튜닝한 작은 모델은 이 호출 단가를 낮추는 쪽입니다.

## 정리

1. 이름이 갈리면 다중 홉 경로가 끊김
   - 청크 3개, 트리플 6개 예에서 정규화 전 노드 8개, 두 홉 경로 1개, 김민수에서 닿는 규정 0개. 정규화 후 노드 6개, 경로 4개, 규정 3개
   - Microsoft GraphRAG는 title과 type이 같은 개체만 합침(논문은 정확한 문자열 일치). 철자가 다른 "HR팀"과 "인사팀"은 직접 합쳐야 함
2. 추출 점수는 트리플 단위로 채점
   - 정답 5개, 추출 6개, 일치 4개이면 precision 0.667, recall 0.8. 라벨에 없는 사실은 오탐으로 세어져 precision이 낮게 나올 수 있음
   - LLM 심판은 뽑힌 트리플의 근거를 보는 데 맞고 놓친 사실은 못 잡음
3. 스키마는 일관성과 누락의 맞교환
   - LangChain `LLMGraphTransformer`는 `strict_mode` 기본 True라 `allowed_nodes`, `allowed_relationships` 밖의 결과를 버림
   - Neo4j `SimpleKGPipeline` 1.6.1은 `enforce_schema` 기본 `"NONE"`이라 스키마를 줘도 강제하지 않음

## 퀴즈

<Quiz items={[
  {ask: '"인사팀", "HR팀", "인사부"가 각각 다른 노드로 남은 그래프에서 "김민수가 이끄는 팀이 관리하는 규정은?"을 간선을 따라가 답하면 어떻게 됩니까? (김민수는 HR팀에, 규정들은 인사팀과 인사부에 붙어 있음)', opts: ['세 규정을 모두 찾는다', '경로가 끊겨 규정을 찾지 못한다', '인사팀에 붙은 규정만 찾는다'], ans: 1, why: '김민수가 붙은 HR팀 노드에서 규정으로 가는 간선이 없습니다. 노드가 갈라지면 사실은 모두 그래프에 있어도 길이 이어지지 않습니다.'},
  {ask: 'LLM 심판에게 추출된 트리플 100개를 하나씩 "원문이 뒷받침하는가"로 채점시켰더니 98개가 맞다고 나왔습니다. 이 숫자는 무엇을 말합니까?', opts: ['추출의 precision에 가까운 값이고 놓친 사실은 반영되지 않는다', '추출의 recall까지 포함한 전체 품질이다', '추출기가 원문의 사실을 98% 담았다는 뜻이다'], ans: 0, why: '심판은 뽑힌 트리플만 보므로 뽑히지 않은 사실은 점수에 들어가지 않습니다. 사실이 절반만 뽑혔어도 이 값은 높을 수 있어서, recall은 사람이 라벨한 정답으로 따로 잽니다.'},
]} />

<details>
<summary>더 깊이: 확인한 출처와 확인하지 못한 것</summary>

- GraphRAG 저장소의 prompt 파일과 `defaults.py`는 2026년 11월에 읽었고 코드 위치와 기본값은 바뀔 수 있습니다. 공식 설정 문서는 `max_gleanings`와 청크 크기의 기본값을 적지 않고 코드의 `defaults.py`에 있다고 안내합니다.
- GraphRAG 문서의 색인 데이터 흐름에는 gleaning과 관계 강도가 나오지 않고, 이 둘은 논문과 저장소 prompt에서 확인했습니다.
- LangChain 문서 사이트는 주소가 옮겨져서 `LLMGraphTransformer`는 설치한 패키지의 시그니처와 docstring으로 확인했습니다. 모델 호출은 하지 않고 가짜 chat model로 생성자만 만들어 보았습니다.
- Neo4j 문서(current)는 `schema` 인자와 퍼지·시맨틱 resolver를 설명하지만, PyPI에서 설치된 1.6.1은 `entities`, `relations`, `potential_schema`와 정확 일치 resolver만 갖고 있었습니다. 문서가 더 새 버전을 가리키는 것으로 보이나 확인하지 못했습니다.
- 개체 정규화에서 임베딩으로 후보를 좁히고 LLM이 확인하는 방식은 EDC의 관계 정리에서만 확인했습니다. 개체 쪽의 구체적 방법과 수치는 확인하지 못해 쓰지 않았습니다.
- 개체 단위 F1과 트리플 단위 F1의 관계("보통 트리플이 낮다")는 정의에서 나온 설명이고 측정값은 아닙니다.

개체와 관계를 세 쌍으로 적는 법은 [지식 그래프](./knowledge-graph.md), 커뮤니티 요약과 검색은 [GraphRAG](./graph-rag.md), 출력 모양을 강제하는 방법은 [구조화 출력](../trends/structured-output.md)입니다.

참고 자료

- Darren Edge 외, From Local to Global: A Graph RAG Approach to Query-Focused Summarization (2024). https://arxiv.org/abs/2404.16130
- Microsoft, GraphRAG 문서(색인 데이터 흐름, 설정). https://microsoft.github.io/graphrag/ , 저장소: https://github.com/microsoft/graphrag
- Bowen Zhang, Harold Soh, Extract, Define, Canonicalize, EMNLP 2024. https://arxiv.org/abs/2404.03868
- Urchade Zaratiana 외, GLiNER (2023). https://arxiv.org/abs/2311.08526
- Pere-Lluís Huguet Cabot, Roberto Navigli, REBEL, Findings of EMNLP 2021. https://aclanthology.org/2021.findings-emnlp.204/
- Neo4j, neo4j-graphrag Python 문서(KG Builder). https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html
- LangChain, `langchain-experimental`의 `LLMGraphTransformer` (PyPI 0.4.2에서 확인)
- NVIDIA Technical Blog, Insights, Techniques, and Evaluation for LLM-Driven Knowledge Graphs (2024-12-16). https://developer.nvidia.com/blog/insights-techniques-and-evaluation-for-llm-driven-knowledge-graphs/

</details>
