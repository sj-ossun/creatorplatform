import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { canOpen } from '../state/routes';
import { accountLabel, accountRows, approveSignup, crewLeader } from './accounts';
import { authorLabel } from './board';
import type { CommandResult } from './commands';
import { leaderTodo } from './crewRoom';
import { createCrew, CREW_ERR, crewMemberRows, crewSummary, endMembership, restoreMembership } from './crews';
import { pendingTargets } from './nudge';
import { crewMembers, getCrew, getUser, nameOf } from './queries';
import type { AppData, Mission } from './types';

// 2026-12-08 견본 16: 크루 등록 · 활동 종료 · 다시 활동
const T0 = '2026-11-09T01:00:00.000Z';
const DAY = 86_400_000;
const at = (d: number) => new Date(new Date(T0).getTime() + d * DAY).toISOString();
const must = <T,>(r: CommandResult<T>) => {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
};
const ADMIN = 'user-seoyeon';
const input = (over: Partial<{ name: string; category: string; intro: string; keywords: string }> = {}) => ({ name: '영상 C', category: '여행', intro: '', keywords: '', ...over });

/** 마감 전 미션 하나를 더한다 (푸드 A, 민지·하늘 대상) */
function withFutureMission(d: AppData): AppData {
  const base = d.missions.find((m) => m.crewId === 'crew-food')!;
  const m: Mission = { ...base, id: 'mission-future', dueAt: at(5), targetIds: ['user-minji', 'user-haneul'] };
  return { ...d, missions: [...d.missions, m] };
}

describe('크루 등록', () => {
  it('이름·카테고리를 확인하고, 크루장 미정으로 만들어 등록한 관리자의 담당 크루가 됨', () => {
    const d = createSeed(T0);
    expect(createCrew(d, 'user-jihun', input(), T0).ok).toBe(false);
    const bad = createCrew(d, ADMIN, input({ name: ' ', category: '' }), T0);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(['category', 'name']);
    const dup = createCrew(d, ADMIN, input({ name: '푸드 A' }), T0);
    expect(!dup.ok && dup.errors.name).toBe(CREW_ERR.nameTaken);
    expect(createCrew(d, ADMIN, input({ name: '가'.repeat(21) }), T0).ok).toBe(false);
    expect(createCrew(d, ADMIN, input({ keywords: 'a, b, c, d' }), T0).ok).toBe(false);

    const r = must(createCrew(d, ADMIN, input({ intro: '주말 근교 여행', keywords: '브이로그, 근교' }), T0));
    expect(r.value).toMatchObject({ name: '영상 C', leaderId: '', memberIds: [], category: '여행', intro: '주말 근교 여행', keywords: ['브이로그', '근교'], createdBy: ADMIN });
    expect(getUser(r.data, ADMIN)!.managedCrewIds).toContain(r.value.id);
    expect(crewSummary(r.data, r.value)).toEqual({ leaderName: null, members: 0, ended: 0 });
    expect(crewLeader(r.data, r.value.id)).toBeNull();
    // 새 크루에 크루장으로 승인할 수 있다
    const a = must(approveSignup(r.data, ADMIN, 'user-hayun', { crewId: r.value.id, role: 'leader' }, T0));
    expect(getCrew(a.data, r.value.id)!.leaderId).toBe('user-hayun');
    expect(crewSummary(a.data, getCrew(a.data, r.value.id)!).leaderName).toBe('하윤');
  });
});

describe('활동 종료 · 다시 활동', () => {
  it('크루원만 종료할 수 있고 사유가 필요함. 크루장은 막힘', () => {
    const d = createSeed(T0);
    expect(endMembership(d, ADMIN, 'user-jihun', { reason: 'self', memo: '' }, T0).ok).toBe(false);
    expect(endMembership(d, 'user-jihun', 'user-minji', { reason: 'self', memo: '' }, T0).ok).toBe(false);
    const noReason = endMembership(d, ADMIN, 'user-minji', { reason: '', memo: '' }, T0);
    expect(!noReason.ok && noReason.errors.reason).toBe(CREW_ERR.reason);
    expect(endMembership(d, ADMIN, 'user-minji', { reason: 'other', memo: 'x'.repeat(101) }, T0).ok).toBe(false);
  });

  it('종료하면 구성원·마감 전 미션 대상·미제출·크루장 할 일에서 빠지고 홈만 열림. 기록과 이름은 남음', () => {
    const d0 = withFutureMission(createSeed(T0));
    const before = leaderTodo(d0, 'crew-food', T0).unsubmitted.filter((x) => x.memberId === 'user-minji').length;
    expect(before).toBeGreaterThan(0);
    const r = must(endMembership(d0, ADMIN, 'user-minji', { reason: 'self', memo: '12/8 카톡으로 요청' }, T0));
    const d = r.data;
    const minji = getUser(d, 'user-minji')!;
    expect(minji).toMatchObject({ status: 'ended', endReason: 'self', endMemo: '12/8 카톡으로 요청', endedBy: ADMIN, crewId: 'crew-food', role: 'member' });
    expect(minji.endedMissionIds).toEqual(['mission-future']);
    expect(crewMembers(d, 'crew-food').map((u) => u.id)).not.toContain('user-minji');
    expect(d.missions.find((m) => m.id === 'mission-future')!.targetIds).toEqual(['user-haneul']);
    expect(leaderTodo(d, 'crew-food', T0).unsubmitted.some((x) => x.memberId === 'user-minji')).toBe(false);
    for (const m of d.missions) expect(pendingTargets(d, m)).not.toContain('user-minji');
    expect(canOpen(d, minji, { screen: 'home' })).toBe(true);
    expect(canOpen(d, minji, { screen: 'board' })).toBe(false);
    expect(accountLabel(minji)).toBe('활동 종료');
    expect(nameOf(d, 'user-minji')).toBe('민지 (활동 종료)');
    expect(authorLabel(d, 'user-minji')).toContain('(활동 종료)');
    // 마감 지난 미션은 대상에 남는다(예전 기록)
    expect(d.missions.filter((m) => m.dueAt <= T0 && d0.missions.find((x) => x.id === m.id)!.targetIds.includes('user-minji')).every((m) => m.targetIds.includes('user-minji'))).toBe(true);
    const rows = crewMemberRows(d, 'crew-food');
    expect(rows.ended.map((x) => x.user.id)).toEqual(['user-minji']);
    expect(rows.active[0].user.id).toBe('user-jihun');
    expect(accountRows(d, getUser(d, ADMIN)!).find((x) => x.email === 'minji.creator@gmail.com')).toMatchObject({ status: 'ended', at: T0 });
  });

  it('다시 활동하면 같은 크루·역할로 돌아오고 빠졌던 미션 대상도 되돌아옴', () => {
    const d0 = withFutureMission(createSeed(T0));
    const ended = must(endMembership(d0, ADMIN, 'user-minji', { reason: 'inactive', memo: '' }, T0)).data;
    expect(restoreMembership(d0, ADMIN, 'user-minji').ok).toBe(false);
    const d = must(restoreMembership(ended, ADMIN, 'user-minji')).data;
    const minji = getUser(d, 'user-minji')!;
    expect(minji.status).toBe('active');
    expect(minji.endedAt).toBeUndefined();
    expect(crewMembers(d, 'crew-food').map((u) => u.id)).toContain('user-minji');
    expect(d.missions.find((m) => m.id === 'mission-future')!.targetIds).toEqual(['user-haneul', 'user-minji']);
    expect(nameOf(d, 'user-minji')).toBe('민지');
  });
});
