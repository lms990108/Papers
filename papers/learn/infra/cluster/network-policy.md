---
title: 네트워크 정책 (NetworkPolicy)
sidebar_position: 7
sidebar_custom_props:
  short: NetworkPolicy
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import NetworkPolicyDefaultOpen from '@site/src/components/viz/infra/cluster/NetworkPolicyDefaultOpen';
import NetworkPolicyAndOr from '@site/src/components/viz/infra/cluster/NetworkPolicyAndOr';
import Term from '@site/src/components/Term';

<Term>NetworkPolicy</Term>는 파드에 들어오고 나가는 연결을 label로 골라 허용하는 규칙입니다. 방화벽처럼 IP와 포트 수준(L3·L4)에서 동작하고, "어떤 파드가 어떤 파드의 몇 번 포트에 접근해도 되는가"를 적습니다. 예제에서는 agent-api가 ingest-api의 요청만 받고, rag namespace의 파드가 필요한 곳으로만 나가게 만드는 데 씁니다. 이 규칙은 CNI 플러그인이 실제로 집행하므로 [클러스터 네트워킹](./cluster-networking.md)에서 본 CNI 선택과 이어집니다. 2026년 12월 기준이고 쿠버네티스 v1.37로 확인했습니다.

이런 상황에서 쓰입니다.

- **내부 API 보호**: 인증 없이 클러스터 안에서만 부르는 API(agent-api)를 정해진 호출자만 부르게 합니다.
- **namespace 격리**: 실험용 namespace나 다른 팀의 파드가 운영 파드에 접근하지 못하게 합니다.
- **나가는 길 좁히기**: 뚫린 파드가 데이터를 아무 곳으로나 보내지 못하게 외부 목적지를 정해 둡니다.
- **CKA·CKAD 시험**: 두 시험 모두 NetworkPolicy를 직접 써서 연결을 막고 여는 문제가 나옵니다.

## 문제점

agent-api는 `/agent/v2/api/ingest`로 들어온 요청을 색인 작업으로 처리합니다. 클러스터 안에서만 불린다고 보고 인증을 따로 두지 않았습니다. 그런데 정책이 하나도 없는 클러스터에서 agent-api에 접근할 수 있는 파드를 그려 보면 아래와 같습니다.

<NetworkPolicyDefaultOpen />

쿠버네티스의 기본은 **모두 허용**입니다. 그림의 초록 선 두 개만 필요한데, batch namespace의 재색인 CronJob도, dev namespace에 누가 띄운 실험용 파드도 agent-api의 18081에 그대로 접근할 수 있습니다. 실험용 파드의 이미지에 취약점이 있어 공격자가 그 파드를 손에 넣으면, 인증 없는 agent-api에 마음대로 색인 요청을 넣을 수 있습니다. 나가는 쪽도 열려 있어서 agent-api가 뚫리면 클러스터 밖 아무 곳으로나 데이터를 보낼 수 있습니다.

앱마다 호출자를 검사하는 코드를 넣을 수도 있지만 언어와 팀마다 따로 짜야 하고 빠뜨리기 쉽습니다. 네트워크 단에서 "agent-api의 18081은 ingest-api만"이라고 한 번 적어 두는 것이 NetworkPolicy입니다.

## 기본 허용과 격리: 고르는 순간 그 방향은 기본 거부

NetworkPolicy의 동작은 한 문장으로 요약됩니다. **어떤 정책이 파드를 고르면, 그 파드는 그 방향(들어오는/나가는)으로 격리되고 정책들이 허용한 연결만 통합니다.** 공식 문서가 쓰는 "격리(isolated)"는 "제한이 걸린 상태"라는 뜻입니다.

- 아무 정책도 고르지 않은 파드는 들어오는 쪽(<Term>ingress</Term>)과 나가는 쪽(<Term>egress</Term>) 모두 제한이 없습니다.
- 정책 하나가 파드를 고르고 `policyTypes`에 `Ingress`가 있으면, 그 파드에 들어오는 연결은 어떤 정책의 `ingress` 목록이 허용한 것만 통합니다. `Egress`도 같은 식입니다.
- 정책끼리는 충돌하지 않고 **더하기**만 합니다. 정책 A가 ingest-api를 허용하고 정책 B가 reindex를 허용하면 둘 다 통합니다. "막는" 규칙은 없고 막힘은 격리된 상태의 기본값일 뿐입니다. 그래서 정책을 적용하는 순서도 결과에 영향이 없습니다.
- 연결 하나가 통하려면 **양쪽이 모두 허용**해야 합니다. ingest-api에서 agent-api로 가려면 ingest-api의 egress(격리돼 있다면)와 agent-api의 ingress(격리돼 있다면)가 둘 다 그 연결을 허용해야 합니다.
- 허용된 연결의 응답 패킷은 따로 적지 않아도 통합니다.

정책이 늘 허용하는 예외도 있습니다. 파드가 떠 있는 **노드와 파드 사이의 연결**은 막히지 않습니다. kubelet이 보내는 readiness·liveness probe가 정책 때문에 실패하지 않는 이유입니다. `dump-storage` 같은 볼륨도 노드가 마운트해 파드에 넘기므로 정책과 무관합니다.

## agent-api는 ingest-api만 받게

첫 정책입니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: agent-api-from-ingest, namespace: rag}
spec:
  podSelector:                      # 이 정책이 걸리는 파드: rag의 agent-api
    matchLabels: {app: agent-api}
  policyTypes: [Ingress]            # 들어오는 쪽만 격리
  ingress:
    - from:
        - podSelector:              # 보내는 쪽: 같은 namespace(rag)의 ingest-api
            matchLabels: {app: ingest-api}
      ports:
        - {protocol: TCP, port: 18081}
```

필드를 하나씩 봅니다.

- **`metadata.namespace`**: 정책은 namespace에 속하고 그 namespace의 파드만 고릅니다.
- **`spec.podSelector`**: 정책이 걸리는 파드입니다. `{}`처럼 비우면 namespace의 모든 파드입니다.
- **`policyTypes`**: 어느 방향을 격리할지입니다. 적지 않으면 `Ingress`는 늘 들어가고, `egress` 규칙이 있을 때만 `Egress`가 붙습니다. 헷갈리지 않게 늘 적습니다.
- **`ingress[].from`**: 허용할 보내는 쪽 목록입니다. 아래 세 가지 고르는 법을 씁니다.
- **`ingress[].ports`**: 허용할 포트입니다. 한 규칙 안에서 `from`과 `ports`는 둘 다 맞아야 합니다.

`ports`에 적는 번호는 **파드가 듣는 포트**입니다. Service의 port가 아닙니다. [서비스](../kubernetes/service.md)에서 본 것처럼 Service를 port 80, targetPort 18081로 바꿔도 정책에는 18081을 적습니다. 정책은 kube-proxy가 Service IP를 파드 IP로 바꾼 뒤의 연결, 즉 파드에서 파드로 가는 연결을 보기 때문입니다. containerPort에 `name: http`를 붙였다면 `port: http`처럼 이름으로 적어도 됩니다.

적용하고 해석된 내용을 확인합니다.

```text
$ kubectl apply -f agent-api-from-ingest.yaml
$ kubectl -n rag describe networkpolicy agent-api-from-ingest
Spec:
  PodSelector:     app=agent-api
  Allowing ingress traffic:
    To Port: 18081/TCP
    From:
      PodSelector: app=ingest-api
  Not affecting egress traffic
  Policy Types: Ingress
```

이제 앞 그림의 빨간 선 중 들어오는 두 개(reindex, debug-shell → agent-api)가 막힙니다. agent-api에서 밖으로 나가는 선은 아직 열려 있습니다. 이 정책은 Ingress만 격리했기 때문입니다.

## 보내는 쪽을 고르는 세 가지: podSelector, namespaceSelector, ipBlock

`from`(ingress)과 `to`(egress) 목록의 항목은 세 가지로 상대를 고릅니다.

**<Term>podSelector</Term>**: 정책과 **같은 namespace**에서 label이 맞는 파드입니다. 위 예의 `app: ingest-api`는 rag의 ingest-api만 뜻합니다. 다른 namespace에 같은 label의 파드가 있어도 고르지 않습니다.

**<Term>namespaceSelector</Term>**: label이 맞는 namespace의 모든 파드입니다. NetworkPolicy에는 namespace 이름을 적는 칸이 없어서 namespace의 label로 고릅니다. 쿠버네티스는 모든 namespace에 바꿀 수 없는 label `kubernetes.io/metadata.name: <이름>`을 붙여 두므로, 이름으로 고르고 싶으면 이 label을 씁니다.

```bash
kubectl get ns batch --show-labels
# NAME    STATUS   AGE   LABELS
# batch   Active   40d   kubernetes.io/metadata.name=batch
```

**<Term>ipBlock</Term>**: CIDR로 고른 IP 범위입니다. `except`로 일부를 뺄 수 있습니다. 파드 IP는 다시 뜨면 바뀌므로 클러스터 밖 주소에 씁니다. ingest-api가 첨부 파일을 받아 오는 외부 서버 대역이 `203.0.113.0/24`라면 egress에 이렇게 적습니다.

```yaml
  egress:
    - to:
        - ipBlock: {cidr: 203.0.113.0/24}
      ports:
        - {protocol: TCP, port: 443}
```

ipBlock은 들어오는 쪽에 쓸 때 조심합니다. 외부 EAI 서버(사내 대역 `192.168.20.0/24`)가 Ingress 컨트롤러를 거쳐 ingest-api를 부른다면, ingest-api 파드가 보는 보낸 쪽 IP는 EAI 서버가 아니라 **컨트롤러 파드의 IP**입니다. 로드밸런서나 NodePort를 거치며 주소가 바뀌는 시점도 구현마다 다르다고 공식 문서에 적혀 있습니다. 그래서 ingest-api의 ingress는 EAI의 IP가 아니라 컨트롤러가 사는 namespace로 엽니다. 컨트롤러 구성은 [Ingress와 Gateway API](./ingress-gateway.md)에서 다룹니다.

```yaml
# ingest-api는 입구(컨트롤러) namespace에서 오는 연결만 받는다
spec:
  podSelector: {matchLabels: {app: ingest-api}}
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: {kubernetes.io/metadata.name: gateway-infra}
      ports:
        - {protocol: TCP, port: 18083}
```

## AND와 OR: 들여쓰기 한 칸의 차이

시험과 실무에서 가장 많이 틀리는 곳입니다. vector-db를 보호하면서 batch namespace의 reindex CronJob만 받게 하고 싶다고 합시다. 두 조건(namespace가 batch, label이 app=reindex)을 **함께** 걸어야 합니다. 아래 그림은 같은 두 줄을 한 항목에 넣었을 때와 두 항목으로 나눴을 때를 비교합니다. 그림은 이해하기 쉽게 agent-api에 건 경우로 그렸지만 규칙은 같습니다.

<NetworkPolicyAndOr />

YAML로 보면 차이는 `podSelector` 앞의 `-` 하나입니다.

```yaml
# (A) 항목 하나: batch namespace에 있으면서 app=reindex인 파드
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: {kubernetes.io/metadata.name: batch}
          podSelector:
            matchLabels: {app: reindex}

# (B) 항목 둘: batch namespace의 아무 파드, 또는 정책 namespace(rag)의 app=reindex 파드
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: {kubernetes.io/metadata.name: batch}
        - podSelector:
            matchLabels: {app: reindex}
```

그림의 표를 따라가면, 보내는 파드 네 개 중 (A)는 하나만, (B)는 셋을 허용합니다. (B)는 batch의 debug-shell까지 열어 버리고, podSelector만 있는 둘째 항목은 batch가 아니라 정책이 사는 rag의 파드를 고릅니다. 들여쓰기 한 칸 차이로 의도보다 훨씬 넓게 열립니다.

같은 원리로 규칙을 셋으로 정리할 수 있습니다.

| 어디에 나란히 있나 | 뜻 |
| --- | --- |
| `from`(또는 `to`) 목록의 항목들 사이 | 또는(OR) |
| 한 항목 안의 `namespaceSelector`와 `podSelector` | 그리고(AND) |
| 한 규칙 안의 `from`과 `ports` | 그리고(AND) |
| `ingress`(또는 `egress`) 목록의 규칙들 사이 | 또는(OR) |
| 여러 정책 사이 | 또는(OR), 더하기 |

헷갈리면 `kubectl describe networkpolicy`로 쿠버네티스가 어떻게 읽었는지 봅니다. (A)와 (B)는 `From:` 아래 묶음이 다르게 표시되므로, 두 조건이 한 묶음에 들어 있는지 눈으로 확인할 수 있습니다.

## egress와 DNS: 이름을 못 찾게 되는 실수

ingest-api가 나갈 곳을 좁히려고 이렇게 적었다고 합시다. agent-api의 18081과 첨부 서버의 443만 허용합니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: ingest-api-egress, namespace: rag}
spec:
  podSelector: {matchLabels: {app: ingest-api}}
  policyTypes: [Egress]
  egress:
    - to:
        - podSelector: {matchLabels: {app: agent-api}}
      ports:
        - {protocol: TCP, port: 18081}
    - to:
        - ipBlock: {cidr: 203.0.113.0/24}
      ports:
        - {protocol: TCP, port: 443}
```

적용하자마자 ingest-api의 로그에 `Name or service not known`이나 이름 풀이 시간 초과가 찍힙니다. agent-api 파드로 가는 길은 열었지만 그 전에 `agent-api`라는 이름을 묻는 DNS 질의(CoreDNS로 가는 UDP·TCP 53)가 막혔기 때문입니다. egress를 격리하면 DNS도 직접 열어야 합니다. 공식 문서도 같은 주의를 적어 둡니다.

DNS는 namespace의 모든 파드가 필요하니 정책 하나로 엽니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: allow-dns, namespace: rag}
spec:
  podSelector: {}                   # rag의 모든 파드
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector:
            matchLabels: {kubernetes.io/metadata.name: kube-system}
          podSelector:                # 같은 항목: kube-system의 CoreDNS 파드만
            matchLabels: {k8s-app: kube-dns}
      ports:
        - {protocol: UDP, port: 53}
        - {protocol: TCP, port: 53}
```

여기서도 AND가 쓰였습니다. `-`를 하나 더 붙이면 "kube-system의 모든 파드 또는 rag의 k8s-app=kube-dns 파드"가 되어 엉뚱하게 넓어집니다. TCP 53도 여는 이유는 응답이 커서 UDP에 다 안 들어가면 DNS가 TCP로 다시 묻기 때문입니다.

## default deny 후 필요한 것만 여는 순서

namespace 하나를 제대로 막으려면 "기본은 모두 거부"를 깔고 필요한 연결만 정책으로 엽니다. rag namespace로 해 봅니다.

**1. 연결 목록을 먼저 적습니다.** 지금 실제로 쓰는 연결을 빠짐없이 적는 단계입니다.

| 연결 | 보내는 쪽 | 받는 쪽과 포트 | 필요한 정책 |
| --- | --- | --- | --- |
| EAI → ingest-api | gateway-infra의 컨트롤러 | ingest-api:18083 | ingest-api ingress |
| ingest-api → agent-api | ingest-api | agent-api:18081 | ingest-api egress, agent-api ingress |
| ingest-api → 첨부 서버 | ingest-api | 203.0.113.0/24:443 | ingest-api egress |
| agent-api → vector-db | agent-api | vector-db:6333 | agent-api egress, vector-db ingress |
| reindex → vector-db | batch의 reindex | vector-db:6333 | vector-db ingress(AND) |
| 모든 파드 → DNS | rag 전체 | kube-dns:53 | allow-dns |

연결 6개에 정책은 ingress 3개(ingest-api, agent-api, vector-db), egress 3개(ingest-api, agent-api, allow-dns)로 6개입니다. 여기에 default deny 하나를 더해 7개가 됩니다.

**2. 허용 정책을 먼저 적용합니다.** 허용 정책도 고른 파드를 격리하므로, 하나 적용할 때마다 그 파드의 연결을 확인합니다.

**3. 마지막에 default deny를 적용합니다.** 정책에 아직 안 잡힌 파드까지 모두 격리하는 정책입니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: default-deny-all, namespace: rag}
spec:
  podSelector: {}                   # 모든 파드
  policyTypes: [Ingress, Egress]    # 허용 목록이 없으니 두 방향 모두 거부
```

순서를 거꾸로 하면 default deny를 거는 순간부터 허용 정책을 다 넣을 때까지 rag 전체가 멈춥니다. EAI가 그 사이에 보낸 문서는 실패합니다.

**4. 테스트 파드로 확인합니다.** label을 붙인 임시 파드로 "열려야 할 것"과 "막혀야 할 것"을 하나씩 봅니다.

```bash
# ingest-api인 척: 열려야 함
kubectl -n rag run t1 --rm -it --image=busybox:1.36 --restart=Never --labels app=ingest-api \
  -- wget -qO- -T 3 http://agent-api:18081/health
# label 없는 파드: 막혀야 함 (download timed out)
kubectl -n rag run t2 --rm -it --image=busybox:1.36 --restart=Never \
  -- wget -qO- -T 3 http://agent-api:18081/health
# 다른 namespace: 막혀야 함
kubectl -n dev run t3 --rm -it --image=busybox:1.36 --restart=Never \
  -- wget -qO- -T 3 http://agent-api.rag:18081/health
```

막혔을 때는 대개 거절 응답 없이 시간 초과로 끝납니다. `-T 3`처럼 짧은 시간 제한을 주지 않으면 한참 기다리게 됩니다. 테스트 파드 t2도 default deny로 egress가 막혀 DNS조차 못 찾을 수 있으니, 막힌 이유가 정말 agent-api의 ingress인지 헷갈리면 이름 대신 파드 IP로도 시험해 봅니다.

## CNI가 지원해야 동작한다

NetworkPolicy는 API 객체일 뿐이고 집행은 CNI 플러그인이 합니다. 집행하지 않는 CNI에서도 `kubectl apply`는 성공하고 `describe`도 멀쩡히 나오지만 아무것도 막히지 않습니다. 대표적인 경우가 Flannel 단독 구성입니다. Flannel 본체는 정책을 집행하지 않으므로 Helm 차트의 정책 옵션을 켜거나 Calico와 묶어 써야 합니다. Calico와 Cilium은 집행합니다.

그래서 정책을 처음 도입할 때는 위의 t2처럼 "막혀야 하는 연결"이 정말 막히는지부터 봅니다. 열려야 할 것만 시험하면 집행이 안 되는 클러스터에서도 모든 시험이 통과합니다.

정책이 바뀔 때 **이미 맺어진 연결**을 끊을지는 구현마다 다릅니다. 정책을 건 뒤에도 keep-alive로 붙어 있던 연결이 계속 통할 수 있으니, 확인은 새 연결로 합니다.

## 시험에서는

CKA 커리큘럼(v1.37)의 "Define and enforce Network Policies"와 CKAD의 "Demonstrate basic understanding of NetworkPolicies"가 이 페이지입니다. 두 시험 모두 정책을 직접 써서 적용하는 실습형입니다. 흔히 연습하는 꼴은 이렇습니다.

- 특정 label의 파드(또는 특정 namespace)에서만 어떤 파드의 한 포트로 들어오게 하기
- namespace에 default deny를 걸고 한두 연결만 열기
- 주어진 정책 여러 개 중 요구 조건을 가장 좁게 만족하는 것 고르기, 또는 잘못된 정책 고치기

NetworkPolicy는 `kubectl create`로 만드는 명령이 없습니다. 공식 문서의 예를 복사해 고치는 편이 빠르고 필드 이름은 `explain`으로 찾습니다.

```bash
kubectl explain networkpolicy.spec.ingress.from          # podSelector, namespaceSelector, ipBlock
kubectl explain networkpolicy.spec.egress.to.ipBlock
kubectl get ns --show-labels                             # namespaceSelector에 쓸 label 확인
kubectl -n rag get pods --show-labels                    # podSelector에 쓸 label 확인
kubectl -n rag describe netpol                           # AND/OR가 의도대로 읽혔는지
```

자주 틀리는 곳은 이렇습니다.

- **namespace에 없는 label로 고름**: 문제에 "namespace project=batch에서"라고 나오면 그 label이 실제로 붙어 있는지 확인합니다. 없으면 `kubectl label ns batch project=batch`가 필요한지, 아니면 `kubernetes.io/metadata.name`을 쓰면 되는지 판단합니다.
- **AND를 OR로 씀**: namespaceSelector와 podSelector 사이의 `-`를 봅니다.
- **Service port를 적음**: 정책의 port는 파드 포트입니다.
- **egress를 격리하고 DNS를 안 엶**: 이름으로 부르는 시험이 모두 실패합니다.
- **정책을 다른 namespace에 만듦**: `-n`을 빠뜨리면 default namespace에 만들어져 아무 파드도 고르지 않습니다.

## 정리

1. 기본은 모두 허용
   - 정책이 파드를 고르면 그 방향(Ingress/Egress)은 허용된 것만 통하는 격리 상태
   - 정책끼리는 더하기만 함. 막는 규칙은 없음
   - 연결이 통하려면 보내는 쪽 egress와 받는 쪽 ingress가 모두 허용해야 함
2. 상대 고르기: podSelector(같은 namespace), namespaceSelector(namespace label), ipBlock(클러스터 밖 CIDR)
   - namespace 이름으로 고를 땐 `kubernetes.io/metadata.name`
   - 컨트롤러를 거쳐 들어오면 보낸 쪽 IP는 컨트롤러 파드라서 ipBlock 대신 컨트롤러 namespace로 엶
3. 한 항목 안은 AND, 항목 사이는 OR
   - `podSelector` 앞의 `-` 하나로 의미가 바뀜. `describe`로 확인
4. port는 파드가 듣는 포트(targetPort)
5. egress를 막으면 DNS(kube-system의 kube-dns, UDP·TCP 53)를 따로 엶
6. 순서: 연결 목록 → 허용 정책 → default deny → 막혀야 할 것이 막히는지 시험
7. 집행은 CNI의 몫. Flannel 단독이면 적용돼도 아무것도 안 막힘

## 퀴즈

<Quiz items={[
  {ask: 'rag namespace에 default-deny-all(Ingress, Egress)과 agent-api-from-ingest(agent-api의 18081을 ingest-api에서만 허용)만 있습니다. ingest-api에서 http://agent-api:18081 로 부르면 어떻게 됩니까?', opts: ['성공한다', 'DNS 질의부터 막혀 실패한다', 'agent-api ingress에서 막혀 실패한다'], ans: 1, why: 'default deny가 ingest-api의 egress도 격리했습니다. agent-api의 ingress는 열렸지만 ingest-api가 나가는 연결(DNS 53, agent-api 18081)을 허용하는 egress 정책이 없어서 이름 풀이부터 실패합니다. allow-dns와 ingest-api egress 정책이 함께 있어야 합니다.'},
  {ask: 'vector-db 정책의 from에 "- namespaceSelector: batch" 와 "- podSelector: app=reindex" 를 서로 다른 항목으로 적었습니다(정책은 rag namespace). 다음 중 허용되지 않는 파드는?', opts: ['batch namespace의 debug-shell', 'rag namespace의 app=reindex 파드', 'dev namespace의 app=reindex 파드'], ans: 2, why: '항목이 둘이라 OR입니다. 첫 항목은 batch의 모든 파드, 둘째 항목은 정책과 같은 namespace(rag)의 app=reindex 파드를 고릅니다. dev의 파드는 어느 항목에도 맞지 않습니다. batch의 reindex만 원했다면 podSelector 앞의 -를 지워 한 항목으로 만들어야 합니다.'},
  {ask: 'agent-api Service를 port 80, targetPort 18081로 바꿨습니다. agent-api-from-ingest 정책의 ports에는 무엇을 적어야 합니까?', opts: ['80', '18081', '80과 18081 둘 다'], ans: 1, why: 'NetworkPolicy는 Service가 아니라 파드에서 파드로 가는 연결을 봅니다. kube-proxy가 Service IP:80을 파드 IP:18081로 바꾼 뒤에 정책이 적용되므로 파드가 듣는 18081을 적습니다.'},
]} />

<details>
<summary>더 깊이: 포트 범위, 클러스터 전체 정책, L7 정책, hostNetwork, 참고한 공식 문서</summary>

**포트 범위**: `port: 32000`과 `endPort: 32768`을 함께 적으면 범위를 허용합니다(v1.25부터 GA). 둘 다 숫자여야 하고 CNI가 `endPort`를 지원해야 합니다. 지원하지 않는 CNI는 `port` 하나만 적용합니다.

**막는 규칙과 클러스터 전체 정책**: NetworkPolicy에는 "이것만 막는다"는 규칙과, 모든 namespace에 한 번에 거는 기본 정책이 없습니다. 이 빈자리를 채우려는 SIG Network의 별도 프로젝트(network-policy-api)가 ClusterNetworkPolicy를 만들고 있고, 2026년 11월의 v0.3.0에서 v1beta1이 되었습니다. 쿠버네티스 본체에 들어온 API가 아니라 CRD로 설치하고 CNI가 지원해야 쓸 수 있습니다. 그 전까지는 namespace마다 default deny를 넣거나, Calico의 전역 정책이나 Cilium의 클러스터 정책처럼 CNI 고유 객체를 씁니다. 새 namespace에 default deny를 자동으로 넣는 일은 [정책 엔진](../ecosystem/policy.md)으로 할 수 있습니다.

**L7 정책**: NetworkPolicy는 IP와 포트까지만 봅니다. "ingest-api는 agent-api의 `/agent/v2/api/ingest`에 POST만"처럼 HTTP 경로와 메서드로 나누려면 Cilium의 CiliumNetworkPolicy나 서비스 메시([Istio](../ecosystem/istio.md))의 인가 정책을 씁니다. TLS로 호출자를 확인하는 일도 NetworkPolicy 범위 밖입니다.

**hostNetwork 파드**: `hostNetwork: true`인 파드에 정책이 어떻게 적용되는지는 정해져 있지 않습니다. 대부분의 구현은 이런 파드를 노드 IP로 보아 podSelector로 고르지 못하고, ipBlock으로 노드 IP를 다뤄야 합니다.

**새 파드가 뜰 때**: 정책을 처리하는 데 시간이 걸려, 정책 적용 직후 뜬 파드는 잠깐 격리 없이 시작하거나 반대로 허용 규칙이 늦게 붙어 잠깐 아무 데도 접근하지 못할 수 있습니다. 시작하자마자 외부에 붙어야 하는 앱은 init container로 목적지에 접근할 수 있을 때까지 기다리게 하는 방법을 공식 문서가 권합니다.

**ICMP**: 정책은 TCP, UDP, SCTP만 보장합니다. default deny를 걸어도 ping(ICMP)이 통하는지는 CNI마다 다르므로 ping으로 정책을 시험하지 않습니다.

참고한 공식 문서 (2026년 12월 확인)

- NetworkPolicy 개념: https://kubernetes.io/docs/concepts/services-networking/network-policies/
- NetworkPolicy 선언 예제: https://kubernetes.io/docs/tasks/administer-cluster/declare-network-policy/
- 네트워크 플러그인(정책 집행은 CNI): https://kubernetes.io/docs/concepts/extend-kubernetes/compute-storage-net/network-plugins/
- namespace의 `kubernetes.io/metadata.name` label: https://kubernetes.io/docs/reference/labels-annotations-taints/
- network-policy-api(ClusterNetworkPolicy): https://network-policy-api.sigs.k8s.io/ , https://github.com/kubernetes-sigs/network-policy-api/releases
- Flannel의 정책 지원: https://github.com/flannel-io/flannel#network-policy
- CKA·CKAD 커리큘럼: https://github.com/cncf/curriculum

</details>
