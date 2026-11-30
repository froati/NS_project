-- 02_spec.md "데이터 모델"
-- 정류장
CREATE TABLE stops (
  id      SERIAL PRIMARY KEY,
  name    TEXT NOT NULL UNIQUE,
  -- 찾기에 쓰는 다른 이름들. 공백을 뺀 형태로 저장한다 (예: {서울역, 서울역환승센터})
  aliases TEXT[] NOT NULL DEFAULT '{}'
);

-- 승차 위치 (승차대)
CREATE TABLE platforms (
  id         SERIAL PRIMARY KEY,
  stop_id    INT NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  label      TEXT NOT NULL,
  guide      TEXT NOT NULL,
  photo      BYTEA,
  photo_type TEXT CHECK (photo_type IN ('image/jpeg', 'image/png')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- 사진 크기 제한 1MB (서버에서도 검사하지만 DB에서 한 번 더 막는다)
  CHECK (photo IS NULL OR octet_length(photo) <= 1048576)
);

-- 버스 번호 → 승차 위치
CREATE TABLE routes (
  id          SERIAL PRIMARY KEY,
  platform_id INT NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
  bus_number  TEXT NOT NULL,
  direction   TEXT NOT NULL DEFAULT '',
  UNIQUE (platform_id, bus_number)
);
CREATE INDEX routes_bus_number_idx ON routes (bus_number);

-- 이번 학기 범위: 서울역 환승 정류장 한 곳 (PRD 3절)
INSERT INTO stops (name, aliases)
VALUES ('서울역버스환승센터', ARRAY['서울역', '서울역환승센터', '서울역버스환승센터']);
