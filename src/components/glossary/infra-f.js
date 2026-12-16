// infra 분야 문서가 가르치는 용어(묶음 f). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // 리소스 요청과 제한
  'requests': 'requests(리소스 요청): 컨테이너가 이만큼은 자기 몫으로 잡아 달라고 적는 CPU·메모리 양입니다. 스케줄러는 노드의 남은 자리를 실제 사용량이 아니라 requests의 합으로 셉니다. 예: requests.memory 768Mi.',
  'limits': 'limits(리소스 제한): 컨테이너가 실행 중에 넘지 못하는 CPU·메모리 상한입니다. CPU는 넘으려 하면 느려지고(throttling), 메모리는 넘으면 컨테이너가 OOMKilled로 끝납니다. 예: limits.memory 1280Mi.',
  'millicore': 'millicore(밀리코어): CPU 코어 하나를 1000으로 나눈 단위로, 숫자 뒤에 m을 붙여 씁니다. 250m은 코어 4분의 1이고 1000m은 1과 같습니다.',
  'CPU throttling': 'CPU throttling(CPU 스로틀링): 컨테이너가 CPU limits만큼 다 쓴 뒤 다음 주기까지 실행을 멈추고 기다리는 일입니다. limits 500m이면 100ms마다 50ms만 돌 수 있어, CPU 200ms짜리 일이 400ms 걸립니다. 재시작은 없고 응답만 느려집니다.',
  'QoS 클래스': 'QoS 클래스(Quality of Service class): requests와 limits를 적은 모양으로 파드마다 붙는 등급입니다. Guaranteed(둘이 같음), Burstable(일부만 적음), BestEffort(아무것도 없음) 셋이 있고, 노드 자원이 모자랄 때 누구를 먼저 내보낼지 가늠하는 데 쓰입니다.',
  '축출': '축출(eviction): 노드의 메모리나 디스크가 모자랄 때 kubelet이 파드를 골라 노드에서 내보내는 일입니다. 파드 상태가 Failed, 이유가 Evicted로 남고 Deployment가 새 파드를 다른 곳에 만듭니다. 컨테이너만 재시작되는 OOMKilled와 다릅니다.',
  'allocatable': 'allocatable(할당 가능량): 노드 전체 용량에서 운영체제·kubelet 몫과 축출 여유분을 뺀, 파드에 내줄 수 있는 양입니다. 스케줄러는 이 값과 requests의 합을 비교합니다. kubectl describe node에 나옵니다.',
  'LimitRange': 'LimitRange(리밋레인지): namespace 안의 컨테이너에 requests·limits 기본값을 채우고 최솟값·최댓값을 정하는 객체입니다. 파드를 만들 때만 적용되고 이미 떠 있는 파드는 바꾸지 않습니다.',
  'ResourceQuota': 'ResourceQuota(리소스쿼터): namespace 하나가 쓸 수 있는 requests·limits의 합계와 객체 개수를 정하는 객체입니다. 합계를 넘기게 되는 파드는 만들어지지 않습니다. 예: requests.memory 8Gi, pods 20.',
  'in-place resize': 'in-place resize(파드 자원 제자리 변경): 떠 있는 파드의 CPU·메모리 requests와 limits를 파드를 다시 만들지 않고 바꾸는 기능입니다. Kubernetes v1.35에서 GA가 되었고 파드의 resize 하위 자원을 고쳐서 씁니다.',

  // 오토스케일링
  'metrics-server': 'metrics-server(메트릭 서버): 노드의 kubelet에서 컨테이너 CPU·메모리 사용량을 모아 metrics.k8s.io API로 내놓는 애드온입니다. kubectl top과 CPU 기준 HPA가 이 값을 씁니다. 지난 값은 저장하지 않습니다.',
  'HPA': 'HPA(HorizontalPodAutoscaler): 지표를 보고 Deployment 등의 replicas를 자동으로 늘리고 줄이는 쿠버네티스 객체입니다. 기본 15초마다 ceil(현재 파드 수 × 현재 지표 / 목표)로 파드 수를 다시 계산합니다.',
  'VPA': 'VPA(VerticalPodAutoscaler): 실제 사용량을 보고 파드의 requests와 limits를 추천하거나 바꾸는 도구입니다. 쿠버네티스 본체에 없어 따로 설치하는 CRD이고, Off 모드로 두면 추천값만 계산합니다.',
  'Cluster Autoscaler': 'Cluster Autoscaler(클러스터 오토스케일러): 자원이 모자라 Pending인 파드가 있으면 노드를 추가하고, 파드가 적은 노드는 비워서 없애는 도구입니다. 판단 기준은 실제 사용량이 아니라 파드의 requests입니다.',
  '안정화 창': '안정화 창(stabilization window): HPA가 최근 일정 시간 동안 계산한 추천값을 기억해 두고, 줄일 때는 그중 가장 큰 값을 쓰는 구간입니다. 기본은 줄일 때 300초, 늘릴 때 0초라 부하가 빠져도 5분 동안은 파드 수를 유지합니다.',

  // 스케줄링
  'nodeSelector': 'nodeSelector(노드 셀렉터): 파드가 갈 노드의 label을 키: 값으로 적는 칸입니다. 적은 label을 모두 가진 노드에만 파드가 놓입니다. 예: nodeSelector: {disktype: ssd}.',
  'node affinity': 'node affinity(노드 어피니티): 노드 label로 파드가 갈 곳을 정하는 규칙입니다. 꼭 지켜야 하는 required와 되도록 지키는 preferred(weight로 점수 가산)를 나눠 적고, In·NotIn·Exists 같은 연산자를 씁니다.',
  'pod anti-affinity': 'pod anti-affinity(파드 안티 어피니티): 어떤 label의 파드가 이미 있는 구역에는 이 파드를 놓지 않게 하는 규칙입니다. topologyKey로 구역 단위를 정합니다. 예: 같은 앱 파드가 있는 노드는 피해 노드마다 하나씩 놓기.',
  'topologyKey': 'topologyKey(토폴로지 키): affinity와 흩어 놓기 규칙에서 "같은 곳"의 범위를 정하는 노드 label 키입니다. 이 label 값이 같은 노드들을 한 구역으로 봅니다. kubernetes.io/hostname이면 노드 한 대, topology.kubernetes.io/zone이면 존 하나가 구역입니다.',
  'taint': 'taint(테인트): 노드에 붙여 toleration이 없는 파드를 밀어내는 표시입니다. 키=값:효과 꼴이고 효과는 NoSchedule, PreferNoSchedule, NoExecute입니다. 예: kubectl taint nodes node-4 dedicated=vector-db:NoSchedule.',
  'toleration': 'toleration(톨러레이션): 파드에 적어 특정 taint가 있는 노드에도 들어갈 수 있게 하는 허락입니다. 그 노드로 가라는 뜻은 아니어서, 특정 노드로 보내려면 nodeSelector나 node affinity를 함께 씁니다.',
  'topologySpreadConstraints': 'topologySpreadConstraints(토폴로지 분산 제약): 같은 label의 파드를 구역마다 고르게 흩어 놓는 규칙입니다. 구역 간 파드 수 차이를 maxSkew 이하로 유지하고, 어기게 될 때 놓지 않을지(DoNotSchedule) 놓을지(ScheduleAnyway) 정합니다.',
  'maxSkew': 'maxSkew(최대 치우침): topologySpreadConstraints에서 허용하는 구역 간 파드 수 차이입니다. 어떤 구역의 파드 수에서 가장 적은 구역의 파드 수를 뺀 값이 이를 넘으면 안 됩니다. 예: 노드별 2, 2, 1에서 maxSkew 1이면 다음 파드는 1개인 노드로만 갑니다.',
  'PriorityClass': 'PriorityClass(우선순위 클래스): 우선순위 이름과 숫자를 짝지은 클러스터 단위 객체입니다. 파드에 priorityClassName으로 붙이면 숫자가 클수록 대기열에서 앞서고, 자리가 없을 때 낮은 파드를 밀어낼 수 있습니다.',
  '파드 선점': '선점(preemption): 우선순위가 높은 파드가 놓일 자리가 없을 때 스케줄러가 낮은 우선순위 파드를 종료시켜 자리를 만드는 일입니다. 밀려난 파드도 정상 종료 유예 시간을 받습니다. PriorityClass의 preemptionPolicy: Never로 끌 수 있습니다.',
};
