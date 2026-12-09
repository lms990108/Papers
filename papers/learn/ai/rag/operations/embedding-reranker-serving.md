---
title: 임베딩·리랭커 서빙 (embedding and reranker serving)
sidebar_position: 9
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import EmbeddingServingQueue from '@site/src/components/viz/ops/EmbeddingServingQueue';
import EmbeddingBatchPadding from '@site/src/components/viz/ops/EmbeddingBatchPadding';
import Term from '@site/src/components/Term';

임베딩 모델과 리랭커(reranker, 검색된 후보를 질문과 함께 다시 읽어 순서를 매기는 모델)를 서비스로 돌리는 일입니다. 색인할 때는 <Term>청크</Term> 1억 개를 빨리 처리하는 <Term>처리량</Term>이, 질의할 때는 사용자 한 명의 요청을 짧게 끝내는 지연이 중요하고 둘은 요구가 반대입니다.

개발할 때 이런 상황에서 쓰입니다.

- **모델 선택**: 차원, 최대 입력 길이, 한국어 성능, 라이선스, API냐 자체 서빙이냐를 정합니다. 차원은 [용량 산정](./capacity-planning.md)의 디스크와 메모리에 곱해집니다.
- **색인 처리량**: [색인 파이프라인](./ingestion-pipeline.md)에서 임베딩 단계가 가장 느리면 서빙 설정을 만집니다.
- **질의 지연**: 사용자가 질문을 보내면 질의 임베딩, 검색, 리랭크가 순서대로 돌고, <Term>LLM</Term>이 첫 <Term>token</Term>을 내기 전에 모두 끝나야 합니다.
- **접두어 설정**: 어떤 모델은 질의와 문서에 서로 다른 접두어를 붙여야 하고, 빠뜨려도 에러 없이 품질만 떨어집니다.

## 한계

임베딩 모델을 함수 하나로 보면 `embed(text)`입니다. 색인할 때와 질의할 때 같은 함수를 부르지만 쓰임새가 다릅니다.

- **색인**: 청크 1억 개를 한 번에 밀어 넣습니다. 한 건이 늦는 것은 상관없고 전체가 몇 시간에 끝나는지가 중요합니다.
- **질의**: 20 token쯤 되는 짧은 질문 하나를 수십 ms 안에 처리해야 합니다.

모델 하나를 서버에 띄워 놓고 요청이 올 때마다 하나씩 돌리면 GPU가 놀면서 처리량이 안 나옵니다. 반대로 색인 요청과 질의 요청을 같은 서버에 섞으면 긴 색인 batch 뒤에 질의가 줄을 서서 지연이 튑니다. batch는 GPU에 한 번에 넣는 입력 묶음입니다.

이 줄서기를 숫자로 보겠습니다.

<EmbeddingServingQueue />

계산은 15ms인데 돌고 있는 batch를 기다리느라 지연이 200ms대로 늘어납니다. 서버를 나누면 같은 질의가 도착하자마자 끝납니다. 그래서 요청을 batch로 묶는 방법, 길이가 다른 입력을 묶을 때 낭비를 줄이는 방법, 질의와 색인을 나누는 방법을 정해야 합니다.

## 임베딩 모델 고르기

| 기준 | 보는 것 | 영향 |
| --- | --- | --- |
| 차원 | 벡터 길이 | 저장 용량. 바이트는 차원 × 4B × 청크 수 |
| 최대 입력 길이 | 모델이 한 번에 읽는 token 수 | 청크 크기의 상한. 넘으면 잘리거나 오류 |
| 다국어·한국어 | 지원 언어 목록, 내 데이터의 실제 성능 | 지원 목록에 있어도 성능은 따로 잼 |
| 라이선스 | 상업 이용, 재배포 조건 | 자체 서빙이면 중요 |
| API vs 자체 서빙 | 운영 부담, 데이터 반출, 비용 구조 | API는 token 단가, 자체 서빙은 GPU 고정비 |

차원이 비용에 주는 영향은 청크 1억 개, FP32 기준으로 이렇습니다(GB는 10^9바이트).

| 차원 | 원본 벡터 크기 |
| --- | --- |
| 256 | 102.4GB |
| 1,024 | 409.6GB |
| 1,536 | 614.4GB |
| 3,072 | 1,228.8GB |

차원을 줄이는 기능이 있는 모델이 많습니다. 아래 표의 `dimensions`, `output_dimension` 같은 인자나 Matryoshka 방식(벡터 앞쪽 일부만 잘라 써도 쓸 만하게 학습하는 방식)으로 학습된 모델이 그렇습니다. 줄이면 품질이 얼마나 떨어지는지는 내 데이터로 재야 합니다([양자화](./quantization.md)).

공식 모델 카드·문서에서 2026-12 기준으로 확인한 특성은 이렇습니다. 순위나 점수 주장은 쓰지 않았습니다. 최대 입력은 token 수이고, '질의/문서 구분'은 질의와 문서에 서로 다른 접두어나 인자를 줘야 하는지입니다(아래 접두어 절).

| 모델 | 형태 | 차원 | 최대 입력 | 질의/문서 구분 | 라이선스 |
| --- | --- | --- | --- | --- | --- |
| OpenAI `text-embedding-3-small` / `-large` | API | 1,536 / 3,072 (`dimensions`로 축소) | 8,192 | 없음 | API 이용약관 |
| Cohere `embed-v4.0` | API | 1,536 (256·512·1,024·1,536 선택) | 128k | `input_type` 필수 | API 이용약관 |
| Cohere `embed-multilingual-v3.0` | API | 1,024 | 512 | `input_type` 필수 | API 이용약관 |
| Voyage `voyage-4` 계열 | API (`voyage-4-nano`는 오픈 가중치) | 기본 1,024 (`output_dimension` 2,048·1,024·512·256) | 32,000 | `input_type`이 접두 문구를 자동으로 붙임 | API 이용약관 |
| Gemini `gemini-embedding-001` | API | 기본 3,072 (128~3,072) | 2,048 | `task_type` | API 이용약관 |
| Gemini `gemini-embedding-2` | API | 기본 3,072 (128~3,072) | 8,192 | `task_type` 대신 <Term>prompt</Term>에 문구를 직접 씀 | API 이용약관 |
| BGE-M3 | 오픈 가중치 | 1,024 | 8,192 | 질의 지시문 불필요 | MIT |
| Qwen3-Embedding 0.6B / 4B / 8B | 오픈 가중치 | 1,024 / 2,560 / 4,096 (0.6B는 32~1,024로 축소) | 32K | 질의에만 한 문장 지시문 | Apache 2.0 |
| multilingual-e5-large | 오픈 가중치 | 1,024 | 512 | `query: ` / `passage: ` 접두어 필수 | MIT |

모델은 계속 바뀌므로 이 표는 고르는 기준을 보여 주는 용도로만 씁니다. 쓰기 전에 각 모델 카드를 다시 확인합니다. 두 가지는 표에 안 보이니 따로 알아 둡니다.

- **리더보드의 한계**: <Term>MTEB</Term> 같은 리더보드는 정해진 공개 데이터셋에서 잰 점수입니다. 내 데이터는 도메인(사내 규정, 오류 로그, 법률)과 언어가 다릅니다. 리더보드 상위 모델이 내 데이터에서도 상위라는 보장이 없습니다. 후보 2~3개를 골라 내 질의와 정답 청크로 recall@k(정답 청크가 상위 k개 안에 든 질문의 비율)를 재고 정합니다([검색 지표](../../evaluation/retrieval-metrics.md)).
- **한국어**: 지원 언어 목록에 한국어가 있다는 것과 한국어 검색 성능이 좋다는 것은 다릅니다. 한국어 평가 세트가 없으면 내 문서에서 질의 100~200개를 만들어 재는 것이 가장 확실합니다.

## 서빙 방식

| 방식 | 특징 | 쓸 때 |
| --- | --- | --- |
| Hugging Face Text Embeddings Inference(TEI) | 임베딩 전용 서버. token 기반 <Term>dynamic batching</Term>, 모델 그래프 컴파일 단계 없음, Prometheus metrics 제공 | 오픈 모델을 빨리 띄울 때 |
| <Term>vLLM</Term> | `--runner pooling`으로 pooling 모델 서빙. `/v1/embeddings`, `/rerank`, `/score` 제공. 임베딩은 기본으로 <Term>L2 정규화</Term>됨 | 이미 LLM 서빙에 vLLM을 쓸 때 |
| Triton Inference Server | 범용 서버. 모델별 설정으로 `dynamic_batching` 켬 | 여러 종류 모델을 한 서버에서 운영할 때 |
| sentence-transformers | 라이브러리. `encode()`를 직접 호출 | 오프라인 batch 작업, 프로토타입 |

TEI에 나오는 설정(2026-12 README 기준)은 이렇습니다.

| 설정 | 기본값 | 의미 |
| --- | --- | --- |
| `--max-batch-tokens` | 16384 | batch 하나에 들어갈 token 총량 상한 |
| `--max-client-batch-size` | 32 | 요청 하나에 담을 수 있는 입력 개수 |
| `--max-concurrent-requests` | 512 | 동시에 받는 요청 수 |
| `--auto-truncate` | true | 모델 최대 길이를 넘는 입력을 조용히 자름 |
| `--pooling` | 모델 설정을 따름 | token별 출력을 벡터 하나로 합치는 방식. `cls`, `mean`, `splade`, `last-token` 중 선택 |
| `--default-prompt-name` | 없음 | sentence-transformers `prompts`의 이름을 골라 접두어로 적용 |

`--auto-truncate`가 true면 긴 청크의 뒷부분이 에러 없이 사라집니다. 청크 끝에 답이 있어도 임베딩에는 반영되지 않으니, 청크 길이를 모델 최대 입력 안으로 맞추고 잘린 건수를 모니터링합니다. vLLM에서는 `/v1/embeddings`, `/pooling`, `/classify`가 요청당 입력을 기본 1,024개로 제한하고 `VLLM_MAX_COMPLETION_PROMPTS`로 바꿉니다. Triton은 `max_queue_delay_microseconds`로 batch를 채우려고 요청을 최대 얼마나 기다릴지 정하므로, 이 값을 키우면 처리량이 오르는 대신 질의 지연이 늘어납니다.

### batch와 padding 낭비

GPU는 입력을 한 batch로 묶어 한 번에 계산할 때 효율이 높습니다. 그런데 batch 안의 입력 길이가 서로 다릅니다. 짧은 입력은 가장 긴 입력에 맞춰 빈칸(padding)을 붙이므로 그만큼 계산이 낭비됩니다([패딩](../../nlp/padding.md)). 청크 4개가 50, 50, 50, 500 token인 batch를 보겠습니다.

<EmbeddingBatchPadding />

그림처럼 실제는 650 token인데 batch는 \(4 \times 500 = 2{,}000\) token을 계산합니다. 낭비는 (2,000 − 650) ÷ 2,000 = 67.5%입니다.

- **길이순 정렬**: 색인 작업에서는 청크를 길이순으로 정렬해 묶으면 비슷한 길이끼리 batch가 됩니다.
- **token 기반 batch**: TEI처럼 요청 개수가 아니라 token 총량으로 batch를 자르면 긴 입력이 섞여도 GPU 메모리 사용량이 예측됩니다.
- **dynamic batching**: 서버가 요청이 오는 대로 잠깐 기다렸다가 여러 개를 묶어 처리합니다. 처리량이 오르고, 기다린 만큼 지연이 늘어납니다.

### 질의와 색인을 나누기

| | 색인 | 질의 |
| --- | --- | --- |
| 입력 | 긴 청크(300 token 안팎) | 짧은 질문(20 token 안팎) |
| 목표 | 처리량(청크/s) | 지연(ms)과 안정성 |
| batch | 크게, 길이순 정렬 | 작게, 대기 시간 짧게 |
| 장애 영향 | 재시도로 흡수 | 사용자가 바로 느낌 |

두 트래픽을 한 서버에 섞으면 색인의 긴 batch가 질의를 막습니다. 색인용 서버(또는 야간 job, [색인 파이프라인](./ingestion-pipeline.md)의 Batch API 같은 비동기 방식)와 질의용 서버를 나누면 각각 따로 조정합니다. 질의 임베딩이 전체 검색 지연에서 차지하는 비중은 아래 지연 예산에서 봅니다.

### 접두어: 색인과 질의에서 다르게

일부 모델은 질의와 문서를 서로 다른 문구로 구분해 학습했습니다. multilingual-e5-large는 질의에 `query: `, 문서에 `passage: `를 붙이라고 모델 카드가 안내하고, 빠뜨리면 성능이 떨어진다고 적습니다. Qwen3-Embedding은 질의에만 한 문장 지시문을 붙이고 문서에는 안 붙입니다. Voyage는 `input_type`이 `query`나 `document` 접두 문구를 자동으로 붙입니다. 반면 OpenAI `text-embedding-3` 계열처럼 구분이 필요 없는 모델도 있습니다.

색인 코드와 질의 코드를 따로 만들다가 한쪽에만 접두어를 넣는 함정이 있습니다. 에러가 없고 검색 결과도 나오지만 품질만 조용히 떨어집니다. 접두어(또는 `input_type`)를 모델 설정에 같이 묶어 두고 색인·질의가 같은 설정을 읽게 합니다. TEI는 `--default-prompt-name`, sentence-transformers는 `prompts`와 `prompt_name`이 이 역할을 합니다. 접두어를 바꾸면 임베딩이 바뀌므로 전체 재색인 사유입니다([색인 파이프라인](./ingestion-pipeline.md)의 재색인).

### 정규화와 캐시

벡터의 길이를 1로 맞춘 것을 정규화(L2 정규화)라고 합니다. 벡터의 길이는 각 값을 제곱해 더한 뒤 제곱근을 씌운 값입니다. 각 값을 이 길이로 나누면 길이가 1이 됩니다. 내적은 같은 자리끼리 곱해 더한 값입니다. 정규화된 벡터에서는 내적이 코사인 유사도와 같아집니다. a=(3, 4), b=(8, 6)으로 따라가 봅니다.

```text
길이     |a| = √(3² + 4²) = 5,   |b| = √(8² + 6²) = 10
내적     a·b = 3×8 + 4×6 = 48
코사인   48 ÷ (5 × 10) = 0.96
정규화   a' = a ÷ 5 = (0.6, 0.8),   b' = b ÷ 10 = (0.8, 0.6)
         a'·b' = 0.6×0.8 + 0.8×0.6 = 0.48 + 0.48 = 0.96
```

그래서 벡터 DB에 정규화된 벡터를 넣으면 계산이 더 단순한 내적 거리를 쓸 수 있습니다([코사인 유사도](../../nlp/cosine-similarity.md)). 모델마다 기본 출력이 정규화되어 있는지 다릅니다. vLLM 문서는 임베딩이 기본으로 L2 정규화된다고 안내합니다. 차원을 줄여 쓰면 정규화가 깨지는 경우가 있습니다. OpenAI 문서는 직접 줄인 임베딩은 정규화가 필요하다고 안내하고 Gemini 문서는 `gemini-embedding-001`에서 3,072 외 차원은 직접 정규화하라고 안내합니다(`gemini-embedding-2`는 자동). DB의 거리 설정(cosine, dot)과 벡터의 정규화 여부를 같이 확인합니다.

질의 임베딩은 캐시합니다. 같은 질문이 반복되는 서비스(자주 묻는 질문, <Term>에이전트</Term>가 같은 검색어를 되풀이)라면 키를 `(모델 버전, 접두어, 정규화한 질문 문자열)`로 두고 벡터를 저장합니다. 모델 버전을 키에 넣어야 모델을 바꿀 때 옛 벡터가 안 나옵니다. 적중률은 서비스마다 달라 로그로 재 본 뒤 도입합니다.

## 리랭커

임베딩 모델(<Term>bi-encoder</Term>)은 질문과 청크를 따로 벡터로 만들고, 리랭커(<Term>cross-encoder</Term>)는 질문과 청크를 이어 붙인 한 입력을 모델에 넣어 점수 하나를 냅니다. 동작과 쓰는 이유는 [고급 RAG](../advanced-rag.md)에 있고, 여기서는 서빙과 비용만 봅니다.

색인된 청크 벡터는 미리 만들어 둘 수 있지만, 리랭커의 점수는 질문마다 달라서 미리 계산할 수 없습니다. 후보 N개를 다시 점수화하면 모델이 \(N \times (\text{질문 길이} + \text{청크 길이})\) token을 읽습니다. 질문 20 token, 청크 300 token, N=50이면 \(50 \times 320 = 16{,}000\) token입니다. 질의 임베딩은 20 token이므로 800배입니다.

모델이 처리하는 token 속도(token/s)를 가정하고 지연을 계산하면 이렇습니다. 한 질문의 쌍들을 batch 하나로 묶어 GPU에서 처리하는 경우입니다. 속도는 모델 크기, GPU, 서버 설정에 따라 크게 달라지는 가정입니다. 지연은 읽는 token ÷ 속도입니다. 예를 들어 16,000 ÷ 50,000 = 0.32초(320ms)입니다.

| 후보 수 N | 읽는 token | 20,000 token/s | 50,000 token/s | 200,000 token/s |
| --- | --- | --- | --- | --- |
| 20 | 6,400 | 320ms | 128ms | 32ms |
| 50 | 16,000 | 800ms | 320ms | 80ms |
| 100 | 32,000 | 1,600ms | 640ms | 160ms |

후보를 늘리면 정답이 후보에 들어올 가능성은 오르지만 지연이 N에 비례해 늘어납니다. 후보 수와 모델 크기는 "재랭크 뒤 recall@5가 오르는 정도"와 "추가된 ms"를 같이 재서 정합니다. 청크를 짧게 하거나 필요한 부분만 잘라 넣으면 token 수가 줄어듭니다.

| 방식 | 예 | 메모 |
| --- | --- | --- |
| 호스팅 API | Cohere Rerank, Voyage rerank | 모델 서빙 없이 호출. 한도와 token 계산은 서비스마다 다름 |
| 오픈 모델 | `bge-reranker-v2-m3`, Qwen3-Reranker | 자체 서빙. TEI나 vLLM(`/rerank`)으로 노출 |
| LLM 호출 | prompt에 질문과 후보를 넣고 순서를 요청 | 비용이 가장 큼 |

공식 문서에서 확인한 내용은 이렇습니다.

- **Cohere Rerank**: `rerank-v5.0` 계열과 `rerank-v4.0` 계열은 문서당 context가 32k이고 `rerank-v3.5`는 4k입니다. 질문과 문서 token을 합친 값이 그 한도에 잡히고 한도를 넘는 문서는 자동으로 나눠 여러 번 추론합니다.
- **Voyage rerank**: 요청당 문서 최대 1,000개이고 총 token을 \(\text{질문 token} \times \text{문서 수} + \text{문서 token 합}\)으로 셉니다(모델별 한도는 문서 확인). 질문이 문서 수만큼 반복 계산되므로 위의 \(N \times (\text{질문} + \text{청크})\)와 같은 구조입니다.
- **`bge-reranker-v2-m3`**: 0.6B 크기 다국어 cross-encoder로 Apache-2.0입니다. 점수 \(x\)에 sigmoid를 씌워 0~1로 만듭니다. sigmoid는 \(1 / (1 + e^{-x})\)이고 큰 값은 1 쪽으로, 작은 값은 0 쪽으로 누릅니다. \(x = 0\)이면 0.5, \(x = 2\)이면 약 0.88, \(x = -2\)이면 약 0.12입니다.
- **Qwen3-Reranker**: 0.6B, 4B, 8B가 있고 context 32K, Apache-2.0입니다. 질문과 문서를 지시문이 든 chat 형식으로 이어 붙이고 "yes"와 "no" 두 token의 logit(softmax를 거치기 전의 원점수)으로 점수를 냅니다. softmax는 값마다 \(e^x\)를 구해 합이 1이 되게 나누는 함수입니다. yes가 2, no가 0이면 yes의 확률은 \(e^2 / (e^2 + e^0) = 7.39 / 8.39 \approx 0.88\)입니다.

둘 다 점수를 절댓값으로 보지 않고 같은 질문 안에서 매긴 순서로 씁니다.

LLM에게 순서를 매기게 하면 질문 하나에 후보 50개를 prompt에 넣게 됩니다. 청크 300 token이면 \(50 \times 300 + 20 + 200 = 15{,}220\) token(지시문 200 token 가정)이고, 하루 질문 100만 건이면 입력만 약 152억 token입니다. 이 읽기 비용이 [prefill](../../inference/prefill-decode.md) 구간에 들어가 첫 token까지의 지연도 늘립니다. 정확도가 필요해 쓰는 경우가 있지만, 질의량이 많으면 cross-encoder 전용 모델과 비용을 비교합니다.

## 지연 예산

질문이 들어와 LLM이 첫 token을 내기까지의 시간(<Term>TTFT</Term>)을 단계별로 나눠 봅니다. 모든 숫자는 설명용 가정이며, 실제는 단계마다 측정해서 채웁니다.

| 단계 | 자체 서빙 가정 | 호스팅 API 가정 |
| --- | --- | --- |
| 질의 임베딩 (20 token) | 15ms | 100ms (네트워크 포함) |
| <Term>ANN</Term> 검색 + 필터 | 30ms | 30ms |
| 리랭크 (N=50, 약 200,000 token/s) | 80ms | 200ms |
| LLM <Term>prefill</Term> (prompt 3,000 token, 10,000 token/s) | 300ms | 300ms |
| 합계 | 425ms | 630ms |

prompt 3,000 token은 청크 5개 × 500 token에 질문과 시스템 prompt 500 token을 더한 값입니다. 이 가정에서는 LLM prefill이 가장 크고 질의 임베딩은 작습니다. 그래서 임베딩 서빙을 줄이려고 애쓰는 것보다 리랭크 후보 수와 prompt 길이를 먼저 보는 편이 낫습니다. 반대로 호스팅 API를 쓰면 네트워크 왕복이 임베딩 단계를 키우니, 질의 임베딩 캐시나 같은 리전 배치가 효과가 있습니다. 검색 서버 쪽 지연은 [벡터 DB 비교](./vector-db-comparison.md)에서 제품별로 봅니다.

## 정리

1. 색인은 처리량, 질의는 지연으로 따로 설계
   - 색인은 큰 batch와 길이순 정렬, 질의는 작은 batch와 짧은 대기
   - 두 트래픽을 한 서버에 섞으면 질의가 색인 batch 뒤에 줄을 섬
2. 모델은 내 데이터로 재서 고름
   - 차원은 저장 비용에 곱해지고 최대 입력 길이는 청크 크기의 상한
   - 리더보드 점수는 도메인이 달라 참고용
3. 접두어와 정규화는 색인·질의에서 같은 설정을 읽게 묶음
   - 접두어를 한쪽에만 주면 에러 없이 품질만 떨어짐
   - 잘림(`--auto-truncate`)도 에러 없이 일어남
4. 리랭크 비용은 N × (질문 + 청크) token
   - N=50, 청크 300 token이면 한 질문에 16,000 token
   - 후보 수는 recall 이득과 추가 ms를 같이 재서 결정

## 퀴즈

<Quiz items={[
  {ask: '질의 임베딩 서버를 바꿨더니 에러는 없는데 검색 품질이 떨어졌습니다. 모델은 같고 색인은 그대로입니다. 먼저 확인할 것은 무엇입니까?', opts: ['벡터 DB의 shard 수', '질의에 붙이는 접두어와 정규화 설정이 색인 때와 같은지', '리랭커의 후보 수'], ans: 1, why: '색인에는 passage 접두어, 질의에는 query 접두어를 쓰는 모델이 있고, 한쪽이 빠지면 에러 없이 품질만 떨어집니다. 새 서버의 접두어·정규화 설정이 기존과 같은지 먼저 봅니다.'},
  {ask: '리랭크 후보 N을 50에서 100으로 늘렸습니다. 청크는 300 token, 질문은 20 token이고 리랭커는 50,000 token/s로 처리합니다. 리랭크 지연은 대략 얼마가 늘어납니까?', opts: ['약 320ms', '약 640ms', '변하지 않음'], ans: 0, why: 'N=50은 16,000 token이라 320ms, N=100은 32,000 token이라 640ms입니다. 지연이 N에 비례해 늘어 320ms가 추가됩니다. 늘린 만큼 recall이 오르는지 같이 재야 합니다.'},
]} />

<details>
<summary>더 깊이: 계산식과 참고한 공식 문서</summary>

임베딩 원본 벡터 크기는 \(\text{차원} \times 4\text{B} \times \text{청크 수}\)입니다. 1,024차원, 청크 1억 개면 \(1024 \times 4 \times 10^8 = 409.6\)GB입니다. 리랭크 읽기량은 \(N \times (L_q + L_c)\)이고 지연은 \(\text{읽기량} / \text{처리 속도}\)로 근사합니다. 실제 지연은 batch 구성, 길이 padding, GPU 메모리에 따라 달라서 이 식은 자릿수를 보는 용도입니다. 정규화된 두 벡터 \(a, b\)에서 \(\cos(a, b) = \frac{a \cdot b}{\|a\|\|b\|} = a \cdot b\)입니다.

이 문서의 모델 특성은 2026-12-01에 확인한 모델 카드와 문서 기준입니다. Cohere Embed 레퍼런스는 `input_type`을 v3 이후 모델에서 필수로 두고 `search_document`, `search_query` 등을 받으며 요청당 최대 96개 텍스트를 받는다고 안내합니다. Voyage 요청당 텍스트 상한과 token 상한은 모델마다 다릅니다. 호스팅 서비스의 한도와 모델 목록은 자주 바뀝니다. Triton 문서의 `preferred_batch_size`는 대부분의 모델에서 설정하지 않아도 된다고 안내합니다. TEI 문서는 reranker 지원 범위를 모델 목록에서 완전히 일관되게 적지 않아서, 쓸 모델이 지원되는지 모델 카드와 TEI 이슈로 직접 확인해야 합니다.

참고한 공식 문서
- TEI: https://github.com/huggingface/text-embeddings-inference , https://huggingface.co/docs/text-embeddings-inference/index
- vLLM pooling 모델: https://docs.vllm.ai/en/latest/models/pooling_models.html
- Triton dynamic batcher: https://docs.nvidia.com/deeplearning/triton-inference-server/user-guide/docs/user_guide/batcher.html
- sentence-transformers 임베딩 계산: https://sbert.net/examples/sentence_transformer/applications/computing-embeddings/README.html
- OpenAI 임베딩: https://developers.openai.com/api/docs/guides/embeddings
- Cohere Embed: https://docs.cohere.com/docs/cohere-embed , https://docs.cohere.com/reference/embed
- Cohere Rerank: https://docs.cohere.com/docs/rerank
- Voyage 임베딩: https://docs.voyageai.com/docs/embeddings
- Voyage reranker: https://docs.voyageai.com/docs/reranker
- Gemini 임베딩: https://aistudio.google.com/docs/embeddings
- BGE-M3: https://huggingface.co/BAAI/bge-m3
- bge-reranker-v2-m3: https://huggingface.co/BAAI/bge-reranker-v2-m3
- Qwen3-Embedding: https://huggingface.co/Qwen/Qwen3-Embedding-0.6B
- Qwen3-Reranker: https://huggingface.co/Qwen/Qwen3-Reranker-0.6B
- multilingual-e5-large: https://huggingface.co/intfloat/multilingual-e5-large

</details>
