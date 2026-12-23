---
title: 상태 검사 (probe)
sidebar_position: 11
sidebar_custom_props:
  short: 프로브
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ProbeAliveNotReady from '@site/src/components/viz/infra/ProbeAliveNotReady';
import ProbeTimeline from '@site/src/components/viz/infra/ProbeTimeline';
import Term from '@site/src/components/Term';

<Term>probe</Term>는 <Term>kubelet</Term>(노드마다 떠서 파드를 실제로 띄우고 지켜보는 프로그램)이 컨테이너에 정해진 간격으로 던지는 상태 검사입니다. "지금 요청을 받을 수 있나"와 "다시 띄워야 할 만큼 망가졌나"를 따로 묻고 그 답에 따라 파드를 Service에서 빼거나 컨테이너를 재시작합니다.

예제 Deployment에서는 컨테이너 설정의 아래 두 줄이 probe입니다.

```yaml
readinessProbe: {httpGet: {path: /health, port: 18083}, initialDelaySeconds: 5, periodSeconds: 10}
livenessProbe:  {httpGet: {path: /health, port: 18083}, initialDelaySeconds: 30, periodSeconds: 30}
```

이런 상황에서 쓰입니다.

- **기동이 느린 앱**: 설정을 다 읽기 전에는 요청을 보내지 않게 합니다.
- **멈춘 프로세스 되살리기**: 데드락처럼 살아는 있는데 일을 못 하는 상태를 재시작으로 풉니다.
- **롤링 업데이트**: 새 파드가 준비됐는지 확인한 뒤에 옛 파드를 내립니다. → [파드와 디플로이먼트](./pod-deployment.md)
- **오래 걸리는 요청**: liveness를 잘못 짜면 바쁘기만 한 컨테이너를 죽입니다. 이 페이지 뒤쪽에서 다룹니다.

## 문제점

쿠버네티스는 따로 알려 주지 않으면 컨테이너의 프로세스가 떠 있는지만 압니다. 프로세스가 종료하면 재시작하지만, 종료하지 않는 한 정상으로 봅니다. ingest-api에는 프로세스가 살아 있는데 요청을 못 받는 때가 두 번 있습니다.

<ProbeAliveNotReady />

첫째는 기동 직후입니다. gunicorn이 뜨고 앱이 config.xml과 환경 변수를 읽는 20초 동안 포트 18083은 닫혀 있습니다. readinessProbe가 없으면 컨테이너가 시작되자마자 파드가 Ready로 표시되고 Service가 요청을 보내므로 이때 들어온 요청은 연결 실패로 끝납니다.

둘째는 워커가 모두 막혔을 때입니다. ingest-api는 <Term>gunicorn</Term> 워커 2개가 스레드를 3개씩 써서 요청을 동시에 6개까지 처리합니다. 요청 하나가 첨부 다운로드까지 동기로 처리해 최대 1200초(`API_TIMEOUT`) 걸리므로 이런 요청이 여섯 개 들어오면 자리가 다 찹니다. 새 요청은 줄을 서고 보낸 쪽은 타임아웃 됩니다.

두 장면 모두 `kubectl get pods`에는 Running, READY 1/1로 보입니다. 요청을 받을 수 있는지, 다시 띄워야 하는지를 쿠버네티스에 알려 주는 장치가 probe입니다.

## 검사 방법과 공통 설정

probe 하나는 검사 방법 하나와 시간 설정으로 이루어집니다. 검사 방법은 네 가지입니다.

| 방법 | 하는 일 | 성공 조건 |
| --- | --- | --- |
| `httpGet` | 파드 IP의 포트와 경로로 HTTP GET | 상태 코드 200 이상 400 미만 |
| `tcpSocket` | 포트로 TCP 연결 | 연결이 열리면 성공 |
| `exec` | 컨테이너 안에서 명령 실행 | 종료 코드 0 |
| `grpc` | gRPC 헬스 체크 호출 | 응답 status가 `SERVING` |

예제는 두 probe 모두 `httpGet`으로 `/health`를 부릅니다. 시간 설정은 다섯 개이고, 예제에 적지 않은 값은 기본값이 들어갑니다.

| 필드 | 뜻 | 기본값 | 예제 readiness | 예제 liveness |
| --- | --- | --- | --- | --- |
| `initialDelaySeconds` | 컨테이너 시작 뒤 첫 검사까지 기다리는 시간 | 0 | 5 | 30 |
| `periodSeconds` | 검사 간격 | 10 | 10 | 30 |
| `timeoutSeconds` | 답을 기다리는 시간. 넘으면 실패 | 1 | 1 | 1 |
| `failureThreshold` | 몇 번 연속 실패하면 실패로 볼지 | 3 | 3 | 3 |
| `successThreshold` | 실패 뒤 몇 번 연속 성공하면 성공으로 볼지 | 1 | 1 | 1 |

<Term>failureThreshold</Term>가 3이므로 한 번 실패로는 아무 일도 일어나지 않고, 세 번 연이어 실패해야 조치가 실행됩니다. 어떤 조치인지는 probe 종류에 달려 있습니다.

## readinessProbe: 지금 요청을 받을 수 있나

<Term>readinessProbe</Term>가 실패로 판정되면 파드가 Service의 요청 대상에서 빠집니다. 파드의 Ready 조건이 false가 되고 Service에 딸린 <Term>EndpointSlice</Term>(Service가 요청을 보낼 파드 IP 목록)에서 그 파드의 IP가 지워집니다. 컨테이너는 그대로 돌고 검사도 계속되므로 다시 성공하면 목록에 돌아옵니다.

readinessProbe가 있는 파드는 Ready가 아닌 채로 시작해 첫 성공 때 Service에 들어갑니다. 예제는 컨테이너 시작 5초 뒤에 처음 검사하고 그 뒤 10초마다 다시 검사합니다. 앱이 뜨는 데 20초 걸린다면 5초와 15초 검사는 실패하고 25초 검사가 처음 성공합니다. 기동 중 실패는 재시작으로 이어지지 않습니다. 그 사이 들어온 요청은 이미 Ready인 다른 파드가 받습니다.

readiness 검사는 기동이 끝난 뒤에도 파드가 살아 있는 내내 돕니다. 바빠서 `/health`에 답하지 못하는 파드는 잠시 빠졌다가 여유가 생기면 돌아옵니다. 롤링 업데이트가 새 파드가 Ready가 된 것을 보고 옛 파드를 내리는 것도 이 값을 쓰기 때문입니다. → [파드와 디플로이먼트](./pod-deployment.md)

## livenessProbe: 다시 띄워야 하나

<Term>livenessProbe</Term>가 `failureThreshold`번 연이어 실패하면 kubelet이 컨테이너를 재시작합니다. 파드를 새로 만들지 않고 같은 파드 안에서 컨테이너만 다시 띄웁니다. 먼저 <Term>SIGTERM</Term>을 보내 정리할 시간을 주고, 유예 시간(`terminationGracePeriodSeconds`, 기본 30초)이 지나도 남아 있으면 SIGKILL로 강제 종료합니다.

liveness가 잡으려는 것은 데드락처럼 재시작 말고는 풀 길이 없는 상태입니다. liveness는 readiness가 성공하기를 기다리지 않습니다. 기동이 느린 앱이라면 `initialDelaySeconds`나 뒤에서 볼 startupProbe로 첫 검사를 미뤄야 하고, 예제의 30초가 그 대기 시간입니다.

## 숫자로 따라가기

예제 값으로 시간을 따라가 봅니다. 앱은 20초 만에 뜨고 그 뒤 1200초짜리 요청이 하나둘 들어와 100초에 여섯 번째 요청으로 스레드가 다 찬다고 합시다. 그때부터 `/health`는 실행할 스레드가 없어 1초(`timeoutSeconds`) 안에 답하지 못합니다. 아래 그림은 두 probe의 검사 시각과 결과를 시간축에 찍은 것입니다.

<ProbeTimeline />

그림의 liveness 줄부터 봅니다. 검사 시각은 `initialDelaySeconds + periodSeconds × n`입니다.

```text
liveness 검사 시각       30 + 30 × n  →  30, 60, 90, 120, 150, 180 …
  30, 60, 90초           성공 (100초 전)
  120초                  실패 1
  150초                  실패 2
  180초                  실패 3 = failureThreshold → 재시작
멈춘 뒤 재시작까지        180 − 100 = 80초
가장 늦게 알아차리는 경우  검사 성공 직후에 멈춤 → 30 × 3 = 90초 뒤
```

readiness 줄도 같은 방식으로 셉니다.

```text
readiness 검사 시각      5 + 10 × n  →  5, 15, 25, … 95, 105, 115, 125 …
  5, 15초                실패 (기동 중, 재시작 없음)
  25초                   첫 성공 → Service에 들어감
  105, 115, 125초        연속 실패 3번 → 125초에 Service에서 빠짐
```

그래서 그림의 Service 연결 줄은 25초에서 125초까지입니다. readiness는 125초부터 새 요청을 막는 데서 그치지만, liveness는 180초에 컨테이너를 내립니다.

## 오래 걸리는 요청이 재시작을 부를 때

180초에 재시작되면 처리 중이던 요청 6개가 모두 끊깁니다. 저마다 80초 넘게 일했는데 결과 없이 사라지고, 보낸 쪽이 같은 요청을 다시 보내면 자리가 또 차서 같은 일이 반복됩니다. 컨테이너는 바빴을 뿐 고장 나지 않았는데, liveness는 "답이 없다"를 "망가졌다"로 읽었습니다. 공식 문서도 liveness를 잘못 짜면 부하가 높을 때 재시작이 일어나 연쇄 장애로 번질 수 있다고 경고합니다.

liveness에서 외부 의존을 확인하면 같은 일이 생깁니다. `/health`가 agent-api나 DB까지 불러 본다고 합시다. agent-api가 2분 동안 재배포되는 사이 ingest-api 파드가 전부 liveness에 실패해 재시작됩니다. 재시작한다고 agent-api가 돌아오지는 않으니, 얻는 것 없이 처리 중이던 요청만 잃습니다.

그래서 두 probe가 묻는 것을 나눕니다.

| | readinessProbe | livenessProbe |
| --- | --- | --- |
| 묻는 것 | 지금 새 요청을 받을 수 있나 | 재시작 말고는 회복할 길이 없나 |
| 실패하면 | Service에서 빠짐. 다시 성공하면 돌아옴 | 컨테이너 재시작. 처리 중 요청이 끊김 |
| 바빠서 답이 늦을 때 | 실패해도 됨. 새 요청이 다른 파드로 감 | 실패하면 안 됨 |
| 외부 의존(agent-api, DB) | 필요하면 확인. 단, 모든 파드가 함께 빠질 수 있음 | 확인하지 않음 |
| 검사 비용 | 가볍게 | 더 가볍게. 앱 자신만 봄 |

ingest-api에 맞춰 고치면 이렇게 됩니다.

```yaml
readinessProbe:
  httpGet: {path: /health, port: 18083}   # 바빠서 늦으면 잠시 빠짐. 그동안 새 요청이 오지 않음
  initialDelaySeconds: 5
  periodSeconds: 10
livenessProbe:
  tcpSocket: {port: 18083}                 # 포트를 쥔 프로세스가 살아 있는지만 봄
  periodSeconds: 30
  failureThreshold: 3
```

`tcpSocket`은 TCP 연결이 열리기만 하면 성공입니다. gunicorn은 주 프로세스가 연 포트를 워커들이 함께 쓰는 구조이고, TCP 연결은 워커가 꺼내 가기 전에 운영체제가 먼저 받아 대기열에 넣습니다. 그래서 워커가 모두 바빠도 연결은 열리고 프로세스가 죽거나 포트를 놓았을 때만 실패합니다. 대신 앱 안의 데드락은 잡지 못합니다. 데드락까지 잡고 싶다면 `httpGet`을 그대로 두고 `failureThreshold`를 넉넉히 키우거나, 요청 스레드와 따로 도는 가벼운 응답 경로를 둡니다. 가장 근본적인 해법은 1200초짜리 일을 요청 스레드 밖으로 빼서 백그라운드에서 처리하고, 요청에는 접수했다는 응답을 바로 돌려주는 것입니다. 그러면 처음부터 자리가 묶이지 않습니다.

## startupProbe: 느린 기동 기다리기

config.xml이 커져서 기동이 20초가 아니라 가끔 100초씩 걸린다고 합시다. 예제 liveness로는 30초, 60초, 90초 검사가 모두 실패해 90초에 재시작됩니다. 재시작하면 설정을 처음부터 다시 읽으니 끝내 뜨지 못하고 재시작만 되풀이합니다. liveness의 `initialDelaySeconds`를 120으로 늘리면 일단 뜨기는 하지만, 20초 만에 뜬 날에도 liveness는 120초까지 손을 놓고 있습니다.

<Term>startupProbe</Term>는 기동이 끝났는지만 따로 묻습니다. startupProbe가 성공할 때까지 liveness와 readiness는 돌지 않고, 두 probe의 `initialDelaySeconds`도 startupProbe가 성공한 때부터 셉니다. startupProbe가 `failureThreshold`번 연이어 실패하면 liveness처럼 컨테이너를 재시작합니다.

```yaml
startupProbe:
  httpGet: {path: /health, port: 18083}
  initialDelaySeconds: 10
  periodSeconds: 10
  failureThreshold: 18      # 10, 20, … 180초. 18번째 실패(180초)에서 재시작
readinessProbe:
  httpGet: {path: /health, port: 18083}
  periodSeconds: 10
livenessProbe:
  tcpSocket: {port: 18083}
  periodSeconds: 30
```

startupProbe는 10초부터 10초마다 검사하고 18번까지 실패를 참으니 기동에 최대 10 × 18 = 180초를 줍니다. 앱이 25초에 뜬 날은 30초 검사에서 성공하고 바로 liveness와 readiness가 시작됩니다. 105초 걸린 날은 110초 검사에서 성공합니다. 180초가 지나도 뜨지 못하면 그때 재시작합니다. 빨리 뜬 날은 빨리 감시를 시작하고, 늦게 뜬 날은 기다려 주는 셈입니다.

## 정리

1. probe는 kubelet이 컨테이너에 던지는 상태 검사
   - 따로 알려 주지 않으면 쿠버네티스는 프로세스가 떠 있는지만 앎. 살아 있지만 요청을 못 받는 상태는 probe로 알려 줘야 함
   - 검사 방법은 `httpGet`·`tcpSocket`·`exec`·`grpc`. 기본값은 period 10초, timeout 1초, failureThreshold 3
2. readiness는 요청 대상에서 빼고 liveness는 재시작
   - readiness 실패: EndpointSlice에서 빠짐. 재시작 없음. 다시 성공하면 돌아옴
   - liveness 실패가 `failureThreshold`번 이어지면 컨테이너 재시작. 처리 중이던 요청이 끊김
3. 검사 시각은 `initialDelaySeconds + periodSeconds × n`
   - 예제 liveness는 30, 60, 90 …초. 100초에 멈추면 120·150·180초에 실패해 180초에 재시작. 가장 늦으면 30 × 3 = 90초
4. liveness는 가볍게, 앱 자신만 보게
   - 바빠서 늦는 것과 외부 의존 장애는 readiness가 맡음. liveness가 이를 잡으면 연쇄 재시작이 일어남
5. 기동이 느리면 startupProbe
   - 성공할 때까지 liveness·readiness를 미룸. `periodSeconds × failureThreshold`가 기동에 주는 최대 시간

## 퀴즈

<Quiz items={[
  {ask: 'livenessProbe가 initialDelaySeconds 30, periodSeconds 30, failureThreshold 3입니다. 앱이 컨테이너 시작 130초 뒤에 멈췄다면 재시작은 몇 초에 결정됩니까?', opts: ['150초', '210초', '240초'], ans: 1, why: '검사 시각은 30, 60, 90, 120, 150, 180, 210 …초입니다. 120초 검사는 멈추기 전이라 성공하고, 150·180·210초가 연이어 실패합니다. 세 번째 실패인 210초에 재시작합니다. 멈춘 뒤 80초가 걸렸습니다.'},
  {ask: 'readinessProbe만 계속 실패하고 livenessProbe는 성공하는 파드는 어떻게 됩니까?', opts: ['컨테이너가 재시작된다', 'Service의 요청 대상에서 빠지지만 컨테이너는 계속 돌고, readiness가 다시 성공하면 돌아온다', '파드가 지워지고 새 파드가 만들어진다'], ans: 1, why: 'readiness 실패는 Ready 조건을 false로 바꿔 EndpointSlice에서 파드 IP를 뺄 뿐입니다. 재시작은 liveness나 startupProbe가 실패할 때만 일어납니다.'},
  {ask: '/health가 agent-api까지 불러 확인하도록 바꿨고, livenessProbe가 이 경로를 씁니다. agent-api가 3분 동안 재배포되면 ingest-api는 어떻게 됩니까?', opts: ['영향이 없다', '파드들이 Service에서만 빠지고 agent-api가 돌아오면 복귀한다', '파드들이 liveness 실패로 재시작되고, 처리 중이던 요청이 끊긴다'], ans: 2, why: 'periodSeconds 30, failureThreshold 3이면 실패가 시작된 뒤 90초 안에 재시작됩니다. 3분이면 그 안에 들어가고, 재시작해도 agent-api는 돌아오지 않습니다. 외부 의존 확인은 liveness가 아니라 readiness에 두어야 Service에서 빠지는 것으로 끝납니다.'},
]} />

## 영상으로 보기

- [Kubernetes Health Checks with Readiness and Liveness Probes](https://www.youtube.com/watch?v=mxEvAPQRwhw): Google Cloud Tech, 약 6분, 영어

<details>
<summary>더 깊이: 실제 검사 시각, 종료 유예, 참고한 공식 문서</summary>

**실제 검사 시각.** 이 페이지의 숫자는 `initialDelaySeconds + periodSeconds × n`으로 센 이상적인 값입니다. 공식 문서는 `initialDelaySeconds`가 지나기 전에는 검사하지 않는다고만 정합니다. 실제로는 kubelet은 probe마다 주기 타이머를 돌려 그 차례에 검사하므로, 첫 검사가 몇 초에서 한 주기까지 늦어질 수 있습니다. 문서에 따르면 컨테이너가 Ready가 아닐 때는 파드를 빨리 Ready로 만들려고 readiness를 `periodSeconds`와 다른 시각에 돌리기도 합니다. 재시작까지 걸리는 시간을 맞춰야 한다면 계산값에 한 주기쯤 여유를 둡니다.

**종료 유예.** liveness나 startupProbe 실패로 재시작할 때도 kubelet은 SIGTERM을 보낸 뒤 `terminationGracePeriodSeconds`만큼 기다립니다. 파드 수준 기본값은 30초이고, 쿠버네티스 1.25부터는 liveness·startupProbe 안에 따로 적을 수 있습니다(readiness에는 둘 수 없습니다). gunicorn은 SIGTERM을 받으면 하던 요청을 마무리하려 하지만, 1200초짜리 요청이 끝날 때까지 기다려 주지는 않습니다.

**successThreshold.** liveness와 startupProbe에서는 1이어야 합니다. readiness만 2 이상으로 둘 수 있습니다.

**파드 삭제와 readiness.** 파드를 지울 때 요청을 끊지 않으려고 readiness를 따로 둘 필요는 없습니다. 파드가 삭제되기 시작하면 EndpointSlice의 해당 항목이 not ready로 바뀌기 때문입니다.

**exec probe의 비용.** `exec`는 검사할 때마다 프로세스를 새로 띄웁니다. 파드가 많고 간격이 짧으면 노드 CPU를 꽤 씁니다. HTTP 서버라면 `httpGet`이나 `tcpSocket`이 가볍습니다.

참고한 공식 문서 (2026년 12월 기준)

- Liveness, Readiness, Startup Probes(개념, 필드 기본값, 연쇄 장애 경고): https://kubernetes.io/docs/concepts/workloads/pods/probes/
- Configure Liveness, Readiness and Startup Probes(설정 예, startupProbe 예): https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/
- Pod Lifecycle(Container probes, 재시작 정책, 파드 종료): https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/

</details>
