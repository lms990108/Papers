---
title: 온톨로지 설계 (ontology design)
sidebar_position: 1.3
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import OntologyDesignProblem from '@site/src/components/viz/rag/r5/OntologyDesignProblem';
import OntologyCheck from '@site/src/components/viz/rag/r5/OntologyCheck';

온톨로지 설계는 추출을 시작하기 전에 그래프에 올 수 있는 개체와 관계의 종류, 그리고 그 사이의 제약을 정하는 일입니다. [지식 그래프](./knowledge-graph.md)에서 온톨로지를 "종류의 약속"이라고 불렀는데, 이 글은 그 약속을 어떻게 적는지 따라갑니다.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **추출 prompt와 스키마 인자**: [그래프 자동 구축](./graph-construction.md)의 `schema`, Graphiti의 `entity_types` 같은 입력이 곧 온톨로지입니다.
- **추출 결과 검증**: 모델이 낸 세 쌍이 약속을 지키는지 코드로 확인합니다. → [구조화 출력](../../agent/structured-output.md)
- **질의 prompt**: [Text-to-Cypher](./text-to-cypher.md)에서 prompt에 넣는 스키마도 같은 약속입니다.

## 문제점

[지식 그래프](./knowledge-graph.md)의 인사팀 예에서 이어 갑니다. 추출기에 "관계를 알아서 뽑아라"라고만 시키고 청크 수백 개를 돌렸더니 그래프에 이런 세 쌍이 쌓였다고 합시다.

```text
(김민수, 이끈다, 인사팀)       정상
(김민수, 팀장이다, 인사팀)     같은 뜻인데 관계 이름이 다름
(인사팀, 이끈다, 김민수)       방향이 반대
(연차 규정, 이끈다, 김민수)    규정이 사람을 이끈다는 불가능한 사실
```

아래 그림에 이 네 세 쌍을 한 그래프로 그렸습니다. 번호는 위 코드 블록의 순서와 같습니다.

<OntologyDesignProblem />

문제는 네 가지입니다. 그림의 2번처럼 같은 관계가 청크마다 다른 이름으로 적힙니다. 방향도 청크마다 다릅니다(3번). 종류상 불가능한 세 쌍이 그대로 들어옵니다(4번). 그리고 질의를 쓸 수 없습니다. Cypher는 `-[:LEADS]->`처럼 관계 이름과 방향을 정확히 알아야 쓰는데, 이름이 세 갈래이면 질의 하나가 사실의 일부만 찾습니다. 빈 결과가 조용히 돌아오는 모습은 [Text-to-Cypher](./text-to-cypher.md#어디서-깨지나)에서 봅니다.

"이 관계만 쓰라"고 추출 prompt에 한 줄 적으면 이름은 어느 정도 모입니다. 하지만 같은 약속이 추출 prompt, 검증 코드, 질의 prompt에 제각각 적혀 서로 어긋나기 시작합니다. 스키마 없이 자유롭게 뽑을 때의 한계는 [스키마 주도 추출과 자유 추출](./graph-construction.md#스키마-주도-추출과-자유-추출)에서 보았으므로 여기서 다시 쓰지 않습니다. 이 글은 그 스키마를 "무엇을 어떤 순서로 정하는가"를 다룹니다. 약속을 한 곳에 적어 두면 추출, 검증, 질의가 같은 문서를 봅니다.

## 어디까지 필요한가

온톨로지라는 말은 범위가 넓어서 수준을 나눠 보면 편합니다.

| 수준 | 표현하는 것 | 못 하는 것 |
| --- | --- | --- |
| 용어집 | 용어와 뜻. "팀장: 팀을 이끄는 사람" | 용어 사이의 구조 |
| 분류 체계 (SKOS) | 개념의 위아래(`skos:broader`, `skos:narrower`)와 동의어(`skos:prefLabel`, `skos:altLabel`) | 개체 사이의 관계 종류. SKOS 문서가 "formal knowledge representation language가 아니다"라고 밝힘 |
| 스키마 | 노드 라벨, 관계 유형, 속성, (주어 종류, 관계, 목적어 종류) 패턴. RDF에서는 RDFS의 `rdfs:subClassOf`, `rdfs:domain`, `rdfs:range` | 개수 제한과 논리 제약 |
| 온톨로지 (OWL) | 클래스 사이의 논리 제약(서로소, 개수 제한, 함수형 속성)과 추론 | 아래 주의 참고 |

에이전트 RAG에서는 대개 셋째 줄(스키마)에 몇 개의 제약(유일성, 존재, 팀장 한 명 같은 개수 제한)을 더하면 충분합니다. 이것은 설계 판단입니다. 목적이 추출을 안내하고 결과를 검사하고 질의를 쓰는 것이지 추론기를 돌려 새 사실을 끌어내는 것이 아니기 때문입니다. 분류 체계가 필요해지는 경우는 "본부 아래 모든 팀" 같은 위아래 질문이 있을 때입니다.

RDF 쪽 도구를 쓸 때는 주의할 점이 있습니다. OWL 2 Primer는 domain과 range 선언이 reasoner가 지식을 더 끌어내게 해 줄 뿐 지식을 제약하지는 않는다고 설명합니다. 주어 자리에 엉뚱한 개체가 와도 오류를 내지 않고 그 개체가 해당 종류라고 추론할 뿐입니다. RDFS 문서도 데이터를 검사할지 추론에 쓸지는 응용이 정한다고 적습니다. OWL은 열린 세계 가정을 쓰고 이름이 다르면 다른 개체라고 보지도 않습니다. OWL 2 Primer는 함수형 속성(값이 하나뿐인 속성)에 값이 둘이면 위반이 아니라 "두 값은 같은 개체"라는 추론이 나온다고 설명합니다. 그래서 "검사"가 목적이면 SHACL을 씁니다(아래 코드 절).

## 설계 절차

HR 규정 챗봇을 처음부터 끝까지 설계해 봅니다.

### 1. competency question에서 시작

competency question은 이 그래프가 답해야 할 질문의 목록입니다. Noy & McGuinness의 Ontology Development 101은 온톨로지 위에 만든 knowledge base가 답할 수 있어야 하는 질문을 먼저 적어 두라고 안내합니다. 그 질문으로 온톨로지에 정보가 충분한지 시험합니다. 이 개념은 Grüninger & Fox(1995)에서 나왔고 질문 목록이 곧 범위입니다.

| CQ | 질문 | 필요한 관계 |
| --- | --- | --- |
| 1 | 연차 규정을 관리하는 팀의 팀장은? | `MANAGES`, `LEADS` |
| 2 | 인사팀이 관리하는 규정은 몇 개? | `MANAGES` |
| 3 | 김민수는 어느 팀 소속? | `MEMBER_OF` |
| 4 | 인사팀은 어느 팀에 보고하는가? | `REPORTS_TO` |
| 5 | 연차 규정의 근거 문서는? | `DEFINED_IN` |
| 6 | 2024년 6월에 인사팀장은 누구였나? | `LEADS`(기간 필요) |

질문 6개에 관계 5개가 쓰입니다. 어느 질문도 쓰지 않는 관계는 넣지 않습니다. 흔한 실수는 질문 없이 "있을 법한 것"을 모두 적는 것이고, 이러면 클래스와 관계가 불어나 추출기가 헷갈립니다.

### 2. 질문에서 후보 뽑기

질문의 명사가 개체 종류 후보이고 동사나 "~의" 구가 관계 후보입니다. 위 표에서는 사람, 팀, 규정, 문서가 나오고 "관리한다, 이끈다, 소속, 보고한다, 근거"가 관계로 나옵니다.

### 3. 클래스와 계층

"팀장"을 클래스로 만들지 않습니다. 사람은 팀장이었다가 팀원이 되기도 하므로 `Person`이 `LEADS`로 팀과 이어진 상태로 둡니다. Ontology Development 101도 자주 바뀌는 상태는 클래스 대신 값으로 두라고 안내합니다. 계층은 질문이 위아래를 물을 때만 만듭니다. 6개 질문 중 "모든 규정 종류"를 묻는 것이 없으므로 `Rule`을 `LeaveRule`, `ExpenseRule`로 나누지 않습니다. 하위 클래스를 만들 기준은 하위 클래스가 다른 관계나 속성을 갖는지입니다.

- **인스턴스와 클래스 혼동**: "연차 규정"은 `Rule` 클래스의 개체이지 `Rule`의 하위 클래스가 아닙니다.
- **계층 남용**: `Rule`, `LeaveRule`, `AnnualLeaveRule`처럼 한 단계씩 쪼개면 추출기가 층을 맞히다가 틀립니다.

### 4. 관계마다 주어와 목적어의 종류, 방향, 이름

| 관계 | 주어 종류 (domain) | 목적어 종류 (range) |
| --- | --- | --- |
| `LEADS` | Person | Team |
| `MEMBER_OF` | Person | Team |
| `MANAGES` | Team | Rule |
| `REPORTS_TO` | Team | Team |
| `DEFINED_IN` | Rule | Document |

이름 규칙은 Neo4j 문서의 관례를 따릅니다. 라벨은 PascalCase(`Person`), 관계 유형은 대문자와 밑줄(`MEMBER_OF`), 속성은 camelCase(`employeeId`)입니다. 방향은 "주어가 동사하는 대상"으로 한 가지만 정하고 `LED_BY` 같은 역방향 이름을 따로 만들지 않습니다. 반대쪽 질문은 같은 관계를 거꾸로 따라가면 됩니다. 방향이 청크마다 뒤섞이기 쉬우므로 [추출 결과를 이 표로 검사](#걸러지는-것과-안-걸러지는-것)합니다.

### 5. 노드로 둘까 속성으로 둘까

값이 다른 개체와 이어져야 하거나 자기 속성을 가지면 노드, 그냥 값이면 속성입니다. 사람 노드에 `team: '인사팀'`이라는 문자열을 넣으면 "같은 팀 사람"은 찾지만 그 팀의 팀장과 규정으로는 이어지지 않으므로 `Team`은 노드입니다. 반대로 `Person.title`('팀장', '선임')을 노드로 만들 질문은 없으므로 속성입니다. 너무 잘게 쪼개 값마다 노드를 만드는 것도, 너무 뭉쳐 문장 전체를 속성에 넣는 것도 실수입니다.

### 6. 관계에 속성이 필요할 때

임명일은 `LEADS` 간선의 속성 `since`로 둡니다. 속성 그래프(Neo4j)는 간선에 속성을 직접 붙입니다. 관계가 둘보다 많은 개체를 묶거나 관계 자체를 다른 것과 이어야 하면 관계를 노드로 바꿉니다. 예를 들어 "연차 규정이 어느 문서의 몇 조에 따라 언제 개정되었는가"는 `Revision` 노드를 두고 규정, 문서, 날짜를 이어 붙입니다. W3C의 n항 관계 문서(2006)가 RDF와 OWL에서 쓰는 방식으로 설명하는 것이 같은 패턴입니다. RDF의 속성은 두 개체 또는 개체와 값만 이으므로 새 클래스를 만듭니다. 속성 그래프와 RDF 중 무엇을 고를지는 [지식 그래프](./knowledge-graph.md)에서 다룹니다.

### 7. 시간과 출처

CQ6이 있으므로 `LEADS`에 `since`와 `until`을 둡니다. `until`이 없으면 현재 팀장입니다. 출처는 추출한 청크로 거슬러 올라갈 수 있게 합니다. neo4j-graphrag(1.24.0 설치본 확인)는 개체 노드를 `Chunk` 노드와 `FROM_CHUNK`로, `Chunk`를 `Document`와 `FROM_DOCUMENT`로 잇습니다. 간선 단위의 근거는 `sourceChunkId` 같은 속성을 직접 설계해야 합니다. 사실이 바뀔 때 옛 사실을 무효 처리하는 도구는 [도구 비교](./graph-construction.md#도구-비교)의 Graphiti입니다.

### 8. 식별자 정책

노드는 이름 대신 ID로 식별합니다. 동명이인이 있으면 이름으로 합친 노드가 섞이기 때문입니다([지식 그래프](./knowledge-graph.md) 퀴즈). `Person.employeeId`, `Rule.ruleId`처럼 원천 시스템(인사 DB)의 ID를 그대로 씁니다. 문서 텍스트에는 ID가 없으므로 이름을 ID로 풀어 주는 단계가 필요하고, 이것이 [정규화](./graph-construction.md#엔티티-정규화)입니다.

### 9. 제약

유일성(`employeeId`는 사람마다 하나), 존재(`Rule.name`은 비어 있을 수 없음), 개수(`Team`당 팀장은 최대 한 명) 세 종류를 적습니다. 어디에 어떻게 적는지는 코드 절에서 봅니다.

| 실수 | 모양 | 판단 기준 |
| --- | --- | --- |
| 클래스 폭발 | 질문에 없는 종류까지 수십 개 | 질문 목록에 없으면 뺌 |
| 계층 남용 | 4단 상속 | 하위 클래스가 다른 관계나 속성을 갖는가 |
| 인스턴스와 클래스 혼동 | "연차 규정"을 클래스로 | 이름이 개체 하나를 가리키면 인스턴스 |
| 관계 방향 뒤섞임 | `LEADS`와 `LED_BY` 공존 | 방향 한 가지, 역방향 이름 금지 |
| 너무 세밀 / 너무 거침 | 조항마다 노드 / 규정이 문자열 속성 | 질문이 그 단위로 묻는가 |

Ontology Development 101은 도메인을 모델링하는 올바른 방법이 하나뿐인 것은 아니라고 하면서 필요한 만큼만 세밀하게 정하라고 안내합니다. 질문 목록이 그 "필요한 만큼"의 기준입니다.

## 제약이 줄이는 후보

유형이 4개(Person, Team, Rule, Document), 관계가 5개일 때 (주어 종류, 관계, 목적어 종류)의 가능한 조합은 \(4 \times 5 \times 4 = 80\)개입니다. 위 표에서 허용하는 패턴은 5개이므로 75개가 종류상 불가능합니다. 관계 하나만 보면 주어와 목적어 종류 조합 16개 중 1개만 허용됩니다.

```python
types, rels = 4, 5
total = types * rels * types      # 80
allowed = 5
print(total, allowed, allowed / total)   # 80 5 0.0625
```

추출기가 무작위로 고른다는 뜻은 아닙니다. 후보 공간이 이만큼 넓고 약속이 그중 6% 남짓만 남긴다는 뜻입니다. 허용 패턴은 목록 5개로 적을 수 있어서 검사 코드가 집합 조회 한 번으로 끝납니다.

## 기존 어휘 재사용

직접 만들기 전에 가져다 쓸 어휘가 있는지 봅니다. 아래는 각 공식 페이지에서 확인한 설명입니다.

| 어휘 | 무엇 | 가져올 만한 곳 |
| --- | --- | --- |
| schema.org | 검색 엔진이 이해하는 공유 어휘. `Person`, `Organization` 등. 확장 가능. "expected type"은 지침이고 강제가 아님 | 웹에 공개하는 데이터 |
| SKOS | 분류 체계와 용어 사전용 W3C 데이터 모델 | 개념의 위아래와 동의어 |
| Dublin Core (`dcterms`) | `creator`, `title`, `created` 같은 문서 메타데이터 | 문서 노드의 속성 이름 |
| FOAF | `Person`, `Organization`, `knows`, `member` | 사람과 조직 |
| Wikidata 속성 | 속성마다 제약(단일 값, 대상 종류 등)이 있으나 "hint"이고 위반은 보고만 됨 | 외부 개체와 연결할 때 |
| FIBO | 금융 산업의 OWL 온톨로지. EDM Council이 호스팅하고 OMG가 표준화, MIT 라이선스 | 금융 도메인 |
| SNOMED CT | SNOMED International의 임상 용어 체계 | 의료 도메인 |

가져올 때는 내 질문에 필요한 부분만 가져옵니다. 큰 어휘를 통째로 들이면 클래스 폭발이 외부에서 옵니다. 내부 조직도(팀, 규정, 직급)는 대개 직접 만듭니다. 외부 어휘와 이어야 할 이유가 생기면 내 라벨은 두고 `Person` ↔ `schema:Person`처럼 대응표를 따로 둡니다(설계 판단).

## 코드로 옮기기

같은 온톨로지를 네 곳에 적어 봅니다. 아래 코드는 neo4j-graphrag 1.24.0, pydantic 2.14, pyshacl 0.40(Python 3.12)에서 실행해 확인했고 Neo4j DDL만 서버에서 실행하지 못했습니다.

### neo4j-graphrag의 schema

```python
schema = {
    "node_types": [
        {"label": "Person", "properties": [{"name": "employeeId", "type": "STRING"}, {"name": "name", "type": "STRING"}]},
        {"label": "Rule", "properties": [{"name": "ruleId", "type": "STRING"}, {"name": "name", "type": "STRING"}]},
        "Team", "Document",
    ],
    "relationship_types": [
        {"label": "LEADS", "properties": [{"name": "since", "type": "DATE"}]},
        "MEMBER_OF", "MANAGES", "REPORTS_TO", "DEFINED_IN",
    ],
    "patterns": [("Person", "LEADS", "Team"), ("Person", "MEMBER_OF", "Team"),
                 ("Team", "MANAGES", "Rule"), ("Team", "REPORTS_TO", "Team"),
                 ("Rule", "DEFINED_IN", "Document")],
    "constraints": [
        {"type": "UNIQUENESS", "node_type": "Person", "property_names": ["employeeId"]},
        {"type": "EXISTENCE", "node_type": "Rule", "property_names": ["name"]},
    ],
    "additional_node_types": False,
    "additional_relationship_types": False,
    "additional_patterns": False,
}
```

`SimpleKGPipeline(schema=schema, ...)`에 넘깁니다. 문자열로만 적은 유형(`Team`, `Document`)에는 `name` 속성이 기본으로 붙습니다. 이 dict가 `GraphSchema`로 검증되어 노드 4, 관계 5, 패턴 5, 제약 2개로 읽히는 것을 확인했습니다. 공식 문서에 따르면 스키마는 기본적으로 모델을 안내할 뿐이고, `additional_*`를 `False`로 두면 스키마 밖의 노드, 관계, 패턴을 지웁니다. 설치본의 `GraphPruning`에 위반 세 쌍을 넣어 보았더니 패턴 밖의 `(연차 규정, LEADS, 김민수)`와 스키마에 없는 `TALKS_TO`는 지워졌고, `(연차 규정, MANAGES, 인사팀)`은 반대 방향이 패턴과 맞아서 `(인사팀, MANAGES, 연차 규정)`으로 뒤집혔습니다. 개수 제한은 이 스키마에 적을 곳이 없습니다.

다른 도구의 입력은 형태가 다릅니다. Graphiti는 Pydantic 모델로 `entity_types`와 `edge_types`를 주고 `edge_type_map={("Person", "Team"): ["Leads"], ...}`로 어떤 종류 쌍에 어떤 관계를 허용하는지 정합니다. 문서에 따르면 매핑이 없는 쌍은 추출된 관계 이름이 그대로 남으므로 강제는 아닙니다. LlamaIndex의 `SchemaLLMPathExtractor`는 `kg_validation_schema`에 종류별 허용 관계를 주고 `strict=True`이면 스키마 밖 경로를 거부합니다. 목적어 종류를 어떻게 확인하는지는 문서에 없었습니다.

### Neo4j 제약

```cypher
CREATE CONSTRAINT person_id IF NOT EXISTS FOR (p:Person) REQUIRE p.employeeId IS UNIQUE;
CREATE CONSTRAINT team_name IF NOT EXISTS FOR (t:Team) REQUIRE t.name IS UNIQUE;
CREATE CONSTRAINT rule_key IF NOT EXISTS FOR (r:Rule) REQUIRE r.ruleId IS NODE KEY;
CREATE CONSTRAINT leads_since IF NOT EXISTS FOR ()-[l:LEADS]-() REQUIRE l.since IS NOT NULL;
```

Cypher 매뉴얼에서 Enterprise 표시가 붙은 제약은 존재(`IS NOT NULL`), 노드 키(`IS NODE KEY`), 관계 키, 속성 타입(`IS :: STRING`)이고 유일성(`IS UNIQUE`)은 표시가 없습니다. 위 코드에서는 앞 두 줄이 유일성이고 뒤 두 줄이 Enterprise 쪽입니다. 이 제약들은 모두 속성값을 보는 것이라서 관계 양 끝의 종류나 노드에 붙은 관계의 개수는 볼 수 없습니다. 그래서 "팀장 한 명"은 쓰기 전후에 질의로 확인합니다.

```cypher
MATCH (p:Person)-[:LEADS]->(t:Team)
WITH t, count(p) AS n WHERE n > 1
RETURN t.name, n
```

임베디드 DB Kuzu 0.11.3에서 팀장이 둘인 그래프에 이 질의를 돌리면 `[['인사팀', 2]]`가 나옵니다. Neo4j 2026.02부터 Enterprise에 graph type(`ALTER CURRENT GRAPH TYPE SET`)이 생겨 관계 유형의 출발과 도착 라벨을 적을 수 있습니다. 개수 제한은 문서에서 찾지 못했습니다(아래 details).

### Pydantic으로 추출 출력 검증

```python
from typing import Literal
from pydantic import BaseModel, model_validator

NodeType = Literal["Person", "Team", "Rule", "Document"]
RelType = Literal["LEADS", "MEMBER_OF", "MANAGES", "REPORTS_TO", "DEFINED_IN"]
PATTERNS = {("Person", "LEADS", "Team"), ("Person", "MEMBER_OF", "Team"),
            ("Team", "MANAGES", "Rule"), ("Team", "REPORTS_TO", "Team"),
            ("Rule", "DEFINED_IN", "Document")}

class Node(BaseModel):
    id: str
    type: NodeType

class Triple(BaseModel):
    subject: Node
    relation: RelType
    object: Node

    @model_validator(mode="after")
    def check_pattern(self):
        key = (self.subject.type, self.relation, self.object.type)
        if key not in PATTERNS:
            raise ValueError(f"허용되지 않는 패턴: {key}")
        return self

class Extraction(BaseModel):
    triples: list[Triple]
```

`Extraction.model_json_schema()`로 JSON Schema를 뽑으면 `relation`은 `enum`이 되어 [구조화 출력](../../agent/structured-output.md)으로 서버가 강제할 수 있습니다. 반면 `model_validator`는 JSON Schema에 들어가지 않습니다. 실행해 보면 `"이끈다"`는 `literal_error`로, `(Rule, LEADS, Person)`은 `허용되지 않는 패턴` 오류로 거절됩니다. 종류의 조합은 받은 뒤에 클라이언트에서 검증하는 몫입니다.

### SHACL

```turtle
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix hr: <http://example.com/hr#> .

hr:LeadsShape a sh:NodeShape ;
    sh:targetSubjectsOf hr:leads ;
    sh:class hr:Person ;                                    # 주어는 Person
    sh:property [ sh:path hr:leads ; sh:class hr:Team ] .   # 목적어는 Team

hr:TeamShape a sh:NodeShape ;
    sh:targetClass hr:Team ;
    sh:property [ sh:path [ sh:inversePath hr:leads ] ; sh:maxCount 1 ] .  # 팀장은 최대 한 명
```

`sh:class`는 값이 지정한 종류의 개체여야 한다는 뜻이고 `sh:maxCount`는 값의 최대 개수입니다. 규정이 김민수를 이끌고 인사팀 팀장이 둘인 데이터를 pyshacl에 넣으면 위반 세 건(주어 종류, 목적어 종류, 팀장 수)이 나옵니다. 인사팀이 출장비 정산을 관리한다는 세 쌍만 든 데이터는 `conforms: True`입니다. 사실이 틀렸어도 종류가 맞기 때문입니다.

## 걸러지는 것과 안 걸러지는 것

| 오류 | 예 | 잡는 검사 |
| --- | --- | --- |
| 종류 위반 | `(연차 규정, LEADS, 김민수)` | domain·range |
| 방향 뒤집힘 | `(연차 규정, MANAGES, 인사팀)` | domain·range. 두 끝의 종류가 같은 관계(`REPORTS_TO`)는 못 잡음 |
| 개수 위반 | `LEADS`가 같은 팀에 둘 | 카디널리티 |
| 종류는 맞는데 사실이 틀림 | `(인사팀, MANAGES, 출장비 정산)` | 없음 |

마지막 줄은 [지식 그래프](./knowledge-graph.md)의 정리 3번이 말한 한계입니다. 이 한계는 온톨로지로는 못 잡고 근거 청크와 비교해야 잡힙니다. 아래 그림은 같은 트리플 7개를 검사 수준 세 가지로 차례로 거릅니다. 왼쪽 온톨로지에서 지금 검사 중인 관계가 색으로 칠해지고, 오른쪽 목록에서 각 트리플이 초록(통과), 파랑(거절), 굵은 빨강(통과했지만 사실이 틀림)으로 바뀝니다. 개수 검사는 먼저 통과한 팀장을 기억해 두었다가 뒤에 온 두 번째를 거절합니다.

검사 없음에서 시작해 빨강이 몇 개인지 세고, 수준을 올리며 어떤 트리플이 빨강에서 파랑으로 바뀌는지 보세요. 가장 높은 수준까지 올려도 빨강 하나는 남습니다.

<OntologyCheck />

## 키워 가기

처음부터 완성하려 하지 않습니다. 질문 몇 개에서 시작한 작은 스키마로 추출하고 점검 사이클을 돌립니다.

1. `additional_*`를 켠 채(또는 자유 추출로) 청크 몇십 개를 돌려 스키마 밖 항목을 모읍니다.

```cypher
MATCH ()-[r]->()
WHERE NOT type(r) IN ['LEADS', 'MEMBER_OF', 'MANAGES', 'REPORTS_TO', 'DEFINED_IN']
RETURN type(r) AS relType, count(*) AS n ORDER BY n DESC
```

2. 많이 나온 것부터 읽고 판단합니다. 질문이 필요로 하면 추가하고, 기존 관계의 다른 이름이면 병합하고, 질문과 무관하면 버립니다. 새 질문(competency question)이 생겼을 때 추가하는 것이 원칙입니다.
3. 스키마를 파일로 두고 git으로 버전을 관리합니다.
4. 이미 쌓인 데이터를 옮깁니다. 관계 유형은 이름만 바꾸는 명령이 따로 없어서 새 관계를 만들고 옛것을 지웁니다.

```cypher
MATCH (a)-[r:MANAGE]->(b)
MERGE (a)-[n:MANAGES]->(b)
SET n += properties(r)
DELETE r
```

5. 하위 질의를 같이 고칩니다. 관계 이름을 바꾸면 옛 이름으로 쓴 Cypher는 오류 없이 빈 결과를 돌려주므로([Text-to-Cypher](./text-to-cypher.md#어디서-깨지나)) 질의 prompt의 스키마와 저장된 질의를 함께 바꿉니다.

초안을 LLM에게 맡기는 연구가 있습니다. Lippolis 외(2025, arXiv 2503.05388)는 user story와 competency question에서 OWL 온톨로지 초안을 쓰게 하는 prompt 방식(Ontogenia 등)을 10개 온톨로지, 질문 100개로 평가했습니다. 초록은 최고 결과(o1-preview)가 초보 온톨로지 엔지니어보다 낫다고 보고합니다. 다만 흔한 실수와 품질의 변동도 남는다고 적습니다. Lo 외(2024, arXiv 2410.23584)의 OLLM은 분류 체계 뼈대를 end-to-end로 생성하는 방법이고 Wikipedia와 arXiv에서 평가했습니다. 두 연구 모두 OWL이나 분류 체계가 대상이어서 속성 그래프 스키마에 같은 결과가 나온다고 확인된 것은 아닙니다. 초안은 LLM이 만들고 질문 목록과 맞는지는 사람이 검토하는 쓰임이 현실적입니다.

## 정리

1. 온톨로지는 추출, 검증, 질의가 함께 보는 한 장의 약속
   - 관계 이름, 방향, 종류가 단계마다 다르게 적히면 빈 결과로 조용히 어긋남
   - 에이전트 RAG에서는 스키마(라벨, 관계, 패턴)에 유일성, 존재, 개수 제약 몇 개가 대개 충분
2. 질문 목록에서 시작해 질문이 요구하는 만큼만 설계
   - 질문 6개에 관계 5개, 4유형·5관계의 조합 80개 중 허용 5개
   - 값이 다른 개체와 이어지면 노드, 관계에 속성이 있으면 간선 속성(셋 이상이면 관계 노드), 노드 식별은 이름 아닌 ID
3. 검사가 잡는 것은 종류와 개수 위반까지
   - 7개 트리플에서 검사 없음 통과 7·틀림 4, 종류 통과 5·틀림 2, 종류+개수 통과 4·틀림 1
   - 종류가 맞는 틀린 사실은 근거 청크와 비교하는 별도 검증의 몫
4. 같은 약속을 곳마다 다른 형식으로 적고 한계를 확인
   - Neo4j 제약은 속성 단위라 팀장 한 명은 질의나 SHACL로 확인, Pydantic은 서버 강제 가능한 enum과 클라이언트 검증을 분리
   - RDFS의 domain·range는 검사가 아니라 추론이므로 SHACL을 씀
5. 작게 시작해 스키마 밖 항목으로 키움
   - 스키마 밖 항목을 모아 추가, 병합, 폐기를 판단하고 스키마를 버전 관리
   - 관계 이름을 바꾸면 하위 Cypher도 함께 바꿈

## 퀴즈

<Quiz items={[
  {ask: '종류(domain·range)와 개수(팀장 최대 한 명) 검사를 모두 켠 상태에서 추출기가 (인사팀, MANAGES, 출장비 정산)을 냈습니다. 실제로는 재무팀이 관리하는 규정입니다. 결과는?', opts: ['종류가 틀려 거절된다', '통과한다. 종류와 개수는 맞고 사실이 틀린 것은 이 검사의 범위 밖이다', '개수 검사가 거절한다'], ans: 1, why: 'MANAGES의 주어는 Team, 목적어는 Rule이라 종류가 맞고 MANAGES에는 개수 제한이 없습니다. 사실 여부는 근거 청크와 비교하는 별도 검증의 몫입니다.'},
  {ask: 'Neo4j에서 "Team 하나에 LEADS 간선은 최대 한 개"를 CREATE CONSTRAINT로 걸고 싶습니다. 어떻게 되나요?', opts: ['IS UNIQUE로 걸면 된다', '이 글에서 확인한 제약(유일성, 존재, 키, 타입)은 속성 단위라 개수 제한을 적을 수 없어, 질의나 SHACL의 sh:maxCount로 확인한다', 'IS NODE KEY로 걸면 된다'], ans: 1, why: '유일성과 키는 속성값의 중복을 막고 존재와 타입은 속성이 있는지, 맞는 타입인지를 봅니다. 노드에 붙은 관계의 개수를 세는 제약은 목록에 없어서 집계 질의(count)나 SHACL이 필요합니다.'},
]} />

<details>
<summary>더 깊이: 확인한 범위와 확인하지 못한 것</summary>

- 수치는 이 글의 예시 설계에서 직접 센 것입니다. 4유형 × 5관계 × 4유형 = 80, 허용 패턴 5개, 비율 0.0625입니다.
- 코드 확인 환경은 Python 3.12의 neo4j-graphrag 1.24.0, pydantic 2.14.4, pyshacl 0.40.2, rdflib 7.6.0, Kuzu 0.11.3입니다. `GraphSchema`의 검증, `GraphPruning`의 동작, Pydantic 오류, SHACL 위반 세 건, 팀장 중복 질의를 실행했습니다. Neo4j 서버는 띄우지 않아서 위 DDL, 병합용 Cypher, 스키마 밖 항목 조회는 문법만 매뉴얼과 대조했습니다.
- Neo4j graph type 문서(Cypher 25 전용, Enterprise, 2026.02에 도입되고 2026.06에 GA)의 문법 예는 이렇습니다. 문서에 따르면 `SET`은 이전의 graph type과 제약을 덮어씁니다. 아래는 문서의 문법을 이 글의 예로 바꾼 것이고 실행하지 못했습니다. 문서는 관계 개수 제한을 다루지 않습니다.

```text
ALTER CURRENT GRAPH TYPE SET {
  (:Person => {employeeId :: STRING NOT NULL, name :: STRING}),
  (:Team => {name :: STRING NOT NULL}),
  (:Person)-[:LEADS => {since :: DATE NOT NULL}]->(:Team)
}
```

- 확인하지 못한 것: Grüninger & Fox(1995) 원문은 PDF를 읽지 못해 검색 결과의 요약으로 확인했습니다. SNOMED CT는 임상 용어 체계라는 설명까지만 확인했고 내부 논리 모델은 확인하지 못했습니다. `neo4j-graphrag`가 `constraints`를 DB에 실제 제약으로 만드는지는 확인하지 않았고 pruner가 존재 제약을 쓴다는 문서 설명만 읽었습니다. Lippolis 외와 Lo 외는 초록과 요약 페이지 수준으로 읽었고 수치는 인용하지 않았습니다.
- 위 설계는 한 예시일 뿐이고 정답이 아닙니다. 하위 클래스 기준, 시간 모델링, 출처 속성은 설계 판단입니다.

추출 prompt에 스키마를 넣는 방법은 [그래프 자동 구축](./graph-construction.md), 개체를 뽑는 모델은 [개체명 인식](../../nlp/ner.md), 청크를 나누는 방법은 [청킹](../chunking.md), 추출 단계는 [엔티티 추출](./entity-extraction.md), 검색에 쓰는 법은 [GraphRAG](./graph-rag.md)입니다.

참고 자료

- Natalya Noy, Deborah McGuinness, Ontology Development 101. https://protege.stanford.edu/publications/ontology_development/ontology101-noy-mcguinness.html
- Michael Grüninger, Mark Fox, Methodology for the Design and Evaluation of Ontologies (IJCAI-95 workshop). https://www.aiai.ed.ac.uk/publications/documents/1995/95-ont-ijcai95-ont-method.pdf
- W3C, RDF Schema 1.1: https://www.w3.org/TR/rdf11-schema/ , OWL 2 Primer: https://www.w3.org/TR/owl2-primer/ , SKOS Reference: https://www.w3.org/TR/skos-reference/ , SHACL: https://www.w3.org/TR/shacl/ , Defining N-ary Relations on the Semantic Web: https://www.w3.org/TR/swbp-n-aryRelations/
- Neo4j, 제약 개요: https://neo4j.com/docs/cypher-manual/current/schema/constraints/ , 제약 생성: https://neo4j.com/docs/cypher-manual/current/schema/constraints/create-constraints/ , graph types: https://neo4j.com/docs/cypher-manual/current/schema/graph-types/ , 명명 규칙: https://neo4j.com/docs/cypher-manual/current/syntax/naming/ , 데이터 모델링: https://neo4j.com/docs/getting-started/data-modeling/tutorial-data-modeling/
- Neo4j, neo4j-graphrag Python(KG Builder). https://neo4j.com/docs/neo4j-graphrag-python/current/user_guide_kg_builder.html
- Graphiti, custom entity and edge types. https://help.getzep.com/graphiti/core-concepts/custom-entity-and-edge-types
- LlamaIndex, Property Graph Index. https://developers.llamaindex.ai/python/framework/module_guides/indexing/lpg_index_guide/
- schema.org. https://schema.org/docs/gs.html , https://schema.org/domainIncludes
- Dublin Core, DCMI Metadata Terms. https://www.dublincore.org/specifications/dublin-core/dcmi-terms/ , FOAF. http://xmlns.com/foaf/spec/
- Wikidata, 속성 제약. https://www.wikidata.org/wiki/Help:Property_constraints_portal
- FIBO. https://spec.edmcouncil.org/fibo/ , SNOMED International. https://www.snomed.org/what-is-snomed-ct
- Anna Sofia Lippolis 외, Ontology Generation using Large Language Models (2025). https://arxiv.org/abs/2503.05388
- Andy Lo 외, End-to-End Ontology Learning with Large Language Models (2024). https://arxiv.org/abs/2410.23584

</details>
