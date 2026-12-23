---
title: Kubernetes
sidebar_position: 0
---

쿠버네티스를 쓰면서 자주 찾는 명령어, YAML, 상황별 순서를 모았습니다.

| 하려는 일 | 볼 페이지 |
| --- | --- |
| 파드 상태를 보고 배포하고 되돌린다 | [kubectl 명령어](./kubectl.md) |
| `ImagePullBackOff`, `CrashLoopBackOff` 같은 상태만 보고 원인을 찾는다 | [파드 상태로 원인 찾기](./pod-status.md) |
| Deployment, Service, PVC 같은 YAML을 복사해서 쓴다 | [매니페스트](./manifest.md) |
| 이미지를 클러스터에 올리거나 이미지를 못 찾는 원인을 찾는다 | [이미지 배포 시나리오](./image-scenarios.md) |
| 노드에 접속해 컨테이너와 이미지를 직접 다룬다 | [containerd](./containerd.md) |

개념부터 보려면 [쿠버네티스 기초](../../kubernetes/)를 먼저 읽습니다.
