/**
 * 보존 기준 회귀 검사 (docs/product-rules.md). smoke.mjs 뒤에 이어서 돈다.
 * 실행: npm run build:v2 && npm run preview:v2 (4174)를 띄운 뒤 `npm run e2e:v2`
 * 확인 (1280px, 화면 조작):
 *   B-02 보완 요청 피드백이 재제출 뒤에도 이력에 남는다 · 1차·2차 기록이 쌓인다
 *   B-15 크루장이 완료하면 크루원에게 '완료', 다시 제출하는 버튼이 없다
 *   B-20 운영자가 화면에서 제안을 보내면 목록에 생기고, 응답 뒤에는 조건 수정이 잠긴다
 *   B-21 크루원이 화면에서 수락·거절한다 (거절은 사유 필수, 확인 창을 거친다)
 *   B-11 받는 사람 화면에 운영자 내부 메모가 보이지 않는다
 *   B-06 크루장이 자료를 새로 올리고 삭제한다 (크루원은 보기만, 삭제 기록은 남음)
 *   B-18 크루원이 자유 글·댓글을 쓰고, 같은 크루는 보고 다른 크루는 못 본다
 *   B-12 저장에 실패하면 안내가 나오고 입력이 남는다 → 다시 저장 → 새로고침 뒤에도 남는다
 *   B-23 운영 관리 숫자 = 합계 = 구성원 목록 합 = 실제로 한 일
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

async function login(page, role, id) {
  await page.getByRole('banner').getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByRole('radio', { name: new RegExp('^' + role) }).check();
  await page.getByLabel('시연 계정').selectOption(id);
  await page.getByRole('button', { name: '시연 로그인' }).click();
  await page.getByRole('heading', { level: 1 }).first().waitFor();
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
  else await page.locator('button').filter({ hasText: /저장|보내기|요청/ }).last().click();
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
  // ── B-02 · B-15 제출 → 보완 요청 → 재제출 → 완료 ──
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
  await page.getByRole('button', { name: '수정본 제출하기' }).click();
  check('B-02 보완 요청 피드백이 재제출 전 화면에 보임', (await page.getByText(FB1).count()) >= 1);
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
  await confirmDialog(page, '수락하기');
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
  await logout(page);
  await login(page, '크루원', 'user-junho');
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
  const LABELS = ['검토 대기', '보완 요청', '완료', '미제출'];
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
  check('B-23 푸드 A 숫자가 실제로 한 일과 같음 (검토 대기 1 · 보완 0 · 완료 2 · 미제출 0)', food['검토 대기'] === 1 && food['보완 요청'] === 0 && food['완료'] === 2 && food['미제출'] === 0, JSON.stringify(food));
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
} catch (e) {
  check('회귀 검사 흐름이 끝까지 진행됨', false, String(e).split('\n').slice(0, 3).join(' / '));
  await page.screenshot({ path: `${SHOTS}/regression-error.png`, fullPage: true }).catch(() => {});
}

await browser.close();
check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n회귀 검사 ${results.length - failed}/${results.length} 통과`);
process.exit(failed ? 1 : 0);
