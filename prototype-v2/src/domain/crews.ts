/**
 * 크루 관리 (2026-12-08 사용자 확정 견본 16): 크루 등록 · 구성원 활동 종료 · 다시 활동.
 * - 크루 등록: 담당 관리자가 이름·카테고리·소개(선택)·키워드(선택)로 만든다. 크루장은 나중에(승인·미리 등록)
 *   정하므로 leaderId 는 '' 로 둔다. 등록한 관리자의 담당 크루에 바로 들어간다.
 * - 활동 종료(결정표 2-9): 크루원만. 크루 구성원 목록·마감 전 미션 대상에서 빠지고 화면을 쓸 수 없다.
 *   제출·피드백·글은 지우지 않는다. 사유·메모는 운영자만 본다. 크루장은 '크루장 바꾸기'(다음 단계) 전에는 못 뺀다.
 */
import { FORM_ERROR, type CommandResult, type FieldErrors } from './commands';
import { CREW_CATEGORIES, CREW_INTRO_MAX, CREW_KEYWORD_LEN, CREW_KEYWORD_MAX, CREW_NAME_MAX, CREW_PROFILE_ERR, parseKeywords } from './crewProfile';
import { accountStatus } from './accounts';
import { getCrew, getUser } from './queries';
import type { AppData, Crew, EndReason, ID, Instant, User } from './types';

export const CREW_ERR = {
  notAllowed: '이 일을 할 수 있는 계정이 아니에요.',
  nameTaken: '같은 이름의 크루가 있어요. 다른 이름을 적어 주세요.',
  reason: '사유를 고르세요.',
  memoLong: '메모는 100자 이내로 적어 주세요.',
  notMember: '활동 중인 크루원만 활동 종료할 수 있어요.',
  leader: '크루장은 활동 종료할 수 없어요. 크루장 바꾸기는 다음 단계예요.',
  notEnded: '활동 종료된 크루원이 아니에요.',
} as const;

export const END_MEMO_MAX = 100;

export interface CrewInput {
  name: string;
  category: string;
  intro: string;
  keywords: string;
}

function asAdmin(data: AppData, adminId: ID): User | null {
  const a = getUser(data, adminId);
  return a && a.role === 'admin' && accountStatus(a) === 'active' ? a : null;
}

export function createCrew(data: AppData, adminId: ID, input: CrewInput, now: Instant): CommandResult<Crew> {
  const admin = asAdmin(data, adminId);
  if (!admin) return { ok: false, errors: { [FORM_ERROR]: CREW_ERR.notAllowed } };
  const errors: FieldErrors = {};
  const name = input.name.trim();
  const intro = input.intro.trim();
  const keywords = parseKeywords(input.keywords);
  if (!name) errors.name = CREW_PROFILE_ERR.name;
  else if ([...name].length > CREW_NAME_MAX) errors.name = CREW_PROFILE_ERR.nameLong;
  else if (data.crews.some((c) => c.name.trim() === name)) errors.name = CREW_ERR.nameTaken;
  if (!CREW_CATEGORIES.includes(input.category)) errors.category = CREW_PROFILE_ERR.category;
  if (intro.length > CREW_INTRO_MAX) errors.intro = CREW_PROFILE_ERR.introLong;
  if (keywords.length > CREW_KEYWORD_MAX) errors.keywords = CREW_PROFILE_ERR.keywordsMany;
  else if (keywords.some((k) => k.length > CREW_KEYWORD_LEN)) errors.keywords = CREW_PROFILE_ERR.keywordLong;
  if (Object.keys(errors).length) return { ok: false, errors };
  const seq = data.seq + 1;
  const crew: Crew = { id: `crew-${seq}`, name, leaderId: '', memberIds: [], category: input.category, ...(intro ? { intro } : {}), keywords, createdAt: now, createdBy: adminId };
  const users = data.users.map((u) => (u.id === adminId ? { ...u, managedCrewIds: [...u.managedCrewIds, crew.id] } : u));
  return { ok: true, data: { ...data, seq, crews: [...data.crews, crew], users }, value: crew };
}

export interface EndInput {
  reason: EndReason | '';
  memo: string;
}

/** 활동 종료: 마감 전이고 아직 내지 않은 미션 대상에서 빼고(되돌릴 수 있게 기록), 크루 구성원 목록에서 뺀다 */
export function endMembership(data: AppData, adminId: ID, userId: ID, input: EndInput, now: Instant): CommandResult<User> {
  const admin = asAdmin(data, adminId);
  const target = getUser(data, userId);
  if (!admin || !target || !target.crewId || !admin.managedCrewIds.includes(target.crewId)) return { ok: false, errors: { [FORM_ERROR]: CREW_ERR.notAllowed } };
  if (target.role === 'leader') return { ok: false, errors: { [FORM_ERROR]: CREW_ERR.leader } };
  if (target.role !== 'member' || accountStatus(target) !== 'active') return { ok: false, errors: { [FORM_ERROR]: CREW_ERR.notMember } };
  const errors: FieldErrors = {};
  if (!input.reason) errors.reason = CREW_ERR.reason;
  const memo = input.memo.trim();
  if (memo.length > END_MEMO_MAX) errors.memo = CREW_ERR.memoLong;
  if (Object.keys(errors).length) return { ok: false, errors };
  const submitted = (missionId: ID) => data.deliverables.some((d) => d.missionId === missionId && d.memberId === userId);
  const removed = data.missions.filter((m) => m.targetIds.includes(userId) && m.dueAt > now && !submitted(m.id)).map((m) => m.id);
  const next: User = { ...target, status: 'ended', endedAt: now, endedBy: adminId, endReason: input.reason as EndReason, ...(memo ? { endMemo: memo } : {}), endedMissionIds: removed };
  return {
    ok: true,
    data: {
      ...data,
      users: data.users.map((u) => (u.id === userId ? next : u)),
      crews: data.crews.map((c) => (c.id === target.crewId ? { ...c, memberIds: c.memberIds.filter((id) => id !== userId) } : c)),
      missions: data.missions.map((m) => (removed.includes(m.id) ? { ...m, targetIds: m.targetIds.filter((id) => id !== userId) } : m)),
    },
    value: next,
  };
}

/** 다시 활동: 같은 크루·같은 역할로 돌아오고, 종료 때 뺀 미션 대상도 되돌린다 */
export function restoreMembership(data: AppData, adminId: ID, userId: ID): CommandResult<User> {
  const admin = asAdmin(data, adminId);
  const target = getUser(data, userId);
  if (!admin || !target || !target.crewId || !admin.managedCrewIds.includes(target.crewId)) return { ok: false, errors: { [FORM_ERROR]: CREW_ERR.notAllowed } };
  if (accountStatus(target) !== 'ended') return { ok: false, errors: { [FORM_ERROR]: CREW_ERR.notEnded } };
  const back = target.endedMissionIds ?? [];
  const next: User = { ...target, status: 'active' };
  delete next.endedAt;
  delete next.endedBy;
  delete next.endReason;
  delete next.endMemo;
  delete next.endedMissionIds;
  return {
    ok: true,
    data: {
      ...data,
      users: data.users.map((u) => (u.id === userId ? next : u)),
      crews: data.crews.map((c) => (c.id === target.crewId && !c.memberIds.includes(userId) ? { ...c, memberIds: [...c.memberIds, userId] } : c)),
      missions: data.missions.map((m) => (back.includes(m.id) && !m.targetIds.includes(userId) ? { ...m, targetIds: [...m.targetIds, userId] } : m)),
    },
    value: next,
  };
}

export interface MemberRow {
  user: User;
  /** 함께한 날: 승인·가입 시각, 예전 예시 계정은 크루 등록 시각 */
  joinedAt?: Instant;
}

/** 크루 상세 구성원: 크루장 → 활동 중 크루원 → 활동 종료(최근 종료 먼저) */
export function crewMemberRows(data: AppData, crewId: ID): { active: MemberRow[]; ended: MemberRow[] } {
  const crew = getCrew(data, crewId);
  if (!crew) return { active: [], ended: [] };
  // 예전 예시 계정은 승인 기록이 없어 미리 등록 시각을 쓴다
  const regAt = (u: User) => (u.email ? (data.registrations ?? []).find((r) => r.email.toLowerCase() === u.email!.toLowerCase())?.createdAt : undefined);
  const joined = (u: User) => u.approvedAt ?? u.signedUpAt ?? regAt(u) ?? crew.createdAt;
  const leader = getUser(data, crew.leaderId);
  const active: MemberRow[] = [];
  if (leader && accountStatus(leader) === 'active') active.push({ user: leader, joinedAt: joined(leader) });
  for (const id of crew.memberIds) {
    const u = getUser(data, id);
    if (u && u.role === 'member' && accountStatus(u) === 'active') active.push({ user: u, joinedAt: joined(u) });
  }
  const ended = data.users
    .filter((u) => u.crewId === crewId && accountStatus(u) === 'ended')
    .sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? ''))
    .map((u) => ({ user: u, joinedAt: joined(u) }));
  return { active, ended };
}

/** 크루 목록 한 줄 요약 */
export function crewSummary(data: AppData, crew: Crew): { leaderName: string | null; members: number; ended: number } {
  const rows = crewMemberRows(data, crew.id);
  const leader = getUser(data, crew.leaderId);
  return { leaderName: leader && accountStatus(leader) === 'active' ? leader.name : null, members: rows.active.filter((r) => r.user.role === 'member').length, ended: rows.ended.length };
}
