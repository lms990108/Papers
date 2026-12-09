// 2단계(본문 감싸기) 중 ragB 묶음이 새로 더한 용어. 나중에 분야 파일로 합친다.
export default {
  'WAL': 'WAL(더블유에이엘): write-ahead log의 약자로, 데이터를 바꾸기 전에 그 내용을 로그에 먼저 적어 두는 방식입니다. 서버가 중간에 죽어도 로그를 다시 읽어 마지막 쓰기까지 되살립니다.',
  'bi-encoder': 'bi-encoder(바이 인코더): 질문과 청크를 각각 따로 벡터로 만들어 두 벡터가 가까운지로 비교하는 모델입니다. 청크 벡터를 미리 계산해 둘 수 있어 빠르지만, 둘을 함께 읽는 cross-encoder만큼 정확하지는 않습니다.',
  'Lucene': 'Lucene(루씬): Elasticsearch와 OpenSearch의 바탕이 되는 검색 라이브러리입니다. shard 하나가 독립된 Lucene 인덱스이고, 그 안에 한 번 쓰면 바꾸지 않는 segment 파일이 쌓입니다.',
};
