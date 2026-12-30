---
title: 도커에서 쿠버네티스로 (Docker to Kubernetes)
sidebar_position: 9
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerToK8sServerDown from '@site/src/components/viz/infra/docker/DockerToK8sServerDown';

쿠버네티스는 서버 여러 대를 하나처럼 묶고 그 위에 컨테이너를 띄워 관리하는 시스템입니다. 서버 한 대라면 [Docker Compose](./docker-compose.md)로 충분한 경우가 많습니다. 이 글은 어디서부터 부족해지는지, 이미 아는 compose 항목이 쿠버네티스에서 무엇이 되는지를 정리합니다.

이런 상황에서 쓰입니다.

- **옮길지 정할 때**: 서버를 늘려야 하는지, 지금 구성으로 버틸 수 있는지 판단합니다.
- **쿠버네티스를 처음 배울 때**: 낯선 이름을 compose의 익숙한 항목에 이어 붙입니다.
- **기존 compose를 옮길 때**: 그대로 옮겨지는 것과 다시 설계할 것을 가립니다.

## 한계

`summary-api`를 서버 한 대에서 compose로 운영합니다. 새벽 3시에 그 서버의 전원이 나갑니다. [재시작 정책](./container-run.md)은 도커가 살아 있어야 움직이므로 아침에 누가 서버를 살릴 때까지 서비스는 멈춥니다. 같은 compose 파일로 다른 서버에 띄우려면 사람이 옮겨야 하고, DB 데이터는 꺼진 서버의 [볼륨](./docker-volume.md)에 있습니다.

<DockerToK8sServerDown />

서버가 멀쩡해도 요청이 늘면 막힙니다. `api`를 3개로 늘리려고 `--scale api=3`을 주면, 셋이 호스트의 같은 포트를 잡으려다 충돌합니다. nginx로 시험하니 이렇게 나왔습니다.

```text
Bind for 127.0.0.1:18765 failed: port is already allocated
```

포트를 열지 않고 앞에 프록시를 두면 한 서버 안에서는 늘릴 수 있습니다. 하지만 서버를 넘어 나누는 일, 새 버전으로 바꿀 때 끊기지 않게 하는 일은 compose가 해 주지 않습니다.

## 원하는 상태를 맞추는 방식

쿠버네티스가 관리하는 서버 한 대를 <Term>노드</Term>라고 하고, 노드 전체를 클러스터라고 합니다. 사용자는 "`summary-api`를 2개 유지해 달라"고 적어 제출합니다. 쿠버네티스는 지금 상태를 계속 지켜보다가 모자라면 만들고 남으면 지웁니다. 노드가 죽으면 거기 있던 것을 다른 노드에 새로 만듭니다. `docker compose up`은 명령을 친 그때 한 번 맞추지만, 쿠버네티스는 계속 맞춥니다. 자세한 구조는 [쿠버네티스 개요](../kubernetes/kubernetes-basics.md)에 있습니다.

컨테이너를 띄우는 가장 작은 단위는 <Term>파드</Term>입니다. 지금은 `api` 컨테이너 하나를 감싼 상자라고 보면 됩니다.

## 항목 대응표

| compose | 쿠버네티스 | 달라지는 점 |
| --- | --- | --- |
| `services.api` | <Term>Deployment</Term> | 개수를 유지하고, 새 버전으로 조금씩 교체 |
| 서비스 이름 `db`로 접속 | <Term>Service</Term> | 이름을 쓰려면 Service를 따로 만듦 |
| `ports` | Service, <Term>Ingress</Term> | 클러스터 밖에서 들어오는 길은 따로 정함 |
| `environment`, `env_file` | <Term>ConfigMap</Term>, <Term>Secret</Term> | 설정과 비밀값을 별도 객체로 분리 |
| `volumes` | <Term>PVC</Term> | 저장소를 요청서로 신청 |
| `healthcheck` | probe (<Term>readinessProbe</Term>, <Term>livenessProbe</Term>) | 실패하면 요청에서 빼거나 재시작 |
| `mem_limit`, `cpus` | `resources.requests`, `limits` | requests는 노드를 고를 때 씀 |
| `restart` | 파드의 `restartPolicy` | Deployment에서는 `Always` |
| `depends_on` | 대응하는 것 없음 | 앱의 재시도와 readiness로 해결 |
| 프로젝트 | namespace | 이름을 나누는 구역 |

여기서 compose의 `서비스`와 쿠버네티스의 `Service`는 다른 것입니다. compose 서비스는 띄울 컨테이너의 정의이고, 쿠버네티스 Service는 파드들 앞에 두는 고정 주소입니다.

## 같은 앱을 두 방식으로

compose에서 `api`는 이렇게 적었습니다.

```yaml
services:
  api:
    image: registry.example.com/team/summary-api:1.4.2
    ports: ["127.0.0.1:8000:8000"]
    env_file: api.env
    mem_limit: 1g
    restart: unless-stopped
```

쿠버네티스에서는 역할별로 문서가 나뉩니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: {name: summary-api}
spec:
  replicas: 2                                   # 파드 2개를 유지
  selector: {matchLabels: {app: summary-api}}
  template:
    metadata: {labels: {app: summary-api}}
    spec:
      containers:
        - name: api
          image: registry.example.com/team/summary-api:1.4.2
          envFrom:
            - configMapRef: {name: summary-api-config}
            - secretRef: {name: summary-api-secret}
          resources:
            requests: {memory: 512Mi, cpu: 250m}
            limits: {memory: 1Gi}
          readinessProbe:
            httpGet: {path: /health, port: 8000}
---
apiVersion: v1
kind: Service
metadata: {name: summary-api}
spec:
  selector: {app: summary-api}                  # 이 label의 파드에 요청을 나눔
  ports: [{port: 8000, targetPort: 8000}]
```

이미지 이름은 그대로입니다. 도커로 만들어 레지스트리에 올린 [이미지](../kubernetes/container-image.md)를 쿠버네티스가 받아 띄우므로 Dockerfile을 새로 쓸 필요가 없습니다. 달라지는 것은 그 바깥입니다. 호스트 포트를 정하지 않아도 되고, `replicas`만 바꾸면 노드 여러 대에 나뉘어 뜹니다. 이 매니페스트가 있는 그대로 돌려면 `summary-api-config`와 `summary-api-secret`을 먼저 만들어야 합니다.

더 읽을 순서는 [파드와 디플로이먼트](../kubernetes/pod-deployment.md), [서비스와 네트워킹](../kubernetes/service.md), [설정과 비밀값](../kubernetes/configmap-secret.md), [볼륨과 PVC](../kubernetes/volume-pvc.md), [상태 검사](../kubernetes/probes.md)입니다. 전체 목록은 [쿠버네티스 기초](../kubernetes/index.md)에 있습니다.

## 옮기기 전에 바꿀 습관

- **컨테이너 안에 파일을 남기지 않기**: 파드는 언제든 다른 노드에 새로 생깁니다. 업로드 파일과 세션은 저장소나 DB에 둡니다.
- **시작 순서에 기대지 않기**: DB가 없으면 잠시 기다렸다 다시 접속하게 만듭니다.
- **종료 신호 처리하기**: 파드는 교체될 때마다 `SIGTERM`을 받습니다([종료 코드](../../cs/os/signal-exit-code.md)).
- **DB는 따로 판단하기**: `db`를 2개로 늘려도 데이터가 저절로 복제되지 않습니다. 관리형 DB 서비스나 검증된 운영 도구를 쓰고, 옮기는 첫 단계에서는 `api`만 올리는 방법도 있습니다.

## 도커만으로 충분한 때

| 조건 | 도커 + compose로 충분 | 쿠버네티스를 검토 |
| --- | --- | --- |
| 서버 수 | 한 대 | 여러 대에 나눠야 함 |
| 멈춰도 되는 시간 | 몇 분에서 몇 시간 | 서버 한 대가 죽어도 계속 받아야 함 |
| 배포 | 가끔, 잠깐 끊겨도 됨 | 자주, 끊기면 안 됨 |
| 서비스 수 | 몇 개 | 수십 개를 여러 팀이 올림 |
| 운영할 사람 | 따로 없음 | 클러스터를 맡을 사람이나 관리형 서비스가 있음 |

쿠버네티스는 배울 것과 돌볼 것이 늘어납니다. 사내 도구나 초기 서비스라면 서버 한 대의 compose에 [운영 설정](./docker-production.md)과 백업을 갖추는 편이 나을 수 있습니다. 써 보고 싶다면 [내 PC에 클러스터 띄우기](../kubernetes/first-deploy.md)부터 합니다.

## 정리

1. 서버 한 대의 한계
   - 서버가 죽으면 옮겨 줄 주체가 없음, 호스트 포트 때문에 늘리기 어려움
2. 쿠버네티스의 방식
   - 원하는 상태를 적어 두면 계속 맞춤
3. 대응
   - 서비스는 Deployment와 Service, 환경 변수는 ConfigMap과 Secret, 볼륨은 PVC, healthcheck는 probe
   - 이미지는 그대로 사용
4. 선택
   - 끊기면 안 되는 정도, 서버 수, 돌볼 사람으로 판단

## 퀴즈

<Quiz items={[
  {ask: '사용자 20명이 쓰는 사내 요약 도구가 서버 한 대의 compose로 돕니다. 가끔 1시간쯤 멈춰도 괜찮고 운영 담당자는 따로 없습니다. 알맞은 선택은 무엇입니까?', opts: ['서버를 3대로 늘려 쿠버네티스로 옮긴다', 'compose를 유지하고 재시작 정책, 자원 상한, 백업을 챙긴다', 'compose를 버리고 docker run 명령으로 바꾼다'], ans: 1, why: '요구하는 가용성과 규모가 작아 클러스터를 돌보는 비용이 이득보다 큽니다. 지금 구성의 운영 설정을 챙기는 편이 낫습니다.'},
  {ask: 'compose 파일을 옮기면서 api의 depends_on: db를 어떻게 바꿀지 고민합니다. 쿠버네티스에서 맞는 방법은 무엇입니까?', opts: ['Deployment에 dependsOn 필드를 적는다', 'api와 db의 Service 이름을 같게 만든다', 'api가 DB 접속을 다시 시도하게 하고, 준비 여부는 readinessProbe로 알린다'], ans: 2, why: 'Deployment에는 다른 Deployment를 기다리는 필드가 없습니다. 파드는 아무 때나 다시 뜨므로 앱이 재시도해야 하고, 요청을 받을 수 있는지는 readinessProbe로 알립니다.'},
]} />

## 영상으로 보기

- [도커 쿠버네티스 이 정도는 알아야 해요! 개념만 살짝 듣고 가시죠~!](https://www.youtube.com/watch?v=_IYrX_1QyXU): 기술노트with 알렉, 약 13분

<details>
<summary>더 깊이: 이미지 속 HEALTHCHECK, Docker Swarm, 옮기기 도구, 참고한 공식 문서</summary>

**Dockerfile의 HEALTHCHECK**: 쿠버네티스는 상태 검사를 매니페스트의 probe로 정합니다. 이미지에 적어 둔 `HEALTHCHECK`에 기대지 말고 probe를 새로 적습니다.

**Docker Swarm**: 도커에 들어 있는 여러 서버용 기능입니다. compose와 비슷한 파일로 서버 여러 대에 띄우고, unhealthy 컨테이너를 새로 바꾸는 일도 합니다. 익숙함이 장점이고, 주변 도구와 관리형 서비스는 쿠버네티스 쪽이 훨씬 많습니다.

**자동 변환 도구**: Kompose처럼 compose 파일을 매니페스트로 바꿔 주는 도구가 있습니다. 초안을 얻는 용도로 쓰고, probe와 자원 값, 저장소, 비밀값은 직접 검토합니다.

참고한 문서(2026년 12월 기준)

- 쿠버네티스 개요: https://kubernetes.io/docs/concepts/overview/
- Deployment: https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- Service: https://kubernetes.io/docs/concepts/services-networking/service/
- probe: https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/
- Swarm 서비스: https://docs.docker.com/engine/swarm/services/

</details>
