-- 브라우저 한 대가 한 행. seq의 최댓값이 누적 방문자다(행을 지우지 않는다).
CREATE TABLE visitors (
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  first_day TEXT NOT NULL
);

-- 날짜별로 방문한 브라우저
CREATE TABLE visits (
  day TEXT NOT NULL,
  id TEXT NOT NULL,
  PRIMARY KEY (day, id)
) WITHOUT ROWID;

-- 같은 곳에서 하루에 새로 센 횟수. 주소는 해시로만 두고 이틀 뒤 지운다.
CREATE TABLE sources (
  day TEXT NOT NULL,
  source TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, source)
) WITHOUT ROWID;
