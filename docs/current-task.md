# 현재 작업

최종 갱신: 2026-11-27

## 지금 단계
개발 계획 1주 차(11/26~12/2)예요. 진단과 필수 결정은 끝났고, 지금은 환경과 계정을 준비하고 있어요.

## 완료
- 시연판 버전 2 기능
  - 주차별 미션, 시작일, 제출 파일, 자료실, 검토 전 수정, 유튜브 커버
  - 마지막 기능 커밋: `4b4c73a`
- 실서비스 전환 진단
- 결정표 작성과 결정
  - 결정표: [CREW 실서비스 전환 결정표](https://claude.ai/artifact/Y5AuucJXg6pGeksVhm9WsX)
  - 요약: [`decisions.md`](decisions.md)
- 공통 지침 `CLAUDE.md`와 현행 명세 문서
  - `product-rules.md`, `permissions.md`, `architecture.md`, `decisions.md`, 이 파일

## 통과한 검사 (2026-11-27, 문서만 추가해 코드는 바뀌지 않음)
- `npm run typecheck:v2`: 통과
- `npm run test:v2`: 17개 파일, 133개 테스트 통과
- `npm run e2e:v2`: 이번에는 실행하지 않았어요. 11/23에 76개 확인을 통과했고, 그 뒤로 코드는 바뀌지 않았어요.

## 미완료·보류
- 5-2 탈퇴 후 개인정보 보관 기간: 회사 관련 부서 검토 대기
- 도메인: 회사 도메인 `treasurehunter.co.kr`의 하위 주소를 쓰기로 함. 회사 IT에 하위 주소 요청 대기
- 계정 명의: 공용 이메일 새로 만들 예정, 결제는 법인카드. 관리자 2명은 확인 대기
- 크루장 크루방 재설계, 모집·수료·채용 화면: 보류 (베타 이후)
- 결정과 코드가 다른 곳 5개: [`permissions.md`](permissions.md) 참고

## 다음 단계
1. 사용자: 계정·도메인 준비 (Supabase, Cloudflare, Resend, 2단계 인증)
2. Claude: GitHub Actions(CI)로 `typecheck:v2`·`test:v2` 자동 실행, `staging` 브랜치 준비
3. Claude: DB 표 설계 견본 → 사용자 승인 → 2주 차 로그인·소속·권한·미션 연결

## 주의
- 이 클라우드 작업 환경은 supabase.com 등 외부 주소에 접속할 수 없어요. 서버를 연결할 때 접속 허용이 필요해요.
- `prototype-v2/dist-artifact/`는 Git에 올리지 않아요(.gitignore).
