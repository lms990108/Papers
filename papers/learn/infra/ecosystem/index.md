---
title: 생태계 (ecosystem)
sidebar_position: 0
---

쿠버네티스는 컨테이너를 띄우고 이어 주는 데서 멈춥니다. 환경별 매니페스트 관리, git 기준 배포, 지표와 로그, 서비스 사이 트래픽 제어, 인증서, 비밀값, 백업은 그 위에 올리는 도구가 맡습니다. 이 묶음은 실무에서 가장 많이 쓰는 CNCF 프로젝트와 클라우드 서비스를 다룹니다. 자격증 범위는 대부분 아니고 도구를 고르고 운영하는 실무 관점으로 썼습니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 개발·스테이징·운영 매니페스트를 복사해 두고 따로 고치다가 어긋난다 | [Helm](./helm.md), [Kustomize](./kustomize.md) |
| 클러스터에 실제로 떠 있는 것이 git과 다르다, 누가 언제 바꿨는지 모른다 | [Argo CD와 GitOps](./argocd.md) |
| 새 버전을 10%에만 보내고 오류율이 오르면 자동으로 되돌리고 싶다 | [Argo Rollouts](./argo-rollouts.md) |
| 서비스 사이 재시도·타임아웃·mTLS를 앱 코드 밖에서 다루고 싶다 | [Istio와 서비스 메시](./istio.md) |
| 응답 시간과 오류율을 지표로 보고 알림을 받고 싶다 | [Prometheus와 Grafana](./prometheus.md) |
| 지워진 파드의 로그를 보고 싶다, 로그 보관 비용이 크다 | [로그 수집](./logging.md) |
| 요청 하나가 여러 서비스를 거치며 어디서 느려졌는지 모르겠다 | [OpenTelemetry와 분산 추적](./opentelemetry.md) |
| TLS 인증서 만료를 놓친다 | [cert-manager](./cert-manager.md) |
| 비밀번호를 git에 두지 않고 GitOps를 하고 싶다 | [비밀값 관리](./secrets-management.md) |
| "latest tag 금지" 같은 규칙을 리뷰 대신 클러스터가 막게 하고 싶다 | [정책 엔진](./policy.md) |
| namespace를 실수로 지웠다 | [Velero 백업](./velero.md) |
| 큐가 쌓이면 파드를, 파드가 Pending이면 노드를 늘리고 싶다 | [KEDA와 Karpenter](./keda-karpenter.md) |
| EKS·GKE·AKS 중 무엇을 고를지, 직접 구축과 무엇이 다른지 모르겠다 | [매니지드 쿠버네티스](./managed-kubernetes.md) |

## 읽는 순서

1. 배포: [Helm](./helm.md) → [Kustomize](./kustomize.md) → [Argo CD](./argocd.md) → [Argo Rollouts](./argo-rollouts.md)
2. 관측: [Prometheus와 Grafana](./prometheus.md) → [로그 수집](./logging.md) → [OpenTelemetry](./opentelemetry.md)
3. 트래픽과 보안: [Istio](./istio.md) → [cert-manager](./cert-manager.md) → [비밀값 관리](./secrets-management.md) → [정책 엔진](./policy.md)
4. 운영: [Velero 백업](./velero.md) → [KEDA와 Karpenter](./keda-karpenter.md) → [매니지드 쿠버네티스](./managed-kubernetes.md)

묶음끼리는 순서가 자유롭습니다. Argo Rollouts는 Prometheus 지표를 쓰니 관측 묶음을 먼저 읽어도 됩니다.
