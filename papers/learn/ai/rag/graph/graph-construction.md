---
title: 그래프 자동 구축 (LLM 추출, entity resolution)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import GraphConstructionProblem from '@site/src/components/viz/rag/r5/GraphConstructionProblem';
import GraphConstructionMerge from '@site/src/components/viz/rag/r5/GraphConstructionMerge';
import Term from '@site/src/components/Term';

그래프 자동 구축은 문서 <Term>청크</Term>에서 <Term>LLM</Term>이 개체와 관계를 뽑고, 같은 것을 가리키는 이름을 하나로 합쳐 [지식 그래프](./knowledge-graph.md)로 저장하는 과정입니다. 이름을 합치는 일이 entity resolution(개체 정규화)입니다.

<Term>에이전트</Term>를 만들 때는 [GraphRAG](./graph-rag.md)나 Neo4j 같은 그래프 DB를 붙이는 순간 필요해집니다.

- **추출 <Term>prompt</Term>와 스키마**: 어떤 개체와 관계를 뽑게 할지 정합니다. 결과의 일관성이 여기서 갈립니다.
- **정규화 단계**: 합치는 기준이 약하면 길이 끊기고, 강하면 다른 개체가 섞입니다.
- **품질 점검**: 사람이 라벨한 청크 몇 개로 추출을 채점해 두어야 prompt나 모델을 바꿀 때 비교할 수 있습니다.

## 문제점

<Term>GraphRAG</Term>를 켜고 "김민수가 이끄는 팀이 관리하는 규정은 무엇인가요?"라고 물었는데 답이 비어 있다고 합시다. 검색 설정도, 그래프 DB도 문제가 없었습니다. 그래프를 열어 보니 한 청크에서는 팀 이름이 "인사팀", 다른 청크에서는 "HR팀", 또 다른 청크에서는 "인사부"로 뽑혀 노드 세 개가 되어 있었습니다. 김민수는 HR팀 노드에 붙어 있고 규정은 인사팀 노드에 붙어 있으니 두 <Term>홉</Term> 길이 이어지지 않습니다.

청크는 문서를 잘라 놓은 조각이고, 노드는 그래프의 점(개체 하나)입니다. 아래 그림 위쪽은 청크 셋이고 LLM이 청크마다 따로 읽어 세 쌍을 뽑습니다. 가운데는 그 세 쌍이 쌓인 그래프, 아래쪽은 질문이 이 그래프에서 어디까지 가는지입니다.

<GraphConstructionProblem />

그래서 추출 뒤에 이름을 합치는 단계가 필요합니다. 같은 개체를 가리키는 이름을 한 노드로 모읍니다. 아래에서는 세 쌍(<Term>트리플</Term>이라고도 부릅니다)을 뽑는 단계, 이름을 합치는 단계, 결과가 쓸 만한지 재는 방법을 차례로 따라갑니다. 어떤 종류의 개체와 관계를 둘지는 [온톨로지 설계](./ontology-design.md)에서, 추출 방법을 고르는 기준과 도구 지도는 [엔티티·관계 추출](./entity-extraction.md)에서 먼저 봅니다.

## 파이프라인

```text
청크 → 추출 → 정규화 → 저장 → 품질 점검
 │      │       │        │       └ 라벨한 청크로 트리플 precision/recall
 │      │       │        └ 노드·간선으로 그래프 DB나 파일에 기록
 │      │       └ "인사팀", "HR팀", "인사부"를 한 노드로 합침 (entity resolution)
 │      └ LLM(또는 전용 모델)이 개체와 관계를 뽑음. 필요하면 스키마를 같이 줌
 └ 청크마다 따로 처리
```

단계마다 실패하는 모양이 다릅니다. 추출은 빼먹거나 지어내고, 정규화는 못 합치거나 잘못 합치고, 저장은 형식이 어긋난 출력을 버립니다. 그래서 마지막 점검 단계가 따로 있습니다. 청크를 나누는 방법은 [청킹](../chunking.md)을 봅니다.

## 추출

### prompt로 뽑기

청크와 지시문을 LLM에 주고 개체와 관계를 받는 방식이 가장 흔합니다. 받는 형식이 JSON이면 [구조화 출력](../../agent/structured-output.md)으로 모양을 강제할 수 있습니다.

Microsoft GraphRAG(Edge 외, 2024)의 추출 prompt는 두 단계로 나뉩니다. 저장소의 `extract_graph` prompt를 보면 첫 단계에서 개체마다 이름, 유형, 설명(`entity_name`, `entity_type`, `entity_description`)을 뽑습니다. 둘째 단계에서는 그 개체들 중 분명히 관련된 쌍마다 출발, 도착, 관계 설명, 관계 강도(`source_entity`, `target_entity`, `relationship_description`, `relationship_strength`)를 뽑습니다. 논문은 개체와 관계를 하나의 구분자 목록으로 받는다고 적고, 의학이나 법률 같은 전문 분야에는 그 분야의 <Term>few-shot</Term> 예시를 권합니다. 관계에는 `MANAGES` 같은 유형 이름이 아니라 설명 문장이 붙는 점이 뒤의 스키마 절과 이어집니다.

한 번 뽑고 끝내면 놓치는 개체가 많아서 <Term>gleaning</Term>을 씁니다. 논문에 따르면 추출이 끝난 뒤 LLM에게 놓친 개체가 있는지 예/아니오로 묻고, 있다고 답하면 "지난 추출에서 많은 개체를 놓쳤다"고 알려 더 뽑게 합니다. 이 과정은 정해 둔 최대 횟수까지 반복합니다. 예/아니오 답은 <Term>logit bias</Term>(특정 <Term>token</Term>이 나올 점수를 미리 올려 두는 API 옵션)를 100으로 주어 둘 중 하나로 강제한다고 합니다. gleaning을 쓰는 이유는 청크 크기 때문입니다. 긴 청크는 호출 수가 줄지만, 논문 부록은 HotPotQA 표본에서 GPT-4가 600 token 청크에서 2,400 token 청크보다 거의 두 배의 개체 언급을 뽑았다고 보고합니다. 논문은 gleaning이 있으면 품질 하락 없이 큰 청크를 쓸 수 있다고 주장합니다. 저장소 설정에는 `max_gleanings`가 있고 2026년 11월 기준 코드의 기본값은 1입니다(청크 기본값은 크기 1,200, <Term>오버랩</Term> 100 token이고 논문 실험은 600과 100이었습니다). 기본값은 버전마다 바뀔 수 있으니 저장소의 `defaults.py`를 확인하세요.

도구는 뒤의 [도구 비교](#도구-비교)에서 한꺼번에 봅니다. 여기서는 스키마를 가장 세밀하게 받는 Neo4j의 `SimpleKGPipeline`(neo4j-graphrag 1.24.0)을 예로 봅니다. 직접 설치해 인자 목록과 스키마 검증까지 확인했고 모델 호출은 하지 않았습니다.

```python
from neo4j_graphrag.experimental.pipeline.kg_builder import SimpleKGPipeline

kg = SimpleKGPipeline(
    llm=llm, driver=driver, embedder=embedder,
    schema={
        "node_types": ["Person", "Team", "Rule"],
        "relationship_types": ["LEADS", "MANAGES"],
        "patterns": [("Person", "LEADS", "Team"), ("Team", "MANAGES", "Rule")],
        "additional_node_types": False,   # 스키마에 없는 노드 유형은 걸러냄
    },
    from_file=False,                      # 파일 대신 text를 넣을 때
)
```

| 인자 | 하는 일 |
| --- | --- |
| `llm`, `driver`, `embedder` | 추출용 LLM, Neo4j 연결, 청크 <Term>임베딩</Term> |
| `schema` | 기본값(`None`)은 `"EXTRACTED"`와 같고, LLM이 입력 글에서 스키마를 한 번 뽑아 모든 청크에 같은 안내로 씀. `"FREE"`는 스키마 없이 추출. 위처럼 dict나 `GraphSchema`로 직접 줄 수도 있음 |
| `additional_node_types` 등 | `schema` dict 안에 둠. 문서에 따르면 스키마는 안내일 뿐이라 기본은 스키마 밖의 결과도 그래프에 남기고, `False`로 두면 걸러냄 |
| `on_error` | 기본 `"IGNORE"`이면 추출이 실패한 청크를 건너뜀 |
| `perform_entity_resolution` | 기본 True이면 같은 label과 이름의 노드를 합침 |

`entities`, `relations`, `potential_schema`는 1.7.1부터 deprecated이고 `schema`로 대체됐습니다. 1.6.1에는 `enforce_schema` 인자가 있었지만 1.24.0 시그니처에는 없습니다. 버전을 올릴 때는 쓰는 버전의 시그니처를 먼저 확인하세요. 기본값 `on_error="IGNORE"`는 형식이 틀린 출력 때문에 청크가 말없이 빠진다는 뜻이어서 빠진 청크 수를 세어 두는 편이 좋습니다.

LangChain의 `LLMGraphTransformer`는 `langchain-experimental`에 들어 있습니다. 이 패키지는 2026년 5월에 저장소가 아카이브됐고 LangChain이 sunset을 공지했습니다([#87](https://github.com/langchain-ai/langchain-experimental/issues/87)). 새 프로젝트의 기준으로 삼기 어려워 이 글에서는 다루지 않습니다.

### 전용 추출 모델

청크마다 큰 LLM을 부르는 비용이 부담이면 추출만 하는 작은 모델이 있습니다. 논문 초록으로 확인한 설명은 한 줄씩입니다.

- **GLiNER**(Zaratiana 외, arXiv 2311.08526): 양방향 <Term>트랜스포머</Term> 인코더로 어떤 유형의 개체든 찾도록 학습한 작은 <Term k="개체명 인식">NER</Term>(개체명 인식) 모델입니다. token을 하나씩 생성하지 않고 개체를 병렬로 뽑으며, <Term>zero-shot</Term> <Term>벤치마크</Term>에서 ChatGPT와 파인튜닝한 LLM보다 낫다고 보고합니다. 개체를 뽑는 모델이라 관계는 다른 단계가 맡아야 합니다. 평가 방식은 [개체명 인식](../../nlp/ner.md)을 봅니다.
- **REBEL**(Huguet Cabot & Navigli, EMNLP Findings 2021): BART 기반 seq2seq 모델(글을 받아 글을 내놓는 모델)로 글에서 관계 세 쌍을 end-to-end로 생성합니다. 200개가 넘는 관계 유형을 다루고 여러 관계 추출 벤치마크에서 최고 성능을 보고했습니다.

두 모델 모두 학습 때 본 문서와 유형에서 보고된 점수이므로, 내 문서에서의 성능은 뒤의 품질 점검 방식으로 따로 재야 합니다.

### 파인튜닝 사례 (NVIDIA)

NVIDIA Technical Blog의 "Insights, Techniques, and Evaluation for LLM-Driven Knowledge Graphs"(2024년 12월 16일)는 트리플 추출용으로 LLM을 파인튜닝한 사례를 소개합니다. 글에 적힌 내용은 이렇습니다.

- Llama-3 70B NIM 모델에 상세한 prompt를 주고 청크에서 트리플을 뽑게 했더니 대체로 잘 됐지만 일부 출력이 부정확했습니다.
- 그래서 더 작은 Llama3-8B를 NVIDIA NeMo Framework와 <Term>LoRA</Term>(가중치 일부만 학습하는 파인튜닝 방식)로 파인튜닝했습니다. 학습 데이터는 Mixtral-8x7B가 만든 트리플입니다. 양은 글에 나오지 않습니다.
- 추출 prompt에 구두점 정규화와 개체 표기 일관성 지시를 넣고, 출력 파싱을 보강하고, 형식이 깨진 출력은 다시 요청하는 방법을 더했습니다.
- 뉴스 문서 100개로 비교한 그림에서 파인튜닝한 8B와 이런 방법을 합친 쪽이 정확도 98%, 비교 모델이 54%로 나옵니다.

읽을 때 주의할 점이 있습니다. accuracy를 어떻게 정의했는지, <Term k="정밀도">precision</Term>과 <Term k="재현율">recall</Term>이 얼마인지 글에 없습니다. 본문은 비교 모델을 Llama-3 70B라고 쓰는데 그림 설명에는 Llama2-70b라고 적혀 있어서 어느 쪽인지 원문에서 확인해야 합니다. 이 숫자를 내 문서의 기대치로 쓰지 말고, "작은 모델을 파인튜닝해 추출 비용을 줄이는 길도 있다" 정도로 읽고 같은 점검 방식으로 내 데이터에서 재야 합니다.

## 스키마 주도 추출과 자유 추출

스키마(<Term>온톨로지</Term>)를 주면 모델이 뽑을 수 있는 개체와 관계 유형이 정해집니다. 안 주면 모델이 알아서 이름을 붙입니다. 같은 두 문장으로 비교해 봅니다.

```text
청크: "인사팀은 연차 규정을 관리합니다. 김민수 팀장은 재무팀과 협의해 출장비 한도를 정했습니다."
```

| | 자유 추출 | 스키마 주도 (Person, Team, Rule / LEADS, MANAGES) |
| --- | --- | --- |
| 결과 | (인사팀, 관리한다, 연차 규정), (김민수, 협의했다, 재무팀), (김민수, 정했다, 출장비 한도) | (인사팀, MANAGES, 연차 규정) |
| 다른 청크의 같은 의미 | "담당한다", "운영한다", "관리함" 등 이름이 갈릴 수 있음 | 항상 MANAGES |
| 대가 | 같은 관계를 부르는 이름이 여럿이라 질의가 어려움 | 허용 목록에 없는 협의 관계와 출장비 한도는 버려짐 |

일관성을 얻는 대신 놓치는 것이 생깁니다. 스키마에 없던 사실이 질문에 나중에 필요해져도 이미 그래프에 없습니다. 그래서 처음에는 청크 몇십 개를 자유 추출로 돌려 어떤 유형이 나오는지 보고 허용 목록을 정하는 순서가 안전합니다. Neo4j의 `schema="EXTRACTED"`가 이 순서를 자동으로 해 주는 모드입니다. GraphRAG 자체도 개체 유형 목록(`entity_types`)은 설정으로 받고, 2026년 11월 기준 저장소 기본값은 organization, person, geo, event입니다. 반면 관계는 앞에서 본 대로 유형 이름 없이 설명 문장으로 둡니다. 스키마를 규모에 맞게 쓰려는 연구로 EDC(Zhang & Soh, EMNLP 2024)가 있습니다. 먼저 자유롭게 뽑고(Extract), 관계의 정의를 쓰게 하고(Define), 스키마에 맞춰 정리하는(Canonicalize) 세 단계이고, 스키마가 큰 경우에는 관련 있는 항목만 검색해서 prompt에 넣습니다.

## 엔티티 정규화

### 숫자로 보기

청크 3개에서 트리플 6개가 나왔다고 합시다.

```text
청크1: (인사팀, 관리한다, 연차 규정)   (인사팀, 관리한다, 휴직 규정)
청크2: (김민수, 이끈다, HR팀)           (HR팀, 보고한다, 경영지원본부)
청크3: (인사부, 관리한다, 복지 규정)   (인사부, 보고한다, 경영지원본부)
```

정규화 전에는 노드가 8개입니다(인사팀, HR팀, 인사부, 김민수, 연차 규정, 휴직 규정, 복지 규정, 경영지원본부). 출발 노드의 도착이 다음 간선의 출발과 같은 두 홉 경로는 김민수 → HR팀 → 경영지원본부 하나뿐입니다. 김민수에서 두 홉으로 도달하는 규정은 0개입니다.

인사팀, HR팀, 인사부를 한 노드 "인사팀"으로 합치면 노드는 8개에서 6개(8 - 2)가 됩니다. (인사팀, 보고한다, 경영지원본부)가 두 번 나와 간선 하나로 겹치므로 간선은 5개입니다. 두 홉 경로는 김민수 → 인사팀 → (연차 규정, 휴직 규정, 복지 규정, 경영지원본부)의 네 개이고 이 중 규정에 도달하는 것이 3개입니다. 아래 그림은 같은 트리플 6개로 합치기 전(위)과 합친 뒤(아래)를 그렸습니다.

<GraphConstructionMerge />

| | 노드 | 간선 | 두 홉 경로 | 김민수에서 두 홉으로 도달하는 규정 |
| --- | --- | --- | --- | --- |
| 정규화 전 | 8 | 6 | 1 | 0 |
| 정규화 후 | 6 | 5 | 4 | 3 (연차, 휴직, 복지) |

트리플은 그대로이고 이름만 합쳤을 뿐인데 질문에 답하는 경로가 생겼습니다. 이 숫자는 이 장난감 예에서 직접 센 것입니다. 실제 그래프에서는 갈라진 노드가 더 많아 끊기는 경로도 더 넓게 퍼집니다.

### Microsoft GraphRAG는 어떻게 합치는가

GraphRAG는 title과 type이 같은 개체를 합칩니다. 공식 문서의 색인 데이터 흐름에 따르면 합칠 때 설명들을 배열로 모으고, LLM이 그 설명들의 고유한 정보를 담은 짧은 요약을 씁니다. 출발과 도착이 같은 관계도 같은 방식으로 합쳐집니다. 논문 3.1.3절은 개체 매칭에 정확한 문자열 일치를 썼고, 약간의 prompt나 코드 수정으로 느슨한 매칭도 쓸 수 있다고 적습니다. 위 예의 "인사팀"과 "HR팀"은 문자열이 달라서 이 기본 방식으로는 합쳐지지 않습니다. 논문은 중복 개체가 있어도 이후 단계에서 보통 같은 <Term>커뮤니티</Term>로 묶여 요약되므로 GraphRAG가 중복에 비교적 강하다고 설명합니다. 전체를 묻는 <Term>글로벌 검색</Term>에는 그럴 수 있지만, 위 예처럼 특정 개체에서 출발해 간선을 따라가는 질문은 노드가 갈라지면 길이 끊깁니다. 이 부분은 논문이 보인 결과가 아니라 위 계산에서 나온 추론입니다.

### 방법 비교

| 방법 | 동작 | 장점 | 단점 | 확인한 출처 |
| --- | --- | --- | --- | --- |
| 이름 문자열 일치 | label(유형)과 이름이 같으면 합침 | 싸고 결과가 예측 가능 | "HR팀"과 "인사팀"을 못 잇습니다 | GraphRAG 논문, `SinglePropertyExactMatchResolver` |
| 유사 문자열 | Levenshtein 거리(글자를 몇 번 고쳐야 같아지는지)가 가까운 이름을 합침 | 오타와 표기 차이에 강하고 빠름 | 정밀도가 떨어질 수 있음. 철자가 다른 약어는 못 잡음 | Neo4j 문서의 `FuzzyMatchResolver`(RapidFuzz) |
| 임베딩 유사도 | 이름 임베딩의 <Term k="코사인 유사도">코사인</Term>이 가까우면 합침 | 의미가 가까운 표현을 잡음 | 임계값을 직접 정해야 하고 가까운데 다른 개체가 섞일 수 있음 | Neo4j 문서의 `SpaCySemanticMatchResolver` |
| 임베딩 후보 + LLM 확인 | 임베딩으로 후보를 좁히고 LLM이 맥락을 보고 고름 | 맥락을 볼 수 있어 오탐이 줄 수 있음 | 호출 비용 | EDC 논문(관계 표현에 대해) |
| 추출 prompt에서 통일 | 뽑을 때 "같은 것은 한 이름으로"라고 지시 | 후처리가 필요 없음 | 청크 사이의 일관성은 보장 못함 | NVIDIA 블로그 |

세 resolver(`SinglePropertyExactMatchResolver`, `FuzzyMatchResolver`, `SpaCySemanticMatchResolver`)는 neo4j-graphrag 1.24.0 설치본에서 클래스와 인자를 확인했습니다. 퍼지와 시맨틱은 기본 `similarity_threshold`가 0.8이고, 문서는 이 resolver들이 KG writer가 만든 노드를 교체한다고 설명합니다. EDC가 임베딩 후보와 LLM 확인을 한 대상은 개체가 아니라 관계 표현이고, 개체 중복 제거는 그 논문이 향후 과제로 남겼습니다. NVIDIA 글은 prompt에 America, USA, US, United States를 같은 노드로 매핑하라고 지시하되 추가 검증이 필요할 수 있다고 적었습니다.

## 도구 비교

위 단계(추출, 정규화, 저장)를 묶어 주는 도구가 여러 개입니다. 아래 수치는 2026-12-01에 GitHub에서 읽은 값입니다.

| 도구 | 최신 릴리스 | stars | 라이선스 | 한 줄 |
| --- | --- | --- | --- | --- |
| [LightRAG](https://github.com/HKUDS/LightRAG) | v1.5.8 (11/23) | 41k | MIT | 개체·관계 그래프를 만들고 두 단계로 검색하는 문서용 <Term>RAG</Term> |
| [Microsoft GraphRAG](https://github.com/microsoft/graphrag) | v3.3.0 (10/08) | 37k | MIT | 커뮤니티 요약까지 만드는 원조. README에 "largely in maintenance mode" |
| [Cognee](https://github.com/topoteretes/cognee) | v1.6.11 (11/26) | 34k | Apache-2.0 | agent의 장기 memory 플랫폼 |
| [Graphiti](https://github.com/getzep/graphiti) | PyPI 0.32.1 | 33k | Apache-2.0 | agent용 temporal 그래프 |
| [Neo4j LLM Graph Builder](https://github.com/neo4j-labs/llm-graph-builder) | v0.8.7 (07/23) | 5k | Apache-2.0 | 웹 UI로 문서를 올리면 그래프를 만들어 주는 no-code 도구 |
| [neo4j-graphrag](https://github.com/neo4j/neo4j-graphrag-python) | 1.24.0 (11/10) | 1.3k | 확인 못 함 | `SimpleKGPipeline`으로 파이프라인을 코드로 구성 |

stars는 쓰기 쉬운 정도나 추출 품질이 아니라 관심의 크기입니다. 도구마다 앞 단계를 어떻게 처리하는지는 이렇습니다. 설명서와 설치본의 시그니처로 확인했고 추출 모델은 호출하지 않았습니다.

| 도구 | 스키마 | 이름 합치기 | 저장 |
| --- | --- | --- | --- |
| LightRAG | 개체 유형을 prompt 안내로 줌(`entity_type_prompt_file`). gleaning 기본 1회, 출력은 기본 구분자 형식이고 `entity_extraction_use_json`으로 JSON 전환 | 추출 뒤 merge 단계에서 LLM이 설명을 요약. 직접 합치는 `merge_entities(source_entities, target_entity)`가 있음 | 기본 4종이 모두 인메모리(JSON, NanoVectorDB, NetworkX)로 README가 테스트용이라고 안내. Postgres, Neo4j, MongoDB, OpenSearch 등으로 교체 |
| GraphRAG | 개체 유형은 설정(`entity_types`), 관계는 설명 문장 | title과 type이 같은 개체. 논문은 정확한 문자열 일치 | 앞 절 참고 |
| neo4j-graphrag | `schema`가 `EXTRACTED` / `FREE` / 직접 지정(안내이고 기본은 강제 아님) | 정확 일치, 퍼지, 시맨틱 resolver 3종 | Neo4j |
| Graphiti | Pydantic으로 `entity_types`, `edge_types`, `edge_type_map`을 줌. `custom_extraction_instructions`도 받음 | 정확한 이름 일치 → MinHash/LSH 퍼지 → LLM 순(코드의 설명). 짧거나 단조로운 이름은 퍼지를 건너뛰고 LLM에 넘김 | Neo4j, FalkorDB, Amazon Neptune 등 |

Graphiti는 성격이 다릅니다. 문서 한 벌을 한꺼번에 색인하는 도구가 아니라 대화나 이벤트를 조각(episode) 단위로 계속 넣으면서 바뀐 부분만 반영하는 <Term>증분 갱신</Term>으로 그래프를 키웁니다. README에 따르면 새 사실이 기존 사실과 모순되면 옛 사실을 지우지 않고 무효 처리해서 "지금 무엇이 참인가"와 "그때 무엇이 참이었나"를 둘 다 물을 수 있습니다. 그래서 이 글의 단계에서 보면 정규화에 시간 축이 더해진 도구입니다. 추출과 중복 제거가 JSON <Term>구조화 출력</Term>에 의존해서 이를 잘 지키는 모델이 필요하다고 README가 안내합니다.

고르는 기준은 이렇습니다.

- **문서 묶음을 한 번 그래프로 만들어 질의할 때**: LightRAG를 먼저 봅니다. 새로 시작하는데 GraphRAG는 유지보수 모드라 우선순위가 낮습니다. 기본 저장소는 인메모리라 데이터가 커지면 저장소부터 바꿔야 합니다.
- **Neo4j를 이미 쓰거나 스키마와 resolver를 코드로 통제하고 싶을 때**: neo4j-graphrag입니다. 코드를 안 쓰고 감부터 잡으려면 LLM Graph Builder를 먼저 돌려 봅니다.
- **agent가 대화하며 기억을 쌓고 사실이 바뀌는 것까지 다뤄야 할 때**: Graphiti나 Cognee입니다. Cognee는 설명 문구만 확인했습니다.

이 비교는 기능과 설정을 읽은 것이고, 같은 문서를 넣어 추출 품질을 겨룬 결과가 아닙니다. 그런 벤치마크는 찾지 못했습니다. 후보를 둘로 좁힌 뒤에는 내 청크 몇십 개에 둘 다 돌려 아래 품질 점검 방식으로 트리플 <Term>F1</Term>을 비교하는 것이 가장 믿을 만합니다.

NVIDIA의 [txt2kg playbook](https://build.nvidia.com/playbooks/txt2kg/instructions)은 별도 모델이 아니라 워크플로입니다. 로컬 LLM에 스키마를 강제해 트리플을 뽑고 ArangoDB나 Neo4j에 저장하며, <Term>vLLM</Term> 경로의 기본 모델은 `Llama-3_3-Nemotron-Super-49B-v1_5-FP8`, Ollama 경로는 llama3.1:8b입니다. 위 파인튜닝 사례의 모델을 쓴다는 설명은 playbook에서 찾지 못했습니다.

## 품질 점검

추출을 바꿀 때마다 눈으로 훑어서는 비교할 수 없으므로 사람이 라벨한 청크 몇 개를 정답으로 둡니다. 청크 2개에 사람이 쓴 정답 트리플이 5개이고, 추출기가 6개를 냈고, 그중 4개가 정답과 같았다고 합시다.

```text
precision = 일치 / 추출한 수 = 4 / 6 = 0.667
recall    = 일치 / 정답 수   = 4 / 5 = 0.8
F1        = 2 x 0.667 x 0.8 / (0.667 + 0.8) = 1.067 / 1.467 = 0.727
```

F1은 precision과 recall을 하나로 묶은 값(<Term>조화평균</Term>)이라, 한쪽이 낮으면 다른 쪽이 높아도 크게 내려갑니다. [개체명 인식](../../nlp/ner.md)의 개체 단위 채점과 같은 식이고, 세는 단위가 이름 하나에서 (출발, 관계, 도착) 세 칸으로 바뀐 것입니다. 세 칸이 모두 같아야 일치로 칩니다. 코드는 이렇게 됩니다.

```python
gold = {("인사팀","관리한다","연차 규정"), ("인사팀","관리한다","휴직 규정"),
        ("김민수","이끈다","인사팀"), ("인사팀","보고한다","경영지원본부"),
        ("연차 규정","적용된다","전 직원")}
pred = {("인사팀","관리한다","연차 규정"), ("인사팀","관리한다","휴직 규정"),
        ("김민수","이끈다","인사팀"), ("인사팀","보고한다","경영지원본부"),
        ("경영지원본부","보고한다","인사팀"), ("인사팀","관리한다","복지 규정")}
tp = len(gold & pred)
precision, recall = tp / len(pred), tp / len(gold)
```

여기서 틀린 2개와 놓친 1개는 모양이 다릅니다. (경영지원본부, 보고한다, 인사팀)은 방향이 뒤집힌 오류이고, (연차 규정, 적용된다, 전 직원)은 놓친 사실입니다. (인사팀, 관리한다, 복지 규정)은 원문에는 있는데 라벨러가 빠뜨렸을 수 있습니다. 이런 것은 precision을 실제보다 낮게 만듭니다. 틀린 항목은 한 번씩 읽어서 추출 오류인지 라벨 누락인지 가려야 합니다.

비교하기 전에 이름을 같은 방식으로 정규화해 둡니다. 정답이 "인사팀"이고 추출이 "HR팀"이면 같은 사실이어도 불일치로 셉니다. 정규화 품질이 점수에 섞이니, 개체 단위 F1과 트리플 단위 F1을 따로 적어 두면 문제가 개체를 못 찾는 쪽인지 관계를 틀리는 쪽인지 갈립니다. 트리플이 맞으려면 두 개체가 모두 맞아야 하므로 같은 추출기라면 보통 개체 F1보다 트리플 F1이 낮게 나옵니다. 점수를 읽는 법은 [검색 지표](../../evaluation/retrieval-metrics.md)의 precision, recall과 같습니다.

### LLM 심판으로 채점할 때

트리플이 많으면 [LLM 심판](../../evaluation/llm-judge.md)에게 "이 트리플을 원문이 뒷받침하는가"를 묻고 싶어집니다. 몇 가지 한계가 있습니다.

- 심판은 보통 주어진 트리플을 판정하므로 precision에 가깝고, 놓친 사실(recall)은 따로 정답이 없으면 못 잽니다.
- 그럴듯한 트리플을 원문이 암시만 해도 맞다고 하는 경향이 있을 수 있어서 사람이 라벨한 표본과 먼저 비교해 일치도를 잽니다.
- 추출한 모델과 같은 계열이 채점하면 자기 출력에 후할 수 있습니다. 이 편향은 <Term>LLM 심판</Term> 문서의 <Term>self-enhancement bias</Term>에 정리되어 있습니다.

## 비용

추출은 청크마다 LLM을 한 번 이상 부르고, gleaning을 켜면 청크마다 호출이 더 듭니다. 색인 전체 비용은 [GraphRAG](./graph-rag.md)의 색인 비용에서 보았으니 여기서는 다시 계산하지 않습니다. 이 글에서 새로 생기는 것은 정규화 비용입니다. 문자열 일치는 거의 공짜이고, 임베딩 후보에 LLM 확인을 붙이면 후보 쌍 수만큼 호출이 늘어납니다. 전용 모델이나 파인튜닝한 작은 모델은 이 호출 단가를 낮추는 쪽입니다.

## 정리

1. 이름이 갈리면 <Term>다중 홉</Term> 경로가 끊김
   - 청크 3개, 트리플 6개 예에서 정규화 전 노드 8개, 두 홉 경로 1개, 김민수에서 도달하는 규정 0개. 정규화 후 노드 6개, 경로 4개, 규정 3개
   - Microsoft GraphRAG는 title과 type이 같은 개체만 합침(논문은 정확한 문자열 일치). 철자가 다른 "HR팀"과 "인사팀"은 직접 합쳐야 함
2. 추출 점수는 트리플 단위로 채점
   - 정답 5개, 추출 6개, 일치 4개이면 precision 0.667, recall 0.8. 라벨에 없는 사실은 오탐으로 세어져 precision이 낮게 나올 수 있음
   - LLM 심판은 뽑힌 트리플의 근거를 보는 데 맞고 놓친 사실은 못 잡음
3. 스키마는 일관성과 누락의 맞교환
   - Neo4j `SimpleKGPipeline` 1.24.0은 스키마를 안내로만 쓰고 기본은 밖의 결과도 남김. `additional_node_types=False`로 걸러냄
   - `schema` 기본값 `EXTRACTED`는 LLM이 스키마를 먼저 뽑아 모든 청크에 같은 안내로 씀
4. 도구는 성격으로 고름
   - 문서 묶음은 LightRAG(GraphRAG는 유지보수 모드), Neo4j 통제는 neo4j-graphrag, agent memory는 Graphiti나 Cognee
   - 품질은 후보 둘을 내 청크에 돌려 트리플 F1로 비교

## 퀴즈

<Quiz items={[
  {ask: '"인사팀", "HR팀", "인사부"가 각각 다른 노드로 남은 그래프에서 "김민수가 이끄는 팀이 관리하는 규정은?"을 간선을 따라가 답하면 어떻게 됩니까? (김민수는 HR팀에, 규정들은 인사팀과 인사부에 붙어 있음)', opts: ['세 규정을 모두 찾는다', '경로가 끊겨 규정을 찾지 못한다', '인사팀에 붙은 규정만 찾는다'], ans: 1, why: '김민수가 붙은 HR팀 노드에서 규정으로 가는 간선이 없습니다. 노드가 갈라지면 사실은 모두 그래프에 있어도 길이 이어지지 않습니다.'},
  {ask: 'LLM 심판에게 추출된 트리플 100개를 하나씩 "원문이 뒷받침하는가"로 채점시켰더니 98개가 맞다고 나왔습니다. 이 숫자는 무엇을 말합니까?', opts: ['추출의 precision에 가까운 값이고 놓친 사실은 반영되지 않는다', '추출의 recall까지 포함한 전체 품질이다', '추출기가 원문의 사실을 98% 담았다는 뜻이다'], ans: 0, why: '심판은 뽑힌 트리플만 보므로 뽑히지 않은 사실은 점수에 들어가지 않습니다. 사실이 절반만 뽑혔어도 이 값은 높을 수 있어서, recall은 사람이 라벨한 정답으로 따로 잽니다.'},
  {ask: 'agent가 대화마다 새 사실을 쌓고, 사실이 바뀌면 옛 사실도 이력으로 남겨 "그때는 무엇이 참이었나"까지 물어야 합니다. 이 글의 도구 중 어느 쪽이 맞습니까?', opts: ['문서 묶음을 한 번 색인하는 LightRAG의 기본 흐름', '증분 갱신과 사실 무효 처리를 갖춘 Graphiti', '유지보수 모드의 Microsoft GraphRAG'], ans: 1, why: 'Graphiti는 episode 단위로 계속 넣으면서 모순된 사실을 지우지 않고 무효 처리해 시간 축으로 질의합니다. 나머지는 문서 묶음을 색인하는 쪽입니다.'},
]} />

## 영상으로 보기

- [파이썬과 AI로 지식그래프 만들기](https://www.youtube.com/watch?v=_sc5kXcI0l4): 다비드스튜디오 dabidstudio, 약 24분

<details>
<summary>더 깊이: 확인한 출처와 확인하지 못한 것</summary>

- GraphRAG 저장소의 prompt 파일과 `defaults.py`는 2026년 11월에 읽었고 코드 위치와 기본값은 바뀔 수 있습니다. 공식 설정 문서는 `max_gleanings`와 청크 크기의 기본값을 적지 않고 코드의 `defaults.py`에 있다고 안내합니다.
- GraphRAG 문서의 색인 데이터 흐름에는 gleaning과 관계 강도가 나오지 않고, 이 둘은 논문과 저장소 prompt에서 확인했습니다.
- 도구의 버전, stars, 릴리스 날짜는 2026-12-01에 GitHub API로 읽었고 금방 바뀝니다. 기능 설명은 저장소 README와 설치본의 시그니처, docstring으로 확인했습니다(Python 3.12에 neo4j-graphrag 1.24.0, lightrag-hku 1.5.8, graphiti-core 0.32.1 설치). 추출 모델은 어느 도구도 호출하지 않았습니다.
- `SimpleKGPipeline`은 가짜 driver로는 생성되지 않아서 파이프라인을 끝까지 돌리지는 못했습니다. `schema` dict는 `GraphSchema`로 검증해 노드 유형 3개, 관계 유형 2개, 패턴 2개로 읽히는 것을 확인했습니다.
- Neo4j LLM Graph Builder와 Cognee는 저장소 설명과 검색 결과만 보았고 내부 동작은 확인하지 못했습니다.
- GraphRAG의 "유지보수 모드"는 저장소 README의 문구입니다.
- Neo4j 문서(current)의 `schema` 인자와 퍼지·시맨틱 resolver는 1.6.1 설치본에는 없었고 1.24.0에서 확인됩니다. 문서는 최신 버전을 기준으로 쓰여 있으니 버전을 맞춰 읽어야 합니다.
- 개체 정규화에서 임베딩으로 후보를 좁히고 LLM이 확인하는 방식은 EDC의 관계 정리에서만 확인했습니다. 개체 쪽의 구체적 방법과 수치는 확인하지 못해 쓰지 않았습니다.
- 개체 단위 F1과 트리플 단위 F1의 관계("보통 트리플이 낮다")는 정의에서 나온 설명이고 측정값은 아닙니다.

개체와 관계를 세 쌍으로 적는 법은 [지식 그래프](./knowledge-graph.md), 커뮤니티 요약과 검색은 [GraphRAG](./graph-rag.md), 출력 모양을 강제하는 방법은 [구조화 출력](../../agent/structured-output.md)입니다.

참고 자료

- Darren Edge 외, From Local to Global: A Graph RAG Approach to Query-Focused Summarization (2024). https://arxiv.org/abs/2404.16130
- Microsoft, GraphRAG 문서(색인 데이터 흐름, 설정). https://microsoft.github.io/graphrag/ , 저장소: https://github.com/microsoft/graphrag
- Bowen Zhang, Harold Soh, Extract, Define, Canonicalize, EMNLP 2024. https://arxiv.org/abs/2404.03868
- Urchade Zaratiana 외, GLiNER (2023). https://arxiv.org/abs/2311.08526
- Pere-Lluís Huguet Cabot, Roberto Navigli, REBEL, Findings of EMNLP 2021. https://aclanthology.org/2021.findings-emnlp.204/
- Neo4j, neo4j-graphrag Python 문서(KG Builder). https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html
- LangChain, Sunsetting `langchain-experimental`. https://github.com/langchain-ai/langchain-experimental/issues/87
- 도구 저장소: https://github.com/HKUDS/LightRAG , https://github.com/getzep/graphiti , https://github.com/topoteretes/cognee , https://github.com/neo4j-labs/llm-graph-builder , https://github.com/neo4j/neo4j-graphrag-python
- NVIDIA, txt2kg playbook. https://build.nvidia.com/playbooks/txt2kg/instructions
- NVIDIA Technical Blog, Insights, Techniques, and Evaluation for LLM-Driven Knowledge Graphs (2024-12-16). https://developer.nvidia.com/blog/insights-techniques-and-evaluation-for-llm-driven-knowledge-graphs/

</details>
