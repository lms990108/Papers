// infra 분야 문서가 가르치는 용어(묶음 p). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  // 비밀값 관리
  'Sealed Secrets': 'Sealed Secrets(실드 시크릿): 클러스터 안 컨트롤러의 공개키로 Secret을 암호화한 SealedSecret을 git에 두게 하는 도구입니다. 개인키를 가진 컨트롤러만 풀어서 보통의 Secret을 만듭니다. 개인키를 잃으면 저장소의 SealedSecret은 모두 풀 수 없습니다.',
  'SOPS': 'SOPS(Secrets OPerationS, 솝스): YAML·JSON 파일에서 키 이름은 그대로 두고 값만 암호화하는 CLI 도구입니다. 열쇠로 age 키나 클라우드 KMS를 씁니다. 예: INGEST_AUTH_PASSWORD: ENC[AES256_GCM,data:...]',
  'External Secrets Operator': 'External Secrets Operator(ESO): AWS Secrets Manager, Vault 같은 외부 비밀 저장소의 값을 주기적으로 읽어 쿠버네티스 Secret으로 만들어 주는 오퍼레이터입니다. git에는 어느 항목을 가져올지 적은 ExternalSecret만 둡니다.',
  'Vault': 'Vault(볼트): 비밀값을 저장하고, 요청마다 유효 시간이 짧은 DB 계정 같은 자격 증명을 새로 만들어 주는 HashiCorp의 서버입니다. 1.15부터 BSL 라이선스이고, MPL 라이선스 포크로 OpenBao가 있습니다.',
  'age': 'age(에이지): 공개키로 파일을 암호화하는 작고 단순한 암호화 도구이자 키 형식입니다. 공개키는 age1로 시작하는 한 줄이라 저장소에 적어 두기 쉽고, SOPS의 열쇠로 많이 씁니다.',
  '봉투 암호화': '봉투 암호화(envelope encryption): 데이터는 데이터 키로 암호화하고, 그 데이터 키를 다시 밖에 있는 키(KMS의 키)로 암호화해 함께 저장하는 방식입니다. 저장된 것만 가져가서는 풀 수 없고, 밖의 키를 바꾸면 데이터 키만 다시 감싸면 됩니다.',
  'Reloader': 'Reloader(리로더): Deployment가 쓰는 ConfigMap이나 Secret이 바뀌면 그 Deployment를 자동으로 롤링 재시작해 주는 작은 컨트롤러입니다. Deployment annotation으로 감시할 대상을 정합니다. 예: secret.reloader.stakater.com/reload: "ingest-api-auth"',

  // 정책 엔진
  'Kyverno': 'Kyverno(키베르노): 쿠버네티스 전용 정책 엔진입니다. admission 웹훅으로 요청을 검사·수정하고, 다른 리소스를 만들고, 기존 리소스를 감사해 PolicyReport로 남깁니다. 1.20부터 새 정책은 CEL 기반 policies.kyverno.io 형식으로 씁니다.',
  'OPA Gatekeeper': 'OPA Gatekeeper(게이트키퍼): 범용 정책 엔진 OPA를 쿠버네티스 admission에 붙인 프로젝트입니다. 규칙 로직은 ConstraintTemplate에 Rego로 쓰고, 적용 범위와 값은 Constraint로 정합니다. 기존 리소스도 주기적으로 감사합니다.',
  'Rego': 'Rego(레고): OPA의 정책 언어입니다. "어떤 조건이면 위반인가"를 규칙으로 적으면, 입력 데이터에서 그 조건이 성립하는 경우를 모두 찾아 줍니다. 예: violation 규칙이 하나라도 성립하면 요청을 거절',
  'PolicyReport': 'PolicyReport(정책 보고서): 리소스가 정책을 통과했는지 실패했는지를 기록하는 쿠버네티스 리소스입니다. Kyverno가 리소스마다 하나씩 만들고 PASS, FAIL 개수와 실패 메시지를 담습니다. kubectl get policyreport로 봅니다.',

  // Velero 백업
  'Velero': 'Velero(벨레로): 쿠버네티스 리소스와 볼륨 데이터를 클러스터 밖 오브젝트 스토리지에 백업하고, namespace나 label 단위로 골라 복원하거나 다른 클러스터로 옮기는 도구입니다. CNCF Sandbox 프로젝트입니다.',
  '오브젝트 스토리지': '오브젝트 스토리지(object storage): 파일을 디렉터리 대신 버킷 안의 키로 저장하고 HTTP API로 읽고 쓰는 저장소입니다. AWS S3가 대표이고 MinIO 같은 S3 호환 제품이 많습니다. 백업처럼 크고 오래 두는 데이터에 씁니다.',
  'Kopia': 'Kopia(코피아): 파일을 조각으로 나눠 이미 올린 조각은 다시 올리지 않는 백업 도구입니다. 증분 백업과 중복 제거가 기본이라 매일 백업해도 바뀐 양만큼만 저장소가 늘어납니다. Velero가 볼륨 데이터를 올릴 때 씁니다.',
  'RPO': 'RPO(recovery point objective, 복구 시점 목표): 사고가 났을 때 잃어도 되는 데이터의 최대 양을 시간으로 적은 것입니다. 하루 한 번 백업하면 최악의 경우 24시간치를 잃으므로 RPO는 24시간입니다.',
  'RTO': 'RTO(recovery time objective, 복구 시간 목표): 사고가 난 뒤 서비스를 다시 돌려놓기까지 허용하는 최대 시간입니다. 복원 리허설에서 잰 실제 복원 시간이 이 값 안에 들어와야 합니다.',
};
