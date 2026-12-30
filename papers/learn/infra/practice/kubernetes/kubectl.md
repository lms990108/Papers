---
title: kubectl 명령어
sidebar_position: 1
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

평소에 쓰는 `kubectl` 명령어를 앞에, 문제가 생겼을 때 쓰는 명령어를 뒤에 나눠 두었습니다. 명령어를 누르면 설명, 사용 목적, 대표 옵션, 자주 쓰는 형태가 펼쳐집니다. `<POD_NAME>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다. 다른 <Term>namespace</Term>의 자원을 다룰 때는 어느 명령이든 `-n <NAMESPACE>`를 붙입니다. YAML 예시는 [매니페스트](./manifest.md)에 모았습니다.

## 한눈에 보기

**평소**에는 이 정도면 됩니다. 클러스터를 확인하고, 배포하고, 잘 떴는지 보는 순서입니다.

```bash
# 어느 클러스터에 접속해 있는지
kubectl config current-context

# 배포하기: 바뀌는 내용을 보고, 적용하고, 끝날 때까지 지켜보기
kubectl diff -f <FILE>
kubectl apply -f <FILE>
kubectl rollout status deploy/<DEPLOYMENT_NAME>

# 잘 떴는지 보기
kubectl get pods -o wide
kubectl logs -f deploy/<DEPLOYMENT_NAME>

# 설정만 바꿨을 때 다시 띄우기, 문제가 있으면 되돌리기
kubectl rollout restart deploy/<DEPLOYMENT_NAME>
kubectl rollout undo deploy/<DEPLOYMENT_NAME>
```

**문제가 생겼을 때**는 증상에 따라 먼저 칠 명령이 다릅니다.

| 증상 | 먼저 칠 명령 | 자세히 |
| --- | --- | --- |
| <Term>파드</Term>가 `Pending`, `ImagePullBackOff`에서 멈췄다 | `kubectl describe pod <POD_NAME>` | [파드가 안 뜰 때](#파드가-안-뜰-때) |
| 떴다가 자꾸 죽는다 | `kubectl logs <POD_NAME> --previous` | [트러블슈팅: 떴다가 죽음](./troubleshooting.md#떴다가-죽음) |
| 떠 있는데 느리거나 이상하다 | `kubectl top pods` | [떠 있는데 이상할 때](#떠-있는데-이상할-때) |
| 떠 있는데 접속이 안 된다 | `kubectl get endpointslices -l kubernetes.io/service-name=<SERVICE_NAME>` | [접속이 안 될 때](#접속이-안-될-때) |
| <Term>노드</Term>가 `NotReady`이다 | `kubectl describe node <NODE_NAME>` | [노드나 클러스터가 이상할 때](#노드나-클러스터가-이상할-때) |
| `Forbidden`이 나온다 | `kubectl auth can-i <VERB> <RESOURCE>` | [노드나 클러스터가 이상할 때](#노드나-클러스터가-이상할-때) |

STATUS별 원인과 고치는 법은 [트러블슈팅](./troubleshooting.md)에 있습니다.

## 자주 쓰는 명령어

### 접속 대상 확인

<details className="command">
<summary>`kubectl config get-contexts`</summary>

접속할 수 있는 <Term k="kubeconfig context">context</Term> 목록을 보여 줍니다. context는 클러스터, 계정, 기본 <Term>namespace</Term>를 묶은 이름입니다. 별표가 붙은 것이 지금 쓰는 context이고 NAMESPACE 칸이 비어 있으면 `default`를 씁니다.

**사용 목적**: 명령을 치기 전에 개발 클러스터인지 운영 클러스터인지 확인합니다.

**대표 옵션**

- `-o name`: 이름만 출력합니다.

**자주 쓰는 형태**

```bash
# 지금 context 이름만 보기
kubectl config current-context
```

</details>

<details className="command">
<summary>`kubectl config use-context <CONTEXT_NAME>`</summary>

이후 명령을 보낼 클러스터를 바꿉니다. 바꾼 내용은 `~/.kube/config`에 저장되어 다른 터미널에도 적용됩니다.

**사용 목적**: 개발과 운영 클러스터를 오갑니다.

**자주 쓰는 형태**

```bash
# 바꾸지 않고 한 번만 다른 클러스터에 보내기
kubectl --context <CONTEXT_NAME> get pods
```

</details>

<details className="command">
<summary>`kubectl config set-context --current --namespace=<NAMESPACE>`</summary>

지금 context의 기본 namespace를 바꿉니다. 이후에는 `-n`을 붙이지 않아도 이 namespace가 대상이 됩니다.

**사용 목적**: 한 namespace에서 오래 작업할 때 씁니다.

**대표 옵션**

- `--current`: 이름을 적지 않고 지금 context를 고칩니다.
- `--namespace`: 기본으로 쓸 namespace입니다.

**자주 쓰는 형태**

```bash
# 바뀐 namespace 확인
kubectl config view --minify | grep namespace
```

</details>

### 배포하기

<details className="command">
<summary>`kubectl diff -f <FILE>`</summary>

지금 클러스터 상태와 파일을 적용한 결과를 비교합니다. 클러스터는 바뀌지 않습니다. 다른 점이 있으면 종료 코드가 1입니다.

**사용 목적**: 운영에 `apply`하기 전에 의도한 것만 바뀌는지 확인합니다.

**대표 옵션**

- `-f`, `--filename`: 비교할 파일이나 폴더입니다.
- `-k`, `--kustomize`: Kustomize 폴더를 비교합니다.
- `-R`, `--recursive`: 하위 폴더까지 비교합니다.

**자주 쓰는 형태**

```bash
kubectl diff -f <FILE>
```

</details>

<details className="command">
<summary>`kubectl apply -f <FILE>`</summary>

파일에 적힌 상태로 자원을 만들거나 고칩니다. 바뀐 부분만 반영하고 같으면 `unchanged`가 나옵니다. 폴더나 URL도 줄 수 있습니다. 파일에서 지운 자원은 클러스터에서 지워지지 않습니다.

**사용 목적**: 배포의 기본 명령입니다. <Term>매니페스트</Term>를 git에 두고 이 명령으로 반영합니다.

**대표 옵션**

- `-f`, `--filename`: 적용할 파일이나 폴더입니다.
- `-R`, `--recursive`: 하위 폴더까지 적용합니다.
- `-k`, `--kustomize`: Kustomize 폴더를 합쳐 적용합니다.
- `--dry-run=server`: API 서버가 검사까지만 하고 저장하지 않습니다.
- `--server-side`: 합치는 일을 API 서버가 합니다. 큰 <Term>CRD</Term>에서 <Term>annotation</Term> 길이 오류가 날 때 씁니다.

**자주 쓰는 형태**

```bash
# 저장하지 않고 검사만 하기
kubectl apply -f <FILE> --dry-run=server

# Kustomize 결과를 보고 적용하기
kubectl kustomize <DIRECTORY>
kubectl apply -k <DIRECTORY>
```

</details>

<details className="command">
<summary>`kubectl set image deploy/<DEPLOYMENT_NAME> <CONTAINER_NAME>=<IMAGE_NAME>:<TAG>`</summary>

<Term>Deployment</Term>의 이미지를 바꾸고 <Term>파드</Term>를 차례로 새로 띄웁니다. `=` 앞은 Deployment 이름이 아니라 그 안의 컨테이너 이름입니다.

**사용 목적**: 파일을 고치지 않고 새 버전을 빠르게 배포합니다.

**대표 옵션**

- `--dry-run=client`: 바꾸지 않고 결과만 봅니다. `-o yaml`과 함께 씁니다.

**자주 쓰는 형태**

```bash
# 컨테이너 이름 확인
kubectl get deploy <DEPLOYMENT_NAME> -o jsonpath='{.spec.template.spec.containers[*].name}'

kubectl set image deploy/<DEPLOYMENT_NAME> <CONTAINER_NAME>=<IMAGE_NAME>:<TAG>
```

**주의**: git의 파일도 함께 고칩니다. 그대로 두면 다음 `apply` 때 옛 버전으로 돌아갑니다.

</details>

<details className="command">
<summary>`kubectl rollout status deploy/<DEPLOYMENT_NAME>`</summary>

새 파드가 모두 준비될 때까지 기다리며 진행 상황을 보여 줍니다. 실패하면 0이 아닌 코드로 끝납니다.

**사용 목적**: 배포가 끝났는지 확인합니다. CI에서 `apply` 다음에 넣어 실패를 잡습니다.

**대표 옵션**

- `--timeout`: 기다릴 시간을 정합니다. 예: `180s`
- `-w`, `--watch`: 끝날 때까지 지켜볼지 정합니다. `--watch=false`면 지금 상태만 보여 줍니다.

**자주 쓰는 형태**

```bash
kubectl apply -f <FILE>
kubectl rollout status deploy/<DEPLOYMENT_NAME> --timeout=180s
```

</details>

### 상태 보기

<details className="command">
<summary>`kubectl get pods`</summary>

<Term>파드</Term> 목록과 상태를 보여 줍니다. READY의 `1/2`는 컨테이너 2개 가운데 1개만 준비됐다는 뜻입니다. RESTARTS가 계속 늘면 앱이 죽고 다시 뜨기를 반복하는 것입니다. `Running`이어도 READY가 모자라면 트래픽을 받지 못합니다.

**사용 목적**: 가장 자주 쓰는 명령입니다. 배포가 끝났는지, 문제 있는 파드가 있는지 봅니다.

**대표 옵션**

- `-n`, `--namespace`: 대상 namespace를 정합니다. 거의 모든 `kubectl` 명령에 붙일 수 있습니다.
- `-A`, `--all-namespaces`: 모든 namespace를 봅니다.
- `-o wide`: 파드 IP와 떠 있는 노드를 함께 보여 줍니다.
- `-l`, `--selector`: <Term>label</Term>이 맞는 것만 보여 줍니다.
- `-w`, `--watch`: 상태가 바뀔 때마다 새 줄을 출력합니다.
- `--show-labels`: 파드에 붙은 label을 보여 줍니다.
- `--field-selector`: 상태나 노드 이름 같은 필드 값으로 추립니다.
- `--sort-by`: 지정한 값으로 정렬합니다.

**자주 쓰는 형태**

```bash
# 앱 하나의 파드가 어느 노드에 있는지 보기
kubectl get pods -n <NAMESPACE> -l app=<APP_NAME> -o wide

# 재시작이 많은 파드 찾기 (맨 아래가 가장 많음)
kubectl get pods --sort-by='.status.containerStatuses[0].restartCount'

# 특정 노드에 떠 있는 파드 보기
kubectl get pods -A --field-selector spec.nodeName=<NODE_NAME>
```

</details>

<details className="command">
<summary>`kubectl get <RESOURCE>`</summary>

자원의 목록을 보여 줍니다. `deploy`, `svc`, `cm`, `pvc`, `ingress`처럼 종류를 적고 쉼표로 이으면 여러 종류를 한 번에 봅니다. `get all`은 이름과 달리 <Term>ConfigMap</Term>, <Term>Secret</Term>, <Term>PVC</Term>, Ingress를 보여 주지 않습니다.

**사용 목적**: namespace에 무엇이 떠 있는지 훑고 클러스터에 저장된 실제 설정을 꺼냅니다.

**대표 옵션**

- `-o yaml`: 저장된 <Term>매니페스트</Term>를 통째로 출력합니다.
- `-o name`: `종류/이름`만 출력합니다.
- `-o jsonpath`: 값 하나를 뽑습니다.
- `-o custom-columns`: 원하는 값으로 표를 만듭니다.
- `--no-headers`: 제목 줄을 뺍니다. 스크립트에서 씁니다.

**자주 쓰는 형태**

```bash
# 주요 자원을 한 번에 보기
kubectl get deploy,svc,ingress,pvc,cm -n <NAMESPACE>

# 클러스터에 저장된 실제 설정 보기
kubectl get deploy <DEPLOYMENT_NAME> -o yaml

# 파드마다 어떤 이미지로 떠 있는지 보기
kubectl get pods -o custom-columns='NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

</details>

<details className="command">
<summary>`kubectl logs <POD_NAME>`</summary>

컨테이너가 <Term>표준 출력</Term>과 <Term>표준 오류</Term>로 내보낸 내용을 보여 줍니다. `deploy/<DEPLOYMENT_NAME>`을 주면 그 <Term>Deployment</Term>의 파드 하나를 골라 보여 줍니다. 컨테이너가 다시 시작되면 지금 로그에는 새로 뜬 뒤의 내용만 있습니다.

**사용 목적**: 앱 오류를 찾습니다. `CrashLoopBackOff`면 `--previous`로 죽기 직전 로그를 봅니다.

**대표 옵션**

- `-f`, `--follow`: 새 로그를 계속 따라갑니다.
- `--tail`: 끝에서 몇 줄만 보여 줍니다. `-l`과 함께 쓰면 기본이 10줄입니다.
- `-p`, `--previous`: 다시 시작하기 전 컨테이너의 로그를 보여 줍니다.
- `-c`, `--container`: 컨테이너가 여러 개일 때 하나를 고릅니다.
- `--all-containers`: 파드의 모든 컨테이너를 봅니다.
- `-l`, `--selector`: label이 맞는 모든 파드의 로그를 모읍니다.
- `--prefix`: 줄 앞에 파드와 컨테이너 이름을 붙입니다.
- `--since`: 최근 일정 시간의 로그만 봅니다. 예: `30m`
- `--timestamps`: 시각을 붙입니다.

**자주 쓰는 형태**

```bash
# 파드 이름을 찾지 않고 바로 따라가기
kubectl logs -f --tail=100 deploy/<DEPLOYMENT_NAME>

# 죽기 직전 로그 보기
kubectl logs <POD_NAME> --previous

# 앱의 모든 파드 로그를 한꺼번에 보기
kubectl logs -l app=<APP_NAME> --all-containers --prefix --tail=100
```

</details>

<details className="command">
<summary>`kubectl port-forward svc/<SERVICE_NAME> <LOCAL_PORT>:<SERVICE_PORT>`</summary>

내 PC의 포트를 클러스터 안 <Term>Service</Term>나 파드에 잇습니다. 명령이 도는 동안만 연결되고 `Ctrl+C`를 누르면 끊깁니다. Service를 줘도 실제로는 파드 하나에만 연결됩니다.

**사용 목적**: 밖으로 열지 않은 API, DB, 관리 화면에 내 PC에서 접속합니다.

**대표 옵션**

- `--address`: 접속을 받을 주소입니다. 기본은 `localhost`라서 다른 PC에서는 접속할 수 없습니다.

**자주 쓰는 형태**

```bash
kubectl port-forward svc/<SERVICE_NAME> 8080:<SERVICE_PORT>
# 다른 터미널에서
curl http://localhost:8080/health
```

**주의**: 파드가 다시 뜨면 연결이 끊깁니다. 부하 분산을 시험하는 데도 맞지 않습니다.

</details>

### 다시 띄우고 되돌리기

<details className="command">
<summary>`kubectl rollout restart deploy/<DEPLOYMENT_NAME>`</summary>

매니페스트를 바꾸지 않고 파드를 차례로 새로 띄웁니다. <Term>롤링 업데이트</Term>와 같은 방식이라 파드를 직접 지우는 것보다 중단 위험이 적습니다. <Term>StatefulSet</Term>과 <Term>DaemonSet</Term>에도 씁니다.

**사용 목적**: 바뀐 ConfigMap이나 Secret을 앱이 다시 읽게 합니다.

**대표 옵션**

- `-l`, `--selector`: label이 맞는 것을 한꺼번에 다시 띄웁니다.

**자주 쓰는 형태**

```bash
kubectl rollout restart deploy/<DEPLOYMENT_NAME>
```

</details>

<details className="command">
<summary>`kubectl rollout history deploy/<DEPLOYMENT_NAME>`</summary>

배포 이력을 번호로 보여 줍니다. 기본으로 옛 버전 10개까지 남습니다. CHANGE-CAUSE는 `kubernetes.io/change-cause` <Term>annotation</Term>을 적어 둔 경우에만 나옵니다.

**사용 목적**: 되돌릴 버전을 고릅니다.

**대표 옵션**

- `--revision`: 그 번호의 이미지와 설정을 자세히 보여 줍니다.

**자주 쓰는 형태**

```bash
# 3번 버전이 어떤 이미지였는지 보기
kubectl rollout history deploy/<DEPLOYMENT_NAME> --revision=3
```

</details>

<details className="command">
<summary>`kubectl rollout undo deploy/<DEPLOYMENT_NAME>`</summary>

바로 앞 버전으로 되돌립니다. 되돌리는 것도 롤링 업데이트로 진행됩니다. ConfigMap이나 DB 변경은 함께 돌아가지 않습니다.

**사용 목적**: 배포 직후 장애가 나면 먼저 되돌리고 원인은 그다음에 찾습니다.

**대표 옵션**

- `--to-revision`: 되돌릴 번호를 정합니다. 번호는 `rollout history`로 봅니다.
- `--dry-run=server`: 실제로 되돌리지 않고 확인만 합니다.

**자주 쓰는 형태**

```bash
kubectl rollout undo deploy/<DEPLOYMENT_NAME> --to-revision=3
```

**주의**: Argo CD 같은 <Term>GitOps</Term> 도구를 쓰면 git 상태로 다시 돌아갈 수 있습니다. 그때는 git을 되돌립니다.

</details>

<details className="command">
<summary>`kubectl scale deploy/<DEPLOYMENT_NAME> --replicas=<COUNT>`</summary>

파드 수를 바꿉니다. 0으로 주면 Deployment는 남기고 파드만 모두 내립니다.

**사용 목적**: 부하가 몰릴 때 늘리거나 점검하는 동안 잠시 내립니다.

**대표 옵션**

- `--replicas`: 원하는 파드 수입니다.
- `--current-replicas`: 지금 수가 이 값일 때만 바꿉니다.

**자주 쓰는 형태**

```bash
# 잠시 내렸다가 되살리기
kubectl scale deploy/<DEPLOYMENT_NAME> --replicas=0
kubectl scale deploy/<DEPLOYMENT_NAME> --replicas=2
```

**주의**: <Term>HPA</Term>가 걸려 있으면 HPA가 파드 수를 다시 바꿉니다.

</details>

<details className="command">
<summary>`kubectl delete <RESOURCE> <NAME>`</summary>

자원을 지웁니다. <Term>파드</Term>는 정상 종료할 시간을 기본 30초 줍니다. Deployment가 관리하는 파드를 지우면 새 파드가 바로 뜨므로 앱을 내리려면 Deployment를 지우거나 0개로 줄입니다.

**사용 목적**: 멎은 파드를 새로 띄우거나 `apply`로 올린 자원을 걷어 냅니다.

**대표 옵션**

- `-f`, `--filename`: 파일에 적힌 자원을 모두 지웁니다.
- `-l`, `--selector`: label이 맞는 자원을 모두 지웁니다.
- `--field-selector`: 상태 같은 필드 값으로 추려 지웁니다.
- `--grace-period`: 정상 종료를 기다릴 시간(초)입니다.
- `--force`: 종료를 확인하지 않고 목록에서 바로 지웁니다. `--grace-period=0`과 함께 씁니다.
- `--dry-run=client`: 지우지 않고 대상만 보여 줍니다.
- `--ignore-not-found`: 없어도 오류를 내지 않습니다.

**자주 쓰는 형태**

```bash
# 무엇이 지워지는지 먼저 보기
kubectl delete -f <FILE> --dry-run=client

# 실패로 끝난 파드 한꺼번에 지우기
kubectl delete pods --field-selector=status.phase=Failed

# 노드가 죽어 Terminating에서 멈춘 파드를 마지막으로 강제 삭제
kubectl delete pod <POD_NAME> --grace-period=0 --force
```

**주의**: Namespace를 지우면 안의 자원이 모두 사라지고 <Term>PVC</Term>를 지우면 데이터도 함께 지워질 수 있습니다. 강제 삭제는 노드에서 프로세스가 계속 돌 수 있어 StatefulSet에는 특히 조심합니다.

</details>

### 설정과 비밀값

<details className="command">
<summary>`kubectl create configmap <CONFIGMAP_NAME> --from-file=<FILE>`</summary>

파일이나 값으로 <Term>ConfigMap</Term>을 만듭니다. 파일로 만들면 파일 이름이 key가 되고 내용이 값이 됩니다. 이미 있으면 실패하므로 갱신할 때는 YAML로 뽑아 `apply`에 넘깁니다.

**사용 목적**: 설정 파일을 YAML로 옮겨 적지 않고 그대로 올립니다.

**대표 옵션**

- `--from-file`: 파일이나 폴더를 넣습니다. `<KEY>=<FILE>`로 key 이름을 바꿀 수 있습니다.
- `--from-literal`: 값을 직접 적습니다.
- `--from-env-file`: `이름=값` 줄로 된 파일을 key마다 나눠 넣습니다.
- `--dry-run=client`: 만들지 않고 결과만 출력합니다. `-o yaml`과 함께 씁니다.

**자주 쓰는 형태**

```bash
# 새로 만들거나 이미 있으면 갱신하기
kubectl create configmap <CONFIGMAP_NAME> --from-file=<FILE> \
  --dry-run=client -o yaml | kubectl apply -f -
```

**주의**: 환경 변수로 넣은 값은 파드를 다시 띄워야 바뀝니다. 갱신한 뒤 `rollout restart`를 합니다.

</details>

<details className="command">
<summary>`kubectl create secret generic <SECRET_NAME> --from-literal=<KEY>=<VALUE>`</summary>

비밀번호나 토큰을 담는 Secret을 만듭니다. `generic`은 일반 값, `docker-registry`는 레지스트리 로그인 정보, `tls`는 인증서용입니다.

**사용 목적**: 비밀번호를 git에 올리는 YAML에 적지 않고 클러스터에 넣습니다. 비공개 이미지를 받다가 `ImagePullBackOff`가 나면 `docker-registry` <Term>Secret</Term>이 필요합니다.

**대표 옵션**

- `--from-literal`: 값을 직접 적습니다. 명령 기록에 남습니다.
- `--from-env-file`: `이름=값` 줄로 된 파일에서 읽습니다. 명령 기록에 값이 남지 않습니다.
- `--from-file`: 파일 내용을 값으로 넣습니다.

**자주 쓰는 형태**

```bash
# 파일로 만들기
kubectl create secret generic <SECRET_NAME> --from-env-file=<FILE>

# 레지스트리 로그인 정보. 파드의 imagePullSecrets에 이 이름을 적는다
kubectl create secret docker-registry <SECRET_NAME> \
  --docker-server=<REGISTRY> --docker-username=<USERNAME> --docker-password="$REGISTRY_TOKEN"

# 인증서
kubectl create secret tls <SECRET_NAME> --cert=<CERT_FILE> --key=<KEY_FILE>
```

</details>

<details className="command">
<summary>`kubectl get secret <SECRET_NAME> -o jsonpath='{.data.<KEY>}' | base64 -d`</summary>

Secret에서 값 하나를 꺼내 읽을 수 있게 풉니다. <Term>base64</Term>는 암호화가 아니라서 조회 권한만 있으면 누구나 풀 수 있습니다.

**사용 목적**: 앱에 들어간 값이 맞는지 확인합니다.

**대표 옵션**

- `-o jsonpath`: 값의 위치를 적습니다. key에 점이 있으면 `\.`로 씁니다.

**자주 쓰는 형태**

```bash
# 어떤 key가 있는지만 보기 (값은 안 나옴)
kubectl describe secret <SECRET_NAME>

# key가 tls.crt일 때
kubectl get secret <SECRET_NAME> -o jsonpath='{.data.tls\.crt}' | base64 -d
```

</details>

### 시나리오: 아이디와 비밀번호를 Secret으로 넣기

앱이 환경 변수 `ID`와 `PW`를 읽어 로그인한다고 합시다. 값은 `ID=testid`, `PW=testpw`입니다. 이 값을 Secret에 담고 <Term>Deployment</Term>에서 `secretRef`로 불러오는 과정을 순서대로 적었습니다. <Term>매니페스트</Term>의 각 칸을 자세히 알고 싶으면 [설정과 비밀값](../../kubernetes/configmap-secret.md)과 [파드와 디플로이먼트](../../kubernetes/pod-deployment.md)를 봅니다.

<details className="command">
<summary>1. Secret 만들기</summary>

명령으로 만드는 방법과 매니페스트로 만드는 방법이 있고 결과는 같습니다. 하나만 고르면 됩니다.

**명령으로 만들기**: 비밀번호가 적힌 YAML이 남지 않아 보통 이쪽을 씁니다.

```bash
kubectl create secret generic <SECRET_NAME> -n <NAMESPACE> \
  --from-literal=ID=testid \
  --from-literal=PW=testpw
```

**매니페스트로 만들기**: `stringData`에는 값을 그대로 적습니다. 저장될 때 base64로 바뀝니다.

```yaml
# secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: <SECRET_NAME>
  namespace: <NAMESPACE>
type: Opaque
stringData:
  ID: testid
  PW: testpw
```

```bash
kubectl apply -f secret.yaml
```

`stringData` 대신 `data`를 쓰면 base64로 바꾼 값을 직접 적어야 합니다.

```yaml
data:
  ID: dGVzdGlk    # testid
  PW: dGVzdHB3    # testpw
```

**주의**

- base64 값을 직접 만들 때는 `printf 'testid' | base64`를 씁니다. `echo testid | base64`는 줄바꿈까지 들어가 `dGVzdGlkCg==`가 되고, 값이 맞아 보이는데도 로그인에 실패합니다.
- 실제 비밀번호가 적힌 `secret.yaml`은 git에 올리지 않습니다. base64도 누구나 풀 수 있습니다.

</details>

<details className="command">
<summary>2. Deployment에서 `secretRef`로 불러오기</summary>

컨테이너의 `envFrom`에 Secret 이름을 적습니다. Secret에 있는 key가 모두 같은 이름의 환경 변수로 들어갑니다.

```yaml
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: <DEPLOYMENT_NAME>
  namespace: <NAMESPACE>        # Secret과 같은 namespace여야 한다
spec:
  replicas: 1
  selector:
    matchLabels:
      app: <APP_NAME>
  template:
    metadata:
      labels:
        app: <APP_NAME>         # 위 matchLabels와 같아야 한다
    spec:
      containers:
        - name: <CONTAINER_NAME>
          image: <IMAGE_NAME>:<TAG>
          envFrom:
            - secretRef:
                name: <SECRET_NAME>   # 1번에서 만든 Secret
```

```bash
kubectl apply -f deployment.yaml
kubectl rollout status deploy/<DEPLOYMENT_NAME> -n <NAMESPACE>
```

앱에서는 평소처럼 환경 변수로 읽습니다. Python이면 `os.environ["ID"]`가 `testid`입니다.

</details>

<details className="command">
<summary>3. 값이 들어갔는지 확인하기</summary>

파드 안에서 환경 변수를 출력해 봅니다.

```bash
kubectl exec deploy/<DEPLOYMENT_NAME> -n <NAMESPACE> -- printenv ID PW
# testid
# testpw
```

원하는 결과가 아니면 아래에서 찾습니다.

| 증상 | 원인 | 확인할 것 |
| --- | --- | --- |
| 파드가 `CreateContainerConfigError`에 멈춤 | Secret이 없거나 이름이 틀렸거나 다른 namespace에 있음 | `kubectl get secret -n <NAMESPACE>` |
| 파드는 떴는데 환경 변수가 없음 | Secret의 key 이름이 다름 (`PW` 대신 `PASSWORD` 등) | `kubectl describe secret <SECRET_NAME> -n <NAMESPACE>` |
| 환경 변수는 있는데 옛 값임 | Secret을 바꾼 뒤 파드를 다시 띄우지 않음 | 4번의 `rollout restart` |

</details>

<details className="command">
<summary>4. 비밀번호 바꾸기</summary>

`PW`를 `testpw2`로 바꾸는 예입니다. `create`는 이미 있는 Secret에 쓰면 실패하므로 YAML로 뽑아 `apply`에 넘깁니다. 이때 바꾸지 않는 `ID`도 함께 적습니다. 환경 변수는 컨테이너가 시작할 때 한 번만 들어가므로 파드도 다시 띄웁니다.

```bash
kubectl create secret generic <SECRET_NAME> -n <NAMESPACE> \
  --from-literal=ID=testid \
  --from-literal=PW=testpw2 \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl rollout restart deploy/<DEPLOYMENT_NAME> -n <NAMESPACE>
```

</details>

<details className="command">
<summary>앱이 읽는 이름이 다를 때: `secretKeyRef`</summary>

Secret의 key는 `ID`, `PW`인데 앱은 `DB_USERNAME`, `DB_PASSWORD`를 읽는 경우입니다. `envFrom` 대신 `env`에 하나씩 적으면 이름을 바꿔 넣을 수 있습니다. Secret에서 일부 값만 넣고 싶을 때도 씁니다.

```yaml
          env:
            - name: DB_USERNAME         # 앱이 읽는 이름
              valueFrom:
                secretKeyRef:
                  name: <SECRET_NAME>
                  key: ID               # Secret 안의 key
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: <SECRET_NAME>
                  key: PW
```

`secretRef`와 달리 적어 둔 key가 Secret에 없으면 파드가 `CreateContainerConfigError`로 멈춥니다. key 이름을 잘못 적은 것을 바로 알 수 있습니다.

</details>

## 문제가 생겼을 때

### 파드가 안 뜰 때

STATUS별 원인과 할 일은 [트러블슈팅](./troubleshooting.md)에, 이미지를 못 받거나 옛 이미지가 도는 문제는 [이미지 배포 시나리오](./image-scenarios.md#안-될-때)에 정리했습니다.

<details className="command">
<summary>`kubectl describe <RESOURCE> <NAME>`</summary>

자원의 설정, 현재 상태, <Term k="Events">이벤트</Term>를 사람이 읽기 좋게 풀어 줍니다. <Term>파드</Term>라면 맨 아래 Events에 이미지를 못 받았거나 배치할 <Term>노드</Term>가 없다는 원인이 나옵니다. `Last State`에는 직전에 죽은 원인과 종료 코드가 있습니다.

**사용 목적**: `Pending`, `ImagePullBackOff`, `CrashLoopBackOff`가 보이면 바로 칩니다. 파드 말고 노드, Service, PVC에도 씁니다.

**대표 옵션**

- `-l`, `--selector`: label이 맞는 자원을 모두 보여 줍니다.
- `--show-events`: 이벤트를 보일지 정합니다. 기본값은 `true`입니다.

**자주 쓰는 형태**

```bash
kubectl describe pod <POD_NAME> -n <NAMESPACE>
```

</details>

<details className="command">
<summary>`kubectl get events --sort-by=.lastTimestamp`</summary>

<Term>namespace</Term>에서 일어난 일을 시간순으로 보여 줍니다. 이미지 받기, 배치 실패, <Term>health check</Term> 실패, 강제 종료가 기록됩니다. 기본 설정에서는 1시간만 남습니다.

**사용 목적**: 파드 하나가 아니라 전체에 무슨 일이 있었는지 봅니다. 기록이 금방 사라지니 장애가 나면 먼저 확인합니다.

**대표 옵션**

- `--sort-by`: 정렬 기준입니다. 주지 않으면 시간순으로 나오지 않습니다.
- `--field-selector`: 조건으로 추립니다. `type=Warning`을 자주 씁니다.
- `-A`, `--all-namespaces`: 모든 namespace를 봅니다.
- `-w`, `--watch`: 새 이벤트를 계속 보여 줍니다.

**자주 쓰는 형태**

```bash
# 경고만 보기
kubectl get events -n <NAMESPACE> --field-selector type=Warning --sort-by=.lastTimestamp

# 파드 하나의 이벤트만 보기
kubectl events --for pod/<POD_NAME>
```

</details>

<details className="command">
<summary>`kubectl get pvc`</summary>

볼륨 요청(<Term>PVC</Term>)의 상태, 용량, 접근 방식, <Term>StorageClass</Term>를 보여 줍니다. `Bound`면 실제 볼륨과 연결된 것이고 `Pending`이면 맞는 볼륨을 찾지 못했거나 파드가 뜨기를 기다리는 것입니다.

**사용 목적**: 파드가 `Pending`일 때 볼륨 때문인지 확인합니다.

**대표 옵션**

- `-A`, `--all-namespaces`: 모든 namespace를 봅니다.

**자주 쓰는 형태**

```bash
# 연결되지 않는 이유 보기
kubectl describe pvc <PVC_NAME>
```

</details>

### 떠 있는데 이상할 때

<details className="command">
<summary>`kubectl exec -it <POD_NAME> -- <COMMAND>`</summary>

돌고 있는 컨테이너 안에서 명령을 실행합니다. `--` 뒤가 컨테이너에서 실행할 명령입니다. `deploy/<DEPLOYMENT_NAME>`으로도 쓸 수 있습니다.

**사용 목적**: 마운트한 파일, <Term k="환경변수">환경 변수</Term>, 네트워크를 직접 확인합니다.

**대표 옵션**

- `-i`, `--stdin`: 입력을 받을 수 있게 합니다.
- `-t`, `--tty`: 터미널을 붙입니다.
- `-c`, `--container`: 컨테이너가 여러 개일 때 하나를 고릅니다.

**자주 쓰는 형태**

```bash
# 셸 열기. bash가 없으면 sh
kubectl exec -it deploy/<DEPLOYMENT_NAME> -- bash

# ConfigMap과 Secret 값이 환경 변수로 들어갔는지 보기
kubectl exec <POD_NAME> -- env
```

**주의**: 안에서 고친 파일은 파드가 새로 뜨면 사라집니다.

</details>

<details className="command">
<summary>`kubectl top pods`</summary>

파드의 CPU와 메모리 현재 사용량을 보여 줍니다. CPU `250m`은 코어의 4분의 1입니다. 클러스터에 <Term>metrics-server</Term>가 있어야 합니다.

**사용 목적**: 메모리를 많이 쓰는 파드를 찾고 <Term>requests</Term>와 <Term>limits</Term>를 정할 때 참고합니다.

**대표 옵션**

- `--containers`: 컨테이너별로 나눠 보여 줍니다.
- `--sort-by`: `cpu`나 `memory`로 정렬합니다.
- `-A`, `--all-namespaces`: 모든 namespace를 봅니다.
- `-l`, `--selector`: label이 맞는 파드만 봅니다.

**자주 쓰는 형태**

```bash
# 메모리를 많이 쓰는 순서로 보기
kubectl top pods -A --containers --sort-by=memory

# 노드별 사용량 보기
kubectl top nodes
```

</details>

<details className="command">
<summary>`kubectl debug -it <POD_NAME> --image=<DEBUG_IMAGE> --target=<CONTAINER_NAME>`</summary>

돌고 있는 파드에 진단용 컨테이너를 붙입니다. 네트워크를 함께 쓰고 `--target`을 주면 앱 컨테이너의 프로세스도 보입니다. 붙인 컨테이너는 파드를 지울 때까지 목록에 남습니다.

**사용 목적**: 셸이나 `curl`이 없는 이미지를 살펴봅니다. 뜨자마자 죽는 파드는 복사본을 만들어 들어갑니다.

**대표 옵션**

- `--image`: 붙일 진단용 이미지입니다. `busybox`, `nicolaka/netshoot`을 많이 씁니다.
- `--target`: 프로세스를 함께 볼 컨테이너입니다.
- `--copy-to`: 원래 파드 대신 복사본을 만들어 띄웁니다.
- `-c`, `--container`: 복사본에서 명령을 바꿀 컨테이너입니다.
- `--profile`: 권한 수준을 정합니다. 예: `general`, `netadmin`, `sysadmin`

**자주 쓰는 형태**

```bash
# 돌고 있는 파드에 붙기
kubectl debug -it <POD_NAME> --image=nicolaka/netshoot --target=<CONTAINER_NAME>

# 뜨자마자 죽는 파드: 시작 명령을 셸로 바꾼 복사본 띄우기
kubectl debug <POD_NAME> -it --copy-to=<DEBUG_POD_NAME> -c <CONTAINER_NAME> -- sh
kubectl delete pod <DEBUG_POD_NAME>
```

</details>

### 접속이 안 될 때

<details className="command">
<summary>`kubectl get svc,ingress`</summary>

Service의 종류와 클러스터 IP, 포트를 보여 주고 Ingress의 도메인과 주소를 함께 보여 줍니다. EXTERNAL-IP가 `<pending>`이면 외부 주소를 아직 받지 못한 것입니다.

**사용 목적**: 다른 앱에서 부를 주소와 밖에서 들어오는 도메인을 확인합니다.

**대표 옵션**

- `-o wide`: Service가 파드를 찾는 selector를 함께 보여 줍니다.

**자주 쓰는 형태**

```bash
# 도메인과 경로가 어느 Service로 이어지는지 보기
kubectl describe ingress <INGRESS_NAME>
```

</details>

<details className="command">
<summary>`kubectl get endpointslices -l kubernetes.io/service-name=<SERVICE_NAME>`</summary>

Service 뒤에 실제로 연결된 <Term>파드</Term> IP와 포트를 보여 줍니다. 비어 있으면 Service의 <Term>selector</Term>와 파드의 label이 다른 것입니다.

**사용 목적**: Service로 접속이 안 될 때 Service와 파드가 이어져 있는지 확인합니다.

**대표 옵션**

- `-l`, `--selector`: Service 이름으로 추립니다.
- `-o yaml`: 파드마다 준비 상태까지 봅니다.

**자주 쓰는 형태**

```bash
# Service의 selector와 파드 label 비교하기
kubectl get svc <SERVICE_NAME> -o jsonpath='{.spec.selector}'
kubectl get pods --show-labels
```

</details>

<details className="command">
<summary>`kubectl run <POD_NAME> --rm -it --restart=Never --image=<IMAGE_NAME> -- <COMMAND>`</summary>

파드 하나를 바로 띄웁니다. `--rm -it --restart=Never`를 함께 쓰면 명령이 끝난 뒤 파드가 지워지는 일회용이 됩니다.

**사용 목적**: 클러스터 안에서 요청을 보내 봅니다. 안에서는 되는데 밖에서 안 되면 앱이 아니라 <Term>Ingress</Term> 같은 바깥 경로가 문제입니다.

**대표 옵션**

- `--image`: 띄울 이미지입니다.
- `--rm`: 끝나면 파드를 지웁니다.
- `--restart=Never`: 끝난 뒤 다시 띄우지 않습니다.
- `--command`: `--` 뒤를 인자가 아니라 실행할 명령으로 봅니다.
- `--env`: 환경 변수를 넣습니다.

**자주 쓰는 형태**

```bash
# 클러스터 안에서 API 불러 보기
kubectl run tmp --rm -it --restart=Never --image=curlimages/curl --command -- \
  curl -sv http://<SERVICE_NAME>.<NAMESPACE>:<SERVICE_PORT>/health

# 클러스터 DNS가 이름을 찾는지 보기
kubectl run tmp --rm -it --restart=Never --image=busybox:1.36 -- \
  nslookup <SERVICE_NAME>.<NAMESPACE>.svc.cluster.local
```

</details>

### 노드나 클러스터가 이상할 때

<details className="command">
<summary>`kubectl get nodes`</summary>

<Term>노드</Term>의 상태, 역할, 버전을 보여 줍니다. `NotReady`는 노드와 연락이 안 되거나 이상이 있는 것이고 `SchedulingDisabled`는 새 파드를 받지 않게 막아 둔 것입니다.

**사용 목적**: 파드 여러 개가 한꺼번에 이상할 때 노드 문제인지 봅니다.

**대표 옵션**

- `-o wide`: IP, 운영체제, 컨테이너 런타임을 함께 보여 줍니다.
- `--show-labels`: 노드에 붙은 label을 보여 줍니다.
- `-L`, `--label-columns`: 지정한 label을 칸으로 보여 줍니다.

**자주 쓰는 형태**

```bash
kubectl get nodes -o wide
```

</details>

<details className="command">
<summary>`kubectl describe node <NODE_NAME>`</summary>

노드의 상태 조건, <Term>taint</Term>, 떠 있는 파드, 예약된 자원 합계를 보여 줍니다. `Allocated resources`는 실제 사용량이 아니라 파드들이 적어 낸 requests의 합계입니다.

**사용 목적**: `Insufficient cpu`로 파드가 못 뜰 때 자리가 얼마나 남았는지 봅니다. 실제로는 한가해도 requests가 꽉 차면 배치되지 않습니다.

**자주 쓰는 형태**

```bash
# 예약된 자원 부분만 보기
kubectl describe node <NODE_NAME> | grep -A 10 "Allocated resources"
```

</details>

<details className="command">
<summary>`kubectl get daemonset -A`</summary>

노드마다 하나씩 띄우는 <Term>DaemonSet</Term>을 모두 보여 줍니다. 줄여서 `ds`라고 씁니다. 로그 수집기, 노드 모니터링, 네트워크 플러그인이 대부분 이 방식이라 `kube-system`에 많이 보입니다. DESIRED는 떠야 할 노드 수, CURRENT는 만들어진 파드 수, READY는 준비된 파드 수, UP-TO-DATE는 새 버전으로 바뀐 노드 수입니다.

**사용 목적**: 노드마다 있어야 할 프로그램이 빠진 노드가 없는지 봅니다. READY가 DESIRED보다 작으면 어느 노드인지 찾아야 합니다.

**대표 옵션**

- `-o wide`: 이미지와 selector까지 보여 줍니다.
- `-n <NAMESPACE>`: 한 namespace만 봅니다.

**자주 쓰는 형태**

```bash
kubectl get ds -A

# 어느 노드에 떠 있는지 노드 이름과 함께 보기
kubectl get pods -n <NAMESPACE> -l <LABEL_KEY>=<LABEL_VALUE> -o wide
```

빠진 노드를 찾는 법은 [트러블슈팅](./troubleshooting.md#일부-노드에만-안-뜸)에 있습니다.

</details>

<details className="command">
<summary>`kubectl cluster-info`</summary>

<Term>API 서버</Term>와 <Term>클러스터</Term> DNS의 주소를 보여 줍니다. 접속이 안 되면 여기서 바로 오류가 납니다.

**사용 목적**: 클러스터에 접속이 되는지, VPN이 끊기지 않았는지 빠르게 확인합니다.

**자주 쓰는 형태**

```bash
kubectl cluster-info

# client와 server 버전 보기
kubectl version
```

</details>

<details className="command">
<summary>`kubectl auth can-i <VERB> <RESOURCE>`</summary>

지금 계정으로 그 일을 할 수 있는지 `yes`나 `no`로 답합니다. 동작은 `get`, `list`, `create`, `delete`처럼 적습니다.

**사용 목적**: `Forbidden` 오류가 날 때 권한부터 확인합니다. 앱이 쓰는 <Term>ServiceAccount</Term>의 권한도 볼 수 있습니다.

**대표 옵션**

- `--list`: 가진 권한을 모두 보여 줍니다.
- `--as`: 다른 계정이 되어 확인합니다.
- `-A`, `--all-namespaces`: 모든 namespace에 대한 권한인지 봅니다.

**자주 쓰는 형태**

```bash
kubectl auth can-i create deployments -n <NAMESPACE>

# 파드가 쓰는 ServiceAccount의 권한 보기
kubectl auth can-i get secrets --as=system:serviceaccount:<NAMESPACE>:<SERVICE_ACCOUNT>
```

</details>

## 가끔 쓰는 명령어

### 실행 중인 자원 고치기

<details className="command">
<summary>`kubectl set env deploy/<DEPLOYMENT_NAME> <KEY>=<VALUE>`</summary>

<Term k="환경변수">환경 변수</Term>를 바꾸고 파드를 새로 띄웁니다. 이름 뒤에 `-`를 붙이면 그 변수를 지웁니다.

**사용 목적**: 문제를 살펴볼 때 로그 수준 같은 값을 잠깐 바꿉니다.

**대표 옵션**

- `--list`: 바꾸지 않고 지금 값만 보여 줍니다.
- `--from`: ConfigMap이나 Secret의 값을 모두 가져옵니다. 예: `configmap/<CONFIGMAP_NAME>`
- `-c`, `--containers`: 바꿀 컨테이너를 고릅니다.

**자주 쓰는 형태**

```bash
# 지금 값 보기
kubectl set env deploy/<DEPLOYMENT_NAME> --list

# 넣기와 지우기
kubectl set env deploy/<DEPLOYMENT_NAME> LOG_LEVEL=debug
kubectl set env deploy/<DEPLOYMENT_NAME> LOG_LEVEL-
```

</details>

<details className="command">
<summary>`kubectl edit <RESOURCE> <NAME>`</summary>

클러스터에 있는 매니페스트를 편집기로 열고 저장하면 바로 반영합니다. 형식이 틀리면 저장되지 않고 오류와 함께 다시 열립니다.

**사용 목적**: 개발 환경에서 값을 잠깐 바꿔 봅니다.

**대표 옵션**

- `-o`: 여는 형식입니다. 기본은 `yaml`입니다.

**자주 쓰는 형태**

```bash
# 편집기를 정해서 열기
KUBE_EDITOR=nano kubectl edit deploy <DEPLOYMENT_NAME>
```

**주의**: git에 기록이 남지 않습니다. 운영에서는 파일을 고쳐 `apply`합니다.

</details>

<details className="command">
<summary>`kubectl patch <RESOURCE> <NAME> -p '<PATCH>'`</summary>

자원의 일부만 고칩니다. 바꿀 부분만 JSON이나 YAML로 적습니다. 편집기를 열지 않아 스크립트에 넣기 좋습니다.

**사용 목적**: 값 하나를 자동으로 바꾸거나 `edit`를 쓸 수 없는 곳에서 고칩니다.

**대표 옵션**

- `-p`, `--patch`: 바꿀 내용입니다.
- `--type`: 합치는 방식입니다. 기본 `strategic`은 컨테이너 목록을 이름으로 맞춰 고칩니다. `merge`는 목록을 통째로 바꾸고 `json`은 경로를 직접 적습니다.
- `--patch-file`: 내용을 파일에서 읽습니다.

**자주 쓰는 형태**

```bash
kubectl patch deploy <DEPLOYMENT_NAME> -p '{"spec":{"replicas":3}}'

# 경로를 직접 적어 첫 번째 컨테이너의 메모리 상한 바꾸기
kubectl patch deploy <DEPLOYMENT_NAME> --type=json \
  -p '[{"op":"replace","path":"/spec/template/spec/containers/0/resources/limits/memory","value":"2Gi"}]'
```

</details>

<details className="command">
<summary>`kubectl label <RESOURCE> <NAME> <KEY>=<VALUE>`</summary>

자원에 <Term>label</Term>을 붙입니다. <Term>Service</Term>와 Deployment는 label로 파드를 찾으므로 label을 바꾸면 연결도 바뀝니다. 이름 뒤에 `-`를 붙이면 지웁니다.

**사용 목적**: 노드에 용도를 표시하거나 이상한 파드를 Service에서 떼어 냅니다. 떼어 낸 자리는 Deployment가 새 파드로 채웁니다.

**대표 옵션**

- `--overwrite`: 이미 있는 label의 값을 바꿉니다.
- `-l`, `--selector`: label이 맞는 자원에 한꺼번에 붙입니다.

**자주 쓰는 형태**

```bash
# 노드에 표시하기
kubectl label node <NODE_NAME> <KEY>=<VALUE>

# 문제 있는 파드를 서비스에서 떼어 내 조사하기
kubectl label pod <POD_NAME> app=debug --overwrite
```

</details>

<details className="command">
<summary>`kubectl cp <NAMESPACE>/<POD_NAME>:<CONTAINER_PATH> <LOCAL_PATH>`</summary>

파드와 내 PC 사이에서 파일이나 폴더를 복사합니다. 앞뒤를 바꾸면 내 파일을 파드에 넣습니다. 컨테이너 안에 `tar`가 있어야 합니다.

**사용 목적**: 덤프나 로그 파일을 꺼내 봅니다.

**대표 옵션**

- `-c`, `--container`: 컨테이너가 여러 개일 때 하나를 고릅니다.
- `--retries`: 큰 파일을 받다가 끊기면 다시 시도할 횟수입니다.

**자주 쓰는 형태**

```bash
kubectl cp <NAMESPACE>/<POD_NAME>:<CONTAINER_PATH> <LOCAL_PATH> -c <CONTAINER_NAME>
```

</details>

<details className="command">
<summary>`kubectl wait --for=condition=<CONDITION> <RESOURCE>/<NAME>`</summary>

자원이 원하는 상태가 될 때까지 기다립니다. 시간 안에 안 되면 오류로 끝납니다.

**사용 목적**: 스크립트에서 앱이 뜬 다음에 테스트를 시작하거나 Job이 끝난 다음에 다음 단계로 넘어가게 합니다.

**대표 옵션**

- `--for`: 기다릴 조건입니다. `condition=Available`, `condition=Complete`, `delete`를 자주 씁니다.
- `--timeout`: 기다릴 시간입니다. 기본값은 30초입니다.
- `-l`, `--selector`: label이 맞는 자원을 모두 기다립니다.

**자주 쓰는 형태**

```bash
kubectl wait --for=condition=Available deploy/<DEPLOYMENT_NAME> --timeout=120s
kubectl wait --for=condition=Complete job/<JOB_NAME> --timeout=10m
```

</details>

<details className="command">
<summary>`kubectl get hpa`</summary>

자동 확장(HPA) 설정의 현재 지표와 목표, 최소·최대·현재 파드 수를 보여 줍니다. TARGETS의 `80%/50%`는 현재 80%, 목표 50%입니다. `<unknown>`이면 지표를 못 받고 있는 것입니다.

**사용 목적**: 파드가 왜 늘었는지, 왜 늘지 않는지 봅니다.

**대표 옵션**

- `-w`, `--watch`: 값이 바뀔 때마다 보여 줍니다.

**자주 쓰는 형태**

```bash
# 늘리지 못한 이유 보기
kubectl describe hpa <HPA_NAME>
```

</details>

<details className="command">
<summary>`kubectl rollout restart ds/<DAEMONSET_NAME>`</summary>

DaemonSet의 파드를 노드마다 차례로 새로 띄웁니다. 기본값은 한 번에 노드 하나씩입니다. `rollout`의 `status`, `history`, `undo`도 Deployment와 똑같이 씁니다.

**사용 목적**: 로그 수집기나 모니터링 에이전트의 설정(<Term>ConfigMap</Term>)을 바꾼 뒤 반영합니다.

**자주 쓰는 형태**

```bash
kubectl rollout restart ds/<DAEMONSET_NAME> -n <NAMESPACE>
kubectl rollout status ds/<DAEMONSET_NAME> -n <NAMESPACE>

# 한 노드만 다시 띄우기. 지우면 그 노드에 새로 뜬다
kubectl delete pod <POD_NAME> -n <NAMESPACE>
```

**주의**

- `kubectl scale`은 쓸 수 없습니다. 개수는 노드 수가 정합니다.
- 네트워크 플러그인(`calico-node`, `cilium` 등)을 재시작하면 그 노드의 통신이 잠시 끊길 수 있습니다. 운영 중이면 한가한 시간에 합니다.
- 업데이트 방식이 `OnDelete`면 재시작 명령을 쳐도 바뀌지 않습니다. 파드를 직접 지워야 합니다.

</details>

### Job과 CronJob

<details className="command">
<summary>`kubectl get cronjobs,jobs`</summary>

<Term>CronJob</Term>의 일정, 멈춤 여부, 마지막 실행 시각과 <Term>Job</Term>의 완료 여부를 보여 줍니다. COMPLETIONS가 `0/1`이면 아직 돌고 있거나 실패한 것입니다.

**사용 목적**: 밤에 돌아야 할 배치가 실제로 돌았는지 확인합니다.

**자주 쓰는 형태**

```bash
# 최근 Job을 시간순으로 보기
kubectl get jobs --sort-by=.metadata.creationTimestamp

# 배치 로그 보기
kubectl logs job/<JOB_NAME> -f
```

</details>

<details className="command">
<summary>`kubectl create job <JOB_NAME> --from=cronjob/<CRONJOB_NAME>`</summary>

CronJob의 설정으로 Job을 지금 한 번 실행합니다. 원래 일정에는 영향이 없습니다.

**사용 목적**: 예약 시각을 기다리지 않고 배치를 시험하거나 실패한 작업을 다시 돌립니다.

**대표 옵션**

- `--from`: 설정을 가져올 CronJob입니다.
- `--image`: CronJob 없이 이미지로 바로 Job을 만들 때 씁니다.

**자주 쓰는 형태**

```bash
kubectl create job <CRONJOB_NAME>-manual --from=cronjob/<CRONJOB_NAME>
```

</details>

<details className="command">
<summary>`kubectl patch cronjob <CRONJOB_NAME> -p '{"spec":{"suspend":true}}'`</summary>

CronJob을 지우지 않고 새 실행만 멈춥니다. `false`로 바꾸면 다시 돕니다. 이미 돌고 있는 Job은 멈추지 않습니다.

**사용 목적**: 점검하는 동안 배치가 끼어들지 않게 합니다.

**자주 쓰는 형태**

```bash
# 다시 켜기
kubectl patch cronjob <CRONJOB_NAME> -p '{"spec":{"suspend":false}}'
```

</details>

### 노드 점검

<details className="command">
<summary>`kubectl cordon <NODE_NAME>`</summary>

노드에 새 파드가 배치되지 않게 막습니다. 이미 떠 있는 파드는 그대로 둡니다.

**사용 목적**: 이상한 노드를 잠시 배치 대상에서 뺍니다.

**대표 옵션**

- `-l`, `--selector`: label이 맞는 노드를 한꺼번에 막습니다.

**자주 쓰는 형태**

```bash
kubectl cordon <NODE_NAME>

# 다시 풀기
kubectl uncordon <NODE_NAME>
```

</details>

<details className="command">
<summary>`kubectl drain <NODE_NAME>`</summary>

노드를 막고 떠 있던 파드를 내보냅니다. Deployment처럼 관리하는 주체가 있는 파드는 다른 노드에 다시 뜹니다. <Term>PodDisruptionBudget</Term>이 있으면 그 한도를 지키며 기다립니다.

**사용 목적**: 노드를 재부팅하거나 업그레이드하기 전에 비웁니다.

**대표 옵션**

- `--ignore-daemonsets`: <Term>DaemonSet</Term> 파드는 두고 진행합니다. 대부분의 클러스터에서 필요합니다.
- `--delete-emptydir-data`: `emptyDir`을 쓰는 파드도 내보냅니다. 그 안의 데이터는 지워집니다.
- `--force`: 관리하는 주체가 없는 파드도 지웁니다. 이런 파드는 다시 뜨지 않습니다.
- `--timeout`: 기다릴 시간을 정합니다.
- `--dry-run=server`: 어떤 파드가 나가는지 미리 봅니다.

**자주 쓰는 형태**

```bash
kubectl drain <NODE_NAME> --ignore-daemonsets --delete-emptydir-data --timeout=5m
# 작업이 끝나면
kubectl uncordon <NODE_NAME>
```

</details>

### 필드와 자원 이름 찾기

<details className="command">
<summary>`kubectl explain <RESOURCE>.<FIELD>`</summary>

매니페스트 필드의 뜻과 자료형을 보여 줍니다. 접속한 클러스터의 버전에 맞는 설명이 나옵니다. 설치한 <Term>CRD</Term>에도 쓸 수 있습니다.

**사용 목적**: YAML을 쓰다가 필드 이름이나 위치가 헷갈릴 때 찾습니다.

**대표 옵션**

- `--recursive`: 하위 필드 이름을 모두 펼칩니다.
- `--api-version`: 볼 API 버전을 정합니다.

**자주 쓰는 형태**

```bash
kubectl explain deployment.spec.strategy

# probe에 어떤 필드가 있는지 한꺼번에 보기
kubectl explain pod.spec.containers.livenessProbe --recursive
```

</details>

<details className="command">
<summary>`kubectl api-resources`</summary>

클러스터가 아는 자원 종류와 줄임말, API 버전을 보여 줍니다. NAMESPACED가 `false`면 <Term>namespace</Term>에 속하지 않는 자원입니다.

**사용 목적**: `deploy`, `svc`, `cm` 같은 줄임말을 찾거나 Argo CD 같은 도구가 추가한 자원을 확인합니다.

**대표 옵션**

- `--api-group`: 그룹으로 추립니다. 예: `argoproj.io`
- `--namespaced`: namespace에 속하는지로 추립니다.
- `-o name`: 이름만 출력합니다.

**자주 쓰는 형태**

```bash
kubectl api-resources --api-group=argoproj.io
```

</details>
