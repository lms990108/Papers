---
title: Infra 실무
sidebar_position: 0
---

실무에서 자주 쓰는 명령어와 매니페스트를 상황별로 모았습니다. 목록에는 이름만 보이고 누르면 설명, 사용 목적, 대표 옵션, 자주 쓰는 형태가 펼쳐집니다.

- [Docker](./docker.md): 태그 붙여 올리고 서버에서 교체하는 실무 시나리오, 컨테이너 보기, 로그와 접속, 이미지 빌드와 배포, docker compose, 디스크 정리
- [Kubernetes](./kubernetes/): 앱 하나를 빌드해 배포하기까지의 예시 시나리오
  - [kubectl 명령어](./kubernetes/kubectl.md): 상태 보기, 파드가 안 뜰 때, 배포와 되돌리기, 설정, 네트워크, 노드, 권한
  - [매니페스트](./kubernetes/manifest.md): 복사해서 쓰는 YAML 모음. 앱 띄우기, 설정과 비밀값, 네트워크, 저장 공간, Job과 CronJob, HPA, 권한
  - [트러블슈팅](./kubernetes/troubleshooting.md): ImagePullBackOff, CrashLoopBackOff 등 STATUS별 원인과 할 일, 종료 코드
  - [이미지 배포 시나리오](./kubernetes/image-scenarios.md): 레지스트리로 배포, 폐쇄망 노드에 파일로 넣기, 시험 클러스터에 넣기, 이미지를 못 찾거나 옛 코드가 돌 때
  - [containerd](./kubernetes/containerd.md): kubectl·crictl·ctr·nerdctl의 차이, load와 import, `-n k8s.io`의 뜻, 노드에서 파드 보기(crictl), 이미지 넣고 빼기(ctr), Docker처럼 쓰기(nerdctl), 사내 레지스트리 등록
- [Elasticsearch](./elasticsearch/): 처음 보는 클러스터 파악, 검색이 안 될 때, 인덱스 교체, 조건 삭제 같은 실무 시나리오
  - [자주 쓰는 명령어](./elasticsearch/commands.md): 상태 보기, 인덱스, 문서, 작업과 설정, 스냅샷, 계정과 권한
  - [쿼리 문법](./elasticsearch/query.md): 단어 찾기, 값으로 거르기, 조건 합치기, 정렬과 페이지, 집계, 벡터 검색, ES\|QL, KQL, Python
- [Linux](./linux.md): 파일과 폴더, 텍스트 다루기, 권한, 디스크, 프로세스, 서비스, 네트워크, 원격 접속
- [Shell (sh)](./shell.md): 스크립트 시작하기, 변수와 따옴표, 조건과 반복, 입력과 출력, 실행 제어, 단축키
- [Vim / Vi](./vim.md): 저장하고 나가기, 움직이기, 복사와 붙여넣기, 찾고 바꾸기, 여러 줄 고르기, 설정
