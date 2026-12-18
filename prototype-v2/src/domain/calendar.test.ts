import { describe, expect, it } from 'vitest';
import { createSeed, refreshDemoExamples } from '../data/seed';
import { addCalendarEvent, calendarItems, CALENDAR_ERR, weekSubmission } from './calendar';
import { createMission, FORM_ERROR, submit, type CommandResult } from './commands';
import { homeStatus } from './crewRoom';
import { toKstLocal } from './time';
import type { AppData } from './types';

// 2026-12-18 견본 20 (사용자 승인): 크루장 홈 크루 일정 · 숫자 칸
const T0 = '2026-11-09T01:00:00.000Z'; // 한국 시간 11월 9일(월) 10:00
const HOUR = 3_600_000;
const at = (h: number) => new Date(new Date(T0).getTime() + h * HOUR).toISOString();
const u = (d: AppData, id: string) => d.users.find((x) => x.id === id)!;
function must<T>(r: CommandResult<T>) {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
}
const titles = (d: AppData, id: string) => calendarItems(d, u(d, id), 'crew-food', T0).filter((i) => i.kind !== 'due').map((i) => i.title);

describe('크루 일정 공개 범위', () => {
  it('전체 공개는 크루 모두, 관리자만은 담당 관리자, 나만 보기는 쓴 사람만 본다', () => {
    const d = createSeed(T0);
    expect(titles(d, 'user-jihun')).toEqual(['크루 정기 모임 (예시)', '정산 서류 정리 (예시)']);
    expect(titles(d, 'user-minji')).toEqual(['크루 정기 모임 (예시)']);
    expect(titles(d, 'user-seoyeon')).toEqual(['크루 정기 모임 (예시)', '광고주 미팅 (예시)']);
    // 다른 크루 크루장은 아무것도 못 본다
    expect(calendarItems(d, u(d, 'user-yujin'), 'crew-food', T0)).toEqual([]);
  });

  it('미션 마감이 자동으로 들어간다 (크루원은 자기에게 배정된 미션만)', () => {
    let d = createSeed(T0);
    d = must(createMission(d, 'user-jihun', { title: '준호만 미션', criteria: '기준', format: 'link', dueLocal: toKstLocal(at(48)), targetIds: ['user-junho'] }, at(1))).data;
    const dues = (id: string) => calendarItems(d, u(d, id), 'crew-food', at(2)).filter((i) => i.kind === 'due').map((i) => i.title);
    expect(dues('user-jihun')).toContain('준호만 미션');
    expect(dues('user-junho')).toContain('준호만 미션');
    expect(dues('user-minji')).not.toContain('준호만 미션');
    const item = calendarItems(d, u(d, 'user-jihun'), 'crew-food', at(2)).find((i) => i.title === '준호만 미션')!;
    expect(item.day).toBe('2026-11-11');
    expect(item.time).toBe('10:00');
  });
});

describe('일정 추가', () => {
  const input = { crewId: 'crew-food', title: '촬영 모임', day: '2026-11-12', time: '19:30', visibility: 'crew' as const };

  it('크루장은 전체 공개·나만 보기로 쓸 수 있고, 관리자만은 고를 수 없다', () => {
    const d = createSeed(T0);
    const r = must(addCalendarEvent(d, 'user-jihun', input, T0));
    expect(r.value).toMatchObject({ title: '촬영 모임', day: '2026-11-12', time: '19:30', visibility: 'crew', authorId: 'user-jihun' });
    expect(titles(r.data, 'user-minji')).toContain('촬영 모임');
    const mine = must(addCalendarEvent(d, 'user-jihun', { ...input, title: '내 일정', visibility: 'private' }, T0));
    expect(titles(mine.data, 'user-minji')).not.toContain('내 일정');
    const bad = addCalendarEvent(d, 'user-jihun', { ...input, visibility: 'admin' }, T0);
    expect(bad.ok === false && bad.errors.visibility).toBe(CALENDAR_ERR.visibility);
  });

  it('관리자는 관리자만 일정도 쓸 수 있다', () => {
    const d = createSeed(T0);
    const r = must(addCalendarEvent(d, 'user-seoyeon', { ...input, title: '면접', visibility: 'admin' }, T0));
    expect(titles(r.data, 'user-jihun')).not.toContain('면접');
    expect(titles(r.data, 'user-seoyeon')).toContain('면접');
  });

  it('크루원·다른 크루 크루장은 쓸 수 없다', () => {
    const d = createSeed(T0);
    for (const id of ['user-minji', 'user-yujin']) {
      const r = addCalendarEvent(d, id, input, T0);
      expect(r.ok === false && r.errors[FORM_ERROR]).toBe(CALENDAR_ERR.notAllowed);
    }
  });

  it('이름·날짜·시간 확인 (시간은 선택)', () => {
    const d = createSeed(T0);
    const r = addCalendarEvent(d, 'user-jihun', { ...input, title: '  ', day: '2026-02-30', time: '25:00' }, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toMatchObject({ title: CALENDAR_ERR.title, day: CALENDAR_ERR.day, time: CALENDAR_ERR.time });
    const noTime = must(addCalendarEvent(d, 'user-jihun', { ...input, time: '' }, T0));
    expect(noTime.value.time).toBeUndefined();
  });
});

describe('크루장 홈 숫자 칸', () => {
  it('현재 주차 · 이번 주 제출(이번 주 마감 미션을 모두 낸 크루원 수)', () => {
    let d = createSeed(T0);
    d = must(createMission(d, 'user-jihun', { title: '이번 주 미션', criteria: '기준', format: 'link', dueLocal: toKstLocal(at(72)), targetIds: ['user-minji', 'user-junho'] }, at(1))).data;
    const missionId = d.missions.at(-1)!.id;
    d = must(submit(d, 'user-junho', { missionId, content: 'https://example.com/v', description: '' }, at(2))).data;
    expect(weekSubmission(d, 'crew-food', at(3))).toEqual({ submitted: 1, total: 2 });
    const cards = homeStatus(d, u(d, 'user-jihun'), at(3));
    const sub = cards.find((c) => c.key === 'week-submit')!;
    expect(`${sub.value}${sub.unit}`).toBe('1/2명');
    const wk = cards.find((c) => c.key === 'current-week')!;
    expect(wk.unit).toBe('주차');
    expect(wk.value).toBeGreaterThanOrEqual(1);
    expect(wk.hint).toMatch(/^8주 중 · \d+\/\d+ ~ \d+\/\d+$/);
  });

  it('이번 주 마감 미션이 없으면 비워 둔다', () => {
    const d = createSeed(T0);
    const later = new Date(new Date(T0).getTime() + 14 * 24 * HOUR).toISOString();
    const sub = homeStatus(d, u(d, 'user-jihun'), later).find((c) => c.key === 'week-submit')!;
    expect(sub.value).toBeNull();
    expect(sub.hint).toBe('이번 주 마감 미션이 없어요');
  });
});

describe('예전 저장 데이터', () => {
  it('일정 칸이 없으면 예시 일정을 넣고, 칸이 있으면(비어 있어도) 그대로 둔다', () => {
    const seed = createSeed(T0);
    const { calendarEvents: _drop, ...old } = seed;
    const filled = refreshDemoExamples(old as AppData, T0);
    expect(filled.calendarEvents?.map((e) => e.id)).toEqual(['calendar-demo-meet', 'calendar-demo-ops', 'calendar-demo-me']);
    const empty = { ...seed, calendarEvents: [] };
    expect(refreshDemoExamples(empty, T0)).toBe(empty);
  });
});
