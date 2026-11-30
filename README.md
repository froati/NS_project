# 길찾기 도움 서비스

> 네트워크서비스 기말 프로젝트 (개인)
> 내가 발견한 문제를, 다른 사람이 사용할 수 있는 서비스로

## 소개
<!-- PRD가 끝나면 한두 문장으로 채운다: 누구의 어떤 문제를 어떻게 해결하는가 -->
누구의 어떤 길찾기 문제를 해결할지 기획 중입니다.

- **배포 URL**: (미정)
- **평가용 계정**: (로그인 기능이 생기면 적습니다)

## 진행 상황
| 단계 | 문서 | 상태 |
|---|---|---|
| 기획 | [docs/01_PRD.md](docs/01_PRD.md) | v1 완료 (실제 사람 확인은 12/3 실험 때) |
| 화면 설계 | [docs/기획/화면.md](docs/기획/화면.md) | 작성 전 |
| 개발 스펙 | [docs/02_spec.md](docs/02_spec.md) | 확정 (F-01~F-04) |
| 구현·배포 | `apps/` | 로컬 구현 완료 (임시 데이터), 배포 전 |
| 스터디 | [docs/03_study.md](docs/03_study.md) | 작성함 (S-01~S-04) |
| 회고 | [docs/04_retro.md](docs/04_retro.md) | 초안 (현장 확인·실험·배포 후 추가) |

## 서비스 구성
| 구성 | 기술 | 맡는 일 |
|---|---|---|
| 프런트엔드 | React + Vite | 사용자가 보고 조작하는 화면 |
| 서버 | Express + pg | 요청을 받아 필요한 처리를 수행 |
| DB | PostgreSQL (로컬 Docker / 배포 Neon) | 서비스에 필요한 데이터를 저장·조회 |
| 배포 | Vercel (화면) · Render (서버) · Neon (DB) | 외부 접속 주소 제공 |

## 제출 문서
1. 기획 문서: [docs/01_PRD.md](docs/01_PRD.md)
2. 개발 스펙 문서: [docs/02_spec.md](docs/02_spec.md)
3. 스터디 문서: [docs/03_study.md](docs/03_study.md)
4. 회고 문서: [docs/04_retro.md](docs/04_retro.md)
5. 배포 URL: 위 "소개" 참고

## 폴더 구조
```
├─ CLAUDE.md              AI 작업 규칙
├─ 프로젝트 내용.md        과제 안내 원문
├─ docs/
│  ├─ 01_PRD.md ~ 04_retro.md   제출 문서
│  ├─ 기획/               근거, 기록, 화면 설계, 교수자 예시
│  └─ logs/               결정, 문제 해결, 검증 기록
└─ .claude/skills/        PRD 점검·화면 설계 스킬 (/prd, /screen, /check)
```

## 작업 방식
- **스펙 주도 개발**: 기능마다 동작과 완료 조건을 `02_spec.md`에 먼저 정하고, 구현과 커밋을 기능 ID(`F-01` 등)와 연결합니다.
- **검증 기록**: 완료 조건 확인 결과는 로컬과 배포 환경으로 나눠 `docs/logs/verification.md`에 남깁니다.
- **AI 활용**: Claude Code를 사용하며, 작업 규칙은 [CLAUDE.md](CLAUDE.md)에 정리했습니다. 기획 판단은 직접 하고, AI가 만든 코드는 설명을 듣고 검증한 뒤 반영합니다.

## 로컬 실행
Node 22.12 이상, Docker Desktop이 필요합니다. 모든 명령은 저장소 루트에서 실행합니다.

```sh
npm install --prefix apps/server
npm install --prefix apps/web
docker compose up -d --wait                       # DB(5432) + Adminer(8080)
cp apps/server/.env.example apps/server/.env      # 처음 한 번
npm run migrate                                   # 표 만들기
npm run seed:sample                               # 개발용 임시 데이터 (선택)
npm run server                                    # API 서버 :3000
npm run web                                       # 화면 :5173 (다른 터미널)
```

- 찾기 화면: http://localhost:5173
- 관리자 화면: http://localhost:5173/#admin (비밀번호는 `apps/server/.env`의 `ADMIN_PASSWORD`)
- 점검: `npm test`, `ADMIN_PASSWORD=local-admin npm run check:api`
