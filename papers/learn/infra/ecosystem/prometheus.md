---
title: 프로메테우스와 그라파나 (Prometheus, Grafana)
sidebar_position: 6
sidebar_custom_props:
  short: Prometheus·Grafana
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PrometheusSnapshotVsSeries from '@site/src/components/viz/infra/eco/PrometheusSnapshotVsSeries';
import PrometheusPullArchitecture from '@site/src/components/viz/infra/eco/PrometheusPullArchitecture';
import Term from '@site/src/components/Term';

<Term>Prometheus</Term>는 서버와 앱이 내놓는 숫자(요청 수, 처리 시간, 메모리 사용량)를 일정한 간격으로 모아 시각과 함께 쌓아 두는 모니터링 시스템입니다. 쌓은 값을 조건에 따라 계산해 경보를 내고, <Term>Grafana</Term>는 그 값을 대시보드로 그립니다. 예제 시스템에서는 `ingest-api`가 `/metrics`로 요청 수와 처리 시간, PARTIAL 건수를 내놓고, 클러스터에 깐 Prometheus가 30초마다 그 값을 가져가 "지난 1시간 동안 p95 처리 시간이 얼마였나"에 답합니다.

이런 상황에서 쓰입니다.

- **느려졌다는 연락**: 언제부터, 모든 요청이, 어느 API가 느려졌는지 그래프로 확인합니다.
- **실패 비율 감시**: PARTIAL이나 500 응답 비율이 5%를 넘으면 메신저로 경보를 받습니다.
- **용량 판단**: 노드 디스크나 파드 메모리가 언제쯤 찰지 추세로 봅니다.
- **배포 전후 비교**: 새 이미지로 바꾼 뒤 처리 시간이 달라졌는지 같은 그래프에서 비교합니다.

이 페이지는 CKA·CKAD 시험 범위가 아닙니다. 시험의 "자원 사용량 확인"은 `kubectl top`(metrics-server) 수준이고, 그 내용은 끝의 "시험에서는" 절에 짧게 둡니다. Prometheus를 따로 다루는 자격증으로 CNCF의 PCA(Prometheus Certified Associate)가 있습니다.

## 문제점

어느 날 오후 EAI 담당자에게서 "문서 보내는 데 시간이 너무 걸린다"는 연락을 받았다고 합시다. 손에 있는 도구는 `kubectl top`과 `kubectl logs`입니다. 아래 그림에는 같은 날을 Prometheus에 쌓인 값으로 그린 것과 두 명령이 보여 주는 것을 나란히 놓았습니다.

<PrometheusSnapshotVsSeries />

`kubectl -n rag top pod`는 지금 이 순간의 CPU와 메모리 한 값만 보여 줍니다. 처리 시간은 아예 없고, 10분 전 값도 남기지 않습니다. `kubectl logs`에는 `done 44.1s` 같은 줄이 요청마다 남아 있어 느린 요청 하나는 찾을 수 있습니다. 하지만 수천 줄을 모아 "12시 10분부터 전체가 느려졌고 요청 수는 그대로다"를 읽어 내기는 어렵습니다. 파드가 다시 뜨면 그 줄도 사라집니다.

그림의 주황 선처럼 값이 시간 순서로 쌓여 있으면 이야기가 달라집니다. 처리 시간이 오른 시각을 바로 읽고, 요청 수가 그대로이니 부하가 아니라 요청 하나하나가 느려졌다는 데까지 좁힐 수 있습니다. 그 시각 전후에 배포가 있었는지, 첨부를 받아 오는 외부 서버가 느려졌는지를 맞춰 보면 됩니다. 이렇게 이름 하나에 시각과 값의 쌍이 줄줄이 붙은 데이터를 <Term>시계열</Term>(time series)이라고 합니다. Prometheus는 이 시계열을 모으고 계산하는 도구입니다.

## pull 모델과 scrape

Prometheus는 대상이 값을 보내 주기를 기다리지 않고 정해진 간격마다 대상에 접속해 값을 가져갑니다. 이 한 번의 가져가기를 <Term>scrape</Term>라고 합니다. 대상은 HTTP로 `/metrics` 같은 주소를 열어 두고, 요청이 오면 그 순간의 값들을 텍스트로 돌려줍니다.

```text
$ curl -s http://localhost:18183/metrics | grep ingest_
# HELP ingest_requests_total 받은 수신 요청 수
# TYPE ingest_requests_total counter
ingest_requests_total{route="/ingest",status="200"} 15234
ingest_requests_total{route="/ingest",status="500"} 41
# HELP ingest_inflight_requests 지금 처리 중인 요청 수
# TYPE ingest_inflight_requests gauge
ingest_inflight_requests 3
```

한 줄이 시계열 하나의 지금 값입니다. 중괄호 안의 `route="/ingest"`, `status="200"`이 <Term k="지표 label">label</Term>이고, 이름과 label 조합이 다르면 다른 시계열입니다. Prometheus는 가져온 값에 scrape한 시각을 붙여 자기 디스크에 쌓습니다. 30초 간격이면 시계열 하나에 하루 2,880개(86,400 ÷ 30)의 점이 생깁니다.

가져가는 방식(pull)에는 운영에서 쓸모 있는 성질이 두 가지 있습니다.

- **대상이 죽은 것을 바로 안다**: scrape가 실패하면 Prometheus가 그 대상의 `up` 지표를 0으로 적습니다. `up == 0`을 경보로 걸면 "값이 안 들어온다"와 "앱이 죽었다"를 구분할 수 있습니다.
- **앱은 Prometheus 주소를 몰라도 된다**: ingest-api는 `/metrics`만 열어 두면 됩니다. Prometheus를 옮기거나 두 대로 늘려도 앱 설정은 그대로입니다.

쿠버네티스에서 Prometheus가 대상을 어떻게 찾는지, 무엇을 긁어 가는지는 아래 그림과 같습니다.

<PrometheusPullArchitecture />

왼쪽의 대상은 두 종류입니다. 파란 상자는 우리 앱이고, 초록 상자는 클러스터 지표를 내놓으려고 따로 띄우는 <Term>exporter</Term>(다른 시스템의 상태를 Prometheus 형식으로 바꿔 내놓는 작은 프로그램)입니다. 대상 목록은 사람이 IP로 적지 않습니다. 파드 IP는 파드가 다시 뜰 때마다 바뀌므로, Prometheus가 API 서버에 물어 Service나 파드 목록을 받아 와 대상으로 삼습니다. 그 규칙을 YAML로 적는 객체가 위쪽의 ServiceMonitor이고 뒤의 kube-prometheus-stack 절에서 다룹니다.

scrape 간격은 Prometheus 설정의 기본값이 1분이고 kube-prometheus-stack(Prometheus Operator)은 30초를 씁니다. 간격을 15초로 줄이면 점이 두 배가 되어 디스크와 메모리도 그만큼 더 씁니다. 짧은 순간의 튐까지 볼 일이 아니면 30초로 충분합니다.

pull이 맞지 않는 경우도 있습니다. 밤마다 도는 CronJob `reindex`처럼 몇 초 만에 끝나는 작업은 다음 scrape 전에 사라질 수 있습니다. 이런 작업은 끝날 때 Pushgateway에 값을 밀어 넣고 Prometheus가 Pushgateway를 긁게 하거나, "마지막 성공 시각"만 남기는 식으로 씁니다.

## 지표 유형: counter, gauge, histogram, summary

`/metrics`의 `# TYPE` 줄이 그 지표의 유형입니다. 유형마다 의미가 달라 쓸 수 있는 계산도 다릅니다.

| 유형 | 값의 성질 | ingest-api 예 | 주로 쓰는 계산 |
| --- | --- | --- | --- |
| counter | 늘기만 함, 재시작하면 0 | 받은 요청 수, PARTIAL 건수 | `rate`, `increase` |
| gauge | 오르내림 | 처리 중인 요청 수, 큐 길이 | 그대로, `avg_over_time` |
| histogram | 구간별 개수 + 합 + 개수 | 처리 시간 | `histogram_quantile` |
| summary | 앱이 계산한 분위수 + 합 + 개수 | 처리 시간(앱 안에서 계산) | 그대로 읽기 |

<Term>counter</Term>는 지금까지 몇 번 일어났는지를 셉니다. 값 자체(15234)는 쓸모가 적고 "1초에 몇 번씩 늘었나"로 바꿔서 봅니다. 파드가 다시 뜨면 0부터 다시 세는데, 뒤에 볼 `rate`가 이렇게 줄어든 지점을 재시작으로 보고 알아서 이어 붙입니다.

<Term>gauge</Term>는 지금 값입니다. 처리 중인 요청 수, 남은 디스크처럼 오르내리는 값이 여기에 듭니다. 요청 수를 gauge로 만들면 안 됩니다. scrape 사이에 일어난 일이 사라지기 때문입니다.

<Term>histogram</Term>은 처리 시간 같은 값을 미리 정한 구간(bucket)에 나눠 셉니다. `le`(less than or equal)라는 label에 구간의 위 끝이 붙고 각 bucket은 "이 값 이하인 요청이 몇 개였나"를 누적으로 셉니다.

```text
ingest_request_duration_seconds_bucket{le="5"}    9512
ingest_request_duration_seconds_bucket{le="10"}  11870
ingest_request_duration_seconds_bucket{le="30"}  12460
ingest_request_duration_seconds_bucket{le="+Inf"} 12530
ingest_request_duration_seconds_sum   89210.4
ingest_request_duration_seconds_count 12530
```

10초 이하가 11,870건이면 그 안에 5초 이하 9,512건도 들어 있습니다. `_sum`은 처리 시간의 합, `_count`는 전체 개수라 `_sum ÷ _count`가 평균입니다. 여러 파드의 bucket을 더해 클러스터 전체의 p95를 구할 수 있어서 쿠버네티스에서는 histogram을 주로 씁니다.

<Term>summary</Term>는 p95 같은 분위수를 앱 안에서 계산해 내놓습니다. 정확하지만 파드 세 개의 p95를 더하거나 평균 내도 전체 p95가 되지 않습니다. 파드가 여러 개인 서비스라면 histogram을 고릅니다. 덧붙여 Python 클라이언트(prometheus_client)의 Summary는 분위수 없이 합과 개수만 내놓습니다.

## label과 카디널리티 폭발

label 덕분에 같은 지표를 경로별, 응답 코드별로 나눠 볼 수 있습니다. 대신 label 값의 조합 하나하나가 따로 저장되는 시계열입니다. 서로 다른 조합의 수를 <Term>카디널리티</Term>라고 합니다. Prometheus의 메모리와 디스크는 거의 이 수에 비례합니다.

ingest-api의 처리 시간 histogram에 label을 이렇게 달았다고 계산해 봅니다.

- `route` 3가지(`/ingest`, `/ingest/file`, `/health`)
- `status` 4가지(200, 400, 500, 503)
- `pod` 3가지(replicas 3, Prometheus가 자동으로 붙임)

조합은 3 × 4 × 3 = 36가지입니다. histogram 하나는 조합마다 bucket 시계열(구간 11개 + `+Inf` = 12개)과 `_sum`, `_count`를 만드니 36 × 14 = 504개입니다. 이 정도는 아무 문제 없습니다.

여기에 요청을 추적하겠다고 문서 식별자 `guid`를 label로 넣으면 계산이 바뀝니다. 하루에 문서 5만 건이 들어오면 `guid` 값이 5만 가지라 하루 5만 × 14 = 70만 개의 시계열이 새로 생깁니다. 한 번 쓰이고 버려지는 시계열이 쌓여 Prometheus의 메모리가 차고 질의가 느려집니다. 이것이 카디널리티 폭발입니다. 사용자 ID, 요청 ID, 원본 URL 전체, 오류 메시지 원문처럼 값이 끝없이 늘어나는 것은 label로 쓰지 않습니다. 요청 하나를 따라가는 일은 로그나 분산 추적이 맡습니다(→ [로그 수집](./logging.md), [OpenTelemetry와 분산 추적](./opentelemetry.md)).

카디널리티가 의심되면 Prometheus에 직접 물어봅니다.

```promql
# 시계열이 가장 많은 지표 10개
topk(10, count by (__name__) ({__name__=~".+"}))
```

Prometheus UI의 Status → TSDB Status 화면에서도 label별 값 개수를 볼 수 있습니다.

## PromQL 기초

<Term>PromQL</Term>은 쌓인 시계열을 고르고 계산하는 질의 언어입니다. Grafana 패널과 경보 규칙이 모두 PromQL로 적힙니다. ingest-api에 필요한 세 가지 질문으로 따라가 봅니다.

### rate: 초당 요청 수

```promql
rate(ingest_requests_total{route="/ingest"}[5m])
```

`[5m]`는 지금부터 5분 전까지의 점들을 가져오라는 뜻이고 `rate`는 그 구간에서 counter가 1초에 평균 얼마씩 늘었는지 계산합니다. 5분 전 값이 1,200이고 지금 값이 1,500이면 (1,500 − 1,200) ÷ 300초 = 초당 1건입니다. 중간에 파드가 재시작해 값이 1,350에서 0으로 떨어졌다가 150이 되었다면, `rate`는 떨어진 지점을 재시작으로 보고 1,350 + 150을 이어 붙여 계산합니다.

구간은 scrape 간격의 4배 이상으로 잡습니다. 30초 간격에 `[1m]`을 쓰면 구간 안에 점이 두 개뿐이라 하나만 빠져도 값이 비거나 크게 흔들립니다.

### sum by: 파드를 합치기

`rate`의 결과는 파드 3개와 status 4가지마다 따로 나옵니다. 서비스 전체를 보려면 label을 접어서 더합니다.

```promql
sum by (status) (rate(ingest_requests_total[5m]))
```

`by (status)`는 status label만 남기고 나머지(pod, route)는 더해서 없애라는 뜻입니다. 결과는 status마다 하나씩, 네 줄입니다. 반대로 `without (pod)`는 pod label만 없애고 나머지는 남깁니다.

PARTIAL 비율도 같은 방식으로 구합니다. ingest-api가 처리 결과를 `ingest_documents_total{result="success|partial|fail"}` counter로 센다면 이렇게 적습니다.

```promql
sum(rate(ingest_documents_total{result="partial"}[10m]))
  /
sum(rate(ingest_documents_total[10m]))
```

10분 동안 문서 600건 중 PARTIAL이 42건이면 결과는 0.07, 곧 7%입니다. 순서에 주의합니다. `rate`를 먼저 하고 `sum`을 나중에 합니다. counter를 먼저 더하고 `rate`를 하면 파드 하나가 재시작한 것이 합계에서는 값이 줄어든 것처럼 보여 `rate`가 엉뚱한 값을 냅니다.

### histogram_quantile: p95 처리 시간

<Term>p95</Term>는 요청을 빠른 순서로 줄 세웠을 때 95% 지점의 처리 시간입니다. 100건 중 95건은 이보다 빨리 끝났다는 뜻이라, 평균보다 사용자가 겪는 느림을 잘 드러냅니다.

```promql
histogram_quantile(0.95,
  sum by (le) (rate(ingest_request_duration_seconds_bucket[5m])))
```

`rate`로 최근 5분 동안 bucket별로 늘어난 양을 구하고 `sum by (le)`로 파드를 합친 다음, 그 bucket 분포에서 95% 지점을 찾습니다. `le`는 반드시 남겨야 합니다. `le`까지 더해 버리면 bucket 구분이 사라져 계산할 수 없습니다.

최근 5분 동안 요청이 200건이고 bucket이 아래와 같았다고 해 봅니다.

| bucket | 5초 이하 | 10초 이하 | 30초 이하 | 전체 |
| --- | --- | --- | --- | --- |
| 누적 개수 | 150 | 186 | 196 | 200 |

95% 지점은 200 × 0.95 = 190번째 요청입니다. 186번째까지는 10초 이하이고 196번째까지가 30초 이하이니, 190번째는 10초와 30초 사이 bucket에 있습니다. 이 bucket에는 10건(186~196)이 들어 있고 190번째는 그중 4번째라, Prometheus는 bucket 안에 고르게 퍼져 있다고 보고 10 + 20 × (4 ÷ 10) = 18초로 답합니다.

이 계산은 bucket 경계로 대충 짐작한 값입니다. 실제 190번째 요청이 11초였어도 18초로 나옵니다. 그래서 bucket 경계를 서비스의 기준에 맞춰 둡니다. "p95가 30초를 넘으면 경보"를 걸 거라면 30 근처에 경계가 있어야 합니다. ingest-api는 첨부 다운로드 때문에 1,200초(API_TIMEOUT)까지 걸릴 수 있으니 기본 bucket(최대 10초)을 쓰면 느린 요청이 모두 `+Inf`에 몰려 p95가 의미 없어집니다.

## ingest-api에 /metrics 열기

Python 앱은 `prometheus_client` 라이브러리로 지표를 만듭니다. 처리 시간 bucket은 ingest-api의 실제 범위(수 초에서 20분)에 맞춰 정합니다.

```python
# metrics.py
from prometheus_client import Counter, Histogram, Gauge

REQUESTS = Counter("ingest_requests_total", "받은 수신 요청 수", ["route", "status"])
DOCUMENTS = Counter("ingest_documents_total", "처리한 문서 수", ["result"])  # success | partial | fail
DURATION = Histogram(
    "ingest_request_duration_seconds", "수신 요청 처리 시간", ["route"],
    buckets=(0.5, 1, 2, 5, 10, 30, 60, 120, 300, 600, 1200),
)
INFLIGHT = Gauge("ingest_inflight_requests", "처리 중인 요청 수", multiprocess_mode="livesum")
```

```python
# 요청 처리 부분
import time
from metrics import REQUESTS, DOCUMENTS, DURATION, INFLIGHT

def handle_ingest(req):
    start = time.perf_counter()
    INFLIGHT.inc()
    status = "500"
    try:
        result = ingest(req)                     # 덤프 쓰고 agent-api 호출
        DOCUMENTS.labels(result=result.state).inc()   # "success" / "partial" / "fail"
        status = "200"
        return result
    finally:
        INFLIGHT.dec()
        REQUESTS.labels(route="/ingest", status=status).inc()
        DURATION.labels(route="/ingest").observe(time.perf_counter() - start)
```

label 값은 정해진 몇 가지만 들어가게 합니다. `result.state`가 오류 메시지 원문을 돌려주는 식이면 그 자체로 카디널리티 폭발이 됩니다.

ingest-api는 gunicorn으로 worker 프로세스 여러 개를 띄웁니다. prometheus_client는 기본으로 값을 프로세스 메모리에 들고 있어서 `/metrics` 요청을 받은 worker 하나의 값만 나가고 scrape할 때마다 다른 worker의 값이 보입니다. counter가 들쭉날쭉하면 대부분 이 때문입니다. 멀티프로세스 모드를 켜면 worker들이 값을 공유 디렉터리의 파일에 쓰고, `/metrics`가 그 파일들을 합쳐 내놓습니다.

```python
# /metrics 엔드포인트
from prometheus_client import CollectorRegistry, generate_latest, CONTENT_TYPE_LATEST, multiprocess

def metrics_view():
    registry = CollectorRegistry()
    multiprocess.MultiProcessCollector(registry)   # 모든 worker의 파일을 합친다
    return generate_latest(registry), 200, {"Content-Type": CONTENT_TYPE_LATEST}
```

```python
# gunicorn.conf.py
from prometheus_client import multiprocess

def child_exit(server, worker):
    multiprocess.mark_process_dead(worker.pid)   # 죽은 worker의 gauge 파일 정리
```

```yaml
# Deployment 쪽: 공유 디렉터리는 메모리 기반 emptyDir로, 기동할 때 비운다
          env:
            - {name: PROMETHEUS_MULTIPROC_DIR, value: /tmp/prom}
          volumeMounts:
            - {name: prom-multiproc, mountPath: /tmp/prom}
      volumes:
        - name: prom-multiproc
          emptyDir: {medium: Memory}
```

`PROMETHEUS_MULTIPROC_DIR`은 Python이 아니라 gunicorn을 띄우기 전에 정해져 있어야 worker들이 물려받습니다. emptyDir는 파드가 새로 뜰 때 비어 있으니 "기동 전에 비운다"는 조건도 맞습니다. 컨테이너만 재시작되는 경우에는 디렉터리가 남으므로 시작 스크립트에서 `rm -rf "$PROMETHEUS_MULTIPROC_DIR"/*`를 한 번 해 둡니다.

마지막으로 Service의 포트에 이름을 붙이고 Service 자체에 label을 답니다. 뒤의 ServiceMonitor가 이 둘을 씁니다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: ingest-api
  namespace: rag
  labels: {app: ingest-api}            # ServiceMonitor는 Service의 label로 고른다
spec:
  selector: {app: ingest-api}
  ports:
    - {name: http, port: 18083, targetPort: 18083}   # ServiceMonitor는 포트 이름으로 고른다
```

## kube-prometheus-stack

Prometheus, Alertmanager, Grafana, exporter를 하나씩 깔고 설정을 맞추는 일은 손이 많이 갑니다. 쿠버네티스에서는 보통 Helm 차트 kube-prometheus-stack으로 한 번에 깝니다(Helm은 → [Helm](./helm.md)). 2026년 12월 기준 차트는 96.2.x이고 Prometheus 3.x, Prometheus Operator 0.95.x를 띄웁니다.

```bash
helm install kps oci://ghcr.io/prometheus-community/charts/kube-prometheus-stack \
  --namespace monitoring --create-namespace --version 96.2.2
```

릴리스 이름을 `kps`로 주면 `monitoring` namespace에 이런 것들이 생깁니다.

- <Term>Prometheus Operator</Term>: 아래 CRD를 지켜보며 Prometheus와 Alertmanager의 설정을 만들어 넣는 컨트롤러입니다(Operator와 CRD는 → [API 버전과 CRD](../workloads/api-and-crd.md)).
- **Prometheus, Alertmanager**: Operator가 StatefulSet으로 띄웁니다. 차트 기본 보관 기간은 10일입니다.
- **Grafana**: 클러스터, 노드, 파드 대시보드가 미리 들어 있습니다.
- <Term>kube-state-metrics</Term>: API 서버를 지켜보며 객체의 상태를 지표로 바꿉니다. `kube_deployment_status_replicas_available`(사용 가능한 파드 수), `kube_pod_container_status_restarts_total`(재시작 횟수) 같은 것입니다.
- <Term>node-exporter</Term>: 노드마다 하나씩 뜨는 DaemonSet으로 노드의 CPU, 메모리, 디스크, 네트워크 지표를 내놓습니다(DaemonSet은 → [DaemonSet과 StatefulSet](../workloads/daemonset-statefulset.md)).
- 컨테이너별 CPU·메모리는 따로 깔지 않고 kubelet에 들어 있는 cAdvisor에서 긁습니다.

Operator가 지켜보는 CRD는 여럿입니다. 우리가 주로 쓰는 것은 세 가지입니다.

| CRD | 하는 일 |
| --- | --- |
| <Term>ServiceMonitor</Term> | label로 고른 Service 뒤의 파드들을 scrape 대상으로 등록 |
| PodMonitor | Service 없이 label로 고른 파드를 바로 등록 |
| PrometheusRule | 경보 규칙과 recording rule(미리 계산해 두는 질의)을 등록 |

ingest-api용 ServiceMonitor는 이렇게 씁니다.

```yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: ingest-api
  namespace: rag
  labels: {release: kps}               # 차트가 만든 Prometheus는 이 label이 붙은 것만 고른다
spec:
  selector: {matchLabels: {app: ingest-api}}   # Service의 label
  endpoints:
    - port: http                       # Service 포트의 이름
      path: /metrics
      interval: 30s
```

apply하고 1~2분 뒤 Prometheus UI의 Status → Targets에 `serviceMonitor/rag/ingest-api/0`이 보이고 상태가 UP이면 됩니다. UI는 port-forward로 엽니다.

```bash
kubectl -n monitoring port-forward svc/kps-kube-prometheus-stack-prometheus 9090:9090
# 브라우저에서 http://localhost:9090/targets
```

Service 이름은 릴리스 이름에 따라 달라지니 `kubectl -n monitoring get svc`로 확인합니다. Targets에 아예 나타나지 않으면 대부분 아래 셋 중 하나입니다.

1. **`release: kps` label이 없다**: 차트 기본값(`serviceMonitorSelectorNilUsesHelmValues: true`)에서는 Prometheus가 자기 릴리스 label이 붙은 ServiceMonitor만 고릅니다. 모든 ServiceMonitor를 고르게 하려면 차트 값에서 이 항목을 `false`로 둡니다. PrometheusRule도 같은 규칙입니다.
2. **Service에 label이 없다**: `selector.matchLabels`는 파드가 아니라 Service의 label을 봅니다. 예제의 원래 Service처럼 `metadata.labels`가 비어 있으면 고를 것이 없습니다.
3. **포트 이름이 없다**: `endpoints[].port`는 Service 포트의 이름입니다. 이름 없는 포트는 고를 수 없습니다.

Targets에 나타났는데 DOWN이면 Prometheus 파드에서 그 주소로 연결이 안 되는 것입니다. NetworkPolicy가 `monitoring` namespace에서 오는 연결을 막는지 확인합니다(→ [NetworkPolicy](../cluster/network-policy.md)).

## Alertmanager: 경보 규칙과 라우팅

경보는 두 곳에 나눠 적습니다. "언제 경보인가"는 Prometheus가 계산하는 규칙(PrometheusRule)에, "누구에게 어떻게 보내나"는 <Term>Alertmanager</Term> 설정에 둡니다.

```yaml
apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata:
  name: ingest-api
  namespace: rag
  labels: {release: kps}
spec:
  groups:
    - name: ingest-api
      rules:
        - alert: IngestPartialRatioHigh
          expr: |
            sum(rate(ingest_documents_total{result="partial"}[10m]))
              / sum(rate(ingest_documents_total[10m])) > 0.05
          for: 15m
          labels: {severity: warning, team: rag}
          annotations:
            summary: "ingest-api PARTIAL 비율 {{ $value | humanizePercentage }}"
        - alert: IngestSlow
          expr: |
            histogram_quantile(0.95,
              sum by (le) (rate(ingest_request_duration_seconds_bucket[10m]))) > 300
          for: 10m
          labels: {severity: critical, team: rag}
        - alert: IngestDown
          expr: absent(up{job="ingest-api"} == 1)
          for: 5m
          labels: {severity: critical, team: rag}
```

`for: 15m`는 조건이 15분 동안 계속 참일 때만 경보를 내라는 뜻입니다. 그 전에는 pending 상태로 기다립니다. 문서 몇 건이 잠깐 PARTIAL로 끝났다고 새벽에 호출이 오지 않게 하는 장치입니다. `IngestDown`의 `absent(...)`는 ingest-api 파드가 하나도 없어 `up` 시계열 자체가 사라졌을 때도 걸리게 하는 관용구입니다. `job` label은 ServiceMonitor가 붙이며 기본값은 Service 이름입니다.

Alertmanager는 받은 경보를 label로 묶고 받을 곳을 고릅니다. kube-prometheus-stack에서는 차트 값의 `alertmanager.config`에 적습니다.

```yaml
alertmanager:
  config:
    route:
      receiver: default
      group_by: [alertname, namespace]
      group_wait: 30s          # 첫 경보 뒤 30초 기다렸다가 같은 묶음을 함께 보낸다
      group_interval: 5m       # 묶음에 새 경보가 붙으면 5분 뒤 다시 보낸다
      repeat_interval: 4h      # 해결되지 않은 경보는 4시간마다 다시 알린다
      routes:
        - matchers: ['team="rag"', 'severity="critical"']
          receiver: rag-oncall
        - matchers: ['team="rag"']
          receiver: rag-chat
    receivers:
      - name: default
      - name: rag-chat
        webhook_configs: [{url: "http://chat-relay.monitoring:8080/rag"}]
      - name: rag-oncall
        webhook_configs: [{url: "http://oncall-relay.monitoring:8080/rag"}]
    inhibit_rules:
      - source_matchers: ['alertname="IngestDown"']
        target_matchers: ['alertname=~"IngestSlow|IngestPartialRatioHigh"']
        equal: [namespace]
```

`routes`는 위에서부터 차례로 맞춰 보고 처음 맞는 곳으로 보냅니다. `team="rag"`이고 `severity="critical"`이면 호출 담당자에게, 나머지 rag 경보는 메신저 채널로 갑니다. `inhibit_rules`는 ingest-api가 아예 죽었을 때 "느리다", "PARTIAL이 많다" 경보까지 쏟아지지 않게 누릅니다. 값은 2026년 12월 기준 Alertmanager 0.35의 기본값(30초, 5분, 4시간)과 같게 적었습니다. 메신저 주소와 토큰은 values 파일에 그대로 적지 말고 Secret으로 넘깁니다(→ [비밀값 관리](./secrets-management.md)).

## Grafana 대시보드

Grafana는 데이터를 저장하지 않습니다. 패널마다 PromQL을 적어 두면 화면을 열 때마다 Prometheus에 물어 그립니다. ingest-api 대시보드에는 보통 네 패널을 둡니다.

| 패널 | PromQL |
| --- | --- |
| 초당 요청 수(응답 코드별) | `sum by (status) (rate(ingest_requests_total[5m]))` |
| p95 처리 시간 | `histogram_quantile(0.95, sum by (le) (rate(ingest_request_duration_seconds_bucket[5m])))` |
| PARTIAL 비율 | `sum(rate(ingest_documents_total{result="partial"}[10m])) / sum(rate(ingest_documents_total[10m]))` |
| 파드 재시작 | `sum by (pod) (increase(kube_pod_container_status_restarts_total{namespace="rag"}[1h]))` |

마지막 패널은 우리 앱이 아니라 kube-state-metrics의 값이라, 앱 코드를 고치지 않아도 바로 쓸 수 있습니다.

Grafana 화면은 port-forward로 엽니다. 관리자 비밀번호는 차트가 만든 Secret에 있습니다.

```bash
kubectl -n monitoring port-forward svc/kps-grafana 3000:80
kubectl -n monitoring get secret kps-grafana -o jsonpath='{.data.admin-password}' | base64 -d
```

화면에서 만든 대시보드는 Grafana의 내부 DB에만 남아 Grafana를 다시 깔면 사라질 수 있습니다. 완성한 대시보드는 JSON으로 내보내 ConfigMap에 넣고 `grafana_dashboard: "1"` label을 붙여 Git에 둡니다. 차트에 들어 있는 sidecar 컨테이너가 이 label이 붙은 ConfigMap을 찾아 자동으로 불러옵니다.

## 장기 보관과 규모

Prometheus 한 대는 자기 디스크에만 저장합니다. 복제하거나 여러 대로 나눠 저장하는 기능이 없어서 공식 문서도 "단일 노드 DB처럼 다루라"고 적고 있습니다. 필요한 디스크는 대략 이렇게 셉니다.

```text
필요한 디스크 ≈ 보관 초 × 초당 수집 점 수 × 점 하나의 크기(1~2바이트)
```

클러스터 전체에 활성 시계열이 20만 개이고 30초마다 긁으면, 초당 20만 ÷ 30 ≈ 6,667개의 점이 들어옵니다. 점 하나를 2바이트로 잡고 10일(864,000초)을 보관하면 6,667 × 2 × 864,000 ≈ 11.5GB입니다. 30일로 늘리면 약 35GB입니다. 점 수가 시계열 수에 비례하므로, 디스크를 줄이려면 간격을 늘리기보다 쓰지 않는 시계열을 줄이는 편이 효과가 큽니다.

몇 달, 몇 년치를 보관하거나 여러 클러스터를 한곳에서 보려면 Prometheus 뒤에 장기 저장소를 둡니다.

- **Thanos**: Prometheus 옆에 sidecar를 붙여 2시간마다 완성된 블록을 S3 같은 오브젝트 저장소로 올리고, 여러 Prometheus를 한 번에 질의합니다.
- **Grafana Mimir**: Prometheus가 remote write로 보낸 값을 받아 오브젝트 저장소에 저장하는 여러 테넌트용 클러스터입니다.
- **VictoriaMetrics**: remote write를 받는 별도 시계열 DB로, 단일 바이너리로도 돌릴 수 있고 디스크를 적게 쓰는 것을 내세웁니다.

팀 하나, 클러스터 하나에 보관 2주 정도라면 Prometheus 단독으로 충분합니다. 장기 저장소는 보관 기간이나 클러스터 수가 늘어날 때 붙입니다.

## 시험에서는

CKA의 Troubleshooting 영역에 "클러스터와 앱의 자원 사용량 확인"이, CKAD에 "기본 CLI 도구로 앱 감시"가 있습니다(2026년 12월 기준 v1.37 커리큘럼). 시험장에서 쓰는 것은 Prometheus가 아니라 metrics-server와 `kubectl top`입니다.

```bash
kubectl top node
kubectl -n rag top pod --sort-by=memory
kubectl -n rag top pod --containers          # 컨테이너별로 나눠 보기
kubectl -n rag top pod -l app=ingest-api
```

`kubectl top`이 `error: Metrics API not available`로 끝나면 metrics-server가 없거나 아직 준비되지 않은 것입니다. "메모리를 가장 많이 쓰는 파드 이름을 파일에 적어라" 같은 문제에서는 `--sort-by`를 쓰고, namespace를 빠뜨리지 않게 `-A`나 `-n`을 꼭 붙입니다. requests·limits와의 관계는 [리소스 요청과 제한](../workloads/resources.md)에서 다룹니다.

## 흔한 실수

- **counter에 rate 없이 그래프를 그린다**: 계속 오르기만 하는 선이 나오고, 재시작할 때마다 0으로 꺾입니다.
- **sum 다음에 rate를 한다**: 파드 하나의 재시작이 전체 counter의 감소로 보여 값이 튑니다. `rate` 먼저, `sum` 나중입니다.
- **histogram_quantile에서 le를 지운다**: `sum(rate(..._bucket[5m]))`처럼 le까지 더하면 결과가 나오지 않습니다. `sum by (le)`입니다.
- **gunicorn worker 수만큼 값이 다르다**: 멀티프로세스 모드를 켜지 않은 것입니다.
- **ServiceMonitor를 만들었는데 대상이 안 보인다**: `release` label, Service의 label, 포트 이름 순서로 확인합니다.
- **label에 guid나 URL 전체를 넣는다**: 카디널리티 폭발입니다. 값의 종류가 수십 개를 넘을 label은 다시 생각합니다.

## 정리

1. Prometheus는 대상의 `/metrics`를 주기적으로 가져가(pull, scrape) 시계열로 쌓는다
   - 쿠버네티스에서는 API 서버로 대상을 찾고, scrape가 실패하면 `up`이 0이 된다
2. 지표 유형은 넷
   - counter는 `rate`로, gauge는 그대로, histogram은 `histogram_quantile`로 본다
   - 파드가 여러 개면 summary 대신 histogram
3. label 조합 하나가 시계열 하나
   - 3 × 4 × 3 조합의 histogram은 bucket까지 504개. guid처럼 끝없이 늘어나는 값은 label로 쓰지 않는다
4. PromQL은 `rate` → `sum by` → `histogram_quantile` 순서로 쌓는다
   - p95는 bucket 경계 안에서 고르게 퍼져 있다고 보고 짐작한 값
5. kube-prometheus-stack은 Operator, Prometheus, Alertmanager, Grafana, kube-state-metrics, node-exporter를 한 번에 깐다
   - 앱 등록은 ServiceMonitor. `release` label, Service label, 포트 이름이 맞아야 한다
6. 경보는 PrometheusRule(언제)과 Alertmanager(누구에게)로 나눠 적고, `for`로 잠깐의 튐을 거른다
7. Prometheus 한 대는 로컬 디스크 단일 노드. 오래 보관하거나 여러 클러스터를 모으면 Thanos, Mimir, VictoriaMetrics

## 퀴즈

<Quiz items={[
  {ask: '처리 시간 histogram에 label route 2가지, status 5가지가 있고 replicas가 4입니다. bucket은 le 경계 9개와 +Inf입니다. 이 histogram 하나가 만드는 시계열은 몇 개입니까?', opts: ['40개', '400개', '480개'], ans: 2, why: '조합은 2 × 5 × 4(pod) = 40가지입니다. 조합마다 bucket 시계열 10개(경계 9개 + +Inf)와 _sum, _count 두 개가 생기니 40 × 12 = 480개입니다.'},
  {ask: '최근 5분 동안 요청 100건의 누적 bucket이 le=2: 60, le=5: 90, le=10: 98, +Inf: 100입니다. histogram_quantile(0.95, ...)는 얼마로 답합니까?', opts: ['5초', '약 8.1초', '10초'], ans: 1, why: '95번째 요청을 찾습니다. 90번째까지가 5초 이하, 98번째까지가 10초 이하라 5~10초 bucket(8건)에 있고, 그 안에서 5번째입니다. 5 + 5 × (5 ÷ 8) = 8.125초입니다.'},
  {ask: 'kube-prometheus-stack을 릴리스 이름 kps로 깔고 rag namespace에 ServiceMonitor를 apply했는데 Prometheus Targets에 나타나지 않습니다. Service는 label app=ingest-api와 이름 http인 포트를 갖고 있습니다. 가장 먼저 의심할 것은?', opts: ['ServiceMonitor에 release: kps label이 없다', 'ingest-api의 readinessProbe가 실패한다', 'scrape 간격이 30초라 아직 안 긁혔다'], ans: 0, why: '차트 기본값에서는 Prometheus가 자기 릴리스 label(release: kps)이 붙은 ServiceMonitor만 고릅니다. readiness가 실패하거나 아직 안 긁었다면 대상은 보이되 상태가 다르게 나옵니다. 아예 안 보이면 선택 조건부터 봅니다.'},
]} />

## 영상으로 보기

- [[📔Brown Bag 세션 #29] Prometheus란?](https://www.youtube.com/watch?v=s_0NQRoG5lE): Red Hat Korea, 약 22분

<details>
<summary>더 깊이: native histogram, recording rule, 버전 현황, 참고한 공식 문서</summary>

**native histogram**: 위의 histogram은 bucket 경계를 미리 정해야 하고 경계마다 시계열이 하나씩 생깁니다. native histogram은 경계를 자동으로 촘촘하게 잡고 bucket 전체를 시계열 하나에 담습니다. Prometheus 3.8부터 안정 기능이 되었고, 3.9부터는 scrape 설정에 `scrape_native_histograms: true`를 직접 적어야 받아들입니다(4.0에서 기본값을 true로 바꿀 예정). 앱 쪽 클라이언트 라이브러리도 native histogram을 내놓아야 하므로, Python 앱이라면 쓰는 prometheus_client 버전의 지원 여부를 확인하고 씁니다.

**recording rule**: 대시보드 열 개가 같은 `histogram_quantile` 질의를 열 번 계산하면 Prometheus가 무거워집니다. PrometheusRule의 `record:`로 결과를 새 시계열로 미리 계산해 두고 대시보드는 그 이름을 읽게 합니다. 이름은 `level:metric:operations` 꼴(예: `job:ingest_request_duration_seconds:p95_5m`)로 짓는 관례가 있습니다.

```yaml
- record: job:ingest_request_duration_seconds:p95_5m
  expr: histogram_quantile(0.95, sum by (job, le) (rate(ingest_request_duration_seconds_bucket[5m])))
```

**increase와 rate**: `increase(x[1h])`는 1시간 동안 늘어난 양으로, `rate(x[1h]) × 3600`과 같습니다. 구간 양 끝의 점이 구간 경계와 딱 맞지 않아 끝을 늘려 짐작하므로, 정수로 세는 counter라도 결과가 4.03처럼 소수로 나올 수 있습니다.

**exemplar**: histogram의 bucket 값 옆에 그 구간에 든 요청 하나의 trace ID를 붙여 두는 기능입니다. Grafana에서 p95 그래프의 점을 누르면 그 요청의 trace로 넘어갈 수 있습니다. Prometheus 3.x에서도 `--enable-feature=exemplar-storage`로 켭니다. → [OpenTelemetry와 분산 추적](./opentelemetry.md)

**OTLP 받기**: Prometheus 3.x는 `--web.enable-otlp-receiver`를 켜면 OpenTelemetry SDK가 보낸 지표를 직접 받을 수 있습니다. scrape 대신 밀어 넣는 방식이라, 이미 OpenTelemetry로 계측한 앱이라면 /metrics를 따로 열지 않아도 됩니다.

**버전 현황(2026년 12월 기준, GitHub 릴리스로 확인)**: Prometheus 최신 3.17.0(2026-12-11), 장기 지원(LTS) 3.13(2027-07-31까지 지원). 새 마이너 버전이 6주마다 나옵니다. Alertmanager 0.35.1, Prometheus Operator 0.96.0, kube-prometheus-stack 차트 96.2.2(Operator 0.95.2를 띄움), kube-state-metrics 2.21.0, node-exporter 1.13.1, Grafana 13.4, prometheus_client(Python) 0.27.0, Thanos 0.42.5, Mimir 3.2.7, VictoriaMetrics 1.158.0.

참고한 공식 문서 (2026년 12월 확인)

- Prometheus 지표 유형: https://prometheus.io/docs/concepts/metric_types/
- Prometheus 저장소(보관 기본 15일, 점당 1~2바이트, 용량 공식, 단일 노드): https://prometheus.io/docs/prometheus/latest/storage/
- PromQL 함수(rate, histogram_quantile): https://prometheus.io/docs/prometheus/latest/querying/functions/
- 릴리스 주기와 LTS: https://prometheus.io/docs/introduction/release-cycle/
- native histogram 명세: https://prometheus.io/docs/specs/native_histograms/
- 기능 플래그(exemplar-storage): https://prometheus.io/docs/prometheus/latest/feature_flags/
- Alertmanager 설정(route, inhibit_rules): https://prometheus.io/docs/alerting/latest/configuration/
- prometheus_client 멀티프로세스 모드: https://prometheus.github.io/client_python/multiprocess/
- kube-prometheus-stack 차트와 values: https://github.com/prometheus-community/helm-charts/tree/main/charts/kube-prometheus-stack
- Prometheus Operator API(ServiceMonitor, PodMonitor, PrometheusRule): https://prometheus-operator.dev/docs/api-reference/api/
- CKA·CKAD 커리큘럼 v1.37: https://github.com/cncf/curriculum
- 자원 사용량 확인(metrics-server, kubectl top): https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/

</details>
