---
title: 서비스와 네트워킹 (Service)
sidebar_position: 8
sidebar_custom_props:
  short: 서비스
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ServicePodIpChange from '@site/src/components/viz/infra/ServicePodIpChange';
import ServicePortChain from '@site/src/components/viz/infra/ServicePortChain';
import Term from '@site/src/components/Term';

<Term>Service</Term>는 label로 고른 파드 묶음 앞에 바뀌지 않는 이름과 주소를 두는 객체입니다. 파드는 다시 뜰 때마다 IP가 바뀌지만 Service의 이름과 주소는 그대로라서 다른 프로그램은 Service만 알면 됩니다. 예제 매니페스트에서는 맨 끝의 `kind: Service` 부분이 여기에 해당합니다. ConfigMap의 `AGENT_API: http://agent-api:18081/...`에 적힌 `agent-api`도 파드 이름이 아니라 agent-api의 Service 이름입니다.

이런 상황에서 쓰입니다.

- **다른 서비스 부르기**: 설정에 파드 IP 대신 Service 이름을 적습니다.
- **포트 맞추기**: Service의 port와 targetPort, 컨테이너의 containerPort가 각각 무엇인지 알아야 연결 거부를 피합니다.
- **클러스터 밖에서 들어오기와 확인하기**: 외부 시스템이 API를 부를 길을 정하고, 운영 서버에서는 `kubectl port-forward`로 API를 확인합니다.
- **연결이 안 될 때**: Service가 요청을 넘길 파드 목록이 비어 있는지부터 봅니다.

## 문제점

ingest-api는 받은 문서를 덤프 파일로 쓴 뒤 agent-api를 불러 색인을 맡깁니다. agent-api 파드의 IP를 `kubectl get pods -o wide`로 확인해 `AGENT_API`에 `http://10.244.1.17:18081/...`로 적었다고 합시다. 처음에는 잘 됩니다. 아래 그림 위쪽은 그 뒤에 agent-api가 새 이미지로 배포됐을 때입니다.

<ServicePodIpChange />

[파드와 디플로이먼트](./pod-deployment.md)에서 본 것처럼 배포는 옛 파드를 고치지 않고 새 파드로 바꿉니다. 새 파드는 `10.244.2.31`처럼 다른 IP를 받습니다. ingest-api는 이 사실을 모르고 지워진 IP를 계속 부릅니다. 요청은 연결 시간 초과나 연결 거부로 끝납니다. 노드 장애로 파드가 다시 떠도 같은 일이 생깁니다. agent-api를 replicas 2로 늘리면 IP가 둘이라 어느 것을 적을지도 정할 수 없습니다.

부르는 쪽이 파드 목록을 따라가며 설정을 고칠 수는 없습니다. 파드가 바뀌어도 그대로인 주소 하나가 필요하고 그림 아래쪽의 Service가 그 역할을 합니다.

## Service: 고정 이름과 가상 IP

agent-api의 Service는 이렇게 생겼습니다.

```yaml
apiVersion: v1
kind: Service
metadata: {name: agent-api, namespace: rag}
spec:
  type: ClusterIP
  selector: {app: agent-api}                # 이 label이 붙은 파드에 요청을 나눈다
  ports: [{port: 18081, targetPort: 18081}]
```

이 객체를 만들면 쿠버네티스가 세 가지를 해 줍니다.

- **이름**: `agent-api`라는 이름을 클러스터 안의 DNS(이름을 IP로 바꿔 주는 서버)에 올립니다.
- **가상 IP**: <Term>ClusterIP</Term>라는 주소를 하나 줍니다. 예를 들어 `10.96.12.40`입니다. 이 IP는 Service를 지우기 전까지 바뀌지 않습니다. 이 IP에서 실제로 듣고 있는 프로세스는 없습니다. 노드마다 도는 <Term>kube-proxy</Term>가 이 IP로 가는 연결을 파드 IP 중 하나로 바꿔 보냅니다.
- **파드 목록**: selector `app: agent-api`에 맞는 파드 가운데 Ready인 것의 IP를 <Term>EndpointSlice</Term>라는 객체에 모아 둡니다. 파드가 새로 뜨거나 지워지면 컨트롤러가 이 목록을 고칩니다.

그래서 ingest-api가 `agent-api:18081`로 연결하면 DNS가 `10.96.12.40`을 돌려주고 kube-proxy가 그 연결을 지금 목록에 있는 파드 하나로 넘깁니다. agent-api를 다시 배포해도 바뀌는 것은 EndpointSlice의 목록뿐이고 ingest-api의 설정은 그대로입니다.

명령으로 보면 이렇습니다.

```text
$ kubectl -n rag get svc agent-api
NAME        TYPE        CLUSTER-IP    EXTERNAL-IP   PORT(S)     AGE
agent-api   ClusterIP   10.96.12.40   <none>        18081/TCP   12d

$ kubectl -n rag get endpointslice -l kubernetes.io/service-name=agent-api
NAME              ADDRESSTYPE   PORTS   ENDPOINTS                AGE
agent-api-8xk2p   IPv4          18081   10.244.2.31,10.244.3.8   12d
```

agent-api를 다시 배포한 뒤 두 명령을 또 실행하면 CLUSTER-IP는 같고 ENDPOINTS의 IP만 바뀌어 있습니다. EndpointSlice는 Service마다 컨트롤러가 만들고 `kubernetes.io/service-name` label을 붙이므로 위처럼 label로 찾습니다.

## 클러스터 DNS 이름

Service는 `<Service 이름>.<namespace>.svc.cluster.local` 꼴의 DNS 이름을 받습니다. namespace는 클러스터 안의 객체를 묶는 칸막이이고 예제는 모두 `rag`에 있습니다. 그래서 agent-api는 세 가지 이름으로 부를 수 있습니다.

| 이름 | 어디서 통하나 |
| --- | --- |
| `agent-api` | 같은 namespace(`rag`)의 파드에서만 |
| `agent-api.rag` | 클러스터 안 어느 namespace에서나 |
| `agent-api.rag.svc.cluster.local` | 어디서나. 이것이 정식 이름 |

짧은 이름이 통하는 이유는 파드의 `/etc/resolv.conf`에 있습니다. kubelet(노드마다 파드를 띄우는 프로그램)이 파드를 만들 때 이 파일에 검색 목록을 적어 줍니다. `rag` namespace의 파드라면 이렇습니다.

```text
search rag.svc.cluster.local svc.cluster.local cluster.local
```

이름에 점이 적으면 리졸버는 이 목록을 차례로 뒤에 붙여 찾아봅니다. `agent-api`는 첫 항목을 붙인 `agent-api.rag.svc.cluster.local`로 바로 찾아집니다. `agent-api.rag`는 첫 항목을 붙인 `agent-api.rag.rag.svc.cluster.local`이 없으니 둘째 항목을 붙인 `agent-api.rag.svc.cluster.local`로 찾아집니다.

namespace가 다르면 결과가 달라집니다. `batch` namespace의 파드가 `agent-api`를 부르면 첫 항목이 `batch.svc.cluster.local`이라 `agent-api.batch.svc.cluster.local`을 찾게 됩니다. 그런 Service는 없으니 이름을 찾지 못합니다. 이때는 `agent-api.rag`로 불러야 합니다. 예제의 `AGENT_API`가 짧은 이름으로 동작하는 것은 ingest-api와 agent-api가 같은 `rag`에 있어서입니다. 둘 중 하나를 다른 namespace로 옮기면 설정도 `agent-api.rag`로 고쳐야 합니다.

`cluster.local`은 기본값이고 클러스터를 만들 때 바꿀 수 있습니다. 설정에는 정식 이름보다 `agent-api`나 `agent-api.rag`를 적는 편이 클러스터를 옮길 때 덜 고칩니다.

## port, targetPort, containerPort

Service 하나에 포트 번호가 세 군데 나옵니다. 예제 ingest-api는 셋이 모두 18083이라 구분할 일이 없었지만 다르게 두면 각자의 역할이 보입니다. ingest-api Service의 port만 80으로 바꿔 봅니다. 부르는 쪽이 URL에 포트를 적지 않아도 되게 하려는 것입니다.

```yaml
# Service ingest-api
  ports: [{port: 80, targetPort: 18083}]
# Deployment ingest-api의 컨테이너
  ports: [{containerPort: 18083}]
```

이 설정에서 요청이 지나는 길을 그리면 아래 그림 위쪽과 같습니다.

<ServicePortChain />

- **port**: Service가 받는 번호입니다. 부르는 쪽 URL에 적는 번호이고 여기서는 80입니다. 그래서 다른 파드는 `http://ingest-api` 또는 `http://ingest-api.rag`로 부릅니다.
- **targetPort**: Service가 고른 파드로 넘길 때 쓰는 번호입니다. 여기서는 18083입니다. 적지 않으면 port와 같은 값이 됩니다.
- **containerPort**: 파드 spec에 "이 컨테이너는 이 포트를 쓴다"고 적어 두는 칸입니다. 대체로 기록용이고 실제로 연결을 받는 것은 18083에서 듣고 있는 gunicorn입니다.

그림 위쪽을 따라가면, 다른 파드가 `ingest-api:80`으로 연결하고 kube-proxy가 그 연결을 고른 파드의 `10.244.x.x:18083`으로 바꿔 보냅니다. 마지막으로 파드 안의 gunicorn이 18083에서 연결을 받습니다.

이 사슬에서 한 군데만 어긋나도 연결이 안 됩니다. 흔한 경우가 셋입니다.

- **targetPort까지 80으로 바꿨을 때**: 파드의 80번에서 듣는 프로세스가 없으니 연결이 거부됩니다. EndpointSlice에는 파드 IP가 멀쩡히 들어 있어서 더 헷갈립니다.
- **앱 포트만 바꿨을 때**: ConfigMap의 `API_PORT`를 18084로 바꾸고 Service는 그대로 18083이면 위와 같은 증상이 납니다.
- **port를 바꾸고 부르는 쪽을 안 고쳤을 때**: Service의 port를 80으로 바꿨는데 다른 설정에 아직 `ingest-api:18083`이 적혀 있으면, Service가 18083을 받지 않으니 연결되지 않습니다.

포트 번호를 두 곳에 따로 적는 실수를 줄이려면 containerPort에 이름을 붙이고 targetPort에서 이름으로 가리킵니다.

```yaml
# Deployment 컨테이너
  ports: [{name: http, containerPort: 18083}]
# Service
  ports: [{port: 80, targetPort: http}]
```

## Service 종류와 클러스터 밖에서 들어오는 길

ClusterIP는 클러스터 안에서만 접근할 수 있는 주소입니다. 외부 시스템(EAI)이 ingest-api로 문서를 보내려면 클러스터 밖에서 들어오는 길이 따로 있어야 합니다. Service의 `type`이 그 길을 정합니다.

| type | 접근할 수 있는 곳 | 예 |
| --- | --- | --- |
| <Term>ClusterIP</Term> (기본) | 클러스터 안의 파드에서만 | `http://ingest-api.rag:18083` |
| <Term>NodePort</Term> | 클러스터 밖에서 아무 노드 IP의 정해진 포트로. 포트는 기본 30000~32767 사이 | `http://노드IP:30083` |
| <Term>LoadBalancer</Term> | 외부 로드밸런서의 주소로. 클라우드나 별도 로드밸런서 구현이 있어야 함 | `http://203.0.113.10:18083` |

뒤의 종류는 앞의 것을 포함합니다. NodePort Service도 ClusterIP를 받고, LoadBalancer Service도 NodePort를 엽니다. NodePort로 바꾸면 이렇습니다.

```yaml
spec:
  type: NodePort
  selector: {app: ingest-api}
  ports: [{port: 18083, targetPort: 18083, nodePort: 30083}]   # nodePort를 비우면 범위 안에서 자동 배정
```

HTTP 서비스가 여러 개라면 Service마다 바깥 포트를 여는 대신 <Term>Ingress</Term>를 쓰기도 합니다. Ingress는 Service 종류가 아니라, HTTP 입구 하나에서 호스트 이름과 경로를 보고 어느 Service로 보낼지 정하는 규칙입니다. 규칙을 실제로 처리하는 Ingress controller가 클러스터에 깔려 있어야 동작합니다. 2026년 12월 기준으로 Ingress API는 더 이상 기능이 추가되지 않는 상태입니다. 쿠버네티스는 새로 만든다면 Gateway API를 권합니다.

어느 길을 쓸지는 보통 클러스터를 운영하는 쪽이 정합니다. 개발자는 내 Service가 어느 길에 연결되는지, 외부 시스템에 알려 줄 주소가 무엇인지를 확인해 두면 됩니다.

## port-forward로 확인하기

kubectl을 쓰는 운영 서버는 대개 클러스터의 파드 네트워크 밖에 있습니다. 그래서 거기서 `curl http://ingest-api.rag:18083/health`를 하면 이름도 못 찾고 ClusterIP로도 접근할 수 없습니다. 배포한 API를 바로 확인하고 싶을 때 쓰는 것이 <Term>port-forward</Term>입니다.

```bash
kubectl -n rag port-forward svc/ingest-api 18183:18083
# Forwarding from 127.0.0.1:18183 -> 18083
```

앞 번호 18183은 운영 서버 쪽에서 열리는 포트이고, 뒤 번호 18083은 Service의 port입니다. kubectl이 이 번호를 targetPort로 바꿔 파드에 연결합니다(Service port를 80으로 바꿨다면 `18183:80`). 명령은 끝나지 않고 계속 떠 있으니, 다른 터미널에서 확인합니다.

```bash
curl -s http://localhost:18183/health
```

운영 서버의 18083을 이미 다른 프로그램이 쓰고 있을 수도 있고 클러스터 포트와 내 쪽 포트를 헷갈리지 않으려고 앞 번호를 다르게 두었습니다.

편하지만 확인용일 뿐입니다. 그림 아래쪽에 그 이유가 있습니다.

- **터미널이 열려 있는 동안만 동작합니다.** Ctrl+C를 누르거나 SSH 연결이 끊기면 길도 닫힙니다. 외부 시스템에 이 주소를 알려 주면 안 됩니다.
- **파드 하나로만 갑니다.** `svc/ingest-api`라고 적어도 시작할 때 selector로 파드 하나를 고르고 그 파드에 고정됩니다. Service의 부하 분산을 거치지 않아서 replicas가 2면 한쪽 파드만 확인하게 됩니다. 그 파드가 배포로 바뀌면 연결이 끊어져 명령을 다시 실행해야 합니다.
- **내 컴퓨터에서만 열립니다.** 기본으로 `127.0.0.1`에만 열리므로 다른 서버에서는 이 포트로 들어올 수 없습니다.
- **API 서버를 거치는 터널입니다.** TCP만 되고 부하 테스트나 큰 파일 전송에는 맞지 않습니다.

## readiness와 Service

Service의 파드 목록에는 selector에 맞는 파드 중 Ready인 것만 들어갑니다. 파드의 readiness probe(요청을 받을 준비가 됐는지 주기적으로 묻는 검사)가 실패하면 컨트롤러가 그 파드의 IP를 EndpointSlice에서 뺍니다. 파드를 재시작하지는 않고 요청만 보내지 않습니다. 검사가 다시 성공하면 목록에 돌아옵니다.

이 동작 덕분에 롤링 업데이트 중에 막 뜬 새 파드는 준비가 끝나기 전까지 요청을 받지 않습니다. 반대로 모든 파드가 readiness에 실패하면 목록이 비어 Service로 가는 연결이 모두 실패합니다. 아래 selector 실수와 증상이 같으니, 목록이 비었으면 파드의 READY 칸도 함께 봅니다. probe를 어떻게 정하는지는 [상태 검사](./probes.md)에서 다룹니다.

## 흔한 실수: selector와 label이 안 맞을 때

Deployment의 파드 label을 `app: ingest-api-server`로 바꾸고 Service의 selector는 `app: ingest-api` 그대로 두었다고 합시다. Service는 오류 없이 만들어지지만 selector에 맞는 파드가 하나도 없습니다. 파드 목록이 비어 있으니 `ingest-api`로 가는 연결은 보통 바로 거부되거나 시간 초과로 끝납니다. 파드는 Running이고 로그도 깨끗해서 원인을 엉뚱한 곳에서 찾기 쉽습니다.

먼저 Service의 파드 목록을 봅니다.

```bash
kubectl -n rag get endpointslice -l kubernetes.io/service-name=ingest-api
# ENDPOINTS 칸이 <unset>이면 넘길 파드가 없다는 뜻

kubectl -n rag describe svc ingest-api             # Selector 줄 확인
kubectl -n rag get pods -l app=ingest-api          # 그 selector로 파드가 잡히는지
kubectl -n rag get pods --show-labels              # 파드에 실제로 붙은 label
```

결과에 따라 이렇게 나눠 봅니다.

1. **ENDPOINTS가 `<unset>`이고 selector로 잡히는 파드가 없다**: label 불일치입니다. Deployment의 selector는 만든 뒤 바꿀 수 없으니 보통 Service의 selector를 파드 label에 맞춥니다.
2. **ENDPOINTS가 `<unset>`이고 파드는 잡히는데 READY가 `0/1`이다**: readiness 실패입니다. probe 경로와 앱 로그를 봅니다.
3. **ENDPOINTS에 IP가 있는데 연결이 거부된다**: targetPort와 앱이 듣는 포트가 다릅니다.
4. **이름을 못 찾는다**: namespace가 다른 곳에서 짧은 이름으로 불렀는지 봅니다.

## 정리

1. 파드 IP는 다시 뜰 때마다 바뀌므로 다른 서비스는 Service 이름으로 부름
   - Service는 고정 이름, 고정 ClusterIP, selector로 고른 Ready 파드의 IP 목록(EndpointSlice)을 가짐
   - kube-proxy가 ClusterIP로 가는 연결을 목록 중 한 파드로 넘김
2. DNS 이름은 `이름.namespace.svc.cluster.local`
   - 같은 namespace면 `agent-api`, 다른 namespace에서는 `agent-api.rag`. 파드의 검색 목록이 짧은 이름을 채워 줌
3. port는 부르는 쪽 번호, targetPort는 파드로 넘기는 번호, containerPort는 기록
   - 실제로 듣는 앱 포트와 targetPort가 같아야 연결됨
4. ClusterIP는 클러스터 안에서만. 밖에서는 NodePort, LoadBalancer, Ingress(또는 Gateway API)
5. `kubectl port-forward`는 확인용
   - 터미널이 열려 있는 동안만, 파드 하나로만, 내 컴퓨터에서만
6. 연결이 안 되면 EndpointSlice부터
   - 비었으면 label 불일치나 readiness 실패, 차 있으면 targetPort

## 퀴즈

<Quiz items={[
  {ask: 'batch namespace에서 도는 작업 파드가 http://agent-api:18081 로 부르자 이름을 찾지 못했습니다. agent-api Service는 rag namespace에 있습니다. 어떻게 고칩니까?', opts: ['agent-api Service를 NodePort로 바꾼다', '주소를 http://agent-api.rag:18081 로 바꾼다', 'agent-api 파드 IP를 직접 적는다'], ans: 1, why: '짧은 이름에는 부르는 파드의 namespace가 붙어 agent-api.batch.svc.cluster.local을 찾게 되고, 그런 Service는 없습니다. agent-api.rag로 적으면 검색 목록의 svc.cluster.local이 붙어 agent-api.rag.svc.cluster.local로 찾아집니다. 파드 IP는 다시 뜨면 바뀝니다.'},
  {ask: 'ingest-api Service를 port 80, targetPort 80으로 바꿨습니다. gunicorn은 18083에서 듣습니다. EndpointSlice에는 파드 IP 2개가 들어 있는데 다른 파드에서 http://ingest-api.rag 로 부르면 연결이 거부됩니다. 원인은?', opts: ['파드가 readiness에 실패했다', 'targetPort가 앱이 듣는 18083과 다르다', 'namespace를 붙여서 불렀다'], ans: 1, why: 'EndpointSlice에 IP가 있으니 selector와 readiness는 문제가 없습니다. Service는 파드의 80번으로 넘기는데 거기서 듣는 프로세스가 없어 거부됩니다. targetPort를 18083으로 두면 port 80으로 받아 파드의 18083으로 넘깁니다.'},
  {ask: 'kubectl get endpointslice 결과 ingest-api의 ENDPOINTS가 <unset>입니다. 파드는 Running이고 READY는 1/1입니다. 가장 먼저 의심할 것은?', opts: ['Service의 selector가 파드 label과 맞지 않는다', 'targetPort가 틀렸다', 'port-forward를 실행하지 않았다'], ans: 0, why: '파드가 Ready인데 목록이 비었다면 Service가 그 파드를 고르지 못한 것입니다. describe svc의 Selector와 get pods --show-labels의 label을 비교합니다. targetPort가 틀리면 목록은 차 있는데 연결이 거부됩니다.'},
]} />

## 영상으로 보기

- [[따배쿠] 7-1. 쿠버네티스 Service 개념과 종류!](https://www.youtube.com/watch?v=5sKkIg7k8nw): TTABAE-LEARN, 약 23분

<details>
<summary>더 깊이: 연결 단위 분산, headless Service, ExternalName, 참고한 공식 문서</summary>

**요청이 아니라 연결을 나눕니다**: 기본 iptables 모드의 kube-proxy는 연결이 새로 맺어질 때 파드를 하나 고르고(세션 고정 설정이 없으면 무작위) 그 연결의 패킷은 계속 같은 파드로 보냅니다. HTTP keep-alive로 연결을 오래 재사용하는 클라이언트는 replicas를 늘려도 한 파드에만 요청을 보낼 수 있습니다. 요청 단위로 고르게 나누려면 클라이언트가 연결을 새로 맺게 하거나 L7 프록시를 둡니다.

**headless Service**: `clusterIP: None`으로 만들면 ClusterIP가 없고 kube-proxy도 관여하지 않습니다. DNS 이름이 Ready 파드들의 IP를 바로 돌려주어 부르는 쪽이 파드를 직접 고릅니다. 파드마다 고정 이름이 필요한 StatefulSet과 함께 씁니다.

**ExternalName**: selector 대신 `externalName: db.example.com`을 적으면 클러스터 DNS가 그 이름을 CNAME으로 돌려줍니다. 클러스터 밖 서비스를 클러스터 안 이름으로 부르고 싶을 때 씁니다. 프록시는 하지 않습니다.

**selector 없는 Service**: selector를 비우면 EndpointSlice를 컨트롤러가 만들지 않으니 직접 만들어 클러스터 밖 IP를 넣을 수 있습니다.

**EndpointSlice 크기**: 하나에 기본 100개까지 담고 넘치면 여러 개로 나눕니다. 그래서 Service 하나에 EndpointSlice가 여러 개일 수 있고 위 명령도 label로 모두 찾습니다. 예전의 Endpoints 객체는 EndpointSlice로 대체되는 중입니다.

**ndots**: 파드의 `/etc/resolv.conf`에는 `options ndots:5`도 들어 있어 점이 다섯 개 미만인 이름은 검색 목록부터 붙여 봅니다. 그래서 `api.example.com` 같은 바깥 이름도 클러스터 안 이름을 먼저 몇 번 찾아본 뒤에 풀립니다.

참고한 공식 문서 (2026년 12월 확인)

- Service: https://kubernetes.io/docs/concepts/services-networking/service/
- Service와 파드의 DNS: https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/
- EndpointSlice: https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/
- 가상 IP와 kube-proxy: https://kubernetes.io/docs/reference/networking/virtual-ips/
- Ingress(동결, Gateway 권장): https://kubernetes.io/docs/concepts/services-networking/ingress/
- port-forward: https://kubernetes.io/docs/tasks/access-application-cluster/port-forward-access-application-cluster/
- Service 디버깅(EndpointSlice 확인): https://kubernetes.io/docs/tasks/debug/debug-application/debug-service/
- 파드 수명 주기(readiness 실패 시 EndpointSlice에서 제외): https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/

</details>
