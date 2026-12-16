---
title: 워크로드 심화 (workloads)
sidebar_position: 0
---

[쿠버네티스 기초](../kubernetes/)에서 Deployment로 앱 하나를 띄웠다면, 이 묶음은 그 밖의 실행 방식과 자원·배치·배포를 정교하게 다루는 법입니다. CKAD 시험 범위의 대부분이 여기에 있습니다. 예제는 계속 데이터 수신 API `ingest-api`와 색인 API `agent-api`이고 밤마다 도는 재색인 작업이나 벡터 DB처럼 같은 시스템에 붙는 워크로드를 더합니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 한 번 돌고 끝나는 작업, 밤마다 도는 작업을 띄워야 한다 | [Job과 CronJob](./jobs.md) |
| 노드마다 하나씩 떠야 하는 에이전트, 이름과 디스크가 고정되어야 하는 DB가 있다 | [DaemonSet과 StatefulSet](./daemonset-statefulset.md) |
| 앱 옆에 기다림·프록시·로그 수집 컨테이너를 붙이고 싶다 | [멀티 컨테이너 파드](./multi-container.md) |
| 파드가 OOMKilled로 죽거나 CPU가 throttling된다 | [리소스 요청과 제한](./resources.md) |
| 요청이 몰릴 때 파드 수를 자동으로 늘리고 싶다 | [오토스케일링](./autoscaling.md) |
| 특정 노드에만, 혹은 노드에 고르게 파드를 두고 싶다 | [스케줄링](./scheduling.md) |
| 새 버전을 일부 트래픽에만 먼저 보내고 싶다 | [배포 전략](./deployment-strategies.md) |
| 매니페스트의 apiVersion이 제거됐다는 오류가 난다, CRD가 무엇인지 모르겠다 | [API 버전과 CRD](./api-and-crd.md) |

## 읽는 순서

1. [Job과 CronJob](./jobs.md)
2. [DaemonSet과 StatefulSet](./daemonset-statefulset.md)
3. [멀티 컨테이너 파드](./multi-container.md)
4. [리소스 요청과 제한](./resources.md)
5. [오토스케일링](./autoscaling.md)
6. [스케줄링](./scheduling.md)
7. [배포 전략](./deployment-strategies.md)
8. [API 버전과 CRD](./api-and-crd.md)

4번(리소스)은 5번(오토스케일링)과 6번(스케줄링)의 바탕이니 먼저 읽습니다. 시험을 준비한다면 [kubectl 실전](../certification/kubectl-fluency.md)을 함께 봅니다.
