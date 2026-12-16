// infra 분야 문서가 가르치는 용어(묶음 h). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // 컨트롤 플레인 구조
  '스태틱 파드': '스태틱 파드(static pod): API 서버를 거치지 않고 kubelet이 노드의 디렉터리에 있는 매니페스트 파일을 읽어 직접 띄우는 파드입니다. kubeadm은 API 서버, etcd, 스케줄러, 컨트롤러 매니저를 /etc/kubernetes/manifests의 스태틱 파드로 띄웁니다. 파일을 고치면 kubelet이 파드를 다시 만듭니다.',
  'CRI': 'CRI(Container Runtime Interface, 컨테이너 런타임 인터페이스): kubelet이 컨테이너 런타임에 "파드 샌드박스를 만들어라", "이미지를 받아라", "컨테이너를 시작하라"를 요청하는 gRPC 규격입니다. 이 규격을 지키면 containerd든 CRI-O든 kubelet이 같은 방식으로 씁니다.',
  'admission': 'admission(어드미션): API 서버가 인증과 인가를 통과한 요청을 저장하기 직전에 고치거나(mutating) 거절하는(validating) 단계입니다. 기본값 채우기, ResourceQuota 확인, Pod Security 검사가 여기서 일어납니다. 예: restricted 수준 namespace에 root로 도는 파드를 만들면 여기서 거절됩니다.',
  '쿠버네티스 watch': 'watch(워치): API 서버에 연결을 열어 두고 오브젝트가 바뀔 때마다 그 변경을 흘려 받는 방식입니다. 컨트롤러, 스케줄러, kubelet은 주기적으로 묻지 않고 watch로 깨어납니다. 끊기면 마지막으로 본 resourceVersion부터 다시 받습니다.',
  'CNI': 'CNI(Container Network Interface, 컨테이너 네트워크 인터페이스): 파드에 IP를 붙이고 경로를 까는 네트워크 플러그인의 규격입니다. 컨테이너 런타임이 파드를 만들 때 /etc/cni/net.d의 설정을 읽어 플러그인을 부릅니다. Calico, Cilium, Flannel이 이 규격을 따릅니다.',
  '쿼럼': '쿼럼(quorum): 분산 저장소에서 결정을 확정하는 데 필요한 과반의 수입니다. etcd 멤버가 3대면 쿼럼은 2라서 1대까지, 5대면 쿼럼 3이라 2대까지 잃어도 쓰기가 됩니다. 2대는 쿼럼이 2라서 1대만 잃어도 멈춥니다.',
  '리더 선출': '리더 선출(leader election): 같은 구성 요소를 여러 대 띄웠을 때 한 대만 일하게 정하는 방식입니다. kube-scheduler와 kube-controller-manager는 kube-system의 Lease 오브젝트를 먼저 잡은 인스턴스가 리더가 되고, 갱신이 끊기면 다른 인스턴스가 이어받습니다.',

  // kubeadm
  'kubeadm': 'kubeadm(큐브어드민): 준비된 리눅스 서버를 쿠버네티스 클러스터로 묶는 공식 도구입니다. init으로 첫 컨트롤 플레인을 세우고, join으로 노드를 붙이고, upgrade로 버전을 올리고, certs로 인증서를 관리합니다. 서버, 런타임, CNI 준비는 하지 않습니다.',
  '버전 차이 정책': '버전 차이 정책(version skew policy): 클러스터 구성 요소끼리 마이너 버전이 얼마나 달라도 되는지 정한 규칙입니다. kubelet은 API 서버보다 새것이면 안 되고 세 단계까지 뒤처질 수 있으며, kubectl은 위아래 한 단계까지 지원됩니다. 업그레이드 순서가 이 규칙에서 나옵니다.',
  'cgroup 드라이버': 'cgroup 드라이버(cgroup driver): 컨테이너의 CPU와 메모리 한도를 리눅스 cgroup에 적는 방식입니다. systemd와 cgroupfs 두 가지가 있고 kubelet과 컨테이너 런타임이 같은 것을 써야 합니다. kubeadm은 kubelet을 systemd로 맞추므로 containerd의 SystemdCgroup도 true로 둡니다.',
  '부트스트랩 토큰': '부트스트랩 토큰(bootstrap token): 새 노드가 클러스터에 처음 붙을 때 자격을 보이는 임시 비밀번호입니다. abcdef.0123456789abcdef 꼴이고 kubeadm이 만든 것은 기본 24시간 뒤 지워집니다. 만료되면 kubeadm token create --print-join-command로 새로 만듭니다.',
  'drain': 'drain(드레인): 노드를 스케줄 대상에서 빼고 그 위의 파드를 내보내는 kubectl 명령입니다. 업그레이드나 점검 전에 씁니다. PodDisruptionBudget을 지키므로, 남아야 할 파드 수를 어기게 되면 내보내지 않고 기다립니다.',
  'cordon': 'cordon(코든): 노드에 새 파드가 배정되지 않도록 표시만 하는 kubectl 명령입니다. 이미 떠 있는 파드는 그대로 둡니다. drain은 cordon을 먼저 한 뒤 파드를 내보내고, 작업이 끝나면 uncordon으로 표시를 풉니다.',

  // etcd 백업
  'etcdutl': 'etcdutl(이티시디유틸): etcd의 데이터 파일을 직접 다루는 오프라인 도구입니다. 스냅샷 확인(snapshot status)과 복구(snapshot restore), 조각 모음을 맡습니다. 살아 있는 etcd에 네트워크로 붙는 일은 etcdctl이 하고, etcd 3.6부터 복구 명령은 etcdutl에만 있습니다.',
};
