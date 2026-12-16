---
title: 로그 수집 (logging)
sidebar_position: 7
sidebar_custom_props:
  short: 로그 수집
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import LoggingNodeFiles from '@site/src/components/viz/infra/eco/LoggingNodeFiles';
import LoggingIndexCompare from '@site/src/components/viz/infra/eco/LoggingIndexCompare';
import Term from '@site/src/components/Term';

로그 수집은 모든 노드에 흩어진 컨테이너 로그를 한곳에 모아, 파드가 사라진 뒤에도 찾아볼 수 있게 하는 일입니다. 쿠버네티스는 컨테이너가 stdout에 쓴 줄을 노드 디스크에 잠깐 남겨 줄 뿐 오래 보관하거나 검색하는 기능은 없습니다. 예제 시스템에서는 노드마다 하나씩 뜨는 수집기 `log-agent`가 `ingest-api`와 `agent-api`의 로그를 읽어 저장소로 보내고, 우리는 문서 식별자 `guid` 하나로 두 앱의 줄을 함께 찾습니다.

이런 상황에서 쓰입니다.

- **지난 일 추적**: "어제 14시에 보낸 문서가 PARTIAL로 끝났다"는 문의에 guid로 그때의 줄을 찾습니다. 그 사이 파드가 바뀌었어도 찾을 수 있어야 합니다.
- **여러 파드 한꺼번에 보기**: replicas가 3이면 요청이 어느 파드로 갔는지 모릅니다. 세 파드의 로그를 한 화면에서 검색합니다.
- **두 앱을 이어 보기**: ingest-api가 남긴 줄과 agent-api가 남긴 줄을 같은 guid로 묶어 순서대로 봅니다.
- **오류 집계**: 지난 하루 동안 `ERROR` 줄이 어느 앱에서 몇 번 나왔는지 셉니다.

CKA의 "컨테이너 출력 스트림 관리와 확인", CKAD의 "컨테이너 로그 활용"이 이 주제의 시험 범위입니다(2026년 12월 기준 v1.37 커리큘럼). 시험에서는 `kubectl logs`와 사이드카 패턴까지 나오고 Fluent Bit나 Loki 같은 수집·저장 도구는 나오지 않습니다. 이 페이지 앞부분은 시험 관점으로, 뒷부분은 실무 관점으로 읽으면 됩니다.

## 문제점

EAI 담당자가 어제 14시에 보낸 문서 하나가 PARTIAL로 끝났다며 guid를 알려 왔습니다. 그런데 오늘 아침 ingest-api를 새 이미지로 배포했습니다. `kubectl -n rag logs deploy/ingest-api`를 쳐 보면 오늘 아침 이후의 줄만 나옵니다. 어제의 로그가 어디에 있었고 왜 사라졌는지는 아래 그림과 같습니다.

<LoggingNodeFiles />

컨테이너가 stdout에 쓴 줄은 <Term>컨테이너 런타임</Term>이 노드의 `/var/log/pods/` 아래 파일에 적습니다. 그 파일은 그 노드의 디스크에만 있습니다. 배포로 옛 파드가 지워지면 kubelet이 그 파드의 로그 디렉터리를 지웁니다. 노드에서 쫓겨난(evict) 파드도 로그와 함께 사라지고 노드가 죽으면 디스크째 닿을 수 없습니다.

파드가 살아 있어도 오래된 줄은 남지 않습니다. kubelet은 로그 파일이 10Mi를 넘으면 떼어 놓고 새 파일을 여는데, 이 <Term>로그 회전</Term>으로 컨테이너마다 파일을 5개까지만 남깁니다. 10Mi × 5 = 50Mi입니다. ingest-api가 첨부 처리 과정을 자세히 남겨 분당 2MB씩 쓴다면 50Mi는 25분 남짓한 분량입니다. 게다가 `kubectl logs`는 지금 쓰는 파일 하나만 읽으므로 실제로 보이는 것은 마지막 10Mi, 5분 정도입니다.

정리하면 노드의 로그 파일은 보관 장소가 아니라 잠깐 쌓아 두는 곳입니다. 로그를 남기려면 지워지기 전에 누군가 읽어 다른 곳에 저장해야 합니다. 그 일을 아래에서 볼 수집기와 저장소가 맡습니다.

## 노드에 쌓이는 로그

컨테이너 런타임은 한 줄마다 앞에 시각과 스트림 이름을 붙여 씁니다. 이 형식을 CRI 로그 형식이라고 합니다.

```text
# /var/log/pods/rag_ingest-api-7c9d8b6f5d-x2k8q_3f2a…/ingest-api/0.log
2026-12-16T09:26:13.412345678+09:00 stdout F {"level":"INFO","guid":"a1b2","msg":"received","files":3}
2026-12-16T09:26:47.903112004+09:00 stderr F {"level":"ERROR","guid":"a1b2","msg":"attachment timeout","file":"b.pdf"}
```

`F`는 줄이 끝났다는 뜻이고 아주 긴 줄을 런타임이 잘라 쓰면 앞 조각에 `P`(partial)가 붙습니다. 노드 에이전트는 이 접두어를 떼고 조각을 다시 이어 붙여야 합니다.

경로와 파일 이름에는 규칙이 있습니다.

- **디렉터리**: `/var/log/pods/<namespace>_<파드 이름>_<파드 UID>/<컨테이너 이름>/`. 위치는 kubelet 설정 `podLogsDir`로 바꿀 수 있지만 많은 도구가 기본 경로를 가정하므로 그대로 둡니다.
- **파일 이름의 숫자는 재시작 횟수**: 처음 뜬 컨테이너는 `0.log`, 한 번 재시작하면 `1.log`에 씁니다. kubelet은 종료된 직전 컨테이너 하나의 로그를 남겨 둡니다.
- **바로가기**: `/var/log/containers/<파드>_<namespace>_<컨테이너>-<컨테이너 ID>.log`는 위 파일을 가리키는 심볼릭 링크입니다. 파일 이름에 namespace가 들어 있어 노드 에이전트가 `*_rag_*.log`처럼 골라 읽기 좋습니다.

회전은 kubelet 설정 파일(`/var/lib/kubelet/config.yaml`)의 두 값이 정합니다. 쿠버네티스 1.21부터 안정 기능입니다.

```yaml
# KubeletConfiguration
containerLogMaxSize: 10Mi    # 파일 하나의 최대 크기 (기본 10Mi)
containerLogMaxFiles: 5      # 컨테이너당 파일 수 (기본 5)
```

이 값을 50Mi × 10처럼 크게 늘리면 노드에 남는 기간은 길어지지만 노드 디스크를 그만큼 더 씁니다. 파드 수 × 컨테이너 수 × 500Mi가 `/var`에 쌓이므로 노드 디스크가 차서 파드가 쫓겨나는 원인이 될 수 있습니다. 노드는 잠깐 쌓아 두는 곳으로 두고 보관은 바깥 저장소가 맡게 합니다.

앱이 로그를 stdout이 아니라 컨테이너 안의 파일(`/app/logs/ingest.log`)에 쓰면 이 경로를 전혀 타지 않습니다. `kubectl logs`에도 나오지 않고 노드 에이전트도 읽지 못합니다. 컨테이너 앱은 로그를 stdout, stderr로 쓰는 것이 기본입니다. gunicorn은 `--access-logfile -`, `--error-logfile -`로 둘 다 stdout·stderr에 쓰게 합니다.

## kubectl logs

`kubectl logs`는 API 서버를 거쳐 그 파드가 있는 노드의 kubelet에 요청하고 kubelet이 로그 파일을 읽어 돌려줍니다. 자주 쓰는 형태는 이렇습니다.

```bash
kubectl -n rag logs ingest-api-7c9d8b6f5d-x2k8q                 # 파드 하나
kubectl -n rag logs deploy/ingest-api                           # Deployment의 파드 중 하나를 골라서
kubectl -n rag logs -l app=ingest-api --prefix --tail=50        # label로 고른 모든 파드, 줄 앞에 파드 이름
kubectl -n rag logs ingest-api-7c9d8b6f5d-x2k8q -f --since=10m  # 10분 전부터 계속 따라 보기
kubectl -n rag logs ingest-api-7c9d8b6f5d-x2k8q --previous      # 재시작 전 컨테이너의 로그
kubectl -n rag logs ingest-api-7c9d8b6f5d-x2k8q -c log-shipper  # 컨테이너가 여럿이면 이름 지정
kubectl -n rag logs ingest-api-7c9d8b6f5d-x2k8q --all-containers --timestamps
```

이 명령의 한계는 앞의 그림 그대로입니다.

- **지금 있는 파드만**: 지워진 파드의 로그는 볼 수 없습니다.
- **지금 쓰는 파일만**: 회전된 파일은 나오지 않습니다. 10Mi 회전이면 최대 10Mi입니다.
- **직전 컨테이너 하나만**: `--previous`는 바로 앞의 종료된 컨테이너 하나만 보여 줍니다. 세 번 전의 크래시는 없습니다.
- **검색이 없음**: `grep`으로 거르는 수밖에 없고 label로 여러 파드를 고르면 기본으로 동시에 5개 파드까지만 읽습니다(`--max-log-requests`로 늘림).

### 시험에서는

시험 문제는 보통 "이 파드의 로그에서 특정 줄을 찾아 파일에 적어라", "크래시하는 파드의 원인을 찾아라", "로그를 stdout으로 내보내는 사이드카를 붙여라" 꼴입니다.

```bash
kubectl -n rag logs ingest-api-7c9d8b6f5d-x2k8q | grep ERROR > /opt/answer/errors.txt
kubectl -n rag logs ingest-api-7c9d8b6f5d-x2k8q -p          # CrashLoopBackOff면 --previous(-p)부터
kubectl -n rag get pod ingest-api-7c9d8b6f5d-x2k8q -o jsonpath='{.spec.containers[*].name}'
```

자주 틀리는 지점은 이렇습니다.

- **컨테이너가 둘 이상인 파드에서 `-c`를 빠뜨린다**: 기본 컨테이너가 지정되어 있지 않으면 오류가 나거나 엉뚱한 컨테이너의 로그가 나옵니다. 위의 jsonpath로 이름부터 봅니다.
- **크래시 원인을 지금 컨테이너에서 찾는다**: 막 다시 뜬 컨테이너에는 아직 아무것도 없습니다. `-p`로 직전 컨테이너를 봅니다.
- **namespace를 빠뜨린다**: 문제에 적힌 namespace를 `-n`으로 꼭 붙입니다.

사이드카 문제는 앱이 파일에만 로그를 쓰는 상황을 줍니다. 두 컨테이너가 같은 emptyDir를 나눠 쓰고 사이드카가 그 파일을 `tail -F`로 읽어 자기 stdout에 다시 씁니다. 그러면 `kubectl logs ... -c log-shipper`로 볼 수 있고 노드 에이전트도 읽습니다.

```yaml
spec:
  initContainers:
    - name: log-shipper
      image: busybox:1.37
      restartPolicy: Always              # 네이티브 사이드카: 앱보다 먼저 뜨고 앱이 끝날 때까지 산다
      args: [/bin/sh, -c, 'tail -n+1 -F /app/logs/ingest.log']
      volumeMounts: [{name: app-logs, mountPath: /app/logs}]
  containers:
    - name: ingest-api
      image: registry.example.com/team/ingest-api:20261216.092613
      volumeMounts: [{name: app-logs, mountPath: /app/logs}]
  volumes:
    - name: app-logs
      emptyDir: {}
```

`initContainers`에 `restartPolicy: Always`를 둔 것이 네이티브 사이드카이고 1.33부터 정식 기능입니다. 문제가 일반 `containers`에 두 번째 컨테이너로 넣으라고 하면 그대로 따릅니다. 멀티 컨테이너 파드의 다른 패턴은 [멀티 컨테이너 파드](../workloads/multi-container.md)에서 다룹니다.

## 수집 방식: 노드 에이전트와 사이드카

로그를 노드 밖으로 내보내는 방식은 세 가지입니다.

| 방식 | 어떻게 | 맞는 경우 | 대가 |
| --- | --- | --- | --- |
| 노드 에이전트 | 노드마다 수집기 하나(DaemonSet)가 `/var/log/pods`를 읽어 보냄 | 기본. 앱이 stdout에 쓸 때 | 노드당 파드 하나분 자원 |
| 사이드카 | 파드마다 수집 컨테이너를 붙임 | 앱이 파일에만 쓸 때, 앱마다 다른 곳으로 보낼 때 | 파드 수만큼 자원, 설정이 파드마다 |
| 앱이 직접 전송 | 앱이 SDK로 저장소나 Collector에 보냄 | 이미 OpenTelemetry로 계측한 앱 | 저장소가 멈추면 앱이 영향받음, stdout 로그와 이중 관리 |

<Term>노드 에이전트</Term>가 기본인 이유는 앱이 아무것도 몰라도 되기 때문입니다. ingest-api는 stdout에 쓰기만 하고 수집기는 노드의 파일을 읽으면서 API 서버에 물어 파일 이름에 해당하는 파드의 label, namespace, 노드 이름을 붙여 보냅니다. 노드가 10대면 수집기도 10개라 앱 파드가 늘어도 수집기 수는 그대로입니다. DaemonSet 자체는 [DaemonSet과 StatefulSet](../workloads/daemonset-statefulset.md)에서 다룹니다.

수집기로 많이 쓰는 도구는 넷입니다. 2026년 12월 기준입니다.

- <Term>Fluent Bit</Term>: C로 만든 가벼운 수집기입니다. 오래 쓰여 온 Fluentd와 같은 프로젝트 가족이고 쿠버네티스 메타데이터 필터와 여러 저장소 출력이 들어 있습니다. 최신 5.2.x이고 설정은 YAML 형식을 씁니다. 옛 classic 형식은 2026년 말에 deprecated 될 예정입니다.
- **Vector**: Rust로 만든 수집·변환 도구입니다. VRL이라는 작은 언어로 줄을 고치거나 거르기 좋습니다.
- **OpenTelemetry Collector**: filelog receiver로 파일을 읽고 k8sattributes processor로 파드 정보를 붙입니다. 지표와 추적을 이미 Collector로 모은다면 로그도 같은 수집기로 합칠 수 있습니다(→ [OpenTelemetry와 분산 추적](./opentelemetry.md)).
- <Term>Grafana Alloy</Term>: Grafana가 만든 OpenTelemetry Collector 배포판으로, 로그·지표·추적을 함께 모읍니다. Loki용 수집기였던 Promtail은 2026년 3월 2일에 지원이 끝났고(EOL) 새 기능은 Alloy로만 들어갑니다. Promtail을 쓰고 있다면 Alloy의 설정 변환 도구로 옮깁니다.

예제 클러스터에 Fluent Bit으로 `log-agent`를 깐다면 핵심은 아래와 같습니다. 실제로는 공식 Helm 차트로 깔고 values로 설정만 넘기는 경우가 많지만 차트가 만드는 것도 결국 이 모양입니다.

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata: {name: log-agent, namespace: logging}
spec:
  selector: {matchLabels: {app: log-agent}}
  template:
    metadata: {labels: {app: log-agent}}
    spec:
      serviceAccountName: log-agent          # pods, namespaces를 get/list/watch 할 권한
      tolerations: [{operator: Exists}]       # 컨트롤 플레인 노드를 포함한 모든 노드에 뜨게
      containers:
        - name: fluent-bit
          image: cr.fluentbit.io/fluent/fluent-bit:5.2.2
          args: [-c, /fluent-bit/etc/fluent-bit.yaml]
          resources:
            requests: {cpu: 50m, memory: 64Mi}
            limits: {memory: 256Mi}
          volumeMounts:
            - {name: varlog, mountPath: /var/log, readOnly: true}
            - {name: config, mountPath: /fluent-bit/etc/}
      volumes:
        - {name: varlog, hostPath: {path: /var/log}}
        - {name: config, configMap: {name: log-agent-config}}
```

```yaml
# ConfigMap log-agent-config 의 fluent-bit.yaml
pipeline:
  inputs:
    - name: tail
      path: /var/log/containers/*_rag_*.log      # rag namespace만
      tag: kube.*
      multiline.parser: cri                      # CRI 접두어를 떼고 P 조각을 잇는다
      mem_buf_limit: 50MB
  filters:
    - name: kubernetes                           # API 서버에 물어 파드 label, namespace를 붙인다
      match: kube.*
      merge_log: on                              # 본문이 JSON이면 필드로 펼친다
  outputs:
    - name: loki
      match: kube.*
      host: loki-gateway.logging.svc
      port: 80
      labels: job=fluent-bit, namespace=$kubernetes['namespace_name'], app=$kubernetes['labels']['app']
      line_format: json
```

`hostPath`로 노드의 `/var/log`를 읽기 전용으로 붙이는 것이 노드 에이전트의 핵심입니다. `/var/log/containers`의 파일은 `/var/log/pods`를 가리키는 링크라 둘을 함께 볼 수 있도록 `/var/log` 전체를 붙입니다. hostPath는 노드 파일에 손이 닿는 권한이라 Pod Security의 baseline 수준에서 막힐 수 있습니다. 수집기 namespace `logging`에는 privileged 수준을 따로 줍니다(→ [파드 보안](../cluster/pod-security.md)).

사이드카는 앱 파드마다 수집기가 하나씩 붙으므로 ingest-api 파드 30개면 수집기도 30개입니다. 앱이 파일에만 쓰고 고칠 수 없는 경우나, 특정 앱의 로그만 다른 보관 정책으로 보내야 하는 경우에만 씁니다.

## 저장소: Loki와 Elasticsearch

수집기가 보낸 줄을 받아 저장하고 검색하게 해 주는 곳이 저장소입니다. 쿠버네티스에서 많이 쓰는 것은 Grafana <Term>Loki</Term>와 Elasticsearch(또는 그 갈래인 OpenSearch)입니다. 둘의 차이는 무엇을 색인하느냐입니다. 같은 줄을 두 저장소가 어떻게 다루는지 아래 그림으로 봅니다.

<LoggingIndexCompare />

Elasticsearch와 OpenSearch는 들어온 줄의 단어를 하나하나 쪼개 <Term>역색인</Term>을 만듭니다. 그래서 `guid:"a1b2"`처럼 어떤 단어로 찾든 한 달치에서도 바로 나옵니다. 그 대신 guid처럼 매번 다른 값까지 모두 색인에 들어가 색인이 원문 못지않게 커지고 빠르게 읽으려면 SSD와 메모리가 넉넉해야 합니다. 복제본을 하나 두면 그 크기가 두 배가 됩니다.

Loki는 본문을 색인하지 않습니다. namespace, app 같은 label 조합 하나를 stream 하나로 보고 stream 목록만 작게 색인합니다. 본문은 stream별로 모아 압축한 덩어리(chunk)로 S3 같은 오브젝트 저장소에 둡니다. 찾을 때는 label로 stream을 고르고, 고른 시간 범위의 chunk를 풀어 줄을 훑습니다. 저장이 싸고 단순한 대신, label을 좁히지 않고 한 달치 전체에서 단어 하나를 찾으면 그만큼 많은 chunk를 풀어야 해서 느립니다.

Loki의 질의 언어 LogQL은 PromQL처럼 label 선택으로 시작합니다.

```logql
{namespace="rag", app="ingest-api"} |= "a1b2"                          # 이 앱에서 a1b2가 든 줄
{namespace="rag"} | json | guid="a1b2"                                 # 두 앱 모두, JSON의 guid 필드로
{namespace="rag", app="ingest-api"} | json | level="ERROR"              # 오류 줄만
sum by (app) (count_over_time({namespace="rag"} | json | level="ERROR" [1h]))   # 앱별 1시간 오류 수
```

Loki에서도 Prometheus와 같은 카디널리티 문제가 있습니다. label 값의 조합마다 stream이 생기므로 guid, trace ID, 주문 번호처럼 값이 끝없는 것은 label로 만들지 않습니다. 공식 문서도 값이 수시로 바뀌는 label은 "수십 개 이하"로 두라고 권합니다. guid는 위처럼 본문에 두고 `| json | guid=...`나 `|= "a1b2"`로 거릅니다. 자주 거르는 값이면 수집기에서 structured metadata(색인하지 않고 줄에 붙여 두는 키·값)로 붙여 두면 질의할 때 JSON을 풀지 않아도 됩니다.

둘 중 무엇을 고를지는 이렇게 정합니다.

- **Loki**: 주로 "이 앱의 이 시간대"를 보고, guid나 trace ID를 알고 찾는 경우. 저장 비용을 낮추고 싶고, 지표를 이미 Grafana로 보는 경우.
- **Elasticsearch·OpenSearch**: 어떤 단어로 언제든 빠르게 찾아야 하거나, 로그로 집계·분석을 많이 하는 경우. 운영 인력과 저장 비용을 감당할 수 있는 경우.

2026년 12월 기준 Loki 안정 버전은 3.7.x이고 4.0이 RC 단계입니다.

## 구조화 로그와 guid로 추적하기

로그를 사람이 읽는 문장으로만 쓰면 모은 뒤에도 찾기 어렵습니다. `문서 a1b2 첨부 3개 중 1개 실패` 같은 줄은 guid를 꺼내려면 정규식을 써야 하고 문구를 바꾸면 검색식이 깨집니다. 한 줄을 JSON 하나로 쓰는 것이 <Term>구조화 로그</Term>입니다. 필드 이름으로 거를 수 있고 여러 줄로 찍히는 Python traceback도 한 줄의 `exc` 필드에 들어가 조각나지 않습니다.

```python
# logging_setup.py
import json, logging, sys, contextvars

guid_var = contextvars.ContextVar("guid", default="-")   # 요청마다 다른 값을 담는 칸

class JsonFormatter(logging.Formatter):
    def format(self, record):
        doc = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
            "guid": guid_var.get(),
        }
        doc.update(getattr(record, "fields", {}))       # logger.info(..., extra={"fields": {...}})
        if record.exc_info:
            doc["exc"] = self.formatException(record.exc_info)
        return json.dumps(doc, ensure_ascii=False)

handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(JsonFormatter())
logging.basicConfig(level=logging.INFO, handlers=[handler])
```

```python
# 요청 처리 시작에서 guid를 칸에 넣는다
log = logging.getLogger("ingest")

def handle_ingest(req):
    guid_var.set(req.json["guid"])
    log.info("received", extra={"fields": {"files": len(req.json["attachments"])}})
    ...
    # agent-api를 부를 때도 같은 guid를 넘긴다
    requests.post(AGENT_API, json={"guid": guid_var.get(), "dump": dump_path}, timeout=60)
```

출력은 이렇게 나옵니다.

```text
{"ts": "2026-12-15T14:02:11+0900", "level": "INFO", "logger": "ingest", "msg": "received", "guid": "a1b2", "files": 3}
{"ts": "2026-12-15T14:02:45+0900", "level": "ERROR", "logger": "ingest", "msg": "attachment timeout", "guid": "a1b2", "file": "b.pdf"}
```

agent-api도 같은 방식으로 받은 guid를 칸에 넣고 남기면, `{namespace="rag"} | json | guid="a1b2"` 한 줄로 두 앱의 줄이 시각 순서로 이어져 나옵니다. "ingest-api가 14:02:45에 b.pdf 다운로드를 포기했고, 14:02:46에 agent-api가 첨부 두 개짜리 덤프를 색인했다"가 한 화면에 보입니다.

guid는 EAI가 보낸 업무 식별자라 업무 담당자와 이야기할 때 그대로 쓸 수 있습니다. 다만 guid만으로는 "그 요청 안에서 어느 단계가 몇 초 걸렸나"까지 알기 어렵습니다. 그 질문은 trace ID로 묶는 분산 추적이 답하고 로그에 trace ID도 함께 남겨 두면 두 도구를 오갈 수 있습니다. → [OpenTelemetry와 분산 추적](./opentelemetry.md)

## 보관 기간과 용량 계산

저장소 크기는 하루 로그량 × 보관 일수에서 시작합니다. 예제 클러스터를 이렇게 가정해 봅니다.

- ingest-api: 하루 문서 5만 건 × 문서당 20줄 × 줄당 400바이트 = 400MB
- agent-api: 600MB
- 나머지(인그레스, 시스템 구성 요소, 다른 앱): 19GB
- 합계: 하루 원본 20GB, 30일 보관

30일이면 원본만 20GB × 30 = 600GB입니다. 저장소별로 다시 셉니다. 아래의 압축 비율과 색인 비율은 계산을 따라가기 위한 가정이고 실제 값은 로그 내용에 따라 달라지니 일주일쯤 받아 본 뒤 재서 맞춥니다.

| | Loki | Elasticsearch·OpenSearch |
| --- | --- | --- |
| 가정 | chunk 압축 후 원본의 1/8, 색인은 무시할 만큼 작음 | 색인 + 원문이 원본의 1.1배, 복제본 1개 |
| 30일 크기 | 600GB ÷ 8 = 75GB | 600GB × 1.1 × 2 = 1,320GB |
| 저장 위치 | 오브젝트 저장소 | 노드의 블록 디스크(보통 SSD) |

크기 차이에 저장 매체 단가 차이까지 겹치므로 같은 보관 기간이면 비용 차이가 꽤 납니다. 그 대신 Loki는 앞에서 봤듯이 넓은 범위 검색이 느립니다.

보관 기간은 저장소에서 따로 켜야 합니다. Loki는 기본으로 지우지 않아서 아무 설정도 하지 않으면 로그가 끝없이 쌓입니다.

```yaml
# Loki 설정
compactor:
  retention_enabled: true
  delete_request_store: s3
limits_config:
  retention_period: 720h      # 30일
```

Elasticsearch·OpenSearch는 날짜별 인덱스를 만들고 ILM·ISM 정책으로 30일이 지난 인덱스를 지웁니다.

하루 20GB는 평균 초당 약 0.23MB(20GB ÷ 86,400초)입니다. 수집기는 이 정도를 무리 없이 보내지만, 오류가 몰려 로그가 평소의 10배로 늘 때를 생각해 저장소 쪽 수신 한도와 수집기의 버퍼(`mem_buf_limit`, 디스크 버퍼)를 정해 둡니다. 저장소가 멈춘 동안 버퍼가 차면 수집기는 읽기를 멈추고 그사이 노드의 파일이 회전되어 지워지면 그 줄은 잃습니다.

## 흔한 실수

- **앱이 파일에 로그를 쓴다**: `kubectl logs`에도 수집기에도 잡히지 않습니다. stdout으로 바꾸거나 사이드카로 내보냅니다.
- **guid나 파드 이름 전체를 Loki label로 만든다**: stream이 폭발해 색인과 질의가 느려집니다. 본문 필드나 structured metadata로 둡니다.
- **로그에 비밀값을 그대로 찍는다**: 요청 본문 전체를 디버그로 남기면 인증 헤더나 개인정보가 저장소에 30일 남습니다. 남기기 전에 가립니다.
- **Promtail을 새로 깐다**: 2026년 3월 2일로 지원이 끝났습니다. 새로 깐다면 Alloy, Fluent Bit, OpenTelemetry Collector 중에서 고릅니다.
- **kubelet 회전 값을 키워 보관을 대신한다**: 노드 디스크가 차서 파드가 쫓겨나고 파드가 지워지면 어차피 사라집니다.
- **보관 기간을 정하지 않는다**: Loki는 기본으로 지우지 않습니다.

## 정리

1. 컨테이너 stdout은 노드의 `/var/log/pods/<ns>_<파드>_<uid>/<컨테이너>/<재시작 횟수>.log`에 쌓인다
   - kubelet이 10Mi마다 회전하고 컨테이너당 5개까지 남긴다
   - 파드가 지워지거나 쫓겨나면 로그도 지워진다
2. `kubectl logs`는 지금 있는 파드의 지금 파일만 읽는다
   - 크래시는 `-p`, 여러 컨테이너는 `-c`, 여러 파드는 `-l ... --prefix`
3. 수집은 노드 에이전트(DaemonSet)가 기본, 사이드카는 앱이 파일에만 쓸 때
   - 도구는 Fluent Bit, Vector, OpenTelemetry Collector, Grafana Alloy. Promtail은 2026-03-02 EOL
4. Loki는 label만 색인하고 본문은 압축해 오브젝트 저장소에, Elasticsearch·OpenSearch는 본문까지 역색인
   - Loki는 싸고 범위 검색이 느리고, Elasticsearch는 검색이 빠르고 색인이 크다
5. 로그는 JSON 한 줄로 쓰고 guid 같은 요청 식별자를 모든 줄에 넣는다
   - guid는 label이 아니라 본문 필드로
6. 용량은 하루 원본 × 보관 일수에서 시작해 압축·색인·복제 비율을 곱한다. Loki 보관 기간은 직접 켠다

## 퀴즈

<Quiz items={[
  {ask: 'kubelet 설정이 기본값이고 ingest-api가 분당 4MB씩 로그를 씁니다. 파드가 계속 살아 있을 때 노드 디스크에 남는 로그는 대략 몇 분 분량입니까?', opts: ['약 2.5분', '약 12.5분', '약 50분'], ans: 1, why: '기본값은 파일당 10Mi, 컨테이너당 5개라 최대 50Mi입니다. 50 ÷ 4 = 12.5분 분량입니다. kubectl logs로 보이는 것은 그중 지금 쓰는 파일 하나, 2.5분 정도입니다.'},
  {ask: 'Loki를 쓰면서 요청마다 다른 guid로 찾고 싶습니다. 어떻게 하는 것이 맞습니까?', opts: ['수집기에서 guid를 Loki label로 붙인다', 'guid는 JSON 본문 필드로 두고 | json | guid="..." 나 |= 로 거른다', 'guid마다 namespace를 따로 만든다'], ans: 1, why: 'Loki는 label 조합마다 stream을 만들므로 값이 끝없는 guid를 label로 붙이면 stream이 폭발합니다. 공식 문서도 trace ID, 주문 번호 같은 값은 label로 만들지 말라고 합니다. 본문 필드로 두고 label로 범위를 좁힌 뒤 거릅니다.'},
  {ask: '하루 로그 원본이 10GB이고 14일 보관합니다. Elasticsearch에서 색인+원문이 원본의 1.2배, 복제본 1개라고 가정하면 필요한 디스크는?', opts: ['168GB', '280GB', '336GB'], ans: 2, why: '원본은 10GB × 14 = 140GB입니다. 색인을 포함하면 140 × 1.2 = 168GB, 복제본 1개로 두 벌이면 336GB입니다.'},
]} />

## 영상으로 보기

- [Fluent Bit explained | Fluent Bit vs Fluentd](https://www.youtube.com/watch?v=B2IS-XS-cc0): TechWorld with Nana, 약 10분, 영어

<details>
<summary>더 깊이: CRI 형식과 multiline, 수집기 버퍼, 노드 구성 요소의 로그, 참고한 공식 문서</summary>

**CRI 형식과 여러 줄 로그**: 런타임은 줄바꿈 단위로 기록하므로 앱이 여러 줄로 찍은 traceback은 줄마다 따로 저장됩니다. Fluent Bit의 `multiline.parser: cri`는 CRI 접두어와 `P` 조각만 처리합니다. traceback을 한 묶음으로 합치려면 `multiline.parser: cri, python`처럼 언어별 parser를 더하거나, 처음부터 위의 JSON 로그처럼 한 줄에 담습니다. 뒤쪽이 훨씬 덜 깨집니다.

**수집기 버퍼**: Fluent Bit의 `mem_buf_limit`은 메모리에 쌓을 수 있는 양입니다. 넘으면 그 입력은 잠시 멈추고, 그사이 파일이 회전되어 지워지면 그 줄은 잃습니다. `storage.type: filesystem`으로 디스크 버퍼를 쓰면 저장소가 잠깐 멈춰도 노드 디스크에 쌓아 두었다가 다시 보냅니다. 수집기는 파일의 어디까지 읽었는지를 기록해 두어야(Fluent Bit의 `db` 옵션) 수집기 파드가 다시 떠도 처음부터 다시 보내지 않습니다.

**노드 구성 요소의 로그**: kubelet과 컨테이너 런타임은 파드가 아니라 노드의 systemd 서비스로 돌 때가 많고, 이때 로그는 journald에 있습니다. `journalctl -u kubelet`으로 봅니다. kube-apiserver처럼 static pod로 도는 컨트롤 플레인 구성 요소는 일반 파드처럼 `/var/log/pods`에 남고 `kubectl -n kube-system logs`로 볼 수 있습니다. 클러스터 장애 확인에서 다룹니다(→ [클러스터 장애 확인](../cluster/cluster-troubleshooting.md)).

**stdout과 stderr 나눠 보기**: 1.32부터 `PodLogsQuerySplitStreams` 기능 게이트(alpha, 기본 꺼짐)를 켜면 로그 API에 `stream=Stderr`를 줘서 stderr만 받을 수 있습니다. 2026년 12월 기준 kubectl 옵션으로는 아직 일반적이지 않습니다.

**버전 현황(2026년 12월 기준, GitHub 릴리스로 확인)**: Fluent Bit 5.2.2, Vector 0.64.0, Grafana Alloy 1.23.0, Loki 3.7.11(4.0.0은 RC), OpenTelemetry Collector 0.167.0.

참고한 공식 문서 (2026년 12월 확인)

- 쿠버네티스 로깅 구조(경로, 회전 기본값, kubectl logs가 최신 파일만 읽음, 세 가지 수집 방식): https://kubernetes.io/docs/concepts/cluster-administration/logging/
- kubectl logs: https://kubernetes.io/docs/reference/kubectl/generated/kubectl_logs/
- kubelet 설정(containerLogMaxSize, containerLogMaxFiles): https://kubernetes.io/docs/reference/config-api/kubelet-config.v1beta1/
- 사이드카 컨테이너: https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/
- Promtail EOL과 Alloy 이전: https://grafana.com/docs/loki/latest/send-data/promtail/
- Loki label 모범 사례: https://grafana.com/docs/loki/latest/get-started/labels/bp-labels/
- Loki 보관 기간: https://grafana.com/docs/loki/latest/operations/storage/retention/
- Fluent Bit Loki 출력: https://docs.fluentbit.io/manual/data-pipeline/outputs/loki
- Fluent Bit classic 설정 형식 deprecated 예정: https://docs.fluentbit.io/manual/administration/configuring-fluent-bit/classic-mode
- CKA·CKAD 커리큘럼 v1.37: https://github.com/cncf/curriculum

</details>
