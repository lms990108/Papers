---
title: 아르고 CD와 깃옵스 (Argo CD, GitOps)
sidebar_position: 3
sidebar_custom_props:
  short: Argo CD
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import ArgocdDriftProblem from '@site/src/components/viz/infra/eco/ArgocdDriftProblem';
import ArgocdSyncLoop from '@site/src/components/viz/infra/eco/ArgocdSyncLoop';
import Term from '@site/src/components/Term';

<Term>Argo CD</Term>는 클러스터 안에 설치해 두면 git 저장소에 적힌 매니페스트와 클러스터의 실제 상태를 계속 비교하고, 다르면 git 쪽에 맞춰 주는 도구입니다. 이렇게 git을 배포의 유일한 기준으로 삼는 운영 방식을 <Term>GitOps</Term>라고 합니다. 예제로 말하면 `ingest-api`와 `agent-api`의 Deployment, Service, ConfigMap, `dump-storage` PVC를 사람이 서버에서 `kubectl apply`하지 않고, 저장소 `rag-deploy`에 commit하면 Argo CD가 namespace `rag`에 반영합니다.

이런 상황에서 쓰입니다.

- **배포**: 새 image tag를 저장소에 commit하면 몇 분 안에 클러스터가 그 tag로 바뀝니다. 누가 언제 무엇을 바꿨는지는 git 기록에 남습니다.
- **어긋남 감지**: 누가 서버에서 `kubectl edit`로 값을 바꾸면 화면에 OutOfSync로 뜨고, 설정에 따라 git 내용으로 되돌립니다.
- **환경·클러스터 여러 개**: dev, stg, prod 세 환경에 같은 앱을 올릴 때 설정 하나로 Application 여러 개를 만듭니다.
- **배포 순서**: PVC 디렉터리 준비 Job → 앱 → 배포 후 점검 순서를 지켜야 할 때 sync wave와 hook을 씁니다.

Argo CD는 CKA·CKAD 시험 범위가 아닙니다. 이 페이지는 실무 관점으로 쓰고, 2026년 12월 기준 최신인 Argo CD 3.6(3.6.7)으로 확인했습니다.

## 문제점

`kubectl apply`는 손에 쥔 파일을 클러스터에 덮어쓰는 명령입니다. 파일이 git에 있어도, 누가 어느 브랜치의 어느 파일을 언제 apply했는지는 클러스터가 기억하지 않습니다. 세 사람이 같은 서버에 들어가 각자 손을 대면 몇 주 뒤 클러스터는 아래 그림처럼 됩니다.

<ArgocdDriftProblem />

git에 적힌 원하는 상태와 클러스터의 실제 상태가 이렇게 벌어지는 것이 <Term>드리프트</Term>(drift)입니다. 그림의 다섯 줄 중 네 줄이 어긋났습니다.

- A는 아직 merge하지 않은 브랜치에서 새 tag를 apply했습니다. 다음 사람이 main을 apply하면 A의 배포가 소리 없이 옛 tag로 돌아갑니다.
- B가 `kubectl scale`로 늘린 replicas 4는 파일에 없습니다. 누가 apply하는 순간 1개로 줄어듭니다.
- C가 `kubectl edit`로 바꾼 `API_TIMEOUT` 1800은 왜 바꿨는지 어디에도 남지 않습니다.
- `kubectl apply`는 파일에 없는 객체를 지우지 않으므로 `ingest-api-debug` Service는 파일을 지웠는데도 클러스터에 남았습니다.

장애가 나서 "지금 클러스터에 무엇이 떠 있지?"라고 물으면 git은 답이 되지 못하고, `kubectl get`으로 하나씩 뒤져야 합니다. 클러스터를 새로 만들어 똑같이 올려야 할 때는 git의 main을 그대로 apply하면 지금 운영 중인 상태와 다른 것이 올라가니 더 곤란합니다. CI에서 `kubectl apply`를 돌리는 방식도 크게 다르지 않습니다. 손으로 하는 apply가 스크립트로 옮겨 갔을 뿐 apply 뒤에 누가 손댄 것은 여전히 모르고 CI 서버에 클러스터 관리자 권한이 있어야 합니다.

## GitOps 원칙

CNCF의 OpenGitOps 작업 그룹은 GitOps를 네 원칙(v1.0.0)으로 정리합니다. 예제에 대어 보면 이렇습니다.

| 원칙 | 뜻 | 예제에서 |
|---|---|---|
| 선언적 (Declarative) | 원하는 상태를 "무엇이어야 하는지"로 적는다 | Deployment·Service YAML. "replicas를 1 늘려라"가 아니라 "replicas: 1"로 적는다 |
| 버전 관리·불변 (Versioned and Immutable) | 원하는 상태를 고칠 수 없는 기록으로 보관하고 이력을 남긴다 | `rag-deploy` 저장소의 commit. tag를 바꾼 사람과 이유가 commit 메시지에 남는다 |
| 자동으로 당겨 옴 (Pulled Automatically) | 에이전트가 저장소에서 원하는 상태를 스스로 가져간다 | 클러스터 안의 Argo CD가 git을 읽는다. 밖에서 클러스터로 밀어 넣지 않는다 |
| 계속 조정 (Continuously Reconciled) | 에이전트가 실제 상태를 계속 보고 원하는 상태에 맞춘다 | 누가 `kubectl edit`를 해도 Argo CD가 다시 git대로 맞춘다 |

CI에서 `kubectl apply`하는 방식(push 방식)과 GitOps는 세 번째 원칙에서 달라집니다. push 방식은 클러스터 밖의 CI가 클러스터 자격 증명을 들고 있어야 하지만, pull 방식은 클러스터 안의 에이전트가 git 읽기 권한만 있으면 됩니다. 쿠버네티스 컨트롤러는 원하는 상태와 실제 상태를 비교해 차이를 메우는 일을 이미 합니다. 이 [조정 루프](../kubernetes/kubernetes-basics.md)를 클러스터 바깥의 git까지 넓힌 것이 네 번째 원칙입니다.

## Argo CD 구조

Argo CD는 클러스터 안 namespace `argocd`에 뜨는 몇 개의 Deployment와 StatefulSet 묶음입니다. 한 번 sync가 일어나는 흐름은 아래 그림과 같습니다.

<ArgocdSyncLoop />

- **repo-server**: 저장소 주소, revision, 경로를 받아 git을 clone하고, Helm이나 Kustomize를 돌려 평범한 매니페스트로 만듭니다(그림 ①). 같은 commit은 캐시해 두고 다시 렌더링하지 않습니다.
- **application-controller**: 핵심 컨트롤러입니다. repo-server가 만든 목표 상태(②)와 클러스터에서 watch한 실제 상태(③)를 비교해 상태를 적고, sync할 때 다른 것만 적용합니다(④). sync hook도 이 컨트롤러가 실행합니다.
- **api-server**: 웹 UI와 `argocd` CLI가 붙는 창구입니다. 로그인, 권한 확인, sync·rollback 요청, git webhook 수신을 맡습니다.
- **applicationset-controller**: ApplicationSet 한 장에서 Application을 여러 개 만들어 냅니다. 뒤에서 다룹니다.
- 그 밖에 캐시용 redis, SSO 연동용 dex, 알림을 보내는 notifications-controller가 함께 뜹니다. 렌더링한 매니페스트를 git에 다시 commit하는 source hydrator(3.6 기준 beta)를 켜면 commit-server도 뜹니다.

설치는 공식 매니페스트를 그대로 씁니다. CRD가 커서 client-side apply로는 annotation 크기 제한에 걸리므로 3.x 문서는 `--server-side`를 붙이라고 안내합니다. 운영에서는 `stable` 대신 버전을 고정합니다.

```bash
kubectl create namespace argocd
kubectl apply -n argocd --server-side --force-conflicts \
  -f https://raw.githubusercontent.com/argoproj/argo-cd/v3.6.7/manifests/install.yaml

argocd admin initial-password -n argocd            # 처음 admin 비밀번호
kubectl -n argocd port-forward svc/argocd-server 8080:443   # https://localhost:8080
```

## Application: 무엇을 어디에

Argo CD에서 배포 단위는 <Term>Application</Term>이라는 CRD(쿠버네티스에 새로 등록한 객체 종류, [API 버전과 CRD](../workloads/api-and-crd.md) 참고)입니다. "이 저장소의 이 경로를, 이 클러스터의 이 namespace에"를 적은 한 장입니다. 저장소 `rag-deploy`는 이렇게 나눠 둡니다.

```text
rag-deploy/
  apps/
    ingest-api/
      base/                  # deployment.yaml, service.yaml, configmap.yaml, kustomization.yaml
      overlays/dev/          # kustomization.yaml (dev용 replicas, tag)
      overlays/prod/
    agent-api/ ...
  shared/
    dump-storage-pvc.yaml
```

prod의 `ingest-api`를 맡는 Application은 이렇습니다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: ingest-api-prod
  namespace: argocd                    # Application 자체는 argocd namespace에 둔다
  finalizers:
    - resources-finalizer.argocd.argoproj.io   # Application을 지우면 배포한 객체도 지운다
spec:
  project: default
  source:
    repoURL: https://git.example.com/team/rag-deploy.git
    targetRevision: main               # 브랜치, tag, commit SHA 중 하나
    path: apps/ingest-api/overlays/prod
  destination:
    server: https://kubernetes.default.svc   # Argo CD가 설치된 그 클러스터
    namespace: rag
  syncPolicy:
    syncOptions:
      - CreateNamespace=true           # rag namespace가 없으면 만든다
```

- **source**: 원하는 상태가 있는 곳입니다. `targetRevision: main`이면 main의 최신 commit을 따라가고, `v1.4.0` 같은 tag나 commit SHA를 적으면 거기에 고정됩니다.
- **destination**: 배포할 클러스터와 namespace입니다. 다른 클러스터는 `argocd cluster add`로 등록한 뒤 `server`에 그 주소를, 또는 `name`에 등록한 이름을 적습니다(둘 중 하나만).
- **project**: <Term>AppProject</Term>를 가리킵니다. `default`는 아무 저장소에서 아무 곳에나 배포할 수 있으니, 팀이 여럿이면 "rag 팀은 rag-deploy 저장소에서 namespace rag에만"처럼 범위를 좁힌 AppProject를 만듭니다.
- **finalizer**: 붙어 있으면 Application을 지울 때 배포한 객체도 함께 지웁니다. 없으면 Application만 사라지고 객체는 남습니다.

이 파일을 `kubectl apply -n argocd -f`로 한 번 올리면 그 뒤로는 `rag-deploy` 저장소만 고치면 됩니다. Application 파일 자체도 git에 두고 다른 Application이 관리하게 하는 구성을 app of apps라고 부릅니다.

## sync 상태와 health 상태

Argo CD 화면에는 Application마다 상태가 두 개 붙습니다. 서로 다른 질문에 답하므로 따로 읽습니다.

- <Term>sync 상태</Term>: "클러스터가 git과 같은가?" `Synced`(같음), `OutOfSync`(다름), `Unknown`(비교 실패).
- <Term>health 상태</Term>: "떠 있는 것이 제대로 돌아가는가?" `Healthy`, `Progressing`(진행 중), `Degraded`(실패), `Suspended`(일시 정지), `Missing`(없음), `Unknown`.

health는 종류마다 판단 기준이 있습니다. Deployment는 새 template으로 바뀐 파드 수가 replicas와 같아야 `Healthy`이고, PVC는 `Bound`여야 `Healthy`입니다. 파드가 `CrashLoopBackOff`나 `ImagePullBackOff`면 `Degraded`입니다. Application의 health는 하위 객체 중 가장 나쁜 것을 따라가는데, 나쁜 순서는 Healthy → Suspended → Progressing → Missing → Degraded → Unknown입니다.

두 상태를 겹쳐 보면 지금 무슨 일이 있는지 읽힙니다.

| sync | health | 뜻 | 할 일 |
|---|---|---|---|
| Synced | Healthy | git대로 떠 있고 정상 | 없음 |
| Synced | Progressing | 방금 sync했고 롤링 업데이트 중 | 기다림 |
| Synced | Degraded | git대로 올렸는데 안 뜸. 예: 오타 난 tag로 `ImagePullBackOff` | git을 고침 |
| OutOfSync | Healthy | 잘 돌지만 git과 다름. 예: 누가 `kubectl scale` | git에 반영하거나 sync로 되돌림 |

예를 들어 `ingest-api-prod`가 관리하는 객체가 ConfigMap, Deployment, Service 셋이고 새 tag를 commit한 직후라 Deployment만 롤링 업데이트 중이면, Service는 `Healthy`, Deployment는 `Progressing`입니다. ConfigMap은 health를 따지지 않는 종류라 셈에서 빠집니다. 가장 나쁜 것이 `Progressing`이므로 Application도 `Progressing`입니다. 새 tag를 잘못 적어 이미지를 못 받으면 Deployment가 `Degraded`가 되고 Application도 `Degraded`가 됩니다. sync 상태는 그동안 내내 `Synced`입니다. git에 적힌 대로 올렸기 때문입니다.

## 자동 sync, prune, selfHeal

`syncPolicy`가 비어 있으면 Argo CD는 차이를 보여 주기만 하고, 사람이 UI의 SYNC 버튼이나 `argocd app sync ingest-api-prod`를 눌러야 적용합니다. 자동으로 맞추게 하려면 `automated`를 켭니다.

```yaml
  syncPolicy:
    automated:
      prune: true        # git에서 사라진 객체를 클러스터에서도 지운다 (기본 false)
      selfHeal: true     # 클러스터에서 직접 바꾼 것을 git대로 되돌린다 (기본 false)
    syncOptions:
      - CreateNamespace=true
    retry:
      limit: 5
      backoff: {duration: 5s, factor: 2, maxDuration: 3m}
```

automated, prune, selfHeal은 각각 따로 켭니다.

- **automated**: git에 새 commit이 생겨 OutOfSync가 되면 자동으로 sync합니다. Argo CD는 기본으로 120초마다 저장소를 보고 최대 60초의 jitter(한꺼번에 몰리지 않게 섞는 임의 지연)를 더하므로, commit 후 늦어도 3분 안에 알아챕니다. git 서버에 webhook을 걸면 바로 알아챕니다.
- <Term>prune</Term>: git에서 파일을 지운 객체를 클러스터에서도 지웁니다. 꺼 두면 그림의 `ingest-api-debug` 같은 객체는 OutOfSync로 표시만 되고 남습니다. 자동 sync는 기본으로 아무것도 지우지 않습니다.
- <Term>selfHeal</Term>: git은 그대로인데 클러스터가 바뀐 경우에도 sync합니다. 꺼 두면 클러스터에서 직접 바꾼 것은 OutOfSync로 남고 다음 commit 때 덮어써집니다.

시간 순서로 따라가 봅시다. 10:00:00에 `ingest-api` tag를 `20261217.101500`으로 바꾼 commit을 push했습니다. webhook이 없으면 Argo CD는 다음 확인 시점, 예를 들어 10:01:40에 새 commit을 보고 OutOfSync로 바꾼 뒤 자동 sync합니다. Deployment template이 바뀌었으니 그 뒤는 [롤링 업데이트](../kubernetes/pod-deployment.md)가 그대로 일어납니다.

10:30에 누가 `kubectl -n rag scale deploy ingest-api --replicas=4`를 했습니다. controller는 클러스터를 watch하고 있어서 몇 초 안에 OutOfSync가 됩니다. selfHeal이 켜져 있으면 self-heal 대기 시간(기본 5초)이 지난 뒤 다시 sync해 replicas를 1로 돌립니다. 꺼져 있으면 replicas 4로 계속 돌다가, 다음 commit이 sync될 때 1로 돌아갑니다. 어느 쪽이든 "늘리려면 git을 고친다"는 규칙이 강제됩니다.

자동 sync에는 알아 둘 규칙이 몇 가지 있습니다.

- **같은 commit은 한 번만 시도합니다.** 자동 sync가 실패하면 같은 commit과 같은 파라미터로는 다시 시도하지 않습니다(selfHeal이 켜져 있으면 예외). 일시적인 실패를 견디려면 위 YAML처럼 `retry`를 둡니다. 5초에서 시작해 2배씩 늘리면 5, 10, 20, 40, 80초 뒤 다시 시도합니다.
- **자동 sync가 켜진 Application은 Argo CD의 rollback 기능을 쓸 수 없습니다.** 3.6 문서 기준입니다. 되돌리기는 GitOps답게 git에서 `git revert`로 합니다.
- **HPA와 replicas가 다툽니다.** [오토스케일링](../workloads/autoscaling.md)의 HPA가 replicas를 6으로 올렸는데 git에 `replicas: 1`이 적혀 있으면, selfHeal이 1로 되돌리고 HPA가 다시 올리기를 되풀이합니다. HPA를 쓰는 Deployment는 매니페스트에서 `replicas`를 빼거나 `ignoreDifferences`로 그 필드를 비교에서 뺍니다.

### 지우면 안 되는 것: Prune=false

prune은 편하지만 위험도 있습니다. 예를 들어 누가 `shared/dump-storage-pvc.yaml`을 다른 디렉터리로 옮기는 commit을 하면 이 Application 입장에서는 PVC가 git에서 사라졌으니 prune 대상입니다. PVC가 지워지면 StorageClass의 reclaim 정책이 `Delete`일 때 그 안의 덤프 파일도 볼륨째 사라집니다. 데이터를 담은 객체에는 annotation으로 예외를 둡니다.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: dump-storage
  namespace: rag
  annotations:
    argocd.argoproj.io/sync-options: Prune=false,Delete=false   # prune 때도, Application 삭제 때도 남긴다
```

`Prune=false`가 붙은 객체는 git에서 사라지면 OutOfSync로 표시만 되고 지워지지 않습니다. `Delete=false`는 Application을 지울 때 finalizer가 지우는 대상에서도 뺍니다.

## sync wave와 hook

한 번의 sync 안에서도 순서가 필요할 때가 있습니다. 예제에서는 이런 순서를 원한다고 합시다.

1. 덤프 디렉터리 `/usr/src/data/dump/v2`를 만들고 소유자를 uid 1000으로 바꾸는 Job. 앱이 uid 1000으로 도는데 root가 만든 디렉터리에는 쓰지 못하기 때문입니다.
2. ConfigMap과 PVC
3. `agent-api`, 그다음 `ingest-api`
4. 배포가 끝나면 `/health`를 불러 보는 점검 Job

Argo CD는 이 순서를 두 장치로 정합니다.

- <Term>sync hook</Term>: 일반 객체를 적용하는 단계 앞뒤에 실행할 객체입니다. 보통 Job입니다. 단계는 `PreSync`(적용 전), `Sync`(적용과 함께), `PostSync`(적용이 끝나고 모두 Healthy가 된 뒤), `SyncFail`(실패했을 때)이고, Application을 지운 뒤 도는 `PostDelete`(2.10부터)도 있습니다.
- <Term>sync wave</Term>: 같은 단계 안의 순서를 정하는 정수입니다. 적지 않으면 0이고 음수도 됩니다. 작은 번호부터 적용하고, 한 wave의 객체가 모두 Healthy가 되어야 다음 wave로 넘어갑니다. wave 사이에는 기본 2초를 쉽니다.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: dump-dir-init
  namespace: rag
  annotations:
    argocd.argoproj.io/hook: PreSync
    argocd.argoproj.io/hook-delete-policy: BeforeHookCreation   # 다음 sync 때 옛 Job을 지우고 새로 만든다
spec:
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: init
          image: busybox:1.37
          command: ["sh", "-c", "mkdir -p /dump/v2 && chown -R 1000:1000 /dump/v2"]
          volumeMounts: [{name: dump, mountPath: /dump}]
      volumes:
        - name: dump
          persistentVolumeClaim: {claimName: dump-storage}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: agent-api
  namespace: rag
  annotations:
    argocd.argoproj.io/sync-wave: "1"     # ConfigMap·PVC(wave 0) 다음
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ingest-api
  namespace: rag
  annotations:
    argocd.argoproj.io/sync-wave: "2"     # agent-api가 Healthy가 된 뒤
```

한 sync 안에서 적용 순서는 단계 → wave 번호 → 종류(Namespace가 먼저, 일반 객체, 그다음 CRD로 만든 객체) → 이름 순으로 정해집니다. 위 예를 따라가면 PreSync의 `dump-dir-init` Job이 끝나고, Sync 단계의 wave 0(ConfigMap, PVC, Service) → 2초 쉼 → wave 1(`agent-api`)이 Healthy가 될 때까지 기다림 → 2초 쉼 → wave 2(`ingest-api`) 순입니다. PostSync 점검 Job이 있으면 마지막에 돕니다. PreSync Job이 실패하면 sync가 거기서 멈추고 앱은 바뀌지 않습니다.

`hook-delete-policy`를 적지 않으면 `BeforeHookCreation`으로 동작합니다. 다음 sync 때 같은 이름의 옛 Job을 지우고 새로 만든다는 뜻입니다. 성공하면 바로 지우려면 `HookSucceeded`를 씁니다.

## Helm과 Kustomize 소스

`source.path`에 `kustomization.yaml`이 있으면 Argo CD가 알아서 Kustomize로, `Chart.yaml`이 있으면 Helm으로 렌더링합니다. 둘 다 없으면 디렉터리의 YAML을 그대로 씁니다. 렌더링은 repo-server가 하고, 클러스터에는 결과 매니페스트만 apply됩니다.

[Helm](./helm.md) 차트를 쓰는 예입니다. Helm 차트 저장소에서 바로 가져오면 `chart`와 차트 버전을 적습니다.

```yaml
  source:
    repoURL: https://charts.example.com/team
    chart: ingest-api
    targetRevision: 0.4.2              # 차트 버전
    helm:
      valuesObject:                    # values 파일 대신 바로 적는 값
        image: {tag: "20261217.101500"}
        replicaCount: 2
```

Argo CD는 `helm install`이 아니라 `helm template`과 같은 방식으로 렌더링한 뒤 apply합니다. 그래서 `helm list`에 이 릴리스가 나오지 않고, `helm rollback`도 쓸 수 없습니다. 이력은 git과 Argo CD가 관리합니다. 차트의 Helm hook은 비슷한 Argo CD hook으로 바꿔 실행됩니다.

[Kustomize](./kustomize.md) overlay를 쓰면 위의 `ingest-api-prod`처럼 `path`만 overlay 디렉터리로 두면 됩니다. Application에서 image를 덮어쓸 수도 있습니다.

```yaml
    kustomize:
      images:
        - registry.example.com/team/ingest-api:20261217.101500
```

다만 이렇게 Application에 적은 값은 저장소 밖에 있는 설정이라, 이미지 tag는 overlay의 `kustomization.yaml`에 두는 편이 git 기록이 깔끔합니다. 차트는 공개 저장소의 것을 쓰고 values 파일만 우리 저장소에 두고 싶으면 `sources`(복수)로 두 저장소를 묶고 `ref`로 values 파일을 가리킵니다.

## ApplicationSet: 환경과 클러스터 여러 개

`ingest-api`와 `agent-api` 두 앱을 dev, stg, prod 세 환경에 올리면 Application이 2 × 3 = 6장 필요합니다. 내용은 거의 같고 경로와 namespace만 다릅니다. <Term>ApplicationSet</Term>은 이 여섯 장을 틀 하나와 값 목록으로 만들어 냅니다.

```yaml
apiVersion: argoproj.io/v1alpha1
kind: ApplicationSet
metadata:
  name: rag-apps
  namespace: argocd
spec:
  goTemplate: true
  generators:
    - matrix:
        generators:
          - list:
              elements: [{app: ingest-api}, {app: agent-api}]
          - list:
              elements:
                - {env: dev,  cluster: https://kubernetes.default.svc}
                - {env: stg,  cluster: https://stg-api.example.com}
                - {env: prod, cluster: https://prod-api.example.com}
  template:
    metadata:
      name: '{{.app}}-{{.env}}'
    spec:
      project: default
      source:
        repoURL: https://git.example.com/team/rag-deploy.git
        targetRevision: main
        path: 'apps/{{.app}}/overlays/{{.env}}'
      destination:
        server: '{{.cluster}}'
        namespace: rag
      syncPolicy:
        automated: {prune: true, selfHeal: true}
```

generator가 값의 목록을 만들고, template에 값을 끼워 Application을 찍어 냅니다. 여기서는 앱 2개 목록과 환경 3개 목록을 matrix로 곱해 `ingest-api-dev`부터 `agent-api-prod`까지 6장이 생깁니다. 환경이 하나 늘면 목록에 한 줄을 넣으면 되고, ApplicationSet에서 빠진 Application은 기본으로 지워집니다.

generator는 이 밖에도 여러 가지입니다. 대표적으로 Cluster는 Argo CD에 등록된 클러스터마다 하나씩, Git은 저장소의 디렉터리나 파일 구조를 보고 Application을 만듭니다. Pull Request는 열린 PR마다 미리보기 환경을 만들고 Matrix는 둘을 곱하며 Merge는 둘을 합칩니다. 클러스터가 수십 개면 Cluster generator에 label 조건을 걸어 "label `env=prod`인 클러스터 전부"처럼 씁니다.

## 이미지 tag를 갱신하는 흐름

GitOps에서는 새 이미지를 레지스트리에 올리는 것만으로는 배포가 되지 않습니다. 누군가 저장소의 tag를 바꾸는 commit을 해야 합니다. 두 가지 길이 있습니다.

**CI가 매니페스트 저장소를 고칩니다.** 가장 흔한 구성입니다. 앱 저장소의 CI가 이미지를 빌드해 `20261217.101500` tag로 push한 뒤, 이어서 `rag-deploy` 저장소를 clone해 tag를 바꾸고 commit·push합니다.

```bash
# CI의 마지막 단계 (앱 저장소 CI가 rag-deploy 저장소에 쓰기 권한을 가진다)
cd rag-deploy/apps/ingest-api/overlays/dev
kustomize edit set image registry.example.com/team/ingest-api:20261217.101500
git commit -am "ingest-api dev: 20261217.101500" && git push
```

CI가 가진 권한이 클러스터 관리자 권한에서 매니페스트 저장소 쓰기 권한으로 줄어듭니다. prod는 CI가 바로 commit하지 않고 PR을 열어 사람이 merge하게 하면 승인 절차가 git의 리뷰로 바뀝니다.

**Argo CD Image Updater가 레지스트리를 지켜봅니다.** 별도 컨트롤러가 레지스트리의 tag 목록을 주기적으로 읽어 조건에 맞는 새 tag가 생기면 반영합니다. 2026년 12월 기준 v1.5이고, v1.x부터는 Application annotation이 아니라 `ImageUpdater` CRD로 설정합니다. 예제의 tag는 `20261216.092613`처럼 날짜·시각이라 글자 순으로 정렬해도 최신이 맨 뒤에 오므로 `alphabetical` 전략이 맞습니다.

반영 방법(write-back)은 `argocd`와 `git` 중에서 고릅니다. 기본값인 `argocd`는 Application의 파라미터를 API로 바로 고칩니다. 설정이 필요 없는 대신 git에 남지 않고, Application을 git에서 다시 만들면 사라집니다. `git`을 고르면 저장소에 `.argocd-source-<앱 이름>.yaml` 파일이나 `kustomization.yaml`을 commit합니다. GitOps 원칙을 지키려면 `git`을 씁니다. Image Updater는 Helm이나 Kustomize로 렌더링하는 Application만 지원합니다.

두 방법 모두 tag가 매번 새로워야 합니다. 같은 tag로 이미지를 덮어쓰면 git은 바뀌지 않으니 Argo CD는 할 일이 없고, 바뀌더라도 `imagePullPolicy: IfNotPresent`인 노드는 옛 이미지를 씁니다. 날짜 tag를 매번 새로 붙이는 습관은 GitOps에서도 그대로 필요합니다.

## 비밀값은 git에 두지 않는다

GitOps는 "클러스터의 모든 것이 git에 있다"를 목표로 하지만, `ingest-api-auth` Secret의 계정과 비밀번호를 평문으로 commit하면 안 됩니다. base64는 암호화가 아닙니다. 보통 셋 중 하나를 씁니다.

- **Sealed Secrets**: 클러스터의 공개 키로 암호화한 `SealedSecret`을 commit하고, 클러스터 안 컨트롤러가 풀어 Secret을 만듭니다.
- **External Secrets Operator**: git에는 "Vault나 클라우드 비밀 저장소의 이 항목을 Secret으로 만들어라"는 `ExternalSecret`만 두고 값은 외부에 둡니다.
- **SOPS**: 파일 안 값을 KMS나 age 키로 암호화해 commit하고, 렌더링할 때 복호화합니다. Argo CD에서는 플러그인을 붙여 씁니다.

어느 것을 고를지와 설정은 [비밀값 관리](./secrets-management.md)에서 다룹니다.

## Flux와 비교

GitOps 도구로는 Flux도 많이 씁니다. 둘 다 CNCF graduated 프로젝트이고 pull 방식 원칙은 같습니다. 2026년 12월 기준 Flux는 v2.10입니다.

| | Argo CD | Flux |
|---|---|---|
| 구성 | Application CRD 중심, 컨트롤러 몇 개 | 소스·Kustomize·Helm 등 역할별 컨트롤러 묶음 |
| 화면 | 웹 UI가 기본 포함 | 기본 UI 없음, CLI와 외부 대시보드 |
| 이미지 자동 갱신 | 별도 프로젝트 Image Updater | image-reflector·image-automation 컨트롤러가 Flux 구성 요소 |
| 여러 환경 | ApplicationSet | Kustomization을 경로마다 둠 |
| 권한 | Argo CD 자체 RBAC와 SSO | 쿠버네티스 RBAC를 그대로 씀 |

화면에서 상태를 보며 여러 팀이 함께 쓰는 곳은 Argo CD를, CLI와 쿠버네티스 객체만으로 가볍게 운영하려는 곳은 Flux를 고르는 경우가 많습니다.

## Argo CD 3.x에서 바뀐 것

2.x 시절 글이나 설정을 가져다 쓸 때 걸리는 차이입니다. 2025년 3.0에서 큰 변경이 있었고 그 뒤 3.6까지 왔습니다.

- **추적 방식**: Argo CD가 "이 객체는 내 것"이라고 표시하는 방법이 label(`app.kubernetes.io/instance`)에서 annotation(`argocd.argoproj.io/tracking-id`)으로 바뀌었습니다. 다른 도구가 같은 label을 써서 생기던 충돌이 줄었습니다.
- **권한 세분화**: Application에 대한 `update`·`delete` 권한이 그 아래 객체로 저절로 이어지지 않습니다. 파드 로그 보기도 `logs, get` 권한이 따로 있어야 합니다.
- **기본 제외 목록**: `Endpoints`, `EndpointSlice`, `Lease`처럼 컨트롤러가 수시로 고치는 객체를 기본으로 추적에서 뺍니다.
- **저장소 설정 위치**: `argocd-cm` ConfigMap에 저장소를 적던 옛 방식이 없어졌습니다. 저장소 정보는 Secret으로 등록합니다.
- **health 저장 위치**: 객체별 health를 Application 객체 안에 저장하지 않습니다. `argocd app list` 대신 `argocd app get`으로 봅니다.
- **3.6**: `ServerSideApply=true`를 쓰면 비교도 server-side diff로 하고, OpenTelemetry 추적 설정이 바뀌었습니다.

## 흔한 실수

- **Application 삭제가 운영 객체 삭제로 이어짐**: finalizer가 있는 Application을 지우면 배포한 Deployment와 PVC까지 지웁니다. Application만 정리하려면 `argocd app delete --cascade=false`를 쓰고, 데이터가 든 객체에는 `Delete=false`를 붙여 둡니다.
- **`kubectl edit`가 되돌아감**: selfHeal이 켜진 Application의 객체는 직접 고쳐도 5초 남짓 뒤 git대로 돌아갑니다. 급한 장애 대응으로 직접 바꿔야 하면 그 Application의 자동 sync를 잠시 끄고, 끝나면 git에 반영한 뒤 다시 켭니다.
- **namespace가 없어 sync 실패**: `destination.namespace`가 없으면 sync가 실패합니다. `CreateNamespace=true`를 쓰거나 namespace를 매니페스트에 넣습니다.
- **CRD와 그 CRD로 만든 객체를 한 번에 올리기**: CRD가 아직 등록되지 않아 dry-run에서 실패합니다. CRD를 앞 wave에 두거나 객체에 `SkipDryRunOnMissingResource=true`를 붙입니다.
- **controller 메모리 부족**: 클러스터 객체를 모두 캐시하므로 객체가 많은 클러스터에서는 application-controller 메모리를 넉넉히 주고, 필요하면 여러 개로 나눕니다(sharding).

## 정리

1. GitOps는 git을 배포의 유일한 기준으로 삼는 방식
   - OpenGitOps 4원칙: 선언적, 버전 관리·불변, 자동으로 당겨 옴, 계속 조정
   - 손으로 하는 `kubectl apply`는 드리프트(git과 클러스터의 어긋남)를 만들고 지운 객체를 남김
2. Argo CD는 클러스터 안에서 git을 읽어 맞추는 컨트롤러 묶음
   - repo-server가 렌더링, application-controller가 비교·적용, api-server가 UI·CLI 창구
3. Application은 "이 저장소의 이 경로를 이 클러스터·namespace에"
   - 상태는 둘: sync(git과 같은가)와 health(제대로 도는가). Application health는 하위 객체 중 가장 나쁜 것
4. 자동 sync, prune, selfHeal은 따로 켬
   - 기본 120초 + jitter 최대 60초로 3분 안에 새 commit을 알아챔. webhook이면 바로
   - 데이터가 든 PVC에는 `Prune=false,Delete=false`
   - HPA를 쓰면 매니페스트에서 replicas를 뺌
5. 순서는 hook(PreSync, Sync, PostSync, SyncFail, PostDelete)과 sync wave(기본 0, 작은 수부터, Healthy 확인 후 다음)
6. Helm은 `helm template`처럼 렌더링되어 `helm list`에 안 나옴. ApplicationSet은 generator로 Application을 여러 장 만듦
7. 이미지 tag 갱신은 CI가 매니페스트 저장소에 commit하거나 Image Updater(v1.x, `ImageUpdater` CRD, write-back은 `git` 권장)
8. 비밀값은 평문으로 commit하지 않음. Sealed Secrets, External Secrets, SOPS

## 퀴즈

<Quiz items={[
  {ask: 'ingest-api-prod Application에 automated만 켜고 prune과 selfHeal은 끈 상태입니다. 저장소에서 ingest-api-debug Service 파일을 지우는 commit을 push했습니다. 3분 뒤 클러스터의 ingest-api-debug Service는 어떻게 됩니까?', opts: ['지워진다', '남아 있고 Application은 OutOfSync로 표시된다', '남아 있고 Application은 Synced로 표시된다'], ans: 1, why: '자동 sync는 새 commit을 적용하지만 prune이 꺼져 있으면 git에서 사라진 객체를 지우지 않습니다. 그 객체는 git과 다르므로 OutOfSync(지워야 함)로 표시됩니다. 지우려면 prune을 켜거나 수동 sync에서 prune을 고릅니다.'},
  {ask: 'Application이 관리하는 객체가 Service(Healthy), PVC(Healthy), Deployment 두 개(하나는 Progressing, 하나는 Degraded)입니다. Application의 health는 무엇입니까?', opts: ['Healthy', 'Progressing', 'Degraded'], ans: 2, why: 'Application health는 하위 객체 중 가장 나쁜 것을 따릅니다. 나쁜 순서는 Healthy → Suspended → Progressing → Missing → Degraded → Unknown이므로 Degraded입니다.'},
  {ask: 'ConfigMap·PVC는 wave를 적지 않았고, agent-api Deployment는 sync-wave 1, ingest-api Deployment는 sync-wave 2, 디렉터리 준비 Job은 PreSync hook입니다. agent-api 새 이미지가 ImagePullBackOff로 뜨지 못하면 ingest-api는 어떻게 됩니까?', opts: ['wave 2라서 agent-api와 상관없이 2초 뒤 적용된다', 'wave 1의 agent-api가 Healthy가 되지 않아 ingest-api는 적용되지 않는다', 'PreSync Job이 다시 실행된다'], ans: 1, why: 'Argo CD는 한 wave의 객체가 모두 Healthy가 되어야 다음 wave로 넘어갑니다. ImagePullBackOff인 Deployment는 Healthy가 아니므로 wave 2는 적용되지 않습니다. 순서를 지키려는 장치가 의존하는 앱이 먼저 망가졌을 때 뒤 앱을 보호하는 역할도 합니다.'},
]} />

## 영상으로 보기

- [Argo CD 이해하기 1편: 컨셉](https://www.youtube.com/watch?v=cLgzqc_hwIg): 악분 일상, 약 8분

<details>
<summary>더 깊이: 비교 방식, 동기화 옵션, 여러 클러스터 운영, 참고한 공식 문서</summary>

**무엇을 "다르다"고 보는가**: application-controller는 git의 매니페스트와 클러스터 객체를 그대로 비교하지 않습니다. 쿠버네티스가 채워 넣는 기본값과 `status`는 무시하고, 3.0부터는 `status` 필드 차이를 기본으로 보지 않습니다. 다른 컨트롤러가 일부러 바꾸는 필드(예: HPA가 바꾸는 replicas, 웹훅이 넣는 사이드카)는 `ignoreDifferences`에 JSON 경로나 `managedFieldsManagers`로 적어 비교에서 뺍니다. sync할 때도 그 필드를 건드리지 않게 하려면 `RespectIgnoreDifferences=true`를 함께 씁니다.

**자주 쓰는 sync 옵션**

- `ServerSideApply=true`: `kubectl apply --server-side`로 적용합니다. 큰 CRD나 다른 도구와 필드를 나눠 쓰는 객체에 씁니다. 3.6부터는 이 옵션을 쓰면 비교도 server-side diff로 해서 API 서버에 dry-run 요청이 더 갑니다.
- `ApplyOutOfSyncOnly=true`: 다른 객체만 apply합니다. 객체가 수천 개인 Application에서 sync 시간을 줄입니다.
- `PruneLast=true`: 지우는 일을 다른 객체가 모두 Healthy가 된 뒤 마지막에 합니다.
- `Replace=true`: apply 대신 replace를 씁니다. 객체를 지웠다 만들 수 있어 위험하니 꼭 필요한 객체에만 annotation으로 붙입니다.
- `FailOnSharedResource=true`: 다른 Application이 이미 관리하는 객체가 있으면 sync를 실패시킵니다. 두 Application이 같은 ConfigMap을 번갈아 덮어쓰는 사고를 막습니다.

**여러 클러스터**: Argo CD 하나가 여러 클러스터를 관리하는 허브 구성과, 클러스터마다 Argo CD를 두는 구성이 있습니다. 허브는 화면 하나로 다 보이지만 모든 클러스터의 관리자 자격 증명이 허브 한 곳에 모이고 허브가 멈추면 모든 배포가 멈춥니다. 클러스터가 많아지면 application-controller를 여러 replica로 늘려 클러스터를 나눠 맡기는 sharding을 켭니다.

**rollback과 자동 sync**: 3.6 안정 문서는 자동 sync가 켜진 Application의 rollback을 막습니다. 개발 중인 다음 버전 문서에는 rollback한 revision을 기억해 두고 자동 sync를 잠시 멈추는 기능이 적혀 있지만, 2026년 12월 기준 정식 버전에서 확인하지 못했습니다.

**Argo 프로젝트 자격증**: Linux Foundation의 CAPA(Certified Argo Project Associate)는 Argo CD(34%), Argo Workflows, [Argo Rollouts](./argo-rollouts.md), Argo Events를 다룹니다. Argo CD 영역은 기본 개념, sync, Application, Helm·Kustomize 구성, 조정 패턴입니다. CKA에는 "Helm과 Kustomize로 클러스터 구성 요소 설치"가 있지만 Argo CD 자체는 CKA·CKAD 범위에 없습니다. 시험 범위는 [CKA·CKAD 범위 지도](../certification/cka-ckad.md)에 정리했습니다.

참고한 공식 문서 (2026년 12월 확인, Argo CD 3.6.7, Image Updater 1.5.1, Flux 2.10.2)

- OpenGitOps 원칙 v1.0.0: https://opengitops.dev/
- Argo CD 구조: https://argo-cd.readthedocs.io/en/stable/operator-manual/architecture/
- 설치: https://argo-cd.readthedocs.io/en/stable/getting_started/
- Application 명세: https://argo-cd.readthedocs.io/en/stable/user-guide/application-specification/
- 자동 sync, prune, selfHeal, 확인 주기: https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/
- sync 옵션: https://argo-cd.readthedocs.io/en/stable/user-guide/sync-options/
- sync wave와 hook: https://argo-cd.readthedocs.io/en/stable/user-guide/sync-waves/
- health: https://argo-cd.readthedocs.io/en/stable/operator-manual/health/
- ApplicationSet generator: https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Generators/
- source hydrator: https://argo-cd.readthedocs.io/en/stable/user-guide/source-hydrator/
- 2.14 → 3.0 업그레이드: https://argo-cd.readthedocs.io/en/stable/operator-manual/upgrading/2.14-3.0/
- 3.5 → 3.6 업그레이드: https://argo-cd.readthedocs.io/en/stable/operator-manual/upgrading/3.5-3.6/
- Argo CD Image Updater: https://argocd-image-updater.readthedocs.io/en/stable/
- Image Updater write-back: https://argocd-image-updater.readthedocs.io/en/stable/basics/update-methods/
- CAPA 커리큘럼: https://github.com/cncf/curriculum/tree/main/capa

</details>
