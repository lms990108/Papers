---
title: 클러스터와 노드 (cluster, node)
sidebar_position: 3
sidebar_custom_props:
  short: 클러스터와 노드
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import NodeInsideCluster from '@site/src/components/viz/infra/NodeInsideCluster';
import NodeFullPending from '@site/src/components/viz/infra/NodeFullPending';
import Term from '@site/src/components/Term';

노드는 쿠버네티스에 들어와 있는 서버 한 대입니다. 물리 서버일 수도 있고 클라우드에서 빌린 <Term>가상 머신</Term>일 수도 있습니다. 앱은 결국 어느 노드인가에서 돌고, 이 노드들을 하나로 묶어 관리하는 단위가 클러스터입니다.

이런 상황에서 쓰입니다.

- **파드가 뜨지 않을 때**: 노드에 남은 자리가 없으면 파드는 만들어져도 시작하지 못합니다.
- **서버를 점검하거나 늘릴 때**: 노드를 비우고, 빼고, 새로 넣는 일입니다.
- **서버 한 대가 죽었을 때**: 그 위에 무엇이 떠 있었고 이제 어디로 가는지 알아야 합니다.

## 배경

앱을 서버에 직접 띄울 때는 "어느 서버에 올렸더라"가 늘 따라다닙니다. 서버마다 주소를 외우고, 접속해서 띄우고, 로그도 그 서버에서 봅니다. 쿠버네티스를 쓰면 서버를 고르지 않습니다. "이 앱을 띄워 달라"고 클러스터에 부탁하면 클러스터가 노드를 하나 골라 띄웁니다.

그런데 쿠버네티스에는 클러스터, 노드, 파드, 컨테이너라는 말이 한꺼번에 나와 처음에는 무엇이 무엇 안에 있는지 헷갈립니다. 그림이 그 관계입니다.

<NodeInsideCluster />

바깥에서 안으로 읽으면 이렇습니다.

| 말 | 무엇인가 | 빗대면 |
| --- | --- | --- |
| 클러스터 | 함께 관리하는 서버 묶음 전체 | 건물 단지 |
| 노드 | 그 안의 서버 한 대 | 건물 한 채 |
| <Term>파드</Term> | 노드 위에서 도는 앱의 실행 단위 | 건물에 든 방 |
| <Term>컨테이너</Term> | 파드 안에서 실제로 도는 프로세스 | 방에서 일하는 사람 |

노드는 눈에 보이는 서버이고 파드는 그 위에 잠시 자리를 잡은 앱입니다. 파드는 하루에도 몇 번씩 새로 생기고 지워지지만 노드는 보통 몇 달씩 그대로 있습니다.

## 노드의 두 종류

노드는 맡은 일에 따라 둘로 나뉩니다.

- **컨트롤 플레인 노드**: 클러스터를 관리하는 프로그램이 도는 서버입니다. `kubectl`로 보낸 요청을 받고, 상태를 저장하고, 파드를 어느 노드에 놓을지 정합니다. 예전 글에는 마스터 노드라고 적혀 있습니다.
- **워커 노드**: 우리가 만든 앱의 파드가 도는 서버입니다. 그냥 노드라고 하면 대개 이쪽을 말합니다.

컨트롤 플레인 노드에는 보통 앱을 띄우지 않습니다. 앱이 메모리를 다 써서 관리 프로그램까지 멈추면 클러스터 전체를 다룰 수 없게 되기 때문입니다. 노트북에 띄우는 연습용 클러스터는 노드 한 대가 두 역할을 함께 맡기도 합니다. EKS나 GKE 같은 <Term>매니지드 쿠버네티스</Term>에서는 컨트롤 플레인을 클라우드 업체가 관리하므로 노드 목록에 워커 노드만 나옵니다.

## 노드 안에서 도는 프로그램

빈 서버를 노드로 쓰려면 두 프로그램이 있어야 합니다.

- <Term>kubelet</Term>: 노드에 상주하는 관리자입니다. "이 노드에 이 파드를 띄워라"라는 배정을 확인해 실행시키고, 노드와 파드의 상태를 컨트롤 플레인에 보고합니다.
- <Term>컨테이너 런타임</Term>: kubelet의 부탁을 받아 이미지를 내려받고 컨테이너를 실제로 띄웁니다. containerd가 많이 쓰입니다.

파드의 네트워크를 이어 주는 프로그램도 노드마다 돕니다. 이름과 자리는 [쿠버네티스 개요](./kubernetes-basics.md)의 구성 요소 표에 있습니다.

## 노드 살펴보기

`kubectl get nodes`를 치면 클러스터에 어떤 서버가 있는지 나옵니다.

```text
$ kubectl get nodes
NAME     STATUS   ROLES           AGE   VERSION
cp-1     Ready    control-plane   92d   v1.37.0
node-1   Ready    <none>          92d   v1.37.0
node-2   Ready    <none>          92d   v1.37.0
```

- **STATUS**: `Ready`면 파드를 받을 수 있습니다. `NotReady`면 kubelet이 멈췄거나 연락이 끊긴 것입니다.
- **ROLES**: `control-plane`이 관리용입니다. 워커 노드는 설치 방식에 따라 `<none>`으로 나오는데 오류가 아닙니다.
- **VERSION**: 그 노드에 설치된 kubelet의 버전입니다.

어떤 파드가 어느 노드에 떠 있는지는 `-o wide`를 붙이면 보입니다.

```text
$ kubectl -n rag get pods -o wide
NAME                          READY   STATUS    RESTARTS   AGE   IP            NODE
ingest-api-7d9c6b5f4-x2k8p    1/1     Running   0          3d    10.244.1.17   node-1
agent-api-5f6d8c7b9-p9d2c     1/1     Running   0          3d    10.244.2.9    node-2
```

IP 칸은 노드가 아니라 파드의 주소입니다. 노드의 주소는 `kubectl get nodes -o wide`에서 봅니다.

## 파드는 어느 노드로 가나

파드를 만들면 <Term>스케줄러</Term>가 노드를 고릅니다. 이때 가장 먼저 보는 것이 자리입니다. 파드에는 "CPU와 메모리를 이만큼 잡아 달라"는 <Term>requests</Term>를 적을 수 있고, 스케줄러는 노드가 내줄 수 있는 양에서 이미 잡힌 양을 뺀 만큼을 남은 자리로 봅니다.

메모리 2Gi를 요청하는 새 파드를 띄우는데 아무 노드에도 들어가지 못한다고 합시다.

<NodeFullPending />

노드마다 남은 자리를 구해 봅니다.

```text
           내줄 수 있는 양   이미 잡힌 양   남은 자리
node-1         8Gi      −      7Gi     =    1Gi      → 2Gi보다 작음
node-2         8Gi      −     6.5Gi    =   1.5Gi     → 2Gi보다 작음
```

남은 자리를 더하면 2.5Gi라서 될 것 같지만 파드 하나를 두 노드에 나눠 놓을 수는 없습니다. 그래서 이 파드는 `Pending` 상태로 기다립니다. `kubectl describe pod`의 Events에는 이런 줄이 남습니다.

```text
Warning  FailedScheduling  default-scheduler  0/3 nodes are available: 1 node(s) had untolerated taint(s), 2 Insufficient memory.
```

세 노드 중 하나는 앱을 받지 않는 컨트롤 플레인이고, 둘은 메모리가 모자란다는 뜻입니다. 파드가 요청하는 양을 줄이거나, 다른 파드를 줄이거나, 노드를 늘리면 기다리던 파드가 자동으로 뜹니다.

스케줄러가 보는 것은 실제 사용량이 아니라 **적어 낸 양**입니다. 7Gi를 잡아 둔 파드들이 실제로는 2Gi만 쓰고 있어도 남은 자리는 1Gi로 계산합니다. 얼마를 적어야 하는지는 [리소스 요청과 제한](../workloads/resources.md)에서, 특정 노드로 보내거나 피하는 법은 [스케줄링](../workloads/scheduling.md)에서 다룹니다.

노드가 내줄 수 있는 양은 `kubectl describe node node-1`에서 봅니다. `Capacity`가 서버 전체 용량, `Allocatable`이 운영체제와 kubelet의 몫을 뺀 양, `Allocated resources`가 지금까지 잡힌 양입니다.

## 노드가 죽으면

`node-2`의 전원이 나갔다고 합시다. 그 뒤의 일은 이런 순서로 일어납니다.

1. kubelet의 보고가 끊기고 1분쯤 지나면 노드가 `NotReady`로 바뀝니다.
2. 잠깐 끊긴 것일 수 있어 기본 설정으로 5분을 더 기다립니다.
3. 그래도 돌아오지 않으면 `node-2`에 있던 파드를 지울 대상으로 표시합니다.
4. <Term>Deployment</Term>로 띄운 파드라면 다른 노드에 새 파드가 만들어집니다.

파드가 `node-1`로 옮겨 가는 것이 아니라 **새로 만들어집니다.** 그래서 이름과 IP가 바뀌고, 노드의 디스크에만 저장한 파일은 따라오지 않습니다. 남아 있어야 하는 데이터는 [볼륨](./volume-pvc.md)에 둡니다.

새 파드도 자리가 있어야 뜹니다. 두 노드를 90%씩 채워 쓰고 있었다면 한 대가 죽었을 때 옮겨 갈 자리가 없습니다. 한 대가 빠져도 나머지에 들어갈 만큼은 비워 둡니다.

## 노드를 점검하거나 늘릴 때

서버를 재부팅하려면 파드를 먼저 다른 노드로 보내야 합니다.

```bash
kubectl cordon node-1                                          # 새 파드를 받지 않게 막기
kubectl drain node-1 --ignore-daemonsets --delete-emptydir-data   # 있던 파드 내보내기
# 점검이 끝난 뒤
kubectl uncordon node-1                                        # 다시 받기
```

<Term>cordon</Term>은 문만 닫고, <Term>drain</Term>은 문을 닫은 뒤 안에 있는 파드까지 내보냅니다. `--delete-emptydir-data`는 파드의 임시 폴더에 든 파일을 버려도 된다는 뜻이니 남겨야 할 것이 없는지 먼저 확인합니다.

노드를 새로 넣어도 이미 떠 있던 파드는 그쪽으로 옮겨 가지 않습니다. 새 노드는 앞으로 만들어지는 파드를 받을 때 채워집니다. 노드를 넣는 명령은 [kubeadm](../cluster/kubeadm.md)에, 옵션별 설명은 [kubectl 명령어](../practice/kubernetes/kubectl.md#자원과-노드)에 있습니다.

## 정리

1. 클러스터는 서버 묶음, 노드는 그 안의 서버 한 대
   - 노드 안에 파드, 파드 안에 컨테이너
2. 노드는 두 종류
   - 컨트롤 플레인 노드: 클러스터를 관리. 워커 노드: 앱이 돔
   - 워커 노드에는 kubelet과 컨테이너 런타임이 있어야 함
3. 파드가 갈 노드는 스케줄러가 고름
   - 실제 사용량이 아니라 requests로 남은 자리를 계산
   - 한 노드에 통째로 들어갈 자리가 없으면 Pending
4. 노드가 죽으면 파드는 옮겨 가지 않고 다른 노드에 새로 만들어짐
   - 이름과 IP가 바뀌고, 노드 디스크의 파일은 따라오지 않음

## 퀴즈

<Quiz items={[
  {ask: '워커 노드 세 대에 메모리가 각각 1Gi, 1.5Gi, 1Gi 남아 있습니다. 메모리 2Gi를 요청하는 파드를 띄우면 어떻게 됩니까?', opts: ['합하면 3.5Gi이므로 뜬다', '들어갈 노드가 없어 Pending으로 기다린다', '가장 많이 남은 노드에 1.5Gi로 줄여 띄운다'], ans: 1, why: '파드 하나는 노드 하나에 통째로 들어가야 합니다. 남은 자리가 2Gi 이상인 노드가 없으므로 기다립니다. 요청한 양을 쿠버네티스가 알아서 줄이지는 않습니다.'},
  {ask: '워커 노드 두 대가 꽉 차서 한 대를 더 넣었습니다. 바로 일어나는 일은 무엇입니까?', opts: ['떠 있던 파드가 세 노드에 고르게 다시 나뉜다', '자리가 없어 Pending이던 파드가 새 노드에 뜬다', '아무 파드도 새 노드로 갈 수 없다'], ans: 1, why: '떠 있는 파드는 새 노드가 생겨도 옮겨 가지 않습니다. 노드를 정하지 못해 기다리던 파드와 앞으로 만들어지는 파드가 새 노드를 쓸 수 있습니다.'},
  {ask: 'kubectl get nodes에서 워커 노드의 ROLES가 <none>입니다. 무슨 뜻입니까?', opts: ['노드가 고장 났다', '역할 이름표가 붙어 있지 않을 뿐 파드를 받을 수 있다', '아직 클러스터에 들어오지 않았다'], ans: 1, why: 'ROLES는 노드에 붙은 이름표를 보여 주는 칸입니다. 워커 노드에는 기본으로 붙지 않는 경우가 많습니다. 파드를 받을 수 있는지는 STATUS가 Ready인지로 봅니다.'},
]} />

## 영상으로 보기

- [03. 쿠버네티스 구조와 용어 감잡기 - 왕초보편](https://www.youtube.com/watch?v=Vidq3uHMUsc): 감테크, 약 12분

<details>
<summary>더 깊이: 노드 상태를 아는 방법, taint, 노드를 지우는 명령, 참고한 공식 문서</summary>

**노드가 살아 있는지 아는 방법.** kubelet은 두 가지로 살아 있음을 알립니다. 노드 오브젝트의 상태를 고쳐 쓰는 것과, `kube-node-lease` namespace에 있는 작은 Lease 오브젝트를 자주 갱신하는 것입니다. 컨트롤 플레인의 노드 컨트롤러가 이 갱신이 끊긴 것을 보고 상태를 바꿉니다.

**컨트롤 플레인 노드가 앱을 받지 않는 이유.** kubeadm으로 만들면 컨트롤 플레인 노드에 `node-role.kubernetes.io/control-plane:NoSchedule`이라는 taint가 붙습니다. taint는 허락(toleration)이 없는 파드를 밀어내는 표시입니다.

**`kubectl delete node`는 서버를 끄지 않습니다.** 클러스터의 명단에서 이름을 지울 뿐입니다. 서버에서 kubelet이 계속 돌고 있으면 다시 등록될 수 있으니, 노드를 뺄 때는 `drain`한 뒤 서버 쪽 설정까지 정리합니다.

참고한 공식 문서(2026년 12월 기준)

- 노드: https://kubernetes.io/docs/concepts/architecture/nodes/
- 노드 상태: https://kubernetes.io/docs/reference/node/node-status/
- 노드를 안전하게 비우기: https://kubernetes.io/docs/tasks/administer-cluster/safely-drain-node/
- 노드 자원 남겨 두기(Allocatable): https://kubernetes.io/docs/tasks/administer-cluster/reserve-compute-resources/

</details>
