---
title: 확률적 경사하강법 (SGD)
sidebar_position: 12
sidebar_custom_props:
  short: SGD
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import SgdPaths from '@site/src/components/viz/dl/d2/SgdPaths';
import SgdProblemSituation from '@site/src/components/viz/dl/d2/SgdProblemSituation';
import SgdStepCompare from '@site/src/components/viz/dl/d2/SgdStepCompare';
import SgdStepsBoard from '@site/src/components/viz/dl/d2/SgdStepsBoard';
import Term from '@site/src/components/Term';

확률적 경사하강법(SGD)은 <Term>학습 데이터</Term> 전체의 평균 <Term>기울기</Term>를 기다리지 않고, <Term>표본</Term> 하나나 <Term>mini-batch</Term>(표본 몇 개를 묶은 것)의 기울기로 <Term>파라미터</Term>를 바로 고치는 방법입니다. 표본은 입력과 정답이 한 쌍으로 묶인 학습 데이터 한 건입니다. 파라미터를 한 번 고치는 일은 갱신이라고 부릅니다.

<Term>fine-tuning</Term> 설정의 <Term>batch size</Term>, <Term k="epoch">epochs</Term>가 이 방법의 설정값입니다. epoch는 학습 데이터를 한 번씩 다 쓰는 일이고, epochs와 batch size가 정하는 것은 갱신 횟수입니다. 요즘 <Term>LLM</Term> 학습의 <Term>optimizer</Term>(파라미터를 고치는 규칙)는 대부분 Adam 계열이지만, mini-batch마다 갱신한다는 점은 같습니다.

## 한계

[경사하강법](./gradient-descent.md)은 갱신마다 기울기를 구합니다. 그런데 학습의 <Term>오차</Term>는 표본 전체의 평균이라서, 갱신 한 번을 하려면 표본을 전부 훑어야 합니다. 표본이 100만 개이면 파라미터를 한 번 고치는 데 <Term>순방향</Term>과 [역전파](./backpropagation.md)를 100만 번씩 해야 합니다. 갱신이 1,000번 필요하면 10억 번입니다(예).

학습 데이터에는 비슷한 표본도 많습니다. 정답이 거의 같은 표본 열 개의 기울기를 모두 구해 평균을 내도, 그중 하나만 봤을 때와 가리키는 쪽이 거의 같습니다. 갱신 하나를 위해 전부 읽는 것은 낭비입니다.

아래 그림의 위쪽은 정답이 거의 같은 표본 열 개의 기울기를 수직선에 찍은 것입니다. 기울기는 \(w\)를 조금 올릴 때 그 표본의 오차가 변하는 비율입니다. 아래쪽은 표본이 100만 개일 때입니다. 전부 읽고 갱신하는 방식(<Term>full batch</Term>라고 부릅니다)과 8개만 읽고 갱신하는 방식을 같은 계산 10억 번으로 견줍니다.

<SgdProblemSituation />

SGD는 일부만 읽고 바로 갱신합니다(그림 아래쪽의 둘째 줄). 표본 하나의 기울기는 전체 평균과 다릅니다. 하지만 표본을 치우침 없이 뽑으면 기울기들의 평균이 전체 평균과 같아서 갱신 하나는 거칠어도 길게 보면 같은 쪽으로 갑니다. 같은 계산량으로 갱신을 훨씬 많이 하는 셈입니다.

## 계산

SGD는 평균 기울기를 기다리지 않고 표본 하나씩 보며 고칩니다. 표본이 네 개이고 정답이 3, 3, 1, 3이라고 합시다. 파라미터는 \(w\) 하나, 표본 \(p\)의 오차 \(E^p\)는 \((w - t_p)^2\)입니다. \(w = 0\), <Term>learning rate</Term> \(\epsilon = 0.1\)에서 시작합니다. 표본 하나의 기울기는 \(2(w - t_p)\)이고, 갱신은 이 기울기를 빼는 것입니다.

\[
w \leftarrow w - \epsilon\, \frac{\partial E^{p}}{\partial w}
\]

아래 그림은 이 표본 네 개를 하나씩 읽을 때마다 \(w\)가 움직이는 모습입니다. 주황이 SGD입니다. 파랑은 같은 네 표본의 기울기를 모아 평균을 낸 뒤 한 번만 갱신하는 방식입니다. 초록 점선은 네 표본 전체의 오차를 가장 작게 하는 \(w\)입니다.

<SgdStepCompare />

그림의 두 선을 칠판에서 한 줄씩 계산합니다.

<SgdStepsBoard />

세 번째 갱신에서는 정답이 1인 표본이 \(w\)를 왼쪽으로 밀어 값이 줄었고, 그림에서 주황 선이 표본 2와 표본 3 사이에 살짝 내려간 자리입니다. 기울기 계산은 둘 다 네 번이고 갱신을 네 번에 나누었느냐 한 번에 모았느냐가 다릅니다. 한 epoch 뒤에는 같은 계산량으로 SGD가 batch 방식보다 목표에 훨씬 가까워졌습니다.

## SGD 경로가 흔들리는 모습

이 흔들림을 눈으로 확인해 보겠습니다. 아래 그림은 [경사하강법](./gradient-descent.md)에서 본 곡면 \(E(w_1, w_2) = (w_1 - 3)^2 + 10(w_2 - 1)^2\)을 위에서 내려다본 지도입니다. 학습 표본은 1,000개이고 표본마다 오차의 바닥이 조금씩 다릅니다. 그래서 표본 몇 개의 기울기는 전체 평균과 다른 쪽을 가리킵니다. 1,000개 전체의 평균 기울기는 위 곡면의 기울기와 정확히 같습니다.

파랑 길은 표본 1,000개를 모두 읽고 평균 기울기로 가는 full batch 방식이고, 주황 길은 batch size로 고른 개수만 읽고 가는 SGD입니다. 둘 다 (0, 0)에서 출발해 60번째 갱신까지 그렸습니다. 그림은 한 갱신씩 자동으로 넘어가고, batch size 버튼으로 값을 바꾸거나 일시정지와 이전·다음 갱신으로 천천히 볼 수 있습니다. batch size 버튼으로 값을 바꾸거나 일시정지와 이전·다음 갱신으로 천천히 볼 수 있습니다.

<SgdPaths />

먼저 지도에서 파랑 길은 매끈하게 정답으로 가고 주황 길은 같은 쪽으로 가되 흔들립니다. 갱신마다 나타나는 두 화살표에 그 이유가 있습니다. 초록 화살표는 전체 평균이 가리키는 내리막 방향이고 주황 화살표는 이번 batch가 실제로 간 방향인데, 둘이 조금씩 어긋납니다. 아래 그래프에서는 파랑 선이 갱신마다 내려가는데 주황 선은 위아래로 흔들립니다. 빨강 점이 E가 오른 갱신입니다. batch size 8에서는 60번 중 20번에서 E가 올랐지만, E는 시작점 (0, 0)의 19에서 60번째 0.403까지 내려왔습니다. batch size를 1, 8, 32로 바꿔 보면 batch가 클수록 기울기가 전체 평균에 가까워서 E가 오르는 갱신이 줄고 덜 흔들립니다.

full batch는 한 갱신에 표본 1,000개를 모두 읽으므로, batch size 8인 SGD보다 갱신 한 번의 계산이 125배입니다. 그림은 갱신 횟수를 같게 맞춰 그렸습니다. 같은 계산량이라면 SGD가 갱신을 훨씬 많이 할 수 있습니다. 또 표본 1,000개에 batch size 8이면 한 epoch가 125번 갱신이라서, 그림의 60번은 한 epoch도 채우지 못한 길입니다(0.48 epoch).

learning rate를 고정하면 최솟값 근처에서도 표본마다 기울기가 달라 흔들림이 남습니다. 그래서 학습이 진행될수록 learning rate를 점점 낮추는 스케줄을 씁니다. epoch를 늘리는 데도 한계가 있습니다. 모델이 학습 데이터를 외우기 시작하면, 학습에 쓰지 않고 떼어 둔 검증 데이터의 오차(<Term>검증 loss</Term>)는 내려가다 다시 오르므로 epochs는 검증 loss를 보고 정합니다. → [용량과 정칙화](./capacity.md)

## 정리

1. 갱신 횟수는 (데이터 수 ÷ batch size) × epochs
   - 1,000개, batch size 8, epochs 3이면 375번. batch size를 32로 키우면 약 4분의 1
   - batch size가 크면 갱신은 적고 기울기는 평균에 가까워 덜 흔들림
2. batch는 뜻이 둘
   - 설정 화면의 batch size는 갱신 한 번에 쓰는 표본 수(mini-batch 크기)
   - 1이면 표본 하나씩 보는 SGD, 데이터 수와 같으면 batch 방식이고 실제 학습은 그 사이 값
3. loss가 갱신마다 줄지 않는 것이 정상
   - 한 표본에는 좋아도 다른 표본에는 나빠질 수 있어 곡선이 위아래로 흔들리며 내려감
   - 표본을 치우침 없이 뽑으면 기울기 평균이 전체 평균 기울기와 같아 길게 보면 내려감
   - learning rate를 고정하면 최솟값 근처에서도 흔들리므로 점점 낮추는 스케줄을 씀
4. epochs를 늘려도 계속 좋아지지 않음
   - 학습 loss는 내려가지만 데이터를 외우기 시작하면 검증 loss는 다시 오름
   - epochs는 검증 loss를 보고 정함. → [용량과 정칙화](./capacity.md)

## 학습 코드에서는

한 바퀴의 내용은 [역전파](./backpropagation.md)의 학습 코드와 같습니다. 바깥에 epoch 반복과 mini-batch 구성이 붙습니다.

```python
loader = DataLoader(dataset, batch_size=8, shuffle=True)
for epoch in range(3):
    for x, t in loader:    # mini-batch 8개씩. 1,000개면 epoch당 125번 갱신
        ...                # 순방향, loss.backward(), optimizer.step()
```

`shuffle=True`는 epoch마다 데이터 순서를 섞어, mini-batch가 치우치지 않게 합니다.

## 퀴즈

<Quiz items={[
  {
    ask: 'SGD로 학습하는데 loss 곡선이 계속 위아래로 흔들립니다. 학습이 잘못되고 있는 걸까요?',
    opts: ['그렇다. 매 갱신마다 loss가 줄어야 한다', '아니다. 표본마다 기울기가 달라 흔들리는 것이 정상이다', '그렇다. batch size를 1로 줄여야 한다'],
    ans: 1,
    why: '표본이나 mini-batch 하나의 기울기는 전체 평균과 달라서, 갱신 하나가 다른 표본의 오차를 올릴 수 있습니다. 평균적으로 내려가고 있는지가 기준입니다. 위 칠판의 세 번째 갱신에서 w가 1.08에서 1.064로 줄어든 것이 그 예입니다.',
  },
  {
    ask: '같은 데이터와 같은 epochs로 batch size를 8에서 32로 키웠습니다. 갱신 횟수는 어떻게 될까요?',
    opts: ['4배로 는다', '약 4분의 1로 준다', '같다'],
    ans: 1,
    why: '한 epoch는 데이터를 한 번씩 다 쓰는 것이고, 갱신 한 번에 쓰는 표본이 4배가 됩니다. 기울기 계산량은 같지만 갱신은 4분의 1입니다.',
  },
]} />

## 영상으로 보기

- [(Deep Learning 101) 확률적 경사하강법을 소개합니다](https://www.youtube.com/watch?v=mccscAH2kkk): 신박Ai, 약 11분
- [(딥러닝) 6-2강. 확률적 경사 하강법 (SGD: Stochastic Gradient Descent)](https://www.youtube.com/watch?v=gHcu0NKyli4): 혁펜하임, 약 10분

<details>
<summary>더 깊이: 중복 표본, 넓은 최솟값, 축별 보폭</summary>

- 학습 데이터에 비슷한 표본이 많으면 SGD가 batch 방식보다 빠릅니다. 위 표본 네 개를 두 번 복사해 여덟 개로 만들면 평균 기울기는 그대로 -5입니다. batch 방식은 계산이 두 배인데 갱신은 한 번이라 \(w = 0.5\)이고, SGD는 갱신 여덟 번에 한 epoch 뒤 \(w = 2.046\)입니다.
- 흔들림은 손해만은 아닙니다. 좁은 최솟값은 파라미터가 조금만 벗어나도 오차가 급히 오릅니다. 갱신마다 방향이 흔들리면 좁은 곳에 머물기 어렵고 넓은 쪽에 남는 일이 많습니다. 넓은 최솟값은 새 입력에서 덜 무너지는 경우가 많다는 관찰이 있습니다.
- 모든 파라미터에 같은 learning rate를 쓰면, 오차가 급한 축에서는 지나치고 평평한 축에서는 느립니다. 축마다 보폭을 따로 정하는 갱신이 있습니다. Adam은 2차 미분을 쓰지 않고 최근 기울기 크기의 통계로 축마다 보폭을 조절합니다.
- SGD라는 이름은 표본 하나씩 쓰는 방법만이 아니라 mini-batch로 고치는 방법도 가리킵니다. 라이브러리마다 쓰임이 다르므로 한 번에 몇 개를 쓰는지는 따로 확인해야 합니다.
- 평균 기울기로 고치는 방식은 [경사하강법](./gradient-descent.md)이고 표본의 기울기를 만드는 방법은 [역전파](./backpropagation.md)입니다.

</details>
