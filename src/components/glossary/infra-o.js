// infra 분야 문서가 가르치는 용어(묶음 o). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // 지표: Prometheus와 Grafana
  'Prometheus': 'Prometheus(프로메테우스): 대상의 /metrics를 정해진 간격마다 가져와 시각과 함께 쌓고, 쌓인 값으로 경보 규칙을 계산하는 오픈소스 모니터링 시스템입니다. ingest-api의 초당 요청 수와 처리 시간을 30초마다 모읍니다.',
  'Grafana': 'Grafana(그라파나): Prometheus, Loki, Tempo 같은 저장소에 질의해 결과를 그래프와 대시보드로 그리는 화면 도구입니다. 데이터를 직접 저장하지 않고 화면을 열 때마다 저장소에 다시 묻습니다.',
  '시계열': '시계열(time series): 이름과 label 조합 하나에 (시각, 값) 쌍이 시간 순서로 이어 붙은 데이터입니다. ingest_requests_total{status="200"}이 시계열 하나이고, 30초마다 점이 하나씩 늘어납니다.',
  'scrape': 'scrape(스크레이프): Prometheus가 대상의 /metrics에 HTTP 요청을 보내 그 순간의 값들을 읽어 가는 일입니다. 대상이 보내 주는 것이 아니라 Prometheus가 가져가는 pull 방식입니다. 실패하면 그 대상의 up이 0이 됩니다.',
  '지표 label': 'label(지표의 레이블): 지표 이름 뒤 중괄호에 붙는 키·값입니다. route="/ingest", status="500"처럼 같은 지표를 나눠 보게 해 주고, 값 조합 하나하나가 따로 저장되는 시계열이 됩니다.',
  'exporter': 'exporter(익스포터): 직접 /metrics를 내놓지 못하는 대상(노드, 데이터베이스, 쿠버네티스 객체)의 상태를 읽어 Prometheus 형식으로 바꿔 내놓는 작은 프로그램입니다. node-exporter, kube-state-metrics가 대표적입니다.',
  'counter': 'counter(카운터): 늘기만 하는 지표 유형입니다. 받은 요청 수처럼 지금까지 몇 번 일어났는지를 세고, 프로세스가 재시작하면 0부터 다시 셉니다. 값 자체보다 rate로 초당 증가량을 봅니다.',
  'gauge': 'gauge(게이지): 오르내리는 지금 값을 나타내는 지표 유형입니다. 처리 중인 요청 수, 남은 디스크 용량이 여기에 듭니다. 요청 수처럼 누적되는 것을 gauge로 만들면 scrape 사이의 일이 사라집니다.',
  'histogram': 'histogram(히스토그램, 지표 유형): 처리 시간 같은 값을 미리 정한 구간(bucket)마다 "이 값 이하가 몇 개"로 누적해 세는 지표 유형입니다. 여러 파드의 bucket을 더할 수 있어 histogram_quantile로 전체 p95를 구합니다.',
  'summary': 'summary(서머리, 지표 유형): p95 같은 분위수를 앱 안에서 계산해 내놓는 지표 유형입니다. 파드 여러 개의 분위수는 더하거나 평균 내도 전체 분위수가 되지 않아, 파드가 여럿인 서비스에는 histogram을 씁니다.',
  '카디널리티': '카디널리티(cardinality): 지표 하나가 만드는 label 값 조합의 수, 곧 시계열 수입니다. route 3가지 × status 4가지 × 파드 3개면 36입니다. guid처럼 끝없는 값을 label에 넣으면 이 수가 폭발해 Prometheus 메모리가 찹니다.',
  'PromQL': 'PromQL(프롬큐엘): Prometheus에 쌓인 시계열을 고르고 계산하는 질의 언어입니다. sum by (status) (rate(ingest_requests_total[5m]))처럼 고르기, 변화율, 합치기를 겹쳐 씁니다. Grafana 패널과 경보 규칙이 모두 PromQL입니다.',
  'p95': 'p95(95번째 백분위수): 값을 작은 순서로 줄 세웠을 때 95% 지점의 값입니다. p95 처리 시간이 18초면 요청 100건 중 95건은 18초 안에 끝났다는 뜻입니다. 평균보다 느린 요청을 잘 드러냅니다.',
  'Prometheus Operator': 'Prometheus Operator(프로메테우스 오퍼레이터): ServiceMonitor, PrometheusRule 같은 CRD를 지켜보다가 Prometheus와 Alertmanager의 설정을 만들어 넣는 컨트롤러입니다. 우리는 YAML로 대상과 규칙만 apply합니다.',
  'kube-state-metrics': 'kube-state-metrics(큐브 스테이트 메트릭스): API 서버를 지켜보며 Deployment의 사용 가능 파드 수, 파드 재시작 횟수 같은 쿠버네티스 객체의 상태를 지표로 바꿔 내놓는 exporter입니다. CPU·메모리 사용량은 내놓지 않습니다.',
  'node-exporter': 'node-exporter(노드 익스포터): 노드마다 하나씩 DaemonSet으로 떠서 그 서버의 CPU, 메모리, 디스크, 네트워크 지표를 내놓는 exporter입니다. node_filesystem_avail_bytes로 디스크가 언제 찰지 봅니다.',
  'ServiceMonitor': 'ServiceMonitor(서비스모니터): "이 label이 붙은 Service의 이 이름의 포트에서 /metrics를 30초마다 긁어라"를 적는 Prometheus Operator의 CRD입니다. Service 뒤의 파드들이 scrape 대상이 됩니다.',
  'Alertmanager': 'Alertmanager(얼럿매니저): Prometheus가 보낸 경보를 label로 묶고, 반복을 줄이고, team·severity 같은 label에 따라 메신저나 호출 시스템으로 보내는 구성 요소입니다. 언제 경보인지는 Prometheus 규칙이, 누구에게 보낼지는 Alertmanager가 정합니다.',

  // 로그
  '로그 회전': '로그 회전(log rotation): 로그 파일이 일정 크기를 넘으면 떼어 놓고 새 파일에 이어 쓰며, 오래된 파일은 지우는 일입니다. kubelet은 기본으로 10Mi마다 회전하고 컨테이너당 5개까지 남깁니다.',
  '노드 에이전트': '노드 에이전트(node agent): 노드마다 하나씩 DaemonSet으로 떠서 그 노드의 /var/log/pods 파일을 읽어 로그 저장소로 보내는 수집기입니다. 앱은 stdout에 쓰기만 하면 되고, 앱 파드가 늘어도 수집기 수는 노드 수 그대로입니다.',
  'Fluent Bit': 'Fluent Bit(플루언트 비트): C로 만든 가벼운 로그 수집기입니다. 파일을 읽어(tail) 쿠버네티스 정보를 붙이고(kubernetes 필터) Loki, Elasticsearch 등으로 보냅니다. 노드 에이전트로 많이 씁니다.',
  'Grafana Alloy': 'Grafana Alloy(그라파나 얼로이): Grafana가 만든 OpenTelemetry Collector 배포판으로 로그, 지표, 추적을 함께 모읍니다. 지원이 끝난 Promtail의 후속으로, Loki에 로그를 보내는 기본 수집기입니다.',
  'Loki': 'Loki(로키): Grafana가 만든 로그 저장소입니다. namespace, app 같은 label 조합만 색인하고 본문은 압축해 오브젝트 저장소에 둡니다. 저장이 싸고, label로 범위를 좁힌 뒤 본문을 훑어 찾습니다.',
  '구조화 로그': '구조화 로그(structured logging): 로그 한 줄을 사람이 읽는 문장 대신 JSON 같은 키·값 묶음으로 쓰는 방식입니다. {"level":"ERROR","guid":"a1b2","msg":"attachment timeout"}처럼 쓰면 guid 필드로 바로 거를 수 있습니다.',

  // 분산 추적과 OpenTelemetry
  '분산 추적': '분산 추적(distributed tracing): 요청 하나가 여러 서비스를 거치는 동안 단계마다 걸린 시간을 같은 trace ID로 묶어 한 장의 기록으로 잇는 방법입니다. 41초 걸린 요청에서 30초가 첨부 하나의 timeout이었다는 것을 찾아 줍니다.',
  'context propagation': 'context propagation(컨텍스트 전파): 서비스가 다른 서비스를 부를 때 지금의 trace ID와 span ID를 요청에 실어 넘기는 일입니다. 받는 쪽이 같은 trace에 자식 span을 붙일 수 있게 합니다. HTTP에서는 traceparent 헤더로 넘깁니다.',
  'traceparent': 'traceparent(트레이스페어런트): W3C Trace Context가 정한 HTTP 헤더로, 00-trace ID(32자리)-부모 span ID(16자리)-flags 꼴입니다. flags 01은 이 trace를 기록하기로 했다는 표시입니다.',
  '자동 계측': '자동 계측(auto-instrumentation, zero-code): 앱 코드를 고치지 않고 Flask, requests 같은 라이브러리에 span을 만드는 코드를 끼워 넣는 방식입니다. Python은 opentelemetry-instrument 명령으로 앱을 띄우면 됩니다.',
  'OpenTelemetry Collector': 'OpenTelemetry Collector(오픈텔레메트리 컬렉터): 앱이 보낸 추적·지표·로그를 받아(receiver) 가공하고(processor) 저장소로 보내는(exporter) 별도 프로세스입니다. 저장소를 바꿔도 앱 설정은 그대로 둘 수 있습니다.',
  'OTLP': 'OTLP(OpenTelemetry Protocol): OpenTelemetry가 추적·지표·로그를 주고받는 규약입니다. gRPC는 4317, HTTP는 4318 포트를 씁니다. Jaeger, Tempo, Prometheus 같은 저장소도 OTLP를 직접 받습니다.',
  'Jaeger': 'Jaeger(예거): 분산 추적 저장소이자 화면 도구인 CNCF 졸업 프로젝트입니다. v2는 OpenTelemetry Collector를 바탕으로 다시 만들어 OTLP를 바로 받고, v1은 2025년 말로 지원이 끝났습니다.',
  'Tempo': 'Tempo(템포): Grafana가 만든 trace 저장소입니다. trace를 S3 같은 오브젝트 저장소에 두어 저장 비용이 낮고, trace ID나 TraceQL 조건으로 찾습니다. 화면은 Grafana를 씁니다.',
  'head 샘플링': 'head 샘플링(head-based sampling): trace가 시작될 때 남길지를 정하는 샘플링입니다. 비율 10%면 시작하는 trace의 10%만 기록합니다. 싸고 단순하지만 그 요청이 실패할지 모르는 채 고르므로 오류 trace도 10%만 남습니다.',
  'tail 샘플링': 'tail 샘플링(tail-based sampling): trace가 끝난 뒤 전체 span을 보고 남길지를 정하는 샘플링입니다. 오류와 느린 요청은 모두 남기고 나머지만 일부 고를 수 있지만, Collector가 trace를 모아 기다리는 메모리가 듭니다.',
};
