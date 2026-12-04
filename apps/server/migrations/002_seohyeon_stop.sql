-- 다루는 정류장을 서울역에서 서현역으로 바꾼다 (02_spec.md, logs/decisions.md 2026-12-04)
-- 서울역에 연결된 승차 위치(임시 데이터)와 버스 연결은 ON DELETE CASCADE로 함께 지워진다
DELETE FROM stops WHERE name = '서울역버스환승센터';

-- 서울 방면 정류장 한 곳 (광역버스 번호별 줄 표시가 있는 곳). 정식 이름은 현장 표지판 확인 후 맞춘다
-- 별칭은 공백을 뺀 형태로 저장한다
INSERT INTO stops (name, aliases)
VALUES ('서현역 (서울 방면)', ARRAY['서현역', '서현', '서현역서울방면', '서현역(서울방면)']);
