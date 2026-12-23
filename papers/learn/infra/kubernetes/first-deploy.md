---
title: 처음부터 띄워 보기 (hands-on)
sidebar_position: 6
sidebar_custom_props:
  short: 처음부터 띄워 보기
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';

내 PC에 연습용 클러스터를 만들고 웹 서버를 띄워 봅니다. 접속하고, 일부러 죽여 보고, 늘리고, 잘못된 버전을 올렸다가 되돌리는 것까지 한 바퀴를 돕니다. 앞에서 본 노드, 파드, 매니페스트가 실제로 어떻게 움직이는지 확인하는 페이지입니다.

준비물은 Docker와 `kubectl`입니다. 명령마다 결과 예시를 붙였습니다. 이름 끝의 무작위 글자와 시간은 사람마다 다르게 나옵니다.

## 배경

회사 클러스터에서 연습하기는 부담스럽습니다. 파드를 지워 보고 싶어도 남이 쓰는 것을 건드릴까 봐 손이 가지 않습니다. 그래서 언제든 지우고 다시 만들 수 있는 클러스터를 내 PC에 하나 둡니다. <Term>kind</Term>는 Docker 컨테이너를 노드처럼 써서 PC 한 대 안에 클러스터를 만들어 주는 도구입니다.

## 1. 클러스터 만들기

kind를 설치하고 클러스터를 만듭니다. 설치 방법은 운영체제마다 달라 [공식 안내](https://kind.sigs.k8s.io/docs/user/quick-start/)를 봅니다. macOS에서 Homebrew를 쓴다면 아래와 같습니다.

```bash
brew install kind
kind create cluster --name study
```

만들고 나면 `kubectl`이 이 클러스터를 보게 됩니다. 명령이 어디로 가는지 먼저 확인하는 습관을 들입니다.

```text
$ kubectl config current-context
kind-study

$ kubectl get nodes
NAME                  STATUS   ROLES           AGE   VERSION
study-control-plane   Ready    control-plane   40s   v1.35.0
```

`kind-study`가 아니라 다른 이름이 나오면 멈추고 `kubectl config use-context kind-study`로 바꿉니다. 노드가 한 대뿐인 클러스터라 이 노드가 관리도 하고 앱도 돌립니다.

## 2. 앱 띄우기

웹 서버 nginx를 두 개 띄우는 매니페스트입니다. `web.yaml`로 저장합니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: nginx
          image: nginx:1.27
          ports:
            - containerPort: 80
```

적용하고 상태를 봅니다.

```text
$ kubectl apply -f web.yaml
deployment.apps/web created

$ kubectl get pods
NAME                   READY   STATUS              RESTARTS   AGE
web-6d4b9c7f8d-4xk2p   0/1     ContainerCreating   0          3s
web-6d4b9c7f8d-t9m7q   0/1     ContainerCreating   0          3s
```

`created`가 나왔는데 파드는 아직 준비 중입니다. `apply`는 "이렇게 해 달라"는 부탁을 맡긴 것이고 이미지를 받아 띄우는 일은 그 뒤에 일어납니다. 다 뜰 때까지 기다리려면 이렇게 합니다.

```text
$ kubectl rollout status deploy/web
deployment "web" successfully rolled out
```

## 3. 접속해 보기

파드는 클러스터 안의 주소를 갖고 있어 브라우저에서 바로 열 수 없습니다. 먼저 파드 두 개를 대표하는 이름인 <Term>Service</Term>를 만들고, `port-forward`로 내 PC의 포트를 이어 줍니다.

```bash
kubectl expose deployment web --port=80
kubectl port-forward svc/web 8080:80
```

`port-forward`는 켜 둔 동안만 이어집니다. 터미널을 하나 더 열어 불러 봅니다.

```text
$ curl -s http://localhost:8080 | grep title
<title>Welcome to nginx!</title>
```

브라우저에서 `http://localhost:8080`을 열어도 같은 화면이 나옵니다. 다 봤으면 `Ctrl+C`로 끕니다.

## 4. 일부러 죽여 보기

쿠버네티스를 쓰는 이유를 직접 확인할 차례입니다. 파드 하나를 지웁니다. 이름은 각자 나온 것으로 바꿉니다.

```text
$ kubectl delete pod web-6d4b9c7f8d-4xk2p
pod "web-6d4b9c7f8d-4xk2p" deleted

$ kubectl get pods
NAME                   READY   STATUS    RESTARTS   AGE
web-6d4b9c7f8d-t9m7q   1/1     Running   0          6m
web-6d4b9c7f8d-zc5rl   1/1     Running   0          4s
```

지웠는데 여전히 두 개입니다. AGE를 보면 하나는 방금 생긴 새 파드이고 이름도 다릅니다. "2개를 유지해 달라"고 적어 두었으니 하나가 모자란 것을 보고 <Term>컨트롤러</Term>가 채운 것입니다.

앱을 정말 없애려면 파드가 아니라 Deployment를 지워야 합니다.

## 5. 늘리고 줄이기

개수를 바꾸면 차이만큼 만들거나 지웁니다. `web.yaml`에서 `replicas: 2`를 `4`로 고치고 다시 적용합니다.

```text
$ kubectl apply -f web.yaml
deployment.apps/web configured

$ kubectl get deploy web
NAME   READY   UP-TO-DATE   AVAILABLE   AGE
web    4/4     4            4           9m
```

이번에는 `created`가 아니라 `configured`입니다. 이미 있는 것을 고쳤다는 뜻입니다. Service는 손대지 않아도 새로 생긴 파드까지 요청을 나눠 보냅니다.

## 6. 잘못된 버전을 올렸다가 되돌리기

없는 tag로 이미지를 바꿔 봅니다.

```text
$ kubectl set image deploy/web nginx=nginx:no-such-tag
deployment.apps/web image updated

$ kubectl get pods
NAME                   READY   STATUS             RESTARTS   AGE
web-6d4b9c7f8d-t9m7q   1/1     Running            0          12m
web-6d4b9c7f8d-zc5rl   1/1     Running            0          6m
web-6d4b9c7f8d-h2w8n   1/1     Running            0          3m
web-7f5c8d9b6c-k4v7j   0/1     ImagePullBackOff   0          25s
web-7f5c8d9b6c-q8s3x   0/1     ImagePullBackOff   0          25s
```

새 파드는 이미지를 받지 못해 멈췄지만 옛 파드 세 개가 남아 있어 서비스는 끊기지 않았습니다. 새 파드가 준비된 만큼만 옛 파드를 내리기 때문입니다. 이유는 `describe`의 맨 아래 Events에 나옵니다.

```bash
kubectl describe pod web-7f5c8d9b6c-k4v7j
```

되돌리는 명령은 한 줄입니다.

```text
$ kubectl rollout undo deploy/web
deployment.apps/web rolled back

$ kubectl rollout status deploy/web
deployment "web" successfully rolled out
```

## 7. 정리하기

클러스터를 통째로 지우면 안에 만든 것이 모두 사라집니다.

```bash
kind delete cluster --name study
```

클러스터는 남기고 앱만 지우려면 `kubectl delete deploy,svc web`을 씁니다.

## 무엇을 본 것인가

방금 한 일을 개념과 이어 보면 이렇습니다.

| 해 본 일 | 확인한 것 | 자세히 |
| --- | --- | --- |
| `get nodes` | 앱이 도는 서버 | [클러스터와 노드](./node.md) |
| `apply` 뒤에 파드가 늦게 뜸 | 부탁과 실행이 나뉘어 있음 | [쿠버네티스 개요](./kubernetes-basics.md) |
| 파드를 지워도 다시 생김 | Deployment가 개수를 지킴 | [파드와 디플로이먼트](./pod-deployment.md) |
| 파드가 바뀌어도 `svc/web`으로 접속 | Service가 고정된 이름을 줌 | [서비스와 네트워킹](./service.md) |
| 잘못된 이미지에도 서비스가 유지됨 | 새 파드가 준비돼야 옛 파드를 내림 | [파드와 디플로이먼트](./pod-deployment.md) |

## 퀴즈

<Quiz items={[
  {ask: '4번에서 파드를 지웠는데 바로 새 파드가 생겼습니다. 앱을 완전히 없애려면 무엇을 지웁니까?', opts: ['남은 파드를 모두 한꺼번에 지운다', 'Deployment를 지운다', 'Service를 지운다'], ans: 1, why: '파드를 모두 지워도 Deployment가 남아 있으면 적어 둔 개수만큼 다시 만듭니다. Deployment를 지우면 그것이 만든 파드도 함께 지워집니다.'},
  {ask: 'kubectl apply가 created를 출력했습니다. 확실히 알 수 있는 것은 무엇입니까?', opts: ['앱이 떠서 요청을 받을 수 있다', '클러스터가 원하는 상태를 받아 저장했다', '이미지를 내려받았다'], ans: 1, why: 'apply는 저장에서 끝납니다. 이미지를 받고 컨테이너를 띄우는 일은 그 뒤에 일어나므로 rollout status나 get pods로 따로 확인합니다.'},
]} />

## 영상으로 보기

- [\[초보를 위한 쿠버네티스 안내서\] 쿠버네티스를 이용한 배포 데모](https://www.youtube.com/watch?v=dlI1PFCtfm0): 44BITS, 약 12분

<details>
<summary>더 깊이: 노드를 여러 대로 만들기, 내가 만든 이미지 넣기, 참고한 공식 문서</summary>

**노드를 여러 대로 만들기.** 아래 내용을 `kind.yaml`로 저장하고 `kind create cluster --name study --config kind.yaml`로 만들면 관리용 한 대와 워커 두 대가 생깁니다. `kubectl get pods -o wide`로 파드가 어느 노드에 떴는지 비교해 볼 수 있습니다.

```yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
  - role: control-plane
  - role: worker
  - role: worker
```

**내가 만든 이미지 넣기.** PC에서 `docker build`로 만든 이미지는 클러스터가 볼 수 없어 따로 넣어야 합니다. 방법은 [이미지 배포 시나리오](../practice/kubernetes/image-scenarios.md#이미지-배포하기)에 있습니다.

**6번에서 옛 파드가 세 개 남은 이유.** 기본 설정은 교체하는 동안 전체의 25%까지 모자라거나 넘치는 것을 허락합니다. 4개의 25%는 1개이므로 옛 파드를 1개만 내려 3개가 남고, 새 파드는 전체가 5개를 넘지 않는 선에서 2개가 만들어집니다.

참고한 공식 문서(2026년 12월 기준)

- kind 시작하기: https://kind.sigs.k8s.io/docs/user/quick-start/
- Deployment: https://kubernetes.io/docs/concepts/workloads/controllers/deployment/
- port-forward: https://kubernetes.io/docs/tasks/access-application-cluster/port-forward-access-application-cluster/

</details>
