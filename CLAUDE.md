# CLAUDE.md — CREW 크리에이터 크루 플랫폼

이 파일은 매 세션 공통 지침이다. 짧게 유지한다. 강제 장치가 아니므로 중요한 제한은 권한 설정·자동 검사로도 막는다.

## 먼저 읽을 것
1. `docs/current-task.md` — 지금 하는 일, 완료·미완료, 다음 단계
2. 작업과 관련된 문서만: `docs/product-rules.md`(업무 규칙) · `docs/permissions.md`(역할별 권한) · `docs/architecture.md`(구조) · `docs/decisions.md`(결정과 이유)
3. 화면 결정: `docs/v2/DESIGN_DECISIONS_v2.md`, 디자인: `docs/v2/05_DESIGN_SYSTEM_v07.md`

문서끼리 충돌하면 `docs/decisions.md`의 최신 결정이 우선이고, 충돌을 사용자에게 알린다. `docs/v06/`, `docs/CREW_BUILD_BRIEF_v04.md` 등은 이력 보관용이다.

## 일하는 방식
- 사용자에게는 한국어로, 기술 용어는 처음 나올 때 쉽게 설명한다. 사용자는 개발 초보자다.
- **견본 먼저, 승인 뒤 구현.** 화면·규칙이 바뀌는 일은 견본(HTML 등)을 보여 주고 승인받은 뒤 코드에 넣는다.
- 변경은 작게 하나씩. 요청 밖 변경·규칙 삭제를 하지 않는다. 끝나면 diff를 다시 본다.
- 완료라고 말하기 전에 실행한 검사와 결과, 확인하지 못한 부분을 함께 보고한다. 실행하지 않은 검사를 통과했다고 쓰지 않는다.
- 작업이 끝나거나 대화가 길어지면 `docs/current-task.md`를 갱신한다.

## 범위
- 개발 대상은 `prototype-v2/`(버전 2)다. 버전 1(`src/`, `e2e/`, `scripts/`)은 비교용이라 고치지 않는다.

## 명령 (저장소 루트에서)
| 목적 | 명령 |
|---|---|
| 설치 | `npm install` |
| 개발 실행 | `npm run dev:v2` → http://localhost:5174 |
| 타입 검사 | `npm run typecheck:v2` |
| 단위 테스트 | `npm run test:v2` |
| 빌드 | `npm run build:v2` (타입 검사 포함) |
| 화면 시나리오 검사 | `npm run build:v2 && npm run preview:v2`(4174)를 띄운 뒤 다른 터미널에서 `npm run e2e:v2` |
| 공유용 단일 HTML | `npm run build:artifact:v2` → `prototype-v2/dist-artifact/crew-prototype-v2.html` |

완료 기준(기본): `typecheck:v2`와 `test:v2` 통과. 화면을 바꿨으면 `e2e:v2`도 통과하고, 390px 폭에서 가로 넘침이 없어야 한다.

## 환경 구분
- **지금:** 시연판 하나. 서버가 없고 데이터는 브라우저 localStorage(`crew-prototype-v2/data`, 저장 형식 v9)에만 있다. 로그인은 가상 계정이다.
- **계획:** 로컬(개발) → 검증(`staging` 브랜치, 검증용 Supabase) → 실운영(`main` 브랜치, 실운영 Supabase). `docs/architecture.md` 참고.
- 실운영 데이터·설정을 직접 바꾸며 개발하지 않는다. 실운영 배포는 사용자가 검증 환경에서 확인하고 승인한 뒤에만 한다.

## 비밀 정보
- API 키·비밀번호·토큰을 출력하거나, 코드·문서·커밋에 넣지 않는다. `.env*` 파일은 커밋하지 않는다.
- 사용자에게 비밀키를 채팅에 붙여 넣으라고 하지 않는다. 각 서비스 설정 화면이나 GitHub Secrets에 직접 넣게 안내한다.

## Git
- 작업 브랜치에서 커밋하고 푸시한다. `main`에 직접 푸시하지 않는다. PR은 사용자가 요청할 때만 만든다.
- 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 쓴다. 모델 이름을 넣지 않는다.
- Git은 코드 기록이다. 사용자 DB·파일의 백업을 대신하지 않는다.

## 자주 틀리는 것
- **권한은 두 곳에서 검사한다:** 화면 이동(`state/routes.ts`의 `canOpen`)과 업무 함수(`domain/access.ts`, 각 명령의 actor 검사). 메뉴 숨김만으로 대신하지 않는다. 서버가 생기면 DB 권한 규칙(RLS)에서도 검사한다.
- **업무 규칙은 `prototype-v2/src/domain/`의 순수 함수**로 둔다: `(data, actorId, input, now) → CommandResult`. 화면 컴포넌트에 규칙을 넣지 않는다.
- **시간은 한국 시간(KST) 기준이다.** 주차는 월요일 0시에 시작한다. `domain/time.ts`와 `domain/program.ts`를 쓰고, `new Date()`를 규칙 안에서 직접 쓰지 않는다(`now`를 받는다).
- **저장 형식은 v9를 유지한다.** 새 정보는 선택 칸으로만 더하고, 예전 데이터(칸이 없는 기록)도 읽히게 한다.
- 시연용 예시 데이터·수치에는 '예시'·'시연용' 표시를 남긴다.
- 스크린샷·임시 파일은 저장소 안이 아니라 scratchpad에 만든다.
