/**
 * 보존 기준(회귀 확인) 중 자동 검사가 없던 항목 (docs/product-rules.md B-08 · B-10 · B-11).
 * 기능은 바꾸지 않고, 지금 동작이 앞으로도 유지되는지만 확인한다.
 */
import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { canOpen } from '../state/routes';
import { canViewDeliverable } from './access';
import { canViewPost } from './community';
import { getDeliverable, getUser } from './queries';
import { REVIEW_LABEL, STATUS_LABEL, SUBMISSION_STATUSES } from './status';
import { PROPOSAL_STATUSES, PROPOSAL_STATUS_LABEL, type AppData, type CommunityPost } from './types';

const T0 = '2026-11-09T01:00:00.000Z';
const u = (d: AppData, id: string) => getUser(d, id)!;

describe('B-08 다른 사람의 제출물·피드백은 볼 수 없다', () => {
  // 예시 데이터: deliverable-junho = 푸드 크루 mission-food-1, 크루원 준호의 제출(완료)
  const d = createSeed(T0);
  const del = getDeliverable(d, 'deliverable-junho')!;

  it('제출한 본인·그 크루 크루장·담당 운영자만 볼 수 있다', () => {
    expect(canViewDeliverable(d, u(d, 'user-junho'), del)).toBe(true);
    expect(canViewDeliverable(d, u(d, 'user-jihun'), del)).toBe(true);
    expect(canViewDeliverable(d, u(d, 'user-seoyeon'), del)).toBe(true);
  });

  it('같은 크루의 다른 크루원, 다른 크루 크루장·크루원은 볼 수 없다', () => {
    expect(canViewDeliverable(d, u(d, 'user-minji'), del)).toBe(false);
    expect(canViewDeliverable(d, u(d, 'user-haneul'), del)).toBe(false);
    expect(canViewDeliverable(d, u(d, 'user-yujin'), del)).toBe(false);
    expect(canViewDeliverable(d, u(d, 'user-sora'), del)).toBe(false);
  });

  it('주소를 직접 바꿔 넣어도 다른 크루의 미션 상세·퀵 리뷰는 열리지 않는다', () => {
    const mission = { screen: 'mission', crewId: 'crew-food', missionId: 'mission-food-1' } as const;
    const review = { screen: 'review', crewId: 'crew-food', missionId: 'mission-food-1', memberId: 'user-junho' } as const;
    expect(canOpen(d, u(d, 'user-sora'), mission)).toBe(false);
    expect(canOpen(d, u(d, 'user-yujin'), mission)).toBe(false);
    expect(canOpen(d, u(d, 'user-yujin'), review)).toBe(false);
    expect(canOpen(d, u(d, 'user-minji'), review)).toBe(false);
    expect(canOpen(d, u(d, 'user-jihun'), review)).toBe(true);
  });
});

describe('B-10 비공개 질문은 작성자·그 크루 크루장·담당 운영자만 본다', () => {
  const d = createSeed(T0);
  const question = (isPrivate: boolean): CommunityPost => ({
    id: 'post-test-question',
    crewId: 'crew-food',
    kind: 'question',
    title: '편집 질문',
    body: '컷 길이를 어떻게 정하나요?',
    missionId: null,
    authorId: 'user-minji',
    createdAt: T0,
    private: isPrivate,
  });

  it('비공개: 작성자·크루장·담당 운영자만', () => {
    const p = question(true);
    expect(canViewPost(d, u(d, 'user-minji'), p)).toBe(true);
    expect(canViewPost(d, u(d, 'user-jihun'), p)).toBe(true);
    expect(canViewPost(d, u(d, 'user-seoyeon'), p)).toBe(true);
    expect(canViewPost(d, u(d, 'user-junho'), p)).toBe(false);
    expect(canViewPost(d, u(d, 'user-haneul'), p)).toBe(false);
    expect(canViewPost(d, u(d, 'user-yujin'), p)).toBe(false);
    expect(canViewPost(d, u(d, 'user-sora'), p)).toBe(false);
  });

  it('공개 질문은 같은 크루가 보고, 다른 크루는 보지 못한다', () => {
    const p = question(false);
    expect(canViewPost(d, u(d, 'user-junho'), p)).toBe(true);
    expect(canViewPost(d, u(d, 'user-sora'), p)).toBe(false);
  });
});

describe('상태 이름·문구 기준 (docs/product-rules.md, 2026-12-01 확정)', () => {
  it('제출 상태 4종의 이름과 순서', () => {
    // 2026-12-01 사용자 결정: '보완 요청' → 행동 '피드백 보내기', 상태 '피드백 도착' → 2026-12-07 '피드백' (내부 값 revision_requested는 그대로)
    expect(SUBMISSION_STATUSES.map((s) => STATUS_LABEL[s])).toEqual(['검토 대기', '피드백', '완료', '미제출']);
    expect(REVIEW_LABEL).toEqual({ completed: '완료', revision_requested: '피드백 보내기' });
  });
  it('제안 진행 상태 6종의 이름과 순서', () => {
    expect(PROPOSAL_STATUSES.map((s) => PROPOSAL_STATUS_LABEL[s])).toEqual(['제안 준비', '제안 전달', '협의 중', '진행 확정', '보류', '종료']);
  });
});

describe('B-11 광고 제안 내부 메모는 받는 사람 화면에 나오지 않는다', () => {
  // 받는 사람(크루원·크루장) 화면 코드. 내부 메모는 운영자 화면(features/offers/AdminOffers, features/overview)에서만 쓴다.
  // 응답 뒤 조건 잠김은 stage6b.test.ts '응답 전까지만 수정…'이 확인한다.
  const recipientScreens = import.meta.glob(['../features/my-proposals/*.tsx', '../features/offers/OfferBits.tsx'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;

  it('받는 사람 화면 파일을 찾는다', () => {
    expect(Object.keys(recipientScreens).length).toBeGreaterThanOrEqual(2);
  });

  it('받는 사람 화면 코드에 internalMemo 가 없다', () => {
    for (const [file, source] of Object.entries(recipientScreens)) {
      expect(source.includes('internalMemo'), file).toBe(false);
    }
  });
});
