---
title: containerd
sidebar_position: 5
mdx:
  format: mdx
---

import Term from '@site/src/components/Term';

containerd는 이미지를 받고 <Term>컨테이너</Term>를 실제로 돌리는 프로그램입니다. Docker도 안에서 containerd를 쓰고, <Term>쿠버네티스</Term>는 Docker를 거치지 않고 containerd를 바로 부릅니다. 쿠버네티스 1.24에서 Docker를 이어 주던 부분(<Term>dockershim</Term>)이 빠졌기 때문입니다. 그래서 요즘 노드에 접속하면 `docker` 명령이 없거나, 있어도 `docker ps`에 파드가 나오지 않습니다. Docker로 만든 이미지는 규격이 같아 containerd에서도 그대로 돕니다.

이 페이지는 노드에서 쓰는 도구들의 차이를 먼저 설명하고 이어서 명령어를 정리합니다. 이미지를 <Term>폐쇄망</Term>에 넣거나 파드가 이미지를 못 찾는 상황별 순서는 [이미지 배포 시나리오](./image-scenarios.md)에 있습니다.

아래 명령어를 누르면 설명, 사용 목적, 대표 옵션, 자주 쓰는 형태가 펼쳐집니다. `<CONTAINER_ID>`처럼 꺾쇠로 감싼 부분은 실제 값으로 바꿉니다. 대부분 <Term>root</Term> 권한이 필요해 예시에 `sudo`를 붙였습니다. 설치는 [kubeadm](../../cluster/kubeadm.md), 노드가 고장 났을 때 보는 순서는 [클러스터 장애 확인](../../cluster/cluster-troubleshooting.md)에 있습니다.

## 도구 고르기

`kubectl`은 클러스터 전체에 명령하고, 나머지는 보통 접속한 서버 한 대에 명령합니다. 이름이 비슷해 보여도 말을 거는 상대가 다릅니다.

| 도구 | 상대 | 언제 쓰나 |
|---|---|---|
| `kubectl` | 쿠버네티스 <Term>API 서버</Term> | 배포, 파드 상태, 로그. 평소에는 이것만 씁니다. |
| `crictl` | 노드의 컨테이너 런타임 | 노드에서 파드, 컨테이너, 로그, 이미지를 볼 때. `kubectl`이 안 될 때 씁니다. |
| `ctr` | 노드의 containerd | 이미지를 파일로 넣고 뺄 때. containerd와 함께 설치됩니다. |
| `nerdctl` | 노드의 containerd | Docker처럼 띄우고 빌드할 때. 따로 설치합니다. |
| `docker` | Docker | 개발 PC에서 빌드하고 실행할 때. |

비슷한 자리에서 쓰는 도구가 더 있습니다.

- `podman`: 상주 프로그램 없이 컨테이너를 띄웁니다. 명령이 Docker와 거의 같고 Red Hat 계열 서버에서 많이 씁니다.
- `buildah`: 이미지 빌드만 합니다. Docker가 없는 CI에서 씁니다.
- `skopeo`: 이미지를 PC에 받지 않고 <Term>레지스트리</Term>에서 레지스트리로 복사합니다.

## load와 import의 차이

둘 다 tar 파일로 된 이미지를 넣는 일입니다. 도구마다 이름이 다르고 이미지가 들어가는 곳도 다릅니다. `kubectl`에는 이런 명령이 없습니다. API 서버에 요청만 보내는 도구라서 노드에 이미지를 넣지 못합니다.

| 명령 | 이미지가 들어가는 곳 |
|---|---|
| `docker load -i <FILE>.tar` | Docker |
| `ctr -n k8s.io images import <FILE>.tar` | 그 노드의 containerd |
| `nerdctl --namespace k8s.io load -i <FILE>.tar` | 그 노드의 containerd |
| `kind load docker-image <IMAGE_NAME>:<TAG>` | PC에 띄운 kind 시험 클러스터 |

Docker와 쿠버네티스가 같은 서버에 있어도 `docker load`로 넣은 이미지는 보통 파드에서 쓸 수 없습니다. 바로 아래에서 설명할 칸이 다르기 때문입니다.

## -n이 두 가지인 이유

`kubectl -n`과 `ctr -n`은 둘 다 namespace를 뜻하지만 서로 관계없는 개념입니다.

| 명령 | 나누는 것 | 값의 예 |
|---|---|---|
| `kubectl -n <NAMESPACE>` | 쿠버네티스 안의 파드, Service 같은 자원을 팀이나 환경별로 | `default`, `kube-system`, 직접 만든 이름 |
| `ctr -n k8s.io` | containerd 하나를 함께 쓰는 프로그램별로 | 쿠버네티스는 `k8s.io`, Docker는 `moby` |

파드가 쿠버네티스의 어느 namespace에 있든 containerd에서는 모두 `k8s.io` 칸에 들어갑니다. 그래서 `ctr -n <NAMESPACE>`에 쿠버네티스 namespace를 적으면 아무것도 나오지 않습니다.

이미지를 넣었는데 쿠버네티스에서 안 보인다면 대개 `k8s.io`를 빠뜨린 것입니다. `ctr`과 `nerdctl`은 따로 적지 않으면 `default` 칸에 넣습니다. `ctr`에는 `-n k8s.io`, `nerdctl`에는 `--namespace k8s.io`를 붙입니다. `crictl`은 처음부터 쿠버네티스가 쓰는 칸을 보므로 붙이지 않습니다.

## 상태와 설정 확인

<details className="command">
<summary>`systemctl status containerd`</summary>

containerd가 살아 있는지 보여 줍니다. containerd는 파드가 아니라 노드의 <Term>systemd</Term> 서비스로 돌기 때문에 `kubectl`이 아니라 `systemctl`과 `journalctl`로 봅니다. containerd를 재시작해도 이미 떠 있던 컨테이너는 보통 계속 돕니다. 컨테이너마다 붙어 있는 <Term>shim</Term>이라는 작은 프로세스가 따로 돌기 때문입니다.

**사용 목적**: 노드가 `NotReady`이거나 <Term>파드</Term>가 `ContainerCreating`에서 멈췄을 때 런타임부터 확인합니다.

**대표 옵션**

- `status`: 지금 상태와 마지막 로그 몇 줄을 보여 줍니다.
- `restart`: 다시 시작합니다. `config.toml`을 고친 뒤에 씁니다.
- `enable --now`: 지금 켜고 재부팅 뒤에도 자동으로 켜지게 합니다.

**자주 쓰는 형태**

```bash
sudo systemctl status containerd

# 최근 30분 로그만 보기
sudo journalctl -u containerd --since "30 min ago" --no-pager

# 설정을 고친 뒤 재시작
sudo systemctl restart containerd
```

</details>

<details className="command">
<summary>`containerd config dump`</summary>

containerd가 읽는 설정을 합쳐서 보여 줍니다. 설정 파일은 `/etc/containerd/config.toml`이고 여기에 적지 않은 항목은 기본값으로 채워져 나옵니다. 1.x와 2.x는 설정 항목의 경로가 다르므로 인터넷에서 찾은 설정을 붙이기 전에 `containerd --version`부터 확인합니다.

**사용 목적**: 사내 레지스트리 경로나 <Term>cgroup 드라이버</Term> 같은 설정을 제대로 적었는지 확인합니다.

**대표 옵션**

- `config default`: 기본 설정을 출력합니다. 설정 파일을 처음 만들 때 씁니다.
- `config dump`: 설정 파일과 기본값을 합친 결과를 출력합니다.
- `config migrate`: 옛 형식의 설정을 최신 형식으로 바꿔 출력합니다. 파일을 고치지는 않습니다.

**자주 쓰는 형태**

```bash
containerd --version

# 레지스트리 설정 경로와 cgroup 드라이버 확인
sudo containerd config dump | grep -E 'config_path|SystemdCgroup'

# 기본 설정 파일 만들기 (기존 파일은 먼저 백업)
sudo cp /etc/containerd/config.toml /etc/containerd/config.toml.bak
containerd config default | sudo tee /etc/containerd/config.toml > /dev/null
```

**주의**: 기본 설정으로 덮어쓰면 레지스트리나 GPU 런타임처럼 따로 넣은 설정이 사라집니다. 운영 노드에서는 파일을 통째로 바꾸지 말고 필요한 줄만 고칩니다.

</details>

<details className="command">
<summary>`crictl config --set runtime-endpoint=unix:///run/containerd/containerd.sock`</summary>

`crictl`이 어느 런타임에 붙을지 정해 `/etc/crictl.yaml`에 저장합니다. 정해 두지 않으면 알려진 <Term k="소켓(실무)">소켓</Term>을 차례로 시도하느라 경고가 나오고 느려질 수 있습니다.

**사용 목적**: 노드에서 `crictl`을 처음 쓸 때 한 번 해 둡니다.

**대표 옵션**

- `--set`: 값을 바꿉니다. 쉼표로 이어 여러 개를 줄 수 있습니다.
- `--get`: 값 하나를 봅니다.
- `--list`: 전체 설정을 봅니다.

**자주 쓰는 형태**

```bash
sudo crictl config --set runtime-endpoint=unix:///run/containerd/containerd.sock,image-endpoint=unix:///run/containerd/containerd.sock

sudo crictl config --list
```

</details>

<details className="command">
<summary>`crictl info`</summary>

런타임의 상태와 설정을 JSON으로 보여 줍니다. `RuntimeReady`와 `NetworkReady` 두 값을 먼저 봅니다. `NetworkReady`가 `false`이면 대개 <Term>CNI</Term> 플러그인이 설치되지 않았거나 `/etc/cni/net.d`에 설정이 없는 것입니다.

**사용 목적**: 노드가 `NotReady`일 때 런타임 문제인지 네트워크 플러그인 문제인지 가릅니다.

**자주 쓰는 형태**

```bash
sudo crictl info

# 상태만 보기
sudo crictl info | grep -C 4 -E 'RuntimeReady|NetworkReady'

# 런타임 이름과 버전
sudo crictl version
```

</details>

## 노드에서 파드와 컨테이너 보기

<details className="command">
<summary>`crictl pods`</summary>

이 노드에 있는 <Term>파드 샌드박스</Term> 목록을 보여 줍니다. 샌드박스는 파드마다 하나씩 만드는 실행 공간이고, 파드의 컨테이너들이 그 안에서 네트워크를 함께 씁니다. 여기 나오는 POD ID를 다른 명령의 `-p`에 넘깁니다.

**사용 목적**: <Term>API 서버</Term>가 죽어 `kubectl`을 못 쓸 때 노드에 어떤 파드가 있는지 봅니다.

**대표 옵션**

- `--name`: 파드 이름으로 거릅니다. 정규식입니다.
- `--namespace`: 쿠버네티스 namespace로 거릅니다.
- `-s`, `--state`: `ready`나 `notready`인 것만 봅니다.
- `-q`, `--quiet`: ID만 출력합니다.

**자주 쓰는 형태**

```bash
sudo crictl pods --namespace <NAMESPACE>

# 파드 이름으로 ID를 찾아 그 안의 컨테이너 보기
sudo crictl ps -a -p "$(sudo crictl pods --name <POD_NAME> --latest -q)"
```

</details>

<details className="command">
<summary>`crictl ps`</summary>

이 노드의 컨테이너 목록을 보여 줍니다. `docker ps`와 비슷하지만 쿠버네티스가 띄운 컨테이너만 나옵니다. ATTEMPT 칸은 몇 번째로 다시 만든 컨테이너인지를 나타내며 이 숫자가 크면 계속 죽고 있는 것입니다.

**사용 목적**: 컨테이너가 떠 있는지, 죽었다면 언제 죽었는지 확인합니다. <Term>컨트롤 플레인</Term> 노드에서 kube-apiserver나 etcd가 죽었는지 볼 때 특히 많이 씁니다.

**대표 옵션**

- `-a`, `--all`: 끝난 컨테이너까지 보여 줍니다.
- `--name`: 컨테이너 이름으로 거릅니다. 정규식입니다.
- `-p`, `--pod`: 파드 ID로 거릅니다.
- `-s`, `--state`: `running`, `exited` 같은 상태로 거릅니다.
- `-r`, `--resolve-image-path`: 이미지 ID 대신 이미지 이름을 보여 줍니다.

**자주 쓰는 형태**

```bash
# 죽은 것까지 포함해 API 서버 찾기
sudo crictl ps -a --name kube-apiserver

# 다시 뜨는지 지켜보기
sudo watch crictl ps --name kube-apiserver
```

</details>

<details className="command">
<summary>`crictl logs <CONTAINER_ID>`</summary>

컨테이너의 로그를 보여 줍니다. 파드 이름이 아니라 `crictl ps -a`에 나오는 컨테이너 ID를 줍니다. ID는 앞 몇 글자만 써도 됩니다.

**사용 목적**: `kubectl logs`를 쓸 수 없을 때 컨테이너가 남긴 마지막 오류를 봅니다.

**대표 옵션**

- `-f`, `--follow`: 새 로그를 계속 이어서 보여 줍니다.
- `--tail`: 마지막 n줄만 봅니다.
- `--since`: `10m`처럼 최근 시간만 봅니다.
- `-p`, `--previous`: 다시 뜨기 전 컨테이너의 로그를 봅니다.
- `-t`, `--timestamps`: 시각을 함께 보여 줍니다.

**자주 쓰는 형태**

```bash
sudo crictl logs --tail 50 <CONTAINER_ID>

# 가장 최근에 만들어진 API 서버 컨테이너의 로그
sudo crictl logs --tail 50 "$(sudo crictl ps -a --name kube-apiserver --latest -q)"
```

**주의**: 컨테이너가 이미 지워졌으면 나오지 않습니다. 이때는 `/var/log/pods/` 아래의 파일을 직접 봅니다.

</details>

<details className="command">
<summary>`crictl inspect <CONTAINER_ID>`</summary>

컨테이너의 상태와 설정을 JSON으로 보여 줍니다. <Term>종료 코드</Term>, 끝난 이유, <Term>마운트</Term>, 호스트에서 본 프로세스 번호(pid)가 들어 있습니다. 파드는 `crictl inspectp`, 이미지는 `crictl inspecti`로 봅니다.

**사용 목적**: 컨테이너가 왜 끝났는지, 어떤 경로가 마운트됐는지 확인합니다.

**대표 옵션**

- `-o`, `--output`: `json`, `yaml`, `go-template`, `table` 중에 고릅니다.
- `--template`: `-o go-template`과 함께 써서 원하는 값만 뽑습니다.

**자주 쓰는 형태**

```bash
# 종료 코드와 이유
sudo crictl inspect <CONTAINER_ID> | grep -E '"(exitCode|reason|finishedAt)"'

# 호스트에서 본 프로세스 번호
sudo crictl inspect -o go-template --template '{{.info.pid}}' <CONTAINER_ID>
```

</details>

<details className="command">
<summary>`crictl exec -it <CONTAINER_ID> sh`</summary>

돌고 있는 컨테이너 안에서 명령을 실행합니다. 컨테이너 안에 그 프로그램이 있어야 하므로 셸이 없는 이미지에서는 `sh`를 띄울 수 없습니다.

**사용 목적**: `kubectl exec`가 안 될 때 노드에서 바로 컨테이너 안을 확인합니다.

**대표 옵션**

- `-i`, `--interactive`: 키보드 입력을 넘깁니다.
- `-t`, `--tty`: 터미널을 붙입니다.
- `-s`, `--sync`: 명령이 끝날 때까지 기다렸다가 결과를 받습니다. `--timeout`과 함께 쓸 수 있습니다.

**자주 쓰는 형태**

```bash
sudo crictl exec -it <CONTAINER_ID> sh

# 명령 하나만 실행
sudo crictl exec <CONTAINER_ID> cat /etc/resolv.conf
```

</details>

<details className="command">
<summary>`crictl stats`</summary>

컨테이너별 CPU와 메모리, 디스크 사용량을 보여 줍니다. metrics-server가 없어도 나옵니다.

**사용 목적**: `kubectl top`이 안 되는 노드에서 어느 컨테이너가 자원을 많이 쓰는지 봅니다. 파드 단위로는 `crictl statsp`를 씁니다.

**대표 옵션**

- `-a`, `--all`: 멈춘 컨테이너도 보여 줍니다.
- `-p`, `--pod`: 파드 ID로 거릅니다.
- `-s`, `--seconds`: CPU 사용량을 재는 시간을 초로 정합니다.
- `-w`, `--watch`: 계속 갱신해서 보여 줍니다.

**자주 쓰는 형태**

```bash
sudo crictl stats

sudo crictl stats -p <POD_ID>
```

</details>

<details className="command">
<summary>`crictl stopp <POD_ID>`</summary>

파드 샌드박스와 그 안의 컨테이너를 멈춥니다. 끝의 `p`는 파드를 뜻하고, 컨테이너 하나만 멈출 때는 `crictl stop`을 씁니다. 지울 때는 각각 `rmp`와 `rm`입니다. API 서버에 파드가 남아 있으면 <Term>kubelet</Term>이 곧 다시 만듭니다.

**사용 목적**: API 서버에서는 지워졌는데 노드에 찌꺼기로 남은 파드를 치웁니다.

**대표 옵션**

- `rmp -f`, `--force`: 돌고 있어도 멈추고 지웁니다.
- `rmp -a`, `--all`: 노드의 모든 파드를 지웁니다.

**자주 쓰는 형태**

```bash
sudo crictl stopp <POD_ID>
sudo crictl rmp <POD_ID>
```

**주의**: 평소에 파드를 다시 띄우려면 `kubectl delete pod`를 씁니다. `rmp -a -f`는 그 노드의 파드를 모두 끊으므로 노드를 비우고 초기화할 때만 씁니다.

</details>

## 노드의 이미지

<details className="command">
<summary>`crictl images`</summary>

이 노드에 받아 둔 이미지 목록을 보여 줍니다. <Term>kubelet</Term>이 보는 것과 같은 목록이라 여기에 없으면 파드를 띄울 때 새로 받아야 합니다.

**사용 목적**: 노드에 이미지가 있는지, 어떤 tag가 들어와 있는지, 용량을 얼마나 쓰는지 봅니다.

**대표 옵션**

- `--digests`: 이미지의 <Term>digest</Term>도 보여 줍니다. 같은 tag인데 내용이 다른지 비교할 때 씁니다.
- `-f`, `--filter`: `dangling=true`나 `reference=<정규식>`으로 거릅니다.
- `-q`, `--quiet`: ID만 출력합니다.
- `--no-trunc`: ID를 자르지 않고 보여 줍니다.

**자주 쓰는 형태**

```bash
sudo crictl images

sudo crictl images --digests | grep <IMAGE_NAME>
```

</details>

<details className="command">
<summary>`crictl pull <IMAGE_NAME>:<TAG>`</summary>

이미지를 노드에 받습니다. kubelet과 같은 방식으로 받기 때문에 containerd에 적은 사내 레지스트리 설정이 그대로 적용됩니다. 다만 파드의 `imagePullSecrets`는 쓰이지 않아 로그인이 필요한 레지스트리면 계정을 직접 줘야 합니다.

**사용 목적**: `ImagePullBackOff`가 났을 때 노드에서 바로 받아 보며 주소, 인증서, 계정 중 무엇이 문제인지 좁힙니다.

**대표 옵션**

- `-u`, `--username`: 계정을 줍니다. 비밀번호는 실행한 뒤 물어봅니다.
- `--creds`: `<USERNAME>:<PASSWORD>`를 한 번에 줍니다.
- `--pull-timeout`: 받는 데 쓸 최대 시간을 정합니다.

**자주 쓰는 형태**

```bash
sudo crictl pull <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>

# 로그인이 필요한 레지스트리
sudo crictl pull -u <USERNAME> <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>
```

**주의**: `--creds`에 비밀번호를 적으면 셸 기록에 남습니다. 직접 칠 때는 `-u`를 씁니다.

</details>

<details className="command">
<summary>`crictl rmi --prune`</summary>

어떤 컨테이너도 쓰지 않는 이미지를 모두 지웁니다. 이미지 하나만 지울 때는 `crictl rmi <IMAGE_ID>`를 씁니다. kubelet도 디스크가 차면 안 쓰는 이미지를 알아서 지우지만 급할 때는 직접 비웁니다.

**사용 목적**: 노드에 `DiskPressure`가 떴을 때 공간을 확보합니다.

**대표 옵션**

- `-q`, `--prune`: 쓰지 않는 이미지를 모두 지웁니다.
- `-a`, `--all`: 이미지를 모두 지우려고 시도합니다. 거의 쓸 일이 없습니다.

**자주 쓰는 형태**

```bash
# 이미지가 차지하는 용량 확인
sudo crictl imagefsinfo
df -h /var/lib/containerd

sudo crictl rmi --prune
```

**주의**: 파일로 직접 넣어 둔 이미지도 지금 쓰는 컨테이너가 없으면 함께 지워집니다. 인터넷이 막힌 노드라면 다시 받을 곳이 있는지 먼저 확인합니다.

</details>

## 이미지 직접 넣고 빼기 (ctr)

<details className="command">
<summary>`ctr namespaces ls`</summary>

containerd의 namespace 목록을 보여 줍니다. 쿠버네티스의 namespace와는 다른 개념으로, containerd 하나를 여러 프로그램이 나눠 쓰도록 칸을 나눈 것입니다. 쿠버네티스는 `k8s.io`, Docker는 `moby`를 쓰고 `ctr`과 `nerdctl`은 따로 정하지 않으면 `default`를 봅니다.

**사용 목적**: 분명히 있는 이미지나 컨테이너가 안 보일 때 어느 칸에 들어 있는지 확인합니다.

**대표 옵션**

- `-n`, `--namespace`: `ctr` 바로 뒤에 붙여 어느 칸을 볼지 정합니다.
- `ls -q`: 이름만 출력합니다.

**자주 쓰는 형태**

```bash
sudo ctr namespaces ls

# 쿠버네티스가 쓰는 칸의 컨테이너 보기
sudo ctr -n k8s.io containers ls
```

</details>

<details className="command">
<summary>`ctr -n k8s.io images ls`</summary>

정한 칸에 든 이미지를 보여 줍니다. `-n k8s.io`를 빼면 `default` 칸을 보기 때문에 대개 빈 목록이 나옵니다. `images`는 `i`로 줄여 쓸 수 있습니다.

**사용 목적**: 파일로 넣은 이미지가 쿠버네티스 쪽에 제대로 들어갔는지, 이름이 정확한지 확인합니다.

**대표 옵션**

- `-q`, `--quiet`: 이미지 이름만 출력합니다.

**자주 쓰는 형태**

```bash
sudo ctr -n k8s.io images ls -q | grep <IMAGE_NAME>

# 이미지 지우기
sudo ctr -n k8s.io images rm <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>
```

**주의**: `ctr`은 이름을 줄여 쓰지 못합니다. Docker Hub의 `nginx:1.27`도 `docker.io/library/nginx:1.27`처럼 전체 이름을 적습니다.

</details>

<details className="command">
<summary>`ctr -n k8s.io images import <FILE>.tar`</summary>

tar 파일에 든 이미지를 containerd에 넣습니다. `docker save`나 `ctr images export`로 만든 파일을 받습니다. 이 노드에만 들어가므로 파드가 뜰 수 있는 노드마다 넣어야 합니다.

**사용 목적**: 인터넷이나 레지스트리에 연결할 수 없는 <Term>폐쇄망</Term> 노드에 이미지를 옮깁니다.

**대표 옵션**

- `--platform`: 여러 CPU용이 함께 든 파일에서 하나만 넣습니다. `linux/amd64`처럼 씁니다.
- `--all-platforms`: 들어 있는 플랫폼을 모두 넣습니다.
- `--base-name`: 이 이름으로 시작하는 이미지만 넣습니다.

**자주 쓰는 형태**

```bash
# 내 PC에서: 서버 CPU에 맞춰 빌드하고 파일로 저장
docker build --platform linux/amd64 -t <REGISTRY_HOST>/<IMAGE_NAME>:<TAG> .
docker save -o <FILE>.tar <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>

# 노드에서: 넣고 확인
sudo ctr -n k8s.io images import <FILE>.tar
sudo crictl images | grep <IMAGE_NAME>
```

**주의**: 넣었는데도 파드가 이미지를 받으려다 실패하면 `imagePullPolicy`를 봅니다. tag가 `latest`이거나 없으면 기본값이 `Always`라 노드에 있어도 레지스트리에 물어봅니다. tag를 붙이고 `IfNotPresent`로 둡니다.

여러 노드에 넣고 확인하는 순서: [이미지 배포 시나리오](./image-scenarios.md#이미지-배포하기)

</details>

<details className="command">
<summary>`ctr -n k8s.io images export <FILE>.tar <IMAGE_NAME>:<TAG>`</summary>

노드에 있는 이미지를 tar 파일로 꺼냅니다. `docker save`와 하는 일은 같지만 파일 이름이 먼저 오고 이미지 이름이 뒤에 옵니다.

**사용 목적**: 한 노드에만 있는 이미지를 다른 노드로 옮기거나 레지스트리에서 사라진 이미지를 노드에서 건집니다.

**대표 옵션**

- `--platform`: 꺼낼 플랫폼을 정합니다.
- `--all-platforms`: 모든 플랫폼을 꺼냅니다. 노드에는 보통 자기 CPU용만 있어서 실패할 수 있습니다.

**자주 쓰는 형태**

```bash
sudo ctr -n k8s.io images export --platform linux/amd64 <FILE>.tar <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>

# 다른 노드로 옮겨 넣기
scp <FILE>.tar <USER>@<HOST>:/tmp/
ssh -t <USER>@<HOST> 'sudo ctr -n k8s.io images import /tmp/<FILE>.tar'
```

</details>

<details className="command">
<summary>`ctr -n k8s.io images tag <SOURCE_IMAGE> <TARGET_IMAGE>`</summary>

이미 있는 이미지에 이름을 하나 더 붙입니다. 내용을 복사하지 않으므로 용량은 늘지 않습니다.

**사용 목적**: 파일로 넣은 이미지의 이름이 <Term>매니페스트</Term>의 `image` 값과 다를 때 맞춥니다.

**대표 옵션**

- `--force`: 같은 이름이 이미 있으면 덮어씁니다.

**자주 쓰는 형태**

```bash
sudo ctr -n k8s.io images tag <SOURCE_REGISTRY>/<IMAGE_NAME>:<TAG> <TARGET_REGISTRY>/<IMAGE_NAME>:<TAG>
```

</details>

<details className="command">
<summary>`ctr -n k8s.io images pull <IMAGE_NAME>:<TAG>`</summary>

레지스트리에서 이미지를 받습니다. `crictl pull`과 달리 containerd의 `config.toml`에 적은 레지스트리 설정을 읽지 않습니다. 그래서 `crictl`로는 받아지는데 `ctr`로는 안 되거나 그 반대일 수 있습니다.

**사용 목적**: 레지스트리 설정의 영향을 빼고 받아 보거나 HTTP 요청을 하나씩 보며 문제를 찾습니다.

**대표 옵션**

- `--hosts-dir`: 레지스트리 설정이 있는 폴더를 직접 알려 줍니다.
- `-u`, `--user`: `<USERNAME>:<PASSWORD>`로 계정을 줍니다. 비밀번호를 빼면 물어봅니다.
- `--plain-http`: HTTPS가 아닌 레지스트리에서 받습니다.
- `--http-dump`: 레지스트리와 주고받은 요청과 응답을 모두 출력합니다.
- `--platform`: 받을 플랫폼을 정합니다.

**자주 쓰는 형태**

```bash
sudo ctr -n k8s.io images pull --hosts-dir /etc/containerd/certs.d <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>
```

**주의**: `--http-dump` 출력에는 인증 정보가 섞여 있을 수 있으니 그대로 공유하지 않습니다.

</details>

## Docker처럼 쓰기 (nerdctl)

<details className="command">
<summary>`nerdctl --namespace k8s.io ps`</summary>

`docker ps`와 같은 모양으로 컨테이너를 보여 줍니다. `logs`, `exec`, `inspect`, `images`도 Docker와 거의 같은 옵션으로 쓸 수 있습니다. 쿠버네티스 컨테이너를 보려면 `--namespace k8s.io`를 붙입니다.

**사용 목적**: Docker에 익숙한 사람이 containerd만 있는 서버에서 컨테이너를 다룹니다.

**대표 옵션**

- `--namespace`: containerd의 어느 칸을 볼지 정합니다. 줄임말 `-n`은 없어질 예정이라 쓰지 않습니다.
- `-a`, `--all`: 멈춘 컨테이너까지 보여 줍니다.
- `-f`, `--filter`: 조건에 맞는 것만 봅니다.

**자주 쓰는 형태**

```bash
sudo nerdctl --namespace k8s.io ps -a

sudo nerdctl --namespace k8s.io logs -f --tail 100 <CONTAINER_ID>
```

</details>

<details className="command">
<summary>`nerdctl run -d --name <CONTAINER_NAME> <IMAGE_NAME>`</summary>

이미지를 받아 컨테이너를 띄웁니다. `docker run`에서 쓰던 `-p`, `-v`, `-e`, `--restart`를 그대로 씁니다. 이렇게 띄운 컨테이너는 쿠버네티스가 관리하지 않습니다.

**사용 목적**: Docker를 설치하지 않은 서버에서 컨테이너 하나를 띄우거나 이미지가 제대로 뜨는지 시험합니다.

**대표 옵션**

- `-d`, `--detach`: 뒤에서 돌립니다.
- `-p`, `--publish`: `<HOST_PORT>:<CONTAINER_PORT>`로 포트를 엽니다.
- `-v`, `--volume`: 호스트 폴더를 붙입니다.
- `-e`, `--env`: 환경 변수를 넣습니다.
- `--rm`: 끝나면 컨테이너를 지웁니다.
- `--restart`: `always`나 `unless-stopped`로 죽었을 때 다시 띄웁니다.

**자주 쓰는 형태**

```bash
sudo nerdctl run -d --name <CONTAINER_NAME> \
  -p <HOST_PORT>:<CONTAINER_PORT> \
  -e <KEY>=<VALUE> \
  <IMAGE_NAME>:<TAG>

# 셸로 들어가 보고 끝나면 지우기
sudo nerdctl run --rm -it <IMAGE_NAME>:<TAG> sh
```

**주의**: 쿠버네티스 노드에서는 `--namespace k8s.io`로 컨테이너를 띄우지 않습니다. 쿠버네티스가 모르는 컨테이너가 같은 칸에 섞입니다.

</details>

<details className="command">
<summary>`nerdctl build -t <IMAGE_NAME>:<TAG> .`</summary>

Dockerfile로 이미지를 빌드합니다. containerd에는 빌드 기능이 없어 <Term>BuildKit</Term>의 `buildkitd`가 따로 떠 있어야 합니다. `nerdctl-full` 묶음으로 설치하면 BuildKit이 함께 들어 있습니다.

**사용 목적**: Docker 없이 이미지를 만듭니다. 노드 한 대짜리 시험 클러스터라면 `k8s.io` 칸에 바로 빌드해 레지스트리 없이 파드로 띄울 수 있습니다.

**대표 옵션**

- `-t`, `--tag`: 이미지 이름과 tag를 정합니다.
- `-f`, `--file`: Dockerfile 경로를 정합니다.
- `--build-arg`: 빌드할 때 쓸 값을 넘깁니다.
- `--platform`: 어느 CPU용으로 만들지 정합니다.
- `--no-cache`: 캐시를 쓰지 않습니다.

**자주 쓰는 형태**

```bash
sudo nerdctl build -t <IMAGE_NAME>:<TAG> .

# 쿠버네티스가 바로 쓸 수 있는 칸에 빌드
sudo nerdctl --namespace k8s.io build -t <IMAGE_NAME>:<TAG> .
```

</details>

<details className="command">
<summary>`nerdctl login <REGISTRY_HOST>`</summary>

레지스트리에 로그인합니다. 계정 정보는 Docker와 같은 `~/.docker/config.json`에 저장되고 이후 `nerdctl pull`과 `push`가 씁니다. `kubelet`과 `crictl`은 이 로그인을 쓰지 않으므로 파드에는 `imagePullSecrets`를 따로 줍니다.

**사용 목적**: 사내 레지스트리에 이미지를 올리거나 받습니다.

**대표 옵션**

- `-u`, `--username`: 계정을 정합니다.
- `--password-stdin`: 비밀번호를 표준 입력으로 받습니다. 셸 기록에 남지 않습니다.

**자주 쓰는 형태**

```bash
sudo nerdctl login -u <USERNAME> <REGISTRY_HOST>
sudo nerdctl push <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>

# 파일에 담아 둔 비밀번호로 로그인
sudo nerdctl login -u <USERNAME> --password-stdin <REGISTRY_HOST> < <PASSWORD_FILE>
```

**주의**: `sudo`로 로그인하면 root의 홈에 저장됩니다. 로그인과 `push`를 같은 사용자로 실행해야 합니다.

</details>

<details className="command">
<summary>`nerdctl compose up -d`</summary>

`compose.yaml`에 적은 서비스를 한꺼번에 띄웁니다. Docker Compose 파일을 대부분 그대로 쓸 수 있지만 지원하지 않는 항목도 있으니 처음에는 경고를 확인합니다.

**사용 목적**: Docker를 설치하지 않은 서버에서 기존 compose 파일로 서비스를 띄웁니다.

**대표 옵션**

- `-f`, `--file`: `compose` 바로 뒤에 붙여 파일을 정합니다.
- `-d`, `--detach`: 뒤에서 돌립니다.
- `--build`: 띄우기 전에 이미지를 빌드합니다.
- `--force-recreate`: 바뀐 것이 없어도 컨테이너를 새로 만듭니다.

**자주 쓰는 형태**

```bash
sudo nerdctl compose -f <COMPOSE_FILE> up -d
sudo nerdctl compose -f <COMPOSE_FILE> logs -f <SERVICE_NAME>
sudo nerdctl compose -f <COMPOSE_FILE> down
```

**주의**: `down -v`는 이름 붙은 볼륨까지 지워 데이터가 사라집니다.

</details>

## 사내 레지스트리 등록

<details className="command">
<summary>`/etc/containerd/certs.d/<REGISTRY_HOST>/hosts.toml`</summary>

<Term>레지스트리</Term>마다 접속 방법을 적는 파일입니다. Docker의 `daemon.json`에 적던 `insecure-registries`와 `registry-mirrors`가 여기로 옵니다. 폴더 이름은 이미지 주소의 앞부분과 같아야 하고 포트가 있으면 포트까지 적습니다. 이 파일은 고친 뒤 containerd를 재시작하지 않아도 적용됩니다.

**사용 목적**: 사설 인증서를 쓰거나 HTTP만 되는 사내 레지스트리에서 이미지를 받게 하고 Docker Hub 대신 사내 미러를 쓰게 합니다.

**대표 옵션**

- `server`: 원래 레지스트리의 주소입니다. 아래 `host`가 모두 실패하면 여기로 갑니다.
- `[host."<URL>"]`: 먼저 시도할 주소입니다. `http://`로 적으면 HTTP로 접속합니다.
- `capabilities`: 이 주소로 할 수 있는 일입니다. `pull`은 받기, `resolve`는 tag 찾기, `push`는 올리기입니다.
- `ca`: 사설 인증서를 발급한 <Term k="인증 기관">CA</Term> 파일의 경로입니다.
- `skip_verify`: 인증서를 검사하지 않습니다. 원인을 찾을 때 잠깐만 씁니다.

**자주 쓰는 형태**

```bash
# 1. 파일 만들기
sudo mkdir -p /etc/containerd/certs.d/<REGISTRY_HOST>
sudo tee /etc/containerd/certs.d/<REGISTRY_HOST>/hosts.toml <<'EOF'
server = "https://<REGISTRY_HOST>"

[host."https://<REGISTRY_HOST>"]
  capabilities = ["pull", "resolve"]
  ca = "/etc/containerd/certs.d/<REGISTRY_HOST>/ca.crt"
EOF

# 2. containerd가 이 폴더를 보는지 확인
sudo containerd config dump | grep config_path

# 3. 받아 보기
sudo crictl pull <REGISTRY_HOST>/<IMAGE_NAME>:<TAG>
```

**주의**: `config_path`에 `/etc/containerd/certs.d`가 없으면 `config.toml`에 적고 containerd를 재시작합니다. 적는 자리는 2.x가 `[plugins."io.containerd.cri.v1.images".registry]`, 1.x가 `[plugins."io.containerd.grpc.v1.cri".registry]`입니다. 파드가 뜰 수 있는 모든 노드에 같은 설정이 있어야 합니다.

</details>
