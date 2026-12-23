import { FORM_ERROR, type CommandResult } from './commands';
import { currentWeek, kstWeekStart, programOf, PROGRAM_WEEKS, weekRange } from './program';
import { crewMembers, getUser, statusOf } from './queries';
import { isValidDay, toKstLocal } from './time';
import type { AppData, CalendarEvent, CalendarVisibility, ID, Instant, User } from './types';

/**
 * 크루 일정 (견본 20, 사용자 승인 2026-12-18).
 * 공개 범위: 전체 공개(그 크루 크루장·크루원 + 담당 관리자) · 관리자만(담당 관리자끼리) · 나만 보기(쓴 사람만).
 * 크루장은 전체 공개·나만 보기로 쓸 수 있고, 관리자는 관리자만도 쓸 수 있다. 크루원은 보기만 한다.
 * 미션 마감일은 따로 저장하지 않고 미션에서 계산해 넣는다.
 */
export const CALENDAR_ERR = {
  notAllowed: '이 크루에 일정을 추가할 수 없어요.',
  title: '일정 이름을 적어 주세요.',
  titleLong: '일정 이름은 40자까지 적을 수 있어요.',
  day: '날짜를 골라 주세요.',
  time: '시간은 00:00 ~ 23:59 사이로 골라 주세요.',
  visibility: '고를 수 없는 공개 범위예요.',
  notFound: '일정을 찾을 수 없어요.',
  notAuthor: '내가 쓴 일정만 고칠 수 있어요.',
} as const;

export const VISIBILITY_LABEL: Record<CalendarVisibility, string> = { crew: '전체 공개', admin: '관리자만', private: '나만 보기' };

/** 이 사람이 그 크루 일정에 쓸 수 있는 공개 범위 (크루원·다른 크루는 빈 목록) */
export function calendarVisibilitiesFor(user: User, crewId: ID): CalendarVisibility[] {
  if (user.role === 'leader' && user.crewId === crewId) return ['crew', 'private'];
  if (user.role === 'admin' && user.managedCrewIds.includes(crewId)) return ['crew', 'admin', 'private'];
  return [];
}

/** 그 크루 일정을 볼 수 있는 사람인가 (크루 구성원 또는 담당 관리자) */
function inCrew(user: User, crewId: ID): boolean {
  return user.role === 'admin' ? user.managedCrewIds.includes(crewId) : user.crewId === crewId;
}

export function canSeeCalendarEvent(user: User, e: CalendarEvent): boolean {
  if (!inCrew(user, e.crewId)) return false;
  if (e.visibility === 'private') return e.authorId === user.id;
  if (e.visibility === 'admin') return user.role === 'admin';
  return true;
}

export interface CalendarEventInput {
  crewId: ID;
  title: string;
  day: string;
  time?: string;
  visibility: CalendarVisibility;
}

/** 일정 이름·날짜·시간·공개 범위 확인 (추가·편집 공통) */
function checkEventInput(input: CalendarEventInput, allowed: CalendarVisibility[]): { errors: Record<string, string>; title: string; time?: string } {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  if (!title) errors.title = CALENDAR_ERR.title;
  else if (title.length > 40) errors.title = CALENDAR_ERR.titleLong;
  if (!isValidDay(input.day)) errors.day = CALENDAR_ERR.day;
  const time = input.time?.trim() || undefined;
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.time = CALENDAR_ERR.time;
  if (!allowed.includes(input.visibility)) errors.visibility = CALENDAR_ERR.visibility;
  return { errors, title, time };
}

/** 이 사람이 이 일정을 고칠 수 있나: 쓴 사람이고, 지금도 그 크루에 일정을 쓸 수 있을 때 */
export function canEditCalendarEvent(user: User, e: CalendarEvent): boolean {
  return e.authorId === user.id && calendarVisibilitiesFor(user, e.crewId).length > 0;
}

/** 견본 21 8차: 일정 편집. 쓴 사람만 고칠 수 있다. 미션 마감은 미션에서 고친다 */
export function updateCalendarEvent(data: AppData, actorId: ID, input: Omit<CalendarEventInput, 'crewId'> & { id: ID }, now: Instant): CommandResult<CalendarEvent> {
  const actor = getUser(data, actorId);
  const before = (data.calendarEvents ?? []).find((e) => e.id === input.id);
  if (!before) return { ok: false, errors: { [FORM_ERROR]: CALENDAR_ERR.notFound } };
  if (!actor || !canEditCalendarEvent(actor, before)) return { ok: false, errors: { [FORM_ERROR]: CALENDAR_ERR.notAuthor } };
  const { errors, title, time } = checkEventInput({ ...input, crewId: before.crewId }, calendarVisibilitiesFor(actor, before.crewId));
  if (Object.keys(errors).length) return { ok: false, errors };
  const { time: _old, ...rest } = before;
  const updated: CalendarEvent = { ...rest, title, day: input.day, ...(time ? { time } : {}), visibility: input.visibility, updatedAt: now };
  return { ok: true, data: { ...data, calendarEvents: (data.calendarEvents ?? []).map((e) => (e.id === before.id ? updated : e)) }, value: updated };
}

export function addCalendarEvent(data: AppData, actorId: ID, input: CalendarEventInput, now: Instant): CommandResult<CalendarEvent> {
  const actor = getUser(data, actorId);
  const allowed = actor ? calendarVisibilitiesFor(actor, input.crewId) : [];
  if (!actor || allowed.length === 0) return { ok: false, errors: { [FORM_ERROR]: CALENDAR_ERR.notAllowed } };
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  if (!title) errors.title = CALENDAR_ERR.title;
  else if (title.length > 40) errors.title = CALENDAR_ERR.titleLong;
  if (!isValidDay(input.day)) errors.day = CALENDAR_ERR.day;
  const time = input.time?.trim() || undefined;
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.time = CALENDAR_ERR.time;
  if (!allowed.includes(input.visibility)) errors.visibility = CALENDAR_ERR.visibility;
  if (Object.keys(errors).length) return { ok: false, errors };
  const seq = data.seq + 1;
  const created: CalendarEvent = {
    id: `calendar-${seq}`,
    crewId: input.crewId,
    title,
    day: input.day,
    ...(time ? { time } : {}),
    visibility: input.visibility,
    authorId: actorId,
    createdAt: now,
  };
  return { ok: true, data: { ...data, seq, calendarEvents: [...(data.calendarEvents ?? []), created] }, value: created };
}

/** 달력 한 칸에 보여줄 일정: 저장된 일정 또는 미션 마감 */
export interface CalendarItem {
  id: string;
  kind: CalendarVisibility | 'due';
  title: string;
  day: string;
  time?: string;
  missionId?: ID;
  demo?: boolean;
  /** 이 사람이 고칠 수 있는 일정 (내가 쓴 일정) */
  editable?: boolean;
}

/** 그 사람이 볼 수 있는 크루 일정 + 미션 마감. 날짜·시간 순 */
export function calendarItems(data: AppData, user: User, crewId: ID, now: Instant): CalendarItem[] {
  if (!inCrew(user, crewId)) return [];
  const events: CalendarItem[] = (data.calendarEvents ?? [])
    .filter((e) => e.crewId === crewId && canSeeCalendarEvent(user, e))
    .map((e) => ({ id: e.id, kind: e.visibility, title: e.title, day: e.day, ...(e.time ? { time: e.time } : {}), ...(e.demo ? { demo: true } : {}), ...(canEditCalendarEvent(user, e) ? { editable: true } : {}) }));
  // 크루원은 자기에게 배정되고 시작된 미션만, 크루장·관리자는 크루 미션 전체
  const dues: CalendarItem[] = data.missions
    .filter((m) => m.crewId === crewId && (user.role !== 'member' || (m.targetIds.includes(user.id) && (!m.startsAt || m.startsAt <= now))))
    .map((m) => {
      const local = toKstLocal(m.dueAt);
      return { id: `due-${m.id}`, kind: 'due' as const, title: m.title, day: local.slice(0, 10), time: local.slice(11, 16), missionId: m.id };
    });
  return [...events, ...dues].sort((a, b) => (a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? '')));
}

/** 크루장 홈 '현재 주차' 칸: N주차 + 그 주 기간(월~일) */
export function leaderWeekCard(data: AppData, crewId: ID | null, now: Instant): { week: number; total: number; start: Instant; end: Instant } | null {
  const program = crewId ? programOf(data, crewId) : null;
  if (!program) return null;
  const week = currentWeek(program, now);
  return { week, total: PROGRAM_WEEKS, ...weekRange(program, week) };
}

/**
 * 크루장 홈 '이번 주 제출' 칸: 이번 주(월요일 0시 ~ 일요일)에 마감인 미션을 받은 크루원 중
 * 그 미션을 모두 낸 사람 수. 이번 주 마감 미션이 없으면 total 0.
 */
export function weekSubmission(data: AppData, crewId: ID | null, now: Instant): { submitted: number; total: number } {
  if (!crewId) return { submitted: 0, total: 0 };
  const start = kstWeekStart(now);
  const end = new Date(new Date(start).getTime() + 7 * 86_400_000).toISOString();
  const missions = data.missions.filter((m) => m.crewId === crewId && m.dueAt >= start && m.dueAt < end && (!m.startsAt || m.startsAt <= now));
  let submitted = 0;
  let total = 0;
  for (const member of crewMembers(data, crewId)) {
    const mine = missions.filter((m) => m.targetIds.includes(member.id));
    if (!mine.length) continue;
    total += 1;
    if (mine.every((m) => statusOf(data, m.id, member.id) !== 'not_submitted')) submitted += 1;
  }
  return { submitted, total };
}
