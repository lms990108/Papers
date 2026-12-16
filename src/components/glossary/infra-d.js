// infra 분야 문서가 가르치는 용어(묶음 d). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  'probe': 'probe(프로브): kubelet이 컨테이너에 정해진 간격으로 던지는 상태 검사입니다. 결과에 따라 파드를 Service에서 빼거나 컨테이너를 재시작합니다. 예를 들어 10초마다 GET /health를 보내 200이 오는지 봅니다.',
  'readinessProbe': 'readinessProbe(레디니스 프로브): 컨테이너가 지금 요청을 받을 수 있는지 묻는 검사입니다. 실패하면 파드를 Service의 요청 대상에서 빼고, 재시작은 하지 않습니다. 기동 중 설정을 읽는 20초 동안은 실패해서 요청이 오지 않습니다.',
  'livenessProbe': 'livenessProbe(라이브니스 프로브): 컨테이너를 다시 띄워야 할 만큼 망가졌는지 묻는 검사입니다. failureThreshold번 연이어 실패하면 kubelet이 컨테이너를 재시작합니다. 30초 간격이면 멈춘 뒤 늦어도 90초 안에 재시작됩니다.',
  'startupProbe': 'startupProbe(스타트업 프로브): 기동이 끝났는지만 따로 묻는 검사입니다. 성공할 때까지 liveness와 readiness 검사를 미루고, 끝내 실패하면 재시작합니다. periodSeconds 10, failureThreshold 18이면 기동에 최대 180초를 줍니다.',
  'failureThreshold': 'failureThreshold(실패 허용 횟수): probe가 몇 번 연이어 실패해야 실패로 판정할지 정하는 값으로 기본 3입니다. 한두 번의 일시적인 실패로 재시작하지 않게 막습니다. 30초 간격에 3이면 30 × 3 = 90초 동안 계속 실패해야 합니다.',
  'gunicorn': 'gunicorn(구니콘): Python 웹 앱을 여러 워커 프로세스로 띄워 요청을 나눠 처리하는 서버입니다. 워커마다 스레드를 둘 수 있어 동시에 받을 수 있는 요청 수는 워커 수 × 스레드 수입니다. 워커 2개에 스레드 3개면 6개입니다.',
  'SIGTERM': 'SIGTERM(종료 요청 시그널): 프로세스에 정리하고 끝내라고 보내는 15번 시그널입니다. 쿠버네티스는 컨테이너를 내릴 때 먼저 SIGTERM을 보내고, 유예 시간(기본 30초)이 지나도 살아 있으면 SIGKILL(9번)로 강제로 끝냅니다.',
  'Events': 'Events(이벤트): 스케줄러, kubelet 같은 구성 요소가 오브젝트에 대해 남기는 짧은 기록입니다. 앱 코드가 돌기 전의 실패 이유가 여기에 남고, kubectl describe 맨 아래에 나옵니다. 예: secret "ingest-api-auth" not found. 기본 1시간 보관됩니다.',
  'Pending': 'Pending(대기): 클러스터가 파드를 받았지만 컨테이너가 아직 준비되지 않은 phase입니다. 노드 배정을 기다리는 시간과 이미지를 받는 시간이 모두 들어갑니다. STATUS 열에 Pending이 오래 남으면 대개 노드 배정에서 멈춘 것입니다.',
  'ImagePullBackOff': 'ImagePullBackOff(이미지 받기 대기): 이미지 받기에 실패해 다음 시도까지 기다리는 상태입니다. 기다림은 시도마다 늘어 5분에서 멈춥니다. tag 오타나 레지스트리 계정 누락이 흔한 원인입니다.',
  'CreateContainerConfigError': 'CreateContainerConfigError(컨테이너 설정 오류): 컨테이너에 넣을 설정을 만들지 못한 상태입니다. 참조한 ConfigMap이나 Secret, 또는 지정한 키가 없을 때 생깁니다. 앱이 돌기 전이라 로그는 없고 Events에 이유가 남습니다.',
  'CrashLoopBackOff': 'CrashLoopBackOff(재시작 반복 대기): 컨테이너가 뜨자마자 종료하기를 반복해 kubelet이 다음 재시작까지 기다리는 상태입니다. 원인은 앱 안에 있어서 kubectl logs --previous로 직전 로그를 봅니다. 기다림은 10초부터 두 배씩 늘어 5분에서 멈춥니다.',
  'back-off': 'back-off(백오프): 실패할 때마다 다음 시도까지의 간격을 늘리는 방식입니다. 망가진 대상을 쉴 새 없이 다시 두드리지 않게 합니다. 10초에서 시작해 두 배씩 늘리면 10, 20, 40, 80, 160초가 됩니다.',
  '종료 코드': '종료 코드(exit code): 프로세스가 끝나며 남기는 숫자입니다. 0은 정상, 1 같은 작은 값은 앱 오류이고, 128보다 크면 시그널로 끝났다는 뜻입니다. 137은 128 + 9로 SIGKILL을 받았다는 뜻입니다.',
};
