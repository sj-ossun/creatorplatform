/**
 * 보존 기준 회귀 검사 (docs/product-rules.md). smoke.mjs 뒤에 이어서 돈다.
 * 실행: npm run build:v2 && npm run preview:v2 (4174)를 띄운 뒤 `npm run e2e:v2`
 * 확인 (1280px, 화면 조작):
 *   B-02 보낸 피드백이 재제출 뒤에도 이력에 남는다 · 1차·2차 기록이 쌓인다
 *   B-15 크루장이 완료하면 크루원에게 '완료', 다시 제출하는 버튼이 없다
 *   B-20 운영자가 화면에서 제안을 보내면 목록에 생기고, 응답 뒤에는 조건 수정이 잠긴다
 *   B-21 크루원이 화면에서 수락·거절한다 (거절은 사유 필수, 확인 창을 거친다)
 *   B-11 받는 사람 화면에 운영자 내부 메모가 보이지 않는다
 *   B-06 크루장이 자료를 새로 올리고 삭제한다 (크루원은 보기만, 삭제 기록은 남음)
 *   B-18 크루원이 자유 글·댓글을 쓰고, 같은 크루는 보고 다른 크루는 못 본다
 *   B-12 저장에 실패하면 안내가 나오고 입력이 남는다 → 다시 저장 → 새로고침 뒤에도 남는다
 *   B-23 운영 관리 숫자 = 합계 = 구성원 목록 합 = 실제로 한 일, '확인할 사항' 카드 숫자·'해당 크루만 보기'
 *   B-18 크루장 공지 · B-10 비공개 질문(다른 크루원 안 보임, 크루장 봄) · 크루장 답변 뒤 질문 수정 잠금
 *   B-21 크루장 전달 기록·크루원 추천(2026-12-07 대신 응답 없앰) → B-20 운영자 화면 '추천함', 추천받은 크루원에게 보냄
 *   B-06 파일로 자료 올리기(4개 고르면 3개)
 *   B-13 390px에서 위 화면들 가로 넘침 없음, 크루 메뉴 탭 한 줄(390·320px)
 *   B-06 자료 목록 게시판형(최신순·날짜 오른쪽·올린 사람·구분선), '하나를 삭제하거나' 안내
 *   E-01(알려진 오류, 그대로 둠) 저장 0.6초 뒤 로그아웃은 한 번에 됨
 * 앱 코드는 바꾸지 않는다. 시연 데이터만 브라우저 안에서 만든다.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE_URL ?? 'http://localhost:4174/';
const SHOTS = process.env.SHOTS_DIR ?? 'prototype-v2/e2e/screenshots';
mkdirSync(SHOTS, { recursive: true });

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

/** 2026-12-08 견본 15: 역할·시연 계정 고르기는 접힌 '시연용 빠른 로그인' 상자 안에 있다 */
async function openQuickLogin(page) {
  const box = page.locator('details', { has: page.getByText('시연용 빠른 로그인') });
  await box.waitFor();
  if (!(await box.evaluate((el) => el.open))) await box.locator('summary').click();
}
async function login(page, role, id) {
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  await openQuickLogin(page);
  await page.getByRole('radio', { name: new RegExp('^' + role) }).check();
  await page.getByLabel('시연 계정').selectOption(id);
  await page.getByRole('button', { name: '시연 로그인' }).click();
  await page.getByRole('heading', { level: 1 }).first().waitFor();
}
/** 견본 19 안 A: [Google로 계속하기] → [다른 계정 사용] → 계정 창 */
async function openGoogleList(page) {
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '다른 계정 사용' }).click();
  const win = page.getByRole('dialog', { name: '계정을 선택하세요.' });
  await win.waitFor();
  return win;
}
/** 계정 창에서 계정 고르기. '로그아웃됨'이면 비밀번호(시연용 아무 글자)까지 */
async function googlePick(page, emailRe) {
  const win = await openGoogleList(page);
  const btn = win.getByRole('button', { name: emailRe });
  const out = (await btn.getByText('로그아웃됨').count()) > 0;
  await btn.click();
  if (out) {
    await page.getByLabel('비밀번호 입력').fill('demo');
    await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  }
  return out;
}
/** 계정 창 '다른 계정 사용' → 이메일 앞부분(@gmail.com 고정) → 비밀번호 */
async function googleEmail(page, idPart) {
  const win = await openGoogleList(page);
  await win.getByRole('button', { name: '다른 계정 사용' }).click();
  await page.getByRole('textbox', { name: '이메일' }).fill(idPart);
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  await page.getByLabel('비밀번호 입력').fill('demo');
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
}

async function logout(page) {
  await page.getByRole('button', { name: '로그아웃' }).click();
  const loginBtn = page.getByRole('banner').getByRole('button', { name: '로그인', exact: true });
  try {
    await loginBtn.waitFor({ timeout: 4000 });
  } catch {
    // 앱 확인 창(예: 작성 중 내용)이 뜨면 진행을 누른다
    const dlg = page.getByRole('alertdialog');
    if (await dlg.count()) await dlg.getByRole('button').last().click();
    else if (await page.getByRole('button', { name: '로그아웃' }).count()) await page.getByRole('button', { name: '로그아웃' }).click();
    await loginBtn.waitFor();
  }
}
/** 앱 확인 창(alertdialog)에서 진행 버튼 누르기 */
async function confirmDialog(page, goLabel) {
  const dlg = page.getByRole('alertdialog');
  await dlg.waitFor();
  await dlg.getByRole('button', { name: goLabel, exact: true }).click();
  await dlg.waitFor({ state: 'detached' });
}
/** 크루장 홈 '검토하기' → 결과 고르기 → 피드백 → 저장 */
async function leaderReview(page, result, text) {
  await page.getByRole('button', { name: /검토하기$/ }).first().click();
  await page.locator(`label[data-result="${result}"]`).first().click();
  await page.getByRole('textbox').last().fill(text);
  if (result === 'completed') await page.getByRole('button', { name: '완료 처리', exact: true }).click();
  else await page.getByRole('button', { name: '피드백 보내기', exact: true }).last().click(); // 2026-12-01: '보완 요청 남기기' → '피드백 보내기'
  await page.getByRole('region', { name: '처리 결과' }).waitFor();
}
async function openMemberMission(page, title) {
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '크루 활동' }).click();
  await page.getByRole('button', { name: '미션', exact: true }).first().click();
  await page.getByRole('button', { name: '목록' }).click().catch(() => {});
  await page.getByRole('button', { name: title }).first().click();
  await page.getByRole('heading', { level: 1 }).first().waitFor();
}
const crewNav = (page) => page.getByRole('navigation', { name: '크루 메뉴' });
const kstDate = (days) => new Date(Date.now() + days * 86400000 + 9 * 3600000).toISOString().slice(0, 10);

const FB1 = '회귀검사 피드백: 첫 장면에 메뉴를 먼저 보여 주세요.';
const FB2 = '회귀검사 완료: 잘 고쳤어요.';
const MEMO = '회귀검사-내부메모-받는사람에게-안보임';

const browser = await chromium.launch();
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('dialog', (d) => d.accept());
await page.goto(BASE);
await page.evaluate(() => localStorage.clear());
await page.reload();
if (await page.getByRole('button', { name: '로그아웃' }).count()) await logout(page);

try {
  // ── B-02 · B-15 제출 → 피드백 보내기 → 재제출 → 완료 ──
  await login(page, '크루원', 'user-haneul');
  await page.getByRole('button', { name: '미션 열기' }).click();
  await page.getByLabel('영상 링크').fill('https://youtube.com/shorts/jNQXAC9IVRw');
  await page.getByRole('button', { name: '제출하기' }).click();
  await page.getByText('검토를 기다리고 있어요').first().waitFor();
  await logout(page);

  await login(page, '크루장', 'user-jihun');
  await leaderReview(page, 'revision_requested', FB1);
  await logout(page);

  await login(page, '크루원', 'user-haneul');
  // 2026-12-01 문구 '피드백 도착' → 2026-12-07 '피드백'
  check('문구: 크루원 화면 상태가 \'피드백\'(보완 요청·피드백 도착 아님)', (await page.getByText('피드백 도착', { exact: true }).count()) === 0 && (await page.getByText('피드백', { exact: true }).count()) >= 1 && (await page.getByText('보완 요청', { exact: true }).count()) === 0);
  await page.getByRole('button', { name: '수정본 제출하기' }).click();
  check('B-02 도착한 피드백이 재제출 전 화면에 보임', (await page.getByText(FB1).count()) >= 1);
  await page.getByLabel('수정한 내용').fill('첫 3초에 메뉴를 넣었어요.');
  await page.getByRole('button', { name: '수정본 제출하기' }).click();
  await page.getByText('검토를 기다리고 있어요').first().waitFor();
  check('B-02 재제출 뒤에도 이전 피드백이 이력에 남음', (await page.getByText(FB1).count()) >= 1);
  check('B-02 1차·2차 제출 기록이 함께 있음', (await page.getByText(/1차 제출/).count()) >= 1 && (await page.getByText(/2차 제출/).count()) >= 1);
  await logout(page);

  await login(page, '크루장', 'user-jihun');
  await leaderReview(page, 'completed', FB2);
  check('B-15 크루장 완료 저장', true);
  await logout(page);

  await login(page, '크루원', 'user-haneul');
  await openMemberMission(page, /동네 맛집 첫 장면 숏폼/);
  check('B-15 크루원 미션 상세에 완료 상태', (await page.getByText('완료', { exact: true }).count()) >= 1);
  check('B-15 완료 뒤 제출·수정본 제출·수정하기 버튼 없음', (await page.getByRole('button', { name: /^(제출하기|수정본 제출하기|수정하기)$/ }).count()) === 0);
  check('B-02·B-15 완료 뒤에도 두 피드백이 모두 이력에 남음', (await page.getByText(FB1).count()) >= 1 && (await page.getByText(FB2).count()) >= 1);
  await page.screenshot({ path: `${SHOTS}/regression-completed.png`, fullPage: true });
  await logout(page);

  // ── B-20 운영자가 화면에서 제안 보내기 ──
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('button', { name: '운영 관리로' }).click();
  await page.getByRole('tab', { name: '광고 제안' }).click();
  await page.getByRole('button', { name: '새 제안 보내기' }).click();
  await page.getByLabel('브랜드명').fill('회귀검사 브랜드');
  await page.getByLabel('제품명').fill('시험 제품');
  await page.getByLabel('카테고리').selectOption({ index: 1 });
  await page.getByLabel('제품 설명').fill('회귀 검사용 제안이에요.');
  await page.getByLabel('광고 형식').selectOption({ index: 1 });
  await page.getByLabel('단가').fill('100000');
  await page.getByLabel('희망 업로드 일자').fill(kstDate(10));
  await page.getByText('추가 내용 (선택)').click();
  await page.getByLabel('내부 메모').fill(MEMO);
  await page.getByRole('button', { name: /푸드 A 크루/ }).click();
  const foodGroup = page.getByRole('group', { name: '푸드 A 크루원' });
  await foodGroup.getByRole('checkbox', { name: '민지' }).check();
  await foodGroup.getByRole('checkbox', { name: '준호' }).check();
  await page.getByRole('button', { name: '제안 보내기 (2명)' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('tab', { name: '광고 제안' }).click();
  check('B-20 보낸 제안 목록에 새 제안', (await page.getByRole('table', { name: '보낸 제안 목록' }).getByText('회귀검사 브랜드 · 시험 제품').count()) === 1);
  await logout(page);

  // ── B-21 · B-11 크루원이 수락·거절 ──
  await login(page, '크루원', 'user-minji');
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '광고 제안' }).click();
  const card = page.getByRole('article', { name: '회귀검사 브랜드 시험 제품 제안' });
  await card.waitFor();
  check('B-11 받는 사람 화면에 내부 메모가 보이지 않음', (await page.getByText(MEMO).count()) === 0);
  await card.getByRole('button', { name: '수락', exact: true }).click();
  {
    // 2026-12-08 견본 15: 수락 확인 창에 정보 제공 동의 칸. 체크 전에는 [동의하고 수락]이 눌리지 않는다
    const dlg = page.getByRole('alertdialog');
    await dlg.waitFor();
    const go = dlg.getByRole('button', { name: '동의하고 수락', exact: true });
    check('견본15 수락 확인 창: 전달 정보 + 동의 전에는 수락 버튼 잠김', (await dlg.getByText(/전달 정보: 이름 · 활동 채널 주소 · 연락처/).count()) === 1 && (await go.isDisabled()));
    await dlg.getByRole('checkbox', { name: '위 정보를 이 브랜드에 제공하는 데 동의해요' }).check();
    await go.click();
    await dlg.waitFor({ state: 'detached' });
  }
  await card.getByText(/수락했어요/).waitFor();
  check('B-21 수락하면 응답 기록이 남고 응답 버튼이 사라짐', (await card.getByRole('button', { name: /^(수락|거절)$/ }).count()) === 0);

  const seedCard = page.getByRole('article', { name: '동네 분식 (가상) 비빔국수 밀키트 제안' });
  await seedCard.getByRole('button', { name: '거절', exact: true }).click();
  await seedCard.getByRole('button', { name: '거절 보내기' }).click();
  check('B-21 거절은 사유를 고르지 않으면 보낼 수 없음', (await seedCard.getByText('거절 사유를 고르세요.').count()) === 1);
  await seedCard.getByRole('radio').first().check();
  await seedCard.getByRole('button', { name: '거절 보내기' }).click();
  await confirmDialog(page, '거절하기');
  await seedCard.getByText(/거절했어요/).waitFor();
  check('B-21 거절하면 사유와 함께 기록이 남음', (await seedCard.getByText(/거절했어요 \(/).count()) === 1);
  await page.screenshot({ path: `${SHOTS}/regression-offers-member.png`, fullPage: true });
  await logout(page);

  // ── B-20 응답 뒤 조건 수정 잠김 (운영자 화면) ──
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('button', { name: '운영 관리로' }).click();
  await page.getByRole('tab', { name: '광고 제안' }).click();
  await page.getByRole('button', { name: '회귀검사 브랜드 · 시험 제품' }).click();
  check('B-20 운영자 화면에 받는 사람별 응답(수락)', (await page.getByRole('table', { name: '받는 사람별 응답' }).getByText(/수락/).count()) >= 1);
  check('B-20 응답 뒤 조건 수정 버튼 잠김 + 안내', (await page.getByRole('button', { name: '조건 수정' }).isDisabled()) && (await page.getByText(/응답한 사람이 있어 조건을 고칠 수 없어요/).count()) === 1);
  check('B-20 운영자 화면에는 내부 메모가 보임', (await page.getByText(MEMO).count()) >= 1);
  await logout(page);

  // ── B-06 자료실 새로 올리기 · 삭제 (크루장) ──
  const MAT = '회귀검사 자료 링크';
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '자료실' }).click();
  await page.getByRole('button', { name: '자료 올리기' }).click();
  await page.getByLabel('제목').fill(MAT);
  await page.getByRole('radio', { name: '링크' }).check();
  await page.getByRole('textbox', { name: '링크', exact: true }).fill('https://example.com/regression-material');
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await page.getByRole('list', { name: '자료 목록' }).getByText(MAT).first().waitFor();
  check('B-06 크루장이 새 자료를 올리면 목록에 생김', (await page.getByRole('list', { name: '자료 목록' }).getByText(MAT).count()) >= 1);
  // 2026-12-01 사용자 확정 견본(안 1): 게시판형 목록 · 처음 올린 날 최신순 · 날짜(시간 포함)는 오른쪽 · 올린 사람 굵게 · 자료 사이 구분선
  const libRows = await page.getByRole('list', { name: '자료 목록' }).evaluate((ul) =>
    [...ul.children].map((li) => ({
      title: li.querySelector('button')?.innerText.split('\n')[0] ?? '',
      at: li.querySelector('time')?.getAttribute('datetime') ?? '',
      date: li.querySelector('time')?.textContent ?? '',
      border: getComputedStyle(li).borderTopWidth,
    })),
  );
  check('B-06 자료 목록: 방금 올린 자료가 맨 위, 처음 올린 날 최신순', libRows[0]?.title.includes(MAT) && libRows.every((r, i) => i === 0 || libRows[i - 1].at >= r.at), JSON.stringify(libRows.map((r) => r.at)));
  check('B-06 자료 목록: 날짜에 시간까지 보이고, 둘째 줄 맨 앞에 올린 사람', libRows.every((r) => /\d+월 \d+일 \d{1,2}:\d{2}/.test(r.date)) && (await page.getByRole('list', { name: '자료 목록' }).getByRole('listitem').first().innerText()).includes('지훈'));
  check('B-06 자료 목록: 자료 사이 구분선', libRows.length >= 2 && libRows.slice(1).every((r) => r.border !== '0px'));
  await logout(page);
  await login(page, '크루원', 'user-minji');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '자료실' }).click();
  check('B-06 크루원도 새 자료를 봄 · 올리기 버튼은 없음', (await page.getByText(MAT).count()) === 1 && (await page.getByRole('button', { name: '자료 올리기' }).count()) === 0);
  await logout(page);
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '자료실' }).click();
  await page.getByRole('button', { name: new RegExp(MAT) }).first().click();
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await confirmDialog(page, '삭제');
  await page.getByRole('list', { name: '자료 목록' }).waitFor();
  check('B-06 삭제하면 목록에서 사라짐', (await page.getByText(MAT).count()) === 0);
  const kept = await page.evaluate((t) => {
    const raw = JSON.parse(localStorage.getItem('crew-prototype-v2/data'));
    const box = raw.data ?? raw;
    return (box.materials ?? []).some((m) => m.title === t && m.deletedAt);
  }, MAT);
  check('B-06 삭제한 자료는 기록(삭제 시각)으로 남음', kept);
  await logout(page);

  // ── B-18 크루 게시판 글쓰기 · 댓글 ──
  const POST = '회귀검사 자유 글';
  const CMT = '회귀검사 댓글입니다.';
  await login(page, '크루원', 'user-minji');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await page.getByRole('button', { name: '글쓰기', exact: true }).first().click();
  await page.getByLabel('제목').fill(POST);
  await page.getByLabel('본문').fill('회귀 검사로 올린 글이에요.');
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await page.getByText(POST).first().waitFor();
  if (await page.getByLabel('댓글 쓰기').count() === 0) await page.getByRole('button', { name: new RegExp(POST) }).first().click();
  await page.getByLabel('댓글 쓰기').fill(CMT);
  await page.getByRole('button', { name: '댓글 달기', exact: true }).click();
  await page.getByText(CMT).first().waitFor();
  check('B-18 크루원이 글을 올리고 댓글을 닮', true);
  // E-01(알려진 오류, 사용자 결정으로 그대로 둠): 저장 직후 0.5초 안 로그아웃은 한 번 무시될 수 있다.
  // 지키는 것: 0.6초 뒤에는 한 번 눌러서 로그아웃된다.
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: '로그아웃' }).click();
  const outOnce = await page
    .getByRole('banner')
    .getByRole('button', { name: '로그인', exact: true })
    .waitFor({ timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  check('E-01 저장 0.6초 뒤 로그아웃은 한 번에 됨', outOnce);
  if (!outOnce) await logout(page);
  await login(page, '크루원', 'user-haneul');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await page.getByRole('button', { name: new RegExp(POST) }).first().click();
  check('B-18 같은 크루 다른 크루원이 글과 댓글을 봄', (await page.getByText(CMT).count()) >= 1);
  await logout(page);
  await login(page, '크루원', 'user-sora');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  check('B-18 다른 크루 크루원에게는 글이 보이지 않음', (await page.getByText(POST).count()) === 0);
  await logout(page);

  // ── B-18 공지(크루장) · 비공개 질문(크루원) · 크루장 답변 뒤 수정 잠금 ──
  const NOTICE = '회귀검사 크루 공지';
  const QUESTION = '회귀검사 비공개 질문';
  const ANSWER = '회귀검사 크루장 답변입니다.';
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await crewNav(page).getByRole('button', { name: '공지', exact: true }).click();
  await page.getByRole('button', { name: '공지 쓰기' }).first().click();
  await page.getByLabel('제목').fill(NOTICE);
  await page.getByLabel('본문').fill('다음 주 촬영 일정 안내예요.');
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await page.getByText(NOTICE).first().waitFor();
  check('B-18 크루장이 공지를 올림', true);
  await page.waitForTimeout(600);
  await logout(page);

  await login(page, '크루원', 'user-minji');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await crewNav(page).getByRole('button', { name: '공지', exact: true }).click();
  check('B-18 크루원은 공지를 보고, 공지 쓰기 버튼은 없음', (await page.getByText(NOTICE).count()) >= 1 && (await page.getByRole('button', { name: '공지 쓰기' }).count()) === 0);
  await crewNav(page).getByRole('button', { name: 'Q&A게시판' }).click();
  await page.getByRole('button', { name: '질문하기' }).first().click();
  await page.getByLabel('제목').fill(QUESTION);
  await page.getByLabel('질문 내용').fill('편집 컷 길이를 어떻게 정하나요?');
  await page.getByRole('checkbox', { name: /비공개 질문/ }).check();
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await page.getByText(QUESTION).first().waitFor();
  check('B-10 크루원이 비공개 질문을 올림(비공개 표시)', (await page.getByText('비공개', { exact: true }).count()) >= 1);
  await page.waitForTimeout(600);
  await logout(page);

  await login(page, '크루원', 'user-haneul');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await crewNav(page).getByRole('button', { name: 'Q&A게시판' }).click();
  check('B-10 같은 크루 다른 크루원에게 비공개 질문이 보이지 않음', (await page.getByText(QUESTION).count()) === 0);
  await logout(page);

  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await crewNav(page).getByRole('button', { name: 'Q&A게시판' }).click();
  await page.getByRole('button', { name: new RegExp(QUESTION) }).first().click();
  check('B-10 크루장은 비공개 질문을 봄', (await page.getByText(QUESTION).count()) >= 1);
  await page.getByLabel('답변 쓰기').fill(ANSWER);
  await page.getByRole('button', { name: '댓글 달기', exact: true }).click();
  await page.getByText(ANSWER).first().waitFor();
  await page.waitForTimeout(600);
  await logout(page);

  await login(page, '크루원', 'user-minji');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await crewNav(page).getByRole('button', { name: 'Q&A게시판' }).click();
  await page.getByRole('button', { name: new RegExp(QUESTION) }).first().click();
  check('B-18 작성자가 크루장 답변을 봄', (await page.getByText(ANSWER).count()) >= 1);
  check(
    'B-18 크루장 답변 뒤 질문 수정 잠금(버튼 비활성 + 안내)',
    (await page.getByRole('button', { name: '수정', exact: true }).first().isDisabled()) && (await page.getByText('답변이 달린 질문은 고칠 수 없어요.').count()) === 1,
  );
  await logout(page);

  // ── B-21 크루장 전달 기록 · 크루원 추천 (대신 응답 없음) → B-20 운영자 화면 ──
  const OFFER2 = '로컬 소스 (가상) 고추장 소스 3종 제안';
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '광고 제안' }).click();
  const lcard = page.getByRole('article', { name: OFFER2 });
  await lcard.waitFor();
  await lcard.getByRole('button', { name: /^전달 기록/ }).click();
  await lcard.getByRole('group', { name: /누구에게 전달했나요/ }).getByRole('checkbox', { name: '민지' }).check();
  await lcard.getByRole('button', { name: '전달 기록 남기기' }).click();
  await lcard.getByRole('list', { name: '전달 이력' }).waitFor();
  check('B-21 크루장 전달 기록이 이력에 남음', (await lcard.getByRole('list', { name: '전달 이력' }).getByText(/민지/).count()) >= 1);
  await lcard.getByRole('button', { name: /^크루원 추천/ }).click();
  await lcard.getByRole('group', { name: /추천할 크루원/ }).getByRole('checkbox', { name: '하늘' }).check();
  await lcard.getByLabel('추천 사유').fill('회귀검사 추천: 공동구매 경험 있음');
  await lcard.getByRole('button', { name: '추천 보내기' }).click();
  await lcard.getByRole('list', { name: '추천 이력' }).waitFor();
  check('B-21 크루장 추천이 이력에 남음', (await lcard.getByRole('list', { name: '추천 이력' }).getByText(/하늘/).count()) >= 1);
  check('견본14 크루장 받은 제안에 대신 응답 버튼이 없음(전달 기록·크루원 추천만)', (await lcard.getByRole('button', { name: /^대신 응답/ }).count()) === 0 && (await lcard.getByRole('group', { name: '크루장이 할 일' }).getByRole('button').count()) === 2);
  await page.waitForTimeout(600);
  await logout(page);

  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('button', { name: '운영 관리로' }).click();
  await page.getByRole('tab', { name: '광고 제안' }).click();
  await page.getByRole('button', { name: '로컬 소스 (가상) · 고추장 소스 3종' }).click();
  check('견본14 운영자 받는 사람별 응답: 크루장 추천 뒤 상태가 추천함', (await page.getByRole('table', { name: '받는 사람별 응답' }).getByRole('row').filter({ hasText: '지훈' }).getByText('추천함', { exact: true }).count()) === 1);
  const recCard = page.getByLabel('지훈 크루장 추천');
  await recCard.waitFor();
  check('B-20 운영자 화면에 크루장 추천이 보임', (await recCard.getByText(/회귀검사 추천/).count()) >= 1);
  await recCard.getByRole('checkbox', { name: '하늘' }).check();
  await recCard.getByRole('button', { name: /고른 크루원에게 이 제안 보내기/ }).click();
  await recCard.getByText(/모두에게 보냈어요|보냄:/).first().waitFor();
  check('B-20 추천받은 크루원에게 같은 조건으로 보냄', (await recCard.getByText(/하늘/).count()) >= 1);
  await page.waitForTimeout(600);
  await logout(page);
  await login(page, '크루원', 'user-haneul');
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '광고 제안' }).click();
  check('B-21 추천으로 보낸 제안이 그 크루원에게 도착', (await page.getByRole('article', { name: OFFER2 }).count()) === 1);
  await logout(page);

  // ── B-06 파일로 자료 올리기 ──
  const FILEMAT = '회귀검사 파일 자료';
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '자료실' }).click();
  await page.getByRole('button', { name: '자료 올리기' }).click();
  await page.getByLabel('제목').fill(FILEMAT);
  await page.getByRole('radio', { name: '파일' }).check();
  await page.locator('input[type=file]').setInputFiles([
    { name: '회귀_촬영안.pdf', mimeType: 'application/pdf', buffer: Buffer.from('demo') },
    { name: '회귀_대본.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('demo') },
    { name: '회귀_추가.png', mimeType: 'image/png', buffer: Buffer.from('demo') },
    { name: '회귀_넷째.zip', mimeType: 'application/zip', buffer: Buffer.from('demo') },
  ]);
  // 2026-12-01 사용자 결정: 자료실도 미션 제출과 같은 규칙(최대 3개) → 4개를 고르면 3개만
  check('B-06 파일 4개를 고르면 3개만 올라감', (await page.getByRole('list', { name: '올린 파일 3개' }).count()) === 1);
  check('문구: 고른 파일 옆 버튼이 \'삭제\'(빼기 아님)', (await page.getByRole('button', { name: '회귀_촬영안.pdf 삭제' }).count()) === 1 && (await page.getByRole('button', { name: /빼기$/ }).count()) === 0);
  check('문구: 3개를 다 고르면 \'하나를 삭제하거나\' 안내', (await page.getByText(/하나를 삭제하거나 ZIP으로 묶어/).count()) === 1 && (await page.getByText(/하나를 빼/).count()) === 0);
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await page.getByRole('list', { name: '자료 목록' }).getByText(FILEMAT).first().waitFor();
  await page.getByRole('button', { name: new RegExp(FILEMAT) }).first().click();
  check('B-06 파일 자료 보기에 파일 3개', (await page.getByRole('list', { name: '자료 파일' }).getByRole('listitem').count()) === 3);
  await page.waitForTimeout(600);
  await logout(page);

  // ── B-12 저장 실패 때 입력 유지 · 다시 저장 · 새로고침 뒤 유지 ──
  const LINK = 'https://youtube.com/shorts/fRQSKnSIRcY';
  await login(page, '크루원', 'user-minji');
  await page.getByRole('button', { name: '미션 열기' }).click();
  await page.getByLabel('영상 링크').fill(LINK);
  await page.evaluate(() => {
    window.__realSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      throw new DOMException('저장 공간 없음(회귀 검사)', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: '제출하기' }).click();
  await page.getByText(/저장하지 못했어요\. 입력한 내용은 그대로 있어요/).first().waitFor();
  check('B-12 저장 실패 안내가 보임', true);
  check('B-12 저장 실패 뒤에도 입력한 링크가 그대로 있음', (await page.getByLabel('영상 링크').inputValue()) === LINK);
  check('B-12 저장 실패면 제출된 것으로 바뀌지 않음', (await page.getByText('검토를 기다리고 있어요').count()) === 0);
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__realSetItem;
  });
  await page.getByRole('button', { name: '제출하기' }).click();
  await page.getByText('검토를 기다리고 있어요').first().waitFor();
  await page.reload();
  if (await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).count()) await login(page, '크루원', 'user-minji');
  await openMemberMission(page, /동네 맛집 첫 장면 숏폼/);
  check('B-12 다시 저장하면 제출되고 새로고침 뒤에도 남음', (await page.getByText('검토를 기다리고 있어요').count()) >= 1 && (await page.getByText(LINK).count()) >= 1);
  await logout(page);

  // ── B-23 운영 관리 숫자 = 구성원 목록 합 = 실제로 한 일 ──
  // 이 시점 푸드 A(대상 3명): 준호 완료(예시) · 하늘 완료(위 B-15) · 민지 검토 대기(위 B-12)
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('button', { name: '운영 관리로' }).click();
  const LABELS = ['검토 대기', '피드백', '완료', '미제출']; // 2026-12-01 상태 이름 변경
  const countsOf = async (row) => {
    const out = {};
    for (const l of LABELS) out[l] = parseInt((await row.locator(`td[data-label="${l}"]`).first().innerText()).trim(), 10);
    return out;
  };
  const crewTable = page.getByRole('table', { name: '크루별 현황' });
  const crewRows = crewTable.locator('tbody tr');
  const food = await countsOf(crewTable.locator('tbody tr', { hasText: '푸드 A' }).first());
  const beauty = await countsOf(crewTable.locator('tbody tr', { hasText: '뷰티 B' }).first());
  const totalRow = crewTable.locator('tr', { hasText: '합계' }).last();
  const total = await countsOf(totalRow);
  check('B-23 합계 줄 = 크루별 줄의 합', LABELS.every((l) => total[l] === food[l] + beauty[l]), JSON.stringify({ food, beauty, total }));
  check('B-23 푸드 A 숫자가 실제로 한 일과 같음 (검토 대기 1 · 피드백 0 · 완료 2 · 미제출 0)', food['검토 대기'] === 1 && food['피드백'] === 0 && food['완료'] === 2 && food['미제출'] === 0, JSON.stringify(food));
  // '확인할 사항' 카드: 예시 미션은 모두 마감이 지났으므로 '마감 지난 미제출' = 합계 미제출
  const alertCount = async (label) => {
    const v = await page.locator(`[aria-label^="${label} "][aria-label$="건"]`).first().getAttribute('aria-label');
    return parseInt(v.replace(label, '').replace('건', '').trim(), 10);
  };
  const allOverdue = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('crew-prototype-v2/data'));
    const box = raw.data ?? raw;
    return box.missions.every((m) => m.dueAt < new Date().toISOString());
  });
  check('B-23 확인할 사항: 마감 지난 미제출 = 합계 미제출', allOverdue && (await alertCount('마감 지난 미제출')) === total['미제출'], `${await alertCount('마감 지난 미제출')} vs ${total['미제출']}`);
  check('B-23 확인할 사항: 피드백 후 대기 ≤ 합계 피드백', (await alertCount('피드백 후 대기')) <= total['피드백']);
  const delayedTexts = await crewTable.getByText(/2일 넘게 기다린 제출 \d+건 포함/).allInnerTexts();
  const delayedSum = delayedTexts.reduce((a, t) => a + parseInt(t.match(/(\d+)건/)[1], 10), 0);
  check('B-23 확인할 사항: 검토 지연 = 크루 줄의 "2일 넘게 기다린 제출" 합', (await alertCount('검토 지연')) === delayedSum, `${await alertCount('검토 지연')} vs ${delayedSum}`);
  await page.getByRole('button', { name: '해당 크루만 보기' }).click();
  const shown = await crewTable.locator('tbody tr').filter({ hasText: '크루장' }).allInnerTexts();
  check('B-23 "해당 크루만 보기"는 검토 지연이 있는 크루만 보여 줌', shown.length >= 1 && shown.every((t) => /넘게 기다린/.test(t)), `${shown.length}개`);
  await page.getByRole('button', { name: '모든 크루 보기' }).click();
  await crewTable.locator('tbody tr', { hasText: '푸드 A' }).first().getByRole('button', { name: /구성원 보기/ }).click().catch(async () => {
    await crewTable.locator('tbody tr', { hasText: '푸드 A' }).first().click();
  });
  const memberTable = page.getByRole('table', { name: '푸드 A 구성원 목록' });
  await memberTable.waitFor();
  const sums = Object.fromEntries(LABELS.map((l) => [l, 0]));
  for (const r of await memberTable.locator('tbody tr').all()) {
    if ((await r.locator('td[data-label="미제출"]').count()) === 0) continue;
    const c = await countsOf(r);
    for (const l of LABELS) sums[l] += c[l];
  }
  check('B-23 크루 줄 숫자 = 구성원 목록 합', LABELS.every((l) => sums[l] === food[l]), JSON.stringify({ food, sums }));
  check('B-23 크루별 현황 표가 비어 있지 않음', (await crewRows.count()) >= 2);
  await logout(page);

  // ── B-13 휴대폰 폭(390px)에서 이번에 검사한 화면들 가로 넘침 없음 ──
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const at390 = [];
  await login(page, '크루원', 'user-minji');
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '광고 제안' }).click();
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  at390.push(['크루원 광고 제안', await overflow()]);
  await page.getByRole('button', { name: '크루방으로' }).click().catch(() => {});
  await page.getByRole('banner').getByRole('button', { name: '넥크크 홈' }).click();
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  at390.push(['크루원 커뮤니티 목록', await overflow()]);
  // 휴대폰 폭에서는 게시판을 크루 메뉴 아래 칩으로 고른다
  await page.getByRole('button', { name: 'Q&A게시판' }).first().click();
  await page.getByRole('button', { name: new RegExp(QUESTION) }).first().click();
  at390.push(['크루원 질문 상세', await overflow()]);
  await openMemberMission(page, /동네 맛집 첫 장면 숏폼/);
  at390.push(['크루원 미션 상세(제출·피드백 이력)', await overflow()]);
  await logout(page);
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '자료실' }).click();
  await page.getByRole('button', { name: '자료 올리기' }).click();
  at390.push(['크루장 자료 올리기 폼', await overflow()]);
  await page.getByRole('button', { name: '취소' }).last().click().catch(() => {});
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '광고 제안' }).click();
  await page.getByRole('article', { name: OFFER2 }).getByRole('button', { name: /^전달 기록/ }).click();
  at390.push(['크루장 광고 제안(전달 기록 칸)', await overflow()]);
  await page.waitForTimeout(600);
  await logout(page);
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('button', { name: '운영 관리로' }).click();
  at390.push(['운영 관리 크루별 현황', await overflow()]);
  await page.getByRole('tab', { name: '광고 제안' }).click();
  await page.getByRole('button', { name: '새 제안 보내기' }).click();
  at390.push(['운영자 새 제안 폼', await overflow()]);
  await page.getByRole('button', { name: '취소' }).last().click().catch(() => {});
  await logout(page);
  for (const [name, px] of at390) check(`B-13 [390] ${name} 가로 넘침 없음`, px <= 0, `${px}px`);
  // 2026-12-01: 휴대폰 폭에서 크루 메뉴 탭 글자가 두 줄로 나뉘지 않음(크루장 기준, 2026-12-07 성과 보류로 4칸, 390·320px)
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 800 });
    await page.waitForTimeout(250);
    // 글자가 실제로 몇 줄로 그려졌는지: 글자 범위의 줄 상자 수(서로 다른 top 값)를 센다. 버튼 높이만으로는 두 줄도 44px에 들어가서 못 잡는다
    const tabs = await page.evaluate(() =>
      [...document.querySelectorAll('nav[aria-label="크루 메뉴"] ul > li > button')].map((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        const tops = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top)));
        return { t: e.innerText.trim(), h: e.getBoundingClientRect().height, lines: tops.size };
      }),
    );
    check(`B-13 [${w}] 크루 메뉴 탭 글자가 한 줄(커뮤니티 포함)`, tabs.length === 4 && tabs.every((x) => x.lines === 1 && x.h <= 48) && (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, JSON.stringify(tabs.map((x) => `${x.t}:${x.lines}줄`)));
  }
  await page.waitForTimeout(600);
  await logout(page);
  await page.setViewportSize({ width: 1280, height: 900 });

  // ── 2026-12-07 견본 12: 크루방 소개 상자 · 글·댓글 수정·삭제(휴대폰 ⋮ 메뉴) · 운영자 크루 정보 ──
  await login(page, '크루원', 'user-minji');
  await page.getByRole('button', { name: '크루방으로' }).click();
  const bannerHead = page.locator('header').filter({ has: page.getByRole('heading', { level: 1, name: /크루방$/ }) }).first();
  const tagsText = await bannerHead.locator('p').nth(1).innerText();
  check('견본12 크루방 소개 상자: 카테고리 옆에 크루장 이름', /푸드/.test(tagsText) && /크루장\s*지훈/.test(tagsText), tagsText);
  check('견본12 크루방 현황 알약에서 크루장이 빠지고 3개만', (await bannerHead.getByRole('list', { name: '크루 현재 상황' }).getByRole('listitem').count()) === 3);

  const KPOST = '회귀검사 메뉴 글';
  const KCMT = '회귀검사 메뉴 댓글';
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  await page.getByRole('button', { name: '글쓰기', exact: true }).first().click();
  await page.getByLabel('제목').fill(KPOST);
  await page.getByLabel('본문').fill('휴대폰 메뉴 확인용 글이에요.');
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await page.getByText(KPOST).first().waitFor();
  if (await page.getByLabel('댓글 쓰기').count() === 0) await page.getByRole('button', { name: new RegExp(KPOST) }).first().click();
  await page.getByLabel('댓글 쓰기').fill(KCMT);
  await page.getByRole('button', { name: '댓글 달기', exact: true }).click();
  await page.getByText(KCMT).first().waitFor();
  await page.waitForTimeout(700); // 저장이 끝나 버튼이 다시 눌릴 수 있을 때까지
  const art = page.locator('article').first();
  check('견본12 PC: 글·댓글에 수정·삭제 글자 버튼이 보이고 ⋮ 메뉴는 숨김',
    (await art.getByRole('button', { name: '수정', exact: true }).count()) === 2 && (await art.getByRole('button', { name: '삭제', exact: true }).count()) === 2 && !(await art.getByRole('button', { name: '글 메뉴', exact: true }).isVisible()));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForTimeout(250);
  check('견본12 휴대폰(390): 수정·삭제 글자 버튼은 숨고 ⋮ 버튼만 보임',
    (await art.getByRole('button', { name: '수정', exact: true }).count()) === 0 && (await art.getByRole('button', { name: '글 메뉴', exact: true }).isVisible()) && (await art.getByRole('button', { name: '댓글 메뉴', exact: true }).isVisible()));
  await art.getByRole('button', { name: '글 메뉴', exact: true }).click();
  const menu = page.getByRole('menu');
  check('견본12 휴대폰: ⋮를 누르면 수정·삭제 메뉴가 열림', (await menu.getByRole('menuitem', { name: '수정' }).isVisible()) && (await menu.getByRole('menuitem', { name: '삭제' }).isVisible()));
  check('견본12 휴대폰: 메뉴가 열려도 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await page.mouse.click(5, 300);
  check('견본12 휴대폰: 메뉴 밖을 누르면 닫힘', (await page.getByRole('menu').count()) === 0);
  await art.getByRole('button', { name: '댓글 메뉴', exact: true }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: '삭제' }).click();
  await confirmDialog(page, '삭제하기');
  await page.getByText('삭제된 댓글이에요.').first().waitFor();
  check('견본12 휴대폰: 댓글 메뉴의 삭제로 댓글이 지워짐(확인 창 거침)', (await page.getByText(KCMT).count()) === 0 && (await page.getByText('삭제된 댓글이에요.').count()) >= 1);
  await page.waitForTimeout(700);
  await art.getByRole('button', { name: '글 메뉴', exact: true }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: '수정' }).click();
  await page.getByLabel('제목').waitFor();
  check('견본12 휴대폰: 글 메뉴의 수정으로 수정 화면이 열림', (await page.getByLabel('제목').inputValue()) === KPOST);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(600);
  await logout(page);

  // 운영자: 크루 이름(큰 제목)·카테고리를 고치면 미리보기가 바로 바뀌고, 저장하면 크루방에 반영
  const NEWNAME = '푸드 A 회귀';
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('button', { name: '운영 관리로' }).click();
  await page.locator('article, li, tr').filter({ hasText: '푸드 A' }).getByRole('button', { name: '구성원 보기' }).first().click();
  // 2026-12-08 견본 16: 크루 정보 수정은 크루 관리 › 크루 상세로 옮겼다. 크루 현황에는 링크만
  check('견본16 크루 현황: 구성원 등록 버튼 + 크루 정보는 크루 관리 링크', (await page.getByRole('button', { name: '구성원 등록', exact: true }).count()) === 1 && (await page.getByRole('heading', { name: '크루 정보', exact: true }).count()) === 0);
  await page.getByRole('button', { name: '크루 정보는 크루 관리에서' }).click();
  const info = page.locator('section').filter({ has: page.getByRole('heading', { name: '크루 정보', exact: true }) }).last();
  check('견본12 운영자 크루 정보에 지금 크루방 모습(소개 상자) 미리보기', (await info.getByText('푸드 A 크루방', { exact: true }).count()) === 1);
  await info.getByRole('button', { name: '정보 수정' }).click();
  const form = page.locator('form').filter({ hasText: '크루 정보 고치기' });
  await form.getByRole('textbox', { name: '크루 이름', exact: true }).fill(NEWNAME);
  await form.getByRole('combobox', { name: '카테고리' }).selectOption('생활');
  check('견본12 입력하는 대로 미리보기 제목·카테고리가 바뀜', (await form.getByText(`${NEWNAME} 크루방`, { exact: true }).count()) === 1 && (await form.getByText('생활', { exact: true }).count()) >= 1);
  await form.getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('button', { name: '정보 수정' }).waitFor();
  await page.waitForTimeout(600);
  await logout(page);
  await login(page, '크루원', 'user-minji');
  await page.getByRole('button', { name: '크루방으로' }).click();
  check('견본12 저장하면 크루방 큰 제목·카테고리에 반영', (await page.getByRole('heading', { level: 1, name: `${NEWNAME} 크루방` }).count()) === 1 && (await page.locator('header').filter({ has: page.getByRole('heading', { level: 1, name: `${NEWNAME} 크루방` }) }).getByText(/생활/).count()) >= 1);
  await page.waitForTimeout(600);
  await logout(page);
  // 견본13 ①: 미션 'N주차' 표 · 휴대폰 홈 순서 · 운영 관리 320px
  await login(page, '크루원', 'user-minji');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const homeOrder = await page.evaluate(() => {
    const y = (re) => { const el = [...(document.querySelector('main') ?? document).querySelectorAll('h2,h3,button')].find((e) => re.test(e.textContent || '')); return el ? el.getBoundingClientRect().top + scrollY : -1; };
    return { room: y(/^크루방으로$/), showcase: y(/우수 사례/) };
  });
  check('견본13 휴대폰 홈: 크루방으로가 우수 사례보다 위', homeOrder.room >= 0 && homeOrder.showcase >= 0 && homeOrder.room < homeOrder.showcase, JSON.stringify(homeOrder));
  check('견본13 휴대폰 홈: 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: '크루방으로' }).click();
  await page.getByRole('navigation', { name: '크루 메뉴' }).getByRole('button', { name: '미션' }).click();
  check('견본13 크루원 미션 목록에 N주차 표', (await page.getByText(/^\d+주차$/).count()) >= 1);
  await page.getByRole('button', { name: /미션 보기/ }).first().click();
  check('견본13 크루원 미션 상세에 N주차 표', (await page.getByText(/^\d+주차$/).count()) >= 1);
  await logout(page);
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await page.getByRole('navigation', { name: '크루 메뉴' }).getByRole('button', { name: '미션' }).click();
  check('견본13 크루장 미션 목록에 N주차 표', (await page.getByText(/^\d+주차$/).count()) >= 1);
  await logout(page);
  await login(page, '관리자', 'user-seoyeon');
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: '운영 관리로' }).click();
  await page.waitForTimeout(400);
  check('견본13 운영 관리 320px 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, String(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(300);
  await logout(page);
  // 견본14: 성과 보류 · 처리할 일 완료는 숫자만 · 제출 형식 설명
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('button', { name: '운영 관리로' }).click();
  check('견본14 운영 관리에 대시보드 탭 없음, 광고 제안 탭은 있음', (await page.getByRole('tab', { name: '대시보드' }).count()) === 0 && (await page.getByRole('tab', { name: '광고 제안' }).count()) === 1);
  await logout(page);
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  check('견본14 크루장 크루 메뉴·크루방에 성과 없음', (await page.getByRole('navigation', { name: '크루 메뉴' }).getByRole('button', { name: '성과' }).count()) === 0 && (await page.getByRole('heading', { name: '크루 성과' }).count()) === 0);
  // 2026-12-23 견본 21: 처리할 일은 오른쪽 칸에 검토 대기 · 답변 대기만 (완료 목록 없음)
  const todo14 = page.locator('aside section[aria-labelledby="todo-title"]');
  check('견본21 처리할 일: 오른쪽 칸 · 검토 대기와 답변 대기만', (await todo14.count()) === 1 && (await todo14.getByText(/^검토 대기 \d+/).count()) === 1 && (await todo14.getByText(/^답변 대기 \d+/).count()) === 1 && (await todo14.getByText(/^완료/).count()) === 0);
  await page.getByRole('navigation', { name: '크루 메뉴' }).getByRole('button', { name: '미션' }).click();
  await page.getByRole('button', { name: '미션 등록' }).first().click();
  check('견본14 미션 등록: 텍스트 형식 설명', (await page.getByText(/링크 외에 다른 형태로 제출하는 미션/).count()) === 1);
  await page.getByRole('banner').getByRole('button', { name: '넥크크 홈' }).click();
  const dlg14 = page.getByRole('alertdialog'); if (await dlg14.count()) await dlg14.getByRole('button').last().click();
  await page.waitForTimeout(300);
  await logout(page);

  // ── 2026-12-23 견본 21: 크루장 크루방 ──
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  const title21 = page.getByRole('heading', { level: 1, name: /크루방$/ });
  await title21.waitFor();
  const banner21 = page.locator('header', { has: title21 });
  const badge21 = banner21.locator('b').filter({ hasText: /^\d주차$/ });
  check('견본21 배너 맨 위 주차 칩(시그니처 주황 + 흰 글자) + 8칸 막대', (await badge21.count()) === 1 && (await badge21.evaluate((e) => { const c = getComputedStyle(e); return c.backgroundColor === 'rgb(255, 110, 0)' && c.color === 'rgb(255, 255, 255)'; })) && (await banner21.getByRole('list', { name: /8주 중 \d주차/ }).getByRole('listitem').count()) === 8);
  const main21 = await page.locator('main h2, main section h2').allTextContents();
  const idx = (t) => main21.findIndex((x) => x.trim() === t);
  check('견본21 가운데 순서: 주차별 안내 → 크루원 → 출석', idx('주차별 안내') >= 0 && idx('주차별 안내') < idx('크루원') && idx('크루원') < idx('출석'));
  const side21 = (await page.locator('aside h2').allTextContents()).map((x) => x.trim());
  const firstSide = await page.locator('aside > section').first().locator('#me-title').count();
  check('견본21 오른쪽 순서: 내 프로필 → 이번 주 크루 진행 상황 → 처리할 일 → 크루 일정', firstSide === 1 && side21.join('|') === '이번 주 크루 진행 상황|처리할 일|크루 일정', side21.join('|'));
  const cards21 = await page.getByRole('list', { name: '크루원 카드' }).getByRole('listitem').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check('견본21 크루원 카드 3개 높이 같음', cards21.length === 3 && new Set(cards21).size === 1, cards21.join(','));
  // 출석: 모두 고르지 않으면 막고, 다 고르면 저장
  const att21 = page.locator('section', { has: page.getByRole('heading', { name: '출석' }) });
  // 출석 칸 줄이기(2026-12-24 승인): 넓은 화면에서 크루원 3명이 한 줄, 참석·불참 버튼은 작게
  const attRows = await att21.getByRole('group', { name: /출석$/ }).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  const togH = Math.round((await att21.getByRole('button', { name: '참석' }).first().boundingBox()).height);
  check('출석 칸 줄이기: 크루원 3명 한 줄 · 버튼 높이 34px 이하', attRows.length === 3 && new Set(attRows).size === 1 && togH <= 34, `${attRows.join(',')} / ${togH}px`);
  await att21.getByRole('button', { name: '출석 저장' }).click();
  check('견본21 출석: 빠진 크루원이 있으면 안내', await att21.getByText('모든 크루원의 참석·불참을 골라 주세요.').waitFor({ timeout: 5000 }).then(() => true, () => false));
  for (const row of await att21.getByRole('button', { name: '참석' }).all()) await row.click();
  await att21.getByRole('button', { name: '출석 저장' }).click();
  await page.getByText(/출석을 저장했어요/).first().waitFor();
  await att21.getByRole('tab', { name: '모아 보기' }).click();
  check('견본21 출석 모아 보기 표', (await att21.getByRole('table').count()) === 1);
  // 프로필 설정: 이름 옆 톱니바퀴
  await page.locator('aside').getByRole('button', { name: '프로필 설정' }).click();
  const pf21 = page.getByRole('dialog', { name: '프로필 설정' });
  await pf21.getByLabel(/닉네임/).fill('맛집지훈');
  await pf21.getByRole('button', { name: '프로필 저장' }).click();
  await pf21.waitFor({ state: 'detached' });
  check('견본21 톱니바퀴 → 프로필 설정 → 닉네임이 내 프로필에', (await page.locator('#me-title').textContent()) === '맛집지훈');
  // 작은 달력 날짜 → 그 날짜로 큰 달력 → 내가 쓴 일정 누르면 바로 편집
  const sch21 = page.locator('section', { has: page.locator('#sch-title') });
  const meet = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.includes('data')); const raw = JSON.parse(localStorage.getItem(k)); const d = raw.data ?? raw; return d.calendarEvents.find((e) => e.id === 'calendar-demo-meet').day; });
  const [, mm, dd] = meet.split('-').map(Number);
  const miniDay = sch21.getByRole('button', { name: new RegExp(`^${mm}월 ${dd}일`) });
  if (await miniDay.count()) {
    await miniDay.click();
    const big21 = page.getByRole('dialog', { name: '달력 확대 · 일정 등록' });
    check('견본21 작은 달력 날짜 → 그 날짜가 골라진 큰 달력', (await big21.getByRole('heading', { level: 3 }).textContent()).startsWith(`${mm}월 ${dd}일`));
    await big21.getByRole('button', { name: '크루 정기 모임 (예시) 편집' }).click();
    const ed21 = page.getByRole('dialog', { name: '일정 편집' });
    await ed21.getByLabel(/시간/).fill('20:30');
    await ed21.getByRole('button', { name: '수정 저장' }).click();
    await ed21.waitFor({ state: 'detached' });
    check('견본21 일정 누르면 바로 편집 → 저장 반영', (await big21.getByText('20:30').count()) >= 1);
    await page.keyboard.press('Escape');
  } else {
    check('견본21 작은 달력 날짜 → 큰 달력 (예시 모임이 다음 달이라 이번 달력에 없음, 건너뜀)', true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  check('견본21 크루장 크루방 390px 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(300);
  // 2026-12-24 승인: [제출물 보기] → [퀵 리뷰로]는 그 제출물의 상태 탭에서 그 크루원을 골라 연다 (완료·피드백도 빈 화면 아님)
  const qr = [];
  for (const who of ['민지', '준호', '하늘']) {
    await page.getByRole('button', { name: `${who} 제출물 보기` }).click();
    const dlg = page.getByRole('dialog', { name: `${who} 제출물` });
    const n = await dlg.getByRole('button', { name: '퀵 리뷰로' }).count();
    for (let i = 0; i < n; i++) {
      if (i > 0) {
        await page.getByRole('button', { name: `${who} 제출물 보기` }).click();
      }
      const btn = dlg.getByRole('button', { name: '퀵 리뷰로' }).nth(i);
      const chip = (await btn.locator('xpath=..').innerText()).trim().split(/\s+/)[0];
      await btn.click();
      await page.getByRole('heading', { level: 1, name: /퀵 리뷰$/ }).waitFor();
      const tab = (await page.getByRole('tab', { selected: true }).first().innerText()).trim();
      const ok = tab.startsWith(chip) && (await page.getByRole('heading', { name: who, exact: true }).count()) >= 1;
      qr.push(`${who}:${chip}→${tab.split(/\s+/)[0]}${ok ? '' : '✗'}`);
      await page.getByRole('banner').getByRole('button', { name: '넥크크 홈' }).click();
      await page.getByRole('button', { name: '크루방으로' }).click();
      await page.getByRole('heading', { level: 1, name: /크루방$/ }).waitFor();
    }
    if (n === 0) await dlg.getByRole('button', { name: '닫기' }).click();
  }
  check('[퀵 리뷰로] → 그 제출물 상태 탭 + 그 크루원 제출물', qr.length >= 1 && qr.every((x) => !x.endsWith('✗')), qr.join(' '));
  await logout(page);

  // ── 2026-12-08 견본 15: 구글 로그인 · 가입 마무리 · 승인 대기 · 크루 관리 ──
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  check('견본15 로그인: Google 버튼 + 빠른 로그인은 접혀 있음', (await page.getByRole('button', { name: 'Google로 계속하기' }).count()) === 1 && !(await page.locator('details', { has: page.getByText('시연용 빠른 로그인') }).evaluate((el) => el.open)));
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  const pop = page.getByRole('dialog', { name: 'google.com(으)로 넥크크 계속하기' });
  await pop.waitFor();
  check('견본19 작은 창: 최근 계정 1개(처음이면 민지) + 다른 계정 사용 · 취소', (await pop.getByRole('button', { name: /minji\.creator/ }).count()) === 1 && (await pop.getByRole('button', { name: '다른 계정 사용' }).count()) === 1 && (await pop.getByRole('button', { name: '취소' }).count()) === 1);
  await pop.getByRole('button', { name: '취소' }).click();
  const chooser = await openGoogleList(page);
  check('견본19 계정 창: 하윤만 로그아웃됨, 민지·지훈·서연은 표시 없음', (await chooser.getByText('로그아웃됨').count()) === 1 && (await chooser.getByRole('button', { name: /hayun\.vlog/ }).getByText('로그아웃됨').count()) === 1);
  await chooser.getByRole('button', { name: /hayun\.vlog/ }).click();
  check('견본19 로그아웃됨 계정은 비밀번호를 물음', (await page.getByLabel('비밀번호 입력').count()) === 1 && (await page.getByText('hayun.vlog@gmail.com').count()) >= 1);
  await page.getByRole('dialog').getByRole('button', { name: '뒤로' }).click();
  await chooser.getByRole('button', { name: '다른 계정 사용' }).click();
  check('견본19 이메일 칸: @gmail.com 고정', (await page.getByRole('dialog').getByText('@gmail.com', { exact: true }).count()) === 1);
  await page.getByRole('textbox', { name: '이메일' }).fill('new creator');
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  check('견본19 이메일 앞부분 형식 안내', (await page.getByText('@ 앞부분만 영문·숫자·마침표로 적어 주세요. 예: new.creator').count()) === 1);
  await page.getByRole('textbox', { name: '이메일' }).fill('new.creator');
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  check('견본19 비밀번호 빈칸이면 안내', (await page.getByText('비밀번호를 입력하세요').count()) === 1);
  await page.getByLabel('비밀번호 입력').fill('demo');
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  await page.getByRole('heading', { name: '가입 절차 진행' }).waitFor();
  await page.getByRole('button', { name: '가입 완료' }).click();
  await page.waitForTimeout(600);
  check('견본15 가입 마무리: 빈 칸·필수 동의 빠지면 안내', (await page.getByText('필수 항목에 동의해 주세요.').count()) >= 1 && (await page.getByText('이름을 적어 주세요.').count()) >= 1);
  await page.getByRole('textbox', { name: '이름' }).fill('새봄');
  await page.getByRole('textbox', { name: '휴대폰 번호' }).fill('010-1234-5678');
  await page.getByText('전체 동의').click();
  await page.getByRole('button', { name: '가입 완료' }).click();
  await page.getByRole('heading', { name: '운영팀 승인 대기 중' }).waitFor();
  check('견본15 승인 대기 홈: 안내 카드 + 상단 메뉴·알림 없음', (await page.getByText('운영팀이 크루를 배정하면 바로 이용할 수 있어요.').count()) === 1 && (await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button').count()) === 0);
  await page.getByRole('button', { name: '승인됐는지 다시 확인' }).click();
  check('견본15 다시 확인: 아직 승인 전 안내', (await page.getByText(/아직 승인 전이에요/).count()) === 1);
  await logout(page);

  await login(page, '관리자', 'user-seoyeon');
  check('견본15 운영자 홈: 승인 대기 가장 먼저 할 일', (await page.getByText(/승인을 기다리는 가입이 2명 있어요/).count()) === 1);
  await page.getByRole('button', { name: '가입 관리로' }).click();
  await page.getByRole('heading', { name: /승인 대기/ }).waitFor();
  check('견본15 가입 관리 탭 숫자 = 승인 대기 2(크루 관리 탭과 분리)', (await page.getByRole('tab', { name: '가입 관리 2' }).count()) === 1 && (await page.getByRole('tab', { name: '크루 관리', exact: true }).count()) === 1);
  const pendingList = page.getByRole('list', { name: '승인 대기' });
  const saebom = pendingList.getByRole('listitem').filter({ hasText: '새봄' });
  await saebom.getByLabel('새봄 역할').selectOption('leader');
  await saebom.getByRole('button', { name: '승인', exact: true }).click();
  await page.waitForTimeout(500);
  check('견본15 크루장이 있는 크루에 크루장 승인은 막힘', (await saebom.getByText(/이미 크루장\(지훈\)이 있어요/).count()) === 1);
  await saebom.getByLabel('새봄 역할').selectOption('member');
  await saebom.getByRole('button', { name: '승인', exact: true }).click();
  await page.getByText(/새봄님을 .* 크루원으로 승인했어요/).waitFor();
  const hayun = pendingList.getByRole('listitem').filter({ hasText: '하윤' });
  await hayun.getByRole('button', { name: '거절', exact: true }).click();
  check('견본16 거절 확인 문구', (await page.getByRole('alertdialog').getByText('거절하면 하윤님은 넥크크에 합류가 불가능해요. 로그인 시 이용할 수 없는 계정이라고 안내됩니다.').count()) === 1);
  await confirmDialog(page, '거절하기');
  await page.waitForTimeout(400);
  check('견본15 승인·거절 뒤 대기 없음', (await page.getByText('승인을 기다리는 가입이 없어요').count()) === 1);
  await page.getByLabel(/구글 이메일 \(여러 명이면/).fill('reg.test@gmail.com');
  await page.getByRole('button', { name: '등록', exact: true }).click();
  await page.waitForTimeout(500);
  const regTable = page.getByRole('table', { name: '등록 목록' });
  check('견본15 미리 등록 → 등록 목록 가입 대기 + 안내 문구 복사', (await regTable.getByRole('row').filter({ hasText: 'reg.test@gmail.com' }).getByText('가입 대기').count()) === 1 && (await regTable.getByRole('row').filter({ hasText: 'reg.test@gmail.com' }).getByRole('button', { name: '안내 문구 복사' }).count()) === 1);
  check('견본15 등록 목록에 거절 표시', (await regTable.getByRole('row').filter({ hasText: 'hayun.vlog@gmail.com' }).getByText(/거절/).count()) === 1);
  await logout(page);

  // 미리 등록한 이메일은 가입 마무리 뒤 바로 크루 홈
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  await googleEmail(page, 'reg.test');
  await page.getByRole('textbox', { name: '이름' }).fill('등록이');
  await page.getByRole('textbox', { name: '휴대폰 번호' }).fill('010-2222-3333');
  await page.getByText('전체 동의').click();
  await page.getByRole('button', { name: '가입 완료' }).click();
  await page.getByRole('button', { name: '크루방으로' }).waitFor();
  check('견본15 미리 등록된 계정: 승인 없이 바로 크루 홈', (await page.getByRole('heading', { name: '운영팀 승인 대기 중' }).count()) === 0);
  await logout(page);

  // 승인된 새봄: 한 번만 보이는 승인 안내
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  await googlePick(page, /new\.creator@gmail\.com/);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  check('견본15 승인 뒤 첫 로그인: 크루에 크루원으로 승인됐어요', (await page.getByText(/크루에 크루원으로 승인됐어요/).count()) === 1);
  await logout(page);
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  await googlePick(page, /new\.creator@gmail\.com/);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  check('견본15 승인 안내는 한 번만', (await page.getByText(/크루에 크루원으로 승인됐어요/).count()) === 0);
  await logout(page);

  // 거절된 계정
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  const outPicked = await googlePick(page, /hayun\.vlog@gmail\.com/);
  check('견본19 하윤은 거절된 뒤에도 로그아웃됨 → 비밀번호', outPicked === true);
  check('견본15 거절된 계정: 이용할 수 없는 계정이에요', (await page.getByText('이용할 수 없는 계정이에요').count()) >= 1);

  // ── 2026-12-08 견본 16: 크루 관리(목록|상세) · 크루 등록 · 활동 종료 · 다시 활동 · 15줄씩 · 구글 창 3명 ──
  await page.goto(BASE);
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  const ch16 = await openGoogleList(page);
  check('견본16 구글 창: 민지·지훈·서연만(준호·유진 없음) + 역할 흐린 글자', (await ch16.getByRole('button', { name: /minji\.creator/ }).count()) === 1 && (await ch16.getByRole('button', { name: /junho\.food|yujin\.leader|haneul\.eats/ }).count()) === 0 && (await ch16.getByRole('button', { name: /jihun\.leader/ }).getByText('크루장').count()) === 1);
  await ch16.getByRole('button', { name: '창 닫기' }).click();
  await openQuickLogin(page);
  await page.getByRole('radio', { name: /^크루원/ }).check();
  const quickIds = await page.getByLabel('시연 계정').locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  check('견본16 빠른 로그인 크루원: 시연 계정 모두(준호·하늘·소라·유나 포함)', ['user-minji', 'user-junho', 'user-haneul', 'user-sora', 'user-yuna'].every((id) => quickIds.includes(id)), quickIds.join(','));
  await page.goto(BASE);
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '운영 관리' }).click();
  await page.getByRole('tab', { name: /크루 관리/ }).click();
  const crewPick = page.getByRole('list', { name: '크루 목록' });
  await crewPick.waitFor();
  check('견본16 크루 목록 + 첫 크루 상세(구성원 표)', (await crewPick.getByRole('button').count()) === 2 && (await page.getByRole('table', { name: /푸드 A.* 구성원/ }).count()) === 1);
  await page.getByRole('button', { name: '+ 크루 등록' }).click();
  await page.getByRole('textbox', { name: '크루 이름' }).fill('뷰티 B');
  await page.getByRole('combobox', { name: '카테고리' }).selectOption('여행');
  await page.getByRole('button', { name: '크루 등록', exact: true }).click();
  await page.waitForTimeout(400);
  check('견본16 같은 이름 크루는 막힘', (await page.getByText('같은 이름의 크루가 있어요. 다른 이름을 적어 주세요.').count()) === 1);
  await page.getByRole('textbox', { name: '크루 이름' }).fill('영상 C');
  await page.getByRole('button', { name: '크루 등록', exact: true }).click();
  await page.getByText('영상 C 크루를 등록했어요. 크루장과 크루원을 승인하거나 미리 등록하세요.').waitFor();
  check('견본16 크루 등록: 목록에 새 크루·크루장 미정', (await crewPick.getByRole('button', { name: /영상 C.*새 크루.*크루장 미정/ }).count()) === 1 && (await page.getByText('아직 구성원이 없어요').count()) === 1);
  await crewPick.getByRole('button', { name: /푸드 A/ }).click();
  await page.getByRole('button', { name: '민지 활동 종료' }).click();
  const endDlg = page.getByRole('dialog', { name: '민지님을 활동 종료할까요?' });
  await endDlg.getByRole('button', { name: '활동 종료', exact: true }).click();
  await page.waitForTimeout(300);
  check('견본16 활동 종료: 사유를 안 고르면 막힘', (await endDlg.getByText('사유를 고르세요.').count()) === 1);
  await endDlg.getByLabel('본인 탈퇴 요청').check();
  await endDlg.getByLabel(/메모/).fill('카톡으로 요청');
  await endDlg.getByRole('button', { name: '활동 종료', exact: true }).click();
  await page.getByText(/민지님을 활동 종료했어요/).waitFor();
  const memberTable16 = page.getByRole('table', { name: /푸드 A.* 구성원/ });
  check('견본16 활동 종료 뒤 구성원 표: 활동 종료 + 다시 활동 + 사유·메모', (await memberTable16.getByRole('row').filter({ hasText: '민지' }).getByText(/활동 종료 ·/).count()) === 1 && (await page.getByRole('button', { name: '민지 다시 활동' }).count()) === 1 && (await page.getByText(/사유 ‘본인 탈퇴 요청’ · 메모 “카톡으로 요청”/).count()) === 1);
  await page.getByRole('tab', { name: /가입 관리/ }).click();
  await page.getByRole('table', { name: '등록 목록' }).waitFor();
  check('견본16 등록 목록에 활동 종료', (await page.getByRole('table', { name: '등록 목록' }).getByRole('row').filter({ hasText: 'minji.creator@gmail.com' }).getByText(/활동 종료/).count()) === 1);
  check('견본16 등록 목록 15줄 이하면 페이지 버튼 없음', (await page.getByRole('navigation', { name: '등록 목록 페이지' }).count()) === 0);
  await page.getByLabel(/구글 이메일 \(여러 명이면/).fill(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map((x) => `${x}.page@gmail.com`).join('\n'));
  await page.getByRole('button', { name: '등록', exact: true }).click();
  await page.waitForTimeout(500);
  const regRows = await page.getByRole('table', { name: '등록 목록' }).getByRole('row').count();
  check('견본16 등록 목록 15줄씩 + 페이지 넘기기', regRows === 16 && (await page.getByRole('navigation', { name: '등록 목록 페이지' }).count()) === 1 && (await page.getByText(/전체 \d+명 · 1–15/).count()) === 1, String(regRows));
  await page.getByRole('button', { name: '다음 ›' }).click();
  check('견본16 2페이지로 넘어감', (await page.getByText(/· 16–/).count()) === 1);
  await logout(page);
  // 활동 종료된 민지: 안내만
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  await googlePick(page, /minji\.creator/);
  await page.getByRole('heading', { name: '활동이 종료됐어요' }).waitFor();
  check('견본16 활동 종료된 계정: 안내만 + 메뉴·알림 없음', (await page.getByText('다시 참여하고 싶다면 운영팀에 문의해 주세요.').count()) === 1 && (await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button').count()) === 0);
  await logout(page);
  // 크루장 지훈: 크루원 목록에서 빠짐, 예전 글에는 (활동 종료)
  await login(page, '크루장', 'user-jihun');
  await page.getByRole('button', { name: '크루방으로' }).click();
  await crewNav(page).getByRole('button', { name: '커뮤니티' }).click();
  check('견본16 예전 글 이름 옆 (활동 종료)', (await page.getByText(/민지 \(활동 종료\)/).count()) >= 1);
  await logout(page);
  // 다시 활동
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '운영 관리' }).click();
  await page.getByRole('tab', { name: /크루 관리/ }).click();
  await page.getByRole('button', { name: '민지 다시 활동' }).click();
  await confirmDialog(page, '다시 활동');
  await page.getByText('민지님이 다시 활동해요.').waitFor();
  check('견본16 다시 활동: 같은 크루 크루원으로', (await page.getByRole('button', { name: '민지 활동 종료' }).count()) === 1);
  await page.getByRole('button', { name: '구성원 등록', exact: true }).click();
  await page.getByRole('heading', { name: '미리 등록' }).waitFor();
  check('견본16 [구성원 등록] → 가입 관리 탭 미리 등록(그 크루 골라 둠)', (await page.getByRole('tab', { name: /가입 관리/, selected: true }).count()) === 1 && /푸드 A/.test(await page.getByRole('combobox', { name: '크루', exact: true }).locator('option:checked').innerText()));
  // 견본 17: 우수 사례 페이지 — 16:9 썸네일 + [제출한 영상] + [게시물 보기], 조회수 없음
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '우수 사례' }).click();
  await page.getByRole('heading', { level: 1, name: '우수 사례' }).waitFor();
  const caseCard = page.getByRole('article', { name: /우수 사례/ }).first();
  check('견본17 우수 사례: 제출한 영상·게시물 보기 링크 + 조회수 없음', (await caseCard.getByRole('link', { name: /제출한 영상 ↗/ }).count()) === 1 && (await caseCard.getByRole('link', { name: /게시물 보기 ↗/ }).count()) === 1 && (await caseCard.getByText('조회수', { exact: true }).count()) === 0);
  await logout(page);
  // 2026-12-23 견본 23: 공개 홈에서 우수 사례 칸을 뺐다 (우수 사례 페이지 검사는 위에서 그대로)
  check('견본23 공개 홈에 우수 사례 칸 없음', (await page.locator('#landing-cases').count()) === 0 && (await page.getByRole('heading', { name: '크루가 만든 콘텐츠' }).count()) === 0);

  // 390px 가로 넘침: 로그인·구글 창·가입 마무리·크루 관리
  await page.setViewportSize({ width: 390, height: 844 });
  const ov15 = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.getByRole('banner').getByRole('button', { name: /로그인/ }).first().click().catch(() => {});
  await page.goto(BASE);
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  await openQuickLogin(page);
  const o1 = await ov15();
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  const o2a = await ov15();
  await page.getByRole('dialog').getByRole('button', { name: '다른 계정 사용' }).click();
  await page.getByRole('dialog', { name: '계정을 선택하세요.' }).waitFor();
  const o2 = Math.max(o2a, await ov15());
  await page.getByRole('dialog', { name: '계정을 선택하세요.' }).getByRole('button', { name: '다른 계정 사용' }).click();
  await page.getByRole('textbox', { name: '이메일' }).fill('wide.check');
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  await page.getByLabel('비밀번호 입력').fill('demo');
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  await page.getByRole('heading', { name: '가입 절차 진행' }).waitFor();
  const o3 = await ov15();
  await page.screenshot({ path: `${SHOTS}/signup-390.png`, fullPage: true });
  await page.goto(BASE);
  await login(page, '관리자', 'user-seoyeon');
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('button', { name: '운영 관리' }).click().catch(() => {});
  await page.getByRole('tab', { name: /크루 관리/ }).click();
  await page.waitForTimeout(300);
  const o4 = await ov15();
  await page.screenshot({ path: `${SHOTS}/accounts-390.png`, fullPage: true });
  await page.getByRole('tab', { name: /가입 관리/ }).click();
  await page.waitForTimeout(300);
  const o5 = await ov15();
  check('견본15 390px 가로 넘침 없음(로그인·구글 창·가입 마무리·크루 관리·가입 관리)', [o1, o2, o3, o4, o5].every((x) => x <= 0), [o1, o2, o3, o4, o5].join(','));
  await logout(page);
  // 2026-12-18 견본 20 (사용자 승인): 크루장 홈 숫자 칸 · 크루 일정 · 우수 사례 영역 삭제
  await login(page, '크루장', 'user-jihun');
  const labels20 = await page.getByRole('list', { name: '내 현황' }).getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  check('견본20 크루장 숫자 칸: 현재 주차 · 이번 주 제출 · 받은 광고 제안 · 새 질문', /^현재 주차 \d주차$/.test(labels20[0]) && /^이번 주 제출 (\d+\/\d+명|없음)$/.test(labels20[1]) && labels20[2].startsWith('받은 광고 제안') && labels20[3].startsWith('새 질문') && labels20.length === 4, labels20.join(' / '));
  check('견본20 크루장 홈: 검토를 기다리는 미션 · 크루 일정 있음, 우수 사례 영역 없음', (await page.getByRole('heading', { name: '검토를 기다리는 미션' }).count()) === 1 && (await page.getByRole('heading', { name: '크루 일정' }).count()) === 1 && (await page.getByRole('heading', { name: '우수 사례', exact: true }).count()) === 0);
  await page.getByRole('button', { name: '+ 일정 추가' }).click();
  const addDlg = page.getByRole('dialog', { name: '일정 추가' });
  check('견본20 크루장 공개 범위: 전체 공개 · 나만 보기 (관리자만 없음)', (await addDlg.getByRole('radio').count()) === 2 && (await addDlg.getByRole('radio', { name: /관리자만/ }).count()) === 0);
  await addDlg.getByRole('button', { name: '일정 저장' }).click();
  await page.getByText('일정 이름을 적어 주세요.').waitFor({ timeout: 3000 }).catch(() => {});
  check('견본20 일정 이름 없으면 안내', (await page.getByText('일정 이름을 적어 주세요.').count()) === 1);
  await addDlg.getByLabel('일정 이름').fill('회귀 촬영 모임');
  await addDlg.getByRole('button', { name: '일정 저장' }).click();
  await addDlg.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  check('견본20 일정 저장 → 고른 날 목록에 보임', (await page.getByRole('list', { name: /일 일정$/ }).getByText('회귀 촬영 모임').count()) === 1);
  check('견본20 크루장 홈 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
  await logout(page);
} catch (e) {
  check('회귀 검사 흐름이 끝까지 진행됨', false, String(e).split('\n').slice(0, 3).join(' / '));
  await page.screenshot({ path: `${SHOTS}/regression-error.png`, fullPage: true }).catch(() => {});
}

await browser.close();
check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n회귀 검사 ${results.length - failed}/${results.length} 통과`);
process.exit(failed ? 1 : 0);
