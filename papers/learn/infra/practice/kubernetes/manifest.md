---
title: 매니페스트 (manifest)
sidebar_position: 2
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

실무에서 자주 쓰는 Kubernetes <Term>매니페스트</Term>입니다. 매니페스트는 클러스터에 무엇을 띄울지 적은 YAML 파일입니다. 항목을 누르면 설명, 사용 목적, 복사해서 쓸 YAML, 자주 고치는 칸이 펼쳐집니다. `<APP_NAME>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다. 명령어는 [kubectl 명령어](./kubectl.md) 페이지에 따로 모았습니다.

## 쓰기 전에

매니페스트는 대부분 네 부분으로 되어 있습니다. ConfigMap과 Secret처럼 `spec` 대신 `data`를 쓰는 것도 있습니다.

| 칸 | 적는 것 |
| --- | --- |
| `apiVersion` | 이 종류가 속한 API 버전. `kubectl api-resources`로 확인 |
| `kind` | 만들 자원의 종류 |
| `metadata` | 이름, namespace, label |
| `spec` | 원하는 상태. 종류마다 칸이 다름 |

매니페스트끼리는 이름이나 <Term>label</Term>로 서로를 찾습니다. 적용은 됐는데 연결이 안 되면 대개 아래 중 하나가 어긋난 것입니다.

| 적는 곳 | 같아야 하는 곳 |
| --- | --- |
| Deployment의 `selector.matchLabels` | 같은 Deployment의 `template.metadata.labels` |
| Service의 `selector` | 파드의 label (`template.metadata.labels`) |
| Service의 `targetPort` | 앱이 실제로 듣는 포트 |
| Ingress의 `service.name`, `port.number` | Service의 이름과 `port` |
| `configMapRef`, `secretRef`, `claimName` | ConfigMap, Secret, PVC의 이름 (같은 namespace) |

적용하기 전에 서버에 물어보면 오타와 틀린 칸을 미리 찾을 수 있습니다.

```bash
# 저장하지 않고 검사만 하기
kubectl apply -f <FILE> --dry-run=server

# 지금 클러스터와 달라지는 부분 보기
kubectl diff -f <FILE>

# 적용하기. 폴더를 주면 안에 있는 파일을 모두 적용한다
kubectl apply -f <FILE>
```

한 파일에 여러 개를 적을 때는 사이에 `---` 줄을 넣습니다.

## 앱 띄우기

<details className="command">
<summary>`Deployment`: API 서버처럼 계속 떠 있는 앱</summary>

같은 <Term>파드</Term>를 정한 개수만큼 유지합니다. 이미지를 바꿔 적용하면 새 파드가 준비되는 대로 옛 파드를 내립니다.

**사용 목적**: 웹 서버, API, 큐에서 일을 꺼내 처리하는 worker처럼 파드끼리 구분할 필요가 없는 앱을 띄웁니다.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: <DEPLOYMENT_NAME>
  namespace: <NAMESPACE>
spec:
  replicas: 2
  selector:
    matchLabels:
      app: <APP_NAME>
  template:
    metadata:
      labels:
        app: <APP_NAME>             # 위 matchLabels와 같게
    spec:
      containers:
        - name: <CONTAINER_NAME>
          image: <IMAGE_NAME>:<TAG>
          ports:
            - containerPort: <CONTAINER_PORT>
          envFrom:
            - configMapRef:
                name: <CONFIGMAP_NAME>
            - secretRef:
                name: <SECRET_NAME>
          resources:
            requests:               # 노드를 고를 때 확보하는 양
              cpu: 200m
              memory: 512Mi
            limits:                 # 넘으면 컨테이너가 OOMKilled로 종료됨
              memory: 1Gi
          startupProbe:             # 다 뜰 때까지 기다림 (10초 x 30번)
            httpGet:
              path: /health
              port: <CONTAINER_PORT>
            periodSeconds: 10
            failureThreshold: 30
          readinessProbe:           # 실패하면 Service가 요청을 보내지 않음
            httpGet:
              path: /health
              port: <CONTAINER_PORT>
            periodSeconds: 10
          livenessProbe:            # 계속 실패하면 컨테이너를 다시 띄움
            httpGet:
              path: /health
              port: <CONTAINER_PORT>
            periodSeconds: 20
```

**자주 고치는 칸**

- `replicas`: 파드 개수입니다. HPA를 쓰면 이 줄을 지웁니다. 남겨 두면 적용할 때마다 이 숫자로 돌아갑니다.
- `envFrom`: <Term>ConfigMap</Term>이나 Secret을 쓰지 않으면 지웁니다. 가리키는 대상이 없으면 파드가 `CreateContainerConfigError`로 멈춥니다.
- `resources`: 처음에는 어림값을 적고 `kubectl top pods`로 실제 사용량을 보며 맞춥니다.
- `path`: 앱이 200을 돌려주는 주소로 바꿉니다. 없으면 `httpGet` 대신 `tcpSocket`으로 포트만 확인합니다.

**주의**: `selector`는 만든 뒤에 바꿀 수 없습니다. 바꾸려면 Deployment를 지우고 다시 만들어야 합니다.

자세한 설명: [파드와 디플로이먼트](../../kubernetes/pod-deployment.md), [상태 검사](../../kubernetes/probes.md)

</details>

<details className="command">
<summary>`StatefulSet`: DB처럼 파드마다 저장 공간이 따로 필요한 앱</summary>

파드 이름이 `<APP_NAME>-0`, `<APP_NAME>-1`처럼 고정되고 파드마다 <Term>PVC</Term>가 하나씩 생깁니다. 파드가 다시 떠도 같은 이름과 같은 저장 공간을 이어서 씁니다.

**사용 목적**: DB, Elasticsearch, Kafka처럼 데이터를 직접 저장하는 앱을 띄웁니다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: <SERVICE_NAME>
  namespace: <NAMESPACE>
spec:
  clusterIP: None                   # 파드마다 DNS 이름을 주는 headless Service
  selector:
    app: <APP_NAME>
  ports:
    - port: <CONTAINER_PORT>
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: <APP_NAME>
  namespace: <NAMESPACE>
spec:
  serviceName: <SERVICE_NAME>       # 위 Service 이름
  replicas: 1
  selector:
    matchLabels:
      app: <APP_NAME>
  template:
    metadata:
      labels:
        app: <APP_NAME>
    spec:
      containers:
        - name: <CONTAINER_NAME>
          image: <IMAGE_NAME>:<TAG>
          ports:
            - containerPort: <CONTAINER_PORT>
          volumeMounts:
            - name: data            # 아래 volumeClaimTemplates의 이름
              mountPath: <MOUNT_PATH>
  volumeClaimTemplates:             # 파드마다 PVC를 하나씩 만든다
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        storageClassName: <STORAGE_CLASS>
        resources:
          requests:
            storage: 20Gi
```

**자주 고치는 칸**

- `mountPath`: 앱이 데이터를 저장하는 경로입니다. PostgreSQL 이미지처럼 버전에 따라 경로가 다른 것도 있으니 이미지 문서를 확인합니다.
- `storage`: 나중에 줄일 수 없습니다.

**주의**

- `replicas`를 늘린다고 DB가 저절로 복제되지는 않습니다. 복제는 DB 설정이나 <Term k="Operator">operator</Term>가 맡습니다.
- StatefulSet을 지워도 PVC는 기본 설정에서 남습니다. 데이터까지 지우려면 PVC를 따로 지웁니다.

자세한 설명: [DaemonSet과 StatefulSet](../../workloads/daemonset-statefulset.md)

</details>

<details className="command">
<summary>`DaemonSet`: 노드마다 하나씩 띄우는 앱</summary>

<Term>노드</Term>마다 파드를 하나씩 띄웁니다. 노드가 늘면 새 노드에도 자동으로 뜨므로 `replicas`를 적지 않습니다.

**사용 목적**: 로그 수집기, 모니터링 에이전트처럼 모든 노드에 있어야 하는 프로그램을 띄웁니다.

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: <DAEMONSET_NAME>
  namespace: <NAMESPACE>
spec:
  selector:
    matchLabels:
      app: <APP_NAME>
  template:
    metadata:
      labels:
        app: <APP_NAME>
    spec:
      tolerations:                  # control plane 노드에도 띄울 때만 둔다
        - key: node-role.kubernetes.io/control-plane
          operator: Exists
          effect: NoSchedule
      containers:
        - name: <CONTAINER_NAME>
          image: <IMAGE_NAME>:<TAG>
          resources:
            requests:
              cpu: 50m
              memory: 100Mi
            limits:
              memory: 200Mi
          volumeMounts:
            - name: varlog
              mountPath: /var/log
              readOnly: true
      volumes:
        - name: varlog
          hostPath:                 # 노드의 폴더를 그대로 붙인다
            path: /var/log
```

**자주 고치는 칸**

- `hostPath.path`: 읽을 노드 폴더입니다. 필요 없으면 `volumes`와 `volumeMounts`를 함께 지웁니다.
- `resources`: 노드 수만큼 곱해지므로 작게 잡습니다.

자세한 설명: [DaemonSet과 StatefulSet](../../workloads/daemonset-statefulset.md)

</details>

## 설정과 비밀값

<details className="command">
<summary>`ConfigMap`: 설정값과 설정 파일</summary>

비밀이 아닌 설정을 이미지 밖에 둡니다. 짧은 값은 환경 변수로, 여러 줄짜리 내용은 파일로 넣습니다.

**사용 목적**: 같은 이미지를 개발과 운영에서 설정만 바꿔 씁니다.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: <CONFIGMAP_NAME>
  namespace: <NAMESPACE>
data:
  LOG_LEVEL: info
  API_TIMEOUT: "30"                 # 숫자와 true/false는 따옴표로 감싼다
```

값을 모두 환경 변수로 넣으려면 컨테이너에 `envFrom`을 적습니다.

```yaml
          envFrom:
            - configMapRef:
                name: <CONFIGMAP_NAME>
```

설정 파일은 ConfigMap을 따로 만들어 <Term>볼륨</Term>으로 붙입니다.

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: <FILE_CONFIGMAP_NAME>
  namespace: <NAMESPACE>
data:
  app.yaml: |                       # key가 파일 이름, 아래가 파일 내용
    server:
      port: 8080
```

```yaml
    spec:
      containers:
        - name: <CONTAINER_NAME>
          volumeMounts:
            - name: config
              mountPath: /app/config/app.yaml
              subPath: app.yaml     # 폴더를 덮지 않고 이 파일만 놓는다
      volumes:
        - name: config
          configMap:
            name: <FILE_CONFIGMAP_NAME>
```

**주의**: 환경 변수와 `subPath` 파일은 ConfigMap을 고쳐도 떠 있는 <Term>파드</Term>에 반영되지 않습니다. `kubectl rollout restart`로 파드를 다시 띄웁니다.

자세한 설명: [설정과 비밀값](../../kubernetes/configmap-secret.md)

</details>

<details className="command">
<summary>`Secret`: 아이디, 비밀번호, 토큰</summary>

비밀값을 담습니다. 쓰는 방법은 ConfigMap과 거의 같습니다.

**사용 목적**: 비밀번호를 이미지나 Deployment 매니페스트에 적지 않고 앱에 넣습니다.

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: <SECRET_NAME>
  namespace: <NAMESPACE>
type: Opaque
stringData:                         # 값을 그대로 적으면 저장할 때 base64로 바뀐다
  ID: testid
  PW: testpw
```

컨테이너에서는 `envFrom`으로 불러옵니다.

```yaml
          envFrom:
            - secretRef:
                name: <SECRET_NAME>
```

**주의**: 실제 비밀번호를 적은 파일은 git에 올리지 않습니다. <Term>base64</Term>는 누구나 풀 수 있습니다.

만들고, 확인하고, 비밀번호를 바꾸는 순서는 [Secret 시나리오](./kubectl.md#시나리오-아이디와-비밀번호를-secret으로-넣기)에 있습니다.

</details>

<details className="command">
<summary>`imagePullSecrets`: 비공개 레지스트리에서 이미지 받기</summary>

레지스트리 로그인 정보를 담은 Secret을 파드에 알려 줍니다. 독립된 자원이 아니라 파드 `spec`에 적는 칸입니다.

**사용 목적**: 사내 <Term>레지스트리</Term> 이미지를 받다가 인증 오류로 `ImagePullBackOff`가 나는 문제를 풉니다.

<Term>Secret</Term>은 명령으로 만드는 편이 간단합니다.

```bash
kubectl create secret docker-registry <SECRET_NAME> -n <NAMESPACE> \
  --docker-server=<REGISTRY> --docker-username=<USERNAME> --docker-password="$REGISTRY_TOKEN"
```

```yaml
    spec:
      imagePullSecrets:             # containers와 같은 깊이에 적는다
        - name: <SECRET_NAME>
      containers:
        - name: <CONTAINER_NAME>
          image: <REGISTRY>/<IMAGE_NAME>:<TAG>
```

**주의**: Secret은 파드와 같은 namespace에 있어야 합니다. namespace마다 하나씩 만듭니다.

레지스트리 없이 파일로 넣는 방법: [이미지 배포 시나리오](./image-scenarios.md#이미지-배포하기)

</details>

## 네트워크

<details className="command">
<summary>`Service`: 파드 앞에 두는 고정 주소</summary>

<Term>파드</Term>는 다시 뜰 때마다 IP가 바뀝니다. <Term>Service</Term>는 바뀌지 않는 이름과 주소를 주고 준비된 파드로 요청을 나눠 보냅니다.

**사용 목적**: 클러스터 안의 다른 앱이 `http://<SERVICE_NAME>:<SERVICE_PORT>`로 부를 수 있게 합니다. 다른 namespace에서는 `<SERVICE_NAME>.<NAMESPACE>`로 부릅니다.

```yaml
apiVersion: v1
kind: Service
metadata:
  name: <SERVICE_NAME>
  namespace: <NAMESPACE>
spec:
  type: ClusterIP
  selector:
    app: <APP_NAME>                 # 파드의 label과 같게
  ports:
    - name: http
      port: <SERVICE_PORT>          # 다른 앱이 부르는 포트
      targetPort: <CONTAINER_PORT>  # 앱이 실제로 듣는 포트
```

Ingress 없이 노드의 포트로 바로 열어야 하면 `type`을 `NodePort`로 바꿉니다.

```yaml
spec:
  type: NodePort
  selector:
    app: <APP_NAME>
  ports:
    - name: http
      port: <SERVICE_PORT>
      targetPort: <CONTAINER_PORT>
      nodePort: 30080               # 기본 범위 30000~32767. 생략하면 자동으로 정해진다
```

**자주 고치는 칸**

- `type`: 안에서만 쓰면 `ClusterIP`, 노드 포트로 열면 `NodePort`, 클라우드의 로드 밸런서를 붙이면 `LoadBalancer`입니다.

**주의**: 접속이 안 되면 `kubectl get endpointslices -l kubernetes.io/service-name=<SERVICE_NAME>`을 봅니다. 비어 있으면 `selector`와 파드 label이 다른 것입니다.

자세한 설명: [서비스](../../kubernetes/service.md)

</details>

<details className="command">
<summary>`Ingress`: 도메인과 경로로 밖에서 접속하기</summary>

밖에서 들어온 HTTP 요청을 도메인과 경로에 따라 Service로 보냅니다. 실제로 요청을 받는 것은 <Term>Ingress controller</Term>이므로 클러스터에 먼저 설치되어 있어야 합니다.

**사용 목적**: `https://<HOST>`로 들어온 요청을 앱에 연결하고 HTTPS 인증서를 붙입니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: <INGRESS_NAME>
  namespace: <NAMESPACE>
spec:
  ingressClassName: <INGRESS_CLASS>   # kubectl get ingressclass로 확인
  tls:                                # HTTPS를 쓰지 않으면 이 묶음을 지운다
    - hosts:
        - <HOST>
      secretName: <TLS_SECRET_NAME>
  rules:
    - host: <HOST>
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: <SERVICE_NAME>
                port:
                  number: <SERVICE_PORT>   # targetPort가 아니라 Service의 port
```

**자주 고치는 칸**

- `path`: `/api`처럼 나눠 여러 Service로 보낼 수 있습니다. `paths` 아래에 항목을 더합니다.
- `secretName`: 인증서 Secret입니다. `kubectl create secret tls`로 만들거나 <Term>cert-manager</Term>에 맡깁니다.

**주의**: 업로드 크기나 timeout은 표준 칸이 없어 controller마다 다른 <Term>annotation</Term>으로 정합니다. 쓰는 controller의 문서를 봅니다.

자세한 설명: [Ingress와 Gateway API](../../cluster/ingress-gateway.md)

</details>

<details className="command">
<summary>`NetworkPolicy`: 접속할 수 있는 파드 제한하기</summary>

고른 파드로 들어오는 연결을 허용 목록으로 바꿉니다. 목록에 없는 곳에서 오는 연결은 막힙니다.

**사용 목적**: DB에는 API 파드만 접속하게 합니다.

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: <POLICY_NAME>
  namespace: <NAMESPACE>
spec:
  podSelector:                      # 보호할 파드
    matchLabels:
      app: <DB_APP_NAME>
  policyTypes: ["Ingress"]          # 들어오는 연결만 제한한다
  ingress:
    - from:
        - podSelector:              # 접속을 허용할 파드 (같은 namespace)
            matchLabels:
              app: <API_APP_NAME>
      ports:
        - protocol: TCP
          port: <DB_PORT>
```

**주의**: 클러스터의 네트워크 플러그인(<Term>CNI</Term>)이 NetworkPolicy를 지원해야 동작합니다. 지원하지 않으면 오류 없이 적용되고 아무것도 막지 않으므로, 적용한 뒤 다른 파드에서 접속이 막히는지 확인합니다.

자세한 설명: [NetworkPolicy](../../cluster/network-policy.md)

</details>

## 저장 공간

<details className="command">
<summary>`PersistentVolumeClaim`: 파드가 다시 떠도 남는 저장 공간</summary>

필요한 크기와 방식을 적어 저장 공간을 요청합니다. <Term>StorageClass</Term>가 있으면 실제 볼륨은 자동으로 만들어집니다.

**사용 목적**: 업로드한 파일이나 처리 결과를 파드가 바뀌어도 남깁니다.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: <PVC_NAME>
  namespace: <NAMESPACE>
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: <STORAGE_CLASS>   # kubectl get storageclass로 확인
  resources:
    requests:
      storage: 10Gi
```

Deployment의 파드에는 이렇게 붙입니다.

```yaml
    spec:
      containers:
        - name: <CONTAINER_NAME>
          volumeMounts:
            - name: data
              mountPath: <MOUNT_PATH>
      volumes:
        - name: data                  # volumeMounts의 name과 같게
          persistentVolumeClaim:
            claimName: <PVC_NAME>
```

**자주 고치는 칸**

- `accessModes`: `ReadWriteOnce`는 노드 하나에서만, `ReadWriteMany`는 여러 노드에서 함께 읽고 씁니다. 파드를 여러 개 띄워 같은 폴더를 쓰려면 <Term>NFS</Term>처럼 `ReadWriteMany`를 지원하는 저장소가 필요합니다.
- `storageClassName`: 줄을 지우면 기본 StorageClass를 씁니다.

**주의**: 자동으로 만들어진 볼륨은 대개 PVC를 지우면 데이터까지 지워집니다. StorageClass의 `reclaimPolicy`가 `Delete`인지 `Retain`인지 먼저 봅니다.

자세한 설명: [볼륨과 PVC](../../kubernetes/volume-pvc.md)

</details>

<details className="command">
<summary>`PersistentVolume` (NFS): 이미 있는 NAS 폴더 붙이기</summary>

NAS에 있는 폴더를 <Term k="PV">PersistentVolume</Term>으로 등록하고 <Term>PVC</Term>로 가져다 씁니다. PV는 namespace에 속하지 않습니다.

**사용 목적**: 이미 문서가 쌓여 있는 NAS 폴더를 파드에서 읽습니다.

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: <PV_NAME>
spec:
  capacity:
    storage: 100Gi
  accessModes: ["ReadWriteMany"]
  persistentVolumeReclaimPolicy: Retain   # PVC를 지워도 NAS의 파일은 그대로 둔다
  storageClassName: ""                    # 자동으로 새 볼륨을 만들지 않게 비운다
  mountOptions:
    - nfsvers=4.1                         # NAS가 지원하는 버전으로
  nfs:
    server: <NAS_HOST>
    path: <NAS_EXPORT_PATH>
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: <PVC_NAME>
  namespace: <NAMESPACE>
spec:
  accessModes: ["ReadWriteMany"]
  storageClassName: ""                    # 줄을 지우지 말고 빈 값으로 둔다
  volumeName: <PV_NAME>                   # 위 PV를 콕 집어 연결한다
  resources:
    requests:
      storage: 100Gi
```

파드에 붙이는 방법은 위의 `PersistentVolumeClaim`과 같습니다. 읽기만 하면 `volumeMounts`에 `readOnly: true`를 더합니다.

**주의**

- 모든 노드에 NFS 클라이언트(`nfs-common`이나 `nfs-utils`)가 있어야 합니다. 없으면 파드가 `ContainerCreating`에서 멈춥니다.
- `Permission denied`가 나면 NAS 폴더의 소유자와 파드의 `securityContext.runAsUser`, `runAsGroup`을 맞춥니다.
- `capacity`에 적은 크기를 NFS가 제한해 주지는 않습니다. 용량 제한은 NAS에서 겁니다.

자세한 설명: [스토리지](../../cluster/storage-deep.md)

</details>

## 한 번 또는 정해진 시각에 돌리기

<details className="command">
<summary>`Job`: 한 번 돌고 끝나는 작업</summary>

파드를 띄워 작업이 성공할 때까지 돌립니다. 실패하면 정한 횟수만큼 다시 시도합니다.

**사용 목적**: DB migration, 데이터 일괄 적재, 색인 다시 만들기 같은 일회성 작업을 돌립니다.

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: <JOB_NAME>
  namespace: <NAMESPACE>
spec:
  backoffLimit: 3                   # 실패했을 때 다시 시도할 횟수
  activeDeadlineSeconds: 3600       # 1시간이 넘으면 멈춘다
  ttlSecondsAfterFinished: 86400    # 끝나고 하루 뒤 지운다
  template:
    spec:
      restartPolicy: Never          # Never나 OnFailure만 쓸 수 있다
      containers:
        - name: <CONTAINER_NAME>
          image: <IMAGE_NAME>:<TAG>
          command: ["python", "migrate.py"]
```

**자주 고치는 칸**

- `command`: 실행할 명령입니다. 빈칸 자리마다 나눠 적습니다.
- `activeDeadlineSeconds`: 가장 오래 걸릴 때보다 넉넉하게 잡습니다.

**주의**

- 같은 이름의 Job은 파드 부분을 고쳐 다시 적용할 수 없습니다. 지우고 다시 만들거나 이름을 바꿉니다.
- 다시 시도할 수 있으므로 같은 작업이 두 번 돌아도 문제없게 만듭니다.

자세한 설명: [Job과 CronJob](../../workloads/jobs.md)

</details>

<details className="command">
<summary>`CronJob`: 정해진 시각마다 돌리는 작업</summary>

<Term>cron</Term> 형식으로 적은 시각마다 <Term>Job</Term>을 만듭니다.

**사용 목적**: 매일 새벽 문서 동기화, 주기적인 백업과 정리를 돌립니다.

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: <CRONJOB_NAME>
  namespace: <NAMESPACE>
spec:
  schedule: "0 3 * * *"             # 분 시 일 월 요일. 매일 3시
  timeZone: Asia/Seoul              # 없으면 보통 UTC로 돈다
  concurrencyPolicy: Forbid         # 앞 작업이 안 끝났으면 건너뛴다
  startingDeadlineSeconds: 600      # 제때 못 떴으면 10분 안에서만 늦게라도 시작한다
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 3
  jobTemplate:
    spec:
      backoffLimit: 2
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: <CONTAINER_NAME>
              image: <IMAGE_NAME>:<TAG>
              command: ["python", "sync.py"]
```

**자주 고치는 칸**

- `schedule`: `*/10 * * * *`는 10분마다, `0 9 * * 1-5`는 평일 9시입니다.
- `concurrencyPolicy`: `Allow`는 겹쳐 돌리고(기본값), `Forbid`는 건너뛰고, `Replace`는 앞 작업을 멈추고 새로 돌립니다.

시각을 기다리지 않고 시험하려면 바로 한 번 돌립니다.

```bash
kubectl create job <JOB_NAME> --from=cronjob/<CRONJOB_NAME> -n <NAMESPACE>
```

자세한 설명: [Job과 CronJob](../../workloads/jobs.md)

</details>

## 늘리고 지키기

<details className="command">
<summary>`HorizontalPodAutoscaler`: 부하에 따라 파드 수 조절하기</summary>

파드의 평균 사용량을 보고 개수를 늘리거나 줄입니다.

**사용 목적**: 요청이 몰리는 시간에만 파드를 늘립니다.

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: <HPA_NAME>
  namespace: <NAMESPACE>
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: <DEPLOYMENT_NAME>
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70    # limits가 아니라 requests의 70%
```

**자주 고치는 칸**

- `maxReplicas`: 노드에 자리가 있고 DB 연결 수가 버틸 만큼만 잡습니다.
- `averageUtilization`: 낮출수록 일찍 늘어납니다.

**주의**

- 클러스터에 metrics-server가 있고 컨테이너에 `requests.cpu`가 적혀 있어야 합니다. 빠지면 `kubectl get hpa`의 TARGETS가 `<unknown>`으로 나옵니다.
- Deployment 매니페스트에서는 `replicas` 줄을 지웁니다.

자세한 설명: [오토스케일링](../../workloads/autoscaling.md)

</details>

<details className="command">
<summary>`PodDisruptionBudget`: 노드 점검 중에도 최소한은 남기기</summary>

`kubectl drain`처럼 계획된 작업으로 파드를 내릴 때 한꺼번에 내릴 수 있는 수를 제한합니다. 노드가 갑자기 죽는 경우는 막지 못합니다.

**사용 목적**: 노드를 업그레이드하는 동안 서비스가 끊기지 않게 합니다.

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: <PDB_NAME>
  namespace: <NAMESPACE>
spec:
  maxUnavailable: 1                 # 한 번에 하나까지만 내린다
  selector:
    matchLabels:
      app: <APP_NAME>
```

**주의**: `maxUnavailable` 대신 `minAvailable: 1`을 쓸 수도 있습니다. 이때 파드가 하나뿐이면 그 파드를 내릴 수 없어 `drain`이 끝나지 않습니다.

</details>

## namespace와 권한

<details className="command">
<summary>`Namespace`, `ResourceQuota`, `LimitRange`: 공간 나누고 사용량 제한하기</summary>

<Term k="namespace">Namespace</Term>는 자원을 묶는 공간입니다. <Term>ResourceQuota</Term>는 그 안에서 쓸 수 있는 전체 양을, <Term>LimitRange</Term>는 양을 적지 않은 컨테이너에 넣을 기본값을 정합니다.

**사용 목적**: 팀이나 환경별로 공간을 나누고 한쪽이 클러스터를 다 쓰지 못하게 합니다.

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: <NAMESPACE>
---
apiVersion: v1
kind: ResourceQuota
metadata:
  name: <QUOTA_NAME>
  namespace: <NAMESPACE>
spec:
  hard:
    requests.cpu: "8"
    requests.memory: 32Gi
    limits.memory: 64Gi
    pods: "50"
---
apiVersion: v1
kind: LimitRange
metadata:
  name: <LIMITRANGE_NAME>
  namespace: <NAMESPACE>
spec:
  limits:
    - type: Container
      defaultRequest:               # requests를 안 적었을 때
        cpu: 100m
        memory: 256Mi
      default:                      # limits를 안 적었을 때
        memory: 512Mi
```

**주의**

- ResourceQuota에 적은 항목을 컨테이너가 빠뜨리면 파드가 만들어지지 않습니다. LimitRange로 기본값을 함께 두는 이유입니다.
- Namespace를 지우면 안에 있는 자원이 모두 지워집니다.

자세한 설명: [자원 관리](../../workloads/resources.md)

</details>

<details className="command">
<summary>`ServiceAccount`, `Role`, `RoleBinding`: 앱에 필요한 권한만 주기</summary>

<Term>ServiceAccount</Term>는 파드가 쓰는 계정, <Term>Role</Term>은 할 수 있는 일의 목록입니다. <Term>RoleBinding</Term>이 둘을 잇습니다.

**사용 목적**: 앱이나 CI가 Kubernetes API를 부를 때 필요한 권한만 줍니다. API를 부르지 않는 앱에는 필요 없습니다.

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: <SERVICE_ACCOUNT_NAME>
  namespace: <NAMESPACE>
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: <ROLE_NAME>
  namespace: <NAMESPACE>
rules:
  - apiGroups: [""]                 # 파드, Service, ConfigMap은 빈 문자열
    resources: ["pods", "pods/log"]
    verbs: ["get", "list", "watch"]
  - apiGroups: ["batch"]            # Job은 batch, Deployment는 apps
    resources: ["jobs"]
    verbs: ["get", "list", "create"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: <ROLEBINDING_NAME>
  namespace: <NAMESPACE>
subjects:
  - kind: ServiceAccount
    name: <SERVICE_ACCOUNT_NAME>
    namespace: <NAMESPACE>
roleRef:                            # 만든 뒤에는 바꿀 수 없다
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: <ROLE_NAME>
```

파드 `spec`에 `serviceAccountName`을 적어야 이 계정을 씁니다.

```yaml
    spec:
      serviceAccountName: <SERVICE_ACCOUNT_NAME>
      containers:
        - name: <CONTAINER_NAME>
          image: <IMAGE_NAME>:<TAG>
```

권한이 맞게 들어갔는지는 그 계정으로 물어봅니다.

```bash
kubectl auth can-i create jobs -n <NAMESPACE> \
  --as=system:serviceaccount:<NAMESPACE>:<SERVICE_ACCOUNT_NAME>
```

**주의**: Job을 만들 수 있는 계정은 같은 namespace의 <Term>Secret</Term>을 붙인 파드도 띄울 수 있습니다. `create` 권한은 꼭 필요할 때만 줍니다.

자세한 설명: [RBAC](../../cluster/rbac.md)

</details>
