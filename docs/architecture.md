# 구조·데이터 흐름

## 지금: 시연판 (prototype-v2)

```
브라우저 하나
 ├─ 화면 (React 18 + TypeScript, CSS Modules)  prototype-v2/src/features/, components/
 ├─ 상태·화면 이동  prototype-v2/src/state/ (AppStore, routes.ts의 canOpen)
 ├─ 업무 규칙  prototype-v2/src/domain/  ← 순수 함수, 테스트 대상
 └─ 저장  localStorage 'crew-prototype-v2/data' (형식 v9, storage/storage.ts)
```

- **명령 흐름:** 화면 → `AppStore` → `domain/commands.ts` 등의 함수 `(data, actorId, input, now)` → `CommandResult`(성공하면 새 data, 실패하면 오류 문구) → 저장 → 화면 갱신
- **로그인:** 가상 계정을 고르는 방식이에요. 메모리에만 있어서 새로고침하면 풀려요.
- **파일:** 이름·크기·형식만 기록해요. 실제 파일은 없어요.
- **알림:** 앱 안에서 계산만 하고, 실제로 보내지 않아요.
- **외부 연결:** 유튜브 썸네일 이미지(`i.ytimg.com`)만 있어요.
- **도구:**
  - 빌드: Vite 6
  - 단위 테스트: Vitest (`prototype-v2/src/domain/*.test.ts`)
  - 화면 시나리오: Playwright 스크립트 (`prototype-v2/e2e/smoke.mjs`)

## 목표: 실서비스 (계획, 아직 만들지 않음)

```
사용자 브라우저
   │  화면 파일
   ▼
Cloudflare Pages ── 정적 사이트(React 빌드 결과)
   │  로그인·데이터·파일 요청
   ▼
Supabase
 ├─ Auth       초대 + 이메일 로그인
 ├─ Postgres   업무 데이터 + RLS(행마다 누가 읽고 쓸 수 있는지 DB가 검사)
 ├─ Storage    제출 파일·자료 (비공개, 짧게 유효한 주소)
 └─ 매일 백업 (Pro)
   │  메일 발송
   ▼
Resend ── 초대·알림 이메일
```

### 환경
| 환경 | 코드 | 데이터 | 주소(예) |
|---|---|---|---|
| 로컬 | 작업 브랜치 | 시연 데이터 또는 검증용 Supabase | localhost |
| 검증 | `staging` 브랜치 | 검증용 Supabase(무료 조직) | Cloudflare 무료 주소 `<프로젝트>.pages.dev` (회사 주소 불필요) |
| 실운영 | `main` 브랜치 | 실운영 Supabase(Pro) | `crew.<도메인>` |

### 배포 흐름
코드 작성 → 검사·테스트(GitHub Actions) → 빌드 → 검증 환경 배포(`staging`) → 사용자 확인 → 사용자 승인 → 실운영 배포(`main`)

### 시연판에서 가져갈 것과 바꿀 것
- **그대로 씀:** `domain/`의 업무 규칙과 테스트, 화면 컴포넌트
- **고침:** 명령 실행 부분. 저장소 함수를 서버 호출로 바꿔요.
- **교체:**
  - localStorage → Supabase
  - 가상 로그인 → Supabase Auth
  - 파일 기록 → Storage
- **새로 만듦:**
  - DB 표와 RLS
  - 서버에서 검사하는 명령(마감·잠김·대상자 검사)
  - 이메일 발송
  - CI
  - 백업 복구 절차
