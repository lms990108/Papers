---
title: 오픈텔레메트리와 분산 추적 (OpenTelemetry, distributed tracing)
sidebar_position: 8
sidebar_custom_props:
  short: OpenTelemetry
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import OpenTelemetryWhereSlow from '@site/src/components/viz/infra/eco/OpenTelemetryWhereSlow';
import OpenTelemetryTraceWaterfall from '@site/src/components/viz/infra/eco/OpenTelemetryTraceWaterfall';
import Term from '@site/src/components/Term';

<Term>분산 추적</Term>은 요청 하나가 여러 서비스를 거치는 동안 어느 서비스의 어느 단계에서 몇 초를 썼는지를 한 장의 기록으로 잇는 방법입니다. <Term>OpenTelemetry</Term>는 그 기록을 만들고 보내는 방법을 정한 오픈소스 표준이자 도구 모음입니다. 예제 시스템에서는 EAI의 요청이 `ingest-api`를 거쳐 `agent-api`까지 가는 사슬이 대상입니다. 두 앱에 OpenTelemetry를 붙이면 요청 하나가 첨부 다운로드에 몇 초, 덤프 쓰기에 몇 초, 색인에 몇 초를 썼는지 그림 한 장으로 봅니다.

이런 상황에서 쓰입니다.

- **어디서 느린지 찾기**: "41초 걸렸다"는 연락을 받고 그중 30초가 첨부 하나의 timeout이었다는 것까지 좁힙니다.
- **서비스 사이 의존 파악**: ingest-api가 무엇을 어떤 순서로 부르는지, 차례로 부르는지 동시에 부르는지 기록으로 확인합니다.
- **오류의 출발점 찾기**: agent-api가 500을 돌려준 요청에서 실제로 처음 실패한 곳이 벡터 DB 호출인지 봅니다.
- **지표·로그와 잇기**: p95 그래프의 튄 점이나 ERROR 로그 한 줄에서 그 요청의 trace로 넘어갑니다.

이 페이지는 CKA·CKAD 시험 범위가 아니어서 실무 관점으로 씁니다. OpenTelemetry를 따로 다루는 자격증으로 CNCF의 OTCA(OpenTelemetry Certified Associate)가 있습니다.

## 문제점

EAI 담당자가 "어제 보낸 문서 하나가 응답까지 41초 걸렸고 PARTIAL로 끝났다"며 guid를 보내왔습니다. 세 시스템이 가진 기록을 모아 보면 아래 그림과 같습니다.

<OpenTelemetryWhereSlow />

EAI는 41.0초를 기다렸다는 것만 압니다. ingest-api 로그에는 요청을 받은 줄과 끝난 줄, 전체 40.8초가 있습니다. agent-api 로그에는 색인에 5.1초 걸렸다는 줄이 있는데, guid 대신 덤프 파일 경로를 찍고 있어 이 줄이 그 요청인지는 시각과 경로를 손으로 맞춰 봐야 합니다. 셋 모두 자기 구간의 합계만 알고 41초 중 약 35초가 어디에 쓰였는지는 어느 기록에도 없습니다.

ingest-api 코드에 단계마다 시간을 재는 로그를 넣을 수는 있습니다. 그러면 첨부 다운로드, 덤프 쓰기, agent-api 호출이 각각 몇 초였는지는 남습니다. 하지만 서비스가 하나 늘 때마다 같은 규칙으로 시간을 찍고, 줄을 이어 줄 식별자를 넘기고, 모아서 순서대로 그리는 일을 모두 손으로 해야 합니다. [Prometheus](./prometheus.md)의 p95 그래프는 "12시 10분부터 전체가 느려졌다"는 데까지는 알려 주지만 요청 하나 안을 보여 주지 않습니다. 이 빈자리를 표준 방식으로 채우는 것이 분산 추적입니다.

## trace와 span

분산 추적에서 요청 하나의 전체 기록을 trace, 그 안의 한 단계를 <Term>span</Term>이라고 합니다. 위의 41초 요청을 trace 하나로 펼치면 아래와 같습니다. 이렇게 span을 시간축 위에 겹쳐 그린 그림을 워터폴이라고 부릅니다.

<OpenTelemetryTraceWaterfall />

그림의 줄 하나가 span 하나이고 span마다 이런 값이 들어 있습니다.

- **trace ID**: 이 요청 전체에 붙는 16바이트 식별자(16진수 32자리)입니다. 그림 제목의 `4bf92f35…`이고 모든 span이 같은 값을 갖습니다.
- **span ID와 부모 span ID**: span마다 8바이트 식별자가 있고 자기를 만든 span의 ID를 부모로 적습니다. 들여쓰기가 이 부모-자식 관계입니다.
- **이름, 시작 시각, 끝 시각**: 막대의 위치와 길이입니다.
- **속성(attributes)**: `http.route=/ingest`, `http.response.status_code=200`, 우리가 단 `ingest.guid=a1b2` 같은 키·값입니다.
- **상태와 이벤트**: 실패한 span은 status가 ERROR이고 예외 내용이 이벤트로 붙습니다.

그림을 위에서부터 읽으면 범인이 바로 나옵니다. 뿌리 span `POST /ingest` 40.8초 중 `download_attachments`가 34.5초이고 그 안의 `GET b.pdf`가 30.0초 만에 ERROR로 끝났습니다. 첨부 서버가 b.pdf에 응답하지 않아 30초 timeout까지 기다린 것이고, 그래서 문서가 PARTIAL로 끝났습니다. 막대 모양을 보면 a.pdf, b.pdf, c.pdf가 겹치지 않고 차례로 놓여 있습니다. 첨부를 동시에 받게 고치면 이 요청은 b.pdf의 30초에 나머지 6초 남짓을 더한 36초 정도로 줄고, 첨부 서버가 정상인 날에는 가장 오래 걸리는 첨부 하나만큼만 기다립니다. agent-api 쪽 5.1초는 전체의 12% 정도라 지금 고칠 곳이 아닙니다.

## context propagation과 traceparent

ingest-api와 agent-api는 다른 파드의 다른 프로세스인데 그림에서 한 trace로 이어졌습니다. ingest-api가 agent-api를 부를 때 HTTP 헤더에 "지금 trace ID와 내 span ID"를 실어 보냈기 때문입니다. 이렇게 호출을 따라 trace 정보를 넘기는 일을 <Term>context propagation</Term>이라고 하고, 헤더 형식은 W3C Trace Context 권고안의 <Term>traceparent</Term>를 씁니다.

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             │  │                                │                └ flags: 01이면 이 trace를 기록(sampled)
             │  │                                └ 부모 span ID (16진수 16자리, 8바이트)
             │  └ trace ID (16진수 32자리, 16바이트)
             └ 버전
```

agent-api는 이 헤더를 받아 같은 trace ID로 자기 span을 만들고 헤더의 span ID(`POST agent-api` 클라이언트 span)를 부모로 적습니다. 마지막 `01`은 앞쪽에서 이 trace를 기록하기로 했다는 표시라, agent-api도 따라서 기록합니다. 뒤에서 볼 샘플링이 이 표시를 씁니다.

전파는 대부분 자동 계측이 해 줍니다. requests, httpx 같은 HTTP 클라이언트 계측이 나가는 요청에 헤더를 넣고, Flask, FastAPI 같은 서버 계측이 들어온 헤더를 읽습니다. 손으로 챙겨야 하는 곳은 HTTP가 아닌 경로입니다. 예를 들어 ingest-api가 덤프 경로를 메시지 큐에 넣고 agent-api가 나중에 꺼내 처리한다면, 메시지 속성에 traceparent를 직접 넣어야 이어집니다.

EAI가 traceparent를 보내지 않으면 trace는 ingest-api에서 새로 시작합니다. 그래도 ingest-api부터 끝까지는 이어지니 충분히 쓸모 있습니다. EAI 쪽 구간까지 잇는 일은 송신 측과 합의할 일이고, 그 전까지는 뿌리 span에 guid를 속성으로 달아 업무 식별자로 trace를 찾게 합니다.

## OpenTelemetry의 구성

OpenTelemetry는 지표, 로그, 추적을 모두 다루지만 이 페이지에서는 추적을 중심으로 봅니다. 구성 요소는 셋입니다.

- **API와 SDK**: 앱 안에서 span을 만들고(API), 모으고 샘플링해 내보내는(SDK) 라이브러리입니다. 언어마다 있습니다.
- **계측 라이브러리**: Flask, requests, psycopg 같은 유명 라이브러리에 span을 자동으로 만들어 넣는 플러그인입니다. 코드를 고치지 않고 붙이는 것을 <Term>자동 계측</Term>이라고 합니다.
- <Term>OpenTelemetry Collector</Term>: 앱이 보낸 데이터를 받아 가공한 뒤 저장소로 보내는 별도 프로세스입니다.

이들 사이에서 데이터를 주고받는 규약이 <Term>OTLP</Term>(OpenTelemetry Protocol)입니다. 포트는 gRPC가 4317, HTTP가 4318입니다. Jaeger, Tempo, Prometheus 같은 저장소도 OTLP를 직접 받습니다.

### Python 앱에 붙이기

Python은 코드를 고치지 않고 실행 명령만 바꿔 자동 계측을 붙일 수 있습니다.

```bash
pip install opentelemetry-distro opentelemetry-exporter-otlp
opentelemetry-bootstrap -a install     # 설치된 라이브러리(Flask, requests 등)에 맞는 계측을 찾아 설치

OTEL_SERVICE_NAME=ingest-api \
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector.observability:4318 \
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf \
opentelemetry-instrument gunicorn -c gunicorn.conf.py app:app
```

이것만으로 들어온 요청(`POST /ingest`)과 나가는 HTTP 호출(`GET b.pdf`, `POST agent-api`)의 span이 생기고 traceparent도 오갑니다. 그림의 `download_attachments`, `write_dump`처럼 우리 코드 안의 단계는 직접 span을 만듭니다.

```python
from opentelemetry import trace

tracer = trace.get_tracer("ingest-api")

def download_attachments(guid, attachments):
    with tracer.start_as_current_span("download_attachments") as span:
        span.set_attribute("ingest.guid", guid)
        span.set_attribute("ingest.attachments", len(attachments))
        for a in attachments:
            try:
                fetch(a.url, timeout=30)      # requests 계측이 GET span을 이 span의 자식으로 만든다
            except requests.Timeout as e:
                span.add_event("attachment_failed", {"file": a.name})
                # 자식 GET span에는 계측이 status ERROR와 예외를 이미 적어 둔다
```

`start_as_current_span`은 span을 "지금 span"으로 정해 두므로, 그 안에서 생기는 span은 따로 넘기지 않아도 자식으로 붙습니다. 속성 이름은 OpenTelemetry가 정한 `http.*`, `db.*` 같은 이름과 겹치지 않게 앱 이름을 앞에 붙입니다.

ingest-api는 gunicorn worker를 여러 개 띄웁니다. 공식 문서에 따르면 worker가 여럿인 gunicorn에서 자동 계측은 trace와 로그는 되지만 지표는 깨질 수 있습니다. SDK가 쓰는 백그라운드 스레드와 잠금이 fork를 거치며 어긋나기 때문입니다. 지표까지 OpenTelemetry로 내보내려면 gunicorn의 `post_fork` 훅에서 worker마다 SDK를 초기화합니다. 예제처럼 지표는 prometheus_client로, 추적만 OpenTelemetry로 하면 이 문제를 피할 수 있습니다.

### Collector: receiver, processor, exporter

앱이 저장소로 바로 보낼 수도 있지만 보통은 Collector를 사이에 둡니다. 저장소를 바꿔도 앱 설정은 그대로이고, 샘플링, 민감한 속성 지우기, 파드 정보 붙이기를 한곳에서 하기 때문입니다. Collector 설정은 세 종류의 부품과 그것을 잇는 pipeline으로 이뤄집니다.

```yaml
receivers:
  otlp:
    protocols:
      grpc: {endpoint: 0.0.0.0:4317}
      http: {endpoint: 0.0.0.0:4318}
processors:
  memory_limiter: {check_interval: 1s, limit_percentage: 75, spike_limit_percentage: 15}
  k8sattributes: {}            # 보낸 파드의 IP로 namespace, 파드 이름, Deployment 이름을 붙인다
  attributes/scrub:
    actions:
      - {key: http.request.header.authorization, action: delete}
  batch: {}
exporters:
  otlp/tempo:
    endpoint: tempo.observability:4317
    tls: {insecure: true}
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, k8sattributes, attributes/scrub, batch]
      exporters: [otlp/tempo]
```

- **receiver**: 데이터를 받는 입구입니다. OTLP 말고도 Jaeger, Zipkin 형식, 파일(filelog), Prometheus scrape까지 있습니다.
- **processor**: 받은 데이터를 고칩니다. 순서대로 적용되므로 `memory_limiter`를 맨 앞에, 묶어 보내는 `batch`를 맨 뒤에 둡니다.
- **exporter**: 저장소로 내보내는 출구입니다. 같은 데이터를 두 저장소로 동시에 보낼 수도 있습니다.

Collector 부품은 공식 배포판(core)과 부품이 더 많은 contrib 배포판에 나뉘어 들어 있습니다. `k8sattributes`, 뒤에 나올 `tail_sampling`은 contrib에 있습니다.

## 쿠버네티스에 배포하기: OpenTelemetry Operator

쿠버네티스에서는 OpenTelemetry Operator가 두 가지를 맡습니다. Collector를 CRD로 띄워 주고 앱 파드에 자동 계측을 넣어 줍니다. Operator는 파드를 고치는 admission webhook을 쓰므로 그 인증서를 만들 cert-manager가 먼저 깔려 있어야 합니다(→ [cert-manager](./cert-manager.md)).

```bash
kubectl apply -f https://github.com/open-telemetry/opentelemetry-operator/releases/latest/download/opentelemetry-operator.yaml
```

Collector는 `OpenTelemetryCollector` 객체로 띄웁니다. `spec.config`에 위의 Collector 설정을 그대로 넣습니다.

```yaml
apiVersion: opentelemetry.io/v1beta1
kind: OpenTelemetryCollector
metadata: {name: otel, namespace: observability}
spec:
  mode: deployment          # deployment | daemonset | statefulset | sidecar
  replicas: 2
  config:
    receivers: {otlp: {protocols: {grpc: {endpoint: 0.0.0.0:4317}, http: {endpoint: 0.0.0.0:4318}}}}
    processors: {memory_limiter: {check_interval: 1s, limit_percentage: 75, spike_limit_percentage: 15}, batch: {}}
    exporters: {otlp/tempo: {endpoint: tempo.observability:4317, tls: {insecure: true}}}
    service:
      pipelines:
        traces: {receivers: [otlp], processors: [memory_limiter, batch], exporters: [otlp/tempo]}
```

Operator는 이 설정에서 receiver 포트를 읽어 `otel-collector`라는 Service를 만들어 줍니다. 앱은 `http://otel-collector.observability:4318`로 보냅니다. `mode`는 Collector를 어떤 모양으로 띄울지 정합니다. 노드마다 하나씩 두고 로그 파일까지 읽게 하려면 daemonset, 위처럼 중앙에 몇 개 두려면 deployment입니다.

자동 계측은 `Instrumentation` 객체에 "어디로 보내고 무엇을 샘플링할지"를 적어 두고, 파드에 annotation을 달아 켭니다.

```yaml
apiVersion: opentelemetry.io/v1alpha1
kind: Instrumentation
metadata: {name: default, namespace: rag}
spec:
  exporter:
    endpoint: http://otel-collector.observability:4318    # Python은 http/protobuf, 4318
  propagators: [tracecontext, baggage]
  sampler:
    type: parentbased_traceidratio
    argument: "1"                                          # 1 = 전부 기록
```

```yaml
# ingest-api Deployment의 파드 template
  template:
    metadata:
      labels: {app: ingest-api}
      annotations:
        instrumentation.opentelemetry.io/inject-python: "true"
```

annotation이 붙은 파드가 만들어질 때 Operator의 webhook이 init container를 하나 끼워 넣어 계측 라이브러리를 공유 볼륨에 복사하고, 앱 컨테이너에 `PYTHONPATH`와 `OTEL_*` 환경 변수를 넣습니다. 이미지를 다시 빌드하지 않아도 되고 서비스 이름은 Deployment 이름(ingest-api)으로 정해집니다. 이미 떠 있는 파드에는 들어가지 않으므로 annotation을 단 뒤 `kubectl -n rag rollout restart deployment/ingest-api`로 새로 띄웁니다. 들어갔는지는 `kubectl -n rag get pod <파드> -o yaml`에서 `opentelemetry-auto-instrumentation-python` init container와 `OTEL_SERVICE_NAME` 환경 변수로 확인합니다.

Python 자동 계측은 OTLP를 http/protobuf로만 보내므로 endpoint는 4318이어야 합니다. 4317(gRPC)로 적으면 연결은 되는 듯한데 span이 하나도 오지 않습니다.

## 저장하고 보기: Jaeger와 Tempo

Collector가 보낸 trace를 저장하고 워터폴로 보여 주는 백엔드로는 Jaeger와 Grafana Tempo가 많이 쓰입니다.

- <Term>Jaeger</Term>: 분산 추적을 위해 만들어진 CNCF 졸업 프로젝트입니다. 2026년 12월 기준 v2(최신 2.23)이고, v2는 OpenTelemetry Collector를 바탕으로 다시 만들어 OTLP를 바로 받습니다. v1은 2025년 12월 31일에 지원이 끝났습니다. 저장소로 Elasticsearch, OpenSearch, Cassandra 등을 붙이고 자체 화면으로 trace를 찾습니다.
- <Term>Tempo</Term>: Grafana가 만든 trace 저장소로 S3 같은 오브젝트 저장소에 trace를 둡니다. trace ID로 찾는 것이 기본이고 TraceQL로 조건 검색도 합니다. 화면은 Grafana를 씁니다. 2026년 12월 기준 3.1.x입니다.

```traceql
{ resource.service.name = "ingest-api" && duration > 30s }
{ span.ingest.guid = "a1b2" }
```

지표를 이미 Prometheus와 Grafana로, 로그를 Loki로 보고 있다면 Tempo를 붙여 한 화면에서 셋을 오가는 구성이 흔합니다. 추적만 따로 운영하거나 Elasticsearch를 이미 운영하고 있다면 Jaeger가 자연스럽습니다.

## 샘플링: head와 tail

모든 요청의 trace를 다 남기면 저장 비용이 요청 수에 비례해 늘어납니다. 그래서 일부만 남기는데, 언제 고르느냐에 따라 두 가지로 나뉩니다.

평소 ingest-api는 하루 5만 건이라 trace당 span 11개, span당 1KB로 잡아도 하루 550MB입니다. 이 정도면 전부 남깁니다. 그런데 초기 적재처럼 초당 100건이 하루 종일 들어온다고 해 봅니다. 하루 864만 trace × 11 span × 1KB ≈ 95GB입니다. 30일이면 2.8TB가 넘습니다.

<Term>head 샘플링</Term>은 trace가 시작될 때, 곧 뿌리 span을 만드는 순간에 남길지 정합니다. 비율 10%면 trace ID를 보고 10%만 `sampled` 표시를 붙이고, traceparent의 flags로 그 결정이 뒤 서비스에 전해집니다. 하루 95GB가 9.5GB로 줄고, 버리는 90%는 처음부터 만들지도 않으니 앱 부담도 줄어듭니다.

```yaml
# Instrumentation의 sampler
  sampler:
    type: parentbased_traceidratio    # 부모가 정했으면 따르고, 내가 뿌리면 비율로
    argument: "0.1"
```

하지만 시작할 때는 이 요청이 실패할지, 느릴지 모릅니다. 실패가 하루 0.2%(17,280건)라면 head 샘플링 10%는 그중 약 1,728건만 남깁니다. 오늘 문의가 온 바로 그 요청의 trace가 없을 확률이 90%입니다.

<Term>tail 샘플링</Term>은 trace가 끝난 뒤 전체를 보고 정합니다. Collector가 span을 trace별로 모아 일정 시간(기본 30초) 기다렸다가 정책에 맞춰 고릅니다. 앱은 전부 보내고(head 100%), Collector에서 거릅니다.

```yaml
processors:
  tail_sampling:
    decision_wait: 60s                 # ingest 요청은 수십 초 걸리므로 기본 30초보다 길게
    policies:
      - {name: errors, type: status_code, status_code: {status_codes: [ERROR]}}
      - {name: slow, type: latency, latency: {threshold_ms: 10000}}
      - {name: rest, type: probabilistic, probabilistic: {sampling_percentage: 5}}
```

정책은 하나라도 맞으면 남깁니다. 하루 864만 trace에서 오류 17,280건과 10초 넘는 느린 요청 1%(86,400건)는 모두 남고, 나머지 853만 6,320건에서 5%인 42만 6,816건을 고릅니다. 합계 53만 496건, 전체의 약 6.1%라 하루 약 5.8GB(53만 × 11 × 1KB)입니다. head 10%보다 적게 저장하면서 오류와 느린 요청은 하나도 놓치지 않습니다.

대가도 있습니다.

- **Collector가 무거워진다**: 결정할 때까지 trace를 메모리에 들고 있어야 합니다. 초당 100 trace × 60초면 6,000개 trace가 늘 메모리에 있습니다(기본 상한 `num_traces` 5만).
- **한 trace의 span이 한 Collector로 모여야 한다**: Collector를 여러 대 두면 span이 흩어져 반쪽 trace로 판단합니다. 그래서 2단 구성을 씁니다. 앞단 Collector가 loadbalancing exporter로 trace ID에 따라 뒷단 Collector를 골라 보냅니다.
- **앱의 부담은 그대로**: 앱은 모든 span을 만들어 보냅니다.

2026년 12월 기준 `tail_sampling` processor는 contrib 배포판의 beta 단계입니다.

## 지표, 로그, 추적 잇기

세 신호는 각자 잘하는 질문이 다릅니다. 지표는 "언제부터 얼마나", 로그는 "그때 무슨 메시지가", 추적은 "그 요청 안에서 어디가"에 답합니다. 실제 장애 대응에서는 셋을 오가야 하니, 서로 넘어갈 수 있게 공통 값을 심어 둡니다.

**로그에 trace_id 넣기**: 로그 줄마다 그 순간의 trace ID를 넣으면, Loki에서 찾은 ERROR 줄에서 Tempo의 trace로, trace에서 그 요청의 로그로 넘어갈 수 있습니다. [로그 수집](./logging.md)의 JSON formatter에 두 줄을 더합니다.

```python
from opentelemetry import trace

class JsonFormatter(logging.Formatter):
    def format(self, record):
        ctx = trace.get_current_span().get_span_context()
        doc = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "msg": record.getMessage(),
            "guid": guid_var.get(),
            "trace_id": format(ctx.trace_id, "032x") if ctx.is_valid else None,
            "span_id": format(ctx.span_id, "016x") if ctx.is_valid else None,
        }
        return json.dumps(doc, ensure_ascii=False)
```

logging 계측을 쓰면 `OTEL_PYTHON_LOG_CORRELATION=true`로 로그 레코드에 `otelTraceID`, `otelSpanID`가 자동으로 붙으므로 그 값을 써도 됩니다. Grafana에서는 Loki 데이터 소스의 derived field로 `trace_id` 값을 Tempo 링크로 바꾸고, Tempo 데이터 소스의 "trace to logs" 설정으로 반대 방향을 잇습니다.

**지표에서 trace로**: Prometheus histogram의 bucket 값 옆에 그 구간에 든 요청 하나의 trace ID를 exemplar로 붙여 두면, p95 그래프의 점에서 실제 느린 요청의 trace로 넘어갈 수 있습니다. 다만 prometheus_client의 멀티프로세스 모드는 exemplar를 지원하지 않습니다. gunicorn worker가 여럿인 ingest-api라면 로그의 trace_id로 잇는 편이 현실적입니다.

**trace에서 지표 만들기**: Collector의 spanmetrics connector는 지나가는 span으로 서비스별 요청 수, 오류 수, 처리 시간 histogram을 만들어 Prometheus로 보냅니다. 앱에 지표 코드를 따로 넣지 않아도 기본 대시보드를 그릴 수 있습니다. 샘플링 전에 계산해야 숫자가 맞으므로 tail_sampling보다 앞단에 둡니다.

### 신호별 안정성 단계

OpenTelemetry는 신호와 언어마다 성숙도가 다릅니다. 2026년 12월 기준 공식 상태 페이지는 이렇습니다.

| | 추적 | 지표 | 로그 |
| --- | --- | --- | --- |
| 명세 API | stable | stable | stable |
| 명세 SDK | stable | mixed | stable |
| OTLP 프로토콜 | stable | stable | stable |
| Python SDK | stable | stable | development |

Python에서 추적과 지표는 안정이지만 로그 SDK는 아직 development 단계입니다. Python 앱의 로그는 위처럼 stdout JSON에 trace_id를 넣고 노드 에이전트로 모으는 방식이 지금은 덜 흔들립니다. 자동 계측 라이브러리(opentelemetry-python-contrib)는 0.67b처럼 버전 끝에 b가 붙은 beta이고 Operator의 `Instrumentation`은 `v1alpha1`, `OpenTelemetryCollector`는 `v1beta1` API입니다. 버전을 올릴 때는 릴리스 노트를 확인합니다.

## 흔한 실수

- **Python 자동 계측에 4317을 적는다**: Python은 http/protobuf(4318)로 보냅니다. span이 조용히 사라집니다.
- **annotation만 달고 파드를 다시 띄우지 않는다**: 계측은 파드가 만들어질 때 들어갑니다. `rollout restart`가 필요합니다.
- **Operator를 cert-manager 없이 깐다**: webhook 인증서가 없어 Operator가 뜨지 않거나 파드 생성이 막힙니다.
- **중간 서비스가 traceparent를 넘기지 않는다**: 메시지 큐나 직접 만든 HTTP 클라이언트를 거치면 trace가 끊겨 두 조각이 됩니다.
- **head 샘플링 비율을 낮게 두고 오류 trace를 찾는다**: 비율만큼만 남습니다. 오류를 모두 보려면 tail 샘플링입니다.
- **span 속성에 요청 본문이나 인증 헤더를 넣는다**: trace 저장소에 그대로 남습니다. Collector의 attributes processor로 지웁니다.
- **tail_sampling Collector를 그냥 여러 대로 늘린다**: span이 흩어져 판단이 틀립니다. 앞단에 loadbalancing exporter를 둡니다.

## 정리

1. 분산 추적은 요청 하나(trace)를 단계(span)의 나무로 기록한다
   - span마다 trace ID, span ID, 부모 span ID, 시작·끝, 속성, 상태
   - 워터폴에서 가장 긴 자식 span을 따라 내려가면 느린 곳이 나온다
2. 서비스 사이는 W3C traceparent 헤더로 trace ID와 부모 span ID를 넘긴다
   - HTTP는 자동 계측이 넘기고, 큐 같은 경로는 직접 넣는다
3. OpenTelemetry는 API·SDK, 계측 라이브러리, Collector, OTLP로 이뤄진다
   - Python은 `opentelemetry-instrument`로 코드 수정 없이 붙이고, 우리 코드의 단계만 span을 직접 만든다
   - Collector는 receiver → processor → exporter pipeline
4. 쿠버네티스에서는 OpenTelemetry Operator
   - `OpenTelemetryCollector`로 Collector를, `Instrumentation` + annotation으로 자동 계측을 넣는다. cert-manager가 먼저
5. 백엔드는 Jaeger(v2, OTLP 직접 수신)나 Tempo(오브젝트 저장소, Grafana)
6. head 샘플링은 시작할 때 비율로, tail 샘플링은 끝난 뒤 오류·지연 정책으로 고른다
   - tail은 오류를 놓치지 않지만 Collector 메모리와 trace별 라우팅이 필요하다
7. 로그에 trace_id를 넣어 지표·로그·추적을 오간다. Python 로그 SDK는 아직 development

## 퀴즈

<Quiz items={[
  {ask: '하루 200만 trace 중 오류가 0.5%입니다. head 샘플링 비율 20%로 두면 하루에 남는 오류 trace는 대략 몇 건입니까?', opts: ['2,000건', '10,000건', '400,000건'], ans: 0, why: '오류는 200만 × 0.5% = 10,000건입니다. head 샘플링은 시작할 때 오류인지 모른 채 20%를 고르므로 오류 trace도 20%인 약 2,000건만 남습니다. 오류를 모두 남기려면 tail 샘플링의 status_code 정책을 씁니다.'},
  {ask: 'ingest-api에 instrumentation.opentelemetry.io/inject-python annotation을 달아 apply했습니다. 파드는 새로 떴는데 Tempo에 ingest-api span이 하나도 없습니다. Instrumentation의 exporter endpoint는 http://otel-collector.observability:4317입니다. 가장 먼저 고칠 것은?', opts: ['endpoint 포트를 4318로 바꾼다', 'sampler argument를 0.1로 낮춘다', 'traceparent 대신 b3 propagator를 쓴다'], ans: 0, why: 'Python 자동 계측은 OTLP를 http/protobuf로만 보내므로 Collector의 HTTP 포트 4318로 보내야 합니다. 4317은 gRPC 포트라 span이 받아들여지지 않습니다. 샘플링 비율이나 전파 형식은 span이 아예 없는 원인이 아닙니다.'},
  {ask: 'tail_sampling Collector 한 대가 초당 200 trace를 받고 decision_wait가 60초입니다. 결정을 기다리며 메모리에 들고 있는 trace는 대략 몇 개이고, 기본 num_traces(50,000)와 비교하면?', opts: ['3,333개, 여유 있음', '12,000개, 여유 있음', '120,000개, 기본 상한을 넘음'], ans: 1, why: '초당 200 × 60초 = 12,000개 trace를 늘 들고 있습니다. 기본 상한 50,000보다 작으니 여유가 있습니다. 트래픽이 5배로 늘면 60,000개가 되어 상한을 넘으니 num_traces를 늘리거나 decision_wait를 줄여야 합니다.'},
]} />

## 영상으로 보기

- [OpenTelemetry: Simplifying Hybrid Cloud Monitoring](https://www.youtube.com/watch?v=hLvwoow3XTk): IBM Technology, 약 6분, 영어

<details>
<summary>더 깊이: baggage, span 종류, Collector 배치 모양, 버전 현황, 참고한 공식 문서</summary>

**baggage**: traceparent가 trace ID만 넘긴다면, baggage 헤더는 `tenant=acme` 같은 키·값을 호출 사슬 끝까지 넘깁니다. 뒤 서비스가 그 값을 span 속성이나 로그에 쓸 수 있습니다. 모든 호출에 실려 다니므로 작게 쓰고, 외부로 나가는 호출에는 비밀값이 새지 않게 주의합니다.

**span 종류(kind)**: SERVER(요청을 받음), CLIENT(요청을 보냄), INTERNAL(안쪽 단계), PRODUCER·CONSUMER(메시지를 넣고 꺼냄)가 있습니다. 그림의 `POST agent-api`는 ingest-api의 CLIENT span이고 바로 아래 `POST /agent/v2/api/ingest`는 agent-api의 SERVER span입니다. 둘의 시간 차(0.1초 + 0.1초)가 네트워크와 대기 시간입니다.

**Collector 배치 모양**: 흔한 구성은 노드마다 daemonset Collector(에이전트)가 같은 노드 앱의 데이터를 받아 파드 정보를 붙이고, 중앙의 deployment Collector(게이트웨이)가 샘플링과 내보내기를 맡는 2단 구성입니다. tail 샘플링을 하려면 게이트웨이 앞에 loadbalancing exporter 층을 하나 더 둡니다. 작은 클러스터라면 게이트웨이 하나로 시작해도 됩니다.

**Prometheus로 보내기**: Collector의 지표 pipeline은 prometheusremotewrite exporter로 Prometheus에 밀어 넣거나, Prometheus 3.x의 OTLP 수신(`--web.enable-otlp-receiver`)으로 바로 보낼 수 있습니다. → [Prometheus와 Grafana](./prometheus.md)

**버전 현황(2026년 12월 기준, GitHub 릴리스로 확인)**: OpenTelemetry Python SDK 1.46.1, 계측 라이브러리 0.67b1, Collector 0.167.0, Operator 0.165.0, Jaeger 2.23.0, Tempo 3.1.2.

참고한 공식 문서 (2026년 12월 확인)

- 신호별 안정성(명세): https://opentelemetry.io/docs/specs/status/
- 언어별 안정성(Python): https://opentelemetry.io/status/
- Python 자동 계측: https://opentelemetry.io/docs/zero-code/python/
- Python 자동 계측 문제 해결(gunicorn 여러 worker): https://opentelemetry.io/docs/zero-code/python/troubleshooting/
- Operator 자동 계측(Instrumentation, inject-python, http/protobuf): https://opentelemetry.io/docs/platforms/kubernetes/operator/automatic/
- Operator 설치(cert-manager 필요)와 OpenTelemetryCollector: https://github.com/open-telemetry/opentelemetry-operator
- tail_sampling processor: https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/processor/tailsamplingprocessor
- Python logging 계측(OTEL_PYTHON_LOG_CORRELATION): https://opentelemetry-python-contrib.readthedocs.io/en/latest/instrumentation/logging/logging.html
- W3C Trace Context: https://www.w3.org/TR/trace-context/
- Jaeger 다운로드(v1 EOL 2025-12-31): https://www.jaegertracing.io/download/
- prometheus_client 멀티프로세스 모드 제약(exemplar 미지원): https://prometheus.github.io/client_python/multiprocess/

</details>
