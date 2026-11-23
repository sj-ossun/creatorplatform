import { checkFile, MAX_MATERIAL_FILE_SIZE } from './files';
import { FORM_ERROR, type CommandResult, type FieldErrors } from './commands';
import { getUser } from './queries';
import type { AppData, ID, Instant, Material, SubmittedFile, User } from './types';

/** 크루 자료실 (사용자 확정 견본 2026-11-23): 종류 구분 없이 제목·주차만. 크루장·담당 운영팀이 올린다 */
export const MATERIAL_TITLE_MAX = 60;
export const MATERIAL_ERR = {
  notAllowed: '이 크루의 크루장이나 담당 운영팀만 자료를 올릴 수 있어요.',
  title: '자료 제목을 입력해 주세요.',
  titleLong: `자료 제목은 ${MATERIAL_TITLE_MAX}자 이내로 써 주세요.`,
  source: '파일을 고르거나 링크를 넣어 주세요.',
  url: 'http:// 또는 https:// 로 시작하는 주소를 넣어 주세요.',
} as const;

export function canSeeMaterials(user: User, crewId: ID): boolean {
  if (user.role === 'admin') return user.managedCrewIds.includes(crewId);
  return user.crewId === crewId;
}
export function canManageMaterials(user: User, crewId: ID): boolean {
  if (user.role === 'admin') return user.managedCrewIds.includes(crewId);
  return user.role === 'leader' && user.crewId === crewId;
}

/** 자료 목록 (최근 올린 순). week 를 주면 그 주차만, null 이면 공통만 */
export function materialsOf(data: AppData, crewId: ID, week?: number | null): Material[] {
  return (data.materials ?? [])
    .filter((m) => m.crewId === crewId && !m.deletedAt && (week === undefined || m.week === week))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}

export interface MaterialInput {
  crewId: ID;
  title: string;
  week: number | null;
  file?: SubmittedFile;
  url?: string;
}

/** 자료 올리기. 같은 제목(공백·대소문자 무시)이 있으면 새 판으로 바꾸고 이전 판을 남긴다 */
export function addMaterial(data: AppData, actorId: ID, input: MaterialInput, now: Instant): CommandResult<Material> {
  const actor = getUser(data, actorId);
  if (!actor || !canManageMaterials(actor, input.crewId)) return { ok: false, errors: { [FORM_ERROR]: MATERIAL_ERR.notAllowed } };
  const errors: FieldErrors = {};
  const title = input.title.trim();
  if (!title) errors.title = MATERIAL_ERR.title;
  else if (title.length > MATERIAL_TITLE_MAX) errors.title = MATERIAL_ERR.titleLong;
  const url = input.url?.trim();
  if (!input.file && !url) errors.source = MATERIAL_ERR.source;
  else if (input.file) {
    const e = checkFile(input.file, MAX_MATERIAL_FILE_SIZE);
    if (e) errors.source = e;
  } else if (url && !/^https?:\/\/\S+$/i.test(url)) errors.source = MATERIAL_ERR.url;
  if (Object.keys(errors).length) return { ok: false, errors };

  const key = title.replace(/\s+/g, ' ').toLowerCase();
  const same = materialsOf(data, input.crewId).find((m) => m.title.replace(/\s+/g, ' ').toLowerCase() === key);
  const source = input.file ? { file: input.file, url: undefined } : { file: undefined, url };
  if (same) {
    const next: Material = {
      ...same,
      ...source,
      title,
      week: input.week,
      authorId: actorId,
      createdAt: now,
      previous: [...(same.previous ?? []), { file: same.file, url: same.url, authorId: same.authorId, createdAt: same.createdAt }],
    };
    return { ok: true, data: { ...data, materials: (data.materials ?? []).map((m) => (m.id === same.id ? next : m)) }, value: next };
  }
  const seq = data.seq + 1;
  const created: Material = { id: `material-${seq}`, crewId: input.crewId, title, week: input.week, authorId: actorId, createdAt: now, ...source };
  return { ok: true, data: { ...data, seq, materials: [...(data.materials ?? []), created] }, value: created };
}

/** 자료 내리기 (기록은 남긴다) */
export function removeMaterial(data: AppData, actorId: ID, materialId: ID, now: Instant): CommandResult<Material> {
  const actor = getUser(data, actorId);
  const m = (data.materials ?? []).find((x) => x.id === materialId && !x.deletedAt);
  if (!actor || !m || !canManageMaterials(actor, m.crewId)) return { ok: false, errors: { [FORM_ERROR]: MATERIAL_ERR.notAllowed } };
  const next = { ...m, deletedAt: now };
  return { ok: true, data: { ...data, materials: (data.materials ?? []).map((x) => (x.id === m.id ? next : x)) }, value: next };
}
