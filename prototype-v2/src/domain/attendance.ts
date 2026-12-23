/**
 * 견본 21: 크루방 크루장 화면 (출석 · 크루원 카드 · 이번 주 진행 상황 · 주차별 미션).
 * 출석은 그 크루의 크루장만 남기고 고친다. 크루원 화면에는 보이지 않는다.
 */
import { FORM_ERROR, type CommandResult, type FieldErrors } from './commands';
import { currentWeek, kstWeekStart, missionWeek, PROGRAM_WEEKS, programOf, weekRange } from './program';
import { crewMembers, getUser, statusOf } from './queries';
import type { SubmissionStatus } from './status';
import { isValidDay, todayKst } from './time';
import type { AppData, AttendanceRecord, ID, Instant, Mission, User } from './types';

export const ATTENDANCE_ERR = {
  notAllowed: '이 크루의 크루장만 출석을 남길 수 있어요.',
  week: '주차를 다시 골라 주세요.',
  future: '아직 오지 않은 주차예요.',
  marks: '모든 크루원의 참석·불참을 골라 주세요.',
  day: '모임 날짜를 다시 골라 주세요.',
} as const;

export function attendanceOf(data: AppData, crewId: ID): AttendanceRecord[] {
  return (data.attendance ?? []).filter((a) => a.crewId === crewId).sort((a, b) => a.week - b.week);
}

export interface AttendanceInput {
  week: number;
  meetingOn: string;
  marks: Record<ID, 'present' | 'absent' | ''>;
}

export function saveAttendance(data: AppData, actorId: ID, crewId: ID, input: AttendanceInput, now: Instant): CommandResult<AttendanceRecord> {
  const actor = getUser(data, actorId);
  const program = programOf(data, crewId);
  if (!actor || actor.role !== 'leader' || actor.crewId !== crewId || !program) return { ok: false, errors: { [FORM_ERROR]: ATTENDANCE_ERR.notAllowed } };
  const errors: FieldErrors = {};
  if (!Number.isInteger(input.week) || input.week < 1 || input.week > PROGRAM_WEEKS) errors.week = ATTENDANCE_ERR.week;
  else if (input.week > currentWeek(program, now)) errors.week = ATTENDANCE_ERR.future;
  if (input.meetingOn && !isValidDay(input.meetingOn)) errors.meetingOn = ATTENDANCE_ERR.day;
  const members = crewMembers(data, crewId).filter((m) => m.role === 'member');
  if (members.some((m) => !input.marks[m.id])) errors.marks = ATTENDANCE_ERR.marks;
  if (Object.keys(errors).length) return { ok: false, errors };
  const marks = Object.fromEntries(members.map((m) => [m.id, input.marks[m.id] as 'present' | 'absent']));
  const list = data.attendance ?? [];
  const old = list.find((a) => a.crewId === crewId && a.week === input.week);
  const seq = old ? data.seq : data.seq + 1;
  const rec: AttendanceRecord = { id: old?.id ?? `attendance-${seq}`, crewId, week: input.week, ...(input.meetingOn ? { meetingOn: input.meetingOn } : {}), marks, updatedBy: actorId, updatedAt: now };
  return { ok: true, data: { ...data, seq, attendance: old ? list.map((a) => (a.id === old.id ? rec : a)) : [...list, rec] }, value: rec };
}

export type WeekState = 'done' | 'wait' | 'revision' | 'miss' | 'none';
export const WEEK_STATE_LABEL: Record<WeekState, string> = {
  done: '이번 주 제출 · 완료',
  wait: '이번 주 제출 · 검토 대기',
  revision: '이번 주 제출 · 피드백 받음',
  miss: '이번 주 미제출',
  none: '이번 주 미션 없음',
};

function thisWeekMissions(data: AppData, crewId: ID, now: Instant): Mission[] {
  const start = kstWeekStart(now);
  const end = new Date(new Date(start).getTime() + 7 * 86_400_000).toISOString();
  return data.missions.filter((m) => m.crewId === crewId && m.dueAt >= start && m.dueAt < end && (!m.startsAt || m.startsAt <= now));
}

function weekStateOf(data: AppData, missions: Mission[], memberId: ID): WeekState {
  const mine = missions.filter((m) => m.targetIds.includes(memberId));
  if (!mine.length) return 'none';
  const st: SubmissionStatus[] = mine.map((m) => statusOf(data, m.id, memberId));
  if (st.includes('not_submitted')) return 'miss';
  if (st.includes('pending_review')) return 'wait';
  if (st.includes('revision_requested')) return 'revision';
  return 'done';
}

export interface MemberCard {
  member: User;
  attended: number;
  recorded: number;
  offers: number;
  submissions: number;
  week: WeekState;
}

export function memberCards(data: AppData, crewId: ID, now: Instant): MemberCard[] {
  const att = attendanceOf(data, crewId);
  const missions = thisWeekMissions(data, crewId, now);
  const crewMissionIds = new Set(data.missions.filter((m) => m.crewId === crewId).map((m) => m.id));
  return crewMembers(data, crewId)
    .filter((m) => m.role === 'member')
    .map((member) => {
      const rows = att.filter((a) => a.marks[member.id]);
      return {
        member,
        attended: rows.filter((a) => a.marks[member.id] === 'present').length,
        recorded: rows.length,
        offers: data.offerRecipients.filter((r) => r.userId === member.id).length,
        submissions: data.deliverables.filter((d) => d.memberId === member.id && crewMissionIds.has(d.missionId)).length,
        week: weekStateOf(data, missions, member.id),
      };
    });
}

export interface WeekProgress {
  week: number;
  start: Instant;
  end: Instant;
  missions: Mission[];
  submitted: User[];
  missing: User[];
}

export function weekProgress(data: AppData, crewId: ID, now: Instant): WeekProgress | null {
  const program = programOf(data, crewId);
  if (!program) return null;
  const week = currentWeek(program, now);
  const missions = thisWeekMissions(data, crewId, now);
  const submitted: User[] = [];
  const missing: User[] = [];
  for (const m of crewMembers(data, crewId).filter((u) => u.role === 'member')) {
    const s = weekStateOf(data, missions, m.id);
    if (s === 'none') continue;
    (s === 'miss' ? missing : submitted).push(m);
  }
  return { week, ...weekRange(program, week), missions, submitted, missing };
}

/** 주차별 미션: 현재 주차부터 거꾸로 1주차까지. 미션 없는 주도 한 줄 */
export function weeklyMissions(data: AppData, crewId: ID, now: Instant): { week: number; missions: Mission[]; current: boolean }[] {
  const program = programOf(data, crewId);
  if (!program) return [];
  const cur = currentWeek(program, now);
  const all = data.missions.filter((m) => m.crewId === crewId && (!m.startsAt || m.startsAt <= now));
  const rows = [];
  for (let w = cur; w >= 1; w--) rows.push({ week: w, missions: all.filter((m) => missionWeek(program, m) === w), current: w === cur });
  return rows;
}

/** 예시 출석: 지난 주차들 (시연용) */
export function demoAttendance(data: AppData, now: Instant): AttendanceRecord[] {
  const program = programOf(data, 'crew-food');
  const crew = data.crews.find((c) => c.id === 'crew-food');
  if (!program || !crew) return [];
  const cur = currentWeek(program, now);
  const pattern: Record<string, ('present' | 'absent')[]> = {
    'user-minji': ['present', 'present', 'absent', 'present'],
    'user-junho': ['present', 'present', 'present', 'present'],
    'user-haneul': ['present', 'absent', 'absent', 'present'],
  };
  const out: AttendanceRecord[] = [];
  for (let w = 1; w < cur && w <= 4; w++) {
    const marks: Record<ID, 'present' | 'absent'> = {};
    for (const id of crew.memberIds) if (pattern[id]) marks[id] = pattern[id][w - 1];
    out.push({ id: `attendance-demo-${w}`, crewId: 'crew-food', week: w, meetingOn: todayKst(weekRange(program, w).start), marks, updatedBy: crew.leaderId, updatedAt: now, demo: true });
  }
  return out;
}
