import type { SubmittedFile } from './types';

/**
 * 파일 규칙 (사용자 확정 2026-11-23).
 * 제출 파일은 최대 3개, 더 많으면 ZIP 하나로 묶는다. 실행 파일·매크로 문서·웹 문서는 받지 않는다. 영상은 링크로.
 * 프로토타입은 파일 이름·크기·형식만 기록한다 (실제 파일은 저장하지 않는다). 실서비스에서는 비공개 저장소 + 서버 권한 확인 + 짧게 유효한 주소 + 안전 검사.
 */
export const MAX_SUBMIT_FILES = 3;
export const MAX_SUBMIT_FILE_SIZE = 20 * 1024 * 1024;
/** 2026-12-01 사용자 결정: 자료실도 미션 제출과 같은 규칙(3개 · 파일당 20MB) */
export const MAX_MATERIAL_FILE_SIZE = MAX_SUBMIT_FILE_SIZE;
export const ALLOWED_EXT = ['pdf', 'docx', 'hwp', 'hwpx', 'pptx', 'xlsx', 'jpg', 'jpeg', 'png', 'zip'] as const;
export const ALLOWED_LABEL = 'PDF · DOCX · HWP · PPTX · XLSX · JPG · PNG · ZIP';

export const FILE_ERR = {
  tooMany: `파일은 ${MAX_SUBMIT_FILES}개까지 올릴 수 있어요. 여러 개면 ZIP 파일 하나로 묶어서 올려 주세요.`,
  type: `올릴 수 없는 형식이에요. ${ALLOWED_LABEL}만 올릴 수 있어요. 영상은 링크로 내요.`,
  big: (max: number) => `파일 하나는 ${formatSize(max)}까지예요.`,
  empty: '빈 파일은 올릴 수 없어요.',
} as const;

export function fileExt(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

/** 하나의 파일 검사. 문제가 없으면 null */
export function checkFile(file: { name: string; size: number }, maxSize: number): string | null {
  if (!(ALLOWED_EXT as readonly string[]).includes(fileExt(file.name))) return FILE_ERR.type;
  if (file.size <= 0) return FILE_ERR.empty;
  if (file.size > maxSize) return FILE_ERR.big(maxSize);
  return null;
}

export function toSubmittedFile(file: { name: string; size: number }): SubmittedFile {
  return { name: file.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 120), size: file.size, ext: fileExt(file.name) };
}

/** 제출 파일 목록 검사 (명령에서 다시 확인한다) */
export function checkSubmitFiles(files: SubmittedFile[] | undefined): string | null {
  if (!files) return null;
  if (files.length > MAX_SUBMIT_FILES) return FILE_ERR.tooMany;
  for (const f of files) {
    const e = checkFile(f, MAX_SUBMIT_FILE_SIZE);
    if (e) return e;
  }
  return null;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  const mb = bytes / (1024 * 1024);
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)}MB`;
}

export function sameFile(a: SubmittedFile, b: SubmittedFile): boolean {
  return a.name === b.name && a.size === b.size;
}

/** 카드용 한 줄: '파일 3개 · 기획안.docx 외 2개' */
export function filesSummary(files: SubmittedFile[] | undefined): string | null {
  if (!files || files.length === 0) return null;
  return files.length === 1 ? `파일 1개 · ${files[0].name}` : `파일 ${files.length}개 · ${files[0].name} 외 ${files.length - 1}개`;
}
