---
title: KV 캐시 (KV cache)
sidebar_position: 2
mdx:
  format: mdx
---

import KvCacheAnim from '@site/src/components/viz/nlp/g6/KvCacheAnim';
import Quiz from '@site/src/components/viz/Quiz';
import KvCacheStoreExample from '@site/src/components/viz/inference/i1/KvCacheStoreExample';
import KvCacheHeadShare from '@site/src/components/viz/inference/i1/KvCacheHeadShare';
import KvCacheMemoryBudget from '@site/src/components/viz/inference/i1/KvCacheMemoryBudget';
import KvCacheDecodeRead from '@site/src/components/viz/inference/i1/KvCacheDecodeRead';
import Term from '@site/src/components/Term';

KV cache는 <Term>token</Term>마다 앞 token의 <Term>key</Term>와 <Term>value</Term>를 <Term>GPU</Term> 메모리에 저장해 두고 다시 계산하지 않게 하는 저장 공간입니다. 계산을 아끼는 대신 메모리를 씁니다. 그 메모리가 서빙에서 동시에 받을 수 있는 요청 수와 <Term>decode</Term> 속도를 정합니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **긴 <Term>context</Term>의 비용**: context가 길수록 요청 하나가 차지하는 메모리가 늘어서 같은 GPU로 받을 수 있는 요청이 줄어듭니다.
- **자체 서빙 설정**: 엔진에서 GPU 메모리를 얼마나 쓸지, 요청 하나의 최대 길이, 캐시 정밀도를 정하는 설정이 이 메모리를 나누고 줄입니다. → [컨티뉴어스 배칭](./serving.md)
- **<Term>prompt caching</Term>**: 요청 사이에서 이 저장을 다시 쓰는 기능입니다. → [prompt caching](./prompt-caching.md)
- **모델 선택**: 같은 크기의 모델이어도 구조에 따라 KV cache가 몇 배에서 수십 배까지 달라집니다.

## 문제점

KV cache 없이 생성하면 token을 하나 만들 때마다 <Term>prompt</Term>와 지금까지의 출력 전체를 처음부터 다시 계산합니다. prompt가 4,000 token이고 출력이 500 token이라고 합시다. token 하나를 처리하는 일을 1로 세면(<Term>어텐션</Term>이 길이에 따라 커지는 효과는 뺀 단순화입니다), 매번 다시 계산할 때는 \(4{,}000 + 4{,}001 + \dots + 4{,}499 = 2{,}124{,}750\)입니다. 앞 token의 key와 value를 남겨 두면 prompt 4,000에 새 token 500을 더한 4,500 안팎이라 약 470배 차이가 납니다. 앞 token의 key와 value는 뒤에 무엇이 붙어도 바뀌지 않으므로([프리필과 디코드](./prefill-decode.md)) 한 번 계산해 저장하면 됩니다. 그래서 모든 서빙 엔진이 KV cache를 씁니다.

prompt 4 token을 <Term>prefill</Term>로 읽은 뒤 decode를 4번 하는 과정을 아래 그림에 담았습니다. 위 줄은 KV cache를 쓰는 경우, 아래 줄은 쓰지 않는 경우입니다. 칸 하나는 token 하나의 key 또는 value이고 색은 그 칸을 어떻게 얻었는지를 뜻합니다. 파랑은 캐시에서 읽은 칸, 주황은 그 step에 새로 계산한 칸, 점선은 아직 없거나 남아 있지 않은 칸입니다. token이 하나 붙을 때마다 위 줄은 새 칸만 주황이 되고 아래 줄은 앞 token까지 전부 주황이 됩니다. 연산은 4×4 <Term>가중치</Term>(수 16개)에 곱셈과 덧셈을 한 번씩 하는 \(2 \times 16\)으로 token 하나에 32번이라고 셉니다.

<KvCacheAnim />

그림은 자동으로 재생되고 일시정지한 뒤 한 장면씩 넘길 수 있습니다. 마지막 장면의 누적 연산은 캐시 있음 256번, 캐시 없음 960번입니다. 대신 위 줄은 token마다 수 8개(key 4개와 value 4개)를 메모리에 남깁니다.

다만 이 저장은 공짜가 아닙니다. 가중치는 모델 하나에 한 벌이라 요청이 늘어도 크기가 그대로입니다. KV cache는 요청마다, token마다 따로 쌓입니다. 요청이 길어지고 많아질수록 가중치보다 더 큰 메모리가 됩니다. 그러면 동시에 받을 수 있는 요청 수와 decode 속도가 캐시 크기에 묶이고 메모리가 모자라면 엔진이 요청을 미루거나 다시 계산합니다.

## 무엇이 어떻게 저장되나

어텐션은 token마다 세 벡터를 만듭니다. <Term>query</Term>는 "내가 무엇을 찾는가", key는 "나는 무엇으로 찾아지는가", value는 "찾아졌을 때 내줄 내용"입니다. 새 token의 query를 앞 token들의 key와 견주어 점수를 냅니다. 그 점수로 value를 섞은 것이 어텐션 출력입니다([셀프 어텐션](../nlp/self-attention.md)). KV cache에는 이 중 key와 value를 저장합니다. 어텐션은 계산을 헤드라는 여러 갈래로 나눠 합니다([트랜스포머](../nlp/transformer.md)). 갈래마다 다루는 벡터의 칸 수가 헤드 크기입니다. 저장 단위는 <Term>층</Term>마다, KV 헤드(key와 value를 저장하는 헤드)마다, token마다 key 벡터 하나와 value 벡터 하나입니다. 층이 32개이고 KV 헤드가 8개인 모델이면 token 하나가 벡터 \(2 \times 32 \times 8 = 512\)개를 남깁니다.

이 구조를 가장 작게 줄여서 따라가 봅니다. 층 1개, 헤드 1개, 헤드 크기 2입니다. token A, B, C가 이미 처리되어 캐시에는 이렇게 들어 있습니다.

```text
token   key      value
A       (1, 0)   (2, 0)
B       (0, 1)   (0, 2)
C       (1, 1)   (1, 1)
```

새 token D가 들어옵니다. 모델은 D의 query, key, value를 계산합니다. 이 장면에서는 query \(q_D = (1, 1)\), key \(k_D = (1, 0)\), value \(v_D = (3, 1)\)입니다. 아래 그림은 캐시의 A, B, C와 새로 들어온 D를 한 표에 놓고 여기서 일어나는 일을 1에서 4까지 번호로 보여 줍니다.

<KvCacheStoreExample />

그림의 번호를 따라 숫자로 풀어 봅니다.

1. D의 key와 value를 캐시 끝에 덧붙입니다. 캐시는 token 4개가 됩니다.
2. \(q_D\)와 캐시의 key 네 개를 각각 <Term>내적</Term>해 점수를 냅니다. 내적은 두 벡터의 같은 자리 수끼리 곱해서 더한 값으로, 둘이 비슷하게 생길수록 커집니다. A는 \(1\times1 + 1\times0 = 1\), B는 \(1\times0 + 1\times1 = 1\), C는 \(1\times1 + 1\times1 = 2\), D는 \(1\times1 + 1\times0 = 1\)입니다(원래는 \(\sqrt{2}\)로 나누지만 생략합니다).
3. [softmax](../machine-learning/softmax.md)로 점수를 합이 1인 비율로 바꿉니다. 점수마다 \(e^{\text{점수}}\)(\(e\)는 약 2.718인 수)를 구하고 그 합으로 나눕니다. \(e^1 \approx 2.72\), \(e^2 \approx 7.39\)이므로 합은 \(2.72 \times 3 + 7.39 = 15.54\)입니다. 비율은 A, B, D가 \(2.72 / 15.54 \approx 0.175\), C가 \(7.39 / 15.54 \approx 0.475\)입니다. 점수가 가장 큰 C가 가장 큰 몫을 가집니다.
4. value를 이 비율로 섞습니다. 첫 칸은 \(0.175 \times 2 + 0.475 \times 1 + 0.175 \times 3 \approx 1.35\), 둘째 칸은 \(0.175 \times 2 + 0.475 \times 1 + 0.175 \times 1 = 1.0\)입니다. 어텐션 출력은 \((1.35, 1.0)\)입니다.

여기서 새로 계산한 것은 D의 벡터 세 개뿐이고 A, B, C의 key와 value는 읽기만 했습니다. 그렇게 해도 되는 이유는 과거 token의 key와 value가 뒤에 무엇이 오든 변하지 않기 때문입니다. 생성용 모델의 어텐션에서 각 token은 자기와 앞 token만 봅니다. A의 key는 A와 그 앞 token만으로 정해지고, C가 오든 D가 오든 영향을 받지 않습니다. 다음에 E가 오면 이번 과정이 그대로 반복되어 캐시가 5개가 됩니다.

query는 저장하지 않습니다. \(q_D\)는 D의 출력을 만드는 데 한 번 쓰이고, E 이후의 token은 자기 query로 묻습니다. 과거 token의 query를 다시 읽을 곳이 없습니다. 이 장면에서 캐시는 token당 숫자 4개(key 2개, value 2개)이고 4 token이면 16개입니다. 실제 모델은 이 장면이 층 수와 KV 헤드 수만큼 겹쳐 있고 헤드 크기가 128 안팎입니다. 시간에 따라 캐시가 한 칸씩 늘어나는 모습은 [프리필과 디코드](./prefill-decode.md)의 그림에서 볼 수 있습니다.

## 크기 계산

token 하나의 캐시 크기는 이렇습니다.

\[
\text{token당 KV cache} = 2 \times \text{층 수} \times \text{KV 헤드 수} \times \text{헤드 크기} \times \text{바이트}
\]

2는 key와 value를 모두 저장한다는 뜻입니다. 여기서는 KV 헤드 수를 보면 됩니다. 헤드마다 key와 value를 따로 저장하면 그만큼 캐시가 큽니다. 모델 모양을 층 32, query 헤드 32, 헤드 크기 128, <Term>bfloat16</Term>(2바이트)으로 두고 KV 헤드 수만 바꿔 봅니다.

<KvCacheHeadShare />

그림의 KV1, KV2는 저장해 둔 key와 value 한 벌입니다. query는 그대로 두고 key와 value를 나눠 쓰는 방식입니다. <Term>MHA</Term>(multi-head attention)가 원래 방식, <Term>MQA</Term>(multi-query)가 극단, <Term>GQA</Term>(grouped-query)가 그 중간입니다. 위 모양에 8,000 token 요청 하나와 동시 32개를 넣으면 이렇습니다(GB는 \(10^9\)바이트, KiB는 1,024바이트).

| 방식 | KV 헤드 | token당 | 요청 하나 (8,000 token) | 동시 32개 |
| --- | --- | --- | --- | --- |
| MHA | 32 | 512KiB | 약 4.2GB | 약 134GB |
| GQA | 8 | 128KiB | 약 1.05GB | 약 34GB |
| MQA | 1 | 16KiB | 약 0.13GB | 약 4.2GB |

token당 크기는 \(2 \times 32 \times \text{KV 헤드} \times 128 \times 2\)바이트입니다. KV 헤드 32개이면 524,288바이트(512KiB)이고 8개이면 131,072바이트(128KiB)입니다. 이 모델의 bfloat16 가중치는 약 16GB이므로, MHA는 요청 32개만 받아도 캐시가 가중치의 8배입니다. GQA를 쓰는 모델이 많은 것도 이 차이 때문입니다. GQA 논문(Ainslie 외, 2023)은 MQA가 decoder 추론을 크게 빠르게 하지만 품질이 떨어질 수 있다고 하고, GQA는 MHA에 가까운 품질을 MQA에 가까운 속도로 얻는 방법이라고 보고했습니다.

## 메모리 예산

GPU 메모리는 캐시 혼자 쓰지 않습니다. 네 몫으로 나뉩니다.

- **가중치**: 모델 하나에 한 벌입니다. <Term>파라미터</Term> 수 × 바이트이고, 위 모델은 약 16GB입니다.
- **activation**: 계산하는 동안 잠깐 쓰는 중간 결과입니다. 한 회전에 넣는 token 수가 많을수록 커집니다.
- **엔진 여유분**: CUDA 런타임, 엔진 내부 버퍼, 그리고 쓰지 않고 남겨 두는 몫입니다.
- **KV cache**: 위 셋을 쓰고 남은 전부입니다.

엔진은 GPU 메모리 중 얼마를 쓸지 비율로 설정받고 그 안에서 가중치와 activation을 뺀 나머지를 캐시로 씁니다. 80GB GPU에 0.9를 주고 activation과 여유분을 4GB로 가정하면 캐시 몫은 이렇게 나옵니다.

\[
80 \times 0.9 - 16 - 4 = 52\ \text{GB}
\]

위 GQA 모델은 token당 131,072바이트이므로 52GB에는 약 396,700 token이 들어갑니다. 이 token 수는 요청 수와 요청 길이를 나눠 쓰는 총량입니다. 요청 하나가 \(C\) token이면 동시에 받을 수 있는 요청은 대략 \(396{,}700 / C\)입니다. 아래 그림은 80GB가 나뉘는 모습(위)과, 그중 KV cache 52GB에 context 길이별 요청이 몇 개 들어가는지(아래)를 같은 눈금으로 그린 것입니다.

<KvCacheMemoryBudget />

같은 값을 표로 적으면 이렇습니다.

| context 길이 | 요청 하나의 캐시 | 동시 요청 (bfloat16) | 동시 요청 (<Term>fp8</Term> 캐시) |
| --- | --- | --- | --- |
| 2,000 | 약 0.26GB | 198개 | 396개 |
| 8,000 | 약 1.05GB | 49개 | 99개 |
| 32,000 | 약 4.19GB | 12개 | 24개 |
| 128,000 | 약 16.8GB | 3개 | 6개 |

context를 4배로 늘리면 요청 수는 4분의 1이 됩니다. fp8 열은 바로 뒤의 '줄이는 방법'에서 다룹니다. 이 표는 모든 요청이 최대 길이까지 찼다고 가정한 상한입니다. 실제로는 대부분의 요청이 최대 길이보다 짧습니다. 엔진은 요청이 길어지는 만큼 page 단위로 붙이므로([컨티뉴어스 배칭](./serving.md)의 <Term>PagedAttention</Term>) 최대 길이를 미리 잡아 두는 것보다 훨씬 많이 받습니다. 다만 요청 하나의 최대 길이 설정을 크게 두면 긴 요청 하나가 캐시를 크게 가져갈 수 있습니다.

이제 이 계산을 가중치와 함께 풀어 봅니다. 문제입니다. 층 36, KV 헤드 8, 헤드 크기 128인 모델(뒤에서 볼 Qwen3-8B의 값입니다)을 80GB GPU에 올립니다. 가중치는 파라미터 약 80억 개를 2바이트로 어림해 16GB, utilization 0.9, activation과 여유분 4GB로 가정합니다. 요청이 모두 20,000 token일 때 동시에 몇 개까지 받는지 구해 봅니다.

1. token당 캐시는 \(2 \times 36 \times 8 \times 128 \times 2 = 147{,}456\)바이트입니다.
2. 캐시 몫은 \(80 \times 0.9 - 16 - 4 = 52\)GB입니다.
3. 요청 하나의 캐시는 \(20{,}000 \times 147{,}456 \approx 2.95\)GB입니다.
4. \(52 / 2.95 \approx 17.6\)이므로 정수로 내려 17개입니다. KV cache를 fp8로 두면 요청 하나가 약 1.47GB이므로 35개입니다.

가중치가 큰 모델일수록 캐시 몫이 크게 줄어듭니다. 같은 GPU에서 가중치가 40GB이면 위 식의 16이 40으로 바뀌어 캐시 몫이 28GB로 절반 가까이 줄어듭니다.

## decode가 캐시 크기에 비례해 느려지는 이유

캐시는 메모리만 먹는 것이 아니라 decode 시간에도 들어갑니다. decode는 한 step마다 가중치 전체와 그 요청의 캐시 전체를 메모리에서 읽습니다([프리필과 디코드](./prefill-decode.md)에서 본 <Term>memory-bound</Term>입니다). 가중치는 <Term>batch</Term>로 묶인 요청이 한 번 읽어 함께 쓰지만 캐시는 요청마다 따로 읽습니다. 메모리 대역폭이 초당 2TB인 GPU에서 위 GQA 모델(가중치 16GB, 8,000 token 요청의 캐시 약 1.05GB)을 보면 이렇습니다.

- 가중치 읽기: \(16 / 2000 = 8\)ms. batch가 몇이든 한 번입니다.
- 캐시 읽기: 요청 하나당 \(1.05 / 2000 \approx 0.52\)ms. 요청 수만큼 늘어납니다.
- 요청 1개: \(8 + 0.52 \approx 8.5\)ms, 32개: \(8 + 32 \times 0.52 \approx 24.8\)ms.

아래 그림은 이 값을 시간 막대로 쌓은 것입니다. 첫째와 둘째 줄이 위 목록의 요청 1개와 32개이고 셋째 줄은 바로 뒤에서 다룹니다.

<KvCacheDecodeRead />

token 사이 간격(<Term>TPOT</Term>)은 3배쯤 늘지만 한 step에 token을 32개 얻어 서버 전체 <Term>처리량</Term>은 10배 넘게 늡니다. 요청 하나의 속도와 서버 처리량은 다른 값입니다. 같은 식으로 context가 길어져도 캐시 읽기가 늘어납니다. 그림 셋째 줄처럼 요청 8개가 각각 32,000 token이면 읽는 캐시는 총 약 33.5GB로 32 × 8,000 token과 같아서 한 step이 약 24.8ms입니다. 읽는 캐시 총량이 같으면 step 시간도 같습니다. 이 계산은 대역폭이 시간을 정한다고 본 하한이고 실제 엔진은 커널 효율과 통신 때문에 더 걸립니다.

## 줄이는 방법

크기 식의 각 항이 줄이는 방법의 대상입니다. 바이트를 줄이거나, token 수를 줄이거나, KV 헤드 수(또는 저장하는 벡터 크기)를 줄이거나, 메모리 밖으로 내립니다. 방법마다 무엇을 건드리는지, 얼마나 줄어드는지, 대가가 무엇인지 순서로 봅니다.

### 정밀도 낮추기

건드리는 것은 바이트 항입니다. 캐시를 bfloat16(2바이트) 대신 fp8(1바이트)로 저장합니다. 위 GQA 예의 8,000 token 요청이 약 1.05GB에서 약 0.52GB가 되고, 앞 표처럼 같은 메모리에 두 배의 요청이 들어갑니다. 읽는 양도 반이라 decode의 캐시 읽기 시간도 반입니다.

엔진 설정에서 캐시 정밀도만 따로 정할 수 있고, 가중치 양자화와는 별개입니다. 대가는 정확도입니다. 값의 범위를 맞추는 scale을 calibration 데이터로 추정해야 정확도가 덜 떨어지고, 일부 층은 정밀도를 낮추는 데 더 민감합니다. 얼마나 떨어지는지는 모델마다 달라서 긴 context 평가 세트로 직접 재야 합니다. → [효율적 추론](./efficient-inference.md)

### 낭비 없이 담기

건드리는 것은 저장 방식입니다. 요청의 최종 길이를 모르니 최대 길이만큼 연속으로 잡아 두면 대부분 빕니다. 작은 page 단위로 필요할 때 붙이는 것이 PagedAttention이고, 줄어드는 양은 최대 길이로 예약해 둔 빈 칸 전부입니다. 대가는 page를 이어 읽는 커널을 엔진이 지원해야 한다는 것뿐이라 <Term>vLLM</Term> 같은 엔진에서는 기본 동작입니다. 그림과 계산은 [컨티뉴어스 배칭](./serving.md)에 있습니다.

### 오래된 것 버리기

token 수 항을 건드립니다. 모든 token을 두지 않고 일부만 남깁니다.

- **<Term>sliding window</Term>**: 최근 \(W\) token의 key와 value만 둡니다. 모든 층이 \(W = 4{,}096\)이면 위 GQA 예에서 캐시가 최대 \(4{,}096 \times 128\text{KiB} \approx 0.54\)GB로 묶입니다. 32,000 token 요청(약 4.2GB)의 8분의 1쯤입니다. Mistral-7B-v0.1이 이 방식(window 4,096)을 씁니다. 대가로 그 층은 window 밖의 정보를 읽지 못합니다. 그래서 일부 층만 전체를 보게 섞는 모델이 있습니다.
- **<Term>attention sink</Term> (StreamingLLM)**: 최근 window만 두면 text 길이가 캐시 크기를 넘는 순간 품질이 무너집니다. 모델이 맨 앞 몇 token에 어텐션을 몰아 주는 성질(attention sink)이 있어서 맨 앞 몇 token을 함께 남기면 크게 회복됩니다(Xiao 외, 2023). 대가로 버린 token의 내용은 이후에 읽히지 않습니다. 긴 문서 중간에서 정보를 찾아 답하는 일에는 맞지 않고 끝없이 이어지는 스트림을 일정한 메모리로 처리하는 일에 맞습니다.
- **중요도 기반 제거 (<Term>H2O</Term>)**: 어텐션 점수가 큰 소수의 token(heavy hitter)과 최근 token만 남깁니다(Zhang 외, 2023). 논문은 20%만 남기고도 품질을 유지하며 처리량을 크게 높였다고 보고합니다. 대가로 점수를 계산해 두어야 하고, 지금 중요하지 않다고 버린 token이 나중 질문에서 중요해질 수 있습니다.

### 구조로 줄이기

건드리는 것은 KV 헤드 수와 저장하는 벡터 크기입니다. 학습할 때부터 모델 구조에 넣는 방법이라 이미 나온 모델에는 못 씁니다.

- **GQA와 MQA**: 앞의 표대로 KV 헤드를 8개로 줄이면 MHA의 4분의 1이고, 1개이면 32분의 1입니다. 대가는 품질입니다.
- **<Term>MLA</Term> (multi-head latent attention)**: key와 value 대신 훨씬 작은 latent 벡터 하나를 저장하고 어텐션을 계산할 때 복원합니다. DeepSeek-V2 논문은 DeepSeek 67B에 비해 KV cache를 93.3% 줄이고 최대 생성 처리량을 5.76배로 높였다고 보고했습니다. 실제 모델의 크기는 아래 '실제 모델의 값 확인하기'에 있습니다. 대가는 모델 구조가 달라서 엔진이 MLA를 지원해야 하고 위 크기 식이 맞지 않는다는 것입니다.
- **하이브리드·<Term>선형 어텐션</Term>**: 선형 어텐션이나 Mamba 계열 층은 token이 늘어도 크기가 변하지 않는 상태를 저장합니다. 정확한 recall이 필요한 곳은 일부 <Term>full attention</Term> 층이 맡습니다. Qwen3-Next-80B-A3B는 48층 중 full attention 12층에서만 token마다 캐시가 늘어납니다. 엔진은 이런 모델의 캐시를 층 종류별로 나눠 관리합니다. 대가로 구조가 복잡해져서 <Term k="prefix cache">prefix caching</Term> 같은 기능이 층 종류마다 다른 규칙으로 동작합니다.
- **<Term>희소 어텐션</Term>**: 읽는 위치를 줄입니다. 저장은 그대로이고 읽기를 줄입니다. → [희소 어텐션](./sparse-attention.md)

### 메모리 밖으로 내리기

캐시를 두는 장소를 건드립니다. 쓰지 않는 요청의 캐시를 CPU 메모리나 디스크로 옮기고, 같은 prefix를 가진 다음 요청이 그것을 다시 쓰게 합니다. 다시 올리는 시간과 prefill을 처음부터 하는 시간 중 짧은 쪽을 고르는 문제입니다. 요청 사이의 재사용은 [prompt caching](./prompt-caching.md), 메모리 계층과 전송은 [KV cache offload](./kv-cache-offload.md)에서 다룹니다.

## 에이전트와 서빙에서 보이는 증상

<Term>에이전트 루프</Term>는 단계마다 tool 결과가 context에 붙습니다. 첫 단계의 context가 2,000 token이고 단계마다 3,000 token이 붙는다고 가정하면, 10번째 단계는 29,000 token입니다. 위 GQA 모델(token당 128KiB)에서 첫 단계는 약 0.26GB이고 마지막 단계는 약 3.8GB로 14.5배입니다. 앞 표의 52GB 캐시 몫에서 이 마지막 단계의 요청은 13개까지만 들어갑니다. 같은 서버에서 마지막 단계가 가장 비싼 이유가 셋입니다. 메모리를 가장 많이 점유하고, decode 한 step마다 읽는 캐시가 가장 크고(요청 하나의 캐시 읽기가 약 0.13ms에서 약 1.9ms로 늡니다), 같은 서버의 다른 요청이 쓸 자리를 줄입니다. prompt caching이 있으면 앞 단계의 prefill은 건너뛰지만 그 캐시가 메모리에 있다는 사실은 그대로입니다.

캐시가 모자라면 엔진은 두 가지를 합니다. 새 요청을 대기열에 두거나, 진행 중인 요청을 멈춰(<Term>preemption</Term>) 캐시를 반납시킵니다. 멈춘 요청은 나중에 자리가 나면 처음부터 prefill을 다시 합니다(vLLM의 현재 기본 동작).

엔진이 내는 지표에서는 이렇게 보입니다.

- **대기**: 대기 중인 요청 수가 늘고 <Term>TTFT</Term>가 커집니다. TTFT에는 대기열에서 기다린 시간이 들어가므로 모델이나 prompt가 바뀌지 않았는데 첫 token이 늦어집니다.
- **preemption**: 응답 중간에 token이 한동안 멈췄다가 다시 나옵니다. 그 요청의 token 간격에 큰 값이 섞이므로 평균 TPOT로는 잘 안 보이고 p99에서 보입니다.
- **캐시 사용률**: KV cache 사용률이 계속 100%에 붙어 있으면 위 두 현상이 곧 나옵니다.

위 계산의 항을 줄여서 대응합니다. 동시에 처리할 요청 수의 상한을 낮추거나, 요청 하나의 최대 길이를 낮추거나, KV cache를 fp8로 두거나, GPU를 늘려 가중치를 나눠 올려서 캐시 몫을 키웁니다. 호스팅 API를 쓸 때는 엔진 설정이 보이지 않으므로 같은 증상이 느린 응답이나 오류로만 나타납니다.

## 실제 모델의 값 확인하기

Hugging Face의 모델 페이지에서 `config.json`을 열면 크기 식에 필요한 값이 있습니다.

| config 키 | 식에서의 자리 |
| --- | --- |
| `num_hidden_layers` | 층 수 |
| `num_key_value_heads` | KV 헤드 수 |
| `head_dim` | 헤드 크기. 없으면 `hidden_size`를 `num_attention_heads`로 나눈 값 |
| `torch_dtype` | 가중치 dtype. 캐시 dtype은 엔진 설정이 정함 |

아래는 config를 열어 값을 확인한 모델입니다(모두 `torch_dtype`이 `bfloat16`이고 캐시도 2바이트로 계산했습니다).

| 모델 | 층 | KV 헤드 | 헤드 크기 | token당 | 32,768 token 요청 하나 |
| --- | --- | --- | --- | --- | --- |
| Mistral-7B-v0.1 | 32 | 8 | 128 (계산값) | 128KiB | 약 4.29GB |
| Qwen3-8B | 36 | 8 | 128 | 144KiB | 약 4.83GB |
| Qwen3-32B | 64 | 8 | 128 | 256KiB | 약 8.59GB |

Qwen3-32B는 query 헤드가 64개이고 KV 헤드가 8개라서 MHA였다면 8배가 됩니다. KV 헤드 수가 같으면 캐시는 층 수에 비례해 늘어납니다. Mistral-7B-v0.1은 앞 절의 GQA 예와 같은 모양입니다.

식이 맞지 않는 모델도 있습니다. MLA를 쓰는 DeepSeek-V2-Lite는 key와 value 대신 작은 latent를 저장해 token당 약 30KiB이고 같은 모양의 MHA로 어림한 값의 약 9분의 1입니다. 하이브리드인 Qwen3-Next-80B-A3B는 48층 중 full attention 12층에서만 캐시가 늘어 token당 24KiB입니다. 계산은 아래 '더 깊이'에 있습니다. 새 모델은 config로 먼저 어림하고 model card에서 MLA나 하이브리드 구조인지 확인한 뒤, 엔진 로그에 찍히는 "KV cache에 들어가는 token 수"와 맞춰 봅니다.

## 정리

1. KV cache는 층·KV 헤드·token마다 key와 value 한 벌
   - 과거 token의 key와 value는 뒤 token이 와도 변하지 않으므로 저장해 재사용. query는 한 번 쓰고 버리므로 저장하지 않음
   - token당 크기 = 2 × 층 × KV 헤드 × 헤드 크기 × 바이트. MLA처럼 구조가 다르면 맞지 않음
2. 캐시 몫은 GPU 메모리에서 가중치·activation·여유분을 뺀 나머지
   - 80GB에 0.9를 주고 가중치 16GB, 기타 4GB이면 52GB. 위 GQA 모델에서 8,000 token이면 49개, 32,000 token이면 12개
   - context를 4배로 늘리면 받을 수 있는 요청이 4분의 1
3. 캐시가 클수록 decode도 느려짐
   - 가중치는 batch가 한 번 읽고 캐시는 요청마다 읽음. 요청 1개 약 8.5ms, 32개 약 24.8ms
   - 요청 하나의 속도와 서버 처리량은 다른 값
4. 줄이는 방법은 대상이 다름
   - 바이트(fp8 KV, 절반), 낭비(PagedAttention), token 수(sliding window, StreamingLLM, H2O), 헤드와 벡터 크기(GQA, MLA, 하이브리드), 장소(offload)
   - 정확도·품질·구조 제약이 대가. 내 평가 세트로 확인
5. 증상은 TTFT 증가나 응답 중간 멈춤
   - 메모리가 모자라면 대기하거나 preemption 후 prefill부터 다시 계산. 단계마다 context가 쌓이는 에이전트는 마지막 단계의 요청이 서버에서 가장 비쌈
   - 원인이 메모리라서 모델이나 prompt가 아니라 동시 요청 수, 최대 길이, 캐시 정밀도를 조정

## 퀴즈

<Quiz items={[
  {ask: '같은 모델과 GPU에서 context를 8,000 token에서 32,000 token으로 늘렸습니다. 동시에 받을 수 있는 요청 수는 어떻게 되나요?', opts: ['변하지 않는다. 가중치는 그대로이기 때문이다', '대략 4분의 1이 된다', '대략 절반이 된다'], ans: 1, why: '가중치는 그대로지만 KV cache는 token 수에 비례합니다. 요청 하나의 캐시가 4배가 되면 같은 캐시 공간에 들어가는 요청이 4분의 1입니다.'},
  {ask: 'GQA는 MHA에 비해 무엇을 줄여서 KV cache를 작게 만드나요?', opts: ['query 헤드 수', 'key와 value의 헤드 수', '가중치의 비트 수'], ans: 1, why: 'query 헤드는 그대로 두고 여러 query가 key와 value 한 벌을 나눠 씁니다. 줄어드는 것은 저장하는 key와 value의 수라서 캐시 크기가 헤드 수 비율로 줄어듭니다. 가중치의 비트를 줄이는 것은 양자화입니다.'},
  {ask: '캐시 몫이 52GB이고 token당 캐시가 128KiB(131,072바이트)인 모델입니다. KV cache를 bfloat16에서 fp8로 바꾸면 16,000 token 요청을 몇 개까지 받을 수 있나요?', opts: ['약 24개에서 약 49개', '약 24개에서 약 24개', '약 49개에서 약 99개'], ans: 0, why: 'bfloat16에서 요청 하나는 16,000 × 131,072 ≈ 2.1GB이므로 52 / 2.1 ≈ 24.8, 즉 24개입니다. fp8은 바이트가 반이라 요청 하나가 약 1.05GB이고 52 / 1.05 ≈ 49.6, 즉 49개입니다. 정확도 대가는 이 계산에 들어 있지 않아서 평가 세트로 따로 확인해야 합니다.'},
]} />

## 영상으로 보기

- [【KV cache 시각화로 설명】](https://www.youtube.com/watch?v=sq3XGM1qdQY): 임커밋, 약 8분
- [KV 캐시, 15분 만에 이해하기 — 클로드 코드·코덱스 프롬프트 캐시와 같은 걸까?](https://www.youtube.com/watch?v=0AHNPdxJtTQ): 단테, 약 15분
- [How KV Cache Speeds Up LLMs for Faster AI Models on GPUs](https://www.youtube.com/watch?v=o0gkdZBtwEg): IBM Technology, 약 11분, 영어
- [The KV Cache: Memory Usage in Transformers](https://www.youtube.com/watch?v=80bIUggRJf4): Efficient NLP, 약 9분, 영어

<details>
<summary>더 깊이: MLA 수식과 실제 모델 계산, 참고한 공식 문서, 확인하지 못한 항목</summary>

- MLA(DeepSeek-V2 논문 2.1절)는 어텐션 입력 \(h_t\)를 작은 latent로 압축합니다. 압축은 \(c_t^{KV} = W^{DKV} h_t\)이고, key와 value는 \(k_t^C = W^{UK} c_t^{KV}\), \(v_t^C = W^{UV} c_t^{KV}\)로 복원합니다. 추론할 때 캐시에 두는 것은 \(c_t^{KV}\)뿐이라 \(d_c\)개 값에 층 수 \(l\)을 곱한 크기입니다. 위치 정보(RoPE)를 넣은 key는 따로 두어야 해서 이것을 더하면 token당 \((d_c + d_h^R) \times l\)개입니다. DeepSeek-V2는 \(d_c = 512\), \(d_h^R = 64\)이고 \(d_h = 128\)이어서 \(9/2 \times d_h \times l\)과 같습니다. 논문은 \(W^{UK}\)를 \(W^Q\)에, \(W^{UV}\)를 \(W^O\)에 합칠 수 있어서 추론 중에 key와 value를 전부 복원하지 않아도 된다고 설명합니다.
- DeepSeek-V2-Lite의 config는 `num_hidden_layers` 27, `num_key_value_heads` 16(query 헤드와 같은 수)입니다. MLA라서 저장하는 것은 `kv_lora_rank` 512와 `qk_rope_head_dim` 64를 더한 576개 값이고, 위 식에 대입하면 token당 \(27 \times 576 \times 2 = 31{,}104\)바이트(약 30.4KiB)입니다. 32,768 token 요청 하나가 약 1.02GB입니다. 같은 모양의 MHA라면 key 192칸(`qk_nope_head_dim` 128 + 64)과 value 128칸이 16헤드에 있으므로 \(27 \times 16 \times (192 + 128) \times 2 = 276{,}480\)바이트이고, MLA가 약 8.9분의 1입니다(이 MHA 값은 config로 어림한 가상의 값입니다).
- Qwen3-Next-80B-A3B는 config에 `num_hidden_layers` 48, `num_key_value_heads` 2, `head_dim` 256, `full_attention_interval` 4가 있고 model card는 full attention 층이 12개(Gated DeltaNet 3층 뒤에 Gated Attention 1층이 오는 묶음의 12번 반복)라고 합니다. token에 비례해 늘어나는 캐시는 \(2 \times 12 \times 2 \times 256 \times 2 = 24{,}576\)바이트(24KiB)이고, 48층이 모두 full attention이면 96KiB입니다. 32,768 token 요청이 약 0.81GB이고 최대 길이 262,144 token이어도 약 6.44GB입니다. linear attention 층이 token 수와 무관하게 두는 고정 상태는 이 값에 포함하지 않았습니다.
- 이 문서의 계산은 GB를 \(10^9\)바이트로, KiB를 1,024바이트로 통일했습니다. 52GB 캐시 몫과 가중치 16GB, activation 4GB는 계산용 가정이고 실제 엔진의 값은 모델과 설정마다 다릅니다.
- 참고한 공식 문서와 논문(확인한 URL):
  - https://docs.vllm.ai/en/latest/configuration/optimization.html (preemption 기본 방식 RECOMPUTE, 대응 옵션)
  - https://docs.vllm.ai/en/latest/features/quantization/quantized_kvcache.html (kv_cache_dtype, scale, calibration)
  - https://docs.vllm.ai/en/latest/api/vllm/config/index.html (gpu_memory_utilization, block_size)
  - https://docs.vllm.ai/en/latest/design/metrics.html (지표 이름)
  - https://docs.vllm.ai/en/latest/design/hybrid_kv_cache_manager.html (하이브리드 모델의 캐시 관리)
  - https://arxiv.org/abs/2305.13245 (GQA), https://arxiv.org/abs/2309.17453 (StreamingLLM), https://arxiv.org/abs/2306.14048 (H2O), https://arxiv.org/abs/2405.04434 (DeepSeek-V2, MLA)
  - https://huggingface.co/mistralai/Mistral-7B-v0.1/raw/main/config.json, https://huggingface.co/Qwen/Qwen3-8B/raw/main/config.json, https://huggingface.co/Qwen/Qwen3-32B/raw/main/config.json, https://huggingface.co/deepseek-ai/DeepSeek-V2-Lite/raw/main/config.json, https://huggingface.co/Qwen/Qwen3-Next-80B-A3B-Instruct (config와 model card)
- 확인하지 못한 항목:
  - Llama 3.1의 config는 접근 제한(401)으로 열지 못해 쓰지 않았습니다.
  - fp8 KV cache의 정확도 하락 폭은 vLLM 문서에 수치가 없어 쓰지 않았습니다.
  - StreamingLLM과 H2O는 초록과 요약 수준으로 확인했습니다. 두 방법의 한계(버린 token을 못 읽는 것)는 방식에서 따라오는 설명이고 논문이 명시한 문장은 확인하지 못했습니다. 주요 엔진이 두 방법을 기본으로 지원하는지도 확인하지 못했습니다.
  - preemption 횟수의 Prometheus 지표 이름은 metrics 문서에서 찾지 못했습니다. swap 모드가 V1에서 지원되는지는 문서가 기본이 recompute라고만 해서 더 쓰지 않았습니다.
  - Qwen3-Next의 linear attention 층이 두는 고정 상태의 크기는 계산하지 않았습니다.

</details>
