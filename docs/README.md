# docs 폴더 안내

> ## 현행 기준 (2026-12-01)
> 개발 대상은 버전 2(`prototype-v2/`)입니다. 현행 문서는 아래뿐이에요.
>
> | 문서 | 내용 |
> |---|---|
> | [`../CLAUDE.md`](../CLAUDE.md) | 공통 작업 지침 |
> | [`current-task.md`](current-task.md) | 현재 작업·완료·미완료·다음 단계 |
> | [`product-rules.md`](product-rules.md) | 승인된 업무 규칙 + 보존 기준(회귀 확인) |
> | [`permissions.md`](permissions.md) | 역할별 권한 |
> | [`architecture.md`](architecture.md) | 구조·데이터 흐름 |
> | [`decisions.md`](decisions.md) | 결정과 이유 |
> | [`v2/DESIGN_DECISIONS_v2.md`](v2/DESIGN_DECISIONS_v2.md) · [`v2/05_DESIGN_SYSTEM_v07.md`](v2/05_DESIGN_SYSTEM_v07.md) | 버전 2 화면 결정·디자인 시스템 |
>
> **그 밖의 파일은 모두 과거 참고 자료입니다** (`design-system.md`, `prototype-spec.md`, `tokens.css`, `preview.*`, `references.md`, `v06/`, `CREW_BUILD_BRIEF_v04.md`, `UI_STRUCTURE_*.md`, `IMPLEMENTATION_PROMPT.md`). 현행 문서와 다르면 현행 문서를 따릅니다.

---

## 과거 참고 자료: 디자인 패키지 v0.4 안내 (2026-11-09, 버전 1 당시)

2026-11-09 · 기능 명세 v0.3 기준

1. prototype-spec.md: 업무·상태·접근 범위·제작 단계의 기준.
2. design-system.md: 통합 디자인 규칙. 12절의 지시문을 제작 도구에 전달.
3. tokens.css: CSS 토큰. 앱의 src/styles로 복사해 전역에서 한 번 로드.
4. preview.html + preview.css: 정적 스타일 견본. tokens.css와 같은 폴더에서 preview.html을 브라우저로 연다.
5. references.md: 자료별 적용 원리와 제외 범위.

미리보기는 실행 앱이 아니다. 여러 장면의 수치는 독립 예시다. 실제 저장·알림·역할 전환·접근 검사·T-01~12는 앱 구현 후 검증한다.

글꼴은 Wanted Sans이며 미리보기에서 외부 CDN을 사용한다. 인터넷이 없으면 한국어 시스템 글꼴로 표시된다. 앱은 npm 패키지를 사용한다.

(당시) 기준 문서는 design-system.md 하나였다. 첨부 원본이나 이전 문서를 동시에 적용하지 않는다. 회사 공식 HEX는 미확정이며 선명한 오렌지 #FF7A00을 제작값으로 사용한다.

배포 ZIP의 output 폴더는 과거 스토리보드·제작 지시문 참고용이다. (당시) 제작 기준은 docs의 7개 파일이었으며 시작 지시문은 design-system.md 12절을 사용한다.
