---
title: "DFly2: Turbocharging Long-Context Speculative Decoding by Sharing the Target's Sparsity"
sidebar_position: 7
sidebar_custom_props:
  summary: "타깃의 희소성을 공유해 긴 context의 speculative decoding을 가속"
  year: 2026
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

Hong Liu, Rui Cen, Junhan Shi 외 (Tencent). *arXiv*, 2026. [원문 PDF](https://arxiv.org/pdf/2611.34776)

## 세 줄 요약

1. 긴 context의 <Term k="speculative decoding">추측 디코딩</Term>에서 초안 모델(<Term>drafter</Term>)이 자기 <Term>KV cache</Term>를 따로 두면 메모리, <Term>prefill</Term> 시간, prefix cache 적중, 동시 요청 수가 모두 손해를 본다.
2. <Term>희소 어텐션</Term>(sparse attention) 모델은 token마다 읽을 위치 <Term>top-k</Term>를 이미 골라 둔다. DFly2의 drafter는 자기 cache도 점수 계산도 없이, target이 저장한 KV cache에서 target이 고른 그 위치만 읽는다.
3. 세 target 모델에서 <Term>수용 길이</Term>가 강한 baseline보다 일반 과제는 3.9~10.5%, 긴 context와 에이전트 과제는 10.0~31.5% 길고 64K에서 높은 동시성의 <Term>처리량</Term>이 62%와 81% 더 높다.

## 내용

### 풀려던 문제

추측 디코딩은 작은 drafter가 token을 \(\gamma\)개 먼저 제안하고 큰 target 모델이 한 번의 <Term>forward</Term>로 검증하는 방식이다([효율적 추론](../learn/ai/inference/efficient-inference.md), [drafter 구조](../learn/ai/inference/speculative-drafters.md)). token 하나당 걸리는 시간은 논문의 식 (1)로 쓴다.

\[
T_{\text{tok}} = \frac{T_{\text{draft}} + T_{\text{verify}}}{\tau}
\]

\(\tau\)는 한 번의 검증에서 평균 몇 token을 얻는지(수용 길이, 보너스 token 포함)이고 \(1 \le \tau \le \gamma + 1\)이다. 같은 \(T\)에서 \(\tau\)가 클수록 빠르다. 긴 context는 <Term>decode</Term>가 가장 느린 곳이라 추측 디코딩의 효과가 가장 필요하다.

문제는 drafter가 context를 어떻게 얻느냐다. DFlash와 DSpark 같은 <Term>block-parallel</Term> drafter는 target의 <Term>hidden state</Term>를 자기 KV cache에 주입해 쌓는다. 이 cache는 공짜가 아니다. 논문은 세 가지 비용을 든다. prefill을 drafter도 따로 해야 하고(prefill과 decode를 서로 다른 기계에서 돌리는 서빙에서는 prefill 쪽에서 만들어 넘겨야 한다), <Term>prefix cache</Term> 적중이 짧아지고 cache가 차지하는 메모리 때문에 동시에 받을 수 있는 요청이 줄어든다. 표 2의 token당 KV 크기가 이를 보여 준다.

```text
target               target 자체   drafter 자기 cache   늘어난 배수
DS-V4.1-Flash        4.4 KiB       3.4 KiB             1.76배
GLM-5.3-Flash        11.7 KiB      3.0 KiB             1.26배
Hy4 flash            17.2 KiB      3.4 KiB             1.20배
```

DeepSeek 모델에서는 drafter cache를 두면 token당 KV가 target만 쓸 때의 1.76배가 된다. 같은 메모리 풀에서 32K 요청을 받을 수 있는 수는 drafter가 자기 cache를 갖지 않을 때 1.73배다(표 3). 대안으로 target의 cache를 직접 읽는 drafter(GliDe, LongSpec 등)가 있지만 읽을 위치를 전체 context나 <Term>최근 window</Term>로 정해서 context가 길수록 읽는 비용이 커지거나 먼 정보를 놓친다.

### 핵심 관찰: 한 step 앞의 선택이 거의 그대로 맞는다

오늘의 큰 모델은 어텐션이 처음부터 희소하다([희소 어텐션](../learn/ai/inference/sparse-attention.md)). 각 층의 <Term>indexer</Term>가 token마다 과거 위치를 점수로 매기고 어텐션은 상위 \(k\)개(DeepSeek-V4.1-Flash는 512개)만 읽는다. target은 이 선택을 위한 점수 계산 비용을 어차피 이미 치르고 있고 읽을 cache도 어차피 저장해 두었다. 논문의 질문은 이것이다. drafter가 이 선택을 그대로 빌려 쓸 수 있는가.

drafter는 검증이 끝난 직후, 즉 <Term>anchor token</Term> 바로 앞 행(row \(A-1\))의 선택만 알고 있다. 그 선택이 뒤에 만들 칸들에서도 쓸모 있는지를 논문은 coverage(식 5)로 잰다. \(t\)번째 행의 indexer 점수 분포를 \(p_t\)라 할 때 이렇다.

\[
\mathrm{Cov}(t) = \frac{\sum_{s \in S_{A-1}} p_t(s)}{\sum_{s \in S_t} p_t(s)}
\]

분모는 \(t\)행이 직접 고른 top-k가 가진 <Term>점수 질량</Term>이고 분자는 한 step 앞의 선택 \(S_{A-1}\)이 \(t\)행의 분포에서 얼마를 챙기는지다. 위치가 6개이고 \(p_t = (0.40, 0.25, 0.15, 0.10, 0.06, 0.04)\), \(k = 3\)이라고 하자(이해를 돕는 작은 예이고 논문의 값이 아니다). \(t\)행의 진짜 top-3은 앞 세 위치로 질량 0.80이다. 앞 step의 선택이 \(\{1, 2, 5\}\)번째 위치였다면 챙기는 질량은 \(0.40 + 0.25 + 0.06 = 0.71\)이고 coverage는 \(0.71 / 0.80 \approx 0.89\)다.

DeepSeek-V4.1-Flash의 긴 context 평가 데이터 158,638개 block에서 잰 평균 coverage는 약 0.9 가까이(논문 표현으로 close to nine tenths)다. 같은 크기의 최근 window는 5분의 1에도 못 미친다. block 안쪽으로 갈수록 조금씩 떨어지지만 가장 깊은 층의 마지막 칸도 약 5분의 4를 유지한다. 논문은 이 이유를 <Term>query</Term>의 저주파 <Term>RoPE</Term> 성분이 뒤 행으로 가도 top-512를 바꾸지 않기 때문이라고 설명한다. 확인한 72칸 모두에서 query를 뒤 행으로 돌려도 top-512가 그대로였다고 한다. 초점이 content를 따라 서서히 이동하지, 갑자기 바뀌지 않는다는 뜻이다.

### 방법

drafter는 3층이다. 각 층은 target의 희소 어텐션(<Term>DSA</Term>) 층 하나와 짝을 이룬다(DS-V4.1-Flash는 28, 32, 36번째 층, GLM-5.3-Flash는 35, 39, 43번째, Hy4 flash는 33, 37, 41번째). 한 번의 forward로 anchor token 하나와 <Term>mask 칸</Term> \(\gamma = 5\)개를 채운다.

KV 공유(KV sharing)는 짝 층이 이미 저장해 둔 <Term>잠재 벡터</Term>(latent)에서 <Term>key</Term>와 <Term>value</Term>를 만든다. 식 (6)이다.

\[
(X_i, Y_i) = \left(W_i^{UK}\, C^{L_i}_{R_i},\; W_i^{UV}\, C^{L_i}_{R_i}\right)
\]

\(C^{L_i}_{R_i}\)는 target의 \(L_i\)번째 층이 위치 집합 \(R_i\)에 저장한 잠재 벡터이고 \(W^{UK}\), \(W^{UV}\)는 그것을 key와 value로 펴는 <Term>up-projection</Term>이다. block 안의 칸들은 down-projection으로 압축한 뒤 같은 up-projection으로 편다. 학습되는 것은 투영 행렬뿐이고 drafter는 context 위치마다 아무것도 저장하지 않는다.

인덱스 공유(index sharing)는 어느 위치를 읽을지다(식 8).

\[
R_i = S^{(L_i)}_{A-1} \cup N
\]

짝 층의 indexer가 앞 행에서 고른 top-k \(S\)에, anchor 앞의 근접 window \(N\)(DeepSeek-V4.1-Flash만 128 token)을 합친다. drafter에는 indexer가 없다. 점수를 매기는 일 자체를 하지 않고 검증 단계에서 이미 나온 결과를 가져다 쓴다. 한 step에 읽는 위치 수는 context 길이와 무관하게 고정이고 논문 표 4는 DS-V4.1-Flash 646개, GLM-5.3-Flash와 Hy4 flash 2,054개로 적는다.

세 가지가 더 붙는다. 첫째는 초기화다. 어텐션 가중치(\(W^{DQ}, W^{UQ}, W^{D}, W^{UK}, W^{UV}, W^{O}\))는 짝 층에서 복사하고 <Term>FFN</Term>은 짝 층의 <Term>routed expert</Term> 중 무작위로 고른 일부와 그 가중치, <Term k="router (MoE)">router</Term> 행, bias를 가져온다. 둘째는 마지막 층 hidden state 주입이다. target의 마지막 층 hidden state는 cache에 없어서 target의 <Term>MTP</Term> 층이 쓰는 방식 그대로 anchor 칸에 0에서 시작하는 gate를 통해 더한다. 셋째는 block 안 보정(intra-block correction)이다. 어려운 token은 context를 다시 읽도록 칸마다 TreeFlash에서 가져온 SwiGLU 보정과 context 어텐션을 더하는데 칸 순서대로 처리하므로 draft step에서 유일하게 순차적인 부분이다.

학습은 <Term>LK loss</Term>(<Term>KL</Term>과 <Term>total variation</Term>의 혼합)에 D-PACE 가중치(남은 칸의 기대 수용 길이)를 곱한다. 학습할 때는 짝 층 indexer의 고정된 복사본으로 top-k를 다시 계산해 서빙 때의 선택과 맞춘다.

### 실험 설정

target은 DeepSeek-V4.1-Flash(40층 중 4층이 압축 latent를 저장하고 YOCO 방식으로 공유), GLM-5.3-Flash(DSA 11층과 <Term>선형 어텐션</Term> 34층), Hy4 flash 셋이다. drafter는 routed expert 128개의 <Term>MoE</Term> 3층으로 총 6B~14B, token당 활성 0.4B~1.1B이고 target의 embedding과 출력 head를 공유한다. baseline은 DFlash(전체 cache), DFlash†(같은 window로 제한), DSpark(<Term>sliding window</Term> cache)이고 셋 다 저자가 같은 recipe로 다시 학습했다. 공개 체크포인트가 아니다.

학습 데이터 DFly-SFT는 989,861개 대화, 7.42B token이고 에폭 3, 전역 batch 256, 길이 32K, <Term>Muon</Term> optimizer를 쓴다. 평가는 일반(<Term>GSM8K</Term>, MATH-500, AIME25, MBPP, HumanEval, LiveCodeBench, <Term>MT-Bench</Term>), 긴 context(LongSpec 32K, CodeSpan 64K, LongSWE-Bench 128K), 에이전트(AgentLongBench, MemoryAgentBench, <Term>BFCL</Term>-v3 multi-turn, LongSWE-Bench 64K) 세 묶음이고 하드웨어는 NVIDIA H20, 엔진은 vLLM이다.

### 결과

수용 길이(<Term>greedy</Term>, 그룹 평균)는 이렇다(표 6, 7). 긴 context와 에이전트 묶음은 target 모델이 바뀌어도 방향이 같다.

```text
                        일반            긴 context       에이전트
DeepSeek-V4.1-Flash
  DFlash                3.65            3.40            3.55
  DSpark                3.81            3.23            3.35
  DFly2                 4.12            3.74            4.06
GLM-5.3-Flash
  DSpark                3.68            3.05            3.10
  DFly2                 3.96            3.85            4.03
Hy4 flash
  DFlash                3.58            1.63            2.00
  DSpark                3.81            3.20            3.16
  DFly2                 3.96            3.63            4.11
```

일반 과제에서 DFly2는 18개 칸 모두에서 두 baseline보다 높고 DSpark보다 3.9~10.5%, 긴 context와 에이전트 과제에서는 10.0~31.5% 높다. 에이전트 과제에서 DFly2는 일반 과제 평균의 4% 안에 머무는 반면 DSpark는 11~21% 떨어진다. DFlash는 Hy4 flash에서 prompt가 32K를 넘으면 한 step에 1.08 token까지 떨어진다.

속도(<Term>batch</Term> 1, greedy)는 수용 길이만큼 따라가지 않는다. DS-V4.1-Flash의 decode 속도 향상 배수(표 9)는 긴 context에서 DFly2 2.87배, DSpark 2.47배이고 에이전트에서 3.10배, 2.61배다. 요청 전체 시간(end-to-end)으로 보면 긴 context에서 2.11배와 1.91배, 에이전트에서 1.50배와 1.44배로 줄어든다. 긴 prompt는 시간이 prefill에 많이 가서 decode만 빨라져서는 한계가 있다. DFlash는 에이전트 묶음에서 end-to-end가 0.90배로 추측 디코딩을 쓰지 않는 것보다 느리다.

높은 동시성이 논문이 내세우는 지점이다. DS-V4.1-Flash를 사용자당 decode 속도를 맞춰 놓고 비교하면 DSpark보다 처리량이 짧은 글에서 28%, 64K의 CodeSpan과 SWE에서 62%와 81% 높다. 처리량을 맞추면 사용자당 속도가 15~24% 빠르다. cache를 안 두어서 같은 메모리에 더 많은 요청이 들어가기 때문이다.

### 절제 실험

표 10은 DFly2가 읽는 것을 하나씩 빼고 평균 수용 길이를 본다(DS-V4.1-Flash, 일반 / 긴 context / 에이전트).

```text
DFly2 전체                      3.57 / 3.62 / 3.75
근접 window 제거                3.45 / 3.50 / 3.63
target의 top-k 제거(window만)    3.14 / 2.76 / 2.95
공유 대신 자기 cache             3.46 / 3.34 / 3.37
```

가장 크게 떨어지는 것은 target의 top-k를 빼는 경우다. 최근 window만 읽는 drafter는 긴 context에서 3.62에서 2.76으로 떨어진다. 근접 window는 DS-V4.1-Flash에서 약 3% 가치가 있다. 공유 대신 자기 cache를 두면 DeepSeek에서 긴 context 수용 길이가 3.62에서 3.34로 떨어진다. 같은 근접 window를 읽는 자기 cache 변형은 GLM-5.3-Flash와 Hy4 flash에서 많아야 3% 더 받아들인다고 한다. 논문의 다른 <Term k="절제 실험">절제</Term>(짝 층 위치, 초기화, 보정과 주입)는 모두 수용 길이가 0.2 안쪽으로 내려가는 정도다. 구성 요소 하나하나보다 "target의 선택을 읽는다"는 중심 아이디어가 이득의 대부분이다.

## 정리

1. 최근 token만 읽는 것으로는 부족
   - 같은 크기의 최근 window가 한 step 앞의 선택이 가진 점수 질량의 5분의 1도 못 챙긴다는 측정이 이 논문의 출발점
   - 긴 context에서 필요한 token은 멀리 흩어져 있고 그 위치를 아는 것은 target의 indexer
2. decode 속도와 end-to-end 속도는 다름
   - DS-V4.1-Flash의 에이전트 묶음에서 DFly2는 decode 속도가 3.10배인데 요청 전체 시간은 1.50배. 긴 prompt는 prefill에 시간이 많이 가기 때문
   - "추측 디코딩으로 몇 배 빨라졌다"는 숫자는 decode 구간인지 전체 시간인지부터 확인
3. 적용 범위는 DSA 계열의 희소 어텐션 모델
   - indexer와 잠재 KV를 가진 target이어야 쓸 수 있음. 밀집(dense) 어텐션 모델에는 빌려 쓸 선택이 없음
   - 실험은 세 target, 한 하드웨어(H20), 저자 자체 recipe의 baseline이라 다른 환경의 수치는 따로 확인해야 함

## 퀴즈

<Quiz items={[
  {ask: 'DFly2의 drafter는 context가 8K에서 128K로 늘면 한 step에 읽는 KV 위치 수가 어떻게 되나요?', opts: ['16배로 는다', '그대로다(DS-V4.1-Flash는 646개)', '절반으로 준다'], ans: 1, why: '읽는 위치는 target의 top-k(512)와 근접 window(128), block 칸으로 정해져서 context 길이와 무관합니다. 이것이 긴 context에서 이득이 커지는 이유입니다.'},
  {ask: 'drafter가 최근 window만 읽는 것과 target의 top-k를 읽는 것 중 DS-V4.1-Flash의 긴 context 수용 길이가 더 높은 쪽은 무엇이며 그 차이는 어떤가요?', opts: ['window가 더 높다. 가까운 token이 중요하다', '비슷하다', 'top-k가 훨씬 높다. window만 읽으면 3.62에서 2.76으로 떨어진다'], ans: 2, why: '표 10에서 target의 top-k를 빼면 긴 context 평균이 3.62에서 2.76으로 떨어져 가장 큰 손실입니다. 필요한 위치는 멀리 흩어져 있기 때문입니다.'},
]} />

<details>
<summary>더 깊이: 표를 읽을 때 걸리는 점과 확인하지 못한 것</summary>

- 논문은 한계 절이나 향후 과제 절을 따로 두지 않았다. 본문에서 읽히는 제약은 target의 선택이 맞는다는 두 가정(drafter가 그 선택을 쓰도록 학습되어야 하고 한 step 앞의 선택이 block 전체를 덮어야 한다), 칸 순서로 처리하는 보정 단계, 위의 범위 제한 정도다.
- 본문의 절제 퍼센트가 표의 칸에서 한 번에 재현되지는 않는다. 짝 층을 인접한 37~39번으로 바꾸면 본문은 4.6% 하락이라고 하는데 표의 일반 평균(3.36 대 3.57)은 약 5.9%, 긴 context(3.47 대 3.62)는 약 4.1%다. 어느 기준인지 논문에 없다. 표 11과 12의 캡션도 HTML에서 번호가 어긋나 있다.
- 5.5절에서 DFly2가 읽는 target top-512의 질량 회수율은 0.80이고 근접 행과 여러 층의 indexer를 합치고 행당 예산을 2K로 늘리면 0.91(위치 약 2.6K)까지 오른다. 이 확장은 긴 context와 에이전트 과제에서 수용 길이를 2.6%와 2.4% 더 늘린다고 보고한다. 읽는 위치 2K를 더하는 비용은 decode 한 step의 0.19%이고 전체 context를 읽으면 128K에서 14~23%다.
- 일반 과제의 향상(3.9~10.5%)에 비해 긴 context와 에이전트 과제의 향상(10.0~31.5%)이 훨씬 크다. 논문의 핵심 주장은 context가 길수록 이득이 커진다는 쪽이다.
- 저자들은 "우리가 아는 한 target 자신의 선택을 재사용하는 drafter는 없다"고 쓴다. 각주는 GLM-5.2의 `index_share_for_mtp_iteration` 설정이 draft step 사이에서 선택을 공유하지만 MTP 모듈 자신의 선택이라고 구분한다.
- 코드는 github.com/Tencent/AngelSpec에 있다. 이 페이지는 arXiv HTML 본문을 읽고 썼고 PDF는 열어 보지 않았다.

</details>

## 리뷰

drafter가 자기 context를 새로 만들지 않고 target이 이미 치른 비용(선택과 cache)을 재활용한다는 한 가지 아이디어를 세 target에서 일관되게 보인 논문이다. 다만 indexer와 잠재 KV를 가진 희소 어텐션 target에서만 성립하고 속도 숫자는 decode와 end-to-end가 다르며 baseline도 저자가 직접 다시 학습한 것이라 그 점을 감안해 읽어야 한다.
