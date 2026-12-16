// infra 분야 문서가 가르치는 용어(묶음 q). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  'KEDA': 'KEDA(Kubernetes Event-driven Autoscaling): 큐 길이나 Prometheus 쿼리 결과처럼 쿠버네티스 바깥의 값을 보고 파드 수를 정하는 도구입니다. 내부적으로 HPA를 만들어 1개와 N개 사이를 맡기고, 0개와 1개 사이는 직접 조절합니다. 예: Kafka lag 1,000에 목표 100이면 파드 10개.',
  'Karpenter': 'Karpenter: 스케줄되지 못한 파드를 보고 거기에 맞는 인스턴스를 직접 골라 노드를 만들고, 비거나 덜 쓰이는 노드를 지우는 노드 오토스케일러입니다. 미리 만든 노드 그룹 없이 NodePool이 허용하는 범위에서 고릅니다. AWS와 Azure(AKS)가 공식 provider를 둡니다.',
  'consumer lag': 'consumer lag: 큐(예: Kafka 토픽)에 쌓였지만 아직 소비자가 꺼내 가지 않은 메시지 수입니다. 처리할 일이 얼마나 밀렸는지 보여 주므로 워커 수를 정하는 기준으로 씁니다. 예: 파티션 6개의 남은 메시지를 모두 더해 1,000이면 lag 1,000.',
  'ScaledObject': 'ScaledObject: KEDA에게 어떤 Deployment를 어떤 기준(trigger)으로 몇 개에서 몇 개까지 늘릴지 알려 주는 객체입니다. 만들면 keda-hpa-<이름> HPA가 생깁니다. 예: lagThreshold 100, minReplicaCount 0, maxReplicaCount 12.',
  'ScaledJob': 'ScaledJob: 파드 수를 늘리고 줄이는 대신, 쌓인 이벤트 수만큼 쿠버네티스 Job을 만드는 KEDA 객체입니다. Job은 일을 마치면 스스로 끝나므로 축소 때문에 긴 작업이 중간에 잘리지 않습니다. 예: 재색인 요청 메시지 하나당 Job 하나.',
  'NodePool': 'NodePool: Karpenter가 노드를 만들 때 지킬 허용 범위를 적는 객체입니다. 인스턴스 계열, 스팟 허용 여부, 가용 영역, 전체 CPU 상한, 노드를 줄이는 규칙을 담습니다. 예: capacity-type은 spot만, CPU 합 32코어까지.',
  'consolidation': 'consolidation: Karpenter가 노드를 지우거나 더 싼 노드로 바꿀 수 있는지 계속 계산해 비용을 줄이는 동작입니다. 빈 노드만 지우는 WhenEmpty와, 파드를 옮겨서라도 줄이는 WhenEmptyOrUnderutilized 등의 정책이 있습니다. 파드를 옮길 때는 PodDisruptionBudget을 지킵니다.',
  'PodDisruptionBudget': 'PodDisruptionBudget(PDB): 노드 비우기나 오토스케일러의 노드 삭제처럼 일부러 일으키는 중단 때 최소 몇 개의 파드는 남겨 두라고 정하는 객체입니다. Eviction API가 이를 지켜 한도를 넘는 내보내기를 거절합니다. 예: replicas 3에 maxUnavailable 1이면 한 번에 하나씩만 내보냄.',
  '스팟 인스턴스': '스팟 인스턴스(spot instance): 클라우드가 남는 서버를 크게 할인해 빌려주되, 필요해지면 짧은 예고 뒤 회수하는 인스턴스입니다. AWS는 2분 전에 알립니다. 끊겨도 다시 하면 되는 배치·워커에 맞고, 오래 걸리는 요청을 붙잡는 API에는 맞지 않습니다.',
  '매니지드 쿠버네티스': '매니지드 쿠버네티스(managed Kubernetes): 클라우드 회사가 API 서버, etcd 같은 컨트롤 플레인을 대신 운영해 주는 쿠버네티스 서비스입니다. 사용자는 받은 API 주소로 매니페스트를 적용하고 노드와 앱을 관리합니다. 예: EKS, GKE, AKS.',
  'EKS': 'EKS(Amazon Elastic Kubernetes Service): AWS의 매니지드 쿠버네티스입니다. 컨트롤 플레인을 AWS가 운영하고 노드는 내 계정의 EC2 인스턴스로 둡니다. 2026년 12월 기준 컨트롤 플레인 요금은 클러스터당 시간당 $0.10입니다.',
  'GKE': 'GKE(Google Kubernetes Engine): Google Cloud의 매니지드 쿠버네티스입니다. 노드를 직접 고르는 Standard 모드와 Google이 노드까지 맡는 Autopilot 모드가 있습니다. 결제 계정마다 클러스터 하나 몫의 관리 요금 크레딧을 줍니다.',
  'AKS': 'AKS(Azure Kubernetes Service): Azure의 매니지드 쿠버네티스입니다. 컨트롤 플레인 요금이 없는 Free 티어와 SLA가 붙는 Standard 티어, LTS가 붙는 Premium 티어가 있습니다. 노드는 VM Scale Set으로 만든 노드 풀입니다.',
  'EKS Auto Mode': 'EKS Auto Mode: EKS에서 노드의 종류·개수·패치와 파드 네트워킹, 로드밸런서, 블록 스토리지 연동까지 AWS가 맡는 모드입니다. Karpenter를 바탕으로 노드를 고르고 최대 21일마다 노드를 새것으로 바꿉니다. EC2 요금에 인스턴스별 관리 요금이 더 붙습니다.',
  'GKE Autopilot': 'GKE Autopilot: Google이 노드를 만들고 관리하는 GKE 모드입니다. 일반 워크로드는 노드가 아니라 실행 중인 파드의 CPU·메모리 requests만큼 요금을 냅니다. Google이 GKE의 권장 방식으로 소개합니다.',
  'AKS Automatic': 'AKS Automatic: Karpenter 기반 노드 자동 프로비저닝, Workload ID, Standard 티어 SLA 같은 운영 설정이 미리 켜진 AKS 구성입니다. 노드 크기와 개수를 Azure가 파드에 맞춰 정합니다. 파드 준비 시간까지 SLA로 약속합니다.',
};
