// es-b 묶음 용어. 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  'explain API': 'explain API(익스플레인 API): 문서 하나의 검색 점수가 어떤 계산으로 나왔는지 나무 모양으로 펼쳐 보여 주는 Elasticsearch 기능입니다. 검색 요청에 "explain": true를 붙이거나 _explain 엔드포인트를 부릅니다. 예: 점수 16.62 = 연차 6.05 + 이월 10.57.',
  'boost': 'boost(부스트): 특정 필드나 질의의 점수에 곱하는 가중치입니다. multi_match에서는 필드 이름 뒤에 ^숫자로 적습니다. 예: title^2는 제목 필드 점수를 2배로 셈.',
  'best_fields': 'best_fields(베스트 필즈): multi_match의 기본 방식으로, 여러 필드 중 점수가 가장 높은 필드 하나의 점수를 씁니다. tie_breaker를 주면 나머지 필드 점수에 그 비율을 곱해 더합니다. 예: 제목 6.0, 본문 16.5, tie_breaker 0.3이면 18.3.',
  'cross_fields': 'cross_fields(크로스 필즈): multi_match에서 분석기가 같은 필드들을 큰 필드 하나처럼 보고 단어마다 점수를 내는 방식입니다. 질문 단어가 여러 필드에 흩어져 있을 때 맞습니다. 예: 연차는 제목에, 이월은 본문에 있음.',
  'function_score': 'function_score(펑션 스코어): 질의 점수에 함수 값을 곱하거나 더해 순위를 조정하는 Elasticsearch 질의입니다. 날짜 감쇠, 필드 값, 고정 가중치 같은 함수를 여러 개 섞을 수 있습니다. score_mode와 boost_mode의 기본값은 둘 다 multiply입니다.',
  'decay 함수': 'decay 함수(디케이 함수): 기준점(origin)에서 멀어질수록 1에서 0 쪽으로 줄어드는 함수입니다. gauss, exp, linear가 있고 offset 안에서는 1, offset + scale 거리에서 decay 값(기본 0.5)이 됩니다. 예: 오늘 기준 30일 안 1, 210일 0.5.',
  'rescore': 'rescore(리스코어): 싼 질의로 shard마다 상위 window_size개를 뽑은 뒤 그 안에서만 비싼 질의 점수를 더해 다시 정렬하는 기능입니다. 구문 일치처럼 정확하지만 느린 질의를 일부에만 씁니다. 예: window_size 50, shard 3개면 150개만 다시 매김.',
  'bulk API': 'bulk API(벌크 API): 색인·수정·삭제 여러 건을 NDJSON 한 요청에 묶어 보내는 Elasticsearch API입니다. 항목마다 따로 처리되어 일부가 실패해도 HTTP 200이 오고, 응답의 errors와 items의 항목별 status로 실패를 알려 줍니다.',
  '낙관적 동시성 제어': '낙관적 동시성 제어(optimistic concurrency control): 잠금을 걸지 않고 쓰되, 읽은 뒤 다른 쓰기가 있었으면 실패시키는 방식입니다. Elasticsearch는 읽을 때 받은 _seq_no와 _primary_term을 쓸 때 넘겨 확인하고, 바뀌었으면 409로 거절합니다.',
  'ingest pipeline': 'ingest pipeline(인제스트 파이프라인): 문서가 색인되기 직전에 Elasticsearch 안에서 필드를 고치는 처리기(processor) 목록입니다. 시각 붙이기, 값 정리, 필드 삭제 등을 합니다. 인덱스 설정 index.default_pipeline으로 모든 색인 요청에 걸 수 있습니다.',
  'shard allocation': 'shard allocation(샤드 배정): 어느 shard 복사본을 어느 노드에 둘지 정하는 클러스터의 판단입니다. 같은 shard의 primary와 replica를 한 노드에 두지 않고, 디스크와 zone 규칙을 지킵니다. 배정이 안 되는 이유는 _cluster/allocation/explain으로 봅니다.',
  'disk watermark': 'disk watermark(디스크 워터마크): 노드 디스크 사용률에 따라 shard 배정과 쓰기를 막는 세 단계 경보선입니다. 기본 low 85%(새 replica 금지), high 90%(shard 이동), flood_stage 95%(쓰기 금지)입니다. 큰 디스크에는 200·150·100GB 여유 상한이 붙습니다.',
};
