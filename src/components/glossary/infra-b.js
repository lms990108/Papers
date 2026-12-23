// infra 분야 문서가 가르치는 용어(묶음 b). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  '파드': '파드(Pod): 쿠버네티스가 컨테이너를 띄우는 가장 작은 단위로, 컨테이너 하나 이상과 그들이 나눠 쓰는 네트워크·볼륨을 묶은 것입니다. 지워지면 고쳐 쓰지 않고 새 파드로 바꾸므로 이름 끝과 IP가 바뀝니다. 예: ingest-api-7c9d8b6f5d-x2k8q.',
  'Deployment': 'Deployment(디플로이먼트): 파드 모양(template), 개수(replicas), 교체 방식(strategy)을 적어 두는 객체입니다. template이 바뀌면 새 ReplicaSet을 만들어 파드를 조금씩 바꿉니다. 예: image tag만 바꿔 apply하면 롤링 업데이트가 일어납니다.',
  'ReplicaSet': 'ReplicaSet(레플리카셋): template 하나를 맡아 그 모양의 파드가 정해진 개수만큼 있게 하는 객체입니다. 보통 Deployment가 만들고 관리하므로 직접 고치지 않습니다. 예: replicas 4에서 파드 하나가 지워지면 곧바로 하나를 새로 만듭니다.',
  '롤링 업데이트': '롤링 업데이트(rolling update): 파드를 한꺼번에 바꾸지 않고 새 파드를 조금씩 늘리며 옛 파드를 줄이는 교체 방식입니다. Deployment의 기본값이고, 교체 중에도 요청을 받을 파드가 남습니다. 예: replicas 4면 파드 5개 이하, Ready 3개 이상을 지키며 바꿉니다.',
  'maxSurge': 'maxSurge: 롤링 업데이트 중 replicas보다 몇 개까지 더 띄워도 되는지 정하는 값입니다. 기본 25%이고 소수는 올림합니다. 예: replicas 4면 1개, replicas 1이어도 1개입니다.',
  'maxUnavailable': 'maxUnavailable: 롤링 업데이트 중 Ready 파드가 replicas보다 몇 개까지 모자라도 되는지 정하는 값입니다. 기본 25%이고 소수는 내림합니다. 예: replicas 4면 1개, replicas 1이면 0개라 새 파드가 Ready가 된 뒤에야 옛 파드를 내립니다.',
  'ReadWriteOnce': 'ReadWriteOnce(RWO): 볼륨을 한 번에 노드 하나에서만 읽고 쓰게 붙일 수 있는 접근 방식입니다. 같은 노드의 파드끼리는 함께 쓸 수 있지만 다른 노드의 파드는 붙이지 못합니다. 예: 새 파드가 다른 노드에 뜨면 Multi-Attach error로 멈춥니다.',
  'Service': 'Service(서비스): label로 고른 파드 묶음 앞에 바뀌지 않는 이름과 가상 IP를 두고 요청을 그 파드들에 나눠 주는 객체입니다. 파드가 다시 떠 IP가 바뀌어도 부르는 쪽은 Service 이름만 알면 됩니다. 예: http://agent-api:18081.',
  'ClusterIP': 'ClusterIP: Service가 받는 클러스터 안 전용 가상 IP이자, 이 주소만 주는 Service의 기본 type입니다. Service를 지우기 전까지 바뀌지 않고 클러스터 밖에서는 접근할 수 없습니다. 예: 10.96.12.40.',
  'EndpointSlice': 'EndpointSlice: Service가 지금 요청을 넘길 수 있는 파드 IP와 포트의 목록입니다. 파드가 Ready가 되거나 지워질 때마다 컨트롤러가 고칩니다. 예: ENDPOINTS 칸이 <none>이면 넘길 파드가 없다는 뜻입니다.',
  'kube-proxy': 'kube-proxy: 노드마다 돌며 Service의 ClusterIP로 가는 연결을 EndpointSlice의 파드 IP 중 하나로 바꿔 보내는 프로그램입니다. 연결 단위로 파드를 고릅니다. 예: 10.96.12.40:18081로 온 연결을 10.244.2.31:18081로 넘깁니다.',
  'NodePort': 'NodePort: 모든 노드의 같은 포트(기본 30000~32767)를 열어 클러스터 밖에서 Service로 들어오게 하는 type입니다. ClusterIP도 함께 받습니다. 예: http://노드IP:30083.',
  'LoadBalancer': 'LoadBalancer: 클라우드나 별도 구현이 만들어 주는 외부 로드밸런서 주소로 Service를 내놓는 type입니다. 그런 구현이 없는 클러스터에서는 주소가 배정되지 않습니다. 예: EXTERNAL-IP 칸에 외부 주소가 나옵니다.',
  'Ingress': 'Ingress(인그레스): HTTP 입구 하나에서 호스트 이름과 경로를 보고 어느 Service로 보낼지 정하는 규칙입니다. Ingress controller가 있어야 동작하며, API는 더 바뀌지 않고 Gateway API가 권장됩니다. 예: /ingest는 ingest-api, /agent는 agent-api로.',
  'port-forward': 'port-forward: kubectl이 API 서버를 거쳐 내 컴퓨터의 포트를 파드 하나의 포트에 잇는 명령입니다. 명령이 떠 있는 동안만 동작하는 확인용 통로입니다. 예: kubectl -n rag port-forward svc/ingest-api 18183:18083.',
};
