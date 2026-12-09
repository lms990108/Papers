---
title: 평가
sidebar_position: 0
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

<Term>에이전트</Term>와 <Term>RAG</Term>를 만든 뒤에는 "잘 되는지"를 숫자로 확인해야 합니다. <Term>prompt</Term>를 바꾸거나 모델을 갈아 끼울 때마다 나빠진 곳이 없는지 같은 기준으로 다시 재야 하기 때문입니다. 이 섹션은 평가 기법을 대상별로 나눠 모았습니다. 지표마다 재는 것이 달라서, 하나의 점수로 뭉뚱그리면 무엇이 문제인지 보이지 않습니다.

## 무엇을 재나

| 재려는 것 | 쓰는 기법 | 페이지 |
| --- | --- | --- |
| 테스트로 맞는지 가려지는 생성 결과(코드), 여러 번 뽑은 점수 읽기 | <Term>pass@k</Term>, <Term>benchmark contamination</Term>(시험 문제가 학습 데이터에 섞인 문제) | [생성 평가](./generation-evaluation.md) |
| 검색이 정답 문서를 가져왔는가 | <Term>recall@k</Term>, <Term>precision@k</Term>, <Term>MRR</Term>, <Term>nDCG</Term>(정답이 앞에 놓일수록 높게 침) | [검색 지표](./retrieval-metrics.md) |
| RAG에서 틀린 곳이 검색인지 생성인지 | <Term>RAGAS</Term>(<Term>faithfulness</Term>: 답이 근거에 기댔는가, <Term>context recall</Term>: 필요한 근거를 가져왔는가) | [RAG 평가](./rag-evaluation.md) |
| 정답이 없거나 글로 된 답의 품질 | <Term>LLM 심판</Term>, <Term>rubric</Term>(채점 기준), 사람 라벨과의 일치도 | [LLM 심판](./llm-judge.md) |
| 여러 단계를 거치는 에이전트의 실행 | <Term>trace</Term>(단계별 실행 기록), <Term>trajectory</Term>(거친 단계의 순서), <Term>pass^k</Term>(k번 모두 성공할 확률) | [에이전트 평가](./agent-evaluation.md) |
| 모델 리더보드의 점수 | <Term>벤치마크</Term> 읽는 법, 내 <Term>eval 세트</Term>, 표본 크기 | [벤치마크](./benchmarks.md) |

## 읽는 순서

처음이라면 [벤치마크 읽기와 내 eval 세트](./benchmarks.md)에서 시작해 점수를 믿어도 되는 조건을 먼저 봅니다. RAG를 만든다면 [검색 지표](./retrieval-metrics.md), [RAG 평가](./rag-evaluation.md), [LLM 심판](./llm-judge.md) 순서가 이어집니다. 에이전트를 만든다면 [에이전트 평가](./agent-evaluation.md)와 [LLM 심판](./llm-judge.md)을 먼저 읽습니다. 코드를 생성하는 일처럼 테스트로 정답이 가려진다면 [생성 평가](./generation-evaluation.md)만으로 시작할 수 있습니다.
