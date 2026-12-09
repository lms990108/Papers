---
title: 추론·서빙 (inference, serving)
sidebar_position: 0
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

모델을 호출하는 쪽에서 비용과 지연은 대부분 추론에서 생깁니다. 이 섹션은 모델이 <Term>token</Term>을 만들 때 시간과 메모리가 어디에 드는지, 그리고 그 비용을 줄이는 방법을 모았습니다. 호스팅 API만 써도 가격표(입력 token과 출력 token의 단가 차이, 캐시 할인)가 여기서 나오고, 직접 서빙하면 모든 설정이 여기에 걸립니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 긴 <Term>prompt</Term>를 넣으면 첫 token이 늦게 나온다. 출력은 왜 느린가 | [프리필과 디코드](./prefill-decode.md) |
| 동시 요청이 늘면 <Term>GPU</Term> 메모리가 먼저 찬다. <Term>context</Term>가 길수록 요청 수가 줄어든다 | [KV 캐시](./kv-cache.md) |
| 같은 prompt 앞부분이 매번 붙는데 비용이 줄지 않는다. <Term>cached input</Term> 단가가 적용되는 조건이 궁금하다 | [프롬프트 캐싱](./prompt-caching.md) |
| 재사용할 KV가 GPU 메모리보다 많다. CPU로 내리거나 <Term>prefill</Term>과 <Term>decode</Term>를 나누는 것을 검토한다 | [KV 캐시 확장](./kv-cache-offload.md) |
| 요청이 몰릴 때 <Term>처리량</Term>을 올리고 싶다 | [컨티뉴어스 배칭](./serving.md) |
| 모델이 GPU 한 장에 안 들어간다 | [병렬화](./parallel.md) |
| 같은 품질에서 비용과 지연을 줄이고 싶다(<Term>가중치</Term>를 낮은 비트로 저장하는 <Term>quantization</Term>, 큰 모델로 작은 모델을 가르치는 <Term>distillation</Term>, 작은 모델이 먼저 써 보는 <Term>speculative decoding</Term>) | [효율적 추론](./efficient-inference.md) |
| 생각하는 모델(<Term>추론 모델</Term>)을 쓰면 token과 비용이 왜 늘고, 언제 켜야 하는지 모르겠다 | [추론 모델](./reasoning-models.md) |
| <Term>파라미터</Term>는 큰데 호스팅 비용이 왜 이런지 모르겠다(token마다 일부 <Term>expert</Term>만 쓰는 <Term>MoE</Term> 모델) | [MoE](./moe.md) |
| 긴 context의 attention 비용을 어떻게 줄이는지 궁금하다 | [희소 어텐션](./sparse-attention.md) |
| speculative decoding의 <Term>drafter</Term>(token을 먼저 제안하는 쪽)가 어떻게 만들어지는지 궁금하다 | [drafter](./speculative-drafters.md) |
| 서빙 엔진 뒤에서 쓰이는 PyTorch 기능(<Term>torch.compile</Term>, <Term>FlexAttention</Term>, <Term>float8</Term>)이 궁금하다 | [PyTorch의 새 개념](./pytorch-new-concepts.md) |

## 읽는 순서

1. [프리필과 디코드](./prefill-decode.md): 지연이 두 구간으로 나뉜다는 전제입니다. 이후 모든 글이 이 전제를 씁니다.
2. [KV 캐시](./kv-cache.md): decode가 읽는 메모리의 정체입니다. GPU 메모리 계산이 여기서 나옵니다.
3. [프롬프트 캐싱](./prompt-caching.md), [KV 캐시 확장](./kv-cache-offload.md): 캐시를 요청 사이에서 재사용하고, 메모리 밖으로 넓히는 쪽입니다. API만 쓴다면 프롬프트 캐싱까지만 읽으면 됩니다.
4. [컨티뉴어스 배칭](./serving.md), [병렬화](./parallel.md): 여러 요청과 여러 GPU를 다루는 쪽입니다.
5. [효율적 추론](./efficient-inference.md), [추론 모델](./reasoning-models.md): 비용을 줄이는 기법 묶음과, 생각 token이 비용을 늘리는 쪽입니다.
6. [MoE](./moe.md), [희소 어텐션](./sparse-attention.md), [drafter](./speculative-drafters.md), [PyTorch의 새 개념](./pytorch-new-concepts.md): 모델과 엔진 내부로 한 단계 더 들어가는 글입니다. 직접 호스팅하거나 서빙 엔진 설정을 만질 때 읽으면 됩니다.

[어텐션](../nlp/attention.md)과 [트랜스포머](../nlp/transformer.md)를 먼저 읽어 두면 3번 이후가 편합니다. <Term>벡터 DB</Term>의 메모리와 양자화는 이 섹션이 아니라 [RAG 운영](../rag/operations/index.md)에서 다룹니다.
