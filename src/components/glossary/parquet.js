// Apache Parquet 문서에서 쓰는 용어(기존 용어집에 없는 것만). 키는 용어의 표준 표기, 값은 설명 상자 문장.
export default {
  'Parquet': 'Parquet(파케이): 표 데이터를 열끼리 모아 압축해 저장하는 파일 형식입니다. 확장자는 보통 .parquet입니다.',
  '열 지향': '열 지향(columnar): 표를 저장할 때 한 행의 값들이 아니라 한 열의 값들을 이어서 적는 방식입니다. 필요한 열만 골라 읽기 쉽습니다.',
  '행 지향': '행 지향(row-oriented): 한 행의 값들을 이어서 적는 방식입니다. CSV와 일반적인 업무용 DB가 이렇게 저장합니다. 한 건을 통째로 읽고 쓰기 쉽습니다.',
  'row group': 'row group(로우 그룹): Parquet 파일 안에서 행을 일정 개수씩 끊은 묶음입니다. 읽는 프로그램은 필요 없는 묶음을 통째로 건너뜁니다.',
  'column chunk': 'column chunk(컬럼 청크): row group 하나 안에서 열 하나의 값을 모아 둔 구간입니다. 파일 안에 이어져 있어 이 부분만 떼어 읽을 수 있습니다.',
  'Parquet page': 'page(페이지): column chunk를 더 잘게 나눈 조각입니다. 인코딩과 압축을 이 단위로 합니다.',
  'Parquet footer': 'footer(푸터): Parquet 파일 끝에 적는 안내 정보입니다. 열 이름과 타입, 각 구간의 위치, 최솟값과 최댓값이 들어 있어 읽을 때 가장 먼저 봅니다.',
  '딕셔너리 인코딩': '딕셔너리 인코딩(dictionary encoding): 서로 다른 값을 목록으로 한 번만 적고, 본문에는 목록의 번호만 적는 방식입니다. 같은 값이 많이 나올수록 크기가 줄어듭니다.',
  'RLE': 'RLE(run-length encoding): 같은 값이 이어질 때 "이 값이 몇 번"으로 줄여 적는 방식입니다. 예: 0 0 0 0 0 → 0이 5번',
  'Snappy': 'Snappy(스내피): 압축률보다 속도를 앞세운 압축 방식입니다. Parquet을 쓰는 도구 여럿이 기본값으로 씁니다.',
  'Zstandard': 'Zstandard(zstd, 지스탠더드): 빠르면서도 많이 줄어드는 압축 방식입니다. Snappy보다 파일이 작아지는 경우가 많습니다.',
  'DuckDB': 'DuckDB(덕디비): 서버 없이 내 프로그램 안에서 도는 분석용 DB입니다. Parquet이나 CSV 파일에 바로 SQL을 쓸 수 있습니다.',
  'pyarrow': 'pyarrow(파이애로): Apache Arrow의 Python 라이브러리입니다. Parquet 파일을 읽고 쓰며 pandas도 안에서 이것을 씁니다.',
  '테이블 포맷': '테이블 포맷(table format): 여러 Parquet 파일을 표 하나로 묶어 어떤 파일이 현재 데이터인지 기록하는 규칙입니다. Apache Iceberg와 Delta Lake가 있습니다.',
  'Avro': 'Avro(에이브로): 데이터를 행 단위로 담는 이진 형식입니다. 구조 정의(스키마)를 함께 관리해 Kafka 메시지에 자주 씁니다.',
};
