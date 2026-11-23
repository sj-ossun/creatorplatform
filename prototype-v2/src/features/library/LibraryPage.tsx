import { useRef, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { EmptyState } from '../../components/EmptyState/EmptyState';
import { ErrorBand, Field } from '../../components/Field/Field';
import { FileList, FileTag } from '../../components/FileList/FileList';
import { FORM_ERROR, type FieldErrors } from '../../domain/commands';
import { ALLOWED_LABEL, checkFile, formatSize, MAX_MATERIAL_FILE_SIZE, toSubmittedFile } from '../../domain/files';
import { addMaterial, canManageMaterials, materialsOf, removeMaterial } from '../../domain/materials';
import { currentWeek, programOf, PROGRAM_WEEKS, weekInfo } from '../../domain/program';
import { getUser } from '../../domain/queries';
import { formatList } from '../../domain/time';
import type { SubmittedFile } from '../../domain/types';
import { useDirty, useStore } from '../../state/AppStore';
import { PageHeader, pageStyles as ps } from '../common/Page';
import styles from './Library.module.css';

/**
 * 크루 자료실 (사용자 확정 견본 2026-11-23). 크루장·담당 운영팀이 올리고, 그 크루 구성원과 담당 운영팀이 본다.
 * 종류 구분(강의 자료·양식…) 없이 제목과 주차(없으면 공통)만. 같은 제목으로 다시 올리면 새 판, 이전 판은 기록에 남는다.
 * 시연용: 파일은 이름·크기만 기록한다 (실제 파일·내려받기 없음). 링크는 새 창으로 연다.
 */
export function LibraryPage({ crewId, week, writing }: { crewId: string; week?: number | 'common'; writing?: boolean }) {
  const { data, user, navigate, execute, confirm } = useStore();
  const manage = canManageMaterials(user, crewId);
  const program = programOf(data, crewId);
  const list = materialsOf(data, crewId).filter((m) => (week === undefined ? true : week === 'common' ? m.week === null : m.week === week));
  const weekLabel = (n: number | null) => (n === null ? '공통' : `${n}주차${program ? ` · ${weekInfo(program, n).topic}` : ''}`);

  async function remove(id: string, title: string) {
    const ok = await confirm({ title: `‘${title}’ 자료를 내릴까요?`, body: '크루원 화면에서 바로 사라져요. 기록은 남아요.', stayLabel: '그대로 두기', goLabel: '내리기' });
    if (!ok) return;
    await execute((d) => removeMaterial(d, user.id, id, new Date().toISOString()), () => '자료를 내렸어요.');
  }

  return (
    <div className={ps.screen}>
      <PageHeader title="자료실" help="크루장과 담당 운영팀이 올린 자료예요. 우리 크루 구성원과 담당 운영팀만 볼 수 있어요.">
        {manage && !writing && (
          <Button variant="action" onClick={() => void navigate({ screen: 'library', crewId, week, writing: true })}>
            자료 올리기
          </Button>
        )}
      </PageHeader>
      <p className={ps.muted}>주차를 정한 자료는 크루방 ‘주차별 미션’의 그 주차 칸에도 보여요. 시연용이라 파일은 이름과 크기만 기록하고 내려받기는 없어요.</p>

      {writing && manage && program && <UploadForm crewId={crewId} defaultWeek={currentWeek(program, new Date().toISOString())} onClose={() => void navigate({ screen: 'library', crewId, week })} />}

      <div className={styles.filter}>
        <label htmlFor="lib-week" className={styles.filterLabel}>
          주차
        </label>
        <select
          id="lib-week"
          className={ps.select}
          value={week === undefined ? 'all' : String(week)}
          onChange={(e) => {
            const v = e.target.value;
            void navigate({ screen: 'library', crewId, week: v === 'all' ? undefined : v === 'common' ? 'common' : Number(v) });
          }}
        >
          <option value="all">전체 주차</option>
          <option value="common">공통</option>
          {Array.from({ length: PROGRAM_WEEKS }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {weekLabel(n)}
            </option>
          ))}
        </select>
        <span className={ps.muted}>최근 올린 순 · {list.length}개</span>
      </div>

      <section className={styles.panel} aria-label="자료 목록">
        {list.length === 0 ? (
          <EmptyState title="아직 올린 자료가 없어요">{manage ? '‘자료 올리기’로 강의 자료나 양식을 올려 보세요.' : '크루장이 자료를 올리면 여기에 보여요.'}</EmptyState>
        ) : (
          <FileList
            label="자료 목록"
            rows={list.map((m) => ({
              key: m.id,
              file: m.file,
              label: m.title,
              tag: m.previous?.length ? <FileTag strong>새 판</FileTag> : undefined,
              note: (
                <>
                  {m.file && <>{m.file.name} · </>}
                  {weekLabel(m.week)} · {formatList(m.createdAt)} · {getUser(data, m.authorId)?.name}
                  {m.previous?.length ? ` · 이전 판 ${m.previous.length}개` : ''}
                </>
              ),
              action: (
                <>
                  {m.url && (
                    <a className={styles.open} href={m.url} target="_blank" rel="noopener noreferrer">
                      열기 ↗<span className="sr-only"> (새 창에서 열림)</span>
                    </a>
                  )}
                  {manage && (
                    <Button size="sm" variant="quiet" onClick={() => void remove(m.id, m.title)} aria-label={`${m.title} 내리기`}>
                      내리기
                    </Button>
                  )}
                </>
              ),
            }))}
          />
        )}
      </section>
    </div>
  );
}

function UploadForm({ crewId, defaultWeek, onClose }: { crewId: string; defaultWeek: number; onClose: () => void }) {
  const { user, execute, busy, setDirty } = useStore();
  const [title, setTitle] = useState('');
  const [week, setWeek] = useState<string>(String(defaultWeek));
  const [mode, setMode] = useState<'file' | 'link'>('file');
  const [file, setFile] = useState<SubmittedFile | null>(null);
  const [url, setUrl] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const dirtyKey = `library-${crewId}`;
  useDirty(dirtyKey, title.trim() !== '' || !!file || url.trim() !== '', '올리던 자료는 사라져요.');

  async function save() {
    const out = await execute(
      (d) => addMaterial(d, user.id, { crewId, title, week: week === 'common' ? null : Number(week), ...(mode === 'file' ? { file: file ?? undefined } : { url }) }, new Date().toISOString()),
      (m) => (m.previous?.length ? '같은 제목이라 새 판으로 바꿨어요.' : '자료를 올렸어요.'),
    );
    if (out.status === 'invalid') setErrors(out.errors);
    else if (out.status === 'saved') {
      setDirty(dirtyKey, null);
      onClose();
    }
  }

  return (
    <section className={styles.form} aria-labelledby="upload-title">
      <h2 className={ps.sectionTitle} id="upload-title">
        자료 올리기
      </h2>
      {errors[FORM_ERROR] && <ErrorBand>{errors[FORM_ERROR]}</ErrorBand>}
      <Field label="제목" error={errors.title} help="같은 제목으로 다시 올리면 새 판으로 바뀌고, 이전 판은 기록에 남아요.">
        {(p) => <input {...p} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label="주차" help="주차를 정하면 크루방 그 주차 칸에도 보여요.">
        {(p) => (
          <select {...p} value={week} onChange={(e) => setWeek(e.target.value)}>
            <option value="common">공통 (주차 없음)</option>
            {Array.from({ length: PROGRAM_WEEKS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}주차
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className={styles.modes} role="radiogroup" aria-label="올리는 방식">
        {(['file', 'link'] as const).map((m) => (
          <label key={m} className={styles.mode}>
            <input type="radio" name="material-mode" checked={mode === m} onChange={() => setMode(m)} /> {m === 'file' ? '파일' : '링크'}
          </label>
        ))}
      </div>
      {mode === 'file' ? (
        <div className={styles.pick}>
          <input
            ref={inputRef}
            type="file"
            className="sr-only"
            tabIndex={-1}
            accept=".pdf,.docx,.hwp,.hwpx,.pptx,.xlsx,.jpg,.jpeg,.png,.zip"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const err = checkFile(f, MAX_MATERIAL_FILE_SIZE);
              setErrors(err ? { source: err } : {});
              setFile(err ? null : toSubmittedFile(f));
              if (!title.trim() && !err) setTitle(f.name.replace(/\.[^.]+$/, ''));
              e.target.value = '';
            }}
          />
          <Button size="sm" onClick={() => inputRef.current?.click()}>
            파일 고르기
          </Button>
          <span className={ps.muted}>{file ? `${file.name} · ${file.ext.toUpperCase()} · ${formatSize(file.size)}` : `${ALLOWED_LABEL} · 파일당 ${formatSize(MAX_MATERIAL_FILE_SIZE)}`}</span>
        </div>
      ) : (
        <Field label="링크" error={undefined}>
          {(p) => <input {...p} type="url" inputMode="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}
        </Field>
      )}
      {errors.source && (
        <p className={styles.error} role="alert">
          {errors.source}
        </p>
      )}
      <div className={ps.actions}>
        <Button variant="action" busy={busy} onClick={() => void save()}>
          올리기
        </Button>
        <Button onClick={onClose} disabled={busy}>
          취소
        </Button>
      </div>
    </section>
  );
}
