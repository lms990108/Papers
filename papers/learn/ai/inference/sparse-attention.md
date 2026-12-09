---
title: 희소 어텐션 (sparse attention, DSA, indexer)
sidebar_position: 7
sidebar_custom_props:
  short: sparse attention
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import SparseMask from '@site/src/components/viz/inference/SparseMask';
import SparseAttentionLimit from '@site/src/components/viz/inference/SparseAttentionLimit';
import Term from '@site/src/components/Term';

희소 어텐션은 각 <Term>token</Term>이 과거 token을 전부 읽지 않고 일부만 골라 읽게 하는 어텐션입니다. 골라 읽는 일을 가벼운 계산(indexer)에 맡기고 본 <Term>어텐션</Term>은 고른 것에만 하는 방식이 DeepSeek Sparse Attention(DSA)입니다. 2026년 11월 기준 정리이고 모델 이름은 예시입니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **긴 입력의 단가**: DSA를 넣은 DeepSeek 모델은 긴 <Term>context</Term>에서 API 가격이 내려갔습니다. 아래 "서빙에서 의미하는 것" 절에서 출처와 함께 봅니다.
- **최신 추측 디코딩 논문**: indexer, <Term>top-k</Term> 선택, latent KV 같은 말이 전제로 나옵니다. 이 문서가 그 용어를 풀어 줍니다.
- **자체 서빙**: 읽는 양이 줄어도 <Term>KV cache</Term> 메모리는 그대로라 용량 계획은 따로 해야 합니다. → [KV 캐시](./kv-cache.md)

## 한계

[어텐션](../nlp/attention.md)에서 본 것처럼 점수 표는 token 수 \(N\)의 제곱 칸이고 [셀프 어텐션](../nlp/self-attention.md)에서 본 것처럼 생성 모델은 뒤를 가려서 각 token이 자기와 앞만 읽습니다. 계산을 직접 해 봅시다. context가 \(N = 128{,}000\) token이면 점수 칸은 \(128{,}000^2\), 약 164억 개입니다. 뒤를 가리면 절반인 약 82억 개입니다.

<Term>decode</Term>([프리필과 디코드](./prefill-decode.md))에서는 새 token마다 점수 한 줄을 계산합니다. 128,000번째 token은 앞 128,000개와 점수를 냅니다. 길이가 2배가 되면 token 한 개의 비용도 2배입니다.

이 숫자를 작은 길이로 줄여 그림으로 봅니다. 점수 표의 한 칸은 (지금 token, 읽을 과거 token) 한 쌍의 점수이고 이 점수들은 <Term>소프트맥스</Term>를 거쳐 합이 1인 비율이 됩니다. 어텐션은 <Term>value</Term>를 이 비율대로 섞어 출력을 만듭니다. 그림 위쪽은 token이 4개, 8개, 16개로 늘 때의 점수 표이고 주황 줄이 맨 마지막 token 하나가 새로 계산하는 점수 한 줄입니다.

<SparseAttentionLimit />

그림 위쪽에서 길이가 2배가 될 때 표 전체는 약 4배, 주황 줄은 2배씩 늡니다. 128,000 token이면 이 줄이 128,000칸입니다.

그런데 한 token이 정말 앞 128,000개를 다 읽어야 할까요? 그림 아래쪽이 N = 16의 주황 줄을 펼친 것입니다. 16칸을 모두 계산하지만 비율은 1번, 4번, 16번 세 칸에 90%가 몰려 있고 나머지 13칸은 합쳐도 10%입니다(설명용 값). 비율이 거의 0인 칸이 많다면 그 칸의 계산은 낭비입니다.

희소 어텐션은 이 가정에서 출발해 token마다 읽을 후보를 \(k\)개로 줄입니다. \(k = 2{,}048\)이면 128,000 token에서 한 token이 계산하는 칸이 128,000개에서 2,048개로 줄고 전체로는 \(N \times k = 262{,}144{,}000\)칸, 약 2.6억 개입니다. 뒤를 가린 경우끼리 세면(앞쪽 token은 앞이 2,048개보다 적습니다) 약 82억 대 약 2.6억이라 약 31배 차이입니다.

## 두 갈래

읽을 token을 정하는 방법은 크게 둘입니다.

```text
규칙으로 정함   위치만 봅니다. "최근 W개"처럼 내용과 상관없이 같은 칸을 읽음
내용으로 고름   token마다 "어느 과거 token이 지금 필요한가"를 계산해 상위 k개를 읽음
```

규칙 쪽의 대표가 <Term>sliding window</Term>입니다. [KV 캐시](./kv-cache.md)에서 본 것처럼 최근 \(W\) token만 읽습니다. Longformer(Beltagy 외, 2020)는 이 window에 일부 token만 전체를 보는 global attention을 섞어서 비용이 길이에 선형으로 늘게 했다고 보고했습니다. 값싸고 단순하지만 window 밖에 있는 중요한 token은 그 <Term>층</Term>에서 읽지 못합니다.

내용 쪽은 필요한 token이 어디 있든 닿을 수 있습니다. 대신 "무엇이 필요한가"를 알아내는 계산이 한 번 더 듭니다. DSA가 이 갈래입니다.

## 동작 방식

DeepSeek-V3.2 논문(DeepSeek-AI, arXiv 2512.02556, 2025년 12월)은 DSA를 두 부품으로 설명합니다. 앞 부품이 lightning indexer이고 지금 token(<Term>query</Term>)이 과거 token \(s\)마다 점수를 냅니다.

\[
I_{t,s} = \sum_{j=1}^{H^I} w_{t,j}\ \mathrm{ReLU}(q_{t,j} \cdot k_s)
\]

식에서 \(q_{t,j}\)는 지금 token의 \(j\)번째 indexer query, \(k_s\)는 과거 token \(s\)의 <Term>key</Term>, \(w_{t,j}\)는 헤드마다 다른 <Term>가중치</Term>, \(H^I\)는 indexer의 헤드 수입니다. \(q_{t,j} \cdot k_s\)는 두 벡터의 같은 칸끼리 곱해 더한 내적입니다(예: \([1, 2] \cdot [3, -1] = 1 \times 3 + 2 \times (-1) = 1\)). 이 값이 클수록 \(s\)가 지금 필요하다고 봅니다. ReLU는 음수를 0으로 바꾸는 함수입니다. 헤드가 2개이고 \(w = (0.5, 1)\), 내적이 \((2, -1)\)이면 \(I = 0.5 \times 2 + 1 \times 0 = 1\)입니다. 논문에 따르면 indexer는 헤드 수가 적고 활성화로 ReLU를 쓰며(<Term>처리량</Term> 때문입니다) <Term k="fp8">FP8</Term>(8비트 실수)로 구현할 수 있습니다. 그만큼 본 어텐션보다 훨씬 싸게 점수를 계산합니다. 뒤 부품은 점수가 높은 상위 \(k\)개의 key-value만으로 하는 본 어텐션입니다. 논문은 이 \(k\)를 2,048로 두었다고 적었고 본 어텐션 비용이 \(O(L^2)\)에서 \(O(Lk)\)가 된다고 설명합니다(\(L\)은 context 길이로 위의 \(N\)과 같은 값이고 \(O(L^2)\)는 비용이 \(L^2\)에 비례해 늘어난다는 표기입니다).

8 token으로 한 token의 흐름을 따라갑니다. 지금 token이 앞 8개 중 3개(\(k = 3\))만 읽는다고 합시다. 숫자는 설명용입니다.

```text
token             t1    t2    t3    t4    t5    t6    t7    t8
indexer 점수       0.5   2.0   0.1   1.5  -0.3   0.8   2.5   0.2
상위 3개 선택            ✓           ✓                 ✓
본 어텐션 점수           0.5         0.0               1.5      (선택된 3개만 계산)
```

선택된 t2, t4, t7의 점수 0.5, 0.0, 1.5를 소프트맥스에 넣습니다. \(e^{0.5} = 1.649\), \(e^{0} = 1\), \(e^{1.5} = 4.482\)이고 합이 7.130이라 비율은 0.231, 0.140, 0.629입니다. 합은 1.000입니다. value가 t2 \([1, 0]\), t4 \([0, 1]\), t7 \([2, 2]\)라면 출력은 \(0.231 \times [1,0] + 0.140 \times [0,1] + 0.629 \times [2,2] \approx [1.49,\ 1.40]\)입니다. 고르지 않은 5개는 점수도 value도 계산하지 않았습니다.

indexer는 순위를 매기는 용도입니다. 점수 2.5, 2.0, 1.5의 값이 본 어텐션의 비율로 쓰이지 않습니다. 논문은 indexer를 본 어텐션의 비율 분포와 KL loss(두 분포가 얼마나 다른지 재는 손실)로 맞춰 학습한다고 밝혔습니다. 순위가 본 어텐션이 중요하게 볼 token과 비슷해지게 하려는 것입니다.

### 세 방식이 계산하는 칸 비교

16 token의 점수 표(뒤를 가린 아래 삼각형)에서 세 방식이 어느 칸을 계산하는지 아래 그림에 나란히 놓았습니다. <Term>full attention</Term>(밀집 어텐션)은 아래 삼각형 136칸을 모두, sliding window는 각 행에서 최근 3개만, indexer top-k는 indexer 점수 상위 3개(k = 3)만 계산합니다. 각 행에서 정답 중요도가 15% 이상인 key를 "정말 필요한 key"로 쳤습니다. 멀리 있는 token이 필요한 행은 일부러 많이 넣었습니다.

칸 색은 이렇게 읽습니다.

- 초록은 필요해서 읽은 key, 파랑은 읽었지만 필요하지 않았던 key입니다.
- 빨강 ×는 필요한데 읽지 못한 key로, 이 칸이 많을수록 그 token의 출력에서 빠지는 정보가 늘어납니다.
- 빈 칸은 읽지 않은 key이고, 위쪽 회색은 뒤를 가린 칸입니다.
- 주황 테두리는 지금 고른 query 행입니다. 표 아래 막대가 그 행의 정답 중요도(%)이고, 막대 밑의 칸이 실제로 읽은 key입니다.
- 맨 아래 막대는 비용이고 주황은 indexer가 모든 과거 key를 훑는 몫입니다. 다음 절처럼 indexer 한 칸이 본 어텐션 한 칸의 1/10이라고 가정합니다.

<SparseMask />

sliding window에서는 최근 3개 밖의 key가 필요한 행이 모두 빨강이 됩니다. indexer top-k로 바꾸면 빨강이 t10과 t14 두 행으로 줄어듭니다. 대신 비용 막대에서 주황은 top-k에만 붙어서 읽는 칸 수가 같아도 비용은 같지 않습니다.

## indexer는 공짜가 아닙니다

indexer는 새 token마다 모든 과거 token의 점수를 냅니다. 논문도 indexer 자체는 \(O(L^2)\)로 남지만 V3.1-Terminus의 <Term>MLA</Term>보다 계산이 훨씬 적다고 썼습니다. 줄어든 것은 본 어텐션이고 훑는 일은 그대로입니다. 한 칸이 싸진 것입니다.

설명용 가정으로 따라가 봅시다. indexer 한 칸의 비용이 본 어텐션 한 칸의 1/10이라고 둡니다(실제 비율은 아닙니다). indexer는 과거 token을 모두 훑으니 \(N = 128{,}000\)이면 \(128{,}000 \times 1/10 = 12{,}800\)칸어치입니다. 표는 새 token 하나가 계산하는 칸 수이며 indexer 칸은 1/10로 쳐서 환산했습니다.

| 길이 \(N\) | 밀집 (본 어텐션 칸) | DSA (indexer + 본) | 비율 |
| --- | --- | --- | --- |
| 128,000 | 128,000 | 12,800 + 2,048 = 14,848 | 약 8.6배 적음 |
| 1,024,000 | 1,024,000 | 102,400 + 2,048 = 104,448 | 약 9.8배 적음 |

길이가 8배가 되는 동안 DSA 비용도 14,848에서 104,448로 약 7배 늡니다. 본 어텐션 몫은 2,048로 고정이어서 늘어나는 부분은 거의 전부 indexer입니다. 길이가 아주 길어질수록 indexer가 남은 비용의 대부분이 됩니다. 추측 디코딩처럼 한 번에 여러 token을 처리하는 후속 논문을 읽을 때는 indexer 비용을 어떻게 처리하는지부터 보면 됩니다.

## KV cache는 따로 풀어야 합니다

희소 어텐션이 줄이는 것은 읽고 계산하는 양입니다. 어느 token이 선택될지 미리 모르니 모든 과거 token의 key와 value는 저장해 두어야 합니다. [KV 캐시](./kv-cache.md)의 <Term>GQA</Term> 예(token당 128KiB)로 128,000 token 요청 하나를 세면 저장은 약 16.8GB이고 top-k 2,048개를 읽는 양은 약 0.27GB입니다. 읽기는 62.5배 줄어도 저장은 그대로입니다. 동시에 받을 수 있는 요청 수는 저장이 정하므로 용량 문제는 남습니다.

그래서 DSA는 MLA(multi-head latent attention)와 짝으로 쓰입니다. DeepSeek-V2 논문(arXiv 2405.04434)은 MLA가 KV cache를 잠재(latent) 벡터 하나로 크게 압축해서 저장한다고 정의합니다. 같은 논문은 DeepSeek 67B와 비교해 KV cache가 93.3% 줄었다고 보고했는데 이것은 MLA 하나만의 효과가 아니라 모델 전체를 비교한 수치입니다. DeepSeek-V3.2 논문은 DSA를 MLA의 <Term>MQA</Term> 모드 위에 구현했다고 밝힙니다. latent key-value 한 벌을 token 하나의 모든 query <Term>head</Term>가 공유하는 모드이고 커널 효율 때문에 골랐다고 합니다. 정리하면 MLA가 저장을 줄이고 DSA가 읽기를 줄입니다.

## 같은 문제를 푸는 다른 길

- **Native Sparse Attention**(Yuan 외, 2025): token을 굵게 묶어 압축하는 경로와 세밀하게 고르는 경로를 함께 쓰는 희소 어텐션입니다. 처음부터 학습하는 것(natively trainable)과 하드웨어에 맞춘 구현을 내세우고 64k 길이에서 decode와 학습 모두 full attention보다 빠르다고 보고했습니다.
- **<Term>선형 어텐션</Term>, 하이브리드**: 과거를 고르는 대신 고정 크기의 상태로 요약해 저장 자체를 줄입니다. 정확한 recall이 약해서 일부 층은 full attention으로 두는 하이브리드가 나와 있습니다. → [KV 캐시](./kv-cache.md)의 "더 깊이"

희소 어텐션은 모든 token을 보관하고 고르는 쪽이고 선형 계열은 보관할 것을 줄이는 쪽입니다.

## 서빙에서 의미하는 것

DeepSeek은 2025년 9월 29일 DSA를 넣은 V3.2-Exp를 공개하며 "V3.1-Terminus와 benchmark가 대등하다"고 밝히고 API 가격을 50% 이상 내린다고 발표했습니다(공식 발표문). V3.2 논문은 H800 클러스터에서 token 위치에 따른 token당 비용을 V3.1-Terminus와 비교한 그림을 싣고 긴 context에서 의미 있는 end-to-end 속도 향상이 있다고 썼습니다. 그림의 숫자는 이 문서가 읽어 확인하지 못해 옮기지 않습니다.

위 계산에서 나오는 방향은 이렇습니다. 본 어텐션 몫이 길이와 무관한 \(k\)로 고정되니, 긴 context의 decode 시간은 길이에 덜 민감해집니다. 완전히 무관하지는 않습니다. indexer가 선형으로 늘고 가중치 읽기와 저장 용량은 그대로이기 때문입니다.

에이전트에서는 이 차이가 바로 드러납니다. 도구 결과가 쌓여 100,000 token을 넘기는 코딩 에이전트는 단계마다 이 긴 context로 모델을 다시 부릅니다. 긴 입력이 싸지면 context를 덜 잘라 내도 됩니다. 다만 모델이 골라 읽은 token에 필요한 정보가 있다는 보장은 없으니, 긴 context에서의 정확도는 내 eval로 확인합니다. DeepSeek이 2026년 4월 24일 발표한 V4 Preview의 공식 공지는 attention에 "Token-wise compression + DSA"를 쓰고 1M context를 기본으로 제공한다고 적었습니다. 이 공지는 구조를 설명하지 않아서 그 이상은 이 문서에서 다루지 않습니다. 모델 목록은 바뀌니 제공사 문서를 확인합니다.

## 정리

1. 읽기는 줄고 저장은 그대로
   - top-k를 2,048로 해도 128,000 token의 key-value는 모두 메모리에 있음. 위 예에서 저장 약 16.8GB는 그대로이고 읽기만 약 0.27GB. indexer도 token마다 자기 key를 읽으므로 저장이 줄 곳은 없음
   - 메모리가 병목이면 MLA 같은 압축이나 [효율적 추론](./efficient-inference.md)의 다른 방법을 따로 봄
2. 길이가 \(k\)보다 짧으면 희소의 이득이 없음
   - context가 2,048 token 이하이면 상위 2,048개가 전부라 밀집 어텐션과 같고 indexer 비용만 더 듦
   - V3.2 논문도 짧은 시퀀스의 <Term>prefill</Term>에서는 마스크를 씌운 <Term>MHA</Term> 모드로 DSA를 흉내 내는 편이 효율적이라고 적음. 짧은 <Term>prompt</Term>가 대부분인 서비스에서는 이 구조의 이득이 작음
3. indexer는 학습으로 만든 근사
   - 선택 규칙이 위치가 아니라 학습된 점수라서 추론 때 top-k로 자르기만 해서는 안 됨
   - V3.2 논문은 V3.1-Terminus에서 이어 학습하며 먼저 indexer만 약 2.1B token으로 맞추고 이어서 약 943.7B token을 sparse 상태로 학습했다고 적음. V3.2-Exp는 표준 benchmark에서 성능이 크게 떨어지지 않았다고 보고했지만 선택이 어긋난 token은 그 token에서 정보를 읽지 못함

## 퀴즈

<Quiz items={[
  {ask: 'top-k = 2,048인 희소 어텐션으로 128,000 token 요청을 처리합니다. 이 요청이 차지하는 KV cache 메모리는 어떻게 되나요?', opts: ['2,048 / 128,000만큼으로 줄어든다', '거의 그대로다', '밀집 어텐션보다 크게 늘어난다'], ans: 1, why: '어느 token이 선택될지 미리 모르므로 모든 과거 token의 key와 value를 저장해야 합니다. 줄어드는 것은 매 step에 읽고 계산하는 양입니다. 저장을 줄이려면 MLA 같은 압축을 따로 써야 합니다.'},
  {ask: 'DSA 모델에서 context가 128,000 token에서 256,000 token으로 2배가 되었습니다. decode 한 step의 계산 중 늘어나는 부분은 어디인가요?', opts: ['본 어텐션과 indexer 모두 2배가 된다', 'indexer만 약 2배가 되고 본 어텐션은 k개로 그대로다', '둘 다 그대로다'], ans: 1, why: '본 어텐션은 선택된 k개만 읽어서 길이와 상관없이 같습니다. indexer는 모든 과거 token을 훑으므로 길이에 비례해 늘어납니다. 그래서 길이가 길수록 남은 비용의 대부분이 indexer입니다.'},
]} />

<details>
<summary>더 깊이: 학습 단계와 indexer가 보는 것</summary>

- 학습은 두 단계입니다(V3.2 논문). 먼저 밀집 어텐션을 유지한 채 indexer 외 파라미터를 고정하고 indexer가 본 어텐션의 분포를 따르도록 KL loss로 맞춥니다. 학습률 \(10^{-3}\), 128K token 시퀀스 16개씩 1,000 step으로 약 2.1B token입니다. 이어서 top-k 선택을 켜고 모든 파라미터를 학습합니다. 학습률 \(7.3 \times 10^{-6}\), 시퀀스 480개씩 15,000 step으로 약 943.7B token입니다.
- 두 번째 단계에서 indexer의 loss는 선택된 token에 대해서만 계산하고 본 모델은 언어 모델링 loss로만 학습합니다.
- 본 어텐션은 \(u_t = \mathrm{Attn}(h_t, \{c_s \mid I_{t,s} \in \mathrm{Top\text{-}k}(I_{t,:})\})\)입니다. \(c_s\)는 MLA의 latent key-value 항목입니다.
- V3.2 논문은 long-context 평가(AA-LCR)에서 V3.2-Exp가 V3.1-Terminus보다 4점 높았다고 보고했습니다.
- MoE는 FFN에서 token마다 일부 expert만 고르는 구조이고 희소 어텐션은 어텐션에서 token마다 일부 과거 token만 고르는 구조입니다. 둘 다 고르는 부품을 학습으로 만듭니다. → [MoE](./moe.md)

</details>
