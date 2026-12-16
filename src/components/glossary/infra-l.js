// infra 분야 문서가 가르치는 용어(묶음 l). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // Helm
  'Helm': 'Helm(헬름): 쿠버네티스 매니페스트를 템플릿으로 만들어 두고 값을 채워 배포하는 패키지 관리 도구입니다. 배포 한 번 한 번을 번호로 기록해 이전 배포로 되돌릴 수 있습니다. 예: helm upgrade --install ingest-api ./charts/ingest-api -f values-prod.yaml',
  'chart': 'chart(차트): Helm이 배포하는 꾸러미입니다. Chart.yaml(이름·버전), values.yaml(기본값), templates/(빈칸이 뚫린 매니페스트)로 이루어집니다. .tgz 파일 하나로 묶어 레지스트리에 올릴 수 있습니다.',
  'release': 'release(릴리스): chart를 클러스터에 한 번 설치한 결과에 붙인 이름입니다. 같은 chart를 이름만 달리해 여러 번 설치할 수 있습니다. 예: namespace rag의 release ingest-api',
  'revision': 'revision(리비전): release의 배포 한 번을 가리키는 번호입니다. install이 1이고 upgrade나 rollback을 할 때마다 1씩 올라갑니다. 각 revision은 release namespace의 Secret에 기록됩니다.',
  'Go template': 'Go template(고 템플릿): Go 언어의 텍스트 템플릿 문법입니다. {{ }} 안에 값이나 함수를 적으면 그 자리가 결과 글자로 바뀝니다. Helm은 여기에 toYaml, nindent 같은 함수를 더해 씁니다.',
  'Helm hook': 'Helm hook(헬름 훅): 설치·업그레이드·삭제 같은 시점의 앞뒤에 따로 실행하도록 annotation을 단 오브젝트입니다. 예: upgrade 전에 데이터를 옮기는 Job에 helm.sh/hook: pre-upgrade를 단다.',

  // Kustomize
  'Kustomize': 'Kustomize(커스터마이즈): 평범한 쿠버네티스 YAML에 환경별 차이를 패치로 덧대어 최종 매니페스트를 만드는 도구입니다. 템플릿 문법을 쓰지 않고, kubectl에 들어 있어 kubectl apply -k로 바로 씁니다.',
  'base': 'base(베이스): Kustomize에서 여러 환경이 함께 쓰는 공통 매니페스트를 담은 디렉터리입니다. 자기를 누가 쓰는지 모르고, 여러 overlay가 resources로 불러 씁니다.',
  'overlay': 'overlay(오버레이): base를 불러온 뒤 한 환경의 차이(image tag, replicas, 설정값, 패치)만 적은 Kustomize 디렉터리입니다. 예: overlays/prod에는 replicas: 3과 운영 tag만 있다.',
  'strategic merge patch': 'strategic merge patch(전략적 병합 패치): 고칠 오브젝트와 같은 모양의 YAML 조각으로 필드를 더하거나 바꾸는 패치입니다. containers 같은 목록은 name으로 항목을 맞춰 합칩니다. 이름이 틀리면 항목이 새로 추가됩니다.',
  'JSON Patch': 'JSON Patch(제이슨 패치, RFC 6902): 경로와 동작(add, remove, replace 등)을 적어 문서를 고치는 형식입니다. 예: /spec/template/spec/containers/0/livenessProbe를 remove. 목록을 번호로 가리켜 순서가 바뀌면 깨집니다.',
  'Kustomize component': 'Kustomize component(컴포넌트): 여러 overlay가 골라 붙일 수 있는 변경 묶음입니다. kind: Component로 만들고 overlay의 components 목록에 적습니다. 예: 개발·스테이징에만 붙이는 debug-log component',
};
