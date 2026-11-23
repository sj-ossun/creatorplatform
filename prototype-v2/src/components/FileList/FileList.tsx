import type { ReactNode } from 'react';
import { formatSize } from '../../domain/files';
import type { SubmittedFile } from '../../domain/types';
import styles from './FileList.module.css';

export interface FileRow {
  key: string;
  /** 파일이면 형식·크기를 둘째 줄에. 첫 줄은 label(없으면 파일 이름) */
  file?: SubmittedFile;
  label?: ReactNode;
  /** 이름 옆 작은 표시 (새 판 · 바뀜 · 1차와 같음 …) */
  tag?: ReactNode;
  /** 둘째 줄 뒤에 붙는 설명 (검사 상태 · 주차 · 올린 날 …) */
  note?: ReactNode;
  action?: ReactNode;
}

/**
 * 파일 목록 (사용자 확정 2026-11-23): 아이콘 없이 글자로만.
 *   첫 줄: 파일 이름 (+ 작은 표시)   둘째 줄: 형식(굵게) · 크기 · 설명
 */
export function FileList({ rows, label }: { rows: FileRow[]; label: string }) {
  return (
    <ul className={styles.list} aria-label={label}>
      {rows.map((r) => (
        <li key={r.key} className={styles.item}>
          <span className={styles.name}>
            {r.label ?? r.file?.name}
            {r.tag && <> {r.tag}</>}
          </span>
          <span className={styles.meta}>
            {r.file ? (
              <>
                <b>{r.file.ext.toUpperCase()}</b> · {formatSize(r.file.size)}
              </>
            ) : (
              <b>링크</b>
            )}
            {r.note && <> · {r.note}</>}
          </span>
          {r.action && <span className={styles.action}>{r.action}</span>}
        </li>
      ))}
    </ul>
  );
}

export function FileTag({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span className={styles.tag} data-strong={strong || undefined}>
      {children}
    </span>
  );
}
