import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import type { CommandResult } from './commands';
import { pendingOfferCount } from './crewRoom';
import { forwardOffer, isStale, leaderHandling, offerOf, recommendMembers } from './offers';
import { opsAlerts } from './ops';
import { getUser } from './queries';
import type { AppData } from './types';

// 2026-12-07 견본 14: 크루장 제안은 '대신 응답' 없이 전달 기록·크루원 추천으로 처리 상태를 본다
const T0 = '2026-11-09T01:00:00.000Z';
const DAY = 86_400_000;
const at = (d: number) => new Date(new Date(T0).getTime() + d * DAY).toISOString();
const must = <T,>(r: CommandResult<T>) => {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
};
const u = (d: AppData, id: string) => getUser(d, id)!;
const leaderRec = (d: AppData) => d.offerRecipients.find((r) => u(d, r.userId).role === 'leader')!;

describe('크루장 제안: 대신 응답 없이 전달·추천으로 처리', () => {
  it('처음은 응답 대기(none) → 전달하면 forwarded → 추천하면 recommended (추천이 우선)', () => {
    let d = createSeed(T0);
    const rec = leaderRec(d);
    expect(leaderHandling(d, rec)).toBe('none');
    const memberId = d.users.find((x) => x.role === 'member' && x.crewId === u(d, rec.userId).crewId)!.id;
    d = must(forwardOffer(d, rec.userId, rec.offerId, [memberId], '카카오톡', '', at(1))).data;
    expect(leaderHandling(d, rec)).toBe('forwarded');
    d = must(recommendMembers(d, rec.userId, rec.offerId, [memberId], '경험 있음', at(1))).data;
    expect(leaderHandling(d, rec)).toBe('recommended');
  });
  it('크루원 받는 사람은 leaderHandling 이 null', () => {
    const d = createSeed(T0);
    const memberRec = d.offerRecipients.find((r) => u(d, r.userId).role === 'member')!;
    expect(leaderHandling(d, memberRec)).toBeNull();
  });
  it('2일 동안 전달·추천이 없으면 응답 없음, 추천하면 응답 없음에서 빠지고 처리 전 제안 숫자도 줄어든다', () => {
    let d = createSeed(T0);
    const rec = leaderRec(d);
    const offer = offerOf(d, rec.offerId)!;
    const late = new Date(new Date(offer.createdAt).getTime() + 3 * DAY).toISOString();
    expect(isStale(rec, offer, late, d)).toBe(true);
    const before = pendingOfferCount(d, u(d, rec.userId));
    const admin = d.users.find((x) => x.role === 'admin')!;
    const staleBefore = opsAlerts(d, admin, { crewIds: admin.managedCrewIds }, late).staleOffers;
    const memberId = d.users.find((x) => x.role === 'member' && x.crewId === u(d, rec.userId).crewId)!.id;
    d = must(recommendMembers(d, rec.userId, rec.offerId, [memberId], '경험 있음', late)).data;
    expect(isStale(rec, offer, late, d)).toBe(false);
    expect(pendingOfferCount(d, u(d, rec.userId))).toBe(before - 1);
    expect(opsAlerts(d, admin, { crewIds: admin.managedCrewIds }, late).staleOffers).toBe(staleBefore - 1);
  });
});
