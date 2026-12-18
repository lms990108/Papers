// kafka-b 묶음 용어. 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  'at-most-once': 'at-most-once(많아야 한 번): 메시지를 두 번 처리하지는 않지만 잃을 수는 있는 전달 보장입니다. 처리하기 전에 offset을 커밋하면 이렇게 됩니다. 예: 1100을 커밋하고 60개째에서 죽으면 나머지 40개는 다시 읽지 않습니다.',
  'at-least-once': 'at-least-once(적어도 한 번): 메시지를 잃지는 않지만 두 번 처리할 수는 있는 전달 보장입니다. 처리한 뒤에 offset을 커밋하면 이렇게 됩니다. 처리 쪽을 멱등하게 만들어 중복을 견디는 것이 보통입니다.',
  'exactly-once': 'exactly-once(정확히 한 번): 메시지를 잃지도, 두 번 반영하지도 않는 전달 보장입니다. Kafka에서는 트랜잭션으로 결과 topic 쓰기와 offset 커밋을 한 번에 반영할 때 성립하고, ES 같은 외부 저장소까지는 포함하지 않습니다.',
  'Kafka 트랜잭션': 'Kafka 트랜잭션: 여러 partition에 쓴 메시지와 consumer group의 offset 커밋을 한꺼번에 반영하거나 한꺼번에 취소하는 기능입니다. 프로듀서에 transactional.id를 주고, 읽는 쪽은 isolation.level=read_committed로 커밋된 것만 받습니다.',
  'outbox 패턴': 'outbox 패턴(transactional outbox): 보낼 이벤트를 메시지 브로커에 바로 쓰지 않고, 업무 데이터와 같은 DB 트랜잭션으로 outbox 표에 넣은 뒤 별도 중계가 Kafka로 옮기는 방식입니다. DB에는 기록됐는데 이벤트는 안 나가는 일을 막습니다.',
  'replication factor': 'replication factor(복제 수): partition 하나를 몇 개의 브로커에 복사해 둘지 정하는 값입니다. 3이면 리더 하나와 팔로워 둘이 같은 로그를 가집니다. 디스크는 그만큼 곱절로 듭니다.',
  'KRaft': 'KRaft: Kafka 컨트롤러들이 Raft 합의로 클러스터 메타데이터(topic, partition 리더, ISR 등)를 직접 복제하는 방식입니다. Kafka 4.0부터 ZooKeeper 모드가 없어져 KRaft로만 동작합니다. 컨트롤러 3대면 1대 장애를 견딥니다.',
  'high watermark': 'high watermark: partition에서 ISR의 모든 복제본이 가진 마지막 위치입니다. 컨슈머는 이 위치 앞까지만 읽을 수 있어서, 리더에만 있는 메시지는 리더가 바뀌어도 읽힌 적이 없게 됩니다.',
  'unclean leader election': 'unclean leader election: ISR이 모두 죽었을 때 ISR 밖의 뒤처진 복제본을 리더로 세우는 일입니다. 바로 다시 쓸 수 있지만 그 복제본에 없던 메시지를 잃습니다. 기본값은 꺼짐(unclean.leader.election.enable=false)입니다.',
  'rack awareness': 'rack awareness: 브로커마다 broker.rack으로 위치(랙이나 가용 영역)를 적어 두면 partition의 복제본을 서로 다른 위치에 나눠 놓는 기능입니다. 예: replication factor 3을 zone-a, b, c에 하나씩 두면 영역 하나가 멈춰도 쓰기가 계속됩니다.',
  'log compaction': 'log compaction: key마다 마지막 메시지만 남기고 앞의 메시지를 지우는 topic 정리 방식입니다(cleanup.policy=compact). offset 번호는 바뀌지 않습니다. 문서별 최신본처럼 "지금 상태"를 담는 topic에 씁니다.',
  'tombstone (Kafka)': 'tombstone(Kafka): compact topic에서 key는 있고 값이 null인 메시지로, "이 key를 지웠다"는 표시입니다. delete.retention.ms(기본 1일) 동안 남았다가 정리됩니다. 그보다 오래 멈춘 컨슈머는 삭제를 놓칩니다.',
  'Schema Registry': 'Schema Registry: 메시지 스키마(Avro, Protobuf, JSON Schema)를 버전별로 보관하고, 새 버전이 옛 버전과 호환되는지 등록할 때 검사하는 별도 서버입니다. 메시지에는 스키마 대신 짧은 schema ID만 붙습니다.',
  '호환성 모드': '호환성 모드(compatibility): Schema Registry가 새 스키마 버전을 받아들일지 판단하는 기준입니다. 기본값 BACKWARD는 새 스키마로 이전 데이터를 읽을 수 있어야 해서 기본값 있는 필드 추가와 필드 삭제는 되고, 이름 바꾸기는 거절됩니다.',
  'claim check': 'claim check: 큰 본문은 저장소에 두고 메시지에는 그 주소(경로, 버전, 해시)만 싣는 패턴입니다. 수하물을 맡기고 번호표만 들고 다니는 것과 같습니다. Kafka 메시지 크기 기본 상한(약 1MB)을 피하고 디스크도 아낍니다.',
};
