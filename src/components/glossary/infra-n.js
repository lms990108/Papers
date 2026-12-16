// infra 분야 문서가 가르치는 용어(묶음 n). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // Istio와 서비스 메시
  '서비스 메시': '서비스 메시(service mesh): 서비스 사이를 오가는 요청을 앱 코드 밖의 프록시가 처리하게 하는 층입니다. 재시도·타임아웃·mTLS·접근 제어·지표를 프록시 설정으로 한 번에 정합니다. Istio, Linkerd가 대표적입니다.',
  'Envoy': 'Envoy(엔보이): C++로 만든 고성능 L4·L7 프록시입니다. Istio의 sidecar와 waypoint, 여러 Gateway API 구현이 Envoy를 씁니다. 설정을 xDS라는 API로 실행 중에 받아 바꿉니다.',
  'istiod': 'istiod(이스티오디): Istio의 control plane입니다. 라우팅·보안 리소스를 프록시 설정으로 바꿔 내려 주고, 사설 CA로 워크로드 인증서를 발급합니다. 보통 istio-system namespace에 Deployment로 뜹니다.',
  'ztunnel': 'ztunnel(지터널): Istio ambient 모드에서 노드마다 DaemonSet으로 뜨는 L4 프록시입니다. 그 노드 파드들의 연결을 mTLS로 감싸고 신원 기반 L4 접근 제어와 TCP 지표를 맡습니다. HTTP 내용은 읽지 않습니다.',
  'waypoint': 'waypoint(웨이포인트): Istio ambient 모드에서 L7 기능(HTTP 라우팅, 경로별 접근 제어, 장애 주입 등)이 필요한 곳에만 두는 Envoy 프록시입니다. 보통 namespace마다 Deployment 하나로 두고 Gateway API로 설정합니다.',
  'mTLS': 'mTLS(mutual TLS, 상호 TLS): 서버만 인증서를 내보이는 보통 TLS와 달리 양쪽이 모두 인증서를 내보이는 TLS입니다. 통신이 암호화되고, 받는 쪽이 보낸 쪽의 신원(예: ServiceAccount)을 확인할 수 있습니다.',
  'VirtualService': 'VirtualService(가상 서비스): Istio에서 요청을 어디로 보낼지 정하는 리소스입니다. 경로·헤더별 라우팅, 버전별 가중치, 타임아웃, 재시도, 장애 주입을 적습니다. 예: agent-api 요청의 90%는 v1, 10%는 v2로.',
  'DestinationRule': 'DestinationRule(목적지 규칙): Istio에서 요청을 보낸 뒤 대상을 어떻게 다룰지 정하는 리소스입니다. label로 묶은 버전(subset), 연결 풀 크기, 5xx를 내는 파드를 잠시 빼는 outlier detection을 적습니다.',
  'PeerAuthentication': 'PeerAuthentication(피어 인증): Istio에서 받는 쪽 워크로드가 mTLS를 요구할지 정하는 리소스입니다. PERMISSIVE(기본)는 mTLS와 평문을 모두 받고, STRICT는 mTLS만 받습니다.',
  'AuthorizationPolicy': 'AuthorizationPolicy(인가 정책): Istio에서 누가(ServiceAccount 신원, namespace) 무엇을(포트, HTTP 메서드·경로) 부를 수 있는지 정하는 리소스입니다. CUSTOM → DENY → ALLOW 순서로 평가합니다.',
  'canary': 'canary(카나리) 배포: 새 버전에 요청의 일부(예: 10%)만 보내 문제가 없는지 본 뒤 비율을 늘려 가는 배포 방식입니다. 탄광에서 유독 가스를 먼저 알아채려고 데려가던 카나리아에서 온 이름입니다.',
  '장애 주입': '장애 주입(fault injection): 프록시가 일부 요청에 일부러 지연이나 오류 응답을 넣는 기능입니다. 호출하는 쪽이 느림과 실패를 제대로 다루는지 운영 전에 확인하는 데 씁니다. 예: agent-api 요청의 20%에 503.',
  'Kiali': 'Kiali(키알리): Istio 지표를 읽어 서비스 사이 호출 관계를 그래프로 보여 주는 웹 콘솔입니다. 화살표마다 초당 요청과 오류율, mTLS 여부가 표시되고 Istio 설정 오류도 검사합니다.',

  // cert-manager
  'cert-manager': 'cert-manager(서트 매니저): TLS 인증서를 CA에서 발급받아 Secret에 넣고, 만료 전에 알아서 다시 받아 바꿔 넣는 쿠버네티스 컨트롤러입니다. Certificate 리소스에 원하는 인증서를 적어 두면 나머지를 맞춥니다.',
  'TLS 인증서': 'TLS 인증서(TLS certificate): "이 공개 키의 주인이 이 도메인이다"를 인증 기관이 서명해 보증한 파일입니다. 클라이언트는 서명한 CA를 믿는지, 이름이 맞는지, 기간이 지나지 않았는지를 확인합니다.',
  '인증 기관': '인증 기관(certificate authority, CA): 인증서에 서명해 그 내용을 보증하는 주체입니다. 브라우저와 운영체제에 미리 들어 있는 공인 CA가 있고, 회사나 클러스터 안에서만 믿도록 만든 사설 CA가 있습니다.',
  'ACME': 'ACME(Automatic Certificate Management Environment): CA와 클라이언트가 도메인 소유 확인부터 인증서 발급까지를 사람 없이 주고받는 프로토콜입니다(RFC 8555). Let\'s Encrypt가 대표적인 ACME CA입니다.',
  "Let's Encrypt": "Let's Encrypt(렛츠 인크립트): ACME로 무료 TLS 인증서를 자동 발급하는 공인 CA입니다. 기본 수명은 90일이고 2027년 2월 64일, 2028년 2월 45일로 줄어듭니다. 2025년 6월부터 만료 알림 메일은 보내지 않습니다.",
  'Issuer': 'Issuer(발급자): cert-manager에서 인증서를 어디서 어떻게 받을지 적는 namespace 범위 리소스입니다. ACME(Let\'s Encrypt), 사설 CA, 자체 서명 등 종류가 있고 같은 namespace의 Certificate만 씁니다.',
  'ClusterIssuer': 'ClusterIssuer(클러스터 발급자): Issuer와 같지만 클러스터 범위라 모든 namespace의 Certificate가 쓸 수 있습니다. 참조하는 Secret은 cert-manager가 설치된 namespace(기본 cert-manager)에 둡니다.',
  'Certificate 리소스': 'Certificate(cert-manager): 원하는 인증서를 적는 리소스입니다. 도메인 이름(dnsNames), 결과를 담을 Secret 이름, 쓸 Issuer를 적으면 cert-manager가 발급하고 만료 전에 갱신합니다.',
  'CertificateRequest': 'CertificateRequest(인증서 요청): cert-manager가 발급을 한 번 시도할 때마다 만드는 리소스입니다. 개인 키로 만든 CSR을 담아 Issuer에 넘기고, Issuer가 돌려준 인증서나 오류를 기록합니다.',
  'HTTP-01': 'HTTP-01: ACME의 도메인 확인 방식입니다. CA가 http://도메인/.well-known/acme-challenge/토큰 에 요청해 약속된 값이 오는지 봅니다. 80 포트가 인터넷에서 열려 있어야 하고 와일드카드 인증서는 받을 수 없습니다.',
  'DNS-01': 'DNS-01: ACME의 도메인 확인 방식입니다. _acme-challenge.도메인 에 약속된 값을 담은 TXT 레코드를 만들고 CA가 DNS로 조회합니다. DNS 업체 API 토큰이 필요하고, 와일드카드와 내부 전용 주소도 됩니다.',
  '와일드카드 인증서': '와일드카드 인증서(wildcard certificate): *.rag.example.com처럼 한 단계 아래의 모든 서브도메인에 쓰는 인증서입니다. agent.rag.example.com에는 맞지만 a.b.rag.example.com에는 맞지 않습니다. ACME에서는 DNS-01로만 받습니다.',
  'trust-manager': 'trust-manager(트러스트 매니저): cert-manager 프로젝트의 컨트롤러로, CA 인증서 묶음을 Bundle 리소스에 적으면 여러 namespace에 ConfigMap으로 나눠 줍니다. 사설 CA를 앱들이 믿게 할 때 씁니다.',
};
