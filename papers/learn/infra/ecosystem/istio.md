---
title: Istio와 서비스 메시 (Istio, service mesh)
sidebar_position: 5
sidebar_custom_props:
  short: Istio
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import IstioPerAppPolicy from '@site/src/components/viz/infra/eco/IstioPerAppPolicy';
import IstioRetryTimeline from '@site/src/components/viz/infra/eco/IstioRetryTimeline';
import Term from '@site/src/components/Term';

<Term>서비스 메시</Term>는 서비스와 서비스 사이를 오가는 요청을 앱 코드 밖에서 다루는 층입니다. 앱 옆이나 노드마다 프록시(요청을 대신 받아 넘겨 주는 중계 프로그램)를 두고, 재시도·타임아웃·암호화·접근 제어·지표 수집을 그 프록시가 맡습니다. Istio는 가장 널리 쓰이는 서비스 메시이고 CNCF 졸업 프로젝트입니다. 이 페이지는 2026년 12월 기준 최신인 Istio 1.32(2026년 11월 9일 출시, 쿠버네티스 1.33~1.37 지원)를 기준으로 씁니다.

예제 시스템에서는 이런 자리에 씁니다.

- **ingest-api → agent-api 호출**: 재시도·타임아웃을 앱마다 다르게 짜 둔 것을 한곳에서 정합니다.
- **클러스터 안 평문 통신**: ingest-api, agent-api, vector-db 사이를 코드 수정 없이 mTLS로 바꿉니다.
- **agent-api 새 버전 배포**: 요청의 10%만 새 버전으로 보내 봅니다.
- **장애 확인**: 어느 서비스가 어느 서비스에 몇 %의 오류를 내는지 지표로 봅니다.

Istio와 cert-manager 같은 생태계 도구는 CKA·CKAD 시험 범위가 아닙니다. 다만 CKS에는 "파드 사이 암호화(Cilium, Istio)"가 들어 있고, Istio만 다루는 ICA(Istio Certified Associate) 시험이 따로 있습니다. 이 페이지는 실무에서 도입을 판단하고 운영하는 관점으로 씁니다.

## 문제점

예제 시스템에서 서비스끼리 부르는 길은 세 갈래입니다. ingest-api가 agent-api를 부르고, 밤마다 도는 CronJob `reindex`도 agent-api를 부르고, agent-api는 StatefulSet `vector-db`를 부릅니다. 각 앱은 호출이 실패할 때를 대비해 재시도와 타임아웃을 코드로 짜 두었습니다.

<IstioPerAppPolicy />

그림처럼 세 앱의 값이 모두 다릅니다. ingest-api는 실패하면 세 번 다시 보내고 1200초를 기다립니다. agent-api는 vector-db 호출을 다시 보내지 않고 30초만 기다립니다. reindex는 다섯 번 재시도하고 60초를 기다립니다. 팀마다 라이브러리와 습관이 달라서 생긴 차이입니다.

정책을 바꿀 때 문제가 커집니다. "클러스터 안 통신은 모두 암호화한다"는 보안 요구가 내려왔다고 합시다. 앱마다 인증서를 받아 마운트하고, HTTP 클라이언트에 검증 설정을 넣고, 서버 쪽은 TLS로 열도록 고쳐야 합니다. 세 앱을 고치고 이미지를 다시 빌드해 배포하는 일이 정책 하나마다 반복됩니다.

누가 요청을 보냈는지도 알 수 없습니다. agent-api는 `http://agent-api:18081`로 들어오는 요청을 모두 받습니다. [NetworkPolicy](../cluster/network-policy.md)로 IP와 포트 수준은 막을 수 있지만 "ingest-api의 ServiceAccount로 도는 파드만 POST를 허용한다" 같은 신원 기준 규칙은 앱이 직접 구현해야 합니다. 오류율을 보려 해도 ingest-api는 로그만 남기고 agent-api는 `/metrics`를 따로 열어 둬서 두 서비스를 같은 기준으로 비교할 수 없습니다.

재시도·타임아웃·암호화·신원 확인·지표는 서비스 사이 통신이면 어디든 필요한 공통 기능입니다. 서비스 메시는 이것을 앱에서 떼어 내 프록시에 맡깁니다.

## 서비스 메시의 구조

서비스 메시는 두 부분으로 나뉩니다. 실제 요청이 지나가는 프록시들을 **data plane**, 그 프록시들에 설정을 내려 주는 관리 프로그램을 **control plane**이라고 부릅니다. 쿠버네티스의 컨트롤 플레인·노드 관계와 비슷합니다.

앱은 하던 대로 `http://agent-api:18081`에 평문 HTTP 요청을 보냅니다. 이 요청을 같은 파드나 같은 노드의 프록시가 가로챕니다. 프록시는 받는 쪽 프록시와 mTLS로 연결하고, 정해진 재시도·타임아웃 규칙을 적용하고, 요청 수와 응답 시간을 지표로 남긴 뒤 받는 쪽 앱에 다시 평문으로 넘깁니다. 앱 코드는 그대로이고 프록시 설정만 바뀝니다.

<Term>mTLS</Term>(mutual TLS)는 서버만 인증서를 내보이는 보통 HTTPS와 달리 양쪽이 모두 인증서를 내보이는 TLS입니다. 덕분에 통신이 암호화될 뿐 아니라 받는 쪽이 보낸 쪽의 신원을 확인할 수 있습니다.

### istiod와 data plane

Istio의 control plane은 <Term>istiod</Term> 하나입니다. Deployment로 `istio-system` namespace에 뜨고 세 가지 일을 합니다.

| 하는 일 | 내용 |
| --- | --- |
| 설정 변환·전달 | VirtualService·HTTPRoute 같은 리소스를 읽어 프록시가 알아듣는 설정으로 바꿔 각 프록시에 밀어 줌 |
| 서비스 발견 | 쿠버네티스 Service와 EndpointSlice를 지켜보며 어느 Service 뒤에 어떤 파드 IP가 있는지 프록시에 알림 |
| 인증서 발급 | 사설 CA로 작동하며 워크로드마다 신원 인증서를 발급하고 주기적으로 교체 |

워크로드의 신원은 ServiceAccount에서 나옵니다. namespace `rag`의 ServiceAccount `ingest-api`로 도는 파드는 `spiffe://cluster.local/ns/rag/sa/ingest-api`라는 신원이 담긴 인증서를 받습니다. 예제 Deployment는 `serviceAccountName`을 적지 않아 모든 파드가 `default`를 쓰는데, 이러면 ingest-api와 agent-api의 신원이 같아집니다. 신원으로 접근을 나누려면 앱마다 ServiceAccount를 따로 만들어 지정합니다. → [인증과 RBAC](../cluster/rbac.md)

data plane은 두 가지 모드 중 하나로 띄웁니다. 파드마다 프록시를 붙이는 sidecar 모드와, 노드마다 공용 프록시를 두는 ambient 모드입니다.

## sidecar 모드와 ambient 모드

### sidecar 모드

<Term>Envoy</Term> 프록시를 파드마다 컨테이너(`istio-proxy`)로 하나씩 붙입니다. 2017년 첫 버전부터 쓰인 방식이라 가장 오래 검증됐습니다. namespace에 label을 달면 파드가 만들어질 때 istiod의 webhook이 컨테이너를 끼워 넣습니다.

```bash
istioctl install                                   # 기본 프로필: sidecar 모드
kubectl label namespace rag istio-injection=enabled
kubectl -n rag rollout restart deploy/ingest-api deploy/agent-api   # 이미 떠 있던 파드는 다시 만들어야 프록시가 붙음
```

Istio 1.27부터는 프록시를 쿠버네티스 native sidecar(`restartPolicy: Always`인 init container)로 붙이는 것이 기본입니다. 덕분에 앱 컨테이너보다 먼저 뜨고 나중에 내려가며, Job이 끝나도 프록시가 남아 파드가 완료되지 않던 옛 문제도 사라졌습니다. 밤마다 도는 `reindex` CronJob에 프록시를 붙여도 앱이 끝나면 Job이 Complete가 됩니다. → [멀티 컨테이너 파드](../workloads/multi-container.md), [Job과 CronJob](../workloads/jobs.md)

L4와 L7은 이 뒤로 자주 나오는 말입니다. L4는 IP·포트·TCP 연결 수준이고, L7은 HTTP 메서드·경로·헤더처럼 요청 내용을 읽어야 아는 수준입니다. sidecar의 Envoy는 둘 다 처리합니다.

### ambient 모드

파드에 프록시를 붙이지 않습니다. 대신 노드마다 <Term>ztunnel</Term>을 DaemonSet으로 하나씩 띄워 L4 일(mTLS, 신원 기반 L4 접근 제어, TCP 지표)을 맡기고, L7 기능이 필요한 곳에만 <Term>waypoint</Term> 프록시를 따로 둡니다. waypoint는 Envoy로 된 Deployment이고 보통 namespace 하나에 하나를 둡니다.

```bash
istioctl install --set profile=ambient
kubectl label namespace rag istio.io/dataplane-mode=ambient     # 파드를 다시 만들 필요 없음
istioctl waypoint apply -n rag --enroll-namespace                # L7 기능이 필요할 때만
```

ambient는 Istio 1.24(2024년 11월)에 GA가 됐고, 2026년 12월 기준 공식 문서의 기능 표에서 단일 클러스터 Stable로 나옵니다. 멀티 클러스터 ambient는 1.29에서 beta가 됐고, 2026년 11월 KubeCon에서 multi-network 구성의 GA가 발표됐습니다(CNCF 블로그). 다만 istio.io 설치 문서는 아직 beta로 적고 있어 멀티 클러스터로 쓸 계획이면 쓰는 버전의 문서를 확인합니다. VM 워크로드와 sidecar·waypoint 혼용은 ambient에서 아직 지원하지 않습니다.

```text
sidecar 모드                              ambient 모드
노드 1                                    노드 1
 ├ 파드 ingest-api [앱 | Envoy]            ├ ztunnel (DaemonSet, L4)
 └ 파드 agent-api  [앱 | Envoy]            ├ 파드 ingest-api [앱]
노드 2                                     └ 파드 agent-api  [앱]
 └ 파드 vector-db  [앱 | Envoy]           노드 2
                                           ├ ztunnel
                                           ├ 파드 vector-db  [앱]
                                           └ waypoint (rag namespace, L7, 필요할 때만)
```

| | sidecar | ambient |
| --- | --- | --- |
| 프록시 위치 | 파드마다 Envoy | 노드마다 ztunnel, 필요한 곳에 waypoint |
| 도입·해제 | 파드를 다시 만들어야 함 | namespace label만 바꾸면 됨 |
| L7 기능 | 모든 파드에서 바로 | waypoint를 둔 곳만 |
| 트래픽 API | VirtualService, Gateway API | Gateway API(HTTPRoute beta). VirtualService는 alpha |
| 자원 | 파드 수에 비례 | 노드 수 + waypoint 수에 비례 |
| 상태(2026년 12월) | 멀티 클러스터·VM 포함 Stable | 단일 클러스터 Stable |

공식 문서는 어느 모드를 쓰라고 못 박지 않습니다. 새로 시작하는 단일 클러스터에서 mTLS와 L4 접근 제어가 주목적이면 ambient로 시작해 L7이 필요한 namespace에만 waypoint를 더하는 편이 자원이 적게 듭니다. VM이 섞여 있거나 이미 sidecar로 잘 돌고 있으면 sidecar를 유지합니다. Istio는 sidecar에서 ambient로 옮기는 방법을 2026년 11월에 따로 발표했습니다.

## 트래픽 규칙을 적는 리소스

Istio의 트래픽 규칙은 쿠버네티스 Service를 대신하지 않고 그 위에서 동작합니다. 앱은 여전히 Service 이름으로 부르고, 프록시가 그 요청에 규칙을 적용합니다. 규칙은 CRD(쿠버네티스에 새 리소스 종류를 더하는 방법)로 정의된 리소스에 적습니다. → [API 버전과 CRD](../workloads/api-and-crd.md)

| 리소스 | 정하는 것 | API |
| --- | --- | --- |
| <Term>VirtualService</Term> | 요청을 어디로 보낼지: 경로·헤더별 라우팅, 가중치, 타임아웃, 재시도, 장애 주입 | `networking.istio.io/v1` |
| <Term>DestinationRule</Term> | 보낸 뒤 어떻게 다룰지: 버전별 묶음(subset), 연결 풀, 이상 파드 빼기 | `networking.istio.io/v1` |
| HTTPRoute (Gateway API) | 라우팅, 가중치, 타임아웃. 쿠버네티스 표준 API | `gateway.networking.k8s.io/v1` |
| <Term>PeerAuthentication</Term> | 받는 쪽이 mTLS를 요구할지 | `security.istio.io/v1` |
| <Term>AuthorizationPolicy</Term> | 누가 무엇을 부를 수 있는지 | `security.istio.io/v1` |

### Gateway API를 쓸지 VirtualService를 쓸지

Gateway API는 원래 Ingress를 대신하려고 만든 쿠버네티스 표준 API이고 서비스 사이 트래픽에도 쓸 수 있습니다(GAMMA라고 부르는 쓰임새입니다). → [Ingress와 Gateway API](../cluster/ingress-gateway.md) Istio 문서는 Gateway API를 앞으로 트래픽 관리의 기본 API로 삼을 계획이라고 밝히고 있고, 서비스 사이 트래픽 지원은 1.22에서 Stable이 됐습니다. VirtualService와 DestinationRule도 계속 지원합니다.

고르는 기준은 이렇습니다.

- **ambient 모드**: waypoint는 Gateway API로 설정합니다. ambient에서 VirtualService는 alpha이고, 두 방식을 섞으면 동작이 정의되지 않는다고 문서에 적혀 있습니다. HTTPRoute를 씁니다.
- **sidecar 모드 새 구성**: 가중치·타임아웃·헤더 라우팅은 HTTPRoute로 충분합니다. 다른 메시나 게이트웨이로 옮기기도 쉽습니다.
- **Gateway API에 없는 기능**: 장애 주입과 세밀한 재시도 조건은 VirtualService에만 있습니다. sidecar 모드에서 이런 기능이 필요하면 VirtualService를 씁니다.

## 가중치 라우팅: canary 90/10

agent-api v2를 내놓기 전에 요청의 10%만 보내 보려 합니다. 이렇게 새 버전에 일부 요청만 보내 확인하는 배포를 <Term>canary</Term> 배포라고 부릅니다. 쿠버네티스만으로는 Service가 뒤의 파드들에 요청을 고르게 나누므로 비율을 파드 수로 맞춰야 합니다. 10%를 보내려면 v1 9개와 v2 1개, 1%라면 v1 99개와 v2 1개가 필요합니다. 메시는 요청 단위로 비율을 정하므로 파드 수와 상관없이 v1 2개, v2 1개로도 90/10이나 99/1을 만들 수 있습니다. → [배포 전략](../workloads/deployment-strategies.md)

v1과 v2를 Deployment 두 개로 띄우고 버전별 Service를 하나씩 둔 뒤, HTTPRoute로 원래 Service `agent-api`로 가는 요청을 나눕니다.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: agent-api-canary, namespace: rag}
spec:
  parentRefs:
    - {group: "", kind: Service, name: agent-api, port: 18081}   # 서비스 사이 트래픽에 거는 규칙
  rules:
    - backendRefs:
        - {name: agent-api-v1, port: 18081, weight: 90}
        - {name: agent-api-v2, port: 18081, weight: 10}
```

sidecar 모드에서 VirtualService로 쓰면 DestinationRule로 label별 묶음을 먼저 정의합니다.

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: {name: agent-api, namespace: rag}
spec:
  host: agent-api
  subsets:
    - {name: v1, labels: {version: v1}}
    - {name: v2, labels: {version: v2}}
---
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: {name: agent-api, namespace: rag}
spec:
  hosts: [agent-api]
  http:
    - route:
        - {destination: {host: agent-api, subset: v1}, weight: 90}
        - {destination: {host: agent-api, subset: v2}, weight: 10}
```

숫자로 따라가 봅니다. ingest-api가 하루에 agent-api를 2,000번 부른다면 v2로 가는 요청은 약 200번입니다. v2에 버그가 있어 그중 30%가 500으로 실패하면 실패는 60번이고, 전체 오류율은 0.1 × 0.3 = 3%입니다. v2로 모두 넘겼다면 30%가 실패했을 것입니다. 지표에서 v2의 오류율만 따로 보고 문제가 없으면 50/50, 100으로 비율을 올립니다. 이 단계를 지표를 보며 자동으로 밟는 도구가 [Argo Rollouts](./argo-rollouts.md)입니다.

## 재시도와 타임아웃

### 기본값

Istio는 따로 정하지 않으면 HTTP 요청 타임아웃이 없습니다(꺼져 있음). 재시도는 기본으로 2번이고, 재시도하는 조건은 `connect-failure,refused-stream,unavailable,cancelled`입니다. 연결 자체가 안 됐거나 받는 쪽이 요청을 처리하지 않고 거절한 경우라 POST를 다시 보내도 같은 일을 두 번 하지 않습니다. 재시도 간격은 25ms부터 지수적으로 늘어납니다.

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: {name: agent-api, namespace: rag}
spec:
  hosts: [agent-api]
  http:
    - timeout: 60s                 # 기본은 없음
      retries:
        attempts: 2                # "재시도" 횟수. 처음 시도를 더하면 최대 3번 보냄
        perTryTimeout: 20s         # 시도 한 번이 기다리는 시간
        retryOn: 5xx               # 5xx 응답이나 응답 없음(시도 타임아웃 포함)이면 재시도
      route: [{destination: {host: agent-api}}]
```

`attempts`는 처음 시도를 뺀 재시도 횟수입니다. 2면 최대 3번 보냅니다. `perTryTimeout`은 시도 한 번에, `timeout`은 재시도까지 합친 전체에 걸립니다. 전체 timeout이 먼저 끝나면 남은 재시도는 하지 않습니다.

### 1200초 동기 요청과 부딪힐 때

ingest-api는 요청 하나가 첨부 다운로드까지 동기로 처리해 최대 1200초(`API_TIMEOUT`) 걸립니다. 플랫폼 팀이 "모든 서비스에 같은 재시도 규칙을 건다"며 아래 템플릿을 게이트웨이 앞 ingest-api 경로에도 적용했다고 합시다.

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: {name: ingest-api, namespace: rag}
spec:
  hosts: [ingest.example.com]
  gateways: [ingest-gw]          # 바깥에서 들어오는 게이트웨이에 거는 규칙
  http:
    - timeout: 600s
      retries: {attempts: 2, perTryTimeout: 200s, retryOn: 5xx}
      route: [{destination: {host: ingest-api, port: {number: 18083}}}]
```

EAI가 문서 하나를 보냈을 때 시간이 어떻게 흐르는지 그림으로 봅니다.

<IstioRetryTimeline />

그림의 시도 줄부터 따라갑니다.

```text
0초     시도 1 보냄
200초   시도 1이 perTryTimeout에 걸림 → 프록시가 끊고 시도 2 보냄
400초   시도 2도 걸림 → 시도 3 보냄 (attempts 2를 다 씀)
600초   전체 timeout → EAI에 504
앱 쪽   시도 1·2·3을 각각 1200초씩 처리 → 1200초, 1400초, 1600초에 끝남
```

처음부터 성공할 수 없는 설정입니다. 1200초가 필요한 요청에 시도마다 200초, 전체 600초만 줬기 때문입니다. 게다가 프록시가 포기한 뒤에도 gunicorn 스레드는 연결이 끊긴 줄 모르고 일을 끝까지 합니다. 그림 아래 막대처럼 400초부터 1200초까지 EAI 요청 하나가 스레드 3개를 묶습니다. ingest-api의 자리는 워커 2개 × 스레드 3개 = 6개이니 EAI 요청 2건이면 자리가 다 찹니다. EAI가 504를 받고 다시 보내면 같은 문서를 세 번씩 다운로드하고 덤프 파일도 세 번 씁니다.

이 경로만 따로 고칩니다.

```yaml
  http:
    - timeout: 1260s                  # 앱의 1200초보다 길게
      retries: {attempts: 0}          # 오래 걸리고 같은 일을 두 번 하면 안 되는 요청은 재시도 끔
      route: [{destination: {host: ingest-api, port: {number: 18083}}}]
```

Gateway API라면 HTTPRoute의 `timeouts.request: 1260s`가 같은 역할입니다. 근본적인 해법은 [상태 검사](../kubernetes/probes.md) 페이지에서 본 것과 같습니다. 1200초짜리 일을 요청 밖 백그라운드로 빼고, 요청에는 접수했다는 응답(202)을 바로 돌려줍니다. 그러면 프록시 타임아웃을 짧게 둬도 되고 재시도도 안전해집니다.

정리하면 재시도는 같은 요청을 두 번 처리해도 결과가 같은(<Term>멱등성</Term>이 있는) 짧은 요청에만 겁니다. GET 조회, 같은 키로 덮어쓰는 PUT이 그렇습니다. 오래 걸리는 POST에 재시도를 걸면 장애를 줄이는 대신 부하를 몇 배로 늘립니다.

## 이상 파드 빼기

DestinationRule의 `outlierDetection`은 5xx를 연달아 내는 파드를 일정 시간 요청 대상에서 뺍니다. 쿠버네티스 readinessProbe가 파드 스스로 보고하는 상태로 판단한다면, 이것은 실제 요청 결과로 판단합니다.

```yaml
apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: {name: vector-db, namespace: rag}
spec:
  host: vector-db
  trafficPolicy:
    connectionPool:
      http: {http1MaxPendingRequests: 64}   # 대기 요청이 64개를 넘으면 바로 503 (기본은 사실상 무제한)
    outlierDetection:
      consecutive5xxErrors: 5               # 5번 연달아 5xx
      interval: 10s                         # 10초마다 빠진 파드를 되돌릴지 검사
      baseEjectionTime: 30s                 # 30초 동안 뺌. 다시 빠질수록 길어짐
      maxEjectionPercent: 50                # 파드의 절반 넘게는 빼지 않음
```

vector-db 파드 3개 중 하나가 디스크 문제로 500만 낸다고 합시다. 그 파드가 5번 연달아 실패하면 바로 빠지고, 30초 동안은 나머지 2개가 요청을 받습니다. 돌아온 뒤 또 빠지면 빠지는 시간이 60초, 90초로 늘어납니다. `maxEjectionPercent: 50`이면 3개 중 1개까지만 뺍니다. 2개를 빼면 67%가 되어 50%를 넘기 때문입니다. 한꺼번에 다 빼서 요청 보낼 곳이 사라지는 일을 막는 값입니다.

## 장애 주입

<Term>장애 주입</Term>은 프록시가 일부 요청에 일부러 지연이나 오류를 넣는 기능입니다. agent-api가 느려지거나 503을 낼 때 ingest-api가 어떻게 행동하는지 운영 전에 확인할 수 있습니다. Gateway API에는 이 기능이 없어 VirtualService로 씁니다. 운영 namespace가 아니라 스테이징(`rag-stg`)에서 돌립니다.

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: {name: agent-api, namespace: rag-stg}
spec:
  hosts: [agent-api]
  http:
    - fault:
        delay: {percentage: {value: 10}, fixedDelay: 30s}   # 10%는 30초 늦게
        abort: {percentage: {value: 20}, httpStatus: 503}   # 20%는 바로 503
      route: [{destination: {host: agent-api}}]
```

스테이징에서 EAI 대신 문서 100건을 보내면 agent-api 호출 중 약 20건은 503을 받고 약 10건은 30초 늦게 응답합니다. 확인할 것은 이렇습니다.

- 503을 받은 20건: ingest-api가 자기 재시도 3회로 살리는가, 아니면 덤프만 남기고 색인 요청을 잃는가
- 30초 지연 10건: ingest-api 스레드 6개 중 몇 개가 묶이고, 그동안 새 요청이 얼마나 기다리는가
- EAI에 돌아가는 응답: 실패를 실패로 알려 EAI가 다시 보낼 수 있는가

## mTLS와 접근 제어

### PeerAuthentication: STRICT와 PERMISSIVE

메시에 들어온 워크로드끼리는 프록시가 알아서 mTLS로 통신합니다. 남은 질문은 **받는 쪽이 평문 요청도 받아 줄지**입니다. 이것을 PeerAuthentication이 정합니다.

| 모드 | 받는 쪽 동작 | 쓰는 때 |
| --- | --- | --- |
| `PERMISSIVE` | mTLS와 평문을 모두 받음 | 기본값. 메시에 들어오는 중인 기간 |
| `STRICT` | mTLS만 받음. 평문 연결은 거절 | 이전이 끝난 뒤 |
| `DISABLE` | mTLS를 끔 | 다른 보안 수단이 있을 때만 |

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata: {name: default, namespace: rag}   # 이름 default + namespace 범위 = rag 전체에 적용
spec:
  mtls: {mode: STRICT}
```

STRICT로 바로 바꾸면 메시 밖 클라이언트가 끊깁니다. agent-api를 부르는 쪽이 셋이라고 합시다. ingest-api와 reindex는 `rag`에 있어 메시 안이고, 다른 namespace의 운영 스크립트 하나는 메시 밖입니다. STRICT를 걸면 스크립트의 평문 요청만 연결 단계에서 거절됩니다. 그래서 PERMISSIVE로 두고 지표에서 평문 요청이 0이 된 것을 확인한 뒤 바꿉니다. Istio 지표의 `connection_security_policy` label이 `mutual_tls`가 아닌 요청이 평문입니다.

kubelet이 보내는 [probe](../kubernetes/probes.md)는 메시 밖에서 오는 평문 요청입니다. sidecar 모드에서는 주입할 때 HTTP probe를 프록시 쪽 포트(15020)로 바꿔 써서 STRICT에서도 통과하게 해 줍니다.

### AuthorizationPolicy: 누가 무엇을 부르나

mTLS가 켜지면 받는 쪽이 보낸 쪽의 신원을 압니다. AuthorizationPolicy로 그 신원을 기준으로 허용합니다. agent-api의 색인 API는 ingest-api와 reindex만 POST로 부를 수 있게 합니다.

```yaml
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata: {name: agent-api-ingest, namespace: rag}
spec:
  selector: {matchLabels: {app: agent-api}}
  action: ALLOW
  rules:
    - from:
        - source:
            principals:
              - cluster.local/ns/rag/sa/ingest-api
              - cluster.local/ns/rag/sa/reindex
      to:
        - operation: {methods: ["POST"], paths: ["/agent/v2/api/*"]}
```

평가 순서는 CUSTOM → DENY → ALLOW입니다. DENY가 먼저라 ALLOW로 DENY를 뚫을 수 없습니다. 정책이 하나도 없는 워크로드는 모든 요청을 허용하지만, ALLOW 정책이 하나라도 걸리면 어느 ALLOW에도 맞지 않는 요청은 거절됩니다. 위 정책을 걸면 적지 않은 호출자와 경로는 모두 거절되므로, 걸기 전에 지표에서 `source_workload`별로 지금 누가 agent-api를 부르는지 확인해 빠짐없이 적습니다.

ambient 모드에서는 주의할 점이 하나 있습니다. ztunnel은 L4만 보므로 `methods`, `paths` 같은 L7 조건을 해석하지 못합니다. waypoint 없이 위 정책을 걸면 ztunnel은 L7 조건이 든 규칙을 건너뛰고, 결국 어느 ALLOW에도 맞지 않아 **모든 요청이 거절됩니다**. L7 조건을 쓰려면 waypoint를 두고 정책을 `targetRefs`로 waypoint가 맡는 Service에 겁니다. L4 조건(principals, namespaces, ports)만 쓰면 waypoint 없이 ztunnel이 처리합니다.

NetworkPolicy와 AuthorizationPolicy는 서로 대신하지 않습니다. NetworkPolicy는 IP·포트 수준에서 CNI가 막고, AuthorizationPolicy는 신원·HTTP 수준에서 프록시가 막습니다. 프록시를 우회하는 경로가 있을 수 있으니 둘 다 거는 것이 보통입니다.

## 관측: 지표와 Kiali

모든 요청이 프록시를 지나가니 앱 코드 없이 같은 형식의 지표가 쌓입니다. 주로 쓰는 지표는 `istio_requests_total`(요청 수)과 `istio_request_duration_milliseconds`(응답 시간 분포)이고, label로 `source_workload`, `destination_workload`, `response_code`, `response_flags`, `reporter`가 붙습니다. `reporter="destination"`은 받는 쪽 프록시가 센 값입니다. 양쪽이 모두 세므로 하나만 골라야 두 번 세지 않습니다.

ingest-api가 agent-api에 보낸 요청의 5분 오류율은 이렇게 구합니다.

```promql
sum(rate(istio_requests_total{reporter="destination", source_workload="ingest-api",
    destination_workload="agent-api", response_code=~"5.."}[5m]))
/
sum(rate(istio_requests_total{reporter="destination", source_workload="ingest-api",
    destination_workload="agent-api"}[5m]))
```

분자가 0.6, 분모가 20(초당 요청)이면 오류율 3%입니다. 앞의 canary 예에서 계산한 값과 같은 숫자가 지표로 보입니다. → [Prometheus와 Grafana](./prometheus.md)

`response_flags`는 프록시가 왜 그 응답을 냈는지 알려 줍니다. 앞의 600초 504는 `UT`(upstream request timeout)로 찍혀서 앱이 낸 504인지 프록시 타임아웃인지 바로 구분됩니다. 연결할 곳이 없을 때는 `UH`(healthy upstream 없음) 같은 값이 나옵니다.

<Term>Kiali</Term>는 이 지표를 읽어 서비스 사이 호출 관계를 그래프로 그리는 웹 콘솔입니다. EAI → ingest-api → agent-api → vector-db 화살표마다 초당 요청과 오류율이 표시되고, mTLS가 걸린 연결에는 자물쇠가 붙습니다. VirtualService 설정 오류도 검사해 줍니다.

분산 추적은 프록시가 span을 만들어 주지만 그것만으로는 이어지지 않습니다. ingest-api가 받은 요청의 trace 헤더(`traceparent` 등)를 agent-api 호출에 그대로 실어 보내야 한 요청으로 묶입니다. 이 부분은 앱이 해야 합니다. → [OpenTelemetry와 분산 추적](./opentelemetry.md)

## 자원 비용과 도입 판단

### 숫자로 보는 비용

Istio 1.32의 기본 설정에서 sidecar 하나는 CPU 100m, 메모리 128Mi를 requests로 잡습니다. requests는 실제 사용과 상관없이 스케줄러가 노드에서 떼어 두는 양입니다. → [리소스 요청과 제한](../workloads/resources.md) 클러스터에 노드 10대, 파드 200개가 있다면 이렇게 됩니다.

```text
sidecar   CPU     200 파드 × 100m  = 20 vCPU 예약
          메모리  200 파드 × 128Mi = 25,600Mi ≈ 25GiB 예약
          → 8 vCPU·32GiB 노드로 치면 CPU 기준 2.5대 분량

ambient   ztunnel  10 노드 × (200m, 512Mi) = 2 vCPU, 5GiB
          waypoint  2 namespace × 2 replica × (100m, 128Mi) = 0.4 vCPU, 0.5GiB
          → 합계 2.4 vCPU, 약 5.5GiB
```

istiod는 두 모드 모두 따로 듭니다. 실제 사용량은 Istio 공식 벤치마크(1.24, 초당 1000 요청, 1KB)에서 sidecar 하나가 약 0.2 vCPU·60MB, ztunnel 하나가 약 0.06 vCPU·12MB, waypoint 하나가 약 0.25 vCPU·60MB였습니다. 프록시 메모리는 메시 전체 설정 크기에 따라 늘어나므로 서비스가 많은 클러스터에서는 sidecar마다 이보다 큽니다. 지연은 요청마다 프록시를 두 번(보내는 쪽, 받는 쪽) 지나며 1ms 안쪽이 더해집니다.

### 도입 판단

예제 시스템만 보면 서비스는 ingest-api, agent-api, vector-db, reindex 넷이고 한 팀이 관리합니다. 이 규모에서는 메시보다 이 조합이 단순합니다.

- 재시도·타임아웃: 공용 HTTP 클라이언트 모듈 하나를 만들어 두 앱이 같이 씀
- 접근 제한: [NetworkPolicy](../cluster/network-policy.md)로 agent-api에 들어오는 파드를 제한
- 바깥 HTTPS: 게이트웨이 + [cert-manager](./cert-manager.md)

메시는 이럴 때 값을 합니다.

| 신호 | 이유 |
| --- | --- |
| 서비스가 수십 개이고 언어·팀이 여럿 | 정책을 코드로 맞추는 비용이 메시 운영 비용보다 커짐 |
| "클러스터 안 통신 암호화"가 감사·규정 요구 | 앱 수정 없이 mTLS를 일괄 적용하고 지표로 증명 가능 |
| 요청 비율 기반 canary가 자주 필요 | 파드 수와 상관없이 1%, 5%를 보낼 수 있음 |
| 서비스 사이 장애 원인을 자주 못 찾음 | 같은 형식의 지표와 호출 그래프가 생김 |

메시도 운영할 대상입니다. Istio 업그레이드(대략 석 달마다 새 버전, 지원 기간은 출시 후 약 6개월), 프록시 설정 디버깅(`istioctl analyze`, `istioctl proxy-config`), 인증서 CA 관리가 일로 늘어납니다. 도입한다면 신호 중 둘 이상이 해당될 때, ambient로 L4 mTLS부터 시작하는 것이 부담이 적습니다.

## 다른 서비스 메시와 비교

| | Istio | Linkerd | Cilium service mesh |
| --- | --- | --- | --- |
| 데이터 경로 | Envoy sidecar 또는 ztunnel + waypoint | Rust로 만든 전용 경량 프록시(sidecar) | eBPF로 커널에서 L3/L4 처리, L7은 Envoy |
| 장점 | 기능이 가장 넓음, Gateway API와 VirtualService 둘 다 | 설정이 단순하고 프록시가 가벼움 | CNI와 메시를 하나로, sidecar 없음 |
| 주의 | 기능이 많은 만큼 배울 것이 많음 | Istio보다 트래픽 제어 기능이 적음 | 상호 인증(mutual authentication)은 beta |

Linkerd는 2026년 12월 기준 공식 사이트에 2.20이 안내되어 있습니다. Cilium은 CNI로 이미 쓰고 있다면 따로 메시를 올리지 않고 L7 정책과 Gateway API를 쓸 수 있습니다. Istio ambient를 Cilium CNI 위에 올리는 구성도 흔합니다.

## 확인 명령

```bash
istioctl analyze -n rag                                  # 리소스 설정 오류 검사(없는 host, 겹치는 규칙 등)
istioctl proxy-status                                    # 각 프록시가 istiod의 최신 설정을 받았는지
istioctl proxy-config routes deploy/ingest-api -n rag    # 그 파드의 Envoy에 실제로 들어간 라우팅
kubectl -n rag get virtualservice,destinationrule,httproute,peerauthentication,authorizationpolicy
istioctl ztunnel-config workloads                        # ambient: ztunnel이 아는 워크로드와 프로토콜(HBONE 여부)
```

규칙을 적용했는데 효과가 없으면 `istioctl analyze`부터 돌립니다. VirtualService의 `hosts`가 Service 이름과 다르거나, sidecar가 주입되지 않은 파드(재시작을 안 함)인 경우가 가장 흔합니다.

## 정리

1. 서비스 메시는 서비스 사이 통신의 공통 기능을 프록시로 옮긴 층
   - 재시도·타임아웃·mTLS·접근 제어·지표를 앱 코드 밖에서 한 번에 정함
   - control plane(istiod)이 설정과 인증서를 내려 주고, data plane(프록시)이 요청을 처리
2. data plane은 sidecar 또는 ambient
   - sidecar: 파드마다 Envoy. 1.27부터 native sidecar가 기본. 넣고 빼려면 파드 재생성
   - ambient: 노드마다 ztunnel(L4) + 필요한 곳에만 waypoint(L7). 1.24에 GA, 단일 클러스터 Stable
3. 트래픽 규칙은 Gateway API(HTTPRoute)가 앞으로의 기본 방향
   - ambient waypoint는 Gateway API로 설정. 장애 주입처럼 Gateway API에 없는 기능은 VirtualService
   - 요청 단위 가중치라 파드 수와 상관없이 90/10, 99/1을 만듦
4. 기본값은 타임아웃 없음, 재시도 2회(연결 실패류만)
   - 템플릿 타임아웃·재시도가 1200초 POST에 걸리면 504와 중복 처리. 그런 경로는 timeout을 앱보다 길게, 재시도는 0
   - 재시도는 멱등한 짧은 요청에만
5. mTLS는 PERMISSIVE(기본)에서 평문 요청이 0인 것을 확인한 뒤 STRICT
   - AuthorizationPolicy는 ServiceAccount 신원 기준. ambient에서 L7 조건은 waypoint가 있어야 동작
6. 비용과 판단
   - sidecar requests 100m·128Mi × 파드 수. 200파드면 20 vCPU·25GiB 예약, ambient는 노드 수에 비례
   - 서비스가 적고 한 팀이면 공용 클라이언트 + NetworkPolicy가 단순

## 퀴즈

<Quiz items={[
  {ask: 'VirtualService에 timeout 90s, retries {attempts: 2, perTryTimeout: 40s, retryOn: 5xx}를 걸었습니다. 받는 쪽 앱이 모든 요청에 60초 걸린다면 앱은 이 요청 하나를 몇 번 받고, 보낸 쪽은 몇 초에 결과를 받습니까?', opts: ['1번, 60초에 성공', '3번, 90초에 504', '3번, 120초에 504'], ans: 1, why: '0초에 시도 1, 40초에 시도 1 포기 후 시도 2, 80초에 시도 2 포기 후 시도 3을 보냅니다. 90초에 전체 timeout이 끝나 504를 돌려줍니다. 앱은 0·40·80초에 같은 요청을 세 번 받아 각각 60초씩 처리합니다. perTryTimeout이 앱 처리 시간보다 짧으면 재시도는 성공 기회 없이 부하만 늘립니다.'},
  {ask: 'ambient 모드의 namespace rag에 waypoint 없이 "principals가 ingest-api이고 paths가 /agent/v2/api/*인 요청만 ALLOW"하는 AuthorizationPolicy를 agent-api에 걸었습니다. ingest-api의 요청은 어떻게 됩니까?', opts: ['허용된다', '경로 조건만 무시되고 ingest-api의 모든 요청이 허용된다', '거절된다'], ans: 2, why: 'ztunnel은 L4만 보므로 paths 같은 L7 조건이 든 규칙을 건너뜁니다. 그러면 어느 ALLOW 규칙에도 맞지 않고, ALLOW 정책이 걸린 워크로드에서 맞지 않는 요청은 거절됩니다. L7 조건을 쓰려면 waypoint를 두고 정책을 waypoint에 붙여야 합니다.'},
  {ask: '노드 20대, 파드 400개인 클러스터에 sidecar 모드를 기본 설정으로 넣으면 sidecar가 예약하는 메모리는 대략 얼마입니까? (sidecar requests 128Mi)', opts: ['약 2.5GiB', '약 10GiB', '약 50GiB'], ans: 2, why: '400 × 128Mi = 51,200Mi = 50GiB입니다. requests는 실제 사용과 상관없이 스케줄러가 떼어 두는 양이라 그만큼 다른 파드가 들어갈 자리가 줄어듭니다. ambient라면 ztunnel 20개 × 512Mi = 10GiB에 waypoint 몇 개가 더해집니다.'},
]} />

## 영상으로 보기

- [Istio & Service Mesh - simply explained in 15 mins](https://www.youtube.com/watch?v=16fgzklcF7Y): TechWorld with Nana, 약 16분, 영어

<details>
<summary>더 깊이: HBONE과 xDS, 타임아웃의 다른 층, 업그레이드, 참고한 공식 문서</summary>

**HBONE.** ambient 모드에서 ztunnel끼리, ztunnel과 waypoint 사이는 HBONE(HTTP-Based Overlay Network Environment)이라는 터널로 통신합니다. 원래의 TCP 연결을 mTLS 위의 HTTP/2 CONNECT 안에 실어 포트 15008로 보냅니다. 앱의 연결 하나가 터널 안의 스트림 하나가 되므로 노드 사이 연결 수가 줄고, 보낸 쪽 신원이 인증서로 함께 전달됩니다.

**xDS.** istiod가 Envoy에 설정을 내려 주는 프로토콜이 xDS입니다. Listener(LDS), Route(RDS), Cluster(CDS), Endpoint(EDS), Secret(SDS)을 따로 밀어 줍니다. `istioctl proxy-config listeners|routes|clusters|endpoints|secret`이 각각을 보여 줍니다. VirtualService 하나를 바꾸면 그 host를 쓰는 모든 프록시에 RDS가 다시 나가므로, 서비스가 많은 클러스터에서 sidecar 리소스(`Sidecar` CRD)로 각 프록시가 받을 범위를 좁히면 istiod CPU와 프록시 메모리가 줄어듭니다.

**타임아웃의 다른 층.** VirtualService의 `timeout`은 요청 전체 시간입니다. Envoy에는 이 밖에 연결이 아무것도 주고받지 않는 시간을 재는 idle 타임아웃이 여러 층 있습니다(HTTP 연결 idle, 스트림 idle). 1200초 동안 응답 바이트를 한 번도 보내지 않는 요청이라면 route timeout을 늘린 뒤에도 이쪽에서 끊길 수 있습니다. 기본값은 Istio 버전과 메시 설정, 게이트웨이 구현에 따라 다르므로 `istioctl proxy-config listeners ... -o json`으로 실제 값을 확인합니다. DestinationRule의 `connectionPool.http.idleTimeout`, 외부 로드밸런서의 idle 타임아웃(클라우드 LB는 보통 수십 초에서 몇 분)도 같은 경로에 있습니다. 긴 동기 요청은 모든 층을 맞춰야 하니 요청을 비동기로 바꾸는 편이 낫습니다.

**업그레이드.** Istio는 대략 석 달마다 새 minor 버전을 내고, 각 버전은 출시 뒤 약 6개월 지원됩니다. 운영에서는 revision을 붙여 새 istiod를 옆에 띄우고(`istioctl install --set revision=1-32`) namespace label(`istio.io/rev=1-32`)을 바꿔 가며 옮기는 canary 업그레이드를 씁니다. ambient 모드에서 ztunnel은 노드의 모든 트래픽을 다루므로 ztunnel 업그레이드는 노드 단위로 파드를 비우고 진행하는 것이 안전합니다.

**워크로드 인증서.** istiod가 발급하는 워크로드 인증서의 기본 수명은 24시간이고, 프록시(istio-agent)가 만료 전에 새로 받아 교체합니다. 운영에서는 istiod의 자체 서명 루트 대신 회사 CA나 [cert-manager](./cert-manager.md)(istio-csr)로 중간 CA를 넣는 경우가 많습니다. 1.32에는 istiod가 자체 서명 CA로 물러서지 못하게 막는 `PILOT_DISABLE_SELF_SIGNED_CA` 설정이 생겼습니다.

**멀티 클러스터 ambient 상태.** 1.27 alpha → 1.29 beta를 거쳐, 2026년 11월 KubeCon North America에서 Istio 프로젝트가 multi-network GA를 발표했습니다(CNCF 블로그, 2026-11-10). istio.io의 설치 문서는 이 페이지를 쓰는 시점에 beta로 적혀 있습니다.

참고한 공식 문서 (2026년 12월 기준, Istio 1.32)

- Announcing Istio 1.32.0(출시일, 지원 쿠버네티스 버전): https://istio.io/latest/news/releases/1.32.x/announcing-1.32/
- Sidecar or ambient?(모드 비교, 상태, 제한): https://istio.io/latest/docs/overview/dataplane-modes/
- Ambient mode overview(ztunnel, waypoint): https://istio.io/latest/docs/ambient/overview/
- Istio ambient mode reaches GA(1.24 GA): https://istio.io/latest/blog/2024/ambient-reaches-ga/
- Ambient L7 features(waypoint는 Gateway API로 설정, VirtualService는 alpha): https://istio.io/latest/docs/ambient/usage/l7-features/
- Ambient L4 policy(ztunnel의 L7 규칙 처리): https://istio.io/latest/docs/ambient/usage/l4-policy/
- Install ambient multicluster(beta 표기): https://istio.io/latest/docs/ambient/install/multicluster/
- Kubernetes Gateway API(기본 API로 삼을 계획): https://istio.io/latest/docs/tasks/traffic-management/ingress/gateway-api/
- Traffic Management 개념(기본 재시도 2회, 타임아웃 꺼짐, 장애 주입): https://istio.io/latest/docs/concepts/traffic-management/
- Request Timeouts: https://istio.io/latest/docs/tasks/traffic-management/request-timeouts/
- Virtual Service 레퍼런스(HTTPRetry 기본값, retryOn, perTryTimeout): https://istio.io/latest/docs/reference/config/networking/virtual-service/
- Destination Rule 레퍼런스(connectionPool, outlierDetection): https://istio.io/latest/docs/reference/config/networking/destination-rule/
- Security 개념(PERMISSIVE 기본, 정책 평가 순서): https://istio.io/latest/docs/concepts/security/
- Istio Standard Metrics: https://istio.io/latest/docs/reference/config/metrics/
- Performance and Scalability(벤치마크 수치): https://istio.io/latest/docs/ops/deployment/performance-and-scalability/
- Architecture(istiod 역할): https://istio.io/latest/docs/ops/deployment/architecture/
- Istio 1.27 change notes(native sidecar 기본값): https://istio.io/latest/news/releases/1.27.x/announcing-1.27/change-notes/
- istio-discovery·ztunnel Helm values(release-1.32 브랜치, sidecar·waypoint·ztunnel 기본 requests): https://github.com/istio/istio/tree/release-1.32/manifests/charts
- CNCF 블로그, Istio multi-network GA 발표(2026-11-10): https://www.cncf.io/blog/2026/11/10/istio-enables-global-availability-for-all-workloads-traditional-agentic-and-beyond/
- CNCF 커리큘럼(CKA·CKAD 범위, CKS의 Pod-to-Pod encryption, ICA): https://github.com/cncf/curriculum
- Linkerd overview: https://linkerd.io/2/overview/
- Cilium Service Mesh: https://docs.cilium.io/en/stable/network/servicemesh/

</details>
