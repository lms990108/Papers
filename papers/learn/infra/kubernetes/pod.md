---
title: 파드 (Pod)
sidebar_position: 4
sidebar_custom_props:
  short: 파드
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import PodSharedBox from '@site/src/components/viz/infra/PodSharedBox';
import Term from '@site/src/components/Term';

파드는 쿠버네티스가 앱을 띄우는 가장 작은 단위입니다. <Term>컨테이너</Term> 하나 이상을 감싼 상자이고, 대부분은 컨테이너 하나만 들어 있습니다. 쿠버네티스에서는 컨테이너를 직접 띄우지 않고 늘 파드를 띄웁니다.

이런 상황에서 쓰입니다.

- **`kubectl get pods` 읽기**: 앱이 떴는지, 몇 번 죽었는지를 파드 단위로 봅니다.
- **로그 보기와 접속**: `kubectl logs`와 `kubectl exec`는 파드를 가리켜 씁니다.
- **앱 옆에 보조 프로그램을 붙일 때**: 로그 수집기처럼 앱과 늘 함께 있어야 하는 컨테이너를 같은 파드에 넣습니다.

## 배경

Docker만 쓸 때는 컨테이너가 곧 앱이었습니다. 그런데 앱 하나가 컨테이너 둘로 이루어지는 경우가 있습니다. `ingest-api`가 파일로 남기는 로그를 중앙 서버로 보내는 수집기를 붙인다고 합시다. 수집기는 `ingest-api`의 로그 파일을 읽어야 하므로 같은 서버에서 같은 폴더를 봐야 하고, `ingest-api`가 뜨고 지는 것과 함께 움직여야 합니다. 컨테이너를 하나씩 따로 배치하면 둘이 서로 다른 서버로 흩어질 수 있습니다.

그래서 쿠버네티스는 함께 있어야 하는 컨테이너를 상자 하나에 담고, 그 상자를 배치하는 단위로 삼았습니다. 이 상자가 파드입니다.

<PodSharedBox />

한 파드 안의 컨테이너끼리는 세 가지를 나눠 씁니다.

- **노드**: 항상 같은 노드에 함께 뜹니다.
- **네트워크**: IP 하나를 같이 씁니다. 그래서 서로를 `localhost`로 부르고, 같은 포트를 둘이 동시에 쓸 수 없습니다.
- **볼륨**: 파드에 붙인 저장 공간을 양쪽에서 읽고 쓸 수 있습니다.

파일 시스템은 나눠 쓰지 않습니다. 볼륨에 둔 폴더만 양쪽에서 보이고, 나머지는 각자의 이미지에 든 것만 보입니다.

## 파드 하나 띄워 보기

파드도 YAML 파일로 적습니다. 웹 서버 nginx를 담은 가장 작은 파드입니다.

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: web
  labels:
    app: web
spec:
  containers:
    - name: nginx            # 파드 안에서 쓰는 컨테이너 이름
      image: nginx:1.27
      ports:
        - containerPort: 80
```

`containers` 아래가 목록이라 컨테이너를 더 넣을 수 있습니다. 적용하면 이런 명령으로 볼 수 있습니다.

```bash
kubectl apply -f web.yaml
kubectl get pod web              # 상태
kubectl logs web                 # 앱이 화면에 남긴 로그
kubectl exec -it web -- sh       # 안에 들어가기
kubectl delete pod web           # 지우기
```

컨테이너가 둘 이상이면 어느 쪽인지 정해야 합니다. `kubectl logs web -c nginx`처럼 `-c`로 컨테이너 이름을 줍니다.

## 상태 읽기

`kubectl get pods`의 네 칸으로 대부분의 상황을 알 수 있습니다.

```text
NAME                         READY   STATUS             RESTARTS      AGE
ingest-api-7d9c6b5f4-x2k8p   1/1     Running            0             3d
agent-api-5f6d8c7b9-p9d2c    0/1     CrashLoopBackOff   4 (31s ago)   3m
```

- **READY**: 준비된 컨테이너 수 / 전체 컨테이너 수입니다. `0/1`이면 떠 있어도 요청을 받지 못합니다.
- **STATUS**: 지금 단계입니다. 아래 표에서 봅니다.
- **RESTARTS**: 컨테이너가 다시 뜬 횟수입니다. 숫자가 계속 늘면 앱이 자꾸 죽고 있는 것입니다.
- **AGE**: 파드가 만들어진 지 얼마나 됐는지입니다.

정상으로 뜰 때는 `Pending`, `ContainerCreating`, `Running` 순서로 지나갑니다.

| STATUS | 뜻 | 오래 머물면 |
| --- | --- | --- |
| `Pending` | 아직 갈 <Term>노드</Term>가 정해지지 않음 | 노드에 자리가 없거나 저장 공간이 준비되지 않음 |
| `ContainerCreating` | 노드가 정해져 이미지를 받고 볼륨을 붙이는 중 | 이미지가 크거나 볼륨을 붙이지 못함 |
| `Running` | 컨테이너가 돌고 있음 | 정상. 단 READY도 함께 봄 |
| `Completed` | 할 일을 마치고 정상 종료 | 한 번 돌고 끝나는 작업이면 정상 |
| `ImagePullBackOff` | 이미지를 받지 못해 다시 시도하는 중 | 이미지 이름, tag, 로그인 정보 확인 |
| `CrashLoopBackOff` | 뜨자마자 죽기를 되풀이하는 중 | `kubectl logs --previous`로 죽기 직전 로그 확인 |
| `Terminating` | 지워지는 중 | 앱이 종료 신호를 받고도 끝나지 않음 |

나머지 상태와 원인별로 할 일은 [파드 상태로 원인 찾기](../practice/kubernetes/pod-status.md)에서 찾고, 원인을 좁히는 과정은 [장애 확인](./troubleshooting.md)에서 따라가 봅니다.

## 컨테이너가 죽을 때와 파드가 사라질 때

두 경우는 비슷해 보이지만 되살아나는 방식이 다릅니다.

**앱이 오류로 죽으면** 파드는 그대로 있고 안의 컨테이너만 다시 뜹니다. 노드의 <Term>kubelet</Term>이 알아서 합니다. 파드 이름과 IP가 그대로이고 RESTARTS만 1 늘어납니다. 볼륨의 파일은 남지만 컨테이너 안에 쓴 파일은 사라집니다.

**파드가 지워지거나 노드가 죽으면** 파드 자체가 없어집니다. 위에서처럼 `kind: Pod`로 직접 만든 파드는 그것으로 끝이고 아무도 다시 만들지 않습니다.

| | 컨테이너만 죽음 | 파드가 사라짐 |
| --- | --- | --- |
| 누가 되살리나 | 그 노드의 kubelet | <Term>Deployment</Term>가 있으면 새로 만듦. 없으면 아무도 |
| 이름과 IP | 그대로 | 바뀜 |
| RESTARTS | 1 늘어남 | 새 파드라 0부터 |

그래서 실제로 앱을 띄울 때는 파드를 직접 만들지 않고 Deployment에 맡깁니다. 파드를 몇 개 유지할지, 새 버전으로 어떻게 바꿀지는 [파드와 디플로이먼트](./pod-deployment.md)에서 이어집니다.

## 파드를 지우면 일어나는 일

`kubectl delete pod`를 치면 바로 꺼지지 않습니다. 먼저 앱에 끝내라는 신호(<Term>SIGTERM</Term>)를 보내고 기본 30초를 기다립니다. 그 안에 앱이 처리하던 요청을 마치고 스스로 끝나면 되고, 30초가 지나도 살아 있으면 강제로 끕니다.

처리 하나에 1분이 걸리는 앱이라면 30초로는 모자랍니다. 이때는 파드 `spec`에 `terminationGracePeriodSeconds: 90`처럼 적어 늘립니다.

## 한 파드에 컨테이너를 몇 개 넣을까

기본은 하나입니다. `ingest-api`와 `agent-api`처럼 따로 늘리고 따로 배포할 앱을 한 파드에 넣으면 불편해집니다. `agent-api`만 3개로 늘리고 싶어도 `ingest-api`까지 3개가 되고, 한쪽만 고쳐도 둘 다 다시 떠야 합니다.

둘을 떼어 놓아도 각자 돌 수 있는지 물어보면 됩니다. 떼어 놓아도 돌면 파드를 나누고 [서비스](./service.md)로 서로 부르게 합니다. 로그 수집기처럼 옆에 앱이 없으면 의미가 없는 프로그램만 같은 파드에 넣습니다. 이런 보조 컨테이너를 <Term>사이드카</Term>라고 합니다. 자세한 구성은 [멀티 컨테이너 파드](../workloads/multi-container.md)에 있습니다.

## 정리

1. 파드는 컨테이너를 감싼 상자이고 쿠버네티스가 앱을 띄우는 가장 작은 단위
   - 한 파드의 컨테이너는 같은 노드에 뜨고 IP와 볼륨을 나눠 씀
2. 상태는 READY, STATUS, RESTARTS로 읽음
   - `Running`이어도 READY가 `0/1`이면 요청을 받지 못함
3. 컨테이너가 죽으면 같은 파드에서 다시 뜨고, 파드가 사라지면 새 파드가 필요
   - 직접 만든 파드는 사라지면 끝이라 Deployment로 띄움
4. 파드 하나에 앱 하나가 기본
   - 떼어 놓으면 쓸모없는 보조 프로그램만 같은 파드에

## 퀴즈

<Quiz items={[
  {ask: '파드의 RESTARTS가 5이고 이름은 어제와 같습니다. 무슨 일이 있었습니까?', opts: ['파드가 다섯 번 새로 만들어졌다', '같은 파드 안에서 컨테이너가 다섯 번 다시 떴다', '노드가 다섯 번 재부팅됐다'], ans: 1, why: 'RESTARTS는 파드 안의 컨테이너가 다시 뜬 횟수입니다. 파드가 새로 만들어졌다면 Deployment가 만든 파드는 이름 끝이 바뀌고 RESTARTS도 0부터 시작합니다.'},
  {ask: '한 파드에 컨테이너 A(포트 8080)와 B가 있습니다. B에서 A를 부르는 주소는 무엇입니까?', opts: ['localhost:8080', 'A:8080', '노드의 IP:8080'], ans: 0, why: '한 파드의 컨테이너는 네트워크를 함께 쓰므로 서로 localhost로 부릅니다. 같은 이유로 B도 8080 포트를 쓰려고 하면 충돌합니다.'},
  {ask: '웹 API와 데이터베이스를 한 파드에 넣으면 생기는 문제는 무엇입니까?', opts: ['서로 통신할 수 없다', 'API만 여러 개로 늘릴 수 없고, API를 배포할 때마다 데이터베이스도 다시 뜬다', '파드에는 컨테이너를 하나만 넣을 수 있다'], ans: 1, why: '파드는 통째로 늘어나고 통째로 바뀝니다. API를 3개로 늘리면 데이터베이스도 3개가 생기고, API 이미지를 바꾸면 데이터베이스까지 새로 뜹니다. 따로 돌 수 있는 앱은 파드를 나눕니다.'},
]} />

## 영상으로 보기

- [06. 쿠버네티스 파드(Pod)란, 일단 한번 들어봅시다? - 왕초보편](https://www.youtube.com/watch?v=VWynbv0d2C4): 감테크, 약 12분

<details>
<summary>더 깊이: STATUS와 phase, 재시작 규칙, 참고한 공식 문서</summary>

**STATUS 칸은 공식 phase와 조금 다릅니다.** 파드가 실제로 갖는 phase는 `Pending`, `Running`, `Succeeded`, `Failed`, `Unknown` 다섯뿐입니다. `CrashLoopBackOff`나 `ContainerCreating`은 kubectl이 컨테이너의 상태에서 이유를 뽑아 보여 주는 말입니다. 그래서 `ContainerCreating`일 때도 phase는 `Pending`입니다.

**다시 띄울지는 `restartPolicy`가 정합니다.** 기본값 `Always`는 정상 종료든 오류든 다시 띄웁니다. `OnFailure`는 오류로 끝났을 때만, `Never`는 다시 띄우지 않습니다. 한 번 돌고 끝나는 작업에는 뒤의 둘을 씁니다. → [잡과 크론잡](../workloads/jobs.md)

**파드의 대부분은 만든 뒤에 바꿀 수 없습니다.** 환경 변수나 포트를 바꾸려면 파드를 지우고 새로 만들어야 합니다. Deployment를 고치면 새 파드로 바꿔 주는 것도 이 때문입니다.

참고한 공식 문서(2026년 12월 기준)

- 파드: https://kubernetes.io/docs/concepts/workloads/pods/
- 파드 수명 주기: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/

</details>
