/**
 * 구글 로그인 · 가입 · 승인 대기 · 크루 관리 (2026-12-02 결정, 사용자 확정 견본 15 · 2026-12-08).
 *
 * - 로그인은 구글 계정만. 시연판에는 서버가 없어 '시연용 구글 계정 고르기'로 흉내 낸다(실제 연결은 AX랩 서버).
 * - 누구나 구글로 가입할 수 있고, 가입하면 승인 대기. 운영자가 미리 등록한 이메일은 승인 없이 그 크루로 들어간다.
 * - 운영자가 승인할 때 크루·역할을 고른다. 크루마다 크루장은 1명(결정 1-2): 이미 있으면 막는다.
 * - 거절된 계정은 "이용할 수 없는 계정이에요" 안내만 본다(계정은 지우지 않음).
 * - 크루장 바꾸기·활동 종료 처리는 다음 단계(이번 범위 아님).
 */
import { FORM_ERROR, type CommandResult, type FieldErrors } from './commands';
import { getCrew, getUser } from './queries';
import { ROLE_LABEL, type AccountStatus, type AppData, type ID, type Instant, type Registration, type User } from './types';

export const ACCOUNT_ERR = {
  email: '이메일 주소를 확인해 주세요. 예: name@gmail.com',
  name: '이름을 적어 주세요.',
  nameLong: '이름은 20자 이내로 적어 주세요.',
  phone: '휴대폰 번호를 010-0000-0000 처럼 적어 주세요.',
  consent: '필수 항목에 동의해 주세요.',
  already: '이미 가입한 구글 계정이에요. 로그인해 주세요.',
  notAllowed: '이 일을 할 수 있는 계정이 아니에요.',
  notPending: '승인 대기 중인 계정이 아니에요. 화면을 새로 확인해 주세요.',
  crew: '크루를 고르세요.',
  role: '역할을 고르세요.',
  emails: '등록할 구글 이메일을 한 줄에 하나씩 적어 주세요.',
  leaderOne: '크루장은 한 번에 한 명만 등록할 수 있어요.',
  cancelJoined: '이미 가입한 계정은 등록을 취소할 수 없어요.',
} as const;

export const leaderTakenMessage = (name: string) => `이 크루에는 이미 크루장(${name})이 있어요. 크루원으로 승인하거나 다른 크루를 고르세요.`;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^01[016789]-?\d{3,4}-?\d{4}$/;

export const normEmail = (e: string) => e.trim().toLowerCase();
export const isEmail = (e: string) => EMAIL_RE.test(normEmail(e));

/** 칸이 없으면 이미 가입·승인된 계정(예전 데이터 포함) */
export function accountStatus(u: User): AccountStatus {
  return u.status ?? 'active';
}
export const isActiveAccount = (u: User | null | undefined): u is User => !!u && accountStatus(u) === 'active';
/** 머리줄·로그인 화면의 '지금 계정' 표시: 활동 중이면 역할, 아니면 상태 */
export function accountLabel(u: User): string {
  const st = accountStatus(u);
  return st === 'active' ? ROLE_LABEL[u.role] : st === 'ended' ? '활동 종료' : st === 'rejected' ? '이용 불가' : '승인 대기';
}

export function userByEmail(data: AppData, email: string): User | undefined {
  const e = normEmail(email);
  return data.users.find((u) => u.email && normEmail(u.email) === e);
}

export function activeRegistrations(data: AppData): Registration[] {
  return (data.registrations ?? []).filter((r) => !r.cancelledAt);
}

export function registrationFor(data: AppData, email: string): Registration | undefined {
  const e = normEmail(email);
  return activeRegistrations(data).find((r) => normEmail(r.email) === e);
}

/** 그 크루의 지금 크루장(가입·승인된 계정). 없으면 null */
export function crewLeader(data: AppData, crewId: ID): User | null {
  const crew = getCrew(data, crewId);
  const leader = crew && getUser(data, crew.leaderId);
  return leader && leader.role === 'leader' && isActiveAccount(leader) && leader.crewId === crewId ? leader : null;
}

/* ───────────────────────────── 구글로 계속하기 (시연용) */

export type GoogleOutcome =
  | { kind: 'login'; user: User }
  | { kind: 'finish'; email: string; registration?: Registration }
  | { kind: 'rejected' }
  | { kind: 'invalid' };

/**
 * 구글 계정을 골랐을 때 어디로 가는지. 데이터는 바꾸지 않는다.
 * 가입한 계정 → 로그인(승인 대기면 승인 대기 화면), 거절된 계정 → 안내, 처음 보는 이메일 → 가입 마무리.
 */
export function googleSignIn(data: AppData, email: string): GoogleOutcome {
  if (!isEmail(email)) return { kind: 'invalid' };
  const u = userByEmail(data, email);
  if (u) return accountStatus(u) === 'rejected' ? { kind: 'rejected' } : { kind: 'login', user: u };
  return { kind: 'finish', email: normEmail(email), registration: registrationFor(data, email) };
}

/** 시연용 구글 계정 고르기 창의 표 */
export type GoogleBadge = 'joined' | 'registered' | 'pending' | 'rejected' | 'ended';
export function googleBadge(data: AppData, email: string): GoogleBadge | null {
  const u = userByEmail(data, email);
  if (u) {
    const st = accountStatus(u);
    return st === 'active' ? 'joined' : st;
  }
  return registrationFor(data, email) ? 'registered' : null;
}

/* ───────────────────────────── 가입 마무리 */

export interface SignupInput {
  email: string;
  name: string;
  phone: string;
  age14: boolean;
  terms: boolean;
  privacy: boolean;
  /** 제출물 활용 동의 (필수, 2026-12-02 결정) */
  submissionUse: boolean;
}

export function validateSignup(input: SignupInput): FieldErrors {
  const errors: FieldErrors = {};
  const name = input.name.trim();
  if (!name) errors.name = ACCOUNT_ERR.name;
  else if ([...name].length > 20) errors.name = ACCOUNT_ERR.nameLong;
  if (!PHONE_RE.test(input.phone.trim())) errors.phone = ACCOUNT_ERR.phone;
  if (!input.age14 || !input.terms || !input.privacy || !input.submissionUse) errors.consents = ACCOUNT_ERR.consent;
  if (!isEmail(input.email)) errors[FORM_ERROR] = ACCOUNT_ERR.email;
  return errors;
}

/**
 * 가입 마무리 저장. 미리 등록된 이메일이면 바로 그 크루·역할로(승인 없이), 아니면 승인 대기.
 * 등록이 크루장인데 그 크루에 이미 크루장이 있으면 승인 대기로 둔다(운영자가 정리).
 */
export function completeSignup(data: AppData, input: SignupInput, now: Instant): CommandResult<User> {
  const errors = validateSignup(input);
  if (Object.keys(errors).length) return { ok: false, errors };
  if (userByEmail(data, input.email)) return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.already } };
  const seq = data.seq + 1;
  const id = `user-${seq}`;
  const reg = registrationFor(data, input.email);
  const crew = reg && getCrew(data, reg.crewId);
  const canJoin = !!reg && !!crew && (reg.role === 'member' || !crewLeader(data, reg.crewId));
  const base: User = {
    id,
    name: input.name.trim(),
    role: canJoin ? reg!.role : 'member',
    crewId: canJoin ? reg!.crewId : null,
    managedCrewIds: [],
    email: normEmail(input.email),
    phone: input.phone.trim(),
    status: canJoin ? 'active' : 'pending',
    signedUpAt: now,
    consentAt: now,
  };
  const crews = canJoin
    ? data.crews.map((c) =>
        c.id === reg!.crewId ? { ...c, memberIds: c.memberIds.includes(id) ? c.memberIds : [...c.memberIds, id], ...(reg!.role === 'leader' ? { leaderId: id } : {}) } : c,
      )
    : data.crews;
  return { ok: true, data: { ...data, seq, users: [...data.users, base], crews }, value: base };
}

/* ───────────────────────────── 운영자: 승인 대기 */

/** 승인 대기 계정 (가입한 순서) */
export function pendingSignups(data: AppData): User[] {
  return data.users.filter((u) => accountStatus(u) === 'pending').sort((a, b) => (a.signedUpAt ?? '').localeCompare(b.signedUpAt ?? ''));
}

export interface ApproveInput {
  crewId: ID | '';
  role: 'member' | 'leader' | '';
}

export function approveSignup(data: AppData, adminId: ID, userId: ID, input: ApproveInput, now: Instant): CommandResult<User> {
  const admin = getUser(data, adminId);
  if (!admin || admin.role !== 'admin' || !isActiveAccount(admin)) return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.notAllowed } };
  const target = getUser(data, userId);
  if (!target || accountStatus(target) !== 'pending') return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.notPending } };
  const errors: FieldErrors = {};
  if (!input.crewId) errors.crew = ACCOUNT_ERR.crew;
  else if (!admin.managedCrewIds.includes(input.crewId) || !getCrew(data, input.crewId)) errors.crew = ACCOUNT_ERR.notAllowed;
  if (!input.role) errors.role = ACCOUNT_ERR.role;
  if (input.crewId && input.role === 'leader') {
    const leader = crewLeader(data, input.crewId);
    if (leader) errors.role = leaderTakenMessage(leader.name);
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const crewId = input.crewId as ID;
  const role = input.role as 'member' | 'leader';
  const next: User = { ...target, role, crewId, status: 'active', approvedAt: now, approvedBy: adminId };
  const crews = data.crews.map((c) =>
    c.id === crewId ? { ...c, memberIds: c.memberIds.includes(userId) ? c.memberIds : [...c.memberIds, userId], ...(role === 'leader' ? { leaderId: userId } : {}) } : c,
  );
  return { ok: true, data: { ...data, users: data.users.map((u) => (u.id === userId ? next : u)), crews }, value: next };
}

export function rejectSignup(data: AppData, adminId: ID, userId: ID, now: Instant): CommandResult<User> {
  const admin = getUser(data, adminId);
  if (!admin || admin.role !== 'admin' || !isActiveAccount(admin)) return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.notAllowed } };
  const target = getUser(data, userId);
  if (!target || accountStatus(target) !== 'pending') return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.notPending } };
  const next: User = { ...target, status: 'rejected', rejectedAt: now, rejectedBy: adminId };
  return { ok: true, data: { ...data, users: data.users.map((u) => (u.id === userId ? next : u)) }, value: next };
}

/** 승인 안내('…크루에 승인됐어요')를 아직 보지 않았는가 */
export function hasUnseenApproval(u: User): boolean {
  return isActiveAccount(u) && !!u.approvedAt && !u.approvalSeenAt;
}

/** 승인 안내를 본 것으로 표시 (업무 기록이 아니라 조용히 저장) */
export function markApprovalSeen(data: AppData, userId: ID, now: Instant): AppData {
  return { ...data, users: data.users.map((u) => (u.id === userId && hasUnseenApproval(u) ? { ...u, approvalSeenAt: now } : u)) };
}

/* ───────────────────────────── 운영자: 미리 등록 */

export interface RegisterInput {
  emails: string;
  crewId: ID | '';
  role: 'member' | 'leader' | '';
}

/** 줄바꿈·쉼표로 나눈 이메일 (빈 줄 빼고, 같은 주소는 한 번) */
export function parseEmails(text: string): string[] {
  return [...new Set(text.split(/[\n,]+/).map(normEmail).filter(Boolean))];
}

export function registerEmails(data: AppData, adminId: ID, input: RegisterInput, now: Instant): CommandResult<Registration[]> {
  const admin = getUser(data, adminId);
  if (!admin || admin.role !== 'admin' || !isActiveAccount(admin)) return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.notAllowed } };
  const errors: FieldErrors = {};
  const emails = parseEmails(input.emails);
  if (emails.length === 0) errors.emails = ACCOUNT_ERR.emails;
  else {
    const bad = emails.filter((e) => !isEmail(e));
    const taken = emails.filter((e) => isEmail(e) && (userByEmail(data, e) || registrationFor(data, e)));
    if (bad.length) errors.emails = `이메일 형식이 아니에요: ${bad.join(', ')}`;
    else if (taken.length) errors.emails = `이미 가입했거나 등록된 이메일이에요: ${taken.join(', ')}`;
  }
  if (!input.crewId) errors.crew = ACCOUNT_ERR.crew;
  else if (!admin.managedCrewIds.includes(input.crewId) || !getCrew(data, input.crewId)) errors.crew = ACCOUNT_ERR.notAllowed;
  if (!input.role) errors.role = ACCOUNT_ERR.role;
  if (input.crewId && input.role === 'leader') {
    const leader = crewLeader(data, input.crewId);
    const waiting = activeRegistrations(data).find((r) => r.crewId === input.crewId && r.role === 'leader' && !userByEmail(data, r.email));
    if (leader) errors.role = leaderTakenMessage(leader.name);
    else if (waiting) errors.role = leaderTakenMessage(waiting.email);
    else if (emails.length > 1) errors.role = ACCOUNT_ERR.leaderOne;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  let seq = data.seq;
  const regs: Registration[] = emails.map((email) => ({
    id: `reg-${++seq}`,
    email,
    crewId: input.crewId as ID,
    role: input.role as 'member' | 'leader',
    createdAt: now,
    createdBy: adminId,
  }));
  return { ok: true, data: { ...data, seq, registrations: [...(data.registrations ?? []), ...regs] }, value: regs };
}

export function cancelRegistration(data: AppData, adminId: ID, regId: ID, now: Instant): CommandResult<Registration> {
  const admin = getUser(data, adminId);
  const reg = (data.registrations ?? []).find((r) => r.id === regId && !r.cancelledAt);
  if (!admin || admin.role !== 'admin' || !reg || !admin.managedCrewIds.includes(reg.crewId)) return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.notAllowed } };
  if (userByEmail(data, reg.email)) return { ok: false, errors: { [FORM_ERROR]: ACCOUNT_ERR.cancelJoined } };
  const next = { ...reg, cancelledAt: now };
  return { ok: true, data: { ...data, registrations: (data.registrations ?? []).map((r) => (r.id === regId ? next : r)) }, value: next };
}

/* ───────────────────────────── 운영자: 등록 목록 */

export interface AccountRow {
  key: string;
  email: string;
  crewId: ID | null;
  role: 'member' | 'leader' | null;
  status: 'joined' | 'waiting' | 'rejected' | 'ended';
  /** 가입 시각(가입 완료) · 등록 시각(가입 대기) · 거절 시각 */
  at?: Instant;
  name?: string;
  registrationId?: ID;
}

/** 담당 크루의 등록·가입 현황 + 거절한 계정. 최근 것이 위 */
export function accountRows(data: AppData, admin: User, crewId?: ID): AccountRow[] {
  const crews = new Set(crewId ? [crewId] : admin.managedCrewIds);
  const rows: AccountRow[] = [];
  const seen = new Set<string>();
  for (const r of activeRegistrations(data)) {
    if (!crews.has(r.crewId)) continue;
    const u = userByEmail(data, r.email);
    seen.add(normEmail(r.email));
    rows.push(
      u && accountStatus(u) === 'ended'
        ? { key: r.id, email: r.email, crewId: u.crewId, role: u.role === 'admin' ? null : u.role, status: 'ended', at: u.endedAt, name: u.name }
        : u && accountStatus(u) === 'active'
        ? { key: r.id, email: r.email, crewId: u.crewId, role: u.role === 'admin' ? null : u.role, status: 'joined', at: u.approvedAt ?? u.signedUpAt ?? r.createdAt, name: u.name }
        : { key: r.id, email: r.email, crewId: r.crewId, role: r.role, status: 'waiting', at: r.createdAt, registrationId: r.id },
    );
  }
  // 등록 없이 가입해 승인된 계정
  for (const u of data.users) {
    const st = accountStatus(u);
    if (!u.email || seen.has(normEmail(u.email)) || u.role === 'admin' || !u.crewId || !crews.has(u.crewId) || (st !== 'active' && st !== 'ended')) continue;
    rows.push(st === 'ended' ? { key: u.id, email: u.email, crewId: u.crewId, role: u.role, status: 'ended', at: u.endedAt, name: u.name } : { key: u.id, email: u.email, crewId: u.crewId, role: u.role, status: 'joined', at: u.approvedAt ?? u.signedUpAt, name: u.name });
  }
  if (!crewId) {
    for (const u of data.users) {
      if (accountStatus(u) !== 'rejected' || !u.email) continue;
      rows.push({ key: u.id, email: u.email, crewId: null, role: null, status: 'rejected', at: u.rejectedAt, name: u.name });
    }
  }
  return rows.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
}

/** 크루 관리 '안내 문구 복사' 내용 */
export function inviteText(data: AppData, row: AccountRow): string {
  const crew = getCrew(data, row.crewId);
  return `CREW ${crew?.name ?? ''} 크루에 등록됐어요. CREW에 접속해 이 구글 계정(${row.email})으로 로그인하세요.`;
}
