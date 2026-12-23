---
title: Kubernetes
sidebar_position: 0
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

쿠버네티스를 쓰면서 자주 찾는 명령어, YAML, 상황별 순서를 모았습니다.

| 하려는 일 | 볼 페이지 |
| --- | --- |
| 파드 상태를 보고 배포하고 되돌린다 | [kubectl 명령어](./kubectl.md) |
| `ImagePullBackOff`, `CrashLoopBackOff` 같은 상태만 보고 원인을 찾는다 | [트러블슈팅](./troubleshooting.md) |
| Deployment, Service, PVC 같은 YAML을 복사해서 쓴다 | [매니페스트](./manifest.md) |
| 이미지를 클러스터에 올리거나 이미지를 못 찾는 원인을 찾는다 | [이미지 배포 시나리오](./image-scenarios.md) |
| 노드에 접속해 컨테이너와 이미지를 직접 다룬다 | [containerd](./containerd.md) |

개념부터 보려면 [쿠버네티스 기초](../../kubernetes/)를 먼저 읽습니다.

## 배포 예시 시나리오 (Example Scenario)

앱 이미지를 만들어 고객사나 사내 클러스터에 올리는 과정을 처음부터 끝까지 이어 놓았습니다. 서버가 <Term>레지스트리</Term>에 접근할 수 있으면 A로, 접근할 수 없으면 B로 이미지를 옮긴 뒤 둘 다 설치·교체로 이어집니다.

| 순서 | A. 레지스트리에 접근이 가능할 때 | B. 접근이 불가능할 때 (파일 반입) |
| --- | --- | --- |
| 개발 PC | 빌드 → 태그 붙이기 → push | 빌드 → 파일로 저장 → 옮기기 |
| 서버 | 할 일 없음 | 파일 확인 → import → 사내 레지스트리에 push |
| 공통 | `deployment.yaml`의 `image` 수정 → 적용 → 확인 | 왼쪽과 같음 |

`<TAG>`는 `release-20260115.093000`처럼 빌드한 날짜와 시각을 넣으면 겹치지 않고, 어느 이미지가 최신인지도 바로 보입니다.

### A. 레지스트리에 접근이 가능할 때

개발 PC의 Dockerfile이 있는 폴더에서 이미지를 만들어 올립니다.

```bash
# 1. 서버 CPU에 맞춰 이미지를 만든다
docker buildx build --platform linux/amd64 --provenance=false --sbom=false \
  --load -t <IMAGE_NAME>:<TAG> .

# 2. 레지스트리 주소로 태그를 붙인다
docker tag <IMAGE_NAME>:<TAG> <REGISTRY>/<IMAGE_NAME>:<TAG>

# 3. 올린다
docker push <REGISTRY>/<IMAGE_NAME>:<TAG>
```

`--provenance=false --sbom=false`는 빌드 이력 같은 부가 정보를 이미지에 붙이지 않는 옵션입니다. 이 정보가 붙은 이미지를 제대로 읽지 못하는 오래된 레지스트리나 도구가 있어서 뺍니다.

그다음 `deployment.yaml`의 `image`를 `<REGISTRY>/<IMAGE_NAME>:<TAG>`로 고치고 [설치·교체](#설치교체)로 넘어갑니다. 이미지는 적용할 때 <Term>노드</Term>가 알아서 받습니다.

### B. 접근이 불가능할 때 (파일 반입)

개발 PC에서 A의 1번처럼 이미지를 만든 뒤 파일로 저장합니다. 옮기다 파일이 깨졌는지 확인할 수 있게 체크섬 파일도 함께 만듭니다.

```bash
# 1. 이미지를 압축 파일로 저장한다
docker save <IMAGE_NAME>:<TAG> | gzip > <IMAGE_NAME>_<TAG>.tar.gz

# 2. 체크섬을 만든다 (macOS. 리눅스에서는 sha256sum)
shasum -a 256 <IMAGE_NAME>_<TAG>.tar.gz > <IMAGE_NAME>_<TAG>.tar.gz.sha256
```

두 파일을 USB나 SFTP로 서버에 옮깁니다. 처음 설치한다면 YAML 파일도 함께 옮깁니다. 서버에서는 root로 다음을 실행합니다.

```bash
# 3. 파일이 온전한지 확인한다. OK가 나와야 한다
sha256sum -c <IMAGE_NAME>_<TAG>.tar.gz.sha256

# 4. 쿠버네티스가 보는 곳에 이미지를 넣는다
ctr -n k8s.io images import <IMAGE_NAME>_<TAG>.tar.gz

# 5. 사내 레지스트리(Harbor 등)가 있으면 올린다
nerdctl login <INTERNAL_REGISTRY>
nerdctl -n k8s.io tag <IMAGE_NAME>:<TAG> <INTERNAL_REGISTRY>/<IMAGE_NAME>:<TAG>
nerdctl -n k8s.io push <INTERNAL_REGISTRY>/<IMAGE_NAME>:<TAG>
```

`deployment.yaml`의 `image`에 적을 이름은 사내 레지스트리가 있는지에 따라 다릅니다.

| 사내 레지스트리 | 할 일 | `image`에 적을 이름 |
| --- | --- | --- |
| 있음 | 노드 한 대에서 5번까지 | `<INTERNAL_REGISTRY>/<IMAGE_NAME>:<TAG>` |
| 없음 | <Term>파드</Term>가 뜰 수 있는 노드마다 3번과 4번 | `docker.io/library/<IMAGE_NAME>:<TAG>` |

사내 레지스트리가 없으면 `imagePullPolicy`를 `IfNotPresent`로 둡니다. `Always`면 노드에 이미지가 있어도 받으러 나가다 실패합니다.

### 설치·교체

무엇을 바꾸는지에 따라 적용할 파일이 다릅니다.

**처음 설치**: YAML을 현장 값으로 고치고 [계정 Secret을 만든 뒤](./kubectl.md#시나리오-아이디와-비밀번호를-secret으로-넣기) 모두 적용합니다.

```bash
kubectl apply -f configmap.yaml -f pvc.yaml -f service.yaml -f deployment.yaml
```

**이미지 교체**: `image`의 태그만 바꿔 적용합니다. 파드는 저절로 새것으로 바뀌므로 지우거나 재시작하지 않아도 됩니다.

```bash
kubectl apply -f deployment.yaml
```

**설정 변경**: 환경 변수로 넣은 <Term>ConfigMap</Term>과 <Term>Secret</Term>은 파드가 뜰 때 한 번만 읽습니다. 적용한 뒤 재시작해야 반영됩니다.

```bash
kubectl apply -f configmap.yaml
kubectl rollout restart deploy/<DEPLOYMENT_NAME> -n <NAMESPACE>
```

### 확인하고 되돌리기

```bash
# 새 파드가 다 뜰 때까지 기다린다
kubectl rollout status deploy/<DEPLOYMENT_NAME> -n <NAMESPACE>
```

파드가 떴다고 끝은 아닙니다. 테스트 데이터를 하나 보내 처리 건수가 늘었는지, 실패가 0건인지, 결과 파일이나 DB에 제대로 남았는지까지 봅니다.

문제가 있으면 `image`를 이전 태그로 바꿔 다시 적용합니다. 요청을 쌓아 두고 처리하는 앱이라면 대기 중인 작업이 0건인지 먼저 확인합니다. 새 버전이 쌓아 둔 작업을 옛 버전이 처리하지 못할 수 있기 때문입니다.

### 주의할 점

- 이미지를 다시 만들면 태그도 새로 붙입니다. 태그가 같으면 노드에 남은 옛 이미지가 그대로 뜰 수 있습니다.
- `kubectl delete -f <DIRECTORY>`로 폴더째 지우지 않습니다. <Term>PVC</Term>까지 지워져 저장한 파일을 잃을 수 있습니다.

막히면 [트러블슈팅](./troubleshooting.md)에서 상태별 원인을 찾고, 다른 방법으로 이미지를 옮기는 경우는 [이미지 배포 시나리오](./image-scenarios.md)를 봅니다.
