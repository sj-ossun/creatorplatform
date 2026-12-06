import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import { createMission, editSubmission, FORM_ERROR, submit, type CommandResult } from './commands';
import { checkFile, FILE_ERR, filesSummary, MAX_SUBMIT_FILE_SIZE } from './files';
import { addMaterial, canSeeMaterials, getMaterial, materialFiles, materialsOf, MATERIAL_ERR, removeMaterial, updateMaterial } from './materials';
import { currentWeek, kstWeekStart, memberWeek, missionWeek, programOf, weekMark } from './program';
import { getUser } from './queries';
import { toKstLocal } from './time';
import type { AppData } from './types';

const T0 = '2026-11-18T03:00:00.000Z'; // 수요일 12:00 KST
const at = (min: number) => new Date(new Date(T0).getTime() + min * 60_000).toISOString();
const DAY = 24 * 60;
function must<T>(r: CommandResult<T>) {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r;
}
const u = (d: AppData, id: string) => getUser(d, id)!;
const F = (name: string, size = 1000) => ({ name, size, ext: name.split('.').pop()!.toLowerCase() });

describe('주차별 미션 (2026-11-23)', () => {
  it('주차는 한국 시간 월요일 0시에 시작하고, 예시 데이터는 지금이 3주차', () => {
    expect(kstWeekStart('2026-11-18T03:00:00.000Z')).toBe('2026-11-15T15:00:00.000Z'); // 11/16(월) 00:00 KST
    expect(kstWeekStart('2026-11-15T15:00:00.000Z')).toBe('2026-11-15T15:00:00.000Z');
    const d = createSeed(T0);
    const p = programOf(d, 'crew-food')!;
    expect(currentWeek(p, T0)).toBe(3);
    expect(p.weeks).toHaveLength(8);
  });
  it('미션은 마감이 있는 주차에 속하고, 이번 주에는 지난 주차에 남은 일이 맨 위로 넘어온다', () => {
    let d = createSeed(T0);
    const p = programOf(d, 'crew-food')!;
    const m = must(createMission(d, 'user-jihun', { title: '4주차 미션', criteria: '기준', format: 'link', dueLocal: toKstLocal(at(6 * DAY)), targetIds: ['user-minji'] }, at(1)));
    d = m.data;
    expect(missionWeek(p, m.value)).toBe(4);
    const week3 = memberWeek(d, u(d, 'user-minji'), p, 3, T0);
    expect(week3.every((i) => missionWeek(p, i.mission) <= 3)).toBe(true);
    // 예시 미션(어제 마감, 미제출)은 2·3주차 어디에 있든 이번 주 목록에 나온다
    expect(week3.some((i) => i.mission.id === 'mission-food-1' && i.status === 'not_submitted')).toBe(true);
    expect(memberWeek(d, u(d, 'user-minji'), p, 4, T0).map((i) => i.mission.title)).toEqual(['4주차 미션']);
    expect(weekMark(d, u(d, 'user-minji'), p, 3, T0)).toBe('none');
  });
});

describe('제출 파일 최대 3개 · ZIP 안내 (2026-11-23)', () => {
  it('형식·크기·개수 확인', () => {
    expect(checkFile({ name: '기획안.docx', size: 10 }, MAX_SUBMIT_FILE_SIZE)).toBeNull();
    expect(checkFile({ name: '묶음.ZIP', size: 10 }, MAX_SUBMIT_FILE_SIZE)).toBeNull();
    expect(checkFile({ name: '툴.exe', size: 10 }, MAX_SUBMIT_FILE_SIZE)).toBe(FILE_ERR.type);
    expect(checkFile({ name: '매크로.docm', size: 10 }, MAX_SUBMIT_FILE_SIZE)).toBe(FILE_ERR.type);
    expect(checkFile({ name: '큰.pdf', size: MAX_SUBMIT_FILE_SIZE + 1 }, MAX_SUBMIT_FILE_SIZE)).toContain('20');
    expect(filesSummary([F('a.pdf'), F('b.hwp'), F('c.zip')])).toBe('파일 3개 · a.pdf 외 2개');
  });
  it('제출에 파일을 함께 남기고, 4개면 막는다. 검토 전 수정에서 파일만 바꿔도 고친 것으로 남는다', () => {
    let d = createSeed(T0);
    const m = must(createMission(d, 'user-jihun', { title: '파일 미션', criteria: '기준', format: 'link', dueLocal: toKstLocal(at(3 * DAY)), targetIds: ['user-minji'] }, at(1)));
    d = m.data;
    const base = { missionId: m.value.id, content: 'https://youtube.com/shorts/fRQSKnSIRcY', description: '' };
    const four = submit(d, 'user-minji', { ...base, files: [F('a.pdf'), F('b.pdf'), F('c.pdf'), F('d.pdf')] }, at(5));
    expect(!four.ok && four.errors.files).toBe(FILE_ERR.tooMany);
    const ok = must(submit(d, 'user-minji', { ...base, files: [F('a.pdf'), F('b.zip')] }, at(5)));
    expect(ok.value.version.files?.map((f) => f.name)).toEqual(['a.pdf', 'b.zip']);
    const same = editSubmission(ok.data, 'user-minji', { ...base, files: [F('a.pdf'), F('b.zip')] }, at(6));
    expect(!same.ok && same.errors[FORM_ERROR]).toBeTruthy();
    const edited = must(editSubmission(ok.data, 'user-minji', { ...base, files: [F('a2.pdf')] }, at(7)));
    expect(edited.value.files?.map((f) => f.name)).toEqual(['a2.pdf']);
    expect(edited.value.edits?.[0].files?.map((f) => f.name)).toEqual(['a.pdf', 'b.zip']);
  });
});

describe('크루 자료실 (2026-11-23)', () => {
  // 2026-12-01 사용자 결정으로 자료실 파일 규칙이 미션 제출과 같아짐(최대 2개·50MB → 최대 3개·파일당 20MB). 기대값을 그 규칙에 맞춤.
  it('크루장·담당 관리자만 올리고, 파일은 최대 3개·파일당 20MB. 다른 크루는 보지 못한다', () => {
    let d = createSeed(T0);
    const no = addMaterial(d, 'user-minji', { crewId: 'crew-food', title: '자료', week: 3, files: [F('x.pdf')] }, at(1));
    expect(!no.ok && no.errors[FORM_ERROR]).toBe(MATERIAL_ERR.notAllowed);
    expect(addMaterial(d, 'user-yujin', { crewId: 'crew-food', title: '자료', week: 3, files: [F('x.pdf')] }, at(1)).ok).toBe(false);
    const bad = addMaterial(d, 'user-jihun', { crewId: 'crew-food', title: '자료', week: 3, files: [F('x.exe')] }, at(1));
    expect(!bad.ok && bad.errors.source).toBe(FILE_ERR.type);
    const four = addMaterial(d, 'user-jihun', { crewId: 'crew-food', title: '자료', week: 3, files: [F('a.pdf'), F('b.pdf'), F('c.pdf'), F('d.pdf')] }, at(1));
    expect(!four.ok && four.errors.source).toBe(MATERIAL_ERR.tooMany);
    expect(addMaterial(d, 'user-jihun', { crewId: 'crew-food', title: '자료', week: 3, files: [F('a.pdf'), F('b.pdf'), F('c.zip')] }, at(1)).ok).toBe(true);
    const big = addMaterial(d, 'user-jihun', { crewId: 'crew-food', title: '자료', week: 3, files: [{ name: '큰.pdf', size: 20 * 1024 * 1024 + 1, ext: 'pdf' }] }, at(1));
    expect(!big.ok && big.errors.source).toContain('20');
    d = must(addMaterial(d, 'user-jihun', { crewId: 'crew-food', title: '새 자료', description: '설명', week: 4, url: 'https://example.com/a' }, at(1))).data;
    expect(materialsOf(d, 'crew-food', 4).map((m) => m.title)).toEqual(['새 자료']);
    expect(canSeeMaterials(u(d, 'user-sora'), 'crew-food')).toBe(false);
    expect(canSeeMaterials(u(d, 'user-seoyeon'), 'crew-food')).toBe(true);
  });
  it('고치기: 파일이 바뀌면 새 판, 제목·설명·주차만 바뀌면 판 그대로. 지우면 목록에서 사라진다', () => {
    const d = createSeed(T0);
    const info = must(updateMaterial(d, 'user-jihun', 'material-1', { title: '촬영 구도 정리', description: '바뀐 설명', week: 3, files: materialFiles(getMaterial(d, 'material-1')!) }, at(1)));
    expect(info.value.previous).toBeUndefined();
    expect(info.value.updatedAt).toBe(at(1));
    const swapped = must(updateMaterial(info.data, 'user-seoyeon', 'material-1', { title: '촬영 구도 정리', description: '바뀐 설명', week: 3, files: [F('구도_v3.pdf')] }, at(2)));
    expect(swapped.value.previous).toHaveLength(1);
    expect(swapped.value.previous![0].files!.map((f) => f.name)).toEqual(['3주차_촬영구도_정리.pdf', '예시사진_모음.zip']);
    const same = updateMaterial(swapped.data, 'user-jihun', 'material-1', { title: '촬영 구도 정리', description: '바뀐 설명', week: 3, files: [F('구도_v3.pdf')] }, at(3));
    expect(!same.ok && same.errors[FORM_ERROR]).toBe(MATERIAL_ERR.unchanged);
    expect(updateMaterial(d, 'user-minji', 'material-1', { title: 'x', week: 3, files: [F('a.pdf')] }, at(3)).ok).toBe(false);
    const removed = must(removeMaterial(swapped.data, 'user-jihun', 'material-1', at(3)));
    expect(materialsOf(removed.data, 'crew-food').some((m) => m.id === 'material-1')).toBe(false);
  });
});

import { editMission, MISSION_EDIT_ERR, missionStarted } from './missionEdit';
import { missionsAssignedTo } from './queries';
import { updateWeek, WEEK_ERR, leaderWeekSummary } from './program';

describe('미션 시작일 · 시작 전에만 내용 수정 (2026-11-23)', () => {
  it('시작 전에는 고치고, 시작 뒤에는 마감 연장·대상자 더하기만. 크루원에게는 시작 뒤에 보인다', () => {
    let d = createSeed(T0);
    const start = toKstLocal(at(2 * DAY));
    const due = toKstLocal(at(5 * DAY));
    const m = must(createMission(d, 'user-jihun', { title: '다음 미션', criteria: '기준', format: 'link', dueLocal: due, startLocal: start, targetIds: ['user-minji'] }, at(1)));
    d = m.data;
    expect(missionsAssignedTo(d, 'user-minji', at(10)).some((x) => x.id === m.value.id)).toBe(false);
    expect(missionsAssignedTo(d, 'user-minji', at(3 * DAY)).some((x) => x.id === m.value.id)).toBe(true);
    expect(missionStarted(m.value, at(10))).toBe(false);
    d = must(editMission(d, 'user-jihun', m.value.id, { title: '다음 미션 (수정)', criteria: '기준', dueLocal: due, addTargetIds: [] }, at(10))).data;
    const after = at(3 * DAY);
    const locked = editMission(d, 'user-jihun', m.value.id, { title: '또 고침', criteria: '기준', dueLocal: due, addTargetIds: [] }, after);
    expect(!locked.ok && locked.errors[FORM_ERROR]).toBe(MISSION_EDIT_ERR.started);
    const shorter = editMission(d, 'user-jihun', m.value.id, { title: '다음 미션 (수정)', criteria: '기준', dueLocal: toKstLocal(at(4 * DAY)), addTargetIds: [] }, after);
    expect(!shorter.ok && shorter.errors.dueAt).toBe(MISSION_EDIT_ERR.shorten);
    expect(editMission(d, 'user-jihun', m.value.id, { title: '다음 미션 (수정)', criteria: '기준', dueLocal: toKstLocal(at(6 * DAY)), addTargetIds: [] }, after).ok).toBe(true);
    const bad = createMission(d, 'user-jihun', { title: 'x', criteria: 'y', format: 'link', dueLocal: due, startLocal: toKstLocal(at(6 * DAY)), targetIds: ['user-minji'] }, at(1));
    expect(!bad.ok && bad.errors.startsAt).toBeTruthy();
  });
});

describe('주차 내용 수정 (2026-11-23)', () => {
  it('크루장·담당 관리자만, 비운 항목은 빠지고 기준은 한 줄에 하나', () => {
    const d = createSeed(T0);
    const input = { topic: '편집 리듬', goal: '컷 길이로 리듬 만들기', how: '', criteria: '- 30초 이내\n- 컷 10개 이상\n', note: '' };
    expect(updateWeek(d, u(d, 'user-minji'), 'crew-food', 4, input).ok).toBe(false);
    const r = updateWeek(d, u(d, 'user-jihun'), 'crew-food', 4, input);
    if (!r.ok) throw new Error('fail');
    expect(r.value).toEqual({ n: 4, topic: '편집 리듬', goal: '컷 길이로 리듬 만들기', criteria: ['30초 이내', '컷 10개 이상'] });
    expect(programOf(r.data, 'crew-food')!.weeks.find((w) => w.n === 4)?.goal).toBe('컷 길이로 리듬 만들기');
    const empty = updateWeek(d, u(d, 'user-jihun'), 'crew-food', 4, { ...input, topic: ' ' });
    expect(!empty.ok && empty.errors.topic).toBe(WEEK_ERR.topic);
    expect(leaderWeekSummary(d, programOf(d, 'crew-food')!, 6, T0)).toBe('예정');
  });
});
