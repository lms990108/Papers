---
title: 추측 디코딩의 drafter (acceptance length, EAGLE, MTP, block-parallel)
sidebar_position: 8
sidebar_custom_props:
  short: speculative decoding의 drafter
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import SpeculativeDraftersSequentialLimit from '@site/src/components/viz/trends/SpeculativeDraftersSequentialLimit';
import SpeculativeDraftersSeqVsBlock from '@site/src/components/viz/trends/SpeculativeDraftersSeqVsBlock';
import Term from '@site/src/components/Term';

drafter는 <Term>speculative decoding</Term>에서 <Term>token</Term>을 먼저 제안하는 쪽이고, 그 token을 검증하는 큰 모델은 target이라 부릅니다. [효율적 추론](./efficient-inference.md)에서는 작은 <Term>draft 모델</Term> 하나로 설명했습니다(그 문서의 그림에서 한 step이 일반 디코드와 같은 시간 축에 어떻게 놓이는지 볼 수 있습니다). 하지만 최신 논문의 drafter는 구조가 여러 가지로 나뉩니다. 이 페이지는 그 구조를 나누는 기준 세 가지를 다룹니다. 한 step에 몇 token을 얻는가(수용 길이), drafter를 어디서 만드는가, drafter가 target의 <Term>context</Term>를 어떻게 아는가입니다. 2026년 11월 기준 정리이고 논문과 엔진 이름은 예시입니다.

<Term>에이전트</Term>를 만들 때는 이런 상황에서 쓰입니다.

- **서빙 엔진의 speculative 옵션**: <Term>vLLM</Term>이나 <Term>SGLang</Term>에서 draft 모델, EAGLE, MTP 중 무엇을 고르는지에 따라 필요한 파일과 메모리가 다릅니다.
- **모델 카드의 MTP 표기**: DeepSeek-V3 계열 모델은 추측 디코딩에 쓸 수 있는 모듈을 함께 배포합니다. → [MoE](./moe.md)
- **긴 context의 에이전트 작업**: 짧은 benchmark에서 잰 속도 향상이 긴 context에서 그대로 나오지 않을 수 있습니다.
- **동시 요청 한도**: drafter가 자기 <Term>KV cache</Term>를 가지면 그만큼 받을 수 있는 요청이 줄어듭니다. → [KV 캐시](./kv-cache.md)

## 한계

기본 구조에서 draft 시간은 \(k \times c\)로 계산했습니다(\(c\)는 draft 한 번이 큰 모델 한 step의 몇 배 걸리는지입니다). drafter가 token을 하나씩 순서대로 제안하면 \(k\)를 늘릴수록 draft 시간이 그대로 늘어납니다. \(c = 0.1\)이고 \(k = 10\)이면 draft만 큰 모델 한 step만큼 걸립니다. 반대로 drafter를 아주 작게 만들면 \(c\)는 줄지만 큰 모델과 예측이 어긋나서 \(\alpha\)(token 하나가 받아들여질 확률)가 떨어집니다. 아래 그림은 이 두 경우를 시간 축에 놓은 것입니다. 위쪽 두 줄은 제안이 5개일 때와 10개일 때이고 아래 줄은 drafter를 더 작게 만든 경우입니다.

<SpeculativeDraftersSequentialLimit />

그림의 보라 칸 하나가 draft 한 번입니다. 앞 칸이 끝나야 다음 칸을 시작하므로 \(k\)가 두 배가 되면 보라 구간도 두 배가 됩니다.

그래서 draft 시간과 적중률의 균형을 한 숫자로 재는 방법(수용 길이)과, 작으면서도 큰 모델과 예측이 비슷한 drafter를 만드는 방법이 필요합니다. 후자는 큰 모델의 중간 계산(hidden state)을 drafter에 넘기는 데서 출발합니다. 넘기는 방식에 따라 메모리 사용과 긴 context에서 어떻게 동작하는지가 달라집니다.

## 동작 방식

### 수용 길이 τ

수용 길이 \(\tau\)는 검증 step 한 번에서 얻는 token 수의 평균입니다. 받아들여진 제안에 더해, 거절된 자리에서 큰 모델이 뽑은 token이나 전부 받아들여졌을 때 큰 모델이 덧붙이는 token(보너스 token)을 셉니다. 그래서 \(1 \le \tau \le k+1\)입니다. DFlash 논문이 이렇게 정의하고 논문들은 \(k\)를 \(\gamma\)라고 쓰기도 합니다. 이 페이지는 [앞 문서](./efficient-inference.md)의 \(k\)를 씁니다.

token마다 독립적으로 확률 \(\alpha\)로 받아들여진다고 가정하면 이 평균은 \(\frac{1-\alpha^{k+1}}{1-\alpha}\)입니다(Leviathan 외, 2022). \(\alpha = 0.8\), \(k = 5\)면 항은 \(\alpha^0\)부터 \(\alpha^5\)까지 여섯 개이고 합은 이렇습니다.

```text
1 + 0.8 + 0.64 + 0.512 + 0.4096 + 0.32768 = 3.68928   (= τ)
```

\(\alpha^i\)는 앞의 \(i\)개가 모두 받아들여질 확률이고, 첫 항 1은 거절돼도 큰 모델이 token 하나는 항상 만든다는 뜻입니다. 마지막 항 0.32768은 5개가 모두 받아들여질 확률이고 그때만 보너스 token이 붙습니다. 한 token당 시간은 한 step의 시간을 \(\tau\)로 나눈 값입니다. 큰 모델 한 step을 1로 두면 검증이 1이고 drafter가 하나씩 제안할 때 draft는 \(k \times c = 5 \times 0.1 = 0.5\)입니다.

\[
T_{\text{tok}} = \frac{T_{\text{draft}} + T_{\text{verify}}}{\tau} = \frac{0.5 + 1}{3.689} \approx 0.407
\]

일반 디코드는 token당 1이므로 \(1 / 0.407 \approx 2.46\)배입니다. [앞 문서](./efficient-inference.md)의 \(\tau / (kc+1)\)과 같은 값입니다. \(\tau\)만 높다고 빠른 것이 아니라 분자의 draft 시간이 함께 줄어야 합니다.

### drafter를 어디서 만드는가

drafter는 크게 세 갈래로 만듭니다.

- **별도의 작은 <Term>언어 모델</Term>**: 같은 계열의 작은 모델(예: 큰 모델 70B에 작은 모델 1B)을 그대로 씁니다. target을 건드리지 않아도 되지만 target의 내부 상태를 보지 못해서 \(\alpha\)가 낮아지기 쉽습니다.
- **target의 hidden state를 받는 가벼운 head**: EAGLE(Li 외, 2024)가 대표입니다. target의 마지막에서 두 번째 <Term>층</Term> 출력(feature)과, 한 칸 앞선 token의 embedding을 이어 붙여 입력으로 씁니다. 안에는 FC 층 하나와 decoder 층 하나만 있고 embedding과 LM head(마지막 hidden state를 token 점수로 바꾸는 층)는 target의 것을 그대로 가져와 씁니다. 논문 표로는 7B target에 학습할 <Term>파라미터</Term>가 0.24B입니다. 제안은 여전히 feature를 하나씩 이어서 만듭니다.
- **target에 붙은 multi-token prediction(MTP) 모듈**: DeepSeek-V3 보고서는 학습 때 <Term>다음 token</Term>뿐 아니라 그 뒤 token도 예측하게 하는 모듈 \(D\)개를 순차로 붙인다고 설명합니다. 각 모듈은 embedding과 출력 head를 본체와 공유하고 앞 깊이의 표현과 뒤 token의 embedding을 이어 붙여 예측합니다. 원래 목적은 학습 신호를 늘리는 것이고 추론 때는 모듈을 버리거나 speculative decoding의 drafter로 재사용할 수 있다고 보고서가 밝힙니다. 두 번째 token의 <Term>acceptance</Term>는 주제에 따라 85%에서 90%였고 TPS(초당 생성 token 수)가 1.8배였다고 보고했습니다.

### 순서대로 제안하기와 한 번에 채우기

지금까지는 drafter가 token을 하나씩 이어서 제안했습니다(autoregressive drafter). 제안이 \(k\)개면 drafter를 \(k\)번 돌립니다. block-parallel drafter는 한 번의 <Term>forward</Term>로 \(k\)칸을 동시에 채웁니다. DFlash는 <Term>diffusion</Term> 방식(가려 둔 칸을 한꺼번에 채워 넣는 생성 방식)의 block drafter이고 논문에 따르면 target이 방금 확정한 token을 anchor로 첫 칸에 두고 나머지 칸은 mask로 채워 한 번에 예측합니다. block 크기는 기본 16이었고 Llama 3.1용은 10이었습니다.

```text
autoregressive    [t0] → d1 → d2 → d3 → d4 → d5      forward 5번, 앞 칸이 뒤 칸의 입력
block-parallel    [t0] [M] [M] [M] [M] [M]            forward 1번
                       ↓   ↓   ↓   ↓   ↓
                       d1  d2  d3  d4  d5            t0는 anchor, M은 mask 칸
```

draft 시간이 \(k\)에 거의 비례하지 않습니다. 대신 뒤 칸은 앞 칸의 결과를 보지 못한 채 맞혀야 해서 어렵습니다. 한 번의 forward가 \(c = 0.1\)이고 칸마다 앞이 맞았을 때 받아들여질 확률이 0.85, 0.75, 0.65, 0.55, 0.45라고 가정해 보겠습니다(설명용 값). 비교할 순차 drafter는 앞 절의 값(\(k = 5\), \(\alpha = 0.8\), draft 한 번에 0.1)을 그대로 씁니다. 아래 그림은 두 drafter를 같은 시간 축에 놓은 것입니다. 보라 칸이 draft forward이고 초록 칸의 숫자가 칸마다 받아들여질 확률입니다. 맨 아래 표에는 아래에서 계산할 결과가 들어 있습니다.

<SpeculativeDraftersSeqVsBlock />

block 줄의 확률을 앞 칸부터 차례로 곱하면 앞에서부터 모두 맞을 확률이 됩니다. 이 값들을 더해 표의 block \(\tau\)를 구합니다.

```text
1칸까지 맞을 확률   0.85
2칸까지 맞을 확률   0.85   × 0.75 = 0.6375
3칸까지 맞을 확률   0.6375 × 0.65 ≈ 0.4144
4칸까지 맞을 확률   0.4144 × 0.55 ≈ 0.2279
5칸까지 맞을 확률   0.2279 × 0.45 ≈ 0.1026
합                  0.85 + 0.6375 + 0.4144 + 0.2279 + 0.1026 ≈ 2.232
τ = 1 + 합 = 1 + 2.232 = 3.232
T_tok = (0.1 + 1) / 3.232 ≈ 0.340   → 일반 디코드의 1 / 0.340 ≈ 2.94배
```

τ는 순차 drafter보다 낮지만 draft 시간이 0.5에서 0.1로 줄어서 token당 시간이 더 짧습니다. 다섯째 칸은 기대 token에 0.10밖에 더하지 못합니다. 칸을 더 늘려도 뒤 칸의 기여는 작아서 block 크기를 키우는 데에는 이득이 꺾이는 지점이 있습니다. forward 한 번이 \(c\)와 같다는 것도 가정입니다. 칸이 늘면 계산도 늘어서 실제로는 \(c\)보다 클 수 있습니다.

### drafter가 context를 얻는 세 방법

drafter가 target의 hidden state를 쓴다 해도, 그것이 drafter 안에 어떻게 들어가느냐가 갈립니다. 아래 메모리는 [KV 캐시](./kv-cache.md)의 공식으로 계산합니다. target은 층 32, KV 헤드 8, 헤드 크기 128, <Term>bfloat16</Term>이라 token당 \(2 \times 32 \times 8 \times 128 \times 2 = 128\)KiB입니다. drafter는 3층이고 KV 헤드 구성이 같다고 두면 token당 \(2 \times 3 \times 8 \times 128 \times 2 = 12\)KiB입니다.

| 방식 | 동작 | drafter 쪽 token당 cache |
| --- | --- | --- |
| 입력으로만 받기 | hidden state가 drafter 입력에만 들어가고, drafter 층은 그것으로 자기 K, V를 만듭니다 | 층 수만큼(3층이면 12KiB) |
| KV injection | target의 hidden state(DFlash는 5개 층의 것)를 projection해서 drafter 모든 층의 K, V로 넣고 drafter의 cache에 쌓습니다 | 층 수만큼(3층이면 12KiB) |
| target KV 직접 읽기 | drafter가 target이 이미 저장한 K, V를 attention으로 읽습니다 | 0 |

앞의 두 방식은 cache 크기가 같고 들어가는 정보가 다릅니다. SGLang 팀 글에 따르면 EAGLE-3는 target의 feature를 draft의 입력에만 쓰고 DFlash는 모든 draft 층의 KV cache에 주입합니다. 같은 글의 ablation(Qwen3-4B, GSM8K)에서 KV injection만 적용한 drafter의 수용 길이는 4.8이고 5층 EAGLE-3는 4.2였다고 합니다.

세 번째 방식은 drafter 전용 cache가 없는 대신 draft할 때마다 target의 cache를 읽습니다. 모든 층의 모든 위치를 읽는다면 비용이 context에 비례합니다. 앞의 target 기준 2TB/s 대역폭으로 보면 이렇습니다. 읽기 시간은 draft 한 번의 값이고, 오른쪽 열은 순차 drafter가 5번 제안할 때의 합입니다.

```text
context     읽을 양(128KiB × token)   읽기 시간   순차 drafter 5번
 8,000      약 1.05GB                 약 0.52ms   약 2.6ms   (target 한 step 약 8.5ms)
32,000      약 4.19GB                 약 2.10ms   약 10.5ms  (target 한 step 약 10.1ms)
```

32,000 token에서는 drafter가 target의 cache를 읽는 시간만으로 target 한 step만큼 걸립니다. 그래서 읽는 층이나 위치를 줄이는 설계가 필요해집니다. LongSpec은 draft 모델을 크기가 고정된 KV cache로 만들었다고 밝힙니다. block drafter에서 target KV를 그대로 재사용하면 cache는 없어지지만 block 전체에서 draft 품질을 유지하지 못한다고 H-Spec 논문이 지적합니다.

### 서빙에서 생기는 일

KV injection drafter는 자기 cache가 요청마다 쌓입니다. [KV 캐시](./kv-cache.md)의 56GB 캐시 몫에서 8,000 token 요청은 target만이면 token당 128KiB라 약 1.05GB이고 약 53개를 받습니다. drafter 12KiB를 더하면 token당 140KiB, 요청당 약 1.15GB라 약 48개입니다(drafter <Term>가중치</Term> 메모리는 뺀 값). drafter가 3층이어도 cache가 요청 수와 context에 비례하므로 동시 요청이 9% 줄어듭니다. H-Spec 논문도 block drafter의 별도 KV cache가 요청마다 메모리와 KV 쓰기 부담을 늘리고 동시 요청이 늘수록 커진다고 짚습니다.

<Term k="prefix cache">prefix caching</Term>과의 관계도 있습니다. 같은 앞부분을 가진 요청이 cache를 공유해야 하는데 drafter의 cache가 따로 놓이면 target은 적중해도 drafter 쪽은 그 위치를 새로 만들어야 합니다. SGLang 팀은 요청들이 <Term>radix cache</Term>를 공유하게 하려고 draft의 KV projection을 draft forward보다 먼저 돌리는 방식(immediate materialization)을 썼다고 설명합니다.

[컨티뉴어스 배칭](./serving.md)의 disaggregation에서는 <Term>prefill</Term> 기계가 만든 cache를 <Term>decode</Term> 기계로 넘깁니다. KV injection drafter의 cache는 target의 hidden state에서 만들어지므로 <Term>prompt</Term> 위치의 것은 prefill 쪽에서만 재료가 나옵니다. 그래서 target의 cache와 함께 drafter의 cache나 그 재료도 넘겨야 하는지가 새 질문이 됩니다. 이 조합을 다룬 논문이나 공식 자료는 이번에 확인하지 못했으므로, 쓰려는 엔진이 이 경로를 지원하는지는 그 엔진의 문서로 확인해야 합니다.

### 긴 context에서는

speculative decoding의 benchmark는 보통 짧은 입력으로 잽니다. OWL 논문은 기존 방식이 긴 context에서 심하게 나빠지고 EAGLE-3가 긴 입력에서 오히려 0.81배로 느려졌다고 보고했습니다. DFlash 논문의 Qwen3.5-27B 실험에서는 기본 drafter의 수용 길이가 context 4K를 넘으면서 떨어졌습니다. HotpotQA에서 4K일 때 4.91이던 것이 16K에서 3.61이었습니다. 같은 논문에서 긴 context 샘플로 추가 학습한 drafter는 16K에서 6.05였습니다. 에이전트는 도구 결과가 쌓여 context가 길어지므로 이 구간에 자주 들어갑니다. 긴 context를 싸게 읽는 방법은 → [sparse attention](./sparse-attention.md)

## 정리

1. 앞 칸이 맞아야 뒤 칸이 쓸모 있음
   - 수용 길이는 앞에서부터 이어서 맞은 개수로 정해지므로 뒤 칸의 기여는 곱해져서 줄어듦. 위 block 예에서 다섯째 칸은 0.10뿐
   - block 크기나 \(k\)를 키운다고 \(\tau\)가 그만큼 오르지 않고 draft가 길어서 낭비되는 계산만 늘 수 있음
2. drafter의 cache는 가중치가 아니라 요청에 곱해짐
   - 3층 drafter의 가중치가 작아도 KV injection이면 token마다 cache가 생겨서 동시 요청 한도가 줄어듦. 위 예에서는 53개가 48개
   - drafter를 고를 때 파라미터 수만 보지 말고 층 수와 KV 헤드로 token당 크기를 계산
3. 짧은 입력에서 잰 수용 길이를 긴 context에 가져오지 않음
   - 공개된 \(\tau\)와 속도 향상은 대부분 짧은 입력에서 잰 값. 내 에이전트의 context 길이(예: 16K 이상)에서 \(\tau\)를 직접 재야 함
   - drafter가 긴 context로 학습됐는지, 그 길이에서 target의 cache를 읽는 비용은 얼마인지도 같이 봄

## 퀴즈

<Quiz items={[
  {ask: 'drafter A는 수용 길이 τ가 3.7이고, drafter B는 τ가 3.2입니다. token당 시간이 더 짧은 쪽은 어디인가요?', opts: ['A. τ가 높으니 항상 더 빠르다', 'B. τ가 낮은 쪽이 항상 더 빠르다', 'draft 시간을 알아야 한다'], ans: 2, why: 'token당 시간은 (draft 시간 + 검증 시간)을 τ로 나눈 값입니다. B가 한 번의 forward로 draft하면 draft 시간이 훨씬 짧아서 τ가 낮아도 더 빠를 수 있습니다. 위 예에서 τ 3.23의 block drafter가 τ 3.69의 순차 drafter보다 token당 시간이 짧았습니다.'},
  {ask: '3층짜리 작은 drafter를 KV injection으로 붙였습니다. 동시에 받을 수 있는 요청 수에는 어떤 영향이 있나요?', opts: ['drafter 가중치가 작으므로 영향이 없다', 'drafter의 cache가 요청 수와 context에 비례해 쌓여서 한도가 줄어든다', 'target의 cache를 재사용하므로 오히려 늘어난다'], ans: 1, why: 'KV injection은 target의 hidden state를 drafter의 K, V로 만들어 drafter 자기 cache에 쌓습니다. 가중치는 한 벌이지만 이 cache는 요청마다 token마다 생깁니다. target의 cache를 읽는 방식과는 다른 것입니다.'},
]} />

<details>
<summary>더 깊이: 출처와 수치의 범위</summary>

- 기댓값 \(\frac{1-\alpha^{k+1}}{1-\alpha}\)와 속도 향상 \(\frac{1-\alpha^{k+1}}{(1-\alpha)(kc+1)}\)은 Leviathan 외(arXiv 2211.17192)가 token마다 받아들일 확률이 독립이고 같다는 가정 아래 내놓은 식입니다. 같은 논문에서 \(c\)는 draft 한 번과 큰 모델 한 번의 시간 비입니다. Chen 외(arXiv 2302.01318)는 기댓값 식 없이 알고리즘을 설명하고 \(k\)개가 모두 받아들여지면 큰 모델에서 token 하나를 더 뽑는다고 밝힙니다.
- EAGLE(arXiv 2401.15077)은 feature 수준에서 이어 만들고 학습 때 target feature에 작은 noise를 더해 오차가 쌓이는 것을 줄입니다. 출력 분포가 target과 같다고 주장합니다. EAGLE-3와 EAGLE의 차이는 이번에 확인하지 않았습니다.
- DeepSeek-V3 보고서(arXiv 2412.19437)의 MTP는 병렬 독립 head가 아니라 순차 모듈이라 각 깊이에서 인과 사슬을 유지합니다. 위의 85~90%와 1.8배는 그 보고서가 DeepSeek-V3에서 잰 수치입니다.
- DFlash(arXiv 2602.06036)는 diffusion 방식의 block drafter입니다. 논문의 기본 설정은 drafter 5층과 target의 5개 층 feature입니다. 이 페이지는 구조와 긴 context 실험(5.4절의 Table 4)만 가져왔고 속도 향상 수치는 쓰지 않았습니다.
- 앞에서 계산한 읽기 시간은 모든 층의 모든 위치를 읽는다는 가정의 값입니다. 읽는 층이나 위치를 줄이면 그만큼 줄어듭니다.
- draft가 target의 cache를 cross-attention으로 읽는 설계로 GliDe(arXiv 2402.02082)가 검색 결과에서 확인되었고 세부 구조는 읽지 않았습니다. LongSpec(arXiv 2502.17421)은 초록에서 draft 모델의 KV cache를 고정 크기로 둔다고 밝힙니다.

</details>
