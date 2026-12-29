-- 방문 하나의 세부 정보. 모두 하루 첫 방문 기준이고, 이 열이 생기기 전 기록은 NULL이다.
ALTER TABLE visits ADD COLUMN at TEXT;      -- 한국 시각 HH:MM
ALTER TABLE visits ADD COLUMN ref TEXT;     -- 거쳐 온 사이트의 도메인만
ALTER TABLE visits ADD COLUMN country TEXT; -- 두 글자 나라 코드
ALTER TABLE visits ADD COLUMN browser TEXT; -- 예: Chrome, Windows
