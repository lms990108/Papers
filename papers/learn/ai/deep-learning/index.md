---
title: 딥러닝
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

<Term>LLM</Term>과 <Term>임베딩</Term> 모델이 어떻게 만들어지는지를 다루는 섹션입니다. 모델을 호출하는 <Term>에이전트</Term> 개발자가 다루게 되는 모델 크기와 학습 설정(<Term>learning rate</Term>, <Term k="epoch">epochs</Term>)을 설명합니다. 앞쪽은 <Term>신경망</Term>의 기본 부품과 학습 절차, <Term>과적합</Term>입니다. 가운데는 이미지를 다루는 <Term k="CNN">합성곱 신경망</Term>과 <Term k="ViT">비전 트랜스포머</Term>이고, 뒤쪽은 <Term>멀티모달</Term>과 이미지 생성(<Term>diffusion</Term>)입니다. 서빙과 병렬화는 [추론·서빙](../inference/index.md) 섹션에 있습니다.

- [신경망 (neural network)](./neural-network.md)
- [층 (layer)](./layer.md)
- [신경망의 구조 (architecture)](./structure.md)
- [경사하강법 (gradient descent)](./gradient-descent.md)
- [확률적 경사하강법 (SGD)](./sgd.md)
- [역전파 (backpropagation)](./backpropagation.md)
- [기울기 소실 (vanishing gradient)](./gradient-vanishing.md)
- [용량과 정칙화 (capacity, regularization)](./capacity.md)
- [합성곱 신경망 (convolutional neural network, CNN)](./cnn.md)
- [가중치 공유 (weight sharing)](./weight-sharing.md)
- [서브샘플링 (subsampling)](./subsampling.md)
- [르넷-5 (LeNet-5)](./lenet-5.md)
- [비전 트랜스포머 (Vision Transformer, ViT)](./vision-transformer.md)
- [멀티모달 (multimodal)](./multimodal.md)
- [VLM (vision-language model)](./vlm.md)
- [디퓨전과 플로 (diffusion, flow)](./generation.md)
