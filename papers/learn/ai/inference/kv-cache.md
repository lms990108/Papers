---
title: KV 캐시 (KV cache)
sidebar_position: 2
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';

KV cache는 token마다 앞 token의 key와 value를 GPU 메모리에 저장해 두고 다시 계산하지 않게 하는 저장 공간입니다. 계산을 아끼는 대신 메모리를 씁니다. 그 메모리가 서빙에서 동시에 받을 수 있는 요청 수를 정합니다.

에이전트를 만들 때는 이런 곳에서 만납니다.

- **긴 context의 비용**: context가 길수록 요청 하나가 차지하는 메모리가 늘어서 같은 GPU로 받을 수 있는 요청이 줄어듭니다.
- **자체 서빙 설정**: vLLM 같은 엔진의 `--max-model-len`, `--gpu-memory-utilization`이 이 메모리를 나누는 값입니다. → [컨티뉴어스 배칭](./serving.md)
- **prompt caching**: 요청 사이에서 이 저장을 다시 쓰는 기능입니다. → [프리필과 디코드](./prefill-decode.md)
- **모델 선택**: 같은 크기의 모델이어도 구조에 따라 KV cache가 몇 배씩 달라집니다.

## 문제점

[프리필과 디코드](./prefill-decode.md)에서 본 것처럼(그 문서의 그림에서 캐시 있음과 없음을 두 줄로 나란히 볼 수 있습니다) KV cache가 없으면 token을 하나 만들 때마다 앞 token 전체를 다시 계산합니다. prompt 4,000 token에 출력 500 token이면 약 470배 차이였습니다. 그래서 모든 서빙 엔진이 KV cache를 씁니다.

다만 이 저장은 공짜가 아닙니다. 가중치는 모델 하나에 한 벌이라 요청이 늘어도 크기가 그대로입니다. KV cache는 요청마다, token마다 따로 쌓입니다. 요청이 길어지고 많아질수록 가중치보다 더 큰 메모리가 됩니다. 이 문서는 그 크기를 계산하고 줄이는 방법이 어디를 건드리는지 봅니다.

## 계산

token 하나의 캐시 크기는 이렇습니다.

\[
\text{token당 KV cache} = 2 \times \text{층 수} \times \text{KV 헤드 수} \times \text{헤드 크기} \times \text{바이트}
\]

2는 key와 value를 모두 저장한다는 뜻입니다. 이 문서에서 볼 값은 KV 헤드 수입니다. 어텐션은 헤드를 여러 개 두는데([트랜스포머](../nlp/transformer.md)), 헤드마다 key와 value를 따로 저장하면 그만큼 캐시가 큽니다. 모델 모양을 층 32, query 헤드 32, 헤드 크기 128(헤드 하나가 다루는 벡터의 칸 수), bfloat16(2바이트)으로 두고 KV 헤드 수만 바꿔 봅니다.

```text
query   q1 q2 q3 q4 q5 q6 q7 q8     (그림은 8개로 줄임)
MHA     k1 k2 k3 k4 k5 k6 k7 k8     query마다 key/value를 따로 둠
GQA     k1 k1 k1 k1 k2 k2 k2 k2     query 4개가 한 벌을 같이 씀
MQA     k1 k1 k1 k1 k1 k1 k1 k1     모두 한 벌을 같이 씀
```

그림의 k1, k2는 저장해 둔 key와 value 한 벌입니다. query는 그대로 두고 key와 value를 나눠 쓰는 방식입니다. MHA(multi-head attention)가 원래 방식, MQA(multi-query)가 극단, GQA(grouped-query)가 그 중간입니다. 위 모양에 8,000 token 요청 하나와 동시 32개를 넣으면 이렇습니다.

| 방식 | KV 헤드 | token당 | 요청 하나 (8,000 token) | 동시 32개 |
| --- | --- | --- | --- | --- |
| MHA | 32 | 512KiB | 약 4.2GB | 약 134GB |
| GQA | 8 | 128KiB | 약 1.05GB | 약 34GB |
| MQA | 1 | 16KiB | 약 0.13GB | 약 4.2GB |

token당 크기는 \(2 \times 32 \times \text{KV 헤드} \times 128 \times 2\)바이트입니다. KV 헤드 32개이면 524,288바이트(512KiB)이고 8개이면 131,072바이트(128KiB)입니다. 이 모델의 bfloat16 가중치는 약 16GB이므로, MHA는 요청 32개만 받아도 캐시가 가중치의 8배입니다. GQA를 쓰는 모델이 많은 것도 이 차이 때문입니다. GQA를 제안한 논문(Ainslie 외, 2023)은 MQA에 가까운 속도로 MHA에 가까운 품질을 얻는 절충이라고 보고했습니다.

## 정리

1. 긴 context는 동시 요청 수를 깎음
   - 캐시 몫은 GPU 메모리에서 가중치를 뺀 나머지. 80GB 중 72GB를 쓰고 가중치가 16GB이면 56GB(activation 등은 무시한 단순화)
   - 위 GQA 모델에서 요청당 8,000 token이면 약 53개, 32,000 token이면 약 13개. context를 4배 늘리면 받을 수 있는 요청이 4분의 1
   - 단계마다 context가 쌓이는 에이전트는 마지막 단계의 요청이 서버에서 가장 비쌈
2. 모델의 KV 헤드 수를 직접 확인할 수 있음
   - `config.json`의 `num_hidden_layers`, `num_attention_heads`, `num_key_value_heads`와 head 크기(`head_dim` 또는 `hidden_size`를 query 헤드 수로 나눈 값)를 위 공식에 넣으면 후보 모델의 캐시 크기를 올리기 전에 비교 가능
   - DeepSeek의 MLA는 key와 value를 압축해 저장하므로 공식이 맞지 않음. 공식 자료의 캐시 크기를 봄
3. 캐시가 모자라면 요청이 대기하거나 처음부터 다시 계산됨
   - 엔진이 새 요청을 대기열에 두거나 진행 중인 요청의 캐시를 지우고 prefill부터 다시 함. 증상은 첫 token 지연(TTFT 증가)이나 응답 중간의 멈칫
   - 원인이 메모리 부족이라 모델이나 prompt가 아니라 동시 요청 수와 최대 길이를 조정
4. 캐시가 클수록 decode도 느려짐
   - 가중치는 batch로 묶인 요청이 함께 읽고 캐시는 요청마다 따로 읽음. 대역폭 초당 2TB의 위 GQA 모델에서 요청 1개는 약 8.5ms, 32개는 약 24.8ms. 가중치 16GB를 읽는 데 8ms, 요청마다 캐시 약 1.05GB를 읽는 데 약 0.52ms이므로 1개는 8 + 0.52, 32개는 8 + 32 × 0.52
   - token 사이 간격(TPOT)은 3배쯤 늘지만 한 걸음에 token을 32개 얻어 서버 전체 처리량은 10배 넘게 늘어남. 요청 하나의 속도와 서버 처리량은 다른 값

## 퀴즈

<Quiz items={[
  {ask: '같은 모델과 GPU에서 context를 8,000 token에서 32,000 token으로 늘렸습니다. 동시에 받을 수 있는 요청 수는 어떻게 되나요?', opts: ['변하지 않는다. 가중치는 그대로이기 때문이다', '대략 4분의 1이 된다', '대략 절반이 된다'], ans: 1, why: '가중치는 그대로지만 KV cache는 token 수에 비례합니다. 요청 하나의 캐시가 4배가 되면 같은 캐시 공간에 들어가는 요청이 4분의 1입니다.'},
  {ask: 'GQA는 MHA에 비해 무엇을 줄여서 KV cache를 작게 만드나요?', opts: ['query 헤드 수', 'key와 value의 헤드 수', '가중치의 비트 수'], ans: 1, why: 'query 헤드는 그대로 두고 여러 query가 key와 value 한 벌을 나눠 씁니다. 줄어드는 것은 저장하는 key와 value의 수라서 캐시 크기가 헤드 수 비율로 줄어듭니다. 가중치의 비트를 줄이는 것은 양자화입니다.'},
]} />

## 영상으로 보기

- [【KV cache 시각화로 설명】](https://www.youtube.com/watch?v=sq3XGM1qdQY): 임커밋, 약 8분
- [KV 캐시, 15분 만에 이해하기 — 클로드 코드·코덱스 프롬프트 캐시와 같은 걸까?](https://www.youtube.com/watch?v=0AHNPdxJtTQ): 단테, 약 15분

<details>
<summary>더 깊이: 캐시를 줄이는 다른 방법들</summary>

- 정밀도를 낮춥니다. KV cache를 bfloat16(2바이트) 대신 fp8(1바이트)로 저장하면 위 GQA 예의 8,000 token 요청이 약 1.05GB에서 약 0.52GB가 됩니다. 가중치 quantization과는 별개의 설정이고 vLLM에는 `--kv-cache-dtype`이 있습니다. 긴 context에서 정확도가 떨어질 수 있어서 내 평가 세트로 확인합니다. → [효율적 추론](./efficient-inference.md)
- 낭비 없이 담습니다. 요청의 최종 길이를 모르니 최대 길이만큼 연속으로 잡아 두면 대부분 빕니다. 작은 page 단위로 필요할 때 붙이는 것이 PagedAttention입니다. → [컨티뉴어스 배칭](./serving.md)
- 오래된 것을 버립니다. sliding window attention은 최근 \(W\) token의 key와 value만 둡니다. 모든 층이 \(W = 4{,}096\)이라면 위 GQA 예에서 캐시가 최대 \(4{,}096 \times 128\text{KiB} \approx 0.54\)GB로 묶입니다. 32,000 token 요청(약 4.2GB)의 8분의 1쯤입니다. 대신 window 밖의 정보는 그 층에서 읽지 못해서 일부 층만 전체를 보게 섞는 모델이 있습니다.
- 압축해서 저장합니다. 읽는 위치를 줄이는 희소 어텐션은 → [희소 어텐션](./sparse-attention.md). MLA(multi-head latent attention)는 key와 value 대신 훨씬 작은 latent 벡터 하나를 저장하고 어텐션을 계산할 때 복원합니다.
- 상태를 고정 크기로 둡니다. 선형 어텐션이나 Mamba 계열 층은 token이 늘어도 크기가 변하지 않는 상태를 저장합니다. 정확한 recall은 일부 full attention 층이 맡는 하이브리드 구조의 모델이 나와 있습니다. Qwen3-Next와 Kimi Linear가 그 예이고 vLLM과 SGLang도 이런 모델의 지원을 넣고 있습니다.
- 메모리 밖으로 내립니다. 엔진에 따라 쓰지 않는 요청의 캐시를 CPU 메모리나 디스크로 옮겨 두는 기능이 있습니다. 다시 올리는 시간과 처음부터 prefill을 다시 하는 시간 중 짧은 쪽을 고르는 문제입니다.
- 모델은 key와 value만 저장하고 query는 저장하지 않습니다. 과거 token의 query는 다시 쓰이지 않기 때문입니다.

</details>
