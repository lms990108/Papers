---
title: 이미지 배포 시나리오
sidebar_position: 4
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

만든 이미지를 클러스터에 올리고, 안 될 때 원인을 찾는 과정을 상황별로 정리했습니다. 상황을 누르면 순서대로 칠 명령이 펼쳐집니다. `<IMAGE_NAME>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다.

`kubectl`, `ctr`, `nerdctl`이 어떻게 다른지, `-n k8s.io`가 무엇인지는 [containerd](./containerd.md#도구-고르기)에 먼저 적어 두었습니다. 이미지와 tag가 처음이라면 [컨테이너와 이미지](../../kubernetes/container-image.md)를 봅니다.

## 명령어 한눈에 보기

같은 일도 어디서 하느냐에 따라 명령이 다릅니다. 먼저 어느 컴퓨터에서 치는 명령인지 확인합니다.

| 하려는 일 | 치는 곳 | 명령 |
| --- | --- | --- |
| 이미지 만들기 | 개발 PC | `docker build` |
| 레지스트리에 올리기 | 개발 PC | `docker push` |
| 파일로 저장하기 | 개발 PC | `docker save` |
| 파일을 Docker에 넣기 | Docker가 도는 서버 | `docker load` |
| 파일을 쿠버네티스 노드에 넣기 | 노드 | `ctr -n k8s.io images import` |
| 노드에 있는 이미지 보기 | 노드 | `crictl images` |
| 노드의 이미지를 파일로 꺼내기 | 노드 | `ctr -n k8s.io images export` |
| 레지스트리끼리 복사하기 | 두 곳에 접근 가능한 PC | `skopeo copy` |
| 새 이미지로 배포하기 | `kubectl`이 되는 PC | `kubectl set image` |

옵션은 [Docker](../docker.md#이미지-빌드와-배포), [containerd](./containerd.md#이미지-직접-넣고-빼기-ctr), [kubectl 명령어](./kubectl.md#적용과-수정)에서 명령별로 볼 수 있습니다.

## 이미지 배포하기

<details className="command">
<summary>레지스트리를 거쳐 배포하기</summary>

가장 일반적인 방법입니다. 노드가 <Term>레지스트리</Term>에서 이미지를 직접 받으므로 노드에 접속할 일이 없습니다.

```bash
# 1. 개발 PC: 서버 CPU에 맞춰 빌드하고 올린다
docker login <REGISTRY>
docker build --platform linux/amd64 -t <REGISTRY>/<IMAGE_NAME>:<TAG> .
docker push <REGISTRY>/<IMAGE_NAME>:<TAG>

# 2. 새 이미지로 바꾸고 다 뜰 때까지 기다린다
kubectl set image deploy/<DEPLOYMENT_NAME> <CONTAINER_NAME>=<REGISTRY>/<IMAGE_NAME>:<TAG> -n <NAMESPACE>
kubectl rollout status deploy/<DEPLOYMENT_NAME> -n <NAMESPACE>

# 3. 문제가 있으면 되돌린다
kubectl rollout undo deploy/<DEPLOYMENT_NAME> -n <NAMESPACE>
```

- 비공개 레지스트리라면 파드에 로그인 정보가 필요합니다. [매니페스트의 `imagePullSecrets`](./manifest.md#설정과-비밀값)를 봅니다.
- 사설 인증서나 HTTP를 쓰는 레지스트리는 노드에도 등록해야 합니다. [사내 레지스트리 등록](./containerd.md#사내-레지스트리-등록)을 봅니다.
- 매니페스트를 git으로 관리한다면 `set image` 대신 YAML의 `image`를 고쳐 `apply`합니다. 그러지 않으면 다음에 적용할 때 옛 이미지로 돌아갑니다.

</details>

<details className="command">
<summary>폐쇄망 노드에 파일로 넣기</summary>

<Term>노드</Term>가 레지스트리에 접근할 수 없을 때 이미지를 tar 파일로 옮깁니다. 이미지는 넣은 노드에만 생기므로 <Term>파드</Term>가 뜰 수 있는 모든 노드에 넣습니다.

```bash
# 1. 개발 PC: 노드의 CPU를 확인하고 맞춰 빌드한다
kubectl get nodes -L kubernetes.io/arch
docker build --platform linux/amd64 -t <REGISTRY>/<IMAGE_NAME>:<TAG> .

# 2. 개발 PC: 파일로 저장한다
docker save -o <FILE>.tar <REGISTRY>/<IMAGE_NAME>:<TAG>

# 3. 노드마다 옮겨 넣는다
for node in <NODE_1> <NODE_2>; do
  scp <FILE>.tar <USER>@"$node":/tmp/
  ssh -t <USER>@"$node" 'sudo ctr -n k8s.io images import /tmp/<FILE>.tar'
done

# 4. 노드에서: 쿠버네티스가 보는 목록에 있는지 확인한다
sudo crictl images | grep <IMAGE_NAME>
```

매니페스트에는 넣은 이름을 그대로 적고, 노드에 있으면 받지 않게 합니다.

```yaml
      containers:
        - name: <CONTAINER_NAME>
          image: <REGISTRY>/<IMAGE_NAME>:<TAG>
          imagePullPolicy: IfNotPresent   # 노드에 있으면 레지스트리에 묻지 않는다
```

**주의**

- `docker save`에는 이미지 ID가 아니라 이름과 tag를 줍니다. ID로 저장하면 이름이 빠져 매니페스트에서 가리킬 수 없습니다.
- 노드 디스크가 차면 <Term>kubelet</Term>이 쓰지 않는 이미지를 지웁니다. 파일로 넣은 이미지는 다시 받을 곳이 없으니 tar 파일을 보관합니다.
- 노드가 늘 때마다 다시 넣어야 합니다. 노드가 많거나 자주 배포한다면 <Term>폐쇄망</Term> 안에 레지스트리를 두는 편이 낫습니다.

</details>

<details className="command">
<summary>사내 레지스트리로 이미지 옮기기</summary>

외부 이미지를 사내 레지스트리에 복사해 두고 클러스터는 사내 것만 받게 합니다. Docker로 할 때는 받아서 이름을 바꿔 올립니다.

```bash
docker pull --platform linux/amd64 <SOURCE_REGISTRY>/<IMAGE_NAME>:<TAG>
docker tag <SOURCE_REGISTRY>/<IMAGE_NAME>:<TAG> <TARGET_REGISTRY>/<IMAGE_NAME>:<TAG>
docker push <TARGET_REGISTRY>/<IMAGE_NAME>:<TAG>
```

`skopeo`가 있으면 PC에 받아 두지 않고 바로 복사할 수 있습니다. Docker가 돌고 있지 않아도 됩니다.

```bash
skopeo login <TARGET_REGISTRY>

# --all은 여러 CPU용 이미지를 모두 복사한다
skopeo copy --all \
  docker://<SOURCE_REGISTRY>/<IMAGE_NAME>:<TAG> \
  docker://<TARGET_REGISTRY>/<IMAGE_NAME>:<TAG>

# 반입한 tar 파일을 레지스트리에 바로 올린다
skopeo copy docker-archive:<FILE>.tar docker://<TARGET_REGISTRY>/<IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>내 PC의 시험 클러스터에 넣기 (kind, minikube, k3s)</summary>

방금 빌드한 이미지를 레지스트리 없이 시험할 때 씁니다. `docker build`로 만든 이미지는 Docker에만 있어서 클러스터로 따로 넣어 줘야 합니다. 명령은 클러스터를 만든 도구마다 다릅니다.

```bash
# kind
kind load docker-image <IMAGE_NAME>:<TAG> --name <CLUSTER_NAME>
kind load image-archive <FILE>.tar --name <CLUSTER_NAME>

# minikube
minikube image load <IMAGE_NAME>:<TAG>

# k3s. k8s.io 칸이 기본이라 -n을 붙이지 않아도 된다
docker save -o <FILE>.tar <IMAGE_NAME>:<TAG>
sudo k3s ctr images import <FILE>.tar
```

**주의**: tag를 `latest`로 두면 넣어 둔 이미지가 있어도 레지스트리에 물어보다 실패합니다. `dev-1`처럼 다른 tag를 붙입니다.

</details>

## 레지스트리 로그인

<details className="command">
<summary>클라우드 레지스트리에 로그인하기</summary>

회사가 클라우드의 레지스트리를 쓰면 아이디와 비밀번호 대신 클라우드 계정으로 로그인합니다. 아래는 Google Cloud의 Artifact Registry 예입니다. 레지스트리 주소는 `asia-northeast3-docker.pkg.dev`처럼 지역 이름으로 시작합니다.

```bash
# 개발 PC에서. 1. 내 계정으로 로그인한다. 브라우저가 열린다
gcloud auth login

# 2. Docker가 이 주소에 접속할 때 gcloud 로그인을 쓰게 한다. 한 번만 하면 된다
gcloud config set project <PROJECT_ID>
gcloud auth configure-docker <REGION>-docker.pkg.dev

# 3. 올린다
docker push <REGION>-docker.pkg.dev/<PROJECT_ID>/<REPOSITORY>/<IMAGE_NAME>:<TAG>
```

지난주에 되던 `push`가 갑자기 안 된다면 로그인이 만료됐을 수 있습니다. 1번부터 다시 합니다. 로그인했는데도 안 되면 권한을 봅니다. 받기만 되고 올리기가 안 되는 일이 흔합니다.

| 할 일 | 필요한 역할 |
| --- | --- |
| 받기 | Artifact Registry Reader |
| 받기, 올리기 | Artifact Registry Writer |
| 받기, 올리기, 지우기 | Artifact Registry Repository Administrator |

역할은 저장소를 관리하는 사람에게 요청합니다. 저장소 이름과 필요한 일(올리기, 지우기)을 함께 적으면 됩니다.

</details>

<details className="command">
<summary>서버에서 임시 토큰으로 이미지 받기</summary>

여럿이 함께 쓰는 서버에서 내 계정으로 `gcloud auth login`을 하면, 로그아웃을 잊었을 때 다른 사람이 내 권한을 쓸 수 있습니다. 대신 PC에서 한 시간쯤 쓸 수 있는 토큰을 만들어 가져갑니다.

```bash
# 1. 개발 PC(macOS): 토큰을 화면에 띄우지 않고 복사한다
gcloud auth print-access-token | pbcopy

# 2. 노드: 실행하고 붙여 넣은 뒤 Enter. 화면에는 아무것도 보이지 않는다
read -s TOKEN

# 3. 노드: 쿠버네티스가 보는 칸에 받는다
sudo ctr -n k8s.io images pull --user "oauth2accesstoken:$TOKEN" \
  <REGION>-docker.pkg.dev/<PROJECT_ID>/<REPOSITORY>/<IMAGE_NAME>:<TAG>

# 4. 노드: 토큰을 지운다
unset TOKEN
```

받은 이름을 그대로 `image`에 적고 `imagePullPolicy`를 `IfNotPresent`로 두면 <Term>파드</Term>는 노드에 있는 이미지를 씁니다.

**주의**

- 급할 때 쓰는 방법입니다. 받은 노드에만 이미지가 있고, 노드가 이미지를 정리하면 다시 받아야 합니다. 계속 쓸 서버라면 `imagePullSecrets`에 서버용 계정을 넣습니다.
- 개인 토큰을 `imagePullSecrets`에 넣지 않습니다. 만료되면 그 <Term>Secret</Term>을 쓰는 파드가 모두 이미지를 받지 못합니다.

</details>

## 안 될 때

<details className="command">
<summary>이미지를 넣었는데 파드가 못 찾을 때</summary>

`ImagePullBackOff`나 `ErrImagePull`이 나면 파드가 뜬 노드에서 이미지를 확인합니다.

```bash
# 1. 파드가 어느 노드에 떴고 무슨 오류인지 본다
kubectl get pod <POD_NAME> -n <NAMESPACE> -o wide
kubectl describe pod <POD_NAME> -n <NAMESPACE>

# 2. 그 노드에서 쿠버네티스가 보는 목록을 확인한다
sudo crictl images | grep <IMAGE_NAME>

# 3. 없으면 다른 칸에 들어갔는지 본다
sudo ctr images ls -q | grep <IMAGE_NAME>
```

| 확인한 결과 | 원인 | 할 일 |
| --- | --- | --- |
| 2번에 없고 3번에 있음 | `-n k8s.io`를 빼고 넣음 | `-n k8s.io`를 붙여 다시 `import` |
| 둘 다 없음 | 다른 노드에만 넣었거나 지워짐 | 그 노드에도 `import` |
| 2번에 있는데 이름이나 tag가 다름 | 매니페스트의 `image`와 어긋남 | `ctr -n k8s.io images tag`로 이름을 더하거나 매니페스트 수정 |
| 이름까지 같은데 받으려고 함 | `imagePullPolicy`가 `Always`이거나 tag가 `latest` | `IfNotPresent`로 바꾸고 tag를 따로 붙임 |

레지스트리에서 받는 이미지라면 주소, 로그인 정보, 인증서를 봅니다. 순서는 [장애 확인](../../kubernetes/troubleshooting.md#상태별-원인과-첫-확인)에 있습니다.

</details>

<details className="command">
<summary>새 이미지를 올렸는데 옛 코드가 돌 때</summary>

같은 tag로 다시 빌드했을 때 자주 생깁니다. <Term>매니페스트</Term>가 그대로면 파드가 새로 뜨지 않습니다. 파드를 다시 띄워도 `IfNotPresent`면 노드에 있던 옛 이미지를 씁니다.

```bash
# 지금 파드가 쓰는 이미지의 실제 ID 보기
kubectl get pods -l app=<APP_NAME> -n <NAMESPACE> \
  -o custom-columns=POD:.metadata.name,NODE:.spec.nodeName,IMAGE_ID:.status.containerStatuses[0].imageID
```

파드마다 `IMAGE_ID`가 다르면 노드마다 다른 이미지가 들어 있는 것입니다. tag를 새로 붙여 배포하면 풀립니다. 빌드할 때마다 날짜나 commit 번호를 tag에 넣으면 이런 일이 생기지 않습니다.

```bash
docker build --platform linux/amd64 -t <REGISTRY>/<IMAGE_NAME>:$(git rev-parse --short HEAD) .
```

자세한 설명: [tag는 바뀔 수 있는 이름표](../../kubernetes/container-image.md#tag는-바뀔-수-있는-이름표)

</details>

<details className="command">
<summary>`exec format error`로 바로 죽을 때</summary>

이미지와 노드의 CPU 종류가 다릅니다. Apple Silicon Mac에서 그냥 빌드하면 `arm64` 이미지가 나와 `amd64` 서버에서 돌지 않습니다.

```bash
# 이미지의 CPU 종류
docker image inspect <IMAGE_NAME>:<TAG> --format '{{.Os}}/{{.Architecture}}'

# 노드의 CPU 종류
kubectl get nodes -L kubernetes.io/arch

# 서버에 맞춰 다시 빌드
docker build --platform linux/amd64 -t <REGISTRY>/<IMAGE_NAME>:<TAG> .
```

</details>

<details className="command">
<summary>`kubectl`이 응답하지 않아 노드에서 봐야 할 때</summary>

`kubectl`은 <Term>API 서버</Term>를 거치므로 API 서버가 멈추면 쓸 수 없습니다. 이때는 노드에 접속해 `crictl`로 봅니다.

```bash
# 1. 런타임과 kubelet이 살아 있는지 본다
sudo systemctl status containerd kubelet

# 2. 멈춘 컨테이너까지 모두 보고 ID를 찾는다
sudo crictl ps -a

# 3. 그 컨테이너의 로그를 본다
sudo crictl logs --tail 100 <CONTAINER_ID>

# 4. kubelet이 남긴 오류를 본다
sudo journalctl -u kubelet --since "10 min ago" --no-pager
```

<Term k="컨트롤 플레인">control plane</Term> 노드라면 2번에서 `kube-apiserver`와 `etcd`를 먼저 찾습니다. 이어서 볼 것은 [클러스터 장애 확인](../../cluster/cluster-troubleshooting.md#컨트롤-플레인-구성-요소가-멈췄을-때)에 있습니다.

</details>

<details className="command">
<summary>레지스트리에서 사라진 이미지를 노드에서 건질 때</summary>

이미지를 쓰던 노드에는 아직 남아 있을 수 있습니다. 파일로 꺼내 레지스트리에 다시 올립니다.

```bash
# 1. 노드에서: 정확한 이름을 찾아 파일로 꺼낸다
sudo ctr -n k8s.io images ls -q | grep <IMAGE_NAME>
sudo ctr -n k8s.io images export --platform linux/amd64 /tmp/<FILE>.tar <REGISTRY>/<IMAGE_NAME>:<TAG>
sudo chown "$USER" /tmp/<FILE>.tar

# 2. 개발 PC에서: 가져와서 다시 올린다
scp <USER>@<HOST>:/tmp/<FILE>.tar .
docker load -i <FILE>.tar
docker push <REGISTRY>/<IMAGE_NAME>:<TAG>
```

**주의**: 노드의 이미지는 언제든 정리될 수 있으니 찾으면 바로 꺼냅니다. <Term>containerd</Term> 설정에 따라 원본 <Term k="레이어">layer</Term>를 지워 둔 노드에서는 `export`가 실패합니다. 이때는 다른 노드에서 해 봅니다.

</details>

## 같이 보면 좋은 문서

- 명령어: [Docker](../docker.md), [kubectl 명령어](./kubectl.md), [containerd](./containerd.md)
- YAML: [매니페스트](./manifest.md), [Secret 시나리오](./kubectl.md#시나리오-아이디와-비밀번호를-secret으로-넣기)
- 개념: [컨테이너와 이미지](../../kubernetes/container-image.md), [파드와 디플로이먼트](../../kubernetes/pod-deployment.md)
- 장애: [파드 장애 확인](../../kubernetes/troubleshooting.md), [클러스터 장애 확인](../../cluster/cluster-troubleshooting.md)
