---
title: CS 기초 지식
sidebar_label: CS
---

AI와 Infra 글을 읽다 보면 해시, 프로세스, 내적처럼 이미 안다고 보고 넘어가는 말이 나옵니다. 이 사이트의 글에 실제로 쓰인 것만 골라 일곱 묶음으로 정리했습니다. 처음부터 다 외울 필요는 없습니다. 읽으려는 글에 필요한 것부터 보고, 막히면 돌아와 찾습니다.

## 읽을 글에 따라 먼저 볼 것

| 읽을 글 | 먼저 볼 지식 |
| --- | --- |
| [머신러닝](../ai/machine-learning/index.md), [딥러닝](../ai/deep-learning/index.md) | [미분과 기울기, 확률, 지수와 로그](#수학) |
| [자연어처리](../ai/nlp/index.md) | [벡터와 내적, 행렬 곱](#수학), [문자 인코딩](#데이터-표현) |
| [추론·서빙](../ai/inference/index.md) | [비트와 바이트](#데이터-표현), [캐시, 처리량과 지연](#분산-시스템과-동시성) |
| [RAG](../ai/rag/index.md) | [벡터와 내적](#수학), [그래프, 해시](#자료구조와-알고리즘), [비트와 바이트](#데이터-표현) |
| [에이전트](../ai/agent/index.md) | [HTTP](#네트워크와-보안), [재시도와 멱등성, 동시 처리](#분산-시스템과-동시성) |
| [쿠버네티스](../infra/kubernetes/index.md) | [프로세스, 메모리, 커널](#운영체제), [IP와 포트, DNS](#네트워크와-보안) |
| [Elasticsearch](../infra/elasticsearch/index.md) | [정렬된 목록, 트리](#자료구조와-알고리즘), [메모리와 디스크](#운영체제), [나누기와 복제](#분산-시스템과-동시성) |
| [Apache Kafka](../infra/kafka/index.md) | [큐, 해시](#자료구조와-알고리즘), [트랜잭션](#데이터베이스), [복제, 멱등성](#분산-시스템과-동시성) |

## 자료구조와 알고리즘

데이터를 어떤 모양으로 담아 두고, 어떤 순서로 찾는지에 관한 지식입니다.

| 지식 | 쉽게 말하면 | 쓰이는 글 |
| --- | --- | --- |
| 해시 (hash) | 어떤 입력이든 정해진 길이의 값으로 바꾸는 계산입니다. 입력이 같으면 결과도 늘 같아서, 내용이 바뀌었는지 보거나 데이터를 나눠 담을 곳을 정할 때 씁니다. | [색인 파이프라인](../ai/rag/operations/ingestion-pipeline.md), [Kafka 토픽 설계](../infra/kafka/topic-design.md) |
| 정렬된 목록 | 순서대로 놓인 목록은 사전처럼 중간을 펴서 찾을 수 있습니다. 두 목록에 함께 있는 값도 앞에서부터 한 번만 훑으면 나옵니다. | [역색인](../infra/elasticsearch/inverted-index.md) |
| 트리 (tree) | 위에서 아래로 갈라지는 구조입니다. 갈림길마다 볼 범위가 줄어서 데이터가 많아도 몇 번 만에 찾습니다. 앞부분이 같은 글자나 token을 한 줄기로 묶는 트리도 있습니다. | [프롬프트 캐싱](../ai/inference/prompt-caching.md) |
| 그래프 (graph) | 점(노드)과 점을 잇는 선(간선)으로 관계를 나타냅니다. 막대그래프와는 다른 말입니다. | [지식 그래프](../ai/rag/graph/knowledge-graph.md), [벡터 인덱스](../ai/rag/vector-index.md), [에이전트 워크플로](../ai/agent/agent-workflows.md) |
| 큐 (queue) | 먼저 들어온 것이 먼저 나가는 줄입니다. 보내는 쪽과 처리하는 쪽의 속도가 다를 때 사이에 둡니다. | [Kafka 기초](../infra/kafka/kafka-basics.md), [Elasticsearch 장애 대응](../infra/elasticsearch/es-troubleshooting.md) |
| 시간 복잡도 (Big-O) | 데이터가 늘 때 일이 얼마나 느는지 적는 표기입니다. O(n)은 데이터가 2배면 일도 2배, O(n²)은 4배입니다. | [셀프 어텐션](../ai/nlp/self-attention.md) |
| 동적 계획법 (dynamic programming) | 작은 문제의 답을 적어 두고 다시 써서 같은 계산을 반복하지 않는 방법입니다. | [전방 알고리즘](../ai/machine-learning/forward-algorithm.md), [비터비](../ai/machine-learning/viterbi.md) |

## 데이터 표현

숫자와 글자가 컴퓨터 안에서 차지하는 크기와 모양입니다. 메모리 용량을 계산하는 글은 거의 다 여기서 출발합니다.

| 지식 | 쉽게 말하면 | 쓰이는 글 |
| --- | --- | --- |
| 비트와 바이트 | 비트는 0 또는 1 하나이고, 8비트가 1바이트입니다. 값 1,024개를 4바이트씩 담으면 4,096바이트입니다. | [용량 산정](../ai/rag/operations/capacity-planning.md) |
| 부동소수점 (floating point) | 소수를 정해진 비트로 어림해 담는 방식입니다. FP32는 32비트, FP16은 16비트를 써서 크기가 절반인 대신 덜 정밀합니다. | [양자화](../ai/rag/operations/quantization.md), [KV 캐시](../ai/inference/kv-cache.md) |
| 문자 인코딩 (UTF-8) | 글자를 바이트로 바꾸는 약속입니다. UTF-8에서 영어 한 글자는 1바이트, 한글 한 글자는 3바이트입니다. | [토큰화](../ai/nlp/tokenization.md), [한국어 임베딩](../ai/rag/embedding-quality/korean-embedding.md) |
| 직렬화 (serialization) | 프로그램 안의 데이터를 파일이나 네트워크로 보낼 수 있는 바이트로 바꾸는 일입니다. JSON과 Avro가 그 형식입니다. | [Kafka 토픽 설계](../infra/kafka/topic-design.md) |
| 압축 | 되풀이되는 내용을 짧게 적어 크기를 줄입니다. 비슷한 값이 모여 있을수록 잘 줄어듭니다. | [Apache Parquet](../infra/parquet.md), [Kafka 프로듀서](../infra/kafka/producer.md) |

## 수학

AI 글의 계산은 대부분 이 다섯 가지로 되어 있습니다. 증명보다 무엇을 구하는 계산인지 아는 것이 먼저입니다.

| 지식 | 쉽게 말하면 | 쓰이는 글 |
| --- | --- | --- |
| 벡터와 내적 | 벡터는 숫자를 줄 세운 것입니다. 내적은 같은 자리끼리 곱해 모두 더한 값으로, (1, 2)와 (3, 4)의 내적은 1×3 + 2×4 = 11입니다. | [코사인 유사도](../ai/nlp/cosine-similarity.md), [어텐션](../ai/nlp/attention.md) |
| 행렬 곱 | 행렬은 숫자를 표로 놓은 것이고, 행렬 곱은 앞 표의 행과 뒤 표의 열을 하나씩 짝지어 내적한 결과입니다. | [파인튜닝](../ai/nlp/fine-tuning.md) |
| 미분과 기울기 | 입력을 아주 조금 바꿀 때 결과가 얼마나 변하는지입니다. 모델은 이 값을 보고 오차가 줄어드는 쪽으로 가중치를 옮깁니다. | [경사하강법](../ai/deep-learning/gradient-descent.md), [역전파](../ai/deep-learning/backpropagation.md) |
| 확률과 조건부 확률 | 조건부 확률은 어떤 일이 이미 일어났다고 보고 따지는 확률입니다. "앞 글이 이럴 때 다음 token이 저것일 확률"이 여기에 듭니다. | [언어 모델](../ai/nlp/language-model.md), [HMM](../ai/machine-learning/hmm.md) |
| 지수와 로그 | 지수 함수는 음수를 넣어도 양수가 나옵니다. 로그는 그 반대 계산이고 곱셈을 덧셈으로 바꿔 줍니다. | [소프트맥스](../ai/machine-learning/softmax.md), [로지스틱 회귀](../ai/machine-learning/logistic-regression.md) |

## 운영체제

프로그램이 서버에서 어떻게 돌고, 메모리와 디스크를 어떻게 쓰는지입니다. 컨테이너도 결국 운영체제가 관리하는 프로세스입니다.

| 지식 | 쉽게 말하면 | 쓰이는 글 |
| --- | --- | --- |
| 프로세스와 스레드 | 프로세스는 실행 중인 프로그램 하나이고, 스레드는 그 안에서 일을 나눠 하는 일꾼입니다. 한 프로세스의 스레드끼리는 메모리를 함께 씁니다. | [컨테이너와 이미지](../infra/kubernetes/container-image.md), [Kafka 프로듀서](../infra/kafka/producer.md) |
| 시그널과 종료 코드 | 시그널은 운영체제가 프로세스에 보내는 신호입니다. SIGTERM은 정리하고 끝내라는 요청, SIGKILL은 강제 종료입니다. 종료 코드는 0이면 정상으로 끝났다는 뜻입니다. | [상태 검사](../infra/kubernetes/probes.md), [장애 확인](../infra/kubernetes/troubleshooting.md) |
| 메모리 부족 (OOM) | 쓸 수 있는 메모리를 넘기면 운영체제가 프로세스를 강제로 끝냅니다. | [리소스](../infra/workloads/resources.md) |
| 커널과 시스템 콜 | 커널은 하드웨어를 직접 다루는 운영체제의 중심입니다. 프로그램은 시스템 콜로 커널에 파일 읽기나 통신을 부탁합니다. 컨테이너들은 노드의 커널 하나를 함께 씁니다. | [파드 보안](../infra/cluster/pod-security.md) |
| 사용자와 파일 권한 | 파일마다 누가 읽고, 쓰고, 실행할 수 있는지 정해져 있습니다. 프로세스도 사용자 번호(UID)를 갖고 그 권한만큼만 움직입니다. | [Linux 명령어](../infra/practice/linux.md), [파드 보안](../infra/cluster/pod-security.md) |
| 표준 출력과 파이프 | 표준 출력은 프로그램이 결과를 내보내는 기본 통로입니다. 파이프는 한 프로그램의 출력을 다음 프로그램의 입력으로 잇습니다. | [로그 수집](../infra/ecosystem/logging.md), [sh 명령어](../infra/practice/shell.md) |
| 메모리와 디스크 | 메모리는 빠르지만 전원이 꺼지면 사라지고, 디스크는 느리지만 남습니다. 운영체제는 읽은 파일을 남는 메모리에 담아 두는데 이것이 페이지 캐시입니다. | [ANN 알고리즘](../ai/rag/operations/ann-algorithms.md), [refresh와 merge](../infra/elasticsearch/refresh-merge.md) |
| 먼저 적는 로그 (WAL) | 데이터를 고치기 전에 할 일을 로그 파일에 적어 둡니다. 도중에 꺼져도 로그를 보고 되살립니다. | [Elasticsearch 클러스터 구조](../infra/elasticsearch/architecture.md), [CDC](../infra/kafka/connect-cdc.md) |

## 네트워크와 보안

서비스끼리 서로를 찾아 요청을 주고받고, 그 내용을 지키는 방법입니다.

| 지식 | 쉽게 말하면 | 쓰이는 글 |
| --- | --- | --- |
| IP와 포트 | IP는 서버의 주소이고, 포트는 그 서버에서 어느 프로그램으로 갈지 가리키는 번호입니다. `10.244.0.0/16`처럼 주소의 범위를 적는 방법이 CIDR입니다. | [서비스](../infra/kubernetes/service.md), [클러스터 네트워킹](../infra/cluster/cluster-networking.md) |
| DNS | `example.com` 같은 이름을 IP로 바꿔 줍니다. | [서비스](../infra/kubernetes/service.md) |
| TCP와 HTTP | TCP는 데이터를 빠짐없이 순서대로 나르는 약속이고, HTTP는 그 위에서 요청과 응답을 적는 형식입니다. 응답의 상태 코드는 200번대가 성공, 400번대가 요청 잘못, 500번대가 서버 잘못입니다. | [네트워크 정책](../infra/cluster/network-policy.md), [MCP](../ai/agent/mcp.md) |
| 프록시와 로드밸런서 | 프록시는 요청을 대신 받아 뒤로 넘기는 중계 프로그램입니다. 로드밸런서는 여러 서버에 요청을 나눠 줍니다. | [Ingress와 Gateway](../infra/cluster/ingress-gateway.md), [Istio](../infra/ecosystem/istio.md) |
| 공개 키와 개인 키 | 짝을 이루는 두 열쇠입니다. 공개 키로 잠근 것은 개인 키로만 열리고, 개인 키로 한 서명은 공개 키로 확인합니다. | [비밀값 관리](../infra/ecosystem/secrets-management.md) |
| TLS와 인증서 | TLS는 통신 내용을 암호화하는 약속으로, HTTPS의 S가 이것입니다. 인증서는 접속한 서버가 진짜인지 보증하는 파일입니다. | [cert-manager](../infra/ecosystem/cert-manager.md) |
| 인증과 인가 | 인증은 누구인지 확인하는 일이고, 인가는 그 사람이 무엇을 해도 되는지 정하는 일입니다. | [RBAC](../infra/cluster/rbac.md), [MCP](../ai/agent/mcp.md) |

## 데이터베이스

Elasticsearch와 Kafka 글은 관계형 DB와 비교하며 설명하는 곳이 많습니다.

| 지식 | 쉽게 말하면 | 쓰이는 글 |
| --- | --- | --- |
| 테이블과 조인 | 테이블은 행과 열로 된 표이고, 조인은 두 테이블을 공통 값으로 이어 붙이는 일입니다. 같은 값을 한 곳에만 두는 것이 정규화, 읽기 편하게 일부러 복사해 두는 것이 비정규화입니다. | [문서와 인덱스](../infra/elasticsearch/documents.md) |
| 인덱스 (index) | 원하는 행을 빨리 찾으려고 따로 만들어 두는 목록입니다. Elasticsearch에서는 데이터를 담는 묶음을 인덱스라고 불러 뜻이 다릅니다. | [문서와 인덱스](../infra/elasticsearch/documents.md), [역색인](../infra/elasticsearch/inverted-index.md) |
| 트랜잭션 (transaction) | 여러 작업을 하나로 묶어 모두 반영하거나 모두 취소합니다. 계좌 이체에서 출금만 되고 입금이 안 되는 일을 막습니다. | [Kafka 전달 보장](../infra/kafka/delivery-semantics.md), [CDC](../infra/kafka/connect-cdc.md) |
| 동시 수정 막기 (낙관적 잠금) | 읽을 때의 버전을 기억했다가, 저장할 때 버전이 바뀌었으면 거절합니다. 남이 먼저 고친 내용을 덮어쓰지 않습니다. | [Elasticsearch 색인 운영](../infra/elasticsearch/indexing-ops.md) |
| 행 저장과 열 저장 | 행 저장은 한 건의 값을 모아 두고, 열 저장은 같은 항목의 값을 모아 둡니다. 한 건을 통째로 읽을 때는 행, 한 항목을 집계할 때는 열이 빠릅니다. | [Apache Parquet](../infra/parquet.md) |

## 분산 시스템과 동시성

서버가 여러 대이거나 일이 한꺼번에 벌어질 때 필요한 지식입니다.

| 지식 | 쉽게 말하면 | 쓰이는 글 |
| --- | --- | --- |
| 나누기 (sharding, partitioning) | 데이터를 조각내 여러 서버에 나눠 둡니다. 한 대에 다 담지 못하거나 한 대로는 느릴 때 씁니다. | [Elasticsearch 클러스터 구조](../infra/elasticsearch/architecture.md), [Kafka 기초](../infra/kafka/kafka-basics.md) |
| 복제 (replication) | 같은 데이터를 여러 서버에 둡니다. 한 대가 고장 나도 잃지 않습니다. | [Kafka 복제와 KRaft](../infra/kafka/replication-kraft.md) |
| 과반 합의 (quorum) | 절반이 넘는 서버가 동의해야 결정합니다. 3대면 1대, 5대면 2대까지 고장 나도 돌아갑니다. | [컨트롤 플레인 구조](../infra/cluster/architecture.md), [Kafka 복제와 KRaft](../infra/kafka/replication-kraft.md) |
| 재시도와 멱등성 (idempotency) | 멱등성은 같은 요청을 여러 번 보내도 결과가 한 번 보낸 것과 같은 성질입니다. 이 성질이 있어야 응답을 못 받았을 때 마음 놓고 다시 보냅니다. | [Kafka 전달 보장](../infra/kafka/delivery-semantics.md), [도구 호출](../ai/agent/tool-calling.md) |
| 캐시 (cache) | 자주 쓰는 결과를 가까운 곳에 두고 다시 씁니다. 언제 버릴지 정하는 시간이 TTL입니다. | [에이전트 스택 지도](../ai/agent/agent-stack.md), [KV 캐시](../ai/inference/kv-cache.md) |
| 처리량과 지연 | 처리량은 일정한 시간에 끝낸 일의 양이고, 지연은 요청 하나가 걸린 시간입니다. p99가 1초라면 요청 100개 중 99개가 1초 안에 끝났다는 뜻입니다. | [컨티뉴어스 배칭](../ai/inference/serving.md), [Prometheus](../infra/ecosystem/prometheus.md) |
| 동시 처리와 비동기 | 앞의 일이 끝나기를 기다리지 않고 다음 일을 시작하는 방식입니다. 끝나는 순서가 달라질 수 있어 결과를 짝짓는 방법이 따로 필요합니다. | [도구 호출](../ai/agent/tool-calling.md), [Kafka 컨슈머](../infra/kafka/consumer.md) |
