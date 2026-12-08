import { checkFile, MAX_MATERIAL_FILE_SIZE, MAX_SUBMIT_FILES, sameFile } from './files';
import { FORM_ERROR, type CommandResult, type FieldErrors } from './commands';
import { getUser } from './queries';
import type { AppData, ID, Instant, Material, SubmittedFile, User } from './types';

/**
 * 크루 자료실 (사용자 확정 견본 2026-11-23): 종류 구분 없이 제목·주차·설명. 크루장·담당 운영팀이 올리고 고치고 지운다.
 * 파일은 한 번에 최대 3개(2026-12-01, 미션 제출과 같은 규칙), 더 많으면 ZIP 하나로. 파일·링크가 바뀌면 지금 파일을 '이전 파일'로 기록하고, 제목·설명·주차만 고치면 이전 파일은 생기지 않는다(목록엔 둘 다 '(수정됨)').
 */
export const MATERIAL_TITLE_MAX = 60;
export const MATERIAL_DESC_MAX = 500;
export const MAX_MATERIAL_FILES = MAX_SUBMIT_FILES;
export const MATERIAL_ERR = {
  notAllowed: '이 크루의 크루장이나 담당 운영팀만 자료를 올리고 고칠 수 있어요.',
  title: '자료 제목을 입력해 주세요.',
  titleLong: `자료 제목은 ${MATERIAL_TITLE_MAX}자 이내로 써 주세요.`,
  descLong: `설명은 ${MATERIAL_DESC_MAX}자 이내로 써 주세요.`,
  source: '파일을 고르거나 링크를 넣어 주세요.',
  tooMany: `파일은 ${MAX_MATERIAL_FILES}개까지 올릴 수 있어요. 여러 개면 ZIP 파일 하나로 묶어서 올려 주세요.`,
  url: 'http:// 또는 https:// 로 시작하는 주소를 넣어 주세요.',
  unchanged: '바뀐 내용이 없어요.',
  missing: '자료를 찾을 수 없어요. 이미 지워졌을 수 있어요.',
} as const;

export function canSeeMaterials(user: User, crewId: ID): boolean {
  if (user.role === 'admin') return user.managedCrewIds.includes(crewId);
  return user.crewId === crewId;
}
export function canManageMaterials(user: User, crewId: ID): boolean {
  if (user.role === 'admin') return user.managedCrewIds.includes(crewId);
  return user.role === 'leader' && user.crewId === crewId;
}

/** 자료의 파일 목록 (이전 기록의 file 하나도 포함) */
export function materialFiles(m: { files?: SubmittedFile[]; file?: SubmittedFile }): SubmittedFile[] {
  return m.files ?? (m.file ? [m.file] : []);
}

/** 자료 목록 (최근 올린 순). week 를 주면 그 주차만, null 이면 공통만 */
export function materialsOf(data: AppData, crewId: ID, week?: number | null): Material[] {
  return (data.materials ?? [])
    .filter((m) => m.crewId === crewId && !m.deletedAt && (week === undefined || m.week === week))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
}

export function getMaterial(data: AppData, id: ID): Material | undefined {
  return (data.materials ?? []).find((m) => m.id === id && !m.deletedAt);
}

export interface MaterialInput {
  crewId: ID;
  title: string;
  description?: string;
  week: number | null;
  files?: SubmittedFile[];
  url?: string;
}

function validate(input: Omit<MaterialInput, 'crewId'>): { errors: FieldErrors; title: string; description: string; url?: string; files: SubmittedFile[] } {
  const errors: FieldErrors = {};
  const title = input.title.trim();
  const description = (input.description ?? '').trim();
  if (!title) errors.title = MATERIAL_ERR.title;
  else if (title.length > MATERIAL_TITLE_MAX) errors.title = MATERIAL_ERR.titleLong;
  if (description.length > MATERIAL_DESC_MAX) errors.description = MATERIAL_ERR.descLong;
  const files = input.files ?? [];
  const url = input.url?.trim() || undefined;
  if (files.length === 0 && !url) errors.source = MATERIAL_ERR.source;
  else if (files.length > MAX_MATERIAL_FILES) errors.source = MATERIAL_ERR.tooMany;
  else if (files.length) {
    for (const f of files) {
      const e = checkFile(f, MAX_MATERIAL_FILE_SIZE);
      if (e) {
        errors.source = e;
        break;
      }
    }
  } else if (url && !/^https?:\/\/\S+$/i.test(url)) errors.source = MATERIAL_ERR.url;
  return { errors, title, description, url: files.length ? undefined : url, files };
}

/** 자료 올리기 */
export function addMaterial(data: AppData, actorId: ID, input: MaterialInput, now: Instant): CommandResult<Material> {
  const actor = getUser(data, actorId);
  if (!actor || !canManageMaterials(actor, input.crewId)) return { ok: false, errors: { [FORM_ERROR]: MATERIAL_ERR.notAllowed } };
  const v = validate(input);
  if (Object.keys(v.errors).length) return { ok: false, errors: v.errors };
  const seq = data.seq + 1;
  const created: Material = {
    id: `material-${seq}`,
    crewId: input.crewId,
    title: v.title,
    ...(v.description ? { description: v.description } : {}),
    week: input.week,
    authorId: actorId,
    createdAt: now,
    ...(v.files.length ? { files: v.files } : { url: v.url }),
  };
  return { ok: true, data: { ...data, seq, materials: [...(data.materials ?? []), created] }, value: created };
}

/** 자료 고치기: 파일·링크가 바뀌면 이전 파일을 남기고, 제목·설명·주차만 바뀌면 이전 파일은 생기지 않는다 */
export function updateMaterial(data: AppData, actorId: ID, materialId: ID, input: Omit<MaterialInput, 'crewId'>, now: Instant): CommandResult<Material> {
  const actor = getUser(data, actorId);
  const m = getMaterial(data, materialId);
  if (!m) return { ok: false, errors: { [FORM_ERROR]: MATERIAL_ERR.missing } };
  if (!actor || !canManageMaterials(actor, m.crewId)) return { ok: false, errors: { [FORM_ERROR]: MATERIAL_ERR.notAllowed } };
  const v = validate(input);
  if (Object.keys(v.errors).length) return { ok: false, errors: v.errors };
  const before = materialFiles(m);
  const sourceChanged = before.length !== v.files.length || before.some((f, i) => !sameFile(f, v.files[i])) || (m.url ?? undefined) !== v.url;
  const infoChanged = v.title !== m.title || v.description !== (m.description ?? '') || input.week !== m.week;
  if (!sourceChanged && !infoChanged) return { ok: false, errors: { [FORM_ERROR]: MATERIAL_ERR.unchanged } };
  const { file: _f, files: _fs, url: _u, ...rest } = m;
  void _f;
  void _fs;
  void _u;
  const next: Material = {
    ...rest,
    title: v.title,
    description: v.description || undefined,
    week: input.week,
    ...(v.files.length ? { files: v.files } : { url: v.url }),
    ...(sourceChanged
      ? { authorId: actorId, createdAt: now, previous: [...(m.previous ?? []), { files: before, url: m.url, authorId: m.authorId, createdAt: m.createdAt }] }
      : { updatedAt: now }),
  };
  return { ok: true, data: { ...data, materials: (data.materials ?? []).map((x) => (x.id === m.id ? next : x)) }, value: next };
}

/** 자료 지우기 (크루원 화면에서 사라지고 기록은 남는다) */
export function removeMaterial(data: AppData, actorId: ID, materialId: ID, now: Instant): CommandResult<Material> {
  const actor = getUser(data, actorId);
  const m = getMaterial(data, materialId);
  if (!actor || !m || !canManageMaterials(actor, m.crewId)) return { ok: false, errors: { [FORM_ERROR]: MATERIAL_ERR.notAllowed } };
  const next = { ...m, deletedAt: now };
  return { ok: true, data: { ...data, materials: (data.materials ?? []).map((x) => (x.id === m.id ? next : x)) }, value: next };
}
