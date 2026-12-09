---
title: KV 캐시 확장 (KV cache offloading, disaggregated serving)
sidebar_position: 2.6
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KvOffloadSessionsFit from '@site/src/components/viz/inference/i1/KvOffloadSessionsFit';
import KvOffloadFetchVsRecompute from '@site/src/components/viz/inference/i1/KvOffloadFetchVsRecompute';
import KvOffloadRouting from '@site/src/components/viz/inference/i1/KvOffloadRouting';
import KvOffloadDisaggTimeline from '@site/src/components/viz/inference/i1/KvOffloadDisaggTimeline';
import Term from '@site/src/components/Term';

<Term>KV cache</Term> 확장은 <Term>GPU</Term> 메모리 한 장에 담기지 않는 KV를 CPU 메모리·디스크·다른 서버로 넓혀 두고 그것을 다시 쓰도록 요청을 보내는 운영 기법의 묶음입니다. KV를 GPU 밖에 두는 offloading, <Term>prefill</Term>과 <Term>decode</Term>를 서버로 나누는 disaggregated serving, 캐시를 가진 서버로 요청을 보내는 routing이 여기에 들어갑니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **API만 쓸 때**: 이 페이지는 몰라도 됩니다. 제공사가 알아서 합니다. <Term>cached input</Term> 단가와 <Term>prompt</Term> 배치는 → [prompt caching](./prompt-caching.md)
- **자체 서빙에서 cache <Term>hit</Term>가 안 나올 때**: 서버를 여러 대로 늘렸더니 같은 <Term>prefix</Term>인데 hit율이 떨어지는 경우입니다. 원인이 라우팅일 수 있습니다.
- **자체 서빙에서 첫 <Term>token</Term>이 가끔 늦어질 때**: 긴 <Term>context</Term>가 쌓이면 엔진이 캐시를 지우고 다시 계산합니다. offloading 설정이 이 증상을 겨냥합니다.
- **인프라 선택**: <Term>vLLM</Term>, <Term>SGLang</Term>, <Term>LMCache</Term>, NVIDIA Dynamo, llm-d 같은 이름이 "KV connector", "KV-aware router", "disaggregated serving"으로 문서에 나옵니다.

## 문제점

[KV 캐시](./kv-cache.md)에서 본 것처럼 token 하나의 KV는 <Term>층</Term> 수와 KV 헤드 수로 정해지는 크기가 있습니다. 층 32, KV 헤드 8, 헤드 크기 128, <Term>bfloat16</Term>인 모델은 token당 128KiB(131,072바이트)입니다. 이 모델을 쓰는 에이전트 서비스를 가정해 보겠습니다. 세션 하나가 시스템 prompt, 도구 정의, 지난 대화와 도구 결과로 30,000 token까지 쌓이고, 사용자는 100명입니다.

- 세션 하나의 KV: \(30{,}000 \times 128\text{KiB} \approx 3.93\)GB
- 100세션: 약 393GB
- GPU 한 장(80GB)에서 <Term>가중치</Term>와 여유를 빼고 KV 몫이 56GB라면 담기는 token은 약 427,000개, 세션으로 약 14개

아래 그림은 이 100세션을 한 칸씩 그리고(위) 자리가 없어 밀려난 세션이 돌아왔을 때 일어나는 일을 이어서(아래) 보여 줍니다.

<KvOffloadSessionsFit />

[prompt caching](./prompt-caching.md)이 효과를 내려면 이 KV가 다음 요청이 올 때까지 남아 있어야 합니다. 에이전트는 도구를 부르는 동안, 사용자가 답을 읽는 동안 몇 초에서 몇 분을 쉬었다가 같은 prefix로 돌아옵니다(그림 아래쪽의 '쉬는 중'과 '돌아옴'). 그사이 다른 세션의 요청이 GPU 메모리를 차지하면 엔진은 오래된 캐시부터 지웁니다. 지운 캐시는 다시 오면 처음부터 prefill해야 하므로, 그림의 점선 칸(밀려난 세션)은 돌아올 때마다 30,000 token을 다시 읽습니다.

그렇다고 GPU를 늘려 전부 담으면 쉬고 있는 세션의 KV 때문에 GPU를 사는 셈입니다. 서버에는 GPU보다 훨씬 큰 CPU 메모리와 디스크가 있고 서버가 여러 대이면 그 사이에 네트워크가 있습니다. 밀려난 KV를 그쪽에 두었다가 다시 가져오는 것이 다시 계산하는 것보다 빠르면 이득입니다.

## 계산: 다시 계산할까, 다시 가져올까

비교할 것은 두 시간입니다. 하나는 prefix 전체를 prefill로 다시 계산하는 시간이고, 다른 하나는 저장해 둔 KV를 GPU로 다시 올리는 시간입니다. 아래 값은 모두 예시 가정입니다. 실제 값은 GPU, 모델, 서버 구성마다 다릅니다.

- token당 KV: 128KiB(위 모델)
- prefill 속도: 초당 10,000 token(8B급 모델 한 장 가정, 긴 context에서 <Term>어텐션</Term>이 느려지는 효과는 뺀 값)
- 전송 속도(유효 대역폭, 이론 최대가 아닌 가정): <Term>PCIe</Term>로 CPU 메모리에서 GPU로 초당 25GB, 100Gbps 네트워크 초당 12.5GB, NVMe SSD 초당 5GB

token 하나에 다시 계산은 \(1 / 10{,}000 = 100\mu s\)입니다. 가져오기는 \(128\text{KiB}\)를 대역폭으로 나눕니다.

| 어디서 가져오나 | token당 가져오는 시간 | 다시 계산 대비 | 30,000 token prefix |
| --- | --- | --- | --- |
| 다시 계산 (prefill) | 100\(\mu s\) | 기준 | 3.0초 |
| CPU 메모리 (PCIe 25GB/s) | 5.2\(\mu s\) | 약 19배 빠름 | 0.16초 |
| 원격 서버 (100Gbps) | 10.5\(\mu s\) | 약 9.5배 빠름 | 0.31초 |
| 로컬 SSD (5GB/s) | 26.2\(\mu s\) | 약 3.8배 빠름 | 0.79초 |

표의 마지막 열을 같은 눈금의 막대로 그리면 이렇습니다. 파랑이 다시 계산, 보라가 가져오기입니다.

<KvOffloadFetchVsRecompute />

그림처럼 이 가정에서는 어느 쪽에서 가져와도 다시 계산보다 빠릅니다. token당 KV(128KiB)를 읽는 일이 token당 prefill(가중치 곱셈 수십억 번)보다 가볍기 때문입니다. 판단식은 이렇습니다.

\[
\text{가져오는 쪽이 이득} \iff \frac{\text{token당 KV 크기}}{\text{전송 대역폭}} + \frac{\text{고정 지연}}{\text{token 수}} < \frac{1}{\text{prefill 속도}}
\]

고정 지연은 요청 한 번에 드는 준비 시간입니다(디스크 접근, 네트워크 왕복, 어느 서버에 있는지 찾는 시간). token이 적으면 고정 지연이 지배합니다. 고정 지연을 PCIe 2ms, 네트워크 5ms, SSD 1ms로 가정하면 이득이 나기 시작하는 길이는 각각 약 21, 56, 14 token입니다. 계산상으로는 짧은 prefix도 이득이지만 실제로는 엔진이 block 단위(16 token 등)로 다루고 관리 비용이 있어서, 수백 token 이상부터 의미가 있다고 보는 편이 안전합니다.

이 판단이 뒤집히는 조건이 있습니다.

- **모델이 클 때는 가져오기가 더 유리합니다.** 층 80, KV 헤드 8인 70B급 모델은 token당 320KiB이고 30,000 token이 9.8GB입니다. 가져오는 데 PCIe로 0.39초입니다. prefill이 초당 1,500 token(가정)이면 다시 계산은 20초입니다. 크기는 2.5배인데 prefill은 6.7배 느려서 격차가 벌어집니다.
- **<Term>MHA</Term> 모델은 KV가 4배입니다.** 같은 모양에서 KV 헤드가 32개이면 token당 512KiB입니다. 가져오는 시간이 4배가 되어 PCIe 기준 30,000 token이 0.63초입니다.
- **GPU에 이미 전송 부하가 있을 때**는 가져오는 쪽도 공짜가 아닙니다. 아래에서 vLLM 측정이 이 경우를 다룹니다.
- **prefill이 빠른 GPU와 느린 네트워크**의 조합이면 가져오는 쪽이 질 수 있습니다. 위 표의 SSD가 그 방향입니다. 가정한 5GB/s보다 느린 디스크라면 비율이 더 줄어듭니다.

결론은 두 가지입니다. 길이가 길수록 가져오기가 유리하고, 대역폭이 낮을수록 그 이점이 줄어듭니다. 그래서 계층을 두고 가까운 곳(CPU 메모리)부터 채웁니다.

## 메모리 계층

KV를 둘 수 있는 곳을 가까운 순서로 놓으면 이렇습니다.

```text
GPU HBM        가장 빠름, 가장 작음. GPU 안의 고속 메모리 (이 문서의 예: KV 몫 56GB)
  |  PCIe 또는 NVLink-C2C (CPU와 GPU를 잇는 통로)
CPU 메모리     수백 GB 수준(서버마다 다름)
  |  NVMe
로컬 SSD       수 TB 수준
  |  네트워크 (TCP, RDMA)
원격 저장소    서버 밖의 KV 풀, 객체 저장소
```

| 계층 | 크기 (예시 가정) | 가져오는 속도 (위 가정) | 대가 |
| --- | --- | --- | --- |
| GPU <Term>HBM</Term> | 수십 GB | 이미 있음 | 비쌈. 가중치와 나눠 씀 |
| CPU 메모리 | 수백 GB | 초당 수십 GB | GPU 서버에 이미 있음. pinned(운영체제가 옮기지 못하게 고정한) 메모리를 따로 잡아야 함 |
| 로컬 SSD | 수 TB | 초당 수 GB | 느림. 읽기가 몰리면 다른 일과 겹침 |
| 원격 | 서버 수에 비례 | 네트워크가 정함 | 서버 사이에 공유되는 대신 네트워크와 별도 구성요소 필요 |

이 계층을 구현한 도구는 이렇습니다. 켜는 옵션 이름은 버전마다 자주 바뀌므로 쓰는 버전의 문서를 확인합니다.

- **vLLM KV offloading**: GPU 밖의 CPU 메모리를 둘째 계층으로 씁니다.
- **LMCache**: CPU 메모리, 디스크, 원격 저장소까지 내립니다. 엔진과 따로 돌아서 엔진이 다시 시작돼도 캐시가 남습니다.
- **SGLang HiCache**: SGLang의 prefix 트리를 GPU와 CPU 메모리, 디스크로 넓힙니다.
- **NVIDIA Dynamo KVBM**: GPU, CPU 메모리, 디스크, 객체 저장소의 네 계층으로 내립니다.

효과는 재사용이 얼마나 되느냐에 달려 있습니다. vLLM 팀이 H100에서 잰 결과로는 CPU에서 KV를 다시 올렸을 때 <Term>TTFT</Term>가 prompt 길이에 따라 2배에서 22배 줄었습니다. 반대로 재사용이 전혀 없는 조건에서는 복사가 GPU를 나눠 쓰는 만큼 <Term>처리량</Term>이 몇 퍼센트 떨어졌습니다. 같은 prefix로 돌아오는 요청이 적은 서비스라면 offloading은 이득이 없거나 약간 손해입니다.

## 제거 정책

계층이 생겨도 각 계층의 크기는 유한하므로 무엇을 지울지가 문제입니다.

기본은 LRU, 즉 가장 오래 안 쓴 것부터 지우는 방식입니다. 다만 지금 어떤 요청이 쓰고 있는 block은 지우지 않습니다. 그래서 여러 요청이 함께 쓰는 앞부분(<Term>system prompt</Term>, 도구 정의)은 오래 남고 아무도 쓰지 않는 캐시가 먼저 밀려납니다. 한 요청의 block 중에서는 뒷부분이 먼저 지워질 후보가 됩니다. 뒷부분일수록 긴 token 열 전체가 같아야 다시 맞기 때문에 재사용될 가능성이 낮습니다.

작은 숫자 예입니다. 다른 block은 모두 쓰는 중이고 요청 A가 끝나 A의 block 1(앞부분)과 block 2(뒷부분)가 남아 있다고 합시다. block 1과 앞부분이 같은 요청 B가 오면 block 1은 B가 쓰는 동안 지워지지 않습니다. 이때 새 block이 필요해지면 block 2가 먼저 지워집니다.

에이전트에게는 이 정책이 불리합니다. 도구를 기다리거나 사용자가 답을 읽는 동안 쉬는 세션은 아무도 쓰지 않는 캐시라서 가장 먼저 밀립니다. 곧 돌아올 세션을 남겨 두는 기능(고정, 우선순위, 다음 턴을 미리 prefill해 두기)은 일부 엔진과 도구에만 있고 이름도 제각각이라 쓰려는 엔진의 문서에서 확인해야 합니다. "세션 캐시를 N분 동안 남긴다"는 일반적인 설정은 확인하지 못했습니다. 호스팅 API는 이 수명이 규칙으로 정해져 있습니다(수 분 단위). → [prompt caching](./prompt-caching.md)

## prefill과 decode 분리 서빙

[프리필과 디코드](./prefill-decode.md)에서 본 것처럼 prefill은 계산 속도가 시간을 정하고(<Term>compute-bound</Term>) decode는 메모리 읽기가 시간을 정합니다(<Term>memory-bound</Term>). 같은 GPU에서 둘을 섞으면 서로 방해합니다. 긴 prompt를 prefill하는 회전이 길어지면 같은 회전에 있는 decode 요청의 token 간격(<Term>TPOT</Term>)이 늘어지고, decode 요청이 자리를 차지하면 새 요청의 prefill이 밀려 TTFT가 늘어집니다. <Term>chunked prefill</Term>([컨티뉴어스 배칭](./serving.md))은 이 방해를 줄이지만 같은 GPU 안의 타협입니다.

분리 서빙은 아예 서버를 나눕니다. prefill 전용 서버가 prompt를 읽어 KV를 만들고 그 KV를 decode 전용 서버로 보냅니다. 두 서버는 GPU 수와 병렬화 방식을 따로 정할 수 있습니다. 아래 그림은 한 GPU에 섞을 때(위)와 서버를 나눌 때(아래)를 시간 순서로 비교한 개념도입니다. 블록 길이는 모양만 나타냅니다.

<KvOffloadDisaggTimeline />

이 구조는 DistServe와 Mooncake(Kimi 서빙 플랫폼) 논문에서 체계화되었고, vLLM(실험 기능), NVIDIA Dynamo, llm-d 같은 서빙 도구가 지원합니다. 논문들은 큰 처리량 향상을 보고하지만 각자의 조건에서 잰 값입니다. vLLM 문서는 분리 서빙이 TTFT와 token 간격을 따로 조정하고 지연을 안정시키는 데는 도움이 되지만 처리량은 개선하지 않는다고 적습니다.

**전송 비용.** 나누면 새로 생기는 일이 KV 전송입니다. 위 모델(token당 128KiB)로 8,000 token 요청이면 KV가 약 1.05GB입니다. 네트워크 유효 속도를 초당 12.5GB로 가정하면 약 84ms, 초당 50GB로 가정하면 약 21ms입니다. prefill에 800ms(초당 10,000 token 가정)가 든 요청에 붙는 값입니다. 전송이 prefill보다 짧더라도 요청마다 붙는 비용이고 요청이 많으면 네트워크가 병목이 될 수 있습니다.

**언제 나누면 손해인가.** 분리 서빙은 자원을 새로 만드는 것이 아니라 옮기는 것입니다. 세 가지 경우를 봅니다. 동시 요청이 적으면 합쳐 둔 워커가 전송 비용 없이 더 낫기도 합니다. 지속적인 경합이 있으면 풀을 나눈 쪽이 지연을 떼어 놓는 데 유리합니다. decode 쪽 KV가 병목이면 prefill 서버를 늘려도 그 GPU의 메모리가 decode에 쓰이지 않아 전체 용량이 줄 수 있습니다. 가장 좋은 분할은 모델, 양자화, GPU, 요청 길이 분포에 따라 달라집니다.

KV 확장과 분리 서빙은 함께 쓰이기도 합니다. Mooncake는 분리 서빙에 KV 풀을 붙인 구조입니다.

## 캐시를 보고 요청 보내기

서버가 여러 대이면 <Term>prefix cache</Term>는 서버마다 따로 있습니다. <Term>로드밸런서</Term>가 <Term>라운드로빈</Term>으로 요청을 나누면 같은 세션의 요청이 서버를 옮겨 다닙니다.

작은 숫자 예입니다. 서버 4대에 시스템 prompt가 5,000 token이고 사용자 한 명이 매 턴 2,000 token씩 늘리는 대화를 합니다. 5턴째 prompt는 \(5{,}000 + 4 \times 2{,}000 = 13{,}000\) token입니다. 아래 그림이 두 경우를 나란히 놓은 것입니다.

<KvOffloadRouting />

- 같은 서버로 고정되면(그림 아래쪽) 4턴째까지 쌓인 11,000 token이 hit이고 새로 계산할 것은 2,000 token입니다.
- 라운드로빈이면(그림 위쪽) 5턴째는 1턴째가 간 서버로 돌아옵니다. 그 서버에는 1턴째 prompt 5,000 token만 있어서 새로 계산할 것이 8,000 token입니다. 2~4턴째에 다른 서버로 간 내용은 못 씁니다.

서버 수가 늘수록 hit율이 낮아집니다. 서버를 늘려 처리량을 얻으려다 hit가 깨지는 이 증상이 자체 서빙에서 흔히 걸리는 첫 함정입니다. 해법은 요청을 캐시가 있는 서버로 보내는 것입니다.

| 방식 | 어떻게 정하나 | 장점 | 단점 |
| --- | --- | --- | --- |
| <Term>세션 고정</Term> (sticky) | 세션 ID나 사용자 ID를 해시해 서버를 고정 | 구현이 쉽고 엔진 수정이 없음 | 세션이 긴 사용자가 몰린 서버가 과부하. 서버 수가 바뀌면 흩어짐. 세션이 다른 사용자끼리 공유하는 시스템 prompt는 활용 못 함 |
| prefix 해시 | prompt 앞부분을 해시해 서버를 정함 | 같은 문서·같은 prompt가 같은 서버로 모임 | 앞 몇 token만 보면 뒤가 달라지는 대화를 못 구분. 해시 범위를 정해야 함 |
| 요청 이력 기반 추정 | 라우터가 지금까지 보낸 요청으로 서버별 트리를 짜서 가장 겹치는 곳으로 | 엔진이 상태를 알려 줄 필요가 없음 | 추정이라 엔진이 실제로 지운 것을 모름 |
| 엔진 보고 기반 | 엔진이 캐시 생성·삭제를 이벤트로 알리고 라우터가 색인을 유지 | 실제 상태에 가장 가까움 | 이벤트 처리, 색인 크기, 엔진과 라우터가 같은 방식으로 token과 block을 나눠야 함 |

SGLang Router는 요청 이력으로 서버별 캐시를 추정하는 방식이고, NVIDIA Dynamo의 KV router와 llm-d는 엔진이 보내 주는 캐시 변화를 받아 색인하는 방식입니다.

라우팅에는 공통으로 부하 편중 문제가 따릅니다. 같은 prefix를 쓰는 요청이 한 서버로 몰리면 그 서버가 느려집니다. 캐시가 있는 서버가 바쁘면 다른 서버가 다시 prefill하는 편이 빠를 수 있습니다. 그래서 위 도구들은 모두 겹침 점수와 부하를 합쳐 고릅니다. 비교할 값은 앞의 계산과 같은 형태입니다. 기다리는 시간과 다시 계산하는 시간 중 짧은 쪽입니다.

## 압축·변환 연구

KV 자체를 줄이거나 prefix가 아닌 곳에서도 재사용하는 연구가 있습니다. CacheGen은 KV를 압축해 네트워크로 보내 원격 계층의 전송 시간을 줄입니다. CacheBlend는 <Term>RAG</Term>의 문서 조각 KV를 미리 만들어 두었다가 prefix 위치가 아니어도 일부만 다시 계산해 재사용합니다. 둘 다 LMCache가 기능으로 제공하지만 연구 단계라서 품질이 내 데이터에서도 유지되는지 평가해야 합니다. 운영에서 바로 쓰는 것은 앞의 offloading, 라우팅, (자체 평가를 거친) 분리 서빙입니다.

## 지금 무엇을 해야 하나

API만 쓴다면 이 문서의 내용은 제공사가 처리합니다. [prompt caching](./prompt-caching.md)의 prompt 배치만 신경 쓰면 됩니다. 자체 서빙이라면 증상으로 단계를 고릅니다.

| 증상 | 먼저 확인할 것 | 다음 단계 |
| --- | --- | --- |
| 서버 1대에서 prefix가 같은데 hit율이 낮음 | prompt 앞부분이 바뀌는지, 엔진의 prefix caching 켜짐 여부 | 이 문서 이전의 문제 → [prompt caching](./prompt-caching.md) |
| 서버를 늘렸더니 hit율과 TTFT가 나빠짐 | 로드밸런서가 라운드로빈인지 | 세션 고정 → 필요하면 <Term>cache-aware routing</Term> |
| 한 서버 안에서 쉬던 세션이 돌아오면 TTFT가 큼 | 엔진의 캐시 hit·eviction 지표, GPU KV 사용률 | CPU 메모리 offloading |
| CPU 메모리까지 모자라거나 서버 사이에 캐시를 공유하고 싶음 | 재사용률(hit 가능한 token 비율), 네트워크 대역폭 | 디스크·원격 계층(LMCache 등) |
| 긴 prompt 때문에 다른 요청의 token 간격이 흔들림 | chunked prefill 설정, TPOT 분포 | 먼저 chunked prefill 조정, 그다음 분리 서빙 |
| 입력이 길고 동시 요청이 많아 prefill 서버와 decode 서버를 따로 키우고 싶음 | 분리 서빙이 이득인 부하인지 측정 | 분리 서빙. 먼저 합친 구성과 같은 workload로 비교 |

판단 순서는 이렇습니다. 가장 싼 것(prompt 배치, 세션 고정)부터 하고, 그다음에 설정으로 되는 것(offloading), 마지막에 구조를 바꾸는 것(분리 서빙, 원격 KV 풀)입니다. 단계마다 hit율, TTFT 분포, TPOT 분포를 같은 workload로 재서 이득을 확인합니다. offloading은 재사용이 적으면 손해일 수 있고, 분리 서빙은 동시 요청이 적으면 손해일 수 있기 때문입니다.

## 정리

1. 가져오는 쪽이 다시 계산보다 빠른지는 계산할 수 있음
   - token당 KV 크기와 전송 대역폭의 비율을 prefill 속도와 비교. 이 문서의 가정(128KiB, 초당 10,000 token)에서는 CPU 메모리가 약 19배, 100Gbps 네트워크가 약 9.5배, SSD가 약 3.8배
   - 모델이 클수록 유리하고 대역폭이 낮을수록 불리. 수치는 가정이므로 내 환경에서 측정
2. 계층은 가까운 곳부터 채움
   - GPU, CPU 메모리, 로컬 SSD, 원격. 켜는 옵션 이름은 도구와 버전마다 다르니 문서로 확인
   - 재사용이 적으면 offloading은 이득이 없거나 손해
3. 제거는 LRU가 기본이고 쓰는 중인 block은 지우지 못함
   - 쉬는 에이전트 세션이 먼저 밀림. 세션을 남겨 두는 기능(고정, 우선순위, 미리 prefill)은 엔진마다 다름
4. 분리 서빙은 지연을 가르는 도구이고 처리량을 올리는 도구가 아님
   - KV 전송 비용이 요청마다 붙음. 동시 요청이 적으면 합친 구성이 나을 수 있음
5. 서버가 여러 대이면 라우팅이 hit율을 정함
   - 라운드로빈은 hit를 깨뜨림. 세션 고정에서 시작해 부하 편중이 문제가 되면 캐시와 부하를 같이 보는 라우터로
   - 압축(CacheGen)과 비prefix 재사용(CacheBlend)은 연구 단계

## 퀴즈

<Quiz items={[
  {ask: 'token당 KV가 128KiB이고 prefill이 초당 10,000 token인 모델입니다. 유효 대역폭 초당 25GB로 CPU 메모리에서 KV를 가져올 때, 20,000 token prefix를 다시 계산하는 것과 비교하면 어떻게 되나요?', opts: ['다시 계산이 약 2초, 가져오기가 약 0.1초라서 가져오는 쪽이 약 19배 빠르다', '가져오기가 더 길다. KV가 2.6GB나 되기 때문이다', '두 시간이 거의 같다'], ans: 0, why: '20,000 token의 KV는 20,000 × 128KiB로 약 2.6GB이고 25GB/s로 약 0.10초입니다. 다시 계산은 20,000 / 10,000 = 2초입니다. KV 크기가 커 보여도 token당 읽는 양이 token당 계산보다 훨씬 가볍습니다. 대역폭이나 prefill 속도 가정이 달라지면 비율은 바뀝니다.'},
  {ask: '서버 4대를 라운드로빈으로 묶은 뒤 같은 사용자의 대화에서 prefix cache hit율이 떨어졌습니다. 가장 먼저 해 볼 조치는 무엇인가요?', opts: ['GPU를 더 큰 것으로 바꾼다', '같은 세션의 요청이 같은 서버로 가도록 세션 고정을 건다', '분리 서빙으로 바꾼다'], ans: 1, why: 'prefix cache는 서버마다 따로 있어서 라운드로빈이면 같은 세션이 다른 서버로 흩어져 hit가 깨집니다. 세션 고정이 가장 싸고 엔진 수정이 필요 없는 첫 조치입니다. 고정으로 부하가 쏠리면 그때 캐시와 부하를 같이 보는 라우터를 검토합니다.'},
]} />

<details>
<summary>더 깊이: 참고한 공식 문서와 확인하지 못한 항목</summary>

확인한 문서(2026-12 기준)는 이렇습니다.

- vLLM disaggregated prefilling: https://docs.vllm.ai/en/latest/features/disagg_prefill/ (experimental 표시, connector 목록, throughput을 개선하지 않는다는 문장)
- vLLM prefix caching 설계: https://docs.vllm.ai/en/latest/design/prefix_caching/ (LRU, 쓰는 중인 block 보호, 지우는 순서)
- vLLM KV Offloading Connector 블로그: https://vllm.ai/blog/kv-offloading-connector (H100 측정, 재사용이 없을 때 6% 손해)
- LMCache: https://docs.lmcache.ai/ , https://docs.lmcache.ai/developer_guide/architecture.html (계층, pin/unpin, LRU 기본)
- SGLang HiCache 블로그: https://lmsys.org/blog/2025-09-10-sglang-hicache
- SGLang Router: https://docs.sglang.ai/advanced_features/router.html (cache-aware 정책)
- NVIDIA Dynamo: 라우터 비용 모델 https://docs.nvidia.com/dynamo/latest/knowledge-base/modular-components/router/routing-concepts.md, 분리 서빙 https://docs.nvidia.com/dynamo/latest/knowledge-base/concepts/system-architecture/disaggregated-serving.md, KVBM https://docs.nvidia.com/dynamo/latest/reference/components/kvbm-configuration.md, agent hints https://docs.nvidia.com/dynamo/latest/agents/agent-hints.md
- llm-d: https://llm-d.ai/docs/guides/precise-prefix-cache-aware
- DistServe: https://arxiv.org/abs/2401.09670 , Mooncake: https://arxiv.org/abs/2407.00079 , CacheGen: https://arxiv.org/abs/2310.07240 , CacheBlend: https://arxiv.org/abs/2405.16444 (초록만 확인)

확인하지 못한 것은 이렇습니다.

- vLLM CPU 계층의 제거 정책, LMCache의 TTL 지원 여부와 SGLang 연동 범위
- Dynamo와 llm-d의 엔진별 지원 조합과 최소 버전
- 이 문서의 모든 속도·크기 값(prefill 초당 10,000 token, PCIe 25GB/s, 네트워크 12.5GB/s, SSD 5GB/s, 고정 지연)은 계산을 따라가려고 둔 가정이고 측정값이 아닙니다. 논문과 블로그의 배수는 각자의 조건에서 나온 값입니다.

</details>
