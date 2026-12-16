---
title: 인증서 자동화 (cert-manager)
sidebar_position: 9
sidebar_custom_props:
  short: cert-manager
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import CertManagerManualExpiry from '@site/src/components/viz/infra/eco/CertManagerManualExpiry';
import CertManagerResourceChain from '@site/src/components/viz/infra/eco/CertManagerResourceChain';
import Term from '@site/src/components/Term';

<Term>cert-manager</Term>는 TLS 인증서를 발급받아 Secret에 넣고 만료되기 전에 알아서 다시 받아 바꿔 넣는 쿠버네티스 컨트롤러입니다. "이 도메인 이름의 인증서가 이 Secret에 늘 유효하게 들어 있어야 한다"는 원하는 상태를 리소스로 적어 두면 나머지는 cert-manager가 맞춥니다. CNCF 졸업 프로젝트입니다. 이 페이지는 2026년 12월 기준 최신 안정판인 v1.21.3(1.21은 2026년 7월 출시)을 기준으로 씁니다. 1.22는 12월 현재 beta입니다.

예제 시스템에서는 이런 자리에 씁니다.

- **EAI가 HTTPS로 문서를 보내는 주소**: `https://ingest.example.com`의 인증서를 Let's Encrypt에서 받아 게이트웨이에 걸어 둡니다.
- **여러 서브도메인**: `*.rag.example.com` 같은 와일드카드 인증서를 받습니다.
- **클러스터 안 TLS**: 사설 CA로 agent-api 같은 내부 서비스 인증서를 발급하고 그 CA를 ingest-api가 믿도록 나눠 줍니다.

cert-manager는 CKA·CKAD 시험 범위가 아닙니다. CKS에는 "Ingress에 TLS를 제대로 설정하기"가 있어 TLS Secret을 손으로 만드는 방법은 알아 두면 좋고 이 페이지 뒤쪽 "시험에서는"에 정리했습니다.

## 문제점

EAI가 ingest-api로 문서를 보내는 길은 바깥 인터넷을 지나므로 HTTPS여야 합니다. 그러려면 게이트웨이에 `ingest.example.com`의 <Term>TLS 인증서</Term>가 있어야 합니다. TLS 인증서는 이 공개 키의 주인이 이 도메인이라는 사실을 <Term>인증 기관</Term>(CA)이 서명해 보증한 파일입니다. 브라우저나 EAI의 HTTP 클라이언트는 믿을 만한 CA가 서명했는지, 도메인 이름이 맞는지, 기간이 지나지 않았는지를 확인합니다.

인증서를 손으로 다루면 이렇게 흘러갑니다.

<CertManagerManualExpiry />

0일에 담당자가 인증서 파일과 개인 키를 받아 Secret으로 넣습니다.

```bash
kubectl -n rag create secret tls ingest-api-tls --cert=fullchain.pem --key=privkey.pem
```

그 뒤로는 사람만 만료일을 기억합니다. Secret은 만료일을 모르고 파드와 probe도 인증서 기간을 보지 않습니다. 90일째에 인증서가 만료되면 `kubectl get pods`는 여전히 모두 Running인데 EAI의 연결은 인증서 검증 단계에서 실패합니다. 문서 수신이 멈춘 것을 EAI 담당자의 연락으로 알게 됩니다.

알림 메일에 기대기도 어려워졌습니다. 무료 CA인 <Term>Let's Encrypt</Term>는 2025년 6월 4일부터 만료 알림 메일을 보내지 않습니다. 인증서 수명도 짧아집니다. Let's Encrypt는 기본 인증서 수명을 2027년 2월 10일부터 64일, 2028년 2월 16일부터 45일로 줄인다고 발표했습니다. 그림 아래쪽처럼 인증서 하나를 1년에 손으로 바꾸는 횟수가 365 ÷ 90 ≈ 4.1번에서 365 ÷ 45 ≈ 8.1번으로 늘어납니다. 인증서가 5개면 1년에 40번이 넘습니다.

손으로 넣을 때 생기는 실수도 있습니다. 중간 인증서가 빠진 `cert.pem`을 넣으면 일부 클라이언트만 실패하고 개인 키 파일이 누군가의 노트북에 남습니다. 인증서 발급과 교체는 사람의 기억에 기대지 말고 자동으로 돌려야 합니다.

## cert-manager의 구성

cert-manager는 Helm으로 설치합니다. CRD를 함께 설치하고 게이트웨이와 연동하려면 Gateway API 지원을 켭니다. → [Helm](./helm.md)

```yaml
# cert-manager-values.yaml
crds: {enabled: true}
config:
  gatewayAPI: {enabled: true}     # Gateway에 붙은 annotation을 보고 인증서를 만들게 함
```

```bash
helm install cert-manager oci://quay.io/jetstack/charts/cert-manager \
  --version v1.21.3 --namespace cert-manager --create-namespace \
  -f cert-manager-values.yaml
```

Gateway API CRD가 cert-manager보다 먼저 설치되어 있어야 합니다. 나중에 설치했다면 cert-manager Deployment를 재시작합니다.

설치하면 리소스 종류가 여섯 개 생깁니다. 앞의 셋은 사람이 쓰고 뒤의 셋은 cert-manager가 발급 과정에서 만듭니다.

| 리소스 | 범위 | 만드는 쪽 | 뜻 |
| --- | --- | --- | --- |
| <Term>Issuer</Term> | namespace | 사람 | 인증서를 어디서 어떻게 받을지. 같은 namespace의 Certificate만 씀 |
| <Term>ClusterIssuer</Term> | 클러스터 | 사람 | Issuer와 같지만 모든 namespace에서 씀 |
| <Term k="Certificate 리소스">Certificate</Term> | namespace | 사람(또는 annotation) | 원하는 인증서: 도메인 이름, 담을 Secret, 쓸 Issuer |
| <Term>CertificateRequest</Term> | namespace | cert-manager | 발급 시도 한 번. CSR(서명 요청)을 담아 Issuer에 넘김 |
| Order | namespace | cert-manager | ACME 서버에 넣은 주문. ACME Issuer에만 생김 |
| Challenge | namespace | cert-manager | 도메인 하나의 소유 확인 작업. ACME Issuer에만 생김 |

## Issuer와 ClusterIssuer

Issuer는 인증서를 어느 CA에서 받을지 적는 리소스입니다. 종류는 여럿이지만 주로 셋을 씁니다.

| 종류 | 받는 곳 | 쓰는 때 |
| --- | --- | --- |
| ACME | Let's Encrypt 같은 공인 CA | 인터넷에서 접속하는 도메인 |
| CA | 클러스터에 넣어 둔 사설 CA 키 | 클러스터 안 서비스, 사내 전용 주소 |
| SelfSigned | 자기 자신이 서명 | 사설 CA의 루트 인증서를 처음 만들 때, 테스트 |

이 밖에 HashiCorp Vault, CyberArk(옛 Venafi), 클라우드 사설 CA(AWS Private CA, Google CAS 등)와 연결하는 Issuer가 있습니다.

### ACME와 Let's Encrypt

<Term>ACME</Term>는 CA와 클라이언트가 "이 도메인의 주인이 맞는지 확인하고 인증서를 발급한다"를 사람 없이 주고받는 프로토콜입니다. Let's Encrypt가 대표적인 ACME CA이고 무료입니다. 예제는 클러스터 전체에서 쓰도록 ClusterIssuer로 만듭니다.

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata: {name: letsencrypt-prod}
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    privateKeySecretRef: {name: letsencrypt-prod-account}   # ACME 계정 키를 담을 Secret. cert-manager가 만듦
    solvers:
      - http01:
          gatewayHTTPRoute:
            parentRefs: [{name: ingest-gw, namespace: rag, kind: Gateway}]   # 확인 요청을 이 게이트웨이로 받음
```

처음에는 `server`를 스테이징 주소(`https://acme-staging-v02.api.letsencrypt.org/directory`)로 두고 시험합니다. 스테이징 인증서는 브라우저가 믿지 않지만 발급 횟수 제한이 넉넉해서, 설정을 고치며 여러 번 시도해도 운영 계정이 제한에 걸리지 않습니다.

`privateKeySecretRef`는 인증서 키가 아니라 Let's Encrypt 계정의 키입니다. ClusterIssuer가 읽고 쓰는 Secret은 cert-manager가 설치된 namespace(기본 `cert-manager`)에 생깁니다. 그래서 뒤에서 볼 DNS API 토큰 같은 Secret도 ClusterIssuer에서 쓰려면 그 namespace에 둡니다.

## Certificate와 결과 Secret

Certificate는 원하는 인증서를 적는 리소스입니다.

```yaml
apiVersion: cert-manager.io/v1
kind: Certificate
metadata: {name: ingest-api-tls, namespace: rag}
spec:
  secretName: ingest-api-tls                     # 결과를 담을 Secret
  dnsNames: [ingest.example.com]
  issuerRef: {name: letsencrypt-prod, kind: ClusterIssuer}
  privateKey: {algorithm: ECDSA, size: 256, rotationPolicy: Always}
  # duration, renewBefore를 적지 않으면 기본값(아래 갱신 절)
```

발급이 끝나면 `kubernetes.io/tls` 형식의 Secret `ingest-api-tls`가 생기고 세 키가 들어 있습니다.

| 키 | 내용 |
| --- | --- |
| `tls.crt` | 서버 인증서와 중간 인증서를 이은 사슬 |
| `tls.key` | 개인 키. cert-manager가 클러스터 안에서 만들어 바깥으로 나가지 않음 |
| `ca.crt` | 발급한 CA의 인증서. Issuer가 알려 줄 때만 들어감 |

손으로 넣을 때 빠뜨리기 쉬운 중간 인증서는 `tls.crt`에 함께 들어갑니다. 실제 기간과 발급자는 이렇게 확인합니다.

```bash
kubectl -n rag get secret ingest-api-tls -o jsonpath='{.data.tls\.crt}' | base64 -d \
  | openssl x509 -noout -subject -issuer -dates
```

`rotationPolicy: Always`는 갱신할 때마다 개인 키도 새로 만든다는 뜻입니다. v1.18부터 기본값이 `Never`에서 `Always`로 바뀌었고 공식 문서도 `Always`를 권합니다. 위 예처럼 적어 두면 버전과 상관없이 같은 동작을 합니다.

## Gateway·Ingress와 연동

Certificate를 따로 쓰지 않고 Gateway에 annotation을 달아도 됩니다. cert-manager가 HTTPS listener를 읽어 Certificate를 대신 만듭니다. → [Ingress와 Gateway API](../cluster/ingress-gateway.md)

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata:
  name: ingest-gw
  namespace: rag
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
spec:
  gatewayClassName: istio            # 클러스터에 설치된 Gateway 구현의 class 이름
  listeners:
    - name: http                     # HTTP-01 확인 요청을 받을 80 포트
      port: 80
      protocol: HTTP
      hostname: ingest.example.com
    - name: https
      port: 443
      protocol: HTTPS
      hostname: ingest.example.com
      tls:
        mode: Terminate
        certificateRefs: [{name: ingest-api-tls}]
```

cert-manager가 인증서를 만들어 주는 listener에는 조건이 있습니다. `hostname`이 비어 있지 않아야 하고 `tls.mode`가 `Terminate`여야 하며(`Passthrough`는 지원하지 않음), `certificateRefs`의 Secret은 Gateway와 같은 namespace에 있어야 합니다. 조건에 맞지 않는 listener는 말없이 건너뛰므로 annotation을 달았는데 Certificate가 생기지 않으면 이 조건부터 봅니다. namespace 범위 Issuer를 쓰려면 `cert-manager.io/issuer`를 달고 그 Issuer는 Gateway와 같은 namespace에 있어야 합니다.

Ingress도 같은 annotation을 씁니다. `spec.tls`의 `hosts`가 인증서의 도메인 이름이 되고 `secretName`이 결과 Secret이 됩니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ingest-api
  namespace: rag
  annotations: {cert-manager.io/cluster-issuer: letsencrypt-prod}
spec:
  ingressClassName: example          # 쓰는 Ingress 컨트롤러의 class
  tls: [{hosts: [ingest.example.com], secretName: ingest-api-tls}]
  rules:
    - host: ingest.example.com
      http: {paths: [{path: /, pathType: Prefix, backend: {service: {name: ingest-api, port: {number: 18083}}}}]}
```

널리 쓰이던 ingress-nginx 컨트롤러는 2026년 3월에 은퇴해 더는 버그·보안 수정이 나오지 않습니다. 새로 구성한다면 Gateway API 구현을 고르는 편이 낫습니다.

## HTTP-01과 DNS-01

ACME CA는 인증서를 내주기 전에 신청자가 정말 그 도메인의 주인인지 확인합니다. 이 확인을 challenge라고 부르는데 방식이 두 가지입니다.

<Term>HTTP-01</Term>은 CA가 `http://ingest.example.com/.well-known/acme-challenge/토큰` 주소로 요청을 보내 약속된 값이 돌아오는지 봅니다. cert-manager는 이 값을 돌려주는 작은 파드와 그 파드로 가는 HTTPRoute(또는 Ingress)를 잠시 만들었다가 확인이 끝나면 지웁니다. <Term>DNS-01</Term>은 `_acme-challenge.ingest.example.com`에 약속된 값을 담은 TXT 레코드를 만들고 CA가 DNS로 조회합니다. cert-manager가 DNS 업체 API로 레코드를 만들었다가 지웁니다.

| | HTTP-01 | DNS-01 |
| --- | --- | --- |
| 필요한 것 | 인터넷에서 그 도메인의 80 포트로 들어올 수 있음 | DNS 업체 API와 레코드를 고칠 수 있는 토큰 |
| <Term>와일드카드 인증서</Term> (`*.rag.example.com`) | 안 됨 | 됨 |
| 인터넷에 열지 않은 내부 주소 | 안 됨 | 됨(DNS만 공개되어 있으면) |
| 설정 난이도 | 쉬움. 게이트웨이만 있으면 됨 | DNS 업체별 설정과 토큰 관리 |
| 주의 | 방화벽이 80을 막으면 실패 | 토큰이 새면 도메인 레코드를 바꿀 수 있음. 레코드 전파에 시간이 걸림 |

`ingest.example.com`처럼 바깥에 열린 주소 하나라면 HTTP-01이 간단합니다. `agent.rag.example.com`, `admin.rag.example.com`… 처럼 서브도메인이 계속 늘어나 와일드카드 하나로 묶고 싶거나, 사내망에서만 접속하는 주소에 공인 인증서를 걸고 싶다면 DNS-01을 씁니다. solver를 여러 개 두고 `selector`로 나눌 수 있습니다.

```yaml
    solvers:
      - selector: {dnsZones: [rag.example.com]}     # rag.example.com과 그 하위 이름은 DNS-01
        dns01:
          cloudflare:
            apiTokenSecretRef: {name: cloudflare-api-token, key: api-token}   # cert-manager namespace에 둠
      - http01:                                        # 나머지는 HTTP-01
          gatewayHTTPRoute:
            parentRefs: [{name: ingest-gw, namespace: rag, kind: Gateway}]
```

DNS API 토큰은 그 zone의 TXT 레코드만 고칠 수 있게 권한을 좁혀 발급합니다. 토큰이 새면 도메인을 가로챌 수 있기 때문입니다.

## 갱신 시점

cert-manager는 Certificate마다 갱신할 시각을 계산해 두고 그 시각이 오면 새 CertificateRequest를 만들어 다시 발급받습니다. 새 인증서는 같은 Secret에 덮어쓰므로 게이트웨이 설정은 그대로입니다.

갱신 시각은 세 필드로 정합니다.

| 필드 | 뜻 | 기본값 |
| --- | --- | --- |
| `duration` | 요청하는 인증서 수명 | 90일(`2160h`). 단, CA가 다른 수명으로 발급할 수 있음 |
| `renewBefore` | 만료 얼마 전에 갱신할지(고정 시간) | 없음 → 수명의 2/3 지점에서 갱신 |
| `renewBeforePercentage` | 만료 몇 % 전에 갱신할지 | 없음 |

아무것도 적지 않으면 실제로 발급된 인증서 수명의 2/3 지점에서 갱신합니다. 수명이 짧아질 때 숫자로 따라가 봅니다.

```text
수명 90일   2/3 지점 = 60일에 갱신, 남은 기간 30일
수명 64일   2/3 지점 ≈ 42.7일에 갱신, 남은 기간 ≈ 21.3일   (2027-02-10부터 Let's Encrypt 기본)
수명 45일   2/3 지점 = 30일에 갱신, 남은 기간 15일          (2028-02-16부터 Let's Encrypt 기본)
```

기본값은 수명에 맞춰 늘고 줄어서 그대로 둬도 됩니다. 문제는 `renewBefore`를 고정 시간으로 적어 둔 경우입니다. "넉넉하게 60일 전에 갱신하자"며 `renewBefore: 1440h`를 적었다고 합시다.

```text
수명 90일   90 − 60 = 30일에 갱신           1년에 약 12번 발급
수명 64일   64 − 60 = 4일에 갱신            1년에 약 90번 발급
수명 45일   45 − 60 < 0 → 받자마자 또 갱신   발급이 끝없이 반복
```

45일 인증서에서는 받자마자 갱신 시각이 이미 지난 상태가 되어 발급을 반복합니다. 같은 도메인 묶음으로 짧은 시간에 너무 많이 발급하면 Let's Encrypt의 발급 제한에 걸려 거절되고 그사이 인증서는 그대로 만료로 다가갑니다. 그래서 공식 문서는 고정 시간 대신 `renewBeforePercentage`를 권합니다. `renewBeforePercentage: 33`이면 수명이 몇 일이든 남은 기간이 33%일 때 갱신합니다.

Let's Encrypt는 갱신 시점을 CA가 알려 주는 ARI(ACME Renewal Information, RFC 9773)도 권합니다. CA가 사고로 인증서를 대량 폐기해야 할 때 클라이언트들이 미리 갱신하게 하는 장치입니다. cert-manager 1.21은 `ACMEUseARI` feature gate 뒤에서 실험적으로 지원합니다.

Let's Encrypt의 profile을 골라 수명을 미리 바꿔 볼 수도 있습니다. ACME Issuer에 `profile: tlsserver`를 적으면(v1.18 이상) 2026년 5월 13일부터 45일 인증서를 받습니다. 2028년 기본값을 미리 시험하는 방법입니다. `shortlived` profile은 6일짜리입니다.

## 상태 확인과 장애 찾기

발급이 안 될 때는 리소스 사슬을 위에서부터 따라 내려갑니다.

<CertManagerResourceChain />

그림처럼 Gateway의 annotation이나 사람이 쓴 Certificate에서 CertificateRequest가 생기고 ACME Issuer라면 Order와 Challenge가 이어집니다. 각 단계의 READY나 STATE가 처음으로 어긋나는 곳이 원인입니다. 네 리소스를 한 번에 보면 아래처럼 나옵니다.

```text
$ kubectl -n rag get certificate,certificaterequest,order,challenge
NAME                                         READY   SECRET           AGE
certificate.cert-manager.io/ingest-api-tls   False   ingest-api-tls   12m

NAME                                                  APPROVED   DENIED   READY   ISSUER             REQUESTER                                         AGE
certificaterequest.cert-manager.io/ingest-api-tls-1   True                False   letsencrypt-prod   system:serviceaccount:cert-manager:cert-manager   12m

NAME                                                   STATE     AGE
order.acme.cert-manager.io/ingest-api-tls-1-3141592653   pending   12m

NAME                                                                STATE     DOMAIN               AGE
challenge.acme.cert-manager.io/ingest-api-tls-1-3141592653-2718281828   pending   ingest.example.com   12m
```

Certificate가 False, CertificateRequest는 승인됐지만 Ready가 아니고 Order와 Challenge가 pending입니다. 사슬 맨 끝인 Challenge에서 막혔습니다. 이유는 describe에 나옵니다.

```text
$ kubectl -n rag describe challenge ingest-api-tls-1-3141592653-2718281828
...
Status:
  Presented:   true
  Processing:  true
  Reason:      Waiting for HTTP-01 challenge propagation: wrong status code '404', expected '200'
  State:       pending
```

cert-manager는 Let's Encrypt에 확인을 요청하기 전에 클러스터 안에서 같은 주소를 먼저 불러 보는 자체 점검을 합니다. 그 요청에 404가 돌아왔습니다. 단계마다 흔한 원인을 아래에 모았습니다.

| 멈춘 곳 | 메시지·증상 | 흔한 원인 |
| --- | --- | --- |
| Certificate가 아예 안 생김 | Gateway에 annotation이 있는데 Certificate 없음 | listener의 hostname이 비었거나 `tls.mode`가 Terminate가 아님. Gateway API 지원을 켜지 않음 |
| CertificateRequest | Issuer not ready, 계정 등록 실패 | ClusterIssuer의 `server` 주소 오타, 클러스터에서 바깥으로 나가는 길이 막힘 |
| CertificateRequest | `429 too many certificates` 류 | 발급 제한. 스테이징으로 시험하지 않고 운영 서버로 여러 번 시도함 |
| Challenge (HTTP-01) | wrong status code '404' | Gateway에 80 listener가 없거나 hostname이 달라 확인용 HTTPRoute가 붙지 못함 |
| Challenge (HTTP-01) | connection timed out, 자체 점검만 실패 | 방화벽이 80을 막음. 클러스터 안에서 자기 공인 IP로 돌아오지 못하는 NAT 구성 |
| Challenge (DNS-01) | TXT 레코드 전파 대기, 권한 오류 | 토큰 권한 부족, zone 이름 불일치, DNS 전파 지연 |

마지막 경우처럼 바깥에서는 되는데 클러스터 안 자체 점검만 실패하는 구성도 있습니다. 1.21에는 이럴 때 쓰도록 자체 점검 대신 정해진 시간을 기다리는 `waitInsteadOfSelfCheck` 옵션이 생겼습니다.

cert-manager의 명령줄 도구 `cmctl`을 쓰면 사슬을 한 번에 요약해 보고 갱신을 바로 시킬 수 있습니다.

```bash
cmctl status certificate ingest-api-tls -n rag   # Certificate부터 Challenge까지 상태 요약
cmctl renew ingest-api-tls -n rag                # 갱신 시각을 기다리지 않고 지금 다시 발급
```

평소에는 만료를 지표로 감시합니다. cert-manager는 `certmanager_certificate_expiration_timestamp_seconds`(만료 시각)와 `certmanager_certificate_ready_status`(Ready 여부)를 내보냅니다. 기본 설정에서는 남은 기간이 1/3(90일 인증서면 30일)이 되면 갱신하므로 남은 기간이 그보다 한참 짧다면 갱신이 실패하고 있습니다.

```promql
# 만료까지 14일 안 남은 인증서
certmanager_certificate_expiration_timestamp_seconds - time() < 14 * 24 * 3600
```

→ [Prometheus와 Grafana](./prometheus.md)

## 사설 CA와 trust-manager

클러스터 안 서비스는 공인 CA를 쓸 수 없습니다. `agent-api.rag.svc` 같은 이름은 인터넷의 CA가 확인할 방법이 없기 때문입니다. 이때는 사설 CA를 만들어 CA Issuer로 발급합니다. SelfSigned Issuer로 루트 인증서를 하나 만들고 그 Secret을 CA Issuer가 쓰게 합니다.

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata: {name: selfsigned}
spec: {selfSigned: {}}
---
apiVersion: cert-manager.io/v1
kind: Certificate
metadata: {name: rag-root-ca, namespace: cert-manager}
spec:
  isCA: true
  commonName: rag-root-ca
  secretName: rag-root-ca
  duration: 87600h                     # 10년. 루트는 길게
  privateKey: {algorithm: ECDSA, size: 256}
  issuerRef: {name: selfsigned, kind: ClusterIssuer}
---
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata: {name: rag-ca}
spec: {ca: {secretName: rag-root-ca}}  # cert-manager namespace의 Secret을 읽음
```

이제 `issuerRef: {name: rag-ca, kind: ClusterIssuer}`로 agent-api의 인증서(`dnsNames: [agent-api.rag.svc]`)를 받을 수 있습니다. [Istio](./istio.md) 같은 서비스 메시를 쓰면 메시가 서비스 사이 mTLS 인증서를 따로 관리하므로 이 단계는 메시가 없을 때의 방법입니다.

부르는 쪽도 이 CA를 믿게 해야 합니다. <Term>trust-manager</Term>는 cert-manager 프로젝트의 작은 컨트롤러로, CA 인증서 묶음(trust bundle)을 여러 namespace의 ConfigMap으로 나눠 줍니다. 2026년 12월 기준 v0.26.0입니다.

```yaml
apiVersion: trust.cert-manager.io/v1alpha1
kind: Bundle
metadata: {name: rag-ca-bundle}          # 클러스터 범위
spec:
  sources:
    - useDefaultCAs: true                # 공인 CA 묶음도 함께 (바깥 HTTPS 호출용)
    - secret: {name: rag-root-ca, key: tls.crt}   # trust-manager namespace(기본 cert-manager)의 Secret
  target:
    configMap: {key: ca-bundle.pem}
    namespaceSelector: {matchLabels: {trust: rag}}
```

`trust: rag` label이 붙은 namespace마다 ConfigMap `rag-ca-bundle`이 생깁니다. ingest-api는 이것을 마운트하고 경로를 환경 변수로 알려 줍니다. Python `requests`는 운영체제 인증서 저장소가 아니라 certifi 패키지의 묶음을 쓰므로 `REQUESTS_CA_BUNDLE`을 지정해야 사설 CA를 믿습니다.

```yaml
          env:
            - {name: REQUESTS_CA_BUNDLE, value: /etc/ssl/rag/ca-bundle.pem}
          volumeMounts:
            - {name: ca-bundle, mountPath: /etc/ssl/rag, readOnly: true}
      volumes:
        - name: ca-bundle
          configMap: {name: rag-ca-bundle}
```

루트 CA를 바꿀 때는 새 루트와 옛 루트를 한동안 함께 묶음에 넣어 두고 모든 서비스 인증서가 새 루트로 다시 발급된 뒤에 옛 루트를 뺍니다. trust-manager는 이 겹치는 기간을 관리하기 쉽게 해 줍니다.

## 시험에서는

cert-manager는 CKA·CKAD 범위가 아닙니다. CKS의 "Ingress에 TLS 설정"은 TLS Secret을 직접 만들어 Ingress에 거는 수준입니다. 시험장에서는 이렇게 빠르게 씁니다.

```bash
kubectl -n rag create secret tls ingest-api-tls --cert=tls.crt --key=tls.key
kubectl -n rag create ingress ingest-api --class=example \
  --rule="ingest.example.com/*=ingest-api:18083,tls=ingest-api-tls" --dry-run=client -o yaml
kubectl explain ingress.spec.tls
```

시험에서는 다음을 자주 틀립니다.

- Secret과 Ingress가 다른 namespace에 있음. Ingress는 같은 namespace의 Secret만 읽음
- `tls.hosts`의 이름과 `rules.host`가 다름
- `--rule`의 `tls=` 뒤에 Secret 이름을 빼먹어 TLS 없이 만들어짐

## 정리

1. cert-manager는 인증서를 원하는 상태로 적어 두면 발급과 갱신을 맞춰 주는 컨트롤러
   - 손으로 넣은 인증서는 만료일을 사람만 기억함. Let's Encrypt 수명은 2027년 64일, 2028년 45일로 짧아짐
2. Issuer·ClusterIssuer는 어디서 받을지, Certificate는 무엇을 받을지
   - ACME(Let's Encrypt), CA(사설), SelfSigned가 주로 쓰임. ClusterIssuer의 Secret은 cert-manager namespace에 둠
   - 결과는 `kubernetes.io/tls` Secret(`tls.crt`, `tls.key`, `ca.crt`)
3. Gateway·Ingress에 `cert-manager.io/cluster-issuer` annotation을 달면 Certificate를 대신 만듦
   - Gateway listener는 hostname 필수, `tls.mode: Terminate`, Secret은 같은 namespace
4. HTTP-01은 80 포트로, DNS-01은 TXT 레코드로 도메인 소유를 확인
   - 와일드카드와 내부 전용 주소는 DNS-01만 됨
5. 기본 갱신은 수명의 2/3 지점
   - 90일 → 60일, 45일 → 30일. 고정 `renewBefore`는 수명이 짧아지면 발급 반복에 빠질 수 있음. `renewBeforePercentage` 권장
6. 장애는 Certificate → CertificateRequest → Order → Challenge 순서로 내려가며 찾음
   - Challenge의 Reason에 원인이 적힘. 평소에는 만료 시각 지표로 감시
7. 사설 CA는 SelfSigned → CA Issuer로 만들고 trust-manager로 CA 묶음을 나눠 줌

## 퀴즈

<Quiz items={[
  {ask: 'Let\'s Encrypt 인증서 수명이 64일이 되었고 Certificate에는 duration, renewBefore, renewBeforePercentage를 적지 않았습니다. cert-manager는 발급 뒤 며칠째에 갱신합니까?', opts: ['약 30일', '약 42.7일', '60일'], ans: 1, why: '아무것도 적지 않으면 실제 발급된 인증서 수명의 2/3 지점에서 갱신합니다. 64 × 2/3 ≈ 42.7일이고, 그때 남은 기간은 약 21.3일입니다. 기본값은 수명에 따라 함께 줄어듭니다.'},
  {ask: '*.rag.example.com 와일드카드 인증서를 Let\'s Encrypt에서 받으려 합니다. 게이트웨이는 80과 443 포트가 모두 인터넷에 열려 있습니다. 어떤 challenge를 써야 합니까?', opts: ['HTTP-01', 'DNS-01', '둘 다 됨'], ans: 1, why: 'HTTP-01로는 와일드카드 인증서를 받을 수 없습니다. 와일드카드는 _acme-challenge TXT 레코드로 확인하는 DNS-01만 됩니다. 포트가 열려 있는지는 상관없습니다.'},
  {ask: 'Certificate가 READY False입니다. CertificateRequest는 APPROVED True·READY False, Order와 Challenge는 pending이고 Challenge의 Reason은 "wrong status code \'404\', expected \'200\'"입니다. 가장 먼저 확인할 곳은?', opts: ['ClusterIssuer의 ACME server 주소', 'Gateway에 해당 hostname의 80 포트 HTTP listener가 있고 확인용 HTTPRoute가 붙었는지', 'Secret ingest-api-tls의 tls.key'], ans: 1, why: '사슬 맨 끝인 Challenge에서 막혔고, 확인 주소가 404를 돌려줬습니다. Issuer와 계정은 정상이라 Order까지 만들어졌습니다. 확인용 요청이 cert-manager가 띄운 파드까지 가지 못하는 것이니 80 listener와 hostname, 확인용 HTTPRoute가 Gateway에 붙었는지 봅니다.'},
]} />

## 영상으로 보기

- [Free SSL Certs in Kubernetes! Cert Manager Tutorial](https://www.youtube.com/watch?v=DvXkD0f-lhY): Christian Lempa, 약 17분, 영어

<details>
<summary>더 깊이: 임시 인증서, 갱신 창, 발급 제한, 다른 연동 방식, 참고한 공식 문서</summary>

**발급 과정의 키 흐름.** cert-manager는 개인 키를 클러스터 안에서 만들고 임시 Secret에 둡니다. 그 키로 CSR을 만들어 CertificateRequest에 담고 Issuer가 서명한 인증서가 돌아오면 키와 함께 최종 Secret에 씁니다. 개인 키는 CA에 보내지 않습니다. CA는 CSR 안의 공개 키에 서명할 뿐입니다.

**임시 인증서.** Certificate에 `cert-manager.io/issue-temporary-certificate: "true"` annotation을 달면 발급이 끝날 때까지 자체 서명한 임시 인증서를 Secret에 넣어 둡니다. Secret이 비어 있으면 뜨지 않는 게이트웨이 구현에 필요합니다. 임시 인증서는 클라이언트가 믿지 않으므로 그동안 HTTPS 접속은 실패합니다.

**갱신 창.** 1.21에서 Certificate에 `renewal` 필드가 생겨 갱신을 특정 시간대(예: 평일 업무 시간)에만 하도록 제한하거나 자동 갱신을 끌 수 있습니다. 만료 전에 맞는 시간대가 없으면 계산된 시각에 그대로 갱신합니다.

**발급 제한.** Let's Encrypt는 계정·도메인·같은 이름 묶음별로 발급 횟수를 제한합니다. 같은 이름 묶음으로 짧은 기간에 너무 많이 발급하면 429 응답을 받습니다. 수치는 바뀔 수 있으니 공식 Rate Limits 문서를 확인하고 설정을 시험할 때는 스테이징 서버를 씁니다. 1.21은 CertificateRequest 재시도 간격의 상한을 정하는 옵션(기본 32시간)도 더했습니다.

**도메인 확인 재사용.** Let's Encrypt는 한 번 확인한 도메인을 일정 기간 다시 확인하지 않고 씁니다. 지금은 30일이고 2027년 2월에 10일, 2028년 2월에 7시간으로 줄어듭니다. 앞으로는 거의 매번 challenge를 다시 통과해야 하므로 80 포트나 DNS 토큰이 늘 살아 있어야 합니다.

**Secret을 거치지 않는 방법.** csi-driver를 쓰면 파드가 뜰 때 CSI 볼륨으로 인증서를 바로 발급받아 마운트하고 Secret을 만들지 않습니다. 파드마다 다른 인증서가 필요할 때 씁니다. istio-csr은 Istio의 워크로드 인증서를 istiod 대신 cert-manager Issuer로 발급하게 해서 회사 CA 체계에 메시를 맞출 때 씁니다.

**RBAC 변경.** 1.21에서 집계 ClusterRole `cert-manager-edit`가 Challenge 생성, Order 생성·수정 권한을 더는 주지 않습니다(보안 권고 GHSA-8rvj-mm4h-c258). 이 권한에 기대던 자동화가 있다면 업그레이드 전에 확인합니다.

**trust-manager의 namespace 선택.** `namespaceSelector`를 비워 두면 지금은 모든 namespace에 ConfigMap을 만들지만 공식 문서는 앞으로 비어 있을 때 trust-manager의 namespace에만 만들도록 바뀔 것이라고 예고합니다. 처음부터 label로 대상을 정해 두면 바뀌어도 영향이 없습니다.

참고한 공식 문서 (2026년 12월 기준, cert-manager v1.21.3, trust-manager v0.26.0)

- Supported Releases(1.21·1.20 지원, 1.22 예정): https://cert-manager.io/docs/releases/
- Release notes 1.21(ARI, renewal 필드, waitInsteadOfSelfCheck, RBAC 변경): https://cert-manager.io/docs/releases/release-notes/release-notes-1.21/
- Helm 설치: https://cert-manager.io/docs/installation/helm/
- Certificate resource(duration 90일, 2/3 지점 갱신, renewBeforePercentage, rotationPolicy 기본값 변경): https://cert-manager.io/docs/usage/certificate/
- ACME 설정(HTTP-01·DNS-01, profile 필드 v1.18+, 계정 키): https://cert-manager.io/docs/configuration/acme/
- Gateway 연동(enable 값, annotation, listener 조건): https://cert-manager.io/docs/usage/gateway/
- Ingress 연동(annotation, ingress-nginx 은퇴 안내): https://cert-manager.io/docs/usage/ingress/
- Troubleshooting(리소스 사슬과 확인 명령): https://cert-manager.io/docs/troubleshooting/
- trust-manager: https://cert-manager.io/docs/trust/trust-manager/
- GitHub 릴리스(v1.21.3, v1.22.0-beta.0): https://github.com/cert-manager/cert-manager/releases
- Let's Encrypt, Decreasing Certificate Lifetimes to 45 Days(64일·45일 일정, 확인 재사용 기간, profile): https://letsencrypt.org/2025/12/02/from-90-to-45/
- Let's Encrypt, Expiration Notification Service Has Ended(2025-06-04): https://letsencrypt.org/2025/06/26/expiration-notification-service-has-ended
- Let's Encrypt, Challenge Types(HTTP-01 80 포트, 와일드카드는 DNS-01): https://letsencrypt.org/docs/challenge-types/
- CNCF 커리큘럼(CKS의 Ingress TLS): https://github.com/cncf/curriculum

</details>
