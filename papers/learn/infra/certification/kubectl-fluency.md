---
title: kubectl 실전 (kubectl fluency)
sidebar_position: 2
sidebar_custom_props:
  short: kubectl 실전
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import KubectlFluencyTimeBudget from '@site/src/components/viz/infra/cert/KubectlFluencyTimeBudget';
import KubectlFluencyJsonpath from '@site/src/components/viz/infra/cert/KubectlFluencyJsonpath';
import Term from '@site/src/components/Term';

kubectl은 매니페스트를 apply하는 도구이기도 하지만, 객체를 명령 한 줄로 만들고, 필요한 칸만 골라 읽고, 그 자리에서 고치는 도구이기도 합니다. CKA·CKAD 시험은 브라우저 안의 터미널에서 이 일을 두 시간 동안 하는 시험이라 kubectl을 얼마나 빨리 다루느냐가 점수로 이어집니다. 실무에서도 장애 중에 `ingest-api` 파드가 어느 노드에 있는지, 어느 이미지 tag로 떠 있는지를 몇 초 안에 뽑아내는 데 같은 기술을 씁니다. 2026년 12월 기준(시험 환경 쿠버네티스 v1.37)으로 정리했습니다.

이런 상황에서 쓰입니다.

- **시험**: 문제마다 객체를 새로 만들거나 고치고 결과를 확인합니다. 손으로 YAML을 처음부터 쓰면 시간이 모자랍니다.
- **장애 확인**: `-o jsonpath`, `custom-columns`, `--sort-by`로 수십 개 파드에서 필요한 칸만 봅니다. → [문제 해결](../kubernetes/troubleshooting.md)
- **임시 작업**: 재색인 CronJob을 지금 한 번 돌리거나(`create job --from`), 디버그용 파드를 잠깐 띄웁니다.
- **매니페스트 초안**: 새 서비스의 Deployment, Service, ConfigMap 뼈대를 명령 한 줄로 뽑아 git에 넣을 파일의 출발점으로 씁니다.

## 한계

시험 문제가 이렇다고 합시다. "namespace `rag`에 CronJob `reindex`를 만들어라. 이미지는 `registry.example.com/team/reindex:20261216`, 매일 02:00에 돌고, 성공한 Job은 2개만 남긴다." 빈 파일을 열고 처음부터 쓰기 시작합니다.

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: reindex
  namespace: rag
spec:
  schedule: "0 2 * * *"
  successfulJobsHistoryLimit: 2
  jobTemplate:
    spec:
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: reindex
              image: registry.example.com/team/reindex:20261216
```

17줄이지만 함정이 많습니다. `jobTemplate.spec.template.spec`처럼 `spec`이 세 번 겹치고, `restartPolicy`를 빠뜨리면 Job 파드의 기본값 `Always`가 허용되지 않아 거절됩니다. 들여쓰기가 한 칸 틀리면 `unknown field` 오류가 나고, 그 줄을 찾느라 몇 분이 더 갑니다. 문서에서 예시를 찾아 복사해 오더라도 이름과 이미지를 하나하나 바꾸는 시간이 듭니다.

시험 시간으로 계산해 보면 문제가 분명해집니다. 2026년 12월 기준 공식 안내로 CKA와 CKAD는 2시간에 15~20개 과제를 풉니다. 16개라면 120 ÷ 16 = 7.5분이 한 과제 몫입니다. 위 CronJob을 손으로 쓰고 고치는 데 10분이 걸리면 그 과제 하나가 다른 과제 시간을 2.5분 가져갑니다. 이런 과제가 대여섯 개 쌓인 결과가 아래 그림 위쪽입니다.

<KubectlFluencyTimeBudget />

그림 아래쪽은 같은 과제를 명령형 명령으로 뼈대를 만든 뒤 고친 경우입니다. 과제마다 1~4분씩 줄어 시간이 남고, 남은 시간에 앞 과제를 다시 확인합니다. 위의 CronJob은 이렇게 만듭니다.

```bash
k -n rag create cronjob reindex --image=registry.example.com/team/reindex:20261216 \
  --schedule="0 2 * * *" --dry-run=client -o yaml > reindex.yaml
# reindex.yaml을 열어 spec 아래에 successfulJobsHistoryLimit: 2 한 줄만 더하고
k apply -f reindex.yaml
```

`restartPolicy: OnFailure`, 세 번 겹치는 `spec`, 들여쓰기는 kubectl이 맞춰 줍니다. 사람은 명령에 없는 한 줄만 더합니다. 이 페이지의 나머지는 이 방식을 넓혀 가는 내용입니다.

## 명령형으로 만들기

<Term>명령형 명령</Term>은 "이것을 만들어라"를 명령 한 줄로 시키는 방식입니다. 매니페스트를 적어 두고 맞추게 하는 선언형([쿠버네티스 기초](../kubernetes/kubernetes-basics.md))과 반대지만, 시험과 초안 작성에서는 가장 빠른 출발점입니다. 예제 시스템으로 자주 쓰는 것을 모으면 이렇습니다.

```bash
# 파드 하나 (run은 파드만 만든다)
k -n rag run debug --image=busybox:1.36 --restart=Never -- sleep 3600

# Deployment
k -n rag create deployment ingest-api \
  --image=registry.example.com/team/ingest-api:20261216.092613 --replicas=2 --port=18083

# Service: 이미 있는 Deployment의 selector를 그대로 가져다 만든다
k -n rag expose deployment ingest-api --port=18083 --target-port=18083

# ConfigMap과 Secret
k -n rag create configmap ingest-api-config --from-literal=API_PORT=18083 \
  --from-literal=API_TIMEOUT=1200 --from-file=config.xml
k -n rag create secret generic ingest-api-auth \
  --from-literal=INGEST_AUTH_USERNAME=ingest --from-literal=INGEST_AUTH_PASSWORD=change-me

# Job과 CronJob
k -n rag create cronjob reindex --image=registry.example.com/team/reindex:20261216 --schedule="0 2 * * *"
k -n rag create job reindex-now --from=cronjob/reindex     # CronJob을 지금 한 번 돌리기
```

명령마다 기억할 점이 있습니다.

| 명령 | 알아 둘 것 |
| --- | --- |
| `run` | 파드만 만듭니다. `--restart=Never`가 없으면 `restartPolicy: Always`. `--labels`, `--env`, `--port`, `--command --`를 받습니다 |
| `create deployment` | label을 `app: <이름>`으로 붙입니다. probe, 볼륨, envFrom은 옵션이 없어 YAML에서 더합니다 |
| `expose` | 대상의 selector를 그대로 씁니다. `--name`이 없으면 이름도 대상과 같습니다 |
| `create service clusterip` | selector를 `app: <이름>`으로 만듭니다. 파드 label과 다르면 연결되지 않습니다 |
| `create secret generic` | 값을 base64로 넣어 줍니다. 직접 인코딩하지 않습니다 |
| `create job --from=cronjob/…` | CronJob의 jobTemplate으로 Job을 하나 만듭니다 |

## --dry-run=client -o yaml로 뼈대 만들기

명령형 명령만으로 끝나는 과제는 많지 않습니다. readiness probe, PVC 마운트, `envFrom`, `securityContext`처럼 옵션이 없는 칸이 꼭 있습니다. 그래서 명령형 명령은 대부분 **뼈대를 뽑는 데** 씁니다.

```bash
export do="--dry-run=client -o yaml"      # 시험 시작하자마자 한 번
k -n rag create deployment ingest-api --image=registry.example.com/team/ingest-api:20261216.092613 \
  --port=18083 $do > ingest-api.yaml
vim ingest-api.yaml                       # probe, volumeMounts, envFrom 더하기
k apply -f ingest-api.yaml
```

<Term>dry-run</Term>은 "실제로 만들지 말고 결과만 보여 달라"는 옵션입니다. 값이 둘 있습니다.

- `--dry-run=client`: API 서버에 보내지 않고 kubectl 안에서 객체를 만들어 출력합니다. 클러스터에 그 namespace가 없어도 됩니다. 뼈대 뽑기용입니다.
- `--dry-run=server`: API 서버까지 보내 스키마 검사와 admission을 모두 거치게 하고 저장만 하지 않습니다. 고친 파일이 정말 받아들여지는지 apply 전에 확인할 때 씁니다.

뽑은 YAML에는 `creationTimestamp: null`, 빈 `resources: {}`, `status: {}` 같은 줄이 섞여 있습니다. 그대로 apply해도 문제없으니 시험에서는 지우느라 시간을 쓰지 않습니다.

이미 있는 객체를 고쳐 새로 만들 때는 `get -o yaml`이 뼈대입니다. 다만 `status`, `uid`, `resourceVersion`, `creationTimestamp`, `managedFields`처럼 서버가 채운 칸은 지웁니다. 남겨 두면 다른 이름으로 만들 때 충돌하거나 apply가 거절됩니다.

## explain으로 필드 찾기

뼈대에 probe를 더하려는데 `readinessProbe` 아래 `httpGet`의 들여쓰기가 기억나지 않습니다. 문서를 열어도 되지만 터미널에서 바로 찾는 편이 빠릅니다.

```bash
k explain deployment.spec.template.spec.containers.readinessProbe.httpGet
# FIELDS:
#   host  <string>
#   path  <string>
#   port  <IntOrString> -required-
#   ...

k explain cronjob.spec --recursive | less        # 아래 필드를 들여쓰기 그대로 한꺼번에
k explain pod.spec --recursive | grep -i -A3 securitycontext
```

`--recursive`는 필드 이름과 타입을 트리 모양으로 보여 줘서 YAML에서 어느 깊이에 무엇을 써야 하는지 바로 보입니다. 처음 보는 커스텀 리소스도 같은 방법으로 읽습니다. → [API 버전과 CRD](../workloads/api-and-crd.md)

## 필요한 칸만 읽기: jsonpath, custom-columns, sort-by

`kubectl get`의 기본 출력은 정해진 몇 칸뿐입니다. 파드가 어느 노드에 있는지는 `-o wide`로, 전체는 `-o yaml`로 보지만, 그 사이의 "이 칸들만"이 필요할 때가 많습니다. 시험에서도 "파드 이름과 노드를 파일에 적어라" 같은 과제가 나옵니다.

<Term>JSONPath</Term>는 JSON 안의 값을 경로로 짚는 표기입니다. `kubectl get pods -o json`이 돌려주는 JSON에서 `.items[*].metadata.name`은 "items 배열의 모든 원소에서 metadata 아래 name"입니다. 아래 그림은 식의 각 부분이 JSON의 어디를 짚고 출력의 어디가 되는지 같은 색으로 이어 놓은 것입니다.

<KubectlFluencyJsonpath />

그림의 식을 명령으로 쓰면 이렇습니다.

```bash
k -n rag get pods -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.spec.nodeName}{"\n"}{end}'
# ingest-api-7c9d8b6f5d-x2k8q   node-1
# agent-api-5f6d7c8b9-k4m2p     node-2
```

`range ... end`가 배열 원소를 하나씩 돌고, 그 안에서 `.metadata.name`, 탭, `.spec.nodeName`, 줄바꿈을 차례로 찍습니다. `range` 없이 `'{.items[*].metadata.name}'`만 쓰면 이름이 공백으로 이어진 한 줄이 나옵니다. 한 줄에 여러 칸을 맞춰 찍으려면 `range`가 필요합니다.

자주 쓰는 경로 몇 가지입니다.

```bash
k -n rag get deploy ingest-api -o jsonpath='{.spec.template.spec.containers[0].image}'
k -n rag get secret ingest-api-auth -o jsonpath='{.data.INGEST_AUTH_USERNAME}' | base64 -d
k get nodes -o jsonpath='{.items[*].status.addresses[?(@.type=="InternalIP")].address}'
```

마지막 줄의 `[?(@.type=="InternalIP")]`는 배열에서 조건에 맞는 원소만 고르는 필터입니다.

표 모양이 필요하면 <Term k="custom-columns">custom-columns</Term>가 더 읽기 쉽습니다. `제목:경로`를 쉼표로 잇습니다.

```bash
k -n rag get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName,IMAGE:.spec.containers[0].image
# NAME                          NODE     IMAGE
# ingest-api-7c9d8b6f5d-x2k8q   node-1   registry.example.com/team/ingest-api:20261216.092613
```

정렬은 `--sort-by`에 경로를 줍니다.

```bash
k -n rag get pods --sort-by=.metadata.creationTimestamp          # 오래된 것부터
k -n rag get pods --sort-by='.status.containerStatuses[0].restartCount'
k get pv --sort-by=.spec.capacity.storage
```

label은 칸으로 띄워 보면 편합니다. `k -n rag get pods -L app,track`은 `app`, `track` label을 칸으로 보여 주고, `--show-labels`는 모든 label을 붙여 보여 줍니다. `-l app=ingest-api`는 그 label이 붙은 것만 고릅니다.

## 그 자리에서 고치기

파일을 고쳐 apply하는 것이 기본이지만, 시험과 급한 실무에서는 명령 한 줄로 고치는 경우가 많습니다.

```bash
k -n rag label pod debug tier=tools                 # label 달기
k -n rag label pod debug tier=debug --overwrite     # 이미 있는 값 바꾸기
k -n rag label pod debug tier-                      # 키 뒤에 -를 붙이면 지우기
k -n rag annotate deploy ingest-api kubernetes.io/change-cause="tag 20261217.101500"

k -n rag set image deploy/ingest-api ingest-api=registry.example.com/team/ingest-api:20261217.101500
k -n rag set env deploy/ingest-api API_TIMEOUT=1800
k -n rag scale deploy/ingest-api --replicas=4
```

`set image`의 `ingest-api=`는 Deployment 이름이 아니라 **컨테이너 이름**입니다. 컨테이너 이름은 `k -n rag get deploy ingest-api -o jsonpath='{.spec.template.spec.containers[*].name}'`로 확인합니다.

명령이 없는 필드는 `patch`로 고칩니다. 바꿀 부분만 JSON으로 적습니다.

```bash
# 기본(strategic merge): containers 같은 목록은 name으로 짝을 맞춰 그 원소만 고친다
k -n rag patch deploy ingest-api -p '{"spec":{"template":{"spec":{"containers":[{"name":"ingest-api","imagePullPolicy":"Always"}]}}}}'

# merge: 목록을 통째로 바꾼다. Service selector처럼 맵을 고칠 때 단순하다
k -n rag patch svc ingest-api --type=merge -p '{"spec":{"selector":{"version":"green"}}}'

# json: 경로와 연산을 직접 적는다. 목록의 n번째 원소를 콕 집을 때
k -n rag patch deploy ingest-api --type=json -p '[{"op":"replace","path":"/spec/template/spec/containers/0/image","value":"registry.example.com/team/ingest-api:20261217.101500"}]'
```

기본 방식인 <Term>strategic merge patch</Term>는 컨테이너 목록 같은 것을 `name`으로 짝지어 고치므로 다른 컨테이너를 건드리지 않습니다. `--type=merge`로 같은 패치를 보내면 `containers` 목록이 통째로 바뀝니다. 결과는 image가 빠진 컨테이너 하나짜리 목록이라 API 서버가 거절하고, 컨테이너가 여럿이었다면 나머지는 사라지는 패치였던 셈입니다. 목록을 고칠 때는 기본 방식이나 json 방식을 씁니다.

파드는 만든 뒤 바꿀 수 없는 필드가 대부분입니다. `k edit pod`로 command나 볼륨을 고치면 저장이 거절되고, kubectl이 고친 내용을 `/tmp/kubectl-edit-….yaml`에 남겨 줍니다. 그 파일로 지우고 다시 만듭니다.

```bash
k replace --force -f /tmp/kubectl-edit-1234.yaml    # 지우고 다시 만든다. 그 사이 파드는 없다
```

`replace --force`는 공식 문서에도 "서비스 중단을 일으킨다"고 적혀 있습니다. Deployment가 관리하는 파드에는 쓰지 말고 Deployment를 고칩니다.

## 컨텍스트와 namespace

kubectl이 어느 클러스터, 어느 namespace로 명령을 보낼지는 kubeconfig의 context가 정합니다. → [쿠버네티스 기초](../kubernetes/kubernetes-basics.md)

```bash
k config get-contexts                               # 목록, 현재 것에 *
k config use-context dev-cluster                    # 클러스터 바꾸기
k config set-context --current --namespace=rag      # 현재 context의 기본 namespace
k config view --minify -o jsonpath='{..namespace}'  # 지금 기본 namespace 확인
```

시험에서 가장 아까운 감점은 "맞게 만들었는데 엉뚱한 곳에 만든" 경우입니다. 2026년 12월 기준 공식 안내에 따르면 과제마다 접속할 호스트가 정해져 있고, 그 호스트로 `ssh`해서 풉니다. 과제에 context나 namespace가 적혀 있으면 그것부터 맞추고, 끝나면 `exit`로 나와 다음 과제의 호스트로 갑니다. 기본 namespace를 바꿔 두기보다 명령마다 `-n rag`를 붙이는 습관이 실수를 줄입니다. 다음 과제에서 기본 namespace가 남아 있다가 엉뚱한 곳에 만드는 일이 없기 때문입니다.

## alias와 자동완성

2026년 12월 기준 시험 안내에 따르면 과제용 호스트에는 `kubectl`과 함께 `k` alias와 bash 자동완성이 미리 설정되어 있습니다. 자기 컴퓨터에서 연습할 때는 같은 환경을 직접 만듭니다.

```bash
source <(kubectl completion bash)                   # 자동완성 (bash-completion 필요)
echo 'source <(kubectl completion bash)' >> ~/.bashrc
alias k=kubectl
complete -o default -F __start_kubectl k            # k에도 자동완성
export do="--dry-run=client -o yaml"
export now="--force --grace-period=0"               # 파드를 바로 지울 때: k delete pod debug $now
```

자동완성은 명령뿐 아니라 리소스 이름도 채워 줍니다. `k -n rag get pod ing` 뒤에 Tab을 누르면 `ingest-api-7c9d8b6f5d-x2k8q`가 채워져, 긴 파드 이름을 옮겨 적는 시간과 오타가 줄어듭니다. YAML을 고칠 편집기에서는 탭 대신 공백 두 칸이 들어가게 해 둡니다(vim이면 `~/.vimrc`에 `set expandtab tabstop=2 shiftwidth=2`).

## 시험 환경

시험 환경은 바뀌어 왔으니 응시 전에 Linux Foundation의 공식 안내를 다시 확인합니다. 2026년 12월에 확인한 내용은 이렇습니다.

| 항목 | 내용 |
| --- | --- |
| 시간과 과제 | 2시간, 15~20개 실기 과제. 쿠버네티스 v1.37 |
| 화면 | PSI Bridge의 보안 브라우저(Chrome 기반) 안에서 원격 Linux 데스크톱을 씀 |
| 터미널 | 과제마다 정해진 호스트로 `ssh`. 그 호스트에 kubectl, `k` alias, bash 자동완성, yq, curl, wget, man이 있음. 관리자 권한은 `sudo -i` |
| 복사·붙여넣기 | 터미널은 Ctrl+Shift+C / Ctrl+Shift+V, 다른 앱은 Ctrl+C / Ctrl+V |
| 조심할 키 | Ctrl+W는 브라우저 탭을 닫으니 Ctrl+Alt+W. INSERT 키는 쓸 수 없어 vim에서는 `i` |
| 볼 수 있는 문서 | kubernetes.io/docs(사이트 검색은 되지만 외부 검색 결과는 열면 안 됨), kubernetes.io/blog, helm.sh/docs, gateway-api.sigs.k8s.io(CKA만) |

문서를 볼 수 있다고 해서 문서를 읽으며 풀 시간은 없습니다. 문서는 "무엇을 써야 하는지는 아는데 정확한 필드 모양이 기억나지 않을 때" 쓰고, 그것도 대부분은 `kubectl explain`이 더 빠릅니다. PersistentVolume처럼 명령형으로 만들 수 없는 객체는 문서의 예시 YAML을 복사해 고치는 것이 가장 빠릅니다.

## 시간 관리

7.5분 예산을 지키는 방법은 단순합니다.

1. **문제를 끝까지 읽고 시작합니다.** namespace, 이름, 이미지, 포트, 파일 경로 같은 값이 문제 곳곳에 흩어져 있습니다. 하나라도 틀리면 객체가 있어도 점수가 안 됩니다.
2. **뼈대는 명령형으로, 나머지는 YAML로.** 명령형으로 끝까지 되면 그대로 끝내고, 안 되면 `$do`로 받아 고칩니다.
3. **만든 뒤 한 번 확인합니다.** `k -n rag get`으로 상태를, 필요하면 `describe`로 Events를 봅니다. Pending이나 CrashLoopBackOff로 남아 있으면 이유를 봐야 합니다.
4. **막히면 넘깁니다.** 한 과제에서 10분을 넘기면 메모를 남기고 다음으로 갑니다. 한 과제에 매달려 뒤의 쉬운 과제를 못 푸는 것이 가장 큰 손해입니다.
5. **마지막 10~15분은 돌아보기.** 넘긴 과제를 다시 보고, 앞에서 만든 것이 그대로 있는지 확인합니다.

## 흔한 실수

- **`-n`을 빼먹음**: `default` namespace에 만들어 놓고 맞았다고 생각합니다. 명령마다 `-n`을 붙이고, 만든 뒤 `k -n rag get`으로 확인합니다.
- **`--dry-run`만 쓰고 값을 안 줌**: 값은 `client`, `server`, `none` 중 하나입니다. 값 없이 쓰면 지금도 client로 동작하지만 deprecated 경고가 붙고, `--dry-run true`처럼 띄어 쓰면 뜻이 달라질 수 있습니다. `$do` 변수로 고정해 두면 신경 쓸 일이 없습니다.
- **`run`으로 Deployment를 만들려 함**: 지금 `kubectl run`은 파드만 만듭니다. Deployment는 `create deployment`입니다.
- **`set image`에 Deployment 이름을 씀**: `=` 왼쪽은 컨테이너 이름입니다. 이름이 같으면 우연히 맞지만 다르면 `unable to find container` 오류가 납니다.
- **jsonpath를 작은따옴표로 감싸지 않음**: `{`, `[`, `*`를 셸이 먼저 해석해 이상한 결과가 나옵니다. 식 전체를 작은따옴표로 감쌉니다.
- **`get -o yaml`을 그대로 다른 이름으로 apply**: `uid`, `resourceVersion`이 남아 있으면 거절되거나 원래 객체를 덮어씁니다. 서버가 채운 칸을 지웁니다.

## 정리

1. YAML을 처음부터 손으로 쓰면 과제당 7.5분 예산(2시간, 16개 기준)을 넘기기 쉬움
2. 명령형 명령: `run`(파드), `create deployment|service|configmap|secret|job|cronjob`, `expose`
   - `create deployment`와 `create service`가 붙이는 `app: <이름>` label에 주의
3. `--dry-run=client -o yaml`로 뼈대를 뽑고 명령에 없는 칸만 YAML에 더함. `--dry-run=server`는 서버 검사용
4. `explain ... --recursive`로 필드 이름과 깊이를 터미널에서 찾음
5. 읽기: `-o jsonpath`(range로 여러 칸), `custom-columns`, `--sort-by`, `-L`, `-l`
6. 고치기: `label`/`annotate`(`--overwrite`, `키-`), `set image`(컨테이너 이름), `scale`, `patch`(기본·merge·json), 파드는 `replace --force`
7. 명령마다 `-n`, 과제마다 정해진 호스트와 context 확인
8. 시험 환경은 응시 전에 공식 안내로 다시 확인. 막히면 넘기고 마지막에 돌아보기

## 퀴즈

<Quiz items={[
  {ask: 'Deployment ingest-api의 컨테이너 이름은 api이고 Service는 아직 없습니다. 같은 selector로 포트 18083 Service를 가장 빨리 만드는 명령은?', opts: ['k -n rag create service clusterip ingest-api --tcp=18083:18083', 'k -n rag expose deployment ingest-api --port=18083 --target-port=18083', 'k -n rag run ingest-api --port=18083 --expose'], ans: 1, why: 'expose는 Deployment의 selector를 그대로 가져와 Service를 만듭니다. create service clusterip는 selector를 app: ingest-api로 만드는데, 파드 label이 다르면 연결되지 않습니다. run은 새 파드를 만드는 명령입니다.'},
  {ask: 'Deployment에 컨테이너가 ingest-api와 log-shipper 두 개 있습니다. kubectl patch --type=merge -p로 containers 목록에 ingest-api의 imagePullPolicy만 넣어 보냈습니다. 결과는?', opts: ['ingest-api 컨테이너의 imagePullPolicy만 바뀐다', 'containers 목록을 원소 하나짜리로 통째로 바꾸는 패치가 되어, log-shipper가 빠지고 image도 없는 모양이라 거절된다', 'merge 방식은 Deployment에 쓸 수 없어 항상 오류가 난다'], ans: 1, why: 'JSON merge patch는 목록을 짝지어 합치지 않고 통째로 바꿉니다. 결과가 image 없는 컨테이너 하나짜리 목록이라 API 서버가 거절합니다. 컨테이너 하나만 고치려면 name으로 짝을 맞추는 기본 strategic merge patch나, 경로를 직접 적는 --type=json을 씁니다.'},
  {ask: '시험이 2시간에 과제 16개입니다. 처음 10개를 80분에 풀었다면 남은 과제 하나에 쓸 수 있는 평균 시간은? 마지막 10분은 돌아보기에 남깁니다.', opts: ['약 5분', '약 7.5분', '약 4분'], ans: 0, why: '남은 시간은 120 − 80 − 10 = 30분이고 남은 과제는 6개라 30 ÷ 6 = 5분입니다. 원래 예산 7.5분(120 ÷ 16)보다 빠듯하니, 쉬운 과제부터 풀고 막히는 과제는 넘기는 편이 낫습니다.'},
]} />

## 영상으로 보기

- [CKA Exam Tips: How To Crack The Exam In 2023](https://www.youtube.com/watch?v=8LJibrSurKA): KodeKloud, 약 10분, 영어(2023년 영상이라 시험 버전과 환경은 이 페이지의 2026년 안내를 기준으로 봅니다)

<details>
<summary>더 깊이: jsonpath 문법, 세 가지 patch의 차이, apply와 create, 참고한 공식 문서</summary>

**jsonpath 문법 정리**: kubectl의 jsonpath는 식을 `{}`로 감쌉니다. `.`은 자식, `[n]`은 n번째 원소, `[*]`는 모든 원소, `..`은 깊이와 상관없이 그 이름을 모두 찾기, `[?(@.x=="y")]`는 조건 필터, `range`와 `end`는 반복입니다. 글자를 찍으려면 `{"\t"}`처럼 큰따옴표로 감쌉니다. 정규식은 지원하지 않으니 복잡한 가공은 `-o json`을 `jq`로 넘깁니다. 시험 호스트에는 공식 안내상 `yq`가 있습니다.

**`..namespace`가 하는 일**: `k config view --minify -o jsonpath='{..namespace}'`는 현재 context만 남긴 kubeconfig에서 이름이 namespace인 값을 깊이와 상관없이 찾습니다. 비어 있으면 기본 namespace는 `default`입니다.

**세 가지 patch**: strategic merge patch는 쿠버네티스가 필드마다 정해 둔 합치는 규칙(목록의 merge key, 예: 컨테이너는 `name`)을 따릅니다. JSON merge patch(RFC 7386)는 맵은 합치고 목록은 통째로 바꾸며, `null`을 넣으면 그 키를 지웁니다. JSON patch(RFC 6902)는 `add`, `remove`, `replace`, `test` 같은 연산 목록입니다. 커스텀 리소스에는 strategic merge가 되지 않아 merge나 json 방식을 씁니다.

**create와 apply**: `create -f`는 객체가 이미 있으면 실패하고, `apply -f`는 있으면 차이만 고칩니다. apply는 마지막으로 적용한 내용을 기록해 두고 다음 apply 때 "파일에서 빠진 필드"를 지울지 판단합니다. 시험에서는 둘 다 써도 되지만, 같은 파일을 여러 번 고쳐 적용할 것이면 처음부터 apply를 씁니다. `k diff -f 파일`은 apply 전에 무엇이 바뀔지 보여 줍니다.

**`kubectl run`의 옛 동작**: 예전 kubectl의 `run`은 옵션에 따라 Deployment나 Job도 만들었습니다. 지금은 파드만 만들므로 오래된 블로그의 `run --generator` 예시는 동작하지 않습니다.

**grace period**: `k delete pod debug --force --grace-period=0`은 kubelet의 종료 확인을 기다리지 않고 API에서 바로 지웁니다. 시험에서 시간을 아끼는 데는 쓸 만하지만, 운영에서 StatefulSet 파드에 쓰면 같은 이름의 파드가 잠깐 둘이 될 수 있어 조심합니다.

참고한 공식 문서 (2026년 12월 확인)

- kubectl 빠른 참조(자동완성, alias, jsonpath, patch, replace --force, sort-by): https://kubernetes.io/docs/reference/kubectl/quick-reference/
- kubectl JSONPath 지원: https://kubernetes.io/docs/reference/kubectl/jsonpath/
- kubectl 명령 레퍼런스(create, run, expose, set, patch): https://kubernetes.io/docs/reference/kubectl/generated/
- kubectl patch로 API 객체 고치기(strategic merge, merge, json): https://kubernetes.io/docs/tasks/manage-kubernetes-objects/update-api-object-kubectl-patch/
- 명령형 명령으로 객체 관리: https://kubernetes.io/docs/tasks/manage-kubernetes-objects/imperative-command/
- CKA·CKAD 시험 안내(시간, 과제 수, 환경, 단축키): https://docs.linuxfoundation.org/tc-docs/certification/tips-cka-and-ckad
- 시험 중 허용 자료: https://docs.linuxfoundation.org/tc-docs/certification/certification-resources-allowed
- CKA·CKAD 커리큘럼 v1.37: https://github.com/cncf/curriculum

</details>
