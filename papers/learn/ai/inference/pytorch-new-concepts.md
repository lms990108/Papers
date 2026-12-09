---
title: PyTorch의 새 개념 (FlexAttention, torch.compile, 분산 학습)
sidebar_position: 9
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PytorchKernelTrips from '@site/src/components/viz/inference/PytorchKernelTrips';
import PytorchBlockSkip from '@site/src/components/viz/inference/PytorchBlockSkip';
import PytorchLogitsChunks from '@site/src/components/viz/inference/PytorchLogitsChunks';
import Term from '@site/src/components/Term';

PyTorch는 <Term>LLM</Term>의 학습 코드와 많은 서빙 엔진이 올라가는 라이브러리입니다. 최근 릴리스에는 메모리를 덜 옮기며 같은 계산을 하게 해 주는 기능이 계속 들어왔습니다. <Term>에이전트</Term> 개발자가 이 기능을 직접 쓸 일은 적습니다. 이 문서에서는 내가 쓰는 모델과 서빙 엔진 뒤에서 무슨 일이 일어나는지 배경 지식으로 알아 둡니다. 2026년 11월 기준 정리입니다. 기능 이름과 상태는 릴리스마다 바뀌니 실제로 쓰기 전에 PyTorch 공식 릴리스 노트를 확인합니다.

에이전트를 만들 때는 이런 상황에서 쓰입니다.

- **엔진과 모델의 릴리스 노트**: "FlexAttention", "torch.compile", "<Term>float8</Term>" 같은 말이 최적화 항목으로 나옵니다.
- **자체 서빙**: PyTorch 위에서 도는 엔진(<Term>vLLM</Term> 등)의 로그와 옵션입니다. → [컨티뉴어스 배칭](./serving.md)
- **<Term>fine-tuning</Term>**: <Term k="어휘">vocabulary</Term>가 큰 모델이나 <Term>GPU</Term> 여러 장 설정에서 메모리 부족 오류가 납니다. → [post-training](../nlp/post-training.md)
- **에이전트 모델의 RL 학습 인프라**: 학습 쪽을 맡은 팀이 쓰는 도구입니다. 아래 분산 학습 항목이 이 배경입니다.

## 배경

GPU에서는 계산보다 데이터를 옮기는 일에 시간이 더 가는 때가 많습니다. [프리필과 디코드](./prefill-decode.md)에서 본 <Term>decode</Term>가 그 예였습니다. 그래서 최근 기능은 대부분 "무엇을 메모리에 쓰고 읽느냐"를 줄이는 쪽입니다.

가장 기본이 되는 낭비는 연산마다 <Term k="kernel (GPU)">kernel</Term>(GPU에서 도는 함수 하나)이 따로 돌고 중간 결과가 메모리를 오가는 것입니다. kernel은 입력을 GPU 메모리에서 읽고 결과를 메모리에 씁니다. 작은 예로 `x * w + b` 뒤에 sigmoid를 붙인 계산을 봅니다. sigmoid는 값을 0과 1 사이로 눌러 주는 함수로 \(1 / (1 + e^{-z})\)입니다. 0은 0.5, 2는 약 0.88, -2는 약 0.12가 됩니다. x, w, b는 각각 100만 개 원소의 float32(4바이트) 텐서(숫자 배열)라서 하나가 4MB입니다. 그림 위쪽의 상자가 연산마다 따로 도는 kernel이고 아래쪽 막대가 GPU 메모리입니다. 화살표는 텐서를 읽거나 쓰는 한 번입니다.

<PytorchKernelTrips />

주황 화살표 네 개는 중간 결과 t1과 t2를 메모리에 썼다가 바로 다시 읽는 이동입니다. t1과 t2는 입력도 최종 결과도 아닙니다. torch.compile이 이 이동을 없앱니다.

## 동작 방식

### torch.compile: 연산을 묶어 메모리 왕복을 줄입니다

PyTorch의 기본 실행은 연산마다 kernel을 따로 돌립니다. torch.compile은 파이썬 코드를 따라가며 PyTorch 연산을 잡아 내고 Inductor 컴파일러가 이어진 연산을 kernel 하나로 묶습니다. GPU용으로는 <Term>Triton</Term>(GPU kernel을 파이썬으로 쓰는 언어) 코드를 만듭니다. 지원하지 않는 파이썬 코드를 만나면 묶기가 거기서 끊깁니다(<Term>graph break</Term>).

```python
def f(x, w, b):
    return (x * w + b).sigmoid()

g = torch.compile(f)   # 첫 호출에서 컴파일하고 이후엔 재사용합니다
```

배경의 예를 셉니다. 묶기 전에는 mul이 x, w를 읽고 결과를 쓰니 3번, add가 mul 결과와 b를 읽고 결과를 쓰니 3번, sigmoid가 add 결과를 읽고 결과를 쓰니 2번이라 합이 8번 = 32MB이고 kernel은 3개입니다. 묶은 뒤에는 x, w, b를 읽고 최종 결과만 쓰는 4번 = 16MB이고 kernel은 1개입니다.

<PytorchKernelTrips mode="after" />

그림에서 사라진 주황 화살표가 줄어든 몫입니다. 중간 결과 둘은 GPU 안의 빠른 저장소(register)에 머물고 곱셈과 덧셈 횟수는 그대로입니다. 메모리 왕복과 kernel 시작 비용이 줄어듭니다. PyTorch 공식 블로그의 같은 예를 숫자만 붙여 따라간 것입니다.

### FlexAttention: 어텐션 변형을 짧은 함수로 씁니다

[어텐션](../nlp/attention.md)에서 본 가림은 점수 표에서 뒤 <Term>token</Term>의 점수를 아주 작은 값으로 바꾸는 일이었습니다. <Term>FlashAttention</Term> 같은 빠른 구현은 이 표를 통째로 메모리에 만들지 않고 block(작은 조각)으로 나눠 처리합니다. 대신 지원하는 가림과 편향이 정해져 있어서 <Term>sliding window</Term>(가까운 최근 token만 읽는 가림)와 문서 경계 가림을 섞은 새 변형은 kernel을 새로 써야 했습니다.

FlexAttention은 규칙을 파이썬 함수로 쓰면 torch.compile이 그 규칙이 들어간 <Term>어텐션</Term> kernel을 만들고 backward(<Term>기울기</Term> 계산)도 자동으로 만듭니다. 함수는 두 종류입니다. `score_mod`는 점수를 고치는 함수이고 `mask_mod`는 (<Term>query</Term> 위치, <Term>key</Term> 위치)마다 "이 칸을 계산할까"를 True나 False로 답하는 함수입니다.

```python
from torch.nn.attention.flex_attention import flex_attention, create_block_mask

WINDOW = 2
def sliding_causal(b, h, q_idx, kv_idx):
    return (q_idx >= kv_idx) & (q_idx - kv_idx <= WINDOW)

block_mask = create_block_mask(sliding_causal, B=None, H=None, Q_LEN=1024, KV_LEN=1024)
out = flex_attention(query, key, value, block_mask=block_mask)
```

`sliding_causal`은 두 조건이 모두 참인 칸만 계산하라는 뜻입니다. `q_idx >= kv_idx`는 뒤 token을 가리고, `q_idx - kv_idx <= WINDOW`는 가까운 2칸 밖을 가립니다. `b`와 `h`는 <Term>batch</Term>와 <Term>head</Term> 번호인데 이 규칙에서는 쓰지 않습니다. `create_block_mask`는 이 함수를 훑어 어느 block이 통째로 비는지 적어 둔 BlockMask를 만듭니다.

token 6개로 줄여 보면 계산할 칸은 36칸 중 15칸입니다. 그림에서 파랑 칸이 `sliding_causal`이 True라고 답한 칸이고 가로가 kv, 세로가 q입니다.

<PytorchBlockSkip />

2칸씩 묶어 3x3 block으로 보면(그림의 굵은 테두리) 칸이 하나라도 True인 block은 (행, 열) 번호로 (0,0), (1,0), (1,1), (2,1), (2,2)의 5개입니다. 나머지 4개는 회색으로 칠한 block이고 통째로 건너뜁니다. 같은 가림을 `score_mod`로 쓰면 결과는 같지만 건너뛸 block을 미리 알 수 없습니다. 그래서 공식 블로그는 가림만큼은 `mask_mod`로 쓰라고 권합니다.

2026년 3월 말의 PyTorch 2.11은 NVIDIA의 최근 GPU 세대인 Hopper와 Blackwell에서 FlexAttention이 FlashAttention-4 kernel을 쓰는 backend를 넣었습니다. 릴리스 노트가 불안정한 API로 분류한 기능입니다.

### Helion: kernel을 PyTorch 문법으로 씁니다

Triton 같은 kernel 언어도 인덱스 계산, 가림 처리, 실행 격자 크기를 손으로 챙겨야 합니다. <Term>Helion</Term>은 PyTorch 연산을 tile(작은 조각) 단위로 쓰면 컴파일러가 Triton 코드로 바꾸는 파이썬 내장 언어입니다. 코드에서는 `hl.tile`이 일을 조각으로 나눕니다. 조각 크기와 warp 수 같은 설정은 첫 실행 때 후보를 실제로 돌려 보고 가장 빠른 것을 고릅니다(autotuning). 공식 문서는 이 탐색이 느리고 자원을 많이 쓰니, 운영에서는 미리 찾아 둔 설정을 쓰라고 권합니다. pytorch.org의 프로젝트 페이지는 Meta가 2026년 3월에 Linux Foundation에 기여했다고 적습니다.

### float8: 가중치와 통신 바이트를 반으로 줄입니다

float8은 수 하나를 1바이트로 저장하는 형식입니다. <Term>bfloat16</Term>(bf16, 2바이트) 대비 절반이라, 8B <Term>파라미터</Term> 모델의 <Term>가중치</Term>는 16GB에서 8GB가 됩니다. 값을 표현할 범위가 좁아서 텐서마다 눈금(scale)을 하나 두는 방식 등으로 보정합니다. [효율적 추론](./efficient-inference.md)의 <Term>int8</Term> 눈금과 같은 발상입니다.

추론에서 저장 정밀도를 낮추는 이야기는 [효율적 추론](./efficient-inference.md)에 있고 여기서 볼 것은 학습에서 행렬 곱 자체를 float8로 하는 쪽입니다. 2025년 5월 PyTorch 블로그는 torchao의 float8 linear layer와 <Term>FSDP2</Term>의 float8 weight <Term>all-gather</Term>(GPU들이 가중치 조각을 모으는 통신)를 함께 써서 bf16과 손실 곡선이 맞는 학습을 했다고 보고했습니다. 그 글에서도 어텐션은 bf16으로 계산했습니다. 모든 연산이 float8이 되는 것은 아닙니다.

### nn.LinearCrossEntropyLoss: logits 전체를 만들지 않습니다

LLM 학습의 마지막은 hidden 벡터에 큰 행렬을 곱해 vocabulary 전체의 점수(<Term>logits</Term>)를 만들고 정답 token과 비교해 손실을 구하는 단계입니다. 한 step에 token 8,192개, vocabulary 128,000개라면 logits은 8,192 x 128,000 = 약 10억 개이고 bf16으로도 약 2.1GB입니다. float32로 올리면 4.2GB입니다. 손실 하나를 구하려고 이 표 전체를 한 번에 잡고 있는 셈입니다. 그림 위쪽이 이 표이고 아래쪽은 바로 뒤에 설명하는 조각내기입니다.

<PytorchLogitsChunks />

PyTorch 2.13(2026년 7월)의 `nn.LinearCrossEntropyLoss`는 이 두 단계를 한 모듈로 합치고 그림 아래쪽처럼 vocabulary 축을 조각으로 나눠 처리합니다. 16,000개씩 8조각이면 한 번에 잡는 logits이 \(8{,}192 \times 16{,}000 \times 2\)바이트로 약 0.26GB입니다. 릴리스 블로그는 vocabulary가 큰 학습에서 GPU 메모리 최대치(peak)를 최대 약 4배 줄이면서 수치는 기존 경로와 같게 유지한다고 적었습니다(logits 표만 보면 8분의 1이지만 최대치에는 가중치 같은 다른 메모리도 들어 있어 줄어드는 비율이 그보다 작습니다). 또 기존 `nn.Linear` + `nn.CrossEntropyLoss`를 바꿔 끼우는 용도라고 설명합니다. 역시 불안정한 API로 분류되어 있습니다. 학습용 손실 계산이라 추론에는 해당하지 않습니다.

### 분산 학습: FSDP2, DTensor, Monarch (배경 지식)

학습 인프라를 맡지 않는다면 이름만 알아 두면 됩니다. GPU 여러 장에 모델을 나누는 원리는 [병렬화](./parallel.md)에 있고 여기서는 새로 나온 쪽만 봅니다.

FSDP2는 파라미터마다 첫 번째 차원을 따라 GPU들에 나눠 갖는 방식입니다. 나뉜 조각은 <Term>DTensor</Term>라는 "어떻게 나뉘었는지를 아는 텐서"입니다. 140GB 가중치를 4장에 나누면 평소에는 장당 35GB이고 <Term>층</Term>을 계산하기 직전에 all-gather로 그 층만 모았다가 쓰고 버립니다. 2.13에는 <Term>reduce-scatter</Term>(합한 기울기를 조각으로 나눠 돌려주는 통신)를 별도 통신 그룹으로 돌려 all-gather와 겹치게 하는 선택 기능이 들어왔습니다. 2.11에는 collective 통신(<Term>all-reduce</Term>처럼 GPU 여러 장이 함께 하는 통신)을 지나서도 <Term>역전파</Term>가 되는 기능이 들어왔습니다.

<Term>Monarch</Term>는 다른 문제를 풉니다. 기존 방식은 같은 스크립트를 기계마다 하나씩 띄우고 각자 자기 시야로 판단하게 합니다. RL 후처리 학습처럼 생성, 보상 계산, 학습이 얽힌 작업은 이 방식으로 짜기 어렵습니다. Monarch는 스크립트 하나가 전체 GPU를 mesh(GPU와 프로세스를 배열처럼 묶은 것)로 다루게 합니다. 2025년 10월에 공개되었고 같은 블로그가 이 위에 RL 후처리 라이브러리 torchforge를 얹었다고 소개합니다.

## 정리

1. 줄어드는 것은 계산이 아니라 메모리 이동
   - 묶기, block 건너뛰기, logits 조각내기 모두 결과를 바꾸려는 것이 아님
   - 연산 순서가 달라져 bit 단위로는 다를 수 있음(FlexAttention 블로그도 FlashAttention과 bitwise로 같지는 않다고 밝힘). 차이가 문제되면 내 평가 세트로 확인
2. 새 기능 대부분은 아직 불안정한 API
   - 2.11과 2.13의 항목은 릴리스 노트에서 "API Unstable"로 표시됨. FlashAttention-4 backend도 안정화 중 호환성이 깨질 수 있음
   - 운영 코드에 넣기 전에 버전 고정
3. 하드웨어와 입력 모양에 조건이 붙음
   - FlashAttention-4 backend는 Hopper와 Blackwell에서만 쓰임. `score_mod` 안의 파이썬 숫자 값이 바뀌면 초 단위로 재컴파일됨(원래의 Triton backend는 캡처한 텐서 값이 바뀌어도 재컴파일 불필요)
   - torch.compile이 지원하지 않는 코드가 나오면 graph break로 묶기가 끊어짐

## 퀴즈

<Quiz items={[
  {ask: 'x * w + b 뒤에 sigmoid를 붙인 세 연산을 torch.compile로 kernel 하나에 묶었습니다. 무엇이 줄어드나요?', opts: ['곱셈과 덧셈의 횟수', '중간 결과를 메모리에 쓰고 다시 읽는 횟수와 kernel 실행 횟수', '가중치의 비트 수'], ans: 1, why: '계산은 그대로 하고, 중간 결과 둘이 메모리에 가지 않고 GPU 안에 머뭅니다. 위 예에서 메모리 접근이 8번에서 4번, kernel이 3개에서 1개로 줄었습니다. 가중치의 비트를 줄이는 것은 float8 같은 저정밀입니다.'},
  {ask: '같은 sliding window 가림을 score_mod로 쓰는 것과 mask_mod로 쓰는 것을 비교하면 어떻게 되나요?', opts: ['결과가 서로 다르다', '결과는 같지만 mask_mod는 전부 가려진 block을 통째로 건너뛸 수 있다', 'mask_mod는 backward를 만들지 못한다'], ans: 1, why: 'score_mod도 점수를 -inf로 만들어 가릴 수 있어서 결과는 같습니다. 하지만 어느 block이 통째로 비는지 알 수 있는 것은 mask_mod와 BlockMask입니다. 위 예에서 9개 block 중 4개를 건너뛰는 이득은 mask_mod에서 나옵니다. backward는 둘 다 자동으로 만들어집니다.'},
]} />

<details>
<summary>더 깊이: 릴리스 정리, 손실 조각내기의 원리, 확인하지 못한 것</summary>

공식 릴리스 블로그에서 읽은 내용입니다.

| 릴리스 | 시기 | 이 문서와 관련된 항목 |
| --- | --- | --- |
| 2.11 | 2026년 3월 | FlexAttention의 FlashAttention-4 backend(Hopper, Blackwell), differentiable collectives |
| 2.13 | 2026년 7월 | `nn.LinearCrossEntropyLoss`, FSDP2의 별도 reduce-scatter 그룹, torchcomms, FlexAttention의 CUDA deterministic backward와 Apple Silicon 지원, Inductor의 CuTeDSL backend |

- 2.11 블로그에 따르면 2026년 릴리스 주기는 분기에서 두 달에 한 번으로 빨라졌습니다. 2.13 뒤에도 릴리스가 이어지고 있어서 위 표는 시점이 지난 정보일 수 있습니다.
- 손실을 조각내서 구하는 이유는 softmax의 분모가 vocabulary 전체의 합이기 때문입니다. 조각마다 합을 이어 가며 누적하면 전체 logits 없이도 같은 값을 얻을 수 있는 것으로 알려져 있습니다. 이 구현 방식은 릴리스 블로그에 적혀 있지 않아 일반 원리로만 적었습니다.
- torch.compile의 두 구성은 파이썬 코드에서 연산을 잡는 TorchDynamo와 kernel을 만드는 TorchInductor입니다. FlexAttention도 이 둘 위에서 만들어집니다.
- Helion이 어떤 재단 소속인지는 출처마다 표현이 다릅니다. 프로젝트 페이지는 Linux Foundation 기여로, 일부 PyTorch 블로그 검색 결과는 PyTorch Foundation 편입으로 적었습니다. 이 문서는 프로젝트 페이지의 표현만 옮겼습니다.
- 이 문서의 메모리 숫자(4MB, 2.1GB 등)는 계산을 따라가기 위해 고른 값이고 측정값이 아닙니다.
- 먼저 읽으면 좋은 페이지는 [KV cache](./kv-cache.md)와 [병렬화](./parallel.md)입니다.

</details>
