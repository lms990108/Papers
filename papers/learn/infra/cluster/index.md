---
title: 클러스터 운영 (cluster operations)
sidebar_position: 0
---

앱을 띄우는 쪽이 아니라 클러스터 자체를 세우고 지키는 쪽의 지식입니다. 컨트롤 플레인이 어떻게 움직이는지, 클러스터를 어떻게 설치·업그레이드·백업하는지, 누가 무엇을 할 수 있게 할지, 패킷과 디스크가 어떤 길로 붙는지를 다룹니다. CKA 시험 범위의 대부분이 여기에 있습니다. 매니지드 쿠버네티스(EKS·GKE·AKS)를 쓰더라도 장애가 나면 결국 이 층을 들여다보게 됩니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| `kubectl apply` 뒤에 어떤 컴포넌트가 무슨 일을 하는지 모르겠다 | [컨트롤 플레인 구조](./architecture.md) |
| 클러스터를 직접 세우거나 버전을 올려야 한다 | [kubeadm 설치와 업그레이드](./kubeadm.md) |
| 클러스터 상태 전체를 백업하고 되살려야 한다 | [etcd 백업과 복구](./etcd-backup.md) |
| 배포 계정에 필요한 권한만 주고 싶다, `forbidden` 오류가 난다 | [인증과 RBAC](./rbac.md) |
| 컨테이너를 root가 아닌 사용자로, 최소 권한으로 돌리고 싶다 | [파드 보안](./pod-security.md) |
| 파드끼리 통신이 안 된다, Service IP가 어떻게 파드로 가는지 모르겠다 | [클러스터 네트워킹](./cluster-networking.md) |
| 특정 파드만 다른 파드에 접근하게 막고 싶다 | [NetworkPolicy](./network-policy.md) |
| 클러스터 밖에서 도메인으로 들어오게 하고 싶다 | [Ingress와 Gateway API](./ingress-gateway.md) |
| 볼륨을 늘리거나 스냅샷을 떠야 한다, PVC가 Pending이다 | [스토리지 심화](./storage-deep.md) |
| 노드가 NotReady다, kubectl 자체가 응답하지 않는다 | [클러스터 장애 확인](./cluster-troubleshooting.md) |

## 읽는 순서

1. [컨트롤 플레인 구조](./architecture.md)
2. [kubeadm 설치와 업그레이드](./kubeadm.md)
3. [etcd 백업과 복구](./etcd-backup.md)
4. [인증과 RBAC](./rbac.md)
5. [파드 보안](./pod-security.md)
6. [클러스터 네트워킹](./cluster-networking.md)
7. [NetworkPolicy](./network-policy.md)
8. [Ingress와 Gateway API](./ingress-gateway.md)
9. [스토리지 심화](./storage-deep.md)
10. [클러스터 장애 확인](./cluster-troubleshooting.md)

1번이 나머지 전부의 바탕입니다. 10번은 앞의 내용을 장애 장면으로 다시 묶은 페이지라 마지막에 읽습니다.
