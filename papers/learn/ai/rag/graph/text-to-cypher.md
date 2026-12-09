---
title: Text-to-Cypher (자연어를 그래프 질의로)
sidebar_position: 4
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import TextToCypherSilentFail from '@site/src/components/viz/rag/r5/TextToCypherSilentFail';
import Term from '@site/src/components/Term';

Text-to-Cypher는 자연어 질문을 Cypher(그래프 DB의 질의 언어)로 바꾸는 일이고 보통 <Term>LLM</Term>이 맡습니다. <Term>에이전트</Term>에게 그래프 DB tool을 줄 때 이 변환이 가장 먼저 깨지는 곳입니다. 이 문서의 Cypher 문법은 Neo4j 기준입니다.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **그래프 DB tool**: 에이전트가 질문을 Cypher로 바꿔 실행하고 행을 돌려받습니다. → [지식 그래프](./knowledge-graph.md)
- **<Term>GraphRAG</Term>의 로컬 질의**: 그래프에서 개체를 찾아 근거를 모을 때 질의를 쓰기도 합니다. → [GraphRAG](./graph-rag.md)
- **프레임워크 체인**: LangChain의 `GraphCypherQAChain`처럼 스키마(노드와 관계의 종류 목록)를 <Term>prompt</Term>에 넣고 질의를 만들어 실행하는 묶음입니다.

## 배경

"연차 규정을 관리하는 팀의 팀장은 누구인가요?"를 그래프에서 답하려면 누군가 이 질문을 Cypher로 써야 합니다. 개발자가 질문마다 쿼리를 미리 써 둘 수는 없으니 LLM에게 맡깁니다. 그런데 LLM은 그래프에 실제로 있는 이름을 모릅니다. 관계 이름을 `MANAGES`로 쓸지 `관리한다`로 쓸지, 화살표가 어느 쪽인지는 그 그래프를 만든 사람이 정한 것입니다.

아래 그림에는 같은 질문에서 쿼리가 맞을 때와 한 군데 틀렸을 때가 나란히 있습니다. 맨 위가 그래프에 실제로 들어 있는 노드(사람, 팀, 규정)와 그 사이의 관계입니다. 그림 속 `(p:Person)-[:LEADS]->(t:Team)`은 노드를 괄호로, 관계를 대괄호와 화살표로 쓴 것이고 문법은 다음 절에서 하나씩 봅니다.

<TextToCypherSilentFail />

그림 왼쪽 쿼리는 `MANAGES`를 사람과 규정 사이에 직접 걸어 팀 노드를 건너뛰었습니다. 문법은 맞아서 DB는 오류를 내지 않고 "그런 패턴이 없다"며 빈 결과를 돌려줍니다. 오류가 나면 차라리 낫습니다. 오류 없이 빈 결과가 돌아오면 에이전트는 그림 아래쪽처럼 "그런 사람은 없다"고 답할 수 있고 사용자는 그 답을 믿습니다.

## Cypher의 가장 기본

Cypher는 그래프를 그림처럼 씁니다. 노드는 괄호, 관계는 대괄호이고 화살표가 방향입니다. [지식 그래프](./knowledge-graph.md)의 그림 `(김민수) --이끈다--> (인사팀) --관리한다--> (연차 규정)`을 Cypher로 옮기면 이렇습니다. 관계 이름은 영어 대문자(`LEADS`, `MANAGES`)로 적는 것이 관례입니다.

```cypher
MATCH (p:Person)-[:LEADS]->(t:Team)-[:MANAGES]->(r:Rule {name: '연차 규정'})
RETURN p.name
```

- `(p:Person)`은 `Person` 라벨(종류)이 붙은 노드에 `p`라는 이름을 붙인 것입니다.
- `-[:LEADS]->`는 왼쪽에서 오른쪽으로 `LEADS` 관계가 있다는 뜻입니다. 두 <Term>홉</Term> 질문이라 노드 세 개를 관계 두 개로 이었습니다.
- `{name: '연차 규정'}`은 속성이 이 값인 노드만 고릅니다. `WHERE r.name = '연차 규정'`으로 써도 같은 조건입니다.
- `RETURN p.name`은 `p`의 `name` 속성을 돌려줍니다. 끝에 `LIMIT 5`를 붙이면 최대 5행만 받습니다.

이 쿼리가 실제로 김민수를 돌려주는지 임베디드 그래프 DB인 Kuzu 0.11.3(Python)에 같은 그래프를 만들어 실행해 보았습니다. 결과는 `[['김민수']]`였고 `WHERE`로 바꾼 쿼리에 `t.name`을 함께 반환하게 하고 `LIMIT 5`를 붙이면 `[['김민수', '인사팀']]`이었습니다. Neo4j 서버는 이 환경에서 띄우지 않았습니다. Kuzu는 Neo4j의 Cypher와 대부분 같지만 노드와 관계 표를 먼저 선언해야 하는 등 다른 점이 있어, Neo4j 문법은 공식 Cypher 매뉴얼로 확인했습니다.

## 질문을 Cypher로 바꾸는 방식

가장 기본은 그래프 스키마(노드 라벨, 관계 유형, 속성)를 prompt에 넣고 쿼리만 쓰게 하는 것입니다.

```text
스키마를 따르는 Cypher만 쓰세요. 스키마에 없는 관계 유형과 속성은 쓰지 마세요.
설명 없이 쿼리만 출력하세요.
스키마:
  노드: Person(name), Team(name), Rule(name)
  관계: (:Person)-[:LEADS]->(:Team), (:Team)-[:MANAGES]->(:Rule)
질문: 연차 규정을 관리하는 팀의 팀장은 누구인가요?
```

이 지시문은 Text2Cypher 논문(Ozsoy 외, 2024)이 쓴 prompt와 같은 뼈대로, 스키마에 있는 관계 유형과 속성만 쓰고 Cypher 문장 외의 글은 내지 말라고 지시합니다. 여기에 질문과 정답 쿼리 쌍을 몇 개 붙이는 것이 <Term>few-shot</Term>입니다. LangChain 문서의 예는 "Top Gun에 출연한 배우는 몇 명인가요?"와 그에 맞는 `count(*)` 쿼리를 prompt 템플릿에 넣어 `cypher_prompt`로 넘깁니다.

LangChain의 `GraphCypherQAChain`은 이 과정을 묶어 둔 것입니다. 2026년 12월 기준으로 문서와 소스에서 확인한 구성은 다음과 같고 버전마다 바뀔 수 있으니 쓰기 전에 최신 문서를 봅니다.

- 스키마는 `Neo4jGraph`가 DB에서 읽어 prompt의 `schema` 자리에 넣습니다. `enhanced_schema=True`이면 속성의 예시 값도 같이 넣습니다.
- `validate_cypher=True`이면 생성한 쿼리의 관계 방향을 스키마에 맞춰 고칩니다. 기본값은 꺼짐입니다.
- `return_intermediate_steps=True`이면 생성된 쿼리와 DB가 돌려준 값을 함께 확인할 수 있습니다.
- `top_k`(기본 10)로 결과 행 수를 자릅니다.

이 체인은 `allow_dangerous_requests=True`를 직접 켜야 만들어지고 문서에는 이런 보안 경고가 있습니다. DB 연결 credential은 "필요한 권한만 포함하도록 좁게 범위를 정해야" 하고 그러지 않으면 호출하는 코드가 삭제나 변경 명령을 시도해 데이터가 손상되거나 사라질 수 있다는 내용입니다. 소스의 오류 메시지도 같은 말을 합니다. 이 체인에서 권한은 체인이 아니라 DB 계정이 정합니다.

## 어디서 깨지나

같은 질문과 같은 그래프로 깨지는 모습을 봅니다. 아래 결과는 앞에서 쓴 Kuzu 그래프에서 실제로 실행한 것입니다.

| 실패 | LLM이 쓴 쿼리 | 결과 |
| --- | --- | --- |
| 없는 관계 이름 | `(p:Person)-[:관리한다]->(t:Team)` | 오류: 그 이름의 관계가 없음 |
| 방향이 거꾸로 | `(r:Rule)-[:MANAGES]->(t:Team)<-[:LEADS]-(p:Person)` | 오류 없이 빈 결과 |
| 관계를 잘못 이음 | `(p:Person)-[:MANAGES]->(r:Rule)` | 오류 없이 빈 결과 |
| 개체 표기가 다름 | `Rule {name: '연차규정'}` | 오류 없이 빈 결과 |

둘째 줄은 화살표가 스키마와 반대이고 셋째 줄은 앞의 그림에서 본 팀 노드 건너뛰기입니다. 넷째 줄은 그래프에 있는 이름이 `연차 규정`이라 띄어쓰기가 다르면 일치하지 않습니다. 셋 다 문법은 맞아서 DB는 그런 패턴이 없다는 이유로 빈 결과를 돌려줍니다.

Kuzu는 없는 관계 이름에 오류를 내지만 Neo4j는 다릅니다. Neo4j 문서에 따르면 존재하지 않는 관계 유형은 `UnknownRelationshipTypeWarning` 알림을 달 뿐 질의는 실행되고 결과는 비어 돌아옵니다. 이 알림은 "관계 유형이 DB에 없으니 철자를 확인하라"는 뜻입니다. 에이전트가 행만 읽고 알림을 읽지 않으면 네 줄이 모두 같은 "빈 결과"로 보입니다.

그래서 방어는 실패마다 다릅니다.

- **관계 이름과 방향**: 스키마를 정확히 줍니다. 관계 유형만 나열하지 말고 `(:Team)-[:MANAGES]->(:Rule)`처럼 양쪽 라벨과 방향까지 적어야 방향을 뒤집지 않습니다. `validate_cypher`가 방향을 고쳐 주기도 합니다.
- **문법과 스키마 위반**: 실행 전에 `EXPLAIN`을 앞에 붙여 돌립니다. Neo4j 문서에 따르면 `EXPLAIN`은 쿼리를 계획만 하고 실행하지 않으며 실행해서 쓸 수 있는 `PROFILE`과 다릅니다. Text2Cypher 논문도 데이터셋의 쿼리를 `EXPLAIN`으로 문법 검사해 오류가 난 것을 걸러 냈습니다. 위 Kuzu 실험에서도 `EXPLAIN`이 오타 난 관계를 실행 전에 같은 오류로 잡았습니다.
- **개체 표기**: 사용자가 쓴 말과 그래프의 표기가 다른 <Term>entity resolution</Term> 문제입니다. 쿼리에 이름을 바로 넣지 말고 먼저 후보 이름을 DB에서 찾아(실무 방법) 그래프에 있는 표기를 쓰게 합니다. 그래프 쪽에서 같은 개체를 합치는 방법은 [그래프 구축](./graph-construction.md)에 있습니다.
- **빈 결과**: 오류가 아니므로 쿼리를 다시 쓰게 하는 루프에 넣으면 끝나지 않을 수 있습니다(실무 방법). 한 번 확인한 뒤 빈 결과는 "그래프에서 찾지 못함"으로 전달하고 에이전트가 이 말을 사실 없음으로 바꿔 쓰지 않게 합니다. LangChain의 기본 답변 prompt에는 "정보가 비어 있으면 답을 모른다고 말하라"는 지시가 있지만 이는 prompt일 뿐 모델이 지킨다는 보증은 아닙니다.

자유로운 쿼리 대신 tool 인자를 구조화하는 방법도 있습니다(실무 방법). 관계 유형을 `enum`으로 묶은 JSON을 모델이 내고 코드가 Cypher를 채우면 없는 관계 이름은 처음부터 나올 수 없습니다. 다만 [구조화 출력](../../agent/structured-output.md)은 형식만 막습니다. 자유 쿼리 문자열 하나를 받는 `{"query": string}` 스키마는 Cypher가 스키마에 맞는지를 보장하지 않습니다.

## 안전

모델이 쓴 쿼리를 그대로 실행하면 `MATCH (n) DETACH DELETE n`(모든 노드와 그 관계를 지우는 쿼리)도 모델이 쓸 수 있는 문장입니다. prompt에 "삭제하지 마라"고 적는 것은 [에이전트 보안](../../agent/agent-security.md)에서 본 대로 말로 막아 둔 것뿐입니다. 권한 분리와 <Term>최소 권한</Term>을 DB 쪽에 적용합니다.

- **읽기 전용 계정**: Neo4j의 내장 역할 `reader`는 시스템 DB를 뺀 모든 그래프에서 읽기 질의만 허용하고 쓰기는 `editor` 역할부터입니다. 에이전트용 계정에 `reader`만 줍니다.
- **쓰기 구문 차단**: `CREATE`, `DELETE`, `SET`, `MERGE`가 들어 있으면 실행하지 않는 검사를 코드에 둡니다(실무 방법). 문자열 검사는 우회될 수 있으므로 위 계정 권한 뒤의 두 번째 층으로만 씁니다.
- **LIMIT 강제**: 모델이 `LIMIT`을 안 쓰면 전체 노드가 돌아와 prompt가 터집니다. 코드가 행 수를 자르고(LangChain `top_k`가 이 역할), 몇 행에서 잘렸는지 알립니다.
- **질의 시간 제한**: Neo4j에는 트랜잭션이 끝나야 하는 최대 시간을 정하는 설정 `db.transaction.timeout`이 있습니다. 홉이 많은 쿼리가 DB를 붙잡지 않게 값을 정해 둡니다.

돌아온 행의 문자열도 <Term>untrusted</Term>일 수 있습니다. 규정 이름 속성에 숨은 지시문이 들어 있으면 읽는 순간 prompt로 들어옵니다. 결과를 근거로 넣는 방법은 [지식 그래프](./knowledge-graph.md)의 "그래프 결과를 prompt에 넣기"를 봅니다.

## 평가

LLM이 쓴 쿼리가 맞는지는 쿼리 글자를 비교하지 말고 실행 결과를 비교합니다. 같은 뜻의 쿼리가 글자로는 다르게 쓰일 수 있기 때문입니다. 질문과 정답 쿼리 쌍을 만들어 두고 생성한 쿼리와 정답 쿼리를 둘 다 실행해 결과 행 집합이 같은지 봅니다.

`rows(q)`는 쿼리 q를 DB에서 실행해 결과 행을 정렬한 리스트로 돌려주는 도우미 함수입니다(DB 연결 코드는 생략합니다). 쿼리가 문법 오류면 예외가 납니다.

```python
def judge(generated, gold):
    try:
        got = rows(generated)            # 실행하고 행을 정렬해 받는다
    except Exception:
        return "syntax_error"
    if got == rows(gold): return "match"
    return "empty" if not got else "different"
```

앞의 Kuzu 그래프에 이 함수를 돌리면 `WHERE`로 바꿔 쓴 쿼리는 `match`, `관리한다` 쿼리는 `syntax_error`, `Person-MANAGES->Rule` 쿼리는 `empty`입니다(Neo4j에서는 앞의 알림 때문에 `syntax_error`도 `empty`로 나옵니다). 그런데 `MATCH (p:Person) RETURN p.name`도 `match`가 나옵니다. 이 그래프에는 사람이 김민수 한 명뿐이라 틀린 쿼리가 우연히 같은 결과를 냅니다. 정답 쿼리와 오답 쿼리의 결과가 갈리도록 데이터를 구성해 둡니다.

20문항을 돌려 이렇게 나왔다고 합시다.

| 분류 | 문항 수 | 비율 |
| --- | --- | --- |
| 결과 일치 | 15 | 0.75 |
| 문법 오류 | 2 | 0.10 |
| 빈 결과 | 2 | 0.10 |
| 결과는 있으나 다름 | 1 | 0.05 |

정답률 0.75만 보면 어디를 고칠지 모릅니다. 분해하면 문법 오류 2개는 `EXPLAIN` 검증으로, 빈 결과 2개는 스키마 방향과 개체 표기 점검으로 갈립니다. 문항 수가 적어서 비율 한두 개의 차이는 우연일 수 있으니 문항을 늘려 가며 봅니다. 평가 세트 설계는 [벤치마크](../../evaluation/benchmarks.md)에서 이어집니다.

## 정리

1. 빈 결과는 오류가 아니라 가장 흔한 조용한 실패
   - Neo4j는 없는 관계 유형에도 `UnknownRelationshipTypeWarning` 알림만 달고 빈 결과를 돌려줌. 행만 읽으면 "없음"과 "틀린 쿼리"가 구분되지 않음
   - 질의 결과에 알림까지 담아 에이전트에 전달. 빈 결과는 "그래프에서 찾지 못함"으로 표시
2. 스키마는 관계 유형, 양쪽 라벨, 방향까지 정확히
   - `관리한다`처럼 한국어로 지어낸 이름이나 뒤집은 화살표는 스키마에 패턴 형태로 적어 줘야 줄어듦
   - 개체 이름은 후보를 DB에서 먼저 찾아 그래프의 표기로 맞춤
3. 쓰기 방지는 DB 계정에서
   - `reader` 역할의 읽기 전용 계정이 기준이고 키워드 차단과 prompt 지시는 그 뒤의 보조 수단
   - `GraphCypherQAChain`은 `allow_dangerous_requests=True` 없이는 만들어지지 않고 문서가 credential 범위를 좁히라고 경고

## 퀴즈

<Quiz items={[
  {ask: 'Neo4j에서 LLM이 존재하지 않는 관계 유형으로 쿼리를 썼습니다. 에이전트는 어떤 결과를 받습니까?', opts: ['문법 오류가 나서 바로 알 수 있다', '쿼리는 실행되고 알림과 함께 빈 결과가 돌아와서, 행만 보면 "해당 정보 없음"과 구분되지 않는다', '관계 유형이 가장 비슷한 것으로 자동으로 바뀐다'], ans: 1, why: 'Neo4j는 없는 관계 유형에 UnknownRelationshipTypeWarning 알림을 달 뿐 질의를 그대로 실행합니다. 결과가 비어 있어도 쿼리가 틀렸는지 데이터가 없는지는 알림이나 스키마를 봐야 압니다.'},
  {ask: '시스템 prompt에 "데이터를 수정하거나 삭제하는 쿼리는 쓰지 마세요"를 넣고 에이전트 DB 계정은 쓰기 권한이 있는 관리자 계정을 그대로 썼습니다. 안전합니까?', opts: ['아니다. 모델이 쓰는 쿼리는 말이 아니라 계정 권한이 막아야 하므로 reader 같은 읽기 전용 역할을 주어야 한다', '안전하다. 모델이 지시를 따른다', '쿼리 끝에 LIMIT만 붙이면 충분하다'], ans: 0, why: 'LangChain 문서도 credential을 필요한 권한만으로 좁히라고 경고합니다. prompt 지시는 속으면 무력하고 쓰기 권한이 있는 계정은 모델이 쓴 DELETE를 그대로 실행합니다.'},
]} />

<details>
<summary>더 깊이: Text2Cypher 연구와 평가 데이터</summary>

- Ozsoy 외(2024, arXiv 2412.10064)는 공개된 자원 25개를 찾아 질문, 스키마, Cypher 쌍이 있고 라이선스가 맞는 16개를 합치고 정리해 44,387건의 데이터셋을 만들었습니다. 학습 39,554건, 시험 4,833건입니다. 시험 셋의 51.12%(2,471건)에는 실행 가능한 DB 참조가 있습니다.
- 정리 단계에서 쿼리를 `EXPLAIN`으로 돌려 문법 오류가 난 것을 뺐습니다. 이것이 문법 검증 완화책의 근거입니다.
- 평가는 두 가지입니다. 번역 기반은 생성 쿼리와 정답 쿼리의 글자를 Google-BLEU 등으로 비교하고 실행 기반은 둘을 DB에서 실행해 결과를 정렬한 문자열로 바꿔 Exact Match 등으로 비교합니다. 위 평가 절의 방식이 실행 기반입니다.
- 논문은 LLM이 복잡한 multi-hop 쿼리에서 불완전하거나 틀린 출력을 내기 쉽다고 씁니다. 공개된 고품질 Text2Cypher 데이터가 적은 것도 어려움으로 꼽습니다. 코드에 특화된 모델이 일반 모델보다 낫지 않았는데 저자들은 Cypher가 자연어에 가까워서일 수 있다고 추정합니다.
- 벤치마크한 모델 중 GPT-4o 등 큰 폐쇄 모델이 가장 좋았습니다. 같은 데이터로 fine-tuning하면 기반 모델보다 Google-BLEU와 Exact Match가 올랐다고 보고합니다. 구체 수치는 이 문서에서 확인하지 않았고 다른 그래프와 스키마에서 같은 값이 나온다고 가정하지 않습니다.
- Neo4j 서버의 `reader` 역할과 `db.transaction.timeout` 설정은 Operations Manual에서, 알림은 Status codes 문서에서 확인했습니다. 설정 이름과 기본값은 버전별로 다를 수 있으니 쓰는 버전의 문서를 봅니다.

참고 자료

- Makbule Gulcin Ozsoy 외, Text2Cypher: Bridging Natural Language and Graph Databases (2024). https://arxiv.org/abs/2412.10064
- Neo4j, Cypher Manual: https://neo4j.com/docs/cypher-manual/current/queries/basic/ , 쿼리 계획(EXPLAIN과 PROFILE): https://neo4j.com/docs/cypher-manual/current/planning-and-tuning/execution-plans/
- Neo4j, 알림 목록(UnknownRelationshipTypeWarning): https://neo4j.com/docs/status-codes/current/notifications/all-notifications/
- Neo4j, 내장 역할(reader, editor): https://neo4j.com/docs/operations-manual/current/authentication-authorization/built-in-roles/
- Neo4j, 설정(db.transaction.timeout): https://neo4j.com/docs/operations-manual/current/configuration/configuration-settings/
- LangChain, GraphCypherQAChain 레퍼런스: https://reference.langchain.com/python/langchain-neo4j/chains/graph_qa/cypher/GraphCypherQAChain , Neo4j 통합 문서: https://docs.langchain.com/oss/python/integrations/graphs/neo4j_cypher.md , 소스: https://github.com/langchain-ai/langchain-neo4j

</details>
