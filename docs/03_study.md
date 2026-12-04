# 스터디 문서

> 항목마다 **몰랐던 것 → 공부한 자료와 방법 → 서비스에 적용한 과정과 결과** 순서로 정리한다.
> 공부 방법은 공통으로 **구현하면서 AI에게 설명을 듣고 코드를 직접 읽는 방식**이었다. 참고 자료 중 직접 읽은 것은 S-01의 Render 문서(Persistent Disks)이고, 나머지는 아직 읽지 않았다.

## S-01: 무료 서버는 재시작하면 올린 파일이 사라진다

- **몰랐던 것**: 서버에 사진 파일을 저장하면 계속 남아 있을 거라고 생각했다. Render 무료 서버는 다시 배포하거나 재시작하면 서버 디스크에 저장한 파일이 지워진다는 것을 몰랐다.
- **공부한 자료 / 방법**:
  - 구현하면서 AI(Claude Code)에게 "사진을 서버 폴더에 저장하면 안 되는 이유"를 설명 듣고, 사진 저장 코드를 직접 읽었다 ([index.js](../apps/server/index.js) 사진 API, [001_init.sql](../apps/server/migrations/001_init.sql))
  - Render 문서(Persistent Disks)를 직접 읽고, Render 서버에는 사진을 파일로 저장해 둘 수 없다는 것을 알았다
  - 서버를 끄고 다시 켠 뒤 사진이 남아 있는지 직접 확인하는 것으로 이해한 내용을 검증했다
- **서비스 적용** (F-03):
  - 사진을 서버 폴더가 아니라 **DB(PostgreSQL)의 `bytea` 열**에 저장했다 ([001_init.sql](../apps/server/migrations/001_init.sql) `platforms.photo`)
  - 사진이 DB를 너무 차지하지 않도록 한 장 **1MB 제한**을 서버([rules.js](../apps/server/rules.js))와 DB(`CHECK`) 두 곳에 걸었다
  - 사진 주소에 수정 시각을 붙여(`?v=수정시각`) 사진을 바꾸면 주소도 바뀌게 했다. 그래서 브라우저가 사진을 저장해 둬도 옛 사진이 보이지 않는다
  - 결정 이유는 [decisions.md](logs/decisions.md) "기술 스택 결정"에 남겼다
- **결과**:
  - 로컬에서 서버를 끄고 다시 켠 뒤에도 사진과 정보가 그대로 조회됐다 ([verification.md](logs/verification.md) F-03)
  - 배포 서버(Render)에서도 재배포 뒤에 사진이 그대로 남아 있는 것을 본인이 확인했다
- **참고 자료**: [Render 문서 — Persistent Disks](https://render.com/docs/disks) (읽음), [PostgreSQL 문서 — Binary Data Types](https://www.postgresql.org/docs/current/datatype-binary.html)

## S-02: 파일 형식은 파일의 첫 바이트로 확인한다

- **몰랐던 것**: 사진 형식은 파일 확장자(.jpg)나 브라우저가 알려 주는 형식으로 판단하면 된다고 생각했다. 이 정보는 얼마든지 바꿔서 보낼 수 있어서 믿으면 안 되고, 실제 형식은 파일 맨 앞 몇 바이트(매직 넘버)로 확인한다는 것을 몰랐다.
- **공부한 자료 / 방법**:
  - 구현하면서 AI(Claude Code)에게 확장자를 믿으면 안 되는 이유와 매직 넘버를 설명 듣고, 판별 코드를 직접 읽었다 ([rules.js](../apps/server/rules.js) `detectImageType()`)
  - 테스트 코드에서 정상 사진·글자 파일·1MB 경계 사례를 보고, 테스트를 실행해 결과를 확인했다 ([rules.test.js](../apps/server/tests/rules.test.js))
- **서비스 적용** (F-03):
  - [rules.js](../apps/server/rules.js) `detectImageType()`: 첫 바이트가 `FF D8 FF`이면 JPEG, `89 50 4E 47 0D 0A 1A 0A`이면 PNG로 본다. 둘 다 아니면 415로 거절한다
  - 화면이 보낸 형식이 아니라, 이 함수가 판단한 형식을 DB(`photo_type`)에 저장한다
- **결과**:
  - 규칙 테스트: 글자 파일을 사진이라고 보내면 415, 정확히 1MB인 jpg는 통과, 1MB를 넘으면 413 ([rules.test.js](../apps/server/tests/rules.test.js))
  - 실제 API 점검에서도 "jpg/png가 아닌 사진 → 415" 통과 ([verification.md](logs/verification.md))
- **참고 자료**: [Wikipedia — List of file signatures](https://en.wikipedia.org/wiki/List_of_file_signatures)

## S-03: CORS와 사전 요청(OPTIONS)

- **몰랐던 것**: 수업 deploy-lab에서는 GET·POST와 `Content-Type`만 썼다. 관리자 비밀번호를 **직접 만든 헤더**(`X-Admin-Password`)로 보내거나 PUT·DELETE를 쓰면, 브라우저가 본 요청 전에 **OPTIONS 사전 요청**을 먼저 보내고, 서버가 그 헤더와 메서드를 허락해야만 본 요청이 간다는 것을 몰랐다.
- **공부한 자료 / 방법**:
  - 구현하면서 AI(Claude Code)에게 사전 요청(OPTIONS)이 왜 생기는지 설명 듣고, 수업 deploy-lab의 CORS 코드와 이번 코드를 비교해 읽었다 (허락하는 메서드와 헤더가 늘어난 부분, [index.js](../apps/server/index.js) CORS 부분)
- **서비스 적용** (F-03):
  - [index.js](../apps/server/index.js) CORS 부분: 허락한 화면 주소(`ALLOWED_ORIGIN`)에서 온 요청에만 `Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS`, `Access-Control-Allow-Headers: Content-Type, X-Admin-Password`를 보낸다
  - OPTIONS 요청에는 본 처리 없이 204로 바로 답한다
- **결과**:
  - 사전 요청 응답에 `Access-Control-Allow-Headers: Content-Type, X-Admin-Password`가 오는 것을 확인했다
  - 화면(5173번 포트)에서 서버(3000번 포트)로 관리자 등록·삭제가 동작했다 (화면 점검)
  - 배포 후 Render의 `ALLOWED_ORIGIN`에 Vercel 주소를 넣고 다시 배포했다. 배포 환경에서 Vercel 주소는 허용되고 다른 주소는 막히는 것을 확인했다 ([04_retro.md](04_retro.md) 3절)
- **참고 자료**: [MDN — 교차 출처 리소스 공유 (CORS)](https://developer.mozilla.org/ko/docs/Web/HTTP/CORS)

## S-04: Playwright로 화면 자동 점검

- **몰랐던 것**: 화면 확인은 사람이 브라우저를 열어서 직접 눌러 보는 방법밖에 없다고 생각했다. 코드로 브라우저를 띄워 입력·클릭하고, 휴대폰 폭으로 바꾸거나 사진 요청을 일부러 막거나 서버 오류를 꾸며서 확인할 수 있다는 것을 몰랐다.
- **공부한 자료 / 방법**:
  - 구현하면서 AI(Claude Code)가 만든 점검 스크립트를 실행해 결과와 스크린샷을 보고, 스크립트 코드를 읽으며 각 점검이 무엇을 하는지 설명 들었다 ([ui-check.mjs](../apps/web/scripts/ui-check.mjs))
  - Playwright는 수업 phaser-lab에 이미 설치되어 있던 것을 썼다
- **서비스 적용** (F-01~F-03):
  - [ui-check.mjs](../apps/web/scripts/ui-check.mjs): 360px와 1280px 화면에서 찾기·결과·관리자 흐름을 조작한다
  - 일부러 만든 상황: 사진 요청 막기(`route.abort`) → "사진을 불러오지 못했어요"가 보이는지, 찾기 요청을 503으로 바꾸기(`route.fulfill`) → 서버 오류 문구가 보이는지
  - 화면 폭 확인: 가로 스크롤이 생기지 않는지, 사진이 화면 폭 안에 있는지 계산
- **결과**:
  - 점검 19개 통과, 스크린샷 7장 ([logs/screenshots/](logs/screenshots/))
  - 사람이 보기 전에 **문제 두 개를 찾아 고쳤다**: 관리자 화면 카드에 제목이 없음, "가는 방향" 안내 글자가 360px에서 잘림 ([verification.md](logs/verification.md))
  - 처음 실행 때는 "확인" 버튼을 찾는 코드가 상태 줄의 "다시 확인" 버튼까지 잡아서 멈췄다. 정확히 일치하는 이름으로 찾도록 고쳐서 해결했다
- **참고 자료**: [Playwright 문서 — Getting started](https://playwright.dev/docs/intro), [Playwright 문서 — Network (route)](https://playwright.dev/docs/network)

## S-05: 비밀값은 코드가 아니라 환경변수로 넣는다

- **몰랐던 것**: DB 접속 주소나 관리자 비밀번호 같은 값도 코드 안에 적어 두면 된다고 생각했다. 공개 저장소에 올리면 누구나 볼 수 있으니, 코드에는 이름만 두고 실제 값은 실행하는 곳(로컬 `.env`, Render 환경변수)에 따로 넣어야 한다는 것을 몰랐다.
- **공부한 자료 / 방법**:
  - 구현하면서 AI(Claude Code)에게 비밀값을 코드에 넣으면 안 되는 이유와 `.env` / `.env.example`의 차이를 설명 듣고, 서버가 값을 읽는 코드를 직접 읽었다 ([index.js](../apps/server/index.js) `process.env.ADMIN_PASSWORD`, [db.js](../apps/server/db.js) `process.env.DATABASE_URL`)
- **서비스 적용** (F-03, F-04):
  - 서버는 `DATABASE_URL`, `ADMIN_PASSWORD`, `ALLOWED_ORIGIN`을 환경변수에서만 읽는다
  - 로컬은 `apps/server/.env`, Neon 접속 문자열은 `apps/server/.env.cloud.local`에 두고 둘 다 `.gitignore`로 막았다. 저장소에는 키 이름과 로컬용 값만 있는 [.env.example](../apps/server/.env.example)만 올렸다
  - 배포에서는 Render 대시보드의 Environment에 같은 이름으로 실제 값을 넣었다
  - 관리자 비밀번호는 화면 코드나 `VITE_` 변수에 넣지 않았다. 화면 코드는 브라우저에 그대로 내려가서 누구나 볼 수 있기 때문이다
- **결과**:
  - `git ls-files`로 확인한 결과, 추적되는 설정 파일은 `.env.example`과 `apps/web/.env.development`(`VITE_API_URL`만)뿐이고 Neon 접속 문자열은 없었다 ([verification.md](logs/verification.md) F-04)
  - Render 배포 로그에 `관리자 비밀번호: 설정됨`이 찍혀, 값이 코드 없이 환경변수로 들어간 것을 확인했다

## S-06: 서버를 켜기 전에 마이그레이션으로 DB 표를 맞춘다

- **몰랐던 것**: DB 표는 한 번 만들면 끝이고, 바꾸려면 DB에 직접 들어가 고쳐야 한다고 생각했다. 표를 만들고 바꾸는 SQL을 번호 붙은 파일(마이그레이션)로 남겨 두고, 서버가 켜질 때 아직 적용하지 않은 파일만 차례로 실행하게 할 수 있다는 것을 몰랐다.
- **공부한 자료 / 방법**:
  - 구현하면서 AI(Claude Code)에게 마이그레이션이 무엇이고 왜 파일로 남기는지 설명 듣고, 실행 코드를 직접 읽었다 ([migrate.js](../apps/server/migrate.js), [package.json](../apps/server/package.json) `start:cloud`)
- **서비스 적용** (F-04, 장소 변경):
  - Render Start Command를 `npm run start:cloud`(`node migrate.js && node index.js`)로 정했다. 배포할 때마다 마이그레이션을 먼저 돌리고, 성공해야 서버가 켜진다
  - [migrate.js](../apps/server/migrate.js)는 적용한 파일 이름을 `schema_migrations` 표에 남겨, 이미 적용한 파일은 건너뛰고 새 파일만 실행한다. 이미 적용한 파일의 내용을 고치면 멈춘다
  - 장소를 서울역에서 서현역으로 바꿀 때, DB를 직접 고치지 않고 새 파일 [002_seohyeon_stop.sql](../apps/server/migrations/002_seohyeon_stop.sql)을 만들었다
- **결과**:
  - 첫 배포 때 Render 로그에 `적용: 001_init.sql`이 찍히고 Neon에 표가 만들어졌다 ([verification.md](logs/verification.md))
  - 장소 변경 배포(커밋 `6421b46`) 때 Render 로그에서 `002_seohyeon_stop.sql`이 적용되어, 서울역 정류장이 지워지고 `서현역 (서울 방면)`이 생긴 것을 확인했다
  - Docker가 꺼져 있어 002는 로컬에서 먼저 돌려 보지 못했다 ([04_retro.md](04_retro.md) 3절)

## S-07: 배포된 서버가 어떤 코드인지 `/health`로 확인한다

- **몰랐던 것**: GitHub에 푸시하면 배포된 서버도 당연히 최신 코드라고 생각했다. 배포된 서버에 실제로 어떤 커밋이 올라가 있는지 따로 확인할 수 있고, 확인해야 한다는 것을 몰랐다.
- **공부한 자료 / 방법**:
  - 장소 변경 뒤에도 배포 화면이 예전 상태로 보여서, AI(Claude Code)와 원인을 찾으며 `/health` 코드와 Render가 넣어 주는 환경변수 `RENDER_GIT_COMMIT`에 대해 설명 들었다 ([index.js](../apps/server/index.js) `/health`)
- **서비스 적용** (F-04):
  - `/health`가 `commit`(Render가 배포한 커밋), `startedAt`(서버가 켜진 시각), `adminConfigured`(관리자 비밀번호 설정 여부)를 돌려준다
  - 배포를 확인할 때 이 `commit` 값을 로컬의 `git log`, `git fetch` 결과와 비교한다
- **결과**:
  - `commit` 값이 내 최신 커밋과 달라서, 정류장을 바꾸는 커밋이 GitHub에 올라가지 않았다는 것을 찾았다. 다시 푸시한 뒤 `commit` 값이 바뀌고 002 마이그레이션이 적용된 것을 확인했다 ([04_retro.md](04_retro.md) 3절)
  - 제출 전(2026-12-04)에도 배포 서버 `/health`가 `ok: true`, `adminConfigured: true`로 응답했다
