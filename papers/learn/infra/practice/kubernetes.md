---
title: Kubernetes
sidebar_position: 2
mdx:
  format: mdx
---

실무에서 자주 쓰는 `kubectl` 명령어입니다. 명령어를 누르면 설명과 사용 목적이 펼쳐집니다. 예제의 `ingest-api`는 앱 이름, `rag`는 namespace 이름이니 내 것으로 바꿔 씁니다. 파드 상태별로 원인을 좁히는 순서는 [장애 확인](../kubernetes/troubleshooting.md)에 있습니다.

## 접속 대상 확인

<details className="command">
<summary>`kubectl config get-contexts`</summary>

**설명**: 접속할 수 있는 클러스터 목록을 보여 줍니다. 별표가 붙은 것이 지금 쓰는 context입니다.

**사용 목적**: 명령을 치기 전에 개발 클러스터인지 운영 클러스터인지 확인합니다.

</details>

<details className="command">
<summary>`kubectl config use-context dev`</summary>

**설명**: 이후 명령을 보낼 클러스터를 바꿉니다.

**사용 목적**: 개발과 운영 클러스터를 오갑니다. 한 번만 다른 곳에 보내려면 명령 뒤에 `--context prod`를 붙입니다.

</details>

<details className="command">
<summary>`kubectl config set-context --current --namespace=rag`</summary>

**설명**: 지금 context의 기본 namespace를 바꿉니다.

**사용 목적**: 한 namespace에서 오래 작업할 때 매번 `-n rag`를 붙이지 않아도 됩니다. 이 페이지의 예는 이렇게 설정했다고 보고 `-n`을 생략합니다.

</details>

<details className="command">
<summary>`kubectl cluster-info`</summary>

**설명**: API 서버 주소를 보여 줍니다.

**사용 목적**: 클러스터에 접속이 되는지 빠르게 확인합니다.

</details>

<details className="command">
<summary>`kubectl get namespaces`</summary>

**설명**: namespace 목록을 보여 줍니다. 줄여서 `kubectl get ns`로 씁니다.

**사용 목적**: 처음 접속한 클러스터에 무엇이 나뉘어 있는지 봅니다.

</details>

## 상태 보기

<details className="command">
<summary>`kubectl get pods -o wide`</summary>

**설명**: 파드 상태에 IP와 떠 있는 노드까지 보여 줍니다.

**사용 목적**: 가장 자주 쓰는 명령입니다. READY, STATUS, RESTARTS 칸으로 문제 있는 파드를 찾습니다.

</details>

<details className="command">
<summary>`kubectl get pods -A`</summary>

**설명**: 모든 namespace의 파드를 보여 줍니다.

**사용 목적**: 클러스터 전체를 훑거나 파드가 어느 namespace에 있는지 모를 때 씁니다.

</details>

<details className="command">
<summary>`kubectl get pods -w`</summary>

**설명**: 상태가 바뀔 때마다 새 줄을 출력합니다.

**사용 목적**: 배포 중에 새 파드가 뜨고 옛 파드가 내려가는 과정을 지켜봅니다.

</details>

<details className="command">
<summary>`kubectl get pods -l app=ingest-api`</summary>

**설명**: label이 맞는 파드만 보여 줍니다. label을 모르면 `--show-labels`를 붙여 봅니다.

**사용 목적**: 파드가 많은 namespace에서 앱 하나만 추립니다.

</details>

<details className="command">
<summary>`kubectl get all`</summary>

**설명**: 파드, Service, Deployment, ReplicaSet, Job 같은 주요 자원을 한 번에 보여 줍니다.

**사용 목적**: namespace에 무엇이 떠 있는지 훑어봅니다. 이름과 달리 ConfigMap, Secret, PVC, Ingress는 나오지 않습니다.

</details>

<details className="command">
<summary>`kubectl get deploy,svc,ingress,pvc,cm`</summary>

**설명**: 보고 싶은 자원을 쉼표로 이어 한 번에 봅니다.

**사용 목적**: `get all`에서 빠지는 자원까지 함께 확인합니다.

</details>

<details className="command">
<summary>`kubectl get deploy ingest-api -o yaml`</summary>

**설명**: 클러스터에 실제로 저장된 매니페스트를 출력합니다.

**사용 목적**: git에 있는 파일과 실제 상태가 같은지 확인합니다.

</details>

<details className="command">
<summary>`kubectl get pods -o custom-columns='NAME:.metadata.name,IMAGE:.spec.containers[*].image'`</summary>

**설명**: 원하는 값만 골라 표로 만듭니다.

**사용 목적**: 파드마다 어떤 이미지 tag로 떠 있는지 한눈에 봅니다.

</details>

<details className="command">
<summary>`kubectl get pods --sort-by='.status.containerStatuses[0].restartCount'`</summary>

**설명**: 첫 번째 컨테이너의 재시작 횟수 순서로 정렬합니다. 많은 것이 맨 아래에 나옵니다.

**사용 목적**: 자꾸 죽는 파드를 찾습니다.

</details>

<details className="command">
<summary>`kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded`</summary>

**설명**: 실행 중이거나 정상 종료한 파드를 빼고 보여 줍니다.

**사용 목적**: `Pending`이나 `Failed`인 파드를 클러스터 전체에서 찾습니다. `CrashLoopBackOff`는 phase가 대개 `Running`이라 여기에 안 나오니 RESTARTS 칸으로 따로 봅니다.

</details>

## 파드가 안 뜰 때

<details className="command">
<summary>`kubectl describe pod ingest-api-7c9d8b6f5d-x2k8q`</summary>

**설명**: 파드의 설정, 상태, 마지막 종료 원인과 이벤트를 풀어서 보여 줍니다.

**사용 목적**: `Pending`, `ImagePullBackOff`, `CrashLoopBackOff`가 보이면 바로 칩니다. 맨 아래 Events와 `Last State`부터 읽습니다.

</details>

<details className="command">
<summary>`kubectl get events --sort-by=.lastTimestamp`</summary>

**설명**: namespace에서 일어난 이벤트를 시간순으로 보여 줍니다.

**사용 목적**: 파드 하나가 아니라 전체에 무슨 일이 있었는지 봅니다. 이벤트는 기본 1시간만 남으니 장애가 나면 먼저 확인합니다.

</details>

<details className="command">
<summary>`kubectl events --for deployment/ingest-api`</summary>

**설명**: 자원 하나에 대한 이벤트만 보여 줍니다.

**사용 목적**: 이벤트가 너무 많이 섞여 나올 때 대상을 좁힙니다.

</details>

<details className="command">
<summary>`kubectl logs ingest-api-7c9d8b6f5d-x2k8q --previous`</summary>

**설명**: 다시 시작하기 직전에 돌던 컨테이너의 로그를 보여 줍니다.

**사용 목적**: `CrashLoopBackOff`의 원인을 찾습니다. 지금 로그에는 새로 뜬 컨테이너의 내용만 있어 죽은 원인이 안 보입니다.

</details>

<details className="command">
<summary>`kubectl debug -it ingest-api-7c9d8b6f5d-x2k8q --image=busybox:1.36 --target=ingest-api`</summary>

**설명**: 돌고 있는 파드에 진단용 컨테이너를 붙입니다. 앱 컨테이너의 프로세스도 볼 수 있습니다.

**사용 목적**: 셸이나 `curl`이 없는 이미지를 살펴봅니다. 붙인 컨테이너는 파드를 지울 때까지 목록에 남습니다.

</details>

<details className="command">
<summary>`kubectl debug ingest-api-7c9d8b6f5d-x2k8q -it --copy-to=ingest-debug --container=ingest-api -- sh`</summary>

**설명**: 파드를 복사하고 시작 명령을 셸로 바꿔 띄웁니다.

**사용 목적**: 뜨자마자 죽어 `exec`로 들어갈 틈이 없을 때 씁니다. 다 본 뒤 `kubectl delete pod ingest-debug`로 지웁니다.

</details>

## 로그와 접속

<details className="command">
<summary>`kubectl logs -f --tail=100 deploy/ingest-api`</summary>

**설명**: 최근 100줄부터 로그를 따라갑니다. `deploy/`로 주면 그 Deployment의 파드 하나를 골라 줍니다.

**사용 목적**: 파드 이름을 찾지 않고 바로 로그를 봅니다. 파드가 여러 개면 나머지 로그는 안 보입니다.

</details>

<details className="command">
<summary>`kubectl logs -l app=ingest-api --all-containers --prefix --tail=100`</summary>

**설명**: label이 맞는 모든 파드의 로그를 모아 줄 앞에 파드 이름을 붙입니다.

**사용 목적**: 요청이 어느 파드로 갔는지 모를 때 함께 봅니다. `-l`을 쓰면 기본으로 파드마다 10줄만 나오므로 `--tail`을 줍니다.

</details>

<details className="command">
<summary>`kubectl logs ingest-api-7c9d8b6f5d-x2k8q -c ingest-api --since=30m`</summary>

**설명**: 컨테이너를 지정해 최근 30분 로그만 봅니다.

**사용 목적**: sidecar가 있는 파드에서 앱 로그만 골라 봅니다.

</details>

<details className="command">
<summary>`kubectl exec -it deploy/ingest-api -- bash`</summary>

**설명**: 돌고 있는 컨테이너에서 셸을 엽니다. `--` 뒤가 컨테이너에서 실행할 명령입니다.

**사용 목적**: 마운트한 파일과 환경 변수를 직접 확인합니다. `bash`가 없으면 `sh`를 씁니다.

</details>

<details className="command">
<summary>`kubectl exec deploy/ingest-api -- env`</summary>

**설명**: 셸에 들어가지 않고 명령 하나만 실행합니다.

**사용 목적**: ConfigMap과 Secret 값이 환경 변수로 들어갔는지 확인합니다.

</details>

<details className="command">
<summary>`kubectl cp ingest-api-7c9d8b6f5d-x2k8q:/usr/src/data/dump/a.json ./a.json`</summary>

**설명**: 파드와 내 PC 사이에서 파일을 복사합니다.

**사용 목적**: 덤프나 로그 파일을 꺼내 봅니다. 컨테이너 안에 `tar`가 있어야 합니다.

</details>

## 적용과 수정

<details className="command">
<summary>`kubectl apply -f deploy.yaml`</summary>

**설명**: 파일에 적힌 상태로 자원을 만들거나 고칩니다. 폴더를 주면 그 안의 매니페스트를 모두 적용합니다.

**사용 목적**: 배포의 기본 명령입니다. 여러 번 쳐도 결과가 같습니다.

</details>

<details className="command">
<summary>`kubectl diff -f deploy.yaml`</summary>

**설명**: 적용하면 무엇이 바뀌는지 미리 보여 줍니다. 클러스터는 바뀌지 않습니다.

**사용 목적**: 운영에 `apply`하기 전에 의도한 것만 바뀌는지 확인합니다.

</details>

<details className="command">
<summary>`kubectl apply -f deploy.yaml --dry-run=server`</summary>

**설명**: API 서버가 검사까지만 하고 저장하지 않습니다.

**사용 목적**: 필드 이름 오타나 정책 위반을 미리 잡습니다.

</details>

<details className="command">
<summary>`kubectl apply -k overlays/dev`</summary>

**설명**: Kustomize로 합친 매니페스트를 적용합니다. 적용하지 않고 결과만 보려면 `kubectl kustomize overlays/dev`를 씁니다.

**사용 목적**: 환경별 설정을 나눠 관리하는 저장소를 배포합니다.

</details>

<details className="command">
<summary>`kubectl set image deploy/ingest-api ingest-api=registry.example.com/team/ingest-api:20261222`</summary>

**설명**: Deployment의 이미지 tag만 바꿉니다. `=` 앞은 컨테이너 이름입니다.

**사용 목적**: 새 버전을 빠르게 배포합니다. git의 파일도 함께 고쳐야 다음 `apply` 때 옛 버전으로 돌아가지 않습니다.

</details>

<details className="command">
<summary>`kubectl edit deploy ingest-api`</summary>

**설명**: 클러스터에 있는 매니페스트를 편집기로 열고 저장하면 바로 반영합니다.

**사용 목적**: 개발 환경에서 값을 잠깐 바꿔 봅니다.

**주의**: git에 기록이 남지 않습니다. 운영에서는 파일을 고쳐 `apply`합니다.

</details>

<details className="command">
<summary>`kubectl patch deploy ingest-api -p '{"spec":{"replicas":3}}'`</summary>

**설명**: 자원의 일부만 JSON으로 고칩니다.

**사용 목적**: 스크립트에서 값 하나를 바꿀 때 씁니다.

</details>

<details className="command">
<summary>`kubectl set env deploy/ingest-api LOG_LEVEL=debug`</summary>

**설명**: 환경 변수를 바꾸고 파드를 새로 띄웁니다. 뒤에 `-`를 붙여 `LOG_LEVEL-`로 치면 지웁니다.

**사용 목적**: 문제를 살펴볼 때 로그 수준을 잠깐 올립니다.

</details>

<details className="command">
<summary>`kubectl label pod ingest-api-7c9d8b6f5d-x2k8q app=ingest-debug --overwrite`</summary>

**설명**: 파드의 label을 바꿉니다.

**사용 목적**: 이상한 파드를 Service에서 떼어 내 원인을 조사합니다. Deployment가 빈자리를 새 파드로 채우므로 서비스는 이어집니다.

</details>

## 배포와 되돌리기

<details className="command">
<summary>`kubectl rollout status deploy/ingest-api`</summary>

**설명**: 새 파드가 모두 준비될 때까지 기다리며 진행 상황을 보여 줍니다.

**사용 목적**: 배포가 끝났는지 확인합니다. 제한 시간 안에 실패하면 0이 아닌 코드로 끝나 CI에서도 씁니다.

</details>

<details className="command">
<summary>`kubectl rollout restart deploy/ingest-api`</summary>

**설명**: 매니페스트를 바꾸지 않고 파드를 차례로 새로 띄웁니다.

**사용 목적**: 바뀐 ConfigMap이나 Secret을 앱이 다시 읽게 합니다. 파드를 직접 지우는 것보다 중단 위험이 적습니다.

</details>

<details className="command">
<summary>`kubectl rollout history deploy/ingest-api`</summary>

**설명**: 배포 이력을 번호로 보여 줍니다. `--revision=3`을 붙이면 그 버전의 내용이 나옵니다.

**사용 목적**: 되돌릴 버전을 고릅니다.

</details>

<details className="command">
<summary>`kubectl rollout undo deploy/ingest-api`</summary>

**설명**: 바로 앞 버전으로 되돌립니다. `--to-revision=3`으로 번호를 지정할 수 있습니다.

**사용 목적**: 배포 직후 장애가 나면 먼저 되돌리고 원인은 그다음에 찾습니다. ConfigMap이나 DB 변경은 함께 돌아가지 않습니다.

</details>

<details className="command">
<summary>`kubectl scale deploy/ingest-api --replicas=3`</summary>

**설명**: 파드 수를 바꿉니다. 0으로 주면 자원은 남기고 파드만 모두 내립니다.

**사용 목적**: 부하가 몰릴 때 늘리거나 점검하는 동안 잠시 내립니다. HPA가 걸려 있으면 HPA가 다시 바꿉니다.

</details>

<details className="command">
<summary>`kubectl get hpa`</summary>

**설명**: 자동 확장 설정의 현재 지표, 목표, 파드 수를 보여 줍니다.

**사용 목적**: 파드가 왜 늘었는지, 왜 늘지 않는지 봅니다. TARGETS가 `<unknown>`이면 지표를 못 받고 있는 것입니다.

</details>

<details className="command">
<summary>`kubectl wait --for=condition=Available deploy/ingest-api --timeout=120s`</summary>

**설명**: 조건이 맞을 때까지 기다립니다.

**사용 목적**: 스크립트에서 앱이 뜬 다음에 테스트를 시작하게 합니다.

</details>

## 설정과 비밀값

<details className="command">
<summary>`kubectl create configmap ingest-api-config --from-file=config.xml --dry-run=client -o yaml | kubectl apply -f -`</summary>

**설명**: 파일로 ConfigMap을 만들거나 이미 있으면 갱신합니다. `--dry-run=client -o yaml`이 YAML만 만들고 뒤의 `apply`가 반영합니다.

**사용 목적**: 설정 파일을 바꿔 올립니다. `create`만 쓰면 이미 있을 때 실패합니다.

</details>

<details className="command">
<summary>`kubectl create secret generic ingest-api-auth --from-env-file=.env.secret`</summary>

**설명**: 파일에 적힌 `이름=값` 줄로 Secret을 만듭니다.

**사용 목적**: 비밀번호를 YAML이나 명령 기록에 남기지 않고 넣습니다.

</details>

<details className="command">
<summary>`kubectl create secret docker-registry registry-auth --docker-server=registry.example.com --docker-username=deploy --docker-password="$REGISTRY_TOKEN"`</summary>

**설명**: 레지스트리 로그인 정보를 Secret으로 만듭니다. 파드의 `imagePullSecrets`에 이 이름을 적습니다.

**사용 목적**: 비공개 이미지를 받다가 `ImagePullBackOff`가 날 때 필요합니다.

</details>

<details className="command">
<summary>`kubectl get secret ingest-api-auth -o jsonpath='{.data.INGEST_AUTH_USERNAME}' | base64 -d`</summary>

**설명**: Secret에서 값 하나를 꺼내 읽을 수 있게 풉니다.

**사용 목적**: 앱에 들어간 값이 맞는지 확인합니다. base64는 암호화가 아니라서 조회 권한만 있으면 누구나 풀 수 있습니다.

</details>

<details className="command">
<summary>`kubectl describe configmap ingest-api-config`</summary>

**설명**: ConfigMap의 내용을 보여 줍니다.

**사용 목적**: 클러스터에 올라간 설정이 내 파일과 같은지 봅니다.

</details>

## 네트워크 확인

<details className="command">
<summary>`kubectl port-forward svc/ingest-api 18183:18083`</summary>

**설명**: 내 PC의 18183 포트를 클러스터 안 Service의 18083 포트에 잇습니다. `Ctrl+C`를 누르면 끊깁니다.

**사용 목적**: 밖으로 열지 않은 API나 DB에 내 PC에서 접속합니다. 파드 하나에만 연결되므로 부하 분산을 시험하는 데는 맞지 않습니다.

</details>

<details className="command">
<summary>`kubectl get svc`</summary>

**설명**: Service의 종류, 클러스터 IP, 포트를 보여 줍니다.

**사용 목적**: 다른 앱에서 부를 주소와 포트를 확인합니다.

</details>

<details className="command">
<summary>`kubectl get endpointslices -l kubernetes.io/service-name=ingest-api`</summary>

**설명**: Service 뒤에 연결된 파드 IP를 보여 줍니다.

**사용 목적**: Service로 접속이 안 될 때 봅니다. 비어 있으면 selector와 파드의 label이 다른 것입니다.

</details>

<details className="command">
<summary>`kubectl run tmp --rm -it --restart=Never --image=curlimages/curl --command -- curl -sv http://ingest-api:18083/health`</summary>

**설명**: 일회용 파드를 띄워 클러스터 안에서 요청을 보내고 지웁니다.

**사용 목적**: 클러스터 안에서는 되는지 확인해 문제가 앱인지 바깥 경로인지 가립니다.

</details>

<details className="command">
<summary>`kubectl run tmp --rm -it --restart=Never --image=busybox:1.36 -- nslookup ingest-api.rag.svc.cluster.local`</summary>

**설명**: 클러스터 DNS가 Service 이름을 찾아내는지 봅니다.

**사용 목적**: `could not resolve host` 오류가 날 때 이름 문제인지 확인합니다.

</details>

<details className="command">
<summary>`kubectl get ingress`</summary>

**설명**: Ingress의 도메인, 주소, 포트를 보여 줍니다.

**사용 목적**: 도메인이 어느 Service로 이어지는지 볼 때는 `describe ingress`를 함께 씁니다.

</details>

## Job과 CronJob

<details className="command">
<summary>`kubectl get cronjobs,jobs`</summary>

**설명**: CronJob의 일정, 마지막 실행 시각과 Job의 완료 여부를 보여 줍니다.

**사용 목적**: 밤에 돌아야 할 배치가 실제로 돌았는지 확인합니다.

</details>

<details className="command">
<summary>`kubectl create job reindex-manual --from=cronjob/reindex`</summary>

**설명**: CronJob의 설정으로 Job을 지금 한 번 실행합니다.

**사용 목적**: 예약 시각을 기다리지 않고 배치를 시험하거나 실패한 작업을 다시 돌립니다.

</details>

<details className="command">
<summary>`kubectl logs job/reindex-manual -f`</summary>

**설명**: Job이 만든 파드의 로그를 따라갑니다.

**사용 목적**: 배치가 어디까지 진행됐는지 봅니다.

</details>

<details className="command">
<summary>`kubectl patch cronjob reindex -p '{"spec":{"suspend":true}}'`</summary>

**설명**: CronJob을 지우지 않고 새 실행만 멈춥니다. `false`로 바꾸면 다시 돕니다.

**사용 목적**: 점검하는 동안 배치가 끼어들지 않게 합니다. 이미 돌고 있는 Job은 멈추지 않습니다.

</details>

## 자원과 노드

<details className="command">
<summary>`kubectl top pods --containers --sort-by=memory`</summary>

**설명**: 컨테이너별 CPU와 메모리의 현재 사용량을 보여 줍니다. 클러스터에 metrics-server가 있어야 합니다.

**사용 목적**: 메모리를 많이 쓰는 파드를 찾고 requests와 limits를 정할 때 참고합니다.

</details>

<details className="command">
<summary>`kubectl top nodes`</summary>

**설명**: 노드별 CPU와 메모리 사용량을 보여 줍니다.

**사용 목적**: 특정 노드에 부하가 몰렸는지 봅니다.

</details>

<details className="command">
<summary>`kubectl get nodes -o wide`</summary>

**설명**: 노드의 상태, 버전, IP, 운영체제를 보여 줍니다.

**사용 목적**: `NotReady`인 노드가 있는지 확인합니다.

</details>

<details className="command">
<summary>`kubectl describe node node-1`</summary>

**설명**: 노드의 상태 조건, taint, 떠 있는 파드, 예약된 자원 합계를 보여 줍니다.

**사용 목적**: `Insufficient cpu`로 파드가 못 뜰 때 `Allocated resources`를 봅니다. 실제 사용량이 아니라 requests 합계가 기준입니다.

</details>

<details className="command">
<summary>`kubectl cordon node-1`</summary>

**설명**: 노드에 새 파드가 배치되지 않게 막습니다. 이미 떠 있는 파드는 그대로 둡니다.

**사용 목적**: 이상한 노드를 잠시 배치 대상에서 뺍니다. `kubectl uncordon node-1`로 풉니다.

</details>

<details className="command">
<summary>`kubectl drain node-1 --ignore-daemonsets --delete-emptydir-data`</summary>

**설명**: 노드를 막고 떠 있던 파드를 내보냅니다. Deployment처럼 관리하는 주체가 있는 파드는 다른 노드에 다시 뜹니다.

**사용 목적**: 노드를 재부팅하거나 업그레이드하기 전에 비웁니다. 끝나면 `uncordon`합니다.

**주의**: `emptyDir`에 둔 데이터는 지워집니다.

</details>

<details className="command">
<summary>`kubectl get pvc`</summary>

**설명**: PVC가 볼륨과 연결됐는지, 용량과 접근 방식이 무엇인지 보여 줍니다.

**사용 목적**: 파드가 `Pending`일 때 볼륨이 `Bound`인지 확인합니다.

</details>

## 지우기

<details className="command">
<summary>`kubectl delete pod ingest-api-7c9d8b6f5d-x2k8q`</summary>

**설명**: 파드를 지웁니다. Deployment가 관리하는 파드면 새 파드가 바로 뜹니다.

**사용 목적**: 멎은 파드 하나만 새로 띄웁니다.

</details>

<details className="command">
<summary>`kubectl delete -f deploy.yaml`</summary>

**설명**: 파일에 적힌 자원을 모두 지웁니다.

**사용 목적**: `apply`로 올린 것을 그대로 걷어 냅니다.

**주의**: 파일에 PVC나 Namespace가 들어 있으면 데이터까지 지워질 수 있습니다.

</details>

<details className="command">
<summary>`kubectl delete pod ingest-api-7c9d8b6f5d-x2k8q --grace-period=0 --force`</summary>

**설명**: 종료를 확인하지 않고 클러스터 목록에서 파드를 바로 지웁니다.

**사용 목적**: 노드가 죽어 파드가 `Terminating`에서 멈췄을 때 마지막으로 씁니다.

**주의**: 실제 프로세스는 노드에서 계속 돌고 있을 수 있습니다. StatefulSet에서는 같은 파드가 둘이 되어 데이터가 깨질 수 있습니다.

</details>

<details className="command">
<summary>`kubectl delete pods --field-selector=status.phase=Failed`</summary>

**설명**: 실패로 끝난 파드를 한꺼번에 지웁니다.

**사용 목적**: `Evicted`로 쌓인 파드를 정리합니다.

</details>

## 권한과 문서

<details className="command">
<summary>`kubectl auth can-i create deployments`</summary>

**설명**: 지금 계정으로 그 일을 할 수 있는지 yes나 no로 답합니다. `--list`를 주면 가진 권한이 모두 나옵니다.

**사용 목적**: `Forbidden` 오류가 날 때 권한부터 확인합니다.

</details>

<details className="command">
<summary>`kubectl auth can-i get secrets --as=system:serviceaccount:rag:ingest-api`</summary>

**설명**: 다른 계정이 되어 권한을 확인합니다. 이 예는 파드가 쓰는 ServiceAccount입니다.

**사용 목적**: 앱에 준 권한이 부족하거나 지나치지 않은지 봅니다.

</details>

<details className="command">
<summary>`kubectl explain deployment.spec.strategy`</summary>

**설명**: 매니페스트 필드의 뜻과 자료형을 보여 줍니다. `--recursive`를 붙이면 하위 필드까지 펼칩니다.

**사용 목적**: YAML을 쓰다가 필드 이름이 헷갈릴 때 웹 문서를 열지 않고 찾습니다.

</details>

<details className="command">
<summary>`kubectl api-resources`</summary>

**설명**: 클러스터가 아는 자원 종류와 줄임말을 보여 줍니다.

**사용 목적**: `deploy`, `svc`, `cm` 같은 줄임말을 찾거나 Argo CD 같은 도구가 추가한 자원을 확인합니다.

</details>
