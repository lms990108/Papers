---
title: 도커 컴포즈 (Docker Compose)
sidebar_position: 7
mdx:
  format: mdx
---

import Quiz from '@site/src/components/viz/Quiz';
import Term from '@site/src/components/Term';
import DockerComposeUpSteps from '@site/src/components/viz/infra/docker/DockerComposeUpSteps';

<Term k="compose">Docker Compose</Term>는 여러 컨테이너를 YAML 파일 하나에 적고 한꺼번에 띄우고 내리는 도구입니다. `docker run`에 붙이던 포트, 환경 변수, 볼륨 옵션이 파일 내용이 됩니다. 파일이 저장소에 남으므로 팀원 누구나 같은 구성을 띄울 수 있습니다.

이런 상황에서 쓰입니다.

- **개발 환경**: API를 고치면서 데이터베이스와 캐시를 내 PC에 함께 띄웁니다.
- **서버 한 대에 배포**: 앱과 데이터베이스를 파일 하나로 올리고 새 버전으로 바꿉니다.
- **통합 테스트**: 테스트 전에 필요한 것을 띄우고 끝나면 모두 지웁니다.

## 배경

문서 요약 API `summary-api`는 데이터베이스 Postgres와 캐시 Redis가 있어야 돕니다. `docker run`만 쓰면 [네트워크](./docker-network.md)를 만들고, [볼륨](./docker-volume.md)을 만들고, 컨테이너 셋을 옵션을 붙여 차례로 띄워야 합니다. 명령이 다섯 줄이고 옵션은 열 개가 넘습니다. 이 다섯 줄은 누군가의 터미널 기록에만 남기 쉽습니다. 한 사람은 볼륨 옵션을 빠뜨려 데이터를 잃고, 다른 사람은 네트워크를 빠뜨려 API가 `db`를 찾지 못합니다.

## compose 파일

같은 구성을 `compose.yaml`에 적으면 이렇습니다. `services` 아래의 항목 하나를 <Term k="서비스(compose)">서비스</Term>라고 하며, 서비스 하나가 `docker run` 한 번에 해당합니다.

```yaml
name: summary
services:
  api:
    image: registry.example.com/team/summary-api:1.4.2
    ports:
      - "127.0.0.1:8000:8000"          # 호스트 주소:호스트 포트:컨테이너 포트
    env_file: api.env                  # 컨테이너에 넣을 환경 변수 파일
    environment:
      DB_HOST: db                      # 서비스 이름이 곧 주소
      DB_PASSWORD: ${DB_PASSWORD}
      REDIS_URL: redis://redis:6379/0
    depends_on:
      db:
        condition: service_healthy     # db가 준비될 때까지 기다림
      redis:
        condition: service_started
  db:
    image: postgres:17
    environment:
      POSTGRES_USER: summary
      POSTGRES_DB: summary
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - db-data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "summary"]
      interval: 5s
      timeout: 3s
      retries: 10
  redis:
    image: redis:7
volumes:
  db-data:
```

파일이 있는 폴더에서 `docker compose up -d`를 치면 모두 뜹니다. `-d`는 터미널을 붙잡지 않고 뒤에서 돌리라는 뜻입니다.

## up이 만드는 것

`up`은 컨테이너만 만들지 않습니다. 컨테이너가 쓸 네트워크와 볼륨도 함께 만듭니다. 아래 그림에서 Next를 눌러 순서를 따라가 보세요.

<DockerComposeUpSteps />

이 묶음 전체를 <Term k="프로젝트(compose)">프로젝트</Term>라고 합니다. 만들어지는 것의 이름 앞에 프로젝트 이름 `summary`가 붙습니다. 파일에 `name:`을 적지 않으면 파일이 있는 폴더 이름이 프로젝트 이름이 됩니다.

모든 서비스는 `summary_default` 네트워크에 들어가고 서비스 이름으로 서로를 찾습니다. 그래서 `DB_HOST`에 IP 대신 `db`를 적습니다. 컨테이너를 다시 만들면 IP는 바뀔 수 있어도 이름은 그대로입니다. 호스트에서 접속할 것만 `ports`로 엽니다. `db`와 `redis`는 열지 않아도 `api`가 접속할 수 있습니다.

## 시작 순서와 healthcheck

컨테이너가 시작됐다고 안의 프로그램이 준비된 것은 아닙니다. Postgres는 처음 뜰 때 데이터 파일을 만드느라 시간이 걸립니다. 그 사이에 API가 접속하면 연결이 거부됩니다. 목록만 적는 `depends_on: [db]`는 `db` 컨테이너가 시작하기를 기다릴 뿐입니다.

<Term>healthcheck</Term>는 컨테이너 안에서 검사 명령을 되풀이해 실행하는 설정입니다. 명령이 0으로 끝나면 healthy가 됩니다. `condition: service_healthy`를 적으면 compose는 `db`가 healthy가 된 뒤에 `api`를 띄웁니다. `pg_isready`는 Postgres가 연결을 받는지 확인하는 명령입니다. 위 설정은 5초마다 검사하고 10번 연달아 실패하면 unhealthy로 표시합니다.

이 순서는 띄울 때만 챙겨 줍니다. 운영 중에 `db`가 잠깐 내려갈 수 있으므로 API에도 DB 접속을 다시 시도하는 코드가 있어야 합니다.

## .env와 env_file

이름이 비슷한 두 파일은 읽는 주체가 다릅니다.

| | `.env` | `env_file`에 적은 파일 |
| --- | --- | --- |
| 누가 읽나 | compose | compose가 읽어 컨테이너에 전달 |
| 쓰임 | `compose.yaml` 안의 `${...}` 자리를 채움 | 컨테이너의 환경 변수가 됨 |
| 컨테이너에 들어가나 | `compose.yaml`에서 가져다 쓴 값만 | 파일의 모든 값 |

`.env`에 적었다고 컨테이너에 들어가지는 않습니다. 직접 확인해 봤습니다. `.env`에 `LOG_LEVEL=info`와 `ONLY_DOTENV=1`을, `env_file`로 지정한 `api.env`에 `LOG_LEVEL=debug`와 `FROM_FILE=yes`를 적었습니다. `compose.yaml`의 `environment`에는 `LOG_LEVEL: ${LOG_LEVEL}` 한 줄을 뒀습니다. 컨테이너 안에서 본 값은 이렇습니다.

```text
FROM_FILE=yes
LOG_LEVEL=info
```

`ONLY_DOTENV`는 없습니다. `LOG_LEVEL`은 `environment`에 적은 값이 `env_file`의 값을 이겨 `info`가 됐습니다. 비밀번호가 든 `.env`와 `api.env`는 git에 올리지 않고, 필요한 키만 적은 예시 파일을 올립니다.

## 고친 뒤 다시 up

파일이나 이미지를 바꾼 뒤에는 `docker compose up -d`를 다시 칩니다. compose는 지금 떠 있는 컨테이너와 파일을 비교해 설정이나 이미지가 달라진 서비스만 다시 만듭니다.

앞의 시험에서 `.env`의 `LOG_LEVEL`만 바꾸고 `up`을 다시 했습니다. 시험에서는 `api` 자리에 nginx, `db` 자리에 MariaDB 이미지를 썼습니다.

```text
          up 전 컨테이너 ID    up 후 컨테이너 ID
api       a16e40a17367        aba53078d9bc    새로 만듦
db        91193571de08        91193571de08    그대로
```

`api`만 새 컨테이너가 됐고 `db`는 계속 돌았습니다. 다시 만든다는 것은 옛 컨테이너를 멈추고 새로 띄우는 것이라, 그 서비스는 잠깐 끊깁니다.

## 내리기

```bash
docker compose down       # 컨테이너와 네트워크를 지움. 볼륨은 남음
docker compose down -v    # compose 파일의 볼륨과 익명 볼륨까지 지움
```

시험에서 DB에 `keepme`라는 데이터베이스를 만들고 `down`한 뒤 `up`하니 그대로 있었습니다. `down -v`를 하면 다음 출력이 나오고 데이터는 사라집니다.

```text
 Volume papers-docker-c-demo_db-data Removed
```

`papers-docker-c-demo`는 시험에 쓴 프로젝트 이름입니다. `-v`는 처음부터 다시 만들 때만 붙입니다. 서버에서는 습관처럼 치지 않도록 조심합니다. 로그와 상태는 `docker compose logs -f api`, `docker compose ps`로 봅니다. 나머지 명령은 [명령어와 시나리오](../practice/docker.md)에 있습니다.

## 흔한 실수

- **API의 DB 주소를 `localhost`로 적기**: 컨테이너 안의 `localhost`는 자기 자신입니다. 서비스 이름을 씁니다.
- **`depends_on`만 적고 준비를 기다린다고 생각하기**: `healthcheck`와 `service_healthy`가 함께 있어야 합니다.
- **DB 포트를 `"5432:5432"`로 열기**: 서버 밖에서도 접속할 수 있게 됩니다. 필요 없으면 열지 않고, 필요하면 `127.0.0.1:`을 앞에 붙입니다.

## 정리

1. compose 파일
   - 서비스 하나가 `docker run` 한 번. 구성이 저장소에 남음
2. up
   - 프로젝트 이름이 붙은 네트워크와 볼륨을 함께 생성
   - 서비스 이름으로 서로 접속, 바뀐 서비스만 다시 생성
3. 시작 순서
   - `depends_on`에 `service_healthy`와 `healthcheck`를 함께
4. 환경 변수
   - `.env`는 파일의 빈칸 채우기, `env_file`은 컨테이너에 넣기
5. down
   - 볼륨은 남고, `-v`를 붙이면 삭제

## 퀴즈

<Quiz items={[
  {ask: '.env에 LLM_API_KEY를 적고 docker compose up을 했는데 api 컨테이너의 환경 변수에 LLM_API_KEY가 없습니다. compose 파일에는 env_file도 environment도 없습니다. 무엇이 문제입니까?', opts: ['.env는 compose 파일의 빈칸을 채울 뿐이라 컨테이너에 전달하도록 적어야 함', 'down -v를 하지 않아 옛 값이 남아 있음', 'depends_on이 없어 .env를 읽기 전에 컨테이너가 뜸'], ans: 0, why: '.env는 compose가 파일 안의 ${...}를 채울 때 읽습니다. 컨테이너에 넣으려면 environment에 LLM_API_KEY: ${LLM_API_KEY}를 적거나 env_file로 파일을 지정합니다.'},
  {ask: '처음 띄울 때만 api가 DB 연결 거부로 죽고, 잠시 뒤 다시 띄우면 잘 됩니다. 지금 설정은 depends_on: [db]입니다. 가장 알맞은 수정은 무엇입니까?', opts: ['api의 ports를 지운다', 'db에 healthcheck를 두고 depends_on의 condition을 service_healthy로 바꾼다', 'db의 볼륨을 지워 처음부터 다시 만들게 한다'], ans: 1, why: '목록 형태의 depends_on은 db 컨테이너가 시작하기만 기다립니다. Postgres가 연결을 받을 때까지 기다리려면 healthcheck와 service_healthy가 필요합니다.'},
]} />

## 영상으로 보기

- [Docker compose 를 이용해서 복잡한 도커 컨테이너를 제어하기](https://www.youtube.com/watch?v=EK6iYRCIjYs): 생활코딩, 약 16분
- [[따배도] 10-1. 빌드에서 운영까지 (using Docker Compose) - 이론편](https://www.youtube.com/watch?v=AYRVKB1L0Ak): TTABAE-LEARN, 약 22분

<details>
<summary>더 깊이: 환경 변수 우선순위, pg_isready에 -h를 붙인 이유, 참고한 공식 문서</summary>

**환경 변수가 여러 곳에 있을 때**: 대체로 `docker compose run -e`, `environment`, `env_file`, 이미지의 `ENV` 순으로 앞이 이깁니다. 셸이나 `.env`에서 값을 끌어오는 경우까지 넣으면 더 세분되므로 공식 문서의 표를 확인합니다. `.env`의 빈칸 채우기에서는 셸에 이미 있는 환경 변수가 `.env`보다 우선합니다.

**`pg_isready -h 127.0.0.1`**: 공식 Postgres 이미지는 처음 초기화할 때 임시 서버를 유닉스 소켓에만 열었다가 다시 시작합니다. `-h` 없이 검사하면 이 임시 서버에 성공해 너무 일찍 healthy가 될 수 있습니다. TCP 주소로 검사하면 피할 수 있습니다.

**검사 시간 설정의 기본값**: `interval` 30초, `timeout` 30초, `retries` 3, `start_period` 0초입니다. `start_period` 동안의 실패는 `retries`에 세지 않습니다.

참고한 문서(2026년 12월 기준)

- 시작 순서: https://docs.docker.com/compose/how-tos/startup-order/
- 네트워크: https://docs.docker.com/compose/how-tos/networking/
- 프로젝트 이름: https://docs.docker.com/compose/how-tos/project-name/
- 환경 변수 우선순위: https://docs.docker.com/compose/how-tos/environment-variables/envvars-precedence/
- up: https://docs.docker.com/reference/cli/docker/compose/up/
- down: https://docs.docker.com/reference/cli/docker/compose/down/
- HEALTHCHECK: https://docs.docker.com/reference/dockerfile/#healthcheck

</details>
