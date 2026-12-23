---
title: Ingress와 Gateway API (Ingress, Gateway API)
sidebar_position: 8
sidebar_custom_props:
  short: Ingress·Gateway
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import IngressGatewayEntry from '@site/src/components/viz/infra/cluster/IngressGatewayEntry';
import IngressGatewayRoles from '@site/src/components/viz/infra/cluster/IngressGatewayRoles';
import Term from '@site/src/components/Term';

<Term>Ingress</Term>와 <Term>Gateway API</Term>는 클러스터 밖에서 들어오는 HTTP(S) 요청을 호스트 이름과 경로에 따라 알맞은 Service로 보내는 규칙을 적는 API입니다. 규칙만 적는 객체라서 그 규칙을 읽고 실제로 요청을 받아 넘기는 프록시(컨트롤러)가 클러스터에 따로 있어야 합니다. 예제에서는 외부 EAI 서버가 `https://ingest.example.com`으로 ingest-api에 문서를 보내고, 운영자가 `https://ops.example.com/agent/...`로 agent-api를 확인하는 입구가 여기에 해당합니다. Ingress API는 기능 추가가 멈췄고 쿠버네티스는 새로 시작한다면 Gateway API를 권합니다. 2026년 12월 기준이고 쿠버네티스 v1.37, Gateway API v1.7.0으로 확인했습니다.

이런 상황에서 쓰입니다.

- **외부에 API 열기**: 외부 시스템에 알려 줄 주소(도메인, 경로)와 HTTPS 인증서를 정합니다.
- **입구 하나에 여러 서비스**: 로드밸런서 하나로 호스트와 경로에 따라 여러 Service에 나눠 보냅니다.
- **컨트롤러 교체**: 2026년 3월에 은퇴한 Ingress NGINX를 쓰고 있다면 다른 컨트롤러나 Gateway API로 옮겨야 합니다.
- **카나리 배포**: Gateway API의 가중치로 새 버전에 요청 일부만 보냅니다.
- **CKA·CKAD 시험**: Ingress 작성은 두 시험 모두, Gateway API는 CKA 범위입니다.

## 한계

ingest-api를 외부 EAI 서버에 열어야 합니다. [서비스](../kubernetes/service.md)에서 본 대로 Service의 type을 `LoadBalancer`로 바꾸면 외부 IP가 생기고 접근은 됩니다. 운영자가 agent-api도 밖에서 보고 싶다고 해서 같은 방법으로 열면, 아래 그림 위쪽처럼 됩니다.

<IngressGatewayEntry />

Service 하나마다 로드밸런서와 외부 IP가 하나씩 생깁니다. 클라우드라면 로드밸런서마다 요금이 붙고 온프렘이라면 방화벽에 열 IP와 포트가 늘어납니다. 더 큰 문제는 로드밸런서가 TCP 연결만 넘긴다는 점입니다. HTTPS 인증서를 처리하는 곳이 없으니 앱마다 인증서를 들고 TLS를 직접 풀어야 하고 `ingest.example.com`과 `ops.example.com`처럼 이름으로 나누거나 `/agent` 같은 경로로 나눌 수도 없습니다.

그림 아래쪽은 로드밸런서 하나 뒤에 HTTP 프록시를 두는 방식입니다. 프록시가 TLS를 한곳에서 풀고, 요청의 Host 헤더와 경로를 보고 Service를 고릅니다. 이 프록시가 Ingress 컨트롤러(또는 Gateway 구현)이고 어느 요청을 어디로 보낼지 적는 API가 Ingress와 Gateway API입니다.

## 외부 요청이 파드까지 가는 길

그림 아래쪽의 길을 숫자로 따라갑니다. EAI 서버(198.51.100.7)가 `https://ingest.example.com/...`으로 문서를 보냅니다.

1. **DNS**: `ingest.example.com`은 로드밸런서 IP `203.0.113.20`으로 풀립니다. 이 DNS 레코드는 클러스터 밖에서 따로 등록합니다.
2. **로드밸런서**: `203.0.113.20:443`으로 들어온 TCP 연결을 노드로 넘깁니다. 이 로드밸런서는 컨트롤러의 Service(`type: LoadBalancer`)가 받은 것입니다. 클라우드가 없는 온프렘에서는 MetalLB 같은 구현이나, NodePort 앞에 둔 별도 L4 장비가 이 자리를 맡습니다.
3. **컨트롤러 파드**: 컨트롤러 파드(예: 10.244.1.20)가 연결을 받아 인증서로 TLS를 풉니다. 이것을 <Term>TLS 종료</Term>라고 합니다.
4. **규칙 고르기**: 요청의 Host 헤더가 `ingest.example.com`이므로 규칙에 따라 Service ingest-api를 고릅니다.
5. **파드로**: 대부분의 컨트롤러는 Service의 EndpointSlice를 읽어 파드 IP(10.244.2.8:18083)로 바로 보냅니다. 컨트롤러에서 파드까지는 평문 HTTP입니다.

ingest-api가 보는 보낸 쪽 IP는 EAI 서버가 아니라 컨트롤러 파드의 IP입니다. 원래 클라이언트 IP는 컨트롤러가 붙여 주는 `X-Forwarded-For` 헤더로 봅니다. [NetworkPolicy](./network-policy.md)로 ingest-api의 ingress를 좁힐 때 EAI의 IP가 아니라 컨트롤러 namespace를 열어야 하는 이유입니다. 컨트롤러 자신이 원래 IP를 받으려면 컨트롤러 Service에 `externalTrafficPolicy: Local`을 줍니다.

## Ingress: 규칙과 IngressClass

Ingress는 쿠버네티스 v1.19부터 GA인 API로 `networking.k8s.io/v1`에 있습니다. 규칙 객체(Ingress)와 그 규칙을 어떤 컨트롤러가 맡을지 정하는 객체(<Term>IngressClass</Term>)로 이루어집니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: IngressClass
metadata:
  name: public
  annotations:
    ingressclass.kubernetes.io/is-default-class: "true"   # ingressClassName을 비운 Ingress가 받을 기본값
spec:
  controller: example.com/ingress-controller   # 컨트롤러마다 정해진 값. 보통 설치할 때 함께 생김
```

IngressClass는 대개 컨트롤러를 설치할 때 함께 만들어지므로 직접 쓸 일은 적고 `kubectl get ingressclass`로 이름만 확인합니다. 예제의 두 입구를 Ingress 하나로 적으면 이렇습니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: {name: rag-api, namespace: rag}
spec:
  ingressClassName: public
  tls:
    - hosts: [ingest.example.com, ops.example.com]
      secretName: rag-api-tls           # 같은 namespace(rag)의 TLS Secret
  rules:
    - host: ingest.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service: {name: ingest-api, port: {number: 18083}}
    - host: ops.example.com
      http:
        paths:
          - path: /agent
            pathType: Prefix
            backend:
              service: {name: agent-api, port: {number: 18081}}
```

- **`ingressClassName`**: 어느 IngressClass(컨트롤러)가 맡을지입니다. 비우면 기본 IngressClass가 붙고 기본이 없으면 어느 컨트롤러도 처리하지 않을 수 있습니다. 기본으로 표시된 IngressClass가 둘 이상이면 이름을 비운 Ingress는 아예 만들어지지 않습니다.
- **`rules[].host`**: 요청의 Host 헤더와 맞춥니다. `*.example.com`처럼 와일드카드를 쓰면 점 하나 깊이(`a.example.com`)만 맞고 `a.b.example.com`이나 `example.com`은 맞지 않습니다.
- **`paths[].backend.service.port`**: Service의 port입니다. 파드 포트가 아닙니다. 번호(`number`)나 이름(`name`)으로 적습니다.
- **`tls`**: 이 호스트들을 HTTPS로 받고 `secretName`의 인증서로 TLS를 풉니다. Ingress의 TLS는 443 하나만 지원합니다.

`agent-api`의 경로는 `/agent/v2/api/ingest`처럼 `/agent`로 시작하므로 Ingress가 경로를 바꾸지 않아도 그대로 맞습니다. 앱의 경로와 바깥 경로가 다를 때 경로를 바꿔 넘기는 기능(rewrite)은 Ingress 표준에 없어서 컨트롤러마다 다른 annotation으로 적습니다. 컨트롤러를 바꾸면 이런 annotation을 모두 다시 써야 합니다.

### pathType

`pathType`은 반드시 적어야 하고 셋 중 하나입니다.

| pathType | 규칙 | 요청 | 맞나 |
| --- | --- | --- | --- |
| `Prefix` | `/agent` | `/agent`, `/agent/`, `/agent/v2/api/ingest` | 맞음 |
| `Prefix` | `/agent` | `/agentx` | 안 맞음. `/`로 나눈 칸 단위로 비교 |
| `Exact` | `/health` | `/health` | 맞음 |
| `Exact` | `/health` | `/health/` | 안 맞음 |
| `ImplementationSpecific` | | | 컨트롤러 마음대로 |

여러 경로가 맞으면 가장 긴 경로가 이기고 길이가 같으면 `Exact`가 `Prefix`보다 먼저입니다. 예를 들어 `/`(Prefix)와 `/agent`(Prefix)가 함께 있으면 `/agent/v2`는 더 긴 `/agent` 쪽으로 갑니다.

### TLS Secret과 cert-manager

TLS Secret은 type이 `kubernetes.io/tls`이고 키 이름이 `tls.crt`, `tls.key`로 정해져 있습니다. Ingress와 **같은 namespace**에 있어야 합니다.

```bash
kubectl -n rag create secret tls rag-api-tls --cert=rag-api.crt --key=rag-api.key
```

인증서에는 `ingest.example.com`과 `ops.example.com`이 이름(SAN)으로 들어 있어야 합니다. 인증서는 만료되므로 손으로 넣으면 언젠가 갱신을 잊습니다. 실무에서는 [cert-manager](../ecosystem/cert-manager.md)가 인증서를 발급·갱신해 같은 이름의 Secret에 넣게 합니다.

## 컨트롤러 고르기와 Ingress NGINX 은퇴

Ingress 객체만 만들면 아무 일도 일어나지 않습니다. 쿠버네티스 본체에는 Ingress 컨트롤러가 없어서 하나를 골라 설치해야 합니다. 클라우드의 로드밸런서를 직접 설정하는 것(AWS Load Balancer Controller, GKE의 컨트롤러 등), 클러스터 안에 프록시를 띄우는 것(Envoy 기반의 Contour·Envoy Gateway·Istio, Traefik, HAProxy, Kong, Cilium 등)으로 나뉩니다. 목록은 공식 문서의 Ingress 컨트롤러 페이지와 Gateway API 구현 목록에 있습니다.

오랫동안 가장 많이 쓰인 것은 쿠버네티스 프로젝트가 직접 관리하던 **Ingress NGINX**(`kubernetes/ingress-nginx`)였습니다. 공식 블로그의 발표는 이렇습니다.

- **2025년 11월 11일**: SIG Network와 보안 대응 위원회가 Ingress NGINX의 은퇴를 발표했습니다. 2026년 3월까지만 최선을 다한 유지보수를 하고 그 뒤에는 새 릴리스, 버그 수정, 보안 수정이 없습니다. 이유는 오랫동안 한두 명이 여가 시간에 유지보수해 온 인력 부족과, `snippets` annotation처럼 임의의 NGINX 설정을 넣게 해 주던 유연함이 보안 문제가 된 것입니다.
- **2026년 1월 29일**: 운영위원회와 보안 대응 위원회가 공동 성명을 냈습니다. 클라우드 네이티브 환경의 절반 정도가 Ingress NGINX에 의존한다는 조사를 인용하며 은퇴 후에도 계속 쓰면 공격에 노출된다고 경고했습니다.
- **2026년 3월**: 은퇴. 저장소는 읽기 전용으로 남고 이미 설치된 것은 계속 동작하며 Helm 차트와 이미지도 남아 있습니다. 동작한다는 것이 문제입니다. 일부러 확인하지 않으면 영향을 받는지 모른 채 쓰게 됩니다.

쓰고 있는지는 이렇게 확인합니다.

```bash
kubectl get pods --all-namespaces --selector app.kubernetes.io/name=ingress-nginx
```

이름이 비슷한 F5의 **NGINX Ingress Controller**는 다른 프로젝트입니다. 둘 다 NGINX를 쓰지만 은퇴한 것은 쿠버네티스 커뮤니티의 Ingress NGINX입니다.

옮길 곳은 두 가지입니다. Ingress를 계속 쓰면서 다른 Ingress 컨트롤러로 바꾸거나, Gateway API로 옮깁니다. 어느 쪽이든 Ingress NGINX 전용 annotation(rewrite, 정규식 경로, 타임아웃 등)은 그대로 옮겨지지 않습니다. 공식 블로그는 옮기기 전에 알아 둘 Ingress NGINX의 동작을 꼽습니다. 정규식 경로가 접두어 일치이면서 대소문자를 가리지 않는 점, 끝에 `/`가 없는 요청을 `/`를 붙인 주소로 리다이렉트하는 점, URL을 정규화하는 점 등입니다. 새 컨트롤러가 이런 동작을 따라 하지 않으면 YAML은 맞게 옮겨도 요청 일부가 404가 됩니다.

## Gateway API

Gateway API는 Ingress의 후속으로 SIG Network가 만든 API입니다. 쿠버네티스 본체에 들어 있지 않고 CRD로 따로 설치합니다. 구현(컨트롤러)이 설치하면서 함께 깔아 주기도 하고 직접 깔 수도 있습니다.

```bash
kubectl apply --server-side -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v1.7.0/standard-install.yaml
kubectl get crd | grep gateway.networking.k8s.io
```

Ingress와 가장 큰 차이는 설정을 역할별 객체로 나눈다는 점입니다. 아래 그림의 오른쪽이 Gateway API의 세 객체입니다.

<IngressGatewayRoles />

- **<Term>GatewayClass</Term>**: 어떤 구현이 Gateway를 맡을지 정합니다. 클러스터 전체에 하나씩 있고 보통 구현을 설치하면 생깁니다. IngressClass에 해당합니다. 맡는 사람은 인프라 제공자입니다.
- **<Term>Gateway</Term>**: 입구 하나입니다. 리스너(포트, 프로토콜, 호스트 이름), TLS 인증서, 어느 namespace의 Route를 받을지를 적습니다. 클러스터 운영자가 공용 namespace에 둡니다.
- **<Term>HTTPRoute</Term>**: 앱 팀이 자기 namespace에 만드는 라우팅 규칙입니다. 붙을 Gateway, 호스트 이름, 경로·헤더 조건, 보낼 Service를 적습니다.

운영자가 만드는 Gateway부터 봅니다. `gateway-infra` namespace에 `*.example.com`용 HTTPS 입구를 열고 `gateway-access: public` label이 붙은 namespace의 Route만 받습니다.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: {name: public, namespace: gateway-infra}
spec:
  gatewayClassName: example-gc          # kubectl get gatewayclass 로 본 이름
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
      hostname: "*.example.com"
      tls:
        mode: Terminate                 # 여기서 TLS를 푼다
        certificateRefs:
          - {kind: Secret, name: wildcard-example-com}   # gateway-infra의 Secret
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels: {gateway-access: public}
```

```bash
kubectl label ns rag gateway-access=public
```

`allowedRoutes`를 적지 않으면 Gateway는 **같은 namespace의 Route만** 받습니다. 앱이 다른 namespace에 있으면 이 칸을 꼭 적어야 합니다.

앱 팀은 rag에 HTTPRoute를 만듭니다.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: ingest-api, namespace: rag}
spec:
  parentRefs:
    - {name: public, namespace: gateway-infra, sectionName: https}
  hostnames: ["ingest.example.com"]
  rules:
    - matches:
        - path: {type: PathPrefix, value: /}
      backendRefs:
        - {name: ingest-api, port: 18083}
```

HTTPRoute가 `parentRefs`로 Gateway를 가리키고 Gateway가 `allowedRoutes`로 rag를 받아 줘야 연결됩니다. 한쪽만 원해서는 붙지 않는 구조라 앱 팀이 아무 Gateway에나 Route를 붙이거나 운영자가 앱 팀 모르게 트래픽을 끌어가는 일이 막힙니다. 붙었는지는 Route의 상태로 봅니다.

```text
$ kubectl -n rag describe httproute ingest-api
Status:
  Parents:
    Conditions:
      Type: Accepted       Status: True     # Gateway가 받아 줌
      Type: ResolvedRefs   Status: True     # backendRefs의 Service를 찾음
    Parent Ref:
      Name: public
      Namespace: gateway-infra
```

`Accepted`가 False면 `allowedRoutes`나 hostnames가 리스너와 안 맞는 것이고 `ResolvedRefs`가 False면 Service 이름이나 포트가 틀린 것입니다.

namespace를 넘는 참조가 하나 더 있습니다. HTTPRoute가 **다른 namespace의 Service**로 보내거나 Gateway가 **다른 namespace의 Secret**을 인증서로 쓰려면, 참조당하는 쪽 namespace에 그것을 허락하는 <Term>ReferenceGrant</Term>를 만들어야 합니다. 위 예처럼 Route와 Service가 같은 namespace, Gateway와 Secret이 같은 namespace면 필요 없습니다.

### 가중치로 나눠 보내기

ingest-api의 새 버전을 `ingest-api-v2` Deployment와 Service로 따로 띄우고 요청 일부만 보내 봅니다.

```yaml
  rules:
    - matches:
        - path: {type: PathPrefix, value: /}
      backendRefs:
        - {name: ingest-api,    port: 18083, weight: 90}
        - {name: ingest-api-v2, port: 18083, weight: 10}
```

`weight`는 퍼센트가 아니라 비율입니다. 한 규칙 안 weight의 합이 분모가 되어 v2는 10 / (90 + 10) = 10%를 받습니다. `weight: 9`와 `weight: 1`로 적어도 같습니다. 요청 1,000건이면 대략 100건이 v2로 갑니다. weight를 적지 않으면 1이고 backendRef가 하나면 weight와 상관없이 모든 요청을 받습니다. 문제가 생기면 v2의 weight를 0으로 바꿔 바로 되돌립니다.

사내 테스터만 먼저 v2로 보내려면 `matches`에 `headers: [{name: x-canary, value: "true"}]` 조건을 단 규칙을 하나 더 만들어 그 규칙의 backendRef를 v2로 둡니다. 조건이 더 구체적인 규칙이 먼저 적용됩니다. Ingress에서는 이런 헤더 매칭과 가중치가 표준에 없어 컨트롤러별 annotation으로만 할 수 있었습니다. 단계적으로 weight를 올리고 지표를 보며 자동으로 되돌리는 일은 [Argo Rollouts](../ecosystem/argo-rollouts.md)가 이 weight를 조절하는 방식으로 합니다. 배포 방식 자체는 [배포 전략](../workloads/deployment-strategies.md)에서 다룹니다.

### 버전과 GA 범위

Gateway API는 쿠버네티스와 따로 릴리스합니다. 2026년 12월 기준 최신은 v1.7.0(2026년 10월 29일)입니다. 기능은 두 채널로 나뉩니다. Standard 채널은 GA·beta 기능만 담고 Experimental 채널은 실험 기능까지 담습니다.

| 종류 | Standard(GA)가 된 버전 |
| --- | --- |
| GatewayClass, Gateway, HTTPRoute | v1.0 (2023년 10월) |
| GRPCRoute | v1.1 |
| BackendTLSPolicy(게이트웨이에서 파드까지 TLS) | v1.4 (2025년 10월) |
| ReferenceGrant, TLSRoute, ListenerSet | v1.5 (2026년 2월) |
| TCPRoute, UDPRoute | v1.6 (2026년 6월) |
| HTTPRoute 재시도(retry) | v1.7 (2026년 10월) |

구현마다 지원하는 기능 범위가 다르므로, GatewayClass의 `status.supportedFeatures`나 구현의 적합성(conformance) 보고서를 보고 고릅니다.

| | Ingress | Gateway API |
| --- | --- | --- |
| 상태 | GA, 동결(기능 추가 없음, 제거 계획도 없음) | 쿠버네티스 권장. CRD로 설치 |
| 객체 | Ingress, IngressClass | GatewayClass, Gateway, HTTPRoute 등 |
| 프로토콜 | HTTP, HTTPS(443 하나) | HTTP, HTTPS, gRPC, TLS, TCP, UDP |
| 헤더 매칭, 가중치, 경로 바꾸기, 리다이렉트 | 컨트롤러별 annotation | 표준 필드(`matches`, `weight`, `filters`) |
| 역할 나누기 | 객체 하나 | 역할별 객체, namespace를 넘는 연결은 양쪽 동의 |

## Ingress에서 옮기기: ingress2gateway

SIG Network가 만든 <Term>ingress2gateway</Term>가 Ingress와 컨트롤러별 annotation을 Gateway API 객체로 바꿔 줍니다. 2026년 3월 20일에 1.0이 나왔고(Ingress NGINX annotation 30여 개 지원) 2026년 12월 기준 최신은 v1.2.0입니다.

```bash
go install github.com/kubernetes-sigs/ingress2gateway@v1.2.0   # 또는 brew install ingress2gateway
ingress2gateway print --namespace rag --providers=ingress-nginx > gwapi.yaml
```

옮기는 순서는 이렇게 잡습니다.

1. **변환하고 경고를 읽습니다.** 변환하지 못한 annotation은 경고로 나옵니다. 도구 이름처럼 한 번에 끝나는 일이 아니라, 옮길 수 없는 설정을 찾아 주는 보조 도구입니다.
2. **나란히 띄웁니다.** 새 Gateway를 만들면 새 외부 IP가 생깁니다. 기존 Ingress는 그대로 둔 채 `curl --resolve ingest.example.com:443:<새 IP> https://ingest.example.com/health`처럼 새 입구로 시험합니다.
3. **앞에서 본 동작 차이를 확인합니다.** 끝 슬래시, 대소문자, 정규식 경로처럼 Ingress NGINX가 몰래 해 주던 일이 새 구현에서도 되는지 실제 요청으로 봅니다.
4. **DNS를 바꿉니다.** `ingest.example.com`이 새 IP를 가리키게 하고 예전 IP로 오는 요청이 없어질 때까지 둘 다 유지합니다.
5. **옛 Ingress와 컨트롤러를 지웁니다.**

EAI 서버처럼 IP를 방화벽에 등록해 둔 외부 시스템이 있으면 새 IP를 미리 알려야 합니다. 입구 IP가 바뀌는 것이 전환에서 가장 시간이 걸리는 부분입니다.

## 시험에서는

CKA 커리큘럼(v1.37)의 "Services & Networking"에 "Use the Gateway API to manage Ingress traffic"과 "Know how to use Ingress controllers and Ingress resources"가, CKAD의 "Services and Networking"에 "Use Ingress rules to expose applications"가 있습니다. Gateway API는 CKA에만 명시되어 있습니다. 시험장에서는 이 명령들을 씁니다.

```bash
kubectl get ingressclass                                  # 쓸 수 있는 클래스 이름
kubectl -n rag create ingress rag-api --class=public \
  --rule="ingest.example.com/*=ingest-api:18083,tls=rag-api-tls" \
  --rule="ops.example.com/agent*=agent-api:18081" \
  --dry-run=client -o yaml > ing.yaml                     # 경로 끝 *는 Prefix, 없으면 Exact
kubectl explain ingress.spec.rules.http.paths
kubectl get gatewayclass,gateway -A
kubectl explain httproute.spec.rules.backendRefs          # Gateway API CRD도 explain이 됨
kubectl -n rag describe httproute ingest-api              # Accepted, ResolvedRefs
```

자주 틀리는 곳은 이렇습니다.

- **`pathType` 빠뜨림**: Ingress가 만들어지지 않습니다. `kubectl create ingress`로 뼈대를 만들면 자동으로 들어갑니다.
- **`--rule`의 `*`를 빠뜨림**: `ops.example.com/agent=...`는 `Exact`라서 `/agent/v2/...`가 맞지 않습니다.
- **backend port에 파드 포트를 적음**: Ingress와 HTTPRoute 모두 Service의 port를 적습니다.
- **TLS Secret을 다른 namespace에 만듦**: Ingress와 같은 namespace여야 합니다.
- **HTTPRoute의 `parentRefs`에 namespace를 안 적음**: Gateway가 다른 namespace에 있으면 Route와 같은 namespace에서 찾다가 못 찾습니다.
- **Gateway의 `allowedRoutes`를 잊음**: 기본은 같은 namespace만 받아서 Route가 `Accepted: False`로 남습니다.

## 정리

1. Service마다 LoadBalancer로 열면 IP·비용·인증서가 Service 수만큼 늘고, 이름·경로로 나눌 수 없음
2. 외부 요청의 길: DNS → 로드밸런서 → 컨트롤러 파드(TLS 종료, Host·경로로 고름) → Service의 파드
   - 앱이 보는 보낸 쪽 IP는 컨트롤러 파드. 원래 IP는 `X-Forwarded-For`
3. Ingress: IngressClass로 컨트롤러를 고르고 host·path·pathType·TLS Secret을 적음
   - pathType 필수(Prefix는 `/` 칸 단위, Exact는 정확히), TLS Secret은 같은 namespace
   - API는 GA지만 동결. 표준에 없는 기능은 컨트롤러별 annotation
4. Ingress NGINX는 2025년 11월 은퇴 발표, 2026년 3월 은퇴
   - 계속 동작하지만 보안 수정 없음. 다른 컨트롤러나 Gateway API로 옮김
5. Gateway API: GatewayClass(인프라) → Gateway(운영자) ← HTTPRoute(앱 팀)
   - 기본은 같은 namespace의 Route만 받음. 넘으려면 allowedRoutes, 다른 namespace의 Service·Secret은 ReferenceGrant
   - weight는 비율. 90과 10이면 10%
   - 2026년 12월 최신 v1.7.0. 핵심 객체는 v1.0부터 GA
6. 옮기기: ingress2gateway로 변환 → 나란히 띄워 시험 → DNS 전환 → 옛것 삭제

## 퀴즈

<Quiz items={[
  {ask: 'Ingress 규칙이 path: /agent, pathType: Prefix 하나뿐입니다. 다음 중 이 규칙에 맞지 않는 요청은?', opts: ['/agent/v2/api/ingest', '/agent/', '/agents/status'], ans: 2, why: 'Prefix는 /로 나눈 칸 단위로 비교합니다. /agents는 첫 칸이 agents라서 agent와 다릅니다. /agent/와 /agent/v2/...는 첫 칸이 agent라 맞습니다.'},
  {ask: 'HTTPRoute의 backendRefs에 ingest-api weight 3, ingest-api-v2 weight 1을 적었습니다. 요청 2,000건 중 v2로 가는 것은 대략 몇 건입니까?', opts: ['200건', '500건', '667건'], ans: 1, why: 'weight는 비율이라 합 4가 분모입니다. v2는 1/4 = 25%이므로 2,000 × 0.25 = 500건입니다.'},
  {ask: 'gateway-infra namespace의 Gateway(allowedRoutes를 적지 않음)에 rag namespace의 HTTPRoute를 parentRefs로 붙였는데 Accepted가 False입니다. 가장 알맞은 조치는?', opts: ['rag에 ReferenceGrant를 만든다', 'Gateway의 allowedRoutes로 rag namespace를 받게 한다', 'HTTPRoute를 Ingress로 바꾼다'], ans: 1, why: 'allowedRoutes를 비우면 Gateway는 같은 namespace(gateway-infra)의 Route만 받습니다. from: All이나 Selector로 rag를 받게 해야 합니다. ReferenceGrant는 다른 namespace의 Service나 Secret을 참조할 때 필요한 것입니다.'},
]} />

## 영상으로 보기

영상은 Ingress NGINX 은퇴와 Gateway API 확산 이전인 2021년에 나왔습니다. Ingress의 동작 방식 설명은 지금도 맞지만 컨트롤러 설치 부분은 지금 권장과 다릅니다.

- [[따배쿠] 8-1 Kubernetes Ingress 개념과 Ingress Controller 설치!](https://www.youtube.com/watch?v=y5-u4jtflic): TTABAE-LEARN, 약 25분

<details>
<summary>더 깊이: defaultBackend, TLS 방식들, 메시와 Gateway API, 참고한 공식 문서</summary>

**규칙에 안 맞는 요청**: Ingress에서 어떤 host·path에도 맞지 않는 요청은 `spec.defaultBackend`로 가고, 그것도 없으면 컨트롤러가 알아서 처리합니다(보통 404). Gateway API에서는 어떤 Route에도 맞지 않으면 404를 돌려주는 것이 규격입니다.

**Gateway의 TLS 방식**: 리스너 `protocol: HTTPS`와 `tls.mode: Terminate`는 Gateway에서 TLS를 풉니다. `protocol: TLS`와 `mode: Passthrough`는 풀지 않고 SNI(클라이언트가 처음에 보내는 호스트 이름)만 보고 TLSRoute로 파드에 그대로 넘겨, 파드가 직접 TLS를 풉니다. 게이트웨이에서 풀고 파드까지 다시 암호화하려면 BackendTLSPolicy를 씁니다.

**ListenerSet**: v1.5에서 GA가 된 ListenerSet은 리스너를 Gateway 밖의 객체로 떼어 붙입니다. 앱 팀이 자기 도메인과 인증서를 공용 Gateway에 직접 더하는 구성이 가능해집니다. 리스너가 64개를 넘는 큰 Gateway에서도 씁니다.

**Experimental 이름 분리**: v1.6부터 실험 기능은 `gateway.networking.x-k8s.io` API 그룹과 `X` 접두어(`XBackendTrafficPolicy` 등)를 쓰도록 바뀌어, 표준과 실험이 이름만 봐도 구분됩니다.

**서비스 메시와 Gateway API**: Gateway API는 바깥 입구(north-south)뿐 아니라 클러스터 안 서비스 사이 트래픽(east-west)에도 쓰입니다. HTTPRoute의 parentRefs에 Gateway 대신 Service를 적어 그 Service로 가는 요청의 규칙을 정하는 방식(GAMMA)으로, [Istio](../ecosystem/istio.md) 같은 메시가 지원합니다.

**IngressClass 매개변수**: IngressClass의 `spec.parameters`로 컨트롤러별 설정 객체를 가리킬 수 있고, 범위를 클러스터 전체나 namespace 하나로 정할 수 있습니다.

참고한 공식 문서 (2026년 12월 확인)

- Ingress(동결, pathType, TLS, IngressClass): https://kubernetes.io/docs/concepts/services-networking/ingress/
- Ingress 컨트롤러 목록: https://kubernetes.io/docs/concepts/services-networking/ingress-controllers/
- Gateway API 개념: https://kubernetes.io/docs/concepts/services-networking/gateway/
- Ingress NGINX 은퇴 발표(2025-11-11): https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/
- 운영위원회·보안 대응 위원회 성명(2026-01-29): https://kubernetes.io/blog/2026/01/29/ingress-nginx-statement/
- 옮기기 전에 알아 둘 Ingress NGINX 동작(2026-02-27): https://kubernetes.io/blog/2026/02/27/ingress-nginx-before-you-migrate/
- ingress2gateway 1.0(2026-03-20): https://kubernetes.io/blog/2026/03/20/ingress2gateway-1-0-release/ , 릴리스 https://github.com/kubernetes-sigs/ingress2gateway/releases
- Gateway API 설치, 가중치, TLS, 여러 namespace: https://gateway-api.sigs.k8s.io/guides/ , https://gateway-api.sigs.k8s.io/guides/user-guides/traffic-splitting/ , https://gateway-api.sigs.k8s.io/guides/user-guides/tls/ , https://gateway-api.sigs.k8s.io/guides/user-guides/multiple-ns/
- Gateway API 릴리스(v1.4~v1.7): https://kubernetes.io/blog/2025/11/06/gateway-api-v1-4/ , https://kubernetes.io/blog/2026/04/21/gateway-api-v1-5/ , https://kubernetes.io/blog/2026/08/03/gateway-api-v1-6-release/ , https://github.com/kubernetes-sigs/gateway-api/releases/tag/v1.7.0
- kubectl create ingress: https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_ingress/
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
