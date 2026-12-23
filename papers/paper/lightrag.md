---
title: "LightRAG: Simple and Fast Retrieval-Augmented Generation"
sidebar_position: 8
sidebar_custom_props:
  summary: "단순하고 빠른 RAG"
  year: 2024
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

Zirui Guo, Lianghao Xia, Yanhua Yu, Tu Ao, Chao Huang (BUPT, 홍콩대). *arXiv*, 2024 (v3 2025-04). [원문 PDF](https://arxiv.org/pdf/2410.05779)

## 세 줄 요약

1. 문서를 <Term>청크</Term>로 잘라 벡터로만 찾는 <Term>RAG</Term>는 개체 사이의 관계를 못 보고, 그래프를 쓰는 <Term>GraphRAG</Term>는 질의마다 <Term>커뮤니티</Term> 요약을 훑어 비싸다. LightRAG는 개체와 관계를 그래프로 만들되 커뮤니티 요약 없이 개체·관계에 검색 키를 붙여 바로 찾는다.
2. 질의에서 구체적인 낱말(low-level keyword)과 주제 낱말(high-level keyword)을 따로 뽑아, 앞의 것은 <Term>개체</Term>에, 뒤의 것은 관계에 맞추고 한 칸 이웃까지 모아서 답한다(dual-level retrieval).
3. 새 문서는 같은 색인을 돌려 기존 그래프와 합집합만 하면 된다. Legal 데이터에서 GraphRAG가 검색 한 번에 약 610,000 <Term>token</Term>을 쓰는 동안 LightRAG는 100 token 미만, API 호출 한 번이다. 품질은 <Term k="LLM 심판">LLM 판정</Term> 승률로 GraphRAG와 비슷하거나 약간 앞선다.

## 내용

### 풀려던 문제

청크 기반 RAG는 질의와 비슷한 청크 <Term>top-k</Term>를 가져온다. 이 방식에는 두 가지 약점이 있다. 하나는 평평한 청크 모음이라 "전기차가 도시 공기와 대중교통에 어떤 영향을 주나"처럼 여러 문서에 흩어진 개체와 관계를 엮어야 하는 질문에 조각난 답이 나온다는 것이다. 다른 하나는 top-k만 보므로 전체를 아우르는 질문에 약하다는 것이다. [GraphRAG](../learn/ai/rag/graph/graph-rag.md)는 개체 그래프를 만들고 커뮤니티 요약으로 이를 풀었지만, 전체 질문에 답할 때 커뮤니티 보고서를 일일이 훑고, 문서가 바뀌면 커뮤니티를 다시 만들어야 한다. LightRAG의 목표는 그래프의 이점은 두고 이 두 비용을 없애는 것이다.

### 구조: 색인기, 검색기, 생성기

논문은 RAG를 세 부분으로 적는다. 색인기 \(\varphi\), 검색기 \(\psi\), 생성기 \(G\)다.

\[
\mathcal{M}(q; \mathcal{D}) = G\big(q,\ \psi(q;\ \hat{\mathcal{D}})\big), \qquad \hat{\mathcal{D}} = \varphi(\mathcal{D})
\]

\(\mathcal{D}\)는 문서 묶음, \(\hat{\mathcal{D}}\)는 색인 결과(그래프와 검색 키), \(q\)는 질의다. LightRAG의 새로움은 \(\varphi\)(그래프 색인)와 \(\psi\)(두 단계 검색)에 있다.

### 색인: 그래프에 검색 키를 붙인다

각 청크 \(D_i\)에서 LLM이 세 단계를 거친다.

\[
\hat{\mathcal{D}} = (\hat{V}, \hat{E}) = \text{Dedupe} \circ \text{Prof}(V, E), \qquad V, E = \bigcup_{D_i \in \mathcal{D}} \text{Recog}(D_i)
\]

- **Recog(추출, 논문 본문에서는 R)**: 청크에서 개체(node)와 관계(<Term k="엣지">edge</Term>)를 뽑는다. 예: "Cardiologists"와 "Heart Disease", 관계는 "Cardiologists diagnose Heart Disease". → [개체 추출](../learn/ai/rag/graph/entity-extraction.md)
- **Prof(프로파일링, P)**: 개체와 관계마다 키-값 쌍 \((K, V)\)를 LLM이 만든다. 키 \(K\)는 검색에 쓸 낱말이나 짧은 구, 값 \(V\)는 원문 조각을 요약한 문단이다. 개체의 키는 이름 하나이고, 관계의 키는 여러 개일 수 있으며 연결된 개체에서 뽑은 전체 주제도 포함한다.
- **Dedupe(중복 제거, D)**: 다른 청크에서 나온 같은 개체와 관계를 합쳐 그래프를 줄인다. → [그래프 자동 구축](../learn/ai/rag/graph/graph-construction.md)

색인 비용은 청크 하나에 LLM 호출 한 번 꼴이라 호출 수가 (전체 token ÷ 청크 크기)다. 논문의 청크 크기 1200으로 Legal(5,081,069 token)을 나누면 약 4,234번이다. 이 계산은 추가 추출(<Term>gleaning</Term>)을 뺀 값이고, 논문이 직접 적은 숫자가 아니라 표의 token 수로 계산한 값이다.

### 작은 예: 두 청크에서 그래프가 만들어지기까지

(논문의 예시 문장으로 만든 설명용 예다.)

```text
청크 A: "Cardiologists diagnose Heart Disease."
청크 B: "Cardiologists treat Heart Disease patients with medication."

Recog  → A: 개체 2, 관계 1 / B: 개체 3(Cardiologists, Heart Disease, Medication), 관계 2
        (합쳐서 개체 5, 관계 3)
Dedupe → 개체 3(Cardiologists, Heart Disease, Medication), 관계 3 유지
Prof   → 개체 "Cardiologists"            키: [Cardiologists]
         관계 (Cardiologists, Heart Disease)  키: [diagnose, medical specialties]
         관계 (Cardiologists, Medication)     키: [treat, medication]
```

같은 이름의 개체는 하나로 합치고, 관계는 각자 키를 갖는다. 이름이 정확히 같지 않으면(예: "Cardiologist"와 "heart doctors") Dedupe가 어떻게 합칠지는 논문이 설명하지 않는다.

### 검색: 두 종류의 낱말을 따로 맞춘다

질의를 둘로 나눈다. 구체적 질의("『오만과 편견』은 누가 썼나")는 특정 개체의 속성이나 관계를 묻고, 추상적 질의("AI가 현대 교육에 어떤 영향을 주나")는 여러 개체에 걸친 주제를 묻는다. 검색은 세 단계로 한다.

1. **낱말 추출**: LLM이 질의에서 local keyword \(k^{(l)}\)(구체적 낱말)와 global keyword \(k^{(g)}\)(주제 낱말)를 JSON으로 뽑는다.
2. **낱말 맞추기**: <Term>벡터 DB</Term>에서 local keyword는 개체와, global keyword는 관계의 검색 키와 맞춘다.
3. **이웃 모으기**: 찾은 개체와 관계의 한 칸 이웃을 더한다.

\[
\{\, v_i \mid v_i \in V \ \wedge\ (v_i \in N_v \ \vee\ v_i \in N_e) \,\}
\]

\(N_v\)는 찾은 개체 노드의 한 칸 이웃 노드, \(N_e\)는 찾은 관계 edge의 한 칸 이웃 노드다. 이 이웃 덕에 한 번 찾으면 연결된 맥락이 같이 따라온다.

질의 "심장 전문의는 어떤 병을 다루나?"를 위 그래프에 넣으면 이렇게 된다(역시 설명용).

```text
local keyword  = ["Cardiologists"]        → 개체 Cardiologists 에 맞음
global keyword = ["medical specialties"]  → 관계 (Cardiologists, Heart Disease) 에 맞음
한 칸 이웃    → Heart Disease, Medication 노드가 따라옴
```

### 생성: 값을 이어 붙여 한 번에 답한다

찾은 개체와 관계의 값 \(V\)(이름, 설명, 원문 발췌)와 원문 청크를 질의와 함께 한 prompt에 넣어 LLM이 답한다. 논문 그림 3은 검색 결과를 개체, 관계, 텍스트 청크 세 부분으로 나눠 보인다.

### 증분 갱신

새 문서 \(D'\)이 오면 같은 색인 \(\varphi\)를 \(D'\)에만 돌려 \(\hat{\mathcal{D}}'=(\hat{V}', \hat{E}')\)을 얻고, 기존 그래프와 노드 집합끼리, 엣지 집합끼리 합집합을 한다. 기존 연결은 그대로고 전체를 다시 만들지 않는다. 의사코드나 복잡도 식은 논문에 없다.

### 실험 설정

- **데이터**: <Term>UltraDomain</Term>(대학 교재 428권, 18개 분야)에서 4개를 골랐다.

| 데이터 | 문서 수 | token 수 |
| --- | --- | --- |
| Agriculture | 12 | 2,017,886 |
| CS | 10 | 2,306,535 |
| Legal | 94 | 5,081,069 |
| Mix | 61 | 619,009 |

- **질문**: GraphRAG 논문의 방식으로 사용자 5명 × 과제 5개 × 질문 5개를 만들어 데이터마다 125개다.
- **비교 대상**: <Term>NaiveRAG</Term>(청크 벡터 검색), RQ-RAG(질의 분해와 재작성), <Term>HyDE</Term>(가상 문서를 만들어 검색), GraphRAG.
- **설정**: LightRAG의 모든 LLM 작업은 GPT-4o-mini, 청크 1200 token, gleaning 1회(GraphRAG와 LightRAG 동일), 벡터 저장소는 nano-vectordb.
- **평가**: GPT-4o-mini가 두 답을 짝지어 비교해 Comprehensiveness(포괄성), Diversity(다양성), Empowerment(독자가 판단할 힘을 주는가), Overall(앞의 셋에서 종합)에서 승자를 고른다. 두 답의 순서는 바꿔 가며 넣어 <Term k="position bias">위치 편향</Term>을 줄였다.

### 결과 1: 승률

표의 숫자는 짝 비교에서 LightRAG가 이긴 비율(%)이다. 질문 125개에 대한 판정 비율이라 한 칸의 차이가 작을 때는 <Term>신뢰구간</Term>이 겹칠 수 있다(논문은 <Term>오차 막대</Term>를 싣지 않았다).

| Overall 승률 | NaiveRAG | RQ-RAG | HyDE | GraphRAG |
| --- | --- | --- | --- | --- |
| Agriculture | 67.6 | 67.6 | 75.2 | 54.8 |
| CS | 61.2 | 62.0 | 58.4 | 52.0 |
| Legal | 84.8 | 85.6 | 73.6 | 52.8 |
| Mix | 60.0 | 60.0 | 57.6 | 49.6 |

청크 기반 세 방법에는 모든 데이터에서 앞선다. 특히 문서가 많은 Legal에서 격차가 크다(NaiveRAG에 84.8%). GraphRAG와는 52~55%로 근소하게 앞서고, Mix에서는 반대로 GraphRAG가 Comprehensiveness와 Overall에서 50.4% 대 49.6%로 앞선다. 가장 크게 앞서는 항목은 Diversity다(GraphRAG에 Agriculture 77.2%, Legal 73.6%).

### 결과 2: 절제 실험

LightRAG의 구성요소를 빼고 NaiveRAG와 비교한 Overall 승률이다(Agriculture / CS / Legal / Mix).

| 변형 | 뺀 것 | Overall 승률 |
| --- | --- | --- |
| 전체 LightRAG | 없음 | 67.6 / 61.2 / 84.8 / 60.0 |
| −High | 주제 낱말 검색(구체적 검색만) | 64.8 / 56.0 / 78.0 / 57.6 |
| −Low | 구체적 낱말 검색(주제 검색만) | 65.2 / 56.4 / 81.2 / 64.8 |
| −Origin | 검색 결과의 원문 청크 | 74.4 / 60.8 / 84.4 / 55.6 |

두 단계 검색 중 하나를 빼면 대체로 떨어지지만 −Low의 Mix는 오히려 올라 항상 그렇지는 않다. 논문은 −High가 거의 모든 항목에서 뚜렷하게 떨어진다고 말한다. −Origin은 원문 없이 개체·관계 값만 넣어도 크게 안 떨어지고 Agriculture에서는 올랐다. 그래프에서 뽑은 요약만으로 충분한 경우가 있다는 뜻으로 읽는다.

### 결과 3: 비용 (Legal 데이터)

- **GraphRAG 검색**: 커뮤니티 1,399개 중 2단계 610개를 쓰고 보고서가 평균 약 1,000 token이라 질의마다 약 610,000 token이다. 논문은 이것을 수백 번의 API 호출로 설명한다(호출당 최대 token \(C_{max}\)는 밝히지 않음).
- **LightRAG 검색**: 낱말 추출과 검색에 100 token 미만, API 호출 한 번이다.
- **<Term k="증분 갱신(그래프)">증분 갱신</Term>**: GraphRAG는 커뮤니티를 다시 만들어 \(1{,}399 \times 2 \times 5{,}000\) token과 \(1{,}399 \times 2 + C_{extract}\) 호출이 더 든다. LightRAG는 새 문서의 추출 비용(\(T_{extract}\) token, \(C_{extract}\) 호출)만 든다. 추출 자체의 비용은 둘이 비슷하다고 논문이 말한다.

### 사례

논문의 표 3은 "feature 값을 정규화하는 방법"을 묻는 질문의 답을 비교한다. 두 답 모두 질문과 달리 영화 추천 지표를 이야기하고 있어 질문과 답이 어긋난 사례다. 그 안에서 LightRAG는 MAPK, Precision/Recall, RMSE/MSE, AUC, F-Measure, 사용자 참여도를 늘어놓았고 판정은 네 항목 모두 LightRAG였다. 논문은 구체적 검색이 Empowerment, 주제 검색이 Diversity에 기여한다고 설명한다.

## 정리

1. 개체·관계에 검색 키를 붙이는 것이 핵심
   - 청크 대신 그래프의 노드와 엣지를 검색 단위로 삼음. 질의는 낱말로 바뀌어 그 키에 맞춰짐
   - 커뮤니티 탐지와 보고서 생성이 없어 색인이 단순하고 검색이 가벼움. 대신 전체를 요약하는 질문은 커뮤니티 보고서가 하던 일을 키 맞추기와 이웃 확장으로 대신함
2. 질의를 두 종류로 나눠 검색
   - 구체적 질의는 개체, 주제 질의는 관계에 맞춤. 둘을 함께 써야 성능이 가장 안정적(−High가 가장 많이 떨어짐)
   - 한 칸 이웃을 더해 연결 맥락을 가져옴 → [검색](../learn/ai/rag/retrieval.md)
3. 증분 갱신은 합집합으로 처리
   - 새 문서만 색인해 합치므로 GraphRAG처럼 커뮤니티를 다시 만들 필요가 없음
   - 실제 서비스에서는 같은 개체의 다른 이름을 합치는 문제가 남음 → [그래프 자동 구축](../learn/ai/rag/graph/graph-construction.md)
4. 승률은 LLM 판정이라 조건부로 읽기
   - 판정도 GPT-4o-mini, 생성도 GPT-4o-mini이고 질문은 125개, 사람 평가나 오차 막대는 없음
   - GraphRAG와의 차이는 근소하고 Mix에서는 GraphRAG가 앞섬. 확실한 이득은 비용 쪽

## 퀴즈

<Quiz items={[
  {ask: 'LightRAG가 GraphRAG보다 질의 비용이 훨씬 낮은 가장 큰 이유는 무엇인가요?', opts: ['더 작은 LLM을 써서', '커뮤니티 보고서 수백 개를 훑지 않고 개체·관계의 검색 키에 바로 맞추기 때문', '검색할 때 그래프를 쓰지 않아서'], ans: 1, why: 'GraphRAG는 Legal에서 610개 커뮤니티 보고서(약 610,000 token)를 쓰지만 LightRAG는 낱말 추출과 검색에 100 token 미만, 호출 한 번입니다. 같은 모델(GPT-4o-mini)로 비교한 결과입니다.'},
  {ask: '질의 "AI가 현대 교육에 어떤 영향을 주나?"에서 주로 쓰이는 낱말은 어느 쪽이고, 어디에 맞추나요?', opts: ['local keyword, 개체', 'global keyword, 관계', '둘 다 개체'], ans: 1, why: '여러 개체에 걸친 주제를 묻는 추상적 질의라서 high-level(global) keyword가 중심이고, 이것을 관계의 검색 키에 맞춥니다. local keyword는 개체 이름 같은 구체적 낱말입니다.'},
  {ask: '표에서 GraphRAG와 비교한 LightRAG의 Overall 승률로 맞는 설명은?', opts: ['모든 데이터에서 70% 이상으로 압도한다', 'Agriculture, CS, Legal에서는 52~55%로 근소하게 앞서고 Mix에서는 GraphRAG가 앞선다', '모든 데이터에서 GraphRAG에 진다'], ans: 1, why: 'Overall 54.8, 52.0, 52.8, 49.6입니다. 70% 이상은 NaiveRAG와 RQ-RAG처럼 청크 기반 방법과 비교한 결과에 나옵니다. GraphRAG와의 차이는 근소합니다.'},
]} />

<details>
<summary>더 깊이: 논문에 없는 것과 확인하지 못한 것</summary>

- 논문은 한계 절을 따로 두지 않았다. 효율과 효과가 좋고 LLM 추론 비용이 줄어든다는 결론만 있다.
- 검색의 매칭 점수 식, 유사도 함수, top-k, 가져오는 개체와 청크 수는 본문에 없다. 코드(github.com/HKUDS/LightRAG)의 설정을 봐야 한다.
- 추출, 프로파일링, 중복 제거의 prompt와 판정 prompt는 부록 그림(이미지)에 있어 본문 텍스트에서 읽지 못했다.
- 비용표의 \(C_{max}\), \(C_{extract}\), \(T_{extract}\)는 값이 없다. 본문의 "수백 번"은 \(610 \times 1{,}000\)을 호출당 token 한도로 나눈 값이다.
- 논문에는 판정 모델이 자기 계열의 답을 선호할 가능성이나 사람 평가에 대한 논의가 없다. 질문 125개의 오차 막대도 없다.
- 게재 학회는 읽은 본문(arXiv HTML v3)에 적혀 있지 않아 이 페이지에는 쓰지 않았다.
- 현재 구현은 논문과 다르다. 이 저장소의 [그래프 자동 구축](../learn/ai/rag/graph/graph-construction.md)에는 v1.5.8 기준의 저장소 설정, 병합 함수(`merge_entities`)와 기본 저장소가 정리돼 있다.
- 이 페이지는 arXiv HTML 본문을 읽고 썼고 PDF 원문의 그림은 열어 보지 않았다.

</details>

## 리뷰

GraphRAG에서 가장 비싼 부분인 커뮤니티 요약을 없애고 개체와 관계에 검색 키를 붙여 그래프를 그대로 색인으로 쓴 논문이다. 비용과 증분 갱신이 쉬운 점은 설득력 있다. 다만 품질 우위는 GPT-4o-mini의 승률 판정에서 나왔고 GraphRAG와는 근소해서, 문서 묶음을 한 번 그래프로 만들어 질의하는 용도에서 가벼운 출발점으로 보는 것이 맞다. 같은 개체의 다른 이름을 합치거나 사실이 바뀐 것을 반영하는 문제는 논문 밖에서 풀어야 한다.
