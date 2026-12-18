// kafka-c 묶음 용어. 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  'Kafka Connect': 'Kafka Connect(카프카 커넥트): Kafka와 DB·검색 엔진·파일 저장소 사이에서 데이터를 옮기는 일을 코드 대신 설정으로 하게 해 주는 실행 틀입니다. 커넥터 설정을 REST API로 올리면 worker들이 일을 나눠 실행하고 어디까지 옮겼는지도 기억합니다. 예: 설정 JSON 하나로 PostgreSQL 테이블 변경을 topic에 계속 쓰게 합니다.',
  'CDC': 'CDC(change data capture): DB 테이블에서 일어난 INSERT·UPDATE·DELETE를 하나하나 이벤트로 뽑아내는 방법입니다. 테이블을 주기적으로 조회하는 대신 DB의 변경 로그를 읽으므로 삭제와 늦게 커밋된 변경도 빠지지 않습니다. 예: 게시글 하나를 지우면 op가 d인 이벤트가 나옵니다.',
  'Debezium': 'Debezium(디비지움): Kafka Connect 위에서 도는 오픈소스 CDC 커넥터 모음입니다. PostgreSQL WAL이나 MySQL binlog를 복제본처럼 받아 읽고, 커밋된 변경마다 before·after·op가 담긴 레코드를 topic에 씁니다. 예: 테이블 public.board_posts의 변경은 topic board.public.board_posts에 쌓입니다.',
  'Connect worker': 'worker(Kafka Connect): 커넥터와 task를 실행하는 Kafka Connect의 JVM 프로세스입니다. 같은 group.id를 쓰는 worker끼리 클러스터를 이루고, 하나가 죽으면 다른 worker가 그 task를 이어받습니다. 예: Connect 파드 2개가 worker 2개입니다.',
  'Connect task': 'task(Kafka Connect): 커넥터의 일을 나눈 실행 단위로, 실제로 데이터를 읽고 씁니다. tasks.max로 상한을 주면 커넥터가 몇 개로 나눌지 정하고 worker에 흩어 놓습니다. 예: ES sink 커넥터에 tasks.max 3이면 partition 6개를 task 3개가 둘씩 맡습니다.',
  'source connector': 'source connector: 바깥 시스템을 읽어 Kafka topic에 쓰는 커넥터입니다. 어디까지 읽었는지는 Connect의 connect-offsets topic에 커넥터 이름별로 저장합니다. 예: Debezium PostgreSQL 커넥터는 마지막으로 처리한 WAL 위치(LSN)를 저장합니다.',
  'sink connector': 'sink connector: Kafka topic을 읽어 바깥 시스템에 쓰는 커넥터입니다. 보통 컨슈머처럼 consumer group connect-<커넥터 이름>으로 offset을 커밋합니다. 예: Elasticsearch sink 커넥터는 레코드 하나를 ES 문서 하나로 씁니다.',
  'binlog': 'binlog(binary log): MySQL이 데이터 변경을 순서대로 기록하는 로그입니다. 복제본은 이 로그를 받아 같은 변경을 따라 하고, CDC 도구도 같은 방식으로 읽습니다. 예: binlog_format=ROW면 바뀐 행의 값이 그대로 남습니다.',
  'replication slot': 'replication slot: PostgreSQL에서 논리 복제를 받는 쪽이 어디까지 읽었는지 DB가 기억하게 하는 장치입니다. 받는 쪽이 읽어 가기 전의 WAL은 지우지 않고 붙잡아 둡니다. 예: Debezium 커넥터가 며칠 멈추면 그동안의 WAL이 쌓여 DB 디스크가 찹니다.',
  'SMT': 'SMT(single message transform): Kafka Connect 커넥터 설정에 적는 레코드 변환 단계입니다. 레코드 하나를 받아 필드 이름·key·topic을 바꾸거나 버리는 정도만 할 수 있고, 하나를 여럿으로 나누지는 못합니다. 예: RegexRouter로 topic 이름 board.public.board_posts를 cdc.board.board_posts로 바꿉니다.',
  'Strimzi': 'Strimzi(스트림지): Kafka를 쿠버네티스에서 돌리고 관리하는 CNCF Operator입니다. Kafka, KafkaNodePool, KafkaTopic, KafkaUser 같은 리소스를 적으면 브로커 파드, PVC, 인증서, topic, 계정을 맞춰 줍니다. 예: 설정을 바꾸면 ISR을 확인하며 브로커를 한 대씩 재시작합니다.',
  'JBOD': 'JBOD(just a bunch of disks): 디스크 여러 개를 RAID로 묶지 않고 따로 붙여 쓰는 방식입니다. Kafka는 각 디스크를 log 디렉터리로 쓰고 partition을 그 사이에 나눠 둡니다. 예: Strimzi에서 storage.type을 jbod로 두면 나중에 id 1 볼륨을 더 붙일 수 있습니다.',
  'Cruise Control': 'Cruise Control(크루즈 컨트롤): Kafka 클러스터의 부하를 보고 partition 복제본을 브로커 사이에 어떻게 옮길지 계획하고 실행하는 도구입니다. Strimzi에서는 KafkaRebalance 리소스로 계획을 받아 사람이 승인합니다. 예: 브로커를 3대에서 4대로 늘린 뒤 새 브로커로 복제본을 옮깁니다.',
  'under-replicated partition': 'under-replicated partition: ISR(leader를 따라잡은 복제본) 수가 전체 복제본 수보다 적은 partition입니다. 브로커 재시작 중에는 잠깐 생기는 것이 정상이고, 오래 남으면 뒤처진 브로커가 있다는 뜻입니다. 예: 복제본 3,4,5에 ISR이 4,5면 under-replicated입니다.',
  'offline partition': 'offline partition: leader가 없어 읽기도 쓰기도 안 되는 partition입니다. ISR에 든 복제본이 모두 내려가면 생깁니다. 예: 복제본이 있는 브로커 셋이 모두 멈추면 그 partition은 offline이 됩니다.',
  'poison pill': 'poison pill: 컨슈머가 처리할 수 없어 매번 같은 오류를 내는 메시지입니다. 커밋하지 못하고 다시 읽기를 반복하니 그 partition 전체가 멈춥니다. 예: 깨진 JSON 이벤트 하나 때문에 indexer가 CrashLoopBackOff에 빠집니다.',
};
