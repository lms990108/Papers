---
title: 쿠버네티스 기초 (Kubernetes basics)
sidebar_position: 0
---

쿠버네티스는 컨테이너를 여러 서버에 띄우고, 죽으면 다시 띄우고, 서로 찾아 부를 수 있게 해 주는 시스템입니다. 쿠버네티스를 처음 보는 사람도 따라올 수 있게 노드와 파드가 무엇인지부터 시작해, 앱을 배포하고 고장을 찾는 데까지 이어집니다.

직접 띄워 보는 6번을 빼고는 모든 페이지가 같은 예제를 따라갑니다. 외부 시스템이 문서를 보내면 받아서 덤프 파일로 쓰고 색인 서버(`agent-api`)를 부르는 데이터 수신 API `ingest-api`를 namespace `rag`에 띄웁니다. 매니페스트는 ConfigMap, Deployment, Service와 공유 볼륨(PVC) 하나로 이루어져 있고 페이지마다 그중 한 부분을 떼어 봅니다.

## 어떤 문제가 생겼나

| 상황 | 먼저 볼 페이지 |
| --- | --- |
| 노드, 파드, 컨테이너가 서로 무슨 관계인지 모르겠다 | [클러스터와 노드](./node.md) |
| `kubectl get pods`에 나온 상태가 무슨 뜻인지 모르겠다 | [파드](./pod.md) |
| 매니페스트의 어디를 고쳐야 하는지, 오류가 왜 나는지 모르겠다 | [매니페스트 읽는 법](./read-manifest.md) |
| 회사 클러스터를 건드리지 않고 연습해 보고 싶다 | [처음부터 띄워 보기](./first-deploy.md) |
| 같은 tag로 이미지를 다시 올렸는데 서버가 옛 코드를 돌린다 | [컨테이너와 이미지](./container-image.md) |
| `kubectl apply`를 하면 무엇이 어떻게 바뀌는지 모르겠다 | [쿠버네티스 개요](./kubernetes-basics.md) |
| 이미지를 바꿔 배포했는데 옛 파드가 언제 내려가는지, 되돌리는 법을 모르겠다 | [파드와 디플로이먼트](./pod-deployment.md) |
| 다른 서비스를 어떤 주소로 불러야 하는지, 서버 밖에서 API를 어떻게 확인하는지 모르겠다 | [서비스와 네트워킹](./service.md) |
| 설정값을 바꿨는데 앱에 반영되지 않는다, 비밀번호를 어디에 둬야 할지 모르겠다 | [설정과 비밀값](./configmap-secret.md) |
| 다른 파드가 쓴 파일을 못 찾는다, 볼륨에 쓰기 권한이 없다 | [볼륨과 PVC](./volume-pvc.md) |
| 오래 걸리는 요청 중에 컨테이너가 재시작된다 | [상태 검사](./probes.md) |
| 파드가 `Pending`, `CrashLoopBackOff`, `ImagePullBackOff`에서 멈춰 있다 | [장애 확인](./troubleshooting.md) |

## 읽는 순서

1. [컨테이너와 이미지](./container-image.md): 이미지, 레지스트리, tag, 멀티 아키텍처 manifest
2. [쿠버네티스 개요](./kubernetes-basics.md): 클러스터, 원하는 상태를 맞추는 조정 루프, 매니페스트의 공통 모양
3. [클러스터와 노드](./node.md): 서버와 파드의 관계, 파드가 갈 노드를 고르는 기준, 노드가 죽었을 때
4. [파드](./pod.md): 컨테이너를 감싼 상자, 상태 읽기, 컨테이너가 죽을 때와 파드가 사라질 때
5. [매니페스트 읽는 법](./read-manifest.md): YAML 규칙, Deployment 한 장 읽기, 오류 메시지
6. [처음부터 띄워 보기](./first-deploy.md): 내 PC에 클러스터를 만들어 띄우고, 죽이고, 되돌리기
7. [파드와 디플로이먼트](./pod-deployment.md): 파드가 일회용인 이유, 롤링 업데이트와 되돌리기
8. [서비스와 네트워킹](./service.md): 고정 이름, 클러스터 DNS, port와 targetPort, port-forward
9. [설정과 비밀값](./configmap-secret.md): ConfigMap, Secret, 바꾼 값이 반영되는 시점
10. [볼륨과 PVC](./volume-pvc.md): 파드가 다시 떠도 남는 저장소, 공유 볼륨과 권한
11. [상태 검사](./probes.md): readiness, liveness, startup probe의 역할 분담
12. [장애 확인](./troubleshooting.md): 상태별로 먼저 볼 명령과 흔한 원인

컨테이너를 써 본 적이 없으면 [도커](../docker/index.md)를 먼저 읽습니다. 쿠버네티스가 처음이면 1번부터 6번까지 순서대로 읽습니다. 이미 배포해 본 적이 있으면 막히는 곳을 위 표에서 찾아 읽어도 됩니다.
