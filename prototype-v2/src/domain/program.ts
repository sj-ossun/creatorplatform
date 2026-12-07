import { missionsAssignedTo, statusOf } from './queries';
import type { AppData, CrewProgram, ID, Instant, Mission, ProgramWeek, User } from './types';
import type { SubmissionStatus } from './status';

/**
 * 크루 프로그램 8주 (사용자 확정 견본 2026-11-23). 주차는 한국 시간 월요일 0시에 시작한다.
 * 미션은 마감 일시가 들어 있는 주차에 속한다 (미션에 주차 칸을 따로 두지 않는다).
 */
export const PROGRAM_WEEKS = 8;
const DAY = 86_400_000;
const WEEK = 7 * DAY;
const KST = 9 * 3_600_000;

export const WEEK_TOPICS: Record<string, string[]> = {
  '푸드': ['기획 기초', '첫 3초', '촬영 구도', '편집 리듬', '자막·문구', '협업', '성과 분석', '최종 작품'],
  '뷰티': ['제품 고르기', '첫 3초', '전후 비교', '사용 과정', '자막·문구', '협업', '성과 분석', '최종 작품'],
};
const DEFAULT_TOPICS = ['기획 기초', '첫 3초', '촬영', '편집', '자막·문구', '협업', '성과 분석', '최종 작품'];

/** 그 시각이 들어 있는 주의 월요일 0시 (한국 시간) */
export function kstWeekStart(iso: Instant): Instant {
  const k = new Date(new Date(iso).getTime() + KST);
  const back = (k.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - back * DAY - KST).toISOString();
}

export function defaultWeeks(category: string | null | undefined): ProgramWeek[] {
  const topics = (category && WEEK_TOPICS[category]) || DEFAULT_TOPICS;
  return topics.map((topic, i) => ({ n: i + 1, topic }));
}

/** 크루 프로그램. 저장값이 없으면(이전 기록) 그 크루의 첫 미션이 있는 주를 1주차로 둔다 */
export function programOf(data: AppData, crewId: ID): CrewProgram | null {
  const saved = data.programs?.find((p) => p.crewId === crewId);
  if (saved) return saved;
  const crew = data.crews.find((c) => c.id === crewId);
  if (!crew) return null;
  const first = data.missions.filter((m) => m.crewId === crewId).map((m) => m.createdAt).sort()[0] ?? data.seededAt;
  return { crewId, title: '프로그램', startsAt: kstWeekStart(first), weeks: defaultWeeks(crew.category) };
}

/** 1부터 시작하는 주차 (범위 밖이면 0 이하 또는 9 이상) */
export function weekOf(program: CrewProgram, iso: Instant): number {
  return Math.floor((new Date(iso).getTime() - new Date(program.startsAt).getTime()) / WEEK) + 1;
}

const clampWeek = (n: number) => Math.min(PROGRAM_WEEKS, Math.max(1, n));
export function currentWeek(program: CrewProgram, now: Instant): number {
  return clampWeek(weekOf(program, now));
}
export function missionWeek(program: CrewProgram, m: Mission): number {
  return clampWeek(weekOf(program, m.dueAt));
}
/** 미션에 붙이는 'N주차' 표시 (2026-12-07 피드백: 주차 띠 없이 미션마다 몇 주차인지만). 프로그램이 없으면 null */
export function missionWeekLabel(data: AppData, m: Mission): string | null {
  const program = programOf(data, m.crewId);
  return program ? `${missionWeek(program, m)}주차` : null;
}
export function weekRange(program: CrewProgram, n: number): { start: Instant; end: Instant } {
  const s = new Date(program.startsAt).getTime() + (n - 1) * WEEK;
  return { start: new Date(s).toISOString(), end: new Date(s + WEEK - 1).toISOString() };
}
export function weekInfo(program: CrewProgram, n: number): ProgramWeek {
  return program.weeks.find((w) => w.n === n) ?? { n, topic: `${n}주차` };
}
/** 주차 상세에 보여줄 내용이 있는가 */
export function hasWeekDetail(w: ProgramWeek): boolean {
  return !!(w.goal || w.how || (w.criteria && w.criteria.length) || w.note);
}

export type WeekMark = 'done' | 'left' | 'none';
export interface WeekItem {
  mission: Mission;
  status: SubmissionStatus;
  /** 지난 주차에서 넘어온 할 일 */
  carried: boolean;
}

const isTodo = (s: SubmissionStatus) => s === 'not_submitted' || s === 'revision_requested';

/**
 * 크루원의 주차별 미션. 그 주차 미션(마감 순) — 지금 주차에는 지난 주차에 남은 할 일(미제출·보완 요청)을 맨 위에 더한다.
 */
export function memberWeek(data: AppData, user: User, program: CrewProgram, n: number, now: Instant): WeekItem[] {
  const mine = missionsAssignedTo(data, user.id).filter((m) => m.crewId === program.crewId);
  const st = (m: Mission) => statusOf(data, m.id, user.id);
  const inWeek = mine
    .filter((m) => missionWeek(program, m) === n)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt) || a.id.localeCompare(b.id))
    .map((mission) => ({ mission, status: st(mission), carried: false }));
  if (n !== currentWeek(program, now)) return inWeek;
  const carried = mine
    .filter((m) => missionWeek(program, m) < n && isTodo(st(m)))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map((mission) => ({ mission, status: st(mission), carried: true }));
  return [...carried, ...inWeek];
}

/** 띠 칸 표시: 지난 주차 — 모두 완료 ✓ / 남은 일 ! / 그 밖 없음 */
export function weekMark(data: AppData, user: User, program: CrewProgram, n: number, now: Instant): WeekMark {
  if (n >= currentWeek(program, now)) return 'none';
  const items = memberWeek(data, user, program, n, now);
  if (items.length === 0) return 'none';
  if (items.some((i) => isTodo(i.status))) return 'left';
  return items.every((i) => i.status === 'completed') ? 'done' : 'none';
}

/** 주차 표시가 남은 일의 버튼 이름 */
export function taskAction(status: SubmissionStatus): string {
  return status === 'revision_requested' ? '수정본 제출하기' : status === 'not_submitted' ? '미션 열기' : '미션 보기';
}


/* ---------------------------------------------- 주차 내용 수정 (2026-11-23) */

export interface WeekInput {
  topic: string;
  goal: string;
  how: string;
  /** 한 줄에 하나 */
  criteria: string;
  note: string;
}
export const WEEK_ERR = {
  notAllowed: '이 크루의 크루장이나 담당 운영팀만 주차 내용을 고칠 수 있어요.',
  topic: '주차 주제를 입력해 주세요.',
  long: '항목 하나는 300자 이내로 써 주세요.',
  unchanged: '바뀐 내용이 없어요.',
} as const;

/** 주차 내용(주제·목표·진행 방식·미션 기준·크루장 한마디) 수정. 언제든 고칠 수 있다. 비운 항목은 크루원 화면에 보이지 않는다 */
export function updateWeek(data: AppData, actor: User | undefined, crewId: ID, n: number, input: WeekInput): { ok: true; data: AppData; value: ProgramWeek } | { ok: false; errors: Record<string, string> } {
  const allowed = !!actor && (actor.role === 'admin' ? actor.managedCrewIds.includes(crewId) : actor.role === 'leader' && actor.crewId === crewId);
  if (!allowed) return { ok: false, errors: { _form: WEEK_ERR.notAllowed } };
  const program = programOf(data, crewId);
  if (!program || n < 1 || n > PROGRAM_WEEKS) return { ok: false, errors: { _form: WEEK_ERR.notAllowed } };
  const topic = input.topic.trim();
  const errors: Record<string, string> = {};
  if (!topic) errors.topic = WEEK_ERR.topic;
  for (const k of ['goal', 'how', 'criteria', 'note'] as const) if (input[k].trim().length > 300) errors[k] = WEEK_ERR.long;
  if (Object.keys(errors).length) return { ok: false, errors };
  const criteria = input.criteria.split('\n').map((c) => c.replace(/^\s*[-•·]\s*/, '').trim()).filter(Boolean);
  const next: ProgramWeek = {
    n,
    topic,
    ...(input.goal.trim() ? { goal: input.goal.trim() } : {}),
    ...(input.how.trim() ? { how: input.how.trim() } : {}),
    ...(criteria.length ? { criteria } : {}),
    ...(input.note.trim() ? { note: input.note.trim() } : {}),
  };
  const prev = weekInfo(program, n);
  if (JSON.stringify(prev) === JSON.stringify({ ...next })) return { ok: false, errors: { _form: WEEK_ERR.unchanged } };
  const weeks = [...program.weeks.filter((w) => w.n !== n), next].sort((a, b) => a.n - b.n);
  const saved = { ...program, weeks };
  const programs = [...(data.programs ?? []).filter((p) => p.crewId !== crewId), saved];
  return { ok: true, data: { ...data, programs }, value: next };
}

/** 크루장 주차 띠 칸 요약: 시작 전 · n/m 완료 · 남은 일 n · n/m 제출 · 예정 */
export function leaderWeekSummary(data: AppData, program: CrewProgram, n: number, now: Instant): string {
  const missions = data.missions.filter((m) => m.crewId === program.crewId && missionWeek(program, m) === n);
  if (missions.length === 0) return n > currentWeek(program, now) ? '예정' : '미션 없음';
  if (missions.every((m) => m.startsAt && m.startsAt > now)) return '시작 전';
  let total = 0;
  let done = 0;
  let submitted = 0;
  let left = 0;
  for (const m of missions) {
    for (const id of m.targetIds) {
      total++;
      const s = statusOf(data, m.id, id);
      if (s === 'completed') done++;
      if (s !== 'not_submitted') submitted++;
      if (s === 'not_submitted' || s === 'revision_requested' || s === 'pending_review') left++;
    }
  }
  if (done === total) return `${done}/${total} 완료`;
  if (n < currentWeek(program, now)) return `남은 일 ${left}`;
  return `${submitted}/${total} 제출`;
}
