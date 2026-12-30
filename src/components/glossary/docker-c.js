export default {
  healthcheck: 'healthcheck(헬스체크): 도커가 컨테이너 안에서 정해진 간격으로 검사 명령을 실행해 healthy, unhealthy를 표시하는 설정입니다. 예: 5초마다 pg_isready 실행',
  'docker.sock': 'docker.sock(도커 소켓): 도커 명령이 도커 데몬에 요청을 보내는 통로인 유닉스 소켓 파일(/var/run/docker.sock)입니다. 이 파일을 쓸 수 있으면 호스트를 관리자처럼 다룰 수 있습니다.',
  '서비스(compose)': '서비스(service): compose 파일의 services 아래에 적는 항목 하나로, 같은 이미지와 설정으로 띄우는 컨테이너의 정의입니다. 쿠버네티스의 Service와는 다른 말입니다. 예: api, db',
  '프로젝트(compose)': '프로젝트(project): compose가 함께 만들고 지우는 컨테이너, 네트워크, 볼륨의 묶음입니다. 이름은 따로 정하지 않으면 compose 파일이 있는 폴더 이름입니다.',
  rootless: 'rootless(루트리스) 모드: 도커 데몬과 컨테이너를 root가 아닌 일반 사용자로 실행하는 설치 방식입니다.',
};
