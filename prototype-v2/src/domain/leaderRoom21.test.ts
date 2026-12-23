import { describe, expect, it } from 'vitest';
import { createSeed, refreshDemoExamples } from '../data/seed';
import { ATTENDANCE_ERR, demoAttendance, memberCards, saveAttendance, weeklyMissions, weekProgress } from './attendance';
import { addCalendarEvent, CALENDAR_ERR, calendarItems, updateCalendarEvent } from './calendar';
import { FORM_ERROR, type CommandResult } from './commands';
import { currentWeek, programOf } from './program';
import { displayName, PROFILE_ERR, splitChannel, updateProfile } from './profile';
import type { AppData } from './types';

// 2026-12-23 견본 21 (사용자 승인): 크루장 크루방 · 출석 · 프로필 설정 · 일정 편집
const T0 = '2026-11-09T01:00:00.000Z'; // 한국 시간 11월 9일(월) 10:00
const u = (d: AppData, id: string) => d.users.find((x) => x.id === id)!;
function must<T>(r: CommandResult<T>) {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
}
function fail<T>(r: CommandResult<T>) {
  if (r.ok) throw new Error('성공하면 안 되는데 성공함');
  return r.errors;
}
const allPresent = { 'user-minji': 'present', 'user-junho': 'present', 'user-haneul': 'absent' } as const;

describe('출석', () => {
  const d0 = createSeed(T0);
  const week = currentWeek(programOf(d0, 'crew-food')!, T0);

  it('그 크루 크루장이 모든 크루원의 참석·불참을 골라 저장하고, 같은 주차는 덮어쓴다', () => {
    const r1 = must(saveAttendance(d0, 'user-jihun', 'crew-food', { week, meetingOn: '', marks: { ...allPresent } }, T0));
    expect(r1.value.marks).toEqual(allPresent);
    const before = (r1.data.attendance ?? []).length;
    const r2 = must(saveAttendance(r1.data, 'user-jihun', 'crew-food', { week, meetingOn: '2026-11-10', marks: { ...allPresent, 'user-haneul': 'present' } }, T0));
    expect((r2.data.attendance ?? []).length).toBe(before);
    expect(r2.value.id).toBe(r1.value.id);
    expect(r2.value.meetingOn).toBe('2026-11-10');
  });

  it('크루원·다른 크루 크루장·관리자는 출석을 남길 수 없다', () => {
    for (const id of ['user-minji', 'user-yujin', 'user-seoyeon']) {
      expect(fail(saveAttendance(d0, id, 'crew-food', { week, meetingOn: '', marks: { ...allPresent } }, T0))[FORM_ERROR]).toBe(ATTENDANCE_ERR.notAllowed);
    }
  });

  it('빠진 크루원 · 아직 오지 않은 주차 · 잘못된 날짜는 막는다', () => {
    expect(fail(saveAttendance(d0, 'user-jihun', 'crew-food', { week, meetingOn: '', marks: { 'user-minji': 'present' } }, T0)).marks).toBe(ATTENDANCE_ERR.marks);
    expect(fail(saveAttendance(d0, 'user-jihun', 'crew-food', { week: week + 1, meetingOn: '', marks: { ...allPresent } }, T0)).week).toBe(ATTENDANCE_ERR.future);
    expect(fail(saveAttendance(d0, 'user-jihun', 'crew-food', { week, meetingOn: '2026-13-40', marks: { ...allPresent } }, T0)).meetingOn).toBe(ATTENDANCE_ERR.day);
  });

  it('예시 출석은 지난 주차만, 모임 날짜는 그 주 월요일(한국 날짜)', () => {
    const demo = demoAttendance(d0, T0);
    expect(demo.every((a) => a.week < week && a.demo)).toBe(true);
    for (const a of demo) expect(new Date(`${a.meetingOn}T00:00:00Z`).getUTCDay()).toBe(1);
  });

  it('크루원 카드: 출석은 기록된 주차 중 참석 수', () => {
    const cards = memberCards(d0, 'crew-food', T0);
    const demo = demoAttendance(d0, T0);
    const minji = cards.find((c) => c.member.id === 'user-minji')!;
    expect(minji.recorded).toBe(demo.length);
    expect(minji.attended).toBe(demo.filter((a) => a.marks['user-minji'] === 'present').length);
    expect(cards.map((c) => c.member.role)).toEqual(cards.map(() => 'member'));
  });

  it('주차별 안내는 이번 주부터 1주차까지 한 줄씩, 이번 주 진행 상황은 이번 주차', () => {
    const rows = weeklyMissions(d0, 'crew-food', T0);
    expect(rows.map((r) => r.week)).toEqual(Array.from({ length: week }, (_, i) => week - i));
    expect(rows[0].current).toBe(true);
    expect(weekProgress(d0, 'crew-food', T0)?.week).toBe(week);
  });
});

describe('프로필 설정', () => {
  const d0 = createSeed(T0);
  const avatar = 'data:image/jpeg;base64,AAAA';

  it('닉네임 · 채널 · 사진을 본인이 바꾸고, 화면 이름은 닉네임이 된다', () => {
    const r = must(updateProfile(d0, 'user-jihun', { nickname: ' 맛집지훈 ', platform: '유튜브', channelName: '지훈의 맛집탐방', avatar }, T0));
    expect(r.value).toMatchObject({ nickname: '맛집지훈', channel: '유튜브 · 지훈의 맛집탐방', avatar, name: '지훈' });
    expect(displayName(u(r.data, 'user-jihun'))).toBe('맛집지훈');
    expect(splitChannel(r.value.channel)).toEqual({ platform: '유튜브', name: '지훈의 맛집탐방' });
  });

  it('닉네임을 비우면 계정 이름으로, 사진 null 이면 지운다, undefined 면 그대로', () => {
    const r1 = must(updateProfile(d0, 'user-jihun', { nickname: '맛집지훈', platform: '유튜브', channelName: '', avatar }, T0));
    const r2 = must(updateProfile(r1.data, 'user-jihun', { nickname: '', platform: '유튜브', channelName: '', avatar: undefined }, T0));
    expect(r2.value.nickname).toBeUndefined();
    expect(r2.value.avatar).toBe(avatar);
    expect(r2.value.channel).toBeUndefined();
    expect(displayName(r2.value)).toBe('지훈');
    const r3 = must(updateProfile(r2.data, 'user-jihun', { nickname: '', platform: '유튜브', channelName: '', avatar: null }, T0));
    expect(r3.value.avatar).toBeUndefined();
  });

  it('닉네임 길이 · 채널 종류 · 사진 형식을 확인한다', () => {
    const base = { nickname: '', platform: '유튜브', channelName: '' };
    expect(fail(updateProfile(d0, 'user-jihun', { ...base, nickname: '맛' }, T0)).nickname).toBe(PROFILE_ERR.nicknameShort);
    expect(fail(updateProfile(d0, 'user-jihun', { ...base, nickname: '가'.repeat(13) }, T0)).nickname).toBe(PROFILE_ERR.nicknameLong);
    expect(fail(updateProfile(d0, 'user-jihun', { ...base, platform: '없는곳', channelName: '채널' }, T0)).platform).toBe(PROFILE_ERR.platform);
    expect(fail(updateProfile(d0, 'user-jihun', { ...base, avatar: 'javascript:alert(1)' }, T0)).avatar).toBe(PROFILE_ERR.avatar);
    expect(fail(updateProfile(d0, 'user-jihun', { ...base, avatar: `data:image/png;base64,${'A'.repeat(200_001)}` }, T0)).avatar).toBe(PROFILE_ERR.avatar);
  });

  it('승인 전·활동 종료 계정은 바꿀 수 없다', () => {
    const pending = { ...d0, users: d0.users.map((x) => (x.id === 'user-jihun' ? { ...x, status: 'pending' as const } : x)) };
    expect(fail(updateProfile(pending, 'user-jihun', { nickname: '맛집지훈', platform: '유튜브', channelName: '' }, T0))[FORM_ERROR]).toBe(PROFILE_ERR.notAllowed);
    const ended = { ...d0, users: d0.users.map((x) => (x.id === 'user-jihun' ? { ...x, endedAt: T0 } : x)) };
    expect(fail(updateProfile(ended, 'user-jihun', { nickname: '맛집지훈', platform: '유튜브', channelName: '' }, T0))[FORM_ERROR]).toBe(PROFILE_ERR.notAllowed);
  });
});

describe('크루 일정 편집', () => {
  const d0 = createSeed(T0);

  it('쓴 사람만 고칠 수 있고, 고친 시각이 남는다. 시간을 비우면 시간 칸이 없어진다', () => {
    const r = must(updateCalendarEvent(d0, 'user-jihun', { id: 'calendar-demo-meet', title: '정기 모임 · 장소 변경', day: '2026-11-11', time: '', visibility: 'crew' }, T0));
    expect(r.value).toMatchObject({ title: '정기 모임 · 장소 변경', day: '2026-11-11', updatedAt: T0, authorId: 'user-jihun' });
    expect(r.value.time).toBeUndefined();
    // 담당 관리자·크루원은 크루장이 쓴 일정을 고칠 수 없다
    for (const id of ['user-seoyeon', 'user-minji']) {
      expect(fail(updateCalendarEvent(d0, id, { id: 'calendar-demo-meet', title: 'x', day: '2026-11-11', visibility: 'crew' }, T0))[FORM_ERROR]).toBe(CALENDAR_ERR.notAuthor);
    }
    expect(fail(updateCalendarEvent(d0, 'user-jihun', { id: 'nope', title: 'x', day: '2026-11-11', visibility: 'crew' }, T0))[FORM_ERROR]).toBe(CALENDAR_ERR.notFound);
  });

  it('추가할 때와 같은 확인을 한다 (이름 · 날짜 · 공개 범위)', () => {
    const e = (input: Partial<{ title: string; day: string; visibility: 'crew' | 'admin' | 'private' }>) =>
      fail(updateCalendarEvent(d0, 'user-jihun', { id: 'calendar-demo-meet', title: '모임', day: '2026-11-11', visibility: 'crew', ...input }, T0));
    expect(e({ title: '  ' }).title).toBe(CALENDAR_ERR.title);
    expect(e({ day: '2026-02-30' }).day).toBe(CALENDAR_ERR.day);
    expect(e({ visibility: 'admin' }).visibility).toBe(CALENDAR_ERR.visibility);
  });

  it('달력 목록에서 편집 표시는 내가 쓴 일정에만 붙는다 (미션 마감 제외)', () => {
    const added = must(addCalendarEvent(d0, 'user-seoyeon', { crewId: 'crew-food', title: '운영 점검', day: '2026-11-12', visibility: 'crew' }, T0)).data;
    const mine = calendarItems(added, u(added, 'user-jihun'), 'crew-food', T0);
    expect(mine.filter((i) => i.editable).map((i) => i.title).sort()).toEqual(['정산 서류 정리 (예시)', '크루 정기 모임 (예시)'].sort());
    expect(mine.some((i) => i.kind === 'due' && i.editable)).toBe(false);
  });
});

describe('예전 데이터 읽기 (저장 형식 v9 유지)', () => {
  it('출석·채널 칸이 없던 데이터에는 예시를 한 번만 넣고, 지운 채널은 다시 넣지 않는다', () => {
    const d0 = createSeed(T0);
    const { attendance: _a, ...rest } = d0;
    const old = { ...rest, users: d0.users.map(({ channel: _c, ...x }) => x) } as AppData;
    const fixed = refreshDemoExamples(old, T0);
    expect(fixed.attendance?.length).toBeGreaterThan(0);
    expect(u(fixed, 'user-minji').channel).toContain('(예시)');
    const cleared = { ...fixed, users: fixed.users.map(({ channel: _c, ...x }) => x) } as AppData;
    expect(refreshDemoExamples(cleared, T0).users.some((x) => x.channel)).toBe(false);
  });
});
