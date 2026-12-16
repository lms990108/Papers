// infra 분야 문서가 가르치는 용어(묶음 g). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // 배포 전략
  '블루그린 배포': '블루그린 배포(blue-green deployment): 지금 버전(blue)과 새 버전(green)을 같은 크기로 나란히 띄워 두고, 트래픽이 가는 곳만 한 번에 바꾸는 배포 방식입니다. 쿠버네티스에서는 Service selector의 version label을 바꿔 전환합니다. blue를 남겨 두면 몇 초 만에 되돌릴 수 있지만 그동안 파드가 두 배 듭니다.',
  '카나리 배포': '카나리 배포(canary deployment): 새 버전을 적은 수로 띄워 요청 일부만 받게 하고, 지표가 괜찮으면 비율을 늘려 가는 배포 방식입니다. 기본 객체만 쓰면 같은 label을 가진 Deployment 둘의 replicas 비율로 나눕니다. stable 4 : canary 1이면 약 20%입니다.',
  'keep-alive': 'keep-alive(연결 유지): HTTP 요청이 끝나도 TCP 연결을 닫지 않고 다음 요청에 다시 쓰는 방식입니다. 연결을 맺는 비용이 줄지만, Service 뒤의 파드는 연결이 처음 생길 때 한 번만 골라지므로 한 클라이언트의 요청이 계속 같은 파드로 갑니다.',
  '점진적 배포': '점진적 배포(progressive delivery): 새 버전을 작은 비율로 내보내고, 지표를 자동으로 확인하면서 단계적으로 넓히거나 문제가 보이면 되돌리는 방식입니다. 카나리에 자동 판정과 자동 롤백을 더한 것으로, Argo Rollouts나 Flagger 같은 도구가 맡습니다.',

  // API 버전과 CRD
  'API 그룹': 'API 그룹(API group): 쿠버네티스 API를 성격별로 묶은 단위입니다. apiVersion은 그룹/버전 꼴로 쓰고(apps/v1, batch/v1), 가장 오래된 core 그룹만 그룹 이름 없이 v1이라고 씁니다. 그룹마다 버전을 따로 올리고 없앨 수 있습니다.',
  'deprecation': 'deprecation(사용 중단 예고): API나 기능을 앞으로 없앨 것이라고 미리 알리는 단계입니다. 그동안은 계속 동작하지만 경고가 붙습니다. 쿠버네티스 beta API는 deprecation 뒤 9개월 또는 3개 릴리스 중 긴 쪽이 지나면 제거될 수 있습니다.',
  'CRD': 'CRD(CustomResourceDefinition): 쿠버네티스 API에 새 종류(kind)를 등록하는 객체입니다. 이름, 그룹, 버전, 스키마를 적어 apply하면 그 kind를 kubectl get, apply로 다룰 수 있게 됩니다. CRD 자신은 저장 칸만 만들고, 실제 일은 컨트롤러가 합니다.',
  '커스텀 리소스': '커스텀 리소스(custom resource): CRD로 등록한 kind의 객체입니다. 예: CRD vectorindexes.rag.example.com을 등록한 뒤 만든 VectorIndex docs. 다른 객체처럼 etcd에 저장되고 RBAC, label, namespace가 그대로 적용됩니다.',
  'storage version': 'storage version(저장 버전): 한 리소스가 여러 API 버전으로 제공될 때 etcd에 실제로 저장하는 버전입니다. 다른 버전으로 요청이 오면 API 서버가 변환해 내줍니다. CRD에서는 versions 중 storage: true인 것 하나가 저장 버전입니다.',
  'Operator': 'Operator(오퍼레이터): 커스텀 리소스를 지켜보며 특정 앱의 설치, 설정, 백업, 업그레이드 같은 운영 지식을 조정 루프로 실행하는 컨트롤러입니다. 사람이 원하는 상태를 커스텀 리소스에 적으면 Operator가 실제 자원을 만들고 맞춥니다.',
  'admission webhook': 'admission webhook(어드미션 웹훅): API 서버가 요청을 etcd에 저장하기 직전에 HTTPS로 부르는 외부 서버입니다. mutating 웹훅은 요청 내용을 고치고(사이드카 주입 등), validating 웹훅은 규칙에 맞지 않으면 거절합니다. 기본 failurePolicy가 Fail이라 웹훅이 죽으면 그 요청이 막힙니다.',

  // kubectl 실전
  '명령형 명령': '명령형 명령(imperative command): 원하는 상태를 파일에 적는 대신 "이것을 만들어라, 바꿔라"를 명령 한 줄로 시키는 방식입니다. 예: kubectl create deployment, kubectl scale, kubectl set image. 빠르지만 기록이 남지 않아, 운영에서는 결과를 YAML로 받아 git에 남기는 데 씁니다.',
  'dry-run': 'dry-run(시험 실행): 실제로 만들거나 바꾸지 않고 결과만 보여 주는 실행입니다. kubectl의 --dry-run=client는 API 서버에 보내지 않고 객체를 출력하고, --dry-run=server는 서버 검사와 admission까지 거치되 저장하지 않습니다.',
  'JSONPath': 'JSONPath(제이슨패스): JSON 안의 값을 경로로 짚는 표기입니다. kubectl get -o jsonpath에서 .items[*].metadata.name은 목록의 모든 원소에서 metadata 아래 name을 뜻합니다. range … end로 원소마다 여러 칸을 한 줄씩 찍을 수 있습니다.',
  'custom-columns': 'custom-columns(사용자 지정 칸): kubectl get 출력을 제목:경로 쌍으로 원하는 칸만 골라 표로 보여 주는 형식입니다. 예: -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName. 경로는 JSONPath와 같은 모양입니다.',
};
