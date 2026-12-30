// 도커 문서(개요, 실행과 수명, Dockerfile)가 가르치는 용어.
export default {
  'Docker Engine': 'Docker Engine(도커 엔진): 도커의 본체입니다. 뒤에서 도는 dockerd와 그 API, 명령을 보내는 docker CLI를 묶어 부르는 이름입니다.',
  'dockerd': 'dockerd(도커 데몬): 뒤에서 계속 떠 있으면서 docker 명령의 요청을 받아 이미지, 컨테이너, 네트워크, 볼륨을 관리하는 프로그램입니다.',
  'runc': 'runc: 리눅스의 namespace와 cgroup을 설정해 컨테이너의 프로세스를 실제로 시작하는 작은 프로그램입니다. 시작시키고 나면 끝납니다.',
  'CLI': 'CLI(command-line interface): 터미널에 글자로 명령을 쳐서 쓰는 프로그램입니다. docker 명령이 여기에 해당합니다.',
  '쓰기 층': '쓰기 층(writable layer): 컨테이너마다 이미지 레이어 위에 하나씩 얹는 층입니다. 컨테이너 안에서 고친 파일이 여기에 남고, 컨테이너를 지우면 함께 사라집니다.',
  'exec form': 'exec form: CMD ["uvicorn", "app:app"]처럼 JSON 배열로 적는 형식입니다. 셸을 거치지 않고 프로그램을 바로 실행합니다.',
  'shell form': 'shell form: CMD uvicorn app:app처럼 한 줄 문자열로 적는 형식입니다. 리눅스에서는 /bin/sh -c로 실행합니다.',
  '분리 실행': '분리 실행(detached mode): docker run -d처럼 컨테이너를 뒤에서 돌리고 터미널은 바로 돌려받는 방식입니다.',
};
