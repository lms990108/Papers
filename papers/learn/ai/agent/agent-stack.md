---
title: 에이전트 스택 지도 (agent stack)
sidebar_position: 5
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import StackMap from '@site/src/components/viz/agent/StackMap';
import AgentStackProblemSpots from '@site/src/components/viz/agent/AgentStackProblemSpots';
import Term from '@site/src/components/Term';

<Term>RAG</Term>나 <Term>에이전트</Term>를 만들면 <Term>벡터 DB</Term> 말고도 부품이 줄줄이 따라옵니다. 이 문서는 그 부품 12가지가 각각 무엇이고, 없으면 어떤 문제가 생기고, 대표 제품이 무엇이고, 쓰면 무엇이 대가인지 한 장에 정리한 지도입니다. 벡터 DB 자체는 [벡터 DB 선택](../rag/operations/vector-db-comparison.md)이 다룹니다. 제품 정보는 2026년 12월 기준으로 공식 문서에서 확인한 것만 적었고, 버전·가격·인기 지표는 빨리 바뀌어서 적지 않았습니다.

개발하다 보면 이런 곳에서 이 지도를 펼치게 됩니다.

- **"이것도 도입해야 하나" 하는 판단**: 블로그마다 스택이 다르게 나옵니다. 부품마다 없을 때의 문제를 알면 지금 필요한지 가릴 수 있습니다.
- **PoC에서 운영으로 넘어갈 때**: 데모는 되는데 재시도, 권한, 비용 추적이 없어서 막힙니다.
- **장애 원인을 찾을 때**: 답이 이상할 때 파서, 검색, 캐시, 모델 중 어디가 원인인지 구간별로 나눠 봐야 합니다.
- **팀 간 용어 맞출 때**: "메모리", "캐시", "상태"는 사람마다 다른 것을 가리킵니다.

## 문제점

처음 만드는 RAG는 보통 이렇게 시작합니다. PDF 몇 개를 읽어 <Term>청크</Term>로 자르고, <Term>임베딩</Term>해서 벡터 DB에 넣고, 질문이 오면 검색해서 모델 API에 붙여 보냅니다. 코드 200줄이면 돌아갑니다.

문제는 그다음에 하나씩 나옵니다. 스캔된 PDF에서 글자가 안 나옵니다. 표가 한 줄로 뭉개져서 숫자 열이 어긋납니다. 에이전트가 20단계 작업 중 12단계에서 죽으면 처음부터 다시 돌아야 합니다. 사용자가 늘면 같은 질문에 같은 비용을 계속 냅니다. 모델 제공사 하나가 느려지면 서비스 전체가 멈춥니다. 답이 틀렸는데 모델에 어떤 청크가 들어갔는지 기록이 없어서 원인을 못 찾습니다.

이 문제마다 이름 붙은 부품이 있습니다. 아래 그림은 위 문제가 처음 구조의 어느 단계에서 나오고 어떤 부품이 해결하는지 짝지어 둔 것입니다. 주황 번호는 뒤의 지도와 표에 나오는 부품 번호입니다.

<AgentStackProblemSpots />

부품을 전부 한꺼번에 도입하면 운영할 것만 늘어나고 정작 병목은 그대로입니다. 그래서 부품을 "무엇을 해결하는가"로 나눠 두고 겪은 문제 순서대로 붙입니다. 아래 지도가 그 기준표입니다.

## 전체 구조

요청이 흐르는 온라인 경로와, 문서를 미리 색인하는 오프라인 경로가 있습니다. 아래 그림의 위쪽 파란 영역이 온라인 경로입니다. 사용자의 요청이 <Term>가드레일</Term>을 지나 <Term>에이전트 루프</Term>에 들어가고 루프는 검색, 도구, 메모리를 불러 재료를 모은 뒤 <Term>게이트웨이</Term>를 거쳐 모델에 보냅니다. 아래쪽 보라 영역이 오프라인 경로입니다. 원본 문서를 <Term k="문서 파서">파서</Term>, <Term>청킹</Term>, 임베딩을 거쳐 벡터 DB와 그래프 DB에 넣습니다. 주황 동그라미의 숫자는 다음 절 표의 번호와 같습니다. 번호 칸이나 위쪽 버튼을 눌러 부품마다 없을 때 생기는 문제를 읽어 보고 지금 만드는 서비스에서 이미 겪는 문제가 몇 번인지 찾아보세요.

<StackMap />

## 부품 12가지 한눈에

| # | 부품 | 없으면 생기는 문제 | 대표 제품 (공식 문서로 확인) | 대가 |
| --- | --- | --- | --- | --- |
| 1 | 문서 파서 | 표·스캔 PDF가 깨져 들어가 검색 자체가 틀림 | Docling, Unstructured, LlamaParse, Apache Tika, Textract·Azure Document Intelligence·Document AI | 느림, 페이지당 비용, 레이아웃 오류가 조용히 섞임 |
| 2 | <Term>오케스트레이션</Term> | 루프·재시도·분기를 직접 짬 | <Term>LangGraph</Term>, LangChain, LlamaIndex, Haystack, DSPy, 모델사 Agent SDK | 추상화가 동작을 가림, 버전마다 API 변경 |
| 3 | 상태 저장소 | 긴 작업이 중간에 죽으면 처음부터, 승인 대기 불가 | LangGraph <Term>checkpointer</Term> (SQLite·PostgreSQL·Redis) | 단계마다 저장해 용량 증가, 재개 시 부작용 중복 |
| 4 | 메모리 계층 | 세션이 끝나면 사용자 정보를 잊음 | Mem0, Letta, Zep·Graphiti, LangGraph Store | 잘못된 기억이 쌓임, 오염 공격 경로 |
| 5 | 그래프 DB | 관계를 따라가는 질문에 약함 | Neo4j, Memgraph, FalkorDB, Amazon Neptune | 스키마·색인 작업이 큼, 쿼리 생성 오류 |
| 6 | 캐시 | 같은 질문에 같은 비용을 반복 | 정확 일치, <Term k="시맨틱 캐시">시맨틱</Term>(Redis LangCache, GPTCache), 모델 API <Term>prompt caching</Term> | 권한 다른 사용자에게 답이 샘, 오래된 답 |
| 7 | 도구 연결 | 도구마다 연결 코드를 새로 짬 | 함수 호출, <Term>MCP</Term> | 도구 설명이 <Term>prompt</Term>를 차지, 신뢰 경계 확대 |
| 8 | 게이트웨이 | 모델 교체·<Term>폴백</Term>·비용 집계가 앱마다 제각각 | LiteLLM, OpenRouter, Portkey | hop 추가, 장애 지점 추가 |
| 9 | 서빙 엔진 | 직접 호스팅한 모델이 느리고 GPU 낭비 | <Term>vLLM</Term>, <Term>SGLang</Term>, TensorRT-LLM, llama.cpp, Ollama | GPU 운영 부담 |
| 10 | 관측·평가 | 틀린 답의 원인을 모름 | LangSmith, Langfuse, Arize Phoenix, OpenTelemetry <Term k="GenAI semantic conventions">GenAI 규약</Term> | 저장량, 민감 정보가 <Term>trace</Term>에 남음 |
| 11 | 가드레일·보안 | 주입·권한 우회에 무방비 | NeMo Guardrails, 각 SDK의 guardrail, <Term>ACL</Term> 필터, <Term>샌드박스</Term> | 지연과 오탐 |
| 12 | 큐·워크플로 엔진 | 오래 걸리는 일이 요청을 막음 | Temporal, Celery | 운영할 서비스가 하나 더 |

## 부품별 정리

### 1. 문서 파서

모델은 글자를 받지, PDF를 받지 않습니다. 파서가 문서를 글자(대개 markdown)로 바꿔 주는데, 여기서 틀리면 뒤의 모든 단계가 틀린 재료로 일합니다. 텍스트 PDF는 글자를 그대로 꺼내면 되지만 스캔본은 <Term>OCR</Term>(이미지에서 글자 읽기)이 필요하고, 표와 다단 편집은 읽는 순서까지 복원해야 합니다.

문서 종류를 기준으로 고릅니다. docx·html처럼 구조가 살아 있는 형식이 대부분이면 Apache Tika(1,000가지 넘는 형식에서 텍스트와 메타데이터를 꺼내는 ASF 프로젝트)로 충분한 경우가 많습니다. PDF 레이아웃이 문제면 Docling(MIT 라이선스 오픈소스, 레이아웃·읽기 순서·표 구조·OCR 포함, IBM Research Zurich에서 시작해 LF AI & Data가 호스팅)처럼 레이아웃을 분석하는 도구를 씁니다. Unstructured의 오픈소스 라이브러리는 문서가 말하기를 "빠른 프로토타입의 출발점"이고, 최신 <Term>VLM</Term>(이미지를 읽는 모델)·튜닝된 OCR·더 나은 표 추출은 호스팅 API 쪽에 있습니다. LlamaParse는 정확도와 비용을 바꾸는 등급(tier)이 있고, 쉬운 페이지는 싼 등급으로 보내는 Cost Optimizer를 제공하는 호스팅 서비스입니다. AWS Textract, Azure Document Intelligence, Google Document AI 같은 클라우드 OCR은 표·양식 추출에 강하게 설계돼 있고 페이지 단위 과금입니다.

조심할 점은 오류가 조용하다는 것입니다. 표 열이 한 칸 밀려도 예외가 나지 않고, 틀린 숫자가 그대로 색인됩니다. 파서를 고를 때는 내 문서 20장에서 30장을 실제로 돌려 표와 읽기 순서를 눈으로 대조합니다. 대량 색인에서 파서가 병목이 되는 이야기는 [색인 파이프라인](../rag/operations/ingestion-pipeline.md), 청크 경계는 [청킹](../rag/chunking.md)을 봅니다.

### 2. 오케스트레이션과 프레임워크

에이전트 루프는 "모델 호출 → 도구 실행 → 결과를 붙여 다시 호출"의 반복입니다. 직접 짜면 50줄이지만 재시도, 분기, 병렬 실행, 중간 저장을 붙이면 금방 커집니다. 프레임워크는 이 반복 구조를 대신 제공합니다.

제품마다 추상화하는 대상이 다릅니다.

| 제품 | 추상화하는 것 (공식 설명 기준) |
| --- | --- |
| LangGraph | 상태·노드·간선으로 짜는 저수준 실행 런타임. <Term>durable execution</Term>(중간에 죽어도 저장된 지점부터 이어 가는 실행), <Term>human-in-the-loop</Term>(사람 승인), memory 제공 |
| LangChain | 모델·도구·에이전트 루프 추상화와 연동. LangGraph 위에 만들어짐 |
| LlamaIndex | 데이터 커넥터, 인덱스, query engine, 이벤트 기반 workflow (MIT) |
| Haystack | 직접 연결하는 pipeline(실행이 매번 같음)과 <Term>LLM</Term>에 맡기는 agent (deepset 오픈소스) |
| DSPy | prompt 대신 입출력 signature(입력·출력 필드 선언)를 쓰고, optimizer가 예시와 지표로 프로그램을 조정 |
| OpenAI Agents SDK | agent, <Term>handoff</Term>(다른 에이전트에 작업 넘기기), guardrail, session, tracing. 기본은 OpenAI Responses API이고 다른 제공사는 어댑터로 연결 |
| Claude Agent SDK | Claude Code와 같은 agent loop·내장 도구·hooks·MCP·권한·session을 라이브러리로 제공 |

프레임워크가 가리는 것은 실제로 모델에 들어가는 prompt입니다. 추상화 아래에서 시스템 prompt가 덧붙고 도구 설명이 삽입되는데, trace 없이는 보이지 않습니다. 버전마다 API 이름이 바뀌는 것도 대가입니다. 모델 호출 한두 번으로 끝나는 RAG라면 프레임워크 없이 SDK 직접 호출이 오히려 디버깅이 쉽습니다. 분기와 루프, 중간 저장이 필요해질 때 도입을 검토합니다. 흐름 설계는 [에이전트 워크플로](./agent-workflows.md)를 봅니다.

### 3. 에이전트 상태 저장소

에이전트가 20단계 작업 중 12단계에서 죽었다고 합시다. 상태를 저장하지 않았다면 1단계부터 다시 돌고, 그동안 쓴 모델 호출 비용도 날아갑니다. 사람의 승인을 기다리는 단계도 마찬가지입니다. 프로세스 메모리에만 상태가 있으면 승인이 3시간 뒤에 와도 받을 방법이 없습니다.

LangGraph에서는 이를 checkpointer가 맡습니다. 그래프를 컴파일할 때 checkpointer를 넘기고 실행할 때 `thread_id`(작업 하나를 구분하는 id)를 주면, 단계가 끝날 때마다 상태가 저장되고 같은 `thread_id`로 이어 실행됩니다. 공식 문서가 다루는 백엔드는 아래와 같습니다.

| 백엔드 | 용도 | 메모 |
| --- | --- | --- |
| `InMemorySaver` | 테스트 | 프로세스가 끝나면 사라짐 |
| `SqliteSaver` | 개발 | 파일 하나로 동작 |
| `PostgresSaver` / `AsyncPostgresSaver` | 운영 권장 | 처음 한 번 `setup()`으로 테이블 생성. `thread_id`는 255자 미만 |
| `RedisSaver` (`langgraph-checkpoint-redis`, Redis 쪽 문서) | 운영 선택지 | `ttl`로 오래된 checkpoint를 자동 삭제(단위는 분). `ttl`을 안 주면 직접 지울 때까지 남음 |

사람 승인(human-in-the-loop)은 `interrupt()`로 노드를 멈추고, 승인이 오면 `Command(resume=...)`로 같은 `thread_id`에 이어 붙입니다. 여기서 흔히 빠지는 함정은 재개할 때 노드가 처음부터 다시 실행된다는 점입니다. `interrupt()` 앞에 결제나 메일 발송 같은 부작용이 있으면 두 번 실행됩니다. 부작용은 `interrupt()` 뒤로 옮기거나 중복 방지 키를 둡니다.

비용은 용량입니다. 단계마다 상태 전체를 저장하므로 상태에 검색된 청크 수십 개를 통째로 두면 저장량이 단계 수에 비례해 불어납니다. 상태에는 청크 본문 대신 id를 두는 편이 낫습니다. 운영 중인 PostgreSQL이 이미 있으면 거기에 테이블을 추가하는 것이 새 서비스를 늘리는 것보다 부담이 작습니다. 구조는 [에이전트 워크플로](./agent-workflows.md)에 있습니다.

### 4. 메모리 계층

메모리는 두 층으로 나눠 생각합니다. 단기 기억은 지금 대화의 <Term>context window</Term>와 그 스레드의 <Term k="checkpoint (그래프 상태)">checkpoint</Term>입니다. <Term>장기 기억</Term>은 세션이 끝나도 남겨 두었다가 다음 대화에서 다시 꺼내는 저장소입니다. "사용자는 채식을 한다" 같은 사실이 대표적이고, 보통 벡터나 그래프에 저장해 검색으로 꺼냅니다. 장기 기억이 없으면 에이전트는 매 세션 처음 만난 사이로 시작합니다.

LangGraph는 스레드를 넘나드는 장기 기억용으로 Store(`InMemoryStore`, `PostgresStore` 등)를 둡니다. namespace를 `("memories", user_id)`처럼 사용자 id로 만들면 스레드가 달라도 같은 사용자의 기억을 읽습니다. 메모리 전용 제품도 있습니다. 모두 공식 문서에서 확인한 범위만 적습니다.

| 제품 | 방식 |
| --- | --- |
| Mem0 | LLM이 대화에서 사실·결정·선호를 추출해 저장하고 검색으로 꺼냄. 호스팅 Platform과 자체 호스팅 오픈소스가 있음 |
| Letta | 편집 가능한 memory block을 시스템 prompt에 고정하고 에이전트가 도구로 직접 수정. 모든 메시지를 DB에 저장해 context에서 밀려난 뒤에도 조회 가능 |
| Zep / Graphiti | Graphiti는 사실이 시간에 따라 바뀌는 것을 추적하는 temporal knowledge graph 오픈소스(Neo4j, FalkorDB, Amazon Neptune 위에서 동작). Zep은 이를 쓰는 관리형 서비스 |

대가는 기억의 품질입니다. 추출을 LLM이 하므로 잘못 요약한 사실이 그대로 저장되고, Mem0 문서처럼 추가만 하는 방식이면 낡은 사실과 새 사실이 같이 쌓입니다. 더 위험한 것은 오염입니다. 외부 문서에 숨은 지시가 한 번 기억으로 저장되면 다음 세션에서 신뢰받는 기록처럼 읽힙니다. 저장 단계에서 출처를 같이 남기고 untrusted 입력에서 나온 내용은 바로 쓰지 않는 방어는 [에이전트 보안](./agent-security.md)에 정리돼 있습니다.

### 5. 그래프 DB

벡터 DB는 "이 질문과 비슷한 글"을 찾고, 그래프 DB는 "이 회사의 자회사의 대표가 누구인가"처럼 관계를 따라가는 질문에 답합니다. 비슷한 글이 아무리 많아도 두세 step 건너야 나오는 사실은 청크 검색으로 모이지 않습니다. 그래서 개체와 관계를 저장한 [지식 그래프](../rag/graph/knowledge-graph.md)를 만들고 이를 검색에 쓰는 것이 [GraphRAG](../rag/graph/graph-rag.md)입니다. 자연어 질문을 <Term>Cypher</Term>(그래프 DB용 질의 언어) 질의로 바꾸는 부분은 [Text-to-Cypher](../rag/graph/text-to-cypher.md)를 봅니다.

| 제품 | 공식 문서에서 확인한 특성 |
| --- | --- |
| Neo4j | 네이티브 그래프 DB, Cypher, Community·Enterprise 에디션과 관리형 Aura. <Term>벡터 인덱스</Term>는 Lucene 기반 <Term>HNSW</Term>이고 두 에디션 모두 지원(`vector.hnsw.m` 등 설정) |
| Memgraph | 인메모리 그래프 DB, Bolt 프로토콜, Cypher와 벡터 검색 지원 |
| FalkorDB | Redis 또는 Valkey 모듈(Redis 8.0.0 이상), 희소 인접 행렬 저장, openCypher, 벡터 인덱스 지원, 관리형 Cloud 있음 |
| Amazon Neptune | 관리형. openCypher·Gremlin·SPARQL 지원. 메모리에서 분석하는 Neptune Analytics가 별도로 있음 |

대가는 앞단 작업입니다. 그래프를 쓰려면 문서에서 개체와 관계를 뽑아야 하고(보통 LLM이 뽑아서 비용이 들고 오류도 섞입니다), 스키마를 정하고, 질문마다 올바른 Cypher를 만들어야 합니다. 질문이 대부분 "이 문서에 뭐라고 적혀 있나" 유형이라면 그래프 DB는 필요 없습니다. 이미 PostgreSQL을 쓴다면 관계가 한두 단계로 단순한 경우 JOIN으로 먼저 풀어 봅니다.

### 6. 캐시

캐시는 세 종류이고 적중 조건이 전혀 다릅니다.

| 종류 | 적중 조건 | 절약하는 것 | 위험 |
| --- | --- | --- | --- |
| 정확 일치 | 요청 전체의 해시(내용을 짧은 값 하나로 줄인 지문)가 같음 (LiteLLM의 `redis`, `local`, `disk` 같은 유형) | 호출 전체 | 대화가 한 글자만 달라도 miss(적중 실패, 모델을 새로 호출) |
| 시맨틱 | 질문 임베딩이 임계값 안에서 비슷함 (Redis LangCache, GPTCache, LiteLLM의 `redis-semantic`) | 호출 전체 | 오답 재사용, 권한 누수 |
| prompt caching | 앞부분(<Term>prefix</Term>)이 <Term>token</Term> 단위로 완전히 같음. 모델 제공사 API가 처리 | prefix 입력 token 비용과 지연 | 앞부분이 조금만 달라도 miss |

prompt caching은 가장 안전한 첫 단계입니다. Anthropic API는 `cache_control`로 켜며 `tools`, `system`, `messages` 순서의 prefix를 저장하고 모델별 최소 길이(512 token에서 4,096 token까지)를 넘어야 하며 기본 수명은 5분입니다. 읽기는 기본 입력 가격의 0.1배인 모델이 많고(0.05배인 모델도 있어 가격표를 확인) 쓰기는 1.25배입니다. 공통 prefix가 10,000 token이고 5분 안에 10번 호출하는 경우를 계산합니다. 첫 호출은 캐시에 쓰는 비용(1.25배)이고 나머지 9번은 읽는 비용(0.1배)입니다.

```text
캐시 없음   10 × 10,000                      = 100,000 token분
캐시 있음   1.25 × 10,000 + 9 × 0.1 × 10,000 = 12,500 + 9,000 = 21,500 token분
비율        21,500 ÷ 100,000 = 21.5%
```

OpenAI는 기본으로 자동 적용되고(GPT-5.6 이상은 최소 1,024 token, 기본 수명 30분) 두 제공사 모두 조직 사이에 캐시를 공유하지 않습니다. 그래서 system prompt, 도구 정의, 공통 문서를 앞에, 사용자마다 달라지는 부분을 뒤에 둡니다. 원리와 적중률 계산은 [프롬프트 캐싱](../inference/prompt-caching.md), 저장되는 값의 정체는 [KV cache](../inference/kv-cache.md)에 있습니다.

시맨틱 캐시는 다르게 위험합니다. 캐시 키가 질문 임베딩뿐이면 A 부서 문서를 근거로 만든 답이 같은 질문을 한 B 부서 사용자에게 그대로 나갑니다. 제공사의 조직 간 격리는 내 서비스 안의 사용자 사이를 막아 주지 않습니다. 권한이 있는 검색을 쓰는 서비스라면 캐시 키나 필터에 권한 그룹을 포함하거나, 권한 필터가 적용된 답은 캐시하지 않습니다. LiteLLM 문서도 시맨틱 캐시가 에이전트 트래픽에서 심하게 틀릴 수 있다고 경고합니다. 도구 결과가 매번 달라지는 에이전트에서 질문만 같다고 답을 재사용하면 안 되기 때문입니다. 도입 순서는 prompt caching, 정확 일치, 시맨틱 순으로 잡습니다. 권한 필터는 [필터 검색](../rag/operations/filtered-hybrid-search.md)을 봅니다.

### 7. 도구 연결

함수 호출(<Term k="tool calling">function calling</Term>)은 모델 API에 도구의 이름과 인자 <Term k="schema">스키마</Term>를 JSON으로 넘기고, 모델이 호출할 도구와 인자를 고르게 하는 방식입니다. 도구가 내 코드 안에 있으면 이것으로 충분합니다. 문제는 도구가 늘고 앱이 여러 개일 때입니다. 같은 사내 시스템 연동을 앱마다 다시 짜게 됩니다.

MCP(Model Context Protocol, 자세한 구조는 [MCP](./mcp.md))는 이 연결을 표준으로 만든 오픈 프로토콜입니다. AI 앱인 <Term>host</Term>가 서버마다 client를 하나씩 만들고, server가 tools(실행 함수), resources(맥락 데이터), prompts(템플릿)를 노출합니다. 전송은 로컬 프로세스용 <Term>stdio</Term>와 원격용 <Term>Streamable HTTP</Term> 두 가지입니다. 이 설명은 프로토콜 버전 2026-07-28 문서 기준입니다. 한 번 만든 서버를 여러 앱이 재사용하는 것이 이점입니다.

대가는 두 가지입니다. 첫째는 <Term>context</Term> 비용입니다. 연결한 서버의 도구 설명이 전부 prompt에 들어가므로, MCP 공식 문서도 서버가 많은 client는 도구를 처음부터 다 싣지 않는 <Term>progressive tool discovery</Term>를 권합니다. 둘째는 신뢰 경계입니다. 서드파티 서버의 도구 설명과 출력도 모델이 읽는 글이라 주입 경로가 됩니다. 도구 설계는 [도구 호출](./tool-calling.md)에 있습니다.

### 8. LLM 게이트웨이와 라우터

앱이 모델 API를 직접 부르면 제공사마다 요청 형식이 다르고, 한 곳이 rate limit에 걸리거나 장애가 나면 앱도 같이 멈춥니다. 비용은 제공사 청구서를 보고 나서야 압니다. 게이트웨이는 앱과 모델 사이에 끼어 이 셋(교체, 폴백, 집계)을 한곳에서 처리합니다. 교체는 제공사를 바꿔 끼우는 일, 폴백은 장애가 나면 다른 모델로 자동으로 넘기는 일, 집계는 비용을 한곳에서 합산하는 일입니다.

LiteLLM은 100개가 넘는 모델을 OpenAI 형식으로 부르게 해 주는 MIT 라이선스 오픈소스입니다. 코드에서 쓰는 Python SDK(Router가 재시도·폴백·부하 분산)와 자체 호스팅하는 Proxy 서버(virtual key, 팀·사용자별 비용 추적, rate limit, 예산)로 나뉩니다. OpenRouter는 여러 모델을 한 엔드포인트로 제공하고 모델이 불가할 때 자동 폴백하는 호스팅 서비스입니다. Portkey는 게이트웨이와 관측을 함께 제공하고 게이트웨이는 오픈소스입니다.

대가는 hop(요청이 거치는 중간 지점) 하나와 장애 지점 하나입니다. 게이트웨이가 죽으면 모든 앱이 같이 죽으므로 이중화해야 합니다. 제공사 고유 기능(예를 들어 앞의 prompt caching 파라미터)이 게이트웨이를 통과해도 유지되는지 확인합니다. 모델을 하나만 쓰고 팀도 하나라면 도입 이유가 약합니다.

### 9. 모델 서빙 엔진

모델 API를 쓰면 이 부품은 필요 없습니다. 모델을 직접 호스팅할 때(데이터가 밖으로 못 나가거나, 호출량이 많아 GPU가 싸지거나, <Term k="fine-tuning">파인튜닝</Term> 모델을 쓸 때) 서빙 엔진이 필요합니다. 모델 파일을 그냥 로딩해 요청을 하나씩 처리하면 GPU가 놀기 때문에, 엔진은 여러 요청을 한꺼번에 묶어 처리하고 <Term>KV cache</Term> 메모리를 효율적으로 관리합니다.

| 엔진 | 용도 (공식 문서 기준) |
| --- | --- |
| vLLM | <Term>PagedAttention</Term>, <Term>continuous batching</Term>, <Term k="prefix cache">prefix caching</Term>, OpenAI 호환 서버. NVIDIA·AMD GPU와 CPU, 플러그인으로 TPU 등 지원. 서버 운영의 기본 선택지 |
| SGLang | RadixAttention, prefix caching, 다중 GPU. LMSYS가 호스팅. 서버용 |
| TensorRT-LLM | NVIDIA 라이브러리. in-flight batching, <Term k="quantization">양자화</Term>, <Term>speculative decoding</Term>, `trtllm-serve`. NVIDIA GPU 전용 |
| llama.cpp | C/C++ 구현(MIT). 노트북·CPU 같은 로컬 환경, OpenAI 호환 서버 포함 |
| Ollama | 로컬에서 모델을 받아 실행하는 도구(MIT). `localhost:11434`에서 REST API 제공, llama.cpp를 백엔드로 지원 |
| TGI | Hugging Face 엔진. 현재 유지보수 모드이며 공식 문서가 vLLM, SGLang, llama.cpp, MLX를 권장 |

대가는 GPU 운영입니다. 용량 산정, 장애 대응, 모델 업데이트를 직접 맡습니다. 엔진 선택은 서버(vLLM, SGLang, TensorRT-LLM)와 개발 PC(llama.cpp, Ollama)로 먼저 가릅니다. 배경은 [모델 서빙](../inference/serving.md)과 [효율적 추론](../inference/efficient-inference.md)에 있고, 임베딩·<Term k="reranker">리랭커</Term> 모델 서빙은 [임베딩·리랭커 서빙](../rag/operations/embedding-reranker-serving.md)이 다룹니다.

### 10. 관측과 평가

RAG 답이 틀렸을 때 원인은 파서, 청킹, 검색, 리랭커, prompt, 모델 중 어디에나 있습니다. 로그에 최종 답만 남아 있으면 구간을 나눠 볼 수 없습니다. 관측 도구는 요청 하나를 단계별 <Term>span</Term>(한 단계의 기록)의 묶음인 trace로 기록하고 화면에서 펼쳐 보게 해 줍니다.

Langfuse는 자체 호스팅 가능한 오픈소스로 tracing, session, 평가, prompt 관리를 제공하고 OpenTelemetry 위에 만들어졌습니다. Arize Phoenix는 OpenTelemetry(OTLP)와 OpenInference 계측으로 모델 호출·검색·도구 사용을 기록하고 평가를 붙입니다. LangSmith는 호스팅 서비스이며 cloud, hybrid, self-hosted 구성을 고를 수 있고 LangChain 밖의 SDK 연동도 안내합니다. OpenTelemetry는 GenAI용 semantic convention(span, metric, event 규약. MCP 포함)을 별도 저장소에서 관리하고 있어, 도구를 바꿔도 기록 형식을 유지하려면 이 규약을 따르는 쪽을 봅니다. 규약의 안정성 단계는 직접 확인하지 못했으므로 쓰기 전에 확인합니다.

trace에 반드시 남길 것은 아래와 같습니다.

- 원본 질문과 재작성된 질문
- 검색 결과의 청크 id, 점수, 적용된 필터
- 리랭커를 거친 뒤의 순서와 점수
- 모델에 실제로 들어간 prompt(어떤 청크가 어떤 순서로 들어갔는지)
- 단계별 token 수와 지연, 모델 이름, 캐시 적중 여부
- 도구 호출의 인자와 결과

대가는 저장량과 민감 정보입니다. prompt에는 사용자 질문과 문서 본문이 그대로 들어가므로 trace 저장소에도 같은 접근 제한과 보관 기간 정책이 필요합니다. 기록한 trace로 평가 데이터를 만드는 방법은 [RAG 평가](../evaluation/rag-evaluation.md)와 [에이전트 평가](../evaluation/agent-evaluation.md)를 봅니다.

### 11. 가드레일과 보안

가드레일은 입력과 출력, 도구 호출 앞뒤에 규칙을 끼워 넣는 검사 계층입니다. NVIDIA의 NeMo Guardrails(Apache 2.0)는 입출력, 도구 호출과 결과, RAG의 검색 결과(민감 정보 마스킹, 답이 근거와 맞는지 검증)를 검사합니다. OpenAI Agents SDK는 guardrail을 기본 구성 요소로 둡니다. 검사는 모델 호출 앞뒤에 붙으므로 지연이 늘고 오탐도 생깁니다.

가드레일보다 먼저 구조로 막을 것이 둘 있습니다. 하나는 권한 있는 검색입니다. 사용자가 볼 수 없는 문서(누가 어떤 문서를 볼 수 있는지 적은 목록이 ACL입니다)는 검색 단계에서 필터로 제외해야 하고 모델에게 "보여 주지 마"라고 시키는 것으로는 부족합니다. 방법은 [필터 검색](../rag/operations/filtered-hybrid-search.md)에 있습니다. 다른 하나는 코드 실행이나 파일 접근 도구를 샌드박스 안에서 돌리는 것입니다. 공격 유형과 방어 설계는 [에이전트 보안](./agent-security.md)에서 다룹니다.

### 12. 큐와 워크플로 엔진

색인이나 긴 에이전트 작업은 몇 분에서 몇 시간이 걸려서 요청 안에서 끝낼 수 없습니다. 작업을 큐에 넣고 worker가 처리하게 하면 요청은 바로 돌아옵니다. Celery는 Python 분산 작업 큐이고 broker(작업을 worker에 전달해 주는 중간 저장소)로 RabbitMQ와 Redis를 지원합니다. Temporal은 worker가 죽어도 event history를 재생해 중단된 지점부터 이어 가는 durable execution 엔진이며 며칠짜리 대기도 코드 안에서 표현합니다. 대량 색인에서 재시도와 배치는 [색인 파이프라인](../rag/operations/ingestion-pipeline.md)에서 이어집니다. 에이전트 상태 저장(3번)으로 충분한 작업에 Temporal까지 도입할 필요는 없습니다.

## 처음 최소 구성과 늘어나는 순서

한 번에 짓지 않고 문제가 나올 때 한 층씩 추가합니다. 아래는 하나의 예시 순서이고, 서비스 성격에 따라 앞뒤가 바뀝니다.

| 순서 | 상황 | 추가하는 것 |
| --- | --- | --- |
| 1 | 문서 수백에서 수천 개, 사용자 소수 | 파서 하나, 이미 쓰는 DB의 pgvector([벡터 DB 선택](../rag/operations/vector-db-comparison.md)), 프레임워크 없이 모델 SDK 직접 호출. 질문·청크 id·점수를 JSON 로그로 남김. 문서에 접근 권한이 있다면 ACL 필터는 이때 넣음 |
| 2 | 답이 틀리는 사례가 나옴 | trace 도구(10)와 질문 세트 평가([RAG 평가](../evaluation/rag-evaluation.md)) |
| 3 | 에이전트 루프가 길어지고 중간 실패·승인이 생김 | 오케스트레이션(2)과 checkpointer(3). 운영 DB를 재사용 |
| 4 | 비용과 지연이 문제 | prompt caching → 정확 일치 캐시 → (필요하면) 시맨틱 캐시(6) |
| 5 | 색인이 커져 한 요청 안에서 못 끝남 | 큐(12), 파서 교체·병렬화 |
| 6 | 모델이 여러 개이거나 팀이 여럿 | 게이트웨이(8). 자체 모델이면 서빙 엔진(9) |
| 7 | 요구사항에 "관계 질문"·"사용자별 기억"이 명시됨 | 그래프 DB(5), 메모리 계층(4) |

ACL을 처음부터 넣는 이유는 나중에 붙이기 가장 어려운 부품이기 때문입니다. 색인된 청크에 권한 정보가 없으면 전체를 다시 색인해야 합니다.

## 과설계를 거르는 질문

처음부터 그래프 DB, 메모리 서비스, 게이트웨이를 다 넣은 스택은 흔합니다. 부품을 추가하기 전에 아래 질문에 답해 봅니다.

1. 이 부품이 없어서 실제로 겪은 문제가 있는가. 없다면 보류합니다.
2. 이미 운영 중인 것(PostgreSQL, Redis)으로 같은 일을 할 수 있는가. 새 서비스는 장애·백업·권한 관리 대상이 하나 늘어납니다.
3. 도입한 뒤 효과를 어떻게 측정하는가. 측정 수단(trace, 평가 세트)이 없으면 좋아졌는지 알 수 없습니다.
4. 빼기 쉬운가. 프레임워크와 메모리 서비스는 데이터와 코드에 스며들어 나중에 걷어 내기 어렵습니다.
5. 새 공격 경로나 권한 구멍을 만드는가. 캐시, 메모리, MCP 서버는 이 질문에서 걸리는 경우가 많습니다.

## 정리

1. 부품은 겪은 문제 순서대로 붙임
   - 벡터 DB 하나와 직접 호출로 시작, trace와 평가가 첫 추가 부품
   - 그래프 DB·메모리 서비스·게이트웨이는 요구사항이 생긴 뒤 도입
2. 오류가 조용한 곳은 파서와 캐시
   - 파서는 표가 밀려도 예외 없이 색인됨. 내 문서 20장에서 30장을 눈으로 대조
   - 시맨틱 캐시는 권한 다른 사용자에게 답이 샘. 키에 권한 그룹 포함
3. 상태 저장과 캐시는 부작용을 먼저 확인
   - `interrupt()` 재개 시 노드가 처음부터 다시 실행되어 앞의 부작용이 중복됨
   - prompt caching은 prefix 일치가 조건이라 고정 부분을 앞에 배치
4. 구조로 막을 것은 가드레일 앞에서 막음
   - ACL은 색인 때 권한 정보를 넣어야 하므로 처음부터 포함
   - 서드파티 MCP 서버와 장기 메모리는 주입 경로로 취급

## 퀴즈

<Quiz items={[
  {ask: '부서별로 문서 접근 권한이 다른 사내 RAG에 시맨틱 캐시를 붙입니다. 캐시 키가 질문 임베딩뿐일 때 가장 먼저 생기는 문제는 무엇입니까?', opts: ['임베딩 모델 비용이 오른다', '다른 부서 문서를 근거로 만든 답이 권한 없는 사용자에게 나간다', '캐시 수명이 5분으로 고정된다'], ans: 1, why: '시맨틱 캐시는 질문이 비슷하면 답을 재사용합니다. A 부서 문서로 만든 답이 같은 질문을 한 B 부서 사용자에게 갈 수 있습니다. 제공사의 조직 간 캐시 격리는 서비스 안의 사용자 사이를 막지 않으므로 키에 권한 그룹을 넣거나 권한 필터를 거친 답은 캐시하지 않습니다.'},
  {ask: '공통 prefix가 10,000 token인 요청을 5분 안에 10번 보냅니다. 쓰기 1.25배, 읽기 0.1배 가격이면 prefix 입력 비용은 캐시가 없을 때의 대략 몇 %입니까?', opts: ['약 50%', '약 112%', '약 21.5%'], ans: 2, why: '첫 호출은 쓰기라 1.25배, 나머지 9번은 읽기라 0.1배입니다. (1.25 + 9 × 0.1) × 10,000 = 21,500 token분이고 캐시가 없을 때의 100,000 token분과 비교하면 21.5%입니다. 5분 안에 이어서 호출해야 수명이 유지됩니다.'},
]} />

## 영상으로 보기

- [LLM부터 AI Agent 개념 한 방에 정리해 드립니다.](https://www.youtube.com/watch?v=CUB1JuH1UX8): 에피 - 바이브 코딩, 약 13분

<details>
<summary>더 깊이: 확인한 범위와 참고한 공식 문서</summary>

이 문서의 제품 설명은 2026년 12월 1일에 아래 공식 문서에서 확인한 내용만 씁니다. 확인하지 못한 것(Docling·Textract 등 개별 정확도 비교, 각 제품의 최신 버전, OpenTelemetry GenAI 규약의 안정성 단계, Haystack·Temporal·Apache Tika의 라이선스 문구, Letta의 archival memory 세부)은 본문에 적지 않았거나 "확인"이 필요하다고 표시했습니다. 가격·성능 수치도 쓰지 않았습니다.

버전·상태 메모.

- prompt caching의 최소 길이, 읽기 배수, 수명은 제공사와 모델마다 다르고 자주 바뀝니다. 본문 계산은 읽기 0.1배, 쓰기 1.25배 가정의 예시입니다.
- Redis LangCache는 확인 시점에 공개 preview였습니다. 운영 도입 전 상태를 다시 확인합니다.
- `langgraph-checkpoint-redis`는 0.1.x의 checkpoint를 0.2.0 이상에서 읽지 못한다고 Redis 문서가 적습니다.
- MCP는 프로토콜 버전 2026-07-28 문서 기준입니다. 이 버전에서 roots, sampling, 프로토콜 logging은 deprecated로 표시됩니다.
- TGI는 maintenance mode입니다.

파서·프레임워크

- https://docling-project.github.io/docling/
- https://docs.unstructured.io/open-source/introduction/overview
- https://developers.llamaindex.ai/python/cloud/llamaparse/
- https://tika.apache.org/
- https://docs.aws.amazon.com/textract/latest/dg/what-is.html
- https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/overview
- https://docs.cloud.google.com/document-ai/docs/overview
- https://docs.langchain.com/oss/python/langgraph/overview
- https://developers.llamaindex.ai/python/framework/
- https://docs.haystack.deepset.ai/docs/intro
- https://dspy.ai/
- https://openai.github.io/openai-agents-python/
- https://code.claude.com/docs/en/agent-sdk/overview

상태 저장·메모리

- https://docs.langchain.com/oss/python/langgraph/persistence
- https://docs.langchain.com/oss/python/langgraph/add-memory
- https://docs.langchain.com/oss/python/langgraph/interrupts
- https://redis.io/docs/latest/integrate/langgraph/
- https://docs.mem0.ai/introduction
- https://docs.mem0.ai/core-concepts/memory-operations/add
- https://docs.letta.com/guides/agents/memory
- https://help.getzep.com/graphiti/getting-started/overview

그래프 DB

- https://neo4j.com/docs/getting-started/whats-neo4j/
- https://neo4j.com/docs/cypher-manual/current/indexes/semantic-indexes/vector-indexes/
- https://memgraph.com/docs
- https://docs.falkordb.com/
- https://docs.aws.amazon.com/neptune/latest/userguide/intro.html

캐시·도구·게이트웨이

- https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- https://developers.openai.com/api/docs/guides/prompt-caching
- https://redis.io/docs/latest/develop/ai/langcache/
- https://github.com/zilliztech/GPTCache
- https://docs.litellm.ai/docs/proxy/caching
- https://docs.litellm.ai/docs/
- https://openrouter.ai/docs/quickstart
- https://portkey.ai/docs/introduction/what-is-portkey
- https://modelcontextprotocol.io/docs/getting-started/intro
- https://modelcontextprotocol.io/docs/learn/architecture

서빙·관측·가드레일·큐

- https://docs.vllm.ai/en/latest/
- https://docs.sglang.io/
- https://nvidia.github.io/TensorRT-LLM/
- https://github.com/ggml-org/llama.cpp
- https://github.com/ollama/ollama
- https://huggingface.co/docs/text-generation-inference/index
- https://langfuse.com/docs
- https://arize.com/docs/phoenix
- https://docs.langchain.com/langsmith/home
- https://github.com/open-telemetry/semantic-conventions-genai
- https://github.com/NVIDIA-NeMo/Guardrails
- https://docs.temporal.io/evaluate/why-temporal
- https://docs.celeryq.dev/en/stable/getting-started/introduction.html

</details>
